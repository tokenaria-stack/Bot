/**
 * RSX visibility: A/B/C layers, legacy migrate, paint path without WS.
 * Run: node web/rsx_visibility_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const src = fs.readFileSync(path.join(__dirname, 'mappers.js'), 'utf8');
const ctx = {
  window: {},
  console,
  DEFAULT_STRATEGY_THRESHOLDS: { long: 1, short: 1 },
  SCORING_MATRIX_DEFAULTS: {},
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
const M = ctx.window.Mappers;

test('legacy Fractal Divergence migrates to A/B/C', () => {
  const off = M.rsxVisibilityFlagsFrom({ show_fractal_div: false }, { show_fractal_div: true });
  assert.strictEqual(off.show_fractal_div_a, false);
  assert.strictEqual(off.show_fractal_div_b, false);
  assert.strictEqual(off.show_fractal_div_c, false);
  const on = M.rsxVisibilityFlagsFrom({ show_fractal_div: true }, {});
  assert.strictEqual(on.show_fractal_div_a, true);
  assert.strictEqual(on.show_fractal_div_b, true);
  assert.strictEqual(on.show_fractal_div_c, true);
});

test('explicit A/B/C take precedence over legacy', () => {
  const flags = M.rsxVisibilityFlagsFrom({
    show_fractal_div: false,
    show_fractal_div_a: true,
    show_fractal_div_b: false,
    show_fractal_div_c: true,
  }, {});
  assert.strictEqual(flags.show_fractal_div_a, true);
  assert.strictEqual(flags.show_fractal_div_b, false);
  assert.strictEqual(flags.show_fractal_div_c, true);
});

test('A/B/C visibility is independent and covers bull+bear', () => {
  const anns = [
    { source: 'rsx_fractal_div', pattern: 'class_a', label: 'A Bull' },
    { source: 'rsx_fractal_div', pattern: 'class_a', label: 'A Bear' },
    { source: 'rsx_fractal_div', pattern: 'class_b', label: 'B Bull' },
    { source: 'rsx_fractal_div', pattern: 'class_b', label: 'B Bear' },
    { source: 'rsx_fractal_div', pattern: 'class_c', label: 'C Bull' },
    { source: 'rsx_fractal_div', pattern: 'class_c', label: 'C Bear' },
    { source: 'rsx_fractal_pivot', pattern: '', label: '' },
    { source: 'rsx_zz_div', pattern: 'hidden', label: 'H Bull' },
    { source: 'rsx_tv_div', pattern: '', label: '' },
  ];
  const paint = (settings) => anns.filter((ann) => {
    const mask = M.rsxVisibilityMask(settings);
    return M.rsxAnnotationSourceVisible(ann.source, mask, ann.pattern);
  });
  const hideA = paint({ show_fractal_div_a: false, show_fractal_div_b: true, show_fractal_div_c: true });
  assert.deepStrictEqual(hideA.map((a) => a.label || a.source), [
    'B Bull', 'B Bear', 'C Bull', 'C Bear', 'rsx_fractal_pivot', 'H Bull', 'rsx_tv_div',
  ]);
  const hideB = paint({ show_fractal_div_a: true, show_fractal_div_b: false, show_fractal_div_c: true });
  assert.ok(hideB.every((a) => a.pattern !== 'class_b'));
  assert.ok(hideB.some((a) => a.pattern === 'class_a'));
  assert.ok(hideB.some((a) => a.pattern === 'class_c'));
  const hideC = paint({ show_fractal_div_a: true, show_fractal_div_b: true, show_fractal_div_c: false });
  assert.ok(hideC.every((a) => a.pattern !== 'class_c'));
  const hidePiv = paint({
    show_fractal_div_a: true, show_fractal_div_b: true, show_fractal_div_c: true,
    show_fractal_pivot: false,
  });
  assert.ok(!hidePiv.some((a) => a.source === 'rsx_fractal_pivot'));
  assert.ok(hidePiv.some((a) => a.pattern === 'class_a'));
  const hideZz = paint({ show_zz_div: false });
  assert.ok(!hideZz.some((a) => a.source === 'rsx_zz_div'));
  assert.ok(hideZz.some((a) => a.source === 'rsx_tv_div'));
});

test('rapid mask reads always use latest settings', () => {
  const seq = [
    { show_tv_div: true },
    { show_tv_div: false },
    { show_tv_div: true },
  ];
  let last = 0;
  seq.forEach((s) => { last = M.rsxVisibilityMask(s); });
  assert.strictEqual((last & 1) !== 0, true);
  last = M.rsxVisibilityMask({ show_tv_div: false });
  assert.strictEqual((last & 1) !== 0, false);
});

test('controller vis path does not resubscribe or recalc', () => {
  const ctrl = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
  const vis = ctrl.slice(
    ctrl.indexOf("if (el.classList.contains('rsx-vis-chk'))"),
    ctrl.indexOf("if (el.classList.contains('rsx-source-select'))"),
  );
  assert.ok(vis.includes('paintLiveRsxVisibility'));
  assert.ok(!vis.includes('wsSubscribeTf'));
  assert.ok(!vis.includes('notifySettingsChanged'));
});

test('menus split Fractal Div A/B/C', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('show_fractal_div_a'));
  assert.ok(html.includes('Fractal Div A'));
  assert.ok(html.includes('Fractal Div B'));
  assert.ok(html.includes('Fractal Div C'));
  assert.ok(!html.includes('> Fractal Divergence</label>'));
  const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');
  assert.ok(ws.includes('show_fractal_div_a'));
  assert.ok(ws.includes('paintSlotRsx,'));
});

console.log('rsx_visibility_test.js passed');
