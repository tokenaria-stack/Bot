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
    entryId: '',
    popSearch: '',
    baseline: '',
    nameTouched: false,
    conditionsOpen: true,
    diagramOpen: false,
    editorCmp: '>=',
    editorBound: '',
    persistMuted: false,
    skipPersist: false,
    restoreNotice: '',
    infoPinned: false,
    hadWorkspace: false,
  };

  const CAT_HEIGHT_KEY = 'star-lens-cat-height';
  const WORKSPACE_KEY = 'star-lens-workspace-v1';
  const WORKSPACE_VER = 2;
  const CONDITIONS_TIP = 'All conditions must pass (AND).';
  let persistTimer = 0;

  let fetchSources = defaultSources;
  let fetchEval = defaultEval;
  let fetchSave = defaultSave;
  let fetchRename = defaultRename;
  let fetchEntries = defaultEntries;
  let fetchEntryUpdate = defaultEntryUpdate;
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
    return rows.filter(isCompareEligible);
  }

  function shortId(id) {
    const s = String(id || '');
    return s.length > 8 ? s.slice(0, 8) : s;
  }

  const FIELD_LABELS = {
    mfeAtr: 'MFE ATR', maeAtr: 'MAE ATR', mfePercent: 'MFE %', maePercent: 'MAE %',
    mfePrice: 'MFE price', maePrice: 'MAE price', entryPrice: 'Entry',
  };

  function fieldLabel(id) {
    return FIELD_LABELS[id] || String(id || '');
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
      return fieldLabel(c.field) + ' ' + c.cmp + ' ' + formatBoundLabel(c.bound);
    }
    if (c.kind === 'r' && c.level >= 1 && c.level <= 3) {
      return c.level + 'R ' + String(c.state || '').replace(/_/g, ' ');
    }
    if (c.kind === 'status' && c.status) return 'Status: ' + statusLabel(c.status);
    if (c.kind === 'side' && c.side) return 'Side: ' + c.side;
    if (c.kind === 'stop' && c.state) return 'Stop ' + String(c.state).replace(/_/g, ' ');
    if (c.kind === 'same_direction' && c.field) return 'Same direction ' + fieldLabel(c.field);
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
    return c.kind === 'continuous' && isOutcomeField(c.field);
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

  function scrapeFormOwned(root) {
    const out = [];
    if (!root) return out;
    FIELDS.forEach((item) => {
      const on = root.querySelector('[data-num="' + item.field + '"]');
      const cmp = root.querySelector('[data-cmp="' + item.field + '"]');
      const val = root.querySelector('[data-bound="' + item.field + '"]');
      if (!on || !on.checked) return;
      const n = Number(val && val.value);
      if (!Number.isFinite(n)) return;
      out.push({ kind: 'continuous', field: item.field, cmp: cmp ? cmp.value : '>=', bound: n });
    });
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

  function replaceFormOwnedInDraft(root) {
    const keep = state.draftClauses.filter((c) => !isFormOwnedClause(c));
    state.draftClauses = keep.concat(scrapeFormOwned(root));
    commitDraftMirror();
  }

  function commitDraftMirror() {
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
    return false;
  }

  function workspaceSnapshot(root) {
    const nameEl = root && root.querySelector('[data-save-name]');
    const cmp = root && root.querySelector('[data-coord-cmp]');
    const bound = root && root.querySelector('[data-coord-bound]');
    return {
      v: WORKSPACE_VER,
      source: state.source || 'all',
      entryId: state.entryId || '',
      draftClauses: state.draftClauses.filter(validClause).map((c) => Object.assign({}, c)),
      selectedField: state.selectedField || '',
      editorCmp: (cmp && cmp.value) || state.editorCmp || '>=',
      editorBound: (bound && bound.value != null) ? String(bound.value) : String(state.editorBound || ''),
      name: nameEl ? String(nameEl.value || '') : '',
      nameTouched: !!state.nameTouched,
      showStars: !!state.showStars,
      catalogOpen: Object.assign({}, state.catalogOpen),
      conditionsOpen: state.conditionsOpen !== false,
      diagramOpen: !!state.diagramOpen,
      mode: state.mode === 'compare' ? 'compare' : 'build',
      compareA: state.compareA || '',
      compareB: state.compareB || '',
      compareUserPicked: !!state.compareUserPicked,
      clauseHints: Object.assign({}, state.clauseHints),
    };
  }

  function persistWorkspace(root) {
    if (state.persistMuted || state.skipPersist) return;
    const box = storage();
    if (!box) return;
    try {
      box.setItem(WORKSPACE_KEY, JSON.stringify(workspaceSnapshot(root ||
        (typeof document !== 'undefined' ? document.getElementById('star-lens') : null))));
    } catch { /* preference only */ }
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
      const clauses = Array.isArray(doc.draftClauses) ? doc.draftClauses.filter(validClause) : [];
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
        selectedField: typeof doc.selectedField === 'string' ? doc.selectedField : '',
        editorCmp: doc.editorCmp === '>' || doc.editorCmp === '<' || doc.editorCmp === '<=' ? doc.editorCmp : '>=',
        editorBound: doc.editorBound == null ? '' : String(doc.editorBound),
        name: typeof doc.name === 'string' ? doc.name : '',
        nameTouched: !!doc.nameTouched,
        showStars: !!doc.showStars,
        catalogOpen: catalogOpen,
        conditionsOpen: doc.conditionsOpen !== false,
        diagramOpen: !!doc.diagramOpen,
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
    commitDraftMirror();
    state.selectedField = doc.selectedField || '';
    state.editorCmp = doc.editorCmp || '>=';
    state.editorBound = doc.editorBound || '';
    state.nameTouched = !!doc.nameTouched;
    state.showStars = !!doc.showStars;
    state.catalogOpen = Object.assign({}, doc.catalogOpen || {});
    state.conditionsOpen = doc.conditionsOpen !== false;
    state.diagramOpen = !!doc.diagramOpen;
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
    if (!clause || !clause.field) return;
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
        if (val) val.value = String(c.bound);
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

  function paintDraftList(root) {
    if (!root) return;
    const box = root.querySelector('[data-draft-list]');
    const count = root.querySelector('[data-draft-count]');
    if (count) count.textContent = String(state.draftClauses.length);
    if (!box) return;
    if (!state.draftClauses.length) {
      box.innerHTML = '<div class="star-lens-empty">No active conditions.</div>';
      return;
    }
    box.innerHTML = state.draftClauses.map((c, i) => {
      const lab = clauseLabel(c) || (c && c.kind ? String(c.kind) : 'clause');
      const id = c && c.field ? c.field : '';
      return '<button type="button" class="star-lens-draft-item" data-draft-open="' + i + '">' +
        '<span class="star-lens-draft-lab">' + escapeText(lab) +
        (id ? ' <code>' + escapeText(id) + '</code>' : '') + '</span></button>';
    }).join('');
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

  function lensSourceLabel(id) {
    if (id === 'all') return 'All Stars';
    const b = findBuiltin(id);
    return (b && b.name) || id;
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
  }

  function renderPicker(root) {
    if (!root) return;
    const trigger = root.querySelector('[data-pop-trigger]');
    const list = root.querySelector('[data-pop-list]');
    if (trigger) trigger.textContent = pickerLabel();
    syncPopSearchInput(root);
    if (!list) return;
    const q = popNameQuery();
    const builtins = (state.sourcesList || []).filter((p) => {
      if (!p || isSavedChild(p)) return false;
      return popNameMatches(p.name || p.id);
    });
    const saved = (state.entriesList || []).filter((e) => {
      if (!e || e.available === false) return false;
      return popNameMatches(e.name || 'Saved');
    });
    if (q && !builtins.length && !saved.length) {
      list.innerHTML = '<div class="star-lens-empty">No matching populations.</div>';
      syncUpdateButton(root);
      return;
    }
    let html = '';
    if (!q || builtins.length) {
      html += '<div class="star-lens-pop-group">Built-in</div>';
      builtins.forEach((p) => {
        const on = !state.entryId && p.id === state.source ? ' is-on' : '';
        html += '<button type="button" class="star-lens-pop-item' + on + '" data-pop-builtin="' +
          escapeText(p.id) + '">' + escapeText((p.name || p.id) + ' · ' + formatCount(p.count)) + '</button>';
      });
    }
    if (!q || saved.length) {
      html += '<div class="star-lens-pop-group">Saved</div>';
      if (!saved.length) {
        html += '<div class="star-lens-empty">No saved populations.</div>';
      }
      saved.forEach((e) => {
        const on = e.id === state.entryId ? ' is-on' : '';
        html += '<button type="button" class="star-lens-pop-item' + on + '" data-pop-entry="' +
          escapeText(e.id) + '">' + escapeText((e.name || 'Saved') + ' · ' + formatCount(e.count)) + '</button>';
      });
    }
    list.innerHTML = html;
    syncUpdateButton(root);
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
    state.sourcesMeta = { outcomeDigest: doc.outcomeDigest, holdoutAt: doc.holdoutAt };
    fillCompareSources(root, doc);
    renderPicker(root);
    syncNameField(root);
  }

  function fillCompareSources(root, doc) {
    if (!root) return;
    const rows = compareChoices(doc);
    const hidden = ((doc && doc.populations) || []).filter((p) => p && p.operation === 'lens' && !isCompareEligible(p));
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
    rememberHints(state.draftClauses);
    commitDraftMirror();
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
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

  function openDraftRow(root, index) {
    const c = state.draftClauses[index];
    if (!c || !c.field) return;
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
    commitDraftMirror();
    state.nameTouched = false;
    const nameEl = root && root.querySelector('[data-save-name]');
    if (nameEl) nameEl.value = '';
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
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
    const clauses = (ent.clauses || []).filter(validClause);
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
    rememberHints(state.draftClauses);
    commitDraftMirror();
    state.nameTouched = false;
    const nameEl = root && root.querySelector('[data-save-name]');
    if (nameEl) nameEl.value = String(ent.name || '');
    clearFormFilters(root);
    clearCoordinateStaging(root);
    syncFormControlsFromDraft(root);
    const firstField = clauses.find((c) => c && c.field);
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
        (child ? '' : ' data-role="father"') +
        (checked ? ' checked' : '') + '>' +
      '<button type="button" class="star-metric-name" data-coord-pick="' + Metric.escapeText(pick) + '">' +
        Metric.escapeText(name) + '</button>' +
      badge +
      '</div>';
  }

  function renderCatalog(root, entries) {
    const box = root && root.querySelector('[data-coord-list]');
    if (!box) return;
    const q = String((root.querySelector('[data-coord-search]') || {}).value || '').trim().toLowerCase();
    const searching = !!q;
    const sections = Metric.bundleCatalog(entries);
    let html = '';
    sections.forEach((sec) => {
      const bands = [];
      (sec.bands || []).forEach((b) => {
        const groups = (b.groups || []).filter((g) => groupHit(g, q));
        if (!groups.length) return;
        bands.push({ band: b.band, label: b.label, groups: groups });
      });
      if (!bands.length) return;
      const tfKey = 'tf:' + sec.title;
      const tfOpen = searching || catalogFoldOpen(tfKey, sec.title === '15m');
      html += '<details class="star-lens-tf" data-fold="' + escapeText(tfKey) + '"' + (tfOpen ? ' open' : '') + '>' +
        '<summary>' + escapeText(sec.displayTitle || sec.title) + '</summary>';
      bands.forEach((b) => {
        const bandKey = 'band:' + sec.title + ':' + b.band;
        const bandOpen = searching || catalogFoldOpen(bandKey, false);
        html += '<details class="star-lens-band" data-fold="' + escapeText(bandKey) + '"' +
          (bandOpen ? ' open' : '') + '>' +
          '<summary>' + escapeText(b.label) + '</summary>';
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
    const rows = pic && pic.hist && pic.hist.length ? pic.hist : null;
    if (!pic || !pic.rangeOk || !rows) {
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
    if (active && Number.isFinite(threshold) && pic.max > pic.min) {
      let x = ((threshold - pic.min) / (pic.max - pic.min)) * w;
      if (x < 0) x = 0;
      if (x > w) x = w;
      handle = '<line x1="' + x.toFixed(2) + '" x2="' + x.toFixed(2) + '" y1="0" y2="' + (h - 12) +
        '" stroke="#f0b429" stroke-width="1.5"></line>';
    }
    return '<svg class="star-lens-hist" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' +
      bars + handle +
      '<text x="0" y="' + h + '" fill="#787b86" font-size="9">' + formatBound(pic.min) + '</text>' +
      '<text x="' + w + '" y="' + h + '" fill="#787b86" font-size="9" text-anchor="end">' + formatBound(pic.max) + '</text>' +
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
    if (pop) pop.textContent = String(last.population);
    if (lens) lens.textContent = String(last.lensPass);
    if (view) view.textContent = state.showStars ? String(last.chartView) : 'hidden';
    const keep = last.population > 0 ? ((100 * last.lensPass) / last.population).toFixed(1) + '%' : '—';
    if (keepEl) keepEl.textContent = keep;
    if (disc) disc.textContent = String(last.discovery);
    if (hold) hold.textContent = String(last.holdout);
    paintDraftList(root);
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
        slide.min = String(pic.min);
        slide.max = String(pic.max);
        slide.step = String((pic.max - pic.min) / 200 || 0.01);
        if (!active) {
          slide.value = String(pic.min);
          boundEl.value = formatBound(pic.min);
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
    const compare = root.querySelector('[data-compare]');
    if (build) build.hidden = state.mode !== 'build';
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

  function bindLensInfo(root) {
    if (!root) return;
    const btn = root.querySelector('[data-lens-info]');
    const tip = lensInfoTip(root);
    if (!btn || !tip) return;
    btn.removeAttribute('title');
    btn.setAttribute('aria-label', CONDITIONS_TIP);
    btn.addEventListener('mouseenter', () => { showLensInfo(root, false); });
    btn.addEventListener('mouseleave', () => {
      if (!state.infoPinned) hideLensInfo(root);
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (state.infoPinned) hideLensInfo(root);
      else showLensInfo(root, true);
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('click', (e) => {
        if (!state.infoPinned) return;
        const t = e.target;
        if (btn.contains && (btn.contains(t) || (tip.contains && tip.contains(t)))) return;
        if (t === btn || t === tip) return;
        hideLensInfo(root);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hideLensInfo(root);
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
    const seq = ++state.seq;
    paintEvalPending(root);
    const body = await fetchEval({
      source: state.source,
      clauses: state.draftClauses,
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
    if (typeof StarResearch !== 'undefined' && typeof StarResearch.setWalk === 'function') {
      StarResearch.setWalk((body.pass || []).map((m) => m.index));
    }
    paint(root);
    if (typeof StarResearchOverlay !== 'undefined' && typeof StarResearchOverlay.refresh === 'function') {
      StarResearchOverlay.refresh();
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
        item.label + ' <span class="star-lens-off">off until checked</span></label>' +
        '<div class="star-lens-row star-lens-row--controls">' +
        '<select data-cmp="' + item.field + '"><option value=">=">&ge;</option><option value=">">&gt;</option>' +
        '<option value="<=">&le;</option><option value="<">&lt;</option></select>' +
        '<input data-bound="' + item.field + '" type="number" step="any" disabled>' +
        '</div>' +
        '<input data-slide="' + item.field + '" type="range" disabled>' +
        '<div data-hist="' + item.field + '"></div>' +
        '<div class="star-lens-meta" data-miss="' + item.field + '"></div></div>';
    });
    let eventHtml = '';
    EVENTS.forEach((item) => {
      const not = item.kind === 'stop' ? 'not_touched' : 'not_reached';
      eventHtml += '<div class="star-lens-field"><div class="star-lens-row"><b>' + item.name + '</b>' +
        ' <select data-event="' + item.name + '"><option value="">off</option>' +
        '<option value="' + (item.kind === 'stop' ? 'touched' : 'reached') + '">reached</option>' +
        '<option value="' + not + '">not on valid</option></select></div>' +
        '<div class="star-lens-rate" data-rate="' + item.name + '"></div></div>';
    });
    root.innerHTML =
      '<p class="star-lens-help">Lens is a temporary cut. Save keeps a named set. Show paints the current lens on the 15m chart. The chart stays empty until you turn Show on.</p>' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<button type="button" data-mode="build" class="is-on">Build</button>' +
      '<button type="button" data-mode="compare">Compare</button>' +
      '<button type="button" data-new-build>New</button>' +
      '</div>' +
      '<div data-build>' +
      '<div class="star-lens-counts">' +
      '<div>Population <b data-count-pop>—</b></div>' +
      '<div>Lens <b data-count-lens>—</b></div>' +
      '<div>Chart view <b data-count-view>—</b></div>' +
      '<div>Kept <b data-count-keep>—</b></div>' +
      '<div>Discovery <b data-count-disc>—</b></div>' +
      '<div>Holdout <b data-count-hold>—</b></div></div>' +
      '<label class="star-lens-row"><input type="checkbox" data-show> Show stars on chart</label>' +
      '<div class="star-lens-picker" data-pop-picker>' +
      '<button type="button" class="star-lens-pop-trigger" data-pop-trigger>All Stars</button>' +
      '<div class="star-lens-pop-menu" data-pop-menu hidden>' +
      '<input type="search" class="star-lens-pop-search" data-pop-search placeholder="Search" autocomplete="off">' +
      '<div data-pop-list></div></div>' +
      '<div class="star-lens-pop-ctx" data-pop-ctx hidden>' +
      '<button type="button" data-use-parent>Use as parent</button></div></div>' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<button type="button" data-aligned4>Aligned-4</button>' +
      '</div>' +
      '<p class="star-lens-help">Aligned-4: VWEMA slope has the Star\'s sign on 15m, 1h, 4h, and 1d. Save stores one child. It replaces the whole draft.</p>' +
      '<details class="star-lens-draft" data-conditions-fold open>' +
      '<summary class="star-lens-draft-sum"><span>All conditions · <span data-draft-count>0</span></span>' +
      '<button type="button" class="nav-info" data-lens-info aria-label="All conditions must pass (AND).">i</button></summary>' +
      '<div data-draft-list></div></details>' +
      '<div class="nav-tip-bubble star-lens-info-tip" data-lens-tip hidden></div>' +
      '<div class="star-lens-catalog">' +
      '<p class="star-lens-help">Research coordinates. Labels are not saved. The Field ID is.</p>' +
      '<input data-coord-search type="search" placeholder="Search coordinates">' +
      '<div class="star-lens-cat-wrap">' +
      '<div class="star-lens-cat-list" data-coord-list></div>' +
      '<div class="star-lens-cat-resize" data-coord-resize></div>' +
      '</div>' +
      '<div class="star-lens-field" data-coord-panel hidden>' +
      '<div class="star-lens-row"><b data-coord-label></b> <code data-coord-shown></code></div>' +
      '<div class="star-lens-meta" data-coord-meta></div>' +
      '<input type="hidden" data-coord-id value="">' +
      '<div class="star-lens-row star-lens-row--controls">' +
      '<select data-coord-cmp><option value=">=">&ge;</option><option value=">">&gt;</option>' +
      '<option value="<=">&le;</option><option value="<">&lt;</option></select>' +
      '<input data-coord-bound type="number" step="any" disabled>' +
      '</div>' +
      '<input data-slide="coord" type="range" disabled>' +
      '<div data-hist="coord"></div>' +
      '<div class="star-lens-meta" data-miss="coord"></div></div></div>' +
      '<details class="star-lens-diagram" data-diagram-settings>' +
      '<summary>Diagram settings</summary>' +
      fieldHtml +
      '</details>' +
      eventHtml +
      '<label class="star-lens-row">Side <select data-side><option value="">off</option>' +
      '<option value="up">up</option><option value="down">down</option></select></label>' +
      '<label class="star-lens-row">Status <select data-status><option value="">off</option>' +
      '<option value="survived">survived</option><option value="stop first">stop first</option>' +
      '<option value="unordered">unordered</option><option value="no reading">no reading</option>' +
      '<option value="SURVIVED_WINDOW">SURVIVED_WINDOW</option>' +
      '<option value="STOP_FIRST">STOP_FIRST</option>' +
      '<option value="UNORDERED_BAR">UNORDERED_BAR</option>' +
      '<option value="INCOMPLETE_WINDOW">INCOMPLETE_WINDOW</option></select></label>' +
      '<label class="star-lens-row star-lens-name-field">Name <input data-save-name type="text" maxlength="80"></label>' +
      '<div class="star-lens-row star-lens-row--controls star-lens-name-actions">' +
      '<button type="button" data-save>Save population</button>' +
      '<button type="button" data-update hidden>Update</button></div>' +
      '<p class="star-lens-help" data-restore-note></p>' +
      '<p class="star-lens-help" data-save-note>Save does not paint. It stores this lens as a child you can open later.</p>' +
      '</div>' +
      '<div data-compare hidden>' +
      '<p class="star-lens-help">Compare two saved Star populations. This does not change BUILD filters or the chart.</p>' +
      '<label class="star-lens-row">A <select data-compare-a></select></label>' +
      '<label class="star-lens-row">B <select data-compare-b></select></label>' +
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
    bindLensInfo(root);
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
    const neu = root.querySelector('[data-new-build]');
    if (neu) neu.addEventListener('click', () => { newBuild(root); });
    root.addEventListener('click', (ev) => {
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
      const trigger = ev.target && ev.target.closest ? ev.target.closest('[data-pop-trigger]') : null;
      if (trigger) {
        const menu = root.querySelector('[data-pop-menu]');
        if (menu) {
          if (menu.hidden) {
            menu.hidden = false;
            hidePopCtx(root);
            focusPopSearch(root);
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
      replaceFormOwnedInDraft(root);
      evaluate();
    });
    root.addEventListener('input', (ev) => {
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-save-name') != null) {
        state.nameTouched = true;
        persistSoon(root);
        return;
      }
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-coord-search') != null) return;
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-pop-search') != null) {
        state.popSearch = ev.target.value;
        renderPicker(root);
        return;
      }
      const slide = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-slide');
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
      const row = ev.target && ev.target.closest ? ev.target.closest('[data-pop-entry]') : null;
      if (!row) return;
      ev.preventDefault();
      const ctx = root.querySelector('[data-pop-ctx]');
      if (!ctx) return;
      ctx.hidden = false;
      ctx.setAttribute('data-ctx-entry', row.getAttribute('data-pop-entry') || '');
      ctx.style.position = 'fixed';
      ctx.style.left = ev.clientX + 'px';
      ctx.style.top = ev.clientY + 'px';
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const menu = root.querySelector('[data-pop-menu]');
        if (menu && !menu.hidden) {
          if (popNameQuery()) {
            clearPopSearch(root);
            renderPicker(root);
            focusPopSearch(root);
          } else {
            hidePopMenu(root);
          }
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
      source: state.source, clauses: state.draftClauses, name: name, anyway: !!anyway,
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
    state.entryId = '';
    state.popSearch = '';
    state.baseline = '';
    state.nameTouched = false;
    state.conditionsOpen = true;
    state.diagramOpen = false;
    state.editorCmp = '>=';
    state.editorBound = '';
    state.persistMuted = true;
    state.skipPersist = true;
    state.restoreNotice = '';
    state.infoPinned = false;
    state.hadWorkspace = false;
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
    savePopulation,
    updateEntry,
    isDirty,
    getEntryId() { return state.entryId; },
    fieldDraftCount,
    applyFormControlsToDraft: replaceFormOwnedInDraft,
    getSelectedField() { return state.selectedField; },
    getDraftClauses() { return state.draftClauses.slice(); },
    setDraftClauses(rows) {
      state.draftClauses = Array.isArray(rows) ? rows.slice() : [];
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
    WORKSPACE_KEY,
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
    filterCatalog,
    setShowStars(on) { state.showStars = !!on; },
    getShowStars() { return !!state.showStars; },
    _resetForTests,
    _setLastForTests,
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
