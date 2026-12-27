/**
 * TOOL-DOCK-SHELL-V1. Right rail. Destinations: Star Lens | Star Microscope.
 * Does not own Star/Lens/Evaluate. One #star-inspection chrome.
 */
const ToolDock = (() => {
  const WIDTH = 40;
  let dest = null;
  let lastDest = null;
  let root = null;

  function isOpen() {
    return dest === 'lens' || dest === 'inspect';
  }

  function getDest() {
    return dest;
  }

  function chartInset() {
    const dock = WIDTH;
    if (!isOpen()) return dock;
    const panel = typeof document !== 'undefined' ? document.getElementById('star-inspection') : null;
    if (!panel || panel.hidden) return dock;
    const overlay = panel.classList.contains('is-overlay');
    if (overlay) return dock;
    const w = parseFloat(panel.style.width) || 380;
    return dock + w;
  }

  function paintButtons() {
    if (!root) return;
    const tools = root.querySelectorAll('[data-tool="lens"], [data-tool="inspect"]');
    for (let i = 0; i < tools.length; i++) {
      const btn = tools[i];
      const on = dest === btn.getAttribute('data-tool');
      btn.classList.toggle('is-open', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function apply() {
    if (typeof document === 'undefined') return;
    document.body.style.setProperty('--tool-dock-width', WIDTH + 'px');
    const panel = document.getElementById('star-inspection');
    if (panel) panel.hidden = !isOpen();
    paintButtons();
    if (typeof StarInspection !== 'undefined') {
      if (isOpen() && typeof StarInspection.setDest === 'function') {
        StarInspection.setDest(dest);
      }
      if (typeof StarInspection.applyWidth === 'function') {
        StarInspection.applyWidth();
      }
    }
    if (typeof Backtester !== 'undefined' && typeof Backtester.syncFrame === 'function') {
      Backtester.syncFrame();
    }
  }

  function setDest(name) {
    if (name === 'lens' || name === 'inspect') {
      dest = name;
      lastDest = name;
    } else {
      dest = null;
    }
    apply();
    return dest;
  }

  function toggleDest(name) {
    if (name !== 'lens' && name !== 'inspect') return dest;
    if (dest === name) return setDest(null);
    return setDest(name);
  }

  function setOpen(on) {
    if (on) setDest(lastDest || 'lens');
    else setDest(null);
    return isOpen();
  }

  function toggle() {
    return setOpen(!isOpen());
  }

  function ensureDom() {
    if (typeof document === 'undefined' || root) return;
    const host = document.getElementById('workspace-main');
    if (!host) return;
    root = document.createElement('nav');
    root.id = 'tool-dock';
    root.setAttribute('aria-label', 'Tools');
    root.innerHTML =
      '<button type="button" class="tool-dock-btn" data-tool="lens" title="Star Lens" aria-pressed="false" aria-label="Star Lens">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="4" y="4" width="7" height="7" rx="1"></rect>' +
      '<rect x="13" y="4" width="7" height="7" rx="1"></rect>' +
      '<rect x="4" y="13" width="7" height="7" rx="1"></rect>' +
      '<rect x="13" y="13" width="7" height="7" rx="1"></rect>' +
      '</svg></button>' +
      '<button type="button" class="tool-dock-btn" data-tool="inspect" title="Star Microscope" aria-pressed="false" aria-label="Star Microscope">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 18h8"></path>' +
      '<path d="M3 22h18"></path>' +
      '<path d="M14 22a7 7 0 1 0 0-14h-1"></path>' +
      '<path d="M9 14h2"></path>' +
      '<path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"></path>' +
      '<path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"></path>' +
      '</svg></button>';
    host.appendChild(root);
    root.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-tool]') : null;
      if (!btn) return;
      const name = btn.getAttribute('data-tool');
      if (name !== 'lens' && name !== 'inspect') return;
      toggleDest(name);
    });
  }

  function init() {
    ensureDom();
    apply();
  }

  function _resetForTests() {
    dest = null;
    lastDest = null;
    root = null;
  }

  return {
    init, isOpen, setOpen, toggle, toggleDest, setDest, getDest,
    chartInset, WIDTH, _resetForTests,
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ToolDock.init());
  else ToolDock.init();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ToolDock;
}
