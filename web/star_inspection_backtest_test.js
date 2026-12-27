/**
 * BACKTESTER-V1-DRAWDOWN-AND-MICROSCOPE-INTEGRATION-1
 * Run: node web/star_inspection_backtest_test.js
 */
'use strict';

const assert = require('assert');
const SI = require('./ui/star-inspection-panel.js');

function test(name, fn) {
  fn();
  console.log('ok', name);
}

const closed = {
  tradeId: 'T1',
  side: 'long',
  status: 'closed',
  starRef: { index: 4 },
  geometryEntry: 84437.1,
  entry: { price: 84437.1 },
  stopPrice: 84136.95,
  tpPrice: 84737.25,
  exit: { price: 84136.95 },
  exitReason: 'stop',
  realizedPnl: { value: -367.58 },
  realizedR: { value: -1.22 },
  maePrice: 399.5,
  mfePrice: 12,
};

const incomplete = {
  tradeId: 'T2',
  side: 'short',
  status: 'open_incomplete',
  incompleteReason: 'no_dual_touch',
  starRef: { index: 8 },
  geometryEntry: 100,
  entry: { price: 100.5 },
  stopPrice: 110,
  tpPrice: 80,
  exitUnavailable: 'not_closed',
  realizedPnl: { unavailable: 'not_closed' },
  realizedR: { unavailable: 'not_closed' },
  maePrice: 2,
  mfePrice: 3,
};

test('closed Inspect View paints stored fields', () => {
  const html = SI.backtestExecutionHtml(closed);
  assert.ok(html.includes('T1'));
  assert.ok(html.includes('LONG'));
  assert.ok(html.includes('-367.58'));
  assert.ok(html.includes('-1.22R'));
  assert.ok(html.includes('84,136.95'));
  assert.ok(html.includes('stop'));
  assert.ok(!html.includes('not_closed'));
});

test('incomplete Inspect View does not invent exit or realized', () => {
  const html = SI.backtestExecutionHtml(incomplete);
  assert.ok(html.includes('Incomplete'));
  assert.ok(html.includes('no_dual_touch'));
  assert.ok(html.includes('not_closed'));
  assert.ok(!html.includes('Exit reason'));
  assert.ok(html.includes('2.00'));
  assert.ok(html.includes('3.00'));
});

test('ordinary Star index clears Backtest Execution', () => {
  SI.armBacktestExecution(closed);
  assert.strictEqual(SI.getBacktestExecution().expectedIndex, 4);
  SI.syncBacktestExecution(9);
  assert.strictEqual(SI.getBacktestExecution(), null);
});

test('matching index keeps the armed View', () => {
  SI.armBacktestExecution(closed);
  const kept = SI.syncBacktestExecution(4);
  assert.strictEqual(kept.view.tradeId, 'T1');
});

test('second arm replaces first; clear drops context', () => {
  SI.armBacktestExecution(closed);
  SI.armBacktestExecution(incomplete);
  assert.strictEqual(SI.getBacktestExecution().view.tradeId, 'T2');
  SI.clearBacktestExecution();
  assert.strictEqual(SI.getBacktestExecution(), null);
});

test('invalid starRef does not arm', () => {
  SI.armBacktestExecution({ tradeId: 'T9', starRef: {} });
  assert.strictEqual(SI.getBacktestExecution(), null);
});

console.log('ok star_inspection_backtest_test');
