'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ChartSlot = require('./ui/chart-slot.js');
const Workspace = require('./ui/workspace.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

async function test(name, fn) {
  await fn();
  console.log('ok', name);
}

global.ChartSlot = ChartSlot;
global.HISTORY_CHUNK_LIMIT = 3000;
global.defaultRsxSettings = () => ({
  length: 14, signal_length: 14, source: 'close', pivot_radius: 5,
  div_lookback: 60, min_price_delta_ratio: 0, min_osc_delta: 0,
});

(async () => {
await test('extra TimeCamera user commits are not dropped at primary', () => {
  const core = read('chart-core.js');
  const bind = core.slice(core.indexOf('function bindTimeCamera'), core.indexOf('function subscribePaneTimeProposals'));
  assert.ok(!bind.includes("id === PRIMARY && typeof _onUserViewCommit"));
  assert.ok(bind.includes('_onUserViewCommit(range, id)'));
});

await test('boot routes extra slot VIEW to Workspace.noteHistoryNav', () => {
  const boot = read('boot.js');
  assert.ok(boot.includes('Workspace.noteHistoryNav'));
  assert.ok(boot.includes("id === 'primary' || id === 'live'"));
  assert.ok(boot.includes('scheduleHistoryLoad(range)'));
});

await test('shared MarketKey does not double-fetch on extra pan', () => {
  Workspace._resetForTests();
  const shared = {
    firstTimeSec: () => 1000,
    prependMonolith: () => { throw new Error('must not prepend shared store'); },
  };
  Workspace._installRuntimeForTests('primary', shared);
  Workspace._installRuntimeForTests('slot-2', shared);
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 10, to: 200 }), false);
});

await test('left pan on extra TF fetches that TF and prepends that store', async () => {
  Workspace._resetForTests();
  const calls = [];
  const dirties = [];
  global.API = {
    fetchColumnarHistory: async (opts) => {
      calls.push(opts);
      return { times: [1, 2, 3] };
    },
  };
  const extra = {
    firstTimeSec: () => 1_700_000_000,
    snapshot: () => ({ times: [1_700_000_000, 1_700_003_600] }),
    prependMonolith: (data) => {
      extra.pre = data;
      return { added: 40 };
    },
  };
  Workspace._installRuntimeForTests('primary', {
    firstTimeSec: () => 9,
    prependMonolith: () => { throw new Error('primary store'); },
  });
  Workspace._installRuntimeForTests('slot-2', extra, { markDirty: (i) => dirties.push(i) });
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 8, to: 180 }), true);
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].tf, '1h');
  assert.strictEqual(calls[0].endTimeSec, 1_700_000_000);
  assert.strictEqual(calls[0].symbol, 'BTCUSDT');
  assert.ok(calls[0].rsxSettings);
  assert.strictEqual(extra.pre.times.length, 3);
  assert.strictEqual(dirties.length, 1);
  assert.strictEqual(dirties[0].mode, 'prepend');
  assert.strictEqual(dirties[0].addedBars, 40);
  assert.strictEqual(dirties[0].edge, 'left');
});

await test('far-from-left extra pan does not fetch', () => {
  Workspace._resetForTests();
  let fetched = 0;
  global.API = { fetchColumnarHistory: async () => { fetched += 1; return {}; } };
  const extra = { firstTimeSec: () => 100, prependMonolith: () => ({ added: 1 }) };
  Workspace._installRuntimeForTests('primary', { firstTimeSec: () => 1 });
  Workspace._installRuntimeForTests('slot-2', extra, { markDirty() {} });
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  assert.strictEqual(Workspace.noteHistoryNav('slot-2', { from: 400, to: 800 }), false);
  assert.strictEqual(fetched, 0);
});

await test('m4 does not use fitContent', () => {
  const ws = read('ui/workspace.js');
  const nav = ws.slice(ws.indexOf('function extraCloneLogicalRange'), ws.indexOf('async function hydrate'));
  assert.ok(nav.includes('prependMonolith'));
  assert.ok(nav.includes('appendMonolith'));
  assert.ok(nav.includes('historyHasNewer'));
  assert.ok(nav.includes('extraCaptureViewportAtMerge'));
  assert.ok(nav.includes('waitExtraPagingSettled'));
  assert.ok(nav.includes('getVisibleLogicalRange'));
  assert.ok(!nav.includes('fitContent'));
  assert.ok(!nav.includes('HydrationOrchestrator'));
});
console.log('mtf_m4_history_nav_test ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
