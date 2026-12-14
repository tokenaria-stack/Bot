/**
 * Weekend Range chart paint and settings menu.
 * Keep refetches ranges. Color and transparency reuse the last payload.
 */
(function (global) {
  'use strict';

  const requestToken = new Map();
  const VIS_KEYS = ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'];

  function prefs() { return global.WeekendPrefs; }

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

  function styleOf(pref) {
    return {
      border: (pref && pref.border) || '#0000FF',
      fill: (pref && pref.fill) || '#0000FF',
      transparency: pref && Number.isFinite(Number(pref.transparency)) ? Number(pref.transparency) : 80,
    };
  }

  function clearWeekend(slotId) {
    if (global.ChartAdapter && ChartAdapter.setWeekend) ChartAdapter.setWeekend(slotId, null);
  }

  function applyDrawing(slotId, body, pref) {
    const ranges = body && body.ranges;
    if (!ranges || !ranges.length || !global.ChartAdapter || !ChartAdapter.setWeekend) return;
    ChartAdapter.setWeekend(slotId, { ranges, style: styleOf(pref) });
  }

  async function paint(slotId, pref) {
    const token = bump(slotId);
    const tf = timeframe(slotId);
    if (!pref || !prefs().visibleOnChart(pref, tf)) {
      clearWeekend(slotId);
      return null;
    }
    if (!global.API || !API.fetchWeekend) {
      clearWeekend(slotId);
      return null;
    }
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const body = await API.fetchWeekend({
      tf,
      keep: String(pref.keep || 50),
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
    });
    if (requestToken.get(slotId) !== token) return null;
    if (timeframe(slotId) !== tf) return null;
    const view = draft && draftSlot === slotId ? draft : pref;
    if (!prefs().visibleOnChart(view, timeframe(slotId))) {
      clearWeekend(slotId);
      lastBody = body;
      return body;
    }
    lastBody = body;
    lastKeep = view && view.keep;
    applyDrawing(slotId, body, view);
    return body;
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.chart-legend[data-pane="price"]').forEach((legend) => {
      const slotId = slotOf({ slotId: legend.getAttribute('data-context') });
      const pref = prefs().load(slotId);
      let item = legend.querySelector('[data-legend="weekend"]');
      if (!pref.enabled) {
        if (item) item.remove();
        return;
      }
      if (!item) {
        item = document.createElement('div');
        item.className = 'legend-item';
        item.dataset.legend = 'weekend';
        item.innerHTML = '<span class="legend-name">Weekend</span>'
          + '<button type="button" class="legend-btn legend-eye" title="Hide Weekend Range">👁</button>'
          + '<button type="button" class="legend-btn legend-gear" title="Weekend Range settings">⚙️</button>';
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
  let lastKeep = null;
  let place = null;

  function menu() { return document.getElementById('weekend-settings'); }

  function dropTimer() {
    if (timer) clearTimeout(timer);
    timer = 0;
  }

  function showError(text) {
    const note = menu() && menu().querySelector('[data-weekend-error]');
    if (!note) return;
    note.hidden = !text;
    if (text) note.textContent = text;
  }

  function readDraftFromForm() {
    const root = menu();
    if (!root || !draft) return null;
    const keep = Math.round(Number(root.querySelector('[data-weekend-keep]').value));
    const transparency = Math.round(Number(root.querySelector('[data-weekend-transparency]').value));
    if (!(keep >= 1 && keep <= 200)) return 'Number of weekends must be from 1 to 200.';
    if (!(transparency >= 0 && transparency <= 100)) return 'Transparency must be from 0 to 100.';
    draft.keep = keep;
    draft.transparency = transparency;
    draft.border = root.querySelector('[data-weekend-border]').value;
    draft.fill = root.querySelector('[data-weekend-fill]').value;
    for (let i = 0; i < VIS_KEYS.length; i += 1) {
      const key = VIS_KEYS[i];
      const min = Math.round(Number(root.querySelector('[data-weekend-min="' + key + '"]').value));
      const max = Math.round(Number(root.querySelector('[data-weekend-max="' + key + '"]').value));
      if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Visibility bounds must be numbers.';
      draft.visibility[key] = {
        on: root.querySelector('[data-weekend-vis="' + key + '"]').checked,
        min,
        max,
      };
    }
    return '';
  }

  function fillForm() {
    const root = menu();
    if (!root || !draft) return;
    root.querySelector('[data-weekend-keep]').value = String(draft.keep);
    root.querySelector('[data-weekend-border]').value = draft.border;
    root.querySelector('[data-weekend-fill]').value = draft.fill;
    root.querySelector('[data-weekend-transparency]').value = String(draft.transparency);
    VIS_KEYS.forEach((key) => {
      const row = draft.visibility[key];
      root.querySelector('[data-weekend-vis="' + key + '"]').checked = row.on !== false;
      root.querySelector('[data-weekend-min="' + key + '"]').value = String(row.min);
      root.querySelector('[data-weekend-max="' + key + '"]').value = String(row.max);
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

  function scheduleKeep() {
    dropTimer();
    timer = setTimeout(() => {
      timer = 0;
      if (!draft) return;
      paint(draftSlot, draft).then((body) => { lastBody = body || lastBody; });
    }, 200);
  }

  function applyStyleNow() {
    const error = readDraftFromForm();
    if (error) {
      showError(error);
      return;
    }
    showError('');
    dropTimer();
    if (!prefs().visibleOnChart(draft, timeframe(draftSlot))) {
      clearWeekend(draftSlot);
      return;
    }
    applyDrawing(draftSlot, lastBody, draft);
  }

  function onInputs() {
    const error = readDraftFromForm();
    if (error) {
      showError(error);
      return;
    }
    showError('');
    if (!saved || draft.keep !== saved.keep) scheduleKeep();
    else dropTimer();
    if (!prefs().visibleOnChart(draft, timeframe(draftSlot))) {
      clearWeekend(draftSlot);
      return;
    }
    applyDrawing(draftSlot, lastBody, draft);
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
      const gear = document.querySelector('[data-legend="weekend"] .legend-gear');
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
    if (lastKeep !== saved.keep) paint(draftSlot, saved);
    else if (!lastBody) paint(draftSlot, saved);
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
    if (lastKeep !== restore.keep) paint(draftSlot, restore);
    else if (!lastBody) paint(draftSlot, restore);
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
    root.querySelectorAll('[data-weekend-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll('[data-weekend-tab]').forEach((tab) => tab.classList.toggle('is-on', tab === button));
        root.querySelectorAll('[data-weekend-page]').forEach((page) => {
          page.hidden = page.getAttribute('data-weekend-page') !== button.getAttribute('data-weekend-tab');
        });
      });
    });
    root.querySelector('[data-weekend-ok]').addEventListener('click', confirm);
    root.querySelector('[data-weekend-cancel]').addEventListener('click', cancel);
    root.querySelector('[data-weekend-close]').addEventListener('click', () => { void onOutsideClose(); });
    root.querySelector('[data-weekend-defaults]').addEventListener('click', () => {
      if (!draft) return;
      const next = prefs().defaults(draftSlot);
      next.enabled = draft.enabled;
      next.visible = draft.visible;
      const keepChanged = next.keep !== (saved && saved.keep);
      draft = next;
      fillForm();
      if (keepChanged) scheduleKeep();
      else applyStyleNow();
    });
    root.querySelector('[data-weekend-page="inputs"]').addEventListener('input', onInputs);
    root.querySelector('[data-weekend-page="visibility"]').addEventListener('input', applyStyleNow);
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

  const WeekendController = { onChart, onEye, onLegendEye, openSettings, onOutsideClose, syncLegend, confirm, cancel };
  global.WeekendController = WeekendController;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncLegend);
    else syncLegend();
  }
})(typeof window !== 'undefined' ? window : globalThis);
