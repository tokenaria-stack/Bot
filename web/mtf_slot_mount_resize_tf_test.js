'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const workspace = read('ui/workspace.js');
const core = read('chart-core.js');
const html = read('index.html');
const css = read('style.css');

test('resizeAll does not fitContent', () => {
  const start = workspace.indexOf('function resizeAll');
  const fn = workspace.slice(start, workspace.indexOf('function hostSelectors'));
  assert.ok(!fn.includes('fitContent'));
  assert.ok(fn.includes('ChartAdapter.resizeSlot'));
});

test('applyLayout reparents only when order changes', () => {
  assert.ok(workspace.includes('orderChanged'));
  assert.ok(workspace.includes('present.some'));
});

test('add waits for layout then initSlot then hydrate', () => {
  const start = workspace.indexOf('async function add');
  const fn = workspace.slice(start, workspace.indexOf('function remove'));
  const layout = fn.indexOf('applyLayout()');
  const wait = fn.indexOf('waitSlotLayout(id)');
  const init = fn.indexOf('ChartAdapter.initSlot');
  const hyd = fn.indexOf('hydrate(id)');
  const propose = fn.indexOf('proposeSlotFreshLive');
  assert.ok(layout < wait && wait < init && init < hyd && hyd < propose);
  assert.ok(!fn.includes('fitContent'));
});

test('extra slot DOM mounts price Wozduh and RSX overlay hosts', () => {
  assert.ok(workspace.includes('wozduh-chart-${slotId}'));
  assert.ok(workspace.includes('rsx-chart-${slotId}'));
  assert.ok(workspace.includes('price-chart-${slotId}'));
});

test('extra timeframe does not use TimeframeController', () => {
  const start = workspace.indexOf('async function setSlotTimeframe');
  const fn = workspace.slice(start, workspace.indexOf('function setCols'));
  const extra = fn.slice(fn.indexOf('ChartSlot.setTimeframe(id'));
  assert.ok(!extra.includes('TimeframeController'));
  assert.ok(!extra.includes('currentTf'));
  assert.ok(extra.includes("hydrate(id, { paint: false })"));
  assert.ok(extra.includes("viewport: 'fresh'"));
  assert.ok(!extra.includes('proposeSlotFreshLive(id)'));
  assert.ok(extra.includes('ChartAdapter.resizeSlot'));
});

test('createChart extra path refuses zero host and skips 800x720 fallback', () => {
  const start = core.indexOf('function buildLiveState');
  const fn = core.slice(start, core.indexOf('function applyPriceSeriesData') > start
    ? core.indexOf('ChartAdapter =')
    : core.length);
  assert.ok(fn.includes('extra && (!sizeRoot'));
  assert.ok(fn.includes('sizeRoot.clientWidth <= 0'));
  assert.ok(fn.includes('priceOnly: false'));
  assert.ok(!fn.includes('skipGlobalChrome'));
});

test('setVisibleLogicalRange uses slot host and TimeCamera.for', () => {
  const start = core.indexOf('setVisibleLogicalRange(context');
  const fn = core.slice(start, core.indexOf('commitTimeCamera'));
  assert.ok(fn.includes("price-chart-' + id"));
  assert.ok(fn.includes("id === PRIMARY ? 'price-chart'"));
  assert.ok(fn.includes('cameraForSlot'));
  assert.ok(!fn.includes('TimeCamera.commit'));
});

test('primary stack inside a slot has no 480px floor', () => {
  const cssSrc = css + html;
  assert.ok(cssSrc.includes('.chart-slot #charts-stack'));
  assert.ok(!html.includes('min-height: 480px'));
});

test('ChartAdapter.resizeSlot exists', () => {
  assert.ok(core.includes('resizeSlot(slotId)'));
  assert.ok(core.includes('chartStackBox(host)'));
  assert.ok(core.includes('applyChartSize(chart, box.clientWidth, box.clientHeight)'));
});

console.log('mtf_slot_mount_resize_tf_test ok');
