/**
 * Session Volume Profile settings and refresh.
 * Paint data comes from GET /api/svp. This file does not bin volume.
 */
(function (global) {
  'use strict';

  const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const GROUPS = [
    ['SECONDS', 'Seconds'],
    ['MINUTES', 'Minutes'],
    ['HOURS', 'Hours'],
    ['DAYS', 'Days'],
  ];
  let inflight = 0;
  let timer = 0;
  let tab = 'inputs';
  let dialogOpen = false;
  let committed = null;
  let draft = null;
  const previewDebounce = (typeof SvpPrefs !== 'undefined' && SvpPrefs.createDebounce)
    ? SvpPrefs.createDebounce(200, (run, wait) => setTimeout(run, wait), (id) => clearTimeout(id))
    : null;

  function prefs() {
    return (typeof SvpPrefs !== 'undefined') ? SvpPrefs.load() : null;
  }

  function currentTf() {
    if (typeof ChartSlot !== 'undefined' && typeof ChartSlot.timeframe === 'function') {
      const tf = ChartSlot.timeframe('primary');
      if (tf) return String(tf);
    }
    return (typeof window !== 'undefined' && window.currentTf) ? String(window.currentTf) : '1m';
  }

  function clearChart() {
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.setSessionProfiles === 'function') {
      ChartAdapter.setSessionProfiles([], null);
    }
  }

  function paintSessions(body, pref) {
    const byId = new Map((pref.sessions || []).map((s) => [s.id, s]));
    const sessions = (body && Array.isArray(body.sessions) ? body.sessions : []).map((row) => {
      const cfg = byId.get(row.id) || {};
      return Object.assign({}, row, cfg, {
        name: cfg.name || row.name,
        color: cfg.color || '#2962FF',
      });
    });
    if (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.setSessionProfiles === 'function') {
      ChartAdapter.setSessionProfiles(sessions, pref);
    }
  }

  function activePref() {
    if (dialogOpen && draft) return draft;
    return prefs();
  }

  function schedule(reason) {
    const pref = reason === 'settings' ? activePref() : prefs();
    const tf = currentTf();
    if (!pref || !pref.enabled || (typeof SvpPrefs !== 'undefined' && !SvpPrefs.visibleOnTimeframe(pref, tf))) {
      clearChart();
      return;
    }
    if (reason === 'settings' && previewDebounce) {
      previewDebounce.push(() => refresh(pref));
      return;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      refresh(pref);
    }, 50);
  }

  async function refresh(pref) {
    pref = pref || prefs();
    const tf = currentTf();
    if (!pref || !pref.enabled || (typeof SvpPrefs !== 'undefined' && !SvpPrefs.visibleOnTimeframe(pref, tf))) {
      clearChart();
      return;
    }
    const active = (pref.sessions || []).filter((s) => s.enabled);
    if (!active.length) {
      clearChart();
      return;
    }
    if (typeof API === 'undefined' || typeof API.fetchSVP !== 'function') return;
    const token = ++inflight;
    const window = (typeof ChartAdapter !== 'undefined' && typeof ChartAdapter.loadedCandleWindow === 'function')
      ? ChartAdapter.loadedCandleWindow('primary')
      : null;
    try {
      const body = await API.fetchSVP({
        tf,
        limit: window && window.count > 0 ? String(window.count) : '',
        endTime: window && window.endMs > 0 ? String(window.endMs) : '',
        rows: pref.rows,
        vaPercent: pref.vaPercent,
        sessions: JSON.stringify(active.map((s) => ({
          id: s.id,
          name: s.name,
          timezone: s.timezone,
          start: s.start,
          end: s.end,
          weekdays: (s.weekdays || []).join(','),
          enabled: true,
        }))),
      });
      if (token !== inflight) return;
      paintSessions(body, pref);
    } catch (err) {
      if (token !== inflight) return;
      console.warn('[SVP] profile request failed', err);
    }
  }

  function savePatch(patch) {
    if (dialogOpen && draft) {
      Object.assign(draft, patch);
      schedule('settings');
      return;
    }
    const next = Object.assign({}, prefs(), patch);
    if (typeof SvpPrefs !== 'undefined') SvpPrefs.save(next);
    syncLegend();
    schedule('chart');
  }

  function patchSession(id, patch) {
    const pref = dialogOpen && draft ? draft : prefs();
    const sessions = (pref.sessions || []).map((s) => (s.id === id ? Object.assign({}, s, patch) : s));
    savePatch({ sessions });
  }

  function row(label, node) {
    const line = document.createElement('div');
    line.className = 'svp-row';
    const lab = document.createElement('span');
    lab.className = 'svp-label';
    lab.textContent = label;
    line.appendChild(lab);
    line.appendChild(node);
    return line;
  }

  function check(checked, onChange, disabled) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    input.disabled = !!disabled;
    input.addEventListener('change', () => onChange(input.checked));
    return input;
  }

  function textInput(value, onChange) {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value || '';
    input.addEventListener('change', () => onChange(input.value));
    return input;
  }

  function timeInput(value, onChange) {
    const input = document.createElement('input');
    input.type = 'time';
    input.value = value || '00:00';
    input.addEventListener('change', () => onChange(input.value));
    return input;
  }

  function build(menu) {
    menu.replaceChildren();
    const pref = (dialogOpen && draft) ? draft : (prefs() || SvpPrefs.defaults());
    const header = document.createElement('div');
    header.className = 'svp-header';
    const title = document.createElement('div');
    title.className = 'indicator-settings-menu__drag-handle svp-title';
    title.textContent = 'Session Volume Profile';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'svp-close';
    closeBtn.textContent = '×';
    closeBtn.title = 'Cancel';
    closeBtn.addEventListener('mousedown', (ev) => ev.stopPropagation());
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      cancelDialog();
    });
    header.appendChild(title);
    header.appendChild(closeBtn);
    menu.appendChild(header);

    const tabs = document.createElement('div');
    tabs.className = 'svp-tabs';
    ['inputs', 'style', 'visibility'].forEach((id) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'svp-tab' + (tab === id ? ' is-active' : '');
      btn.textContent = id[0].toUpperCase() + id.slice(1);
      btn.addEventListener('click', () => {
        tab = id;
        build(menu);
      });
      tabs.appendChild(btn);
    });
    menu.appendChild(tabs);

    const body = document.createElement('div');
    body.className = 'svp-body';
    if (tab === 'inputs') buildInputs(body, pref);
    else if (tab === 'style') buildStyle(body, pref);
    else buildVisibility(body, pref);
    menu.appendChild(body);
    const footer = document.createElement('div');
    footer.className = 'svp-footer';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => cancelDialog());
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'OK';
    ok.addEventListener('click', () => commitDialog());
    footer.appendChild(cancel);
    footer.appendChild(ok);
    menu.appendChild(footer);
    menu._dragBound = false;
    if (typeof FloatingMenu !== 'undefined' && FloatingMenu.initDrag) FloatingMenu.initDrag(menu);
  }

  function buildInputs(body, pref) {
    body.appendChild(row('Show session names', check(pref.showName !== false, (v) => savePatch({ showName: v }))));
    body.appendChild(row('Draw session open and close lines', check(pref.showOpenClose !== false, (v) => savePatch({ showOpenClose: v }))));
    body.appendChild(row('Show tick range', check(false, () => {}, true)));
    body.appendChild(row('Show average price per session', check(pref.showAverage !== false, (v) => savePatch({ showAverage: v }))));

    const va = document.createElement('input');
    va.type = 'number';
    va.min = '1';
    va.max = '100';
    va.value = String(pref.vaPercent);
    va.addEventListener('change', () => savePatch({ vaPercent: Number(va.value) }));
    body.appendChild(row('Value area %', va));

    const rows = document.createElement('input');
    rows.type = 'number';
    rows.min = '1';
    rows.max = '200';
    rows.value = String(pref.rows);
    rows.addEventListener('change', () => savePatch({ rows: Number(rows.value) }));
    body.appendChild(row('Row size', rows));

    const heads = ['First session', 'Second session', 'Third session'];
    (pref.sessions || []).forEach((s, i) => {
      const group = document.createElement('div');
      group.className = 'svp-group';
      const head = document.createElement('div');
      head.className = 'svp-group-title';
      head.textContent = heads[i] || 'Session';
      group.appendChild(head);
      group.appendChild(row('Show session', check(s.enabled !== false, (v) => patchSession(s.id, { enabled: v }))));
      group.appendChild(row('Displayed name', textInput(s.name, (v) => patchSession(s.id, { name: v }))));
      const times = document.createElement('div');
      times.className = 'svp-times';
      times.appendChild(timeInput(s.start, (v) => patchSession(s.id, { start: v })));
      times.appendChild(document.createTextNode(' – '));
      times.appendChild(timeInput(s.end, (v) => patchSession(s.id, { end: v })));
      group.appendChild(row('Session time', times));
      group.appendChild(row('Session timezone', textInput(s.timezone, (v) => patchSession(s.id, { timezone: v.trim() || 'UTC' }))));
      const color = document.createElement('input');
      color.type = 'color';
      color.value = s.color || '#2962FF';
      color.addEventListener('change', () => patchSession(s.id, { color: color.value }));
      group.appendChild(row('Session color', color));
      const daysWrap = document.createElement('div');
      daysWrap.className = 'svp-days';
      const daysBtn = document.createElement('button');
      daysBtn.type = 'button';
      daysBtn.className = 'svp-days-btn';
      const selected = s.weekdays || [];
      daysBtn.textContent = selected.length === 7 ? 'All days' : (selected.map((n) => WEEK[n]).join(' ') || 'None');
      const menu = document.createElement('div');
      menu.className = 'svp-days-menu';
      menu.hidden = true;
      WEEK.forEach((label, idx) => {
        const line = document.createElement('label');
        line.appendChild(check(selected.includes(idx), () => {
          const on = [];
          menu.querySelectorAll('input').forEach((el, n) => { if (el.checked) on.push(n); });
          if (on.length) {
            patchSession(s.id, { weekdays: on });
            daysBtn.textContent = on.length === 7 ? 'All days' : on.map((n) => WEEK[n]).join(' ');
          }
        }));
        line.appendChild(document.createTextNode(label));
        menu.appendChild(line);
      });
      daysBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        menu.hidden = !menu.hidden;
      });
      daysWrap.appendChild(daysBtn);
      daysWrap.appendChild(menu);
      group.appendChild(row('Weekdays', daysWrap));
      body.appendChild(group);
    });
  }

  function colorField(value, onChange) {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = value || '#2962FF';
    input.addEventListener('change', () => onChange(input.value));
    return input;
  }

  function percentField(value, onChange) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '100';
    input.className = 'svp-num';
    input.value = String(value);
    input.addEventListener('change', () => onChange(Number(input.value)));
    return input;
  }

  function numField(value, onChange, min, max) {
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'svp-num';
    input.min = String(min);
    input.max = String(max);
    input.value = String(value);
    input.addEventListener('change', () => onChange(Number(input.value)));
    return input;
  }

  const LINE_MARKS = [
    ['solid', 'M2 7 H22'],
    ['dashed', 'M2 7 H7 M11 7 H16 M20 7 H22'],
    ['dotted', 'M3 7 H4 M9 7 H10 M15 7 H16 M21 7 H22'],
  ];

  function lineSvg(d) {
    return '<svg width="24" height="14" viewBox="0 0 24 14" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  }

  function styleField(value, onChange, dashedStored) {
    const wrap = document.createElement('div');
    wrap.className = 'svp-line-styles';
    const current = value === 'va-dashed' ? 'dashed' : (value || 'solid');
    const mark = LINE_MARKS.find((row) => row[0] === current) || LINE_MARKS[0];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'svp-line-btn is-on';
    button.title = 'Line style';
    button.innerHTML = lineSvg(mark[1]);
    const menu = document.createElement('div');
    menu.className = 'svp-line-menu';
    menu.hidden = true;
    LINE_MARKS.forEach(([id, d]) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'svp-line-btn' + (id === current ? ' is-on' : '');
      choice.innerHTML = lineSvg(d);
      choice.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const stored = id === 'dashed' && dashedStored ? dashedStored : id;
        onChange(stored);
        button.innerHTML = lineSvg(d);
        menu.hidden = true;
        menu.querySelectorAll('.svp-line-btn').forEach((el) => el.classList.toggle('is-on', el === choice));
      });
      menu.appendChild(choice);
    });
    button.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      menu.hidden = !menu.hidden;
    });
    wrap.appendChild(button);
    wrap.appendChild(menu);
    return wrap;
  }

  function inline(nodes) {
    const box = document.createElement('div');
    box.className = 'svp-inline';
    nodes.forEach((node) => box.appendChild(node));
    return box;
  }

  function buildStyle(body, pref) {
    const display = document.createElement('div');
    display.className = 'svp-display';
    const flags = [
      ['Boxes', pref.showBoxes !== false, (v) => savePatch({ showBoxes: v })],
      ['Border', !!pref.border, (v) => savePatch({ border: v })],
      ['Labels', pref.showName !== false, (v) => savePatch({ showName: v })],
      ['Open/Close', pref.showOpenClose !== false, (v) => savePatch({ showOpenClose: v })],
      ['Average', pref.showAverage !== false, (v) => savePatch({ showAverage: v })],
      ['Line fill', pref.showLineFill !== false, (v) => savePatch({ showLineFill: v })],
      ['Histogram', pref.showHistogram !== false, (v) => savePatch({ showHistogram: v })],
      ['POC', pref.showPOC !== false, (v) => savePatch({ showPOC: v })],
      ['VAH/VAL', pref.showVAH !== false || pref.showVAL !== false, (v) => savePatch({ showVAH: v, showVAL: v })],
    ];
    flags.forEach(([label, on, fn]) => {
      const lab = document.createElement('label');
      lab.className = 'svp-flag';
      lab.appendChild(check(on, fn));
      lab.appendChild(document.createTextNode(label));
      display.appendChild(lab);
    });
    body.appendChild(display);

    const width = numField(Math.round((pref.histogramWidth || 0.38) * 100), (v) => savePatch({ histogramWidth: v / 100 }), 10, 80);
    const side = document.createElement('select');
    side.className = 'svp-style';
    ['right', 'left'].forEach((id) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      if ((pref.histogramSide || 'right') === id) opt.selected = true;
      side.appendChild(opt);
    });
    side.addEventListener('change', () => savePatch({ histogramSide: side.value }));
    body.appendChild(row('Histogram', inline([width, side])));
    body.appendChild(row('Line fill', percentField(pref.lineFillTransparency, (v) => savePatch({ lineFillTransparency: v }))));

    (pref.sessions || []).forEach((s) => {
      const details = document.createElement('div');
      details.className = 'svp-group';
      const head = document.createElement('div');
      head.className = 'svp-group-title';
      head.textContent = s.name || s.id;
      details.appendChild(head);
      details.appendChild(row('Box', percentField(s.transparency, (v) => patchSession(s.id, { transparency: v }))));
      details.appendChild(row('Histogram', inline([
        colorField(s.histogramColor, (v) => patchSession(s.id, { histogramColor: v })),
        percentField(s.histogramTransparency, (v) => patchSession(s.id, { histogramTransparency: v })),
      ])));
      details.appendChild(row('Open/Close', inline([
        colorField(s.lineColor, (v) => patchSession(s.id, { lineColor: v })),
        styleField(s.lineStyle, (v) => patchSession(s.id, { lineStyle: v })),
        numField(s.lineWidth || 1, (v) => patchSession(s.id, { lineWidth: v }), 1, 4),
      ])));
      details.appendChild(row('Average', inline([
        colorField(s.averageColor, (v) => patchSession(s.id, { averageColor: v })),
        styleField(s.averageStyle, (v) => patchSession(s.id, { averageStyle: v })),
        numField(s.averageWidth || 1, (v) => patchSession(s.id, { averageWidth: v }), 1, 4),
      ])));
      details.appendChild(row('POC', inline([
        colorField(s.pocColor, (v) => patchSession(s.id, { pocColor: v })),
        styleField(s.pocStyle, (v) => patchSession(s.id, { pocStyle: v })),
        numField(s.pocWidth || 1, (v) => patchSession(s.id, { pocWidth: v }), 1, 4),
      ])));
      details.appendChild(row('VAH/VAL', inline([
        colorField(s.vahColor, (v) => patchSession(s.id, { vahColor: v, valColor: v })),
        styleField(s.vaStyle, (v) => patchSession(s.id, { vaStyle: v }), 'va-dashed'),
        numField(s.vahWidth || 1, (v) => patchSession(s.id, { vahWidth: v, valWidth: v }), 1, 4),
      ])));
      body.appendChild(details);
    });
  }

  const VIS_ROWS = [
    ['seconds', 'Seconds', 59],
    ['minutes', 'Minutes', 59],
    ['hours', 'Hours', 24],
    ['days', 'Days', 366],
    ['weeks', 'Weeks', 52],
    ['months', 'Months', 12],
  ];

  function patchVisibility(key, patch) {
    const source = (dialogOpen && draft ? draft : prefs()).visibility || {};
    const next = Object.assign({}, source);
    next[key] = Object.assign({}, source[key], patch);
    savePatch({ visibility: next });
  }

  function unavailableRow(label) {
    const line = document.createElement('div');
    line.className = 'svp-vis-row';
    const lab = document.createElement('label');
    lab.className = 'svp-flag';
    const box = check(false, () => {}, true);
    box.title = 'This chart has no ' + label.toLowerCase() + ' bars';
    lab.appendChild(box);
    lab.appendChild(document.createTextNode(label));
    line.appendChild(lab);
    return line;
  }

  function buildVisibility(body, pref) {
    const vis = pref.visibility || {};
    body.appendChild(unavailableRow('Ticks'));
    VIS_ROWS.forEach(([key, label, cap]) => {
      const band = vis[key] || { on: true, min: 1, max: cap };
      const line = document.createElement('div');
      line.className = 'svp-vis-row';
      const lab = document.createElement('label');
      lab.className = 'svp-flag';
      lab.appendChild(check(band.on !== false, (v) => patchVisibility(key, { on: v })));
      lab.appendChild(document.createTextNode(label));
      line.appendChild(lab);
      const min = numField(band.min, (v) => patchVisibility(key, { min: v }), 1, cap);
      const max = numField(band.max, (v) => patchVisibility(key, { max: v }), 1, cap);
      const lo = document.createElement('input');
      lo.type = 'range';
      lo.min = '1';
      lo.max = String(cap);
      lo.value = String(band.min);
      const hi = document.createElement('input');
      hi.type = 'range';
      hi.min = '1';
      hi.max = String(cap);
      hi.value = String(band.max);
      lo.addEventListener('input', () => {
        const nextMin = Math.min(Number(lo.value), Number(hi.value));
        min.value = String(nextMin);
        patchVisibility(key, { min: nextMin });
      });
      hi.addEventListener('input', () => {
        const nextMax = Math.max(Number(lo.value), Number(hi.value));
        max.value = String(nextMax);
        patchVisibility(key, { max: nextMax });
      });
      const track = document.createElement('div');
      track.className = 'svp-range';
      track.appendChild(lo);
      track.appendChild(hi);
      line.appendChild(min);
      line.appendChild(track);
      line.appendChild(max);
      body.appendChild(line);
    });
    body.appendChild(unavailableRow('Ranges'));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function openSettings(anchor) {
    const menu = document.getElementById('svp-settings');
    const fromLegend = anchor && anchor.classList && anchor.classList.contains('legend-gear');
    if (fromLegend && dialogOpen && menu && !menu.hidden) {
      cancelDialog();
      return;
    }
    if (!menu) return;
    committed = clone(prefs());
    draft = clone(committed);
    dialogOpen = true;
    build(menu);
    if (typeof openFloatingMenu === 'function') openFloatingMenu(menu, anchor);
    else menu.hidden = false;
  }

  function commitDialog() {
    if (previewDebounce) previewDebounce.drop();
    const next = clone(draft || prefs());
    dialogOpen = false;
    draft = null;
    if (typeof SvpPrefs !== 'undefined') SvpPrefs.save(next);
    committed = clone(next);
    const menu = document.getElementById('svp-settings');
    if (menu) menu.hidden = true;
    syncLegend();
    refresh(next);
  }

  function cancelDialog() {
    if (previewDebounce) previewDebounce.drop();
    dialogOpen = false;
    draft = null;
    const menu = document.getElementById('svp-settings');
    if (menu) menu.hidden = true;
    const saved = committed || prefs();
    committed = null;
    syncLegend();
    refresh(saved);
  }

  function onEye(checked) {
    const next = Object.assign({}, prefs(), { enabled: !!checked, visible: checked ? true : prefs().visible });
    if (typeof SvpPrefs !== 'undefined') SvpPrefs.save(next);
    syncLegend();
    if (!checked) clearChart();
    else schedule('chart');
  }

  function syncLegend() {
    if (typeof document === 'undefined') return;
    const pref = prefs();
    document.querySelectorAll('[data-pane-host="price"] > .chart-legend[data-pane="price"]').forEach((legend) => {
      let item = legend.querySelector('[data-legend="svp"]');
      if (!pref || !pref.enabled) {
        if (item) item.remove();
        return;
      }
      if (!item) {
        item = document.createElement('div');
        item.className = 'legend-item';
        item.dataset.legend = 'svp';
        item.innerHTML = '<span class="legend-name">SVP</span>'
          + '<button type="button" class="legend-btn legend-eye" title="Toggle Session Volume Profile">👁️</button>'
          + '<button type="button" class="legend-btn legend-gear" title="Session Volume Profile settings">⚙️</button>';
        item.querySelector('.legend-eye').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const current = prefs();
          const visible = current.visible === false;
          if (typeof SvpPrefs !== 'undefined') SvpPrefs.save(Object.assign({}, current, { visible }));
          syncLegend();
          if (!visible) clearChart();
          else schedule('chart');
        });
        item.querySelector('.legend-gear').addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openSettings(ev.currentTarget);
        });
        legend.appendChild(item);
      }
      item.querySelector('.legend-eye').classList.toggle('legend-btn--off', pref.visible === false);
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !dialogOpen) return;
      cancelDialog();
    });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncLegend);
    } else {
      syncLegend();
    }
  }

  const SvpController = {
    schedule,
    refresh,
    openSettings,
    onEye,
    syncLegend,
    cancelDialog,
    commitDialog,
    onChart(state, reason) {
      if (!state) return;
      if (state.slotId && state.slotId !== 'primary' && state.slotId !== 'live') return;
      schedule(reason || 'chart');
    },
  };

  global.SvpController = SvpController;
})(typeof window !== 'undefined' ? window : globalThis);
