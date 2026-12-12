/**
 * DRAWING-OBJECT-SETTINGS-V1 — one document-level object toolbar.
 * Not an indicator-settings-menu. Position is UI state only.
 */
const DrawingObjectChrome = (() => {
  const LS_UI = 'dashboard_drawing_chrome_ui_v1';
  let dialogOpen = false;
  let bound = false;
  let syncing = false;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  let left = 0;
  let top = 0;
  let toolbarPlaced = false;

  function readUi() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(LS_UI);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeUi(patch) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(LS_UI, JSON.stringify({ ...readUi(), ...patch }));
    } catch { /* quota / private */ }
  }

  function clampPos(x, y, w, h) {
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - h - 8);
    return {
      left: Math.max(8, Math.min(Number(x) || 8, maxL)),
      top: Math.max(8, Math.min(Number(y) || 8, maxT)),
    };
  }

  function bar() {
    return document.getElementById('drawing-object-toolbar');
  }

  function writable() {
    if (typeof DrawingController === 'undefined' || typeof DrawingController.lastWritableSelection !== 'function') {
      return null;
    }
    return DrawingController.lastWritableSelection();
  }

  function drawingOf(sel) {
    if (!sel) return null;
    return DrawingController.get(sel.slotId, sel.drawingId);
  }

  function setQuickEnabled(on) {
    const el = bar();
    if (!el) return;
    el.classList.toggle('is-dialog-locked', !on);
    el.querySelectorAll('[data-obj-quick]').forEach((n) => {
      n.disabled = !on;
    });
  }

  function hide() {
    const el = bar();
    if (el) el.hidden = true;
  }

  function fillControls(d) {
    const el = bar();
    if (!el || !d) return;
    const color = el.querySelector('[data-obj="color"]');
    const widthWrap = el.querySelector('[data-obj-width-wrap]');
    const width = el.querySelector('[data-obj="width"]');
    let hex = '#089981';
    let w = 2;
    let showWidth = true;
    if (d.type === 'trendline') {
      hex = (d.style && d.style.color) || hex;
      w = (d.style && d.style.width) || 2;
    } else if (d.type === 'fib_retracement') {
      const lv = (d.style && d.style.levels && d.style.levels[0]) || {};
      hex = lv.color || '#787b86';
      w = lv.width || 1;
    } else if (d.type === 'fixed_range_volume_profile') {
      hex = (d.style && d.style.boxColor) || '#2962ff';
      showWidth = false;
    }
    if (color) color.value = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#089981';
    if (width) width.value = String(w);
    if (widthWrap) widthWrap.hidden = !showWidth;
  }

  function applyQuick(key, value) {
    if (dialogOpen) return;
    const sel = writable();
    if (!sel) return;
    const d = drawingOf(sel);
    if (!d) return;
    if (d.type === 'trendline') {
      DrawingController.updateStyle(sel.slotId, sel.drawingId, { [key]: value });
      return;
    }
    if (d.type === 'fib_retracement') {
      const levels = (d.style.levels || []).map((l) => ({ ...l }));
      levels.forEach((l) => {
        if (key === 'color') {
          l.color = value;
          l.fillColor = value;
        }
        if (key === 'width') l.width = value;
      });
      DrawingController.updateStyle(sel.slotId, sel.drawingId, { levels });
      return;
    }
    if (d.type === 'fixed_range_volume_profile' && key === 'color') {
      DrawingController.updateStyle(sel.slotId, sel.drawingId, { boxColor: value });
    }
  }

  function removeSelected() {
    const sel = writable();
    if (!sel) return;
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.discardDrawingDialogs === 'function'
      && ChartAdapter.drawingSettingsOpen && ChartAdapter.drawingSettingsOpen()) {
      ChartAdapter.discardDrawingDialogs();
    }
    DrawingController.deleteSelected(sel.slotId);
  }

  function openSettings() {
    const sel = writable();
    if (!sel || typeof ChartAdapter === 'undefined') return;
    const d = drawingOf(sel);
    if (!d) return;
    if (d.type === 'trendline' && ChartAdapter.openTrendSettings) {
      ChartAdapter.openTrendSettings(sel.slotId, sel.drawingId);
    } else if (d.type === 'fib_retracement' && ChartAdapter.openFibSettings) {
      ChartAdapter.openFibSettings(sel.slotId, sel.drawingId);
    } else if (d.type === 'fixed_range_volume_profile' && ChartAdapter.openFrvpSettings) {
      ChartAdapter.openFrvpSettings(sel.slotId, sel.drawingId);
    }
  }

  function show(d) {
    const el = bar();
    if (!el || !d) return;
    fillControls(d);
    el.style.position = 'fixed';
    el.hidden = false;
    const w = el.offsetWidth || 160;
    const h = el.offsetHeight || 36;
    if (!toolbarPlaced) {
      const saved = readUi().toolbar;
      if (saved && Number.isFinite(Number(saved.left)) && Number.isFinite(Number(saved.top))) {
        const p = clampPos(saved.left, saved.top, w, h);
        left = p.left;
        top = p.top;
      } else {
        left = Math.max(8, window.innerWidth - w - 16);
        top = 12;
      }
      toolbarPlaced = true;
    } else {
      const p = clampPos(left, top, w, h);
      left = p.left;
      top = p.top;
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    setQuickEnabled(!dialogOpen);
  }

  function openDialogDrawingId() {
    const ids = ['trend-settings', 'fib-settings', 'frvp-settings'];
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (el && !el.hidden) return el.dataset.drawingId || null;
    }
    return null;
  }

  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      const sel = writable();
      const openId = openDialogDrawingId();
      if (openId && (!sel || sel.drawingId !== openId)
        && typeof ChartAdapter !== 'undefined' && ChartAdapter.discardDrawingDialogs) {
        ChartAdapter.discardDrawingDialogs();
      }
      if (!sel) {
        hide();
        return;
      }
      const d = drawingOf(sel);
      if (!d) {
        hide();
        return;
      }
      if (typeof DrawingController.isHidden === 'function' && DrawingController.isHidden(sel.slotId)) {
        hide();
        return;
      }
      show(d);
    } finally {
      syncing = false;
    }
  }

  function onMove(e) {
    if (!dragging) return;
    const el = bar();
    if (!el) return;
    const w = el.offsetWidth || 160;
    const h = el.offsetHeight || 36;
    left = Math.max(8, Math.min(startLeft + (e.clientX - startX), window.innerWidth - w - 8));
    top = Math.max(8, Math.min(startTop + (e.clientY - startY), window.innerHeight - h - 8));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function stopDrag() {
    if (!dragging) return;
    dragging = false;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', stopDrag);
    writeUi({ toolbar: { left, top } });
  }

  function placeDialog(panel) {
    if (!panel) return;
    panel.style.position = 'fixed';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.zIndex = '21000';
    panel.hidden = false;
    const w = panel.offsetWidth || 320;
    const h = panel.offsetHeight || 280;
    const saved = readUi().dialog;
    let pos;
    if (saved && Number.isFinite(Number(saved.left)) && Number.isFinite(Number(saved.top))) {
      pos = clampPos(saved.left, saved.top, w, h);
    } else {
      pos = {
        left: Math.max(8, Math.round((window.innerWidth - w) / 2)),
        top: Math.max(8, Math.round((window.innerHeight - h) / 2)),
      };
    }
    panel.style.left = `${pos.left}px`;
    panel.style.top = `${pos.top}px`;
    const handle = panel.querySelector('.indicator-settings-menu__drag-handle');
    if (handle && !handle._chromePosBound) {
      handle._chromePosBound = true;
      handle.addEventListener('mousedown', () => {
        const onUp = () => {
          document.removeEventListener('mouseup', onUp);
          if (panel.hidden) return;
          const r = panel.getBoundingClientRect();
          writeUi({ dialog: { left: Math.round(r.left), top: Math.round(r.top) } });
        };
        document.addEventListener('mouseup', onUp);
      });
    }
  }

  function init() {
    const el = bar();
    if (!el || bound) return;
    bound = true;
    const handle = el.querySelector('[data-obj-drag]');
    if (handle) {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = left;
        startTop = top;
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', stopDrag);
      });
    }
    el.querySelector('[data-obj="color"]')?.addEventListener('input', (e) => {
      applyQuick('color', e.target.value);
    });
    el.querySelector('[data-obj="width"]')?.addEventListener('change', (e) => {
      applyQuick('width', Number(e.target.value));
    });
    el.querySelector('[data-obj="gear"]')?.addEventListener('click', () => openSettings());
    el.querySelector('[data-obj="trash"]')?.addEventListener('click', () => removeSelected());
    sync();
  }

  return {
    init,
    sync,
    onDialogOpened() {
      dialogOpen = true;
      setQuickEnabled(false);
    },
    onDialogClosed() {
      dialogOpen = false;
      setQuickEnabled(true);
      sync();
    },
    isDialogOpen() { return dialogOpen; },
    placeDialog,
  };
})();

if (typeof window !== 'undefined') window.DrawingObjectChrome = DrawingObjectChrome;
if (typeof module !== 'undefined' && module.exports) module.exports = DrawingObjectChrome;
