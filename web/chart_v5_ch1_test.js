/**
 * LWC-V5 Chapter 1 — construction contracts (no live LWC).
 * Run: node web/chart_v5_ch1_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const layout = fs.readFileSync(path.join(__dirname, 'ui/layout-controller.js'), 'utf8');

test('production loads LWC 5.3.0 standalone only', () => {
  assert.ok(html.includes('lightweight-charts@5.3.0'));
  assert.ok(!html.includes('lightweight-charts@4.2.1'));
  assert.ok(html.includes('/lwc-v5-series.js'));
});

test('buildLiveState creates one chart and two addPane calls', () => {
  const fn = core.slice(core.indexOf('function createSlotChart'), core.indexOf('function slotChart'));
  assert.ok(fn.includes('LightweightCharts.createChart'));
  assert.ok(fn.includes('chart.addPane'));
  const adds = fn.split('addPane(true)').length - 1;
  assert.strictEqual(adds, 2);
  assert.ok(fn.includes("priceScaleOptions('wozduh'"));
  assert.ok(fn.includes("priceScaleOptions('rsx'"));
  assert.ok(fn.includes('PriceScaleMode.Normal'));
  assert.ok(fn.includes('mode: oscMode'));
  assert.ok(!core.includes('function createSlaveChart'));
  assert.ok(!core.includes('function createPriceChart'));
});

test('one timeScale apply in applyCommittedCamera', () => {
  const fn = core.slice(core.indexOf('function applyCommittedCamera'), core.indexOf('function cameraForSlot'));
  assert.ok(fn.includes('uniqueSlotCharts'));
  assert.ok(!fn.includes('live.charts.wozduh'));
});

test('getPane exists; getChart shim documented', () => {
  assert.ok(core.includes('getPane(context, hostId)'));
  assert.ok(core.includes('TEMP shim'));
  const getChart = core.slice(core.indexOf('getChart(context, hostId)'), core.indexOf('getPane(context, hostId)'));
  assert.ok(getChart.includes('void hostId'));
  assert.ok(getChart.includes('slotChart'));
});

test('destroySlot removes the slot chart once', () => {
  const fn = core.slice(core.indexOf('destroySlot(slotId)'), core.indexOf('getPriceSeries'));
  assert.ok(fn.includes('slotChart(state)'));
  assert.ok(!fn.includes("['price', 'wozduh', 'rsx']"));
});

test('LayoutController skips CSS gutters when data-lwc-panes', () => {
  assert.ok(layout.includes("data-lwc-panes") === true);
  assert.ok(layout.includes("nativePanes"));
  assert.ok(html.includes('data-lwc-panes'));
});

test('no Chapter 2 unix prepend restore in applyCommitted', () => {
  const fn = core.slice(core.indexOf('function applyCommittedCamera'), core.indexOf('function cameraForSlot'));
  assert.ok(!fn.includes('getVisibleRange'));
  assert.ok(fn.includes('setVisibleLogicalRange'));
});

const LwcSeries = require('./lwc-v5-series.js');
test('LwcSeries falls back to v4 addLineSeries in Node', () => {
  const calls = [];
  const host = {
    addLineSeries(opts) { calls.push(opts); return { kind: 'line' }; },
  };
  const s = LwcSeries.add(host, 'line', { color: '#fff' });
  assert.strictEqual(s.kind, 'line');
  assert.strictEqual(calls.length, 1);
});

console.log('all chart_v5_ch1 tests passed');
