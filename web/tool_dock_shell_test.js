'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

const html = read('index.html');
const css = read('style.css');
const dockSrc = read('ui/tool-dock.js');
const panelSrc = read('ui/star-inspection-panel.js');
const lensSrc = read('ui/star-lens-panel.js');
const Dock = require('./ui/tool-dock.js');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

function makeBtn(tool) {
  let pressed = 'false';
  return {
    getAttribute(k) {
      if (k === 'data-tool') return tool;
      if (k === 'aria-pressed') return pressed;
      return null;
    },
    setAttribute(k, v) {
      if (k === 'aria-pressed') pressed = String(v);
    },
    classList: { toggle() {} },
  };
}

test('research panel starts closed', () => {
  assert.ok(dockSrc.includes("let dest = null"));
  assert.ok(dockSrc.includes('aria-pressed="false"'));
  assert.ok(panelSrc.includes('root.hidden = true'));
  assert.ok(html.includes('tool-dock.js?v=1.0.4-microscope'));
  assert.ok(dockSrc.includes('M6 18h8'));
  assert.ok(!dockSrc.includes('M16 16l5 5'));
});

test('two dest tools, no second Ind, no panel OS', () => {
  assert.ok(html.includes('tool-dock.js'));
  assert.ok(dockSrc.includes('data-tool="lens"'));
  assert.ok(dockSrc.includes('data-tool="inspect"'));
  assert.ok(!dockSrc.includes('data-tool="research"'));
  assert.ok(!dockSrc.includes('data-tool="indicators"'));
  assert.ok(!dockSrc.includes('activePanel'));
  assert.ok(!dockSrc.includes('evaluate('));
  assert.ok(!dockSrc.includes('StarLens'));
  assert.strictEqual((html.match(/id="btn-ind-menu"/g) || []).length, 1);
  assert.ok(!html.includes('data-tool="indicators"'));
});

test('geometry is chart | research | dock', () => {
  assert.ok(css.includes('right: var(--tool-dock-width'));
  assert.ok(css.includes('#star-inspection[hidden]'));
  assert.ok(css.includes('--tool-dock-width'));
  assert.ok(css.includes('calc(var(--tool-dock-width'));
  assert.ok(panelSrc.includes('root.hidden'));
  assert.ok(panelSrc.includes('applyWidth'));
  assert.ok(panelSrc.includes('function setDest'));
  assert.ok(css.includes('#star-lens[hidden]'));
});

test('chartInset is dock only when closed, dock plus panel when open', () => {
  Dock._resetForTests();
  assert.strictEqual(Dock.WIDTH, 40);
  assert.strictEqual(Dock.isOpen(), false);
  assert.strictEqual(Dock.chartInset(), 40);

  const panel = {
    hidden: false,
    classList: { contains() { return false; } },
    style: { width: '380px' },
  };
  global.document = {
    body: { style: { setProperty() {} }, classList: { remove() {}, toggle() {} } },
    getElementById(id) { return id === 'star-inspection' ? panel : null; },
  };
  Dock.setOpen(true);
  panel.hidden = false;
  assert.strictEqual(Dock.getDest(), 'lens');
  assert.strictEqual(Dock.chartInset(), 420);
  Dock.setOpen(false);
  panel.hidden = true;
  assert.strictEqual(Dock.isOpen(), false);
  assert.strictEqual(Dock.getDest(), null);
  assert.strictEqual(Dock.chartInset(), 40);
  panel.classList.contains = (c) => c === 'is-overlay';
  Dock.setOpen(true);
  panel.hidden = false;
  assert.strictEqual(Dock.chartInset(), 40);
  delete global.document;
  Dock._resetForTests();
});

test('open/close does not evaluate or unmount', () => {
  assert.ok(!dockSrc.includes('evaluate('));
  assert.ok(!dockSrc.includes('removeChild'));
  assert.ok(!dockSrc.includes("innerHTML = ''"));
  assert.ok(dockSrc.includes('panel.hidden'));
});

test('dest buttons open, switch, and toggle closed', () => {
  Dock._resetForTests();
  const panel = {
    hidden: true,
    classList: { contains() { return false; } },
    style: { width: '380px' },
  };
  const lensBtn = makeBtn('lens');
  const inspectBtn = makeBtn('inspect');
  const destCalls = [];
  global.StarInspection = {
    setDest(name) { destCalls.push(name); },
    applyWidth() {},
  };
  const nav = {
    setAttribute() {},
    querySelectorAll() { return [lensBtn, inspectBtn]; },
    addEventListener() {},
  };
  global.document = {
    body: { style: { setProperty() {} }, classList: { remove() {}, toggle() {} } },
    createElement() { return nav; },
    getElementById(id) {
      if (id === 'workspace-main') return { appendChild() {} };
      if (id === 'star-inspection') return panel;
      return null;
    },
  };
  Dock.init();
  assert.strictEqual(Dock.getDest(), null);
  assert.strictEqual(Dock.isOpen(), false);
  assert.strictEqual(panel.hidden, true);
  assert.strictEqual(lensBtn.getAttribute('aria-pressed'), 'false');
  assert.strictEqual(inspectBtn.getAttribute('aria-pressed'), 'false');

  Dock.toggleDest('lens');
  assert.strictEqual(Dock.getDest(), 'lens');
  assert.strictEqual(Dock.isOpen(), true);
  assert.strictEqual(panel.hidden, false);
  assert.strictEqual(lensBtn.getAttribute('aria-pressed'), 'true');
  assert.strictEqual(inspectBtn.getAttribute('aria-pressed'), 'false');
  assert.deepStrictEqual(destCalls, ['lens']);

  Dock.toggleDest('inspect');
  assert.strictEqual(Dock.getDest(), 'inspect');
  assert.strictEqual(Dock.isOpen(), true);
  assert.strictEqual(panel.hidden, false);
  assert.strictEqual(lensBtn.getAttribute('aria-pressed'), 'false');
  assert.strictEqual(inspectBtn.getAttribute('aria-pressed'), 'true');
  assert.deepStrictEqual(destCalls, ['lens', 'inspect']);

  Dock.toggleDest('lens');
  assert.strictEqual(Dock.getDest(), 'lens');
  assert.strictEqual(panel.hidden, false);

  Dock.toggleDest('lens');
  assert.strictEqual(Dock.getDest(), null);
  assert.strictEqual(Dock.isOpen(), false);
  assert.strictEqual(panel.hidden, true);
  assert.strictEqual(lensBtn.getAttribute('aria-pressed'), 'false');

  Dock.setOpen(true);
  assert.strictEqual(Dock.getDest(), 'lens');

  delete global.StarInspection;
  delete global.document;
  Dock._resetForTests();
});

test('lens is a sibling destination, not inside microscope scroll', () => {
  assert.ok(lensSrc.includes('host.insertBefore(root, bar)'));
  assert.ok(!lensSrc.includes('scroll.insertBefore(root, scroll.firstChild)'));
  assert.ok(!lensSrc.includes('Population / Lens'));
  assert.ok(panelSrc.includes("querySelector('#star-lens')"));
});

console.log('tool_dock_shell_test: ALL PASS');
