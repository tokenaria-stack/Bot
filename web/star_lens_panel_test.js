'use strict';

const assert = require('assert');
const StarLens = require('./ui/star-lens-panel.js');
const StarResearch = require('./ui/star-research.js');
const fs = require('fs');
const path = require('path');

async function test(name, fn) {
  await fn();
  console.log('ok', name);
}

async function main() {
  await test('clauses come from form, not from hit flags', () => {
    const root = {
      querySelector(sel) {
        const map = {
          '[data-num="mfeAtr"]': { checked: true },
          '[data-cmp="mfeAtr"]': { value: '>=' },
          '[data-bound="mfeAtr"]': { value: '5' },
          '[data-event="1R / 0.15"]': { value: 'reached' },
          '[data-event="2R / 0.15"]': { value: '' },
          '[data-event="3R / 0.15"]': { value: '' },
          '[data-event="Stop / 0.15"]': { value: '' },
          '[data-side]': { value: '' },
          '[data-status]': { value: '' },
        };
        return map[sel] || null;
      },
    };
    const clauses = StarLens.clausesFromForm(root);
    assert.deepStrictEqual(clauses[0], { kind: 'continuous', field: 'mfeAtr', cmp: '>=', bound: 5 });
    assert.deepStrictEqual(clauses[1], { kind: 'r', level: 1, state: 'reached' });
    assert.strictEqual(clauses.length, 2);
  });

  await test('catalog search is presentation only', () => {
    const rows = [
      { id: 'M15.Vwema', label: '15m VWEMA', group: 'Schema 3', section: '15m', timeframe: '15m', family: 'VWEMA', unit: 'price' },
      { id: 'M15H1Vwema', label: '15m − 1h VWEMA', group: 'Matrix', section: 'Neighboring Levels', timeframe: '15m−1h', family: 'relation', unit: 'stored gap' },
    ];
    assert.strictEqual(StarLens.filterCatalog(rows, 'vwema').length, 2);
    assert.strictEqual(StarLens.filterCatalog(rows, 'M15H1').length, 1);
    assert.strictEqual(StarLens.filterCatalog(rows, 'M15H1')[0].id, 'M15H1Vwema');
  });

  await test('coordinate clause stores Field ID not label', () => {
    const root = {
      querySelector(sel) {
        const map = {
          '[data-num="mfeAtr"]': { checked: false },
          '[data-event="1R / 0.15"]': { value: 'reached' },
          '[data-event="2R / 0.15"]': { value: '' },
          '[data-event="3R / 0.15"]': { value: '' },
          '[data-event="Stop / 0.15"]': { value: '' },
          '[data-side]': { value: '' },
          '[data-status]': { value: '' },
          '[data-coord-id]': { value: 'M15H1Vwema' },
          '[data-coord-num]': { checked: true },
          '[data-coord-cmp]': { value: '>=' },
          '[data-coord-bound]': { value: '0' },
        };
        return map[sel] || null;
      },
    };
    const clauses = StarLens.clausesFromForm(root);
    assert.deepStrictEqual(clauses[1], { kind: 'continuous', field: 'M15H1Vwema', cmp: '>=', bound: 0 });
    assert.strictEqual(clauses[0].kind, 'r');
  });

  await test('viewport count does not invent membership', () => {
    const pass = [
      { index: 0, decisionAt: 1000 },
      { index: 1, decisionAt: 2000 },
      { index: 2, decisionAt: 3000 },
    ];
    assert.strictEqual(StarLens.viewCount(pass, 1500, 2500), 1);
    assert.strictEqual(StarLens.viewCount(pass, 0, 1), 0);
  });

  await test('histogram does not plot missing as a zero bar', () => {
    const html = StarLens.histogramSvg({
      rangeOk: true,
      hist: [
        { from: 0, to: 5, count: 2, openLow: true },
        { from: 5, to: 10, count: 0 },
        { from: 10, to: 15, count: 5, openHigh: true },
      ],
      min: 0,
      max: 15,
      missing: 1,
    }, 'mfeAtr', 0, true);
    assert.ok(html.includes('data-hist-from'));
    assert.ok(!html.includes('hit1R'));
  });

  await test('histogram click is a midpoint threshold, not an interval', () => {
    assert.strictEqual(StarLens.binThreshold(35, 40), 37.5);
    assert.strictEqual(StarLens.binThreshold(10, 10), 10);
    assert.strictEqual(StarLens.boundInBin(37.5, { from: 35, to: 40 }), true);
    assert.strictEqual(StarLens.boundInBin(38.7, { from: 35, to: 40 }), true);
    assert.strictEqual(StarLens.boundInBin(40, { from: 35, to: 40 }), false);
    assert.strictEqual(StarLens.boundInBin(41, { from: 40, to: 50, openHigh: true, openLow: false }), true);
    const html = StarLens.histogramSvg({
      rangeOk: true,
      hist: [
        { from: 0, to: 5, count: 2, openLow: true },
        { from: 5, to: 10, count: 0 },
        { from: 10, to: 15, count: 5, openHigh: true },
      ],
      min: 0,
      max: 15,
      missing: 1,
    }, 'mfeAtr', 7.5, true);
    assert.ok(html.includes('data-hist-from'));
    assert.ok(html.includes('#f0b429'));
    assert.ok(!html.includes('hit1R'));
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(!src.includes('histSel'));
    assert.ok(!src.includes('KindRange'));
    assert.ok(src.includes('binThreshold'));
  });

  await test('chart range uses chart unix time, not TimeCamera bar indices', () => {
    StarLens._resetForTests();
    StarLens.init({
      visibleRangeMs: () => ({ from: 1_700_000_000_000, to: 1_700_100_000_000 }),
      fetchSources: async () => null,
      fetchEval: async () => null,
    });
    const range = StarLens.chartRange();
    assert.strictEqual(range.from, 1_700_000_000_000);
    const pass = [{ decisionAt: 1_700_050_000_000 }, { decisionAt: 1_800_000_000_000 }];
    assert.strictEqual(StarLens.viewCount(pass, range.from, range.to), 1);
    assert.strictEqual(StarLens.viewCount(pass, 50 * 1000, 130 * 1000), 0);
  });

  await test('getMarks clips to the viewport and does not rewrite pass', () => {
    StarLens._resetForTests();
    StarLens.init({
      visibleRangeMs: () => ({ from: 1000, to: 3000 }),
      fetchSources: async () => null,
      fetchEval: async () => null,
    });
    const pass = [
      { index: 0, decisionAt: 500 },
      { index: 1, decisionAt: 1500 },
      { index: 2, decisionAt: 2500 },
      { index: 3, decisionAt: 3500 },
    ];
    StarLens._setLastForTests({ pass: pass, population: 4, lensPass: 4 });
    StarLens.setShowStars(true);
    StarLens.noteViewport();
    const marks = StarLens.getMarks();
    assert.deepStrictEqual(marks.map((m) => m.index), [1, 2]);
    assert.strictEqual(marks.length, StarLens.viewCount(pass, 1000, 3000));
    assert.strictEqual(pass.length, 4);
    assert.strictEqual(marks[0], pass[1]);
    const overlay = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const note = overlay.split('function noteViewport')[1].split('function getMarks')[0];
    assert.ok(!note.includes('paint('));
    assert.ok(note.includes('paintViewCount'));
    assert.ok(overlay.includes('return marksInView'));
  });

  await test('show off returns no marks while pass remains', () => {
    StarLens._resetForTests();
    StarLens.setShowStars(false);
    StarLens._setLastForTests({ pass: [{ index: 1, decisionAt: 1500 }], population: 1, lensPass: 1 });
    assert.deepStrictEqual(StarLens.getMarks(), []);
  });

  await test('show defaults off and init does not evaluate', async () => {
    let evals = 0;
    StarLens._resetForTests();
    assert.strictEqual(StarLens.getShowStars(), false);
    StarLens.init({
      visibleRangeMs: () => ({ from: 1000, to: 3000 }),
      fetchSources: async () => ({ populations: [{ id: 'all', name: 'all', count: 1 }] }),
      fetchEval: async () => {
        evals += 1;
        return { pass: [{ index: 0, decisionAt: 1500 }], population: 1, lensPass: 1 };
      },
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.strictEqual(evals, 0);
    assert.strictEqual(StarLens.getShowStars(), false);
    StarLens._setLastForTests({ pass: [{ index: 0, decisionAt: 1500 }], population: 1, lensPass: 1 });
    StarLens.noteViewport();
    assert.deepStrictEqual(StarLens.getMarks(), []);
    StarLens.setShowStars(true);
    assert.strictEqual(StarLens.getMarks().length, 1);
    StarLens.setShowStars(false);
    assert.deepStrictEqual(StarLens.getMarks(), []);
    const prevDoc = global.document;
    global.document = { getElementById() { return null; } };
    try {
      await StarLens.evaluate();
    } finally {
      global.document = prevDoc;
    }
    assert.strictEqual(evals, 1);
    assert.strictEqual(StarLens.getShowStars(), false);
  });

  await test('startup source load must not call evaluate', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes("showStars: false"));
    assert.ok(src.includes('data-show> Show stars on chart'));
    assert.ok(!src.includes('data-show checked'));
    const afterSources = src.split('fetchSources().then')[1];
    assert.ok(afterSources);
    const thenBody = afterSources.split('fetchCatalog()')[0];
    assert.ok(!thenBody.includes('evaluate()'));
    assert.ok(src.includes('if (state.showStars && !state.last)'));
  });

  await test('clear drops the selected star only', async () => {
    StarResearch._resetForTests();
    StarResearch.init({
      fetchStar: async (index) => ({ index, count: 10, row: { decisionAt: 1000 + index } }),
      seek: () => true,
    });
    assert.strictEqual(await StarResearch.selectNumber(5), true);
    assert.strictEqual(StarResearch.clear(), true);
    assert.strictEqual(StarResearch.getState().index, null);
    assert.strictEqual(StarResearch.getState().row, null);
  });

  await test('prev/next follow evaluator pass order', async () => {
    StarResearch._resetForTests();
    StarResearch.init({
      fetchStar: async (index) => ({ index, count: 10, row: { decisionAt: 1000 + index } }),
      seek: () => true,
    });
    StarResearch.setWalk([4, 7, 9]);
    assert.strictEqual(await StarResearch.selectNumber(5), true);
    assert.strictEqual(await StarResearch.next(), true);
    assert.strictEqual(StarResearch.getState().index, 7);
    assert.strictEqual(await StarResearch.previous(), true);
    assert.strictEqual(StarResearch.getState().index, 4);
  });

  await test('rail is a scroll container', () => {
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(css.includes('.star-inspection-scroll'));
    assert.ok(css.includes('overflow-y: auto'));
    assert.ok(css.includes('overscroll-behavior: contain'));
  });

  await test('panel source has no R math', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('/api/research/star-lens/catalog'));
    assert.ok(!src.includes('hit1R'));
    assert.ok(!src.includes('Schema3[M15.Vwema]'));
    assert.ok(!src.includes('KindRange'));
  });

  await test('paint controls live in the style menu, not the lens form', () => {
    const lens = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const shell = fs.readFileSync(path.join(__dirname, 'ui/star-inspection-panel.js'), 'utf8');
    assert.ok(!lens.includes('data-paint-shape'));
    assert.ok(!lens.includes('star-lens-paint'));
    assert.ok(shell.includes('data-paint-shape'));
    assert.ok(shell.includes('data-paint-size'));
    assert.ok(shell.includes('data-paint-up'));
    assert.ok(shell.includes('applyChartStyle'));
    assert.ok(!lens.includes('wozduh_crossover_prefs'));
  });

  await test('coordinate tree is vertically resizable and catalog uses Field swatches', () => {
    const lens = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(lens.includes('data-coord-resize'));
    assert.ok(lens.includes('StarInspectionSwatches'));
    assert.ok(lens.includes('catalogSwatch'));
    assert.ok(css.includes('ns-resize'));
    assert.ok(css.includes('star-lens-cat-resize'));
    const research = fs.readFileSync(path.join(__dirname, 'ui/star-research.js'), 'utf8');
    assert.ok(/paintNav\(\);\s*bindChartClick\(\);/.test(research));
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
