/**
 * Phase 19.5 — Navigator trendlines UI (popups, legends, MTF sync, settings).
 * Chart overlay helpers exposed as window globals for chart-adapter.js.
 */
const NavigatorController = (() => {
  const chartLegendState = {
    live: { price: {}, wozduh: {}, rsx: {} },
  };

  let openNavigatorPopupEl = null;
  let settingsChangedCallback = null;
  let settingsChangedTimer = null;
  let activeSettingsSlotId = 'primary';

  const _dirtyState = {
    live: false,
  };

  function getContext() {
    return 'live';
  }

  function resolveSettingsSlot(slotId) {
    if (slotId == null || slotId === '' || slotId === 'live') return 'primary';
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function') {
      return ChartSlot.resolveId(slotId);
    }
    return String(slotId);
  }

  function navigatorSettingsStorageKey(pane, slotId) {
    return 'dashboard_nav_settings_v1_' + resolveSettingsSlot(slotId) + '_' + pane;
  }

  function loadNavigatorPaneSettings(pane, slotId) {
    const id = resolveSettingsSlot(slotId);
    const key = navigatorSettingsStorageKey(pane, id);
    try {
      const raw = localStorage.getItem(key);
      if (raw) return normalizeNavigatorPaneSettings({ ...defaultNavigatorPaneSettings(pane), ...JSON.parse(raw) }, pane);
    } catch {
      /* slot key */
    }
    if (id === 'primary') {
      try {
        const legacy = localStorage.getItem(`${LS_NAV_SETTINGS_LIVE_PREFIX}${pane}`);
        if (legacy) {
          const parsed = normalizeNavigatorPaneSettings({ ...defaultNavigatorPaneSettings(pane), ...JSON.parse(legacy) }, pane);
          localStorage.setItem(key, JSON.stringify(parsed));
          return parsed;
        }
      } catch {
        /* legacy */
      }
    }
    return defaultNavigatorPaneSettings(pane);
  }

  function saveNavigatorPaneSettings(pane, settings, slotId) {
    const id = resolveSettingsSlot(slotId);
    localStorage.setItem(navigatorSettingsStorageKey(pane, id), JSON.stringify(normalizeNavigatorPaneSettings(settings, pane)));
  }

  function loadNavigatorDefaults(pane) {
    try {
      const raw = localStorage.getItem(`${LS_NAV_DEFAULTS_PREFIX}${pane}`);
      if (raw) return { ...defaultNavigatorPaneSettings(pane), ...JSON.parse(raw) };
    } catch {
      /* defaults */
    }
    return defaultNavigatorPaneSettings(pane);
  }

  function saveNavigatorDefaults(pane, settings) {
    localStorage.setItem(`${LS_NAV_DEFAULTS_PREFIX}${pane}`, JSON.stringify(settings));
  }

  function getNavigatorPluginForPane(chartData, pane) {
    if (!chartData) return null;
    if (pane === 'price') return chartData.priceNavigatorPlugin;
    if (pane === 'rsx') return chartData.rsxNavigatorPlugin;
    if (pane === 'wozduh') return chartData.wozduhNavigatorPlugin;
    return null;
  }

  function normalizeMtfPeriod(tf) {
    if (!tf) return '';
    const s = String(tf).trim();
    if (s === '1M') return '1M';
    return s.toLowerCase();
  }

  function mtfPeriodsEqual(a, b) {
    return normalizeMtfPeriod(a) === normalizeMtfPeriod(b);
  }

  function getMtfPeriodColor(tf) {
    if (typeof ChartTheme !== 'undefined' && ChartTheme.mtfPeriodColor) {
      return ChartTheme.mtfPeriodColor(tf);
    }
    const key = normalizeMtfPeriod(tf);
    return MTF_PERIOD_COLORS[key] || ChartTheme?.text || '#787b86';
  }

  function coerceNavigatorPeriods(settings) {
    const s = settings || {};
    if (Array.isArray(s.periods)) {
      return s.periods.filter((p) => typeof p === 'string' && p.trim() && p.trim() !== '1M').map((p) => p.trim());
    }
    if (typeof s.period === 'string' && s.period.trim()) {
      return [s.period.trim()];
    }
    return [];
  }

  function normalizeNavigatorPaneSettings(settings, pane = 'price') {
    const s = settings || {};
    const defaults = defaultNavigatorPaneSettings(pane);
    return {
      ...defaults,
      ...s,
      periods: coerceNavigatorPeriods(s),
      targetPrice: s.targetPrice !== false,
      targetRSX: !!s.targetRSX,
      targetWozduh: !!s.targetWozduh,
      useLong: s.useLong !== false,
      useMedium: s.useMedium !== false,
      useShort: s.useShort !== false,
      momentumEnabled: !!s.momentumEnabled,
      timeHoldEnabled: !!s.timeHoldEnabled,
      barColor: !!s.barColor,
      backgroundColor: !!s.backgroundColor,
    };
  }

  function navigatorSettingsToAPI(settings, source, enabled = true) {
    const s = normalizeNavigatorPaneSettings(settings);
    const resolvedSource = source || 'Price';
    return {
      enabled: !!enabled,
      source: resolvedSource,
      trendType: s.trendType || 'Wicks',
      term: s.term || 'Long',
      closeBreakTerm: s.closeBreakTerm || 'Long',
      useLong: s.useLong !== false,
      useMedium: s.useMedium !== false,
      useShort: s.useShort !== false,
      longLen: Number(s.longLen) || 60,
      mediumLen: Number(s.mediumLen) || 30,
      shortLen: Number(s.shortLen) || 10,
      momentumEnabled: !!s.momentumEnabled,
      momentumBars: Number(s.momentumBars) || 14,
      momentumPercent: Number(s.momentumPercent) || 100,
      timeHoldEnabled: !!s.timeHoldEnabled,
      timeHoldBars: Number(s.timeHoldBars) || 2,
      barColor: !!s.barColor,
      backgroundColor: !!s.backgroundColor,
      periods: coerceNavigatorPeriods(s),
    };
  }

  function getActiveMtfPeriods(settings, chartTf) {
    const chartKey = normalizeMtfPeriod(chartTf);
    const periods = coerceNavigatorPeriods(settings);
    return periods.filter((p) => p && !mtfPeriodsEqual(p, chartKey));
  }

  function groupNavigatorLinesByInterval(lines, chartTf) {
    const chartKey = normalizeMtfPeriod(chartTf);
    const groups = new Map();
    (lines || []).forEach((line) => {
      const key = normalizeMtfPeriod(line.interval) || chartKey;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(line);
    });
    return groups;
  }

  function resolveChartTfForNavigator() {
    return normalizeTf(currentTf || TimeframeController.getActiveTfFromToolbar() || '15m');
  }

  function loadNavigatorPopupPos(pane) {
    try {
      const raw = localStorage.getItem(`${LS_NAV_POPUP_POS_PREFIX}${pane}`);
      if (raw) return JSON.parse(raw);
    } catch {
      /* noop */
    }
    return null;
  }

  function saveNavigatorPopupPos(pane, x, y) {
    localStorage.setItem(`${LS_NAV_POPUP_POS_PREFIX}${pane}`, JSON.stringify({ x, y }));
  }

  function navPopupField(popup, field) {
    if (!popup || !field) return null;
    return popup.querySelector(`[data-nav-field="${field}"]`);
  }

  function setNavPopupField(popup, field, value, type = 'value') {
    const el = navPopupField(popup, field);
    if (!el) return;
    if (type === 'checkbox') {
      el.checked = !!value;
      return;
    }
    el.value = value ?? '';
  }

  function getNavPopupField(popup, field, type = 'value') {
    const el = navPopupField(popup, field);
    if (!el) return null;
    if (type === 'checkbox') return el.checked;
    return el.value;
  }

  function getNavigatorPopup(pane) {
    return document.getElementById(`popup-${pane}`)
      || document.querySelector(`.navigator-popup[data-pane="${pane}"]`);
  }

  function getNavigatorPaneSettingsFromUI(pane, slotId) {
    const safePane = pane || 'price';
    const id = resolveSettingsSlot(slotId);
    try {
      const popup = getNavigatorPopup(safePane);
      const popupSlot = popup && popup.dataset.settingsSlot
        ? resolveSettingsSlot(popup.dataset.settingsSlot)
        : null;
      if (popup && !popup.hidden && popupSlot === id) {
        return normalizeNavigatorPaneSettings(readNavigatorSettingsFromPopup(popup, safePane), safePane);
      }
      return normalizeNavigatorPaneSettings(loadNavigatorPaneSettings(safePane, id), safePane);
    } catch (err) {
      console.warn(`getNavigatorPaneSettingsFromUI(${safePane}) failed:`, err);
      return defaultNavigatorPaneSettings(safePane);
    }
  }

  function listChartSlotIds() {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.ids === 'function') {
      return ChartSlot.ids();
    }
    return ['primary'];
  }

  function enginePriceEnabled() {
    if (typeof NavigatorPrefs !== 'undefined' && typeof NavigatorPrefs.anyEnabled === 'function') {
      return NavigatorPrefs.anyEnabled(listChartSlotIds());
    }
    return false;
  }

  function navigatorPaneEnabledFlag(pane, priceUI) {
    if (pane === 'price') return enginePriceEnabled();
    if (pane === 'rsx') return !!priceUI.targetRSX;
    if (pane === 'wozduh') return !!priceUI.targetWozduh;
    return false;
  }

  function getNavigatorSettingsFromUI(pane, context = getContext()) {
    const safePane = pane || 'price';
    const source = NAVIGATOR_SOURCE_MAP[safePane] || 'Price';
    try {
      const ui = getNavigatorPaneSettingsFromUI(safePane, context);
      const priceUI = safePane === 'price' ? ui : getNavigatorPaneSettingsFromUI('price', context);
      return navigatorSettingsToAPI(
        ui,
        source,
        navigatorPaneEnabledFlag(safePane, priceUI),
      );
    } catch (err) {
      console.warn(`getNavigatorSettingsFromUI(${safePane}) failed:`, err);
      return navigatorSettingsToAPI(
        defaultNavigatorPaneSettings(safePane),
        source,
        safePane === 'price' ? enginePriceEnabled() : false,
      );
    }
  }

  function getNavigatorPayload(context = getContext()) {
    return {
      price: getNavigatorSettingsFromUI('price', context),
      rsx: getNavigatorSettingsFromUI('rsx', context),
      wozduh: getNavigatorSettingsFromUI('wozduh', context),
    };
  }

  function getMtfSyncSettings() {
    const mtfSettings = {};
    document.querySelectorAll('.mtf-sync-chk').forEach((chk) => {
      const tf = chk.dataset.tf;
      if (tf) mtfSettings[tf] = !!chk.checked;
    });
    return mtfSettings;
  }

  function syncMtfCheckboxesFromPeriods(periods) {
    const selected = new Set(Array.isArray(periods) ? periods : []);
    document.querySelectorAll('.mtf-sync-chk').forEach((chk) => {
      const tf = chk.dataset.tf;
      if (tf) chk.checked = selected.has(tf);
    });
  }

  function syncPeriodCheckboxFromMtf(tf, checked) {
    const popup = getNavigatorPopup('price');
    const container = popup?.querySelector('[data-nav-field="periods"]');
    if (!container) return;
    const periodInput = container.querySelector(`input[type="checkbox"][value="${tf}"]`);
    if (periodInput) periodInput.checked = !!checked;
  }

  function initMtfSyncCheckboxGroup() {
    const group = document.getElementById('trendlines-sync-group');
    if (!group || group.dataset.mtfBuilt === '1') return;
    group.dataset.mtfBuilt = '1';
    const body = group.querySelector('.mtf-sync-body') || group;
    return;
  }

  function initMtfSyncCheckboxes() {
    initMtfSyncCheckboxGroup();
    const pricePopup = getNavigatorPopup('price');
    if (pricePopup) {
      syncMtfCheckboxesFromPeriods(readNavigatorPeriodsFromPopup(pricePopup));
    }

    document.querySelectorAll('.mtf-sync-chk').forEach((chk) => {
      if (chk.dataset.mtfSyncBound === '1') return;
      chk.dataset.mtfSyncBound = '1';
      chk.addEventListener('change', () => {
        const tf = chk.dataset.tf;
        console.log(`MTF Sync toggled for ${tf}: ${chk.checked}`);
        syncPeriodCheckboxFromMtf(tf, chk.checked);
        const context = getContext();
        if (context === 'live') {
          flushSettingsChanged().catch((err) => {
            console.error('[UI] MTF sync live update failed:', err);
          });
          return;
        }
        notifySettingsChanged();
      });
    });

    const periodsContainer = pricePopup?.querySelector('[data-nav-field="periods"]');
    if (periodsContainer && periodsContainer.dataset.mtfPeriodSyncBound !== '1') {
      periodsContainer.dataset.mtfPeriodSyncBound = '1';
      periodsContainer.querySelectorAll('input[type="checkbox"]').forEach((el) => {
        el.addEventListener('change', () => {
          syncMtfCheckboxesFromPeriods(readNavigatorPeriodsFromPopup(pricePopup));
        });
      });
    }
  }

  function onSettingsChanged(callback) {
    settingsChangedCallback = callback;
  }

  function notifySettingsChanged() {
    clearTimeout(settingsChangedTimer);
    settingsChangedTimer = setTimeout(() => {
      settingsChangedTimer = null;
      if (settingsChangedCallback) {
        Promise.resolve(settingsChangedCallback()).catch((err) => {
          console.error('[UI] Navigator auto-update failed:', err);
        });
      }
    }, 200);
  }

  function flushSettingsChanged() {
    clearTimeout(settingsChangedTimer);
    settingsChangedTimer = null;
    if (settingsChangedCallback) {
      return Promise.resolve(settingsChangedCallback());
    }
    return Promise.resolve();
  }

  function isNavigatorPaneEnabled(pane, context = getContext()) {
    const nav = getNavigatorSettingsFromUI(pane, context);
    return nav.enabled === true;
  }

  function commitPaneSettings(pane) {
    const safePane = pane || 'price';
    const popup = getNavigatorPopup(safePane);
    const slotId = popup && popup.dataset.settingsSlot
      ? resolveSettingsSlot(popup.dataset.settingsSlot)
      : resolveSettingsSlot(activeSettingsSlotId);
    if (popup) {
      const uiSettings = normalizeNavigatorPaneSettings(
        readNavigatorSettingsFromPopup(popup, safePane),
        safePane,
      );
      saveNavigatorPaneSettings(safePane, uiSettings, slotId);
      _dirtyState[slotId] = true;
    }
    return getNavigatorPayload(slotId);
  }

  function initPopupOkHandlers() {
    if (window.__navigatorOkBound) return;
    window.__navigatorOkBound = true;

    document.addEventListener('click', (event) => {
      const btn = event.target.closest('.btn-ok');
      if (!btn) return;

      const popup = btn.closest('.navigator-popup, .popup-container');
      if (!popup) return;

      const pane = popup.id?.replace('popup-', '') || popup.dataset.pane || '';
      if (!pane) return;

      event.preventDefault();
      event.stopPropagation();

      try {
        confirmAndHideNavigatorPopup(popup).catch((err) => {
          console.error('[UI] Navigator Ok pipeline failed:', err);
        });
      } catch (err) {
        console.error('[UI] Navigator popup Ok failed:', err);
      }
    }, true);

    document.addEventListener('click', (event) => {
      const btn = event.target.closest('.btn-cancel');
      if (!btn) return;
      const popup = btn.closest('.navigator-popup, .popup-container');
      if (!popup) return;
      event.preventDefault();
      event.stopPropagation();
      hideNavigatorPopup(popup);
    }, true);
  }

  function persistSlotPresentation(popup) {
    if (typeof NavigatorPrefs === 'undefined') return;
    const slotId = popup?.dataset?.settingsSlot || activeSettingsSlotId || 'primary';
    const hhll = getNavPopupField(popup, 'hhll') || NavigatorPrefs.HHLL_NONE;
    const cur = NavigatorPrefs.loadSlotPref(slotId);
    NavigatorPrefs.saveSlotPref(slotId, {
      enabled: cur.enabled,
      hhll,
      markerStyles: readMarkerStylesFromPopup(popup),
    });
  }

  function readMarkerStylesFromPopup(popup) {
    const base = (typeof NavigatorPrefs !== 'undefined')
      ? NavigatorPrefs.defaultMarkerStyles()
      : {};
    if (!popup) return base;
    ['hhll', 'prevH', 'prevL', 'wickBull', 'wickBear', 'closeBreak', 'closeBreakLong', 'closeBreakShort'].forEach((kind) => {
      const vis = popup.querySelector(`[data-style-vis="${kind}"]`);
      const color = popup.querySelector(`[data-style-color="${kind}"]`);
      const size = popup.querySelector(`[data-style-size="${kind}"]`);
      const prev = base[kind] || {};
      base[kind] = {
        visible: vis ? !!vis.checked : (prev.visible !== false),
        color: color && color.value ? color.value : prev.color || '#ffffff',
        size: size ? Number(size.value) : (Number(prev.size) > 0 ? Number(prev.size) : 3),
      };
    });
    return base;
  }

  function persistMarkerStylesFromPopup(popup) {
    persistSlotPresentation(popup);
  }

  function applyMarkerStylesToPopup(popup, styles) {
    if (!popup || !styles) return;
    Object.keys(styles).forEach((kind) => {
      const st = styles[kind];
      if (!st) return;
      const vis = popup.querySelector(`[data-style-vis="${kind}"]`);
      const color = popup.querySelector(`[data-style-color="${kind}"]`);
      const size = popup.querySelector(`[data-style-size="${kind}"]`);
      if (vis) vis.checked = st.visible !== false;
      if (color) color.value = st.color || '#ffffff';
      if (size) size.value = String(st.size || 3);
    });
  }

  function getWrapForPane(context, pane) {
    const chartData = ChartAdapter.getChartHandle(context);
    if (!chartData?.elements) return null;
    if (pane === 'price') return chartData.elements.priceWrap;
    if (pane === 'wozduh') return chartData.elements.oscWrap;
    if (pane === 'rsx') return chartData.elements.rsxWrap;
    return null;
  }

  function ensureLegendVisibilityState(context, pane, legendId) {
    if (!chartLegendState[context][pane][legendId]) {
      chartLegendState[context][pane][legendId] = { visible: true };
    }
    return chartLegendState[context][pane][legendId];
  }

  function toggleLegendVisibility(context, pane, legendId, slotId) {
    const state = ensureLegendVisibilityState(context, pane, legendId);
    state.visible = !state.visible;
    if (legendId === 'trendlines' && typeof NavigatorPrefs !== 'undefined') {
      NavigatorPrefs.saveSlotPref(slotId || activeSettingsSlotId || 'primary', {
        visible: state.visible,
      });
      applyLivePresentation();
    }
    syncPriceNavigatorLegend();
  }

  function hideNavigatorTips(popup) {
    popup?.querySelectorAll?.('.nav-tip-bubble').forEach((tip) => {
      tip.hidden = true;
    });
  }

  function hideNavigatorPopup(popup) {
    hideNavigatorTips(popup);
    if (popup) popup.hidden = true;
    if (openNavigatorPopupEl === popup) openNavigatorPopupEl = null;
  }

  function hideAllPopups() {
    document.querySelectorAll('.navigator-popup').forEach((el) => {
      hideNavigatorPopup(el);
    });
    openNavigatorPopupEl = null;
  }

  function confirmAndHideNavigatorPopup(popup) {
    if (!popup) return Promise.resolve();
    const pane = popup.id?.replace('popup-', '') || popup.dataset.pane || '';
    if (!pane) {
      hideNavigatorPopup(popup);
      return Promise.resolve();
    }
    commitPaneSettings(pane);
    persistSlotPresentation(popup);
    persistMarkerStylesFromPopup(popup);
    syncPriceNavigatorLegend();
    applyLivePresentation();
    hideNavigatorPopup(popup);
    if (getContext() === 'live') {
      return flushSettingsChanged();
    }
    return Promise.resolve();
  }

  function readNavigatorPeriodsFromPopup(popup) {
    const container = popup?.querySelector('[data-nav-field="periods"]');
    if (!container) return [];
    return Array.from(container.querySelectorAll('input[type="checkbox"]:checked'))
      .map((el) => el.value)
      .filter(Boolean);
  }

  function applyNavigatorPeriodsToPopup(popup, periods) {
    const container = popup?.querySelector('[data-nav-field="periods"]');
    if (!container) return;
    const selected = new Set(Array.isArray(periods) ? periods : []);
    container.querySelectorAll('input[type="checkbox"]').forEach((el) => {
      el.checked = selected.has(el.value);
    });
    if (popup?.dataset?.pane === 'price' || popup?.id === 'popup-price') {
      syncMtfCheckboxesFromPeriods(periods);
    }
  }

  function buildNavigatorMTFPeriodsHTML() {
    return `
      <div class="setting-row">
        <label>Periods (MTF)</label>
        <div class="period-checkboxes" data-nav-field="periods">
          <label><input type="checkbox" value="1m" /> 1m</label>
          <label><input type="checkbox" value="3m" /> 3m</label>
          <label><input type="checkbox" value="5m" /> 5m</label>
          <label><input type="checkbox" value="15m" /> 15m</label>
          <label><input type="checkbox" value="30m" /> 30m</label>
          <label><input type="checkbox" value="1h" /> 1h</label>
          <label><input type="checkbox" value="4h" /> 4h</label>
          <label><input type="checkbox" value="1d" /> 1d</label>
          <label><input type="checkbox" value="1w" /> 1w</label>
        </div>
      </div>`;
  }

  function navigatorAvailabilityCopy(slotId) {
    const tf = (typeof ChartSlot !== 'undefined' && ChartSlot.timeframe)
      ? ChartSlot.timeframe(slotId)
      : (typeof window !== 'undefined' ? window.currentTf : '');
    const supported = typeof NavigatorPrefs !== 'undefined'
      ? NavigatorPrefs.isNavigatorTfSupported(tf)
      : true;
    const pref = typeof NavigatorPrefs !== 'undefined'
      ? NavigatorPrefs.loadSlotPref(slotId)
      : { enabled: false };
    if (!supported) {
      return {
        supported: false,
        text: `Navigator is unavailable on ${tf || 'this timeframe'}. Your saved preference is kept and will apply when this chart returns to a supported timeframe.`,
        prefOn: !!pref.enabled,
      };
    }
    return {
      supported: true,
      text: pref.enabled
        ? 'Navigator is enabled for this chart slot.'
        : 'Navigator is off for this chart slot (first-run default is Off).',
      prefOn: !!pref.enabled,
    };
  }

  function buildNavigatorPopupHTML(pane) {
    const p = pane;
    return `
    <div class="navigator-popup__header">
      <span>Navigator Settings</span>
      <button type="button" class="navigator-popup__close" aria-label="Close">×</button>
    </div>
    <div class="navigator-popup__tabs" role="tablist">
      <button type="button" class="navigator-tab is-active" data-nav-tab="inputs">Inputs</button>
      <button type="button" class="navigator-tab" data-nav-tab="style">Style</button>
      <button type="button" class="navigator-tab" data-nav-tab="availability">Availability</button>
    </div>
    <div class="navigator-popup__body" data-nav-pane="${p}">
      <section class="navigator-tab-panel" data-nav-panel="inputs">
        <div class="setting-row">
          <label>Trend Type</label>
          <select data-nav-field="trendType"><option value="Wicks">Wicks</option><option value="Body">Body</option></select>
        </div>
        <div class="setting-row">
          <label>Lengths <button type="button" class="nav-info" data-tip="length" aria-label="About Length">i</button></label>
          <div class="term-row"><label><input type="checkbox" data-nav-field="useLong" /> Long <button type="button" class="nav-info" data-tip="long" aria-label="About Long">i</button></label><input type="number" data-nav-field="longLen" min="3" max="500" /></div>
          <div class="term-row"><label><input type="checkbox" data-nav-field="useMedium" /> Medium <button type="button" class="nav-info" data-tip="medium" aria-label="About Medium">i</button></label><input type="number" data-nav-field="mediumLen" min="3" max="500" /></div>
          <div class="term-row"><label><input type="checkbox" data-nav-field="useShort" /> Short <button type="button" class="nav-info" data-tip="short" aria-label="About Short">i</button></label><input type="number" data-nav-field="shortLen" min="3" max="500" /></div>
        </div>
        <div class="setting-row">
          <label>Term HH/LL <button type="button" class="nav-info" data-tip="term" aria-label="About Term HH/LL">i</button></label>
          <select data-nav-field="term"><option value="Long">Long</option><option value="Medium">Medium</option><option value="Short">Short</option></select>
        </div>
        <div class="setting-row">
          <label>Term Close Break <button type="button" class="nav-info" data-tip="closeBreakTerm" aria-label="About Term Close Break">i</button></label>
          <select data-nav-field="closeBreakTerm"><option value="Long">Long</option><option value="Medium">Medium</option><option value="Short">Short</option></select>
        </div>
        <div class="setting-row">
          <label class="menu-row"><input type="checkbox" data-nav-field="momentumEnabled" /> Momentum <button type="button" class="nav-info" data-tip="momentum" aria-label="About Momentum">i</button></label>
          <div class="inline-pair">
            <input type="number" data-nav-field="momentumPercent" min="0" step="1" title="% of ATR" placeholder="% ATR" />
            <input type="number" data-nav-field="momentumBars" min="1" step="1" title="ATR Bars" placeholder="ATR bars" />
          </div>
        </div>
        <div class="setting-row">
          <label class="menu-row"><input type="checkbox" data-nav-field="timeHoldEnabled" /> Time Hold <button type="button" class="nav-info" data-tip="timeHold" aria-label="About Time Hold">i</button></label>
          <input type="number" data-nav-field="timeHoldBars" min="1" step="1" title="Hold bars" />
        </div>
      </section>
      <section class="navigator-tab-panel" data-nav-panel="style" hidden>
        <div class="setting-row">
          <label class="menu-row"><input type="checkbox" data-nav-field="linesVisible" /> Trendlines</label>
        </div>
        <div class="setting-row">
          <label class="menu-row"><input type="checkbox" data-nav-field="backgroundVisible" /> Background</label>
        </div>
        <div class="setting-row">
          <label>HH/LL</label>
          <select data-nav-field="hhll">
            <option value="None">None</option>
            <option value="Only">Only HH/LL</option>
            <option value="Previous">HH/LL &amp; previous H/L</option>
          </select>
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="hhll">
          <label>HH/LL labels</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="hhll" checked /> Show</label>
          <input type="color" data-style-color="hhll" value="#ffffff" />
          <input type="number" data-style-size="hhll" min="6" max="16" step="1" value="9" title="Text size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="prevH">
          <label>Previous High</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="prevH" checked /> Show</label>
          <input type="color" data-style-color="prevH" value="#ffffff" />
          <input type="number" data-style-size="prevH" min="1" max="8" step="1" value="2" title="Dot size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="prevL">
          <label>Previous Low</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="prevL" checked /> Show</label>
          <input type="color" data-style-color="prevL" value="#ffffff" />
          <input type="number" data-style-size="prevL" min="1" max="8" step="1" value="2" title="Dot size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="wickBull">
          <label>Wick break (bull)</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="wickBull" checked /> Show</label>
          <input type="color" data-style-color="wickBull" value="#085def" />
          <input type="number" data-style-size="wickBull" min="1" max="8" step="1" value="3" title="Dot size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="wickBear">
          <label>Wick break (bear)</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="wickBear" checked /> Show</label>
          <input type="color" data-style-color="wickBear" value="#ff5d00" />
          <input type="number" data-style-size="wickBear" min="1" max="8" step="1" value="3" title="Dot size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="closeBreak">
          <label>Close break</label>
          <label class="menu-row"><input type="checkbox" data-style-vis="closeBreak" /> Show</label>
          <input type="number" data-style-size="closeBreak" min="1" max="8" step="1" value="3" title="Dot size" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="closeBreakLong">
          <label>Downtrend broken (potential long)</label>
          <input type="color" data-style-color="closeBreakLong" value="#22c1c3" />
        </div>
        <div class="setting-row nav-marker-style" data-marker-style="closeBreakShort">
          <label>Uptrend broken (potential short)</label>
          <input type="color" data-style-color="closeBreakShort" value="#a855f7" />
        </div>
      </section>
      <section class="navigator-tab-panel" data-nav-panel="availability" hidden>
        <p class="navigator-availability-copy" data-nav-availability></p>
      </section>
    </div>
    <div class="navigator-popup__footer">
      <button type="button" class="btn-save-default">Save as default</button>
      <button type="button" class="btn-apply-default">Default</button>
      <button type="button" class="btn-reset">Defaults</button>
      <button type="button" class="btn-cancel">Cancel</button>
      <button type="button" class="btn-ok">OK</button>
    </div>`;
  }

  function applyNavigatorSettingsToPopup(popup, settings) {
    if (!popup) return;
    applyNavigatorPeriodsToPopup(popup, settings.periods);
    setNavPopupField(popup, 'targetPrice', settings.targetPrice, 'checkbox');
    setNavPopupField(popup, 'targetRSX', settings.targetRSX, 'checkbox');
    setNavPopupField(popup, 'targetWozduh', settings.targetWozduh, 'checkbox');
    setNavPopupField(popup, 'trendType', settings.trendType || 'Wicks');
    setNavPopupField(popup, 'useLong', settings.useLong, 'checkbox');
    setNavPopupField(popup, 'longLen', settings.longLen ?? 60);
    setNavPopupField(popup, 'useMedium', settings.useMedium, 'checkbox');
    setNavPopupField(popup, 'mediumLen', settings.mediumLen ?? 30);
    setNavPopupField(popup, 'useShort', settings.useShort, 'checkbox');
    setNavPopupField(popup, 'shortLen', settings.shortLen ?? 10);
    setNavPopupField(popup, 'term', settings.term || 'Long');
    setNavPopupField(popup, 'closeBreakTerm', settings.closeBreakTerm || 'Long');
    const slotId = popup.dataset.settingsSlot || activeSettingsSlotId || 'primary';
    const hhll = (typeof NavigatorPrefs !== 'undefined')
      ? NavigatorPrefs.hhllMode(slotId)
      : (settings.hhll || 'None');
    setNavPopupField(popup, 'hhll', hhll);
    setNavPopupField(popup, 'linesVisible', settings.linesVisible !== false, 'checkbox');
    setNavPopupField(popup, 'backgroundVisible', settings.backgroundVisible !== false, 'checkbox');
    if (typeof NavigatorPrefs !== 'undefined') {
      applyMarkerStylesToPopup(popup, NavigatorPrefs.loadSlotPref(slotId).markerStyles);
    }
    setNavPopupField(popup, 'momentumEnabled', settings.momentumEnabled, 'checkbox');
    setNavPopupField(popup, 'momentumPercent', settings.momentumPercent ?? 100);
    setNavPopupField(popup, 'momentumBars', settings.momentumBars ?? 14);
    setNavPopupField(popup, 'timeHoldEnabled', settings.timeHoldEnabled, 'checkbox');
    setNavPopupField(popup, 'timeHoldBars', settings.timeHoldBars ?? 2);
    setNavPopupField(popup, 'backgroundColor', settings.backgroundColor, 'checkbox');
    setNavPopupField(popup, 'barColor', settings.barColor, 'checkbox');
  }

  function readNavigatorSettingsFromPopup(popup, pane) {
    if (!popup) return defaultNavigatorPaneSettings(pane);
    const base = loadNavigatorPaneSettings(pane, getContext());
    const chk = (field, fallback = false) => {
      const val = getNavPopupField(popup, field, 'checkbox');
      return val == null ? fallback : val;
    };
    const num = (field, fallback) => {
      const raw = getNavPopupField(popup, field);
      const n = parseInt(raw, 10);
      return Number.isFinite(n) ? n : fallback;
    };
    const flt = (field, fallback) => {
      const raw = getNavPopupField(popup, field);
      const n = parseFloat(raw);
      return Number.isFinite(n) ? n : fallback;
    };

    return {
      ...base,
      periods: readNavigatorPeriodsFromPopup(popup),
      targetPrice: chk('targetPrice', base.targetPrice !== false),
      targetRSX: chk('targetRSX', !!base.targetRSX),
      targetWozduh: chk('targetWozduh', !!base.targetWozduh),
      trendType: getNavPopupField(popup, 'trendType') || 'Wicks',
      useLong: chk('useLong', base.useLong !== false),
      longLen: num('longLen', base.longLen ?? 60),
      useMedium: chk('useMedium', base.useMedium !== false),
      mediumLen: num('mediumLen', base.mediumLen ?? 30),
      useShort: chk('useShort', base.useShort !== false),
      shortLen: num('shortLen', base.shortLen ?? 10),
      term: getNavPopupField(popup, 'term') || 'Long',
      closeBreakTerm: getNavPopupField(popup, 'closeBreakTerm') || 'Long',
      hhll: getNavPopupField(popup, 'hhll') || 'None',
      linesVisible: chk('linesVisible', base.linesVisible !== false),
      backgroundVisible: chk('backgroundVisible', base.backgroundVisible !== false),
      momentumEnabled: chk('momentumEnabled', !!base.momentumEnabled),
      momentumPercent: flt('momentumPercent', base.momentumPercent ?? 100),
      momentumBars: num('momentumBars', base.momentumBars ?? 14),
      timeHoldEnabled: chk('timeHoldEnabled', !!base.timeHoldEnabled),
      timeHoldBars: num('timeHoldBars', base.timeHoldBars ?? 2),
      backgroundColor: chk('backgroundVisible', base.backgroundVisible !== false),
      barColor: false,
    };
  }

  function bindNavigatorPopupChrome(popup, pane) {
    if (!popup) return;
    popup.classList.add('navigator-popup', 'popup-container');
    if (!popup.dataset.pane) popup.dataset.pane = pane;
    if (!popup.id) popup.id = `popup-${pane}`;

    if (popup.dataset.chromeBound !== '1') {
      popup.dataset.chromeBound = '1';
      const header = popup.querySelector('.navigator-popup__header');
      if (header) initNavigatorPopupDrag(popup, header, pane);
      popup.querySelector('.navigator-popup__close')?.addEventListener('click', () => {
        hideNavigatorPopup(popup);
      });
      popup.querySelectorAll('.navigator-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          const id = tab.getAttribute('data-nav-tab');
          popup.querySelectorAll('.navigator-tab').forEach((t) => {
            t.classList.toggle('is-active', t === tab);
          });
          popup.querySelectorAll('.navigator-tab-panel').forEach((panel) => {
            panel.hidden = panel.getAttribute('data-nav-panel') !== id;
          });
        });
      });
      popup.addEventListener('mousedown', (e) => e.stopPropagation());
      popup.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          popup.querySelector('.btn-ok')?.click();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          hideNavigatorPopup(popup);
        }
      });
      bindNavigatorLiveFields(popup, pane);
      bindNavigatorTips(popup);
      popup.addEventListener('click', (e) => {
        if (e.target.closest?.('.nav-tip-bubble')) return;
        if (e.target.closest?.('.nav-info')) return;
        const label = e.target.closest?.('label');
        if (label?.querySelector?.('.nav-info')) {
          const first = label.querySelector('input, select, textarea, button');
          if (first && first.classList.contains('nav-info')) {
            e.preventDefault();
          }
        }
        const tip = popup.querySelector('.nav-tip-bubble');
        if (tip && !tip.hidden) hideNavigatorTips(popup);
      });
    }
    bindNavigatorPopupActions(popup, pane);
  }

  function bindNavigatorLiveFields(popup, pane) {
    const calcSel = '[data-nav-field="trendType"], [data-nav-field="useLong"], [data-nav-field="longLen"], [data-nav-field="useMedium"], [data-nav-field="mediumLen"], [data-nav-field="useShort"], [data-nav-field="shortLen"], [data-nav-field="term"], [data-nav-field="closeBreakTerm"], [data-nav-field="momentumEnabled"], [data-nav-field="momentumPercent"], [data-nav-field="momentumBars"], [data-nav-field="timeHoldEnabled"], [data-nav-field="timeHoldBars"]';
    popup.querySelectorAll(calcSel).forEach((el) => {
      el.addEventListener('input', () => {
        commitPaneSettings(pane);
        notifySettingsChanged();
      });
      el.addEventListener('change', () => {
        commitPaneSettings(pane);
        notifySettingsChanged();
      });
    });
    const presSel = '[data-nav-field="hhll"], [data-nav-field="linesVisible"], [data-nav-field="backgroundVisible"], [data-style-vis], [data-style-color], [data-style-size]';
    popup.querySelectorAll(presSel).forEach((el) => {
      const run = () => {
        persistSlotPresentation(popup);
        applyLivePresentation();
      };
      el.addEventListener('input', run);
      el.addEventListener('change', run);
    });
  }

  function bindNavigatorTips(popup) {
    popup.querySelectorAll('.nav-info').forEach((btn) => {
      const key = btn.getAttribute('data-tip');
      const text = NAV_TIPS[key] || '';
      btn.removeAttribute('title');
      btn.setAttribute('aria-label', text);
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        let tip = popup.querySelector('.nav-tip-bubble');
        if (!tip) {
          tip = document.createElement('div');
          tip.className = 'nav-tip-bubble';
          popup.appendChild(tip);
        }
        if (!tip.hidden && tip.dataset.tip === key) {
          tip.hidden = true;
          return;
        }
        tip.dataset.tip = key;
        tip.textContent = text;
        tip.hidden = false;
        const r = btn.getBoundingClientRect();
        const pr = popup.getBoundingClientRect();
        tip.style.left = Math.max(8, r.left - pr.left) + 'px';
        tip.style.top = (r.bottom - pr.top + 4) + 'px';
      });
    });
  }

  function bindNavigatorPopupActions(popup, pane) {
    if (!popup || popup.dataset.actionsBound === '1') return;
    popup.dataset.actionsBound = '1';

    function refreshApplyDefault(popupEl) {
      const btn = popupEl.querySelector('.btn-apply-default');
      if (!btn || typeof NavigatorPrefs === 'undefined' || typeof NavigatorPrefs.loadDefault !== 'function') return;
      btn.disabled = !NavigatorPrefs.loadDefault();
    }

    popup.querySelector('.btn-save-default')?.addEventListener('click', () => {
      const slotId = popup.dataset.settingsSlot || activeSettingsSlotId || 'primary';
      persistSlotPresentation(popup);
      commitPaneSettings(pane);
      if (typeof NavigatorPrefs === 'undefined' || typeof NavigatorPrefs.saveDefault !== 'function') return;
      const pref = NavigatorPrefs.loadSlotPref(slotId);
      pref.calc = loadNavigatorPaneSettings(pane, slotId);
      NavigatorPrefs.saveDefault(pref);
      refreshApplyDefault(popup);
    });

    popup.querySelector('.btn-apply-default')?.addEventListener('click', () => {
      const slotId = popup.dataset.settingsSlot || activeSettingsSlotId || 'primary';
      if (typeof NavigatorPrefs === 'undefined' || typeof NavigatorPrefs.loadDefault !== 'function') return;
      const saved = NavigatorPrefs.loadDefault();
      if (!saved) return;
      NavigatorPrefs.saveSlotPref(slotId, {
        visible: saved.visible,
        hhll: saved.hhll,
        markerStyles: saved.markerStyles,
      });
      if (saved.calc) {
        saveNavigatorPaneSettings(pane, saved.calc, slotId);
        applyNavigatorSettingsToPopup(popup, loadNavigatorPaneSettings(pane, slotId));
        notifySettingsChanged();
      }
      const pref = NavigatorPrefs.loadSlotPref(slotId);
      setNavPopupField(popup, 'hhll', pref.hhll);
      applyMarkerStylesToPopup(popup, pref.markerStyles);
      applyLivePresentation();
      if (typeof window !== 'undefined' && typeof window.refreshIndicatorMenus === 'function') {
        window.refreshIndicatorMenus();
      }
    });
    refreshApplyDefault(popup);

    popup.querySelector('.btn-reset')?.addEventListener('click', () => {
      const slotId = popup.dataset.settingsSlot || activeSettingsSlotId || 'primary';
      applyNavigatorSettingsToPopup(popup, defaultNavigatorPaneSettings(pane));
      setNavPopupField(popup, 'hhll', 'None');
      if (typeof NavigatorPrefs !== 'undefined') {
        NavigatorPrefs.saveSlotPref(slotId, {
          hhll: 'None',
          markerStyles: NavigatorPrefs.defaultMarkerStyles(),
        });
        applyMarkerStylesToPopup(popup, NavigatorPrefs.defaultMarkerStyles());
      }
      refreshAvailabilityCopy(popup, slotId);
      if (typeof window !== 'undefined' && typeof window.subscribeWorkspaceTfs === 'function') {
        window.subscribeWorkspaceTfs();
      }
      if (typeof window !== 'undefined' && typeof window.refreshIndicatorMenus === 'function') {
        window.refreshIndicatorMenus();
      }
    });
  }

  function ensureNavigatorPopup(pane) {
    let popup = document.getElementById(`popup-${pane}`)
      || document.querySelector(`.navigator-popup[data-pane="${pane}"]`);

    if (popup) {
      bindNavigatorPopupChrome(popup, pane);
      return popup;
    }

    popup = document.createElement('div');
    popup.className = 'popup-container navigator-popup';
    popup.id = `popup-${pane}`;
    popup.dataset.pane = pane;
    popup.hidden = true;
    popup.innerHTML = buildNavigatorPopupHTML(pane);
    document.body.appendChild(popup);
    bindNavigatorPopupChrome(popup, pane);

    return popup;
  }

  function initNavigatorPopupDrag(popup, handle, pane) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.navigator-popup__close')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      originX = popup.offsetLeft;
      originY = popup.offsetTop;
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const x = originX + (e.clientX - startX);
      const y = originY + (e.clientY - startY);
      popup.style.left = `${x}px`;
      popup.style.top = `${y}px`;
    });

    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      saveNavigatorPopupPos(pane, popup.offsetLeft, popup.offsetTop);
    });
  }

  function refreshAvailabilityCopy(popup, slotId) {
    const el = popup?.querySelector('[data-nav-availability]');
    if (!el) return;
    el.textContent = navigatorAvailabilityCopy(slotId || 'primary').text;
  }

  function openNavigatorPopup(pane, anchorEl, slotId) {
    activeSettingsSlotId = slotId || activeSettingsSlotId || 'primary';
    const popup = ensureNavigatorPopup(pane);
    popup.dataset.settingsSlot = activeSettingsSlotId;
    if (openNavigatorPopupEl === popup && popup && !popup.hidden) {
      hideAllPopups();
      return;
    }

    hideAllPopups();
    if (typeof hideRsxSettingsMenus === 'function') hideRsxSettingsMenus();
    if (typeof WozduhController !== 'undefined') WozduhController.hideMenus();
    if (typeof RiskController !== 'undefined') RiskController.hideMenu();

    if (!popup.querySelector('[data-nav-tab="inputs"]')) {
      popup.dataset.actionsBound = '';
      popup.dataset.chromeBound = '';
      popup.innerHTML = buildNavigatorPopupHTML(pane);
      bindNavigatorPopupChrome(popup, pane);
    }
    applyNavigatorSettingsToPopup(popup, loadNavigatorPaneSettings(pane, activeSettingsSlotId));
    refreshAvailabilityCopy(popup, activeSettingsSlotId);

    const saved = loadNavigatorPopupPos(pane);
    if (saved?.x != null && saved?.y != null) {
      popup.style.left = `${saved.x}px`;
      popup.style.top = `${saved.y}px`;
    } else if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      popup.style.left = `${rect.right + 6}px`;
      popup.style.top = `${rect.top}px`;
    } else {
      popup.style.left = '120px';
      popup.style.top = '80px';
    }

    popup.hidden = false;
    hideNavigatorTips(popup);
    openNavigatorPopupEl = popup;
    if (typeof FloatingMenu !== 'undefined' && FloatingMenu.bindAll) {
      FloatingMenu.bindAll();
    }
  }

  function renderLegendItem(context, pane, def, isChild = false, slotId) {
    const state = ensureLegendVisibilityState(context, pane, def.id);
    const hiddenClass = state.visible ? '' : ' legend-item--hidden';
    const eyeClass = state.visible ? '' : ' legend-btn--off';
    const hasGear = def.kind === 'wozduh' || def.kind === 'rsx' || def.id === 'trendlines';
    const legendSlotId = slotId || 'primary';

    const item = document.createElement('div');
    item.className = `legend-item${isChild ? ' legend-item--child' : ''}${hiddenClass}`;
    item.dataset.legend = def.id;
    item.dataset.slotId = legendSlotId;
    item.innerHTML = `
    <span class="legend-name">${def.label}</span>
    <button type="button" class="legend-btn legend-eye${eyeClass}" title="Toggle visibility">👁️</button>
    ${hasGear ? '<button type="button" class="legend-btn legend-gear" title="Settings">⚙️</button>' : ''}`;

    item.querySelector('.legend-eye')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleLegendVisibility(context, pane, def.id, legendSlotId);
    });

    item.querySelector('.legend-gear')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (def.id === 'trendlines') {
        openNavigatorPopup(pane, e.currentTarget, legendSlotId);
        return;
      }
      const wrap = getWrapForPane(context, pane);
      if (!wrap) return;
      if (def.kind === 'wozduh') {
        if (typeof hideRsxSettingsMenus === 'function') hideRsxSettingsMenus();
        if (typeof RiskController !== 'undefined') RiskController.hideMenu();
        const menu = WozduhController.getSettingsMenu(wrap);
        if (!menu) return;
        const willOpen = menu.hidden;
        WozduhController.hideMenus();
        if (willOpen && typeof openFloatingMenu === 'function') openFloatingMenu(menu, e.currentTarget);
      } else if (def.kind === 'rsx') {
        if (typeof WozduhController !== 'undefined') WozduhController.hideMenus();
        if (typeof RiskController !== 'undefined') RiskController.hideMenu();
        const menu = typeof getRsxSettingsMenu === 'function' ? getRsxSettingsMenu(wrap) : null;
        if (!menu) return;
        const willOpen = menu.hidden;
        if (typeof hideRsxSettingsMenus === 'function') hideRsxSettingsMenus();
        if (willOpen && typeof openFloatingMenu === 'function') openFloatingMenu(menu, e.currentTarget);
      }
    });

    return item;
  }

  function renderChartLegends(context) {
    syncPriceNavigatorLegend();
    void context;
  }

  function initLegends() {
    syncPriceNavigatorLegend();
  }

  function slotIdFromLegend(legendEl) {
    const host = legendEl && legendEl.closest && legendEl.closest('[data-slot-id]');
    const raw = host && host.getAttribute('data-slot-id');
    if (!raw) return null;
    return (typeof ChartSlot !== 'undefined' && ChartSlot.resolveId)
      ? ChartSlot.resolveId(raw)
      : String(raw);
  }

  const PRICE_NAV_LEGEND_SEL = '[data-pane-host="price"] > .chart-legend[data-pane="price"]';

  function priceNavigatorLegendElements(root) {
    const doc = root || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    return Array.from(doc.querySelectorAll(PRICE_NAV_LEGEND_SEL));
  }

  function applyNavLegendItemState(item, pref, supported, tf) {
    if (!item) return;
    const on = pref.visible !== false;
    item.classList.toggle('legend-item--hidden', !on);
    item.querySelector('.legend-eye')?.classList.toggle('legend-btn--off', !on);
    if (!supported) {
      item.classList.add('legend-item--unavailable');
      item.title = 'Navigator is unavailable on ' + (tf || 'this timeframe');
    } else {
      item.classList.remove('legend-item--unavailable');
      item.removeAttribute('title');
    }
  }

  function syncPriceNavigatorLegend() {
    if (typeof document === 'undefined') return;
    priceNavigatorLegendElements().forEach((legendEl) => {
      const slotId = slotIdFromLegend(legendEl);
      const existing = legendEl.querySelectorAll('[data-legend="trendlines"]');
      if (!slotId) {
        existing.forEach((n) => n.remove());
        return;
      }
      const pref = (typeof NavigatorPrefs !== 'undefined')
        ? NavigatorPrefs.loadSlotPref(slotId)
        : { enabled: false, visible: true };
      if (!pref.enabled) {
        existing.forEach((n) => n.remove());
        return;
      }
      const slotTf = (typeof ChartSlot !== 'undefined' && ChartSlot.timeframe)
        ? ChartSlot.timeframe(slotId)
        : '';
      const tf = slotTf || (typeof window !== 'undefined' ? window.currentTf : '');
      const supported = !tf
        || typeof NavigatorPrefs === 'undefined'
        || NavigatorPrefs.isNavigatorTfSupported(tf);
      const context = legendEl.dataset.context || 'live';
      if (!chartLegendState[context]) chartLegendState[context] = { price: {}, wozduh: {}, rsx: {} };
      if (!chartLegendState[context].price) chartLegendState[context].price = {};
      chartLegendState[context].price.trendlines = { visible: pref.visible !== false };
      let item = existing[0] || null;
      for (let i = 1; i < existing.length; i++) existing[i].remove();
      if (!item) {
        item = renderLegendItem(context, 'price', { id: 'trendlines', label: 'Nav', kind: 'trendlines' }, false, slotId);
        legendEl.appendChild(item);
      }
      applyNavLegendItemState(item, pref, supported, tf);
    });
    if (typeof LegendCollapse !== 'undefined' && LegendCollapse.refreshAll) LegendCollapse.refreshAll();
  }

  function navigatorSlotIds() {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.ids === 'function') {
      const ids = ChartSlot.ids();
      if (Array.isArray(ids) && ids.length) return ids;
    }
    return ['primary'];
  }

  function applyLivePresentation() {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.setNavigatorOverlay !== 'function') return;
    navigatorSlotIds().forEach((slotId) => {
      const id = (typeof ChartSlot !== 'undefined' && ChartSlot.resolveId)
        ? ChartSlot.resolveId(slotId)
        : String(slotId || 'primary');
      const enabled = typeof NavigatorPrefs === 'undefined' || typeof NavigatorPrefs.isEnabled !== 'function'
        || NavigatorPrefs.isEnabled(id);
      if (!enabled) {
        ChartAdapter.setNavigatorOverlay(id, null);
        return;
      }
      if (id === 'primary') {
        const result = (typeof window !== 'undefined') ? window.liveNavigatorResult : null;
        if (!result) return;
        ChartAdapter.setNavigatorOverlay('primary', result);
        return;
      }
      if (typeof Workspace !== 'undefined' && typeof Workspace.schedulerFor === 'function') {
        const sched = Workspace.schedulerFor(id);
        if (sched && typeof sched.markDirty === 'function') sched.markDirty({ mode: 'indicators' });
      }
    });
  }

  function decorateOverlay(args) {
    const slotId = (args && args.slotId) || activeSettingsSlotId || 'primary';
    const pref = (typeof NavigatorPrefs !== 'undefined')
      ? NavigatorPrefs.loadSlotPref(slotId)
      : { hhll: 'None', markerStyles: {} };
    const settings = loadNavigatorPaneSettings('price', slotId);
    const overlayOn = typeof NavigatorPrefs === 'undefined' || NavigatorPrefs.isVisible(slotId);
    let lines = args && args.lines ? args.lines.slice() : [];
    lines = filterNavigatorLinesByTerm(lines, 'price', slotId);
    let markers = args && args.markers ? args.markers : [];
    if (typeof NavigatorPrefs !== 'undefined' && NavigatorPrefs.filterMarkersForDisplay) {
      markers = NavigatorPrefs.filterMarkersForDisplay(markers, pref);
    } else {
      markers = filterNavigatorMarkersByHHLL(markers, 'price', slotId);
    }
    if (!overlayOn) {
      lines = [];
      markers = [];
    }
    return {
      lines,
      markers,
      linesVisible: overlayOn && settings.linesVisible !== false,
      backgroundVisible: overlayOn && settings.backgroundVisible !== false && Array.isArray(args && args.zones) && args.zones.length > 0,
    };
  }

  const NAV_TIPS = {
    long: 'Long layer: swing length (default 60) finds larger structures. Uses solid trendlines. Less sensitive to small swings.',
    medium: 'Medium layer: swing length (default 30) finds intermediate structures. Uses dashed trendlines.',
    short: 'Short layer: swing length (default 10) finds local structures. Uses dotted trendlines and reacts sooner.',
    length: 'Length is the swing lookback for that layer (LuxAlgo left+right pivot window). Larger values skip smaller pivots. It is a bar count, not a time duration.',
    term: 'Term HH/LL selects which layer reports HH/LL, companion previous H/L, and bar/background. Enabled Long/Medium/Short still draw their own trendlines and wick-break dots.',
    closeBreakTerm: 'Term Close Break selects which enabled trendline layer displays Close Break markers. Other enabled layers continue to draw their own trendlines and Wick Break markers. If that length is off, no Close Break dots are substituted from another length.',
    momentum: 'Optional close-break filter. Bars is the ATR period. Percent is the minimum true-range vs ATR (TR >= ATR × Percent/100) required before a close through the line counts as a break. Off = no extra filter. Does not change HH/LL detection.',
    timeHold: 'Optional close-break confirmation. Count consecutive closes beyond the line, including the first close-beyond bar. Time Hold = 3 confirms on the third consecutive close. If price returns to the original side, the pending break is cancelled. Off = break on the first qualifying close. Does not change HH/LL detection.',
  };

  function init() {
    initPopupOkHandlers();
    syncPriceNavigatorLegend();
  }

  function filterNavigatorLinesByTerm(lines, pane, slotId) {
    const slot = slotId || activeSettingsSlotId || 'primary';
    const settings = loadNavigatorPaneSettings(pane, slot);
    const allowed = [];
    if (settings.useLong !== false) allowed.push('solid');
    if (settings.useMedium !== false) allowed.push('dashed');
    if (settings.useShort !== false) allowed.push('dotted');
    if (allowed.length === 0) return lines || [];
    return (lines || []).filter((line) => {
      const style = String(line.style || 'solid').toLowerCase();
      return allowed.includes(style);
    });
  }

  function filterNavigatorMarkersByHHLL(markers, pane, slotId) {
    const slot = slotId || activeSettingsSlotId || 'primary';
    const mode = (typeof NavigatorPrefs !== 'undefined')
      ? NavigatorPrefs.hhllMode(slot)
      : (loadNavigatorPaneSettings(pane, getContext()).hhll || 'None');
    if (typeof NavigatorPrefs !== 'undefined' && NavigatorPrefs.filterMarkersByHHLL) {
      return NavigatorPrefs.filterMarkersByHHLL(markers, mode);
    }
    if (mode === 'None') return [];
    return markers || [];
  }

  function buildNavigatorMarkers(navigatorData, candles, pane = 'price') {
    const filtered = filterNavigatorMarkersByHHLL(navigatorData?.markers, pane);
    const markers = [];
    filtered.forEach((m) => {
      const time = navigatorMsToChartSec(m.time) ?? navigatorBarIndexToTime(m.index, candles);
      if (time == null) return;
      const type = String(m.type || m.text || '').trim();
      const confirmedAt = navigatorMsToChartSec(m.confirmedAt);
      const layer = m.layer || '';
      const kind = (typeof NavigatorPrefs !== 'undefined' && NavigatorPrefs.markerKind)
        ? NavigatorPrefs.markerKind(m)
        : type;
      if (kind === 'HH') {
        markers.push({
          time,
          confirmedAt,
          layer,
          position: 'aboveBar',
          shape: 'circle',
          text: 'HH',
          color: '#ffffff',
          size: 0,
        });
      } else if (kind === 'LL') {
        markers.push({
          time,
          confirmedAt,
          layer,
          position: 'belowBar',
          shape: 'circle',
          text: 'LL',
          color: '#ffffff',
          size: 0,
        });
      } else if (kind === 'Prev') {
        markers.push({
          time,
          confirmedAt,
          layer,
          position: 'inBar',
          shape: 'circle',
          color: '#ffffff',
          size: 1,
        });
      }
    });
    return markers.sort((a, b) => a.time - b.time);
  }

  function navigatorHasBarColors(barColors) {
    if (Array.isArray(barColors)) return barColors.length > 0;
    if (barColors && typeof barColors === 'object') return Object.keys(barColors).length > 0;
    return false;
  }

  function navigatorResultHasContent(dto) {
    if (!dto) return false;
    return (dto.lines?.length > 0)
      || (dto.markers?.length > 0)
      || navigatorHasBarColors(dto.barColors)
      || (dto.backgroundZones?.length > 0);
  }

  function resolveNavigatorResults(result) {
    if (!result) return {};

    if (result.navigators && typeof result.navigators === 'object') {
      const keys = Object.keys(result.navigators);
      if (keys.length > 0) {
        return result.navigators;
      }
    }

    const legacy = result.navigatorData || result.navigatorPrice;
    if (navigatorResultHasContent(legacy)) {
      return { price: legacy };
    }

    return {};
  }

  if (typeof window !== 'undefined') {
    window.getNavigatorPluginForPane = getNavigatorPluginForPane;
    window.normalizeMtfPeriod = normalizeMtfPeriod;
    window.mtfPeriodsEqual = mtfPeriodsEqual;
    window.getMtfPeriodColor = getMtfPeriodColor;
    window.resolveChartTfForNavigator = resolveChartTfForNavigator;
    window.getActiveMtfPeriods = getActiveMtfPeriods;
    window.groupNavigatorLinesByInterval = groupNavigatorLinesByInterval;
    window.getNavigatorPaneSettingsFromUI = getNavigatorPaneSettingsFromUI;
    window.isNavigatorPaneEnabled = isNavigatorPaneEnabled;
    window.filterNavigatorLinesByTerm = filterNavigatorLinesByTerm;
    window.filterNavigatorMarkersByHHLL = filterNavigatorMarkersByHHLL;
    window.buildNavigatorMarkers = buildNavigatorMarkers;
    window.navigatorHasBarColors = navigatorHasBarColors;
    window.resolveNavigatorResults = resolveNavigatorResults;
  }

  return {
    init,
    initLegends,
    getNavigatorPayload,
    getMtfSyncSettings,
    getContext,
    onSettingsChanged,
    notifySettingsChanged,
    flushSettingsChanged,
    renderChartLegends,
    hideAllPopups,
    confirmOutsideClose: confirmAndHideNavigatorPopup,
    activeSettingsSlot() { return resolveSettingsSlot(activeSettingsSlotId); },
    seedPaneSettingsFromDefault(slotId) {
      if (typeof NavigatorPrefs === 'undefined' || typeof NavigatorPrefs.loadDefault !== 'function') return;
      const id = resolveSettingsSlot(slotId);
      const key = navigatorSettingsStorageKey('price', id);
      try {
        if (localStorage.getItem(key)) return;
      } catch { return; }
      const saved = NavigatorPrefs.loadDefault();
      if (!saved || !saved.calc) return;
      saveNavigatorPaneSettings('price', saved.calc, id);
    },
    openNavigatorPopup,
    syncPriceNavigatorLegend,
    slotIdFromLegend,
    priceNavigatorLegendElements,
    PRICE_NAV_LEGEND_SEL,
    decorateOverlay,
    applyLivePresentation,
    consumeDirtyState: () => {
      const isDirty = _dirtyState.live;
      _dirtyState.live = false;
      return isDirty;
    },
  };
})();

if (typeof window !== 'undefined') {
  window.NavigatorController = NavigatorController;
}
