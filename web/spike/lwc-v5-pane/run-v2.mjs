/**
 * V2 validation driver. Uses the live dashboard on :8080 (real /api/history).
 * Does not modify production. Isolated Chrome profile.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'http://127.0.0.1:8080/spike/lwc-v5-pane';
const DBG = 9335;

async function cdpConnect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, err) => {
    ws.addEventListener('open', ok);
    ws.addEventListener('error', err);
  });
  let id = 0;
  function send(method, params) {
    id += 1;
    const payload = { id, method, params: params || {} };
    ws.send(JSON.stringify(payload));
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

function num(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

async function mouse(page, type, x, y, extra) {
  const nx = num(x);
  const ny = num(y);
  if (nx == null || ny == null) throw new Error('bad mouse ' + x + ',' + y);
  return page.send('Input.dispatchMouseEvent', { type, x: nx, y: ny, ...(extra || {}) });
}

async function evalJSON(page, expr) {
  const r = await page.send('Runtime.evaluate', {
    expression: expr,
    returnByValue: true,
    awaitPromise: true,
  });
  return r.result && r.result.value;
}

function median(arr) {
  const a = arr.filter((x) => Number.isFinite(x)).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.floor(a.length / 2)];
}

async function waitReady(page, expr, tries) {
  for (let i = 0; i < (tries || 50); i++) {
    const v = await evalJSON(page, expr);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('timeout waiting ' + expr);
}

async function main() {
  const health = await fetch('http://127.0.0.1:8080/api/state?tf=1m&limit=1').then((r) => r.json()).catch((e) => ({ error: String(e) }));
  if (health.error || health.status !== 'ready') {
    const report = {
      verdict: 'CONDITIONAL',
      blocker: { v23: 'dashboard :8080 /api/state not ready', health },
    };
    fs.writeFileSync(path.join(__dirname, 'v2-results.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }

  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${DBG}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=/tmp/lwc-v5-pane-v2-${Date.now()}`,
    '--window-size=1200,1000',
    `${BASE}/index.html?v2=${Date.now()}`,
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      version = await fetch(`http://127.0.0.1:${DBG}/json/version`).then((r) => r.json());
      break;
    } catch { /* wait */ }
  }
  if (!version) {
    chrome.kill();
    throw new Error('chrome debug port down');
  }

  let pageInfo = null;
  for (let i = 0; i < 40; i++) {
    const list = await fetch(`http://127.0.0.1:${DBG}/json/list`).then((r) => r.json());
    pageInfo = list.find((t) => t.type === 'page' && (t.url || '').includes('lwc-v5-pane'));
    if (pageInfo && pageInfo.webSocketDebuggerUrl) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const page = await cdpConnect(pageInfo.webSocketDebuggerUrl);
  await page.send('Runtime.enable');
  await page.send('Page.enable');

  await waitReady(page, 'window.__SPIKE_BUILD__ === 5 && !!window.__SPIKE_V2__ && !!window.__SPIKE_RESULTS__.buildOk');
  await waitReady(page, `(function(){
    const p = window.__SPIKE_V2__.paneHeights();
    return p.price > 80 && p.woz > 40 && p.rsx > 40;
  })()`);

  const ua = await evalJSON(page, 'navigator.userAgent');
  const env = { userAgent: ua, chrome: version.Browser, lwcSpike: '5.3.0', productionLwc: '4.2.1', symbol: health.symbol, tf: health.timeframe };

  /* —— V2.1 real drag —— */
  const hit = await evalJSON(page, 'JSON.parse(JSON.stringify(window.__SPIKE_V2__.wozRsxSeparatorHit()))');
  const before = await evalJSON(page, 'window.__SPIKE_V2__.paneHeights()');
  const samples = [{ i: 0, ...before }];
  let dragError = null;
  if (!hit || hit.error) {
    dragError = hit;
  } else {
    try {
      await mouse(page, 'mouseMoved', hit.x, hit.y);
      await mouse(page, 'mousePressed', hit.x, hit.y, { button: 'left', clickCount: 1, buttons: 1 });
      for (let i = 1; i <= 10; i++) {
        await mouse(page, 'mouseMoved', hit.x, hit.y + i * 8, { button: 'left', buttons: 1 });
        await new Promise((r) => setTimeout(r, 30));
        const h = await evalJSON(page, 'window.__SPIKE_V2__.paneHeights()');
        samples.push({ i, y: hit.y + i * 8, ...h });
      }
      await mouse(page, 'mouseReleased', hit.x, hit.y + 80, { button: 'left', clickCount: 1 });
      await new Promise((r) => setTimeout(r, 150));
    } catch (e) {
      dragError = String(e);
    }
  }
  const afterDrag = await evalJSON(page, 'window.__SPIKE_V2__.paneHeights()');
  await new Promise((r) => setTimeout(r, 200));
  const afterSettle = await evalJSON(page, 'window.__SPIKE_V2__.paneHeights()');
  const total = (h) => h.price + h.woz + h.rsx;
  const changedMid = samples.some((s, i) => i > 0 && (s.rsx !== samples[0].rsx || s.woz !== samples[0].woz));
  const v21 = {
    evidence: 'CDP Input.dispatchMouseEvent on DOM-located Wozduh↔RSX separator; not setHeight',
    hit, before, afterDrag, afterSettle, samples,
    dragError,
    deltas: {
      price: afterSettle.price - before.price,
      woz: afterSettle.woz - before.woz,
      rsx: afterSettle.rsx - before.rsx,
      total: total(afterSettle) - total(before),
    },
    continuous: changedMid,
    conserved: Math.abs(total(afterSettle) - total(before)) <= 4,
    stableAfterRelease: JSON.stringify(afterDrag) === JSON.stringify(afterSettle),
    jitter: samples.filter((s) => s.price).length > 2
      && samples.some((s, i) => i > 1 && Math.abs(s.rsx - samples[i - 1].rsx) > 80),
  };
  v21.pass = !dragError && v21.continuous && v21.conserved && (v21.deltas.rsx !== 0 || v21.deltas.woz !== 0);

  /* —— V2.2 axis —— */
  const v22 = await evalJSON(page, 'window.__SPIKE_V2__.runAxisExpansion()');
  v22.pass = !!v22.alwaysAligned; /* expansion is a finding, not a hard fail of architecture */

  /* —— V2.3 history —— */
  const v23 = await evalJSON(page, 'window.__SPIKE_V2__.runHistory()');
  const v23pass = !v23.blocker && v23.initial && v23.initial.bars >= 1000
    && v23.prepend && v23.prepend.ok
    && v23.prepend.driftFrom != null && v23.prepend.driftFrom <= 60
    && v23.malformed && v23.malformed.expectFail;
  v23.pass = !!v23pass;

  /* —— V2.4 5.3.0 repeats (already on this page; history is loaded) —— */
  const v53ops = [];
  for (let i = 0; i < 5; i++) {
    const ops = await evalJSON(page, 'window.__SPIKE_V2__.timeOps(3)');
    v53ops.push(ops);
  }
  const mem53 = await evalJSON(page, 'performance.memory ? performance.memory.usedJSHeapSize : null');
  const v53repeatHistory = [];
  for (let i = 0; i < 3; i++) {
    const h = await evalJSON(page, 'window.__SPIKE_V2__.runHistory()');
    v53repeatHistory.push({
      hydrateMs: h.initial && h.initial.hydrateMs,
      paintMs: h.initial && h.initial.paintMs,
      prependSetMs: h.prepend && h.prepend.setDataMs,
      fetchPreMs: h.prepend && h.prepend.fetchPreMs,
      bars: h.initial && h.initial.bars,
      total: h.prepend && h.prepend.totalBars,
    });
  }

  /* —— V2.4 4.2.1 page —— */
  await page.send('Page.navigate', { url: `${BASE}/compare-421.html?t=${Date.now()}` });
  await new Promise((r) => setTimeout(r, 800));
  await waitReady(page, 'typeof window.__COMPARE_421__ === "function"', 40);
  const v421 = await evalJSON(page, 'window.__COMPARE_421__(3)');

  const v24 = {
    evidence: 'same /api/history BTCUSDT 1m; 5.3.0 one-chart vs isolated 4.2.1 three-chart replica (not full ChartAdapter)',
    note: '4.2.1 page is a spike replica of three createChart(); production ChartAdapter was not modified or timed in-process',
    lwc53: {
      historyRepeats: v53repeatHistory,
      median: {
        hydrateMs: median(v53repeatHistory.map((x) => x.hydrateMs)),
        paintMs: median(v53repeatHistory.map((x) => x.paintMs)),
        prependSetMs: median(v53repeatHistory.map((x) => x.prependSetMs)),
        zoomMs: median(v53ops.flatMap((o) => o.zoom)),
        scrollMs: median(v53ops.flatMap((o) => o.scroll)),
      },
      heapUsed: mem53,
      paneResize: 'native drag V2.1 (one chart); 4.2.1 replica has no native pane separators',
    },
    lwc421: v421,
  };

  const report = { env, v21, v22, v23, v24 };
  const failed = [];
  if (!v21.pass) failed.push('V2.1');
  if (!v22.alwaysAligned) failed.push('V2.2-align');
  if (!v23.pass) failed.push('V2.3');
  /* expansion failure is a limitation, not automatic FAIL of architecture */
  let verdict = 'CONDITIONAL';
  if (v21.pass && v23.pass && v22.alwaysAligned && v22.expanded) verdict = 'PASS';
  else if (!v21.pass && !v23.pass) verdict = 'FAIL';
  else verdict = 'CONDITIONAL';
  report.failed = failed;
  report.verdict = verdict;
  report.v22Expanded = v22.expanded;

  const out = path.join(__dirname, 'v2-results.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    verdict,
    failed,
    env,
    v21: { pass: v21.pass, deltas: v21.deltas, continuous: v21.continuous, conserved: v21.conserved, hitSource: hit && hit.source, dragError: v21.dragError },
    v22: { expanded: v22.expanded, unique: v22.uniqueWidthsAcrossCases, aligned: v22.alwaysAligned },
    v23: { pass: v23.pass, blocker: v23.blocker, initial: v23.initial, prepend: v23.prepend && { total: v23.prepend.totalBars, driftFrom: v23.prepend.driftFrom, setDataMs: v23.prepend.setDataMs } },
    v24: { lwc53: v24.lwc53.median, lwc421: v421 && v421.median },
    out,
  }, null, 2));

  page.ws.close();
  chrome.kill();
  process.exit(verdict === 'PASS' ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
