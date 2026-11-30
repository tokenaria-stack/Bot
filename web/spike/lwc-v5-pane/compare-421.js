(function () {
  'use strict';
  const SENTINEL = 1.7976931348623157e+308;
  const logEl = document.getElementById('log');
  function log(m) { logEl.textContent += m + '\n'; }
  function missing(v) {
    const n = Number(v);
    return !Number.isFinite(n) || n >= SENTINEL / 2;
  }

  function makeChart(el, showTime) {
    return LightweightCharts.createChart(el, {
      width: 1100,
      height: el.clientHeight || 240,
      layout: { background: { type: 'solid', color: '#131722' }, textColor: '#787b86' },
      rightPriceScale: { borderColor: '#2a2e39', minimumWidth: 48 },
      timeScale: { visible: !!showTime, borderColor: '#2a2e39' },
      grid: { vertLines: { color: '#1e222d' }, horzLines: { color: '#1e222d' } },
    });
  }

  function pack(data) {
    const times = data.times || [];
    const c = data.candles || {};
    const plots = data.plots || {};
    const wozA = plots.woz_rsi_hl2_vwema || [];
    const wozB = plots.woz_vol_rsi_ema5 || [];
    const rsx = plots.line_rsx || [];
    const candles = [];
    const vol = [];
    const a = [];
    const b = [];
    const r = [];
    for (let i = 0; i < times.length; i++) {
      const t = Number(times[i]);
      const o = Number(c.open && c.open[i]);
      const h = Number(c.high && c.high[i]);
      const l = Number(c.low && c.low[i]);
      const cl = Number(c.close && c.close[i]);
      if (![t, o, h, l, cl].every(Number.isFinite)) continue;
      candles.push({ time: t, open: o, high: h, low: l, close: cl });
      vol.push({ time: t, value: Number(c.volume && c.volume[i]) || 0 });
      if (!missing(wozA[i])) a.push({ time: t, value: Number(wozA[i]) });
      if (!missing(wozB[i])) b.push({ time: t, value: Number(wozB[i]) });
      if (!missing(rsx[i])) r.push({ time: t, value: Number(rsx[i]) });
    }
    return { candles, vol, a, b, r };
  }

  async function fetchHistory(endTime, limit) {
    const settings = await (await fetch('/api/settings/indicators', { cache: 'no-store' })).json();
    const s = settings.settings;
    const qs = new URLSearchParams({
      tf: '1m', endTime: String(endTime), limit: String(limit), format: 'columnar',
      rsx_length: String(s.length), rsx_signal_length: String(s.signal_length),
      rsx_source: s.source, rsx_pivot_radius: String(s.pivot_radius),
      rsx_div_lookback: String(s.div_lookback),
      min_price_delta_ratio: String(s.min_price_delta_ratio),
      min_osc_delta: String(s.min_osc_delta),
      slots: 'open,high,low,close,volume,line_rsx,woz_rsi_hl2_vwema,woz_vol_rsi_ema5',
      symbol: 'BTCUSDT',
    });
    const t0 = performance.now();
    const resp = await fetch('/api/history?' + qs.toString(), { cache: 'no-store' });
    const data = await resp.json();
    return { data, fetchMs: performance.now() - t0, status: resp.status, settings: s };
  }

  window.__COMPARE_421__ = async function run(repeats) {
    repeats = repeats || 5;
    const runs = [];
    for (let i = 0; i < repeats; i++) {
      document.getElementById('p').innerHTML = '';
      document.getElementById('w').innerHTML = '';
      document.getElementById('r').innerHTML = '';
      const tInit0 = performance.now();
      const price = makeChart(document.getElementById('p'), false);
      const woz = makeChart(document.getElementById('w'), false);
      const rsxC = makeChart(document.getElementById('r'), true);
      const initMs = performance.now() - tInit0;
      const cndl = price.addCandlestickSeries({
        upColor: '#089981', downColor: '#f23645', borderVisible: false,
        wickUpColor: '#089981', wickDownColor: '#f23645',
      });
      const volS = price.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'volume' });
      const w1 = woz.addLineSeries({ color: '#5b9cf6', lineWidth: 2 });
      const w2 = woz.addLineSeries({ color: '#00bcd4', lineWidth: 2 });
      const r1 = rsxC.addLineSeries({ color: '#e3b341', lineWidth: 2 });
      const endTime = Math.floor(Date.now() / 1000);
      const first = await fetchHistory(endTime, 5000);
      const packed = pack(first.data);
      const tPaint0 = performance.now();
      cndl.setData(packed.candles);
      volS.setData(packed.vol);
      w1.setData(packed.a);
      w2.setData(packed.b);
      r1.setData(packed.r);
      const last = packed.candles[packed.candles.length - 1];
      const vis = { from: last.time - 400 * 60, to: last.time + 8 * 60 };
      price.timeScale().setVisibleRange(vis);
      woz.timeScale().setVisibleRange(vis);
      rsxC.timeScale().setVisibleRange(vis);
      const paintMs = performance.now() - tPaint0;
      const olderEnd = packed.candles[0].time - 1;
      const second = await fetchHistory(olderEnd, 4000);
      const packed2 = pack(second.data);
      const tPre0 = performance.now();
      const candles = packed2.candles.concat(packed.candles);
      cndl.setData(candles);
      volS.setData(packed2.vol.concat(packed.vol));
      w1.setData(packed2.a.concat(packed.a));
      w2.setData(packed2.b.concat(packed.b));
      r1.setData(packed2.r.concat(packed.r));
      price.timeScale().setVisibleRange(vis);
      woz.timeScale().setVisibleRange(vis);
      rsxC.timeScale().setVisibleRange(vis);
      const prependMs = performance.now() - tPre0;
      const zoom = [];
      const scroll = [];
      function frames(n) {
        return new Promise((resolve) => {
          function step(left) {
            if (left <= 0) resolve();
            else requestAnimationFrame(() => step(left - 1));
          }
          step(n);
        });
      }
      for (let z = 0; z < 3; z++) {
        const tz = performance.now();
        const lr = price.timeScale().getVisibleLogicalRange();
        if (lr) {
          const mid = (lr.from + lr.to) / 2;
          const span = (lr.to - lr.from) * 0.85;
          const next = { from: mid - span / 2, to: mid + span / 2 };
          price.timeScale().setVisibleLogicalRange(next);
          woz.timeScale().setVisibleLogicalRange(next);
          rsxC.timeScale().setVisibleLogicalRange(next);
        }
        await frames(2);
        zoom.push(performance.now() - tz);
        const ts = performance.now();
        price.timeScale().scrollToPosition(-4, false);
        woz.timeScale().scrollToPosition(-4, false);
        rsxC.timeScale().scrollToPosition(-4, false);
        await frames(2);
        scroll.push(performance.now() - ts);
      }
      const mem = (performance.memory && performance.memory.usedJSHeapSize) || null;
      runs.push({
        initMs, paintMs, prependMs, fetchMs: first.fetchMs, fetchPreMs: second.fetchMs,
        nCandles: packed.candles.length, nPrepend: packed2.candles.length,
        zoom, scroll, mem, createCharts: 3,
      });
      price.remove();
      woz.remove();
      rsxC.remove();
    }
    function med(arr) {
      const a = arr.slice().sort((x, y) => x - y);
      return a[Math.floor(a.length / 2)];
    }
    const summary = {
      lwc: '4.2.1',
      architecture: 'three createChart',
      repeats: runs.length,
      median: {
        initMs: med(runs.map((r) => r.initMs)),
        paintMs: med(runs.map((r) => r.paintMs)),
        prependMs: med(runs.map((r) => r.prependMs)),
        fetchMs: med(runs.map((r) => r.fetchMs)),
        zoomMs: med(runs.flatMap((r) => r.zoom)),
        scrollMs: med(runs.flatMap((r) => r.scroll)),
      },
      runs,
    };
    window.__COMPARE_421_RESULTS__ = summary;
    log(JSON.stringify(summary.median, null, 2));
    return summary;
  };
  log('4.2.1 compare page ready version check createChart=' + typeof LightweightCharts.createChart
    + ' addCandlestickSeries will be used');
})();
