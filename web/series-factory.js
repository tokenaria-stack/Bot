/**
 * DDRFactory — Data-Driven Rendering (DDR) module (Phase 6 cutover).
 * Manifest-driven series mount + columnar history hydration + live tick updates.
 */
const ScaleContributionApi = (typeof ScaleContribution !== 'undefined')
  ? ScaleContribution
  : (typeof require === 'function'
    ? (() => { try { return require('./ui/scale-contribution.js'); } catch { return null; } })()
    : null);
const RsxStrokeColorApi = (typeof RsxStrokeColor !== 'undefined')
  ? RsxStrokeColor
  : (typeof require === 'function'
    ? (() => { try { return require('./rsx-stroke-color.js'); } catch { return null; } })()
    : null);
const WozduhColorPrefsApi = (typeof WozduhColorPrefs !== 'undefined')
  ? WozduhColorPrefs
  : (typeof require === 'function'
    ? (() => { try { return require('./wozduh-color-prefs.js'); } catch { return null; } })()
    : null);
const WozduhCrossoverPrefsApi = (typeof WozduhCrossoverPrefs !== 'undefined')
  ? WozduhCrossoverPrefs
  : (typeof require === 'function'
    ? (() => { try { return require('./wozduh-crossover-prefs.js'); } catch { return null; } })()
    : null);
const ColumnarStoreApi = (typeof ColumnarStore !== 'undefined')
  ? ColumnarStore
  : (typeof require === 'function'
    ? (() => { try { return require('./columnar-store.js').ColumnarStore; } catch { return null; } })()
    : null);

const LINE_RSX_ID = 'line_rsx';

class DDRFactory {
  /** @type {number} Server-side sentinel (wire.HistoryAbsent / math.MaxFloat64). */
  static get HISTORY_ABSENT() {
    return 1.7976931348623157e+308;
  }

  constructor(options = {}) {
    /** @type {Map<string, { chart: import('lightweight-charts').IChartApi, series: import('lightweight-charts').ISeriesApi }>} */
    this.seriesMap = new Map();
    /** @type {{ panes?: Record<string, object[]> } | null} */
    this.manifest = null;
    /** @type {Map<string, Array<{time: number, value: number}>>} */
    this.hydratedData = new Map();
    /** Last boolean written by setSeriesVisible / mount defaultVisible. */
    this._feedVisible = new Map();
    /** Hidden native-pane plot demand. Pane hide must not drop RAM columns. */
    this._parkedHostDemand = new Map();
    this.cutoverActive = false;
    this.normalizeTime = typeof options.normalizeTime === 'function'
      ? options.normalizeTime
      : DDRFactory.defaultNormalizeTime;
    this.getColumnarSnapshot = typeof options.getColumnarSnapshot === 'function'
      ? options.getColumnarSnapshot
      : DDRFactory.defaultColumnarSnapshot;
    this._enableGen = new Map();
    this.fetchPlotColumns = typeof options.fetchPlotColumns === 'function'
      ? options.fetchPlotColumns
      : null;
    this.onSubscriptionChange = typeof options.onSubscriptionChange === 'function'
      ? options.onSubscriptionChange
      : null;
    this.onMergeWozduhCrossovers = typeof options.onMergeWozduhCrossovers === 'function'
      ? options.onMergeWozduhCrossovers
      : null;
    this.onMergePlots = typeof options.onMergePlots === 'function'
      ? options.onMergePlots
      : null;
    this.onMergeWozduhCrossovers = typeof options.onMergeWozduhCrossovers === 'function'
      ? options.onMergeWozduhCrossovers
      : null;
    this._visibilityBatch = false;
  }

  static defaultNormalizeTime(raw) {
    if (typeof chartTime === 'function') {
      return chartTime(raw);
    }
    const t = Number(raw);
    if (!Number.isFinite(t)) return null;
    return Math.floor(t);
  }

  static defaultColumnarSnapshot() {
    try {
      const store = (typeof window !== 'undefined') ? window.liveColumnarStore : null;
      if (!store || typeof store.snapshot !== 'function') return null;
      const snap = store.snapshot();
      if (!snap) return null;
      return {
        times: snap.times,
        plots: snap.plots,
        sentinel: DDRFactory.HISTORY_ABSENT,
      };
    } catch {
      return null;
    }
  }

  needsLwcData(id) {
    if (!id) return false;
    return this._feedVisible.get(id) !== false;
  }

  async fetchManifest(url = '/api/ui/manifest') {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`DDRFactory: manifest fetch failed (${res.status})`);
    }
    this.manifest = await res.json();
    return this.manifest;
  }

  /**
   * Mounts manifest components onto charts via hostId routing from the backend manifest.
   *
   * @param {Record<string, { chart?: object, pane?: object, defaultPriceScaleId?: string }>} hostMap
   * @param {Record<string, object[]>} [panesData]
   */
  buildPanes(hostMap, panesData) {
    const panes = panesData || this.manifest?.panes;
    if (!hostMap || !panes || typeof panes !== 'object') {
      return;
    }
    for (const components of Object.values(panes)) {
      if (!Array.isArray(components)) continue;
      for (const component of components) {
        const hostId = component.hostId || component.hostID;
        if (!hostId) continue;
        const entry = hostMap[hostId];
        if (!entry || (!entry.chart && !entry.pane)) continue;
        this._mountComponent(entry, component);
      }
    }
    this.cutoverActive = this.seriesMap.size > 0;
    if (hostMap && typeof hostMap === 'object') {
      for (const hostId of Object.keys(hostMap)) {
        this._parkedHostDemand.delete(hostId);
      }
    }
  }

  async fetchAndHydrateHistory(symbol, tf, options = {}) {
    const endTimeSec = options.endTimeSec;
    if (!Number.isFinite(endTimeSec) || endTimeSec <= 0) {
      return null;
    }
    const params = new URLSearchParams({
      tf: tf || '1m',
      endTime: String(endTimeSec),
      limit: String(options.limit ?? (typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000)),
      format: 'columnar',
    });
    const slotKeys = options.slots ?? this.requestedPlotIds();
    if (slotKeys.length > 0) {
      params.set('slots', slotKeys.join(','));
    }
    if (symbol) params.set('symbol', symbol);

    const rsx = options.rsxSettings;
    if (rsx) {
      params.set('rsx_length', String(rsx.length ?? 14));
      params.set('rsx_signal_length', String(rsx.signal_length ?? 9));
      params.set('rsx_source', rsx.source ?? 'hlc3');
      params.set('rsx_pivot_radius', String(rsx.pivot_radius ?? 2));
      params.set('rsx_div_lookback', String(rsx.div_lookback ?? 90));
      params.set('min_price_delta_ratio', String(rsx.min_price_delta_ratio ?? 0));
      params.set('min_osc_delta', String(rsx.min_osc_delta ?? 0));
      if (rsx.price_equal_tolerance != null) {
        params.set('price_equal_tolerance', String(rsx.price_equal_tolerance));
      }
      if (rsx.osc_equal_tolerance != null) {
        params.set('osc_equal_tolerance', String(rsx.osc_equal_tolerance));
      }
    }

    const res = await fetch(`/api/history?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`DDRFactory: columnar history failed (${res.status})`);
    }
    const data = await res.json();
    return this.hydrateFromColumnar(data);
  }

  /** Populate hydratedData from an in-memory columnar monolith (boot / TF switch). */
  hydrateFromColumnar(data, options = {}) {
    if (!data) return null;
    const sentinel = Number(data.sentinel ?? DDRFactory.HISTORY_ABSENT);
    const times = Array.isArray(data.times) ? data.times : [];
    const plots = data.plots && typeof data.plots === 'object' ? data.plots : {};

    this.hydratedData.clear();
    const needed = options.attachedSeries ? this._attachedPlotIds() : this._neededPlotIds();
    const restrict = this.seriesMap.size > 0;
    for (const [plotId, values] of Object.entries(plots)) {
      if (!Array.isArray(values)) continue;
      if (restrict && !needed.has(plotId)) continue;
      this.hydratedData.set(
        plotId,
        DDRFactory.columnToLWC(times, values, sentinel, this.normalizeTime),
      );
    }
    return data;
  }

  applyHydratedData(plotsOverride) {
    const source = plotsOverride && typeof plotsOverride === 'object'
      ? plotsOverride
      : this.hydratedData;
    if (plotsOverride && typeof plotsOverride === 'object') {
      for (const [id, points] of Object.entries(plotsOverride)) {
        if (Array.isArray(points)) this.hydratedData.set(id, points);
      }
    }
    for (const [id, entry] of this.seriesMap) {
      if (!this.needsLwcData(id)) continue;
      const series = DDRFactory._seriesFromEntry(entry);
      if (!series) continue;
      const points = entry.kind === 'channel'
        ? DDRFactory.zipChannelFromHydrated(this.hydratedData, entry.plots)
        : (source instanceof Map ? source.get(id) : this.hydratedData.get(id));
      const payload = (points && points.length)
        ? DDRFactory.withRsxStrokeColors(id, points)
        : [];
      try {
        series.setData(payload);
      } catch {
        /* skip invalid setData during cutover */
      }
    }
  }

  /**
   * Authoritative TF replace: every attached LWC series takes the new columns
   * (or []). Hidden skip does not apply — leftover previous-TF times share the
   * primary IChartApi scale.
   */
  applyTimeframeReplace() {
    for (const [id, entry] of this.seriesMap) {
      const series = DDRFactory._seriesFromEntry(entry);
      if (!series) continue;
      const points = entry.kind === 'channel'
        ? DDRFactory.zipChannelFromHydrated(this.hydratedData, entry.plots)
        : this.hydratedData.get(id);
      const payload = (points && points.length)
        ? DDRFactory.withRsxStrokeColors(id, points)
        : [];
      try {
        series.setData(payload);
      } catch {
        /* skip invalid setData during cutover */
      }
    }
  }

  /** @param {{ chart?: object, series?: object }|object|null} entry */
  static _seriesFromEntry(entry) {
    if (!entry) return null;
    if (entry.series && typeof entry.series.setData === 'function') return entry.series;
    if (typeof entry.setData === 'function') return entry;
    return null;
  }

  /**
   * LWC 5 IPaneApi.addCustomSeries(ctor, opts) defaults pane index to 0 (Price).
   * Always pass pane.paneIndex() on IChartApi.addCustomSeries.
   */
  static _addCustomSeries(chart, pane, impl, opts) {
    if (!chart || typeof chart.addCustomSeries !== 'function') return null;
    let idx;
    if (pane && typeof pane.paneIndex === 'function') {
      idx = pane.paneIndex();
    }
    if (Number.isFinite(idx)) return chart.addCustomSeries(impl, opts || {}, idx);
    return chart.addCustomSeries(impl, opts || {});
  }

  /**
   * Pine OB/OS color on line_rsx points only. Whitespace unchanged.
   * Does not mutate the source array / hydratedData.
   */
  static withRsxStrokeColors(id, points) {
    if (id !== LINE_RSX_ID || !Array.isArray(points)) return points;
    const colorOf = RsxStrokeColorApi && typeof RsxStrokeColorApi.rsxStrokeColor === 'function'
      ? RsxStrokeColorApi.rsxStrokeColor
      : null;
    if (!colorOf) return points;
    const out = new Array(points.length);
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (!pt || !Number.isFinite(pt.value)) {
        out[i] = pt;
        continue;
      }
      const color = colorOf(pt.value);
      if (!color) {
        out[i] = pt;
        continue;
      }
      out[i] = { time: pt.time, value: pt.value, color };
    }
    return out;
  }

  static columnToLWC(times, values, sentinel, normalizeTime) {
    const n = Math.min(times.length, values.length);
    if (n === 0) return [];
    const norm = typeof normalizeTime === 'function' ? normalizeTime : DDRFactory.defaultNormalizeTime;
    const isAbsent = (v) => !Number.isFinite(v) || v >= sentinel;

    const out = [];
    for (let i = 0; i < n; i++) {
      const t = norm(times[i]);
      if (t == null) continue;
      if (isAbsent(values[i])) {
        out.push({ time: t }); // Whitespace point
      } else {
        out.push({ time: t, value: values[i] });
      }
    }
    return out;
  }

  getHydratedSeries(id) {
    return this.hydratedData.get(id);
  }

  /** Plot column ids to request from /api/history (channel sources, not render ids). */
  requestedPlotIds() {
    return [...this._neededPlotIds()];
  }

  _scalarIdsForRender(id) {
    const entry = this.seriesMap.get(id);
    if (!entry) return [];
    if (entry.kind === 'channel' && entry.plots) {
      return [entry.plots.upper, entry.plots.mid, entry.plots.lower].filter(Boolean);
    }
    return id ? [id] : [];
  }

  _notifySubscription() {
    if (this._visibilityBatch) return;
    if (typeof this.onSubscriptionChange !== 'function') return;
    try {
      this.onSubscriptionChange(this.requestedPlotIds());
    } catch {
      /* boot/tests */
    }
  }

  beginVisibilityBatch() {
    this._visibilityBatch = true;
  }

  endVisibilityBatch() {
    this._visibilityBatch = false;
    this._notifySubscription();
  }

  /**
   * Zip three already-hydrated LWC line columns into ChannelSeries points.
   * Any missing value at an index → whitespace { time } (breaks fill).
   */
  static zipChannelFromHydrated(hydrated, plots) {
    if (!hydrated || !plots) return [];
    const up = hydrated.get(plots.upper) || [];
    const mid = hydrated.get(plots.mid) || [];
    const dn = hydrated.get(plots.lower) || [];
    const n = Math.min(up.length, mid.length, dn.length);
    const out = [];
    for (let i = 0; i < n; i++) {
      const tu = up[i]?.time;
      const tm = mid[i]?.time;
      const td = dn[i]?.time;
      const time = tu ?? tm ?? td;
      if (time == null) continue;
      const uv = up[i]?.value;
      const mv = mid[i]?.value;
      const lv = dn[i]?.value;
      if (!Number.isFinite(uv) || !Number.isFinite(mv) || !Number.isFinite(lv)) {
        out.push({ time });
        continue;
      }
      out.push({ time, upper: uv, mid: mv, lower: lv });
    }
    return out;
  }

  static channelPointFromPlots(plots, binding, absent) {
    if (!plots || !binding) return null;
    const upper = Number(plots[binding.upper]);
    const mid = Number(plots[binding.mid]);
    const lower = Number(plots[binding.lower]);
    const bad = (v) => !Number.isFinite(v) || v >= absent;
    if (bad(upper) || bad(mid) || bad(lower)) return { whitespace: true };
    return { upper, mid, lower };
  }

  updateTick(time, plots) {
    const chartTime = this.normalizeTime(time);
    if (chartTime == null || !plots || typeof plots !== 'object') {
      return;
    }
    const absent = DDRFactory.HISTORY_ABSENT;
    for (const [id, entry] of this.seriesMap) {
      if (!this.needsLwcData(id)) continue;
      const series = DDRFactory._seriesFromEntry(entry);
      if (!series) continue;
      if (entry.kind === 'channel') {
        const composed = DDRFactory.channelPointFromPlots(plots, entry.plots, absent);
        if (!composed) continue;
        try {
          if (composed.whitespace) series.update({ time: chartTime });
          else series.update({ time: chartTime, upper: composed.upper, mid: composed.mid, lower: composed.lower });
        } catch {
          /* skip invalid LWC updates */
        }
        continue;
      }
      const rawValue = plots[id];
      if (rawValue == null) continue;
      const value = Number(rawValue);
      if (!Number.isFinite(value) || value >= absent) continue;
      try {
        if (id === LINE_RSX_ID && RsxStrokeColorApi && typeof RsxStrokeColorApi.rsxStrokeColor === 'function') {
          const color = RsxStrokeColorApi.rsxStrokeColor(value);
          if (color) series.update({ time: chartTime, value, color });
          else series.update({ time: chartTime, value });
        } else {
          series.update({ time: chartTime, value });
        }
      } catch {
        /* skip invalid LWC updates */
      }
    }
  }

  getSeries(id) {
    return DDRFactory._seriesFromEntry(this.seriesMap.get(id));
  }

  setSeriesVisible(id, visible) {
    const series = DDRFactory._seriesFromEntry(this.seriesMap.get(id));
    if (!series) return false;
    const want = visible !== false;
    this._feedVisible.set(id, want);
    if (want) {
      const gen = (this._enableGen.get(id) || 0) + 1;
      this._enableGen.set(id, gen);
      const ids = this._scalarIdsForRender(id);
      if (this._plotsReadyForRender(ids)) {
        this._hydrateRenderComponent(id);
        series.applyOptions({ visible: true });
        this._notifySubscription();
        return true;
      }
      if (this._storeHasBars()) {
        series.applyOptions({ visible: false });
        return this._enableRenderComponent(id, gen);
      }
      series.applyOptions({ visible: true });
      this._notifySubscription();
    } else {
      series.applyOptions({ visible: false });
      this._notifySubscription();
    }
    return true;
  }

  async _enableRenderComponent(id, gen) {
    const ids = this._scalarIdsForRender(id);
    if (typeof this.fetchPlotColumns === 'function') {
      try {
        const fetched = await this.fetchPlotColumns(ids);
        if (gen !== this._enableGen.get(id) || this._feedVisible.get(id) === false) return;
        if (!fetched?.plots) return;
        if (typeof this.onMergePlots === 'function') {
          this.onMergePlots(fetched.plots, fetched.times);
        }
      } catch {
        return;
      }
    }
    if (gen !== this._enableGen.get(id) || this._feedVisible.get(id) === false) return;
    this._hydrateRenderComponent(id);
    const series = DDRFactory._seriesFromEntry(this.seriesMap.get(id));
    if (series) {
      try {
        series.applyOptions({ visible: true });
      } catch {
        /* detached */
      }
    }
    this._notifySubscription();
  }

  _storeHasBars() {
    const snap = this._readAuthoritativeColumnar();
    return Array.isArray(snap?.times) && snap.times.length > 0;
  }

  _plotsReadyForRender(ids) {
    if (!Array.isArray(ids) || !ids.length) return false;
    const snap = this._readAuthoritativeColumnar();
    if (!snap || !Array.isArray(snap.times) || !snap.times.length || !snap.plots) return false;
    const n = snap.times.length;
    const covers = ColumnarStoreApi && typeof ColumnarStoreApi.plotColumnCoversHistory === 'function'
      ? (col) => ColumnarStoreApi.plotColumnCoversHistory(col, n)
      : (col) => Array.isArray(col) && col.length === n;
    for (let i = 0; i < ids.length; i++) {
      if (!covers(snap.plots[ids[i]])) return false;
    }
    return true;
  }

  /** Plot ids for every mounted series, including hidden. */
  _attachedPlotIds() {
    const ids = new Set();
    for (const [id, entry] of this.seriesMap) {
      if (entry?.kind === 'channel' && entry.plots) {
        if (entry.plots.upper) ids.add(entry.plots.upper);
        if (entry.plots.mid) ids.add(entry.plots.mid);
        if (entry.plots.lower) ids.add(entry.plots.lower);
        continue;
      }
      if (id) ids.add(id);
    }
    return ids;
  }

  _neededPlotIds() {
    const ids = new Set();
    for (const [id, entry] of this.seriesMap) {
      if (!this.needsLwcData(id)) continue;
      if (entry?.kind === 'channel' && entry.plots) {
        if (entry.plots.upper) ids.add(entry.plots.upper);
        if (entry.plots.mid) ids.add(entry.plots.mid);
        if (entry.plots.lower) ids.add(entry.plots.lower);
        continue;
      }
      ids.add(id);
    }
    if (WozduhCrossoverPrefsApi && typeof WozduhCrossoverPrefsApi.demandPlotIds === 'function') {
      const extra = WozduhCrossoverPrefsApi.demandPlotIds();
      for (let i = 0; i < extra.length; i++) {
        if (extra[i]) ids.add(extra[i]);
      }
    }
    for (const parked of this._parkedHostDemand.values()) {
      if (!Array.isArray(parked)) continue;
      for (let i = 0; i < parked.length; i++) {
        if (parked[i]) ids.add(parked[i]);
      }
    }
    return ids;
  }

  noteCrossoverDemand() {
    this._notifySubscription();
    const ids = this.requestedPlotIds();
    if (!ids.length || typeof this.fetchPlotColumns !== 'function') return;
    Promise.resolve(this.fetchPlotColumns(ids)).then((fetched) => {
      if (!fetched) return;
      if (fetched.plots && typeof this.onMergePlots === 'function') {
        this.onMergePlots(fetched.plots, fetched.times);
      }
      if (Array.isArray(fetched.wozduhCrossovers) && typeof this.onMergeWozduhCrossovers === 'function') {
        this.onMergeWozduhCrossovers(fetched.wozduhCrossovers);
      }
    }).catch(() => {});
  }

  _readAuthoritativeColumnar() {
    const fn = this.getColumnarSnapshot;
    if (typeof fn !== 'function') return null;
    try {
      const snap = fn();
      if (!snap || !Array.isArray(snap.times) || !snap.plots || typeof snap.plots !== 'object') {
        return null;
      }
      return snap;
    } catch {
      return null;
    }
  }

  _hydrateRenderComponent(id) {
    const entry = this.seriesMap.get(id);
    const series = DDRFactory._seriesFromEntry(entry);
    if (!series) return;
    const snap = this._readAuthoritativeColumnar();
    if (!snap) return;
    const sentinel = Number(snap.sentinel ?? DDRFactory.HISTORY_ABSENT);
    const times = snap.times;
    let points;
    if (entry.kind === 'channel' && entry.plots) {
      const tmp = new Map();
      tmp.set(entry.plots.upper, DDRFactory.columnToLWC(times, snap.plots[entry.plots.upper] || [], sentinel, this.normalizeTime));
      tmp.set(entry.plots.mid, DDRFactory.columnToLWC(times, snap.plots[entry.plots.mid] || [], sentinel, this.normalizeTime));
      tmp.set(entry.plots.lower, DDRFactory.columnToLWC(times, snap.plots[entry.plots.lower] || [], sentinel, this.normalizeTime));
      points = DDRFactory.zipChannelFromHydrated(tmp, entry.plots);
    } else {
      points = DDRFactory.columnToLWC(times, snap.plots[id] || [], sentinel, this.normalizeTime);
    }
    if (!points?.length) return;
    try {
      series.setData(DDRFactory.withRsxStrokeColors(id, points));
    } catch {
      /* skip invalid setData */
    }
  }

  /**
   * The color the manifest paints for this component, after a sparse override.
   * Returns null when the component or the field is absent.
   */
  swatchHex(id, field) {
    if (!id || !WozduhColorPrefsApi || !field) return null;
    const component = this._componentById(id);
    if (!component) return null;
    const kind = String(component.kind || 'line').toLowerCase() === 'channel' ? 'channel' : 'line';
    const renderOpts = DDRFactory._parseRenderOpts(component.renderOptions);
    const hex = WozduhColorPrefsApi.pickerHexFor(
      kind,
      WozduhColorPrefsApi.factoryColorFields(kind, renderOpts),
      WozduhColorPrefsApi.overrideFor(id),
      field,
    );
    return hex ? hex.toLowerCase() : null;
  }

  _componentById(id) {
    const panes = this.manifest && this.manifest.panes;
    if (!panes || typeof panes !== 'object') return null;
    for (const components of Object.values(panes)) {
      if (!Array.isArray(components)) continue;
      for (const component of components) {
        if (component && component.id === id) return component;
      }
    }
    return null;
  }

  /**
   * Drop FE series for one host after the native pane is removed.
   * Parks still-visible plot demand so hide does not unsubscribe RAM columns.
   * Keeps _feedVisible. Does not fetch.
   */
  releaseHost(hostId) {
    const want = String(hostId || '').trim();
    if (!want) return;
    const drop = [];
    const parked = [];
    for (const [id, entry] of this.seriesMap) {
      if (String(entry && entry.hostId || '') !== want) continue;
      drop.push(id);
      if (this.needsLwcData(id)) {
        if (entry?.kind === 'channel' && entry.plots) {
          if (entry.plots.upper) parked.push(entry.plots.upper);
          if (entry.plots.mid) parked.push(entry.plots.mid);
          if (entry.plots.lower) parked.push(entry.plots.lower);
        } else if (id) {
          parked.push(id);
        }
      }
      const chart = entry && entry.chart;
      const series = DDRFactory._seriesFromEntry(entry);
      if (chart && series && typeof chart.removeSeries === 'function') {
        try { chart.removeSeries(series); } catch { /* pane may already be gone */ }
      }
    }
    this._parkedHostDemand.set(want, parked);
    drop.forEach((id) => {
      this.seriesMap.delete(id);
    });
    this._notifySubscription();
  }

  clear() {
    for (const entry of this.seriesMap.values()) {
      const chart = entry?.chart;
      const series = DDRFactory._seriesFromEntry(entry);
      if (!chart || !series) continue;
      try {
        chart.removeSeries(series);
      } catch {
        /* series may already be detached */
      }
    }
    this.seriesMap.clear();
    this.hydratedData.clear();
    this._feedVisible.clear();
    this._parkedHostDemand.clear();
    this.manifest = null;
    this.cutoverActive = false;
  }

  _mountComponent(chartEntry, component) {
    const chart = chartEntry?.chart;
    const host = chartEntry?.pane || chart;
    if (!host || !component?.id) return;
    if (this.seriesMap.has(component.id)) return;

    const kind = String(component.kind || 'line').toLowerCase();
    if (kind === 'marker' || kind === 'plot' || kind === 'crossover' || component.dataMode === 'annotations') {
      return;
    }

    const renderOpts = DDRFactory._parseRenderOpts(component.renderOptions);
    const feedVisible = this._feedVisible.has(component.id)
      ? this._feedVisible.get(component.id) !== false
      : renderOpts.defaultVisible !== false;
    this._feedVisible.set(component.id, feedVisible);
    const priceScaleId = DDRFactory.resolvePriceScaleId(component, chartEntry, renderOpts);
    const seriesOpts = {
      ...renderOpts,
      priceScaleId,
      visible: feedVisible,
      crosshairMarkerVisible: false,
      crosshairMarkerRadius: 0,
    };
    delete seriesOpts.title;
    delete seriesOpts.defaultVisible;
    // scaleMargins belongs on PriceScale, not SeriesOptions.
    const scaleMargins = seriesOpts.scaleMargins;
    delete seriesOpts.scaleMargins;
    // ADR-022: DDR domain contribution — not an LWC series option key.
    const scaleContribution = seriesOpts.scaleContribution;
    delete seriesOpts.scaleContribution;
    if (ScaleContributionApi && typeof ScaleContributionApi.createAutoscaleProvider === 'function') {
      const provider = ScaleContributionApi.createAutoscaleProvider(scaleContribution);
      if (provider !== undefined) {
        seriesOpts.autoscaleInfoProvider = provider;
      }
    }

    delete seriesOpts.plots;
    let series;
    switch (kind) {
      case 'area':
        series = (typeof LwcSeries !== 'undefined' && LwcSeries.add)
          ? LwcSeries.add(host, 'area', seriesOpts)
          : (typeof host.addAreaSeries === 'function' ? host.addAreaSeries(seriesOpts) : null);
        break;
      case 'histogram':
        series = (typeof LwcSeries !== 'undefined' && LwcSeries.add)
          ? LwcSeries.add(host, 'histogram', seriesOpts)
          : (typeof host.addHistogramSeries === 'function' ? host.addHistogramSeries(seriesOpts) : null);
        break;
      case 'channel': {
        const ChannelCtor = (typeof ChannelSeriesApi !== 'undefined' && ChannelSeriesApi.ChannelSeries)
          ? ChannelSeriesApi.ChannelSeries
          : (typeof require === 'function'
            ? (() => { try { return require('./channel-series.js').ChannelSeries; } catch { return null; } })()
            : null);
        if (!ChannelCtor || !chart || typeof chart.addCustomSeries !== 'function') return;
        const plots = renderOpts.plots && typeof renderOpts.plots === 'object' ? renderOpts.plots : null;
        if (!plots?.upper || !plots?.mid || !plots?.lower) return;
        series = DDRFactory._addCustomSeries(chart, chartEntry?.pane, new ChannelCtor(), seriesOpts);
        this.seriesMap.set(component.id, {
          chart,
          series,
          kind: 'channel',
          hostId: String(component.hostId || component.hostID || ''),
          factoryColors: WozduhColorPrefsApi
            ? WozduhColorPrefsApi.factoryColorFields('channel', renderOpts)
            : {},
          plots: {
            upper: String(plots.upper),
            mid: String(plots.mid),
            lower: String(plots.lower),
          },
        });
        if (scaleMargins && priceScaleId !== '' && priceScaleId != null) {
          series.priceScale()?.applyOptions?.({ scaleMargins });
        }
        this._applyWozduhColorOverride(component.id);
        return;
      }
      case 'line':
      default:
        series = (typeof LwcSeries !== 'undefined' && LwcSeries.add)
          ? LwcSeries.add(host, 'line', seriesOpts)
          : (typeof host.addLineSeries === 'function' ? host.addLineSeries(seriesOpts) : null);
        break;
    }
    if (!series) return;
    // Own scale only — never push margins onto shared right/overlay host (would crush Wozduh).
    if (scaleMargins && priceScaleId !== '' && priceScaleId != null) {
      series.priceScale()?.applyOptions?.({ scaleMargins });
    }
    this.seriesMap.set(component.id, {
      chart,
      series,
      kind: kind === 'area' || kind === 'histogram' ? kind : 'line',
      hostId: String(component.hostId || component.hostID || ''),
      factoryColors: WozduhColorPrefsApi
        ? WozduhColorPrefsApi.factoryColorFields('line', renderOpts)
        : {},
    });
    this._applyWozduhColorOverride(component.id);
  }

  _wozduhColorEntry(id) {
    const entry = this.seriesMap.get(id);
    if (!entry || entry.hostId !== 'wozduh') return null;
    if (entry.kind !== 'channel' && entry.kind !== 'line') return null;
    return entry;
  }

  _paintWozduhSeries(id, patch) {
    if (!patch || typeof patch !== 'object' || !Object.keys(patch).length) return false;
    const series = DDRFactory._seriesFromEntry(this.seriesMap.get(id));
    if (!series || typeof series.applyOptions !== 'function') return false;
    series.applyOptions(patch);
    return true;
  }

  /**
   * Apply sparse color overrides after mount. No-op when the store is empty
   * for this id so factory strings from addLineSeries remain untouched.
   * Must not call setSeriesVisible / onSubscriptionChange.
   */
  _applyWozduhColorOverride(id) {
    if (!WozduhColorPrefsApi) return;
    const entry = this._wozduhColorEntry(id);
    if (!entry) return;
    const kind = entry.kind === 'channel' ? 'channel' : 'line';
    const patch = WozduhColorPrefsApi.paintPatch(
      kind,
      entry.factoryColors,
      WozduhColorPrefsApi.overrideFor(id),
    );
    this._paintWozduhSeries(id, patch);
  }

  applyWozduhColorOverrides() {
    for (const id of this.seriesMap.keys()) this._applyWozduhColorOverride(id);
  }

  setWozduhColor(id, field, hex) {
    if (!WozduhColorPrefsApi) return false;
    const entry = this._wozduhColorEntry(id);
    if (!entry) return false;
    const kind = entry.kind === 'channel' ? 'channel' : 'line';
    if (!WozduhColorPrefsApi.fieldsForKind(kind).includes(field)) return false;
    WozduhColorPrefsApi.setColor(id, field, hex);
    const patch = WozduhColorPrefsApi.paintPatch(
      kind,
      entry.factoryColors,
      { [field]: WozduhColorPrefsApi.overrideFor(id)[field] },
    );
    return this._paintWozduhSeries(id, patch);
  }

  resetWozduhColor(id, field) {
    if (!WozduhColorPrefsApi) return false;
    const entry = this._wozduhColorEntry(id);
    if (!entry) return false;
    const kind = entry.kind === 'channel' ? 'channel' : 'line';
    if (!WozduhColorPrefsApi.fieldsForKind(kind).includes(field)) return false;
    WozduhColorPrefsApi.resetProperty(id, field);
    const patch = WozduhColorPrefsApi.factoryPatch(kind, entry.factoryColors, [field]);
    return this._paintWozduhSeries(id, patch);
  }

  resetWozduhComponentColors(id) {
    if (!WozduhColorPrefsApi) return false;
    const entry = this._wozduhColorEntry(id);
    if (!entry) return false;
    const kind = entry.kind === 'channel' ? 'channel' : 'line';
    WozduhColorPrefsApi.resetComponent(id);
    const patch = WozduhColorPrefsApi.factoryPatch(kind, entry.factoryColors);
    return this._paintWozduhSeries(id, patch);
  }

  resetAllWozduhColors() {
    if (!WozduhColorPrefsApi) return;
    WozduhColorPrefsApi.resetAll();
    for (const id of this.seriesMap.keys()) {
      const entry = this._wozduhColorEntry(id);
      if (!entry) continue;
      const kind = entry.kind === 'channel' ? 'channel' : 'line';
      this._paintWozduhSeries(id, WozduhColorPrefsApi.factoryPatch(kind, entry.factoryColors));
    }
  }

  static resolvePriceScaleId(component, chartEntry, renderOpts) {
    // Explicit "" means LWC overlay mode — must not fall through (falsy check).
    if (renderOpts && Object.prototype.hasOwnProperty.call(renderOpts, 'priceScaleId')) {
      return renderOpts.priceScaleId;
    }
    if (chartEntry?.defaultPriceScaleId) return chartEntry.defaultPriceScaleId;
    return 'right';
  }

  static _parseRenderOpts(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return { ...raw };
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
}

if (typeof window !== 'undefined') {
  window.DDRFactory = DDRFactory;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DDRFactory };
}
