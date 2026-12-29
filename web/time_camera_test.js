/**
 * ADR-021 P0/P1 TimeCamera unit tests (Node).
 * Run: node web/time_camera_test.js
 */
'use strict';

const assert = require('assert');
const TimeCamera = require('./ui/time-camera.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

test('echo lock: nested commit during apply is ignored', () => {
  TimeCamera._resetForTests();
  let applyCount = 0;
  let nested = false;
  TimeCamera.bind({
    applyCommitted: () => {
      applyCount += 1;
      nested = TimeCamera.commit({
        visibleRange: { from: 99, to: 199 },
        sourceHostId: 'system',
      });
    },
  });
  const ok = TimeCamera.commit({
    visibleRange: { from: 0, to: 100 },
    barSpacing: 6,
    sourceHostId: 'price',
  });
  assert.strictEqual(ok, true);
  assert.strictEqual(applyCount, 1);
  assert.strictEqual(nested, false);
  assert.deepStrictEqual(TimeCamera.getCanonical().visibleRange, { from: 0, to: 100 });
  assert.strictEqual(TimeCamera.getCanonical().barSpacing, 6);
});

test('onUserViewCommit fires for pane proposals, not system commits', () => {
  TimeCamera._resetForTests();
  const seen = [];
  TimeCamera.bind({
    applyCommitted: () => {},
    onUserViewCommit: (range) => { seen.push(range); },
  });
  assert.strictEqual(
    TimeCamera.commit({
      visibleRange: { from: 0, to: 80 },
      sourceHostId: 'system',
    }),
    true,
  );
  assert.strictEqual(seen.length, 0);
  assert.strictEqual(
    TimeCamera.proposeFromPane('price', { from: 10, to: 90 }, 6),
    true,
  );
  assert.strictEqual(seen.length, 1);
  assert.deepStrictEqual(seen[0], { from: 10, to: 90 });
});

test('two panes propose sequentially; canonical follows last commit; no recurse', () => {
  TimeCamera._resetForTests();
  const applied = [];
  TimeCamera.bind({
    applyCommitted: (state) => {
      applied.push({
        from: state.visibleRange?.from,
        to: state.visibleRange?.to,
        source: state.sourceHostId,
      });
      // Simulate peer LWC echo while syncing
      const echo = TimeCamera.proposeFromPane('price', { from: 1, to: 2 }, 6);
      assert.strictEqual(echo, false);
    },
  });
  assert.strictEqual(
    TimeCamera.proposeFromPane('rsx', { from: 10, to: 110 }, 5),
    true,
  );
  assert.strictEqual(
    TimeCamera.proposeFromPane('wozduh', { from: 20, to: 120 }, 5),
    true,
  );
  assert.strictEqual(applied.length, 2);
  assert.strictEqual(applied[0].source, 'rsx');
  assert.strictEqual(applied[1].source, 'wozduh');
  assert.deepStrictEqual(TimeCamera.getCanonical().visibleRange, { from: 20, to: 120 });
});

test('propose ignored while shouldSkip (live updating)', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  let skip = true;
  TimeCamera.bind({
    applyCommitted: () => { applies += 1; },
    shouldSkip: () => skip,
  });
  assert.strictEqual(TimeCamera.proposeFromPane('price', { from: 0, to: 50 }, 6), false);
  assert.strictEqual(applies, 0);
  skip = false;
  assert.strictEqual(TimeCamera.proposeFromPane('price', { from: 0, to: 50 }, 6), true);
  assert.strictEqual(applies, 1);
});

test('system commit still works while shouldSkip would block proposes', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({
    applyCommitted: () => { applies += 1; },
    shouldSkip: () => true,
  });
  assert.strictEqual(
    TimeCamera.commit({
      visibleRange: { from: 0, to: 80 },
      sourceHostId: 'system',
    }),
    true,
  );
  assert.strictEqual(applies, 1);
});

test('atomic commit carries range + spacing + rightOffset together', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({
    applyCommitted: (state) => { seen = state; },
  });
  TimeCamera.commit({
    visibleRange: { from: 5, to: 55 },
    barSpacing: 8,
    rightOffset: 0,
    sourceHostId: 'system',
  });
  assert.deepStrictEqual(seen.visibleRange, { from: 5, to: 55 });
  assert.strictEqual(seen.barSpacing, 8);
  assert.strictEqual(seen.rightOffset, 0);
});

test('identical commit is no-op (no apply churn)', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({
    applyCommitted: () => { applies += 1; },
  });
  const patch = { visibleRange: { from: 1, to: 11 }, barSpacing: 6, sourceHostId: 'price' };
  assert.strictEqual(TimeCamera.commit(patch), true);
  assert.strictEqual(TimeCamera.commit(patch), false);
  assert.strictEqual(applies, 1);
});

test('footer-then-price gestures stay synchronized in canonical state', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  for (let i = 0; i < 5; i++) {
    TimeCamera.proposeFromPane('rsx', { from: i * 10, to: i * 10 + 100 }, 6);
    TimeCamera.proposeFromPane('price', { from: i * 10 + 1, to: i * 10 + 101 }, 6);
  }
  const c = TimeCamera.getCanonical();
  assert.deepStrictEqual(c.visibleRange, { from: 41, to: 141 });
  assert.strictEqual(c.barSpacing, 6);
});

// ─── ADR-028 D1 shadow (pure helpers + capture; no LWC behavior change) ─────

test('classifyViewIntent: LIVE when tip in frame or within SLACK', () => {
  const { classifyViewIntent } = TimeCamera._helpers;
  assert.strictEqual(classifyViewIntent(100, 99, 1.5), 'LIVE'); // overhang +1
  assert.strictEqual(classifyViewIntent(100, 100, 1.5), 'LIVE'); // on tip
  assert.strictEqual(classifyViewIntent(98.6, 100, 1.5), 'LIVE'); // overhang -1.4 >= -1.5
  assert.strictEqual(classifyViewIntent(200, 100, 1.5), 'LIVE'); // large future still LIVE
});

test('classifyViewIntent: HISTORY when tip clearly off the right', () => {
  const { classifyViewIntent } = TimeCamera._helpers;
  assert.strictEqual(classifyViewIntent(90, 100, 1.5), 'HISTORY');
  assert.strictEqual(classifyViewIntent(98, 100, 1.5), 'HISTORY'); // -2 < -1.5
  assert.strictEqual(classifyViewIntent(NaN, 100, 1.5), null);
});

test('computeCenterLogical is midpoint not left edge', () => {
  const { computeCenterLogical } = TimeCamera._helpers;
  assert.strictEqual(computeCenterLogical({ from: 10, to: 30 }), 20);
  assert.strictEqual(computeCenterLogical({ from: 0, to: 1 }), 0.5);
  assert.strictEqual(computeCenterLogical(null), null);
});

test('computeCenterTimeMs uses center bar from supplied times (pure)', () => {
  const { computeCenterTimeMs } = TimeCamera._helpers;
  const times = [1000, 1060, 1120, 1180, 1240]; // sec
  // center logical ~2 → 1120s → 1120000 ms
  assert.strictEqual(computeCenterTimeMs(times, { from: 0, to: 4 }), 1120 * 1000);
  assert.strictEqual(computeCenterTimeMs([], { from: 0, to: 4 }), null);
});

test('shadow helpers poison / null inputs stay safe', () => {
  const h = TimeCamera._helpers;
  assert.strictEqual(h.computeRightPadding(NaN, 10), null);
  assert.strictEqual(h.classifyViewIntent(10, NaN), null);
});

test('shadow capture after commit: LIVE + geometry from tip/rightOffset', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  TimeCamera.noteTipLogical(99);
  TimeCamera.commit({
    visibleRange: { from: 50, to: 110 },
    barSpacing: 6,
    rightOffset: 11,
    sourceHostId: 'system',
  });
  const shadow = TimeCamera._getShadowView();
  assert.strictEqual(shadow.intent, 'LIVE');
  assert.strictEqual(shadow.geometry.visibleBars, 60);
  assert.strictEqual(shadow.geometry.barSpacing, 6);
  assert.strictEqual(shadow.geometry.rightPadding, 11); // 110 - 99
  assert.strictEqual(shadow.geometry.centerLogical, 80);
  assert.strictEqual(shadow.geometry.centerTime, null); // no times until observeCommittedWorld
});

test('D1.5 observeCommittedWorld fills centerTime after committed range', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  // Production-like: camera commit first…
  TimeCamera.commit({
    visibleRange: { from: 0, to: 4 },
    barSpacing: 6,
    rightOffset: 0,
    sourceHostId: 'system',
  });
  // …then compositor publishes committed market world.
  const times = [1000, 1060, 1120, 1180, 1240];
  TimeCamera.observeCommittedWorld({ tipLogical: 4, timesSec: times });
  const shadow = TimeCamera._getShadowView();
  assert.strictEqual(shadow.intent, 'LIVE');
  assert.strictEqual(shadow.geometry.centerTime, 1120 * 1000);
  assert.strictEqual(shadow.geometry.rightPadding, 0);
  assert.strictEqual(shadow.geometry.centerLogical, 2);
});

test('D1.5 never infers tip from rightOffset alone', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  TimeCamera.commit({
    visibleRange: { from: 50, to: 110 },
    barSpacing: 6,
    rightOffset: 11,
    sourceHostId: 'system',
  });
  const shadow = TimeCamera._getShadowView();
  assert.strictEqual(shadow.intent, null);
  assert.strictEqual(shadow.geometry.rightPadding, null);
  assert.strictEqual(shadow.geometry.centerTime, null);
});

test('observeCommittedWorld does not call applyCommitted (observation only)', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  TimeCamera.commit({
    visibleRange: { from: 0, to: 10 },
    barSpacing: 6,
    sourceHostId: 'system',
  });
  assert.strictEqual(applies, 1);
  TimeCamera.observeCommittedWorld({
    tipLogical: 10,
    timesSec: Array.from({ length: 11 }, (_, i) => 1000 + i * 60),
  });
  assert.strictEqual(applies, 1);
});

test('shadow capture: HISTORY when tip pulled off right', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  TimeCamera.noteTipLogical(200);
  TimeCamera.commit({
    visibleRange: { from: 10, to: 100 },
    barSpacing: 6,
    sourceHostId: 'price',
  });
  assert.strictEqual(TimeCamera._getShadowView().intent, 'HISTORY');
});

test('DataResolve seam unbound returns null; bind works without LWC', () => {
  TimeCamera._resetForTests();
  assert.strictEqual(TimeCamera.resolveNearestLogical(1_700_000_000_000), null);
  TimeCamera.bindDataResolve({
    nearestLogicalForTime: (ms) => (ms > 0 ? 42 : null),
  });
  assert.strictEqual(TimeCamera.resolveNearestLogical(1_700_000_000_000), 42);
  TimeCamera.bindDataResolve(null);
  assert.strictEqual(TimeCamera.resolveNearestLogical(1_700_000_000_000), null);
});

test('D1 commit still applies only via bind hook (no LWC APIs on TimeCamera)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, 'ui/time-camera.js'), 'utf8');
  assert.ok(!/setVisibleLogicalRange|scrollToPosition|scrollToRealTime|fitContent/.test(src));
  assert.ok(!/applyOptions/.test(src));
});

test('D2 proposeAfterData LIVE keeps bar count, spacing, and pad (no 50–400 / pad-50)', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  const tip = 800;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => i),
    seed: {
      intent: 'LIVE',
      visibleBars: 220,
      barSpacing: 8,
      rightPadding: 4,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  assert.strictEqual(seen.barSpacing, 8);
  assert.strictEqual(seen.rightOffset, 4);
  assert.strictEqual(seen.visibleRange.to, tip + 4);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, 220);
});

test('D2 proposeAfterData LIVE keeps zoom-in under 50 bars', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  const tip = 100;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => i),
    seed: {
      intent: 'LIVE',
      visibleBars: 20,
      barSpacing: 12,
      rightPadding: 0,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, 20);
  assert.strictEqual(seen.rightOffset, TimeCamera.LIVE_EDGE_GUARD_BARS);
  assert.strictEqual(seen.visibleRange.to, tip + TimeCamera.LIVE_EDGE_GUARD_BARS);
});

test('D2 proposeAfterData LIVE keeps zoom-out 2000 bars (not 400)', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  const tip = 4000;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => i),
    seed: {
      intent: 'LIVE',
      visibleBars: 2000,
      barSpacing: 3,
      rightPadding: 2,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, 2000);
  assert.strictEqual(seen.rightOffset, 2);
  assert.strictEqual(seen.barSpacing, 3);
});

test('D2 proposeAfterData LIVE preserves huge pad; width uses MAX_VISIBLE_LOGICAL_BARS', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  const tip = 500;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => i),
    seed: {
      intent: 'LIVE',
      visibleBars: 100,
      barSpacing: 8,
      rightPadding: 10_000,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  assert.strictEqual(seen.rightOffset, 10_000);
  assert.strictEqual(seen.visibleRange.to, tip + 10_000);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, 100);
  assert.strictEqual(seen.barSpacing, 8);
});

test('D2 proposeAfterData LIVE width 8000 clamps to MAX_VISIBLE_LOGICAL_BARS, keeps to', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  const tip = 100;
  const max = TimeCamera.MAX_VISIBLE_LOGICAL_BARS;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => i),
    seed: {
      intent: 'LIVE',
      visibleBars: 8000,
      barSpacing: 2,
      rightPadding: 5,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  assert.strictEqual(seen.visibleRange.to, tip + 5);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, max);
  assert.strictEqual(seen.rightOffset, 5);
});

test('D2 proposeAfterData HISTORY centers via DataResolve and never jumps to tip', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  TimeCamera.bindDataResolve({
    nearestLogicalForTime: () => 40,
  });
  const tip = 200;
  TimeCamera.proposeAfterData({
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => 1_700_000_000 + i),
    seed: {
      intent: 'HISTORY',
      centerTime: 1_700_000_040_000,
      visibleBars: 80,
      barSpacing: 7,
      rightPadding: 0,
    },
    mode: 'switch',
  });
  assert.ok(seen);
  const mid = (seen.visibleRange.from + seen.visibleRange.to) / 2;
  assert.ok(Math.abs(mid - 40) < 1);
  assert.ok(seen.visibleRange.to < tip);
  assert.strictEqual(seen.barSpacing, 7);
});

test('D2 HISTORY without DataResolve does not jump to live', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  const ok = TimeCamera.proposeAfterData({
    tipLogical: 100,
    seed: {
      intent: 'HISTORY',
      centerTime: 1_700_000_000_000,
      visibleBars: 80,
    },
    mode: 'switch',
  });
  assert.strictEqual(ok, false);
  assert.strictEqual(applies, 0);
});

test('Wave1 proposePreserveViewport keeps left edge via DataResolve (no FreshLive)', () => {
  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  TimeCamera.bindDataResolve({
    nearestLogicalForTime: (ms) => (ms === 1_700_000_050_000 ? 50 : null),
  });
  const tip = 200;
  const ok = TimeCamera.proposePreserveViewport({
    leftTimeMs: 1_700_000_050_000,
    visibleBars: 80,
    tipLogical: tip,
    timesSec: Array.from({ length: tip + 1 }, (_, i) => 1_700_000_000 + i),
  });
  assert.strictEqual(ok, true);
  assert.ok(seen);
  assert.strictEqual(seen.visibleRange.from, 50);
  assert.strictEqual(seen.visibleRange.to, 130);
});

test('getCanonicalVisibleRange is clamped VIEW, not raw pane width', () => {
  TimeCamera._resetForTests();
  TimeCamera.bind({ applyCommitted: () => {} });
  const cap = TimeCamera.MAX_VISIBLE_LOGICAL_BARS;
  assert.strictEqual(cap, 5000);
  TimeCamera.proposeFromPane('price', { from: 0, to: 24000 }, 1);
  const canonical = TimeCamera.getCanonicalVisibleRange();
  assert.ok(canonical);
  assert.strictEqual(canonical.to - canonical.from, cap);
  assert.strictEqual(canonical.to, 24000);
  assert.strictEqual(canonical.from, 19000);
});

test('Wave1 proposePreserveViewport without DataResolve does not FreshLive', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  const ok = TimeCamera.proposePreserveViewport({
    leftTimeMs: 1_700_000_000_000,
    visibleBars: 80,
    tipLogical: 100,
  });
  assert.strictEqual(ok, false);
  assert.strictEqual(applies, 0);
});

test('LIVE-EDGE-1 A: 5 bars slack → no shift', () => {
  const { liveEdgeGuardShift } = TimeCamera._helpers;
  const next = liveEdgeGuardShift({ from: 0, to: 105 }, 100, 1);
  assert.strictEqual(next, null);
});

test('LIVE-EDGE-1 B: exactly 1 bar slack → no shift', () => {
  const { liveEdgeGuardShift } = TimeCamera._helpers;
  assert.strictEqual(liveEdgeGuardShift({ from: 0, to: 101 }, 100, 1), null);
});

test('LIVE-EDGE-1 C: slack below 1 → shift exactly overflow', () => {
  const { liveEdgeGuardShift } = TimeCamera._helpers;
  assert.deepStrictEqual(liveEdgeGuardShift({ from: 0, to: 100 }, 100, 1), {
    from: 1,
    to: 101,
  });
  assert.deepStrictEqual(liveEdgeGuardShift({ from: 50, to: 100 }, 101, 1), {
    from: 52,
    to: 102,
  });
});

test('LIVE-EDGE-1 D/F: proposeLiveEdgeGuard same slack does not move; width/spacing held', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  TimeCamera.commit({
    visibleRange: { from: 0, to: 50 },
    barSpacing: 8,
    rightOffset: 5,
    sourceHostId: 'system',
  });
  applies = 0;
  const before = TimeCamera.getCanonical();
  assert.strictEqual(TimeCamera.proposeLiveEdgeGuard({ tipLogical: 45 }), false);
  assert.strictEqual(applies, 0);
  assert.deepStrictEqual(TimeCamera.getCanonical().visibleRange, before.visibleRange);
  assert.strictEqual(TimeCamera.getCanonical().barSpacing, 8);
});

test('LIVE-EDGE-1 C commit: overflow shifts range once; spacing unchanged', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  TimeCamera.commit({
    visibleRange: { from: 0, to: 100 },
    barSpacing: 7,
    rightOffset: 0,
    sourceHostId: 'system',
  });
  applies = 0;
  const ok = TimeCamera.proposeLiveEdgeGuard({ tipLogical: 100 });
  assert.strictEqual(ok, true);
  assert.strictEqual(applies, 1);
  const c = TimeCamera.getCanonical();
  assert.deepStrictEqual(c.visibleRange, { from: 1, to: 101 });
  assert.strictEqual(c.barSpacing, 7);
  assert.strictEqual(c.visibleRange.to - c.visibleRange.from, 100);
  assert.strictEqual(c.rightOffset, 1);
});

test('LIVE-EDGE-1 E: HISTORY new tip does not move camera', () => {
  TimeCamera._resetForTests();
  let applies = 0;
  TimeCamera.bind({ applyCommitted: () => { applies += 1; } });
  TimeCamera.commit({
    visibleRange: { from: 0, to: 50 },
    barSpacing: 6,
    sourceHostId: 'system',
  });
  applies = 0;
  assert.strictEqual(TimeCamera.proposeLiveEdgeGuard({ tipLogical: 80 }), false);
  assert.strictEqual(applies, 0);
  assert.deepStrictEqual(TimeCamera.getCanonical().visibleRange, { from: 0, to: 50 });
});

test('LIVE-EDGE-1 G: compositor delta path has no dense/sparse TF gate', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');
  assert.ok(src.includes('_maybeProposeLiveEdgeGuard'));
  assert.ok(src.includes('proposeLiveEdgeGuard'));
  assert.ok(src.includes('isNewBar'));
  const fn = src.slice(src.indexOf('_maybeProposeLiveEdgeGuard'));
  const body = fn.slice(0, fn.indexOf('_flushFull'));
  assert.ok(!body.includes('requiresDenseTimeContinuity'));
  assert.ok(!body.includes('isSparseLiveChart'));
});

test('CHART-DEFAULT-VISIBLE-BARS-300-1: fresh LIVE uses 300 bars; invalid seed falls back; valid width kept', () => {
  assert.strictEqual(TimeCamera.HEALTHY_VISIBLE_BARS, 300);
  assert.strictEqual(TimeCamera.HEALTHY_BAR_SPACING, 6);
  assert.strictEqual(TimeCamera.MAX_HEALTHY_VISIBLE_BARS, 400);
  assert.strictEqual(TimeCamera.MAX_VISIBLE_LOGICAL_BARS, 5000);
  assert.strictEqual(TimeCamera._helpers.sanitizeVisibleBars(NaN), 300);
  assert.strictEqual(TimeCamera._helpers.sanitizeVisibleBars(0), 300);
  assert.strictEqual(TimeCamera._helpers.sanitizeVisibleBars(220), 220);
  assert.strictEqual(TimeCamera._helpers.sanitizeVisibleBars(8000), 5000);

  TimeCamera._resetForTests();
  let seen = null;
  TimeCamera.bind({ applyCommitted: (s) => { seen = s; } });
  TimeCamera.proposeFreshLive({ tipLogical: 2000 });
  assert.ok(seen && seen.visibleRange);
  assert.strictEqual(seen.visibleRange.to - seen.visibleRange.from, 300);
  assert.strictEqual(seen.barSpacing, 6);
  assert.strictEqual(seen.visibleRange.to, 2000);
});

console.log('time_camera_test: ALL PASS');
