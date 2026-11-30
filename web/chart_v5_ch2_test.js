/**
 * LWC-V5 Chapter 2 — C1 slot camera + Mode B prepend certification (no live LWC).
 * Run: node web/chart_v5_ch2_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;
const TimeCamera = require('./ui/time-camera.js');
const { ChartCompositor } = require('./chart-compositor.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');

function forceVisibleFn() {
  return core.slice(
    core.indexOf('forceVisibleLogicalRange(context, range)'),
    core.indexOf('applyDelta(context, delta)'),
  );
}

function timesSec(n, startSec = 1_700_000_000) {
  return Array.from({ length: n }, (_, i) => startSec + i);
}

function unixAtLogical(times, logical) {
  const i = Math.max(0, Math.min(times.length - 1, Math.floor(logical)));
  return times[i];
}

test('N11 C1: forceVisibleLogicalRange commits cameraForSlot, not primary singleton', () => {
  const fn = forceVisibleFn();
  assert.ok(fn.includes('cameraForSlot(context)'));
  assert.ok(fn.includes('cam.commit'));
  assert.ok(!fn.includes('TimeCamera.commit'));
  assert.ok(!fn.includes('TimeCamera.beginPreserveTransaction'));
  assert.ok(core.includes('pinLiveTimeView(context)'));
  const pin = core.slice(core.indexOf('pinLiveTimeView(context)'), core.indexOf('forceVisibleLogicalRange(context, range)'));
  assert.ok(pin.includes('cameraForSlot(context)'));
});

test('N11 applyCommitted remains logical (no unix setVisibleRange)', () => {
  const fn = core.slice(core.indexOf('function applyCommittedCamera'), core.indexOf('function cameraForSlot'));
  assert.ok(fn.includes('setVisibleLogicalRange'));
  assert.ok(!fn.includes('setVisibleRange'));
  assert.ok(!fn.includes('getVisibleRange'));
});

test('canonical snapshot has no unix from/to fields', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });
  cam.commit({ visibleRange: { from: 0, to: 50 }, sourceHostId: 'system' });
  const snap = cam.getCanonical();
  assert.deepStrictEqual(Object.keys(snap).sort(), ['barSpacing', 'rightOffset', 'visibleRange']);
  assert.ok(!Object.prototype.hasOwnProperty.call(snap, 'unixFrom'));
  assert.ok(!Object.prototype.hasOwnProperty.call(snap, 'fromMs'));
});

test('N1 pan/zoom proposeFromPane updates logical canonical only', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  const applied = [];
  cam.bind({ applyCommitted: (s) => applied.push({ ...s.visibleRange }) });
  cam.observeCommittedWorld({ tipLogical: 500, timesSec: timesSec(501) });
  const ok = cam.proposeFromPane('price', { from: 80, to: 180 }, 6);
  assert.strictEqual(ok, true);
  assert.deepStrictEqual(cam.getCanonical().visibleRange, { from: 80, to: 180 });
  assert.strictEqual(applied.length, 1);
  assert.strictEqual(cam.getCanonical().barSpacing, 6);
});

test('N9 gesture clamp keeps MAX_VISIBLE_LOGICAL_BARS (right edge)', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });
  const max = cam.MAX_VISIBLE_LOGICAL_BARS;
  cam.proposeFromPane('price', { from: 0, to: max + 500 }, 6);
  const r = cam.getCanonical().visibleRange;
  assert.ok(Math.abs((r.to - r.from) - max) < 1e-9);
  assert.strictEqual(r.to, max + 500);
});

test('N7 programmatic preserve epoch blocks proposeFromPane', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });
  cam.commit({ visibleRange: { from: 10, to: 110 }, sourceHostId: 'system' });
  cam.beginPreserveTransaction();
  const blocked = cam.proposeFromPane('price', { from: 40, to: 140 }, 6);
  assert.strictEqual(blocked, false);
  assert.deepStrictEqual(cam.getCanonical().visibleRange, { from: 10, to: 110 });
  cam.releasePreserveTransaction();
  const after = cam.proposeFromPane('price', { from: 40, to: 140 }, 6);
  assert.strictEqual(after, true);
});

test('N8 extra-slot restore does not mutate primary canonical', () => {
  TimeCamera._resetRegistryForTests();
  const primary = TimeCamera.for('primary');
  const extra = TimeCamera.for('slot-2');
  primary._resetForTests();
  extra._resetForTests();
  let primaryN = 0;
  let extraN = 0;
  primary.bind({ applyCommitted: () => { primaryN += 1; } });
  extra.bind({ applyCommitted: () => { extraN += 1; } });
  primary.commit({ visibleRange: { from: 10, to: 110 }, sourceHostId: 'system' });
  extra.commit({ visibleRange: { from: 200, to: 300 }, sourceHostId: 'system' });
  extra.beginPreserveTransaction();
  extra.commit({
    visibleRange: { from: 250, to: 350 },
    sourceHostId: 'system',
    rangeOnly: true,
  }, { force: true });
  assert.deepStrictEqual(primary.getCanonical().visibleRange, { from: 10, to: 110 });
  assert.deepStrictEqual(extra.getCanonical().visibleRange, { from: 250, to: 350 });
  assert.strictEqual(primaryN, 1);
  assert.strictEqual(extraN, 2);
  assert.ok(TimeCamera.sameCamera('primary', 'live'));
  assert.ok(!TimeCamera.sameCamera('primary', 'slot-2'));
});

test('N2 N3 N10 prepend preserves unix candle identity + fractions + left void', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  let applied = null;
  cam.bind({ applyCommitted: (s) => { applied = s.visibleRange; } });

  const oldN = 400;
  const added = 200;
  const oldTimes = timesSec(oldN);
  const range = { from: -12.5, to: 80.25 };
  const anchor = ChartCompositor.captureViewportAnchor(oldTimes, range);
  assert.ok(anchor);
  assert.ok(anchor.logicalOffset < 0);
  const leftUnix = oldTimes[0];
  const rightUnix = unixAtLogical(oldTimes, range.to);

  const newTimes = timesSec(oldN + added, 1_700_000_000 - added);
  cam.bindDataResolve({
    nearestLogicalForTime: (ms) => ChartCompositor.findIndexByTimeMs(newTimes, ms),
  });
  const resolved = cam.resolveMarketTimePreserve({
    leftTimeMs: anchor.anchorTimeMs,
    rightTimeMs: anchor.rightTimeMs,
    logicalOffset: anchor.logicalOffset,
    rightLogicalOffset: anchor.rightLogicalOffset,
    tipLogical: newTimes.length - 1,
    timesSec: newTimes,
  });
  assert.ok(resolved);
  assert.strictEqual(resolved.caseId, 'B1');
  cam.commit({
    visibleRange: { from: resolved.from, to: resolved.to },
    sourceHostId: 'system',
    rangeOnly: true,
  }, { force: true });

  const leftBarLogical = applied.from - anchor.logicalOffset;
  assert.strictEqual(unixAtLogical(newTimes, leftBarLogical), leftUnix);
  assert.strictEqual(unixAtLogical(newTimes, applied.to), rightUnix);
  assert.ok(applied.from < added, 'left void remains left of first post-prepend bar');
  assert.ok(Math.abs(applied.from - (added + range.from)) < 1e-9);
  assert.ok(Math.abs(applied.to - (added + range.to)) < 1e-9);
});

test('N4 repeated prepend recaptures current viewport unix', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });

  let times = timesSec(300, 1_700_000_000);
  let range = { from: 40.25, to: 120.25 };
  const firstUnix = { l: unixAtLogical(times, range.from), r: unixAtLogical(times, range.to) };

  function step(added) {
    const anchor = ChartCompositor.captureViewportAnchor(times, range);
    const start = times[0] - added;
    times = timesSec(times.length + added, start);
    cam.bindDataResolve({
      nearestLogicalForTime: (ms) => ChartCompositor.findIndexByTimeMs(times, ms),
    });
    const resolved = cam.resolveMarketTimePreserve({
      leftTimeMs: anchor.anchorTimeMs,
      rightTimeMs: anchor.rightTimeMs,
      logicalOffset: anchor.logicalOffset,
      rightLogicalOffset: anchor.rightLogicalOffset,
      tipLogical: times.length - 1,
      timesSec: times,
    });
    range = { from: resolved.from, to: resolved.to };
    return resolved;
  }

  step(100);
  assert.strictEqual(unixAtLogical(times, range.from), firstUnix.l);
  assert.strictEqual(unixAtLogical(times, range.to), firstUnix.r);
  step(80);
  assert.strictEqual(unixAtLogical(times, range.from), firstUnix.l);
  assert.strictEqual(unixAtLogical(times, range.to), firstUnix.r);
});

test('N5 LIVE prepend keeps tip-relative slack (not FreshLive 150-bar)', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });
  const n = 200;
  const times = timesSec(n);
  const tip = n - 1;
  const range = { from: tip - 40, to: tip + 1 };
  cam.commit({ visibleRange: range, sourceHostId: 'system' });
  cam.observeCommittedWorld({ tipLogical: tip, timesSec: times });
  const intent = cam._helpers.classifyViewIntent(range.to, tip, cam.SLACK);
  assert.strictEqual(intent, 'LIVE');
  const added = 50;
  const newTimes = timesSec(n + added, 1_700_000_000 - added);
  const anchor = ChartCompositor.captureViewportAnchor(times, range);
  cam.bindDataResolve({
    nearestLogicalForTime: (ms) => ChartCompositor.findIndexByTimeMs(newTimes, ms),
  });
  const resolved = cam.resolveMarketTimePreserve({
    leftTimeMs: anchor.anchorTimeMs,
    rightTimeMs: anchor.rightTimeMs,
    logicalOffset: anchor.logicalOffset,
    rightLogicalOffset: anchor.rightLogicalOffset,
    tipLogical: newTimes.length - 1,
    timesSec: newTimes,
  });
  const width = resolved.to - resolved.from;
  assert.ok(Math.abs(width - 41) < 1e-6, `LIVE width preserved, got ${width}`);
  assert.ok(width < 100, 'must not FreshLive to 150 bars');
  assert.strictEqual(unixAtLogical(newTimes, resolved.from), unixAtLogical(times, range.from));
});

test('N6 HISTORY ticks: live-edge guard is a no-op', () => {
  TimeCamera._resetRegistryForTests();
  const cam = TimeCamera.for('primary');
  cam._resetForTests();
  cam.bind({ applyCommitted: () => {} });
  cam.observeCommittedWorld({ tipLogical: 400, timesSec: timesSec(401) });
  cam.commit({ visibleRange: { from: 10, to: 90 }, sourceHostId: 'system' });
  const before = cam.getCanonical().visibleRange;
  const ok = cam.proposeLiveEdgeGuard({ tipLogical: 401 });
  assert.strictEqual(ok, false);
  assert.deepStrictEqual(cam.getCanonical().visibleRange, before);
});

console.log('all chart_v5_ch2 tests passed');
