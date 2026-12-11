'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const core = fs.readFileSync(path.join(__dirname, 'chart-core.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const controller = fs.readFileSync(path.join(__dirname, 'ui/ma-controller.js'), 'utf8');

assert.ok(core.includes('LwcSeries.add'), 'MA series use the LWC 5 helper');
assert.ok(core.includes("LwcSeries.add(host, 'line', opts)"), 'line series is added on the price pane');
assert.ok(!core.includes("typeof chart.addLineSeries !== 'function') return false"), 'v4-only gate is gone');
assert.ok(core.includes('maPlotPoints'), 'points are ordered before setData');
assert.ok(controller.includes('API.fetchMA'), 'confirm path requests /api/ma');
assert.ok(controller.includes('prefs().save'), 'confirm persists the draft');
assert.ok(html.includes('Moving averages'), 'dialog title');
assert.ok(html.includes('data-ma-add="ema"') && html.includes('data-ma-add="sma"'), 'add actions');
assert.ok(html.includes('data-ma-ok') && html.includes('data-ma-cancel'), 'confirm and cancel');
assert.ok(html.includes('class="indicator-settings-menu"'), 'dialog uses the terminal menu skin');
console.log('OK ma render path');
