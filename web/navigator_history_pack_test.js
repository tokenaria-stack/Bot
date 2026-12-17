/**
 * Navigator Rendering V1 step 3 — HISTORY / microscope pack, range merge.
 * Run: node web/navigator_history_pack_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;

const {
  mergeNavigatorCommittedPack,
  navigatorLineOutsideMsRange,
  navigatorShouldPostIslandDemand,
} = require('./mappers.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const ws = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');

function pricePack(lines, markers) {
  return {
    navigators: {
      price: {
        packStatus: 'ready',
        lines: lines || [],
        markers: markers || [],
        backgroundZones: [],
      },
    },
  };
}

test('extra HISTORY does not reuse the primary live pack', () => {
  const fn = boot.slice(boot.indexOf('function navigatorResultForSlot'), boot.indexOf('window.navigatorResultForSlot'));
  assert.ok(fn.includes("store.windowMode === 'history'"));
  assert.ok(fn.includes('return null'));
});

test('demand coverage unions enabled slots on the same TF', () => {
  const cov = boot.slice(boot.indexOf('function navigatorIslandCoverage'), boot.indexOf('function navigatorPublishedCovers'));
  assert.ok(cov.includes('params.fromMs < fromMs'));
  assert.ok(cov.includes('params.toMs > toMs'));
});

test('extraHydrateHistory packs before append and append reschedules pack', () => {
  const hyd = ws.slice(ws.indexOf('async function extraHydrateHistory'), ws.indexOf('async function extraAppendOneTowardLive'));
  const packAt = hyd.indexOf('packNavigatorsForSlot');
  const appendAt = hyd.indexOf('extraAppendOneTowardLive');
  assert.ok(packAt >= 0 && appendAt > packAt);
  const page = ws.slice(ws.indexOf('async function pageExtraHistory'), ws.indexOf('async function extraContinueRightPending'));
  assert.ok(page.includes('scheduleNavigatorPackForSlot'));
  assert.ok(!page.includes('invalidateNavigatorSlot'));
});

test('microscope / extra HISTORY pack that slot window after store bind', () => {
  const hist = ws.slice(ws.indexOf('async function enterStarHistory'), ws.indexOf('async function hydrate'));
  assert.ok(hist.includes('window.syncWorkspaceNavigatorDemand'));
  assert.ok(hist.includes('window.packNavigatorsForSlot(id, { force: true })'));
  assert.ok(hist.indexOf('bindSlotStore') < hist.indexOf('packNavigatorsForSlot'));
  const seek = boot.slice(boot.indexOf('window.seekHistoryIsland'), boot.indexOf('function safeInit'));
  assert.ok(seek.includes("intent: 'HISTORY'"));
  const load = boot.slice(boot.indexOf('async function loadDashboard'), boot.indexOf('window.seekHistoryIsland'));
  assert.ok(load.includes('await packLiveNavigatorsForIsland({ force: true })'));
  assert.ok(load.includes('await packExtraNavigatorOverlays({ force: true })'));
});

test('READY-EMPTY clears only inside [fromMs, toMs]', () => {
  const fromMs = 1_700_000_060_000;
  const toMs = 1_700_000_120_000;
  const prev = pricePack([
    { time1: 1_700_000_000_000, time2: 1_700_000_050_000, y1: 1, y2: 2, interval: '15m' },
    { time1: 1_700_000_070_000, time2: 1_700_000_090_000, y1: 3, y2: 4, interval: '15m' },
    { time1: 1_700_000_130_000, time2: 1_700_000_150_000, y1: 5, y2: 6, interval: '15m' },
  ]);
  const empty = pricePack([]);
  empty.navigators.price.packStatus = 'ready';
  const got = mergeNavigatorCommittedPack(prev, empty, fromMs, toMs, '15m');
  const times = got.navigators.price.lines.map((ln) => ln.time1);
  assert.deepStrictEqual(times, [1_700_000_000_000, 1_700_000_130_000]);
  assert.ok(navigatorLineOutsideMsRange(prev.navigators.price.lines[0], fromMs, toMs));
  assert.ok(!navigatorLineOutsideMsRange(prev.navigators.price.lines[1], fromMs, toMs));
});

test('READY-EMPTY clips a straddling line to the stub outside the pack range', () => {
  const fromMs = 1_700_000_060_000;
  const toMs = 1_700_000_120_000;
  const prev = pricePack([
    { time1: 1_700_000_000_000, time2: 1_700_000_090_000, y1: 0, y2: 90, interval: '15m' },
  ]);
  const empty = pricePack([]);
  empty.navigators.price.packStatus = 'ready';
  const got = mergeNavigatorCommittedPack(prev, empty, fromMs, toMs, '15m');
  assert.strictEqual(got.navigators.price.lines.length, 1);
  assert.strictEqual(got.navigators.price.lines[0].time2, fromMs);
  assert.strictEqual(got.navigators.price.lines[0].time1, 1_700_000_000_000);
});

test('READY pack replaces intersecting geometry and keeps outside', () => {
  const fromMs = 1_700_000_060_000;
  const toMs = 1_700_000_120_000;
  const prev = pricePack([
    { time1: 1_700_000_000_000, time2: 1_700_000_050_000, y1: 1, y2: 2, interval: '1h' },
    { time1: 1_700_000_070_000, time2: 1_700_000_090_000, y1: 3, y2: 4, interval: '1h' },
  ]);
  const next = pricePack([
    { time1: 1_700_000_080_000, time2: 1_700_000_100_000, y1: 9, y2: 10, interval: '1h' },
  ]);
  const got = mergeNavigatorCommittedPack(prev, next, fromMs, toMs, '1h');
  assert.strictEqual(got.navigators.price.lines.length, 2);
  assert.strictEqual(got.navigators.price.lines[0].y1, 1);
  assert.strictEqual(got.navigators.price.lines[1].y1, 9);
});

test('different TF does not merge', () => {
  const prev = pricePack([{ time1: 1, time2: 2, y1: 1, y2: 2, interval: '15m' }]);
  const next = pricePack([{ time1: 10, time2: 20, y1: 3, y2: 4, interval: '1h' }]);
  const got = mergeNavigatorCommittedPack(prev, next, 1, 20, '1h');
  assert.strictEqual(got.navigators.price.lines.length, 1);
  assert.strictEqual(got.navigators.price.lines[0].interval, '1h');
});

test('demand posts again when published left is short or pack is incomplete', () => {
  const cov = { fromMs: 100, toMs: 9000 };
  const posted = { fromMs: 100, toMs: 9000 };
  const shortPub = { fromMs: 4000, toMs: 9000 };
  const fullPub = { fromMs: 100, toMs: 9000 };
  assert.deepStrictEqual(navigatorShouldPostIslandDemand(cov, shortPub, posted, false), cov);
  assert.deepStrictEqual(navigatorShouldPostIslandDemand(cov, fullPub, posted, true), cov);
  assert.strictEqual(navigatorShouldPostIslandDemand(cov, fullPub, posted, false), null);
  const bootFn = boot.slice(boot.indexOf('function navigatorShouldPostIsland'), boot.indexOf('function rememberNavigatorDemandCoverage'));
  assert.ok(bootFn.includes('navigatorShouldPostIslandDemand'));
  assert.ok(bootFn.includes('navigatorIslandIncomplete'));
  const extra = boot.slice(boot.indexOf('async function packNavigatorsForSlot'), boot.indexOf('async function packExtraNavigatorOverlays'));
  assert.ok(extra.includes('navigatorIslandIncomplete[request.tf] = true'));
});

test('full-window READY commit merge replaces bootstrap interval and keeps older output', () => {
  const prev = pricePack([
    { time1: 4000, time2: 5000, y1: 1, y2: 2, interval: '15m' },
  ]);
  const next = pricePack([
    { time1: 10, time2: 80, y1: 3, y2: 4, interval: '15m' },
    { time1: 8000, time2: 8090, y1: 5, y2: 6, interval: '15m' },
  ]);
  const got = mergeNavigatorCommittedPack(prev, next, 1, 9000, '15m');
  const t1 = got.navigators.price.lines.map((ln) => ln.time1);
  assert.ok(t1.includes(10));
  assert.ok(t1.includes(8000));
  assert.ok(!t1.includes(4000));
  const extra = boot.slice(boot.indexOf('async function packNavigatorsForSlot'), boot.indexOf('async function packExtraNavigatorOverlays'));
  assert.ok(extra.includes('navigatorPackCommitMatches'));
  assert.ok(extra.includes('mergeNavigatorCommittedPack'));
});

test('boot commit merges READY without replacing on incomplete', () => {
  const commit = boot.slice(boot.indexOf('function commitLiveNavigatorPack'), boot.indexOf('function navigatorSettingsQuery'));
  assert.ok(commit.includes('mergeNavigatorCommittedPack'));
  assert.ok(commit.includes('if (!payload)'));
  const extra = boot.slice(boot.indexOf('async function packNavigatorsForSlot'), boot.indexOf('async function packExtraNavigatorOverlays'));
  assert.ok(extra.includes('mergeNavigatorCommittedPack'));
  assert.ok(extra.includes('if (!payload)'));
  assert.ok(extra.includes('navigatorIslandIncomplete[request.tf] = true'));
});

console.log('navigator_history_pack_test: ALL PASS');
