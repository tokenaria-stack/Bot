'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SvpPrefs = require('./ui/svp-prefs.js');
const { svpHistogramLayouts } = require('./svp-primitive.js');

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

test('defaults are the three Trading Sessions clocks', () => {
  const pref = SvpPrefs.load(memoryStorage());
  assert.strictEqual(pref.enabled, false);
  assert.strictEqual(pref.showTickRange, false);
  assert.deepStrictEqual(pref.sessions.map((s) => s.id), ['tokyo', 'london', 'newyork']);
  assert.strictEqual(pref.sessions[0].timezone, 'Asia/Tokyo');
  assert.strictEqual(pref.sessions[1].color, '#FF9800');
  assert.strictEqual(pref.sessions[2].name, 'New York');
  assert.strictEqual(pref.sessions[2].timezone, 'America/New_York');
});

test('old single-session storage migrates to the three defaults once', () => {
  const s = memoryStorage();
  s.setItem(SvpPrefs.LS_KEY, JSON.stringify({
    enabled: true, name: 'Session', timezone: 'UTC', color: '#112233', vaPercent: 80, rows: 12,
  }));
  const pref = SvpPrefs.load(s);
  assert.strictEqual(pref.enabled, true);
  assert.strictEqual(pref.vaPercent, 80);
  assert.strictEqual(pref.rows, 12);
  assert.strictEqual(pref.sessions[0].name, 'Tokyo');
  assert.notStrictEqual(pref.sessions[0].color, pref.sessions[1].color);
});

test('editing Tokyo does not rewrite London', () => {
  const s = memoryStorage();
  const pref = SvpPrefs.load(s);
  pref.sessions[0].name = 'Asia';
  pref.sessions[0].color = '#0000ff';
  SvpPrefs.save(pref, s);
  const again = SvpPrefs.load(s);
  assert.strictEqual(again.sessions[0].name, 'Asia');
  assert.strictEqual(again.sessions[1].name, 'London');
  assert.strictEqual(again.sessions[1].color, '#FF9800');
  assert.strictEqual(again.showTickRange, false);
});

test('visibility can hide a timeframe group', () => {
  const pref = SvpPrefs.defaults();
  pref.enabled = true;
  pref.visibility.minutes.on = false;
  assert.strictEqual(SvpPrefs.visibleOnTimeframe(pref, '15m'), false);
  pref.visibility.minutes.on = true;
  pref.visibility.minutes.max = 5;
  assert.strictEqual(SvpPrefs.visibleOnTimeframe(pref, '15m'), false);
  assert.strictEqual(SvpPrefs.visibleOnTimeframe(pref, '5m'), true);
  assert.strictEqual(SvpPrefs.visibleOnTimeframe(pref, '1h'), true);
  pref.enabled = false;
  assert.strictEqual(SvpPrefs.visibleOnTimeframe(pref, '1h'), false);
});

test('histogram widths use returned bins and do not invent prices', () => {
  const rows = svpHistogramLayouts({
    vap: { volume: [10, 40], binLow: [1, 2], binHigh: [2, 3] },
  }, { histogramWidth: 0.5 });
  assert.strictEqual(rows[0].priceLow, 1);
  assert.strictEqual(rows[1].priceHigh, 3);
  assert.ok(Math.abs(rows[1].span - 0.5) < 1e-9);
});

test('200ms debounce keeps only the last edit and flush runs now', () => {
  const pending = [];
  const debounce = SvpPrefs.createDebounce(200, (run, wait) => {
    pending.push({ run, wait });
    return pending.length;
  }, () => {});
  let ran = 0;
  debounce.push(() => { ran += 1; });
  debounce.push(() => { ran += 2; });
  assert.strictEqual(pending.length, 2);
  assert.strictEqual(pending[1].wait, 200);
  pending[0].run();
  assert.strictEqual(ran, 1);
  debounce.drop();
  debounce.flush(() => { ran += 10; });
  assert.strictEqual(ran, 11);
});

test('shared VAH color wins over a different VAL color', () => {
  const s = memoryStorage();
  s.setItem(SvpPrefs.LS_KEY, JSON.stringify({
    enabled: true,
    sessions: [{
      id: 'tokyo', name: 'Tokyo', start: '09:00', end: '15:00', timezone: 'Asia/Tokyo', color: '#2962FF',
      vahColor: '#111111', valColor: '#222222', vahWidth: 2, valWidth: 3,
      lineFillTransparency: 40,
    }],
  }));
  const pref = SvpPrefs.load(s);
  assert.strictEqual(pref.sessions[0].vahColor, '#111111');
  assert.strictEqual(pref.sessions[0].valColor, '#111111');
  assert.strictEqual(pref.sessions[0].valWidth, 2);
  assert.strictEqual(pref.sessions[0].labelColor, undefined);
  assert.strictEqual(pref.lineFillTransparency, 40);
  assert.strictEqual(pref.sessions.length, 1);
});

test('session transparency stays independent and 0 is opaque', () => {
  const s = memoryStorage();
  const pref = SvpPrefs.load(s);
  assert.strictEqual(pref.sessions[0].transparency, 85);
  pref.sessions[0].transparency = 10;
  pref.sessions[1].histogramColor = '#abcdef';
  SvpPrefs.save(pref, s);
  const again = SvpPrefs.load(s);
  assert.strictEqual(again.sessions[0].transparency, 10);
  assert.strictEqual(again.sessions[1].transparency, 85);
  assert.strictEqual(again.sessions[1].histogramColor, '#abcdef');
  assert.strictEqual(again.sessions[0].histogramColor, '#2962FF');
});

test('label sits below the box and the dialog has OK, Cancel, and a drag handle', () => {
  const prim = fs.readFileSync(path.join(__dirname, 'svp-primitive.js'), 'utf8');
  const ctrl = fs.readFileSync(path.join(__dirname, 'ui/svp-controller.js'), 'utf8');
  const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
  assert.ok(prim.includes('bottom + 4'));
  assert.ok(!prim.includes('bottom - 2'));
  assert.ok(ctrl.includes('data-legend="svp"'));
  assert.ok(ctrl.includes("contains('legend-gear')") && ctrl.includes('cancelDialog()'), 'second legend gear click discards');
  assert.ok(ctrl.includes('indicator-settings-menu__drag-handle'));
  assert.ok(ctrl.includes("textContent = 'OK'"));
  assert.ok(ctrl.includes('Cancel'));
  assert.ok(ctrl.includes('svp-days-menu'));
  assert.ok(!ctrl.includes('Label color'));
  assert.ok(!ctrl.includes("row('Box color'"));
  assert.ok(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').includes('scrollbar-width: none'));
  assert.ok(boot.includes("menu?.id === 'svp-settings'"));
});

test('menu and route stay off the drawing controller', () => {
  const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
  const api = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');
  const prim = fs.readFileSync(path.join(__dirname, 'svp-primitive.js'), 'utf8');
  const drawing = fs.readFileSync(path.join(__dirname, 'ui/drawing-controller.js'), 'utf8');
  assert.ok(pane.includes('Session Volume Profile'));
  assert.ok(api.includes('/api/svp'));
  assert.ok(!prim.includes('ctx.canvas'));
  assert.ok(!drawing.includes('/api/svp'));
});

test('extra slot prefs do not rewrite primary', () => {
  const store = memoryStorage();
  const primary = SvpPrefs.defaults();
  primary.enabled = true;
  primary.sessions[0].name = 'Tokyo primary';
  SvpPrefs.save(primary, store);
  const extra = SvpPrefs.defaults();
  extra.enabled = true;
  extra.sessions[0].name = 'Tokyo extra';
  SvpPrefs.save('slot-2', extra, store);
  assert.strictEqual(SvpPrefs.load(store).sessions[0].name, 'Tokyo primary');
  assert.strictEqual(SvpPrefs.load('slot-2', store).sessions[0].name, 'Tokyo extra');
  assert.notStrictEqual(SvpPrefs.slotKey('primary'), SvpPrefs.slotKey('slot-2'));
});

test('request uses the slot loaded candle window', () => {
  const ctrl = fs.readFileSync(path.join(__dirname, 'ui/svp-controller.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '../server/svp_api.go'), 'utf8');
  assert.ok(ctrl.includes('loadedCandleWindow(id)'), 'client reads that slot window');
  assert.ok(ctrl.includes('setSessionProfiles(slotOf(slotId)'), 'paint targets the slot');
  assert.ok(!ctrl.includes("state.slotId !== 'primary'"), 'extra charts are not skipped');
  assert.ok(ctrl.includes('endTime:'), 'request ends at the loaded window');
  assert.ok(ctrl.includes('limit:'), 'request carries the loaded bar count');
  assert.ok(server.includes('maCandleLimit') && server.includes('maWindowEnd') && server.includes('trimMABars'));
  assert.ok(!server.includes('defaultStateCandleLimit, 0'), 'handler does not force the live 3000 tail');
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('data-pane="price" data-context="${slotId}"'), 'extra price legend');
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const nav = core.slice(core.indexOf('setNavigatorOverlay(context'), core.indexOf('getPriceStyle()'));
  assert.ok(!nav.includes('id !== PRIMARY'));
  const navCtrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
  assert.ok(navCtrl.includes('schedulerFor'));
});
