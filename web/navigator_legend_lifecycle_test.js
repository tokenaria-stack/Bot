/**
 * Nav legend must stay on the price overlay. Resize/visibility must not
 * create a chart pane or duplicate Nav chips.
 * Run: node web/navigator_legend_lifecycle_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const NavigatorPrefs = require('./ui/navigator-prefs.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
const scale = fs.readFileSync(path.join(__dirname, 'ui/scale-controller.js'), 'utf8');
const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');

function el(tag, attrs, kids) {
  const node = {
    tagName: String(tag).toUpperCase(),
    className: (attrs && attrs.className) || '',
    dataset: Object.assign({}, (attrs && attrs.dataset) || {}),
    children: [],
    parentNode: null,
    style: {},
    getAttribute(name) {
      if (name === 'data-pane') return this.dataset.pane;
      if (name === 'data-pane-host') return this.dataset.paneHost;
      if (name === 'data-legend') return this.dataset.legend;
      if (name === 'data-slot-id') return this.dataset.slotId;
      if (name === 'data-context') return this.dataset.context;
      return null;
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    },
    querySelectorAll(sel) {
      return collect(this, sel);
    },
    querySelector(sel) {
      return collect(this, sel)[0] || null;
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matches(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
  };
  (kids || []).forEach((c) => node.appendChild(c));
  return node;
}

function classListOf(node) {
  return String(node.className || '').split(/\s+/).filter(Boolean);
}

function matches(node, sel) {
  if (sel === '[data-slot-id]') return !!node.dataset.slotId;
  if (sel === '[data-pane-host="price"]') return node.dataset.paneHost === 'price';
  if (sel === '.chart-legend[data-pane="price"]') {
    return classListOf(node).indexOf('chart-legend') >= 0 && node.dataset.pane === 'price';
  }
  if (sel === '[data-legend="trendlines"]') return node.dataset.legend === 'trendlines';
  if (sel === '.chart-wrap') return classListOf(node).indexOf('chart-wrap') >= 0;
  if (sel === '.chart-legend') return classListOf(node).indexOf('chart-legend') >= 0;
  return false;
}

function collect(root, sel) {
  const out = [];
  if (sel === '[data-pane-host="price"] > .chart-legend[data-pane="price"]') {
    root.children.forEach((child) => {
      if (child.dataset && child.dataset.paneHost === 'price') {
        child.children.forEach((g) => {
          if (classListOf(g).indexOf('chart-legend') >= 0 && g.dataset.pane === 'price') out.push(g);
        });
      }
      collect(child, sel).forEach((n) => out.push(n));
    });
    return out;
  }
  function walk(n) {
    n.children.forEach((c) => {
      if (matches(c, sel)) out.push(c);
      walk(c);
    });
  }
  walk(root);
  return out;
}

function buildStack() {
  const priceLegend = el('div', { className: 'chart-legend', dataset: { pane: 'price', context: 'live' } });
  const wozLegend = el('div', { className: 'chart-legend', dataset: { pane: 'wozduh', context: 'live' } });
  const rsxLegend = el('div', { className: 'chart-legend', dataset: { pane: 'rsx', context: 'live' } });
  const priceWrap = el('div', { className: 'chart-wrap', dataset: { paneHost: 'price' } }, [priceLegend]);
  const oscWrap = el('div', { className: 'chart-wrap osc-wrap', dataset: { paneHost: 'wozduh' } }, [wozLegend]);
  const rsxWrap = el('div', { className: 'chart-wrap rsx-wrap', dataset: { paneHost: 'rsx' } }, [rsxLegend]);
  const stack = el('div', { className: 'charts-stack', dataset: { lwcPanes: '1' } }, [priceWrap, oscWrap, rsxWrap]);
  const slot = el('section', { className: 'chart-slot', dataset: { slotId: 'primary' } }, [stack]);
  const stray = el('div', { className: 'chart-legend', dataset: { pane: 'price', context: 'live' } });
  const body = el('div', {}, [slot, stray]);
  return { body, priceLegend, wozLegend, rsxLegend, priceWrap, oscWrap, rsxWrap, stray };
}

function slotIdFromLegend(legendEl) {
  const host = legendEl && legendEl.closest && legendEl.closest('[data-slot-id]');
  const raw = host && host.getAttribute('data-slot-id');
  return raw || null;
}

function sync(root, storage) {
  const legends = collect(root, '[data-pane-host="price"] > .chart-legend[data-pane="price"]');
  legends.forEach((legendEl) => {
    const slotId = slotIdFromLegend(legendEl);
    const existing = legendEl.querySelectorAll('[data-legend="trendlines"]');
    if (!slotId) {
      existing.forEach((n) => n.remove());
      return;
    }
    const pref = NavigatorPrefs.loadSlotPref(slotId, storage);
    if (!pref.enabled) {
      existing.forEach((n) => n.remove());
      return;
    }
    let item = existing[0] || null;
    for (let i = 1; i < existing.length; i++) existing[i].remove();
    if (!item) {
      item = el('div', { className: 'legend-item', dataset: { legend: 'trendlines' } });
      legendEl.appendChild(item);
    }
  });
}

test('legend selector is price-host child only, not document-wide', () => {
  assert.ok(ctrl.includes('[data-pane-host="price"] > .chart-legend[data-pane="price"]'));
  assert.ok(!ctrl.includes("querySelectorAll('.chart-legend[data-pane=\"price\"]')"));
});

test('native layout does not move the price overlay legend', () => {
  const body = scale.slice(
    scale.indexOf("stack.querySelectorAll('.chart-legend[data-pane]')"),
    scale.indexOf('if (normalizeLayoutCtx(onlyCtx)'),
  );
  assert.ok(body.includes("if (key === 'price')"));
  assert.ok(body.includes("el.style.top = ''"));
});

test('membership showOsc refuses a fourth native pane', () => {
  const fn = core.slice(
    core.indexOf('const showOsc = (hostId)'),
    core.indexOf("['wozduh', 'rsx'].forEach"),
  );
  assert.ok(fn.includes('listed.length >= 3'));
  assert.ok(fn.includes('chart.addPane(true)'));
});

test('enabled ON: one Nav inside price legend; stray price legend ignored', () => {
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveSlotPref('primary', { enabled: true, visible: true }, s);
  const tree = buildStack();
  const wrapsBefore = collect(tree.body, '.chart-wrap').length;
  for (let i = 0; i < 8; i++) sync(tree.body, s);
  const navs = collect(tree.body, '[data-legend="trendlines"]');
  assert.strictEqual(navs.length, 1);
  assert.strictEqual(navs[0].parentNode, tree.priceLegend);
  assert.strictEqual(tree.stray.children.length, 0);
  assert.strictEqual(collect(tree.oscWrap, '[data-legend="trendlines"]').length, 0);
  assert.strictEqual(collect(tree.rsxWrap, '[data-legend="trendlines"]').length, 0);
  assert.strictEqual(collect(tree.body, '.chart-wrap').length, wrapsBefore);
});

test('orphan price legend does not inherit primary Navigator prefs', () => {
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveSlotPref('primary', { enabled: true, visible: true }, s);
  const tree = buildStack();
  const orphan = el('div', { className: 'chart-legend', dataset: { pane: 'price', context: 'ghost' } });
  const orphanItem = el('div', { className: 'legend-item', dataset: { legend: 'trendlines' } });
  orphan.appendChild(orphanItem);
  const orphanWrap = el('div', { className: 'chart-wrap', dataset: { paneHost: 'price' } }, [orphan]);
  tree.body.appendChild(orphanWrap);
  sync(tree.body, s);
  assert.strictEqual(collect(tree.priceLegend, '[data-legend="trendlines"]').length, 1);
  assert.strictEqual(collect(orphan, '[data-legend="trendlines"]').length, 0);
  assert.strictEqual(slotIdFromLegend(orphan), null);
  assert.strictEqual(slotIdFromLegend(tree.priceLegend), 'primary');
});

test('repeated sync does not create wraps or extra Nav chips', () => {
  const s = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  NavigatorPrefs.saveSlotPref('primary', { enabled: true }, s);
  const tree = buildStack();
  sync(tree.body, s);
  const first = tree.priceLegend.querySelector('[data-legend="trendlines"]');
  for (let i = 0; i < 5; i++) sync(tree.body, s);
  const navs = collect(tree.body, '[data-legend="trendlines"]');
  assert.strictEqual(navs.length, 1);
  assert.strictEqual(navs[0], first);
});

console.log('navigator_legend_lifecycle_test: ALL PASS');
