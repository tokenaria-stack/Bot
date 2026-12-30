/**
 * Phase 19.5.5 — RSX indicator settings menus (live).
 */
const RsxController = (() => {
  let liveSettings = defaultRsxSettings();
  let settingsChangedCallbacks = [];
  const DEFAULT_KEY = 'dashboard_rsx_settings_default_v1';

  function contextFromWrap() {
    return 'live';
  }

  function getWrap() {
    return document.getElementById('rsx-wrap');
  }

  function getSettingsMenu(wrap) {
    if (!wrap) return null;
    return wrap.querySelector('.indicator-settings-menu');
  }

  function getSettingsState() {
    return liveSettings;
  }

  function storageKey() {
    return LS_RSX_SETTINGS_LIVE_KEY;
  }

  function setSettings(context, settings) {
    const normalized = normalizeRsxSettingsFromAPI(settings, liveSettings);
    liveSettings = normalized;
    return normalized;
  }

  function persist(context, settings) {
    localStorage.setItem(storageKey(context), JSON.stringify(settings));
  }

  function storageOf(store) {
    if (store) return store;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function loadDefault(store) {
    const s = storageOf(store);
    if (!s || typeof s.getItem !== 'function') return null;
    let raw = null;
    try { raw = JSON.parse(s.getItem(DEFAULT_KEY) || 'null'); } catch { raw = null; }
    if (!raw || typeof raw !== 'object') return null;
    return normalizeRsxSettingsFromAPI(raw, defaultRsxSettings());
  }

  function saveDefault(settings, store) {
    const next = normalizeRsxSettingsFromAPI(settings, defaultRsxSettings());
    const s = storageOf(store);
    if (s && typeof s.setItem === 'function') s.setItem(DEFAULT_KEY, JSON.stringify(next));
    return loadDefault(store) || next;
  }

  function visFlags(settings) {
    if (typeof rsxVisibilityFlagsFrom === 'function') {
      return rsxVisibilityFlagsFrom(settings, defaultRsxSettings());
    }
    return {
      show_tv_div: settings && settings.show_tv_div !== false,
      show_tv_pivot: settings && settings.show_tv_pivot !== false,
      show_zz_div: settings && settings.show_zz_div !== false,
      show_fractal_div_a: settings && settings.show_fractal_div_a !== false,
      show_fractal_div_b: settings && settings.show_fractal_div_b !== false,
      show_fractal_div_c: settings && settings.show_fractal_div_c !== false,
      show_fractal_div: settings && settings.show_fractal_div !== false,
      show_fractal_pivot: settings && settings.show_fractal_pivot !== false,
    };
  }

  function saveDefaultKeepingCalc(visSource, store) {
    const prev = loadDefault(store) || getSettings('live');
    return saveDefault({ ...prev, ...visFlags(visSource) }, store);
  }

  function applyDefaultToLive() {
    const saved = loadDefault();
    if (!saved) return null;
    const applied = setSettings('live', saved);
    persist('live', applied);
    applyToMenu('live', applied);
    notifySettingsChanged('live');
    if (typeof wsSubscribeTf === 'function' && typeof window !== 'undefined') {
      wsSubscribeTf(window.currentTf);
    }
    paintLiveRsxVisibility();
    return applied;
  }

  function loadFromStorage(context) {
    try {
      const raw = localStorage.getItem(storageKey(context));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return setSettings(context, parsed);
        }
      }
    } catch {
      /* use defaults */
    }

    if (context === 'live') {
      const migrated = defaultRsxSettings();
      try {
        const lb = parseInt(localStorage.getItem(LS_RSX_LOOKBACK_KEY), 10);
        const sl = parseInt(localStorage.getItem(LS_RSX_SIGNAL_LENGTH_KEY), 10);
        const len = parseInt(localStorage.getItem(LS_RSX_LENGTH_KEY), 10);
        if (Number.isFinite(lb)) migrated.div_lookback = clampRsxDivLookback(lb);
        if (Number.isFinite(sl)) migrated.signal_length = clampRsxSignalLength(sl);
        if (Number.isFinite(len)) migrated.length = clampRsxLength(len);
      } catch {
        /* noop */
      }
      return setSettings('live', migrated);
    }

    return setSettings(context, defaultRsxSettings());
  }

  function readFloatDeltaInput(el, fallback = 0) {
    if (!el) return fallback;
    const parse = typeof parseRsxDecimal === 'function' ? parseRsxDecimal : (v, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fb;
    };
    const n = parse(el.value, fallback);
    if (!Number.isFinite(n)) return fallback;
    return n < 0 ? 0 : n;
  }

  function readSettingsFromMenu(contextOrWrap, context = 'live') {
    const wrap = typeof contextOrWrap === 'string'
      ? getWrap(contextOrWrap)
      : (contextOrWrap?.id === 'rsx-wrap'
        ? contextOrWrap
        : contextOrWrap?.closest?.('.rsx-wrap') || contextOrWrap);
    const ctx = typeof contextOrWrap === 'string' ? contextOrWrap : (context || contextFromWrap(wrap));
    const defaults = getSettingsState(ctx);
    if (!wrap) return coerceRsxSettingsForAPI({ ...defaults }, defaults);
    const source = wrap.querySelector('.rsx-source-select')?.value || defaults.source;
    const vis = {};
    wrap.querySelectorAll('.rsx-vis-chk').forEach((el) => {
      const key = el.getAttribute('data-vis-key');
      if (key) vis[key] = el.checked;
    });
    const readInt = (sel, clampFn, fallback) => {
      const raw = wrap.querySelector(sel)?.value;
      if (raw == null || String(raw).trim() === '') return fallback;
      return clampFn(raw);
    };
    return coerceRsxSettingsForAPI({
      length: readInt('.rsx-length-input', clampRsxLength, defaults.length),
      div_lookback: readInt('.rsx-div-lookback-input', clampRsxDivLookback, defaults.div_lookback),
      signal_length: readInt('.rsx-signal-length-input', clampRsxSignalLength, defaults.signal_length),
      source: source === 'close' ? 'close' : 'hlc3',
      pivot_radius: readInt('.rsx-pivot-radius-input', clampRsxPivotRadius, defaults.pivot_radius),
      min_price_delta_ratio: readFloatDeltaInput(
        wrap.querySelector('.rsx-min-price-delta-input'),
        defaults.min_price_delta_ratio ?? 0,
      ),
      min_osc_delta: readFloatDeltaInput(
        wrap.querySelector('.rsx-min-osc-delta-input'),
        defaults.min_osc_delta ?? 0,
      ),
      price_equal_tolerance: readFloatDeltaInput(
        wrap.querySelector('.rsx-price-equal-input'),
        defaults.price_equal_tolerance ?? 0.001,
      ),
      osc_equal_tolerance: readFloatDeltaInput(
        wrap.querySelector('.rsx-osc-equal-input'),
        defaults.osc_equal_tolerance ?? 0.001,
      ),
      ...rsxVisibilityFlagsFrom(vis, defaults),
    }, defaults);
  }

  function applyToMenu(context, settings, defaults = defaultRsxSettings()) {
    const wrap = getWrap(context);
    if (!wrap || !settings) return;
    const s = normalizeRsxSettingsFromAPI(settings, defaults);
    const lengthEl = wrap.querySelector('.rsx-length-input');
    const lookbackEl = wrap.querySelector('.rsx-div-lookback-input');
    const signalEl = wrap.querySelector('.rsx-signal-length-input');
    const sourceEl = wrap.querySelector('.rsx-source-select');
    const pivotEl = wrap.querySelector('.rsx-pivot-radius-input');
    const minPriceDeltaEl = wrap.querySelector('.rsx-min-price-delta-input');
    const minOscDeltaEl = wrap.querySelector('.rsx-min-osc-delta-input');
    const priceEqEl = wrap.querySelector('.rsx-price-equal-input');
    const oscEqEl = wrap.querySelector('.rsx-osc-equal-input');
    const focused = typeof document !== 'undefined' ? document.activeElement : null;
    const write = (el, value) => {
      if (!el || !Number.isFinite(value)) return;
      if (focused && el === focused) return;
      el.value = String(value);
    };
    write(lengthEl, s.length);
    write(lookbackEl, s.div_lookback);
    write(signalEl, s.signal_length);
    if (sourceEl && s.source && sourceEl !== focused) sourceEl.value = s.source;
    write(pivotEl, s.pivot_radius);
    write(minPriceDeltaEl, s.min_price_delta_ratio);
    write(minOscDeltaEl, s.min_osc_delta);
    write(priceEqEl, s.price_equal_tolerance);
    write(oscEqEl, s.osc_equal_tolerance);
    wrap.querySelectorAll('.rsx-vis-chk').forEach((el) => {
      const key = el.getAttribute('data-vis-key');
      if (key && typeof s[key] === 'boolean') el.checked = s[key];
    });
  }

  function syncFromMenu(context) {
    const settings = readSettingsFromMenu(context);
    const applied = setSettings(context, settings);
    persist(context, applied);
    applyToMenu(context, applied);
    return applied;
  }

  function getSettings(context = 'live') {
    return { ...getSettingsState(context) };
  }

  function notifySettingsChanged(context) {
    const settings = getSettings(context);
    settingsChangedCallbacks.forEach((cb) => {
      try {
        cb(settings, context);
      } catch (err) {
        console.warn('[RsxController] settingsChanged callback failed:', err);
      }
    });
  }

  function onSettingsChanged(callback) {
    if (typeof callback === 'function') settingsChangedCallbacks.push(callback);
  }

  function hideMenus() {
    document.querySelectorAll('.rsx-wrap .indicator-settings-menu').forEach((menu) => {
      menu.hidden = true;
    });
  }

  function paintLiveRsxVisibility() {
    if (typeof Workspace !== 'undefined' && typeof Workspace.paintSlotRsx === 'function') {
      Workspace.paintSlotRsx('primary');
    }
  }

  function refreshPivotsOnChart(context) {
    const settings = readSettingsFromMenu(context);
    const applied = setSettings(context, settings);
    persist(context, applied);
    paintLiveRsxVisibility();
  }

  async function saveSettingsFromMenu(menu, context) {
    if (!menu) return;
    const active = document.activeElement;
    if (active && menu.contains(active) && typeof active.blur === 'function') {
      active.blur();
    }
    try {
      if (typeof flushRsxSettingsSync === 'function') {
        // Figma-style: flush pending or no-op if already synced; always close.
        await flushRsxSettingsSync('live');
      } else if (typeof syncRsxIndicatorSettings === 'function') {
        await syncRsxIndicatorSettings('live');
      } else {
        syncFromMenu('live');
      }
    } finally {
      menu.hidden = true;
    }
  }

  function init() {
    loadFromStorage('live');
    applyToMenu('live', liveSettings);

    const rsxNumericSelector = [
      '.rsx-length-input', '.rsx-div-lookback-input', '.rsx-signal-length-input',
      '.rsx-pivot-radius-input', '.rsx-min-price-delta-input', '.rsx-min-osc-delta-input',
      '.rsx-price-equal-input', '.rsx-osc-equal-input',
    ].join(', ');
    const rsxFieldSelector = rsxNumericSelector + ', .rsx-source-select, .rsx-vis-chk';
    document.querySelectorAll('.rsx-wrap').forEach((wrap) => {
      const toggle = wrap.querySelector('.rsx-settings-toggle');
      const menu = getSettingsMenu(wrap);
      if (!menu) return;

      const context = contextFromWrap(wrap);
      if (!menu.querySelector('.rsx-global-notice')) {
        const notice = document.createElement('p');
        notice.className = 'rsx-global-notice';
        notice.textContent = 'RSX calculation settings — applies to all charts';
        menu.insertBefore(notice, menu.firstChild);
      }
      if (typeof initFloatingMenuDrag === 'function') initFloatingMenuDrag(menu);

      toggle?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof WozduhController !== 'undefined') WozduhController.hideMenus();
        if (typeof RiskController !== 'undefined') RiskController.hideMenu();
        const willOpen = menu.hidden;
        hideMenus();
        if (willOpen && typeof openFloatingMenu === 'function') openFloatingMenu(menu, toggle);
        else menu.hidden = true;
      });

      menu.querySelectorAll(rsxFieldSelector).forEach((el) => {
        if (el.classList.contains('rsx-vis-chk')) {
          el.addEventListener('change', () => {
            const settings = readSettingsFromMenu(context);
            setSettings(context, settings);
            persist(context, settings);
            paintLiveRsxVisibility();
          });
          return;
        }
        if (el.classList.contains('rsx-source-select')) {
          el.addEventListener('change', () => notifySettingsChanged(context));
          return;
        }
        el.addEventListener('change', () => notifySettingsChanged(context));
        el.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          el.blur();
        });
        el.addEventListener('input', (e) => {
          const t = e.inputType || '';
          if (t === 'insertText' || t === 'insertFromPaste' || t === 'insertFromDrop'
            || t === 'deleteContentBackward' || t === 'deleteContentForward'
            || t === 'deleteByCut' || t === 'insertCompositionText') {
            return;
          }
          if (t === '' && document.activeElement === el) return;
          notifySettingsChanged(context);
        });
      });

      menu.addEventListener('mousedown', (e) => e.stopPropagation());
      menu.addEventListener('click', (e) => e.stopPropagation());

      menu.querySelector('.rsx-save-btn')?.addEventListener('click', async () => {
        await saveSettingsFromMenu(menu, context);
      });

      if (wrap.id === 'rsx-wrap') {
        const applyDef = menu.querySelector('[data-rsx-default]');
        if (applyDef) applyDef.disabled = !loadDefault();
        menu.querySelector('[data-rsx-save-default]')?.addEventListener('click', () => {
          saveDefault(readSettingsFromMenu(wrap, 'live') || getSettings('live'));
          if (applyDef) applyDef.disabled = !loadDefault();
        });
        applyDef?.addEventListener('click', () => {
          applyDefaultToLive();
        });
      }
    });
  }

  return {
    init,
    getSettings,
    onSettingsChanged,
    hideMenus,
    setSettings,
    applyToMenu,
    syncFromMenu,
    readSettingsFromMenu,
    persist,
    loadFromStorage,
    DEFAULT_KEY,
    loadDefault,
    saveDefault,
    saveDefaultKeepingCalc,
    applyDefaultToLive,
    visFlags,
  };
})();

if (typeof window !== 'undefined') {
  window.RsxController = RsxController;
  window.hideRsxSettingsMenus = () => RsxController.hideMenus();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RsxController;
}
