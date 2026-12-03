'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ChartSlot = require('./ui/chart-slot.js');
const Workspace = require('./ui/workspace.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const ws = read('ui/workspace.js');
const css = read('style.css');
const html = read('index.html');
const extraBar = ws.slice(ws.indexOf('function buildSlotDom'), ws.indexOf('function bindToolbar'));
const primaryBar = ws.slice(ws.indexOf('function wrapPrimary'), ws.indexOf('function copyLiveRsxVis'));
const maxFn = ws.slice(ws.indexOf('function maximize('), ws.indexOf('function restore('));
const restoreFn = ws.slice(ws.indexOf('function restore('), ws.indexOf('function currentOneColHeights'));

test('maximize control sits left of close on extra headers, right-edge pin', () => {
  const maxCall = extraBar.indexOf('maximizeButtonHtml()');
  const closeAt = extraBar.indexOf('data-slot-remove');
  assert.ok(maxCall > 0);
  assert.ok(closeAt > maxCall);
  assert.ok(!extraBar.slice(maxCall, closeAt).includes('data-slot-up'));
  assert.ok(ws.includes('data-slot-maximize'));
  assert.ok(css.includes('.chart-slot-btn--maximize'));
  assert.ok(css.includes('margin-left: auto'));
  assert.ok(primaryBar.includes('maximizeButtonHtml()'));
  assert.ok(!primaryBar.includes('data-slot-remove'));
});

test('maximize is presentation only: no destroy, hydrate, fitContent, or initSlot', () => {
  assert.ok(!maxFn.includes('destroySlot'));
  assert.ok(!maxFn.includes('hydrate('));
  assert.ok(!maxFn.includes('fitContent'));
  assert.ok(!maxFn.includes('initSlot'));
  assert.ok(!restoreFn.includes('destroySlot'));
  assert.ok(!restoreFn.includes('hydrate('));
  assert.ok(!restoreFn.includes('fitContent'));
  assert.ok(ws.includes('applyMaximizedLayout'));
  assert.ok(ws.includes("host.style.display = id === slotId ? '' : 'none'"));
  assert.ok(ws.includes('workspace-grid--maximized'));
  assert.ok(!ws.includes('fitContent'));
});

test('close still removes extras; maximize does not', () => {
  assert.ok(ws.includes("querySelector('[data-slot-remove]')"));
  const bind = ws.slice(ws.indexOf('function bindToolbar'), ws.indexOf('function wrapPrimary'));
  assert.ok(bind.includes("remove(slotId)"));
  assert.ok(bind.includes('maximize(slotId)'));
});

test('toggle maximize/restore keeps cols and 1-col row heights', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '4h' });
  Workspace._installRuntimeForTests('slot-2', {});
  Workspace._installRuntimeForTests('slot-3', {});
  Workspace.setCols(2);
  assert.strictEqual(Workspace.maximize('slot-2'), true);
  assert.strictEqual(Workspace.maximizedSlot(), 'slot-2');
  assert.strictEqual(Workspace.maximize('slot-3'), true);
  assert.strictEqual(Workspace.maximizedSlot(), 'slot-3');
  assert.strictEqual(Workspace.restore(), true);
  assert.strictEqual(Workspace.maximizedSlot(), null);
  assert.strictEqual(Workspace.cols(), 2);
  assert.deepStrictEqual(Workspace.slots(), ['primary', 'slot-2', 'slot-3']);

  Workspace._resetForTests();
  ChartSlot._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '4h' });
  Workspace._installRuntimeForTests('slot-2', {});
  Workspace._installRuntimeForTests('slot-3', {});
  Workspace.setCols(1);
  const heights = Workspace.splitAdjacentRows(0, 80, {
    slotCount: 3,
    columns: 1,
    boardWidth: 800,
    boardHeight: 1400,
  });
  assert.ok(heights);
  assert.strictEqual(Workspace.maximize('primary'), true);
  assert.strictEqual(Workspace.maximize('primary'), true);
  assert.strictEqual(Workspace.maximizedSlot(), null);
  assert.deepStrictEqual(Workspace.oneColRowHeights(), heights);
});

test('same-slot click restores; cache bumped', () => {
  assert.ok(html.includes('workspace.js?v=1.8.1-last-row-grip'));
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  assert.strictEqual(Workspace.maximize('missing'), false);
  assert.strictEqual(Workspace.restore(), false);
});

test('resizeAll still walks every slot after layout (including restore)', () => {
  const apply = ws.slice(ws.indexOf('function applyLayout()'), ws.indexOf('function applyMaximizedLayout'));
  assert.ok(apply.includes('scheduleResizeAll()'));
  const resize = ws.slice(ws.indexOf('function resizeAll()'), ws.indexOf('function hostSelectors'));
  assert.ok(resize.includes('ChartAdapter.resizeSlot(id)'));
  assert.ok(resize.includes('order.forEach'));
});

console.log('m2_e_maximize_restore_test ok');
