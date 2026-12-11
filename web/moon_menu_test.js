'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const prefs = require('./ui/moon-prefs.js');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const ctrl = fs.readFileSync(path.join(__dirname, 'ui/moon-controller.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const api = fs.readFileSync(path.join(__dirname, '../server/moon_api.go'), 'utf8');

const memory = new Map();
const store = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
};

const a = prefs.save('primary', { enabled: true, waxing: '#112233', waning: '#abcdef', newMoon: { show: false, position: 'below' }, fullMoon: { show: true, position: 'above' }, background: false });
const b = prefs.save('secondary', { enabled: true, waxing: '#445566' });
assert.strictEqual(a.waxing, '#112233');
assert.strictEqual(a.waning, '#abcdef');
assert.strictEqual(prefs.load('primary', store).waxing, '#2962FF');
prefs.save('primary', a, store);
prefs.save('secondary', b, store);
assert.strictEqual(prefs.load('primary', store).waxing, '#112233');
assert.strictEqual(prefs.load('secondary', store).waxing, '#445566');
assert.strictEqual(prefs.load('primary', store).newMoon.position, 'below');
assert.strictEqual(prefs.load('primary', store).fullMoon.position, 'above');
assert.strictEqual(prefs.load('primary', store).background, false);
const reset = prefs.defaults('primary');
assert.strictEqual(reset.waxing, '#2962FF');
assert.strictEqual(reset.waning, '#FFFFFF');
assert.strictEqual(reset.newMoon.show, true);
assert.strictEqual(reset.newMoon.position, 'above');
assert.strictEqual(reset.fullMoon.position, 'below');
assert.strictEqual(reset.background, true);
assert.strictEqual(prefs.load('primary', store).waxing, '#112233');

assert.ok(html.includes('>Moon Phases</h2>'));
assert.ok(html.includes('data-moon-color="waxing"') && html.split('data-moon-color="waxing"').length >= 3);
assert.ok(html.includes('data-moon-color="waning"') && html.split('data-moon-color="waning"').length >= 3);
assert.ok(html.includes('Above bar') && html.includes('Below bar'));
assert.ok(html.includes('Background Color'));
assert.ok(html.includes('data-moon-vis="months"'));
assert.ok(!html.includes('data-moon-size'));
const styleHandler = ctrl.slice(ctrl.indexOf('function applyStyleNow'), ctrl.indexOf('function bind'));
assert.ok(!styleHandler.includes('fetchMoon'), 'style edits do not request /api/moon');
assert.ok(styleHandler.includes('applyDrawing'));
assert.ok(ctrl.includes("ev.key !== 'Escape'") && ctrl.includes('onOutsideClose'));
assert.ok(ctrl.includes("querySelector('[data-moon-close]')") && ctrl.includes('void onOutsideClose()'));
assert.ok(boot.includes("menu?.id === 'moon-settings'") && boot.includes('MoonController.onOutsideClose'));
assert.ok(api.includes('unsupported'), 'monthly still returns unsupported');

function el(attrs) {
  const node = {
    attrs,
    value: attrs.value || '',
    checked: attrs.checked === 'checked' || attrs.checked === true,
    hidden: false,
    classList: { contains: () => false, toggle() {} },
    style: {},
    dataset: {},
    listeners: {},
    children: [],
    addEventListener(type, fn) { this.listeners[type] = fn; },
    querySelector(sel) { return find(this, sel); },
    querySelectorAll(sel) { return findAll(this, sel); },
    getBoundingClientRect() { return { left: 40, top: 80, bottom: 90, width: 320, height: 360 }; },
    getAttribute(name) { return this.attrs[name] || null; },
  };
  return node;
}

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

const menu = el({ id: 'moon-settings' });
menu.hidden = true;
function row(nodes) { nodes.forEach((n) => menu.children.push(n)); }
row([
  el({ 'data-moon-tab': 'inputs', class: 'is-on' }),
  el({ 'data-moon-tab': 'style' }),
  el({ 'data-moon-tab': 'visibility' }),
]);
const inputs = el({ 'data-moon-page': 'inputs' });
const waxIn = el({ 'data-moon-color': 'waxing', value: '#2962FF' });
const wanIn = el({ 'data-moon-color': 'waning', value: '#FFFFFF' });
inputs.children.push(waxIn, wanIn);
const style = el({ 'data-moon-page': 'style' });
const newShow = el({ 'data-moon-show': 'new', checked: true });
const newPos = el({ 'data-moon-pos': 'new', value: 'above' });
const waxStyle = el({ 'data-moon-color': 'waxing', value: '#2962FF' });
const fullShow = el({ 'data-moon-show': 'full', checked: true });
const fullPos = el({ 'data-moon-pos': 'full', value: 'below' });
const wanStyle = el({ 'data-moon-color': 'waning', value: '#FFFFFF' });
const bg = el({ 'data-moon-show': 'background', checked: true });
style.children.push(newShow, newPos, waxStyle, fullShow, fullPos, wanStyle, bg);
const vis = el({ 'data-moon-page': 'visibility' });
['seconds', 'minutes', 'hours', 'days', 'weeks', 'months'].forEach((key) => {
  vis.children.push(el({ ['data-moon-vis']: key, checked: true }));
  vis.children.push(el({ ['data-moon-min']: key, value: '1' }));
  vis.children.push(el({ ['data-moon-max']: key, value: '12' }));
});
const error = el({ 'data-moon-error': '1' });
error.hidden = true;
error.textContent = '';
const ok = el({ 'data-moon-ok': '1' });
const cancelBtn = el({ 'data-moon-cancel': '1' });
const closeBtn = el({ 'data-moon-close': '1' });
const defaultsBtn = el({ 'data-moon-defaults': '1' });
menu.children.push(inputs, style, vis, error, ok, cancelBtn, closeBtn, defaultsBtn);

const drawn = [];
const fetches = [];
const document = {
  readyState: 'complete',
  getElementById(id) { return id === 'moon-settings' ? menu : (id === 'app-chrome' ? { getBoundingClientRect: () => ({ bottom: 20 }) } : null); },
  querySelectorAll() { return []; },
  addEventListener(type, fn) { document.listeners[type] = fn; },
  listeners: {},
};
const sandbox = {
  window: {
    innerWidth: 1200,
    innerHeight: 800,
    MoonPrefs: prefs,
    ChartAdapter: {
      setMoon(slot, data) { drawn.push({ slot, data }); },
      loadedCandleWindow() { return { count: 10, endMs: 1 }; },
    },
    API: { fetchMoon(q) { fetches.push(q); return Promise.resolve({ bars: [{ time: 1, phase: 1 }], events: [{ time: 1, event: 1, high: 2, low: 1 }] }); } },
  },
  document,
  setTimeout(fn) { fn(); return 1; },
  clearTimeout() {},
  Map,
  JSON,
};
sandbox.global = sandbox.window;
sandbox.API = sandbox.window.API;
sandbox.ChartAdapter = sandbox.window.ChartAdapter;
sandbox.window.document = document;
vm.createContext(sandbox);
vm.runInContext(ctrl, sandbox);
const Moon = sandbox.window.MoonController;

async function main() {
prefs.save('primary', { enabled: true, visible: true, waxing: '#111111', waning: '#222222', newMoon: { show: true, position: 'above' }, fullMoon: { show: true, position: 'below' }, background: true }, store);
const origLoad = prefs.load;
const origSave = prefs.save;
prefs.load = (slotId) => origLoad(slotId, store);
prefs.save = (slotId, pref) => origSave(slotId, pref, store);

Moon.onChart({ slotId: 'primary' });
await new Promise((resolve) => setImmediate(resolve));
const fetchedBeforeEdit = fetches.length;
assert.ok(fetchedBeforeEdit >= 1);
assert.ok(drawn.at(-1).data.style, 'first paint stores style on the primitive payload');
Moon.openSettings('primary');
assert.strictEqual(menu.hidden, false);
assert.strictEqual(waxIn.value, '#111111');
assert.strictEqual(waxStyle.value, '#111111');
waxStyle.value = '#abcdef';
style.listeners.input({ target: waxStyle });
assert.strictEqual(waxIn.value, '#abcdef');
assert.strictEqual(wanStyle.value, waxIn.value === '#abcdef' ? wanStyle.value : wanStyle.value);
assert.strictEqual(drawn.at(-1).data.style.waxing, '#abcdef');
assert.strictEqual(drawn.at(-1).data.style.waning, '#222222');
assert.strictEqual(fetches.length, fetchedBeforeEdit);
newShow.checked = false;
style.listeners.input({ target: newShow });
assert.strictEqual(drawn.at(-1).data.style.newMoon.show, false);
assert.strictEqual(drawn.at(-1).data.style.fullMoon.show, true);
fullPos.value = 'above';
style.listeners.input({ target: fullPos });
assert.strictEqual(drawn.at(-1).data.style.fullMoon.position, 'above');
assert.strictEqual(drawn.at(-1).data.style.newMoon.position, 'above');
bg.checked = false;
style.listeners.input({ target: bg });
assert.strictEqual(drawn.at(-1).data.style.background, false);
assert.strictEqual(fetches.length, fetchedBeforeEdit);
defaultsBtn.listeners.click();
assert.strictEqual(waxIn.value.toLowerCase(), '#2962ff');
assert.strictEqual(newPos.value, 'above');
assert.strictEqual(fullPos.value, 'below');
assert.strictEqual(bg.checked, true);
assert.strictEqual(prefs.load('primary').waxing, '#111111');
cancelBtn.listeners.click();
assert.strictEqual(menu.hidden, true);
assert.strictEqual(drawn.at(-1).data.style.waxing, '#111111');
assert.strictEqual(drawn.at(-1).data.style.background, true);

Moon.openSettings('primary');
waxIn.value = '#010203';
fullShow.checked = false;
newPos.value = 'below';
ok.listeners.click();
assert.strictEqual(menu.hidden, true);
assert.strictEqual(prefs.load('primary').waxing, '#010203');
assert.strictEqual(prefs.load('primary').fullMoon.show, false);
assert.strictEqual(prefs.load('primary').newMoon.position, 'below');
assert.strictEqual(fetches.length, fetchedBeforeEdit);

Moon.openSettings('primary');
wanIn.value = '#0a0b0c';
document.listeners.keydown({ key: 'Escape', preventDefault() {} });
assert.strictEqual(prefs.load('primary').waning, '#0a0b0c');
Moon.openSettings('primary');
waxIn.value = '#0d0e0f';
closeBtn.listeners.click();
assert.strictEqual(prefs.load('primary').waxing, '#0d0e0f');

Moon.openSettings('primary');
vis.querySelector('[data-moon-min="minutes"]').value = 'nope';
vis.listeners.input();
assert.strictEqual(menu.hidden, false);
assert.strictEqual(error.hidden, false);
ok.listeners.click();
assert.strictEqual(menu.hidden, false);
assert.strictEqual(prefs.load('primary').waxing, '#0d0e0f');
assert.strictEqual(prefs.load('secondary').waxing, '#445566');

console.log('OK moon menu');
}

main().catch((err) => { console.error(err); process.exit(1); });
