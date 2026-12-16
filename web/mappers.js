/** Pure data transformation — no DOM, no Store. */

function normalizeStrategyThresholds(raw) {
  const long = Number(raw?.long ?? raw?.longThreshold);
  const short = Number(raw?.short ?? raw?.shortThreshold);
  return {
    long: Number.isFinite(long) && long > 0 ? long : DEFAULT_STRATEGY_THRESHOLDS.long,
    short: Number.isFinite(short) && short > 0 ? short : DEFAULT_STRATEGY_THRESHOLDS.short,
  };
}

function normalizeStrategyMatrix(raw) {
  if (!raw || typeof raw !== 'object') return { ...SCORING_MATRIX_DEFAULTS };
  return { ...SCORING_MATRIX_DEFAULTS, ...raw };
}

function normalizeTf(tf) {
  return resolveTf(tf);
}

/** Client-side TF resolver (mirrors server/timeframes.go aliases). */
function resolveTf(tf) {
  const raw = String(tf || '').trim();
  if (!raw) return '';

  const lower = raw.toLowerCase();
  const alias = {
    '1min': '1m', '1minute': '1m', m: '1m',
    '1hour': '1h', h: '1h',
    d: '1d', day: '1d',
    w: '1w', week: '1w',
  };
  if (alias[lower]) return alias[lower];
  if (TF_DISPLAY[raw]) return raw;

  const all = Object.values(TF_MENU).flat();
  const hit = all.find((item) => item.id === raw || item.id.toLowerCase() === lower);
  if (hit) return hit.id;

  if (/^\d+s$/i.test(raw)) return lower;
  if (/^\d+tick(s)?$/i.test(lower)) return lower === '1tick' ? '1tick' : lower;
  if (/^\d+M$/.test(raw)) return raw;
  if (/^\d+m$/i.test(raw) && raw !== 'M') return lower;
  if (/^\d+h$/i.test(lower)) return lower;
  if (/^\d+d$/i.test(lower)) return lower;

  return raw;
}

function rsxVisOn(settings, key) {
  if (typeof settings?.[key] === 'boolean') return settings[key];
  return true;
}

function rsxVisibilityFlagsFrom(settings, defaults) {
  const pick = (key) => {
    if (typeof settings?.[key] === 'boolean') return settings[key];
    if (typeof defaults?.[key] === 'boolean') return defaults[key];
    return true;
  };
  return {
    show_tv_div: pick('show_tv_div'),
    show_tv_pivot: pick('show_tv_pivot'),
    show_zz_div: pick('show_zz_div'),
    show_fractal_div: pick('show_fractal_div'),
    show_fractal_pivot: pick('show_fractal_pivot'),
  };
}

function overlayRsxVisibility(engine, visSource, defaults) {
  return { ...engine, ...rsxVisibilityFlagsFrom(visSource, defaults) };
}

/** bit0 TV div, bit1 TV pivot, bit2 ZZ div, bit3 fractal div, bit4 fractal pivot */
function rsxVisibleFactSources(settings) {
  const ids = [];
  if (rsxVisOn(settings, 'show_tv_div')) ids.push('rsx_tv_div');
  if (rsxVisOn(settings, 'show_tv_pivot')) ids.push('rsx_tv_pivot');
  if (rsxVisOn(settings, 'show_zz_div')) ids.push('rsx_zz_div');
  if (rsxVisOn(settings, 'show_fractal_div')) ids.push('rsx_fractal_div');
  if (rsxVisOn(settings, 'show_fractal_pivot')) ids.push('rsx_fractal_pivot');
  return ids;
}

function rsxVisibilityMask(settings) {
  let mask = 0;
  if (rsxVisOn(settings, 'show_tv_div')) mask |= 1;
  if (rsxVisOn(settings, 'show_tv_pivot')) mask |= 2;
  if (rsxVisOn(settings, 'show_zz_div')) mask |= 4;
  if (rsxVisOn(settings, 'show_fractal_div')) mask |= 8;
  if (rsxVisOn(settings, 'show_fractal_pivot')) mask |= 16;
  return mask;
}

function rsxAnnotationSourceVisible(source, mask) {
  const bits = Number.isFinite(mask) ? mask : 31;
  switch (String(source || '')) {
    case 'rsx_tv_div': return (bits & 1) !== 0;
    case 'rsx_tv_pivot': return (bits & 2) !== 0;
    case 'rsx_zz_div': return (bits & 4) !== 0;
    case 'rsx_fractal_div': return (bits & 8) !== 0;
    case 'rsx_fractal_pivot': return (bits & 16) !== 0;
    default: return true;
  }
}

function clampRsxLength(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n)) return DEFAULT_RSX_LENGTH;
  return Math.min(MAX_RSX_LENGTH, Math.max(MIN_RSX_LENGTH, n));
}

function clampRsxDivLookback(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n)) return DEFAULT_RSX_LOOKBACK;
  return Math.min(MAX_RSX_DIV_LOOKBACK, Math.max(MIN_RSX_DIV_LOOKBACK, n));
}

function clampRsxSignalLength(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n)) return DEFAULT_RSX_SIGNAL_LENGTH;
  return Math.min(MAX_RSX_SIGNAL_LENGTH, Math.max(MIN_RSX_SIGNAL_LENGTH, n));
}

function clampRsxPivotRadius(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n)) return 2;
  return Math.min(10, Math.max(1, n));
}

function coerceRsxSettingsForAPI(settings, defaults = defaultRsxSettings()) {
  const pivotRadius = Number(clampRsxPivotRadius(Number(settings?.pivot_radius ?? settings?.pivotRadius)));
  const minPriceDelta = Number(settings?.min_price_delta_ratio ?? settings?.minPriceDeltaRatio ?? 0);
  const minOscDelta = Number(settings?.min_osc_delta ?? settings?.minOscDelta ?? 0);
  return {
    length: Number(clampRsxLength(Number(settings?.length))),
    div_lookback: Number(clampRsxDivLookback(Number(settings?.div_lookback))),
    signal_length: Number(clampRsxSignalLength(Number(settings?.signal_length))),
    source: settings?.source === 'close' ? 'close' : 'hlc3',
    pivot_radius: pivotRadius,
    pivotRadius,
    min_price_delta_ratio: Number.isFinite(minPriceDelta) ? minPriceDelta : 0,
    min_osc_delta: Number.isFinite(minOscDelta) ? minOscDelta : 0,
    minPriceDeltaRatio: Number.isFinite(minPriceDelta) ? minPriceDelta : 0,
    minOscDelta: Number.isFinite(minOscDelta) ? minOscDelta : 0,
    ...rsxVisibilityFlagsFrom(settings, defaults),
  };
}

function normalizeRsxSettingsFromAPI(raw, defaults = defaultRsxSettings()) {
  if (!raw || typeof raw !== 'object') return coerceRsxSettingsForAPI(defaults, defaults);
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const vis = rsxVisibilityFlagsFrom(raw, defaults);
  return coerceRsxSettingsForAPI({
    length: num(raw.length ?? raw.rsxLength, defaults.length),
    div_lookback: num(raw.div_lookback ?? raw.divLookback, defaults.div_lookback),
    signal_length: num(raw.signal_length ?? raw.signalLineLength, defaults.signal_length),
    source: raw.source || raw.rsxSource || defaults.source,
    pivot_radius: num(raw.pivot_radius ?? raw.pivotRadius, defaults.pivot_radius),
    min_price_delta_ratio: num(raw.min_price_delta_ratio ?? raw.minPriceDeltaRatio, defaults.min_price_delta_ratio),
    min_osc_delta: num(raw.min_osc_delta ?? raw.minOscDelta, defaults.min_osc_delta),
    ...vis,
  }, defaults);
}

function chartTime(raw) {
  const t = Number(raw);
  if (!Number.isFinite(t)) return null;
  return Math.floor(t);
}

/** Navigator DTO times are Unix ms (OpenTime). Explicit ms→sec — not chartTime(). */
function navigatorMsToChartSec(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return ChartDataStore.msToChartSec(n);
}

/**
 * Loaded ColumnarStore island → pack fromMs/toMs (unix ms).
 * Uses first and last timestamps of one timesSec snapshot. Not TimeCamera.
 */
function navigatorIslandPackBounds(timesSec) {
  if (!Array.isArray(timesSec) || timesSec.length < 1) return null;
  const fromSec = Number(timesSec[0]);
  const toSec = Number(timesSec[timesSec.length - 1]);
  if (!Number.isFinite(fromSec) || !Number.isFinite(toSec) || toSec < fromSec) return null;
  if (typeof ChartDataStore === 'undefined' || typeof ChartDataStore.secToMs !== 'function') {
    return null;
  }
  const fromMs = ChartDataStore.secToMs(fromSec);
  const toMs = ChartDataStore.secToMs(toSec);
  if (!(fromMs > 0) || !(toMs > 0) || toMs < fromMs) return null;
  return { fromMs, toMs };
}

function navigatorPackRequestKey(parts = {}) {
  const symbol = String(parts.symbol || '');
  const tf = String(parts.tf || '');
  const fromMs = Number.isFinite(Number(parts.fromMs)) ? String(Math.floor(Number(parts.fromMs))) : '';
  const toMs = Number.isFinite(Number(parts.toMs)) ? String(Math.floor(Number(parts.toMs))) : '';
  const epoch = Number.isFinite(Number(parts.epoch)) ? String(Math.floor(Number(parts.epoch))) : '';
  return `nav:${symbol}:${tf}:${fromMs}:${toMs}:${epoch}`;
}

function navigatorPackRequestMatches(request, current) {
  if (!request || !current) return false;
  if (Number(request.epoch) !== Number(current.epoch)) return false;
  if (String(request.tf) !== String(current.tf)) return false;
  if (String(request.symbol || '') !== String(current.symbol || '')) return false;
  if (Number(request.fromMs) !== Number(current.fromMs)) return false;
  if (Number(request.toMs) !== Number(current.toMs)) return false;
  return true;
}

function navigatorPackWindowBounds(fromMs, toMs) {
  const lo = fromMs > 0 ? fromMs : 1;
  const hi = toMs > 0 ? toMs : Number.MAX_SAFE_INTEGER;
  return { lo, hi };
}

function navigatorLinePriceAtMs(line, tMs) {
  const t1 = Number(line && line.time1);
  const t2 = Number(line && line.time2);
  const y1 = Number(line && line.y1);
  const y2 = Number(line && line.y2);
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t2 === t1) return y1;
  return y1 + (y2 - y1) * (tMs - t1) / (t2 - t1);
}

/** True when the line does not intersect [fromMs, toMs] (Go clip keep=false outside). */
function navigatorLineOutsideMsRange(line, fromMs, toMs) {
  const t1 = Number(line && line.time1);
  const t2 = Number(line && line.time2);
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t1 <= 0 || t2 <= 0) return true;
  const { lo, hi } = navigatorPackWindowBounds(fromMs, toMs);
  return t2 < lo || t1 > hi;
}

/** Complement of Go clipNavigatorLineToWindow: keep stubs strictly outside [fromMs, toMs]. */
function navigatorLineStubsOutsideMsRange(line, fromMs, toMs) {
  const t1 = Number(line && line.time1);
  const t2 = Number(line && line.time2);
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t1 <= 0 || t2 <= 0) return [line];
  const { lo, hi } = navigatorPackWindowBounds(fromMs, toMs);
  if (t2 < lo || t1 > hi) return [line];
  if (t1 >= lo && t2 <= hi) return [];
  const stubs = [];
  if (t1 < lo) {
    stubs.push({ ...line, time2: lo, y2: navigatorLinePriceAtMs(line, lo) });
  }
  if (t2 > hi) {
    stubs.push({ ...line, time1: hi, y1: navigatorLinePriceAtMs(line, hi) });
  }
  return stubs;
}

function navigatorMarkerOutsideMsRange(marker, fromMs, toMs) {
  const t = Number(marker && marker.time);
  if (!Number.isFinite(t) || t <= 0) return true;
  const { lo, hi } = navigatorPackWindowBounds(fromMs, toMs);
  return t < lo || t > hi;
}

function navigatorZoneStubsOutsideMsRange(zone, fromMs, toMs) {
  const t1 = Number(zone && (zone.startTime ?? zone.time1));
  const t2 = Number(zone && (zone.endTime ?? zone.time2));
  if (!Number.isFinite(t1) || !Number.isFinite(t2) || t1 <= 0 || t2 <= 0) return [zone];
  const { lo, hi } = navigatorPackWindowBounds(fromMs, toMs);
  if (t2 < lo || t1 > hi) return [zone];
  if (t1 >= lo && t2 <= hi) return [];
  const stubs = [];
  const startKey = Object.prototype.hasOwnProperty.call(zone, 'startTime') ? 'startTime' : 'time1';
  const endKey = Object.prototype.hasOwnProperty.call(zone, 'endTime') ? 'endTime' : 'time2';
  if (t1 < lo) {
    stubs.push({ ...zone, [endKey]: lo });
  }
  if (t2 > hi) {
    stubs.push({ ...zone, [startKey]: hi });
  }
  return stubs;
}

/**
 * READY / READY-EMPTY replacement: next pack owns [fromMs,toMs].
 * Previous geometry outside that range is kept (including clipped stubs).
 * Same chart TF only.
 */
function mergeNavigatorCommittedPack(prevPayload, nextPayload, fromMs, toMs, tf) {
  if (!nextPayload) return prevPayload || null;
  if (!prevPayload || !prevPayload.navigators || !prevPayload.navigators.price) return nextPayload;
  const prevPrice = prevPayload.navigators.price;
  const nextPrice = nextPayload.navigators && nextPayload.navigators.price;
  if (!nextPrice) return nextPayload;
  const wantTf = String(tf || '');
  const prevLines = Array.isArray(prevPrice.lines) ? prevPrice.lines : [];
  if (wantTf) {
    const sample = prevLines.find((ln) => ln && ln.interval);
    if (sample && String(sample.interval) !== wantTf) return nextPayload;
  }
  const keptLines = [];
  for (let i = 0; i < prevLines.length; i++) {
    const stubs = navigatorLineStubsOutsideMsRange(prevLines[i], fromMs, toMs);
    for (let j = 0; j < stubs.length; j++) keptLines.push(stubs[j]);
  }
  const nextLines = Array.isArray(nextPrice.lines) ? nextPrice.lines : [];
  const keptMarkers = (Array.isArray(prevPrice.markers) ? prevPrice.markers : [])
    .filter((m) => navigatorMarkerOutsideMsRange(m, fromMs, toMs));
  const nextMarkers = Array.isArray(nextPrice.markers) ? nextPrice.markers : [];
  const prevZones = Array.isArray(prevPrice.backgroundZones) ? prevPrice.backgroundZones : [];
  const keptZones = [];
  for (let i = 0; i < prevZones.length; i++) {
    const stubs = navigatorZoneStubsOutsideMsRange(prevZones[i], fromMs, toMs);
    for (let j = 0; j < stubs.length; j++) keptZones.push(stubs[j]);
  }
  const nextZones = Array.isArray(nextPrice.backgroundZones) ? nextPrice.backgroundZones : [];
  const price = {
    ...nextPrice,
    lines: keptLines.concat(nextLines),
    markers: keptMarkers.concat(nextMarkers),
    backgroundZones: keptZones.concat(nextZones),
  };
  return {
    ...nextPayload,
    navigators: { ...nextPayload.navigators, price },
  };
}

function navigatorPackCommitMatches(request, current) {
  if (!request || !current) return false;
  if (Number(request.epoch) !== Number(current.epoch)) return false;
  if (String(request.tf) !== String(current.tf)) return false;
  if (String(request.symbol || '') !== String(current.symbol || '')) return false;
  const reqFrom = Number(request.fromMs);
  const reqTo = Number(request.toMs);
  const curFrom = Number(current.fromMs);
  const curTo = Number(current.toMs);
  if (!Number.isFinite(reqFrom) || !Number.isFinite(reqTo)) return false;
  if (!Number.isFinite(curFrom) || !Number.isFinite(curTo)) return false;
  if (reqFrom !== curFrom) return false;
  if (reqTo < curFrom || reqTo > curTo) return false;
  return true;
}

function navigatorLineEndpointRange(lines) {
  let n = 0;
  let earliest = null;
  let latest = null;
  (lines || []).forEach((line) => {
    const t1 = Number(line && line.time1);
    const t2 = Number(line && line.time2);
    if (!Number.isFinite(t1) || !Number.isFinite(t2) || t1 <= 0 || t2 <= 0) return;
    n += 1;
    const lo = Math.min(t1, t2);
    const hi = Math.max(t1, t2);
    earliest = earliest == null ? lo : Math.min(earliest, lo);
    latest = latest == null ? hi : Math.max(latest, hi);
  });
  return { count: n, earliest, latest };
}

function measureNavigatorCoverage(stages = {}) {
  const times = Array.isArray(stages.storeTimesSec) ? stages.storeTimesSec : [];
  const storeCount = times.length;
  const storeFirst = storeCount ? Number(times[0]) : null;
  const storeLast = storeCount ? Number(times[storeCount - 1]) : null;
  const island = storeCount ? navigatorIslandPackBounds(times) : null;
  const packRange = navigatorLineEndpointRange(stages.packLines);
  const mappedRange = navigatorLineEndpointRange(stages.mappedLines);
  const primitiveReceived = Array.isArray(stages.primitiveLines)
    ? stages.primitiveLines.length
    : (Number.isFinite(Number(stages.primitiveReceived)) ? Number(stages.primitiveReceived) : null);
  return {
    columnarStore: {
      count: storeCount,
      firstSec: storeFirst,
      lastSec: storeLast,
    },
    islandBounds: island,
    restPack: {
      fromMs: Number.isFinite(Number(stages.fromMs)) ? Number(stages.fromMs) : null,
      toMs: Number.isFinite(Number(stages.toMs)) ? Number(stages.toMs) : null,
      lineCount: packRange.count,
      earliest: packRange.earliest,
      latest: packRange.latest,
    },
    mapper: {
      inputCount: packRange.count,
      outputCount: mappedRange.count,
      earliest: mappedRange.earliest,
      latest: mappedRange.latest,
    },
    primitive: {
      received: primitiveReceived,
      rendered: Number.isFinite(Number(stages.primitiveRendered))
        ? Number(stages.primitiveRendered)
        : null,
    },
  };
}

function isWarmupOscValue(value) {
  return value == null || !Number.isFinite(value) || value === 0 || value === 50;
}

function isValidOHLC(open, high, low, close) {
  return (
    Number.isFinite(open) && Number.isFinite(high)
    && Number.isFinite(low) && Number.isFinite(close)
    && open > 0 && high > 0 && low > 0 && close > 0
  );
}

function normalizeCandle(c) {
  if (!c) return null;
  const time = chartTime(c?.time ?? c?.Time);
  const open = Number(c.open ?? c.Open);
  const high = Number(c.high ?? c.High);
  const low = Number(c.low ?? c.Low);
  const close = Number(c.close ?? c.Close);
  if (time == null) return null;
  if (!isValidOHLC(open, high, low, close)) return null;
  return {
    time,
    open,
    high,
    low,
    close,
    volume: Number.isFinite(Number(c.volume ?? c.Volume)) ? Number(c.volume ?? c.Volume) : 0,
  };
}

function toCandles(raw) {
  return (raw || [])
    .map(normalizeCandle)
    .filter(Boolean);
}

/** Columnar SoA history payload → row candles for ChartDataStore. */
function columnarToCandles(data) {
  if (!data || !Array.isArray(data.times)) return [];
  const times = data.times;
  const cols = data.candles && typeof data.candles === 'object' ? data.candles : {};
  const n = times.length;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const bar = normalizeCandle({
      time: times[i],
      open: cols.open?.[i],
      high: cols.high?.[i],
      low: cols.low?.[i],
      close: cols.close?.[i],
      volume: cols.volume?.[i],
    });
    if (bar) count++;
  }
  if (count === 0) return [];
  const out = new Array(count);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const bar = normalizeCandle({
      time: times[i],
      open: cols.open?.[i],
      high: cols.high?.[i],
      low: cols.low?.[i],
      close: cols.close?.[i],
      volume: cols.volume?.[i],
    });
    if (bar) out[j++] = bar;
  }
  return out;
}

function toLineClose(candles) {
  return candles.map((c) => ({ time: Number(c.time), value: Number(c.close) }));
}

function toLine(raw, key) {
  return (raw || []).map((p) => {
    const time = chartTime(p?.time);
    if (time == null) return { time: 0 };
    const value = Number(p[key]);
    if (isWarmupOscValue(value)) return { time: Number(time) };
    return { time: Number(time), value };
  });
}

function normalizeOscPoint(p) {
  const time = chartTime(p?.time ?? p?.Time);
  if (time == null) return null;
  const res = { time: Number(time) };
  const fields = [
  ['jurik', p.jurik],
  ['rsx', p.rsx],
  ['rsx_signal', p.rsx_signal ?? p.rsxSignal],
  ['rsiPrice', p.rsiPrice],
  ['rsiHl2', p.rsiHl2],
  ['rsiVolFast', p.rsiVolFast],
  ['rsiVolSlow', p.rsiVolSlow],
  ['color', p.color],
  ['marker', p.marker],
  ];
  for (const [key, value] of fields) {
    if (value !== undefined) res[key] = value;
  }
  return res;
}

function chartPointsToOsc(points) {
  return (points || [])
    .map((p) => normalizeOscPoint({
      time: chartTime(p.time ?? p.Time),
      jurik: p.jurik ?? p.Jurik,
      rsx: p.rsx ?? p.Rsx,
      rsx_signal: p.rsx_signal ?? p.rsxSignal ?? p.RsxSignal,
      rsiPrice: p.rsiPrice ?? p.RsiPrice,
      rsiHl2: p.rsiHl2 ?? p.RsiHl2,
      rsiVolFast: p.rsiVolFast ?? p.wozduh_up ?? p.RsiVolFast,
      rsiVolSlow: p.rsiVolSlow ?? p.wozduh_down ?? p.RsiVolSlow,
      color: p.color ?? p.Color,
      marker: p.marker ?? p.Marker,
    }))
    .filter(Boolean);
}

function chartPointsToCandles(points) {
  return toCandles((points || []).map((p) => ({
    time: p.time ?? p.Time,
    open: p.open ?? p.Open,
    high: p.high ?? p.High,
    low: p.low ?? p.Low,
    close: p.close ?? p.Close,
    volume: p.volume ?? p.Volume,
  })));
}

function chartPointsToStorePayload(points, annotations) {
  return {
    candles: chartPointsToCandles(points),
    oscillators: chartPointsToOsc(points),
    annotations,
  };
}

function toVolumeBars(candles) {
  return (candles || []).map((c) => ({
    time: c.time,
    value: c.volume || 0,
    color: c.close >= c.open ? CHART_STYLES.volumeBar.upColor : CHART_STYLES.volumeBar.downColor,
  }));
}

function normalizeAnnotationPane(pane) {
  const key = String(pane || 'rsx').trim().toLowerCase();
  if (key === 'price' || key === 'wozduh') return key;
  return 'rsx';
}

function annotationToNativeMarker(ann) {
  const rawTime = ann?.time ?? ann?.Time;
  const time = chartTime(rawTime);
  if (time == null || !Number.isFinite(time)) return null;
  const label = String(ann?.label ?? ann?.Label ?? ann?.text ?? '').trim();
  const upper = label.toUpperCase();
  // Phase F: drop legacy RSX trading labels (navigator HH/LL use a separate path).
  if (['S', 'SS', 'L', 'LL', 'P'].includes(upper)) return null;
  const text = upper === 'BULL' ? 'Bull' : (upper === 'BEAR' ? 'Bear' : label);
  return {
    time: Number(time),
    position: ann?.position || 'belowBar',
    color: (typeof ChartTheme !== 'undefined')
      ? ChartTheme.resolve(ann?.color, ChartTheme.bull)
      : (ann?.color || '#00e676'),
    shape: ann?.shape || 'circle',
    text,
    source: ann?.source || ann?.Source || '',
    _rawTime: rawTime,
  };
}

function navigatorBarIndexToTime(index, candles) {
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || !candles || idx >= candles.length) return null;
  return chartTime(candles[idx].time);
}

function mapNavigatorBackgroundZones(zones) {
  return (zones || []).map((zone) => {
    const time1 = navigatorMsToChartSec(zone.startTime);
    const time2 = navigatorMsToChartSec(zone.endTime);
    if (time1 == null || time2 == null) return null;
    return {
      startTime: Math.floor(time1),
      endTime: Math.floor(time2),
      time1: Math.floor(time1),
      time2: Math.floor(time2),
      color: zone.color,
    };
  }).filter(Boolean);
}

function navigatorBarColorMap(barColors, candles) {
  const colorByTime = new Map();
  if (!barColors) return colorByTime;

  if (Array.isArray(barColors)) {
    barColors.forEach((entry) => {
      if (!entry?.color) return;
      const t = navigatorMsToChartSec(entry.time)
        ?? navigatorBarIndexToTime(entry.index, candles);
      if (t != null) colorByTime.set(t, entry.color);
    });
    return colorByTime;
  }

  if (typeof barColors === 'object') {
    Object.entries(barColors).forEach(([rawTime, color]) => {
      const t = navigatorMsToChartSec(rawTime);
      if (t != null && color) colorByTime.set(t, color);
    });
  }
  return colorByTime;
}

function barSlopeFromLine(line) {
  const y1 = Number(line.y1);
  const y2 = Number(line.y2);
  const x1 = Number(line.x1);
  const x2 = Number(line.x2);
  if (!Number.isFinite(y1) || !Number.isFinite(y2) || !Number.isFinite(x1) || !Number.isFinite(x2)) {
    return 0;
  }
  const dx = x2 - x1;
  if (dx === 0) return 0;
  return (y2 - y1) / dx;
}

function mapNavigatorLinesForChart(lines, candles) {
  return (lines || []).map((line) => {
    let time1 = navigatorMsToChartSec(line.time1);
    let time2 = navigatorMsToChartSec(line.time2);
    if (time1 == null) time1 = navigatorBarIndexToTime(line.x1, candles);
    if (time2 == null) time2 = navigatorBarIndexToTime(line.x2, candles);
    if (time1 == null || time2 == null) return null;
    return {
      time1: Math.floor(time1),
      time2: Math.floor(time2),
      x1: Math.floor(time1),
      y1: line.y1,
      x2: Math.floor(time2),
      y2: line.y2,
      barX1: line.x1,
      barX2: line.x2,
      slope: Number.isFinite(line.slope) ? line.slope : barSlopeFromLine(line),
      isActive: line.isActive === true,
      color: line.color,
      style: line.style,
      layer: line.layer || '',
      endReason: line.endReason || '',
      confirmedAt: navigatorMsToChartSec(line.confirmedAt),
    };
  }).filter(Boolean);
}

function mapNavigatorMarkersForChart(markers, candles) {
  return (markers || []).map((m) => {
    const time = navigatorMsToChartSec(m.time) ?? navigatorBarIndexToTime(m.index, candles);
    if (time == null) return null;
    const type = String(m.type || m.text || '').trim();
    const color = m.color || '';
    const price = Number(m.price ?? m.y);
    const out = {
      time: Math.floor(time),
      type,
      layer: m.layer || '',
      color,
      price: Number.isFinite(price) ? price : null,
      confirmedAt: navigatorMsToChartSec(m.confirmedAt),
    };
    if (type === 'HH') {
      out.position = 'aboveBar';
      out.kind = 'HH';
      out.text = 'HH';
    } else if (type === 'LL') {
      out.position = 'belowBar';
      out.kind = 'LL';
      out.text = 'LL';
    } else if (type === 'PrevH') {
      out.position = 'inBar';
      out.kind = 'PrevH';
      out.shape = 'circle';
    } else if (type === 'PrevL') {
      out.position = 'inBar';
      out.kind = 'PrevL';
      out.shape = 'circle';
    } else if (type === 'WickBreak' || type === 'WickBreakBull' || type === 'WickBreakBear'
      || type === 'CloseBreak' || type === 'CloseBreakLong' || type === 'CloseBreakShort') {
      out.position = 'inBar';
      const c = String(color).toLowerCase();
      out.kind = type === 'WickBreak' && c === '#085def' ? 'WickBreakBull'
        : type === 'WickBreak' && c === '#ff5d00' ? 'WickBreakBear'
        : type;
      out.shape = 'circle';
      out.size = 1;
    } else {
      out.position = 'inBar';
      out.kind = type;
      out.shape = 'circle';
    }
    return out;
  }).filter(Boolean);
}

function normalizeTradeRow(t) {
  const pnl = Number(t.pnl ?? 0);
  return {
    entryTime: t.entryTime ?? 0,
    exitTime: t.exitTime ?? t.time ?? 0,
    side: t.side || '—',
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    fee: t.fee,
    slippagePct: t.slippagePct,
    pnl,
    exitReason: t.exitReason || t.reason || '—',
    duration: t.duration,
  };
}

if (typeof window !== 'undefined') {
  window.Mappers = {
    chartTime,
    isWarmupOscValue,
    isValidOHLC,
    normalizeCandle,
    normalizeOscPoint,
    chartPointsToOsc,
    chartPointsToCandles,
    chartPointsToStorePayload,
    toCandles,
    columnarToCandles,
    toLine,
    toLineClose,
    toVolumeBars,
    annotationToNativeMarker,
    normalizeAnnotationPane,
    mapNavigatorLinesForChart,
    mapNavigatorMarkersForChart,
    mapNavigatorBackgroundZones,
    navigatorBarColorMap,
    navigatorBarIndexToTime,
    navigatorMsToChartSec,
    navigatorIslandPackBounds,
    navigatorPackRequestKey,
    navigatorPackRequestMatches,
    navigatorPackCommitMatches,
    mergeNavigatorCommittedPack,
    navigatorLineOutsideMsRange,
    navigatorLineEndpointRange,
    measureNavigatorCoverage,
    normalizeStrategyMatrix,
    normalizeStrategyThresholds,
    normalizeRsxSettingsFromAPI,
    coerceRsxSettingsForAPI,
    overlayRsxVisibility,
    rsxVisibilityFlagsFrom,
    rsxVisibleFactSources,
    rsxVisibilityMask,
    rsxAnnotationSourceVisible,
    normalizeTf,
    resolveTf,
    normalizeTradeRow,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    chartTime,
    navigatorMsToChartSec,
    navigatorIslandPackBounds,
    navigatorPackRequestKey,
    navigatorPackRequestMatches,
    navigatorPackCommitMatches,
    mergeNavigatorCommittedPack,
    navigatorLineOutsideMsRange,
    navigatorLineEndpointRange,
    measureNavigatorCoverage,
    mapNavigatorLinesForChart,
    mapNavigatorMarkersForChart,
    mapNavigatorBackgroundZones,
    navigatorBarColorMap,
    navigatorBarIndexToTime,
  };
}
