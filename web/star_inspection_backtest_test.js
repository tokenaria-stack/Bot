/**
 * BACKTESTER-V1-DRAWDOWN-AND-MICROSCOPE-INTEGRATION-1
 * Run: node web/star_inspection_backtest_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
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
  assert.ok(html.includes('is-pos'));
  assert.ok(html.includes('Loss'));
  assert.ok(html.includes('is-neg'));
  assert.ok(html.includes('PnL $'));
  assert.ok(html.includes('-367.58'));
  assert.ok(!html.includes('$-367.58'));
  assert.ok(html.includes('-1.22R'));
  assert.ok(!html.includes('Geometry'));
  assert.ok(!html.includes('Entry'));
  assert.ok(!html.includes('Stop'));
  assert.ok(!html.includes('Target'));
  assert.ok(!html.includes('Exit'));
  assert.ok(!html.includes('84,136.95'));
  assert.ok(!html.includes('>MAE<'));
  assert.ok(!/>MFE</.test(html));
});

test('incomplete Inspect View does not invent exit or realized', () => {
  const html = SI.backtestExecutionHtml(incomplete);
  assert.ok(html.includes('Incomplete'));
  assert.ok(html.includes('no_dual_touch'));
  assert.ok(html.includes('not_closed'));
  assert.ok(!html.includes('Exit reason'));
  assert.ok(!html.includes('2.00'));
  assert.ok(!html.includes('3.00'));
});

test('ordinary Star index clears Backtest Execution', () => {
  SI._resetForTests();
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

test('scoped pack keeps execution across walk members', () => {
  SI._resetForTests();
  const pack = {
    runId: 'r1',
    ordinal: 4,
    trades: [
      { tradeId: 'T1', starRef: { index: 4 }, result: 'Loss', entryNotional: 14800, realizedPnl: { value: -84.27 } },
      { tradeId: 'T2', starRef: { index: 8 }, status: 'open_incomplete', result: 'Incomplete' },
    ],
  };
  SI.armBacktestExecution(closed, { pack: pack, runId: 'r1', ordinal: 4, color: '#ffa726' });
  const kept = SI.syncBacktestExecution(8);
  assert.ok(kept);
  assert.strictEqual(kept.expectedIndex, 8);
  assert.strictEqual(kept.ordinal, 4);
  SI.syncBacktestExecution(9);
  assert.ok(SI.getBacktestExecution());
  assert.strictEqual(SI.getBacktestExecution().expectedIndex, null);
});

test('path stop-first is red, target-first is green', () => {
  assert.strictEqual(SI.pathTone('Stop first'), 'is-neg');
  assert.strictEqual(SI.pathTone('Target first'), 'is-pos');
});

test('PnL signs: plus, minus, zero', () => {
  assert.strictEqual(SI.fmtSigned(135.31, 2), '+135.31');
  assert.strictEqual(SI.fmtSigned(-106.15, 2), '-106.15');
  assert.strictEqual(SI.fmtSigned(0, 2), '0.00');
  assert.strictEqual(SI.fmtSigned(1.2, 2, 'R'), '+1.20R');
  assert.strictEqual(SI.fmtSigned(-1.15, 2, '%'), '-1.15%');
  const win = Object.assign({}, closed, {
    realizedPnl: { value: 135.31 },
    realizedR: { value: 1.15 },
  });
  SI._resetForTests();
  SI.armBacktestExecution(win, {
    pack: { trades: [{ tradeId: 'T1', starRef: { index: 4 }, result: 'Win', entryNotional: 10000 }] },
  });
  const html = SI.backtestExecutionHtml(SI.getBacktestExecution().view);
  assert.ok(html.includes('+135.31'));
  assert.ok(html.includes('+1.15R'));
  assert.ok(html.includes('+1.35%'));
  assert.ok(!html.includes('$+'));
  const z = Object.assign({}, closed, { realizedPnl: { value: 0 }, realizedR: { value: 0 } });
  const zhtml = SI.backtestExecutionHtml(z);
  assert.ok(zhtml.includes('>0.00<'));
  assert.ok(zhtml.includes('>0.00R<'));
  assert.ok(!zhtml.includes('+0.00'));
});

test('header palette mapping is exact', () => {
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
  assert.ok(css.includes('--star-hdr-1: #2A396D'));
  assert.ok(css.includes('--star-hdr-2: #284257'));
  assert.ok(css.includes('--star-hdr-3: #2A2E37'));
  assert.ok(css.includes('.star-fold[data-fold="star"] > summary'));
  assert.ok(css.includes('background: var(--star-hdr-1)'));
  assert.ok(css.includes('.star-fold[data-fold="backtest"] > summary'));
  assert.ok(css.includes('.star-cond-fold > .star-lens-draft-sum'));
  assert.ok(css.includes('.star-group > summary'));
  assert.ok(css.includes('background: var(--star-hdr-2)'));
  assert.ok(css.includes('.star-band > summary'));
  assert.ok(css.includes('background: var(--star-hdr-3)'));
  assert.ok(!css.includes('background: #334455'));
  assert.ok(!css.includes('background: #4F4437'));
  assert.ok(css.includes('#26a69a'));
  assert.ok(css.includes('#ef5350'));
});

test('closed view PnL percent uses packed notional, not a new formula', () => {
  SI._resetForTests();
  SI.armBacktestExecution(closed, {
    pack: { trades: [{ tradeId: 'T1', starRef: { index: 4 }, result: 'Loss', entryNotional: 10000 }] },
    runId: 'r1',
  });
  const html = SI.backtestExecutionHtml(SI.getBacktestExecution().view);
  assert.ok(html.includes('-3.68%'));
});

test('scoped microscope explain uses the selected run definition, not the live Lens draft', () => {
  SI._resetForTests();
  const nested = {
    op: 'any_of',
    children: [
      { clause: { kind: 'side', side: 'up' } },
      { clause: { kind: 'side', side: 'down' } },
    ],
  };
  SI.armBacktestExecution(closed, {
    pack: {
      parentId: 'run-parent',
      lens: {
        source: 'discovery',
        clauses: [{ kind: 'side', side: 'up' }, { kind: 'side', side: 'down' }],
        expression: nested,
        validationContext: 'lens',
      },
      trades: [{ tradeId: 'T1', starRef: { index: 4 }, result: 'Loss', entryNotional: 10000 }],
    },
    runId: 'r-nested',
  });
  const def = SI.getExplainDefinition();
  assert.strictEqual(def.source, 'discovery');
  assert.strictEqual(def.parentId, 'run-parent');
  assert.strictEqual(def.expression.op, 'any_of');
  assert.strictEqual(def.expression.children.length, 2);
  assert.strictEqual(def.validationContext, 'lens');
  SI.armBacktestExecution(closed, {
    pack: {
      parentId: 'legacy-parent',
      lens: {
        source: 'all',
        clauses: [{ kind: 'side', side: 'up' }],
      },
      trades: [{ tradeId: 'T1', starRef: { index: 4 }, result: 'Loss', entryNotional: 10000 }],
    },
    runId: 'r-legacy',
  });
  const legacy = SI.getExplainDefinition();
  assert.strictEqual(legacy.parentId, 'legacy-parent');
  assert.strictEqual(legacy.expression, null);
  assert.strictEqual(legacy.clauses[0].side, 'up');
  SI.armBacktestExecution(closed, {
    pack: { trades: [{ tradeId: 'T1', starRef: { index: 4 } }] },
    runId: 'r-missing',
  });
  assert.strictEqual(SI.getExplainDefinition(), null);
  SI.clearBacktestExecution();
});

test('Path is not an independent fold; primary folds persist', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ui/star-inspection-panel.js'), 'utf8');
  assert.ok(!src.includes("fold('path'"));
  assert.ok(src.includes("fold('star'"));
  assert.ok(src.includes("fold('backtest'"));
  assert.ok(src.includes('star-microscope-folds-v1'));
  assert.ok(src.includes('id="star-research-pin"'));
});

console.log('ok star_inspection_backtest_test');
