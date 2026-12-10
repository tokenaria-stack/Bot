/**
 * Paints prepared SVP occurrences. Does not select bars or rebin volume.
 */
(function (global) {
  'use strict';

  function histogramLayouts(session, style) {
    const vap = session && session.vap;
    if (!vap || !Array.isArray(vap.volume) || !vap.volume.length) return [];
    let max = 0;
    vap.volume.forEach((v) => {
      if (Number(v) > max) max = Number(v);
    });
    const width = Number(style && style.histogramWidth) || 0.38;
    return vap.volume.map((v, i) => ({
      priceLow: vap.binLow[i],
      priceHigh: vap.binHigh[i],
      span: max > 0 ? (Number(v) / max) * width : 0,
    }));
  }

  class SvpPaneRenderer {
    constructor(source) { this._source = source; }

    draw(target) {
      const source = this._source;
      const chart = source._chart;
      const series = source._series;
      const sessions = source._sessions;
      const style = source._style;
      if (!chart || !series || !sessions || !sessions.length || !style) return;
      const timeScale = chart.timeScale();
      target.useMediaCoordinateSpace(({ context: ctx }) => {
        sessions.forEach((session) => drawSession(ctx, timeScale, series, session, style));
      });
    }
  }

  function xOf(timeScale, ms) {
    const sec = Math.floor(Number(ms) / 1000);
    if (!Number.isFinite(sec)) return null;
    const direct = timeScale.timeToCoordinate(sec);
    if (direct != null && Number.isFinite(direct)) return direct;
    const range = timeScale.getVisibleRange && timeScale.getVisibleRange();
    if (!range) return null;
    const from = Number(range.from);
    const to = Number(range.to);
    const x1 = timeScale.timeToCoordinate(from);
    const x2 = timeScale.timeToCoordinate(to);
    if (x1 == null || x2 == null || !Number.isFinite(from) || !Number.isFinite(to) || to === from) return null;
    return x1 + ((sec - from) * (x2 - x1)) / (to - from);
  }

  function yOf(series, price) {
    const y = series.priceToCoordinate(price);
    return y == null ? null : y;
  }

  function drawSession(ctx, timeScale, series, session, style) {
    const x1 = xOf(timeScale, session.leftMs);
    const x2 = xOf(timeScale, session.rightMs);
    const yHigh = yOf(series, session.high);
    const yLow = yOf(series, session.low);
    if (x1 == null || x2 == null || yHigh == null || yLow == null) return;
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const top = Math.min(yHigh, yLow);
    const bottom = Math.max(yHigh, yLow);
    const width = Math.max(right - left, 1);
    const color = session.color || '#2962FF';
    const boxAlpha = 1 - (Number(session.transparency) >= 0 ? Number(session.transparency) : 85) / 100;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, Math.max(bottom - top, 1));
    ctx.clip();
    if (style.showBoxes !== false) {
      ctx.globalAlpha = boxAlpha;
      ctx.fillStyle = color;
      ctx.fillRect(left, top, width, Math.max(bottom - top, 1));
      ctx.globalAlpha = 1;
    }
    if (style.border && style.showBoxes !== false) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Number(session.borderWidth) || 1;
      ctx.setLineDash([]);
      ctx.strokeRect(left + 0.5, top + 0.5, Math.max(width - 1, 1), Math.max(bottom - top - 1, 1));
    }
    if (style.showLineFill !== false) {
      const yOpen = yOf(series, session.openPrice);
      const yClose = yOf(series, session.closePrice);
      if (yOpen != null && yClose != null) {
        const fillT = Number(style.lineFillTransparency);
        ctx.globalAlpha = 1 - (Number.isFinite(fillT) ? fillT : 88) / 100;
        ctx.fillStyle = color;
        ctx.fillRect(left, Math.min(yOpen, yClose), width, Math.max(Math.abs(yClose - yOpen), 1));
        ctx.globalAlpha = 1;
      }
    }
    if (style.showHistogram !== false) {
      histogramLayouts(session, style).forEach((row) => {
        const y1 = yOf(series, row.priceHigh);
        const y2 = yOf(series, row.priceLow);
        if (y1 == null || y2 == null) return;
        const barW = Math.max(width * row.span, 0);
        const x = style.histogramSide === 'left' ? left : right - barW;
        ctx.globalAlpha = 1 - (Number(session.histogramTransparency) || 0) / 100;
        ctx.fillStyle = session.histogramColor || color;
        ctx.fillRect(x, Math.min(y1, y2), barW, Math.max(Math.abs(y2 - y1), 1));
        ctx.globalAlpha = 1;
      });
    }
    const vap = session.vap || {};
    if (style.showPOC !== false) hLine(ctx, series, left, right, vap.pocPrice, session.pocColor || color, dashOf(session.pocStyle, []), session.pocWidth);
    if (style.showVAH !== false) hLine(ctx, series, left, right, vap.vah, session.vahColor || color, dashOf(session.vaStyle, [4, 3]), session.vahWidth);
    if (style.showVAL !== false) hLine(ctx, series, left, right, vap.val, session.vahColor || color, dashOf(session.vaStyle, [4, 3]), session.vahWidth);
    if (style.showOpenClose !== false) {
      const openDash = dashOf(session.lineStyle, [6, 4]);
      hLine(ctx, series, left, right, session.openPrice, session.lineColor || color, openDash, session.lineWidth);
      hLine(ctx, series, left, right, session.closePrice, session.lineColor || color, openDash, session.lineWidth);
    }
    if (style.showAverage !== false) {
      hLine(ctx, series, left, right, session.averageClose, session.averageColor || color, dashOf(session.averageStyle, [1, 3]), session.averageWidth);
    }
    ctx.restore();
    if (style.showName !== false && session.name) {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(String(session.name), left + 4, bottom + 4);
      ctx.restore();
    }
  }

  function dashOf(name, fallback) {
    if (name === 'solid') return [];
    if (name === 'dashed') return [6, 4];
    if (name === 'dotted') return [1, 3];
    if (name === 'va-dashed') return [4, 3];
    return fallback;
  }

  function hLine(ctx, series, left, right, price, color, dash, width) {
    const y = yOf(series, price);
    if (y == null || !Number.isFinite(Number(price))) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Number(width) > 0 ? Number(width) : 1;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.restore();
  }

  class SvpPrimitive {
    constructor() {
      this._sessions = [];
      this._style = null;
      this._chart = null;
      this._series = null;
      this._requestUpdate = null;
      this._renderer = new SvpPaneRenderer(this);
      this._paneView = { renderer: () => this._renderer, zOrder: () => 'top' };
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

    setData(sessions, style) {
      this._sessions = Array.isArray(sessions) ? sessions : [];
      this._style = style || null;
      if (typeof this._requestUpdate === 'function') this._requestUpdate();
    }

    paneViews() { return [this._paneView]; }

    updateAllViews() {}
  }

  global.SvpPrimitive = SvpPrimitive;
  global.svpHistogramLayouts = histogramLayouts;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SvpPrimitive, svpHistogramLayouts: histogramLayouts };
  }
})(typeof window !== 'undefined' ? window : globalThis);
