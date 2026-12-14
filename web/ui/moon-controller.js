/**
 * Moon Phases chart paint and settings menu.
 * Color, marker, and background edits reuse the last calculation.
 */
(function (global) {
  'use strict';

  const requestToken = new Map();
  const VIS_KEYS = ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'];

  function prefs() { return global.MoonPrefs; }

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

  function clearMoon(slotId) {
    if (global.ChartAdapter && ChartAdapter.setMoon) ChartAdapter.setMoon(slotId, null);
  }

  function applyDrawing(slotId, body, pref) {
    const bars = body && body.bars;
    if (!bars || !bars.length || !global.ChartAdapter || !ChartAdapter.setMoon) return;
    ChartAdapter.setMoon(slotId, {
      bars,
      events: body.events || [],
      style: pref,
    });
  }

  async function paint(slotId, pref) {
    const token = bump(slotId);
    const tf = timeframe(slotId);
    if (!pref || !prefs().visibleOnChart(pref, tf)) {
      clearMoon(slotId);
      return null;
    }
    if (!global.API || !API.fetchMoon) {
      clearMoon(slotId);
      return null;
    }
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const body = await API.fetchMoon({
      tf,
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
    });
    if (requestToken.get(slotId) !== token) return null;
    if (timeframe(slotId) !== tf) return null;
    const view = draft && draftSlot === slotId ? draft : pref;
    if (!prefs().visibleOnChart(view, timeframe(slotId))) {
      clearMoon(slotId);
      return body;
    }
    if (body && body.unsupported) {
      clearMoon(slotId);
      lastBody = body;
      return body;
    }
    lastBody = body;
    applyDrawing(slotId, body, view);
    return body;
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-legend[data-pane="price"]').forEach((legend) => {
      const slotId = slotOf({ slotId: legend.getAttribute('data-context') });
      const pref = prefs().load(slotId);
      let item = legend.querySelector('[data-legend="moon"]');
      if (!pref.enabled) {
        if (item) item.remove();
        return;
      }
      if (!item) {
        item = document.createElement('div');
        item.className = 'legend-item';
        item.dataset.legend = 'moon';
        item.innerHTML = '<span class="legend-name">Moon</span>'
          + '<button type="button" class="legend-btn legend-eye" title="Hide Moon Phases">👁</button>'
          + '<button type="button" class="legend-btn legend-gear" title="Moon Phases settings">⚙️</button>';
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

  function menu() { return document.getElementById('moon-settings'); }

  function dropTimer() {
    if (timer) clearTimeout(timer);
    timer = 0;
  }

  function showError(text) {
    const note = menu() && menu().querySelector('[data-moon-error]');
    if (!note) return;
    note.hidden = !text;
    if (text) note.textContent = text;
  }

  function syncColorInputs(name, value) {
    const root = menu();
    if (!root) return;
    root.querySelectorAll('[data-moon-color="' + name + '"]').forEach((input) => {
      input.value = value;
    });
  }

  function readDraftFromForm() {
    const root = menu();
    if (!root || !draft) return null;
    draft.waxing = root.querySelector('[data-moon-page="inputs"] [data-moon-color="waxing"]').value;
    draft.waning = root.querySelector('[data-moon-page="inputs"] [data-moon-color="waning"]').value;
    draft.newMoon.show = root.querySelector('[data-moon-show="new"]').checked;
    draft.newMoon.position = root.querySelector('[data-moon-pos="new"]').value === 'below' ? 'below' : 'above';
    draft.fullMoon.show = root.querySelector('[data-moon-show="full"]').checked;
    draft.fullMoon.position = root.querySelector('[data-moon-pos="full"]').value === 'below' ? 'below' : 'above';
    draft.background = root.querySelector('[data-moon-show="background"]').checked;
    for (let i = 0; i < VIS_KEYS.length; i += 1) {
      const key = VIS_KEYS[i];
      const min = Math.round(Number(root.querySelector('[data-moon-min="' + key + '"]').value));
      const max = Math.round(Number(root.querySelector('[data-moon-max="' + key + '"]').value));
      if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Visibility bounds must be numbers.';
      draft.visibility[key] = {
        on: root.querySelector('[data-moon-vis="' + key + '"]').checked,
        min,
        max,
      };
    }
    syncColorInputs('waxing', draft.waxing);
    syncColorInputs('waning', draft.waning);
    return '';
  }

  function fillForm() {
    const root = menu();
    if (!root || !draft) return;
    syncColorInputs('waxing', draft.waxing);
    syncColorInputs('waning', draft.waning);
    root.querySelector('[data-moon-show="new"]').checked = draft.newMoon.show !== false;
    root.querySelector('[data-moon-pos="new"]').value = draft.newMoon.position === 'below' ? 'below' : 'above';
    root.querySelector('[data-moon-show="full"]').checked = draft.fullMoon.show !== false;
    root.querySelector('[data-moon-pos="full"]').value = draft.fullMoon.position === 'below' ? 'below' : 'above';
    root.querySelector('[data-moon-show="background"]').checked = draft.background !== false;
    VIS_KEYS.forEach((key) => {
      const row = draft.visibility[key];
      root.querySelector('[data-moon-vis="' + key + '"]').checked = row.on !== false;
      root.querySelector('[data-moon-min="' + key + '"]').value = String(row.min);
      root.querySelector('[data-moon-max="' + key + '"]').value = String(row.max);
    });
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
      const gear = document.querySelector('[data-legend="moon"] .legend-gear');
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
    const root = menu();
    if (root) root.hidden = true;
    if (lastBody && prefs().visibleOnChart(saved, timeframe(draftSlot))) applyDrawing(draftSlot, lastBody, saved);
    else paint(draftSlot, saved);
    syncLegend();
    return true;
  }

  function cancel() {
    dropTimer();
    const restore = saved || prefs().load(draftSlot);
    draft = null;
    const root = menu();
    if (root) root.hidden = true;
    if (lastBody && prefs().visibleOnChart(restore, timeframe(draftSlot))) applyDrawing(draftSlot, lastBody, restore);
    else paint(draftSlot, restore);
    syncLegend();
  }

  async function onOutsideClose() {
    if (!draft) return;
    if (confirm()) return;
    const root = menu();
    if (root) setTimeout(() => { root.hidden = false; }, 0);
  }

  function applyStyleNow(ev) {
    const target = ev && ev.target;
    if (target && target.getAttribute && target.getAttribute('data-moon-color')) {
      syncColorInputs(target.getAttribute('data-moon-color'), target.value);
    }
    const error = readDraftFromForm();
    if (error) {
      showError(error);
      return;
    }
    showError('');
    dropTimer();
    if (!prefs().visibleOnChart(draft, timeframe(draftSlot))) {
      clearMoon(draftSlot);
      return;
    }
    applyDrawing(draftSlot, lastBody, draft);
  }

  function bind() {
    const root = menu();
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.querySelectorAll('[data-moon-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll('[data-moon-tab]').forEach((tab) => tab.classList.toggle('is-on', tab === button));
        root.querySelectorAll('[data-moon-page]').forEach((page) => {
          page.hidden = page.getAttribute('data-moon-page') !== button.getAttribute('data-moon-tab');
        });
      });
    });
    root.querySelector('[data-moon-ok]').addEventListener('click', confirm);
    root.querySelector('[data-moon-cancel]').addEventListener('click', cancel);
    root.querySelector('[data-moon-close]').addEventListener('click', () => { void onOutsideClose(); });
    root.querySelector('[data-moon-defaults]').addEventListener('click', () => {
      if (!draft) return;
      const next = prefs().defaults(draftSlot);
      next.enabled = draft.enabled;
      next.visible = draft.visible;
      draft = next;
      fillForm();
      applyStyleNow();
    });
    root.querySelector('[data-moon-page="inputs"]').addEventListener('input', applyStyleNow);
    root.querySelector('[data-moon-page="style"]').addEventListener('input', applyStyleNow);
    root.querySelector('[data-moon-page="visibility"]').addEventListener('input', applyStyleNow);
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

  const MoonController = { onChart, onEye, onLegendEye, openSettings, onOutsideClose, syncLegend, confirm, cancel };
  global.MoonController = MoonController;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncLegend);
    else syncLegend();
  }
})(typeof window !== 'undefined' ? window : globalThis);
