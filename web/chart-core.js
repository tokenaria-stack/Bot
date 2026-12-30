/**
 * chart-core.js — sterile live ChartAdapter facade (Project Renaissance).
 * Contract: public ChartAdapter methods. Price pane owns one priceSeries (OHLC presentation).
 *
 * Time axis: wire data stays UTC unix seconds. Axis/crosshair labels use the browser
 * local timezone (display only — never shift stored timestamps).
 */
(function () {
  'use strict';

  const PRICE_SCALE_MIN = 48;
  const PRIMARY = (typeof ChartSlot !== 'undefined' && ChartSlot.PRIMARY) ? ChartSlot.PRIMARY : 'primary';
  const NATIVE_PANE_STRETCH = Object.freeze({ price: 3, wozduh: 1.2, rsx: 1 });
  const NATIVE_PANE_IDS = Object.freeze(['price', 'wozduh', 'rsx']);
  const NATIVE_PANE_MAX_EPS = 0.001;
  const NATIVE_PANE_MAX_IGNORE_SEL = [
    'button', 'input', 'select', 'textarea', 'a', 'label',
    '.chart-legend', '.pane-splitter', '.scale-controls',
    '.indicator-settings-menu', '.visibility-toggle-btn', '.settings-toggle-btn',
    '.drawing-toolbar', '.drawing-tool-btn', '#drawing-toolbar',
    '.chart-slot-btn', '.chart-slot-header',
  ].join(',');
  const PRICE_SCALE_HIT_PX = 56;
  const TIME_SCALE_HIT_PX = 28;
  const _slots = Object.create(null);
  let _liveUpdating = false;
  /** LWC 5: ISeriesApi.setMarkers is gone. Plugin API is createSeriesMarkers. */
  const _seriesMarkerPlugins = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function parseBacktestMarkerId(id) {
    const s = String(id || '');
    if (s.indexOf('bt:') !== 0) return null;
    const parts = s.slice(3).split(':');
    if (parts.length < 2) return null;
    try {
      const runId = decodeURIComponent(parts[0]);
      const tradeId = decodeURIComponent(parts[1]);
      if (!runId || !tradeId) return null;
      return { runId: runId, tradeId: tradeId };
    } catch {
      return null;
    }
  }

  function flushPriceMarkers(state) {
    const series = state && state.priceSeries;
    const sink = seriesMarkerSink(series);
    if (!sink) return false;
    const list = [].concat(state._researchMarkers || [], state._backtestMarkers || []);
    list.sort((a, b) => Number(a.time) - Number(b.time));
    try {
      sink.setMarkers(list);
      return true;
    } catch {
      return false;
    }
  }

  function applyBacktestLevels(state, levels) {
    const series = state && state.priceSeries;
    if (!series || typeof series.createPriceLine !== 'function') return;
    (state._btLines || []).forEach((line) => {
      try { series.removePriceLine(line); } catch { /* detached */ }
    });
    state._btLines = [];
    (levels || []).forEach((lv) => {
      if (!lv || !Number.isFinite(Number(lv.price))) return;
      try {
        const line = series.createPriceLine({
          price: Number(lv.price),
          color: lv.color || '#787b86',
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: lv.title || '',
        });
        state._btLines.push(line);
      } catch { /* series may reject */ }
    });
  }

  function seriesMarkerSink(series) {
    if (!series) return null;
    if (typeof series.setMarkers === 'function') return series;
    if (_seriesMarkerPlugins && _seriesMarkerPlugins.has(series)) {
      return _seriesMarkerPlugins.get(series);
    }
    const L = typeof LightweightCharts !== 'undefined' ? LightweightCharts : null;
    if (!L || typeof L.createSeriesMarkers !== 'function') return null;
    let plugin = null;
    try {
      plugin = L.createSeriesMarkers(series, []);
    } catch {
      return null;
    }
    if (!plugin || typeof plugin.setMarkers !== 'function') return null;
    if (_seriesMarkerPlugins) _seriesMarkerPlugins.set(series, plugin);
    return plugin;
  }

  function resolveSlotId(context) {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function') {
      return ChartSlot.resolveId(context);
    }
    if (context == null || context === '' || context === 'live') return PRIMARY;
    return String(context);
  }

  function slotState(context) {
    return _slots[resolveSlotId(context)] || null;
  }

  function primaryState() {
    return _slots[PRIMARY] || null;
  }
  /** Boot: TimeCamera user VIEW → history demand (not LWC range echoes). */
  let _onUserViewCommit = null;

  /** @type {null|{ locale: string, timeFormatter: Function, dateFormatter: Function, tickMarkFormatter: Function }} */
  let _timeFormatBundle = null;

  function hostSize(el, fw, fh) {
    return {
      width: Math.max(el?.clientWidth || 0, fw),
      height: Math.max(el?.clientHeight || 0, fh),
    };
  }

  /**
   * Display-only: UTCTimestamp / BusinessDay → Date for Intl formatting.
   * Does not mutate series data; timestamps in ColumnarStore remain UTC.
   */
  function unixChartTimeToDate(time) {
    if (typeof time === 'object' && time !== null && 'year' in time) {
      return new Date(Date.UTC(time.year, time.month - 1, time.day));
    }
    const sec = Number(time);
    if (!Number.isFinite(sec)) return new Date(NaN);
    return new Date(sec * 1000);
  }

  /** LWC TickMarkType ids (fallback when library not loaded — e.g. Node source tests). */
  function tickMarkTypes() {
    if (typeof LightweightCharts !== 'undefined' && LightweightCharts.TickMarkType) {
      return LightweightCharts.TickMarkType;
    }
    return { Year: 0, Month: 1, DayOfMonth: 2, Time: 3, TimeWithSeconds: 4 };
  }

  /**
   * Debt #91 — local-TZ formatters (display only).
   * Crosshair: detailed datetime. Axis ticks: minimal by TickMarkType (not currentTf).
   */
  function chartTimeFormatBundle() {
    if (_timeFormatBundle) return _timeFormatBundle;

    // Chart chrome is always English (TV-style), independent of browser UI locale.
    // Timezone remains the browser's local zone — only month/day names are fixed.
    const locale = 'en-US';
    const timeZone = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined;

    const dtfOpts = timeZone ? { timeZone } : {};
    // Crosshair label — TV-style detailed (e.g. "24 Jul 2026, 21:10").
    const dtfCrosshair = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...dtfOpts,
    });
    // Axis / date-only helpers (minimal).
    const dtfYear = new Intl.DateTimeFormat(locale, { year: 'numeric', ...dtfOpts });
    const dtfMonth = new Intl.DateTimeFormat(locale, {
      month: 'short',
      year: '2-digit',
      ...dtfOpts,
    });
    const dtfDay = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      ...dtfOpts,
    });
    const dtfHm = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...dtfOpts,
    });
    const dtfHms = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      ...dtfOpts,
    });
    const dtfDate = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...dtfOpts,
    });

    const formatCrosshairTime = (time) => dtfCrosshair.format(unixChartTimeToDate(time));
    const formatDate = (time) => dtfDate.format(unixChartTimeToDate(time));

    const T = tickMarkTypes();
    const tickMarkFormatter = (time, tickMarkType) => {
      const d = unixChartTimeToDate(time);
      switch (tickMarkType) {
        case T.Year:
          return dtfYear.format(d);
        case T.Month:
          return dtfMonth.format(d);
        case T.DayOfMonth:
          return dtfDay.format(d);
        case T.TimeWithSeconds:
          return dtfHms.format(d);
        case T.Time:
        default:
          return dtfHm.format(d);
      }
    };

    _timeFormatBundle = {
      locale,
      timeFormatter: formatCrosshairTime,
      dateFormatter: formatDate,
      tickMarkFormatter,
    };
    return _timeFormatBundle;
  }

  function chartLocalizationOptions() {
    const { locale, timeFormatter, dateFormatter } = chartTimeFormatBundle();
    return { locale, timeFormatter, dateFormatter };
  }

  function themeChrome() {
    if (typeof ChartTheme !== 'undefined') {
      return {
        bg: ChartTheme.bg,
        grid: ChartTheme.grid,
        border: ChartTheme.border,
        text: ChartTheme.text,
        textBright: ChartTheme.textBright,
      };
    }
    const tv = typeof TV !== 'undefined' ? TV : {};
    return {
      bg: tv.bg || '#131722',
      grid: tv.grid || '#1e222d',
      border: tv.border || '#2A2E39',
      text: tv.text || '#787b86',
      textBright: '#D1D4DC',
    };
  }

  function layoutOptions() {
    const t = themeChrome();
    return {
      background: { color: t.bg },
      textColor: t.text,
      fontSize: 11,
      attributionLogo: false,
      panes: {
        enableResize: true,
        separatorColor: t.border || '#2a2e39',
        separatorHoverColor: t.accent || '#2962ff',
      },
    };
  }

  function gridOptions(horzVisible = true) {
    const t = themeChrome();
    return {
      vertLines: { color: t.grid, style: LightweightCharts.LineStyle.Dotted },
      horzLines: horzVisible
        ? { color: t.grid, style: LightweightCharts.LineStyle.Dotted }
        : { visible: false },
    };
  }

  function timeScaleOptions() {
    const base = typeof SHARED_TIME_SCALE !== 'undefined'
      ? { ...SHARED_TIME_SCALE }
      : { borderColor: '#2a2e39', timeVisible: true, secondsVisible: false };
    return base;
  }

  /**
   * Shared vert-line chrome (Debt #91). Must be re-applied in applyHorzVisibility
   * so peer sync cannot wipe label contrast.
   */
  function sharedCrosshairLine(which) {
    const shared = (typeof SHARED_CROSSHAIR !== 'undefined' && SHARED_CROSSHAIR)
      ? SHARED_CROSSHAIR[which]
      : null;
    return shared && typeof shared === 'object' ? shared : {};
  }

  function vertLineChrome(extra = {}) {
    const t = themeChrome();
    const dashed = (typeof LightweightCharts !== 'undefined')
      ? LightweightCharts.LineStyle.Dashed
      : 2;
    const shared = sharedCrosshairLine('vertLine');
    return {
      visible: true,
      width: shared.width || 1,
      color: shared.color || t.crosshair || '#555555',
      style: shared.style != null ? shared.style : dashed,
      labelVisible: true,
      labelBackgroundColor: t.border || '#2A2E39',
      labelTextColor: t.textBright || '#D1D4DC',
      ...extra,
    };
  }

  /** Price-scale crosshair label contrast (same tokens as vert). */
  function horzLineChrome(extra = {}) {
    const t = themeChrome();
    const dashed = (typeof LightweightCharts !== 'undefined')
      ? LightweightCharts.LineStyle.Dashed
      : 2;
    const shared = sharedCrosshairLine('horzLine');
    return {
      visible: true,
      width: shared.width || 1,
      color: shared.color || t.crosshair || '#555555',
      style: shared.style != null ? shared.style : dashed,
      labelVisible: true,
      labelBackgroundColor: t.border || '#2A2E39',
      labelTextColor: t.textBright || '#D1D4DC',
      ...extra,
    };
  }

  function crosshairOptions() {
    const base = typeof SHARED_CROSSHAIR !== 'undefined' ? { ...SHARED_CROSSHAIR } : {};
    return {
      ...base,
      mode: 0, // CrosshairMode.Normal — free float with mouse (no Magnet)
      vertLine: { ...(base.vertLine || {}), ...vertLineChrome() },
      horzLine: { ...(base.horzLine || {}), ...horzLineChrome() },
    };
  }

  function priceScaleOptions(hostId, extra = {}) {
    const t = themeChrome();
    const id = hostId || 'price';
    const prefs = typeof ScaleController !== 'undefined'
      ? ScaleController.getState('live', id)
      : { isAuto: true, isLog: false };
    return {
      borderColor: t.border,
      autoScale: !!prefs.isAuto,
      minimumWidth: PRICE_SCALE_MIN,
      alignLabels: true,
      ticksVisible: false,
      borderVisible: true,
      ...extra,
    };
  }

  /**
   * Time-scale chrome for one pane.
   * @param {boolean} showAxisLabels labels + visible strip (bottom owner only)
   */
  function unifiedTimeScaleOptions(showAxisLabels) {
    const base = timeScaleOptions();
    const { tickMarkFormatter } = chartTimeFormatBundle();
    const show = !!showAxisLabels;
    const opts = {
      ...base,
      visible: show,
      timeVisible: show,
      secondsVisible: false,
    };
    // Non-owner: hide the strip entirely (ADR-023 — no reserved blank axis height).
    // Owner: local-TZ formatter (LWC default is UTC components → 8h skew in UTC+8).
    if (!show) {
      opts.tickMarkFormatter = () => '';
    } else {
      opts.tickMarkFormatter = tickMarkFormatter;
    }
    return opts;
  }

  /**
   * Chapter 1: one LWC 5 chart + three native panes (Price, Wozduh, RSX).
   * Replaces createPriceChart + createSlaveChart ×2.
   */
  function createSlotChart(host, width, height, opts) {
    const prefs = typeof ScaleController !== 'undefined'
      ? ScaleController.getState('live', 'price')
      : { isAuto: true, isLog: false };
    const mode = (typeof LightweightCharts !== 'undefined' && prefs.isLog)
      ? LightweightCharts.PriceScaleMode.Logarithmic
      : LightweightCharts.PriceScaleMode.Normal;
    const chart = LightweightCharts.createChart(host, {
      autoSize: false,
      layout: layoutOptions(),
      localization: chartLocalizationOptions(),
      grid: gridOptions(),
      crosshair: crosshairOptions(),
      timeScale: unifiedTimeScaleOptions(true),
      width,
      height,
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: true,
        axisPressedMouseMove: { price: true, time: false },
        axisDoubleClickReset: { price: true, time: false },
      },
      rightPriceScale: priceScaleOptions('price', { mode }),
    });
    const priceOnly = !!(opts && opts.priceOnly);
    const pricePane = typeof chart.panes === 'function' ? chart.panes()[0] : null;
    if (pricePane && typeof pricePane.setStretchFactor === 'function') {
      pricePane.setStretchFactor(priceOnly ? 1 : NATIVE_PANE_STRETCH.price);
    }
    if (priceOnly) {
      return { chart, panes: { price: pricePane, wozduh: null, rsx: null } };
    }
    const wozPane = typeof chart.addPane === 'function' ? chart.addPane(true) : null;
    const rsxPane = typeof chart.addPane === 'function' ? chart.addPane(true) : null;
    if (wozPane && typeof wozPane.setStretchFactor === 'function') {
      wozPane.setStretchFactor(NATIVE_PANE_STRETCH.wozduh);
    }
    if (rsxPane && typeof rsxPane.setStretchFactor === 'function') {
      rsxPane.setStretchFactor(NATIVE_PANE_STRETCH.rsx);
    }
    const oscMode = (typeof LightweightCharts !== 'undefined')
      ? LightweightCharts.PriceScaleMode.Normal
      : 0;
    if (wozPane && typeof wozPane.priceScale === 'function') {
      wozPane.priceScale('right').applyOptions(priceScaleOptions('wozduh', {
        scaleMargins: { top: 0.05, bottom: 0.05 },
        mode: oscMode,
      }));
    }
    if (rsxPane && typeof rsxPane.priceScale === 'function') {
      rsxPane.priceScale('right').applyOptions(priceScaleOptions('rsx', {
        scaleMargins: { top: 0.05, bottom: 0.05 },
        mode: oscMode,
      }));
    }
    return {
      chart,
      panes: { price: pricePane, wozduh: wozPane, rsx: rsxPane },
    };
  }

  /**
   * ADR-023: mirror PaneLayout bottom-axis owner into LWC timeScale.visible.
   * ChartAdapter only applies; does not decide ownership.
   * Bottom axis is the time-label *renderer* only — never the sync owner (ADR-027 polish).
   * @param {string} ownerHostId from PaneLayout.getBottomTimeAxisHostId()
   */
  function maPlotPoints(raw) {
    const rows = [];
    (Array.isArray(raw) ? raw : []).forEach((point) => {
      const time = Number(point && point.time);
      const value = Number(point && point.value);
      if (!Number.isFinite(time) || !Number.isFinite(value)) return;
      rows.push({ time, value });
    });
    rows.sort((a, b) => a.time - b.time);
    const out = [];
    rows.forEach((row) => {
      if (out.length && out[out.length - 1].time === row.time) out[out.length - 1] = row;
      else out.push(row);
    });
    return out;
  }

  function slotChart(state) {
    if (!state) return null;
    return state.chart || (state.charts && state.charts.price) || null;
  }

  function uniqueSlotCharts(state) {
    const c = slotChart(state);
    return c ? [c] : [];
  }

  function setBottomTimeAxis(ownerHostId) {
    const live = primaryState();
    if (!live) return;
    const owner = String(ownerHostId || 'price').trim() || 'price';
    live._bottomTimeAxisHostId = owner;
    const chart = slotChart(live);
    if (!chart || typeof chart.timeScale !== 'function') return;
    try {
      chart.timeScale().applyOptions(unifiedTimeScaleOptions(true));
    } catch {
      /* disposed */
    }
  }

  function isFiniteLogicalRange(range) {
    if (typeof TimeCamera !== 'undefined' && TimeCamera.isFiniteLogicalRange) {
      return TimeCamera.isFiniteLogicalRange(range);
    }
    return range
      && Number.isFinite(range.from)
      && Number.isFinite(range.to)
      && range.to > range.from;
  }

  /** ChartAdapter-only LWC apply of a TimeCamera-committed snapshot. */
  function applyCommittedCamera(state, bag) {
    const live = bag || primaryState();
    if (!live || !state) return;
    const charts = uniqueSlotCharts(live);
    const applyRange = () => {
      if (!isFiniteLogicalRange(state.visibleRange)) return;
      const range = { from: state.visibleRange.from, to: state.visibleRange.to };
      charts.forEach((chart) => {
        try {
          chart.timeScale().setVisibleLogicalRange(range);
        } catch { /* */ }
      });
    };
    // rangeOnly: LEFT prepend hard restore — pin logical indices, skip rightOffset/decoration
    // side-effects that can fight setData's auto-shift in the same stack.
    if (state.rangeOnly === true) {
      applyRange();
      return;
    }
    applyRange();
    const tsOpts = {};
    if (Number.isFinite(state.barSpacing) && state.barSpacing > 0) {
      tsOpts.barSpacing = state.barSpacing;
    }
    if (Number.isFinite(state.rightOffset)) {
      tsOpts.rightOffset = state.rightOffset;
    }
    if (Object.keys(tsOpts).length) {
      charts.forEach((chart) => {
        try { chart.timeScale().applyOptions(tsOpts); } catch { /* */ }
      });
    }
    applyRange();
    refreshRulerOverlay();
    refreshDrawingOverlay();
    refreshPeerCrosshair(live);
    refreshDecorationFromState(live);
    applyRange();
  }

  function cameraForSlot(slotId) {
    if (typeof TimeCamera === 'undefined') return null;
    if (typeof TimeCamera.for === 'function') {
      return TimeCamera.for(slotId || PRIMARY);
    }
    return TimeCamera;
  }

  function armSlotCameraGesture(slotId, rootEl) {
    const id = resolveSlotId(slotId);
    if (id === PRIMARY) return;
    const root = rootEl || (typeof document !== 'undefined'
      ? document.querySelector('[data-charts-stack="' + id + '"]')
      : null);
    if (!root || root._cameraGestureArmBound) return;
    root._cameraGestureArmBound = true;
    const arm = (ev) => {
      if (ev && ev.type === 'pointermove' && !(ev.buttons & 1)) return;
      const cam = cameraForSlot(id);
      if (cam && typeof cam.releasePreserveTransaction === 'function') {
        cam.releasePreserveTransaction();
      }
    };
    root.addEventListener('wheel', arm, { passive: true });
    root.addEventListener('pointerdown', arm, { passive: true });
    root.addEventListener('pointermove', arm, { passive: true });
  }

  function bindTimeCamera(slotId) {
    if (typeof TimeCamera === 'undefined') return;
    const id = resolveSlotId(slotId);
    const cam = cameraForSlot(id);
    if (!cam || typeof cam.bind !== 'function') return;
    cam.bind({
      applyCommitted: (state) => applyCommittedCamera(state, slotState(id)),
      shouldSkip: () => _liveUpdating,
      onUserViewCommit: (range) => {
        if (typeof _onUserViewCommit === 'function') _onUserViewCommit(range, id);
      },
    });
  }

  /**
   * ADR-021/024: every pane proposes via InteractionController → TimeCamera.
   * Y-scale gestures do not emit visible-logical-range changes (LWC).
   */
  function subscribePaneTimeProposals(state, slotId) {
    if (typeof InteractionController === 'undefined') return;
    const chart = slotChart(state);
    if (!chart?.timeScale) return;
    const cam = cameraForSlot(slotId);
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || _liveUpdating) return;
      if (!isFiniteLogicalRange(range)) return;
      let barSpacing = null;
      try {
        const s = chart.timeScale().options()?.barSpacing;
        if (Number.isFinite(s) && s > 0) barSpacing = s;
      } catch { /* */ }
      if (cam && typeof cam.proposeFromPane === 'function') {
        cam.proposeFromPane('price', range, barSpacing);
        return;
      }
      InteractionController.onRangeChanged('price', range, barSpacing);
    });
  }

  /** Price pane native series. Oscillator panes use pane chrome, not DDR plots. */
  function crosshairSeriesForChart(state, chart) {
    if (chart === state.charts.price) return state.priceSeries;
    return null;
  }

  function candleCloseAtTime(time) {
    const store = (typeof window !== 'undefined') ? window.liveColumnarStore : null;
    if (!store || time == null) return null;
    const snap = typeof store.snapshot === 'function' ? store.snapshot() : null;
    const times = snap?.times;
    const closes = snap?.candles?.close;
    if (!Array.isArray(times) || !Array.isArray(closes)) return null;
    for (let i = times.length - 1; i >= 0; i--) {
      const t = times[i];
      // Columnar times are unix-sec; LWC may use the same after normalize.
      if (t !== time && t !== time?.timestamp && Number(t) !== Number(time)) continue;
      const v = Number(closes[i]);
      return Number.isFinite(v) ? v : null;
    }
    return null;
  }

  /**
   * Local Y at business time for a target pane (never source/foreign Y).
   */
  function resolveLocalYAtTime(state, targetChart, targetSeries, time) {
    if (time == null || !targetChart || !targetSeries) return null;
    if (targetChart === state.charts.price) return candleCloseAtTime(time);
    return null;
  }

  /**
   * ADR-027: when time is on display whitespace (no series value), still place
   * native crosshair so the time label shows — use visible mid price (local only).
   */
  function resolveLocalYForCrosshair(state, targetChart, targetSeries, time) {
    const y = resolveLocalYAtTime(state, targetChart, targetSeries, time);
    if (y != null && Number.isFinite(y)) return y;
    return midVisiblePrice(targetChart);
  }

  function chartForHostId(state, hostId) {
    void hostId;
    return slotChart(state);
  }

  function midVisiblePrice(chart) {
    try {
      const ps = chart?.priceScale?.('right');
      const range = ps?.getVisibleRange?.();
      if (range && Number.isFinite(range.from) && Number.isFinite(range.to)) {
        return (range.from + range.to) / 2;
      }
    } catch { /* */ }
    return null;
  }

  function paneChromePrice(chart, hostId) {
    const mid = midVisiblePrice(chart);
    if (mid != null && Number.isFinite(mid)) return mid;
    if (hostId === 'wozduh' && typeof WozduhExtremeBands !== 'undefined'
      && Number.isFinite(WozduhExtremeBands.HOST_VALUE)) {
      return WozduhExtremeBands.HOST_VALUE;
    }
    if (hostId === 'rsx' && typeof RsxScaleLines !== 'undefined'
      && Number.isFinite(RsxScaleLines.HOST_VALUE)) {
      return RsxScaleLines.HOST_VALUE;
    }
    return 50;
  }

  /**
   * Paint LWC native crosshair (incl. time label) on one pane.
   * Price: candle series. RSX: scale-lines chrome (dense pane index + post-DDR seed).
   * Wozduh X: TimelineDecoration (full times). Extreme Bands is Y/Auto only — a
   * one-point tip host must not be the historical X series for setCrosshairPosition.
   */
  function paintNativeCrosshairAtTime(state, hostId, time) {
    const chart = chartForHostId(state, hostId);
    if (!chart || time == null || typeof chart.setCrosshairPosition !== 'function') return false;
    if (hostId === 'wozduh') {
      const y = paneChromePrice(chart, hostId);
      if (typeof TimelineDecoration !== 'undefined' && TimelineDecoration.applyCrosshairTime) {
        return TimelineDecoration.applyCrosshairTime(chart, time, y);
      }
      return false;
    }
    if (hostId === 'rsx' && typeof RsxScaleLines !== 'undefined'
      && typeof RsxScaleLines.applyCrosshairTime === 'function') {
      if (RsxScaleLines.applyCrosshairTime(chart, time, paneChromePrice(chart, hostId))) {
        return true;
      }
    }
    const market = crosshairSeriesForChart(state, chart);
    let y = market ? resolveLocalYForCrosshair(state, chart, market, time) : null;
    if (market && y != null && Number.isFinite(y)) {
      try {
        chart.setCrosshairPosition(y, time, market);
        return true;
      } catch { /* */ }
    }
    if (typeof TimelineDecoration === 'undefined' || !TimelineDecoration.applyCrosshairTime) {
      return false;
    }
    if (y == null || !Number.isFinite(y)) y = paneChromePrice(chart, hostId);
    return TimelineDecoration.applyCrosshairTime(chart, time, y);
  }

  /**
   * Private ChartAdapter crosshair step (not a public architecture feature).
   * Bottom time label = sync semantics (CrosshairController) rendered on the
   * ADR-023 axis owner. Hovered pane must never own the label.
   */
  function applyBottomAxisLabel(state) {
    if (!state?.charts) return;
    const saved = state._peerCrosshair;
    const owner = state._bottomTimeAxisHostId;
    if (!saved || !owner) return;
    // Owner hovered → native LWC already paints its own time label.
    if (saved.sourceHostId === owner) return;
    if (saved.time == null) return;
    paintNativeCrosshairAtTime(state, owner, saved.time);
  }

  function applyHorzVisibility(state, map) {
    const chart = slotChart(state);
    if (!chart?.applyOptions || !map) return;
    const oneChart = uniqueSlotCharts(state).length <= 1;
    const pointerOnChart = Object.keys(map).some((k) => !!map[k]);
    /* One native LWC chart: horzLine is chart-wide. Native cursor tracking owns
       show/hide. Do not pin visible:false from hover maps, and do not re-place
       the shared crosshair onto the bottom-axis pane (that steals price Y). */
    const horzVisible = oneChart ? true : pointerOnChart;
    try {
      chart.applyOptions({
        crosshair: {
          mode: 0,
          vertLine: vertLineChrome(),
          horzLine: horzLineChrome({
            visible: horzVisible,
            labelVisible: horzVisible,
          }),
        },
      });
    } catch { /* */ }
    if (!oneChart) applyBottomAxisLabel(state);
  }

  /**
   * ADR-026 — single peer-crosshair apply entry.
   * time present → native setCrosshairPosition (local Y only).
   * time null + logical → logical guide (no fabricated timestamps).
   * Never touches the hovered/source pane (native LWC owns it).
   * @param {object} state
   * @param {string} sourceHostId
   * @param {{ logical: number, time?: *|null }} pos
   */
  function applyPeerCrosshair(state, sourceHostId, pos) {
    if (!slotChart(state) || !pos) return;
    /* One chart: native crosshair is already slot-wide. Do not re-enter setCrosshair. */
    if (uniqueSlotCharts(state).length <= 1) {
      const logical = Number(pos.logical);
      if (!Number.isFinite(logical)) {
        clearPeerCrosshairs(state, sourceHostId);
        return;
      }
      state._peerCrosshair = {
        sourceHostId,
        logical,
        time: pos.time == null ? null : pos.time,
      };
      return;
    }
    const logical = Number(pos.logical);
    if (!Number.isFinite(logical)) {
      clearPeerCrosshairs(state, sourceHostId);
      return;
    }
    const time = pos.time == null ? null : pos.time;
    state._peerCrosshair = { sourceHostId, logical, time };

    const panes = [
      { hostId: 'price', chart: state.charts.price },
      { hostId: 'wozduh', chart: state.charts.wozduh },
      { hostId: 'rsx', chart: state.charts.rsx },
    ];
    panes.forEach(({ hostId, chart }) => {
      if (!chart || hostId === sourceHostId) {
        hidePeerGuide(hostId);
        return;
      }
      if (time != null) {
        hidePeerGuide(hostId);
        if (paintNativeCrosshairAtTime(state, hostId, time)) return;
        try { chart.clearCrosshairPosition?.(); } catch { /* */ }
        showPeerGuideAtLogical(hostId, chart, logical);
        return;
      }
      // Empty space without resolvable time: logical guide only (ADR-026).
      try { chart.clearCrosshairPosition?.(); } catch { /* */ }
      showPeerGuideAtLogical(hostId, chart, logical);
    });
    applyBottomAxisLabel(state);
  }

  /** Re-project stored empty-space guides after camera / resize. */
  function refreshPeerCrosshair(state) {
    const saved = state?._peerCrosshair;
    if (!saved || !Number.isFinite(saved.logical)) return;
    if (saved.time != null) return; // native LWC peers; no guide to refresh
    applyPeerCrosshair(state, saved.sourceHostId, saved);
  }

  function clearPeerCrosshairs(state, sourceHostId) {
    if (state) state._peerCrosshair = null;
    if (!state?.charts) {
      hideAllPeerGuides();
      return;
    }
    ['price', 'wozduh', 'rsx'].forEach((hostId) => {
      if (sourceHostId != null && hostId === sourceHostId) return;
      const chart = chartForHostId(state, hostId);
      try { chart?.clearCrosshairPosition?.(); } catch { /* */ }
      hidePeerGuide(hostId);
    });
  }

  const PEER_GUIDE_HOST_EL = Object.freeze({
    price: 'price-chart',
    wozduh: 'wozduh-chart',
    rsx: 'rsx-chart',
  });

  function peerGuideColor() {
    if (typeof ChartTheme !== 'undefined' && ChartTheme.crosshair) return ChartTheme.crosshair;
    return '#555555';
  }

  function ensurePeerGuideEl(hostId) {
    const elId = PEER_GUIDE_HOST_EL[hostId];
    if (!elId || typeof document === 'undefined') return null;
    const host = document.getElementById(elId);
    if (!host) return null;
    let guide = host.querySelector(':scope > .peer-crosshair-guide');
    if (!guide) {
      guide = document.createElement('div');
      guide.className = 'peer-crosshair-guide';
      guide.setAttribute('aria-hidden', 'true');
      host.appendChild(guide);
    }
    guide.style.borderLeftColor = peerGuideColor();
    return guide;
  }

  function showPeerGuideAtLogical(hostId, chart, logical) {
    const guide = ensurePeerGuideEl(hostId);
    if (!guide || !chart?.timeScale) {
      hidePeerGuide(hostId);
      return;
    }
    let x = null;
    try {
      x = chart.timeScale().logicalToCoordinate(logical);
    } catch {
      x = null;
    }
    if (x == null || !Number.isFinite(x)) {
      guide.style.display = 'none';
      return;
    }
    guide.style.display = 'block';
    guide.style.left = `${x}px`;
  }

  function hidePeerGuide(hostId) {
    if (typeof document === 'undefined') return;
    const elId = PEER_GUIDE_HOST_EL[hostId];
    if (!elId) return;
    const host = document.getElementById(elId);
    const guide = host?.querySelector?.(':scope > .peer-crosshair-guide');
    if (guide) guide.style.display = 'none';
  }

  function hideAllPeerGuides() {
    ['price', 'wozduh', 'rsx'].forEach(hidePeerGuide);
  }

  function isInsidePaneWrap(node) {
    if (!node || typeof node.closest !== 'function') return false;
    return !!node.closest('.chart-wrap[data-pane-host]');
  }

  /**
   * Authoritative hover: PaneLayout wrappers only (never .lwc-host internals).
   * DOM leave resolution stays here; InteractionController only receives the decision.
   */
  function bindPointerHoverOwnership(state, disposers) {
    if (typeof InteractionController === 'undefined' || typeof document === 'undefined') return;
    const root = document.getElementById('live-chart-container')
      || document.querySelector('.pro-chart-root');
    if (!root) return;

    const onEnter = (e) => {
      const wrap = e.currentTarget;
      const hostId = wrap?.dataset?.paneHost;
      if (!hostId) return;
      InteractionController.onPointerEnter(hostId);
    };
    const onLeave = (e) => {
      const related = e.relatedTarget;
      if (isInsidePaneWrap(related)) return;
      InteractionController.onPointerLeave();
    };

    root.querySelectorAll('.chart-wrap[data-pane-host]').forEach((wrap) => {
      wrap.addEventListener('pointerenter', onEnter);
      wrap.addEventListener('pointerleave', onLeave);
      disposers.push(() => {
        wrap.removeEventListener('pointerenter', onEnter);
        wrap.removeEventListener('pointerleave', onLeave);
      });
    });
  }

  /**
   * Resolve chart time at a logical index.
   * Real bars → candle times; future logical → DisplayTimeline.buildFutureTimes
   * (same math as decoration refresh — composition, not a second math owner).
   * @param {object|null} state
   * @param {number} logical
   * @returns {*|null}
   */
  function resolveDisplayTimeAtLogical(state, logical) {
    const real = state?._realCandles;
    if (!Array.isArray(real) || !real.length) return null;
    const lastLogical = real.length - 1;
    const idx = Math.round(Number(logical));
    if (!Number.isFinite(idx)) return null;
    if (idx >= 0 && idx <= lastLogical) {
      const t = real[idx]?.time;
      return t == null ? null : t;
    }
    if (typeof DisplayTimeline === 'undefined' || !DisplayTimeline.buildFutureTimes) return null;
    const offset = idx - lastLogical;
    if (offset <= 0) {
      const t = real[lastLogical]?.time;
      return t == null ? null : t;
    }
    const lastSec = Number(real[lastLogical]?.time);
    if (!Number.isFinite(lastSec)) return null;
    const tf = (typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m';
    const times = DisplayTimeline.buildFutureTimes({
      lastTimeSec: lastSec,
      count: offset,
      tf,
    });
    return times[offset - 1] ?? null;
  }

  /**
   * ChartAdapter translate: LWC param → { logical, time? }.
   * Never invents time — may look up DisplayTimeline times already on the decoration plane.
   */
  function extractCrosshairPosition(chart, param) {
    if (!param || param.point == null) return null;
    let time = param.time == null ? null : param.time;
    let logical = param.logical;
    if (logical == null && chart?.timeScale) {
      try {
        logical = chart.timeScale().coordinateToLogical(param.point.x);
      } catch {
        logical = null;
      }
    }
    logical = Number(logical);
    if (!Number.isFinite(logical)) return null;
    if (time == null && chart?.timeScale) {
      try {
        const ct = chart.timeScale().coordinateToTime?.(param.point.x);
        if (ct != null) time = ct;
      } catch { /* */ }
    }
    if (time == null) {
      time = resolveDisplayTimeAtLogical(primaryState(), logical);
    }
    return { logical, time };
  }

  function bindCrosshairController(state) {
    if (typeof CrosshairController === 'undefined' || !state?.charts) return;

    CrosshairController.bind({
      applyHorzVisibility: (map) => applyHorzVisibility(state, map),
      syncPeerCrosshair: (sourceHostId, pos) => {
        applyPeerCrosshair(state, sourceHostId, pos);
      },
      clearPeerCrosshairs: (sourceHostId) => clearPeerCrosshairs(state, sourceHostId),
      shouldIgnoreTimeSync: () => {
        if (_liveUpdating) return true;
        if (typeof TimeCamera !== 'undefined') {
          if (TimeCamera.isGesturing?.() || TimeCamera.isSyncing?.()) return true;
        }
        return false;
      },
    });

    bindPointerHoverOwnership(state, state._disposers);

    // LWC observational only: extract {logical,time?} → InteractionController.
    const chart = slotChart(state);
    const paneIds = ['price', 'wozduh', 'rsx'];
    if (chart?.subscribeCrosshairMove) {
      chart.subscribeCrosshairMove((param) => {
        updateWozduhStarHover(state, param);
        if (!param) return;
        if (param.point == null) return;
        if (Object.prototype.hasOwnProperty.call(param, 'sourceEvent') && !param.sourceEvent) {
          return;
        }
        if (typeof InteractionController === 'undefined') return;
        const idx = Number(param.paneIndex);
        const hostId = Number.isFinite(idx) && paneIds[idx] ? paneIds[idx] : 'price';
        const pos = extractCrosshairPosition(chart, param);
        if (!pos) return;
        InteractionController.onCrosshairMove(hostId, pos);
        if (typeof StarInspection !== 'undefined' && typeof StarInspection.noteCursor === 'function') {
          StarInspection.noteCursor(pos.time);
        }
      });
    }
  }

  // ─── ADR-025 Ruler (translate + project + tooltip DOM only) ───────────────

  function rulerDomIds(slotId) {
    const id = resolveSlotId(slotId);
    if (id === PRIMARY) return { shade: 'ruler-shade', tip: 'ruler-tooltip' };
    return { shade: 'ruler-shade-' + id, tip: 'ruler-tooltip-' + id };
  }

  function ensureRulerDom(slotId) {
    const state = slotState(resolveSlotId(slotId));
    const wrap = priceWrapForState(state);
    if (!wrap) return null;
    const ids = rulerDomIds(slotId);
    let shade = wrap.querySelector('#' + ids.shade) || document.getElementById(ids.shade);
    if (!shade) {
      shade = document.createElement('div');
      shade.id = ids.shade;
      shade.className = 'ruler-shade';
      wrap.appendChild(shade);
    }
    let tip = wrap.querySelector('#' + ids.tip) || document.getElementById(ids.tip);
    if (!tip) {
      tip = document.createElement('div');
      tip.id = ids.tip;
      tip.className = 'ruler-tooltip';
      wrap.appendChild(tip);
    }
    const guides = wrap.querySelector('#ruler-guides') || document.getElementById('ruler-guides');
    if (guides) guides.remove();
    return { wrap, shade, tip, slotId: resolveSlotId(slotId) };
  }

  function hideRulerDom(dom) {
    if (!dom) return;
    if (dom.shade) dom.shade.style.display = 'none';
    if (dom.tip) dom.tip.style.display = 'none';
  }

  function hideRulerSlot(slotId) {
    const ids = rulerDomIds(slotId);
    const shade = typeof document !== 'undefined' ? document.getElementById(ids.shade) : null;
    const tip = typeof document !== 'undefined' ? document.getElementById(ids.tip) : null;
    hideRulerDom({ shade, tip });
  }

  function hideAllRulerOverlays() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.ruler-shade, .ruler-tooltip').forEach((el) => {
      el.style.display = 'none';
    });
  }

  function rulerIntervalMs(slotId) {
    let tf = '';
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function') {
      tf = ChartSlot.timeframe(resolveSlotId(slotId)) || '';
    }
    if (!tf && resolveSlotId(slotId) === PRIMARY && typeof window !== 'undefined' && window.currentTf) {
      tf = window.currentTf;
    }
    if (!tf) tf = '1m';
    if (typeof getIntervalMs === 'function') {
      const ms = Number(getIntervalMs(tf));
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    if (typeof TimeNormalizer !== 'undefined' && TimeNormalizer.getIntervalMs) {
      const ms = Number(TimeNormalizer.getIntervalMs(tf));
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    return 60_000;
  }

  function rulerMinMove(slotId) {
    try {
      const state = slotState(resolveSlotId(slotId));
      const fmt = state?.priceSeries?.options?.()?.priceFormat;
      const mm = Number(fmt?.minMove);
      if (Number.isFinite(mm) && mm > 0) return mm;
    } catch { /* */ }
    return 0.1;
  }

  /**
   * Project semantic anchors → finite rectangle + tooltip.
   * Uses logicalToCoordinate / priceToCoordinate every frame (pan/zoom safe).
   * @param {{ hostId: string, anchorA: object, anchorB: object, preview?: boolean }|null} geo
   */
  function renderRuler(geo) {
    if (!geo || geo.hostId !== 'price') {
      hideAllRulerOverlays();
      return;
    }
    const slotId = resolveSlotId(geo.slotId);
    const state = slotState(slotId);
    if (!state?.charts?.price || !state?.priceSeries) {
      hideAllRulerOverlays();
      return;
    }
    Object.keys(_slots).forEach((id) => {
      if (resolveSlotId(id) !== slotId) hideRulerSlot(id);
    });
    const dom = ensureRulerDom(slotId);
    if (!dom) return;
    const { wrap, shade, tip } = dom;
    const chart = state.charts.price;
    const series = state.priceSeries;
    const a = geo.anchorA;
    const b = geo.anchorB;
    let x1;
    let x2;
    let y1;
    let y2;
    try {
      const ts = chart.timeScale();
      x1 = typeof ts.logicalToCoordinate === 'function'
        ? ts.logicalToCoordinate(a.logical)
        : null;
      x2 = typeof ts.logicalToCoordinate === 'function'
        ? ts.logicalToCoordinate(b.logical)
        : null;
      y1 = series.priceToCoordinate(a.price);
      y2 = series.priceToCoordinate(b.price);
    } catch {
      shade.style.display = 'none';
      tip.style.display = 'none';
      return;
    }
    if (x1 == null || x2 == null || y1 == null || y2 == null) {
      shade.style.display = 'none';
      tip.style.display = 'none';
      return;
    }

    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.max(Math.abs(x2 - x1), 2);
    const height = Math.max(Math.abs(y2 - y1), 2);

    shade.style.display = 'block';
    shade.style.left = `${left}px`;
    shade.style.top = `${top}px`;
    shade.style.width = `${width}px`;
    shade.style.height = `${height}px`;

    if (typeof RulerMetrics === 'undefined') {
      tip.style.display = 'none';
      return;
    }
    const metrics = RulerMetrics.compute(a, b, {
      intervalMs: rulerIntervalMs(slotId),
      minMove: rulerMinMove(slotId),
    });
    const lines = RulerMetrics.tooltipLines(metrics);
    tip.innerHTML = `<div>${lines.line1}</div><div>${lines.line2}</div>`;
    tip.style.display = 'block';

    const tipW = tip.offsetWidth || 140;
    const tipH = tip.offsetHeight || 40;
    // Centered directly below the finite selection box.
    let tipLeft = left + width / 2 - tipW / 2;
    let tipTop = top + height + 8;
    tipLeft = Math.max(4, Math.min(tipLeft, wrap.clientWidth - tipW - 4));
    if (tipTop + tipH > wrap.clientHeight - 4) {
      tipTop = Math.max(4, top - tipH - 8);
    }
    tip.style.left = `${tipLeft}px`;
    tip.style.top = `${Math.max(4, tipTop)}px`;
  }

  function refreshRulerOverlay() {
    if (typeof RulerController === 'undefined') return;
    renderRuler(RulerController.getGeometry());
  }

  // ─── Chapter 1 Drawing (Trendline) — project + paint only ─────────────────

  let _drawState = null;
  let _drawingGestureSlot = null;
  let _drawingFocusSlot = null;
  let _drawingKeysBound = false;
  let _rulerKeysBound = false;

  function drawState() {
    return _drawState || primaryState();
  }

  function priceWrapForState(state) {
    if (!state) return null;
    const id = state.slotId || PRIMARY;
    if (id === PRIMARY) return document.getElementById('price-wrap');
    const host = document.getElementById('price-chart-' + id);
    return host && host.closest ? host.closest('.chart-wrap') : null;
  }

  function priceHostForState(state) {
    if (!state) return null;
    const id = state.slotId || PRIMARY;
    return typeof document !== 'undefined'
      ? document.getElementById(id === PRIMARY ? 'price-chart' : ('price-chart-' + id))
      : null;
  }

  function slotStateOrPrimary(slotId) {
    const id = resolveSlotId(slotId);
    return slotState(id) || primaryState();
  }

  function ensureDrawingDom(state) {
    const wrap = priceWrapForState(state || drawState());
    if (!wrap) return null;
    const id = (state && state.slotId) || PRIMARY;
    const layerId = id === PRIMARY ? 'drawing-layer' : ('drawing-layer-' + id);
    let layer = wrap.querySelector('#' + layerId) || document.getElementById(layerId);
    if (!layer) {
      layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      layer.setAttribute('id', layerId);
      layer.setAttribute('class', 'drawing-layer');
      wrap.appendChild(layer);
    }
    return { wrap, layer };
  }

  /**
   * Locate t among sorted series keys. No clamp, no extrapolation.
   * exact | span {i0,i1,frac} | null (outside / unusable).
   */
  function bracketMarketTime(t, times) {
    if (!Number.isFinite(t) || !Array.isArray(times) || !times.length) return null;
    const n = times.length;
    const first = Number(times[0]);
    const last = Number(times[n - 1]);
    if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
    if (t < first || t > last) return null;
    let lo = 0;
    let hi = n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const tm = Number(times[mid]);
      if (!Number.isFinite(tm)) return null;
      if (tm === t) return { mode: 'exact', index: mid };
      if (tm < t) lo = mid + 1;
      else hi = mid - 1;
    }
    if (n === 1) return null;
    if (hi < 0 || lo >= n) return null;
    const t0 = Number(times[hi]);
    const t1 = Number(times[lo]);
    if (!Number.isFinite(t0) || !Number.isFinite(t1) || !(t1 > t0)) return null;
    return { mode: 'span', i0: hi, i1: lo, frac: (t - t0) / (t1 - t0) };
  }

  function seriesKeyTimes(state) {
    const bars = state && state._realCandles;
    if (!Array.isArray(bars) || !bars.length) return null;
    const times = new Array(bars.length);
    for (let i = 0; i < bars.length; i++) {
      const tm = Number(bars[i] && bars[i].time);
      if (!Number.isFinite(tm)) return null;
      times[i] = tm;
    }
    return times;
  }

  /** Real candle keys plus ADR-027 future whitespace keys (display strip only). */
  function projectionKeyTimes(state, t) {
    const real = seriesKeyTimes(state);
    if (!real) return null;
    const last = real[real.length - 1];
    if (!Number.isFinite(t) || t <= last) return real;
    let future = Array.isArray(state._futureTimes) ? state._futureTimes.slice() : [];
    const lastFuture = future.length ? Number(future[future.length - 1]) : last;
    if (!(Number.isFinite(lastFuture) && lastFuture >= t)
      && typeof DisplayTimeline !== 'undefined'
      && typeof DisplayTimeline.buildFutureTimes === 'function') {
      const tf = (state.slotId && typeof ChartSlot !== 'undefined' && ChartSlot.timeframe)
        ? (ChartSlot.timeframe(state.slotId) || '1m')
        : ((typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m');
      const extra = DisplayTimeline.buildFutureTimes({
        lastTimeSec: last,
        count: 64,
        tf,
      });
      future = extra;
    }
    if (!future.length) return real;
    return real.concat(future);
  }

  /** Market unix seconds → pixel x on the committed price time scale. Keys only. */
  function marketTimeToX(timeSec) {
    const state = drawState();
    if (!state?.charts?.price) return null;
    const t = Number(timeSec);
    if (!Number.isFinite(t)) return null;
    const times = projectionKeyTimes(state, t);
    if (!times) return null;
    const br = bracketMarketTime(t, times);
    if (!br) return null;
    const ts = state.charts.price.timeScale();
    if (!ts || typeof ts.timeToCoordinate !== 'function') return null;
    try {
      if (br.mode === 'exact') {
        const x = ts.timeToCoordinate(times[br.index]);
        return x != null && Number.isFinite(x) ? x : null;
      }
      const x0 = ts.timeToCoordinate(times[br.i0]);
      const x1 = ts.timeToCoordinate(times[br.i1]);
      if (x0 == null || x1 == null || !Number.isFinite(x0) || !Number.isFinite(x1)) return null;
      return x0 + (x1 - x0) * br.frac;
    } catch {
      return null;
    }
  }

  function projectAnchorToPx(anchor) {
    const state = drawState();
    if (!anchor || !state?.charts?.price || !state?.priceSeries) return null;
    const series = state.priceSeries;
    let x = null;
    let y = null;
    try {
      if (anchor.time != null) {
        x = marketTimeToX(anchor.time);
      } else if (anchor.logical != null) {
        x = state.charts.price.timeScale().logicalToCoordinate(anchor.logical);
      }
      y = series.priceToCoordinate(anchor.price);
    } catch {
      return null;
    }
    if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  function drawingVisibleNow(d, slotId) {
    const sid = slotId || PRIMARY;
    if (typeof DrawingController !== 'undefined' && typeof DrawingController.isHidden === 'function'
      && DrawingController.isHidden(sid)) {
      return false;
    }
    if (typeof DrawingController === 'undefined' || !DrawingController.isVisibleOnInterval) return true;
    const tf = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function' && ChartSlot.timeframe(sid))
      ? ChartSlot.timeframe(sid)
      : ((typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m');
    const style = (typeof ChartAdapter !== 'undefined' && ChartAdapter.getPriceStyle)
      ? ChartAdapter.getPriceStyle() : null;
    return DrawingController.isVisibleOnInterval(d && d.visibility, tf, style);
  }

  function renderDrawings(model, state) {
    const prev = _drawState;
    _drawState = state || primaryState();
    const dom = ensureDrawingDom(_drawState);
    if (!dom) {
      _drawState = prev;
      return;
    }
    const { wrap, layer } = dom;
    const w = wrap.clientWidth || 0;
    const h = wrap.clientHeight || 0;
    layer.setAttribute('width', String(w));
    layer.setAttribute('height', String(h));
    layer.setAttribute('viewBox', `0 0 ${w} ${h}`);
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    if (!model) {
      _drawState = prev;
      return;
    }

    const ns = 'http://www.w3.org/2000/svg';
    const stroke = (typeof ChartTheme !== 'undefined' && ChartTheme.trendlineDefault)
      ? ChartTheme.trendlineDefault
      : '#089981';

    function appendLine(a, b, selected, preview, drawing) {
      const p1 = projectAnchorToPx(a);
      const p2 = projectAnchorToPx(b);
      if (!p1 || !p2) return null;
      const st = drawing && drawing.style;
      const color = (st && st.color) || stroke;
      let width = Number(st && st.width);
      if (!Number.isFinite(width) || width <= 0) width = 2;
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(p1.x));
      line.setAttribute('y1', String(p1.y));
      line.setAttribute('x2', String(p2.x));
      line.setAttribute('y2', String(p2.y));
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', selected ? String(width + 0.5) : String(width));
      if (preview) line.setAttribute('stroke-dasharray', '6 4');
      line.setAttribute('stroke-linecap', 'round');
      layer.appendChild(line);
      return { p1, p2 };
    }

    function appendHandle(p, selected) {
      if (!p || !selected) return;
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', String(p.x));
      c.setAttribute('cy', String(p.y));
      c.setAttribute('r', '5');
      c.setAttribute('fill', '#fff');
      c.setAttribute('stroke', stroke);
      c.setAttribute('stroke-width', '2');
      layer.appendChild(c);
    }

    function dashFor(style) {
      if (style === 'dashed') return '6 4';
      if (style === 'dotted') return '2 3';
      return null;
    }

    function hexToRgba(hex, alpha) {
      const h = String(hex || '').replace('#', '');
      const n = h.length === 3
        ? h.split('').map((c) => c + c).join('')
        : h;
      const r = parseInt(n.slice(0, 2), 16);
      const g = parseInt(n.slice(2, 4), 16);
      const b = parseInt(n.slice(4, 6), 16);
      if (![r, g, b].every(Number.isFinite)) return `rgba(120,123,134,${alpha})`;
      return `rgba(${r},${g},${b},${alpha})`;
    }

    function appendFib(d, selected) {
      const a = d.anchors[0];
      const b = d.anchors[1];
      const p1 = projectAnchorToPx(a);
      const p2 = projectAnchorToPx(b);
      if (!p1 || !p2) return null;
      const st = d.style || (typeof DrawingController !== 'undefined' && DrawingController.defaultFibStyle
        ? DrawingController.defaultFibStyle() : null);
      if (!st) return { p1, p2 };
      const xL = Math.min(p1.x, p2.x);
      const xR = Math.max(p1.x, p2.x);
      let x0 = st.extendLeft ? 0 : xL;
      let x1 = st.extendRight ? w : xR;
      if (x1 < x0 + 2) x1 = x0 + 2;
      const levels = Array.isArray(st.levels) ? st.levels : [];
      const vis = levels.filter((lv) => lv.visible !== false && Number.isFinite(Number(lv.coeff)));
      vis.sort((u, v) => Number(u.coeff) - Number(v.coeff));
      const yOf = (coeff) => {
        const price = DrawingController.fibPrice(a.price, b.price, Number(coeff), !!st.reverse);
        const pt = projectAnchorToPx({ time: a.time, price });
        return pt ? pt.y : null;
      };
      if (st.fillBackground) {
        for (let i = 0; i < vis.length - 1; i++) {
          const lo = vis[i];
          const hi = vis[i + 1];
          if (!lo.fill && !hi.fill) continue;
          const yA = yOf(lo.coeff);
          const yB = yOf(hi.coeff);
          if (yA == null || yB == null) continue;
          const rect = document.createElementNS(ns, 'rect');
          rect.setAttribute('x', String(x0));
          rect.setAttribute('y', String(Math.min(yA, yB)));
          rect.setAttribute('width', String(x1 - x0));
          rect.setAttribute('height', String(Math.max(Math.abs(yB - yA), 1)));
          rect.setAttribute('fill', hexToRgba(lo.fillColor || lo.color, st.fillOpacity));
          rect.setAttribute('stroke', 'none');
          layer.appendChild(rect);
        }
      }
      for (let i = 0; i < vis.length; i++) {
        const lv = vis[i];
        const y = yOf(lv.coeff);
        if (y == null) continue;
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(x0));
        line.setAttribute('y1', String(y));
        line.setAttribute('x2', String(x1));
        line.setAttribute('y2', String(y));
        line.setAttribute('stroke', lv.color || '#787b86');
        line.setAttribute('stroke-width', String(lv.width || 1));
        const dash = dashFor(lv.style);
        if (dash) line.setAttribute('stroke-dasharray', dash);
        layer.appendChild(line);
        if (st.showCoeffs || st.showPrices) {
          const price = DrawingController.fibPrice(a.price, b.price, Number(lv.coeff), !!st.reverse);
          const pct = `${(Number(lv.coeff) * 100).toFixed(1)}%`;
          const priceTxt = Number.isFinite(price) ? String(Math.round(price * 10000) / 10000) : '';
          const label = [st.showCoeffs ? pct : null, st.showPrices ? priceTxt : null].filter(Boolean).join('  ');
          const text = document.createElementNS(ns, 'text');
          text.setAttribute('x', String(x1 - 4));
          text.setAttribute('y', String(y - 3));
          text.setAttribute('fill', lv.color || '#d1d4dc');
          text.setAttribute('font-size', '10');
          text.setAttribute('text-anchor', 'end');
          text.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, sans-serif');
          text.textContent = label;
          layer.appendChild(text);
        }
      }
      const trend = document.createElementNS(ns, 'line');
      trend.setAttribute('x1', String(p1.x));
      trend.setAttribute('y1', String(p1.y));
      trend.setAttribute('x2', String(p2.x));
      trend.setAttribute('y2', String(p2.y));
      trend.setAttribute('stroke', selected ? '#d1d4dc' : '#787b86');
      trend.setAttribute('stroke-width', selected ? '1.5' : '1');
      trend.setAttribute('stroke-dasharray', '4 3');
      layer.appendChild(trend);
      return { p1, p2 };
    }

    function priceY(price, timeHint) {
      const pt = projectAnchorToPx({ time: timeHint, price });
      return pt ? pt.y : null;
    }

    function timeToX(time) {
      return marketTimeToX(time);
    }

    function appendFrvp(d, selected, preview) {
      const a = d.anchors[0];
      const b = d.anchors[1];
      const tL = Math.min(a.time, b.time);
      const tR = Math.max(a.time, b.time);
      const xL = timeToX(tL);
      const xR = timeToX(tR);
      if (xL == null || xR == null) return null;
      const st = d.style || (typeof DrawingController !== 'undefined' && DrawingController.defaultFrvpStyle
        ? DrawingController.defaultFrvpStyle() : null);
      if (!st) {
        const mid = h / 2;
        return { p1: { x: Math.min(xL, xR), y: mid }, p2: { x: Math.max(xL, xR), y: mid } };
      }

      const left = Math.min(xL, xR);
      const right = Math.max(xL, xR);
      const vap = d.vap && d.vap.result;
      const status = d.vap && d.vap.status;
      const hasProfile = !preview
        && vap
        && Number(vap.pocIndex) >= 0
        && Array.isArray(vap.volume)
        && Number(vap.totalVolume) > 0;

      let yTop = 8;
      let yBot = h - 8;
      if (hasProfile) {
        const yHi = priceY(vap.high, tL);
        const yLo = priceY(vap.low, tL);
        if (yHi != null && yLo != null) {
          yTop = Math.min(yHi, yLo);
          yBot = Math.max(yHi, yLo);
        }
      }

      const boxFill = preview
        ? hexToRgba('#2962ff', 0.18)
        : hexToRgba(st.boxColor, st.boxOpacity);
      const band = document.createElementNS(ns, 'rect');
      band.setAttribute('x', String(left));
      band.setAttribute('y', String(yTop));
      band.setAttribute('width', String(Math.max(right - left, 1)));
      band.setAttribute('height', String(Math.max(yBot - yTop, 1)));
      band.setAttribute('fill', boxFill);
      band.setAttribute('stroke', selected ? '#d1d4dc' : 'none');
      band.setAttribute('stroke-width', selected ? '1' : '0');
      layer.appendChild(band);

      if (preview || !hasProfile) {
        const label = document.createElementNS(ns, 'text');
        label.setAttribute('x', String(left + 6));
        label.setAttribute('y', String(yTop + 14));
        label.setAttribute('fill', '#b2b5be');
        label.setAttribute('font-size', '11');
        label.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, sans-serif');
        if (preview) label.textContent = 'FRVP';
        else if (status === 'loading') label.textContent = 'Loading profile…';
        else if (status === 'error') label.textContent = `Profile error: ${d.vap.error || 'request failed'}`;
        else if (status === 'empty') label.textContent = 'No volume in range';
        else label.textContent = 'Waiting for profile…';
        layer.appendChild(label);
        const midY = (yTop + yBot) / 2;
        return { p1: { x: left, y: midY }, p2: { x: right, y: midY } };
      }

      const boxW = Math.max(right - left, 2);
      const maxFrac = (Number(st.histWidthPct) || 70) / 100;
      const xLineEnd = st.extendRight ? w : right;
      const vols = vap.volume;
      let maxV = 0;
      for (let i = 0; i < vols.length; i++) {
        if (vols[i] > maxV) maxV = vols[i];
      }
      if (st.showHistogram && maxV > 0) {
        for (let i = 0; i < vols.length; i++) {
          const yHi = priceY(vap.binHigh[i], tL);
          const yLo = priceY(vap.binLow[i], tL);
          if (yHi == null || yLo == null) continue;
          const barW = (vols[i] / maxV) * boxW * maxFrac;
          if (!(barW > 0)) continue;
          const xBar = st.placement === 'right' ? (right - barW) : left;
          const inVA = Number.isFinite(vap.val) && Number.isFinite(vap.vah)
            && vap.binLow[i] >= vap.val - 1e-12
            && vap.binHigh[i] <= vap.vah + 1e-12;
          const rect = document.createElementNS(ns, 'rect');
          rect.setAttribute('x', String(xBar));
          rect.setAttribute('y', String(Math.min(yHi, yLo)));
          rect.setAttribute('width', String(barW));
          rect.setAttribute('height', String(Math.max(Math.abs(yHi - yLo), 1)));
          rect.setAttribute('fill', hexToRgba(
            inVA ? st.vaHistColor : st.histColor,
            inVA ? st.vaHistOpacity : st.histOpacity,
          ));
          rect.setAttribute('stroke', 'none');
          layer.appendChild(rect);
        }
      }
      function hLine(price, color, widthPx, styleName, label) {
        const y = priceY(price, tL);
        if (y == null) return;
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(left));
        line.setAttribute('y1', String(y));
        line.setAttribute('x2', String(xLineEnd));
        line.setAttribute('y2', String(y));
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-width', String(widthPx || 1));
        const dash = dashFor(styleName);
        if (dash) line.setAttribute('stroke-dasharray', dash);
        layer.appendChild(line);
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', String(Math.min(xLineEnd, right) - 4));
        text.setAttribute('y', String(y - 2));
        text.setAttribute('fill', color);
        text.setAttribute('font-size', '10');
        text.setAttribute('text-anchor', 'end');
        text.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, sans-serif');
        text.textContent = label;
        layer.appendChild(text);
      }
      if (st.showVAH) hLine(vap.vah, st.vahColor, st.vahWidth, st.vahStyle, 'VAH');
      if (st.showVAL) hLine(vap.val, st.valColor, st.valWidth, st.valStyle, 'VAL');
      if (st.showPOC) hLine(vap.pocPrice, st.pocColor, st.pocWidth, st.pocStyle, 'POC');
      const midY = (yTop + yBot) / 2;
      return { p1: { x: left, y: midY }, p2: { x: right, y: midY } };
    }

    const drawings = Array.isArray(model.drawings) ? model.drawings : [];
    const visSlot = (_drawState && _drawState.slotId) || PRIMARY;
    for (let i = 0; i < drawings.length; i++) {
      const d = drawings[i];
      if (!d || !d.anchors || d.anchors.length < 2) continue;
      if (!drawingVisibleNow(d, visSlot)) continue;
      const selected = model.selectedId === d.id;
      let ends = null;
      if (d.type === 'fib_retracement') ends = appendFib(d, selected);
      else if (d.type === 'fixed_range_volume_profile') ends = appendFrvp(d, selected, false);
      else if (d.type === 'trendline') ends = appendLine(d.anchors[0], d.anchors[1], selected, false, d);
      if (ends) {
        appendHandle(ends.p1, selected);
        appendHandle(ends.p2, selected);
      }
    }
    if (model.draft && model.draft.a && model.draft.b) {
      const draftType = model.armedType;
      if (draftType === 'fib_retracement') {
        appendFib({
          anchors: [model.draft.a, model.draft.b],
          style: typeof DrawingController !== 'undefined' && DrawingController.defaultFibStyle
            ? DrawingController.defaultFibStyle() : null,
        }, false);
      } else if (draftType === 'fixed_range_volume_profile') {
        appendFrvp({
          anchors: [model.draft.a, model.draft.b],
          style: typeof DrawingController !== 'undefined' && DrawingController.defaultFrvpStyle
            ? DrawingController.defaultFrvpStyle() : null,
          vap: null,
        }, false, true);
      } else {
        appendLine(model.draft.a, model.draft.b, false, true);
      }
    }
    _drawState = prev;
  }

  function clearDrawingLayer(state) {
    const dom = ensureDrawingDom(state || primaryState());
    if (!dom) return;
    while (dom.layer.firstChild) dom.layer.removeChild(dom.layer.firstChild);
  }

  function paintSlotDrawings(state) {
    if (!state?.charts?.price) return;
    if (typeof DrawingController === 'undefined'
      || !Array.isArray(state._realCandles)
      || !state._realCandles.length) {
      clearDrawingLayer(state);
      return;
    }
    const id = state.slotId || PRIMARY;
    renderDrawings(DrawingController.getRenderModel(id), state);
  }

  function refreshDrawingOverlay() {
    const ids = Object.keys(_slots);
    if (!ids.length) {
      clearDrawingLayer(primaryState());
      return;
    }
    ids.forEach((id) => paintSlotDrawings(_slots[id]));
  }

  function hitTestDrawingAtClient(clientX, clientY, slotId) {
    if (typeof DrawingController === 'undefined') return null;
    const state = slotStateOrPrimary(slotId);
    const sid = (state && state.slotId) || PRIMARY;
    const host = priceHostForState(state);
    if (!host || !state?.charts?.price) return null;
    const prev = _drawState;
    _drawState = state;
    const rect = host.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const model = DrawingController.getRenderModel(sid);
    const drawings = model.drawings || [];
    let best = null;
    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      if (!d || !d.anchors || d.anchors.length < 2) continue;
      if (!drawingVisibleNow(d, sid)) continue;
      let p1 = projectAnchorToPx(d.anchors[0]);
      let p2 = projectAnchorToPx(d.anchors[1]);
      if (d.type === 'fixed_range_volume_profile') {
        if (d.style && d.style.drawingVisible === false) continue;
        const hostH = host.clientHeight || 0;
        let x1 = null;
        let x2 = null;
        x1 = marketTimeToX(d.anchors[0].time);
        x2 = marketTimeToX(d.anchors[1].time);
        if (x1 == null || x2 == null || !Number.isFinite(x1) || !Number.isFinite(x2)) continue;
        const vap = d.vap && d.vap.result;
        let yMid = hostH / 2;
        if (vap && Number.isFinite(vap.low) && Number.isFinite(vap.high) && state.priceSeries) {
          const yA = state.priceSeries.priceToCoordinate(vap.high);
          const yB = state.priceSeries.priceToCoordinate(vap.low);
          if (Number.isFinite(yA) && Number.isFinite(yB)) yMid = (yA + yB) / 2;
        }
        p1 = { x: x1, y: yMid };
        p2 = { x: x2, y: yMid };
      }
      if (!p1 || !p2) continue;
      const distA = Math.hypot(px - p1.x, py - p1.y);
      const distB = Math.hypot(px - p2.x, py - p2.y);
      let distBody = DrawingController.pointToSegmentDistance(px, py, p1.x, p1.y, p2.x, p2.y);
      if (d.type === 'fib_retracement' && d.style && typeof DrawingController.fibPrice === 'function') {
        const st = d.style;
        const vis = (st.levels || []).filter((lv) => lv.visible !== false);
        const xL = Math.min(p1.x, p2.x);
        const xR = Math.max(p1.x, p2.x);
        const x0 = st.extendLeft ? 0 : xL;
        const x1 = st.extendRight ? (host.clientWidth || xR) : xR;
        if (px >= x0 - 4 && px <= x1 + 4) {
          for (let j = 0; j < vis.length; j++) {
            const price = DrawingController.fibPrice(d.anchors[0].price, d.anchors[1].price, Number(vis[j].coeff), !!st.reverse);
            const pt = projectAnchorToPx({ time: d.anchors[0].time, price });
            if (!pt) continue;
            distBody = Math.min(distBody, Math.abs(py - pt.y));
          }
        }
      }
      if (d.type === 'fixed_range_volume_profile' && typeof DrawingController.pointToRectDistance === 'function') {
        distBody = DrawingController.pointToRectDistance(px, py, p1.x, p1.y, p2.x, p2.y);
      }
      const mode = DrawingController.classifyHit(distA, distB, distBody);
      if (mode) {
        best = { drawingId: d.id, mode };
        break;
      }
    }
    _drawState = prev;
    return best;
  }

  function applyDrawingHoverCursor(clientX, clientY, slotId) {
    const state = slotStateOrPrimary(slotId);
    const sid = (state && state.slotId) || PRIMARY;
    const host = priceHostForState(state);
    if (!host) return;
    if (typeof DrawingController !== 'undefined' && DrawingController.isArmed(sid)) {
      host.style.cursor = 'crosshair';
      return;
    }
    if (typeof DrawingController !== 'undefined' && DrawingController.getToolState(sid).drag) {
      host.style.cursor = 'grabbing';
      return;
    }
    const hit = (typeof DrawingController !== 'undefined')
      ? hitTestDrawingAtClient(clientX, clientY, sid)
      : null;
    host.style.cursor = hit ? 'grab' : '';
  }

  function setDrawingCursor(active) {
    Object.keys(_slots).forEach((id) => {
      const st = _slots[id];
      const wrap = priceWrapForState(st);
      const host = priceHostForState(st);
      if (wrap) wrap.classList.toggle('drawing-armed', !!active);
      if (host && active) host.style.cursor = 'crosshair';
      if (!active && host && (typeof RulerController === 'undefined' || !RulerController.isActive())) {
        host.style.cursor = '';
      }
    });
    const wrap = document.getElementById('price-wrap');
    if (wrap && !_slots[PRIMARY]) wrap.classList.toggle('drawing-armed', !!active);
    if (typeof ToolbarController !== 'undefined' && ToolbarController.setTrendlineActive) {
      const t = typeof DrawingController !== 'undefined' ? DrawingController.getToolState(PRIMARY) : null;
      ToolbarController.setTrendlineActive(!!active && t && t.armedType === 'trendline');
    }
    if (typeof ToolbarController !== 'undefined' && ToolbarController.setFibActive) {
      const t = typeof DrawingController !== 'undefined' ? DrawingController.getToolState(PRIMARY) : null;
      ToolbarController.setFibActive(!!active && t && t.armedType === 'fib_retracement');
    }
    if (typeof ToolbarController !== 'undefined' && ToolbarController.setFrvpActive) {
      const t = typeof DrawingController !== 'undefined' ? DrawingController.getToolState(PRIMARY) : null;
      ToolbarController.setFrvpActive(!!active && t && t.armedType === 'fixed_range_volume_profile');
    }
  }

  const _frvpInflight = new Map();

  function frvpRequestKey(drawing, tf, intervalMs) {
    const range = DrawingController.frvpRangeMs(drawing.anchors, intervalMs);
    if (!range) return null;
    const st = drawing.style || DrawingController.defaultFrvpStyle();
    return [
      tf,
      range.rangeStartMs,
      range.rangeEndMs,
      st.extendRight ? 'ext' : 'fixed',
      st.rowSize,
      st.vaPercent,
    ].join('|');
  }

  function refreshFrvpProfile(slotId, drawingId) {
    if (typeof DrawingController === 'undefined' || typeof API === 'undefined' || !API.fetchVAP) return;
    const d = DrawingController.get(slotId, drawingId);
    if (!d || d.type !== 'fixed_range_volume_profile') return;
    const tf = (typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m';
    const intervalMs = rulerIntervalMs();
    const key = frvpRequestKey(d, tf, intervalMs);
    if (!key) return;
    if (d.vap && d.vap.key === key && (d.vap.status === 'ready' || d.vap.status === 'empty' || d.vap.status === 'loading')) {
      return;
    }
    const range = DrawingController.frvpRangeMs(d.anchors, intervalMs);
    const asOfMs = Date.now();
    let rangeEndMs = range.rangeEndMs;
    if (d.style && d.style.extendRight) rangeEndMs = Math.max(rangeEndMs, asOfMs);
    DrawingController.setVap(slotId, drawingId, { status: 'loading', key, result: d.vap && d.vap.result, error: null });
    const seq = `${slotId}:${drawingId}:${key}`;
    _frvpInflight.set(drawingId, seq);
    API.fetchVAP({
      tf,
      rangeStartMs: range.rangeStartMs,
      rangeEndMs,
      asOfMs,
      rows: d.style.rowSize,
      binning: 'linear',
      vaPercent: d.style.vaPercent,
    }).then((result) => {
      if (_frvpInflight.get(drawingId) !== seq) return;
      const empty = !result || !(Number(result.totalVolume) > 0) || Number(result.pocIndex) < 0;
      DrawingController.setVap(slotId, drawingId, {
        status: empty ? 'empty' : 'ready',
        key,
        result: result || null,
        error: null,
      });
    }).catch((err) => {
      if (_frvpInflight.get(drawingId) !== seq) return;
      DrawingController.setVap(slotId, drawingId, {
        status: 'error',
        key,
        result: null,
        error: err && err.message ? err.message : String(err),
      });
    });
  }

  const _trendDialogSnap = new Map();

  function placeDrawingSettingsPanel(panel) {
    if (typeof DrawingObjectChrome !== 'undefined' && typeof DrawingObjectChrome.placeDialog === 'function') {
      DrawingObjectChrome.placeDialog(panel);
      return;
    }
    if (!panel) return;
    panel.style.position = 'fixed';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.zIndex = '21000';
    panel.hidden = false;
    const w = panel.offsetWidth || 320;
    const h = panel.offsetHeight || 280;
    panel.style.left = `${Math.max(8, Math.round((window.innerWidth - w) / 2))}px`;
    panel.style.top = `${Math.max(8, Math.round((window.innerHeight - h) / 2))}px`;
  }

  function openTrendSettings(slotId, drawingId) {
    const panel = document.getElementById('trend-settings');
    if (!panel || typeof DrawingController === 'undefined') return;
    const d = DrawingController.get(slotId, drawingId);
    if (!d || d.type !== 'trendline') {
      panel.hidden = true;
      return;
    }
    closeFibSettings();
    closeFrvpSettings();
    const st = DrawingController.cloneTrendStyle
      ? DrawingController.cloneTrendStyle(d.style)
      : (d.style || { color: '#089981', width: 2 });
    _trendDialogSnap.set(drawingId, {
      style: st,
      visibility: DrawingController.cloneVisibility(d.visibility),
    });
    panel.hidden = false;
    panel.dataset.drawingId = drawingId;
    panel.dataset.slotId = slotId;
    const hex = /^#[0-9a-fA-F]{6}$/.test(st.color) ? st.color : '#089981';
    panel.innerHTML = `
      <div class="tv-dlg-title">
        <span class="indicator-settings-menu__drag-handle">Trend Line</span>
        <button type="button" class="tv-dlg-x" id="trend-x">×</button>
      </div>
      <div class="fib-tabs">
        <button type="button" class="fib-tab is-on" data-tab="style">Style</button>
        <button type="button" class="fib-tab" data-tab="visibility">Visibility</button>
      </div>
      <div data-pane="style">
        <div class="setting-row"><label>Color</label>
          <input type="color" data-trend="color" value="${hex}"/></div>
        <div class="setting-row"><label>Width</label>
          <input type="number" min="1" max="4" data-trend="width" value="${st.width}"/></div>
      </div>
      <div data-pane="visibility" hidden>${visPaneHtml(d.visibility)}</div>
      <div class="tv-dlg-footer">
        <span></span>
        <div class="tv-dlg-footer-right">
          <button type="button" id="trend-cancel">Cancel</button>
          <button type="button" id="trend-ok" class="tv-dlg-ok">Ok</button>
        </div>
      </div>`;
    panel.querySelectorAll('.fib-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        panel.querySelectorAll('.fib-tab').forEach((b) => b.classList.toggle('is-on', b === btn));
        panel.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== tab; });
      });
    });
    panel.querySelectorAll('[data-trend]').forEach((el) => {
      const ev = el.type === 'color' ? 'input' : 'change';
      el.addEventListener(ev, () => {
        const key = el.getAttribute('data-trend');
        DrawingController.updateStyle(slotId, drawingId, {
          [key]: key === 'width' ? Number(el.value) : el.value,
        });
      });
    });
    bindVisibilityPane(panel.querySelector('[data-pane="visibility"]'), slotId, drawingId);
    const discard = () => {
      const snap = _trendDialogSnap.get(drawingId);
      if (snap && typeof DrawingController.restoreAppearance === 'function') {
        DrawingController.restoreAppearance(slotId, drawingId, snap);
      }
      _trendDialogSnap.delete(drawingId);
      closeTrendSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    };
    const commit = () => {
      _trendDialogSnap.delete(drawingId);
      closeTrendSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    };
    panel.querySelector('#trend-x')?.addEventListener('click', discard);
    panel.querySelector('#trend-cancel')?.addEventListener('click', discard);
    panel.querySelector('#trend-ok')?.addEventListener('click', commit);
    placeDrawingSettingsPanel(panel);
    if (typeof FloatingMenu !== 'undefined' && typeof FloatingMenu.initDrag === 'function') {
      panel._dragBound = false;
      FloatingMenu.initDrag(panel);
    }
    if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogOpened();
  }

  function closeTrendSettings() {
    const panel = document.getElementById('trend-settings');
    if (panel) {
      panel.hidden = true;
      delete panel.dataset.drawingId;
    }
  }

  const _fibDialogSnap = new Map();

  function openFibSettings(slotId, drawingId) {
    const panel = document.getElementById('fib-settings');
    if (!panel || typeof DrawingController === 'undefined') return;
    const d = DrawingController.get(slotId, drawingId);
    if (!d || d.type !== 'fib_retracement') {
      panel.hidden = true;
      return;
    }
    closeTrendSettings();
    closeFrvpSettings();
    _fibDialogSnap.set(drawingId, {
      style: DrawingController.cloneFibStyle(d.style),
      visibility: DrawingController.cloneVisibility(d.visibility),
    });
    panel.hidden = false;
    panel.dataset.drawingId = drawingId;
    panel.dataset.slotId = slotId;
    renderFibSettingsForm(panel, slotId, d);
    placeDrawingSettingsPanel(panel);
    if (typeof FloatingMenu !== 'undefined' && typeof FloatingMenu.initDrag === 'function') {
      panel._dragBound = false;
      FloatingMenu.initDrag(panel);
    }
    if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogOpened();
  }

  function closeFibSettings() {
    const panel = document.getElementById('fib-settings');
    if (panel) {
      panel.hidden = true;
      delete panel.dataset.drawingId;
    }
  }

  function visPaneHtml(vis) {
    const v = DrawingController.cloneVisibility(vis);
    const row = (cat, label, hasRange) => {
      const spec = v[cat];
      const lim = DrawingController.VIS_LIMITS[cat];
      const range = hasRange && lim ? `
        <input type="number" min="${lim.min}" max="${lim.max}" data-vis-min="${cat}" value="${spec.min}"/>
        <input type="range" class="vis-slider" min="${lim.min}" max="${lim.max}" data-vis-smin="${cat}" value="${spec.min}"/>
        <input type="range" class="vis-slider" min="${lim.min}" max="${lim.max}" data-vis-smax="${cat}" value="${spec.max}"/>
        <input type="number" min="${lim.min}" max="${lim.max}" data-vis-max="${cat}" value="${spec.max}"/>`
        : '<span class="vis-empty"></span>';
      return `<div class="vis-row" data-cat="${cat}">
        <label class="vis-cat"><input type="checkbox" data-vis-on="${cat}" ${spec.enabled ? 'checked' : ''}/> ${label}</label>
        ${range}
      </div>`;
    };
    return `
      ${row('ticks', 'Ticks', false)}
      ${row('seconds', 'Seconds', true)}
      ${row('minutes', 'Minutes', true)}
      ${row('hours', 'Hours', true)}
      ${row('days', 'Days', true)}
      ${row('weeks', 'Weeks', true)}
      ${row('months', 'Months', true)}
      ${row('ranges', 'Ranges', false)}
      <div class="vis-presets">
        <button type="button" data-vis-preset="current">Current interval only</button>
        <button type="button" data-vis-preset="current_and_above">Current interval and above</button>
        <button type="button" data-vis-preset="current_and_below">Current interval and below</button>
        <button type="button" data-vis-preset="all">All intervals</button>
      </div>`;
  }

  function bindVisibilityPane(root, slotId, drawingId) {
    const owner = (typeof DrawingController.sourceSlot === 'function')
      ? DrawingController.sourceSlot(slotId)
      : slotId;
    const tf = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function' && ChartSlot.timeframe(owner))
      ? ChartSlot.timeframe(owner)
      : ((typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m');
    const style = ChartAdapter.getPriceStyle ? ChartAdapter.getPriceStyle() : null;
    const read = () => DrawingController.get(slotId, drawingId).visibility;
    const write = (next) => DrawingController.updateVisibility(slotId, drawingId, next);
    root.querySelectorAll('[data-vis-on]').forEach((el) => {
      el.addEventListener('change', () => {
        const vis = DrawingController.cloneVisibility(read());
        vis[el.getAttribute('data-vis-on')].enabled = el.checked;
        write(vis);
      });
    });
    const syncNum = (attr, key) => {
      root.querySelectorAll(`[${attr}]`).forEach((el) => {
        el.addEventListener('change', () => {
          const cat = el.getAttribute(attr);
          const vis = DrawingController.cloneVisibility(read());
          vis[cat][key] = Number(el.value);
          write(vis);
          const d = DrawingController.get(slotId, drawingId);
          const pane = root.closest('[data-pane="visibility"]') || root;
          pane.innerHTML = visPaneHtml(d.visibility);
          bindVisibilityPane(pane, slotId, drawingId);
        });
      });
    };
    syncNum('data-vis-min', 'min');
    syncNum('data-vis-max', 'max');
    syncNum('data-vis-smin', 'min');
    syncNum('data-vis-smax', 'max');
    root.querySelectorAll('[data-vis-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vis = DrawingController.applyVisibilityPreset(read(), tf, btn.getAttribute('data-vis-preset'), style);
        write(vis);
        const pane = root.closest('[data-pane="visibility"]') || root;
        pane.innerHTML = visPaneHtml(vis);
        bindVisibilityPane(pane, slotId, drawingId);
      });
    });
  }

  const _frvpDialogSnap = new Map();

  function openFrvpSettings(slotId, drawingId) {
    const panel = document.getElementById('frvp-settings');
    if (!panel || typeof DrawingController === 'undefined') return;
    const d = DrawingController.get(slotId, drawingId);
    if (!d || d.type !== 'fixed_range_volume_profile') {
      panel.hidden = true;
      return;
    }
    closeTrendSettings();
    closeFibSettings();
    _frvpDialogSnap.set(drawingId, {
      style: DrawingController.cloneFrvpStyle(d.style),
      visibility: DrawingController.cloneVisibility(d.visibility),
      t1: d.anchors[0].time,
      t2: d.anchors[1].time,
    });
    panel.hidden = false;
    panel.dataset.drawingId = drawingId;
    panel.dataset.slotId = slotId;
    renderFrvpSettingsForm(panel, slotId, d);
    placeDrawingSettingsPanel(panel);
    if (typeof FloatingMenu !== 'undefined' && typeof FloatingMenu.initDrag === 'function') {
      panel._dragBound = false;
      FloatingMenu.initDrag(panel);
    }
    if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogOpened();
  }

  function closeFrvpSettings() {
    const panel = document.getElementById('frvp-settings');
    if (panel) {
      panel.hidden = true;
      delete panel.dataset.drawingId;
    }
  }

  function renderFrvpSettingsForm(panel, slotId, drawing) {
    const st = drawing.style || DrawingController.defaultFrvpStyle();
    const hex = (c, fb) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : fb);
    const lineSel = (key, cur) => `
      <select data-frvp="${key}">
        <option value="solid" ${cur === 'solid' ? 'selected' : ''}>solid</option>
        <option value="dashed" ${cur === 'dashed' ? 'selected' : ''}>dashed</option>
        <option value="dotted" ${cur === 'dotted' ? 'selected' : ''}>dotted</option>
      </select>`;
    panel.innerHTML = `
      <div class="tv-dlg-title">
        <span class="indicator-settings-menu__drag-handle">FRVP</span>
        <button type="button" class="tv-dlg-x" id="frvp-x" aria-label="Close">×</button>
      </div>
      <div class="fib-tabs tv-dlg-tabs">
        <button type="button" class="fib-tab is-on" data-tab="inputs">Inputs</button>
        <button type="button" class="fib-tab" data-tab="style">Style</button>
        <button type="button" class="fib-tab" data-tab="coordinates">Coordinates</button>
        <button type="button" class="fib-tab" data-tab="visibility">Visibility</button>
      </div>
      <div data-pane="inputs">
        <div class="setting-row"><label>Rows Layout</label>
          <select disabled title="Ticks Per Row requires VAP v2">
            <option selected>Number of Rows</option>
            <option>Ticks Per Row</option>
          </select>
        </div>
        <div class="setting-row"><label>Row Size</label>
          <input type="number" min="2" max="200" data-frvp="rowSize" value="${st.rowSize}"/>
        </div>
        <div class="setting-row"><label>Volume</label>
          <select disabled title="Up/Down and Delta require VAP v2">
            <option selected>Total</option>
            <option>Up/Down</option>
            <option>Delta</option>
          </select>
        </div>
        <div class="setting-row"><label>Value Area Volume</label>
          <input type="number" min="1" max="100" step="1" data-frvp="vaPercent" value="${st.vaPercent}"/>
        </div>
        <label class="menu-row"><input type="checkbox" data-frvp="extendRight" ${st.extendRight ? 'checked' : ''}/> Extend Right</label>
        <p class="frvp-note">Volume is estimated BaseVolume (uniform candle-range allocation). Not trade-level VAP.</p>
      </div>
      <div data-pane="style" hidden>
        <label class="menu-row"><input type="checkbox" data-frvp="showHistogram" ${st.showHistogram ? 'checked' : ''}/> Histogram</label>
        <div class="setting-row"><label>Width (% of the box)</label>
          <input type="number" min="1" max="100" data-frvp="histWidthPct" value="${st.histWidthPct}"/>
        </div>
        <div class="setting-row"><label>Placement</label>
          <select data-frvp="placement">
            <option value="left" ${st.placement === 'left' ? 'selected' : ''}>Left</option>
            <option value="right" ${st.placement === 'right' ? 'selected' : ''}>Right</option>
          </select>
        </div>
        <div class="setting-row"><label>Volume</label>
          <input type="color" data-frvp="histColor" value="${hex(st.histColor, '#26a69a')}"/>
          <input type="range" min="0" max="1" step="0.01" data-frvp="histOpacity" value="${st.histOpacity}"/>
        </div>
        <div class="setting-row"><label>Value Area</label>
          <input type="color" data-frvp="vaHistColor" value="${hex(st.vaHistColor, '#81c784')}"/>
          <input type="range" min="0" max="1" step="0.01" data-frvp="vaHistOpacity" value="${st.vaHistOpacity}"/>
        </div>
        <div class="setting-row"><label>Histogram Box</label>
          <input type="color" data-frvp="boxColor" value="${hex(st.boxColor, '#2962ff')}"/>
          <input type="range" min="0" max="1" step="0.01" data-frvp="boxOpacity" value="${st.boxOpacity}"/>
        </div>
        <label class="menu-row"><input type="checkbox" data-frvp="showPOC" ${st.showPOC ? 'checked' : ''}/> POC</label>
        <div class="setting-row"><label>POC</label>
          <input type="color" data-frvp="pocColor" value="${hex(st.pocColor, '#d1d4dc')}"/>
          <input type="number" min="1" max="4" data-frvp="pocWidth" value="${st.pocWidth}"/>
          ${lineSel('pocStyle', st.pocStyle)}
        </div>
        <label class="menu-row"><input type="checkbox" data-frvp="showVAH" ${st.showVAH ? 'checked' : ''}/> VAH</label>
        <div class="setting-row"><label>VAH</label>
          <input type="color" data-frvp="vahColor" value="${hex(st.vahColor, '#089981')}"/>
          <input type="number" min="1" max="4" data-frvp="vahWidth" value="${st.vahWidth}"/>
          ${lineSel('vahStyle', st.vahStyle)}
        </div>
        <label class="menu-row"><input type="checkbox" data-frvp="showVAL" ${st.showVAL ? 'checked' : ''}/> VAL</label>
        <div class="setting-row"><label>VAL</label>
          <input type="color" data-frvp="valColor" value="${hex(st.valColor, '#26a69a')}"/>
          <input type="number" min="1" max="4" data-frvp="valWidth" value="${st.valWidth}"/>
          ${lineSel('valStyle', st.valStyle)}
        </div>
      </div>
      <div data-pane="coordinates" hidden>
        <div class="setting-row"><label>Point #1 (bar)</label>
          <input type="number" data-frvp-time="t1" value="${drawing.anchors[0].time}"/>
        </div>
        <div class="setting-row"><label>Point #2 (bar)</label>
          <input type="number" data-frvp-time="t2" value="${drawing.anchors[1].time}"/>
        </div>
      </div>
      <div data-pane="visibility" hidden>
        ${visPaneHtml(drawing.visibility)}
      </div>
      <div class="tv-dlg-footer">
        <select id="frvp-template" disabled title="Templates require persistence">
          <option>Template</option>
        </select>
        <div class="tv-dlg-footer-right">
          <button type="button" id="frvp-cancel">Cancel</button>
          <button type="button" id="frvp-ok" class="tv-dlg-ok">Ok</button>
        </div>
      </div>`;

    const applyPatch = (patch) => {
      DrawingController.updateStyle(slotId, drawing.id, patch);
    };

    panel.querySelectorAll('.fib-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        panel.querySelectorAll('.fib-tab').forEach((b) => b.classList.toggle('is-on', b === btn));
        panel.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== tab; });
      });
    });
    panel.querySelectorAll('[data-frvp]').forEach((el) => {
      const ev = el.type === 'range' || el.type === 'color' ? 'input' : 'change';
      el.addEventListener(ev, () => {
        const key = el.getAttribute('data-frvp');
        if (el.type === 'checkbox') applyPatch({ [key]: el.checked });
        else if (key === 'placement' || key === 'pocStyle' || key === 'vahStyle' || key === 'valStyle'
          || key.endsWith('Color')) applyPatch({ [key]: el.value });
        else applyPatch({ [key]: Number(el.value) });
      });
    });
    bindVisibilityPane(panel.querySelector('[data-pane="visibility"]'), slotId, drawing.id);
    panel.querySelectorAll('[data-frvp-time]').forEach((el) => {
      el.addEventListener('change', () => {
        const t1 = Number(panel.querySelector('[data-frvp-time="t1"]').value);
        const t2 = Number(panel.querySelector('[data-frvp-time="t2"]').value);
        DrawingController.updateTimes(slotId, drawing.id, t1, t2);
      });
    });
    const discard = () => {
      const snap = _frvpDialogSnap.get(drawing.id);
      if (snap) {
        DrawingController.updateStyle(slotId, drawing.id, snap.style);
        if (snap.visibility) DrawingController.updateVisibility(slotId, drawing.id, snap.visibility);
        DrawingController.updateTimes(slotId, drawing.id, snap.t1, snap.t2);
        _frvpDialogSnap.delete(drawing.id);
      }
      closeFrvpSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    };
    panel.querySelector('#frvp-cancel')?.addEventListener('click', discard);
    panel.querySelector('#frvp-x')?.addEventListener('click', discard);
    panel.querySelector('#frvp-ok')?.addEventListener('click', () => {
      _frvpDialogSnap.delete(drawing.id);
      closeFrvpSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    });
  }

  function discardDrawingDialogs() {
    const trend = document.getElementById('trend-settings');
    if (trend && !trend.hidden) {
      const id = trend.dataset.drawingId;
      const sid = trend.dataset.slotId || PRIMARY;
      const snap = id && _trendDialogSnap.get(id);
      if (snap && typeof DrawingController !== 'undefined' && DrawingController.restoreAppearance) {
        DrawingController.restoreAppearance(sid, id, snap);
      }
      if (id) _trendDialogSnap.delete(id);
      closeTrendSettings();
    }
    const fib = document.getElementById('fib-settings');
    if (fib && !fib.hidden) {
      const id = fib.dataset.drawingId;
      const sid = fib.dataset.slotId || PRIMARY;
      const snap = id && _fibDialogSnap.get(id);
      if (snap && typeof DrawingController !== 'undefined' && DrawingController.restoreAppearance) {
        DrawingController.restoreAppearance(sid, id, snap);
      }
      if (id) _fibDialogSnap.delete(id);
      closeFibSettings();
    }
    const frvp = document.getElementById('frvp-settings');
    if (frvp && !frvp.hidden) {
      const id = frvp.dataset.drawingId;
      const sid = frvp.dataset.slotId || PRIMARY;
      const snap = id && _frvpDialogSnap.get(id);
      if (snap && typeof DrawingController !== 'undefined' && DrawingController.restoreAppearance) {
        DrawingController.restoreAppearance(sid, id, snap);
      }
      if (id) _frvpDialogSnap.delete(id);
      closeFrvpSettings();
    }
    if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
  }

  function drawingSettingsOpen() {
    const ids = ['trend-settings', 'fib-settings', 'frvp-settings'];
    return ids.some((id) => {
      const el = document.getElementById(id);
      return el && !el.hidden;
    });
  }

  function renderFibSettingsForm(panel, slotId, drawing) {
    const st = drawing.style || DrawingController.defaultFibStyle();
    const chk = (id, on) => `<label class="menu-row"><input type="checkbox" data-fib="${id}" ${on ? 'checked' : ''}/> ${id}</label>`;
    const levelRows = (st.levels || []).map((lv, i) => `
      <div class="fib-level-row" data-i="${i}">
        <input type="checkbox" data-k="visible" ${lv.visible ? 'checked' : ''} title="Visible"/>
        <input type="number" step="0.001" data-k="coeff" value="${lv.coeff}" title="Level"/>
        <input type="color" data-k="color" value="${/^#[0-9a-fA-F]{6}$/.test(lv.color) ? lv.color : '#787b86'}" title="Color"/>
        <input type="number" min="1" max="4" data-k="width" value="${lv.width || 1}" title="Width"/>
        <select data-k="style" title="Style">
          <option value="solid" ${lv.style === 'solid' ? 'selected' : ''}>solid</option>
          <option value="dashed" ${lv.style === 'dashed' ? 'selected' : ''}>dash</option>
          <option value="dotted" ${lv.style === 'dotted' ? 'selected' : ''}>dot</option>
        </select>
        <input type="checkbox" data-k="fill" ${lv.fill ? 'checked' : ''} title="Fill below"/>
        <button type="button" data-remove="${i}" title="Remove">×</button>
      </div>`).join('');
    panel.innerHTML = `
      <div class="indicator-settings-menu__drag-handle">Fibonacci</div>
      <div class="fib-tabs">
        <button type="button" class="fib-tab is-on" data-tab="inputs">Inputs</button>
        <button type="button" class="fib-tab" data-tab="style">Style</button>
        <button type="button" class="fib-tab" data-tab="visibility">Visibility</button>
      </div>
      <div data-pane="inputs">
        ${chk('reverse', st.reverse)}
        ${chk('extendLeft', st.extendLeft)}
        ${chk('extendRight', st.extendRight)}
        ${chk('showCoeffs', st.showCoeffs)}
        ${chk('showPrices', st.showPrices)}
        <div class="setting-row"><label>Levels</label>${levelRows}
          <button type="button" id="fib-add-level">+ Level</button>
        </div>
      </div>
      <div data-pane="style" hidden>
        ${chk('fillBackground', st.fillBackground)}
        <div class="setting-row"><label>Fill opacity</label>
          <input type="range" min="0" max="1" step="0.01" data-fib="fillOpacity" value="${st.fillOpacity}"/>
        </div>
      </div>
      <div data-pane="visibility" hidden>
        ${visPaneHtml(drawing.visibility)}
      </div>
      <div class="fib-actions">
        <button type="button" id="fib-reset">Reset defaults</button>
        <button type="button" id="fib-cancel">Cancel</button>
        <button type="button" id="fib-ok" class="tv-dlg-ok">Ok</button>
      </div>`;

    const applyPatch = (patch) => {
      DrawingController.updateStyle(slotId, drawing.id, patch);
      const next = DrawingController.get(slotId, drawing.id);
      if (next) renderFibSettingsForm(panel, slotId, next);
    };

    panel.querySelectorAll('.fib-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        panel.querySelectorAll('.fib-tab').forEach((b) => b.classList.toggle('is-on', b === btn));
        panel.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== tab; });
      });
    });
    bindVisibilityPane(panel.querySelector('[data-pane="visibility"]'), slotId, drawing.id);
    panel.querySelectorAll('[data-fib]').forEach((el) => {
      el.addEventListener('change', () => {
        const key = el.getAttribute('data-fib');
        if (el.type === 'checkbox') applyPatch({ [key]: el.checked });
        else applyPatch({ [key]: Number(el.value) });
      });
    });
    panel.querySelectorAll('.fib-level-row').forEach((row) => {
      const i = Number(row.getAttribute('data-i'));
      row.querySelectorAll('[data-k]').forEach((el) => {
        el.addEventListener('change', () => {
          const levels = (DrawingController.get(slotId, drawing.id).style.levels || []).map((l) => ({ ...l }));
          const k = el.getAttribute('data-k');
          if (el.type === 'checkbox') levels[i][k] = el.checked;
          else if (k === 'coeff' || k === 'width') levels[i][k] = Number(el.value);
          else levels[i][k] = el.value;
          if (k === 'color') levels[i].fillColor = el.value;
          applyPatch({ levels });
        });
      });
      const rm = row.querySelector('[data-remove]');
      if (rm) rm.addEventListener('click', () => {
        const levels = (DrawingController.get(slotId, drawing.id).style.levels || []).filter((_, idx) => idx !== i);
        applyPatch({ levels });
      });
    });
    panel.querySelector('#fib-add-level')?.addEventListener('click', () => {
      const levels = (DrawingController.get(slotId, drawing.id).style.levels || []).map((l) => ({ ...l }));
      levels.push({ coeff: 1.272, visible: true, color: '#26a69a', width: 1, style: 'solid', fill: false, fillColor: '#26a69a' });
      applyPatch({ levels });
    });
    panel.querySelector('#fib-reset')?.addEventListener('click', () => {
      DrawingController.resetStyle(slotId, drawing.id);
      const next = DrawingController.get(slotId, drawing.id);
      if (next) renderFibSettingsForm(panel, slotId, next);
    });
    const discardFib = () => {
      const snap = _fibDialogSnap.get(drawing.id);
      if (snap && typeof DrawingController.restoreAppearance === 'function') {
        DrawingController.restoreAppearance(slotId, drawing.id, snap);
      }
      _fibDialogSnap.delete(drawing.id);
      closeFibSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    };
    panel.querySelector('#fib-cancel')?.addEventListener('click', discardFib);
    panel.querySelector('#fib-ok')?.addEventListener('click', () => {
      _fibDialogSnap.delete(drawing.id);
      closeFibSettings();
      if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.onDialogClosed();
    });
  }

  function ensureSlotArmed(slotId) {
    if (typeof DrawingController === 'undefined') return;
    const sid = resolveSlotId(slotId);
    if (sid === PRIMARY) return;
    const src = DrawingController.getToolState(PRIMARY);
    if (!src || !src.armedType || !DrawingController.isArmed(PRIMARY)) return;
    if (DrawingController.getToolState(sid).tool === 'idle') {
      DrawingController.arm(sid, src.armedType);
    }
  }

  function placingAnchorsDiffer(slotId, point) {
    if (!point || typeof DrawingController === 'undefined') return false;
    const model = DrawingController.getRenderModel(slotId);
    const a = model && model.draft && model.draft.a;
    if (!a) return false;
    if (a.time != null && point.time != null && Number(a.time) !== Number(point.time)) return true;
    if (Number.isFinite(a.price) && Number.isFinite(point.price) && a.price !== point.price) return true;
    if (Number.isFinite(a.logical) && Number.isFinite(point.logical) && a.logical !== point.logical) return true;
    return false;
  }

  /** Second create-down on pointerup only when that tool's finished SSOT actually changed. */
  function shouldCommitPlacing(slotId, point) {
    if (!point || typeof DrawingController === 'undefined') return false;
    const st = DrawingController.getToolState(slotId);
    if (!st || st.tool !== 'placing') return false;
    const model = DrawingController.getRenderModel(slotId);
    const a = model && model.draft && model.draft.a;
    if (!a) return false;
    if (st.armedType === 'fixed_range_volume_profile') {
      const at = Number(a.time);
      const bt = Number(point.time);
      return Number.isFinite(at) && Number.isFinite(bt) && at !== bt;
    }
    return placingAnchorsDiffer(slotId, point);
  }

  function disarmToolbarIfSlotIdle(slotId) {
    if (typeof DrawingController === 'undefined') return;
    if (DrawingController.isArmed(slotId)) return;
    DrawingController.disarm(PRIMARY);
    Object.keys(_slots).forEach((id) => {
      if (id === PRIMARY) return;
      const st = DrawingController.getToolState(id);
      if (st && st.tool === 'armed') DrawingController.disarm(id);
    });
    setDrawingCursor(false);
  }

  function onDrawingKey(e) {
    const sid = _drawingGestureSlot || _drawingFocusSlot || PRIMARY;
    if (e.key === 'Escape') {
      if (drawingSettingsOpen()) {
        discardDrawingDialogs();
        e.preventDefault();
        return;
      }
      if (typeof DrawingController !== 'undefined' && (
        DrawingController.isArmed(sid)
        || DrawingController.getSelection(sid)
        || DrawingController.getToolState(sid).drag
      )) {
        InteractionController.onCancel(sid);
        e.preventDefault();
      }
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace')
      && typeof InteractionController.onDelete === 'function') {
      if (typeof DrawingController !== 'undefined' && DrawingController.getSelection(sid)) {
        InteractionController.onDelete(sid);
        e.preventDefault();
      }
    }
  }

  function bindDrawingPointerRouting(state, disposers) {
    if (typeof InteractionController === 'undefined' || typeof document === 'undefined') return;
    const wrap = priceWrapForState(state);
    if (!wrap) return;
    const slotId = resolveSlotId(state && state.slotId);
    let lastPoint = null;
    let pointerId = null;

    const releaseCap = (target, id) => {
      if (target && id != null && typeof target.releasePointerCapture === 'function' && target.hasPointerCapture && target.hasPointerCapture(id)) {
        try { target.releasePointerCapture(id); } catch { /* */ }
      }
      if (_drawingGestureSlot === slotId) _drawingGestureSlot = null;
      pointerId = null;
    };

    const onDown = (e) => {
      if (typeof DrawingController === 'undefined') return;
      if (_drawingGestureSlot && _drawingGestureSlot !== slotId) return;
      if (e.target && e.target.closest && e.target.closest(
        '#drawing-object-toolbar, #trend-settings, #fib-settings, #frvp-settings, .indicator-settings-menu'
      )) return;
      const hitProbe = hitTestDrawingAtClient(e.clientX, e.clientY, slotId);
      if (!(hitProbe && !DrawingController.isArmed(slotId))) {
        ensureSlotArmed(slotId);
      }
      const armed = DrawingController.isArmed(slotId);
      const selected = DrawingController.getSelection(slotId);
      const hit = (!armed) ? hitProbe : null;
      if (!armed && !hit && !selected) return;
      if (e.button === 2) {
        InteractionController.onCancel(slotId);
        e.preventDefault();
        return;
      }
      if (e.button != null && e.button !== 0) return;
      if (typeof RulerController !== 'undefined' && RulerController.isActive() && !armed && !hit) return;
      const point = logicalPointFromClient('price', e.clientX, e.clientY, slotId);
      if (!point) return;
      const handled = InteractionController.onPointerDown('price', point, hit, slotId);
      if (!handled) return;
      lastPoint = point;
      _drawingGestureSlot = slotId;
      _drawingFocusSlot = slotId;
      pointerId = e.pointerId;
      if (typeof wrap.setPointerCapture === 'function' && e.pointerId != null) {
        try { wrap.setPointerCapture(e.pointerId); } catch { /* */ }
      }
      e.preventDefault();
      e.stopPropagation();
    };
    const onMove = (e) => {
      if (typeof DrawingController === 'undefined') return;
      applyDrawingHoverCursor(e.clientX, e.clientY, slotId);
      if (_drawingGestureSlot && _drawingGestureSlot !== slotId) return;
      const st = DrawingController.getToolState(slotId);
      if (!DrawingController.isArmed(slotId) && !st.drag) return;
      const point = logicalPointFromClient('price', e.clientX, e.clientY, slotId);
      if (!point) return;
      lastPoint = point;
      InteractionController.onPointerMove('price', point, slotId);
    };
    const finishGesture = (e) => {
      if (typeof DrawingController === 'undefined') return;
      if (_drawingGestureSlot !== slotId) return;
      const st = DrawingController.getToolState(slotId);
      const wasPlacing = st.tool === 'placing';
      if (wasPlacing && lastPoint && shouldCommitPlacing(slotId, lastPoint)) {
        InteractionController.onPointerDown('price', lastPoint, null, slotId);
      }
      InteractionController.onPointerUp('price', slotId);
      if (wasPlacing) disarmToolbarIfSlotIdle(slotId);
      releaseCap(wrap, e && e.pointerId != null ? e.pointerId : pointerId);
      lastPoint = null;
    };
    const onCancelPtr = (e) => {
      if (typeof DrawingController === 'undefined') return;
      InteractionController.onPointerCancel('price', slotId);
      releaseCap(wrap, e && e.pointerId != null ? e.pointerId : pointerId);
      lastPoint = null;
    };
    const onDbl = (e) => {
      if (typeof DrawingController === 'undefined') return;
      if (e.target && e.target.closest && e.target.closest(
        '#drawing-object-toolbar, #trend-settings, #fib-settings, #frvp-settings, .indicator-settings-menu'
      )) return;
      const hit = hitTestDrawingAtClient(e.clientX, e.clientY, slotId);
      if (!hit) return;
      const d = DrawingController.get(slotId, hit.drawingId);
      if (!d) return;
      DrawingController.select(slotId, hit.drawingId);
      _drawingFocusSlot = slotId;
      if (d.type === 'fib_retracement') {
        closeFrvpSettings();
        closeTrendSettings();
        openFibSettings(slotId, hit.drawingId);
      } else if (d.type === 'fixed_range_volume_profile') {
        closeFibSettings();
        closeTrendSettings();
        openFrvpSettings(slotId, hit.drawingId);
      } else if (d.type === 'trendline') {
        closeFibSettings();
        closeFrvpSettings();
        openTrendSettings(slotId, hit.drawingId);
      } else {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };

    wrap.addEventListener('pointerdown', onDown, true);
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerup', finishGesture);
    wrap.addEventListener('pointercancel', onCancelPtr);
    wrap.addEventListener('dblclick', onDbl, true);
    disposers.push(() => {
      wrap.removeEventListener('pointerdown', onDown, true);
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerup', finishGesture);
      wrap.removeEventListener('pointercancel', onCancelPtr);
      wrap.removeEventListener('dblclick', onDbl, true);
    });
  }

  function bindDrawingController(state) {
    if (typeof DrawingController === 'undefined') return;
    DrawingController.bind({
      render: () => refreshDrawingOverlay(),
      onToolChange: () => setDrawingCursor(
        typeof DrawingController !== 'undefined' && DrawingController.isArmed(PRIMARY)
      ),
      onFrvpNeedsRefresh: (slotId, drawingId) => refreshFrvpProfile(slotId, drawingId),
      onSelectionChange: () => {
        if (typeof DrawingObjectChrome !== 'undefined') DrawingObjectChrome.sync();
      },
    });
    if (typeof DrawingController.initPersistence === 'function') {
      DrawingController.initPersistence();
    }
    if (typeof ToolbarController !== 'undefined' && typeof ToolbarController.setHideDrawingsActive === 'function') {
      ToolbarController.setHideDrawingsActive(!!DrawingController.isHidden(PRIMARY));
    }
    if (typeof ToolbarController !== 'undefined' && typeof ToolbarController.setDrawOnAllChartsActive === 'function') {
      ToolbarController.setDrawOnAllChartsActive(!!DrawingController.isDrawOnAllCharts());
    }
    bindDrawingPointerRouting(state, state._disposers);
    if (!_drawingKeysBound && typeof document !== 'undefined') {
      _drawingKeysBound = true;
      document.addEventListener('keydown', onDrawingKey);
    }
    state._disposers.push(() => {
      if (typeof DrawingController !== 'undefined') {
        DrawingController.unbind();
      }
    });
  }

  function toggleTrendline() {
    if (typeof DrawingController === 'undefined') return false;
    // Mutual exclusion with ruler
    if (typeof RulerController !== 'undefined' && RulerController.isActive()) {
      RulerController.disarm();
      setRulerCursor(false);
    }
    DrawingController.toggle(PRIMARY, DrawingController.TYPE.TRENDLINE);
    setDrawingCursor(DrawingController.isArmed(PRIMARY));
    return DrawingController.isArmed(PRIMARY);
  }

  function toggleFib() {
    if (typeof DrawingController === 'undefined') return false;
    if (typeof RulerController !== 'undefined' && RulerController.isActive()) {
      RulerController.disarm();
      setRulerCursor(false);
    }
    DrawingController.toggle(PRIMARY, DrawingController.TYPE.FIB_RETRACEMENT);
    setDrawingCursor(DrawingController.isArmed(PRIMARY));
    return DrawingController.isArmed(PRIMARY);
  }

  function toggleFrvp() {
    if (typeof DrawingController === 'undefined') return false;
    if (typeof RulerController !== 'undefined' && RulerController.isActive()) {
      RulerController.disarm();
      setRulerCursor(false);
    }
    DrawingController.toggle(PRIMARY, DrawingController.TYPE.FIXED_RANGE_VOLUME_PROFILE);
    setDrawingCursor(DrawingController.isArmed(PRIMARY));
    return DrawingController.isArmed(PRIMARY);
  }

  function toggleDrawOnAllCharts() {
    if (typeof DrawingController === 'undefined' || typeof DrawingController.toggleDrawOnAllCharts !== 'function') {
      return false;
    }
    const on = DrawingController.toggleDrawOnAllCharts();
    if (typeof ToolbarController !== 'undefined' && typeof ToolbarController.setDrawOnAllChartsActive === 'function') {
      ToolbarController.setDrawOnAllChartsActive(on);
    }
    refreshDrawingOverlay();
    return on;
  }

  function toggleHideDrawings() {
    if (typeof DrawingController === 'undefined' || typeof DrawingController.toggleHidden !== 'function') {
      return false;
    }
    const hidden = DrawingController.toggleHidden(PRIMARY);
    if (typeof ToolbarController !== 'undefined' && typeof ToolbarController.setHideDrawingsActive === 'function') {
      ToolbarController.setHideDrawingsActive(hidden);
    }
    return hidden;
  }

  function resetTrendlineTool() {
    if (typeof DrawingController === 'undefined') return false;
    DrawingController.disarm(PRIMARY);
    setDrawingCursor(false);
    closeFrvpSettings();
    return true;
  }

  /**
   * Viewport coords → semantic anchor. time optional (empty/future space OK).
   * @returns {{ logical: number, price: number, time: *|null }|null}
   */
  function logicalPointFromClient(hostId, clientX, clientY, slotId) {
    const state = slotStateOrPrimary(slotId);
    if (hostId !== 'price' || !state?.charts?.price || !state?.priceSeries) return null;
    const host = priceHostForState(state);
    if (!host) return null;
    const rect = host.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    // Allow slight out-of-bounds for empty future strip at the edge.
    if (x < -2 || y < -2 || x > rect.width + 2 || y > rect.height + 2) return null;
    if (typeof ScaleController !== 'undefined'
      && ScaleController.isPointerOnPriceScale
      && ScaleController.isPointerOnPriceScale(host, state.charts.price, clientX)) {
      return null;
    }
    let logical;
    let price;
    let time = null;
    try {
      const ts = state.charts.price.timeScale();
      logical = ts.coordinateToLogical(x);
      price = state.priceSeries.coordinateToPrice(y);
      try {
        time = ts.coordinateToTime(x);
      } catch {
        time = null;
      }
    } catch {
      return null;
    }
    if (!Number.isFinite(logical) || price == null || !Number.isFinite(price)) return null;
    if (typeof RulerMetrics !== 'undefined' && typeof RulerMetrics.toUnixSec === 'function') {
      const unix = RulerMetrics.toUnixSec(time);
      time = unix;
    } else if (time != null) {
      const n = Number(time);
      time = Number.isFinite(n) ? Math.floor(n) : null;
    }
    const real = state._realCandles;
    const lastLogical = Array.isArray(real) && real.length ? real.length - 1 : null;
    if (lastLogical != null && logical > lastLogical) {
      const futureTime = resolveDisplayTimeAtLogical(state, logical);
      if (futureTime != null) time = futureTime;
    } else if (time == null) {
      time = resolveDisplayTimeAtLogical(state, logical);
    }
    return { logical, price, time: time == null ? null : time };
  }

  function setRulerCursor(active) {
    Object.keys(_slots).forEach((id) => {
      const st = _slots[id];
      const wrap = priceWrapForState(st);
      const host = priceHostForState(st);
      if (wrap) wrap.classList.toggle('ruler-armed', !!active);
      if (host && active) host.style.cursor = 'crosshair';
      if (!active && host && (typeof DrawingController === 'undefined'
        || !DrawingController.isArmed(resolveSlotId(id)))) {
        host.style.cursor = '';
      }
    });
    const wrap = document.getElementById('price-wrap');
    if (wrap && !_slots[PRIMARY]) wrap.classList.toggle('ruler-armed', !!active);
    if (typeof ToolbarController !== 'undefined' && ToolbarController.setRulerActive) {
      ToolbarController.setRulerActive(!!active);
    }
  }

  /**
   * Two-click routing: down places A or B; move previews; up ignored for finish.
   */
  function bindRulerPointerRouting(state, disposers) {
    if (typeof InteractionController === 'undefined' || typeof document === 'undefined') return;
    const wrap = priceWrapForState(state);
    if (!wrap) return;
    const slotId = resolveSlotId(state && state.slotId);

    const onDown = (e) => {
      if (typeof RulerController === 'undefined' || !RulerController.isActive()) return;
      if (e.button === 2) {
        InteractionController.onCancel(slotId);
        e.preventDefault();
        return;
      }
      if (e.button != null && e.button !== 0) return;
      const point = logicalPointFromClient('price', e.clientX, e.clientY, slotId);
      if (!point) return;
      const handled = InteractionController.onPointerDown('price', point, null, slotId);
      if (!handled) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onMove = (e) => {
      if (typeof RulerController === 'undefined') return;
      if (RulerController.getState() !== 'placing') return;
      const point = logicalPointFromClient('price', e.clientX, e.clientY, slotId);
      if (!point) return;
      InteractionController.onPointerMove('price', point, slotId);
    };
    const onContext = (e) => {
      if (typeof RulerController === 'undefined' || !RulerController.isActive()) return;
      InteractionController.onCancel(slotId);
      e.preventDefault();
    };

    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('contextmenu', onContext);
    disposers.push(() => {
      wrap.removeEventListener('pointerdown', onDown);
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('contextmenu', onContext);
    });
  }

  function bindRulerKeys(disposers) {
    if (_rulerKeysBound || typeof document === 'undefined') return;
    _rulerKeysBound = true;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (typeof RulerController === 'undefined' || !RulerController.isActive()) return;
      InteractionController.onCancel();
    };
    document.addEventListener('keydown', onKey);
    if (disposers) {
      disposers.push(() => {
        document.removeEventListener('keydown', onKey);
        _rulerKeysBound = false;
      });
    }
  }

  function bindRulerController(state) {
    if (typeof RulerController === 'undefined') return;
    RulerController.bind({
      render: (geo) => renderRuler(geo),
      onActiveChange: (active) => setRulerCursor(active),
    });
    bindRulerPointerRouting(state, state._disposers);
    bindRulerKeys(state._disposers);
  }

  function disarmDrawingsForRuler() {
    if (typeof DrawingController === 'undefined') return;
    const ids = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.ids === 'function')
      ? ChartSlot.ids()
      : Object.keys(_slots);
    let any = false;
    (ids && ids.length ? ids : [PRIMARY]).forEach((id) => {
      if (DrawingController.isArmed(id)) {
        DrawingController.disarm(id);
        any = true;
      }
    });
    if (any) setDrawingCursor(false);
  }

  function toggleRuler() {
    if (typeof RulerController === 'undefined') return false;
    disarmDrawingsForRuler();
    RulerController.toggle();
    setRulerCursor(RulerController.isActive());
    return RulerController.isActive();
  }

  function resetRuler() {
    if (typeof RulerController === 'undefined') return false;
    RulerController.disarm();
    setRulerCursor(false);
    return true;
  }

  function paneSync() {
    return (typeof NativePaneSync !== 'undefined') ? NativePaneSync : null;
  }

  function applyChartSize(chart, width, height) {
    if (!chart) return false;
    const w = Math.round(Number(width) || 0);
    const h = Math.round(Number(height) || 0);
    if (w <= 0 || h <= 0) return false;
    const sync = paneSync();
    if (sync && typeof sync.usableChartBox === 'function' && !sync.usableChartBox(w, h)) {
      return false;
    }
    if (typeof chart.resize === 'function') {
      chart.resize(w, h, true);
      return true;
    }
    if (typeof chart.applyOptions === 'function') {
      chart.applyOptions({ width: w, height: h });
      return true;
    }
    return false;
  }

  function reconcileSlotPanes(state) {
    const sync = paneSync();
    if (!sync || !state) return null;
    const chart = slotChart(state);
    const result = sync.reconcileLivePanes(chart, state.panes);
    if (state._paneMax && state._paneMax.id && state.panes[state._paneMax.id]) {
      applyNativePaneMaximizeLayout(state.panes, state._paneMax.id);
    } else if (typeof sync.restoreDefaultStretches === 'function') {
      sync.restoreDefaultStretches(state.panes, NATIVE_PANE_STRETCH);
    }
    return result;
  }

  function requestNativeControlLayout(ctx) {
    if (typeof ScaleController === 'undefined') return;
    if (typeof ScaleController.scheduleLayoutNativeControls === 'function') {
      ScaleController.scheduleLayoutNativeControls(ctx);
      return;
    }
    if (typeof ScaleController.layoutNativeControls === 'function') {
      ScaleController.layoutNativeControls(ctx);
    }
  }

  /**
   * Sole size owner for chart.resize: the .charts-stack that hosts the
   * price wrap. Not #workspace-grid (parent can be taller than the stack
   * when auto-rows split) and not the LWC host (library pins inline px).
   */
  function chartStackBox(host) {
    if (host && typeof host.closest === 'function') {
      const stack = host.closest('.charts-stack');
      if (stack) return stack;
    }
    return host;
  }

  function bindResize(host, chart, disposers, slotId) {
    if (!host || !chart) return;
    const box = chartStackBox(host) || host;
    const ro = new ResizeObserver(() => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!applyChartSize(chart, w, h)) return;
      refreshRulerOverlay();
      refreshDrawingOverlay();
      requestNativeControlLayout(slotId);
    });
    ro.observe(box);
    disposers.push(() => ro.disconnect());
  }

  function defaultPricePaneConfig() {
    return {
      candle: {
        upColor: '#089981',
        downColor: '#f23645',
        wickUpColor: '#089981',
        wickDownColor: '#f23645',
        borderVisible: false,
      },
      volume: { priceFormat: { type: 'volume' }, priceScaleId: 'volume' },
      priceScale: { scaleMargins: { top: 0.05, bottom: 0.22 } },
      volumeScale: { scaleMargins: { top: 0.82, bottom: 0 } },
    };
  }

  function resolvePricePaneConfig() {
    if (typeof ensureChartLibraryStyles === 'function') {
      ensureChartLibraryStyles();
    }
    return INDICATOR_CONFIG?.price ?? defaultPricePaneConfig();
  }

  function normalizePriceStyle(id) {
    if (typeof PriceStyleController !== 'undefined' && typeof PriceStyleController.normalizeStyle === 'function') {
      return PriceStyleController.normalizeStyle(id);
    }
    return id === 'bars' || id === 'line' || id === 'candles' ? id : 'candles';
  }

  function currentPriceStyle() {
    if (typeof PriceStyleController !== 'undefined' && typeof PriceStyleController.getCurrent === 'function') {
      return normalizePriceStyle(PriceStyleController.getCurrent());
    }
    return 'candles';
  }

  function projectPricePoints(style, candles) {
    if (typeof PriceStyleController !== 'undefined' && typeof PriceStyleController.projectPricePoints === 'function') {
      return PriceStyleController.projectPricePoints(style, candles);
    }
    return Array.isArray(candles) ? candles : [];
  }

  function projectPricePoint(style, candle) {
    if (typeof PriceStyleController !== 'undefined' && typeof PriceStyleController.projectPricePoint === 'function') {
      return PriceStyleController.projectPricePoint(style, candle);
    }
    return candle || null;
  }

  function priceSeriesOptions(style, priceCfg) {
    if (style === 'line') {
      const line = (typeof PriceStyleController !== 'undefined'
        && typeof PriceStyleController.resolveLinePaint === 'function')
        ? PriceStyleController.resolveLinePaint()
        : { color: '#089981', lineWidth: 2 };
      return {
        color: line.color,
        lineWidth: line.lineWidth,
        priceScaleId: 'right',
      };
    }
    const candle = priceCfg?.candle || {};
    return { ...candle, priceScaleId: 'right' };
  }

  function addPriceSeries(host, style, priceCfg) {
    const opts = priceSeriesOptions(style, priceCfg);
    const kind = style === 'bars' ? 'bars' : (style === 'line' ? 'line' : 'candles');
    if (typeof LwcSeries !== 'undefined' && typeof LwcSeries.add === 'function') {
      return LwcSeries.add(host, kind, opts);
    }
    if (kind === 'bars' && typeof host.addBarSeries === 'function') return host.addBarSeries(opts);
    if (kind === 'line' && typeof host.addLineSeries === 'function') return host.addLineSeries(opts);
    if (typeof host.addCandlestickSeries === 'function') return host.addCandlestickSeries(opts);
    if (typeof host.addSeries === 'function') return host.addSeries(opts);
    return null;
  }

  function applyPriceSeriesData(state, candles) {
    if (!state?.priceSeries || !Array.isArray(candles) || !candles.length) return;
    const style = state.priceStyle || 'candles';
    const points = projectPricePoints(style, candles);
    if (!points.length) return;
    state.priceSeries.setData(points);
  }

  function applyPriceSeriesUpdate(state, candle) {
    if (!state?.priceSeries || !candle) return;
    const pt = projectPricePoint(state.priceStyle || 'candles', candle);
    if (!pt) return;
    state.priceSeries.update(pt);
  }

  function marketStoreForSlot(slotId) {
    if (typeof ChartSlot === 'undefined' || typeof ChartSlot.marketKey !== 'function') return null;
    if (typeof MarketStore === 'undefined' || typeof MarketStore.get !== 'function') return null;
    const mk = ChartSlot.marketKey(slotId);
    if (!mk || !mk.symbol || !mk.timeframe) return null;
    return MarketStore.get(mk.symbol, mk.timeframe);
  }

  const _plotFetchInflight = new Map();

  function plotColumnReady(store, id) {
    if (!store || typeof store.snapshot !== 'function' || !id) return false;
    const snap = store.snapshot();
    if (!snap || !Array.isArray(snap.times) || !snap.times.length || !snap.plots) return false;
    const col = snap.plots[id];
    if (typeof ColumnarStore !== 'undefined' && typeof ColumnarStore.plotColumnCoversHistory === 'function') {
      return ColumnarStore.plotColumnCoversHistory(col, snap.times.length);
    }
    return Array.isArray(col) && col.length === snap.times.length;
  }

  function missingPlotIdsForStore(store, ids) {
    const list = Array.isArray(ids) ? ids : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i] && !plotColumnReady(store, list[i])) out.push(list[i]);
    }
    return out;
  }

  function extraFetchRsxSettings() {
    if (typeof RsxController !== 'undefined' && typeof coerceRsxSettingsForAPI === 'function') {
      return coerceRsxSettingsForAPI(RsxController.getSettings('live'));
    }
    if (typeof coerceRsxSettingsForAPI === 'function' && typeof defaultRsxSettings === 'function') {
      return coerceRsxSettingsForAPI(defaultRsxSettings());
    }
    if (typeof defaultRsxSettings === 'function') return defaultRsxSettings();
    return {
      length: 14,
      signal_length: 9,
      source: 'hlc3',
      pivot_radius: 2,
      div_lookback: 90,
      min_price_delta_ratio: 0,
      min_osc_delta: 0,
      price_equal_tolerance: 0.001,
      osc_equal_tolerance: 0.001,
    };
  }

  function fetchSlotPlotColumns(slotId, ids) {
    if (typeof ChartSlot === 'undefined' || typeof ChartSlot.marketKey !== 'function') {
      return Promise.resolve(null);
    }
    const mk = ChartSlot.marketKey(slotId);
    if (!mk || !mk.symbol || !mk.timeframe) return Promise.resolve(null);
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') {
      return Promise.resolve(null);
    }
    const store = (typeof MarketStore !== 'undefined' && MarketStore.get)
      ? MarketStore.get(mk.symbol, mk.timeframe)
      : null;
    const missing = missingPlotIdsForStore(store, ids);
    if (!missing.length) {
      const times = store && typeof store.timesSec === 'function' ? store.timesSec() : [];
      return Promise.resolve({ plots: {}, times });
    }
    const fetchKey = String(mk.symbol) + '/' + String(mk.timeframe) + '/' + missing.slice().sort().join(',');
    const hit = _plotFetchInflight.get(fetchKey);
    if (hit) return hit;
    const endTimeSec = (store && typeof store.lastTimeSec === 'function' && store.lastTimeSec())
      || Math.floor(Date.now() / 1000);
    const limit = Math.max((store && typeof store.barCount === 'function' && store.barCount()) || 0, 1);
    const historyIsland = store && store.windowMode === 'history';
    const p = Promise.resolve(API.fetchColumnarHistory({
      tf: mk.timeframe,
      symbol: mk.symbol,
      endTimeSec,
      limit,
      slots: missing,
      rsxSettings: extraFetchRsxSettings(),
      includeForming: !historyIsland,
    })).finally(() => {
      if (_plotFetchInflight.get(fetchKey) === p) _plotFetchInflight.delete(fetchKey);
    });
    _plotFetchInflight.set(fetchKey, p);
    return p;
  }

  function demandSlotIds() {
    const ids = [];
    const seen = Object.create(null);
    const add = (id) => {
      const sid = resolveSlotId(id);
      if (!sid || seen[sid]) return;
      seen[sid] = true;
      ids.push(sid);
    };
    add(PRIMARY);
    const keys = Object.keys(_slots);
    for (let i = 0; i < keys.length; i++) add(keys[i]);
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.ids === 'function') {
      const more = ChartSlot.ids();
      for (let i = 0; i < more.length; i++) add(more[i]);
    }
    return ids;
  }

  function timeframeForDemandSlot(slotId) {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function') {
      const tf = ChartSlot.timeframe(slotId);
      if (tf) return String(tf);
    }
    if (resolveSlotId(slotId) === PRIMARY && typeof window !== 'undefined' && window.currentTf) {
      return String(window.currentTf);
    }
    return '';
  }

  function requestedPlotIdsByTimeframe() {
    const byTf = Object.create(null);
    const keys = demandSlotIds();
    for (let i = 0; i < keys.length; i++) {
      const sid = keys[i];
      const tf = timeframeForDemandSlot(sid);
      if (!tf) continue;
      const factory = ddrFactoryFor(sid);
      if (!factory || typeof factory.requestedPlotIds !== 'function') continue;
      const list = factory.requestedPlotIds();
      if (!Array.isArray(list)) continue;
      if (!byTf[tf]) byTf[tf] = new Set();
      for (let j = 0; j < list.length; j++) {
        if (list[j]) byTf[tf].add(list[j]);
      }
    }
    const out = Object.create(null);
    const tfs = Object.keys(byTf);
    for (let i = 0; i < tfs.length; i++) {
      out[tfs[i]] = [...byTf[tfs[i]]];
    }
    return out;
  }

  function unionAllRequestedPlotIds() {
    const ids = new Set();
    const byTf = requestedPlotIdsByTimeframe();
    const tfs = Object.keys(byTf);
    for (let i = 0; i < tfs.length; i++) {
      const list = byTf[tfs[i]];
      for (let j = 0; j < list.length; j++) ids.add(list[j]);
    }
    return [...ids];
  }

  function mountSlotDdrFactory(state) {
    if (!state || !state.panes) return null;
    const slotId = resolveSlotId(state.slotId);
    if (slotId === PRIMARY) return (typeof window !== 'undefined') ? window.DDRFactory : null;
    if (typeof DDRFactory === 'undefined') return null;
    const chart = slotChart(state);
    if (!chart || !state.panes.wozduh || !state.panes.rsx) return null;
    const factory = new DDRFactory({
      normalizeTime: (typeof window !== 'undefined' && window.DDRFactory)
        ? window.DDRFactory.normalizeTime
        : undefined,
      getColumnarSnapshot: () => {
        const store = marketStoreForSlot(slotId);
        return store && typeof store.snapshot === 'function' ? store.snapshot() : null;
      },
      fetchPlotColumns: (plotIds) => fetchSlotPlotColumns(slotId, plotIds),
      onMergePlots: (plots, times) => {
        const store = marketStoreForSlot(slotId);
        if (store && typeof store.updatePlots === 'function') store.updatePlots(plots, times);
      },
      onMergeWozduhCrossovers: (events) => {
        const store = marketStoreForSlot(slotId);
        if (store && typeof store.mergeWozduhCrossovers === 'function') {
          store.mergeWozduhCrossovers(events);
        }
      },
      onSubscriptionChange: () => {
        const store = marketStoreForSlot(slotId);
        if (store && typeof store.dropPlotsNotIn === 'function') {
          const keep = unionRequestedPlotIdsForStore(store);
          if (keep.length) store.dropPlotsNotIn(keep);
        }
        if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
          window.subscribeWorkspaceTfs();
        }
      },
    });
    if (typeof window !== 'undefined' && window.DDRFactory && window.DDRFactory.manifest) {
      factory.manifest = window.DDRFactory.manifest;
    }
    factory.buildPanes({
      wozduh: { chart, pane: state.panes.wozduh, defaultPriceScaleId: 'right' },
      rsx: { chart, pane: state.panes.rsx, defaultPriceScaleId: 'right' },
    }, factory.manifest && factory.manifest.panes);
    const snapFn = factory.getColumnarSnapshot;
    const snap = typeof snapFn === 'function' ? snapFn() : null;
    if (snap && Array.isArray(snap.times) && snap.plots) {
      factory.hydrateFromColumnar({
        times: snap.times,
        plots: snap.plots,
        sentinel: snap.sentinel,
      });
      if (typeof factory.applyHydratedData === 'function') factory.applyHydratedData();
    }
    state.ddrFactory = factory;
    return factory;
  }

  function ddrFactoryFor(context) {
    const id = resolveSlotId(context);
    if (id === PRIMARY) {
      return (typeof window !== 'undefined') ? window.DDRFactory : null;
    }
    const state = slotState(id);
    return (state && state.ddrFactory) || null;
  }

  function storeForSlot(id) {
    const fromKey = marketStoreForSlot(id);
    if (fromKey) return fromKey;
    if (resolveSlotId(id) === PRIMARY && typeof window !== 'undefined') {
      return window.liveColumnarStore || null;
    }
    return null;
  }

  function unionRequestedPlotIdsForStore(store) {
    const ids = new Set();
    const keys = demandSlotIds();
    for (let i = 0; i < keys.length; i++) {
      const sid = keys[i];
      const s = storeForSlot(sid);
      if (store && s && s !== store) continue;
      if (store && !s && resolveSlotId(sid) !== PRIMARY) continue;
      const factory = ddrFactoryFor(sid);
      if (!factory || typeof factory.requestedPlotIds !== 'function') continue;
      const list = factory.requestedPlotIds();
      if (!Array.isArray(list)) continue;
      for (let j = 0; j < list.length; j++) {
        if (list[j]) ids.add(list[j]);
      }
    }
    return [...ids];
  }

  function paneHtmlElement(pane) {
    if (!pane || typeof pane.getHTMLElement !== 'function') return null;
    try { return pane.getHTMLElement(); } catch { return null; }
  }

  function snapshotPaneStretches(panes) {
    const out = {};
    if (!panes) return out;
    for (let i = 0; i < NATIVE_PANE_IDS.length; i++) {
      const id = NATIVE_PANE_IDS[i];
      const pane = panes[id];
      if (!pane) continue;
      if (typeof pane.getStretchFactor === 'function') {
        const s = Number(pane.getStretchFactor());
        if (Number.isFinite(s) && s > 0) {
          out[id] = s;
          continue;
        }
      }
      if (typeof pane.getHeight === 'function') {
        const h = Number(pane.getHeight());
        if (Number.isFinite(h) && h > 0) out[id] = h;
      }
    }
    return out;
  }

  function applyPaneStretches(panes, stretches) {
    if (!panes || !stretches) return;
    Object.keys(stretches).forEach((id) => {
      const pane = panes[id];
      const v = Number(stretches[id]);
      if (!pane || !Number.isFinite(v) || typeof pane.setStretchFactor !== 'function') return;
      pane.setStretchFactor(v);
    });
  }

  function applyNativePaneMaximizeLayout(panes, paneId) {
    if (!panes || !paneId) return;
    for (let i = 0; i < NATIVE_PANE_IDS.length; i++) {
      const id = NATIVE_PANE_IDS[i];
      const pane = panes[id];
      if (!pane || typeof pane.setStretchFactor !== 'function') continue;
      pane.setStretchFactor(id === paneId ? 1 : NATIVE_PANE_MAX_EPS);
    }
  }

  function paneIdAtClient(slotId, clientX, clientY) {
    const state = slotState(slotId);
    if (!state || !state.panes) return null;
    let hit = null;
    let hitEl = null;
    for (let i = 0; i < NATIVE_PANE_IDS.length; i++) {
      const id = NATIVE_PANE_IDS[i];
      const el = paneHtmlElement(state.panes[id]);
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const r = el.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
      hit = id;
      hitEl = el;
    }
    if (!hit || !hitEl) return null;
    const r = hitEl.getBoundingClientRect();
    if (clientX >= r.right - PRICE_SCALE_HIT_PX) return null;
    const chart = slotChart(state);
    const host = chart && chart.chartElement ? chart.chartElement() : null;
    const hostBox = host && host.getBoundingClientRect ? host.getBoundingClientRect() : r;
    if (clientY >= hostBox.bottom - TIME_SCALE_HIT_PX) return null;
    return hit;
  }

  function toggleNativePaneMaximize(slotId, paneId) {
    const state = slotState(slotId);
    if (!state || !state.panes) return false;
    const id = String(paneId || '').trim();
    if (!id || !state.panes[id]) return false;
    if (state._paneMax && state._paneMax.id === id) {
      applyPaneStretches(state.panes, state._paneMax.stretches);
      state._paneMax = null;
      requestNativeControlLayout(resolveSlotId(slotId));
      return true;
    }
    if (state._paneMax) {
      applyPaneStretches(state.panes, state._paneMax.stretches);
      state._paneMax = null;
    }
    const stretches = snapshotPaneStretches(state.panes);
    if (Object.keys(stretches).length < 2) return false;
    state._paneMax = { id, stretches };
    applyNativePaneMaximizeLayout(state.panes, id);
    requestNativeControlLayout(resolveSlotId(slotId));
    return true;
  }

  function bindNativePaneMaximize(state, stack) {
    if (!state || !stack || typeof stack.addEventListener !== 'function') return;
    if (stack.dataset.nativePaneMaxBound === '1') return;
    stack.dataset.nativePaneMaxBound = '1';
    const slotId = resolveSlotId(state.slotId);
    const onDbl = (e) => {
      if (e.target && e.target.closest && e.target.closest(NATIVE_PANE_MAX_IGNORE_SEL)) return;
      let paneId = paneIdAtClient(slotId, e.clientX, e.clientY);
      if (!paneId && e.target && e.target.closest) {
        const wrap = e.target.closest('.chart-wrap');
        const host = wrap && wrap.dataset && wrap.dataset.paneHost;
        if (host && host !== 'price') paneId = host;
      }
      if (!paneId) return;
      if (paneId === 'wozduh' && wozduhStarHitAtClient(e.clientX, e.clientY, slotId) != null) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (toggleNativePaneMaximize(slotId, paneId)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    stack.addEventListener('dblclick', onDbl);
    if (slotId === PRIMARY) {
      const paneEl = paneHtmlElement(state.panes && state.panes.wozduh);
      if (paneEl && paneEl.dataset.starCursorBound !== '1') {
        paneEl.dataset.starCursorBound = '1';
        const clearStarCursor = () => setWozduhStarCursor(false);
        paneEl.addEventListener('pointerleave', clearStarCursor);
        if (Array.isArray(state._disposers)) {
          state._disposers.push(() => {
            paneEl.removeEventListener('pointerleave', clearStarCursor);
            delete paneEl.dataset.starCursorBound;
            setWozduhStarCursor(false);
          });
        }
      }
    }
    if (Array.isArray(state._disposers)) {
      state._disposers.push(() => {
        stack.removeEventListener('dblclick', onDbl);
        delete stack.dataset.nativePaneMaxBound;
      });
    }
  }

  function scaleHostIdFor(slotId, hostId) {
    return resolveSlotId(slotId) === PRIMARY ? hostId : `${resolveSlotId(slotId)}-${hostId}`;
  }

  function oscHostElement(slotId, hostId) {
    if (typeof document === 'undefined') return null;
    const id = resolveSlotId(slotId);
    if (id === PRIMARY) {
      return document.getElementById(hostId === 'wozduh' ? 'wozduh-chart' : 'rsx-chart');
    }
    return document.getElementById(`${hostId}-chart-${id}`);
  }

  function buildLiveState(selectors, opts) {
    const sel = selectors || (typeof LIVE_CHART_SELECTORS !== 'undefined' ? LIVE_CHART_SELECTORS : {});
    const slotId = resolveSlotId(opts && opts.slotId);
    const extra = slotId !== PRIMARY;
    const priceHost = document.getElementById(sel.chartContainer || 'price-chart');
    const wozHost = document.getElementById(sel.oscContainer || 'wozduh-chart');
    const rsxHost = document.getElementById(sel.rsxContainer || 'rsx-chart');
    if (!priceHost || !wozHost || !rsxHost) return null;

    priceHost.innerHTML = '';
    if (wozHost) wozHost.innerHTML = '';
    if (rsxHost) rsxHost.innerHTML = '';

    const stack = priceHost.closest('.charts-stack');
    if (stack) stack.setAttribute('data-lwc-panes', '1');

    const sizeRoot = stack || priceHost;
    if (extra && (!sizeRoot || sizeRoot.clientWidth <= 0 || sizeRoot.clientHeight <= 0)) return null;
    const size = extra
      ? { width: sizeRoot.clientWidth, height: sizeRoot.clientHeight }
      : hostSize(stack || priceHost, sizeRoot?.clientWidth || 800, sizeRoot?.clientHeight || 720);
    if (size.width <= 0 || size.height <= 0) return null;

    const built = createSlotChart(priceHost, size.width, size.height, { priceOnly: false });
    const chart = built.chart;
    const panes = built.panes;
    chart.timeScale().applyOptions(unifiedTimeScaleOptions(true));

    const priceCfg = resolvePricePaneConfig();
    const volumeOpts = {
      ...(priceCfg?.volume || { priceFormat: { type: 'volume' }, priceScaleId: 'volume' }),
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    };
    const priceStyle = currentPriceStyle();
    const priceTarget = panes.price || chart;
    const priceSeries = addPriceSeries(priceTarget, priceStyle, priceCfg);
    const volumeSeries = (typeof LwcSeries !== 'undefined' && LwcSeries.add)
      ? LwcSeries.add(priceTarget, 'histogram', volumeOpts)
      : (typeof priceTarget.addHistogramSeries === 'function'
        ? priceTarget.addHistogramSeries(volumeOpts)
        : chart.addHistogramSeries(volumeOpts));

    const priceMargins = priceCfg?.priceScale?.scaleMargins || { top: 0.05, bottom: 0.22 };
    const volumeMargins = priceCfg?.volumeScale?.scaleMargins || { top: 0.82, bottom: 0 };
    const prefs = typeof ScaleController !== 'undefined'
      ? ScaleController.getState(
        slotId === PRIMARY ? 'live' : slotId,
        slotId === PRIMARY ? 'price' : `${slotId}-price`,
      )
      : { isAuto: true, isLog: false };
    const priceMode = (typeof LightweightCharts !== 'undefined' && prefs.isLog)
      ? LightweightCharts.PriceScaleMode.Logarithmic
      : LightweightCharts.PriceScaleMode.Normal;
    const rightScale = panes.price && typeof panes.price.priceScale === 'function'
      ? panes.price.priceScale('right')
      : chart.priceScale('right');
    rightScale.applyOptions({
      ...priceScaleOptions('price', { mode: priceMode }),
      scaleMargins: priceMargins,
    });
    try {
      const volScale = panes.price && typeof panes.price.priceScale === 'function'
        ? panes.price.priceScale('volume')
        : chart.priceScale('volume');
      volScale.applyOptions({
        scaleMargins: volumeMargins,
        autoScale: true,
        visible: true,
      });
    } catch { /* volume scale may not exist until series attached */ }

    if (typeof ScaleController !== 'undefined') {
      const ctx = slotId === PRIMARY ? 'live' : slotId;
      const priceHostId = slotId === PRIMARY ? 'price' : `${slotId}-price`;
      const wozHostId = slotId === PRIMARY ? 'wozduh' : `${slotId}-wozduh`;
      const rsxHostId = slotId === PRIMARY ? 'rsx' : `${slotId}-rsx`;
      ScaleController.register({
        context: ctx, hostId: priceHostId, chart, pane: panes.price, host: priceHost, allowLog: true,
      });
      if (wozHost) {
        ScaleController.register({
          context: ctx, hostId: wozHostId, chart, pane: panes.wozduh, host: wozHost, allowLog: false,
        });
      }
      if (rsxHost) {
        ScaleController.register({
          context: ctx, hostId: rsxHostId, chart, pane: panes.rsx, host: rsxHost, allowLog: false,
        });
      }
    }
    const state = {
      slotId,
      chart,
      panes,
      /* TEMP shim (DDR chapter): same IChartApi — not three engines. */
      charts: { price: chart, wozduh: chart, rsx: chart },
      priceSeries,
      volumeSeries,
      priceStyle,
      _realCandles: null,
      _lastRealCandleTime: null,
      _bottomTimeAxisHostId: 'price',
      _peerCrosshair: null,
      _disposers: [],
    };

    if (typeof TimelineDecoration !== 'undefined') {
      if (!extra) TimelineDecoration.dispose();
      TimelineDecoration.attach(chart);
    }

    if (typeof WozduhExtremeBands !== 'undefined') {
      if (!extra) WozduhExtremeBands.dispose();
      WozduhExtremeBands.attach(panes.wozduh, chart);
    }
    if (typeof WozduhCrossovers !== 'undefined') {
      if (!extra) WozduhCrossovers.dispose();
      WozduhCrossovers.attach(panes.wozduh, chart);
    }
    if (typeof RsxScaleLines !== 'undefined') {
      if (!extra) RsxScaleLines.dispose();
      RsxScaleLines.attach(panes.rsx, chart);
    }

    bindTimeCamera(slotId);
    armSlotCameraGesture(slotId, stack || priceHost);
    bindNativePaneMaximize(state, stack);
    bindResize(stack || priceHost, chart, state._disposers, slotId);
    requestNativeControlLayout(slotId);
    subscribePaneTimeProposals(state, slotId);
    if (!extra) {
      bindCrosshairController(state);
      bindRulerController(state);
      bindDrawingController(state);
    } else {
      bindRulerPointerRouting(state, state._disposers);
      bindDrawingPointerRouting(state, state._disposers);
      mountSlotDdrFactory(state);
    }
    return state;
  }

  /**
   * ADR-027 composer helper — ChartAdapter only.
   * Reads real tip + camera; DisplayTimeline owns math; TimelineDecoration owns LWC setData.
   */
  function refreshDecorationFromState(state) {
    if (typeof TimelineDecoration === 'undefined') return;
    if (typeof DisplayTimeline === 'undefined') return;
    if (!state) return;
    const real = state._realCandles;
    const chart = slotChart(state);
    if (!Array.isArray(real) || !real.length) {
      state._futureTimes = [];
      TimelineDecoration.refresh({ times: [], chart });
      return;
    }
    const lastTimeSec = Number(real[real.length - 1]?.time);
    if (!Number.isFinite(lastTimeSec)) {
      state._futureTimes = [];
      TimelineDecoration.refresh({ times: [], chart });
      return;
    }

    let visibleTo = null;
    let rightOffset = null;
    try {
      const range = state.charts?.price?.timeScale?.()?.getVisibleLogicalRange?.();
      if (range && Number.isFinite(range.to)) visibleTo = range.to;
    } catch { /* */ }
    const cam = cameraForSlot(state.slotId);
    if (cam && cam.getCanonical) {
      const c = cam.getCanonical();
      if (c && Number.isFinite(c.rightOffset)) rightOffset = c.rightOffset;
      if (c?.visibleRange && Number.isFinite(c.visibleRange.to)) {
        visibleTo = c.visibleRange.to;
      }
    }

    const tf = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function')
      ? (ChartSlot.timeframe(state.slotId) || '1m')
      : ((typeof window !== 'undefined' && window.currentTf) ? window.currentTf : '1m');
    const bars = DisplayTimeline.buildWhitespaceBars({
      lastTimeSec,
      lastLogical: real.length - 1,
      visibleTo,
      rightOffset,
      tf,
    });
    const times = bars.map((b) => b.time);
    state._futureTimes = times;
    TimelineDecoration.refresh({ times, chart });
  }

  /**
   * ADR-027 — priceSeries is a presentation of real OHLC only (tip update invariant).
   * Future strip via TimelineDecoration, never concatenated onto candles.
   *
   * Paint order (no mid-paint camera):
   *   setData → volume → (optional decoration) → done
   * Y-scale Auto/Manual/Log is event-driven (create/register/toggles/watcher).
   * Data paint must not write ScaleController scale mode.
   * Camera restore belongs to ChartCompositor AFTER this returns.
   *
   * @param {object} state
   * @param {object[]} candles
   * @param {{ skipDecoration?: boolean }} [paintOpts]
   */
  function paintCandles(state, candles, paintOpts = {}) {
    if (!state?.priceSeries || !Array.isArray(candles) || !candles.length) return;
    state._realCandles = candles;
    state._lastRealCandleTime = candles[candles.length - 1]?.time ?? null;
    applyPriceSeriesData(state, candles);
    if (state.volumeSeries && typeof toVolumeBars === 'function') {
      state.volumeSeries.setData(toVolumeBars(candles));
    }
    if (resolveSlotId(state.slotId) === PRIMARY && typeof ToolbarController !== 'undefined') {
      ToolbarController.updateVolume(candles);
    }
    // ADR-027 future strip — skipped on prepend F1 (camera settle). Band host is not that strip.
    if (paintOpts.skipDecoration !== true) {
      refreshDecorationFromState(state);
    }
    if (typeof WozduhExtremeBands !== 'undefined' && typeof WozduhExtremeBands.refresh === 'function') {
      WozduhExtremeBands.refresh(state._lastRealCandleTime, state.panes && state.panes.wozduh);
    }
    if (typeof WozduhCrossovers !== 'undefined' && typeof WozduhCrossovers.refresh === 'function') {
      WozduhCrossovers.refresh(state._lastRealCandleTime, state.panes && state.panes.wozduh);
    }
    if (typeof RsxScaleLines !== 'undefined' && typeof RsxScaleLines.refresh === 'function') {
      RsxScaleLines.refresh(state._lastRealCandleTime, state.panes && state.panes.rsx);
    }
    if (typeof SvpController !== 'undefined' && SvpController.onChart) {
      SvpController.onChart(state, 'history');
    }
    if (typeof MAController !== 'undefined' && MAController.onChart) {
      MAController.onChart(state, 'history');
    }
    if (typeof BBController !== 'undefined' && BBController.onChart) {
      BBController.onChart(state, 'history');
    }
    if (typeof MoonController !== 'undefined' && MoonController.onChart) {
      MoonController.onChart(state, 'history');
    }
    if (typeof WeekendController !== 'undefined' && WeekendController.onChart) {
      WeekendController.onChart(state, 'history');
    }
    refreshRulerOverlay();
    if (resolveSlotId(state.slotId) === PRIMARY) {
      if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.refresh === 'function') {
        StarResearchOverlay.refresh();
      }
    }
  }

  /**
   * Post-DDR: seed RSX chrome on the oscillator time scale that already has history.
   * LWC 4.2.1 skips autoscaleInfoProvider when firstValue() is null.
   * Does not refresh Wozduh (WOZDUH-PANE-AUTOSCALE-OWNER-1 freeze).
   * Does not run on ticks (updateCandle / delta).
   */
  function refreshOscillatorPaneChrome(state) {
    if (!state) return;
    if (typeof RsxScaleLines !== 'undefined' && typeof RsxScaleLines.refresh === 'function') {
      RsxScaleLines.refresh(state._lastRealCandleTime, state.panes && state.panes.rsx);
    }
  }

  /**
   * PAINT-ORDER-1 belt: older than painted tip is illegal for series.update.
   * Same-time is allowed. Not a tick-bar identity law.
   */
  function isOlderThanPaintedTip(state, candle) {
    if (!state || !candle) return false;
    const t = Number(candle.time);
    const tip = Number(state._lastRealCandleTime);
    return Number.isFinite(t) && Number.isFinite(tip) && t < tip;
  }

  function updateCandle(state, candle) {
    if (!state?.priceSeries || !candle) return;
    if (isOlderThanPaintedTip(state, candle)) return;
    const isNewBar = candle.time !== state._lastRealCandleTime;
    if (Array.isArray(state._realCandles) && state._realCandles.length) {
      if (state._realCandles[state._realCandles.length - 1]?.time === candle.time) {
        state._realCandles[state._realCandles.length - 1] = candle;
      } else {
        state._realCandles.push(candle);
      }
    } else {
      state._realCandles = [candle];
    }
    applyPriceSeriesUpdate(state, candle);
    if (state.volumeSeries && typeof toVolumeBars === 'function') {
      state.volumeSeries.update(toVolumeBars([candle])[0]);
    }
    if (isNewBar) {
      state._lastRealCandleTime = candle.time;
      refreshDecorationFromState(state);
      if (typeof SvpController !== 'undefined' && SvpController.onChart) {
        SvpController.onChart(state, 'close');
      }
    }
    if (typeof MAController !== 'undefined' && MAController.onChart) {
      MAController.onChart(state, isNewBar ? 'close' : 'forming');
    }
    if (typeof BBController !== 'undefined' && BBController.onChart) {
      BBController.onChart(state, isNewBar ? 'close' : 'forming');
    }
    if (typeof MoonController !== 'undefined' && MoonController.onChart) {
      MoonController.onChart(state, isNewBar ? 'close' : 'forming');
    }
    if (typeof WeekendController !== 'undefined' && WeekendController.onChart) {
      WeekendController.onChart(state, isNewBar ? 'close' : 'forming');
    }
  }

  function resolvePriceNavigatorDto(result) {
    if (!result) return null;
    if (result.navigators) {
      const n = result.navigators;
      if (n && n.price) return n.price;
      if (n && n.navigators && n.navigators.price) return n.navigators.price;
      if (n && Array.isArray(n.lines)) return n;
    }
    if (result.price && (result.price.lines || result.price.markers || result.price.backgroundZones)) {
      return result.price;
    }
    if (Array.isArray(result.lines) || Array.isArray(result.markers) || Array.isArray(result.backgroundZones)) {
      return result;
    }
    return null;
  }

  function mapPriceNavigatorLines(dto, candles, slotId) {
    const raw = Array.isArray(dto && dto.lines) ? dto.lines : [];
    const mapped = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.mapNavigatorLinesForChart === 'function')
      ? window.Mappers.mapNavigatorLinesForChart(raw, candles)
      : (typeof mapNavigatorLinesForChart === 'function' ? mapNavigatorLinesForChart(raw, candles) : []);
    if (typeof filterNavigatorLinesByTerm === 'function') {
      return filterNavigatorLinesByTerm(mapped, 'price', slotId);
    }
    return mapped;
  }

  function mapPriceNavigatorMarkers(dto, candles) {
    const raw = Array.isArray(dto && dto.markers) ? dto.markers : [];
    const fn = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.mapNavigatorMarkersForChart === 'function')
      ? window.Mappers.mapNavigatorMarkersForChart
      : (typeof mapNavigatorMarkersForChart === 'function' ? mapNavigatorMarkersForChart : null);
    return fn ? fn(raw, candles) : [];
  }

  function mapPriceNavigatorZones(dto) {
    const raw = Array.isArray(dto && dto.backgroundZones) ? dto.backgroundZones : [];
    const fn = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.mapNavigatorBackgroundZones === 'function')
      ? window.Mappers.mapNavigatorBackgroundZones
      : (typeof mapNavigatorBackgroundZones === 'function' ? mapNavigatorBackgroundZones : null);
    return fn ? fn(raw) : [];
  }

  function ensurePriceNavigatorPrimitive(state) {
    const series = state && state.priceSeries;
    if (!series || typeof series.attachPrimitive !== 'function') return null;
    if (typeof TrendlinePrimitive === 'undefined') return null;
    if (state._navPrimitive && state._navPrimitiveSeries === series) return state._navPrimitive;
    const primitive = new TrendlinePrimitive();
    try {
      series.attachPrimitive(primitive);
    } catch {
      return null;
    }
    state._navPrimitive = primitive;
    state._navPrimitiveSeries = series;
    return primitive;
  }

  function recordPriceNavigatorCoverage(state, dto, candles, lines, markers) {
    const times = (typeof window !== 'undefined' && window.liveColumnarStore
      && typeof window.liveColumnarStore.timesSec === 'function')
      ? window.liveColumnarStore.timesSec()
      : [];
    const packLines = Array.isArray(dto && dto.lines) ? dto.lines : [];
    const measureFn = (typeof window !== 'undefined' && window.Mappers
      && typeof window.Mappers.measureNavigatorCoverage === 'function')
      ? window.Mappers.measureNavigatorCoverage
      : (typeof measureNavigatorCoverage === 'function' ? measureNavigatorCoverage : null);
    if (!measureFn) return;
    const prim = state && state._navPrimitive;
    const snapshot = measureFn({
      storeTimesSec: times,
      fromMs: dto && dto._fromMs,
      toMs: dto && dto._toMs,
      packLines,
      mappedLines: lines,
      primitiveLines: prim && Array.isArray(prim._lines) ? prim._lines : lines,
      primitiveReceived: prim && Array.isArray(prim._lines) ? prim._lines.length : (lines || []).length,
      primitiveRendered: prim && prim._lastDrawStats ? prim._lastDrawStats.rendered : null,
    });
    snapshot.mapper.markerOutputCount = Array.isArray(markers) ? markers.length : 0;
    snapshot.columnarStore.candleArgCount = Array.isArray(candles) ? candles.length : 0;
    if (typeof window !== 'undefined') window.__navigatorCoverageV111 = snapshot;
  }

  function clearPriceNavigatorOverlay(state) {
    if (!state) return;
    if (state._navPrimitive && typeof state._navPrimitive.setData === 'function') {
      state._navPrimitive.setData([]);
      if (typeof state._navPrimitive.setBackgroundZones === 'function') {
        state._navPrimitive.setBackgroundZones([]);
      }
      if (typeof state._navPrimitive.setMarkers === 'function') {
        state._navPrimitive.setMarkers([]);
      }
    }
  }

  function applyPriceNavigatorOverlay(state, result, candles) {
    const dto = resolvePriceNavigatorDto(result);
    if (!dto) {
      clearPriceNavigatorOverlay(state);
      return [];
    }
    const primitive = ensurePriceNavigatorPrimitive(state);
    let lines = mapPriceNavigatorLines(dto, candles, state && state.slotId);
    const zones = mapPriceNavigatorZones(dto);
    let markers = mapPriceNavigatorMarkers(dto, candles);
    let visLines = true;
    let visBg = zones.length > 0;
    if (typeof window !== 'undefined' && window.NavigatorController
      && typeof window.NavigatorController.decorateOverlay === 'function') {
      const decorated = window.NavigatorController.decorateOverlay({
        dto, lines, zones, markers, slotId: state && state.slotId,
      });
      if (decorated) {
        if (Array.isArray(decorated.lines)) lines = decorated.lines;
        if (Array.isArray(decorated.markers)) markers = decorated.markers;
        if (typeof decorated.linesVisible === 'boolean') visLines = decorated.linesVisible;
        if (typeof decorated.backgroundVisible === 'boolean') visBg = decorated.backgroundVisible;
      }
    }
    if (primitive) {
      primitive.setData(lines);
      if (typeof primitive.setBackgroundZones === 'function') {
        primitive.setBackgroundZones(zones);
      }
      if (typeof primitive.setMarkers === 'function') {
        primitive.setMarkers(markers);
      }
      if (typeof primitive.setLinesVisible === 'function') primitive.setLinesVisible(visLines);
      if (typeof primitive.setBackgroundVisible === 'function') {
        primitive.setBackgroundVisible(visBg);
      }
    }
    recordPriceNavigatorCoverage(state, dto, candles, lines, markers);
    return markers;
  }

  function primaryTfIs15m() {
    if (typeof window === 'undefined' || window.currentTf == null) return false;
    return String(window.currentTf) === '15m';
  }

  /**
   * Shared STAR_PAIR hit. Pane-local x/y, same geometry as paint.
   */
  function wozduhStarOpenAtLocal(x, y) {
    if (!primaryTfIs15m()) return null;
    if (typeof WozduhCrossovers === 'undefined' || typeof WozduhCrossovers.canonicalOpenSec !== 'function') {
      return null;
    }
    const sec = Number(WozduhCrossovers.canonicalOpenSec(x, y));
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return sec;
  }

  function setWozduhStarCursor(on) {
    const state = primaryState();
    const el = paneHtmlElement(state && state.panes && state.panes.wozduh);
    if (!el || !el.style) return;
    el.style.cursor = on ? 'grab' : '';
  }

  function wozduhStarHitAtClient(clientX, clientY, slotId) {
    if (resolveSlotId(slotId) !== PRIMARY) return null;
    const state = primaryState();
    if (!state) return null;
    const pane = state.panes && state.panes.wozduh;
    const paneEl = paneHtmlElement(pane);
    const chart = slotChart(state);
    const chartEl = chart && typeof chart.chartElement === 'function' ? chart.chartElement() : null;
    if (!paneEl || !chartEl || typeof paneEl.getBoundingClientRect !== 'function'
        || typeof chartEl.getBoundingClientRect !== 'function') {
      return null;
    }
    const pr = paneEl.getBoundingClientRect();
    const cr = chartEl.getBoundingClientRect();
    if (!pr || !cr) return null;
    if (clientX < pr.left || clientX > pr.right || clientY < pr.top || clientY > pr.bottom) return null;
    return wozduhStarOpenAtLocal(clientX - cr.left, clientY - pr.top);
  }

  function updateWozduhStarHover(state, param) {
    if (!state || resolveSlotId(state.slotId) !== PRIMARY) return;
    if (!param || param.point == null) {
      setWozduhStarCursor(false);
      return;
    }
    const pane = state.panes && state.panes.wozduh;
    if (!pane) {
      setWozduhStarCursor(false);
      return;
    }
    if (typeof pane.paneIndex === 'function' && param.paneIndex != null) {
      const idx = Number(pane.paneIndex());
      if (Number.isFinite(idx) && Number(param.paneIndex) !== idx) {
        setWozduhStarCursor(false);
        return;
      }
    }
    const pt = wozduhPanePoint(state, param);
    setWozduhStarCursor(wozduhStarOpenAtLocal(pt.x, pt.y) != null);
  }

  /**
   * LWC v5 MouseEventParams.point is pane-local (x matches timeScale, y matches
   * series.priceToCoordinate). Subtracting the pane's offset vs the chart widget
   * only accidentally works when Wozduh is fullscreen (offset ≈ 0).
   */
  function wozduhPanePoint(state, param) {
    void state;
    return { x: param.point.x, y: param.point.y };
  }

  const ChartAdapter = {
    initLiveCharts(selectors) {
      if (typeof LightweightCharts === 'undefined') return false;
      if (primaryState()?.charts?.price) {
        if (typeof StarResearch !== 'undefined' && typeof StarResearch.bindChartClick === 'function') {
          StarResearch.bindChartClick();
        }
        return true;
      }
      _slots[PRIMARY] = buildLiveState(selectors, { slotId: PRIMARY });
      // ADR-023: LayoutController often attaches before charts exist — re-mirror owner now.
      if (typeof LayoutController !== 'undefined' && typeof LayoutController.apply === 'function') {
        LayoutController.apply();
      } else if (typeof paneLayout !== 'undefined' && paneLayout?.getBottomTimeAxisHostId) {
        setBottomTimeAxis(paneLayout.getBottomTimeAxisHostId());
      }
      if (typeof StarResearch !== 'undefined' && typeof StarResearch.bindChartClick === 'function') {
        StarResearch.bindChartClick();
      }
      return !!primaryState();
    },

    initSlot(slotId, selectors) {
      if (typeof LightweightCharts === 'undefined') return false;
      const id = resolveSlotId(slotId);
      if (id === PRIMARY) return ChartAdapter.initLiveCharts(selectors);
      if (_slots[id]?.charts?.price) {
        ChartAdapter.resizeSlot(id);
        return true;
      }
      const state = buildLiveState(selectors, { slotId: id });
      if (!state) return false;
      state.slotId = id;
      _slots[id] = state;
      return true;
    },

    resizeSlot(slotId) {
      const id = resolveSlotId(slotId);
      const state = slotState(id);
      const chart = slotChart(state);
      if (!chart || (typeof chart.resize !== 'function' && typeof chart.applyOptions !== 'function')) {
        return false;
      }
      const hostId = id === PRIMARY ? 'price-chart' : ('price-chart-' + id);
      const host = typeof document !== 'undefined' ? document.getElementById(hostId) : null;
      const box = chartStackBox(host) || host;
      if (!box || box.clientWidth <= 0 || box.clientHeight <= 0) return false;
      if (!applyChartSize(chart, box.clientWidth, box.clientHeight)) return false;
      requestNativeControlLayout(id);
      return true;
    },

    destroySlot(slotId) {
      const id = resolveSlotId(slotId);
      if (id === PRIMARY) return false;
      const state = _slots[id];
      if (!state) return false;
      if (state.ddrFactory && typeof state.ddrFactory.clear === 'function'
        && state.ddrFactory !== (typeof window !== 'undefined' ? window.DDRFactory : null)) {
        try { state.ddrFactory.clear(); } catch { /* */ }
      }
      if (Array.isArray(state._disposers)) {
        state._disposers.slice().forEach((fn) => {
          try { fn(); } catch { /* */ }
        });
      }
      const chart = slotChart(state);
      if (typeof TimelineDecoration !== 'undefined' && TimelineDecoration.disposeHost) {
        try { TimelineDecoration.disposeHost(chart); } catch { /* */ }
      }
      if (state.panes) {
        if (typeof WozduhExtremeBands !== 'undefined' && WozduhExtremeBands.disposeHost) {
          try { WozduhExtremeBands.disposeHost(state.panes.wozduh); } catch { /* */ }
        }
        if (typeof WozduhCrossovers !== 'undefined' && WozduhCrossovers.disposeHost) {
          try { WozduhCrossovers.disposeHost(state.panes.wozduh); } catch { /* */ }
        }
        if (typeof RsxScaleLines !== 'undefined' && RsxScaleLines.disposeHost) {
          try { RsxScaleLines.disposeHost(state.panes.rsx); } catch { /* */ }
        }
      }
      try { chart?.remove?.(); } catch { /* */ }
      delete _slots[id];
      if (typeof TimeCamera !== 'undefined' && typeof TimeCamera.destroy === 'function') {
        TimeCamera.destroy(id);
      }
      if (typeof DrawingController !== 'undefined' && typeof DrawingController.destroy === 'function') {
        DrawingController.destroy(id);
      }
      return true;
    },

    getPriceSeries(context) {
      const state = slotState(context);
      return state ? state.priceSeries : null;
    },

    /**
     * Price Navigator overlay on the primary price series.
     * Uses TrendlinePrimitive only (lines, zones, wick/HH/LL markers).
     * Does not attach a second createSeriesMarkers plugin on the price series.
     * TrendlinePrimitive only. Empty/unavailable results clear stale geometry.
     */
    setNavigatorOverlay(context, result, candles) {
      const id = resolveSlotId(context);
      const state = slotState(id);
      if (!state) return;
      const slotTf = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function')
        ? ChartSlot.timeframe(id)
        : '';
      const tf = slotTf || (id === PRIMARY && typeof window !== 'undefined' ? (window.currentTf || '') : '');
      const prefsOn = typeof NavigatorPrefs === 'undefined'
        || typeof NavigatorPrefs.isEnabled !== 'function'
        || NavigatorPrefs.isEnabled(id);
      if (!prefsOn) {
        applyPriceNavigatorOverlay(state, null, candles);
        return;
      }
      if (tf && typeof NavigatorPrefs !== 'undefined'
        && typeof NavigatorPrefs.isNavigatorTfSupported === 'function'
        && !NavigatorPrefs.isNavigatorTfSupported(tf)) {
        applyPriceNavigatorOverlay(state, null, candles);
        return;
      }
      applyPriceNavigatorOverlay(state, result, candles);
    },

    getPriceStyle() {
      return primaryState()?.priceStyle || currentPriceStyle();
    },

    getChartType() {
      return ChartAdapter.getPriceStyle();
    },

    /**
     * Swap the price visual on the existing live chart. Same OHLC window; no hydrate/camera.
     * @param {string} id
     */
    setPriceStyle(id) {
      if (!primaryState()?.charts?.price) return false;
      const next = normalizePriceStyle(id);
      const chart = primaryState().charts.price;
      const pricePane = primaryState().panes && primaryState().panes.price;
      if (primaryState().priceStyle === next && primaryState().priceSeries) return true;
      const painted = Array.isArray(primaryState()._realCandles) ? primaryState()._realCandles : [];
      const prev = primaryState().priceSeries;
      if (prev && typeof chart.removeSeries === 'function') {
        try { chart.removeSeries(prev); } catch { /* already detached */ }
      }
      const series = addPriceSeries(pricePane || chart, next, resolvePricePaneConfig());
      primaryState().priceSeries = series;
      primaryState().priceStyle = next;
      primaryState()._researchPrimitiveSeries = null;
      primaryState()._navPrimitiveSeries = null;
      if (painted.length) applyPriceSeriesData(primaryState(), painted);
      if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.refresh === 'function') {
        StarResearchOverlay.refresh();
      }
      return true;
    },

    setPriceStyleFor(slotId, id) {
      const state = slotState(slotId);
      if (!state?.charts?.price) return false;
      const next = normalizePriceStyle(id);
      const chart = state.charts.price;
      const pricePane = state.panes && state.panes.price;
      if (state.priceStyle === next && state.priceSeries) return true;
      const painted = Array.isArray(state._realCandles) ? state._realCandles : [];
      const prev = state.priceSeries;
      if (prev && typeof chart.removeSeries === 'function') {
        try { chart.removeSeries(prev); } catch { /* already detached */ }
      }
      const series = addPriceSeries(pricePane || chart, next, resolvePricePaneConfig());
      state.priceSeries = series;
      state.priceStyle = next;
      state._navPrimitiveSeries = null;
      if (painted.length) applyPriceSeriesData(state, painted);
      return true;
    },

    /**
     * Line paint only. No setData, no series swap, no hydrate.
     * No-op when the active visual is not line.
     */
    applyPriceLinePaint(opts) {
      if (!primaryState()?.priceSeries || primaryState().priceStyle !== 'line') return false;
      if (!opts || typeof primaryState().priceSeries.applyOptions !== 'function') return false;
      const next = {};
      if (opts.color != null) next.color = String(opts.color);
      const width = Number(opts.lineWidth);
      if (Number.isFinite(width)) next.lineWidth = width;
      if (!Object.keys(next).length) return false;
      primaryState().priceSeries.applyOptions(next);
      return true;
    },

    /**
     * Slot IChartApi. Optional second arg is a TEMP shim (DDR chapter):
     * getChart(ctx, 'rsx') === getChart(ctx) — not a second engine.
     */
    getChart(context, hostId) {
      void hostId;
      return slotChart(slotState(context));
    },

    getPane(context, hostId) {
      const state = slotState(context);
      if (!state || !state.panes) return null;
      const id = hostId === 'osc' ? 'wozduh' : (hostId || 'price');
      return state.panes[id] || null;
    },

    ddrFactory(context) {
      return ddrFactoryFor(context);
    },

    unionRequestedPlotIdsForStore,
    unionAllRequestedPlotIds,
    requestedPlotIdsByTimeframe,
    missingPlotIdsForStore,

    /**
     * M2-A recovery: PaneLayout membership → native pane presence.
     * Hide = chart.removePane (historical wrap hide). Show = addPane + remount
     * from already-hydrated DDR data. No refetch. Price host stays mounted.
     */
    applyNativePaneMembership(context, layoutState) {
      const state = slotState(context);
      if (!state || !state.panes) return false;
      const chart = slotChart(state);
      if (!chart) return false;
      const membershipState = layoutState && typeof layoutState === 'object'
        ? Object.assign({}, layoutState, { fullscreenPaneId: null })
        : layoutState;
      const participates = (typeof LayoutController !== 'undefined'
        && typeof LayoutController.participatesInStack === 'function')
        ? (hostId) => LayoutController.participatesInStack(membershipState, hostId)
        : (hostId) => {
          if (hostId === 'price') return true;
          const vis = Array.isArray(membershipState && membershipState.visible) ? membershipState.visible : [];
          return vis.indexOf(hostId) >= 0;
        };
      const slotId = resolveSlotId(context);
      const factory = ddrFactoryFor(slotId);
      const ctx = slotId === PRIMARY ? 'live' : slotId;

      const hideOsc = (hostId) => {
        const pane = state.panes[hostId];
        if (!pane) return;
        if (factory && typeof factory.releaseHost === 'function') factory.releaseHost(hostId);
        if (hostId === 'wozduh') {
          if (typeof WozduhExtremeBands !== 'undefined' && WozduhExtremeBands.disposeHost) {
            WozduhExtremeBands.disposeHost(pane);
          }
          if (typeof WozduhCrossovers !== 'undefined' && WozduhCrossovers.disposeHost) {
            WozduhCrossovers.disposeHost(pane);
          }
        }
        if (hostId === 'rsx' && typeof RsxScaleLines !== 'undefined' && RsxScaleLines.disposeHost) {
          RsxScaleLines.disposeHost(pane);
        }
        if (typeof ScaleController !== 'undefined' && typeof ScaleController.unregister === 'function') {
          ScaleController.unregister(ctx, scaleHostIdFor(slotId, hostId));
        }
        const idx = typeof pane.paneIndex === 'function' ? Number(pane.paneIndex()) : -1;
        if (typeof chart.removePane === 'function' && idx >= 0) {
          try { chart.removePane(idx); } catch { /* already gone */ }
        } else if (typeof pane.getHTMLElement === 'function') {
          const el = pane.getHTMLElement();
          if (el && el.style) el.style.display = 'none';
        }
        state.panes[hostId] = null;
      };

      const showOsc = (hostId) => {
        if (state.panes[hostId]) return;
        const listed = (typeof chart.panes === 'function') ? (chart.panes() || []) : [];
        const used = new Set();
        ['price', 'wozduh', 'rsx'].forEach((id) => {
          if (state.panes[id]) used.add(state.panes[id]);
        });
        let pane = listed.find((p) => p && !used.has(p)) || null;
        if (!pane) {
          if (listed.length >= 3) return;
          if (typeof chart.addPane !== 'function') return;
          pane = chart.addPane(true);
        }
        const want = hostId === 'wozduh' ? 1 : (state.panes.wozduh ? 2 : 1);
        if (pane && typeof pane.moveTo === 'function') {
          try { pane.moveTo(want); } catch { /* */ }
        }
        if (pane && typeof pane.setStretchFactor === 'function') {
          pane.setStretchFactor(NATIVE_PANE_STRETCH[hostId] || 1);
        }
        state.panes[hostId] = pane;
        const hostEl = oscHostElement(slotId, hostId);
        if (typeof ScaleController !== 'undefined' && typeof ScaleController.register === 'function') {
          ScaleController.register({
            context: ctx, hostId: scaleHostIdFor(slotId, hostId), chart, pane, host: hostEl, allowLog: false,
          });
        }
        // Wozduh DDR plots are scaleContribution ignore. Pane Auto lives on
        // Extreme Bands. Attach+seed that host before DDR, matching boot.
        // refreshOscillatorPaneChrome seeds RSX only (frozen).
        if (hostId === 'wozduh' && typeof WozduhExtremeBands !== 'undefined') {
          if (typeof WozduhExtremeBands.attach === 'function') WozduhExtremeBands.attach(pane, chart);
          if (typeof WozduhExtremeBands.refresh === 'function') {
            WozduhExtremeBands.refresh(state._lastRealCandleTime, pane);
          }
        }
        if (factory && typeof factory.buildPanes === 'function') {
          factory.buildPanes({
            [hostId]: { chart, pane, defaultPriceScaleId: 'right' },
          }, factory.manifest && factory.manifest.panes);
          const store = storeForSlot(slotId);
          const snap = store && typeof store.snapshot === 'function' ? store.snapshot() : null;
          if (snap && Array.isArray(snap.times) && snap.plots && typeof factory.hydrateFromColumnar === 'function') {
            factory.hydrateFromColumnar({
              times: snap.times,
              plots: snap.plots,
              sentinel: snap.sentinel,
            });
          }
          if (typeof factory.applyHydratedData === 'function') factory.applyHydratedData();
          if (hostId === 'wozduh' && Array.isArray(snap && snap.wozduhCrossovers)
            && typeof WozduhCrossovers !== 'undefined'
            && typeof WozduhCrossovers.setEvents === 'function') {
            ChartAdapter.remountWozduhCrossovers(slotId);
            WozduhCrossovers.setEvents(snap.wozduhCrossovers, pane);
          } else if (hostId === 'wozduh') {
            ChartAdapter.remountWozduhCrossovers(slotId);
          }
        } else if (hostId === 'wozduh') {
          ChartAdapter.remountWozduhCrossovers(slotId);
        }
        if (hostId === 'rsx' && typeof RsxScaleLines !== 'undefined' && RsxScaleLines.attach) {
          RsxScaleLines.attach(pane, chart);
        }
        const prevUpdating = _liveUpdating;
        _liveUpdating = true;
        try {
          refreshOscillatorPaneChrome(state);
          ChartAdapter.pinLiveTimeView(ctx);
        } finally {
          _liveUpdating = prevUpdating;
        }
      };

      ['wozduh', 'rsx'].forEach((id) => {
        if (participates(id)) showOsc(id);
        else hideOsc(id);
      });
      if (state._paneMax) {
        if (!state.panes[state._paneMax.id]) state._paneMax = null;
        else applyNativePaneMaximizeLayout(state.panes, state._paneMax.id);
      }
      reconcileSlotPanes(state);
      requestNativeControlLayout(ctx);
      return true;
    },

    /** After DDR mount so the overlay host is the last Wozduh series (dots above strokes). */
    remountWozduhCrossovers(context) {
      const state = slotState(context);
      const wozPane = state?.panes?.wozduh;
      if (!wozPane || typeof WozduhCrossovers === 'undefined') return false;
      const prevUpdating = _liveUpdating;
      _liveUpdating = true;
      let ok = false;
      try {
        if (typeof WozduhCrossovers.disposeHost === 'function') WozduhCrossovers.disposeHost(wozPane);
        else if (resolveSlotId(context) === PRIMARY && typeof WozduhCrossovers.dispose === 'function') {
          WozduhCrossovers.dispose();
        }
        ok = typeof WozduhCrossovers.attach === 'function'
          ? WozduhCrossovers.attach(wozPane, slotChart(state))
          : false;
        if (typeof WozduhCrossovers.refresh === 'function') {
          WozduhCrossovers.refresh(state._lastRealCandleTime, wozPane);
        }
      } finally {
        _liveUpdating = prevUpdating;
      }
      return ok;
    },

    requestNativeControlLayout,

    applyFullData(context, storeData, options = {}) {
      const state = slotState(context);
      if (!state) return;
      paintCandles(state, storeData?.candles || [], {
        skipDecoration: options.skipDecoration === true,
      });
    },

    /** ADR-027 whitespace strip — call after camera settle on LEFT prepend. */
    refreshLiveDecoration() {
      if (!primaryState()) return;
      refreshDecorationFromState(primaryState());
      refreshRulerOverlay();
      // Overlay waits for pinLiveTimeView (committed VIEW). Do not paint here.
    },

    /** After DDR setData: RSX chrome host firstValue on the indexed RSX timeline. */
    refreshOscillatorPaneChrome(context) {
      const state = (context == null || context === '')
        ? primaryState()
        : slotState(context);
      if (!state) return;
      refreshOscillatorPaneChrome(state);
    },

    /**
     * After oscillator setData, LWC may fit Wozduh independently.
     * Re-apply TimeCamera VIEW on all panes even when commit is not dirty.
     * Must run while `_liveUpdating` so pane echo cannot proposeFromPane.
     */
    pinLiveTimeView(context) {
      const state = slotState(context);
      if (!state?.charts) return false;
      const cam = cameraForSlot(context);
      if (!cam || typeof cam.getCanonical !== 'function') return false;
      const c = cam.getCanonical();
      if (!c || !isFiniteLogicalRange(c.visibleRange)) return false;
      applyCommittedCamera({
        visibleRange: c.visibleRange,
        barSpacing: c.barSpacing,
        rightOffset: c.rightOffset,
        sourceHostId: 'system',
      }, state);
      return true;
    },

    /**
     * Hard pin visible logical range on all live panes (no rightOffset/decoration).
     * Used by LEFT prepend restore immediately after setData.
     */
    forceVisibleLogicalRange(context, range) {
      const state = slotState(context);
      if (!state?.charts) return false;
      if (!isFiniteLogicalRange(range)) return false;
      const expected = { from: range.from, to: range.to };
      const charts = uniqueSlotCharts(state);
      charts.forEach((chart) => {
        try {
          chart.timeScale().setVisibleLogicalRange(expected);
        } catch { /* */ }
      });
      const cam = cameraForSlot(context);
      if (cam && typeof cam.commit === 'function') {
        if (typeof cam.beginPreserveTransaction === 'function') {
          cam.beginPreserveTransaction();
        }
        const ok = cam.commit({
          visibleRange: expected,
          sourceHostId: 'system',
          rangeOnly: true,
        }, {
          force: true,
        });
        if (!ok && typeof cam.releasePreserveTransaction === 'function') {
          cam.releasePreserveTransaction();
        }
      }
      return true;
    },

    applyDelta(context, delta) {
      const state = slotState(context);
      if (!state || !delta) return false;
      // Shot 11E: compositor may pass a boundary chain (close tip → open new bar).
      if (Array.isArray(delta)) {
        let any = false;
        for (let i = 0; i < delta.length; i++) {
          if (ChartAdapter.applyDelta(context, delta[i]) !== false) any = true;
        }
        return any;
      }
      if (!delta.candle) return false;
      if (isOlderThanPaintedTip(state, delta.candle)) return false;
      const barCount = Number.isFinite(delta.barCount) ? delta.barCount : 0;
      if (barCount <= 1) {
        const candles = delta.candle ? [delta.candle] : [];
        paintCandles(state, candles);
        refreshDrawingOverlay();
        return true;
      }
      updateCandle(state, delta.candle);
      return true;
    },

    setLiveUpdating(flag) {
      _liveUpdating = !!flag;
    },

    /** Read-only: compositor/setData in flight. Same SSOT as pane range-echo skip. */
    isLiveUpdating() {
      return _liveUpdating === true;
    },

    /**
     * Human VIEW commits only. LWC/paint echoes must not be wired here.
     * @param {((range: {from:number,to:number}, slotId?: string) => void)|null} fn
     */
    setUserViewCommit(fn) {
      _onUserViewCommit = typeof fn === 'function' ? fn : null;
      return true;
    },

    getVisibleLogicalRange(context) {
      const state = slotState(context);
      if (!state?.charts?.price) return null;
      return state.charts.price.timeScale().getVisibleLogicalRange();
    },

    setVisibleLogicalRange(context, range, options = {}) {
      const state = slotState(context);
      if (!state || !isFiniteLogicalRange(range)) return;
      // Debt #80: 0×0 host → LWC NaN scale. Gate on THIS slot, not primary #price-chart.
      const id = resolveSlotId(context);
      const hostId = id === PRIMARY ? 'price-chart' : ('price-chart-' + id);
      const host = typeof document !== 'undefined' ? document.getElementById(hostId) : null;
      const stack = host && host.closest ? host.closest('.charts-stack') : null;
      const box = stack || host;
      if (box && (box.clientWidth <= 0 || box.clientHeight <= 0)) return;
      const bag = { visibleRange: range, barSpacing: null, rightOffset: null };
      const cam = cameraForSlot(id);
      if (!cam || typeof cam.commit !== 'function') {
        applyCommittedCamera(bag, state);
        return;
      }
      cam.commit({
        visibleRange: range,
        sourceHostId: 'system',
      });
    },

    /** System / compositor path: spacing + rightOffset without inventing a range. */
    commitTimeCamera(patch) {
      if (typeof TimeCamera === 'undefined') {
        applyCommittedCamera({
          visibleRange: patch?.visibleRange || null,
          barSpacing: patch?.barSpacing ?? null,
          rightOffset: patch?.rightOffset ?? null,
        });
        return false;
      }
      return TimeCamera.commit({
        ...patch,
        sourceHostId: patch?.sourceHostId || 'system',
      });
    },

    /** ADR-021 P3 — hover via InteractionController (no policy here). */
    setHoveredPane(hostId) {
      if (typeof InteractionController === 'undefined') return false;
      if (hostId == null || hostId === '') {
        return InteractionController.onPointerLeave();
      }
      return InteractionController.onPointerEnter(hostId);
    },

    applyCrosshairVisibility(map) {
      if (!primaryState()) return;
      applyHorzVisibility(primaryState(), map);
    },

    /**
     * ADR-026 — peer crosshair apply (native time path or logical guide).
     * @param {string} sourceHostId
     * @param {{ logical: number, time?: *|null }} pos
     */
    renderPeerCrosshair(sourceHostId, pos) {
      if (!primaryState()) return;
      applyPeerCrosshair(primaryState(), sourceHostId, pos);
    },

    /** @deprecated ADR-026 — use renderPeerCrosshair({ logical, time? }) */
    syncCrosshairTime(_sourceHostId, _time) {
      /* Legacy time-only API cannot represent empty space — no-op. */
    },

    /**
     * ADR-023 — apply PaneLayout bottom time-axis owner (mirror only).
     * @param {string} ownerHostId
     */
    setBottomTimeAxis(ownerHostId) {
      setBottomTimeAxis(ownerHostId);
    },

    /**
     * RSX-SIGNAL-1: Bull/Bear markers from factual events on line_rsx.
     * Color/shape come from the wire annotation (projector), not from decision.
     */
    applyLiveAnnotationLayer(storeData, opts) {
      const factory = (opts && opts.factory)
        || ddrFactoryFor(opts && opts.context)
        || ((typeof window !== 'undefined') ? window.DDRFactory : null);
      if (!factory || typeof factory.getSeries !== 'function') return;
      const series = factory.getSeries('line_rsx');
      const sink = seriesMarkerSink(series);
      if (!sink) return;
      const mask = Number.isFinite(opts?.visibilityMask) ? opts.visibilityMask : 127;
      const sourceVisible = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.rsxAnnotationSourceVisible === 'function')
        ? window.Mappers.rsxAnnotationSourceVisible
        : (typeof rsxAnnotationSourceVisible === 'function' ? rsxAnnotationSourceVisible : () => true);
      const toMarker = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.annotationToNativeMarker === 'function')
        ? window.Mappers.annotationToNativeMarker
        : (typeof annotationToNativeMarker === 'function' ? annotationToNativeMarker : null);
      const paneOf = (typeof window !== 'undefined' && window.Mappers && typeof window.Mappers.normalizeAnnotationPane === 'function')
        ? window.Mappers.normalizeAnnotationPane
        : (p) => (p === 'price' || p === 'wozduh' ? p : 'rsx');
      const anns = Array.isArray(storeData?.annotations) ? storeData.annotations : [];
      const markers = [];
      for (let i = 0; i < anns.length; i++) {
        const ann = anns[i];
        if (paneOf(ann?.pane || ann?.Pane) !== 'rsx') continue;
        const src = ann?.source || ann?.Source || '';
        const pattern = ann?.pattern || ann?.Pattern || '';
        if (!sourceVisible(src, mask, pattern)) continue;
        const m = toMarker ? toMarker(ann) : null;
        if (!m) continue;
        const marker = {
          time: m.time,
          position: m.position,
          color: m.color,
          shape: m.shape,
        };
        if (m.text) marker.text = m.text;
        markers.push(marker);
      }
      markers.sort((a, b) => a.time - b.time);
      try {
        sink.setMarkers(markers);
      } catch {
        /* series may be detached */
      }
    },

    /**
     * Wozduh pane click, pane-local point. Research decides whether it is a Star.
     * One IChartApi after LWC 5: ignore other panes. Does not read or write the camera.
     */
    onWozduhClick(fn) {
      if (typeof fn !== 'function' || !primaryState()) return false;
      const chart = primaryState().charts && primaryState().charts.wozduh;
      if (!chart || typeof chart.subscribeClick !== 'function') return false;
      primaryState()._wozduhClickFn = fn;
      if (primaryState()._wozduhClick) return true;
      const handler = (param) => {
        if (!param || param.point == null) return;
        const state = primaryState();
        if (!state) return;
        const pane = state.panes && state.panes.wozduh;
        if (pane && typeof pane.paneIndex === 'function' && param.paneIndex != null) {
          const idx = Number(pane.paneIndex());
          if (Number.isFinite(idx) && Number(param.paneIndex) !== idx) return;
        }
        const pt = wozduhPanePoint(state, param);
        if (wozduhStarOpenAtLocal(pt.x, pt.y) == null) return;
        const next = state._wozduhClickFn;
        if (typeof next !== 'function') return;
        next(pt);
      };
      chart.subscribeClick(handler);
      primaryState()._wozduhClick = handler;
      return true;
    },

    /**
     * Selected-star research marks on the price series.
     * Does not read the camera and does not write a range.
     */
    applyResearchMarkers(markers) {
      const state = primaryState();
      if (!state) return false;
      state._researchMarkers = Array.isArray(markers) ? markers.slice() : [];
      return flushPriceMarkers(state);
    },

    applyBacktestOverlay(payload) {
      const data = payload || {};
      const markers = Array.isArray(data.markers) ? data.markers : [];
      const levels = Array.isArray(data.levels) ? data.levels : [];
      let ok = true;
      Object.keys(_slots).forEach((id) => {
        const state = _slots[id];
        if (!state) return;
        state._backtestMarkers = markers.slice();
        if (!flushPriceMarkers(state)) ok = false;
        applyBacktestLevels(state, levels);
      });
      return ok;
    },

    parseBacktestMarkerId(id) {
      return parseBacktestMarkerId(id);
    },

    onBacktestMarkerClick(fn) {
      if (typeof fn !== 'function') return false;
      let bound = false;
      Object.keys(_slots).forEach((id) => {
        const state = _slots[id];
        const chart = slotChart(state);
        if (!chart || typeof chart.subscribeClick !== 'function') return;
        if (state._btClick) return;
        const handler = (param) => {
          const hid = param && (param.hoveredObjectId || param.hoveredObjectID);
          const parsed = parseBacktestMarkerId(hid);
          if (!parsed) return;
          fn(parsed);
        };
        chart.subscribeClick(handler);
        state._btClick = handler;
        bound = true;
      });
      return bound;
    },

    /**
     * OHLC high/low at a unix-second candle time. Display only.
     */
    candleHighLowAt(timeSec) {
      const store = (typeof window !== 'undefined') ? window.liveColumnarStore : null;
      if (!store || timeSec == null) return null;
      const snap = typeof store.snapshot === 'function' ? store.snapshot() : null;
      const times = snap?.times;
      const highs = snap?.candles?.high;
      const lows = snap?.candles?.low;
      if (!Array.isArray(times) || !Array.isArray(highs) || !Array.isArray(lows)) return null;
      const want = Number(timeSec);
      if (!Number.isFinite(want)) return null;
      let lo = 0;
      let hi = times.length - 1;
      let idx = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const t = Number(times[mid]);
        if (t === want) {
          idx = mid;
          break;
        }
        if (t < want) lo = mid + 1;
        else hi = mid - 1;
      }
      if (idx < 0) return null;
      const high = Number(highs[idx]);
      const low = Number(lows[idx]);
      if (!Number.isFinite(high) || !Number.isFinite(low)) return null;
      return { high, low };
    },

    /**
     * Prepared SVP occurrences. The chart paints them; it does not bin volume.
     * An empty list clears the overlay.
     */
    setSessionProfiles(context, sessions, style) {
      const state = slotState(context);
      const series = state && state.priceSeries;
      if (!series || typeof series.attachPrimitive !== 'function') return false;
      if (typeof SvpPrimitive === 'undefined') return false;
      if (!state._svpPrimitive || state._svpPrimitiveSeries !== series) {
        const primitive = new SvpPrimitive();
        try {
          series.attachPrimitive(primitive);
        } catch {
          return false;
        }
        state._svpPrimitive = primitive;
        state._svpPrimitiveSeries = series;
      }
      state._svpPrimitive.setData(Array.isArray(sessions) ? sessions : [], style || null);
      return true;
    },

    /**
     * Prepared SMA/EMA points for one chart slot. Does not calculate averages.
     * lines: [{ id, color, width, points: [{ time, value }] }]
     * The price pane is an LWC 5 pane: series are added with LwcSeries.add,
     * the same path as the price and volume series. addLineSeries is v4 only.
     */
    realCandleCount(context) {
      const candles = slotState(context)?._realCandles;
      return Array.isArray(candles) ? candles.length : 0;
    },

    /** Loaded chart window. endMs is the last candle open time, not the live tip. */
    loadedCandleWindow(context) {
      const candles = slotState(context)?._realCandles;
      if (!Array.isArray(candles) || !candles.length) return null;
      const last = Number(candles[candles.length - 1].time);
      if (!Number.isFinite(last) || last <= 0) return null;
      return { count: candles.length, endMs: last > 1e12 ? last : Math.round(last * 1000) };
    },

    /**
     * Prepared SMA/EMA points for one chart slot. Does not calculate averages.
     * Drawn on the price series. No line-series setData, so the time scale
     * is not asked to move.
     */
    setMovingAverages(context, lines) {
      const state = slotState(context);
      const series = state && state.priceSeries;
      const chart = slotChart(state);
      if (!state || !series || typeof series.attachPrimitive !== 'function') return false;
      if (state._maSeries && chart && typeof chart.removeSeries === 'function') {
        state._maSeries.forEach((old) => {
          try { chart.removeSeries(old); } catch { /* already gone */ }
        });
        state._maSeries = null;
      }
      if (typeof MAPrimitive === 'undefined') return false;
      if (!state._maPrimitive || state._maPrimitiveSeries !== series) {
        const primitive = new MAPrimitive();
        try {
          series.attachPrimitive(primitive);
        } catch {
          return false;
        }
        state._maPrimitive = primitive;
        state._maPrimitiveSeries = series;
      }
      const first = state._realCandles && state._realCandles[0] && Number(state._realCandles[0].time);
      const prepared = (Array.isArray(lines) ? lines : []).map((line) => ({
        id: line.id,
        color: line.color,
        width: line.width,
        style: line.style,
        points: maPlotPoints(line.points).filter((point) => !Number.isFinite(first) || point.time >= first),
      }));
      state._maPrimitive.setLines(prepared);
      return true;
    },

    /**
     * Prepared Bollinger points for one chart. Basis, upper, lower, and the fill
     * are one drawing on the price series. No time-scale series.
     */
    setBollinger(context, band) {
      const state = slotState(context);
      const series = state && state.priceSeries;
      if (!state || !series || typeof series.attachPrimitive !== 'function') return false;
      if (typeof BBPrimitive === 'undefined') return false;
      if (!state._bbPrimitive || state._bbPrimitiveSeries !== series) {
        const primitive = new BBPrimitive();
        try {
          series.attachPrimitive(primitive);
        } catch {
          return false;
        }
        state._bbPrimitive = primitive;
        state._bbPrimitiveSeries = series;
      }
      const first = state._realCandles && state._realCandles[0] && Number(state._realCandles[0].time);
      const keep = (points) => (Array.isArray(points) ? points : []).filter((point) => {
        const time = Number(point && point.time);
        const value = Number(point && point.value);
        return Number.isFinite(time) && Number.isFinite(value) && (!Number.isFinite(first) || time >= first);
      });
      const next = band ? {
        basis: keep(band.basis),
        upper: keep(band.upper),
        lower: keep(band.lower),
        style: band.style || null,
      } : null;
      state._bbPrimitive.setBand(next && next.upper.length ? next : null);
      return true;
    },

    /** Prepared moon tint and event circles. One drawing on the price series. */
    setMoon(context, data) {
      const state = slotState(context);
      const series = state && state.priceSeries;
      if (!state || !series || typeof series.attachPrimitive !== 'function') return false;
      if (typeof MoonPrimitive === 'undefined') return false;
      if (!state._moonPrimitive || state._moonPrimitiveSeries !== series) {
        const primitive = new MoonPrimitive();
        try {
          series.attachPrimitive(primitive);
        } catch {
          return false;
        }
        state._moonPrimitive = primitive;
        state._moonPrimitiveSeries = series;
      }
      const bars = data && Array.isArray(data.bars) ? data.bars : [];
      const events = data && Array.isArray(data.events) ? data.events : [];
      state._moonPrimitive.setData(bars.length ? { bars, events, style: data.style || null } : null);
      return true;
    },

    /** Prepared weekend rectangles. One drawing on the price series. */
    setWeekend(context, data) {
      const state = slotState(context);
      const series = state && state.priceSeries;
      if (!state || !series || typeof series.attachPrimitive !== 'function') return false;
      if (typeof WeekendPrimitive === 'undefined') return false;
      if (!state._weekendPrimitive || state._weekendPrimitiveSeries !== series) {
        const primitive = new WeekendPrimitive();
        try {
          series.attachPrimitive(primitive);
        } catch {
          return false;
        }
        state._weekendPrimitive = primitive;
        state._weekendPrimitiveSeries = series;
      }
      const ranges = data && Array.isArray(data.ranges) ? data.ranges : [];
      state._weekendPrimitive.setData(ranges.length ? { ranges, style: data.style || null } : null);
      return true;
    },

    /**
     * Yellow Star Sync guide on this slot's price pane and indicator panes.
     * data is { decisionAt, openMs } or null to hide.
     */
    setStarSyncLine(slotId, data) {
      const state = slotState(slotId);
      if (!state) return false;
      if (!data && (!state._starSyncLines || !state._starSyncLines.length)) return true;
      if (typeof StarSyncLinePrimitive === 'undefined') return false;
      if (!state._starSyncLines || !state._starSyncLines.length) {
        const lines = [];
        if (state.priceSeries && typeof state.priceSeries.attachPrimitive === 'function') {
          try {
            const primitive = new StarSyncLinePrimitive();
            state.priceSeries.attachPrimitive(primitive);
            lines.push(primitive);
          } catch { /* keep other panes */ }
        }
        const hostOpts = {
          title: '',
          color: 'rgba(0,0,0,0)',
          lineWidth: 1,
          lineVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
          priceScaleId: 'right',
        };
        if (typeof ScaleContribution !== 'undefined' && typeof ScaleContribution.createAutoscaleProvider === 'function') {
          const provider = ScaleContribution.createAutoscaleProvider({ type: 'ignore' });
          if (typeof provider === 'function') hostOpts.autoscaleInfoProvider = provider;
        }
        ['wozduh', 'rsx'].forEach((name) => {
          const pane = state.panes && state.panes[name];
          if (!pane) return;
          let series = null;
          try {
            series = (typeof LwcSeries !== 'undefined' && typeof LwcSeries.add === 'function')
              ? LwcSeries.add(pane, 'line', hostOpts)
              : (typeof pane.addLineSeries === 'function' ? pane.addLineSeries(hostOpts) : null);
          } catch {
            series = null;
          }
          if (!series || typeof series.attachPrimitive !== 'function') return;
          try {
            const primitive = new StarSyncLinePrimitive();
            series.attachPrimitive(primitive);
            lines.push(primitive);
          } catch { /* skip this pane */ }
        });
        state._starSyncLines = lines;
      }
      const payload = data && Number(data.decisionAt) > 0 ? data : null;
      (state._starSyncLines || []).forEach((primitive) => {
        if (primitive && typeof primitive.setData === 'function') primitive.setData(payload);
      });
      return true;
    },

    /** Same price series. A replaced series (style swap) is attached again. */
    attachResearchPrimitive(primitive) {
      const series = primaryState()?.priceSeries;
      if (!series || typeof series.attachPrimitive !== 'function' || !primitive) return false;
      if (primaryState()._researchPrimitive === primitive && primaryState()._researchPrimitiveSeries === series) return true;
      try {
        series.attachPrimitive(primitive);
        primaryState()._researchPrimitive = primitive;
        primaryState()._researchPrimitiveSeries = series;
        return true;
      } catch {
        return false;
      }
    },

    /** ADR-025 — toolbar / Escape / tab switch. */
    toggleRuler,
    resetRuler,
    setRulerCursor,
    renderRuler,

    /** Chapter 1/2/3C — Drawing owner tools. */
    toggleTrendline,
    toggleFib,
    toggleFrvp,
    toggleHideDrawings,
    toggleDrawOnAllCharts,
    resetTrendlineTool,
    setDrawingCursor,
    refreshDrawingOverlay,
    renderDrawings,
    openFibSettings,
    closeFibSettings,
    openTrendSettings,
    closeTrendSettings,
    openFrvpSettings,
    closeFrvpSettings,
    discardDrawingDialogs,
    drawingSettingsOpen,
    refreshFrvpProfile,

    isInitialized(context) {
      return !!slotState(context)?.charts?.price;
    },

    paneIdAtClient,
    toggleNativePaneMaximize,
    reconcileNativePanes(context) {
      return reconcileSlotPanes(slotState(context));
    },
    nativePaneMaximizeId(slotId) {
      const st = slotState(slotId);
      return (st && st._paneMax && st._paneMax.id) || null;
    },

    PRIMARY,
    resolveSlotId,
    slotCount() {
      return Object.keys(_slots).length;
    },
    sameSlot(a, b) {
      return slotState(a) === slotState(b) && slotState(a) != null;
    },
  };

  if (typeof window !== 'undefined') window.ChartAdapter = ChartAdapter;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ChartAdapter,
      applyPriceNavigatorOverlay,
      resolvePriceNavigatorDto,
    };
  }
})();
