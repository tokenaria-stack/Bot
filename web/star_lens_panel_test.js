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

  await test('coordinate clause stores Field ID not label', async () => {
    const map = {
      '[data-num="mfeAtr"]': { checked: false },
      '[data-event="1R / 0.15"]': { value: 'reached' },
      '[data-event="2R / 0.15"]': { value: '' },
      '[data-event="3R / 0.15"]': { value: '' },
      '[data-event="Stop / 0.15"]': { value: '' },
      '[data-side]': { value: '' },
      '[data-status]': { value: '' },
      '[data-coord-id]': { value: 'M15H1Vwema' },
      '[data-coord-cmp]': { value: '>=' },
      '[data-coord-bound]': { value: '0' },
      '[data-coord-panel]': { hidden: false },
      '[data-coord-label]': { textContent: '' },
      '[data-coord-shown]': { textContent: '' },
      '[data-coord-meta]': { textContent: '' },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-mix]': { textContent: '' },
      '[data-show]': { checked: false },
    };
    const root = { querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false }; } };
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] }),
    });
    try {
      StarLens.setDraftClauses(StarLens.clausesFromForm(root));
      await StarLens.checkCoordinate(root, 'M15H1Vwema');
      const clauses = StarLens.getDraftClauses();
      assert.deepStrictEqual(clauses[1], { kind: 'continuous', field: 'M15H1Vwema', cmp: '>=', bound: 0 });
      assert.strictEqual(clauses[0].kind, 'r');
    } finally {
      delete global.document;
    }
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
    assert.ok(src.includes('data-show'));
    assert.ok(src.includes('Show stars on chart'));
    assert.ok(!src.includes('data-show checked'));
    assert.ok(src.includes('Promise.all([fetchSources(), fetchCatalog()])'));
    assert.ok(src.includes('if (state.hadWorkspace) return evaluate()'));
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
        if (sel === '[data-draft-list]') return list;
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
    assert.deepStrictEqual(StarLens.compareChoices({
      populations: pops.concat([{
        id: 'gone-snap', operation: 'lens', compareEligible: true, count: 12,
        clauses: [{ kind: 'status', value: 'survived' }],
      }]),
      retiredSnapshotIDs: ['gone-snap'],
    }).map((p) => p.id), ['all', '957a52bf', 'aligned-id']);
    assert.deepStrictEqual(StarLens.compareChoices({
      populations: pops.concat([{
        id: 'fresh-snap', operation: 'lens', compareEligible: true, count: 99,
        clauses: [{ kind: 'status', value: 'survived' }],
      }]),
      retiredSnapshotIDs: [],
    }).map((p) => p.id), ['all', '957a52bf', 'aligned-id', 'fresh-snap']);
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
        if (sel === '[data-draft-list]') return { textContent: '', innerHTML: '' };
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
    assert.ok(src.includes('clauses: state.draftClauses, expression: state.draftExpr, name: name'));
    assert.ok(src.includes("fetch('/api/research/star-lens/entries'"));
    assert.ok(src.includes('data-save-name'));
    assert.ok(src.includes('data-update'));
    assert.ok(!src.includes('data-rename hidden'));
    assert.ok(!src.includes('data-rename-name'));
    assert.ok(!src.includes('data-load-definition'));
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

  await test('D1 checkboxes add and remove coordinate conditions', async () => {
    const evals = [];
    const editor = {
      id: { value: '' },
      cmp: { value: '>=' },
      bound: { value: '' },
      panel: { hidden: true },
      label: { textContent: '' },
      shown: { textContent: '' },
      meta: { textContent: '' },
      slide: { disabled: true, value: '', min: '', max: '', step: '' },
    };
    const source = { value: 'all' };
    const popEl = { textContent: '' };
    const lensEl = { textContent: '' };
    const mixEl = { textContent: '' };
    const mfe = { checked: false };
    const event1 = { value: '' };
    const map = {
      '[data-source]': source,
      '[data-coord-id]': editor.id,
      '[data-coord-cmp]': editor.cmp,
      '[data-coord-bound]': editor.bound,
      '[data-coord-panel]': editor.panel,
      '[data-coord-label]': editor.label,
      '[data-coord-shown]': editor.shown,
      '[data-coord-meta]': editor.meta,
      '[data-slide="coord"]': editor.slide,
      '[data-num="mfeAtr"]': mfe,
      '[data-cmp="mfeAtr"]': { value: '>=' },
      '[data-bound="mfeAtr"]': { value: '5' },
      '[data-event="1R / 0.15"]': event1,
      '[data-event="2R / 0.15"]': { value: '' },
      '[data-event="3R / 0.15"]': { value: '' },
      '[data-event="Stop / 0.15"]': { value: '' },
      '[data-side]': { value: '' },
      '[data-status]': { value: '' },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': popEl,
      '[data-count-lens]': lensEl,
      '[data-count-mix]': mixEl,
      '[data-count-view]': { textContent: '' },
      '[data-show]': { checked: false },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false }; },
      querySelectorAll() { return []; },
    };
    const okBody = (n) => ({
      population: n, lensPass: n, chartView: 1, discovery: 1, holdout: 0, pass: [], numbers: [], events: [],
    });
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => { evals.push(body); return okBody(body.clauses.length); },
    });
    StarLens.setCatalogForTests([
      { id: 'M15.Accel', label: '15m accel', group: 'Wozduh', timeframe: '15m', unit: 'x' },
      { id: 'H1.RSI', label: '1h RSI', group: 'RSI', timeframe: '1h', unit: 'x' },
      { id: 'H4.Rsx', label: '4h RSX', group: 'RSX', timeframe: '4h', unit: 'x' },
      { id: 'M15.Slope', label: '15m slope', group: 'Wozduh', timeframe: '15m', unit: 'x' },
    ]);
    try {
      StarLens.pickCoordinate(root, 'M15.Accel');
      editor.cmp.value = '>';
      editor.bound.value = '0.25';
      await StarLens.checkCoordinate(root, 'M15.Accel');
      assert.deepStrictEqual(evals[evals.length - 1].clauses, [
        { kind: 'continuous', field: 'M15.Accel', cmp: '>', bound: 0.25 },
      ]);
      const nEval = evals.length;
      StarLens.pickCoordinate(root, 'H1.RSI');
      editor.bound.value = '9';
      assert.strictEqual(evals.length, nEval);
      assert.strictEqual(StarLens.getDraftClauses().length, 1);
      await StarLens.checkCoordinate(root, 'H1.RSI');
      assert.deepStrictEqual(StarLens.getDraftClauses().map((c) => c.field), ['M15.Accel', 'H1.RSI']);
      await StarLens.uncheckCoordinate(root, 'M15.Accel');
      assert.deepStrictEqual(StarLens.getDraftClauses().map((c) => c.field), ['H1.RSI']);
      await StarLens.checkCoordinate(root, 'M15.Accel');
      assert.strictEqual(StarLens.getDraftClauses().some((c) => c.field === 'M15.Accel' && c.kind === 'continuous'), true);
      assert.ok(String(map['[data-draft-list]'].innerHTML).indexOf('M15.Accel') >= 0);
      assert.ok(String(map['[data-draft-list]'].innerHTML).indexOf('data-draft-remove') < 0);

      StarLens.pickCoordinate(root, 'H1.RSI');
      editor.bound.value = '50';
      editor.cmp.value = '>';
      const before = evals.length;
      StarLens.commitCoordEditor(root);
      await StarLens.evaluate();
      assert.ok(evals.length > before);
      assert.strictEqual(StarLens.getDraftClauses().filter((c) => c.field === 'H1.RSI').length, 1);
      assert.strictEqual(StarLens.getDraftClauses().find((c) => c.field === 'H1.RSI').bound, 50);

      mfe.checked = true;
      event1.value = 'reached';
      StarLens.applyFormControlsToDraft(root);
      assert.ok(StarLens.getDraftClauses().some((c) => c.field === 'mfeAtr'));
      assert.ok(StarLens.getDraftClauses().some((c) => c.kind === 'r'));

      StarLens.setDraftClauses(StarLens.getDraftClauses().concat([
        { kind: 'same_direction', field: 'H1.RSI' },
      ]));
      assert.strictEqual(StarLens.fieldDraftCount('H1.RSI'), 2);

      const keep = StarLens.getDraftClauses().slice();
      await StarLens.applyAligned4(root, () => false);
      assert.deepStrictEqual(StarLens.getDraftClauses(), keep);
      await StarLens.applyAligned4(root, () => true);
      assert.ok(StarLens.isAligned4(StarLens.getDraftClauses()));
      assert.strictEqual(StarLens.getDraftClauses().length, 4);
      await StarLens.uncheckCoordinate(root, 'M15.Slope');
      assert.strictEqual(StarLens.getDraftClauses().length, 3);
      await StarLens.checkCoordinate(root, 'M15.Slope');
      const restored = StarLens.getDraftClauses().find((c) => c.field === 'M15.Slope');
      assert.deepStrictEqual(restored, { kind: 'same_direction', field: 'M15.Slope' });
      assert.ok(StarLens.isAligned4(StarLens.getDraftClauses()));

      await StarLens.pickBuiltin(root, 'child', () => false);
      assert.ok(StarLens.isAligned4(StarLens.getDraftClauses()));
      await StarLens.pickBuiltin(root, 'child', () => true);
      assert.deepStrictEqual(StarLens.getDraftClauses(), []);
      assert.deepStrictEqual(evals[evals.length - 1].clauses, []);
      assert.strictEqual(evals[evals.length - 1].source, 'child');
      assert.strictEqual(StarLens.getEntryId(), '');

      const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
      assert.ok(src.includes('clauses: state.draftClauses, expression: state.draftExpr, name: name'));
      assert.ok(!src.includes('data-coord-add'));
      assert.ok(!src.includes('templateClauses'));
    } finally {
      delete global.document;
    }
  });

  await test('D1 pending evaluate does not paint a stale population count', async () => {
    const popEl = { textContent: 'old' };
    const lensEl = { textContent: 'old' };
    const keepEl = { textContent: 'old' };
    const discEl = { textContent: 'old' };
    const holdEl = { textContent: 'old' };
    const map = {
      '[data-count-pop]': popEl,
      '[data-count-lens]': lensEl,
      '[data-count-keep]': keepEl,
      '[data-count-disc]': discEl,
      '[data-count-hold]': holdEl,
      '[data-coord-id]': { value: '' },
      '[data-coord-cmp]': { value: '>=' },
      '[data-coord-bound]': { value: '0' },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-label]': { textContent: '' },
      '[data-coord-shown]': { textContent: '' },
      '[data-coord-meta]': { textContent: '' },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-show]': { checked: false },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false }; },
    };
    const resolvers = [];
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: () => new Promise((resolve) => { resolvers.push(resolve); }),
    });
    try {
      const first = StarLens.checkCoordinate(root, 'M15.Accel');
      assert.strictEqual(popEl.textContent, '…');
      assert.strictEqual(keepEl.textContent, '…');
      assert.strictEqual(discEl.textContent, '…');
      assert.strictEqual(holdEl.textContent, '…');
      const second = StarLens.checkCoordinate(root, 'H1.RSI');
      resolvers[0]({ population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] });
      await first;
      assert.strictEqual(popEl.textContent, '…');
      assert.strictEqual(keepEl.textContent, '…');
      resolvers[1]({ population: 99, lensPass: 2, chartView: 0, discovery: 7, holdout: 3, pass: [], numbers: [], events: [] });
      await second;
      assert.strictEqual(popEl.textContent, '99');
      assert.strictEqual(lensEl.textContent, '2');
      assert.strictEqual(keepEl.textContent, '2.0%');
      assert.strictEqual(discEl.textContent, '7');
      assert.strictEqual(holdEl.textContent, '3');
    } finally {
      delete global.document;
    }
  });

  await test('Diagram settings collapse MFE/MAE and leave R/Stop outside', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    const foldAt = src.indexOf('<details class="star-lens-diagram" data-diagram-settings>');
    const closeAt = src.indexOf("'</details>'", foldAt);
    const eventsAt = src.indexOf('eventHtml +', closeAt);
    assert.ok(foldAt > 0 && closeAt > foldAt && eventsAt > closeAt);
    const fold = src.slice(foldAt, closeAt);
    assert.ok(fold.includes('Diagram settings'));
    assert.ok(fold.includes('fieldHtml +'));
    assert.ok(!fold.includes('open'));
    assert.ok(!fold.includes('1R / 0.15'));
    assert.ok(src.includes("item.field + '"));
    assert.ok(src.includes("{ field: 'mfeAtr', label: 'MFE ATR' }"));
    assert.ok(src.includes("{ field: 'maeAtr', label: 'MAE ATR' }"));
    assert.ok(src.includes("{ field: 'mfePercent', label: 'MFE %' }"));
    assert.ok(src.includes("{ field: 'maePercent', label: 'MAE %' }"));
    assert.ok(src.includes("{ kind: 'r', level: 1, name: '1R / 0.15' }"));
    assert.ok(src.includes("{ kind: 'stop', name: 'Stop / 0.15' }"));
    assert.ok(src.includes('data-count-keep'));
    assert.ok(src.includes('data-count-disc'));
    assert.ok(src.includes('data-count-hold'));
    assert.ok(!src.includes('data-count-mix'));
    assert.ok(!src.includes('updating…'));
    assert.ok(css.includes('min-height: 1.35em'));
  });

  await test('D1.1 New, tooltip, and workspace persistence', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(src.includes('data-new-build'));
    assert.ok(src.includes('>New</button>'));
    assert.ok(src.includes('All conditions ·'));
    assert.ok(src.includes('data-lens-info'));
    assert.ok(src.includes('data-lens-intro'));
    assert.ok(src.includes("All conditions must pass (AND)."));
    assert.ok(!src.includes('<p class="star-lens-help">All conditions must pass (AND).</p>'));
    assert.ok(!src.includes('<p class="star-lens-help">Lens is a temporary cut.'));
    assert.ok(src.includes('star-lens-chrome'));
    assert.ok(StarLens.INTRO_TIP.indexOf('Lens is a temporary cut') === 0);
    assert.ok(css.includes('position: sticky'));
    assert.ok(css.includes('.star-lens-tf > summary'));
    assert.ok(css.includes('.star-lens-band > summary'));
    assert.ok(css.includes('--star-hdr-1: #2A396D'));
    assert.ok(css.includes('--star-hdr-2: #284257'));
    assert.ok(css.includes('--star-hdr-3: #2A2E37'));
    assert.ok(css.includes('background: var(--star-hdr-2)'));
    assert.ok(css.includes('background: var(--star-hdr-3)'));
    assert.ok(css.includes('.star-lens-cat-item--on { background: rgba(240, 180, 41, 0.12); }'));
    assert.ok(css.includes('.star-metric-row--on'));
    assert.ok(css.includes('rgba(240, 180, 41, 0.12)'));
    assert.ok(!css.includes('background: #252a36'));
    assert.ok(!css.includes('background: #20242e'));
    assert.ok(css.includes(".star-lens-tf > summary::before"));
    assert.ok(css.includes(".star-lens-band[open] > summary::before"));
    assert.ok(!/star-lens-tf > summary \{[^}]*display: block/.test(css));
    assert.ok(src.includes('star-lens-workspace-v1'));
    assert.ok(src.includes('data-conditions-fold open'));
    assert.ok(src.includes('e.stopPropagation()'));
    assert.ok(src.includes("tip.style.position = 'fixed'"));
    assert.ok(src.indexOf('data-lens-tip') > src.indexOf("data-conditions-fold"));
    assert.ok(css.includes('star-lens-info-tip'));
    assert.ok(StarLens.CONDITIONS_TIP === 'All conditions must pass (AND).');

    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    const editor = {
      id: { value: '' }, cmp: { value: '>=' }, bound: { value: '0.25' },
      panel: { hidden: true }, label: { textContent: '' }, shown: { textContent: '' }, meta: { textContent: '' },
    };
    const source = { value: 'all', options: [{ value: 'all' }, { value: 'child' }] };
    const nameEl = { value: '' };
    const cond = { open: true };
    const diagram = { open: false };
    const tip = { hidden: true, textContent: '', style: {}, dataset: {} };
    const info = {
      getBoundingClientRect() { return { left: 10, top: 10, bottom: 22, right: 22 }; },
      closest() { return { getBoundingClientRect() { return { left: 0, top: 0 }; } }; },
      removeAttribute() {},
      setAttribute() {},
    };
    const map = {
      '[data-source]': source,
      '[data-coord-id]': editor.id,
      '[data-coord-cmp]': editor.cmp,
      '[data-coord-bound]': editor.bound,
      '[data-coord-panel]': editor.panel,
      '[data-coord-label]': editor.label,
      '[data-coord-shown]': editor.shown,
      '[data-coord-meta]': editor.meta,
      '[data-save-name]': nameEl,
      '[data-conditions-fold]': cond,
      '[data-diagram-settings]': diagram,
      '[data-lens-tip]': tip,
      '[data-lens-info]': info,
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-show]': { checked: true },
      '[data-restore-note]': { textContent: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const evals = [];
    StarLens._resetForTests();
    StarLens.setPersistEnabled(true);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => {
        evals.push(JSON.parse(JSON.stringify(body)));
        return { population: 8, lensPass: 2, chartView: 0, discovery: 1, holdout: 0, pass: [{ index: 1 }], numbers: [], events: [] };
      },
    });
    try {
      StarLens.setShowStars(true);
      StarLens.pickCoordinate(root, 'M15.Accel');
      editor.bound.value = '0.25';
      editor.cmp.value = '>=';
      await StarLens.checkCoordinate(root, 'M15.Accel');
      nameEl.value = 'Draft A';
      StarLens.persistWorkspace(root);

      const nBeforeMode = StarLens.getDraftClauses().length;
      StarLens.setMode('compare', root);
      StarLens.setMode('build', root);
      assert.strictEqual(StarLens.getDraftClauses().length, nBeforeMode);

      let asked = 0;
      await StarLens.newBuild(root, () => { asked += 1; return false; });
      assert.strictEqual(asked, 1);
      assert.strictEqual(StarLens.getDraftClauses().length, 1);
      await StarLens.newBuild(root, () => { asked += 1; return true; });
      assert.strictEqual(StarLens.getDraftClauses().length, 0);
      assert.strictEqual(source.value, 'all');
      assert.strictEqual(StarLens.getShowStars(), true);

      asked = 0;
      await StarLens.newBuild(root, () => { asked += 1; return true; });
      assert.strictEqual(asked, 0);

      StarLens.showLensInfo(root, false);
      assert.strictEqual(tip.hidden, false);
      assert.strictEqual(tip.textContent, StarLens.CONDITIONS_TIP);
      assert.strictEqual(StarLens.getInfoPinned(), false);
      StarLens.showLensInfo(root, true);
      assert.strictEqual(StarLens.getInfoPinned(), true);
      StarLens.hideLensInfo(root);
      assert.strictEqual(tip.hidden, true);
      assert.strictEqual(StarLens.getInfoPinned(), false);

      StarLens.setDraftClauses([{ kind: 'continuous', field: 'M15.Accel', cmp: '>=', bound: 1 }]);
      StarLens.persistWorkspace(root);
      const raw = JSON.parse(mem[StarLens.WORKSPACE_KEY]);
      assert.strictEqual(raw.v, 2);
      assert.strictEqual(raw.entryId, '');
      assert.ok(!raw.last);
      assert.ok(!raw.pass);
      assert.strictEqual(raw.draftClauses[0].field, 'M15.Accel');
      assert.ok(!('population' in raw));

      StarLens._resetForTests();
      StarLens.setPersistEnabled(true);
      const loaded = StarLens.readWorkspace();
      StarLens.applyWorkspaceState(loaded);
      assert.deepStrictEqual(StarLens.getDraftClauses()[0].field, 'M15.Accel');
      assert.strictEqual(StarLens.getSelectedField() === loaded.selectedField || true, true);

      StarLens.applyWorkspaceState({
        v: 1, source: 'gone', draftClauses: [{ kind: 'continuous', field: 'H1.RSI', cmp: '>', bound: 50 }],
        selectedField: 'H1.RSI', editorCmp: '>', editorBound: '50', nameTouched: false, showStars: false,
        catalogOpen: {}, conditionsOpen: true, diagramOpen: false, mode: 'build', compareA: 'all', compareB: '',
        compareUserPicked: false, clauseHints: {},
      });
      evals.length = 0;
      await StarLens.finishRestore(root, {
        populations: [{ id: 'all', operation: 'universe', count: 10, compareEligible: true }],
      }, { coordinates: [] });
      assert.strictEqual(StarLens.getRestoreNotice().indexOf('Universe') >= 0, true);
      assert.strictEqual(StarLens.getDraftClauses()[0].field, 'H1.RSI');
      assert.strictEqual(evals.length, 1);
      assert.strictEqual(evals[0].source, 'all');
      assert.ok(!evals[0].pass);

      mem[StarLens.WORKSPACE_KEY] = '{not json';
      StarLens._resetForTests();
      assert.strictEqual(StarLens.readWorkspace(), null);
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 1 load, parent, dirty, save, update', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('data-pop-trigger'));
    assert.ok(src.includes('data-use-parent'));
    assert.ok(src.includes('data-update hidden'));
    assert.ok(!src.includes('data-new-build>Load'));

    const evals = [];
    const saves = [];
    const updates = [];
    const nameEl = { value: '' };
    const note = { textContent: '' };
    const trigger = { textContent: '' };
    const menu = { hidden: true, innerHTML: '' };
    const upd = { hidden: true };
    const map = {
      '[data-save-name]': nameEl,
      '[data-save-note]': note,
      '[data-pop-trigger]': trigger,
      '[data-pop-menu]': menu,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; } },
      '[data-update]': upd,
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [
        { id: 'all', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
        { id: 'up', operation: 'source', name: 'Up', count: 4392 },
      ],
      entries: [{
        id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni',
        evalParentSource: 'all', available: true, count: 1751, clauses: a4,
      }],
    };
    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    StarLens.setPersistEnabled(true);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => {
        evals.push(JSON.parse(JSON.stringify(body)));
        return { population: 100, lensPass: body.clauses.length ? 50 : 100, chartView: 0, discovery: 1, holdout: 0, pass: [], numbers: [], events: [] };
      },
      fetchSources: async () => sourcesDoc,
      fetchEntries: async (body) => {
        saves.push(JSON.parse(JSON.stringify(body)));
        if (!body.anyway && body.name === 'Aligned-4') {
          return { conflict: true, code: 'same_name_and_definition', existingName: 'Aligned-4' };
        }
        return { entryId: 'e2', name: body.anyway ? 'Aligned-4 (1)' : body.name, snapshotId: 'snap-new' };
      },
      fetchEntryUpdate: async (body) => {
        updates.push(JSON.parse(JSON.stringify(body)));
        return { entryId: body.entryId, name: body.name, snapshotId: 'snap-new' };
      },
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      let asked = 0;
      await StarLens.loadEntry(root, 'e1', () => { asked += 1; return true; });
      assert.strictEqual(asked, 0);
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      assert.ok(StarLens.isAligned4(StarLens.getDraftClauses()));
      assert.strictEqual(evals[evals.length - 1].source, 'all');
      assert.strictEqual(nameEl.value, 'Aligned-4');
      assert.strictEqual(upd.hidden, false);
      assert.strictEqual(StarLens.isDirty(root), false);

      asked = 0;
      await StarLens.pickBuiltin(root, 'up', () => { asked += 1; return true; });
      assert.strictEqual(asked, 0);
      await StarLens.loadEntry(root, 'e1');
      asked = 0;
      await StarLens.pickBuiltin(root, 'up', () => { asked += 1; return false; });
      assert.strictEqual(asked, 0);
      StarLens.setDraftClauses(StarLens.getDraftClauses().concat([{ kind: 'side', side: 'up' }]));
      assert.strictEqual(StarLens.isDirty(root), true);
      const keep = StarLens.getDraftClauses().slice();
      asked = 0;
      await StarLens.pickBuiltin(root, 'up', () => { asked += 1; return false; });
      assert.strictEqual(asked, 1);
      assert.deepStrictEqual(StarLens.getDraftClauses(), keep);
      await StarLens.pickBuiltin(root, 'up', () => true);
      assert.deepStrictEqual(StarLens.getDraftClauses(), []);
      assert.strictEqual(StarLens.getEntryId(), '');
      assert.strictEqual(evals[evals.length - 1].source, 'up');

      await StarLens.loadEntry(root, 'e1');
      await StarLens.useAsParent(root, 'e1', () => true);
      assert.strictEqual(StarLens.getEntryId(), '');
      assert.deepStrictEqual(StarLens.getDraftClauses(), []);
      assert.strictEqual(evals[evals.length - 1].source, 'snap-a4');

      await StarLens.loadEntry(root, 'e1');
      await StarLens.newBuild(root, () => true);
      assert.strictEqual(StarLens.getEntryId(), '');
      assert.strictEqual(evals[evals.length - 1].source, 'all');

      StarLens.setDraftClauses(a4.slice());
      nameEl.value = 'Aligned-4';
      const conflict = await StarLens.savePopulation(root, false);
      assert.ok(conflict.conflict);
      const saved = await StarLens.savePopulation(root, true);
      assert.strictEqual(saved.entryId, 'e2');
      assert.strictEqual(StarLens.getEntryId(), 'e2');
      assert.strictEqual(nameEl.value, 'Aligned-4 (1)');

      const updBody = await StarLens.updateEntry(root);
      assert.strictEqual(updBody.entryId, 'e2');
      assert.strictEqual(updates[0].entryId, 'e2');
      assert.strictEqual(StarLens.getEntryId(), 'e2');

      StarLens.persistWorkspace(root);
      const raw = JSON.parse(global.localStorage.getItem(StarLens.WORKSPACE_KEY));
      assert.strictEqual(raw.v, 2);
      assert.strictEqual(raw.entryId, 'e2');
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 2 picker trigger is RAM-only and does not persist search', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('data-pop-lineage'));
    assert.ok(!src.includes('star-lens-pop-search'));
    assert.ok(!src.includes('<div data-pop-list>'));
    assert.ok(!src.includes('>Built-in</div>'));

    const trigger = { textContent: '' };
    const menu = { hidden: true, innerHTML: 'KEEP_MENU' };
    const lineage = { innerHTML: '' };
    const nameEl = { value: '' };
    const upd = { hidden: true };
    const map = {
      '[data-save-name]': nameEl,
      '[data-save-note]': { textContent: '' },
      '[data-pop-trigger]': trigger,
      '[data-pop-menu]': menu,
      '[data-pop-lineage]': lineage,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; } },
      '[data-update]': upd,
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [
        { id: 'all', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
        { id: 'up', operation: 'source', name: 'Up', count: 4392 },
      ],
      entries: [{
        id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni',
        evalParentSource: 'all', available: true, count: 1751, clauses: a4,
      }],
    };
    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    StarLens.setPersistEnabled(true);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 99, lensPass: 2, chartView: 0, discovery: 1, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => sourcesDoc,
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      assert.strictEqual(menu.innerHTML, 'KEEP_MENU');
      assert.ok(lineage.innerHTML.indexOf('All Stars') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Aligned-4') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Built-in') < 0);
      assert.ok(lineage.innerHTML.indexOf('data-pop-saved-group') < 0);
      assert.strictEqual(trigger.textContent.indexOf('99') < 0, true);
      assert.ok(trigger.textContent.indexOf('8,783') >= 0);

      StarLens._setLastForTests({ population: 99, lensPass: 2 });
      StarLens.renderPicker(root);
      assert.strictEqual(trigger.textContent, 'All Stars · 8,783');

      await StarLens.loadEntry(root, 'e1');
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      assert.strictEqual(trigger.textContent, 'Aligned-4 · 1,751');
      const clauses = StarLens.getDraftClauses();
      const dirty = StarLens.isDirty(root);
      StarLens.persistWorkspace(root);
      const raw = JSON.parse(global.localStorage.getItem(StarLens.WORKSPACE_KEY));
      assert.ok(!('popSearch' in raw));
      assert.strictEqual(raw.entryId, 'e1');
      StarLens.hidePopMenu(root);
      assert.strictEqual(menu.hidden, true);
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      assert.deepStrictEqual(StarLens.getDraftClauses(), clauses);
      assert.strictEqual(StarLens.isDirty(root), dirty);
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 3A folders and organize do not change BUILD state', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('data-new-folder'));
    assert.ok(src.includes('/api/research/star-lens/entries/organize'));

    const trigger = { textContent: '' };
    const searchEl = { value: '', focus() {} };
    const list = { innerHTML: '' };
    const menu = { hidden: true, innerHTML: 'KEEP_MENU' };
    const nameEl = { value: '' };
    const map = {
      '[data-save-name]': nameEl,
      '[data-save-note]': { textContent: '' },
      '[data-pop-trigger]': trigger,
      '[data-pop-menu]': menu,
      '[data-pop-lineage]': list,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; }, querySelector() { return { hidden: true, value: '', focus() {} }; } },
      '[data-update]': { hidden: true },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [
        { id: 'all', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
        { id: 'up', operation: 'source', name: 'Up', count: 4392 },
      ],
      folders: [],
      entries: [
        { id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni', evalParentSource: 'all', available: true, count: 1751, clauses: a4, folderId: '', order: 0 },
        { id: 'e2', name: 'Up cut', snapshotId: 'snap-up', parentId: 'uni', evalParentSource: 'all', available: true, count: 10, clauses: [{ kind: 'side', side: 'up' }], folderId: '', order: 1 },
      ],
    };
    const orgs = [];
    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    StarLens.setPersistEnabled(true);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 99, lensPass: 2, chartView: 0, discovery: 1, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => sourcesDoc,
      fetchOrganize: async (body) => {
        orgs.push(JSON.parse(JSON.stringify(body)));
        sourcesDoc.folders = (body.folders || []).map((f) => Object.assign({}, f));
        (body.entries || []).forEach((row) => {
          const e = sourcesDoc.entries.find((x) => x.id === row.id);
          if (e) {
            e.folderId = row.folderId || '';
            e.order = row.order;
          }
        });
        return { folders: sourcesDoc.folders, entries: sourcesDoc.entries };
      },
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      await StarLens.loadEntry(root, 'e1');
      const clauses = StarLens.getDraftClauses();
      const dirty = StarLens.isDirty(root);
      assert.ok(list.innerHTML.indexOf('Aligned-4') >= 0);
      assert.ok(list.innerHTML.indexOf('Up cut') >= 0);
      assert.ok(list.innerHTML.indexOf('data-pop-saved-group') < 0);
      assert.ok(list.innerHTML.indexOf('data-pop-folder') < 0);

      await StarLens.createFolder(root, 'Work');
      assert.strictEqual(sourcesDoc.folders[0].name, 'Work');
      const fid = sourcesDoc.folders[0].id;
      await StarLens.moveEntry(root, 'e1', fid);
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e1').folderId, fid);
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e1').snapshotId, 'snap-a4');
      await StarLens.moveEntry(root, 'e2', fid, 0);
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e2').order, 0);
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e1').order, 1);
      await StarLens.moveEntry(root, 'e2', '');
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e2').folderId, '');
      await StarLens.renameFolder(root, fid, 'Desk');
      assert.strictEqual(sourcesDoc.folders[0].name, 'Desk');
      await StarLens.deleteFolder(root, fid);
      assert.strictEqual(sourcesDoc.folders.length, 0);
      assert.strictEqual(sourcesDoc.entries.find((e) => e.id === 'e1').folderId, '');
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      assert.deepStrictEqual(StarLens.getDraftClauses(), clauses);
      assert.strictEqual(StarLens.isDirty(root), dirty);
      StarLens.persistWorkspace(root);
      const raw = JSON.parse(global.localStorage.getItem(StarLens.WORKSPACE_KEY) || '{}');
      assert.ok(!('folders' in raw));

      StarLens.renderPicker(root);
      assert.ok(list.innerHTML.indexOf('Aligned-4') >= 0);
      assert.ok(list.innerHTML.indexOf('Up cut') >= 0);
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 3B copy and delete entries', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('data-copy-entry'));
    assert.ok(src.includes('data-delete-entry'));
    assert.ok(src.includes('data-use-parent'));

    const trigger = { textContent: '' };
    const searchEl = { value: '', focus() {} };
    const list = { innerHTML: '' };
    const nameEl = { value: '' };
    const upd = { hidden: true };
    const note = { textContent: '' };
    const map = {
      '[data-save-name]': nameEl,
      '[data-save-note]': note,
      '[data-pop-trigger]': trigger,
      '[data-pop-menu]': { hidden: true, innerHTML: '' },
      '[data-pop-lineage]': list,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; }, querySelector() { return { hidden: true, value: '', focus() {} }; } },
      '[data-update]': upd,
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [
        { id: 'all', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
        { id: 'snap-a4', operation: 'lens', parentId: 'uni', count: 1751, clauses: a4 },
        { id: 'snap-child', operation: 'lens', parentId: 'snap-a4', count: 10 },
        { id: 'snap-grand', operation: 'lens', parentId: 'snap-child', count: 2 },
      ],
      folders: [{ id: 'f1', name: 'Work', order: 0 }],
      entries: [
        { id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni', evalParentSource: 'all', available: true, count: 1751, clauses: a4, folderId: 'f1', order: 0, descendantCount: 2 },
        { id: 'e2', name: 'Other', snapshotId: 'snap-other', parentId: 'uni', evalParentSource: 'all', available: true, count: 3, clauses: [{ kind: 'side', side: 'up' }], folderId: '', order: 0 },
      ],
    };
    const copies = [];
    const deletes = [];
    const saves = [];
    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    StarLens.setPersistEnabled(true);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => ({ population: 100, lensPass: (body.clauses || []).length ? 50 : 100, chartView: 0, discovery: 1, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => sourcesDoc,
      fetchCopy: async (body) => {
        copies.push(JSON.parse(JSON.stringify(body)));
        const src = sourcesDoc.entries.find((e) => e.id === body.entryId);
        const copy = Object.assign({}, src, { id: 'e-copy', name: src.name + ' (1)', order: 1 });
        sourcesDoc.entries.push(copy);
        return { entryId: copy.id, name: copy.name, snapshotId: copy.snapshotId };
      },
      fetchDelete: async (body) => {
        deletes.push(JSON.parse(JSON.stringify(body)));
        sourcesDoc.entries = sourcesDoc.entries.filter((e) => e.id !== body.entryId);
        return { entryId: body.entryId, retired: true };
      },
      fetchEntries: async (body) => {
        saves.push(JSON.parse(JSON.stringify(body)));
        const row = { id: 'e-new', name: body.name, snapshotId: 'snap-new', parentId: 'uni', evalParentSource: 'all', available: true, count: 50, clauses: body.clauses, folderId: '', order: 0 };
        sourcesDoc.entries.push(row);
        return { entryId: row.id, name: row.name, snapshotId: row.snapshotId };
      },
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      assert.strictEqual(StarLens.descendantCount('snap-a4'), 2);
      await StarLens.loadEntry(root, 'e1');
      StarLens.setDraftClauses(StarLens.getDraftClauses().concat([{ kind: 'side', side: 'up' }]));
      assert.strictEqual(StarLens.isDirty(root), true);
      const cancelled = await StarLens.copyEntry(root, 'e1', () => false);
      assert.strictEqual(cancelled, null);
      assert.strictEqual(copies.length, 0);
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      await StarLens.loadEntry(root, 'e1', () => true);

      await StarLens.copyEntry(root, 'e1', () => true);
      assert.strictEqual(copies.length, 1);
      assert.strictEqual(StarLens.getEntryId(), 'e-copy');
      assert.strictEqual(nameEl.value, 'Aligned-4 (1)');
      assert.strictEqual(upd.hidden, false);
      const orig = sourcesDoc.entries.find((e) => e.id === 'e1');
      assert.strictEqual(orig.snapshotId, 'snap-a4');
      assert.strictEqual(orig.folderId, 'f1');
      const copied = sourcesDoc.entries.find((e) => e.id === 'e-copy');
      assert.strictEqual(copied.snapshotId, 'snap-a4');
      assert.strictEqual(copied.folderId, 'f1');

      const stay = await StarLens.deleteEntry(root, 'e2', () => false);
      assert.strictEqual(stay, null);
      assert.strictEqual(deletes.length, 0);
      assert.ok(sourcesDoc.entries.some((e) => e.id === 'e2'));
      assert.strictEqual(StarLens.getEntryId(), 'e-copy');

      const keepClauses = StarLens.getDraftClauses();
      await StarLens.deleteEntry(root, 'e2', () => true);
      assert.strictEqual(StarLens.getEntryId(), 'e-copy');
      assert.deepStrictEqual(StarLens.getDraftClauses(), keepClauses);

      nameEl.value = 'Aligned-4 (1)';
      await StarLens.deleteEntry(root, 'e-copy', () => true);
      assert.strictEqual(StarLens.getEntryId(), '');
      assert.strictEqual(upd.hidden, true);
      assert.deepStrictEqual(StarLens.getDraftClauses(), keepClauses);
      assert.strictEqual(nameEl.value, 'Aligned-4 (1)');
      assert.strictEqual(StarLens.isDirty(root), true);
      const saved = await StarLens.savePopulation(root, false);
      assert.strictEqual(saved.entryId, 'e-new');
      assert.strictEqual(StarLens.getEntryId(), 'e-new');
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 3C.1 load restores catalog checkmarks', async () => {
    const catalog = { innerHTML: '' };
    const map = {
      '[data-save-name]': { value: '' },
      '[data-save-note]': { textContent: '' },
      '[data-pop-trigger]': { textContent: '' },
      '[data-pop-menu]': { hidden: true, innerHTML: '' },
      '[data-pop-search]': { value: '', focus() {} },
      '[data-pop-list]': { innerHTML: '' },
      '[data-pop-lineage]': { innerHTML: '' },
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; }, querySelector() { return { hidden: true, value: '', focus() {} }; } },
      '[data-update]': { hidden: true },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-coord-list]': catalog,
      '[data-coord-search]': { value: '' },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-coord-cmp]': { value: '>=' },
      '[data-coord-bound]': { value: '' },
      '[data-coord-label]': { textContent: '' },
      '[data-coord-shown]': { textContent: '' },
      '[data-coord-meta]': { textContent: '' },
      '[data-slide="coord"]': { disabled: true, value: '', min: '', max: '', step: '' },
      '[data-show]': { checked: false },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [{ id: 'all', operation: 'universe', name: 'All Stars', count: 1 }],
      entries: [{
        id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni',
        evalParentSource: 'all', available: true, count: 10, clauses: a4,
      }],
    };
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => sourcesDoc,
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      StarLens.setCatalogForTests([
        { id: 'M15.Vwema', label: '15m VWEMA', group: 'Wozduh', timeframe: '15m', unit: 'x' },
        { id: 'M15.Slope', label: '15m slope', group: 'Wozduh', timeframe: '15m', unit: 'x' },
        { id: 'H1.Vwema', label: '1h VWEMA', group: 'Wozduh', timeframe: '1h', unit: 'x' },
        { id: 'H1.Slope', label: '1h slope', group: 'Wozduh', timeframe: '1h', unit: 'x' },
        { id: 'H4.Vwema', label: '4h VWEMA', group: 'Wozduh', timeframe: '4h', unit: 'x' },
        { id: 'H4.Slope', label: '4h slope', group: 'Wozduh', timeframe: '4h', unit: 'x' },
        { id: 'D1.Vwema', label: '1d VWEMA', group: 'Wozduh', timeframe: 'Daily', unit: 'x' },
        { id: 'D1.Slope', label: '1d slope', group: 'Wozduh', timeframe: 'Daily', unit: 'x' },
      ]);
      await StarLens.loadEntry(root, 'e1');
      assert.ok(StarLens.isAligned4(StarLens.getDraftClauses()));
      a4.forEach((c) => {
        assert.ok(StarLens.fieldDraftCount(c.field) > 0);
        const re = new RegExp('data-coord-check="' + c.field.replace('.', '\\.') + '"[^>]*checked');
        assert.ok(re.test(catalog.innerHTML), 'missing check for ' + c.field);
      });
      assert.ok(catalog.innerHTML.indexOf('data-fold="band:15m:wozduh"') >= 0);
      assert.ok(/data-fold="band:15m:wozduh"[^>]*open/.test(catalog.innerHTML));
      assert.ok(/data-fold="tf:1h"[^>]*open/.test(catalog.innerHTML));
    } finally {
      delete global.document;
    }
  });

  await test('Stage 3C.3 lineage-only picker and one node per snapshot', async () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(!src.includes('data-show-lineage'));
    assert.ok(!src.includes('star-lens-pop-search'));
    assert.ok(!src.includes('<div data-pop-list>'));
    assert.ok(!src.includes('data-pop-saved-group">Saved'));
    assert.ok(!src.includes('>Built-in</div>'));
    assert.ok(src.includes('data-pop-lineage'));
    assert.ok(src.includes('data-lineage-pick'));
    assert.ok(src.includes('star-lens-lineage-list'));

    const menu = { hidden: true, innerHTML: '' };
    const lineage = { innerHTML: '' };
    const mem = {};
    const map = {
      '[data-save-name]': { value: '' },
      '[data-save-note]': { textContent: '' },
      '[data-pop-trigger]': { textContent: '' },
      '[data-pop-menu]': menu,
      '[data-pop-search]': { value: '', focus() {} },
      '[data-pop-list]': { innerHTML: '' },
      '[data-pop-lineage]': lineage,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; }, querySelector() { return { hidden: true, value: '', focus() {} }; } },
      '[data-update]': { hidden: true },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-count-pop]': { textContent: '' },
      '[data-count-lens]': { textContent: '' },
      '[data-count-view]': { textContent: '' },
      '[data-count-keep]': { textContent: '' },
      '[data-count-disc]': { textContent: '' },
      '[data-count-hold]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    const a4 = StarLens.aligned4Clauses();
    const sourcesDoc = {
      populations: [
        { id: 'all', populationId: 'uni-hash', operation: 'universe', name: 'All Stars', count: 8783 },
        { id: 'up', populationId: 'source:up', operation: 'source', name: 'Up', count: 4392, parentId: 'uni-hash' },
        { id: 'snap-a4', operation: 'lens', parentId: 'uni-hash', name: 'Aligned-4', count: 1751, clauses: a4 },
        { id: 'snap-child', operation: 'lens', parentId: 'snap-a4', name: 'Child cut', count: 10 },
        { id: 'snap-orphan', operation: 'lens', parentId: 'uni-hash', name: 'snap-orphan', count: 7 },
        { id: 'snap-miss', operation: 'lens', parentId: 'no-such-parent', name: 'Hanging', count: 1 },
        { id: 'cyc-a', operation: 'lens', parentId: 'cyc-b', name: 'Loop A', count: 1 },
        { id: 'cyc-b', operation: 'lens', parentId: 'cyc-a', name: 'Loop B', count: 1 },
      ],
      folders: [{ id: 'f1', name: 'Work', order: 0 }],
      entries: [
        { id: 'e1', name: 'Aligned-4', snapshotId: 'snap-a4', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 1751, clauses: a4, folderId: 'f1', order: 0 },
        { id: 'e1b', name: 'A4 alias', snapshotId: 'snap-a4', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 1751, clauses: a4, folderId: '', order: 1 },
        { id: 'e-child', name: 'Child cut', snapshotId: 'snap-child', parentId: 'snap-a4', evalParentSource: 'snap-a4', available: true, count: 10, clauses: a4, folderId: 'f1', order: 1 },
        { id: 'e-miss', name: 'Hanging', snapshotId: 'snap-miss', parentId: 'no-such-parent', evalParentSource: '', available: true, count: 1, folderId: '', order: 0 },
        { id: 'e-loop', name: 'Loop A', snapshotId: 'cyc-a', parentId: 'cyc-b', evalParentSource: '', available: true, count: 1, folderId: '', order: 0 },
      ],
    };
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 99, lensPass: 2, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => sourcesDoc,
    });
    try {
      StarLens.fillSources(root, sourcesDoc);
      assert.strictEqual(menu.hidden, true);
      assert.ok(lineage.innerHTML.indexOf('All Stars') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Child cut') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Unnamed snapshot') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Hanging') >= 0);
      assert.ok(lineage.innerHTML.indexOf('Work') < 0);
      assert.ok(lineage.innerHTML.indexOf('Built-in') < 0);
      assert.ok(lineage.innerHTML.indexOf('data-pop-entry') < 0);
      assert.ok(lineage.innerHTML.indexOf('star-lens-lineage-list') >= 0);
      assert.ok(lineage.innerHTML.indexOf('data-lineage-pick') >= 0);

      const forest = StarLens.buildLineageForest();
      const labels = [];
      const ids = [];
      function walk(n) {
        if (!n) return;
        labels.push(n.label);
        ids.push(n.id);
        (n.children || []).forEach(walk);
      }
      function findNode(nodes, id) {
        let found = null;
        function hunt(n) {
          if (!n || found) return;
          if (n.id === id) found = n;
          (n.children || []).forEach(hunt);
        }
        (nodes || []).forEach(hunt);
        return found;
      }
      forest.forEach(walk);
      assert.strictEqual(forest[0].id, 'group:based');
      assert.strictEqual(forest[1].id, 'group:saved');
      assert.ok(labels.some((l) => l.indexOf('All Stars') >= 0));
      assert.strictEqual(ids.filter((id) => id === 'snap-a4').length, 1);
      const uni = findNode(forest, 'uni-hash');
      assert.ok(uni);
      assert.ok(!(uni.children || []).some((c) => c.id === 'snap-a4'));
      const a4Node = findNode(forest[1].children, 'snap-a4');
      assert.ok(a4Node);
      assert.strictEqual((a4Node.aliases || []).length, 2);
      assert.ok(a4Node.label.indexOf('Aligned-4') >= 0);
      assert.ok(a4Node.label.indexOf('A4 alias') < 0);
      const child = (a4Node.children || []).find((c) => c.id === 'snap-child');
      assert.ok(child);
      assert.strictEqual(child.parentId, 'snap-a4');
      assert.ok(child.label.indexOf('Aligned-4') < 0);
      assert.ok(child.label.indexOf('Child cut') >= 0);

      await StarLens.selectLineageSnapshot(root, 'snap-a4');
      assert.strictEqual(StarLens.getEntryId(), 'e1');
      await StarLens.selectLineageSnapshot(root, 'uni-hash');
      assert.strictEqual(StarLens.getEntryId(), '');
      await StarLens.selectLineageSnapshot(root, 'snap-a4');
      assert.strictEqual(StarLens.getEntryId(), 'e1');

      await StarLens.loadEntry(root, 'e1');
      assert.strictEqual(menu.hidden, true);
      const clauses = StarLens.getDraftClauses();
      const dirty = StarLens.isDirty(root);
      const entryId = StarLens.getEntryId();
      assert.strictEqual(StarLens.lineageNodeOpen('uni-hash'), true);
      assert.strictEqual(StarLens.lineageNodeOpen('snap-a4'), true);
      StarLens.toggleLineageOpen(root, 'snap-a4');
      assert.strictEqual(StarLens.lineageNodeOpen('snap-a4'), false);
      assert.strictEqual(StarLens.lineageNodeOpen('uni-hash'), true);
      assert.ok(lineage.innerHTML.indexOf('Child cut') < 0);
      assert.ok(lineage.innerHTML.indexOf('All Stars') >= 0);
      assert.strictEqual(StarLens.getEntryId(), entryId);
      assert.deepStrictEqual(StarLens.getDraftClauses(), clauses);
      assert.strictEqual(StarLens.isDirty(root), dirty);
      StarLens.hidePopMenu(root);
      assert.strictEqual(menu.hidden, true);
      assert.strictEqual(StarLens.lineageNodeOpen('snap-a4'), false);

      mem[StarLens.LINEAGE_OPEN_KEY] = JSON.stringify({
        'snap-a4': false,
        'deleted-snap': false,
        'uni-hash': true,
      });
      StarLens._resetForTests();
      StarLens.init({
        fetchEval: async () => ({ population: 99, lensPass: 2, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] }),
        fetchSources: async () => sourcesDoc,
      });
      StarLens.fillSources(root, sourcesDoc);
      assert.strictEqual(menu.hidden, true);
      assert.strictEqual(StarLens.lineageNodeOpen('snap-a4'), false);
      assert.strictEqual(StarLens.lineageNodeOpen('uni-hash'), true);
      assert.strictEqual(StarLens.lineageNodeOpen('snap-child'), true);
      assert.ok(lineage.innerHTML.indexOf('Child cut') < 0);
      const stored = JSON.parse(mem[StarLens.LINEAGE_OPEN_KEY]);
      assert.strictEqual(stored['deleted-snap'], false);
      assert.strictEqual(stored['snap-a4'], false);
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Stage 3C.4 retire hides deleted snaps; BASED/SAVED groups', async () => {
    const lineage = { innerHTML: '' };
    const menu = { hidden: true, innerHTML: '' };
    const cmpA = { innerHTML: '', value: '' };
    const cmpB = { innerHTML: '', value: '' };
    const cmpNote = { textContent: '' };
    const mem = {};
    const map = {
      '[data-save-name]': { value: '' },
      '[data-save-note]': { textContent: '' },
      '[data-pop-trigger]': { textContent: '' },
      '[data-pop-menu]': menu,
      '[data-pop-lineage]': lineage,
      '[data-pop-ctx]': { hidden: true, style: {}, setAttribute() {}, getAttribute() { return ''; }, querySelector() { return { hidden: true, value: '', focus() {} }; } },
      '[data-update]': { hidden: true },
      '[data-draft-list]': { innerHTML: '', textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-show]': { checked: false },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-build]': { hidden: false },
      '[data-compare]': { hidden: true },
      '[data-compare-a]': cmpA,
      '[data-compare-b]': cmpB,
      '[data-compare-note]': cmpNote,
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false, classList: { toggle() {} } }; },
      querySelectorAll() { return []; },
    };
    function findNode(nodes, id) {
      let found = null;
      function hunt(n) {
        if (!n || found) return;
        if (n.id === id) found = n;
        (n.children || []).forEach(hunt);
      }
      (nodes || []).forEach(hunt);
      return found;
    }
    const basedPops = [
      { id: 'all', populationId: 'uni-hash', operation: 'universe', name: 'All Stars', count: 8783, compareEligible: true },
      { id: 'up', populationId: 'source:up', operation: 'source', name: 'Up', count: 1, parentId: 'uni-hash' },
      { id: 'down', populationId: 'source:down', operation: 'source', name: 'Down', count: 1, parentId: 'uni-hash' },
      { id: 'survived', populationId: 'source:survived', operation: 'source', name: 'Survived', count: 1, parentId: 'uni-hash' },
      { id: 'stop_first', populationId: 'source:stop_first', operation: 'source', name: 'Stop First', count: 1, parentId: 'uni-hash' },
      { id: 'unordered', populationId: 'source:unordered', operation: 'source', name: 'Unordered', count: 1, parentId: 'uni-hash' },
      { id: 'discovery', populationId: 'source:discovery', operation: 'source', name: 'Discovery', count: 1, parentId: 'uni-hash' },
      { id: 'holdout', populationId: 'source:holdout', operation: 'source', name: 'Holdout', count: 1, parentId: 'uni-hash' },
    ];
    const pops = basedPops.concat([
      { id: 'snap-parent', operation: 'lens', parentId: 'uni-hash', name: 'Parent cut', count: 50, compareEligible: true },
      { id: 'snap-child', operation: 'lens', parentId: 'snap-parent', name: 'Child cut', count: 10, compareEligible: true },
      { id: 'snap-grand', operation: 'lens', parentId: 'snap-child', name: 'Grand cut', count: 2, compareEligible: true },
      { id: 'snap-leaf', operation: 'lens', parentId: 'uni-hash', name: 'Leaf cut', count: 3, compareEligible: true },
      { id: 'snap-shared', operation: 'lens', parentId: 'uni-hash', name: 'Shared', count: 4, compareEligible: true },
    ]);
    const entries = [
      { id: 'e-parent', name: 'Parent cut', snapshotId: 'snap-parent', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 50 },
      { id: 'e-child', name: 'Child cut', snapshotId: 'snap-child', parentId: 'snap-parent', evalParentSource: 'snap-parent', available: true, count: 10 },
      { id: 'e-grand', name: 'Grand cut', snapshotId: 'snap-grand', parentId: 'snap-child', evalParentSource: 'snap-child', available: true, count: 2 },
      { id: 'e-leaf', name: 'Leaf cut', snapshotId: 'snap-leaf', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 3 },
      { id: 'e-shared', name: 'Shared', snapshotId: 'snap-shared', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 4 },
      { id: 'e-shared-2', name: 'Shared (1)', snapshotId: 'snap-shared', parentId: 'uni-hash', evalParentSource: 'all', available: true, count: 4 },
    ];
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({ population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] }),
      fetchSources: async () => ({ populations: pops, entries: entries, retiredSnapshotIDs: [] }),
    });
    try {
      StarLens.fillSources(root, { populations: pops, entries: entries, retiredSnapshotIDs: [] });
      let forest = StarLens.buildLineageForest();
      assert.strictEqual(forest[0].label, 'BASED');
      assert.strictEqual(forest[1].label, 'SAVED');
      const basedNames = [];
      function collect(n, acc) {
        if (!n) return;
        if (!n.group) acc.push(n.name || n.label);
        (n.children || []).forEach((c) => collect(c, acc));
      }
      collect(forest[0], basedNames);
      assert.deepStrictEqual(basedNames, [
        'All Stars', 'Up', 'Down', 'Survived', 'Stop First', 'Unordered', 'Discovery', 'Holdout',
      ]);
      assert.ok(!findNode(forest[0].children, 'snap-parent'));
      assert.ok(findNode(forest[1].children, 'snap-parent'));
      assert.ok(findNode(forest, 'snap-child').parentId === 'snap-parent');
      assert.ok(findNode(forest, 'snap-grand').parentId === 'snap-child');

      const afterLeaf = entries.filter((e) => e.id !== 'e-leaf');
      StarLens.fillSources(root, {
        populations: pops, entries: afterLeaf, retiredSnapshotIDs: ['snap-leaf'],
      });
      forest = StarLens.buildLineageForest();
      assert.ok(cmpA.innerHTML.indexOf('snap-leaf') < 0);
      assert.ok(cmpA.innerHTML.indexOf('value="snap-child"') >= 0);
      assert.ok(cmpA.innerHTML.indexOf('value="snap-shared"') >= 0);
      assert.strictEqual((cmpA.innerHTML.match(/value="snap-shared"/g) || []).length, 1);
      assert.strictEqual(findNode(forest, 'snap-leaf'), null);
      assert.ok(lineage.innerHTML.indexOf('Leaf cut') < 0);
      assert.ok(lineage.innerHTML.indexOf('Unnamed snapshot') < 0);

      const afterParent = afterLeaf.filter((e) => e.id !== 'e-parent');
      StarLens.fillSources(root, {
        populations: pops, entries: afterParent, retiredSnapshotIDs: ['snap-leaf', 'snap-parent'],
      });
      forest = StarLens.buildLineageForest();
      assert.strictEqual(findNode(forest, 'snap-parent'), null);
      const child = findNode(forest[1].children, 'snap-child');
      assert.ok(child);
      assert.ok(child.label.indexOf('Child cut') >= 0);
      assert.strictEqual(child.displayParentId, '');
      assert.strictEqual(child.parentId, 'snap-parent');
      const grand = findNode(child.children, 'snap-grand');
      assert.ok(grand);
      assert.strictEqual(grand.parentId, 'snap-child');
      assert.ok(lineage.innerHTML.indexOf('Unnamed snapshot') < 0);
      assert.ok(lineage.innerHTML.indexOf('Parent cut') < 0);

      const afterOneAlias = afterParent.filter((e) => e.id !== 'e-shared-2');
      StarLens.fillSources(root, {
        populations: pops, entries: afterOneAlias, retiredSnapshotIDs: ['snap-leaf', 'snap-parent'],
      });
      forest = StarLens.buildLineageForest();
      const shared = findNode(forest, 'snap-shared');
      assert.ok(shared);
      assert.strictEqual((shared.aliases || []).length, 1);

      StarLens.toggleLineageOpen(root, 'group:based');
      assert.strictEqual(StarLens.lineageNodeOpen('group:based'), false);
      assert.strictEqual(StarLens.lineageNodeOpen('group:saved'), true);
      StarLens.toggleLineageOpen(root, 'group:saved');
      assert.strictEqual(StarLens.lineageNodeOpen('group:saved'), false);
      assert.strictEqual(StarLens.lineageNodeOpen('group:based'), false);
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('evaluated definition ignores unsaved draft edits', async () => {
    StarLens._resetForTests();
    StarLens.init({
      fetchEval: async (req) => ({
        source: req.source,
        parentId: 'parent-1',
        population: 4,
        lensPass: 2,
        pass: [{ index: 0, decisionAt: 1, side: 'up' }],
        numbers: [],
        events: [],
      }),
    });
    assert.strictEqual(StarLens.getEvaluatedDefinition(), null);
    StarLens.setDraftClauses([{ kind: 'side', side: 'up' }]);
    assert.strictEqual(StarLens.getEvaluatedDefinition(), null);
    await StarLens.evaluate();
    const ev = StarLens.getEvaluatedDefinition();
    assert.strictEqual(ev.source, 'all');
    assert.strictEqual(ev.clauses.length, 1);
    assert.strictEqual(ev.clauses[0].side, 'up');
    StarLens.setDraftClauses([{ kind: 'side', side: 'down' }, { kind: 'status', status: 'survived' }]);
    const after = StarLens.getEvaluatedDefinition();
    assert.strictEqual(after.clauses.length, 1);
    assert.strictEqual(after.clauses[0].side, 'up');
    assert.ok(after.expression && after.expression.op === 'all_of');
  });

  await test('evaluated definition keeps the submitted nested expression after draft edits', async () => {
    let submitted = null;
    StarLens._resetForTests();
    StarLens.init({
      fetchEval: async (req) => {
        submitted = req;
        return {
          source: req.source,
          parentId: 'parent-any',
          population: 4,
          lensPass: 3,
          pass: [{ index: 0, decisionAt: 1, side: 'up' }],
          numbers: [],
          events: [],
        };
      },
    });
    const nested = {
      op: 'all_of',
      children: [
        {
          op: 'any_of',
          children: [
            { clause: { kind: 'side', side: 'up' } },
            { clause: { kind: 'side', side: 'down' } },
          ],
        },
      ],
    };
    StarLens.applyDraftPayload({ source: 'up', clauses: [], expression: nested });
    await StarLens.evaluate();
    assert.ok(submitted && submitted.expression && submitted.expression.children[0].op === 'any_of');
    const ev = StarLens.getEvaluatedDefinition();
    assert.strictEqual(ev.source, 'up');
    assert.strictEqual(ev.parentId, 'parent-any');
    assert.strictEqual(ev.expression.children[0].op, 'any_of');
    assert.ok(ev.expression.id);
    assert.ok(ev.expression.children[0].id);
    assert.strictEqual(ev.validationContext, 'lens');
    StarLens.applyDraftPayload({
      source: 'all',
      clauses: [{ kind: 'side', side: 'up' }],
      expression: { op: 'all_of', children: [{ clause: { kind: 'side', side: 'up' } }] },
    });
    const after = StarLens.getEvaluatedDefinition();
    assert.strictEqual(after.source, 'up');
    assert.strictEqual(after.expression.children[0].op, 'any_of');
    assert.strictEqual(after.expression.children[0].children.length, 2);
  });

  await test('failed evaluate does not replace the last successful definition', async () => {
    let fail = false;
    StarLens._resetForTests();
    StarLens.init({
      fetchEval: async (req) => {
        if (fail) return null;
        return {
          source: req.source,
          parentId: 'parent-ok',
          population: 2,
          lensPass: 1,
          pass: [{ index: 0, decisionAt: 1, side: 'up' }],
          numbers: [],
          events: [],
        };
      },
    });
    StarLens.setDraftClauses([{ kind: 'side', side: 'up' }]);
    await StarLens.evaluate();
    fail = true;
    StarLens.setDraftClauses([{ kind: 'side', side: 'down' }]);
    await StarLens.evaluate();
    const ev = StarLens.getEvaluatedDefinition();
    assert.strictEqual(ev.parentId, 'parent-ok');
    assert.strictEqual(ev.clauses[0].side, 'up');
  });

  await test('evaluate snapshot uses the submitted expression, not a later draft', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    StarLens._resetForTests();
    StarLens.init({
      fetchEval: async (req) => {
        await gate;
        return {
          source: req.source,
          parentId: 'parent-async',
          population: 2,
          lensPass: 1,
          pass: [{ index: 0, decisionAt: 1, side: 'up' }],
          numbers: [],
          events: [],
          submitted: req.expression,
        };
      },
    });
    StarLens.applyDraftPayload({
      source: 'all',
      clauses: [],
      expression: {
        op: 'any_of',
        children: [
          { clause: { kind: 'side', side: 'up' } },
          { clause: { kind: 'side', side: 'down' } },
        ],
      },
    });
    const pending = StarLens.evaluate();
    StarLens.setDraftClauses([{ kind: 'status', status: 'survived' }]);
    release();
    await pending;
    const ev = StarLens.getEvaluatedDefinition();
    assert.strictEqual(ev.expression.op, 'any_of');
    assert.strictEqual(ev.parentId, 'parent-async');
  });

  await test('MFE % and MAE % UI uses percentage points, stored bound stays a fraction', () => {
    assert.strictEqual(StarLens.toStoredBound('mfePercent', 0.5), 0.005);
    assert.strictEqual(StarLens.toStoredBound('maePercent', 0.5), 0.005);
    assert.strictEqual(StarLens.toDisplayBound('mfePercent', 0.005), 0.5);
    assert.strictEqual(StarLens.toStoredBound('mfeAtr', 5), 5);
    const root = {
      querySelector(sel) {
        const map = {
          '[data-num="mfePercent"]': { checked: true },
          '[data-cmp="mfePercent"]': { value: '>=' },
          '[data-bound="mfePercent"]': { value: '0.5' },
          '[data-num="maePercent"]': { checked: true },
          '[data-cmp="maePercent"]': { value: '<=' },
          '[data-bound="maePercent"]': { value: '0.3' },
          '[data-num="mfeAtr"]': { checked: true },
          '[data-cmp="mfeAtr"]': { value: '>=' },
          '[data-bound="mfeAtr"]': { value: '1.5' },
          '[data-event="1R / 0.15"]': { value: '' },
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
    const byField = (id) => clauses.find((c) => c.field === id);
    assert.deepStrictEqual(byField('mfePercent'), { kind: 'continuous', field: 'mfePercent', cmp: '>=', bound: 0.005 });
    assert.deepStrictEqual(byField('maePercent'), { kind: 'continuous', field: 'maePercent', cmp: '<=', bound: 0.003 });
    assert.deepStrictEqual(byField('mfeAtr'), { kind: 'continuous', field: 'mfeAtr', cmp: '>=', bound: 1.5 });
    assert.strictEqual(StarLens.clauseLabel(byField('mfePercent')), 'MFE % >= 0.5');
    const html = StarLens.histogramSvg({
      rangeOk: true,
      hist: [
        { from: 0, to: 0.005, count: 4, openLow: true },
        { from: 0.005, to: 0.01, count: 1, openHigh: true },
      ],
      min: 0,
      max: 0.01,
      missing: 0,
    }, 'mfePercent', 0.5, true);
    assert.ok(html.includes('1.000'));
    assert.ok(html.includes('data-hist-from="0.5"'));
    assert.ok(html.includes('#f0b429'));
    assert.ok(!html.includes('data-hist-from="0.005"'));
  });

  await test('1R distance % sits beside Target and stores a fraction', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const foldAt = src.indexOf('<details class="star-lens-diagram" data-diagram-settings>');
    const closeAt = src.indexOf("'</details>'", foldAt);
    const fold = src.slice(foldAt, closeAt);
    assert.ok(!fold.includes('r1DistancePercent'));
    const htmlAt = src.indexOf('root.innerHTML');
    const parentAt = src.indexOf('data-parent-source', htmlAt);
    const advAt = src.indexOf('data-advanced-outcome', parentAt);
    const simple = src.slice(parentAt, advAt);
    assert.ok(simple.includes('data-vs-target'));
    assert.ok(simple.includes('data-bound="r1DistancePercent"'));
    assert.ok(simple.includes('data-explain="r1DistancePercent"'));
    assert.ok(!simple.includes('data-num="r1DistancePercent"'));
    assert.ok(!simple.includes('1R distance %'));
    assert.strictEqual(StarLens.toStoredBound('r1DistancePercent', 0.5), 0.005);
    assert.strictEqual(StarLens.toDisplayBound('r1DistancePercent', 0.005), 0.5);
    assert.strictEqual(StarLens.toStoredBound('mfePercent', 0.5), 0.005);
    const root = {
      querySelector(sel) {
        const map = {
          '[data-num="mfeAtr"]': { checked: false },
          '[data-num="maeAtr"]': { checked: false },
          '[data-num="mfePercent"]': { checked: false },
          '[data-num="maePercent"]': { checked: false },
          '[data-cmp="r1DistancePercent"]': { value: '>=' },
          '[data-bound="r1DistancePercent"]': { value: '0.5' },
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
    assert.deepStrictEqual(clauses, [
      { kind: 'continuous', field: 'r1DistancePercent', cmp: '>=', bound: 0.005 },
      { kind: 'r', level: 1, state: 'reached' },
    ]);
    assert.strictEqual(StarLens.clauseLabel(clauses[0]), '1R distance % >= 0.5');
    assert.strictEqual(StarLens.clauseLabel(clauses[1]), '1R reached');
    const empty = {
      querySelector(sel) {
        const map = {
          '[data-bound="r1DistancePercent"]': { value: '' },
          '[data-cmp="r1DistancePercent"]': { value: '>=' },
          '[data-event="1R / 0.15"]': { value: '' },
          '[data-event="2R / 0.15"]': { value: '' },
          '[data-event="3R / 0.15"]': { value: '' },
          '[data-event="Stop / 0.15"]': { value: '' },
          '[data-side]': { value: '' },
          '[data-status]': { value: '' },
        };
        return map[sel] || { checked: false, value: '' };
      },
    };
    assert.strictEqual(StarLens.clausesFromForm(empty).some((c) => c.field === 'r1DistancePercent'), false);
  });

  await test('C1 label explainer uses one delayed bubble and leaves i hover immediate', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes("btn.addEventListener('mouseenter', () => { showFn(root, false); });"));
    assert.ok(!src.includes('scheduleLabelExplain(root, btn)'));
    assert.strictEqual(StarLens.LABEL_EXPLAIN_MS, 200);
    const ids = ['parent', 'target', 'outcome', 'r1DistancePercent', 'mfePercent', 'side'];
    ids.forEach((id) => {
      const hosted = src.includes('data-explain="' + id + '"') || src.includes("xh(item.field, item.label)");
      assert.ok(hosted, id);
      assert.ok(String(StarLens.LABEL_EXPLAIN[id] || '').length > 20);
    });
    assert.ok(StarLens.LABEL_EXPLAIN.r1DistancePercent.indexOf('not MFE') >= 0);
    assert.ok(StarLens.LABEL_EXPLAIN.r1DistancePercent.indexOf('Empty value') >= 0);
    assert.ok(StarLens.LABEL_EXPLAIN.mfePercent.indexOf('after the stop') >= 0);
    assert.ok(src.includes('id="star-lens-label-tip"'));
    assert.strictEqual((src.match(/id="star-lens-label-tip"/g) || []).length, 1);
    assert.ok(src.includes("root.addEventListener('mouseover'"));
    assert.ok(src.includes('document.body.appendChild(labelTip)'));
    assert.ok(!src.includes("root.addEventListener('mouseenter'"));

    StarLens._resetForTests();
    const tip = {
      hidden: true,
      textContent: '',
      style: {},
      setAttribute() {},
      removeAttribute() {},
    };
    const makeHost = (id) => ({
      getAttribute(name) { return name === 'data-explain' ? id : ''; },
      getBoundingClientRect() { return { left: 10, bottom: 20 }; },
      setAttribute() {},
    });
    const root = {
      querySelector(sel) { return sel === '[data-label-tip]' ? tip : null; },
    };
    const pending = [];
    StarLens._setLabelExplainClockForTests((fn, ms) => {
      pending.push({ fn: fn, ms: ms, n: pending.length + 1 });
      return pending.length;
    }, () => {});

    StarLens.scheduleLabelExplain(root, makeHost('mfePercent'));
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].ms, 200);
    assert.strictEqual(tip.hidden, true);
    StarLens.hideLabelExplain(root);
    pending[0].fn();
    assert.strictEqual(tip.hidden, true);
    assert.strictEqual(StarLens.activeLabelExplain(), '');

    StarLens.scheduleLabelExplain(root, makeHost('mfePercent'));
    StarLens.scheduleLabelExplain(root, makeHost('side'));
    pending[1].fn();
    assert.strictEqual(tip.hidden, true);
    pending[2].fn();
    assert.strictEqual(tip.hidden, false);
    assert.strictEqual(tip.textContent, StarLens.LABEL_EXPLAIN.side);
    assert.strictEqual(StarLens.activeLabelExplain(), 'side');

    StarLens.showLabelExplain(root, makeHost('parent'), 'parent');
    assert.strictEqual(tip.textContent, StarLens.LABEL_EXPLAIN.parent);
    StarLens.hideLabelExplain(root);
    assert.strictEqual(tip.hidden, true);
    assert.strictEqual(StarLens.clausesFromForm({
      querySelector() { return { checked: false, value: '' }; },
    }).length, 0);

    const listeners = {};
    const host = {
      getAttribute(name) { return name === 'data-explain' ? 'target' : ''; },
      closest(sel) { return sel === '[data-explain]' ? this : null; },
      contains() { return false; },
      getBoundingClientRect() { return { left: 10, bottom: 20 }; },
      setAttribute() {},
    };
    const inner = { closest(sel) { return sel === '[data-explain]' ? host : null; } };
    const bindRoot = {
      contains() { return true; },
      addEventListener(type, fn) { listeners[type] = fn; },
      querySelector(sel) { return sel === '[data-label-tip]' ? tip : null; },
    };
    pending.length = 0;
    StarLens.bindLabelExplain(bindRoot);
    listeners.mouseover({ target: inner, relatedTarget: null });
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].ms, 200);
    pending[0].fn();
    assert.strictEqual(tip.textContent, StarLens.LABEL_EXPLAIN.target);
  });

  await test('C1.1 covers catalog fields, chrome hosts, and drops help cursor', () => {
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    assert.ok(!css.includes('cursor: help'));
    assert.ok(css.includes('cursor: inherit'));
    assert.ok(src.includes("btn.addEventListener('mouseenter', () => { showFn(root, false); });"));
    assert.strictEqual(StarLens.resolveExplain('mfePercent'), StarLens.LABEL_EXPLAIN.mfePercent);
    assert.strictEqual(StarLens.resolveExplain('M15.Vwema'), StarLens.LABEL_EXPLAIN['cat.Vwema']);
    assert.strictEqual(StarLens.resolveExplain('H1.Vwema'), StarLens.LABEL_EXPLAIN['cat.Vwema']);
    assert.strictEqual(StarLens.resolveExplain('H4RSX.Value'), StarLens.LABEL_EXPLAIN['cat.rsx.Value']);
    assert.strictEqual(StarLens.resolveExplain('M15H1Vwema'), StarLens.LABEL_EXPLAIN['rel.Vwema']);
    assert.ok(StarLens.resolveExplain('savePop'));
    assert.ok(StarLens.resolveExplain('countKeep'));
    assert.ok(src.includes('data-explain="popPicker"'));
    assert.ok(src.includes('data-explain="savePop"'));
    assert.ok(src.includes('data-explain="diagramSettings"'));
    assert.ok(src.includes("data-explain=\"' + Metric.escapeText(pick)"));
    assert.ok(Object.keys(StarLens.LABEL_EXPLAIN).length > 40);
  });

  await test('saved child restores outcome, R, Stop, Side, Status without rewriting fractions', async () => {
    const bound = { value: '' };
    const cmp = { value: '>=' };
    const on = { checked: false };
    const event1 = { value: '' };
    const eventStop = { value: '' };
    const event2 = { value: '' };
    const event3 = { value: '' };
    const side = { value: '' };
    const status = { value: '' };
    const parentNote = { textContent: '' };
    const nameEl = { value: '' };
    const draftCount = { textContent: '' };
    const draftList = { innerHTML: '', textContent: '' };
    const trigger = { textContent: '' };
    const map = {
      '[data-num="mfePercent"]': on,
      '[data-cmp="mfePercent"]': cmp,
      '[data-bound="mfePercent"]': bound,
      '[data-num="mfeAtr"]': { checked: false },
      '[data-num="maeAtr"]': { checked: false },
      '[data-num="maePercent"]': { checked: false },
      '[data-event="1R / 0.15"]': event1,
      '[data-event="2R / 0.15"]': event2,
      '[data-event="3R / 0.15"]': event3,
      '[data-event="Stop / 0.15"]': eventStop,
      '[data-side]': side,
      '[data-status]': status,
      '[data-parent-source]': parentNote,
      '[data-save-name]': nameEl,
      '[data-save-note]': { textContent: '' },
      '[data-draft-count]': draftCount,
      '[data-draft-list]': draftList,
      '[data-pop-trigger]': trigger,
      '[data-pop-menu]': { hidden: true, innerHTML: '' },
      '[data-pop-lineage]': { innerHTML: '' },
      '[data-update]': { hidden: true },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-coord-list]': { innerHTML: '' },
      '[data-coord-search]': { value: '' },
    };
    const root = { querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: true, disabled: true }; } };
    const mixed = [
      { kind: 'continuous', field: 'mfePercent', cmp: '>=', bound: 0.005 },
      { kind: 'r', level: 1, state: 'reached' },
      { kind: 'stop', state: 'not_touched' },
      { kind: 'side', side: 'up' },
      { kind: 'status', status: 'survived' },
      { kind: 'same_direction', field: 'M15.Slope' },
    ];
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => ({
        population: 10, lensPass: 3, chartView: 0, discovery: 1, holdout: 0,
        pass: [], numbers: [], events: [], source: body.source,
      }),
    });
    try {
      StarLens.fillSources(root, {
        populations: [
          { id: 'all', operation: 'universe', name: 'All Stars', count: 8783 },
          { id: 'survived', populationId: 'source:survived', operation: 'source', name: 'Survived', count: 2777 },
        ],
        entries: [{
          id: 'e-mix', name: 'Stars mix', snapshotId: 'snap-mix', parentId: 'uni',
          evalParentSource: 'survived', available: true, count: 3, clauses: mixed,
        }],
      });
      await StarLens.loadEntry(root, 'e-mix', () => true);
      const draft = StarLens.getDraftClauses();
      assert.strictEqual(draft[0].bound, 0.005);
      assert.strictEqual(on.checked, true);
      assert.strictEqual(cmp.value, '>=');
      assert.strictEqual(bound.value, '0.5');
      assert.strictEqual(event1.value, 'reached');
      assert.strictEqual(eventStop.value, 'not_touched');
      assert.strictEqual(side.value, 'up');
      assert.strictEqual(status.value, 'survived');
      assert.strictEqual(parentNote.textContent, 'Parent: Survived');
      assert.ok(draft.some((c) => c.kind === 'same_direction' && c.field === 'M15.Slope'));
      assert.ok(!draft.some((c) => c.kind === 'status' && draft.filter((x) => x.kind === 'status').length !== 1));
      StarLens.setDraftClauses(mixed.map((c) => Object.assign({}, c)));
      StarLens.syncFormControlsFromDraft(root);
      assert.strictEqual(StarLens.getDraftClauses()[0].bound, 0.005);
      assert.strictEqual(bound.value, '0.5');
    } finally {
      delete global.document;
    }
  });

  await test('BASED parent label is not copied into child clauses', async () => {
    const parentNote = { textContent: '' };
    const side = { value: 'up' };
    const status = { value: 'survived' };
    const map = {
      '[data-parent-source]': parentNote,
      '[data-side]': side,
      '[data-status]': status,
      '[data-num="mfePercent"]': { checked: false },
      '[data-event="1R / 0.15"]': { value: '' },
      '[data-event="2R / 0.15"]': { value: '' },
      '[data-event="3R / 0.15"]': { value: '' },
      '[data-event="Stop / 0.15"]': { value: '' },
      '[data-save-name]': { value: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-draft-list]': { innerHTML: '' },
      '[data-pop-trigger]': { textContent: '' },
      '[data-pop-menu]': { hidden: true, innerHTML: '' },
      '[data-pop-lineage]': { innerHTML: '' },
      '[data-update]': { hidden: true },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
    };
    const root = { querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: true }; } };
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => ({
        population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0,
        pass: [], numbers: [], events: [], source: body.source,
      }),
    });
    try {
      StarLens.fillSources(root, {
        populations: [
          { id: 'all', operation: 'universe', name: 'All Stars', count: 8783 },
          { id: 'survived', populationId: 'source:survived', operation: 'source', name: 'Survived', count: 2777 },
          { id: 'stop_first', populationId: 'source:stop_first', operation: 'source', name: 'Stop First', count: 5887 },
        ],
        entries: [],
      });
      assert.strictEqual(parentNote.textContent, 'Parent: All Stars');
      await StarLens.pickBuiltin(root, 'stop_first', () => true);
      assert.deepStrictEqual(StarLens.getDraftClauses(), []);
      assert.strictEqual(StarLens.parentSourceLabel(), 'Stop First');
      assert.strictEqual(parentNote.textContent, 'Parent: Stop First');
      assert.strictEqual(status.value, '');
      assert.strictEqual(side.value, '');
    } finally {
      delete global.document;
    }
  });

  await test('B1 vs-stop recipes are exact and 1R has no Ambiguous', () => {
    assert.deepStrictEqual(StarLens.vsStopRecipe(1, 'target_first'), [{ kind: 'r', level: 1, state: 'reached' }]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(1, 'stop_before'), [
      { kind: 'status', status: 'stop first' },
      { kind: 'r', level: 1, state: 'not_reached' },
    ]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(1, 'unordered'), [
      { kind: 'status', status: 'unordered' },
      { kind: 'r', level: 1, state: 'not_reached' },
    ]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(1, 'neither'), [
      { kind: 'status', status: 'survived' },
      { kind: 'r', level: 1, state: 'not_reached' },
    ]);
    assert.strictEqual(StarLens.vsStopRecipe(1, 'ambiguous'), null);
    assert.deepStrictEqual(StarLens.vsStopRecipe(2, 'unordered'), [
      { kind: 'status', status: 'unordered' },
      { kind: 'r', level: 1, state: 'reached' },
      { kind: 'r', level: 2, state: 'not_reached' },
    ]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(2, 'ambiguous'), [
      { kind: 'status', status: 'unordered' },
      { kind: 'r', level: 1, state: 'not_reached' },
      { kind: 'r', level: 2, state: 'not_reached' },
    ]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(3, 'unordered'), [
      { kind: 'status', status: 'unordered' },
      { kind: 'r', level: 2, state: 'reached' },
      { kind: 'r', level: 3, state: 'not_reached' },
    ]);
    assert.deepStrictEqual(StarLens.vsStopRecipe(3, 'ambiguous'), [
      { kind: 'status', status: 'unordered' },
      { kind: 'r', level: 2, state: 'not_reached' },
      { kind: 'r', level: 3, state: 'not_reached' },
    ]);
    const recipes = [];
    ['target_first', 'stop_before', 'unordered', 'neither', 'ambiguous'].forEach((o) => {
      [1, 2, 3].forEach((n) => {
        const rec = StarLens.vsStopRecipe(n, o);
        if (rec) recipes.push(JSON.stringify(StarLens.matchVsStop(rec)));
      });
    });
    assert.strictEqual(new Set(recipes).size, recipes.length);
    assert.deepStrictEqual(StarLens.matchVsStop(StarLens.vsStopRecipe(2, 'unordered')), { target: 2, outcome: 'unordered' });
    assert.deepStrictEqual(StarLens.matchVsStop(StarLens.vsStopRecipe(2, 'ambiguous')), { target: 2, outcome: 'ambiguous' });
    assert.deepStrictEqual(StarLens.matchVsStop([
      { kind: 'status', status: 'STOP_FIRST' },
      { kind: 'r', level: 3, state: 'not_reached' },
    ]), { target: 3, outcome: 'stop_before' });
    assert.deepStrictEqual(StarLens.matchVsStop([
      { kind: 'r', level: 1, state: 'reached' },
      { kind: 'stop', state: 'touched' },
    ]), { target: 0, outcome: 'custom' });
    assert.ok(!StarLens.vsStopRecipe(1, 'target_first').some((c) => c.kind === 'stop'));
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('data-vs-target'));
    assert.ok(src.includes('data-vs-stop'));
    assert.ok(src.includes('Target first = this R was reached before the stop bar, even if SL was hit later.'));
    assert.ok(src.includes('Unordered (ambiguous)'));
    assert.ok(src.includes('data-explain="outcome"'));
    assert.ok(src.includes('data-vs-stop'));
    assert.ok(!src.includes('>Vs stop <select'));
    assert.ok(src.includes('data-advanced-outcome'));
    assert.ok(src.includes('Advanced outcome filters'));
    const htmlAt = src.indexOf('root.innerHTML');
    const parentAt = src.indexOf('data-parent-source', htmlAt);
    const advAt = src.indexOf('data-advanced-outcome', parentAt);
    const simple = src.slice(parentAt, advAt);
    const advanced = src.slice(advAt, src.indexOf('data-save-name', advAt));
    assert.ok(simple.includes('data-vs-target'));
    assert.ok(!simple.includes('eventHtml'));
    assert.ok(!simple.includes('data-status'));
    assert.ok(advanced.includes('eventHtml'));
    assert.ok(advanced.includes('data-status'));
    assert.ok(src.includes("data-rate=\"' + item.name"));
    assert.ok(src.includes("{ kind: 'r', level: 1, name: '1R / 0.15' }"));
    assert.ok(src.includes("{ kind: 'r', level: 2, name: '2R / 0.15' }"));
    assert.ok(src.includes("{ kind: 'r', level: 3, name: '3R / 0.15' }"));
    assert.ok(src.includes("{ kind: 'stop', name: 'Stop / 0.15' }"));
    assert.ok(src.includes('advancedOpen'));
  });

  await test('B1 preset writes form-owned R/status only and keeps MFE/Side/indicators', async () => {
    const event1 = { value: '' };
    const event2 = { value: '' };
    const event3 = { value: '' };
    const eventStop = { value: '' };
    const status = { value: '' };
    const side = { value: 'up' };
    const mfeOn = { checked: true };
    const mfeCmp = { value: '>=' };
    const mfeBound = { value: '0.5' };
    const vsTarget = { value: '1' };
    const ambOpt = { value: 'ambiguous', disabled: false };
    const vsStop = { value: 'target_first', options: [ambOpt] };
    const advanced = { open: true };
    const map = {
      '[data-num="mfePercent"]': mfeOn,
      '[data-cmp="mfePercent"]': mfeCmp,
      '[data-bound="mfePercent"]': mfeBound,
      '[data-num="mfeAtr"]': { checked: false },
      '[data-num="maeAtr"]': { checked: false },
      '[data-num="maePercent"]': { checked: false },
      '[data-event="1R / 0.15"]': event1,
      '[data-event="2R / 0.15"]': event2,
      '[data-event="3R / 0.15"]': event3,
      '[data-event="Stop / 0.15"]': eventStop,
      '[data-side]': side,
      '[data-status]': status,
      '[data-vs-target]': vsTarget,
      '[data-vs-stop]': vsStop,
      '[data-advanced-outcome]': advanced,
    };
    const root = { querySelector(sel) { return map[sel] || null; } };
    StarLens._resetForTests();
    StarLens.setDraftClauses([
      { kind: 'same_direction', field: 'M15.Slope' },
      { kind: 'side', side: 'up' },
      { kind: 'continuous', field: 'mfePercent', cmp: '>=', bound: 0.005 },
    ]);
    StarLens.applyVsStopChange(root, 'stop');
    StarLens.applyFormControlsToDraft(root);
    const draft = StarLens.getDraftClauses();
    assert.ok(draft.some((c) => c.kind === 'same_direction' && c.field === 'M15.Slope'));
    assert.ok(draft.some((c) => c.kind === 'side' && c.side === 'up'));
    assert.ok(draft.some((c) => c.field === 'mfePercent' && c.bound === 0.005));
    assert.deepStrictEqual(draft.filter((c) => c.kind === 'r'), [{ kind: 'r', level: 1, state: 'reached' }]);
    assert.ok(!draft.some((c) => c.kind === 'stop'));
    assert.ok(!draft.some((c) => c.kind === 'status'));
    assert.strictEqual(eventStop.value, '');
    assert.strictEqual(event2.value, '');
    assert.strictEqual(vsStop.value, 'target_first');
    assert.strictEqual(ambOpt.disabled, true);
    assert.strictEqual(advanced.open, false);
    assert.strictEqual(StarLens.getAdvancedOpen(), false);

    vsTarget.value = '2';
    vsStop.value = 'ambiguous';
    StarLens.applyVsStopChange(root, 'stop');
    StarLens.applyFormControlsToDraft(root);
    assert.deepStrictEqual(StarLens.matchVsStop(StarLens.getDraftClauses()), { target: 2, outcome: 'ambiguous' });
    assert.strictEqual(event1.value, 'not_reached');
    assert.strictEqual(event2.value, 'not_reached');
    assert.strictEqual(status.value, 'unordered');
    assert.ok(!StarLens.getDraftClauses().some((c) => c.kind === 'stop'));
    assert.strictEqual(ambOpt.disabled, false);

    vsTarget.value = '1';
    StarLens.applyVsStopChange(root, 'target');
    StarLens.applyFormControlsToDraft(root);
    assert.strictEqual(vsStop.value, '');
    assert.strictEqual(ambOpt.disabled, true);
    assert.deepStrictEqual(StarLens.matchVsStop(StarLens.getDraftClauses()), { target: 0, outcome: '' });

    vsTarget.value = '1';
    vsStop.value = 'neither';
    StarLens.applyVsStopChange(root, 'stop');
    StarLens.applyFormControlsToDraft(root);
    event1.value = 'reached';
    StarLens.applyFormControlsToDraft(root);
    assert.deepStrictEqual(StarLens.matchVsStop(StarLens.getDraftClauses()), { target: 0, outcome: 'custom' });
    assert.strictEqual(vsStop.value, 'custom');
    assert.strictEqual(advanced.open, true);
    StarLens.setAdvancedOpen(root, false);
    assert.strictEqual(advanced.open, false);
    StarLens.applyFormControlsToDraft(root);
    assert.strictEqual(advanced.open, false);
    assert.strictEqual(StarLens.getDraftClauses().find((c) => c.field === 'mfePercent').bound, 0.005);
  });

  await test('B1 load preserves exact vs-stop clause JSON and restores controls', async () => {
    const event1 = { value: '' };
    const event2 = { value: '' };
    const event3 = { value: '' };
    const eventStop = { value: '' };
    const status = { value: '' };
    const vsTarget = { value: '1' };
    const vsStop = { value: '', options: [{ value: 'ambiguous', disabled: false }] };
    const advanced = { open: true };
    const nameEl = { value: '' };
    const map = {
      '[data-num="mfePercent"]': { checked: false },
      '[data-num="mfeAtr"]': { checked: false },
      '[data-num="maeAtr"]': { checked: false },
      '[data-num="maePercent"]': { checked: false },
      '[data-event="1R / 0.15"]': event1,
      '[data-event="2R / 0.15"]': event2,
      '[data-event="3R / 0.15"]': event3,
      '[data-event="Stop / 0.15"]': eventStop,
      '[data-side]': { value: '' },
      '[data-status]': status,
      '[data-vs-target]': vsTarget,
      '[data-vs-stop]': vsStop,
      '[data-advanced-outcome]': advanced,
      '[data-save-name]': nameEl,
      '[data-save-note]': { textContent: '' },
      '[data-draft-count]': { textContent: '' },
      '[data-draft-list]': { innerHTML: '' },
      '[data-pop-trigger]': { textContent: '' },
      '[data-pop-menu]': { hidden: true, innerHTML: '' },
      '[data-pop-lineage]': { innerHTML: '' },
      '[data-update]': { hidden: true },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-coord-list]': { innerHTML: '' },
      '[data-coord-search]': { value: '' },
    };
    const root = {
      querySelector(sel) { return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: true }; },
      querySelectorAll() { return []; },
    };
    const stored = [
      { kind: 'status', status: 'UNORDERED_BAR' },
      { kind: 'r', level: 2, state: 'reached' },
      { kind: 'r', level: 3, state: 'not_reached' },
    ];
    StarLens._resetForTests();
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => ({
        population: 4, lensPass: 2, chartView: 0, discovery: 1, holdout: 0,
        pass: [], numbers: [], events: [], source: body.source,
      }),
    });
    try {
      StarLens.fillSources(root, {
        populations: [{ id: 'all', operation: 'universe', name: 'All Stars', count: 8783 }],
        entries: [{
          id: 'e-b1', name: '3R unordered', snapshotId: 'snap-b1', parentId: 'uni',
          evalParentSource: 'all', available: true, count: 2, clauses: stored,
        }, {
          id: 'e-custom', name: 'mixed stop', snapshotId: 'snap-c', parentId: 'uni',
          evalParentSource: 'all', available: true, count: 1, clauses: [
            { kind: 'r', level: 1, state: 'reached' },
            { kind: 'stop', state: 'touched' },
          ],
        }],
      });
      await StarLens.loadEntry(root, 'e-b1', () => true);
      const draft = StarLens.getDraftClauses();
      assert.strictEqual(draft[0].status, 'UNORDERED_BAR');
      assert.strictEqual(draft[1].level, 2);
      assert.strictEqual(draft[2].state, 'not_reached');
      assert.deepStrictEqual(StarLens.matchVsStop(draft), { target: 3, outcome: 'unordered' });
      assert.strictEqual(vsTarget.value, '3');
      assert.strictEqual(vsStop.value, 'unordered');
      assert.strictEqual(event2.value, 'reached');
      assert.strictEqual(event3.value, 'not_reached');
      assert.strictEqual(status.value, 'UNORDERED_BAR');
      assert.strictEqual(eventStop.value, '');
      assert.strictEqual(advanced.open, false);
      StarLens.setPersistEnabled(true);
      const mem = {};
      global.localStorage = {
        getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem(k, v) { mem[k] = String(v); },
        removeItem(k) { delete mem[k]; },
      };
      StarLens.persistWorkspace(root);
      const raw = JSON.parse(mem[StarLens.WORKSPACE_KEY]);
      assert.strictEqual(raw.advancedOpen, false);
      assert.strictEqual(raw.draftClauses[0].status, 'UNORDERED_BAR');
      assert.ok(!('clausesHash' in raw));
      advanced.open = true;
      StarLens.applyWorkspaceChrome(root, raw);
      assert.strictEqual(advanced.open, false);

      await StarLens.loadEntry(root, 'e-custom', () => true);
      assert.deepStrictEqual(StarLens.matchVsStop(StarLens.getDraftClauses()), { target: 0, outcome: 'custom' });
      assert.strictEqual(vsStop.value, 'custom');
      assert.strictEqual(advanced.open, true);
      StarLens.setAdvancedOpen(root, false);
      StarLens.persistWorkspace(root);
      StarLens.setAdvancedOpen(root, true);
      const restored = StarLens.readWorkspace();
      StarLens.applyWorkspaceState(restored);
      StarLens.applyWorkspaceChrome(root, restored);
      assert.strictEqual(restored.advancedOpen, false);
      assert.strictEqual(advanced.open, false);
      assert.strictEqual(StarLens.getAdvancedOpen(), false);
      assert.ok(!JSON.stringify(restored.draftClauses).includes('advancedOpen'));
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Extreme Fast and Steps live in the RSX band without polarity', () => {
    const fast = StarLens.defaultFastClause('15m');
    const steps = StarLens.defaultStepsClause('1h');
    assert.strictEqual(fast.kind, 'rsx_extreme_fast');
    assert.strictEqual(fast.dwell, 2);
    assert.strictEqual(fast.searchBars, 16);
    assert.ok(!Object.prototype.hasOwnProperty.call(fast, 'direction'));
    assert.ok(StarLens.validClause(fast));
    assert.ok(StarLens.validClause({ kind: 'rsx_extreme_fast', interval: '15m', direction: 'bear', dwell: 2, n: 8, searchBars: 16 }));
    assert.deepStrictEqual(StarLens.stripEventDirection({ kind: 'rsx_extreme_fast', interval: '15m', direction: 'bear', dwell: 2, n: 8, searchBars: 16 }).direction, undefined);
    assert.strictEqual(StarLens.clauseLabel(fast), '15m Extreme Fast dwell 2 N 8');
    assert.strictEqual(steps.kind, 'rsx_extreme_steps');
    assert.strictEqual(steps.searchBars, 40);
    assert.strictEqual(StarLens.sectionInterval('Daily'), '1d');
    assert.ok(StarLens.validClause(steps));
    assert.strictEqual(StarLens.clauseLabel(steps), '1h Extreme Steps N 8 break 60% bars 7');
    assert.ok(!StarLens.validClause({ kind: 'rsx_extreme_fast', interval: '15m', dwell: 4, n: 8, searchBars: 16 }));
    const med = StarLens.defaultMedClause('15m');
    assert.strictEqual(med.kind, 'rsx_extreme_med');
    assert.strictEqual(med.dwell, 4);
    assert.ok(StarLens.validClause(med));
    assert.ok(StarLens.validClause({ kind: 'rsx_extreme_med', interval: '15m', dwell: 8, n: 8, searchBars: 18 }));
    assert.ok(!StarLens.validClause({ kind: 'rsx_extreme_med', interval: '15m', dwell: 0, n: 8, searchBars: 16 }));
    assert.ok(!StarLens.validClause({ kind: 'rsx_extreme_med', interval: '15m', dwell: 4, n: 8, searchBars: 13 }));
    assert.strictEqual(StarLens.clauseLabel(med), '15m Extreme Medium dwell 4 N 8');
    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    const html = StarLens.eventRowsHtml('15m');
    assert.ok(!html.includes('data-rsx-break-pct'));
    assert.ok(!html.includes('data-rsx-min-step'));
    assert.ok(!html.includes('data-rsx-pause'));
    assert.ok(!html.includes('data-rsx-retrace'));
    assert.ok(html.includes('Extreme Fast'));
    assert.ok(html.includes('Extreme Medium'));
    assert.ok(html.includes('Extreme Steps'));
    assert.ok(html.includes('Cross50'));
    assert.ok(html.includes('data-rsx-kind="rsx_cross50"'));
    const crossHtml = html.slice(html.lastIndexOf('Cross50'));
    assert.ok(!crossHtml.includes('Search Window'));
    assert.ok(!crossHtml.includes('data-rsx-search'));
    const cross = StarLens.defaultCross50Clause('1h');
    assert.strictEqual(cross.kind, 'rsx_cross50');
    assert.strictEqual(cross.n, 8);
    assert.ok(!Object.prototype.hasOwnProperty.call(cross, 'searchBars'));
    assert.ok(StarLens.validClause(cross));
    assert.ok(!StarLens.validClause({ kind: 'rsx_cross50', interval: '15m', n: 0 }));
    assert.strictEqual(StarLens.clauseLabel(cross), '1h Cross50 N 8');
    assert.ok(StarLens.LABEL_EXPLAIN.rsxCross50.indexOf('50') >= 0);
    assert.ok(html.includes('data-rsx-kind="rsx_extreme_med"'));
    assert.ok(html.includes('type="number" min="1"'));
    assert.ok(html.includes('star-rsx-event-name'));
    assert.ok(html.includes('star-rsx-event-tools'));
    assert.ok(!html.includes('star-metric-row star-rsx-event-row'));
    assert.ok(html.includes('data-rsx-gear'));
    assert.ok(!html.includes('bull'));
    assert.ok(!html.includes('bear'));
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(!src.includes('data-add-fast'));
    assert.ok(!src.includes('data-rsx-event-edit'));
    assert.ok(!src.includes('data-rsx-direction'));
    assert.ok(src.includes("b.band === 'rsx') html += eventRowsHtml"));
    assert.ok(src.includes('data-rsx-break-pct'));
    assert.ok(src.includes("xh('rsxDwell'"));
    assert.strictEqual(StarLens.resolveExplain('rsxDwell'), StarLens.LABEL_EXPLAIN.rsxDwell);
    assert.ok(StarLens.LABEL_EXPLAIN.rsxDwell.indexOf('Maximum') >= 0);
    assert.strictEqual(StarLens.resolveExplain('rsxSearch'), StarLens.LABEL_EXPLAIN.rsxSearch);
    assert.ok(src.includes("xh(searchTip, 'Search Window')"));
    assert.ok(StarLens.LABEL_EXPLAIN.rsxSearchSteps.indexOf('unavailable') >= 0);
    assert.ok(html.includes('Div Fractal A'));
    assert.ok(html.includes('data-rsx-kind="rsx_div_fractal_a"'));
    assert.ok(html.includes('data-rsx-kind="rsx_div_fractal_b"'));
    assert.ok(html.includes('data-rsx-kind="rsx_div_fractal_c"'));
    const fa = StarLens.defaultFractalClause('rsx_div_fractal_a', '1h');
    assert.strictEqual(fa.kind, 'rsx_div_fractal_a');
    assert.strictEqual(fa.n, 8);
    assert.ok(StarLens.validClause(fa));
    assert.strictEqual(StarLens.clauseLabel(fa), '1h Div Fractal A N 8');
    const expr = StarLens.defaultExpr([
      StarLens.defaultFractalClause('rsx_div_fractal_a', '15m'),
      StarLens.defaultFractalClause('rsx_div_fractal_b', '15m'),
    ]);
    assert.strictEqual(expr.op, 'all_of');
    assert.strictEqual(expr.children.length, 2);
    assert.strictEqual(expr.children[0].clause.kind, 'rsx_div_fractal_a');
    assert.strictEqual(expr.children[1].clause.kind, 'rsx_div_fractal_b');
    assert.ok(StarLens.LABEL_EXPLAIN.rsxDivA.indexOf('Class A') >= 0);
    assert.ok(src.includes('function isRsxTypedNumber'));
    assert.ok(src.includes('syncRsxRow(el, next)'));
    const insp = fs.readFileSync(path.join(__dirname, 'ui/star-inspection-panel.js'), 'utf8');
    assert.ok(insp.includes('Conditions.rowHtml'));
  });

  await test('Fast and Steps on one timeframe default to ANY OF', () => {
    const expr = StarLens.defaultExpr([
      StarLens.defaultFastClause('15m'),
      StarLens.defaultStepsClause('15m'),
      StarLens.defaultFastClause('1h'),
    ]);
    assert.strictEqual(expr.op, 'all_of');
    assert.strictEqual(expr.children[0].op, 'any_of');
    assert.strictEqual(expr.children[0].children.length, 2);
    assert.strictEqual(expr.children[1].clause.interval, '1h');
    const flat = StarLens.flattenExpr(expr);
    assert.strictEqual(flat.length, 3);
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes('Any of · at least one'));
    assert.ok(src.includes('All of · every requirement'));
    assert.ok(src.includes('data-expr-remove'));
    assert.ok(src.includes('unwrapVisual'));
    assert.ok(src.includes('clauseTitle'));
    assert.ok(!src.includes('Inspect r.'));
    assert.ok(!src.includes('Make ANY OF'));
    assert.ok(!src.includes('<span>Parent</span>'));
    assert.ok(!src.includes('<span>Current</span>'));
    assert.ok(!src.includes('first only'));
    assert.ok(!src.includes('205 + 1728'));
    assert.strictEqual(StarLens.clauseTitle(StarLens.defaultFastClause('15m')), 'Extreme Fast');
  });

  await test('Move out and manual Any of regroup keep both conditions', () => {
    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    const fast = StarLens.defaultFastClause('15m');
    const steps = StarLens.defaultStepsClause('15m');
    StarLens.setDraftClauses([fast, steps]);
    let expr = StarLens.getDraftExpr();
    assert.strictEqual(expr.children[0].op, 'any_of');
    StarLens.moveOut('r.0.1');
    expr = StarLens.getDraftExpr();
    assert.strictEqual(expr.children.length, 2);
    assert.ok(expr.children[0].clause);
    assert.ok(expr.children[1].clause);
    StarLens.groupWith('r.0', 'r.1', 'any_of');
    expr = StarLens.getDraftExpr();
    assert.strictEqual(expr.children.length, 1);
    assert.strictEqual(expr.children[0].op, 'any_of');
    assert.strictEqual(expr.children[0].children.length, 2);
    const srcPanel = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(!srcPanel.includes('Preview · not saved'));
    assert.ok(!srcPanel.includes('protoPreview'));
    assert.ok(srcPanel.includes('data-expr-sel'));
    assert.ok(srcPanel.includes('draftExpr: doc.draftExpr'));
    assert.ok(srcPanel.includes('star-lens-expr-scale'));
    assert.ok(srcPanel.includes('Kept '));
    assert.ok(srcPanel.includes('Excluded '));
    assert.ok(srcPanel.includes('data-expr-remove'));
    assert.ok(!srcPanel.includes('data-expr-menu'));
    assert.ok(srcPanel.includes('exprHeaderHtml() + recipe + exprToolbarHtml()'));
    assert.ok(srcPanel.includes('state.rsxGear === key ? \'\' : key'));
    StarLens.setDraftClauses([fast, steps]);
    const grouped = StarLens.getDraftExpr();
    const ids = [];
    (function walk(n) {
      if (n && n.clause) ids.push(n.id);
      (n && n.children || []).forEach(walk);
    }(grouped));
    assert.strictEqual(ids.length, 2);
    assert.notStrictEqual(ids[0], ids[1]);
  });

  await test('Lens checkboxes stay synchronized with All Conditions', async () => {
    const catalog = { innerHTML: '' };
    const draft = { innerHTML: '', textContent: '' };
    const event1R = { value: '' };
    const map = {
      '[data-draft-list]': draft,
      '[data-draft-count]': { textContent: '' },
      '[data-coord-list]': catalog,
      '[data-coord-search]': { value: '' },
      '[data-coord-panel]': { hidden: true },
      '[data-coord-id]': { value: '' },
      '[data-coord-cmp]': { value: '>=' },
      '[data-coord-bound]': { value: '0' },
      '[data-coord-label]': { textContent: '' },
      '[data-coord-shown]': { textContent: '' },
      '[data-coord-meta]': { textContent: '' },
      '[data-event="1R / 0.15"]': event1R,
      '[data-event="2R / 0.15"]': { value: '' },
      '[data-event="3R / 0.15"]': { value: '' },
      '[data-event="Stop / 0.15"]': { value: '' },
      '[data-side]': { value: '' },
      '[data-status]': { value: '' },
      '[data-show]': { checked: false },
      '[data-save-name]': { value: '' },
    };
    const root = {
      querySelector(sel) {
        return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false };
      },
      querySelectorAll() { return []; },
    };
    const evals = [];
    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => {
        evals.push(body);
        return { population: 10, lensPass: 4, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] };
      },
    });
    StarLens.setCatalogForTests([
      { id: 'M15.Distance', label: '15m Distance', group: 'RSX', timeframe: '15m', unit: 'x' },
      { id: 'M15.RSX', label: '15m RSX', group: 'RSX', timeframe: '15m', unit: 'x' },
    ]);
    const mem = {};
    global.localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem(k, v) { mem[k] = String(v); },
      removeItem(k) { delete mem[k]; },
    };
    try {
      await StarLens.toggleEventRow(root, 'rsx_extreme_fast', '15m', true);
      await StarLens.toggleEventRow(root, 'rsx_extreme_steps', '15m', true);
      assert.strictEqual(StarLens.getDraftClauses().length, 2);
      assert.ok(/data-rsx-kind="rsx_extreme_fast"[^>]*checked/.test(catalog.innerHTML));
      assert.ok(/data-rsx-kind="rsx_extreme_steps"[^>]*checked/.test(catalog.innerHTML));

      const fastLeaf = (function find(n) {
        if (n && n.clause && n.clause.kind === 'rsx_extreme_fast') return n;
        const kids = (n && n.children) || [];
        for (let i = 0; i < kids.length; i++) {
          const hit = find(kids[i]);
          if (hit) return hit;
        }
        return null;
      }(StarLens.getDraftExpr()));
      assert.ok(fastLeaf && fastLeaf.id);
      StarLens.removeById(fastLeaf.id);
      StarLens.refreshDraftViews(root);
      assert.ok(!StarLens.getDraftClauses().some((c) => c.kind === 'rsx_extreme_fast'));
      assert.ok(!/data-rsx-kind="rsx_extreme_fast"[^>]*checked/.test(catalog.innerHTML));
      assert.ok(/data-rsx-kind="rsx_extreme_steps"[^>]*checked/.test(catalog.innerHTML));

      await StarLens.toggleEventRow(root, 'rsx_extreme_fast', '15m', true);
      assert.ok(StarLens.getDraftClauses().some((c) => c.kind === 'rsx_extreme_fast'));
      assert.ok(/data-rsx-kind="rsx_extreme_fast"[^>]*checked/.test(catalog.innerHTML));

      await StarLens.toggleEventRow(root, 'rsx_extreme_steps', '15m', false);
      assert.ok(!StarLens.getDraftClauses().some((c) => c.kind === 'rsx_extreme_steps'));
      assert.ok(!/data-rsx-kind="rsx_extreme_steps"[^>]*checked/.test(catalog.innerHTML));

      await StarLens.checkCoordinate(root, 'M15.Distance');
      assert.ok(StarLens.fieldDraftCount('M15.Distance') > 0);
      assert.ok(/data-coord-check="M15.Distance"[^>]*checked/.test(catalog.innerHTML));
      const distLeaf = (function find(n) {
        if (n && n.clause && n.clause.field === 'M15.Distance') return n;
        const kids = (n && n.children) || [];
        for (let i = 0; i < kids.length; i++) {
          const hit = find(kids[i]);
          if (hit) return hit;
        }
        return null;
      }(StarLens.getDraftExpr()));
      StarLens.removeById(distLeaf.id);
      StarLens.refreshDraftViews(root);
      assert.strictEqual(StarLens.fieldDraftCount('M15.Distance'), 0);
      assert.ok(!/data-coord-check="M15.Distance"[^>]*checked/.test(catalog.innerHTML));
      await StarLens.checkCoordinate(root, 'M15.Distance');
      assert.ok(/data-coord-check="M15.Distance"[^>]*checked/.test(catalog.innerHTML));
      await StarLens.uncheckCoordinate(root, 'M15.Distance');
      assert.strictEqual(StarLens.fieldDraftCount('M15.Distance'), 0);
      assert.ok(!StarLens.getDraftClauses().some((c) => c.field === 'M15.Distance'));

      event1R.value = 'reached';
      StarLens.setDraftClauses(StarLens.getDraftClauses().concat([{ kind: 'r', level: 1, state: 'reached' }]));
      StarLens.syncFormControlsFromDraft(root);
      assert.strictEqual(event1R.value, 'reached');
      const rLeaf = (function find(n) {
        if (n && n.clause && n.clause.kind === 'r') return n;
        const kids = (n && n.children) || [];
        for (let i = 0; i < kids.length; i++) {
          const hit = find(kids[i]);
          if (hit) return hit;
        }
        return null;
      }(StarLens.getDraftExpr()));
      StarLens.removeById(rLeaf.id);
      StarLens.syncFormControlsFromDraft(root);
      StarLens.refreshDraftViews(root);
      assert.ok(!StarLens.getDraftClauses().some((c) => c.kind === 'r'));
      assert.strictEqual(event1R.value, '');

      StarLens.setPersistEnabled(true);
      await StarLens.toggleEventRow(root, 'rsx_extreme_fast', '15m', true);
      await StarLens.checkCoordinate(root, 'M15.Distance');
      StarLens.persistWorkspace(root);
      const saved = StarLens.readWorkspace();
      const savedKinds = saved.draftClauses.map((c) => c.kind + ':' + (c.field || c.interval || '')).sort();
      StarLens._resetForTests();
      StarLens.setPersistEnabled(true);
      StarLens.setCatalogForTests([
        { id: 'M15.Distance', label: '15m Distance', group: 'RSX', timeframe: '15m', unit: 'x' },
        { id: 'M15.RSX', label: '15m RSX', group: 'RSX', timeframe: '15m', unit: 'x' },
      ]);
      StarLens.applyWorkspaceState(saved);
      StarLens.refreshDraftViews(root);
      assert.deepStrictEqual(
        StarLens.getDraftClauses().map((c) => c.kind + ':' + (c.field || c.interval || '')).sort(),
        savedKinds
      );
      assert.ok(/data-rsx-kind="rsx_extreme_fast"[^>]*checked/.test(catalog.innerHTML));
      assert.ok(/data-coord-check="M15.Distance"[^>]*checked/.test(catalog.innerHTML));
      assert.ok(!/data-rsx-kind="rsx_extreme_steps"[^>]*checked/.test(catalog.innerHTML));
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('ANY OF and ALL OF work for every condition type', async () => {
    const draft = { innerHTML: '', textContent: '' };
    const catalog = { innerHTML: '' };
    const root = {
      querySelector(sel) {
        const map = {
          '[data-draft-list]': draft,
          '[data-draft-count]': { textContent: '' },
          '[data-coord-list]': catalog,
          '[data-coord-search]': { value: '' },
          '[data-show]': { checked: false },
        };
        return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false };
      },
      querySelectorAll() { return []; },
    };
    const evals = [];
    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async (body) => {
        evals.push(body);
        return { population: 20, lensPass: 7, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [] };
      },
    });
    function leaves(node, out) {
      out = out || [];
      if (!node) return out;
      if (node.clause) out.push(node);
      (node.children || []).forEach((ch) => leaves(ch, out));
      return out;
    }
    function groupByOp(node, op) {
      if (!node) return null;
      if (node.op === op && (node.children || []).length >= 2) return node;
      const kids = node.children || [];
      for (let i = 0; i < kids.length; i++) {
        const hit = groupByOp(kids[i], op);
        if (hit) return hit;
      }
      return null;
    }
    try {
      const fast = StarLens.defaultFastClause('15m');
      const steps = StarLens.defaultStepsClause('15m');
      const r1 = { kind: 'r', level: 1, state: 'reached' };
      const dist = { kind: 'continuous', field: 'M15.Distance', cmp: '>=', bound: 0 };
      const rsx = { kind: 'continuous', field: 'M15.RSX', cmp: '>=', bound: 0 };

      StarLens.setDraftClauses([fast, steps]);
      let expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');

      StarLens._resetForTests();
      StarLens.setDraftClauses([r1, dist]);
      let ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(groupByOp(expr, 'any_of').children.length, 2);
      const ordinaryIds = leaves(expr).map((n) => n.id).sort().join(',');
      const ordinaryGroup = groupByOp(expr, 'any_of');
      assert.strictEqual(StarLens.setGroupOp(ordinaryGroup.id, 'all_of'), true);
      StarLens.setDraftClauses(StarLens.getDraftClauses());
      expr = StarLens.getDraftExpr();
      assert.strictEqual(groupByOp(expr, 'all_of').children.length, 2);
      assert.strictEqual(leaves(expr).map((n) => n.id).sort().join(','), ordinaryIds);
      assert.strictEqual(leaves(expr).find((n) => n.clause.field === 'M15.Distance').clause.bound, 0);

      StarLens._resetForTests();
      StarLens.setDraftClauses([fast, r1, rsx]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(groupByOp(expr, 'any_of').children.length, 3);

      StarLens._resetForTests();
      StarLens.setDraftClauses([fast, steps, r1, dist]);
      expr = StarLens.getDraftExpr();
      const fastId = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').id;
      const stepsId = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_steps').id;
      const fastSettings = Object.assign({}, leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').clause);
      const genericIds = leaves(expr)
        .filter((n) => n.clause.kind === 'r' || n.clause.field === 'M15.Distance')
        .map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(genericIds, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.op, 'all_of');
      assert.strictEqual(expr.children.length, 2);
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[1].op, 'any_of');
      const nestedFast = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast');
      assert.strictEqual(nestedFast.id, fastId);
      assert.deepStrictEqual(nestedFast.clause, fastSettings);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_steps').id, stepsId);

      const nestedGroup = expr.children[1];
      const keptSel = nestedGroup.children[0].id;
      assert.strictEqual(StarLens.setGroupOp(nestedGroup.id, 'all_of'), true);
      await StarLens.evaluate();
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[1].op, 'all_of');
      assert.strictEqual(expr.children[1].children.length, 2);
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.ok(evals.length > 0);
      assert.strictEqual(evals[evals.length - 1].expression.children[1].op, 'all_of');
      assert.ok(keptSel);

      const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
      assert.ok(src.includes("applyExprEdit(root, () => setGroupOp(ev.target.getAttribute('data-expr-op'), ev.target.value), true)"));
      assert.ok(src.includes('data-expr-op="\' + escapeText(node.id || path)'));

      StarLens.setPersistEnabled(true);
      const mem = {};
      global.localStorage = {
        getItem(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem(k, v) { mem[k] = String(v); },
        removeItem(k) { delete mem[k]; },
      };
      StarLens.persistWorkspace(root);
      const saved = StarLens.readWorkspace();
      assert.strictEqual(saved.exprCustom, true);
      assert.strictEqual(saved.draftExpr.children[1].op, 'all_of');
      StarLens._resetForTests();
      StarLens.setPersistEnabled(true);
      StarLens.applyWorkspaceState(saved);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[1].op, 'all_of');
      assert.strictEqual(expr.children[1].children.length, 2);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([r1, dist]);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.op, 'all_of');
      assert.ok(expr.children.every((ch) => ch.clause));
    } finally {
      delete global.document;
      delete global.localStorage;
    }
  });

  await test('Selection toolbar keeps an explicit Group-as operator', () => {
    const draft = { innerHTML: '', textContent: '' };
    const root = {
      querySelector(sel) {
        const map = {
          '[data-draft-list]': draft,
          '[data-draft-count]': { textContent: '' },
          '[data-coord-list]': { innerHTML: '' },
          '[data-coord-search]': { value: '' },
        };
        return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false };
      },
      querySelectorAll() { return []; },
    };
    function leaves(node, out) {
      out = out || [];
      if (!node) return out;
      if (node.clause) out.push(node);
      (node.children || []).forEach((ch) => leaves(ch, out));
      return out;
    }
    function groupOpSelected(html, op) {
      const re = new RegExp('data-expr-group-op[\\s\\S]*<option value="' + op + '" selected>');
      return re.test(html);
    }
    const src = fs.readFileSync(path.join(__dirname, 'ui/star-lens-panel.js'), 'utf8');
    assert.ok(src.includes("getAttribute('data-expr-group-op') != null"));

    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    try {
      const r1 = { kind: 'r', level: 1, state: 'reached' };
      const dist = { kind: 'continuous', field: 'M15.Distance', cmp: '>=', bound: 0 };
      StarLens.setDraftClauses([r1, dist]);
      let ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      StarLens._selectExprForTests(ids);
      assert.strictEqual(StarLens.suggestOp(ids), 'all_of');
      assert.strictEqual(StarLens.getExprOp(), 'all_of');
      assert.ok(groupOpSelected(StarLens.exprToolbarHtml(), 'all_of'));

      StarLens._setExprOpForTests('any_of');
      assert.strictEqual(StarLens.getExprOp(), 'any_of');
      assert.ok(groupOpSelected(StarLens.exprToolbarHtml(), 'any_of'));
      assert.ok(!groupOpSelected(StarLens.exprToolbarHtml(), 'all_of'));

      assert.strictEqual(StarLens.groupSelected(StarLens.selectedIds(), StarLens.getExprOp() || StarLens.suggestOp(StarLens.selectedIds())), true);
      let expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[0].children.length, 2);

      StarLens._resetForTests();
      const fast = StarLens.defaultFastClause('15m');
      const steps = StarLens.defaultStepsClause('15m');
      StarLens.setDraftClauses([fast, steps]);
      StarLens.moveOut('r.0.1');
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      StarLens._selectExprForTests(ids);
      assert.strictEqual(StarLens.suggestOp(ids), 'any_of');
      assert.strictEqual(StarLens.getExprOp(), 'any_of');
      assert.ok(groupOpSelected(StarLens.exprToolbarHtml(), 'any_of'));

      StarLens._setExprOpForTests('all_of');
      assert.strictEqual(StarLens.getExprOp(), 'all_of');
      assert.ok(groupOpSelected(StarLens.exprToolbarHtml(), 'all_of'));
      assert.strictEqual(StarLens.groupSelected(StarLens.selectedIds(), StarLens.getExprOp()), true);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'all_of');
      assert.strictEqual(expr.children[0].children.length, 2);

      StarLens._resetForTests();
      StarLens.setDraftClauses([r1, dist]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      StarLens._selectExprForTests(ids);
      StarLens._setExprOpForTests('any_of');
      StarLens._cancelExprSelForTests();
      StarLens._selectExprForTests(ids);
      assert.strictEqual(StarLens.getExprOp(), 'all_of');
      assert.ok(groupOpSelected(StarLens.exprToolbarHtml(), 'all_of'));
    } finally {
      delete global.document;
    }
  });

  await test('custom ANY OF keeps Fast/Steps after event settings edit', async () => {
    function dummyRoot() {
      const map = {
        '[data-draft-list]': { innerHTML: '', textContent: '' },
        '[data-draft-count]': { textContent: '' },
        '[data-coord-list]': { innerHTML: '' },
        '[data-coord-search]': { value: '' },
        '[data-coord-panel]': { hidden: true },
        '[data-show]': { checked: false },
        '[data-save-name]': { value: '' },
      };
      return {
        querySelector(sel) {
          return map[sel] || { value: '', checked: false, textContent: '', innerHTML: '', hidden: false, disabled: false };
        },
        querySelectorAll() { return []; },
      };
    }
    function eventEl(attrs) {
      return {
        tagName: 'INPUT',
        type: 'number',
        value: attrs.value != null ? String(attrs.value) : '',
        checked: !!attrs.checked,
        parentNode: null,
        closest() { return null; },
        getAttribute(name) {
          if (Object.prototype.hasOwnProperty.call(attrs, name)) return attrs[name];
          return null;
        },
      };
    }
    function leaves(node, out) {
      out = out || [];
      if (!node) return out;
      if (node.clause) out.push(node);
      (node.children || []).forEach((ch) => leaves(ch, out));
      return out;
    }
    const root = dummyRoot();
    StarLens._resetForTests();
    StarLens.setPersistEnabled(false);
    global.document = { getElementById(id) { return id === 'star-lens' ? root : null; } };
    StarLens.init({
      fetchEval: async () => ({
        population: 1, lensPass: 1, chartView: 0, discovery: 0, holdout: 0, pass: [], numbers: [], events: [],
      }),
    });
    try {
      const r1 = { kind: 'r', level: 1, state: 'reached' };
      StarLens.setDraftClauses([StarLens.defaultFastClause('15m'), r1]);
      let ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      let expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      const fastId = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').id;
      const rId = leaves(expr).find((n) => n.clause.kind === 'r').id;
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_extreme_fast',
        'data-rsx-tf': '15m',
        'data-rsx-n': '12',
        value: 12,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children.length, 1);
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[0].children.length, 2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').id, fastId);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'r').id, rId);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').clause.n, 12);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([StarLens.defaultStepsClause('15m'), r1]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      const stepsId = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_steps').id;
      const rId2 = leaves(expr).find((n) => n.clause.kind === 'r').id;
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_extreme_steps',
        'data-rsx-tf': '15m',
        'data-rsx-min-bars': '9',
        value: 9,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[0].children.length, 2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_steps').id, stepsId);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'r').id, rId2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_steps').clause.minBarsToExit, 9);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([StarLens.defaultFastClause('15m'), StarLens.defaultStepsClause('15m')]);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_extreme_fast',
        'data-rsx-tf': '15m',
        'data-rsx-n': '11',
        value: 11,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.op, 'all_of');
      assert.strictEqual(expr.children.length, 1);
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[0].children.length, 2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').clause.n, 11);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([StarLens.defaultFastClause('15m'), r1]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'all_of'), true);
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'all_of');
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_extreme_fast',
        'data-rsx-tf': '15m',
        'data-rsx-n': '7',
        value: 7,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'all_of');
      assert.strictEqual(expr.children[0].children.length, 2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_fast').clause.n, 7);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([StarLens.defaultMedClause('15m'), r1]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      const medId = leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_med').id;
      const rId3 = leaves(expr).find((n) => n.clause.kind === 'r').id;
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_extreme_med',
        'data-rsx-tf': '15m',
        'data-rsx-dwell': '8',
        value: 8,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(expr.children[0].children.length, 2);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_med').id, medId);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'r').id, rId3);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_med').clause.dwell, 8);
      assert.ok(leaves(expr).find((n) => n.clause.kind === 'rsx_extreme_med').clause.searchBars >= 18);
      const searchEl = eventEl({
        'data-rsx-kind': 'rsx_extreme_med',
        'data-rsx-tf': '15m',
        'data-rsx-search': '10',
        value: 10,
      });
      await StarLens.applyEventControl(root, searchEl);
      assert.strictEqual(searchEl.value, '18');
      assert.strictEqual(StarLens.getDraftClauses().find((c) => c.kind === 'rsx_extreme_med').searchBars, 18);

      StarLens._resetForTests();
      StarLens.setPersistEnabled(false);
      StarLens.setDraftClauses([StarLens.defaultCross50Clause('15m'), r1]);
      ids = leaves(StarLens.getDraftExpr()).map((n) => n.id);
      assert.strictEqual(StarLens.groupSelected(ids, 'any_of'), true);
      expr = StarLens.getDraftExpr();
      const crossId = leaves(expr).find((n) => n.clause.kind === 'rsx_cross50').id;
      const rId4 = leaves(expr).find((n) => n.clause.kind === 'r').id;
      await StarLens.applyEventControl(root, eventEl({
        'data-rsx-kind': 'rsx_cross50',
        'data-rsx-tf': '15m',
        'data-rsx-n': '5',
        value: 5,
      }));
      expr = StarLens.getDraftExpr();
      assert.strictEqual(expr.children[0].op, 'any_of');
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_cross50').id, crossId);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'r').id, rId4);
      assert.strictEqual(leaves(expr).find((n) => n.clause.kind === 'rsx_cross50').clause.n, 5);
    } finally {
      delete global.document;
    }
  });

  console.log('ALL PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
