'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/bb-controller.js'), 'utf8');
const prim = fs.readFileSync(path.join(__dirname, 'bb-primitive.js'), 'utf8');
const paint = core.slice(core.indexOf('setBollinger(context, band)'), core.indexOf('attachResearchPrimitive'));
assert.ok(paint.includes('attachPrimitive'), 'bands attach to the price series');
assert.ok(!paint.includes('setData'), 'bands do not call setData');
assert.ok(!paint.includes('fitContent') && !paint.includes('setVisibleRange'), 'bands do not move the camera');
assert.ok(ctrl.includes('endTime:'), 'request ends at the loaded window');
assert.ok(ctrl.includes('requestToken.get(slotId) !== token'), 'stale response is dropped');
assert.ok(ctrl.includes('if (!pref.enabled)'), 'disable removes the label');
assert.ok(ctrl.includes('pref.visible = pref.visible === false'), 'eye hides the drawing');
assert.ok(ctrl.includes('data-bb-length'), 'inputs include length');
assert.ok(ctrl.includes('onOutsideClose'), 'empty chart click saves');
assert.ok(!ctrl.includes('data-bb-prompt'), 'no confirmation prompt');
assert.ok(prim.includes('rgba(33, 150, 243, 0.05)'), 'fill is the transparent blue');
assert.ok(prim.includes('#2962FF') && prim.includes('#F23645') && prim.includes('#089981'));
console.log('OK bb chart');
