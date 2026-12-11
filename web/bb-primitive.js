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

  function stroke(ctx, timeScale, series, points, color) {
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
    ctx.stroke();
  }

  function fillBand(ctx, timeScale, series, upper, lower) {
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
    ctx.fillStyle = 'rgba(33, 150, 243, 0.05)';
    ctx.fill();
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
        fillBand(ctx, timeScale, series, band.upper, band.lower);
        stroke(ctx, timeScale, series, band.basis, COLORS.basis);
        stroke(ctx, timeScale, series, band.upper, COLORS.upper);
        stroke(ctx, timeScale, series, band.lower, COLORS.lower);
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
})(typeof window !== 'undefined' ? window : globalThis);
