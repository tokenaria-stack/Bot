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

function extractNamedFunction(src, name) {
  const needle = 'function ' + name + '(';
  const start = src.indexOf(needle);
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

const core = read('chart-core.js');
const layout = read('ui/layout-controller.js');
const html = read('index.html');

function fakePane(stretch) {
  let s = stretch;
  return {
    getStretchFactor() { return s; },
    setStretchFactor(v) { s = v; },
    getHeight() { return s * 100; },
  };
}

test('native LayoutController dblclick does not toggle PaneLayout fullscreen', () => {
  const bind = extractNamedFunction(layout, 'bindFullscreenToggle');
  assert.ok(bind.includes("data-lwc-panes") === true);
  assert.ok(bind.includes("=== '1') return"));
  const toggleAt = bind.lastIndexOf('toggleFullscreen');
  const nativeAt = bind.indexOf("data-lwc-panes");
  assert.ok(nativeAt >= 0);
  assert.ok(toggleAt > nativeAt);
});

test('membership hide ignores fullscreenPaneId so maximize is not removePane', () => {
  const fn = core.slice(
    core.indexOf('applyNativePaneMembership(context'),
    core.indexOf('/** After DDR mount so the overlay host'),
  );
  assert.ok(fn.includes('fullscreenPaneId: null'));
  assert.ok(fn.includes('applyNativePaneMaximizeLayout'));
  assert.ok(fn.includes('removePane'));
});

test('stretch snapshot restore is independent of default factors', () => {
  const helpers = [
    extractNamedFunction(core, 'snapshotPaneStretches'),
    extractNamedFunction(core, 'applyPaneStretches'),
    extractNamedFunction(core, 'applyNativePaneMaximizeLayout'),
  ].join('\n');
  const NATIVE_PANE_IDS = ['price', 'wozduh', 'rsx'];
  const NATIVE_PANE_MAX_EPS = 0.001;
  const fn = new Function(
    'NATIVE_PANE_IDS',
    'NATIVE_PANE_MAX_EPS',
    helpers + '\nreturn { snapshotPaneStretches, applyPaneStretches, applyNativePaneMaximizeLayout };',
  )(NATIVE_PANE_IDS, NATIVE_PANE_MAX_EPS);
  const panes = {
    price: fakePane(3),
    wozduh: fakePane(1.2),
    rsx: fakePane(1),
  };
  const snap = fn.snapshotPaneStretches(panes);
  assert.deepStrictEqual(snap, { price: 3, wozduh: 1.2, rsx: 1 });
  fn.applyNativePaneMaximizeLayout(panes, 'wozduh');
  assert.strictEqual(panes.wozduh.getStretchFactor(), 1);
  assert.strictEqual(panes.price.getStretchFactor(), 0.001);
  assert.strictEqual(panes.rsx.getStretchFactor(), 0.001);
  fn.applyPaneStretches(panes, snap);
  assert.strictEqual(panes.price.getStretchFactor(), 3);
  assert.strictEqual(panes.wozduh.getStretchFactor(), 1.2);
  assert.strictEqual(panes.rsx.getStretchFactor(), 1);
});

test('slot binding and no fitContent on maximize path', () => {
  assert.ok(core.includes('function bindNativePaneMaximize'));
  assert.ok(core.includes('bindNativePaneMaximize(state, stack)'));
  const bind = extractNamedFunction(core, 'bindNativePaneMaximize');
  assert.ok(bind.includes('toggleNativePaneMaximize'));
  assert.ok(!bind.includes('fitContent'));
  const tog = extractNamedFunction(core, 'toggleNativePaneMaximize');
  assert.ok(!tog.includes('fitContent'));
  assert.ok(!tog.includes('removePane'));
  assert.ok(tog.includes('_paneMax'));
});

test('caches bumped', () => {
  assert.ok(html.includes('chart-core.js?v=5.16.0-mtf-5'));
  assert.ok(html.includes('layout-controller.js?v=5.2.0-mtf-5'));
});

console.log('mtf_5_pane_maximize_test ok');
