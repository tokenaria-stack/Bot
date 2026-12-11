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
    if (!pref || !pref.enabled || pref.visible === false) {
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
    const current = prefs().load(slotId);
    if (!current.enabled || current.visible === false) return;
    if (global.ChartAdapter && ChartAdapter.setBollinger) {
      ChartAdapter.setBollinger(slotId, {
        basis: body && body.basis ? body.basis : [],
        upper: body && body.upper ? body.upper : [],
        lower: body && body.lower ? body.lower : [],
      });
    }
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
          + '<button type="button" class="legend-btn legend-gear" title="Bollinger Bands settings">⚙</button>';
        item.querySelector('.legend-eye').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onLegendEye(slotId);
        });
        item.querySelector('.legend-gear').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openSettings(slotId);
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

  const BBController = { onChart, onEye, onLegendEye, openSettings, syncLegend };
  global.BBController = BBController;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncLegend);
    } else {
      syncLegend();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
