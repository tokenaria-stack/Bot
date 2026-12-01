/**
 * Chapter 1 — DrawingController + Trendline owner tests (Node).
 * Run: node web/drawing_controller_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DrawingController = require('./ui/drawing-controller.js');
const InteractionController = require('./ui/interaction-controller.js');
const RulerController = require('./ui/ruler-controller.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

test('no LWC / DOM / x,y storage in DrawingController', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/drawing-controller.js'), 'utf8');
  assert.ok(!/LightweightCharts|document\.|getElementById|priceToCoordinate|timeToCoordinate/.test(src));
  assert.ok(src.includes('never stores x/y') || src.includes('Never stores x/y'));
});

test('DrawingController is not TrendlinePrimitive / navigator plugin', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/drawing-controller.js'), 'utf8');
  assert.ok(src.includes('Not TrendlinePrimitive'));
  assert.ok(!src.includes('attachPrimitive'));
  assert.ok(!src.includes('class Trendline'));
});

test('create trendline with time+price anchors; list/get/remove', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [
      { time: 1_700_000_000, price: 100 },
      { time: 1_700_000_600, price: 110 },
    ],
  });
  assert.ok(id);
  const list = DrawingController.list('primary');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].type, 'trendline');
  assert.strictEqual(list[0].anchors[0].time, 1_700_000_000);
  assert.strictEqual(list[0].anchors[1].price, 110);
  assert.strictEqual(DrawingController.getSelection('primary'), id);
  assert.strictEqual(DrawingController.remove('primary', id), true);
  assert.strictEqual(DrawingController.list('primary').length, 0);
});

test('reject create without time (logical-only is not finished SSOT)', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [
      { logical: 1, price: 100 },
      { logical: 9, price: 120 },
    ],
  });
  assert.strictEqual(id, null);
  assert.strictEqual(DrawingController.list('primary').length, 0);
});

test('two-click create: armed → placing → finished drawing; disarms', () => {
  DrawingController._resetForTests();
  const models = [];
  DrawingController.bind({ render: (_s, m) => models.push(m) });
  assert.strictEqual(DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE), true);
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'armed');

  assert.strictEqual(
    DrawingController.onPointerDown('primary', 'price', { time: 100, price: 10, logical: 1 }),
    true,
  );
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'placing');
  assert.ok(DrawingController.getRenderModel('primary').draft);

  assert.strictEqual(
    DrawingController.onPointerMove('primary', 'price', { time: 150, price: 12, logical: 5 }),
    true,
  );
  assert.strictEqual(DrawingController.getRenderModel('primary').draft.b.price, 12);

  assert.strictEqual(
    DrawingController.onPointerDown('primary', 'price', { time: 200, price: 20, logical: 9 }),
    true,
  );
  assert.strictEqual(DrawingController.list('primary').length, 1);
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'idle');
  assert.strictEqual(DrawingController.isArmed('primary'), false);
  const d = DrawingController.list('primary')[0];
  assert.strictEqual(d.anchors[0].time, 100);
  assert.strictEqual(d.anchors[1].time, 200);
  assert.ok(!Object.prototype.hasOwnProperty.call(d.anchors[0], 'x'));
});

test('placing without time on B does not commit', () => {
  DrawingController._resetForTests();
  DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE);
  DrawingController.onPointerDown('primary', 'price', { time: 100, price: 10 });
  DrawingController.onPointerDown('primary', 'price', { time: null, price: 20, logical: 9 });
  assert.strictEqual(DrawingController.list('primary').length, 0);
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'placing');
});

test('select + drag endpoint A updates time/price', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: 'trendline',
    anchors: [
      { time: 100, price: 10 },
      { time: 200, price: 20 },
    ],
  });
  assert.strictEqual(
    DrawingController.beginDrag('primary', id, DrawingController.DRAG.A, { time: 100, price: 10 }),
    true,
  );
  assert.strictEqual(
    DrawingController.applyDrag('primary', { time: 120, price: 15 }),
    true,
  );
  DrawingController.endDrag('primary');
  const d = DrawingController.get('primary', id);
  assert.strictEqual(d.anchors[0].time, 120);
  assert.strictEqual(d.anchors[0].price, 15);
  assert.strictEqual(d.anchors[1].time, 200);
});

test('body drag shifts both anchors by delta time/price', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: 'trendline',
    anchors: [
      { time: 100, price: 10 },
      { time: 200, price: 20 },
    ],
  });
  DrawingController.beginDrag('primary', id, DrawingController.DRAG.BODY, { time: 150, price: 15 });
  DrawingController.applyDrag('primary', { time: 160, price: 17 });
  DrawingController.endDrag('primary');
  const d = DrawingController.get('primary', id);
  assert.strictEqual(d.anchors[0].time, 110);
  assert.strictEqual(d.anchors[0].price, 12);
  assert.strictEqual(d.anchors[1].time, 210);
  assert.strictEqual(d.anchors[1].price, 22);
});

test('deleteSelected + clear + slot isolation', () => {
  DrawingController._resetForTests();
  const a = DrawingController.create('primary', {
    type: 'trendline',
    anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
  });
  DrawingController.create('slot-2', {
    type: 'trendline',
    anchors: [{ time: 10, price: 10 }, { time: 20, price: 20 }],
  });
  assert.strictEqual(DrawingController.list('primary').length, 1);
  assert.strictEqual(DrawingController.list('slot-2').length, 1);
  DrawingController.select('primary', a);
  assert.strictEqual(DrawingController.deleteSelected('primary'), true);
  assert.strictEqual(DrawingController.list('primary').length, 0);
  assert.strictEqual(DrawingController.list('slot-2').length, 1);
  DrawingController.destroy('slot-2');
  assert.strictEqual(DrawingController.list('slot-2').length, 0);
});

test('cancel mid-placing returns to armed; Esc clears selection', () => {
  DrawingController._resetForTests();
  DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE);
  DrawingController.onPointerDown('primary', 'price', { time: 1, price: 1 });
  assert.strictEqual(DrawingController.cancel('primary'), true);
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'armed');
  assert.strictEqual(DrawingController.getRenderModel('primary').draft, null);

  const id = DrawingController.create('primary', {
    type: 'trendline',
    anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
  });
  assert.strictEqual(DrawingController.getSelection('primary'), id);
  assert.strictEqual(DrawingController.cancel('primary'), true);
  assert.strictEqual(DrawingController.getSelection('primary'), null);
});

test('hit classify: handles beat body', () => {
  assert.strictEqual(DrawingController.classifyHit(3, 20, 2), 'a');
  assert.strictEqual(DrawingController.classifyHit(20, 4, 2), 'b');
  assert.strictEqual(DrawingController.classifyHit(20, 20, 3), 'body');
  assert.strictEqual(DrawingController.classifyHit(20, 20, 20), null);
});

test('pointToSegmentDistance endpoint and mid', () => {
  assert.ok(Math.abs(DrawingController.pointToSegmentDistance(0, 0, 0, 0, 10, 0) - 0) < 1e-9);
  assert.ok(Math.abs(DrawingController.pointToSegmentDistance(5, 3, 0, 0, 10, 0) - 3) < 1e-9);
});

test('InteractionController routes drawing before ruler when armed', () => {
  DrawingController._resetForTests();
  RulerController._resetForTests();
  InteractionController._resetForTests();
  RulerController.bind({ render: () => {} });
  DrawingController.bind({ render: () => {} });
  RulerController.arm();
  DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE);
  // Drawing armed wins
  assert.strictEqual(
    InteractionController.onPointerDown('price', { time: 1, price: 1, logical: 0 }),
    true,
  );
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'placing');
  assert.strictEqual(RulerController.getState(), 'armed');
});

test('chart-core wires DrawingController bind + destroySlot cleanup', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('bindDrawingController'));
  assert.ok(core.includes('toggleTrendline'));
  assert.ok(core.includes('refreshDrawingOverlay'));
  assert.ok(core.includes('DrawingController.destroy'));
  assert.ok(core.includes('timeToCoordinate'));
  assert.ok(core.includes('projectAnchorToPx'));
});

test('index loads drawing-controller and trendline button', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('drawing-controller.js'));
  assert.ok(html.includes('id="trendline-btn"'));
  assert.ok(html.includes('id="drawing-layer"') || html.includes('drawing-layer'));
});

test('fib create stores per-instance style; updateStyle does not move anchors', () => {
  DrawingController._resetForTests();
  const id = DrawingController.create('primary', {
    type: DrawingController.TYPE.FIB_RETRACEMENT,
    anchors: [{ time: 10, price: 100 }, { time: 20, price: 200 }],
  });
  const d0 = DrawingController.get('primary', id);
  assert.strictEqual(d0.type, 'fib_retracement');
  assert.ok(Array.isArray(d0.style.levels) && d0.style.levels.length >= 7);
  assert.strictEqual(d0.style.reverse, false);
  assert.strictEqual(DrawingController.fibPrice(100, 200, 0.5, false), 150);
  assert.strictEqual(DrawingController.fibPrice(100, 200, 0, true), 200);
  assert.strictEqual(DrawingController.fibPrice(100, 200, 1, true), 100);
  assert.strictEqual(DrawingController.updateStyle('primary', id, { reverse: true, extendRight: true }), true);
  const d1 = DrawingController.get('primary', id);
  assert.strictEqual(d1.style.reverse, true);
  assert.strictEqual(d1.style.extendRight, true);
  assert.strictEqual(d1.anchors[0].price, 100);
  assert.strictEqual(d1.anchors[1].time, 20);
  DrawingController.resetStyle('primary', id);
  assert.strictEqual(DrawingController.get('primary', id).style.reverse, false);
});

test('fib two-click create uses armed type; trendline still default', () => {
  DrawingController._resetForTests();
  DrawingController.arm('primary', DrawingController.TYPE.FIB_RETRACEMENT);
  DrawingController.onPointerDown('primary', 'price', { time: 1, price: 10 });
  DrawingController.onPointerDown('primary', 'price', { time: 2, price: 20 });
  assert.strictEqual(DrawingController.list('primary')[0].type, 'fib_retracement');
  assert.strictEqual(DrawingController.isArmed('primary'), false);
});

console.log('drawing_controller_test: ALL PASS');
