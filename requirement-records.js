// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — requirement-records.js
 *
 * The typed requirement record: ONE shape for every admissions
 * requirement the site shows. Each record is one course × one category
 * of the current cycle (data/requirements/<cycle>.js), joined with the
 * course it belongs to (data/courseRequirements.js) and the category's
 * requirement type (data/requirements/config.js):
 *
 *   id, institution, course, requirement type, requirement value,
 *   sources (URL + official/secondary), verification status,
 *   last-checked date, conditions/notes.
 *
 * Rules the model keeps, whatever the data says:
 *   - A record whose row has not been checked against a source has NO
 *     value (`value: null`). Nothing here infers or fills one in; the UI
 *     shows INSUFFICIENT_DATA_TEXT instead.
 *   - A record counts as "verified" or "needs-review" only with at least
 *     one source URL and a last-checked date; otherwise it is reported as
 *     "unverified" (displayStatus) and listed by recordProblems().
 *
 * Every read of requirement rows for display goes through here
 * (requirements-view.js, main.js, the course-page generator, the
 * coverage copy). The matching engine is separate: it reads its own
 * copy in data/courseRequirements.js, and `npm run validate` fails if
 * that copy disagrees with the checked rows.
 *
 * Browser: classic script, exposes `AltioraRequirementRecords`.
 * Node (tests, generators): module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/** @typedef {import('./data/requirements/config.js').RequirementsConfig} RequirementsConfig */
/** @typedef {import('./data/requirements/config.js').RequirementEntry} RequirementEntry */
/** @typedef {import('./data/requirements/config.js').RequirementCategory} RequirementCategory */
/** @typedef {import('./data/requirements/config.js').RequirementType} RequirementType */
/** @typedef {import('./data/requirements/config.js').CourseRequirementRecord} CourseRequirementRecord */

/**
 * @typedef {'verified' | 'needs-review' | 'unverified' | 'not-applicable'} RecordStatus
 *   verified       — every part of the row was confirmed on the source.
 *   needs-review   — the row was checked, but part of it could not be
 *                    confirmed (the data's "partial"); its note says what.
 *   unverified     — not checked against a source: no value is shown.
 *   not-applicable — checked: this qualification is not an entry route.
 *
 * @typedef {'official' | 'secondary'} SourceType
 *
 * @typedef {object} RecordSource
 * @property {string} url
 * @property {string} label
 * @property {SourceType} type
 *
 * @typedef {object} RequirementRecord
 * @property {string} id              `<cycle>:<courseId>:<category>` — stable.
 * @property {string} cycle           e.g. "2027"
 * @property {string} cycleLabel      e.g. "2027 entry"
 * @property {number | null} entryYear The entry year the source states: the cycle's, or an
 *                                    earlier one when the row says so (`sourceEntryYear`).
 * @property {string} courseId
 * @property {string} institution     The university, as the course record names it.
 * @property {string} course          The course name.
 * @property {string} category        Category id (config.categories).
 * @property {string} categoryLabel
 * @property {RequirementType} requirementType
 * @property {string | null} value    One line, as the row holds it; null = insufficient verified data.
 * @property {RecordSource[]} sources Every source with a usable http(s) URL.
 * @property {string | null} sourceUrl   The first source's URL.
 * @property {SourceType | null} sourceType  'official' if any source is official.
 * @property {RecordStatus} verificationStatus  As the data states it.
 * @property {string | null} lastChecked  ISO date the source was last read.
 * @property {string | null} conditions   The row's caveat / note, if any.
 * @property {string[]} quotes        Verbatim snippets from the source(s).
 * @property {string | null} recorded A value previously held WITHOUT a source (unverified rows only);
 *                                    never the record's value.
 * @property {RequirementEntry | null} entry  The raw row, for structured rendering only.
 */

(function (/** @type {any} */ root) {
  const INSUFFICIENT_DATA_TEXT = 'Insufficient verified data';
  const NONE_TEXT = 'None listed on the official source';
  const NOT_APPLICABLE_TEXT = 'Not an entry route for this course';

  /** @type {Record<string, RecordStatus>} */
  const STATUS_FROM_ROW = { verified: 'verified', partial: 'needs-review', unverified: 'unverified', notApplicable: 'not-applicable' };
  /** @type {Record<RecordStatus, RequirementEntry['status']>} */
  const ROW_FROM_STATUS = { 'verified': 'verified', 'needs-review': 'partial', 'unverified': 'unverified', 'not-applicable': 'notApplicable' };

  /** @type {RequirementType[]} */
  const REQUIREMENT_TYPES = ['test-score', 'language-test', 'admissions-test', 'subject-requirement', 'qualification-grade', 'other-qualification', 'interview-portfolio-other'];

  // Structured fields of a qualification row, in display order (shared with requirements-view.js).
  /** @type {Array<[string, string]>} */
  const SUBJECT_FACTS = [
    ['required', 'Required subjects'],
    ['preferred', 'Preferred subjects'],
    ['higherLevel', 'Higher Level'],
    ['standardLevel', 'Standard Level'],
    ['excluded', 'Not accepted'],
  ];
  /** @type {Array<[keyof RequirementEntry, string]>} */
  const TEXT_FACTS = [
    ['ucasTariff', 'UCAS points'],
    ['detail', 'Details'],
    ['practicalEndorsement', 'Practical endorsement'],
    ['contextualOffer', 'Contextual offer'],
    ['coreNote', 'TOK / EE / CAS'],
    ['testsInterview', 'Tests / interview'],
  ];

  /** @param {unknown} url */
  const isUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url);
  /** @param {unknown} d */
  const isIsoDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

  /**
   * The value of a checked row as one line, exactly as the row holds it.
   * Unchecked rows have no value: this returns null for them.
   * @param {RequirementEntry | null | undefined} entry
   * @returns {string | null}
   */
  function valueOf(entry) {
    if (!entry || entry.status === 'unverified') return null;
    if (entry.status === 'notApplicable') return `Not applicable — ${entry.note ?? NOT_APPLICABLE_TEXT}`;
    if (entry.none) return NONE_TEXT;
    if (entry.items) return entry.items.join('; ');
    const parts = [];
    if (entry.typicalOffer) parts.push(entry.typicalOffer);
    if (entry.overallScore != null) parts.push(`${entry.overallScore} points`);
    const subjects = /** @type {Record<string, Array<{name: string}>>} */ (entry.subjects ?? {});
    for (const [group, label] of SUBJECT_FACTS) {
      const list = subjects[group];
      if (list?.length) parts.push(`${label}: ${list.map(x => x.name).join(', ')}`);
    }
    for (const [key, label] of TEXT_FACTS) {
      const v = entry[key];
      if (typeof v === 'string' && v) parts.push(`${label}: ${v}`);
    }
    return parts.join('; ') || (entry.accepted === 'yes' ? 'Accepted' : null);
  }

  /**
   * Build one record.
   * @param {object} p
   * @param {string} p.cycle  @param {string} p.cycleLabel
   * @param {{id: string, university?: string, name?: string}} p.course
   * @param {RequirementCategory} p.category
   * @param {RequirementEntry | null | undefined} p.entry
   * @returns {RequirementRecord}
   */
  function toRecord({ cycle, cycleLabel, course, category, entry }) {
    const row = entry ?? null;
    const status = STATUS_FROM_ROW[row?.status ?? 'unverified'] ?? 'unverified';
    const checked = status !== 'unverified';
    /** @type {RecordSource[]} */
    const sources = checked
      ? (row?.sources ?? []).filter(s => isUrl(s?.url)).map(s => ({ url: s.url, label: s.label || 'Source', type: s.type === 'secondary' ? 'secondary' : 'official' }))
      : [];
    const quotes = checked ? [row?.sourceSnippet ?? []].flat().filter(q => typeof q === 'string' && q) : [];
    return {
      id: `${cycle}:${course.id}:${category.id}`,
      cycle,
      cycleLabel,
      entryYear: Number(row?.sourceEntryYear ?? cycle) || null,
      courseId: course.id,
      institution: course.university ?? '',
      course: course.name ?? '',
      category: category.id,
      categoryLabel: category.label,
      requirementType: category.requirementType ?? 'interview-portfolio-other',
      value: checked ? valueOf(row) : null,
      sources,
      sourceUrl: sources[0]?.url ?? null,
      sourceType: !sources.length ? null : sources.some(s => s.type === 'official') ? 'official' : 'secondary',
      verificationStatus: status,
      lastChecked: checked && isIsoDate(row?.lastVerified) ? /** @type {string} */ (row?.lastVerified) : null,
      conditions: row?.note || null,
      quotes,
      recorded: !checked && row?.recorded ? row.recorded : null,
      entry: row,
    };
  }

  /**
   * Every record for one course in a cycle, in the config's category order.
   * A course with no row for a category still gets a record: unverified,
   * with no value.
   * @param {object} p
   * @param {RequirementsConfig} p.config
   * @param {{cycle: string, label: string, courses: Record<string, CourseRequirementRecord>} | null | undefined} p.cycle
   * @param {{id: string, university?: string, name?: string}} p.course
   * @returns {RequirementRecord[]}
   */
  function recordsFor({ config, cycle, course }) {
    const rows = cycle?.courses?.[course.id] ?? null;
    return (config?.categories ?? []).map(category => toRecord({
      cycle: cycle?.cycle ?? config?.currentCycle ?? '',
      cycleLabel: cycle?.label ?? '',
      course,
      category,
      entry: rows?.[category.id],
    }));
  }

  /**
   * The status a record may be SHOWN with. A checked record that has lost
   * its source URL or date is shown as unverified: "verified" never
   * appears without a source.
   * @param {RequirementRecord | null | undefined} r
   * @returns {RecordStatus}
   */
  function displayStatus(r) {
    if (!r) return 'unverified';
    if (r.verificationStatus === 'unverified') return 'unverified';
    if (!r.sourceUrl || !r.lastChecked) return 'unverified';
    if (r.verificationStatus === 'verified' && r.sourceType !== 'official') return 'needs-review';
    return r.verificationStatus;
  }

  /**
   * Why a record is incomplete — empty when it is complete. A checked
   * record needs a source URL and a last-checked date; a verified record
   * needs an official source; an unchecked record never carries a value.
   * @param {RequirementRecord} r
   * @returns {string[]}
   */
  function recordProblems(r) {
    const out = [];
    if (!Object.prototype.hasOwnProperty.call(ROW_FROM_STATUS, r.verificationStatus)) out.push(`unknown verification status ${JSON.stringify(r.verificationStatus)}`);
    if (!REQUIREMENT_TYPES.includes(r.requirementType)) out.push(`unknown requirement type ${JSON.stringify(r.requirementType)}`);
    if (!r.id || !r.courseId || !r.institution || !r.course) out.push('missing id, institution or course');
    if (r.verificationStatus === 'unverified') {
      if (r.value != null) out.push('an unverified record carries a value');
      return out;
    }
    if (!r.sourceUrl) out.push('checked record has no source URL');
    if (!r.lastChecked) out.push('checked record has no last-checked date');
    if (r.verificationStatus === 'verified' && r.sources.length && r.sourceType !== 'official') out.push('verified record has no official source');
    if (r.value == null || r.value === '') out.push('checked record has no value');
    return out;
  }

  /**
   * A course's overall status from its records: "verified" when every
   * record that applies is verified, "unverified" when none was checked,
   * otherwise "needs-review".
   * @param {RequirementRecord[] | null | undefined} records
   * @returns {'verified' | 'needs-review' | 'unverified'}
   */
  function courseStatus(records) {
    const shown = (records ?? []).map(displayStatus);
    if (shown.every(s => s === 'unverified')) return 'unverified';
    return shown.some(s => s === 'needs-review' || s === 'unverified') ? 'needs-review' : 'verified';
  }

  /** The most recent last-checked date across records, or null. @param {RequirementRecord[] | null | undefined} records */
  function lastCheckedOf(records) {
    const dates = (records ?? []).map(r => r.lastChecked).filter(isIsoDate).sort();
    return dates.length ? /** @type {string} */ (dates[dates.length - 1]) : null;
  }

  const api = {
    toRecord, recordsFor, valueOf, displayStatus, recordProblems, courseStatus, lastCheckedOf,
    STATUS_FROM_ROW, ROW_FROM_STATUS, REQUIREMENT_TYPES, SUBJECT_FACTS, TEXT_FACTS,
    INSUFFICIENT_DATA_TEXT, NONE_TEXT, NOT_APPLICABLE_TEXT,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraRequirementRecords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
