/**
 * Bollinger chart paint. Settings menu is a later phase.
 * The gear is present and does not open a dialog yet.
 */
(function (global) {
  'use strict';

  const requestToken = new Map();

  function prefs() { return global.BBPrefs; }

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

  function bump(slotId) {
    const next = (requestToken.get(slotId) || 0) + 1;
    requestToken.set(slotId, next);
    return next;
  }

  function clearBand(slotId) {
    if (global.ChartAdapter && ChartAdapter.setBollinger) ChartAdapter.setBollinger(slotId, null);
  }

  async function paint(slotId, pref) {
    const token = bump(slotId);
    const tf = timeframe(slotId);
    if (!pref || !prefs().visibleOnChart(pref, tf)) {
      clearBand(slotId);
      return;
    }
    if (!global.API || !API.fetchBB) {
      clearBand(slotId);
      return;
    }
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const body = await API.fetchBB({
      tf,
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
      basis: pref.basis,
      length: String(pref.length),
      mult: String(pref.mult),
      source: pref.source,
      offset: String(pref.offset || 0),
    });
    if (requestToken.get(slotId) !== token) return;
    if (timeframe(slotId) !== tf) return;
    const stored = prefs().load(slotId);
    if (!stored.enabled) return;
    const view = draft && draftSlot === slotId ? draft : pref;
    if (!prefs().visibleOnChart(view, tf)) return;
    lastBody = body;
    applyDrawing(slotId, body, view);
    return body;
  }

  function applyDrawing(slotId, body, pref) {
    const upper = body && body.upper;
    if (!upper || !upper.length || !global.ChartAdapter || !ChartAdapter.setBollinger) return;
    ChartAdapter.setBollinger(slotId, {
      basis: body.basis || [],
      upper,
      lower: body.lower || [],
      style: pref && pref.plots,
    });
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-legend[data-pane="price"]').forEach((legend) => {
      const slotId = slotOf({ slotId: legend.getAttribute('data-context') });
      const pref = prefs().load(slotId);
      let item = legend.querySelector('[data-legend="bb"]');
      if (!pref.enabled) {
        if (item) item.remove();
        return;
      }
      if (!item) {
        item = document.createElement('div');
        item.className = 'legend-item';
        item.dataset.legend = 'bb';
        item.innerHTML = '<span class="legend-name">BB</span>'
          + '<button type="button" class="legend-btn legend-eye" title="Hide Bollinger Bands">👁</button>'
          + '<button type="button" class="legend-btn legend-gear" title="Bollinger Bands settings">⚙️</button>';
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
      item.classList.toggle('legend-item--hidden', pref.visible === false);
      item.querySelector('.legend-eye').classList.toggle('legend-btn--off', pref.visible === false);
    });
    if (typeof LegendCollapse !== 'undefined' && LegendCollapse.refreshAll) LegendCollapse.refreshAll();
  }

  function onChart(state) {
    const slotId = slotOf(state);
    const live = draft && draftSlot === slotId ? draft : prefs().load(slotId);
    paint(slotId, live).catch(() => {});
    syncLegend();
  }

  function onLegendEye(slotId) {
    const id = slotOf({ slotId });
    const pref = prefs().load(id);
    if (!pref.enabled) return;
    pref.visible = pref.visible === false;
    prefs().save(id, pref);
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

  let draft = null;
  let draftSlot = 'primary';
  let saved = null;
  let timer = 0;
  let lastBody = null;
  let place = null;

  function menu() { return document.getElementById('bb-settings'); }

  function dropTimer() {
    if (timer) clearTimeout(timer);
    timer = 0;
  }

  function inputsChanged(a, b) {
    return !a || !b || a.basis !== b.basis || a.length !== b.length || a.mult !== b.mult
      || a.source !== b.source || a.offset !== b.offset;
  }

  function schedule() {
    dropTimer();
    timer = setTimeout(() => {
      timer = 0;
      if (!draft) return;
      if (inputsChanged(draft, saved)) paint(draftSlot, draft).then((body) => { lastBody = body || lastBody; });
      else applyDrawing(draftSlot, lastBody, draft);
    }, 200);
  }

  function showError(text) {
    const note = menu() && menu().querySelector('[data-bb-error]');
    if (!note) return;
    note.hidden = !text;
    if (text) note.textContent = text;
  }

  function readDraftFromForm() {
    const root = menu();
    if (!root || !draft) return null;
    const length = Math.round(Number(root.querySelector('[data-bb-length]').value));
    const mult = Number(root.querySelector('[data-bb-mult]').value);
    const offset = Math.round(Number(root.querySelector('[data-bb-offset]').value));
    if (!(length >= 1)) return 'Length must be at least 1.';
    if (!(mult >= 0.001 && mult <= 50)) return 'StdDev must be from 0.001 to 50.';
    if (!(offset >= -500 && offset <= 500)) return 'Offset must be from -500 to 500.';
    draft.length = length;
    draft.mult = mult;
    draft.offset = offset;
    draft.basis = root.querySelector('[data-bb-basis]').value === 'ema' ? 'ema' : 'sma';
    draft.source = root.querySelector('[data-bb-source]').value;
    ['basis', 'upper', 'lower'].forEach((name) => {
      draft.plots[name].show = root.querySelector('[data-bb-show="' + name + '"]').checked;
      draft.plots[name].color = root.querySelector('[data-bb-color="' + name + '"]').value;
      draft.plots[name].style = root.querySelector('[data-bb-line="' + name + '"]').value;
    });
    draft.plots.background.show = root.querySelector('[data-bb-show="background"]').checked;
    draft.plots.background.color = root.querySelector('[data-bb-color="background"]').value;
    ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'].forEach((key) => {
      const on = root.querySelector('[data-bb-vis="' + key + '"]');
      const min = root.querySelector('[data-bb-min="' + key + '"]');
      const max = root.querySelector('[data-bb-max="' + key + '"]');
      draft.visibility[key] = {
        on: on.checked,
        min: Math.round(Number(min.value)),
        max: Math.round(Number(max.value)),
      };
    });
    return '';
  }

  function fillForm() {
    const root = menu();
    if (!root || !draft) return;
    root.querySelector('[data-bb-length]').value = String(draft.length);
    root.querySelector('[data-bb-mult]').value = String(draft.mult);
    root.querySelector('[data-bb-offset]').value = String(draft.offset);
    root.querySelector('[data-bb-basis]').value = draft.basis;
    root.querySelector('[data-bb-source]').value = draft.source;
    ['basis', 'upper', 'lower'].forEach((name) => {
      root.querySelector('[data-bb-show="' + name + '"]').checked = draft.plots[name].show !== false;
      root.querySelector('[data-bb-color="' + name + '"]').value = draft.plots[name].color;
      root.querySelector('[data-bb-line="' + name + '"]').value = draft.plots[name].style || 'solid';
    });
    root.querySelector('[data-bb-show="background"]').checked = draft.plots.background.show !== false;
    root.querySelector('[data-bb-color="background"]').value = hexOf(draft.plots.background.color);
    ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'].forEach((key) => {
      const row = draft.visibility[key];
      root.querySelector('[data-bb-vis="' + key + '"]').checked = row.on !== false;
      root.querySelector('[data-bb-min="' + key + '"]').value = String(row.min);
      root.querySelector('[data-bb-max="' + key + '"]').value = String(row.max);
    });
  }

  function hexOf(color) {
    if (typeof color === 'string' && color[0] === '#' && color.length >= 7) return color.slice(0, 7);
    return '#2196f3';
  }

  function usableViewport() {
    const chrome = document.getElementById('app-chrome');
    const top = Math.max(8, (chrome ? chrome.getBoundingClientRect().bottom : 0) + 8);
    return { left: 8, top, width: Math.max(120, window.innerWidth - 16), height: Math.max(120, window.innerHeight - top - 8) };
  }

  function placeDialog(root) {
    const box = { width: root.offsetWidth || 320, height: root.offsetHeight || 360 };
    const view = usableViewport();
    const width = Math.min(box.width, view.width);
    const height = Math.min(box.height, view.height);
    let left = place ? place.left : view.left + (view.width - width) / 2;
    let top = place ? place.top : view.top + (view.height - height) / 2;
    left = Math.max(view.left, Math.min(left, view.left + view.width - width));
    top = Math.max(view.top, Math.min(top, view.top + view.height - height));
    root.style.position = 'fixed';
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    root.style.left = left + 'px';
    root.style.top = top + 'px';
    return { left, top };
  }

  function openSettings(slotId, anchor) {
    const root = menu();
    if (!root) return;
    const fromLegend = anchor && anchor.classList && anchor.classList.contains('legend-gear');
    if (fromLegend && !root.hidden) {
      void onOutsideClose();
      return;
    }
    draftSlot = slotOf({ slotId });
    saved = prefs().load(draftSlot);
    draft = JSON.parse(JSON.stringify(saved));
    root.hidden = false;
    fillForm();
    showError('');
    if (global.FloatingMenu && FloatingMenu.open) {
      const gear = document.querySelector('[data-legend="bb"] .legend-gear');
      if (gear) FloatingMenu.open(root, gear);
    }
    placeDialog(root);
    if (global.FloatingMenu && FloatingMenu.initDrag) FloatingMenu.initDrag(root);
    placeDialog(root);
  }

  function confirm() {
    const error = readDraftFromForm();
    if (error) {
      showError(error);
      return false;
    }
    showError('');
    dropTimer();
    saved = prefs().save(draftSlot, draft);
    draft = null;
    paint(draftSlot, saved);
    const root = menu();
    if (root) root.hidden = true;
    syncLegend();
    return true;
  }

  function cancel() {
    dropTimer();
    const restore = saved || prefs().load(draftSlot);
    draft = null;
    paint(draftSlot, restore);
    const root = menu();
    if (root) root.hidden = true;
    syncLegend();
  }

  async function onOutsideClose() {
    if (!draft) return;
    if (confirm()) return;
    const root = menu();
    if (root) setTimeout(() => { root.hidden = false; }, 0);
  }

  function bind() {
    const root = menu();
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.querySelectorAll('[data-bb-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll('[data-bb-tab]').forEach((tab) => tab.classList.toggle('is-on', tab === button));
        root.querySelectorAll('[data-bb-page]').forEach((page) => {
          page.hidden = page.getAttribute('data-bb-page') !== button.getAttribute('data-bb-tab');
        });
      });
    });
    root.querySelector('[data-bb-ok]').addEventListener('click', confirm);
    root.querySelector('[data-bb-cancel]').addEventListener('click', cancel);
    root.querySelector('[data-bb-close]').addEventListener('click', () => { void onOutsideClose(); });
    root.querySelector('[data-bb-defaults]').addEventListener('click', () => {
      if (!draft) return;
      const next = prefs().defaults(draftSlot);
      next.enabled = draft.enabled;
      next.visible = draft.visible;
      draft = next;
      fillForm();
      schedule();
    });
    root.querySelector('[data-bb-page="inputs"]').addEventListener('input', () => {
      if (readDraftFromForm()) return;
      schedule();
    });
    root.querySelector('[data-bb-page="style"]').addEventListener('input', () => {
      if (readDraftFromForm()) return;
      dropTimer();
      applyDrawing(draftSlot, lastBody, draft);
    });
    root.querySelector('[data-bb-page="visibility"]').addEventListener('input', () => {
      if (readDraftFromForm()) return;
      schedule();
    });
    document.addEventListener('mouseup', () => {
      if (!root || root.hidden) return;
      const rect = root.getBoundingClientRect();
      place = { left: rect.left, top: rect.top };
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !draft) return;
      ev.preventDefault();
      void onOutsideClose();
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  }

  const BBController = { onChart, onEye, onLegendEye, openSettings, onOutsideClose, syncLegend };
  global.BBController = BBController;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncLegend);
    } else {
      syncLegend();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
