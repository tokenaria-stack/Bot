'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/moon-controller.js'), 'utf8');
const prim = fs.readFileSync(path.join(__dirname, 'moon-primitive.js'), 'utf8');
const paint = core.slice(core.indexOf('setMoon(context, data)'), core.indexOf('attachResearchPrimitive'));
assert.ok(paint.includes('attachPrimitive'), 'moon attaches to the price series');
assert.ok(!paint.includes('addLineSeries') && !paint.includes('fitContent'), 'moon does not add a time-scale series');
assert.ok(!paint.includes('fitContent') && !paint.includes('setVisibleRange'), 'moon does not move the camera');
assert.ok(paint.includes('style: data.style || null'), 'setMoon forwards style to the primitive');
assert.ok(ctrl.includes('endTime:'), 'request ends at the loaded window');
assert.ok(ctrl.includes('requestToken.get(slotId) !== token'), 'stale response is dropped');
assert.ok(ctrl.includes('body.unsupported'), 'monthly clears the drawing');
assert.ok(ctrl.includes('function openSettings(slotId, anchor)'), 'settings menu is wired');
assert.ok(prim.includes('style: data.style || null'), 'primitive stores style');
assert.ok(prim.includes('rgba(waxing, 0.05)') && prim.includes('rgba(waning, 0.05)'), '95% tint');
assert.ok(prim.includes('rgba(waxing, 0.5)') && prim.includes('rgba(waning, 0.5)'), '50% circles');
assert.ok(prim.includes('const MARKER_DIAMETER = 20'), 'circle diameter is 20px');
assert.ok(prim.includes('const MARKER_GAP = 20'), 'circle edge stays 20px off the wick');
assert.ok(prim.includes('radius + MARKER_GAP'), 'offset is pixels from the wick, not a price shift');

const sandbox = { window: {}, globalThis: {} };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(prim, sandbox);
const primitive = new sandbox.MoonPrimitive();
let updates = 0;
primitive.attached({
  chart: { timeScale() { return { timeToCoordinate() { return 12; } }; } },
  series: { priceToCoordinate() { return 40; } },
  requestUpdate() { updates += 1; },
});
const payload = {
  bars: [{ time: 1, phase: 1 }, { time: 2, phase: -1 }],
  events: [
    { time: 1, event: 1, high: 2, low: 1 },
    { time: 2, event: -1, high: 3, low: 0 },
  ],
  style: {
    waxing: '#010203',
    waning: '#aabbcc',
    background: false,
    newMoon: { show: false, position: 'below' },
    fullMoon: { show: true, position: 'above' },
  },
};
primitive.setData(payload);
assert.strictEqual(primitive._data.style.waxing, '#010203');
assert.strictEqual(updates, 1);

function draw() {
  const fills = [];
  primitive.paneViews()[0].renderer().draw({
    useMediaCoordinateSpace(fn) {
      const ctx = {
        fillStyle: '',
        fillRect() { fills.push({ kind: 'rect', color: this.fillStyle }); },
        beginPath() {},
        arc() {},
        fill() { fills.push({ kind: 'circle', color: this.fillStyle }); },
      };
      fn({ context: ctx, mediaSize: { height: 100 } });
    },
  });
  return fills;
}

let fills = draw();
assert.ok(!fills.some((row) => row.kind === 'rect'), 'background checkbox hides tint');
assert.ok(!fills.some((row) => row.kind === 'circle' && row.color === 'rgba(1, 2, 3, 0.5)'), 'new moon hidden');
assert.deepStrictEqual(fills.filter((row) => row.kind === 'circle').map((row) => row.color), ['rgba(170, 187, 204, 0.5)']);

payload.style.background = true;
payload.style.newMoon.show = true;
payload.style.waxing = '#112233';
primitive.setData(payload);
fills = draw();
assert.ok(fills.some((row) => row.kind === 'rect' && row.color === 'rgba(17, 34, 51, 0.05)'));
assert.ok(fills.some((row) => row.kind === 'circle' && row.color === 'rgba(17, 34, 51, 0.5)'));
assert.ok(fills.some((row) => row.kind === 'circle' && row.color === 'rgba(170, 187, 204, 0.5)'));

console.log('OK moon chart');
