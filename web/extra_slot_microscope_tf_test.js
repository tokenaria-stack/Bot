/**
 * EXTRA SLOT MICROSCOPE V1 — TIMEFRAME TRANSITIONS.
 * Run: node web/extra_slot_microscope_tf_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
const { ColumnarStore } = require('./columnar-store.js');
const ViewportManager = require('./ui/viewport-manager.js');
const TimeCamera = require('./ui/time-camera.js');
const ChartSlot = require('./ui/chart-slot.js');
const MarketStore = require('./ui/market-store.js');
const Workspace = require('./ui/workspace.js');

global.ChartDataStore = ChartDataStore;
global.ColumnarStore = ColumnarStore;
global.ViewportManager = ViewportManager;
global.TimeCamera = TimeCamera;
global.ChartSlot = ChartSlot;
global.MarketStore = MarketStore;
global.HISTORY_CHUNK_LIMIT = 3000;
global.getIntervalMs = (tf) => {
  if (tf === '4h') return 14_400_000;
  if (tf === '1h') return 3_600_000;
  if (tf === '15m') return 900_000;
  return 60_000;
};
global.defaultRsxSettings = () => ({
  length: 14, signal_length: 14, source: 'close', pivot_radius: 5,
  div_lookback: 60, min_price_delta_ratio: 0, min_osc_delta: 0,
});
global.requestAnimationFrame = (cb) => { cb(); };

const T0 = 1_586_048_400;
const wsSrc = fs.readFileSync(path.join(__dirname, 'ui/workspace.js'), 'utf8');

function intervalSec(tf) {
  return Math.floor(global.getIntervalMs(tf) / 1000);
}

function monolith(n, startSec, iv) {
  const times = Array.from({ length: n }, (_, i) => startSec + i * iv);
  const ones = times.map(() => 1);
  return {
    times,
    candles: { open: ones, high: ones, low: ones, close: ones, volume: ones },
    plots: {},
  };
}

function test(name, fn) {
  fn();
  console.log('OK', name);
}

async function testAsync(name, fn) {
  await fn();
  console.log('OK', name);
}

function seedCam(slotId, from, to) {
  const cam = TimeCamera.for(slotId);
  cam.bind({ applyCommitted: () => {} });
  cam.commit({ visibleRange: { from, to }, sourceHostId: 'system' }, { force: true });
  return cam;
}

function setupHistoryExtra(dirties) {
  ChartSlot._resetForTests();
  MarketStore._resetForTests();
  Workspace._resetForTests();
  TimeCamera._resetRegistryForTests();
  ChartSlot.init({ timeframe: '15m', symbol: 'BTCUSDT' });
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  global.ChartAdapter = { resizeSlot() {} };

  const primary = new ColumnarStore();
  primary.setTfInterval(900);
  primary.replaceMonolith(monolith(400, T0, 900), { commitPaired: true, windowMode: 'live' });
  MarketStore.register('BTCUSDT', '15m', primary);
  Workspace.adoptPrimary(primary, {}, { markDirty() {} });
  seedCam('primary', 10, 80);

  const extra = new ColumnarStore();
  extra.setTfInterval(3600);
  extra.replaceMonolith(monolith(3000, T0, 3600), { commitPaired: true, windowMode: 'live' });
  MarketStore.register('BTCUSDT', '1h', extra);
  Workspace._installRuntimeForTests('slot-2', extra, {
    markDirty: (i) => { dirties.push(i); },
  });
  seedCam('slot-2', 50, 200);
  return { primary, extra };
}

test('setSlotTimeframe HISTORY path is camera-behind-live, not windowMode', () => {
  const fn = wsSrc.slice(
    wsSrc.indexOf('async function setSlotTimeframe'),
    wsSrc.indexOf('function setCols'),
  );
  assert.ok(fn.includes('extraSlotBehindLive'));
  assert.ok(fn.includes('extraCaptureSlotView'));
  assert.ok(fn.includes('extraHydrateHistory'));
  assert.ok(fn.includes('keepSource: true'));
  assert.ok(!fn.includes('windowMode'));
  assert.ok(!fn.includes('decisionAt'));
  assert.ok(!fn.includes('seekHistoryIsland'));
  assert.ok(!fn.includes('loadDashboard'));
});

(async () => {
  await testAsync('HISTORY 1h → 4h preserves market-time center and does not LIVE-hydrate', async () => {
    const dirties = [];
    const { extra, primary } = setupHistoryExtra(dirties);
    const times = extra.timesSec();
    const centerMs = times[125] * 1000;
    const primaryRange = TimeCamera.for('primary').getCanonicalVisibleRange();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        const iv = intervalSec(opts.tf);
        const end = Number(opts.endTimeSec);
        const limit = Number(opts.limit) || 3000;
        return monolith(limit, end - (limit - 1) * iv, iv);
      },
    };
    const tf = await Workspace.setSlotTimeframe('slot-2', '4h');
    assert.strictEqual(tf, '4h');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].tf, '4h');
    assert.strictEqual(calls[0].includeForming, false);
    const nowSec = Math.floor(Date.now() / 1000);
    assert.ok(Number(calls[0].endTimeSec) < nowSec - 365 * 24 * 3600, 'HISTORY fetch must not end at live now');
    const island = Workspace.storeFor('slot-2');
    assert.ok(island);
    assert.notStrictEqual(island, extra);
    assert.notStrictEqual(island, primary);
    assert.strictEqual(MarketStore.peek('BTCUSDT', '1h'), extra, 'keepSource must leave 1h registry store');
    const first = island.firstTimeSec() * 1000;
    const last = island.lastTimeSec() * 1000;
    assert.ok(centerMs >= first && centerMs <= last, 'island must cover captured center');
    const restore = dirties.find((d) => d && d.viewport === 'restore');
    assert.ok(restore, 'HISTORY switch restores viewport');
    assert.strictEqual(restore.anchor.intent, 'HISTORY');
    assert.strictEqual(restore.anchor.centerTimeMs, centerMs);
    assert.ok(!dirties.some((d) => d && d.viewport === 'fresh'));
    const afterP = TimeCamera.for('primary').getCanonicalVisibleRange();
    assert.strictEqual(afterP.from, primaryRange.from);
    assert.strictEqual(afterP.to, primaryRange.to);
    assert.strictEqual(primary.barCount(), 400);
  });

  await testAsync('HISTORY 4h → 15m uses an isolated store; primary 15m unchanged', async () => {
    const dirties = [];
    const { extra, primary } = setupHistoryExtra(dirties);
    const primaryTimes = primary.timesSec().slice();
    const primaryRange = TimeCamera.for('primary').getCanonicalVisibleRange();
    global.API = {
      fetchColumnarHistory: async (opts) => {
        const iv = intervalSec(opts.tf);
        const end = Number(opts.endTimeSec);
        const limit = Number(opts.limit) || 3000;
        return monolith(limit, end - (limit - 1) * iv, iv);
      },
    };
    const centerMs = extra.timesSec()[125] * 1000;
    await Workspace.setSlotTimeframe('slot-2', '4h');
    const after4h = Workspace.storeFor('slot-2');
    const t4 = after4h.timesSec();
    let idx = 0;
    for (let i = 0; i < t4.length; i++) {
      if (t4[i] * 1000 <= centerMs) idx = i;
    }
    seedCam('slot-2', idx - 75, idx + 75);
    dirties.length = 0;
    await Workspace.setSlotTimeframe('slot-2', '15m');
    assert.strictEqual(ChartSlot.timeframe('slot-2'), '15m');
    const island = Workspace.storeFor('slot-2');
    assert.notStrictEqual(island, MarketStore.peek('BTCUSDT', '15m'));
    assert.notStrictEqual(island, primary);
    assert.strictEqual(MarketStore.peek('BTCUSDT', '15m'), primary);
    assert.deepStrictEqual(primary.timesSec(), primaryTimes);
    const afterP = TimeCamera.for('primary').getCanonicalVisibleRange();
    assert.strictEqual(afterP.from, primaryRange.from);
    assert.strictEqual(afterP.to, primaryRange.to);
    assert.ok(centerMs >= island.firstTimeSec() * 1000);
    assert.ok(centerMs <= island.lastTimeSec() * 1000);
    assert.ok(dirties.some((d) => d && d.viewport === 'restore' && d.anchor && d.anchor.intent === 'HISTORY'));
  });

  await testAsync('LIVE extra TF switch still FreshLive hydrates', async () => {
    ChartSlot._resetForTests();
    MarketStore._resetForTests();
    Workspace._resetForTests();
    TimeCamera._resetRegistryForTests();
    ChartSlot.init({ timeframe: '15m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
    global.ChartAdapter = { resizeSlot() {} };
    const nowSec = Math.floor(Date.now() / 1000);
    const extra = new ColumnarStore();
    extra.setTfInterval(3600);
    extra.replaceMonolith(monolith(200, nowSec - 199 * 3600, 3600), {
      commitPaired: true,
      windowMode: 'live',
    });
    MarketStore.register('BTCUSDT', '1h', extra);
    const dirties = [];
    Workspace._installRuntimeForTests('slot-2', extra, {
      markDirty: (i) => { dirties.push(i); },
    });
    seedCam('slot-2', 180, 199);
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        const iv = intervalSec(opts.tf);
        const end = Number(opts.endTimeSec);
        return monolith(200, end - 199 * iv, iv);
      },
    };
    await Workspace.setSlotTimeframe('slot-2', '4h');
    assert.strictEqual(ChartSlot.timeframe('slot-2'), '4h');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].tf, '4h');
    assert.strictEqual(calls[0].includeForming, true);
    assert.ok(Math.abs(Number(calls[0].endTimeSec) - nowSec) < 5);
    assert.ok(dirties.some((d) => d && d.viewport === 'fresh'));
    assert.strictEqual(Workspace.storeFor('slot-2'), MarketStore.get('BTCUSDT', '4h'));
  });

  await testAsync('explicit hydrate Return-to-LIVE rebinds the LIVE registry store', async () => {
    const dirties = [];
    setupHistoryExtra(dirties);
    global.API = {
      fetchColumnarHistory: async (opts) => {
        const iv = intervalSec(opts.tf);
        const end = Number(opts.endTimeSec);
        const limit = Number(opts.limit) || 3000;
        return monolith(limit, end - (limit - 1) * iv, iv);
      },
    };
    await Workspace.setSlotTimeframe('slot-2', '4h');
    const island = Workspace.storeFor('slot-2');
    const live4h = MarketStore.get('BTCUSDT', '4h');
    assert.notStrictEqual(island, live4h);
    dirties.length = 0;
    const ok = await Workspace.hydrate('slot-2', { paint: true });
    assert.strictEqual(ok, true);
    assert.strictEqual(Workspace.storeFor('slot-2'), live4h);
    assert.ok(dirties.some((d) => d && d.viewport === 'fresh'));
  });

  await testAsync('failed HISTORY fetch keeps the old TF and store', async () => {
    const dirties = [];
    const { extra } = setupHistoryExtra(dirties);
    global.API = {
      fetchColumnarHistory: async () => ({ noData: true }),
    };
    const tf = await Workspace.setSlotTimeframe('slot-2', '4h');
    assert.strictEqual(tf, '1h');
    assert.strictEqual(Workspace.storeFor('slot-2'), extra);
    assert.strictEqual(ChartSlot.timeframe('slot-2'), '1h');
    assert.ok(!dirties.some((d) => d && d.viewport === 'fresh'));
  });

  console.log('extra_slot_microscope_tf_test: ALL PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
