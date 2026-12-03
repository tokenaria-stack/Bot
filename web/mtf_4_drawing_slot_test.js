'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const DrawingController = require('./ui/drawing-controller.js');
const InteractionController = require('./ui/interaction-controller.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

function extractNamedFunction(src, name) {
  const needle = 'function ' + name + '(';
  const start = src.indexOf(needle);
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

const core = read('chart-core.js');
const ic = read('ui/interaction-controller.js');
const html = read('index.html');
const bind = extractNamedFunction(core, 'bindDrawingPointerRouting');
const extraBuild = core.slice(core.indexOf('if (!extra) {'), core.indexOf('return state;'));

test('extra slots bind the same pointer routing as primary, not #price-wrap', () => {
  assert.ok(extraBuild.includes('bindDrawingPointerRouting(state, state._disposers)'));
  assert.ok(bind.includes('priceWrapForState(state)'));
  assert.ok(!bind.includes("getElementById('price-wrap')"));
  assert.ok(bind.includes('setPointerCapture'));
  assert.ok(bind.includes('pointercancel'));
  assert.ok(bind.includes('ensureSlotArmed(slotId)'));
  assert.ok(bind.includes('shouldCommitPlacing'));
  assert.ok(bind.includes('hitProbe'));
  assert.ok(bind.includes('_drawingFocusSlot'));
  assert.ok(!bind.includes("slotId === PRIMARY) document"));
});

test('coordinate conversion and hit-test take slotId', () => {
  const pt = extractNamedFunction(core, 'logicalPointFromClient');
  assert.ok(pt.includes('slotId'));
  assert.ok(pt.includes('slotStateOrPrimary'));
  assert.ok(pt.includes('priceHostForState'));
  const hit = extractNamedFunction(core, 'hitTestDrawingAtClient');
  assert.ok(hit.includes('slotId'));
  assert.ok(hit.includes('getRenderModel(sid)'));
  assert.ok(!hit.includes("getElementById('price-chart')"));
});

test('InteractionController routes to the given slot, default primary', () => {
  assert.ok(ic.includes('function resolveSlot'));
  DrawingController._resetForTests();
  InteractionController._resetForTests();
  DrawingController.bind({ render: () => {} });
  DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE);
  assert.strictEqual(
    InteractionController.onPointerDown('price', { time: 1, price: 10, logical: 0 }),
    true,
  );
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'placing');
  DrawingController.arm('slot-2', DrawingController.TYPE.TRENDLINE);
  assert.strictEqual(
    InteractionController.onPointerDown('price', { time: 5, price: 20, logical: 2 }, null, 'slot-2'),
    true,
  );
  assert.strictEqual(DrawingController.getToolState('slot-2').tool, 'placing');
  assert.strictEqual(DrawingController.list('slot-2').length, 0);
  assert.strictEqual(
    InteractionController.onPointerDown('price', { time: 9, price: 30, logical: 4 }, null, 'slot-2'),
    true,
  );
  assert.strictEqual(DrawingController.list('slot-2').length, 1);
  assert.strictEqual(DrawingController.list('primary').length, 0);
});

test('one-drag finish is pointerup synthesizing the second down, not drawing-controller.js', () => {
  assert.ok(bind.includes("st.tool === 'placing'"));
  assert.ok(bind.includes('InteractionController.onPointerDown'));
  assert.ok(core.includes("st.armedType === 'fixed_range_volume_profile'"));
  const dc = read('ui/drawing-controller.js');
  assert.ok(dc.includes("b.tool === TOOL.ARMED || b.tool === TOOL.PLACING"));
});

test('FRVP commit uses time, not price; trend still two-anchor', () => {
  DrawingController._resetForTests();
  InteractionController._resetForTests();
  DrawingController.bind({ render: () => {} });
  DrawingController.arm('primary', DrawingController.TYPE.FIXED_RANGE_VOLUME_PROFILE);
  assert.ok(InteractionController.onPointerDown('price', { time: 100, price: 0, logical: 1 }, null, 'primary'));
  InteractionController.onPointerMove('price', { time: 100, price: 50, logical: 1 }, 'primary');
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'placing');
  assert.strictEqual(DrawingController.list('primary').length, 0);
  InteractionController.onPointerMove('price', { time: 200, price: 0, logical: 4 }, 'primary');
  assert.ok(InteractionController.onPointerDown('price', { time: 200, price: 0, logical: 4 }, null, 'primary'));
  assert.strictEqual(DrawingController.list('primary').length, 1);
  assert.strictEqual(DrawingController.getToolState('primary').tool, 'idle');
  DrawingController.arm('slot-2', DrawingController.TYPE.TRENDLINE);
  InteractionController.onPointerDown('price', { time: 1, price: 10, logical: 0 }, null, 'slot-2');
  InteractionController.onPointerDown('price', { time: 2, price: 10, logical: 1 }, null, 'slot-2');
  assert.strictEqual(DrawingController.list('slot-2').length, 1);
});

test('deleteSelected and onDelete stay on the owning slot', () => {
  DrawingController._resetForTests();
  InteractionController._resetForTests();
  DrawingController.bind({ render: () => {} });
  DrawingController.arm('primary', DrawingController.TYPE.TRENDLINE);
  InteractionController.onPointerDown('price', { time: 1, price: 10, logical: 0 }, null, 'primary');
  InteractionController.onPointerDown('price', { time: 2, price: 20, logical: 1 }, null, 'primary');
  DrawingController.arm('slot-2', DrawingController.TYPE.FIB_RETRACEMENT);
  InteractionController.onPointerDown('price', { time: 5, price: 30, logical: 2 }, null, 'slot-2');
  InteractionController.onPointerDown('price', { time: 6, price: 40, logical: 3 }, null, 'slot-2');
  const extraId = DrawingController.list('slot-2')[0].id;
  DrawingController.select('slot-2', extraId);
  assert.ok(InteractionController.onDelete('slot-2'));
  assert.strictEqual(DrawingController.list('slot-2').length, 0);
  assert.strictEqual(DrawingController.list('primary').length, 1);
  assert.strictEqual(DrawingController.getSelection('slot-2'), null);
});

test('caches bumped; drawing-controller cache unchanged', () => {
  assert.ok(html.includes('chart-core.js?v=5.15.1-mtf-4b'));
  assert.ok(html.includes('interaction-controller.js?v=1.5.0-mtf-4'));
  assert.ok(core.includes('disarmToolbarIfSlotIdle'));
  assert.ok(core.includes('onDrawingKey'));
});

console.log('mtf_4_drawing_slot_test ok');
