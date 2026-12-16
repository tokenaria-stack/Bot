/**
 * EXTRA SLOT MICROSCOPE V1 — extra prepend must not B3-pin the island tip.
 * Run: node web/extra_slot_microscope_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
const { ColumnarStore } = require('./columnar-store.js');
const { ChartCompositor } = require('./chart-compositor.js');
const { RenderScheduler } = require('./render-scheduler.js');
const ViewportManager = require('./ui/viewport-manager.js');
const TimeCamera = require('./ui/time-camera.js');

global.ChartDataStore = ChartDataStore;
global.ViewportManager = ViewportManager;
global.TimeCamera = TimeCamera;

function test(name, fn) {
  fn();
  console.log('OK', name);
}

async function testAsync(name, fn) {
  await fn();
  console.log('OK', name);
}

const compositorSrc = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');

const IV = 3600;
const T0 = 1_586_048_400;

function monolith(n, startSec) {
  const times = Array.from({ length: n }, (_, i) => startSec + i * IV);
  const ones = times.map(() => 1);
  return {
    times,
    candles: { open: ones, high: ones, low: ones, close: ones, volume: ones },
    plots: {},
  };
}

function waitIdle(sched) {
  return new Promise((resolve) => {
    sched.whenIdle(resolve);
  });
}

function installRaf() {
  const prev = global.requestAnimationFrame;
  global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  return () => { global.requestAnimationFrame = prev; };
}

function stubAdapter(slotId, state) {
  global.ChartAdapter = {
    setLiveUpdating() {},
    getVisibleLogicalRange() {
      return TimeCamera.for(slotId).getCanonicalVisibleRange();
    },
    refreshOscillatorPaneChrome() {},
    applyFullData() { state.paints += 1; },
    applyLiveAnnotationLayer() {},
    refreshLiveDecoration() {},
    setNavigatorOverlay() {},
    pinLiveTimeView(ctx) {
      state.pins.push({
        ctx,
        range: TimeCamera.for(ctx).getCanonicalVisibleRange(),
      });
      return true;
    },
    forceVisibleLogicalRange(ctx, range) {
      state.forces.push({ ctx, from: range.from, to: range.to });
      const cam = TimeCamera.for(ctx);
      cam.commit({
        visibleRange: { from: range.from, to: range.to },
        sourceHostId: 'system',
      }, { force: true });
      return true;
    },
  };
}

test('extra paging still uses captured market-time prepend restore', () => {
  const page = ws.slice(ws.indexOf('async function pageExtraHistory'), ws.indexOf('async function coverTowardTime'));
  assert.ok(page.includes('extraCaptureViewportAtMerge'));
  assert.ok(page.includes("mode: 'prepend'"));
  assert.ok(!page.includes('seekHistoryIsland'));
});

test('extra prepend rejects B3 by slot identity, not windowMode', () => {
  const sync = compositorSrc.slice(
    compositorSrc.indexOf('  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {'),
    compositorSrc.indexOf('  _publishPrependViewportFacts(paintSnapshot, viewportAnchor'),
  );
  assert.ok(sync.includes("resolved.caseId === 'B3'"));
  assert.ok(sync.includes('_isExtraSlot()'));
  assert.ok(!sync.includes("windowMode === 'history'"));
  assert.ok(compositorSrc.includes('_omitPinUntilExtraRestore'));
});

(async () => {
  await testAsync('captured market time still in series restores that window after whenIdle', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(3000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({ visibleRange: { from: 50, to: 200 }, sourceHostId: 'system' }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'left',
      viewportAnchor: {
        anchorTimeMs: times[50] * 1000,
        rightTimeMs: times[200] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.ok(state.forces.length >= 1);
    const got = cam.getCanonicalVisibleRange();
    assert.ok(Math.abs(got.from - 50) < 1);
    assert.ok(Math.abs(got.to - 200) < 1);
    restoreRaf();
  });

  await testAsync('pruned capture (B3) does not force or pin the extra tip', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(3000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({ visibleRange: { from: 100, to: 250 }, sourceHostId: 'system' }, { force: true });
    const before = cam.getCanonicalVisibleRange();
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const last = store.lastTimeSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'left',
      viewportAnchor: {
        anchorTimeMs: (last + 800 * IV) * 1000,
        rightTimeMs: (last + 950 * IV) * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.strictEqual(state.forces.length, 0, 'must not force B3 tip range');
    assert.strictEqual(state.pins.length, 0, 'must not pin stale tip after failed extra restore');
    const after = cam.getCanonicalVisibleRange();
    assert.strictEqual(after.from, before.from);
    assert.strictEqual(after.to, before.to);
    assert.ok(after.to < 2800, 'must not snap to 2850–3000');
    restoreRaf();
  });

  await testAsync('primary B3 still tip-anchors (unchanged)', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(500, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('primary');
    cam.bind({ applyCommitted: () => {} });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('primary', state);
    const cc = new ChartCompositor({ store, slotId: 'primary' });
    const sched = new RenderScheduler(cc);
    const last = store.lastTimeSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'left',
      viewportAnchor: {
        anchorTimeMs: (last + 800 * IV) * 1000,
        rightTimeMs: (last + 1200 * IV) * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.ok(state.forces.length >= 1);
    const got = state.forces[0];
    assert.ok(got.to > 400, 'primary B3 still uses data tip');
    restoreRaf();
  });

  await testAsync('another extra camera is not written by slot-2 restore', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(3000, T0), { commitPaired: true, windowMode: 'live' });
    const a = TimeCamera.for('slot-2');
    const b = TimeCamera.for('slot-3');
    a.bind({ applyCommitted: () => {} });
    b.bind({ applyCommitted: () => {} });
    a.commit({ visibleRange: { from: 50, to: 200 }, sourceHostId: 'system' }, { force: true });
    b.commit({ visibleRange: { from: 10, to: 40 }, sourceHostId: 'system' }, { force: true });
    const otherBefore = b.getCanonicalVisibleRange();
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'left',
      viewportAnchor: {
        anchorTimeMs: times[50] * 1000,
        rightTimeMs: times[200] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    const otherAfter = b.getCanonicalVisibleRange();
    assert.strictEqual(otherAfter.from, otherBefore.from);
    assert.strictEqual(otherAfter.to, otherBefore.to);
    restoreRaf();
  });

  console.log('extra_slot_microscope_test: ALL PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
