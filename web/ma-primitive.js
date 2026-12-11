/**
 * Draws prepared moving-average points on the price series.
 * It does not call setData and does not read or write the time scale range.
 */
(function (global) {
  'use strict';

  class MAPaneRenderer {
    constructor(source) { this._source = source; }

    draw(target) {
      const source = this._source;
      const chart = source._chart;
      const series = source._series;
      const lines = source._lines;
      if (!chart || !series || !lines || !lines.length) return;
      const timeScale = chart.timeScale();
      target.useMediaCoordinateSpace(({ context: ctx }) => {
        lines.forEach((line) => strokeLine(ctx, timeScale, series, line));
      });
    }
  }

  function strokeLine(ctx, timeScale, series, line) {
    const points = line && line.points;
    if (!points || !points.length) return;
    ctx.beginPath();
    let open = false;
    points.forEach((point) => {
      const x = timeScale.timeToCoordinate(point.time);
      const y = series.priceToCoordinate(point.value);
      if (x == null || y == null) {
        open = false;
        return;
      }
      if (!open) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      open = true;
    });
    ctx.strokeStyle = line.color || '#2962FF';
    ctx.lineWidth = line.width || 2;
    ctx.setLineDash(line.style === 'dashed' ? [6, 4] : (line.style === 'dotted' ? [1, 3] : []));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  class MAPrimitive {
    constructor() {
      this._lines = [];
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._paneView = {
        renderer: () => new MAPaneRenderer(this),
      };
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

    setLines(lines) {
      this._lines = Array.isArray(lines) ? lines : [];
      if (this._requestUpdate) this._requestUpdate();
    }
  }

  global.MAPrimitive = MAPrimitive;
})(typeof window !== 'undefined' ? window : globalThis);
