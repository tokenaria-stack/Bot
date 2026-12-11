/**
 * Moving-average dialog session.
 * Confirmed is the saved baseline. Draft is the open edit.
 * Applied is what the chart last painted. Auto-apply does not move confirmed.
 */
(function (global) {
  'use strict';

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function equal(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function valid(pref) {
    return !!pref && Array.isArray(pref.lines) && pref.lines.every((line) => Number(line.length) >= 1);
  }

  function createMASession(io) {
    const paint = io.paint;
    const save = io.save;
    const schedule = io.schedule;
    const cancelTimer = io.cancelTimer;
    let slot = 'primary';
    let confirmed = null;
    let draft = null;
    let applied = null;
    let timer = 0;
    let open = false;

    function drop() {
      if (timer) cancelTimer(timer);
      timer = 0;
    }

    function paintNow(pref) {
      applied = clone(pref);
      paint(slot, applied);
    }

    function applyDraft() {
      timer = 0;
      if (!open || !draft || !valid(draft)) return false;
      paintNow(draft);
      return true;
    }

    function touch() {
      drop();
      timer = schedule(applyDraft, 200);
    }

    return {
      isOpen() { return open; },
      slot() { return slot; },
      draft() { return draft ? clone(draft) : null; },
      confirmed() { return confirmed ? clone(confirmed) : null; },
      dirty() { return open && !equal(draft, confirmed); },
      pending() { return timer !== 0; },

      openSlot(nextSlot, baseline) {
        drop();
        if (open && applied && confirmed && !equal(applied, confirmed)) paintNow(confirmed);
        slot = nextSlot || 'primary';
        confirmed = clone(baseline);
        draft = clone(baseline);
        applied = clone(baseline);
        open = true;
      },

      edit(mutator) {
        if (!open || !draft) return;
        mutator(draft);
        touch();
      },

      confirm() {
        if (!open || !draft || !valid(draft)) return false;
        drop();
        confirmed = clone(draft);
        save(slot, confirmed);
        paintNow(confirmed);
        open = false;
        return true;
      },

      cancel() {
        if (!open) return;
        drop();
        draft = clone(confirmed);
        paintNow(confirmed);
        open = false;
      },

      /** 'close' when the draft matches confirmed, otherwise 'prompt'. */
      requestClose() {
        if (!open) return 'close';
        if (!this.dirty()) {
          drop();
          if (applied && confirmed && !equal(applied, confirmed)) paintNow(confirmed);
          open = false;
          return 'close';
        }
        return 'prompt';
      },

      applyAndClose() {
        return this.confirm();
      },

      discard() {
        this.cancel();
      },

      continueEditing() {
        return open;
      },
    };
  }

  // Center in the usable viewport, or clamp a remembered drag position into it.
  function placeDialog(box, view, remembered) {
    const width = Math.min(box.width, view.width);
    const height = Math.min(box.height, view.height);
    let left = remembered ? remembered.left : view.left + (view.width - width) / 2;
    let top = remembered ? remembered.top : view.top + (view.height - height) / 2;
    left = Math.max(view.left, Math.min(left, view.left + view.width - width));
    top = Math.max(view.top, Math.min(top, view.top + view.height - height));
    return { left, top };
  }

  const MAInteraction = { createMASession, equal, valid, placeDialog };
  global.MAInteraction = MAInteraction;
  if (typeof module !== 'undefined' && module.exports) module.exports = MAInteraction;
})(typeof window !== 'undefined' ? window : globalThis);
