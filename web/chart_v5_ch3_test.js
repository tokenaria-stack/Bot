/**
 * LWC-V5 Chapter 3 — pane routing contracts (no live LWC).
 * Run: node web/chart_v5_ch3_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { DDRFactory } = require('./series-factory.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const factorySrc = fs.readFileSync(path.join(__dirname, 'series-factory.js'), 'utf8');

test('overlays attach native panes, not shared chart', () => {
  assert.ok(core.includes('WozduhExtremeBands.attach(panes.wozduh, chart)'));
  assert.ok(core.includes('WozduhCrossovers.attach(panes.wozduh, chart)'));
  assert.ok(core.includes('RsxScaleLines.attach(panes.rsx, chart)'));
  assert.ok(core.includes('TimelineDecoration.attach(chart)'));
  const remount = core.slice(core.indexOf('remountWozduhCrossovers(context)'), core.indexOf('applyFullData'));
  assert.ok(remount.includes('panes?.wozduh'));
  assert.ok(remount.includes('WozduhCrossovers.attach(wozPane'));
});

test('boot DDR hostMap uses getPane + one chart', () => {
  const fn = boot.slice(boot.indexOf('async function mountDDRLiveCutover'), boot.indexOf('function liveTfIntervalSec'));
  assert.ok(fn.includes("getPane('live', 'rsx')"));
  assert.ok(fn.includes("getPane('live', 'wozduh')"));
  assert.ok(fn.includes('pane: rsxPane'));
  assert.ok(fn.includes('pane: wozPane'));
  assert.ok(!fn.includes("getChart('live', 'rsx')"));
});

test('ChannelSeries mount passes pane.paneIndex to addCustomSeries', () => {
  assert.ok(factorySrc.includes('_addCustomSeries'));
  assert.ok(factorySrc.includes('pane.paneIndex()'));
  let idxSeen = null;
  const chart = {
    addCustomSeries(_impl, _opts, idx) {
      idxSeen = idx;
      return {
        setData() {},
        applyOptions() {},
        priceScale() { return { applyOptions() {} }; },
      };
    },
  };
  const pane = {
    paneIndex() { return 1; },
    addSeries() {
      return { setData() {}, applyOptions() {}, priceScale() { return { applyOptions() {} }; } };
    },
  };
  const factory = new DDRFactory();
  factory.buildPanes(
    { wozduh: { chart, pane } },
    {
      pane_osc: [{
        id: 'woz_vol_rsi_ema5_chan',
        hostId: 'wozduh',
        kind: 'channel',
        dataMode: 'compose',
        renderOptions: {
          scaleContribution: { type: 'ignore' },
          plots: { upper: 'u', mid: 'm', lower: 'l' },
        },
      }],
    },
  );
  assert.strictEqual(idxSeen, 1);
  assert.strictEqual(factory.seriesMap.get('woz_vol_rsi_ema5_chan').hostId, 'wozduh');
  assert.strictEqual(factory.seriesMap.get('woz_vol_rsi_ema5_chan').kind, 'channel');
});

test('line series mount on pane.addSeries when pane present', () => {
  const paneCalls = [];
  const chartCalls = [];
  const chart = {
    addLineSeries() { chartCalls.push('line'); return { setData() {}, applyOptions() {}, priceScale() { return { applyOptions() {} }; } }; },
  };
  const pane = {
    paneIndex() { return 1; },
    addLineSeries(opts) {
      paneCalls.push(opts);
      return { setData() {}, applyOptions() {}, priceScale() { return { applyOptions() {} }; } };
    },
  };
  const factory = new DDRFactory();
  factory.buildPanes(
    { wozduh: { chart, pane } },
    { pane_osc: [{ id: 'woz_vol_rsi_ema5', hostId: 'wozduh', kind: 'line', renderOptions: { color: 'aqua' } }] },
  );
  assert.strictEqual(paneCalls.length, 1);
  assert.strictEqual(chartCalls.length, 0);
});

test('getChart shim remains; getPane is the series owner', () => {
  assert.ok(core.includes('TEMP shim'));
  assert.ok(core.includes('void hostId'));
  assert.ok(core.includes('getPane(context, hostId)'));
});

test('ScaleController register binds native panes, not chart.priceScale only', () => {
  assert.ok(core.includes('pane: panes.price'));
  assert.ok(core.includes('pane: panes.wozduh'));
  assert.ok(core.includes('pane: panes.rsx'));
});

test('native scale chrome uses pane getHeight, not wrap rectangles', () => {
  const sc = fs.readFileSync(path.join(__dirname, 'ui/scale-controller.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
  assert.ok(sc.includes('layoutNativeControls'));
  assert.ok(sc.includes('computeScaleControlTops'));
  assert.ok(sc.includes("getPane(ctx, id)"));
  assert.ok(css.includes('.charts-stack[data-lwc-panes="1"] .scale-controls'));
  assert.ok(core.includes('ScaleController.layoutNativeControls'));
  assert.ok(sc.includes("chart-legend[data-pane]"));
  const legend = fs.readFileSync(path.join(__dirname, 'ui/legend-renderer.js'), 'utf8');
  assert.ok(legend.includes('settings-toggle-btn'));
  assert.ok(legend.includes('toggleClass(paneId)'));
  assert.ok(legend.includes('layoutNativeControls'));
});

console.log('all chart_v5_ch3 tests passed');
