/**
 * Population/Lens workstation. Semantics come from /api/research/star-lens/*.
 * This file does not compute R state, missingness, or self-exclusion.
 */
const StarLens = (() => {
  const Metric = typeof StarMetricGroup !== 'undefined'
    ? StarMetricGroup
    : require('./star-metric-group.js');
  const Swatches = typeof StarInspectionSwatches !== 'undefined'
    ? StarInspectionSwatches
    : require('./star-inspection-swatches.js');
  const FIELDS = [
    { field: 'mfeAtr', label: 'MFE ATR' },
    { field: 'maeAtr', label: 'MAE ATR' },
    { field: 'mfePercent', label: 'MFE %' },
    { field: 'maePercent', label: 'MAE %' },
  ];
  const EVENTS = [
    { kind: 'r', level: 1, name: '1R / 0.15' },
    { kind: 'r', level: 2, name: '2R / 0.15' },
    { kind: 'r', level: 3, name: '3R / 0.15' },
    { kind: 'stop', name: 'Stop / 0.15' },
  ];

  const state = {
    source: 'all',
    clauses: [],
    last: null,
    showStars: false,
    viewFrom: 0,
    viewTo: 0,
    seq: 0,
    timer: 0,
    selectedField: '',
    catalog: [],
    catalogOpen: {},
    catHeight: 280,
    draftClauses: [],
    clauseHints: {},
    mode: 'build',
    compareA: 'all',
    compareB: '',
    compareLast: null,
    compareSeq: 0,
    compareUserPicked: false,
    compareChoicesCache: [],
    compareIneligible: [],
    compareReqKey: '',
    sourcesMeta: null,
    sourcesList: [],
    entriesList: [],
    foldersList: [],
    retiredSnapshotIDs: [],
    entryId: '',
    popSearch: '',
    baseline: '',
    nameTouched: false,
    conditionsOpen: true,
    diagramOpen: false,
    advancedOpen: false,
    lastVsOutcome: '',
    editorCmp: '>=',
    editorBound: '',
    persistMuted: false,
    skipPersist: false,
    restoreNotice: '',
    infoPinned: false,
    introPinned: false,
    hadWorkspace: false,
    lineageOpen: null,
    evaluated: null,
    rsxGear: '',
    rsxPreview: {},
    draftExpr: { op: 'all_of', children: [] },
    exprCustom: false,
    exprInspect: '',
    exprOpen: {},
    exprMenu: '',
    exprDrag: '',
    exprSel: {},
    exprOp: '',
    exprNote: '',
  };

  const CAT_HEIGHT_KEY = 'star-lens-cat-height';
  const LINEAGE_OPEN_KEY = 'star-lens-lineage-open-v1';
  const LINEAGE_BASED = 'group:based';
  const LINEAGE_SAVED = 'group:saved';
  const BASED_CATALOG = ['all', 'up', 'down', 'survived', 'stop_first', 'unordered', 'discovery', 'holdout'];
  const WORKSPACE_KEY = 'star-lens-workspace-v1';
  const WORKSPACE_VER = 2;
  const CONDITIONS_TIP = 'All conditions must pass (AND).';
  const INTRO_TIP = 'Lens is a temporary cut. Save keeps a named set. Show paints the current lens on the 15m chart. The chart stays empty until you turn Show on.';
  const LABEL_EXPLAIN_MS = 200;
  const LABEL_EXPLAIN = {
    parent: 'The parent population is the set of Stars these conditions can keep. A Star that is not in the parent cannot pass the lens.',
    target: '1R, 2R and 3R are multiples of the planned entry-to-stop distance under the 0.15 ATR stop.',
    outcome: 'How the chosen R relates to the stop in the observation window: target first, stop before, unordered, neither, or a custom mix of those clauses.',
    r1DistancePercent: 'Minimum planned 1R target distance as a percentage of entry price. Includes the 0.15 ATR stop buffer. This is planned geometry, not MFE or realized profit. Empty value means no distance filter.',
    mfePercent: 'Largest favorable price movement from entry during the observation window, as a percent of entry. It can occur after the stop is hit. Check the box to add this threshold; leave it off to ignore MFE %.',
    maePercent: 'Largest adverse price movement from entry during the observation window, as a percent of entry. Check the box to add this threshold; leave it off to ignore MAE %.',
    mfeAtr: 'Largest favorable price movement from entry during the observation window, in units of ATR. Check the box to add this threshold; leave it off to ignore it.',
    maeAtr: 'Largest adverse price movement from entry during the observation window, in units of ATR. Check the box to add this threshold; leave it off to ignore it.',
    side: 'Filters by the Star\'s own direction (up or down). It is not the sign of an indicator slope. Off means both sides.',
    modeBuild: 'BUILD is where you set conditions, evaluate, and save a population.',
    modeCompare: 'Compare two saved populations by membership. It does not change BUILD conditions or the chart.',
    newBuild: 'Starts a clean draft on Universe. Unsaved conditions are discarded after confirm.',
    popPicker: 'Opens the population tree: BASED built-ins and saved snapshots. Left-click loads a saved definition; built-ins set the parent.',
    showStars: 'When on, paints the current lens Stars on the 15m chart. Off leaves the chart empty of Stars.',
    aligned4: 'Replaces the whole draft with four same-direction VWEMA-slope conditions (15m, 1h, 4h, 1d). Save stores one child.',
    rsxFast: 'Detects a short RSX critical-zone episode whose visit is no longer than the configured Dwell (1–3 closed bars). Shorter visits also qualify. Polarity follows the Star: up uses the 30 zone, down uses the 70 zone.',
    rsxMed: 'Detects an RSX critical-zone episode whose visit is no longer than the configured Dwell (any positive length the Search Window can reconstruct). Shorter visits also qualify. Polarity follows the Star: up uses the 30 zone, down uses the 70 zone.',
    rsxSteps: 'Detects an RSX critical-zone recovery episode and characterizes the path from the episode extreme to its exit. Polarity follows the Star color.',
    rsxCross50: 'Detects an actual RSX crossing through 50 on consecutive closed bars. LONG Stars need an upward cross (previous ≤ 50, current > 50). SHORT Stars need a downward cross. Sitting above or below 50 is not enough. The crossing bar is eligible (age 0).',
    rsxDivA: 'Regular Fractal Class A: a new price extreme with a weaker RSX extreme. Up Stars use bullish A (lower price low, higher RSX low). Down Stars use bearish A. Age is measured from confirmation (pivot + Pivot Radius), not from the visual pivot.',
    rsxDivB: 'Regular Fractal Class B: approximately equal price extremes with a weaker or stronger RSX. This is not a full double-top structure check. Independently selectable from A and C.',
    rsxDivC: 'Regular Fractal Class C: a new price extreme with approximately equal RSX extremes. Class C bypasses Min Osc Delta. Independently selectable from A and B.',
    rsxNCross: 'Event lifespan in subsequent closed bars after the 50-line crossing. The crossing bar itself is eligible. Eligible window is N+1 bars (confirmation through confirmation+N).',
    rsxDwell: 'Maximum number of consecutive closed RSX bars permitted inside the critical zone. Shorter episodes also qualify; longer episodes are rejected. Fast allows 1, 2 or 3.',
    rsxDwellMed: 'Maximum number of consecutive closed RSX bars permitted inside the critical zone. Shorter episodes also qualify; longer episodes are rejected.',
    rsxN: 'Event lifespan in subsequent closed bars after the episode exit. The exit/confirmation bar itself is eligible. Eligible window is N+1 bars (confirmation through confirmation+N).',
    rsxSearch: 'Historical closed RSX bars used to reconstruct the complete critical-zone episode. The window must include the episode entry and a bar before entry. N determines how long after exit the event remains eligible for a Star.',
    rsxSearchSteps: 'Historical closed RSX bars used to reconstruct the complete Extreme Steps episode, from critical-zone entry through exit. If the window starts inside an existing episode, the entry and peak cannot be established and the result is unavailable. N determines how long after exit the event remains eligible for a Star.',
    rsxBreak: 'Minimum slowing of the recovery, then a bend the other way. 0% allows a smooth recovery. Higher is stricter. Above 100% requires a reversal.',
    rsxMinBars: 'Minimum closed bars from the peak (final extremum) to the zone exit. This is not N and not Search Window.',
    rsxExitAccel: 'When on, the last bar toward the exit must be at least as fast as the bar before it. No tolerance.',
    rsxGear: 'Advanced settings for this Extreme Fast, Extreme Medium, or Extreme Steps row only.',
    conditionsFold: 'All of: every line must pass. Any of: at least one line may pass. Click a row to inspect its parent-population count.',
    catalogHelp: 'Research coordinates. Labels are display only. Save stores the Field ID.',
    catalogSearch: 'Filters the coordinate list by name or Field ID. It does not change the draft.',
    diagramSettings: 'MFE/MAE thresholds on the observation window. Checking a box adds that condition.',
    advancedOutcome: 'Raw 1R/2R/3R, stop-touch, and Status filters. Target/Outcome presets write these; Custom means they do not match a preset.',
    eventR1: 'Whether price reached +1× the planned stop distance before the stop bar. Undefined when R cannot be defined.',
    eventR2: 'Whether price reached +2× the planned stop distance before the stop bar.',
    eventR3: 'Whether price reached +3× the planned stop distance before the stop bar.',
    eventStop: 'Whether the 0.15 ATR stop was touched in the observation window. Separate from whether 1R was reached.',
    status: 'Filters by the stored outcome status (survived, stop first, unordered, no reading, or the exact archive code). Off means any status.',
    name: 'Display name for this saved population. It is not part of identity.',
    savePop: 'Stores the current lens as a named child of the parent. It does not paint the chart.',
    updatePop: 'Overwrites the loaded saved entry with the current draft. Identity follows the clauses, not the name.',
    useParent: 'Uses the right-clicked snapshot as the parent for the current draft. Conditions are cleared.',
    copyEntry: 'Copies this saved entry. The copy is a new named child; identity follows its clauses.',
    deleteEntry: 'Removes this entry from the picker. Snapshot files stay on disk; unreferenced IDs are retired from the tree.',
    newFolder: 'Creates a folder in the saved-population tree. Folders are organization only.',
    renameFolder: 'Renames the selected folder. Population identity is unchanged.',
    deleteFolder: 'Deletes the folder from the tree. Entries are not deleted unless you delete them separately.',
    folderName: 'Name for the new or renamed folder.',
    countPop: 'Stars in the current parent, before these conditions.',
    countLens: 'Stars in the parent that pass every active condition.',
    countView: 'Passing Stars whose decision time is in the visible 15m range. Hidden until Show is on.',
    countKeep: 'Lens count as a percent of parent count.',
    countDisc: 'Passing Stars in the discovery period of the certified table.',
    countHold: 'Passing Stars in the holdout period of the certified table.',
    compareA: 'First saved population in the membership compare. BASED sources are not listed.',
    compareB: 'Second saved population in the membership compare.',
    compareHelp: 'Shared / A-only / B-only counts use stored Star identities. This does not rewrite BUILD.',
    editorCmp: 'Comparison for this field (>=, >, <=, <). Missing values fail the condition.',
    editorBound: 'Threshold for this field. Percent fields use percentage points here (0.5 means 0.5%).',
    editorSlide: 'Drag to set the same threshold as the number box.',
    editorHist: 'Distribution of this field on the self-excluded base. Click a bar to set the threshold.',
    editorMiss: 'How many parent Stars have no observation for this field. Missing fails the condition.',
    editorField: 'Field ID stored on Save. The label is display only.',
    tf15m: '15-minute research coordinates for this Star.',
    tf1h: '1-hour research coordinates for this Star.',
    tf4h: '4-hour research coordinates for this Star.',
    tfDaily: 'Daily (1D) research coordinates for this Star.',
    bandWozduh: 'Wozduh / volume-channel family on this timeframe.',
    bandRsx: 'RSX family on this timeframe.',
    bandRsi: 'RSI / close-channel family on this timeframe.',
    bandRel: 'Stored gaps between neighboring timeframes or same-bar pairs.',
    bandTv: 'TV-age coordinate (bars since a TV event).',
    'cat.Vwema': 'Volume-weighted EMA of price on this timeframe. Checking it filters Stars by that level.',
    'cat.Slope': 'VWEMA slope (change per bar). Checking it filters Stars by that rate.',
    'cat.VwemaAccel': 'How fast VWEMA slope is changing (per bar²).',
    'cat.ChanMid': 'Orange midline of the volume channel.',
    'cat.ChanUp': 'Upper line of the volume channel.',
    'cat.ChanDn': 'Lower line of the volume channel.',
    'cat.MidSlope': 'Slope of the orange midline (change per bar).',
    'cat.MidAccel': 'Acceleration of the orange midline (per bar²).',
    'cat.Width': 'Width of the volume channel, in price.',
    'cat.WidthChange': 'Change of volume-channel width per bar.',
    'cat.Distance': 'VWEMA minus orange midline, in price.',
    'cat.Ema5': 'EMA of length 5 on this timeframe (volume RSI family).',
    'cat.Ema5Slope': 'Slope of EMA5 (change per bar).',
    'cat.Ema5Accel': 'Acceleration of EMA5 (per bar²).',
    'cat.Ema12': 'EMA of length 12 on this timeframe (volume RSI family).',
    'cat.Ema12Slope': 'Slope of EMA12 (change per bar).',
    'cat.RsiClose': 'RSI of close on this timeframe.',
    'cat.RsiCloseSlope': 'Slope of RSI close (change per bar).',
    'cat.RsiCloseAccel': 'Acceleration of RSI close (per bar²).',
    'cat.CloseMid': 'Midline of the close channel.',
    'cat.CloseUp': 'Upper line of the close channel.',
    'cat.CloseDn': 'Lower line of the close channel.',
    'cat.CloseWidth': 'Width of the close channel, in price.',
    'cat.CloseWidthChange': 'Change of close-channel width per bar.',
    'cat.Ema7': 'EMA of length 7 on this timeframe (RSI family).',
    'cat.Ema7Slope': 'Slope of EMA7 (change per bar).',
    'cat.Ema7Accel': 'Acceleration of EMA7 (per bar²).',
    'cat.Macd': 'MACD of the RSI-close family on this timeframe.',
    'cat.MacdSlope': 'Slope of that MACD (change per bar).',
    'cat.MacdAccel': 'Acceleration of that MACD (per bar²).',
    'cat.rsx.Value': 'RSX value on this timeframe. Checking it filters Stars by that reading.',
    'cat.rsx.Slope': 'RSX slope (change per bar).',
    'cat.rsx.Accel': 'RSX acceleration (per bar²).',
    'cat.rsx.Signal': 'RSX signal line on this timeframe.',
    'cat.rsx.SignalSlope': 'Slope of the RSX signal line.',
    'cat.RSX': '15m RSX value.',
    'cat.RSXSlope': '15m RSX slope (change per bar).',
    'cat.RSXAccel': '15m RSX acceleration (per bar²).',
    'cat.Signal': '15m RSX signal line.',
    'cat.SignalSlope': '15m RSX signal slope.',
    'cat.RSXMinusSignal': '15m RSX minus its signal line.',
    'cat.TVAge': 'Age in 15m bars of the TV event used in research. Exact TV event definition is the Schema 3 field, not a live overlay.',
    'cat._slope': 'How fast the parent line is changing per bar. Checking it filters Stars by that slope.',
    'cat._accel': 'How fast that slope is changing (per bar²). Checking it filters Stars by that acceleration.',
    'rel.Vwema': 'Stored gap in VWEMA between two neighboring timeframes.',
    'rel.OrangeMid': 'Stored gap in orange midline between two neighboring timeframes.',
    'rel.Width': 'Stored gap in volume-channel width between two neighboring timeframes.',
    'rel.CloseWidth': 'Stored gap in close-channel width between two neighboring timeframes.',
    'rel.RsiClose': 'Stored gap in RSI close between two neighboring timeframes.',
    'rel.Rsx': 'Stored gap in RSX between two neighboring timeframes.',
    'rel.RsxMinusSignal': 'Stored RSX-minus-signal gap on the higher of the two neighboring timeframes.',
    'rel.gap': 'Stored gap between neighboring timeframes for this field. Checking it filters Stars by that gap.',
    'rel.sameBar': 'Stored difference between two readings on the same bar. Checking it filters Stars by that gap.',
    lineageBased: 'BASED built-in cuts of the certified Universe (side, status, discovery/holdout). They set parent; they are not saved children.',
    lineageSaved: 'Your saved lens snapshots. Left-click loads the definition. Right-click opens Copy, Delete, and Use as parent.',
    lineageBasedItem: 'A BASED source. Left-click uses it as parent. It is not a saved child and stays out of Compare A/B.',
    lineageSavedItem: 'A saved lens child. Left-click loads its clauses. Right-click Copy, Delete, or Use as parent.',
  };

  function catalogExplainKey(fieldId) {
    const s = String(fieldId || '');
    const prefixes = ['H1RSX.', 'H4RSX.', 'D1RSX.', 'M15.', 'H1.', 'H4.', 'D1.'];
    for (let i = 0; i < prefixes.length; i++) {
      const p = prefixes[i];
      if (s.indexOf(p) !== 0) continue;
      const leaf = s.slice(p.length);
      if (p.indexOf('RSX') >= 0) {
        if (LABEL_EXPLAIN['cat.rsx.' + leaf]) return 'cat.rsx.' + leaf;
      }
      if (LABEL_EXPLAIN['cat.' + leaf]) return 'cat.' + leaf;
      if (/Slope$/.test(leaf)) return 'cat._slope';
      if (/Accel$/.test(leaf)) return 'cat._accel';
      return '';
    }
    if (LABEL_EXPLAIN['cat.' + s]) return 'cat.' + s;
    if (/^(M15H1|H1H4|H4D1)/.test(s)) {
      const rest = s.replace(/^(M15H1|H1H4|H4D1)/, '');
      if (LABEL_EXPLAIN['rel.' + rest]) return 'rel.' + rest;
      return 'rel.gap';
    }
    if (/Ema7MinusMacd|Ema7MinusCloseMid|RsiCloseMinusCloseMid|VwemaSlopeMinusMidSlope/.test(s)) {
      return 'rel.sameBar';
    }
    return '';
  }

  function resolveExplain(id) {
    const raw = String(id || '');
    if (LABEL_EXPLAIN[raw]) return LABEL_EXPLAIN[raw];
    const mapped = catalogExplainKey(raw);
    return (mapped && LABEL_EXPLAIN[mapped]) || '';
  }

  function xh(id, text) {
    return '<span data-explain="' + id + '">' + text + '</span>';
  }
  let persistTimer = 0;
  let labelExplainTimer = 0;
  let labelExplainSeq = 0;
  let labelExplainId = '';
  let labelExplainPendingId = '';
  let labelExplainSchedule = (fn, ms) => setTimeout(fn, ms);
  let labelExplainCancel = (id) => clearTimeout(id);
  let labelExplainEscBound = false;

  let fetchSources = defaultSources;
  let fetchEval = defaultEval;
  let fetchSave = defaultSave;
  let fetchRename = defaultRename;
  let fetchEntries = defaultEntries;
  let fetchEntryUpdate = defaultEntryUpdate;
  let fetchOrganize = defaultOrganize;
  let fetchCopy = defaultCopy;
  let fetchDelete = defaultDelete;
  let fetchCompare = defaultCompare;
  let fetchCatalog = defaultCatalog;
  let visibleRangeMs = defaultVisibleRangeMs;

  function defaultVisibleRangeMs() {
    try {
      if (typeof ChartAdapter === 'undefined' || typeof ChartAdapter.getChart !== 'function') {
        return { from: 0, to: 0 };
      }
      const chart = ChartAdapter.getChart('live', 'price');
      const ts = chart && typeof chart.timeScale === 'function' ? chart.timeScale() : null;
      const range = ts && typeof ts.getVisibleRange === 'function' ? ts.getVisibleRange() : null;
      if (!range || !Number.isFinite(Number(range.from)) || !Number.isFinite(Number(range.to))) {
        return { from: 0, to: 0 };
      }
      const from = Number(range.from) < 1e11 ? Math.round(Number(range.from) * 1000) : Math.round(Number(range.from));
      const to = Number(range.to) < 1e11 ? Math.round(Number(range.to) * 1000) : Math.round(Number(range.to));
      return { from: from, to: to };
    } catch {
      return { from: 0, to: 0 };
    }
  }

  function defaultSources() {
    return fetch('/api/research/star-lens/sources').then((res) => (res.ok ? res.json() : null)).catch(() => null);
  }
  function defaultEval(body) {
    return fetch('/api/research/star-lens/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((res) => (res.ok ? res.json() : null)).catch(() => null);
  }
  function defaultSave(body) {
    return fetch('/api/research/star-lens/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((res) => (res.ok ? res.json() : null)).catch(() => null);
  }
  function defaultEntries(body) {
    return fetch('/api/research/star-lens/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
      if (res.status === 409) return Object.assign({ conflict: true, status: 409 }, data || {});
      if (res.ok) return data;
      return { error: (data && (data.message || data.error)) || text || 'Save failed.' };
    }).catch(() => ({ error: 'Save failed.' }));
  }
  function defaultEntryUpdate(body) {
    return fetch('/api/research/star-lens/entries/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
      if (res.ok) return data;
      return { error: text || (data && data.error) || 'Update failed.' };
    }).catch(() => ({ error: 'Update failed.' }));
  }
  function defaultOrganize(body) {
    return fetch('/api/research/star-lens/entries/organize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
      if (res.ok) return data;
      return { error: (data && (data.message || data.error)) || text || 'Organize failed.' };
    }).catch(() => ({ error: 'Organize failed.' }));
  }
  function defaultCopy(body) {
    return fetch('/api/research/star-lens/entries/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
      if (res.ok) return data;
      return { error: (data && (data.message || data.error)) || text || 'Copy failed.' };
    }).catch(() => ({ error: 'Copy failed.' }));
  }
  function defaultDelete(body) {
    return fetch('/api/research/star-lens/entries/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
      if (res.ok) return data;
      return { error: (data && (data.message || data.error)) || text || 'Delete failed.' };
    }).catch(() => ({ error: 'Delete failed.' }));
  }
  function defaultRename(body) {
    return fetch('/api/research/star-lens/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      if (res.ok) return res.json();
      const text = await res.text();
      return { error: text || 'Rename failed.' };
    }).catch(() => ({ error: 'Rename failed.' }));
  }
  function defaultCatalog() {
    return fetch('/api/research/star-lens/catalog').then((res) => (res.ok ? res.json() : null)).catch(() => null);
  }
  function defaultCompare(body) {
    return fetch('/api/research/star-lens/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (res) => {
      if (res.ok) return res.json();
      const text = await res.text();
      return { error: mapCompareError(text) };
    }).catch(() => ({ error: 'These populations cannot be compared.' }));
  }

  function mapCompareError(text) {
    const raw = String(text || '');
    if (/unknown population/i.test(raw)) return 'Unknown population.';
    if (/missing parent/i.test(raw)) return 'This saved population has a missing parent and cannot be compared.';
    if (/provenance/i.test(raw)) return 'This population belongs to a different research dataset and cannot be compared here.';
    if (/unsupported source/i.test(raw)) return 'This population type is not supported in Compare.';
    return 'These populations cannot be compared.';
  }

  function isUniversePop(p) {
    return !!(p && (p.id === 'all' || p.operation === 'universe'));
  }

  function isCompareEligible(p) {
    if (!p) return false;
    if (p.compareEligible === false) return false;
    if (isUniversePop(p) || p.id === 'all') return p.compareEligible !== false;
    return p.operation === 'lens' && p.compareEligible === true;
  }

  function compareChoices(doc) {
    const rows = (doc && doc.populations) || [];
    const retired = {};
    ((doc && doc.retiredSnapshotIDs) || []).forEach((id) => {
      if (id) retired[String(id)] = true;
    });
    return rows.filter((p) => p && !retired[String(p.id)] && isCompareEligible(p));
  }

  function shortId(id) {
    const s = String(id || '');
    return s.length > 8 ? s.slice(0, 8) : s;
  }

  const FIELD_LABELS = {
    mfeAtr: 'MFE ATR', maeAtr: 'MAE ATR', mfePercent: 'MFE %', maePercent: 'MAE %',
    mfePrice: 'MFE price', maePrice: 'MAE price', entryPrice: 'Entry',
    r1DistancePercent: '1R distance %',
  };

  function fieldLabel(id) {
    return FIELD_LABELS[id] || String(id || '');
  }

  function isPercentField(field) {
    return field === 'mfePercent' || field === 'maePercent' || field === 'r1DistancePercent';
  }

  function percentScale(field) {
    return isPercentField(field) ? 100 : 1;
  }

  function toDisplayBound(field, stored) {
    const n = Number(stored);
    if (!Number.isFinite(n)) return n;
    return n * percentScale(field);
  }

  function toStoredBound(field, display) {
    const n = Number(display);
    if (!Number.isFinite(n)) return n;
    return n / percentScale(field);
  }

  function compactBound(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    return String(Math.round(v * 1e10) / 1e10);
  }

  function scaledNumberPicture(pic, field) {
    if (!pic || !isPercentField(field)) return pic;
    const scale = percentScale(field);
    const hist = Array.isArray(pic.hist) ? pic.hist.map((bin) => Object.assign({}, bin, {
      from: Number(bin.from) * scale,
      to: Number(bin.to) * scale,
    })) : pic.hist;
    return Object.assign({}, pic, {
      min: Number(pic.min) * scale,
      max: Number(pic.max) * scale,
      hist: hist,
    });
  }

  function formatBoundLabel(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    if (Math.abs(v) >= 10) return String(Math.round(v * 100) / 100);
    return String(v);
  }

  function clauseLabel(c) {
    if (!c || !c.kind) return null;
    if (c.kind === 'continuous' && c.field && c.cmp) {
      return fieldLabel(c.field) + ' ' + c.cmp + ' ' + formatBoundLabel(toDisplayBound(c.field, c.bound));
    }
    if (c.kind === 'r' && c.level >= 1 && c.level <= 3) {
      return c.level + 'R ' + String(c.state || '').replace(/_/g, ' ');
    }
    if (c.kind === 'status' && c.status) return 'Status: ' + statusLabel(c.status);
    if (c.kind === 'side' && c.side) return 'Side: ' + c.side;
    if (c.kind === 'stop' && c.state) return 'Stop ' + String(c.state).replace(/_/g, ' ');
    if (c.kind === 'same_direction' && c.field) return 'Same direction ' + fieldLabel(c.field);
    if (c.kind === 'rsx_extreme_fast') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Extreme Fast dwell ' + c.dwell + ' N ' + c.n;
    }
    if (c.kind === 'rsx_extreme_med') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Extreme Medium dwell ' + c.dwell + ' N ' + c.n;
    }
    if (c.kind === 'rsx_cross50') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Cross50 N ' + c.n;
    }
    if (c.kind === 'rsx_div_fractal_a') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Div Fractal A N ' + c.n;
    }
    if (c.kind === 'rsx_div_fractal_b') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Div Fractal B N ' + c.n;
    }
    if (c.kind === 'rsx_div_fractal_c') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' Div Fractal C N ' + c.n;
    }
    if (c.kind === 'rsx_extreme_steps') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      let s = tf + ' Extreme Steps N ' + c.n;
      if (c.breakStrength != null) s += ' break ' + Math.round(Number(c.breakStrength) * 100) + '%';
      if (Number(c.minBarsToExit) > 0) s += ' bars ' + c.minBarsToExit;
      return s;
    }
    return null;
  }

  function isAligned4Pop(p) {
    return !!(p && isAligned4(p.clauses));
  }

  function hasClauses(p) {
    return !!(p && p.clauses && p.clauses.length);
  }

  function isBuiltinSource(p) {
    return !!(p && (p.operation === 'source' || String(p.id || '').indexOf('source:') === 0));
  }

  function isSavedChild(p) {
    return !!(p && p.operation === 'lens' && !isUniversePop(p) && !isBuiltinSource(p));
  }

  function savedDisplayName(p) {
    if (!p) return '';
    if (isBuiltinSource(p)) return p.name || String(p.id || '');
    if (isUniversePop(p)) return 'Universe';
    const stored = String(p.name || '').trim();
    if (stored && stored !== p.id && stored !== shortId(p.id)) return stored;
    if (isAligned4Pop(p)) return 'Aligned-4';
    if (p.count === 0) return 'Empty · 0 Stars';
    if (!hasClauses(p)) return 'Unfiltered child';
    const parts = [];
    for (let i = 0; i < p.clauses.length; i++) {
      const lab = clauseLabel(p.clauses[i]);
      if (!lab) return 'Saved · ' + shortId(p.id);
      parts.push(lab);
    }
    if (parts.length > 3) return parts.slice(0, 3).join(' · ') + ' …';
    return parts.join(' · ');
  }

  function compareLabel(p) {
    return savedDisplayName(p);
  }

  function duplicateDisplayNames(rows) {
    const counts = {};
    (rows || []).forEach((p) => {
      if (!isSavedChild(p)) return;
      const lab = savedDisplayName(p);
      counts[lab] = (counts[lab] || 0) + 1;
    });
    const dups = {};
    Object.keys(counts).forEach((k) => {
      if (counts[k] > 1) dups[k] = true;
    });
    return dups;
  }

  function selectorLabel(p, dups) {
    if (!p) return '';
    if (p.id === 'all' || isBuiltinSource(p)) return p.name || savedDisplayName(p);
    let lab = savedDisplayName(p);
    if (isSavedChild(p) && dups && dups[lab]) lab = lab + ' · ' + shortId(p.id);
    return lab;
  }

  function suggestedSaveName() {
    return savedDisplayName({
      operation: 'lens',
      clauses: state.draftClauses,
      count: state.last ? state.last.lensPass : undefined,
      id: 'xxxxxxxx',
    });
  }

  function formatCount(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatPct(rate, ok) {
    if (!ok || !Number.isFinite(Number(rate))) return '—';
    return (100 * Number(rate)).toFixed(1) + '%';
  }

  function defaultCompareIds(rows) {
    const list = (rows || []).filter(isCompareEligible);
    const uni = list.find(isUniversePop);
    const a = uni ? uni.id : 'all';
    const rest = list.filter((p) => p.id !== a && p.id !== 'all' && p.operation === 'lens');
    const aligned = rest.find(isAligned4Pop);
    if (aligned) return { a: a, b: aligned.id };
    const filtered = rest.find((p) => hasClauses(p) && p.count);
    if (filtered) return { a: a, b: filtered.id };
    const unfiltered = rest.find((p) => !hasClauses(p) && p.count);
    if (unfiltered) return { a: a, b: unfiltered.id };
    const empty = rest.find((p) => !p.count);
    return { a: a, b: empty ? empty.id : '' };
  }

  function pairIsValid(a, b, rows) {
    if (!a || !b || a === b) return false;
    const ids = {};
    (rows || []).filter(isCompareEligible).forEach((p) => { ids[p.id] = true; });
    return !!(ids[a] && ids[b]);
  }

  function identicalMembership(doc) {
    if (!doc || !doc.a || !doc.b) return false;
    return doc.aOnly === 0 && doc.bOnly === 0
      && doc.intersection === doc.a.count && doc.intersection === doc.b.count;
  }

  const STATUS_LABELS = {
    STOP_FIRST: 'Stop first',
    SURVIVED_WINDOW: 'Survived window',
    UNORDERED_BAR: 'Unordered',
    INCOMPLETE_WINDOW: 'Incomplete window',
    INVALID_GEOMETRY: 'Invalid geometry',
    NO_STRUCTURE: 'No structure',
    'stop first': 'Stop first',
    survived: 'Survived',
    unordered: 'Unordered',
    'no reading': 'No reading',
  };

  function statusLabel(code) {
    if (STATUS_LABELS[code]) return STATUS_LABELS[code];
    return String(code || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const ALIGNED4_FIELDS = ['M15.Slope', 'H1.Slope', 'H4.Slope', 'D1.Slope'];

  function aligned4Clauses() {
    return ALIGNED4_FIELDS.map((field) => ({ kind: 'same_direction', field: field }));
  }

  function isAligned4(clauses) {
    if (!clauses || clauses.length !== ALIGNED4_FIELDS.length) return false;
    const seen = {};
    for (let i = 0; i < clauses.length; i++) {
      const c = clauses[i];
      if (!c || c.kind !== 'same_direction') return false;
      if (ALIGNED4_FIELDS.indexOf(c.field) < 0 || seen[c.field]) return false;
      seen[c.field] = true;
    }
    return Object.keys(seen).length === ALIGNED4_FIELDS.length;
  }

  function isOutcomeField(id) {
    return FIELDS.some((item) => item.field === id);
  }

  function isFormOwnedClause(c) {
    if (!c || !c.kind) return false;
    if (c.kind === 'r' || c.kind === 'stop' || c.kind === 'side' || c.kind === 'status') return true;
    return c.kind === 'continuous' && (isOutcomeField(c.field) || c.field === 'r1DistancePercent');
  }

  function vsStopStatusCanon(status) {
    if (status === 'survived' || status === 'SURVIVED_WINDOW') return 'survived';
    if (status === 'stop first' || status === 'STOP_FIRST') return 'stop_first';
    if (status === 'unordered' || status === 'UNORDERED_BAR') return 'unordered';
    return String(status || '');
  }

  function vsStopRecipe(level, outcome) {
    const n = Number(level);
    if (n !== 1 && n !== 2 && n !== 3) return null;
    const want = String(outcome || '');
    if (want === 'target_first') return [{ kind: 'r', level: n, state: 'reached' }];
    if (want === 'stop_before') {
      return [
        { kind: 'status', status: 'stop first' },
        { kind: 'r', level: n, state: 'not_reached' },
      ];
    }
    if (want === 'unordered') {
      if (n === 1) {
        return [
          { kind: 'status', status: 'unordered' },
          { kind: 'r', level: 1, state: 'not_reached' },
        ];
      }
      if (n === 2) {
        return [
          { kind: 'status', status: 'unordered' },
          { kind: 'r', level: 1, state: 'reached' },
          { kind: 'r', level: 2, state: 'not_reached' },
        ];
      }
      return [
        { kind: 'status', status: 'unordered' },
        { kind: 'r', level: 2, state: 'reached' },
        { kind: 'r', level: 3, state: 'not_reached' },
      ];
    }
    if (want === 'neither') {
      return [
        { kind: 'status', status: 'survived' },
        { kind: 'r', level: n, state: 'not_reached' },
      ];
    }
    if (want === 'ambiguous') {
      if (n === 1) return null;
      if (n === 2) {
        return [
          { kind: 'status', status: 'unordered' },
          { kind: 'r', level: 1, state: 'not_reached' },
          { kind: 'r', level: 2, state: 'not_reached' },
        ];
      }
      return [
        { kind: 'status', status: 'unordered' },
        { kind: 'r', level: 2, state: 'not_reached' },
        { kind: 'r', level: 3, state: 'not_reached' },
      ];
    }
    return null;
  }

  function vsStopRecipeKey(c) {
    if (!c) return '';
    if (c.kind === 'r') return 'r:' + c.level + ':' + c.state;
    if (c.kind === 'status') return 'status:' + vsStopStatusCanon(c.status);
    if (c.kind === 'stop') return 'stop:' + c.state;
    return '';
  }

  function vsStopRecipesEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    const left = a.map(vsStopRecipeKey).sort().join('|');
    const right = b.map(vsStopRecipeKey).sort().join('|');
    return left === right;
  }

  function matchVsStop(clauses) {
    const owned = (clauses || []).filter((c) => c && (c.kind === 'r' || c.kind === 'stop' || c.kind === 'status'));
    if (!owned.length) return { target: 0, outcome: '' };
    const outcomes = ['target_first', 'stop_before', 'unordered', 'neither', 'ambiguous'];
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i < outcomes.length; i++) {
        const rec = vsStopRecipe(n, outcomes[i]);
        if (rec && vsStopRecipesEqual(owned, rec)) return { target: n, outcome: outcomes[i] };
      }
    }
    return { target: 0, outcome: 'custom' };
  }

  function writeVsStopRecipeToForm(root, level, outcome) {
    if (!root) return;
    EVENTS.forEach((item) => {
      const sel = root.querySelector('[data-event="' + item.name + '"]');
      if (sel) sel.value = '';
    });
    const status = root.querySelector('[data-status]');
    if (status) status.value = '';
    const rec = vsStopRecipe(level, outcome);
    if (!rec) return;
    rec.forEach((c) => {
      if (c.kind === 'r' || c.kind === 'stop') {
        EVENTS.forEach((item) => {
          if (c.kind === 'r' && item.kind === 'r' && item.level === c.level) {
            const sel = root.querySelector('[data-event="' + item.name + '"]');
            if (sel) sel.value = c.state;
          }
        });
      } else if (c.kind === 'status') {
        if (status) status.value = c.status;
      }
    });
  }

  function updateVsStopAmbiguousEnabled(root) {
    const target = root && root.querySelector('[data-vs-target]');
    const stop = root && root.querySelector('[data-vs-stop]');
    if (!stop) return;
    const n = Number(target && target.value) || 1;
    const opts = stop.options || [];
    for (let i = 0; i < opts.length; i++) {
      if (opts[i] && opts[i].value === 'ambiguous') opts[i].disabled = n === 1;
    }
  }

  function syncVsStopRowFromDraft(root) {
    if (!root) return;
    const target = root.querySelector('[data-vs-target]');
    const stop = root.querySelector('[data-vs-stop]');
    if (!target || !stop) return;
    const hit = matchVsStop(state.draftClauses);
    if (hit.outcome && hit.outcome !== 'custom' && hit.target) target.value = String(hit.target);
    stop.value = hit.outcome || '';
    if (stop.value !== hit.outcome && hit.outcome === 'custom') stop.value = 'custom';
    updateVsStopAmbiguousEnabled(root);
  }

  function applyVsStopChange(root, which) {
    const target = root && root.querySelector('[data-vs-target]');
    const stop = root && root.querySelector('[data-vs-stop]');
    const n = Number(target && target.value) || 1;
    let outcome = stop ? String(stop.value || '') : '';
    updateVsStopAmbiguousEnabled(root);
    if (n === 1 && outcome === 'ambiguous') {
      if (stop) stop.value = '';
      writeVsStopRecipeToForm(root, 1, '');
      setAdvancedOpen(root, false);
      return;
    }
    if (outcome === 'custom') return;
    if (which === 'target' && !outcome) return;
    writeVsStopRecipeToForm(root, n, outcome);
    setAdvancedOpen(root, false);
  }

  function fieldDraftCount(id) {
    const want = String(id || '');
    if (!want) return 0;
    let n = 0;
    for (let i = 0; i < state.draftClauses.length; i++) {
      if (state.draftClauses[i] && state.draftClauses[i].field === want) n += 1;
    }
    return n;
  }

  function scrapeR1DistanceField(root) {
    const val = root.querySelector('[data-bound="r1DistancePercent"]');
    const raw = val && val.value != null ? String(val.value).trim() : '';
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    const cmp = root.querySelector('[data-cmp="r1DistancePercent"]');
    return {
      kind: 'continuous',
      field: 'r1DistancePercent',
      cmp: cmp ? cmp.value : '>=',
      bound: toStoredBound('r1DistancePercent', n),
    };
  }

  function scrapeContinuousField(root, field) {
    const on = root.querySelector('[data-num="' + field + '"]');
    const cmp = root.querySelector('[data-cmp="' + field + '"]');
    const val = root.querySelector('[data-bound="' + field + '"]');
    if (!on || !on.checked) return null;
    const n = Number(val && val.value);
    if (!Number.isFinite(n)) return null;
    return {
      kind: 'continuous',
      field: field,
      cmp: cmp ? cmp.value : '>=',
      bound: toStoredBound(field, n),
    };
  }

  function scrapeFormOwned(root) {
    const out = [];
    if (!root) return out;
    FIELDS.forEach((item) => {
      const c = scrapeContinuousField(root, item.field);
      if (c) out.push(c);
    });
    const dist = scrapeR1DistanceField(root);
    if (dist) out.push(dist);
    EVENTS.forEach((item) => {
      const sel = root.querySelector('[data-event="' + item.name + '"]');
      const v = sel ? sel.value : '';
      if (!v) return;
      if (item.kind === 'r') out.push({ kind: 'r', level: item.level, state: v });
      else out.push({ kind: 'stop', state: v });
    });
    const side = root.querySelector('[data-side]');
    if (side && side.value) out.push({ kind: 'side', side: side.value });
    const status = root.querySelector('[data-status]');
    if (status && status.value) out.push({ kind: 'status', status: status.value });
    return out;
  }

  function clausesFromForm(root) {
    return scrapeFormOwned(root);
  }

  function setAdvancedOpen(root, open) {
    state.advancedOpen = !!open;
    const el = root && root.querySelector('[data-advanced-outcome]');
    if (el) el.open = state.advancedOpen;
    persistSoon(root);
  }

  function applyAdvancedForLoadedDraft(root) {
    const hit = matchVsStop(state.draftClauses);
    state.lastVsOutcome = hit.outcome || '';
    setAdvancedOpen(root, hit.outcome === 'custom');
  }

  function replaceFormOwnedInDraft(root) {
    const keep = state.draftClauses.filter((c) => !isFormOwnedClause(c));
    state.draftClauses = keep.concat(scrapeFormOwned(root));
    commitDraftMirror();
    const prev = state.lastVsOutcome;
    syncVsStopRowFromDraft(root);
    const next = matchVsStop(state.draftClauses).outcome || '';
    if (next === 'custom' && prev !== 'custom') setAdvancedOpen(root, true);
    state.lastVsOutcome = next;
  }

  function leafKey(c) {
    const x = stripEventDirection(c || {});
    if (x.kind === 'rsx_extreme_fast' || x.kind === 'rsx_extreme_med' || x.kind === 'rsx_extreme_steps' || x.kind === 'rsx_cross50' || isFractalDivKind(x.kind)) {
      return x.kind + ':' + String(x.interval || '');
    }
    return JSON.stringify(x);
  }

  function flattenExpr(expr) {
    if (!expr) return [];
    if (expr.clause) return [stripEventDirection(expr.clause)];
    const out = [];
    (expr.children || []).forEach((ch) => {
      flattenExpr(ch).forEach((c) => out.push(c));
    });
    return out;
  }

  function defaultExpr(clauses) {
    const list = (clauses || []).map(stripEventDirection);
    const used = {};
    const children = [];
    list.forEach((c, i) => {
      if (used[i]) return;
      if (c && (c.kind === 'rsx_extreme_fast' || c.kind === 'rsx_extreme_steps')) {
        const pair = list.findIndex((o, j) => j !== i && !used[j] && o &&
          (o.kind === 'rsx_extreme_fast' || o.kind === 'rsx_extreme_steps') &&
          o.kind !== c.kind && o.interval === c.interval);
        if (pair >= 0) {
          used[i] = true;
          used[pair] = true;
          const first = c.kind === 'rsx_extreme_fast' ? c : list[pair];
          const second = c.kind === 'rsx_extreme_steps' ? c : list[pair];
          children.push({ op: 'any_of', children: [{ clause: first }, { clause: second }] });
          return;
        }
      }
      used[i] = true;
      children.push({ clause: c });
    });
    return { op: 'all_of', children: children };
  }

  function reconcileExpr(expr, clauses) {
    const want = {};
    (clauses || []).forEach((c) => { want[leafKey(c)] = stripEventDirection(c); });
    const seen = {};
    function walk(node) {
      if (!node) return null;
      if (node.clause) {
        const key = leafKey(node.clause);
        if (!want[key] || seen[key]) return null;
        seen[key] = true;
        return { id: node.id, clause: want[key] };
      }
      const kids = (node.children || []).map(walk).filter(Boolean);
      if (!kids.length) return null;
      return { id: node.id, op: node.op === 'any_of' ? 'any_of' : 'all_of', children: kids };
    }
    const kept = walk(expr) || { op: 'all_of', children: [] };
    const root = kept.op ? kept : { op: 'all_of', children: [kept] };
    (clauses || []).forEach((c) => {
      const key = leafKey(c);
      if (!seen[key]) {
        root.children.push({ clause: stripEventDirection(c) });
        seen[key] = true;
      }
    });
    return root;
  }

  function syncExprFromClauses() {
    if (!state.exprCustom) state.draftExpr = defaultExpr(state.draftClauses);
    else state.draftExpr = reconcileExpr(state.draftExpr, state.draftClauses);
  }

  function commitDraftMirror() {
    state.draftClauses = state.draftClauses.map(stripEventDirection);
    syncExprFromClauses();
    state.draftExpr = normalizeExpr(state.draftExpr, true) || { op: 'all_of', children: [] };
    ensureExprIds(state.draftExpr);
    state.draftClauses = flattenExpr(state.draftExpr);
    state.clauses = state.draftClauses.slice();
  }

  function storage() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return null;
      localStorage.getItem(WORKSPACE_KEY);
      return localStorage;
    } catch {
      return null;
    }
  }

  function validClause(c) {
    if (!c || !c.kind) return false;
    if (c.kind === 'continuous') {
      return !!c.field && ['>', '>=', '<', '<='].indexOf(c.cmp) >= 0 && Number.isFinite(Number(c.bound));
    }
    if (c.kind === 'same_direction') return !!c.field;
    if (c.kind === 'r') {
      return c.level >= 1 && c.level <= 3 && (c.state === 'reached' || c.state === 'not_reached');
    }
    if (c.kind === 'stop') return c.state === 'touched' || c.state === 'not_touched';
    if (c.kind === 'side') return c.side === 'up' || c.side === 'down';
    if (c.kind === 'status') return !!c.status;
    if (c.kind === 'rsx_extreme_fast') {
      const dwell = Number(c.dwell);
      const n = Number(c.n);
      const search = Number(c.searchBars);
      return (c.interval === '15m' || c.interval === '1h' || c.interval === '4h' || c.interval === '1d')
        && (dwell === 1 || dwell === 2 || dwell === 3)
        && n >= 1 && search >= n + dwell + 2;
    }
    if (c.kind === 'rsx_extreme_med') {
      const dwell = Number(c.dwell);
      const n = Number(c.n);
      const search = Number(c.searchBars);
      return (c.interval === '15m' || c.interval === '1h' || c.interval === '4h' || c.interval === '1d')
        && Number.isInteger(dwell) && dwell >= 1
        && n >= 1 && search >= n + dwell + 2;
    }
    if (c.kind === 'rsx_cross50' || isFractalDivKind(c.kind)) {
      const n = Number(c.n);
      return (c.interval === '15m' || c.interval === '1h' || c.interval === '4h' || c.interval === '1d')
        && n >= 1;
    }
    if (c.kind === 'rsx_extreme_steps') {
      const n = Number(c.n);
      const search = Number(c.searchBars);
      const minStep = Number(c.minStepDelta);
      const pause = Number(c.pauseSlope);
      const retr = Number(c.minRetraceDelta);
      const brk = c.breakStrength == null ? 0 : Number(c.breakStrength);
      const bars = c.minBarsToExit == null ? 0 : Number(c.minBarsToExit);
      return (c.interval === '15m' || c.interval === '1h' || c.interval === '4h' || c.interval === '1d')
        && n >= 1 && search >= n + 2
        && Number.isFinite(minStep) && minStep > 0
        && Number.isFinite(pause) && pause >= 0 && pause < minStep
        && Number.isFinite(retr) && retr > 0
        && Number.isFinite(brk) && brk >= 0
        && Number.isFinite(bars) && bars >= 0;
    }
    return false;
  }

  function isFractalDivKind(kind) {
    return kind === 'rsx_div_fractal_a' || kind === 'rsx_div_fractal_b' || kind === 'rsx_div_fractal_c';
  }

  function isRsxNOnly(kind) {
    return kind === 'rsx_cross50' || isFractalDivKind(kind);
  }

  function isRsxEvent(c) {
    return !!(c && (c.kind === 'rsx_extreme_fast' || c.kind === 'rsx_extreme_med' || c.kind === 'rsx_extreme_steps' || c.kind === 'rsx_cross50' || isFractalDivKind(c.kind)));
  }

  function stripEventDirection(c) {
    if (!c || !isRsxEvent(c) || c.direction == null) return c;
    const out = Object.assign({}, c);
    delete out.direction;
    return out;
  }

  function sectionInterval(title) {
    if (title === 'Daily' || title === '1D' || title === '1d') return '1d';
    return title;
  }

  function defaultFastClause(interval) {
    const tf = interval || '15m';
    return { kind: 'rsx_extreme_fast', interval: tf, dwell: 2, n: 8, searchBars: 16 };
  }

  function defaultMedClause(interval) {
    const tf = interval || '15m';
    return { kind: 'rsx_extreme_med', interval: tf, dwell: 4, n: 8, searchBars: 16 };
  }

  function defaultCross50Clause(interval) {
    const tf = interval || '15m';
    return { kind: 'rsx_cross50', interval: tf, n: 8 };
  }

  function defaultFractalClause(kind, interval) {
    const tf = interval || '15m';
    return { kind: kind, interval: tf, n: 8 };
  }

  function defaultStepsClause(interval) {
    const tf = interval || '15m';
    return {
      kind: 'rsx_extreme_steps', interval: tf, n: 8, searchBars: 40,
      minStepDelta: 1, pauseSlope: 0.15, minRetraceDelta: 1,
      breakStrength: 0.6, minBarsToExit: 7, requireExitAccel: false,
    };
  }

  function defaultEventClause(kind, interval) {
    if (kind === 'rsx_extreme_steps') return defaultStepsClause(interval);
    if (kind === 'rsx_extreme_med') return defaultMedClause(interval);
    if (kind === 'rsx_cross50') return defaultCross50Clause(interval);
    if (isFractalDivKind(kind)) return defaultFractalClause(kind, interval);
    return defaultFastClause(interval);
  }

  function workspaceSnapshot(root) {
    const nameEl = root && root.querySelector('[data-save-name]');
    const cmp = root && root.querySelector('[data-coord-cmp]');
    const bound = root && root.querySelector('[data-coord-bound]');
    return {
      v: WORKSPACE_VER,
      source: state.source || 'all',
      entryId: state.entryId || '',
      draftClauses: state.draftClauses.filter(validClause).map((c) => stripEventDirection(Object.assign({}, c))),
      draftExpr: state.draftExpr,
      exprCustom: !!state.exprCustom,
      selectedField: state.selectedField || '',
      editorCmp: (cmp && cmp.value) || state.editorCmp || '>=',
      editorBound: (bound && bound.value != null) ? String(bound.value) : String(state.editorBound || ''),
      name: nameEl ? String(nameEl.value || '') : '',
      nameTouched: !!state.nameTouched,
      showStars: !!state.showStars,
      catalogOpen: Object.assign({}, state.catalogOpen),
      conditionsOpen: state.conditionsOpen !== false,
      diagramOpen: !!state.diagramOpen,
      advancedOpen: !!state.advancedOpen,
      mode: state.mode === 'compare' ? 'compare' : 'build',
      compareA: state.compareA || '',
      compareB: state.compareB || '',
      compareUserPicked: !!state.compareUserPicked,
      clauseHints: Object.assign({}, state.clauseHints),
    };
  }

  function persistWorkspace(root) {
    if (state.persistMuted || state.skipPersist) return true;
    const box = storage();
    if (!box) return true;
    try {
      box.setItem(WORKSPACE_KEY, JSON.stringify(workspaceSnapshot(root ||
        (typeof document !== 'undefined' ? document.getElementById('star-lens') : null))));
      return true;
    } catch {
      return false;
    }
  }

  function persistSoon(root) {
    if (state.persistMuted || state.skipPersist) return;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = 0;
      persistWorkspace(root);
    }, 80);
  }

  function readWorkspace() {
    const box = storage();
    if (!box) return null;
    try {
      const raw = box.getItem(WORKSPACE_KEY);
      if (!raw) return null;
      const doc = JSON.parse(raw);
      if (!doc || (doc.v !== 1 && doc.v !== 2)) return null;
      const clauses = Array.isArray(doc.draftClauses)
        ? doc.draftClauses.map(stripEventDirection).filter(validClause) : [];
      const hints = {};
      if (doc.clauseHints && typeof doc.clauseHints === 'object') {
        Object.keys(doc.clauseHints).forEach((k) => {
          if (validClause(doc.clauseHints[k])) hints[k] = Object.assign({}, doc.clauseHints[k]);
        });
      }
      const catalogOpen = {};
      if (doc.catalogOpen && typeof doc.catalogOpen === 'object') {
        Object.keys(doc.catalogOpen).forEach((k) => { catalogOpen[k] = !!doc.catalogOpen[k]; });
      }
      return {
        v: WORKSPACE_VER,
        source: typeof doc.source === 'string' && doc.source ? doc.source : 'all',
        entryId: doc.v === 2 && typeof doc.entryId === 'string' ? doc.entryId : '',
        draftClauses: clauses,
        draftExpr: doc.draftExpr && doc.draftExpr.op ? doc.draftExpr : null,
        exprCustom: !!doc.exprCustom,
        selectedField: typeof doc.selectedField === 'string' ? doc.selectedField : '',
        editorCmp: doc.editorCmp === '>' || doc.editorCmp === '<' || doc.editorCmp === '<=' ? doc.editorCmp : '>=',
        editorBound: doc.editorBound == null ? '' : String(doc.editorBound),
        name: typeof doc.name === 'string' ? doc.name : '',
        nameTouched: !!doc.nameTouched,
        showStars: !!doc.showStars,
        catalogOpen: catalogOpen,
        conditionsOpen: doc.conditionsOpen !== false,
        diagramOpen: !!doc.diagramOpen,
        advancedOpen: !!doc.advancedOpen,
        mode: doc.mode === 'compare' ? 'compare' : 'build',
        compareA: typeof doc.compareA === 'string' ? doc.compareA : '',
        compareB: typeof doc.compareB === 'string' ? doc.compareB : '',
        compareUserPicked: !!doc.compareUserPicked,
        clauseHints: hints,
      };
    } catch {
      return null;
    }
  }

  function applyWorkspaceState(doc) {
    if (!doc) return;
    state.hadWorkspace = true;
    state.source = doc.source || 'all';
    state.entryId = doc.entryId || '';
    state.draftClauses = (doc.draftClauses || []).slice();
    state.exprCustom = !!doc.exprCustom;
    if (doc.draftExpr && doc.draftExpr.op) state.draftExpr = doc.draftExpr;
    commitDraftMirror();
    state.selectedField = doc.selectedField || '';
    state.editorCmp = doc.editorCmp || '>=';
    state.editorBound = doc.editorBound || '';
    state.nameTouched = !!doc.nameTouched;
    state.showStars = !!doc.showStars;
    state.catalogOpen = Object.assign({}, doc.catalogOpen || {});
    state.conditionsOpen = doc.conditionsOpen !== false;
    state.diagramOpen = !!doc.diagramOpen;
    state.advancedOpen = !!doc.advancedOpen;
    state.lastVsOutcome = matchVsStop(state.draftClauses).outcome || '';
    state.mode = doc.mode === 'compare' ? 'compare' : 'build';
    state.compareA = doc.compareA || '';
    state.compareB = doc.compareB || '';
    state.compareUserPicked = !!doc.compareUserPicked;
    state.clauseHints = Object.assign({}, doc.clauseHints || {});
    state.last = null;
  }

  function applyWorkspaceChrome(root, doc) {
    if (!root || !doc) return;
    const cond = root.querySelector('[data-conditions-fold]');
    if (cond) cond.open = doc.conditionsOpen !== false;
    const diagram = root.querySelector('[data-diagram-settings]');
    if (diagram) diagram.open = !!doc.diagramOpen;
    const advanced = root.querySelector('[data-advanced-outcome]');
    if (advanced) advanced.open = !!doc.advancedOpen;
    const show = root.querySelector('[data-show]');
    if (show) show.checked = !!doc.showStars;
    const nameEl = root.querySelector('[data-save-name]');
    if (nameEl && doc.nameTouched) nameEl.value = doc.name || '';
    const cmp = root.querySelector('[data-coord-cmp]');
    const bound = root.querySelector('[data-coord-bound]');
    if (cmp && doc.editorCmp) cmp.value = doc.editorCmp;
    if (bound && doc.editorBound !== '') bound.value = doc.editorBound;
    setMode(doc.mode, root);
  }

  function askUser(message, ask) {
    if (typeof ask === 'function') return !!ask(message);
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return !!window.confirm(message);
    }
    return true;
  }

  function rememberHint(clause) {
    if (!clause) return;
    if (isRsxEvent(clause)) {
      state.clauseHints[eventRowKey(clause.kind, clause.interval)] = stripEventDirection(Object.assign({}, clause));
      return;
    }
    if (!clause.field) return;
    state.clauseHints[clause.field] = Object.assign({}, clause);
  }

  function rememberHints(rows) {
    (rows || []).forEach(rememberHint);
  }

  function cloneClause(c) {
    return c ? Object.assign({}, c) : null;
  }

  function clearCoordinateStaging(root) {
    state.selectedField = '';
    if (!root) return;
    const panel = root.querySelector('[data-coord-panel]');
    const hid = root.querySelector('[data-coord-id]');
    if (panel) panel.hidden = true;
    if (hid) hid.value = '';
  }

  function syncFormControlsFromDraft(root) {
    if (!root) return;
    clearFormFilters(root);
    state.draftClauses.forEach((c) => {
      if (!isFormOwnedClause(c)) return;
      if (c.kind === 'continuous') {
        const on = root.querySelector('[data-num="' + c.field + '"]');
        const cmp = root.querySelector('[data-cmp="' + c.field + '"]');
        const val = root.querySelector('[data-bound="' + c.field + '"]');
        if (on) on.checked = true;
        if (cmp && c.cmp) cmp.value = c.cmp;
        if (val) val.value = compactBound(toDisplayBound(c.field, c.bound));
      } else if (c.kind === 'r' || c.kind === 'stop') {
        EVENTS.forEach((item) => {
          if (c.kind === 'r' && item.kind === 'r' && item.level === c.level) {
            const sel = root.querySelector('[data-event="' + item.name + '"]');
            if (sel) sel.value = c.state || '';
          }
          if (c.kind === 'stop' && item.kind === 'stop') {
            const sel = root.querySelector('[data-event="' + item.name + '"]');
            if (sel) sel.value = c.state || '';
          }
        });
      } else if (c.kind === 'side') {
        const side = root.querySelector('[data-side]');
        if (side) side.value = c.side || '';
      } else if (c.kind === 'status') {
        const status = root.querySelector('[data-status]');
        if (status) status.value = c.status || '';
      }
    });
    syncVsStopRowFromDraft(root);
    state.lastVsOutcome = matchVsStop(state.draftClauses).outcome || '';
  }

  function stagedCoordClause(root, fieldId) {
    if (!root) return null;
    const id = fieldId || (root.querySelector('[data-coord-id]') || {}).value || '';
    if (!id) return null;
    const hint = state.clauseHints[id];
    if (hint && hint.kind === 'same_direction') {
      return { kind: 'same_direction', field: id };
    }
    const editorId = (root.querySelector('[data-coord-id]') || {}).value;
    if (editorId === id) {
      const ccmp = root.querySelector('[data-coord-cmp]');
      const cval = root.querySelector('[data-coord-bound]');
      const n = Number(cval && cval.value);
      if (Number.isFinite(n)) {
        return { kind: 'continuous', field: id, cmp: ccmp ? ccmp.value : '>=', bound: n };
      }
    }
    return null;
  }

  function defaultCoordClause(root, fieldId) {
    const staged = stagedCoordClause(root, fieldId);
    if (staged) return staged;
    const hint = state.clauseHints[fieldId];
    if (hint && hint.kind === 'continuous' && Number.isFinite(Number(hint.bound))) {
      return cloneClause(hint);
    }
    let bound = 0;
    const nums = (state.last && state.last.numbers) || [];
    const pic = nums.find((n) => n.field === fieldId);
    if (pic && pic.rangeOk && Number.isFinite(Number(pic.min))) bound = Number(pic.min);
    return { kind: 'continuous', field: fieldId, cmp: '>=', bound: bound };
  }

  function fillCoordEditor(root, id, clause) {
    const entry = (state.catalog || []).find((e) => e.id === id) || {
      id: id, label: id, group: '', timeframe: '', unit: '',
    };
    const panel = root && root.querySelector('[data-coord-panel]');
    const hid = root && root.querySelector('[data-coord-id]');
    const lab = root && root.querySelector('[data-coord-label]');
    const shown = root && root.querySelector('[data-coord-shown]');
    const meta = root && root.querySelector('[data-coord-meta]');
    const bound = root && root.querySelector('[data-coord-bound]');
    const cmp = root && root.querySelector('[data-coord-cmp]');
    const slide = root && root.querySelector('[data-slide="coord"]');
    if (panel) panel.hidden = false;
    if (hid) hid.value = id;
    if (lab) lab.textContent = entry.label || id;
    if (shown) shown.textContent = id;
    if (meta) {
      meta.textContent = [entry.group, entry.timeframe, entry.unit].filter(Boolean).join(' · ');
    }
    if (clause && clause.kind === 'continuous') {
      if (cmp && clause.cmp) cmp.value = clause.cmp;
      if (bound) bound.value = String(clause.bound);
      if (slide) {
        slide.disabled = false;
        slide.value = String(clause.bound);
      }
    }
    if (bound) bound.disabled = false;
    if (slide) slide.disabled = false;
  }

  function nodeReport(path) {
    const nodes = state.last && Array.isArray(state.last.nodes) ? state.last.nodes : [];
    return nodes.find((n) => n && n.path === path) || null;
  }

  function clauseTitle(c) {
    if (!c || !c.kind) return 'Condition';
    if (c.kind === 'rsx_extreme_fast') return 'Extreme Fast';
    if (c.kind === 'rsx_extreme_med') return 'Extreme Medium';
    if (c.kind === 'rsx_extreme_steps') return 'Extreme Steps';
    if (c.kind === 'rsx_cross50') return 'Cross50';
    if (c.kind === 'rsx_div_fractal_a') return 'Div Fractal A';
    if (c.kind === 'rsx_div_fractal_b') return 'Div Fractal B';
    if (c.kind === 'rsx_div_fractal_c') return 'Div Fractal C';
    if (c.kind === 'continuous' && c.field) {
      return fieldLabel(c.field) + ' ' + (c.cmp || '') + ' ' + formatBoundLabel(toDisplayBound(c.field, c.bound));
    }
    return clauseLabel(c) || c.kind;
  }

  function clauseMeta(c) {
    if (!c) return '';
    if (c.kind === 'rsx_extreme_fast') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' · Dwell ' + c.dwell + ' · N ' + c.n;
    }
    if (c.kind === 'rsx_extreme_med') {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' · Dwell ' + c.dwell + ' · N ' + c.n;
    }
    if (c.kind === 'rsx_extreme_steps' || c.kind === 'rsx_cross50' || isFractalDivKind(c.kind)) {
      const tf = c.interval === '1d' ? '1D' : (c.interval || '');
      return tf + ' · N ' + c.n;
    }
    if (c.field) return fieldLabel(c.field);
    return '';
  }

  function exprDisplayName(node) {
    if (!node) return 'Condition';
    if (node.clause) {
      const meta = clauseMeta(node.clause);
      return clauseTitle(node.clause) + (meta ? ' · ' + meta : '');
    }
    return node.op === 'any_of' ? 'Any of · at least one' : 'All of · every requirement';
  }

  function exprShortName(node) {
    if (!node) return 'item';
    if (node.clause) {
      if (node.clause.kind === 'rsx_extreme_fast') return 'Fast';
      if (node.clause.kind === 'rsx_extreme_med') return 'Medium';
      if (node.clause.kind === 'rsx_extreme_steps') return 'Steps';
      if (node.clause.kind === 'rsx_cross50') return 'Cross50';
      if (node.clause.kind === 'rsx_div_fractal_a') return 'Div A';
      if (node.clause.kind === 'rsx_div_fractal_b') return 'Div B';
      if (node.clause.kind === 'rsx_div_fractal_c') return 'Div C';
      return clauseLabel(node.clause) || 'item';
    }
    return node.op === 'any_of' ? 'Any of' : 'All of';
  }

  function unwrapVisual(node, path) {
    let cur = node;
    let curPath = path;
    while (cur && cur.op && (cur.children || []).length === 1) {
      cur = cur.children[0];
      curPath = curPath + '.0';
    }
    return { node: cur, path: curPath };
  }

  function pairLineHtml(node, path) {
    const rep = nodeReport(path);
    if (!rep || !rep.hasPair || !node || !node.children || node.children.length !== 2) return '';
    const a = exprShortName(node.children[0]);
    const b = exprShortName(node.children[1]);
    return '<div class="star-lens-expr-pair">Union ' + formatCount(rep.union) +
      ' · Shared ' + formatCount(rep.shared) +
      ' · ' + escapeText(a) + ' only ' + formatCount(rep.firstOnly) +
      ' · ' + escapeText(b) + ' only ' + formatCount(rep.secondOnly) + '</div>';
  }

  function findPairGroup() {
    if (state.exprInspect) {
      const node = nodeAt(state.exprInspect);
      const rep = nodeReport(state.exprInspect);
      if (node && node.op && node.children && node.children.length === 2 && rep && rep.hasPair) {
        return { node: node, path: state.exprInspect, rep: rep };
      }
    }
    let found = null;
    function walk(node, path) {
      if (!node || found) return;
      const rep = nodeReport(path);
      if (node.op && node.children && node.children.length === 2 && rep && rep.hasPair) {
        found = { node: node, path: path, rep: rep };
        return;
      }
      (node.children || []).forEach((ch, i) => walk(ch, path + '.' + i));
    }
    walk(state.draftExpr, 'r');
    return found;
  }

  function exprScaleHtml() {
    const last = state.last;
    if (!last || !Number.isFinite(Number(last.population)) || !Number.isFinite(Number(last.lensPass))) {
      return '<div class="star-lens-expr-scale star-lens-expr-scale--empty">Population scale unavailable</div>';
    }
    const pop = Number(last.population);
    const kept = Number(last.lensPass);
    if (!(pop > 0)) {
      return '<div class="star-lens-expr-scale star-lens-expr-scale--empty">Population scale unavailable</div>';
    }
    const excluded = pop - kept;
    const keptW = (100 * kept) / pop;
    const exclW = (100 * excluded) / pop;
    return '<div class="star-lens-expr-scale">' +
      '<div class="star-lens-mbar" aria-hidden="true">' +
      (kept > 0 ? '<span class="star-lens-mbar-share" style="width:' + keptW.toFixed(2) + '%"></span>' : '') +
      (excluded > 0 ? '<span class="star-lens-mbar-a" style="width:' + exclW.toFixed(2) + '%"></span>' : '') +
      '</div>' +
      '<div class="star-lens-expr-pair">Kept ' + formatCount(kept) +
      ' · Excluded ' + formatCount(excluded) + '</div></div>';
  }

  function exprHeaderHtml() {
    const inspectNode = state.exprInspect ? nodeAt(state.exprInspect) : null;
    const inspectRep = state.exprInspect ? nodeReport(state.exprInspect) : null;
    const inspectHtml = inspectNode && inspectRep
      ? '<div class="star-lens-expr-inspect">Inspect · ' + escapeText(exprDisplayName(inspectNode)) +
        ' · ' + formatCount(inspectRep.count) + ' in parent</div>'
      : '';
    return exprScaleHtml() + inspectHtml;
  }

  let exprIdSeq = 1;

  function newExprId() {
    exprIdSeq += 1;
    return 'n' + exprIdSeq;
  }

  function ensureExprIds(node) {
    if (!node) return;
    if (!node.id) node.id = newExprId();
    (node.children || []).forEach(ensureExprIds);
  }

  function findById(id, node, path) {
    node = node || state.draftExpr;
    path = path || 'r';
    if (!node) return null;
    if (node.id === id) return { node: node, path: path };
    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) {
      const hit = findById(id, kids[i], path + '.' + i);
      if (hit) return hit;
    }
    return null;
  }

  function selectedIds() {
    return Object.keys(state.exprSel || {}).filter((id) => state.exprSel[id] && findById(id));
  }

  function selectedClauses() {
    return selectedIds().map((id) => findById(id)).filter((hit) => hit && hit.node && hit.node.clause);
  }

  function suggestOp(ids) {
    const nodes = ids.map((id) => findById(id)).filter((hit) => hit && hit.node && hit.node.clause);
    if (nodes.length < 2) return 'all_of';
    const kinds = nodes.map((hit) => hit.node.clause.kind);
    const tfs = nodes.map((hit) => hit.node.clause.interval || '');
    const events = kinds.every((k) => k === 'rsx_extreme_fast' || k === 'rsx_extreme_steps');
    const sameTf = tfs.every((tf) => tf && tf === tfs[0]);
    return events && sameTf ? 'any_of' : 'all_of';
  }

  function sameParentIds(ids) {
    if (!ids.length) return false;
    const parents = ids.map((id) => {
      const hit = findById(id);
      return hit ? parentPath(hit.path) : '';
    });
    return parents.every((p) => p && p === parents[0]);
  }

  function groupChoiceLabel(node) {
    if (!node || !node.op) return 'Group';
    const names = (node.children || []).map((ch) => ch.clause ? clauseTitle(ch.clause) : groupChoiceLabel(ch));
    const op = node.op === 'any_of' ? 'Any of' : 'All of';
    return op + ' · ' + names.join(' / ');
  }

  function exprToolbarHtml() {
    const ids = selectedIds();
    const note = state.exprNote ? '<div class="star-lens-expr-note">' + escapeText(state.exprNote) + '</div>' : '';
    if (!ids.length) return note;
    const op = state.exprOp || suggestOp(ids);
    let actions = '';
    if (ids.length >= 2) {
      if (sameParentIds(ids)) {
        actions = '<span>Group as</span>' +
          '<select data-expr-group-op aria-label="Group as">' +
          '<option value="any_of"' + (op === 'any_of' ? ' selected' : '') + '>Any of</option>' +
          '<option value="all_of"' + (op === 'all_of' ? ' selected' : '') + '>All of</option>' +
          '</select>' +
          '<button type="button" data-expr-group>Group</button>';
      } else {
        actions = '<span>Select conditions in the same group to combine them.</span>';
      }
    } else {
      const hit = findById(ids[0]);
      const parent = hit ? parentPath(hit.path) : '';
      const canOut = parent && parent !== 'r';
      const dests = listGroupChoices().filter((g) => g.id && g.id !== (hit && findById(ids[0]) && nodeAt(parent) && nodeAt(parent).id));
      if (canOut) actions += '<button type="button" data-expr-out>Move out</button>';
      if (dests.length) {
        actions += '<select data-expr-dest aria-label="Move to group">' +
          dests.map((g) => '<option value="' + escapeText(g.id) + '">' + escapeText(g.label) + '</option>').join('') +
          '</select><button type="button" data-expr-move>Move</button>';
      }
    }
    return note + '<div class="star-lens-proto-bar">' +
      '<span>' + ids.length + ' selected</span>' +
      actions +
      '<button type="button" data-expr-cancel>Cancel</button>' +
      '</div>';
  }

  function exprNodeHtml(node, path, visualRoot) {
    if (!node) return '';
    const vis = unwrapVisual(node, path);
    node = vis.node;
    path = vis.path;
    const rep = nodeReport(path);
    const count = rep ? formatCount(rep.count) : '—';
    if (node.clause) {
      const title = clauseTitle(node.clause);
      const meta = clauseMeta(node.clause);
      const gear = isRsxEvent(node.clause)
        ? '<button type="button" class="star-rsx-gear" data-expr-gear="' + escapeText(path) +
          '" aria-label="Settings">⚙</button>'
        : '';
      const on = !!(node.id && state.exprSel[node.id]);
      return '<div class="star-lens-expr-leaf' + (on ? ' is-selected' : '') +
        '" draggable="true" data-expr-path="' + escapeText(path) + '">' +
        '<button type="button" class="star-lens-proto-sel' + (on ? ' is-on' : '') +
          '" data-expr-sel="' + escapeText(node.id || '') + '" aria-label="Select condition"></button>' +
        '<button type="button" class="star-lens-expr-name" data-draft-open-path="' + escapeText(path) + '">' +
        '<span class="star-lens-expr-title">' + escapeText(title) + '</span>' +
        (meta ? '<span class="star-lens-expr-meta">' + escapeText(meta) + '</span>' : '') +
        '</button>' +
        '<span class="star-lens-expr-count" title="Against parent">' + count + '</span>' +
        gear +
        '<button type="button" class="star-lens-expr-x" data-expr-remove="' + escapeText(node.id || path) +
        '" aria-label="Remove condition">×</button>' +
        '</div>';
    }
    const open = state.exprOpen[path] !== false;
    const any = node.op === 'any_of';
    const title = any ? 'Any of · at least one' : 'All of · every requirement';
    const kids = open ? (node.children || []).map((ch, i) => exprNodeHtml(ch, path + '.' + i, false)).join('') : '';
    const nestedCount = visualRoot
      ? ''
      : '<span class="star-lens-expr-count" title="Group against parent">' + count + ' in parent</span>';
    const cls = 'star-lens-expr-group' + (any ? ' star-lens-expr-group--any' : ' star-lens-expr-group--all');
    return '<div class="' + cls + '" data-expr-drop="' + escapeText(path) + '">' +
      '<div class="star-lens-expr-group-h">' +
      '<button type="button" class="star-lens-expr-fold" data-expr-fold="' + escapeText(path) + '">' +
        (open ? '▾' : '▸') + '</button>' +
      '<button type="button" class="star-lens-expr-opname" data-expr-inspect="' + escapeText(path) + '">' +
        title + '</button>' +
      '<select class="star-lens-expr-op" data-expr-op="' + escapeText(node.id || path) + '" aria-label="Change group relationship">' +
        '<option value="all_of"' + (node.op === 'all_of' ? ' selected' : '') + '>All of</option>' +
        '<option value="any_of"' + (node.op === 'any_of' ? ' selected' : '') + '>Any of</option>' +
      '</select>' +
      nestedCount +
      '</div>' + pairLineHtml(node, path) +
      (open ? '<div class="star-lens-expr-kids">' + kids + '</div>' : '') +
      '</div>';
  }

  function paintDraftList(root) {
    if (!root) return;
    const box = root.querySelector('[data-draft-list]');
    const count = root.querySelector('[data-draft-count]');
    if (count) count.textContent = String(state.draftClauses.length);
    if (!box) return;
    ensureExprIds(state.draftExpr);
    const recipe = (!state.draftExpr || !(state.draftExpr.children || []).length)
      ? '<div class="star-lens-empty">No active conditions.</div>'
      : '<div class="star-lens-expr-recipe" data-expr-drop="r">' + exprNodeHtml(state.draftExpr, 'r', true) + '</div>';
    box.innerHTML = exprHeaderHtml() + recipe + exprToolbarHtml();
  }

  function nodeAt(path) {
    const parts = String(path || '').split('.');
    if (parts[0] !== 'r') return null;
    let node = state.draftExpr;
    for (let i = 1; i < parts.length; i++) {
      const idx = Number(parts[i]);
      if (!node || !node.children || !node.children[idx]) return null;
      node = node.children[idx];
    }
    return node;
  }

  function parentPath(path) {
    const i = String(path).lastIndexOf('.');
    return i < 0 ? '' : path.slice(0, i);
  }

  function markExprCustom() {
    state.exprCustom = true;
  }

  function setGroupOp(pathOrId, op) {
    const hit = findById(pathOrId);
    const node = hit ? hit.node : nodeAt(pathOrId);
    if (!node || !node.op) return false;
    node.op = op === 'any_of' ? 'any_of' : 'all_of';
    markExprCustom();
    return true;
  }

  function cloneNode(node) {
    return JSON.parse(JSON.stringify(node));
  }

  function normalizeExpr(node, isRoot) {
    if (!node) return null;
    if (node.clause) return node;
    node.children = (node.children || []).map((ch) => normalizeExpr(ch, false)).filter(Boolean);
    if (!isRoot && node.children.length === 1) return node.children[0];
    if (!isRoot && node.children.length === 0) return null;
    return node;
  }

  function commitExprMutation() {
    state.draftExpr = normalizeExpr(state.draftExpr, true) || { op: 'all_of', children: [] };
    markExprCustom();
    state.draftClauses = flattenExpr(state.draftExpr);
  }

  function takePath(path) {
    if (!path || path === 'r') return null;
    const p = parentPath(path);
    const parent = nodeAt(p);
    const idx = Number(path.slice(p.length + 1));
    if (!parent || !parent.children || !parent.children[idx]) return null;
    const node = parent.children[idx];
    parent.children.splice(idx, 1);
    return { node: node, parentPath: p, index: idx };
  }

  function removePath(path) {
    if (!takePath(path)) return false;
    commitExprMutation();
    return true;
  }

  function removeById(id) {
    const hit = findById(id);
    if (hit) return removePath(hit.path);
    return removePath(id);
  }

  function movePath(path, destPath, atIndex) {
    if (!path || path === 'r' || path === destPath) return;
    if (destPath.indexOf(path + '.') === 0) return;
    const taken = takePath(path);
    if (!taken) return;
    const dest = destPath === 'r' ? state.draftExpr : nodeAt(destPath);
    if (!dest || !dest.op) {
      const parent = nodeAt(taken.parentPath);
      if (parent && parent.children) parent.children.splice(taken.index, 0, taken.node);
      return;
    }
    dest.children = dest.children || [];
    const idx = Number.isFinite(atIndex) ? Math.max(0, Math.min(atIndex, dest.children.length)) : dest.children.length;
    dest.children.splice(idx, 0, taken.node);
    commitExprMutation();
  }

  function moveOut(path) {
    if (!path || path === 'r') return;
    const p = parentPath(path);
    if (!p || p === 'r') return;
    const gp = parentPath(p);
    const groupIndex = Number(p.slice(gp.length + 1));
    movePath(path, gp || 'r', groupIndex + 1);
  }

  function groupWith(path, otherPath, op) {
    if (!path || !otherPath || path === otherPath) return;
    const nodeA = nodeAt(path);
    const nodeB = nodeAt(otherPath);
    if (!nodeA || !nodeB) return;
    const copyA = cloneNode(nodeA);
    const copyB = cloneNode(nodeB);
    const parentA = parentPath(path) || 'r';
    const parentB = parentPath(otherPath) || 'r';
    const idxA = Number(path.slice(parentA.length + 1));
    const idxB = Number(otherPath.slice(parentB.length + 1));
    const removals = [
      { path: path, parent: parentA, idx: idxA },
      { path: otherPath, parent: parentB, idx: idxB },
    ].sort((x, y) => y.path.length - x.path.length || y.idx - x.idx);
    removals.forEach((item) => takePath(item.path));
    const destParentPath = parentA === parentB ? parentA : 'r';
    const dest = destParentPath === 'r' ? state.draftExpr : nodeAt(destParentPath);
    if (!dest || !dest.op) return;
    const insertAt = parentA === parentB ? Math.min(idxA, idxB) : dest.children.length;
    const first = idxA <= idxB || parentA !== parentB ? copyA : copyB;
    const second = first === copyA ? copyB : copyA;
    dest.children.splice(Math.max(0, insertAt), 0, {
      op: op === 'all_of' ? 'all_of' : 'any_of',
      children: [first, second],
    });
    commitExprMutation();
  }

  function wrapPath(path, op) {
    const node = nodeAt(path);
    if (!node) return;
    const p = parentPath(path) || 'r';
    const parent = p === 'r' ? state.draftExpr : nodeAt(p);
    const idx = Number(path.slice(p.length + 1));
    if (!parent || !parent.children || !parent.children[idx]) return;
    parent.children[idx] = {
      op: op === 'all_of' ? 'all_of' : 'any_of',
      children: [parent.children[idx]],
    };
    markExprCustom();
    state.draftClauses = flattenExpr(state.draftExpr);
  }

  function listGroupChoices() {
    ensureExprIds(state.draftExpr);
    const out = [];
    function walk(node, path) {
      if (!node || !node.op) return;
      out.push({ id: node.id, path: path, label: path === 'r' ? 'All of · every requirement' : groupChoiceLabel(node) });
      (node.children || []).forEach((ch, i) => walk(ch, path + '.' + i));
    }
    walk(state.draftExpr, 'r');
    return out;
  }

  function groupSelected(ids, op) {
    if (!ids || ids.length < 2 || !sameParentIds(ids)) return false;
    const hits = ids.map((id) => findById(id)).filter(Boolean);
    if (hits.length !== ids.length) return false;
    const parent = parentPath(hits[0].path) || 'r';
    const dest = parent === 'r' ? state.draftExpr : nodeAt(parent);
    if (!dest || !dest.op) return false;
    const ordered = hits.slice().sort((a, b) => {
      const ia = Number(a.path.slice(parent.length + 1));
      const ib = Number(b.path.slice(parent.length + 1));
      return ia - ib;
    });
    const copies = ordered.map((hit) => cloneNode(hit.node));
    ordered.slice().reverse().forEach((hit) => takePath(hit.path));
    const insertAt = Math.min.apply(null, ordered.map((hit) => Number(hit.path.slice(parent.length + 1))));
    dest.children.splice(Math.max(0, insertAt), 0, {
      id: newExprId(),
      op: op === 'all_of' ? 'all_of' : 'any_of',
      children: copies,
    });
    commitExprMutation();
    return true;
  }

  function applyExprEdit(root, mutate, keepSelection) {
    const prevExpr = cloneNode(state.draftExpr);
    const prevClauses = state.draftClauses.slice();
    const prevCustom = state.exprCustom;
    const ok = mutate();
    if (ok === false) return false;
    ensureExprIds(state.draftExpr);
    if (!keepSelection) {
      state.exprSel = {};
      state.exprOp = '';
    }
    state.last = null;
    if (!persistWorkspace(root)) {
      state.draftExpr = prevExpr;
      state.draftClauses = prevClauses;
      state.exprCustom = prevCustom;
      state.exprNote = 'The expression could not be saved. The previous recipe was kept.';
      if (root) {
        syncFormControlsFromDraft(root);
        refreshDraftViews(root);
      } else {
        paintDraftList(root);
      }
      return false;
    }
    state.exprNote = '';
    if (root) {
      syncFormControlsFromDraft(root);
      refreshDraftViews(root);
      evaluate();
    }
    return true;
  }

  function listLeafChoices(exceptPath) {
    const out = [];
    function walk(node, path) {
      if (!node) return;
      if (node.clause && path !== exceptPath) {
        out.push({ path: path, label: exprDisplayName(node) });
        return;
      }
      (node.children || []).forEach((ch, i) => walk(ch, path + '.' + i));
    }
    walk(state.draftExpr, 'r');
    return out;
  }

  function refreshDraftViews(root) {
    commitDraftMirror();
    paintDraftList(root);
    if (root) renderCatalog(root, state.catalog);
    persistSoon(root);
  }

  function clearFormFilters(root) {
    if (!root) return;
    FIELDS.forEach((item) => {
      const on = root.querySelector('[data-num="' + item.field + '"]');
      if (on) on.checked = false;
    });
    const distBound = root.querySelector('[data-bound="r1DistancePercent"]');
    if (distBound) distBound.value = '';
    EVENTS.forEach((item) => {
      const sel = root.querySelector('[data-event="' + item.name + '"]');
      if (sel) sel.value = '';
    });
    const side = root.querySelector('[data-side]');
    if (side) side.value = '';
    const status = root.querySelector('[data-status]');
    if (status) status.value = '';
  }

  function findEntry(id) {
    const rows = state.entriesList || [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].id === id) return rows[i];
    }
    return null;
  }

  function findBuiltin(id) {
    const rows = state.sourcesList || [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].id === id && !isSavedChild(rows[i])) return rows[i];
    }
    return null;
  }

  function currentName(root) {
    const el = root && root.querySelector('[data-save-name]');
    return el ? String(el.value || '') : '';
  }

  function workFingerprint(root) {
    const staged = stagedCoordClause(root, state.selectedField);
    return JSON.stringify({
      entryId: state.entryId || '',
      source: state.source || 'all',
      name: currentName(root),
      clauses: state.draftClauses,
      staged: staged && staged.kind === 'continuous' && !fieldDraftCount(state.selectedField) ? staged : null,
    });
  }

  function captureBaseline(root) {
    state.baseline = workFingerprint(root);
  }

  function isDirty(root) {
    if (!state.baseline) {
      const staged = stagedCoordClause(root, state.selectedField);
      const extra = staged && staged.kind === 'continuous' && !fieldDraftCount(state.selectedField);
      return !!(state.draftClauses.length || state.entryId || state.nameTouched || extra);
    }
    return workFingerprint(root) !== state.baseline;
  }

  function syncUpdateButton(root) {
    const btn = root && root.querySelector('[data-update]');
    if (btn) btn.hidden = !state.entryId;
  }

  function pickerLabel() {
    if (state.entryId) {
      const e = findEntry(state.entryId);
      if (e) return (e.name || 'Saved') + ' · ' + formatCount(e.count);
    }
    const b = findBuiltin(state.source || 'all');
    if (b) return (b.name || lensSourceLabel(b.id)) + ' · ' + formatCount(b.count);
    if (state.source && state.source !== 'all') return 'Parent · ' + shortId(state.source);
    return 'All Stars';
  }

  const PARENT_SOURCE_NAMES = {
    all: 'All Stars',
    up: 'Up',
    down: 'Down',
    survived: 'Survived',
    stop_first: 'Stop First',
    unordered: 'Unordered',
    discovery: 'Discovery',
    holdout: 'Holdout',
  };

  function parentSourceLabel() {
    const id = state.source || 'all';
    const b = findBuiltin(id);
    if (b) return b.name || PARENT_SOURCE_NAMES[id] || id;
    const pops = state.sourcesList || [];
    const pop = pops.find((p) => p && (p.id === id || p.snapshotId === id));
    if (pop) return selectorLabel(pop) || pop.name || PARENT_SOURCE_NAMES[id] || shortId(id);
    const entries = state.entriesList || [];
    const ent = entries.find((e) => e && e.snapshotId === id);
    if (ent) return ent.name || shortId(id);
    if (PARENT_SOURCE_NAMES[id]) return PARENT_SOURCE_NAMES[id];
    if (id && id !== 'all') return shortId(id);
    return 'All Stars';
  }

  function paintParentSource(root) {
    const el = root && root.querySelector('[data-parent-source]');
    if (!el) return;
    const name = parentSourceLabel();
    const host = el.querySelector && el.querySelector('[data-explain="parent"]');
    if (host && typeof document !== 'undefined' && document.createTextNode) {
      while (host.nextSibling) el.removeChild(host.nextSibling);
      el.appendChild(document.createTextNode(': ' + name));
      return;
    }
    el.textContent = 'Parent: ' + name;
  }

  function lensSourceLabel(id) {
    if (id === 'all') return 'All Stars';
    const b = findBuiltin(id);
    return (b && b.name) || PARENT_SOURCE_NAMES[id] || id;
  }

  function popNameQuery() {
    return String(state.popSearch || '').trim().toLowerCase();
  }

  function popNameMatches(name) {
    const q = popNameQuery();
    if (!q) return true;
    return String(name || '').toLowerCase().indexOf(q) >= 0;
  }

  function clearPopSearch(root) {
    state.popSearch = '';
    const el = root && root.querySelector('[data-pop-search]');
    if (el) el.value = '';
  }

  function syncPopSearchInput(root) {
    const el = root && root.querySelector('[data-pop-search]');
    if (el) el.value = state.popSearch || '';
  }

  function focusPopSearch(root) {
    syncPopSearchInput(root);
    const el = root && root.querySelector('[data-pop-search]');
    if (el && typeof el.focus === 'function') el.focus();
  }

  function hidePopMenu(root) {
    const menu = root && root.querySelector('[data-pop-menu]');
    if (menu) menu.hidden = true;
    hidePopCtx(root);
    const hadQuery = !!popNameQuery() || !!String(state.popSearch || '');
    clearPopSearch(root);
    if (hadQuery && root) renderPicker(root);
  }

  function hidePopCtx(root) {
    const ctx = root && root.querySelector('[data-pop-ctx]');
    if (ctx) ctx.hidden = true;
    const row = ctx && typeof ctx.querySelector === 'function' ? ctx.querySelector('[data-ctx-name-row]') : null;
    if (row) row.hidden = true;
  }

  function paintPopCtx(ctx, kind) {
    if (!ctx) return;
    const q = typeof ctx.querySelector === 'function' ? (sel) => ctx.querySelector(sel) : () => null;
    const use = q('[data-use-parent]');
    const copy = q('[data-copy-entry]');
    const kill = q('[data-delete-entry]');
    const neu = q('[data-new-folder]');
    const ren = q('[data-rename-folder]');
    const del = q('[data-delete-folder]');
    const row = q('[data-ctx-name-row]');
    if (use) use.hidden = kind !== 'entry';
    if (copy) copy.hidden = kind !== 'entry';
    if (kill) kill.hidden = kind !== 'entry';
    if (neu) neu.hidden = kind !== 'saved';
    if (ren) ren.hidden = kind !== 'folder';
    if (del) del.hidden = kind !== 'folder';
    if (row) row.hidden = true;
    ctx.setAttribute('data-ctx-kind', kind || '');
  }

  function placePopCtx(ctx, ev) {
    ctx.hidden = false;
    ctx.style.position = 'fixed';
    ctx.style.left = (ev && ev.clientX || 0) + 'px';
    ctx.style.top = (ev && ev.clientY || 0) + 'px';
  }

  function popSnapshotKey(p) {
    if (!p) return '';
    if (p.populationId) return String(p.populationId);
    return String(p.id || '');
  }

  function lineageLooksLikeId(name, id) {
    const n = String(name || '');
    const sid = String(id || '');
    if (!n) return true;
    if (n === sid) return true;
    if (n.length === 8 && sid.indexOf(n) === 0) return true;
    return false;
  }

  function lineagePrimaryName(node) {
    if (!node || node.unresolved) return '';
    if (node.name && !lineageLooksLikeId(node.name, node.id)) return String(node.name);
    if (node.builtin) return String(node.name || 'Built-in');
    const aliases = node.aliases || [];
    if (aliases.length && aliases[0] && aliases[0].name) return String(aliases[0].name);
    return '';
  }

  function lineageNodeLabel(node) {
    if (!node) return 'Unresolved parent';
    if (node.group) return node.name || '';
    if (node.unresolved) return 'Unresolved parent';
    if (node.cycle) return 'Cycle';
    const count = formatCount(node.count);
    const name = lineagePrimaryName(node);
    if (name) return name + ' · ' + count;
    return 'Unnamed snapshot · ' + count;
  }

  function retiredSet() {
    const out = {};
    (state.retiredSnapshotIDs || []).forEach((id) => {
      if (id) out[String(id)] = true;
    });
    return out;
  }

  function isBasedCatalog(id) {
    return BASED_CATALOG.indexOf(String(id || '')) >= 0;
  }

  function isBasedNode(n) {
    return !!(n && n.builtin && isBasedCatalog(n.catalogId));
  }

  function visibleLineageParent(raw, retired, parentId) {
    let cur = String(parentId || '');
    let guard = 0;
    while (cur && guard < 64) {
      guard += 1;
      if (retired[cur]) {
        const skipped = raw[cur];
        cur = skipped ? String(skipped.parentId || '') : '';
        continue;
      }
      if (raw[cur]) return cur;
      return '';
    }
    return '';
  }

  function buildLineageIndex() {
    const retired = retiredSet();
    const raw = {};
    (state.sourcesList || []).forEach((p) => {
      if (!p) return;
      const key = popSnapshotKey(p);
      if (!key) return;
      const builtin = p.operation === 'universe' || p.operation === 'source' || !!(p.populationId && p.id !== p.populationId);
      raw[key] = {
        id: key,
        catalogId: p.id,
        name: p.name,
        count: p.count,
        parentId: p.parentId || '',
        builtin: builtin,
        aliases: [],
        unresolved: false,
      };
    });
    (state.entriesList || []).forEach((e) => {
      if (!e || !e.snapshotId) return;
      const key = String(e.snapshotId);
      if (retired[key]) return;
      if (!raw[key]) {
        raw[key] = {
          id: key, catalogId: key, name: e.name, count: e.count, parentId: e.parentId || '',
          builtin: false, aliases: [], unresolved: false, missingFile: true,
        };
      }
      raw[key].aliases.push({ id: e.id, name: e.name || 'Saved' });
    });
    const nodes = {};
    Object.keys(raw).forEach((key) => {
      if (retired[key]) return;
      nodes[key] = raw[key];
    });
    const children = {};
    Object.keys(nodes).forEach((key) => {
      const n = nodes[key];
      let pid = visibleLineageParent(raw, retired, n.parentId);
      if (pid && isBasedNode(nodes[pid]) && !isBasedNode(n)) pid = '';
      n.displayParentId = pid;
      if (!pid) return;
      if (!children[pid]) children[pid] = [];
      if (children[pid].indexOf(key) < 0) children[pid].push(key);
    });
    return { nodes: nodes, children: children, raw: raw, retired: retired };
  }

  function readLineageOpen() {
    const out = {};
    try {
      if (typeof localStorage === 'undefined') return out;
      const raw = localStorage.getItem(LINEAGE_OPEN_KEY);
      if (!raw) return out;
      const doc = JSON.parse(raw);
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return out;
      Object.keys(doc).forEach((k) => { out[k] = !!doc[k]; });
    } catch { /* preference only */ }
    return out;
  }

  function writeLineageOpen() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(LINEAGE_OPEN_KEY, JSON.stringify(lineageOpenMap()));
    } catch { /* preference only */ }
  }

  function lineageOpenMap() {
    if (!state.lineageOpen || typeof state.lineageOpen !== 'object') {
      state.lineageOpen = readLineageOpen();
    }
    return state.lineageOpen;
  }

  function lineageNodeOpen(id) {
    const key = String(id || '');
    if (!key) return true;
    const map = lineageOpenMap();
    if (!Object.prototype.hasOwnProperty.call(map, key)) return true;
    return !!map[key];
  }

  function toggleLineageOpen(root, id) {
    const key = String(id || '');
    if (!key) return;
    const map = lineageOpenMap();
    map[key] = !lineageNodeOpen(key);
    writeLineageOpen();
    renderLineage(root);
  }

  function wrapLineageNode(n) {
    const row = Object.assign({ children: [] }, n);
    row.label = lineageNodeLabel(n);
    const aliases = n.aliases || [];
    row.current = !!(state.entryId && aliases.some((a) => a.id === state.entryId)) ||
      (!state.entryId && n.builtin && (n.catalogId === state.source || n.id === state.source));
    return row;
  }

  function selectLineageSnapshot(root, snapId) {
    const key = String(snapId || '');
    if (!key) return state.last;
    const idx = buildLineageIndex();
    const n = idx.nodes[key];
    if (!n || n.unresolved) return state.last;
    if (n.builtin) return pickBuiltin(root, n.catalogId || key);
    const aliases = n.aliases || [];
    if (aliases.length) return loadEntry(root, aliases[0].id);
    if (n.catalogId) return pickBuiltin(root, n.catalogId);
    return state.last;
  }

  function primaryAliasId(snapId) {
    const idx = buildLineageIndex();
    const n = idx.nodes[String(snapId || '')];
    if (!n || !(n.aliases || []).length) return '';
    return n.aliases[0].id;
  }

  function basedSortKey(n) {
    const i = BASED_CATALOG.indexOf(n && n.catalogId ? String(n.catalogId) : '');
    return i < 0 ? 999 : i;
  }

  function buildLineageForest() {
    const idx = buildLineageIndex();
    const visited = {};
    function descKids(id, trail) {
      visited[id] = true;
      const nextTrail = Object.assign({}, trail);
      if (nextTrail[id]) return [{ id: id, cycle: true, children: [], label: 'Cycle' }];
      nextTrail[id] = true;
      const kids = (idx.children[id] || []).slice();
      kids.sort((a, b) => basedSortKey(idx.nodes[a]) - basedSortKey(idx.nodes[b]) ||
        String(a).localeCompare(String(b)));
      return kids.map((cid) => {
        visited[cid] = true;
        const n = idx.nodes[cid] || { id: cid, unresolved: true, aliases: [] };
        const row = wrapLineageNode(n);
        row.children = descKids(cid, nextTrail);
        return row;
      });
    }
    function treeFrom(ids) {
      const rows = [];
      ids.forEach((id) => {
        if (!idx.nodes[id] || visited[id]) return;
        const row = wrapLineageNode(idx.nodes[id]);
        row.children = descKids(id, {});
        rows.push(row);
      });
      return rows;
    }
    const basedIds = Object.keys(idx.nodes).filter((id) => isBasedNode(idx.nodes[id]));
    basedIds.sort((a, b) => basedSortKey(idx.nodes[a]) - basedSortKey(idx.nodes[b]));
    const basedRoots = basedIds.filter((id) => {
      const pid = idx.nodes[id].displayParentId;
      return !pid || !isBasedNode(idx.nodes[pid]);
    });
    const savedRoots = Object.keys(idx.nodes).filter((id) => {
      const n = idx.nodes[id];
      if (isBasedNode(n)) return false;
      return !n.displayParentId;
    }).sort();
    const basedTree = treeFrom(basedRoots);
    const savedTree = treeFrom(savedRoots);
    Object.keys(idx.nodes).sort().forEach((id) => {
      if (visited[id] || isBasedNode(idx.nodes[id])) return;
      savedTree.push.apply(savedTree, treeFrom([id]));
    });
    return [
      { id: LINEAGE_BASED, name: 'BASED', group: true, label: 'BASED', children: basedTree },
      { id: LINEAGE_SAVED, name: 'SAVED', group: true, label: 'SAVED', children: savedTree },
    ];
  }

  function lineageListHtml(nodes) {
    if (!nodes || !nodes.length) return '';
    let html = '<ul class="star-lens-lineage-list">';
    nodes.forEach((node, i) => {
      html += lineageItemHtml(node, i === nodes.length - 1);
    });
    html += '</ul>';
    return html;
  }

  function lineageItemHtml(node, last) {
    if (!node) return '';
    const kids = node.children || [];
    const canFold = kids.length > 0 && !node.cycle;
    const open = !canFold || lineageNodeOpen(node.id);
    const itemCls = ['star-lens-lineage-item'];
    if (last) itemCls.push('is-last');
    const nodeCls = ['star-lens-lineage-node'];
    if (node.current) nodeCls.push('is-current');
    if (node.group) nodeCls.push('is-group');
    if (node.unresolved) nodeCls.push('is-unresolved');
    if (node.cycle) nodeCls.push('is-cycle');
    const tri = canFold
      ? '<button type="button" class="star-lens-lineage-tri" data-lineage-tri="' +
        escapeText(node.id) + '">' + (open ? '▼' : '▶') + '</button>'
      : '<span class="star-lens-lineage-tri"></span>';
    const canPick = !node.unresolved && !node.cycle && !node.group;
    let html = '<li class="' + itemCls.join(' ') + '" data-lineage-id="' + escapeText(node.id || '') + '">';
    html += '<div class="' + nodeCls.join(' ') + '">' + tri;
    if (canPick) {
      const pickEx = node.group ? '' : (node.builtin || isBasedCatalog(node.catalogId) ? 'lineageBasedItem' : 'lineageSavedItem');
      html += '<button type="button" class="star-lens-lineage-pick" data-lineage-pick="' +
        escapeText(node.id) + '"' + (pickEx ? ' data-explain="' + pickEx + '"' : '') + '>' +
        escapeText(node.label || lineageNodeLabel(node)) + '</button>';
    } else {
      const groupEx = node.id === LINEAGE_BASED ? 'lineageBased' : (node.id === LINEAGE_SAVED ? 'lineageSaved' : '');
      html += '<span' + (groupEx ? ' data-explain="' + groupEx + '"' : '') + '>' +
        escapeText(node.label || lineageNodeLabel(node)) + '</span>';
    }
    html += '</div>';
    if (open && kids.length) html += lineageListHtml(kids);
    html += '</li>';
    return html;
  }

  function renderLineage(root) {
    const box = root && root.querySelector('[data-pop-lineage]');
    if (!box) return null;
    const forest = buildLineageForest();
    const body = lineageListHtml(forest);
    box.innerHTML = body || '<div class="star-lens-empty">No populations.</div>';
    return forest;
  }

  function sortByOrder(rows) {
    return (rows || []).slice().sort((a, b) => {
      const ao = Number(a && a.order);
      const bo = Number(b && b.order);
      const na = Number.isFinite(ao) ? ao : 0;
      const nb = Number.isFinite(bo) ? bo : 0;
      if (na !== nb) return na - nb;
      return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
    });
  }

  function entryFolderId(e) {
    return e && e.folderId ? String(e.folderId) : '';
  }

  function dragEnabled() {
    return !popNameQuery();
  }

  function entryButtonHtml(e) {
    const on = e.id === state.entryId ? ' is-on' : '';
    const drag = dragEnabled() ? ' draggable="true"' : '';
    return '<button type="button" class="star-lens-pop-item' + on + '" data-pop-entry="' +
      escapeText(e.id) + '"' + drag + '>' +
      escapeText((e.name || 'Saved') + ' · ' + formatCount(e.count)) + '</button>';
  }

  function renderPicker(root) {
    if (!root) return;
    const trigger = root.querySelector('[data-pop-trigger]');
    if (trigger) trigger.textContent = pickerLabel();
    paintParentSource(root);
    syncUpdateButton(root);
    renderLineage(root);
  }

  function newLocalId(prefix) {
    return prefix + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  }

  function organizePayload() {
    return {
      folders: (state.foldersList || []).map((f) => ({
        id: f.id, name: f.name, order: Number(f.order) || 0,
      })),
      entries: (state.entriesList || []).map((e) => ({
        id: e.id, folderId: entryFolderId(e), order: Number(e.order) || 0,
      })),
    };
  }

  function renumberLocal(folderId) {
    const rows = sortByOrder((state.entriesList || []).filter((e) => entryFolderId(e) === folderId));
    rows.forEach((e, i) => { e.order = i; });
  }

  async function persistOrganize(root) {
    const note = root && root.querySelector('[data-save-note]');
    const res = await fetchOrganize(organizePayload());
    if (res && res.error) {
      if (note) note.textContent = res.error;
      return res;
    }
    const doc = await fetchSources();
    if (doc) fillSources(root, doc);
    return res;
  }

  async function createFolder(root, name) {
    const folders = (state.foldersList || []).slice();
    const taken = {};
    folders.forEach((f) => { taken[String(f.name || '')] = true; });
    const cleaned = String(name || '').trim();
    if (!cleaned) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'Folder name is empty.';
      return null;
    }
    if (taken[cleaned]) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'That folder name is already used.';
      return null;
    }
    folders.push({ id: newLocalId('f'), name: cleaned, order: folders.length });
    state.foldersList = folders;
    renderPicker(root);
    return persistOrganize(root);
  }

  async function renameFolder(root, folderId, name) {
    const cleaned = String(name || '').trim();
    const folders = (state.foldersList || []).map((f) => Object.assign({}, f));
    const row = folders.find((f) => f.id === folderId);
    if (!row) return null;
    if (!cleaned) return null;
    if (folders.some((f) => f.id !== folderId && f.name === cleaned)) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'That folder name is already used.';
      return null;
    }
    row.name = cleaned;
    state.foldersList = folders;
    renderPicker(root);
    return persistOrganize(root);
  }

  async function deleteFolder(root, folderId) {
    const keep = (state.foldersList || []).filter((f) => f.id !== folderId);
    keep.forEach((f, i) => { f.order = i; });
    const moving = sortByOrder((state.entriesList || []).filter((e) => entryFolderId(e) === folderId));
    let next = starlensNextRootOrder();
    moving.forEach((e) => {
      e.folderId = '';
      e.order = next;
      next += 1;
    });
    state.foldersList = keep;
    renderPicker(root);
    return persistOrganize(root);
  }

  function starlensNextRootOrder() {
    const root = (state.entriesList || []).filter((e) => !entryFolderId(e));
    let max = -1;
    root.forEach((e) => {
      const n = Number(e.order);
      if (Number.isFinite(n) && n > max) max = n;
    });
    return max + 1;
  }

  async function moveEntry(root, entryId, folderId, index) {
    const dest = folderId || '';
    const ent = findEntry(entryId);
    if (!ent) return null;
    const from = entryFolderId(ent);
    const destRows = sortByOrder((state.entriesList || []).filter((e) => {
      return e.id !== entryId && entryFolderId(e) === dest;
    }));
    let at = Number(index);
    if (!Number.isFinite(at) || at < 0 || at > destRows.length) at = destRows.length;
    destRows.splice(at, 0, ent);
    ent.folderId = dest;
    destRows.forEach((e, i) => { e.order = i; });
    if (from !== dest) renumberLocal(from);
    renderPicker(root);
    return persistOrganize(root);
  }

  function dropTargetFrom(el) {
    if (!el || !el.closest) return null;
    const folder = el.closest('[data-pop-folder]');
    if (folder) return { folderId: folder.getAttribute('data-pop-folder') || '', beforeId: '', el: folder };
    const saved = el.closest('[data-pop-saved-group]');
    if (saved) return { folderId: '', beforeId: '', el: saved };
    const entry = el.closest('[data-pop-entry]');
    if (entry) {
      const id = entry.getAttribute('data-pop-entry') || '';
      const row = findEntry(id);
      return { folderId: row ? entryFolderId(row) : '', beforeId: id, el: entry };
    }
    return null;
  }

  function syncNameField(root) {
    const el = root && root.querySelector('[data-save-name]');
    syncUpdateButton(root);
    if (!el) return;
    if (state.nameTouched || document.activeElement === el) return;
    const ent = state.entryId ? findEntry(state.entryId) : null;
    if (ent) el.value = String(ent.name || '');
    else if (state.entryId) return;
    else el.value = suggestedSaveName();
  }

  function fillSources(root, doc) {
    if (!doc || !doc.populations) return;
    state.sourcesList = doc.populations;
    state.entriesList = Array.isArray(doc.entries) ? doc.entries : [];
    state.foldersList = Array.isArray(doc.folders) ? doc.folders : [];
    state.retiredSnapshotIDs = Array.isArray(doc.retiredSnapshotIDs) ? doc.retiredSnapshotIDs.map(String) : [];
    state.sourcesMeta = { outcomeDigest: doc.outcomeDigest, holdoutAt: doc.holdoutAt };
    fillCompareSources(root, doc);
    renderPicker(root);
    syncNameField(root);
  }

  function fillCompareSources(root, doc) {
    if (!root) return;
    const rows = compareChoices(doc);
    const retired = {};
    ((doc && doc.retiredSnapshotIDs) || []).forEach((id) => {
      if (id) retired[String(id)] = true;
    });
    const hidden = ((doc && doc.populations) || []).filter((p) => {
      if (!p || p.operation !== 'lens' || retired[String(p.id)]) return false;
      if (p.compareUnavailableReason === 'retired snapshot') return false;
      return !isCompareEligible(p);
    });
    state.compareChoicesCache = rows;
    state.compareIneligible = hidden;
    const dups = duplicateDisplayNames(rows);
    const html = rows.map((p) =>
      '<option value="' + p.id + '">' + escapeText(selectorLabel(p, dups)) +
      ' (' + formatCount(p.count) + ')</option>').join('');
    const aOk = rows.some((p) => p.id === state.compareA);
    const bOk = rows.some((p) => p.id === state.compareB);
    if (state.compareUserPicked && pairIsValid(state.compareA, state.compareB, rows)) {
      /* keep */
    } else if (state.compareUserPicked && aOk && !bOk) {
      state.compareB = '';
    } else if (state.compareUserPicked && bOk && !aOk) {
      state.compareA = '';
    } else {
      const pick = defaultCompareIds(rows);
      state.compareA = pick.a;
      state.compareB = pick.b;
    }
    const a = root.querySelector('[data-compare-a]');
    const b = root.querySelector('[data-compare-b]');
    if (a) {
      a.innerHTML = html;
      a.value = state.compareA;
      if (a.value) state.compareA = a.value;
    }
    if (b) {
      b.innerHTML = html;
      b.value = state.compareB;
      if (b.value) state.compareB = b.value;
    }
    const note = root.querySelector('[data-compare-note]');
    if (note) {
      if (hidden.length) {
        note.textContent = hidden.length + ' saved population' + (hidden.length === 1 ? '' : 's') +
          ' belong to a different research dataset and cannot be compared here.';
      } else {
        note.textContent = '';
      }
    }
    if (state.mode === 'compare') {
      if (pairIsValid(state.compareA, state.compareB, rows)) {
        const key = state.compareA + '\n' + state.compareB;
        if (state.compareReqKey !== key || !state.compareLast) runCompare();
      } else {
        paintCompare(root, { error: 'Select two different saved populations to compare.' });
      }
    }
  }

  function applyAligned4(root, ask) {
    if (!root) root = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
    if (isDirty(root) && !isAligned4(state.draftClauses) &&
        !askUser('Replace all active conditions with Aligned-4?', ask)) {
      return state.last;
    }
    state.source = 'all';
    state.entryId = '';
    state.draftClauses = aligned4Clauses();
    state.exprCustom = false;
    state.rsxGear = '';
    rememberHints(state.draftClauses);
    commitDraftMirror();
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
    applyAdvancedForLoadedDraft(root);
    refreshDraftViews(root);
    renderPicker(root);
    captureBaseline(root);
    if (root) return evaluate();
    return null;
  }

  function catalogNeedle(entry) {
    return [entry.id, entry.label, entry.group, entry.section, entry.timeframe, entry.family, entry.unit]
      .join(' ').toLowerCase();
  }

  function filterCatalog(entries, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return entries || [];
    return (entries || []).filter((e) => catalogNeedle(e).indexOf(q) >= 0);
  }

  function escapeText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }

  function clauseInDraft(fieldId) {
    const want = String(fieldId || '');
    return state.draftClauses.find((c) => c && c.field === want) || null;
  }

  function pickCoordinate(root, id) {
    if (!id) return;
    state.selectedField = id;
    const existing = clauseInDraft(id);
    fillCoordEditor(root, id, existing || state.clauseHints[id] || null);
    if (root) renderCatalog(root, state.catalog);
  }

  function checkCoordinate(root, fieldId) {
    const id = String(fieldId || '');
    if (!id) return null;
    if (fieldDraftCount(id) > 0) {
      pickCoordinate(root, id);
      return state.last;
    }
    const clause = defaultCoordClause(root, id);
    if (!clause || !clause.kind || !clause.field) return null;
    state.draftClauses = state.draftClauses.concat([clause]);
    rememberHint(clause);
    state.selectedField = id;
    fillCoordEditor(root, id, clause);
    refreshDraftViews(root);
    return evaluate();
  }

  function uncheckCoordinate(root, fieldId) {
    const want = String(fieldId || '');
    if (!want) return null;
    const removed = state.draftClauses.filter((c) => c && c.field === want);
    if (!removed.length) return null;
    rememberHints(removed);
    state.draftClauses = state.draftClauses.filter((c) => !c || c.field !== want);
    commitDraftMirror();
    syncFormControlsFromDraft(root);
    refreshDraftViews(root);
    return evaluate();
  }

  function updateActiveCoordFromEditor(root) {
    const id = state.selectedField || ((root && root.querySelector('[data-coord-id]')) || {}).value;
    if (!id || !fieldDraftCount(id)) return null;
    const idx = state.draftClauses.findIndex((c) => c && c.field === id && c.kind === 'continuous');
    if (idx < 0) return null;
    const staged = stagedCoordClause(root, id);
    if (!staged || staged.kind !== 'continuous') return null;
    state.draftClauses = state.draftClauses.slice();
    state.draftClauses[idx] = staged;
    rememberHint(staged);
    commitDraftMirror();
    paintDraftList(root);
    return true;
  }

  function eventRowKey(kind, interval) {
    return String(kind || '') + ':' + String(interval || '');
  }

  function findEventIndex(kind, interval) {
    return state.draftClauses.findIndex((c) => c && c.kind === kind && c.interval === interval);
  }

  function eventSettings(kind, interval) {
    const i = findEventIndex(kind, interval);
    if (i >= 0) return stripEventDirection(state.draftClauses[i]);
    const hint = state.clauseHints[eventRowKey(kind, interval)];
    if (hint && validClause(hint)) return stripEventDirection(hint);
    return defaultEventClause(kind, interval);
  }

  function bumpSearch(c) {
    const out = Object.assign({}, c);
    if (isRsxNOnly(out.kind)) return out;
    if (out.kind === 'rsx_extreme_fast' || out.kind === 'rsx_extreme_med') {
      const min = Number(out.n) + Number(out.dwell) + 2;
      if (!(Number(out.searchBars) >= min)) out.searchBars = min;
    } else {
      const min = Number(out.n) + 2;
      if (!(Number(out.searchBars) >= min)) out.searchBars = min;
    }
    return out;
  }

  function writeEventClause(kind, interval, patch) {
    const i = findEventIndex(kind, interval);
    let next = bumpSearch(stripEventDirection(Object.assign({}, eventSettings(kind, interval), patch, {
      kind: kind, interval: interval,
    })));
    if (!validClause(next)) return null;
    state.draftClauses = state.draftClauses.slice();
    if (i >= 0) state.draftClauses[i] = next;
    else state.draftClauses = state.draftClauses.concat([next]);
    rememberHint(next);
    return next;
  }

  function toggleEventRow(root, kind, interval, on) {
    if (on) {
      writeEventClause(kind, interval, eventSettings(kind, interval));
    } else {
      const hit = eventSettings(kind, interval);
      rememberHint(hit);
      state.draftClauses = state.draftClauses.filter((c) => !(c && c.kind === kind && c.interval === interval));
    }
    refreshDraftViews(root);
    return evaluate();
  }

  function applyEventControl(root, el) {
    const kind = el.getAttribute('data-rsx-kind');
    const interval = el.getAttribute('data-rsx-tf');
    if (!kind || !interval) return null;
    if (el.getAttribute('data-rsx-on') != null) {
      return toggleEventRow(root, kind, interval, !!el.checked);
    }
    const i = findEventIndex(kind, interval);
    const patch = {};
    if (el.getAttribute('data-rsx-dwell') != null) patch.dwell = Number(el.value);
    if (el.getAttribute('data-rsx-n') != null) patch.n = Number(el.value);
    if (el.getAttribute('data-rsx-search') != null) patch.searchBars = Number(el.value);
    if (el.getAttribute('data-rsx-break-pct') != null) patch.breakStrength = Number(el.value) / 100;
    if (el.getAttribute('data-rsx-min-bars') != null) patch.minBarsToExit = Number(el.value);
    if (el.getAttribute('data-rsx-exit-accel') != null) patch.requireExitAccel = !!el.checked;
    const sliding = el.getAttribute('data-rsx-break-pct') != null || el.getAttribute('data-rsx-min-bars') != null;
    if (sliding) {
      const val = el.parentNode && el.parentNode.querySelector('.star-rsx-slide-val');
      if (val) {
        val.textContent = el.getAttribute('data-rsx-break-pct') != null
          ? Math.round(Number(el.value)) + '%'
          : String(el.value);
      }
    }
    if (i < 0) {
      rememberHint(bumpSearch(Object.assign({}, eventSettings(kind, interval), patch)));
      persistSoon(root);
      if (!sliding) renderCatalog(root, state.catalog);
      refreshStepsPreview(interval);
      return null;
    }
    const next = writeEventClause(kind, interval, patch);
    if (!next) {
      if (isRsxTypedNumber(el)) restoreRsxNumber(el, kind, interval);
      return null;
    }
    persistSoon(root);
    commitDraftMirror();
    if (isRsxTypedNumber(el)) {
      syncRsxRow(el, next);
      if (root) paintDraftList(root);
      refreshStepsPreview(interval);
      return scheduleEvaluate();
    }
    if (root && !sliding) paintDraftList(root);
    refreshStepsPreview(interval);
    if (sliding) return scheduleEvaluate();
    if (root) renderCatalog(root, state.catalog);
    return evaluate();
  }

  function isRsxTypedNumber(el) {
    if (!el || !el.getAttribute || el.getAttribute('data-rsx-kind') == null) return false;
    if (!el.tagName || el.tagName !== 'INPUT') return false;
    const typ = String(el.type || '').toLowerCase();
    if (typ === 'checkbox' || typ === 'range') return false;
    return el.getAttribute('data-rsx-n') != null
      || el.getAttribute('data-rsx-search') != null
      || el.getAttribute('data-rsx-dwell') != null;
  }

  function restoreRsxNumber(el, kind, interval) {
    const cur = eventSettings(kind, interval);
    if (el.getAttribute('data-rsx-n') != null) el.value = String(cur.n);
    if (el.getAttribute('data-rsx-search') != null) el.value = String(cur.searchBars);
    if (el.getAttribute('data-rsx-dwell') != null) el.value = String(cur.dwell);
  }

  function syncRsxRow(el, next) {
    if (!next) return;
    if (el.getAttribute('data-rsx-n') != null) el.value = String(next.n);
    if (el.getAttribute('data-rsx-search') != null) el.value = String(next.searchBars);
    if (el.getAttribute('data-rsx-dwell') != null) el.value = String(next.dwell);
    const row = el.closest ? el.closest('.star-rsx-event') : null;
    if (!row) return;
    const nEl = row.querySelector('[data-rsx-n]');
    const sEl = row.querySelector('[data-rsx-search]');
    const dEl = row.querySelector('[data-rsx-dwell]');
    if (nEl) nEl.value = String(next.n);
    if (sEl) sEl.value = String(next.searchBars);
    if (dEl && dEl.tagName === 'INPUT') dEl.value = String(next.dwell);
  }

  function stepsPreviewSvg(sample) {
    if (!sample || !sample.rsx || !sample.rsx.length) {
      return '<div class="star-rsx-preview" data-rsx-preview-host></div>';
    }
    const w = 168;
    const h = 56;
    const xs = sample.rsx;
    let min = Math.min.apply(null, xs);
    let max = Math.max.apply(null, xs);
    if (min > 30) min = 30;
    if (max < 30) max = 30;
    const y = (v) => {
      const t = (max - v) / (max - min || 1);
      return 4 + t * (h - 10);
    };
    const x = (i) => (xs.length <= 1 ? w / 2 : 4 + i * (w - 8) / (xs.length - 1));
    let d = '';
    xs.forEach((v, i) => { d += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); });
    let br = '';
    if (sample.breakCount > 0 && sample.breakFrom >= 0 && sample.breakTo >= sample.breakFrom && sample.breakTo < xs.length) {
      let bd = '';
      for (let i = sample.breakFrom; i <= sample.breakTo; i++) {
        bd += (i === sample.breakFrom ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(xs[i]).toFixed(1);
      }
      br = '<path d="' + bd + '" fill="none" stroke="' + (sample.pass ? '#f0b429' : '#8a6a2b') +
        '" stroke-width="2.4"></path>';
    }
    const y30 = y(30);
    const stroke = sample.pass ? '#7eb8ff' : '#6b7280';
    return '<div class="star-rsx-preview" data-rsx-preview-host>' +
      '<svg class="star-rsx-preview-svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' +
      '<line x1="0" x2="' + w + '" y1="' + y30.toFixed(1) + '" y2="' + y30.toFixed(1) +
      '" stroke="#5d6b7a" stroke-dasharray="2 2"></line>' +
      '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="1.5"></path>' + br +
      '</svg><div class="star-rsx-preview-cap">Minimum Long pattern</div></div>';
  }

  function refreshStepsPreview(interval) {
    const c = eventSettings('rsx_extreme_steps', interval);
    if (typeof fetch !== 'function') return;
    const seq = (state.rsxPreviewSeq = (state.rsxPreviewSeq || 0) + 1);
    fetch('/api/research/star-lens/steps-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(c),
    }).then((res) => (res.ok ? res.json() : null)).then((body) => {
      if (seq !== state.rsxPreviewSeq) return;
      if (!body || !body.samples || !body.samples[0]) return;
      state.rsxPreview = state.rsxPreview || {};
      state.rsxPreview[interval] = body.samples[0];
      const root = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
      const host = root && root.querySelector('[data-rsx-preview-host]');
      if (host) {
        const wrap = document.createElement('div');
        wrap.innerHTML = stepsPreviewSvg(body.samples[0]);
        const next = wrap.firstChild;
        if (next) host.replaceWith(next);
      }
    }).catch(() => {});
  }

  function rsxEventNeedle(q) {
    if (!q) return true;
    return 'extreme fast medium med steps dwell search break bars cross50 cross 50 midline fractal div a b c'.indexOf(q) >= 0;
  }

  function stepsV2Html(c, interval) {
    const pct = Math.round(Number(c.breakStrength || 0) * 100);
    const bars = Number(c.minBarsToExit) > 0 ? Number(c.minBarsToExit) : 1;
    const sample = state.rsxPreview && state.rsxPreview[interval];
    return '<div class="star-rsx-v2">' +
      stepsPreviewSvg(sample) +
      '<label class="star-rsx-slide" data-explain="rsxBreak">Break ' +
      '<input type="range" min="0" max="200" step="1" data-rsx-break-pct data-rsx-kind="' +
      c.kind + '" data-rsx-tf="' + interval + '" value="' + pct + '">' +
      '<span class="star-rsx-slide-val">' + pct + '%</span></label>' +
      '<label class="star-rsx-slide" data-explain="rsxMinBars">Bars to exit ' +
      '<input type="range" min="1" max="20" step="1" data-rsx-min-bars data-rsx-kind="' +
      c.kind + '" data-rsx-tf="' + interval + '" value="' + bars + '">' +
      '<span class="star-rsx-slide-val">' + bars + '</span></label>' +
      '</div>';
  }

  function eventRowsHtml(interval) {
    const gear = state.rsxGear || '';
    const row = (kind, name, explain) => {
      const c = eventSettings(kind, interval);
      const on = findEventIndex(kind, interval) >= 0;
      const key = eventRowKey(kind, interval);
      const open = gear === key;
      const nTip = isRsxNOnly(kind) ? 'rsxNCross' : 'rsxN';
      const dwell = kind === 'rsx_extreme_fast'
        ? '<label class="star-rsx-mini star-rsx-dwell">' + xh('rsxDwell', 'Dwell') +
          ' <select data-rsx-dwell data-rsx-kind="' + kind + '" data-rsx-tf="' + interval + '">' +
          [1, 2, 3].map((d) => '<option value="' + d + '"' + (Number(c.dwell) === d ? ' selected' : '') + '>' + d + '</option>').join('') +
          '</select></label>'
        : kind === 'rsx_extreme_med'
          ? '<label class="star-rsx-mini star-rsx-dwell">' + xh('rsxDwellMed', 'Dwell') +
            ' <input class="star-rsx-num" data-rsx-dwell data-rsx-kind="' + kind + '" data-rsx-tf="' + interval +
            '" type="number" min="1" step="1" value="' + escapeText(String(c.dwell)) + '"></label>'
          : '<span class="star-rsx-dwell" aria-hidden="true"></span>';
      const searchTip = kind === 'rsx_extreme_steps' ? 'rsxSearchSteps' : 'rsxSearch';
      const search = isRsxNOnly(kind) ? '' : '<label class="star-rsx-mini">' + xh(searchTip, 'Search Window') +
        ' <input class="star-rsx-num" data-rsx-search data-rsx-kind="' + kind + '" data-rsx-tf="' + interval +
        '" type="number" min="3" step="1" value="' + escapeText(String(c.searchBars)) + '"></label>';
      const stepsOpen = kind === 'rsx_extreme_steps'
        ? stepsV2Html(c, interval) +
          '<div class="star-rsx-event-adv star-rsx-event-adv--row">' + search +
          '<label class="star-rsx-mini star-rsx-check">' +
          '<input type="checkbox" data-rsx-exit-accel data-rsx-kind="' + kind + '" data-rsx-tf="' + interval +
          '" data-explain="rsxExitAccel"' + (c.requireExitAccel ? ' checked' : '') + '> ' +
          xh('rsxExitAccel', 'Exit accel') + '</label></div>'
        : '<div class="star-rsx-event-adv">' + search + '</div>';
      return '<div class="star-rsx-event' + (on ? ' is-on' : '') + '">' +
        '<div class="star-rsx-event-row">' +
        '<input type="checkbox" class="star-metric-check" data-rsx-on data-rsx-kind="' + kind +
          '" data-rsx-tf="' + interval + '" data-explain="' + explain + '"' + (on ? ' checked' : '') + '>' +
        '<span class="star-rsx-event-name" data-explain="' + explain + '">' + name + '</span>' +
        '<div class="star-rsx-event-tools">' +
        dwell +
        '<label class="star-rsx-mini">' + xh(nTip, 'N') +
          ' <input class="star-rsx-num" data-rsx-n data-rsx-kind="' + kind + '" data-rsx-tf="' + interval +
          '" type="number" min="1" step="1" value="' + escapeText(String(c.n)) + '"></label>' +
        (isRsxNOnly(kind) ? '' :
        '<button type="button" class="star-rsx-gear" data-rsx-gear data-rsx-kind="' + kind +
          '" data-rsx-tf="' + interval + '" data-explain="rsxGear" aria-label="Advanced settings">⚙</button>') +
        '</div></div>' +
        (open ? stepsOpen : '') +
        '</div>';
    };
    return row('rsx_extreme_fast', 'Extreme Fast', 'rsxFast') +
      row('rsx_extreme_med', 'Extreme Medium', 'rsxMed') +
      row('rsx_extreme_steps', 'Extreme Steps', 'rsxSteps') +
      row('rsx_cross50', 'Cross50', 'rsxCross50') +
      row('rsx_div_fractal_a', 'Div Fractal A', 'rsxDivA') +
      row('rsx_div_fractal_b', 'Div Fractal B', 'rsxDivB') +
      row('rsx_div_fractal_c', 'Div Fractal C', 'rsxDivC');
  }

  function openDraftRow(root, index) {
    const c = state.draftClauses[index];
    if (!c) return;
    if (isRsxEvent(c)) {
      if (isRsxNOnly(c.kind)) return;
      state.rsxGear = eventRowKey(c.kind, c.interval);
      if (root) renderCatalog(root, state.catalog);
      return;
    }
    state.rsxGear = '';
    if (!c.field) return;
    pickCoordinate(root, c.field);
  }

  function confirmDirty(root, message, ask) {
    if (!isDirty(root)) return true;
    return askUser(message, ask);
  }

  function applyEmptyParent(root, source) {
    state.source = source || 'all';
    state.entryId = '';
    state.draftClauses = [];
    state.exprCustom = false;
    state.draftExpr = { op: 'all_of', children: [] };
    state.rsxGear = '';
    commitDraftMirror();
    state.nameTouched = false;
    const nameEl = root && root.querySelector('[data-save-name]');
    if (nameEl) nameEl.value = '';
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
    applyAdvancedForLoadedDraft(root);
    refreshDraftViews(root);
    renderPicker(root);
    syncNameField(root);
    persistWorkspace(root);
    captureBaseline(root);
    return evaluate();
  }

  function pickBuiltin(root, nextId, ask) {
    const next = String(nextId || 'all');
    if (!state.entryId && next === state.source && !state.draftClauses.length) {
      hidePopMenu(root);
      return state.last;
    }
    if (!confirmDirty(root, 'Change parent and clear active conditions?', ask)) {
      return state.last;
    }
    hidePopMenu(root);
    return applyEmptyParent(root, next);
  }

  function descendantCount(snapshotId) {
    const want = String(snapshotId || '');
    if (!want) return 0;
    const kids = {};
    (state.sourcesList || []).forEach((p) => {
      if (!p || !p.id || !p.parentId) return;
      if (!kids[p.parentId]) kids[p.parentId] = [];
      kids[p.parentId].push(p.id);
    });
    const seen = {};
    function walk(id) {
      (kids[id] || []).forEach((c) => {
        if (seen[c]) return;
        seen[c] = true;
        walk(c);
      });
    }
    walk(want);
    return Object.keys(seen).length;
  }

  function deleteConfirmMessage(ent) {
    const name = (ent && ent.name) || 'Saved';
    let msg = "Are you sure you want to delete '" + name + "'?\n\n" +
      'This removes the saved name. Certified snapshots and any populations derived from them are kept.';
    const n = ent ? (Number.isFinite(Number(ent.descendantCount)) ? Number(ent.descendantCount) : descendantCount(ent.snapshotId)) : 0;
    if (n > 0) {
      msg += '\n\n' + n + ' derived snapshot(s) still depend on this population\'s snapshot. They will stay valid.';
    }
    return msg;
  }

  async function copyEntry(root, entryId, ask) {
    const ent = findEntry(entryId);
    if (!ent) return null;
    if (!confirmDirty(root, 'Load this saved definition? The current BUILD draft will be replaced.', ask)) {
      return null;
    }
    const note = root && root.querySelector('[data-save-note]');
    const saved = await fetchCopy({ entryId: ent.id });
    if (!saved || saved.error || !saved.entryId) {
      if (note) note.textContent = (saved && saved.error) || 'Copy failed.';
      return saved;
    }
    const doc = await fetchSources();
    if (doc) fillSources(root, doc);
    return loadEntry(root, saved.entryId, () => true);
  }

  async function deleteEntry(root, entryId, ask) {
    const ent = findEntry(entryId);
    if (!ent) return null;
    if (!askUser(deleteConfirmMessage(ent), ask)) return null;
    const note = root && root.querySelector('[data-save-note]');
    const res = await fetchDelete({ entryId: ent.id });
    if (!res || res.error) {
      if (note) note.textContent = (res && res.error) || 'Delete failed.';
      return res;
    }
    const loaded = state.entryId === ent.id;
    if (loaded) {
      state.entryId = '';
      state.nameTouched = true;
    }
    const doc = await fetchSources();
    if (doc) fillSources(root, doc);
    if (loaded) {
      persistWorkspace(root);
      syncUpdateButton(root);
      renderPicker(root);
    }
    return res;
  }

  function loadEntry(root, entryId, ask) {
    const ent = findEntry(entryId);
    if (!ent) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'That saved population is not available.';
      return state.last;
    }
    if (ent.available === false) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = ent.unavailableReason === 'missing parent'
        ? 'This saved population has a missing parent and cannot be loaded.'
        : 'This saved population is missing its snapshot and cannot be loaded.';
      return state.last;
    }
    if (!ent.evalParentSource) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'This saved population has a missing parent and cannot be loaded.';
      return state.last;
    }
    const clauses = (ent.clauses || []).map(stripEventDirection).filter(validClause);
    if ((ent.clauses || []).length && clauses.length !== ent.clauses.length) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'This saved definition has a clause that cannot be loaded.';
      return state.last;
    }
    if (state.entryId === ent.id && !isDirty(root)) {
      hidePopMenu(root);
      return state.last;
    }
    if (!confirmDirty(root, 'Load this saved definition? The current BUILD draft will be replaced.', ask)) {
      return state.last;
    }
    hidePopMenu(root);
    state.source = ent.evalParentSource;
    state.entryId = ent.id;
    state.draftClauses = clauses.map((c) => Object.assign({}, c));
    state.exprCustom = true;
    state.draftExpr = ent.expression && ent.expression.op
      ? ent.expression
      : { op: 'all_of', children: state.draftClauses.map((c) => ({ clause: c })) };
    rememberHints(state.draftClauses);
    commitDraftMirror();
    state.nameTouched = false;
    const nameEl = root && root.querySelector('[data-save-name]');
    if (nameEl) nameEl.value = String(ent.name || '');
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
    applyAdvancedForLoadedDraft(root);
    const firstField = clauses.find((c) => c && c.field && !isFormOwnedClause(c));
    revealDraftFolds();
    if (firstField) pickCoordinate(root, firstField.field);
    refreshDraftViews(root);
    renderPicker(root);
    persistWorkspace(root);
    captureBaseline(root);
    return evaluate();
  }

  function useAsParent(root, entryId, ask) {
    const ent = findEntry(entryId);
    if (!ent || !ent.snapshotId || ent.available === false) {
      const note = root && root.querySelector('[data-save-note]');
      if (note) note.textContent = 'That saved population cannot be used as a parent.';
      return state.last;
    }
    if (!confirmDirty(root, 'Change parent and clear active conditions?', ask)) {
      return state.last;
    }
    hidePopMenu(root);
    return applyEmptyParent(root, ent.snapshotId);
  }

  function hasUnsavedWork(root) {
    return isDirty(root);
  }

  function newBuild(root, ask) {
    if (!root) root = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
    if (!confirmDirty(root, 'Start a new BUILD draft? Unsaved conditions will be cleared.', ask)) {
      return state.last;
    }
    setMode('build', root);
    hidePopMenu(root);
    return applyEmptyParent(root, 'all');
  }

  async function finishRestore(root, sourcesDoc, catalogDoc) {
    if (catalogDoc && catalogDoc.coordinates) state.catalog = catalogDoc.coordinates;
    let notice = '';
    const want = state.source || 'all';
    const pops = (sourcesDoc && sourcesDoc.populations) || [];
    const entries = (sourcesDoc && sourcesDoc.entries) || [];
    const parentOk = !want || want === 'all' || pops.some((p) => p && p.id === want) ||
      entries.some((e) => e && e.snapshotId === want);
    const wantEntry = state.entryId;
    const entryRow = wantEntry ? entries.find((e) => e && e.id === wantEntry) : null;
    if (state.hadWorkspace && wantEntry && (!entryRow || entryRow.available === false)) {
      notice = 'The saved entry is no longer available. The draft was kept as an unsaved working copy.';
      state.entryId = '';
      state.restoreNotice = notice;
    } else if (state.hadWorkspace && !parentOk && wantEntry) {
      notice = 'The saved parent is no longer available. The draft was kept. Evaluate was not run.';
      state.restoreNotice = notice;
    } else if (state.hadWorkspace && !parentOk && !wantEntry) {
      state.source = 'all';
      notice = 'The saved parent was unavailable. The draft was restored on Universe.';
      state.restoreNotice = notice;
    }
    if (sourcesDoc) fillSources(root, sourcesDoc);
    if (root) {
      const note = root.querySelector('[data-restore-note]');
      if (note) note.textContent = notice;
      revealDraftFolds();
      renderCatalog(root, state.catalog);
      syncFormControlsFromDraft(root);
      if (state.selectedField) pickCoordinate(root, state.selectedField);
      const cmp = root.querySelector('[data-coord-cmp]');
      const bound = root.querySelector('[data-coord-bound]');
      if (cmp && state.editorCmp) cmp.value = state.editorCmp;
      if (bound && state.editorBound !== '') bound.value = state.editorBound;
      const nameEl = root.querySelector('[data-save-name]');
      if (nameEl && state.nameTouched) {
        /* keep restored name; syncNameField skips when nameTouched */
      }
    }
    paintDraftList(root);
    renderPicker(root);
    state.persistMuted = false;
    captureBaseline(root);
    if (state.hadWorkspace && notice.indexOf('Evaluate was not run') >= 0) return null;
    if (state.hadWorkspace) return evaluate();
    return null;
  }

  function catalogGroup(key) {
    let found = null;
    Metric.bundleCatalog(state.catalog).forEach((sec) => {
      (sec.bands || []).forEach((b) => {
        (b.groups || []).forEach((g) => { if (g.key === key) found = g; });
      });
      (sec.groups || []).forEach((g) => { if (g.key === key) found = g; });
    });
    return found;
  }

  function catalogFoldOpen(key, fallback) {
    if (!Object.prototype.hasOwnProperty.call(state.catalogOpen, key)) return fallback;
    return !!state.catalogOpen[key];
  }

  function groupHasDraft(g) {
    return Metric.memberIds(g).some((id) => fieldDraftCount(id) > 0);
  }

  function revealDraftFolds() {
    state.draftClauses.forEach((c) => {
      if (!isRsxEvent(c)) return;
      const title = c.interval === '1d' ? 'Daily' : c.interval;
      state.catalogOpen['tf:' + title] = true;
      state.catalogOpen['band:' + title + ':rsx'] = true;
    });
    Metric.bundleCatalog(state.catalog).forEach((sec) => {
      let tfHit = false;
      (sec.bands || []).forEach((b) => {
        let bandHit = false;
        (b.groups || []).forEach((g) => {
          if (!groupHasDraft(g)) return;
          bandHit = true;
          tfHit = true;
          const fatherId = g.level && g.level.id;
          const childHit = Metric.memberIds(g).some((id) => id && id !== fatherId && fieldDraftCount(id) > 0);
          if (childHit && Metric.canExpand(g)) state.catalogOpen[g.key] = true;
        });
        if (bandHit) state.catalogOpen['band:' + sec.title + ':' + b.band] = true;
      });
      if (tfHit) state.catalogOpen['tf:' + sec.title] = true;
    });
  }

  function groupHit(g, q) {
    if (!q) return true;
    const rows = [g.level, g.slope, g.accel].concat((g.extras || []).map((x) => x.reading || x));
    return rows.some((e) => e && catalogNeedle(e).indexOf(q) >= 0);
  }

  function catalogSwatch(entry) {
    if (!entry) return '<span></span>';
    const factory = typeof window !== 'undefined' ? window.DDRFactory : null;
    const marks = Swatches.specs(entry.id).map((spec) => {
      let hex = null;
      if (factory && typeof factory.swatchHex === 'function') hex = factory.swatchHex(spec.seriesId, spec.field);
      if (!hex) return '<i class="star-swatch star-swatch--absent"></i>';
      return '<i class="star-swatch" style="background:' + escapeText(hex) + '"></i>';
    }).join('');
    return '<span class="star-swatches">' + marks + '</span>';
  }

  function clampCatHeight(n) {
    const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight * 0.7 : 700;
    const v = Number(n);
    if (!Number.isFinite(v)) return 280;
    return Math.min(vh, Math.max(120, Math.round(v)));
  }

  function readCatHeight() {
    try {
      if (typeof localStorage === 'undefined') return 280;
      const raw = localStorage.getItem(CAT_HEIGHT_KEY);
      if (raw == null || raw === '') return 280;
      return clampCatHeight(raw);
    } catch {
      return 280;
    }
  }

  function writeCatHeight(n) {
    state.catHeight = clampCatHeight(n);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CAT_HEIGHT_KEY, String(state.catHeight));
    } catch { /* preference only */ }
    return state.catHeight;
  }

  function applyCatHeight(root) {
    const box = root && root.querySelector('[data-coord-list]');
    if (!box || !box.style) return;
    box.style.height = '';
  }

  function catalogRow(g, role, entry, expanded) {
    if (!entry) return '';
    const pick = role === 'father' ? (g.level && g.level.id) : entry.id;
    const kids = Metric.canExpand(g);
    const child = role !== 'father';
    const selected = state.selectedField === pick ||
      (!expanded && !child && Metric.memberIds(g).indexOf(state.selectedField) >= 0);
    const name = child ? Metric.childLabel(role) : (g.label || entry.label);
    const tri = (!child && kids)
      ? '<button type="button" class="star-metric-tri" data-catalog-tri="' + Metric.escapeText(g.key) + '">' +
        (expanded ? '▼' : '▶') + '</button>'
      : '<span></span>';
    const swatch = catalogSwatch(entry);
    const checkId = child ? entry.id : (g.level && g.level.id);
    const n = fieldDraftCount(checkId);
    const checked = n > 0;
    const badge = n > 1 ? '<span class="star-metric-n">' + n + '</span>' : '';
    const descendant = !child && Metric.memberIds(g).some((mid) => mid && mid !== checkId && fieldDraftCount(mid) > 0);
    const cls = 'star-metric-row' + (child ? ' star-metric-row--child' : ' star-metric-row--father') +
      (selected ? ' star-metric-row--on' : '') + (descendant ? ' star-metric-row--desc' : '');
    return '<div class="' + cls + '">' +
      (child ? '<span></span>' : swatch) +
      (child ? swatch : tri) +
      '<input type="checkbox" class="star-metric-check" data-coord-check="' + Metric.escapeText(checkId) + '"' +
        ' data-explain="' + Metric.escapeText(checkId) + '"' +
        (child ? '' : ' data-role="father"') +
        (checked ? ' checked' : '') + '>' +
      '<button type="button" class="star-metric-name" data-coord-pick="' + Metric.escapeText(pick) + '"' +
        ' data-explain="' + Metric.escapeText(pick) + '">' +
        Metric.escapeText(name) + '</button>' +
      badge +
      '</div>';
  }

  function renderCatalog(root, entries) {
    const box = root && root.querySelector('[data-coord-list]');
    if (!box) return;
    const q = String((root.querySelector('[data-coord-search]') || {}).value || '').trim().toLowerCase();
    const searching = !!q;
    let sections = Metric.bundleCatalog(entries);
    if (!sections.length) {
      sections = [
        { title: '15m', displayTitle: '15m', bands: [] },
        { title: '1h', displayTitle: '1h', bands: [] },
        { title: '4h', displayTitle: '4h', bands: [] },
        { title: 'Daily', displayTitle: '1D', bands: [] },
      ];
    }
    let html = '';
    sections.forEach((sec) => {
      const bands = [];
      (sec.bands || []).forEach((b) => {
        const groups = (b.groups || []).filter((g) => groupHit(g, q));
        if (!groups.length && !(b.band === 'rsx' && rsxEventNeedle(q))) return;
        bands.push({ band: b.band, label: b.label, groups: groups });
      });
      if (!bands.some((b) => b.band === 'rsx') && rsxEventNeedle(q)) {
        bands.unshift({ band: 'rsx', label: 'RSX', groups: [] });
      }
      if (!bands.length) return;
      const tfKey = 'tf:' + sec.title;
      const tfOpen = searching || catalogFoldOpen(tfKey, sec.title === '15m');
      const tfExplain = sec.title === 'Daily' ? 'tfDaily' : (sec.title === '15m' ? 'tf15m' : sec.title === '1h' ? 'tf1h' : sec.title === '4h' ? 'tf4h' : '');
      html += '<details class="star-lens-tf" data-fold="' + escapeText(tfKey) + '"' + (tfOpen ? ' open' : '') + '>' +
        '<summary>' + (tfExplain ? xh(tfExplain, escapeText(sec.displayTitle || sec.title)) : escapeText(sec.displayTitle || sec.title)) + '</summary>';
      bands.forEach((b) => {
        const bandKey = 'band:' + sec.title + ':' + b.band;
        const bandOpen = searching || catalogFoldOpen(bandKey, b.band === 'rsx');
        const bandExplain = b.band === 'wozduh' ? 'bandWozduh' : b.band === 'rsx' ? 'bandRsx' : b.band === 'rsi_close' ? 'bandRsi' : b.band === 'relations' ? 'bandRel' : b.band === 'tv' ? 'bandTv' : '';
        html += '<details class="star-lens-band" data-fold="' + escapeText(bandKey) + '"' +
          (bandOpen ? ' open' : '') + '>' +
          '<summary>' + (bandExplain ? xh(bandExplain, escapeText(b.label)) : escapeText(b.label)) + '</summary>';
        if (b.band === 'rsx') html += eventRowsHtml(sectionInterval(sec.title));
        b.groups.forEach((g) => {
          const expanded = !!state.catalogOpen[g.key];
          html += '<div class="star-metric star-metric--catalog' + (expanded ? ' is-open' : '') +
            '" data-catalog-key="' + escapeText(g.key) + '">';
          html += catalogRow(g, 'father', g.level, expanded);
          if (expanded && g.accel) html += catalogRow(g, 'accel', g.accel, true);
          if (expanded && g.slope) html += catalogRow(g, 'slope', g.slope, true);
          html += '</div>';
        });
        html += '</details>';
      });
      html += '</details>';
    });
    box.innerHTML = html || '<div class="star-lens-empty">no matches</div>';
    applyCatHeight(root);
    const gear = state.rsxGear || '';
    if (gear.indexOf('rsx_extreme_steps:') === 0) {
      refreshStepsPreview(gear.slice('rsx_extreme_steps:'.length));
    }
  }

  function chartRange() {
    return visibleRangeMs();
  }

  function viewCount(pass, from, to) {
    if (!Array.isArray(pass) || !(to > from)) return 0;
    let n = 0;
    for (let i = 0; i < pass.length; i++) {
      const t = Number(pass[i].decisionAt);
      if (t >= from && t < to) n += 1;
    }
    return n;
  }

  function marksInView(pass, from, to) {
    if (!Array.isArray(pass)) return [];
    if (!(to > from)) return [];
    const out = [];
    for (let i = 0; i < pass.length; i++) {
      const t = Number(pass[i].decisionAt);
      if (t >= from && t < to) out.push(pass[i]);
    }
    return out;
  }

  function binThreshold(from, to) {
    const a = Number(from);
    const b = Number(to);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    if (a === b) return a;
    return (a + b) / 2;
  }

  function boundInBin(bound, bin) {
    const v = Number(bound);
    if (!Number.isFinite(v) || !bin) return false;
    const from = Number(bin.from);
    const to = Number(bin.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return false;
    if (from === to) return v === from;
    if (bin.openHigh && !bin.openLow) return v >= from;
    if (bin.openLow && !bin.openHigh) return v < to;
    return v >= from && v < to;
  }

  function histogramSvg(pic, field, bound, active) {
    const view = scaledNumberPicture(pic, field);
    const rows = view && view.hist && view.hist.length ? view.hist : null;
    if (!view || !view.rangeOk || !rows) {
      return '<div class="star-lens-empty">no observations</div>';
    }
    let peak = 1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].count > peak) peak = rows[i].count;
    }
    const w = 248;
    const h = 52;
    const gap = 0.4;
    const bw = (w - gap * rows.length) / rows.length;
    const threshold = Number(bound);
    let bars = '';
    for (let i = 0; i < rows.length; i++) {
      const bin = rows[i];
      const bh = (bin.count / peak) * (h - 12);
      const on = active && boundInBin(threshold, bin);
      bars += '<rect class="star-lens-hist-bar" data-hist-bar="1" data-hist-field="' + escapeText(field) +
        '" data-hist-from="' + bin.from + '" data-hist-to="' + bin.to +
        '" x="' + (i * (bw + gap)).toFixed(2) + '" y="' + (h - 12 - bh).toFixed(2) +
        '" width="' + bw.toFixed(2) + '" height="' + Math.max(0, bh).toFixed(2) +
        '" fill="' + (on ? '#6b7c8e' : '#5d6b7a') + '"></rect>';
    }
    let handle = '';
    if (active && Number.isFinite(threshold) && view.max > view.min) {
      let x = ((threshold - view.min) / (view.max - view.min)) * w;
      if (x < 0) x = 0;
      if (x > w) x = w;
      handle = '<line x1="' + x.toFixed(2) + '" x2="' + x.toFixed(2) + '" y1="0" y2="' + (h - 12) +
        '" stroke="#f0b429" stroke-width="1.5"></line>';
    }
    return '<svg class="star-lens-hist" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' +
      bars + handle +
      '<text x="0" y="' + h + '" fill="#787b86" font-size="9">' + formatBound(view.min) + '</text>' +
      '<text x="' + w + '" y="' + h + '" fill="#787b86" font-size="9" text-anchor="end">' + formatBound(view.max) + '</text>' +
      '</svg>';
  }

  function formatBound(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    if (Math.abs(v) >= 10) return v.toFixed(2);
    if (Math.abs(v) >= 1) return v.toFixed(3);
    return v.toFixed(4);
  }

  function eventCopy(ev) {
    if (!ev) return '';
    const pct = ev.rateOk ? (100 * ev.rate).toFixed(1) + '%' : '—';
    const none = ev.name && ev.name.indexOf('Stop') === 0 ? 'No valid stop' : 'No R defined';
    return '<div>Reached <b>' + ev.reached + '</b> / ' + ev.base + ' · ' + pct + '</div>' +
      '<div>Valid, not reached <b>' + ev.notReached + '</b></div>' +
      '<div>' + none + ' <b>' + ev.undefined + '</b></div>';
  }

  function paint(root) {
    if (!root || !state.last) return;
    const last = state.last;
    const pop = root.querySelector('[data-count-pop]');
    const lens = root.querySelector('[data-count-lens]');
    const view = root.querySelector('[data-count-view]');
    const keepEl = root.querySelector('[data-count-keep]');
    const disc = root.querySelector('[data-count-disc]');
    const hold = root.querySelector('[data-count-hold]');
    const show = root.querySelector('[data-show]');
    syncNameField(root);
    paintParentSource(root);
    if (pop) pop.textContent = String(last.population);
    if (lens) lens.textContent = String(last.lensPass);
    if (view) view.textContent = state.showStars ? String(last.chartView) : 'hidden';
    const keep = last.population > 0 ? ((100 * last.lensPass) / last.population).toFixed(1) + '%' : '—';
    if (keepEl) keepEl.textContent = keep;
    if (disc) disc.textContent = String(last.discovery);
    if (hold) hold.textContent = String(last.holdout);
    paintDraftList(root);
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const sliding = !!(active && active.getAttribute &&
      (active.getAttribute('data-rsx-break-pct') != null || active.getAttribute('data-rsx-min-bars') != null));
    if (!sliding) renderCatalog(root, state.catalog);
    if (show) show.checked = state.showStars;
    const nums = last.numbers || [];
    FIELDS.forEach((item) => {
      const box = root.querySelector('[data-hist="' + item.field + '"]');
      const on = root.querySelector('[data-num="' + item.field + '"]');
      const boundEl = root.querySelector('[data-bound="' + item.field + '"]');
      const slide = root.querySelector('[data-slide="' + item.field + '"]');
      const miss = root.querySelector('[data-miss="' + item.field + '"]');
      const pic = nums.find((n) => n.field === item.field);
      const active = !!(on && on.checked);
      if (box) box.innerHTML = histogramSvg(pic, item.field, boundEl ? boundEl.value : null, active);
      if (miss && pic) miss.textContent = 'missing ' + pic.missing + (active ? '' : ' · off');
      if (pic && pic.rangeOk && slide && boundEl && document.activeElement !== slide && document.activeElement !== boundEl) {
        const lo = toDisplayBound(item.field, pic.min);
        const hi = toDisplayBound(item.field, pic.max);
        slide.min = String(lo);
        slide.max = String(hi);
        slide.step = String((hi - lo) / 200 || 0.01);
        if (!active) {
          slide.value = String(lo);
          boundEl.value = formatBound(lo);
        }
      }
      if (slide) slide.disabled = !active;
      if (boundEl) boundEl.disabled = !active;
    });
    const cid = root.querySelector('[data-coord-id]');
    const field = cid ? cid.value : '';
    if (field) {
      const box = root.querySelector('[data-hist="coord"]');
      const boundEl = root.querySelector('[data-coord-bound]');
      const slide = root.querySelector('[data-slide="coord"]');
      const miss = root.querySelector('[data-miss="coord"]');
      const pic = nums.find((n) => n.field === field);
      const inDraft = fieldDraftCount(field) > 0;
      if (box) box.innerHTML = histogramSvg(pic, field, boundEl ? boundEl.value : null, inDraft);
      if (miss && pic) miss.textContent = 'missing ' + pic.missing + (inDraft ? '' : ' · staging');
      if (pic && pic.rangeOk && slide && boundEl && document.activeElement !== slide && document.activeElement !== boundEl) {
        slide.min = String(pic.min);
        slide.max = String(pic.max);
        slide.step = String((pic.max - pic.min) / 200 || 0.01);
        if (boundEl.value === '' || boundEl.value == null) {
          slide.value = String(pic.min);
          boundEl.value = formatBound(pic.min);
        }
      }
      if (slide) slide.disabled = false;
      if (boundEl) boundEl.disabled = false;
    }
    (last.events || []).forEach((ev) => {
      const box = root.querySelector('[data-rate="' + ev.name + '"]');
      if (box) box.innerHTML = eventCopy(ev);
    });
  }

  function popName(side) {
    if (!side) return '';
    const fromList = state.compareChoicesCache.find((p) => p.id === side.id);
    if (fromList) return savedDisplayName(fromList);
    return savedDisplayName(side);
  }

  function numberPic(side, field) {
    const nums = (side && side.numbers) || [];
    return nums.find((n) => n.field === field) || { observed: 0, missing: 0 };
  }

  function eventPic(side, name) {
    const evs = (side && side.events) || [];
    const want = String(name).toLowerCase();
    return evs.find((e) => String(e.name).toLowerCase() === want) || {};
  }

  function coverageCell(pic) {
    if (!pic) return '—';
    return formatCount(pic.observed) + ' / ' + formatCount(pic.missing) + ' missing';
  }

  function memberBar(shared, aOnly, bOnly) {
    const tot = shared + aOnly + bOnly;
    if (!(tot > 0)) return '';
    function seg(n, cls, label) {
      if (!(n > 0)) return '';
      const w = (100 * n) / tot;
      return '<span class="' + cls + '" style="width:' + w.toFixed(2) + '%" title="' +
        escapeText(label) + ' ' + formatCount(n) + '"></span>';
    }
    return '<div class="star-lens-mbar" aria-hidden="true">' +
      seg(shared, 'star-lens-mbar-share', 'Shared') +
      seg(aOnly, 'star-lens-mbar-a', 'A only') +
      seg(bOnly, 'star-lens-mbar-b', 'B only') +
      '</div>';
  }

  function rBar(ev, stop) {
    const reached = Number(ev.reached) || 0;
    const notR = Number(ev.notReached) || 0;
    const undef = Number(ev.undefined) || 0;
    const base = Number(ev.base) || reached + notR + undef;
    if (!(base > 0)) return '';
    function seg(n, cls, label) {
      if (!(n > 0)) return '';
      return '<span class="' + cls + '" style="width:' + ((100 * n) / base).toFixed(2) +
        '%" title="' + escapeText(label) + ' ' + formatCount(n) + '"></span>';
    }
    const hit = stop ? 'Touched' : 'Reached';
    const miss = stop ? 'Not touched' : 'Valid, not reached';
    return '<div class="star-lens-mbar star-lens-mbar--r" aria-hidden="true">' +
      seg(reached, 'star-lens-mbar-hit', hit) +
      seg(notR, 'star-lens-mbar-miss', miss) +
      seg(undef, 'star-lens-mbar-und', 'Undefined') +
      '</div>';
  }

  function rCell(ev, stop) {
    const hit = stop ? 'Touched' : 'Reached';
    const miss = stop ? 'Not touched' : 'Valid, not reached';
    const und = stop ? 'No valid stop' : 'Undefined';
    const pct = formatPct(ev.rate, ev.rateOk);
    const den = formatCount(ev.base);
    return rBar(ev, stop) +
      '<div>' + hit + ' <b>' + formatCount(ev.reached) + '</b> / ' + den + ' · ' + pct + '</div>' +
      '<div>' + miss + ' <b>' + formatCount(ev.notReached) + '</b></div>' +
      '<div>' + und + ' <b>' + formatCount(ev.undefined) + '</b></div>';
  }

  function structureRow(label, aText, bText) {
    return '<tr><th>' + label + '</th><td>' + aText + '</td><td>' + bText + '</td></tr>';
  }

  function paintCompare(root, opts) {
    const box = root && root.querySelector('[data-compare-body]');
    if (!box) return;
    if (opts && opts.loading) {
      box.innerHTML = '<p class="star-lens-help">Loading comparison…</p>';
      return;
    }
    if (opts && opts.error) {
      box.innerHTML = '<p class="star-lens-empty">' + escapeText(opts.error) + '</p>';
      return;
    }
    const last = state.compareLast;
    if (!last || !last.a || !last.b) {
      box.textContent = '';
      return;
    }
    const aName = popName(last.a);
    const bName = popName(last.b);
    const same = identicalMembership(last);
    let memberHtml;
    if (same) {
      memberHtml = '<p class="star-lens-identical"><b>Identical membership</b><br>' +
        'Both populations contain the same ' + formatCount(last.intersection) + ' Stars.</p>';
    } else {
      memberHtml = memberBar(last.intersection, last.aOnly, last.bOnly) +
        '<div class="star-lens-member-nums">' +
        '<div>Shared <b>' + formatCount(last.intersection) + '</b></div>' +
        '<div>A only <b>' + formatCount(last.aOnly) + '</b></div>' +
        '<div>B only <b>' + formatCount(last.bOnly) + '</b></div></div>' +
        '<p class="star-lens-help">Shared: Stars belonging to both populations.</p>';
    }
    const retA = last.a.retentionOk ? formatPct(last.a.retention, true) : '—';
    const retB = last.b.retentionOk ? formatPct(last.b.retention, true) : '—';
    let coverRows = '';
    FIELDS.forEach((item) => {
      coverRows += structureRow(item.label, coverageCell(numberPic(last.a, item.field)),
        coverageCell(numberPic(last.b, item.field)));
    });
    const miles = [
      { name: '1R / 0.15', label: '1R', stop: false },
      { name: '2R / 0.15', label: '2R', stop: false },
      { name: '3R / 0.15', label: '3R', stop: false },
      { name: 'stop / 0.15', label: 'Stop', stop: true },
    ];
    let mileRows = '';
    miles.forEach((m) => {
      mileRows += '<tr><th>' + m.label + '</th><td>' + rCell(eventPic(last.a, m.name), m.stop) +
        '</td><td>' + rCell(eventPic(last.b, m.name), m.stop) + '</td></tr>';
    });
    const codes = {};
    [last.a.status, last.b.status].forEach((st) => {
      Object.keys(st || {}).forEach((k) => { codes[k] = true; });
    });
    let statusRows = '';
    Object.keys(codes).sort().forEach((code) => {
      const av = (last.a.status && last.a.status[code]) || 0;
      const bv = (last.b.status && last.b.status[code]) || 0;
      statusRows += '<tr><th title="' + escapeText(code) + '">' + escapeText(statusLabel(code)) +
        '</th><td>' + formatCount(av) + '</td><td>' + formatCount(bv) + '</td></tr>';
    });
    const meta = state.sourcesMeta || {};
    const details = [
      ['A id', last.a.id],
      ['B id', last.b.id],
      ['A parent', last.a.parentId || '—'],
      ['B parent', last.b.parentId || '—'],
      ['A operation', last.a.operation || '—'],
      ['B operation', last.b.operation || '—'],
      ['Outcome digest', meta.outcomeDigest || '—'],
      ['Holdout at', meta.holdoutAt != null ? String(meta.holdoutAt) : '—'],
    ].map((row) => '<tr><th>' + escapeText(row[0]) + '</th><td colspan="2"><code>' +
      escapeText(row[1]) + '</code></td></tr>').join('');
    box.innerHTML =
      '<div class="star-lens-compare-head">' +
      '<div><span class="star-lens-side">A</span> <b>' + escapeText(aName) + '</b>' +
      '<div class="star-lens-big">' + formatCount(last.a.count) + '</div></div>' +
      '<div><span class="star-lens-side">B</span> <b>' + escapeText(bName) + '</b>' +
      '<div class="star-lens-big">' + formatCount(last.b.count) + '</div></div></div>' +
      '<h4 class="star-lens-h">Membership</h4>' + memberHtml +
      '<details class="star-lens-sec" open><summary>Structure</summary>' +
      '<p class="star-lens-help">Retained: percentage of a population\'s immediate parent.</p>' +
      '<table class="star-lens-cmp"><thead><tr><th></th><th>A · ' + escapeText(aName) +
      '</th><th>B · ' + escapeText(bName) + '</th></tr></thead><tbody>' +
      structureRow('Members', formatCount(last.a.count), formatCount(last.b.count)) +
      structureRow('Retained', retA, retB) +
      structureRow('Discovery', formatCount(last.a.discovery), formatCount(last.b.discovery)) +
      structureRow('Holdout', formatCount(last.a.holdout), formatCount(last.b.holdout)) +
      '</tbody></table></details>' +
      '<details class="star-lens-sec" open><summary>Excursion coverage</summary>' +
      '<p class="star-lens-help">Valid observations versus missing. Missing: no valid observation. Not a distribution comparison.</p>' +
      '<table class="star-lens-cmp"><thead><tr><th></th><th>A · ' + escapeText(aName) +
      '</th><th>B · ' + escapeText(bName) + '</th></tr></thead><tbody>' + coverRows +
      '</tbody></table></details>' +
      '<details class="star-lens-sec" open><summary>R and Stop</summary>' +
      '<p class="star-lens-help">Undefined: the outcome cannot be defined for that Star. Rate is reached over base.</p>' +
      '<table class="star-lens-cmp"><thead><tr><th></th><th>A · ' + escapeText(aName) +
      '</th><th>B · ' + escapeText(bName) + '</th></tr></thead><tbody>' + mileRows +
      '</tbody></table></details>' +
      '<details class="star-lens-sec"><summary>Outcome status</summary>' +
      '<table class="star-lens-cmp"><thead><tr><th></th><th>A</th><th>B</th></tr></thead><tbody>' +
      statusRows + '</tbody></table></details>' +
      '<details class="star-lens-sec"><summary>Technical details</summary>' +
      '<table class="star-lens-cmp star-lens-cmp--tech"><tbody>' + details + '</tbody></table></details>';
  }

  async function runCompare() {
    const root = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
    const a = root && root.querySelector('[data-compare-a]');
    const b = root && root.querySelector('[data-compare-b]');
    if (a && a.value) state.compareA = a.value;
    if (b && b.value) state.compareB = b.value;
    if (state.compareA && state.compareB && state.compareA !== state.compareB) {
      state.compareUserPicked = true;
    }
    if (!state.compareA || !state.compareB || state.compareA === state.compareB) {
      paintCompare(root, { error: 'These populations cannot be compared.' });
      return null;
    }
    const seq = ++state.compareSeq;
    state.compareLast = null;
    state.compareReqKey = state.compareA + '\n' + state.compareB;
    paintCompare(root, { loading: true });
    const wantA = state.compareA;
    const wantB = state.compareB;
    const body = await fetchCompare({ a: wantA, b: wantB });
    if (seq !== state.compareSeq) return null;
    if (!body || body.error || !body.a) {
      const msg = body && body.error ? body.error : 'These populations cannot be compared.';
      paintCompare(root, { error: msg });
      return body || null;
    }
    state.compareLast = body;
    paintCompare(root);
    return body;
  }

  function setMode(mode, root) {
    state.mode = mode === 'compare' ? 'compare' : 'build';
    if (!root && typeof document !== 'undefined') root = document.getElementById('star-lens');
    if (!root) return state.mode;
    const build = root.querySelector('[data-build]');
    const buildHead = root.querySelector('[data-build-head]');
    const compare = root.querySelector('[data-compare]');
    if (build) build.hidden = state.mode !== 'build';
    if (buildHead) buildHead.hidden = state.mode !== 'build';
    if (compare) compare.hidden = state.mode !== 'compare';
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-on', btn.getAttribute('data-mode') === state.mode);
    });
    if (state.mode === 'build') {
      paint(root);
    } else {
      paintCompare(root);
    }
    persistSoon(root);
    return state.mode;
  }

  function lensInfoTip(root) {
    if (root) {
      const local = root.querySelector('[data-lens-tip]');
      if (local) return local;
    }
    if (typeof document !== 'undefined') return document.querySelector('[data-lens-tip]');
    return null;
  }

  function hideLensInfo(root) {
    const tip = lensInfoTip(root);
    if (tip) tip.hidden = true;
    state.infoPinned = false;
  }

  function showLensInfo(root, pin) {
    if (!root) return;
    const tip = lensInfoTip(root);
    const btn = root.querySelector('[data-lens-info]');
    if (!tip || !btn) return;
    hideIntroInfo(root);
    tip.textContent = CONDITIONS_TIP;
    tip.hidden = false;
    if (pin) state.infoPinned = true;
    const r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 8, bottom: 0 };
    if (tip.style) {
      tip.style.position = 'fixed';
      tip.style.left = Math.max(8, r.left) + 'px';
      tip.style.top = (r.bottom + 4) + 'px';
      tip.style.zIndex = '80';
    }
  }

  function bindInfoControl(root, btnSel, tipSel, text, pinnedKey, showFn, hideFn) {
    if (!root) return;
    const btn = root.querySelector(btnSel);
    const tip = root.querySelector(tipSel);
    if (!btn || !tip) return;
    btn.removeAttribute('title');
    btn.setAttribute('aria-label', text);
    btn.addEventListener('mouseenter', () => { showFn(root, false); });
    btn.addEventListener('mouseleave', () => {
      if (!state[pinnedKey]) hideFn(root);
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (state[pinnedKey]) hideFn(root);
      else showFn(root, true);
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('click', (e) => {
        if (!state[pinnedKey]) return;
        const t = e.target;
        if (btn.contains && (btn.contains(t) || (tip.contains && tip.contains(t)))) return;
        if (t === btn || t === tip) return;
        hideFn(root);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hideFn(root);
      });
    }
  }

  function bindLensInfo(root) {
    bindInfoControl(root, '[data-lens-info]', '[data-lens-tip]', CONDITIONS_TIP, 'infoPinned', showLensInfo, hideLensInfo);
  }

  function introInfoTip(root) {
    if (root) {
      const local = root.querySelector('[data-lens-intro-tip]');
      if (local) return local;
    }
    if (typeof document !== 'undefined') return document.querySelector('[data-lens-intro-tip]');
    return null;
  }

  function hideIntroInfo(root) {
    const tip = introInfoTip(root);
    if (tip) tip.hidden = true;
    state.introPinned = false;
  }

  function showIntroInfo(root, pin) {
    if (!root) return;
    const tip = introInfoTip(root);
    const btn = root.querySelector('[data-lens-intro]');
    if (!tip || !btn) return;
    hideLensInfo(root);
    tip.textContent = INTRO_TIP;
    tip.hidden = false;
    if (pin) state.introPinned = true;
    const r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 8, bottom: 0 };
    if (tip.style) {
      tip.style.position = 'fixed';
      tip.style.left = Math.max(8, r.left) + 'px';
      tip.style.top = (r.bottom + 4) + 'px';
      tip.style.zIndex = '80';
    }
  }

  function bindIntroInfo(root) {
    bindInfoControl(root, '[data-lens-intro]', '[data-lens-intro-tip]', INTRO_TIP, 'introPinned', showIntroInfo, hideIntroInfo);
  }

  function labelExplainTip(root) {
    if (root) {
      const local = root.querySelector('[data-label-tip]');
      if (local) return local;
    }
    if (typeof document !== 'undefined') return document.querySelector('[data-label-tip]');
    return null;
  }

  function cancelLabelExplainTimer() {
    labelExplainSeq += 1;
    labelExplainPendingId = '';
    if (labelExplainTimer) {
      labelExplainCancel(labelExplainTimer);
      labelExplainTimer = 0;
    }
  }

  function hideLabelExplain(root) {
    cancelLabelExplainTimer();
    labelExplainId = '';
    const tip = labelExplainTip(root);
    if (tip) {
      tip.hidden = true;
      tip.textContent = '';
      tip.removeAttribute('data-explain-active');
    }
  }

  function showLabelExplain(root, host, id) {
    const text = resolveExplain(id);
    const tip = labelExplainTip(root);
    if (!text || !tip || !host) return;
    labelExplainId = id;
    labelExplainPendingId = '';
    tip.textContent = text;
    tip.setAttribute('data-explain-active', id);
    tip.hidden = false;
    const r = host.getBoundingClientRect ? host.getBoundingClientRect() : { left: 8, bottom: 0 };
    if (tip.style) {
      tip.style.position = 'fixed';
      tip.style.left = Math.max(8, r.left) + 'px';
      tip.style.top = (r.bottom + 4) + 'px';
      tip.style.zIndex = '200';
    }
    if (host.setAttribute) host.setAttribute('aria-describedby', 'star-lens-label-tip');
  }

  function scheduleLabelExplain(root, host) {
    if (!host || !host.getAttribute) return;
    const id = host.getAttribute('data-explain');
    if (!resolveExplain(id)) return;
    const tip = labelExplainTip(root);
    if (labelExplainId === id && tip && !tip.hidden) return;
    if (labelExplainTimer && labelExplainPendingId === id) return;
    cancelLabelExplainTimer();
    const seq = labelExplainSeq;
    labelExplainPendingId = id;
    labelExplainTimer = labelExplainSchedule(() => {
      if (seq !== labelExplainSeq) return;
      labelExplainTimer = 0;
      labelExplainPendingId = '';
      showLabelExplain(root, host, id);
    }, LABEL_EXPLAIN_MS);
  }

  function bindLabelExplain(root) {
    if (!root || !root.addEventListener) return;
    const onHost = (el) => {
      if (!el) return null;
      if (el.getAttribute && el.getAttribute('data-explain')) return el;
      return el.closest ? el.closest('[data-explain]') : null;
    };
    root.addEventListener('mouseover', (ev) => {
      const host = onHost(ev.target);
      if (!host || (root.contains && !root.contains(host))) return;
      if (onHost(ev.relatedTarget) === host) return;
      scheduleLabelExplain(root, host);
    });
    root.addEventListener('mouseout', (ev) => {
      const host = onHost(ev.target);
      if (!host) return;
      const next = ev.relatedTarget;
      if (onHost(next) === host) return;
      if (next && host.contains && host.contains(next)) return;
      hideLabelExplain(root);
    });
    root.addEventListener('focusin', (ev) => {
      const host = onHost(ev.target);
      if (!host) return;
      cancelLabelExplainTimer();
      showLabelExplain(root, host, host.getAttribute('data-explain'));
    });
    root.addEventListener('focusout', (ev) => {
      const host = onHost(ev.target);
      if (!host) return;
      const next = ev.relatedTarget;
      if (onHost(next) === host) return;
      if (next && host.contains && host.contains(next)) return;
      hideLabelExplain(root);
    });
    if (typeof document !== 'undefined' && !labelExplainEscBound) {
      labelExplainEscBound = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hideLabelExplain(document.getElementById('star-lens') || root);
      });
    }
  }

  function paintEvalPending(root) {
    if (!root) return;
    ['pop', 'lens', 'keep', 'disc', 'hold'].forEach((key) => {
      const el = root.querySelector('[data-count-' + key + ']');
      if (el) el.textContent = '…';
    });
  }

  async function evaluate() {
    if (state.mode !== 'build') return state.last;
    const root = typeof document !== 'undefined' && document.getElementById
      ? document.getElementById('star-lens') : null;
    commitDraftMirror();
    const range = chartRange();
    state.viewFrom = range.from;
    state.viewTo = range.to;
    const source = state.source;
    const clauses = (state.draftClauses || []).map(cloneClause);
    const expression = cloneNode(state.draftExpr);
    const seq = ++state.seq;
    paintEvalPending(root);
    const body = await fetchEval({
      source: source,
      clauses: clauses,
      expression: expression,
      selectedField: state.selectedField,
      viewFrom: state.viewFrom,
      viewTo: state.viewTo,
    });
    if (seq !== state.seq) return null;
    if (!body) {
      if (root && state.last) paint(root);
      return null;
    }
    body.chartView = viewCount(body.pass, state.viewFrom, state.viewTo);
    state.last = body;
    state.evaluated = {
      source: body.source || source,
      parentId: body.parentId || '',
      clauses: clauses.map(cloneClause),
      expression: cloneNode(expression),
      validationContext: 'lens',
    };
    if (typeof StarResearch !== 'undefined' && typeof StarResearch.setWalk === 'function') {
      StarResearch.setWalk((body.pass || []).map((m) => m.index));
    }
    paint(root);
    if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.refresh === 'function') {
      StarResearchOverlay.refresh();
    }
    if (typeof StarInspection !== 'undefined' && typeof StarInspection.refresh === 'function') {
      StarInspection.refresh();
    }
    return body;
  }

  function scheduleEvaluate() {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => { state.timer = 0; evaluate(); }, 40);
  }

  function paintViewCount(root) {
    if (!root || !state.last) return;
    const view = root.querySelector('[data-count-view]');
    if (view) view.textContent = state.showStars ? String(state.last.chartView) : 'hidden';
  }

  function noteViewport() {
    if (!state.last) return;
    const range = chartRange();
    state.viewFrom = range.from;
    state.viewTo = range.to;
    state.last.chartView = viewCount(state.last.pass, range.from, range.to);
    if (typeof document !== 'undefined') paintViewCount(document.getElementById('star-lens'));
    if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.syncPopulation === 'function') {
      StarResearchOverlay.syncPopulation();
    }
  }

  function getMarks() {
    if (!state.showStars || !state.last || !Array.isArray(state.last.pass)) return [];
    return marksInView(state.last.pass, state.viewFrom, state.viewTo);
  }

  function mount() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('star-lens')) return;
    const host = document.getElementById('star-inspection');
    const root = document.createElement('div');
    root.id = 'star-lens';
    let fieldHtml = '';
    FIELDS.forEach((item) => {
      fieldHtml += '<div class="star-lens-field">' +
        '<label class="star-lens-row"><input type="checkbox" data-num="' + item.field + '"> ' +
        xh(item.field, item.label) + ' <span class="star-lens-off">off until checked</span></label>' +
        '<div class="star-lens-row star-lens-row--controls">' +
        '<select data-cmp="' + item.field + '" data-explain="editorCmp"><option value=">=">&ge;</option><option value=">">&gt;</option>' +
        '<option value="<=">&le;</option><option value="<">&lt;</option></select>' +
        '<input data-bound="' + item.field + '" type="number" step="any" disabled data-explain="editorBound">' +
        '</div>' +
        '<input data-slide="' + item.field + '" type="range" disabled data-explain="editorSlide">' +
        '<div data-hist="' + item.field + '" data-explain="editorHist"></div>' +
        '<div class="star-lens-meta" data-miss="' + item.field + '" data-explain="editorMiss"></div></div>';
    });
    let eventHtml = '';
    EVENTS.forEach((item) => {
      const not = item.kind === 'stop' ? 'not_touched' : 'not_reached';
      const evId = item.kind === 'stop' ? 'eventStop' : ('eventR' + item.level);
      eventHtml += '<div class="star-lens-field"><div class="star-lens-row"><b data-explain="' + evId + '">' + item.name + '</b>' +
        ' <select data-event="' + item.name + '"><option value="">off</option>' +
        '<option value="' + (item.kind === 'stop' ? 'touched' : 'reached') + '">reached</option>' +
        '<option value="' + not + '">not on valid</option></select></div>' +
        '<div class="star-lens-rate" data-rate="' + item.name + '"></div></div>';
    });
    root.innerHTML =
      '<div class="star-lens-chrome">' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<button type="button" data-mode="build" class="is-on" data-explain="modeBuild">Build</button>' +
      '<button type="button" data-mode="compare" data-explain="modeCompare">Compare</button>' +
      '<button type="button" data-new-build data-explain="newBuild">New</button>' +
      '<button type="button" class="nav-info" data-lens-intro aria-label="' + INTRO_TIP.replace(/"/g, '&quot;') + '">i</button>' +
      '</div>' +
      '<div class="nav-tip-bubble star-lens-info-tip" data-lens-intro-tip hidden></div>' +
      '<div data-build-head>' +
      '<div class="star-lens-counts">' +
      '<div>' + xh('countPop', 'Population') + ' <b data-count-pop>—</b></div>' +
      '<div>' + xh('countLens', 'Lens') + ' <b data-count-lens>—</b></div>' +
      '<div>' + xh('countView', 'Chart view') + ' <b data-count-view>—</b></div>' +
      '<div>' + xh('countKeep', 'Kept') + ' <b data-count-keep>—</b></div>' +
      '<div>' + xh('countDisc', 'Discovery') + ' <b data-count-disc>—</b></div>' +
      '<div>' + xh('countHold', 'Holdout') + ' <b data-count-hold>—</b></div></div></div></div>' +
      '<div data-build>' +
      '<label class="star-lens-row"><input type="checkbox" data-show> ' + xh('showStars', 'Show stars on chart') + '</label>' +
      '<div class="star-lens-picker" data-pop-picker>' +
      '<button type="button" class="star-lens-pop-trigger" data-pop-trigger data-explain="popPicker">All Stars</button>' +
      '<div class="star-lens-pop-menu" data-pop-menu hidden>' +
      '<div class="star-lens-pop-lineage" data-pop-lineage></div></div>' +
      '<div class="star-lens-pop-ctx" data-pop-ctx hidden>' +
      '<button type="button" data-use-parent data-explain="useParent">Use as parent</button>' +
      '<button type="button" data-copy-entry data-explain="copyEntry">Copy</button>' +
      '<button type="button" data-delete-entry data-explain="deleteEntry">Delete</button>' +
      '<button type="button" data-new-folder data-explain="newFolder">New folder</button>' +
      '<button type="button" data-rename-folder data-explain="renameFolder">Rename folder</button>' +
      '<button type="button" data-delete-folder data-explain="deleteFolder">Delete folder</button>' +
      '<div data-ctx-name-row hidden><input data-ctx-name data-explain="folderName" placeholder="Folder name">' +
      '<button type="button" data-ctx-name-ok>OK</button></div></div></div>' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<button type="button" data-aligned4 data-explain="aligned4">Aligned-4</button>' +
      '</div>' +
      '<p class="star-lens-help">Aligned-4: VWEMA slope has the Star\'s sign on 15m, 1h, 4h, and 1d. Save stores one child. It replaces the whole draft.</p>' +
      '<details class="star-lens-draft" data-conditions-fold open>' +
      '<summary class="star-lens-draft-sum"><span data-explain="conditionsFold">All conditions · <span data-draft-count>0</span></span>' +
      '<button type="button" class="nav-info" data-lens-info aria-label="All conditions must pass (AND).">i</button></summary>' +
      '<div data-draft-list></div></details>' +
      '<div class="nav-tip-bubble star-lens-info-tip" data-lens-tip hidden></div>' +
      '<div class="star-lens-catalog">' +
      '<p class="star-lens-help" data-explain="catalogHelp">Research coordinates. Labels are not saved. The Field ID is.</p>' +
      '<input data-coord-search type="search" placeholder="Search coordinates" data-explain="catalogSearch">' +
      '<div class="star-lens-cat-wrap">' +
      '<div class="star-lens-cat-list" data-coord-list></div>' +
      '<div class="star-lens-cat-resize" data-coord-resize></div>' +
      '</div>' +
      '<div class="star-lens-field" data-coord-panel hidden>' +
      '<div class="star-lens-row"><b data-coord-label data-explain="editorField"></b> <code data-coord-shown></code></div>' +
      '<div class="star-lens-meta" data-coord-meta></div>' +
      '<input type="hidden" data-coord-id value="">' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<select data-coord-cmp data-explain="editorCmp"><option value=">=">&ge;</option><option value=">">&gt;</option>' +
      '<option value="<=">&le;</option><option value="<">&lt;</option></select>' +
      '<input data-coord-bound type="number" step="any" disabled data-explain="editorBound">' +
      '</div>' +
      '<input data-slide="coord" type="range" disabled data-explain="editorSlide">' +
      '<div data-hist="coord" data-explain="editorHist"></div>' +
      '<div class="star-lens-meta" data-miss="coord" data-explain="editorMiss"></div></div></div>' +
      '<details class="star-lens-diagram" data-diagram-settings>' +
      '<summary data-explain="diagramSettings">Diagram settings</summary>' +
      fieldHtml +
      '</details>' +
      '<p class="star-lens-help" data-parent-source><span data-explain="parent" tabindex="0">Parent</span>: All Stars</p>' +
      '<div class="nav-tip-bubble star-lens-info-tip" data-label-tip id="star-lens-label-tip" hidden role="tooltip"></div>' +
      '<div class="star-lens-field" data-vs-stop-row>' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<label class="star-lens-row"><span data-explain="target" tabindex="0">Target</span> <select data-vs-target>' +
      '<option value="1">1R</option><option value="2">2R</option><option value="3">3R</option></select></label>' +
      '<span class="star-lens-r1-dist">' +
      '<select data-cmp="r1DistancePercent"><option value=">=">&ge;</option><option value=">">&gt;</option>' +
      '<option value="<=">&le;</option><option value="<">&lt;</option></select>' +
      '<input data-bound="r1DistancePercent" type="number" step="any">' +
      '<span data-explain="r1DistancePercent" tabindex="0">%</span></span>' +
      '<label class="star-lens-row"><span data-explain="outcome" tabindex="0">Outcome</span> <select data-vs-stop>' +
      '<option value="">off</option>' +
      '<option value="target_first">Target first</option>' +
      '<option value="stop_before">Stop before target</option>' +
      '<option value="unordered">Unordered</option>' +
      '<option value="neither">Neither</option>' +
      '<option value="ambiguous">Unordered (ambiguous)</option>' +
      '<option value="custom">Custom</option></select></label></div>' +
      '<p class="star-lens-help">Target first = this R was reached before the stop bar, even if SL was hit later.</p></div>' +
      '<details class="star-lens-diagram" data-advanced-outcome>' +
      '<summary data-explain="advancedOutcome">Advanced outcome filters</summary>' +
      eventHtml +
      '<label class="star-lens-row">' + xh('status', 'Status') + ' <select data-status><option value="">off</option>' +
      '<option value="survived">survived</option><option value="stop first">stop first</option>' +
      '<option value="unordered">unordered</option><option value="no reading">no reading</option>' +
      '<option value="SURVIVED_WINDOW">SURVIVED_WINDOW</option>' +
      '<option value="STOP_FIRST">STOP_FIRST</option>' +
      '<option value="UNORDERED_BAR">UNORDERED_BAR</option>' +
      '<option value="INCOMPLETE_WINDOW">INCOMPLETE_WINDOW</option></select></label>' +
      '</details>' +
      '<label class="star-lens-row"><span data-explain="side" tabindex="0">Side</span> <select data-side><option value="">off</option>' +
      '<option value="up">up</option><option value="down">down</option></select></label>' +
      '<label class="star-lens-row star-lens-name-field">' + xh('name', 'Name') + ' <input data-save-name type="text" maxlength="80"></label>' +
      '<div class="star-lens-row star-lens-row--controls star-lens-name-actions">' +
      '<button type="button" data-save data-explain="savePop">Save population</button>' +
      '<button type="button" data-update hidden data-explain="updatePop">Update</button></div>' +
      '<p class="star-lens-help" data-restore-note></p>' +
      '<p class="star-lens-help" data-save-note>Save does not paint. It stores this lens as a child you can open later.</p>' +
      '</div>' +
      '<div data-compare hidden>' +
      '<p class="star-lens-help" data-explain="compareHelp">Compare two saved Star populations. This does not change BUILD filters or the chart.</p>' +
      '<label class="star-lens-row">' + xh('compareA', 'A') + ' <select data-compare-a></select></label>' +
      '<label class="star-lens-row">' + xh('compareB', 'B') + ' <select data-compare-b></select></label>' +
      '<p class="star-lens-help" data-compare-note></p>' +
      '<div class="star-lens-compare-body" data-compare-body></div>' +
      '</div>';
    root.hidden = true;
    if (host) {
      const bar = host.querySelector('.star-inspection-bar');
      if (bar) host.insertBefore(root, bar);
      else host.appendChild(root);
    } else {
      document.body.appendChild(root);
    }
    state.persistMuted = true;
    const saved = readWorkspace();
    if (saved) {
      applyWorkspaceState(saved);
      applyWorkspaceChrome(root, saved);
    }
    state.catHeight = readCatHeight();
    applyCatHeight(root);
    paintDraftList(root);
    updateVsStopAmbiguousEnabled(root);
    bindLensInfo(root);
    bindIntroInfo(root);
    bindLabelExplain(root);
    const labelTip = root.querySelector('[data-label-tip]');
    if (labelTip && typeof document !== 'undefined' && document.body) {
      document.body.appendChild(labelTip);
    }
    const resize = root.querySelector('[data-coord-resize]');
    if (resize) {
      resize.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        const startY = ev.clientY;
        const startH = state.catHeight;
        function move(e) {
          writeCatHeight(startH + (e.clientY - startY));
          applyCatHeight(root);
        }
        function up() {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        }
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    }
    Promise.all([fetchSources(), fetchCatalog()]).then(([sourcesDoc, catalogDoc]) => {
      finishRestore(root, sourcesDoc, catalogDoc);
    });
    const coordList = root.querySelector('[data-coord-list]');
    if (coordList) {
      coordList.addEventListener('toggle', (ev) => {
        const el = ev.target;
        if (!el || !el.getAttribute) return;
        const key = el.getAttribute('data-fold');
        if (!key) return;
        state.catalogOpen[key] = !!el.open;
        persistSoon(root);
      }, true);
    }
    const condFold = root.querySelector('[data-conditions-fold]');
    if (condFold) {
      condFold.addEventListener('toggle', () => {
        state.conditionsOpen = !!condFold.open;
        persistSoon(root);
      });
    }
    const diagramFold = root.querySelector('[data-diagram-settings]');
    if (diagramFold) {
      diagramFold.addEventListener('toggle', () => {
        state.diagramOpen = !!diagramFold.open;
        persistSoon(root);
      });
    }
    const advancedFold = root.querySelector('[data-advanced-outcome]');
    if (advancedFold) {
      advancedFold.addEventListener('toggle', () => {
        state.advancedOpen = !!advancedFold.open;
        persistSoon(root);
      });
    }
    const neu = root.querySelector('[data-new-build]');
    if (neu) neu.addEventListener('click', () => { newBuild(root); });
    root.addEventListener('dragstart', (ev) => {
      const leaf = ev.target && ev.target.closest ? ev.target.closest('[data-expr-path]') : null;
      if (!leaf || !ev.dataTransfer) return;
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', leaf.getAttribute('data-expr-path') || '');
      state.exprDrag = leaf.getAttribute('data-expr-path') || '';
    });
    root.addEventListener('dragover', (ev) => {
      const dest = ev.target && ev.target.closest
        ? (ev.target.closest('[data-expr-drop]') || ev.target.closest('[data-expr-path]'))
        : null;
      if (!dest) return;
      ev.preventDefault();
      root.querySelectorAll('.is-drop').forEach((el) => el.classList.remove('is-drop'));
      dest.classList.add('is-drop');
    });
    root.addEventListener('drop', (ev) => {
      const from = (ev.dataTransfer && ev.dataTransfer.getData('text/plain')) || state.exprDrag || '';
      const leaf = ev.target && ev.target.closest ? ev.target.closest('[data-expr-path]') : null;
      const group = ev.target && ev.target.closest ? ev.target.closest('[data-expr-drop]') : null;
      ev.preventDefault();
      root.querySelectorAll('.is-drop').forEach((el) => el.classList.remove('is-drop'));
      if (!from) return;
      if (leaf) {
        const onto = leaf.getAttribute('data-expr-path');
        if (onto && onto !== from) {
          if (parentPath(from) === parentPath(onto)) {
            const destParent = parentPath(onto) || 'r';
            const at = Number(onto.slice(destParent.length + 1));
            movePath(from, destParent, at);
          } else {
            groupWith(from, onto, 'any_of');
          }
        }
      } else if (group) {
        movePath(from, group.getAttribute('data-expr-drop'));
      }
      state.exprDrag = '';
      refreshDraftViews(root);
      evaluate();
    });
    root.addEventListener('click', (ev) => {
      const exprSel = ev.target && ev.target.closest ? ev.target.closest('[data-expr-sel]') : null;
      if (exprSel) {
        ev.preventDefault();
        const id = exprSel.getAttribute('data-expr-sel');
        if (!id) return;
        state.exprSel[id] = !state.exprSel[id];
        state.exprOp = suggestOp(selectedIds());
        state.exprNote = '';
        paintDraftList(root);
        return;
      }
      const exprCancel = ev.target && ev.target.closest ? ev.target.closest('[data-expr-cancel]') : null;
      if (exprCancel) {
        ev.preventDefault();
        state.exprSel = {};
        state.exprOp = '';
        state.exprNote = '';
        paintDraftList(root);
        return;
      }
      const exprGroup = ev.target && ev.target.closest ? ev.target.closest('[data-expr-group]') : null;
      if (exprGroup) {
        ev.preventDefault();
        const ids = selectedIds();
        applyExprEdit(root, () => groupSelected(ids, state.exprOp || suggestOp(ids)));
        return;
      }
      const exprOut = ev.target && ev.target.closest ? ev.target.closest('[data-expr-out]') : null;
      if (exprOut) {
        ev.preventDefault();
        const ids = selectedIds();
        if (ids.length !== 1) return;
        const hit = findById(ids[0]);
        if (!hit) return;
        applyExprEdit(root, () => { moveOut(hit.path); return true; });
        return;
      }
      const exprMove = ev.target && ev.target.closest ? ev.target.closest('[data-expr-move]') : null;
      if (exprMove) {
        ev.preventDefault();
        const ids = selectedIds();
        const dest = root.querySelector('[data-expr-dest]');
        if (ids.length !== 1 || !dest) return;
        const hit = findById(ids[0]);
        const group = findById(dest.value);
        if (!hit || !group) return;
        applyExprEdit(root, () => { movePath(hit.path, group.path); return true; });
        return;
      }
      const bar = ev.target && ev.target.closest ? ev.target.closest('[data-hist-bar]') : null;
      if (bar) {
        const field = bar.getAttribute('data-hist-field');
        const n = binThreshold(bar.getAttribute('data-hist-from'), bar.getAttribute('data-hist-to'));
        if (!Number.isFinite(n) || !field) return;
        const outcome = root.querySelector('[data-num="' + field + '"]');
        const outcomeBound = root.querySelector('[data-bound="' + field + '"]');
        const outcomeSlide = root.querySelector('[data-slide="' + field + '"]');
        if (outcome) {
          outcome.checked = true;
          if (outcomeBound) outcomeBound.value = String(n);
          if (outcomeSlide) {
            outcomeSlide.disabled = false;
            outcomeSlide.value = String(n);
          }
          replaceFormOwnedInDraft(root);
          paint(root);
          evaluate();
          return;
        }
        const cid = root.querySelector('[data-coord-id]');
        if (cid && cid.value === field) {
          const coordBound = root.querySelector('[data-coord-bound]');
          const coordSlide = root.querySelector('[data-slide="coord"]');
          if (coordBound) coordBound.value = String(n);
          if (coordSlide) {
            coordSlide.disabled = false;
            coordSlide.value = String(n);
          }
          if (updateActiveCoordFromEditor(root)) {
            evaluate();
            return;
          }
          paint(root);
        }
        return;
      }
      const gear = ev.target && ev.target.closest ? ev.target.closest('[data-rsx-gear]') : null;
      if (gear) {
        ev.preventDefault();
        const key = eventRowKey(gear.getAttribute('data-rsx-kind'), gear.getAttribute('data-rsx-tf'));
        state.rsxGear = state.rsxGear === key ? '' : key;
        renderCatalog(root, state.catalog);
        return;
      }
      const exprFold = ev.target && ev.target.closest ? ev.target.closest('[data-expr-fold]') : null;
      if (exprFold) {
        ev.preventDefault();
        const path = exprFold.getAttribute('data-expr-fold');
        state.exprOpen[path] = state.exprOpen[path] === false;
        paintDraftList(root);
        return;
      }
      const exprGear = ev.target && ev.target.closest ? ev.target.closest('[data-expr-gear]') : null;
      if (exprGear) {
        ev.preventDefault();
        const node = nodeAt(exprGear.getAttribute('data-expr-gear'));
        if (node && node.clause && isRsxEvent(node.clause)) {
          const key = eventRowKey(node.clause.kind, node.clause.interval);
          state.rsxGear = state.rsxGear === key ? '' : key;
          renderCatalog(root, state.catalog);
        }
        return;
      }
      const exprInspect = ev.target && ev.target.closest ? ev.target.closest('[data-expr-inspect]') : null;
      if (exprInspect) {
        ev.preventDefault();
        state.exprInspect = exprInspect.getAttribute('data-expr-inspect') || '';
        paintDraftList(root);
        return;
      }
      const exprRemove = ev.target && ev.target.closest ? ev.target.closest('[data-expr-remove]') : null;
      if (exprRemove) {
        ev.preventDefault();
        applyExprEdit(root, () => removeById(exprRemove.getAttribute('data-expr-remove')));
        return;
      }
      const exprAct = ev.target && ev.target.closest ? ev.target.closest('[data-expr-act]') : null;
      if (exprAct) {
        ev.preventDefault();
        const path = exprAct.getAttribute('data-expr-path');
        const act = exprAct.getAttribute('data-expr-act');
        if (act === 'remove') removePath(path);
        else if (act === 'out') moveOut(path);
        else if (act === 'with') groupWith(path, exprAct.getAttribute('data-expr-with'), 'any_of');
        else if (act === 'into') movePath(path, exprAct.getAttribute('data-expr-dest'));
        else if (act === 'wrap-any') wrapPath(path, 'any_of');
        else if (act === 'wrap-all') wrapPath(path, 'all_of');
        state.exprMenu = '';
    state.exprSel = {};
    state.exprOp = '';
    state.exprNote = '';
        refreshDraftViews(root);
        evaluate();
        return;
      }
      const openPath = ev.target && ev.target.closest ? ev.target.closest('[data-draft-open-path]') : null;
      if (openPath) {
        ev.preventDefault();
        const path = openPath.getAttribute('data-draft-open-path');
        state.exprInspect = path;
        state.exprMenu = '';
    state.exprSel = {};
    state.exprOp = '';
    state.exprNote = '';
        const node = nodeAt(path);
        if (node && node.clause && node.clause.field) pickCoordinate(root, node.clause.field);
        paintDraftList(root);
        return;
      }
      const openBtn = ev.target && ev.target.closest ? ev.target.closest('[data-draft-open]') : null;
      if (openBtn) {
        ev.preventDefault();
        openDraftRow(root, Number(openBtn.getAttribute('data-draft-open')));
        return;
      }
      const tri = ev.target && ev.target.closest ? ev.target.closest('[data-catalog-tri]') : null;
      if (tri) {
        ev.preventDefault();
        const key = tri.getAttribute('data-catalog-tri');
        state.catalogOpen[key] = !state.catalogOpen[key];
        renderCatalog(root, state.catalog);
        persistSoon(root);
        return;
      }
      const linTri = ev.target && ev.target.closest ? ev.target.closest('[data-lineage-tri]') : null;
      if (linTri) {
        ev.preventDefault();
        toggleLineageOpen(root, linTri.getAttribute('data-lineage-tri'));
        return;
      }
      const linPick = ev.target && ev.target.closest ? ev.target.closest('[data-lineage-pick]') : null;
      if (linPick) {
        selectLineageSnapshot(root, linPick.getAttribute('data-lineage-pick'));
        return;
      }
      const builtin = ev.target && ev.target.closest ? ev.target.closest('[data-pop-builtin]') : null;
      if (builtin) {
        pickBuiltin(root, builtin.getAttribute('data-pop-builtin'));
        return;
      }
      const entryBtn = ev.target && ev.target.closest ? ev.target.closest('[data-pop-entry]') : null;
      if (entryBtn) {
        loadEntry(root, entryBtn.getAttribute('data-pop-entry'));
        return;
      }
      const useParent = ev.target && ev.target.closest ? ev.target.closest('[data-use-parent]') : null;
      if (useParent) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const id = ctx && ctx.getAttribute('data-ctx-entry');
        hidePopCtx(root);
        if (id) useAsParent(root, id);
        return;
      }
      const copyBtn = ev.target && ev.target.closest ? ev.target.closest('[data-copy-entry]') : null;
      if (copyBtn) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const id = ctx && ctx.getAttribute('data-ctx-entry');
        hidePopCtx(root);
        if (id) copyEntry(root, id);
        return;
      }
      const deleteEntryBtn = ev.target && ev.target.closest ? ev.target.closest('[data-delete-entry]') : null;
      if (deleteEntryBtn) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const id = ctx && ctx.getAttribute('data-ctx-entry');
        hidePopCtx(root);
        if (id) deleteEntry(root, id);
        return;
      }
      const newFolder = ev.target && ev.target.closest ? ev.target.closest('[data-new-folder]') : null;
      if (newFolder) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const row = ctx && ctx.querySelector('[data-ctx-name-row]');
        const inp = ctx && ctx.querySelector('[data-ctx-name]');
        if (row) row.hidden = false;
        if (inp) { inp.value = ''; if (inp.focus) inp.focus(); }
        if (ctx) ctx.setAttribute('data-ctx-kind', 'new-folder');
        return;
      }
      const renameFolderBtn = ev.target && ev.target.closest ? ev.target.closest('[data-rename-folder]') : null;
      if (renameFolderBtn) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const row = ctx && ctx.querySelector('[data-ctx-name-row]');
        const inp = ctx && ctx.querySelector('[data-ctx-name]');
        const id = ctx && ctx.getAttribute('data-ctx-folder');
        const f = (state.foldersList || []).find((x) => x.id === id);
        if (row) row.hidden = false;
        if (inp) { inp.value = f ? String(f.name || '') : ''; if (inp.focus) inp.focus(); }
        if (ctx) ctx.setAttribute('data-ctx-kind', 'rename-folder');
        return;
      }
      const deleteFolderBtn = ev.target && ev.target.closest ? ev.target.closest('[data-delete-folder]') : null;
      if (deleteFolderBtn) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const id = ctx && ctx.getAttribute('data-ctx-folder');
        hidePopCtx(root);
        if (id) deleteFolder(root, id);
        return;
      }
      const nameOk = ev.target && ev.target.closest ? ev.target.closest('[data-ctx-name-ok]') : null;
      if (nameOk) {
        const ctx = root.querySelector('[data-pop-ctx]');
        const inp = ctx && ctx.querySelector('[data-ctx-name]');
        const kind = ctx && ctx.getAttribute('data-ctx-kind');
        const name = inp ? inp.value : '';
        hidePopCtx(root);
        if (kind === 'new-folder') createFolder(root, name);
        if (kind === 'rename-folder') {
          const id = ctx && ctx.getAttribute('data-ctx-folder');
          if (id) renameFolder(root, id, name);
        }
        return;
      }
      if (ev.target && ev.target.closest && ev.target.closest('[data-pop-folder]')) return;
      const trigger = ev.target && ev.target.closest ? ev.target.closest('[data-pop-trigger]') : null;
      if (trigger) {
        const menu = root.querySelector('[data-pop-menu]');
        if (menu) {
          if (menu.hidden) {
            menu.hidden = false;
            hidePopCtx(root);
          } else {
            hidePopMenu(root);
          }
        } else {
          hidePopCtx(root);
        }
        return;
      }
      if (!ev.target.closest || !ev.target.closest('[data-pop-picker]')) hidePopMenu(root);
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-coord-pick]') : null;
      if (!btn) return;
      pickCoordinate(root, btn.getAttribute('data-coord-pick'));
      persistSoon(root);
    });
    const search = root.querySelector('[data-coord-search]');
    if (search) {
      search.addEventListener('input', () => {
        renderCatalog(root, state.catalog);
      });
    }
    root.addEventListener('change', (ev) => {
      if (state.mode !== 'build') return;
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-expr-group-op') != null) {
        state.exprOp = ev.target.value === 'any_of' ? 'any_of' : 'all_of';
        return;
      }
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-expr-op')) {
        applyExprEdit(root, () => setGroupOp(ev.target.getAttribute('data-expr-op'), ev.target.value), true);
        return;
      }
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-rsx-kind')) {
        applyEventControl(root, ev.target);
        return;
      }
      const chk = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-coord-check');
      if (chk) {
        if (ev.target.checked) {
          checkCoordinate(root, chk);
        } else {
          uncheckCoordinate(root, chk);
        }
        return;
      }
      const show = root.querySelector('[data-show]');
      if (show) state.showStars = !!show.checked;
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-show') != null) {
        persistSoon(root);
        paint(root);
        if (state.showStars && !state.last) {
          evaluate();
          return;
        }
        if (typeof StarResearchOverlay !== 'undefined') StarResearchOverlay.refresh();
        return;
      }
      const coordOnly = ev.target && ev.target.getAttribute &&
        (ev.target.getAttribute('data-coord-cmp') != null || ev.target.getAttribute('data-coord-bound') != null);
      if (coordOnly) {
        if (updateActiveCoordFromEditor(root)) evaluate();
        return;
      }
      const vsWhich = ev.target && ev.target.getAttribute && (
        ev.target.getAttribute('data-vs-target') != null ? 'target'
          : ev.target.getAttribute('data-vs-stop') != null ? 'stop' : ''
      );
      if (vsWhich) applyVsStopChange(root, vsWhich);
      replaceFormOwnedInDraft(root);
      evaluate();
    });
    root.addEventListener('keydown', (ev) => {
      if (state.mode !== 'build') return;
      if (ev.key !== 'Enter') return;
      if (!isRsxTypedNumber(ev.target)) return;
      ev.preventDefault();
      applyEventControl(root, ev.target);
    });
    root.addEventListener('input', (ev) => {
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-save-name') != null) {
        state.nameTouched = true;
        persistSoon(root);
        return;
      }
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-coord-search') != null) return;
      const slide = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-slide');
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-bound') === 'r1DistancePercent') {
        replaceFormOwnedInDraft(root);
        paint(root);
        scheduleEvaluate();
        return;
      }
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-rsx-kind') &&
          (ev.target.getAttribute('data-rsx-break-pct') != null || ev.target.getAttribute('data-rsx-min-bars') != null)) {
        applyEventControl(root, ev.target);
        return;
      }
      if (!slide) return;
      if (slide === 'coord') {
        const bound = root.querySelector('[data-coord-bound]');
        if (bound) bound.value = ev.target.value;
        if (updateActiveCoordFromEditor(root)) {
          paint(root);
          scheduleEvaluate();
          return;
        }
        paint(root);
        return;
      }
      const bound = root.querySelector('[data-bound="' + slide + '"]');
      if (bound) bound.value = ev.target.value;
      replaceFormOwnedInDraft(root);
      paint(root);
      scheduleEvaluate();
    });
    const aligned = root.querySelector('[data-aligned4]');
    if (aligned) {
      aligned.addEventListener('click', () => { applyAligned4(root); });
    }
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setMode(btn.getAttribute('data-mode'), root);
        if (state.mode === 'compare') runCompare();
      });
    });
    const ca = root.querySelector('[data-compare-a]');
    const cb = root.querySelector('[data-compare-b]');
    function onCompareChange() {
      if (ca) state.compareA = ca.value;
      if (cb) state.compareB = cb.value;
      state.compareUserPicked = true;
      if (state.mode === 'compare') runCompare();
      persistSoon(root);
    }
    if (ca) ca.addEventListener('change', onCompareChange);
    if (cb) cb.addEventListener('change', onCompareChange);
    const save = root.querySelector('[data-save]');
    if (save) {
      save.addEventListener('click', () => { savePopulation(root, false); });
    }
    const upd = root.querySelector('[data-update]');
    if (upd) {
      upd.addEventListener('click', () => { updateEntry(root); });
    }
    root.addEventListener('contextmenu', (ev) => {
      const ctx = root.querySelector('[data-pop-ctx]');
      if (!ctx || !ev.target || !ev.target.closest) return;
      const row = ev.target.closest('[data-pop-entry]');
      if (row) {
        ev.preventDefault();
        paintPopCtx(ctx, 'entry');
        ctx.setAttribute('data-ctx-entry', row.getAttribute('data-pop-entry') || '');
        placePopCtx(ctx, ev);
        return;
      }
      const lin = ev.target.closest('[data-lineage-id]');
      if (lin) {
        ev.preventDefault();
        const entryId = primaryAliasId(lin.getAttribute('data-lineage-id'));
        if (entryId) {
          paintPopCtx(ctx, 'entry');
          ctx.setAttribute('data-ctx-entry', entryId);
        } else {
          paintPopCtx(ctx, 'saved');
        }
        placePopCtx(ctx, ev);
        return;
      }
      const folder = ev.target.closest('[data-pop-folder]');
      if (folder) {
        ev.preventDefault();
        paintPopCtx(ctx, 'folder');
        ctx.setAttribute('data-ctx-folder', folder.getAttribute('data-pop-folder') || '');
        placePopCtx(ctx, ev);
        return;
      }
      const linBox = ev.target.closest('[data-pop-lineage]');
      if (linBox) {
        ev.preventDefault();
        paintPopCtx(ctx, 'saved');
        placePopCtx(ctx, ev);
      }
    });
    root.addEventListener('dragstart', (ev) => {
      const el = ev.target && ev.target.closest ? ev.target.closest('[data-pop-entry]') : null;
      if (!el) return;
      if (!dragEnabled()) {
        ev.preventDefault();
        return;
      }
      const id = el.getAttribute('data-pop-entry') || '';
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', id);
      }
      state.dragEntryId = id;
    });
    root.addEventListener('dragover', (ev) => {
      if (!dragEnabled()) return;
      const t = dropTargetFrom(ev.target);
      if (!t) return;
      ev.preventDefault();
      const list = root.querySelector('[data-pop-list]');
      if (list && list.querySelectorAll) {
        list.querySelectorAll('.is-drop').forEach((n) => n.classList.remove('is-drop'));
      }
      if (t.el && t.el.classList) t.el.classList.add('is-drop');
    });
    root.addEventListener('drop', (ev) => {
      if (!dragEnabled()) return;
      const t = dropTargetFrom(ev.target);
      if (!t) return;
      ev.preventDefault();
      const list = root.querySelector('[data-pop-list]');
      if (list && list.querySelectorAll) {
        list.querySelectorAll('.is-drop').forEach((n) => n.classList.remove('is-drop'));
      }
      const id = (ev.dataTransfer && ev.dataTransfer.getData('text/plain')) || state.dragEntryId || '';
      state.dragEntryId = '';
      if (!id || t.beforeId === id) return;
      if (t.beforeId) {
        const row = findEntry(t.beforeId);
        const dest = row ? entryFolderId(row) : t.folderId;
        const destRows = sortByOrder((state.entriesList || []).filter((e) => {
          return e.id !== id && entryFolderId(e) === dest;
        }));
        let idx = destRows.findIndex((e) => e.id === t.beforeId);
        if (idx < 0) idx = destRows.length;
        if (t.el && t.el.getBoundingClientRect) {
          const rect = t.el.getBoundingClientRect();
          if (ev.clientY > rect.top + rect.height / 2) idx += 1;
        }
        moveEntry(root, id, dest, idx);
        return;
      }
      moveEntry(root, id, t.folderId);
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const menu = root.querySelector('[data-pop-menu]');
        if (menu && !menu.hidden) {
          hidePopMenu(root);
          return;
        }
      });
    }
  }

  function paintSaveConflict(root, saved) {
    const note = root && root.querySelector('[data-save-note]');
    if (!note) return;
    const msg = saved.code === 'same_definition'
      ? ("The same Conditions in Population '" + (saved.existingName || '') + "' already exist.")
      : 'The same Name and Conditions already exist.';
    note.textContent = msg;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    note.textContent = '';
    note.appendChild(document.createTextNode(msg + ' '));
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = 'Save anyway';
    go.addEventListener('click', () => { savePopulation(root, true); });
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => {
      note.textContent = 'Save cancelled.';
    });
    note.appendChild(go);
    note.appendChild(document.createTextNode(' '));
    note.appendChild(cancel);
  }

  async function savePopulation(root, anyway) {
    const nameEl = root && root.querySelector('[data-save-name]');
    const note = root && root.querySelector('[data-save-note]');
    const name = nameEl ? nameEl.value : '';
    const saved = await fetchEntries({
      source: state.source, clauses: state.draftClauses, expression: state.draftExpr, name: name, anyway: !!anyway,
    });
    if (saved && saved.conflict) {
      paintSaveConflict(root, saved);
      return saved;
    }
    if (!saved || saved.error || !saved.entryId) {
      if (note) note.textContent = (saved && saved.error) || 'Save failed. Check the name and try again.';
      return saved;
    }
    if (note) note.textContent = 'Saved. This child can be opened later.';
    if (nameEl) nameEl.value = saved.name || name;
    state.entryId = saved.entryId;
    state.nameTouched = false;
    const keepA = state.compareA;
    const keepB = state.compareB;
    const doc = await fetchSources();
    state.compareA = keepA;
    state.compareB = keepB;
    fillSources(root, doc);
    persistWorkspace(root);
    captureBaseline(root);
    evaluate();
    return saved;
  }

  async function updateEntry(root) {
    const note = root && root.querySelector('[data-save-note]');
    if (!state.entryId) {
      if (note) note.textContent = 'Load a saved population before Update.';
      return null;
    }
    const nameEl = root && root.querySelector('[data-save-name]');
    const body = await fetchEntryUpdate({
      entryId: state.entryId,
      source: state.source,
      clauses: state.draftClauses,
      expression: state.draftExpr,
      name: nameEl ? nameEl.value : '',
    });
    if (!body || body.error || !body.entryId) {
      if (note) note.textContent = (body && body.error) || 'Update failed.';
      return body;
    }
    if (note) note.textContent = 'Updated.';
    if (nameEl && body.name) nameEl.value = body.name;
    state.entryId = body.entryId;
    state.nameTouched = false;
    const doc = await fetchSources();
    fillSources(root, doc);
    persistWorkspace(root);
    captureBaseline(root);
    evaluate();
    return body;
  }

  function init(opts) {
    if (opts && typeof opts.fetchSources === 'function') fetchSources = opts.fetchSources;
    if (opts && typeof opts.fetchEval === 'function') fetchEval = opts.fetchEval;
    if (opts && typeof opts.fetchSave === 'function') fetchSave = opts.fetchSave;
    if (opts && typeof opts.fetchEntries === 'function') fetchEntries = opts.fetchEntries;
    if (opts && typeof opts.fetchEntryUpdate === 'function') fetchEntryUpdate = opts.fetchEntryUpdate;
    if (opts && typeof opts.fetchOrganize === 'function') fetchOrganize = opts.fetchOrganize;
    if (opts && typeof opts.fetchCopy === 'function') fetchCopy = opts.fetchCopy;
    if (opts && typeof opts.fetchDelete === 'function') fetchDelete = opts.fetchDelete;
    if (opts && typeof opts.fetchRename === 'function') fetchRename = opts.fetchRename;
    if (opts && typeof opts.fetchCompare === 'function') fetchCompare = opts.fetchCompare;
    if (opts && typeof opts.fetchCatalog === 'function') fetchCatalog = opts.fetchCatalog;
    if (opts && typeof opts.visibleRangeMs === 'function') visibleRangeMs = opts.visibleRangeMs;
    if (typeof document !== 'undefined') mount();
  }

  function _resetForTests() {
    state.source = 'all';
    state.clauses = [];
    state.last = null;
    state.showStars = false;
    state.seq = 0;
    state.viewFrom = 0;
    state.viewTo = 0;
    state.selectedField = '';
    state.catalog = [];
    state.catalogOpen = {};
    state.catHeight = 280;
    state.draftClauses = [];
    state.draftExpr = { op: 'all_of', children: [] };
    state.exprCustom = false;
    state.exprInspect = '';
    state.exprMenu = '';
    state.exprSel = {};
    state.exprOp = '';
    state.exprNote = '';
    state.rsxGear = '';
    state.rsxPreview = {};
    state.clauseHints = {};
    state.mode = 'build';
    state.compareA = 'all';
    state.compareB = '';
    state.compareLast = null;
    state.compareSeq = 0;
    state.compareUserPicked = false;
    state.compareChoicesCache = [];
    state.compareIneligible = [];
    state.compareReqKey = '';
    state.sourcesMeta = null;
    state.sourcesList = [];
    state.entriesList = [];
    state.foldersList = [];
    state.retiredSnapshotIDs = [];
    state.entryId = '';
    state.lineageOpen = null;
    state.popSearch = '';
    state.baseline = '';
    state.nameTouched = false;
    state.conditionsOpen = true;
    state.diagramOpen = false;
    state.advancedOpen = false;
    state.lastVsOutcome = '';
    state.editorCmp = '>=';
    state.editorBound = '';
    state.persistMuted = true;
    state.skipPersist = true;
    state.restoreNotice = '';
    state.infoPinned = false;
    state.introPinned = false;
    state.hadWorkspace = false;
    state.evaluated = null;
    cancelLabelExplainTimer();
    labelExplainId = '';
    labelExplainSchedule = (fn, ms) => setTimeout(fn, ms);
    labelExplainCancel = (id) => clearTimeout(id);
  }

  function getEvaluatedDefinition() {
    const ev = state.evaluated;
    if (!ev) return null;
    return {
      source: ev.source || '',
      parentId: ev.parentId || '',
      clauses: (ev.clauses || []).map(cloneClause),
      expression: ev.expression ? cloneNode(ev.expression) : null,
      validationContext: ev.validationContext || 'lens',
    };
  }

  function _setLastForTests(body) {
    state.last = body;
  }

  return {
    init,
    evaluate,
    noteViewport,
    getMarks,
    marksInView,
    chartRange,
    clausesFromForm,
    aligned4Clauses,
    isAligned4,
    applyAligned4,
    pickCoordinate,
    checkCoordinate,
    uncheckCoordinate,
    openDraftRow,
    commitCoordEditor(root) {
      if (!updateActiveCoordFromEditor(root)) return null;
      return evaluate();
    },
    changeSource: pickBuiltin,
    pickBuiltin,
    loadEntry,
    useAsParent,
    createFolder,
    renameFolder,
    deleteFolder,
    moveEntry,
    copyEntry,
    deleteEntry,
    descendantCount,
    buildLineageForest,
    renderLineage,
    lineageNodeOpen,
    toggleLineageOpen,
    selectLineageSnapshot,
    savePopulation,
    updateEntry,
    isDirty,
    getEntryId() { return state.entryId; },
    fieldDraftCount,
    applyFormControlsToDraft: replaceFormOwnedInDraft,
    getSelectedField() { return state.selectedField; },
    getDraftClauses() { return state.draftClauses.slice(); },
    setDraftClauses(rows) {
      state.draftClauses = Array.isArray(rows) ? rows.map(stripEventDirection) : [];
      commitDraftMirror();
    },
    setCatalogForTests(rows) { state.catalog = rows || []; },
    setMode,
    newBuild,
    hasUnsavedWork,
    persistWorkspace,
    readWorkspace,
    applyWorkspaceState,
    applyWorkspaceChrome,
    finishRestore,
    showLensInfo,
    hideLensInfo,
    CONDITIONS_TIP,
    INTRO_TIP,
    LABEL_EXPLAIN,
    LABEL_EXPLAIN_MS,
    resolveExplain,
    catalogExplainKey,
    scheduleLabelExplain,
    showLabelExplain,
    hideLabelExplain,
    cancelLabelExplainTimer,
    bindLabelExplain,
    activeLabelExplain() { return labelExplainId; },
    _setLabelExplainClockForTests(schedule, cancel) {
      labelExplainSchedule = typeof schedule === 'function' ? schedule : (fn, ms) => setTimeout(fn, ms);
      labelExplainCancel = typeof cancel === 'function' ? cancel : (id) => clearTimeout(id);
    },
    WORKSPACE_KEY,
    LINEAGE_OPEN_KEY,
    getRestoreNotice() { return state.restoreNotice; },
    getInfoPinned() { return !!state.infoPinned; },
    runCompare,
    compareChoices,
    fillSources,
    renderPicker,
    hidePopMenu,
    setPopSearch(q) { state.popSearch = q == null ? '' : String(q); },
    getPopSearch() { return state.popSearch || ''; },
    fillCompareSources,
    compareLabel,
    savedDisplayName,
    selectorLabel,
    duplicateDisplayNames,
    suggestedSaveName,
    defaultCompareIds,
    identicalMembership,
    mapCompareError,
    isCompareEligible,
    statusLabel,
    binThreshold,
    boundInBin,
    viewCount,
    histogramSvg,
    toDisplayBound,
    toStoredBound,
    vsStopRecipe,
    matchVsStop,
    applyVsStopChange,
    syncFormControlsFromDraft,
    setAdvancedOpen,
    getAdvancedOpen() { return !!state.advancedOpen; },
    parentSourceLabel,
    filterCatalog,
    setShowStars(on) { state.showStars = !!on; },
    getShowStars() { return !!state.showStars; },
    _resetForTests,
    _setLastForTests,
    getEvaluatedDefinition,
    clauseLabel,
    fieldLabel,
    validClause,
    defaultFastClause,
    defaultMedClause,
    defaultStepsClause,
    defaultCross50Clause,
    defaultFractalClause,
    defaultExpr,
    flattenExpr,
    unwrapVisual,
    exprDisplayName,
    clauseTitle,
    clauseMeta,
    moveOut,
    groupWith,
    movePath,
    wrapPath,
    getSource() { return state.source || 'all'; },
    getDraftPayload() {
      return {
        source: state.source || 'all',
        clauses: Array.isArray(state.draftClauses) ? state.draftClauses.slice() : [],
        expression: state.draftExpr,
      };
    },
    applyDraftPayload(payload) {
      const snap = JSON.parse(JSON.stringify(payload || {}));
      state.source = snap.source || 'all';
      if (snap.expression) {
        state.exprCustom = true;
        state.draftExpr = snap.expression;
        state.draftClauses = flattenExpr(state.draftExpr);
        if ((!state.draftClauses || !state.draftClauses.length) && Array.isArray(snap.clauses)) {
          state.draftClauses = snap.clauses.slice();
        }
      } else {
        state.exprCustom = false;
        state.draftClauses = Array.isArray(snap.clauses) ? snap.clauses.slice() : [];
        state.draftExpr = defaultExpr(state.draftClauses);
      }
      commitDraftMirror();
      const root = typeof document !== 'undefined' ? document.getElementById('star-lens') : null;
      if (root) {
        refreshDraftViews(root);
        captureBaseline(root);
      }
    },
    getDraftExpr() { return state.draftExpr; },
    groupSelected,
    exprToolbarHtml,
    suggestOp,
    getExprOp() { return state.exprOp || ''; },
    _selectExprForTests(ids) {
      state.exprSel = {};
      (ids || []).forEach((id) => { if (id) state.exprSel[id] = true; });
      state.exprOp = suggestOp(selectedIds());
      state.exprNote = '';
    },
    _setExprOpForTests(op) {
      state.exprOp = op === 'any_of' ? 'any_of' : (op === 'all_of' ? 'all_of' : '');
    },
    _cancelExprSelForTests() {
      state.exprSel = {};
      state.exprOp = '';
      state.exprNote = '';
    },
    setGroupOp,
    removePath,
    removeById,
    refreshDraftViews,
    toggleEventRow,
    applyEventControl,
    selectedIds,
    stripEventDirection,
    sectionInterval,
    eventRowsHtml,
    setPersistEnabled(on) {
      state.skipPersist = !on;
      state.persistMuted = !on;
    },
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => StarLens.init());
  } else {
    StarLens.init();
  }
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StarLens;
}
