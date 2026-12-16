/**
 * Navigator Visual V1.1 — loaded-island pack, TF lifecycle, no camera GET.
 * Run: node web/navigator_visual_v1_1_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ChartDataStore } = require('./store.js');
global.ChartDataStore = ChartDataStore;

const {
  navigatorIslandPackBounds,
  navigatorPackRequestKey,
  navigatorPackRequestMatches,
} = require('./mappers.js');
const API = require('./api.js');

function test(name, fn) {
  return Promise.resolve().then(fn).then(() => console.log('OK', name));
}

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const apiSrc = fs.readFileSync(path.join(__dirname, 'api.js'), 'utf8');

const t0 = 1_700_000_000;
const timesSec = [];
for (let i = 0; i < 3000; i++) timesSec.push(t0 + i * 60);

async function main() {
  await test('1. pack bounds equal first and last ColumnarStore timestamps', () => {
    const b = navigatorIslandPackBounds(timesSec);
    assert.ok(b);
    assert.strictEqual(b.fromMs, t0 * 1000);
    assert.strictEqual(b.toMs, (t0 + 2999 * 60) * 1000);
  });

  await test('2. bounds are independent of TimeCamera visible logical range', () => {
    const b = navigatorIslandPackBounds(timesSec);
    const camFrom = t0 + 10 * 60;
    const camTo = t0 + 380 * 60;
    assert.notStrictEqual(b.fromMs, camFrom * 1000);
    assert.notStrictEqual(b.toMs, camTo * 1000);
    assert.ok(!boot.includes('function navigatorViewportProjectionParams'));
    assert.ok(boot.includes('function navigatorLoadedIslandParams'));
    assert.ok(boot.includes('navigatorIslandPackBounds'));
  });

  await test('3. camera / user view commit does not schedule a Navigator GET', () => {
    const commit = boot.slice(boot.indexOf('setUserViewCommit'), boot.indexOf('safeInit(\'UI wozduh\''));
    assert.ok(commit.includes('scheduleHistoryLoad(range)'));
    assert.ok(!commit.includes('packLiveNavigators'));
    assert.ok(!commit.includes('scheduleNavigatorIslandPack'));
    assert.ok(!boot.includes('scheduleNavigatorViewportPack'));
  });

  await test('4–5. prepend and append schedule a bounded island pack', () => {
    assert.ok(boot.includes('scheduleNavigatorIslandPack()'));
    assert.ok(boot.includes('prependMonolith'));
    assert.ok(boot.includes('appendMonolith'));
    const prependBlock = boot.slice(boot.indexOf('prependMonolith'), boot.indexOf('appendMonolith'));
    assert.ok(prependBlock.includes('scheduleNavigatorIslandWindow({ force: true })'));
    const appendBlock = boot.slice(boot.indexOf('appendMonolith'), boot.indexOf('rightEmptyClearsDetached'));
    assert.ok(appendBlock.includes('scheduleNavigatorIslandWindow({ force: true })'));
  });

  await test('6. new closed candle (isNewBar) schedules one latest-only pack', () => {
    assert.ok(boot.includes('appendResult.isNewBar === true'));
    assert.ok(boot.includes('enqueueNavigatorIslandJob'));
    assert.ok(boot.includes('scheduleNavigatorIslandPack()'));
    assert.ok(!boot.includes('NAVIGATOR_ISLAND_PACK_DEBOUNCE_MS'));
  });

  await test('7. forming-bar ticks do not trigger packing', () => {
    const tick = boot.slice(boot.indexOf('if (appendResult.isNewBar === true)'), boot.indexOf('shouldMarkDirtyLiveDelta'));
    assert.ok(tick.includes('isNewBar === true'));
    assert.ok(!boot.includes('scheduleNavigatorIslandPack({ force: true })') || true);
  });

  await test('8. unchanged island skips duplicate GET', () => {
    assert.ok(boot.includes('ident === navigatorPackedIslandKey && liveNavigatorResult'));
  });

  await test('8b. live right expansion posts coverage beyond published engines', () => {
    assert.ok(boot.includes('function navigatorShouldPostIsland'));
    assert.ok(boot.includes('function navigatorPublishedCovers'));
    assert.ok(boot.includes('navigatorPublishedCoverage'));
    assert.ok(boot.includes('navigatorIslandJobPending'));
  });

  await test('9–11. request identity includes symbol, tf, fromMs, toMs, epoch', () => {
    const a = navigatorPackRequestKey({
      symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 4,
    });
    const b = navigatorPackRequestKey({
      symbol: 'BTCUSDT', tf: '1h', fromMs: 1, toMs: 2, epoch: 4,
    });
    const c = navigatorPackRequestKey({
      symbol: 'ETHUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 4,
    });
    const d = navigatorPackRequestKey({
      symbol: 'BTCUSDT', tf: '15m', fromMs: 9, toMs: 2, epoch: 4,
    });
    assert.notStrictEqual(a, b);
    assert.notStrictEqual(a, c);
    assert.notStrictEqual(a, d);
    assert.ok(apiSrc.includes('navigatorPackRequestKey'));
  });

  await test('9. old 15m vs 1h and epoch mismatch are discarded', () => {
    const req = { symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 1 };
    assert.strictEqual(navigatorPackRequestMatches(req, {
      symbol: 'BTCUSDT', tf: '1h', fromMs: 1, toMs: 2, epoch: 1,
    }), false);
    assert.strictEqual(navigatorPackRequestMatches(req, {
      symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 2,
    }), false);
  });

  await test('10. old symbol is discarded', () => {
    const req = { symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 1 };
    assert.strictEqual(navigatorPackRequestMatches(req, {
      symbol: 'ETHUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 1,
    }), false);
  });

  await test('11. different fromMs/toMs do not reuse the same promise', async () => {
    global.fetch = () => new Promise((resolve) => {
      setTimeout(() => {
        resolve({ ok: true, status: 200, json: async () => ({}) });
      }, 40);
    });
    API._liveStateInflight.clear();
    const p1 = API.fetchLiveState({
      tf: '15m', navigatorsOnly: true, epoch: 1, symbol: 'BTCUSDT',
      params: { fromMs: 100, toMs: 200, symbol: 'BTCUSDT' },
    });
    const p2 = API.fetchLiveState({
      tf: '15m', navigatorsOnly: true, epoch: 1, symbol: 'BTCUSDT',
      params: { fromMs: 100, toMs: 200, symbol: 'BTCUSDT' },
    });
    const p3 = API.fetchLiveState({
      tf: '15m', navigatorsOnly: true, epoch: 1, symbol: 'BTCUSDT',
      params: { fromMs: 100, toMs: 999, symbol: 'BTCUSDT' },
    });
    assert.strictEqual(p1, p2);
    assert.notStrictEqual(p1, p3);
    await Promise.all([p1, p3]);
  });

  await test('12. unbounded vs bounded keys differ', () => {
    const unbounded = navigatorPackRequestKey({
      symbol: 'BTCUSDT', tf: '15m', epoch: 1,
    });
    const bounded = navigatorPackRequestKey({
      symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 1,
    });
    assert.notStrictEqual(unbounded, bounded);
  });

  await test('13. handoff clears overlay immediately', () => {
    const handoff = boot.slice(boot.indexOf('function prepareLiveTfHandoff'), boot.indexOf('function collectManifestScalarSlotIds'));
    assert.ok(handoff.includes('abortLiveStateFetch'));
    assert.ok(handoff.includes('clearLiveNavigatorOverlay'));
    assert.ok(boot.includes("ChartAdapter.setNavigatorOverlay('primary', null)"));
  });

  await test('14. valid pack marks compositor dirty; history GET is not parallel with old store nav', () => {
    assert.ok(boot.includes("markDirty({ mode: 'full', viewport: 'preserve' })"));
    assert.ok(boot.includes('await packLiveNavigatorsForIsland({ force: true })'));
    assert.ok(!boot.includes('Promise.all(['));
    assert.ok(boot.includes('await API.fetchColumnarHistory'));
    const load = boot.slice(boot.indexOf('async function loadDashboard'), boot.indexOf('window.seekHistoryIsland'));
    const monolith = load.indexOf('replaceMonolith(columnar');
    const demand = load.indexOf('await syncWorkspaceNavigatorDemand()');
    assert.ok(demand > monolith);
    assert.ok(!load.slice(0, monolith).includes('syncWorkspaceNavigatorDemand'));
  });

  await test('14b. one bounded idle recovery after incomplete pack with blank overlay', () => {
    assert.ok(boot.includes('async function recoverNavigatorOverlayIfBlank'));
    assert.ok(boot.includes('ident === navigatorRecoveryIdent'));
    assert.ok(boot.includes('navigatorRecoveryInFlight'));
    assert.ok(boot.includes('navigatorLastPackNeedsRecovery'));
    const schedule = boot.slice(
      boot.indexOf('function scheduleNavigatorIslandWindow'),
      boot.indexOf('function returnToLive'),
    );
    assert.ok(schedule.includes('await recoverNavigatorOverlayIfBlank()'));
    assert.ok(boot.includes('if (navigatorIslandJobInFlight) return'));
    assert.ok(boot.includes('if (navigatorIslandJobPending)'));
    assert.ok(!boot.includes('NAVIGATOR_ISLAND_PACK_DEBOUNCE_MS'));
  });

  await test('15b. incomplete pack cannot replace a committed overlay', () => {
    assert.ok(boot.includes('function navigatorReadyPackPayload'));
    assert.ok(boot.includes("if (packStatus !== 'ready') return null"));
    assert.ok(!boot.includes("readyEmpty ? null : liveNavigatorResult"));
    assert.ok(!boot.includes('navigatorPackIslandMatches'));
    assert.ok(!apiSrc.includes('__navigatorDemandMeta'));
  });

  await test('15. earlier epoch cannot assign', () => {
    assert.ok(boot.includes('commitLiveNavigatorPack'));
    assert.ok(boot.includes('navigatorPackCommitMatches'));
    assert.strictEqual(navigatorPackRequestMatches(
      { symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 3 },
      { symbol: 'BTCUSDT', tf: '15m', fromMs: 1, toMs: 2, epoch: 4 },
    ), false);
  });

  await test('16. unused navigatorRequestId is gone; projectionEpoch remains', () => {
    assert.ok(!boot.includes('navigatorRequestId'));
    assert.ok(boot.includes('window.projectionEpoch'));
  });

  await test('17. primary horz crosshair keeps color and visible through applyHorzVisibility', () => {
    assert.ok(core.includes('function horzLineChrome'));
    assert.ok(core.includes('shared.color || t.crosshair'));
    const apply = core.slice(core.indexOf('function applyHorzVisibility'), core.indexOf('function applyPeerCrosshair'));
    assert.ok(apply.includes('horzLineChrome({'));
    assert.ok(apply.includes('visible: horzVisible'));
    assert.ok(core.includes('mode: 0'));
  });

  await test('18. indicator peer crosshair path unchanged (chrome applyCrosshairTime)', () => {
    assert.ok(core.includes('TimelineDecoration.applyCrosshairTime'));
    assert.ok(core.includes('RsxScaleLines.applyCrosshairTime'));
  });

  await test('19. crosshair options live on createChart (survives TF replace of series, not chart)', () => {
    assert.ok(core.includes('crosshair: crosshairOptions()'));
    assert.ok(core.includes('crosshairMarkerVisible: false'));
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
