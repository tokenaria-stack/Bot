'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const boot = read('boot.js');
const ws = read('ui/workspace.js');
const core = read('chart-core.js');
const nav = read('ui/navigator-controller.js');

test('extra compositor reads navigatorResultForSlot, not a hardcoded null', () => {
  const mount = ws.slice(ws.indexOf('function mountRuntime'), ws.indexOf('function extraApproachingLeft'));
  assert.ok(mount.includes('getNavigatorResult'));
  assert.ok(mount.includes('navigatorResultForSlot'));
});

test('extra pack uses that slot tf and window, not only currentTf', () => {
  assert.ok(boot.includes('function packNavigatorsForSlot'));
  assert.ok(boot.includes('function packExtraNavigatorOverlays'));
  assert.ok(boot.includes('navigatorIslandParamsForSlot'));
  assert.ok(boot.includes('ChartSlot.timeframe(id)'));
  assert.ok(boot.includes('await packExtraNavigatorOverlays({ force: true })'));
  const pack = boot.slice(boot.indexOf('async function packNavigatorsForSlot'), boot.indexOf('async function packExtraNavigatorOverlays'));
  assert.ok(pack.includes('fetchLiveState'));
  assert.ok(pack.includes("setNavigatorOverlay(id, liveNavigatorResult)") || pack.includes('setNavigatorOverlay(id,'));
  assert.ok(!pack.includes("setNavigatorOverlay('primary'"));
});

test('setNavigatorOverlay paints extra slots with TrendlinePrimitive', () => {
  const start = core.indexOf('setNavigatorOverlay(context, result, candles)');
  const overlay = core.slice(start, core.indexOf('getPriceStyle()', start));
  assert.ok(!overlay.includes('id !== PRIMARY'));
  assert.ok(overlay.includes('applyPriceNavigatorOverlay(state, result, candles)'));
  assert.ok(core.includes('new TrendlinePrimitive()'));
  assert.ok(!core.includes('priceSeries.setMarkers'));
});

test('Ind extra enable dirties that slot scheduler; removal releases pack', () => {
  assert.ok(nav.includes('Workspace.schedulerFor(id)'));
  assert.ok(ws.includes('releaseNavigatorSlot'));
  assert.ok(boot.includes('function releaseNavigatorSlot'));
});

console.log('navigator_extra_overlay_test: ALL PASS');
