/**
 * Wozduh + RSX Save as default / Default (MA mechanic).
 * Run: node web/wozduh_rsx_default_prefs_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { SettingsRenderer } = require('./ui/settings-renderer.js');
const WozduhCrossoverPrefs = require('./wozduh-crossover-prefs.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function memStorage() {
  const map = Object.create(null);
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    },
    setItem(key, value) {
      map[key] = String(value);
    },
    removeItem(key) {
      delete map[key];
    },
  };
}

const visComponents = [
  { id: 'woz_vol_rsi_ema12', renderOptions: { defaultVisible: true } },
  { id: 'woz_vol_rsi_ema5', renderOptions: { defaultVisible: true } },
];

test('Wozduh save as default seeds a new extra slot and does not rewrite an existing one', () => {
  global.localStorage = memStorage();
  SettingsRenderer.saveDefault({ woz_vol_rsi_ema12: false, woz_vol_rsi_ema5: true });
  const saved = SettingsRenderer.loadDefault();
  assert.strictEqual(saved.woz_vol_rsi_ema12, false);
  saved.woz_vol_rsi_ema12 = true;
  assert.strictEqual(SettingsRenderer.loadDefault().woz_vol_rsi_ema12, false);

  const seeded = SettingsRenderer.seedFromDefault('slot-2', visComponents);
  assert.strictEqual(seeded.woz_vol_rsi_ema12, false);
  assert.strictEqual(seeded.woz_vol_rsi_ema5, true);
  assert.ok(SettingsRenderer.hasPrefsKey(SettingsRenderer.slotPrefsKey('slot-2')));

  const extraKey = SettingsRenderer.slotPrefsKey('slot-3');
  global.localStorage.setItem(extraKey, JSON.stringify({ woz_vol_rsi_ema12: true, woz_vol_rsi_ema5: false }));
  const kept = SettingsRenderer.seedFromDefault('slot-3', visComponents);
  assert.strictEqual(kept.woz_vol_rsi_ema12, true);
  assert.strictEqual(kept.woz_vol_rsi_ema5, false);

  assert.notStrictEqual(SettingsRenderer.slotPrefsKey('live'), SettingsRenderer.slotPrefsKey('slot-2'));
  global.localStorage = memStorage();
  assert.strictEqual(SettingsRenderer.loadDefault(), null);
});

test('Wozduh Default on one extra key does not rewrite primary live prefs', () => {
  global.localStorage = memStorage();
  const liveKey = SettingsRenderer.slotPrefsKey('live');
  global.localStorage.setItem(liveKey, JSON.stringify({ woz_vol_rsi_ema12: true, woz_vol_rsi_ema5: true }));
  SettingsRenderer.saveDefault({ woz_vol_rsi_ema12: false, woz_vol_rsi_ema5: false });
  SettingsRenderer.seedFromDefault('slot-a', visComponents);
  const extraKey = SettingsRenderer.slotPrefsKey('slot-a');
  global.localStorage.setItem(extraKey, JSON.stringify(SettingsRenderer.loadDefault()));
  const live = JSON.parse(global.localStorage.getItem(liveKey));
  assert.strictEqual(live.woz_vol_rsi_ema12, true);
  const extra = JSON.parse(global.localStorage.getItem(extraKey));
  assert.strictEqual(extra.woz_vol_rsi_ema12, false);
});

test('Wozduh crossover default is a separate key from live overlay prefs', () => {
  WozduhCrossoverPrefs.setStorage(memStorage());
  assert.strictEqual(WozduhCrossoverPrefs.loadDefault(), null);
  WozduhCrossoverPrefs.patch('woz_vol_rsi_ema12_x_ema5', { visible: false, size: 12 });
  WozduhCrossoverPrefs.saveDefault();
  const saved = WozduhCrossoverPrefs.loadDefault();
  assert.strictEqual(saved['woz_vol_rsi_ema12_x_ema5'].visible, false);
  assert.strictEqual(saved['woz_vol_rsi_ema12_x_ema5'].size, 12);
  WozduhCrossoverPrefs.patch('woz_vol_rsi_ema12_x_ema5', { visible: true, size: 8 });
  WozduhCrossoverPrefs.applyDefault();
  assert.strictEqual(WozduhCrossoverPrefs.resolved('woz_vol_rsi_ema12_x_ema5').visible, false);
  assert.strictEqual(WozduhCrossoverPrefs.resolved('woz_vol_rsi_ema12_x_ema5').size, 12);
  assert.notStrictEqual(WozduhCrossoverPrefs.STORAGE_KEY, WozduhCrossoverPrefs.DEFAULT_KEY);
});

test('RSX save as default / restore; extra vis save does not overwrite stored calc', () => {
  global.window = global;
  global.document = {
    querySelectorAll() { return []; },
    getElementById() { return null; },
  };
  global.defaultRsxSettings = () => ({
    length: 14,
    div_lookback: 90,
    signal_length: 9,
    source: 'hlc3',
    pivot_radius: 2,
    min_price_delta_ratio: 0,
    min_osc_delta: 0,
    show_tv_div: true,
    show_tv_pivot: true,
    show_zz_div: true,
    show_fractal_div: true,
    show_fractal_pivot: true,
  });
  global.LS_RSX_SETTINGS_LIVE_KEY = 'dashboard_rsx_settings_live';
  global.LS_RSX_LOOKBACK_KEY = 'dashboard_rsx_lookback';
  global.LS_RSX_SIGNAL_LENGTH_KEY = 'dashboard_rsx_signal_length';
  global.LS_RSX_LENGTH_KEY = 'dashboard_rsx_length';
  global.normalizeRsxSettingsFromAPI = (raw, defaults) => Object.assign({}, defaults, raw);
  global.coerceRsxSettingsForAPI = (s) => s;
  global.clampRsxLength = (n) => n;
  global.clampRsxDivLookback = (n) => n;
  global.clampRsxSignalLength = (n) => n;
  global.clampRsxPivotRadius = (n) => n;
  global.rsxVisibilityFlagsFrom = (settings, defaults) => ({
    show_tv_div: settings?.show_tv_div ?? defaults?.show_tv_div,
    show_tv_pivot: settings?.show_tv_pivot ?? defaults?.show_tv_pivot,
    show_zz_div: settings?.show_zz_div ?? defaults?.show_zz_div,
    show_fractal_div: settings?.show_fractal_div ?? defaults?.show_fractal_div,
    show_fractal_pivot: settings?.show_fractal_pivot ?? defaults?.show_fractal_pivot,
  });
  delete require.cache[require.resolve('./ui/rsx-controller.js')];
  const RsxController = require('./ui/rsx-controller.js');
  const store = memStorage();
  assert.strictEqual(RsxController.loadDefault(store), null);
  RsxController.saveDefault({
    length: 21,
    signal_length: 5,
    show_tv_div: false,
    show_tv_pivot: true,
    show_zz_div: true,
    show_fractal_div: true,
    show_fractal_pivot: true,
  }, store);
  const saved = RsxController.loadDefault(store);
  assert.strictEqual(saved.length, 21);
  assert.strictEqual(saved.show_tv_div, false);

  RsxController.saveDefaultKeepingCalc({
    show_tv_div: true,
    show_tv_pivot: false,
    show_zz_div: true,
    show_fractal_div: true,
    show_fractal_pivot: true,
  }, store);
  const afterExtra = RsxController.loadDefault(store);
  assert.strictEqual(afterExtra.length, 21, 'extra save must keep calc');
  assert.strictEqual(afterExtra.show_tv_div, true);
  assert.strictEqual(afterExtra.show_tv_pivot, false);

  const store2 = memStorage();
  store2.setItem('dashboard_rsx_settings_live', JSON.stringify({
    length: 14, show_tv_div: true, show_tv_pivot: true,
  }));
  RsxController.saveDefault({ length: 21, show_tv_div: false }, store2);
  assert.notStrictEqual(JSON.parse(store2.getItem('dashboard_rsx_settings_live')).length, 21);
});

test('UI: Save as default / Default exist for Wozduh rebuild, primary RSX, extra RSX', () => {
  const renderer = fs.readFileSync(path.join(__dirname, 'ui/settings-renderer.js'), 'utf8');
  assert.ok(renderer.includes('data-wozduh-save-default'));
  assert.ok(renderer.includes('data-wozduh-default'));
  assert.ok(renderer.includes("wozduh_visibility_prefs_default_v1"));
  assert.ok(renderer.includes('function seedFromDefault'));
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('data-rsx-save-default'));
  assert.ok(html.includes('data-rsx-default'));
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('data-rsx-save-default'));
  assert.ok(ws.includes('function seedSlotRsxVis'));
  assert.ok(ws.includes('saveDefaultKeepingCalc'));
  const rsx = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
  assert.ok(rsx.includes("wrap.id === 'rsx-wrap'"));
  assert.ok(rsx.includes('dashboard_rsx_settings_default_v1'));
});

test('MA default keys stay independent', () => {
  const ma = fs.readFileSync(path.join(__dirname, 'ui/ma-prefs.js'), 'utf8');
  assert.ok(ma.includes("dashboard_ma_default_v1"));
  const renderer = fs.readFileSync(path.join(__dirname, 'ui/settings-renderer.js'), 'utf8');
  assert.ok(!renderer.includes('dashboard_ma_default_v1'));
  const rsx = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
  assert.ok(!rsx.includes('dashboard_ma_default_v1'));
  assert.ok(!rsx.includes('wozduh_visibility_prefs_default_v1'));
});

console.log('wozduh_rsx_default_prefs_test: ALL PASS');
