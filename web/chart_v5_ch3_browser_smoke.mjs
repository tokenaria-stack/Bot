/** Chapter 3: pane membership + ChannelSeries pixels + prepend. */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9339;
const URL = `http://127.0.0.1:8080/?lwc-ch3=${Date.now()}`;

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
  `--user-data-dir=/tmp/lwc-ch3-smoke-${Date.now()}`, '--window-size=1200,900', URL,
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
  const v = await ev(page, `(() => {
    const a = window.ChartAdapter;
    if (!a || !a.isInitialized || !a.isInitialized('primary')) return false;
    const pane = a.getPane && a.getPane('primary', 'wozduh');
    const n = pane && pane.getSeries ? pane.getSeries().length : 0;
    return n > 2;
  })()`);
  if (v) { ready = true; break; }
  await new Promise((r) => setTimeout(r, 250));
}
for (let i = 0; i < 40; i++) {
  const n = await ev(page, `liveColumnarStore && liveColumnarStore.barCount ? liveColumnarStore.barCount() : 0`);
  if (n > 80) break;
  await new Promise((r) => setTimeout(r, 250));
}

const membership = await ev(page, `(() => {
  function pack(id) {
    const pane = ChartAdapter.getPane('primary', id);
    const series = (pane && pane.getSeries) ? pane.getSeries() : [];
    return {
      height: pane && pane.getHeight && pane.getHeight(),
      count: series.length,
      types: series.map((s) => (s.seriesType ? s.seriesType() : '?')),
    };
  }
  const f = window.DDRFactory;
  const ids = (f && f.seriesMap && typeof f.seriesMap.keys === 'function')
    ? Array.from(f.seriesMap.keys())
    : [];
  const woz = [];
  const rsx = [];
  const chans = [];
  for (let i = 0; i < ids.length; i++) {
    const e = f.seriesMap.get(ids[i]);
    if (!e) continue;
    if (e.hostId === 'wozduh') woz.push(String(ids[i]));
    if (e.hostId === 'rsx') rsx.push(String(ids[i]));
    if (e.kind === 'channel') chans.push(String(ids[i]));
  }
  return {
    price: pack('price'),
    wozduh: pack('wozduh'),
    rsx: pack('rsx'),
    ddrWozCount: woz.length,
    ddrRsxCount: rsx.length,
    channelIds: chans,
    cutover: !!(f && f.cutoverActive),
  };
})()`);

await new Promise((r) => setTimeout(r, 1500));
const shot = await page.send('Page.captureScreenshot', { format: 'png' });
const buf = Buffer.from(shot.data, 'base64');
const pngPath = '/tmp/lwc-ch3-panes.png';
writeFileSync(pngPath, buf);

const pixels = await ev(page, `(() => {
  const a = ChartAdapter;
  const p0 = a.getPane('primary','price');
  const p1 = a.getPane('primary','wozduh');
  const p2 = a.getPane('primary','rsx');
  const host = document.getElementById('price-chart');
  const r = host.getBoundingClientRect();
  function band(pane, fromTop) {
    const h = pane.getHeight();
    return { y: Math.round(r.y + fromTop + h * 0.45), x: Math.round(r.x + r.width * 0.4) };
  }
  let y0 = 0;
  const b0 = band(p0, y0); y0 += p0.getHeight();
  const b1 = band(p1, y0); y0 += p1.getHeight();
  const b2 = band(p2, y0);
  return { host: { x: r.x, y: r.y, w: r.width, h: r.height }, b0, b1, b2, h: { p0: p0.getHeight(), p1: p1.getHeight(), p2: p2.getHeight() } };
})()`);

const extra = await ev(page, `Promise.resolve().then(async () => {
  const ws = window.Workspace;
  if (!ws || typeof ws.add !== 'function') return { error: 'no Workspace.add' };
  let id = null;
  try { id = await ws.add({ timeframe: '1h' }); } catch (e) {
    return { error: String(e && e.message ? e.message : e) };
  }
  const extraPanes = ChartAdapter.getChart(id).panes().length;
  const removed = typeof ws.remove === 'function' ? ws.remove(id) : false;
  return { id, extraPanes, removed, primary: ChartAdapter.isInitialized('primary') };
})`);

const prepend = await ev(page, `(() => {
  const store = liveColumnarStore;
  const pane = ChartAdapter.getPane('primary', 'wozduh');
  const beforeTypes = pane.getSeries().map((s) => s.seriesType());
  const ts = ChartAdapter.getChart('primary').timeScale();
  const unixBefore = ts.getVisibleRange();
  const logical = ts.getVisibleLogicalRange();
  const times = store.snapshot().times;
  const anchor = ChartCompositor.captureViewportAnchor(times, logical);
  const step = Number(times[1]) - Number(times[0]);
  const nAdd = 40;
  const start = Number(times[0]) - nAdd * step;
  const olderTimes = Array.from({ length: nAdd }, (_, i) => start + i * step);
  const older = {
    times: olderTimes,
    candles: {
      open: olderTimes.map(() => 1), high: olderTimes.map(() => 1),
      low: olderTimes.map(() => 1), close: olderTimes.map(() => 1),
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
      const afterTypes = pane.getSeries().map((s) => s.seriesType());
      const unixAfter = ts.getVisibleRange();
      ok({
        mergeAdded: merge && merge.added,
        beforeTypes,
        afterTypes,
        unixBefore,
        unixAfter,
        driftFrom: unixAfter && unixBefore ? Math.abs(unixAfter.from - unixBefore.from) : null,
        customBefore: beforeTypes.filter((t) => t === 'Custom').length,
        customAfter: afterTypes.filter((t) => t === 'Custom').length,
      });
    });
  });
})()`);

const out = { ready, membership, pixels, extra, prepend, pngPath };
console.log(JSON.stringify(out, null, 2));
page.ws.close();
chrome.kill();

if (!ready || !membership || !membership.cutover) process.exit(2);
if (!(membership.wozduh.count > 0) || !(membership.rsx.count > 0)) {
  console.error('oscillator panes empty', membership);
  process.exit(2);
}
if (!(membership.price.types.includes('Candlestick'))) {
  console.error('price missing candles', membership.price);
  process.exit(2);
}
if (!(membership.ddrWozCount > 0) || !(membership.ddrRsxCount > 0)) {
  console.error('DDR hostId map empty', membership);
  process.exit(2);
}
if (membership.channelIds.length && membership.wozduh.types.filter((t) => t === 'Custom').length < 1) {
  console.error('ChannelSeries not on Wozduh pane', membership);
  process.exit(2);
}
if (membership.price.types.filter((t) => t === 'Custom').length > 0) {
  console.error('Custom series still on Price', membership.price);
  process.exit(2);
}
if (extra && extra.error) {
  console.error('extra slot', extra.error);
  process.exit(2);
}
if (extra && extra.extraPanes !== 3) {
  console.error('extra slot panes', extra);
  process.exit(2);
}
if (prepend && prepend.customBefore > 0 && prepend.customAfter !== prepend.customBefore) {
  console.error('channel left Wozduh after prepend', prepend);
  process.exit(2);
}
