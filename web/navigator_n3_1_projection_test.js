/**
 * N3.1 FE: visible TimeCamera range → fromMs/toMs (not REST calc tail).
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
  assert.ok(boot.includes('Workspace.uniqueTfs'));
  assert.ok(boot.includes('API.syncNavigatorDemand(tf, false)'));
  assert.ok(boot.includes('function subscribeWorkspaceTfs'));
  assert.ok(boot.includes('syncWorkspaceNavigatorDemand'));
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('function uniqueTfs()'));
  assert.ok(ws.includes('subscribeWorkspaceTfs()'));
});

test('boot builds projection from TimeCamera logical range + timesSec', () => {
  assert.ok(boot.includes('function navigatorViewportProjectionParams'));
  assert.ok(boot.includes('TimeCamera.getCanonicalVisibleRange'));
  assert.ok(boot.includes('liveColumnarStore.timesSec'));
  assert.ok(boot.includes('ColumnarStore.logicalRangeToViewTimes'));
  assert.ok(boot.includes('ChartDataStore.secToMs'));
  assert.ok(boot.includes('navigatorsOnly: true, params: navParams'));
  assert.ok(boot.includes('scheduleNavigatorViewportPack'));
  assert.ok(boot.includes('liveNavigatorResult = stateResult.data || stateResult'));
  assert.ok(boot.includes('scheduleNavigatorViewportPack();'));
});

test('logical visible bars map to unix ms, not history-tail open times', () => {
  const timesSec = [];
  const t0 = 1_700_000_000;
  for (let i = 0; i < 100; i++) timesSec.push(t0 + i * 60);
  const range = { from: 10, to: 20 };
  const view = ColumnarStore.logicalRangeToViewTimes(timesSec, range);
  assert.ok(view);
  const fromMs = ChartDataStore.secToMs(view.viewFromSec);
  const toMs = ChartDataStore.secToMs(view.viewToSec);
  assert.strictEqual(fromMs, (t0 + 10 * 60) * 1000);
  assert.strictEqual(toMs, (t0 + 20 * 60) * 1000);
  const tailMs = ChartDataStore.secToMs(timesSec[timesSec.length - 1]);
  assert.notStrictEqual(fromMs, tailMs);
  assert.ok(toMs < tailMs);
});

console.log('navigator_n3_1_projection_test: pass');
