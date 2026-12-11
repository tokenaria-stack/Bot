/**
 * Moon Phases chart paint. The settings menu is a later phase.
 * The gear is present and does not open a dialog yet.
 */
(function (global) {
  'use strict';

  const requestToken = new Map();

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

  async function paint(slotId, pref) {
    const token = bump(slotId);
    const tf = timeframe(slotId);
    if (!pref || !pref.enabled || pref.visible === false) {
      clearMoon(slotId);
      return;
    }
    if (!global.API || !API.fetchMoon) {
      clearMoon(slotId);
      return;
    }
    const window = (global.ChartAdapter && ChartAdapter.loadedCandleWindow)
      ? ChartAdapter.loadedCandleWindow(slotId) : null;
    const body = await API.fetchMoon({
      tf,
      limit: window && window.count > 0 ? String(window.count) : '',
      endTime: window && window.endMs > 0 ? String(window.endMs) : '',
    });
    if (requestToken.get(slotId) !== token) return;
    if (timeframe(slotId) !== tf) return;
    const stored = prefs().load(slotId);
    if (!stored.enabled || stored.visible === false) return;
    if (body && body.unsupported) {
      clearMoon(slotId);
      return;
    }
    if (global.ChartAdapter && ChartAdapter.setMoon) {
      ChartAdapter.setMoon(slotId, {
        bars: body && body.bars ? body.bars : [],
        events: body && body.events ? body.events : [],
      });
    }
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
          openSettings();
        });
        legend.appendChild(item);
      }
      item.classList.toggle('legend-item--hidden', pref.visible === false);
      item.querySelector('.legend-eye').classList.toggle('legend-btn--off', pref.visible === false);
    });
  }

  function onChart(state) {
    const slotId = slotOf(state);
    paint(slotId, prefs().load(slotId)).catch(() => {});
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

  function openSettings() {}

  const MoonController = { onChart, onEye, openSettings, syncLegend };
  global.MoonController = MoonController;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncLegend);
    else syncLegend();
  }
})(typeof window !== 'undefined' ? window : globalThis);
