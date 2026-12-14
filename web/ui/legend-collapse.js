/**
 * Per-chart price-legend collapse. Overlay chips stay in the DOM; this
 * only hides them and shows the active-indicator count.
 */
(function (global) {
  'use strict';

  const collapsed = Object.create(null);

  function slotOf(raw) {
    const text = raw == null ? 'primary' : String(raw);
    if (!text || text === 'live') return 'primary';
    if (global.ChartSlot && typeof ChartSlot.resolveId === 'function') {
      return ChartSlot.resolveId(text);
    }
    return text;
  }

  function prefOn(loader, slotId, store) {
    if (!loader) return false;
    try {
      const pref = loader(slotId, store);
      return !!(pref && pref.enabled);
    } catch {
      return false;
    }
  }

  function countActive(slotId, store) {
    const id = slotOf(slotId);
    let n = 0;
    if (typeof NavigatorPrefs !== 'undefined' && typeof NavigatorPrefs.isEnabled === 'function') {
      if (NavigatorPrefs.isEnabled(id, store)) n += 1;
    }
    if (typeof MAPrefs !== 'undefined') {
      if (prefOn(MAPrefs.load.bind(MAPrefs), id, store)) n += 1;
    }
    if (typeof SvpPrefs !== 'undefined') {
      if (prefOn(SvpPrefs.load.bind(SvpPrefs), id, store)) n += 1;
    }
    if (typeof BBPrefs !== 'undefined') {
      if (prefOn(BBPrefs.load.bind(BBPrefs), id, store)) n += 1;
    }
    if (typeof MoonPrefs !== 'undefined') {
      if (prefOn(MoonPrefs.load.bind(MoonPrefs), id, store)) n += 1;
    }
    if (typeof WeekendPrefs !== 'undefined') {
      if (prefOn(WeekendPrefs.load.bind(WeekendPrefs), id, store)) n += 1;
    }
    return n;
  }

  function isCollapsed(slotId) {
    return collapsed[slotOf(slotId)] === true;
  }

  function setCollapsed(slotId, on) {
    const id = slotOf(slotId);
    if (on) collapsed[id] = true;
    else delete collapsed[id];
    paintSlot(id);
  }

  function dispose(slotId) {
    delete collapsed[slotOf(slotId)];
  }

  function priceLegends() {
    if (typeof document === 'undefined') return [];
    return Array.prototype.slice.call(
      document.querySelectorAll('[data-pane-host="price"] > .chart-legend[data-pane="price"]'),
    );
  }

  function ensureToggle(legend) {
    let btn = legend.querySelector(':scope > .legend-collapse');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'legend-collapse';
    btn.setAttribute('aria-label', 'Toggle indicator list');
    btn.innerHTML = '<span class="legend-collapse-arrow" aria-hidden="true"></span>'
      + '<span class="legend-collapse-count" hidden>0</span>';
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const id = slotOf(legend.getAttribute('data-context'));
      setCollapsed(id, !isCollapsed(id));
    });
    return btn;
  }

  function paintLegend(legend) {
    const id = slotOf(legend.getAttribute('data-context'));
    const n = countActive(id);
    const shut = isCollapsed(id);
    const btn = ensureToggle(legend);
    if (legend.lastElementChild !== btn) legend.appendChild(btn);
    const same = btn.dataset.count === String(n)
      && btn.dataset.shut === (shut ? '1' : '0')
      && legend.classList.contains('is-collapsed') === shut;
    if (same) return;
    btn.dataset.count = String(n);
    btn.dataset.shut = shut ? '1' : '0';
    legend.classList.toggle('is-collapsed', shut);
    const countEl = btn.querySelector('.legend-collapse-count');
    if (countEl) {
      countEl.textContent = String(n);
      countEl.hidden = !shut;
    }
    btn.title = shut ? 'Show indicators' : 'Hide indicators';
    btn.setAttribute('aria-expanded', shut ? 'false' : 'true');
    btn.hidden = n === 0 && !shut;
  }

  function paintSlot(slotId) {
    const id = slotOf(slotId);
    priceLegends().forEach((legend) => {
      if (slotOf(legend.getAttribute('data-context')) === id) paintLegend(legend);
    });
  }

  function mountAll() {
    priceLegends().forEach(paintLegend);
  }

  function refreshAll() {
    mountAll();
  }

  const LegendCollapse = {
    slotOf,
    countActive,
    isCollapsed,
    setCollapsed,
    dispose,
    mountAll,
    refreshAll,
    refresh: paintSlot,
  };

  global.LegendCollapse = LegendCollapse;
  if (typeof module !== 'undefined' && module.exports) module.exports = LegendCollapse;
})(typeof window !== 'undefined' ? window : globalThis);
