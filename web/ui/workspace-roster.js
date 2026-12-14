/**
 * WORKSPACE-ROSTER-V1. Parse/validate/serialize board composition.
 * Not indicator prefs, drawings, cameras, or market series.
 */
(function (root) {
  'use strict';

  const VERSION = 1;
  const LS_KEY = 'dashboard_workspace_roster_v1';
  const PRIMARY = 'primary';
  const MAX_SLOTS = 8;
  const SLOT_ID_RE = /^slot-\d+$/;
  const TF_RE = /^\d+[smhdwM]$/;

  function isPrimary(id) {
    return id === PRIMARY || id === 'live';
  }

  function resolveId(id) {
    if (id == null || id === '' || id === 'live') return PRIMARY;
    return String(id);
  }

  function validSlotId(id) {
    const s = resolveId(id);
    return s === PRIMARY || SLOT_ID_RE.test(s);
  }

  function tfAllowed(tf, allowed) {
    const t = String(tf || '');
    if (!t) return false;
    if (Array.isArray(allowed) && allowed.length) return allowed.indexOf(t) >= 0;
    return TF_RE.test(t);
  }

  function cloneHeights(raw) {
    if (!Array.isArray(raw)) return null;
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const n = Math.round(Number(raw[i]));
      if (!Number.isFinite(n) || n <= 0) return null;
      out.push(n);
    }
    return out;
  }

  function parse(raw) {
    if (raw == null || raw === '') return null;
    let doc = raw;
    if (typeof raw === 'string') {
      try { doc = JSON.parse(raw); } catch { return null; }
    }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
    if (Number(doc.version) !== VERSION) return null;
    if (!Array.isArray(doc.order) || !Array.isArray(doc.slots)) return null;
    return doc;
  }

  /**
   * @returns {null | {
   *   version: number,
   *   order: string[],
   *   slots: { id: string, symbol: string, timeframe: string }[],
   *   slotById: Object,
   *   cols: number,
   *   oneColRowHeights: number[]|null,
   *   maximizedSlotId: string|null,
   *   layoutSnapshot: { cols: number, oneColRowHeights: number[]|null }|null
   * }}
   */
  function validate(raw, opts) {
    const doc = parse(raw);
    if (!doc) return null;
    const maxSlots = Math.max(1, Math.min(MAX_SLOTS, Number(opts && opts.maxSlots) || MAX_SLOTS));
    const allowed = opts && opts.timeframes;
    const fallbackTf = (opts && opts.fallbackTf) || '1h';
    const byId = Object.create(null);
    const list = [];
    for (let i = 0; i < doc.slots.length; i++) {
      const rec = doc.slots[i];
      if (!rec || typeof rec !== 'object') continue;
      const id = resolveId(rec.id);
      if (!validSlotId(id) || byId[id]) continue;
      let tf = String(rec.timeframe || '');
      if (!tfAllowed(tf, allowed)) tf = fallbackTf;
      if (!tfAllowed(tf, allowed) && id !== PRIMARY) continue;
      const symbol = String(rec.symbol || 'BTCUSDT') || 'BTCUSDT';
      const slot = { id, symbol, timeframe: tf };
      byId[id] = slot;
      list.push(slot);
    }
    if (!byId[PRIMARY]) {
      byId[PRIMARY] = { id: PRIMARY, symbol: 'BTCUSDT', timeframe: '15m' };
      list.unshift(byId[PRIMARY]);
    }
    const seen = Object.create(null);
    const order = [];
    const srcOrder = doc.order.map(resolveId);
    if (srcOrder.indexOf(PRIMARY) < 0) return null;
    for (let i = 0; i < srcOrder.length; i++) {
      const id = srcOrder[i];
      if (seen[id] || !validSlotId(id) || !byId[id]) continue;
      seen[id] = true;
      order.push(id);
      if (order.length >= maxSlots) break;
    }
    if (order.indexOf(PRIMARY) < 0) return null;
    const cols = Math.max(1, Math.min(3, Math.floor(Number(doc.cols) || 1)));
    const heights = cloneHeights(doc.oneColRowHeights);
    let maximizedSlotId = doc.maximizedSlotId ? resolveId(doc.maximizedSlotId) : null;
    if (maximizedSlotId && order.indexOf(maximizedSlotId) < 0) maximizedSlotId = null;
    let layoutSnapshot = null;
    if (doc.layoutSnapshot && typeof doc.layoutSnapshot === 'object') {
      const sc = Math.max(1, Math.min(3, Math.floor(Number(doc.layoutSnapshot.cols) || cols)));
      layoutSnapshot = {
        cols: sc,
        oneColRowHeights: cloneHeights(doc.layoutSnapshot.oneColRowHeights),
      };
    }
    return {
      version: VERSION,
      order,
      slots: order.map((id) => byId[id]),
      slotById: byId,
      cols,
      oneColRowHeights: heights,
      maximizedSlotId,
      layoutSnapshot,
    };
  }

  function serialize(state) {
    const order = (state && state.order) ? state.order.slice() : [PRIMARY];
    const slots = (state && state.slots) ? state.slots.map((s) => ({
      id: resolveId(s.id),
      symbol: String(s.symbol || 'BTCUSDT'),
      timeframe: String(s.timeframe || ''),
    })) : [];
    return JSON.stringify({
      version: VERSION,
      order,
      slots,
      cols: Math.max(1, Math.min(3, Math.floor(Number(state && state.cols) || 1))),
      oneColRowHeights: cloneHeights(state && state.oneColRowHeights),
      maximizedSlotId: state && state.maximizedSlotId ? resolveId(state.maximizedSlotId) : null,
      layoutSnapshot: state && state.layoutSnapshot
        ? {
          cols: Math.max(1, Math.min(3, Math.floor(Number(state.layoutSnapshot.cols) || 1))),
          oneColRowHeights: cloneHeights(state.layoutSnapshot.oneColRowHeights),
        }
        : null,
    });
  }

  const WorkspaceRoster = {
    VERSION,
    LS_KEY,
    PRIMARY,
    parse,
    validate,
    serialize,
    validSlotId,
  };

  root.WorkspaceRoster = WorkspaceRoster;
  if (typeof module !== 'undefined' && module.exports) module.exports = WorkspaceRoster;
})(typeof window !== 'undefined' ? window : globalThis);
