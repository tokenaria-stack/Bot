/**
 * Per-chart Bollinger settings. Defaults only until the settings menu exists.
 */
(function (global) {
  'use strict';

  function storageKey(slotId) {
    return 'dashboard_bb_v1:' + (slotId || 'live');
  }

  function storage(store) {
    if (store) return store;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function defaults(slotId) {
    return {
      slotId: slotId || 'live',
      enabled: false,
      visible: true,
      basis: 'sma',
      length: 20,
      mult: 2,
      source: 'close',
      offset: 0,
      plots: defaultPlots(),
      visibility: defaultVisibility(),
    };
  }

  function defaultPlots() {
    return {
      basis: { show: true, color: '#2962FF', style: 'solid' },
      upper: { show: true, color: '#F23645', style: 'solid' },
      lower: { show: true, color: '#089981', style: 'solid' },
      background: { show: true, color: 'rgba(33, 150, 243, 0.05)' },
    };
  }

  function defaultVisibility() {
    return {
      seconds: { on: true, min: 1, max: 59 },
      minutes: { on: true, min: 1, max: 59 },
      hours: { on: true, min: 1, max: 24 },
      days: { on: true, min: 1, max: 366 },
      weeks: { on: true, min: 1, max: 52 },
      months: { on: true, min: 1, max: 12 },
    };
  }

  function plot(raw, fallback) {
    const style = raw && (raw.style === 'dashed' || raw.style === 'dotted') ? raw.style : fallback.style;
    return {
      show: !raw || raw.show !== false,
      color: (raw && raw.color) || fallback.color,
      style,
    };
  }

  function load(slotId, store) {
    const base = defaults(slotId);
    const s = storage(store);
    if (!s) return base;
    let raw = null;
    try { raw = JSON.parse(s.getItem(storageKey(slotId)) || 'null'); } catch { raw = null; }
    if (!raw || typeof raw !== 'object') return base;
    const basis = raw.basis === 'ema' ? 'ema' : 'sma';
    const source = ['open', 'high', 'low', 'close'].includes(raw.source) ? raw.source : 'close';
    const length = Math.max(1, Math.round(Number(raw.length) || 20));
    let mult = Number(raw.mult);
    if (!Number.isFinite(mult) || mult < 0.001 || mult > 50) mult = 2;
    let offset = Math.round(Number(raw.offset) || 0);
    if (offset > 500 || offset < -500) offset = 0;
    return {
      slotId: base.slotId,
      enabled: !!raw.enabled,
      visible: raw.visible !== false,
      basis,
      length,
      mult,
      source,
      offset,
      plots: {
        basis: plot(raw.plots && raw.plots.basis, base.plots.basis),
        upper: plot(raw.plots && raw.plots.upper, base.plots.upper),
        lower: plot(raw.plots && raw.plots.lower, base.plots.lower),
        background: {
          show: !(raw.plots && raw.plots.background && raw.plots.background.show === false),
          color: (raw.plots && raw.plots.background && raw.plots.background.color) || base.plots.background.color,
        },
      },
      visibility: normalizeVisibility(raw.visibility, base.visibility),
    };
  }

  function normalizeVisibility(raw, base) {
    const out = {};
    Object.keys(base).forEach((key) => {
      const row = raw && raw[key];
      const min = Math.round(Number(row && row.min));
      const max = Math.round(Number(row && row.max));
      out[key] = {
        on: !row || row.on !== false,
        min: Number.isFinite(min) ? min : base[key].min,
        max: Number.isFinite(max) ? max : base[key].max,
      };
    });
    return out;
  }

  function timeframeBand(tf) {
    const text = String(tf || '');
    const size = parseInt(text, 10);
    const n = Number.isFinite(size) ? size : 1;
    if (/s$/i.test(text)) return ['seconds', n];
    if (/m$/.test(text)) return ['minutes', n];
    if (/h$/i.test(text)) return ['hours', n];
    if (/d$/i.test(text)) return ['days', n];
    if (/w$/i.test(text)) return ['weeks', n];
    if (/M$/.test(text)) return ['months', n];
    return null;
  }

  function visibleOnChart(pref, tf) {
    if (!pref || !pref.enabled || pref.visible === false) return false;
    const hit = timeframeBand(tf);
    if (!hit || !pref.visibility) return true;
    const band = pref.visibility[hit[0]];
    if (!band || band.on === false) return false;
    return hit[1] >= band.min && hit[1] <= band.max;
  }

  function save(slotId, pref, store) {
    const next = load(slotId, { getItem: () => JSON.stringify(pref) });
    next.enabled = !!(pref && pref.enabled);
    next.visible = !(pref && pref.visible === false);
    const s = storage(store);
    if (s) s.setItem(storageKey(slotId), JSON.stringify(next));
    return next;
  }

  const BBPrefs = { storageKey, defaults, load, save, visibleOnChart, timeframeBand };
  global.BBPrefs = BBPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = BBPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
