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
  assert.strictEqual(saved.lines[0].style, 'dashed');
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
