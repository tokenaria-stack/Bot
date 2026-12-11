/**
 * Per-chart Moon Phases settings. One stored object owns colors, marker
 * visibility, positions, and timeframe visibility.
 */
(function (global) {
  'use strict';

  const DEFAULT = {
    enabled: false,
    visible: true,
    waxing: '#2962FF',
    waning: '#FFFFFF',
    newMoon: { show: true, position: 'above' },
    fullMoon: { show: true, position: 'below' },
    background: true,
    visibility: {
      seconds: { on: true, min: 1, max: 59 },
      minutes: { on: true, min: 1, max: 59 },
      hours: { on: true, min: 1, max: 24 },
      days: { on: true, min: 1, max: 366 },
      weeks: { on: true, min: 1, max: 52 },
      months: { on: true, min: 1, max: 12 },
    },
  };

  function storageKey(slotId) {
    return 'dashboard_moon_v1:' + (slotId || 'live');
  }

  function storage(store) {
    if (store) return store;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function color(value, fallback) {
    return /^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? String(value) : fallback;
  }

  function position(value, fallback) {
    return value === 'below' || value === 'above' ? value : fallback;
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

  function normalize(slotId, raw) {
    const base = JSON.parse(JSON.stringify(DEFAULT));
    base.slotId = slotId || 'live';
    if (!raw || typeof raw !== 'object') return base;
    return {
      slotId: base.slotId,
      enabled: !!raw.enabled,
      visible: raw.visible !== false,
      waxing: color(raw.waxing, base.waxing),
      waning: color(raw.waning, base.waning),
      newMoon: {
        show: !(raw.newMoon && raw.newMoon.show === false),
        position: position(raw.newMoon && raw.newMoon.position, base.newMoon.position),
      },
      fullMoon: {
        show: !(raw.fullMoon && raw.fullMoon.show === false),
        position: position(raw.fullMoon && raw.fullMoon.position, base.fullMoon.position),
      },
      background: raw.background !== false,
      visibility: normalizeVisibility(raw.visibility, base.visibility),
    };
  }

  function load(slotId, store) {
    const s = storage(store);
    if (!s) return normalize(slotId, null);
    let raw = null;
    try { raw = JSON.parse(s.getItem(storageKey(slotId)) || 'null'); } catch { raw = null; }
    return normalize(slotId, raw);
  }

  function save(slotId, pref, store) {
    const next = normalize(slotId, pref);
    next.enabled = !!(pref && pref.enabled);
    next.visible = !(pref && pref.visible === false);
    const s = storage(store);
    if (s) s.setItem(storageKey(slotId), JSON.stringify(next));
    return next;
  }

  function defaults(slotId) {
    return normalize(slotId, null);
  }

  function timeframeBand(tf) {
    const text = String(tf || '');
    if (/^\d+M$/.test(text)) return { key: 'months', value: parseInt(text, 10) };
    if (/^\d+W$/i.test(text)) return { key: 'weeks', value: parseInt(text, 10) };
    if (/^\d+D$/i.test(text)) return { key: 'days', value: parseInt(text, 10) };
    if (/^\d+h$/i.test(text)) return { key: 'hours', value: parseInt(text, 10) };
    if (/^\d+m$/.test(text)) return { key: 'minutes', value: parseInt(text, 10) };
    if (/^\d+s$/i.test(text)) return { key: 'seconds', value: parseInt(text, 10) };
    return null;
  }

  function visibleOnChart(pref, timeframe) {
    if (!pref || !pref.enabled || pref.visible === false) return false;
    const band = timeframeBand(timeframe);
    if (!band) return true;
    const row = pref.visibility && pref.visibility[band.key];
    if (!row || row.on === false) return false;
    return band.value >= row.min && band.value <= row.max;
  }

  const MoonPrefs = { storageKey, load, save, defaults, visibleOnChart, timeframeBand };
  global.MoonPrefs = MoonPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = MoonPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
