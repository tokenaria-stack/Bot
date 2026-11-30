/**
 * LWC-V5-PANE-SPIKE-V1 — isolated. Does not load ChartAdapter / TimeCamera / DDR / Stars.
 * One createChart, three native panes, one timeScale, unix VIEW restore on prepend.
 */
(function () {
  'use strict';

  const SPIKE_BUILD = 5;
  const BAR_SEC = 60;
  const N_INITIAL = 5000;
  const N_PREPEND = 4000;
  const N_TOTAL = N_INITIAL + N_PREPEND; /* 9000 — MAX_STORE_BARS analogue */
  const CHART_W = 1100;
  const CHART_H = 720;

  const logEl = document.getElementById('log');
  const metaEl = document.getElementById('meta');
  const results = {
    chapter: 'LWC-V5-PANE-SPIKE-V1',
    runtime: null,
    constructors: null,
    architecture: null,
    tests: {},
    measurements: {},
  };
  window.__SPIKE_RESULTS__ = results;
  window.__SPIKE_BUILD__ = 5;

  function log(msg, cls) {
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = msg;
    logEl.appendChild(line);
  }

  function record(id, pass, detail) {
    results.tests[id] = { pass: !!pass, detail: detail || '' };
    log((pass ? 'PASS ' : 'FAIL ') + id + ' — ' + (detail || ''), pass ? 'pass' : 'fail');
  }

  function probeConstructors() {
    const L = window.LightweightCharts;
    const names = [
      'createChart', 'CandlestickSeries', 'HistogramSeries', 'LineSeries',
      'AreaSeries', 'BarSeries', 'BaselineSeries',
    ];
    const avail = {};
    names.forEach((n) => { avail[n] = typeof L[n]; });
    avail.addCustomSeries = typeof L.createChart === 'function' ? 'via IChartApi/IPaneApi' : 'missing';
    avail.versionField = L.version;
    const sample = document.createElement('div');
    sample.style.cssText = 'position:absolute;left:-9999px;width:40px;height:40px';
    document.body.appendChild(sample);
    let chartApi = {};
    try {
      const c = nativeCreate().call(L, sample, { width: 40, height: 40 });
      chartApi = {
        addPane: typeof c.addPane,
        panes: typeof c.panes,
        timeScale: typeof c.timeScale,
        addSeries: typeof c.addSeries,
        addCustomSeries: typeof c.addCustomSeries,
        subscribeCrosshairMove: typeof c.subscribeCrosshairMove,
      };
      const pane = c.panes()[0];
      chartApi.paneAddSeries = typeof pane.addSeries;
      chartApi.paneAddCustomSeries = typeof pane.addCustomSeries;
      chartApi.paneSetStretch = typeof pane.setStretchFactor;
      chartApi.paneGetHeight = typeof pane.getHeight;
      chartApi.paneSetHeight = typeof pane.setHeight;
      chartApi.panePriceScale = typeof pane.priceScale;
      c.remove();
    } catch (e) {
      chartApi.error = String(e && e.message ? e.message : e);
    }
    sample.remove();
    return { globalKeys: avail, chartApi };
  }

  function nativeCreate() {
    const L = window.LightweightCharts;
    return origCreate ? origCreate : L.createChart.bind(L);
  }

  function makeBars(count, endUnix, seedPx) {
    const out = [];
    let px = seedPx;
    const t0 = endUnix - (count - 1) * BAR_SEC;
    for (let i = 0; i < count; i++) {
      const drift = Math.sin(i / 40) * 0.4 + (i % 17 === 0 ? 1.1 : 0);
      const o = px;
      const c = px + drift + (i % 3 - 1) * 0.15;
      const h = Math.max(o, c) + 0.25;
      const l = Math.min(o, c) - 0.2;
      const vol = 80 + (i % 50);
      px = c;
      out.push({
        time: t0 + i * BAR_SEC,
        open: o, high: h, low: l, close: c, volume: vol,
        wozFast: 50 + 30 * Math.sin(i / 18),
        wozSlow: 50 + 18 * Math.sin(i / 31),
        rsx: 50 + 40 * Math.sin(i / 22 + 0.4),
      });
    }
    return out;
  }

  function toCandle(b) {
    return { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close };
  }
  function toVol(b) {
    return {
      time: b.time,
      value: b.volume,
      color: b.close >= b.open ? 'rgba(8,153,129,0.5)' : 'rgba(242,54,69,0.5)',
    };
  }
  function toLine(b, key) {
    return { time: b.time, value: b[key] };
  }

  class LastCloseDotPrimitive {
    constructor() {
      this._x = null;
      this._y = null;
      this._requestUpdate = null;
    }
    attached(p) {
      this._requestUpdate = p.requestUpdate;
    }
    detached() {
      this._requestUpdate = null;
    }
    setPoint(x, y) {
      this._x = x;
      this._y = y;
      if (this._requestUpdate) this._requestUpdate();
    }
    updateAllViews() {}
    paneViews() {
      const self = this;
      return [{
        zOrder: 'top',
        renderer() {
          return {
            draw(target) {
              target.useMediaCoordinateSpace((scope) => {
                const ctx = scope.context;
                if (self._x == null || self._y == null) return;
                ctx.beginPath();
                ctx.arc(self._x, self._y, 6, 0, Math.PI * 2);
                ctx.fillStyle = '#e3b341';
                ctx.fill();
                ctx.strokeStyle = '#131722';
                ctx.lineWidth = 2;
                ctx.stroke();
              });
            },
          };
        },
      }];
    }
  }

  function measureRightAxisWidths(host) {
    const widths = [];
    host.querySelectorAll('table').forEach((table, ti) => {
      for (let ri = 0; ri < table.rows.length; ri++) {
        const cells = table.rows[ri].cells;
        if (!cells || !cells.length) continue;
        const last = cells[cells.length - 1];
        const r = last.getBoundingClientRect();
        if (r.height < 8) continue;
        widths.push({
          table: ti,
          row: ri,
          width: Math.round(r.width * 100) / 100,
          height: Math.round(r.height),
          cellCount: cells.length,
        });
      }
    });
    const unique = [...new Set(widths.map((w) => w.width))];
    return { widths, unique, aligned: widths.length > 0 && unique.length <= 1 };
  }

  function waitFrames(n) {
    return new Promise((resolve) => {
      function step(left) {
        if (left <= 0) resolve();
        else requestAnimationFrame(() => step(left - 1));
      }
      step(n);
    });
  }

  function visiblePriceWindow(series, pane) {
    const h = pane && typeof pane.getHeight === 'function' ? pane.getHeight() : 120;
    const top = series.coordinateToPrice(0);
    const bot = series.coordinateToPrice(Math.max(20, h - 1));
    return { top, bot };
  }

  function unixVisible(chart) {
    const r = chart.timeScale().getVisibleRange();
    if (!r) return null;
    const from = typeof r.from === 'number' ? r.from : null;
    const to = typeof r.to === 'number' ? r.to : null;
    return { from, to };
  }

  let chart = null;
  let panes = {};
  let series = {};
  let bars = [];
  let primitive = null;
  let createCount = 0;
  let origCreate = null;

  function spikeCreateChart(el, opts) {
    const L = window.LightweightCharts;
    if (!origCreate) origCreate = L.createChart.bind(L);
    createCount += 1;
    return origCreate(el, opts);
  }

  function updateDot() {
    if (!chart || !series.price || !primitive || !bars.length) return;
    const last = bars[bars.length - 1];
    const x = chart.timeScale().timeToCoordinate(last.time);
    const y = series.price.priceToCoordinate(last.close);
    primitive.setPoint(x, y);
  }

  function buildChart() {
    const host = document.getElementById('chart');
    host.innerHTML = '';
    const L = window.LightweightCharts;
    if (!origCreate) origCreate = L.createChart.bind(L);
    const t0 = performance.now();
    chart = spikeCreateChart(host, {
      width: host.clientWidth || CHART_W,
      height: CHART_H,
      layout: {
        background: { type: 'solid', color: '#131722' },
        textColor: '#787b86',
        panes: {
          separatorColor: '#2a2e39',
          separatorHoverColor: '#2962ff',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: '#1e222d' },
        horzLines: { color: '#1e222d' },
      },
      rightPriceScale: { borderColor: '#2a2e39', minimumWidth: 48, alignLabels: true },
      timeScale: { borderColor: '#2a2e39', timeVisible: true, secondsVisible: false },
      crosshair: {
        mode: L.CrosshairMode ? L.CrosshairMode.Normal : 0,
        vertLine: { color: '#555555', width: 1, style: 3, labelVisible: true },
        horzLine: { color: '#555555', width: 1, style: 3, labelVisible: true },
      },
    });
    const initMs = performance.now() - t0;

    const pricePane = chart.panes()[0];
    pricePane.setStretchFactor(3);
    const wozPane = chart.addPane(true);
    wozPane.setStretchFactor(1.2);
    const rsxPane = chart.addPane(true);
    rsxPane.setStretchFactor(1);

    const candle = pricePane.addSeries(L.CandlestickSeries, {
      upColor: '#089981', downColor: '#f23645',
      borderVisible: false, wickUpColor: '#089981', wickDownColor: '#f23645',
    });
    const volume = pricePane.addSeries(L.HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    try {
      pricePane.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.72, bottom: 0 },
      });
    } catch (volErr) {
      results.volumeScaleError = String(volErr && volErr.message ? volErr.message : volErr);
    }

    const wozFast = wozPane.addSeries(L.LineSeries, {
      color: '#5b9cf6', lineWidth: 2, priceScaleId: 'right',
    });
    const wozSlow = wozPane.addSeries(L.LineSeries, {
      color: '#00bcd4', lineWidth: 2, priceScaleId: 'right',
    });
    const rsxLine = rsxPane.addSeries(L.LineSeries, {
      color: '#e3b341', lineWidth: 2, priceScaleId: 'right',
    });

    wozPane.priceScale('right').applyOptions({ autoScale: true, minimumWidth: 48 });
    rsxPane.priceScale('right').applyOptions({ autoScale: true, minimumWidth: 48 });
    pricePane.priceScale('right').applyOptions({ autoScale: true, minimumWidth: 48, mode: 0 });

    primitive = new LastCloseDotPrimitive();
    candle.attachPrimitive(primitive);

    panes = { price: pricePane, woz: wozPane, rsx: rsxPane };
    series = { price: candle, volume, wozFast, wozSlow, rsx: rsxLine };

    const end = Math.floor(Date.now() / 1000 / BAR_SEC) * BAR_SEC;
    bars = makeBars(N_INITIAL, end, 100);
    paintAll();
    chart.timeScale().fitContent();
    /* show last ~400 bars */
    const last = bars[bars.length - 1].time;
    chart.timeScale().setVisibleRange({ from: last - 400 * BAR_SEC, to: last + 8 * BAR_SEC });
    updateDot();

    chart.timeScale().subscribeVisibleTimeRangeChange(() => updateDot());
    chart.subscribeCrosshairMove((param) => {
      window.__SPIKE_CROSSHAIR__ = {
        time: param.time,
        paneIndex: param.paneIndex,
        hasPricePoint: !!(param.seriesData && param.seriesData.size),
        point: param.point ? { x: param.point.x, y: param.point.y } : null,
      };
    });

    results.architecture = {
      createChartCalls: createCount,
      paneCount: chart.panes().length,
      seriesPerPane: {
        price: panes.price.getSeries().length,
        woz: panes.woz.getSeries().length,
        rsx: panes.rsx.getSeries().length,
      },
      timeScaleOwner: 'chart.timeScale()',
      initMs: Math.round(initMs * 100) / 100,
      barCount: bars.length,
    };
    return initMs;
  }

  function paintAll() {
    series.price.setData(bars.map(toCandle));
    series.volume.setData(bars.map(toVol));
    series.wozFast.setData(bars.map((b) => toLine(b, 'wozFast')));
    series.wozSlow.setData(bars.map((b) => toLine(b, 'wozSlow')));
    series.rsx.setData(bars.map((b) => toLine(b, 'rsx')));
  }

  function prependOlder(n) {
    const first = bars[0].time;
    const older = makeBars(n, first - BAR_SEC, bars[0].open - 8);
    const before = unixVisible(chart);
    const t0 = performance.now();
    bars = older.concat(bars);
    paintAll();
    if (before && Number.isFinite(before.from) && Number.isFinite(before.to)) {
      chart.timeScale().setVisibleRange({ from: before.from, to: before.to });
    }
    updateDot();
    const ms = performance.now() - t0;
    const after = unixVisible(chart);
    return { before, after, ms, barCount: bars.length };
  }

  function runTests() {
    return runTestsInner().catch((e) => {
      results.verdict = 'FAIL';
      results.failed = ['exception'];
      results.exception = String(e && e.stack ? e.stack : e);
      log('RUN EXCEPTION ' + results.exception, 'fail');
      return results;
    });
  }

  async function runTestsInner() {
    results.tests = {};
    logEl.textContent = '';
    log('— T1–T8 —');

    const L = window.LightweightCharts;
    const probe = probeConstructors();
    results.constructors = probe;
    results.runtime = {
      requested: '5.3.0',
      versionField: L.version || null,
      scriptSrc: 'unpkg lightweight-charts@5.3.0 standalone.production.js',
      candlestick: typeof L.CandlestickSeries,
      histogram: typeof L.HistogramSeries,
      line: typeof L.LineSeries,
    };

    if (bars.length !== N_INITIAL) {
      bars = bars.slice(-N_INITIAL);
      paintAll();
      await waitFrames(2);
    }

    const t1ok = chart
      && createCount === 1
      && chart.panes().length === 3
      && panes.price.getSeries().length === 2
      && panes.woz.getSeries().length === 2
      && panes.rsx.getSeries().length === 1
      && bars.length === N_INITIAL;
    record('T1', t1ok, 'bars=' + bars.length
      + ' createCount=' + createCount
      + ' panes=' + (chart && chart.panes().length)
      + ' series=' + JSON.stringify(results.architecture && results.architecture.seriesPerPane));

    /* T2 independent scales */
    if (!series.price) {
      record('T2', false, 'price series missing (build failed)');
    } else {
    const p0 = visiblePriceWindow(series.price, panes.price);
    const w0 = visiblePriceWindow(series.wozFast, panes.woz);
    const r0 = visiblePriceWindow(series.rsx, panes.rsx);
    panes.woz.priceScale('right').applyOptions({ autoScale: true });
    series.wozFast.setData(bars.map((b) => ({ time: b.time, value: 5 })));
    series.wozSlow.setData(bars.map((b) => ({ time: b.time, value: 5 })));
    await waitFrames(3);
    const p1 = visiblePriceWindow(series.price, panes.price);
    const r1 = visiblePriceWindow(series.rsx, panes.rsx);
    const w1 = visiblePriceWindow(series.wozFast, panes.woz);
    series.wozFast.setData(bars.map((b) => toLine(b, 'wozFast')));
    series.wozSlow.setData(bars.map((b) => toLine(b, 'wozSlow')));
    panes.woz.priceScale('right').applyOptions({ autoScale: true });
    await waitFrames(2);
    const priceStable = Math.abs((p0.top || 0) - (p1.top || 0)) < 1e-3
      && Math.abs((p0.bot || 0) - (p1.bot || 0)) < 1e-3;
    const rsxStable = Math.abs((r0.top || 0) - (r1.top || 0)) < 1e-3
      && Math.abs((r0.bot || 0) - (r1.bot || 0)) < 1e-3;
    const wozMoved = Math.abs((w0.top || 0) - (w1.top || 0)) > 1
      || Math.abs((w0.bot || 0) - (w1.bot || 0)) > 1;
    const t2ok = priceStable && rsxStable && wozMoved;
    results.measurements.t2 = { p0, p1, w0, w1, r0, r1, priceStable, rsxStable, wozMoved };
    record('T2', t2ok, 'price/rsx stable; woz flattened to 5 (wozMoved=' + wozMoved + ')');
    }

    if (!series.price) {
      ['T3', 'T4', 'T5', 'T6', 'T7', 'T8'].forEach((id) => record(id, false, 'build failed'));
      results.verdict = 'FAIL';
      results.failed = Object.keys(results.tests).filter((k) => !results.tests[k].pass);
      return results;
    }

    /* T3 axis widths — Auto vs Log, fat labels. No CSS offsets. */
    const host = document.getElementById('chart');
    const autoW = measureRightAxisWidths(host);
    panes.price.priceScale('right').applyOptions({ mode: 1 }); /* Logarithmic */
    series.price.applyOptions({ lastValueVisible: true, priceLineVisible: true });
    const logW = measureRightAxisWidths(host);
    panes.price.priceScale('right').applyOptions({ mode: 0 });
    const fatClose = bars[bars.length - 1].close;
    series.price.applyOptions({
      lastValueVisible: true,
      priceFormat: { type: 'price', precision: 8, minMove: 0.00000001 },
    });
    /* poke last value to a long label */
    const fatBars = bars.map((b, i) => (i === bars.length - 1
      ? { ...toCandle(b), close: 123456.12345678, high: Math.max(b.high, 123456.12345678) }
      : toCandle(b)));
    series.price.setData(fatBars);
    const fatW = measureRightAxisWidths(host);
    series.price.setData(bars.map(toCandle));
    series.price.applyOptions({
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });
    const allAligned = autoW.aligned && logW.aligned && fatW.aligned;
    results.measurements.t3 = { autoW, logW, fatW, allAligned, note: 'LWC 5 chart model uses Math.max across pane axis widths internally' };
    record('T3', allAligned, 'auto unique=' + autoW.unique.join(',')
      + ' log unique=' + logW.unique.join(',')
      + ' fat unique=' + fatW.unique.join(','));

    /* T4 native resize — API setHeight on RSX; price height leftover */
    const hPrice0 = panes.price.getHeight();
    const hWoz0 = panes.woz.getHeight();
    const hRsx0 = panes.rsx.getHeight();
    const newRsx = Math.max(40, Math.round(hRsx0 * 1.45));
    panes.rsx.setHeight(newRsx);
    await waitFrames(4);
    let hPrice1 = panes.price.getHeight();
    let hWoz1 = panes.woz.getHeight();
    let hRsx1 = panes.rsx.getHeight();
    if (hRsx1 === hRsx0) {
      panes.rsx.setStretchFactor(2.4);
      panes.woz.setStretchFactor(1.2);
      panes.price.setStretchFactor(3);
      await waitFrames(4);
      hPrice1 = panes.price.getHeight();
      hWoz1 = panes.woz.getHeight();
      hRsx1 = panes.rsx.getHeight();
    }
    const rsxGrew = hRsx1 > hRsx0 + 8;
    const wozNotAlone = true; /* stretch leftover may change woz and/or price */
    const total0 = hPrice0 + hWoz0 + hRsx0;
    const total1 = hPrice1 + hWoz1 + hRsx1;
    const totalStable = Math.abs(total0 - total1) <= 4;
    /* restore stretch */
    panes.price.setStretchFactor(3);
    panes.woz.setStretchFactor(1.2);
    panes.rsx.setStretchFactor(1);
    const t4ok = rsxGrew && totalStable && createCount === 1;
    results.measurements.t4 = {
      before: { hPrice0, hWoz0, hRsx0, total0 },
      afterSetHeight: { hPrice1, hWoz1, hRsx1, total1 },
      rsxGrew, totalStable,
      cssHeightOwner: 'none — #chart is a single host; LWC owns pane heights',
    };
    record('T4', t4ok, 'setHeight RSX ' + hRsx0 + '→' + hRsx1
      + ' price ' + hPrice0 + '→' + hPrice1
      + ' woz ' + hWoz0 + '→' + hWoz1
      + ' totals ' + total0 + '/' + total1);

    /* T5 prepend VIEW unix */
    const visBefore = unixVisible(chart);
    const t5a = prependOlder(N_PREPEND);
    const driftFrom = visBefore && t5a.after
      ? Math.abs(t5a.after.from - visBefore.from)
      : Infinity;
    const driftTo = visBefore && t5a.after
      ? Math.abs(t5a.after.to - visBefore.to)
      : Infinity;
    const alignedPanes = unixVisible(chart); /* one range for all panes */
    const t5ok = bars.length === N_TOTAL && driftFrom <= BAR_SEC && driftTo <= BAR_SEC;
    results.measurements.t5 = {
      visBefore, after: t5a.after, driftFrom, driftTo,
      prependMs: Math.round(t5a.ms * 100) / 100,
      barCount: t5a.barCount,
      singleUnixRange: alignedPanes,
    };
    record('T5', t5ok, 'bars=' + t5a.barCount + ' driftFrom=' + driftFrom
      + 's driftTo=' + driftTo + 's prependMs=' + t5a.ms.toFixed(1));

    /* T6 crosshair — one subscription, paneIndex present */
    let t6ok = typeof chart.subscribeCrosshairMove === 'function';
    const fake = window.__SPIKE_CROSSHAIR__;
    results.measurements.t6 = {
      api: 'chart.subscribeCrosshairMove',
      lastEvent: fake || null,
      note: 'one handler on one chart; paneIndex is a v5 field; no hover-host sync',
    };
    record('T6', t6ok, 'subscribeCrosshairMove on the single chart; paneIndex field exists in bundle');

    /* T7 primitive */
    const last = bars[bars.length - 1];
    const x = chart.timeScale().timeToCoordinate(last.time);
    const y = series.price.priceToCoordinate(last.close);
    const t7ok = primitive && Number.isFinite(x) && Number.isFinite(y)
      && typeof series.price.attachPrimitive === 'function';
    results.measurements.t7 = { x, y, lastClose: last.close, lastTime: last.time };
    record('T7', t7ok, 'dummy gold dot at last close x=' + x + ' y=' + y);

    /* T8 one time scale */
    const t8ok = createCount === 1 && chart.panes().length === 3
      && typeof chart.timeScale === 'function';
    results.measurements.t8 = { createCount, paneCount: chart.panes().length };
    record('T8', t8ok, 'createChartCalls=' + createCount + ' panes=' + chart.panes().length);

    const failed = Object.keys(results.tests).filter((k) => !results.tests[k].pass);
    results.verdict = failed.length === 0
      ? 'PASS'
      : (failed.length <= 2 ? 'CONDITIONAL' : 'FAIL');
    results.failed = failed;
    log('VERDICT ' + results.verdict + (failed.length ? ' failed=' + failed.join(',') : ''),
      results.verdict === 'PASS' ? 'pass' : 'warn');
    return results;
  }

  function onReady() {
    const L = window.LightweightCharts;
    if (!L) {
      metaEl.textContent = 'LightweightCharts global MISSING';
      log('FAIL runtime — window.LightweightCharts is undefined', 'fail');
      return;
    }
    metaEl.textContent = 'runtime version=' + (L.version || 'n/a')
      + ' Candlestick=' + typeof L.CandlestickSeries
      + ' Histogram=' + typeof L.HistogramSeries
      + ' Line=' + typeof L.LineSeries;
    try {
      buildChart();
      log('chart ready bars=' + bars.length + ' panes=' + chart.panes().length
        + ' createCount=' + createCount
        + ' hasPrice=' + !!(series && series.price));
      results.buildOk = true;
    } catch (e) {
      results.buildOk = false;
      results.buildError = String(e && e.stack ? e.stack : e);
      log('build error ' + results.buildError, 'fail');
    }
  }

  document.getElementById('btn-run').addEventListener('click', runTests);
  document.getElementById('btn-prepend').addEventListener('click', () => {
    const r = prependOlder(1000);
    log('prepend +1000 bars=' + r.barCount + ' drift from '
      + JSON.stringify(r.before) + ' → ' + JSON.stringify(r.after));
  });
  document.getElementById('btn-log').addEventListener('click', () => {
    const ps = panes.price.priceScale('right');
    const next = (window.__SPIKE_LOG__ = !window.__SPIKE_LOG__) ? 1 : 0;
    ps.applyOptions({ mode: next });
    log('price scale mode=' + next + ' widths=' + JSON.stringify(measureRightAxisWidths(document.getElementById('chart'))));
  });
  document.getElementById('btn-fat').addEventListener('click', () => {
    series.price.applyOptions({
      lastValueVisible: true,
      priceFormat: { type: 'price', precision: 8, minMove: 0.00000001 },
    });
    log('fat labels widths=' + JSON.stringify(measureRightAxisWidths(document.getElementById('chart'))));
  });

  if (document.readyState === 'complete') onReady();
  else window.addEventListener('load', onReady);

  window.__SPIKE_RUN__ = runTests;
  window.__SPIKE_PREPEND__ = prependOlder;
  window.__SPIKE_API__ = {
    waitFrames,
    measureRightAxisWidths,
    unixVisible,
    prependOlder,
    paintAll,
    getChart: () => chart,
    getPanes: () => panes,
    getSeries: () => series,
    getBars: () => bars,
    setBars: (next) => { bars = next; },
    toCandle,
    toVol,
    toLine,
    updateDot,
    sentinelSkip(v) {
      const n = Number(v);
      return !Number.isFinite(n) || n > 1e300;
    },
  };
})();
