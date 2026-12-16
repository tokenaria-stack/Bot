/**
 * CHART-SLOT-KEY-V1. One runtime slot: primary.
 * live is an alias of primary, not a second chart.
 */
const ChartSlot = (() => {
  const PRIMARY = 'primary';

  function resolveId(id) {
    if (id == null || id === '' || id === 'live') return PRIMARY;
    return String(id);
  }

  const slots = Object.create(null);
  slots[PRIMARY] = { id: PRIMARY, symbol: 'BTCUSDT', timeframe: '15m' };

  function get(id) {
    return slots[resolveId(id)] || null;
  }

  function ids() {
    return Object.keys(slots);
  }

  function timeframe(id) {
    const s = get(id);
    return s ? s.timeframe : '';
  }

  function symbol(id) {
    const s = get(id);
    return s ? s.symbol : '';
  }

  function setTimeframe(id, tf, opts) {
    const s = get(id);
    if (!s) return '';
    const next = String(tf || '');
    if (!next || next === s.timeframe) return s.timeframe;
    const prev = s.timeframe;
    s.timeframe = next;
    const keep = (opts && opts.keepSource === true) || ids().some((other) => {
      if (other === s.id) return false;
      const o = slots[other];
      return o && o.symbol === s.symbol && o.timeframe === prev;
    });
    if (typeof MarketStore !== 'undefined' && typeof MarketStore.rekey === 'function') {
      MarketStore.rekey(s.symbol, prev, s.symbol, next, { keepSource: keep });
    }
    if (typeof Workspace !== 'undefined' && typeof Workspace.syncSlotHeaders === 'function') {
      Workspace.syncSlotHeaders();
    }
    return s.timeframe;
  }

  function ensure(id, opts) {
    const sid = resolveId(id);
    if (slots[sid]) {
      if (opts && opts.timeframe) slots[sid].timeframe = String(opts.timeframe);
      if (opts && opts.symbol) slots[sid].symbol = String(opts.symbol);
      return slots[sid];
    }
    slots[sid] = {
      id: sid,
      symbol: (opts && opts.symbol) || 'BTCUSDT',
      timeframe: (opts && opts.timeframe) || '1h',
    };
    return slots[sid];
  }

  function destroy(id) {
    const sid = resolveId(id);
    if (sid === PRIMARY) return false;
    if (!slots[sid]) return false;
    delete slots[sid];
    return true;
  }

  function marketKey(id) {
    const s = get(id);
    if (!s) return null;
    return { symbol: s.symbol, timeframe: s.timeframe };
  }

  function bindWindowTf(win) {
    if (!win || typeof Object.defineProperty !== 'function') return;
    const desc = Object.getOwnPropertyDescriptor(win, 'currentTf');
    if (desc && desc.get && desc.set) return;
    let initial = '15m';
    if (desc && !desc.get && Object.prototype.hasOwnProperty.call(win, 'currentTf') && win.currentTf) {
      initial = String(win.currentTf);
    }
    slots[PRIMARY].timeframe = initial;
    Object.defineProperty(win, 'currentTf', {
      configurable: true,
      enumerable: true,
      get() { return slots[PRIMARY].timeframe; },
      set(v) { setTimeframe(PRIMARY, v); },
    });
  }

  function init(opts) {
    if (opts && opts.timeframe) slots[PRIMARY].timeframe = String(opts.timeframe);
    if (opts && opts.symbol) slots[PRIMARY].symbol = String(opts.symbol);
    if (typeof window !== 'undefined') bindWindowTf(window);
  }

  function _resetForTests() {
    Object.keys(slots).forEach((k) => { delete slots[k]; });
    slots[PRIMARY] = { id: PRIMARY, symbol: 'BTCUSDT', timeframe: '15m' };
  }

  return {
    PRIMARY,
    resolveId,
    get,
    ids,
    timeframe,
    symbol,
    setTimeframe,
    ensure,
    destroy,
    marketKey,
    init,
    bindWindowTf,
    _resetForTests,
  };
})();

if (typeof window !== 'undefined') {
  window.ChartSlot = ChartSlot;
  ChartSlot.bindWindowTf(window);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ChartSlot;
}
