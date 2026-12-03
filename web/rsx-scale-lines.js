/**
 * RSX-SCALE-1 + RSX-PANE-AUTOSCALE-OWNER-1
 * Dotted 30 / 50 / 70 pane chrome. Sibling of WozduhExtremeBands.
 * Private host + ISeriesPrimitive. Not DDR, not store, not settings.
 *
 * The host also owns the pane Auto domain (bounded [-5, 105]). Plot visibility
 * must not remove that contributor. Public: attach / refresh / dispose /
 * applyCrosshairTime. refresh() seeds one priced host point for priceToCoordinate.
 */
(function (global) {
  'use strict';

  const LEVELS = Object.freeze({ low: 30, mid: 50, high: 70 });

  /** RSX pane Auto domain. Same box as Wozduh. Not a per-plot contribution. */
  const PANE_DOMAIN = Object.freeze({ type: 'bounded', min: -5, max: 105 });

  /** Seed for priceToCoordinate of guides/crosshair. Autoscale uses PANE_DOMAIN, not this value. */
  const HOST_VALUE = 50;
  /** Match Wozduh dotted scale strokes. */
  const STROKE = 'rgba(120, 123, 134, 0.85)';
  const DOTTED_DASH = [1, 2];

  function paneDomainProvider() {
    const api = global.ScaleContribution;
    if (api && typeof api.createAutoscaleProvider === 'function') {
      const p = api.createAutoscaleProvider(PANE_DOMAIN);
      if (typeof p === 'function') return p;
    }
    return () => ({
      priceRange: { minValue: PANE_DOMAIN.min, maxValue: PANE_DOMAIN.max },
    });
  }

  function detachSeries(api, series) {
    if (!series) return;
    if (api && typeof api.removeSeries === 'function') {
      try { api.removeSeries(series); return; } catch { /* */ }
    }
    if (typeof series.remove === 'function') {
      try { series.remove(); } catch { /* */ }
    }
  }

  function hostSeriesOptions() {
    return {
      title: '',
      color: 'rgba(0,0,0,0)',
      lineWidth: 1,
      lineVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
      priceScaleId: 'right',
      autoscaleInfoProvider: paneDomainProvider(),
    };
  }

  class RsxScaleLinesRenderer {
    constructor(source) {
      this._source = source;
    }

    draw(target) {
      const series = this._source._series;
      if (!series || typeof series.priceToCoordinate !== 'function') return;
      if (typeof target.useMediaCoordinateSpace !== 'function') return;
      const y30 = series.priceToCoordinate(LEVELS.low);
      const y50 = series.priceToCoordinate(LEVELS.mid);
      const y70 = series.priceToCoordinate(LEVELS.high);
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
        if (!ctx || !mediaSize) return;
        const w = mediaSize.width;
        if (!(w > 0)) return;
        strokeDotted(ctx, w, y30);
        strokeDotted(ctx, w, y50);
        strokeDotted(ctx, w, y70);
      });
    }
  }

  function strokeDotted(ctx, width, y) {
    if (y == null || !Number.isFinite(y)) return;
    ctx.strokeStyle = STROKE;
    ctx.lineWidth = 1;
    ctx.setLineDash(DOTTED_DASH);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  class RsxScaleLinesPaneView {
    constructor(source) {
      this._source = source;
      this._renderer = new RsxScaleLinesRenderer(source);
    }

    update() {}

    renderer() {
      return this._renderer;
    }

    zOrder() {
      return 'bottom';
    }
  }

  class RsxScaleLinesPrimitive {
    constructor() {
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneViews = [new RsxScaleLinesPaneView(this)];
    }

    attached(param) {
      this._chart = param && param.chart ? param.chart : null;
      this._series = param && param.series ? param.series : null;
      this._requestUpdate = param && param.requestUpdate ? param.requestUpdate : null;
    }

    detached() {
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
    }

    paneViews() {
      return this._paneViews;
    }

    updateAllViews() {
      this._paneViews.forEach((view) => view.update());
    }
  }

  /** @type {{ chart: object, series: object, primitive: RsxScaleLinesPrimitive }[]} */
  let attachments = [];

  function findAttachment(chart) {
    for (let i = 0; i < attachments.length; i++) {
      const att = attachments[i];
      if (att.chart === chart) return att;
      if (att.primitive && att.primitive._chart === chart) return att;
    }
    return null;
  }

  function attach(chart, chartApi) {
    if (!chart) return false;
    const canAdd = (typeof LwcSeries !== 'undefined' && typeof LwcSeries.add === 'function')
      || typeof chart.addLineSeries === 'function'
      || typeof chart.addSeries === 'function';
    if (!canAdd) return false;
    if (findAttachment(chart)) return true;
    const api = (chartApi && typeof chartApi.removeSeries === 'function') ? chartApi : chart;
    let series;
    try {
      series = (typeof LwcSeries !== 'undefined' && LwcSeries.add)
        ? LwcSeries.add(chart, 'line', hostSeriesOptions())
        : chart.addLineSeries(hostSeriesOptions());
    } catch {
      return false;
    }
    if (!series || typeof series.attachPrimitive !== 'function') {
      detachSeries(api, series);
      return false;
    }
    const primitive = new RsxScaleLinesPrimitive();
    try {
      series.attachPrimitive(primitive);
    } catch {
      detachSeries(api, series);
      return false;
    }
    attachments.push({ chart, series, primitive, api });
    return true;
  }

  function attachmentMatches(att, host) {
    if (!host) return true;
    if (att.chart === host) return true;
    if (att.primitive && att.primitive._chart === host) return true;
    return false;
  }

  function refresh(realTipTime, host) {
    if (!attachments.length) return false;
    let time = realTipTime;
    if (time != null && typeof time === 'object' && Object.prototype.hasOwnProperty.call(time, 'time')) {
      time = time.time;
    }
    if (time == null || time === '') return false;
    const n = Number(time);
    if (Number.isFinite(n) && String(n) === String(time)) time = n;
    const point = { time, value: HOST_VALUE };
    let ok = false;
    for (let i = 0; i < attachments.length; i++) {
      if (!attachmentMatches(attachments[i], host)) continue;
      const series = attachments[i].series;
      if (!series || typeof series.setData !== 'function') continue;
      try {
        series.setData([point]);
        ok = true;
      } catch { /* disposed */ }
    }
    return ok;
  }

  /**
   * ChartAdapter-only: native LWC crosshair on this pane via the private host.
   * Series stays private — no getter. Y is pane chrome, not indicator data.
   */
  function applyCrosshairTime(chart, time, price) {
    const att = findAttachment(chart);
    if (!att?.series || !chart || time == null) return false;
    if (typeof chart.setCrosshairPosition !== 'function') return false;
    let y = Number(price);
    if (!Number.isFinite(y)) y = HOST_VALUE;
    try {
      chart.setCrosshairPosition(y, time, att.series);
      return true;
    } catch {
      return false;
    }
  }

  function detachOne(att) {
    const series = att && att.series;
    const primitive = att && att.primitive;
    try {
      if (series && typeof series.detachPrimitive === 'function' && primitive) {
        series.detachPrimitive(primitive);
      }
    } catch { /* */ }
    detachSeries(att && (att.api || att.chart), series);
  }

  function disposeHost(host) {
    if (!host || !attachments.length) return false;
    const keep = [];
    let removed = false;
    for (let i = 0; i < attachments.length; i++) {
      if (attachmentMatches(attachments[i], host)) {
        detachOne(attachments[i]);
        removed = true;
      } else {
        keep.push(attachments[i]);
      }
    }
    attachments = keep;
    return removed;
  }

  function dispose() {
    if (!attachments.length) return false;
    const prev = attachments;
    attachments = [];
    for (let i = 0; i < prev.length; i++) detachOne(prev[i]);
    return true;
  }

  function _resetForTests() {
    attachments = [];
  }

  const api = {
    attach,
    refresh,
    dispose,
    disposeHost,
    applyCrosshairTime,
    LEVELS,
    PANE_DOMAIN,
    HOST_VALUE,
    STROKE,
    DOTTED_DASH,
    _resetForTests,
    _hostSeriesOptionsForTests: hostSeriesOptions,
    _attachmentCountForTests: () => attachments.length,
    _RsxScaleLinesPrimitive: RsxScaleLinesPrimitive,
  };

  global.RsxScaleLines = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
