'use strict';

/**
 * Chapter 3C-R3 — FRVP time-range drawing / TV dialog / API wiring (Node).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DrawingController = require('./ui/drawing-controller.js');
const API = require('./api.js');

function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}`);
    throw err;
  }
}

test('API exposes fetchVAP', () => {
  assert.strictEqual(typeof API.fetchVAP, 'function');
  const src = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');
  assert.ok(src.includes('/api/vap'));
});

test('chart-core paints Go bins inside profile High/Low box', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('function appendFrvp'));
  assert.ok(core.includes('vap.high'));
  assert.ok(core.includes('vap.low'));
  assert.ok(core.includes('vap.binLow'));
  assert.ok(core.includes('vap.pocPrice'));
  assert.ok(core.includes('timeToX'));
  assert.ok(core.includes('Loading profile'));
  assert.ok(core.includes('Profile error'));
  assert.ok(!core.includes('ComputeVAP'));
});

test('settings are four-tab TV dialog; unsupported volume modes disabled', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('data-tab="coordinates"'));
  assert.ok(core.includes('data-tab="visibility"'));
  assert.ok(core.includes('Rows Layout'));
  assert.ok(core.includes('Value Area Volume'));
  assert.ok(core.includes('Width (% of the box)'));
  assert.ok(core.includes('Up/Down'));
  assert.ok(core.includes('Ticks Per Row requires VAP v2'));
  assert.ok(core.includes('frvp-cancel'));
  assert.ok(core.includes('frvp-ok'));
});

test('rowSize drives Go rows; click prices do not stay on FRVP anchors', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: DrawingController.TYPE.FIXED_RANGE_VOLUME_PROFILE,
    anchors: [{ time: 1, price: 10 }, { time: 2, price: 20 }],
  });
  assert.strictEqual(DrawingController.get('primary', id).anchors[0].price, 0);
  assert.strictEqual(DrawingController.updateStyle('primary', id, { rowSize: 48 }), true);
  assert.strictEqual(DrawingController.get('primary', id).style.rowSize, 48);
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('rows: d.style.rowSize'));
});

test('shared visibility pane is used by trend/fib/frvp', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('function visPaneHtml'));
  assert.ok(core.includes('drawingVisibleNow'));
  assert.ok(core.includes('marketTimeToX'));
  assert.ok(core.includes('openTrendSettings'));
  assert.ok(core.includes('Current interval only'));
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('id="trend-settings"'));
});

test('toolbar wires frvp button', () => {
  const toolbar = fs.readFileSync(path.join(__dirname, 'ui/toolbar-controller.js'), 'utf8');
  assert.ok(toolbar.includes('frvp-btn'));
  assert.ok(toolbar.includes('setFrvpActive'));
  assert.ok(toolbar.includes('toggleFrvp'));
});

console.log('frvp_drawing_test: ALL PASS');
