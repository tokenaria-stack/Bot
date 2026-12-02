'use strict';

const assert = require('assert');
const API = require('./api.js');
const workspace = require('fs').readFileSync(require('path').join(__dirname, 'ui/workspace.js'), 'utf8');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('missing rsxSettings throws MarketKey, not .length', () => {
  let err;
  try {
    API._requireRsxSettings(undefined, 'BTCUSDT', '1h');
  } catch (e) { err = e; }
  assert.ok(err);
  assert.ok(/MarketKey BTCUSDT\/1h/.test(err.message));
  assert.ok(/rsxSettings/.test(err.message));
});

test('payload without times throws MarketKey', () => {
  let err;
  try {
    API._requireColumnarPayload({ candles: {} }, 'BTCUSDT', '1h');
  } catch (e) { err = e; }
  assert.ok(err);
  assert.ok(/missing field times/.test(err.message));
  assert.ok(/BTCUSDT\/1h/.test(err.message));
});

test('valid times array is accepted', () => {
  const out = API._requireColumnarPayload({ times: [1, 2] }, 'BTCUSDT', '1h');
  assert.strictEqual(out.times.length, 2);
});

test('workspace hydrate passes rsxSettings and BTCUSDT tf', () => {
  assert.ok(workspace.includes('rsxSettings'));
  assert.ok(workspace.includes('tf: mk.timeframe'));
  assert.ok(workspace.includes('symbol: mk.symbol'));
  assert.ok(!workspace.includes('data-slot-auto'));
  assert.ok(!workspace.includes('data-slot-log'));
});

console.log('mtf_slot_history_hydration_test ok');
