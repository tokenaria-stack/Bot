/**
 * Backtester V1 workspace. Renders Go Pack / Inspect JSON.
 * Does not compute PnL, equity, membership, fills, or return percentages.
 */
const Backtester = (() => {
  const PRESETS = [
    { id: '1month', label: '1M' },
    { id: '3month', label: '3M' },
    { id: '6month', label: '6M' },
    { id: '1year', label: '1Y' },
    { id: '2year', label: '2Y' },
    { id: '5year', label: '5Y' },
    { id: '', label: 'Custom' },
  ];
  const CFG_KEY = 'backtester-next-run-v1';
  const CFG_VER = 2;
  const JOURNAL_KEY = 'backtester-journal-v1';
  const SETTINGS_KEY = 'backtester-settings-open-v1';
  const RUN_COLORS = ['#26a69a', '#42a5f5', '#ab47bc', '#ffa726', '#ef5350', '#66bb6a', '#26c6da', '#ec407a'];
  const SORT_KEYS = { entryTime: 1, realizedPnl: 1, realizedR: 1, result: 1 };
  const JOURNAL_MIN = 72;
  const JOURNAL_MAX = 420;
  const JOURNAL_DEFAULT = 200;
  const SPLIT_KEY = 'backtester-split-v1';
  const BT_MIN = 320;
  const CHART_MIN = 240;
  const BT_DEFAULT = 520;
  // Spec wrote "0.8 ms"; that would flicker. 800 ms is the intended hover delay.
  const TIP_DELAY_MS = 800;
  const TIPS = {
    period: 'Filter membership by DecisionAt. Custom uses from/to.',
    symbol: 'Instrument for this next run.',
    interval: 'Execution interval. Engine fills on 15m.',
    targetR: 'Take-profit distance in R versus the stop.',
    sizing: 'Capital allocation sets position notional. Risk per trade sets planned stop-loss cash.',
    startEq: 'Start capital. Initial account equity for sizing and analytics.',
    alloc: 'Percent of sizing equity used as position notional. 100% means notional equals equity.',
    hold: 'Max 15m bars including the entry bar. 0 disables time exit (hold until SL/TP or data end).',
    commission: 'Percent of fill notional charged on entry and on exit. New-run default 0.05%.',
    run: 'Evaluate the current Lens draft. Up to 8 runs stay in this session.',
    settings: 'Fees, slippage, concurrency, and market.',
    lens: 'Open Star Lens. Does not change a stored run.',
    charts: 'Leave Backtester and return to the chart workspace.',
    chip: 'Select this run. Charts and journal follow it.',
    del: 'Delete this run from session memory and free a slot.',
    cap: 'Session run count versus the 8-run cap.',
    frozen: 'Selected run matches the last POST. Next-run edits stay separate.',
    draft: 'Next-run settings differ from the selected stored run.',
    netPnl: 'Realized profit or loss after recorded fees.',
    ret: 'Realized return relative to starting equity.',
    wr: 'Wins divided by closed trades (Go Report).',
    pf: 'Gross profit divided by gross loss.',
    exp: 'Average net PnL per closed trade.',
    mdd: 'Largest realized-equity decline from a previous peak.',
    closed: 'Closed trades in this run. Incomplete are listed separately.',
    w: 'Closed trades with positive realized PnL.',
    l: 'Closed trades with negative realized PnL.',
    be: 'Closed trades with zero realized PnL.',
    inc: 'Trades that never closed. Not in win rate.',
    dist: 'Win share of closed wins+losses. Label is Go winRate.',
    equity: 'Account equity or return for every retained run.',
    pct: 'Show Go return % series.',
    cash: 'Show Go cash equity series.',
    dd: 'Underwater depth for the selected run only. Go drawdown.',
    ddZero: 'Prior equity peak. Depth below this is drawdown.',
    date: 'Local entry time of the fill. Click to sort.',
    side: 'Trade side from the ledger.',
    entry: 'Actual entry fill price.',
    sl: 'Stop price stored on the trade.',
    tp: 'Take-profit price stored on the trade.',
    status: 'closed or open_incomplete.',
    r: 'Realized R from the ledger. Click to sort.',
    pnl: 'Realized cash PnL after fees. Click to sort.',
    result: 'Win, Loss, Breakeven, or Incomplete from Project. Click to sort.',
    resize: 'Drag to resize the journal.',
    fold: 'Collapse or expand the journal.',
    risk: 'Percent of sizing equity planned to lose at the stop. Not position size. If implied notional exceeds 1× equity the Star is skipped (no_qty).',
    taker: 'Commission per fill as a percent of notional.',
    eslip: 'Entry slippage in basis points.',
    xslip: 'Exit slippage in basis points.',
    conc: 'Ignore: one open trade. Independent: overlapping research trades, each up to 100% of sizing equity (combined notional can exceed the account).',
    market: 'usd-m or coin-m routing for the next run.',
  };

  function tipAttr(key) {
    const t = TIPS[key];
    return t ? ' data-tip="' + esc(t) + '" data-tip-key="' + key + '"' : '';
  }

  const DIFF_KEYS = [
    ['periodFromMs', 'Period from'],
    ['periodToMs', 'Period to'],
    ['ParentID', 'Parent'],
    ['MembershipID', 'Membership'],
    ['Symbol', 'Symbol'],
    ['Market', 'Market'],
    ['ExecutionInterval', 'Interval'],
    ['TargetR', 'Target R'],
    ['SizingMode', 'Sizing'],
    ['AllocationFraction', 'Allocation'],
    ['RiskFraction', 'Risk'],
    ['HoldBars', 'Hold bars'],
    ['StartingEquity', 'Starting equity'],
    ['TakerRate', 'Commission'],
    ['EntrySlippageBps', 'Entry slip bps'],
    ['ExitSlippageBps', 'Exit slip bps'],
    ['ConcurrentMode', 'Concurrency'],
  ];

  function defaultCfg() {
    return {
      symbol: 'BTCUSDT',
      market: 'usd-m',
      executionInterval: '15m',
      targetR: 2,
      sizingMode: 'capitalAllocation',
      allocationFraction: 1,
      riskFraction: 0.01,
      startingEquity: 10000,
      holdBars: 0,
      concurrentMode: 'ignore',
      takerRate: 0.0005,
      entrySlippageBps: 0,
      exitSlippageBps: 0,
      periodPreset: '3month',
      periodFromMs: 0,
      periodToMs: 0,
    };
  }

  let memoryStore = {};
  let inspectSeq = 0;
  let journalDrag = null;
  let splitDrag = null;
  let helpTimer = null;
  let helpKey = '';
  let helpShown = '';
  let helpDelayImpl = (fn, ms) => setTimeout(fn, ms);
  let helpClearImpl = (id) => clearTimeout(id);
  let state = emptyState();
  let root = null;
  let fetchImpl = typeof fetch === 'function' ? fetch.bind(typeof window !== 'undefined' ? window : globalThis) : null;

  function emptyState() {
    return {
      open: false,
      cfg: loadNextRunCfg(),
      snapshot: { sessionOnly: true, runCount: 0, runCapacity: 8, pinCount: 0, pinCapacity: 4, pinnedRunIds: [], runs: [] },
      packs: {},
      activeRunId: '',
      selectedTradeId: '',
      inspect: null,
      inspectError: '',
      inspectPending: false,
      running: false,
      packLoading: false,
      lastError: '',
      lastRunFingerprint: '',
      lastSubmitted: null,
      sortKey: 'entryTime',
      sortDir: 1,
      hover: null,
      sheetOpen: loadSettingsOpen(),
      chartMode: 'percent',
      journalHeight: loadJournalPrefs().height,
      journalCollapsed: loadJournalPrefs().collapsed,
      btWidth: loadSplitWidth(),
    };
  }

  function setFetch(fn) { fetchImpl = fn; }

  function storage() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return null;
      return localStorage;
    } catch (e) {
      return null;
    }
  }

  function storageGet(key) {
    const s = storage();
    if (s) {
      try { return s.getItem(key); } catch (e) { return null; }
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function storageSet(key, val) {
    const s = storage();
    if (s) {
      try { s.setItem(key, val); } catch (e) { /* */ }
      return;
    }
    memoryStore[key] = val;
  }

  function loadSettingsOpen() {
    const raw = storageGet(SETTINGS_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    return true;
  }

  function saveSettingsOpen() {
    storageSet(SETTINGS_KEY, state.sheetOpen ? '1' : '0');
  }

  function setSettingsOpen(on) {
    state.sheetOpen = !!on;
    saveSettingsOpen();
  }

  function clampJournalHeight(h) {
    const n = Number(h);
    if (!Number.isFinite(n)) return JOURNAL_DEFAULT;
    if (n < JOURNAL_MIN) return JOURNAL_MIN;
    if (n > JOURNAL_MAX) return JOURNAL_MAX;
    return n;
  }

  function loadNextRunCfg() {
    const base = defaultCfg();
    const store = storage();
    if (!store) return base;
    try {
      const raw = store.getItem(CFG_KEY);
      if (!raw) return base;
      const doc = JSON.parse(raw);
      if (!doc || doc.v !== CFG_VER || !doc.cfg || typeof doc.cfg !== 'object') return base;
      const out = Object.assign({}, base, doc.cfg);
      if (out.targetR !== 1 && out.targetR !== 2 && out.targetR !== 3) out.targetR = base.targetR;
      if (out.sizingMode !== 'capitalAllocation' && out.sizingMode !== 'riskPercent') out.sizingMode = base.sizingMode;
      if (out.concurrentMode !== 'ignore' && out.concurrentMode !== 'independent') out.concurrentMode = base.concurrentMode;
      if (!out.symbol) out.symbol = base.symbol;
      if (out.executionInterval !== '15m') out.executionInterval = '15m';
      const presets = PRESETS.map((p) => p.id);
      if (presets.indexOf(out.periodPreset) < 0) out.periodPreset = base.periodPreset;
      ['allocationFraction', 'riskFraction', 'startingEquity', 'takerRate', 'entrySlippageBps', 'exitSlippageBps', 'periodFromMs', 'periodToMs', 'holdBars'].forEach((k) => {
        const n = Number(out[k]);
        out[k] = Number.isFinite(n) ? n : base[k];
      });
      if (out.holdBars < 0) out.holdBars = 0;
      return out;
    } catch (e) {
      return base;
    }
  }

  function saveNextRunCfg() {
    const store = storage();
    if (!store) return;
    try { store.setItem(CFG_KEY, JSON.stringify({ v: CFG_VER, cfg: state.cfg })); } catch (e) { /* */ }
  }

  function loadJournalPrefs() {
    const store = storage();
    const fallback = { height: JOURNAL_DEFAULT, collapsed: false };
    if (!store) return fallback;
    try {
      const doc = JSON.parse(store.getItem(JOURNAL_KEY) || 'null');
      if (!doc || doc.v !== 1) return fallback;
      let h = Number(doc.height);
      if (!Number.isFinite(h)) h = JOURNAL_DEFAULT;
      h = Math.max(JOURNAL_MIN, Math.min(JOURNAL_MAX, h));
      return { height: h, collapsed: !!doc.collapsed };
    } catch (e) {
      return fallback;
    }
  }

  function saveJournalPrefs() {
    const store = storage();
    if (!store) return;
    try {
      store.setItem(JOURNAL_KEY, JSON.stringify({ v: 1, height: state.journalHeight, collapsed: !!state.journalCollapsed }));
    } catch (e) { /* */ }
  }

  function localZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (e) {
      return undefined;
    }
  }

  function formatStamp(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '—';
    const d = new Date(n);
    const tz = localZone();
    const parts = new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
      timeZone: tz,
    }).formatToParts(d);
    const get = (t) => {
      const p = parts.find((x) => x.type === t);
      return p ? p.value : '';
    };
    return (get('month') + ' ' + get('day') + ' ' + get('year') + ' ' + get('hour') + ':' + get('minute') + ' ' + get('dayPeriod')).replace(/\s+/g, ' ').trim();
  }

  function formatDay(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '';
    const d = new Date(n);
    const tz = localZone();
    const parts = new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', timeZone: tz,
    }).formatToParts(d);
    const get = (t) => {
      const p = parts.find((x) => x.type === t);
      return p ? p.value : '';
    };
    return (get('month') + ' ' + get('day')).trim();
  }

  function draftFromLens() {
    if (typeof StarLens !== 'undefined' && typeof StarLens.getDraftPayload === 'function') {
      return StarLens.getDraftPayload();
    }
    return { source: 'all', clauses: [], expression: { op: 'all_of', children: [] } };
  }

  function fingerprint(draft, cfg) {
    return JSON.stringify({ draft: draft, cfg: cfg });
  }

  function buildPostBody(draft, cfg) {
    const body = {
      source: draft.source || 'all',
      clauses: Array.isArray(draft.clauses) ? draft.clauses : [],
      expression: draft.expression || null,
      symbol: cfg.symbol,
      market: cfg.market,
      executionInterval: cfg.executionInterval,
      targetR: Number(cfg.targetR),
      sizingMode: cfg.sizingMode,
      startingEquity: Number(cfg.startingEquity),
      holdBars: Number(cfg.holdBars) || 0,
      concurrentMode: cfg.concurrentMode,
      takerRate: Number(cfg.takerRate),
      entrySlippageBps: Number(cfg.entrySlippageBps),
      exitSlippageBps: Number(cfg.exitSlippageBps),
    };
    if (cfg.sizingMode === 'riskPercent') body.riskFraction = Number(cfg.riskFraction);
    else body.allocationFraction = Number(cfg.allocationFraction);
    if (cfg.periodPreset) body.periodPreset = cfg.periodPreset;
    else {
      body.periodFromMs = Number(cfg.periodFromMs);
      body.periodToMs = Number(cfg.periodToMs);
    }
    return body;
  }

  function optionalDisplay(opt) {
    if (!opt || opt.unavailable) {
      return { kind: 'na', text: (opt && opt.unavailable) || 'unavailable' };
    }
    if (opt.value == null) return { kind: 'na', text: 'unavailable' };
    return { kind: 'num', value: opt.value };
  }

  function pickActiveRunId(snapshot, preferred) {
    const runs = (snapshot && snapshot.runs) || [];
    if (preferred && runs.some((r) => r.runId === preferred)) return preferred;
    let best = '';
    let ord = -1;
    for (let i = 0; i < runs.length; i++) {
      if (runs[i].ordinal > ord) {
        ord = runs[i].ordinal;
        best = runs[i].runId;
      }
    }
    return best;
  }

  function firstTradeId(pack) {
    const eq = pack && pack.report && pack.report.equity;
    if (Array.isArray(eq)) {
      for (let i = eq.length - 1; i >= 0; i--) {
        if (eq[i] && eq[i].tradeId) return eq[i].tradeId;
      }
    }
    const rows = (pack && pack.trades) || [];
    return rows[0] ? rows[0].tradeId : '';
  }

  function equityClickTradeId(point) {
    if (!point || !point.tradeId) return '';
    return point.tradeId;
  }

  function peakTradeId(report) {
    return report && report.peakTradeId ? report.peakTradeId : '';
  }

  function troughTradeId(report) {
    return report && report.troughTradeId ? report.troughTradeId : '';
  }

  function specValue(pack, key) {
    if (!pack) return undefined;
    if (key === 'periodFromMs' || key === 'periodToMs') return pack[key];
    const spec = pack.spec || {};
    return spec[key];
  }

  function settingsDiff(a, b) {
    const rows = [];
    for (let i = 0; i < DIFF_KEYS.length; i++) {
      const key = DIFF_KEYS[i][0];
      const label = DIFF_KEYS[i][1];
      const va = specValue(a, key);
      const vb = specValue(b, key);
      const same = JSON.stringify(va) === JSON.stringify(vb);
      rows.push({ key: key, label: label, a: va, b: vb, differ: !same });
    }
    return rows;
  }

  function sortValue(row, key) {
    if (key === 'entryTime') return row.entryTime;
    if (key === 'result') return row.result || '';
    if (key === 'realizedPnl') return row.realizedPnl && row.realizedPnl.value;
    if (key === 'realizedR') return row.realizedR && row.realizedR.value;
    return undefined;
  }

  function displayedTrades(pack, sortKey, sortDir) {
    const key = SORT_KEYS[sortKey] ? sortKey : 'entryTime';
    const dir = sortDir < 0 ? -1 : 1;
    const rows = ((pack && pack.trades) || []).slice();
    rows.sort((a, b) => {
      const va = sortValue(a, key);
      const vb = sortValue(b, key);
      if (va == null && vb == null) return String(a.tradeId || '').localeCompare(String(b.tradeId || ''));
      if (va == null) return 1;
      if (vb == null) return -1;
      if (va < vb) return -dir;
      if (va > vb) return dir;
      return String(a.tradeId || '').localeCompare(String(b.tradeId || ''));
    });
    return rows;
  }

  function fmtNum(v, digits) {
    if (typeof v !== 'number' || !isFinite(v)) return '—';
    return v.toFixed(digits == null ? 2 : digits);
  }

  function toneClass(v) {
    if (typeof v !== 'number' || !isFinite(v) || v === 0) return '';
    return v > 0 ? 'is-pos' : 'is-neg';
  }

  function runColor(ordinal) {
    const n = Number(ordinal);
    const i = Number.isFinite(n) && n > 0 ? (n - 1) % RUN_COLORS.length : 0;
    return RUN_COLORS[i];
  }

  function layoutFrame(opts) {
    const o = opts || {};
    const drawing = o.drawingWidth == null ? 40 : o.drawingWidth;
    const dock = o.toolDockWidth == null ? 40 : o.toolDockWidth;
    const panelW = o.panelWidth == null ? 380 : o.panelWidth;
    const panelOpen = !!o.panelOpen;
    const overlay = !!o.panelOverlay;
    const reserved = panelOpen && !overlay ? panelW : 0;
    const avail = o.availableWidth == null ? 1280 : o.availableWidth;
    const inner = Math.max(0, avail - drawing - dock - reserved);
    const btWidth = clampBtWidth(o.btWidth, inner);
    return {
      left: drawing,
      right: dock + reserved,
      inner: inner,
      btWidth: btWidth,
      chartWidth: Math.max(0, inner - btWidth),
      showInspect: !(panelOpen && !overlay),
    };
  }

  function clampBtWidth(width, inner) {
    const room = Number(inner);
    const span = Number.isFinite(room) && room > 0 ? room : BT_MIN + CHART_MIN;
    const minBt = Math.min(BT_MIN, span);
    const maxBt = Math.max(minBt, span - CHART_MIN);
    let n = Number(width);
    if (!Number.isFinite(n) || n <= 0) n = BT_DEFAULT;
    if (n < minBt) n = minBt;
    if (n > maxBt) n = maxBt;
    return Math.round(n);
  }

  function loadSplitWidth() {
    const raw = storageGet(SPLIT_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : BT_DEFAULT;
  }

  function saveSplitWidth(w) {
    storageSet(SPLIT_KEY, String(w));
  }

  function inspectDockWidth() {
    if (!lensPanelOpen() || typeof document === 'undefined') return 0;
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--star-inspection-width');
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : 380;
  }

  function workspaceAvailable() {
    if (typeof window === 'undefined') return 1280;
    return window.innerWidth || 1280;
  }

  function lensPanelOpen() {
    if (typeof ToolDock === 'undefined' || !ToolDock.isOpen()) return false;
    if (typeof document === 'undefined') return false;
    const panel = document.getElementById('star-inspection');
    if (!panel || panel.hidden) return false;
    if (panel.classList && panel.classList.contains('is-overlay')) return false;
    return true;
  }

  function syncFrame() {
    const share = lensPanelOpen();
    const frame = layoutFrame({
      panelOpen: share,
      panelOverlay: false,
      panelWidth: inspectDockWidth() || 380,
      availableWidth: workspaceAvailable(),
      btWidth: state.btWidth || loadSplitWidth(),
    });
    state.btWidth = frame.btWidth;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.style.setProperty('--bt-width', frame.btWidth + 'px');
    }
    if (root) {
      root.style.width = frame.btWidth + 'px';
      root.style.right = 'calc(var(--tool-dock-width, 40px) + var(--star-inspection-width, 0px))';
      root.style.left = 'auto';
      root.classList.toggle('bt-share-dock', share);
    }
    return frame;
  }

  function kpiHtml(report) {
    if (!report) return '';
    const wr = optionalDisplay(report.winRate);
    const pf = optionalDisplay(report.profitFactor);
    const exp = optionalDisplay(report.expectancy);
    const dd = optionalDisplay(report.maxDrawdownFraction);
    const cells = [
      ['Net PnL', { kind: 'num', value: report.netRealizedPnl, digits: 2, tone: true }, 'netPnl'],
      ['Return', { kind: 'num', value: report.totalReturnPercent, digits: 2, suffix: '%', tone: true }, 'ret'],
      ['Win rate', wr.kind === 'na' ? wr : { kind: 'num', value: wr.value * 100, digits: 1, suffix: '%' }, 'wr'],
      ['Profit factor', pf.kind === 'na' ? pf : { kind: 'num', value: pf.value, digits: 2, cls: 'is-pf' }, 'pf'],
      ['Expectancy', exp.kind === 'na' ? exp : { kind: 'num', value: exp.value, digits: 2, tone: true }, 'exp'],
      ['Max drawdown', dd.kind === 'na' ? dd : { kind: 'num', value: -(Math.abs(dd.value) * 100), digits: 2, suffix: '%', tone: true }, 'mdd'],
    ];
    return cells.map((c) => {
      const d = c[1];
      let body = '';
      let tone = '';
      if (d.kind === 'na') body = '<span class="bt-na" title="' + esc(d.text) + '">n/a</span>';
      else if (d.kind === 'text') body = esc(d.text);
      else {
        const signed = d.tone && d.value > 0 ? '+' : '';
        body = esc(signed + fmtNum(d.value, d.digits) + (d.suffix || ''));
        if (d.tone) tone = toneClass(d.value);
        if (d.cls) tone = (tone ? tone + ' ' : '') + d.cls;
      }
      return '<div class="bt-kpi ' + tone + '"' + tipAttr(c[2]) + '><span>' + esc(c[0]) + '</span><b>' + body + '</b></div>';
    }).join('');
  }

  function distHtml(report) {
    if (!report) return '';
    const wr = optionalDisplay(report.winRate);
    const wrText = wr.kind === 'na' ? '' : fmtNum(wr.value * 100, 1) + '%';
    const w = report.wins || 0;
    const l = report.losses || 0;
    let html = '<div class="bt-dash-outcomes">';
    html += '<div class="bt-closed"' + tipAttr('closed') + '><span>Closed</span><b>' + esc(report.closed || 0) + '</b></div>';
    html += '<div class="bt-outcome-row">';
    html += '<div class="bt-outcome-card">';
    html += '<div class="bt-out"' + tipAttr('w') + '><span>W</span><b class="is-pos">' + esc(w) + '</b></div>';
    html += '<div class="bt-out"' + tipAttr('l') + '><span>L</span><b class="is-neg">' + esc(report.losses || 0) + '</b></div>';
    html += '<div class="bt-out"' + tipAttr('be') + '><span>BE</span><b>' + esc(report.breakeven || 0) + '</b></div>';
    html += '<div class="bt-out"' + tipAttr('inc') + '><span>INC</span><b class="is-inc">' + esc(report.incomplete || 0) + '</b></div>';
    html += '</div>';
    html += '<div class="bt-dist"' + tipAttr('dist') + '>';
    html += '<div class="bt-dist-seg is-pos" style="flex:' + w + '"></div>';
    html += '<div class="bt-dist-seg is-neg" style="flex:' + l + '"></div>';
    if (wrText && w + l > 0) {
      const join = (100 * w / (w + l));
      html += '<span class="bt-dist-rate" style="left:' + join + '%">' + esc(wrText) + '</span>';
    }
    html += '</div></div></div>';
    return html;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function pctView(frac) {
    const n = Number(frac) * 100;
    return Number.isFinite(n) ? n : 0;
  }

  function parseMoney(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const n = Number(String(v == null ? '' : v).replace(/[$,\s]/g, ''));
    return n;
  }

  function formatMoney(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '';
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function btUnitField(labName, tip, prefix, inputHtml, suffix) {
    return '<label class="bt-field"' + tipAttr(tip) + '><span class="bt-field-lab">' + esc(labName) + '</span>' +
      '<span class="bt-field-box' + (prefix ? ' is-money' : '') + '">' +
      (prefix ? '<span class="bt-affix">' + esc(prefix) + '</span>' : '') +
      inputHtml +
      (suffix ? '<span class="bt-affix">' + esc(suffix) + '</span>' : '') +
      '</span></label>';
  }

  function stepPath(points, x, y, field) {
    const f = field || 'equity';
    if (!points || !points.length) return '';
    let d = 'M' + x(points[0].time) + ' ' + y(points[0][f]);
    for (let i = 1; i < points.length; i++) {
      d += ' H' + x(points[i].time) + ' V' + y(points[i][f]);
    }
    return d;
  }

  function fractionPercent(fr) {
    if (!fr || fr.unavailable) return null;
    if (fr.value == null) return null;
    const n = Number(fr.value);
    return Number.isFinite(n) ? n * 100 : null;
  }

  function ddDefined(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function ddUnderwater(points, x, yZero, yVal) {
    const segs = [];
    let cur = [];
    (points || []).forEach((p) => {
      if (ddDefined(p.value)) cur.push(p);
      else if (cur.length) { segs.push(cur); cur = []; }
    });
    if (cur.length) segs.push(cur);
    return segs.map((seg) => {
      const mapped = seg.map((p) => ({ time: p.time, equity: p.value }));
      const line = stepPath(mapped, x, yVal);
      return { line: line, fill: line + ' V' + yZero + ' H' + x(seg[0].time) + ' Z', pts: seg };
    });
  }

  async function api(method, url, body) {
    const res = await fetchImpl(url, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res || (typeof res.ok === 'undefined' && typeof res.text !== 'function')) {
      return res;
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = { code: 'bad_json', message: text }; }
    if (!res.ok) {
      const err = new Error((data && (data.message || data.code)) || res.statusText);
      err.code = data && data.code;
      err.status = res.status;
      err.body = data;
      throw err;
    }
    return data;
  }

  function activePack() {
    return state.packs[state.activeRunId] || null;
  }

  function isDraftModified() {
    if (!state.lastRunFingerprint) return false;
    return fingerprint(draftFromLens(), state.cfg) !== state.lastRunFingerprint;
  }

  function sessionRuns() {
    return (state.snapshot && state.snapshot.runs) || [];
  }

  function comparisonPacks() {
    const out = [];
    sessionRuns().forEach((h) => {
      const p = state.packs[h.runId];
      if (p && p.report) out.push(p);
    });
    out.sort((a, b) => (a.ordinal || 0) - (b.ordinal || 0));
    return out;
  }

  function comparisonOrder(packs) {
    return (packs || []).slice().sort((a, b) => (a.ordinal || 0) - (b.ordinal || 0));
  }

  function seriesFor(pack, mode) {
    if (mode === 'percent') {
      return (pack.equityReturnPercent || []).map((p) => ({
        time: p.time, tradeId: p.tradeId, value: p.percent, runId: pack.runId, ordinal: pack.ordinal,
      }));
    }
    return ((pack.report && pack.report.equity) || []).map((p) => ({
      time: p.time, tradeId: p.tradeId, value: p.equity, runId: pack.runId, ordinal: pack.ordinal,
    }));
  }

  function equityTradeIdAt(pack, time) {
    const eq = pack && pack.report && pack.report.equity;
    if (!Array.isArray(eq)) return '';
    for (let i = 0; i < eq.length; i++) {
      if (eq[i] && eq[i].time === time) return eq[i].tradeId || '';
    }
    return '';
  }

  function ddSeriesFor(pack, mode) {
    const rows = (pack && pack.report && pack.report.drawdown) || [];
    const eq = (pack && pack.report && pack.report.equity) || [];
    return rows.map((d, i) => {
      const cash = ddDefined(d.drawdownCash) ? d.drawdownCash : null;
      const fracPct = fractionPercent(d.drawdownFraction);
      const value = mode === 'percent' ? fracPct : cash;
      const aligned = eq[i] && eq[i].time === d.time;
      return {
        time: d.time,
        tradeId: aligned ? (eq[i].tradeId || '') : '',
        value: value,
        cash: cash,
        fracPct: fracPct,
        runId: pack.runId,
        ordinal: pack.ordinal,
        field: mode === 'percent' ? 'drawdownFraction' : 'drawdownCash',
      };
    });
  }

  function ddYRange(values) {
    let max = 0;
    for (let i = 0; i < values.length; i++) {
      if (ddDefined(values[i]) && values[i] > max) max = values[i];
    }
    if (max <= 0) max = 1;
    return { min: 0, max: max };
  }

  function starIndexFromView(view) {
    if (!view || !view.starRef) return null;
    const n = Number(view.starRef.index);
    if (!Number.isFinite(n) || n < 0 || Math.round(n) !== n) return null;
    return n;
  }

  function canOpenMicroscope(view) {
    return starIndexFromView(view) != null;
  }

  async function loadSession(preferred) {
    try {
      state.snapshot = await api('GET', '/api/research/backtests');
      state.lastError = '';
    } catch (e) {
      if (e.status === 404 || (e.code && String(e.code).indexOf('missing') >= 0)) {
        state.snapshot = emptyState().snapshot;
        state.packs = {};
        state.activeRunId = '';
        state.lastError = 'Session runs are RAM-only and were cleared (server restart). Run again.';
        paint();
        return;
      }
      state.lastError = e.message || 'session';
      paint();
      return;
    }
    const ids = sessionRuns().map((r) => r.runId);
    const keep = {};
    for (let i = 0; i < ids.length; i++) {
      if (state.packs[ids[i]]) keep[ids[i]] = state.packs[ids[i]];
      else {
        try {
          const reply = await api('GET', '/api/research/backtests/' + encodeURIComponent(ids[i]));
          const pack = reply.run || reply;
          keep[pack.runId] = pack;
        } catch (e) { /* expired */ }
      }
    }
    state.packs = keep;
    const id = pickActiveRunId(state.snapshot, preferred);
    if (id) await selectRun(id);
    else {
      state.activeRunId = '';
      state.selectedTradeId = '';
      state.inspect = null;
      paint();
    }
  }

  async function selectRun(runId) {
    if (!runId) return;
    state.packLoading = true;
    paint();
    try {
      const reply = await api('GET', '/api/research/backtests/' + encodeURIComponent(runId));
      const pack = reply.run || reply;
      state.packs[pack.runId] = pack;
      state.activeRunId = pack.runId;
      state.selectedTradeId = firstTradeId(pack);
      state.inspect = null;
      state.inspectError = '';
      state.lastError = '';
    } catch (e) {
      if (e.code === 'missing_run' || e.status === 404) {
        state.lastError = 'Session run expired. Session storage is not durable.';
        state.activeRunId = '';
      } else state.lastError = e.message || 'pack';
    }
    state.packLoading = false;
    paint();
  }

  async function loadInspect() {
    const runId = state.activeRunId;
    const tradeId = state.selectedTradeId;
    const seq = ++inspectSeq;
    state.inspect = null;
    state.inspectError = '';
    state.inspectPending = !!(runId && tradeId);
    if (!runId || !tradeId) {
      state.inspectPending = false;
      paint();
      return;
    }
    paint();
    try {
      const reply = await api('GET', '/api/research/backtests/' + encodeURIComponent(runId) + '/trades/' + encodeURIComponent(tradeId));
      if (seq !== inspectSeq || state.activeRunId !== runId || state.selectedTradeId !== tradeId) return;
      state.inspect = reply.view || reply;
      state.inspectError = '';
    } catch (e) {
      if (seq !== inspectSeq || state.activeRunId !== runId || state.selectedTradeId !== tradeId) return;
      state.inspectError = e.message || 'inspect';
    }
    state.inspectPending = false;
    paint();
  }

  function selectTrade(tradeId, scroll) {
    state.selectedTradeId = tradeId || '';
    paint();
    if (scroll && root) {
      const row = root.querySelector('[data-trade-id="' + String(tradeId).replace(/"/g, '') + '"]');
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    }
  }

  function unixSec(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
  }

  function markerId(runId, tradeId) {
    return 'bt:' + encodeURIComponent(runId || '') + ':' + encodeURIComponent(tradeId || '');
  }

  function parseMarkerId(id) {
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.parseBacktestMarkerId === 'function') {
      return ChartAdapter.parseBacktestMarkerId(id);
    }
    const s = String(id || '');
    if (s.indexOf('bt:') !== 0) return null;
    const parts = s.slice(3).split(':');
    if (parts.length < 2) return null;
    try {
      const runId = decodeURIComponent(parts[0]);
      const tradeId = decodeURIComponent(parts[1]);
      if (!runId || !tradeId) return null;
      return { runId: runId, tradeId: tradeId };
    } catch {
      return null;
    }
  }

  function overlayPayload(pack, view) {
    const runId = pack && pack.runId;
    const selected = view && view.tradeId ? view.tradeId : state.selectedTradeId;
    const markers = [];
    ((pack && pack.trades) || []).forEach((t) => {
      if (!t || !t.tradeId) return;
      const sel = t.tradeId === selected;
      const entryT = unixSec(t.entryTime);
      const id = markerId(runId, t.tradeId);
      if (entryT != null) {
        markers.push({
          time: entryT,
          position: 'belowBar',
          color: sel ? '#42a5f5' : 'rgba(66,165,245,0.4)',
          shape: 'arrowUp',
          id: id,
          text: sel ? 'E' : '',
        });
      }
      const closed = t.status === 'closed' && t.exitTime;
      if (closed) {
        const exitT = unixSec(t.exitTime);
        if (exitT != null) {
          markers.push({
            time: exitT,
            position: 'aboveBar',
            color: sel ? '#ef5350' : 'rgba(239,83,80,0.35)',
            shape: 'arrowDown',
            id: id,
            text: sel ? 'X' : '',
          });
        }
      }
    });
    const levels = [];
    if (view) {
      if (typeof view.stopPrice === 'number' && isFinite(view.stopPrice)) {
        levels.push({ price: view.stopPrice, color: '#ef5350', title: 'SL' });
      }
      if (typeof view.tpPrice === 'number' && isFinite(view.tpPrice)) {
        levels.push({ price: view.tpPrice, color: '#26a69a', title: 'TP' });
      }
    }
    return { markers: markers, levels: levels };
  }

  function applyTradeOverlay(pack, view) {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.applyBacktestOverlay !== 'function') return false;
    return ChartAdapter.applyBacktestOverlay(overlayPayload(pack, view));
  }

  function clearTradeOverlay() {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.applyBacktestOverlay !== 'function') return;
    ChartAdapter.applyBacktestOverlay({ markers: [], levels: [] });
  }

  function restoreOrdinaryCharts() {
    clearTradeOverlay();
    if (typeof TimeCamera !== 'undefined' && typeof TimeCamera.proposeFreshLive === 'function') {
      TimeCamera.proposeFreshLive({});
    }
  }

  function clearMicroscopeBacktest() {
    if (typeof StarInspection !== 'undefined' && typeof StarInspection.clearBacktestExecution === 'function') {
      StarInspection.clearBacktestExecution();
    }
  }

  function armMicroscopeBacktest(view) {
    if (typeof StarInspection !== 'undefined' && typeof StarInspection.armBacktestExecution === 'function') {
      StarInspection.armBacktestExecution(view);
    }
  }

  async function handoffChartPoint(runId, tradeId) {
    if (!tradeId) {
      state.lastError = 'This point has no trade';
      clearMicroscopeBacktest();
      paint();
      return false;
    }
    const seq = ++inspectSeq;
    if (runId && runId !== state.activeRunId) {
      await selectRun(runId);
    }
    state.selectedTradeId = tradeId;
    try {
      const reply = await api('GET', '/api/research/backtests/' + encodeURIComponent(state.activeRunId) + '/trades/' + encodeURIComponent(tradeId));
      if (seq !== inspectSeq) return false;
      const view = reply.view || reply;
      state.inspect = view;
      const idx = starIndexFromView(view);
      if (idx == null) {
        state.lastError = 'Microscope unavailable: starRef.index missing';
        clearMicroscopeBacktest();
        paint();
        return false;
      }
      state.lastError = '';
      armMicroscopeBacktest(view);
      applyTradeOverlay(activePack(), view);
      paint();
      if (typeof ToolDock !== 'undefined' && typeof ToolDock.setDest === 'function') {
        ToolDock.setDest('inspect');
      }
      if (typeof StarResearch !== 'undefined' && typeof StarResearch.selectNumber === 'function') {
        return StarResearch.selectNumber(idx + 1);
      }
      state.lastError = 'Microscope selection API unavailable';
      clearMicroscopeBacktest();
      paint();
      return false;
    } catch (e) {
      if (seq !== inspectSeq) return false;
      state.lastError = e.message || 'inspect';
      clearMicroscopeBacktest();
      paint();
      return false;
    }
  }

  async function runNow() {
    if (state.running) return;
    const cap = state.snapshot && state.snapshot.runCapacity || 8;
    if ((state.snapshot.runCount || 0) >= cap) {
      state.lastError = 'session_full: delete a run to free a slot';
      paint();
      return;
    }
    const prevId = state.activeRunId;
    const prevPack = activePack();
    const draft = draftFromLens();
    const submitted = buildPostBody(draft, state.cfg);
    state.lastSubmitted = submitted;
    state.running = true;
    state.lastError = '';
    paint();
    try {
      const pack = await api('POST', '/api/research/backtests', submitted);
      state.packs[pack.runId] = pack;
      state.activeRunId = pack.runId;
      state.lastRunFingerprint = fingerprint(draft, Object.assign({}, state.cfg));
      state.selectedTradeId = firstTradeId(pack);
      state.inspect = null;
      await loadSession(pack.runId);
    } catch (e) {
      state.activeRunId = prevId;
      if (prevPack) state.packs[prevId] = prevPack;
      state.lastError = (e.code ? e.code + ': ' : '') + (e.message || 'run failed');
      paint();
    }
    state.running = false;
    paint();
    if (state.selectedTradeId && state.activeRunId === (activePack() && activePack().runId)) await loadInspect();
  }

  async function deleteRun(runId) {
    if (!runId) return;
    try {
      const reply = await api('DELETE', '/api/research/backtests/' + encodeURIComponent(runId));
      if (reply.session) state.snapshot = reply.session;
      delete state.packs[runId];
      state.lastError = '';
      if (state.activeRunId === runId) {
        const next = pickActiveRunId(state.snapshot, '');
        if (next) await selectRun(next);
        else {
          state.activeRunId = '';
          state.selectedTradeId = '';
          state.inspect = null;
          paint();
        }
      } else paint();
    } catch (e) {
      state.lastError = (e.code ? e.code + ': ' : '') + (e.message || 'delete');
      paint();
    }
  }

  async function pinActive(on) {
    const id = state.activeRunId;
    if (!id) return;
    try {
      const reply = await api(on ? 'POST' : 'DELETE', '/api/research/backtests/' + encodeURIComponent(id) + '/pin');
      if (reply.session) state.snapshot = reply.session;
      state.lastError = '';
    } catch (e) {
      state.lastError = (e.code ? e.code + ': ' : '') + (e.message || 'pin');
    }
    paint();
  }

  function readCfgFromForm() {
    if (!root) return;
    const g = (name) => {
      const el = root.querySelector('[data-bt="' + name + '"]');
      return el ? el.value : state.cfg[name];
    };
    state.cfg.symbol = g('symbol');
    state.cfg.market = g('market');
    state.cfg.targetR = Number(g('targetR'));
    state.cfg.sizingMode = g('sizingMode');
    const allocPct = Number(g('allocationPct'));
    if (Number.isFinite(allocPct)) state.cfg.allocationFraction = allocPct / 100;
    const riskPct = Number(g('riskPct'));
    if (Number.isFinite(riskPct)) state.cfg.riskFraction = riskPct / 100;
    const eq = parseMoney(g('startingEquity'));
    if (Number.isFinite(eq) && eq > 0) state.cfg.startingEquity = eq;
    state.cfg.holdBars = Number(g('holdBars')) || 0;
    state.cfg.concurrentMode = g('concurrentMode');
    const commPct = Number(g('commissionPct'));
    if (Number.isFinite(commPct)) state.cfg.takerRate = commPct / 100;
    state.cfg.entrySlippageBps = Number(g('entrySlippageBps'));
    state.cfg.exitSlippageBps = Number(g('exitSlippageBps'));
    state.cfg.periodPreset = g('periodPreset');
    if (!state.cfg.periodPreset) {
      state.cfg.periodFromMs = utcFromInput(g('periodFrom'));
      state.cfg.periodToMs = utcFromInput(g('periodTo'));
    }
    saveNextRunCfg();
  }

  function utcFromInput(v) {
    if (!v) return 0;
    if (/^\d+$/.test(v)) return Number(v);
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (!m) return 0;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0));
  }

  function utcInputValue(ms) {
    if (!ms) return '';
    return new Date(ms).toISOString().slice(0, 16);
  }

  function editLens() {
    const pack = activePack();
    const snap = pack && pack.lens;
    if (snap) {
      let dirty = false;
      if (typeof StarLens !== 'undefined' && typeof StarLens.isDirty === 'function') {
        const lensRoot = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
        dirty = StarLens.isDirty(lensRoot);
      }
      if (dirty) {
        const ok = typeof window !== 'undefined' && window.confirm
          ? window.confirm('Replace the unsaved Lens draft with this run’s snapshot?')
          : true;
        if (!ok) {
          if (typeof ToolDock !== 'undefined' && typeof ToolDock.setDest === 'function') ToolDock.setDest('lens');
          return;
        }
      }
      if (typeof StarLens !== 'undefined' && typeof StarLens.applyDraftPayload === 'function') {
        StarLens.applyDraftPayload(snap);
      }
    }
    if (typeof ToolDock !== 'undefined' && typeof ToolDock.setDest === 'function') {
      ToolDock.setDest('lens');
    }
  }

  function timeRange(seriesList) {
    const pts = [];
    seriesList.forEach((list) => (list || []).forEach((p) => { if (p && p.time) pts.push(p.time); }));
    if (!pts.length) return { min: 0, max: 1 };
    return { min: Math.min.apply(null, pts), max: Math.max.apply(null, pts) };
  }

  function yRange(values) {
    if (!values.length) return { min: 0, max: 1 };
    let min = Math.min.apply(null, values);
    let max = Math.max.apply(null, values);
    if (min === max) { min -= 1; max += 1; }
    return { min: min, max: max };
  }

  function chartSvg(pack, overlays) {
    const w = 720, h = 188, padL = 48, padR = 12, padT = 10, padB = 28;
    const mode = state.chartMode === 'cash' ? 'cash' : 'percent';
    const packs = comparisonOrder((overlays && overlays.length ? overlays : comparisonPacks()).concat([pack]).filter(Boolean)
      .reduce((acc, p) => {
        if (!acc.some((x) => x.runId === p.runId)) acc.push(p);
        return acc;
      }, []));
    const series = packs.map((p) => ({ pack: p, pts: seriesFor(p, mode) }));
    const tr = timeRange(series.map((s) => s.pts));
    const vals = [];
    series.forEach((s) => s.pts.forEach((p) => { if (typeof p.value === 'number') vals.push(p.value); }));
    const yr = yRange(vals);
    const x = (t) => padL + (tr.max === tr.min ? 0 : (t - tr.min) / (tr.max - tr.min) * (w - padL - padR));
    const y = (v) => h - padB - (v - yr.min) / (yr.max - yr.min) * (h - padT - padB);
    const unit = mode === 'percent' ? '%' : '$';
    let svg = '<div class="bt-panel"' + tipAttr('equity') + '><header>Equity Curves <span>' + (mode === 'percent' ? 'Go return %' : 'Go cash equity') + '</span>' +
      '<div class="bt-mode"><button type="button" data-act="mode" data-mode="percent"' + (mode === 'percent' ? ' class="is-on"' : '') + tipAttr('pct') + '>%</button>' +
      '<button type="button" data-act="mode" data-mode="cash"' + (mode === 'cash' ? ' class="is-on"' : '') + tipAttr('cash') + '>$</button></div></header>';
    svg += '<svg class="bt-eq" viewBox="0 0 ' + w + ' ' + h + '" data-chart="equity">';
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const t = tr.min + (tr.max - tr.min) * (i / ticks);
      const xv = x(t);
      svg += '<line class="bt-grid" x1="' + xv + '" y1="' + padT + '" x2="' + xv + '" y2="' + (h - padB) + '"/>';
      svg += '<text class="bt-axis" x="' + xv + '" y="' + (h - 8) + '" text-anchor="middle">' + esc(formatDay(t)) + '</text>';
    }
    for (let i = 0; i <= 3; i++) {
      const v = yr.min + (yr.max - yr.min) * (i / 3);
      const yv = y(v);
      svg += '<text class="bt-axis" x="' + (padL - 6) + '" y="' + (yv + 3) + '" text-anchor="end">' +
        esc((mode === 'percent' ? fmtNum(v, 2) : fmtNum(v, 0)) + unit) + '</text>';
    }
    series.forEach((s) => {
      const color = runColor(s.pack.ordinal);
      const active = s.pack.runId === pack.runId;
      const mapped = s.pts.map((p) => ({ time: p.time, equity: p.value, tradeId: p.tradeId }));
      svg += '<path data-run="' + esc(s.pack.runId) + '" class="' + (active ? 'bt-eq-active' : 'bt-eq-cmp') +
        '" stroke="' + color + '" d="' + esc(stepPath(mapped, x, y)) + '" fill="none"/>';
      s.pts.forEach((p) => {
        const peak = s.pack.runId === pack.runId && pack.report && p.time === pack.report.peakTime;
        svg += '<circle data-trade="' + esc(p.tradeId || '') + '" data-run="' + esc(s.pack.runId) +
          '" data-time="' + esc(p.time) + '" data-val="' + esc(p.value) + '" data-mark="' + (peak ? 'peak' : '') +
          '" cx="' + x(p.time) + '" cy="' + y(p.value) +
          '" r="' + (peak ? 5.5 : (active ? 3.6 : 2.6)) + '" fill="' + color + '"' +
          (peak ? ' class="bt-mark-peak"' : '') + '/>';
      });
    });
    svg += '</svg><div class="bt-legend">';
    series.forEach((s) => {
      svg += '<span class="bt-leg' + (s.pack.runId === pack.runId ? ' is-on' : '') + '"><i style="background:' +
        runColor(s.pack.ordinal) + '"></i>#' + esc(s.pack.ordinal) + '</span>';
    });
    svg += '</div><div class="bt-tip" data-bt-tip hidden></div></div>';

    const dh = 120;
    const ddPts = ddSeriesFor(pack, mode);
    const ddVals = ddPts.map((p) => p.value);
    const dyr = ddYRange(ddVals);
    const plotH = dh - padT - padB;
    const yd = (v) => padT + (dyr.max === 0 ? 0 : (v / dyr.max) * plotH);
    const ddUnit = mode === 'percent' ? '%' : '$';
    svg += '<div class="bt-panel bt-panel-dd"' + tipAttr('dd') + '><header>Drawdown <span>' +
      (mode === 'percent' ? 'Go drawdownFraction' : 'Go drawdownCash') + '</span></header>';
    svg += '<svg class="bt-dd" viewBox="0 0 ' + w + ' ' + dh + '" data-chart="drawdown" data-dd-run="' +
      esc(pack.runId || '') + '">';
    for (let i = 0; i <= ticks; i++) {
      const t = tr.min + (tr.max - tr.min) * (i / ticks);
      const xv = x(t);
      svg += '<line class="bt-grid" x1="' + xv + '" y1="' + padT + '" x2="' + xv + '" y2="' + (dh - padB) + '"/>';
      svg += '<text class="bt-axis" x="' + xv + '" y="' + (dh - 8) + '" text-anchor="middle">' + esc(formatDay(t)) + '</text>';
    }
    for (let i = 0; i <= 3; i++) {
      const v = dyr.max * (i / 3);
      svg += '<text class="bt-axis" x="' + (padL - 6) + '" y="' + (yd(v) + 3) + '" text-anchor="end">' +
        esc((v === 0 ? '0' : ('-' + fmtNum(v, mode === 'percent' ? 1 : 0))) + ddUnit) + '</text>';
    }
    svg += '<line class="bt-zero" x1="' + padL + '" y1="' + yd(0) + '" x2="' + (w - padR) + '" y2="' + yd(0) + '"' +
      tipAttr('ddZero') + '/>';
    ddUnderwater(ddPts, x, yd(0), yd).forEach((seg) => {
      svg += '<path class="bt-dd-fill" d="' + esc(seg.fill) + '"/>';
      svg += '<path class="bt-dd-line" data-run="' + esc(pack.runId) + '" d="' + esc(seg.line) + '" fill="none"/>';
    });
    ddPts.forEach((p) => {
      if (!ddDefined(p.value)) return;
      const trough = pack.report && p.time === pack.report.troughTime;
      svg += '<circle data-trade="' + esc(p.tradeId || '') + '" data-run="' + esc(pack.runId) +
        '" data-time="' + esc(p.time) + '" data-val="' + esc(p.value) + '" data-kind="dd"' +
        (ddDefined(p.cash) ? ' data-dd-cash="' + esc(p.cash) + '"' : '') +
        (ddDefined(p.fracPct) ? ' data-dd-frac="' + esc(p.fracPct) + '"' : '') +
        (trough ? ' data-mark="maxdd" class="bt-mark-dd"' : '') +
        ' cx="' + x(p.time) + '" cy="' + yd(p.value) + '" r="' + (trough ? 5 : 3) +
        '" fill="#ef5350"/>';
    });
    svg += '</svg></div>';
    return svg;
  }

  function sortMark(key) {
    if (state.sortKey !== key) return '';
    return state.sortDir > 0 ? ' ▲' : ' ▼';
  }

  function ledgerHtml(pack, collapsed) {
    const rows = displayedTrades(pack, state.sortKey, state.sortDir);
    const cols = [
      { key: 'entryTime', label: 'Date', sort: true, tip: 'date' },
      { key: 'side', label: 'Side', sort: false, tip: 'side' },
      { key: 'entryPrice', label: 'Entry', sort: false, tip: 'entry' },
      { key: 'stopPrice', label: 'SL', sort: false, tip: 'sl' },
      { key: 'tpPrice', label: 'TP', sort: false, tip: 'tp' },
      { key: 'status', label: 'Status', sort: false, tip: 'status' },
      { key: 'realizedR', label: 'PnL (R)', sort: true, tip: 'r' },
      { key: 'realizedPnl', label: 'PnL', sort: true, tip: 'pnl' },
      { key: 'result', label: 'Result', sort: true, tip: 'result' },
    ];
    let h = '<table class="bt-ledger"><thead><tr>';
    h += '<th class="bt-fold-th"><button type="button" class="bt-collapse" data-act="jfold"' + tipAttr('fold') + '>' +
      (collapsed ? '▸' : '▾') + '</button></th>';
    cols.forEach((c) => {
      h += c.sort
        ? '<th data-sort="' + c.key + '"' + tipAttr(c.tip) + '>' + c.label + sortMark(c.key) + '</th>'
        : '<th' + tipAttr(c.tip) + '>' + c.label + '</th>';
    });
    h += '</tr></thead>';
    if (collapsed) return h + '</table>';
    h += '<tbody>';
    rows.forEach((r) => {
      const sel = r.tradeId === state.selectedTradeId ? ' class="is-sel"' : '';
      // extra empty cell aligns with fold control
      const pnl = optionalDisplay(r.realizedPnl);
      const rr = optionalDisplay(r.realizedR);
      const pnlCls = pnl.kind === 'na' ? 'bt-na' : toneClass(pnl.value);
      const st = r.status === 'open_incomplete' ? 'incomplete' : r.status;
      const res = r.result || (st === 'incomplete' ? 'Incomplete' : '');
      const resCls = res === 'Win' ? 'is-pos' : res === 'Loss' ? 'is-neg' : res === 'Incomplete' ? 'is-inc' : '';
      h += '<tr data-trade-id="' + esc(r.tradeId) + '"' + sel + '><td></td>' +
        td(formatStamp(r.entryTime)) +
        '<td><span class="bt-side bt-side-' + esc(r.side) + '">' + esc(r.side) + '</span></td>' +
        td(fmtNum(r.entryPrice, 2)) +
        td(r.stopPrice == null ? '—' : fmtNum(r.stopPrice, 2)) +
        td(r.tpPrice == null ? '—' : fmtNum(r.tpPrice, 2)) +
        '<td><span class="bt-st bt-st-' + esc(st) + '">' + esc(st) + '</span></td>' +
        '<td' + (rr.kind === 'na' ? ' class="bt-na"' : '') + '>' + esc(rr.kind === 'na' ? '—' : fmtNum(rr.value, 2)) + '</td>' +
        '<td class="' + pnlCls + '">' + esc(pnl.kind === 'na' ? '—' : ((pnl.value > 0 ? '+' : '') + fmtNum(pnl.value, 2))) + '</td>' +
        '<td class="' + resCls + '">' + esc(res || '—') + '</td>' +
        '</tr>';
    });
    return h + '</tbody></table>';
  }

  function td(v, na) {
    return '<td' + (na ? ' class="bt-na"' : '') + '>' + esc(v) + '</td>';
  }

  function frozenIdentity(pack) {
    if (!pack) return '';
    const spec = pack.spec || {};
    return '<div class="bt-frozen">#' + esc(pack.ordinal) + ' · ' + esc(spec.Symbol || '') +
      ' · Target ' + esc(spec.TargetR) + 'R · period ' + esc(formatStamp(pack.periodFromMs)) +
      ' → ' + esc(formatStamp(pack.periodToMs)) +
      (pack.periodPreset ? ' (' + esc(pack.periodPreset) + ')' : '') +
      ' · members ' + esc(pack.membersAfterPeriod) + '/' + esc(pack.membersBeforePeriod) +
      ' · lens ' + esc(pack.lens && pack.lens.source ? pack.lens.source : '—') +
      '</div>';
  }

  function paint() {
    if (!root) return;
    if (journalDrag) return;
    hideHelpTip();
    const pack = activePack();
    const cfg = state.cfg;
    const runs = sessionRuns();
    const overlays = comparisonPacks();
    const frozen = pack && !isDraftModified();
    const full = (state.snapshot.runCount || 0) >= (state.snapshot.runCapacity || 8);
    root.hidden = !state.open;
    if (!state.open) return;
    let strip = '<div class="bt-strip">';
    strip += '<button type="button" class="bt-close" data-act="close"' + tipAttr('charts') + '>Charts</button>';
    strip += '<b>Backtester</b>';
    strip += '<span class="bt-src">' + esc(draftFromLens().source) + '</span>';
    strip += '<select data-bt="periodPreset"' + tipAttr('period') + '>';
    PRESETS.forEach((p) => {
      strip += '<option value="' + esc(p.id) + '"' + (cfg.periodPreset === p.id ? ' selected' : '') + '>' + p.label + '</option>';
    });
    strip += '</select>';
    if (!cfg.periodPreset) {
      strip += '<input data-bt="periodFrom" type="text" placeholder="from" value="' + esc(utcInputValue(cfg.periodFromMs)) + '"' + tipAttr('period') + '/>';
      strip += '<input data-bt="periodTo" type="text" placeholder="to" value="' + esc(utcInputValue(cfg.periodToMs)) + '"' + tipAttr('period') + '/>';
    }
    strip += '<input data-bt="symbol" value="' + esc(cfg.symbol) + '" size="8"' + tipAttr('symbol') + '/>';
    strip += '<span' + tipAttr('interval') + '>15m</span>';
    strip += '<select data-bt="targetR"' + tipAttr('targetR') + '><option value="1"' + (cfg.targetR === 1 ? ' selected' : '') + '>1R</option>' +
      '<option value="2"' + (cfg.targetR === 2 ? ' selected' : '') + '>2R</option>' +
      '<option value="3"' + (cfg.targetR === 3 ? ' selected' : '') + '>3R</option></select>';
    strip += '<div class="bt-acct">';
    strip += '<label class="bt-field bt-field-mode"' + tipAttr('sizing') + '><span class="bt-field-lab">Method</span>' +
      '<select class="bt-acct-mode" data-bt="sizingMode"><option value="capitalAllocation"' + (cfg.sizingMode === 'capitalAllocation' ? ' selected' : '') + '>Allocation</option>' +
      '<option value="riskPercent"' + (cfg.sizingMode === 'riskPercent' ? ' selected' : '') + '>Risk</option></select></label>';
    if (cfg.sizingMode === 'riskPercent') {
      strip += btUnitField('Risk', 'risk', '',
        '<input data-bt="riskPct" type="number" step="any" min="0" value="' + esc(pctView(cfg.riskFraction)) + '"/>', '%');
    } else {
      strip += btUnitField('Position', 'alloc', '',
        '<input data-bt="allocationPct" type="number" step="any" min="0" value="' + esc(pctView(cfg.allocationFraction)) + '"/>', '%');
    }
    strip += btUnitField('Capital', 'startEq', '$',
      '<input data-bt="startingEquity" type="text" inputmode="decimal" value="' + esc(formatMoney(cfg.startingEquity)) + '"/>', '');
    strip += '</div>';
    strip += '<button type="button" class="bt-run" data-act="run"' + (state.running || full ? ' disabled' : '') + tipAttr('run') + '>' +
      (state.running ? 'Running…' : (full ? 'Session full' : 'Run')) + '</button>';
    strip += '<button type="button" data-act="sheet"' + tipAttr('settings') + '>Settings</button>';
    strip += '<button type="button" data-act="lens"' + tipAttr('lens') + '>Edit Lens</button>';
    strip += '</div>';

    if (state.sheetOpen) {
      strip += '<div class="bt-sheet">';
      strip += lab('Holding period (bars)', '<input data-bt="holdBars" type="number" min="0" step="1" value="' + esc(cfg.holdBars) + '"' + tipAttr('hold') + '/>');
      strip += lab('Commission per fill %', '<input data-bt="commissionPct" type="number" step="any" value="' + esc(pctView(cfg.takerRate)) + '"' + tipAttr('commission') + '/>');
      strip += lab('Entry slip bps', '<input data-bt="entrySlippageBps" type="number" step="any" value="' + esc(cfg.entrySlippageBps) + '"' + tipAttr('eslip') + '/>');
      strip += lab('Exit slip bps', '<input data-bt="exitSlippageBps" type="number" step="any" value="' + esc(cfg.exitSlippageBps) + '"' + tipAttr('xslip') + '/>');
      strip += lab('Concurrency', '<select data-bt="concurrentMode"' + tipAttr('conc') + '><option value="ignore"' + (cfg.concurrentMode === 'ignore' ? ' selected' : '') + '>Ignore</option><option value="independent"' + (cfg.concurrentMode === 'independent' ? ' selected' : '') + '>Independent</option></select>');
      strip += lab('Market', '<input data-bt="market" value="' + esc(cfg.market) + '"' + tipAttr('market') + '/>');
      strip += '</div>';
    }

    let chips = '<div class="bt-pins">';
    runs.forEach((r) => {
      const on = r.runId === state.activeRunId;
      chips += '<span class="bt-chip' + (on ? ' is-on' : '') + '" style="--bt-run:' + runColor(r.ordinal) + '">' +
        '<button type="button" data-act="run-sel" data-run="' + esc(r.runId) + '"' + tipAttr('chip') + '>#' + esc(r.ordinal) + '</button>' +
        '<button type="button" class="bt-x" data-act="del" data-run="' + esc(r.runId) + '"' + tipAttr('del') + '>×</button></span>';
    });
    chips += '<span class="bt-cap"' + tipAttr('cap') + '>' + (state.snapshot.runCount || 0) + '/' + (state.snapshot.runCapacity || 8) + ' runs</span>';
    chips += '<span class="bt-ident"' + tipAttr(frozen ? 'frozen' : 'draft') + '>' + (frozen ? 'Selected run frozen' : (pack ? 'Next-run draft differs from last POST' : 'No run')) + '</span>';
    chips += '</div>';

    let main = '<div class="bt-main">';
    if (state.lastError) main += '<div class="bt-err">' + esc(state.lastError) + '</div>';
    if (!pack) {
      main += '<div class="bt-empty">No session run. Configure the next-run strip and Run the current Lens draft. Up to eight runs stay in this process until you delete them.</div>';
    } else {
      main += frozenIdentity(pack);
      main += '<div class="bt-dash">' + kpiHtml(pack.report) + distHtml(pack.report) + '</div>';
      main += '<div class="bt-charts">' + chartSvg(pack, overlays) + '</div>';
    }
    main += '</div>';

    const jh = state.journalCollapsed ? 36 : state.journalHeight;
    let ledger = pack
      ? '<div class="bt-ledger-wrap' + (state.journalCollapsed ? ' is-collapsed' : '') + '" style="height:' + jh + 'px">' +
        '<div class="bt-journal-handle" data-act="jdrag"' + tipAttr('resize') + '></div>' +
        '<div class="bt-ledger-scroll">' + ledgerHtml(pack, state.journalCollapsed) + '</div></div>'
      : '';

    const shell = root.querySelector('[data-bt-shell]');
    if (shell) shell.innerHTML = strip + chips + '<div class="bt-body">' + main + '</div>' + ledger;
    else root.innerHTML = strip + chips + '<div class="bt-body">' + main + '</div>' + ledger;
    syncFrame();
  }

  function lab(name, inner) {
    return '<label>' + esc(name) + ' ' + inner + '</label>';
  }

  function onClick(ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    const act = t.closest('[data-act]');
    if (act) {
      const name = act.getAttribute('data-act');
      if (name === 'close') { setOpen(false); return; }
      if (name === 'run') { readCfgFromForm(); runNow(); return; }
      if (name === 'sheet') { readCfgFromForm(); setSettingsOpen(!state.sheetOpen); paint(); return; }
      if (name === 'jdrag') return;
      if (name === 'lens') { editLens(); return; }
      if (name === 'run-sel') { selectRun(act.getAttribute('data-run')); return; }
      if (name === 'del') {
        const id = act.getAttribute('data-run');
        const ok = typeof window !== 'undefined' && window.confirm
          ? window.confirm('Delete run #' + ((sessionRuns().find((r) => r.runId === id) || {}).ordinal || '') + ' from this session?')
          : true;
        if (ok) deleteRun(id);
        return;
      }
      if (name === 'mode') {
        state.chartMode = act.getAttribute('data-mode') === 'cash' ? 'cash' : 'percent';
        paint();
        return;
      }
      if (name === 'jfold') {
        state.journalCollapsed = !state.journalCollapsed;
        saveJournalPrefs();
        paint();
        return;
      }
    }
    const th = t.closest('[data-sort]');
    if (th) {
      const key = th.getAttribute('data-sort');
      if (!SORT_KEYS[key]) return;
      if (state.sortKey === key) state.sortDir *= -1;
      else { state.sortKey = key; state.sortDir = 1; }
      paint();
      if (state.selectedTradeId && root) {
        const row = root.querySelector('[data-trade-id="' + String(state.selectedTradeId).replace(/"/g, '') + '"]');
        if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    const tr = t.closest('[data-trade-id]');
    if (tr && tr.tagName === 'TR') {
      handoffChartPoint(state.activeRunId, tr.getAttribute('data-trade-id'));
      return;
    }
    const dot = t.closest('[data-trade]');
    if (dot) {
      const run = dot.getAttribute('data-run');
      const trade = dot.getAttribute('data-trade');
      handoffChartPoint(run, trade);
    }
  }

  function onMove(ev) {
    if (!root) return;
    const svg = ev.target && ev.target.closest && ev.target.closest('svg[data-chart]');
    const tip = root.querySelector('[data-bt-tip]');
    if (!svg || !tip) {
      if (tip) tip.hidden = true;
      return;
    }
    const dot = ev.target.closest('circle[data-run]');
    if (!dot) { tip.hidden = true; return; }
    const runId = dot.getAttribute('data-run');
    const pack = state.packs[runId];
    const mode = state.chartMode === 'cash' ? 'cash' : 'percent';
    const val = dot.getAttribute('data-val');
    const time = Number(dot.getAttribute('data-time'));
    const trade = dot.getAttribute('data-trade');
    const kind = dot.getAttribute('data-kind');
    tip.hidden = false;
    if (kind === 'dd') {
      const frac = dot.getAttribute('data-dd-frac');
      const cash = dot.getAttribute('data-dd-cash');
      const fracTxt = frac == null || frac === '' ? 'n/a' : ('-' + fmtNum(Number(frac), 2) + '%');
      const cashTxt = cash == null || cash === '' ? 'n/a' : ('-' + fmtNum(Number(cash), 2));
      tip.innerHTML = esc(formatStamp(time)) +
        '<div>DD ' + esc(fracTxt) + ' · ' + esc(cashTxt) + '</div>' +
        (trade ? '<div>' + esc(trade) + '</div>' : '');
      return;
    }
    tip.innerHTML = '<b>#' + esc(pack && pack.ordinal) + '</b> ' + esc(formatStamp(time)) +
      '<div>' + esc(mode === 'percent' ? val + '%' : val) + (trade ? ' · ' + esc(trade) : '') + '</div>';
  }

  function onKey(ev) {
    if (!state.open || !root) return;
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const pack = activePack();
    if (!pack) return;
    const rows = displayedTrades(pack, state.sortKey, state.sortDir);
    let i = rows.findIndex((r) => r.tradeId === state.selectedTradeId);
    if (ev.key === 'ArrowDown') i += 1;
    else i -= 1;
    if (i < 0 || i >= rows.length) return;
    ev.preventDefault();
    handoffChartPoint(state.activeRunId, rows[i].tradeId);
  }

  function onChange(ev) {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-bt')) {
      readCfgFromForm();
      paint();
    }
  }

  function openMicroscope() {
    return handoffChartPoint(state.activeRunId, state.selectedTradeId);
  }

  function onPointerDown(ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    const split = t.closest('[data-act="split"]');
    if (split) {
      ev.preventDefault();
      if (split.setPointerCapture) split.setPointerCapture(ev.pointerId);
      split.classList.add('is-drag');
      splitDrag = { id: ev.pointerId, x: ev.clientX, w: state.btWidth || loadSplitWidth() };
      return;
    }
    const handle = t.closest('[data-act="jdrag"]');
    if (!handle || state.journalCollapsed) return;
    ev.preventDefault();
    if (handle.setPointerCapture) handle.setPointerCapture(ev.pointerId);
    journalDrag = { id: ev.pointerId, y: ev.clientY, h: state.journalHeight };
  }

  function onPointerMove(ev) {
    if (splitDrag && ev.pointerId === splitDrag.id) {
      ev.preventDefault();
      const share = lensPanelOpen();
      const frame = layoutFrame({
        panelOpen: share,
        panelOverlay: false,
        panelWidth: inspectDockWidth() || 380,
        availableWidth: workspaceAvailable(),
        btWidth: splitDrag.w - (ev.clientX - splitDrag.x),
      });
      state.btWidth = frame.btWidth;
      syncFrame();
      return;
    }
    if (!journalDrag || ev.pointerId !== journalDrag.id) return;
    ev.preventDefault();
    state.journalHeight = clampJournalHeight(journalDrag.h + (journalDrag.y - ev.clientY));
    if (root) {
      const wrap = root.querySelector('.bt-ledger-wrap');
      if (wrap) wrap.style.height = state.journalHeight + 'px';
    }
  }

  function onPointerUp(ev) {
    if (splitDrag && ev.pointerId === splitDrag.id) {
      const el = root && root.querySelector('[data-act="split"]');
      if (el) el.classList.remove('is-drag');
      splitDrag = null;
      saveSplitWidth(state.btWidth);
      return;
    }
    if (!journalDrag || ev.pointerId !== journalDrag.id) return;
    journalDrag = null;
    saveJournalPrefs();
  }

  function hideHelpTip() {
    if (helpTimer) {
      helpClearImpl(helpTimer);
      helpTimer = null;
    }
    helpKey = '';
    helpShown = '';
    if (typeof document !== 'undefined') {
      const el = document.getElementById('bt-help-tip');
      if (el) el.hidden = true;
    }
  }

  function ensureHelpTip() {
    if (typeof document === 'undefined' || !document.body) return null;
    let el = document.getElementById('bt-help-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bt-help-tip';
      el.className = 'nav-tip-bubble';
      el.setAttribute('role', 'tooltip');
      el.style.pointerEvents = 'none';
      el.style.position = 'fixed';
      el.style.zIndex = '90';
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }

  function placeHelpTip(text, clientX, clientY) {
    helpShown = text;
    const el = ensureHelpTip();
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    const pad = 10;
    const w = el.offsetWidth || 200;
    const h = el.offsetHeight || 40;
    const vw = window.innerWidth || 800;
    const vh = window.innerHeight || 600;
    let left = clientX + 12;
    let top = clientY + 16;
    if (left + w + pad > vw) left = Math.max(pad, clientX - w - 12);
    if (top + h + pad > vh) top = Math.max(pad, clientY - h - 12);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }

  function scheduleHelpTip(key, text, clientX, clientY) {
    if (!text) {
      hideHelpTip();
      return;
    }
    if (helpKey === key) {
      if (helpShown && !helpTimer) placeHelpTip(text, clientX, clientY);
      return;
    }
    hideHelpTip();
    helpKey = key;
    helpTimer = helpDelayImpl(() => {
      placeHelpTip(text, clientX, clientY);
    }, TIP_DELAY_MS);
  }

  function tipFromEvent(ev) {
    const t = ev.target;
    if (!t || !t.closest || !root) return null;
    if (!root.contains(t) && t !== root) return null;
    const host = t.closest('[data-tip]');
    if (!host || (root.contains && !root.contains(host) && host !== root)) return null;
    return {
      key: host.getAttribute('data-tip-key') || host.getAttribute('data-tip'),
      text: host.getAttribute('data-tip'),
    };
  }

  function onHelpOver(ev) {
    const hit = tipFromEvent(ev);
    if (!hit) return;
    scheduleHelpTip(hit.key, hit.text, ev.clientX, ev.clientY);
  }

  function onHelpOut(ev) {
    const next = ev.relatedTarget;
    if (next && root && root.contains && root.contains(next) && next.closest && next.closest('[data-tip]')) {
      const leave = ev.target && ev.target.closest ? ev.target.closest('[data-tip]') : null;
      const enter = next.closest('[data-tip]');
      if (leave && enter && leave === enter) return;
    }
    if (!next || !root || !root.contains(next)) hideHelpTip();
    else if (!next.closest || !next.closest('[data-tip]')) hideHelpTip();
  }

  function ensureDom() {
    if (typeof document === 'undefined') return;
    root = document.getElementById('backtester');
    if (!root) {
      const host = document.getElementById('workspace-main');
      if (!host) return;
      root = document.createElement('div');
      root.id = 'backtester';
      root.hidden = true;
      host.appendChild(root);
    }
    if (!root.querySelector('[data-act="split"]')) {
      const split = document.createElement('div');
      split.className = 'bt-split';
      split.setAttribute('data-act', 'split');
      root.appendChild(split);
    }
    if (!root.querySelector('[data-bt-shell]')) {
      const shell = document.createElement('div');
      shell.className = 'bt-shell';
      shell.setAttribute('data-bt-shell', '');
      root.appendChild(shell);
    }
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('mousemove', onMove);
    root.addEventListener('pointerover', onHelpOver);
    root.addEventListener('pointerout', onHelpOut);
    root.addEventListener('pointerdown', (ev) => { hideHelpTip(); onPointerDown(ev); });
    root.addEventListener('pointermove', onPointerMove);
    root.addEventListener('pointerup', onPointerUp);
    root.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('keydown', onKey);
  }

  function setOpen(on) {
    state.open = !!on;
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('backtester-open', state.open);
    }
    if (state.open) {
      if (typeof StarInspection !== 'undefined' && typeof StarInspection.applyWidth === 'function') {
        StarInspection.applyWidth();
      }
      syncFrame();
      loadSession(state.activeRunId);
    } else {
      restoreOrdinaryCharts();
      clearMicroscopeBacktest();
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--bt-width', '0px');
      }
      paint();
    }
    return state.open;
  }

  function toggle() { return setOpen(!state.open); }

  function init() {
    ensureDom();
    const btn = typeof document !== 'undefined' ? document.getElementById('btn-backtester') : null;
    if (btn) btn.addEventListener('click', () => toggle());
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.onBacktestMarkerClick === 'function') {
      ChartAdapter.onBacktestMarkerClick((ids) => {
        if (!state.open || !ids) return;
        handoffChartPoint(ids.runId, ids.tradeId);
      });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => { if (state.open) syncFrame(); });
    }
    paint();
  }

  function     _resetForTests() {
    hideHelpTip();
    splitDrag = null;
    state = emptyState();
    root = null;
    helpDelayImpl = (fn, ms) => setTimeout(fn, ms);
    helpClearImpl = (id) => clearTimeout(id);
  }

  function _setStateForTests(partial) {
    Object.assign(state, partial);
  }

  function _setTipTimersForTests(api) {
    if (!api) return;
    if (typeof api.delay === 'function') helpDelayImpl = api.delay;
    if (typeof api.clear === 'function') helpClearImpl = api.clear;
  }

  return {
    init, setOpen, toggle, isOpen() { return !!state.open; },
    buildPostBody, draftFromLens, fingerprint, optionalDisplay,
    layoutFrame, syncFrame,
    pickActiveRunId, firstTradeId, equityClickTradeId, peakTradeId, troughTradeId,
    settingsDiff, displayedTrades, stepPath, kpiHtml, distHtml, utcFromInput, formatStamp, seriesFor,
    ddSeriesFor, ddYRange, ddUnderwater, comparisonOrder, starIndexFromView, canOpenMicroscope, clampJournalHeight,
    clampBtWidth, overlayPayload, parseMarkerId, markerId, chartSvg,
    setSettingsOpen, openMicroscope, handoffChartPoint, ledgerHtml, distHtml,
    parseMoney, formatMoney,
    runNow, selectRun, selectTrade, pinActive, deleteRun, loadSession, setFetch,
    _resetForTests, _setStateForTests, _setTipTimersForTests,
    getState() { return state; },
    activePack, PRESETS, TIPS, TIP_DELAY_MS, scheduleHelpTip, hideHelpTip,
    getHelpTipState() { return { key: helpKey, shown: helpShown, pending: !!helpTimer }; },
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Backtester.init());
  else Backtester.init();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Backtester;
}
