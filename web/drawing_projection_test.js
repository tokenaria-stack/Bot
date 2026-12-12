'use strict';

/**
 * Drawing projection stability — marketTimeToX + refresh order.
 * Run: node web/drawing_projection_test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}`);
    throw err;
  }
}

function extractNamedFunction(src, name) {
  const needle = 'function ' + name + '(';
  const start = src.indexOf(needle);
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const tf = fs.readFileSync(path.join(__dirname, 'ui/timeframe-controller.js'), 'utf8');
const compositor = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');
const bracketMarketTime = new Function(`return (${extractNamedFunction(core, 'bracketMarketTime')});`)();

test('exact timestamp maps to that key', () => {
  const keys = [100, 160, 220];
  assert.deepStrictEqual(bracketMarketTime(100, keys), { mode: 'exact', index: 0 });
  assert.deepStrictEqual(bracketMarketTime(160, keys), { mode: 'exact', index: 1 });
  assert.deepStrictEqual(bracketMarketTime(220, keys), { mode: 'exact', index: 2 });
});

test('in-between timestamp interpolates between loaded keys', () => {
  const keys = [0, 3600];
  const br = bracketMarketTime(900, keys);
  assert.strictEqual(br.mode, 'span');
  assert.strictEqual(br.i0, 0);
  assert.strictEqual(br.i1, 1);
  assert.ok(Math.abs(br.frac - 0.25) < 1e-12);
  const x = 10 + (50 - 10) * br.frac;
  assert.ok(Math.abs(x - 20) < 1e-12);
});

test('HTF projection of a lower-TF timestamp is span not snap', () => {
  const hour = [10 * 3600, 11 * 3600];
  const t = 10 * 3600 + 37 * 60;
  const br = bracketMarketTime(t, hour);
  assert.strictEqual(br.mode, 'span');
  assert.ok(br.frac > 0.6 && br.frac < 0.63);
  assert.ok(br.frac !== 0);
});

test('outside loaded window is null — no clamp', () => {
  const keys = [100, 200, 300];
  assert.strictEqual(bracketMarketTime(99, keys), null);
  assert.strictEqual(bracketMarketTime(301, keys), null);
  assert.strictEqual(bracketMarketTime(150, []), null);
  assert.strictEqual(bracketMarketTime(NaN, keys), null);
});

test('single bar cannot interpolate or extrapolate', () => {
  assert.deepStrictEqual(bracketMarketTime(50, [50]), { mode: 'exact', index: 0 });
  assert.strictEqual(bracketMarketTime(49, [50]), null);
  assert.strictEqual(bracketMarketTime(51, [50]), null);
});

test('future-area placement reuses display timeline time; projection uses future keys', () => {
  const pt = extractNamedFunction(core, 'logicalPointFromClient');
  assert.ok(pt.includes('resolveDisplayTimeAtLogical'));
  assert.ok(pt.includes('logical > lastLogical'));
  const keys = extractNamedFunction(core, 'projectionKeyTimes');
  assert.ok(keys.includes('_futureTimes'));
  assert.ok(keys.includes('buildFutureTimes'));
  const mt = extractNamedFunction(core, 'marketTimeToX');
  assert.ok(mt.includes('projectionKeyTimes(state, t)'));
  const deco = extractNamedFunction(core, 'refreshDecorationFromState');
  assert.ok(deco.includes('state._futureTimes'));
});

test('marketTimeToX is the only drawing projector; timeToCoordinate only on keys', () => {
  assert.ok(core.includes('function marketTimeToX'));
  assert.ok(core.includes('function bracketMarketTime'));
  assert.ok(!core.includes('timeToXRobust'));
  const mt = extractNamedFunction(core, 'marketTimeToX');
  assert.ok(mt.includes('timeToCoordinate(times[br.index])'));
  assert.ok(mt.includes('timeToCoordinate(times[br.i0])'));
  assert.ok(mt.includes('timeToCoordinate(times[br.i1])'));
  assert.ok(!mt.includes('logicalToCoordinate'));
  const proj = extractNamedFunction(core, 'projectAnchorToPx');
  assert.ok(proj.includes('marketTimeToX(anchor.time)'));
  assert.ok(!proj.includes('timeToXRobust'));
});

test('paint and FRVP hit-test share marketTimeToX', () => {
  const hit = extractNamedFunction(core, 'hitTestDrawingAtClient');
  assert.ok(hit.includes('marketTimeToX(d.anchors[0].time)'));
  assert.ok(hit.includes('marketTimeToX(d.anchors[1].time)'));
  assert.ok(!hit.includes('ts.timeToCoordinate(d.anchors'));
  const render = extractNamedFunction(core, 'renderDrawings');
  assert.ok(render.includes('return marketTimeToX(time)'));
  assert.ok(render.includes('projectAnchorToPx'));
  assert.ok(render.includes('appendFrvp'));
  assert.ok(render.includes('appendLine'));
});

test('paintCandles does not paint drawings before committed VIEW', () => {
  const paint = extractNamedFunction(core, 'paintCandles');
  assert.ok(!paint.includes('refreshDrawingOverlay'));
});

test('committed camera and pin refresh overlay; prepend F1 skipDecoration', () => {
  const cam = extractNamedFunction(core, 'applyCommittedCamera');
  assert.ok(cam.includes('refreshDrawingOverlay()'));
  const pin = core.slice(core.indexOf('pinLiveTimeView(context)'), core.indexOf('forceVisibleLogicalRange(context, range)'));
  assert.ok(pin.includes('applyCommittedCamera'));
  const decoStart = core.indexOf('refreshLiveDecoration() {');
  const decoEnd = core.indexOf('refreshOscillatorPaneChrome(context)', decoStart);
  const deco = core.slice(decoStart, decoEnd);
  assert.ok(decoStart >= 0 && decoEnd > decoStart);
  assert.ok(!deco.includes('refreshDrawingOverlay'));
  const pre = compositor.indexOf('_flushPrepend(storeData, snapshot, intent)');
  const skipAt = compositor.indexOf('skipDecoration: true', pre);
  const pinAt = compositor.indexOf('this._pinSharedTimeView();', skipAt);
  assert.ok(pre >= 0 && skipAt > pre && pinAt > skipAt);
});

test('timeframe handoff does not refresh overlay on old candles', () => {
  assert.ok(!tf.includes('refreshDrawingOverlay'));
});

test('empty series clears overlay', () => {
  const ref = extractNamedFunction(core, 'refreshDrawingOverlay');
  assert.ok(ref.includes('paintSlotDrawings'));
  const paint = extractNamedFunction(core, 'paintSlotDrawings');
  assert.ok(paint.includes('clearDrawingLayer'));
  assert.ok(paint.includes('_realCandles'));
});

console.log('drawing_projection_test: ALL PASS');
