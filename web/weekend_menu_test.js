'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const prefs = require('./ui/weekend-prefs.js');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/weekend-controller.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');

const memory = new Map();
const store = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
};

const a = prefs.save('primary', { enabled: true, keep: 12, border: '#112233', fill: '#445566', transparency: 40 }, store);
const b = prefs.save('secondary', { enabled: true, keep: 3, border: '#abcdef' }, store);
assert.strictEqual(a.keep, 12);
assert.strictEqual(a.border, '#112233');
assert.strictEqual(prefs.load('primary', store).keep, 12);
assert.strictEqual(prefs.load('secondary', store).keep, 3);
assert.strictEqual(prefs.load('secondary', store).border, '#abcdef');
const reset = prefs.defaults('primary');
assert.strictEqual(reset.keep, 50);
assert.strictEqual(reset.border, '#0000FF');
assert.strictEqual(reset.fill, '#0000FF');
assert.strictEqual(reset.transparency, 80);
assert.strictEqual(prefs.load('primary', store).keep, 12);

assert.ok(html.includes('>Weekend Range</h2>'));
assert.ok(html.includes('Number of weekends to keep'));
assert.ok(html.includes('Box Border Color') && html.includes('Box Fill Color'));
assert.ok(html.includes('Box Transparency'));
assert.ok(html.includes('data-weekend-vis="months"'));
assert.ok(!html.includes('data-weekend-tab="style"'));
assert.ok(ctrl.includes('scheduleKeep') && ctrl.includes('200'));
assert.ok(boot.includes("menu?.id === 'weekend-settings'"));

function match(node, sel) {
  if (!sel.startsWith('[') || !sel.endsWith(']')) return false;
  const body = sel.slice(1, -1);
  const eq = body.indexOf('="');
  if (eq < 0) return node.attrs[body] != null;
  const key = body.slice(0, eq);
  const value = body.slice(eq + 2, body.endsWith('"') ? -1 : undefined);
  return node.attrs[key] === value;
}

function find(node, sel) {
  const parts = sel.split(' ').filter(Boolean);
  if (parts.length > 1) {
    const first = find(node, parts[0]);
    return first ? find(first, parts.slice(1).join(' ')) : null;
  }
  if (match(node, sel)) return node;
  for (const child of node.children) {
    const hit = find(child, sel);
    if (hit) return hit;
  }
  return null;
}

function findAll(node, sel) {
  const out = [];
  if (match(node, sel)) out.push(node);
  node.children.forEach((child) => out.push(...findAll(child, sel)));
  return out;
}

function el(attrs) {
  return {
    attrs,
    value: attrs.value || '',
    checked: attrs.checked === true || attrs.checked === 'checked',
    hidden: false,
    classList: { contains: () => false, toggle() {} },
    style: {},
    dataset: {},
    listeners: {},
    children: [],
    addEventListener(type, fn) { this.listeners[type] = fn; },
    querySelector(sel) { return find(this, sel); },
    querySelectorAll(sel) { return findAll(this, sel); },
    getBoundingClientRect() { return { left: 40, top: 80, width: 320, height: 360 }; },
    getAttribute(name) { return this.attrs[name] || null; },
  };
}

const menu = el({ id: 'weekend-settings' });
menu.hidden = true;
menu.children.push(el({ 'data-weekend-tab': 'inputs' }), el({ 'data-weekend-tab': 'visibility' }));
const inputs = el({ 'data-weekend-page': 'inputs' });
const keep = el({ 'data-weekend-keep': '1', value: '50' });
const border = el({ 'data-weekend-border': '1', value: '#0000FF' });
const fill = el({ 'data-weekend-fill': '1', value: '#0000FF' });
const trans = el({ 'data-weekend-transparency': '1', value: '80' });
inputs.children.push(keep, border, fill, trans);
const vis = el({ 'data-weekend-page': 'visibility' });
['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'].forEach((key) => {
  vis.children.push(el({ ['data-weekend-vis']: key, checked: true }));
  vis.children.push(el({ ['data-weekend-min']: key, value: '1' }));
  vis.children.push(el({ ['data-weekend-max']: key, value: '12' }));
});
const error = el({ 'data-weekend-error': '1' });
error.hidden = true;
error.textContent = '';
const ok = el({ 'data-weekend-ok': '1' });
const cancelBtn = el({ 'data-weekend-cancel': '1' });
const closeBtn = el({ 'data-weekend-close': '1' });
const defaultsBtn = el({ 'data-weekend-defaults': '1' });
menu.children.push(inputs, vis, error, ok, cancelBtn, closeBtn, defaultsBtn);

const drawn = [];
const fetches = [];
const delayed = [];
const document = {
  readyState: 'complete',
  getElementById(id) {
    return id === 'weekend-settings' ? menu : (id === 'app-chrome' ? { getBoundingClientRect: () => ({ bottom: 20 }) } : null);
  },
  querySelectorAll() { return []; },
  addEventListener(type, fn) { document.listeners[type] = fn; },
  listeners: {},
};
const sandbox = {
  window: {
    innerWidth: 1200,
    innerHeight: 800,
    WeekendPrefs: prefs,
    ChartAdapter: {
      setWeekend(slot, data) { drawn.push({ slot, data }); },
      loadedCandleWindow() { return { count: 10, endMs: 1 }; },
    },
    API: {
      fetchWeekend(q) {
        fetches.push(q);
        return Promise.resolve({ ranges: [{ leftMs: 1, rightMs: 2, high: 4, low: 3, complete: false }] });
      },
    },
  },
  document,
  setTimeout(fn, ms) {
    if (ms) { delayed.push(fn); return delayed.length; }
    fn();
    return 1;
  },
  clearTimeout() { delayed.length = 0; },
  Map,
  JSON,
};
sandbox.global = sandbox.window;
sandbox.window.document = document;
sandbox.API = sandbox.window.API;
sandbox.ChartAdapter = sandbox.window.ChartAdapter;
vm.createContext(sandbox);
vm.runInContext(ctrl, sandbox);
const Weekend = sandbox.window.WeekendController;

async function main() {
  prefs.save('primary', {
    enabled: true, visible: true, keep: 50, border: '#111111', fill: '#222222', transparency: 80,
  }, store);
  const origLoad = prefs.load;
  const origSave = prefs.save;
  prefs.load = (slotId) => origLoad(slotId, store);
  prefs.save = (slotId, pref) => origSave(slotId, pref, store);

  Weekend.onChart({ slotId: 'primary' });
  await new Promise((resolve) => setImmediate(resolve));
  const fetchedBefore = fetches.length;
  assert.ok(fetchedBefore >= 1);
  assert.strictEqual(fetches[0].keep, '50');
  assert.strictEqual(drawn.at(-1).data.style.border, '#111111');

  Weekend.openSettings('primary');
  assert.strictEqual(menu.hidden, false);
  assert.strictEqual(keep.value, '50');
  assert.strictEqual(border.value, '#111111');
  border.value = '#abcdef';
  inputs.listeners.input();
  assert.strictEqual(drawn.at(-1).data.style.border, '#abcdef');
  assert.strictEqual(drawn.at(-1).data.ranges[0].leftMs, 1);
  assert.strictEqual(fetches.length, fetchedBefore);
  fill.value = '#010203';
  inputs.listeners.input();
  assert.strictEqual(drawn.at(-1).data.style.fill, '#010203');
  trans.value = '10';
  inputs.listeners.input();
  assert.strictEqual(drawn.at(-1).data.style.transparency, 10);
  assert.strictEqual(fetches.length, fetchedBefore);
  Weekend.onChart({ slotId: 'primary' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(drawn.at(-1).data.style.border, '#abcdef');
  assert.strictEqual(drawn.at(-1).data.style.transparency, 10);
  const afterHistory = fetches.length;

  vis.querySelector('[data-weekend-vis="hours"]').checked = false;
  vis.listeners.input();
  assert.strictEqual(fetches.length, afterHistory);

  keep.value = '7';
  inputs.listeners.input();
  assert.ok(delayed.length >= 1);
  delayed.splice(0).forEach((fn) => fn());
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(fetches.at(-1).keep, '7');
  const afterKeep = fetches.length;

  defaultsBtn.listeners.click();
  assert.strictEqual(keep.value, '50');
  assert.strictEqual(border.value.toLowerCase(), '#0000ff');
  assert.strictEqual(trans.value, '80');
  assert.strictEqual(prefs.load('primary').keep, 50);
  assert.strictEqual(prefs.load('primary').border, '#111111');
  cancelBtn.listeners.click();
  assert.strictEqual(menu.hidden, true);
  assert.strictEqual(drawn.at(-1).data.style.border, '#111111');
  assert.strictEqual(drawn.at(-1).data.style.transparency, 80);

  Weekend.openSettings('primary');
  keep.value = '9';
  border.value = '#0a0b0c';
  trans.value = '25';
  ok.listeners.click();
  assert.strictEqual(menu.hidden, true);
  assert.strictEqual(prefs.load('primary').keep, 9);
  assert.strictEqual(prefs.load('primary').border, '#0a0b0c');
  assert.strictEqual(prefs.load('primary').transparency, 25);

  Weekend.openSettings('primary');
  fill.value = '#ffffff';
  document.listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.strictEqual(prefs.load('primary').fill, '#ffffff');
  Weekend.openSettings('primary');
  trans.value = '0';
  closeBtn.listeners.click();
  assert.strictEqual(prefs.load('primary').transparency, 0);

  Weekend.onChart({ slotId: 'primary' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(drawn.at(-1).data.style.fill, '#ffffff');
  assert.strictEqual(prefs.load('secondary').keep, 3);

  Weekend.openSettings('primary');
  keep.value = '0';
  inputs.listeners.input();
  assert.strictEqual(menu.hidden, false);
  assert.strictEqual(error.hidden, false);
  ok.listeners.click();
  assert.strictEqual(menu.hidden, false);
  assert.strictEqual(prefs.load('primary').keep, 9);
  assert.ok(fetches.length >= afterKeep);

  console.log('OK weekend menu');
}

main().catch((err) => { console.error(err); process.exit(1); });
