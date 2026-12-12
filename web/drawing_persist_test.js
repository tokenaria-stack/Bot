'use strict';

/**
 * Chapter 4 — drawing persistence + hide-all.
 * Run: node web/drawing_persist_test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const DrawingController = require('./ui/drawing-controller.js');

function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}`);
    throw err;
  }
}

function memStore() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

function roundtrip(store) {
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
}

test('round-trip trendline, fib, FRVP without vap', () => {
  const store = memStore();
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  const vis = DrawingController.applyVisibilityPreset(null, '15m', 'current');
  const t = DrawingController.create('primary', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [{ time: 100, price: 10 }, { time: 200, price: 20 }],
    visibility: vis,
  });
  const f = DrawingController.create('primary', {
    type: DrawingController.TYPE.FIB_RETRACEMENT,
    anchors: [{ time: 110, price: 11 }, { time: 210, price: 21 }],
  });
  DrawingController.updateStyle('primary', f, { reverse: true, extendRight: true });
  const p = DrawingController.create('primary', {
    type: DrawingController.TYPE.FIXED_RANGE_VOLUME_PROFILE,
    anchors: [{ time: 120, price: 99 }, { time: 220, price: 88 }],
  });
  DrawingController.updateStyle('primary', p, { rowSize: 48, vaPercent: 70 });
  DrawingController.setVap('primary', p, { status: 'ok', result: { pocPrice: 1 }, key: 'k' });
  const raw = JSON.parse(store.getItem(DrawingController.LS_KEY));
  assert.strictEqual(raw.version, 1);
  assert.ok(Array.isArray(raw.slots.primary.drawings));
  assert.strictEqual(raw.slots.primary.drawings.length, 3);
  raw.slots.primary.drawings.forEach((d) => {
    assert.ok(!Object.prototype.hasOwnProperty.call(d, 'vap'));
    assert.ok(!('logical' in d.anchors[0]));
  });
  const ids = raw.slots.primary.drawings.map((d) => d.id);
  roundtrip(store);
  const list = DrawingController.list('primary');
  assert.strictEqual(list.length, 3);
  assert.deepStrictEqual(list.map((d) => d.id), ids);
  const trend = DrawingController.get('primary', t);
  assert.strictEqual(trend.anchors[0].time, 100);
  assert.strictEqual(trend.anchors[1].price, 20);
  assert.strictEqual(DrawingController.isVisibleOnInterval(trend.visibility, '15m'), true);
  assert.strictEqual(DrawingController.isVisibleOnInterval(trend.visibility, '1h'), false);
  const fib = DrawingController.get('primary', f);
  assert.strictEqual(fib.style.reverse, true);
  assert.strictEqual(fib.style.extendRight, true);
  const frvp = DrawingController.get('primary', p);
  assert.strictEqual(frvp.anchors[0].price, 0);
  assert.strictEqual(frvp.style.rowSize, 48);
  assert.strictEqual(frvp.vap.status, 'idle');
});

test('hide-all is per slot and persists', () => {
  const store = memStore();
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  DrawingController.create('primary', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
  });
  assert.strictEqual(DrawingController.isHidden('primary'), false);
  assert.strictEqual(DrawingController.toggleHidden('primary'), true);
  assert.strictEqual(DrawingController.isHidden('slot-2'), false);
  roundtrip(store);
  assert.strictEqual(DrawingController.isHidden('primary'), true);
  assert.strictEqual(DrawingController.list('primary').length, 1);
  DrawingController.setHidden('primary', false);
  assert.strictEqual(JSON.parse(store.getItem(DrawingController.LS_KEY)).slots.primary.hidden, false);
});

test('extra slot drawings stay on that slot id', () => {
  const store = memStore();
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  DrawingController.create('slot-2', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [{ time: 5, price: 5 }, { time: 6, price: 6 }],
  });
  roundtrip(store);
  assert.strictEqual(DrawingController.list('primary').length, 0);
  assert.strictEqual(DrawingController.list('slot-2').length, 1);
  assert.strictEqual(DrawingController.list('slot-2')[0].anchors[0].time, 5);
});

function withChartSlot(symbols, fn) {
  const prev = global.ChartSlot;
  global.ChartSlot = {
    symbol(id) {
      const sid = this.resolveId(id);
      if (Object.prototype.hasOwnProperty.call(symbols, sid)) return symbols[sid];
      return symbols.primary || '';
    },
    resolveId(id) {
      if (id == null || id === '' || id === 'live') return 'primary';
      return String(id);
    },
  };
  try {
    fn();
  } finally {
    if (prev) global.ChartSlot = prev;
    else delete global.ChartSlot;
  }
}

test('missing drawOnAllCharts hydrates ON; persisted false stays OFF', () => {
  const store = memStore();
  store.setItem(DrawingController.LS_KEY, JSON.stringify({
    version: 1,
    slots: { primary: { hidden: false, drawings: [] } },
  }));
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  assert.strictEqual(DrawingController.isDrawOnAllCharts(), true);
  DrawingController.setDrawOnAllCharts(false);
  assert.strictEqual(JSON.parse(store.getItem(DrawingController.LS_KEY)).drawOnAllCharts, false);
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  assert.strictEqual(DrawingController.isDrawOnAllCharts(), false);
});

test('drawOnAllCharts shares primary geometry across same-symbol slots', () => {
  withChartSlot({ primary: 'BTCUSDT', 'slot-2': 'BTCUSDT' }, () => {
    const store = memStore();
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    assert.strictEqual(DrawingController.isDrawOnAllCharts(), true);
    const id = DrawingController.create('primary', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 8, price: 8 }, { time: 9, price: 9 }],
    });
    assert.strictEqual(DrawingController.sourceSlot('slot-2'), 'primary');
    assert.strictEqual(DrawingController.isSharedReadOnly('slot-2'), true);
    assert.strictEqual(DrawingController.isSharedReadOnly('primary'), false);
    assert.strictEqual(DrawingController.list('slot-2').length, 1);
    assert.strictEqual(DrawingController.list('slot-2')[0].id, id);
    DrawingController.setDrawOnAllCharts(false);
    assert.strictEqual(DrawingController.sourceSlot('slot-2'), 'slot-2');
    assert.strictEqual(DrawingController.isSharedReadOnly('slot-2'), false);
    assert.strictEqual(DrawingController.list('slot-2').length, 0);
    assert.strictEqual(JSON.parse(store.getItem(DrawingController.LS_KEY)).drawOnAllCharts, false);
    DrawingController.setDrawOnAllCharts(true);
  });
});

test('different-symbol extra keeps an independent bag while sync is on', () => {
  withChartSlot({ primary: 'BTCUSDT', 'slot-2': 'ETHUSDT' }, () => {
    const store = memStore();
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    const p = DrawingController.create('primary', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
    });
    const e = DrawingController.create('slot-2', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 3, price: 3 }, { time: 4, price: 4 }],
    });
    assert.strictEqual(DrawingController.sourceSlot('slot-2'), 'slot-2');
    assert.strictEqual(DrawingController.isSharedReadOnly('slot-2'), false);
    assert.strictEqual(DrawingController.list('primary')[0].id, p);
    assert.strictEqual(DrawingController.list('slot-2')[0].id, e);
  });
});

test('shared extra is read-only; local bag returns when sync turns off', () => {
  withChartSlot({ primary: 'BTCUSDT', 'slot-2': 'BTCUSDT' }, () => {
    const store = memStore();
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    DrawingController.setDrawOnAllCharts(false);
    const extraId = DrawingController.create('slot-2', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 50, price: 50 }, { time: 51, price: 51 }],
    });
    DrawingController.setDrawOnAllCharts(true);
    const primaryId = DrawingController.create('primary', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 8, price: 8 }, { time: 9, price: 9 }],
    });
    assert.strictEqual(DrawingController.list('slot-2')[0].id, primaryId);
    assert.strictEqual(DrawingController.create('slot-2', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 70, price: 70 }, { time: 71, price: 71 }],
    }), null);
    assert.strictEqual(DrawingController.remove('slot-2', primaryId), false);
    assert.strictEqual(DrawingController.updateStyle('slot-2', primaryId, { color: '#fff' }), false);
    assert.strictEqual(DrawingController.select('slot-2', primaryId), null);
    assert.strictEqual(
      DrawingController.onPointerDown('slot-2', 'price', { time: 8, price: 8 }, { drawingId: primaryId, mode: 'body' }),
      false,
    );
    assert.strictEqual(DrawingController.list('primary').length, 1);
    DrawingController.setHidden('slot-2', true);
    assert.strictEqual(DrawingController.isHidden('slot-2'), true);
    assert.strictEqual(DrawingController.isHidden('primary'), false);
    DrawingController.setDrawOnAllCharts(false);
    assert.strictEqual(DrawingController.list('slot-2').length, 1);
    assert.strictEqual(DrawingController.list('slot-2')[0].id, extraId);
    assert.strictEqual(DrawingController.list('slot-2')[0].anchors[0].time, 50);
  });
});

test('paint/hit hide path and toolbar button exist', () => {
  const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
  assert.ok(core.includes('DrawingController.isHidden(PRIMARY)'));
  assert.ok(core.includes('toggleHideDrawings'));
  assert.ok(core.includes('initPersistence()'));
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('id="hide-drawings-btn"'));
  assert.ok(html.includes('id="sync-drawings-btn"'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes('drawing-controller.js?v=1.7.0-obj-settings-1'));
  assert.ok(html.includes('toolbar-controller.js?v=4.8.0-ch5-sync-1'));
  assert.ok(html.includes('id="drawing-object-toolbar"'));
  assert.ok(!html.includes('drawing-object-toolbar indicator-settings-menu'));
  assert.ok(core.includes('appendLine(d.anchors[0], d.anchors[1], selected, false, d)'));
  assert.ok(core.includes('discardDrawingDialogs'));
  assert.ok(core.includes('paintSlotDrawings'));
  assert.ok(core.includes('toggleDrawOnAllCharts'));
  const toolbar = fs.readFileSync(path.join(__dirname, 'ui/toolbar-controller.js'), 'utf8');
  assert.ok(toolbar.includes('setHideDrawingsActive'));
  assert.ok(toolbar.includes('setDrawOnAllChartsActive'));
  assert.ok(toolbar.includes('ChartAdapter.toggleDrawOnAllCharts'));
});

test('trendline style persists; missing style hydrates theme default', () => {
  const store = memStore();
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  const id = DrawingController.create('primary', {
    type: DrawingController.TYPE.TRENDLINE,
    anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
  });
  const def = DrawingController.defaultTrendStyle();
  assert.strictEqual(DrawingController.get('primary', id).style.color, def.color);
  assert.strictEqual(DrawingController.get('primary', id).style.width, 2);
  assert.ok(DrawingController.updateStyle('primary', id, { color: '#ff0000', width: 3 }));
  const raw = JSON.parse(store.getItem(DrawingController.LS_KEY));
  assert.strictEqual(raw.version, 1);
  assert.strictEqual(raw.slots.primary.drawings[0].style.color, '#ff0000');
  delete raw.slots.primary.drawings[0].style;
  store.setItem(DrawingController.LS_KEY, JSON.stringify(raw));
  DrawingController._resetForTests();
  DrawingController.initPersistence({ storage: store });
  const hydrated = DrawingController.get('primary', id);
  assert.strictEqual(hydrated.style.color, def.color);
  assert.strictEqual(hydrated.style.width, 2);
});

test('trendline restoreAppearance discards draft; extra cannot style shared drawing', () => {
  withChartSlot({ primary: 'BTCUSDT', 'slot-2': 'BTCUSDT' }, () => {
    const store = memStore();
    DrawingController._resetForTests();
    DrawingController.initPersistence({ storage: store });
    const id = DrawingController.create('primary', {
      type: DrawingController.TYPE.TRENDLINE,
      anchors: [{ time: 1, price: 1 }, { time: 2, price: 2 }],
    });
    const snap = {
      style: DrawingController.cloneTrendStyle(DrawingController.get('primary', id).style),
      visibility: DrawingController.cloneVisibility(DrawingController.get('primary', id).visibility),
    };
    DrawingController.updateStyle('primary', id, { color: '#0000ff', width: 4 });
    const vis = DrawingController.cloneVisibility(DrawingController.get('primary', id).visibility);
    vis.minutes.enabled = false;
    DrawingController.updateVisibility('primary', id, vis);
    assert.ok(DrawingController.restoreAppearance('primary', id, snap));
    const back = DrawingController.get('primary', id);
    assert.strictEqual(back.style.color, snap.style.color);
    assert.strictEqual(back.visibility.minutes.enabled, true);
    assert.strictEqual(DrawingController.updateStyle('slot-2', id, { color: '#ffffff' }), false);
    assert.strictEqual(DrawingController.get('primary', id).style.color, snap.style.color);
    assert.ok(DrawingController.lastWritableSelection());
    assert.strictEqual(DrawingController.lastWritableSelection().drawingId, id);
  });
});

console.log('drawing_persist_test: ALL PASS');
