/**
 * Navigator Visual V1.1.2 — pan-through-history coverage + native price crosshair.
 * Run: node web/navigator_visual_v1_1_2_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;

const { navigatorIslandPackBounds, mapNavigatorLinesForChart } = require('./mappers.js');
const { resolveCompletedSegment } = require('./trendline_plugin.js');

function test(name, fn) {
  return Promise.resolve().then(fn).then(() => console.log('OK', name));
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');

const t0 = 1_700_000_000;
const island = [];
for (let i = 0; i < 1200; i++) island.push(t0 + i * 60);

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

async function main() {
  await test('1. island bounds span all 1200 loaded bars, not a 400-bar camera window', () => {
    const b = navigatorIslandPackBounds(island);
    assert.strictEqual(island.length, 1200);
    const span = ((b.toMs - b.fromMs) / 1000) / 60 + 1;
    assert.strictEqual(span, 1200);
    assert.ok(span > 400);
  });

  await test('2. mapper keeps a line whose body sits in the left (older) half of the island', () => {
    const leftMs = (t0 + 10 * 60) * 1000;
    const midMs = (t0 + 80 * 60) * 1000;
    const mapped = mapNavigatorLinesForChart([
      { time1: leftMs, time2: midMs, y1: 1, y2: 2, style: 'solid' },
    ], []);
    assert.strictEqual(mapped.length, 1);
    assert.strictEqual(mapped[0].time1, t0 + 10 * 60);
    assert.ok(mapped[0].time2 < t0 + 800 * 60);
  });

  await test('3. primitive still draws when the camera is on older bars (pan left)', () => {
    const visFrom = 80;
    const visTo = 200;
    const ts = fakeTimeScale(visFrom, visTo);
    const series = fakePriceSeries();
    const hit = resolveCompletedSegment(ts, series, 10, 900, 10, 20, 1000);
    assert.ok(hit);
    assert.strictEqual(hit.x1, visFrom);
    assert.strictEqual(hit.x2, visTo);
  });

  await test('4. history prepend forces a new island pack', () => {
    const prepend = boot.slice(boot.indexOf('prependMonolith(data'), boot.indexOf('appendMonolith(data'));
    assert.ok(prepend.includes('scheduleNavigatorIslandWindow({ force: true })'));
  });

  await test('5. one-chart horz guide stays native-visible; hover map cannot hide it', () => {
    const apply = core.slice(core.indexOf('function applyHorzVisibility'), core.indexOf('function applyPeerCrosshair'));
    assert.ok(apply.includes('oneChart ? true : pointerOnChart'));
    assert.ok(apply.includes('if (!oneChart) applyBottomAxisLabel'));
  });

  await test('6. one-chart peer path does not steal Y onto the bottom-axis pane', () => {
    const peer = core.slice(core.indexOf('function applyPeerCrosshair'), core.indexOf('function refreshPeerCrosshair'));
    const oneChart = peer.slice(0, peer.indexOf('const logical = Number(pos.logical);', peer.indexOf('length <= 1')));
    assert.ok(oneChart.includes('uniqueSlotCharts(state).length <= 1'));
    assert.ok(!oneChart.includes('applyBottomAxisLabel(state)'));
  });

  await test('7. no custom crosshair primitive / CSS overlay added', () => {
    assert.ok(!core.includes('class HorzCrosshair'));
    assert.ok(!core.includes('custom-horz-crosshair'));
    assert.ok(core.includes('crosshair: crosshairOptions()'));
    assert.ok(core.includes('horzLineChrome'));
  });

  await test('8. indicator chrome path unchanged', () => {
    assert.ok(core.includes('TimelineDecoration.applyCrosshairTime'));
    assert.ok(core.includes('RsxScaleLines.applyCrosshairTime'));
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
