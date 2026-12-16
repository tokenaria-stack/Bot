/**
 * Navigator Rendering V1 step 1 — pack commit semantics.
 * Run: node web/navigator_pack_commit_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');

function sliceFn(name, nextName) {
  const start = boot.indexOf(name);
  assert.ok(start >= 0, name);
  const end = nextName ? boot.indexOf(nextName, start + 1) : boot.length;
  assert.ok(end > start, nextName || 'end');
  return boot.slice(start, end);
}

const classify = sliceFn('function navigatorReadyPackPayload', 'function commitLiveNavigatorPack');
const commit = sliceFn('function commitLiveNavigatorPack', 'function navigatorSettingsQuery');
const extra = sliceFn('async function packNavigatorsForSlot', 'async function packExtraNavigatorOverlays');

test('READY is packStatus ready; anything else is rejected', () => {
  assert.ok(classify.includes("if (packStatus !== 'ready') return null"));
  assert.ok(classify.includes('result?.warmingUp'));
});

test('primary READY commit writes liveNavigatorResult and paints it', () => {
  const reject = commit.indexOf('if (!payload)');
  const assign = commit.indexOf('liveNavigatorResult =');
  const paint = commit.indexOf("setNavigatorOverlay('primary', liveNavigatorResult)");
  assert.ok(reject >= 0 && assign > reject && paint > assign);
  assert.ok(!commit.includes('extraNavigatorResult'));
  assert.ok(!commit.includes('readyEmpty'));
});

test('primary INCOMPLETE / FAILED return before replacing READY RAM', () => {
  const reject = commit.indexOf('if (!payload)');
  const body = commit.slice(reject, commit.indexOf('liveNavigatorResult ='));
  assert.ok(body.includes('return false'));
  assert.ok(body.includes('navigatorLastPackNeedsRecovery = true'));
  assert.ok(!body.includes('liveNavigatorResult ='));
  assert.ok(!body.includes('setNavigatorOverlay'));
});

test('READY-EMPTY is accepted as READY payload, not overlay null', () => {
  assert.ok(!boot.includes('readyEmpty ? null'));
  assert.ok(!classify.includes('lineN === 0'));
  assert.ok(commit.includes("setNavigatorOverlay('primary', liveNavigatorResult)"));
});

test('extra INCOMPLETE / FAILED return before replacing extra READY RAM', () => {
  const reject = extra.indexOf('if (!payload)');
  const assign = extra.indexOf('extraNavigatorResult[id] =');
  assert.ok(reject >= 0 && assign > reject);
  const body = extra.slice(reject, assign);
  assert.ok(body.includes('return false'));
  assert.ok(!body.includes('extraNavigatorResult[id]'));
  assert.ok(!body.includes('setNavigatorOverlay'));
});

test('extra READY / READY-EMPTY store payload on that slot only', () => {
  assert.ok(extra.includes('extraNavigatorResult[id] ='));
  assert.ok(extra.includes('setNavigatorOverlay(id, extraNavigatorResult[id])'));
  assert.ok(!extra.includes('liveNavigatorResult ='));
  assert.ok(!extra.includes("setNavigatorOverlay('primary'"));
  assert.ok(!extra.includes('readyEmpty ? null'));
});

test('primary and extra share classify, not RAM', () => {
  assert.ok(commit.includes('navigatorReadyPackPayload(result)'));
  assert.ok(extra.includes('navigatorReadyPackPayload(result)'));
  assert.ok(!commit.includes('extraNavigatorResult'));
});

console.log('navigator_pack_commit_test: ALL PASS');
