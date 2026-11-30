/**
 * Headless driver for LWC-V5-PANE-SPIKE-V1.
 * Serves web/ over a local port, launches Chrome, runs window.__SPIKE_RUN__.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let rel = urlPath === '/' ? '/index.html' : urlPath;
      const file = path.join(WEB_ROOT, rel);
      if (!file.startsWith(WEB_ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const ext = path.extname(file);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function cdp(wsUrl, method, params, sessionId) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, err) => {
    ws.addEventListener('open', ok);
    ws.addEventListener('error', err);
  });
  let id = 0;
  function send(meth, par, sid) {
    id += 1;
    const payload = { id, method: meth, params: par || {} };
    if (sid) payload.sessionId = sid;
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
  const out = { ws, send };
  if (sessionId) out.sessionId = sessionId;
  return out;
}

async function main() {
  const { server, port } = await serve();
  const pageUrl = `http://127.0.0.1:${port}/spike/lwc-v5-pane/index.html?cb=${Date.now()}`;
  const dbgPort = 9334;
  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${dbgPort}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=/tmp/lwc-v5-pane-spike-chrome-${Date.now()}`,
    `--window-size=1200,1000`,
    pageUrl,
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      version = await fetch(`http://127.0.0.1:${dbgPort}/json/version`).then((r) => r.json());
      break;
    } catch {
      /* wait */
    }
  }
  if (!version) {
    chrome.kill();
    server.close();
    throw new Error('chrome debug port did not come up');
  }
  const browserWs = version.webSocketDebuggerUrl;
  const browser = await cdp(browserWs);
  const { sessionId } = await browser.send('Target.attachToBrowserTarget');
  /* list pages */
  let targets = await fetch(`http://127.0.0.1:${dbgPort}/json/list`).then((r) => r.json());
  let page = targets.find((t) => t.type === 'page' && (t.url || '').includes('lwc-v5-pane'));
  for (let i = 0; i < 30 && !page; i++) {
    await new Promise((r) => setTimeout(r, 200));
    targets = await fetch(`http://127.0.0.1:${dbgPort}/json/list`).then((r) => r.json());
    page = targets.find((t) => t.type === 'page' && (t.url || '').includes('lwc-v5-pane'));
  }
  if (!page) {
    console.error('targets', targets);
    chrome.kill();
    server.close();
    throw new Error('spike page target not found');
  }
  const pageCdp = await cdp(page.webSocketDebuggerUrl);
  await pageCdp.send('Runtime.enable');
  await pageCdp.send('Page.enable');

  /* wait for __SPIKE_RUN__ */
  let ready = false;
  for (let i = 0; i < 40; i++) {
    const ev = await pageCdp.send('Runtime.evaluate', {
      expression: 'typeof window.__SPIKE_RUN__ === "function" && window.__SPIKE_BUILD__ === 4 && window.LightweightCharts && window.LightweightCharts.version',
      returnByValue: true,
    });
        if (ev.result && ev.result.value) {
      const built = await pageCdp.send('Runtime.evaluate', {
        expression: '!!window.__SPIKE_RESULTS__ && window.__SPIKE_RESULTS__.buildOk !== false && document.querySelector("#chart canvas")',
        returnByValue: true,
      });
      if (built.result && built.result.value) {
        ready = true;
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!ready) {
    const snap = await pageCdp.send('Runtime.evaluate', {
      expression: 'document.getElementById("meta") && document.getElementById("meta").textContent',
      returnByValue: true,
    });
    chrome.kill();
    server.close();
    throw new Error('spike not ready: ' + JSON.stringify(snap));
  }

  const ran = await pageCdp.send('Runtime.evaluate', {
    expression: `(() => {
      try {
        const r = window.__SPIKE_RUN__();
        return Promise.resolve(r).then((v) => ({ ok: true, json: JSON.stringify(v) }));
      } catch (e) {
        return { ok: false, error: String(e && e.stack ? e.stack : e) };
      }
    })()`,
    returnByValue: true,
    awaitPromise: true,
  });
  const payload = ran.result && ran.result.value;
  if (!payload || !payload.ok) {
    console.error('SPIKE_RUN failed', JSON.stringify(ran, null, 2));
    chrome.kill();
    server.close();
    process.exit(1);
  }
  const results = JSON.parse(payload.json);
  fs.writeFileSync(path.join(__dirname, 'headless-results.json'), JSON.stringify(results, null, 2));

  function mouse(type, x, y, extra) {
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return Promise.resolve();
    return pageCdp.send('Input.dispatchMouseEvent', { type, x: nx, y: ny, ...(extra || {}) });
  }

  /* T6: move mouse across chart to populate crosshair */
  const box = await pageCdp.send('Runtime.evaluate', {
    expression: `(() => { const r = document.getElementById('chart').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`,
    returnByValue: true,
  });
  const b = box.result.value;
  await mouse('mouseMoved', b.x + b.w * 0.6, b.y + 80);
  await new Promise((r) => setTimeout(r, 80));
  await mouse('mouseMoved', b.x + b.w * 0.6, b.y + b.h * 0.55);
  await new Promise((r) => setTimeout(r, 80));
  await mouse('mouseMoved', b.x + b.w * 0.6, b.y + b.h * 0.82);
  await new Promise((r) => setTimeout(r, 80));
  const hair = await pageCdp.send('Runtime.evaluate', {
    expression: 'window.__SPIKE_CROSSHAIR__',
    returnByValue: true,
  });
  results.measurements = results.measurements || {};
  results.measurements.t6Live = hair.result.value;

  /* T4 live drag: press between woz/rsx using pane heights */
  const heights = await pageCdp.send('Runtime.evaluate', {
    expression: `(() => {
      const p = window.__SPIKE_RESULTS__.architecture;
      return p;
    })()`,
    returnByValue: true,
  });
  const paneH = await pageCdp.send('Runtime.evaluate', {
    expression: `(() => {
      const c = document.getElementById('chart');
      const r = c.getBoundingClientRect();
      return { top: r.y, left: r.x + r.width * 0.4 };
    })()`,
    returnByValue: true,
  });
  const ph = await pageCdp.send('Runtime.evaluate', {
    expression: `(function(){
      const host = document.getElementById('chart');
      const r = host.getBoundingClientRect();
      const res = window.__SPIKE_RESULTS__.measurements.t4;
      return { r, t4: res };
    })()`,
    returnByValue: true,
  });
  const t4m = ph.result.value && ph.result.value.t4;
  const r = ph.result.value && ph.result.value.r;
  if (t4m && r) {
    const ySep = r.y + t4m.before.hPrice0 + t4m.before.hWoz0;
    const x = r.x + (r.width * 0.45);
    await mouse('mousePressed', x, ySep, { button: 'left', clickCount: 1 });
    await mouse('mouseMoved', x, ySep + 40, { button: 'left' });
    await mouse('mouseReleased', x, ySep + 40, { button: 'left', clickCount: 1 });
    await new Promise((s) => setTimeout(s, 120));
    const afterDrag = await pageCdp.send('Runtime.evaluate', {
      expression: `(function(){
        const panes = document.querySelectorAll('#chart table');
        return {
          hair: window.__SPIKE_CROSSHAIR__,
          logText: document.getElementById('log').innerText.slice(0, 4000),
        };
      })()`,
      returnByValue: true,
    });
    results.measurements.t4Drag = { ySep, after: afterDrag.result.value };
  }

  const outPath = path.join(__dirname, 'headless-results.json');
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(JSON.stringify({
    verdict: results.verdict,
    failed: results.failed,
    runtime: results.runtime,
    architecture: results.architecture,
    tests: Object.fromEntries(Object.entries(results.tests).map(([k, v]) => [k, v.pass])),
    t3: results.measurements.t3,
    t4: results.measurements.t4,
    t5: results.measurements.t5,
    t6Live: results.measurements.t6Live,
    outPath,
  }, null, 2));

  pageCdp.ws.close();
  browser.ws.close();
  chrome.kill();
  server.close();
  process.exit(results.verdict === 'PASS' ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
