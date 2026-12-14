/**
 * Chapter 1 — Navigator legend lifecycle, settings apply, marker styles.
 * Run: node web/navigator_ui_reliability_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const NavigatorPrefs = require('./ui/navigator-prefs.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const rsx = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const plugin = fs.readFileSync(path.join(__dirname, 'trendline_plugin.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');

test('legend syncs on init without OK', () => {
  assert.ok(ctrl.includes('function syncPriceNavigatorLegend'));
  assert.ok(ctrl.includes('function init()'));
  assert.ok(/function init\(\) \{[\s\S]*syncPriceNavigatorLegend\(\)/.test(ctrl));
  assert.ok(boot.includes('NavigatorController.syncPriceNavigatorLegend'));
  assert.ok(!ctrl.includes("legendEl.innerHTML = ''"));
});

test('settings debounce matches RSX 200ms and pack after POST', () => {
  assert.ok(rsx.includes('RSX_SETTINGS_DEBOUNCE_MS = 200'));
  assert.ok(ctrl.includes('}, 200);'));
  assert.ok(boot.includes('packLiveNavigatorsForIsland({ force: true })'));
  assert.ok(boot.includes('navigatorCalcFingerprint'));
  assert.ok(ctrl.includes("e.key === 'Enter'"));
});

test('presentation path does not require POST', () => {
  assert.ok(ctrl.includes('bindNavigatorLiveFields'));
  assert.ok(ctrl.includes('applyLivePresentation'));
  assert.ok(ctrl.includes('data-style-vis'));
});

test('HH/LL painter draws text not only circles', () => {
  assert.ok(plugin.includes('fillText'));
  assert.ok(plugin.includes("kind === 'HH'"));
  assert.ok(core.includes('decorateOverlay'));
});

test('marker styles persist independently per slot', () => {
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveSlotPref('primary', {
    enabled: true,
    hhll: 'Previous',
    markerStyles: { hhll: { visible: true, color: '#abcabc', size: 8 } },
  }, s);
  NavigatorPrefs.saveSlotPref('slot-2', {
    enabled: true,
    hhll: 'Only',
    markerStyles: { hhll: { visible: true, color: '#ffffff', size: 9 } },
  }, s);
  const a = NavigatorPrefs.loadSlotPref('primary', s);
  const b = NavigatorPrefs.loadSlotPref('slot-2', s);
  assert.strictEqual(a.markerStyles.hhll.color, '#abcabc');
  assert.strictEqual(b.markerStyles.hhll.color, '#ffffff');
  assert.strictEqual(a.hhll, 'Previous');
  assert.strictEqual(b.hhll, 'Only');
});

test('legacy closeBreak styles migrate to independent long/short colors', () => {
  const migrated = NavigatorPrefs.normalizeMarkerStyles({
    closeBreak: { visible: true, color: '#d1d4dc', size: 4 },
    hhll: { visible: true, color: '#ffffff', size: 9 },
  });
  assert.strictEqual(migrated.closeBreak.visible, true);
  assert.strictEqual(migrated.closeBreak.size, 4);
  assert.strictEqual(migrated.closeBreakLong.color, '#22c1c3');
  assert.strictEqual(migrated.closeBreakShort.color, '#a855f7');
  assert.strictEqual(migrated.closeBreakLong.size, 4);
  assert.strictEqual(migrated.hhll.color, '#ffffff');
});

test('display filter keeps wick independent of HH/LL None', () => {
  const markers = [
    { type: 'HH', text: 'HH' },
    { type: 'PrevH' },
    { type: 'WickBreak' },
    { type: 'CloseBreak' },
    { type: 'CloseBreakLong' },
  ];
  const none = NavigatorPrefs.filterMarkersForDisplay(markers, {
    hhll: 'None',
    markerStyles: NavigatorPrefs.defaultMarkerStyles(),
  });
  assert.deepStrictEqual(none.map((m) => m.type), ['WickBreak']);
  const shown = NavigatorPrefs.defaultMarkerStyles();
  shown.closeBreak.visible = true;
  const withBreak = NavigatorPrefs.filterMarkersForDisplay(markers, {
    hhll: 'None',
    markerStyles: shown,
  });
  assert.ok(withBreak.some((m) => m.type === 'CloseBreak'));
  assert.ok(withBreak.some((m) => m.type === 'CloseBreakLong'));
  const only = NavigatorPrefs.filterMarkersForDisplay(markers, {
    hhll: 'Only',
    markerStyles: NavigatorPrefs.defaultMarkerStyles(),
  });
  assert.ok(only.some((m) => m.type === 'HH'));
  assert.ok(!only.some((m) => m.type === 'PrevH'));
  const prev = NavigatorPrefs.filterMarkersForDisplay(markers, {
    hhll: 'Previous',
    markerStyles: NavigatorPrefs.defaultMarkerStyles(),
  });
  assert.ok(prev.some((m) => m.type === 'PrevH'));
  assert.ok(prev.some((m) => m.type === 'HH'));
});

test('navigator inputs are stored per slot', () => {
  assert.ok(ctrl.includes('dashboard_nav_settings_v1_'));
  assert.ok(ctrl.includes('resolveSettingsSlot'));
  assert.ok(boot.includes('navSettings'));
  assert.ok(boot.includes("slot === 'primary'"));
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveDefault({
    enabled: true, hhll: 'Only', markerStyles: {},
    calc: { longLen: 44, trendType: 'Body' },
  }, s);
  const loaded = NavigatorPrefs.loadDefault(s);
  assert.strictEqual(loaded.calc.longLen, 44);
  loaded.calc.longLen = 1;
  assert.strictEqual(NavigatorPrefs.loadDefault(s).calc.longLen, 44);
});

test('saved default seeds only an unconfigured slot', () => {
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveDefault({
    enabled: true,
    visible: false,
    hhll: 'Only',
    markerStyles: { hhll: { visible: true, color: '#123456', size: 7 } },
  }, s);
  const again = NavigatorPrefs.loadDefault(s);
  assert.strictEqual(again.hhll, 'Only');
  assert.strictEqual(again.markerStyles.hhll.color, '#123456');
  assert.strictEqual(again.visible, false);
  const fresh = NavigatorPrefs.ensureSlotFromDefault('slot-9', s);
  assert.strictEqual(fresh.hhll, 'Only');
  assert.strictEqual(fresh.enabled, false);
  NavigatorPrefs.saveSlotPref('slot-4', { enabled: true, hhll: 'Previous' }, s);
  const kept = NavigatorPrefs.ensureSlotFromDefault('slot-4', s);
  assert.strictEqual(kept.hhll, 'Previous');
  assert.strictEqual(NavigatorPrefs.loadSlotPref('slot-9', s).hhll, 'Only');
  assert.strictEqual(NavigatorPrefs.loadDefault({ getItem() { return null; } }), null);
  assert.ok(ctrl.includes('Save as default'));
  assert.ok(ctrl.includes('btn-apply-default'));
});

test('tooltips describe engine filters not generic jargon', () => {
  assert.ok(ctrl.includes('TR >= ATR'));
  assert.ok(ctrl.includes('pending break'));
  assert.ok(ctrl.includes('data-tip="momentum"'));
  assert.ok(ctrl.includes('class="nav-info"'));
});

console.log('navigator_ui_reliability_test: ALL PASS');
