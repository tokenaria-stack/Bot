/**
 * MTF-WORKSPACE-V1. Owns ChartSlot order and layout. Not PaneLayout.
 * Research population is not stored here.
 */
const Workspace = (() => {
  const MAX_SLOTS = 8;
  const PRIMARY = 'primary';
  const DEFAULT_EXTRA_TFS = ['1h', '4h', '1d', '2h', '30m', '5m', '1m'];

  const runtime = Object.create(null);
  let order = [PRIMARY];
  let cols = 1;
  let seq = 2;
  let drag = null;

  function tfCatalog() {
    if (typeof LIVE_CHART_TFS !== 'undefined' && Array.isArray(LIVE_CHART_TFS) && LIVE_CHART_TFS.length) {
      return LIVE_CHART_TFS.slice();
    }
    return ['15m', '1h', '4h', '1d'];
  }

  function nextSlotId() {
    let id;
    do {
      id = 'slot-' + seq;
      seq += 1;
    } while (runtime[id] || (typeof ChartSlot !== 'undefined' && ChartSlot.get(id)));
    return id;
  }

  function nextTimeframe() {
    const used = new Set(order.map((id) => {
      if (typeof ChartSlot !== 'undefined') return ChartSlot.timeframe(id);
      return '';
    }));
    for (let i = 0; i < DEFAULT_EXTRA_TFS.length; i++) {
      if (!used.has(DEFAULT_EXTRA_TFS[i])) return DEFAULT_EXTRA_TFS[i];
    }
    return '1h';
  }

  function slots() {
    return order.slice();
  }

  function rows() {
    return Math.ceil(order.length / Math.max(1, cols));
  }

  function gridEl() {
    return typeof document !== 'undefined' ? document.getElementById('workspace-grid') : null;
  }

  function applyLayout() {
    const grid = gridEl();
    if (!grid) return;
    grid.style.gridTemplateColumns = `repeat(${Math.max(1, cols)}, minmax(0, 1fr))`;
    grid.dataset.cols = String(cols);
    grid.classList.toggle('workspace-grid--stack', cols === 1);
    order.forEach((id) => {
      const host = grid.querySelector(`[data-slot-id="${id}"]`);
      if (host) grid.appendChild(host);
    });
    syncSplitters();
    resizeAll();
  }

  function resizeAll() {
    order.forEach((id) => {
      const st = typeof ChartAdapter !== 'undefined' ? ChartAdapter.getChart(id, 'price') : null;
      try { st?.timeScale?.()?.fitContent?.(); } catch { /* */ }
      ['price', 'wozduh', 'rsx'].forEach((pane) => {
        const chart = typeof ChartAdapter !== 'undefined' ? ChartAdapter.getChart(id, pane) : null;
        try { chart?.resize?.(); } catch { /* */ }
      });
    });
    window.dispatchEvent(new Event('resize'));
  }

  function syncSplitters() {
    const grid = gridEl();
    if (!grid) return;
    grid.querySelectorAll('.workspace-splitter').forEach((el) => el.remove());
    if (cols !== 1 || order.length < 2) return;
    for (let i = 0; i < order.length - 1; i++) {
      const after = grid.querySelector(`[data-slot-id="${order[i]}"]`);
      if (!after) continue;
      const bar = document.createElement('div');
      bar.className = 'workspace-splitter';
      bar.setAttribute('role', 'separator');
      bar.addEventListener('pointerdown', (ev) => beginSplit(ev, i));
      after.after(bar);
    }
  }

  function beginSplit(ev, index) {
    ev.preventDefault();
    const grid = gridEl();
    const a = grid && grid.querySelector(`[data-slot-id="${order[index]}"]`);
    const b = grid && grid.querySelector(`[data-slot-id="${order[index + 1]}"]`);
    if (!a || !b) return;
    drag = {
      index,
      startY: ev.clientY,
      a0: a.getBoundingClientRect().height,
      b0: b.getBoundingClientRect().height,
      a,
      b,
    };
    a.style.minHeight = '120px';
    b.style.minHeight = '120px';
    const move = (e) => {
      if (!drag) return;
      const dy = e.clientY - drag.startY;
      const min = 120;
      let ah = Math.max(min, drag.a0 + dy);
      let bh = Math.max(min, drag.b0 - dy);
      drag.a.style.flex = 'none';
      drag.b.style.flex = 'none';
      drag.a.style.height = ah + 'px';
      drag.b.style.height = bh + 'px';
      resizeAll();
    };
    const up = () => {
      drag = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function hostSelectors(slotId) {
    if (slotId === PRIMARY) {
      return (typeof LIVE_CHART_SELECTORS !== 'undefined') ? LIVE_CHART_SELECTORS : {
        chartContainer: 'price-chart',
        oscContainer: 'wozduh-chart',
        rsxContainer: 'rsx-chart',
      };
    }
    return {
      chartContainer: 'price-chart-' + slotId,
      oscContainer: 'wozduh-chart-' + slotId,
      rsxContainer: 'rsx-chart-' + slotId,
    };
  }

  function buildSlotDom(slotId, tf) {
    const section = document.createElement('section');
    section.className = 'chart-slot';
    section.dataset.slotId = slotId;
    const bar = document.createElement('div');
    bar.className = 'chart-slot-toolbar';
    bar.innerHTML = `
      <span class="chart-slot-symbol">BTCUSDT</span>
      <select class="chart-slot-tf" data-slot-tf aria-label="Timeframe"></select>
      <select class="chart-slot-style" data-slot-style aria-label="Candle style">
        <option value="candles">Candles</option>
        <option value="bars">Bars</option>
        <option value="line">Line</option>
      </select>
      <button type="button" class="chart-slot-btn" data-slot-auto title="Auto scale">Auto</button>
      <button type="button" class="chart-slot-btn" data-slot-log title="Log scale">Log</button>
      <button type="button" class="chart-slot-btn" data-slot-up title="Move up">↑</button>
      <button type="button" class="chart-slot-btn" data-slot-down title="Move down">↓</button>
      <button type="button" class="chart-slot-btn" data-slot-remove title="Remove chart">×</button>
    `;
    const tfs = tfCatalog();
    const sel = bar.querySelector('[data-slot-tf]');
    tfs.forEach((id) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      if (id === tf) opt.selected = true;
      sel.appendChild(opt);
    });
    const stack = document.createElement('div');
    stack.className = 'charts-stack';
    stack.setAttribute('data-charts-stack', slotId);
    stack.innerHTML = `
      <div class="chart-wrap chart-wrapper" data-pane-host="price">
        <div class="lwc-host" id="price-chart-${slotId}"></div>
        <div class="scale-controls" data-scale-context="${slotId}" data-scale-pane="${slotId}-price" data-allow-log="true">
          <button type="button" class="scale-btn scale-btn--auto" data-action="auto">Auto</button>
          <button type="button" class="scale-btn scale-btn--log" data-action="log">Log</button>
        </div>
      </div>
      <div class="chart-wrap osc-wrap" data-pane-host="wozduh">
        <div class="lwc-host" id="wozduh-chart-${slotId}"></div>
      </div>
      <div class="chart-wrap rsx-wrap" data-pane-host="rsx">
        <div class="lwc-host" id="rsx-chart-${slotId}"></div>
      </div>
    `;
    section.appendChild(bar);
    section.appendChild(stack);
    bindToolbar(section, slotId);
    return section;
  }

  function bindToolbar(section, slotId) {
    section.querySelector('[data-slot-tf]').addEventListener('change', (e) => {
      setSlotTimeframe(slotId, e.target.value);
    });
    section.querySelector('[data-slot-style]').addEventListener('change', (e) => {
      if (typeof ChartAdapter !== 'undefined' && ChartAdapter.setPriceStyleFor) {
        ChartAdapter.setPriceStyleFor(slotId, e.target.value);
      }
    });
    section.querySelector('[data-slot-auto]').addEventListener('click', () => {
      if (typeof ScaleController !== 'undefined') {
        ScaleController.toggleAuto(slotId, slotId === PRIMARY ? 'price' : `${slotId}-price`);
      }
    });
    section.querySelector('[data-slot-log]').addEventListener('click', () => {
      if (typeof ScaleController !== 'undefined') {
        ScaleController.toggleLog(slotId, slotId === PRIMARY ? 'price' : `${slotId}-price`);
      }
    });
    section.querySelector('[data-slot-up]').addEventListener('click', () => move(slotId, -1));
    section.querySelector('[data-slot-down]').addEventListener('click', () => move(slotId, 1));
    section.querySelector('[data-slot-remove]').addEventListener('click', () => remove(slotId));
  }

  function wrapPrimary() {
    const grid = gridEl();
    const stack = typeof document !== 'undefined' ? document.getElementById('charts-stack') : null;
    if (!grid || !stack) return;
    if (stack.closest('[data-slot-id="primary"]')) return;
    const section = document.createElement('section');
    section.className = 'chart-slot';
    section.dataset.slotId = PRIMARY;
    const bar = document.createElement('div');
    bar.className = 'chart-slot-toolbar';
    const tf = (typeof ChartSlot !== 'undefined') ? ChartSlot.timeframe(PRIMARY) : '15m';
    bar.innerHTML = `
      <span class="chart-slot-symbol">BTCUSDT</span>
      <span class="chart-slot-tf-label">${tf}</span>
      <button type="button" class="chart-slot-btn" data-slot-up title="Move up">↑</button>
      <button type="button" class="chart-slot-btn" data-slot-down title="Move down">↓</button>
    `;
    bar.querySelector('[data-slot-up]').addEventListener('click', () => move(PRIMARY, -1));
    bar.querySelector('[data-slot-down]').addEventListener('click', () => move(PRIMARY, 1));
    stack.parentNode.insertBefore(section, stack);
    section.appendChild(bar);
    section.appendChild(stack);
    grid.appendChild(section);
  }

  function compositorFor(slotId) {
    return runtime[slotId] && runtime[slotId].compositor;
  }

  function schedulerFor(slotId) {
    return runtime[slotId] && runtime[slotId].scheduler;
  }

  function mountRuntime(slotId, store) {
    const compositor = new ChartCompositor({
      store,
      slotId,
      shouldPaint: () => true,
    });
    const scheduler = new RenderScheduler(compositor);
    runtime[slotId] = { compositor, scheduler, store };
    return runtime[slotId];
  }

  async function hydrate(slotId) {
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') return false;
    const mk = ChartSlot.marketKey(slotId);
    const store = MarketStore.get(mk.symbol, mk.timeframe);
    if (!store) return false;
    if (typeof store.setTfInterval === 'function' && typeof getIntervalMs === 'function') {
      const ms = Number(getIntervalMs(mk.timeframe));
      store.setTfInterval(Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0);
    }
    const rt = runtime[slotId] || mountRuntime(slotId, store);
    rt.store = store;
    if (rt.compositor) rt.compositor._store = store;
    const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const columnar = await API.fetchColumnarHistory({
      tf: mk.timeframe,
      endTimeSec: Math.floor(Date.now() / 1000),
      limit,
      symbol: mk.symbol,
      includeForming: true,
    });
    if (!columnar) return false;
    if (typeof store.applyProjection === 'function') {
      store.applyProjection(columnar, { windowMode: 'live' });
    } else if (typeof store.replaceMonolith === 'function') {
      store.replaceMonolith(columnar, { windowMode: 'live' });
    }
    rt.scheduler.markDirty({ mode: 'full', viewport: 'fresh' });
    return true;
  }

  async function add(opts) {
    if (order.length >= MAX_SLOTS) return null;
    wrapPrimary();
    const id = nextSlotId();
    const tf = (opts && opts.timeframe) || nextTimeframe();
    ChartSlot.ensure(id, { symbol: 'BTCUSDT', timeframe: tf });
    const grid = gridEl();
    if (grid) {
      grid.appendChild(buildSlotDom(id, tf));
    }
    order.push(id);
    TimeCamera.for(id);
    const store = MarketStore.get('BTCUSDT', tf);
    mountRuntime(id, store);
    if (typeof ChartAdapter !== 'undefined') {
      ChartAdapter.initSlot(id, hostSelectors(id));
    }
    await hydrate(id);
    applyLayout();
    if (typeof window.subscribeWorkspaceTfs === 'function') window.subscribeWorkspaceTfs();
    return id;
  }

  function remove(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (id === PRIMARY) return false;
    if (order.length <= 1) return false;
    const idx = order.indexOf(id);
    if (idx < 0) return false;
    order.splice(idx, 1);
    if (typeof ChartAdapter !== 'undefined') ChartAdapter.destroySlot(id);
    ChartSlot.destroy(id);
    delete runtime[id];
    const el = gridEl() && gridEl().querySelector(`[data-slot-id="${id}"]`);
    if (el) el.remove();
    applyLayout();
    if (typeof window.subscribeWorkspaceTfs === 'function') window.subscribeWorkspaceTfs();
    return true;
  }

  function move(slotId, dir) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    const i = order.indexOf(id);
    if (i < 0) return false;
    const j = i + dir;
    if (j < 0 || j >= order.length) return false;
    const a = order[i];
    order[i] = order[j];
    order[j] = a;
    applyLayout();
    return true;
  }

  async function setSlotTimeframe(slotId, tf) {
    const id = ChartSlot.resolveId(slotId);
    if (id === PRIMARY) {
      if (typeof TimeframeController !== 'undefined' && TimeframeController.switchLiveTimeframe) {
        TimeframeController.switchLiveTimeframe(tf);
      }
      return ChartSlot.timeframe(PRIMARY);
    }
    ChartSlot.setTimeframe(id, tf);
    await hydrate(id);
    if (typeof window.subscribeWorkspaceTfs === 'function') window.subscribeWorkspaceTfs();
    return ChartSlot.timeframe(id);
  }

  function setCols(n) {
    const next = Math.max(1, Math.min(3, Math.floor(Number(n) || 1)));
    cols = next;
    applyLayout();
    return cols;
  }

  function timeframes() {
    return order.map((id) => ChartSlot.timeframe(id));
  }

  function uniqueTfs() {
    return Array.from(new Set(timeframes().filter(Boolean)));
  }

  function routeTick(tick) {
    const tf = String(tick && tick.timeframe || '');
    if (!tf) return;
    order.forEach((id) => {
      if (ChartSlot.timeframe(id) !== tf) return;
      if (id === PRIMARY) return;
      const rt = runtime[id];
      if (!rt || !rt.store || typeof rt.store.appendTick !== 'function') return;
      const result = rt.store.appendTick(tick);
      if (result && result.candle && rt.scheduler) {
        rt.scheduler.markDirty({
          mode: 'delta',
          tick,
          delta: { candle: result.candle, barCount: rt.store.barCount && rt.store.barCount() },
        });
      }
    });
  }

  function bindChrome() {
    const addBtn = document.getElementById('workspace-add-slot');
    if (addBtn) addBtn.addEventListener('click', () => { add(); });
    document.querySelectorAll('[data-workspace-cols]').forEach((btn) => {
      btn.addEventListener('click', () => setCols(btn.getAttribute('data-workspace-cols')));
    });
  }

  function adoptPrimary(store, compositor, scheduler) {
    runtime[PRIMARY] = { store, compositor, scheduler };
    wrapPrimary();
    applyLayout();
  }

  function _resetForTests() {
    Object.keys(runtime).forEach((k) => { delete runtime[k]; });
    order = [PRIMARY];
    cols = 1;
    seq = 2;
  }

  return {
    MAX_SLOTS,
    slots,
    rows,
    cols: () => cols,
    setCols,
    add,
    remove,
    move,
    setSlotTimeframe,
    hydrate,
    compositorFor,
    schedulerFor,
    routeTick,
    uniqueTfs,
    adoptPrimary,
    bindChrome,
    applyLayout,
    wrapPrimary,
    _resetForTests,
  };
})();

if (typeof window !== 'undefined') window.Workspace = Workspace;
if (typeof module !== 'undefined' && module.exports) module.exports = Workspace;
