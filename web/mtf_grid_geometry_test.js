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

test('visible-row targets: 1→3, 2→2, 3→preferred', () => {
  assert.strictEqual(Workspace.visibleRowTarget(1), 3);
  assert.strictEqual(Workspace.visibleRowTarget(2), 2);
  assert.strictEqual(Workspace.visibleRowTarget(3), 0);
});

test('7 charts / 3 columns is 3 equal rows (3+3+1)', () => {
  const g = Workspace.computeGeometry({
    slotCount: 7,
    columns: 3,
    boardWidth: 1200,
    boardHeight: 900,
  });
  assert.strictEqual(g.rows, 3);
  assert.strictEqual(g.columns, 3);
  assert.strictEqual(g.cellHeight, Workspace.PREFERRED_CELL_HEIGHT);
  assert.ok(g.cellWidth > 0);
  assert.strictEqual(g.boardHeight, 3 * g.cellHeight + 2 * g.gap);
});

test('1 column: one chart fills the viewport; four charts use 1/3 viewport row height', () => {
  const one = Workspace.computeGeometry({
    slotCount: 1, columns: 1, boardWidth: 800, boardHeight: 1200,
  });
  assert.strictEqual(one.rows, 1);
  assert.strictEqual(one.cellHeight, 1200);

  const four = Workspace.computeGeometry({
    slotCount: 4, columns: 1, boardWidth: 800, boardHeight: 1200,
  });
  assert.strictEqual(four.rows, 4);
  assert.strictEqual(four.cellHeight, Math.floor((1200 - 2 * Workspace.GRID_GAP_PX) / 3));
  assert.ok(four.boardHeight > 1200);
});

test('2 columns: four charts → two viewport-tall rows; five → third row scrolls', () => {
  const four = Workspace.computeGeometry({
    slotCount: 4, columns: 2, boardWidth: 1000, boardHeight: 800,
  });
  assert.strictEqual(four.rows, 2);
  assert.strictEqual(four.cellHeight, Math.floor((800 - Workspace.GRID_GAP_PX) / 2));

  const five = Workspace.computeGeometry({
    slotCount: 5, columns: 2, boardWidth: 1000, boardHeight: 800,
  });
  assert.strictEqual(five.rows, 3);
  assert.strictEqual(five.cellHeight, four.cellHeight);
  assert.ok(five.boardHeight > 800);
});

test('never shrink below MIN_CELL_HEIGHT', () => {
  const g = Workspace.computeGeometry({
    slotCount: 6, columns: 1, boardWidth: 400, boardHeight: 300,
  });
  assert.strictEqual(g.cellHeight, Workspace.MIN_CELL_HEIGHT);
});

test('idempotent: same inputs → same geometry', () => {
  const args = { slotCount: 5, columns: 2, boardWidth: 1100, boardHeight: 720 };
  const a = Workspace.computeGeometry(args);
  let last = a;
  for (let i = 0; i < 20; i++) {
    last = Workspace.computeGeometry(args);
    assert.deepStrictEqual(last, a);
  }
});

test('no flex-stack engine, no splitters, no fitContent', () => {
  const ws = read('ui/workspace.js');
  const css = read('style.css');
  assert.ok(!css.includes('.workspace-grid--stack'));
  assert.ok(ws.includes("classList.remove('workspace-grid--stack')"));
  assert.ok(!ws.includes('fitContent'));
  assert.ok(ws.includes('gridTemplateRows'));
  assert.ok(css.includes('overflow-y: auto'));
});

test('slot clips; LWC host fills cell', () => {
  const css = read('style.css');
  assert.ok(css.includes('.chart-slot .lwc-host'));
  assert.ok(css.includes('overflow: hidden'));
});

console.log('mtf_grid_geometry_test ok');
