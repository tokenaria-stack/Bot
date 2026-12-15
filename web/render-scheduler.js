/**
 * RenderScheduler — Core 2.3 epoch loop + priority frames (F1 price, F2 indicators).
 * Shot 11E: NewBar is a boundary event — never coalesced away (delta chain).
 * Modules only markDirty; this class alone drives compositor.flush.
 */
class RenderScheduler {
  /**
   * Validity threshold: at most this many distinct pending bars stay incremental.
   * One more new bar promotes to FULL — never a truncated (lossy) suffix.
   */
  static get DELTA_CHAIN_CAP() {
    return 64;
  }

  /**
   * @param {{ flush: (intent: object) => void }} compositor
   */
  constructor(compositor) {
    this._compositor = compositor;
    /** @type {object|null} */
    this._pending = null;
    this._busy = false;
    this._epoch = 0;
    this._idleWaiters = [];
    if (compositor && typeof compositor.bindQueuedDeltaInvalidator === 'function') {
      compositor.bindQueuedDeltaInvalidator(() => this.discardQueuedDeltas());
    }
  }

  /**
   * PAINT-ORDER-1: after an authoritative store snapshot, drop queued DELTA work
   * already represented by that snapshot. Never clear FULL / PREPEND / indicators.
   */
  discardQueuedDeltas() {
    if (this._pending && this._pending.mode === 'delta') {
      this._pending = null;
    }
  }

  isBusy() {
    return this._busy;
  }

  /** Fires once when no paint is in flight and the queue is empty. */
  whenIdle(cb) {
    if (typeof cb !== 'function') return;
    if (!this._busy && !this._pending) {
      cb();
      return;
    }
    this._idleWaiters.push(cb);
  }

  _notifyIdle() {
    if (this._busy || this._pending) return;
    const waiters = this._idleWaiters.splice(0);
    for (let i = 0; i < waiters.length; i++) {
      try { waiters[i](); } catch { /* */ }
    }
  }

  /**
   * @param {{ mode: 'full'|'prepend'|'delta'|'indicators', phase?: string, addedBars?: number, viewport?: string, viewportRange?: object|null, anchor?: object, tick?: object, delta?: object }} intent
   */
  markDirty(intent) {
    if (!intent?.mode) return;
    this._pending = RenderScheduler._coalesce(this._pending, intent);
    if (!this._busy) this._runLoop();
  }

  _runLoop() {
    if (!this._pending) {
      this._busy = false;
      this._notifyIdle();
      return;
    }
    if (!this._compositor) {
      this._pending = null;
      this._busy = false;
      this._notifyIdle();
      return;
    }

    this._busy = true;
    this._epoch += 1;
    const intent = this._pending;
    this._pending = null;

    const mode = intent.mode;
    if (mode === 'full' || mode === 'prepend') {
      requestAnimationFrame(() => {
        this._compositor.flush({ ...intent, phase: 'F1' });
        requestAnimationFrame(() => {
          this._compositor.flush({ ...intent, phase: 'F2' });
          const release = () => {
            this._busy = false;
            this._runLoop();
          };
          // LEFT prepend camera may still be in rAF — do not start the next paint yet.
          if (mode === 'prepend'
            && typeof this._compositor.whenPrependCameraSettled === 'function') {
            this._compositor.whenPrependCameraSettled(release);
          } else {
            release();
          }
        });
      });
      return;
    }

    requestAnimationFrame(() => {
      this._compositor.flush(intent);
      this._busy = false;
      this._runLoop();
    });
  }

  /** Normalize a delta intent into parallel deltas[] / ticks[] chains. */
  static _asDeltaChain(intent) {
    if (!intent || intent.mode !== 'delta') {
      return { deltas: [], ticks: [] };
    }
    if (Array.isArray(intent.deltas) && intent.deltas.length) {
      const ticks = Array.isArray(intent.ticks) ? intent.ticks : [];
      return {
        deltas: intent.deltas.slice(),
        ticks: ticks.length === intent.deltas.length
          ? ticks.slice()
          : intent.deltas.map((_, i) => ticks[i] ?? (i === intent.deltas.length - 1 ? intent.tick : null)),
      };
    }
    if (intent.delta?.candle) {
      return { deltas: [intent.delta], ticks: [intent.tick ?? null] };
    }
    return { deltas: [], ticks: [] };
  }

  /**
   * Shot 11E: coalesce same-bar tips; append on isNewBar (never overwrite a boundary).
   * DELTA-CATCHUP-1: overflow → FULL (preserve VIEW). Never truncate chronology.
   * @returns {object|null}
   */
  static _coalesce(prev, next) {
    if (!prev) return { ...next };
    if (next.mode === 'full') {
      return { ...next, anchor: next.anchor ?? prev.anchor ?? null };
    }
    if (prev.mode === 'full') {
      return { ...prev, anchor: prev.anchor ?? next.anchor ?? null };
    }
    if (next.mode === 'indicators' && prev.mode === 'indicators') return { mode: 'indicators' };
    if (prev.mode === 'indicators' && next.mode === 'delta') return { ...next };
    if (prev.mode === 'delta' && next.mode === 'indicators') return { mode: 'indicators' };
    if (prev.mode === 'delta' && next.mode === 'delta') {
      const { deltas, ticks } = RenderScheduler._asDeltaChain(prev);
      const nextDelta = next.delta;
      const nextTick = next.tick ?? null;
      if (!nextDelta?.candle) {
        return prev;
      }

      const nextIsNewBar = nextDelta.isNewBar === true;
      if (nextIsNewBar || deltas.length === 0) {
        if (nextIsNewBar && deltas.length >= RenderScheduler.DELTA_CHAIN_CAP) {
          return {
            mode: 'full',
            viewport: 'preserve',
            anchor: prev.anchor ?? null,
          };
        }
        // Boundary (or empty chain): append — closing tip of prior bar stays in chain.
        deltas.push(nextDelta);
        ticks.push(nextTick);
      } else {
        // Same forming bar: rewrite tip only.
        deltas[deltas.length - 1] = nextDelta;
        ticks[ticks.length - 1] = nextTick;
      }

      const tip = deltas[deltas.length - 1];
      const tipTick = ticks[ticks.length - 1];
      return {
        mode: 'delta',
        deltas,
        ticks,
        delta: tip,
        tick: tipTick,
      };
    }
    if (prev.mode === 'prepend' && next.mode === 'prepend') {
      // Do not mix left/right edge intents — keep the newer edge's paint policy.
      if (prev.edge && next.edge && prev.edge !== next.edge) {
        return { ...next };
      }
      const tipBefore = prev.tipBefore ?? next.tipBefore ?? null;
      const tipAfter = next.tipAfter ?? prev.tipAfter ?? null;
      const tipBeforeN = Number(tipBefore);
      const tipAfterN = Number(tipAfter);
      const rightBoundaryChanged = prev.rightBoundaryChanged === true
        || next.rightBoundaryChanged === true
        || (Number.isFinite(tipBeforeN) && Number.isFinite(tipAfterN) && tipBeforeN !== tipAfterN);
      return {
        mode: 'prepend',
        edge: next.edge || prev.edge || 'left',
        // Sum of prependedCounts (NOT net store length — opposite-side prune).
        addedBars: (Number(prev.addedBars) || 0) + (Number(next.addedBars) || 0),
        prependedCount: (Number(prev.prependedCount) || Number(prev.addedBars) || 0)
          + (Number(next.prependedCount) || Number(next.addedBars) || 0),
        prunedRightCount: (Number(prev.prunedRightCount) || 0) + (Number(next.prunedRightCount) || 0),
        // Earliest pre-mutation LWC range + anchor (user VIEW before first prepend).
        viewportRange: prev.viewportRange ?? next.viewportRange ?? null,
        viewportAnchor: prev.viewportAnchor ?? next.viewportAnchor ?? null,
        anchor: next.anchor ?? prev.anchor ?? null,
        storeBefore: prev.storeBefore ?? next.storeBefore ?? null,
        storeAfter: next.storeAfter ?? prev.storeAfter ?? null,
        tipBefore,
        tipAfter,
        rightBoundaryChanged,
      };
    }
    return { ...next };
  }
}

if (typeof window !== 'undefined') {
  window.RenderScheduler = RenderScheduler;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RenderScheduler };
}
