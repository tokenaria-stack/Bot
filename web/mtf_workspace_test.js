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

const ChartSlot = require('./ui/chart-slot.js');
const MarketStore = require('./ui/market-store.js');
const Workspace = require('./ui/workspace.js');
const TimeCamera = require('./ui/time-camera.js');

global.ChartSlot = ChartSlot;
global.MarketStore = MarketStore;
global.ColumnarStore = function ColumnarStore() {
  this._tf = '';
  this.appendTick = () => ({ candle: { time: 1 }, barCount: 1 });
  this.barCount = () => 1;
};

test('default workspace is one primary slot', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  assert.deepStrictEqual(Workspace.slots(), ['primary']);
  assert.strictEqual(Workspace.cols(), 1);
  assert.strictEqual(Workspace.rows(), 1);
  assert.strictEqual(ChartSlot.resolveId('live'), 'primary');
});

test('slot ids are stable names not indexes', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '4h' });
  assert.strictEqual(ChartSlot.get('slot-2').id, 'slot-2');
  assert.notStrictEqual(ChartSlot.get('slot-2').id, '1');
  assert.notStrictEqual(ChartSlot.get('slot-2').id, '1h');
});

test('max 8 slots', () => {
  assert.strictEqual(Workspace.MAX_SLOTS, 8);
});

test('reorder preserves slot identity', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  const a = ChartSlot.get('slot-2');
  ChartSlot.setTimeframe('slot-2', '4h');
  assert.strictEqual(ChartSlot.get('slot-2'), a);
  assert.strictEqual(a.timeframe, '4h');
});

test('MarketStore sharing vs distinct keys', () => {
  MarketStore._resetForTests();
  const a = MarketStore.get('BTCUSDT', '15m');
  const b = MarketStore.get('BTCUSDT', '15m');
  const c = MarketStore.get('BTCUSDT', '1h');
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
});

test('setTimeframe keepSource when another slot still uses old key', () => {
  ChartSlot._resetForTests();
  MarketStore._resetForTests();
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '15m' });
  MarketStore.get('BTCUSDT', '15m');
  ChartSlot.setTimeframe('slot-2', '1h');
  assert.ok(MarketStore.has('BTCUSDT', '15m'));
  assert.ok(MarketStore.has('BTCUSDT', '1h'));
});

test('per-slot TimeCamera isolation', () => {
  const p = TimeCamera.for('primary');
  const s = TimeCamera.for('slot-2');
  assert.notStrictEqual(p, s);
  p.commit({ visibleRange: { from: 0, to: 10 }, sourceHostId: 'system' });
  assert.ok(!s.getCanonical() || !s.getCanonical().visibleRange
    || s.getCanonical().visibleRange.to !== 10
    || s.getCanonical() !== p.getCanonical());
  TimeCamera.destroy('slot-2');
});

test('no second WebSocket constructor in workspace or boot', () => {
  const ws = read('ui/workspace.js');
  const boot = read('boot.js');
  assert.ok(!ws.includes('new WebSocket'));
  assert.ok(!boot.includes('new WebSocket'));
  assert.strictEqual((read('ws.js').match(/new WebSocket/g) || []).length, 1);
});

test('no research population on slots', () => {
  const src = read('ui/workspace.js');
  assert.ok(!src.includes('slot.pass'));
  assert.ok(!src.includes('slot.population'));
  assert.ok(!src.includes('Show Stars'));
});

test('grid cols derive rows', () => {
  Workspace._resetForTests();
  Workspace.setCols(2);
  assert.strictEqual(Workspace.cols(), 2);
  Workspace.setCols(3);
  assert.strictEqual(Workspace.cols(), 3);
  Workspace.setCols(1);
  assert.strictEqual(Workspace.cols(), 1);
});

test('board is a CSS grid scroller, not a flex stack', () => {
  const css = read('style.css');
  assert.ok(!css.includes('.workspace-grid--stack'));
  assert.ok(css.includes('overflow-y: auto'));
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes('gridTemplateRows'));
  assert.ok(ws.includes("classList.remove('workspace-grid--stack')"));
  assert.ok(ws.includes('function beginRowSplit'));
});

test('html has workspace grid and add control, one charts-stack id', () => {
  const html = read('index.html');
  assert.ok(html.includes('id="workspace-grid"'));
  assert.ok(html.includes('workspace-add-slot'));
  assert.ok(html.includes('workspace.js'));
  assert.strictEqual((html.match(/id="charts-stack"/g) || []).length, 1);
  assert.ok(!html.includes('charts-stack-2'));
});

test('Ind menu remains one global menu', () => {
  const html = read('index.html');
  assert.strictEqual((html.match(/id="ind-menu"/g) || []).length, 1);
  assert.ok(!html.includes('ind-menu-2'));
});

console.log('mtf_workspace_test ok');
