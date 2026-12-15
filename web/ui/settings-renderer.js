/**
 * SettingsRenderer — DDR manifest → visibility toggles (Great Purge Stage 4).
 * No hardcoded line ids: checkboxes are generated from component.configurable.
 */
const SettingsRenderer = (() => {
  const PREFS_LIVE_KEY = (typeof WOZDUH_PREFS_LIVE_KEY !== 'undefined')
    ? WOZDUH_PREFS_LIVE_KEY
    : 'wozduh_visibility_prefs_live';
  const PREFS_LEGACY_KEY = (typeof WOZDUH_PREFS_KEY !== 'undefined')
    ? WOZDUH_PREFS_KEY
    : 'wozduh_visibility_prefs';
  const DEFAULT_KEY = 'wozduh_visibility_prefs_default_v1';

  function parseRenderOpts(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  /** @returns {object[]} configurable Wozduh scalar lines from UIManifest.panes */
  function collectConfigurable(manifest) {
    const panes = manifest?.panes;
    if (!panes || typeof panes !== 'object') return [];
    const out = [];
    for (const comps of Object.values(panes)) {
      if (!Array.isArray(comps)) continue;
      for (const c of comps) {
        if (!c || c.configurable !== true) continue;
        if (String(c.hostId || '') !== 'wozduh') continue;
        if (String(c.kind || 'line').toLowerCase() === 'marker') continue;
        if (String(c.kind || '').toLowerCase() === 'plot') continue;
        if (String(c.kind || '').toLowerCase() === 'crossover') continue;
        if (c.dataMode === 'annotations') continue;
        if (!c.id) continue;
        out.push(c);
      }
    }
    return out;
  }

  function defaultVisibleFor(component) {
    const opts = parseRenderOpts(component.renderOptions);
    if (typeof opts.defaultVisible === 'boolean') return opts.defaultVisible;
    return true;
  }

  function labelFor(component) {
    const opts = parseRenderOpts(component.renderOptions);
    const title = opts.title != null ? String(opts.title).trim() : '';
    return title || component.id;
  }

  function loadPrefsMap(explicitKey) {
    try {
      const key = explicitKey || PREFS_LIVE_KEY;
      const raw = localStorage.getItem(key)
        || (key === PREFS_LIVE_KEY ? localStorage.getItem(PREFS_LEGACY_KEY) : null);
      if (!raw) return {};
      const prefs = JSON.parse(raw);
      return prefs && typeof prefs === 'object' ? prefs : {};
    } catch {
      return {};
    }
  }

  /**
   * One-shot remap of legacy Falcon keys and retired Wozduh plot IDs onto
   * canonical component.id keys. Old IDs are not kept as runtime aliases.
   */
  function migrateLegacyPrefs(prefs, components) {
    const next = { ...prefs };
    const remap = (oldId, newId) => {
      if (oldId === newId) return;
      if (typeof next[newId] !== 'boolean' && typeof prefs[oldId] === 'boolean') {
        next[newId] = prefs[oldId];
      }
      delete next[oldId];
    };
    remap('woz_fast', 'woz_vol_rsi_ema12');
    remap('woz_slow', 'woz_vol_rsi_ema5');
    remap('woz_rsi_price', 'woz_rsi_close');
    remap('woz_ema_rsi', 'woz_rsi_close_ema7');
    remap('woz_rsi_rsi', 'woz_rsi_rsi_close');
    remap('woz_macd_rsi', 'woz_macd_rsi_close');
    remap('woz_rsi_hl2_vol', 'woz_rsi_hl2_vwema');
    remap('woz_vol_chan', 'woz_vol_rsi_ema5_chan');
    remap('woz_price_chan', 'woz_rsi_close_chan');
    // Legacy Falcon single toggle for both volume-RSI EMA lines.
    if (typeof prefs.rsiVol === 'boolean') {
      if (typeof next.woz_vol_rsi_ema12 !== 'boolean') next.woz_vol_rsi_ema12 = prefs.rsiVol;
      if (typeof next.woz_vol_rsi_ema5 !== 'boolean') next.woz_vol_rsi_ema5 = prefs.rsiVol;
    }
    const legacyToId = {
      rsiPrice: 'woz_rsi_close',
      emaRsi: 'woz_rsi_close_ema7',
      rsiRsi: 'woz_rsi_rsi_close',
      rsiHl2: 'woz_rsi_hl2',
      macdRsi: 'woz_macd_rsi_close',
      rsiAd: 'woz_rsi_ad',
      rsiHl2Vol: 'woz_rsi_hl2_vwema',
      priceChan: 'woz_rsi_close_chan',
    };
    for (const [legacy, id] of Object.entries(legacyToId)) {
      if (typeof prefs[legacy] === 'boolean' && typeof next[id] !== 'boolean') {
        next[id] = prefs[legacy];
      }
    }
    const collapse = (newId, oldIds) => {
      if (typeof next[newId] === 'boolean') return;
      const flags = oldIds.map((id) => prefs[id]).filter((v) => typeof v === 'boolean');
      if (!flags.length) return;
      next[newId] = flags.some(Boolean);
    };
    collapse('woz_vol_rsi_ema5_chan', [
      'woz_vol_rsi_ema5_chan_mid', 'woz_vol_rsi_ema5_chan_up', 'woz_vol_rsi_ema5_chan_dn',
      'woz_vol_chan_mid', 'woz_vol_chan_up', 'woz_vol_chan_dn',
    ]);
    collapse('woz_rsi_close_chan', [
      'woz_rsi_close_chan_mid', 'woz_rsi_close_chan_up', 'woz_rsi_close_chan_dn',
      'woz_price_chan_mid', 'woz_price_chan_up', 'woz_price_chan_dn',
    ]);
    for (const c of components) {
      if (typeof next[c.id] !== 'boolean') {
        next[c.id] = defaultVisibleFor(c);
      }
    }
    return next;
  }

  function savePrefsMap(prefs, explicitKey) {
    try {
      localStorage.setItem(explicitKey || PREFS_LIVE_KEY, JSON.stringify(prefs));
    } catch {
      /* quota / private mode */
    }
  }

  function copyPrefs(prefs) {
    if (!prefs || typeof prefs !== 'object') return {};
    try { return JSON.parse(JSON.stringify(prefs)); } catch { return { ...prefs }; }
  }

  function slotPrefsKey(slotId) {
    if (!slotId || slotId === 'live' || slotId === 'primary') return PREFS_LIVE_KEY;
    return `${PREFS_LIVE_KEY}_${slotId}`;
  }

  function hasPrefsKey(key) {
    try {
      if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return false;
      return localStorage.getItem(key) != null;
    } catch {
      return false;
    }
  }

  function loadDefault() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(DEFAULT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      return copyPrefs(parsed);
    } catch {
      return null;
    }
  }

  function saveDefault(prefs) {
    const next = copyPrefs(prefs);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(DEFAULT_KEY, JSON.stringify(next));
    } catch {
      /* quota / private mode */
    }
    return loadDefault() || next;
  }

  function seedFromDefault(slotId, components) {
    const key = slotPrefsKey(slotId);
    if (hasPrefsKey(key)) return migrateLegacyPrefs(loadPrefsMap(key), components);
    const saved = loadDefault();
    const prefs = migrateLegacyPrefs(saved ? copyPrefs(saved) : loadPrefsMap(key), components);
    savePrefsMap(prefs, key);
    return prefs;
  }

  function menuOwnsCrossover(menu) {
    const live = (typeof window !== 'undefined') ? window.DDRFactory : null;
    return !menu || !menu._ddrFactory || menu._ddrFactory === live;
  }

  function isChecked(prefs, component) {
    if (typeof prefs[component.id] === 'boolean') return prefs[component.id];
    return defaultVisibleFor(component);
  }

  const MUTE_SNAP_KEY = 'wozduh_family_mute_snap_v1';
  const FAMILY_MEMBERS = {
    woz_vol_rsi_ema5_chan: [
      'woz_vol_rsi_ema5_chan',
      'woz_vol_rsi_ema5',
      'woz_vol_rsi_ema12',
      'woz_rsi_hl2_vwema',
    ],
    woz_rsi_close_chan: [
      'woz_rsi_close_chan',
      'woz_rsi_close',
      'woz_rsi_close_ema7',
      'woz_rsi_ad',
      'woz_rsi_hl2',
      'woz_rsi_rsi_close',
      'woz_macd_rsi_close',
    ],
  };

  function familyMemberIds(channelId) {
    return FAMILY_MEMBERS[channelId] || [];
  }

  function menuOrderIds() {
    return [
      ...familyMemberIds('woz_rsi_close_chan'),
      ...familyMemberIds('woz_vol_rsi_ema5_chan'),
    ];
  }

  function orderMenuComponents(components) {
    const list = Array.isArray(components) ? components : [];
    const byId = new Map(list.map((c) => [c.id, c]));
    const seen = new Set();
    const out = [];
    for (const id of menuOrderIds()) {
      const c = byId.get(id);
      if (!c || seen.has(id)) continue;
      seen.add(id);
      out.push(c);
    }
    for (const c of list) {
      if (!c || seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
    }
    return out;
  }

  function loadMuteSnap(explicitKey) {
    try {
      const raw = localStorage.getItem(explicitKey || MUTE_SNAP_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveMuteSnap(map, explicitKey) {
    try {
      const sparse = {};
      if (map && typeof map === 'object') {
        for (const [familyId, row] of Object.entries(map)) {
          if (!FAMILY_MEMBERS[familyId] || !row || typeof row !== 'object') continue;
          const cleaned = {};
          for (const id of FAMILY_MEMBERS[familyId]) {
            if (typeof row[id] === 'boolean') cleaned[id] = row[id];
          }
          if (Object.keys(cleaned).length) sparse[familyId] = cleaned;
        }
      }
      const key = explicitKey || MUTE_SNAP_KEY;
      if (!Object.keys(sparse).length) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(sparse));
    } catch {
      /* quota / private mode */
    }
  }

  function familyHasVisibleMember(channelId, components, prefs) {
    const want = new Set(familyMemberIds(channelId));
    if (!want.size) return false;
    for (const c of components) {
      if (!want.has(c.id)) continue;
      if (isChecked(prefs, c)) return true;
    }
    return false;
  }

  function applyFamilyVisibility(components, prefs, memberIds, factoryOverride) {
    const factory = factoryOverride || ddrFactory();
    if (!factory?.cutoverActive || typeof factory.setSeriesVisible !== 'function') return;
    const want = new Set(memberIds);
    if (typeof factory.beginVisibilityBatch === 'function') factory.beginVisibilityBatch();
    try {
      for (const c of components) {
        if (!want.has(c.id)) continue;
        factory.setSeriesVisible(c.id, isChecked(prefs, c));
      }
    } finally {
      if (typeof factory.endVisibilityBatch === 'function') factory.endVisibilityBatch();
    }
  }

  function toggleFamilyEye(channelId, components, prefs, menu) {
    const ids = familyMemberIds(channelId);
    if (!ids.length) return prefs;
    const prefsKey = (menu && menu._prefsKey) || PREFS_LIVE_KEY;
    const muteKey = (menu && menu._muteKey) || MUTE_SNAP_KEY;
    const factory = (menu && menu._ddrFactory) || ddrFactory();
    const byId = new Map(components.map((c) => [c.id, c]));
    const members = ids.map((id) => byId.get(id)).filter(Boolean);
    const next = { ...prefs };
    if (familyHasVisibleMember(channelId, members, next)) {
      const snap = loadMuteSnap(muteKey);
      const row = {};
      for (const c of members) row[c.id] = isChecked(next, c);
      snap[channelId] = row;
      saveMuteSnap(snap, muteKey);
      for (const c of members) next[c.id] = false;
    } else {
      const snap = loadMuteSnap(muteKey);
      const row = snap[channelId];
      if (row && typeof row === 'object') {
        for (const c of members) {
          next[c.id] = typeof row[c.id] === 'boolean' ? row[c.id] : defaultVisibleFor(c);
        }
        delete snap[channelId];
        saveMuteSnap(snap, muteKey);
      } else {
        for (const c of members) next[c.id] = defaultVisibleFor(c);
      }
    }
    savePrefsMap(next, prefsKey);
    applyFamilyVisibility(components, next, ids, factory);
    return next;
  }

  function syncMenuVisibility(root, components, prefs) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const byId = new Map(components.map((c) => [c.id, c]));
    const boxes = root.querySelectorAll('.wozduh-chk');
    for (const input of boxes) {
      const c = byId.get(input.dataset && input.dataset.componentId);
      if (!c) continue;
      input.checked = isChecked(prefs, c);
    }
    const eyes = root.querySelectorAll('.wozduh-family-eye');
    for (const btn of eyes) {
      const familyId = btn.dataset && btn.dataset.familyId;
      const open = familyHasVisibleMember(familyId, components, prefs);
      btn.className = open ? 'wozduh-family-eye' : 'wozduh-family-eye is-closed';
      btn.title = open ? 'Hide this visual family' : 'Show this visual family';
      btn.setAttribute?.('aria-label', btn.title);
    }
  }

  const WozduhColorPrefsApi = (typeof WozduhColorPrefs !== 'undefined')
    ? WozduhColorPrefs
    : (typeof require === 'function'
      ? (() => { try { return require('../wozduh-color-prefs.js'); } catch { return null; } })()
      : null);
  const WozduhCrossoverPrefsApi = (typeof WozduhCrossoverPrefs !== 'undefined')
    ? WozduhCrossoverPrefs
    : (typeof require === 'function'
      ? (() => { try { return require('../wozduh-crossover-prefs.js'); } catch { return null; } })()
      : null);

  function ddrFactory() {
    return (typeof window !== 'undefined') ? window.DDRFactory : null;
  }

  function componentKind(component) {
    return String(component.kind || 'line').toLowerCase();
  }

  function factoryColorsFor(component) {
    if (!WozduhColorPrefsApi) return {};
    return WozduhColorPrefsApi.factoryColorFields(
      componentKind(component),
      parseRenderOpts(component.renderOptions),
    );
  }

  function pickerHex(component, field) {
    if (!WozduhColorPrefsApi) return '#000000';
    const hex = WozduhColorPrefsApi.pickerHexFor(
      componentKind(component),
      factoryColorsFor(component),
      WozduhColorPrefsApi.overrideFor(component.id),
      field,
    );
    return hex ? hex.toLowerCase() : '#000000';
  }

  function refreshColorInputs(root, components) {
    if (!root || !Array.isArray(components)) return;
    const byId = new Map(components.map((c) => [c.id, c]));
    const inputs = typeof root.querySelectorAll === 'function'
      ? root.querySelectorAll('input[type="color"]')
      : [];
    for (const input of inputs) {
      const id = input.dataset && input.dataset.componentId;
      const field = input.dataset && input.dataset.field;
      const c = byId.get(id);
      if (!c || !field) continue;
      input.value = pickerHex(c, field);
    }
  }

  function paintColor(component, field, hex, factoryOverride) {
    const factory = factoryOverride || ddrFactory();
    if (!factory || typeof factory.setWozduhColor !== 'function') return;
    factory.setWozduhColor(component.id, field, hex);
  }

  let lastMenu = null;
  let lastComponents = [];

  function bindVisibilityCheckbox(input, component) {
    input.addEventListener('change', () => {
      const menu = input.closest && input.closest('.indicator-settings-menu');
      const key = (menu && menu._prefsKey) || PREFS_LIVE_KEY;
      const map = loadPrefsMap(key);
      map[component.id] = input.checked;
      savePrefsMap(map, key);
      const factory = (menu && menu._ddrFactory) || ddrFactory();
      if (factory?.cutoverActive && typeof factory.setSeriesVisible === 'function') {
        factory.setSeriesVisible(component.id, input.checked);
      }
      syncMenuVisibility(menu || lastMenu, lastComponents, map);
    });
  }

  function visibilityCheckbox(component, prefs) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'wozduh-chk';
    input.dataset.componentId = component.id;
    input.checked = isChecked(prefs, component);
    bindVisibilityCheckbox(input, component);
    return input;
  }

  function nameSpan(c) {
    const text = document.createElement('span');
    text.className = c.id === 'woz_vol_rsi_ema5'
      ? 'wozduh-style-label wozduh-pane-owner-label'
      : 'wozduh-style-label';
    text.textContent = labelFor(c);
    return text;
  }

  function appendLineRow(parent, component, prefs) {
    const name = labelFor(component);
    const row = document.createElement('div');
    row.className = 'wozduh-component-row';
    row.dataset.componentId = component.id;
    const vis = document.createElement('label');
    vis.className = 'wozduh-vis';
    vis.appendChild(visibilityCheckbox(component, prefs));
    vis.appendChild(nameSpan(component));
    row.appendChild(vis);
    row.appendChild(colorInput(component, 'color', `${name} color`));
    row.appendChild(defaultButton('Default', `Default ${name} color`, () => {
      const menu = row.closest && row.closest('.indicator-settings-menu');
      const factory = (menu && menu._ddrFactory) || ddrFactory();
      if (factory && typeof factory.resetWozduhColor === 'function') {
        factory.resetWozduhColor(component.id, 'color');
      }
      const input = row.querySelector?.('input[type="color"]')
        || [...(row.children || [])].find((c) => c.type === 'color');
      if (input) input.value = pickerHex(component, 'color');
    }));
    parent.appendChild(row);
  }

  function appendChannelGroup(menu, component, prefs, components) {
    const name = labelFor(component);
    const wrap = document.createElement('div');
    wrap.className = 'wozduh-style-channel';
    wrap.dataset.componentId = component.id;
    const header = document.createElement('div');
    header.className = 'wozduh-component-row wozduh-component-row--channel-header';

    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = familyHasVisibleMember(component.id, components, prefs)
      ? 'wozduh-family-eye'
      : 'wozduh-family-eye is-closed';
    eye.textContent = '👁';
    eye.dataset.familyId = component.id;
    eye.title = familyHasVisibleMember(component.id, components, prefs)
      ? 'Hide this visual family'
      : 'Show this visual family';
    eye.setAttribute?.('aria-label', eye.title);
    eye.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = toggleFamilyEye(component.id, components, loadPrefsMap(menu && menu._prefsKey), menu);
      syncMenuVisibility(menu, components, next);
    });
    header.appendChild(eye);

    const vis = document.createElement('label');
    vis.className = 'wozduh-vis';
    vis.appendChild(visibilityCheckbox(component, prefs));
    vis.appendChild(nameSpan(component));
    header.appendChild(vis);

    const gear = document.createElement('button');
    gear.type = 'button';
    gear.className = 'wozduh-chan-gear';
    gear.textContent = '⚙';
    gear.title = `${name} channel colors`;
    gear.setAttribute?.('aria-label', `${name} channel colors`);
    header.appendChild(gear);

    header.appendChild(defaultButton('Default', `Default ${name} colors`, () => {
      const factory = (menu && menu._ddrFactory) || ddrFactory();
      if (factory && typeof factory.resetWozduhComponentColors === 'function') {
        factory.resetWozduhComponentColors(component.id);
      }
      refreshColorInputs(wrap, [component]);
    }));
    wrap.appendChild(header);

    const panel = document.createElement('div');
    panel.className = 'wozduh-chan-panel';
    panel.hidden = true;
    const factory = factoryColorsFor(component);
    const fields = [
      ['boundColor', 'Boundary'],
      ['upperColor', 'Upper'],
      ['upperFillColor', 'Upper fill'],
      ['midColor', 'Middle'],
      ['lowerFillColor', 'Lower fill'],
      ['lowerColor', 'Lower'],
      ['fillColor', 'Fill'],
    ];
    for (const [field, fieldLabel] of fields) {
      if (WozduhColorPrefsApi && typeof WozduhColorPrefsApi.hasFactoryColor === 'function') {
        if (!WozduhColorPrefsApi.hasFactoryColor(factory, field)) continue;
      } else if (!factory[field]) {
        continue;
      }
      const row = document.createElement('div');
      row.className = 'wozduh-style-row wozduh-style-row--nested';
      const text = document.createElement('span');
      text.className = 'wozduh-style-label';
      text.textContent = fieldLabel;
      row.appendChild(text);
      row.appendChild(colorInput(component, field, `${name} ${fieldLabel.toLowerCase()} color`));
      panel.appendChild(row);
    }
    gear.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      gear.classList.toggle('is-open', !panel.hidden);
    });
    wrap.appendChild(panel);
    menu.appendChild(wrap);
    return wrap;
  }

  function defaultButton(label, title, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wozduh-style-default';
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  function colorInput(component, field, accessibleName) {
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'wozduh-style-color';
    input.dataset.componentId = component.id;
    input.dataset.field = field;
    input.value = pickerHex(component, field);
    input.title = accessibleName;
    input.setAttribute?.('aria-label', accessibleName);
    input.addEventListener('input', () => {
      const menu = input.closest && input.closest('.indicator-settings-menu');
      paintColor(component, field, input.value, menu && menu._ddrFactory);
    });
    return input;
  }

  function notifyCrossoverPaint() {
    if (typeof WozduhCrossovers !== 'undefined' && typeof WozduhCrossovers.requestPaint === 'function') {
      WozduhCrossovers.requestPaint();
    }
  }

  function noteCrossoverDemand() {
    const factory = ddrFactory();
    if (factory && typeof factory.noteCrossoverDemand === 'function') {
      factory.noteCrossoverDemand();
    } else {
      notifyCrossoverPaint();
    }
  }

  function crossoverColorInput(pairId, field, value, accessibleName) {
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'wozduh-style-color';
    input.dataset.crossoverId = pairId;
    input.dataset.field = field;
    input.value = String(value || '#000000').toLowerCase();
    input.title = accessibleName;
    input.setAttribute?.('aria-label', accessibleName);
    input.addEventListener('input', () => {
      if (!WozduhCrossoverPrefsApi) return;
      WozduhCrossoverPrefsApi.patch(pairId, { [field]: input.value });
      notifyCrossoverPaint();
    });
    return input;
  }

  function appendCrossoverSection(menu) {
    if (!WozduhCrossoverPrefsApi || typeof WozduhCrossoverPrefsApi.allResolved !== 'function') return;
    const heading = document.createElement('div');
    heading.className = 'wozduh-style-label wozduh-xover-heading';
    heading.textContent = 'Crossovers';
    menu.appendChild(heading);
    for (const row of WozduhCrossoverPrefsApi.allResolved()) {
      const wrap = document.createElement('div');
      wrap.className = 'wozduh-xover-block';
      wrap.dataset.crossoverId = row.id;
      const compact = document.createElement('div');
      compact.className = 'wozduh-component-row';
      const vis = document.createElement('label');
      vis.className = 'wozduh-xover-vis';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'wozduh-xover-chk';
      chk.checked = row.visible === true;
      chk.addEventListener('change', () => {
        WozduhCrossoverPrefsApi.patch(row.id, { visible: chk.checked });
        noteCrossoverDemand();
        notifyCrossoverPaint();
      });
      const name = document.createElement('span');
      name.className = 'wozduh-style-label';
      name.textContent = row.title;
      vis.appendChild(chk);
      vis.appendChild(name);
      compact.appendChild(vis);
      const gear = document.createElement('button');
      gear.type = 'button';
      gear.className = 'wozduh-xover-gear';
      gear.textContent = '⚙';
      gear.title = `${row.title} dot settings`;
      gear.setAttribute?.('aria-label', `${row.title} dot settings`);
      compact.appendChild(gear);
      compact.appendChild(crossoverColorInput(row.id, 'upFill', row.upFill, `${row.title} up color`));
      compact.appendChild(crossoverColorInput(row.id, 'downFill', row.downFill, `${row.title} down color`));
      wrap.appendChild(compact);

      const panel = document.createElement('div');
      panel.className = 'wozduh-xover-panel';
      panel.hidden = true;

      function nestedRow(label, control) {
        const r = document.createElement('div');
        r.className = 'wozduh-style-row wozduh-style-row--nested';
        const text = document.createElement('span');
        text.className = 'wozduh-style-label';
        text.textContent = label;
        r.appendChild(text);
        r.appendChild(control);
        panel.appendChild(r);
      }

      const size = document.createElement('input');
      size.type = 'number';
      size.className = 'wozduh-xover-num';
      size.min = '2';
      size.max = '32';
      size.step = '1';
      size.value = String(row.size);
      size.addEventListener('change', () => {
        WozduhCrossoverPrefsApi.patch(row.id, { size: Number(size.value) });
        notifyCrossoverPaint();
      });
      nestedRow('Size', size);

      const shape = document.createElement('select');
      shape.className = 'wozduh-xover-shape';
      for (const s of WozduhCrossoverPrefsApi.SHAPES) {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s === 'star4' ? 'Four-pointed star' : s[0].toUpperCase() + s.slice(1);
        if (s === row.shape) opt.selected = true;
        shape.appendChild(opt);
      }
      shape.addEventListener('change', () => {
        WozduhCrossoverPrefsApi.patch(row.id, { shape: shape.value });
        notifyCrossoverPaint();
      });
      nestedRow('Shape', shape);

      nestedRow('Outline color', crossoverColorInput(row.id, 'outlineColor', row.outlineColor, `${row.title} outline color`));

      const ow = document.createElement('input');
      ow.type = 'number';
      ow.className = 'wozduh-xover-num';
      ow.min = '0';
      ow.max = '8';
      ow.step = '0.5';
      ow.value = String(row.outlineWidth);
      ow.addEventListener('change', () => {
        WozduhCrossoverPrefsApi.patch(row.id, { outlineWidth: Number(ow.value) });
        notifyCrossoverPaint();
      });
      nestedRow('Outline width', ow);

      const os = document.createElement('select');
      os.className = 'wozduh-xover-outline';
      for (const s of WozduhCrossoverPrefsApi.OUTLINE_STYLES) {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s[0].toUpperCase() + s.slice(1);
        if (s === row.outlineStyle) opt.selected = true;
        os.appendChild(opt);
      }
      os.addEventListener('change', () => {
        WozduhCrossoverPrefsApi.patch(row.id, { outlineStyle: os.value });
        notifyCrossoverPaint();
      });
      nestedRow('Outline style', os);

      gear.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        panel.hidden = !panel.hidden;
        gear.classList.toggle('is-open', !panel.hidden);
      });

      wrap.appendChild(panel);
      menu.appendChild(wrap);
    }
  }

  function applyVisibility(components, prefs, factoryOverride) {
    const factory = factoryOverride || ((typeof window !== 'undefined') ? window.DDRFactory : null);
    if (!factory?.cutoverActive || typeof factory.setSeriesVisible !== 'function') return;
    if (typeof factory.beginVisibilityBatch === 'function') factory.beginVisibilityBatch();
    try {
      for (const c of components) {
        factory.setSeriesVisible(c.id, isChecked(prefs, c));
      }
    } finally {
      if (typeof factory.endVisibilityBatch === 'function') factory.endVisibilityBatch();
    }
  }

  function rebuildMenu(menu, components, prefs) {
    if (!menu) return;
    lastMenu = menu;
    lastComponents = Array.isArray(components) ? components : [];
    menu.replaceChildren();

    const handle = document.createElement('div');
    handle.className = 'indicator-settings-menu__drag-handle';
    handle.title = 'Drag to move';
    handle.textContent = '⋮⋮⋮ Woz Settings';
    menu.appendChild(handle);

    let familyHost = null;
    let familyMemberSet = new Set();
    for (const c of orderMenuComponents(components)) {
      if (componentKind(c) === 'channel') {
        familyHost = appendChannelGroup(menu, c, prefs, components);
        familyMemberSet = new Set(familyMemberIds(c.id));
        continue;
      }
      const parent = familyHost && familyMemberSet.has(c.id) ? familyHost : menu;
      appendLineRow(parent, c, prefs);
    }

    if (!menu._ddrFactory || menu._ddrFactory === (typeof window !== 'undefined' ? window.DDRFactory : null)) {
      appendCrossoverSection(menu);
    }

    const allBtn = defaultButton('Default all colors', 'Default all Wozduh colors', () => {
      const factory = (menu && menu._ddrFactory) || ddrFactory();
      if (factory && typeof factory.resetAllWozduhColors === 'function') {
        factory.resetAllWozduhColors();
      }
      refreshColorInputs(menu, components);
    });
    allBtn.className = 'wozduh-style-default wozduh-style-default-all';
    menu.appendChild(allBtn);

    const foot = document.createElement('div');
    foot.className = 'wozduh-defaults-foot';
    const saveDef = document.createElement('button');
    saveDef.type = 'button';
    saveDef.setAttribute('data-wozduh-save-default', '');
    saveDef.textContent = 'Save as default';
    const applyDef = document.createElement('button');
    applyDef.type = 'button';
    applyDef.setAttribute('data-wozduh-default', '');
    applyDef.textContent = 'Default';
    applyDef.disabled = !loadDefault();
    saveDef.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = (menu && menu._prefsKey) || PREFS_LIVE_KEY;
      saveDefault(loadPrefsMap(key));
      if (menuOwnsCrossover(menu) && WozduhCrossoverPrefsApi && typeof WozduhCrossoverPrefsApi.saveDefault === 'function') {
        WozduhCrossoverPrefsApi.saveDefault();
      }
      applyDef.disabled = !loadDefault();
    });
    applyDef.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const saved = loadDefault();
      if (!saved) return;
      const key = (menu && menu._prefsKey) || PREFS_LIVE_KEY;
      const next = copyPrefs(saved);
      savePrefsMap(next, key);
      syncMenuVisibility(menu, components, next);
      applyVisibility(components, next, (menu && menu._ddrFactory) || ddrFactory());
      if (menuOwnsCrossover(menu) && WozduhCrossoverPrefsApi && typeof WozduhCrossoverPrefsApi.applyDefault === 'function') {
        WozduhCrossoverPrefsApi.applyDefault();
        noteCrossoverDemand();
        notifyCrossoverPaint();
        rebuildMenu(menu, components, next);
      }
    });
    foot.appendChild(saveDef);
    foot.appendChild(applyDef);
    menu.appendChild(foot);

    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'risk-save-btn';
    ok.textContent = 'Ok';
    ok.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      menu.hidden = true;
    });
    menu.appendChild(ok);

    menu._dragBound = false;
    if (typeof FloatingMenu !== 'undefined') {
      FloatingMenu.initDrag(menu);
    } else if (typeof initFloatingMenuDrag === 'function') {
      initFloatingMenuDrag(menu);
    }
  }

  function mountFromManifest(manifest) {
    const components = collectConfigurable(manifest);
    if (!components.length) return;
    let prefs = migrateLegacyPrefs(loadPrefsMap(), components);
    savePrefsMap(prefs);
    document.querySelectorAll('#osc-wrap .wozduh-settings-menu').forEach((menu) => {
      rebuildMenu(menu, components, prefs);
    });
    applyVisibility(components, prefs);
  }

  function mountSlotFromManifest(slotId) {
    const factory = (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.ddrFactory === 'function')
      ? ChartAdapter.ddrFactory(slotId)
      : null;
    const manifest = (factory && factory.manifest)
      || ((typeof window !== 'undefined') ? window.DDRFactory?.manifest : null);
    const components = collectConfigurable(manifest);
    if (!components.length || !slotId) return;
    const prefsKey = `${PREFS_LIVE_KEY}_${slotId}`;
    const muteKey = `${MUTE_SNAP_KEY}_${slotId}`;
    let prefs = seedFromDefault(slotId, components);
    const root = typeof document !== 'undefined'
      ? document.querySelector(`[data-slot-id="${slotId}"]`)
      : null;
    if (!root) return;
    root.querySelectorAll('.wozduh-settings-menu').forEach((menu) => {
      menu._ddrFactory = factory;
      menu._prefsKey = prefsKey;
      menu._muteKey = muteKey;
      rebuildMenu(menu, components, prefs);
    });
    if (factory) applyVisibility(components, prefs, factory);
  }

  /** Legacy bridge: prefs object may still use Falcon keys — migrate then apply by id. */
  function applyWozduhPrefs(_context, prefs) {
    const manifest = (typeof window !== 'undefined') ? window.DDRFactory?.manifest : null;
    const components = collectConfigurable(manifest);
    if (!components.length) return;
    const map = migrateLegacyPrefs(prefs && typeof prefs === 'object' ? prefs : loadPrefsMap(), components);
    savePrefsMap(map);
    applyVisibility(components, map);
  }

  function initToolbarToggles() {
    const manifest = (typeof window !== 'undefined') ? window.DDRFactory?.manifest : null;
    if (manifest) mountFromManifest(manifest);
  }

  function refreshFromManifest() {
    const manifest = (typeof window !== 'undefined') ? window.DDRFactory?.manifest : null;
    if (manifest) {
      mountFromManifest(manifest);
      return;
    }
    if (typeof window !== 'undefined' && window.WozduhController) {
      applyWozduhPrefs('live', window.WozduhController.getPrefsForChart('live'));
    }
  }

  function setToggleVisible() {
    return false;
  }

  return {
    applyWozduhPrefs,
    initToolbarToggles,
    refreshFromManifest,
    setToggleVisible,
    mountFromManifest,
    mountSlotFromManifest,
    collectConfigurable,
    migrateLegacyPrefs,
    rebuildMenu,
    DEFAULT_KEY,
    slotPrefsKey,
    loadDefault,
    saveDefault,
    seedFromDefault,
    hasPrefsKey,
    FAMILY_MEMBERS,
    MUTE_SNAP_KEY,
    orderMenuComponents,
    familyHasVisibleMember,
    toggleFamilyEye,
    isChecked,
  };
})();

if (typeof window !== 'undefined') {
  window.SettingsRenderer = SettingsRenderer;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SettingsRenderer };
}
