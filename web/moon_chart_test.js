'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/moon-controller.js'), 'utf8');
const prim = fs.readFileSync(path.join(__dirname, 'moon-primitive.js'), 'utf8');
const paint = core.slice(core.indexOf('setMoon(context, data)'), core.indexOf('attachResearchPrimitive'));
assert.ok(paint.includes('attachPrimitive'), 'moon attaches to the price series');
assert.ok(!paint.includes('addLineSeries') && !paint.includes('fitContent'), 'moon does not add a time-scale series');
assert.ok(!paint.includes('fitContent') && !paint.includes('setVisibleRange'), 'moon does not move the camera');
assert.ok(ctrl.includes('endTime:'), 'request ends at the loaded window');
assert.ok(ctrl.includes('requestToken.get(slotId) !== token'), 'stale response is dropped');
assert.ok(ctrl.includes('body.unsupported'), 'monthly clears the drawing');
assert.ok(ctrl.includes('function openSettings() {}'), 'settings menu is not built');
assert.ok(prim.includes('rgba(41, 98, 255, 0.05)') && prim.includes('rgba(255, 255, 255, 0.05)'), '95% tint');
assert.ok(prim.includes('rgba(41, 98, 255, 0.5)') && prim.includes('rgba(255, 255, 255, 0.5)'), '50% circles');
assert.ok(prim.includes('const MARKER_DIAMETER = 20'), 'circle diameter is 20px');
assert.ok(prim.includes('const MARKER_GAP = 20'), 'circle edge stays 20px off the wick');
assert.ok(prim.includes('radius + MARKER_GAP'), 'offset is pixels from the wick, not a price shift');
console.log('OK moon chart');
