/**
 * Draws prepared Bollinger basis, upper, lower, and the fill between the outer bands.
 * It does not call setData and does not write the time scale.
 */
(function (global) {
  'use strict';

  const COLORS = { basis: '#2962FF', upper: '#F23645', lower: '#089981' };

  function xy(timeScale, series, point) {
    const x = timeScale.timeToCoordinate(point.time);
    const y = series.priceToCoordinate(point.value);
    if (x == null || y == null) return null;
    return { x, y };
  }

  function stroke(ctx, timeScale, series, points, color, style) {
    if (!points || !points.length) return;
    ctx.beginPath();
    let open = false;
    points.forEach((point) => {
      const at = xy(timeScale, series, point);
      if (!at) {
        open = false;
        return;
      }
      if (!open) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
      open = true;
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash(style === 'dashed' ? [6, 4] : (style === 'dotted' ? [1, 3] : []));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function transparent(color) {
    const hex = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '';
    if (!hex) return color || 'rgba(33, 150, 243, 0.05)';
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', 0.05)';
  }

  function fillBand(ctx, timeScale, series, upper, lower, color) {
    if (!upper || !lower || upper.length < 2 || lower.length < 2) return;
    ctx.beginPath();
    let open = false;
    upper.forEach((point) => {
      const at = xy(timeScale, series, point);
      if (!at) return;
      if (!open) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
      open = true;
    });
    for (let i = lower.length - 1; i >= 0; i -= 1) {
      const at = xy(timeScale, series, lower[i]);
      if (!at) continue;
      ctx.lineTo(at.x, at.y);
    }
    ctx.closePath();
    ctx.fillStyle = transparent(color);
    ctx.fill();
  }

  function resolvePlots(style) {
    const src = style || {};
    const plot = (name, fallback) => {
      const row = src[name] || {};
      return {
        show: row.show !== false,
        color: row.color || fallback,
        style: row.style || 'solid',
      };
    };
    const background = src.background || {};
    return {
      basis: plot('basis', COLORS.basis),
      upper: plot('upper', COLORS.upper),
      lower: plot('lower', COLORS.lower),
      background: {
        show: background.show !== false,
        color: background.color || 'rgba(33, 150, 243, 0.05)',
      },
    };
  }

  class BBPaneRenderer {
    constructor(source) { this._source = source; }

    draw(target) {
      const source = this._source;
      if (!source._chart || !source._series || !source._band) return;
      const timeScale = source._chart.timeScale();
      const series = source._series;
      const band = source._band;
      target.useMediaCoordinateSpace(({ context: ctx }) => {
        const view = resolvePlots(band.style);
        const basis = view.basis;
        const upper = view.upper;
        const lower = view.lower;
        const background = view.background;
        if (background.show !== false) fillBand(ctx, timeScale, series, band.upper, band.lower, background.color);
        if (basis.show) stroke(ctx, timeScale, series, band.basis, basis.color, basis.style);
        if (upper.show) stroke(ctx, timeScale, series, band.upper, upper.color, upper.style);
        if (lower.show) stroke(ctx, timeScale, series, band.lower, lower.color, lower.style);
      });
    }
  }

  class BBPrimitive {
    constructor() {
      this._band = null;
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneView = { renderer: () => new BBPaneRenderer(this) };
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

    setBand(band) {
      this._band = band && Array.isArray(band.upper) && band.upper.length ? band : null;
      if (this._requestUpdate) this._requestUpdate();
    }
  }

  global.BBPrimitive = BBPrimitive;
  global.BBResolvePlots = resolvePlots;
  if (typeof module !== 'undefined' && module.exports) module.exports = { resolvePlots };
})(typeof window !== 'undefined' ? window : globalThis);
