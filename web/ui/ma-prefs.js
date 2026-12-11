/**
 * Per-chart moving-average collection. localStorage only. No average math.
 */
(function (global) {
  'use strict';

  const MAX_LINES = 12;
  const COLORS = ['#2962FF', '#FF9800', '#089981', '#E91E63', '#9C27B0', '#00BCD4'];

  function storageKey(slotId) {
    return 'dashboard_ma_v1:' + (slotId || 'live');
  }

  function storage(store) {
    if (store) return store;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function empty(slotId) {
    return { slotId: slotId || 'live', enabled: false, visible: true, lines: [] };
  }

  function clampOffset(value) {
    const n = Math.round(Number(value) || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-500, Math.min(500, n));
  }

  function clampWidth(value) {
    const n = Math.round(Number(value) || 2);
    if (n < 1) return 1;
    if (n > 4) return 4;
    return n;
  }

  function normalizeLine(raw, index) {
    const type = raw && raw.type === 'sma' ? 'sma' : 'ema';
    const length = Math.max(1, Math.round(Number(raw && raw.length) || 9));
    return {
      id: String(raw && raw.id || ''),
      type,
      length,
      source: ['open', 'high', 'low', 'close'].includes(raw && raw.source) ? raw.source : 'close',
      offset: clampOffset(raw && raw.offset),
      color: (raw && raw.color) || COLORS[index % COLORS.length],
      width: clampWidth(raw && raw.width),
      style: raw && raw.style === 'dashed' || raw && raw.style === 'dotted' ? raw.style : 'solid',
      enabled: !(raw && raw.enabled === false),
    };
  }

  function load(slotId, store) {
    const key = storageKey(slotId);
    const s = storage(store);
    const base = empty(slotId);
    if (!s) return base;
    let raw = null;
    try { raw = JSON.parse(s.getItem(key) || 'null'); } catch { raw = null; }
    if (!raw || typeof raw !== 'object') return base;
    const lines = [];
    const seen = new Set();
    (Array.isArray(raw.lines) ? raw.lines : []).forEach((row) => {
      const line = normalizeLine(row, lines.length);
      if (!line.id || seen.has(line.id) || lines.length >= MAX_LINES) return;
      seen.add(line.id);
      lines.push(line);
    });
    return { slotId: base.slotId, enabled: !!raw.enabled, visible: raw.visible !== false, lines };
  }

  function save(slotId, pref, store) {
    const next = load(slotId, { getItem: () => JSON.stringify(pref) });
    next.enabled = !!(pref && pref.enabled);
    next.visible = !(pref && pref.visible === false);
    const s = storage(store);
    if (s) s.setItem(storageKey(slotId), JSON.stringify(next));
    return next;
  }

  function nextId(lines) {
    const used = new Set((lines || []).map((line) => line.id));
    let n = 1;
    while (used.has('ma-' + n)) n += 1;
    return 'ma-' + n;
  }

  function add(lines, type) {
    const list = Array.isArray(lines) ? lines.slice() : [];
    if (list.length >= MAX_LINES) return null;
    const kind = type === 'sma' ? 'sma' : 'ema';
    list.push(normalizeLine({
      id: nextId(list),
      type: kind,
      length: 9,
      color: COLORS[list.length % COLORS.length],
      enabled: true,
    }, list.length));
    return list;
  }

  function remove(lines, id) {
    return (Array.isArray(lines) ? lines : []).filter((line) => line.id !== id);
  }

  const MAPrefs = { MAX_LINES, COLORS, storageKey, load, save, add, remove };
  global.MAPrefs = MAPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = MAPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
