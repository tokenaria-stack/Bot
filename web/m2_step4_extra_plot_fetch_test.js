/**
 * MTF Step 4 — extra-slot historical plot fetch / merge / hide→re-enable.
 * Run: node web/m2_step4_extra_plot_fetch_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ColumnarStore } = require('./columnar-store.js');
const { DDRFactory } = require('./series-factory.js');

global.chartTime = (t) => Number(t);

function test(name, fn) {
  const ret = fn();
  if (ret && typeof ret.then === 'function') {
    return ret.then(() => console.log('OK', name));
  }
  console.log('OK', name);
  return Promise.resolve();
}

function fakeLine(events, id) {
  return {
    setData(points) { events.push({ op: 'setData', id, n: (points || []).length, values: (points || []).map((p) => p.value) }); },
    update(pt) { events.push({ op: 'update', id, pt }); },
    applyOptions(opts) { events.push({ op: 'visible', id, visible: opts.visible }); },
    priceScale() { return { applyOptions() {} }; },
  };
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const mount = core.slice(
  core.indexOf('function mountSlotDdrFactory'),
  core.indexOf('function ddrFactoryFor'),
);
const fetchFn = core.slice(
  core.indexOf('function fetchSlotPlotColumns'),
  core.indexOf('function demandSlotIds'),
);

test('extra DDRFactory has fetchPlotColumns and merge into slot MarketStore', () => {
  assert.ok(mount.includes('fetchPlotColumns: (plotIds) => fetchSlotPlotColumns(slotId, plotIds)'));
  assert.ok(mount.includes('store.updatePlots(plots, times)'));
  assert.ok(mount.includes('store.mergeWozduhCrossovers'));
  assert.ok(mount.includes('unionRequestedPlotIdsForStore(store)'));
  assert.ok(mount.includes('subscribeWorkspaceTfs'));
});

test('fetch uses ChartSlot MarketKey, never window.currentTf or liveColumnarStore', () => {
  assert.ok(fetchFn.includes('ChartSlot.marketKey(slotId)'));
  assert.ok(fetchFn.includes('tf: mk.timeframe'));
  assert.ok(fetchFn.includes('symbol: mk.symbol'));
  assert.ok(!fetchFn.includes('window.currentTf'));
  assert.ok(!fetchFn.includes('liveColumnarStore'));
  assert.ok(fetchFn.includes('missingPlotIdsForStore'));
  assert.ok(fetchFn.includes('_plotFetchInflight'));
});

test('existing historically covered columns skip fetch; tip-only tick columns do not', () => {
  const store = new ColumnarStore();
  store.replaceMonolith({
    times: [10, 20, 30],
    candles: { open: [1, 1, 1], high: [1, 1, 1], low: [1, 1, 1], close: [1, 1, 1], volume: [1, 1, 1] },
    plots: { woz_vol_rsi_ema12: [1, 2, 3] },
  }, { commitPaired: true });
  const snap = store.snapshot();
  const n = snap.times.length;
  assert.strictEqual(ColumnarStore.plotColumnCoversHistory(snap.plots.woz_vol_rsi_ema12, n), true);
  assert.strictEqual(ColumnarStore.plotColumnCoversHistory(snap.plots.woz_rsi_close_ema7, n), false);
  const absent = ColumnarStore.plotAbsent();
  assert.strictEqual(ColumnarStore.plotColumnCoversHistory([absent, absent, 99], 3), false);
  assert.ok(fetchFn.includes('if (!missing.length)'));
  assert.ok(fetchFn.includes("plots: {}"));
  assert.ok(core.includes('plotColumnCoversHistory'));
});

test('enable path fetches before subscription notify', () => {
  const src = fs.readFileSync(path.join(__dirname, 'series-factory.js'), 'utf8');
  const vis = src.slice(
    src.indexOf('setSeriesVisible(id, visible)'),
    src.indexOf('async _enableRenderComponent'),
  );
  const enable = src.slice(
    src.indexOf('async _enableRenderComponent'),
    src.indexOf('_storeHasBars() {'),
  );
  assert.ok(!vis.includes('this._notifySubscription();\n      const ids = this._scalarIdsForRender(id);'));
  assert.ok(enable.includes('this._notifySubscription()'));
});

test('WS subscribe uses per-timeframe demand, not a global plot-id union', () => {
  const resolve = boot.slice(
    boot.indexOf('function resolveLiveSlotIds'),
    boot.indexOf('function initDDRFactory'),
  );
  assert.ok(resolve.includes('ChartAdapter.requestedPlotIdsByTimeframe'));
  assert.ok(core.includes('function requestedPlotIdsByTimeframe'));
  assert.ok(boot.includes('slotsByTf'));
});

async function run() {
  await test('hide → live tip column → re-enable restores full history', async () => {
    const store = new ColumnarStore();
    store.replaceMonolith({
      times: [10, 20, 30],
      candles: { open: [1, 1, 1], high: [1, 1, 1], low: [1, 1, 1], close: [1, 1, 1], volume: [1, 1, 1] },
      plots: {
        woz_vol_rsi_ema12: [12, 22, 32],
        woz_rsi_close_ema7: [7, 17, 27],
      },
    }, { commitPaired: true });

    const events = [];
    let fetches = 0;
    const subAtFetchCount = [];
    const factory = new DDRFactory({
      getColumnarSnapshot: () => store.snapshot(),
      fetchPlotColumns: async (ids) => {
        fetches += 1;
        const snap = store.snapshot();
        const n = snap.times.length;
        const missing = (ids || []).filter((id) => !ColumnarStore.plotColumnCoversHistory(snap.plots[id], n));
        if (!missing.length) return { plots: {}, times: snap.times };
        return {
          plots: { woz_rsi_close_ema7: [7, 17, 27] },
          times: [10, 20, 30],
        };
      },
      onMergePlots: (plots, times) => store.updatePlots(plots, times),
      onSubscriptionChange: (ids) => {
        subAtFetchCount.push(fetches);
        store.dropPlotsNotIn(ids);
      },
    });
    factory.buildPanes(
      {
        wozduh: { chart: { addLineSeries() { return fakeLine(events, 'line'); } } },
        rsx: { chart: { addLineSeries() { return fakeLine(events, 'rsx'); } } },
      },
      {
        pane_osc: [
          { id: 'woz_vol_rsi_ema12', hostId: 'wozduh', kind: 'line', renderOptions: { defaultVisible: true } },
          { id: 'woz_rsi_close_ema7', hostId: 'wozduh', kind: 'line', renderOptions: { defaultVisible: true } },
        ],
      },
    );

    factory.setSeriesVisible('woz_rsi_close_ema7', false);
    assert.ok(!store.snapshot().plots.woz_rsi_close_ema7, 'hide must drop unused woz_ column');
    assert.ok(store.snapshot().plots.woz_vol_rsi_ema12, 'sibling demand must keep its column');

    store.appendTick({
      time: 30,
      open: 1, high: 1, low: 1, close: 1, volume: 1,
      plots: { woz_rsi_close_ema7: 99 },
    });
    assert.ok(!store.snapshot().plots.woz_rsi_close_ema7,
      'live ticks must not recreate a dropped plot column');

    await factory.setSeriesVisible('woz_rsi_close_ema7', true);
    assert.strictEqual(fetches, 1);
    assert.ok(subAtFetchCount[subAtFetchCount.length - 1] >= 1,
      'WS/demand notify must wait until historical fetch finished (first-load batch order)');
    assert.deepStrictEqual(store.snapshot().plots.woz_rsi_close_ema7, [7, 17, 27]);
    const restored = events.filter((e) => e.op === 'setData' && e.values && e.values.includes(7));
    assert.ok(restored.length >= 1, 're-enable must setData historical values, not only the tip');
  });
}

run().then(() => {
  console.log('m2_step4_extra_plot_fetch_test ok');
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
