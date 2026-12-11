'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/weekend-controller.js'), 'utf8');
const prim = fs.readFileSync(path.join(__dirname, 'weekend-primitive.js'), 'utf8');
const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
const api = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '../server/weekend_api.go'), 'utf8');

const paint = core.slice(core.indexOf('setWeekend(context, data)'), core.indexOf('attachResearchPrimitive'));
assert.ok(paint.includes('attachPrimitive'), 'weekend attaches to the price series');
assert.ok(!paint.includes('addLineSeries') && !paint.includes('fitContent'), 'weekend does not add a time-scale series');
assert.ok(!paint.includes('setVisibleRange'), 'weekend does not move the camera');
assert.ok(paint.includes('style: data.style || null'), 'setWeekend forwards style');
assert.ok(ctrl.includes('endTime:'), 'request ends at the loaded window');
assert.ok(ctrl.includes('requestToken.get(slotId) !== token'), 'stale response is dropped');
assert.ok(ctrl.includes('function openSettings(slotId, anchor)'), 'settings menu is wired');
assert.ok(ctrl.includes('pref.enabled') && ctrl.includes('clearWeekend'), 'disable removes rectangles');
assert.ok(pane.includes("title: 'Weekend Range'"));
assert.ok(pane.includes('WeekendController.openSettings'));
assert.ok(api.includes("'/api/weekend'"));
assert.ok(server.includes('trimMABars') && server.includes('maWindowEnd') && server.includes('ReplayWeekend'));
assert.ok(server.includes('weekendRangesJSON(boxes)'), 'API does not reverse Ranges()');
assert.ok(prim.includes('getVisibleRange'), 'CloseTime is interpolated when it is not a bar open');
assert.ok(prim.includes('Math.floor(Number(ms) / 1000)'), 'ms become chart unix seconds');
assert.ok(prim.includes('Math.max(Math.abs(yLow - yHigh), 1)'), 'flat range stays 1px tall');
assert.ok(prim.includes('style: data.style || null'), 'primitive stores style');
assert.ok(prim.includes('(100 - transparency) / 100'), '80% transparency is 20% fill');
assert.ok(!core.includes('drawing-controller') || paint.indexOf('drawing') < 0);

const sandbox = { window: {}, globalThis: {} };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(prim, sandbox);
const primitive = new sandbox.WeekendPrimitive();
let updates = 0;
const fills = [];
const strokes = [];
primitive.attached({
  chart: {
    timeScale() {
      return {
        timeToCoordinate(sec) {
          if (sec === 1 || sec === 8) return Number(sec) * 10;
          if (sec === 0 || sec === 20) return Number(sec) * 10;
          return null;
        },
        getVisibleRange() { return { from: 0, to: 20 }; },
      };
    },
  },
  series: { priceToCoordinate(p) { return 100 - Number(p); } },
  requestUpdate() { updates += 1; },
});
primitive.setData({
  ranges: [
    { leftMs: 1000, rightMs: 5000, high: 20, low: 10, complete: true },
    { leftMs: 8000, rightMs: 9000, high: 5, low: 5, complete: false },
  ],
  style: { fill: '#0000FF', border: '#0000FF', transparency: 80 },
});
assert.strictEqual(primitive._data.ranges[0].leftMs, 1000);
assert.strictEqual(primitive._data.ranges[1].leftMs, 8000);
assert.strictEqual(updates, 1);
primitive.paneViews()[0].renderer().draw({
  useMediaCoordinateSpace(fn) {
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect(x, y, w, h) { fills.push({ x, y, w, h, color: this.fillStyle }); },
      strokeRect(x, y, w, h) { strokes.push({ x, y, w, h }); },
    };
    fn({ context: ctx });
  },
});
assert.strictEqual(fills.length, 2);
assert.strictEqual(fills[0].color, 'rgba(0, 0, 255, 0.2)');
assert.ok(fills[1].h >= 1, 'flat high=low still paints');
assert.strictEqual(strokes.length, 2);

primitive.setData({
  ranges: [{ leftMs: 8000, rightMs: 11000, high: 7, low: 5, complete: false }],
  style: { fill: '#0000FF', border: '#0000FF', transparency: 80 },
});
assert.strictEqual(primitive._data.ranges.length, 1, 'history replace does not keep old boxes');
assert.strictEqual(primitive._data.ranges[0].rightMs, 11000, 'incomplete range updates in place');

primitive.setData(null);
assert.strictEqual(primitive._data, null, 'disable clears the drawing');

console.log('OK weekend chart');
