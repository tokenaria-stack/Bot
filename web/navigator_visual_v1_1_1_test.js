/**
 * Navigator Visual V1.1.1 — island coverage + price horz crosshair.
 * Run: node web/navigator_visual_v1_1_1_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;

const {
  navigatorIslandPackBounds,
  navigatorPackRequestMatches,
  navigatorPackCommitMatches,
  mapNavigatorLinesForChart,
  measureNavigatorCoverage,
} = require('./mappers.js');
const {
  resolveCompletedSegment,
  TrendlinePrimitive,
} = require('./trendline_plugin.js');

function test(name, fn) {
  return Promise.resolve().then(fn).then(() => console.log('OK', name));
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const plugin = fs.readFileSync(path.join(__dirname, 'trendline_plugin.js'), 'utf8');

const t0 = 1_700_000_000;
const timesSec = [];
for (let i = 0; i < 500; i++) timesSec.push(t0 + i * 60);
const MS = t0 * 1000;

function fakeTimeScale(from, to, nullTimes) {
  const deny = new Set(nullTimes || []);
  return {
    getVisibleRange() {
      return { from, to };
    },
    timeToCoordinate(t) {
      if (deny.has(t)) return null;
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

async function main() {
  await test('1. 500-bar island bounds cover first and last loaded timestamps', () => {
    const b = navigatorIslandPackBounds(timesSec);
    assert.ok(b);
    assert.strictEqual(timesSec.length, 500);
    assert.strictEqual(b.fromMs, t0 * 1000);
    assert.strictEqual(b.toMs, (t0 + 499 * 60) * 1000);
    const spanBars = ((b.toMs - b.fromMs) / 1000) / 60 + 1;
    assert.strictEqual(spanBars, 500);
    assert.ok(spanBars > 400);
  });

  await test('2. pack request uses those island timestamps, not a 400-bar camera', () => {
    const b = navigatorIslandPackBounds(timesSec);
    const cameraFrom = t0 + 100 * 60;
    const cameraTo = t0 + 499 * 60;
    assert.notStrictEqual(b.fromMs, cameraFrom * 1000);
    assert.ok((cameraTo - cameraFrom) / 60 + 1 === 400);
    assert.ok(boot.includes('navigatorLoadedIslandParams'));
    assert.ok(boot.includes('fromMs: request.fromMs'));
    assert.ok(boot.includes('toMs: request.toMs'));
  });

  await test('3. mapper keeps every canonical line including off-island left anchors', () => {
    const candles = [{ time: t0 + 200 * 60, open: 1, high: 1, low: 1, close: 1 }];
    const lines = [
      { time1: MS, time2: MS + 60_000, y1: 1, y2: 2, style: 'solid' },
      { time1: MS - 86_400_000, time2: MS + 120_000, y1: 2, y2: 3, style: 'dashed' },
      { time1: MS + 1000, time2: MS + 2000, y1: 3, y2: 4, style: 'dotted' },
    ];
    const mapped = mapNavigatorLinesForChart(lines, candles);
    assert.strictEqual(mapped.length, 3);
    assert.strictEqual(mapped[1].time1, Math.floor((MS - 86_400_000) / 1000));
  });

  await test('4. empty / invalid lines stay empty', () => {
    assert.deepStrictEqual(mapNavigatorLinesForChart([], []), []);
    assert.deepStrictEqual(mapNavigatorLinesForChart(null, []), []);
    const bad = mapNavigatorLinesForChart([{ y1: 1, y2: 2 }], []);
    assert.strictEqual(bad.length, 0);
  });

  await test('5. completed offscreen endpoints still resolve with vis-edge fallback', () => {
    const ts = fakeTimeScale(100, 200, [50, 80]);
    const series = fakePriceSeries();
    const hit = resolveCompletedSegment(ts, series, 50, 180, 10, 20, 400);
    assert.ok(hit);
    assert.ok(Number.isFinite(hit.x1) && Number.isFinite(hit.x2));
    const miss = resolveCompletedSegment(ts, series, 1, 10, 10, 11, 400);
    assert.strictEqual(miss, null);
  });

  await test('6. primitive stores received lines and markers; hitTest is null', () => {
    const p = new TrendlinePrimitive();
    p.setData([{ time1: t0, time2: t0 + 60, y1: 1, y2: 2 }]);
    p.setMarkers([{ time: t0, price: 1, position: 'inBar', color: '#fa0' }]);
    assert.strictEqual(p._lines.length, 1);
    assert.strictEqual(p._markers.length, 1);
    assert.strictEqual(p.hitTest(), null);
  });

  await test('7. coverage snapshot reports store vs pack vs mapper counts', () => {
    const packLines = [
      { time1: MS, time2: MS + 60_000, y1: 1, y2: 2 },
      { time1: MS + 120_000, time2: MS + 180_000, y1: 2, y2: 3 },
    ];
    const mapped = mapNavigatorLinesForChart(packLines, []);
    const snap = measureNavigatorCoverage({
      storeTimesSec: timesSec,
      fromMs: t0 * 1000,
      toMs: (t0 + 499 * 60) * 1000,
      packLines,
      mappedLines: mapped,
      primitiveLines: mapped,
      primitiveRendered: mapped.length,
    });
    assert.strictEqual(snap.columnarStore.count, 500);
    assert.strictEqual(snap.islandBounds.fromMs, t0 * 1000);
    assert.strictEqual(snap.restPack.lineCount, 2);
    assert.strictEqual(snap.mapper.inputCount, 2);
    assert.strictEqual(snap.mapper.outputCount, 2);
    assert.strictEqual(snap.primitive.received, 2);
    assert.strictEqual(snap.primitive.rendered, 2);
  });

  await test('8. commit accepts tip drift; rejects a later fromMs (stale 400-bar pack)', () => {
    const identity = { symbol: 'BTCUSDT', tf: '15m', epoch: 1 };
    const island = { ...identity, fromMs: 100, toMs: 500 };
    assert.strictEqual(navigatorPackCommitMatches({ ...identity, fromMs: 100, toMs: 400 }, island), true);
    assert.strictEqual(navigatorPackCommitMatches({ ...identity, fromMs: 200, toMs: 500 }, island), false);
    assert.strictEqual(navigatorPackRequestMatches({ ...identity, fromMs: 100, toMs: 400 }, island), false);
  });

  await test('9. overlay no longer creates a second price-series markers plugin', () => {
    const apply = core.slice(
      core.indexOf('function applyPriceNavigatorOverlay'),
      core.indexOf('const ChartAdapter'),
    );
    assert.ok(apply.includes('setMarkers(markers)'));
    assert.ok(!apply.includes('createSeriesMarkers'));
    assert.ok(!core.includes('_navMarkerSink'));
    assert.ok(!core.includes('ensurePriceNavigatorMarkerSink'));
    assert.ok(plugin.includes('function drawNavigatorMarkers'));
    assert.ok(plugin.includes('hitTest()'));
  });

  await test('10. primary horz guide chrome stays visible+styled; not last-price line', () => {
    const apply = core.slice(core.indexOf('function applyHorzVisibility'), core.indexOf('function applyPeerCrosshair'));
    assert.ok(apply.includes('horzLineChrome({'));
    assert.ok(apply.includes('visible: horzVisible'));
    assert.ok(apply.includes('labelVisible: horzVisible'));
    assert.ok(core.includes('function horzLineChrome'));
    assert.ok(core.includes('mode: 0'));
    assert.ok(!apply.includes('lastValueVisible'));
    assert.ok(!apply.includes('priceLineVisible'));
    assert.ok(core.includes('crosshair: crosshairOptions()'));
    assert.ok(core.includes('setPriceStyle(id)'));
    assert.ok(core.includes('_navPrimitiveSeries = null'));
  });

  await test('11. indicator pane peer path unchanged', () => {
    assert.ok(core.includes('TimelineDecoration.applyCrosshairTime'));
    assert.ok(core.includes('RsxScaleLines.applyCrosshairTime'));
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
