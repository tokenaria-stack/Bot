'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const LayoutController = require('./ui/layout-controller.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('root cause: native applyStack used to show every wrap', () => {
  const layout = read('ui/layout-controller.js');
  const native = layout.slice(layout.indexOf('if (nativePanes)'), layout.indexOf('if (maximized)'));
  assert.ok(native.includes('applyNativePaneMembership'));
  assert.ok(native.includes('participatesInStack'));
  assert.ok(native.includes('Price wrap is the single LWC host'));
  assert.ok(!/for \(const wrapId of Object\.values\(cfg\.hostWraps\)\)/.test(native));
});

test('ChartAdapter hides native panes via removePane, not stretch-0 strips', () => {
  const core = read('chart-core.js');
  const fn = core.slice(
    core.indexOf('applyNativePaneMembership(context'),
    core.indexOf('/** After DDR mount so the overlay host'),
  );
  assert.ok(fn.includes('removePane'));
  assert.ok(fn.includes('addPane'));
  assert.ok(fn.includes('releaseHost'));
  assert.ok(fn.includes('applyHydratedData'));
  assert.ok(fn.includes('hydrateFromColumnar'));
  assert.ok(fn.includes('storeForSlot') || fn.includes('marketStoreForSlot') || fn.includes('liveColumnarStore'));
  assert.ok(fn.includes('snapshot()'));
  assert.ok(fn.includes('disposeHost'));
  assert.ok(fn.includes('ddrFactoryFor'));
  assert.ok(fn.includes('WozduhExtremeBands.refresh'));
  assert.ok(fn.includes('wozduhCrossovers'));
  const wozAttach = fn.indexOf('WozduhExtremeBands.attach');
  const wozRefresh = fn.indexOf('WozduhExtremeBands.refresh');
  const buildAt = fn.indexOf('factory.buildPanes');
  assert.ok(wozAttach >= 0 && wozRefresh > wozAttach && wozAttach < buildAt,
    'Wozduh autoscale host attach+seed before DDR remount');
  assert.ok(!fn.includes('setHeight(0)'));
  assert.ok(!fn.includes('fitContent'));
  assert.ok(!fn.includes('fetchColumnar'));
  assert.ok(!fn.includes('family-eye'));
});

test('eye still goes through PaneLayout.toggle, not LegendRenderer host visibility as primary', () => {
  const legend = read('ui/legend-renderer.js');
  const bind = legend.slice(legend.indexOf('function bindEye'), legend.indexOf('function bindGear'));
  assert.ok(bind.includes('layout.toggle'));
  const layout = read('ui/layout-controller.js');
  assert.ok(layout.includes('applyNativePaneMembership'));
});

test('Ind membership is still PaneLayout.setVisible on catalog hosts', () => {
  const pane = read('ui/pane-layout.js');
  assert.ok(pane.includes('setVisible(entry.hostId, input.checked)'));
  assert.ok(pane.includes('data-pane-host'));
});

test('family-eye path is unchanged in SettingsRenderer', () => {
  const src = read('ui/settings-renderer.js');
  assert.ok(src.includes('wozduh-family-eye'));
  assert.ok(src.includes('wozduh_visibility_prefs'));
  assert.ok(!read('chart-core.js').includes('wozduh-family-eye'));
  assert.ok(!read('ui/layout-controller.js').includes('wozduh-family-eye'));
});

test('participatesInStack still decides overlay chrome independently per host', () => {
  const state = { visible: ['rsx'], fullscreenPaneId: null };
  assert.strictEqual(LayoutController.participatesInStack(state, 'price'), true);
  assert.strictEqual(LayoutController.participatesInStack(state, 'wozduh'), false);
  assert.strictEqual(LayoutController.participatesInStack(state, 'rsx'), true);
});

test('compositor hydrate after hide keeps parked Wozduh columns; remount paints them', () => {
  const { DDRFactory } = require('./series-factory.js');
  const f = new DDRFactory();
  const painted = [];
  const wozSeries = { setData(pts) { painted.push(pts); } };
  f.seriesMap.set('woz_rsi_close', {
    hostId: 'wozduh',
    series: wozSeries,
  });
  f.seriesMap.set('line_rsx', {
    hostId: 'rsx',
    series: { setData() {} },
  });
  f.hydrateFromColumnar({
    times: [1, 2],
    plots: { woz_rsi_close: [10, 20], line_rsx: [40, 50] },
  });
  f.releaseHost('wozduh');
  f.hydrateFromColumnar({
    times: [1, 2],
    plots: { woz_rsi_close: [10, 20], line_rsx: [40, 50] },
  });
  assert.strictEqual(f.hydratedData.has('woz_rsi_close'), true,
    'parked Wozduh demand must survive compositor hydrate after hide');
  f.seriesMap.set('woz_rsi_close', { hostId: 'wozduh', series: wozSeries });
  f.hydrateFromColumnar({
    times: [1, 2],
    plots: { woz_rsi_close: [10, 20], line_rsx: [40, 50] },
  });
  f.applyHydratedData();
  assert.ok(painted.length >= 1);
  assert.strictEqual(painted[painted.length - 1].length, 2);
  assert.strictEqual(painted[painted.length - 1][1].value, 20);
});

test('boot wires getColumnarSnapshot to liveColumnarStore', () => {
  const boot = read('boot.js');
  assert.ok(boot.includes('getColumnarSnapshot'));
  assert.ok(boot.includes('liveColumnarStore.snapshot'));
});

test('hide parks full Wozduh demand; remount restores every previously visible plot', () => {
  const { DDRFactory } = require('./series-factory.js');
  const { ColumnarStore } = require('./columnar-store.js');
  const bootIds = [
    'woz_rsi_hl2',
    'woz_vol_rsi_ema5',
    'woz_vol_rsi_ema12',
    'woz_rsi_close',
    'woz_rsi_close_ema7',
  ];
  const store = new ColumnarStore();
  store.applyProjection({
    times: [1, 2],
    candles: { open: [1, 1], high: [1, 1], low: [1, 1], close: [1, 1], volume: [1, 1] },
    plots: {
      woz_rsi_hl2: [10, 11],
      woz_vol_rsi_ema5: [20, 21],
      woz_vol_rsi_ema12: [30, 31],
      woz_rsi_close: [40, 41],
      woz_rsi_close_ema7: [50, 51],
      line_rsx: [60, 61],
    },
  }, { commitPaired: true });
  const painted = {};
  const f = new DDRFactory({
    getColumnarSnapshot: () => store.snapshot(),
    onSubscriptionChange: (ids) => store.dropPlotsNotIn(ids),
  });
  const host = {
    addLineSeries() {
      const rec = {
        setData(pts) { rec.pts = pts; },
        applyOptions() {},
      };
      return rec;
    },
    removeSeries() {},
  };
  const panes = {
    pane_osc: bootIds.map((id, i) => ({
      id,
      hostId: 'wozduh',
      kind: 'line',
      renderOptions: { defaultVisible: i < 4 },
    })),
    pane_rsx: [{ id: 'line_rsx', hostId: 'rsx', kind: 'line', renderOptions: { defaultVisible: true } }],
  };
  f.buildPanes({ wozduh: { chart: host, pane: host }, rsx: { chart: host, pane: host } }, panes);
  f.setSeriesVisible('woz_rsi_close_ema7', true);
  const before = [...f.seriesMap.keys()].filter((id) => f.seriesMap.get(id).hostId === 'wozduh').sort();
  assert.deepStrictEqual(before, bootIds.slice().sort());
  f.hydrateFromColumnar(store.snapshot());
  f.releaseHost('wozduh');
  const afterHide = store.snapshot().plots;
  for (const id of bootIds) {
    assert.ok(Array.isArray(afterHide[id]), `hide must keep ${id} in RAM`);
  }
  assert.ok(Array.isArray(afterHide.line_rsx));
  f.buildPanes({ wozduh: { chart: host, pane: host } }, panes);
  const after = [...f.seriesMap.keys()].filter((id) => f.seriesMap.get(id).hostId === 'wozduh').sort();
  assert.deepStrictEqual(after, before, 'remount series ids must match boot Wozduh list');
  f.hydrateFromColumnar(store.snapshot());
  for (const [id, entry] of f.seriesMap) {
    if (entry.hostId !== 'wozduh') continue;
    entry.series.setData = (pts) => { painted[id] = pts; };
  }
  f.applyHydratedData();
  for (const id of bootIds) {
    assert.ok(painted[id] && painted[id].length === 2, `${id} must receive stored points`);
  }
});

test('DDRFactory.releaseHost drops series for one host and keeps hydrated data', () => {
  const { DDRFactory } = require('./series-factory.js');
  const f = new DDRFactory();
  f.hydratedData.set('line_rsx', [{ time: 1, value: 50 }]);
  f.seriesMap.set('line_rsx', { hostId: 'rsx', chart: { removeSeries() { f._removed = true; } }, series: { setData() {} } });
  f.seriesMap.set('woz_line', { hostId: 'wozduh', chart: { removeSeries() {} }, series: { setData() {} } });
  f.releaseHost('rsx');
  assert.strictEqual(f.seriesMap.has('line_rsx'), false);
  assert.strictEqual(f.seriesMap.has('woz_line'), true);
  assert.strictEqual(f._removed, true);
  assert.strictEqual(f.hydratedData.get('line_rsx').length, 1);
});

test('M2-B extra slots no longer skipGlobalChrome', () => {
  const core = read('chart-core.js');
  const init = core.slice(core.indexOf('initSlot(slotId, selectors)'), core.indexOf('resizeSlot(slotId)'));
  assert.ok(!init.includes('skipGlobalChrome'));
});

console.log('m2_a_native_pane_visibility_test ok');
