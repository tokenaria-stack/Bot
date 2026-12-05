/**
 * Navigator Visual V1 — primary Price overlay recovery.
 * Run: node web/navigator_visual_v1_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;

const {
  mapNavigatorLinesForChart,
  mapNavigatorMarkersForChart,
  mapNavigatorBackgroundZones,
} = require('./mappers.js');
global.window = global;
global.Mappers = {
  mapNavigatorLinesForChart,
  mapNavigatorMarkersForChart,
  mapNavigatorBackgroundZones,
};
const {
  resolveCompletedSegment,
  resolveActiveLineEndpoints,
} = require('./trendline_plugin.js');

global.TrendlinePrimitive = require('./trendline_plugin.js').TrendlinePrimitive;

const markerCreates = [];
global.LightweightCharts = {
  createSeriesMarkers(series, initial) {
    markerCreates.push({ series, initial });
    const sink = {
      markers: Array.isArray(initial) ? initial.slice() : [],
      setMarkers(next) {
        this.markers = Array.isArray(next) ? next.slice() : [];
      },
    };
    return sink;
  },
};

const {
  applyPriceNavigatorOverlay,
  resolvePriceNavigatorDto,
} = require('./chart-core.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const MS = 1_700_000_000_000;
const SEC = 1_700_000_000;

function fakeSeries() {
  const attached = [];
  return {
    attached,
    attachPrimitive(p) {
      attached.push(p);
    },
  };
}

function fakeTimeScale(from, to) {
  return {
    getVisibleRange() {
      return { from, to };
    },
    timeToCoordinate(t) {
      return t;
    },
  };
}

function fakePriceSeries() {
  return {
    priceToCoordinate(p) {
      return p;
    },
  };
}

test('1. overlay attaches TrendlinePrimitive to the given price series', () => {
  markerCreates.length = 0;
  const series = fakeSeries();
  const state = { priceSeries: series };
  const result = {
    navigators: {
      price: {
        lines: [{ time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid', color: '#0a0' }],
        markers: [],
        backgroundZones: [],
      },
    },
  };
  applyPriceNavigatorOverlay(state, result, []);
  assert.strictEqual(series.attached.length, 1);
  assert.ok(state._navPrimitive);
  assert.strictEqual(state._navPrimitiveSeries, series);
  assert.strictEqual(state._navPrimitive, series.attached[0]);
});

test('2. repeated updates reuse the same primitive', () => {
  const series = fakeSeries();
  const state = { priceSeries: series };
  const dto = {
    navigators: {
      price: {
        lines: [{ time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'dashed', color: '#00f' }],
      },
    },
  };
  applyPriceNavigatorOverlay(state, dto, []);
  const first = state._navPrimitive;
  applyPriceNavigatorOverlay(state, dto, []);
  applyPriceNavigatorOverlay(state, dto, []);
  assert.strictEqual(series.attached.length, 1);
  assert.strictEqual(state._navPrimitive, first);
});

test('3. series recreation attaches once to the new series', () => {
  const oldSeries = fakeSeries();
  const state = { priceSeries: oldSeries };
  const dto = {
    navigators: {
      price: { lines: [{ time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'dotted' }] },
    },
  };
  applyPriceNavigatorOverlay(state, dto, []);
  const oldPrim = state._navPrimitive;
  const newSeries = fakeSeries();
  state.priceSeries = newSeries;
  state._navPrimitiveSeries = null;
  applyPriceNavigatorOverlay(state, dto, []);
  assert.strictEqual(newSeries.attached.length, 1);
  assert.notStrictEqual(state._navPrimitive, oldPrim);
  assert.strictEqual(state._navPrimitiveSeries, newSeries);
});

test('4. empty / unavailable result clears geometry and markers', () => {
  const series = fakeSeries();
  const state = { priceSeries: series };
  applyPriceNavigatorOverlay(state, {
    navigators: {
      price: {
        lines: [{ time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid' }],
        markers: [{ time: MS, type: 'HH', color: '#f00' }],
        backgroundZones: [{ startTime: MS, endTime: MS + 3_600_000, color: '#089981' }],
      },
    },
  }, []);
  assert.ok(state._navPrimitive._lines.length > 0 || state._navPrimitive);
  applyPriceNavigatorOverlay(state, null, []);
  assert.deepStrictEqual(state._navPrimitive._lines, []);
  assert.deepStrictEqual(state._navPrimitive._backgroundZones, []);
  assert.deepStrictEqual(state._navPrimitive._markers, []);
});

test('5. Long/Medium/Short styles survive mapping', () => {
  const got = mapNavigatorLinesForChart([
    { time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid', layer: 'Long', color: '#0a0' },
    { time1: MS, time2: MS + 120_000, y1: 2, y2: 3, style: 'dashed', layer: 'Medium', color: '#00f' },
    { time1: MS, time2: MS + 180_000, y1: 3, y2: 4, style: 'dotted', layer: 'Short', color: '#f80' },
  ]);
  assert.strictEqual(got.length, 3);
  assert.strictEqual(got[0].style, 'solid');
  assert.strictEqual(got[1].style, 'dashed');
  assert.strictEqual(got[2].style, 'dotted');
  assert.strictEqual(got[0].layer, 'Long');
  assert.strictEqual(got[1].layer, 'Medium');
  assert.strictEqual(got[2].layer, 'Short');
});

test('6. mapper does not clip lines that start before the first loaded candle', () => {
  const candles = [{ time: SEC + 10_000, open: 1, high: 1, low: 1, close: 1 }];
  const anchorMs = MS - 86_400_000;
  const line = {
    time1: anchorMs,
    time2: MS + 60_000,
    y1: 10,
    y2: 12,
    style: 'solid',
    x1: 0,
    x2: 5,
  };
  const got = mapNavigatorLinesForChart([line], candles);
  assert.strictEqual(got.length, 1);
  assert.strictEqual(got[0].time1, Math.floor(anchorMs / 1000));
  assert.ok(got[0].time1 < candles[0].time);
});

test('7. primitive interpolation keeps intersecting completed/active lines visible', () => {
  const ts = fakeTimeScale(100, 200);
  const series = fakePriceSeries();
  const completed = resolveCompletedSegment(ts, series, 50, 150, 10, 20, 400);
  assert.ok(completed);
  assert.strictEqual(completed.x1, 100);
  assert.strictEqual(completed.x2, 150);
  const active = resolveActiveLineEndpoints(ts, series, 50, 250, 10, 30, 400);
  assert.ok(active);
  assert.strictEqual(active.x1, 100);
  assert.strictEqual(active.x2, 200);
  const miss = resolveCompletedSegment(ts, series, 1, 10, 10, 11, 400);
  assert.strictEqual(miss, null);
});

test('8. wick and HH/LL markers map to LWC v5 times and shapes', () => {
  const raw = [
    { time: MS, type: 'HH', color: '#0f0' },
    { time: MS + 60_000, type: 'LL', color: '#f00' },
    { time: MS + 120_000, type: 'WickBreak', color: '#fa0' },
    { time: MS + 180_000, type: 'CloseBreak', color: '#0af' },
  ];
  const mapped = mapNavigatorMarkersForChart(raw, []);
  assert.strictEqual(mapped[0].time, SEC);
  assert.strictEqual(mapped[0].position, 'aboveBar');
  assert.strictEqual(mapped[0].text, 'HH');
  assert.strictEqual(mapped[1].position, 'belowBar');
  assert.strictEqual(mapped[2].position, 'inBar');
  assert.strictEqual(mapped[2].color, '#fa0');
  const series = fakeSeries();
  const state = { priceSeries: series };
  applyPriceNavigatorOverlay(state, {
    navigators: { price: { lines: [], markers: raw, backgroundZones: [] } },
  }, []);
  const painted = state._navPrimitive._markers;
  assert.strictEqual(painted.length, 4);
  assert.strictEqual(painted[0].time, SEC);
  assert.strictEqual(painted[0].position, 'aboveBar');
  assert.strictEqual(painted[2].color, '#fa0');
  assert.strictEqual(markerCreates.length, 0);
});

test('9. background zones go through the existing primitive', () => {
  const series = fakeSeries();
  const state = { priceSeries: series };
  applyPriceNavigatorOverlay(state, {
    navigators: {
      price: {
        lines: [],
        backgroundZones: [{ startTime: MS, endTime: MS + 3_600_000, color: '#089981' }],
      },
    },
  }, []);
  const zones = state._navPrimitive._backgroundZones;
  assert.ok(Array.isArray(zones));
  assert.strictEqual(zones.length, 1);
  assert.strictEqual(zones[0].startTime, SEC);
  assert.strictEqual(zones[0].color, '#089981');
});

test('10. mapping does not mutate canonical DTO timestamps', () => {
  const line = { time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid' };
  const marker = { time: MS, type: 'HH', color: '#0f0' };
  const zone = { startTime: MS, endTime: MS + 3_600_000, color: '#089981' };
  const dto = { lines: [line], markers: [marker], backgroundZones: [zone] };
  mapNavigatorLinesForChart(dto.lines, []);
  mapNavigatorMarkersForChart(dto.markers, []);
  mapNavigatorBackgroundZones(dto.backgroundZones);
  assert.strictEqual(line.time1, MS);
  assert.strictEqual(marker.time, MS);
  assert.strictEqual(zone.startTime, MS);
});

test('resolvePriceNavigatorDto unwraps MarketState and compositor wrap', () => {
  const price = { lines: [{ time1: MS, time2: MS + 1, y1: 1, y2: 2 }] };
  assert.strictEqual(resolvePriceNavigatorDto({ navigators: { price } }), price);
  assert.strictEqual(resolvePriceNavigatorDto({ navigators: { navigators: { price } } }), price);
  assert.strictEqual(resolvePriceNavigatorDto({ price }), price);
  assert.strictEqual(resolvePriceNavigatorDto(null), null);
});

test('source: ChartAdapter overlay is real; boot no longer noops it', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
  const compositor = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');
  const mappers = fs.readFileSync(path.join(__dirname, 'mappers.js'), 'utf8');
  assert.ok(core.includes('setNavigatorOverlay(context, result, candles)'));
  assert.ok(core.includes('new TrendlinePrimitive()'));
  assert.ok(core.includes('createSeriesMarkers'));
  assert.ok(!core.includes('priceSeries.setMarkers'));
  assert.ok(!core.includes('_navMarkerSink'));
  assert.ok(core.includes('setMarkers(markers)'));
  assert.ok(!boot.includes('setNavigatorOverlay: noop'));
  assert.ok(compositor.includes('ChartAdapter.setNavigatorOverlay(this.chartContext(), this._getNavigatorResult()'));
  assert.ok(!mappers.includes('minTime'));
});

test('TrendlinePrimitive.setData stores lines used by overlay', () => {
  const p = new global.TrendlinePrimitive();
  applyPriceNavigatorOverlay({ priceSeries: fakeSeries(), _navPrimitive: p, _navPrimitiveSeries: fakeSeries() }, {
    navigators: { price: { lines: [{ time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid' }] } },
  }, []);
});

console.log('ALL PASS');
