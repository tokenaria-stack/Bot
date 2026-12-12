/**
 * DrawingController — Chapter 1 common graphical Drawing owner.
 *
 * Owns lifecycle + state for interactive drawings per chart slot.
 * Types: Trendline, Fibonacci retracement, Fixed Range Volume Profile.
 * Geometry / style fields live on the drawing instance. ChartAdapter projects
 * and paints. FRVP bins come only from Go VAPResult — never invented here.
 *
 * Anchors (finished Trend/Fib): { time, price } — unix seconds + price.
 * FRVP anchors are TIME ONLY. Click price is stored unused and must not
 * define the profile box. Vertical domain is Go VAPResult.low/high.
 * Logical may appear only while placing as a projection aid; it is not SSOT.
 * Never stores x/y pixels. ChartAdapter projects and paints.
 *
 * Not RulerController (ephemeral measure). Not TrendlinePrimitive (navigator research).
 */
(function (global) {
  'use strict';

  const TYPE = Object.freeze({
    TRENDLINE: 'trendline',
    FIB_RETRACEMENT: 'fib_retracement',
    FIXED_RANGE_VOLUME_PROFILE: 'fixed_range_volume_profile',
  });

  /** TV-style default retracement set. Coeffs are 0..1 (and beyond). */
  const DEFAULT_FIB_LEVELS = Object.freeze([
    { coeff: 0, visible: true, color: '#787b86', width: 1, style: 'solid', fill: false, fillColor: '#787b86' },
    { coeff: 0.236, visible: true, color: '#f23645', width: 1, style: 'solid', fill: true, fillColor: '#f23645' },
    { coeff: 0.382, visible: true, color: '#ff9800', width: 1, style: 'solid', fill: true, fillColor: '#ff9800' },
    { coeff: 0.5, visible: true, color: '#4caf50', width: 1, style: 'solid', fill: true, fillColor: '#4caf50' },
    { coeff: 0.618, visible: true, color: '#089981', width: 1, style: 'solid', fill: true, fillColor: '#089981' },
    { coeff: 0.786, visible: true, color: '#2962ff', width: 1, style: 'solid', fill: true, fillColor: '#2962ff' },
    { coeff: 1, visible: true, color: '#787b86', width: 1, style: 'solid', fill: false, fillColor: '#787b86' },
    { coeff: 1.618, visible: false, color: '#e91e63', width: 1, style: 'solid', fill: false, fillColor: '#e91e63' },
    { coeff: 2.618, visible: false, color: '#9c27b0', width: 1, style: 'solid', fill: false, fillColor: '#9c27b0' },
  ]);

  function defaultFibStyle() {
    return {
      reverse: false,
      extendLeft: false,
      extendRight: false,
      showCoeffs: true,
      showPrices: true,
      fillBackground: true,
      fillOpacity: 0.12,
      levels: DEFAULT_FIB_LEVELS.map((l) => ({ ...l })),
    };
  }

  /** TradingView FRVP-style inputs/style. Calc remains vap-contract:base-uniform-v1. */
  function defaultFrvpStyle() {
    return {
      rowsLayout: 'number_of_rows',
      rowSize: 24,
      volume: 'total',
      vaPercent: 70,
      extendRight: false,
      showHistogram: true,
      histWidthPct: 70,
      placement: 'left',
      histColor: '#26a69a',
      histOpacity: 0.55,
      vaHistColor: '#81c784',
      vaHistOpacity: 0.7,
      boxColor: '#2962ff',
      boxOpacity: 0.12,
      showPOC: true,
      pocColor: '#d1d4dc',
      pocWidth: 1,
      pocStyle: 'solid',
      showVAH: true,
      vahColor: '#089981',
      vahWidth: 1,
      vahStyle: 'solid',
      showVAL: true,
      valColor: '#26a69a',
      valWidth: 1,
      valStyle: 'solid',
      drawingVisible: true,
      binning: 'linear',
    };
  }

  function cloneFibStyle(style) {
    if (!style || typeof style !== 'object') return defaultFibStyle();
    const levels = Array.isArray(style.levels)
      ? style.levels.map((l) => ({
        coeff: Number(l.coeff),
        visible: l.visible !== false,
        color: String(l.color || '#787b86'),
        width: Number.isFinite(Number(l.width)) ? Number(l.width) : 1,
        style: l.style === 'dashed' || l.style === 'dotted' ? l.style : 'solid',
        fill: !!l.fill,
        fillColor: String(l.fillColor || l.color || '#787b86'),
      })).filter((l) => Number.isFinite(l.coeff))
      : defaultFibStyle().levels;
    return {
      reverse: !!style.reverse,
      extendLeft: !!style.extendLeft,
      extendRight: !!style.extendRight,
      showCoeffs: style.showCoeffs !== false,
      showPrices: style.showPrices !== false,
      fillBackground: style.fillBackground !== false,
      fillOpacity: Number.isFinite(Number(style.fillOpacity))
        ? Math.max(0, Math.min(1, Number(style.fillOpacity)))
        : 0.12,
      levels,
    };
  }

  function clamp01(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
  }

  function lineStyleName(v, fallback) {
    if (v === 'dashed' || v === 'dotted' || v === 'solid') return v;
    return fallback;
  }

  function cloneFrvpStyle(style) {
    const d = defaultFrvpStyle();
    if (!style || typeof style !== 'object') return d;
    let rowSize = Number(style.rowSize != null ? style.rowSize : style.rows);
    if (!Number.isFinite(rowSize)) rowSize = d.rowSize;
    rowSize = Math.max(2, Math.min(200, Math.floor(rowSize)));
    let va = Number(style.vaPercent);
    if (!Number.isFinite(va)) va = d.vaPercent;
    va = Math.max(0.0001, Math.min(100, va));
    let histWidthPct = Number(style.histWidthPct);
    if (!Number.isFinite(histWidthPct)) histWidthPct = d.histWidthPct;
    histWidthPct = Math.max(1, Math.min(100, histWidthPct));
    return {
      rowsLayout: 'number_of_rows',
      rowSize,
      volume: 'total',
      vaPercent: va,
      extendRight: !!style.extendRight,
      showHistogram: style.showHistogram !== false,
      histWidthPct,
      placement: style.placement === 'right' ? 'right' : 'left',
      histColor: String(style.histColor || d.histColor),
      histOpacity: clamp01(style.histOpacity, d.histOpacity),
      vaHistColor: String(style.vaHistColor || d.vaHistColor),
      vaHistOpacity: clamp01(style.vaHistOpacity, d.vaHistOpacity),
      boxColor: String(style.boxColor || d.boxColor),
      boxOpacity: clamp01(style.boxOpacity, d.boxOpacity),
      showPOC: style.showPOC !== false,
      pocColor: String(style.pocColor || d.pocColor),
      pocWidth: Number.isFinite(Number(style.pocWidth)) ? Math.max(1, Number(style.pocWidth)) : d.pocWidth,
      pocStyle: lineStyleName(style.pocStyle, d.pocStyle),
      showVAH: style.showVAH !== false,
      vahColor: String(style.vahColor || d.vahColor),
      vahWidth: Number.isFinite(Number(style.vahWidth)) ? Math.max(1, Number(style.vahWidth)) : d.vahWidth,
      vahStyle: lineStyleName(style.vahStyle, d.vahStyle),
      showVAL: style.showVAL !== false,
      valColor: String(style.valColor || d.valColor),
      valWidth: Number.isFinite(Number(style.valWidth)) ? Math.max(1, Number(style.valWidth)) : d.valWidth,
      valStyle: lineStyleName(style.valStyle, d.valStyle),
      drawingVisible: style.drawingVisible !== false,
      binning: 'linear',
    };
  }

  /** @deprecated use cloneFibStyle — kept name for Fib call sites */
  function cloneStyle(style) {
    return cloneFibStyle(style);
  }

  function defaultTrendColor() {
    if (typeof ChartTheme !== 'undefined' && ChartTheme.trendlineDefault) {
      return String(ChartTheme.trendlineDefault);
    }
    return '#089981';
  }

  function defaultTrendStyle() {
    return { color: defaultTrendColor(), width: 2 };
  }

  function cloneTrendStyle(style) {
    const d = defaultTrendStyle();
    if (!style || typeof style !== 'object') return d;
    let color = String(style.color || d.color);
    if (!/^#[0-9a-fA-F]{6}$/i.test(color)) color = d.color;
    let width = Number(style.width);
    if (!Number.isFinite(width)) width = d.width;
    width = Math.max(1, Math.min(4, Math.round(width)));
    return { color, width };
  }

  const VIS_CATS = Object.freeze(['ticks', 'seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'ranges']);
  const VIS_LIMITS = Object.freeze({
    ticks: null,
    seconds: { min: 1, max: 59 },
    minutes: { min: 1, max: 59 },
    hours: { min: 1, max: 24 },
    days: { min: 1, max: 366 },
    weeks: { min: 1, max: 52 },
    months: { min: 1, max: 12 },
    ranges: null,
  });

  function defaultVisibility() {
    const out = {};
    for (let i = 0; i < VIS_CATS.length; i++) {
      const cat = VIS_CATS[i];
      const lim = VIS_LIMITS[cat];
      out[cat] = lim
        ? { enabled: true, min: lim.min, max: lim.max }
        : { enabled: true };
    }
    return out;
  }

  function cloneVisibility(vis) {
    const base = defaultVisibility();
    if (!vis || typeof vis !== 'object') return base;
    for (let i = 0; i < VIS_CATS.length; i++) {
      const cat = VIS_CATS[i];
      const src = vis[cat] || {};
      const lim = VIS_LIMITS[cat];
      base[cat].enabled = src.enabled !== false;
      if (lim) {
        let min = Number(src.min);
        let max = Number(src.max);
        if (!Number.isFinite(min)) min = lim.min;
        if (!Number.isFinite(max)) max = lim.max;
        min = Math.max(lim.min, Math.min(lim.max, Math.floor(min)));
        max = Math.max(lim.min, Math.min(lim.max, Math.floor(max)));
        if (min > max) {
          const t = min;
          min = max;
          max = t;
        }
        base[cat].min = min;
        base[cat].max = max;
      }
    }
    return base;
  }

  /**
   * Classify chart interval using catalog names (1s, 15m, 1h, 1d, 1w, 1M, 10ticks).
   * Range chart style maps to "ranges".
   */
  function classifyInterval(tf, priceStyle) {
    if (priceStyle === 'range' || /range/i.test(String(tf || ''))) {
      return { category: 'ranges', value: 1 };
    }
    const raw = String(tf || '').trim();
    const tick = /^(\d+)\s*ticks?$/i.exec(raw);
    if (tick) return { category: 'ticks', value: Number(tick[1]) };
    const m = /^(\d+)\s*([smhdwM])$/.exec(raw);
    if (!m) return { category: 'minutes', value: 1 };
    const n = Number(m[1]);
    const u = m[2];
    if (u === 's') return { category: 'seconds', value: n };
    if (u === 'm') return { category: 'minutes', value: n };
    if (u === 'h') return { category: 'hours', value: n };
    if (u === 'd') return { category: 'days', value: n };
    if (u === 'w') return { category: 'weeks', value: n };
    return { category: 'months', value: n };
  }

  function isVisibleOnInterval(vis, tf, priceStyle) {
    const cfg = cloneVisibility(vis);
    const cls = classifyInterval(tf, priceStyle);
    const spec = cfg[cls.category];
    if (!spec || !spec.enabled) return false;
    if (spec.min != null && cls.value < spec.min) return false;
    if (spec.max != null && cls.value > spec.max) return false;
    return true;
  }

  function applyVisibilityPreset(vis, tf, preset, priceStyle) {
    const next = defaultVisibility();
    const cls = classifyInterval(tf, priceStyle);
    const idx = VIS_CATS.indexOf(cls.category);
    if (preset === 'all' || idx < 0) return next;
    for (let i = 0; i < VIS_CATS.length; i++) {
      const cat = VIS_CATS[i];
      const lim = VIS_LIMITS[cat];
      if (preset === 'current') {
        next[cat].enabled = i === idx;
        if (lim && i === idx) {
          next[cat].min = cls.value;
          next[cat].max = cls.value;
        }
      } else if (preset === 'current_and_above') {
        next[cat].enabled = i >= idx;
        if (lim && i === idx) next[cat].min = Math.min(Math.max(cls.value, lim.min), lim.max);
      } else if (preset === 'current_and_below') {
        next[cat].enabled = i <= idx;
        if (lim && i === idx) next[cat].max = Math.min(Math.max(cls.value, lim.min), lim.max);
      }
    }
    return next;
  }

  /**
   * Price at Fib coeff. reverse=false: 0 at A, 1 at B.
   * Linear in price space; ChartAdapter maps each price through the pane scale (Log-safe).
   */
  function fibPrice(priceA, priceB, coeff, reverse) {
    const a = Number(priceA);
    const b = Number(priceB);
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(coeff)) return null;
    const t = reverse ? (1 - coeff) : coeff;
    return a + (b - a) * t;
  }

  function isKnownType(type) {
    return type === TYPE.TRENDLINE
      || type === TYPE.FIB_RETRACEMENT
      || type === TYPE.FIXED_RANGE_VOLUME_PROFILE;
  }

  function emptyVapState() {
    return { status: 'idle', key: null, result: null, error: null };
  }

  function cloneVapState(vap) {
    if (!vap || typeof vap !== 'object') return emptyVapState();
    return {
      status: String(vap.status || 'idle'),
      key: vap.key == null ? null : String(vap.key),
      result: vap.result && typeof vap.result === 'object' ? vap.result : null,
      error: vap.error == null ? null : String(vap.error),
    };
  }

  const TOOL = Object.freeze({
    IDLE: 'idle',
    ARMED: 'armed',
    PLACING: 'placing',
  });

  const DRAG = Object.freeze({
    NONE: null,
    A: 'a',
    B: 'b',
    BODY: 'body',
  });

  const HOST = 'price';
  const HIT_PX = 8;
  const HANDLE_PX = 10;
  const PERSIST_VERSION = 1;
  const LS_KEY = 'dashboard_drawings_v1';

  /** @type {Map<string, SlotBag>} */
  const slots = new Map();
  let idSeq = 0;
  let persistReady = false;
  let persistStore = null;
  let lastWritableSel = null;
  /** TV drawOnAllCharts — explicit policy, not implicit mutation. */
  let drawOnAllCharts = true;

  /**
   * @typedef {{
   *   drawings: Drawing[],
   *   tool: string,
   *   armedType: string|null,
   *   draft: { a: Anchor, b: Anchor }|null,
   *   selectedId: string|null,
   *   drag: string|null,
   *   dragOrigin: Anchor|null,
   *   dragAnchors: { a: Anchor, b: Anchor }|null,
   * }} SlotBag
   *
   * @typedef {{ time: number|null, price: number, logical?: number|null }} Anchor
   * @typedef {{ id: string, type: string, anchors: [Anchor, Anchor] }} Drawing
   */

  /**
   * @typedef {{
   *   render: (slotId: string, model: object) => void,
   *   onToolChange?: (slotId: string, active: boolean, type: string|null) => void,
   *   onSelectionChange?: (slotId: string, id: string|null) => void,
   *   onFrvpNeedsRefresh?: (slotId: string, drawingId: string) => void,
   * }} Hooks
   */
  /** @type {Hooks|null} */
  let hooks = null;

  function resolveSlotId(slotId) {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function') {
      return ChartSlot.resolveId(slotId);
    }
    if (slotId == null || slotId === '' || slotId === 'live') return 'primary';
    return String(slotId);
  }

  function emptyBag() {
    return {
      drawings: [],
      hidden: false,
      tool: TOOL.IDLE,
      armedType: null,
      draft: null,
      selectedId: null,
      drag: DRAG.NONE,
      dragOrigin: null,
      dragAnchors: null,
    };
  }

  function memoryPersistStore() {
    const map = new Map();
    return {
      getItem(key) { return map.has(key) ? map.get(key) : null; },
      setItem(key, value) { map.set(key, String(value)); },
      removeItem(key) { map.delete(key); },
    };
  }

  function resolvePersistStore(explicit) {
    if (explicit) return explicit;
    try {
      if (typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch { /* private mode / node */ }
    return memoryPersistStore();
  }

  function persistableAnchor(a) {
    if (!a || a.time == null || !Number.isFinite(Number(a.time))) return null;
    const price = Number(a.price);
    return {
      time: Math.floor(Number(a.time)),
      price: Number.isFinite(price) ? price : 0,
    };
  }

  function persistableDrawing(d) {
    if (!d || !isKnownType(d.type)) return null;
    const a = persistableAnchor(d.anchors && d.anchors[0]);
    const b = persistableAnchor(d.anchors && d.anchors[1]);
    if (!a || !b) return null;
    const out = {
      id: String(d.id),
      type: d.type,
      anchors: [a, b],
      visibility: cloneVisibility(d.visibility),
    };
    if (d.type === TYPE.TRENDLINE) out.style = cloneTrendStyle(d.style);
    if (d.type === TYPE.FIB_RETRACEMENT) out.style = cloneFibStyle(d.style);
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      out.style = cloneFrvpStyle(d.style);
      out.anchors = [{ time: a.time, price: 0 }, { time: b.time, price: 0 }];
    }
    return out;
  }

  function drawingFromPersist(rec) {
    if (!rec || !isKnownType(rec.type)) return null;
    const a = persistableAnchor(rec.anchors && rec.anchors[0]);
    const c = persistableAnchor(rec.anchors && rec.anchors[1]);
    if (!a || !c) return null;
    const drawing = {
      id: rec.id ? String(rec.id) : nextId(),
      type: rec.type,
      anchors: [a, c],
      visibility: cloneVisibility(rec.visibility),
    };
    if (rec.type === TYPE.TRENDLINE) {
      drawing.style = cloneTrendStyle(rec.style);
    }
    if (rec.type === TYPE.FIB_RETRACEMENT) {
      drawing.style = cloneFibStyle(rec.style || defaultFibStyle());
    }
    if (rec.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      drawing.anchors = [{ time: a.time, price: 0 }, { time: c.time, price: 0 }];
      drawing.style = cloneFrvpStyle(rec.style || defaultFrvpStyle());
      drawing.vap = emptyVapState();
    }
    return drawing;
  }

  function bumpIdSeq(id) {
    const m = /^d(\d+)$/.exec(String(id || ''));
    if (!m) return;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > idSeq) idSeq = n;
  }

  function sameSymbolAsPrimary(slotId) {
    const id = resolveSlotId(slotId);
    if (id === 'primary') return true;
    if (typeof ChartSlot === 'undefined' || typeof ChartSlot.symbol !== 'function') return false;
    const a = ChartSlot.symbol(id);
    const b = ChartSlot.symbol('primary');
    if (!a || !b) return false;
    return a === b;
  }

  /** Slot that owns geometry when sync is on (same-symbol peers share primary). */
  function sourceSlot(slotId) {
    const id = resolveSlotId(slotId);
    if (drawOnAllCharts && sameSymbolAsPrimary(id)) return 'primary';
    return id;
  }

  /** Extra slot showing primary geometry — display only, no local geometry writes. */
  function isSharedReadOnly(slotId) {
    const id = resolveSlotId(slotId);
    return sourceSlot(id) !== id;
  }

  function persistNow() {
    if (!persistReady || !persistStore) return;
    const out = { version: PERSIST_VERSION, drawOnAllCharts: !!drawOnAllCharts, slots: {} };
    for (const [slotId, b] of slots.entries()) {
      out.slots[slotId] = {
        hidden: !!b.hidden,
        drawings: b.drawings.map(persistableDrawing).filter(Boolean),
      };
    }
    try {
      persistStore.setItem(LS_KEY, JSON.stringify(out));
    } catch { /* quota / private */ }
  }

  function hydrateFromStore() {
    if (!persistStore) return;
    let parsed = null;
    try {
      const raw = persistStore.getItem(LS_KEY);
      if (!raw) return;
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.slots || typeof parsed.slots !== 'object') return;
    if (Object.prototype.hasOwnProperty.call(parsed, 'drawOnAllCharts')) {
      drawOnAllCharts = parsed.drawOnAllCharts !== false;
    }
    Object.keys(parsed.slots).forEach((slotId) => {
      const rec = parsed.slots[slotId];
      if (!rec || typeof rec !== 'object') return;
      const b = bag(slotId);
      const seen = new Set();
      const next = [];
      const list = Array.isArray(rec.drawings) ? rec.drawings : [];
      for (let i = 0; i < list.length; i++) {
        const d = drawingFromPersist(list[i]);
        if (!d || seen.has(d.id)) continue;
        seen.add(d.id);
        bumpIdSeq(d.id);
        next.push(d);
      }
      b.drawings = next;
      b.hidden = rec.hidden === true;
      b.draft = null;
      b.selectedId = null;
      b.drag = DRAG.NONE;
      b.tool = TOOL.IDLE;
      b.armedType = null;
    });
  }

  /**
   * Same localStorage-on-commit pattern as PaneLayout / ScaleController.
   * Not a second store. Workspace has no drawing blob today.
   */
  function initPersistence(options) {
    persistStore = resolvePersistStore(options && options.storage);
    persistReady = true;
    hydrateFromStore();
    persistNow();
    for (const slotId of slots.keys()) {
      emitRender(slotId);
      bag(slotId).drawings.forEach((d) => {
        if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) emitFrvpNeedsRefresh(slotId, d.id);
      });
    }
    return true;
  }

  function isHidden(slotId) {
    return !!bag(slotId).hidden;
  }

  function setHidden(slotId, hidden) {
    const b = bag(slotId);
    const next = !!hidden;
    if (b.hidden === next) return next;
    b.hidden = next;
    persistNow();
    emitRender(slotId);
    return b.hidden;
  }

  function toggleHidden(slotId) {
    return setHidden(slotId, !bag(slotId).hidden);
  }

  function isDrawOnAllCharts() {
    return drawOnAllCharts === true;
  }

  function setDrawOnAllCharts(enabled) {
    const next = enabled !== false;
    if (drawOnAllCharts === next) return next;
    drawOnAllCharts = next;
    persistNow();
    for (const id of slots.keys()) emitRender(id);
    return drawOnAllCharts;
  }

  function toggleDrawOnAllCharts() {
    return setDrawOnAllCharts(!drawOnAllCharts);
  }

  /** @returns {SlotBag} */
  function bag(slotId) {
    const id = resolveSlotId(slotId);
    let b = slots.get(id);
    if (!b) {
      b = emptyBag();
      slots.set(id, b);
    }
    return b;
  }

  function nextId() {
    idSeq += 1;
    return `d${idSeq}`;
  }

  /**
   * @param {object|null|undefined} point
   * @param {{ requireTime?: boolean }} [opts]
   * @returns {Anchor|null}
   */
  function normalizeAnchor(point, opts) {
    if (!point || typeof point !== 'object') return null;
    const price = Number(point.price);
    if (!Number.isFinite(price)) return null;
    let time = null;
    if (Object.prototype.hasOwnProperty.call(point, 'time') && point.time != null) {
      const t = Number(point.time);
      if (!Number.isFinite(t)) return null;
      time = Math.floor(t);
    }
    if (opts && opts.requireTime && time == null) return null;
    const logical = Object.prototype.hasOwnProperty.call(point, 'logical')
      ? (Number.isFinite(Number(point.logical)) ? Number(point.logical) : null)
      : null;
    const out = { time, price };
    if (logical != null) out.logical = logical;
    return out;
  }

  /** Finished trendline/fib requires time on both anchors. */
  function isFinishedAnchor(a) {
    return !!(a && Number.isFinite(a.price) && a.time != null && Number.isFinite(a.time));
  }

  /** FRVP is a time interval. Price is not part of finished SSOT. */
  function isFinishedTime(a) {
    return !!(a && a.time != null && Number.isFinite(a.time));
  }

  function timeOnlyAnchor(point) {
    if (!point || typeof point !== 'object') return null;
    const t = Number(point.time);
    if (!Number.isFinite(t)) return null;
    return { time: Math.floor(t), price: 0 };
  }

  function cloneAnchor(a) {
    if (!a) return null;
    const out = { time: a.time, price: a.price };
    if (a.logical != null) out.logical = a.logical;
    return out;
  }

  function emitRender(slotId) {
    if (hooks && typeof hooks.render === 'function') {
      hooks.render(resolveSlotId(slotId), getRenderModel(slotId));
    }
    notifyChrome();
  }

  function emitToolChange(slotId, active, type) {
    if (hooks && typeof hooks.onToolChange === 'function') {
      hooks.onToolChange(resolveSlotId(slotId), !!active, type || null);
    }
  }

  function emitSelection(slotId, id) {
    const sid = resolveSlotId(slotId);
    if (!isSharedReadOnly(sid)) {
      lastWritableSel = id ? { slotId: sid, drawingId: id } : null;
    }
    if (hooks && typeof hooks.onSelectionChange === 'function') {
      hooks.onSelectionChange(sid, id || null);
    }
    notifyChrome();
  }

  function lastWritableSelection() {
    if (!lastWritableSel) return null;
    if (isSharedReadOnly(lastWritableSel.slotId)) return null;
    const b = bag(lastWritableSel.slotId);
    if (!lastWritableSel.drawingId || b.selectedId !== lastWritableSel.drawingId) return null;
    return { slotId: lastWritableSel.slotId, drawingId: lastWritableSel.drawingId };
  }

  function notifyChrome() {
    if (typeof global.DrawingObjectChrome !== 'undefined'
      && typeof global.DrawingObjectChrome.sync === 'function') {
      global.DrawingObjectChrome.sync();
    }
  }

  function emitFrvpNeedsRefresh(slotId, drawingId) {
    if (hooks && typeof hooks.onFrvpNeedsRefresh === 'function' && drawingId) {
      hooks.onFrvpNeedsRefresh(resolveSlotId(slotId), drawingId);
    }
  }

  function bind(next) {
    hooks = next && typeof next === 'object' ? next : null;
    for (const id of slots.keys()) emitRender(id);
  }

  function unbind() {
    hooks = null;
  }

  function snapshotDrawing(d) {
    if (!d) return null;
    const out = {
      id: d.id,
      type: d.type,
      anchors: [cloneAnchor(d.anchors[0]), cloneAnchor(d.anchors[1])],
      visibility: cloneVisibility(d.visibility),
    };
    if (d.type === TYPE.TRENDLINE) out.style = cloneTrendStyle(d.style);
    if (d.type === TYPE.FIB_RETRACEMENT) out.style = cloneFibStyle(d.style);
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      out.style = cloneFrvpStyle(d.style);
      out.vap = cloneVapState(d.vap);
    }
    return out;
  }

  function list(slotId) {
    return bag(sourceSlot(slotId)).drawings.map(snapshotDrawing);
  }

  function get(slotId, drawingId) {
    return snapshotDrawing(bag(sourceSlot(slotId)).drawings.find((x) => x.id === drawingId));
  }

  function getToolState(slotId) {
    const b = bag(slotId);
    return {
      tool: b.tool,
      armedType: b.armedType,
      selectedId: b.selectedId,
      drag: b.drag,
    };
  }

  function isArmed(slotId) {
    const b = bag(slotId);
    return b.tool === TOOL.ARMED || b.tool === TOOL.PLACING;
  }

  function getSelection(slotId) {
    return bag(slotId).selectedId;
  }

  function getRenderModel(slotId) {
    const local = bag(slotId);
    const src = bag(sourceSlot(slotId));
    const draftBag = src === local ? local : src;
    return {
      drawings: src.drawings.map(snapshotDrawing),
      selectedId: local.selectedId,
      draft: draftBag.draft
        ? { a: cloneAnchor(draftBag.draft.a), b: cloneAnchor(draftBag.draft.b), preview: true }
        : null,
      tool: local.tool,
      armedType: local.armedType,
      hidden: !!local.hidden,
    };
  }

  function select(slotId, drawingId) {
    const b = bag(slotId);
    const want = isSharedReadOnly(slotId) ? null : drawingId;
    const next = want && b.drawings.some((d) => d.id === want) ? want : null;
    if (b.selectedId === next) return next;
    b.selectedId = next;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    emitSelection(slotId, next);
    emitRender(slotId);
    return next;
  }

  /**
   * Programmatic create (tests / future restore). Requires finished anchors.
   * @returns {string|null} id
   */
  function create(slotId, spec) {
    if (isSharedReadOnly(slotId)) return null;
    if (!spec || !isKnownType(spec.type)) return null;
    const a = normalizeAnchor(spec.anchors && spec.anchors[0], { requireTime: true });
    const c = normalizeAnchor(spec.anchors && spec.anchors[1], { requireTime: true });
    if (!a || !c) return null;
    const drawing = {
      id: nextId(),
      type: spec.type,
      anchors: [a, c],
      visibility: cloneVisibility(spec.visibility),
    };
    if (spec.type === TYPE.TRENDLINE) {
      drawing.style = cloneTrendStyle(spec.style);
    }
    if (spec.type === TYPE.FIB_RETRACEMENT) {
      drawing.style = cloneFibStyle(spec.style || defaultFibStyle());
    }
    if (spec.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      drawing.anchors = [
        { time: a.time, price: 0 },
        { time: c.time, price: 0 },
      ];
      drawing.style = cloneFrvpStyle(spec.style || defaultFrvpStyle());
      drawing.vap = emptyVapState();
    }
    const b = bag(slotId);
    b.drawings.push(drawing);
    b.selectedId = drawing.id;
    persistNow();
    emitSelection(slotId, drawing.id);
    emitRender(slotId);
    if (drawing.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      emitFrvpNeedsRefresh(slotId, drawing.id);
    }
    return drawing.id;
  }

  function remove(slotId, drawingId) {
    if (isSharedReadOnly(slotId)) return false;
    const b = bag(slotId);
    const before = b.drawings.length;
    b.drawings = b.drawings.filter((d) => d.id !== drawingId);
    if (b.drawings.length === before) return false;
    if (b.selectedId === drawingId) {
      b.selectedId = null;
      b.drag = DRAG.NONE;
      b.dragOrigin = null;
      b.dragAnchors = null;
      emitSelection(slotId, null);
    }
    persistNow();
    emitRender(slotId);
    return true;
  }

  function clear(slotId) {
    if (isSharedReadOnly(slotId)) return;
    const b = bag(slotId);
    b.drawings = [];
    b.draft = null;
    b.selectedId = null;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    if (b.tool === TOOL.PLACING) b.tool = TOOL.ARMED;
    persistNow();
    emitSelection(slotId, null);
    emitRender(slotId);
  }

  function destroy(slotId) {
    const id = resolveSlotId(slotId);
    slots.delete(id);
    persistNow();
    emitRender(id);
  }

  function arm(slotId, type) {
    if (!isKnownType(type)) return false;
    const b = bag(slotId);
    b.tool = TOOL.ARMED;
    b.armedType = type;
    b.draft = null;
    b.selectedId = null;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    emitSelection(slotId, null);
    emitToolChange(slotId, true, type);
    emitRender(slotId);
    return true;
  }

  function disarm(slotId) {
    const b = bag(slotId);
    const was = b.tool !== TOOL.IDLE;
    b.tool = TOOL.IDLE;
    b.armedType = null;
    b.draft = null;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    if (was) emitToolChange(slotId, false, null);
    emitRender(slotId);
    return true;
  }

  function toggle(slotId, type) {
    const b = bag(slotId);
    if (b.tool !== TOOL.IDLE && b.armedType === (type || TYPE.TRENDLINE)) {
      return disarm(slotId);
    }
    return arm(slotId, type || TYPE.TRENDLINE);
  }

  function cancel(slotId) {
    const b = bag(slotId);
    if (b.drag) {
      if (b.dragAnchors && b.selectedId) {
        const d = b.drawings.find((x) => x.id === b.selectedId);
        if (d) {
          d.anchors[0] = cloneAnchor(b.dragAnchors.a);
          d.anchors[1] = cloneAnchor(b.dragAnchors.b);
        }
      }
      b.drag = DRAG.NONE;
      b.dragOrigin = null;
      b.dragAnchors = null;
      emitRender(slotId);
      return true;
    }
    if (b.tool === TOOL.PLACING) {
      b.draft = null;
      b.tool = TOOL.ARMED;
      emitRender(slotId);
      return true;
    }
    if (b.selectedId) {
      select(slotId, null);
      return true;
    }
    return false;
  }

  function deleteSelected(slotId) {
    const b = bag(slotId);
    if (!b.selectedId) return false;
    return remove(slotId, b.selectedId);
  }

  /**
   * Hit-test helper for ChartAdapter: returns 'a'|'b'|'body'|null given pixel distances.
   * Adapter projects anchors then calls this with distances in px.
   */
  function classifyHit(distA, distB, distBody) {
    const aOk = Number.isFinite(distA) && distA <= HANDLE_PX;
    const bOk = Number.isFinite(distB) && distB <= HANDLE_PX;
    if (aOk && (!bOk || distA <= distB)) return DRAG.A;
    if (bOk) return DRAG.B;
    if (Number.isFinite(distBody) && distBody <= HIT_PX) return DRAG.BODY;
    return DRAG.NONE;
  }

  /**
   * Distance from point P to segment AB in 2D (for adapter hit-test).
   */
  function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 <= 1e-12) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = x1 + t * dx;
    const qy = y1 + t * dy;
    return Math.hypot(px - qx, py - qy);
  }

  function beginDrag(slotId, drawingId, mode, originPoint) {
    if (isSharedReadOnly(slotId)) return false;
    const b = bag(slotId);
    const d = b.drawings.find((x) => x.id === drawingId);
    const origin = normalizeAnchor(originPoint);
    if (!d || !mode || !origin) return false;
    b.selectedId = drawingId;
    b.drag = mode;
    b.dragOrigin = cloneAnchor(origin);
    b.dragAnchors = {
      a: cloneAnchor(d.anchors[0]),
      b: cloneAnchor(d.anchors[1]),
    };
    emitSelection(slotId, drawingId);
    emitRender(slotId);
    return true;
  }

  function applyDrag(slotId, point) {
    if (isSharedReadOnly(slotId)) return false;
    const b = bag(slotId);
    if (!b.drag || !b.dragOrigin || !b.dragAnchors || !b.selectedId) return false;
    const cur = normalizeAnchor(point);
    if (!cur) return false;
    const d = b.drawings.find((x) => x.id === b.selectedId);
    if (!d) return false;

    if (b.drag === DRAG.A || b.drag === DRAG.BODY) {
      /* handled below */
    }

    const frvp = d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE;
    if (b.drag === DRAG.A) {
      if (frvp) {
        if (cur.time == null) return false;
        d.anchors[0] = { time: cur.time, price: 0 };
        emitRender(slotId);
        return true;
      }
      const next = normalizeAnchor({
        time: cur.time != null ? cur.time : b.dragAnchors.a.time,
        price: cur.price,
        logical: cur.logical,
      }, { requireTime: true });
      if (!next) return false;
      d.anchors[0] = next;
      emitRender(slotId);
      return true;
    }
    if (b.drag === DRAG.B) {
      if (frvp) {
        if (cur.time == null) return false;
        d.anchors[1] = { time: cur.time, price: 0 };
        emitRender(slotId);
        return true;
      }
      const next = normalizeAnchor({
        time: cur.time != null ? cur.time : b.dragAnchors.b.time,
        price: cur.price,
        logical: cur.logical,
      }, { requireTime: true });
      if (!next) return false;
      d.anchors[1] = next;
      emitRender(slotId);
      return true;
    }
    if (b.drag === DRAG.BODY) {
      if (cur.time == null || b.dragOrigin.time == null) return false;
      const dTime = cur.time - b.dragOrigin.time;
      const a0 = b.dragAnchors.a;
      const b0 = b.dragAnchors.b;
      if (frvp) {
        if (!isFinishedTime(a0) || !isFinishedTime(b0)) return false;
        d.anchors[0] = { time: a0.time + dTime, price: 0 };
        d.anchors[1] = { time: b0.time + dTime, price: 0 };
        emitRender(slotId);
        return true;
      }
      const dPrice = cur.price - b.dragOrigin.price;
      if (!isFinishedAnchor(a0) || !isFinishedAnchor(b0)) return false;
      d.anchors[0] = { time: a0.time + dTime, price: a0.price + dPrice };
      d.anchors[1] = { time: b0.time + dTime, price: b0.price + dPrice };
      emitRender(slotId);
      return true;
    }
    return false;
  }

  function endDrag(slotId) {
    const b = bag(slotId);
    if (!b.drag) return false;
    const id = b.selectedId;
    const d = id ? b.drawings.find((x) => x.id === id) : null;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    persistNow();
    emitRender(slotId);
    if (d && d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      emitFrvpNeedsRefresh(slotId, id);
    }
    return true;
  }

  function onPointerDown(slotId, hostId, point, hit) {
    if (String(hostId || '').trim() !== HOST) return false;
    if (isSharedReadOnly(slotId)) return false;
    const b = bag(slotId);

    // Creation path
    if (b.tool === TOOL.ARMED || b.tool === TOOL.PLACING) {
      const frvp = b.armedType === TYPE.FIXED_RANGE_VOLUME_PROFILE;
      const p = frvp ? timeOnlyAnchor(point) : normalizeAnchor(point);
      if (!p) return false;
      if (b.tool === TOOL.ARMED) {
        b.draft = { a: p, b: p };
        b.tool = TOOL.PLACING;
        emitRender(slotId);
        return true;
      }
      // placing → finish
      if (!b.draft) return false;
      const a = b.draft.a;
      const c = p;
      const ready = frvp
        ? (isFinishedTime(a) && isFinishedTime(c))
        : (isFinishedAnchor(a) && isFinishedAnchor(c));
      if (!ready) {
        b.draft.b = c;
        emitRender(slotId);
        return true;
      }
      const drawing = {
        id: nextId(),
        type: b.armedType || TYPE.TRENDLINE,
        anchors: frvp
          ? [{ time: a.time, price: 0 }, { time: c.time, price: 0 }]
          : [
            { time: a.time, price: a.price },
            { time: c.time, price: c.price },
          ],
        visibility: defaultVisibility(),
      };
      if (drawing.type === TYPE.TRENDLINE) drawing.style = defaultTrendStyle();
      if (drawing.type === TYPE.FIB_RETRACEMENT) drawing.style = defaultFibStyle();
      if (drawing.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
        drawing.style = defaultFrvpStyle();
        drawing.vap = emptyVapState();
      }
      b.drawings.push(drawing);
      b.draft = null;
      b.tool = TOOL.IDLE;
      b.armedType = null;
      b.selectedId = drawing.id;
      persistNow();
      emitToolChange(slotId, false, null);
      emitSelection(slotId, drawing.id);
      emitRender(slotId);
      if (drawing.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
        emitFrvpNeedsRefresh(slotId, drawing.id);
      }
      return true;
    }

    // Selection / edit path (idle tool)
    if (hit && hit.drawingId && hit.mode) {
      return beginDrag(slotId, hit.drawingId, hit.mode, point);
    }
    if (b.selectedId) {
      select(slotId, null);
      return true;
    }
    return false;
  }

  function onPointerMove(slotId, hostId, point) {
    if (String(hostId || '').trim() !== HOST) return false;
    if (isSharedReadOnly(slotId)) return false;
    const b = bag(slotId);
    if (b.drag) return applyDrag(slotId, point);
    if (b.tool !== TOOL.PLACING || !b.draft) return false;
    const frvp = b.armedType === TYPE.FIXED_RANGE_VOLUME_PROFILE;
    const p = frvp ? timeOnlyAnchor(point) : normalizeAnchor(point);
    if (!p) return false;
    b.draft.b = p;
    emitRender(slotId);
    return true;
  }

  function onPointerUp(slotId) {
    return endDrag(slotId);
  }

  function updateStyle(slotId, drawingId, patch) {
    if (isSharedReadOnly(slotId)) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d) return false;
    if (d.type === TYPE.TRENDLINE) {
      d.style = cloneTrendStyle({ ...cloneTrendStyle(d.style), ...(patch || {}) });
      persistNow();
      emitRender(slotId);
      return true;
    }
    if (d.type === TYPE.FIB_RETRACEMENT) {
      const next = cloneFibStyle({ ...cloneFibStyle(d.style), ...(patch || {}) });
      if (patch && Array.isArray(patch.levels)) next.levels = cloneFibStyle({ levels: patch.levels }).levels;
      d.style = next;
      persistNow();
      emitRender(slotId);
      return true;
    }
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      const prev = cloneFrvpStyle(d.style);
      const next = cloneFrvpStyle({ ...prev, ...(patch || {}) });
      d.style = next;
      persistNow();
      emitRender(slotId);
      const calcChanged = prev.rowSize !== next.rowSize
        || prev.vaPercent !== next.vaPercent
        || prev.extendRight !== next.extendRight;
      if (calcChanged) emitFrvpNeedsRefresh(slotId, drawingId);
      return true;
    }
    return false;
  }

  function resetStyle(slotId, drawingId) {
    if (isSharedReadOnly(slotId)) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d) return false;
    if (d.type === TYPE.TRENDLINE) {
      d.style = defaultTrendStyle();
      persistNow();
      emitRender(slotId);
      return true;
    }
    if (d.type === TYPE.FIB_RETRACEMENT) {
      d.style = defaultFibStyle();
      persistNow();
      emitRender(slotId);
      return true;
    }
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) {
      d.style = defaultFrvpStyle();
      persistNow();
      emitRender(slotId);
      emitFrvpNeedsRefresh(slotId, drawingId);
      return true;
    }
    return false;
  }

  /**
   * Attach Go VAPResult (opaque). Browser must not alter bins.
   * @returns {boolean}
   */
  function updateVisibility(slotId, drawingId, nextVis) {
    if (isSharedReadOnly(slotId)) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d) return false;
    d.visibility = cloneVisibility(nextVis);
    persistNow();
    emitRender(slotId);
    return true;
  }

  function setVap(slotId, drawingId, vapState) {
    if (isSharedReadOnly(slotId)) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d || d.type !== TYPE.FIXED_RANGE_VOLUME_PROFILE) return false;
    d.vap = cloneVapState(vapState);
    emitRender(slotId);
    return true;
  }

  /** Distance from point to axis-aligned rect (0 if inside). */
  function pointToRectDistance(px, py, x0, y0, x1, y1) {
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    if (px >= left && px <= right && py >= top && py <= bottom) return 0;
    const cx = Math.max(left, Math.min(px, right));
    const cy = Math.max(top, Math.min(py, bottom));
    return Math.hypot(px - cx, py - cy);
  }

  /** FRVP time range in ms from anchors (seconds). Right bar included via +intervalMs. */
  function frvpRangeMs(anchors, intervalMs) {
    const a = anchors && anchors[0];
    const b = anchors && anchors[1];
    if (!isFinishedTime(a) || !isFinishedTime(b)) return null;
    const t0 = Math.min(a.time, b.time) * 1000;
    const t1 = Math.max(a.time, b.time) * 1000;
    const step = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : 60_000;
    return { rangeStartMs: t0, rangeEndMs: t1 + step };
  }

  function updateTimes(slotId, drawingId, t1, t2) {
    if (isSharedReadOnly(slotId)) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d || d.type !== TYPE.FIXED_RANGE_VOLUME_PROFILE) return false;
    const a = Number(t1);
    const b = Number(t2);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    d.anchors[0] = { time: Math.floor(a), price: 0 };
    d.anchors[1] = { time: Math.floor(b), price: 0 };
    persistNow();
    emitRender(slotId);
    emitFrvpNeedsRefresh(slotId, drawingId);
    return true;
  }

  function restoreAppearance(slotId, drawingId, snap) {
    if (isSharedReadOnly(slotId) || !snap) return false;
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d) return false;
    if (snap.visibility) d.visibility = cloneVisibility(snap.visibility);
    if (d.type === TYPE.TRENDLINE && snap.style) d.style = cloneTrendStyle(snap.style);
    if (d.type === TYPE.FIB_RETRACEMENT && snap.style) d.style = cloneFibStyle(snap.style);
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE && snap.style) d.style = cloneFrvpStyle(snap.style);
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE && snap.t1 != null && snap.t2 != null) {
      d.anchors[0] = { time: Math.floor(Number(snap.t1)), price: 0 };
      d.anchors[1] = { time: Math.floor(Number(snap.t2)), price: 0 };
    }
    persistNow();
    emitRender(slotId);
    if (d.type === TYPE.FIXED_RANGE_VOLUME_PROFILE) emitFrvpNeedsRefresh(slotId, drawingId);
    return true;
  }

  function _resetForTests() {
    persistReady = false;
    persistStore = null;
    lastWritableSel = null;
    drawOnAllCharts = true;
    slots.clear();
    idSeq = 0;
    hooks = null;
  }

  const DrawingController = {
    TYPE,
    TOOL,
    DRAG,
    HOST,
    HIT_PX,
    HANDLE_PX,
    DEFAULT_FIB_LEVELS,
    defaultFibStyle,
    defaultFrvpStyle,
    defaultTrendStyle,
    cloneStyle,
    cloneFibStyle,
    cloneFrvpStyle,
    cloneTrendStyle,
    fibPrice,
    bind,
    unbind,
    resolveSlotId,
    list,
    get,
    getToolState,
    getRenderModel,
    getSelection,
    isArmed,
    arm,
    disarm,
    toggle,
    cancel,
    create,
    remove,
    clear,
    destroy,
    select,
    deleteSelected,
    classifyHit,
    pointToSegmentDistance,
    pointToRectDistance,
    frvpRangeMs,
    beginDrag,
    applyDrag,
    endDrag,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    updateStyle,
    resetStyle,
    restoreAppearance,
    lastWritableSelection,
    setVap,
    updateVisibility,
    defaultVisibility,
    cloneVisibility,
    classifyInterval,
    isVisibleOnInterval,
    applyVisibilityPreset,
    VIS_CATS,
    VIS_LIMITS,
    updateTimes,
    timeOnlyAnchor,
    normalizeAnchor,
    isFinishedAnchor,
    isFinishedTime,
    initPersistence,
    isHidden,
    setHidden,
    toggleHidden,
    isDrawOnAllCharts,
    setDrawOnAllCharts,
    toggleDrawOnAllCharts,
    sourceSlot,
    isSharedReadOnly,
    LS_KEY,
    PERSIST_VERSION,
    _resetForTests,
  };

  global.DrawingController = DrawingController;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DrawingController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
