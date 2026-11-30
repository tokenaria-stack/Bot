/** Chapter 2: unix visible-range identity around a real LEFT prepend if hydration runs. */
import { spawn } from 'node:child_process';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9338;
const URL = `http://127.0.0.1:8080/?lwc-ch2=${Date.now()}`;

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, err) => { ws.addEventListener('open', ok); ws.addEventListener('error', err); });
  let id = 0;
  function send(method, params) {
    id += 1;
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    return new Promise((ok, err) => {
      const onMsg = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id !== id) return;
        ws.removeEventListener('message', onMsg);
        if (msg.error) err(new Error(JSON.stringify(msg.error)));
        else ok(msg.result);
      };
      ws.addEventListener('message', onMsg);
    });
  }
  return { ws, send };
}

async function ev(page, expr) {
  const r = await page.send('Runtime.evaluate', {
    expression: expr, returnByValue: true, awaitPromise: true,
  });
  return r.result && r.result.value;
}

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${DBG}`, '--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=/tmp/lwc-ch2-smoke-${Date.now()}`, '--window-size=1200,900', URL,
], { stdio: 'ignore' });

let version = null;
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 150));
  try { version = await fetch(`http://127.0.0.1:${DBG}/json/version`).then((r) => r.json()); break; } catch { /* */ }
}
if (!version) { chrome.kill(); throw new Error('no chrome'); }
let pageInfo;
for (let i = 0; i < 40; i++) {
  const list = await fetch(`http://127.0.0.1:${DBG}/json/list`).then((r) => r.json());
  pageInfo = list.find((t) => t.type === 'page' && (t.url || '').includes('127.0.0.1:8080'));
  if (pageInfo?.webSocketDebuggerUrl) break;
  await new Promise((r) => setTimeout(r, 200));
}
const page = await cdp(pageInfo.webSocketDebuggerUrl);
await page.send('Runtime.enable');
let ready = false;
for (let i = 0; i < 50; i++) {
  const v = await ev(page, `!!(window.ChartAdapter && ChartAdapter.isInitialized && ChartAdapter.isInitialized('primary') && window.liveColumnarStore)`);
  if (v) { ready = true; break; }
  await new Promise((r) => setTimeout(r, 250));
}
await new Promise((r) => setTimeout(r, 1000));
for (let i = 0; i < 40; i++) {
  const n = await ev(page, `liveColumnarStore && liveColumnarStore.barCount ? liveColumnarStore.barCount() : 0`);
  if (n > 80) break;
  await new Promise((r) => setTimeout(r, 250));
}

const before = await ev(page, `(() => {
  const a = ChartAdapter;
  const chart = a.getChart('primary');
  const ts = chart.timeScale();
  const unix = ts.getVisibleRange && ts.getVisibleRange();
  const logical = ts.getVisibleLogicalRange && ts.getVisibleLogicalRange();
  const n = liveColumnarStore.barCount ? liveColumnarStore.barCount() : 0;
  const head = liveColumnarStore.firstTimeSec ? liveColumnarStore.firstTimeSec() : null;
  return {
    unix: unix && Number.isFinite(unix.from) ? { from: unix.from, to: unix.to } : null,
    logical: logical && Number.isFinite(logical.from) ? { from: logical.from, to: logical.to } : null,
    bars: n,
    head,
    paneCount: chart.panes ? chart.panes().length : -1,
  };
})()`);

const moved = await ev(page, `(() => {
  const a = ChartAdapter;
  const chart = a.getChart('primary');
  const n = liveColumnarStore.barCount();
  if (!(n > 80)) return { ok: false, reason: 'too-few-bars' };
  const from = 8;
  const to = 68;
  if (typeof a.setVisibleLogicalRange === 'function') {
    a.setVisibleLogicalRange('primary', { from, to });
  } else {
    chart.timeScale().setVisibleLogicalRange({ from, to });
  }
  return { ok: true, from, to };
})()`);

await new Promise((r) => setTimeout(r, 400));
const hist = await ev(page, `(() => {
  const ts = ChartAdapter.getChart('primary').timeScale();
  const unix = ts.getVisibleRange();
  const logical = ts.getVisibleLogicalRange();
  return {
    unix: unix && { from: unix.from, to: unix.to },
    logical: logical && { from: logical.from, to: logical.to },
    bars: liveColumnarStore.barCount(),
    head: liveColumnarStore.firstTimeSec(),
  };
})()`);

const synthetic = await ev(page, `(() => {
  const store = liveColumnarStore;
  const chart = ChartAdapter.getChart('primary');
  const ts = chart.timeScale();
  const logical = ts.getVisibleLogicalRange();
  const unixBefore = ts.getVisibleRange();
  const snap = store.snapshot();
  const times = snap.times;
  const anchor = ChartCompositor.captureViewportAnchor(times, logical);
  const step = Number(times[1]) - Number(times[0]);
  const nAdd = 80;
  const start = Number(times[0]) - nAdd * step;
  const olderTimes = Array.from({ length: nAdd }, (_, i) => start + i * step);
  const older = {
    times: olderTimes,
    candles: {
      open: olderTimes.map(() => 1),
      high: olderTimes.map(() => 1),
      low: olderTimes.map(() => 1),
      close: olderTimes.map(() => 1),
      volume: olderTimes.map(() => 1),
    },
    plots: {},
  };
  const merge = store.prependMonolith(older, {
    viewFromSec: unixBefore && unixBefore.from,
    viewToSec: unixBefore && unixBefore.to,
  });
  const afterTimes = store.snapshot().times;
  const cam = TimeCamera.for('primary');
  cam.bindDataResolve({
    nearestLogicalForTime: (ms) => ChartCompositor.findIndexByTimeMs(afterTimes, ms),
  });
  const resolved = cam.resolveMarketTimePreserve({
    leftTimeMs: anchor.anchorTimeMs,
    rightTimeMs: anchor.rightTimeMs,
    logicalOffset: anchor.logicalOffset,
    rightLogicalOffset: anchor.rightLogicalOffset,
    tipLogical: afterTimes.length - 1,
    timesSec: afterTimes,
  });
  const paint = ChartCompositor.snapshotToStoreData(store.snapshot());
  ChartAdapter.applyFullData('primary', paint, { skipAnnotations: true, skipDecoration: true });
  ChartAdapter.forceVisibleLogicalRange('primary', { from: resolved.from, to: resolved.to });
  return new Promise((ok) => {
    requestAnimationFrame(() => {
      ChartAdapter.forceVisibleLogicalRange('primary', { from: resolved.from, to: resolved.to });
      const unixAfter = ts.getVisibleRange();
      const logicalAfter = ts.getVisibleLogicalRange();
      ok({
    mergeAdded: merge && merge.added,
    caseId: resolved && resolved.caseId,
    unixBefore: unixBefore && { from: unixBefore.from, to: unixBefore.to },
    unixAfter: unixAfter && { from: unixAfter.from, to: unixAfter.to },
    logicalBefore: logical && { from: logical.from, to: logical.to },
    logicalAfter: logicalAfter && { from: logicalAfter.from, to: logicalAfter.to },
    driftFrom: unixAfter && unixBefore ? Math.abs(unixAfter.from - unixBefore.from) : null,
    driftTo: unixAfter && unixBefore ? Math.abs(unixAfter.to - unixBefore.to) : null,
      });
    });
  });
})()`);

const extraIso = await ev(page, `Promise.resolve().then(async () => {
  const ws = window.Workspace;
  if (!ws || typeof ws.add !== 'function') return { error: 'no Workspace.add' };
  const primaryUnix = ChartAdapter.getChart('primary').timeScale().getVisibleRange();
  const primaryCam = TimeCamera.for('primary').getCanonical();
  let id = null;
  try { id = await ws.add({ timeframe: '1h' }); } catch (e) {
    return { error: String(e && e.message ? e.message : e) };
  }
  ChartAdapter.forceVisibleLogicalRange(id, { from: 3, to: 33 });
  const primaryAfter = TimeCamera.for('primary').getCanonical();
  const extraAfter = TimeCamera.for(id).getCanonical();
  const primaryUnixAfter = ChartAdapter.getChart('primary').timeScale().getVisibleRange();
  const removed = typeof ws.remove === 'function' ? ws.remove(id) : false;
  return {
    id,
    primaryFrom: primaryCam && primaryCam.visibleRange && primaryCam.visibleRange.from,
    primaryFromAfter: primaryAfter && primaryAfter.visibleRange && primaryAfter.visibleRange.from,
    extraFrom: extraAfter && extraAfter.visibleRange && extraAfter.visibleRange.from,
    primaryUnixFrom: primaryUnix && primaryUnix.from,
    primaryUnixFromAfter: primaryUnixAfter && primaryUnixAfter.from,
    removed,
  };
})`);

const out = {
  ready, before, moved, hist, synthetic,
  prepended: !!(synthetic && synthetic.mergeAdded > 0),
  unixDrift: synthetic && synthetic.driftFrom != null
    ? { from: synthetic.driftFrom, to: synthetic.driftTo }
    : ((hist && hist.unix && afterHydrate && afterHydrate.unix)
      ? {
        from: Math.abs(afterHydrate.unix.from - hist.unix.from),
        to: Math.abs(afterHydrate.unix.to - hist.unix.to),
      }
      : null),
  extraIso,
};
console.log(JSON.stringify(out, null, 2));
page.ws.close();
chrome.kill();

if (!ready || !before || before.paneCount !== 3) process.exit(2);
if (extraIso && extraIso.error) {
  console.error('extra slot', extraIso.error);
  process.exit(2);
}
if (extraIso && extraIso.primaryFromAfter !== extraIso.primaryFrom) {
  console.error('C1 failed: extra restore mutated primary canonical', extraIso);
  process.exit(2);
}
if (!(synthetic && synthetic.mergeAdded > 0 && synthetic.unixBefore && synthetic.unixAfter)) {
  console.error('synthetic prepend did not apply', synthetic);
  process.exit(2);
}
{
  const u = synthetic.unixBefore;
  const step = Math.abs((u.to - u.from) / Math.max(1, (synthetic.logicalBefore.to - synthetic.logicalBefore.from)));
  const limit = step * 1.01;
  if (synthetic.driftFrom > limit || synthetic.driftTo > limit) {
    console.error('unix viewport jumped more than one bar', synthetic, 'barSec~', step);
    process.exit(2);
  }
}
