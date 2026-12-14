'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = __dirname;
function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
  };
}

global.NavigatorPrefs = require('./ui/navigator-prefs.js');
global.MAPrefs = require('./ui/ma-prefs.js');
global.SvpPrefs = require('./ui/svp-prefs.js');
global.BBPrefs = require('./ui/bb-prefs.js');
global.MoonPrefs = require('./ui/moon-prefs.js');
global.WeekendPrefs = require('./ui/weekend-prefs.js');
const LegendCollapse = require('./ui/legend-collapse.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

test('count uses prefs enabled, not DOM, and MA is one overlay', () => {
  const store = memoryStorage();
  assert.strictEqual(LegendCollapse.countActive('primary', store), 0);
  MAPrefs.save('primary', {
    enabled: true,
    lines: [
      { id: 'ma-1', type: 'ema', length: 9, enabled: true },
      { id: 'ma-2', type: 'sma', length: 21, enabled: true },
    ],
  }, store);
  assert.strictEqual(LegendCollapse.countActive('primary', store), 1);
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, store);
  BBPrefs.save('primary', { enabled: true }, store);
  MoonPrefs.save('primary', { enabled: true }, store);
  WeekendPrefs.save('primary', { enabled: true }, store);
  SvpPrefs.save('primary', { enabled: true }, store);
  assert.strictEqual(LegendCollapse.countActive('primary', store), 6);
});

test('count and collapse are independent per slot', () => {
  const store = memoryStorage();
  MAPrefs.save('primary', { enabled: true, lines: MAPrefs.add([], 'ema') }, store);
  NavigatorPrefs.saveSlotPref('extra-1', { enabled: true }, store);
  assert.strictEqual(LegendCollapse.countActive('primary', store), 1);
  assert.strictEqual(LegendCollapse.countActive('extra-1', store), 1);
  assert.strictEqual(LegendCollapse.countActive('live', store), 1);
  LegendCollapse.setCollapsed('primary', true);
  assert.strictEqual(LegendCollapse.isCollapsed('primary'), true);
  assert.strictEqual(LegendCollapse.isCollapsed('extra-1'), false);
  LegendCollapse.setCollapsed('extra-1', true);
  assert.strictEqual(LegendCollapse.isCollapsed('primary'), true);
  LegendCollapse.dispose('extra-1');
  assert.strictEqual(LegendCollapse.isCollapsed('extra-1'), false);
  assert.strictEqual(LegendCollapse.isCollapsed('primary'), true);
  LegendCollapse.setCollapsed('primary', false);
});

test('hidden MA still counts; disabled does not', () => {
  const store = memoryStorage();
  MAPrefs.save('primary', { enabled: true, visible: false, lines: MAPrefs.add([], 'ema') }, store);
  assert.strictEqual(LegendCollapse.countActive('primary', store), 1);
  MAPrefs.save('primary', { enabled: false, visible: true, lines: MAPrefs.add([], 'ema') }, store);
  assert.strictEqual(LegendCollapse.countActive('primary', store), 0);
});

test('collapse module does not write indicator settings', () => {
  const src = fs.readFileSync(path.join(root, 'ui/legend-collapse.js'), 'utf8');
  assert.ok(!src.includes('.save('));
  assert.ok(!src.includes('saveSlotPref'));
  assert.ok(src.includes('countActive'));
  assert.ok(src.includes('dispose'));
  assert.ok(src.includes('lastElementChild !== btn'));
  assert.ok(src.includes('pointerdown'));
  assert.ok(!src.includes('insertBefore(btn'));
});

test('legend syncs refresh collapse count', () => {
  const files = [
    'ui/ma-controller.js',
    'ui/bb-controller.js',
    'ui/moon-controller.js',
    'ui/weekend-controller.js',
    'ui/svp-controller.js',
    'ui/navigator-controller.js',
  ];
  files.forEach((rel) => {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(src.includes('LegendCollapse.refreshAll'), rel);
  });
  const ws = fs.readFileSync(path.join(root, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('LegendCollapse.dispose'));
  assert.ok(ws.includes('LegendCollapse.mountAll'));
});

test('primary price legend stays a price-host child', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('legend-collapse.js'));
  assert.ok(html.includes('data-pane="price" data-context="live"'));
});
