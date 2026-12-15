/**
 * CHAPTER 2B — one-shot Sync to Star.
 * Coordinates existing TimeCamera instances. Does not own Star identity or cameras.
 * Selection, Prev/Next, and timeframe changes do not call sync.
 */
const StarSync = (() => {
  const unchecked = Object.create(null);
  const guides = Object.create(null);
  let listenersBound = false;
  const slotBusy = Object.create(null);
  const REASON = {
    none: 'no-star',
    outside: 'outside',
    gap: 'gap',
    unavailable: 'unavailable',
    skipped: 'skipped',
    ok: 'ok',
  };

  function intervalMs(tf) {
    const raw = String(tf || '').trim();
    // TimeNormalizer maps unknown labels to 1m. Sync must not inherit that default.
    if (!raw || !/^(\d+)(ticks?|[smhdwM])$/i.test(raw)) return null;
    if (typeof TimeNormalizer !== 'undefined' && typeof TimeNormalizer.getIntervalMs === 'function') {
      const n = Number(TimeNormalizer.getIntervalMs(raw));
      if (Number.isFinite(n) && n > 0) return n;
    }
    if (typeof getIntervalMs === 'function') {
      const n = Number(getIntervalMs(raw));
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  }

  function timesFromStore(store) {
    if (!store) return null;
    if (typeof store.timesSec === 'function') {
      const times = store.timesSec();
      return Array.isArray(times) && times.length ? times : [];
    }
    return null;
  }

  /**
   * Containing bar for an absolute Unix-ms timestamp on this series.
   * timesSec are candle open times in LWC unix seconds.
   */
  function containingIndex(timesSec, decisionAtMs, barMs) {
    if (!Array.isArray(timesSec) || !timesSec.length) {
      return { ok: false, reason: REASON.unavailable };
    }
    const t = Number(decisionAtMs);
    const iv = Number(barMs);
    if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(iv) || iv <= 0) {
      return { ok: false, reason: REASON.unavailable };
    }
    const firstOpen = Number(timesSec[0]) * 1000;
    const lastOpen = Number(timesSec[timesSec.length - 1]) * 1000;
    if (!Number.isFinite(firstOpen) || !Number.isFinite(lastOpen)) {
      return { ok: false, reason: REASON.unavailable };
    }
    if (t < firstOpen || t >= lastOpen + iv) {
      return { ok: false, reason: REASON.outside };
    }
    let lo = 0;
    let hi = timesSec.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (Number(timesSec[mid]) * 1000 <= t) lo = mid;
      else hi = mid - 1;
    }
    const openMs = Number(timesSec[lo]) * 1000;
    if (!Number.isFinite(openMs)) return { ok: false, reason: REASON.unavailable };
    if (t >= openMs && t < openMs + iv) {
      return { ok: true, index: lo, openMs };
    }
    return { ok: false, reason: REASON.gap };
  }

  function cameraFor(slotId) {
    if (typeof TimeCamera === 'undefined') return null;
    if (typeof TimeCamera.for === 'function') return TimeCamera.for(slotId);
    return slotId === 'primary' || slotId == null || slotId === 'live' ? TimeCamera : null;
  }

  function visibleBarsOf(cam) {
    if (!cam || typeof cam.getCanonicalVisibleRange !== 'function') return null;
    const range = cam.getCanonicalVisibleRange();
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return null;
    const width = range.to - range.from;
    if (!Number.isFinite(width) || width <= 0) return null;
    return width;
  }

  function barSpacingOf(cam) {
    if (!cam || typeof cam.getCanonical !== 'function') return null;
    const n = Number(cam.getCanonical().barSpacing);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function slotIds() {
    if (typeof Workspace !== 'undefined' && typeof Workspace.slots === 'function') {
      return Workspace.slots();
    }
    return ['primary'];
  }

  function slotTf(id) {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function') {
      return String(ChartSlot.timeframe(id) || '');
    }
    if (id === 'primary' && typeof window !== 'undefined' && window.currentTf) {
      return String(window.currentTf);
    }
    return '';
  }

  function pruneUnchecked() {
    const open = Object.create(null);
    slotIds().forEach((id) => { open[id] = true; });
    Object.keys(unchecked).forEach((id) => {
      if (!open[id]) delete unchecked[id];
    });
  }

  function isChecked(id) {
    return unchecked[id] !== true;
  }

  function setChecked(id, checked) {
    if (checked) delete unchecked[id];
    else unchecked[id] = true;
    return isChecked(id);
  }

  function labelsFor(ids) {
    const counts = Object.create(null);
    ids.forEach((id) => {
      const tf = slotTf(id) || id;
      counts[tf] = (counts[tf] || 0) + 1;
    });
    return ids.map((id) => {
      const tf = slotTf(id) || id;
      const label = counts[tf] > 1 ? tf + ' · ' + id : tf;
      return { id, tf, label, checked: isChecked(id) };
    });
  }

  function listTargets() {
    pruneUnchecked();
    return labelsFor(slotIds());
  }

  function storeFor(id) {
    if (typeof Workspace !== 'undefined' && typeof Workspace.storeFor === 'function') {
      return Workspace.storeFor(id);
    }
    return null;
  }

  function selectedDecisionAt() {
    if (typeof StarResearch === 'undefined' || typeof StarResearch.getState !== 'function') return null;
    const n = Number(StarResearch.getState().decisionAt);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function hasSelectedStar() {
    if (typeof StarResearch === 'undefined' || typeof StarResearch.getState !== 'function') return false;
    return StarResearch.getState().index != null;
  }

  function desiredRange(centerLogical, bars) {
    const half = bars / 2;
    let from = centerLogical - half;
    let to = centerLogical + half;
    if (from < 0) {
      to -= from;
      from = 0;
    }
    return { from, to };
  }

  function sameRange(a, b) {
    return !!(a && b
      && Math.abs(a.from - b.from) < 0.51
      && Math.abs(a.to - b.to) < 0.51);
  }

  function alreadyAtTarget(cam, centerLogical, bars) {
    const range = cam && typeof cam.getCanonicalVisibleRange === 'function'
      ? cam.getCanonicalVisibleRange()
      : null;
    if (!range || !Number.isFinite(centerLogical) || !Number.isFinite(bars)) return false;
    return sameRange(range, desiredRange(centerLogical, bars));
  }

  function moveCamera(slotId, timesSec, hit, bars) {
    const cam = cameraFor(slotId);
    if (!cam || typeof cam.proposeAfterData !== 'function') return false;
    const seed = {
      intent: 'HISTORY',
      centerTime: hit.openMs,
      visibleBars: bars,
    };
    const spacing = barSpacingOf(cam);
    if (spacing != null) seed.barSpacing = spacing;
    const ok = cam.proposeAfterData({
      mode: 'switch',
      tipLogical: timesSec.length - 1,
      timesSec,
      seed,
    });
    if (ok) return true;
    const want = desiredRange(hit.index, bars);
    if (alreadyAtTarget(cam, hit.index, bars)) {
      const lwc = typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.getVisibleLogicalRange === 'function'
        ? ChartAdapter.getVisibleLogicalRange(slotId)
        : null;
      if (!lwc || sameRange(lwc, want)) return true;
      if (typeof cam.commit === 'function') {
        return !!cam.commit({
          visibleRange: want,
          sourceHostId: 'system',
        }, { force: true });
      }
      return true;
    }
    return false;
  }

  function reasonLabel(reason) {
    if (reason === REASON.outside) return 'outside available history';
    if (reason === REASON.gap) return 'historical gap';
    if (reason === REASON.unavailable) return 'chart data unavailable';
    if (reason === REASON.none) return 'no Star selected';
    return reason;
  }

  function formatReport(items) {
    if (!items || !items.length) return '';
    if (items.length === 1 && items[0].reason === REASON.none) return 'Select a Star.';
    const ok = items.filter((item) => item.reason === REASON.ok).map((item) => item.label);
    const bad = items.filter((item) => item.reason !== REASON.ok && item.reason !== REASON.skipped);
    const parts = [];
    if (ok.length) parts.push('Synced ' + ok.join(', '));
    bad.forEach((item) => {
      parts.push(item.label + ' — ' + reasonLabel(item.reason));
    });
    return parts.join('. ');
  }

  function isPrimarySlot(id) {
    return id === 'primary' || id === 'live';
  }

  function applyLine(slotId, payload) {
    if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.setStarSyncLine !== 'function') return false;
    return ChartAdapter.setStarSyncLine(slotId, payload);
  }

  function clearGuide(slotId) {
    delete guides[slotId];
    applyLine(slotId, null);
  }

  function rememberView(slotId, range, width) {
    const g = guides[slotId];
    if (!g) return;
    if (Number.isFinite(Number(width))) g.width = Number(width);
    if (range && Number.isFinite(range.from) && Number.isFinite(range.to)) {
      g.from = range.from;
      g.to = range.to;
    }
  }

  function setGuide(slotId, decisionAt, openMs, width) {
    const cam = cameraFor(slotId);
    const range = cam && typeof cam.getCanonicalVisibleRange === 'function'
      ? cam.getCanonicalVisibleRange()
      : null;
    const w = Number.isFinite(Number(width))
      ? Number(width)
      : (range && Number.isFinite(range.to) && Number.isFinite(range.from) ? range.to - range.from : null);
    guides[slotId] = {
      decisionAt: Number(decisionAt),
      openMs: Number(openMs),
      width: Number.isFinite(w) ? w : null,
      from: range && Number.isFinite(range.from) ? range.from : null,
      to: range && Number.isFinite(range.to) ? range.to : null,
    };
    applyLine(slotId, { decisionAt: guides[slotId].decisionAt, openMs: guides[slotId].openMs });
  }

  function guideState() {
    const out = {};
    Object.keys(guides).forEach((id) => {
      out[id] = {
        decisionAt: guides[id].decisionAt,
        openMs: guides[id].openMs,
        width: guides[id].width,
      };
    });
    return out;
  }

  function noteUserView(slotId, range) {
    const id = typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function'
      ? ChartSlot.resolveId(slotId)
      : String(slotId || 'primary');
    if (isPrimarySlot(id)) return false;
    if (!guides[id]) return false;
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return false;
    const width = range.to - range.from;
    if (!Number.isFinite(width) || width <= 0) return false;
    const prev = guides[id].width;
    if (prev != null && Math.abs(width - prev) < 0.51) {
      const committed = { from: guides[id].from, to: guides[id].to };
      // Same-width HISTORY echo after Sync is not a user pan.
      if (committed.from != null && sameRange(range, committed)) return false;
      clearGuide(id);
      return true;
    }
    rememberView(id, range, width);
    return false;
  }

  function followSelectedStar() {
    const decisionAt = selectedDecisionAt();
    if (decisionAt == null || !hasSelectedStar()) {
      Object.keys(guides).forEach((id) => clearGuide(id));
      return;
    }
    Object.keys(guides).slice().forEach((id) => {
      const store = storeFor(id);
      const times = timesFromStore(store);
      const iv = intervalMs(slotTf(id));
      const hit = containingIndex(times || [], decisionAt, iv);
      if (!hit.ok) {
        clearGuide(id);
        return;
      }
      setGuide(id, decisionAt, hit.openMs, guides[id] && guides[id].width);
    });
  }

  function paintEnabled() {
    if (typeof document === 'undefined') return;
    const on = hasSelectedStar();
    document.querySelectorAll('#star-sync, [data-star-sync-global]').forEach((el) => {
      el.disabled = !on;
    });
    document.querySelectorAll('[data-slot-star-sync]').forEach((el) => {
      el.disabled = !on;
    });
  }

  function placePop() {
    if (typeof document === 'undefined') return;
    const gear = document.getElementById('star-sync-gear');
    const pop = document.getElementById('star-sync-pop');
    const bar = document.querySelector('#star-inspection .star-inspection-bar');
    if (!gear || !pop || !bar || typeof gear.getBoundingClientRect !== 'function') return;
    const g = gear.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    pop.style.left = Math.max(4, Math.round(g.left - b.left)) + 'px';
  }

  function paintChecklist() {
    if (typeof document === 'undefined') return;
    const pop = document.getElementById('star-sync-pop');
    if (!pop) return;
    const targets = listTargets();
    pop.innerHTML = targets.map((item) => {
      return '<label class="star-sync-item">' +
        '<input type="checkbox" data-star-sync-slot="' + item.id + '"' +
        (item.checked ? ' checked' : '') + '>' +
        '<span>' + item.label + '</span></label>';
    }).join('');
    placePop();
  }

  function syncOne(target, decisionAt) {
    if (!target.checked) {
      return { id: target.id, label: target.label, reason: REASON.skipped, moved: false };
    }
    const store = storeFor(target.id);
    const times = timesFromStore(store);
    if (!times) {
      return { id: target.id, label: target.label, reason: REASON.unavailable, moved: false };
    }
    if (!times.length) {
      return { id: target.id, label: target.label, reason: REASON.unavailable, moved: false };
    }
    const iv = intervalMs(target.tf);
    const hit = containingIndex(times, decisionAt, iv);
    if (!hit.ok) {
      return { id: target.id, label: target.label, reason: hit.reason, moved: false };
    }
    const cam = cameraFor(target.id);
    const bars = visibleBarsOf(cam);
    if (bars == null) {
      return { id: target.id, label: target.label, reason: REASON.unavailable, moved: false };
    }
    const before = cam && cam.getCanonicalVisibleRange ? cam.getCanonicalVisibleRange() : null;
    const moved = moveCamera(target.id, times, hit, bars);
    if (!moved) {
      return { id: target.id, label: target.label, reason: REASON.unavailable, moved: false };
    }
    const after = cam && cam.getCanonicalVisibleRange ? cam.getCanonicalVisibleRange() : null;
    const changed = !before || !after
      || before.from !== after.from
      || before.to !== after.to;
    return {
      id: target.id,
      label: target.label,
      reason: REASON.ok,
      moved: changed,
      index: hit.index,
      openMs: hit.openMs,
      visibleBars: bars,
    };
  }

  function applySyncItems(decisionAt, items) {
    const okIds = Object.create(null);
    items.forEach((item) => {
      if (item.reason === REASON.ok) okIds[item.id] = item;
    });
    slotIds().forEach((id) => {
      const item = okIds[id];
      if (item) {
        const cam = cameraFor(id);
        const width = visibleBarsOf(cam);
        setGuide(id, decisionAt, item.openMs, width);
      } else {
        clearGuide(id);
      }
    });
    return { ok: items.some((item) => item.reason === REASON.ok), items };
  }

  function sync() {
    const decisionAt = selectedDecisionAt();
    if (decisionAt == null || !hasSelectedStar()) {
      const items = [{ id: null, label: '', reason: REASON.none, moved: false }];
      return { ok: false, items };
    }
    return applySyncItems(decisionAt, listTargets().map((target) => syncOne(target, decisionAt)));
  }

  async function coverExtraIfOutside(target, decisionAt, item) {
    if (item.reason !== REASON.outside || isPrimarySlot(target.id)) return item;
    if (typeof Workspace === 'undefined' || typeof Workspace.enterStarHistory !== 'function') {
      return item;
    }
    const island = await Workspace.enterStarHistory(target.id, decisionAt);
    if (!island || !island.ok) return item;
    const store = storeFor(target.id);
    if (store && typeof store.invariantOk === 'function' && !store.invariantOk()) {
      return {
        id: target.id,
        label: target.label,
        reason: REASON.unavailable,
        moved: false,
      };
    }
    return syncOne(target, decisionAt);
  }

  function applyGuideForSlot(decisionAt, item) {
    if (!item || !item.id || item.reason !== REASON.ok) return;
    const cam = cameraFor(item.id);
    const width = visibleBarsOf(cam);
    setGuide(item.id, decisionAt, item.openMs, width);
  }

  async function syncSlot(slotId) {
    const id = typeof ChartSlot !== 'undefined' && typeof ChartSlot.resolveId === 'function'
      ? ChartSlot.resolveId(slotId)
      : String(slotId || '');
    if (!id || isPrimarySlot(id)) {
      return { ok: false, items: [{ id: id || null, label: '', reason: REASON.skipped, moved: false }] };
    }
    const decisionAt = selectedDecisionAt();
    if (decisionAt == null || !hasSelectedStar()) {
      return { ok: false, items: [{ id, label: '', reason: REASON.none, moved: false }] };
    }
    if (slotBusy[id]) {
      return { ok: false, items: [{ id, label: '', reason: REASON.unavailable, moved: false }] };
    }
    const listed = labelsFor([id])[0];
    if (!listed) {
      return { ok: false, items: [{ id, label: '', reason: REASON.unavailable, moved: false }] };
    }
    const target = {
      id: listed.id,
      tf: listed.tf,
      label: listed.label,
      checked: true,
    };
    slotBusy[id] = true;
    try {
      let item = syncOne(target, decisionAt);
      item = await coverExtraIfOutside(target, decisionAt, item);
      applyGuideForSlot(decisionAt, item);
      return { ok: item.reason === REASON.ok, items: [item] };
    } finally {
      delete slotBusy[id];
    }
  }

  async function syncAsync() {
    const decisionAt = selectedDecisionAt();
    if (decisionAt == null || !hasSelectedStar()) {
      const items = [{ id: null, label: '', reason: REASON.none, moved: false }];
      return { ok: false, items };
    }
    const items = [];
    const targets = listTargets();
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      let item = syncOne(target, decisionAt);
      item = await coverExtraIfOutside(target, decisionAt, item);
      items.push(item);
    }
    return applySyncItems(decisionAt, items);
  }

  function bindUi() {
    if (typeof document === 'undefined') return;
    const gear = document.getElementById('star-sync-gear');
    const pop = document.getElementById('star-sync-pop');
    document.querySelectorAll('#star-sync, [data-star-sync-global]').forEach((btn) => {
      if (btn.dataset.starSync) return;
      btn.dataset.starSync = '1';
      btn.addEventListener('click', () => { void syncAsync(); });
    });
    if (gear && pop && !gear.dataset.starSync) {
      gear.dataset.starSync = '1';
      gear.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const open = pop.hidden;
        if (open) paintChecklist();
        pop.hidden = !open;
        if (!pop.hidden) placePop();
        gear.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      pop.addEventListener('click', (ev) => ev.stopPropagation());
      pop.addEventListener('change', (ev) => {
        const input = ev.target;
        if (!input || !input.getAttribute) return;
        const id = input.getAttribute('data-star-sync-slot');
        if (!id) return;
        setChecked(id, !!input.checked);
      });
      document.addEventListener('click', () => {
        pop.hidden = true;
        gear.setAttribute('aria-expanded', 'false');
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        pop.hidden = true;
        gear.setAttribute('aria-expanded', 'false');
      });
    }
    paintEnabled();
  }

  function init() {
    bindUi();
    if (listenersBound) return;
    listenersBound = true;
    if (typeof StarResearch !== 'undefined' && typeof StarResearch.onSelected === 'function') {
      StarResearch.onSelected(() => {
        paintEnabled();
        followSelectedStar();
      });
    }
    if (typeof Workspace !== 'undefined' && typeof Workspace.onOrderChange === 'function') {
      Workspace.onOrderChange(() => {
        pruneUnchecked();
        const open = Object.create(null);
        slotIds().forEach((id) => { open[id] = true; });
        Object.keys(guides).forEach((id) => {
          if (!open[id]) delete guides[id];
        });
        const pop = typeof document !== 'undefined' ? document.getElementById('star-sync-pop') : null;
        if (pop && !pop.hidden) paintChecklist();
        paintEnabled();
      });
    }
  }

  function _resetForTests() {
    Object.keys(unchecked).forEach((k) => { delete unchecked[k]; });
    Object.keys(guides).forEach((k) => { delete guides[k]; });
    Object.keys(slotBusy).forEach((k) => { delete slotBusy[k]; });
    listenersBound = false;
  }

  return {
    init,
    sync,
    syncAsync,
    syncSlot,
    listTargets,
    setChecked,
    isChecked,
    containingIndex,
    formatReport,
    noteUserView,
    guideState,
    REASON,
    _resetForTests,
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => StarSync.init());
  } else {
    StarSync.init();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = StarSync;
}
