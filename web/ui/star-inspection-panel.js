/**
 * Inspection shell. One selected Star, owned by StarResearch.
 * cursorTime is only the crosshair. It does not select a Star.
 */
const StarInspection = (() => {
  const Grammar = typeof StarInspectionGrammar !== 'undefined'
    ? StarInspectionGrammar
    : require('./star-inspection-grammar.js');
  const Conditions = typeof StarInspectionConditions !== 'undefined'
    ? StarInspectionConditions
    : require('./star-inspection-conditions.js');
  const Swatches = typeof StarInspectionSwatches !== 'undefined'
    ? StarInspectionSwatches
    : require('./star-inspection-swatches.js');
  const Metric = typeof StarMetricGroup !== 'undefined'
    ? StarMetricGroup
    : require('./star-metric-group.js');
  const workspace = {
    cursorTime: null,
    selectedIndex: null,
    viewport: null,
  };
  const COLOR_KEY = 'star-inspection-dot-colors';
  const FOLD_KEY = 'star-microscope-folds-v1';
  const CONDITIONS_TIP = 'Population membership requires parent membership AND all conditions. Green: this Star satisfies the clause. Red: it does not. Gray: missing or unavailable observation. Unavailable is not a failed test. A Star outside the parent can still satisfy every clause.';
  let root = null;
  let width = 380;
  let palette = Grammar.paletteFromHex(null);
  let lastBody = null;
  let lastExplain = null;
  let foldMemory = null;
  let painting = false;
  let loadSeq = 0;
  let condInfoPinned = false;
  let backtestCtx = null;
  let backtestSeq = 0;

  function noteCursor(time) {
    workspace.cursorTime = time == null ? null : time;
    return workspace.selectedIndex;
  }

  function noteViewport(range) {
    workspace.viewport = range || null;
  }

  function getWorkspace() {
    return {
      cursorTime: workspace.cursorTime,
      selectedIndex: workspace.selectedIndex,
      viewport: workspace.viewport,
    };
  }

  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function clock(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '—';
    return new Date(n).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  }

  function swatchHex(spec) {
    const factory = typeof window !== 'undefined' ? window.DDRFactory : null;
    if (!factory || typeof factory.swatchHex !== 'function' || !spec) return null;
    return factory.swatchHex(spec.seriesId, spec.field);
  }

  function swatchHtml(reading) {
    const marks = Swatches.specs(reading.id).map((spec) => {
      const hex = swatchHex(spec);
      if (!hex) return '<i class="star-swatch star-swatch--absent"></i>';
      return '<i class="star-swatch" style="background:' + escapeText(hex) + '"></i>';
    }).join('');
    return '<span class="star-swatches">' + marks + '</span>';
  }

  function cellSwatch(reading) {
    if (!reading) return '<span></span>';
    return swatchHtml(reading);
  }

  function cellDot(reading) {
    if (!reading) return '<span></span>';
    const ok = !!reading.ok;
    const color = ok ? Grammar.dotColor(reading.position, palette) : null;
    return color
      ? '<i class="star-dot" style="background:' + color + '"></i>'
      : '<i class="star-dot star-dot--absent"></i>';
  }

  function cellValue(reading) {
    if (!reading) return '<span class="star-metric-val"></span>';
    return '<span class="star-metric-val">' +
      escapeText(Grammar.formatValue(reading.value, !!reading.ok, reading.family)) + '</span>';
  }

  function cellGlyph(kind, reading) {
    if (!reading) return '<span class="star-metric-g"></span>';
    return '<span class="star-metric-g">' +
      escapeText(Grammar.arrowGlyph(kind, reading.value, !!reading.ok)) + '</span>';
  }

  function fatherLabel(cluster) {
    const level = cluster && cluster.level;
    if (!level) return '';
    const id = String(level.id || cluster.key || '');
    const lab = String(level.label || '');
    if (lab === 'RSX' && /\.rsx$/i.test(id)) return 'Value';
    return lab;
  }

  function metricClusterHtml(cluster) {
    const level = cluster.level;
    if (!level) return '';
    const kids = Metric.canExpand(cluster);
    const open = !!(kids && foldOpen('metric:' + cluster.key, false));
    const tri = kids
      ? '<button type="button" class="star-metric-tri" data-metric-tri>' + (open ? '▼' : '▶') + '</button>'
      : '<span></span>';
    const accelCol = open ? '<span class="star-metric-g"></span>' : cellGlyph('accel', cluster.accel);
    const slopeCol = open ? '<span class="star-metric-g"></span>' : cellGlyph('slope', cluster.slope);
    let html = '<div class="star-metric' + (open ? ' is-open' : '') + '" data-metric-key="' +
      escapeText(cluster.key) + '" data-open="' + (open ? '1' : '0') + '">';
    html += '<div class="star-metric-row star-metric-row--father">' +
      cellSwatch(level) + tri +
      '<span class="star-metric-name">' + escapeText(fatherLabel(cluster)) + '</span>' +
      accelCol + slopeCol + cellDot(level) + cellValue(level) +
      '</div>';
    if (open && cluster.accel) {
      html += '<div class="star-metric-row star-metric-row--child">' +
        '<span></span>' + cellSwatch(cluster.accel) +
        '<span class="star-metric-name">' + escapeText(Metric.childLabel('accel')) + '</span>' +
        cellGlyph('accel', cluster.accel) + '<span class="star-metric-g"></span>' +
        cellDot(cluster.accel) + cellValue(cluster.accel) +
        '</div>';
    }
    if (open && cluster.slope) {
      html += '<div class="star-metric-row star-metric-row--child">' +
        '<span></span>' + cellSwatch(cluster.slope) +
        '<span class="star-metric-name">' + escapeText(Metric.childLabel('slope')) + '</span>' +
        '<span class="star-metric-g"></span>' + cellGlyph('slope', cluster.slope) +
        cellDot(cluster.slope) + cellValue(cluster.slope) +
        '</div>';
    }
    if (open) {
      (cluster.extras || []).forEach((x) => {
        const r = x.reading;
        html += '<div class="star-metric-row star-metric-row--child">' +
          '<span></span>' + cellSwatch(r) +
          '<span class="star-metric-name">' + escapeText(Metric.childLabel(x.role)) + '</span>' +
          '<span class="star-metric-g"></span><span class="star-metric-g"></span>' +
          cellDot(r) + cellValue(r) +
          '</div>';
      });
    }
    html += '</div>';
    return html;
  }

  function groups(readings) {
    const clusters = Metric.bundleReadings(readings);
    const tree = Metric.groupReadingsByBand(clusters);
    return tree.map((sec) => {
      const tfOpen = foldOpen(sec.title, sec.title === '15m');
      let inner = '';
      (sec.bands || []).forEach((b) => {
        const bandKey = 'band:' + sec.title + ':' + b.band;
        const native = b.band === 'wozduh' || b.band === 'rsx' || b.band === 'rsi_close' || b.band === 'tv' || b.band === 'relations';
        const bandOpen = foldOpen(bandKey, sec.title === '15m' && native);
        const rows = (b.groups || []).map(metricClusterHtml).join('');
        inner += '<details class="star-band" data-fold="' + escapeText(bandKey) + '"' + (bandOpen ? ' open' : '') + '>' +
          '<summary>' + escapeText(b.label) + '</summary>' + rows + '</details>';
      });
      return '<details class="star-group" data-fold="' + escapeText(sec.title) + '"' + (tfOpen ? ' open' : '') + '>' +
        '<summary>' + escapeText(sec.displayTitle || sec.title) + '</summary>' + inner + '</details>';
    });
  }

  function splitGroups(readings) {
    const state = [];
    const rel = [];
    (readings || []).forEach((reading) => {
      if (String(reading.id || '').indexOf('rel.') === 0) rel.push(reading);
      else state.push(reading);
    });
    return { state, rel };
  }

  function captureFolds() {
    if (!root) return null;
    const card = root.querySelector('[data-star-card]');
    if (!card) return null;
    const open = {};
    card.querySelectorAll('details[data-fold]').forEach((el) => {
      open[el.getAttribute('data-fold')] = el.open;
    });
    card.querySelectorAll('[data-metric-key]').forEach((el) => {
      open['metric:' + el.getAttribute('data-metric-key')] = el.getAttribute('data-open') === '1';
    });
    return open;
  }

  function foldOpen(key, fallback) {
    if (!foldMemory || !Object.prototype.hasOwnProperty.call(foldMemory, key)) return fallback;
    return !!foldMemory[key];
  }

  function fold(key, summary, body, fallbackOpen) {
    const open = foldOpen(key, fallbackOpen);
    return '<details class="star-fold" data-fold="' + escapeText(key) + '"' + (open ? ' open' : '') + '>' +
      '<summary>' + summary + '</summary>' + body + '</details>';
  }

  function loadPrimaryFolds() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(FOLD_KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      if (!foldMemory) foldMemory = {};
      if (typeof o.star === 'boolean') foldMemory.star = o.star;
      if (typeof o.backtest === 'boolean') foldMemory.backtest = o.backtest;
    } catch { /* preference only */ }
  }

  function persistPrimaryFolds() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(FOLD_KEY, JSON.stringify({
        star: foldOpen('star', true),
        backtest: foldOpen('backtest', true),
      }));
    } catch { /* preference only */ }
  }

  function pathTone(label) {
    const s = String(label || '').toLowerCase();
    if (s.indexOf('stop first') >= 0) return 'is-neg';
    if (s.indexOf('target first') >= 0) return 'is-pos';
    return '';
  }

  function navIdentity() {
    if (typeof StarResearch === 'undefined' || typeof StarResearch.getState !== 'function') {
      return { ordinal: null, walkLength: 0 };
    }
    const st = StarResearch.getState();
    return { ordinal: st.ordinal, walkLength: st.walkLength };
  }

  function conditionsHtml(explain) {
    const open = foldOpen('conditions', true);
    const visible = Conditions.visibleItems(explain && explain.clauses);
    const n = visible.length;
    const sum = '<span class="star-cond-sum"><span>All conditions · <span data-star-cond-count>' + n +
      '</span></span><button type="button" class="nav-info" data-star-cond-info aria-label="' +
      escapeText(CONDITIONS_TIP) + '">i</button></span>';
    let body = '';
    if (explain) {
      body += '<p class="star-cond-parent">' + (explain.inParent
        ? 'Parent: in'
        : 'Parent: out') + '</p>';
    }
    if (!explain || !(explain.clauses && explain.clauses.length)) {
      body += '<div class="star-empty">No active conditions.</div>';
    } else {
      body += visible.map((item) => {
        const c = item.clause || item;
        const key = Conditions.foldKey(c);
        return Conditions.rowHtml(item, key, foldOpen(key, false));
      }).join('');
    }
    return '<details class="star-lens-draft star-cond-fold" data-fold="conditions"' + (open ? ' open' : '') + '>' +
      '<summary class="star-lens-draft-sum">' + sum + '</summary>' + body +
      '</details><div class="nav-tip-bubble star-lens-info-tip" data-star-cond-tip hidden></div>';
  }

  function hideCondInfo() {
    if (!root) return;
    const tip = root.querySelector('[data-star-cond-tip]');
    if (tip) tip.hidden = true;
    condInfoPinned = false;
  }

  function showCondInfo(pin) {
    if (!root) return;
    const tip = root.querySelector('[data-star-cond-tip]');
    const btn = root.querySelector('[data-star-cond-info]');
    if (!tip || !btn) return;
    tip.textContent = CONDITIONS_TIP;
    tip.hidden = false;
    if (pin) condInfoPinned = true;
    const r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 8, bottom: 0 };
    if (tip.style) {
      tip.style.position = 'fixed';
      tip.style.left = Math.max(8, r.left) + 'px';
      tip.style.top = (r.bottom + 4) + 'px';
      tip.style.zIndex = '80';
    }
  }

  function paint(body, explain) {
    if (!root) return;
    const card = root.querySelector('[data-star-card]');
    if (!card) return;
    const captured = captureFolds();
    if (captured) foldMemory = Object.assign({}, captured, foldMemory || {});
    else if (!foldMemory) foldMemory = {};
    painting = true;
    if (!body) {
      lastBody = null;
      lastExplain = null;
      card.innerHTML = '<p class="star-empty">Select a Star.</p>';
      workspace.selectedIndex = null;
      painting = false;
      return;
    }
    lastBody = body;
    lastExplain = explain || null;
    workspace.selectedIndex = body.index;
    const nav = navIdentity();
    const primary = (nav.ordinal == null ? '—' : String(nav.ordinal)) + ' / ' +
      (nav.walkLength > 0 ? String(nav.walkLength) : '—');
    const catalog = Number(body.index) + 1;
    const favorable = Grammar.formatPath(body.favorable, body.favorable != null);
    const adverse = Grammar.formatPath(body.adverse, body.adverse != null);
    const side = body.side === 'down' ? 'down' : (body.side === 'up' ? 'up' : '');
    const sideMark = side
      ? '<i class="star-side star-side--' + side + '" title="' + side + '"></i>'
      : '';
    const starSummary = '<span class="star-title"><strong>Star ' + escapeText(primary) + '</strong>' +
      sideMark + '</span>';
    const pathCls = pathTone(body.pathLabel);
    const view = backtestExecutionSection(body.index) ? backtestCtx.view : null;
    const starBody =
      '<p class="star-clock">Catalog ' + escapeText(String(catalog)) + '</p>' +
      (body.holdout ? '<p class="star-id"><span class="star-holdout">Holdout</span></p>' : '') +
      '<p class="star-clock">Decision ' + escapeText(clock(body.decisionAt)) + '</p>' +
      '<p class="star-clock">Inspection ' + escapeText(clock(body.inspectionAt)) + '</p>' +
      '<p class="star-path' + (pathCls ? ' ' + pathCls : '') + '">' + escapeText(body.pathLabel || 'No reading') + '</p>' +
      (view && view.mfePrice != null ? '<p class="star-path">MFE ' + escapeText(fmtExec(view.mfePrice, 2)) + '</p>' : '') +
      (view && view.maePrice != null ? '<p class="star-path">MAE ' + escapeText(fmtExec(view.maePrice, 2)) + '</p>' : '') +
      '<p class="star-path is-pos">Favorable ' + escapeText(favorable) + '</p>' +
      '<p class="star-path is-neg">Adverse ' + escapeText(adverse) + '</p>';
    const btx = backtestExecutionSection(body.index);
    card.innerHTML =
      fold('star', starSummary, starBody, true) +
      (btx ? fold('backtest', 'Backtest Execution', btx, true) : '') +
      conditionsHtml(explain) +
      '<section><h3>State</h3>' + groups(body.readings).join('') + '</section>';
    painting = false;
    fitValueColumns(card);
  }

  function fitValueColumns(card) {
    if (!card) return;
    card.querySelectorAll('section').forEach((section) => {
      const probe = document.createElement('span');
      probe.className = 'star-metric-val';
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      probe.style.width = 'auto';
      probe.style.whiteSpace = 'nowrap';
      section.appendChild(probe);
      let max = 0;
      section.querySelectorAll('.star-metric-val').forEach((el) => {
        if (el === probe) return;
        const fold = el.closest('details');
        if (fold && !fold.open) return;
        probe.textContent = el.textContent;
        if (probe.offsetWidth > max) max = probe.offsetWidth;
      });
      probe.remove();
      if (max > 0) section.style.setProperty('--star-value-width', max + 'px');
      else section.style.removeProperty('--star-value-width');
    });
  }

  function cloneDef(value) {
    return value == null ? null : JSON.parse(JSON.stringify(value));
  }

  function lensExplainDefinition() {
    if (typeof StarLens !== 'undefined' && typeof StarLens.getEvaluatedDefinition === 'function') {
      return StarLens.getEvaluatedDefinition();
    }
    return null;
  }

  function runExplainDefinition() {
    if (!backtestCtx || !backtestCtx.scoped) return null;
    const lens = backtestCtx.lens;
    if (!lens) return null;
    return {
      source: lens.source || 'all',
      parentId: backtestCtx.parentId || '',
      clauses: Array.isArray(lens.clauses) ? cloneDef(lens.clauses) : [],
      expression: lens.expression ? cloneDef(lens.expression) : null,
      validationContext: lens.validationContext || backtestCtx.validationContext || '',
    };
  }

  function getExplainDefinition() {
    if (backtestCtx && backtestCtx.scoped) return runExplainDefinition();
    return lensExplainDefinition();
  }

  async function fetchExplain(index) {
    const def = getExplainDefinition();
    if (!def) return null;
    const res = await fetch('/api/research/star-lens/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: def.source || 'all',
        clauses: def.clauses || [],
        expression: def.expression || null,
        validationContext: def.validationContext || '',
        index: index,
      }),
    });
    if (!res.ok) return null;
    return res.json();
  }

  async function load(index) {
    const seq = ++loadSeq;
    if (!Number.isFinite(index) || index < 0) {
      paint(null, null);
      return;
    }
    const inspP = fetch('/api/research/star-inspection?index=' + encodeURIComponent(index))
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    const explP = fetchExplain(index).catch(() => null);
    const body = await inspP;
    const explain = await explP;
    if (seq !== loadSeq) return;
    if (!body) {
      paint(null, null);
      return;
    }
    paint(body, explain);
  }

  function paintFromResearch() {
    const state = typeof StarResearch !== 'undefined' && typeof StarResearch.getState === 'function'
      ? StarResearch.getState()
      : null;
    syncBacktestExecution(state && state.index);
    const go = () => {
      if (state && state.index != null) load(state.index);
      else paint(null, null);
    };
    if (backtestCtx && backtestCtx.scoped) {
      ensureScopedView(state && state.index).then(go);
      return;
    }
    go();
  }

  function refresh() {
    paintFromResearch();
  }

  function fmtExec(n, digits) {
    const x = Number(n);
    if (!Number.isFinite(x)) return '—';
    return x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function fmtSigned(n, digits, suffix) {
    const x = Number(n);
    if (!Number.isFinite(x)) return '—';
    const mag = Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const sign = x > 0 ? '+' : (x < 0 ? '-' : '');
    return sign + mag + (suffix || '');
  }

  function optionalSlot(opt) {
    if (!opt || opt.unavailable) return { kind: 'na', text: (opt && opt.unavailable) || 'unavailable' };
    if (opt.value == null) return { kind: 'na', text: 'unavailable' };
    return { kind: 'num', value: Number(opt.value) };
  }

  function execTone(n) {
    if (!Number.isFinite(n) || n === 0) return '';
    return n > 0 ? ' is-pos' : ' is-neg';
  }

  function execRow(label, valueHtml) {
    return '<div class="star-btx-row"><span>' + escapeText(label) + '</span><b>' + valueHtml + '</b></div>';
  }

  function sideClass(side) {
    const s = String(side || '').toLowerCase();
    if (s === 'long') return ' is-pos';
    if (s === 'short') return ' is-neg';
    return '';
  }

  function resultFromView(view) {
    if (!view) return { text: '—', cls: '' };
    if (view.status === 'open_incomplete') return { text: 'Incomplete', cls: 'is-inc' };
    if (view.exitReason === 'time' && view.status === 'closed') return { text: 'Time', cls: 'is-time' };
    const row = currentTradeRow(view);
    if (row && row.result) {
      const r = String(row.result);
      if (r === 'Win') return { text: 'Win', cls: 'is-pos' };
      if (r === 'Loss') return { text: 'Loss', cls: 'is-neg' };
      if (r === 'Incomplete') return { text: 'Incomplete', cls: 'is-inc' };
      return { text: r, cls: '' };
    }
    const pnl = optionalSlot(view.realizedPnl);
    if (pnl.kind === 'na') return { text: '—', cls: '' };
    if (pnl.value > 0) return { text: 'Win', cls: 'is-pos' };
    if (pnl.value < 0) return { text: 'Loss', cls: 'is-neg' };
    return { text: 'Breakeven', cls: '' };
  }

  function currentTradeRow(view) {
    if (!backtestCtx || !backtestCtx.byIndex || !view || !view.starRef) return null;
    const idx = Number(view.starRef.index);
    const slot = backtestCtx.byIndex[idx];
    return slot && slot.row ? slot.row : null;
  }

  function pnlPercentSlot(view) {
    const pnl = optionalSlot(view && view.realizedPnl);
    if (pnl.kind === 'na') return pnl;
    const row = currentTradeRow(view);
    let notional = Number(row && row.entryNotional);
    if (!Number.isFinite(notional) || notional <= 0) {
      notional = Number(view.entry && view.entry.notional);
    }
    if (!Number.isFinite(notional) || notional <= 0) return { kind: 'na', text: 'missing_entry_notional' };
    return { kind: 'num', value: (pnl.value / notional) * 100 };
  }

  function backtestExecutionHtml(view) {
    if (!view) return '';
    const side = String(view.side || '').toUpperCase();
    const status = view.status === 'open_incomplete' ? 'Incomplete' : (view.status || '');
    const pnl = optionalSlot(view.realizedPnl);
    const rr = optionalSlot(view.realizedR);
    const pct = pnlPercentSlot(view);
    const res = resultFromView(view);
    let html = '<div class="star-btx" data-star-btx="' + escapeText(view.tradeId || '') + '">';
    html += execRow('Trade', escapeText(view.tradeId || '—'));
    html += execRow('Side', '<span class="star-btx-side' + sideClass(view.side) + '">' + escapeText(side || '—') + '</span>');
    html += execRow('Result', '<span class="' + res.cls + '">' + escapeText(res.text) + '</span>');
    if (pnl.kind === 'na') html += execRow('PnL $', '<span class="star-na">' + escapeText(pnl.text) + '</span>');
    else html += execRow('PnL $', '<span class="' + execTone(pnl.value) + '">' + escapeText(fmtSigned(pnl.value, 2)) + '</span>');
    if (rr.kind === 'na') html += execRow('PnL R', '<span class="star-na">' + escapeText(rr.text) + '</span>');
    else html += execRow('PnL R', '<span class="' + execTone(rr.value) + '">' + escapeText(fmtSigned(rr.value, 2, 'R')) + '</span>');
    if (pct.kind === 'na') html += execRow('PnL %', '<span class="star-na">' + escapeText(pct.text) + '</span>');
    else html += execRow('PnL %', '<span class="' + execTone(pct.value) + '">' + escapeText(fmtSigned(pct.value, 2, '%')) + '</span>');
    html += execRow('Status', escapeText(status || '—'));
    if (view.incompleteReason) {
      html += execRow('Incomplete', escapeText(view.incompleteReason));
    }
    html += '</div>';
    return html;
  }

  function backtestExecutionSection(selectedIndex) {
    if (!backtestCtx || !backtestCtx.view) return '';
    if (selectedIndex !== backtestCtx.expectedIndex) return '';
    return backtestExecutionHtml(backtestCtx.view);
  }

  function slotsFromPack(pack, view) {
    const byIndex = {};
    ((pack && pack.trades) || []).forEach((t) => {
      const n = t && t.starRef != null ? Number(t.starRef.index) : NaN;
      if (!Number.isFinite(n) || n < 0 || Math.round(n) !== n) return;
      byIndex[n] = { tradeId: t.tradeId, row: t, view: null };
    });
    const idx = view && view.starRef != null ? Number(view.starRef.index) : NaN;
    if (Number.isFinite(idx) && byIndex[idx]) byIndex[idx].view = view;
    else if (Number.isFinite(idx)) byIndex[idx] = { tradeId: view.tradeId, row: null, view: view };
    return byIndex;
  }

  function armBacktestExecution(view, meta) {
    const seq = ++backtestSeq;
    const idx = view && view.starRef != null ? Number(view.starRef.index) : NaN;
    if (!view || !Number.isFinite(idx) || idx < 0 || Math.round(idx) !== idx) {
      backtestCtx = null;
      return seq;
    }
    const pack = meta && meta.pack;
    const byIndex = pack ? slotsFromPack(pack, view) : { [idx]: { tradeId: view.tradeId, row: null, view: view } };
    backtestCtx = {
      view: view,
      expectedIndex: idx,
      seq: seq,
      scoped: !!pack,
      runId: meta && meta.runId != null ? String(meta.runId) : '',
      ordinal: meta && meta.ordinal != null ? Number(meta.ordinal) : null,
      color: meta && meta.color ? String(meta.color) : '',
      byIndex: byIndex,
      parentId: pack && pack.parentId ? String(pack.parentId) : '',
      lens: pack && pack.lens ? cloneDef(pack.lens) : null,
      validationContext: pack && pack.lens && pack.lens.validationContext ? String(pack.lens.validationContext) : '',
    };
    return seq;
  }

  function clearBacktestExecution() {
    backtestSeq += 1;
    backtestCtx = null;
  }

  function syncBacktestExecution(selectedIndex) {
    if (!backtestCtx) return null;
    if (backtestCtx.scoped) {
      const slot = backtestCtx.byIndex && backtestCtx.byIndex[selectedIndex];
      if (!slot) {
        backtestCtx.expectedIndex = null;
        return backtestCtx;
      }
      backtestCtx.expectedIndex = selectedIndex;
      if (slot.view) backtestCtx.view = slot.view;
      return backtestCtx;
    }
    if (selectedIndex == null || selectedIndex !== backtestCtx.expectedIndex) {
      backtestCtx = null;
    }
    return backtestCtx;
  }

  async function ensureScopedView(selectedIndex) {
    if (!backtestCtx || !backtestCtx.scoped) return backtestCtx;
    const slot = backtestCtx.byIndex && backtestCtx.byIndex[selectedIndex];
    if (!slot) return backtestCtx;
    if (slot.view) {
      backtestCtx.view = slot.view;
      backtestCtx.expectedIndex = selectedIndex;
      return backtestCtx;
    }
    if (!backtestCtx.runId || !slot.tradeId) return backtestCtx;
    const seq = ++backtestSeq;
    try {
      const res = await fetch('/api/research/backtests/' + encodeURIComponent(backtestCtx.runId) +
        '/trades/' + encodeURIComponent(slot.tradeId));
      if (seq !== backtestSeq) return backtestCtx;
      if (!res.ok) return backtestCtx;
      const body = await res.json();
      if (seq !== backtestSeq) return backtestCtx;
      const view = body.view || body;
      slot.view = view;
      backtestCtx.view = view;
      backtestCtx.expectedIndex = selectedIndex;
    } catch { /* keep last view */ }
    return backtestCtx;
  }

  function getBacktestExecution() {
    return backtestCtx;
  }

  function ensureDom() {
    if (typeof document === 'undefined' || root) return;
    const host = document.getElementById('workspace-main');
    if (!host) return;
    root = document.createElement('aside');
    root.id = 'star-inspection';
    root.hidden = true;
    root.innerHTML =
      '<div class="star-inspection-resize" data-star-resize></div>' +
      '<div class="star-inspection-bar">' +
        '<div class="star-inspection-bar-row">' +
        '<span id="star-research-pin" class="bt-chip is-on" hidden></span>' +
        '<span>Star</span>' +
        '<i id="star-research-side" class="star-side" aria-hidden="true"></i>' +
        '<input id="star-research-no" type="number" min="1" step="1" inputmode="numeric" aria-label="Star ordinal">' +
        '<span id="star-research-count">— / —</span>' +
        '<button type="button" id="star-research-prev">Prev</button>' +
        '<button type="button" id="star-research-next">Next</button>' +
        '<button type="button" id="star-research-clear">Clear</button>' +
        '<span class="star-sync-controls">' +
          '<button type="button" id="star-sync" disabled>Sync</button>' +
          '<button type="button" id="star-sync-gear" aria-label="Sync charts" aria-expanded="false" title="Sync charts">⚙</button>' +
        '</span>' +
        '<span id="star-research-status"></span>' +
        '<button type="button" data-star-colors aria-label="Style" aria-expanded="false" title="Style">' +
          '<span class="star-color-icon" aria-hidden="true"></span>' +
        '</button>' +
        '</div>' +
        '<div id="star-sync-pop" class="star-sync-pop" hidden></div>' +
        '<div class="star-color-pop" data-star-color-pop hidden>' +
          '<div class="star-style-kicker">Chart</div>' +
          '<label>Shape <select data-paint-shape>' +
            '<option value="star4">Star</option>' +
            '<option value="arrow">Arrow</option>' +
            '<option value="circle">Circle</option>' +
            '<option value="triangle">Triangle</option>' +
            '<option value="square">Square</option>' +
            '<option value="diamond">Diamond</option>' +
          '</select></label>' +
          '<label>Size <input type="range" data-paint-size min="4" max="18" step="1"></label>' +
          '<div class="star-style-pair">' +
            '<label>Up <input type="color" data-paint-up></label>' +
            '<label>Down <input type="color" data-paint-down></label>' +
          '</div>' +
          '<div class="star-style-kicker">Table</div>' +
          '<label>Negative / low <input type="color" data-star-color="low"></label>' +
          '<label>Center <input type="color" data-star-color="mid"></label>' +
          '<label>Positive / high <input type="color" data-star-color="high"></label>' +
          '<button type="button" data-star-color-reset>Reset</button>' +
        '</div>' +
      '</div>' +
      '<div class="star-inspection-scroll" data-star-scroll>' +
      '<div data-star-card><p class="star-empty">Select a Star.</p></div>' +
      '</div>';
    host.appendChild(root);
    const scroll = root.querySelector('[data-star-scroll]');
    if (scroll) {
      scroll.addEventListener('wheel', (ev) => { ev.stopPropagation(); }, { passive: true });
    }
    const card = root.querySelector('[data-star-card]');
    card.addEventListener('toggle', (ev) => {
      const el = ev.target;
      if (!el || !el.matches || !el.matches('details')) return;
      if (!painting && el.getAttribute && el.getAttribute('data-fold')) {
        if (!foldMemory) foldMemory = {};
        const key = el.getAttribute('data-fold');
        foldMemory[key] = !!el.open;
        if (key === 'star' || key === 'backtest') persistPrimaryFolds();
      }
      fitValueColumns(card);
    }, true);
    card.addEventListener('click', (ev) => {
      const tri = ev.target && ev.target.closest ? ev.target.closest('[data-metric-tri]') : null;
      if (!tri || !lastBody) return;
      ev.preventDefault();
      const wrap = tri.closest('[data-metric-key]');
      if (!wrap) return;
      const key = wrap.getAttribute('data-metric-key');
      const captured = captureFolds();
      if (captured) foldMemory = Object.assign({}, foldMemory || {}, captured);
      if (!foldMemory) foldMemory = {};
      foldMemory['metric:' + key] = wrap.getAttribute('data-open') !== '1';
      paint(lastBody, lastExplain);
    });
    card.addEventListener('pointerdown', (ev) => {
      const info = ev.target && ev.target.closest ? ev.target.closest('[data-star-cond-info]') : null;
      if (!info) return;
      ev.preventDefault();
      ev.stopPropagation();
    });
    card.addEventListener('click', (ev) => {
      const info = ev.target && ev.target.closest ? ev.target.closest('[data-star-cond-info]') : null;
      if (!info) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (condInfoPinned) hideCondInfo();
      else showCondInfo(true);
    });
    card.addEventListener('mouseover', (ev) => {
      const info = ev.target && ev.target.closest ? ev.target.closest('[data-star-cond-info]') : null;
      if (info) showCondInfo(false);
    });
    card.addEventListener('mouseout', (ev) => {
      const info = ev.target && ev.target.closest ? ev.target.closest('[data-star-cond-info]') : null;
      if (!info) return;
      const next = ev.relatedTarget;
      if (next && info.contains && info.contains(next)) return;
      if (!condInfoPinned) hideCondInfo();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('click', (e) => {
        if (!condInfoPinned) return;
        const t = e.target;
        if (t && t.closest && (t.closest('[data-star-cond-info]') || t.closest('[data-star-cond-tip]'))) return;
        hideCondInfo();
      });
    }
    loadPrimaryFolds();
    applyWidth();
    bindColors();
    bindChartStyle();
    if (typeof StarResearch !== 'undefined' && typeof StarResearch.init === 'function') {
      StarResearch.init();
    }
    if (typeof StarSync !== 'undefined' && typeof StarSync.init === 'function') {
      StarSync.init();
    }
    const handle = root.querySelector('[data-star-resize]');
    handle.addEventListener('pointerdown', (ev) => {
      const startX = ev.clientX;
      const startW = width;
      function move(e) {
        width = Math.min(560, Math.max(280, startW + (startX - e.clientX)));
        applyWidth();
      }
      function up() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    window.addEventListener('resize', applyWidth);
  }

  function readStoredPalette() {
    try {
      if (typeof localStorage === 'undefined') return Grammar.paletteFromHex(null);
      const raw = localStorage.getItem(COLOR_KEY);
      if (!raw) return Grammar.paletteFromHex(null);
      return Grammar.paletteFromHex(JSON.parse(raw));
    } catch {
      return Grammar.paletteFromHex(null);
    }
  }

  function writeStoredPalette(hexes) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(COLOR_KEY, JSON.stringify(hexes));
    } catch { /* preference only */ }
  }

  function clearStoredPalette() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(COLOR_KEY);
    } catch { /* preference only */ }
  }

  function currentHex() {
    return {
      low: Grammar.rgbToHex(palette.low),
      mid: Grammar.rgbToHex(palette.mid),
      high: Grammar.rgbToHex(palette.high),
    };
  }

  function syncColorInputs() {
    if (!root) return;
    const hex = currentHex();
    root.querySelectorAll('[data-star-color]').forEach((input) => {
      input.value = hex[input.getAttribute('data-star-color')] || input.value;
    });
  }

  function setPalette(next, persist) {
    palette = Grammar.paletteFromHex(next);
    if (persist) writeStoredPalette(currentHex());
    syncColorInputs();
    if (lastBody) paint(lastBody, lastExplain);
  }

  function bindColors() {
    palette = readStoredPalette();
    syncColorInputs();
    const button = root.querySelector('[data-star-colors]');
    const pop = root.querySelector('[data-star-color-pop]');
    button.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = pop.hidden;
      pop.hidden = !open;
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    pop.addEventListener('click', (ev) => ev.stopPropagation());
    pop.addEventListener('input', (ev) => {
      const input = ev.target;
      if (!input || !input.getAttribute) return;
      const key = input.getAttribute('data-star-color');
      if (!key) return;
      const hex = currentHex();
      hex[key] = input.value;
      setPalette(hex, true);
    });
    root.querySelector('[data-star-color-reset]').addEventListener('click', () => {
      clearStoredPalette();
      setPalette(Grammar.defaultHex(), false);
    });
    document.addEventListener('click', () => {
      pop.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      pop.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    });
  }

  function bindChartStyle() {
    const pop = root.querySelector('[data-star-color-pop]');
    if (!pop) return;
    syncChartStyle(pop);
    pop.addEventListener('input', (ev) => applyChartStyle(ev.target));
    pop.addEventListener('change', (ev) => applyChartStyle(ev.target));
  }

  function chartStyleApi() {
    return typeof StarPopulationDisplay !== 'undefined' ? StarPopulationDisplay : null;
  }

  function syncChartStyle(pop) {
    const api = chartStyleApi();
    if (!pop || !api || typeof api.get !== 'function') return;
    const prefs = api.get();
    const shape = pop.querySelector('[data-paint-shape]');
    const size = pop.querySelector('[data-paint-size]');
    const up = pop.querySelector('[data-paint-up]');
    const down = pop.querySelector('[data-paint-down]');
    if (shape) shape.value = prefs.shape;
    if (size) size.value = String(prefs.size);
    if (up) up.value = prefs.upColor;
    if (down) down.value = prefs.downColor;
  }

  function applyChartStyle(el) {
    if (!el || typeof el.getAttribute !== 'function') return;
    const api = chartStyleApi();
    if (!api || typeof api.set !== 'function') return;
    const key = el.getAttribute('data-paint-shape') != null ? 'shape'
      : (el.getAttribute('data-paint-size') != null ? 'size'
        : (el.getAttribute('data-paint-up') != null ? 'upColor'
          : (el.getAttribute('data-paint-down') != null ? 'downColor' : '')));
    if (!key) return;
    const patch = {};
    patch[key] = key === 'size' ? Number(el.value) : el.value;
    api.set(patch);
    if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.refresh === 'function') {
      StarResearchOverlay.refresh();
    }
  }

  function setDest(name) {
    if (!root) return;
    const lensOn = name === 'lens';
    const inspectOn = name === 'inspect';
    const lens = root.querySelector('#star-lens') ||
      (typeof document !== 'undefined' ? document.getElementById('star-lens') : null);
    const bar = root.querySelector('.star-inspection-bar');
    const scroll = root.querySelector('[data-star-scroll]');
    if (lens) lens.hidden = !lensOn;
    if (bar) bar.hidden = !inspectOn;
    if (scroll) scroll.hidden = !inspectOn;
  }

  function applyWidth() {
    if (!root || typeof document === 'undefined' || !document.body) return;
    if (root.hidden) {
      document.body.classList.remove('star-inspection-docked');
      document.body.style.setProperty('--star-inspection-width', '0px');
      if (typeof Backtester !== 'undefined' && typeof Backtester.syncFrame === 'function') {
        Backtester.syncFrame();
      }
      return;
    }
    const dock = (typeof ToolDock !== 'undefined' && ToolDock.WIDTH) ? ToolDock.WIDTH : 40;
    const btOpen = document.body.classList.contains('backtester-open');
    const narrow = !btOpen && (window.innerWidth < 1100 || width > window.innerWidth - 480 - dock);
    root.classList.toggle('is-overlay', narrow);
    root.style.width = width + 'px';
    document.body.classList.toggle('star-inspection-docked', !narrow);
    document.body.style.setProperty('--star-inspection-width', narrow ? '0px' : width + 'px');
    if (typeof Backtester !== 'undefined' && typeof Backtester.syncFrame === 'function') {
      Backtester.syncFrame();
    }
  }

  function init() {
    ensureDom();
    if (typeof StarResearch !== 'undefined' && typeof StarResearch.onSelected === 'function') {
      StarResearch.onSelected(() => { paintFromResearch(); });
    }
  }

  return {
    init, noteCursor, noteViewport, getWorkspace, applyWidth, setDest, refresh, CONDITIONS_TIP,
    Conditions,
    armBacktestExecution, clearBacktestExecution, syncBacktestExecution,
    getBacktestExecution, backtestExecutionHtml, pathTone, fmtSigned, FOLD_KEY,
    getExplainDefinition,
    _resetForTests() {
      foldMemory = null;
      lastBody = null;
      lastExplain = null;
      backtestCtx = null;
      backtestSeq = 0;
      loadSeq = 0;
    },
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => StarInspection.init());
  else StarInspection.init();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = StarInspection;
}
