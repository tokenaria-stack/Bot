/**
 * InteractionController — ADR-021 P3 / ADR-024 (+ ADR-025 ruler routes).
 * Routes user interaction only. No LWC, no camera math, no hover policy, no ruler math.
 *
 * Invariant: accepts only semantic events. DOM/LWC/browser translation is
 * ChartAdapter's exclusive job — never onCrosshairMove(hostId, lwcParam).
 */
(function (global) {
  'use strict';

  function onPointerEnter(hostId) {
    if (typeof CrosshairController === 'undefined') return false;
    return !!CrosshairController.setHovered(hostId);
  }

  function onPointerLeave() {
    if (typeof CrosshairController === 'undefined') return false;
    return !!CrosshairController.setHovered(null);
  }

  function onRangeChanged(hostId, range, barSpacing) {
    if (typeof TimeCamera === 'undefined') return false;
    return !!TimeCamera.proposeFromPane(hostId, range, barSpacing);
  }

  /**
   * Semantic crosshair move. Position: { logical, time? } — never LWC param / x,y.
   * @param {string} hostId
   * @param {{ logical: number, time?: *|null }} position
   */
  function onCrosshairMove(hostId, position) {
    if (typeof CrosshairController === 'undefined') return false;
    if (!position || typeof position !== 'object') return false;
    return !!CrosshairController.syncPosition({
      sourceHostId: hostId,
      logical: position.logical,
      time: position.time,
    });
  }

  /**
   * Semantic pointer down. Point: { logical, price, time? } — never MouseEvent / x,y.
   * Drawing (when armed / hit) takes priority over Ruler.
   * Optional 3rd arg: hit { drawingId, mode } from ChartAdapter projection.
   * @param {string} hostId
   * @param {{ logical: number, price: number, time?: *|null }} logicalPoint
   * @param {{ drawingId?: string, mode?: string }|null} [hit]
   */
  function resolveSlot(slotId) {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function') {
      return ChartSlot.resolveId(slotId);
    }
    if (slotId == null || slotId === '' || slotId === 'live') return 'primary';
    return String(slotId);
  }

  function onPointerDown(hostId, logicalPoint, hit, slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController !== 'undefined') {
      if (DrawingController.isArmed(sid)
        || (hit && hit.drawingId)
        || DrawingController.getSelection(sid)) {
        const handled = DrawingController.onPointerDown(sid, hostId, logicalPoint, hit || null);
        if (handled) return true;
      }
    }
    if (typeof RulerController === 'undefined') return false;
    return !!RulerController.onPointerDown(hostId, logicalPoint, sid);
  }

  function onPointerMove(hostId, logicalPoint, slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController !== 'undefined') {
      if (DrawingController.isArmed(sid) || DrawingController.getToolState(sid).drag) {
        const handled = DrawingController.onPointerMove(sid, hostId, logicalPoint);
        if (handled) return true;
      }
    }
    if (typeof RulerController === 'undefined') return false;
    return !!RulerController.onPointerMove(hostId, logicalPoint, sid);
  }

  /** pointerUp: ends drawing drag; does not finish ruler (two-click). */
  function onPointerUp(hostId, slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController !== 'undefined') {
      if (DrawingController.endDrag(sid)) return true;
    }
    if (typeof RulerController === 'undefined') return false;
    return !!RulerController.onPointerUp(hostId);
  }

  function onPointerCancel(_hostId, slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController !== 'undefined' && DrawingController.cancel(sid)) return true;
    if (typeof RulerController === 'undefined') return false;
    return !!RulerController.cancel();
  }

  /** Esc / right-click cancel — semantic only. */
  function onCancel(slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController !== 'undefined' && DrawingController.cancel(sid)) return true;
    if (typeof RulerController === 'undefined') return false;
    return !!RulerController.cancel();
  }

  /** Delete / Backspace — drawing selection only. */
  function onDelete(slotId) {
    const sid = resolveSlot(slotId);
    if (typeof DrawingController === 'undefined') return false;
    return !!DrawingController.deleteSelected(sid);
  }

  function dispose() {
    /* no retained subscriptions */
  }

  function _resetForTests() {
    dispose();
  }

  const InteractionController = {
    onPointerEnter,
    onPointerLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onCancel,
    onDelete,
    onRangeChanged,
    onCrosshairMove,
    dispose,
    _resetForTests,
  };

  global.InteractionController = InteractionController;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = InteractionController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
