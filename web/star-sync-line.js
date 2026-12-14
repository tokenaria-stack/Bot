/**
 * Vertical Star Sync guide. Draws at a candle open time on one pane.
 * TimeCamera does not own this overlay.
 */
(function (global) {
  'use strict';

  const COLOR = '#f0b429';

  function timeSec(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (typeof ChartDataStore !== 'undefined' && typeof ChartDataStore.msToChartSec === 'function') {
      return ChartDataStore.msToChartSec(n);
    }
    return Math.floor(n / 1000);
  }

  class StarSyncLineRenderer {
    constructor(source) {
      this._source = source;
    }

    draw(target) {
      const source = this._source;
      const chart = source._chart;
      const data = source._data;
      if (!chart || !data || typeof target.useBitmapCoordinateSpace !== 'function') return;
      const openMs = Number(data.openMs != null ? data.openMs : data.decisionAt);
      const sec = timeSec(openMs);
      if (sec == null) return;
      const ts = typeof chart.timeScale === 'function' ? chart.timeScale() : null;
      if (!ts || typeof ts.timeToCoordinate !== 'function') return;
      target.useBitmapCoordinateSpace((scope) => {
        const ctx = scope.context;
        if (!ctx) return;
        let x = null;
        try { x = ts.timeToCoordinate(sec); } catch { x = null; }
        if (x == null || !Number.isFinite(x)) return;
        const hr = scope.horizontalPixelRatio || 1;
        const height = scope.bitmapSize ? scope.bitmapSize.height : 0;
        ctx.beginPath();
        ctx.strokeStyle = COLOR;
        ctx.lineWidth = Math.max(1, hr);
        ctx.moveTo(Math.round(x * hr) + 0.5, 0);
        ctx.lineTo(Math.round(x * hr) + 0.5, height);
        ctx.stroke();
      });
    }
  }

  class StarSyncLinePrimitive {
    constructor() {
      this._data = null;
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneView = {
        renderer: () => new StarSyncLineRenderer(this),
        zOrder: () => 'top',
        update() {},
      };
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
      return [this._paneView];
    }

    updateAllViews() {}

    setData(data) {
      const decisionAt = Number(data && data.decisionAt);
      const openMs = Number(data && data.openMs);
      if (!Number.isFinite(decisionAt) || decisionAt <= 0) {
        this._data = null;
      } else {
        this._data = {
          decisionAt,
          openMs: Number.isFinite(openMs) && openMs > 0 ? openMs : decisionAt,
        };
      }
      if (typeof this._requestUpdate === 'function') this._requestUpdate();
    }
  }

  StarSyncLinePrimitive.COLOR = COLOR;
  global.StarSyncLinePrimitive = StarSyncLinePrimitive;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StarSyncLinePrimitive;
  }
})(typeof window !== 'undefined' ? window : globalThis);
