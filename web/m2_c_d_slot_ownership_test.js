'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}

function test(name, fn) {
  fn();
  console.log('ok', name);
}

test('M2-C: extra delta ticks the slot factory, not window.DDRFactory', () => {
  const src = read('chart-compositor.js');
  assert.ok(src.includes('factory.updateTick(tick.time, tick.plots)'));
  assert.ok(!src.includes('window.DDRFactory.updateTick'));
});

test('M2-C: chrome disposeHost exists and membership uses it', () => {
  assert.ok(read('wozduh-extreme-bands.js').includes('function disposeHost'));
  assert.ok(read('wozduh-crossovers.js').includes('function disposeHost'));
  assert.ok(read('rsx-scale-lines.js').includes('function disposeHost'));
  assert.ok(read('ui/timeline-decoration.js').includes('function disposeHost'));
  const fn = read('chart-core.js').slice(
    read('chart-core.js').indexOf('applyNativePaneMembership(context'),
    read('chart-core.js').indexOf('remountWozduhCrossovers(context)'),
  );
  assert.ok(fn.includes('disposeHost'));
  assert.ok(!fn.includes('WozduhExtremeBands.dispose()'));
  assert.ok(!fn.includes('WozduhCrossovers.dispose()'));
  assert.ok(!fn.includes('RsxScaleLines.dispose()'));
});

test('M2-C: dropPlotsNotIn is union of factories on the same store', () => {
  const boot = read('boot.js');
  assert.ok(boot.includes('unionRequestedPlotIdsForStore'));
  const core = read('chart-core.js');
  assert.ok(core.includes('function unionRequestedPlotIdsForStore'));
  assert.ok(core.includes('onSubscriptionChange: () => {'));
});

test('M2-D: extra Ind menu and per-slot PaneLayout', () => {
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes('data-slot-ind'));
  assert.ok(ws.includes('function mountSlotPaneChrome'));
  assert.ok(ws.includes("lsKey: 'dashboard_pane_layout_'"));
  assert.ok(ws.includes('paneLayoutFor'));
});

test('M2-D: legend eye uses that slot PaneLayout', () => {
  const legend = read('ui/legend-renderer.js');
  assert.ok(legend.includes('function paneLayoutFor'));
  assert.ok(legend.includes("querySelectorAll('.chart-legend[data-pane][data-context]')"));
});

test('M2-D: extra Wozduh prefs key is not the live key', () => {
  const src = read('ui/settings-renderer.js');
  assert.ok(src.includes('function mountSlotFromManifest'));
  assert.ok(src.includes('PREFS_LIVE_KEY}_${slotId}'));
  assert.ok(src.includes('menu._ddrFactory'));
});

test('M2-D: extra RSX vis checkboxes are not RsxController live fields', () => {
  const ws = read('ui/workspace.js');
  assert.ok(ws.includes('slot-rsx-vis-chk'));
  assert.ok(!ws.includes('class="rsx-vis-chk"'));
  assert.ok(read('chart-compositor.js').includes('Workspace.rsxVisibilityFor'));
});

console.log('m2_c_d_slot_ownership_test ok');
