/**
 * MTF plot-demand ownership: per-MarketKey WS slots, no tick-synthesized columns.
 * Run: node web/mtf_plot_demand_routing_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ColumnarStore } = require('./columnar-store.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ws.js'), 'utf8');
const storeSrc = fs.readFileSync(path.join(__dirname, 'columnar-store.js'), 'utf8');

test('subscribe payload carries slotsByTf', () => {
  assert.ok(ws.includes('slotsByTf'));
  assert.ok(boot.includes('ChartAdapter.requestedPlotIdsByTimeframe'));
  assert.ok(boot.includes('WS.subscribe(tf, tf, slots, facts, extra, slotsByTf)'));
});

test('demand grouping is by timeframe, drop union uses demandSlotIds', () => {
  assert.ok(core.includes('function requestedPlotIdsByTimeframe'));
  assert.ok(core.includes('function demandSlotIds'));
  const union = core.slice(
    core.indexOf('function unionRequestedPlotIdsForStore'),
    core.indexOf('function scaleHostIdFor'),
  );
  assert.ok(union.includes('demandSlotIds()'));
});

test('appendTick does not allocate a new plot column', () => {
  global.chartTime = (t) => Number(t);
  const store = new ColumnarStore();
  store.replaceMonolith({
    times: [10, 20, 30],
    candles: { open: [1, 1, 1], high: [1, 1, 1], low: [1, 1, 1], close: [1, 1, 1], volume: [1, 1, 1] },
    plots: { woz_vol_rsi_ema12: [1, 2, 3] },
  }, { commitPaired: true });
  store.appendTick({
    time: 30,
    open: 1, high: 1, low: 1, close: 1, volume: 1,
    plots: { woz_rsi_close_ema7: 99, woz_vol_rsi_ema12: 4 },
  });
  const snap = store.snapshot();
  assert.strictEqual(snap.plots.woz_vol_rsi_ema12[2], 4);
  assert.ok(!snap.plots.woz_rsi_close_ema7);
  assert.ok(!storeSrc.includes('if (!this._plots[id]) this._plots[id] = new Array(n).fill(absent)'));
});

console.log('mtf_plot_demand_routing_test ok');
