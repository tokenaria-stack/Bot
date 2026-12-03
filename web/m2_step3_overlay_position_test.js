/**
 * MTF Step 3 — native overlay position after slot resize and new-slot first paint.
 * Run: node web/m2_step3_overlay_position_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const sc = fs.readFileSync(path.join(__dirname, 'ui/scale-controller.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
const layout = fs.readFileSync(path.join(__dirname, 'ui/layout-controller.js'), 'utf8');
const compositor = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');

test('resizeSlot lays out native controls after applyOptions, no fitContent', () => {
  const fn = core.slice(core.indexOf('resizeSlot(slotId)'), core.indexOf('destroySlot(slotId)'));
  assert.ok(fn.includes('applyChartSize'));
  assert.ok(core.includes('chart.resize(w, h, true)'));
  assert.ok(fn.includes('requestNativeControlLayout(id)'));
  assert.ok(!fn.includes('fitContent'));
  const helper = core.slice(
    core.indexOf('function requestNativeControlLayout'),
    core.indexOf('function bindResize'),
  );
  assert.ok(helper.includes('scheduleLayoutNativeControls(ctx)'));
});

test('new extra chart lays out after first full paint, not retry guesses', () => {
  const flush = compositor.slice(
    compositor.indexOf('_flushFull(storeData, snapshot, intent)'),
    compositor.indexOf('_flushPrepend(storeData, snapshot, intent)'),
  );
  assert.ok(flush.includes('_pinSharedTimeView()'));
  assert.ok(flush.includes('requestNativeControlLayout(layoutCtx)'));
  assert.ok(flush.includes('requestAnimationFrame(afterPaintLayout)'));
  assert.ok(!sc.includes('MAX_LAYOUT_RETRIES'));
  const add = ws.slice(ws.indexOf('async function add(opts)'), ws.indexOf('function remove(slotId)'));
  const init = add.indexOf('ChartAdapter.initSlot');
  const hyd = add.indexOf('await hydrate(id)');
  assert.ok(init >= 0 && hyd > init);
});

test('scheduleLayoutNativeControls is slot-specific', () => {
  assert.ok(sc.includes('function scheduleLayoutNativeControls(ctx)'));
  assert.ok(sc.includes('function stackMatchesCtx'));
  assert.ok(sc.includes('pendingLayoutCtx'));
  assert.ok(!/setTimeout\s*\(/.test(sc.slice(sc.indexOf('function layoutNativeControls'))));
});

test('invalid measurements do not write stretch-split tops', () => {
  const body = sc.slice(
    sc.indexOf('function layoutNativeControls'),
    sc.indexOf('function scheduleLayoutNativeControls'),
  );
  assert.ok(body.includes('paneHeightsReady(measured, stretches)'));
  assert.ok(body.includes('paneHeightsAgreeWithHost(heights, hostH)'));
  assert.ok(!body.includes('resolvePaneHeights('));
});

test('pointerup does not layout unless a stack drag started', () => {
  const watch = sc.slice(
    sc.indexOf('function bindNativeLayoutWatch'),
    sc.indexOf('function syncUI'),
  );
  assert.ok(watch.includes("if (!dragging) return"));
  assert.ok(watch.includes('scheduleLayoutNativeControls()'));
});

test('grid resizeAll still uses ChartAdapter.resizeSlot per slot', () => {
  const fn = ws.slice(ws.indexOf('function resizeAll'), ws.indexOf('function hostSelectors'));
  assert.ok(fn.includes('ChartAdapter.resizeSlot(id)'));
  assert.ok(!fn.includes('fitContent'));
});

test('pane membership and CSS-grid apply schedule control layout', () => {
  assert.ok(layout.includes('scheduleLayoutNativeControls'));
  assert.ok(core.includes('requestNativeControlLayout'));
});

test('grid reflow uses pane HTMLElement geometry, not stale getHeight', () => {
  assert.ok(sc.includes('function attachPaneGeometryWatch'));
  assert.ok(sc.includes('pane.getHTMLElement'));
  assert.ok(sc.includes('paneHeightsAgreeWithHost'));
  const ScaleController = require('./ui/scale-controller.js');
  assert.strictEqual(ScaleController.paneHeightsAgreeWithHost([300, 120, 80], 556), true);
  assert.strictEqual(ScaleController.paneHeightsAgreeWithHost([500, 200, 150], 400), false);
  assert.strictEqual(ScaleController.paneHeightsAgreeWithHost([200, 80, 60], 800), false);
});

console.log('m2_step3_overlay_position_test ok');
