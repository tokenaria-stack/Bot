'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Workspace = require('./ui/workspace.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('rail wheel binds drawing-toolbar and scrolls the board', () => {
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes("getElementById('drawing-toolbar')"));
  assert.ok(ws.includes('onRailWheel'));
  assert.ok(ws.includes('grid.scrollTop'));
  assert.ok(ws.includes("addEventListener('wheel'"));
});

test('1-col splitter grows only the row above; neighbors keep height', () => {
  Workspace._resetForTests();
  const geo = { slotCount: 3, columns: 1, boardWidth: 800, boardHeight: 1200 };
  const g = Workspace.computeGeometry(geo);
  const equal = g.cellHeight;
  const next = Workspace.splitAdjacentRows(0, 250, geo);
  assert.strictEqual(next.length, 3);
  assert.strictEqual(next[0], equal + 250);
  assert.strictEqual(next[1], equal);
  assert.strictEqual(next[2], equal);
  const taller = Workspace.splitAdjacentRows(0, 400, geo);
  assert.strictEqual(taller[0], equal + 250 + 400);
  assert.strictEqual(taller[1], equal);
  const floor = Workspace.splitAdjacentRows(0, -100000, geo);
  assert.strictEqual(floor[0], Workspace.MIN_CELL_HEIGHT);
  assert.strictEqual(floor[1], equal);
});

test('2/3 columns do not use custom 1-col heights in the template', () => {
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes('geo.columns === 1'));
  assert.ok(ws.includes('syncRowSplitters'));
});

test('splitters are overlay tracks, not a flex engine', () => {
  const css = read('style.css');
  assert.ok(css.includes('.workspace-splitter'));
  assert.ok(css.includes('position: absolute'));
  assert.ok(!css.includes('.workspace-grid--stack'));
  const ws = read('ui/workspace.js');
  assert.ok(!ws.includes('display: flex') || ws.includes('display = \'grid\''));
});

console.log('mtf_g2_rail_split_test ok');
