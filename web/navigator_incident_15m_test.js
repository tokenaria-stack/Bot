/**
 * Incident repair — 15m Navigator overlay / eye / settings.
 * Run: node web/navigator_incident_15m_test.js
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
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
  };
}

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '../server/webserver.go'), 'utf8');

test('15m remains a supported demand TF', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  assert.deepStrictEqual(
    NavigatorPrefs.demandTimeframes([{ id: 'primary', tf: '15m' }], s),
    ['15m'],
  );
});

test('eye visibility is per-slot and independent of enabled', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true, visible: false }, s);
  NavigatorPrefs.saveSlotPref('slot-2', { enabled: true, visible: true }, s);
  assert.strictEqual(NavigatorPrefs.isEnabled('primary', s), true);
  assert.strictEqual(NavigatorPrefs.isVisible('primary', s), false);
  assert.strictEqual(NavigatorPrefs.isVisible('slot-2', s), true);
});

test('missing visible key reloads as shown', () => {
  const s = memoryStorage();
  s.setItem('dashboard_nav_slot_pref_v1_primary', JSON.stringify({
    v: 1, enabled: true, hhll: 'None',
  }));
  assert.strictEqual(NavigatorPrefs.isVisible('primary', s), true);
  assert.strictEqual(NavigatorPrefs.isEnabled('primary', s), true);
});

test('legend rebuild must not force visible true', () => {
  assert.ok(!ctrl.includes("price.trendlines = { visible: true }"));
  assert.ok(ctrl.includes('pref.visible !== false'));
});

test('eye toggle writes slot visible and applies presentation, not demand', () => {
  assert.ok(ctrl.includes("saveSlotPref(slotId || activeSettingsSlotId || 'primary', {"));
  assert.ok(ctrl.includes('visible: state.visible'));
  assert.ok(ctrl.includes('applyLivePresentation();'));
  const toggle = ctrl.slice(ctrl.indexOf('function toggleLegendVisibility'));
  const body = toggle.slice(0, toggle.indexOf('function hideAllPopups'));
  assert.ok(!body.includes('notifySettingsChanged'));
  assert.ok(!body.includes('subscribeWorkspaceTfs'));
});

test('applyLivePresentation does not paint null over a missing pack', () => {
  assert.ok(ctrl.includes('if (!result) return;'));
  assert.ok(ctrl.includes('NavigatorPrefs.isEnabled(id)'));
});

test('settings POST does not own navigator demand', () => {
  const handler = server.slice(server.indexOf('func (d *DashboardServer) handleNavigatorSettings'));
  const body = handler.slice(0, handler.indexOf('func (d *DashboardServer) handleUIManifest'));
  assert.ok(body.includes('syncMasterNavigatorPanes()'));
  assert.ok(!body.includes('syncNavigatorDemand(d.tradingTimeframe)'));
});

test('calc POST is sequenced and skips duplicate fingerprints', () => {
  assert.ok(boot.includes('function navigatorCalcFingerprint'));
  assert.ok(boot.includes('navSettingsSyncSeq'));
  assert.ok(boot.includes('fp === navLastAppliedFingerprint'));
  assert.ok(boot.includes('if (seq !== navSettingsSyncSeq) return;'));
  assert.ok(boot.includes('await API.postNavigatorSettings(payload)'));
  assert.ok(boot.includes('await packNavigatorsForSlot(slot, { force: true })'));
  assert.ok(boot.includes('demanded.size === 0'));
});

test('Ind enable packs after demand even if calc fingerprint is unchanged', () => {
  const sub = boot.slice(boot.indexOf('async function subscribeWorkspaceTfs'), boot.indexOf('window.subscribeWorkspaceTfs'));
  assert.ok(sub.includes('await syncWorkspaceNavigatorDemand()'));
  assert.ok(sub.includes('packLiveNavigatorsForIsland({ force: true })'));
  assert.ok(sub.includes('recoverNavigatorOverlayIfBlank()'));
  assert.ok(boot.includes('rememberNavigatorDemandCoverage'));
  assert.ok(boot.includes('res.island === true'));
  const onChange = pane.slice(pane.indexOf('onChange: (checked) =>'), pane.indexOf('onGear:'));
  assert.ok(onChange.includes('flushSettingsChanged'));
  assert.ok(onChange.includes('subscribeWorkspaceTfs'));
  assert.ok(onChange.indexOf('flushSettingsChanged') < onChange.indexOf('subscribeWorkspaceTfs'));
});

test('loadDashboard demands Navigator only after replaceMonolith', () => {
  const load = boot.slice(boot.indexOf('async function loadDashboard'), boot.indexOf('window.seekHistoryIsland'));
  const fetchHist = load.indexOf('await API.fetchColumnarHistory');
  const monolith = load.indexOf('replaceMonolith(columnar');
  const demand = load.indexOf('await syncWorkspaceNavigatorDemand()');
  assert.ok(fetchHist >= 0 && monolith > fetchHist);
  assert.ok(demand > monolith);
  assert.ok(load.includes('await recoverNavigatorOverlayIfBlank()'));
  const preSwap = load.slice(0, monolith);
  assert.ok(!preSwap.includes('syncWorkspaceNavigatorDemand'));
});

test('Defaults must not disable the slot', () => {
  const reset = ctrl.slice(ctrl.indexOf("popup.querySelector('.btn-reset')"));
  const body = reset.slice(0, reset.indexOf('function ensureNavigatorPopup'));
  assert.ok(!body.includes('enabled: false'));
});

test('incomplete pack does not paint null over a committed result', () => {
  assert.ok(boot.includes('function navigatorReadyPackPayload'));
  assert.ok(boot.includes("if (packStatus !== 'ready') return null"));
  assert.ok(boot.includes("ChartAdapter.setNavigatorOverlay('primary', liveNavigatorResult)"));
  assert.ok(!boot.includes("readyEmpty ? null : liveNavigatorResult"));
  assert.ok(boot.includes('clearNavigatorDisabledState'));
});

test('15m TF gate uses slot tf or currentTf, empty tf is not unsupported', () => {
  assert.ok(core.includes('slotTf || (id === PRIMARY && typeof window !== \'undefined\' ? (window.currentTf || \'\') : \'\')'));
  assert.ok(core.includes('if (tf && typeof NavigatorPrefs !== \'undefined\''));
});

test('eye off does not drop demand for 15m', () => {
  const s = memoryStorage();
  NavigatorPrefs.saveSlotPref('primary', { enabled: true, visible: false }, s);
  assert.deepStrictEqual(
    NavigatorPrefs.demandTimeframes([{ id: 'primary', tf: '15m' }], s),
    ['15m'],
  );
});

console.log('navigator_incident_15m_test: ALL PASS');
