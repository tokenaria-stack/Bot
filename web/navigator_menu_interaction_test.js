/**
 * Navigator settings menu cursor, tooltip lifecycle, outside-click confirm.
 * Run: node web/navigator_menu_interaction_test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function test(name, fn) {
  const ret = fn();
  if (ret && typeof ret.then === 'function') {
    return ret.then(() => console.log('OK', name));
  }
  console.log('OK', name);
  return Promise.resolve();
}

const ctrl = fs.readFileSync(path.join(__dirname, 'ui/navigator-controller.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
const floatSrc = fs.readFileSync(path.join(__dirname, 'ui/floating-menu.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');
const rsxCtrl = fs.readFileSync(path.join(__dirname, 'ui/rsx-controller.js'), 'utf8');

async function run() {
  await test('1 .nav-info uses default cursor, not help', () => {
    const block = css.match(/\.nav-info\s*\{[^}]+\}/);
    assert.ok(block, 'nav-info rule');
    assert.ok(/cursor:\s*default/.test(block[0]));
    assert.ok(!/cursor:\s*help/.test(block[0]));
  });

  await test('2 tooltip toggles same icon; switches between icons; no native title', () => {
    assert.ok(ctrl.includes('function bindNavigatorTips'));
    assert.ok(ctrl.includes('btn.removeAttribute(\'title\')'));
    assert.ok(!/btn\.title\s*=/.test(ctrl));
    assert.ok(ctrl.includes('btn.setAttribute(\'aria-label\''));
    assert.ok(ctrl.includes('tip.dataset.tip === key'));
    assert.ok(ctrl.includes('tip.hidden = true'));
    assert.ok(ctrl.includes('tip.dataset.tip = key'));
  });

  await test('3 empty menu click hides tip only; tip click is ignored', () => {
    assert.ok(ctrl.includes("e.target.closest?.('.nav-info') || e.target.closest?.('.nav-tip-bubble')"));
    assert.ok(ctrl.includes('hideNavigatorTips(popup)'));
    const emptyClick = ctrl.match(/popup\.addEventListener\('click', \(e\) => \{[\s\S]*?hideNavigatorTips\(popup\);[\s\S]*?\}\);/);
    assert.ok(emptyClick);
    assert.ok(!emptyClick[0].includes('confirmAndHideNavigatorPopup'));
    assert.ok(!emptyClick[0].includes('hideNavigatorPopup'));
  });

  await test('4 close/reopen and all hide paths clear tips', () => {
    assert.ok(ctrl.includes('function hideNavigatorTips'));
    assert.ok(ctrl.includes('function hideNavigatorPopup'));
    assert.ok(ctrl.includes('hideNavigatorTips(popup)'));
    assert.ok(/hideNavigatorPopup\(popup\)/.test(ctrl));
    assert.ok(ctrl.includes('hideAllPopups'));
    assert.ok(/popup\.hidden = false;\s*hideNavigatorTips\(popup\)/.test(ctrl));
    assert.ok(ctrl.includes("e.key === 'Escape'"));
    assert.ok(ctrl.includes('navigator-popup__close'));
  });

  await test('5 outside-click selector includes navigator-popup; no FloatingMenu.open for Navigator', () => {
    assert.ok(floatSrc.includes(".indicator-settings-menu:not([hidden]), .navigator-popup:not([hidden])"));
    assert.ok(ctrl.includes('FloatingMenu.bindAll'));
    assert.ok(!/openFloatingMenu\(.*navigator/i.test(ctrl));
    const trendGear = ctrl.slice(ctrl.indexOf("if (def.id === 'trendlines')"));
    assert.ok(trendGear.includes('openNavigatorPopup'));
    assert.ok(!trendGear.slice(0, 200).includes('openFloatingMenu'));
  });

  await test('6 outside close confirms via OK path; Cancel does not', () => {
    assert.ok(ctrl.includes('function confirmAndHideNavigatorPopup'));
    assert.ok(ctrl.includes('confirmOutsideClose: confirmAndHideNavigatorPopup'));
    assert.ok(ctrl.includes('commitPaneSettings(pane)'));
    assert.ok(ctrl.includes('persistSlotPresentation(popup)'));
    assert.ok(ctrl.includes('flushSettingsChanged()'));
    assert.ok(floatSrc.includes('NavigatorController?.confirmOutsideClose'));
    const cancel = ctrl.match(/closest\('\.btn-cancel'\)[\s\S]*?\}, true\)/);
    assert.ok(cancel);
    assert.ok(cancel[0].includes('hideNavigatorPopup'));
    assert.ok(!cancel[0].includes('confirmAndHideNavigatorPopup'));
    assert.ok(!cancel[0].includes('commitPaneSettings'));
  });

  await test('7 inside menu is excluded from outside close; RSX hook preserved', () => {
    assert.ok(floatSrc.includes('if (menu.contains(target)) return'));
    assert.ok(boot.includes('FloatingMenu.setBeforeOutsideClose'));
    assert.ok(boot.includes("menu?.closest?.('.rsx-wrap')"));
    assert.ok(boot.includes('flushRsxSettingsSync'));
    assert.ok(rsxCtrl.includes('openFloatingMenu(menu, toggle)'));
    assert.ok(floatSrc.includes('else if (beforeOutsideClose)'));
  });

  await test('8 live calc still commits on input/change', () => {
    assert.ok(ctrl.includes('function bindNavigatorLiveFields'));
    assert.ok(ctrl.includes("el.addEventListener('input'"));
    assert.ok(ctrl.includes('commitPaneSettings(pane)'));
  });

  await test('9 FloatingMenu runtime: chart mousedown closes navigator; inside click does not', async () => {
    class Element {}
    global.Element = Element;
    const listeners = [];
    const chart = Object.assign(new Element(), { id: 'chart' });
    const inside = Object.assign(new Element(), { id: 'inside' });
    const popup = Object.assign(new Element(), {
      className: 'navigator-popup',
      hidden: false,
      querySelector() { return null; },
      matches(sel) { return sel === '.navigator-popup'; },
      contains(t) { return t === inside || t === popup; },
    });
    const rsxMenu = Object.assign(new Element(), {
      className: 'indicator-settings-menu',
      hidden: true,
      querySelector() { return null; },
      matches() { return false; },
      contains(t) { return t === rsxMenu; },
      closest(sel) { return sel === '.rsx-wrap' ? { id: 'rsx' } : null; },
    });
    let navConfirm = 0;
    let rsxFlush = 0;
    global.window = {
      NavigatorController: {
        confirmOutsideClose: async (menu) => {
          if (menu === popup) navConfirm += 1;
        },
      },
    };
    global.document = {
      addEventListener(type, fn, opts) {
        listeners.push({ type, fn, opts });
      },
      querySelectorAll(sel) {
        const out = [];
        if (sel.includes('navigator-popup') && !popup.hidden) out.push(popup);
        if (sel.includes('indicator-settings-menu') && !rsxMenu.hidden) out.push(rsxMenu);
        return out;
      },
      removeEventListener() {},
    };
    delete require.cache[require.resolve('./ui/floating-menu.js')];
    const { FloatingMenu } = require('./ui/floating-menu.js');
    FloatingMenu.setBeforeOutsideClose(async (menu) => {
      if (menu?.closest?.('.rsx-wrap')) rsxFlush += 1;
    });
    FloatingMenu.bindAll();
    const down = listeners.find((l) => l.type === 'mousedown' && l.opts === true);
    assert.ok(down, 'capture mousedown');

    down.fn({ target: inside });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(navConfirm, 0);
    assert.strictEqual(popup.hidden, false);

    down.fn({ target: chart });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(navConfirm, 1);
    assert.strictEqual(popup.hidden, true);

    popup.hidden = true;
    rsxMenu.hidden = false;
    down.fn({ target: chart });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(rsxFlush, 1);
    assert.strictEqual(rsxMenu.hidden, true);
  });

  console.log('navigator_menu_interaction_test: ALL PASS');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
