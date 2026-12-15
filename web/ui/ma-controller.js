/**
 * Moving-average label, dialog, and chart apply.
 * Math stays on the server. This file only edits a draft and paints returned points.
 */
(function (global) {
  'use strict';

  let session = null;
  let rememberedPos = null;

  function prefs() { return global.MAPrefs; }

  function slotOf(state) {
    const raw = state && state.slotId ? state.slotId : 'primary';
    if (global.ChartSlot && ChartSlot.resolveId) return ChartSlot.resolveId(raw);
    return raw === 'live' ? 'primary' : String(raw);
  }

  function timeframe(slotId) {
    if (global.ChartSlot && ChartSlot.timeframe) {
      const tf = ChartSlot.timeframe(slotId);
      if (tf) return tf;
    }
    if (typeof global.currentTf === 'string' && global.currentTf) return global.currentTf;
    return '1m';
  }

  function menu() {
    return document.getElementById('ma-settings');
  }

  function summary(lines) {
    return (lines || []).map((line) => (line.type === 'sma' ? 'SMA ' : 'EMA ') + line.length).join(' · ');
  }

  const requestToken = new Map();
  const lastPaint = new Map();

  function bump(slotId) {
    const next = (requestToken.get(slotId) || 0) + 1;
    requestToken.set(slotId, next);
    return next;
  }

  function clearSeries(slotId) {
    lastPaint.delete(slotId);
    if (global.ChartAdapter && ChartAdapter.setMovingAverages) ChartAdapter.setMovingAverages(slotId, []);
  }

  function drawingFrom(pref, body) {
    const byId = new Map();
    (body && body.lines ? body.lines : []).forEach((line) => {
      if (line && line.id) byId.set(line.id, line);
    });
    return (pref.lines || []).filter((line) => line.enabled).map((line) => {
      const src = byId.get(line.id);
      if (!src) return null;
      return Object.assign({}, src, {
        id: line.id,
        color: line.color,
        width: line.width,
        style: 'solid',
      });
    }).filter(Boolean);
  }

  function applyDrawing(slotId, pref, body) {
    if (!global.ChartAdapter || !ChartAdapter.setMovingAverages) return;
    ChartAdapter.setMovingAverages(slotId, drawingFrom(pref, body));
  }

  function windowKey(slotId) {
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    if (!window || !(window.count > 0) || !(window.endMs > 0)) return '';
    return String(window.count) + ':' + String(window.endMs);
  }

  function reusePaint(slotId, pref) {
    const last = lastPaint.get(slotId);
    if (!last || !last.body) return false;
    if (last.tf !== timeframe(slotId)) return false;
    if (last.windowKey !== windowKey(slotId)) return false;
    return prefs().sameCalc(last.pref, pref);
  }

  async function paint(slotId, pref) {
    const tf = timeframe(slotId);
    if (!pref || !pref.enabled || pref.visible === false) {
      bump(slotId);
      clearSeries(slotId);
      return;
    }
    const active = (pref.lines || []).filter((line) => line.enabled);
    if (!active.length || !global.API || !API.fetchMA) {
      bump(slotId);
      clearSeries(slotId);
      return;
    }
    if (reusePaint(slotId, pref)) {
      applyDrawing(slotId, pref, lastPaint.get(slotId).body);
      lastPaint.get(slotId).pref = pref;
      return;
    }
    const token = bump(slotId);
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const key = windowKey(slotId);
    const body = await API.fetchMA({
      tf,
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
      lines: JSON.stringify(pref.lines.map((line) => ({
        id: line.id, type: line.type, length: line.length, source: line.source || 'close', offset: line.offset || 0,
        color: line.color, width: line.width, style: 'solid', enabled: line.enabled,
      }))),
    });
    if (requestToken.get(slotId) !== token) return;
    if (timeframe(slotId) !== tf) return;
    lastPaint.set(slotId, { tf, pref, windowKey: key, body: body || { lines: [] } });
    applyDrawing(slotId, pref, body);
  }

  function ensureSession() {
    if (session) return session;
    session = MAInteraction.createMASession({
      paint,
      save(slotId, pref) { prefs().save(slotId, pref); syncLegend(); },
      schedule(run, wait) { return setTimeout(run, wait); },
      cancelTimer(id) { clearTimeout(id); },
    });
    return session;
  }

  function patchLine(id, change) {
    ensureSession().edit((draft) => {
      const hit = draft.lines.find((item) => item.id === id);
      if (hit) change(hit);
    });
  }

  function optionList(select, names, selected) {
    names.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name.value;
      opt.textContent = name.label;
      if (selected === name.value) opt.selected = true;
      select.appendChild(opt);
    });
  }

  function clearDropMarks(root) {
    if (!root) return;
    root.querySelectorAll('.ma-row').forEach((row) => {
      row.classList.remove('ma-row--drop-before', 'ma-row--drop-after');
    });
  }

  function dropBefore(row, clientY) {
    const box = row.getBoundingClientRect();
    return clientY < box.top + box.height / 2;
  }

  function bindRowDrag(row, grip, lineId) {
    grip.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      row.draggable = true;
    });
    grip.addEventListener('pointerup', () => {
      requestAnimationFrame(() => {
        if (!row.classList.contains('ma-row--dragging')) row.draggable = false;
      });
    });
    grip.addEventListener('click', (ev) => { ev.preventDefault(); });
    row.addEventListener('dragstart', (ev) => {
      if (!row.draggable) {
        ev.preventDefault();
        return;
      }
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/ma-id', lineId);
      ev.dataTransfer.setData('text/plain', lineId);
      row.classList.add('ma-row--dragging');
    });
    row.addEventListener('dragend', () => {
      row.draggable = false;
      row.classList.remove('ma-row--dragging');
      clearDropMarks(menu());
    });
    row.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      const root = menu();
      clearDropMarks(root);
      if (dropBefore(row, ev.clientY)) row.classList.add('ma-row--drop-before');
      else row.classList.add('ma-row--drop-after');
    });
    row.addEventListener('drop', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const fromId = ev.dataTransfer.getData('text/ma-id') || ev.dataTransfer.getData('text/plain');
      const before = dropBefore(row, ev.clientY);
      clearDropMarks(menu());
      row.draggable = false;
      if (!fromId || fromId === lineId) return;
      ensureSession().edit((draft) => {
        draft.lines = prefs().move(draft.lines, fromId, lineId, before);
      });
      render();
      syncLegend();
    });
  }

  function render() {
    const root = menu();
    const draft = ensureSession().draft();
    if (!root || !draft) return;
    const list = root.querySelector('[data-ma-list]');
    list.replaceChildren();
    draft.lines.forEach((line) => {
      const row = document.createElement('div');
      row.className = 'ma-row';
      row.dataset.maId = line.id;
      const grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'ma-grip';
      grip.title = 'Reorder';
      grip.tabIndex = 0;
      const eye = document.createElement('input');
      eye.type = 'checkbox';
      eye.checked = !!line.enabled;
      eye.title = 'Show line';
      eye.addEventListener('change', () => patchLine(line.id, (hit) => { hit.enabled = eye.checked; }));
      const type = document.createElement('select');
      type.className = 'ma-type';
      type.title = 'Type';
      optionList(type, [{ value: 'sma', label: 'SMA' }, { value: 'ema', label: 'EMA' }], line.type === 'sma' ? 'sma' : 'ema');
      type.addEventListener('change', () => patchLine(line.id, (hit) => { hit.type = type.value === 'sma' ? 'sma' : 'ema'; }));
      const length = document.createElement('input');
      length.type = 'number';
      length.min = '1';
      length.value = String(line.length);
      length.title = 'Length';
      length.addEventListener('input', () => {
        const next = Math.round(Number(length.value));
        patchLine(line.id, (hit) => { hit.length = Number.isFinite(next) ? next : 0; });
        const note = root.querySelector('[data-ma-error]');
        if (note) note.hidden = MAInteraction.valid(ensureSession().draft());
      });
      const color = document.createElement('input');
      color.type = 'color';
      color.value = line.color || '#2962FF';
      color.title = 'Color';
      color.addEventListener('input', () => patchLine(line.id, (hit) => { hit.color = color.value; }));
      const width = document.createElement('input');
      width.type = 'number';
      width.min = '1';
      width.max = '4';
      width.step = '1';
      width.value = String(line.width || 2);
      width.title = 'Width';
      width.addEventListener('input', () => {
        const next = Math.round(Number(width.value));
        patchLine(line.id, (hit) => { hit.width = Number.isFinite(next) ? next : 1; });
      });
      const source = document.createElement('select');
      source.title = 'Source';
      optionList(source, [
        { value: 'close', label: 'Close' },
        { value: 'open', label: 'Open' },
        { value: 'high', label: 'High' },
        { value: 'low', label: 'Low' },
      ], line.source || 'close');
      source.addEventListener('change', () => patchLine(line.id, (hit) => { hit.source = source.value; }));
      const offset = document.createElement('input');
      offset.type = 'number';
      offset.min = '-500';
      offset.max = '500';
      offset.step = '1';
      offset.value = String(line.offset || 0);
      offset.title = 'Offset';
      offset.addEventListener('input', () => {
        const next = Math.round(Number(offset.value) || 0);
        patchLine(line.id, (hit) => { hit.offset = next; });
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ma-icon';
      remove.textContent = '×';
      remove.title = 'Remove';
      remove.addEventListener('click', () => {
        ensureSession().edit((next) => {
          next.lines = prefs().remove(next.lines, line.id);
        });
        render();
      });
      row.append(grip, eye, type, length, color, width, source, offset, remove);
      bindRowDrag(row, grip, line.id);
      list.appendChild(row);
    });
    const full = draft.lines.length >= prefs().MAX_LINES;
    const limit = root.querySelector('[data-ma-limit]');
    if (limit) limit.hidden = !full;
    root.querySelectorAll('[data-ma-add]').forEach((button) => { button.disabled = full; });
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-legend[data-pane="price"]').forEach((legend) => {
      const slotId = slotOf({ slotId: legend.getAttribute('data-context') });
      const live = session && session.isOpen() && session.slot() === slotId ? session.draft() : null;
      const pref = live || prefs().load(slotId);
      let item = legend.querySelector('[data-legend="ma"]');
      if (!pref.enabled) {
        if (item) item.remove();
        return;
      }
      if (!item) {
        item = document.createElement('div');
        item.className = 'legend-item';
        item.dataset.legend = 'ma';
        item.innerHTML = '<span class="legend-name"></span>'
          + '<button type="button" class="legend-btn legend-eye" title="Hide moving averages">👁</button>'
          + '<button type="button" class="legend-btn legend-gear" title="Moving average settings">⚙️</button>';
        item.querySelector('.legend-eye').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onLegendEye(slotId);
        });
        item.querySelector('.legend-gear').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openSettings(slotId, ev.currentTarget);
        });
        legend.appendChild(item);
      }
      const text = summary(pref.lines.filter((line) => line.enabled));
      item.querySelector('.legend-name').textContent = text ? ('MA ' + text) : 'MA';
      item.classList.toggle('legend-item--hidden', pref.visible === false);
      item.querySelector('.legend-eye').classList.toggle('legend-btn--off', pref.visible === false);
    });
    if (typeof LegendCollapse !== 'undefined' && LegendCollapse.refreshAll) LegendCollapse.refreshAll();
  }

  function usableViewport() {
    const chrome = document.getElementById('app-chrome');
    const chromeBottom = chrome ? chrome.getBoundingClientRect().bottom : 0;
    const top = Math.max(8, chromeBottom + 8);
    return {
      left: 8,
      top,
      width: Math.max(120, window.innerWidth - 16),
      height: Math.max(120, window.innerHeight - top - 8),
    };
  }

  function placeDialog(root, remembered) {
    const pos = MAInteraction.placeDialog({
      width: root.offsetWidth || 420,
      height: root.offsetHeight || 280,
    }, usableViewport(), remembered);
    root.style.position = 'fixed';
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    root.style.left = pos.left + 'px';
    root.style.top = pos.top + 'px';
    return pos;
  }

  function openSettings(slotId, anchor) {
    const root = menu();
    const fromLegend = anchor && anchor.classList && anchor.classList.contains('legend-gear');
    if (fromLegend && root && !root.hidden && ensureSession().isOpen()) {
      cancel();
      return;
    }
    const id = slotOf({ slotId });
    ensureSession().openSlot(id, prefs().load(id));
    if (!root) return;
    root.hidden = false;
    // Register the gear as the anchor and close other indicator menus.
    // Then discard that menu's above-the-gear placement. A gear in the
    // chart corner or the top toolbar opens this dialog off the viewport.
    if (global.FloatingMenu && FloatingMenu.open && anchor) FloatingMenu.open(root, anchor);
    placeDialog(root, rememberedPos);
    if (global.FloatingMenu && FloatingMenu.initDrag) FloatingMenu.initDrag(root);
    render();
    placeDialog(root, rememberedPos);
  }

  function finishClose() {
    const root = menu();
    if (root) root.hidden = true;
    syncLegend();
  }

  function showInvalid() {
    const note = menu() && menu().querySelector('[data-ma-error]');
    if (note) note.hidden = false;
  }

  function confirm() {
    if (!ensureSession().confirm()) {
      showInvalid();
      return false;
    }
    finishClose();
    return true;
  }

  function cancel() {
    ensureSession().cancel();
    finishClose();
  }

  // Empty chart click is OK: the pending edit is already in the draft.
  // confirm() drops that timer, saves the draft, and paints it.
  async function onOutsideClose() {
    if (!ensureSession().isOpen()) return;
    if (confirm()) return;
    const root = menu();
    if (root) setTimeout(() => { root.hidden = false; }, 0);
  }

  function bind() {
    const root = menu();
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.querySelectorAll('[data-ma-add]').forEach((button) => {
      button.addEventListener('click', () => {
        ensureSession().edit((draft) => {
          const next = prefs().add(draft.lines, button.getAttribute('data-ma-add'));
          if (!next) return;
          draft.lines = next;
          draft.enabled = true;
        });
        render();
      });
    });
    const ok = root.querySelector('[data-ma-ok]');
    if (ok) ok.addEventListener('click', confirm);
    root.querySelector('[data-ma-save-default]')?.addEventListener('click', () => {
      const draft = ensureSession().draft && ensureSession().draft();
      if (!draft) return;
      prefs().saveDefault(draft);
      const apply = root.querySelector('[data-ma-default]');
      if (apply) apply.disabled = !prefs().loadDefault();
    });
    root.querySelector('[data-ma-default]')?.addEventListener('click', () => {
      const saved = prefs().loadDefault();
      if (!saved) return;
      const id = ensureSession().slot();
      const next = prefs().save(id, {
        enabled: saved.enabled,
        visible: saved.visible,
        lines: saved.lines,
      });
      ensureSession().openSlot(id, next);
      render();
      paint(id, next).catch(() => {});
      syncLegend();
    });
    const applyDefault = root.querySelector('[data-ma-default]');
    if (applyDefault) applyDefault.disabled = !prefs().loadDefault();
    root.querySelector('[data-ma-cancel]')?.addEventListener('click', cancel);
    root.querySelector('[data-ma-dismiss]')?.addEventListener('click', () => { void onOutsideClose(); });
    document.addEventListener('mouseup', () => {
      if (!root || root.hidden || !root._dragBound) return;
      const rect = root.getBoundingClientRect();
      rememberedPos = { left: rect.left, top: rect.top };
    });
    window.addEventListener('resize', () => {
      if (!root || root.hidden) return;
      const rect = root.getBoundingClientRect();
      rememberedPos = placeDialog(root, { left: rect.left, top: rect.top });
    });
  }

  function onChart(state) {
    const slotId = slotOf(state);
    if (ensureSession().isOpen() && ensureSession().slot() === slotId) return;
    paint(slotId, prefs().load(slotId)).catch(() => {});
    syncLegend();
  }

  function onLegendEye(slotId) {
    const id = slotOf({ slotId });
    const pref = prefs().load(id);
    if (!pref.enabled) return;
    pref.visible = pref.visible === false;
    prefs().save(id, pref);
    if (ensureSession().isOpen() && ensureSession().slot() === id) {
      ensureSession().edit((draft) => { draft.visible = pref.visible; });
    }
    paint(id, pref);
    syncLegend();
  }

  function onEye(slotId, checked) {
    const id = slotOf({ slotId });
    if (checked && !prefs().hasSlot(id)) prefs().seedFromDefault(id);
    const pref = prefs().load(id);
    pref.enabled = !!checked;
    prefs().save(id, pref);
    paint(id, pref);
    syncLegend();
  }

  const MAController = { onChart, openSettings, onEye, bind, confirm, cancel, onOutsideClose, syncLegend };
  global.MAController = MAController;
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !ensureSession().isOpen()) return;
      ev.preventDefault();
      void onOutsideClose();
    });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { bind(); syncLegend(); });
    } else {
      bind();
      syncLegend();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
