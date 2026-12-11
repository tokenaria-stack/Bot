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
    };
  }

  function save(slotId, pref, store) {
    const next = load(slotId, { getItem: () => JSON.stringify(pref) });
    next.enabled = !!(pref && pref.enabled);
    next.visible = !(pref && pref.visible === false);
    const s = storage(store);
    if (s) s.setItem(storageKey(slotId), JSON.stringify(next));
    return next;
  }

  const BBPrefs = { storageKey, defaults, load, save };
  global.BBPrefs = BBPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = BBPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
