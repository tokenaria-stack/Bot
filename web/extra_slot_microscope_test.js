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
      const cam = TimeCamera.for(ctx);
      const c = cam && typeof cam.getCanonical === 'function' ? cam.getCanonical() : null;
      state.pins.push({
        ctx,
        range: cam.getCanonicalVisibleRange(),
        barSpacing: c && c.barSpacing,
        rightOffset: c && c.rightOffset,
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
  const pre = compositorSrc.slice(
    compositorSrc.indexOf('  _flushPrepend(storeData, snapshot, intent) {'),
    compositorSrc.indexOf('  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {'),
  );
  assert.ok(pre.includes('_snapshotCanonicalSpacing'));
  assert.ok(!pre.includes('_commitCanonicalView(preMergeView)'));
  assert.ok(!pre.includes('_snapshotCanonicalView'));
  const syncB3 = compositorSrc.slice(
    compositorSrc.indexOf('  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {'),
    compositorSrc.indexOf('  _publishPrependViewportFacts(paintSnapshot, viewportAnchor'),
  );
  assert.ok(syncB3.includes('_extraB3MarketTimeRange'));
  assert.ok(pre.includes('this._omitPinUntilExtraRestore = false'));
});

test('extra right restore validates captured times against surviving series', () => {
  const pre = compositorSrc.slice(
    compositorSrc.indexOf('  _flushPrepend(storeData, snapshot, intent) {'),
    compositorSrc.indexOf('  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {'),
  );
  assert.ok(pre.includes('_applyExtraRightViewportSync'));
  assert.ok(pre.includes('extraRightFailed'));
  assert.ok(compositorSrc.includes('static capturedMarketTimeInSeries'));
  assert.ok(compositorSrc.includes('_extraRightEvictionRange'));
  const find = compositorSrc.slice(
    compositorSrc.indexOf('  static findIndexByTimeMs(timesSec, timeMs) {'),
    compositorSrc.indexOf('  static _isFiniteLogicalRange'),
  );
  assert.ok(find.includes('return 0'));
});

test('extra merge capture prefers TimeCamera canonical over LWC', () => {
  const cap = ws.slice(
    ws.indexOf('function extraVisibleLogicalRange'),
    ws.indexOf('function extraCaptureViewportAtMerge'),
  );
  assert.ok(cap.includes('getCanonicalVisibleRange'));
  assert.ok(cap.includes('extraRangeIsNavigable'));
  assert.ok(cap.indexOf('getCanonicalVisibleRange') < cap.indexOf('getVisibleLogicalRange'));
  const nav = ws.slice(
    ws.indexOf('function noteHistoryNav'),
    ws.indexOf('async function pageExtraHistory'),
  );
  assert.ok(nav.includes('extraRangeIsNavigable(range)'));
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

  await testAsync('pruned capture (B3) does not tip-snap; pins pre-merge canonical VIEW', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(3000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 100, to: 250 },
      barSpacing: 12,
      rightOffset: 2,
      sourceHostId: 'system',
    }, { force: true });
    const before = cam.getCanonicalVisibleRange();
    const beforeCanon = cam.getCanonical();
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
    assert.ok(state.forces.length >= 1, 'extra B3 must apply a market-time fallback range');
    const forced = state.forces[0];
    assert.ok(forced.from < 20, 'must not replay stale pre-merge logical 100–250');
    assert.ok(forced.to < 400, 'must not tip-snap to island end');
    assert.ok(state.pins.length >= 1, 'extra B3 must pin spacing after restore');
    const pin = state.pins[state.pins.length - 1];
    assert.strictEqual(pin.barSpacing, 12);
    assert.strictEqual(pin.rightOffset, 2);
    const after = cam.getCanonicalVisibleRange();
    assert.ok(after.from < 20);
    assert.ok(after.to < 400);
    assert.notStrictEqual(after.from, before.from);
    assert.strictEqual(cam.getCanonical().barSpacing, beforeCanon.barSpacing);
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

  await testAsync('extra right below cap restores surviving market-time window', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(3000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 50, to: 200 },
      barSpacing: 12,
      rightOffset: 2,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: times[50] * 1000,
        rightTimeMs: times[200] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    const got = cam.getCanonicalVisibleRange();
    assert.ok(Math.abs(got.from - 50) < 2);
    assert.ok(Math.abs(got.to - 200) < 2);
    assert.ok(state.pins.length >= 1);
    assert.strictEqual(state.pins[state.pins.length - 1].barSpacing, 12);
    restoreRaf();
  });

  await testAsync('extra right both times survive at cap remaps without tip jump', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(9000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 4000, to: 4150 },
      barSpacing: 8,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: times[4000] * 1000,
        rightTimeMs: times[4150] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    const got = cam.getCanonicalVisibleRange();
    assert.ok(Math.abs(got.from - 4000) < 2);
    assert.ok(Math.abs(got.to - 4150) < 2);
    assert.ok(got.to < 8000, 'must not jump to island tip');
    restoreRaf();
  });

  await testAsync('extra right left-evicted right-survives right-anchors previous width', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(9000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 100, to: 250 },
      barSpacing: 12,
      rightOffset: 2,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    const rightIdx = 4000;
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: (T0 - 500 * IV) * 1000,
        rightTimeMs: times[rightIdx] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.ok(state.forces.length >= 1);
    const forced = state.forces[0];
    assert.ok(Math.abs(forced.to - rightIdx) < 2);
    assert.ok(Math.abs((forced.to - forced.from) - 150) < 2);
    assert.ok(forced.to < 8500, 'must not tip-snap');
    const pin = state.pins[state.pins.length - 1];
    assert.strictEqual(pin.barSpacing, 12);
    restoreRaf();
  });

  await testAsync('extra right both-evicted stays on surviving head with previous width', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(9000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 100, to: 250 },
      barSpacing: 12,
      rightOffset: 2,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: (T0 - 800 * IV) * 1000,
        rightTimeMs: (T0 - 650 * IV) * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.ok(state.forces.length >= 1);
    const forced = state.forces[0];
    assert.ok(forced.from < 20);
    assert.ok(forced.to < 400);
    assert.ok(forced.to < 8000, 'must not jump to LIVE tip');
    assert.ok(Math.abs((forced.to - forced.from) - 150) < 2 || forced.from === 0);
    const after = cam.getCanonicalVisibleRange();
    assert.notStrictEqual(after.from, 100);
    restoreRaf();
  });

  await testAsync('extra right right-evicted left-survives left-anchors width', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(9000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: times[200] * 1000,
        rightTimeMs: (times[8999] + 800 * IV) * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    assert.ok(state.forces.length >= 1);
    const forced = state.forces[0];
    assert.ok(Math.abs(forced.from - 200) < 2);
    assert.ok(Math.abs((forced.to - forced.from) - 150) < 2);
    assert.ok(forced.to < 8500);
    restoreRaf();
  });

  await testAsync('extra right genuine surviving head remains valid', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(9000, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 0, to: 150 },
      barSpacing: 6,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    const times = store.timesSec();
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
      viewportAnchor: {
        anchorTimeMs: times[0] * 1000,
        rightTimeMs: times[150] * 1000,
        logicalOffset: 0,
        rightLogicalOffset: 0,
        visibleBars: 150,
      },
    });
    await waitIdle(sched);
    const got = cam.getCanonicalVisibleRange();
    assert.ok(got.from < 2);
    assert.ok(Math.abs(got.to - 150) < 2);
    restoreRaf();
  });

  await testAsync('extra right failed restore does not pin stale pre-prune range', async () => {
    const restoreRaf = installRaf();
    TimeCamera._resetRegistryForTests();
    const store = new ColumnarStore();
    store.setTfInterval(IV);
    store.replaceMonolith(monolith(2, T0), { commitPaired: true, windowMode: 'live' });
    const cam = TimeCamera.for('slot-2');
    cam.bind({ applyCommitted: () => {} });
    cam.commit({
      visibleRange: { from: 100, to: 250 },
      barSpacing: 12,
      sourceHostId: 'system',
    }, { force: true });
    const state = { paints: 0, pins: [], forces: [] };
    stubAdapter('slot-2', state);
    const cc = new ChartCompositor({ store, slotId: 'slot-2' });
    const sched = new RenderScheduler(cc);
    sched.markDirty({
      mode: 'prepend',
      edge: 'right',
    });
    await waitIdle(sched);
    assert.strictEqual(state.pins.length, 0, 'must not pin stale canonical');
    const after = cam.getCanonicalVisibleRange();
    assert.ok(after.to - after.from < 2, 'stale 100–250 must not remain a navigation capture');
    restoreRaf();
  });

  console.log('extra_slot_microscope_test: ALL PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
