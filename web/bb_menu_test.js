'use strict';

const assert = require('assert');
const BBPrefs = require('./ui/bb-prefs.js');

const pref = BBPrefs.defaults('primary');
assert.strictEqual(BBPrefs.visibleOnChart(pref, '15m'), false);
pref.enabled = true;
assert.strictEqual(BBPrefs.visibleOnChart(pref, '15m'), true);
pref.visibility.minutes.on = false;
assert.strictEqual(BBPrefs.visibleOnChart(pref, '15m'), false);
assert.strictEqual(BBPrefs.visibleOnChart(pref, '1h'), true);
pref.visibility.minutes.on = true;
pref.visibility.minutes.max = 5;
assert.strictEqual(BBPrefs.visibleOnChart(pref, '15m'), false);
const html = require('fs').readFileSync(require('path').join(__dirname, 'index.html'), 'utf8');
const ctrl = require('fs').readFileSync(require('path').join(__dirname, 'ui/bb-controller.js'), 'utf8');
assert.ok(html.includes('>Bollinger</h2>'), 'centered title text');
assert.ok(!html.includes('id="bb-settings" class="indicator-settings-menu" hidden>\n    <div class="indicator-settings-menu__drag-handle"'), 'no grip above the title');
assert.ok(html.includes('#bb-settings .bb-title { margin: 0; padding: 0; width: 100%; text-align: center;'), 'title is centered');
assert.ok(html.includes('#bb-settings .bb-tabs button { flex: 1;'), 'tabs share the width');
assert.ok(ctrl.includes('⚙️'), 'gear matches the other labels');
assert.ok(ctrl.includes('fromLegend && !root.hidden'), 'legend gear toggles closed');
assert.ok(ctrl.includes('ev.stopPropagation()'), 'gear click does not reach the chart');
console.log('OK bb menu prefs');
