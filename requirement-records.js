/* global require */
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
 *                                    earlier one when the row says so (`sourceEntryYear`), or
 *                                    null when the page doesn't say (`entryYearUnknown`).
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
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {any} */ const IbHl = node ? require('./ib-hl.js') : root.AltioraIbHl;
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

  /** @param {string[]} l */
  const joinAll = l => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  /** @param {string[]} l */
  const joinOr = l => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`);
  const COUNT = ['', 'one', 'two', 'three', 'four'];
  /** @type {Record<string, string>} */
  const IB_NAMES = { Mathematics_Advanced: 'Mathematics: Analysis and Approaches', Environmental_Science: 'Environmental Systems and Societies', Physical_Education: 'Sports, Exercise and Health Science', English: 'English Literature', Business: 'Business Management', Design_Technology: 'Design Technology' };
  /** @type {Record<string, string>} */
  const AP_NAMES = { Mathematics_Advanced: 'AP Calculus BC', Mathematics_Standard: 'AP Calculus AB or BC' };
  /** @type {Record<string, string>} */
  const CODE_NAMES = { Mathematics_Standard: 'Mathematics', Mathematics_Advanced: 'Further Mathematics', English: 'English Literature', Art_Design: 'Art and Design', Design_Technology: 'Design and Technology' };
  /**
   * A subject rule in plain words (docs/requirements-data.md, "Subject rules"): "Biology or Physics", "A* in Mathematics".
   * @param {any} rule @param {boolean} [higher]  at Higher Level @param {boolean} [more]  "one more of" @param {boolean} [ib]  use the IB's subject names
   */
  function ruleText(rule, higher = false, more = false, ib = higher) {
    // Something else the source accepts, with its own grade ("AS Mathematics at A"), is said after the rest.
    const also = /** @type {string[]} */ (rule.also ?? []), apart = also.filter(x => / at /.test(x)), ap = rule.for?.join() === 'US_AP', all = [...rule.of.map((/** @type {string} */ c) => (ib && IB_NAMES[c]) || (ap && AP_NAMES[c]) || CODE_NAMES[c] || c.replace(/_/g, ' ')), ...also.filter(x => !/ at /.test(x))];
    const every = rule.take === all.length, g = /** @type {string[]} */ (rule.grades ?? []), mixed = new Set(g).size > 1;
    const grade = !g.length ? '' : mixed ? `${g.join('')} in ` : `${g[0]} in ${rule.take > 1 && every ? 'both ' : ''}`;
    const which = rule.named ? `${COUNT[rule.take]}${more ? ' more' : ''} ${rule.take === 1 ? rule.named.replace(/^subjects/, 'subject') : rule.named}` : every ? joinAll(all) : `${rule.take === 1 && all.length === 2 && !more ? '' : `${COUNT[rule.take]}${more ? ' more' : ''} of `}${joinOr(all)}`;
    // "Is Standard Level enough?" is still open, so the rule names no level.
    const level = !higher || rule.unclear?.some((/** @type {string} */ u) => / SL$/.test(u)) ? '' : rule.sl === true ? ' at Standard or Higher Level' : ` at Higher Level${rule.sl ? `, or ${joinOr(rule.sl)}` : ''}`;
    return `${grade}${which}${mixed && every ? ', in either order' : ''}${level}${apart.length ? `, or ${joinOr(apart)}` : ''}${rule.when ? `, ${rule.when}` : ''}`;
  }

  /** The rules that apply to one qualification: a rule with "for" names its own. @param {any} entry @param {string | null} system @returns {any[]} */
  const rulesFor = (entry, system) => (entry?.rules ?? []).filter((/** @type {any} */ x) => !x.for || x.for.includes(system));

  /** Higher Level scores in words. @param {any} hl */
  const higherText = hl => [hl.total ? `${hl.total} points across three Higher Level subjects` : `${joinAll(hl.each.map(String))} at Higher Level`, ...(hl.min ? [`none below ${hl.min}`] : []),
    ...(Object.values(hl.in ?? {}).some(g => g > Math.min(...hl.each)) ? [joinAll(Object.entries(hl.in).filter(([, g]) => g > Math.min(...hl.each)).map(([c, g]) => `at least ${g} in ${IB_NAMES[c] ?? CODE_NAMES[c] ?? c.replace(/_/g, ' ')}`))] : [])].join(', with ');
  /** A lower boundary's levels in words: "34 points for Civil Engineering; 39 points for Robotics". @param {any} e */
  const boundaryText = e => e.boundary.levels.map((/** @type {any} */ l) => `${l.need}${typeof l.need === 'number' ? ' points' : ''}${l.for ? ` for ${l.for}` : ''}`).join('; ');
  /** What a lower boundary is called: the university's indication, never what it asks for. @param {any} e */
  const boundaryLabel = e => `Indicative ${e.overallScore != null ? 'score' : 'grades'}, not an offer`;
  /** The second degree a row holds, in one line. @param {any} e */
  const degreeText = e => [e.typicalOffer ?? `${e.overallScore} points`, ...(e.hlGrades ? [higherText(e.hlGrades)] : []), ...(e.rules?.length ? [rulesText(e, !!e.hlGrades)] : [])].join('; ');

  const RULE_LABEL = 'Also needed';
  // How a page shows which qualification it is writing about.
  /** @type {Record<string, RegExp>} */
  const NAMES_QUALIFICATION = {
    UK_A_Level: /\bA[- ]?levels?\b|\bGCE\b|\bA\*|\bAA[AB]\b|\bABB\b/i, IB: /\bIB\b|\bHL\b|Higher Level|International Baccalaureate/i,
    SG_A_Level: /\bH[12]\b|Singapore/, HK_DSE: /DSE\b|Hong Kong Diploma/, US_AP: /\bAPs?\b|Advanced Placement/,
  };
  /** @type {Record<string, string>} */ const HOME_QUALIFICATION = { SG: 'SG_A_Level', HK: 'HK_DSE' };
  /**
   * Whether a course's subject row was written about this qualification. A subject one qualification asks for
   * is not a requirement of another until the university says so: "A-level Physics" says nothing about AP.
   * "Or equivalent" covers everyone, and so does a quote that names no qualification. A row with no quote is
   * taken to be about the country's own school exams, and only those.
   * @param {any} row  the subjectPrerequisites record @param {string | null} system @param {string} [country]
   */
  function coversQualification(row, system, country = '') {
    const quote = [row?.entry?.sourceSnippet].flat().filter(Boolean).join(' '), all = [...(row?.entry?.items ?? []), quote].join(' ');
    if (!system || /equivalent/i.test(all) || NAMES_QUALIFICATION[system]?.test(all)) return true;
    return quote ? !Object.values(NAMES_QUALIFICATION).some(x => x.test(all)) : HOME_QUALIFICATION[country] === system;
  }

  /** Every rule a row holds, in one line. Only an IB row states Higher Level. @param {RequirementEntry} entry */
  const rulesText = (entry, ib = entry.overallScore != null || !!entry.subjects?.higherLevel) => (entry.rules ?? []).filter(x => !x.unconfirmed).map(x => ruleText(x, ib)).join('; ').replace(/^\w/, c => c.toUpperCase());
  const MATHS_LABEL = 'IB maths course';
  const ASK_LABEL = 'To confirm';
  /** What a row leaves the student to find out, in its own words. A rule nobody has confirmed for this qualification is only ever shown here.
   * @param {any} entry */
  const asksText = entry => (entry.rules ?? []).map((/** @type {any} */ x) => x.ask ?? '').filter(Boolean).join(' ');

  /** @param {unknown} url */
  const isUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url);
  /** @param {unknown} d */
  const isIsoDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

  /**
   * The value of a checked row as one line, exactly as the row holds it.
   * Unchecked rows have no value: this returns null for them.
   * @param {RequirementEntry | null | undefined} entry @param {boolean} [ib]  the IB row: its rules are at Higher Level
   * @returns {string | null}
   */
  function valueOf(entry, ib) {
    if (!entry || entry.status === 'unverified') return null;
    if (entry.status === 'notApplicable') return `Not applicable — ${entry.note ?? NOT_APPLICABLE_TEXT}`;
    if (entry.none) return NONE_TEXT;
    if (entry.items) return entry.items.join('; ');
    const parts = [];
    if (entry.boundary) parts.push(`${boundaryLabel(entry)}: ${boundaryText(entry)}`);
    else if (entry.typicalOffer) parts.push(entry.typicalOffer);
    else if (entry.overallScore != null) parts.push(`${entry.overallScore} points`);
    const subjects = /** @type {Record<string, Array<{name: string}>>} */ (entry.subjects ?? {});
    for (const [group, label] of SUBJECT_FACTS) {
      const list = subjects[group];
      if (list?.length) parts.push(`${label}: ${list.map(x => x.name).join(', ')}`);
    }
    if (entry.maths) parts.push(`${MATHS_LABEL}: ${IbHl.mathsText(entry.maths)}`);
    if (rulesText(entry)) parts.push(`${RULE_LABEL}: ${rulesText(entry, ib)}`);
    if (asksText(entry)) parts.push(`${ASK_LABEL}: ${asksText(entry)}`);
    for (const [key, label] of TEXT_FACTS) {
      const v = entry[key];
      if (typeof v === 'string' && v) parts.push(`${label}: ${v}`);
    }
    if (entry.otherDegree) parts.push(`${entry.otherDegree.degree.name} (${entry.otherDegree.degree.code}): ${degreeText(entry.otherDegree)}`);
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
      entryYear: row?.entryYearUnknown ? null : Number(row?.sourceEntryYear ?? cycle) || null,
      courseId: course.id,
      institution: course.university ?? '',
      course: course.name ?? '',
      category: category.id,
      categoryLabel: category.label,
      requirementType: category.requirementType ?? 'interview-portfolio-other',
      value: checked ? valueOf(row, category.id === 'ib' || undefined) : null,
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
    STATUS_FROM_ROW, ROW_FROM_STATUS, REQUIREMENT_TYPES, SUBJECT_FACTS, TEXT_FACTS, RULE_LABEL, MATHS_LABEL, ASK_LABEL, ruleText, rulesText, asksText, rulesFor, coversQualification,
    INSUFFICIENT_DATA_TEXT, NONE_TEXT, NOT_APPLICABLE_TEXT, higherText, boundaryText, degreeText, boundaryLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraRequirementRecords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
