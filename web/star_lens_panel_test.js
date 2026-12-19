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
    assert.ok(css.includes('#star-lens'));
    assert.ok(css.includes('overflow-y: auto'));
    assert.ok(css.includes('overscroll-behavior: contain'));
  });

  await test('lens mounts inside inspection chrome, not microscope scroll', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes("getElementById('star-inspection')"));
    assert.ok(src.includes('host.insertBefore(root, bar)'));
    assert.ok(!src.includes('scroll.insertBefore(root, scroll.firstChild)'));
    assert.ok(!src.includes('Population / Lens'));
    assert.ok(src.includes("if (document.getElementById('star-lens')) return"));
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

  await test('Aligned-4 template is four same_direction slope clauses', () => {
    const clauses = StarLens.aligned4Clauses();
    assert.strictEqual(clauses.length, 4);
    assert.ok(StarLens.isAligned4(clauses));
    assert.deepStrictEqual(clauses.map((c) => c.field), ['M15.Slope', 'H1.Slope', 'H4.Slope', 'D1.Slope']);
    clauses.forEach((c) => assert.strictEqual(c.kind, 'same_direction'));
    assert.strictEqual(StarLens.isAligned4(clauses.slice(0, 3)), false);
  });

  await test('Aligned-4 apply uses universe parent and existing evaluate counts', async () => {
    StarLens._resetForTests();
    let evalBody = null;
    const empty = { checked: false, value: '', disabled: false };
    const source = { value: 'up', options: [{ value: 'all' }, { value: 'up' }] };
    const list = { textContent: '', innerHTML: '' };
    const counts = {
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-mix]': { textContent: '' },
      '[data-show]': { checked: false },
    };
    const root = {
      querySelector(sel) {
        if (sel === '[data-source]') return source;
        if (sel === '[data-aligned4-list]') return list;
        if (counts[sel]) return counts[sel];
        return empty;
      },
    };
    global.document = {
      getElementById(id) { return id === 'star-lens' ? root : null; },
    };
    StarLens.init({
      fetchEval: async (body) => {
        evalBody = body;
        return { population: 8783, lensPass: 1751, chartView: 3, discovery: 1, holdout: 0, pass: [], numbers: [], events: [] };
      },
    });
    try {
      const last = await StarLens.applyAligned4(root);
      assert.strictEqual(evalBody.source, 'all');
      assert.ok(StarLens.isAligned4(evalBody.clauses), JSON.stringify(evalBody.clauses));
      assert.strictEqual(evalBody.clauses.length, 4);
      assert.strictEqual(last.population, 8783);
      assert.strictEqual(last.lensPass, 1751);
      assert.notStrictEqual(last.lensPass, last.chartView);
    } finally {
      delete global.document;
    }
  });

  await test('Compare labels, defaults, and identical-membership rules', () => {
    const a4 = StarLens.aligned4Clauses();
    assert.strictEqual(StarLens.compareLabel({ id: 'all', operation: 'universe', count: 8783 }), 'Universe');
    assert.strictEqual(StarLens.compareLabel({ id: 'abc', operation: 'lens', count: 1751, clauses: a4 }), 'Aligned-4');
    assert.strictEqual(StarLens.compareLabel({ id: '957a52bfdeadbeef', operation: 'lens', count: 10, clauses: [] }), 'Unfiltered child');
    assert.strictEqual(StarLens.compareLabel({ id: '9f882057xxxx', operation: 'lens', count: 0, clauses: [] }), 'Empty · 0 Stars');
    assert.strictEqual(StarLens.compareLabel({
      id: 'be321c6cxxxx', operation: 'lens', count: 10,
      clauses: [{ kind: 'r', level: 1, state: 'reached' }],
    }), '1R reached');
    assert.strictEqual(StarLens.compareLabel({
      id: 'deadbeefxxxx', operation: 'lens', count: 10,
      clauses: [{ kind: 'continuous', field: 'mfeAtr', cmp: '>=', bound: 1.5 }],
    }), 'MFE ATR >= 1.5');
    assert.strictEqual(StarLens.compareLabel({
      id: 'unknowndeadxx', operation: 'lens', count: 10,
      clauses: [{ kind: 'mystery' }],
    }), 'Saved · unknownd');
    assert.strictEqual(StarLens.isCompareEligible({ id: 'up', operation: 'source' }), false);
    assert.strictEqual(StarLens.isCompareEligible({ id: 'old', operation: 'lens', compareEligible: false }), false);
    const pops = [
      { id: 'all', operation: 'universe', compareEligible: true, count: 8783 },
      { id: 'up', operation: 'source', compareEligible: false, count: 1 },
      { id: '957a52bf', operation: 'lens', compareEligible: true, count: 8783, clauses: [] },
      { id: 'aligned-id', operation: 'lens', compareEligible: true, count: 1751, clauses: a4 },
      { id: 'old', operation: 'lens', compareEligible: false, count: 4160, clauses: [{ kind: 'r', level: 1, state: 'reached' }] },
    ];
    assert.deepStrictEqual(StarLens.compareChoices({ populations: pops }).map((p) => p.id), ['all', '957a52bf', 'aligned-id']);
    assert.deepStrictEqual(StarLens.defaultCompareIds(pops), { a: 'all', b: 'aligned-id' });
    assert.deepStrictEqual(StarLens.defaultCompareIds(pops.filter((p) => p.id !== 'aligned-id')), { a: 'all', b: '957a52bf' });
    const noA4 = pops.filter((p) => p.id !== 'aligned-id');
    noA4.push({
      id: 'r1', operation: 'lens', compareEligible: true, count: 10,
      clauses: [{ kind: 'r', level: 1, state: 'reached' }],
    });
    assert.deepStrictEqual(StarLens.defaultCompareIds(noA4), { a: 'all', b: 'r1' });
    assert.strictEqual(StarLens.identicalMembership({
      a: { count: 8783 }, b: { count: 8783 }, intersection: 8783, aOnly: 0, bOnly: 0,
    }), true);
    assert.strictEqual(StarLens.identicalMembership({
      a: { count: 8783 }, b: { count: 8783 }, intersection: 4000, aOnly: 4783, bOnly: 4783,
    }), false);
    assert.strictEqual(StarLens.statusLabel('SURVIVED_WINDOW'), 'Survived window');
    assert.strictEqual(StarLens.mapCompareError('star lens: unknown population missing-id'), 'Unknown population.');
    assert.strictEqual(StarLens.mapCompareError('star lens: missing parent de44'), 'This saved population has a missing parent and cannot be compared.');
    assert.strictEqual(StarLens.mapCompareError('starlens: provenance differs'), 'This population belongs to a different research dataset and cannot be compared here.');
    assert.strictEqual(StarLens.mapCompareError('star lens: unsupported source up'), 'This population type is not supported in Compare.');
  });

  await test('Compare submits two saved ids and leaves BUILD state', async () => {
    StarLens._resetForTests();
    let compareBody = null;
    let evalCount = 0;
    const source = { value: 'all', options: [{ value: 'all' }] };
    const cmpA = { value: 'all', innerHTML: '' };
    const cmpB = { value: 'child-1', innerHTML: '' };
    const build = { hidden: false };
    const compare = { hidden: true };
    const box = { textContent: '', innerHTML: '' };
    const modes = [
      { getAttribute() { return 'build'; }, classList: { toggle() {} } },
      { getAttribute() { return 'compare'; }, classList: { toggle() {} } },
    ];
    const lastEval = { population: 8783, lensPass: 12, chartView: 1, pass: [{ index: 1, decisionAt: 1500 }] };
    const root = {
      querySelector(sel) {
        if (sel === '[data-source]') return source;
        if (sel === '[data-compare-a]') return cmpA;
        if (sel === '[data-compare-b]') return cmpB;
        if (sel === '[data-build]') return build;
        if (sel === '[data-compare]') return compare;
        if (sel === '[data-compare-body]') return box;
        if (sel === '[data-aligned4-list]') return { textContent: '', innerHTML: '' };
        return { checked: false, value: '', disabled: false, textContent: '' };
      },
      querySelectorAll(sel) {
        if (sel === '[data-mode]') return modes;
        return [];
      },
    };
    global.document = {
      getElementById(id) { return id === 'star-lens' ? root : null; },
    };
    StarLens.init({
      visibleRangeMs: () => ({ from: 1000, to: 2000 }),
      fetchEval: async () => {
        evalCount += 1;
        return lastEval;
      },
      fetchCompare: async (body) => {
        compareBody = body;
        return {
          a: {
            id: 'all', name: 'All Stars', count: 8783, discovery: 1, holdout: 0, retentionOk: false, operation: 'universe',
            numbers: [{ field: 'mfeAtr', missing: 1, observed: 8782 }],
            events: [{ name: '1R / 0.15', reached: 4160, notReached: 4576, undefined: 47, base: 8783, rate: 4160 / 8783, rateOk: true }],
            status: { SURVIVED_WINDOW: 2777, STOP_FIRST: 5887 },
          },
          b: {
            id: 'child-1', name: 'Aligned-4', parentId: 'parent', count: 1751, discovery: 1, holdout: 0, retentionOk: true, retention: 1751 / 8783, operation: 'lens',
            numbers: [{ field: 'mfeAtr', missing: 1, observed: 1750 }],
            events: [{ name: '1R / 0.15', reached: 1, notReached: 2, undefined: 3, base: 6, rate: 1 / 6, rateOk: true }],
            status: { SURVIVED_WINDOW: 10, STOP_FIRST: 20 },
          },
          intersection: 1751,
          aOnly: 7032,
          bOnly: 0,
        };
      },
    });
    StarLens._setLastForTests(lastEval);
    try {
      const a4 = StarLens.aligned4Clauses();
      assert.deepStrictEqual(StarLens.compareChoices({
        populations: [
          { id: 'all', operation: 'universe', compareEligible: true, count: 8783 },
          { id: 'up', operation: 'source', compareEligible: false, count: 1 },
          { id: 'child-1', operation: 'lens', compareEligible: true, count: 1751, clauses: a4 },
          { id: 'old', operation: 'lens', compareEligible: false, count: 4160 },
        ],
      }).map((p) => p.id), ['all', 'child-1']);
      StarLens.fillCompareSources(root, {
        populations: [
          { id: 'all', operation: 'universe', compareEligible: true, count: 8783 },
          { id: 'up', operation: 'source', compareEligible: false, count: 1 },
          { id: 'child-1', operation: 'lens', compareEligible: true, count: 1751, clauses: a4 },
          { id: '957a52bfxxxx', operation: 'lens', compareEligible: true, count: 8783, clauses: [] },
          { id: 'old', operation: 'lens', compareEligible: false, count: 4160, clauses: [{ kind: 'r', level: 1, state: 'reached' }] },
        ],
      });
      assert.strictEqual(cmpA.value, 'all');
      assert.strictEqual(cmpB.value, 'child-1');
      StarLens.setMode('compare', root);
      const got = await StarLens.runCompare();
      assert.deepStrictEqual(compareBody, { a: 'all', b: 'child-1' });
      assert.strictEqual(got.intersection, 1751);
      const html = String(box.innerHTML);
      assert.ok(html.indexOf('1,751') >= 0);
      assert.ok(html.indexOf('8,782 / 1 missing') >= 0);
      assert.ok(html.indexOf('1,750 / 1 missing') >= 0);
      assert.ok(html.indexOf('Undefined') >= 0);
      assert.ok(html.indexOf('Survived window') >= 0);
      assert.ok(html.indexOf('title="SURVIVED_WINDOW"') >= 0);
      assert.ok(html.indexOf('Identical membership') < 0);
      assert.ok(html.indexOf('A only') >= 0);
      assert.strictEqual(evalCount, 0);
      cmpB.value = '957a52bfxxxx';
      await StarLens.runCompare();
      StarLens.fillCompareSources(root, {
        populations: [
          { id: 'all', operation: 'universe', compareEligible: true, count: 8783 },
          { id: 'child-1', operation: 'lens', compareEligible: true, count: 1751, clauses: a4 },
          { id: '957a52bfxxxx', operation: 'lens', compareEligible: true, count: 8783, clauses: [] },
        ],
      });
      StarLens.setMode('build', root);
      StarLens.setMode('compare', root);
      assert.strictEqual(cmpA.value, 'all');
      assert.strictEqual(cmpB.value, '957a52bfxxxx');
      assert.strictEqual(StarLens.getShowStars(), false);
      StarLens.setShowStars(true);
      StarLens.setMode('build', root);
      assert.strictEqual(build.hidden, false);
      assert.strictEqual(compare.hidden, true);
      StarLens.noteViewport();
      const marks = StarLens.getMarks();
      assert.strictEqual(marks.length, 1);
      assert.strictEqual(marks[0].index, 1);
    } finally {
      StarLens.setShowStars(false);
      delete global.document;
    }
  });

  await test('fillCompareSources in Compare requests the default eligible pair', async () => {
    StarLens._resetForTests();
    let n = 0;
    let last = null;
    const cmpA = { value: '', innerHTML: '' };
    const cmpB = { value: '', innerHTML: '' };
    const box = { textContent: '', innerHTML: '' };
    const root = {
      querySelector(sel) {
        if (sel === '[data-compare-a]') return cmpA;
        if (sel === '[data-compare-b]') return cmpB;
        if (sel === '[data-compare-body]') return box;
        if (sel === '[data-compare-note]') return { textContent: '' };
        if (sel === '[data-build]') return { hidden: true };
        if (sel === '[data-compare]') return { hidden: false };
        return { checked: false, value: '', textContent: '', classList: { toggle() {} } };
      },
      querySelectorAll() { return []; },
    };
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchCompare: async (body) => {
        n += 1;
        last = body;
        return {
          a: { id: 'all', count: 8, numbers: [], events: [], status: {} },
          b: { id: 'r1', count: 2, numbers: [], events: [], status: {} },
          intersection: 2, aOnly: 6, bOnly: 0,
        };
      },
    });
    try {
      StarLens.setMode('compare', root);
      StarLens.fillCompareSources(root, {
        populations: [
          { id: 'all', operation: 'universe', compareEligible: true, count: 8 },
          { id: 'old', operation: 'lens', compareEligible: false, count: 4, clauses: [{ kind: 'r', level: 1, state: 'reached' }] },
          { id: 'r1', operation: 'lens', compareEligible: true, count: 2, clauses: [{ kind: 'r', level: 1, state: 'reached' }] },
        ],
      });
      await new Promise((r) => setTimeout(r, 0));
      assert.strictEqual(cmpA.value, 'all');
      assert.strictEqual(cmpB.value, 'r1');
      assert.ok(n >= 1);
      assert.deepStrictEqual(last, { a: 'all', b: 'r1' });
      const before = n;
      StarLens.fillCompareSources(root, {
        populations: [
          { id: 'all', operation: 'universe', compareEligible: true, count: 8 },
          { id: 'r1', operation: 'lens', compareEligible: true, count: 2, clauses: [{ kind: 'r', level: 1, state: 'reached' }] },
        ],
      });
      await new Promise((r) => setTimeout(r, 0));
      assert.strictEqual(n, before);
    } finally {
      delete global.document;
    }
  });

  await test('Compare ignores a stale response after a newer selection', async () => {
    StarLens._resetForTests();
    const pending = [];
    const box = { textContent: '', innerHTML: '' };
    const cmpA = { value: 'all', innerHTML: '' };
    const cmpB = { value: 'first', innerHTML: '' };
    const root = {
      querySelector(sel) {
        if (sel === '[data-compare-a]') return cmpA;
        if (sel === '[data-compare-b]') return cmpB;
        if (sel === '[data-compare-body]') return box;
        if (sel === '[data-build]') return { hidden: false };
        if (sel === '[data-compare]') return { hidden: false };
        return { checked: false, value: '', textContent: '' };
      },
      querySelectorAll() { return []; },
    };
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchCompare: (body) => new Promise((resolve) => { pending.push({ body, resolve }); }),
    });
    try {
      const first = StarLens.runCompare();
      cmpB.value = 'second';
      const second = StarLens.runCompare();
      pending[0].resolve({
        a: { id: 'all', name: 'All Stars', count: 1, numbers: [], events: [], status: {} },
        b: { id: 'first', name: 'first', count: 1, numbers: [], events: [], status: {} },
        intersection: 1, aOnly: 0, bOnly: 0,
      });
      await first;
      assert.ok(String(box.innerHTML).indexOf('Loading') >= 0 || String(box.innerHTML).indexOf('second') < 0);
      pending[1].resolve({
        a: { id: 'all', name: 'Universe', count: 3, numbers: [{ field: 'mfeAtr', observed: 3, missing: 0 }], events: [], status: {} },
        b: { id: 'second', name: 'Aligned-4', count: 2, numbers: [{ field: 'mfeAtr', observed: 2, missing: 0 }], events: [], status: {} },
        intersection: 2, aOnly: 1, bOnly: 0,
      });
      await second;
      const html = String(box.innerHTML);
      assert.ok(html.indexOf('Aligned-4') >= 0);
      assert.ok(html.indexOf('A only') >= 0);
      assert.ok(html.indexOf('Identical membership') < 0);
    } finally {
      delete global.document;
    }
  });

  await test('stored names override derived labels; duplicates get short IDs', () => {
    const a4 = StarLens.aligned4Clauses();
    assert.strictEqual(StarLens.savedDisplayName({
      id: 'aligned-id', operation: 'lens', count: 1751, clauses: a4, name: 'Strong Daily Alignment',
    }), 'Strong Daily Alignment');
    assert.strictEqual(StarLens.compareLabel({
      id: 'be321c6cxxxx', operation: 'lens', count: 10,
      clauses: [{ kind: 'r', level: 1, state: 'reached' }],
      name: 'RSI Close Above Channel',
    }), 'RSI Close Above Channel');
    assert.strictEqual(StarLens.compareLabel({ id: 'all', operation: 'universe', count: 8783 }), 'Universe');
    assert.strictEqual(StarLens.compareLabel({ id: 'abc', operation: 'lens', count: 1751, clauses: a4 }), 'Aligned-4');
    assert.strictEqual(StarLens.compareLabel({ id: '957a52bfdeadbeef', operation: 'lens', count: 10, clauses: [] }), 'Unfiltered child');
    assert.strictEqual(StarLens.compareLabel({ id: '9f882057xxxx', operation: 'lens', count: 0, clauses: [] }), 'Empty · 0 Stars');
    const dups = StarLens.duplicateDisplayNames([
      { id: 'aaaaaaaa', operation: 'lens', name: 'Research Hypothesis', count: 1, clauses: [{ kind: 'side', side: 'up' }] },
      { id: 'bbbbbbbbcccc', operation: 'lens', name: 'Research Hypothesis', count: 2, clauses: [{ kind: 'side', side: 'down' }] },
      { id: 'uniqueidxx', operation: 'lens', name: 'Other', count: 3, clauses: [{ kind: 'side', side: 'up' }] },
    ]);
    assert.ok(dups['Research Hypothesis']);
    assert.ok(!dups.Other);
    assert.strictEqual(StarLens.selectorLabel({
      id: 'bbbbbbbbcccc', operation: 'lens', name: 'Research Hypothesis', count: 2,
      clauses: [{ kind: 'side', side: 'down' }],
    }, dups), 'Research Hypothesis · bbbbbbbb');
    assert.strictEqual(StarLens.selectorLabel({
      id: 'uniqueidxx', operation: 'lens', name: 'Other', count: 3,
      clauses: [{ kind: 'side', side: 'up' }],
    }, dups), 'Other');
    assert.strictEqual(StarLens.selectorLabel({ id: 'all', operation: 'universe', name: 'All Stars', count: 8783 }), 'All Stars');
  });

  await test('save payload includes name; rename keeps BUILD and COMPARE ids', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('clauses: state.clauses, name: name'));
    assert.ok(src.includes("fetch('/api/research/star-lens/rename'"));
    assert.ok(src.includes('alreadySaved'));
    assert.ok(src.includes('data-save-name'));
    assert.ok(src.includes('data-rename'));
    assert.ok(!src.includes('data-rename-name'));
    assert.ok(src.includes('star-lens-name-actions'));
    StarLens._resetForTests();
    const cmpA = { value: '', innerHTML: '' };
    const cmpB = { value: '', innerHTML: '' };
    const root = {
      querySelector(sel) {
        if (sel === '[data-compare-a]') return cmpA;
        if (sel === '[data-compare-b]') return cmpB;
        if (sel === '[data-compare-note]') return { textContent: '' };
        return { checked: false, value: '', textContent: '', innerHTML: '', hidden: false };
      },
    };
    const pops = [
      { id: 'all', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
      {
        id: 'child-a', operation: 'lens', name: 'Old Name', count: 10, compareEligible: true,
        clauses: [{ kind: 'side', side: 'up' }],
      },
    ];
    StarLens.fillCompareSources(root, { populations: pops });
    assert.strictEqual(cmpA.value, 'all');
    assert.strictEqual(cmpB.value, 'child-a');
    pops[1].name = 'Renamed Child';
    StarLens.fillCompareSources(root, { populations: pops });
    assert.strictEqual(cmpA.value, 'all');
    assert.strictEqual(cmpB.value, 'child-a');
    assert.ok(String(cmpB.innerHTML).indexOf('Renamed Child') >= 0);
    assert.strictEqual(StarLens.savedDisplayName(pops[1]), 'Renamed Child');
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
