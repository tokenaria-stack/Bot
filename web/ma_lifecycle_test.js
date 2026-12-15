'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const controller = fs.readFileSync(path.join(__dirname, 'ui/ma-controller.js'), 'utf8');
const primitive = fs.readFileSync(path.join(__dirname, 'ma-primitive.js'), 'utf8');

const paint = core.slice(core.indexOf('setMovingAverages(context, lines)'), core.indexOf('setBollinger(context, band)'));
assert.ok(!paint.includes('setData'), 'MA paint does not call series setData');
assert.ok(!paint.includes('setVisibleLogicalRange'), 'MA paint does not set the logical range');
assert.ok(!paint.includes('fitContent'), 'MA paint does not fit content');
assert.ok(!paint.includes('setVisibleRange'), 'MA paint does not set a time range');
assert.ok(paint.includes('attachPrimitive'), 'MA draws on the price series');
assert.ok(!primitive.includes('setVisibleLogicalRange'));
assert.ok(controller.includes('requestToken.get(slotId) !== token'), 'a late response is dropped');
assert.ok(controller.includes('if (!pref || !pref.enabled || pref.visible === false)'), 'disabled or hidden skips paint');
assert.ok(controller.includes('if (!pref.enabled)'), 'a disabled indicator removes its label');
assert.ok(controller.includes('pref.visible = pref.visible === false'), 'the legend eye toggles display only');
assert.ok(!controller.includes('current.enabled = !current.enabled'), 'the legend eye does not disable the indicator');
assert.ok(controller.includes('loadedCandleWindow'), 'the request uses the chart window');
assert.ok(controller.includes('endTime:'), 'the request ends at the chart, not the live tip');
assert.ok(controller.includes('last.windowKey !== windowKey(slotId)'), 'history window growth refetches MA');
assert.ok(controller.includes('windowKey: key'), 'paint records the loaded window');
console.log('OK ma lifecycle');
