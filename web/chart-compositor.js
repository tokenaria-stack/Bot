/**
 * ChartCompositor — sole live-chart paint authority (Core 2.3).
 * Reads ColumnarStore snapshots; paints via ChartAdapter only.
 *
 * Track C / WS-04: paint the retained Working Set covering the committed VIEW.
 * LWC logical indices ≡ store indices — no soft tip-window that clamps the camera.
 * TimeCamera remains sole VIEW owner; compositor only translates times → series indices.
 */
class ChartCompositor {
  /**
   * @param {object} options
   * @param {ColumnarStore} options.store
   * @param {() => boolean} [options.shouldPaint]
   * @param {() => void} [options.onAfterFlush]
   * @param {() => object|null} [options.getNavigatorResult]
   */
  constructor(options = {}) {
    this._store = options.store;
    this._slotId = (typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function')
      ? ChartSlot.resolveId(options.slotId)
      : (options.slotId && options.slotId !== 'live' ? String(options.slotId) : 'primary');
    this._shouldPaint = typeof options.shouldPaint === 'function' ? options.shouldPaint : () => true;
    this._onAfterFlush = typeof options.onAfterFlush === 'function' ? options.onAfterFlush : null;
    this._getNavigatorResult = typeof options.getNavigatorResult === 'function'
      ? options.getNavigatorResult
      : () => null;
    /** @type {boolean} */
    this._prependCameraPending = false;
    this._omitPinUntilExtraRestore = false;
    /** @type {Function[]} */
    this._prependCameraSettledCbs = [];
    /** @type {(() => void)|null} */
    this._invalidateQueuedDeltas = null;
    this._paintedAnnotationRevision = -1;
    this._paintedVisibilityMask = null;
    this._paintedMarkerSeries = null;
  }

  /**
   * PAINT-ORDER-1: scheduler binds this so F1 snapshot can drop stale pending deltas.
   * @param {() => void} fn
   */
  slotId() {
    return this._slotId;
  }

  store() {
    return this._store;
  }

  chartContext() {
    return this._slotId;
  }

  _camera() {
    if (typeof TimeCamera === 'undefined') return null;
    if (typeof TimeCamera.for === 'function') {
      const cam = TimeCamera.for(this._slotId);
      if (cam) return cam;
    }
    return TimeCamera;
  }

  bindQueuedDeltaInvalidator(fn) {
    this._invalidateQueuedDeltas = typeof fn === 'function' ? fn : null;
  }

  /** True while prepend settle callbacks are waiting (RenderScheduler serialization). */
  isPrependCameraPending() {
    return this._prependCameraPending === true;
  }

  /**
   * RenderScheduler waits here before releasing busy after prepend F2.
   * @param {() => void} cb
   */
  whenPrependCameraSettled(cb) {
    if (typeof cb !== 'function') return;
    if (!this._prependCameraPending) {
      cb();
      return;
    }
    this._prependCameraSettledCbs.push(cb);
  }

  _notifyPrependCameraSettled() {
    this._prependCameraPending = false;
    const cbs = this._prependCameraSettledCbs.splice(0);
    for (let i = 0; i < cbs.length; i++) {
      try { cbs[i](); } catch { /* */ }
    }
  }

  /**
   * Resolve VIEW time bounds for paint from logical range + snapshot times.
   * @param {number[]} timesSec
   * @param {{ from: number, to: number }|null|undefined} range
   * @returns {{ viewFromSec: number, viewToSec: number }|null}
   */
  static viewTimesFromLogicalRange(timesSec, range) {
    if (typeof ColumnarStore !== 'undefined'
      && typeof ColumnarStore.logicalRangeToViewTimes === 'function') {
      return ColumnarStore.logicalRangeToViewTimes(timesSec, range);
    }
    if (!Array.isArray(timesSec) || !timesSec.length || !range) return null;
    if (!Number.isFinite(range.from) || !Number.isFinite(range.to) || !(range.to > range.from)) {
      return null;
    }
    const n = timesSec.length;
    let i0 = Math.floor(range.from);
    let i1 = Math.floor(range.to);
    if (i1 < i0) i1 = i0;
    i0 = Math.max(0, Math.min(n - 1, i0));
    i1 = Math.max(0, Math.min(n - 1, i1));
    const viewFromSec = Number(timesSec[i0]);
    const viewToSec = Number(timesSec[i1]);
    if (![viewFromSec, viewToSec].every(Number.isFinite)) return null;
    return { viewFromSec, viewToSec };
  }

  /**
   * Half-open index range covering [viewFromSec, viewToSec] in snapshot.times.
   * @returns {{ start: number, end: number }|null}
   */
  static viewIndexRange(timesSec, viewFromSec, viewToSec) {
    if (!Array.isArray(timesSec) || !timesSec.length) return null;
    const a = Number(viewFromSec);
    const b = Number(viewToSec);
    if (![a, b].every(Number.isFinite) || b < a) return null;
    const n = timesSec.length;
    let start = 0;
    while (start < n && Number(timesSec[start]) < a) start += 1;
    let end = n;
    while (end > start && Number(timesSec[end - 1]) > b) end -= 1;
    if (start >= end) return null;
    return { start, end };
  }

  /**
   * Track C / WS-04: series to paint for the committed VIEW.
   * Working Set retention already holds required bars — paint the full retained
   * snapshot so painted logical indices match store indices (no soft 15k wall).
   *
   * @param {object} snapshot
   * @param {{ viewFromSec?: number|null, viewToSec?: number|null }} [viewOpts]
   * @returns {object}
   */
  static selectPaintSnapshot(snapshot, viewOpts = {}) {
    if (!snapshot || !Array.isArray(snapshot.times)) return snapshot;
    ChartCompositor._reportIfViewMissing(snapshot, viewOpts);
    return snapshot;
  }

  /**
   * Contract check: committed VIEW times must exist in the painted store.
   * Reports failure; does not invent a camera move or nearest-snap.
   */
  static _reportIfViewMissing(snapshot, viewOpts = {}) {
    const from = Number(viewOpts?.viewFromSec);
    const to = Number(viewOpts?.viewToSec);
    if (![from, to].every(Number.isFinite) || to < from) return;
    const view = ChartCompositor.viewIndexRange(snapshot.times, from, to);
    if (view) return;
    console.error('[ChartCompositor] VIEW times absent from store — paint/data contract failure', {
      viewFromSec: from,
      viewToSec: to,
      storeFirst: snapshot.times[0],
      storeLast: snapshot.times[snapshot.times.length - 1],
      barCount: snapshot.times.length,
    });
  }

  /**
   * Capture VIEW times for the current live logical range against a snapshot.
   * @param {object} snapshot
   * @returns {{ viewFromSec: number, viewToSec: number }|null}
   */
  static capturePaintViewTimes(snapshot) {
    const times = snapshot?.times;
    if (!Array.isArray(times) || !times.length) return null;
    if (typeof ChartAdapter === 'undefined'
      || typeof ChartAdapter.getVisibleLogicalRange !== 'function') {
      return null;
    }
    const slot = (typeof ChartSlot !== 'undefined' && ChartSlot.PRIMARY)
      ? ChartSlot.PRIMARY
      : 'primary';
    return ChartCompositor.viewTimesFromLogicalRange(
      times,
      ChartAdapter.getVisibleLogicalRange(slot),
    );
  }

  capturePaintViewTimes(snapshot) {
    const times = snapshot?.times;
    if (!Array.isArray(times) || !times.length) return null;
    if (typeof ChartAdapter === 'undefined'
      || typeof ChartAdapter.getVisibleLogicalRange !== 'function') {
      return null;
    }
    return ChartCompositor.viewTimesFromLogicalRange(
      times,
      ChartAdapter.getVisibleLogicalRange(this.chartContext()),
    );
  }

  /**
   * @param {{ mode: 'full'|'prepend'|'delta'|'indicators', addedBars?: number, viewport?: string, viewportRange?: object|null, anchor?: object, tick?: object, delta?: object }} intent
   */
  _releasePrependIfNeeded(intent) {
    if (intent && intent.mode === 'prepend') this._notifyPrependCameraSettled();
  }

  flush(intent) {
    // Lonely candle: LWC cannot build a sane X-axis from <2 points (WS race vs REST).
    if (!this._store || (typeof this._store.barCount === 'function' && this._store.barCount() < 2)) {
      this._releasePrependIfNeeded(intent);
      return;
    }
    if (!this._shouldPaint()) {
      this._releasePrependIfNeeded(intent);
      return;
    }
    if (typeof ChartAdapter === 'undefined') {
      this._releasePrependIfNeeded(intent);
      return;
    }

    if (intent.mode === 'delta') {
      this._flushDelta(intent);
      return;
    }

    if (intent.mode === 'indicators') {
      this._flushIndicators(intent);
      return;
    }

    if (!this._store.invariantOk()) {
      console.error('[ChartCompositor] invariant failed — skip paint', this._store.invariantMeta());
      this._releasePrependIfNeeded(intent);
      return;
    }

    // F2: paint+camera already committed on F1. Do not snapshot / columnarToCandles again.
    if (intent.phase === 'F2') {
      this._settleAfterFullPrependPaint(intent);
      return;
    }

    const snapshot = this._store.snapshot();
    // F1 full/prepend: S already contains ticks queued during the RAF wait.
    // Drop only those deltas; a queued FULL/PREPEND must survive.
    if (typeof this._invalidateQueuedDeltas === 'function') {
      this._invalidateQueuedDeltas();
    }
    const viewTimes = this.capturePaintViewTimes(snapshot);
    const paintSnapshot = ChartCompositor.selectPaintSnapshot(snapshot, viewTimes || {});
    const storeData = ChartCompositor.snapshotToStoreData(paintSnapshot);

    ChartAdapter.setLiveUpdating(true);
    try {
      if (intent.mode === 'prepend') {
        this._flushPrepend(storeData, paintSnapshot, intent);
      } else {
        this._flushFull(storeData, paintSnapshot, intent);
      }
    } finally {
      ChartAdapter.setLiveUpdating(false);
      this._settleAfterFullPrependPaint(intent);
    }
  }

  /**
   * After last oscillator/decoration write: force canonical VIEW onto every pane.
   * TimeCamera.commit is a no-op when VIEW is unchanged, so LWC Wozduh stay stretched
   * unless ChartAdapter writes setVisibleLogicalRange directly.
   */
  _snapshotCanonicalSpacing() {
    const cam = this._camera();
    if (!cam || typeof cam.getCanonical !== 'function') return null;
    const c = cam.getCanonical();
    if (!c) return null;
    const barSpacing = Number(c.barSpacing);
    const rightOffset = Number(c.rightOffset);
    const out = {};
    if (Number.isFinite(barSpacing) && barSpacing > 0) out.barSpacing = barSpacing;
    if (Number.isFinite(rightOffset)) out.rightOffset = rightOffset;
    return (out.barSpacing != null || out.rightOffset != null) ? out : null;
  }

  _commitCanonicalSpacing(spacing) {
    if (!spacing) return false;
    const cam = this._camera();
    if (!cam || typeof cam.commit !== 'function') return false;
    const patch = { sourceHostId: 'system' };
    if (Number.isFinite(spacing.barSpacing) && spacing.barSpacing > 0) {
      patch.barSpacing = spacing.barSpacing;
    }
    if (Number.isFinite(spacing.rightOffset)) patch.rightOffset = spacing.rightOffset;
    if (patch.barSpacing == null && patch.rightOffset == null) return false;
    return cam.commit(patch, { force: true }) !== false;
  }

  /**
   * Extra B3: original left time is gone. Do not use TimeCamera tip-snap (dataLast).
   * Right edge still in series → right-anchored previous width.
   * Otherwise nearest surviving head (dataFirst), never island tip.
   */
  _extraB3MarketTimeRange(viewportAnchor, timesSec) {
    if (!viewportAnchor || !Array.isArray(timesSec) || timesSec.length < 2) return null;
    const tip = timesSec.length - 1;
    let width = Number(viewportAnchor.visibleBars);
    if (!Number.isFinite(width) || width < 2) {
      width = (typeof TimeCamera !== 'undefined' && Number.isFinite(TimeCamera.HEALTHY_VISIBLE_BARS))
        ? TimeCamera.HEALTHY_VISIBLE_BARS
        : 300;
    }
    const maxW = (typeof TimeCamera !== 'undefined' && Number.isFinite(TimeCamera.MAX_VISIBLE_LOGICAL_BARS))
      ? TimeCamera.MAX_VISIBLE_LOGICAL_BARS
      : 5000;
    if (width > maxW) width = maxW;
    const firstMs = ChartCompositor._chartSecToMs(timesSec[0]);
    const lastMs = ChartCompositor._chartSecToMs(timesSec[tip]);
    if (!(firstMs > 0) || !(lastMs >= firstMs)) return null;
    const rightMs = Number(viewportAnchor.rightTimeMs);
    const rightOk = Number.isFinite(rightMs) && rightMs >= firstMs && rightMs <= lastMs;
    let from;
    let to;
    if (rightOk) {
      const toIdx = ChartCompositor.findIndexByTimeMs(timesSec, rightMs);
      let rightOff = Number(viewportAnchor.rightLogicalOffset);
      if (!Number.isFinite(rightOff)) rightOff = 0;
      to = toIdx + rightOff;
      from = to - width;
    } else {
      let leftOff = Number(viewportAnchor.logicalOffset);
      if (!Number.isFinite(leftOff)) leftOff = 0;
      from = leftOff;
      to = from + width;
    }
    if (from < 0) {
      to -= from;
      from = 0;
    }
    if (to > tip) {
      const shift = to - tip;
      to = tip;
      from = Math.max(0, from - shift);
    }
    if (!(to > from)) return null;
    if (to > tip - 1 && from > 0 && !rightOk) {
      from = 0;
      to = Math.min(width, tip);
    }
    if (!(to > from)) return null;
    return { from, to };
  }

  /**
   * Captured market time is in the surviving series (inclusive).
   * Nearest-index 0 is not treated as survival.
   */
  static capturedMarketTimeInSeries(timesSec, timeMs) {
    if (!Array.isArray(timesSec) || !timesSec.length) return false;
    const t = Number(timeMs);
    if (!Number.isFinite(t)) return false;
    const firstMs = ChartCompositor._chartSecToMs(timesSec[0]);
    const lastMs = ChartCompositor._chartSecToMs(timesSec[timesSec.length - 1]);
    if (!(firstMs > 0) || !(lastMs >= firstMs)) return false;
    return t >= firstMs && t <= lastMs;
  }

  /**
   * Extra right-append when a captured edge is outside surviving [head, tip].
   * Right time in series → same right-anchor as extra B3.
   * Left only → left-anchor previous width.
   * Both gone → width-sized window on remaining head, never island tip.
   */
  _extraRightEvictionRange(viewportAnchor, timesSec) {
    if (!viewportAnchor || !Array.isArray(timesSec) || timesSec.length < 2) return null;
    const tip = timesSec.length - 1;
    const firstMs = ChartCompositor._chartSecToMs(timesSec[0]);
    const lastMs = ChartCompositor._chartSecToMs(timesSec[tip]);
    if (!(firstMs > 0) || !(lastMs >= firstMs)) return null;
    const leftOk = ChartCompositor.capturedMarketTimeInSeries(timesSec, viewportAnchor.anchorTimeMs);
    const rightOk = ChartCompositor.capturedMarketTimeInSeries(timesSec, viewportAnchor.rightTimeMs);
    if (rightOk || !leftOk) {
      return this._extraB3MarketTimeRange(viewportAnchor, timesSec);
    }
    let width = Number(viewportAnchor.visibleBars);
    if (!Number.isFinite(width) || width < 2) {
      width = (typeof TimeCamera !== 'undefined' && Number.isFinite(TimeCamera.HEALTHY_VISIBLE_BARS))
        ? TimeCamera.HEALTHY_VISIBLE_BARS
        : 300;
    }
    const maxW = (typeof TimeCamera !== 'undefined' && Number.isFinite(TimeCamera.MAX_VISIBLE_LOGICAL_BARS))
      ? TimeCamera.MAX_VISIBLE_LOGICAL_BARS
      : 5000;
    if (width > maxW) width = maxW;
    const leftIdx = ChartCompositor.findIndexByTimeMs(timesSec, viewportAnchor.anchorTimeMs);
    let leftOff = Number(viewportAnchor.logicalOffset);
    if (!Number.isFinite(leftOff)) leftOff = 0;
    let from = leftIdx + leftOff;
    let to = from + width;
    if (from < 0) {
      to -= from;
      from = 0;
    }
    if (to > tip) to = tip;
    if (!(to > from)) return null;
    return { from, to };
  }

  _applyExtraRightViewportSync(paintSnapshot, viewportAnchor, intent) {
    const times = paintSnapshot?.times;
    if (!Array.isArray(times) || times.length < 2) return false;
    if (!viewportAnchor || !Number.isFinite(Number(viewportAnchor.anchorTimeMs))) return false;
    const leftOk = ChartCompositor.capturedMarketTimeInSeries(times, viewportAnchor.anchorTimeMs);
    const rightOk = ChartCompositor.capturedMarketTimeInSeries(times, viewportAnchor.rightTimeMs);
    if (leftOk && rightOk) {
      return this._publishPrependViewportFacts(paintSnapshot, viewportAnchor, intent) === true;
    }
    const range = this._extraRightEvictionRange(viewportAnchor, times);
    if (!range || !(range.to > range.from)) return false;
    if (typeof ChartAdapter === 'undefined'
      || typeof ChartAdapter.forceVisibleLogicalRange !== 'function') {
      return false;
    }
    return ChartAdapter.forceVisibleLogicalRange(this.chartContext(), range) === true;
  }

  _dropStaleExtraCanonicalRange() {
    const cam = this._camera();
    if (!cam || typeof cam.commit !== 'function') return;
    cam.commit({
      visibleRange: { from: 0, to: 1 },
      sourceHostId: 'system',
      rangeOnly: true,
    }, { force: true });
  }

  _pinSharedTimeView() {
    if (this._isExtraSlot() && this._omitPinUntilExtraRestore) return;
    if (typeof ChartAdapter !== 'undefined'
      && typeof ChartAdapter.pinLiveTimeView === 'function') {
      ChartAdapter.pinLiveTimeView(this.chartContext());
    }
  }

  /**
   * Post-paint settle for full/prepend (F1 after paint, F2 without rebuilding store data).
   * F1 decoration+pin already ran inside `_liveUpdating`. F2 still refreshes decoration
   * under the mute, then re-pins VIEW. onAfterFlush / prepend-camera notify — not a second OHLC setData.
   */
  _settleAfterFullPrependPaint(intent) {
    if (intent.mode === 'prepend') {
      if (intent.phase === 'F2'
        && typeof ChartAdapter !== 'undefined'
        && typeof ChartAdapter.refreshLiveDecoration === 'function') {
        ChartAdapter.setLiveUpdating(true);
        try {
          ChartAdapter.refreshLiveDecoration();
          this._pinSharedTimeView();
        } finally {
          ChartAdapter.setLiveUpdating(false);
        }
      }
      this._notifyPrependCameraSettled();
    }
    if (this._onAfterFlush) this._onAfterFlush(intent);
  }

  /**
   * Soft update: DDR plots (+ annotations) only — never setData on price candles.
   */
  _flushIndicators(intent) {
    if (!this._store.invariantOk()) {
      console.error('[ChartCompositor] invariant failed — skip indicators', this._store.invariantMeta());
      return;
    }
    const raw = this._store.snapshot();
    const viewTimes = ChartCompositor.capturePaintViewTimes(raw);
    const snapshot = ChartCompositor.selectPaintSnapshot(raw, viewTimes || {});
    ChartAdapter.setLiveUpdating(true);
    try {
      this._applyDdrPlots(snapshot);
      if (typeof ChartAdapter !== 'undefined'
        && typeof ChartAdapter.refreshOscillatorPaneChrome === 'function') {
        ChartAdapter.refreshOscillatorPaneChrome(this.chartContext());
      }
      if (this._annotationPaintNeeded()) {
        const storeData = ChartCompositor.snapshotToStoreData(snapshot);
        this._applyAnnotations(storeData);
      }
      this._pinSharedTimeView();
    } finally {
      ChartAdapter.setLiveUpdating(false);
      if (this._onAfterFlush) this._onAfterFlush(intent);
    }
  }

  _flushDelta(intent) {
    const chain = Array.isArray(intent?.deltas) && intent.deltas.length
      ? intent.deltas
      : (intent?.delta?.candle ? [intent.delta] : []);
    if (!chain.length) return;

    const ticks = Array.isArray(intent?.ticks) ? intent.ticks : [];
    const fallbackTick = intent?.tick ?? null;

    ChartAdapter.setLiveUpdating(true);
    try {
      const applied = [];
      for (let i = 0; i < chain.length; i++) {
        const delta = chain[i];
        if (!delta?.candle) continue;
        const payload = {
          ...delta,
          barCount: delta.barCount ?? this._store.barCount(),
        };
        const ok = ChartAdapter.applyDelta(this.chartContext(), payload);
        if (ok === false) continue;
        applied.push(delta);
        const tick = ticks[i] ?? (i === chain.length - 1 ? fallbackTick : null);
        const factory = this._ddrFactory();
        if (tick?.plots && factory?.cutoverActive && typeof factory.updateTick === 'function') {
          factory.updateTick(tick.time, tick.plots);
        }
      }
      // Tip may advance on new bars — observe without cloning OHLC/plots/annotations.
      const n = typeof this._store.barCount === 'function' ? this._store.barCount() : 0;
      const timesSec = typeof this._store.timesSec === 'function' ? this._store.timesSec() : null;
      if (n > 0 && Array.isArray(timesSec) && timesSec.length) {
        this._observeShadowWorld({
          times: timesSec,
          tipLogical: n - 1,
        });
      }
      this._maybeProposeLiveEdgeGuard(applied, n);
    } finally {
      ChartAdapter.setLiveUpdating(false);
      if (this._annotationPaintNeeded() && typeof this._store.getForLightweightCharts === 'function') {
        this._applyAnnotations(this._store.getForLightweightCharts());
      }
      this._applyWozduhCrossovers();
      if (this._onAfterFlush) this._onAfterFlush(intent);
    }
  }

  /**
   * LIVE-EDGE-1: after a new bar on LIVE, one TimeCamera shift if slack < 1.
   * Same-bar / HISTORY: no-op. No TF-class gate.
   */
  _maybeProposeLiveEdgeGuard(chain, barCount) {
    let sawNewBar = false;
    for (let i = 0; i < chain.length; i++) {
      if (chain[i]?.isNewBar === true) {
        sawNewBar = true;
        break;
      }
    }
    if (!sawNewBar) return;
    if (typeof TimeCamera === 'undefined' || typeof TimeCamera.proposeLiveEdgeGuard !== 'function') {
      return;
    }
    const tipLogical = Number.isFinite(barCount) && barCount > 0 ? barCount - 1 : null;
    const cam = this._camera();
    if (cam && typeof cam.proposeLiveEdgeGuard === "function") cam.proposeLiveEdgeGuard({ tipLogical });
  }

  _flushFull(storeData, snapshot, intent) {
    // Shot 7 atomic frame: Scheduler may still split F1/F2 RAF, but paint+camera
    // must commit in one call stack. F2 RAF is a no-op (already painted on F1).
    if (intent.phase === 'F2') return;

    ChartAdapter.applyFullData(this.chartContext(), storeData, { skipAnnotations: true });
    this._applyDdrPlots(snapshot, intent);
    if (typeof ChartAdapter !== 'undefined'
      && typeof ChartAdapter.refreshOscillatorPaneChrome === 'function') {
      ChartAdapter.refreshOscillatorPaneChrome(this.chartContext());
    }
    this._applyAnnotations(storeData);
    if (typeof ChartAdapter !== 'undefined'
      && typeof ChartAdapter.setNavigatorOverlay === 'function') {
      ChartAdapter.setNavigatorOverlay(this.chartContext(), this._getNavigatorResult(), storeData.candles);
    }
    const navDeferred = this._navigateAfterPaint(intent, snapshot);
    if (!navDeferred) this._pinSharedTimeView();
    const layoutCtx = this.chartContext();
    const afterPaintLayout = () => {
      if (typeof ChartAdapter !== 'undefined'
        && typeof ChartAdapter.requestNativeControlLayout === 'function') {
        ChartAdapter.requestNativeControlLayout(layoutCtx);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(afterPaintLayout);
    else afterPaintLayout();
  }

  _flushPrepend(storeData, snapshot, intent) {
    // Shot 7 atomic frame: setData → market-time restore (LEFT) → DDR (F2 no-op).
    if (intent.phase === 'F2') return;
    this._prependCameraPending = true;

    const times = Array.isArray(snapshot?.times) ? snapshot.times : [];
    const leftEdge = intent?.edge !== 'right';
    const extraSpacing = this._isExtraSlot() ? this._snapshotCanonicalSpacing() : null;

    ChartAdapter.applyFullData(this.chartContext(), storeData, {
      skipAnnotations: true,
      skipDecoration: true,
    });

    this._observeShadowWorld(snapshot);
    this._bindDataResolve(times);

    let restored = true;
    if (leftEdge) {
      restored = this._applyMarketTimeViewportSync(snapshot, intent?.viewportAnchor ?? null) === true;
    } else if (this._isExtraSlot()) {
      restored = this._applyExtraRightViewportSync(
        snapshot,
        intent?.viewportAnchor ?? null,
        intent,
      ) === true;
    } else {
      this._publishPrependViewportFacts(snapshot, intent?.viewportAnchor ?? null, intent);
    }
    const extraRightFailed = this._isExtraSlot() && !leftEdge && !restored;
    this._omitPinUntilExtraRestore = false;
    if (extraRightFailed) this._omitPinUntilExtraRestore = true;
    if (extraRightFailed) this._dropStaleExtraCanonicalRange();
    if (this._isExtraSlot() && extraSpacing && (leftEdge || restored)) {
      this._commitCanonicalSpacing(extraSpacing);
    }

    this._applyAnnotations(storeData);
    this._applyDdrPlots(snapshot);
    if (typeof ChartAdapter !== 'undefined'
      && typeof ChartAdapter.refreshOscillatorPaneChrome === 'function') {
      ChartAdapter.refreshOscillatorPaneChrome(this.chartContext());
    }
    if (typeof ChartAdapter !== 'undefined'
      && typeof ChartAdapter.setNavigatorOverlay === 'function') {
      ChartAdapter.setNavigatorOverlay(this.chartContext(), this._getNavigatorResult(), storeData.candles);
    }
    if (!extraRightFailed) this._pinSharedTimeView();
  }

  /**
   * LEFT prepend — one sync market-time restore.
   * saved [leftTime, rightTime] → nearest indices in FINAL contiguous times → forceVisibleLogicalRange.
   */
  _applyMarketTimeViewportSync(paintSnapshot, viewportAnchor) {
    if (!viewportAnchor || viewportAnchor.anchorTimeMs == null
      || !Number.isFinite(viewportAnchor.anchorTimeMs)
      || !Number.isFinite(viewportAnchor.rightTimeMs)) {
      return false;
    }
    const times = paintSnapshot?.times;
    if (!Array.isArray(times) || !times.length) return false;
    if (typeof TimeCamera === 'undefined'
      || typeof TimeCamera.resolveMarketTimePreserve !== 'function') {
      return false;
    }
    this._bindDataResolve(times);
    const cam = this._camera();
    if (!cam || typeof cam.resolveMarketTimePreserve !== "function") return false;
    const resolved = cam.resolveMarketTimePreserve({
      leftTimeMs: viewportAnchor.anchorTimeMs,
      rightTimeMs: viewportAnchor.rightTimeMs,
      logicalOffset: viewportAnchor.logicalOffset,
      rightLogicalOffset: viewportAnchor.rightLogicalOffset,
      tipLogical: times.length - 1,
      timesSec: times,
    });
    if (!resolved || !Number.isFinite(resolved.from) || !Number.isFinite(resolved.to)
      || !(resolved.to > resolved.from)) {
      return false;
    }
    let range = { from: resolved.from, to: resolved.to };
    if (this._isExtraSlot() && resolved.caseId === 'B3') {
      range = this._extraB3MarketTimeRange(viewportAnchor, times);
      if (!range) return false;
    }
    if (typeof ChartAdapter.forceVisibleLogicalRange !== 'function') return false;
    return ChartAdapter.forceVisibleLogicalRange(this.chartContext(), range);
  }

  /**
   * RIGHT-append: market-time ViewportAnchor restore via TimeCamera.propose.
   * LEFT uses _applyMarketTimeViewportSync (one forceVisibleLogicalRange).
   */
  _publishPrependViewportFacts(paintSnapshot, viewportAnchor, intent = null) {
    if (typeof TimeCamera === 'undefined' || typeof TimeCamera.proposePreserveViewport !== 'function') {
      return false;
    }
    if (!viewportAnchor || viewportAnchor.anchorTimeMs == null
      || !Number.isFinite(viewportAnchor.anchorTimeMs)) {
      return false;
    }
    const times = paintSnapshot?.times;
    if (!Array.isArray(times) || !times.length) return false;

    const cam = this._camera();
    if (!cam || typeof cam.proposePreserveViewport !== "function") return false;
    return cam.proposePreserveViewport({
      anchorTimeMs: viewportAnchor.anchorTimeMs,
      rightTimeMs: viewportAnchor.rightTimeMs,
      logicalOffset: viewportAnchor.logicalOffset,
      rightLogicalOffset: viewportAnchor.rightLogicalOffset,
      visibleBars: viewportAnchor.visibleBars,
      tipLogical: times.length - 1,
      timesSec: times,
      force: true,
      edge: intent?.edge || 'left',
    }) === true;
  }

  /**
   * ADR-028 — publish tipLogical + seriesTimes (observation).
   * @param {{ times?: number[], tipLogical?: number }} snapshot
   */
  _observeShadowWorld(snapshot) {
    if (typeof TimeCamera === 'undefined' || typeof TimeCamera.observeCommittedWorld !== 'function') {
      return;
    }
    const times = Array.isArray(snapshot?.times) ? snapshot.times : null;
    if (!times || !times.length) return;
    const tipRaw = Number(snapshot?.tipLogical);
    const tipLogical = Number.isFinite(tipRaw) ? tipRaw : times.length - 1;
    const cam = this._camera();
    if (!cam || typeof cam.observeCommittedWorld !== "function") return;
    cam.observeCommittedWorld({
      tipLogical,
      timesSec: times,
    });
  }

  /**
   * Bind DataResolve for this painted series (compositor owns time→logical).
   * @param {number[]} timesSec
   */
  _bindDataResolve(timesSec) {
    if (typeof TimeCamera === 'undefined' || typeof TimeCamera.bindDataResolve !== 'function') return;
    if (!Array.isArray(timesSec) || !timesSec.length) {
      const cam = this._camera();
      if (cam && typeof cam.bindDataResolve === "function") cam.bindDataResolve(null);
      return;
    }
    const cam = this._camera();
    if (!cam || typeof cam.bindDataResolve !== "function") return;
    cam.bindDataResolve({
      nearestLogicalForTime: (centerTimeMs) => ChartCompositor.findIndexByTimeMs(timesSec, centerTimeMs),
    });
  }

  /**
   * ADR-028/029 D2 — observe → TimeCamera.propose → CameraCommit.
   * @param {object} intent
   * @param {object} snapshot
   */
  _isExtraSlot() {
    return !!(this._slotId && this._slotId !== 'primary' && this._slotId !== 'live');
  }

  _navigateAfterPaint(intent, snapshot) {
    const times = Array.isArray(snapshot?.times) ? snapshot.times : [];
    if (!times.length || typeof TimeCamera === 'undefined') return false;

    this._observeShadowWorld(snapshot);
    this._bindDataResolve(times);
    const tipLogical = times.length - 1;

    const viewport = intent?.viewport;
    const anchor = intent?.anchor;
    // HISTORY TF: centerTime sacred. LIVE TF: keep bar count / spacing / pad — no FreshLive.
    const historyTfRestore = viewport === 'restore'
      && !!anchor
      && Number.isFinite(Number(anchor.centerTimeMs))
      && (anchor.intent === 'HISTORY' || anchor.isAtRightEdge === false);
    const liveTfRestore = viewport === 'restore'
      && !!anchor
      && (anchor.intent === 'LIVE' || anchor.isAtRightEdge === true)
      && Number.isFinite(Number(anchor.visibleBars))
      && Number(anchor.visibleBars) > 0;

    const runPropose = () => {
      this._observeShadowWorld(snapshot);
      this._bindDataResolve(times);

      // ADR-014: preserve = no navigation write after paint.
      // Unspecified viewport is preserve: visibility-only full paints must not FreshLive.
      // Callers that mean LIVE init / TF replace must pass viewport: 'fresh'.
      if (viewport === 'preserve' || viewport == null) return;

      if (viewport === 'fresh'
        || !(anchor && (historyTfRestore || liveTfRestore || anchor.centerTimeMs != null))) {
        if (historyTfRestore) return;
        // Extra Microscope: HISTORY series must keep the inspected time. FreshLive is
        // only the explicit LIVE rebind (viewport: 'fresh').
        if (this._isExtraSlot() && viewport !== 'fresh') return;
        const cam = this._camera();
        if (cam && typeof cam.proposeFreshLive === "function") cam.proposeFreshLive({ tipLogical });
        return;
      }

      const isHistory = anchor.intent === 'HISTORY' || anchor.isAtRightEdge === false;
      const seed = {
        intent: isHistory ? 'HISTORY' : 'LIVE',
        _liveEdge: !isHistory,
        centerTime: anchor.centerTimeMs,
        visibleBars: anchor.visibleBars,
        barSpacing: anchor.barSpacing,
        rightPadding: Number.isFinite(anchor.rightPadding)
          ? anchor.rightPadding
          : anchor.rightOffset,
      };
      const cam = this._camera();
      const ok = cam && typeof cam.proposeAfterData === "function" && cam.proposeAfterData({
        tipLogical,
        timesSec: times,
        seed,
        mode: 'switch',
      });
      // Failed HISTORY restore must not fall back to FreshLive (May → August jump).
      if (!ok && historyTfRestore) return;
    };

    // Debt #80: defer propose until host has layout; still via TimeCamera (no raw LWC).
    if (typeof ViewportManager !== 'undefined'
      && ViewportManager.hostHasLayout
      && !ViewportManager.hostHasLayout(this.chartContext())
      && ViewportManager.whenHostHasLayout) {
      ViewportManager.whenHostHasLayout(this.chartContext(), () => {
        runPropose();
        this._pinSharedTimeView();
      });
      return true;
    }

    runPropose();
    return false;
  }

  /**
   * Capture ViewportAnchor from store times + committed logical VIEW (before prepend).
   * Store time is identity; logicalOffset may be negative (intentional left void).
   * Captures BOTH edges as market-time so post-setData restore does not depend on
   * array-length delta or LWC's auto logical shift.
   * @param {number[]} timesSec
   * @param {{ from: number, to: number }|null|undefined} range
   * @returns {{
   *   anchorTimeMs: number,
   *   rightTimeMs: number,
   *   logicalOffset: number,
   *   rightLogicalOffset: number,
   *   visibleBars: number,
   * }|null}
   */
  static captureViewportAnchor(timesSec, range) {
    if (!Array.isArray(timesSec) || !timesSec.length) return null;
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)
      || !(range.to > range.from)) {
      return null;
    }
    const n = timesSec.length;
    const clampedLeft = Math.max(0, Math.min(n - 1, Math.floor(range.from)));
    const clampedRight = Math.max(0, Math.min(n - 1, Math.floor(range.to)));
    const leftMs = ChartCompositor._chartSecToMs(timesSec[clampedLeft]);
    const rightMs = ChartCompositor._chartSecToMs(timesSec[clampedRight]);
    if (leftMs == null || rightMs == null) return null;
    return {
      anchorTimeMs: leftMs,
      rightTimeMs: rightMs,
      logicalOffset: range.from - clampedLeft,
      rightLogicalOffset: range.to - clampedRight,
      visibleBars: range.to - range.from,
    };
  }

  /** Nearest index in ascending unix-seconds array for target unix-ms. O(log n). */
  static findIndexByTimeMs(timesSec, timeMs) {
    if (!timesSec?.length || timeMs == null || !Number.isFinite(timeMs)) return 0;
    const CDS = typeof ChartDataStore !== 'undefined' ? ChartDataStore : globalThis.ChartDataStore;
    const targetSec = CDS.msToChartSec(timeMs);
    let lo = 0;
    let hi = timesSec.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (Number(timesSec[mid]) < targetSec) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) {
      const prevDelta = Math.abs(Number(timesSec[lo - 1]) - targetSec);
      const currDelta = Math.abs(Number(timesSec[lo]) - targetSec);
      if (prevDelta < currDelta) return lo - 1;
    }
    return lo;
  }

  /** @param {{ from: number, to: number }|null|undefined} range */
  static _isFiniteLogicalRange(range) {
    return range
      && Number.isFinite(range.from)
      && Number.isFinite(range.to)
      && range.to > range.from;
  }

  _ddrFactory() {
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.ddrFactory === 'function') {
      return ChartAdapter.ddrFactory(this.chartContext());
    }
    if (typeof window !== 'undefined') return window.DDRFactory;
    return null;
  }

  _applyDdrPlots(snapshot, intent) {
    const factory = this._ddrFactory();
    if (!factory || !factory.cutoverActive) return 'no-factory';
    const timeframeReplace = intent && intent.timeframeReplace === true;
    factory.hydrateFromColumnar({
      times: snapshot.times,
      plots: snapshot.plots,
      sentinel: typeof DDRFactory !== 'undefined' ? DDRFactory.HISTORY_ABSENT : undefined,
    }, timeframeReplace ? { attachedSeries: true } : undefined);
    let ddr = 'hydrate';
    if (timeframeReplace && typeof factory.applyTimeframeReplace === 'function') {
      factory.applyTimeframeReplace();
      ddr = 'replace';
    } else {
      factory.applyHydratedData();
    }
    this._applyWozduhCrossovers();
    return ddr;
  }

  _applyWozduhCrossovers() {
    if (typeof WozduhCrossovers === 'undefined' || typeof WozduhCrossovers.setEvents !== 'function') return;
    const events = (typeof this._store?.wozduhCrossovers === 'function')
      ? this._store.wozduhCrossovers()
      : [];
    const pane = (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.getPane === 'function')
      ? ChartAdapter.getPane(this.chartContext(), 'wozduh')
      : null;
    if (!pane) return;
    WozduhCrossovers.setEvents(events, pane);
  }

  _visibilityMask() {
    const slotId = this.chartContext();
    if (slotId && slotId !== 'primary' && slotId !== 'live'
      && typeof Workspace !== 'undefined' && typeof Workspace.rsxVisibilityFor === 'function') {
      const slotSettings = Workspace.rsxVisibilityFor(slotId);
      if (slotSettings && typeof rsxVisibilityMask === 'function') {
        return rsxVisibilityMask(slotSettings);
      }
    }
    if (typeof rsxVisibilityMask === 'function' && typeof RsxController !== 'undefined') {
      return rsxVisibilityMask(RsxController.getSettings('live'));
    }
    return 127;
  }

  _markerSeries() {
    const factory = this._ddrFactory();
    if (!factory || typeof factory.getSeries !== 'function') return null;
    return factory.getSeries('line_rsx') || null;
  }

  invalidateAnnotationPaintTarget() {
    this._paintedMarkerSeries = null;
  }

  _annotationPaintNeeded() {
    const mask = this._visibilityMask();
    const series = this._markerSeries();
    const rev = (typeof this._store?.annotationRevision === 'function')
      ? this._store.annotationRevision()
      : -1;
    return !(
      series === this._paintedMarkerSeries
      && rev === this._paintedAnnotationRevision
      && mask === this._paintedVisibilityMask
    );
  }

  _rememberAnnotationPaint() {
    this._paintedAnnotationRevision = (typeof this._store?.annotationRevision === 'function')
      ? this._store.annotationRevision()
      : -1;
    this._paintedVisibilityMask = this._visibilityMask();
    this._paintedMarkerSeries = this._markerSeries();
  }

  _applyAnnotations(storeData) {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.applyLiveAnnotationLayer !== 'function') {
      return;
    }
    const visibilityMask = this._visibilityMask();
    ChartAdapter.applyLiveAnnotationLayer(storeData, {
      visibilityMask,
      context: this.chartContext(),
      factory: this._ddrFactory(),
    });
    this._rememberAnnotationPaint();
  }

  static snapshotToStoreData(snapshot, annotationMap) {
    const columnar = {
      times: snapshot.times,
      candles: snapshot.candles,
    };
    const candles = typeof columnarToCandles === 'function'
      ? columnarToCandles(columnar)
      : [];
    const map = annotationMap instanceof Map
      ? annotationMap
      : ChartCompositor._annotationMapFromList(snapshot.annotations);
    return {
      candles,
      osc: [],
      annotations: snapshot.annotations || [],
      annotationMap: map,
    };
  }

  /** Known chart seconds → geometry ms. Delegates to ChartDataStore.secToMs. */
  static _chartSecToMs(sec) {
    const s = Number(sec);
    if (!Number.isFinite(s)) return null;
    const CDS = typeof ChartDataStore !== 'undefined' ? ChartDataStore : globalThis.ChartDataStore;
    return CDS.secToMs(s);
  }

  static _annotationMapFromList(annotations) {
    const map = new Map();
    if (!Array.isArray(annotations)) return map;
    for (const ann of annotations) {
      const raw = ann?.time ?? ann?.Time;
      const ms = ChartCompositor._chartSecToMs(raw);
      if (ms == null) continue;
      map.set(ms, { ...ann, timeMs: ms });
    }
    return map;
  }
}

if (typeof window !== 'undefined') {
  window.ChartCompositor = ChartCompositor;
}

if (typeof module !== 'undefined' && module.exports) {
  if (typeof globalThis.ChartDataStore === 'undefined') {
    globalThis.ChartDataStore = require('./store.js').ChartDataStore;
  }
  module.exports = { ChartCompositor };
}
