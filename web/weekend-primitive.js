/**
 * Draws prepared weekend rectangles on the price series.
 * It does not call series setData and does not write the time scale.
 */
(function (global) {
  'use strict';

  const BORDER = '#0000FF';
  const FILL = '#0000FF';
  const TRANSPARENCY = 80;

  function rgba(hex, alpha) {
    const text = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex) : FILL;
    const value = parseInt(text.slice(1), 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function xOf(timeScale, ms) {
    const sec = Math.floor(Number(ms) / 1000);
    if (!Number.isFinite(sec)) return null;
    const direct = timeScale.timeToCoordinate(sec);
    if (direct != null && Number.isFinite(direct)) return direct;
    // CloseTime is not a bar open. Interpolate on the visible unix-second scale.
    const range = timeScale.getVisibleRange && timeScale.getVisibleRange();
    if (!range) return null;
    const from = Number(range.from);
    const to = Number(range.to);
    const x1 = timeScale.timeToCoordinate(from);
    const x2 = timeScale.timeToCoordinate(to);
    if (x1 == null || x2 == null || !Number.isFinite(from) || !Number.isFinite(to) || to === from) return null;
    return x1 + ((sec - from) * (x2 - x1)) / (to - from);
  }

  function paint(ctx, timeScale, series, data) {
    const ranges = data && data.ranges;
    if (!ranges || !ranges.length) return;
    const style = data.style || {};
    const fill = style.fill || FILL;
    const border = style.border || BORDER;
    let transparency = Number(style.transparency);
    if (!Number.isFinite(transparency)) transparency = TRANSPARENCY;
    const alpha = Math.max(0, Math.min(1, (100 - transparency) / 100));
    ranges.forEach((box) => {
      const x1 = xOf(timeScale, box.leftMs);
      const x2 = xOf(timeScale, box.rightMs);
      const yHigh = series.priceToCoordinate(box.high);
      const yLow = series.priceToCoordinate(box.low);
      if (x1 == null || x2 == null || yHigh == null || yLow == null) return;
      const left = Math.min(x1, x2);
      const width = Math.max(Math.abs(x2 - x1), 1);
      const top = Math.min(yHigh, yLow);
      const height = Math.max(Math.abs(yLow - yHigh), 1);
      ctx.fillStyle = rgba(fill, alpha);
      ctx.fillRect(left, top, width, height);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.strokeRect(left + 0.5, top + 0.5, Math.max(width - 1, 1), Math.max(height - 1, 1));
    });
  }

  class WeekendPaneRenderer {
    constructor(source) { this._source = source; }

    draw(target) {
      const source = this._source;
      if (!source._chart || !source._series || !source._data) return;
      const timeScale = source._chart.timeScale();
      const series = source._series;
      const data = source._data;
      target.useMediaCoordinateSpace(({ context: ctx }) => {
        paint(ctx, timeScale, series, data);
      });
    }
  }

  class WeekendPrimitive {
    constructor() {
      this._data = null;
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneView = { renderer: () => new WeekendPaneRenderer(this) };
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
      const ranges = data && Array.isArray(data.ranges) ? data.ranges : [];
      if (!ranges.length) {
        this._data = null;
      } else {
        this._data = { ranges, style: data.style || null };
      }
      if (this._requestUpdate) this._requestUpdate();
    }
  }

  global.WeekendPrimitive = WeekendPrimitive;
})(typeof window !== 'undefined' ? window : globalThis);
