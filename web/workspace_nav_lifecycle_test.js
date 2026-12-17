/**
 * Boot retry, workspace chrome, primary wrap, extra order.
 * Run: node web/workspace_nav_lifecycle_test.js
 */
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

const boot = read('boot.js');
const ws = read('ui/workspace.js');
const html = read('index.html');
const css = read('style.css');
const ctrl = read('ui/navigator-controller.js');

test('boot retries live start only, not full UI init', () => {
  assert.ok(boot.includes('function bootUiOnce()'));
  assert.ok(boot.includes('function startLiveBoot()'));
  assert.ok(boot.includes('window.__renaissanceUiBooted'));
  assert.ok(boot.includes('window.__renaissanceLiveBooted'));
  assert.ok(boot.includes('window.__renaissanceLiveStarting'));
  assert.ok(boot.includes('setTimeout(startLiveBoot, 500)'));
  assert.ok(!boot.includes('setTimeout(boot, 500)'));
  const ui = boot.slice(boot.indexOf('function bootUiOnce()'), boot.indexOf('function startLiveBoot()'));
  assert.ok(ui.includes('Workspace.bindChrome()'));
  assert.ok(ui.includes('NavigatorController.init()'));
  const live = boot.slice(boot.indexOf('function startLiveBoot()'), boot.indexOf('function boot()'));
  assert.ok(!live.includes('Workspace.bindChrome()'));
  assert.ok(!live.includes('NavigatorController.init()'));
  const bootFn = boot.slice(boot.indexOf('function boot()'), boot.indexOf('if (document.readyState'));
  assert.ok(bootFn.includes('bootUiOnce()'));
  assert.ok(bootFn.includes('startLiveBoot()'));
});

test('bindChrome is idempotent', () => {
  const fn = ws.slice(ws.indexOf('function bindChrome()'), ws.indexOf('function adoptPrimary'));
  assert.ok(fn.includes('if (chromeBound) return;'));
  assert.ok(fn.includes('chromeBound = true;'));
  assert.ok(ws.includes('chromeBound = false;'));
});

test('primary slot exists in HTML before LWC init; wrap does not move grid order', () => {
  assert.ok(html.includes('data-slot-id="primary"'));
  const gridAt = html.indexOf('id="workspace-grid"');
  const slotAt = html.indexOf('data-slot-id="primary"');
  const stackAt = html.indexOf('id="charts-stack"');
  assert.ok(gridAt > 0 && slotAt > gridAt && stackAt > slotAt);
  const wrap = ws.slice(ws.indexOf('function wrapPrimary()'), ws.indexOf('function unwrapPrimary()'));
  assert.ok(!wrap.includes('grid.appendChild(section)'));
  assert.ok(wrap.includes('ensurePrimarySection()'));
  assert.ok(wrap.includes('chart-slot-toolbar'));
  const unwrap = ws.slice(ws.indexOf('function unwrapPrimary()'), ws.indexOf('function extraSlotIds()'));
  assert.ok(!unwrap.includes('grid.insertBefore(stack, section)'));
  assert.ok(unwrap.includes('chart-slot-toolbar'));
  assert.ok(css.includes('.workspace-grid--single > .chart-slot'));
});

test('first extra is appended after primary slot', () => {
  const mount = ws.slice(ws.indexOf('async function mountExtra'), ws.indexOf('async function add('));
  assert.ok(mount.includes('grid.appendChild(buildSlotDom(id, tf))'));
  assert.ok(mount.includes('ChartAdapter.resizeSlot(PRIMARY)'));
  assert.ok(mount.indexOf('applyLayout()') < mount.indexOf('ChartAdapter.initSlot'));
  const add = ws.slice(ws.indexOf('async function add('), ws.indexOf('function remove('));
  assert.ok(add.includes('wrapPrimary()'));
  assert.ok(add.indexOf('wrapPrimary()') < add.indexOf('mountExtra'));
});

test('legend ownership requires a slot ancestor', () => {
  const fn = ctrl.slice(
    ctrl.indexOf('function slotIdFromLegend'),
    ctrl.indexOf('const PRICE_NAV_LEGEND_SEL'),
  );
  assert.ok(fn.includes('return null;'));
  assert.ok(!fn.includes("return 'primary';"));
  const sync = ctrl.slice(
    ctrl.indexOf('function syncPriceNavigatorLegend'),
    ctrl.indexOf('function navigatorSlotIds'),
  );
  assert.ok(sync.includes('if (!slotId)'));
});

console.log('workspace_nav_lifecycle_test: ALL PASS');
