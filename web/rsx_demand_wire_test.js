/**
 * DAG-DEMAND-1 — WS subscribe carries explicit facts (including []).
 * Run: node web/rsx_demand_wire_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ws = fs.readFileSync(path.join(__dirname, 'ws.js'), 'utf8');
assert.ok(ws.includes('_facts'), 'WS retains facts list');
assert.ok(ws.includes('payload.facts = WS._facts'), 'explicit facts array is sent');
assert.ok(ws.includes('Array.isArray(facts)'), 'subscribe copies facts when provided');

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
assert.ok(boot.includes('resolveLiveFactIds'), 'boot derives fact demand');
assert.ok(boot.includes('WS.subscribe(tf, tf, slots, facts, extra, slotsByTf)'), 'subscribe sends facts and per-TF slots');

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
assert.ok(ctrl.includes('rsx-vis-chk'), 'visibility checkboxes remain the UI');
const visHandler = ctrl.slice(
  ctrl.indexOf("if (el.classList.contains('rsx-vis-chk'))"),
  ctrl.indexOf("if (el.classList.contains('rsx-source-select'))"),
);
assert.ok(visHandler.includes('paintLiveRsxVisibility'), 'checkbox paints stored markers');
assert.ok(!visHandler.includes('wsSubscribeTf'), 'visibility must not resubscribe');

console.log('rsx_demand_wire_test.js passed');
