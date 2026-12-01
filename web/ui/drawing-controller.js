/**
 * DrawingController — Chapter 1 common graphical Drawing owner.
 *
 * Owns lifecycle + state for interactive drawings per chart slot.
 * Types: Trendline, Fibonacci retracement. Geometry-specific fields live on
 * the drawing instance (`style`). ChartAdapter projects and paints.
 *
 * Anchors (finished): { time, price } — unix seconds + price.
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

  function cloneStyle(style) {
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
    return type === TYPE.TRENDLINE || type === TYPE.FIB_RETRACEMENT;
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

  /** @type {Map<string, SlotBag>} */
  const slots = new Map();
  let idSeq = 0;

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
      tool: TOOL.IDLE,
      armedType: null,
      draft: null,
      selectedId: null,
      drag: DRAG.NONE,
      dragOrigin: null,
      dragAnchors: null,
    };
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

  /** Finished trendline requires time on both anchors. */
  function isFinishedAnchor(a) {
    return !!(a && Number.isFinite(a.price) && a.time != null && Number.isFinite(a.time));
  }

  function cloneAnchor(a) {
    if (!a) return null;
    const out = { time: a.time, price: a.price };
    if (a.logical != null) out.logical = a.logical;
    return out;
  }

  function emitRender(slotId) {
    if (!hooks || typeof hooks.render !== 'function') return;
    hooks.render(resolveSlotId(slotId), getRenderModel(slotId));
  }

  function emitToolChange(slotId, active, type) {
    if (hooks && typeof hooks.onToolChange === 'function') {
      hooks.onToolChange(resolveSlotId(slotId), !!active, type || null);
    }
  }

  function emitSelection(slotId, id) {
    if (hooks && typeof hooks.onSelectionChange === 'function') {
      hooks.onSelectionChange(resolveSlotId(slotId), id || null);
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
    };
    if (d.type === TYPE.FIB_RETRACEMENT) out.style = cloneStyle(d.style);
    return out;
  }

  function list(slotId) {
    return bag(slotId).drawings.map(snapshotDrawing);
  }

  function get(slotId, drawingId) {
    return snapshotDrawing(bag(slotId).drawings.find((x) => x.id === drawingId));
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
    const b = bag(slotId);
    return {
      drawings: list(slotId),
      selectedId: b.selectedId,
      draft: b.draft
        ? { a: cloneAnchor(b.draft.a), b: cloneAnchor(b.draft.b), preview: true }
        : null,
      tool: b.tool,
      armedType: b.armedType,
    };
  }

  function select(slotId, drawingId) {
    const b = bag(slotId);
    const next = drawingId && b.drawings.some((d) => d.id === drawingId) ? drawingId : null;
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
    if (!spec || !isKnownType(spec.type)) return null;
    const a = normalizeAnchor(spec.anchors && spec.anchors[0], { requireTime: true });
    const c = normalizeAnchor(spec.anchors && spec.anchors[1], { requireTime: true });
    if (!a || !c) return null;
    const drawing = {
      id: nextId(),
      type: spec.type,
      anchors: [a, c],
    };
    if (spec.type === TYPE.FIB_RETRACEMENT) {
      drawing.style = cloneStyle(spec.style || defaultFibStyle());
    }
    const b = bag(slotId);
    b.drawings.push(drawing);
    b.selectedId = drawing.id;
    emitSelection(slotId, drawing.id);
    emitRender(slotId);
    return drawing.id;
  }

  function remove(slotId, drawingId) {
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
    emitRender(slotId);
    return true;
  }

  function clear(slotId) {
    const b = bag(slotId);
    b.drawings = [];
    b.draft = null;
    b.selectedId = null;
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    if (b.tool === TOOL.PLACING) b.tool = TOOL.ARMED;
    emitSelection(slotId, null);
    emitRender(slotId);
  }

  function destroy(slotId) {
    const id = resolveSlotId(slotId);
    slots.delete(id);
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
    const b = bag(slotId);
    if (!b.drag || !b.dragOrigin || !b.dragAnchors || !b.selectedId) return false;
    const cur = normalizeAnchor(point);
    if (!cur) return false;
    const d = b.drawings.find((x) => x.id === b.selectedId);
    if (!d) return false;

    if (b.drag === DRAG.A || b.drag === DRAG.BODY) {
      /* handled below */
    }

    if (b.drag === DRAG.A) {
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
      const dPrice = cur.price - b.dragOrigin.price;
      const a0 = b.dragAnchors.a;
      const b0 = b.dragAnchors.b;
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
    b.drag = DRAG.NONE;
    b.dragOrigin = null;
    b.dragAnchors = null;
    emitRender(slotId);
    return true;
  }

  function onPointerDown(slotId, hostId, point, hit) {
    if (String(hostId || '').trim() !== HOST) return false;
    const b = bag(slotId);

    // Creation path
    if (b.tool === TOOL.ARMED || b.tool === TOOL.PLACING) {
      const p = normalizeAnchor(point);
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
      if (!isFinishedAnchor(a) || !isFinishedAnchor(c)) {
        // Keep placing; adapter should prefer points with time.
        b.draft.b = c;
        emitRender(slotId);
        return true;
      }
      const drawing = {
        id: nextId(),
        type: b.armedType || TYPE.TRENDLINE,
        anchors: [
          { time: a.time, price: a.price },
          { time: c.time, price: c.price },
        ],
      };
      if (drawing.type === TYPE.FIB_RETRACEMENT) drawing.style = defaultFibStyle();
      b.drawings.push(drawing);
      b.draft = null;
      b.tool = TOOL.IDLE;
      b.armedType = null;
      b.selectedId = drawing.id;
      emitToolChange(slotId, false, null);
      emitSelection(slotId, drawing.id);
      emitRender(slotId);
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
    const b = bag(slotId);
    if (b.drag) return applyDrag(slotId, point);
    if (b.tool !== TOOL.PLACING || !b.draft) return false;
    const p = normalizeAnchor(point);
    if (!p) return false;
    b.draft.b = p;
    emitRender(slotId);
    return true;
  }

  function onPointerUp(slotId) {
    return endDrag(slotId);
  }

  function updateStyle(slotId, drawingId, patch) {
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d || d.type !== TYPE.FIB_RETRACEMENT) return false;
    const next = cloneStyle({ ...cloneStyle(d.style), ...(patch || {}) });
    if (patch && Array.isArray(patch.levels)) next.levels = cloneStyle({ levels: patch.levels }).levels;
    d.style = next;
    emitRender(slotId);
    return true;
  }

  function resetStyle(slotId, drawingId) {
    const d = bag(slotId).drawings.find((x) => x.id === drawingId);
    if (!d || d.type !== TYPE.FIB_RETRACEMENT) return false;
    d.style = defaultFibStyle();
    emitRender(slotId);
    return true;
  }

  function _resetForTests() {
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
    cloneStyle,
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
    beginDrag,
    applyDrag,
    endDrag,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    updateStyle,
    resetStyle,
    normalizeAnchor,
    isFinishedAnchor,
    _resetForTests,
  };

  global.DrawingController = DrawingController;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DrawingController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
