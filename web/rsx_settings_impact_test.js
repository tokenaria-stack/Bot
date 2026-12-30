/**
 * Settings apply: window identity + AnnotationOnly vs IndicatorReplay routes.
 * Run: node web/rsx_settings_impact_test.js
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
const store = fs.readFileSync(path.join(__dirname, 'columnar-store.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');

test('omitted applyProjection windowMode does not default to live', () => {
  const fn = store.slice(store.indexOf('applyProjection(snapshot, options = {})'), store.indexOf('replaceMonolith(columnarJson, options = {})'));
  assert.ok(fn.includes("options.windowMode === 'history' || options.windowMode === 'live'"));
  assert.ok(!fn.includes("this.windowMode = 'live';"));
});

test('AnnotationOnly uses mergeAnnotations and indicators paint', () => {
  const fn = boot.slice(boot.indexOf('async function reloadRsxAnnotations'), boot.indexOf('Soft indicator reload'));
  assert.ok(fn.includes('mergeAnnotations'));
  assert.ok(fn.includes('paintRsxIndicators'));
  assert.ok(!fn.includes('applyProjection'));
  assert.ok(!fn.includes('wsSubscribeTf'));
  assert.ok(!fn.includes('loadDashboard'));
  assert.ok(!fn.includes("mode: 'full'"));
});

test('IndicatorReplay still applyProjection with preserved windowMode', () => {
  const fn = boot.slice(boot.indexOf('async function reloadLiveForRsxSettings'), boot.indexOf('async function reloadExtraRsxProjections'));
  assert.ok(fn.includes('applyProjection'));
  assert.ok(fn.includes('preserveStoreWindowMode'));
  assert.ok(fn.includes("mode: 'full'"));
  assert.ok(!fn.includes('wsSubscribeTf'));
  assert.ok(!fn.includes('loadDashboard'));
});

test('impact router does not duplicate ChangeImpact table', () => {
  const fn = boot.slice(boot.indexOf('async function applyRsxSettingsImpact'), boot.indexOf('async function reloadRsxAnnotations'));
  assert.ok(fn.includes("impact === 'AnnotationOnly'"));
  assert.ok(fn.includes('reloadLiveForRsxSettings'));
  assert.ok(!fn.includes('osc_equal_tolerance'));
  assert.ok(!fn.includes('pivot_radius'));
});

test('extra hydrate still names LIVE (not a settings path)', () => {
  assert.ok(ws.includes("windowMode: 'live'"));
  assert.ok(ws.includes('slotIds:'));
});

test('FEGap recovery still uses requestDenseRecovery', () => {
  assert.ok(boot.includes("requestDenseRecovery('fe_gapDetected')"));
  assert.ok(boot.includes('appendResult?.gapDetected'));
});

console.log('rsx_settings_impact_test.js passed');
