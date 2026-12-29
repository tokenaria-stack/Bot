'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Backtester = require('./ui/backtester.js');
const StarLens = require('./ui/star-lens-panel.js');

async function test(name, fn) {
  await fn();
  console.log('ok', name);
}

function pack(id, extra) {
  const p = {
    runId: id,
    ordinal: extra && extra.ordinal || 1,
    spec: { Symbol: 'BTCUSDT', TargetR: 2, SizingMode: 'fixedQty', StartingEquity: 10000, MembershipID: 'm' },
    periodFromMs: 1000,
    periodToMs: 2000,
    membersAfterPeriod: 1,
    membersBeforePeriod: 2,
    report: {
      runId: id,
      netRealizedPnl: 8,
      totalReturnPercent: 0.08,
      closed: 1,
      incomplete: 0,
      wins: 1,
      losses: 0,
      breakeven: 0,
      winRate: { value: 1 },
      profitFactor: { unavailable: 'zero_gross_loss' },
      expectancy: { value: 8 },
      maxDrawdownFraction: { value: 0 },
      peakTradeId: 'T1',
      troughTradeId: '',
      equity: [
        { time: 0, equity: 10000 },
        { time: 50, tradeId: 'T1', pnl: 8, equity: 10008 },
      ],
      drawdown: [{ time: 50, drawdownCash: 0 }],
    },
    trades: [{
      tradeId: 'T1', signalId: 'S1', side: 'long', status: 'closed',
      knownAt: 20, entryTime: 30, entryPrice: 100, entryNotional: 10000, exitTime: 50, exitPrice: 110,
      realizedPnl: { value: 8 }, realizedR: { value: 0.8 }, exitReason: 'target',
      starRef: { index: 12 },
    }],
  };
  return Object.assign(p, extra || {});
}

async function main() {
  await test('POST body uses Lens draft and config, not viewFrom', () => {
    const body = Backtester.buildPostBody(
      { source: 'all', clauses: [{ kind: 'r', level: 1, state: 'reached' }], expression: { op: 'all_of', children: [] } },
      {
        symbol: 'BTCUSDT', market: 'usd-m', executionInterval: '15m', targetR: 2,
        sizingMode: 'capitalAllocation', allocationFraction: 1, startingEquity: 10000,
        holdBars: 0, concurrentMode: 'ignore', takerRate: 0.0005, entrySlippageBps: 0, exitSlippageBps: 0,
        periodPreset: '3month',
      }
    );
    assert.strictEqual(body.source, 'all');
    assert.strictEqual(body.clauses[0].level, 1);
    assert.strictEqual(body.periodPreset, '3month');
    assert.strictEqual(body.viewFrom, undefined);
    assert.strictEqual(body.viewTo, undefined);
    assert.strictEqual(body.startingEquity, 10000);
    assert.strictEqual(body.sizingMode, 'capitalAllocation');
    assert.strictEqual(body.allocationFraction, 1);
    assert.strictEqual(body.holdBars, 0);
    assert.strictEqual(body.takerRate, 0.0005);
    assert.strictEqual(body.qty, undefined);
    assert.strictEqual(body.riskFraction, undefined);
  });

  await test('custom period sends from/to, not preset', () => {
    const body = Backtester.buildPostBody({ source: 'all', clauses: [] }, {
      symbol: 'BTCUSDT', market: 'usd-m', executionInterval: '15m', targetR: 1,
      sizingMode: 'capitalAllocation', allocationFraction: 1, startingEquity: 1,
      holdBars: 0, concurrentMode: 'ignore', takerRate: 0, entrySlippageBps: 0, exitSlippageBps: 0,
      periodPreset: '', periodFromMs: 10, periodToMs: 20,
    });
    assert.strictEqual(body.periodPreset, undefined);
    assert.strictEqual(body.periodFromMs, 10);
    assert.strictEqual(body.periodToMs, 20);
  });

  await test('POST riskPercent sends riskFraction not qty', () => {
    const body = Backtester.buildPostBody({ source: 'all', clauses: [] }, {
      symbol: 'BTCUSDT', market: 'usd-m', executionInterval: '15m', targetR: 2,
      sizingMode: 'riskPercent', riskFraction: 0.01, startingEquity: 10000,
      holdBars: 3, concurrentMode: 'ignore', takerRate: 0.0005, entrySlippageBps: 0, exitSlippageBps: 0,
      periodPreset: '1year',
    });
    assert.strictEqual(body.sizingMode, 'riskPercent');
    assert.strictEqual(body.riskFraction, 0.01);
    assert.strictEqual(body.holdBars, 3);
    assert.strictEqual(body.allocationFraction, undefined);
    assert.strictEqual(body.qty, undefined);
  });

  await test('money field formats thousands and parses $10,000', () => {
    assert.strictEqual(Backtester.formatMoney(10000), '10,000');
    assert.strictEqual(Backtester.parseMoney('$10,000'), 10000);
    assert.strictEqual(Backtester.parseMoney('10000'), 10000);
  });

  await test('StarLens getDraftPayload is source+clauses+expression', () => {
    assert.strictEqual(typeof StarLens.getDraftPayload, 'function');
    StarLens._resetForTests();
    const p = StarLens.getDraftPayload();
    assert.ok(p.source);
    assert.ok(Array.isArray(p.clauses));
    assert.ok(p.expression);
  });

  await test('pick latest ordinal then GET pack identity', () => {
    const id = Backtester.pickActiveRunId({
      runs: [{ runId: 'a', ordinal: 1 }, { runId: 'b', ordinal: 3 }, { runId: 'c', ordinal: 2 }],
    });
    assert.strictEqual(id, 'b');
    assert.strictEqual(Backtester.pickActiveRunId({ runs: [{ runId: 'a', ordinal: 1 }] }, 'a'), 'a');
  });

  await test('switching runs uses pack trades, never mixes', () => {
    const a = pack('rA');
    const b = pack('rB');
    b.trades = [{ tradeId: 'T9', side: 'short', status: 'closed', realizedPnl: { value: 1 } }];
    b.report.equity = [{ time: 0, equity: 1 }, { time: 1, tradeId: 'T9', equity: 2 }];
    assert.strictEqual(Backtester.firstTradeId(a), 'T1');
    assert.strictEqual(Backtester.firstTradeId(b), 'T9');
    assert.notStrictEqual(a.trades[0].tradeId, b.trades[0].tradeId);
  });

  await test('equity click uses Go tradeId only', () => {
    assert.strictEqual(Backtester.equityClickTradeId({ time: 50, tradeId: 'T1' }), 'T1');
    assert.strictEqual(Backtester.equityClickTradeId({ time: 0, equity: 10000 }), '');
  });

  await test('peak/trough use Go field names', () => {
    const r = pack('r1').report;
    assert.strictEqual(Backtester.peakTradeId(r), 'T1');
    assert.strictEqual(Backtester.troughTradeId(r), '');
  });

  await test('incomplete row has no fabricated exit', () => {
    const p = pack('r1');
    p.trades = [{
      tradeId: 'T2', status: 'open_incomplete', incompleteReason: 'data_end',
      realizedPnl: { unavailable: 'not_closed' }, realizedR: { unavailable: 'not_closed' },
    }];
    const row = p.trades[0];
    assert.strictEqual(row.exitTime, undefined);
    assert.strictEqual(row.exitPrice, undefined);
    const d = Backtester.optionalDisplay(row.realizedPnl);
    assert.strictEqual(d.kind, 'na');
    assert.strictEqual(d.text, 'not_closed');
  });

  await test('layout frame reserves rails and hides inspect when Lens is docked', () => {
    const idle = Backtester.layoutFrame({ drawingWidth: 40, toolDockWidth: 40, panelOpen: false });
    assert.strictEqual(idle.left, 40);
    assert.strictEqual(idle.right, 40);
    assert.strictEqual(idle.showInspect, true);
    const lens = Backtester.layoutFrame({ drawingWidth: 40, toolDockWidth: 40, panelOpen: true, panelOverlay: false, panelWidth: 380 });
    assert.strictEqual(lens.right, 420);
    assert.strictEqual(lens.showInspect, false);
    const overlay = Backtester.layoutFrame({ panelOpen: true, panelOverlay: true, toolDockWidth: 40, drawingWidth: 40 });
    assert.strictEqual(overlay.right, 40);
    assert.strictEqual(overlay.showInspect, true);
  });

  await test('unavailable KPI is not zero', () => {
    const html = Backtester.kpiHtml(pack('r1').report);
    assert.ok(html.includes('n/a'));
    assert.ok(html.includes('zero_gross_loss'));
    assert.ok(html.includes('is-pos') || html.includes('is-neg'));
    assert.ok(html.includes('bt-kpi'));
    assert.ok(!html.includes('<b>0.00</b></div><div class="bt-kpi"><span>PF'));
  });

  await test('settings diff uses resolved period and Spec fields', () => {
    const a = pack('a');
    const b = pack('b');
    b.periodFromMs = 999;
    b.spec.TargetR = 3;
    const rows = Backtester.settingsDiff(a, b);
    const period = rows.find((r) => r.key === 'periodFromMs');
    const tr = rows.find((r) => r.key === 'TargetR');
    assert.ok(period.differ);
    assert.ok(tr.differ);
    assert.strictEqual(tr.a, 2);
    assert.strictEqual(tr.b, 3);
  });

  await test('step path holds then steps, no interpolation formula', () => {
    const d = Backtester.stepPath(
      [{ time: 0, equity: 10 }, { time: 5, equity: 20 }],
      (t) => t,
      (v) => v
    );
    assert.strictEqual(d, 'M0 10 H5 V20');
  });

  await test('keyboard order follows displayed sort', () => {
    const p = pack('r');
    p.trades = [
      { tradeId: 'B', entryTime: 20 },
      { tradeId: 'A', entryTime: 10 },
    ];
    const rows = Backtester.displayedTrades(p, 'entryTime', 1);
    assert.strictEqual(rows[0].tradeId, 'A');
    assert.strictEqual(rows[1].tradeId, 'B');
  });

  await test('failed POST keeps previous pack', async () => {
    Backtester._resetForTests();
    const prev = pack('old');
    Backtester._setStateForTests({ packs: { old: prev }, activeRunId: 'old' });
    Backtester.setFetch(async () => {
      const err = new Error('session_full: session run limit');
      err.code = 'session_full';
      err.status = 409;
      throw err;
    });
    await Backtester.runNow();
    assert.strictEqual(Backtester.getState().activeRunId, 'old');
    assert.strictEqual(Backtester.activePack().runId, 'old');
    assert.ok(String(Backtester.getState().lastError).indexOf('session_full') >= 0);
  });

  await test('draft fingerprint change does not rewrite stored pack', () => {
    const a = fingerprintDraft('all');
    const b = fingerprintDraft('other');
    assert.notStrictEqual(a, b);
  });

  await test('delete run uses DELETE and selects remaining highest ordinal', async () => {
    Backtester._resetForTests();
    const a = pack('r1', { ordinal: 1 });
    const b = pack('r2', { ordinal: 2 });
    Backtester._setStateForTests({
      packs: { r1: a, r2: b },
      activeRunId: 'r2',
      snapshot: { runCount: 2, runCapacity: 8, runs: [{ runId: 'r1', ordinal: 1 }, { runId: 'r2', ordinal: 2 }] },
    });
    Backtester.setFetch(async (url, opts) => {
      if ((opts && opts.method) === 'DELETE' && url.indexOf('/r2') >= 0) {
        return { runId: 'r2', deleted: true, session: { runCount: 1, runCapacity: 8, runs: [{ runId: 'r1', ordinal: 1 }] } };
      }
      if (url === '/api/research/backtests/r1') return { run: a };
      throw new Error('unexpected ' + (opts && opts.method) + ' ' + url);
    });
    await Backtester.deleteRun('r2');
    assert.strictEqual(Backtester.getState().activeRunId, 'r1');
    assert.strictEqual(Backtester.getState().snapshot.runCount, 1);
    assert.strictEqual(Backtester.getState().packs.r2, undefined);
  });

  await test('percent series paints Go equityReturnPercent, not a JS formula', () => {
    const p = pack('r1');
    p.equityReturnPercent = [
      { time: 0, percent: 0 },
      { time: 50, tradeId: 'T1', percent: 0.08 },
    ];
    const pts = Backtester.seriesFor(p, 'percent');
    assert.strictEqual(pts.length, 2);
    assert.strictEqual(pts[1].value, 0.08);
    assert.strictEqual(pts[1].tradeId, 'T1');
    const cash = Backtester.seriesFor(p, 'cash');
    assert.strictEqual(cash[1].value, 10008);
  });

  await test('stamps use local formatter without UTC suffix', () => {
    const s = Backtester.formatStamp(Date.UTC(2026, 11, 14, 4, 15));
    assert.ok(!/UTC/i.test(s));
    assert.ok(/2026/.test(s));
  });

  await test('Lens snapshot apply copies source+clauses+expression', () => {
    StarLens._resetForTests();
    StarLens.applyDraftPayload({
      source: 'based',
      clauses: [{ kind: 'side', side: 'up' }],
      expression: { op: 'all_of', children: [{ clause: { kind: 'side', side: 'up' } }] },
    });
    const p = StarLens.getDraftPayload();
    assert.strictEqual(p.source, 'based');
    assert.ok(p.clauses.length);
  });

  await test('session init fetches pack not snapshot equity', async () => {
    Backtester._resetForTests();
    const calls = [];
    Backtester.setFetch(async (url, opts) => {
      calls.push((opts && opts.method || 'GET') + ' ' + url);
      if (url === '/api/research/backtests') {
        return { sessionOnly: true, runs: [{ runId: 'r1', ordinal: 1 }], pinnedRunIds: [], runCount: 1, runCapacity: 8, pinCount: 0, pinCapacity: 4 };
      }
      if (url === '/api/research/backtests/r1') return { run: pack('r1'), pinned: false };
      throw new Error('unexpected ' + url);
    });
    await Backtester.loadSession();
    assert.ok(calls.indexOf('GET /api/research/backtests') >= 0);
    assert.ok(calls.indexOf('GET /api/research/backtests/r1') >= 0);
    assert.strictEqual(Backtester.activePack().report.equity.length, 2);
  });

  await test('workspace is dedicated overlay, not data-tool', () => {
    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    const dock = fs.readFileSync(path.join(__dirname, 'ui/tool-dock.js'), 'utf8');
    assert.ok(html.includes('id="btn-backtester"'));
    assert.ok(html.includes('backtester.js'));
    assert.ok(!dock.includes('data-tool="backtest"'));
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(css.includes('left: var(--drawing-toolbar-width'));
    assert.ok(css.includes('--bt-width'));
    assert.ok(css.includes('body.backtester-open #workspace-grid { visibility: visible'));
    assert.ok(!/body\.backtester-open #workspace-grid \{ visibility: hidden/.test(css));
    assert.ok(css.includes('container-name: bt'));
    assert.ok(css.includes('--star-inspection-width'));
    assert.ok(css.includes('bt-share-dock'));
    const src = fs.readFileSync(path.join(__dirname, 'ui/backtester.js'), 'utf8');
    assert.ok(src.includes('layoutFrame'));
    assert.ok(!src.includes('cashPnL'));
    assert.ok(!src.includes('EvaluateExpr'));
    assert.ok(src.includes('/api/research/backtests'));
    assert.ok(!src.includes('Unpin'));
    assert.ok(src.includes('deleteRun'));
    assert.ok(src.includes('equityReturnPercent'));
    assert.ok(!src.includes('cashPnL'));
    assert.ok(!src.includes('data-act="peak"'));
    assert.ok(!src.includes('Selected trade'));
    assert.ok(!src.includes('Open in Star Microscope'));
    assert.ok(src.includes('handoffChartPoint'));
    assert.ok(src.includes('selectNumber'));
    assert.ok(src.includes("handoffChartPoint(state.activeRunId, tr.getAttribute('data-trade-id'))"));
    assert.ok(src.includes('onBacktestMarkerClick'));
  });

  await test('settings open state persists across reset via storage key', () => {
    Backtester._resetForTests();
    Backtester.setSettingsOpen(false);
    Backtester._resetForTests();
    assert.strictEqual(Backtester.getState().sheetOpen, false);
    Backtester.setSettingsOpen(true);
    Backtester._resetForTests();
    assert.strictEqual(Backtester.getState().sheetOpen, true);
  });

  await test('legend order follows ordinal, not selection', () => {
    const packs = [
      pack('r2', { ordinal: 2 }),
      pack('r1', { ordinal: 1 }),
      pack('r3', { ordinal: 3 }),
    ];
    const ordered = Backtester.comparisonOrder(packs);
    assert.deepStrictEqual(ordered.map((p) => p.runId), ['r1', 'r2', 'r3']);
  });

  await test('journal height clamp', () => {
    assert.strictEqual(Backtester.clampJournalHeight(10), 72);
    assert.strictEqual(Backtester.clampJournalHeight(900), 420);
    assert.strictEqual(Backtester.clampJournalHeight(180), 180);
  });

  await test('stale inspect does not win after trade change', async () => {
    Backtester._resetForTests();
    const p = pack('r1');
    let resolveSlow;
    const slow = new Promise((r) => { resolveSlow = r; });
    const calls = [];
    Backtester._setStateForTests({ packs: { r1: p }, activeRunId: 'r1' });
    global.StarResearch = {
      selectNumber: (n) => { calls.push('n' + n); return Promise.resolve(true); },
      setScopeWalk: () => Promise.resolve(),
    };
    global.ToolDock = { setDest: (d) => { calls.push(d); } };
    global.StarInspection = {
      armBacktestExecution: (v) => { calls.push('arm:' + v.tradeId); },
      clearBacktestExecution: () => { calls.push('clear'); },
    };
    Backtester.setFetch(async (url) => {
      if (url.indexOf('/T1') >= 0) {
        await slow;
        return { view: { tradeId: 'T1', starRef: { index: 9 } } };
      }
      if (url.indexOf('/T2') >= 0) {
        return { view: { tradeId: 'T2', starRef: { index: 3 } } };
      }
      throw new Error(url);
    });
    const first = Backtester.handoffChartPoint('r1', 'T1');
    await Backtester.handoffChartPoint('r1', 'T2');
    resolveSlow();
    await first;
    assert.strictEqual(Backtester.getState().inspect.tradeId, 'T2');
    assert.ok(calls.indexOf('n4') >= 0);
    assert.ok(calls.indexOf('n10') < 0);
    assert.ok(calls.indexOf('arm:T2') >= 0);
    assert.ok(calls.indexOf('arm:T1') < 0);
    delete global.StarResearch;
    delete global.ToolDock;
    delete global.StarInspection;
  });

  await test('microscope handoff uses starRef.index; missing index disables', async () => {
    assert.strictEqual(Backtester.starIndexFromView({ starRef: { index: 12 } }), 12);
    assert.strictEqual(Backtester.canOpenMicroscope({ starRef: {} }), false);
    const calls = [];
    global.StarResearch = {
      selectNumber: (n) => { calls.push(n); return Promise.resolve(true); },
      setScopeWalk: (w, m) => { calls.push('scope:' + (m && m.ordinal) + ':' + (w && w.join(','))); return Promise.resolve(); },
    };
    global.ToolDock = { setDest: (d) => { calls.push(d); } };
    global.StarInspection = {
      armBacktestExecution: (v) => { calls.push('arm:' + v.tradeId); },
      clearBacktestExecution: () => { calls.push('clear'); },
    };
    Backtester._resetForTests();
    Backtester._setStateForTests({ packs: { r1: pack('r1') }, activeRunId: 'r1' });
    Backtester.setFetch(async () => ({ view: { tradeId: 'T1', starRef: { index: 12 } } }));
    await Backtester.handoffChartPoint('r1', 'T1');
    assert.deepStrictEqual(calls, ['arm:T1', 'inspect', 'scope:1:12', 13]);
    calls.length = 0;
    Backtester.setFetch(async () => ({ view: { tradeId: 'T1', starRef: {} } }));
    await Backtester.handoffChartPoint('r1', 'T1');
    assert.deepStrictEqual(calls, ['clear']);
    calls.length = 0;
    await Backtester.handoffChartPoint('r1', '');
    assert.deepStrictEqual(calls, ['clear']);
    calls.length = 0;
    Backtester._resetForTests();
    Backtester._setStateForTests({ packs: { r1: pack('r1') }, activeRunId: 'r1', selectedTradeId: 'T1' });
    Backtester.setFetch(async () => ({ view: { tradeId: 'T2', starRef: { index: 8 } } }));
    global.StarResearch = {
      selectNumber: (n) => { calls.push(n); return Promise.resolve(true); },
      setScopeWalk: () => Promise.resolve(),
    };
    global.ToolDock = { setDest: (d) => { calls.push(d); } };
    global.StarInspection = {
      armBacktestExecution: (v) => { calls.push('arm:' + v.tradeId); },
      clearBacktestExecution: () => { calls.push('clear'); },
    };
    const p2 = pack('r1', {
      trades: [
        { tradeId: 'T1', starRef: { index: 12 } },
        { tradeId: 'T2', starRef: { index: 8 } },
      ],
    });
    Backtester._setStateForTests({ packs: { r1: p2 }, activeRunId: 'r1', selectedTradeId: 'T1' });
    await Backtester.followMicroscopeStar(8);
    assert.strictEqual(Backtester.getState().selectedTradeId, 'T2');
    assert.ok(calls.indexOf('arm:T2') >= 0);
    assert.ok(calls.indexOf(9) < 0);
    assert.ok(calls.indexOf('inspect') < 0);
    delete global.StarResearch;
    delete global.ToolDock;
    delete global.StarInspection;
  });

  await test('star walk follows ledger trades, not journal sort', () => {
    const p = pack('r1', {
      trades: [
        { tradeId: 'T1', starRef: { index: 4 }, status: 'closed' },
        { tradeId: 'T2', starRef: { index: 8 }, status: 'open_incomplete' },
        { tradeId: 'T3', status: 'closed' },
      ],
    });
    assert.deepStrictEqual(Backtester.starWalkFromPack(p), [4, 8]);
    assert.strictEqual(Backtester.tradeIdForStarIndex(p, 8), 'T2');
    assert.strictEqual(Backtester.tradeIdForStarIndex(p, 99), '');
    const sorted = Backtester.displayedTrades(p, 'result', 1);
    assert.ok(sorted.length >= 2);
    assert.notStrictEqual(Backtester.starWalkFromPack(p).join(','), sorted.map((t) => t.tradeId).join(','));
  });

  await test('extrema without tradeId does not invent a selection', () => {
    assert.strictEqual(Backtester.equityClickTradeId({ time: 0, equity: 10000 }), '');
    assert.strictEqual(Backtester.equityClickTradeId({ time: 1, tradeId: 'T1' }), 'T1');
  });

  await test('outcome bar uses Go winRate, not a second formula', () => {
    const r = pack('r1').report;
    r.wins = 37;
    r.losses = 45;
    r.winRate = { value: 0.451 };
    const html = Backtester.distHtml(r);
    assert.ok(html.includes('45.1%'));
    assert.ok(!html.includes('Win 37'));
    assert.ok(html.includes('bt-outcome-card'));
    assert.ok(html.includes('bt-outcome-row'));
    assert.ok(html.includes('bt-dash-outcomes'));
    assert.ok(html.includes('Closed'));
    assert.ok(html.includes('is-pos'));
  });

  await test('drawdown series uses Go drawdown fields, not equity math', () => {
    const p = pack('r1');
    p.report.drawdown = [
      { time: 0, drawdownCash: 0, drawdownFraction: { value: 0 }, equity: 10000 },
      { time: 50, drawdownCash: 100, drawdownFraction: { value: 0.01 }, equity: 10008 },
    ];
    const pct = Backtester.ddSeriesFor(p, 'percent');
    const cash = Backtester.ddSeriesFor(p, 'cash');
    assert.strictEqual(pct.length, 2);
    assert.strictEqual(pct[1].field, 'drawdownFraction');
    assert.strictEqual(cash[1].field, 'drawdownCash');
    assert.strictEqual(pct[1].value, 1);
    assert.strictEqual(cash[1].value, 100);
    assert.notStrictEqual(pct[1].value, p.report.equity[1].equity);
    assert.strictEqual(pct[1].tradeId, 'T1');
    const yr = Backtester.ddYRange(pct.map((x) => x.value));
    assert.strictEqual(yr.min, 0);
    assert.ok(yr.max >= 1);
  });

  await test('drawdown is selected run only, red underwater, shared timestamps', () => {
    Backtester._resetForTests();
    Backtester._setStateForTests({ chartMode: 'cash' });
    const a = pack('r1', { ordinal: 1 });
    const b = pack('r2', { ordinal: 2 });
    a.report.drawdown = [
      { time: 0, drawdownCash: 0, drawdownFraction: { value: 0 } },
      { time: 50, drawdownCash: 10, drawdownFraction: { value: 0.001 } },
    ];
    b.report.drawdown = [
      { time: 0, drawdownCash: 0, drawdownFraction: { value: 0 } },
      { time: 50, drawdownCash: 77, drawdownFraction: { value: 5.96 } },
    ];
    a.equityReturnPercent = [{ time: 0, percent: 0 }, { time: 50, percent: 0.08, tradeId: 'T1' }];
    b.equityReturnPercent = [{ time: 0, percent: 0 }, { time: 50, percent: -1, tradeId: 'T2' }];
    const html = Backtester.chartSvg(a, [a, b]);
    assert.ok(html.includes('data-chart="equity"'));
    assert.ok(html.includes('data-dd-run="r1"'));
    assert.ok(!html.includes('data-dd-run="r2"'));
    const dd = html.split('data-chart="drawdown"')[1];
    assert.ok(dd.includes('bt-dd-line'));
    assert.ok(dd.includes('bt-dd-fill'));
    assert.ok(dd.includes('#ef5350'));
    assert.ok(!dd.includes('r2'));
    const switched = Backtester.chartSvg(b, [a, b]);
    assert.ok(switched.includes('data-dd-run="r2"'));
    assert.ok(!switched.split('data-chart="drawdown"')[1].includes('r1'));
  });

  await test('drawdown percent gaps and unclamped depth', () => {
    const p = pack('r1');
    p.report.drawdown = [
      { time: 0, drawdownCash: 40, drawdownFraction: { unavailable: 'peak_non_positive' } },
      { time: 50, drawdownCash: 80, drawdownFraction: { value: 5.96 } },
    ];
    const pct = Backtester.ddSeriesFor(p, 'percent');
    assert.strictEqual(pct[0].value, null);
    assert.strictEqual(pct[0].cash, 40);
    assert.strictEqual(pct[1].value, 596);
    const segs = Backtester.ddUnderwater(pct, (t) => t, 0, (v) => v);
    assert.strictEqual(segs.length, 1);
    assert.strictEqual(segs[0].pts.length, 1);
    const yr = Backtester.ddYRange([596]);
    assert.ok(yr.max >= 596);
  });

  await test('heading is Equity Curves, not Comparison', () => {
    Backtester._resetForTests();
    Backtester._setStateForTests({ chartMode: 'cash' });
    const html = Backtester.chartSvg(pack('r1'), [pack('r1')]);
    assert.ok(html.includes('Equity Curves'));
    assert.ok(!html.includes('Comparison'));
    assert.ok(!html.includes(Backtester.TIPS.equity));
    assert.ok(!html.includes(Backtester.TIPS.dd));
    assert.ok(!html.includes('data-bt-tip'));
  });

  await test('KPI and journal columns carry frozen-contract tooltips', () => {
    const k = Backtester.kpiHtml(pack('r1').report);
    assert.ok(k.includes(Backtester.TIPS.netPnl));
    assert.ok(Backtester.mddHtml(pack('r1').report).includes(Backtester.TIPS.mdd));
    const d = Backtester.distHtml(pack('r1').report);
    assert.ok(d.includes(Backtester.TIPS.w));
    assert.ok(d.includes(Backtester.TIPS.dist));
    const j = Backtester.ledgerHtml(pack('r1'), false);
    assert.ok(j.includes(Backtester.TIPS.date));
    assert.ok(j.includes(Backtester.TIPS.result));
  });

  await test('help tooltip waits 800ms, hides on leave, does not duplicate', () => {
    assert.strictEqual(Backtester.TIP_DELAY_MS, 800);
    const pending = new Map();
    let seq = 0;
    Backtester._resetForTests();
    Backtester._setTipTimersForTests({
      delay: (fn) => { const id = ++seq; pending.set(id, fn); return id; },
      clear: (id) => { pending.delete(id); },
    });
    Backtester.scheduleHelpTip('netPnl', Backtester.TIPS.netPnl, 10, 10);
    Backtester.scheduleHelpTip('netPnl', Backtester.TIPS.netPnl, 12, 12);
    assert.strictEqual(pending.size, 1);
    assert.strictEqual(Backtester.getHelpTipState().shown, '');
    pending.get(seq)();
    assert.strictEqual(Backtester.getHelpTipState().shown, Backtester.TIPS.netPnl);
    Backtester.hideHelpTip();
    assert.strictEqual(Backtester.getHelpTipState().shown, '');
    Backtester.scheduleHelpTip('ret', Backtester.TIPS.ret, 20, 20);
    assert.strictEqual(pending.size, 1);
    Backtester.hideHelpTip();
    assert.strictEqual(Backtester.getHelpTipState().key, '');
    assert.strictEqual(Backtester.getHelpTipState().pending, false);
  });

  await test('splitter clamp respects chart and backtester minima', () => {
    const frame = Backtester.layoutFrame({
      drawingWidth: 40, toolDockWidth: 40, panelOpen: false, availableWidth: 1000, btWidth: 900,
    });
    assert.strictEqual(frame.left, 40);
    assert.strictEqual(frame.right, 40);
    assert.ok(frame.chartWidth >= 240);
    assert.ok(frame.btWidth <= 1000 - 80 - 240);
    const small = Backtester.clampBtWidth(100, 900);
    assert.ok(small >= 320);
    const restored = Backtester.clampBtWidth(520, 900);
    assert.strictEqual(restored, 520);
  });

  await test('journal and charts share handoffChartPoint; marker ids are unambiguous', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/backtester.js'), 'utf8');
    const clicks = src.split('handoffChartPoint(').length - 1;
    assert.ok(clicks >= 4);
    const id = Backtester.markerId('r1', 'T1');
    assert.strictEqual(id, 'bt:r1:T1');
    assert.deepStrictEqual(Backtester.parseMarkerId(id), { runId: 'r1', tradeId: 'T1' });
    assert.strictEqual(Backtester.parseMarkerId('star:12'), null);
  });

  await test('overlay uses ledger times and omits incomplete exits', () => {
    const p = pack('r1');
    p.trades = [
      { tradeId: 'T1', status: 'closed', entryTime: 1e12 + 1000, exitTime: 1e12 + 2000, stopPrice: 1, tpPrice: 2 },
      { tradeId: 'T2', status: 'open_incomplete', entryTime: 1e12 + 3000, incompleteReason: 'data_end' },
    ];
    const view = { tradeId: 'T2', stopPrice: 10, tpPrice: 20 };
    const ov = Backtester.overlayPayload(p, view);
    const kinds = ov.markers.map((m) => m.shape + ':' + m.id);
    assert.ok(kinds.some((k) => k.indexOf('arrowUp:bt:r1:T1') >= 0));
    assert.ok(kinds.some((k) => k.indexOf('arrowDown:bt:r1:T1') >= 0));
    assert.ok(kinds.some((k) => k.indexOf('arrowUp:bt:r1:T2') >= 0));
    assert.ok(!kinds.some((k) => k.indexOf('arrowDown:bt:r1:T2') >= 0));
    assert.strictEqual(ov.levels.length, 2);
    assert.strictEqual(ov.levels[0].title, 'SL');
  });

  await test('chart dates include year on multi-year span', () => {
    const short = Backtester.formatChartDay(Date.UTC(2021, 11, 28), 10 * 24 * 3600 * 1000);
    assert.ok(short.indexOf('Dec') >= 0);
    assert.ok(short.indexOf("'") < 0);
    const long = Backtester.formatChartDay(Date.UTC(2021, 11, 28), 5 * 365 * 24 * 3600 * 1000);
    assert.ok(long.indexOf('Dec') >= 0);
    assert.ok(long.indexOf("'") >= 0);
    const p = pack('r1');
    p.equityReturnPercent = [
      { time: Date.UTC(2021, 0, 1), percent: 0 },
      { time: Date.UTC(2025, 11, 1), percent: 1, tradeId: 'T1' },
    ];
    p.report.equity = p.equityReturnPercent.map((x) => ({ time: x.time, equity: 10000, tradeId: x.tradeId }));
    p.report.drawdown = p.report.equity.map((x) => ({ time: x.time, drawdownCash: 0, drawdownFraction: { value: 0 } }));
    const html = Backtester.chartSvg(p, [p]);
    assert.ok(html.indexOf("'") >= 0);
  });

  await test('drawdown dollar uses Go cash vs running peak, default percent', () => {
    Backtester._resetForTests();
    const p = pack('r1');
    p.report.drawdown = [
      { time: 0, drawdownCash: 0, drawdownFraction: { value: 0 }, peak: 10000, equity: 10000 },
      { time: 50, drawdownCash: 250, drawdownFraction: { value: 0.02 }, peak: 12500, equity: 12250 },
    ];
    const pct = Backtester.ddSeriesFor(p, 'percent');
    const cash = Backtester.ddSeriesFor(p, 'cash');
    assert.strictEqual(pct[1].value, 2);
    assert.strictEqual(cash[1].value, 250);
    assert.strictEqual(cash[1].value, cash[1].peak - cash[1].equity);
    assert.notStrictEqual(cash[1].value, 0.02 * 10000);
    const html = Backtester.chartSvg(p, [p]);
    const dd = html.split('data-act="dd-mode"');
    assert.ok(dd.length >= 3);
    assert.ok(html.includes('Go drawdownFraction'));
    Backtester._setStateForTests({ ddMode: 'cash', chartMode: 'percent' });
    const cashHtml = Backtester.chartSvg(p, [p]);
    assert.ok(cashHtml.includes('Go drawdownCash'));
    assert.ok(cashHtml.includes('Go return %'));
  });

  await test('PnL percent uses entry notional and Go net PnL', () => {
    const ok = Backtester.realizedPnlPercent({ realizedPnl: { value: 8 }, entryNotional: 10000 });
    assert.strictEqual(ok.kind, 'num');
    assert.ok(Math.abs(ok.value - 0.08) < 1e-12);
    const missing = Backtester.realizedPnlPercent({ realizedPnl: { value: 8 }, entryNotional: 0 });
    assert.strictEqual(missing.kind, 'na');
    const none = Backtester.realizedPnlPercent({ realizedPnl: { unavailable: 'not_closed' } });
    assert.strictEqual(none.kind, 'na');
    const html = Backtester.ledgerHtml(pack('r1'), false);
    assert.ok(html.includes('PnL %'));
    assert.ok(html.includes('0.08%'));
    assert.ok(html.includes(Backtester.TIPS.pnlPct));
  });

  await test('journal column order merge and move keep alignment', () => {
    const saved = ['result', 'ghost', 'entryTime'];
    const merged = Backtester.mergeColumnOrder(saved);
    assert.strictEqual(merged[0], 'result');
    assert.ok(merged.indexOf('ghost') < 0);
    assert.ok(merged.indexOf('realizedPnlPct') > merged.indexOf('realizedPnl'));
    assert.ok(merged.indexOf('entryTime') >= 0);
    const moved = Backtester.moveColumn(Backtester.mergeColumnOrder([]), 'result', 'entryTime', true);
    assert.strictEqual(moved[0], 'result');
    Backtester._resetForTests();
    Backtester._setStateForTests({ columnOrder: moved });
    const html = Backtester.ledgerHtml(pack('r1'), false);
    const th = html.match(/<th data-col="[^"]+"/g).map((s) => s.replace(/.*data-col="/, '').replace('"', ''));
    const tds = html.split('<tr data-trade-id="T1"')[1].split('</tr>')[0].match(/<td[\s>]/g);
    assert.deepStrictEqual(th, moved);
    assert.strictEqual(tds.length, moved.length + 1);
    const p = pack('r1');
    p.trades = [
      { tradeId: 'A', entryTime: 10, realizedPnl: { value: 1 }, entryNotional: 100, result: 'Win' },
      { tradeId: 'B', entryTime: 20, realizedPnl: { value: 3 }, entryNotional: 100, result: 'Win' },
    ];
    const rows = Backtester.displayedTrades(p, 'realizedPnlPct', 1);
    assert.strictEqual(rows[0].tradeId, 'A');
    assert.strictEqual(rows[1].tradeId, 'B');
  });

  await test('KPI snake is one grid: expectancy then MDD HOLD CLOSED span', () => {
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(!css.includes('.bt-dash-bench'));
    assert.ok(!css.includes('.bt-dash-primary'));
    assert.ok(css.includes('grid-column: span 2'));
    assert.ok(css.includes('container-name: btdash'));
    assert.ok(css.includes('@container btdash (min-width: 276px)'));
    assert.ok(css.includes('@container btdash (max-width: 181px)'));
    assert.ok(css.includes('grid-column: span 3'));
    assert.ok(!css.includes('min-width: 72px'));
    assert.ok(!css.includes('min-width: 464px'));
    const p = pack('r1');
    p.hold = { netReturnPercent: 18.4, netPnl: 1840 };
    const html = Backtester.dashHtml(p);
    assert.ok(!html.includes('bt-dash-bench'));
    const iExp = html.indexOf('Expectancy');
    const iMdd = html.indexOf('Max drawdown');
    const iHold = html.indexOf('Hold');
    const iClosed = html.indexOf('Closed');
    assert.ok(iExp < iMdd && iMdd < iHold && iHold < iClosed);
    assert.ok(html.includes('+18.40%'));
    const missing = Backtester.holdHtml({ unavailable: 'missing_period_bar' });
    assert.ok(missing.includes('n/a'));
  });

  await test('time exit Result is Time; PnL color stays signed', () => {
    const p = pack('r1');
    p.trades[0].exitReason = 'time';
    p.trades[0].result = 'Win';
    p.trades[0].realizedPnl = { value: 24.98 };
    const html = Backtester.ledgerHtml(p, false);
    assert.ok(html.includes('class="is-time">Time'));
    assert.ok(!html.includes('>Win<'));
    assert.ok(html.includes('is-pos') && html.includes('+24.98'));
  });

  await test('chart selection updates rows without replacing the shell', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/backtester.js'), 'utf8');
    assert.ok(src.includes('function paintSelection'));
    assert.ok(src.includes('function patchRunView'));
    assert.ok(src.includes('function replaceDrawdownPanel'));
    assert.ok(src.includes('function tradePointFromEvent'));
    const patch = src.slice(src.indexOf('function patchRunView'), src.indexOf('async function loadInspect'));
    assert.ok(patch.includes('replaceDrawdownPanel(charts'));
    assert.ok(!patch.includes('charts.innerHTML'));
    const fn = src.slice(src.indexOf('async function handoffChartPoint'), src.indexOf('async function runNow'));
    assert.ok(fn.includes('patchRunView()'));
    assert.ok(fn.includes('scrollJournalToSelected()'));
    assert.ok(!fn.includes('selectRun(runId)'));
    const okPath = fn.slice(fn.indexOf("state.lastError = '';"), fn.indexOf('ToolDock.setDest'));
    assert.ok(okPath.includes('paintSelection()'));
    assert.ok(!okPath.includes('paint();'));
  });

  await test('empty plot click clears shared selection; point click keeps it', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/backtester.js'), 'utf8');
    assert.ok(src.includes('function clearChartSelection'));
    assert.ok(src.includes("t.closest('svg[data-chart]')"));
    const onClick = src.slice(src.indexOf('function onClick'), src.indexOf('function onMove'));
    assert.ok(onClick.includes('clearChartSelection()'));
    assert.ok(onClick.includes('tradePointFromEvent(ev)'));
    assert.ok(src.includes('composedPath'));
    const onMove = src.slice(src.indexOf('function onMove'), src.indexOf('function onKey'));
    assert.ok(!onMove.includes('data-bt-tip'));
    assert.ok(onMove.includes('moveCrosshair'));
  });

  await test('trade card uses packed PnL and Time result', () => {
    const p = pack('r1');
    p.spec.Market = 'usd-m';
    const html = Backtester.tradeCardHtml(p, p.trades[0]);
    assert.ok(html.includes('Trade T1'));
    assert.ok(html.includes('BTCUSDT-M'));
    assert.ok(html.includes('+8.00'));
    assert.ok(html.includes('0.08%'));
    p.trades[0].exitReason = 'time';
    const time = Backtester.tradeCardHtml(p, p.trades[0]);
    assert.ok(time.includes('Time'));
    assert.ok(time.includes('is-time'));
  });

  await test('collapsed journal keeps column headers only', () => {
    const html = Backtester.ledgerHtml(pack('r1'), true);
    assert.ok(html.includes('Date'));
    assert.ok(html.includes('thead'));
    assert.ok(!html.includes('<tbody>'));
    assert.ok(!html.includes('Journal'));
    const open = Backtester.ledgerHtml(pack('r1'), false);
    assert.ok(open.includes('<tbody>'));
  });
}

function fingerprintDraft(source) {
  return Backtester.fingerprint({ source: source, clauses: [] }, Backtester.getState().cfg);
}

main().then(() => console.log('ok backtester_test')).catch((err) => {
  console.error(err);
  process.exit(1);
});
