'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('extra slot selectors include oscillator hosts', () => {
  const src = read('ui/workspace.js');
  const fn = src.slice(src.indexOf('function hostSelectors'), src.indexOf('function buildSlotDom'));
  assert.ok(fn.includes('wozduh-chart-'));
  assert.ok(fn.includes('rsx-chart-'));
});

test('initSlot builds full native panes not priceOnly', () => {
  const core = read('chart-core.js');
  const init = core.slice(core.indexOf('initSlot(slotId, selectors)'), core.indexOf('resizeSlot(slotId)'));
  assert.ok(!init.includes('skipGlobalChrome'));
  assert.ok(core.includes('priceOnly: false'));
  assert.ok(core.includes('mountSlotDdrFactory'));
});

test('extra compositor uses that slot DDRFactory not primary-only return', () => {
  const src = read('chart-compositor.js');
  assert.ok(src.includes('_ddrFactory()'));
  const apply = src.slice(src.indexOf('_applyDdrPlots(snapshot)'));
  assert.ok(!apply.slice(0, 400).includes("id !== 'primary'"));
  assert.ok(apply.includes('factory.hydrateFromColumnar'));
});

test('TimelineDecoration.refresh can target one chart', () => {
  const src = read('ui/timeline-decoration.js');
  const fn = src.slice(src.indexOf('function refresh(payload)'), src.indexOf('function dispose()'));
  assert.ok(fn.includes('payload.chart') || fn.includes('payload && payload.chart'));
  assert.ok(fn.includes('attachments[i].chart !== host'));
});

test('no fitContent on extra mount path', () => {
  const workspace = read('ui/workspace.js');
  const add = workspace.slice(workspace.indexOf('async function add'), workspace.indexOf('function remove'));
  assert.ok(!add.includes('fitContent'));
});

console.log('m2_b_extra_stack_test ok');
