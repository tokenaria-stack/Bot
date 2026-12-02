/**
 * ADR-020 ScaleController unit tests (Node).
 * Run: node web/scale_controller_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ScaleController = require('./ui/scale-controller.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function memoryStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

function countingStorage(seed) {
  const store = memoryStorage(seed);
  let writes = 0;
  const innerSet = store.setItem.bind(store);
  store.setItem = (k, v) => {
    writes += 1;
    innerSet(k, v);
  };
  store.writes = () => writes;
  return store;
}

function fakeChart(initialAuto = true) {
  let auto = initialAuto;
  let mode = 0;
  let applies = 0;
  return {
    priceScale() {
      return {
        options: () => ({ autoScale: auto }),
        applyOptions: (opts) => {
          applies += 1;
          if (Object.prototype.hasOwnProperty.call(opts, 'autoScale')) auto = !!opts.autoScale;
          if (Object.prototype.hasOwnProperty.call(opts, 'mode')) mode = opts.mode;
        },
        width: () => 64,
        _mode: () => mode,
        _auto: () => auto,
        _applies: () => applies,
        _setAutoSilent: (v) => { auto = !!v; },
      };
    },
  };
}

// ─── Pure repairScalePrefs ───────────────────────────────────────────────────

test('repair: Auto OFF without range → Auto ON, preserve Log, dirty', () => {
  const { prefs, dirty } = ScaleController.repairScalePrefs({
    version: 3,
    panes: { price: { isAuto: false, isLog: true } },
  });
  assert.strictEqual(dirty, true);
  assert.strictEqual(prefs.panes.price.isAuto, true);
  assert.strictEqual(prefs.panes.price.isLog, true);
});

test('repair: Auto OFF with valid manualRange unchanged', () => {
  const input = {
    version: 3,
    panes: {
      price: { isAuto: false, isLog: false, manualRange: { min: 100, max: 200 } },
    },
  };
  const { prefs, dirty } = ScaleController.repairScalePrefs(input);
  assert.strictEqual(dirty, false);
  assert.strictEqual(prefs.panes.price.isAuto, false);
  assert.deepStrictEqual(prefs.panes.price.manualRange, { min: 100, max: 200 });
});

test('repair: Auto ON unchanged', () => {
  const { prefs, dirty } = ScaleController.repairScalePrefs({
    version: 3,
    panes: { price: { isAuto: true, isLog: true } },
  });
  assert.strictEqual(dirty, false);
  assert.strictEqual(prefs.panes.price.isAuto, true);
  assert.strictEqual(prefs.panes.price.isLog, true);
});

test('repair: footer Auto OFF without range → Auto ON', () => {
  const { prefs, dirty } = ScaleController.repairScalePrefs({
    version: 3,
    panes: { rsx: { isAuto: false, isLog: false } },
  });
  assert.strictEqual(dirty, true);
  assert.strictEqual(prefs.panes.rsx.isAuto, true);
});

test('repair: invalid manualRange (min>=max) repairs Auto ON', () => {
  const { prefs, dirty } = ScaleController.repairScalePrefs({
    version: 3,
    panes: { price: { isAuto: false, manualRange: { min: 5, max: 5 } } },
  });
  assert.strictEqual(dirty, true);
  assert.strictEqual(prefs.panes.price.isAuto, true);
  assert.deepStrictEqual(prefs.panes.price.manualRange, { min: 5, max: 5 });
});

test('repair: preserves unknown forward-compat fields', () => {
  const { prefs, dirty } = ScaleController.repairScalePrefs({
    version: 3,
    panes: {
      price: { isAuto: false, isLog: true, scaleGroup: 'macd', meta: { v: 1 } },
    },
  });
  assert.strictEqual(dirty, true);
  assert.strictEqual(prefs.panes.price.scaleGroup, 'macd');
  assert.deepStrictEqual(prefs.panes.price.meta, { v: 1 });
});

test('repair: idempotent second pass dirty=false', () => {
  const first = ScaleController.repairScalePrefs({
    version: 3,
    panes: { price: { isAuto: false, isLog: true } },
  });
  assert.strictEqual(first.dirty, true);
  const second = ScaleController.repairScalePrefs(first.prefs);
  assert.strictEqual(second.dirty, false);
  assert.strictEqual(second.prefs.panes.price.isAuto, true);
  assert.strictEqual(second.prefs.panes.price.isLog, true);
});

test('hasValidManualRange socket', () => {
  assert.strictEqual(ScaleController.hasValidManualRange({}), false);
  assert.strictEqual(ScaleController.hasValidManualRange({ manualRange: { min: 1, max: 2 } }), true);
  assert.strictEqual(ScaleController.hasValidManualRange({ manualRange: { min: 2, max: 1 } }), false);
});

// ─── Hydrate / migrate ───────────────────────────────────────────────────────

test('v2 migrate Auto OFF+Log → repair once to Auto ON; second init no rewrite', () => {
  const store = countingStorage({
    [ScaleController.STORAGE_KEY_LEGACY]: JSON.stringify({ isAuto: false, isLog: true }),
  });
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, true);
  assert.strictEqual(ScaleController.getState('live', 'price').isLog, true);
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, true);
  const raw = JSON.parse(store.getItem(ScaleController.STORAGE_KEY));
  assert.strictEqual(raw.panes.price.isAuto, true);
  assert.strictEqual(raw.panes.price.isLog, true);
  const writesAfterFirst = store.writes();
  assert.ok(writesAfterFirst >= 1, 'first hydrate persists repair');

  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  assert.strictEqual(store.writes(), writesAfterFirst, 'second init does not rewrite healthy prefs');
});

test('v3 invalid Auto OFF repairs on init and persists once', () => {
  const store = countingStorage({
    [ScaleController.STORAGE_KEY]: JSON.stringify({
      version: 3,
      panes: { price: { isAuto: false, isLog: true } },
    }),
  });
  ScaleController._resetForTests({ storage: store });
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, true);
  assert.strictEqual(ScaleController.getState('live', 'price').isLog, true);
  const writes = store.writes();
  assert.strictEqual(writes, 1);
  ScaleController.init({ storage: store });
  assert.strictEqual(store.writes(), 1);
});

test('v3 Auto OFF + valid manualRange survives init', () => {
  const store = countingStorage({
    [ScaleController.STORAGE_KEY]: JSON.stringify({
      version: 3,
      panes: {
        price: { isAuto: false, isLog: false, manualRange: { min: 10, max: 20 } },
      },
    }),
  });
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, false);
  assert.deepStrictEqual(ScaleController.getState('live', 'price').manualRange, { min: 10, max: 20 });
  assert.strictEqual(store.writes(), 0);
});

test('register HostID; toggleAuto independent; toggleLog blocked when allowLog false', () => {
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });

  const price = fakeChart(true);
  const rsx = fakeChart(true);
  ScaleController.register({
    context: 'live', hostId: 'price', chart: price, allowLog: true, scaleGroup: 'price',
  });
  ScaleController.register({
    context: 'live', hostId: 'rsx', chart: rsx, allowLog: false,
  });

  assert.strictEqual(ScaleController.toggleAuto('live', 'rsx'), true);
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, false);
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, true);
  assert.strictEqual(rsx.priceScale()._auto(), false);
  assert.strictEqual(price.priceScale()._auto(), true);

  assert.strictEqual(ScaleController.toggleLog('live', 'rsx'), false);
  assert.strictEqual(ScaleController.getState('live', 'rsx').isLog, false);
  assert.strictEqual(ScaleController.toggleLog('live', 'price'), true);
  assert.strictEqual(ScaleController.getState('live', 'price').isLog, true);
});

test('footer manual Auto OFF tracked; restore repair still heals without manualRange', () => {
  const store = countingStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  const rsx = fakeChart(true);
  ScaleController.register({
    context: 'live', hostId: 'rsx', chart: rsx, allowLog: false,
  });
  // Simulate LWC turning autoScale off after Y-axis drag (attachManualScaleWatch path).
  ScaleController.setPanePrefs('rsx', { isAuto: false });
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, false);
  assert.strictEqual(rsx.priceScale()._auto(), false);
  const mid = JSON.parse(store.getItem(ScaleController.STORAGE_KEY));
  assert.strictEqual(mid.panes.rsx.isAuto, false, 'in-session Manual persists');

  // Reload: invalid Manual (no manualRange) must repair — invariant unchanged.
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, true);
  assert.strictEqual(JSON.parse(store.getItem(ScaleController.STORAGE_KEY)).panes.rsx.isAuto, true);
});

test('footer Auto OFF + valid manualRange survives restore', () => {
  const store = countingStorage({
    [ScaleController.STORAGE_KEY]: JSON.stringify({
      version: 3,
      panes: {
        rsx: { isAuto: false, isLog: false, manualRange: { min: -5, max: 105 } },
      },
    }),
  });
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, false);
  assert.strictEqual(store.writes(), 0);
});

test('future hostId atr needs no controller change', () => {
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  const atr = fakeChart();
  ScaleController.register({
    context: 'live', hostId: 'atr', chart: atr, allowLog: false, scaleGroup: 'atr',
  });
  ScaleController.toggleAuto('live', 'atr');
  assert.strictEqual(ScaleController.getState('live', 'atr').isAuto, false);
  assert.strictEqual(atr.priceScale()._auto(), false);
});

test('legacy register(context, chart, host) maps to price', () => {
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  const chart = fakeChart();
  ScaleController.register('live', chart, null);
  ScaleController.toggleLog('live', 'price');
  assert.strictEqual(ScaleController.getState('live', 'price').isLog, true);
});

test('observation sync copies LWC Auto off without applyBinding', () => {
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  const chart = fakeChart(true);
  ScaleController.register({
    context: 'live', hostId: 'price', chart, allowLog: true,
  });
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, true);
  const afterRegister = chart.priceScale()._applies();
  chart.priceScale()._setAutoSilent(false);
  const changed = ScaleController.syncPanePrefsFromChart('price', chart);
  assert.strictEqual(changed, true);
  assert.strictEqual(ScaleController.getState('live', 'price').isAuto, false);
  assert.strictEqual(chart.priceScale()._auto(), false);
  assert.strictEqual(chart.priceScale()._applies(), afterRegister, 'must not echo applyOptions');
});

test('computePaneBands puts Wozduh and RSX legends at pane tops, not wrap origin', () => {
  const bands = ScaleController.computePaneBands([467, 187, 156]);
  assert.strictEqual(bands[0].top, 0);
  assert.strictEqual(bands[1].top, 468);
  assert.strictEqual(bands[2].top, 656);
  assert.ok(bands[1].top > bands[0].height);
});

test('computeScaleControlTops places each control inside its native pane band', () => {
  const heights = [467, 187, 156];
  const tops = ScaleController.computeScaleControlTops(heights, { controlHeight: 18 });
  assert.strictEqual(tops.length, 3);
  assert.ok(tops[0] >= 2 && tops[0] + 18 <= 467, 'price control in price pane');
  const wozY = 467 + 1;
  assert.ok(tops[1] >= wozY && tops[1] + 18 <= wozY + 187, 'wozduh control in wozduh pane');
  const rsxY = wozY + 187 + 1;
  assert.ok(tops[2] >= rsxY && tops[2] + 18 <= rsxY + 156, 'rsx control in rsx pane');
  assert.ok(tops[0] < tops[1] && tops[1] < tops[2]);
});

test('resolvePaneHeights treats stretch 0 as zero height, not a fake band', () => {
  const h = ScaleController.resolvePaneHeights([400, 0, 0], [3, 0, 1], 500);
  assert.strictEqual(h[1], 0);
  assert.ok(h[0] > 0 && h[2] > 0);
});

test('resolvePaneHeights uses stretch when getHeight is still 0', () => {
  const h = ScaleController.resolvePaneHeights([812, 0, 0], [3, 1.2, 1], 836);
  assert.strictEqual(h.length, 3);
  assert.ok(h[0] > h[1] && h[1] > h[2] * 0.9);
  assert.strictEqual(h[0] + h[1] + h[2], 836);
  const live = ScaleController.resolvePaneHeights([467, 187, 156], [3, 1.2, 1], 836);
  assert.deepStrictEqual(live, [467, 187, 156]);
});

test('paneKeyFromScaleAttr maps slot hosts to native panes', () => {
  assert.strictEqual(ScaleController.paneKeyFromScaleAttr('price'), 'price');
  assert.strictEqual(ScaleController.paneKeyFromScaleAttr('wozduh'), 'wozduh');
  assert.strictEqual(ScaleController.paneKeyFromScaleAttr('slot-2-rsx'), 'rsx');
  assert.strictEqual(ScaleController.paneKeyFromScaleAttr('slot-3-wozduh'), 'wozduh');
});

test('shared chart: pane scales stay isolated; Price Log does not leak to oscillators', () => {
  globalThis.LightweightCharts = { PriceScaleMode: { Normal: 0, Logarithmic: 1 } };
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  ScaleController.setPanePrefs('price', { isAuto: true, isLog: true });
  ScaleController.setPanePrefs('wozduh', { isAuto: true, isLog: false });
  ScaleController.setPanePrefs('rsx', { isAuto: true, isLog: false });

  function makeScale(mode0) {
    let auto = true;
    let mode = mode0;
    return {
      options: () => ({ autoScale: auto, mode }),
      applyOptions: (opts) => {
        if (Object.prototype.hasOwnProperty.call(opts, 'autoScale')) auto = !!opts.autoScale;
        if (Object.prototype.hasOwnProperty.call(opts, 'mode')) mode = opts.mode;
      },
      _mode: () => mode,
      _auto: () => auto,
    };
  }
  const priceScale = makeScale(1);
  const wozScale = makeScale(1);
  const rsxScale = makeScale(1);
  const chart = { priceScale: () => priceScale };
  ScaleController.register({
    context: 'live', hostId: 'price', chart, pane: { priceScale: () => priceScale }, allowLog: true,
  });
  ScaleController.register({
    context: 'live', hostId: 'wozduh', chart, pane: { priceScale: () => wozScale }, allowLog: false,
  });
  ScaleController.register({
    context: 'live', hostId: 'rsx', chart, pane: { priceScale: () => rsxScale }, allowLog: false,
  });
  assert.strictEqual(priceScale._mode(), 1, 'Price Log ON stays Logarithmic');
  assert.strictEqual(wozScale._mode(), 0, 'Wozduh forced Normal');
  assert.strictEqual(rsxScale._mode(), 0, 'RSX forced Normal');
  assert.strictEqual(priceScale._auto(), true);
  assert.strictEqual(wozScale._auto(), true);
  assert.strictEqual(rsxScale._auto(), true);

  ScaleController.setPanePrefs('price', { isLog: false });
  assert.strictEqual(priceScale._mode(), 0, 'Price Log OFF → Normal');
  assert.strictEqual(wozScale._mode(), 0);
  assert.strictEqual(rsxScale._mode(), 0);
});

test('toggleAuto still commands the chart', () => {
  const store = memoryStorage();
  ScaleController._resetForTests({ storage: store });
  ScaleController.init({ storage: store });
  const chart = fakeChart(true);
  ScaleController.register({
    context: 'live', hostId: 'rsx', chart, allowLog: false,
  });
  const n = chart.priceScale()._applies();
  ScaleController.toggleAuto('live', 'rsx');
  assert.strictEqual(ScaleController.getState('live', 'rsx').isAuto, false);
  assert.ok(chart.priceScale()._applies() > n);
});

test('watcher observation uses syncPanePrefsFromChart; dblclick still commands', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/scale-controller.js'), 'utf8');
  const watch = src.match(/function attachManualScaleWatch\([\s\S]*?\n  function bindButtons/);
  assert.ok(watch, 'attachManualScaleWatch found');
  const body = watch[0];
  assert.ok(body.includes('syncPanePrefsFromChart'), 'mouseup/wheel observe via syncPanePrefsFromChart');
  assert.ok(!/syncAutoFromChart[\s\S]*setPanePrefs\(hostId, \{ isAuto: autoOn \}\)/.test(body),
    'observation must not setPanePrefs/applyBinding');
  assert.ok(body.includes('setPanePrefs(hostId, { isAuto: true })'), 'dblclick reset is a command');
  const paint = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const paintFn = paint.match(/function paintCandles\([\s\S]*?\n  \}/);
  assert.ok(paintFn && !paintFn[0].includes('ScaleController.applyAll'),
    'paintCandles stays free of applyAll');
});

console.log('scale_controller_test: ALL PASS');
