/**
 * Native LWC pane count vs ChartAdapter ownership.
 * One chart: price is panes()[0]; Wozduh/RSX exist only while state.panes[id] is set.
 * Does not own stretch maximize, DDR, or overlay chrome.
 */
(function (root) {
  'use strict';

  const NATIVE_PANE_IDS = ['price', 'wozduh', 'rsx'];
  const MIN_BOX_PX = 32;
  const DEFAULT_STRETCH = { price: 3, wozduh: 1.2, rsx: 1 };

  function usableChartBox(width, height) {
    const w = Math.round(Number(width) || 0);
    const h = Math.round(Number(height) || 0);
    return w >= MIN_BOX_PX && h >= MIN_BOX_PX;
  }

  function ownedPaneIds(panes) {
    const out = [];
    for (let i = 0; i < NATIVE_PANE_IDS.length; i++) {
      const id = NATIVE_PANE_IDS[i];
      if (panes && panes[id]) out.push(id);
    }
    return out;
  }

  function livePaneList(chart) {
    if (!chart || typeof chart.panes !== 'function') return [];
    const list = chart.panes();
    return Array.isArray(list) ? list.slice() : [];
  }

  /**
   * Drop LWC panes that are not in the owned set. Rebind owned refs to
   * surviving panes() in price → wozduh → rsx order.
   * Never addPane. Never create DOM.
   */
  function reconcileLivePanes(chart, panes) {
    const owned = ownedPaneIds(panes);
    const expected = owned.length;
    let live = livePaneList(chart);
    let removed = 0;
    if (expected <= 0) {
      return { live: live.length, expected: 0, removed: 0 };
    }
    while (live.length > expected && typeof chart.removePane === 'function') {
      const idx = live.length - 1;
      try {
        chart.removePane(idx);
      } catch {
        break;
      }
      removed += 1;
      live = livePaneList(chart);
    }
    live = livePaneList(chart);
    for (let i = 0; i < owned.length; i++) {
      if (live[i]) panes[owned[i]] = live[i];
    }
    return { live: live.length, expected, removed };
  }

  function restoreDefaultStretches(panes, stretches) {
    const src = stretches && typeof stretches === 'object' ? stretches : DEFAULT_STRETCH;
    const ids = ownedPaneIds(panes);
    for (let i = 0; i < ids.length; i++) {
      const pane = panes[ids[i]];
      const v = Number(src[ids[i]]);
      if (!pane || typeof pane.setStretchFactor !== 'function') continue;
      if (!Number.isFinite(v) || v <= 0) continue;
      pane.setStretchFactor(v);
    }
  }

  const api = {
    NATIVE_PANE_IDS,
    MIN_BOX_PX,
    DEFAULT_STRETCH,
    usableChartBox,
    ownedPaneIds,
    livePaneList,
    reconcileLivePanes,
    restoreDefaultStretches,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NativePaneSync = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
