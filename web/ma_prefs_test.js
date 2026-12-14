'use strict';

const assert = require('assert');
const MAPrefs = require('./ui/ma-prefs.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
  };
}

test('add ema and sma with stable ids', () => {
  let lines = MAPrefs.add([], 'ema');
  lines = MAPrefs.add(lines, 'sma');
  assert.strictEqual(lines[0].type, 'ema');
  assert.strictEqual(lines[1].type, 'sma');
  assert.strictEqual(lines[0].id, 'ma-1');
  assert.strictEqual(lines[1].id, 'ma-2');
  assert.strictEqual(lines[0].source, 'close');
  assert.strictEqual(lines[0].offset, 0);
  const saved = MAPrefs.save('live', {
    enabled: true,
    lines: [{ id: 'ma-1', type: 'ema', length: 9, source: 'high', offset: 3, color: '#ff0000', width: 3, style: 'dashed', enabled: true }],
  }, memoryStorage());
  assert.strictEqual(saved.lines[0].source, 'high');
  assert.strictEqual(saved.lines[0].offset, 3);
  assert.strictEqual(saved.lines[0].style, 'solid');
});

test('move keeps ids and settings and only changes order', () => {
  const a = { id: 'ma-1', type: 'sma', length: 20, color: '#111111', width: 1, enabled: true };
  const b = { id: 'ma-2', type: 'ema', length: 9, color: '#222222', width: 2, enabled: true };
  const c = { id: 'ma-3', type: 'sma', length: 50, color: '#333333', width: 3, enabled: true };
  const next = MAPrefs.move([a, b, c], 'ma-3', 'ma-1', true);
  assert.deepStrictEqual(next.map((line) => line.id), ['ma-3', 'ma-1', 'ma-2']);
  assert.strictEqual(next[0], c);
  assert.strictEqual(next[1], a);
  const saved = MAPrefs.save('live', { enabled: true, lines: next }, memoryStorage());
  const loaded = MAPrefs.load('live', {
    getItem() { return JSON.stringify(saved); },
  });
  assert.deepStrictEqual(loaded.lines.map((line) => line.id), ['ma-3', 'ma-1', 'ma-2']);
});

test('sameCalc ignores order, color, and width', () => {
  const a = { lines: [
    { id: 'ma-1', type: 'sma', length: 20, source: 'close', offset: 0, enabled: true, color: '#fff', width: 1 },
    { id: 'ma-2', type: 'ema', length: 9, source: 'close', offset: 0, enabled: true, color: '#000', width: 2 },
  ] };
  const b = { lines: [
    { id: 'ma-2', type: 'ema', length: 9, source: 'close', offset: 0, enabled: true, color: '#abc', width: 4 },
    { id: 'ma-1', type: 'sma', length: 20, source: 'close', offset: 0, enabled: true, color: '#def', width: 1 },
  ] };
  assert.strictEqual(MAPrefs.sameCalc(a, b), true);
  const longer = { lines: [Object.assign({}, a.lines[0], { length: 21 }), a.lines[1]] };
  assert.strictEqual(MAPrefs.sameCalc(a, longer), false);
});

test('remove keeps the other id', () => {
  const lines = MAPrefs.add(MAPrefs.add([], 'ema'), 'sma');
  const left = MAPrefs.remove(lines, lines[0].id);
  assert.deepStrictEqual(left.map((line) => line.id), [lines[1].id]);
});

test('cap is 12', () => {
  let lines = [];
  for (let i = 0; i < 12; i += 1) lines = MAPrefs.add(lines, 'ema');
  assert.strictEqual(lines.length, 12);
  assert.strictEqual(MAPrefs.add(lines, 'sma'), null);
});

test('two charts do not share storage', () => {
  const store = memoryStorage();
  MAPrefs.save('live', { enabled: true, lines: MAPrefs.add([], 'ema') }, store);
  MAPrefs.save('slot-b', { enabled: true, lines: MAPrefs.add([], 'sma') }, store);
  const a = MAPrefs.load('live', store);
  const b = MAPrefs.load('slot-b', store);
  assert.strictEqual(a.lines[0].type, 'ema');
  assert.strictEqual(b.lines[0].type, 'sma');
  assert.notStrictEqual(MAPrefs.storageKey('live'), MAPrefs.storageKey('slot-b'));
});

test('save as default seeds a new slot and does not rewrite an existing one', () => {
  const store = memoryStorage();
  const lines = MAPrefs.add(MAPrefs.add([], 'ema'), 'sma');
  lines[0].length = 21;
  lines[0].color = '#111111';
  MAPrefs.saveDefault({ enabled: true, visible: true, lines }, store);
  const saved = MAPrefs.loadDefault(store);
  assert.strictEqual(saved.lines[0].length, 21);
  assert.strictEqual(saved.lines[0].color, '#111111');
  assert.notStrictEqual(saved.lines, lines);
  const seeded = MAPrefs.seedFromDefault('slot-2', store);
  assert.strictEqual(seeded.lines[0].length, 21);
  assert.strictEqual(seeded.enabled, false);
  MAPrefs.save('slot-3', { enabled: true, lines: MAPrefs.add([], 'sma') }, store);
  const kept = MAPrefs.seedFromDefault('slot-3', store);
  assert.strictEqual(kept.lines[0].type, 'sma');
  saved.lines[0].length = 99;
  assert.strictEqual(MAPrefs.load('slot-2', store).lines[0].length, 21);
  assert.strictEqual(MAPrefs.loadDefault(null), null);
});
