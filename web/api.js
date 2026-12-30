/**
 * REST transport layer — fetch only, no Store/DOM/render.
 */
const API = {
  get LIVE_STATE_CANDLE_LIMIT() {
    return (typeof CONFIG !== 'undefined' && CONFIG.LIVE_STATE_CANDLE_LIMIT) || 3000;
  },
  get LIVE_POLL_CANDLE_LIMIT() {
    return (typeof CONFIG !== 'undefined' && CONFIG.LIVE_POLL_CANDLE_LIMIT) || 5;
  },
  LIVE_STATE_FETCH_TIMEOUT_MS: 10000,

  _liveStateAbort: null,
  _liveStateInflight: new Map(),

  // Универсальный конвертер PascalCase -> camelCase для ответов Go
  normalizeGoResponse(obj) {
    if (Array.isArray(obj)) {
      return obj.map(API.normalizeGoResponse);
    }
    if (obj !== null && typeof obj === 'object') {
      const normalized = {};
      for (const [key, value] of Object.entries(obj)) {
        let camelKey = key;
        const match = key.match(/^[A-Z]+/);
        if (match) {
          const prefix = match[0];
          if (prefix.length === key.length) {
            camelKey = key.toLowerCase();
          } else if (prefix.length > 1) {
            camelKey = prefix.slice(0, -1).toLowerCase() + key.slice(prefix.length - 1);
          } else {
            camelKey = key.charAt(0).toLowerCase() + key.slice(1);
          }
        }
        normalized[camelKey] = API.normalizeGoResponse(value);
      }
      return normalized;
    }
    return obj;
  },

  apiFetchUrl(path, params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value != null && value !== '') qs.set(key, String(value));
    });
    qs.set('_t', String(Date.now()));
    return `${path}?${qs.toString()}`;
  },

  /**
   * Build /api/state query params. Caller supplies tf, lookback, limit, optional anchor.
   */
  apiQueryParams(config = {}) {
    const {
      tf,
      rsxLookback,
      limit,
      extra = {},
    } = config;

    const params = {
      tf,
      rsxLookback,
      limit,
      ...extra,
    };

    return params;
  },

  abortLiveStateFetch() {
    if (API._liveStateAbort) {
      API._liveStateAbort.abort();
      API._liveStateAbort = null;
    }
    API._liveStateInflight.clear();
  },

  liveStateRequestKey(tf, options = {}) {
    if (options.navigatorsOnly) {
      const params = options.params || {};
      if (typeof navigatorPackRequestKey === 'function') {
        return navigatorPackRequestKey({
          symbol: options.symbol || params.symbol || '',
          tf,
          fromMs: params.fromMs,
          toMs: params.toMs,
          epoch: options.epoch,
        });
      }
      return `nav:${options.symbol || ''}:${tf}:${params.fromMs || ''}:${params.toMs || ''}:${options.epoch || ''}`;
    }
    return `tf:${tf}`;
  },

  async fetchState(options = {}) {
    const {
      params = {},
      navigatorsOnly = false,
      signal = null,
      timeoutMs = API.LIVE_STATE_FETCH_TIMEOUT_MS,
    } = options;

    const queryParams = { ...params };
    if (options.tf) queryParams.tf = options.tf;
    if (navigatorsOnly) {
      queryParams.navigators = '1';
      queryParams.limit = 0;
      const fromMs = Number(params.fromMs);
      const toMs = Number(params.toMs);
      if (Number.isFinite(fromMs) && fromMs > 0) queryParams.fromMs = String(Math.floor(fromMs));
      if (Number.isFinite(toMs) && toMs > 0) queryParams.toMs = String(Math.floor(toMs));
    }

    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => {
      timeoutController.abort(new DOMException('fetchState timeout', 'TimeoutError'));
    }, timeoutMs);

    let fetchSignal = signal;
    if (fetchSignal) {
      const combined = new AbortController();
      const abortCombined = () => combined.abort();
      fetchSignal.addEventListener('abort', abortCombined, { once: true });
      timeoutController.signal.addEventListener('abort', abortCombined, { once: true });
      fetchSignal = combined.signal;
    } else {
      fetchSignal = timeoutController.signal;
    }

    try {
      const resp = await fetch(API.apiFetchUrl('/api/state', queryParams), {
        cache: 'no-store',
        signal: fetchSignal,
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 400 && data.status === 'unavailable') {
        throw new Error(`Timeframe ${data.timeframe} not available`);
      }
      if (resp.status === 503 || data.status === 'warming_up') {
        return { warmingUp: true, data };
      }
      if (!resp.ok) throw new Error(`API error: ${resp.status}`);
      return { warmingUp: false, data };
    } finally {
      clearTimeout(timeoutId);
    }
  },

  fetchLiveState(options = {}) {
    const {
      tf,
      userTfChange = false,
      navigatorsOnly = false,
      signal = null,
      params = {},
      timeoutMs = API.LIVE_STATE_FETCH_TIMEOUT_MS,
    } = options;

    const key = API.liveStateRequestKey(tf, {
      navigatorsOnly,
      params,
      symbol: options.symbol,
      epoch: options.epoch,
    });

    if (userTfChange) {
      API.abortLiveStateFetch();
      API._liveStateAbort = new AbortController();
    } else if (API._liveStateInflight.has(key)) {
      return API._liveStateInflight.get(key);
    }

    const fetchSignal = userTfChange ? API._liveStateAbort.signal : signal;
    const promise = API.fetchState({
      params,
      tf,
      navigatorsOnly,
      signal: fetchSignal,
      timeoutMs,
    }).finally(() => {
      if (API._liveStateInflight.get(key) === promise) {
        API._liveStateInflight.delete(key);
      }
    });

    if (!userTfChange) {
      API._liveStateInflight.set(key, promise);
    }
    return promise;
  },

  async fetchPollState({ tf, limit, rsxLookback }) {
    const resp = await fetch(API.apiFetchUrl('/api/state', {
      tf,
      limit,
      poll: '1',
      rsxLookback,
    }), { cache: 'no-store' });
    const data = await resp.json().catch(() => ({}));
    if (resp.status === 400 && data.status === 'unavailable') {
      throw new Error(`Timeframe ${data.timeframe} not available`);
    }
    if (resp.status === 503 || data.status === 'warming_up') {
      return { warmingUp: true, data };
    }
    if (!resp.ok) throw new Error(`API error: ${resp.status}`);
    return { warmingUp: false, data };
  },

  _columnarMarketKey(symbol, tf) {
    return String(symbol || '') + '/' + String(tf || '');
  },

  _requireRsxSettings(rsxSettings, symbol, tf) {
    const key = API._columnarMarketKey(symbol, tf);
    if (!rsxSettings || typeof rsxSettings !== 'object') {
      throw new Error(`columnar history missing rsxSettings (MarketKey ${key}, timeframe ${tf || ''})`);
    }
    const need = [
      'length', 'signal_length', 'source', 'pivot_radius',
      'div_lookback', 'min_price_delta_ratio', 'min_osc_delta',
    ];
    for (let i = 0; i < need.length; i++) {
      const field = need[i];
      if (rsxSettings[field] == null) {
        throw new Error(`columnar history missing rsxSettings.${field} (MarketKey ${key}, timeframe ${tf || ''})`);
      }
    }
  },

  _requireColumnarPayload(data, symbol, tf) {
    const key = API._columnarMarketKey(symbol, tf);
    if (!data || typeof data !== 'object') {
      throw new Error(`columnar history missing payload (MarketKey ${key}, timeframe ${tf || ''})`);
    }
    if (!Object.prototype.hasOwnProperty.call(data, 'times')) {
      throw new Error(`columnar history missing field times (MarketKey ${key}, timeframe ${tf || ''})`);
    }
    if (!Array.isArray(data.times)) {
      throw new Error(`columnar history field times is not an array (MarketKey ${key}, timeframe ${tf || ''})`);
    }
    return data;
  },

  async fetchColumnarHistory({ tf, endTimeSec, startTimeSec, parentResumeAfterSec, includeForming, limit = 3000, slots, rsxSettings, symbol, signal }) {
    const hasEnd = Number.isFinite(Number(endTimeSec)) && Number(endTimeSec) > 0;
    const hasStart = Number.isFinite(Number(startTimeSec)) && Number(startTimeSec) > 0;
    if (hasEnd === hasStart) {
      throw new Error('columnar history requires exactly one of endTimeSec or startTimeSec');
    }
    API._requireRsxSettings(rsxSettings, symbol, tf);
    const params = new URLSearchParams({
      tf,
      limit: String(limit),
      format: 'columnar',
      rsx_length: String(rsxSettings.length),
      rsx_signal_length: String(rsxSettings.signal_length),
      rsx_source: rsxSettings.source,
      rsx_pivot_radius: String(rsxSettings.pivot_radius),
      rsx_div_lookback: String(rsxSettings.div_lookback),
      min_price_delta_ratio: String(rsxSettings.min_price_delta_ratio),
      min_osc_delta: String(rsxSettings.min_osc_delta),
      price_equal_tolerance: String(rsxSettings.price_equal_tolerance ?? 0.001),
      osc_equal_tolerance: String(rsxSettings.osc_equal_tolerance ?? 0.001),
    });
    if (hasStart) params.set('startTime', String(startTimeSec));
    else params.set('endTime', String(endTimeSec));
    const resume = Number(parentResumeAfterSec);
    if (hasStart && Number.isFinite(resume) && resume > 0) {
      params.set('parentResumeAfterSec', String(resume));
    }
    if (includeForming === false) {
      params.set('includeForming', 'false');
    }
    if (includeForming === true) {
      params.set('includeForming', 'true');
    }
    if (Array.isArray(slots) && slots.length > 0) {
      params.set('slots', slots.join(','));
    }
    if (symbol) params.set('symbol', symbol);
    const resp = await fetch(`/api/history?${params.toString()}`, {
      cache: 'no-store',
      signal,
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && (data.status === 'no_data' || data.code === 'NO_DATA')) {
      return { ...data, times: Array.isArray(data.times) ? data.times : [], noData: true };
    }
    if (!resp.ok) {
      const code = data.code || '';
      const err = new Error(`columnar history API: ${resp.status}${code ? ` ${code}` : ''}`);
      err.status = resp.status;
      err.code = code;
      throw err;
    }
    return API._requireColumnarPayload(data, symbol, tf);
  },

  async fetchLiveHistory({ tf, endTimeSec, limit, rsxSettings, slots, symbol }) {
    const columnar = await this.fetchColumnarHistory({
      tf,
      endTimeSec,
      limit: limit ?? 3000,
      slots,
      rsxSettings,
      symbol,
    });
    return {
      ...columnar,
      candles: typeof columnarToCandles === 'function' ? columnarToCandles(columnar) : [],
      oscillators: [],
      annotations: columnar.annotations || [],
      hasMore: columnar.hasMore,
      hasNewer: columnar.hasNewer,
      status: columnar.status || 'ready',
    };
  },

  async fetchRsxSettings() {
    const resp = await fetch('/api/settings/indicators');
    if (!resp.ok) {
      throw new Error(`RSX settings GET failed (${resp.status})`);
    }
    const data = await resp.json();
    // ADR-012: { settings, generation } — fall back to bare object for safety.
    return data?.settings && typeof data.settings === 'object' ? data : { settings: data, generation: 0 };
  },

  async pushRsxSettings(settings, signal) {
    const resp = await fetch('/api/settings/indicators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
      signal,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`RSX settings POST failed (${resp.status}): ${errText || 'no body'}`);
    }
    const data = await resp.json();
    if (data?.settings && typeof data.settings === 'object') return data;
    return { settings: data, generation: 0, changed: true };
  },

  async syncNavigatorDemand(tf, hold = true, coverage = null, navSettings = null) {
    const body = { tf, hold: hold !== false };
    const fromMs = coverage && Number(coverage.fromMs);
    const toMs = coverage && Number(coverage.toMs);
    if (Number.isFinite(fromMs) && fromMs > 0 && Number.isFinite(toMs) && toMs > 0) {
      body.coverageFromMs = Math.floor(fromMs);
      body.coverageToMs = Math.floor(toMs);
    }
    if (hold !== false && navSettings != null) {
      body.navSettings = navSettings;
    }
    const resp = await fetch('/api/navigator/demand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (resp.status === 409) {
      console.warn('[Navigator] demand admission rejected', tf);
      return { ok: false, admitted: false };
    }
    if (!resp.ok) {
      throw new Error(`navigator demand failed: ${resp.status}`);
    }
    return resp.json().catch(() => ({ ok: true }));
  },

  async postNavigatorSettings(navigators) {
    const resp = await fetch('/api/settings/navigators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ navigators }),
    });
    if (!resp.ok) {
      throw new Error(`navigator settings sync failed: ${resp.status}`);
    }
    return resp.json().catch(() => ({}));
  },

  async fetchStats(mode) {
    const resp = await fetch(`/api/stats?mode=${encodeURIComponent(mode)}`);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.json();
  },

  /**
   * Go-owned FRVP profile. Returns VAPResult camelCase JSON.
   * Browser must not rebin — consume as opaque geometry input.
   */
  async fetchVAP(params = {}) {
    const {
      tf,
      rangeStartMs,
      rangeEndMs,
      asOfMs,
      rows,
      binning,
      vaPercent,
    } = params;
    const resp = await fetch(API.apiFetchUrl('/api/vap', {
      tf,
      rangeStartMs,
      rangeEndMs,
      asOfMs,
      rows,
      binning,
      vaPercent,
    }), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`vap API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },

  /**
   * Go-owned Session Volume Profile occurrences for one custom window.
   * The browser paints the returned bins. It does not rebin.
   */
  async fetchSVP(params = {}) {
    const resp = await fetch(API.apiFetchUrl('/api/svp', params), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`svp API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },

  /**
   * Go-owned SMA/EMA lines for one chart. The browser plots the points.
   */
  async fetchMA(params = {}) {
    const resp = await fetch(API.apiFetchUrl('/api/ma', params), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`ma API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },

  /**
   * Go-owned Bollinger basis, upper, and lower for one chart window.
   */
  async fetchBB(params = {}) {
    const resp = await fetch(API.apiFetchUrl('/api/bb', params), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`bb API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },

  /** Go-owned moon phase tint and event circles for one chart window. */
  async fetchMoon(params = {}) {
    const resp = await fetch(API.apiFetchUrl('/api/moon', params), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`moon API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },

  /** Go-owned weekend high/low rectangles for one chart window. Oldest-first. */
  async fetchWeekend(params = {}) {
    const resp = await fetch(API.apiFetchUrl('/api/weekend', params), { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const err = new Error(`weekend API: ${resp.status}${text ? ` ${text}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const raw = await resp.json();
    return API.normalizeGoResponse(raw);
  },
};

if (typeof window !== 'undefined') {
  window.API = API;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = API;
}
