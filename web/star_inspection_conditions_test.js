/**
 * STAR-MICROSCOPE-CONDITION-INSPECTION-POLISH-1
 * Run: node web/star_inspection_conditions_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('./ui/star-inspection-conditions.js');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const stepsPass = {
  result: 'pass',
  clause: {
    kind: 'rsx_extreme_steps',
    interval: '15m',
    n: 14,
    searchBars: 40,
    breakStrength: 0.6,
    minBarsToExit: 7,
    requireExitAccel: true,
  },
  event: {
    version: 'rsx-extreme-steps-v2',
    episodeId: '15m|bull|1726493400000',
    direction: 'bull',
    n: 14,
    durationBars: 11,
    dwellBars: 17,
    age: 10,
    breakStrength: 1.2437584473750438,
    breakCount: 1,
    breakThreshold: 0.6,
    minBarsToExit: 7,
    exitAccel: true,
    validFromAt: 1726480800000,
    validToAt: 1726521300000,
    efficiency: 0.91,
    pathLength: 21.17,
    netProgress: 19.32,
    slowdownBars: 6,
    reaccelBars: 2,
    stepCount: 2,
  },
};

const fastUnavail = {
  result: 'unavailable',
  clause: {
    kind: 'rsx_extreme_fast',
    interval: '15m',
    dwell: 2,
    n: 8,
    searchBars: 16,
  },
};

const ordinary = {
  result: 'pass',
  clause: { kind: 'continuous', field: 'mfePercent', cmp: '>=', bound: 0.005 },
};

const failFast = {
  result: 'fail',
  clause: { kind: 'rsx_extreme_fast', interval: '1h', dwell: 2, n: 8, searchBars: 16 },
};

test('collapsed titles stay short', () => {
  assert.strictEqual(C.shortTitle(stepsPass.clause), '15m Extreme Steps');
  assert.strictEqual(C.shortTitle(fastUnavail.clause), '15m Extreme Fast');
  assert.strictEqual(C.shortTitle({ kind: 'rsx_extreme_med', interval: '4h', dwell: 4, n: 8 }), '4h Extreme Medium');
  assert.strictEqual(C.shortTitle({ kind: 'rsx_cross50', interval: '1h', n: 8 }), '1h Cross50');
  assert.strictEqual(C.shortTitle({ kind: 'rsx_div_fractal_a', interval: '15m', n: 8 }), '15m Div Fractal A');
  assert.strictEqual(C.shortTitle({ kind: 'rsx_div_fractal_b', interval: '1h', n: 8 }), '1h Div Fractal B');
  assert.strictEqual(C.shortTitle({ kind: 'rsx_div_fractal_c', interval: '4h', n: 8 }), '4h Div Fractal C');
  assert.strictEqual(C.shortTitle(ordinary.clause), 'mfePercent');
});

test('Extreme Steps V2 expanded keeps measured vs required only', () => {
  const lines = C.detailLines(stepsPass).join('\n');
  assert.ok(lines.includes('Condition holds.'));
  assert.ok(lines.includes('Long'));
  assert.ok(lines.includes('Break: 124% (required ≥ 60%)'));
  assert.ok(lines.includes('Bars to exit: 11 (required ≥ 7)'));
  assert.ok(lines.includes('Exit acceleration: PASS'));
  assert.ok(lines.includes('Search: 40 bars'));
  assert.ok(lines.includes('N: 14'));
  assert.deepStrictEqual(C.bannedPresent(lines), []);
  assert.ok(!lines.includes('validFrom'));
  assert.ok(!lines.includes('episode'));
  assert.ok(!/dwellBars/.test(lines));
});

test('unavailable conditions are not rendered', () => {
  assert.strictEqual(C.rowHtml(fastUnavail, C.foldKey(fastUnavail.clause), false), '');
  const vis = C.visibleItems([fastUnavail, failFast, stepsPass]);
  assert.strictEqual(vis.length, 2);
  assert.strictEqual(vis[0], failFast);
});

test('row has no PASS/FAIL/UNAVAILABLE label', () => {
  const html = C.rowHtml(failFast, C.foldKey(failFast.clause), false);
  assert.ok(html.includes('star-cond--fail'));
  assert.ok(html.includes('1h Extreme Fast'));
  assert.ok(!html.includes('FAIL'));
  assert.ok(!html.includes('UNAVAILABLE'));
  assert.ok(!html.includes('star-cond-verdict'));
  assert.ok(C.foldKey(stepsPass.clause).indexOf('rsx_extreme_steps') >= 0);
  assert.ok(C.foldKey(stepsPass.clause) !== C.foldKey(failFast.clause));
});

test('ordinary condition is not forced into Steps layout', () => {
  const lines = C.detailLines(ordinary).join('\n');
  assert.ok(lines.includes('>= 0.005'));
  assert.ok(!lines.includes('Break:'));
  const html = C.rowHtml(ordinary, C.foldKey(ordinary.clause), true);
  assert.ok(html.includes(' open'));
  assert.ok(!/>PASS</.test(html));
});

test('fold memory is written on toggle and skipped while painting', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/star-inspection-panel.js'), 'utf8');
  assert.ok(src.includes('painting'));
  assert.ok(src.includes('foldMemory[key] = !!el.open'));
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
  assert.ok(css.includes('.star-cond-fold > .star-lens-draft-sum::before'));
  assert.ok(css.includes('scrollbar-width: none'));
  assert.ok(css.includes('.star-inspection-scroll::-webkit-scrollbar'));
  assert.ok(css.includes('#star-lens::-webkit-scrollbar'));
  assert.ok(css.includes('circle.is-eq-sel'));
  assert.ok(src.includes('Conditions.foldKey'));
  assert.ok(src.includes('visibleItems'));
  assert.ok(!src.includes('eventRecordHtml'));
  const condSrc = fs.readFileSync(path.join(__dirname, 'ui/star-inspection-conditions.js'), 'utf8');
  assert.ok(condSrc.includes('data-fold="'));
});

console.log('star_inspection_conditions_test: ALL PASS');
