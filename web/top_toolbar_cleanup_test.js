'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

const html = read('index.html');
const toolbar = read('ui/toolbar-controller.js');
const tf = read('ui/timeframe-controller.js');
const css = read('style.css');
const header = html.split('<header')[1].split('</header>')[0];
const drawingRail = html.includes('id="drawing-toolbar"')
  ? html.split('id="drawing-toolbar"')[1].split('</nav>')[0]
  : '';

assert.strictEqual((header.match(/class="toolbar"/g) || []).length, 1);
assert.ok(!header.includes('command-bar'));
assert.ok(!html.includes('id="ui-threshold-long"'));
assert.ok(!html.includes('id="ui-threshold-short"'));
assert.ok(!html.includes('id="matrix-open-btn"'));
assert.ok(!html.includes('id="btn-risk-menu"'));
assert.ok(!html.includes('id="risk-settings-menu"'));
assert.ok(!html.includes('id="regime"'));
assert.ok(!html.includes('id="timeframe-label"'));
assert.ok(!html.includes('score-block'));
assert.ok(html.includes('data-tab="tab-live"'));
assert.ok(html.includes('id="symbol"'));
assert.ok(html.includes('id="tf-bar"'));
assert.ok(html.includes('id="price-style-bar"'));
assert.ok(html.includes('id="btn-ind-menu"'));
assert.ok(html.includes('id="ind-menu"'));
assert.ok(html.includes('id="sandbox-badge"'));
assert.ok(header.indexOf('tab-live') < header.indexOf('id="symbol"'));
assert.ok(header.indexOf('id="symbol"') < header.indexOf('id="tf-bar"'));
assert.ok(header.indexOf('id="tf-bar"') < header.indexOf('id="price-style-bar"'));
assert.ok(header.indexOf('id="price-style-bar"') < header.indexOf('id="btn-ind-menu"'));

// Chapter 1 UI follow-up: Ruler/Trend live in left vertical rail, not top toolbar.
assert.ok(!header.includes('id="ruler-btn"'), 'ruler must leave top toolbar');
assert.ok(!header.includes('id="trendline-btn"'), 'trendline must leave top toolbar');
assert.ok(html.includes('id="drawing-toolbar"'));
assert.ok(drawingRail.includes('id="trendline-btn"'));
assert.ok(drawingRail.includes('id="ruler-btn"'));
assert.ok(drawingRail.indexOf('id="trendline-btn"') < drawingRail.indexOf('id="ruler-btn"'));
assert.ok(drawingRail.includes('<line '), 'trend icon must be a line segment');
assert.ok(!/L10 10L14 14L20 6/.test(drawingRail), 'no zigzag/lightning trend icon');
assert.ok(css.includes('.drawing-toolbar'));
assert.ok(css.includes('--drawing-toolbar-width'));
assert.ok(css.includes('padding-left: var(--drawing-toolbar-width'));
assert.ok(toolbar.includes('setTrendlineActive'));
assert.ok(toolbar.includes('aria-pressed'));
assert.ok(!toolbar.includes('volatilityRegime'));
assert.ok(!toolbar.includes('timeframe-label'));
assert.ok(!tf.includes('timeframe-label'));
assert.ok(html.includes('flex-wrap: nowrap'));
assert.ok(html.includes('id="toolbar-scroll"'));
assert.ok(html.includes('overflow-x: auto'));
assert.ok(header.indexOf('id="toolbar-scroll"') < header.indexOf('id="tf-bar"'));
assert.ok(header.indexOf('</div>') && header.includes('id="sandbox-badge"'));
assert.ok(header.indexOf('id="toolbar-scroll"') < header.indexOf('id="sandbox-badge"'));
assert.ok(!html.includes('id="tf-current-btn">1m ▾'));
assert.ok(html.includes('class="toolbar-caret"'));
assert.ok(!tf.includes('textContent = `${tfLabel(activeTf)} ▾`'));
assert.ok(tf.includes('pinDropdownToTrigger'));
assert.ok(html.includes('scrollbar-width: none'));
assert.ok(html.includes('.toolbar-scroll::-webkit-scrollbar'));
assert.ok(html.includes('width: 16px'));
assert.ok(html.includes('height: 28px'));

console.log('top_toolbar_cleanup_test: ALL PASS');
