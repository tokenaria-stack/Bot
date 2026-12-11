/**
 * Moving-average label, dialog, and chart apply.
 * Math stays on the server. This file only edits a draft and paints returned points.
 */
(function (global) {
  'use strict';

  let session = null;
  let promptWait = null;
  let rememberedPos = null;
  let openLineId = '';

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

  function bump(slotId) {
    const next = (requestToken.get(slotId) || 0) + 1;
    requestToken.set(slotId, next);
    return next;
  }

  function clearSeries(slotId) {
    if (global.ChartAdapter && ChartAdapter.setMovingAverages) ChartAdapter.setMovingAverages(slotId, []);
  }

  async function paint(slotId, pref) {
    const token = bump(slotId);
    const tf = timeframe(slotId);
    if (!pref || !pref.enabled || pref.visible === false) {
      clearSeries(slotId);
      return;
    }
    const active = (pref.lines || []).filter((line) => line.enabled);
    if (!active.length || !global.API || !API.fetchMA) {
      clearSeries(slotId);
      return;
    }
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const body = await API.fetchMA({
      tf,
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
      lines: JSON.stringify(pref.lines.map((line) => ({
        id: line.id, type: line.type, length: line.length, source: 'close', offset: 0,
        color: line.color, width: line.width, style: line.style, enabled: line.enabled,
      }))),
    });
    if (requestToken.get(slotId) !== token) return;
    if (timeframe(slotId) !== tf) return;
    const current = prefs().load(slotId);
    if (!current.enabled || current.visible === false) return;
    if (global.ChartAdapter && ChartAdapter.setMovingAverages) {
      ChartAdapter.setMovingAverages(slotId, body && body.lines ? body.lines : []);
    }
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

  function lineDetails(line) {
    const box = document.createElement('div');
    box.className = 'ma-detail';
    const source = document.createElement('select');
    source.title = 'Source';
    ['close', 'open', 'high', 'low'].forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name[0].toUpperCase() + name.slice(1);
      if (line.source === name) opt.selected = true;
      source.appendChild(opt);
    });
    source.addEventListener('change', () => patchLine(line.id, (hit) => { hit.source = source.value; }));
    const offset = document.createElement('input');
    offset.type = 'number';
    offset.min = '-500';
    offset.max = '500';
    offset.value = String(line.offset || 0);
    offset.title = 'Offset';
    offset.addEventListener('change', () => {
      const next = Math.max(-500, Math.min(500, Math.round(Number(offset.value) || 0)));
      offset.value = String(next);
      patchLine(line.id, (hit) => { hit.offset = next; });
    });
    const color = document.createElement('input');
    color.type = 'color';
    color.value = line.color || '#2962FF';
    color.title = 'Color';
    color.addEventListener('input', () => patchLine(line.id, (hit) => { hit.color = color.value; }));
    const width = document.createElement('select');
    width.title = 'Width';
    [1, 2, 3, 4].forEach((n) => {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = String(n);
      if (Number(line.width) === n) opt.selected = true;
      width.appendChild(opt);
    });
    width.addEventListener('change', () => patchLine(line.id, (hit) => { hit.width = Number(width.value); }));
    const style = document.createElement('select');
    style.title = 'Style';
    ['solid', 'dashed', 'dotted'].forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name === 'solid' ? '━' : (name === 'dashed' ? '┄' : '┈');
      if ((line.style || 'solid') === name) opt.selected = true;
      style.appendChild(opt);
    });
    style.addEventListener('change', () => {
      patchLine(line.id, (hit) => { hit.style = style.value; });
      render();
    });
    box.append(source, offset, color, width, style);
    return box;
  }

  function render() {
    const root = menu();
    const draft = ensureSession().draft();
    if (!root || !draft) return;
    const list = root.querySelector('[data-ma-list]');
    list.replaceChildren();
    draft.lines.forEach((line) => {
      const block = document.createElement('div');
      const row = document.createElement('div');
      row.className = 'ma-row';
      const eye = document.createElement('input');
      eye.type = 'checkbox';
      eye.checked = !!line.enabled;
      eye.title = 'Show line';
      eye.addEventListener('change', () => {
        ensureSession().edit((next) => {
          const hit = next.lines.find((item) => item.id === line.id);
          if (hit) hit.enabled = eye.checked;
        });
      });
      const label = document.createElement('span');
      label.className = 'ma-type';
      label.textContent = line.type === 'sma' ? 'SMA' : 'EMA';
      const length = document.createElement('input');
      length.type = 'number';
      length.min = '1';
      length.value = String(line.length);
      length.title = 'Length';
      length.addEventListener('input', () => {
        const next = Math.round(Number(length.value));
        ensureSession().edit((draftLines) => {
          const hit = draftLines.lines.find((item) => item.id === line.id);
          if (hit) hit.length = Number.isFinite(next) ? next : 0;
        });
        const note = root.querySelector('[data-ma-error]');
        if (note) note.hidden = MAInteraction.valid(ensureSession().draft());
      });
      const mark = document.createElement('i');
      mark.className = 'ma-mark ma-mark--' + (line.style || 'solid');
      mark.style.color = line.color;
      const gear = document.createElement('button');
      gear.type = 'button';
      gear.className = 'ma-icon';
      gear.textContent = '⚙';
      gear.title = 'Line settings';
      gear.addEventListener('click', () => {
        openLineId = openLineId === line.id ? '' : line.id;
        render();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ma-icon';
      remove.textContent = '×';
      remove.title = 'Remove';
      remove.addEventListener('click', () => {
        if (openLineId === line.id) openLineId = '';
        ensureSession().edit((next) => {
          next.lines = prefs().remove(next.lines, line.id);
        });
        render();
      });
      row.append(eye, label, length, mark, gear, remove);
      block.appendChild(row);
      if (openLineId === line.id) block.appendChild(lineDetails(line));
      list.appendChild(block);
    });
    const full = draft.lines.length >= prefs().MAX_LINES;
    const limit = root.querySelector('[data-ma-limit]');
    if (limit) limit.hidden = !full;
    root.querySelectorAll('[data-ma-add]').forEach((button) => { button.disabled = full; });
  }

  function hidePrompt() {
    const box = menu() && menu().querySelector('[data-ma-prompt]');
    if (box) box.hidden = true;
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-legend[data-pane="price"]').forEach((legend) => {
      const slotId = slotOf({ slotId: legend.getAttribute('data-context') });
      const pref = prefs().load(slotId);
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
          + '<button type="button" class="legend-btn legend-gear" title="Moving average settings">⚙</button>';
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
      width: root.offsetWidth || 340,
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
    const id = slotOf({ slotId });
    ensureSession().openSlot(id, prefs().load(id));
    const root = menu();
    if (!root) return;
    hidePrompt();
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
    hidePrompt();
    const root = menu();
    if (root) root.hidden = true;
    syncLegend();
  }

  function confirm() {
    if (!ensureSession().confirm()) return;
    finishClose();
  }

  function cancel() {
    ensureSession().cancel();
    finishClose();
  }

  function ask() {
    const root = menu();
    const box = root && root.querySelector('[data-ma-prompt]');
    if (!box) return Promise.resolve('discard');
    box.hidden = false;
    return new Promise((resolve) => { promptWait = resolve; });
  }

  async function onOutsideClose() {
    const choice = ensureSession().requestClose();
    if (choice === 'close') {
      finishClose();
      return;
    }
    const answer = await ask();
    if (answer === 'apply') {
      if (!ensureSession().applyAndClose()) return;
    } else if (answer === 'discard') {
      ensureSession().discard();
    } else {
      ensureSession().continueEditing();
      const root = menu();
      if (root) setTimeout(() => { root.hidden = false; }, 0);
      hidePrompt();
      return;
    }
    finishClose();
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
    root.querySelector('[data-ma-apply-close]')?.addEventListener('click', () => {
      if (promptWait) promptWait('apply');
      promptWait = null;
    });
    root.querySelector('[data-ma-discard]')?.addEventListener('click', () => {
      if (promptWait) promptWait('discard');
      promptWait = null;
    });
    root.querySelector('[data-ma-continue]')?.addEventListener('click', () => {
      if (promptWait) promptWait('continue');
      promptWait = null;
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
