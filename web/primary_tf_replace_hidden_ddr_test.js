'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { DDRFactory } = require('./series-factory.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

function fakeLine(events, id) {
  return {
    setData(points) { events.push({ op: 'setData', id, points: points.slice() }); },
    update(pt) { events.push({ op: 'update', id, pt }); },
    applyOptions() {},
    priceScale() { return { applyOptions() {} }; },
  };
}

test('hidden series receives 10m data on TF replace; ordinary hydrate/tick still skip', () => {
  const events = [];
  const factory = new DDRFactory();
  factory.buildPanes(
    { wozduh: { chart: { addLineSeries() { return fakeLine(events, 'woz_rsi_close_ema7'); } } } },
    { pane_osc: [{
      id: 'woz_rsi_close_ema7',
      hostId: 'wozduh',
      kind: 'line',
      renderOptions: { defaultVisible: true },
    }] },
  );
  factory.hydrateFromColumnar({
    times: [1320, 1380],
    plots: { woz_rsi_close_ema7: [1, 2] },
  });
  factory.applyHydratedData();
  factory.setSeriesVisible('woz_rsi_close_ema7', false);
  events.length = 0;

  factory.hydrateFromColumnar({
    times: [1200, 1800],
    plots: { woz_rsi_close_ema7: [10, 20] },
  }, { attachedSeries: true });
  factory.applyTimeframeReplace();

  const replaced = events.filter((e) => e.op === 'setData');
  assert.strictEqual(replaced.length, 1);
  assert.deepStrictEqual(replaced[0].points.map((p) => p.time), [1200, 1800]);
  assert.deepStrictEqual(replaced[0].points.map((p) => p.value), [10, 20]);

  events.length = 0;
  factory.hydrateFromColumnar({
    times: [1200, 1800],
    plots: { woz_rsi_close_ema7: [11, 21] },
  });
  factory.applyHydratedData();
  factory.updateTick(1860, { woz_rsi_close_ema7: 22 });
  assert.ok(!events.some((e) => e.op === 'setData' || e.op === 'update'));
});

test('TF replace setData([]) when the new column is absent, including hidden', () => {
  const events = [];
  const factory = new DDRFactory();
  factory.buildPanes(
    { wozduh: { chart: { addLineSeries() { return fakeLine(events, 'woz_rsi_close_ema7'); } } } },
    { pane_osc: [{
      id: 'woz_rsi_close_ema7',
      hostId: 'wozduh',
      kind: 'line',
      renderOptions: { defaultVisible: true },
    }] },
  );
  factory.hydrateFromColumnar({ times: [60, 120], plots: { woz_rsi_close_ema7: [1, 2] } });
  factory.applyHydratedData();
  factory.setSeriesVisible('woz_rsi_close_ema7', false);
  events.length = 0;
  factory.hydrateFromColumnar({ times: [600], plots: {} }, { attachedSeries: true });
  factory.applyTimeframeReplace();
  assert.deepStrictEqual(events.filter((e) => e.op === 'setData').pop().points, []);
});

test('primary loadDashboard full paint is the only compositor TF-replace caller', () => {
  const compositor = read('chart-compositor.js');
  const apply = compositor.slice(compositor.indexOf('_applyDdrPlots(snapshot, intent)'));
  assert.ok(apply.includes('intent.timeframeReplace === true'));
  assert.ok(apply.includes('applyTimeframeReplace'));
  assert.ok(apply.includes('applyHydratedData'));
  const indicators = compositor.slice(
    compositor.indexOf('  _flushIndicators(intent) {'),
    compositor.indexOf('  _flushDelta(intent) {'),
  );
  assert.ok(indicators.includes('this._applyDdrPlots(snapshot)'));
  assert.ok(!indicators.includes('timeframeReplace'));
  const prepend = compositor.slice(
    compositor.indexOf('  _flushPrepend(storeData, snapshot, intent) {'),
    compositor.indexOf('  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {'),
  );
  assert.ok(prepend.includes('this._applyDdrPlots(snapshot)'));
  assert.ok(!prepend.includes('timeframeReplace'));
  const boot = read('boot.js');
  const load = boot.slice(boot.indexOf('async function loadDashboard'), boot.indexOf('window.seekHistoryIsland'));
  assert.ok(load.includes('timeframeReplace: true'));
  const workspace = read('ui/workspace.js');
  assert.ok(!workspace.includes('timeframeReplace'));
});

console.log('primary_tf_replace_hidden_ddr_test ok');
