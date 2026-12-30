/*
 * Compliance Cadence Planner
 * Standalone, offline HTML/JS application. No third-party libraries, no network access.
 *
 * Security notes (OWASP-informed):
 *  - All dynamic content is rendered with textContent / DOM APIs; innerHTML is never used with data.
 *  - Strict CSP (index.html): script-src 'self', connect-src 'none', no inline script/style.
 *  - Imported JSON is size-limited, parsed with a reviver that drops prototype-pollution keys,
 *    and rebuilt field-by-field against an allow-list with type, enum, length, and date validation.
 *  - iCalendar text is escaped per RFC 5545 (prevents property/line injection) and folded at 75 octets.
 *  - Hyperlinks are only emitted for https:// URLs from the embedded catalog, with rel="noopener noreferrer".
 *  - Autosave uses localStorage in this browser only; data is re-validated on load. A save that cannot
 *    be restored is preserved as a recovery copy and is never silently overwritten.
 *
 * iCalendar note: timed events use floating local time. Per RFC 5545 section 3.3.10, UNTIL is then also
 * a floating date-time (no "Z"), so events display at the same wall-clock time in any time zone.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants & catalog
  // ---------------------------------------------------------------------------
  var APP_NAME = 'Compliance Cadence Planner';
  var APP_VERSION = '1.1.0';
  var CONFIG_SCHEMA = 'ccp.config';
  var CONFIG_VERSION = 1;
  var STORAGE_KEY = 'ccp.autosave.v1';
  var RECOVERY_KEY = 'ccp.autosave.v1.unrecoverable';
  var MAX_IMPORT_BYTES = 5 * 1024 * 1024;
  var MAX_RECORDS = 2000;
  var MAX_STEPS = 200;
  var MAX_SCOPE_ITEMS = 2000;
  var MAX_REPORT_DAYS = 1100; // ~36 months
  var MAX_OCCURRENCES = 20000;
  var DANGEROUS_KEYS = { '__proto__': true, 'constructor': true, 'prototype': true };
  var SCOPE_TYPES = ['assets', 'application', 'situation', 'organization', 'other'];
  var SCOPE_TYPE_LABELS = {
    assets: 'Assets / systems', application: 'Application', situation: 'Situation / process',
    organization: 'Organization-wide', other: 'Other'
  };
  var UNITS = ['day', 'week', 'month', 'year'];
  var MODES = ['recommended', 'custom', 'event'];

  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.keys(o).forEach(function (k) { deepFreeze(o[k]); });
    }
    return o;
  }

  var CATALOG = deepFreeze(window.CCP_CATALOG || { activities: [], roles: [] });
  var ACT_BY_ID = Object.create(null);
  CATALOG.activities.forEach(function (a) { ACT_BY_ID[a.id] = a; });
  var ROLE_BY_ID = Object.create(null);
  CATALOG.roles.forEach(function (r) { ROLE_BY_ID[r.id] = r; });

  var REGIMES = (function () {
    var set = Object.create(null);
    CATALOG.activities.forEach(function (a) { a.regimes.forEach(function (r) { set[r] = true; }); });
    return Object.keys(set).sort();
  })();
  var REGIME_FRAMEWORKS = (function () {
    var m = Object.create(null);
    CATALOG.activities.forEach(function (a) {
      a.framework_requirements.forEach(function (f) {
        if (!m[f.regime]) { m[f.regime] = Object.create(null); }
        m[f.regime][f.framework] = true;
      });
    });
    var out = Object.create(null);
    Object.keys(m).forEach(function (k) { out[k] = Object.keys(m[k]).sort(); });
    return out;
  })();

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function $(id) { return document.getElementById(id); }

  /** Safe element builder: text only, never HTML. */
  function el(tag, props, children) {
    var e = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === undefined || v === null || v === false) { return; }
        if (k === 'text') { e.textContent = String(v); }
        else if (k === 'class') { e.className = v; }
        else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'value') { e[k] = v; }
        else if (k === 'dataset') { Object.keys(v).forEach(function (d) { e.dataset[d] = v[d]; }); }
        else if (k === 'href') {
          if (/^https:\/\/[^\s"'<>]+$/i.test(String(v))) {
            e.setAttribute('href', String(v));
            e.setAttribute('rel', 'noopener noreferrer');
            e.setAttribute('target', '_blank');
          }
        }
        else { e.setAttribute(k, String(v)); }
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) { return; }
        e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    }
    return e;
  }
  function clear(node) { while (node.firstChild) { node.removeChild(node.firstChild); } }

  function randomId(prefix) {
    var b = new Uint8Array(8);
    window.crypto.getRandomValues(b);
    var s = '';
    for (var i = 0; i < b.length; i++) { s += ('0' + b[i].toString(16)).slice(-2); }
    return (prefix || 'id') + '-' + s;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // Strip control characters except tab/newline, clamp length.
  function cleanStr(v, max, multiline) {
    if (typeof v !== 'string') { return ''; }
    var s = multiline ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
                      : v.replace(/[\u0000-\u001F\u007F]/g, ' ');
    s = s.replace(/[\u2028\u2029]/g, ' ');
    if (!multiline) { s = s.trim(); }
    return s.length > max ? s.slice(0, max) : s;
  }

  // --- Date helpers (all calendar math in UTC on YYYY-MM-DD strings) ---
  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  function isValidDate(s) {
    if (typeof s !== 'string') { return false; }
    var m = DATE_RE.exec(s);
    if (!m) { return false; }
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1) { return false; }
    return d <= daysInMonth(y, mo - 1);
  }
  function daysInMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  function toUTC(s) { var m = DATE_RE.exec(s); return Date.UTC(+m[1], +m[2] - 1, +m[3]); }
  function fromUTC(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function addDays(s, n) { return fromUTC(toUTC(s) + n * 86400000); }
  function dayDiff(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
  function weekday(s) { return new Date(toUTC(s)).getUTCDay(); }
  function todayLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  /** Calendar month arithmetic for report ranges (clamps to month end; NOT used for recurrence). */
  function addMonthsClamp(s, n) {
    var m = DATE_RE.exec(s), y = +m[1], mo = +m[2] - 1 + n, d = +m[3];
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    return y + '-' + pad2(mo + 1) + '-' + pad2(Math.min(d, daysInMonth(y, mo)));
  }
  var fmtLong = new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  var fmtShort = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  var fmtMonth = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', timeZone: 'UTC' });
  function fmtDate(s, style) {
    if (!isValidDate(s)) { return '—'; }
    var d = new Date(toUTC(s));
    return (style === 'long' ? fmtLong : style === 'month' ? fmtMonth : fmtShort).format(d);
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  function defaultState() {
    return {
      regimes: [],
      plan: {
        org: '', name: 'Compliance cadence plan', owner: '', start: todayLocal(), end: '',
        reminder: true, timing: 'allday', time: '09:00', duration: 60, notes: ''
      },
      records: []
    };
  }
  var state = defaultState();

  // ---------------------------------------------------------------------------
  // Cadence logic
  // ---------------------------------------------------------------------------
  function activityApplicable(act, regimes) {
    for (var i = 0; i < act.regimes.length; i++) { if (regimes.indexOf(act.regimes[i]) !== -1) { return true; } }
    return false;
  }

  /**
   * Recommended cadence for an activity given selected regimes, using the dataset methodology:
   * strictest mandatory cadence; else shortest org-defined/recommended; event-driven -> triggers
   * (event-driven items are never scheduled, even when they carry a numeric cadence_days deadline).
   */
  function computeRecommended(act, regimes) {
    var reqs = act.framework_requirements.filter(function (f) { return regimes.indexOf(f.regime) !== -1; });
    var scoped = true;
    if (!reqs.length) { reqs = act.framework_requirements.slice(); scoped = false; }
    function minBy(list) {
      var best = null;
      list.forEach(function (f) { if (best === null || f.cadence_days < best.cadence_days) { best = f; } });
      return best;
    }
    var mand = reqs.filter(function (f) { return f.classification === 'mandatory' && typeof f.cadence_days === 'number'; });
    var gov = null, basis = '';
    if (mand.length) { gov = minBy(mand); basis = 'strictest mandatory cadence'; }
    else {
      var od = reqs.filter(function (f) {
        return (f.classification === 'org-defined' || f.classification === 'recommended') && typeof f.cadence_days === 'number';
      });
      if (od.length) { gov = minBy(od); basis = 'shortest org-defined/recommended cadence'; }
    }
    var triggers = reqs.filter(function (f) { return f.classification === 'event-driven'; })
      .map(function (f) { return f.record_id + ' (' + f.regime + ' ' + f.requirement_ref + '): ' + f.cadence; });
    var orgUnset = reqs.filter(function (f) { return f.classification !== 'event-driven' && f.cadence_days === null; })
      .map(function (f) { return f.record_id + ' (' + f.regime + ' ' + f.requirement_ref + '): ' + f.cadence; });
    var iv = gov ? daysToInterval(gov.cadence_days) : null;
    return {
      days: gov ? gov.cadence_days : null,
      interval: iv ? iv.interval : null,
      unit: iv ? iv.unit : null,
      text: gov ? gov.cadence : 'Event-driven / ongoing',
      governing: gov ? gov.record_id + ' (' + gov.regime + ' ' + gov.requirement_ref + ', ' + gov.classification + ')' : null,
      basis: gov ? basis : 'trigger-based',
      triggers: triggers,
      orgUnset: orgUnset,
      scopedToSelection: scoped,
      requirements: reqs
    };
  }

  function daysToInterval(d) {
    var map = { 1: [1, 'day'], 7: [1, 'week'], 14: [2, 'week'], 30: [1, 'month'], 31: [1, 'month'], 60: [2, 'month'],
      90: [3, 'month'], 91: [3, 'month'], 180: [6, 'month'], 182: [6, 'month'], 183: [6, 'month'], 365: [1, 'year'],
      730: [2, 'year'], 1095: [3, 'year'], 1825: [5, 'year'], 2190: [6, 'year'] };
    if (map[d]) { return { interval: map[d][0], unit: map[d][1] }; }
    if (d % 365 === 0) { return { interval: d / 365, unit: 'year' }; }
    if (d % 7 === 0) { return { interval: d / 7, unit: 'week' }; }
    return { interval: d, unit: 'day' };
  }

  /** Resolve the effective cadence of a record: {scheduled, interval, unit, weekdays, source, rec} */
  function resolveCadence(rec) {
    var c = rec.cadence;
    var act = rec.activityId ? ACT_BY_ID[rec.activityId] : null;
    var recInfo = act ? computeRecommended(act, state.regimes) : null;
    if (c.mode === 'event') { return { scheduled: false, source: 'event', rec: recInfo }; }
    if (c.mode === 'recommended') {
      if (!recInfo || !recInfo.interval) { return { scheduled: false, source: 'recommended-event', rec: recInfo }; }
      return { scheduled: true, interval: recInfo.interval, unit: recInfo.unit, weekdays: false, source: 'recommended', rec: recInfo };
    }
    return { scheduled: true, interval: c.interval, unit: c.unit, weekdays: !!(c.weekdays && c.unit === 'day' && c.interval === 1), source: 'custom', rec: recInfo };
  }

  function cadenceLabel(r) {
    if (!r.scheduled) { return 'Event-driven (not scheduled)'; }
    var i = r.interval, u = r.unit;
    if (u === 'day' && i === 1) { return r.weekdays ? 'Weekdays' : 'Daily'; }
    if (u === 'week' && i === 1) { return 'Weekly'; }
    if (u === 'month' && i === 1) { return 'Monthly'; }
    if (u === 'month' && i === 3) { return 'Quarterly'; }
    if (u === 'month' && i === 6) { return 'Semiannually'; }
    if (u === 'year' && i === 1) { return 'Annually'; }
    return 'Every ' + i + ' ' + u + 's';
  }

  /** RFC 5545 skips months/years lacking the start day (e.g., the 31st, Feb 29). */
  function skipWarning(rec, res) {
    if (!res.scheduled || (res.unit !== 'month' && res.unit !== 'year')) { return ''; }
    var s = recordStart(rec), day = +s.slice(8, 10);
    if (res.unit === 'month' && day > 28) { return 'Due day ' + day + ': months without this day are skipped'; }
    if (res.unit === 'year' && s.slice(5) === '02-29') { return 'Feb 29: non-leap years are skipped'; }
    return '';
  }
  function recordStart(rec) { return isValidDate(rec.start) ? rec.start : state.plan.start; }

  /** First date for weekday-only cadences cannot be a weekend. */
  function effectiveStart(rec, r) {
    var s = recordStart(rec);
    if (r.weekdays) { while (weekday(s) === 0 || weekday(s) === 6) { s = addDays(s, 1); } }
    return s;
  }

  /** Occurrences between from..to inclusive, mirroring RFC 5545 RRULE semantics used in the ICS export. */
  function occurrences(rec, from, to) {
    var r = resolveCadence(rec);
    if (!r.scheduled || !rec.enabled) { return []; }
    var start = effectiveStart(rec, r);
    var until = to;
    if (isValidDate(state.plan.end) && state.plan.end < until) { until = state.plan.end; }
    if (start > until) { return []; }
    var out = [], n = 0, k, d;
    if (r.unit === 'day' || r.unit === 'week') {
      var step = r.unit === 'week' ? 7 * r.interval : r.interval;
      k = 0;
      if (from > start) { k = Math.floor(dayDiff(start, from) / step); }
      for (; n < MAX_OCCURRENCES; k++, n++) {
        d = addDays(start, k * step);
        if (d > until) { break; }
        if (d < from) { continue; }
        if (r.weekdays && (weekday(d) === 0 || weekday(d) === 6)) { continue; }
        out.push(d);
      }
    } else {
      var m = DATE_RE.exec(start), y0 = +m[1], mo0 = +m[2] - 1, dd = +m[3];
      var stepM = r.unit === 'year' ? 12 * r.interval : r.interval;
      k = 0;
      if (from > start) {
        var fm = DATE_RE.exec(from);
        k = Math.max(0, Math.floor((((+fm[1]) - y0) * 12 + (+fm[2] - 1 - mo0)) / stepM) - 1);
      }
      for (; n < MAX_OCCURRENCES; k++, n++) {
        var tm = mo0 + k * stepM, y = y0 + Math.floor(tm / 12), mo = tm % 12;
        if (y > 2300) { break; }
        var first = y + '-' + pad2(mo + 1) + '-01';
        if (first > until) { break; }
        if (dd > daysInMonth(y, mo)) { continue; } // RFC 5545: invalid dates are skipped
        d = y + '-' + pad2(mo + 1) + '-' + pad2(dd);
        if (d > until) { break; }
        if (d < from) { continue; }
        out.push(d);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Record creation
  // ---------------------------------------------------------------------------
  function recommendedChecklist(act, regimes) {
    return act.checklist.filter(function (t) {
      return !t.framework_specific || !t.specific_to || regimes.indexOf(t.specific_to) !== -1;
    }).map(function (t) {
      return {
        id: randomId('s'), taskId: t.task_id, step: t.step, leadRole: t.lead_role || '',
        specificTo: t.framework_specific ? t.specific_to : null, externalParty: t.external_party || null
      };
    });
  }
  function dominantLead(checklist, act) {
    var counts = Object.create(null), best = '', bestN = 0;
    checklist.forEach(function (s) { if (s.leadRole) { counts[s.leadRole] = (counts[s.leadRole] || 0) + 1; } });
    Object.keys(counts).forEach(function (k) { if (counts[k] > bestN) { best = k; bestN = counts[k]; } });
    return best || (act && act.lead_roles[0]) || '';
  }
  function newRecordFromActivity(act) {
    var cl = recommendedChecklist(act, state.regimes);
    var rec = computeRecommended(act, state.regimes);
    var now = new Date().toISOString();
    return {
      id: randomId('r'), activityId: act.id, title: act.activity, enabled: true,
      scope: { type: 'organization', label: '', items: [] },
      cadence: { mode: rec.interval ? 'recommended' : 'event', interval: rec.interval || 1, unit: rec.unit || 'year', weekdays: false },
      start: '', leadRole: dominantLead(cl, act), assignee: '', reference: '', notes: '',
      checklist: cl, created: now, modified: now
    };
  }
  function newCustomRecord() {
    var now = new Date().toISOString();
    return {
      id: randomId('r'), activityId: null, title: 'Custom activity', enabled: true,
      scope: { type: 'organization', label: '', items: [] },
      cadence: { mode: 'custom', interval: 1, unit: 'year', weekdays: false },
      start: '', leadRole: '', assignee: '', reference: '', notes: '', checklist: [], created: now, modified: now
    };
  }

  // ---------------------------------------------------------------------------
  // Validation / sanitization (used for import and autosave restore)
  // Invariant: every record's activityId is either null or a key of ACT_BY_ID.
  // ---------------------------------------------------------------------------
  function safeParse(text) {
    return JSON.parse(text, function (k, v) { return Object.prototype.hasOwnProperty.call(DANGEROUS_KEYS, k) ? undefined : v; });
  }
  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function clampInt(v, min, max, dflt) {
    var n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d+$/.test(v) ? parseInt(v, 10) : NaN);
    if (!isFinite(n)) { return dflt; }
    n = Math.round(n);
    return Math.min(max, Math.max(min, n));
  }
  function roleOrEmpty(v) { return typeof v === 'string' && ROLE_BY_ID[v] ? v : ''; }

  function sanitizeConfig(raw, warnings) {
    if (!isPlainObject(raw)) { throw new Error('Configuration must be a JSON object.'); }
    if (raw.schema !== CONFIG_SCHEMA) { throw new Error('Not a ' + APP_NAME + ' configuration (schema "' + CONFIG_SCHEMA + '" expected).'); }
    if (raw.version !== CONFIG_VERSION) { throw new Error('Unsupported configuration version: ' + cleanStr(String(raw.version), 20) + '.'); }
    var out = defaultState();

    if (Array.isArray(raw.regimes)) {
      raw.regimes.forEach(function (r) {
        if (typeof r === 'string' && REGIMES.indexOf(r) !== -1 && out.regimes.indexOf(r) === -1) { out.regimes.push(r); }
        else if (typeof r === 'string') { warnings.push('Unknown regime ignored: ' + cleanStr(r, 80)); }
      });
    }
    var p = isPlainObject(raw.plan) ? raw.plan : {};
    out.plan.org = cleanStr(p.org, 200);
    out.plan.name = cleanStr(p.name, 200) || out.plan.name;
    out.plan.owner = cleanStr(p.owner, 200);
    out.plan.start = isValidDate(p.start) ? p.start : out.plan.start;
    if (p.start && !isValidDate(p.start)) { warnings.push('Invalid plan start date replaced with today.'); }
    out.plan.end = isValidDate(p.end) ? p.end : '';
    if (p.end && !isValidDate(p.end)) { warnings.push('Invalid plan end date removed.'); }
    if (out.plan.end && out.plan.end < out.plan.start) { warnings.push('Plan end date precedes start date; end date removed.'); out.plan.end = ''; }
    out.plan.reminder = p.reminder === true;
    out.plan.timing = p.timing === 'timed' ? 'timed' : 'allday';
    out.plan.time = (typeof p.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) ? p.time : '09:00';
    out.plan.duration = clampInt(p.duration, 5, 1440, 60);
    out.plan.notes = cleanStr(p.notes, 4000, true);

    var recs = Array.isArray(raw.records) ? raw.records : [];
    if (recs.length > MAX_RECORDS) { warnings.push('Only the first ' + MAX_RECORDS + ' records were imported.'); recs = recs.slice(0, MAX_RECORDS); }
    var seen = Object.create(null);
    recs.forEach(function (r, idx) {
      if (!isPlainObject(r)) { warnings.push('Record #' + (idx + 1) + ' is not an object; skipped.'); return; }
      var rec = sanitizeRecord(r, idx, warnings);
      if (seen[rec.id]) { rec.id = randomId('r'); }
      seen[rec.id] = true;
      out.records.push(rec);
    });
    return out;
  }

  function sanitizeRecord(r, idx, warnings) {
    var label = 'Record #' + (idx + 1);
    var activityId = (typeof r.activityId === 'string' && ACT_BY_ID[r.activityId]) ? r.activityId : null;
    if (r.activityId && !activityId) { warnings.push(label + ': unknown activity "' + cleanStr(String(r.activityId), 40) + '"; imported as a custom activity.'); }
    var c = isPlainObject(r.cadence) ? r.cadence : {};
    var mode = MODES.indexOf(c.mode) !== -1 ? c.mode : 'custom';
    if (mode === 'recommended' && !activityId) { mode = 'custom'; }
    var unit = UNITS.indexOf(c.unit) !== -1 ? c.unit : 'year';
    var interval = clampInt(c.interval, 1, 3650, 1);
    var s = isPlainObject(r.scope) ? r.scope : {};
    var items = Array.isArray(s.items) ? s.items : [];
    if (items.length > MAX_SCOPE_ITEMS) { warnings.push(label + ': scope list truncated to ' + MAX_SCOPE_ITEMS + ' items.'); items = items.slice(0, MAX_SCOPE_ITEMS); }
    var cl = Array.isArray(r.checklist) ? r.checklist : [];
    if (cl.length > MAX_STEPS) { warnings.push(label + ': checklist truncated to ' + MAX_STEPS + ' steps.'); cl = cl.slice(0, MAX_STEPS); }
    var id = (typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(r.id)) ? r.id : randomId('r');
    var title = cleanStr(r.title, 200) || (activityId ? ACT_BY_ID[activityId].activity : 'Custom activity');
    if (r.start && !isValidDate(r.start)) { warnings.push(label + ': invalid first due date removed (plan start will be used).'); }
    return {
      id: id,
      activityId: activityId,
      title: title,
      enabled: r.enabled !== false,
      scope: {
        type: SCOPE_TYPES.indexOf(s.type) !== -1 ? s.type : 'organization',
        label: cleanStr(s.label, 200),
        items: items.map(function (x) { return cleanStr(typeof x === 'string' ? x : '', 300); }).filter(function (x) { return x; })
      },
      cadence: { mode: mode, interval: interval, unit: unit, weekdays: c.weekdays === true && unit === 'day' && interval === 1 },
      start: isValidDate(r.start) ? r.start : '',
      leadRole: roleOrEmpty(r.leadRole),
      assignee: cleanStr(r.assignee, 200),
      reference: cleanStr(r.reference, 300),
      notes: cleanStr(r.notes, 4000, true),
      checklist: cl.filter(isPlainObject).map(function (st) {
        // Non-matching task IDs only lose their catalog link; the step text is preserved.
        var taskId = (typeof st.taskId === 'string' && /^UA-\d{3}-T\d{2}$/.test(st.taskId)) ? st.taskId : null;
        return {
          id: randomId('s'),
          taskId: taskId,
          step: cleanStr(st.step, 1000),
          leadRole: roleOrEmpty(st.leadRole),
          specificTo: (typeof st.specificTo === 'string' && REGIMES.indexOf(st.specificTo) !== -1) ? st.specificTo : null,
          externalParty: (typeof st.externalParty === 'string' && Object.prototype.hasOwnProperty.call(CATALOG.external_parties || {}, st.externalParty)) ? st.externalParty : null
        };
      }).filter(function (st) { return st.step; }),
      created: (typeof r.created === 'string' && !isNaN(Date.parse(r.created))) ? cleanStr(r.created, 40) : new Date().toISOString(),
      modified: (typeof r.modified === 'string' && !isNaN(Date.parse(r.modified))) ? cleanStr(r.modified, 40) : new Date().toISOString()
    };
  }

  // ---------------------------------------------------------------------------
  // Persistence (autosave in this browser) with recovery-copy protection
  // ---------------------------------------------------------------------------
  var saveTimer = null;
  var autosaveBlocked = false;   // true when an unrestorable save could not be backed up
  var restoreNote = '';          // persistent status suffix after a restore problem

  function buildExportObject() {
    return {
      schema: CONFIG_SCHEMA,
      version: CONFIG_VERSION,
      app: { name: APP_NAME, version: APP_VERSION },
      exported: new Date().toISOString(),
      catalog: CATALOG.source || null,
      regimes: state.regimes.slice(),
      plan: clone(state.plan),
      records: state.records.map(function (r) {
        var o = clone(r);
        var res = resolveCadence(r);
        o.checklist = o.checklist.map(function (s) { delete s.id; return s; });
        // Informational fields (ignored on import; recomputed from catalog).
        o.resolved = {
          activity: r.activityId ? ACT_BY_ID[r.activityId].activity : null,
          regimes: r.activityId ? ACT_BY_ID[r.activityId].regimes.slice() : [],
          scheduled: res.scheduled,
          cadence_label: cadenceLabel(res),
          interval: res.scheduled ? res.interval : null,
          unit: res.scheduled ? res.unit : null,
          first_due: res.scheduled ? effectiveStart(r, res) : null,
          recommended_basis: res.rec ? res.rec.basis : null,
          governing_requirement: res.rec ? res.rec.governing : null,
          event_triggers: res.rec ? res.rec.triggers : [],
          skip_warning: skipWarning(r, res) || null
        };
        return o;
      })
    };
  }

  function setStatus(text, isAlert) {
    var s = $('saveStatus');
    s.textContent = text + (restoreNote ? ' • ' + restoreNote : '');
    s.className = 'save-status' + (isAlert || restoreNote ? ' alert' : '');
  }

  function storageGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }

  function scheduleSave() {
    if (saveTimer) { clearTimeout(saveTimer); }
    saveTimer = setTimeout(function () {
      if (autosaveBlocked) {
        setStatus('Autosave paused to protect an unrestorable saved plan (see Import / Export → Recovery copy)', true);
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(buildExportObject()));
        setStatus('Autosaved locally ' + new Date().toLocaleTimeString(), false);
      } catch (e) {
        setStatus('Autosave unavailable (use Export to keep your work)', true);
      }
    }, 400);
  }

  /**
   * Preserve raw saved data that failed to restore. If a backup cannot be written (e.g., quota),
   * autosave is paused so the original is not overwritten until the user downloads or discards it.
   */
  function preserveUnrestorable(raw, reason) {
    var payload = JSON.stringify({ preserved: new Date().toISOString(), reason: cleanStr(reason, 300), data: raw });
    try {
      window.localStorage.setItem(RECOVERY_KEY, payload);
      restoreNote = 'Saved plan could not be restored; a recovery copy was kept. Import a JSON export to recover.';
    } catch (e) {
      autosaveBlocked = true;
      restoreNote = 'Saved plan could not be restored and could not be backed up; autosave paused. Download it from Import / Export → Recovery copy.';
    }
  }

  function loadSaved() {
    var txt = storageGet(STORAGE_KEY);
    if (!txt) { return; }
    if (txt.length > MAX_IMPORT_BYTES * 2) {
      preserveUnrestorable(txt, 'Saved data exceeds the size limit.');
      setStatus('Restore failed', true);
      return;
    }
    try {
      var w = [];
      state = sanitizeConfig(safeParse(txt), w);
      setStatus('Restored autosaved plan' + (w.length ? ' (' + w.length + ' field(s) corrected on restore)' : ''), false);
    } catch (e) {
      state = defaultState();
      preserveUnrestorable(txt, e && e.message ? e.message : 'Invalid saved data.');
      setStatus('Restore failed', true);
    }
  }

  function recoverySource() {
    // While autosave is blocked, the original key itself is the recovery source.
    if (autosaveBlocked) { return { key: STORAGE_KEY, raw: storageGet(STORAGE_KEY) }; }
    var r = storageGet(RECOVERY_KEY);
    return r ? { key: RECOVERY_KEY, raw: r } : null;
  }
  function renderRecoveryCard() {
    var src = recoverySource();
    $('btnDownloadRecovery').disabled = !src || !src.raw;
    $('btnDiscardRecovery').disabled = !src;
    var info = $('recoveryInfo');
    if (!src) {
      info.textContent = 'If an autosaved plan ever fails to restore, a copy of the raw data is kept here so it is not overwritten.';
      return;
    }
    var detail = '';
    if (src.key === RECOVERY_KEY) {
      try {
        var o = JSON.parse(src.raw);
        detail = ' Preserved ' + cleanStr(String(o.preserved || ''), 40) + '. Reason: ' + cleanStr(String(o.reason || 'unknown'), 300);
      } catch (e) { detail = ''; }
    } else {
      detail = ' Autosave is paused until you download or discard it.';
    }
    info.textContent = 'A saved plan could not be restored and is being kept.' + detail;
  }

  function changed() { scheduleSave(); }

  // ---------------------------------------------------------------------------
  // UI: tabs & toast
  // ---------------------------------------------------------------------------
  var TABS = ['frameworks', 'plan', 'activities', 'export', 'reports'];
  function showTab(name) {
    TABS.forEach(function (t) {
      var sel = t === name;
      $('tab-' + t).setAttribute('aria-selected', sel ? 'true' : 'false');
      $('tab-' + t).tabIndex = sel ? 0 : -1;
      $('panel-' + t).hidden = !sel;
    });
    if (name !== 'reports') { clear($('reportArea')); }
    if (name === 'activities') { renderCatalog(); renderRecords(); }
    if (name === 'export') { renderRecoveryCard(); }
    if (name === 'reports') { initReportDefaults(); }
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  // ---------------------------------------------------------------------------
  // UI: frameworks
  // ---------------------------------------------------------------------------
  function renderRegimes() {
    var box = $('regimeList'); clear(box);
    REGIMES.forEach(function (rg) {
      var actCount = CATALOG.activities.filter(function (a) { return a.regimes.indexOf(rg) !== -1; }).length;
      var only = CATALOG.activities.filter(function (a) { return a.compliance_specific_to === rg; }).length;
      var cb = el('input', { type: 'checkbox', checked: state.regimes.indexOf(rg) !== -1 });
      cb.addEventListener('change', function () {
        var i = state.regimes.indexOf(rg);
        if (cb.checked && i === -1) { state.regimes.push(rg); state.regimes.sort(); }
        if (!cb.checked && i !== -1) { state.regimes.splice(i, 1); }
        renderRegimeSummary(); changed();
      });
      box.appendChild(el('div', { class: 'regime-card' }, [
        el('label', { class: 'check' }, [cb, rg]),
        el('div', { class: 'meta', text: (REGIME_FRAMEWORKS[rg] || []).join('; ') }),
        el('div', { class: 'meta', text: actCount + ' activities (' + only + ' unique to this regime)' })
      ]));
    });
    renderRegimeSummary();
  }
  function renderRegimeSummary() {
    var n = CATALOG.activities.filter(function (a) { return activityApplicable(a, state.regimes); }).length;
    var na = state.records.filter(function (r) { return r.activityId && !activityApplicable(ACT_BY_ID[r.activityId], state.regimes); }).length;
    var msg = state.regimes.length
      ? state.regimes.length + ' regime(s) selected → ' + n + ' of ' + CATALOG.activities.length + ' unified activities apply.'
      : 'Select at least one regime to see applicable activities.';
    if (na) { msg += '\n' + na + ' existing record(s) belong to activities outside the selected regimes (kept, flagged in the records table).'; }
    $('regimeSummary').textContent = msg;
  }

  // ---------------------------------------------------------------------------
  // UI: plan
  // ---------------------------------------------------------------------------
  function renderPlan() {
    var p = state.plan;
    $('planOrg').value = p.org; $('planName').value = p.name; $('planOwner').value = p.owner;
    $('planStart').value = p.start; $('planEnd').value = p.end; $('planReminder').checked = p.reminder;
    $('timingAllDay').checked = p.timing === 'allday'; $('timingTimed').checked = p.timing === 'timed';
    $('planTime').value = p.time; $('planDuration').value = String(p.duration); $('planNotes').value = p.notes;
    syncTimingFields(); validatePlan();
  }
  function syncTimingFields() {
    var timed = $('timingTimed').checked;
    $('planTime').disabled = !timed; $('planDuration').disabled = !timed;
  }
  function validatePlan() {
    var errs = [], p = state.plan;
    if (!isValidDate(p.start)) { errs.push('Plan start date is required.'); }
    if (p.end && !isValidDate(p.end)) { errs.push('Plan end date is invalid.'); }
    if (p.end && isValidDate(p.start) && p.end < p.start) { errs.push('Plan end date must be on or after the start date.'); }
    if (p.reminder && !p.end) { errs.push('Note: the end-date review reminder is only created when an end date is set.'); }
    $('planErrors').textContent = errs.join('\n');
    return errs.filter(function (e) { return e.indexOf('Note:') !== 0; }).length === 0;
  }
  function bindPlan() {
    function bindText(id, key, max, multiline) {
      $(id).addEventListener('input', function () { state.plan[key] = cleanStr($(id).value, max, multiline); changed(); });
    }
    bindText('planOrg', 'org', 200); bindText('planName', 'name', 200); bindText('planOwner', 'owner', 200);
    bindText('planNotes', 'notes', 4000, true);
    $('planStart').addEventListener('change', function () {
      var v = $('planStart').value;
      if (isValidDate(v)) { state.plan.start = v; changed(); }
      validatePlan();
    });
    $('planEnd').addEventListener('change', function () {
      var v = $('planEnd').value;
      state.plan.end = isValidDate(v) ? v : '';
      validatePlan(); changed();
    });
    $('planReminder').addEventListener('change', function () { state.plan.reminder = $('planReminder').checked; validatePlan(); changed(); });
    ['timingAllDay', 'timingTimed'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        state.plan.timing = $('timingTimed').checked ? 'timed' : 'allday'; syncTimingFields(); changed();
      });
    });
    $('planTime').addEventListener('change', function () {
      var v = $('planTime').value;
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) { state.plan.time = v; changed(); }
    });
    $('planDuration').addEventListener('change', function () {
      state.plan.duration = clampInt(parseInt($('planDuration').value, 10), 5, 1440, 60);
      $('planDuration').value = String(state.plan.duration); changed();
    });
    $('planForm').addEventListener('submit', function (e) { e.preventDefault(); });
  }

  // ---------------------------------------------------------------------------
  // UI: catalog & records
  // ---------------------------------------------------------------------------
  function roleLabel(id) { var r = ROLE_BY_ID[id]; return r ? id + ' — ' + r.title : (id || 'Unassigned'); }

  function renderCatalog() {
    var list = $('catalogList'); clear(list);
    var f = $('catalogFilter').value.trim().toLowerCase();
    var acts = CATALOG.activities.filter(function (a) { return activityApplicable(a, state.regimes); });
    if (!state.regimes.length) {
      list.appendChild(el('li', null, el('span', { class: 'hint', text: 'Select compliance requirements in step 1 first.' })));
      return;
    }
    acts.filter(function (a) {
      return !f || (a.id + ' ' + a.activity + ' ' + a.description + ' ' + a.regimes.join(' ')).toLowerCase().indexOf(f) !== -1;
    }).forEach(function (a) {
      var rec = computeRecommended(a, state.regimes);
      var added = state.records.filter(function (r) { return r.activityId === a.id; }).length;
      var btn = el('button', { type: 'button', class: 'btn small', text: 'Add', 'aria-label': 'Add ' + a.activity });
      btn.addEventListener('click', function () { openEditor(null, a.id); });
      var chips = a.regimes.filter(function (r) { return state.regimes.indexOf(r) !== -1; })
        .map(function (r) { return el('span', { class: 'chip', text: r }); });
      list.appendChild(el('li', null, [
        el('div', null, [
          el('div', { class: 'cat-title', text: a.id + ' · ' + a.activity }),
          el('div', { class: 'cat-meta', text: 'Recommended: ' + (rec.interval ? cadenceLabel({ scheduled: true, interval: rec.interval, unit: rec.unit }) + ' — ' + rec.text : 'Event-driven / ongoing') }),
          el('div', null, chips),
          added ? el('div', { class: 'added-count', text: 'Added ×' + added }) : null
        ]),
        btn
      ]));
    });
  }

  function renderRecords() {
    var body = $('recordsBody'); clear(body);
    $('recordCount').textContent = String(state.records.length);
    $('recordsEmpty').hidden = state.records.length > 0;
    state.records.forEach(function (r) {
      var res = resolveCadence(r);
      var act = r.activityId ? ACT_BY_ID[r.activityId] : null;
      var cb = el('input', { type: 'checkbox', checked: r.enabled, 'aria-label': 'Enable ' + r.title });
      cb.addEventListener('change', function () { r.enabled = cb.checked; r.modified = new Date().toISOString(); renderRecords(); changed(); });
      var bEdit = el('button', { type: 'button', class: 'btn small', text: 'Edit' });
      bEdit.addEventListener('click', function () { openEditor(r.id, null); });
      var bDup = el('button', { type: 'button', class: 'btn small', text: 'Duplicate' });
      bDup.addEventListener('click', function () {
        if (state.records.length >= MAX_RECORDS) { toast('Record limit reached (' + MAX_RECORDS + ').'); return; }
        var c = clone(r); c.id = randomId('r'); c.title = cleanStr(r.title + ' (copy)', 200);
        c.checklist.forEach(function (s) { s.id = randomId('s'); });
        c.created = c.modified = new Date().toISOString();
        state.records.splice(state.records.indexOf(r) + 1, 0, c);
        renderRecords(); renderCatalog(); changed();
      });
      var bDel = el('button', { type: 'button', class: 'btn small danger', text: 'Delete' });
      bDel.addEventListener('click', function () {
        if (!window.confirm('Delete record "' + r.title + '"?')) { return; }
        state.records.splice(state.records.indexOf(r), 1);
        renderRecords(); renderCatalog(); changed();
      });
      var sw = skipWarning(r, res);
      var scopeTxt = (r.scope.label || SCOPE_TYPE_LABELS[r.scope.type]) + (r.scope.items.length ? ' (' + r.scope.items.length + ' items)' : '');
      body.appendChild(el('tr', { class: r.enabled ? '' : 'disabled' }, [
        el('td', null, cb),
        el('td', null, [
          el('div', { text: r.title }),
          el('div', { class: 'rec-sub', text: act ? act.id + ' · ' + act.activity : 'Custom activity' }),
          act && !activityApplicable(act, state.regimes) ? el('span', { class: 'na-flag', text: 'Not in selected regimes' }) : null
        ]),
        el('td', { text: scopeTxt }),
        el('td', null, [
          el('div', { text: cadenceLabel(res) }),
          el('div', { class: 'rec-sub', text: res.source === 'custom' ? 'custom' : (res.source === 'event' ? 'event-driven' : 'recommended') }),
          sw ? el('span', { class: 'na-flag', text: '⚠ ' + sw }) : null
        ]),
        el('td', { text: res.scheduled ? fmtDate(effectiveStart(r, res)) : '—' }),
        el('td', null, [el('div', { text: r.leadRole || 'Unassigned' }), r.assignee ? el('div', { class: 'rec-sub', text: r.assignee }) : null]),
        el('td', { class: 'actions' }, [bEdit, ' ', bDup, ' ', bDel])
      ]));
    });
  }

  // ---------------------------------------------------------------------------
  // Record editor dialog
  // ---------------------------------------------------------------------------
  var draft = null, draftIsNew = false;

  function fillRoleSelect(sel, value, allowEmpty) {
    clear(sel);
    if (allowEmpty) { sel.appendChild(el('option', { value: '', text: 'Unassigned' })); }
    CATALOG.roles.forEach(function (r) { sel.appendChild(el('option', { value: r.id, text: roleLabel(r.id), selected: r.id === value })); });
    sel.value = value || '';
  }

  function openEditor(recordId, activityId) {
    if (recordId) {
      var r = state.records.filter(function (x) { return x.id === recordId; })[0];
      if (!r) { return; }
      draft = clone(r); draftIsNew = false;
    } else if (activityId) {
      draft = newRecordFromActivity(ACT_BY_ID[activityId]); draftIsNew = true;
    } else {
      draft = newCustomRecord(); draftIsNew = true;
    }
    $('dlgTitle').textContent = draftIsNew ? 'New record' : 'Edit record';
    renderActivityInfo();
    $('fTitle').value = draft.title; $('fEnabled').checked = draft.enabled;
    $('fScopeType').value = draft.scope.type; $('fScopeLabel').value = draft.scope.label;
    $('fScopeItems').value = draft.scope.items.join('\n');
    $('fModeRec').checked = draft.cadence.mode === 'recommended';
    $('fModeCustom').checked = draft.cadence.mode === 'custom';
    $('fModeEvent').checked = draft.cadence.mode === 'event';
    $('fModeRec').disabled = !draft.activityId;
    $('fInterval').value = String(draft.cadence.interval); $('fUnit').value = draft.cadence.unit;
    $('fWeekdays').checked = draft.cadence.weekdays;
    $('fStart').value = draft.start;
    fillRoleSelect($('fLeadRole'), draft.leadRole, true);
    $('fAssignee').value = draft.assignee; $('fReference').value = draft.reference; $('fNotes').value = draft.notes;
    $('btnResetChecklist').disabled = !draft.activityId;
    $('dlgErrors').textContent = '';
    renderRecommendedInfo(); syncCadenceFields(); renderChecklistEditor();
    $('recordDialog').showModal();
    $('fTitle').focus();
  }

  function renderActivityInfo() {
    var box = $('dlgActivityInfo'); clear(box);
    if (!draft.activityId) { box.appendChild(el('div', { text: 'Custom activity (not from the reference catalog). Choose a custom or event-driven cadence.' })); return; }
    var a = ACT_BY_ID[draft.activityId];
    box.appendChild(el('div', null, [el('strong', { text: a.id + ' · ' + a.activity })]));
    box.appendChild(el('div', { text: a.description }));
    if (a.notes) { box.appendChild(el('div', { class: 'hint', text: 'Note: ' + a.notes })); }
    var tbl = el('table', null, [el('thead', null, el('tr', null, [
      el('th', { text: 'Record' }), el('th', { text: 'Framework / ref' }), el('th', { text: 'Cadence' }), el('th', { text: 'Class' }), el('th', { text: 'Source' })
    ]))]);
    var tb = el('tbody');
    a.framework_requirements.forEach(function (f) {
      var sel = state.regimes.indexOf(f.regime) !== -1;
      tb.appendChild(el('tr', { class: sel ? '' : 'hint' }, [
        el('td', { text: f.record_id }),
        el('td', { text: f.framework + ' ' + f.requirement_ref + (sel ? '' : ' (not selected)') }),
        el('td', { text: f.cadence }),
        el('td', { text: f.classification }),
        el('td', null, el('a', { href: f.source_url, text: 'source' }))
      ]));
    });
    tbl.appendChild(tb); box.appendChild(tbl);
  }

  function renderRecommendedInfo() {
    var box = $('fRecommendedInfo'); clear(box);
    if (!draft.activityId) { box.textContent = 'No recommended cadence for custom activities.'; return; }
    var rec = computeRecommended(ACT_BY_ID[draft.activityId], state.regimes);
    var lines = [];
    if (rec.interval) {
      lines.push('Recommended: ' + cadenceLabel({ scheduled: true, interval: rec.interval, unit: rec.unit }) + ' — "' + rec.text + '" (' + rec.basis + '; governed by ' + rec.governing + ').');
    } else {
      lines.push('Recommended: event-driven / ongoing — no fixed recurring cadence among the selected regimes.');
    }
    if (!rec.scopedToSelection) { lines.push('None of this activity\'s regimes are selected; recommendation uses all of its source requirements.'); }
    if (rec.triggers.length) { lines.push('Event triggers: ' + rec.triggers.join(' | ')); }
    if (rec.orgUnset.length) { lines.push('Organization-defined frequency (set a custom cadence): ' + rec.orgUnset.join(' | ')); }
    lines.forEach(function (l) { box.appendChild(el('div', { text: l })); });
  }

  function currentMode() {
    return $('fModeRec').checked ? 'recommended' : ($('fModeEvent').checked ? 'event' : 'custom');
  }
  function syncCadenceFields() {
    var custom = currentMode() === 'custom';
    $('fInterval').disabled = !custom; $('fUnit').disabled = !custom;
    var iv = clampInt(parseInt($('fInterval').value, 10), 1, 3650, 1);
    $('fWeekdays').disabled = !(custom && $('fUnit').value === 'day' && iv === 1);
    if ($('fWeekdays').disabled) { $('fWeekdays').checked = false; }
    $('fStart').disabled = currentMode() === 'event';
    var warn = [];
    var start = isValidDate($('fStart').value) ? $('fStart').value : state.plan.start;
    var unit = currentMode() === 'custom' ? $('fUnit').value : null;
    if (currentMode() === 'recommended' && draft && draft.activityId) {
      var rec = computeRecommended(ACT_BY_ID[draft.activityId], state.regimes);
      unit = rec.unit;
      if (!rec.interval) { warn.push('The recommended cadence is event-driven, so this record will not be scheduled. Choose a custom cadence to schedule periodic readiness reviews.'); }
    }
    if ((unit === 'month' || unit === 'year') && isValidDate(start)) {
      var day = +start.slice(8, 10);
      if (unit === 'year' && start.slice(5) === '02-29') { warn.push('February 29 recurs only in leap years.'); }
      else if (unit === 'month' && day > 28) { warn.push('First due date falls on day ' + day + '; per iCalendar rules, months without that day are skipped. Consider a date on or before the 28th.'); }
    }
    if (isValidDate(state.plan.end) && isValidDate(start) && start > state.plan.end && currentMode() !== 'event') {
      warn.push('First due date is after the plan end date; no occurrences will be generated.');
    }
    $('fCadenceWarn').textContent = warn.join(' ');
  }

  function renderChecklistEditor() {
    var ol = $('checklistEditor'); clear(ol);
    if (!draft.checklist.length) {
      ol.appendChild(el('li', { class: 'hint', text: 'No checklist steps. Use “Add step”.' }));
      return;
    }
    draft.checklist.forEach(function (s, i) {
      var inp = el('input', { type: 'text', value: s.step, maxlength: '1000', 'aria-label': 'Step ' + (i + 1) });
      inp.addEventListener('input', function () { s.step = cleanStr(inp.value, 1000); });
      var sel = el('select', { 'aria-label': 'Lead role for step ' + (i + 1) });
      fillRoleSelect(sel, s.leadRole, true);
      sel.addEventListener('change', function () { s.leadRole = roleOrEmpty(sel.value); });
      var up = el('button', { type: 'button', class: 'btn small', text: '↑', 'aria-label': 'Move step up', disabled: i === 0 });
      up.addEventListener('click', function () { moveStep(i, -1); });
      var dn = el('button', { type: 'button', class: 'btn small', text: '↓', 'aria-label': 'Move step down', disabled: i === draft.checklist.length - 1 });
      dn.addEventListener('click', function () { moveStep(i, 1); });
      var del = el('button', { type: 'button', class: 'btn small danger', text: '✕', 'aria-label': 'Remove step' });
      del.addEventListener('click', function () { draft.checklist.splice(i, 1); renderChecklistEditor(); });
      var tags = [];
      if (s.taskId) { tags.push(s.taskId); } else { tags.push('custom step'); }
      if (s.specificTo) { tags.push('framework-specific: ' + s.specificTo); }
      if (s.externalParty) { tags.push('external party: ' + s.externalParty); }
      if (s.taskId && draft.activityId) {
        var src = ACT_BY_ID[draft.activityId].checklist.filter(function (t) { return t.task_id === s.taskId; })[0];
        if (src && src.note) { tags.push('note: ' + src.note); }
      }
      // The leading empty span occupies the first (auto) grid column of .step-row.
      ol.appendChild(el('li', null, el('div', { class: 'step-row' }, [
        el('span', { class: 'hint', text: '' }), inp, sel, el('span', { class: 'step-btns' }, [up, dn, del]),
        el('div', { class: 'step-tags', text: tags.join(' · ') })
      ])));
    });
  }
  function moveStep(i, d) {
    var j = i + d;
    if (j < 0 || j >= draft.checklist.length) { return; }
    var t = draft.checklist[i]; draft.checklist[i] = draft.checklist[j]; draft.checklist[j] = t;
    renderChecklistEditor();
  }

  function saveDraft() {
    if (!draft) { return; }
    var errs = [];
    var title = cleanStr($('fTitle').value, 200);
    if (!title) { errs.push('Title is required.'); }
    var mode = currentMode();
    if (mode === 'recommended' && !draft.activityId) { errs.push('Recommended cadence is only available for catalog activities.'); }
    var ivRaw = $('fInterval').value.trim();
    var iv = /^\d+$/.test(ivRaw) ? parseInt(ivRaw, 10) : NaN;
    if (mode === 'custom' && (!(iv >= 1) || iv > 3650)) { errs.push('Custom interval must be a whole number from 1 to 3650.'); }
    var unit = $('fUnit').value;
    if (UNITS.indexOf(unit) === -1) { errs.push('Invalid cadence unit.'); }
    var start = $('fStart').value;
    if (start && !isValidDate(start)) { errs.push('First due date is invalid.'); }
    var items = $('fScopeItems').value.split(/\r?\n/).map(function (x) { return cleanStr(x, 300); }).filter(function (x) { return x; });
    if (items.length > MAX_SCOPE_ITEMS) { errs.push('Scope list is limited to ' + MAX_SCOPE_ITEMS + ' items.'); }
    draft.checklist = draft.checklist.filter(function (s) { return cleanStr(s.step, 1000); });
    if (draft.checklist.length > MAX_STEPS) { errs.push('Checklist is limited to ' + MAX_STEPS + ' steps.'); }
    if (errs.length) { $('dlgErrors').textContent = errs.join('\n'); renderChecklistEditor(); return; }

    draft.title = title;
    draft.enabled = $('fEnabled').checked;
    draft.scope = { type: SCOPE_TYPES.indexOf($('fScopeType').value) !== -1 ? $('fScopeType').value : 'other', label: cleanStr($('fScopeLabel').value, 200), items: items };
    draft.cadence = {
      mode: mode,
      interval: mode === 'custom' ? iv : draft.cadence.interval,
      unit: mode === 'custom' ? unit : draft.cadence.unit,
      weekdays: mode === 'custom' && unit === 'day' && iv === 1 && $('fWeekdays').checked
    };
    draft.start = isValidDate(start) ? start : '';
    draft.leadRole = roleOrEmpty($('fLeadRole').value);
    draft.assignee = cleanStr($('fAssignee').value, 200);
    draft.reference = cleanStr($('fReference').value, 300);
    draft.notes = cleanStr($('fNotes').value, 4000, true);
    draft.modified = new Date().toISOString();

    if (draftIsNew) {
      if (state.records.length >= MAX_RECORDS) { $('dlgErrors').textContent = 'Record limit reached (' + MAX_RECORDS + ').'; return; }
      state.records.push(draft);
    } else {
      for (var i = 0; i < state.records.length; i++) { if (state.records[i].id === draft.id) { state.records[i] = draft; break; } }
    }
    draft = null;
    $('recordDialog').close();
    renderRecords(); renderCatalog(); changed();
    toast('Record saved.');
  }

  function bindEditor() {
    $('recordForm').addEventListener('submit', function (e) { e.preventDefault(); });
    $('dlgClose').addEventListener('click', function () { $('recordDialog').close(); });
    $('dlgCancel').addEventListener('click', function () { $('recordDialog').close(); });
    // Single cleanup path for every close route (Save, Cancel, ✕, Escape).
    $('recordDialog').addEventListener('close', function () { draft = null; });
    $('dlgSave').addEventListener('click', saveDraft);
    ['fModeRec', 'fModeCustom', 'fModeEvent'].forEach(function (id) { $(id).addEventListener('change', syncCadenceFields); });
    ['fInterval', 'fUnit', 'fStart'].forEach(function (id) {
      $(id).addEventListener('input', syncCadenceFields); $(id).addEventListener('change', syncCadenceFields);
    });
    $('btnAddStep').addEventListener('click', function () {
      if (!draft) { return; }
      if (draft.checklist.length >= MAX_STEPS) { $('dlgErrors').textContent = 'Checklist is limited to ' + MAX_STEPS + ' steps.'; return; }
      draft.checklist.push({ id: randomId('s'), taskId: null, step: 'New step', leadRole: draft.leadRole || '', specificTo: null, externalParty: null });
      renderChecklistEditor();
      var inputs = $('checklistEditor').querySelectorAll('input[type="text"]');
      if (inputs.length) { inputs[inputs.length - 1].focus(); inputs[inputs.length - 1].select(); }
    });
    $('btnResetChecklist').addEventListener('click', function () {
      if (!draft || !draft.activityId) { return; }
      if (!window.confirm('Replace the checklist with the recommended steps for the selected regimes?')) { return; }
      draft.checklist = recommendedChecklist(ACT_BY_ID[draft.activityId], state.regimes);
      renderChecklistEditor();
    });
  }

  // ---------------------------------------------------------------------------
  // Downloads
  // ---------------------------------------------------------------------------
  function safeFileBase() {
    var base = (state.plan.name || 'compliance-plan').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(0, 60);
    return base || 'compliance-plan';
  }
  function download(filename, mime, text) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = el('a', { download: filename });
    a.href = url; // blob: URL created locally
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function exportJson() {
    download(safeFileBase() + '_config_' + todayLocal() + '.json', 'application/json', JSON.stringify(buildExportObject(), null, 2));
    $('exportMessages').textContent = 'Exported ' + state.records.length + ' record(s) to JSON.';
  }

  // ---------------------------------------------------------------------------
  // iCalendar (RFC 5545)
  // ---------------------------------------------------------------------------
  function icsEscape(s) {
    return String(s).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n');
  }
  function utf8Len(ch) {
    var c = ch.codePointAt(0);
    return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  function foldLine(line) {
    var out = [], cur = '', len = 0;
    Array.from(line).forEach(function (ch) {
      var l = utf8Len(ch);
      if (len + l > 75) { out.push(cur); cur = ' '; len = 1; }
      cur += ch; len += l;
    });
    out.push(cur);
    return out.join('\r\n');
  }
  function icsDate(s) { return s.replace(/-/g, ''); }
  function icsStamp() {
    var d = new Date();
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z';
  }
  function icsTimes(dateStr) {
    var p = state.plan;
    if (p.timing !== 'timed') {
      return { start: 'DTSTART;VALUE=DATE:' + icsDate(dateStr), end: 'DTEND;VALUE=DATE:' + icsDate(addDays(dateStr, 1)) };
    }
    var hm = p.time.split(':');
    var startMs = toUTC(dateStr) + (+hm[0]) * 3600000 + (+hm[1]) * 60000;
    var endMs = startMs + p.duration * 60000;
    function fmt(ms) { var d = new Date(ms); return '' + d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + '00'; }
    return { start: 'DTSTART:' + fmt(startMs), end: 'DTEND:' + fmt(endMs) }; // floating local time
  }
  function rrule(r) {
    var freq = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.unit];
    var parts = ['FREQ=' + freq];
    if (r.interval > 1) { parts.push('INTERVAL=' + r.interval); }
    if (r.weekdays) { parts.push('BYDAY=MO,TU,WE,TH,FR'); }
    if (isValidDate(state.plan.end)) {
      // RFC 5545 3.3.10: with a floating DTSTART, UNTIL must also be floating (no "Z").
      parts.push('UNTIL=' + icsDate(state.plan.end) + (state.plan.timing === 'timed' ? 'T235959' : ''));
    }
    return 'RRULE:' + parts.join(';');
  }
  function recordDescription(rec, res) {
    var act = rec.activityId ? ACT_BY_ID[rec.activityId] : null;
    var lines = [];
    if (act) {
      lines.push('Activity: ' + act.id + ' ' + act.activity);
      var reqs = act.framework_requirements.filter(function (f) { return state.regimes.indexOf(f.regime) !== -1; });
      if (reqs.length) { lines.push('Requirements: ' + reqs.map(function (f) { return f.framework + ' ' + f.requirement_ref; }).join('; ')); }
    } else { lines.push('Activity: custom'); }
    lines.push('Cadence: ' + cadenceLabel(res) + ' (' + res.source + ')');
    if (rec.reference) { lines.push('Reference: ' + rec.reference); }
    lines.push('Scope: ' + SCOPE_TYPE_LABELS[rec.scope.type] + (rec.scope.label ? ' - ' + rec.scope.label : ''));
    if (rec.scope.items.length) {
      var shown = rec.scope.items.slice(0, 50);
      lines.push('Scope items: ' + shown.join(', ') + (rec.scope.items.length > 50 ? ' (+' + (rec.scope.items.length - 50) + ' more)' : ''));
    }
    lines.push('Lead: ' + roleLabel(rec.leadRole) + (rec.assignee ? ' / ' + rec.assignee : ''));
    if (rec.checklist.length) {
      lines.push('');
      lines.push('Checklist:');
      rec.checklist.forEach(function (s, i) {
        lines.push('[ ] ' + (i + 1) + '. ' + s.step + (s.leadRole ? ' (' + s.leadRole + ')' : '') + (s.specificTo ? ' [' + s.specificTo + ']' : ''));
      });
    }
    if (rec.notes) { lines.push(''); lines.push('Notes: ' + rec.notes); }
    lines.push(''); lines.push('Generated by ' + APP_NAME + ' (' + (state.plan.name || '') + ').');
    return lines.join('\n');
  }
  function buildIcs() {
    var p = state.plan, stamp = icsStamp(), warnings = [], count = 0, unscheduled = 0;
    var L = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Security Timesavers//' + APP_NAME + ' ' + APP_VERSION + '//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEscape(p.name || 'Compliance cadence plan')
    ];
    state.records.forEach(function (rec) {
      if (!rec.enabled) { return; }
      var res = resolveCadence(rec);
      if (!res.scheduled) { unscheduled++; return; }
      var start = effectiveStart(rec, res);
      if (isValidDate(p.end) && start > p.end) { warnings.push('"' + rec.title + '" starts after the plan end date; skipped.'); return; }
      var sw = skipWarning(rec, res);
      if (sw) { warnings.push('"' + rec.title + '": ' + sw + ' (set a first due date on or before the 28th to avoid this).'); }
      var t = icsTimes(start);
      var cats = rec.activityId ? ACT_BY_ID[rec.activityId].regimes.filter(function (r) { return state.regimes.indexOf(r) !== -1; }) : [];
      cats.unshift('Compliance');
      var summary = '[Compliance] ' + rec.title + (rec.scope.label ? ' - ' + rec.scope.label : '');
      L.push('BEGIN:VEVENT');
      L.push('UID:' + rec.id + '@compliance-cadence-planner.local');
      L.push('DTSTAMP:' + stamp);
      L.push(t.start); L.push(t.end);
      L.push(rrule(res));
      L.push('SUMMARY:' + icsEscape(summary));
      L.push('DESCRIPTION:' + icsEscape(recordDescription(rec, res)));
      L.push('CATEGORIES:' + cats.map(icsEscape).join(','));
      L.push('TRANSP:TRANSPARENT');
      L.push('END:VEVENT');
      count++;
    });
    if (p.reminder && isValidDate(p.end)) {
      var t2 = icsTimes(p.end);
      L.push('BEGIN:VEVENT');
      L.push('UID:plan-review-' + icsDate(p.end) + '-' + safeFileBase().toLowerCase() + '@compliance-cadence-planner.local');
      L.push('DTSTAMP:' + stamp);
      L.push(t2.start); L.push(t2.end);
      L.push('SUMMARY:' + icsEscape('Review and update compliance cadence plan: ' + (p.name || '')));
      L.push('DESCRIPTION:' + icsEscape('The compliance cadence plan "' + (p.name || '') + '"' + (p.org ? ' for ' + p.org : '') +
        ' ends today. Re-import the configuration JSON into ' + APP_NAME + ', confirm applicable regimes, scopes, and cadences against current requirements, set a new end date, and re-export the calendar.'));
      L.push('CATEGORIES:Compliance,Plan review');
      L.push('END:VEVENT');
      count++;
    } else if (p.reminder && !isValidDate(p.end)) {
      warnings.push('End-date reminder not created because no plan end date is set.');
    }
    L.push('END:VCALENDAR');
    return { text: L.map(foldLine).join('\r\n') + '\r\n', count: count, unscheduled: unscheduled, warnings: warnings };
  }
  function exportIcs() {
    if (!isValidDate(state.plan.start)) { $('exportMessages').textContent = 'Set a valid plan start date first (step 2).'; return; }
    var r = buildIcs();
    download(safeFileBase() + '_' + todayLocal() + '.ics', 'text/calendar;charset=utf-8', r.text);
    var msg = 'Exported ' + r.count + ' calendar event(s).';
    if (r.unscheduled) { msg += '\n' + r.unscheduled + ' enabled event-driven record(s) were not scheduled.'; }
    if (r.warnings.length) { msg += '\n' + r.warnings.join('\n'); }
    $('exportMessages').textContent = msg;
  }

  // ---------------------------------------------------------------------------
  // Import
  // ---------------------------------------------------------------------------
  function importFile(file) {
    if (!file) { return; }
    if (file.size > MAX_IMPORT_BYTES) { $('exportMessages').textContent = 'File is larger than 5 MB; import refused.'; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var warnings = [];
      try {
        var text = String(reader.result || '');
        if (text.charCodeAt(0) === 0xFEFF) { text = text.slice(1); }
        var cfg = sanitizeConfig(safeParse(text), warnings);
        if (state.records.length && !window.confirm('Replace the current plan (' + state.records.length + ' records) with the imported configuration?')) { return; }
        state = cfg;
        renderAll(); changed();
        $('exportMessages').textContent = 'Imported ' + state.records.length + ' record(s).' + (warnings.length ? '\nWarnings:\n' + warnings.slice(0, 50).join('\n') + (warnings.length > 50 ? '\n…' : '') : '');
        toast('Configuration imported.');
      } catch (e) {
        $('exportMessages').textContent = 'Import failed: ' + cleanStr(e && e.message ? e.message : 'invalid JSON', 300);
      }
    };
    reader.onerror = function () { $('exportMessages').textContent = 'Could not read the file.'; };
    reader.readAsText(file);
  }

  // ---------------------------------------------------------------------------
  // Reports
  // ---------------------------------------------------------------------------
  function initReportDefaults() {
    if (!isValidDate($('repFrom').value)) { $('repFrom').value = state.plan.start; }
    if (!isValidDate($('repTo').value)) {
      $('repTo').value = isValidDate(state.plan.end) ? state.plan.end : addDays(addMonthsClamp(state.plan.start, 12), -1);
    }
  }
  function reportRange() {
    var f = $('repFrom').value, t = $('repTo').value, err = '';
    if (!isValidDate(f) || !isValidDate(t)) { err = 'Enter valid From and To dates.'; }
    else if (t < f) { err = 'To date must be on or after From date.'; }
    else if (dayDiff(f, t) > MAX_REPORT_DAYS) { err = 'Report range is limited to 36 months.'; }
    $('reportErrors').textContent = err;
    return err ? null : { from: f, to: t };
  }
  function isDailyRes(res) { return res.scheduled && res.unit === 'day' && res.interval === 1; }

  function collect(range, summarizeDaily) {
    var byDate = Object.create(null), daily = [], events = [];
    state.records.forEach(function (rec) {
      if (!rec.enabled) { return; }
      var res = resolveCadence(rec);
      if (!res.scheduled) { events.push({ rec: rec, res: res }); return; }
      if (summarizeDaily && isDailyRes(res)) { daily.push({ rec: rec, res: res }); return; }
      occurrences(rec, range.from, range.to).forEach(function (d) {
        (byDate[d] = byDate[d] || []).push({ rec: rec, res: res });
      });
    });
    var p = state.plan;
    if (p.reminder && isValidDate(p.end) && p.end >= range.from && p.end <= range.to) {
      (byDate[p.end] = byDate[p.end] || []).push({ reminder: true });
    }
    Object.keys(byDate).forEach(function (d) {
      byDate[d].sort(function (a, b) { return (a.reminder ? 1 : 0) - (b.reminder ? 1 : 0) || String(a.rec && a.rec.title).localeCompare(String(b.rec && b.rec.title)); });
    });
    return { byDate: byDate, daily: daily, events: events };
  }

  /** Records whose recurrence skips some months/years within the report range. */
  function skipNoteNode(range) {
    var items = [];
    state.records.forEach(function (rec) {
      if (!rec.enabled) { return; }
      var res = resolveCadence(rec);
      var sw = skipWarning(rec, res);
      if (!sw) { return; }
      var start = effectiveStart(rec, res);
      if (start > range.to || (isValidDate(state.plan.end) && start > state.plan.end)) { return; }
      items.push(rec.title + (rec.scope.label ? ' – ' + rec.scope.label : '') + ' (' + cadenceLabel(res) + ', first due ' + fmtDate(start) + '): ' + sw);
    });
    if (!items.length) { return null; }
    return el('div', { class: 'rep-skip' }, [
      el('strong', { text: 'Recurrence note: ' }),
      'per iCalendar (RFC 5545) rules, the following activities are not scheduled in periods that lack their due day. This matches the exported calendar.',
      el('ul', null, items.map(function (t) { return el('li', { text: t }); }))
    ]);
  }

  function reportHeader(root, subtitle, range) {
    var p = state.plan;
    root.appendChild(el('h1', { text: (p.name || 'Compliance cadence plan') + ' — ' + subtitle }));
    var meta = [];
    if (p.org) { meta.push('Organization: ' + p.org); }
    if (p.owner) { meta.push('Owner: ' + p.owner); }
    meta.push('Range: ' + fmtDate(range.from) + ' – ' + fmtDate(range.to));
    meta.push('Plan: ' + fmtDate(p.start) + (p.end ? ' – ' + fmtDate(p.end) : ' (no end date)'));
    meta.push('Regimes: ' + (state.regimes.length ? state.regimes.join(', ') : 'none selected'));
    meta.push('Generated: ' + new Date().toLocaleString());
    root.appendChild(el('div', { class: 'rep-meta', text: meta.join('  •  ') }));
  }
  function itemMeta(rec, res) {
    var act = rec.activityId ? ACT_BY_ID[rec.activityId] : null;
    var parts = [];
    parts.push(act ? act.id : 'Custom');
    parts.push(cadenceLabel(res));
    parts.push('Scope: ' + (rec.scope.label || SCOPE_TYPE_LABELS[rec.scope.type]));
    parts.push('Lead: ' + (rec.leadRole || 'Unassigned') + (rec.assignee ? ' / ' + rec.assignee : ''));
    if (act) {
      var rg = act.regimes.filter(function (r) { return state.regimes.indexOf(r) !== -1; });
      if (rg.length) { parts.push(rg.join(', ')); }
    }
    if (rec.reference) { parts.push('Ref: ' + rec.reference); }
    return parts.join(' • ');
  }
  function scopeItemsLine(rec) {
    if (!rec.scope.items.length) { return null; }
    var s = rec.scope.items.slice(0, 15).join(', ') + (rec.scope.items.length > 15 ? ' (+' + (rec.scope.items.length - 15) + ' more)' : '');
    return el('div', { class: 'm', text: 'Scope items: ' + s });
  }
  function checklistNode(rec) {
    if (!rec.checklist.length) { return null; }
    return el('ul', { class: 'cl' }, rec.checklist.map(function (s) {
      return el('li', { text: s.step + (s.leadRole ? ' (' + s.leadRole + ')' : '') + (s.specificTo ? ' [' + s.specificTo + ']' : '') });
    }));
  }
  function reminderNode() {
    return el('div', { class: 'rep-item' }, [
      el('div', { class: 't', text: 'Plan review reminder: review and update the compliance cadence plan' }),
      el('div', { class: 'm', text: 'Plan end date. Re-import the configuration, confirm regimes, scopes, and cadences, set a new end date, and re-export.' })
    ]);
  }
  function eventAppendix(root, events) {
    if (!events.length) { return; }
    root.appendChild(el('h2', { text: 'Event-driven activities (not scheduled)' }));
    var tb = el('tbody');
    events.forEach(function (x) {
      var trig = x.res.rec && x.res.rec.triggers.length ? x.res.rec.triggers.join('; ') : 'On triggering event';
      tb.appendChild(el('tr', null, [
        el('td', { text: x.rec.title + (x.rec.activityId ? ' (' + x.rec.activityId + ')' : '') }),
        el('td', { text: trig }),
        el('td', { text: x.rec.scope.label || SCOPE_TYPE_LABELS[x.rec.scope.type] }),
        el('td', { text: (x.rec.leadRole || 'Unassigned') + (x.rec.assignee ? ' / ' + x.rec.assignee : '') })
      ]));
    });
    root.appendChild(el('table', { class: 'rep' }, [
      el('thead', null, el('tr', null, [el('th', { text: 'Activity' }), el('th', { text: 'Triggers / deadlines' }), el('th', { text: 'Scope' }), el('th', { text: 'Lead' })])),
      tb
    ]));
  }
  function disclaimerNode() {
    return el('p', { class: 'rep-note', text: (CATALOG.disclaimer || '') + ' Cadences reflect this plan\'s configuration.' });
  }

  function renderDayReport() {
    var range = reportRange(); if (!range) { return false; }
    var withCl = $('repChecklist').checked, summarize = $('repSummarizeDaily').checked;
    var data = collect(range, summarize);
    var root = $('reportArea'); clear(root);
    reportHeader(root, 'Activities by day', range);
    var skip = skipNoteNode(range);
    if (skip) { root.appendChild(skip); }
    if (data.daily.length) {
      root.appendChild(el('h2', { text: 'Recurring daily activities' }));
      data.daily.forEach(function (x) {
        root.appendChild(el('div', { class: 'rep-item' }, [
          el('div', { class: 't', text: x.rec.title + ' — ' + cadenceLabel(x.res) + ' from ' + fmtDate(effectiveStart(x.rec, x.res)) }),
          el('div', { class: 'm', text: itemMeta(x.rec, x.res) }), scopeItemsLine(x.rec), withCl ? checklistNode(x.rec) : null
        ]));
      });
    }
    var dates = Object.keys(data.byDate).sort();
    if (!dates.length && !data.daily.length) { root.appendChild(el('p', { text: 'No scheduled activities in this range.' })); }
    dates.forEach(function (d) {
      var sec = el('section', { class: 'rep-day' }, [el('h3', { text: fmtDate(d, 'long') })]);
      data.byDate[d].forEach(function (x) {
        if (x.reminder) { sec.appendChild(reminderNode()); return; }
        sec.appendChild(el('div', { class: 'rep-item' }, [
          el('div', { class: 't', text: x.rec.title }),
          el('div', { class: 'm', text: itemMeta(x.rec, x.res) }),
          scopeItemsLine(x.rec),
          withCl ? checklistNode(x.rec) : null
        ]));
      });
      root.appendChild(sec);
    });
    if ($('repEventDriven').checked) { eventAppendix(root, data.events); }
    root.appendChild(disclaimerNode());
    return true;
  }

  function renderMonthReport() {
    var range = reportRange(); if (!range) { return false; }
    var summarize = $('repSummarizeDaily').checked;
    var data = collect(range, summarize);
    var root = $('reportArea'); clear(root);
    var headerBox = el('div');
    reportHeader(headerBox, 'Monthly view', range);
    var skip = skipNoteNode(range);
    if (skip) { headerBox.appendChild(skip); }
    var firstSection = true;
    var cur = range.from.slice(0, 8) + '01', guard = 0;
    var dowNames = [];
    var fmtDow = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
    for (var i = 0; i < 7; i++) { dowNames.push(fmtDow.format(new Date(Date.UTC(2023, 0, 1 + i)))); } // 2023-01-01 is a Sunday
    while (cur <= range.to && guard++ < 40) {
      var m = DATE_RE.exec(cur), y = +m[1], mo = +m[2] - 1;
      var sec = el('section', { class: 'month' });
      if (firstSection) { sec.appendChild(headerBox); firstSection = false; }
      sec.appendChild(el('h2', { text: fmtDate(cur, 'month') }));
      if (data.daily.length) {
        sec.appendChild(el('div', { class: 'legend', text: 'Daily / weekday activities (not shown in cells): ' + data.daily.map(function (x) { return x.rec.title + ' (' + cadenceLabel(x.res) + ')'; }).join('; ') }));
      }
      var thead = el('thead', null, el('tr', null, dowNames.map(function (n) { return el('th', { text: n }); })));
      var tb = el('tbody');
      var firstDow = weekday(cur), dim = daysInMonth(y, mo);
      var cells = Math.ceil((firstDow + dim) / 7) * 7, tr = null;
      for (var c = 0; c < cells; c++) {
        if (c % 7 === 0) { tr = el('tr'); tb.appendChild(tr); }
        var dayNum = c - firstDow + 1;
        if (dayNum < 1 || dayNum > dim) { tr.appendChild(el('td', { class: 'out' })); continue; }
        var ds = y + '-' + pad2(mo + 1) + '-' + pad2(dayNum);
        var inRange = ds >= range.from && ds <= range.to;
        var td = el('td', { class: inRange ? '' : 'out' }, el('span', { class: 'dn', text: String(dayNum) }));
        var list = inRange ? (data.byDate[ds] || []) : [];
        list.slice(0, 6).forEach(function (x) {
          if (x.reminder) { td.appendChild(el('span', { class: 'ev', text: 'Plan review reminder', title: 'Review and update compliance cadence plan' })); return; }
          var txt = x.rec.title + (x.rec.scope.label ? ' – ' + x.rec.scope.label : '');
          td.appendChild(el('span', { class: 'ev' + (isDailyRes(x.res) ? ' daily' : ''), text: txt, title: txt }));
        });
        if (list.length > 6) { td.appendChild(el('span', { class: 'ev', text: '+' + (list.length - 6) + ' more' })); }
        tr.appendChild(td);
      }
      sec.appendChild(el('table', { class: 'cal' }, [thead, tb]));
      root.appendChild(sec);
      cur = addMonthsClamp(cur, 1);
    }
    if ($('repEventDriven').checked && data.events.length) {
      var app = el('section', { class: 'month' });
      eventAppendix(app, data.events);
      app.appendChild(disclaimerNode());
      root.appendChild(app);
    } else {
      root.appendChild(disclaimerNode());
    }
    return true;
  }

  function printReport(kind) {
    var ok = kind === 'month' ? renderMonthReport() : renderDayReport();
    if (!ok) { return; }
    document.body.classList.remove('print-day', 'print-month');
    document.body.classList.add(kind === 'month' ? 'print-month' : 'print-day');
    setTimeout(function () { window.print(); }, 50);
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------
  function renderAll() {
    renderRegimes(); renderPlan(); renderCatalog(); renderRecords(); renderRecoveryCard();
    $('repFrom').value = ''; $('repTo').value = '';
  }

  function bindRecovery() {
    $('btnDownloadRecovery').addEventListener('click', function () {
      var src = recoverySource();
      if (!src || !src.raw) { return; }
      var raw = src.raw;
      if (src.key === RECOVERY_KEY) {
        try { var o = JSON.parse(src.raw); if (typeof o.data === 'string') { raw = o.data; } } catch (e) { /* keep wrapper */ }
      }
      download('ccp_recovery_' + todayLocal() + '.txt', 'text/plain;charset=utf-8', raw);
      $('exportMessages').textContent = 'Recovery copy downloaded as plain text. If it is valid configuration JSON, fix any errors and import it; otherwise keep it for reference.';
    });
    $('btnDiscardRecovery').addEventListener('click', function () {
      if (!window.confirm('Permanently discard the unrestorable saved plan? Download it first if you may need it.')) { return; }
      try { window.localStorage.removeItem(RECOVERY_KEY); } catch (e) { /* storage unavailable */ }
      if (autosaveBlocked) { autosaveBlocked = false; }
      restoreNote = '';
      renderRecoveryCard();
      setStatus('Recovery copy discarded', false);
      changed();
    });
  }

  function init() {
    if (!window.crypto || !window.crypto.getRandomValues) {
      document.body.textContent = 'This browser lacks required Web Crypto support.';
      return;
    }
    loadSaved();
    var cav = $('caveatList');
    (CATALOG.caveats || []).concat(CATALOG.disclaimer ? [CATALOG.disclaimer] : []).forEach(function (c) { cav.appendChild(el('li', { text: c })); });

    TABS.forEach(function (t, idx) {
      var b = $('tab-' + t);
      b.addEventListener('click', function () { showTab(t); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          var n = TABS[(idx + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
          showTab(n); $('tab-' + n).focus(); e.preventDefault();
        }
      });
    });
    $('btnSelectAllRegimes').addEventListener('click', function () { state.regimes = REGIMES.slice(); renderRegimes(); changed(); });
    $('btnClearRegimes').addEventListener('click', function () { state.regimes = []; renderRegimes(); changed(); });

    bindPlan();
    bindEditor();
    bindRecovery();

    $('catalogFilter').addEventListener('input', renderCatalog);
    $('btnAddCustom').addEventListener('click', function () { openEditor(null, null); });
    $('btnAddAllApplicable').addEventListener('click', function () {
      var added = 0;
      CATALOG.activities.forEach(function (a) {
        if (!activityApplicable(a, state.regimes)) { return; }
        if (state.records.some(function (r) { return r.activityId === a.id; })) { return; }
        if (state.records.length >= MAX_RECORDS) { return; }
        state.records.push(newRecordFromActivity(a)); added++;
      });
      renderCatalog(); renderRecords(); changed();
      toast(added + ' record(s) added with recommended cadence and checklist.');
    });

    $('btnExportJson').addEventListener('click', exportJson);
    $('btnExportIcs').addEventListener('click', exportIcs);
    $('importFile').addEventListener('change', function () {
      var f = $('importFile').files && $('importFile').files[0];
      importFile(f);
      $('importFile').value = '';
    });
    $('btnReset').addEventListener('click', function () {
      if (autosaveBlocked) { $('exportMessages').textContent = 'An unrestorable saved plan is being protected. Download or discard the recovery copy first.'; return; }
      if (!window.confirm('Clear the current plan and the autosaved copy in this browser? Export first if you need to keep it. (Any recovery copy is kept.)')) { return; }
      try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
      state = defaultState(); renderAll(); $('exportMessages').textContent = 'New plan started.';
      setStatus('', false);
    });

    $('reportForm').addEventListener('submit', function (e) { e.preventDefault(); });
    $('btnPreviewDay').addEventListener('click', renderDayReport);
    $('btnPreviewMonth').addEventListener('click', renderMonthReport);
    $('btnPrintDay').addEventListener('click', function () { printReport('day'); });
    $('btnPrintMonth').addEventListener('click', function () { printReport('month'); });
    window.addEventListener('afterprint', function () { document.body.classList.remove('print-day', 'print-month'); });

    renderAll();
    showTab('frameworks');
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); } else { init(); }
})();
