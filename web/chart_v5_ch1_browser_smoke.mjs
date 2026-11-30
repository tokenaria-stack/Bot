/** Chapter 1 live smoke against :8080. Not a full cert. */
import { spawn } from 'node:child_process';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9336;
const URL = `http://127.0.0.1:8080/?lwc-ch1=${Date.now()}`;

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
  const r = await page.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result && r.result.value;
}

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${DBG}`, '--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=/tmp/lwc-ch1-smoke-${Date.now()}`, '--window-size=1200,900', URL,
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
  const v = await ev(page, `!!(window.ChartAdapter && ChartAdapter.isInitialized && ChartAdapter.isInitialized('primary') && window.LightweightCharts && LightweightCharts.CandlestickSeries)`);
  if (v) { ready = true; break; }
  await new Promise((r) => setTimeout(r, 250));
}
await new Promise((r) => setTimeout(r, 800));
const out = await ev(page, `(() => {
  const L = window.LightweightCharts;
  const a = window.ChartAdapter;
  const chart = a.getChart('primary');
  const same = a.getChart('primary') === a.getChart('primary', 'rsx');
  const panes = chart && chart.panes ? chart.panes().length : -1;
  const p0 = a.getPane('primary', 'price');
  const p1 = a.getPane('primary', 'wozduh');
  const p2 = a.getPane('primary', 'rsx');
  const stack = document.getElementById('charts-stack');
  const h = {
    price: p0 && p0.getHeight ? p0.getHeight() : null,
    woz: p1 && p1.getHeight ? p1.getHeight() : null,
    rsx: p2 && p2.getHeight ? p2.getHeight() : null,
  };
  return {
    ready: true,
    hasCandlestickSeries: typeof L.CandlestickSeries,
    paneCount: panes,
    sameChartShim: same,
    panesOk: !!(p0 && p1 && p2 && p0 !== p1),
    dataLwcPanes: stack && stack.getAttribute('data-lwc-panes'),
    splitterCount: document.querySelectorAll('.pane-splitter').length,
    heights: h,
  };
})()`);

async function mouse(type, x, y, extra) {
  await page.send('Input.dispatchMouseEvent', { type, x: Number(x), y: Number(y), ...(extra || {}) });
}
const h0 = out.heights;
const stackBox = await ev(page, `(() => { const el = document.getElementById('price-chart') || document.getElementById('charts-stack'); const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`);
const sepY = stackBox.y + h0.price + h0.woz;
const sepX = stackBox.x + Math.min(stackBox.w * 0.35, 400);
await mouse('mouseMoved', sepX, sepY);
await mouse('mousePressed', sepX, sepY, { button: 'left', clickCount: 1, buttons: 1 });
for (let i = 1; i <= 8; i++) {
  await mouse('mouseMoved', sepX, sepY + i * 8, { button: 'left', buttons: 1 });
  await new Promise((r) => setTimeout(r, 20));
}
await mouse('mouseReleased', sepX, sepY + 64, { button: 'left', clickCount: 1 });
await new Promise((r) => setTimeout(r, 80));
const h1 = await ev(page, `(() => {
  const a = window.ChartAdapter;
  return {
    price: a.getPane('primary','price').getHeight(),
    woz: a.getPane('primary','wozduh').getHeight(),
    rsx: a.getPane('primary','rsx').getHeight(),
  };
})()`);
out.drag = { before: h0, after: h1, dPrice: h1.price - h0.price, dWoz: h1.woz - h0.woz, dRsx: h1.rsx - h0.rsx };
const extra = await ev(page, `Promise.resolve().then(async () => {
  const ws = window.Workspace;
  if (!ws || typeof ws.add !== 'function') return { error: 'no Workspace.add' };
  const primaryPanes = window.ChartAdapter.getChart('primary').panes().length;
  let id = null;
  try { id = await ws.add({ timeframe: '1h' }); } catch (e) { return { error: String(e && e.message ? e.message : e) }; }
  const extraChart = window.ChartAdapter.getChart(id);
  const extraPanes = extraChart && extraChart.panes ? extraChart.panes().length : -1;
  const extraSame = extraChart === window.ChartAdapter.getChart(id, 'rsx');
  const primaryStill = window.ChartAdapter.getChart('primary').panes().length;
  const removed = typeof ws.remove === 'function' ? ws.remove(id) : false;
  const primaryAfter = window.ChartAdapter.isInitialized('primary');
  return {
    id, extraPanes, extraSame, primaryPanes, primaryStill, removed, primaryAfter,
  };
})`);
out.extra = extra;
console.log(JSON.stringify({ ready, out }, null, 2));
page.ws.close();
chrome.kill();
if (!ready || !out || out.paneCount !== 3 || !out.sameChartShim || !out.panesOk || out.dataLwcPanes !== '1') {
  process.exit(2);
}
if (Math.abs(out.drag.dPrice) > 2 || (out.drag.dWoz === 0 && out.drag.dRsx === 0)) {
  console.error('separator drag did not move adjacent panes or moved price');
  process.exit(2);
}
if (out.extra && out.extra.error) {
  console.error('extra slot', out.extra.error);
  process.exit(2);
}
if (out.extra && (out.extra.extraPanes !== 3 || !out.extra.primaryAfter || out.extra.primaryStill !== 3)) {
  console.error('extra slot lifecycle failed', out.extra);
  process.exit(2);
}
