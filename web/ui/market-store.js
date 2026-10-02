/**
 * CHART-SLOT-KEY-V1. Market series keyed by symbol/timeframe.
 * This chapter keeps one ColumnarStore and rekeys it when primary TF changes.
 */
const MarketStore = (() => {
  const stores = Object.create(null);

  function key(symbol, tf) {
    return String(symbol || '') + '/' + String(tf || '');
  }

  function register(symbol, tf, store) {
    if (!store) return null;
    stores[key(symbol, tf)] = store;
    return store;
  }

  function peek(symbol, tf) {
    return stores[key(symbol, tf)] || null;
  }

  function get(symbol, tf) {
    const k = key(symbol, tf);
    if (!stores[k]) {
      if (typeof ColumnarStore === 'undefined') return null;
      stores[k] = new ColumnarStore();
    }
    return stores[k];
  }

  function has(symbol, tf) {
    return Object.prototype.hasOwnProperty.call(stores, key(symbol, tf));
  }

  function keys() {
    return Object.keys(stores);
  }

  function rekey(fromSymbol, fromTf, toSymbol, toTf, opts) {
    const from = key(fromSymbol, fromTf);
    const to = key(toSymbol, toTf);
    if (from === to) return stores[from] || null;
    const existing = stores[from];
    if (!existing) return get(toSymbol, toTf);
    if (opts && opts.keepSource) {
      return get(toSymbol, toTf);
    }
    stores[to] = existing;
    delete stores[from];
    return existing;
  }

  function _resetForTests() {
    Object.keys(stores).forEach((k) => { delete stores[k]; });
  }

  return { key, get, peek, has, keys, register, rekey, _resetForTests };
})();

if (typeof window !== 'undefined') window.MarketStore = MarketStore;
if (typeof module !== 'undefined' && module.exports) module.exports = MarketStore;
