/**
 * Navigator Rendering V1 step 2 — per-slot decorate and line filter.
 * Run: node web/navigator_slot_decorate_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');

const decorate = (() => {
  const start = ctrl.indexOf('function decorateOverlay');
  return ctrl.slice(start, ctrl.indexOf('const NAV_TIPS', start));
})();

const filter = (() => {
  const start = ctrl.indexOf('function filterNavigatorLinesByTerm');
  return ctrl.slice(start, ctrl.indexOf('function filterNavigatorMarkersByHHLL', start));
})();

test('decorateOverlay loads pane settings for args.slotId, not getContext', () => {
  assert.ok(decorate.includes("loadNavigatorPaneSettings('price', slotId)"));
  assert.ok(!decorate.includes('getContext()'));
  assert.ok(decorate.includes("filterNavigatorLinesByTerm(lines, 'price', slotId)"));
  assert.ok(decorate.includes('NavigatorPrefs.isVisible(slotId)'));
});

test('line filter uses the same slot document as C.1 pane settings', () => {
  assert.ok(filter.includes('function filterNavigatorLinesByTerm(lines, pane, slotId)'));
  assert.ok(filter.includes("slotId || activeSettingsSlotId || 'primary'"));
  assert.ok(filter.includes('loadNavigatorPaneSettings(pane, slot)'));
  assert.ok(!filter.includes('getContext()'));
});

test('chart overlay maps lines with state.slotId before decorate', () => {
  assert.ok(core.includes('function mapPriceNavigatorLines(dto, candles, slotId)'));
  assert.ok(core.includes("filterNavigatorLinesByTerm(mapped, 'price', slotId)"));
  assert.ok(core.includes('mapPriceNavigatorLines(dto, candles, state && state.slotId)'));
  const apply = core.slice(
    core.indexOf('function applyPriceNavigatorOverlay'),
    core.indexOf('function primaryTfIs15m'),
  );
  assert.ok(apply.includes('slotId: state && state.slotId'));
});

console.log('navigator_slot_decorate_test: ALL PASS');
