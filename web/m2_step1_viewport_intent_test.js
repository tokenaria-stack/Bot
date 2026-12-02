'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('extra RSX Signals uses indicators, not full candle paint', () => {
  const src = read('ui/workspace.js');
  const fn = src.slice(src.indexOf('function bindSlotRsxVis'), src.indexOf('function mountSlotPaneChrome'));
  assert.ok(fn.includes("mode: 'indicators'"));
  assert.ok(!fn.includes("mode: 'full'"));
});

test('primary RSX vis checkboxes use indicators, not unspecified full', () => {
  const src = read('ui/rsx-controller.js');
  const fn = src.slice(src.indexOf('function refreshPivotsOnChart'), src.indexOf('async function saveSettingsFromMenu'));
  assert.ok(fn.includes("mode: 'indicators'"));
  assert.ok(!fn.includes("mode: 'full'"));
});

test('TF hydrate still requests full + fresh', () => {
  const src = read('ui/workspace.js');
  assert.ok(src.includes("mode: 'full', viewport: 'fresh'"));
});

test('compositor unspecified viewport preserves; fresh still FreshLives with tip', () => {
  const nav = read('chart-compositor.js');
  const fn = nav.slice(nav.indexOf('_navigateAfterPaint(intent'), nav.indexOf('static captureViewportAnchor'));
  assert.ok(fn.includes("viewport === 'preserve' || viewport == null"));
  const afterPreserve = fn.slice(fn.indexOf("viewport === 'preserve' || viewport == null"));
  const freshGate = afterPreserve.slice(afterPreserve.indexOf("if (viewport === 'fresh'"));
  assert.ok(freshGate.includes("viewport === 'fresh'"));
  assert.ok(!freshGate.startsWith("if (viewport === 'fresh'") || !/viewport === 'fresh'\s*\|\|[\s\S]{0,40}viewport == null/.test(freshGate));
  assert.ok(fn.includes('proposeFreshLive({ tipLogical })'));
  assert.ok(!fn.includes('proposeFreshLive({})'));
});

test('indicators flush does not applyFullData or navigate', () => {
  const src = read('chart-compositor.js');
  const fn = src.slice(src.indexOf('_flushIndicators(intent) {'), src.indexOf('_flushDelta(intent) {'));
  assert.ok(fn.includes('_applyDdrPlots'));
  assert.ok(fn.includes('_applyAnnotations'));
  assert.ok(fn.includes('_pinSharedTimeView'));
  assert.ok(!fn.includes('applyFullData'));
  assert.ok(!fn.includes('_navigateAfterPaint'));
});

console.log('m2_step1_viewport_intent_test ok');
