/**
 * ScaleController — ADR-020 HostID-based Y-scale owner.
 * Prefs per hostId. Bindings per context+hostId.
 * scaleGroup is a dormant socket (default = hostId); no group apply yet.
 * Log only when allowLog=true (price). Visibility must never reset prefs.
 *
 * Command: UI / prefs → applyBinding → LWC (buttons, register, dblclick reset).
 * Binding.pane.priceScale('right') is the apply target when provided; chart.priceScale
 * is fallback only (legacy single-chart hosts). Observation never echoes applyOptions.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'chart_scale_prefs_v3';
  const STORAGE_KEY_LEGACY = 'chart_scale_prefs_v2';
  const VERSION = 3;
  const DEFAULT_PANE = Object.freeze({ isAuto: true, isLog: false });

  /**
   * @typedef {{ isAuto: boolean, isLog: boolean, manualRange?: { min: number, max: number } }} ScalePanePrefs
   * @type {Map<string, ScalePanePrefs>} hostId → prefs
   */
  let prefsByHost = new Map();

  /**
   * @typedef {{ context: string, hostId: string, chart: object, pane?: object|null, host?: HTMLElement|null, allowLog: boolean, scaleGroup: string }} ScaleBinding
   * @type {Map<string, ScaleBinding>}
   */
  const bindings = new Map();

  let buttonsBound = false;
  let storage = null;

  function bindingKey(context, hostId) {
    return `${String(context || '')}\0${String(hostId || '')}`;
  }

  function resolveStorage(explicit) {
    if (explicit) return explicit;
    try {
      if (typeof global.localStorage !== 'undefined' && global.localStorage) {
        return global.localStorage;
      }
    } catch {
      /* */
    }
    const map = new Map();
    return {
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); },
    };
  }

  function defaultPaneState() {
    return { isAuto: true, isLog: false };
  }

  /**
   * Shallow-clone pane prefs. Preserves unknown forward-compat fields.
   * Normalizes only isAuto / isLog booleans.
   */
  function clonePane(p) {
    if (!p || typeof p !== 'object') return defaultPaneState();
    const out = { ...p };
    out.isAuto = p.isAuto !== false;
    out.isLog = p.isLog === true;
    if (p.manualRange && typeof p.manualRange === 'object') {
      out.manualRange = {
        min: p.manualRange.min,
        max: p.manualRange.max,
      };
    }
    return out;
  }

  /**
   * Future Manual contract socket: Auto OFF is only self-sufficient with a valid Y window.
   * @param {ScalePanePrefs|object|null|undefined} pane
   */
  function hasValidManualRange(pane) {
    const r = pane && pane.manualRange;
    if (!r || typeof r !== 'object') return false;
    return Number.isFinite(r.min) && Number.isFinite(r.max) && r.min < r.max;
  }

  /**
   * Invariant:
   * Persisted scale state must be self-sufficient.
   *
   * Valid:
   *   Auto ON
   *   Auto OFF + manualRange { min, max } (finite, min < max)
   *
   * Invalid:
   *   Auto OFF without valid manualRange
   *
   * Invalid states are repaired to Auto ON while preserving Log and other fields.
   * Pure: no I/O, no DOM, no chart access.
   *
   * @param {{ version?: number, panes?: Record<string, object> }|null|undefined} input
   * @returns {{ prefs: { version: number, panes: Record<string, object> }, dirty: boolean }}
   */
  function repairScalePrefs(input) {
    const panesIn = input && input.panes && typeof input.panes === 'object' ? input.panes : {};
    const panes = {};
    let dirty = false;
    for (const [hostId, pane] of Object.entries(panesIn)) {
      if (!hostId) continue;
      const next = clonePane(pane);
      if (next.isAuto === false && !hasValidManualRange(next)) {
        next.isAuto = true;
        dirty = true;
      }
      panes[hostId] = next;
    }
    const version = Number.isFinite(input?.version) ? Number(input.version) : VERSION;
    return {
      prefs: { version: version === VERSION ? VERSION : version, panes },
      dirty,
    };
  }

  function prefsMapToObject(map) {
    const panes = {};
    for (const [hostId, pane] of map.entries()) {
      panes[hostId] = clonePane(pane);
    }
    return { version: VERSION, panes };
  }

  function prefsObjectToMap(prefs) {
    const out = new Map();
    const panes = prefs?.panes && typeof prefs.panes === 'object' ? prefs.panes : {};
    for (const [hostId, pane] of Object.entries(panes)) {
      if (!hostId) continue;
      out.set(hostId, clonePane(pane));
    }
    return out;
  }

  /** Load → migrate v2 → Map (repair+persist happens in init). */
  function loadPrefsMap(store) {
    const out = new Map();
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === VERSION && parsed.panes && typeof parsed.panes === 'object') {
          for (const [hostId, pane] of Object.entries(parsed.panes)) {
            if (!hostId) continue;
            out.set(hostId, clonePane(pane));
          }
          return out;
        }
      }
      const legacy = store.getItem(STORAGE_KEY_LEGACY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        out.set('price', clonePane({
          isAuto: parsed?.isAuto !== false,
          isLog: parsed?.isLog === true,
        }));
      }
    } catch {
      /* */
    }
    return out;
  }

  function persist() {
    try {
      const panes = {};
      for (const [hostId, pane] of prefsByHost.entries()) {
        panes[hostId] = clonePane(pane);
      }
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, panes }));
    } catch {
      /* */
    }
  }

  /** load → repair → optional one write. Shared by init / _resetForTests. */
  function hydratePrefsFromStorage(store) {
    const loaded = loadPrefsMap(store);
    const { prefs, dirty } = repairScalePrefs(prefsMapToObject(loaded));
    prefsByHost = prefsObjectToMap(prefs);
    if (dirty) persist();
    return dirty;
  }

  function ensurePrefs(hostId) {
    const id = String(hostId || '').trim();
    if (!id) return defaultPaneState();
    if (!prefsByHost.has(id)) {
      prefsByHost.set(id, defaultPaneState());
    }
    return prefsByHost.get(id);
  }

  function resolveHostId(context, hostId) {
    if (hostId != null && String(hostId).trim() !== '') return String(hostId).trim();
    if (context === 'live') return 'price';
    if (context != null && String(context).trim() !== '') return String(context).trim();
    return 'price';
  }

  /**
   * @param {string} [_context] reserved for API symmetry; prefs are per hostId
   * @param {string} [hostId]
   */
  function getState(_context, hostId) {
    return clonePane(ensurePrefs(resolveHostId(_context, hostId)));
  }

  function logModeFor(pane, allowLog) {
    if (typeof LightweightCharts === 'undefined') return 0;
    const useLog = allowLog && pane.isLog;
    return useLog
      ? LightweightCharts.PriceScaleMode.Logarithmic
      : LightweightCharts.PriceScaleMode.Normal;
  }

  function resolveRightPriceScale(binding, fallbackChart) {
    const pane = binding && binding.pane;
    if (pane && typeof pane.priceScale === 'function') {
      try {
        return pane.priceScale('right');
      } catch {
        /* fall through */
      }
    }
    const chart = (binding && binding.chart) || fallbackChart;
    if (chart && typeof chart.priceScale === 'function') {
      try {
        return chart.priceScale('right');
      } catch {
        return null;
      }
    }
    return null;
  }

  function applyOptionsToScale(scale, panePrefs, allowLog) {
    if (!scale || typeof scale.applyOptions !== 'function') return;
    const p = clonePane(panePrefs);
    try {
      scale.applyOptions({
        autoScale: !!p.isAuto,
        mode: logModeFor(p, !!allowLog),
      });
    } catch (err) {
      try {
        console.warn('[ScaleController] applyScaleMode failed:', err);
      } catch {
        /* */
      }
    }
  }

  function applyScaleModeToChart(chart, pane, allowLog) {
    if (!chart?.priceScale) return;
    applyOptionsToScale(chart.priceScale('right'), pane, allowLog);
  }

  function applyBinding(binding) {
    if (!binding?.chart && !binding?.pane) return;
    applyOptionsToScale(
      resolveRightPriceScale(binding),
      ensurePrefs(binding.hostId),
      binding.allowLog,
    );
  }

  function applyAll() {
    bindings.forEach((b) => applyBinding(b));
    syncUI();
  }

  function paneKeyFromScaleAttr(attr) {
    const s = String(attr || '').trim();
    if (s === 'wozduh' || s.endsWith('-wozduh')) return 'wozduh';
    if (s === 'rsx' || s.endsWith('-rsx')) return 'rsx';
    return 'price';
  }

  /**
   * Prefer LWC getHeight(). Stretch split is only a fallback for tests / first
   * paint. layoutNativeControls does not write tops from that fallback while
   * visible panes still report 0 after a resize.
   */
  function resolvePaneHeights(measured, stretches, hostHeight) {
    const m = Array.isArray(measured) ? measured.map((h) => Number(h) || 0) : [];
    if (m.length && m.every((h) => h > 1)) return m;
    const s = Array.isArray(stretches) && stretches.length
      ? stretches.map((v) => (Number(v) > 0 ? Number(v) : 0))
      : m.map(() => 1);
    const n = Math.max(m.length, s.length);
    const weights = [];
    for (let i = 0; i < n; i++) weights.push(s[i] > 0 ? s[i] : 0);
    const sum = weights.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return m;
    const h = Number(hostHeight) || 0;
    return weights.map((w) => Math.round(h * w / sum));
  }

  /**
   * Native LWC pane bottoms → wrap-relative top for each scale-control row.
   * Does not read wrap getBoundingClientRect (those share one full-stack box).
   */
  function computePaneBands(paneHeights, separatorPx) {
    const heights = Array.isArray(paneHeights) ? paneHeights : [];
    const sep = Number.isFinite(separatorPx) ? separatorPx : 1;
    const bands = [];
    let y = 0;
    for (let i = 0; i < heights.length; i++) {
      const h = Number(heights[i]) || 0;
      bands.push({ top: y, height: h, bottom: y + h });
      y += h + sep;
    }
    return bands;
  }

  function computeScaleControlTops(paneHeights, opts) {
    const controlH = Number.isFinite(opts?.controlHeight) ? opts.controlHeight : 18;
    const inset = Number.isFinite(opts?.insetPx) ? opts.insetPx : 4;
    const lastInset = Number.isFinite(opts?.lastInsetPx) ? opts.lastInsetPx : 22;
    const bands = computePaneBands(paneHeights, opts?.separatorPx);
    return bands.map((band, i) => {
      const edge = i === bands.length - 1 ? lastInset : inset;
      let top = band.top + band.height - controlH - edge;
      if (top < band.top + 2) top = band.top + 2;
      return top;
    });
  }

  function stackChartContext(stack) {
    const named = stack.getAttribute('data-charts-stack');
    if (named) return named;
    return 'live';
  }

  function normalizeLayoutCtx(ctx) {
    if (ctx == null || ctx === '') return null;
    const s = String(ctx);
    if (s === 'live' || s === 'primary') return 'primary';
    return s;
  }

  function stackMatchesCtx(stack, onlyCtx) {
    const want = normalizeLayoutCtx(onlyCtx);
    if (!want) return true;
    const have = normalizeLayoutCtx(stackChartContext(stack));
    return have === want;
  }

  function participatingNativeHosts() {
    const order = ['price', 'wozduh', 'rsx'];
    const layout = (typeof window !== 'undefined' && window.paneLayout)
      ? window.paneLayout
      : (typeof paneLayout !== 'undefined' ? paneLayout : null);
    if (layout && typeof layout.getState === 'function'
      && typeof LayoutController !== 'undefined'
      && typeof LayoutController.participatesInStack === 'function') {
      const state = layout.getState();
      return order.filter((id) => LayoutController.participatesInStack(state, id));
    }
    return order;
  }

  function paneHeightsReady(measured, stretches) {
    if (!measured.length) return false;
    for (let i = 0; i < measured.length; i++) {
      if (!(Number(stretches[i]) > 0)) continue;
      if (!(Number(measured[i]) > 1)) return false;
    }
    return true;
  }

  function paneHeightsAgreeWithHost(heights, hostH) {
    const sum = (heights || []).reduce((a, h) => a + (Number(h) || 0), 0);
    const host = Number(hostH) || 0;
    if (!(sum > 1) || !(host > 1)) return false;
    if (sum > host + 4) return false;
    const slack = 56;
    if (host - sum > slack) return false;
    return true;
  }

  function layoutNativeControls(onlyCtx) {
    if (typeof document === 'undefined') return true;
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.getPane !== 'function') return true;
    const DEFAULT_STRETCH = { price: 3, wozduh: 1.2, rsx: 1 };
    let pending = false;
    let matched = false;
    document.querySelectorAll('.charts-stack[data-lwc-panes="1"]').forEach((stack) => {
      if (!stackMatchesCtx(stack, onlyCtx)) return;
      matched = true;
      const ctx = stackChartContext(stack);
      const extra = ctx && ctx !== 'live' && ctx !== 'primary';
      const order = (extra ? ['price', 'wozduh', 'rsx'] : participatingNativeHosts())
        .filter((id) => !!ChartAdapter.getPane(ctx, id));
      if (!order.length) return;
      const paneObjs = order.map((id) => ChartAdapter.getPane(ctx, id));
      const stretches = order.map((id, i) => {
        if (paneObjs[i] && typeof paneObjs[i].getStretchFactor === 'function') {
          const st = Number(paneObjs[i].getStretchFactor());
          return Number.isFinite(st) ? st : DEFAULT_STRETCH[id];
        }
        return DEFAULT_STRETCH[id];
      });
      const measured = paneObjs.map((pane) => (
        pane && typeof pane.getHeight === 'function' ? Number(pane.getHeight()) || 0 : 0
      ));
      if (!paneHeightsReady(measured, stretches)) {
        pending = true;
        return;
      }
      const heights = measured.map((h, i) => (stretches[i] > 0 ? h : 0));
      if (!heights.some((h) => h > 0)) {
        pending = true;
        return;
      }
      const hostEl = stack.querySelector('.chart-wrapper > .lwc-host, #price-chart') || stack;
      const hostH = (hostEl && hostEl.clientHeight) || stack.clientHeight || 0;
      if (!paneHeightsAgreeWithHost(heights, hostH)) {
        pending = true;
        return;
      }
      const sample = stack.querySelector('.scale-controls');
      const controlH = sample && sample.offsetHeight ? sample.offsetHeight : 18;
      const bands = computePaneBands(heights);
      const tops = computeScaleControlTops(heights, { controlHeight: controlH });
      const byHost = {};
      const scaleTop = {};
      order.forEach((id, i) => {
        byHost[id] = bands[i];
        scaleTop[id] = tops[i];
      });
      stack.querySelectorAll('.scale-controls').forEach((el) => {
        const key = paneKeyFromScaleAttr(el.getAttribute('data-scale-pane'));
        const top = scaleTop[key];
        if (!Number.isFinite(top)) return;
        el.style.top = `${Math.round(top)}px`;
        el.style.bottom = 'auto';
      });
      stack.querySelectorAll('.chart-legend[data-pane]').forEach((el) => {
        const key = paneKeyFromScaleAttr(el.getAttribute('data-pane'));
        if (key === 'price') {
          el.style.top = '';
          return;
        }
        const band = byHost[key];
        if (!band || !Number.isFinite(band.top)) return;
        el.style.top = `${Math.round(band.top)}px`;
      });
    });
    if (normalizeLayoutCtx(onlyCtx) && !matched) return false;
    return !pending;
  }

  let nativeLayoutWatchBound = false;
  let layoutRaf = 0;
  const pendingLayoutCtx = new Set();

  function scheduleLayoutNativeControls(ctx) {
    if (ctx == null || ctx === '') pendingLayoutCtx.add('*');
    else pendingLayoutCtx.add(normalizeLayoutCtx(ctx) || '*');
    const flush = () => {
      const keys = Array.from(pendingLayoutCtx);
      pendingLayoutCtx.clear();
      if (keys.indexOf('*') >= 0) {
        layoutNativeControls();
        return;
      }
      for (let i = 0; i < keys.length; i++) layoutNativeControls(keys[i]);
    };
    if (typeof requestAnimationFrame !== 'function') {
      flush();
      return;
    }
    if (layoutRaf) return;
    layoutRaf = requestAnimationFrame(() => {
      layoutRaf = 0;
      flush();
    });
  }

  function bindNativeLayoutWatch() {
    if (typeof document === 'undefined' || nativeLayoutWatchBound) return;
    nativeLayoutWatchBound = true;
    let dragging = false;
    let raf = 0;
    const tick = () => {
      raf = 0;
      layoutNativeControls();
      if (dragging) raf = requestAnimationFrame(tick);
    };
    document.addEventListener('pointerdown', (e) => {
      if (!e.target || typeof e.target.closest !== 'function') return;
      if (!e.target.closest('.charts-stack[data-lwc-panes="1"]')) return;
      dragging = true;
      if (!raf) raf = requestAnimationFrame(tick);
    });
    document.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      scheduleLayoutNativeControls();
    });
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', () => scheduleLayoutNativeControls());
    }
  }

  function syncUI() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.scale-controls').forEach((controls) => {
      const hostId = String(controls.getAttribute('data-scale-pane') || 'price').trim();
      const pane = ensurePrefs(hostId);
      const autoBtn = controls.querySelector('[data-action="auto"]');
      const logBtn = controls.querySelector('[data-action="log"]');
      if (autoBtn) autoBtn.classList.toggle('active', !!pane.isAuto);
      if (logBtn) {
        logBtn.classList.toggle('active', !!pane.isLog);
        const allow = controls.getAttribute('data-allow-log') !== 'false';
        logBtn.hidden = !allow;
      }
    });
    layoutNativeControls();
  }

  function setPanePrefs(hostId, patch, { apply = true } = {}) {
    const id = String(hostId || '').trim();
    if (!id) return false;
    const cur = ensurePrefs(id);
    const next = clonePane(cur);
    if (patch && typeof patch === 'object') {
      if (Object.prototype.hasOwnProperty.call(patch, 'isAuto')) {
        next.isAuto = !!patch.isAuto;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'isLog')) {
        next.isLog = !!patch.isLog;
      }
    }
    if (next.isAuto === cur.isAuto && next.isLog === cur.isLog) {
      if (apply) {
        bindings.forEach((b) => {
          if (b.hostId === id) applyBinding(b);
        });
        syncUI();
      }
      return false;
    }
    prefsByHost.set(id, next);
    persist();
    if (apply) {
      bindings.forEach((b) => {
        if (b.hostId === id) applyBinding(b);
      });
      syncUI();
    }
    return true;
  }

  /**
   * Observation: LWC already changed Auto/Manual. Copy into prefs + UI.
   * Must not applyBinding — echoing autoScale into LWC resets the native range.
   */
  function bindingForHost(hostId) {
    const id = String(hostId || '').trim();
    let found = null;
    bindings.forEach((b) => {
      if (b.hostId === id && !found) found = b;
    });
    return found;
  }

  function syncPanePrefsFromChart(hostId, chart) {
    const id = String(hostId || '').trim();
    if (!id) return false;
    const cur = ensurePrefs(id);
    const scale = resolveRightPriceScale(bindingForHost(id), chart);
    if (!scale && !chart) return false;
    const autoOn = readRightAutoScale(scale || (chart && chart.priceScale && chart.priceScale('right')), cur.isAuto);
    if (cur.isAuto === autoOn) return false;
    const next = clonePane(cur);
    next.isAuto = autoOn;
    prefsByHost.set(id, next);
    persist();
    syncUI();
    return true;
  }

  function toggleAuto(context, hostId) {
    const resolved = resolveHostId(context, hostId);
    const pane = ensurePrefs(resolved);
    return setPanePrefs(resolved, { isAuto: !pane.isAuto });
  }

  /** allowLog from binding; else DOM data-allow-log; else false (no HostID hardcodes). */
  function allowLogFor(hostId) {
    let seen = false;
    let allow = false;
    bindings.forEach((b) => {
      if (b.hostId !== hostId) return;
      seen = true;
      allow = !!b.allowLog;
    });
    if (seen) return allow;
    if (typeof document !== 'undefined') {
      const el = document.querySelector(`.scale-controls[data-scale-pane="${hostId}"]`);
      if (el) return el.getAttribute('data-allow-log') !== 'false';
    }
    return false;
  }

  function toggleLog(context, hostId) {
    const resolved = resolveHostId(context, hostId);
    if (!allowLogFor(resolved)) return false;
    const pane = ensurePrefs(resolved);
    return setPanePrefs(resolved, { isLog: !pane.isLog });
  }

  /** @deprecated Prefer setPanePrefs / toggle*; kept for paint paths that patched global state. */
  function setState(patch, opts) {
    return setPanePrefs('price', patch, opts);
  }

  function readRightAutoScale(scale, fallbackAuto) {
    try {
      return scale.options().autoScale !== false;
    } catch {
      return !!fallbackAuto;
    }
  }

  function priceScaleWidth(chart) {
    try {
      const w = chart.priceScale('right').width();
      return Number.isFinite(w) && w > 0 ? w : 48;
    } catch {
      return 70;
    }
  }

  function isPointerOnPriceScale(host, chart, clientX) {
    if (!host) return false;
    const rect = host.getBoundingClientRect();
    const scaleW = chart ? priceScaleWidth(chart) : 48;
    return clientX >= rect.right - scaleW;
  }

  function attachManualScaleWatch(binding) {
    const { host, chart, hostId, context } = binding;
    if (!host || !chart) return;
    if (host._scaleWatchBound) {
      try { host._scaleWatchDispose?.(); } catch { /* */ }
    }
    host._scaleWatchBound = true;

    let draggingScale = false;

    const syncAutoFromChart = () => {
      const key = bindingKey(context, hostId);
      const active = bindings.get(key)?.chart || chart;
      if (!active) return;
      syncPanePrefsFromChart(hostId, active);
    };

    const onMouseDown = (e) => {
      if (isPointerOnPriceScale(host, chart, e.clientX)) draggingScale = true;
    };
    const onWheel = (e) => {
      if (!isPointerOnPriceScale(host, chart, e.clientX)) return;
      requestAnimationFrame(syncAutoFromChart);
    };
    const onDblClick = (e) => {
      if (!isPointerOnPriceScale(host, chart, e.clientX)) return;
      e.stopPropagation();
      setPanePrefs(hostId, { isAuto: true });
    };
    const onPointerEnd = () => {
      if (!draggingScale) return;
      draggingScale = false;
      requestAnimationFrame(syncAutoFromChart);
    };

    host.addEventListener('mousedown', onMouseDown);
    host.addEventListener('wheel', onWheel, { passive: true });
    host.addEventListener('dblclick', onDblClick);
    host.addEventListener('mouseup', onPointerEnd);
    document.addEventListener('mouseup', onPointerEnd);

    host._scaleWatchDispose = () => {
      host.removeEventListener('mousedown', onMouseDown);
      host.removeEventListener('wheel', onWheel);
      host.removeEventListener('dblclick', onDblClick);
      host.removeEventListener('mouseup', onPointerEnd);
      document.removeEventListener('mouseup', onPointerEnd);
      host._scaleWatchBound = false;
    };
  }

  function attachPaneGeometryWatch(binding) {
    if (!binding) return;
    const pane = binding.pane;
    if (!pane || typeof pane.getHTMLElement !== 'function') return;
    if (typeof ResizeObserver === 'undefined') return;
    let el = null;
    try { el = pane.getHTMLElement(); } catch { el = null; }
    if (!el) return;
    const ctx = binding.context;
    const ro = new ResizeObserver(() => {
      scheduleLayoutNativeControls(ctx);
    });
    ro.observe(el);
    binding._paneGeomDispose = () => {
      try { ro.disconnect(); } catch { /* */ }
    };
  }

  function bindButtons() {
    if (typeof document === 'undefined') return;
    if (buttonsBound) {
      syncUI();
      return;
    }
    buttonsBound = true;
    document.addEventListener('click', (e) => {
      const controls = e.target.closest('.scale-controls');
      if (!controls) return;
      const btn = e.target.closest('[data-action]');
      if (!btn || !controls.contains(btn)) return;
      e.stopPropagation();
      const context = String(controls.getAttribute('data-scale-context') || 'live');
      const hostId = String(controls.getAttribute('data-scale-pane') || 'price');
      const action = btn.getAttribute('data-action');
      if (action === 'auto') toggleAuto(context, hostId);
      else if (action === 'log') toggleLog(context, hostId);
    });
    syncUI();
  }

  /**
   * @param {object} args
   * @param {string} args.context
   * @param {string} args.hostId
   * @param {object} args.chart
   * @param {object} [args.pane] native IPaneApi; right scale owner when present
   * @param {HTMLElement} [args.host]
   * @param {boolean} [args.allowLog]
   * @param {string} [args.scaleGroup] dormant socket; default hostId
   */
  function registerNew(args) {
    const context = String(args.context || 'live');
    const hostId = String(args.hostId || '').trim();
    const chart = args.chart;
    if (!hostId || !chart) return;
    const allowLog = args.allowLog === true;
    const scaleGroup = String(args.scaleGroup || hostId).trim() || hostId;
    const host = args.host || null;
    const key = bindingKey(context, hostId);

    const prev = bindings.get(key);
    if (prev?._paneGeomDispose) {
      try { prev._paneGeomDispose(); } catch { /* */ }
    }
    if (prev?.host?._scaleWatchDispose) {
      try { prev.host._scaleWatchDispose(); } catch { /* */ }
    }

    ensurePrefs(hostId);
    // Log disallowed panes never keep isLog true in applied mode (prefs may still store false).
    if (!allowLog) {
      const p = ensurePrefs(hostId);
      if (p.isLog) {
        p.isLog = false;
        prefsByHost.set(hostId, clonePane(p));
        persist();
      }
    }

    const pane = args.pane || null;
    const binding = { context, hostId, chart, pane, host, allowLog, scaleGroup };
    bindings.set(key, binding);
    applyBinding(binding);
    if (host) attachManualScaleWatch(binding);
    attachPaneGeometryWatch(binding);
    syncUI();
  }

  /**
   * Dual API:
   * - register({ context, hostId, chart, pane, host, allowLog, scaleGroup })
   * - register(context, chart, host) legacy → hostId 'price', allowLog true
   */
  function register(arg1, arg2, arg3) {
    if (arg1 && typeof arg1 === 'object' && arg1.chart && arg1.hostId) {
      registerNew(arg1);
      return;
    }
    registerNew({
      context: arg1 || 'live',
      hostId: 'price',
      chart: arg2,
      host: arg3,
      allowLog: true,
    });
  }

  function unregister(context, hostId) {
    const key = hostId != null
      ? bindingKey(context, hostId)
      : bindingKey(context, 'price');
    const prev = bindings.get(key);
    if (prev?._paneGeomDispose) {
      try { prev._paneGeomDispose(); } catch { /* */ }
    }
    if (prev?.host?._scaleWatchDispose) {
      try { prev.host._scaleWatchDispose(); } catch { /* */ }
    }
    bindings.delete(key);
  }

  function init(options = {}) {
    storage = resolveStorage(options.storage);
    hydratePrefsFromStorage(storage);
    bindButtons();
    bindNativeLayoutWatch();
    syncUI();
  }

  /** @private tests */
  function _resetForTests(options = {}) {
    bindings.forEach((b) => {
      if (b?._paneGeomDispose) {
        try { b._paneGeomDispose(); } catch { /* */ }
      }
      if (b?.host?._scaleWatchDispose) {
        try { b.host._scaleWatchDispose(); } catch { /* */ }
      }
    });
    bindings.clear();
    buttonsBound = false;
    storage = resolveStorage(options.storage);
    hydratePrefsFromStorage(storage);
  }

  const ScaleController = {
    init,
    register,
    unregister,
    applyScaleMode: (chart) => {
      applyScaleModeToChart(chart, ensurePrefs('price'), true);
    },
    applyAll,
    getState,
    setState,
    setPanePrefs,
    syncPanePrefsFromChart,
    toggleAuto,
    toggleLog,
    syncUI,
    layoutNativeControls,
    scheduleLayoutNativeControls,
    paneHeightsAgreeWithHost,
    computeScaleControlTops,
    computePaneBands,
    resolvePaneHeights,
    paneKeyFromScaleAttr,
    isPointerOnPriceScale,
    priceScaleWidth,
    repairScalePrefs,
    hasValidManualRange,
    VERSION,
    STORAGE_KEY,
    STORAGE_KEY_LEGACY,
    _resetForTests,
    _ensurePrefs: ensurePrefs,
  };

  global.ScaleController = ScaleController;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ScaleController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
