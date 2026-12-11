/**
 * Per-chart Moon Phases switch. Colors stay at the Pine defaults until the menu exists.
 */
(function (global) {
  'use strict';

  function storageKey(slotId) {
    return 'dashboard_moon_v1:' + (slotId || 'live');
  }

  function storage(store) {
    if (store) return store;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function load(slotId, store) {
    const base = { slotId: slotId || 'live', enabled: false, visible: true };
    const s = storage(store);
    if (!s) return base;
    let raw = null;
    try { raw = JSON.parse(s.getItem(storageKey(slotId)) || 'null'); } catch { raw = null; }
    if (!raw || typeof raw !== 'object') return base;
    return { slotId: base.slotId, enabled: !!raw.enabled, visible: raw.visible !== false };
  }

  function save(slotId, pref, store) {
    const next = load(slotId, { getItem: () => JSON.stringify(pref) });
    next.enabled = !!(pref && pref.enabled);
    next.visible = !(pref && pref.visible === false);
    const s = storage(store);
    if (s) s.setItem(storageKey(slotId), JSON.stringify(next));
    return next;
  }

  const MoonPrefs = { storageKey, load, save };
  global.MoonPrefs = MoonPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = MoonPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
