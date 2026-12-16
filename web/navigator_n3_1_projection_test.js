/**
 * N3.1 FE pack query: loaded ColumnarStore island → fromMs/toMs (V1.1).
 * Run: node web/navigator_n3_1_projection_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
const { ColumnarStore } = require('./columnar-store.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const api = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');

test('api.js forwards fromMs/toMs on navigators-only GET', () => {
  assert.ok(api.includes("queryParams.fromMs = String(Math.floor(fromMs))"));
  assert.ok(api.includes("queryParams.toMs = String(Math.floor(toMs))"));
  assert.ok(api.includes("navigators = '1'"));
});

test('workspace extra-chart TFs register and release Navigator demand', () => {
  assert.ok(boot.includes('function syncWorkspaceNavigatorDemand'));
  assert.ok(boot.includes('function workspaceNavigatorTimeframes'));
  assert.ok(boot.includes('ChartSlot.ids'));
  assert.ok(boot.includes('NavigatorPrefs.demandTimeframes'));
  assert.ok(boot.includes('API.syncNavigatorDemand(tf, false)'));
  assert.ok(boot.includes('function navigatorDemandSettingsForTf'));
  assert.ok(boot.includes('API.syncNavigatorDemand(tf, true, cov, panes)'));
  assert.ok(api.includes('navSettings = null'));
  assert.ok(boot.includes('function subscribeWorkspaceTfs'));
  assert.ok(boot.includes('syncWorkspaceNavigatorDemand'));
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('function uniqueTfs()'));
  assert.ok(ws.includes('subscribeWorkspaceTfs()'));
});

test('boot packs Navigator from loaded ColumnarStore island, not TimeCamera', () => {
  assert.ok(boot.includes('function navigatorLoadedIslandParams'));
  assert.ok(boot.includes('navigatorIslandPackBounds'));
  assert.ok(boot.includes('liveColumnarStore'));
  assert.ok(boot.includes('packLiveNavigatorsForIsland'));
  assert.ok(!boot.includes('function navigatorViewportProjectionParams'));
  assert.ok(!boot.includes('scheduleNavigatorViewportPack'));
});

test('island first/last times map to unix ms (camera range is not the pack window)', () => {
  const { navigatorIslandPackBounds } = require('./mappers.js');
  const timesSec = [];
  const t0 = 1_700_000_000;
  for (let i = 0; i < 100; i++) timesSec.push(t0 + i * 60);
  const b = navigatorIslandPackBounds(timesSec);
  assert.ok(b);
  assert.strictEqual(b.fromMs, t0 * 1000);
  assert.strictEqual(b.toMs, ChartDataStore.secToMs(timesSec[timesSec.length - 1]));
  const range = { from: 10, to: 20 };
  const view = ColumnarStore.logicalRangeToViewTimes(timesSec, range);
  const camFrom = ChartDataStore.secToMs(view.viewFromSec);
  assert.notStrictEqual(b.fromMs, camFrom);
});

console.log('navigator_n3_1_projection_test: pass');
