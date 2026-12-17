'use strict';

const assert = require('assert');
const { ChartDataStore } = require('./store.js');
const { ColumnarStore } = require('./columnar-store.js');
global.ChartDataStore = ChartDataStore;
const { ChartCompositor } = require('./chart-compositor.js');
const ViewportManager = require('./ui/viewport-manager.js');
const ChartSlot = require('./ui/chart-slot.js');
const Workspace = require('./ui/workspace.js');

global.ChartSlot = ChartSlot;
global.ViewportManager = ViewportManager;
global.ChartCompositor = ChartCompositor;
global.HISTORY_CHUNK_LIMIT = 3000;
global.getIntervalMs = (tf) => (tf === '1h' ? 3_600_000 : 900_000);
global.defaultRsxSettings = () => ({
  length: 14, signal_length: 14, source: 'close', pivot_radius: 5,
  div_lookback: 60, min_price_delta_ratio: 0, min_osc_delta: 0,
});

function wait() {
  return new Promise((r) => setTimeout(r, 20));
}

async function waitUntil(pred, tries = 100) {
  for (let i = 0; i < tries; i++) {
    if (pred()) return true;
    await wait();
  }
  return pred();
}

function monolith(n, startSec, iv) {
  const times = Array.from({ length: n }, (_, i) => startSec + i * iv);
  return {
    times,
    candles: {
      open: times.map(() => 1),
      high: times.map(() => 1),
      low: times.map(() => 1),
      close: times.map(() => 1),
      volume: times.map(() => 1),
    },
    plots: {},
  };
}

function followTipRange(store) {
  return {
    getVisibleLogicalRange() {
      const n = typeof store.barCount === 'function' ? store.barCount() : 0;
      return { from: Math.max(0, n - 80), to: Math.max(2, n - 2) };
    },
  };
}

function installExtra(store, dirties, schedulerExtra) {
  Workspace._resetForTests();
  Workspace._installRuntimeForTests('primary', new ColumnarStore());
  Workspace._installRuntimeForTests('slot-2', store, {
    markDirty: (i) => { dirties.push(i); },
    ...(schedulerExtra || {}),
  });
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
}

async function test(name, fn) {
  await fn();
  console.log('ok', name);
}

(async () => {
  const iv = 3600;
  const liveStart = 1_800_000_000;
  const histStart = 1_700_000_000;

  await test('extra prepends two 3000-bar chunks on the same store', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const first = store.firstTimeSec();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        const end = Number(opts.endTimeSec);
        return monolith(3000, end - 3000 * iv, iv);
      },
    };
    installExtra(store, dirties);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[0].limit, 3000);
    assert.strictEqual(calls[0].endTimeSec, first);
    assert.ok(store.barCount() > 3000);
    assert.ok(store.barCount() <= 9000);
    assert.ok(store.invariantOk());
    assert.ok(dirties.every((d) => d.edge === 'left' && d.mode === 'prepend'));
    assert.ok(dirties[0].viewportAnchor);
  });

  await test('extra appends two 3000-bar chunks toward now', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'live' });
    const tip0 = store.lastTimeSec();
    const n0 = store.barCount();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        const end = Number(opts.endTimeSec);
        return monolith(3000, end - 2999 * iv, iv);
      },
    };
    installExtra(store, dirties);
    global.ChartAdapter = followTipRange(store);
    const range = { from: n0 - 80, to: n0 - 2 };
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', range), true);
    const nowSec = Math.floor(Date.now() / 1000);
    assert.ok(await waitUntil(() => store.lastTimeSec() >= nowSec - iv));
    assert.ok(calls.length >= 2);
    assert.ok(calls[0].endTimeSec > tip0);
    assert.strictEqual(calls[0].limit, 3000);
    assert.ok(store.lastTimeSec() > tip0);
    const nLive = store.barCount();
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', { from: nLive - 80, to: nLive - 2 }),
      false,
      'continuation stops at LIVE',
    );
    assert.ok(store.invariantOk());
    assert.ok(dirties.some((d) => d.edge === 'right'));
    assert.ok(dirties.filter((d) => d.edge === 'right')[0].viewportAnchor);
    delete global.ChartAdapter;
  });

  await test('left EOF does not disable right paging', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'live' });
    const n0 = store.barCount();
    global.API = {
      fetchColumnarHistory: async (opts) => {
        if (Number(opts.endTimeSec) <= store.firstTimeSec()) return { noData: true };
        return monolith(40, store.lastTimeSec() + iv, iv);
      },
    };
    installExtra(store, dirties);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), false);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }), true);
    assert.ok(await waitUntil(() => dirties.some((d) => d && d.edge === 'right')));
    assert.ok(dirties.some((d) => d.edge === 'right'));
    assert.ok(store.invariantOk());
  });

  await test('right EOF does not disable left paging', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const first = store.firstTimeSec();
    const n0 = store.barCount();
    global.API = {
      fetchColumnarHistory: async (opts) => {
        if (Number(opts.endTimeSec) > first) return { noData: true };
        return monolith(40, first - 40 * iv, iv);
      },
    };
    installExtra(store, dirties);
    const right = Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 });
    if (right) await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.ok(dirties.some((d) => d.edge === 'left'));
    assert.ok(store.invariantOk());
  });

  await test('HISTORY right extend keeps history store and skips live ticks', async () => {
    const dirties = [];
    const live = new ColumnarStore();
    live.replaceMonolith(monolith(100, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const island = new ColumnarStore();
    island.setTfInterval(iv);
    island.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'history' });
    const n0 = island.barCount();
    let ticks = 0;
    const origAppend = island.appendTick.bind(island);
    island.appendTick = function (tick) {
      ticks += 1;
      return origAppend(tick);
    };
    global.API = {
      fetchColumnarHistory: async (opts) => {
        assert.strictEqual(opts.includeForming, false);
        return monolith(40, island.lastTimeSec() + iv, iv);
      },
    };
    Workspace._resetForTests();
    Workspace._installRuntimeForTests('primary', live);
    Workspace._installRuntimeForTests('slot-2', island, {
      markDirty: (i) => dirties.push(i),
      historyStore: island,
    });
    ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
    const rtStore = Workspace.storeFor('slot-2');
    assert.strictEqual(rtStore.windowMode, 'history');
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }), true);
    await wait();
    assert.strictEqual(Workspace.storeFor('slot-2'), island);
    assert.strictEqual(island.windowMode, 'history');
    assert.notStrictEqual(Workspace.storeFor('slot-2'), live);
    Workspace.routeTick({ timeframe: '1h', time: Date.now(), open: 1, high: 1, low: 1, close: 1, volume: 1 });
    assert.strictEqual(ticks, 0);
    assert.ok(island.invariantOk());
  });

  await test('left prepend capture uses pre-merge visible times', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const times = store.timesSec();
    const view = { from: 50, to: 200 };
    global.ChartAdapter = { getVisibleLogicalRange: () => view };
    global.API = {
      fetchColumnarHistory: async (opts) => monolith(3000, Number(opts.endTimeSec) - 3000 * iv, iv),
    };
    installExtra(store, dirties);
    const wantLeft = ChartDataStore.secToMs(times[50]);
    const wantRight = ChartDataStore.secToMs(times[200]);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    const anchor = dirties[0] && dirties[0].viewportAnchor;
    assert.ok(anchor);
    assert.strictEqual(anchor.anchorTimeMs, wantLeft);
    assert.strictEqual(anchor.rightTimeMs, wantRight);
    delete global.ChartAdapter;
  });

  await test('right append capture uses pre-merge visible times', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'live' });
    const n0 = store.barCount();
    const times = store.timesSec();
    const view = { from: n0 - 80, to: n0 - 2 };
    global.ChartAdapter = { getVisibleLogicalRange: () => view };
    global.API = {
      fetchColumnarHistory: async (opts) => monolith(40, store.lastTimeSec() + iv, iv),
    };
    installExtra(store, dirties);
    const wantLeft = ChartDataStore.secToMs(times[n0 - 80]);
    const wantRight = ChartDataStore.secToMs(times[n0 - 2]);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', view), true);
    await wait();
    const anchor = dirties.filter((d) => d.edge === 'right')[0].viewportAnchor;
    assert.strictEqual(anchor.anchorTimeMs, wantLeft);
    assert.strictEqual(anchor.rightTimeMs, wantRight);
    delete global.ChartAdapter;
  });

  await test('restore callback does not request a duplicate chunk; later scroll does', async () => {
    const dirties = [];
    let releaseIdle = null;
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(3000, Number(opts.endTimeSec) - 3000 * iv, iv);
      },
    };
    installExtra(store, dirties, {
      whenIdle: (cb) => { releaseIdle = cb; },
    });
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), false);
    releaseIdle();
    await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(calls.length, 2);
  });

  await test('separate extra slots page independently', async () => {
    const dirtiesA = [];
    const dirtiesB = [];
    let holdA = null;
    const a = new ColumnarStore();
    const b = new ColumnarStore();
    a.setTfInterval(iv);
    b.setTfInterval(iv);
    a.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    b.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(40, Number(opts.endTimeSec) - 40 * iv, iv);
      },
    };
    Workspace._resetForTests();
    Workspace._installRuntimeForTests('primary', new ColumnarStore());
    Workspace._installRuntimeForTests('slot-2', a, {
      markDirty: (i) => dirtiesA.push(i),
      whenIdle: (cb) => { holdA = cb; },
    });
    Workspace._installRuntimeForTests('slot-3', b, {
      markDirty: (i) => dirtiesB.push(i),
    });
    ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
    ChartSlot.ensure('slot-3', { symbol: 'BTCUSDT', timeframe: '15m' });
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-3', { from: 8, to: 180 }), true);
    await wait();
    assert.ok(calls.length >= 2);
    holdA();
  });

  await test('LIVE extra: live-edge no-op then left-prune then right chunk loads', async () => {
    const dirties = [];
    const nowSec = Math.floor(Date.now() / 1000);
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, nowSec - 2998 * iv, iv), {
      commitPaired: true,
      windowMode: 'live',
    });
    const liveTip = store.lastTimeSec();
    assert.ok(liveTip >= nowSec);
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push({ ...opts });
        const end = Number(opts.endTimeSec);
        return monolith(3000, end - 2999 * iv, iv);
      },
    };
    installExtra(store, dirties);
    const n0 = store.barCount();
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }),
      false,
      'already at LIVE: no right fetch and no exhaustion latch',
    );
    assert.strictEqual(calls.length, 0);
    for (let i = 0; i < 3; i++) {
      assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
      await wait();
    }
    assert.ok(store.lastTimeSec() < liveTip, 'left prepend must prune newest');
    const n1 = store.barCount();
    const right = Workspace.noteHistoryNav('slot-2', { from: n1 - 80, to: n1 - 2 });
    assert.strictEqual(right, true);
    await wait();
    assert.ok(calls.some((c) => Number(c.endTimeSec) > store.firstTimeSec()));
    assert.ok(store.lastTimeSec() > store.firstTimeSec());
    assert.ok(dirties.some((d) => d && d.edge === 'right'));
    assert.ok(store.invariantOk());
  });

  await test('LIVE extra: multi-chunk right continuation after left-side pruning', async () => {
    const dirties = [];
    const nowSec = Math.floor(Date.now() / 1000);
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, nowSec - 2998 * iv, iv), {
      commitPaired: true,
      windowMode: 'live',
    });
    const liveTip = store.lastTimeSec();
    let inflight = 0;
    let maxInflight = 0;
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        inflight += 1;
        maxInflight = Math.max(maxInflight, inflight);
        calls.push({ ...opts });
        const end = Number(opts.endTimeSec);
        inflight -= 1;
        return monolith(3000, end - 2999 * iv, iv);
      },
    };
    installExtra(store, dirties);
    global.ChartAdapter = followTipRange(store);
    for (let i = 0; i < 5; i++) {
      assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
      await wait();
    }
    assert.ok(store.lastTimeSec() < liveTip - 4000 * iv, 'several newest chunks pruned');
    const n1 = store.barCount();
    const view = { from: n1 - 80, to: n1 - 2 };
    const rightCallsBefore = calls.length;
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', view), true);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', view), false, 'lock blocks overlap');
    assert.ok(await waitUntil(() => store.lastTimeSec() >= liveTip - iv));
    const rightCalls = calls.slice(rightCallsBefore);
    assert.ok(rightCalls.length >= 2, 'pending right intent continues past the first append');
    assert.ok(rightCalls.every((c) => Number(c.endTimeSec) > store.firstTimeSec() - 1));
    assert.ok(dirties.filter((d) => d && d.edge === 'right' && d.viewportAnchor).length >= 2);
    assert.strictEqual(maxInflight, 1, 'no overlapping right fetches');
    const atLive = store.barCount();
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', { from: atLive - 80, to: atLive - 2 }),
      false,
      'stops at LIVE',
    );
    const afterLive = calls.length;
    dirties.length = 0;
    const sched = Workspace.schedulerFor && Workspace.schedulerFor('slot-2');
    if (sched && typeof sched.markDirty === 'function') {
      sched.markDirty({ mode: 'full', viewport: 'restore' });
    }
    await wait();
    assert.strictEqual(calls.length, afterLive, 'paint/restore without userNav does not continue');
    assert.ok(store.invariantOk());
    delete global.ChartAdapter;
  });

  await test('LIVE pending stops when post-restore viewport leaves the right runway', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'live' });
    const n0 = store.barCount();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(40, store.lastTimeSec() + iv, iv);
      },
    };
    installExtra(store, dirties);
    global.ChartAdapter = { getVisibleLogicalRange: () => ({ from: 8, to: 180 }) };
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }), true);
    await waitUntil(() => calls.length >= 1);
    await wait();
    const afterFirst = calls.length;
    await wait();
    assert.strictEqual(calls.length, afterFirst, 'must not continue off the right runway');
    delete global.ChartAdapter;
  });

  await test('LIVE pending stops when post-restore viewport is not navigable', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'live' });
    const n0 = store.barCount();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(40, store.lastTimeSec() + iv, iv);
      },
    };
    installExtra(store, dirties);
    global.ChartAdapter = { getVisibleLogicalRange: () => ({ from: 0, to: 1 }) };
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }), true);
    await waitUntil(() => calls.length >= 1);
    await wait();
    const afterFirst = calls.length;
    await wait();
    assert.strictEqual(calls.length, afterFirst, 'failed/non-navigable restore must stop pending');
    delete global.ChartAdapter;
  });

  await test('HISTORY remains one right chunk per user navigation', async () => {
    const dirties = [];
    const live = new ColumnarStore();
    live.replaceMonolith(monolith(100, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    const island = new ColumnarStore();
    island.setTfInterval(iv);
    island.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'history' });
    const n0 = island.barCount();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(40, island.lastTimeSec() + iv, iv);
      },
    };
    Workspace._resetForTests();
    Workspace._installRuntimeForTests('primary', live);
    Workspace._installRuntimeForTests('slot-2', island, {
      markDirty: (i) => dirties.push(i),
      historyStore: island,
    });
    ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
    global.ChartAdapter = followTipRange(island);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }), true);
    await wait();
    assert.strictEqual(calls.length, 1);
    await wait();
    assert.strictEqual(calls.length, 1, 'HISTORY must not auto-continue');
    delete global.ChartAdapter;
  });

  await test('right overlap added=0 does not latch EOF; later nav can append', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'history' });
    const tip0 = store.lastTimeSec();
    const n0 = store.barCount();
    const view = { from: n0 - 80, to: n0 - 2 };
    let n = 0;
    global.API = {
      fetchColumnarHistory: async (opts) => {
        n += 1;
        if (n === 1) {
          const times = store.timesSec().slice();
          return {
            times,
            candles: {
              open: times.map(() => 1),
              high: times.map(() => 1),
              low: times.map(() => 1),
              close: times.map(() => 1),
              volume: times.map(() => 1),
            },
            plots: {},
          };
        }
        return monolith(40, tip0 + iv, iv);
      },
    };
    installExtra(store, dirties);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', view), true);
    await wait();
    assert.strictEqual(n, 1);
    assert.strictEqual(store.lastTimeSec(), tip0);
    assert.strictEqual(store.barCount(), n0);
    const n1 = store.barCount();
    const view2 = { from: n1 - 80, to: n1 - 2 };
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', view2),
      true,
      'zero-progress must not set historyHasNewer false',
    );
    await wait();
    assert.ok(n >= 2, 'later userNav must fetch again');
    assert.ok(store.lastTimeSec() > tip0);
    assert.ok(dirties.some((d) => d && d.edge === 'right'));
  });

  await test('collapsed tip range does not right-page; later wide view still can', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, histStart, iv), { commitPaired: true, windowMode: 'history' });
    const n0 = store.barCount();
    const tip0 = store.lastTimeSec();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        return monolith(40, tip0 + iv, iv);
      },
    };
    installExtra(store, dirties);
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', { from: n0 - 1.2, to: n0 - 0.1 }),
      false,
      'one-candle collapse near tip is not a right-page',
    );
    assert.strictEqual(calls.length, 0);
    assert.strictEqual(
      Workspace.noteHistoryNav('slot-2', { from: n0 - 80, to: n0 - 2 }),
      true,
      'legitimate right-edge view still pages',
    );
    await wait();
    assert.ok(calls.length >= 1);
    assert.ok(dirties.some((d) => d && d.edge === 'right'));
  });

  await test('fetch failure releases the paging lock', async () => {
    const dirties = [];
    const store = new ColumnarStore();
    store.setTfInterval(iv);
    store.replaceMonolith(monolith(3000, liveStart, iv), { commitPaired: true, windowMode: 'live' });
    let n = 0;
    global.API = {
      fetchColumnarHistory: async (opts) => {
        n += 1;
        if (n === 1) throw new Error('net');
        return monolith(40, Number(opts.endTimeSec) - 40 * iv, iv);
      },
    };
    installExtra(store, dirties);
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
    await wait();
    assert.strictEqual(n, 2);
  });

  console.log('extra_history_paging_test ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
