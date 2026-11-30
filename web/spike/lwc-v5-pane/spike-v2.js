/**
 * LWC-V5-PANE-SPIKE-VALIDATION-V2 — page-side helpers.
 * V2.1 drag is performed by the headless driver (real pointer events).
 * V2.2 / V2.3 run here. V2.4 uses compare-421.html + this page timings.
 */
(function () {
  'use strict';

  const SENTINEL = 1.7976931348623157e+308;
  const SLOTS = 'open,high,low,close,volume,line_rsx,woz_rsi_hl2_vwema,woz_vol_rsi_ema5';

  function log(msg, cls) {
    const el = document.getElementById('log');
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = msg;
    el.appendChild(line);
  }

  function isMissing(v) {
    const n = Number(v);
    return !Number.isFinite(n) || n >= SENTINEL / 2;
  }

  function paneHeights() {
    const panes = window.__SPIKE_API__.getPanes();
    return {
      price: panes.price.getHeight(),
      woz: panes.woz.getHeight(),
      rsx: panes.rsx.getHeight(),
    };
  }

  function inspectSeparatorDom() {
    const host = document.getElementById('chart');
    const resizeEls = [];
    host.querySelectorAll('*').forEach((el) => {
      const st = getComputedStyle(el);
      if (!st.cursor) return;
      if (st.cursor.indexOf('resize') === -1 && st.cursor.indexOf('row-resize') === -1
        && st.cursor.indexOf('ns-resize') === -1) return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 1) return;
      resizeEls.push({
        tag: el.tagName,
        cursor: st.cursor,
        className: String(el.className || '').slice(0, 80),
        x: r.x, y: r.y, w: r.width, h: r.height,
      });
    });
    const rows = [];
    host.querySelectorAll('table').forEach((table) => {
      for (let i = 0; i < table.rows.length; i++) {
        const r = table.rows[i].getBoundingClientRect();
        rows.push({ i, y: r.y, h: r.height, w: r.width, x: r.x });
      }
    });
    /* Wozduh↔RSX is the last separator above RSX: thin row between the two footer panes. */
    const thin = rows.filter((row) => row.h > 0 && row.h <= 12);
    return { resizeEls, rows, thin };
  }

  /** Hit target for Wozduh↔RSX: thin table row between the two shortest plot rows. */
  function wozRsxSeparatorHit() {
    const h = paneHeights();
    const host = document.getElementById('chart').getBoundingClientRect();
    /* geometry fallback: bottom of woz pane in host coordinates */
    const yWozBottom = host.y + h.price + h.woz;
    const info = inspectSeparatorDom();
    const plot = info.rows.filter((r) => r.h >= 40);
    /* last two plot rows are woz and rsx; separator is between them */
    if (plot.length >= 3) {
      const woz = plot[1];
      const rsx = plot[2];
      const between = info.rows.find((r) => r.y >= woz.y + woz.h - 2 && r.y <= rsx.y + 2 && r.h <= 12);
      if (between) {
        return {
          x: between.x + between.w * 0.4,
          y: between.y + between.h / 2,
          source: 'table-row',
          row: between,
          plot,
        };
      }
      return {
        x: woz.x + woz.w * 0.4,
        y: woz.y + woz.h,
        source: 'woz-bottom-edge',
        plot,
      };
    }
    if (info.resizeEls.length) {
      const el = info.resizeEls[info.resizeEls.length - 1];
      return { x: el.x + el.w * 0.4, y: el.y + el.h / 2, source: 'cursor-resize', el, heights: h };
    }
    const x = host.x + host.width * 0.4;
    const probe = [];
    for (let dy = -8; dy <= 8; dy += 2) {
      const el = document.elementFromPoint(x, yWozBottom + dy);
      if (!el) continue;
      probe.push({
        dy,
        tag: el.tagName,
        cursor: getComputedStyle(el).cursor,
        className: String(el.className || '').slice(0, 60),
      });
    }
    return {
      x,
      y: yWozBottom,
      source: 'geometry-woz-bottom',
      heights: h,
      host: { x: host.x, y: host.y, w: host.width, h: host.height },
      probe,
      info,
    };
  }

  async function runAxisExpansion() {
    const api = window.__SPIKE_API__;
    const series = api.getSeries();
    const panes = api.getPanes();
    const host = document.getElementById('chart');
    const cases = [
      { id: 'short-int', close: 12, precision: 0, minMove: 1, mode: 0 },
      { id: 'long-int', close: 123456789, precision: 0, minMove: 1, mode: 0 },
      { id: 'high-precision', close: 1.23456789, precision: 8, minMove: 0.00000001, mode: 0 },
      { id: 'negative', close: -98765.432, precision: 3, minMove: 0.001, mode: 0 },
      { id: 'large-positive', close: 9876543.21, precision: 2, minMove: 0.01, mode: 0 },
      { id: 'fat-last', close: 123456.12345678, precision: 8, minMove: 0.00000001, mode: 0 },
      { id: 'log-large', close: 555555.5, precision: 2, minMove: 0.01, mode: 1 },
      { id: 'auto-restore', close: 100.12, precision: 2, minMove: 0.01, mode: 0 },
    ];
    const out = [];
    const orig = api.getBars().slice();
    for (const c of cases) {
      series.price.applyOptions({
        lastValueVisible: true,
        priceLineVisible: true,
        priceFormat: { type: 'price', precision: c.precision, minMove: c.minMove },
      });
      panes.price.priceScale('right').applyOptions({ mode: c.mode, autoScale: true, minimumWidth: 0 });
      const scaled = orig.map((b, i) => {
        const factor = c.close / orig[orig.length - 1].close;
        const close = i === orig.length - 1 ? c.close : b.close * factor;
        return {
          time: b.time,
          open: close * 0.999,
          high: close * 1.002,
          low: close * 0.997,
          close,
        };
      });
      series.price.setData(scaled);
      await api.waitFrames(6);
      const m = api.measureRightAxisWidths(host);
      const plot = host.querySelector('table') && host.querySelector('table').rows[0]
        ? host.querySelector('table').rows[0].cells[1].getBoundingClientRect().width
        : null;
      out.push({
        id: c.id,
        close: c.close,
        mode: c.mode,
        unique: m.unique,
        aligned: m.aligned,
        widths: m.widths,
        plotCellWidth: plot,
      });
      log('V2.2 ' + c.id + ' unique=' + m.unique.join(',') + ' aligned=' + m.aligned
        + ' plotW=' + Math.round(plot || 0));
    }
    series.price.setData(orig.map(api.toCandle));
    series.price.applyOptions({
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });
    panes.price.priceScale('right').applyOptions({ mode: 0, minimumWidth: 48 });
    const uniqueSet = [...new Set(out.flatMap((x) => x.unique))];
    const expanded = uniqueSet.length > 1 || uniqueSet.some((w) => w > 62);
    const alwaysAligned = out.every((x) => x.aligned);
    return {
      cases: out,
      uniqueWidthsAcrossCases: uniqueSet,
      expanded,
      alwaysAligned,
      evidence: 'DOM table cell getBoundingClientRect after setData + rAF; no CSS offsets',
    };
  }

  function rsxQuery(s) {
    return {
      length: s.length, signal_length: s.signal_length, source: s.source,
      pivot_radius: s.pivot_radius, div_lookback: s.div_lookback,
      min_price_delta_ratio: s.min_price_delta_ratio, min_osc_delta: s.min_osc_delta,
    };
  }

  async function fetchJson(url) {
    const t0 = performance.now();
    const resp = await fetch(url, { cache: 'no-store' });
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) {
      return { ok: false, status: resp.status, parseError: String(e), ms: performance.now() - t0, snippet: text.slice(0, 200) };
    }
    return { ok: resp.ok, status: resp.status, data, ms: performance.now() - t0 };
  }

  function columnarToBars(data) {
    const times = data.times || [];
    const c = data.candles || {};
    const plots = data.plots || {};
    const wozA = plots.woz_rsi_hl2_vwema || [];
    const wozB = plots.woz_vol_rsi_ema5 || [];
    const rsx = plots.line_rsx || [];
    const bars = [];
    let missingWoz = 0;
    let missingRsx = 0;
    for (let i = 0; i < times.length; i++) {
      const t = Number(times[i]);
      if (!Number.isFinite(t)) continue;
      const o = Number(c.open && c.open[i]);
      const h = Number(c.high && c.high[i]);
      const l = Number(c.low && c.low[i]);
      const cl = Number(c.close && c.close[i]);
      const vol = Number(c.volume && c.volume[i]);
      if (![o, h, l, cl].every(Number.isFinite)) continue;
      const wa = wozA[i];
      const wb = wozB[i];
      const rx = rsx[i];
      if (isMissing(wa) || isMissing(wb)) missingWoz += 1;
      if (isMissing(rx)) missingRsx += 1;
      bars.push({
        time: t,
        open: o, high: h, low: l, close: cl,
        volume: Number.isFinite(vol) ? vol : 0,
        wozFast: isMissing(wa) ? null : Number(wa),
        wozSlow: isMissing(wb) ? null : Number(wb),
        rsx: isMissing(rx) ? null : Number(rx),
      });
    }
    return { bars, missingWoz, missingRsx, timesLen: times.length, added: data.added, hasMore: data.hasMore };
  }

  function linePoints(bars, key) {
    return bars.filter((b) => b[key] != null).map((b) => ({ time: b.time, value: b[key] }));
  }

  function paintHistory(bars) {
    const api = window.__SPIKE_API__;
    const series = api.getSeries();
    api.setBars(bars);
    series.price.setData(bars.map(api.toCandle));
    series.volume.setData(bars.map(api.toVol));
    series.wozFast.setData(linePoints(bars, 'wozFast'));
    series.wozSlow.setData(linePoints(bars, 'wozSlow'));
    series.rsx.setData(linePoints(bars, 'rsx'));
    api.updateDot();
  }

  async function runHistory() {
    const api = window.__SPIKE_API__;
    const result = {
      evidence: 'GET /api/history columnar on same origin as the running dashboard',
      blocker: null,
      settings: null,
      initial: null,
      prepend: null,
      malformed: null,
    };
    if (location.port !== '8080' && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') {
      /* still try — FileServer on 8080 is the intended host */
    }
    const settingsHit = await fetchJson('/api/settings/indicators');
    if (!settingsHit.ok || !settingsHit.data || !settingsHit.data.settings) {
      result.blocker = {
        step: 'GET /api/settings/indicators',
        status: settingsHit.status,
        parseError: settingsHit.parseError || null,
      };
      return result;
    }
    const s = settingsHit.data.settings;
    result.settings = s;
    const q = rsxQuery(s);
    const endTime = Math.floor(Date.now() / 1000);
    const params = new URLSearchParams({
      tf: '1m',
      endTime: String(endTime),
      limit: '5000',
      format: 'columnar',
      rsx_length: String(q.length),
      rsx_signal_length: String(q.signal_length),
      rsx_source: q.source,
      rsx_pivot_radius: String(q.pivot_radius),
      rsx_div_lookback: String(q.div_lookback),
      min_price_delta_ratio: String(q.min_price_delta_ratio),
      min_osc_delta: String(q.min_osc_delta),
      slots: SLOTS,
      symbol: 'BTCUSDT',
    });
    const tHydrate0 = performance.now();
    const hit = await fetchJson('/api/history?' + params.toString());
    const hydrateMs = performance.now() - tHydrate0;
    if (!hit.ok || !hit.data || hit.data.status !== 'ready' || !Array.isArray(hit.data.times)) {
      result.blocker = {
        step: 'GET /api/history initial',
        status: hit.status,
        bodyStatus: hit.data && hit.data.status,
        code: hit.data && hit.data.code,
        parseError: hit.parseError || null,
      };
      return result;
    }
    const packed = columnarToBars(hit.data);
    const tPaint0 = performance.now();
    paintHistory(packed.bars);
    const chart = api.getChart();
    if (packed.bars.length) {
      const last = packed.bars[packed.bars.length - 1].time;
      chart.timeScale().setVisibleRange({ from: last - 400 * 60, to: last + 8 * 60 });
    }
    await api.waitFrames(4);
    const paintMs = performance.now() - tPaint0;
    const visBefore = api.unixVisible(chart);
    result.initial = {
      hydrateMs: Math.round(hydrateMs * 10) / 10,
      paintMs: Math.round(paintMs * 10) / 10,
      bars: packed.bars.length,
      timesLen: packed.timesLen,
      added: packed.added,
      missingWoz: packed.missingWoz,
      missingRsx: packed.missingRsx,
      hasMore: packed.hasMore,
      vis: visBefore,
      symbol: 'BTCUSDT',
      tf: '1m',
    };
    log('V2.3 hydrate bars=' + packed.bars.length + ' missingWoz=' + packed.missingWoz
      + ' missingRsx=' + packed.missingRsx + ' hydrateMs=' + hydrateMs.toFixed(0));

    /* prepend older */
    if (!packed.bars.length) {
      result.prepend = { skipped: 'no initial bars' };
    } else {
      const first = packed.bars[0].time;
      const p2 = new URLSearchParams(params);
      p2.set('endTime', String(first - 1));
      p2.set('limit', '4000');
      const tPre0 = performance.now();
      const preHit = await fetchJson('/api/history?' + p2.toString());
      const fetchPreMs = performance.now() - tPre0;
      if (!preHit.ok || !preHit.data || !Array.isArray(preHit.data.times)) {
        result.prepend = {
          ok: false,
          status: preHit.status,
          bodyStatus: preHit.data && preHit.data.status,
          code: preHit.data && preHit.data.code,
          fetchPreMs,
        };
      } else {
        const older = columnarToBars(preHit.data);
        const before = api.unixVisible(chart);
        const tSet0 = performance.now();
        const merged = older.bars.concat(packed.bars);
        paintHistory(merged);
        if (before && Number.isFinite(before.from) && Number.isFinite(before.to)) {
          chart.timeScale().setVisibleRange({ from: before.from, to: before.to });
        }
        await api.waitFrames(4);
        const after = api.unixVisible(chart);
        result.prepend = {
          ok: true,
          fetchPreMs: Math.round(fetchPreMs * 10) / 10,
          setDataMs: Math.round((performance.now() - tSet0) * 10) / 10,
          olderBars: older.bars.length,
          totalBars: merged.length,
          missingWoz: older.missingWoz,
          missingRsx: older.missingRsx,
          before,
          after,
          driftFrom: before && after ? Math.abs(after.from - before.from) : null,
          driftTo: before && after ? Math.abs(after.to - before.to) : null,
        };
        log('V2.3 prepend total=' + merged.length + ' drift=' + result.prepend.driftFrom);
      }
    }

    const bad = await fetchJson('/api/history?tf=1m');
    result.malformed = {
      status: bad.status,
      ok: bad.ok,
      body: (bad.data && (bad.data.error || bad.data.status || JSON.stringify(bad.data).slice(0, 120)))
        || bad.snippet || null,
      expectFail: bad.status >= 400 || bad.ok === false,
    };
    return result;
  }

  async function timeOps(n) {
    const api = window.__SPIKE_API__;
    const chart = api.getChart();
    const zoom = [];
    const scroll = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      const r = chart.timeScale().getVisibleLogicalRange();
      if (r) {
        const mid = (r.from + r.to) / 2;
        const span = (r.to - r.from) * 0.8;
        chart.timeScale().setVisibleLogicalRange({ from: mid - span / 2, to: mid + span / 2 });
      }
      await api.waitFrames(2);
      zoom.push(performance.now() - t0);
      const t1 = performance.now();
      chart.timeScale().scrollToPosition(-5, false);
      await api.waitFrames(2);
      scroll.push(performance.now() - t1);
    }
    return { zoom, scroll };
  }

  window.__SPIKE_V2__ = {
    paneHeights,
    inspectSeparatorDom,
    wozRsxSeparatorHit,
    runAxisExpansion,
    runHistory,
    timeOps,
    paintHistory,
  };

  const btn = document.getElementById('btn-v2');
  if (btn) {
    btn.addEventListener('click', async () => {
      const a = await runAxisExpansion();
      const h = await runHistory();
      window.__SPIKE_V2_LAST__ = { axis: a, history: h };
      log('V2.2 expanded=' + a.expanded + ' aligned=' + a.alwaysAligned);
      log('V2.3 blocker=' + JSON.stringify(h.blocker) + ' bars=' + (h.initial && h.initial.bars));
    });
  }
})();
