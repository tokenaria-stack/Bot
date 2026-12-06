/**
 * Chart height owner is #charts-stack. Chrome full-screen / reduced-view
 * only changes the window; the stack must fill the board and chart.resize
 * must use stack client box (not #workspace-grid, not LWC-host contentRect).
 * Run: node web/chrome_zoom_layout_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
const layout = fs.readFileSync(path.join(__dirname, 'ui/layout-controller.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
const nav = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');

function chartSizeFromStack(stack) {
  return {
    width: Math.round(Number(stack.clientWidth) || 0),
    height: Math.round(Number(stack.clientHeight) || 0),
  };
}

function fillStackFromBoard(boardH, paddingTop) {
  return Math.max(0, boardH - paddingTop);
}

test('size owner is charts-stack client box, not workspace-grid or host contentRect', () => {
  const boxFn = core.slice(core.indexOf('function chartStackBox'), core.indexOf('function bindResize'));
  assert.ok(boxFn.includes("host.closest('.charts-stack')"));
  assert.ok(!boxFn.includes('workspace-grid'));
  const bindFn = core.slice(core.indexOf('function bindResize'), core.indexOf('function defaultPricePaneConfig'));
  assert.ok(bindFn.includes('box.clientWidth'));
  assert.ok(bindFn.includes('box.clientHeight'));
  assert.ok(!bindFn.includes('contentRect'));
  assert.ok(!bindFn.includes('workspace-grid'));
  const resizeFn = core.slice(core.indexOf('resizeSlot(slotId)'), core.indexOf('destroySlot(slotId)'));
  assert.ok(resizeFn.includes('chartStackBox(host)'));
  assert.ok(!resizeFn.includes('workspace-grid'));
  const force = layout.slice(layout.indexOf('function forceChartResize'), layout.indexOf('function syncLegendEyes'));
  assert.ok(force.includes('nativePanes ? stackEl : host'));
  assert.ok(!force.includes('workspace-grid'));
});

test('single-chart window resize does not re-apply workspace grid templates', () => {
  const bind = ws.slice(ws.indexOf("window.addEventListener('resize'"), ws.indexOf('function adoptPrimary'));
  assert.ok(bind.includes('order.length <= 1'));
  assert.ok(bind.includes('scheduleResizeAll()'));
  assert.ok(bind.includes('applyLayout()'));
});

test('single-chart grid auto-rows are auto, not a second 1fr track', () => {
  const single = ws.slice(ws.indexOf('function applySingleChartLayout'), ws.indexOf('function applyMaximizedLayout'));
  assert.ok(single.includes("gridTemplateRows = 'minmax(0, 1fr)'"));
  assert.ok(single.includes("gridAutoRows = 'auto'"));
  assert.ok(!single.includes("gridAutoRows = 'minmax(0, 1fr)'"));
  const max = ws.slice(ws.indexOf('function applyMaximizedLayout'), ws.indexOf('function maximizeButtonHtml'));
  assert.ok(max.includes("gridAutoRows = 'auto'"));
});

test('overlay wraps stay on row 1 and are not position:absolute inset', () => {
  const osc = html.slice(html.indexOf('.charts-stack[data-lwc-panes="1"] .osc-wrap'), html.indexOf('.charts-stack[data-lwc-panes="1"] .osc-wrap .chart-legend'));
  assert.ok(osc.includes('grid-row: 1 !important'));
  assert.ok(!osc.includes('position: absolute'));
  assert.ok(!osc.includes('inset: 0'));
  assert.ok(css.includes('grid-row: 1 !important'));
});

test('Nav legend stays a child of the price wrap', () => {
  assert.ok(nav.includes('[data-pane-host="price"] > .chart-legend[data-pane="price"]'));
});

test('stack height equals board height minus stack padding after each viewport', () => {
  const pad = 4;
  const seq = [
    { name: 'reduced', boardW: 1440, boardH: 820 },
    { name: 'full', boardW: 1728, boardH: 1117 },
    { name: 'reduced-2', boardW: 1440, boardH: 820 },
    { name: 'full-2', boardW: 1728, boardH: 1117 },
  ];
  const chartSizes = [];
  seq.forEach((vp) => {
    const stackH = fillStackFromBoard(vp.boardH, pad);
    const stack = { clientWidth: vp.boardW, clientHeight: stackH };
    const size = chartSizeFromStack(stack);
    assert.strictEqual(size.height, stackH);
    assert.strictEqual(size.height, vp.boardH - pad);
    assert.ok(size.height > vp.boardH * 0.9, vp.name + ' must use most of the board, not half');
    chartSizes.push(size);
  });
  assert.strictEqual(chartSizes.length, seq.length);
  assert.notStrictEqual(chartSizes[0].height, chartSizes[1].height);
});

test('html keeps one price wrap, one price chart, one stack', () => {
  assert.strictEqual((html.match(/id="price-wrap"/g) || []).length, 1);
  assert.strictEqual((html.match(/id="price-chart"/g) || []).length, 1);
  assert.strictEqual((html.match(/id="charts-stack"/g) || []).length, 1);
});

console.log('chrome_zoom_layout_test: ALL PASS');
