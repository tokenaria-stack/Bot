/**
 * MTF-WORKSPACE-V1. Owns ChartSlot order and layout. Not PaneLayout.
 * Board composition persists via WorkspaceRoster (`dashboard_workspace_roster_v1`).
 * Research population is not stored here.
 */
if (typeof WorkspaceRoster === 'undefined' && typeof require === 'function') {
  try {
    const wr = require('./workspace-roster.js');
    if (typeof globalThis !== 'undefined') globalThis.WorkspaceRoster = wr;
  } catch { /* browser script tag */ }
}

const Workspace = (() => {
  const MAX_SLOTS = 8;
  const PRIMARY = 'primary';
  const DEFAULT_EXTRA_TFS = ['1h', '4h', '1d', '2h', '30m', '5m', '1m'];

  const runtime = Object.create(null);
  const orderListeners = [];
  let order = [PRIMARY];
  let cols = 1;
  let seq = 2;
  const GRID_GAP_PX = 4;
  const MIN_CELL_HEIGHT = 360;
  const PREFERRED_CELL_HEIGHT = 420;
  let resizeRaf = 0;
  let oneColRowHeights = null;
  let splitDrag = null;
  let maximizedSlotId = null;
  let layoutSnapshot = null;
  let rosterStore = null;
  let rosterRestoring = false;
  let rosterRestored = false;
  let rosterSaveTimer = 0;
  let chromeBound = false;

  const ICON_MAXIMIZE = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  const ICON_RESTORE = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="3.2" y="1.5" width="7.3" height="7.3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 4.2h7.3v7.3H1.5z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';

  function tfCatalog() {
    if (typeof LIVE_CHART_TFS !== 'undefined' && Array.isArray(LIVE_CHART_TFS) && LIVE_CHART_TFS.length) {
      return LIVE_CHART_TFS.slice();
    }
    return ['15m', '1h', '4h', '1d'];
  }

  function adoptSlotSeq(id) {
    const m = /^slot-(\d+)$/.exec(String(id || ''));
    if (!m) return;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n >= seq) seq = n + 1;
  }

  function nextSlotId() {
    let id;
    do {
      id = 'slot-' + seq;
      seq += 1;
    } while (runtime[id] || (typeof ChartSlot !== 'undefined' && ChartSlot.get(id)));
    return id;
  }

  function rosterStorage() {
    if (rosterStore) return rosterStore;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch { /* private mode */ }
    return null;
  }

  function captureRoster() {
    const Roster = typeof WorkspaceRoster !== 'undefined' ? WorkspaceRoster : null;
    const boardCols = (maximizedSlotId && layoutSnapshot && layoutSnapshot.cols != null)
      ? layoutSnapshot.cols
      : cols;
    const boardHeights = (maximizedSlotId && layoutSnapshot)
      ? layoutSnapshot.oneColRowHeights
      : oneColRowHeights;
    const slots = order.map((id) => ({
      id,
      symbol: (typeof ChartSlot !== 'undefined' && ChartSlot.symbol) ? (ChartSlot.symbol(id) || 'BTCUSDT') : 'BTCUSDT',
      timeframe: (typeof ChartSlot !== 'undefined' && ChartSlot.timeframe) ? (ChartSlot.timeframe(id) || '') : '',
    }));
    const snap = layoutSnapshot
      ? {
        cols: layoutSnapshot.cols,
        oneColRowHeights: Array.isArray(layoutSnapshot.oneColRowHeights)
          ? layoutSnapshot.oneColRowHeights.slice()
          : null,
      }
      : null;
    const state = {
      version: Roster ? Roster.VERSION : 1,
      order: order.slice(),
      slots,
      cols: boardCols,
      oneColRowHeights: Array.isArray(boardHeights) ? boardHeights.slice() : null,
      maximizedSlotId: maximizedSlotId || null,
      layoutSnapshot: snap,
    };
    return state;
  }

  function persistRosterNow() {
    if (rosterRestoring) return;
    const store = rosterStorage();
    if (!store || typeof store.setItem !== 'function') return;
    const Roster = typeof WorkspaceRoster !== 'undefined' ? WorkspaceRoster : null;
    if (!Roster || typeof Roster.serialize !== 'function') return;
    try {
      store.setItem(Roster.LS_KEY, Roster.serialize(captureRoster()));
    } catch { /* quota */ }
  }

  function persistRosterSoon() {
    if (rosterRestoring) return;
    if (typeof setTimeout !== 'function') {
      persistRosterNow();
      return;
    }
    if (rosterSaveTimer) clearTimeout(rosterSaveTimer);
    rosterSaveTimer = setTimeout(() => {
      rosterSaveTimer = 0;
      persistRosterNow();
    }, 250);
  }

  function allowedTimeframes() {
    const catalog = tfCatalog();
    const extra = DEFAULT_EXTRA_TFS;
    const seen = Object.create(null);
    const out = [];
    catalog.concat(extra).forEach((tf) => {
      if (!tf || seen[tf]) return;
      seen[tf] = true;
      out.push(tf);
    });
    return out;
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

  function storeFor(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    return runtime[id] && runtime[id].store ? runtime[id].store : null;
  }

  function bindSlotStore(slotId, store) {
    const rt = runtime[slotId];
    if (!rt) return;
    rt.store = store;
    if (rt.compositor) rt.compositor._store = store;
    if (typeof window !== 'undefined' && typeof window.invalidateNavigatorSlot === 'function') {
      window.invalidateNavigatorSlot(slotId);
    }
  }

  function onOrderChange(fn) {
    if (typeof fn === 'function') orderListeners.push(fn);
  }

  function emitOrderChange() {
    for (let i = 0; i < orderListeners.length; i++) {
      try { orderListeners[i](slots()); } catch { /* presentation */ }
    }
  }

  function rows() {
    return Math.ceil(order.length / Math.max(1, cols));
  }

  function gridEl() {
    return typeof document !== 'undefined' ? document.getElementById('workspace-grid') : null;
  }

  function visibleRowTarget(columnCount) {
    const c = Math.max(1, Math.floor(Number(columnCount) || 1));
    if (c === 1) return 3;
    if (c === 2) return 2;
    return 0;
  }

  function computeGeometry(opts) {
    const c = Math.max(1, Math.min(3, Math.floor(Number(opts && opts.columns != null ? opts.columns : cols) || 1)));
    const n = Math.max(1, Math.floor(Number(opts && opts.slotCount != null ? opts.slotCount : order.length) || 1));
    const r = Math.ceil(n / c);
    const gap = GRID_GAP_PX;
    const vw = Number(opts && opts.boardWidth);
    const vh = Number(opts && opts.boardHeight);
    const target = visibleRowTarget(c);
    let rowH = PREFERRED_CELL_HEIGHT;
    if (target > 0 && Number.isFinite(vh) && vh > 0) {
      const fillRows = Math.min(r, target);
      const inner = vh - gap * Math.max(0, fillRows - 1);
      rowH = Math.floor(inner / Math.max(1, fillRows));
    }
    if (!Number.isFinite(rowH) || rowH < MIN_CELL_HEIGHT) rowH = MIN_CELL_HEIGHT;
    const cellW = (Number.isFinite(vw) && vw > 0)
      ? Math.floor((vw - gap * Math.max(0, c - 1)) / c)
      : 0;
    const boardH = r * rowH + gap * Math.max(0, r - 1);
    return {
      columns: c,
      rows: r,
      cellWidth: cellW,
      cellHeight: rowH,
      boardHeight: boardH,
      gap,
      visibleRowTarget: target,
    };
  }

  function clearSlotInlineGeometry(host) {
    if (!host || !host.style) return;
    host.style.height = '';
    host.style.minHeight = '';
    host.style.flex = '';
    host.style.maxHeight = '';
  }

  function applyLayout() {
    const grid = gridEl();
    if (!grid) return;
    grid.classList.remove('workspace-grid--stack');
    grid.querySelectorAll('.workspace-splitter').forEach((el) => el.remove());
    const present = Array.from(grid.children)
      .filter((el) => el.classList && el.classList.contains('chart-slot'))
      .map((el) => el.getAttribute('data-slot-id'));
    const orderChanged = present.length !== order.length
      || present.some((id, i) => id !== order[i]);
    if (orderChanged) {
      order.forEach((id) => {
        const host = grid.querySelector(`[data-slot-id="${id}"]`);
        if (host) grid.appendChild(host);
      });
    }
    Array.from(grid.querySelectorAll('.chart-slot')).forEach((host) => {
      host.style.display = '';
      clearSlotInlineGeometry(host);
    });
    if (order.length <= 1) {
      maximizedSlotId = null;
      layoutSnapshot = null;
      unwrapPrimary();
      applySingleChartLayout(grid);
      syncMtfChrome();
      return;
    }
    if (maximizedSlotId && order.indexOf(maximizedSlotId) >= 0) {
      grid.classList.remove('workspace-grid--single');
      applyMaximizedLayout(grid, maximizedSlotId);
      scheduleResizeAll();
      syncMtfChrome();
      return;
    }
    grid.classList.remove('workspace-grid--maximized');
    grid.classList.remove('workspace-grid--single');
    const geo = computeGeometry({
      slotCount: order.length,
      columns: cols,
      boardWidth: grid.clientWidth,
      boardHeight: grid.clientHeight,
    });
    grid.dataset.cols = String(geo.columns);
    grid.dataset.rows = String(geo.rows);
    grid.dataset.cellHeight = String(geo.cellHeight);
    grid.style.display = 'grid';
    grid.style.position = 'relative';
    grid.style.gridTemplateColumns = `repeat(${geo.columns}, minmax(0, 1fr))`;
    const custom = (geo.columns === 1
      && Array.isArray(oneColRowHeights)
      && oneColRowHeights.length === geo.rows);
    if (custom) {
      grid.style.gridTemplateRows = oneColRowHeights.map((h) => Math.max(MIN_CELL_HEIGHT, h) + 'px').join(' ');
    } else {
      if (geo.columns === 1) oneColRowHeights = null;
      grid.style.gridTemplateRows = `repeat(${geo.rows}, ${geo.cellHeight}px)`;
    }
    grid.style.gridAutoRows = `${geo.cellHeight}px`;
    grid.style.gap = `${geo.gap}px`;
    grid.style.alignContent = 'start';
    grid.style.justifyItems = 'stretch';
    grid.style.alignItems = 'stretch';
    syncRowSplitters(geo);
    syncLastRowGrip(geo);
    scheduleResizeAll();
    syncMtfChrome();
    syncSlotHeaders();
  }

  function applySingleChartLayout(grid) {
    grid.classList.remove('workspace-grid--maximized');
    grid.classList.add('workspace-grid--single');
    grid.querySelectorAll('.workspace-splitter, .workspace-row-grip').forEach((el) => el.remove());
    grid.dataset.cols = '1';
    grid.dataset.rows = '1';
    grid.dataset.cellHeight = String(grid.clientHeight || 0);
    grid.style.display = 'grid';
    grid.style.position = 'relative';
    grid.style.gridTemplateColumns = 'minmax(0, 1fr)';
    grid.style.gridTemplateRows = 'minmax(0, 1fr)';
    grid.style.gridAutoRows = 'auto';
    grid.style.gap = '0px';
    grid.style.alignContent = 'stretch';
    grid.style.justifyItems = 'stretch';
    grid.style.alignItems = 'stretch';
    scheduleResizeAll();
  }

  function applyMaximizedLayout(grid, slotId) {
    grid.classList.add('workspace-grid--maximized');
    grid.querySelectorAll('.workspace-row-grip').forEach((el) => el.remove());
    Array.from(grid.querySelectorAll('.chart-slot')).forEach((host) => {
      const id = host.getAttribute('data-slot-id');
      host.style.display = id === slotId ? '' : 'none';
      clearSlotInlineGeometry(host);
    });
    grid.dataset.cols = '1';
    grid.dataset.rows = '1';
    grid.dataset.cellHeight = String(grid.clientHeight || 0);
    grid.style.display = 'grid';
    grid.style.position = 'relative';
    grid.style.gridTemplateColumns = 'minmax(0, 1fr)';
    grid.style.gridTemplateRows = 'minmax(0, 1fr)';
    grid.style.gridAutoRows = 'auto';
    grid.style.gap = '0px';
    grid.style.alignContent = 'stretch';
    grid.style.justifyItems = 'stretch';
    grid.style.alignItems = 'stretch';
  }

  function maximizeButtonHtml() {
    return `<button type="button" class="chart-slot-btn chart-slot-btn--maximize" data-slot-maximize title="Maximize" aria-label="Maximize">${ICON_MAXIMIZE}</button>`;
  }

  function syncMaximizeChrome() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-slot').forEach((section) => {
      const id = section.getAttribute('data-slot-id');
      const btn = section.querySelector('[data-slot-maximize]');
      if (!btn) return;
      const on = maximizedSlotId && id === maximizedSlotId;
      btn.innerHTML = on ? ICON_RESTORE : ICON_MAXIMIZE;
      btn.title = on ? 'Restore' : 'Maximize';
      btn.setAttribute('aria-label', on ? 'Restore' : 'Maximize');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      section.classList.toggle('chart-slot--maximized', !!on);
    });
  }

  function captureLayoutSnapshot() {
    if (layoutSnapshot) return;
    layoutSnapshot = {
      cols,
      oneColRowHeights: Array.isArray(oneColRowHeights) ? oneColRowHeights.slice() : null,
    };
  }

  function applyLayoutSnapshot() {
    if (!layoutSnapshot) return;
    cols = layoutSnapshot.cols;
    oneColRowHeights = layoutSnapshot.oneColRowHeights;
    layoutSnapshot = null;
  }

  function maximize(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (order.indexOf(id) < 0) return false;
    if (maximizedSlotId === id) return restore();
    captureLayoutSnapshot();
    maximizedSlotId = id;
    applyLayout();
    syncMaximizeChrome();
    persistRosterNow();
    return true;
  }

  function restore() {
    if (!maximizedSlotId) return false;
    maximizedSlotId = null;
    applyLayoutSnapshot();
    applyLayout();
    syncMaximizeChrome();
    persistRosterNow();
    return true;
  }

  function currentOneColHeights(geo) {
    if (Array.isArray(oneColRowHeights) && oneColRowHeights.length === geo.rows) {
      return oneColRowHeights.slice();
    }
    return Array(geo.rows).fill(geo.cellHeight);
  }

  function syncRowSplitters(geo) {
    const grid = gridEl();
    if (!grid) return;
    grid.querySelectorAll('.workspace-splitter').forEach((el) => el.remove());
    if (geo.columns !== 1 || geo.rows < 2) return;
    const heights = currentOneColHeights(geo);
    let y = 0;
    for (let i = 0; i < heights.length - 1; i++) {
      y += heights[i];
      const bar = document.createElement('div');
      bar.className = 'workspace-splitter';
      bar.setAttribute('role', 'separator');
      bar.dataset.splitIndex = String(i);
      bar.style.top = (y + geo.gap / 2 - 3) + 'px';
      bar.addEventListener('pointerdown', (ev) => beginRowSplit(ev, i));
      grid.appendChild(bar);
      y += geo.gap;
    }
  }

  const LAST_ROW_GRIP_H = 56;

  function lastSlotEl() {
    const grid = gridEl();
    if (!grid || !order.length) return null;
    const id = order[order.length - 1];
    return grid.querySelector(`[data-slot-id="${id}"]`);
  }

  function removeLastRowGrip() {
    const grid = gridEl();
    if (!grid) return;
    grid.querySelectorAll('.workspace-row-grip').forEach((el) => el.remove());
  }

  function bindLastRowGripScroll(grid) {
    if (!grid || grid.dataset.lastRowGripScroll) return;
    grid.dataset.lastRowGripScroll = '1';
    grid.addEventListener('scroll', () => positionLastRowGrip(), { passive: true });
  }

  function syncLastRowGrip(geo) {
    const grid = gridEl();
    if (!grid) return;
    bindLastRowGripScroll(grid);
    if (!geo || geo.columns !== 1 || geo.rows < 2 || maximizedSlotId) {
      removeLastRowGrip();
      return;
    }
    let grip = grid.querySelector('.workspace-row-grip');
    if (!grip) {
      grip = document.createElement('div');
      grip.className = 'workspace-row-grip';
      grip.setAttribute('role', 'separator');
      grip.setAttribute('aria-orientation', 'horizontal');
      grip.title = 'Resize last chart';
      grip.addEventListener('pointerdown', beginLastRowGrip);
      grid.appendChild(grip);
    }
    positionLastRowGrip();
  }

  function positionLastRowGrip() {
    const grid = gridEl();
    const grip = grid && grid.querySelector('.workspace-row-grip');
    const slot = lastSlotEl();
    if (!grid || !grip || !slot) return;
    const gridRect = grid.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const visTop = Math.max(slotRect.top, gridRect.top + 8);
    const visBot = Math.min(slotRect.bottom, gridRect.bottom - 8);
    if (visBot - visTop < 24) {
      grip.style.visibility = 'hidden';
      return;
    }
    grip.style.visibility = 'visible';
    const mid = (visTop + visBot) / 2;
    grip.style.top = Math.round(mid - gridRect.top + grid.scrollTop - LAST_ROW_GRIP_H / 2) + 'px';
    grip.style.right = '2px';
  }

  function applyOneColTemplate(geo) {
    const grid = gridEl();
    if (!grid) return;
    const heights = currentOneColHeights(geo);
    grid.style.gridTemplateRows = heights.map((h) => Math.max(MIN_CELL_HEIGHT, h) + 'px').join(' ');
    scheduleResizeAll();
    positionLastRowGrip();
  }

  function beginLastRowGrip(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    const grid = gridEl();
    const grip = ev.currentTarget;
    if (!grid || !grip) return;
    const geo = computeGeometry({
      slotCount: order.length,
      columns: cols,
      boardWidth: grid.clientWidth,
      boardHeight: grid.clientHeight,
    });
    if (geo.columns !== 1 || geo.rows < 2) return;
    const last = geo.rows - 1;
    const heights = currentOneColHeights(geo);
    splitDrag = {
      index: last,
      startY: ev.clientY,
      a0: heights[last],
      pointerId: ev.pointerId,
    };
    if (typeof grip.setPointerCapture === 'function') {
      try { grip.setPointerCapture(ev.pointerId); } catch { /* */ }
    }
    const move = (e) => {
      if (!splitDrag) return;
      const dy = e.clientY - splitDrag.startY;
      const next = currentOneColHeights(geo);
      next[splitDrag.index] = Math.round(Math.max(MIN_CELL_HEIGHT, splitDrag.a0 + dy));
      oneColRowHeights = next;
      applyOneColTemplate(geo);
    };
    const up = (e) => {
      splitDrag = null;
      if (typeof grip.releasePointerCapture === 'function' && e && e.pointerId != null) {
        try { grip.releasePointerCapture(e.pointerId); } catch { /* */ }
      }
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      applyLayout();
      persistRosterNow();
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  }

  function beginRowSplit(ev, index) {
    ev.preventDefault();
    const grid = gridEl();
    if (!grid) return;
    const geo = computeGeometry({
      slotCount: order.length,
      columns: cols,
      boardWidth: grid.clientWidth,
      boardHeight: grid.clientHeight,
    });
    const heights = currentOneColHeights(geo);
    splitDrag = {
      index,
      startY: ev.clientY,
      a0: heights[index],
    };
    const move = (e) => {
      if (!splitDrag) return;
      const dy = e.clientY - splitDrag.startY;
      const next = currentOneColHeights(geo);
      next[splitDrag.index] = Math.round(Math.max(MIN_CELL_HEIGHT, splitDrag.a0 + dy));
      oneColRowHeights = next;
      applyLayout();
    };
    const up = () => {
      splitDrag = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      persistRosterNow();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function growOneColRow(index, deltaPx, geoOpts) {
    const geo = computeGeometry(geoOpts || {
      slotCount: order.length,
      columns: 1,
    });
    if (geo.columns !== 1 || geo.rows < 1) return null;
    const i = Math.max(0, Math.min(geo.rows - 1, Math.floor(Number(index) || 0)));
    const heights = currentOneColHeights(geo);
    heights[i] = Math.round(Math.max(MIN_CELL_HEIGHT, heights[i] + Number(deltaPx || 0)));
    oneColRowHeights = heights;
    persistRosterNow();
    return heights.slice();
  }

  function splitAdjacentRows(index, deltaPx, geoOpts) {
    const geo = computeGeometry(geoOpts || {
      slotCount: order.length,
      columns: 1,
    });
    if (geo.columns !== 1 || geo.rows < 2) return null;
    const i = Math.max(0, Math.min(geo.rows - 2, Math.floor(Number(index) || 0)));
    return growOneColRow(i, deltaPx, geoOpts || {
      slotCount: order.length,
      columns: 1,
    });
  }

  function onRailWheel(ev) {
    const grid = gridEl();
    if (!grid) return;
    const dy = ev.deltaY;
    if (!dy) return;
    grid.scrollTop += dy;
    ev.preventDefault();
  }

  function scheduleResizeAll() {
    if (resizeRaf) return;
    const run = () => {
      resizeRaf = 0;
      resizeAll();
    };
    if (typeof requestAnimationFrame === 'function') {
      resizeRaf = requestAnimationFrame(run);
    } else {
      run();
    }
  }

  function resizeAll() {
    order.forEach((id) => {
      if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
        ChartAdapter.resizeSlot(id);
      }
    });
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
      <span class="chart-slot-symbol"></span>
      <select class="chart-slot-tf" data-slot-tf aria-label="Timeframe"></select>
      <select class="chart-slot-style" data-slot-style aria-label="Candle style">
        <option value="candles">Candles</option>
        <option value="bars">Bars</option>
        <option value="line">Line</option>
      </select>
      <div class="ind-menu-wrap">
        <button type="button" class="chart-slot-btn" data-slot-ind title="Indicators">Ind</button>
        <div class="indicator-settings-menu indicator-settings-menu--floating" data-slot-ind-menu data-float-direction="down" hidden></div>
      </div>
      <button type="button" class="chart-slot-btn" data-slot-up title="Move up">↑</button>
      <button type="button" class="chart-slot-btn" data-slot-down title="Move down">↓</button>
      <button type="button" class="chart-slot-btn chart-slot-btn--star-sync" data-slot-star-sync disabled title="Sync this chart to the selected Star">Sync tf</button>
      ${maximizeButtonHtml()}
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
        <div class="chart-legend" data-pane="price" data-context="${slotId}"></div>
        <div class="lwc-host" id="price-chart-${slotId}"></div>
        <div class="scale-controls" data-scale-context="${slotId}" data-scale-pane="${slotId}-price" data-allow-log="true">
          <button type="button" class="scale-btn scale-btn--auto" data-action="auto">Auto</button>
          <button type="button" class="scale-btn scale-btn--log" data-action="log">Log</button>
        </div>
      </div>
      <div class="chart-wrap osc-wrap" data-pane-host="wozduh">
        <div class="chart-legend" data-pane="wozduh" data-context="${slotId}"></div>
        <div class="lwc-host" id="wozduh-chart-${slotId}"></div>
        <div class="scale-controls" data-scale-context="${slotId}" data-scale-pane="${slotId}-wozduh" data-allow-log="false">
          <button type="button" class="scale-btn scale-btn--auto" data-action="auto">Auto</button>
        </div>
        <div class="indicator-settings-menu indicator-settings-menu--floating wozduh-settings-menu" data-float-direction="down" hidden></div>
      </div>
      <div class="chart-wrap rsx-wrap" data-pane-host="rsx">
        <div class="chart-legend" data-pane="rsx" data-context="${slotId}"></div>
        <div class="lwc-host" id="rsx-chart-${slotId}"></div>
        <div class="scale-controls" data-scale-context="${slotId}" data-scale-pane="${slotId}-rsx" data-allow-log="false">
          <button type="button" class="scale-btn scale-btn--auto" data-action="auto">Auto</button>
        </div>
        <div class="indicator-settings-menu indicator-settings-menu--floating" data-float-direction="up" hidden>
          <div class="setting-row setting-row--stack">
            <label>RSX Signals</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_tv_div" checked /> TV Divergence</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_tv_pivot" checked /> TV Pivots</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_zz_div" checked /> ZigZag Divergence</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_fractal_div_a" checked /> Fractal Div A</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_fractal_div_b" checked /> Fractal Div B</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_fractal_div_c" checked /> Fractal Div C</label>
            <label class="menu-row"><input type="checkbox" class="slot-rsx-vis-chk" data-vis-key="show_fractal_pivot" checked /> Fractal Pivots</label>
          </div>
          <div class="wozduh-defaults-foot">
            <button type="button" data-rsx-save-default>Save as default</button>
            <button type="button" data-rsx-default>Default</button>
          </div>
        </div>
      </div>
    `;
    section.appendChild(bar);
    section.appendChild(stack);
    bindToolbar(section, slotId);
    syncSlotHeaders();
    return section;
  }

  function bindToolbar(section, slotId) {
    section.querySelector('[data-slot-tf]').addEventListener('change', (e) => {
      setSlotTimeframe(slotId, e.target.value);
    });
    const slotSync = section.querySelector('[data-slot-star-sync]');
    if (slotSync) {
      slotSync.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof StarSync !== 'undefined' && typeof StarSync.syncSlot === 'function') {
          void StarSync.syncSlot(slotId);
        }
      });
    }
    section.querySelector('[data-slot-style]').addEventListener('change', (e) => {
      if (typeof ChartAdapter !== 'undefined' && ChartAdapter.setPriceStyleFor) {
        ChartAdapter.setPriceStyleFor(slotId, e.target.value);
      }
    });
    section.querySelector('[data-slot-up]').addEventListener('click', () => move(slotId, -1));
    section.querySelector('[data-slot-down]').addEventListener('click', () => move(slotId, 1));
    const maxBtn = section.querySelector('[data-slot-maximize]');
    if (maxBtn) maxBtn.addEventListener('click', () => maximize(slotId));
    section.querySelector('[data-slot-remove]').addEventListener('click', () => remove(slotId));
  }

  function ensurePrimarySection() {
    const stack = typeof document !== 'undefined' ? document.getElementById('charts-stack') : null;
    if (!stack) return null;
    let section = stack.closest('[data-slot-id="primary"]');
    if (section) return section;
    const parent = stack.parentNode;
    if (!parent) return null;
    section = document.createElement('section');
    section.className = 'chart-slot';
    section.dataset.slotId = PRIMARY;
    parent.insertBefore(section, stack);
    section.appendChild(stack);
    return section;
  }

  function wrapPrimary() {
    const section = ensurePrimarySection();
    if (!section) return;
    if (section.querySelector(':scope > .chart-slot-toolbar')) return;
    const bar = document.createElement('div');
    bar.className = 'chart-slot-toolbar';
    bar.innerHTML = `
      <span class="chart-slot-symbol"></span>
      <span class="chart-slot-tf-label" data-slot-tf-label></span>
      <button type="button" class="chart-slot-btn" data-slot-up title="Move up">↑</button>
      <button type="button" class="chart-slot-btn" data-slot-down title="Move down">↓</button>
      ${maximizeButtonHtml()}
    `;
    bar.querySelector('[data-slot-up]').addEventListener('click', () => move(PRIMARY, -1));
    bar.querySelector('[data-slot-down]').addEventListener('click', () => move(PRIMARY, 1));
    bar.querySelector('[data-slot-maximize]').addEventListener('click', () => maximize(PRIMARY));
    section.insertBefore(bar, section.firstChild);
    syncSlotHeaders();
  }

  function unwrapPrimary() {
    const stack = typeof document !== 'undefined' ? document.getElementById('charts-stack') : null;
    if (!stack) return false;
    const section = stack.closest('[data-slot-id="primary"]');
    if (!section) return false;
    const bar = section.querySelector(':scope > .chart-slot-toolbar');
    if (bar) bar.remove();
    return true;
  }

  function extraSlotIds() {
    return order.filter((id) => id !== PRIMARY);
  }

  function destroyExtraDom(id) {
    if (typeof LegendCollapse !== 'undefined' && typeof LegendCollapse.dispose === 'function') {
      LegendCollapse.dispose(id);
    }
    if (typeof window !== 'undefined' && typeof window.releaseNavigatorSlot === 'function') {
      window.releaseNavigatorSlot(id);
    }
    if (typeof SvpController !== 'undefined' && typeof SvpController.release === 'function') {
      SvpController.release(id);
    }
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.destroySlot === 'function') {
      ChartAdapter.destroySlot(id);
    }
    if (typeof ChartSlot !== 'undefined') ChartSlot.destroy(id);
    delete runtime[id];
    const el = gridEl() && gridEl().querySelector(`[data-slot-id="${id}"]`);
    if (el) el.remove();
  }

  function exitBoard() {
    maximizedSlotId = null;
    layoutSnapshot = null;
    extraSlotIds().forEach((id) => {
      const idx = order.indexOf(id);
      if (idx >= 0) order.splice(idx, 1);
      destroyExtraDom(id);
    });
    order = [PRIMARY];
    cols = 1;
    oneColRowHeights = null;
    unwrapPrimary();
    applyLayout();
    emitOrderChange();
    if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
      window.subscribeWorkspaceTfs();
    }
    persistRosterNow();
    return true;
  }

  function syncMtfChrome() {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('workspace-mtf');
    if (!btn) return;
    const on = order.length > 1;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-active', on);
    btn.title = on ? 'Exit multi-chart' : 'Multi-chart (add a chart to enter)';
  }

  function syncSlotHeaders() {
    if (typeof document === 'undefined' || typeof ChartSlot === 'undefined') return;
    document.querySelectorAll('.chart-slot').forEach((section) => {
      const id = ChartSlot.resolveId(section.getAttribute('data-slot-id'));
      const symbol = ChartSlot.symbol(id) || '';
      const tf = ChartSlot.timeframe(id) || '';
      const symEl = section.querySelector('.chart-slot-symbol');
      if (symEl) symEl.textContent = symbol;
      const tfLabel = section.querySelector('[data-slot-tf-label]');
      if (tfLabel) tfLabel.textContent = tf;
      const sel = section.querySelector('[data-slot-tf]');
      if (sel && tf) sel.value = tf;
    });
  }

  function copyLiveRsxVis() {
    if (typeof RsxController !== 'undefined' && typeof RsxController.getSettings === 'function') {
      const s = RsxController.getSettings('live');
      return s && typeof s === 'object' ? Object.assign({}, s) : {};
    }
    return {};
  }

  function rsxVisFlags(settings) {
    if (typeof RsxController !== 'undefined' && typeof RsxController.visFlags === 'function') {
      return RsxController.visFlags(settings);
    }
    if (typeof rsxVisibilityFlagsFrom === 'function') {
      return rsxVisibilityFlagsFrom(settings);
    }
    return Object.assign({}, settings);
  }

  function seedSlotRsxVis(slotId) {
    const rt = runtime[slotId];
    if (!rt || rt.rsxVisibility) return rt && rt.rsxVisibility;
    const saved = (typeof RsxController !== 'undefined' && typeof RsxController.loadDefault === 'function')
      ? RsxController.loadDefault()
      : null;
    rt.rsxVisibility = saved ? rsxVisFlags(saved) : copyLiveRsxVis();
    return rt.rsxVisibility;
  }

  function syncSlotRsxVisChecks(section, vis) {
    if (!section || !vis) return;
    section.querySelectorAll('.slot-rsx-vis-chk').forEach((el) => {
      const key = el.getAttribute('data-vis-key');
      if (key && Object.prototype.hasOwnProperty.call(vis, key)) el.checked = !!vis[key];
    });
  }

  function paintSlotRsx(slotId) {
    const r = runtime[slotId];
    if (!r) return;
    if (r.compositor && typeof r.compositor.invalidateAnnotationPaintTarget === 'function') {
      r.compositor.invalidateAnnotationPaintTarget();
    }
    if (r.scheduler && typeof r.scheduler.markDirty === 'function') {
      r.scheduler.markDirty({ mode: 'indicators' });
    }
  }

  function applyExtraOverlayChrome(slotId, layoutState) {
    const stack = typeof document !== 'undefined'
      ? document.querySelector(`[data-charts-stack="${slotId}"]`)
      : null;
    if (!stack || typeof LayoutController === 'undefined'
      || typeof LayoutController.participatesInStack !== 'function') return;
    ['wozduh', 'rsx'].forEach((hostId) => {
      const wrap = stack.querySelector(`[data-pane-host="${hostId}"]`);
      if (!wrap) return;
      const on = LayoutController.participatesInStack(layoutState, hostId);
      wrap.style.display = on ? '' : 'none';
      wrap.style.visibility = on ? '' : 'hidden';
    });
  }

  function bindSlotRsxVis(section, slotId) {
    const rt = runtime[slotId];
    if (!rt) return;
    seedSlotRsxVis(slotId);
    const applyDef = section.querySelector('[data-rsx-default]');
    if (applyDef && typeof RsxController !== 'undefined' && typeof RsxController.loadDefault === 'function') {
      applyDef.disabled = !RsxController.loadDefault();
    }
    section.querySelectorAll('.slot-rsx-vis-chk').forEach((el) => {
      const key = el.getAttribute('data-vis-key');
      if (key && Object.prototype.hasOwnProperty.call(rt.rsxVisibility, key)) {
        el.checked = !!rt.rsxVisibility[key];
      }
      el.addEventListener('change', () => {
        const r = runtime[slotId];
        if (!r) return;
        r.rsxVisibility = rsxVisFlags({ ...(r.rsxVisibility || copyLiveRsxVis()), [key]: el.checked });
        paintSlotRsx(slotId);
      });
    });
    section.querySelector('[data-rsx-save-default]')?.addEventListener('click', () => {
      const r = runtime[slotId];
      if (!r || typeof RsxController === 'undefined' || typeof RsxController.saveDefaultKeepingCalc !== 'function') return;
      RsxController.saveDefaultKeepingCalc(r.rsxVisibility || copyLiveRsxVis());
      if (applyDef) applyDef.disabled = !RsxController.loadDefault();
    });
    applyDef?.addEventListener('click', () => {
      if (typeof RsxController === 'undefined' || typeof RsxController.loadDefault !== 'function') return;
      const saved = RsxController.loadDefault();
      if (!saved) return;
      const r = runtime[slotId];
      if (!r) return;
      r.rsxVisibility = rsxVisFlags(saved);
      syncSlotRsxVisChecks(section, r.rsxVisibility);
      paintSlotRsx(slotId);
    });
  }

  function mountSlotPaneChrome(slotId) {
    if (slotId === PRIMARY) return;
    if (typeof PaneLayout === 'undefined' || typeof PaneLayout.create !== 'function') return;
    const section = typeof document !== 'undefined'
      ? document.querySelector(`[data-slot-id="${slotId}"]`)
      : null;
    if (!section) return;
    const layout = PaneLayout.create({ lsKey: 'dashboard_pane_layout_' + slotId });
    const manifest = (typeof window !== 'undefined' && window.DDRFactory)
      ? window.DDRFactory.manifest
      : null;
    layout.init({ manifest: manifest || { panes: { wozduh: [], rsx: [] } } });
    layout.mountIndMenu({
      button: section.querySelector('[data-slot-ind]'),
      menu: section.querySelector('[data-slot-ind-menu]'),
    });
    layout.subscribe((state) => {
      if (typeof ChartAdapter !== 'undefined' && ChartAdapter.applyNativePaneMembership) {
        ChartAdapter.applyNativePaneMembership(slotId, state);
      }
      applyExtraOverlayChrome(slotId, state);
    });
    if (!runtime[slotId]) runtime[slotId] = {};
    runtime[slotId].paneLayout = layout;
    if (typeof ChartAdapter !== 'undefined' && ChartAdapter.applyNativePaneMembership) {
      ChartAdapter.applyNativePaneMembership(slotId, layout.getState());
    }
    applyExtraOverlayChrome(slotId, layout.getState());
    bindSlotRsxVis(section, slotId);
    if (typeof SettingsRenderer !== 'undefined' && SettingsRenderer.mountSlotFromManifest) {
      SettingsRenderer.mountSlotFromManifest(slotId);
    }
    if (typeof LegendRenderer !== 'undefined' && LegendRenderer.mountFromManifest) {
      LegendRenderer.mountFromManifest(manifest);
    }
    if (typeof LegendCollapse !== 'undefined' && LegendCollapse.mountAll) {
      LegendCollapse.mountAll();
    }
  }

  function paneLayoutFor(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (!id || id === PRIMARY) return (typeof window !== 'undefined') ? window.paneLayout : null;
    return (runtime[id] && runtime[id].paneLayout) || null;
  }

  function rsxVisibilityFor(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (runtime[id] && runtime[id].rsxVisibility) return runtime[id].rsxVisibility;
    return copyLiveRsxVis();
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
      getNavigatorResult: () => (typeof window !== 'undefined'
        && typeof window.navigatorResultForSlot === 'function'
        ? window.navigatorResultForSlot(slotId)
        : null),
    });
    const scheduler = new RenderScheduler(compositor);
    runtime[slotId] = { compositor, scheduler, store };
    return runtime[slotId];
  }

  function extraApproachingLeft(range) {
    if (typeof ViewportManager !== 'undefined'
      && typeof ViewportManager.isWithinLeftEdgePrefetch === 'function') {
      return ViewportManager.isWithinLeftEdgePrefetch(range, { hardMin: 50, frac: 0.25 });
    }
    return !!(range && Number.isFinite(range.from) && Number(range.from) < 50);
  }

  function extraStoreBarCount(store) {
    if (!store) return 0;
    if (typeof store.barCount === 'function') {
      const n = Number(store.barCount());
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    if (typeof store.snapshot === 'function') {
      const times = store.snapshot() && store.snapshot().times;
      return Array.isArray(times) ? times.length : 0;
    }
    return 0;
  }

  function extraApproachingRight(range, store) {
    const n = extraStoreBarCount(store);
    const tip = n > 0 ? n - 1 : NaN;
    if (typeof ViewportManager !== 'undefined'
      && typeof ViewportManager.isWithinRightEdgePrefetch === 'function') {
      return ViewportManager.isWithinRightEdgePrefetch(range, tip, { hardMin: 50, frac: 0.25 });
    }
    return !!(range && Number.isFinite(range.to) && Number.isFinite(tip) && Number(range.to) >= tip - 50);
  }

  function extraRightFetchEndSec(store, tf) {
    const last = typeof store.lastTimeSec === 'function' ? Number(store.lastTimeSec()) : NaN;
    const nowSec = Math.floor(Date.now() / 1000);
    const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const intervalSec = extraIntervalSec(tf);
    if (typeof ViewportManager !== 'undefined'
      && typeof ViewportManager.resolveRightHistoryFetchEndSec === 'function') {
      return ViewportManager.resolveRightHistoryFetchEndSec({
        lastTimeSec: last,
        nowSec,
        limit,
        intervalSec,
      });
    }
    if (!Number.isFinite(last) || last <= 0 || last >= nowSec) return null;
    const iv = intervalSec > 0 ? intervalSec : 60;
    return Math.min(last + limit * iv, nowSec);
  }

  function requestedPlotIds(slotId) {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.ddrFactory !== 'function') {
      return null;
    }
    const ddr = ChartAdapter.ddrFactory(slotId);
    if (!ddr || typeof ddr.requestedPlotIds !== 'function') return null;
    const ids = ddr.requestedPlotIds();
    return Array.isArray(ids) && ids.length ? ids : null;
  }

  function resolveRsxSettings() {
    let rsxSettings = null;
    if (typeof RsxController !== 'undefined' && typeof RsxController.getSettings === 'function') {
      rsxSettings = RsxController.getSettings('live');
      if (typeof coerceRsxSettingsForAPI === 'function') {
        rsxSettings = coerceRsxSettingsForAPI(rsxSettings);
      }
    } else if (typeof defaultRsxSettings === 'function') {
      rsxSettings = defaultRsxSettings();
    }
    return rsxSettings;
  }

  function extraCloneLogicalRange(range) {
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return null;
    return { from: range.from, to: range.to };
  }

  /** One-candle / LWC default ranges are not a navigation VIEW (to>from still holds). */
  function extraRangeIsNavigable(range) {
    const r = extraCloneLogicalRange(range);
    if (!r) return false;
    return (r.to - r.from) >= 2;
  }

  function extraCanonicalSpacingPoisoned(slotId) {
    if (typeof ViewportManager === 'undefined' || typeof ViewportManager.isPoisonCameraState !== 'function') {
      return false;
    }
    const cam = (typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function')
      ? TimeCamera.for(slotId)
      : null;
    if (!cam || typeof cam.getCanonical !== 'function') return false;
    const spacing = Number(cam.getCanonical().barSpacing);
    return ViewportManager.isPoisonCameraState({ barSpacing: spacing });
  }

  function extraVisibleLogicalRange(slotId, fallback) {
    const cam = (typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function')
      ? TimeCamera.for(slotId)
      : null;
    if (cam && typeof cam.getCanonicalVisibleRange === 'function') {
      const committed = extraCloneLogicalRange(cam.getCanonicalVisibleRange());
      if (extraRangeIsNavigable(committed) && !extraCanonicalSpacingPoisoned(slotId)) {
        return committed;
      }
    }
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.getVisibleLogicalRange === 'function') {
      const live = extraCloneLogicalRange(ChartAdapter.getVisibleLogicalRange(slotId));
      if (extraRangeIsNavigable(live)) return live;
    }
    const fb = extraCloneLogicalRange(fallback);
    return extraRangeIsNavigable(fb) ? fb : null;
  }

  function extraCaptureViewportAtMerge(slotId, rt, fallbackRange) {
    const viewportRange = extraVisibleLogicalRange(slotId, fallbackRange);
    let viewportAnchor = null;
    const preSnap = typeof rt.store.snapshot === 'function' ? rt.store.snapshot() : null;
    if (typeof ChartCompositor !== 'undefined' && ChartCompositor.captureViewportAnchor) {
      viewportAnchor = ChartCompositor.captureViewportAnchor(preSnap && preSnap.times, viewportRange);
    }
    return { viewportRange, viewportAnchor };
  }

  function waitExtraPagingSettled(rt) {
    if (!rt || !rt.scheduler || typeof rt.scheduler.whenIdle !== 'function') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      rt.scheduler.whenIdle(resolve);
    });
  }

  function noteHistoryNav(slotId, range) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (!id || id === PRIMARY) return false;
    const rt = runtime[id];
    if (!rt || !rt.store) return false;
    const primaryStore = runtime[PRIMARY] && runtime[PRIMARY].store;
    if (primaryStore && rt.store === primaryStore) return false;
    if (rt.navInFlight) return false;
    if (!extraRangeIsNavigable(range)) return false;
    const wantLeft = rt.historyHasMore !== false && extraApproachingLeft(range);
    const wantRight = rt.historyHasNewer !== false && extraApproachingRight(range, rt.store);
    if (!wantLeft && !wantRight) return false;
    const edge = wantLeft ? 'left' : 'right';
    if (edge === 'left') {
      const head = typeof rt.store.firstTimeSec === 'function' ? Number(rt.store.firstTimeSec()) : NaN;
      if (!Number.isFinite(head) || head <= 0) return false;
      rt.extraRightPending = null;
      rt.navInFlight = true;
      pageExtraHistory(id, rt, range, 'left', head).finally(() => {
        rt.navInFlight = false;
      });
      return true;
    }
    const mk = typeof ChartSlot !== 'undefined' && typeof ChartSlot.marketKey === 'function'
      ? ChartSlot.marketKey(id)
      : null;
    const endTimeSec = extraRightFetchEndSec(rt.store, mk && mk.timeframe);
    if (endTimeSec == null) {
      rt.extraRightPending = null;
      return false;
    }
    if (!(rt.historyStore && rt.store === rt.historyStore)) {
      rt.extraRightPending = { cause: 'userNav' };
    }
    rt.navInFlight = true;
    pageExtraHistory(id, rt, range, 'right', endTimeSec).finally(() => {
      rt.navInFlight = false;
    });
    return true;
  }

  async function pageExtraHistory(slotId, rt, range, edge, cursorSec) {
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') return;
    const mk = ChartSlot.marketKey(slotId);
    if (!mk || !mk.timeframe) return;
    const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const rsxSettings = resolveRsxSettings();
    const slots = requestedPlotIds(slotId);
    const historyIsland = rt.store.windowMode === 'history';
    const leftEof = edge === 'left';
    try {
      const columnar = await API.fetchColumnarHistory({
        tf: mk.timeframe,
        endTimeSec: cursorSec,
        limit,
        symbol: mk.symbol,
        includeForming: historyIsland ? false : true,
        rsxSettings,
        ...(slots ? { slots } : {}),
      });
      if (!columnar || columnar.noData === true) {
        if (leftEof) rt.historyHasMore = false;
        else {
          rt.historyHasNewer = false;
          rt.extraRightPending = null;
        }
        return;
      }
      const mergeFn = leftEof ? rt.store.prependMonolith : rt.store.appendMonolith;
      if (typeof mergeFn !== 'function') return;
      const { viewportRange, viewportAnchor } = extraCaptureViewportAtMerge(slotId, rt, range);
      const merge = mergeFn.call(rt.store, columnar, {});
      const added = Number(merge && merge.added) || 0;
      if (added <= 0) {
        if (leftEof) rt.historyHasMore = false;
        else {
          rt.extraRightPending = null;
        }
        return;
      }
      if (rt.scheduler) {
        rt.scheduler.markDirty({
          mode: 'prepend',
          addedBars: added,
          viewportRange,
          viewportAnchor,
          edge: leftEof ? 'left' : 'right',
        });
        await waitExtraPagingSettled(rt);
        if (typeof window !== 'undefined' && typeof window.scheduleNavigatorPackForSlot === 'function') {
          window.scheduleNavigatorPackForSlot(slotId, { force: true });
        }
      }
      if (!leftEof) {
        const post = extraVisibleLogicalRange(slotId, null);
        if (!extraRangeIsNavigable(post) || !extraApproachingRight(post, rt.store)) {
          rt.extraRightPending = null;
          return;
        }
        await extraContinueRightPending(slotId, rt, post);
      }
    } catch {
      /* keep that edge open; next user pan may retry */
    }
  }

  async function extraContinueRightPending(slotId, rt, range) {
    if (!rt || !rt.extraRightPending) return;
    if (rt.historyStore && rt.store === rt.historyStore) return;
    if (rt.extraRightContinuing) return;
    rt.extraRightContinuing = true;
    try {
      const mk = typeof ChartSlot !== 'undefined' && typeof ChartSlot.marketKey === 'function'
        ? ChartSlot.marketKey(slotId)
        : null;
      while (rt.extraRightPending) {
        const post = extraVisibleLogicalRange(slotId, null);
        if (!extraRangeIsNavigable(post) || !extraApproachingRight(post, rt.store)) {
          rt.extraRightPending = null;
          return;
        }
        const endTimeSec = extraRightFetchEndSec(rt.store, mk && mk.timeframe);
        if (endTimeSec == null) {
          rt.extraRightPending = null;
          return;
        }
        await pageExtraHistory(slotId, rt, post, 'right', endTimeSec);
      }
    } finally {
      rt.extraRightContinuing = false;
    }
  }

  const STAR_SYNC_COVER_MARGIN_BARS = 32;
  const STAR_SYNC_COVER_MAX_CHUNKS = 3;

  /**
   * Bounded LEFT prepend so an extra slot can include timeMs.
   * Contiguous only (dense join). Does not replace the series or fetch a disjoint island.
   */
  async function coverTowardTime(slotId, timeMs) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (!id || id === PRIMARY) return { ok: true, fetched: false, added: 0 };
    const rt = runtime[id];
    if (!rt || !rt.store) return { ok: false, fetched: false, added: 0, reason: 'unavailable' };
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') {
      return { ok: false, fetched: false, added: 0, reason: 'unavailable' };
    }
    const mk = ChartSlot.marketKey(id);
    if (!mk || !mk.timeframe) return { ok: false, fetched: false, added: 0, reason: 'unavailable' };
    let ivMs = null;
    if (typeof TimeNormalizer !== 'undefined' && typeof TimeNormalizer.getIntervalMs === 'function') {
      ivMs = Number(TimeNormalizer.getIntervalMs(mk.timeframe));
    }
    if (!Number.isFinite(ivMs) || ivMs <= 0) {
      return { ok: false, fetched: false, added: 0, reason: 'unavailable' };
    }
    const t = Number(timeMs);
    if (!Number.isFinite(t) || t <= 0) {
      return { ok: false, fetched: false, added: 0, reason: 'unavailable' };
    }
    if (rt.starCoverInFlight) return { ok: false, fetched: false, added: 0, reason: 'busy' };

    const headNow = typeof rt.store.firstTimeSec === 'function' ? Number(rt.store.firstTimeSec()) : NaN;
    if (Number.isFinite(headNow) && t >= headNow * 1000) {
      delete rt.starCoverMiss;
      return { ok: true, fetched: false, added: 0 };
    }
    const miss = rt.starCoverMiss;
    if (miss && miss.decisionAt === t && Number.isFinite(miss.headSec)
      && Number.isFinite(headNow) && !(headNow < miss.headSec)) {
      return { ok: false, fetched: false, added: 0, reason: 'outside' };
    }

    const chunkCap = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const rsxSettings = resolveRsxSettings();
    const seenEnd = Object.create(null);
    let totalAdded = 0;
    let fetched = false;
    const cam = typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function'
      ? TimeCamera.for(id)
      : null;
    const viewportRange = cam && typeof cam.getCanonicalVisibleRange === 'function'
      ? cam.getCanonicalVisibleRange()
      : null;
    let viewportAnchor = null;
    const preSnap = typeof rt.store.snapshot === 'function' ? rt.store.snapshot() : null;
    if (typeof ChartCompositor !== 'undefined' && ChartCompositor.captureViewportAnchor) {
      viewportAnchor = ChartCompositor.captureViewportAnchor(preSnap && preSnap.times, viewportRange);
    }

    function markCoverPrepend(added) {
      if (!rt.scheduler || typeof rt.scheduler.markDirty !== 'function') return;
      rt.scheduler.markDirty({
        mode: 'prepend',
        addedBars: added,
        edge: 'left',
        viewportRange,
        viewportAnchor,
      });
    }

    function waitPaint() {
      if (!rt.scheduler || typeof rt.scheduler.whenIdle !== 'function') return Promise.resolve();
      return new Promise((resolve) => { rt.scheduler.whenIdle(resolve); });
    }

    rt.starCoverInFlight = true;
    try {
      for (let n = 0; n < STAR_SYNC_COVER_MAX_CHUNKS; n++) {
        const head = typeof rt.store.firstTimeSec === 'function' ? Number(rt.store.firstTimeSec()) : NaN;
        if (!Number.isFinite(head) || head <= 0) {
          return { ok: false, fetched, added: totalAdded, reason: 'unavailable' };
        }
        if (t >= head * 1000) {
          delete rt.starCoverMiss;
          return { ok: true, fetched, added: totalAdded };
        }
        if (seenEnd[head]) {
          const h = Number(rt.store.firstTimeSec());
          rt.starCoverMiss = { decisionAt: t, headSec: h };
          return { ok: false, fetched, added: totalAdded, reason: 'outside' };
        }
        seenEnd[head] = true;
        const barsBehind = Math.ceil((head * 1000 - t) / ivMs);
        const limit = Math.min(chunkCap, Math.max(1, barsBehind + STAR_SYNC_COVER_MARGIN_BARS));
        const slots = requestedPlotIds(id);
        const columnar = await API.fetchColumnarHistory({
          tf: mk.timeframe,
          endTimeSec: head,
          limit,
          symbol: mk.symbol,
          includeForming: true,
          rsxSettings,
          ...(slots ? { slots } : {}),
        });
        fetched = true;
        if (!columnar || columnar.noData === true) {
          const h = Number(rt.store.firstTimeSec());
          rt.starCoverMiss = { decisionAt: t, headSec: h };
          return { ok: false, fetched, added: totalAdded, reason: 'no-data' };
        }
        if (typeof rt.store.prependMonolith !== 'function') {
          return { ok: false, fetched, added: totalAdded, reason: 'unavailable' };
        }
        const merge = rt.store.prependMonolith(columnar, {});
        const added = Number(merge && merge.added) || 0;
        if (added <= 0) {
          const h = Number(rt.store.firstTimeSec());
          rt.starCoverMiss = { decisionAt: t, headSec: h };
          return { ok: false, fetched, added: totalAdded, reason: 'incomplete' };
        }
        if (typeof rt.store.invariantOk === 'function' && !rt.store.invariantOk()) {
          return { ok: false, fetched, added: totalAdded, reason: 'unavailable' };
        }
        totalAdded += added;
        markCoverPrepend(added);
        await waitPaint();
      }
      const head = typeof rt.store.firstTimeSec === 'function' ? Number(rt.store.firstTimeSec()) : NaN;
      if (Number.isFinite(head) && t >= head * 1000) {
        delete rt.starCoverMiss;
        return { ok: true, fetched, added: totalAdded };
      }
      rt.starCoverMiss = { decisionAt: t, headSec: head };
      return { ok: false, fetched, added: totalAdded, reason: 'outside' };
    } catch {
      return { ok: false, fetched, added: totalAdded, reason: 'unavailable' };
    } finally {
      rt.starCoverInFlight = false;
    }
  }

  function extraIntervalSec(tf) {
    let ivMs = null;
    if (typeof TimeNormalizer !== 'undefined' && typeof TimeNormalizer.getIntervalMs === 'function') {
      ivMs = Number(TimeNormalizer.getIntervalMs(tf));
    } else if (typeof getIntervalMs === 'function') {
      ivMs = Number(getIntervalMs(tf));
    }
    if (!Number.isFinite(ivMs) || ivMs <= 0) return 0;
    return Math.max(1, Math.floor(ivMs / 1000));
  }

  function historyIslandEndSec(centerTimeMs, limit, intervalSec) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof ViewportManager !== 'undefined'
      && typeof ViewportManager.resolveHistoryTfFetchEndSec === 'function') {
      return ViewportManager.resolveHistoryTfFetchEndSec({
        intent: 'HISTORY',
        centerTimeMs,
        nowSec,
        limit,
        intervalSec,
      });
    }
    const centerSec = Math.floor(Number(centerTimeMs) / 1000);
    if (!Number.isFinite(centerSec) || centerSec <= 0) return nowSec;
    const bars = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 3000;
    const iv = Number.isFinite(intervalSec) && intervalSec > 0 ? Math.floor(intervalSec) : 60;
    return Math.min(centerSec + Math.floor(bars / 2) * iv, nowSec);
  }

  function extraCaptureSlotView(slotId) {
    const rt = runtime[slotId];
    const store = rt && rt.store;
    const times = store && typeof store.timesSec === 'function' ? store.timesSec() : [];
    if (!Array.isArray(times) || !times.length) return null;
    const cam = (typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function')
      ? TimeCamera.for(slotId)
      : null;
    const range = cam && typeof cam.getCanonicalVisibleRange === 'function'
      ? cam.getCanonicalVisibleRange()
      : null;
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)
      || !(range.to > range.from)) {
      return null;
    }
    const n = times.length;
    const mid = Math.floor((range.from + range.to) / 2);
    const idx = Math.max(0, Math.min(n - 1, mid));
    const rightIdx = Math.max(0, Math.min(n - 1, Math.floor(range.to)));
    const centerSec = Number(times[idx]);
    const rightSec = Number(times[rightIdx]);
    if (!Number.isFinite(centerSec) || !Number.isFinite(rightSec)) return null;
    let barSpacing = null;
    if (cam && typeof cam.getCanonical === 'function') {
      const spacing = Number(cam.getCanonical().barSpacing);
      if (Number.isFinite(spacing) && spacing > 0) barSpacing = spacing;
    }
    return {
      centerTimeMs: Math.floor(centerSec * 1000),
      rightTimeMs: Math.floor(rightSec * 1000),
      visibleBars: range.to - range.from,
      barSpacing,
    };
  }

  function extraSlotBehindLive(slotId, cap) {
    if (!cap || !Number.isFinite(cap.rightTimeMs) || cap.rightTimeMs <= 0) return false;
    const tf = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function')
      ? ChartSlot.timeframe(slotId)
      : '';
    const ivSec = extraIntervalSec(tf);
    const ivMs = (ivSec > 0 ? ivSec : 60) * 1000;
    return cap.rightTimeMs < Date.now() - 2 * ivMs;
  }

  async function extraHydrateHistory(slotId, cap) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    const rt = runtime[id];
    if (!rt || !cap || !Number.isFinite(cap.centerTimeMs) || cap.centerTimeMs <= 0) {
      return false;
    }
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') return false;
    if (typeof ColumnarStore === 'undefined') return false;
    const mk = ChartSlot.marketKey(id);
    if (!mk || !mk.timeframe) return false;
    const intervalSec = extraIntervalSec(mk.timeframe);
    if (!(intervalSec > 0)) return false;
    const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const rsxSettings = resolveRsxSettings();
    const slots = requestedPlotIds(id);
    const endTimeSec = historyIslandEndSec(cap.centerTimeMs, limit, intervalSec);
    try {
      const columnar = await API.fetchColumnarHistory({
        tf: mk.timeframe,
        endTimeSec,
        limit,
        symbol: mk.symbol,
        includeForming: false,
        rsxSettings,
        ...(slots ? { slots } : {}),
      });
      if (!columnar || columnar.noData === true || !Array.isArray(columnar.times) || !columnar.times.length) {
        return false;
      }
      const island = new ColumnarStore();
      island.setTfInterval(intervalSec);
      island.replaceMonolith(columnar, { commitPaired: true, windowMode: 'history' });
      if (typeof island.invariantOk === 'function' && !island.invariantOk()) return false;
      const first = Number(island.firstTimeSec());
      const last = Number(island.lastTimeSec());
      const t = cap.centerTimeMs;
      if (!Number.isFinite(first) || !Number.isFinite(last)
        || t < first * 1000 || t >= last * 1000 + intervalSec * 1000) {
        return false;
      }
      rt.historyStore = island;
      rt.historyHasMore = true;
      rt.historyHasNewer = true;
      bindSlotStore(id, island);
      if (rt.scheduler && typeof rt.scheduler.markDirty === 'function') {
        rt.scheduler.markDirty({
          mode: 'full',
          viewport: 'restore',
          anchor: {
            intent: 'HISTORY',
            centerTimeMs: cap.centerTimeMs,
            visibleBars: cap.visibleBars,
            barSpacing: cap.barSpacing,
            isAtRightEdge: false,
          },
        });
      }
      if (typeof window !== 'undefined' && typeof window.syncWorkspaceNavigatorDemand === 'function') {
        await window.syncWorkspaceNavigatorDemand();
      }
      if (typeof window !== 'undefined' && typeof window.packNavigatorsForSlot === 'function') {
        await window.packNavigatorsForSlot(id, { force: true });
      }
      await extraAppendOneTowardLive(id, rt);
      return true;
    } catch {
      return false;
    }
  }

  async function extraAppendOneTowardLive(slotId, rt) {
    if (!rt || !rt.store) return;
    if (rt.navInFlight) return;
    const mk = typeof ChartSlot !== 'undefined' && typeof ChartSlot.marketKey === 'function'
      ? ChartSlot.marketKey(slotId)
      : null;
    rt.navInFlight = true;
    try {
      await waitExtraPagingSettled(rt);
      if (rt.historyHasNewer === false) return;
      const endTimeSec = extraRightFetchEndSec(rt.store, mk && mk.timeframe);
      if (endTimeSec == null) {
        rt.historyHasNewer = false;
        return;
      }
      const cam = (typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function')
        ? TimeCamera.for(slotId)
        : null;
      const range = cam && typeof cam.getCanonicalVisibleRange === 'function'
        ? extraCloneLogicalRange(cam.getCanonicalVisibleRange())
        : null;
      await pageExtraHistory(slotId, rt, range, 'right', endTimeSec);
    } finally {
      rt.navInFlight = false;
    }
  }

  function waitForSlotPaint(slotId) {
    const rt = runtime[slotId];
    if (!rt || !rt.scheduler || typeof rt.scheduler.whenIdle !== 'function') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      rt.scheduler.whenIdle(resolve);
    });
  }

  /**
   * Extra-only: replace this slot's paint store with a bounded HISTORY island
   * around timeMs. Does not write MarketStore (shared LIVE).
   */
  async function enterStarHistory(slotId, timeMs) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (!id || id === PRIMARY) return { ok: false, fetched: false, reason: 'unavailable' };
    const rt = runtime[id];
    if (!rt) return { ok: false, fetched: false, reason: 'unavailable' };
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') {
      return { ok: false, fetched: false, reason: 'unavailable' };
    }
    if (typeof ColumnarStore === 'undefined') {
      return { ok: false, fetched: false, reason: 'unavailable' };
    }
    const mk = ChartSlot.marketKey(id);
    if (!mk || !mk.timeframe) return { ok: false, fetched: false, reason: 'unavailable' };
    const intervalSec = extraIntervalSec(mk.timeframe);
    if (!(intervalSec > 0)) return { ok: false, fetched: false, reason: 'unavailable' };
    const t = Number(timeMs);
    if (!Number.isFinite(t) || t <= 0) return { ok: false, fetched: false, reason: 'unavailable' };
    if (rt.starHistoryInFlight) return { ok: false, fetched: false, reason: 'busy' };

    rt.starHistoryInFlight = true;
    try {
      const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
      const rsxSettings = resolveRsxSettings();
      const slots = requestedPlotIds(id);
      const endTimeSec = historyIslandEndSec(t, limit, intervalSec);
      const columnar = await API.fetchColumnarHistory({
        tf: mk.timeframe,
        endTimeSec,
        limit,
        symbol: mk.symbol,
        includeForming: false,
        rsxSettings,
        ...(slots ? { slots } : {}),
      });
      if (!columnar || columnar.noData === true || !Array.isArray(columnar.times) || !columnar.times.length) {
        return { ok: false, fetched: true, reason: 'outside' };
      }
      const island = new ColumnarStore();
      island.setTfInterval(intervalSec);
      island.replaceMonolith(columnar, { commitPaired: true, windowMode: 'history' });
      if (typeof island.invariantOk === 'function' && !island.invariantOk()) {
        return { ok: false, fetched: true, reason: 'unavailable' };
      }
      const first = Number(island.firstTimeSec());
      const last = Number(island.lastTimeSec());
      if (!Number.isFinite(first) || !Number.isFinite(last)
        || t < first * 1000 || t >= last * 1000 + intervalSec * 1000) {
        return { ok: false, fetched: true, reason: 'outside' };
      }
      rt.historyStore = island;
      rt.historyHasMore = true;
      rt.historyHasNewer = true;
      bindSlotStore(id, island);
      if (rt.scheduler && typeof rt.scheduler.markDirty === 'function') {
        rt.scheduler.markDirty({
          mode: 'full',
          viewport: 'restore',
          anchor: { intent: 'HISTORY', centerTimeMs: t },
        });
      }
      await waitForSlotPaint(id);
      if (typeof window !== 'undefined' && typeof window.syncWorkspaceNavigatorDemand === 'function') {
        await window.syncWorkspaceNavigatorDemand();
      }
      if (typeof window !== 'undefined' && typeof window.packNavigatorsForSlot === 'function') {
        await window.packNavigatorsForSlot(id, { force: true });
      }
      return { ok: true, fetched: true, reason: 'ok' };
    } catch {
      return { ok: false, fetched: true, reason: 'unavailable' };
    } finally {
      rt.starHistoryInFlight = false;
    }
  }

  async function hydrate(slotId, opts) {
    if (typeof API === 'undefined' || typeof API.fetchColumnarHistory !== 'function') return false;
    const mk = ChartSlot.marketKey(slotId);
    const store = MarketStore.get(mk.symbol, mk.timeframe);
    if (!store) return false;
    if (typeof store.setTfInterval === 'function' && typeof getIntervalMs === 'function') {
      const ms = Number(getIntervalMs(mk.timeframe));
      store.setTfInterval(Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0);
    }
    const rt = runtime[slotId] || mountRuntime(slotId, store);
    rt.historyStore = null;
    rt.historyHasMore = true;
    rt.historyHasNewer = true;
    bindSlotStore(slotId, store);
    setLifecycle(slotId, 'loading');
    const limit = typeof HISTORY_CHUNK_LIMIT !== 'undefined' ? HISTORY_CHUNK_LIMIT : 3000;
    const rsxSettings = resolveRsxSettings();
    try {
      const slots = requestedPlotIds(slotId);
      const columnar = await API.fetchColumnarHistory({
        tf: mk.timeframe,
        endTimeSec: Math.floor(Date.now() / 1000),
        limit,
        symbol: mk.symbol,
        includeForming: true,
        rsxSettings,
        ...(slots ? { slots } : {}),
      });
      if (!columnar || columnar.noData === true) {
        setLifecycle(slotId, 'error');
        return false;
      }
      if (typeof store.replaceMonolith === 'function') {
        store.replaceMonolith(columnar, { commitPaired: true, windowMode: 'live' });
      } else if (typeof store.applyProjection === 'function') {
        store.applyProjection(columnar, { commitPaired: true, windowMode: 'live' });
      }
      if (!opts || opts.paint !== false) {
        rt.scheduler.markDirty({ mode: 'full', viewport: 'fresh' });
      }
      if (typeof window !== 'undefined' && typeof window.syncWorkspaceNavigatorDemand === 'function') {
        await window.syncWorkspaceNavigatorDemand();
      }
      if (typeof window !== 'undefined' && typeof window.packNavigatorsForSlot === 'function') {
        await window.packNavigatorsForSlot(slotId, { force: true });
      }
      setLifecycle(slotId, 'waiting-live');
      return true;
    } catch {
      setLifecycle(slotId, 'error');
      return false;
    }
  }

  function slotStackEl(slotId) {
    if (slotId === PRIMARY) {
      return typeof document !== 'undefined' ? document.getElementById('charts-stack') : null;
    }
    return typeof document !== 'undefined'
      ? document.querySelector(`[data-charts-stack="${slotId}"]`)
      : null;
  }

  function waitFrame() {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 16);
    });
  }

  async function waitSlotLayout(slotId, frames) {
    const n = frames || 24;
    for (let i = 0; i < n; i++) {
      const el = slotStackEl(slotId);
      if (el && el.clientWidth > 0 && el.clientHeight > 0) return true;
      await waitFrame();
    }
    const el = slotStackEl(slotId);
    return !!(el && el.clientWidth > 0 && el.clientHeight > 0);
  }

  function proposeSlotFreshLive(slotId) {
    if (typeof TimeCamera === 'undefined' || typeof TimeCamera.for !== 'function') return;
    const cam = TimeCamera.for(slotId);
    if (!cam || typeof cam.proposeFreshLive !== 'function') return;
    const store = runtime[slotId] && runtime[slotId].store;
    const n = store && typeof store.barCount === 'function' ? Number(store.barCount()) : 0;
    cam.proposeFreshLive({ tipLogical: n > 0 ? n - 1 : undefined });
  }

  async function mountExtra(id, opts) {
    const tf = (opts && opts.timeframe) || nextTimeframe();
    const symbol = (opts && opts.symbol) || 'BTCUSDT';
    ChartSlot.ensure(id, { symbol, timeframe: tf });
    adoptSlotSeq(id);
    const grid = gridEl();
    if (grid && !grid.querySelector(`[data-slot-id="${id}"]`)) {
      grid.appendChild(buildSlotDom(id, tf));
    }
    if (order.indexOf(id) < 0) order.push(id);
    if (cols === 1 && Array.isArray(oneColRowHeights) && oneColRowHeights.length === order.length - 1) {
      const g = gridEl();
      const geo = computeGeometry({
        slotCount: order.length,
        columns: 1,
        boardWidth: g ? g.clientWidth : 0,
        boardHeight: g ? g.clientHeight : 0,
      });
      oneColRowHeights = oneColRowHeights.concat([geo.cellHeight]);
    }
    if (typeof TimeCamera !== 'undefined' && typeof TimeCamera.for === 'function') {
      TimeCamera.for(id);
    }
    const store = (typeof MarketStore !== 'undefined' && MarketStore.get)
      ? MarketStore.get(symbol, tf)
      : null;
    if (typeof ChartCompositor !== 'undefined' && typeof RenderScheduler !== 'undefined') {
      mountRuntime(id, store);
    } else {
      runtime[id] = runtime[id] || { compositor: {}, scheduler: { markDirty() {} }, store };
    }
    applyLayout();
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
      ChartAdapter.resizeSlot(PRIMARY);
    }
    await waitSlotLayout(id);
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.initSlot === 'function') {
      let mounted = ChartAdapter.initSlot(id, hostSelectors(id));
      if (!mounted) {
        await waitSlotLayout(id);
        ChartAdapter.initSlot(id, hostSelectors(id));
      }
    }
    await hydrate(id);
    mountSlotPaneChrome(id);
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
      ChartAdapter.resizeSlot(id);
    }
    proposeSlotFreshLive(id);
    return id;
  }

  async function add(opts) {
    if (order.length >= MAX_SLOTS) return null;
    const explicitId = opts && opts.id ? String(opts.id) : '';
    if (explicitId === PRIMARY || explicitId === 'live') return null;
    if (explicitId && order.indexOf(explicitId) >= 0) return explicitId;
    wrapPrimary();
    const id = explicitId || nextSlotId();
    const tf = (opts && opts.timeframe) || nextTimeframe();
    const symbol = (opts && opts.symbol) || 'BTCUSDT';
    await mountExtra(id, { symbol, timeframe: tf });
    if (!rosterRestoring && typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
      window.subscribeWorkspaceTfs();
    }
    emitOrderChange();
    if (!opts || opts.silent !== true) persistRosterNow();
    return id;
  }

  function remove(slotId) {
    const id = typeof ChartSlot !== 'undefined' ? ChartSlot.resolveId(slotId) : slotId;
    if (id === PRIMARY) return false;
    if (order.length <= 1) return false;
    const idx = order.indexOf(id);
    if (idx < 0) return false;
    if (maximizedSlotId === id) {
      maximizedSlotId = null;
      applyLayoutSnapshot();
    }
    order.splice(idx, 1);
    if (Array.isArray(oneColRowHeights) && oneColRowHeights.length === order.length + 1) {
      oneColRowHeights.splice(idx, 1);
    }
    destroyExtraDom(id);
    if (order.length <= 1) return exitBoard();
    applyLayout();
    if (typeof window.subscribeWorkspaceTfs === 'function') window.subscribeWorkspaceTfs();
    emitOrderChange();
    persistRosterNow();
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
    persistRosterNow();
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
    const nextTf = String(tf || '');
    const prevTf = ChartSlot.timeframe(id);
    if (!nextTf || nextTf === prevTf) return prevTf;
    const cap = extraCaptureSlotView(id);
    const behindLive = extraSlotBehindLive(id, cap);
    if (behindLive) {
      const prevStore = runtime[id] && runtime[id].store;
      ChartSlot.setTimeframe(id, nextTf, { keepSource: true });
      const rt = runtime[id] || mountRuntime(id, prevStore);
      await waitSlotLayout(id);
      if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
        ChartAdapter.resizeSlot(id);
      }
      const ok = await extraHydrateHistory(id, cap);
      if (!ok) {
        ChartSlot.setTimeframe(id, prevTf, { keepSource: true });
        if (prevStore) bindSlotStore(id, prevStore);
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
          ChartAdapter.resizeSlot(id);
        }
        syncSlotHeaders();
        persistRosterNow();
        return ChartSlot.timeframe(id);
      }
      if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
        ChartAdapter.resizeSlot(id);
      }
      if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
        window.subscribeWorkspaceTfs();
      }
      syncSlotHeaders();
      persistRosterNow();
      return ChartSlot.timeframe(id);
    }
    ChartSlot.setTimeframe(id, nextTf);
    const mk = ChartSlot.marketKey(id);
    const store = MarketStore.get(mk.symbol, mk.timeframe);
    const rt = runtime[id] || mountRuntime(id, store);
    rt.historyStore = null;
    bindSlotStore(id, store);
    await waitSlotLayout(id);
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
      ChartAdapter.resizeSlot(id);
    }
    const ok = await hydrate(id, { paint: false });
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resizeSlot === 'function') {
      ChartAdapter.resizeSlot(id);
    }
    if (ok && rt.scheduler && typeof rt.scheduler.markDirty === 'function') {
      rt.scheduler.markDirty({ mode: 'full', viewport: 'fresh' });
    }
    if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
      window.subscribeWorkspaceTfs();
    }
    syncSlotHeaders();
    persistRosterNow();
    return ChartSlot.timeframe(id);
  }

  function setCols(n) {
    const next = Math.max(1, Math.min(3, Math.floor(Number(n) || 1)));
    if (cols === 1 && next !== 1) {
      const grid = gridEl();
      const geo = computeGeometry({
        slotCount: order.length,
        columns: 1,
        boardWidth: grid ? grid.clientWidth : 0,
        boardHeight: grid ? grid.clientHeight : 0,
      });
      if (!oneColRowHeights || oneColRowHeights.length !== geo.rows) {
        oneColRowHeights = currentOneColHeights(geo);
      }
    }
    cols = next;
    if (layoutSnapshot) layoutSnapshot.cols = next;
    applyLayout();
    persistRosterNow();
    return cols;
  }

  function timeframes() {
    return order.map((id) => ChartSlot.timeframe(id));
  }

  function uniqueTfs() {
    return Array.from(new Set(timeframes().filter(Boolean)));
  }

  function setLifecycle(slotId, state) {
    const rt = runtime[slotId];
    if (rt) rt.lifecycle = state;
    const host = gridEl() && gridEl().querySelector(`[data-slot-id="${slotId}"]`);
    if (host) host.dataset.slotLifecycle = state;
  }

  function lifecycle(slotId) {
    const rt = runtime[slotId];
    return (rt && rt.lifecycle) || '';
  }

  function markRecovering(slotId) {
    const rt = runtime[slotId];
    if (!rt) return;
    if (rt.lifecycle === 'ready' || rt.lifecycle === 'waiting-live' || rt.lifecycle === 'error') {
      setLifecycle(slotId, 'recovering');
    }
  }

  function paintExtraDelta(rt, slotId, tick, delta) {
    if (rt.scheduler) {
      rt.scheduler.markDirty({
        mode: 'delta',
        tick,
        delta,
      });
    }
    if (rt.lifecycle === 'waiting-live' || rt.lifecycle === 'recovering') {
      setLifecycle(slotId, 'ready');
    }
  }

  function routeTick(tick) {
    const tf = String(tick && tick.timeframe || '');
    if (!tf) return;
    const primaryStore = runtime[PRIMARY] && runtime[PRIMARY].store;
    const appended = new Set();
    order.forEach((id) => {
      if (id === PRIMARY) return;
      if (ChartSlot.timeframe(id) !== tf) return;
      const rt = runtime[id];
      if (!rt || !rt.store || typeof rt.store.appendTick !== 'function') return;
      if (rt.store.windowMode === 'history') return;
      if (primaryStore && rt.store === primaryStore) {
        paintExtraDelta(rt, id, tick);
        return;
      }
      if (appended.has(rt.store)) {
        paintExtraDelta(rt, id, tick);
        return;
      }
      appended.add(rt.store);
      const result = rt.store.appendTick(tick);
      if (!result || !result.candle) return;
      paintExtraDelta(rt, id, tick, {
        candle: result.candle,
        barCount: rt.store.barCount && rt.store.barCount(),
      });
    });
  }

  async function restoreRoster() {
    if (rosterRestored) return false;
    rosterRestored = true;
    if (order.length > 1) return false;
    const Roster = typeof WorkspaceRoster !== 'undefined' ? WorkspaceRoster : null;
    if (!Roster || typeof Roster.validate !== 'function') return false;
    const store = rosterStorage();
    let raw = null;
    try {
      raw = store && typeof store.getItem === 'function' ? store.getItem(Roster.LS_KEY) : null;
    } catch {
      raw = null;
    }
    const doc = Roster.validate(raw, {
      maxSlots: MAX_SLOTS,
      timeframes: allowedTimeframes(),
      fallbackTf: '1h',
    });
    if (!doc || doc.order.length <= 1) return false;
    rosterRestoring = true;
    wrapPrimary();
    const extras = doc.order.filter((id) => id !== PRIMARY);
    for (let i = 0; i < extras.length; i++) {
      if (order.length >= MAX_SLOTS) break;
      const rec = doc.slotById[extras[i]];
      if (!rec) continue;
      await add({ id: rec.id, symbol: rec.symbol, timeframe: rec.timeframe, silent: true });
    }
    const nextOrder = [];
    doc.order.forEach((id) => {
      if (order.indexOf(id) >= 0 && nextOrder.indexOf(id) < 0) nextOrder.push(id);
    });
    order.forEach((id) => {
      if (nextOrder.indexOf(id) < 0) nextOrder.push(id);
    });
    order = nextOrder;
    cols = doc.cols;
    oneColRowHeights = Array.isArray(doc.oneColRowHeights) ? doc.oneColRowHeights.slice() : null;
    if (doc.maximizedSlotId && order.indexOf(doc.maximizedSlotId) >= 0) {
      layoutSnapshot = doc.layoutSnapshot
        ? {
          cols: doc.layoutSnapshot.cols,
          oneColRowHeights: Array.isArray(doc.layoutSnapshot.oneColRowHeights)
            ? doc.layoutSnapshot.oneColRowHeights.slice()
            : null,
        }
        : {
          cols: doc.cols,
          oneColRowHeights: Array.isArray(doc.oneColRowHeights) ? doc.oneColRowHeights.slice() : null,
        };
      maximizedSlotId = doc.maximizedSlotId;
    } else {
      maximizedSlotId = null;
      layoutSnapshot = null;
    }
    applyLayout();
    syncMaximizeChrome();
    rosterRestoring = false;
    persistRosterNow();
    if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
      await window.subscribeWorkspaceTfs();
    }
    emitOrderChange();
    return true;
  }

  function bindChrome() {
    if (chromeBound) return;
    chromeBound = true;
    const addBtn = document.getElementById('workspace-add-slot');
    if (addBtn) addBtn.addEventListener('click', () => { add(); });
    const mtfBtn = document.getElementById('workspace-mtf');
    if (mtfBtn) mtfBtn.addEventListener('click', () => { exitBoard(); });
    document.querySelectorAll('[data-workspace-cols]').forEach((btn) => {
      btn.addEventListener('click', () => setCols(btn.getAttribute('data-workspace-cols')));
    });
    syncMtfChrome();
    const rail = typeof document !== 'undefined' ? document.getElementById('drawing-toolbar') : null;
    if (rail && !rail.dataset.workspaceRailScroll) {
      rail.dataset.workspaceRailScroll = '1';
      rail.addEventListener('wheel', onRailWheel, { passive: false });
    }
    if (typeof window !== 'undefined' && !window.__workspaceGridResizeBound) {
      window.__workspaceGridResizeBound = true;
      window.addEventListener('resize', () => {
        // Single-chart: CSS already fills the board. Re-running applyLayout
        // rewrites gridAutoRows and can split the board. Only resize the stack.
        if (order.length <= 1) {
          scheduleResizeAll();
          return;
        }
        applyLayout();
        persistRosterSoon();
      });
    }
  }

  function adoptPrimary(store, compositor, scheduler) {
    runtime[PRIMARY] = { store, compositor, scheduler };
    applyLayout();
  }

  function _installRuntimeForTests(slotId, store, scheduler) {
    runtime[slotId] = {
      compositor: {},
      scheduler: scheduler || { markDirty() {} },
      store,
      historyStore: scheduler && scheduler.historyStore ? scheduler.historyStore : null,
      lifecycle: 'waiting-live',
    };
    if (order.indexOf(slotId) < 0) order.push(slotId);
    adoptSlotSeq(slotId);
    emitOrderChange();
  }

  function _resetForTests() {
    Object.keys(runtime).forEach((k) => { delete runtime[k]; });
    orderListeners.length = 0;
    order = [PRIMARY];
    cols = 1;
    seq = 2;
    resizeRaf = 0;
    oneColRowHeights = null;
    splitDrag = null;
    maximizedSlotId = null;
    layoutSnapshot = null;
    rosterRestoring = false;
    rosterRestored = false;
    chromeBound = false;
    if (rosterSaveTimer) {
      clearTimeout(rosterSaveTimer);
      rosterSaveTimer = 0;
    }
  }

  function _setRosterStorage(store) {
    rosterStore = store || null;
  }

  return {
    MAX_SLOTS,
    MIN_CELL_HEIGHT,
    PREFERRED_CELL_HEIGHT,
    GRID_GAP_PX,
    slots,
    storeFor,
    onOrderChange,
    rows,
    cols: () => cols,
    visibleRowTarget,
    computeGeometry,
    splitAdjacentRows,
    growOneColRow,
    oneColRowHeights: () => (oneColRowHeights ? oneColRowHeights.slice() : null),
    setCols,
    maximize,
    restore,
    maximizedSlot: () => maximizedSlotId,
    add,
    restoreRoster,
    captureRoster,
    persistRoster: persistRosterNow,
    remove,
    exitBoard,
    syncSlotHeaders,
    unwrapPrimary,
    move,
    setSlotTimeframe,
    hydrate,
    noteHistoryNav,
    coverTowardTime,
    enterStarHistory,
    compositorFor,
    schedulerFor,
    paintSlotRsx,
    paneLayoutFor,
    rsxVisibilityFor,
    routeTick,
    uniqueTfs,
    slotIds: () => order.slice(),
    lifecycle,
    adoptPrimary,
    bindChrome,
    applyLayout,
    wrapPrimary,
    _installRuntimeForTests,
    _resetForTests,
    _setRosterStorage,
  };
})();

if (typeof window !== 'undefined') window.Workspace = Workspace;
if (typeof module !== 'undefined' && module.exports) module.exports = Workspace;
