/**
 * RSX settings numeric parse, zero retention, commit-not-input.
 * Run: node web/rsx_settings_input_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const mappersSrc = fs.readFileSync(path.join(__dirname, 'mappers.js'), 'utf8');
const start = mappersSrc.indexOf('function parseRsxDecimal');
const end = mappersSrc.indexOf('function normalizeRsxSettingsFromAPI');
assert.ok(start >= 0 && end > start);
const ctx = {
  defaultRsxSettings() {
    return {
      length: 14, div_lookback: 90, signal_length: 9, source: 'hlc3', pivot_radius: 2,
      min_price_delta_ratio: 0, min_osc_delta: 0,
      price_equal_tolerance: 0.001, osc_equal_tolerance: 0.001,
      show_tv_div: true, show_tv_pivot: true, show_zz_div: true,
      show_fractal_div: true, show_fractal_pivot: true,
    };
  },
  clampRsxLength: (n) => n,
  clampRsxDivLookback: (n) => n,
  clampRsxSignalLength: (n) => n,
  clampRsxPivotRadius: (n) => n,
  rsxVisibilityFlagsFrom(settings, defaults) {
    return {
      show_tv_div: settings.show_tv_div !== false,
      show_tv_pivot: settings.show_tv_pivot !== false,
      show_zz_div: settings.show_zz_div !== false,
      show_fractal_div: settings.show_fractal_div !== false,
      show_fractal_pivot: settings.show_fractal_pivot !== false,
    };
  },
};
vm.createContext(ctx);
vm.runInContext(mappersSrc.slice(start, end), ctx);

test('parseRsxDecimal accepts comma and dot', () => {
  assert.strictEqual(ctx.parseRsxDecimal('0,001', -1), 0.001);
  assert.strictEqual(ctx.parseRsxDecimal('0.1', -1), 0.1);
  assert.strictEqual(ctx.parseRsxDecimal('0', -1), 0);
  assert.strictEqual(ctx.parseRsxDecimal('', 7), 7);
});

test('coerce keeps explicit zeros for min deltas and equal tols', () => {
  const got = ctx.coerceRsxSettingsForAPI({
    length: 14, div_lookback: 90, signal_length: 9, source: 'hlc3', pivot_radius: 6,
    min_price_delta_ratio: 0, min_osc_delta: 0,
    price_equal_tolerance: 0, osc_equal_tolerance: 0,
  });
  assert.strictEqual(got.min_price_delta_ratio, 0);
  assert.strictEqual(got.min_osc_delta, 0);
  assert.strictEqual(got.price_equal_tolerance, 0);
  assert.strictEqual(got.osc_equal_tolerance, 0);
});

test('controller does not bind numeric input to live apply', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');
  assert.ok(src.includes("e.key !== 'Enter'"));
  assert.ok(src.includes('insertText'));
  assert.ok(src.includes('.rsx-price-equal-input'));
  assert.ok(src.includes('.rsx-osc-equal-input'));
  assert.ok(src.includes('if (focused && el === focused) return'));
  const applyBlock = src.slice(src.indexOf('menu.querySelectorAll(rsxFieldSelector)'), src.indexOf('menu.addEventListener(\'mousedown\''));
  assert.ok(!/el\.addEventListener\('input', \(\) => notifySettingsChanged/.test(applyBlock));
});

console.log('rsx_settings_input_test: ALL PASS');
