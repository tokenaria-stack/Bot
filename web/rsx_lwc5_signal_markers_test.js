'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const fn = core.slice(
  core.indexOf('applyLiveAnnotationLayer(storeData, opts)'),
  core.indexOf('onWozduhClick(fn)'),
);

assert.ok(core.includes('function seriesMarkerSink'), 'LWC 5 marker plugin adapter');
assert.ok(core.includes('createSeriesMarkers'));
assert.ok(fn.includes('seriesMarkerSink(series)'));
assert.ok(fn.includes('sink.setMarkers(markers)'));
assert.ok(!fn.includes("typeof series.setMarkers !== 'function'"),
  'must not early-return on missing ISeriesApi.setMarkers');
assert.ok(!fn.includes('series.setMarkers(markers)'));

console.log('ok rsx_lwc5_signal_markers_test');
