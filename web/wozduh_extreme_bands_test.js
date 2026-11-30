/**
 * WOZDUH-SCALE-1 — urvol extreme bands as pane chrome (not DDR).
 * Run: node web/wozduh_extreme_bands_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
require('./ui/scale-contribution.js');
const WozduhExtremeBands = require('./wozduh-extreme-bands.js');
const { DDRFactory } = require('./series-factory.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function fakeWozChart() {
  const created = [];
  const chart = {
    created,
    calls: [],
    addLineSeries(opts) {
      const series = {
        opts,
        primitive: null,
        removed: false,
        data: null,
        attachPrimitive(p) { this.primitive = p; if (p && typeof p.attached === 'function') p.attached({ chart, series }); },
        detachPrimitive() { this.primitive = null; },
        remove() { this.removed = true; },
        setData(d) { this.data = d; },
        priceToCoordinate(price) { return Number(price); },
      };
      created.push(series);
      return series;
    },
    setCrosshairPosition(price, time, series) {
      chart.calls.push({ price, time, series });
    },
  };
  return chart;
}

test('A. decoration is not a DDR/settings/store identity', () => {
  const layout = fs.readFileSync(path.join(__dirname, '../ui_config/wozduh_layout.go'), 'utf8');
  assert.ok(!layout.includes('__wozduh_extreme_bands__'));
  assert.ok(!layout.includes('WozduhExtremeBands'));
  const settings = fs.readFileSync(path.join(__dirname, 'ui/settings-renderer.js'), 'utf8');
  assert.ok(!settings.includes('extreme'));
  const factory = new DDRFactory();
  factory.buildPanes(
    { wozduh: { chart: { addLineSeries() { return { setData() {}, applyOptions() {}, priceScale() { return { applyOptions() {} }; } }; } } } },
    { pane_osc: [{ id: 'woz_vol_rsi_ema5', hostId: 'wozduh', kind: 'line', renderOptions: {} }] },
  );
  assert.ok(!factory.seriesMap.has('__wozduh_extreme_bands__'));
  assert.ok(!factory.requestedPlotIds().includes('__wozduh_extreme_bands__'));
  const keys = Object.keys(WozduhExtremeBands).filter((k) => !k.startsWith('_'));
  assert.ok(keys.includes('attach'));
  assert.ok(keys.includes('refresh'));
  assert.ok(keys.includes('dispose'));
  assert.ok(keys.includes('applyCrosshairTime'));
  assert.ok(!keys.includes('getSeries'));
  assert.ok(!keys.includes('setData'));
  assert.ok(!keys.includes('update'));
});

test('B. private host owns pane Auto domain; DDR ema5 is ignore', () => {
  const opts = WozduhExtremeBands._hostSeriesOptionsForTests();
  assert.strictEqual(opts.title, '');
  assert.strictEqual(typeof opts.autoscaleInfoProvider, 'function');
  assert.deepStrictEqual(opts.autoscaleInfoProvider(), {
    priceRange: { minValue: -5, maxValue: 105 },
  });
  assert.deepStrictEqual(WozduhExtremeBands.PANE_DOMAIN, { type: 'bounded', min: -5, max: 105 });
  assert.strictEqual(opts.lineVisible, false);
  assert.strictEqual(opts.priceLineVisible, false);
  assert.strictEqual(opts.lastValueVisible, false);
  assert.strictEqual(opts.priceScaleId, 'right');
  const layout = fs.readFileSync(path.join(__dirname, '../ui_config/wozduh_layout.go'), 'utf8');
  assert.ok(layout.includes('wozLine("woz_vol_rsi_ema5", core.SlotWozduhVolRsiEma5, scaleIgnore'));
  assert.ok(!layout.includes('scaleBoundedOsc'));
  assert.ok(layout.includes('wozLine("woz_vol_rsi_ema12", core.SlotWozduhVolRsiEma12, scaleIgnore'));
});

test('C. primitive constants: yellow extremes + 27/30/50/67/70', () => {
  assert.deepStrictEqual(WozduhExtremeBands.LEVELS, {
    lowInner: 5,
    lowOuter: 8,
    redInner: 27,
    redOuter: 30,
    mid: 50,
    greenInner: 67,
    greenOuter: 70,
    highInner: 89,
    highOuter: 92,
  });
});

test('D. styles: yellow solids/dots; 27-70 same dotted as yellow outer', () => {
  assert.strictEqual(WozduhExtremeBands.FILL_YELLOW, 'rgba(255, 255, 0, 0.2)');
  const src = fs.readFileSync(path.join(__dirname, 'wozduh-extreme-bands.js'), 'utf8');
  assert.ok(!src.includes('__wozduh_extreme_bands__'));
  assert.ok(src.includes("strokeH(ctx, w, y5, 'solid')"));
  assert.ok(src.includes("strokeH(ctx, w, y8, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y89, 'solid')"));
  assert.ok(src.includes("strokeH(ctx, w, y92, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y27, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y30, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y50, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y67, 'dotted')"));
  assert.ok(src.includes("strokeH(ctx, w, y70, 'dotted')"));
  assert.ok(!src.includes("'dashed'"));
  assert.ok(src.includes('createLinearGradient'));
  assert.ok(src.includes('fillSolidBand(ctx, w, y89, y92'));
  assert.ok(!src.includes('createPriceLine'));
});

test('E. renderer is O(1): no store/history/bar walk', () => {
  const src = fs.readFileSync(path.join(__dirname, 'wozduh-extreme-bands.js'), 'utf8');
  const draw = src.slice(src.indexOf('draw(target)'), src.indexOf('fillSolidBand'));
  assert.ok(!/ColumnarStore|hydratedData|requestedPlotIds|visibleRange|bars\.length/.test(draw));
  assert.ok(!/for\s*\(/.test(draw));
  assert.ok(src.includes('priceToCoordinate(LEVELS.lowInner)'));
  assert.ok(src.includes('priceToCoordinate(LEVELS.mid)'));
  assert.ok(src.includes('priceToCoordinate(LEVELS.redInner)'));
  assert.ok(src.includes('priceToCoordinate(LEVELS.greenOuter)'));
});

test('F. lifecycle: one host + one primitive; dispose clears', () => {
  WozduhExtremeBands._resetForTests();
  const chart = fakeWozChart();
  assert.strictEqual(WozduhExtremeBands.attach(chart), true);
  assert.strictEqual(chart.created.length, 1);
  assert.ok(chart.created[0].primitive);
  assert.strictEqual(WozduhExtremeBands._attachmentCountForTests(), 1);
  assert.strictEqual(WozduhExtremeBands.attach(chart), true);
  assert.strictEqual(chart.created.length, 1);
  assert.strictEqual(WozduhExtremeBands.dispose(), true);
  assert.strictEqual(chart.created[0].removed, true);
  assert.strictEqual(chart.created[0].primitive, null);
  assert.strictEqual(WozduhExtremeBands._attachmentCountForTests(), 0);
  const chart2 = fakeWozChart();
  assert.strictEqual(WozduhExtremeBands.attach(chart2), true);
  assert.strictEqual(chart2.created.length, 1);
  WozduhExtremeBands.dispose();
});

test('refresh seeds one priced point (not whitespace-only)', () => {
  WozduhExtremeBands._resetForTests();
  const chart = fakeWozChart();
  WozduhExtremeBands.attach(chart);
  assert.strictEqual(WozduhExtremeBands.refresh(1700000000), true);
  assert.deepStrictEqual(chart.created[0].data, [{ time: 1700000000, value: 50 }]);
  assert.strictEqual(WozduhExtremeBands.HOST_VALUE, 50);
  assert.strictEqual(WozduhExtremeBands.refresh(null), false);
  WozduhExtremeBands.dispose();
});

test('paintCandles reseeds even when skipDecoration; updateCandle does not refresh bands', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const paint = core.slice(core.indexOf('function paintCandles'), core.indexOf('function isOlderThanPaintedTip'));
  const update = core.slice(core.indexOf('function updateCandle'), core.indexOf('const ChartAdapter'));
  assert.ok(paint.includes('WozduhExtremeBands.refresh(state._lastRealCandleTime)'));
  assert.ok(paint.indexOf('skipDecoration') < paint.indexOf('WozduhExtremeBands.refresh'));
  assert.ok(!update.includes('WozduhExtremeBands.refresh'));
});

test('zOrder is bottom; chart-core attaches once on the slot chart (Ch1; pane routing later)', () => {
  const Prim = WozduhExtremeBands._WozduhExtremeBandsPrimitive;
  const p = new Prim();
  assert.strictEqual(p.paneViews()[0].zOrder(), 'bottom');
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('WozduhExtremeBands.attach(chart)'));
  assert.ok(core.includes('WozduhExtremeBands.dispose()'));
  assert.ok(!core.includes('WozduhExtremeBands.attach(priceChart)'));
  assert.ok(!core.includes('WozduhExtremeBands.attach(rsxChart)'));
});

test('applyCrosshairTime is not the historical X path (one-point host must not steal time)', () => {
  WozduhExtremeBands._resetForTests();
  const chart = fakeWozChart();
  WozduhExtremeBands.attach(chart);
  WozduhExtremeBands.refresh(99);
  assert.strictEqual(WozduhExtremeBands.applyCrosshairTime(chart, 10, 50), false);
  assert.strictEqual(chart.calls.length, 0);
  assert.deepStrictEqual(chart.created[0].data, [{ time: 99, value: 50 }]);
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const paint = core.slice(
    core.indexOf('function paintNativeCrosshairAtTime'),
    core.indexOf('function applyBottomAxisLabel'),
  );
  assert.ok(paint.includes('TimelineDecoration.applyCrosshairTime'));
  assert.ok(!paint.includes('WozduhExtremeBands.applyCrosshairTime'));
  WozduhExtremeBands.dispose();
});

console.log('wozduh_extreme_bands_test: ALL PASS');
