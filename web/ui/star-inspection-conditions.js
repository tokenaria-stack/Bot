/**
 * Compact All-conditions rows for Star Microscope.
 * Shapes existing Explain JSON. Does not recompute membership.
 */
const StarInspectionConditions = (() => {
  const BANNED = [
    'validFrom', 'validTo', 'efficiency', 'pathLength', 'netProgress',
    'episodeId', 'dwellBars', 'zoneEntryAt', 'extremeAt', 'exitAt',
    'validFromAt', 'validToAt', 'slowdownBars', 'reaccelBars',
    'breakCount', 'postExitSlope', 'rsx-extreme-steps-v2',
  ];

  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function formatTf(interval) {
    if (!interval) return '';
    if (interval === '1d') return '1D';
    return String(interval);
  }

  function fieldLabel(id) {
    if (typeof StarLens !== 'undefined' && typeof StarLens.fieldLabel === 'function') {
      return StarLens.fieldLabel(id);
    }
    return String(id || '');
  }

  function clauseLabel(c) {
    if (typeof StarLens !== 'undefined' && typeof StarLens.clauseLabel === 'function') {
      const lab = StarLens.clauseLabel(c);
      if (lab) return lab;
    }
    if (!c) return 'clause';
    return c.kind || 'clause';
  }

  function shortTitle(c) {
    if (!c) return 'clause';
    if (c.kind === 'rsx_extreme_fast') {
      return (formatTf(c.interval) + ' Extreme Fast').trim();
    }
    if (c.kind === 'rsx_extreme_med') {
      return (formatTf(c.interval) + ' Extreme Medium').trim();
    }
    if (c.kind === 'rsx_extreme_steps') {
      return (formatTf(c.interval) + ' Extreme Steps').trim();
    }
    if (c.kind === 'rsx_cross50') {
      return (formatTf(c.interval) + ' Cross50').trim();
    }
    if (c.kind === 'rsx_div_fractal_a') {
      return (formatTf(c.interval) + ' Div Fractal A').trim();
    }
    if (c.kind === 'rsx_div_fractal_b') {
      return (formatTf(c.interval) + ' Div Fractal B').trim();
    }
    if (c.kind === 'rsx_div_fractal_c') {
      return (formatTf(c.interval) + ' Div Fractal C').trim();
    }
    if (c.kind === 'continuous' && c.field) return fieldLabel(c.field);
    if (c.kind === 'r' && c.level >= 1) return c.level + 'R';
    if (c.kind === 'status') return 'Status';
    if (c.kind === 'side') return 'Side';
    if (c.kind === 'stop') return 'Stop';
    if (c.kind === 'same_direction' && c.field) return 'Same direction · ' + fieldLabel(c.field);
    return clauseLabel(c);
  }

  function verdictText(result) {
    if (result === 'pass') return 'PASS';
    if (result === 'fail') return 'FAIL';
    return 'UNAVAILABLE';
  }

  function stateClass(result) {
    if (result === 'pass') return 'star-cond--pass';
    if (result === 'fail') return 'star-cond--fail';
    return 'star-cond--unk';
  }

  function pct(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    return Math.round(v * 100) + '%';
  }

  function dirLabel(dir) {
    if (dir === 'bull' || dir === 'up') return 'Long';
    if (dir === 'bear' || dir === 'down') return 'Short';
    return '';
  }

  function reasonLine(item) {
    const c = item && (item.clause || item);
    const result = item && item.result;
    const kind = c && c.kind;
    if (result === 'unavailable') {
      if (kind === 'rsx_extreme_fast' || kind === 'rsx_extreme_med' || kind === 'rsx_extreme_steps' || kind === 'rsx_cross50' ||
          kind === 'rsx_div_fractal_a' || kind === 'rsx_div_fractal_b' || kind === 'rsx_div_fractal_c') {
        return 'Required data or a complete causal event was not available.';
      }
      if (kind === 'continuous' || kind === 'same_direction') return 'Value not observed.';
      if (kind === 'r') return 'R event not observed.';
      if (kind === 'side') return 'Side not observed.';
      if (kind === 'stop') return 'Stop not observed.';
      return 'Required data was not available.';
    }
    if (result === 'fail') {
      if (kind === 'rsx_extreme_fast' || kind === 'rsx_extreme_med' || kind === 'rsx_extreme_steps') {
        return 'No matching episode in the search window.';
      }
      if (kind === 'rsx_cross50') {
        return 'No matching 50-line crossing within N.';
      }
      if (kind === 'rsx_div_fractal_a' || kind === 'rsx_div_fractal_b' || kind === 'rsx_div_fractal_c') {
        return 'No matching fractal divergence within N.';
      }
      return 'Condition evaluated and did not hold.';
    }
    return 'Condition holds.';
  }

  function usesStepsV2(c) {
    return !!(c && (c.breakStrength != null || Number(c.minBarsToExit) > 0 || c.requireExitAccel));
  }

  function detailLines(item) {
    const c = item && (item.clause || item);
    const ev = (item && item.event) || null;
    const lines = [];
    if (!c) return lines;
    lines.push(reasonLine(item));
    if (c.kind === 'rsx_extreme_fast' || c.kind === 'rsx_extreme_med') {
      const dir = dirLabel(ev && ev.direction);
      if (dir) lines.push(dir);
      const dwellNeed = c.dwell != null ? c.dwell : (ev && ev.dwell);
      const dwellHave = ev && ev.dwellBars != null ? ev.dwellBars : null;
      if (dwellHave != null && dwellNeed != null) {
        lines.push('Dwell: ' + dwellHave + ' (required ' + dwellNeed + ')');
      } else if (dwellNeed != null) {
        lines.push('Dwell: ' + dwellNeed);
      }
      const n = c.n != null ? c.n : (ev && ev.n);
      if (n != null) lines.push('N: ' + n);
      if (c.searchBars) lines.push('Search: ' + c.searchBars + ' bars');
      return lines;
    }
    if (c.kind === 'rsx_cross50') {
      const dir = dirLabel(ev && ev.direction);
      if (dir) lines.push(dir);
      const n = c.n != null ? c.n : (ev && ev.n);
      if (n != null) lines.push('N: ' + n);
      if (ev && ev.age != null) lines.push('Age: ' + ev.age);
      if (ev && ev.extremeAt) lines.push('Crossing bar open: ' + ev.extremeAt);
      return lines;
    }
    if (c.kind === 'rsx_div_fractal_a' || c.kind === 'rsx_div_fractal_b' || c.kind === 'rsx_div_fractal_c') {
      const dir = dirLabel(ev && ev.direction);
      if (dir) lines.push(dir);
      if (ev && ev.pattern) lines.push('Class: ' + ev.pattern);
      const n = c.n != null ? c.n : (ev && ev.n);
      if (n != null) lines.push('N: ' + n);
      if (ev && ev.age != null) lines.push('Age: ' + ev.age);
      if (ev && ev.anchorAt) lines.push('Anchor: ' + ev.anchorAt);
      if (ev && ev.confirmedAt) lines.push('Confirmed: ' + ev.confirmedAt);
      if (ev && ev.priceP1 != null && ev.priceP2 != null) {
        lines.push('Price: ' + ev.priceP1 + ' → ' + ev.priceP2);
      }
      if (ev && ev.oscP1 != null && ev.oscP2 != null) {
        lines.push('RSX: ' + ev.oscP1 + ' → ' + ev.oscP2);
      }
      return lines;
    }
    if (c.kind === 'rsx_extreme_steps') {
      const dir = dirLabel(ev && ev.direction);
      if (dir) lines.push(dir);
      const n = c.n != null ? c.n : (ev && ev.n);
      if (n != null) lines.push('N: ' + n);
      if (usesStepsV2(c)) {
        const need = c.breakStrength != null ? c.breakStrength : (ev && ev.breakThreshold);
        const have = ev && ev.breakStrength != null ? ev.breakStrength : null;
        if (have != null && need != null) {
          lines.push('Break: ' + pct(have) + ' (required ≥ ' + pct(need) + ')');
        } else if (need != null) {
          lines.push('Break required ≥ ' + pct(need));
        }
        const minB = Number(c.minBarsToExit) || (ev && ev.minBarsToExit) || 0;
        const bars = ev && ev.durationBars != null ? ev.durationBars : null;
        if (minB > 0 && bars != null) {
          lines.push('Bars to exit: ' + bars + ' (required ≥ ' + minB + ')');
        } else if (minB > 0) {
          lines.push('Bars to exit required ≥ ' + minB);
        }
        if (c.requireExitAccel) {
          if (ev && ev.exitAccel === true) lines.push('Exit acceleration: PASS');
          else if (ev && ev.exitAccel === false) lines.push('Exit acceleration: FAIL');
          else lines.push('Exit acceleration: required');
        }
      } else if (ev && ev.durationBars != null) {
        lines.push('Bars to exit: ' + ev.durationBars);
      }
      if (c.searchBars) lines.push('Search: ' + c.searchBars + ' bars');
      return lines;
    }
    if (c.kind === 'continuous') {
      const cmp = c.cmp || '';
      const bound = c.bound;
      lines.push((cmp + ' ' + String(bound)).trim());
      return lines;
    }
    if (c.kind === 'r') {
      lines.push(String(c.state || '').replace(/_/g, ' '));
      return lines;
    }
    if (c.kind === 'status') {
      lines.push(String(c.status || ''));
      return lines;
    }
    if (c.kind === 'side') {
      lines.push(dirLabel(c.side) || String(c.side || ''));
      return lines;
    }
    if (c.kind === 'stop') {
      lines.push(String(c.state || '').replace(/_/g, ' '));
      return lines;
    }
    if (c.kind === 'same_direction') {
      lines.push('Star side and ' + fieldLabel(c.field) + ' share sign.');
      return lines;
    }
    const fallback = clauseLabel(c);
    if (fallback) lines.push(fallback);
    return lines;
  }

  function foldKey(c) {
    if (!c) return 'cond:unknown';
    return 'cond:' + [c.kind, c.interval || '', c.field || '', c.dwell, c.n, c.cmp, c.bound, c.level, c.status, c.side].join('|');
  }

  function visibleItems(clauses) {
    return (clauses || []).filter((item) => item && item.result !== 'unavailable');
  }

  function rowHtml(item, key, open) {
    if (!item || item.result === 'unavailable') return '';
    const c = item.clause || item;
    const title = shortTitle(c);
    const details = detailLines(item);
    const body = details.map((line) => '<div>' + escapeText(line) + '</div>').join('');
    const fold = key || foldKey(c);
    return '<details class="star-cond ' + stateClass(item.result) + '" data-fold="' +
      escapeText(fold) + '"' + (open ? ' open' : '') + '>' +
      '<summary class="star-cond-row">' +
      '<span class="star-cond-name">' + escapeText(title) + '</span>' +
      '</summary>' +
      '<div class="star-cond-detail">' + body + '</div>' +
      '</details>';
  }

  function bannedPresent(text) {
    const s = String(text || '');
    return BANNED.filter((k) => s.indexOf(k) >= 0);
  }

  return {
    shortTitle,
    verdictText,
    detailLines,
    foldKey,
    visibleItems,
    rowHtml,
    bannedPresent,
    BANNED,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = StarInspectionConditions;
}
