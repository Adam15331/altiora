// @ts-check
/* global require -- Node only: the browser loads the dependencies as globals */
/* ═══════════════════════════════════════════════════════════════
 * Altiora — requirements-view.js
 *
 * Renders a course's admissions requirements for the current cycle as
 * a structured panel: one card per category, tinted by its verification
 * status, with the requirement as a list and a footer carrying the
 * status badge, last-verified date and source links. Qualification
 * categories (A-Level, IB) render their structured fields — grades or
 * points, subjects, detail — as a small definition list in the row. Pure: data in, HTML
 * out — no requirement value or category label lives here; they come
 * from data/requirements/config.js and the cycle data files.
 *
 * Every row is rendered from a typed requirement record
 * (requirement-records.js): raw rows passed in are converted first, so
 * the panel never shows a value the record model would not hold. The
 * badge, date and source links are the shared trust components
 * (trust-ui.js).
 *
 * Browser: classic script (after requirement-records.js and trust-ui.js),
 * exposes `AltioraRequirementsView`. Node (tests): module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/** @typedef {import('./data/requirements/config.js').RequirementsConfig} RequirementsConfig */
/** @typedef {import('./data/requirements/config.js').RequirementEntry} RequirementEntry */
/** @typedef {import('./data/requirements/config.js').CourseRequirementRecord} CourseRequirementRecord */
/** @typedef {import('./data/requirements/config.js').RequirementCategory} RequirementCategory */
/** @typedef {import('./requirement-records.js').RequirementRecord} RequirementRecord */

(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {any} */ const IbHl = node ? require('./ib-hl.js') : root.AltioraIbHl;
  /** @type {typeof import('./requirement-records.js')} */
  const Records = typeof module !== 'undefined' && module.exports ? require('./requirement-records.js') : root.AltioraRequirementRecords;
  /** @type {typeof import('./trust-ui.js')} */
  const UI = typeof module !== 'undefined' && module.exports ? require('./trust-ui.js') : root.AltioraTrustUI;
  const { esc, formatDate, STATUS_LABEL } = UI;

  const NONE_TEXT = Records.NONE_TEXT;
  const UNVERIFIED_TEXT = 'Not verified — check the official source';
  const NOT_APPLICABLE_TEXT = Records.NOT_APPLICABLE_TEXT;
  const NOT_RECORDED_TEXT = 'Not recorded';
  const WITHHELD_TEXT = 'Not shown — see note';
  const { SUBJECT_FACTS, TEXT_FACTS, RULE_LABEL, MATHS_LABEL, ASK_LABEL, boundaryLabel, rulesText, asksText, boundaryText, degreeText } = Records;

  /** @param {string} url */
  const isUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url);

  /** The row status a record is shown with (CSS modifier and label key). @param {RequirementRecord} r */
  const shownStatus = r => Records.ROW_FROM_STATUS[Records.displayStatus(r)];

  /**
   * Anything callers pass — a typed record, a raw row, or nothing — as a
   * typed record, so every render goes through the record model.
   * @param {any} x  @param {RequirementCategory} [category]
   * @returns {RequirementRecord}
   */
  function asRecord(x, category) {
    if (x && typeof x === 'object' && 'verificationStatus' in x) return x;
    const cat = category ?? { id: 'requirement', label: '', requirementType: 'interview-portfolio-other' };
    return Records.toRecord({ cycle: '', cycleLabel: '', course: { id: '' }, category: /** @type {any} */ (cat), entry: x ?? null });
  }

  /**
   * A course's records from either a records array or a raw cycle record.
   * @param {RequirementRecord[] | Record<string, RequirementEntry> | null | undefined} x
   * @param {RequirementCategory[]} [categories]
   * @returns {RequirementRecord[]}
   */
  function asRecords(x, categories) {
    if (Array.isArray(x)) return x;
    if (categories) return categories.map(cat => asRecord(x?.[cat.id] ?? null, cat));
    return Object.entries(x ?? {}).map(([id, e]) => asRecord(e, /** @type {any} */ ({ id, label: id })));
  }

  /** Card footer: badge, date and sources for a checked record. @param {RequirementRecord} r */
  function metaHtml(r) {
    const sources = UI.sourceLinksHtml(r.sources);
    return `<div class="reqs__meta">${UI.statusBadgeHtml(shownStatus(r), { hasSource: !!r.sourceUrl })}${UI.lastCheckedHtml(r.lastChecked, { prefix: '' })}${r.entry?.reviewed ? '<span class="reqs__date" data-source-reviewed>Read on the official page by an independent reviewer, not by Altiora</span>' : ''}${r.entry?.entryYearUnknown ? '<span class="reqs__date" data-source-year>The page doesn’t say which entry year it’s for</span>' : ''}${r.entry?.sourceEntryYear ? `<span class="reqs__date" data-source-year>The source is for ${esc(r.entry.sourceEntryYear)} entry</span>` : ''}${sources ? `<span class="reqs__sources">${sources}</span>` : ''}</div>`;
  }

  /** Split on "; " outside parentheses, so "(min 720 RW; 650 M)" stays whole. @param {string} s */
  function splitTopLevel(s) {
    const parts = [];
    let depth = 0, start = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ';' && s[i + 1] === ' ' && depth === 0) { parts.push(s.slice(start, i)); start = i + 2; }
    }
    parts.push(s.slice(start));
    return parts.map(x => x.trim()).filter(Boolean);
  }

  /**
   * One requirement item. Presentation only — the words are the data's:
   * a short "Label: value" item shows its label in bold, and a value that
   * lists several things ("IELTS 7.5; TOEFL 102; …") becomes a sub-list.
   * @param {string} item
   */
  function itemHtml(item) {
    const m = /^([^:;()]{2,48}): (.+)$/s.exec(item);
    if (!m) return `<li>${esc(item)}</li>`;
    const [, label, value] = m;
    const parts = splitTopLevel(value);
    const body = parts.length > 1
      ? `<ul class="reqs__sublist">${parts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
      : ` ${esc(value)}`;
    return `<li><span class="reqs__item-label">${esc(label)}:</span>${body}</li>`;
  }

  /** @param {string} label @param {string} valueHtml @param {boolean} [muted] */
  const factHtml = (label, valueHtml, muted = false) =>
    `<div class="reqs__fact"><dt>${esc(label)}</dt><dd${muted ? ' class="reqs__fact-empty"' : ''}>${valueHtml}</dd></div>`;

  /**
   * The grade / points line: the held value, or an explicit "not recorded"
   * / "not shown" — absent data never renders as if it were a value.
   * @param {RequirementCategory} category @param {RequirementEntry} entry
   */
  function scoreFact(category, entry) {
    const label = category.scoreLabel ?? 'Grades';
    if (entry.boundary) return factHtml(boundaryLabel(entry), esc(boundaryText(entry)));
    if (entry.typicalOffer) return factHtml(label, esc(entry.typicalOffer));
    if (entry.overallScore != null) return factHtml(label, `${esc(entry.overallScore)} points`);
    const withheld = (entry.withheld ?? []).some(w => w === 'typicalOffer' || w === 'overallScore');
    return factHtml(label, withheld ? WITHHELD_TEXT : NOT_RECORDED_TEXT, true);
  }

  /** @param {RequirementCategory} category @param {RequirementEntry} entry */
  function qualificationFactsHtml(category, entry) {
    const facts = [scoreFact(category, entry)];
    const subjects = /** @type {Record<string, Array<{name: string}>>} */ (entry.subjects ?? {});
    for (const [group, label] of SUBJECT_FACTS) {
      const list = subjects[/** @type {string} */ (group)];
      if (list?.length) facts.push(factHtml(label, esc(list.map(x => x.name).join(', '))));
    }
    if (entry.maths) facts.push(factHtml(MATHS_LABEL, esc(IbHl.mathsText(entry.maths))));
    if (rulesText(entry)) facts.push(factHtml(RULE_LABEL, esc(rulesText(entry, category.id === 'ib' || undefined))));
    if (asksText(entry)) facts.push(factHtml(ASK_LABEL, esc(asksText(entry))));
    for (const [key, label] of TEXT_FACTS) {
      const v = entry[key];
      if (typeof v === 'string' && v) facts.push(factHtml(label, esc(v)));
      else if (key === 'detail' && entry.withheld?.includes('detail')) facts.push(factHtml(label, WITHHELD_TEXT, true));
    }
    if (entry.otherDegree) facts.push(factHtml(`${entry.otherDegree.degree.name} (${entry.otherDegree.degree.code})`, esc(degreeText(entry.otherDegree))));
    return `<dl class="reqs__facts">${facts.join('')}</dl>`;
  }

  /**
   * One category row, from its record.
   * @param {RequirementCategory} category
   * @param {RequirementRecord} record
   * @param {string | null} fallbackUrl  official page to point unverified rows at
   */
  function rowHtml(category, record, fallbackUrl) {
    const status = shownStatus(record);
    const entry = /** @type {RequirementEntry} */ (record.entry);
    const note = record.conditions ? `<p class="reqs__note">${esc(record.conditions)}</p>` : '';
    let content, footer;
    if (status === 'unverified') {
      const check = fallbackUrl && isUrl(fallbackUrl)
        ? `Check the ${UI.sourceLinkHtml({ url: fallbackUrl, label: 'official course page' })}.`
        : 'Check with the university.';
      content = `
          <p class="reqs__text reqs__text--muted">${UI.insufficientDataHtml()}. ${check}</p>
          ${record.recorded ? `<p class="reqs__recorded">Previously recorded, not verified: ${esc(record.recorded)}</p>` : ''}`;
      footer = `<div class="reqs__meta">${UI.statusBadgeHtml('unverified')}</div>`;
    } else if (status === 'notApplicable') {
      content = `<p class="reqs__text">${NOT_APPLICABLE_TEXT}</p>`;
      footer = metaHtml(record);
    } else {
      content = category.kind === 'qualification'
        ? qualificationFactsHtml(category, entry)
        : entry.none
          ? `<p class="reqs__text">${NONE_TEXT}</p>`
          : `<ul class="reqs__items">${(entry.items ?? []).map(itemHtml).join('')}</ul>`;
      footer = metaHtml(record);
    }
    return `
      <div class="reqs__row reqs__row--${esc(status)}" data-req-category="${esc(category.id)}"${/^[^:]+:[^:]+:/.test(record.id ?? '') ? ` data-requirement-id="${esc(record.id)}"` : ''}>
        <dt class="reqs__label">${esc(category.label)}</dt>
        <dd class="reqs__value">
          <div class="reqs__body">${content}
          ${note}</div>
          ${footer}
        </dd>
      </div>`;
  }

  /**
   * The full panel.
   * @param {object} p
   * @param {RequirementRecord[] | null} [p.records]  the course's typed records
   * @param {CourseRequirementRecord | null} [p.record]  or a raw cycle record (converted to records)
   * @param {RequirementCategory[]} p.categories
   * @param {string} p.cycleLabel        e.g. "2027 entry"
   * @param {string | null} [p.fallbackUrl]
   * @param {string} [p.extraRows]  further rows (already HTML), e.g. the
   *   Interview row; display only, never counted in the verified tally
   */
  function panelHtml({ records = null, record = null, categories, cycleLabel, fallbackUrl = null, extraRows = '' }) {
    const list = records ?? asRecords(record, categories);
    const byCat = new Map(list.map(r => [r.category, r]));
    const recs = categories.map(cat => byCat.get(cat.id) ?? asRecord(null, cat));
    const rows = categories.map((cat, i) => rowHtml(cat, recs[i], fallbackUrl)).join('') + extraRows;
    const verified = recs.filter(r => shownStatus(r) === 'verified').length;
    // A qualification that is not an entry route has nothing to verify.
    const applicable = recs.filter(r => shownStatus(r) !== 'notApplicable').length;
    return `
    <details class="reqs">
      <summary class="reqs__summary">
        <span class="reqs__title">Entry requirements</span>
        <span class="reqs__cycle">${esc(cycleLabel)}</span>
        <span class="reqs__tally">${verified} of ${applicable} verified</span>
      </summary>
      <dl class="reqs__list">${rows}</dl>
      <p class="reqs__foot">Requirements change every year. Always confirm them on the university's official page before you apply.</p>
      ${UI.whatThisMeansHtml()}
    </details>`;
  }

  /**
   * The value of a checked entry as one line, without its status (the
   * new-cycle carry-forward). The record model's value; '' when none.
   * @param {RequirementEntry} entry
   */
  function entryValue(entry) {
    return Records.valueOf(entry && entry.status === 'unverified' ? { ...entry, status: 'verified' } : entry) ?? '';
  }

  /**
   * One-line plain text for a record (CSV export, copy-to-clipboard).
   * @param {RequirementRecord | RequirementEntry | null | undefined} recordOrEntry
   */
  function entryText(recordOrEntry) {
    const r = asRecord(recordOrEntry);
    const status = shownStatus(r);
    if (status === 'unverified' || r.value == null) return UNVERIFIED_TEXT;
    const word = status === 'partial' ? 'partly verified' : status === 'notApplicable' ? 'checked' : 'verified';
    return `${r.value} (${word} ${formatDate(r.lastChecked)})`;
  }

  /**
   * Look up a course's record in a cycle registry.
   * @param {Record<string, {courses: Record<string, CourseRequirementRecord>}>} cycles
   * @param {string} cycleId @param {string} courseId
   * @returns {CourseRequirementRecord | null}
   */
  function recordFor(cycles, cycleId, courseId) {
    return cycles?.[cycleId]?.courses?.[courseId] ?? null;
  }

  /**
   * A course's verification status from its records (requirement-records.js
   * courseStatus): "verified" when no record is partly verified or
   * unverified, "unverified" when none has been checked (or there are none),
   * else "partial".
   * @param {RequirementRecord[] | Record<string, RequirementEntry> | null | undefined} records
   * @returns {'verified' | 'partial' | 'unverified'}
   */
  function courseVerificationStatus(records) {
    const s = Records.courseStatus(asRecords(records));
    return s === 'needs-review' ? 'partial' : s;
  }

  // The row for each qualification system's own grades. Singapore A-Levels
  // have no row of their own in the data, so only the subject row decides.
  /** @type {Record<string, string>} */
  const QUALIFICATION_ROW = { UK_A_Level: 'aLevel', IB: 'ib', US_AP: 'otherQualifications', HK_DSE: 'otherQualifications' };

  /**
   * The rows that decide a verdict for a student on `system`: subject
   * prerequisites, plus the row for the student's own qualification.
   * @param {string | null | undefined} system
   * @returns {string[]}
   */
  function drivingRows(system) {
    const own = system ? QUALIFICATION_ROW[system] : undefined;
    return own ? ['subjectPrerequisites', own] : ['subjectPrerequisites'];
  }

  /**
   * What a target's requirement record says about checking, for one student:
   * the course's verification status, the most recent date any row was
   * checked, and whether a verdict may be shown. No verdict when a row that
   * decides it (drivingRows) is missing or not verified: partly verified
   * counts as checked and carries its own badge.
   * @param {RequirementRecord[] | Record<string, RequirementEntry> | null | undefined} records
   * @param {string | null | undefined} system
   * @returns {{status: 'verified' | 'partial' | 'unverified', lastChecked: string | null, verdictAllowed: boolean, uncheckedRows: string[]}}
   */
  function targetCheck(records, system) {
    const recs = asRecords(records);
    const byCat = new Map(recs.map(r => [r.category, r]));
    const uncheckedRows = drivingRows(system).filter(id => {
      const r = byCat.get(id);
      return !r || shownStatus(r) === 'unverified';
    });
    return {
      status: courseVerificationStatus(recs),
      lastChecked: Records.lastCheckedOf(recs),
      verdictAllowed: uncheckedRows.length === 0,
      uncheckedRows,
    };
  }

  const api = { panelHtml, rowHtml, entryText, entryValue, recordFor, asRecords, courseVerificationStatus, formatDate, drivingRows, targetCheck, STATUS_LABEL, NONE_TEXT, UNVERIFIED_TEXT, NOT_APPLICABLE_TEXT, NOT_RECORDED_TEXT, WITHHELD_TEXT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraRequirementsView = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
