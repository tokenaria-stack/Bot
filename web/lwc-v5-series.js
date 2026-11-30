/**
 * LWC 5 series constructors. Falls back to v4 addXSeries for Node mocks.
 * Does not route by pane — callers pass chart or pane as `host`.
 */
(function (global) {
  'use strict';

  function defs() {
    const L = typeof LightweightCharts !== 'undefined' ? LightweightCharts : null;
    if (!L) return null;
    return {
      candles: L.CandlestickSeries,
      bars: L.BarSeries,
      line: L.LineSeries,
      area: L.AreaSeries,
      histogram: L.HistogramSeries,
    };
  }

  function add(host, kind, opts) {
    if (!host) return null;
    const map = defs();
    const def = map && map[kind];
    if (def && typeof host.addSeries === 'function') {
      return host.addSeries(def, opts || {});
    }
    const v4 = {
      candles: 'addCandlestickSeries',
      bars: 'addBarSeries',
      line: 'addLineSeries',
      area: 'addAreaSeries',
      histogram: 'addHistogramSeries',
    }[kind];
    if (v4 && typeof host[v4] === 'function') return host[v4](opts || {});
    if (typeof host.addLineSeries === 'function') return host.addLineSeries(opts || {});
    return null;
  }

  const api = { add, defs };
  global.LwcSeries = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
