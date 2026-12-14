'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const ChartSlot = require('./ui/chart-slot.js');
const MarketStore = require('./ui/market-store.js');
const Workspace = require('./ui/workspace.js');
const TimeCamera = require('./ui/time-camera.js');

global.ChartSlot = ChartSlot;
global.MarketStore = MarketStore;
global.ColumnarStore = function ColumnarStore() {
  this._tf = '';
  this.appendTick = () => ({ candle: { time: 1 }, barCount: 1 });
  this.barCount = () => 1;
};

test('default workspace is one primary slot', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  assert.deepStrictEqual(Workspace.slots(), ['primary']);
  assert.strictEqual(Workspace.cols(), 1);
  assert.strictEqual(Workspace.rows(), 1);
  assert.strictEqual(ChartSlot.resolveId('live'), 'primary');
});

test('slot ids are stable names not indexes', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  ChartSlot.ensure('slot-3', { timeframe: '4h' });
  assert.strictEqual(ChartSlot.get('slot-2').id, 'slot-2');
  assert.notStrictEqual(ChartSlot.get('slot-2').id, '1');
  assert.notStrictEqual(ChartSlot.get('slot-2').id, '1h');
});

test('max 8 slots', () => {
  assert.strictEqual(Workspace.MAX_SLOTS, 8);
});

test('reorder preserves slot identity', () => {
  ChartSlot._resetForTests();
  Workspace._resetForTests();
  ChartSlot.ensure('slot-2', { timeframe: '1h' });
  const a = ChartSlot.get('slot-2');
  ChartSlot.setTimeframe('slot-2', '4h');
  assert.strictEqual(ChartSlot.get('slot-2'), a);
  assert.strictEqual(a.timeframe, '4h');
});

test('MarketStore sharing vs distinct keys', () => {
  MarketStore._resetForTests();
  const a = MarketStore.get('BTCUSDT', '15m');
  const b = MarketStore.get('BTCUSDT', '15m');
  const c = MarketStore.get('BTCUSDT', '1h');
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
});

test('setTimeframe keepSource when another slot still uses old key', () => {
  ChartSlot._resetForTests();
  MarketStore._resetForTests();
  ChartSlot.ensure('slot-2', { symbol: 'BTCUSDT', timeframe: '15m' });
  MarketStore.get('BTCUSDT', '15m');
  ChartSlot.setTimeframe('slot-2', '1h');
  assert.ok(MarketStore.has('BTCUSDT', '15m'));
  assert.ok(MarketStore.has('BTCUSDT', '1h'));
});

test('per-slot TimeCamera isolation', () => {
  const p = TimeCamera.for('primary');
  const s = TimeCamera.for('slot-2');
  assert.notStrictEqual(p, s);
  p.commit({ visibleRange: { from: 0, to: 10 }, sourceHostId: 'system' });
  assert.ok(!s.getCanonical() || !s.getCanonical().visibleRange
    || s.getCanonical().visibleRange.to !== 10
    || s.getCanonical() !== p.getCanonical());
  TimeCamera.destroy('slot-2');
});

test('no second WebSocket constructor in workspace or boot', () => {
  const ws = read('ui/workspace.js');
  const boot = read('boot.js');
  assert.ok(!ws.includes('new WebSocket'));
  assert.ok(!boot.includes('new WebSocket'));
  assert.strictEqual((read('ws.js').match(/new WebSocket/g) || []).length, 1);
});

test('no research population on slots', () => {
  const src = read('ui/workspace.js');
  assert.ok(!src.includes('slot.pass'));
  assert.ok(!src.includes('slot.population'));
  assert.ok(!src.includes('Show Stars'));
});

test('grid cols derive rows', () => {
  Workspace._resetForTests();
  Workspace.setCols(2);
  assert.strictEqual(Workspace.cols(), 2);
  Workspace.setCols(3);
  assert.strictEqual(Workspace.cols(), 3);
  Workspace.setCols(1);
  assert.strictEqual(Workspace.cols(), 1);
});

test('board is a CSS grid scroller, not a flex stack', () => {
  const css = read('style.css');
  assert.ok(!css.includes('.workspace-grid--stack'));
  assert.ok(css.includes('overflow-y: auto'));
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes('gridTemplateRows'));
  assert.ok(ws.includes("classList.remove('workspace-grid--stack')"));
  assert.ok(ws.includes('function beginRowSplit'));
});

test('html has workspace grid and add control, one charts-stack id', () => {
  const html = read('index.html');
  assert.ok(html.includes('id="workspace-grid"'));
  assert.ok(html.includes('workspace-add-slot'));
  assert.ok(html.includes('workspace.js'));
  assert.strictEqual((html.match(/id="charts-stack"/g) || []).length, 1);
  assert.ok(!html.includes('charts-stack-2'));
});

test('Ind menu remains one global menu', () => {
  const html = read('index.html');
  assert.strictEqual((html.match(/id="ind-menu"/g) || []).length, 1);
  assert.ok(!html.includes('ind-menu-2'));
});

const WorkspaceRoster = require('./ui/workspace-roster.js');
const MAPrefs = require('./ui/ma-prefs.js');
const NavigatorPrefs = require('./ui/navigator-prefs.js');
const DrawingController = require('./ui/drawing-controller.js');

function memStore() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

async function asyncTest(name, fn) {
  await fn();
  console.log('ok', name);
}

(async () => {
  await asyncTest('roster validate rejects bad version and missing primary', () => {
    assert.strictEqual(WorkspaceRoster.validate('{"version":2,"order":["primary"],"slots":[]}'), null);
    assert.strictEqual(WorkspaceRoster.validate({ version: 1, order: ['slot-2'], slots: [{ id: 'slot-2', timeframe: '1h' }] }), null);
    assert.strictEqual(WorkspaceRoster.validate('not-json'), null);
    const ok = WorkspaceRoster.validate({
      version: 1,
      order: ['primary', 'slot-2'],
      slots: [
        { id: 'primary', symbol: 'BTCUSDT', timeframe: '15m' },
        { id: 'slot-2', symbol: 'BTCUSDT', timeframe: '1h' },
      ],
      cols: 2,
    }, { timeframes: ['15m', '1h', '4h'] });
    assert.ok(ok);
    assert.deepStrictEqual(ok.order, ['primary', 'slot-2']);
    assert.strictEqual(ok.cols, 2);
  });

  await asyncTest('invalid roster leaves primary-only board', async () => {
    const store = memStore();
    store.setItem(WorkspaceRoster.LS_KEY, '{bad');
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    const did = await Workspace.restoreRoster();
    assert.strictEqual(did, false);
    assert.deepStrictEqual(Workspace.slots(), ['primary']);
  });

  await asyncTest('stable extra ids and seq after restore', async () => {
    const store = memStore();
    store.setItem(WorkspaceRoster.LS_KEY, WorkspaceRoster.serialize({
      version: 1,
      order: ['primary', 'slot-5'],
      slots: [
        { id: 'primary', symbol: 'BTCUSDT', timeframe: '15m' },
        { id: 'slot-5', symbol: 'BTCUSDT', timeframe: '4h' },
      ],
      cols: 1,
    }));
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    assert.strictEqual(await Workspace.restoreRoster(), true);
    assert.deepStrictEqual(Workspace.slots(), ['primary', 'slot-5']);
    assert.strictEqual(ChartSlot.timeframe('slot-5'), '4h');
    const next = await Workspace.add();
    assert.strictEqual(next, 'slot-6');
  });

  await asyncTest('two extras keep distinct timeframes', async () => {
    const store = memStore();
    store.setItem(WorkspaceRoster.LS_KEY, WorkspaceRoster.serialize({
      version: 1,
      order: ['primary', 'slot-2', 'slot-3'],
      slots: [
        { id: 'primary', symbol: 'BTCUSDT', timeframe: '15m' },
        { id: 'slot-2', symbol: 'BTCUSDT', timeframe: '1h' },
        { id: 'slot-3', symbol: 'BTCUSDT', timeframe: '4h' },
      ],
      cols: 2,
    }));
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    assert.strictEqual(await Workspace.restoreRoster(), true);
    assert.deepStrictEqual(Workspace.slots(), ['primary', 'slot-2', 'slot-3']);
    assert.strictEqual(ChartSlot.timeframe('slot-2'), '1h');
    assert.strictEqual(ChartSlot.timeframe('slot-3'), '4h');
    assert.strictEqual(Workspace.cols(), 2);
  });

  await asyncTest('MA Nav and drawing bags reconnect to restored slot-2', async () => {
    const store = memStore();
    MAPrefs.save('slot-2', {
      enabled: true,
      visible: true,
      lines: [{ id: 'ma-1', type: 'ema', length: 9 }],
    }, store);
    NavigatorPrefs.saveSlotPref('slot-2', { enabled: true, hhll: 'Only' }, store);
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    if (typeof DrawingController.setDrawOnAllCharts === 'function') {
      DrawingController.setDrawOnAllCharts(false);
    }
    DrawingController.create('slot-2', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 100, price: 10 }, { time: 200, price: 20 }],
    });
    store.setItem(WorkspaceRoster.LS_KEY, WorkspaceRoster.serialize({
      version: 1,
      order: ['primary', 'slot-2'],
      slots: [
        { id: 'primary', symbol: 'BTCUSDT', timeframe: '15m' },
        { id: 'slot-2', symbol: 'BTCUSDT', timeframe: '1h' },
      ],
      cols: 1,
    }));
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    assert.strictEqual(await Workspace.restoreRoster(), true);
    assert.ok(Workspace.slots().includes('slot-2'));
    assert.strictEqual(MAPrefs.load('slot-2', store).enabled, true);
    assert.strictEqual(NavigatorPrefs.isEnabled('slot-2', store), true);
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    if (typeof DrawingController.setDrawOnAllCharts === 'function') {
      DrawingController.setDrawOnAllCharts(false);
    }
    assert.ok(DrawingController.list('slot-2').length >= 1);
  });

  await asyncTest('maximize and cols round-trip through roster', async () => {
    const store = memStore();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    await Workspace.add({ id: 'slot-2', timeframe: '1h' });
    await Workspace.add({ id: 'slot-3', timeframe: '4h' });
    Workspace.setCols(2);
    assert.strictEqual(Workspace.maximize('slot-2'), true);
    Workspace.persistRoster();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    assert.strictEqual(await Workspace.restoreRoster(), true);
    assert.deepStrictEqual(Workspace.slots(), ['primary', 'slot-2', 'slot-3']);
    assert.strictEqual(Workspace.maximizedSlot(), 'slot-2');
    assert.strictEqual(Workspace.cols(), 2);
    assert.strictEqual(Workspace.restore(), true);
    assert.strictEqual(Workspace.cols(), 2);
  });

  await asyncTest('exitBoard persists primary-only roster', async () => {
    const store = memStore();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    Workspace._setRosterStorage(store);
    await Workspace.add({ id: 'slot-2', timeframe: '1h' });
    assert.ok(JSON.parse(store.getItem(WorkspaceRoster.LS_KEY)).order.includes('slot-2'));
    Workspace.exitBoard();
    const saved = JSON.parse(store.getItem(WorkspaceRoster.LS_KEY));
    assert.deepStrictEqual(saved.order, ['primary']);
    assert.strictEqual(saved.slots.length, 1);
  });

  await asyncTest('restore is after primary loadDashboard in boot, not inside it', () => {
    const boot = read('boot.js');
    const loadFnStart = boot.indexOf('async function loadDashboard');
    const loadFnEnd = boot.indexOf('window.seekHistoryIsland');
    const body = boot.slice(loadFnStart, loadFnEnd > loadFnStart ? loadFnEnd : boot.length);
    assert.ok(!body.includes('restoreRoster'));
    const bootAsync = boot.slice(boot.indexOf('await loadDashboard();'));
    assert.ok(bootAsync.indexOf('restoreRoster') > 0);
    assert.ok(bootAsync.indexOf('restoreRoster') < bootAsync.indexOf('isAppInitialized = true'));
    const ws = read('ui/workspace.js');
    assert.ok(ws.includes('function mountExtra'));
    assert.ok(ws.includes('dashboard_workspace_roster_v1') || read('ui/workspace-roster.js').includes('dashboard_workspace_roster_v1'));
    const route = ws.slice(ws.indexOf('function routeTick'), ws.indexOf('async function restoreRoster'));
    assert.ok(!route.includes('persistRoster'));
  });

  console.log('mtf_workspace_test ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
