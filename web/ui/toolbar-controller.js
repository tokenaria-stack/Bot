/**
 * Phase 19.5.6 — Status bar, toolbar toggles, and live overlays.
 */
const ToolbarController = (() => {
  let cachedSandboxMode = false;

  function setTextIfChanged(el, next) {
    if (el && el.textContent !== next) el.textContent = next;
  }

  function fmtVolume(v) {
    if (!Number.isFinite(v) || v <= 0) return '—';
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)} B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)} M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(2)} K`;
    return v.toFixed(2);
  }

  function updateHeaderData(state) {
    if (!state) return;

    if (typeof state.sandboxMode !== 'undefined') {
      cachedSandboxMode = !!state.sandboxMode;
    }
    const isSandbox = typeof state.sandboxMode !== 'undefined'
      ? !!state.sandboxMode
      : cachedSandboxMode;

    if (state.symbol) {
      setTextIfChanged(document.getElementById('symbol'), state.symbol || 'BTCUSDT');
    }

    const sandboxEl = document.getElementById('sandbox-badge');
    if (sandboxEl && sandboxEl.classList.contains('active') !== isSandbox) {
      sandboxEl.classList.toggle('active', isSandbox);
    }
  }

  function updateRsxValue() { /* RSX tip DOM removed — no per-tick HTML */ }

  function updateOscHeader() { /* oscillator tip DOM removed */ }

  function setBuffering(isVisible) {
    const el = document.getElementById('orderflow-buffer');
    if (!el) return;
    el.style.display = isVisible ? 'flex' : 'none';
  }

  function updateVolume(candles) {
    const el = document.getElementById('volume-val');
    if (!el || !candles?.length) return;
    const last = candles[candles.length - 1];
    el.textContent = fmtVolume(last.volume);
    el.style.color = last.close >= last.open
      ? ((typeof ChartTheme !== 'undefined') ? ChartTheme.bull : TV.green)
      : ((typeof ChartTheme !== 'undefined') ? ChartTheme.bear : TV.red);
  }

  function setRulerActive(active) {
    const btn = document.getElementById('ruler-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function setTrendlineActive(active) {
    const btn = document.getElementById('trendline-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function setFibActive(active) {
    const btn = document.getElementById('fib-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function setFrvpActive(active) {
    const btn = document.getElementById('frvp-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function setDrawOnAllChartsActive(on) {
    const btn = document.getElementById('sync-drawings-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? 'Stop syncing drawings across charts' : 'Sync drawings across charts';
    btn.setAttribute('aria-label', btn.title);
  }

  function setHideDrawingsActive(hidden) {
    const btn = document.getElementById('hide-drawings-btn');
    if (!btn) return;
    btn.classList.toggle('active', !!hidden);
    btn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
    btn.title = hidden ? 'Show all drawings' : 'Hide all drawings';
    btn.setAttribute('aria-label', btn.title);
  }

  function init() {
    if (typeof SettingsRenderer !== 'undefined') {
      SettingsRenderer.initToolbarToggles('live');
    }

    const rulerBtn = document.getElementById('ruler-btn');
    if (rulerBtn) {
      rulerBtn.addEventListener('click', () => {
        if (typeof toggleRuler === 'function') toggleRuler();
        else if (typeof ChartAdapter !== 'undefined' && ChartAdapter.toggleRuler) ChartAdapter.toggleRuler();
      });
    } else {
      console.warn('[ToolbarController] #ruler-btn not found');
    }

    const trendBtn = document.getElementById('trendline-btn');
    if (trendBtn) {
      trendBtn.addEventListener('click', () => {
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.toggleTrendline === 'function') {
          ChartAdapter.toggleTrendline();
        }
      });
    }

    const fibBtn = document.getElementById('fib-btn');
    if (fibBtn) {
      fibBtn.addEventListener('click', () => {
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.toggleFib === 'function') {
          ChartAdapter.toggleFib();
        }
      });
    }

    const frvpBtn = document.getElementById('frvp-btn');
    if (frvpBtn) {
      frvpBtn.addEventListener('click', () => {
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.toggleFrvp === 'function') {
          ChartAdapter.toggleFrvp();
        }
      });
    }

    const syncBtn = document.getElementById('sync-drawings-btn');
    if (syncBtn) {
      syncBtn.addEventListener('click', () => {
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.toggleDrawOnAllCharts === 'function') {
          ChartAdapter.toggleDrawOnAllCharts();
        }
      });
      if (typeof DrawingController !== 'undefined' && typeof DrawingController.isDrawOnAllCharts === 'function') {
        setDrawOnAllChartsActive(!!DrawingController.isDrawOnAllCharts());
      }
    }

    const hideBtn = document.getElementById('hide-drawings-btn');
    if (hideBtn) {
      hideBtn.addEventListener('click', () => {
        if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.toggleHideDrawings === 'function') {
          ChartAdapter.toggleHideDrawings();
        }
      });
      if (typeof DrawingController !== 'undefined' && typeof DrawingController.isHidden === 'function') {
        setHideDrawingsActive(!!DrawingController.isHidden('primary'));
      }
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (window.paneLayout && typeof window.paneLayout.getFullscreen === 'function'
        && window.paneLayout.getFullscreen()) {
        window.paneLayout.setFullscreen(null);
        return;
      }
      if (document.querySelector('.fullscreen-pane')) {
        if (window.paneLayout && typeof window.paneLayout.setFullscreen === 'function') {
          window.paneLayout.setFullscreen(null);
        } else if (typeof exitFullscreenPane === 'function') {
          exitFullscreenPane();
        }
        return;
      }
      if (typeof InteractionController !== 'undefined' && InteractionController.onCancel) {
        if ((typeof DrawingController !== 'undefined' && (
          DrawingController.isArmed('primary')
          || DrawingController.getSelection('primary')
          || DrawingController.getToolState('primary').drag
        )) || (typeof RulerController !== 'undefined' && RulerController.isActive())) {
          InteractionController.onCancel();
          return;
        }
      }
      if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resetTrendlineTool === 'function'
        && typeof DrawingController !== 'undefined' && DrawingController.isArmed('primary')) {
        ChartAdapter.resetTrendlineTool();
        return;
      }
      if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.resetRuler === 'function'
        && typeof RulerController !== 'undefined' && RulerController.isActive()) {
        ChartAdapter.resetRuler();
      } else if (typeof ruler !== 'undefined' && ruler.active && typeof resetRuler === 'function') {
        resetRuler();
      }
    });
  }

  return {
    init,
    updateHeaderData,
    updateRsxValue,
    updateOscHeader,
    setBuffering,
    updateVolume,
    setRulerActive,
    setTrendlineActive,
    setFibActive,
    setFrvpActive,
    setHideDrawingsActive,
    setDrawOnAllChartsActive,
    getSandboxMode: () => cachedSandboxMode,
  };
})();

window.ToolbarController = ToolbarController;
