'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const ChartSlot = require('./ui/chart-slot.js');
const MarketStore = require('./ui/market-store.js');
const TimeCamera = require('./ui/time-camera.js');

global.ChartSlot = ChartSlot;
global.MarketStore = MarketStore;
global.ColumnarStore = function ColumnarStore() { this.id = Math.random(); };

test('exactly one slot: primary', () => {
  ChartSlot._resetForTests();
  assert.deepStrictEqual(ChartSlot.ids(), ['primary']);
  assert.strictEqual(ChartSlot.PRIMARY, 'primary');
  assert.strictEqual(ChartSlot.resolveId('live'), 'primary');
  assert.strictEqual(ChartSlot.resolveId('primary'), 'primary');
  assert.strictEqual(ChartSlot.get('live'), ChartSlot.get('primary'));
});

test('primary MarketKey is BTCUSDT / 15m by default', () => {
  ChartSlot._resetForTests();
  const mk = ChartSlot.marketKey('primary');
  assert.deepStrictEqual(mk, { symbol: 'BTCUSDT', timeframe: '15m' });
});

test('window.currentTf mirrors primary timeframe, not a second authority', () => {
  ChartSlot._resetForTests();
  const win = {};
  ChartSlot.bindWindowTf(win);
  assert.strictEqual(win.currentTf, '15m');
  win.currentTf = '1h';
  assert.strictEqual(ChartSlot.timeframe('primary'), '1h');
  ChartSlot.setTimeframe('primary', '15m');
  assert.strictEqual(win.currentTf, '15m');
});

test('MarketStore rekey keeps the same store object', () => {
  MarketStore._resetForTests();
  const a = MarketStore.get('BTCUSDT', '15m');
  const b = MarketStore.rekey('BTCUSDT', '15m', 'BTCUSDT', '1h');
  assert.strictEqual(a, b);
  assert.strictEqual(MarketStore.keys().length, 1);
  assert.ok(MarketStore.has('BTCUSDT', '1h'));
  assert.ok(!MarketStore.has('BTCUSDT', '15m'));
});

test('this chapter does not preload four TF stores', () => {
  MarketStore._resetForTests();
  MarketStore.register('BTCUSDT', '15m', new global.ColumnarStore());
  assert.deepStrictEqual(MarketStore.keys(), ['BTCUSDT/15m']);
});

test('TimeCamera.for(live) is the same primary camera; slot-2 is a different instance', () => {
  assert.ok(TimeCamera.sameCamera('live', 'primary'));
  assert.strictEqual(TimeCamera.for('live'), TimeCamera);
  assert.strictEqual(TimeCamera.for('primary'), TimeCamera);
  const extra = TimeCamera.for('slot-2');
  assert.ok(extra);
  assert.notStrictEqual(extra, TimeCamera);
  TimeCamera.destroy('slot-2');
  assert.strictEqual(TimeCamera.slotCount(), 1);
});

test('ChartAdapter registry: live aliases primary, one state', () => {
  const src = read('chart-core.js');
  assert.ok(src.includes('const _slots = Object.create(null)'));
  assert.ok(src.includes('function slotState(context)'));
  assert.ok(src.includes('function resolveSlotId(context)'));
  assert.ok(!src.includes('let _live = null'));
  assert.ok(!/if \(context !== 'live' \|\| !_live\)/.test(src));
  assert.ok(src.includes('sameSlot'));
  assert.ok(src.includes('_slots[PRIMARY] = buildLiveState'));
});

test('ChartAdapter methods use SlotID not a live wall', () => {
  const src = read('chart-core.js');
  const methods = src.slice(src.indexOf('const ChartAdapter'));
  assert.ok(methods.includes('slotState(context)'));
  assert.ok(methods.includes('isInitialized(context)'));
  assert.ok(!/isInitialized\(context\) \{\s*return context === 'live'/.test(methods));
});

test('compositor owns slotId and primary store', () => {
  const src = read('chart-compositor.js');
  assert.ok(src.includes('this._slotId'));
  assert.ok(src.includes('chartContext()'));
  assert.ok(src.includes('this.chartContext()'));
  const boot = read('boot.js');
  assert.ok(boot.includes("slotId:"));
  assert.ok(boot.includes('MarketStore.register'));
  assert.ok(boot.includes('ChartSlot.init'));
});

test('one charts-stack, no MTF grid, no second WS', () => {
  const html = read('index.html');
  assert.strictEqual((html.match(/id="charts-stack"/g) || []).length, 1);
  assert.ok(!html.includes('charts-stack-2'));
  assert.ok(!html.includes('id="mtf'));
  assert.ok(html.includes('chart-slot.js'));
  assert.ok(html.includes('market-store.js'));
  const ws = read('ws.js');
  assert.strictEqual((ws.match(/new WebSocket/g) || []).length, 1);
  const boot = read('boot.js');
  assert.ok(!boot.includes('new WebSocket'));
});

test('research overlay still binds live|primary through ChartAdapter.getChart', () => {
  const overlay = read('ui/star-research-overlay.js');
  const lens = read('ui/star-lens-panel.js');
  assert.ok(lens.includes("getChart('live'") || lens.includes("getChart('primary'"));
  assert.ok(overlay.includes('state.last') || overlay.includes('last.pass') || overlay.includes('StarResearch'));
  assert.ok(!overlay.includes('primary.pass'));
  assert.ok(!overlay.includes('slot.population'));
});

test('histogram / overlay-performance files untouched by slot keying', () => {
  const hist = read('ui/star-lens-panel.js');
  assert.ok(hist.includes('histogram') || hist.includes('Histogram'));
  assert.ok(!hist.includes('slot.pass'));
  const overlay = read('ui/star-research-overlay.js');
  assert.ok(!overlay.includes('slot.population'));
});

test('no second ChartAdapter implementation', () => {
  const html = read('index.html');
  assert.strictEqual((html.match(/chart-core\.js/g) || []).length, 1);
});

test('ChartAdapter live and primary resolve to the same mock state', () => {
  const window = { ChartSlot };
  const sandbox = { window, ChartSlot, console };
  vm.runInNewContext(read('chart-core.js'), sandbox);
  const Adapter = sandbox.window.ChartAdapter;
  assert.strictEqual(Adapter.PRIMARY, 'primary');
  assert.strictEqual(Adapter.resolveSlotId('live'), 'primary');
  assert.strictEqual(Adapter.slotCount(), 0);
  assert.strictEqual(Adapter.sameSlot('live', 'primary'), false);
});

console.log('chart_slot_key_test ok');
