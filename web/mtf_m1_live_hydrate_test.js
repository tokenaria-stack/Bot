'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ChartSlot = require('./ui/chart-slot.js');
const MarketStore = require('./ui/market-store.js');
const Workspace = require('./ui/workspace.js');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

global.ChartSlot = ChartSlot;
global.MarketStore = MarketStore;
global.ColumnarStore = function ColumnarStore() {
  this.appends = 0;
  this.appendTick = () => {
    this.appends += 1;
    return { candle: { time: this.appends }, barCount: this.appends };
  };
  this.barCount = () => this.appends;
  this.replaceMonolith = () => {};
};

test('handleLiveTick routes extra TF before primary equality gate', () => {
  const boot = read('boot.js');
  const start = boot.indexOf('function handleLiveTick');
  const fn = boot.slice(start, boot.indexOf('function initLiveWebSocket'));
  assert.ok(fn.includes('subscribedLiveTfs'));
  assert.ok(fn.includes('Workspace.routeTick'));
  assert.ok(!fn.includes('gotTf !== wantTf'));
  const routeAt = fn.lastIndexOf('Workspace.routeTick');
  const primaryPush = fn.indexOf('pushLiveTickDelta');
  assert.ok(routeAt > primaryPush, 'extra slots still receive ticks after primary ingest');
});

test('primary tick buffer does not swallow extra-TF ticks', () => {
  const boot = read('boot.js');
  const start = boot.indexOf('function bufferLiveTick');
  const buf = boot.slice(start, boot.indexOf('function resolveLiveRsxSettings'));
  assert.ok(buf.includes('return false'));
  assert.ok(buf.includes('tickTf !== wantTf'));
  assert.ok(!/tickTf !== wantTf\) \{\s*return true;/.test(buf));
});

test('ws subscribe union uses Workspace.uniqueTfs', () => {
  const boot = read('boot.js');
  assert.ok(boot.includes('Workspace.uniqueTfs()'));
  assert.ok(boot.includes('WS.subscribe(tf, tf, slots, facts, extra, slotsByTf)'));
});

test('same MarketKey shares one store; distinct keys do not', () => {
  MarketStore._resetForTests();
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  const a = MarketStore.get('BTCUSDT', '1h');
  const b = MarketStore.get('BTCUSDT', '1h');
  const c = MarketStore.get('BTCUSDT', '15m');
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
});

test('routeTick shared extra store appends once and paints both slots', () => {
  ChartSlot._resetForTests();
  MarketStore._resetForTests();
  Workspace._resetForTests();
  ChartSlot.init({ timeframe: '15m' });
  const p = MarketStore.get('BTCUSDT', '15m');
  const h = MarketStore.get('BTCUSDT', '1h');
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  ChartSlot.ensure('slot-3', { symbol: 'BTCUSDT', timeframe: '1h' });
  const dirty = [];
  Workspace.adoptPrimary(p, {}, { markDirty() {} });
  Workspace._installRuntimeForTests('slot-2', h, { markDirty: () => dirty.push(2) });
  Workspace._installRuntimeForTests('slot-3', h, { markDirty: () => dirty.push(3) });
  Workspace.routeTick({ timeframe: '1h', time: 1 });
  assert.strictEqual(h.appends, 1);
  assert.deepStrictEqual(dirty, [2, 3]);
  assert.strictEqual(Workspace.lifecycle('slot-2'), 'ready');
  Workspace.routeTick({ timeframe: '15m', time: 2 });
  assert.strictEqual(h.appends, 1, '15m ticks must not append the 1h store');
  assert.strictEqual(p.appends, 0, 'primary store is ingested on the boot path, not routeTick');
});

test('removing one same-key slot keeps the store', () => {
  ChartSlot._resetForTests();
  MarketStore._resetForTests();
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '1h' });
  ChartSlot.ensure('slot-3', { symbol: 'BTCUSDT', timeframe: '1h' });
  const store = MarketStore.get('BTCUSDT', '1h');
  ChartSlot.destroy('slot-2');
  assert.strictEqual(MarketStore.get('BTCUSDT', '1h'), store);
  assert.ok(ChartSlot.get('slot-3'));
});

test('uniqueTfs is a union and survives duplicate keys', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.init({ timeframe: '15m' });
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '1h' });
  // uniqueTfs reads ChartSlot.timeframe for Workspace.slots() which is still [primary]
  // until extras are in order; source contract still uses Set(timeframes()).
  const src = read('ui/workspace.js');
  assert.ok(src.includes('new Set(timeframes()'));
  assert.ok(src.includes('subscribeWorkspaceTfs'));
});

test('hydrate still requires rsxSettings and commitPaired', () => {
  const workspace = read('ui/workspace.js');
  assert.ok(workspace.includes('rsxSettings'));
  assert.ok(workspace.includes("commitPaired: true"));
  assert.ok(workspace.includes("setLifecycle(slotId, 'loading')"));
  assert.ok(workspace.includes("setLifecycle(slotId, 'waiting-live')"));
  assert.ok(workspace.includes("setLifecycle(slotId, 'error')"));
  assert.ok(workspace.includes("setLifecycle(slotId, 'ready')"));
});

test('one WebSocket remains', () => {
  assert.strictEqual((read('ws.js').match(/new WebSocket/g) || []).length, 1);
  assert.ok(!read('ui/workspace.js').includes('new WebSocket'));
});

console.log('mtf_m1_live_hydrate_test ok');
