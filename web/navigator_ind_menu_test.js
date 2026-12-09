/**
 * Indicator Menu + Navigator per-slot prefs.
 * Run: node web/navigator_ind_menu_test.js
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

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

const markers = [
  { type: 'HH', text: 'HH', time: 1 },
  { type: 'LL', text: 'LL', time: 2 },
  { type: 'WickBreak', text: '●', time: 3 },
  { type: 'PrevH', text: 'PrevH', time: 4 },
];

test('1 fresh slot defaults OFF', () => {
  const s = memoryStorage();
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).enabled, false);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).userSet, false);
});

test('2 saved ON survives reload', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).enabled, true);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).userSet, true);
});

test('3 saved OFF survives reload', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: false }, s);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).enabled, false);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).userSet, true);
});

test('4 one slot cannot overwrite another', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  NavigatorPrefs.saveSlotPref('slot-2', { enabled: false }, s);
  assert.strictEqual(NavigatorPrefs.isEnabled('primary', s), true);
  assert.strictEqual(NavigatorPrefs.isEnabled('slot-2', s), false);
});

test('5 new extra slots start OFF', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('slot-3', s).enabled, false);
});

test('6 unsupported TF does not destroy saved preference', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true, hhll: 'Only' }, s);
  const demand = NavigatorPrefs.demandTimeframes([{ id: 'primary', tf: '1w' }], s);
  assert.deepStrictEqual(demand, []);
  assert.strictEqual(NavigatorPrefs.isEnabled('primary', s), true);
  assert.strictEqual(NavigatorPrefs.hhllMode('primary', s), 'Only');
});

test('7 returning to supported TF restores saved ON', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  NavigatorPrefs.demandTimeframes([{ id: 'primary', tf: '1w' }], s);
  const demand = NavigatorPrefs.demandTimeframes([{ id: 'primary', tf: '15m' }], s);
  assert.deepStrictEqual(demand, ['15m']);
});

test('8 shared demand stays while another slot needs it', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  NavigatorPrefs.saveSlotPref('slot-2', { enabled: true }, s);
  let demand = NavigatorPrefs.demandTimeframes([
    { id: 'primary', tf: '15m' },
    { id: 'slot-2', tf: '15m' },
  ], s);
  assert.deepStrictEqual(demand, ['15m']);
  NavigatorPrefs.saveSlotPref('primary', { enabled: false }, s);
  demand = NavigatorPrefs.demandTimeframes([
    { id: 'primary', tf: '15m' },
    { id: 'slot-2', tf: '15m' },
  ], s);
  assert.deepStrictEqual(demand, ['15m']);
});

test('9 demand released when last relevant slot disables', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  NavigatorPrefs.saveSlotPref('slot-2', { enabled: true }, s);
  NavigatorPrefs.saveSlotPref('primary', { enabled: false }, s);
  NavigatorPrefs.saveSlotPref('slot-2', { enabled: false }, s);
  const demand = NavigatorPrefs.demandTimeframes([
    { id: 'primary', tf: '15m' },
    { id: 'slot-2', tf: '15m' },
  ], s);
  assert.deepStrictEqual(demand, []);
});

test('10 fresh HH/LL defaults None', () => {
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', memoryStorage()).hhll, 'None');
});

test('11 previously saved HH/LL restored', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { hhll: 'Previous' }, s);
  assert.strictEqual(NavigatorPrefs.hhllMode('primary', s), 'Previous');
});

test('12 None suppresses labels and dots', () => {
  assert.deepStrictEqual(NavigatorPrefs.filterMarkersByHHLL(markers, 'None'), []);
});

test('13 Only HH/LL keeps Label HH/LL, drops WickBreak', () => {
  const out = NavigatorPrefs.filterMarkersByHHLL(markers, 'Only');
  assert.deepStrictEqual(out.map((m) => m.type), ['HH', 'LL']);
});

test('14 previous H/L uses engine Prev markers only, not WickBreak', () => {
  const out = NavigatorPrefs.filterMarkersByHHLL(markers, 'Previous');
  assert.deepStrictEqual(out.map((m) => m.type), ['HH', 'LL', 'PrevH']);
  assert.ok(!out.some((m) => m.type === 'WickBreak'));
});

test('15 Go payload distinguishes PrevH/PrevL from WickBreak', () => {
  const go = fs.readFileSync(path.join(__dirname, '../market/trendline_navigator.go'), 'utf8');
  assert.ok(go.includes('Type: "Label"'));
  assert.ok(go.includes('NavigatorMarkerWickBreak'));
  assert.ok(go.includes('NavigatorMarkerPrevH'));
  assert.ok(go.includes('NavigatorMarkerPrevL'));
});

test('16 RSX still uses global POST path', () => {
  const api = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');
  const rsx = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(api.includes('settings/indicators') || api.includes('pushRsxSettings') || api.includes('Rsx'));
  assert.ok(rsx.includes('RSX calculation settings — applies to all charts'));
  assert.ok(html.includes('RSX calculation settings — applies to all charts'));
});

test('17-19 pane layout still per-slot keys; Ind menu catalogs overlay+panes', () => {
  const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(pane.includes("title: 'Navigator'"));
  assert.ok(pane.includes("hint: 'Overlay'"));
  assert.ok(pane.includes("hint: 'Pane'"));
  assert.ok(pane.includes('data-nav-enabled'));
  assert.ok(ws.includes("lsKey: 'dashboard_pane_layout_' + slotId"));
});

test('20-24 Ind menu duplicate hosts, unsupported TF copy, extra menus', () => {
  const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
  const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
  assert.ok(pane.includes("['rsx', 'wozduh']"));
  assert.ok(pane.includes('Navigator is unavailable'));
  assert.ok(pane.includes('openNavigatorPopup'));
  assert.ok(boot.includes('function refreshIndicatorMenus'));
  assert.ok(boot.includes('data-slot-ind-menu'));
});

test('legacy dashboard_nav_settings_live_* is not migrated as user ON', () => {
  const s = memoryStorage();
  s.setItem('dashboard_nav_settings_live_price', JSON.stringify({ targetPrice: true, enabled: true }));
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).enabled, false);
  assert.strictEqual(NavigatorPrefs.loadSlotPref('primary', s).userSet, false);
});

test('dialog is English and omits Bar Color / Russian MTF', () => {
  const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(ctrl.includes('Navigator Settings'));
  assert.ok(ctrl.includes('HH/LL &amp; previous H/L') || ctrl.includes('HH/LL & previous H/L'));
  assert.ok(!ctrl.includes('Синхронизация'));
  assert.ok(!html.includes('Синхронизация ТФ'));
  assert.ok(!html.includes('data-nav-field="barColor"'));
});

test('HH/LL paint uses white labels', () => {
  const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
  assert.ok(ctrl.includes("color: '#ffffff'"));
  assert.ok(ctrl.includes("kind === 'Prev'"));
});

console.log('navigator_ind_menu_test: ALL PASS');
