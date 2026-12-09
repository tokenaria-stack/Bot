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
    applyOptions() {},
    priceScale() { return { applyOptions() {} }; },
  };
}

test('missing new-TF column setData([]) so LWC cannot keep old points', () => {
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
  factory.hydrateFromColumnar({ times: [10, 20], plots: { woz_rsi_close_ema7: [1, 2] } });
  factory.applyHydratedData();
  factory.hydrateFromColumnar({ times: [100], plots: {} });
  factory.applyHydratedData();
  const sets = events.filter((e) => e.op === 'setData');
  assert.ok(sets.length >= 2);
  const last = sets[sets.length - 1];
  assert.deepStrictEqual(last.points, []);
});

test('compositor oscillator chrome uses the slot context', () => {
  const src = read('chart-compositor.js');
  assert.ok(src.includes('refreshOscillatorPaneChrome(this.chartContext())'));
  assert.ok(!src.includes('refreshOscillatorPaneChrome();'));
  const core = read('chart-core.js');
  const api = core.slice(core.indexOf('refreshOscillatorPaneChrome(context)'));
  assert.ok(api.includes('slotState(context)'));
});

test('extra TF change paints once after layout, no second FreshLive helper', () => {
  const ws = read('ui/workspace.js');
  const fn = ws.slice(ws.indexOf('async function setSlotTimeframe'), ws.indexOf('function setCols'));
  assert.ok(fn.includes("hydrate(id, { paint: false })"));
  assert.ok(fn.includes("viewport: 'fresh'"));
  assert.ok(!fn.includes('proposeSlotFreshLive(id)'));
  assert.ok(!fn.includes('fitContent'));
});

console.log('m2_step2_tf_stale_series_test ok');
