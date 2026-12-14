/**
 * Per-chart-slot Navigator preference (enabled + HH/LL presentation).
 * Distinct from dashboard_nav_settings_live_* calculation settings.
 * A missing key is first-run: enabled OFF, HH/LL None.
 * Legacy calc-store enabled/targetPrice is never treated as a user choice.
 */
(function (root) {
  'use strict';

  const PREF_PREFIX = 'dashboard_nav_slot_pref_v1_';
  const DEFAULT_KEY = 'dashboard_nav_default_v1';
  const HHLL_NONE = 'None';
  const HHLL_ONLY = 'Only';
  const HHLL_PREVIOUS = 'Previous';

  const SUPPORTED_TFS = [
    '1s', '5s', '10s', '15s', '30s', '45s',
    '1m', '3m', '5m', '15m', '30m',
    '1h', '2h', '4h', '6h', '8h', '12h',
    '1d',
  ];

  function normalizeTf(tf) {
    const s = String(tf || '').trim();
    if (s === '1M') return '1M';
    return s.toLowerCase();
  }

  function isNavigatorTfSupported(tf) {
    return SUPPORTED_TFS.indexOf(normalizeTf(tf)) >= 0;
  }

  function normalizeHhll(raw) {
    const v = String(raw || '').trim();
    if (v === HHLL_ONLY || v === 'Only HH/LL') return HHLL_ONLY;
    if (v === HHLL_PREVIOUS || v === 'HH/LL & previous H/L') return HHLL_PREVIOUS;
    return HHLL_NONE;
  }

  function defaultMarkerStyle(kind) {
    if (kind === 'hhll') return { visible: true, color: '#ffffff', size: 9 };
    if (kind === 'prevH' || kind === 'prevL') return { visible: true, color: '#ffffff', size: 2 };
    if (kind === 'wickBull') return { visible: true, color: '#085def', size: 3 };
    if (kind === 'wickBear' || kind === 'wickBreak') return { visible: true, color: '#ff5d00', size: 3 };
    if (kind === 'closeBreak') return { visible: false, color: '#22c1c3', size: 3 };
    if (kind === 'closeBreakLong') return { visible: false, color: '#22c1c3', size: 3 };
    if (kind === 'closeBreakShort') return { visible: false, color: '#a855f7', size: 3 };
    return { visible: true, color: '#ffffff', size: 3 };
  }

  function defaultMarkerStyles() {
    return {
      hhll: defaultMarkerStyle('hhll'),
      prevH: defaultMarkerStyle('prevH'),
      prevL: defaultMarkerStyle('prevL'),
      wickBull: defaultMarkerStyle('wickBull'),
      wickBear: defaultMarkerStyle('wickBear'),
      closeBreak: defaultMarkerStyle('closeBreak'),
      closeBreakLong: defaultMarkerStyle('closeBreakLong'),
      closeBreakShort: defaultMarkerStyle('closeBreakShort'),
    };
  }

  function normalizeMarkerStyle(raw, kind) {
    const d = defaultMarkerStyle(kind);
    if (!raw || typeof raw !== 'object') return d;
    const size = Number(raw.size);
    const hasVis = Object.prototype.hasOwnProperty.call(raw, 'visible');
    return {
      visible: hasVis ? raw.visible !== false : d.visible,
      color: typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : d.color,
      size: Number.isFinite(size) && size > 0 ? size : d.size,
    };
  }

  function normalizeMarkerStyles(raw) {
    const d = defaultMarkerStyles();
    if (!raw || typeof raw !== 'object') return d;
    const legacyWick = raw.wickBreak;
    return {
      hhll: normalizeMarkerStyle(raw.hhll, 'hhll'),
      prevH: normalizeMarkerStyle(raw.prevH, 'prevH'),
      prevL: normalizeMarkerStyle(raw.prevL, 'prevL'),
      wickBull: normalizeMarkerStyle(raw.wickBull || (legacyWick ? { visible: legacyWick.visible, size: legacyWick.size, color: '#085def' } : null), 'wickBull'),
      wickBear: normalizeMarkerStyle(raw.wickBear || legacyWick, 'wickBear'),
      closeBreak: normalizeMarkerStyle(raw.closeBreak, 'closeBreak'),
      closeBreakLong: normalizeMarkerStyle(raw.closeBreakLong || (raw.closeBreak ? { size: raw.closeBreak.size, color: '#22c1c3' } : null), 'closeBreakLong'),
      closeBreakShort: normalizeMarkerStyle(raw.closeBreakShort || (raw.closeBreak ? { size: raw.closeBreak.size, color: '#a855f7' } : null), 'closeBreakShort'),
    };
  }

  function defaultPref() {
    return {
      enabled: false,
      visible: true,
      hhll: HHLL_NONE,
      userSet: false,
      markerStyles: defaultMarkerStyles(),
    };
  }

  function prefKey(slotId) {
    const id = String(slotId || 'primary').trim() || 'primary';
    return PREF_PREFIX + id;
  }

  function storageOf(storage) {
    if (storage) return storage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function loadSlotPref(slotId, storage) {
    const store = storageOf(storage);
    if (!store || typeof store.getItem !== 'function') return defaultPref();
    let raw;
    try {
      raw = store.getItem(prefKey(slotId));
    } catch {
      return defaultPref();
    }
    if (!raw) return defaultPref();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1) return defaultPref();
      return {
        enabled: parsed.enabled === true,
        visible: parsed.visible !== false,
        hhll: normalizeHhll(parsed.hhll),
        userSet: true,
        markerStyles: normalizeMarkerStyles(parsed.markerStyles),
      };
    } catch {
      return defaultPref();
    }
  }

  function saveSlotPref(slotId, patch, storage) {
    const store = storageOf(storage);
    if (!store || typeof store.setItem !== 'function') return loadSlotPref(slotId, storage);
    const cur = loadSlotPref(slotId, store);
    const next = {
      enabled: patch && Object.prototype.hasOwnProperty.call(patch, 'enabled')
        ? !!patch.enabled
        : cur.enabled,
      visible: patch && Object.prototype.hasOwnProperty.call(patch, 'visible')
        ? !!patch.visible
        : (cur.visible !== false),
      hhll: patch && Object.prototype.hasOwnProperty.call(patch, 'hhll')
        ? normalizeHhll(patch.hhll)
        : cur.hhll,
      markerStyles: patch && patch.markerStyles
        ? normalizeMarkerStyles({ ...cur.markerStyles, ...patch.markerStyles })
        : cur.markerStyles || defaultMarkerStyles(),
    };
    store.setItem(prefKey(slotId), JSON.stringify({
      v: 1,
      enabled: next.enabled,
      visible: next.visible !== false,
      hhll: next.hhll,
      markerStyles: next.markerStyles,
    }));
    return { ...next, userSet: true };
  }

  function loadDefault(storage) {
    const store = storageOf(storage);
    if (!store || typeof store.getItem !== 'function') return null;
    let raw;
    try { raw = store.getItem(DEFAULT_KEY); } catch { return null; }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1) return null;
      return {
        enabled: parsed.enabled === true,
        visible: parsed.visible !== false,
        hhll: normalizeHhll(parsed.hhll),
        markerStyles: normalizeMarkerStyles(parsed.markerStyles),
        calc: parsed.calc && typeof parsed.calc === 'object' ? JSON.parse(JSON.stringify(parsed.calc)) : null,
      };
    } catch {
      return null;
    }
  }

  function saveDefault(pref, storage) {
    const store = storageOf(storage);
    const styles = normalizeMarkerStyles(pref && pref.markerStyles);
    const next = {
      v: 1,
      enabled: !!(pref && pref.enabled),
      visible: !(pref && pref.visible === false),
      hhll: normalizeHhll(pref && pref.hhll),
      markerStyles: styles,
      calc: pref && pref.calc && typeof pref.calc === 'object' ? JSON.parse(JSON.stringify(pref.calc)) : null,
    };
    if (store && typeof store.setItem === 'function') store.setItem(DEFAULT_KEY, JSON.stringify(next));
    return loadDefault(storage);
  }

  function slotKeyPresent(slotId, storage) {
    const store = storageOf(storage);
    if (!store || typeof store.getItem !== 'function') return false;
    try { return store.getItem(prefKey(slotId)) != null; } catch { return false; }
  }

  function ensureSlotFromDefault(slotId, storage) {
    if (slotKeyPresent(slotId, storage)) return loadSlotPref(slotId, storage);
    const saved = loadDefault(storage);
    if (!saved) return loadSlotPref(slotId, storage);
    return saveSlotPref(slotId, {
      enabled: false,
      visible: saved.visible,
      hhll: saved.hhll,
      markerStyles: saved.markerStyles,
    }, storage);
  }

  function isEnabled(slotId, storage) {
    return loadSlotPref(slotId, storage).enabled === true;
  }

  function isVisible(slotId, storage) {
    return loadSlotPref(slotId, storage).visible !== false;
  }

  function hhllMode(slotId, storage) {
    return loadSlotPref(slotId, storage).hhll;
  }

  function anyEnabled(slotIds, storage) {
    const ids = Array.isArray(slotIds) ? slotIds : [];
    return ids.some((id) => isEnabled(id, storage));
  }

  /**
   * Union of supported timeframes where at least one slot has saved ON.
   * Unsupported TFs never enter demand. Saved ON is preserved regardless.
   */
  function demandTimeframes(slots, storage) {
    const tfs = [];
    const seen = Object.create(null);
    (slots || []).forEach((slot) => {
      if (!slot) return;
      const pref = loadSlotPref(slot.id, storage);
      if (!pref.enabled) return;
      const tf = normalizeTf(slot.tf);
      if (!tf || !isNavigatorTfSupported(tf) || seen[tf]) return;
      seen[tf] = true;
      tfs.push(tf);
    });
    return tfs;
  }

  function markerKind(marker) {
    if (!marker) return '';
    const type = String(marker.type || '').trim();
    const text = String(marker.text || '').trim();
    if (type === 'HH' || text === 'HH') return 'HH';
    if (type === 'LL' || text === 'LL') return 'LL';
    if (type === 'Label' && (text === 'HH' || text === 'LL')) return text;
    if (type === 'PrevH' || text === 'PrevH' || text === 'H' && type === 'PrevH') return 'PrevH';
    if (type === 'PrevL' || text === 'PrevL') return 'PrevL';
    if (type === 'WickBreakBull' || type === 'WickBreakBear') return type;
    if (type === 'CloseBreakLong' || type === 'CloseBreakShort') return type;
    if (isPreviousHLMarker(marker)) return type === 'PrevL' ? 'PrevL' : 'PrevH';
    if (type === 'WickBreak') {
      const c = String(marker.color || '').toLowerCase();
      if (c === '#085def') return 'WickBreakBull';
      if (c === '#ff5d00') return 'WickBreakBear';
      return 'WickBreak';
    }
    return type;
  }

  function isPreviousHLMarker(marker) {
    const type = String(marker && marker.type || '').trim();
    const text = String(marker && marker.text || '').trim();
    const blob = type + '|' + text;
    if (/^(PrevH|PrevL|PH|PL|PreviousH|PreviousL)$/i.test(type)) return true;
    if (/^(PrevH|PrevL|PH|PL)$/i.test(text)) return true;
    if (/previous\s*[hl]/i.test(blob)) return true;
    return false;
  }

  function filterMarkersByHHLL(markers, mode) {
    const m = normalizeHhll(mode);
    if (m === HHLL_NONE) return [];
    const list = Array.isArray(markers) ? markers : [];
    if (m === HHLL_ONLY) {
      return list.filter((x) => {
        const k = markerKind(x);
        return k === 'HH' || k === 'LL';
      });
    }
    return list.filter((x) => {
      const k = markerKind(x);
      return k === 'HH' || k === 'LL' || k === 'PrevH' || k === 'PrevL' || k === 'Prev';
    });
  }

  function filterMarkersForDisplay(markers, pref) {
    const mode = normalizeHhll(pref && pref.hhll);
    const styles = normalizeMarkerStyles(pref && pref.markerStyles);
    const list = Array.isArray(markers) ? markers : [];
    return list.filter((x) => {
      const k = markerKind(x);
      if (k === 'HH' || k === 'LL') return mode !== HHLL_NONE && styles.hhll.visible !== false;
      if (k === 'PrevH') return mode === HHLL_PREVIOUS && styles.prevH.visible !== false;
      if (k === 'PrevL' || k === 'Prev') return mode === HHLL_PREVIOUS && styles.prevL.visible !== false;
      if (k === 'WickBreakBull') return styles.wickBull.visible !== false;
      if (k === 'WickBreakBear') return styles.wickBear.visible !== false;
      if (k === 'WickBreak') {
        const bull = String(x.color || '').toLowerCase() === '#085def';
        return (bull ? styles.wickBull : styles.wickBear).visible !== false;
      }
      if (k === 'CloseBreak' || k === 'CloseBreakLong' || k === 'CloseBreakShort') {
        return styles.closeBreak.visible === true;
      }
      return false;
    }).map((x) => {
      const k = markerKind(x);
      let st = styles.wickBear;
      if (k === 'HH' || k === 'LL') st = styles.hhll;
      else if (k === 'PrevH') st = styles.prevH;
      else if (k === 'PrevL' || k === 'Prev') st = styles.prevL;
      else if (k === 'WickBreakBull') st = styles.wickBull;
      else if (k === 'WickBreakBear') st = styles.wickBear;
      else if (k === 'WickBreak') {
        st = String(x.color || '').toLowerCase() === '#085def' ? styles.wickBull : styles.wickBear;
      }
      else if (k === 'CloseBreakLong') st = Object.assign({}, styles.closeBreak, { color: styles.closeBreakLong.color });
      else if (k === 'CloseBreakShort') st = Object.assign({}, styles.closeBreak, { color: styles.closeBreakShort.color });
      else if (k === 'CloseBreak') st = styles.closeBreak;
      return Object.assign({}, x, {
        color: st.color,
        size: st.size,
        kind: k,
      });
    });
  }

  const api = {
    PREF_PREFIX,
    DEFAULT_KEY,
    loadDefault,
    saveDefault,
    ensureSlotFromDefault,
    HHLL_NONE,
    HHLL_ONLY,
    HHLL_PREVIOUS,
    SUPPORTED_TFS,
    isNavigatorTfSupported,
    normalizeHhll,
    defaultPref,
    prefKey,
    loadSlotPref,
    saveSlotPref,
    isEnabled,
    isVisible,
    hhllMode,
    anyEnabled,
    demandTimeframes,
    markerKind,
    isPreviousHLMarker,
    filterMarkersByHHLL,
    filterMarkersForDisplay,
    defaultMarkerStyles,
    normalizeMarkerStyles,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NavigatorPrefs = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
