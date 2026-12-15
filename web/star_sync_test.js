/**
 * CHAPTER 2B — one-shot Sync to Star.
 * Run: node web/star_sync_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

global.window = global;
require('./time-normalizer.js');
const { ColumnarStore } = require('./columnar-store.js');
global.ColumnarStore = ColumnarStore;
const MarketStore = require('./ui/market-store.js');
global.MarketStore = MarketStore;
const TimeCamera = require('./ui/time-camera.js');
const ChartSlot = require('./ui/chart-slot.js');
const Workspace = require('./ui/workspace.js');
const StarResearch = require('./ui/star-research.js');
global.StarResearch = StarResearch;
const StarSync = require('./ui/star-sync.js');
global.StarSync = StarSync;

function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { console.log('OK', name); });
}

function row(index, count, decisionAt) {
  return { index, count, row: { decisionAt, status: 'valid' } };
}

function store(timesSec) {
  return { timesSec: () => timesSec.slice() };
}

function bindCam(id) {
  const cam = TimeCamera.for(id);
  cam._resetForTests();
  cam.bind({ applyCommitted() {} });
  return cam;
}

function seedRange(cam, from, to, spacing) {
  cam.commit({
    visibleRange: { from, to },
    barSpacing: spacing == null ? 6 : spacing,
    rightOffset: 0,
    sourceHostId: 'system',
  });
}

function hourTimes(startHourSec, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(startHourSec + i * 3600);
  return out;
}

function m15Times(startSec, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(startSec + i * 900);
  return out;
}

async function main() {
  const src = fs.readFileSync(path.join(__dirname, 'ui', 'star-sync.js'), 'utf8');
  const research = fs.readFileSync(path.join(__dirname, 'ui', 'star-research.js'), 'utf8');
  const overlay = fs.readFileSync(path.join(__dirname, 'ui', 'star-research-overlay.js'), 'utf8');
  const camera = fs.readFileSync(path.join(__dirname, 'ui', 'time-camera.js'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, 'ui', 'star-inspection-panel.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');

  assert.ok(shell.includes('id="star-sync"'));
  assert.ok(shell.includes('id="star-sync-gear"'));
  assert.ok(shell.includes('>Sync</button>'));
  assert.ok(!shell.includes('Sync to Star'));
  assert.ok(shell.includes('StarSync.init'));
  assert.ok(shell.indexOf('id="star-sync"') < shell.indexOf('StarSync.init'));
  assert.ok(html.includes('star-sync.js'));
  assert.ok(html.includes('star-sync-line.js'));
  assert.ok(html.includes('data-star-sync-global'));
  assert.ok(html.indexOf('id="workspace-mtf"') < html.indexOf('data-star-sync-global'));
  assert.ok(html.indexOf('data-workspace-cols="3"') < html.indexOf('data-star-sync-global'));
  assert.ok(src.includes('[data-star-sync-global]'));
  assert.ok(src.includes('void syncAsync()'));
  assert.ok(css.includes('.star-sync-pop'));
  assert.ok(css.includes('.star-sync-pop[hidden]'));
  assert.ok(css.includes('.star-inspection-bar-row'));
  assert.ok(css.includes('button:hover:not(:disabled)'));
  assert.ok(!shell.includes('star-sync-report'));
  assert.ok(!css.includes('#star-sync-report'));
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
  const lineSrc = fs.readFileSync(path.join(__dirname, 'star-sync-line.js'), 'utf8');
  assert.ok(core.includes('setStarSyncLine'));
  assert.ok(core.includes("panes[name]"));
  assert.ok(boot.includes('StarSync.noteUserView'));
  assert.ok(lineSrc.includes('timeToCoordinate'));
  assert.ok(lineSrc.includes('#f0b429'));
  assert.ok(!src.includes('star-sync-report'));
  assert.ok(!research.includes('StarSync.sync'));
  assert.ok(!overlay.includes('StarSync'));
  assert.ok(!camera.includes('StarSync'));
  assert.ok(!camera.includes('StarResearch'));
  assert.ok(!src.includes('seekHistoryIsland'));
  assert.ok(src.includes('syncAsync'));
  assert.ok(src.includes('function syncSlot'));
  assert.ok(src.includes('applyGuideForSlot'));
  const syncSlotFn = src.slice(src.indexOf('async function syncSlot'), src.indexOf('async function syncAsync'));
  assert.ok(!syncSlotFn.includes('applySyncItems'));
  assert.ok(src.includes('enterStarHistory'));
  assert.ok(!src.includes('coverTowardTime'));
  const workspaceSrc = fs.readFileSync(path.join(__dirname, 'ui', 'workspace.js'), 'utf8');
  assert.ok(workspaceSrc.includes('coverTowardTime'));
  assert.ok(workspaceSrc.includes('enterStarHistory'));
  assert.ok(workspaceSrc.includes('data-slot-star-sync'));
  assert.ok(workspaceSrc.includes('StarSync.syncSlot'));
  const extraBar = workspaceSrc.slice(
    workspaceSrc.indexOf('function buildSlotDom'),
    workspaceSrc.indexOf('function bindToolbar'),
  );
  const primaryBar = workspaceSrc.slice(
    workspaceSrc.indexOf('function wrapPrimary'),
    workspaceSrc.indexOf('function copyLiveRsxVis'),
  );
  assert.ok(extraBar.includes('data-slot-star-sync'));
  assert.ok(extraBar.includes('>Sync tf</button>'));
  assert.ok(extraBar.indexOf('data-slot-star-sync') > extraBar.indexOf('data-slot-down'));
  assert.ok(extraBar.indexOf('data-slot-star-sync') < extraBar.indexOf('maximizeButtonHtml()'));
  assert.ok(!primaryBar.includes('data-slot-star-sync'));
  assert.ok(!workspaceSrc.includes('seekHistoryIsland'));
  const compositorSrc = fs.readFileSync(path.join(__dirname, 'chart-compositor.js'), 'utf8');
  assert.ok(compositorSrc.includes('this._prependCameraPending = true'));
  assert.ok(compositorSrc.includes('_releasePrependIfNeeded'));
  assert.ok(core.includes('armSlotCameraGesture'));
  assert.ok(!src.includes('setVisibleLogicalRange'));
  assert.ok(src.includes('proposeAfterData'));
  assert.ok(research.includes('noteTimeframe'));

  await test('checked charts sync to the selected Star timestamp', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    const times = m15Times(1_700_000_000, 200);
    Workspace._installRuntimeForTests('primary', store(times));
    const cam = bindCam('primary');
    seedRange(cam, 100, 180, 8);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, 1_700_000_000 * 1000 + 120 * 900 * 1000 + 1000),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const before = cam.getCanonical();
    const report = StarSync.sync();
    assert.strictEqual(report.items[0].reason, 'ok');
    assert.strictEqual(report.items[0].index, 120);
    const after = cam.getCanonical();
    assert.strictEqual(after.barSpacing, 8);
    assert.strictEqual(after.visibleRange.to - after.visibleRange.from, 80);
    const mid = (after.visibleRange.from + after.visibleRange.to) / 2;
    assert.ok(Math.abs(mid - 120) < 0.51);
    assert.notDeepStrictEqual(after.visibleRange, before.visibleRange);
  });

  await test('unchecked charts remain untouched', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const pTimes = m15Times(1_700_000_000, 200);
    const hTimes = hourTimes(1_700_000_000, 80);
    Workspace._installRuntimeForTests('primary', store(pTimes));
    Workspace._installRuntimeForTests('slot-2', store(hTimes));
    const primary = bindCam('primary');
    const extra = bindCam('slot-2');
    seedRange(primary, 20, 100, 6);
    seedRange(extra, 10, 50, 12);
    const extraBefore = extra.getCanonicalVisibleRange();
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, 1_700_000_000 * 1000 + 40 * 3600 * 1000 + 60_000),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(2);
    StarSync.setChecked('slot-2', false);
    const report = StarSync.sync();
    const extraItem = report.items.find((item) => item.id === 'slot-2');
    assert.strictEqual(extraItem.reason, 'skipped');
    assert.deepStrictEqual(extra.getCanonicalVisibleRange(), extraBefore);
    assert.strictEqual(extra.getCanonical().barSpacing, 12);
  });

  await test('each timeframe resolves its own containing candle', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    const primary = bindCam('primary');
    const extra = bindCam('slot-2');
    seedRange(primary, 0, 20, 6);
    seedRange(extra, 0, 8, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const report = StarSync.sync();
    const p = report.items.find((item) => item.id === 'primary');
    const e = report.items.find((item) => item.id === 'slot-2');
    assert.strictEqual(p.index, 17);
    assert.strictEqual(e.index, 4);
    assert.notStrictEqual(p.index, e.index);
  });

  await test('each camera preserves its existing zoom', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 200)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 80)));
    const primary = bindCam('primary');
    const extra = bindCam('slot-2');
    seedRange(primary, 10, 50, 4);
    seedRange(extra, 5, 65, 9);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, (t0 + 30 * 3600) * 1000 + 1),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(3);
    StarSync.sync();
    assert.strictEqual(primary.getCanonicalVisibleRange().to - primary.getCanonicalVisibleRange().from, 40);
    assert.strictEqual(extra.getCanonicalVisibleRange().to - extra.getCanonicalVisibleRange().from, 60);
    assert.strictEqual(primary.getCanonical().barSpacing, 4);
    assert.strictEqual(extra.getCanonical().barSpacing, 9);
  });

  await test('missing history on one chart does not move or block others', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '4h' });
    const t0 = 1_700_000_000;
    const decisionAt = t0 * 1000 + 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 80)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0 + 20 * 3600, 20)));
    const primary = bindCam('primary');
    const extra = bindCam('slot-2');
    seedRange(primary, 0, 40, 6);
    seedRange(extra, 2, 12, 6);
    const extraBefore = extra.getCanonicalVisibleRange();
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const report = StarSync.sync();
    const p = report.items.find((item) => item.id === 'primary');
    const e = report.items.find((item) => item.id === 'slot-2');
    assert.strictEqual(p.reason, 'ok');
    assert.strictEqual(e.reason, 'outside');
    assert.deepStrictEqual(extra.getCanonicalVisibleRange(), extraBefore);
  });

  await test('sync does nothing when no Star is selected', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    Workspace._installRuntimeForTests('primary', store(m15Times(1_700_000_000, 40)));
    const cam = bindCam('primary');
    seedRange(cam, 0, 20, 6);
    const before = cam.getCanonicalVisibleRange();
    StarResearch.init({ seek: () => true });
    StarSync.init();
    const report = StarSync.sync();
    assert.strictEqual(report.ok, false);
    assert.strictEqual(report.items[0].reason, 'no-star');
    assert.deepStrictEqual(cam.getCanonicalVisibleRange(), before);
  });

  await test('opening or closing extra slots updates the checklist', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    Workspace._installRuntimeForTests('primary', store(m15Times(1_700_000_000, 10)));
    StarSync.init();
    let listed = StarSync.listTargets().map((item) => item.id);
    assert.deepStrictEqual(listed, ['primary']);
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(1_700_000_000, 10)));
    listed = StarSync.listTargets();
    assert.deepStrictEqual(listed.map((item) => item.id), ['primary', 'slot-2']);
    assert.ok(listed.every((item) => item.checked));
    StarSync.setChecked('slot-2', false);
    ChartSlot.ensure('slot-3', { timeframe: '1h' });
    Workspace._installRuntimeForTests('slot-3', store(hourTimes(1_700_000_000, 10)));
    listed = StarSync.listTargets();
    assert.strictEqual(listed.find((item) => item.id === 'slot-2').checked, false);
    assert.strictEqual(listed.find((item) => item.id === 'slot-3').checked, true);
    assert.ok(listed.find((item) => item.id === 'slot-2').label.includes('slot-2'));
    assert.ok(listed.find((item) => item.id === 'slot-3').label.includes('slot-3'));
    Workspace._resetForTests();
    ChartSlot._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    Workspace._installRuntimeForTests('primary', store([]));
    listed = StarSync.listTargets();
    assert.deepStrictEqual(listed.map((item) => item.id), ['primary']);
  });

  await test('a history gap is not replaced by the nearest candle', () => {
    const times = [1000, 1000 + 3600, 1000 + 3 * 3600];
    const gapAt = (1000 + 3600 + 4000) * 1000;
    const hit = StarSync.containingIndex(times, gapAt, 3600 * 1000);
    assert.strictEqual(hit.ok, false);
    assert.strictEqual(hit.reason, 'gap');
  });

  function paintLog() {
    const calls = [];
    global.ChartAdapter = {
      setStarSyncLine(id, data) {
        calls.push({ id, data });
        return true;
      },
    };
    return calls;
  }

  await test('sync creates reference lines on successfully synchronized checked charts', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    const calls = paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 8, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.sync();
    const state = StarSync.guideState();
    assert.strictEqual(state.primary.decisionAt, decisionAt);
    assert.strictEqual(state['slot-2'].decisionAt, decisionAt);
    assert.strictEqual(state.primary.openMs, t0 * 1000 + 17 * 900 * 1000);
    assert.strictEqual(state['slot-2'].openMs, t0 * 1000 + 4 * 3600 * 1000);
    assert.notStrictEqual(state.primary.openMs, state['slot-2'].openMs);
    assert.ok(calls.some((c) => c.id === 'primary' && c.data && c.data.decisionAt === decisionAt));
    assert.ok(calls.some((c) => c.id === 'slot-2' && c.data && c.data.openMs === state['slot-2'].openMs));
  });

  await test('manual pan removes the extra line only; primary survives', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    ChartSlot.ensure('slot-3', { timeframe: '4h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 8 * 3600) * 1000 + 1;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 80)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 24)));
    Workspace._installRuntimeForTests('slot-3', store(hourTimes(t0, 24)));
    seedRange(bindCam('primary'), 0, 40, 6);
    seedRange(bindCam('slot-2'), 0, 10, 6);
    seedRange(bindCam('slot-3'), 0, 12, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.sync();
    assert.ok(StarSync.guideState().primary);
    assert.ok(StarSync.guideState()['slot-2']);
    assert.ok(StarSync.guideState()['slot-3']);
    assert.strictEqual(StarSync.noteUserView('primary', { from: 5, to: 45 }), false);
    assert.ok(StarSync.guideState().primary);
    assert.strictEqual(StarSync.noteUserView('slot-2', { from: 4, to: 14 }), true);
    assert.ok(!StarSync.guideState()['slot-2']);
    assert.ok(StarSync.guideState()['slot-3']);
    assert.ok(StarSync.guideState().primary);
    assert.strictEqual(StarSync.noteUserView('slot-3', { from: 0, to: 24 }), false);
    assert.ok(StarSync.guideState()['slot-3']);
    StarSync.sync();
    assert.ok(StarSync.guideState()['slot-2']);
  });

  await test('unchecked and failed charts do not receive reference lines', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    const calls = paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    ChartSlot.ensure('slot-3', { timeframe: '4h' });
    const t0 = 1_700_000_000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    Workspace._installRuntimeForTests('slot-3', store(hourTimes(t0 + 40 * 3600, 8)));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 8, 6);
    seedRange(bindCam('slot-3'), 0, 6, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, t0 * 1000 + 1000),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.setChecked('slot-2', false);
    StarSync.sync();
    const state = StarSync.guideState();
    assert.ok(state.primary);
    assert.ok(!state['slot-2']);
    assert.ok(!state['slot-3']);
    assert.ok(calls.some((c) => c.id === 'slot-2' && c.data == null));
    assert.ok(calls.some((c) => c.id === 'slot-3' && c.data == null));
  });

  function tfTimes(tf, startMs, n) {
    const iv = TimeNormalizer.getIntervalMs(tf);
    const origin = TimeNormalizer.snapToGrid(startMs, tf);
    const originSec = origin / 1000;
    const ivSec = iv / 1000;
    const times = [];
    for (let i = 0; i < n; i++) times.push(originSec + i * ivSec);
    return { times, iv, origin };
  }

  await test('containing bar is the native candle that holds decisionAt on 1m–2h', () => {
    const t0 = TimeNormalizer.snapToGrid(1_700_000_000_000, '45m');
    let m15Open = TimeNormalizer.snapToGrid(t0 + 15 * 60 * 1000, '15m');
    if (m15Open === TimeNormalizer.snapToGrid(m15Open, '2m')) {
      m15Open += 15 * 60 * 1000;
    }
    const decisionAt = m15Open + 1;
    const cases = [
      { tf: '1m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '1m') },
      { tf: '2m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '2m') },
      { tf: '3m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '3m') },
      { tf: '5m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '5m') },
      { tf: '10m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '10m') },
      { tf: '30m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '30m') },
      { tf: '45m', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '45m') },
      { tf: '1h', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '1h') },
      { tf: '2h', wantOpen: TimeNormalizer.snapToGrid(decisionAt, '2h') },
    ];
    cases.forEach((row) => {
      const { times, iv } = tfTimes(row.tf, t0, 400);
      const hit = StarSync.containingIndex(times, decisionAt, iv);
      assert.strictEqual(hit.ok, true, row.tf + ' ok');
      assert.strictEqual(hit.openMs, row.wantOpen, row.tf + ' open');
      assert.ok(decisionAt >= hit.openMs && decisionAt < hit.openMs + iv, row.tf + ' half-open');
    });
    const m15 = TimeNormalizer.snapToGrid(decisionAt, '15m');
    const m2 = TimeNormalizer.snapToGrid(decisionAt, '2m');
    const m10 = TimeNormalizer.snapToGrid(decisionAt, '10m');
    assert.ok(m2 < m15);
    assert.ok(m10 < m15);
    assert.ok(decisionAt - m2 < TimeNormalizer.getIntervalMs('2m'));
    assert.ok(decisionAt - m10 < TimeNormalizer.getIntervalMs('10m'));
  });

  await test('containingIndex reports outside when the Star is not in the loaded series', () => {
    const t0 = TimeNormalizer.snapToGrid(1_700_000_000_000, '1m');
    const { times, iv } = tfTimes('1m', t0, 30);
    const first = times[0] * 1000;
    const last = times[times.length - 1] * 1000;
    const before = StarSync.containingIndex(times, first - 1, iv);
    const after = StarSync.containingIndex(times, last + iv, iv);
    assert.strictEqual(before.ok, false);
    assert.strictEqual(before.reason, 'outside');
    assert.strictEqual(after.ok, false);
    assert.strictEqual(after.reason, 'outside');
  });

  await test('HISTORY echo after Sync does not clear the extra guide; a real pan does', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 8, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.sync();
    assert.ok(StarSync.guideState()['slot-2']);
    const extra = TimeCamera.for('slot-2');
    const synced = extra.getCanonicalVisibleRange();
    assert.strictEqual(StarSync.noteUserView('slot-2', { from: synced.from, to: synced.to }), false);
    assert.ok(StarSync.guideState()['slot-2']);
    assert.strictEqual(StarSync.noteUserView('slot-2', { from: synced.from + 3, to: synced.to + 3 }), true);
    assert.ok(!StarSync.guideState()['slot-2']);
  });

  await test('wheel zoom keeps the extra guide; pan then Sync restores it', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 8, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.sync();
    const extra = TimeCamera.for('slot-2');
    const synced = extra.getCanonicalVisibleRange();
    const zoomed = { from: synced.from - 2, to: synced.to + 2 };
    assert.strictEqual(StarSync.noteUserView('slot-2', zoomed), false);
    assert.ok(StarSync.guideState()['slot-2']);
    extra.commit({
      visibleRange: { from: zoomed.from + 4, to: zoomed.to + 4 },
      sourceHostId: 'price',
    });
    assert.strictEqual(StarSync.noteUserView('slot-2', { from: zoomed.from + 4, to: zoomed.to + 4 }), true);
    assert.ok(!StarSync.guideState()['slot-2']);
    StarSync.sync();
    assert.ok(StarSync.guideState()['slot-2']);
    const after = extra.getCanonicalVisibleRange();
    assert.ok(after.from <= 4 && after.to >= 4);
  });

  function mutableStore(times) {
    let t = times.slice();
    return {
      timesSec: () => t.slice(),
      firstTimeSec: () => (t.length ? t[0] : null),
      prependMonolith(columnar) {
        const incoming = Array.isArray(columnar && columnar.times) ? columnar.times : [];
        const head = t[0];
        const seen = new Set(t);
        const add = incoming.filter((x) => x < head && !seen.has(x));
        t = add.concat(t);
        return { added: add.length };
      },
    };
  }

  function olderChunk(endSec, limit, ivSec) {
    const times = [];
    for (let i = limit; i >= 1; i--) times.push(endSec - i * ivSec);
    const z = times.map(() => 1);
    return { times, candles: { open: z, high: z, low: z, close: z, volume: z } };
  }

  function liveMonolith(times) {
    const z = times.map(() => 1);
    const store = new ColumnarStore();
    store.replaceMonolith(
      { times: times.slice(), candles: { open: z, high: z, low: z, close: z, volume: z } },
      { commitPaired: true, windowMode: 'live' },
    );
    return store;
  }

  await test('syncAsync does not fetch when the Star is already loaded', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    const calls = [];
    global.API = {
      fetchColumnarHistory: async (opts) => {
        calls.push(opts);
        throw new Error('must not fetch');
      },
    };
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1m' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 20 * 60) * 1000 + 1;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', mutableStore(tfTimes('1m', t0 * 1000, 80).times));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 20, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const report = await StarSync.syncAsync();
    const extra = report.items.find((item) => item.id === 'slot-2');
    assert.strictEqual(extra.reason, 'ok');
    assert.strictEqual(calls.length, 0);
  });

  await test('syncAsync loads a slot HISTORY island then syncs when the Star is older than the live tail', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    const calls = [];
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1m' });
    const t0 = 1_700_000_000;
    const liveStart = t0 + 80 * 60;
    const decisionAt = (t0 + 5 * 60) * 1000 + 1;
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec, limit, tf, symbol, slots }) => {
        calls.push({ endTimeSec, limit, tf, symbol, slots });
        return olderChunk(endTimeSec, limit, 60);
      },
    };
    const prevAdapter = global.ChartAdapter;
    global.ChartAdapter = {
      setStarSyncLine() { return true; },
      ddrFactory: () => ({ requestedPlotIds: () => ['line_rsx', 'line_woz'] }),
    };
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', mutableStore(tfTimes('1m', liveStart * 1000, 40).times));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 20, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const before = StarSync.sync();
    assert.strictEqual(before.items.find((item) => item.id === 'slot-2').reason, 'outside');
    const report = await StarSync.syncAsync();
    const extra = report.items.find((item) => item.id === 'slot-2');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].tf, '1m');
    assert.ok(calls[0].limit <= 3000);
    assert.ok(Array.isArray(calls[0].slots) && calls[0].slots[0] === 'line_rsx');
    const centerSec = Math.floor(decisionAt / 1000);
    const half = Math.floor(calls[0].limit / 2) * 60;
    assert.strictEqual(calls[0].endTimeSec, centerSec + half);
    assert.strictEqual(extra.reason, 'ok');
    assert.ok(decisionAt >= extra.openMs && decisionAt < extra.openMs + 60 * 1000);
    assert.strictEqual(Workspace.storeFor('slot-2').windowMode, 'history');
    global.ChartAdapter = prevAdapter;
  });

  await test('syncAsync stays outside when the cover fetch fails', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    global.API = {
      fetchColumnarHistory: async () => { throw new Error('network'); },
    };
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '5m' });
    const t0 = 1_700_000_000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', mutableStore(tfTimes('5m', (t0 + 200 * 60) * 1000, 20).times));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 10, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, t0 * 1000 + 1000),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const report = await StarSync.syncAsync();
    assert.strictEqual(report.items.find((item) => item.id === 'slot-2').reason, 'outside');
    assert.ok(!StarSync.guideState()['slot-2']);
  });

  await test('coverTowardTime drops duplicate incoming times and does not write another slot', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1m' });
    ChartSlot.ensure('slot-3', { timeframe: '3m' });
    const t0 = 1_700_000_000;
    const extra = mutableStore([t0 + 100 * 60, t0 + 101 * 60]);
    const other = mutableStore([t0 + 500 * 60]);
    const otherBefore = other.timesSec().slice();
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 10)));
    Workspace._installRuntimeForTests('slot-2', extra);
    Workspace._installRuntimeForTests('slot-3', other);
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec }) => ({
        times: [endTimeSec - 120, endTimeSec - 60, endTimeSec],
        candles: {},
      }),
    };
    const cover = await Workspace.coverTowardTime('slot-2', (t0 + 98 * 60) * 1000);
    assert.strictEqual(cover.ok, true);
    assert.strictEqual(cover.added, 2);
    assert.deepStrictEqual(other.timesSec(), otherBefore);
    const times = extra.timesSec();
    assert.strictEqual(new Set(times).size, times.length);
  });

  await test('cover prepend reuses one viewportAnchor and does not repeat a missed walk', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1m' });
    const t0 = 1_700_000_000;
    const liveStart = t0 + 400 * 60;
    const decisionAt = t0 * 1000 + 1000;
    const dirties = [];
    const calls = [];
    global.ChartCompositor = {
      captureViewportAnchor() {
        return { anchorTimeMs: liveStart * 1000, rightTimeMs: (liveStart + 20 * 60) * 1000 };
      },
    };
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec, limit }) => {
        calls.push({ endTimeSec, limit });
        return olderChunk(endTimeSec, 1, 60);
      },
    };
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 10)));
    Workspace._installRuntimeForTests('slot-2', mutableStore(tfTimes('1m', liveStart * 1000, 20).times), {
      markDirty(intent) { dirties.push(intent); },
      whenIdle(cb) { cb(); },
    });
    seedRange(bindCam('slot-2'), 0, 10, 6);
    const first = await Workspace.coverTowardTime('slot-2', decisionAt);
    assert.strictEqual(first.ok, false);
    assert.strictEqual(first.reason, 'outside');
    assert.ok(calls.length >= 1 && calls.length <= 3);
    assert.ok(dirties.every((d) => d.viewportAnchor && d.viewportAnchor.anchorTimeMs === liveStart * 1000));
    const n = calls.length;
    const second = await Workspace.coverTowardTime('slot-2', decisionAt);
    assert.strictEqual(second.ok, false);
    assert.strictEqual(second.fetched, false);
    assert.strictEqual(calls.length, n);
  });

  await test('two extras on the same TF keep isolated HISTORY islands and the shared LIVE store', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    MarketStore._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-2', { timeframe: '1m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-3', { timeframe: '1m', symbol: 'BTCUSDT' });
    const liveTimes = tfTimes('1m', 1_800_000_000 * 1000, 40).times;
    const live = liveMonolith(liveTimes);
    MarketStore.register('BTCUSDT', '1m', live);
    Workspace._installRuntimeForTests('primary', store(m15Times(1_700_000_000, 10)));
    Workspace._installRuntimeForTests('slot-2', live);
    Workspace._installRuntimeForTests('slot-3', live);
    const liveHead = live.firstTimeSec();
    global.HISTORY_CHUNK_LIMIT = 40;
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec, limit }) => olderChunk(endTimeSec, limit, 60),
    };
    const a = 1_700_000_000 * 1000 + 1000;
    const b = 1_700_200_000 * 1000 + 1000;
    const first = await Workspace.enterStarHistory('slot-2', a);
    const second = await Workspace.enterStarHistory('slot-3', b);
    assert.strictEqual(first.ok, true);
    assert.strictEqual(second.ok, true);
    const s2 = Workspace.storeFor('slot-2');
    const s3 = Workspace.storeFor('slot-3');
    assert.ok(s2 !== live);
    assert.ok(s3 !== live);
    assert.ok(s2 !== s3);
    assert.strictEqual(s2.windowMode, 'history');
    assert.strictEqual(s3.windowMode, 'history');
    assert.strictEqual(live.windowMode, 'live');
    assert.deepStrictEqual(live.timesSec(), liveTimes);
    assert.strictEqual(live.firstTimeSec(), liveHead);
    const hit2 = StarSync.containingIndex(s2.timesSec(), a, 60 * 1000);
    const hit3 = StarSync.containingIndex(s3.timesSec(), b, 60 * 1000);
    assert.strictEqual(hit2.ok, true);
    assert.strictEqual(hit3.ok, true);
    assert.ok(hit2.openMs !== hit3.openMs);
  });

  await test('hydrate restores the shared LIVE store and later ticks skip the HISTORY island', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    MarketStore._resetForTests();
    ChartSlot.ensure('primary', { timeframe: '15m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-2', { timeframe: '1m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-3', { timeframe: '1m', symbol: 'BTCUSDT' });
    const liveTimes = tfTimes('1m', 1_800_000_000 * 1000, 20).times;
    const live = liveMonolith(liveTimes);
    MarketStore.register('BTCUSDT', '1m', live);
    Workspace._installRuntimeForTests('primary', store(m15Times(1_700_000_000, 10)));
    Workspace._installRuntimeForTests('slot-2', live);
    Workspace._installRuntimeForTests('slot-3', live);
    global.HISTORY_CHUNK_LIMIT = 40;
    let histTicks = 0;
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec, limit }) => olderChunk(endTimeSec, limit, 60),
    };
    const decisionAt = 1_700_000_000 * 1000 + 1000;
    assert.strictEqual((await Workspace.enterStarHistory('slot-2', decisionAt)).ok, true);
    const island = Workspace.storeFor('slot-2');
    island.appendTick = () => {
      histTicks += 1;
      return { candle: {} };
    };
    let liveTicks = 0;
    const prevAppend = live.appendTick.bind(live);
    live.appendTick = function wrapped(tick) {
      liveTicks += 1;
      return prevAppend(tick);
    };
    Workspace.routeTick({
      timeframe: '1m',
      time: (liveTimes[liveTimes.length - 1] + 60) * 1000,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    });
    assert.strictEqual(histTicks, 0);
    assert.ok(liveTicks >= 1);
    const restoredTimes = liveTimes.map((x) => x + 3600);
    global.API = {
      fetchColumnarHistory: async () => {
        const z = restoredTimes.map(() => 1);
        return {
          times: restoredTimes.slice(),
          candles: { open: z, high: z, low: z, close: z, volume: z },
        };
      },
    };
    assert.strictEqual(await Workspace.hydrate('slot-2', { paint: false }), true);
    assert.strictEqual(Workspace.storeFor('slot-2'), live);
    assert.strictEqual(live.windowMode, 'live');
    assert.deepStrictEqual(live.timesSec(), restoredTimes);
    assert.strictEqual(Workspace.storeFor('slot-3'), live);
    histTicks = 0;
    liveTicks = 0;
    Workspace.routeTick({
      timeframe: '1m',
      time: (restoredTimes[restoredTimes.length - 1] + 60) * 1000,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    });
    assert.strictEqual(histTicks, 0);
    assert.ok(liveTicks >= 1);
  });

  await test('syncSlot moves only the requested extra and ignores the gear checkbox', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    const lines = paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    ChartSlot.ensure('slot-3', { timeframe: '4h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0, 12)));
    Workspace._installRuntimeForTests('slot-3', store(hourTimes(t0, 12)));
    const primary = bindCam('primary');
    const extra = bindCam('slot-2');
    const other = bindCam('slot-3');
    seedRange(primary, 2, 18, 6);
    seedRange(extra, 0, 8, 6);
    seedRange(other, 1, 7, 9);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.setChecked('slot-2', false);
    StarSync.sync();
    assert.ok(StarSync.guideState().primary);
    assert.ok(!StarSync.guideState()['slot-2']);
    const primaryAfterGlobal = primary.getCanonicalVisibleRange();
    const otherAfterGlobal = other.getCanonicalVisibleRange();
    const otherGuide = StarSync.guideState()['slot-3'];
    const report = await StarSync.syncSlot('slot-2');
    assert.strictEqual(report.ok, true);
    assert.strictEqual(report.items[0].id, 'slot-2');
    assert.strictEqual(report.items[0].reason, 'ok');
    assert.deepStrictEqual(primary.getCanonicalVisibleRange(), primaryAfterGlobal);
    assert.deepStrictEqual(other.getCanonicalVisibleRange(), otherAfterGlobal);
    assert.strictEqual(other.getCanonical().barSpacing, 9);
    assert.ok(StarSync.guideState().primary);
    assert.deepStrictEqual(StarSync.guideState()['slot-3'], otherGuide);
    assert.ok(StarSync.guideState()['slot-2']);
    assert.ok(lines.some((c) => c.id === 'slot-2' && c.data && c.data.openMs));
  });

  await test('syncSlot failure does not clear another slot guide', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m' });
    ChartSlot.ensure('slot-2', { timeframe: '1h' });
    ChartSlot.ensure('slot-3', { timeframe: '1h' });
    const t0 = 1_700_000_000;
    const decisionAt = (t0 + 4 * 3600 + 20 * 60) * 1000;
    Workspace._installRuntimeForTests('primary', store(m15Times(t0, 40)));
    Workspace._installRuntimeForTests('slot-2', store(hourTimes(t0 + 40 * 3600, 8)));
    Workspace._installRuntimeForTests('slot-3', store(hourTimes(t0, 12)));
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 6, 6);
    seedRange(bindCam('slot-3'), 0, 8, 6);
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    StarSync.setChecked('slot-2', false);
    StarSync.sync();
    assert.ok(StarSync.guideState()['slot-3']);
    assert.ok(!StarSync.guideState()['slot-2']);
    global.API = {
      fetchColumnarHistory: async () => { throw new Error('network'); },
    };
    const report = await StarSync.syncSlot('slot-2');
    assert.strictEqual(report.ok, false);
    assert.strictEqual(report.items[0].reason, 'outside');
    assert.ok(StarSync.guideState()['slot-3']);
    assert.ok(StarSync.guideState().primary);
    assert.ok(!StarSync.guideState()['slot-2']);
  });

  await test('syncSlot outside loads only that extra HISTORY island', async () => {
    TimeCamera._resetRegistryForTests();
    ChartSlot._resetForTests();
    Workspace._resetForTests();
    MarketStore._resetForTests();
    StarResearch._resetForTests();
    StarSync._resetForTests();
    paintLog();
    ChartSlot.ensure('primary', { timeframe: '15m', symbol: 'BTCUSDT' });
    ChartSlot.ensure('slot-2', { timeframe: '1m', symbol: 'BTCUSDT' });
    const t0 = 1_700_000_000;
    const liveStart = t0 + 80 * 60;
    const decisionAt = (t0 + 5 * 60) * 1000 + 1;
    const primaryTimes = m15Times(t0, 40);
    const live = liveMonolith(tfTimes('1m', liveStart * 1000, 40).times);
    MarketStore.register('BTCUSDT', '1m', live);
    Workspace._installRuntimeForTests('primary', store(primaryTimes));
    Workspace._installRuntimeForTests('slot-2', live);
    seedRange(bindCam('primary'), 0, 20, 6);
    seedRange(bindCam('slot-2'), 0, 20, 6);
    const primaryBefore = TimeCamera.for('primary').getCanonicalVisibleRange();
    const liveTimes = live.timesSec().slice();
    global.ChartAdapter.ddrFactory = () => ({ requestedPlotIds: () => ['line_rsx'] });
    global.API = {
      fetchColumnarHistory: async ({ endTimeSec, limit }) => olderChunk(endTimeSec, limit, 60),
    };
    StarResearch.init({
      fetchStar: async (index) => row(index, 10, decisionAt),
      seek: () => true,
    });
    StarSync.init();
    await StarResearch.selectNumber(1);
    const report = await StarSync.syncSlot('slot-2');
    assert.strictEqual(report.ok, true);
    assert.strictEqual(Workspace.storeFor('slot-2').windowMode, 'history');
    assert.deepStrictEqual(live.timesSec(), liveTimes);
    assert.strictEqual(live.windowMode, 'live');
    assert.deepStrictEqual(TimeCamera.for('primary').getCanonicalVisibleRange(), primaryBefore);
    assert.deepStrictEqual(Workspace.storeFor('primary').timesSec(), primaryTimes);
  });

  console.log('star_sync_test: ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
