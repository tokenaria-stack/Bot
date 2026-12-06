/**
 * Native pane ownership vs LWC panes() through a minimize/restore-sized resize.
 * Run: node web/native_pane_sync_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Sync = require('./native-pane-sync.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function makePane(id) {
  let stretch = 1;
  return {
    id,
    setStretchFactor(v) { stretch = v; },
    getStretchFactor() { return stretch; },
  };
}

function makeChart(initial) {
  let panes = initial.slice();
  return {
    panes() { return panes.slice(); },
    addPane() {
      const p = makePane('orphan-' + panes.length);
      panes.push(p);
      return p;
    },
    removePane(idx) {
      if (idx < 0 || idx >= panes.length) throw new Error('bad pane');
      panes.splice(idx, 1);
    },
    resize(w, h) {
      this.lastSize = { w, h };
      if (h > 0 && h < Sync.MIN_BOX_PX && panes.length === 3) {
        panes.push(makePane('collapse-orphan'));
      }
    },
  };
}

test('owners: price from createChart; wozduh/rsx from addPane', () => {
  assert.deepStrictEqual(Sync.NATIVE_PANE_IDS, ['price', 'wozduh', 'rsx']);
  const panes = {
    price: makePane('price'),
    wozduh: makePane('wozduh'),
    rsx: makePane('rsx'),
  };
  assert.deepStrictEqual(Sync.ownedPaneIds(panes), ['price', 'wozduh', 'rsx']);
  panes.wozduh = null;
  assert.deepStrictEqual(Sync.ownedPaneIds(panes), ['price', 'rsx']);
});

test('usableChartBox rejects minimize-sized geometry', () => {
  assert.strictEqual(Sync.usableChartBox(0, 800), false);
  assert.strictEqual(Sync.usableChartBox(1200, 0), false);
  assert.strictEqual(Sync.usableChartBox(8, 8), false);
  assert.strictEqual(Sync.usableChartBox(1200, 800), true);
});

test('orphan LWC pane is removed; count matches active indicators', () => {
  const price = makePane('price');
  const woz = makePane('woz');
  const rsx = makePane('rsx');
  const orphan = makePane('orphan');
  const chart = makeChart([price, woz, rsx, orphan]);
  const panes = { price, wozduh: woz, rsx };
  const result = Sync.reconcileLivePanes(chart, panes);
  assert.strictEqual(result.expected, 3);
  assert.strictEqual(result.live, 3);
  assert.strictEqual(result.removed, 1);
  assert.strictEqual(chart.panes().length, 3);
  assert.strictEqual(chart.panes().indexOf(orphan), -1);
});

test('hidden RSX: expected 2; extra live pane is removed', () => {
  const price = makePane('price');
  const woz = makePane('woz');
  const ghost = makePane('ghost');
  const chart = makeChart([price, woz, ghost]);
  const panes = { price, wozduh: woz, rsx: null };
  const result = Sync.reconcileLivePanes(chart, panes);
  assert.strictEqual(result.expected, 2);
  assert.strictEqual(result.live, 2);
  assert.strictEqual(result.removed, 1);
});

test('reconcile never addPane', () => {
  const src = fs.readFileSync(path.join(__dirname, 'native-pane-sync.js'), 'utf8');
  assert.ok(!src.includes('addPane('));
  const price = makePane('price');
  const chart = makeChart([price]);
  const panes = { price, wozduh: null, rsx: null };
  Sync.reconcileLivePanes(chart, panes);
  assert.strictEqual(chart.panes().length, 1);
});

test('resize sequence 800→8→800 does not keep a collapse orphan', () => {
  const price = makePane('price');
  const woz = makePane('woz');
  const rsx = makePane('rsx');
  const chart = makeChart([price, woz, rsx]);
  const panes = { price, wozduh: woz, rsx };
  chart.resize(1200, 800);
  assert.strictEqual(chart.panes().length, 3);
  chart.resize(8, 8);
  assert.strictEqual(chart.panes().length, 4);
  if (!Sync.usableChartBox(8, 8)) {
    Sync.reconcileLivePanes(chart, panes);
  }
  chart.resize(1200, 800);
  const after = Sync.reconcileLivePanes(chart, panes);
  assert.strictEqual(after.live, 3);
  assert.strictEqual(after.expected, 3);
  assert.strictEqual(chart.panes().length, 3);
  Sync.restoreDefaultStretches(panes, Sync.DEFAULT_STRETCH);
  assert.strictEqual(price.getStretchFactor(), 3);
  assert.strictEqual(woz.getStretchFactor(), 1.2);
  assert.strictEqual(rsx.getStretchFactor(), 1);
});

test('chart-core skips degenerate resize', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('usableChartBox'));
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('native-pane-sync.js'));
});

console.log('native_pane_sync_test: ALL PASS');
