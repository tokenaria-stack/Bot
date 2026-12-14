/**
 * Session Volume Profile settings. Three named sessions, localStorage only.
 */
(function (global) {
  'use strict';

  const LS_KEY = 'dashboard_svp_v1';
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const TF_GROUPS = {
    '1s': 'SECONDS', '5s': 'SECONDS', '10s': 'SECONDS', '15s': 'SECONDS', '30s': 'SECONDS', '45s': 'SECONDS',
    '1m': 'MINUTES', '2m': 'MINUTES', '3m': 'MINUTES', '5m': 'MINUTES', '10m': 'MINUTES', '15m': 'MINUTES', '30m': 'MINUTES', '45m': 'MINUTES',
    '1h': 'HOURS', '2h': 'HOURS', '3h': 'HOURS', '4h': 'HOURS', '6h': 'HOURS', '8h': 'HOURS', '12h': 'HOURS',
    '1d': 'DAYS', '1w': 'DAYS', '1M': 'DAYS',
  };

  function session(id, name, start, end, timezone, color) {
    return {
      id, name, start, end, timezone, color,
      enabled: true,
      weekdays: ALL_DAYS.slice(),
      transparency: 85,
      histogramColor: color,
      histogramTransparency: 45,
      labelColor: color,
      lineColor: color,
      lineWidth: 1,
      lineStyle: 'dashed',
      averageColor: color,
      averageWidth: 1,
      averageStyle: 'dotted',
      pocColor: color,
      pocWidth: 1,
      pocStyle: 'solid',
      vahColor: color,
      vahWidth: 1,
      vaStyle: 'va-dashed',
    };
  }

  function defaultSessions() {
    return [
      session('tokyo', 'Tokyo', '09:00', '15:00', 'Asia/Tokyo', '#2962FF'),
      session('london', 'London', '08:30', '16:30', 'Europe/London', '#FF9800'),
      session('newyork', 'New York', '09:30', '16:00', 'America/New_York', '#089981'),
    ];
  }

  function defaults() {
    return {
      enabled: false,
      visible: true,
      vaPercent: 70,
      rows: 24,
      showName: true,
      showOpenClose: true,
      showTickRange: false,
      showAverage: true,
      showBoxes: true,
      border: false,
      showLineFill: true,
      fillOpacity: 0.15,
      showHistogram: true,
      showPOC: true,
      showVAH: true,
      showVAL: true,
      lineFillTransparency: 88,
      histogramWidth: 0.38,
      histogramSide: 'right',
      visibility: defaultVisibility(),
      sessions: defaultSessions(),
    };
  }

  function storage(explicit) {
    if (explicit) return explicit;
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch { /* */ }
    return null;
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

  const TF_MEASURE = {
    '1s': ['seconds', 1], '5s': ['seconds', 5], '10s': ['seconds', 10], '15s': ['seconds', 15], '30s': ['seconds', 30], '45s': ['seconds', 45],
    '1m': ['minutes', 1], '2m': ['minutes', 2], '3m': ['minutes', 3], '5m': ['minutes', 5], '10m': ['minutes', 10], '15m': ['minutes', 15], '30m': ['minutes', 30], '45m': ['minutes', 45],
    '1h': ['hours', 1], '2h': ['hours', 2], '3h': ['hours', 3], '4h': ['hours', 4], '6h': ['hours', 6], '8h': ['hours', 8], '12h': ['hours', 12],
    '1d': ['days', 1], '1w': ['weeks', 1], '1M': ['months', 1],
  };

  function normalizeVisibility(raw) {
    const base = defaultVisibility();
    const limits = { seconds: 59, minutes: 59, hours: 24, days: 366, weeks: 52, months: 12 };
    const oldKey = { SECONDS: 'seconds', MINUTES: 'minutes', HOURS: 'hours', DAYS: 'days' };
    if (raw && typeof raw === 'object') {
      Object.keys(oldKey).forEach((key) => {
        if (raw[key] === false) base[oldKey[key]].on = false;
      });
      Object.keys(base).forEach((key) => {
        const row = raw[key];
        if (!row || typeof row !== 'object') return;
        if (row.on === false) base[key].on = false;
        const cap = limits[key];
        base[key].min = clamp(row.min, 1, cap, 1);
        base[key].max = clamp(row.max, base[key].min, cap, cap);
      });
    }
    return base;
  }

  function clamp(n, lo, hi, fallback) {
    const v = Number(n);
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  }

  function normalizeSession(row, fallback) {
    const base = fallback || session('custom', 'Session', '09:30', '16:00', 'UTC', '#2962FF');
    const next = Object.assign({}, base, row || {});
    next.weekdays = Array.isArray(next.weekdays) && next.weekdays.length ? next.weekdays.slice() : ALL_DAYS.slice();
    next.enabled = next.enabled !== false;
    if (!next.id) next.id = base.id;
    if (!next.color) next.color = base.color;
    next.transparency = clamp(next.transparency, 0, 100, base.transparency);
    next.histogramTransparency = clamp(next.histogramTransparency, 0, 100, base.histogramTransparency);
    ['histogramColor', 'lineColor', 'averageColor', 'pocColor', 'vahColor'].forEach((key) => {
      if (!next[key]) next[key] = base[key] || next.color;
    });
    if (row && row.valColor && row.vahColor && String(row.valColor).toLowerCase() !== String(row.vahColor).toLowerCase()) {
      next.vahColor = row.vahColor;
    } else if (row && row.valColor && !row.vahColor) {
      next.vahColor = row.valColor;
    }
    next.valColor = next.vahColor;
    const vahW = Number(row && row.vahWidth);
    const valW = Number(row && row.valWidth);
    if (Number.isFinite(vahW) && Number.isFinite(valW) && vahW !== valW) next.vahWidth = vahW;
    next.valWidth = next.vahWidth || 1;
    next.lineStyle = next.lineStyle || 'dashed';
    next.averageStyle = next.averageStyle || 'dotted';
    next.pocStyle = next.pocStyle || 'solid';
    next.vaStyle = next.vaStyle || 'va-dashed';
    delete next.labelColor;
    delete next.borderColor;
    return next;
  }

  function normalize(parsed) {
    const base = defaults();
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sessions)) {
      const migrated = defaults();
      if (parsed && typeof parsed === 'object') {
        migrated.enabled = !!parsed.enabled;
        if (typeof parsed.visible === 'boolean') migrated.visible = parsed.visible;
        migrated.vaPercent = clamp(parsed.vaPercent, 1, 100, 70);
        migrated.rows = Math.round(clamp(parsed.rows, 1, 200, 24));
      }
      return migrated;
    }
    const next = Object.assign(base, parsed);
    const byId = new Map(defaultSessions().map((s) => [s.id, s]));
    if (parsed.lineFillTransparency == null) {
      const fromSession = parsed.sessions.map((row) => Number(row && row.lineFillTransparency)).find((n) => Number.isFinite(n));
      next.lineFillTransparency = Number.isFinite(fromSession) ? fromSession : 88;
    }
    next.lineFillTransparency = clamp(next.lineFillTransparency, 0, 100, 88);
    next.sessions = parsed.sessions.map((row) => normalizeSession(row, byId.get(row && row.id) || null));
    next.showTickRange = false;
    next.histogramSide = next.histogramSide === 'left' ? 'left' : 'right';
    next.histogramWidth = clamp(next.histogramWidth, 0.1, 0.8, 0.38);
    next.rows = Math.round(clamp(next.rows, 1, 200, 24));
    next.vaPercent = clamp(next.vaPercent, 1, 100, 70);
    next.fillOpacity = clamp(next.fillOpacity, 0.02, 0.6, 0.15);
    next.visibility = normalizeVisibility(parsed.visibility);
    return next;
  }

  function slotKey(slotId) {
    const id = slotId == null || slotId === '' || slotId === 'live' || slotId === 'primary'
      ? 'primary'
      : String(slotId);
    return id === 'primary' ? LS_KEY : (LS_KEY + ':' + id);
  }

  function isStore(value) {
    return !!(value && typeof value.getItem === 'function');
  }

  function readKey(key, store) {
    const s = storage(store);
    if (!s) return defaults();
    try {
      const raw = s.getItem(key);
      if (!raw) return defaults();
      return normalize(JSON.parse(raw));
    } catch {
      return defaults();
    }
  }

  function writeKey(key, pref, store) {
    const next = normalize(Object.assign(defaults(), pref || {}, {
      sessions: (pref && pref.sessions) || defaultSessions(),
    }));
    next.showTickRange = false;
    const s = storage(store);
    if (s) s.setItem(key, JSON.stringify(next));
    return next;
  }

  // load(store) stays the primary key. load(slotId, store) is that chart.
  function load(slotOrStore, maybeStore) {
    if (isStore(slotOrStore) || slotOrStore == null) return readKey(LS_KEY, slotOrStore);
    return readKey(slotKey(slotOrStore), maybeStore);
  }

  // save(pref, store) stays primary. save(slotId, pref, store) is that chart.
  function save(slotOrPref, prefOrStore, maybeStore) {
    if (typeof slotOrPref === 'string') {
      return writeKey(slotKey(slotOrPref), prefOrStore, maybeStore);
    }
    return writeKey(LS_KEY, slotOrPref, prefOrStore);
  }

  function createDebounce(wait, schedule, cancelFn) {
    let timer = 0;
    return {
      push(run) {
        if (timer) cancelFn(timer);
        timer = schedule(run, wait);
        return timer;
      },
      flush(run) {
        if (timer) cancelFn(timer);
        timer = 0;
        run();
      },
      drop() {
        if (timer) cancelFn(timer);
        timer = 0;
      },
    };
  }

  function visibleOnTimeframe(pref, tf) {
    if (!pref || !pref.enabled || pref.visible === false) return false;
    const hit = TF_MEASURE[tf];
    if (!hit) return true;
    const band = pref.visibility && pref.visibility[hit[0]];
    if (!band || band.on === false) return false;
    return hit[1] >= Number(band.min) && hit[1] <= Number(band.max);
  }

  const SvpPrefs = { LS_KEY, slotKey, defaults, load, save, TF_GROUPS, visibleOnTimeframe, createDebounce, LABEL_GAP_PX: 4 };
  global.SvpPrefs = SvpPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = SvpPrefs;
})(typeof window !== 'undefined' ? window : globalThis);
