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

  console.log('star_sync_test: ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
