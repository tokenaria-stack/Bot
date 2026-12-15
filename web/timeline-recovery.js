/**
 * TimelineRecovery — ADR-018 + TIMELINE-RECOVERY-STATE-1.
 * FSM: LIVE | HEALING only. snapshotRequired is a local distrust bit, not a third state.
 * Watchdog arms only while Master is unpublishable (HEALING).
 *
 * @typedef {object} TimelineRecoveryOptions
 * @property {() => void} [onEnter] HEALING enter (buffer ticks)
 * @property {(ctx: { generation: number, reason: string }) => void} [onReplaceSnapshot]
 * @property {() => void} [onRetry] watchdog Retry — same recovery contract, not fake LIVE
 * @property {number} [watchdogMs] default 25000
 */
(function (global) {
  'use strict';

  const STATE_LIVE = 'LIVE';
  const STATE_HEALING = 'HEALING';
  const DEFAULT_WATCHDOG_MS = 25000;

  function logInfo(...args) {
    try { console.log(...args); } catch (_) { /* node/jsc without console */ }
  }
  function logWarn(...args) {
    try { console.warn(...args); } catch (_) { /* */ }
  }
  function logError(...args) {
    try { console.error(...args); } catch (_) { /* */ }
  }

  function resolveBadgeEl() {
    return typeof document !== 'undefined'
      ? document.getElementById('timeline-sync-badge')
      : null;
  }

  function setBadge(visible, text, opts) {
    const el = resolveBadgeEl();
    if (!el) return;
    const retry = !!(opts && opts.retry);
    const busy = !!(opts && opts.busy);
    if (!visible) {
      el.hidden = true;
      el.classList.remove('is-stalled', 'is-busy');
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.classList.toggle('is-stalled', retry);
    el.classList.toggle('is-busy', busy);
    el.textContent = text || 'Synchronizing…';
  }

  /**
   * @param {TimelineRecoveryOptions} [options]
   */
  function create(options = {}) {
    const onEnter = typeof options.onEnter === 'function' ? options.onEnter : null;
    const onReplaceSnapshot = typeof options.onReplaceSnapshot === 'function'
      ? options.onReplaceSnapshot
      : null;
    const onRetry = typeof options.onRetry === 'function' ? options.onRetry : null;
    const watchdogMs = Number.isFinite(options.watchdogMs) && options.watchdogMs > 0
      ? Math.floor(options.watchdogMs)
      : DEFAULT_WATCHDOG_MS;

    let state = STATE_LIVE;
    let enteredAt = 0;
    let watchdogTimer = null;
    let lastReason = '';
    let snapshotRequired = false;
    let recoveryGeneration = 0;
    let retryBusy = false;
    let exchangePhase = '';

    function paintBadge() {
      if (state !== STATE_HEALING) {
        unbindRetryControl();
        setBadge(false);
        return;
      }
      bindRetryControl();
      if (exchangePhase === 'up') {
        setBadge(true, 'Synchronizing… — Retry to connect', { retry: true, busy: retryBusy });
        return;
      }
      if (exchangePhase === 'offline' && !retryBusy) {
        setBadge(true, 'Offline — Retry to connect', { retry: true, busy: false });
        return;
      }
      setBadge(true, 'Connecting… — Retry to connect', { retry: true, busy: true });
    }

    function clearWatchdog() {
      if (watchdogTimer != null) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    }

    function onRetryClick() {
      retry();
    }

    function onRetryKey(ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        retry();
      }
    }

    function unbindRetryControl() {
      const el = resolveBadgeEl();
      if (!el) return;
      el.removeEventListener('click', onRetryClick);
      el.removeEventListener('keydown', onRetryKey);
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
    }

    function bindRetryControl() {
      const el = resolveBadgeEl();
      if (!el) return;
      unbindRetryControl();
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.addEventListener('click', onRetryClick);
      el.addEventListener('keydown', onRetryKey);
    }

    function clearHealingUi() {
      clearWatchdog();
      unbindRetryControl();
      retryBusy = false;
      exchangePhase = '';
      state = STATE_LIVE;
      enteredAt = 0;
      setBadge(false);
    }

    function retry() {
      if (retryBusy) return;
      retryBusy = true;
      snapshotRequired = true;
      lastReason = 'manual_retry';
      recoveryGeneration += 1;
      if (exchangePhase !== 'up') {
        exchangePhase = 'connecting';
      }
      if (state !== STATE_HEALING) {
        state = STATE_HEALING;
        enteredAt = Date.now();
      }
      paintBadge();
      armWatchdog();
      try { onRetry?.(); } catch (err) {
        logError('[Timeline] onRetry failed:', err);
      }
    }

    function setExchangePhase(phase) {
      const p = String(phase || '');
      if (p === 'up') {
        exchangePhase = 'up';
        retryBusy = false;
        if (state === STATE_HEALING) {
          lastReason = 'exchange_up';
          paintBadge();
        }
        return;
      }
      if (p === 'connecting' || p === 'offline') {
        exchangePhase = p;
        if (p === 'offline') retryBusy = false;
        snapshotRequired = true;
        lastReason = 'exchange_' + p;
        if (state !== STATE_HEALING) {
          enter('exchange_' + p);
          return;
        }
        paintBadge();
      }
    }

    function armWatchdog() {
      clearWatchdog();
      watchdogTimer = setTimeout(() => {
        watchdogTimer = null;
        if (state !== STATE_HEALING) return;
        retryBusy = false;
        if (exchangePhase !== 'up') exchangePhase = 'offline';
        logWarn('[Timeline] WATCHDOG', { reason: lastReason, watchdogMs });
        paintBadge();
      }, watchdogMs);
    }

    function markSnapshotRequired(reason) {
      const why = String(reason || lastReason || 'unknown');
      snapshotRequired = true;
      lastReason = why;
      recoveryGeneration += 1;
      return recoveryGeneration;
    }

    function enter(reason) {
      const why = String(reason || 'unknown');
      snapshotRequired = true;
      lastReason = why;
      if (state === STATE_HEALING) {
        logInfo('[Timeline] duplicate enter ignored', { reason: why });
        return false;
      }
      state = STATE_HEALING;
      enteredAt = Date.now();
      logInfo('[Timeline] ENTER healing', { reason: why });
      paintBadge();
      armWatchdog();
      try { onEnter?.(); } catch (err) {
        logError('[Timeline] onEnter failed:', err);
      }
      return true;
    }

    /**
     * Current Master bool. Returns action for the dashboard owner.
     * @returns {{ action: 'observe'|'replace'|'heal', generation: number, reason: string, snapshotRequired: boolean }}
     */
    function onTimelineState(publishable) {
      const ok = publishable === true;
      if (!ok) {
        snapshotRequired = true;
        enter(lastReason || 'master_unpublishable');
        return {
          action: 'heal',
          generation: recoveryGeneration,
          reason: lastReason,
          snapshotRequired: true,
        };
      }
      if (!snapshotRequired) {
        return {
          action: 'observe',
          generation: recoveryGeneration,
          reason: lastReason,
          snapshotRequired: false,
        };
      }
      if (state === STATE_HEALING) {
        clearHealingUi();
        logInfo('[Timeline] EXIT healing (snapshot replace; Master publishable)');
      }
      return {
        action: 'replace',
        generation: recoveryGeneration,
        reason: lastReason,
        snapshotRequired: true,
      };
    }

    function snapshotCommitted(generation) {
      if (generation !== recoveryGeneration) return false;
      snapshotRequired = false;
      if (state === STATE_HEALING) {
        clearHealingUi();
        logInfo('[Timeline] EXIT healing');
      }
      return true;
    }

    function requestReplace(generation) {
      try {
        onReplaceSnapshot?.({ generation, reason: lastReason });
      } catch (err) {
        logError('[Timeline] onReplaceSnapshot failed:', err);
      }
    }

    function isHealing() {
      return state === STATE_HEALING;
    }

    function isSnapshotRequired() {
      return snapshotRequired;
    }

    function currentGeneration() {
      return recoveryGeneration;
    }

    function lastRecoveryReason() {
      return lastReason;
    }

    /** Test / diagnostics */
    function _debugState() {
      return {
        state,
        enteredAt,
        lastReason,
        snapshotRequired,
        recoveryGeneration,
        watchdogArmed: watchdogTimer != null,
        exchangePhase,
        retryBusy,
      };
    }

    return {
      enter,
      setExchangePhase,
      markSnapshotRequired,
      onTimelineState,
      snapshotCommitted,
      requestReplace,
      isHealing,
      isSnapshotRequired,
      currentGeneration,
      lastRecoveryReason,
      retry,
      _debugState,
      STATE_LIVE,
      STATE_HEALING,
    };
  }

  const TimelineRecovery = { create, STATE_LIVE, STATE_HEALING, DEFAULT_WATCHDOG_MS };
  global.TimelineRecovery = TimelineRecovery;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TimelineRecovery;
  }
})(typeof window !== 'undefined' ? window : globalThis);
