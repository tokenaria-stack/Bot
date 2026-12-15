'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const MAInteraction = require('./ui/ma-interaction.js');

function test(name, fn) {
  fn();
  console.log('OK', name);
}

function harness() {
  const paints = [];
  const saved = [];
  const timers = [];
  let now = 1;
  const session = MAInteraction.createMASession({
    paint(slot, pref) { paints.push({ slot, length: pref.lines[0] && pref.lines[0].length, enabled: pref.enabled }); },
    save(slot, pref) { saved.push({ slot, length: pref.lines[0] && pref.lines[0].length }); },
    schedule(run) { const id = now++; timers.push({ id, run }); return id; },
    cancelTimer(id) {
      const hit = timers.find((row) => row.id === id);
      if (hit) hit.dead = true;
    },
  });
  return {
    session, paints, saved,
    fire() {
      const live = timers.filter((row) => !row.dead && !row.ran);
      live.forEach((row) => { row.ran = true; row.run(); });
    },
  };
}

const base = { enabled: true, lines: [{ id: 'ma-1', type: 'ema', length: 9, enabled: true }] };

test('debounce applies once after rapid edits', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 20; });
  h.session.edit((draft) => { draft.lines[0].length = 21; });
  assert.strictEqual(h.paints.length, 0);
  h.fire();
  assert.strictEqual(h.paints.length, 1);
  assert.strictEqual(h.paints[0].length, 21);
  assert.strictEqual(h.saved.length, 0);
});

test('invalid length does not paint', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 0; });
  h.fire();
  assert.strictEqual(h.paints.length, 0);
  assert.strictEqual(h.session.confirm(), false);
});

test('confirm flushes and becomes the baseline', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 20; });
  assert.strictEqual(h.session.confirm(), true);
  assert.strictEqual(h.saved.at(-1).length, 20);
  assert.strictEqual(h.paints.at(-1).length, 20);
  h.fire();
  assert.strictEqual(h.paints.length, 1);
});

test('cancel drops a pending apply and restores', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 20; });
  h.fire();
  h.session.edit((draft) => { draft.lines[0].length = 30; });
  h.session.cancel();
  h.fire();
  assert.strictEqual(h.paints.at(-1).length, 9);
  assert.strictEqual(h.saved.length, 0);
});

test('outside click saves the latest draft and drops the pending timer', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 12; });
  h.session.edit((draft) => { draft.lines[0].length = 21; });
  assert.strictEqual(h.session.confirm(), true);
  h.fire();
  assert.strictEqual(h.saved.length, 1);
  assert.strictEqual(h.saved[0].length, 21);
  assert.strictEqual(h.paints.length, 1);
  assert.strictEqual(h.session.isOpen(), false);
});

test('invalid draft does not save, and cancel still restores', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 0; });
  assert.strictEqual(h.session.confirm(), false);
  assert.strictEqual(h.saved.length, 0);
  assert.strictEqual(h.session.isOpen(), true);
  h.session.cancel();
  h.fire();
  assert.strictEqual(h.paints.at(-1).length, 9);
  assert.strictEqual(h.saved.length, 0);
});

test('opening another chart restores the previous applied draft', () => {
  const h = harness();
  h.session.openSlot('primary', base);
  h.session.edit((draft) => { draft.lines[0].length = 40; });
  h.fire();
  const other = { enabled: true, lines: [{ id: 'ma-9', type: 'sma', length: 50, enabled: true }] };
  h.session.openSlot('slot-b', other);
  assert.strictEqual(h.paints.at(-1).slot, 'primary');
  assert.strictEqual(h.paints.at(-1).length, 9);
  assert.strictEqual(h.session.slot(), 'slot-b');
});

test('dialog centers, then clamps a remembered position under the chrome', () => {
  const view = { left: 8, top: 80, width: 800, height: 600 };
  const box = { width: 340, height: 280 };
  const centered = MAInteraction.placeDialog(box, view, null);
  assert.strictEqual(centered.left, 8 + (800 - 340) / 2);
  assert.strictEqual(centered.top, 80 + (600 - 280) / 2);
  const clamped = MAInteraction.placeDialog(box, view, { left: -40, top: 4 });
  assert.strictEqual(clamped.left, 8);
  assert.strictEqual(clamped.top, 80);
});

const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const controller = fs.readFileSync(path.join(__dirname, 'ui/ma-controller.js'), 'utf8');
assert.ok(boot.includes("menu?.id === 'ma-settings'"), 'outside close reaches MA');
assert.ok(boot.includes("menu?.id === 'svp-settings'"), 'SVP outside close remains');
assert.ok(html.includes('indicator-settings-menu__drag-handle'), 'drag handle');
assert.ok(html.includes('>Moving Average</h2>'), 'centered title text');
assert.ok(!html.slice(html.indexOf('id="ma-settings"'), html.indexOf('id="bb-settings"')).includes('⋮⋮⋮'), 'no grip dots');
assert.ok(html.includes('data-legend') || controller.includes('data-legend="ma"'), 'legend marker');
assert.ok(controller.includes('legend-gear'), 'gear');
assert.ok(controller.includes('⚙️'), 'legend gear matches SVP and Bollinger');
assert.ok(!controller.includes('ma-detail') && !controller.includes('Line settings'), 'no expandable line strip');
assert.ok(controller.includes('ma-grip') && controller.includes('bindRowDrag'), 'row grip starts reorder');
assert.ok(controller.includes('reusePaint') && controller.includes('sameCalc'), 'reorder does not refetch averages');
assert.ok(controller.includes('last.windowKey !== windowKey(slotId)'), 'sameCalc reuse still requires the loaded window');
assert.ok(html.includes('width: max-content'), 'dialog width follows the rows');
assert.ok(!html.includes('width: 520px'), 'fixed 520px width is gone');
assert.ok(controller.includes("label: 'SMA'") && controller.includes("label: 'Close'"), 'type and source are on the row');
assert.ok(controller.includes("title = 'Width'") && controller.includes("title = 'Offset'"), 'width and offset are numeric');
assert.ok(controller.includes("source: line.source || 'close'") && controller.includes('offset: line.offset || 0'), 'fetch uses per-line source and offset');
assert.ok(controller.includes("style: 'solid'"), 'lines stay solid');
assert.ok(controller.includes("contains('legend-gear')") && controller.includes('cancel()'), 'second legend gear click discards');
assert.ok(controller.includes('async function onOutsideClose'), 'outside click is handled');
assert.ok(controller.includes('if (confirm()) return'), 'outside click uses OK');
assert.ok(!controller.includes('data-ma-prompt'), 'no confirmation prompt');
assert.ok(!html.includes('data-ma-prompt'), 'prompt markup is gone');
assert.ok(controller.includes("querySelector('[data-ma-cancel]')"), 'Cancel remains');
const pane = fs.readFileSync(path.join(__dirname, 'ui/pane-layout.js'), 'utf8');
assert.ok(pane.includes('FloatingMenu.toggle(menu, button)'), 'Ind still toggles the indicator picker');
assert.ok(pane.includes("title: 'Moving Average'"), 'picker still lists Moving Average');
assert.ok(pane.includes('MAController.openSettings(slotId, anchor)'), 'picker gear opens the same manager');
assert.ok(pane.includes("gearIcon: '⚙️'"), 'Ind gear matches the chart label');
console.log('OK ma interaction wiring');
