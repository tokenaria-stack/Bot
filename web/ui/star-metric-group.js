/**
 * Shared father/child metric rows.
 * Three rows per line: the line, slope, acceleration. No value child.
 * Column 2 is the triangle on the father and the color square on the child.
 */
const StarMetricGroup = (() => {
  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function classifyLeaf(leaf) {
    if (/Accel$/.test(leaf)) return { role: 'accel', stem: leaf.replace(/Accel$/, '') };
    if (/Slope$/.test(leaf)) return { role: 'slope', stem: leaf.replace(/Slope$/, '') };
    if (leaf === 'rsxMinus') return { role: 'minus', stem: 'rsx' };
    return { role: 'level', stem: leaf };
  }

  function splitId(id) {
    const raw = String(id || '');
    const i = raw.lastIndexOf('.');
    if (i < 0) return { prefix: '', leaf: raw };
    return { prefix: raw.slice(0, i + 1), leaf: raw.slice(i + 1) };
  }

  function childLabel(role) {
    if (role === 'slope') return 'slope';
    if (role === 'accel') return 'acceleration';
    if (role === 'minus') return 'minus signal';
    return role;
  }

  const NATIVE_BANDS = ['wozduh', 'rsx', 'rsi_close'];
  const BAND_LABELS = {
    wozduh: 'Wozduh',
    rsi_close: 'RSI',
    rsx: 'RSX',
    relations: 'Relations',
    tv: 'TV',
  };
  const TF_ORDER = ['15m', '1h', '4h', 'Daily'];

  function displayTf(tf) {
    if (tf === 'Daily' || tf === 'daily') return '1D';
    return String(tf || '');
  }

  function bandLabel(band) {
    if (BAND_LABELS[band]) return BAND_LABELS[band];
    return String(band || '');
  }

  function bandFromCatalogId(id) {
    const s = String(id || '');
    if (s.indexOf('H1RSX.') === 0 || s.indexOf('H4RSX.') === 0 || s.indexOf('D1RSX.') === 0) return 'rsx';
    if (s === 'RSX' || s === 'RSXSlope' || s === 'RSXAccel' || s === 'Signal' || s === 'SignalSlope' || s === 'RSXMinusSignal') return 'rsx';
    if (s === 'TVAge') return 'tv';
    let leaf = s;
    if (s.indexOf('M15.') === 0) leaf = s.slice(4);
    else if (s.indexOf('H1.') === 0) leaf = s.slice(3);
    else if (s.indexOf('H4.') === 0) leaf = s.slice(3);
    else if (s.indexOf('D1.') === 0) leaf = s.slice(3);
    else return '';
    if (/^(Vwema|ChanMid|ChanUp|ChanDn|Slope|Width|WidthChange|Distance|MidSlope|MidAccel|Ema5|Ema5Slope|Ema5Accel|Ema12|Ema12Slope|VwemaAccel)$/.test(leaf)) return 'wozduh';
    if (/^(RsiClose|RsiCloseSlope|RsiCloseAccel|CloseMid|CloseUp|CloseDn|CloseWidth|CloseWidthChange|Ema7|Ema7Slope|Ema7Accel|Macd|MacdSlope|MacdAccel)$/.test(leaf)) return 'rsi_close';
    return '';
  }

  function bandFromInspectionId(id) {
    const s = String(id || '');
    if (s.indexOf('rel.') === 0) return 'relations';
    const leaf = s.slice(s.lastIndexOf('.') + 1);
    if (leaf === 'rsx' || leaf.indexOf('rsx') === 0) return 'rsx';
    const map = {
      vwema: 'wozduh', vwemaSlope: 'wozduh', vwemaAccel: 'wozduh',
      orange: 'wozduh', orangeSlope: 'wozduh', orangeAccel: 'wozduh',
      ema5: 'wozduh', ema5Slope: 'wozduh', ema5Accel: 'wozduh',
      ema12: 'wozduh', ema12Slope: 'wozduh',
      width: 'wozduh',
      rsi: 'rsi_close', rsiSlope: 'rsi_close', rsiAccel: 'rsi_close',
      ema7: 'rsi_close', ema7Slope: 'rsi_close', ema7Accel: 'rsi_close',
      macd: 'rsi_close', macdSlope: 'rsi_close', macdAccel: 'rsi_close',
      closeWidth: 'rsi_close',
    };
    return map[leaf] || '';
  }

  function clusterBand(g) {
    const src = (g && g.level) || (g && g.slope) || (g && g.accel);
    const id = (src && src.id) || (g && g.key) || '';
    if (String(id).indexOf('rel.') === 0) return slotFromRelGroup(g && g.group);
    const fromId = bandFromCatalogId(id) || bandFromInspectionId(id);
    if (fromId) return fromId;
    if (g && g.band && g.band !== 'other' && g.band !== 'oscillator') return g.band;
    if (src && src.band && src.band !== 'other' && src.band !== 'oscillator') return src.band;
    return '';
  }

  function slotFromRelGroup(group) {
    const g = String(group || '');
    if (g.indexOf(' to ') >= 0) return g.replace(/daily/i, '1D');
    return 'relations';
  }

  function sourceTf(group, id) {
    const g = String(group || '');
    if (g.indexOf('15m') === 0) return '15m';
    if (g.indexOf('1h') === 0) return '1h';
    if (g.indexOf('4h') === 0) return '4h';
    if (g.indexOf('Daily') === 0 || g.indexOf('daily') === 0) return 'Daily';
    const s = String(id || '');
    if (/^M15H1/.test(s) || /^rel\.m15h1\./.test(s)) return '15m';
    if (/^H1H4/.test(s) || /^rel\.h1h4\./.test(s)) return '1h';
    if (/^H4D1/.test(s) || /^rel\.h4d1\./.test(s)) return '4h';
    if (/^M15/.test(s) || /^rel\.m15\./.test(s) || /^m15\./.test(s)) return '15m';
    if (/^H1/.test(s) || /^rel\.h1\./.test(s) || /^h1\./.test(s)) return '1h';
    if (/^H4/.test(s) || /^rel\.h4\./.test(s) || /^h4\./.test(s)) return '4h';
    if (/^D1/.test(s) || /^rel\.d1\./.test(s) || /^d1\./.test(s)) return 'Daily';
    return '';
  }

  function neighborLabel(src) {
    if (src === '15m') return '15m to 1h';
    if (src === '1h') return '1h to 4h';
    if (src === '4h') return '4h to 1D';
    return '';
  }

  function groupByBand(tf, groups) {
    const buckets = {};
    (groups || []).forEach((g) => {
      const band = clusterBand(g);
      if (!band) return;
      if (!buckets[band]) buckets[band] = [];
      buckets[band].push(g);
    });
    const extra = Object.keys(buckets).filter((b) => NATIVE_BANDS.indexOf(b) < 0 && b !== 'relations' && b !== 'tv');
    const order = NATIVE_BANDS.concat(['tv', 'relations']).concat(extra);
    const out = [];
    order.forEach((band) => {
      if (!buckets[band] || !buckets[band].length) return;
      out.push({ band: band, label: bandLabel(band), groups: buckets[band] });
    });
    return out;
  }

  function groupReadingsByBand(clusters) {
    const byTf = {};
    (clusters || []).forEach((cluster) => {
      const id = (cluster.level && cluster.level.id) || cluster.key || '';
      const tf = sourceTf(cluster.group, id) || cluster.group || '15m';
      if (!byTf[tf]) byTf[tf] = { native: [], rels: {}, neighbors: {} };
      if (String(id).indexOf('rel.') === 0) {
        const slot = slotFromRelGroup(cluster.group);
        if (slot === 'relations') {
          byTf[tf].rels.list = byTf[tf].rels.list || [];
          byTf[tf].rels.list.push(cluster);
        } else {
          const key = neighborLabel(tf) || slot;
          if (!byTf[tf].neighbors[key]) byTf[tf].neighbors[key] = [];
          byTf[tf].neighbors[key].push(cluster);
        }
      } else {
        cluster.band = clusterBand(cluster);
        byTf[tf].native.push(cluster);
      }
    });
    const ordered = TF_ORDER.filter((tf) => byTf[tf]);
    return ordered.map((tf) => {
      const pack = byTf[tf];
      const bands = groupByBand(tf, pack.native);
      if (pack.rels.list && pack.rels.list.length) {
        bands.push({ band: 'relations', label: 'Relations', groups: pack.rels.list });
      }
      Object.keys(pack.neighbors).forEach((label) => {
        bands.push({ band: 'neighbor:' + label, label: label, groups: pack.neighbors[label] });
      });
      return { title: tf, displayTitle: displayTf(tf), kind: 'native', bands: bands };
    });
  }

  function bundleReadings(readings) {
    const order = [];
    const map = {};
    (readings || []).forEach((reading) => {
      const parts = splitId(reading.id);
      const cls = classifyLeaf(parts.leaf);
      const key = parts.prefix + cls.stem;
      if (!map[key]) {
        map[key] = {
          key, prefix: parts.prefix, stem: cls.stem, group: reading.group,
          band: reading.band || '',
          level: null, slope: null, accel: null, extras: [],
        };
        order.push(key);
      }
      const g = map[key];
      if (!g.band && reading.band) g.band = reading.band;
      if (cls.role === 'level') g.level = reading;
      else if (cls.role === 'slope') g.slope = reading;
      else if (cls.role === 'accel') g.accel = reading;
      else g.extras.push({ role: cls.role, reading });
    });
    return order.map((key) => map[key]);
  }

  const CATALOG_LINES = [
    { parent: 'Vwema', slope: 'Slope', accel: 'VwemaAccel', label: 'VWEMA' },
    { parent: 'ChanMid', slope: 'MidSlope', accel: 'MidAccel', label: 'Orange midline' },
    { parent: 'Ema5', slope: 'Ema5Slope', accel: 'Ema5Accel', label: 'Volume RSI EMA5' },
    { parent: 'Ema12', slope: 'Ema12Slope', accel: '', label: 'Volume RSI EMA12' },
    { parent: 'RsiClose', slope: 'RsiCloseSlope', accel: 'RsiCloseAccel', label: 'RSI close' },
    { parent: 'Ema7', slope: 'Ema7Slope', accel: 'Ema7Accel', label: 'RSI EMA7' },
    { parent: 'Macd', slope: 'MacdSlope', accel: 'MacdAccel', label: 'MACD RSI close' },
  ];

  const TF = [
    { prefix: 'M15.', tf: '15m' },
    { prefix: 'H1.', tf: '1h' },
    { prefix: 'H4.', tf: '4h' },
    { prefix: 'D1.', tf: 'Daily' },
  ];

  function catalogIndex(entries) {
    const map = {};
    (entries || []).forEach((e) => { map[e.id] = e; });
    return map;
  }

  function take(map, id) {
    const e = map[id];
    if (e) delete map[id];
    return e || null;
  }

  function bundleCatalog(entries) {
    const map = catalogIndex(entries);
    const sections = [];
    TF.forEach((tf) => {
      const groups = [];
      CATALOG_LINES.forEach((line) => {
        const level = take(map, tf.prefix + line.parent);
        if (!level) return;
        groups.push({
          key: tf.prefix + line.parent,
          label: line.label,
          tf: tf.tf,
          source: 'schema3',
          band: level.band || '',
          level,
          slope: line.slope ? take(map, tf.prefix + line.slope) : null,
          accel: line.accel ? take(map, tf.prefix + line.accel) : null,
          extras: [],
        });
      });
      const rsx = rsxBundle(map, tf);
      if (rsx) groups.push(rsx);
      leftoverSingles(map, tf.prefix, tf.tf).forEach((g) => groups.push(g));
      const sig = rsxSignalBundle(map, tf);
      if (Array.isArray(sig)) sig.forEach((g) => groups.push(g));
      else if (sig) groups.push(sig);
      if (tf.prefix === 'M15.') {
        const tv = take(map, 'TVAge');
        if (tv) {
          groups.push({
            key: 'TVAge', label: tv.label, tf: '15m', source: 'schema3',
            band: 'tv',
            level: tv, slope: null, accel: null, extras: [],
          });
        }
      }
      if (groups.length) {
        sections.push({ title: tf.tf, displayTitle: displayTf(tf.tf), kind: 'native', groups: groups, bands: [] });
      }
    });
    attachMatrixToTimeframes(sections, map);
    sections.forEach((sec) => {
      const bands = groupByBand(sec.title, sec.groups || []);
      const extra = sec.relBands || [];
      sec.bands = bands.concat(extra);
      delete sec.groups;
      delete sec.relBands;
    });
    return sections;
  }

  function attachMatrixToTimeframes(sections, map) {
    const byTitle = {};
    sections.forEach((sec) => { byTitle[sec.title] = sec; });
    Object.keys(map).forEach((id) => {
      const e = map[id];
      const tf = sourceTf(e.timeframe, id);
      if (!tf || !byTitle[tf]) return;
      const neighbor = neighborLabel(tf);
      const isNeighbor = String(e.section || '').indexOf('Neighboring') === 0
        || id.indexOf('M15H1') === 0 || id.indexOf('H1H4') === 0 || id.indexOf('H4D1') === 0;
      const g = {
        key: id,
        label: e.label,
        tf: tf,
        source: 'matrix',
        band: isNeighbor ? ('neighbor:' + neighbor) : 'relations',
        level: e,
        slope: null,
        accel: null,
        extras: [],
      };
      if (!byTitle[tf].relBands) byTitle[tf].relBands = [];
      const label = isNeighbor ? neighbor : 'Relations';
      const bandKey = isNeighbor ? ('neighbor:' + neighbor) : 'relations';
      let pack = byTitle[tf].relBands.find((b) => b.band === bandKey);
      if (!pack) {
        pack = { band: bandKey, label: label, groups: [] };
        byTitle[tf].relBands.push(pack);
      }
      pack.groups.push(g);
      delete map[id];
    });
  }

  function rsxBundle(map, tf) {
    if (tf.prefix === 'M15.') {
      const level = take(map, 'RSX');
      if (!level) return null;
      return {
        key: 'RSX',
        label: 'RSX',
        tf: '15m',
        source: 'schema3',
        band: 'rsx',
        level,
        slope: take(map, 'RSXSlope'),
        accel: take(map, 'RSXAccel'),
        extras: [],
      };
    }
    const pfx = tf.prefix.replace('.', '') + 'RSX.';
    const level = take(map, pfx + 'Value');
    if (!level) return null;
    return {
      key: pfx + 'Value',
      label: 'RSX',
      tf: tf.tf,
      source: 'schema3',
      band: 'rsx',
      level,
      slope: take(map, pfx + 'Slope'),
      accel: take(map, pfx + 'Accel'),
      extras: [],
    };
  }

  function rsxSignalBundle(map, tf) {
    if (tf.prefix === 'M15.') {
      const groups = [];
      const sig = take(map, 'Signal');
      if (sig) {
        groups.push({
          key: 'Signal',
          label: 'RSX signal',
          tf: '15m',
          source: 'schema3',
          band: 'rsx',
          level: sig,
          slope: take(map, 'SignalSlope'),
          accel: null,
          extras: [],
        });
      }
      const minus = take(map, 'RSXMinusSignal');
      if (minus) {
        groups.push({
          key: 'RSXMinusSignal',
          label: 'RSX − signal',
          tf: '15m',
          source: 'schema3',
          band: 'rsx',
          level: minus,
          slope: null,
          accel: null,
          extras: [],
        });
      }
      return groups;
    }
    const pfx = tf.prefix.replace('.', '') + 'RSX.';
    const sig = take(map, pfx + 'Signal');
    if (!sig) return null;
    return {
      key: pfx + 'Signal',
      label: 'RSX signal',
      tf: tf.tf,
      source: 'schema3',
      band: 'rsx',
      level: sig,
      slope: take(map, pfx + 'SignalSlope'),
      accel: null,
      extras: [],
    };
  }

  function leftoverSingles(map, prefix, tf) {
    const out = [];
    Object.keys(map).forEach((id) => {
      if (prefix && id.indexOf(prefix) !== 0) return;
      const e = take(map, id);
      if (!e) return;
      out.push({
        key: id,
        label: e.label.replace(/^\d+[mh] /, '').replace(/^Daily /, ''),
        tf,
        source: e.group === 'Matrix' ? 'matrix' : 'schema3',
        band: e.band || '',
        level: e,
        slope: null,
        accel: null,
        extras: [],
      });
    });
    return out;
  }

  function leftoverGlobal() {
    return [];
  }

  function rowCount(g) {
    let n = 1;
    if (g.slope) n += 1;
    if (g.accel) n += 1;
    n += (g.extras || []).length;
    return n;
  }

  function canExpand(g) {
    return !!(g && (g.slope || g.accel || (g.extras && g.extras.length)));
  }

  function memberIds(g) {
    const ids = [];
    if (g.level && g.level.id) ids.push(g.level.id);
    if (g.slope && g.slope.id) ids.push(g.slope.id);
    if (g.accel && g.accel.id) ids.push(g.accel.id);
    (g.extras || []).forEach((x) => {
      const r = x.reading || x;
      if (r && r.id) ids.push(r.id);
    });
    return ids;
  }

  return {
    bundleReadings, bundleCatalog, groupByBand, groupReadingsByBand, bandLabel, displayTf, bandFromCatalogId,
    childLabel, classifyLeaf, splitId, escapeText, rowCount, canExpand, memberIds,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = StarMetricGroup;
}
