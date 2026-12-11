/**
 * Draws prepared moon-phase tints and event circles on the price series.
 * It does not call setData and does not write the time scale.
 */
(function (global) {
  'use strict';

  const WAXING = '#2962FF';
  const WANING = '#FFFFFF';
  // Diameter matches TradingView plotshape size.normal. The center sits one
  // radius plus a gap away from the wick, in screen pixels, so zoom does not
  // change the spacing.
  const MARKER_DIAMETER = 20;
  const MARKER_GAP = 20;

  function rgba(hex, alpha) {
    const text = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex) : '';
    const value = parseInt((text || '#000000').slice(1), 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function paint(ctx, timeScale, series, data, height) {
    const bars = data && data.bars;
    const events = data && data.events;
    if (!bars || !bars.length) return;
    const style = data.style || {};
    const waxing = style.waxing || WAXING;
    const waning = style.waning || WANING;
    const showBackground = style.background !== false;
    const newMoon = style.newMoon || { show: true, position: 'above' };
    const fullMoon = style.fullMoon || { show: true, position: 'below' };
    if (showBackground) {
      bars.forEach((bar, i) => {
        const x1 = timeScale.timeToCoordinate(bar.time);
        const next = bars[i + 1];
        const x2 = next ? timeScale.timeToCoordinate(next.time) : null;
        if (x1 == null) return;
        const right = x2 == null ? x1 + 6 : x2;
        ctx.fillStyle = bar.phase === -1 ? rgba(waning, 0.05) : rgba(waxing, 0.05);
        ctx.fillRect(Math.min(x1, right), 0, Math.max(Math.abs(right - x1), 1), height);
      });
    }
    (events || []).forEach((event) => {
      const full = event.event === -1;
      const marker = full ? fullMoon : newMoon;
      if (marker.show === false) return;
      const above = marker.position !== 'below';
      const x = timeScale.timeToCoordinate(event.time);
      const price = above ? event.high : event.low;
      const y = series.priceToCoordinate(price);
      if (x == null || y == null) return;
      const radius = MARKER_DIAMETER / 2;
      const lift = radius + MARKER_GAP;
      const cy = above ? y - lift : y + lift;
      ctx.beginPath();
      ctx.arc(x, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = full ? rgba(waning, 0.5) : rgba(waxing, 0.5);
      ctx.fill();
    });
  }

  class MoonPaneRenderer {
    constructor(source) { this._source = source; }

    draw(target) {
      const source = this._source;
      if (!source._chart || !source._series || !source._data) return;
      const timeScale = source._chart.timeScale();
      const series = source._series;
      const data = source._data;
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
        paint(ctx, timeScale, series, data, mediaSize.height);
      });
    }
  }

  class MoonPrimitive {
    constructor() {
      this._data = null;
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneView = { renderer: () => new MoonPaneRenderer(this) };
    }

    attached(param) {
      this._chart = param.chart;
      this._series = param.series;
      this._requestUpdate = param.requestUpdate;
    }

    detached() {
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
    }

    updateAllViews() {}

    paneViews() { return [this._paneView]; }

    setData(data) {
      const bars = data && Array.isArray(data.bars) ? data.bars : [];
      if (!bars.length) {
        this._data = null;
      } else {
        this._data = {
          bars,
          events: data.events || [],
          style: data.style || null,
        };
      }
      if (this._requestUpdate) this._requestUpdate();
    }
  }

  global.MoonPrimitive = MoonPrimitive;
})(typeof window !== 'undefined' ? window : globalThis);
