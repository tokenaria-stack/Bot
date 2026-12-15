'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ChartSlot = require('./ui/chart-slot.js');
const Workspace = require('./ui/workspace.js');
global.ChartSlot = ChartSlot;
global.Workspace = Workspace;

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const ws = read('ui/workspace.js');
const html = read('index.html');
const boot = read('boot.js');
const css = read('style.css');

test('one exitBoard path: MTF button and last extra remove', () => {
  assert.ok(html.includes('id="workspace-mtf"'));
  assert.ok(ws.includes("getElementById('workspace-mtf')"));
  assert.ok(ws.includes('exitBoard()'));
  const removeFn = ws.slice(ws.indexOf('function remove('), ws.indexOf('function move('));
  assert.ok(removeFn.includes('exitBoard()'));
  assert.ok(!boot.includes('Workspace.wrapPrimary()'));
  const adopt = ws.slice(ws.indexOf('function adoptPrimary'), ws.indexOf('function _installRuntimeForTests'));
  assert.ok(!adopt.includes('wrapPrimary()'));
  assert.ok(ws.includes('unwrapPrimary()'));
  assert.ok(ws.includes('workspace-grid--single'));
  assert.ok(css.includes('.workspace-grid--single'));
});

test('exitBoard drops extras and resets to primary-only', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '4h' });
  Workspace._installRuntimeForTests('slot-2', {});
  Workspace._installRuntimeForTests('slot-3', {});
  Workspace.setCols(2);
  assert.strictEqual(Workspace.exitBoard(), true);
  assert.deepStrictEqual(Workspace.slots(), ['primary']);
  assert.strictEqual(Workspace.cols(), 1);
  assert.strictEqual(Workspace.oneColRowHeights(), null);
  assert.ok(!ChartSlot.get('slot-2'));
  assert.ok(!ChartSlot.get('slot-3'));
});

test('removing the last extra uses exitBoard', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  Workspace._installRuntimeForTests('slot-2', {});
  assert.strictEqual(Workspace.remove('slot-2'), true);
  assert.deepStrictEqual(Workspace.slots(), ['primary']);
  assert.ok(!ChartSlot.get('slot-2'));
});

test('1-col last row uses a visible-area side grip, not a bottom-edge bar', () => {
  assert.ok(!ws.includes('workspace-splitter--tail'));
  assert.ok(ws.includes('function growOneColRow'));
  assert.ok(ws.includes('workspace-row-grip'));
  assert.ok(ws.includes('function beginLastRowGrip'));
  assert.ok(ws.includes('setPointerCapture'));
  assert.ok(ws.includes('positionLastRowGrip'));
  assert.ok(css.includes('.workspace-row-grip'));
  const sync = ws.slice(ws.indexOf('function syncRowSplitters'), ws.indexOf('function lastSlotEl'));
  assert.ok(sync.includes('heights.length - 1'));
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  const geo = { slotCount: 3, columns: 1, boardWidth: 800, boardHeight: 1200 };
  const equal = Workspace.computeGeometry(geo).cellHeight;
  const next = Workspace.growOneColRow(2, 120, geo);
  assert.strictEqual(next[0], equal);
  assert.strictEqual(next[1], equal);
  assert.strictEqual(next[2], equal + 120);
  const floor = Workspace.growOneColRow(2, -100000, geo);
  assert.strictEqual(floor[2], Workspace.MIN_CELL_HEIGHT);
  assert.strictEqual(floor[0], equal);
});

test('primary header is ChartSlot identity, not a 15m literal', () => {
  const wrap = ws.slice(ws.indexOf('function wrapPrimary'), ws.indexOf('function unwrapPrimary'));
  assert.ok(wrap.includes('data-slot-tf-label'));
  assert.ok(!wrap.includes('BTCUSDT 15m'));
  assert.ok(!wrap.includes('>${tf}</span>'));
  assert.ok(ws.includes('function syncSlotHeaders'));
  assert.ok(read('ui/chart-slot.js').includes('Workspace.syncSlotHeaders'));
  ChartSlot._resetForTests();
  ChartSlot.setTimeframe('primary', '1h');
  assert.strictEqual(ChartSlot.timeframe('primary'), '1h');
});

test('cache bump', () => {
  assert.ok(html.includes('workspace.js?v=1.8.4-roster-p1'));
  assert.ok(html.includes('chart-slot.js?v=1.0.1-mtf-ux-1'));
  assert.ok(html.includes('boot.js?v=5.7.8-exchange-status'));
});

console.log('mtf_ux_1_3_test ok');
