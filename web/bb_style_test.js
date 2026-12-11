'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { resolvePlots } = require('./bb-primitive.js');

const base = {
  basis: { show: true, color: '#2962FF', style: 'solid' },
  upper: { show: true, color: '#F23645', style: 'solid' },
  lower: { show: true, color: '#089981', style: 'solid' },
  background: { show: true, color: 'rgba(33, 150, 243, 0.05)' },
};

function painted(style) {
  return resolvePlots(style);
}

const basis = painted(Object.assign({}, base, {
  basis: { show: true, color: '#ffffff', style: 'dashed' },
}));
assert.strictEqual(basis.basis.color, '#ffffff');
assert.strictEqual(basis.basis.style, 'dashed');
assert.strictEqual(basis.upper.color, '#F23645');
assert.strictEqual(basis.lower.show, true);

const hidden = painted(Object.assign({}, base, {
  upper: { show: false, color: '#F23645', style: 'dotted' },
  background: { show: false, color: '#00ff00' },
}));
assert.strictEqual(hidden.upper.show, false);
assert.strictEqual(hidden.upper.style, 'dotted');
assert.strictEqual(hidden.basis.show, true);
assert.strictEqual(hidden.background.show, false);
assert.strictEqual(hidden.background.color, '#00ff00');

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/bb-controller.js'), 'utf8');
const styleHandler = ctrl.slice(ctrl.indexOf("data-bb-page=\"style\""), ctrl.indexOf("data-bb-page=\"visibility\""));
assert.ok(styleHandler.includes('applyDrawing'), 'style updates the drawing');
assert.ok(!styleHandler.includes('fetchBB') && !styleHandler.includes('paint('), 'style does not recalculate');
assert.ok(ctrl.includes('const view = draft && draftSlot === slotId ? draft : pref'), 'a later paint keeps the open draft');
console.log('OK bb style');
