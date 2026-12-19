/**
 * Run: node web/star_metric_group_test.js
 */
'use strict';

const assert = require('assert');
const G = require('./ui/star-metric-group.js');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('VWEMA is three rows: line, acceleration, slope — no value child', () => {
  const rows = G.bundleReadings([
    { id: 'm15.vwema', label: 'VWEMA', group: '15m', value: 1, ok: true },
    { id: 'm15.vwemaSlope', label: 'VWEMA slope', group: '15m', value: 0.2, ok: true },
    { id: 'm15.vwemaAccel', label: 'VWEMA acceleration', group: '15m', value: 0.1, ok: true },
  ]);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(G.rowCount(rows[0]), 3);
  assert.ok(rows[0].level);
  assert.ok(rows[0].slope);
  assert.ok(rows[0].accel);
});

test('catalog VWEMA uses Schema 3 Field IDs and stays at three rows', () => {
  const sections = G.bundleCatalog([
    { id: 'M15.Vwema', label: '15m VWEMA', group: 'Schema 3', section: '15m' },
    { id: 'M15.Slope', label: '15m VWEMA slope', group: 'Schema 3', section: '15m' },
    { id: 'M15.VwemaAccel', label: '15m VWEMA accel', group: 'Schema 3', section: '15m' },
    { id: 'M15.Ema12', label: '15m EMA12', group: 'Schema 3', section: '15m' },
    { id: 'M15.Ema12Slope', label: '15m EMA12 slope', group: 'Schema 3', section: '15m' },
  ]);
  const tf = sections.find((s) => s.title === '15m');
  const vwema = tf.bands.reduce((hit, b) => hit || b.groups.find((g) => g.key === 'M15.Vwema'), null);
  assert.strictEqual(G.rowCount(vwema), 3);
  assert.strictEqual(G.childLabel('slope'), 'slope');
  assert.strictEqual(G.childLabel('accel'), 'acceleration');
  const ema12 = tf.bands.reduce((hit, b) => hit || b.groups.find((g) => g.key === 'M15.Ema12'), null);
  assert.strictEqual(G.rowCount(ema12), 2);
});

test('timeframe is a section above the line', () => {
  const sections = G.bundleCatalog([
    { id: 'H1.Vwema', label: '1h VWEMA', group: 'Schema 3', section: '1h' },
    { id: 'H1.Slope', label: '1h slope', group: 'Schema 3', section: '1h' },
    { id: 'H1.VwemaAccel', label: '1h accel', group: 'Schema 3', section: '1h' },
  ]);
  assert.strictEqual(sections[0].title, '1h');
  assert.strictEqual(sections[0].bands[0].groups[0].label, 'VWEMA');
});

test('native bands split EMA5 from EMA7 and keep RSX under 15m', () => {
  const sections = G.bundleCatalog([
    { id: 'M15.Vwema', label: '15m VWEMA', group: 'Schema 3', section: '15m', band: 'wozduh' },
    { id: 'M15.Ema5', label: '15m EMA5', group: 'Schema 3', section: '15m', band: 'wozduh' },
    { id: 'M15.Ema7', label: '15m EMA7', group: 'Schema 3', section: '15m', band: 'rsi_close' },
    { id: 'M15.Width', label: '15m width', group: 'Schema 3', section: '15m', band: 'wozduh' },
    { id: 'M15.CloseWidth', label: '15m close width', group: 'Schema 3', section: '15m', band: 'rsi_close' },
    { id: 'RSX', label: '15m RSX', group: 'Schema 3', section: 'RSX', band: 'rsx' },
    { id: 'M15H1Vwema', label: '15m − 1h VWEMA', group: 'Matrix', section: 'Neighboring Levels', band: 'neighbor_levels' },
  ]);
  const tf = sections.find((s) => s.title === '15m');
  assert.ok(tf);
  assert.ok(!sections.find((s) => s.title === '15m RSX'));
  const names = {};
  tf.bands.forEach((b) => { names[b.band] = b.groups.map((g) => g.key); });
  assert.ok(names.wozduh.indexOf('M15.Vwema') >= 0);
  assert.ok(names.wozduh.indexOf('M15.Ema5') >= 0);
  assert.ok(names.wozduh.indexOf('M15.Width') >= 0);
  assert.ok(names.rsi_close.indexOf('M15.Ema7') >= 0);
  assert.ok(names.rsi_close.indexOf('M15.CloseWidth') >= 0);
  assert.ok(names.rsx.indexOf('RSX') >= 0);
  assert.ok(!sections.find((s) => s.title === 'Matrix'));
  const neighbor = tf.bands.find((b) => b.label === '15m to 1h');
  assert.ok(neighbor);
  assert.strictEqual(neighbor.groups[0].key, 'M15H1Vwema');
  assert.strictEqual(G.bandLabel('wozduh'), 'Wozduh');
  assert.strictEqual(G.displayTf('Daily'), '1D');
  assert.strictEqual(G.bandFromCatalogId('H1.Vwema'), 'wozduh');
  assert.strictEqual(G.bandFromCatalogId('H1.Ema7'), 'rsi_close');
});

test('empty catalog band still classifies Wozduh from Field ID', () => {
  const sections = G.bundleCatalog([
    { id: 'H1.Vwema', label: '1h VWEMA', group: 'Schema 3', section: '1h' },
    { id: 'H1.Ema7', label: '1h EMA7', group: 'Schema 3', section: '1h' },
  ]);
  const names = {};
  sections[0].bands.forEach((b) => { names[b.band] = b.label; });
  assert.strictEqual(names.wozduh, 'Wozduh');
  assert.strictEqual(names.rsi_close, 'RSI');
  assert.ok(Object.keys(names).indexOf('other') < 0);
});

test('microscope nests relations under the source timeframe', () => {
  const rows = G.bundleReadings([
    { id: 'm15.vwema', label: 'VWEMA', group: '15m', value: 1, ok: true },
    { id: 'rel.m15.ema7Macd', label: 'EMA7 minus MACD', group: '15m relations', value: 2, ok: true },
    { id: 'rel.m15h1.vwema', label: 'VWEMA 15m minus 1h', group: '15m to 1h', value: 3, ok: true },
  ]);
  const tree = G.groupReadingsByBand(rows);
  const tf = tree.find((s) => s.title === '15m');
  const labels = tf.bands.map((b) => b.label);
  assert.ok(labels.indexOf('Wozduh') >= 0);
  assert.ok(labels.indexOf('Relations') >= 0);
  assert.ok(labels.indexOf('15m to 1h') >= 0);
});

test('microscope groupReadingsByBand uses Go band and keeps father/child', () => {
  const rows = G.bundleReadings([
    { id: 'm15.vwema', label: 'VWEMA', group: '15m', band: 'wozduh', value: 1, ok: true },
    { id: 'm15.vwemaSlope', label: 'VWEMA slope', group: '15m', band: 'wozduh', value: 0.2, ok: true },
    { id: 'm15.ema7', label: 'RSI EMA7', group: '15m', band: 'rsi_close', value: 2, ok: true },
    { id: 'h1.vwema', label: 'VWEMA', group: '1h', band: 'wozduh', value: 3, ok: true },
  ]);
  const tree = G.groupReadingsByBand(rows);
  assert.strictEqual(tree[0].title, '15m');
  const woz = tree[0].bands.find((b) => b.band === 'wozduh');
  assert.strictEqual(woz.groups[0].key, 'm15.vwema');
  assert.ok(woz.groups[0].slope);
  const rsi = tree[0].bands.find((b) => b.band === 'rsi_close');
  assert.strictEqual(rsi.groups[0].key, 'm15.ema7');
  assert.strictEqual(tree[1].title, '1h');
});

console.log('star_metric_group_test: ALL PASS');
