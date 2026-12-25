// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — admissions requirements: central configuration.
 *
 * ONE place that says which admissions cycle the site shows, which
 * cycles exist, and which requirement categories every course carries.
 * The UI renders whatever this file and the cycle data files say — no
 * requirement value or category label is hard-coded in a component.
 *
 * Adding a category (e.g. a new qualification) is:
 *   1. add it to `categories` below,
 *   2. add an entry for it to every course in each cycle file
 *      (`npm run validate` lists every course that is missing one).
 *
 * Two kinds of category:
 *   'list'          — the requirement is a list of published statements
 *                     (`items`, or `none: true`). The default.
 *   'qualification' — requirements for applicants presenting one school
 *                     qualification (A-Level, IB), as structured fields:
 *                     `accepted`, `typicalOffer` / `overallScore`,
 *                     `subjects`, `detail` … These mirror the values the
 *                     matching engine reads from data/courseRequirements.js
 *                     and `npm run validate` fails if the two disagree.
 *
 * Starting a new admissions year: `npm run new-cycle -- <year>`
 * (see docs/requirements-data.md).
 *
 * Loaded by the browser as a classic script (global
 * `AltioraRequirementsConfig`) and by Node tooling via require().
 * ═══════════════════════════════════════════════════════════════ */

/**
 * @typedef {'verified' | 'partial' | 'unverified' | 'notApplicable'} VerificationStatus
 *   notApplicable — qualification categories only: the official source
 *   was checked and this qualification is not an entry route (e.g. a
 *   graduate-entry programme). Needs a source, a date and a note.
 *
 * @typedef {object} RequirementSource
 * @property {string} url     Official university / programme / test-provider page.
 * @property {string} [label] Short human label for the link.
 * @property {'official' | 'secondary'} [type]  Default 'official'. Every official host must be
 *                            listed in data/requirements/source-hosts.json (npm run validate);
 *                            a 'secondary' source alone can never make an entry verified.
 *
 * @typedef {object} SubjectRef
 * @property {string} name   Subject as the qualification names it (e.g. "Further Mathematics").
 * @property {string} code   Universal subject tag the matching engine uses (e.g. "Mathematics_Advanced").
 *
 * @typedef {object} QualificationSubjects   (every list optional; absent = none recorded)
 * @property {SubjectRef[]} [required]
 * @property {SubjectRef[]} [preferred]
 * @property {SubjectRef[]} [excluded]       Subjects the source says do not count.
 * @property {SubjectRef[]} [higherLevel]    IB: subjects required at Higher Level.
 * @property {SubjectRef[]} [standardLevel]  IB: subjects required at Standard Level.
 *
 * @typedef {object} SubjectRule   (A-Level and IB rows; docs/requirements-data.md, "Subject rules")
 * @property {string} [named]   what to call a long list, in place of its subjects
 * @property {number} take        How many of the subjects in `of` the student needs.
 * @property {string[]} of        Subject codes that count.
 * @property {string[]} [grades]  A-Level: the grade for each subject taken, in any order.
 * @property {string[]} [also]    What the source also accepts and Altiora can't look for.
 * @property {string} [when]      When the rule applies, if it doesn't always ("if your school offers it").
 * @property {string[]} [unclear] Subjects a student can pick that may or may not count, by name.
 * @property {true | string[]} [sl]  IB: Standard Level counts too, for every subject or the ones named.
 * @property {string} [ask]       What the student has to find out, when the rule can't be settled.
 * @property {string} [quote]     The words it is read from, found in this entry's sourceSnippet. Or one of:
 * @property {string} [read]      No quote is held: who read the page, and when. The row stays partial.
 * @property {string} [unconfirmed]  Not read on this qualification's page: where it comes from. Never "not met".
 *
 * @typedef {object} IbMaths   (IB rows that require maths; docs/requirements-data.md, "IB maths course")
 * @property {'AA' | 'AI' | 'either' | 'unstated'} hl  Which course counts at Higher Level.
 * @property {'AA' | 'AI' | 'either' | 'none' | 'unstated' | 'unclear'} sl  The same at Standard Level. none: not enough. unclear: not confirmed whether it is.
 * @property {'quote' | 'record'} [from]  The page's own words, or only Altiora's notes of it.
 * @property {'AA' | 'AI'} [prefers]      Preferred, where either counts.
 *
 * @typedef {object} RequirementEntry
 * @property {SubjectRule[]} [rules]
 * @property {IbMaths} [maths]
 * @property {VerificationStatus} status
 * @property {string[]} [items]          Requirement statements as published (verified/partial only).
 * @property {true} [none]               The source was checked and lists no requirement here.
 * @property {string[]} [codes]          Machine codes (test codes, subject tags) for cross-checks.
 * @property {RequirementSource[]} [sources]  Required for verified/partial.
 * @property {string} [lastVerified]     ISO date (YYYY-MM-DD); required for verified/partial.
 * @property {string} [note]             Caveat; required for partial.
 * @property {number} [sourceEntryYear]  Partial only: the source states an earlier entry year than
 *                                       the cycle's (e.g. 2026). Shown to students; the note says so too.
 * @property {{on: string, said: string[], entryYear?: number, verbatim?: true}} [reviewed]  Someone else read the
 *                                       official page and gave this to Altiora: when, what they reported (word
 *                                       for word if `verbatim`) and the entry year, if the page states one.
 * @property {true} [entryYearUnknown]   Partial only: the page doesn't say which entry year it is for.
 * @property {Record<string, string>} [conditional]  Admissions tests, partial only: by qualification, who needs one
 *                                       when that turns on something Altiora doesn't know. Never planned for.
 * @property {string} [recorded]         Unverified only: a value previously held WITHOUT a source,
 *                                       kept so a reviewer can confirm or correct it.
 * @property {string | string[]} [sourceSnippet]  Verbatim quote (1–2 sentences) from the source
 *                                       that supports the value, so it can be audited without
 *                                       re-researching. An array gives one quote per source, in
 *                                       `sources` order. Required on checked entries (verified,
 *                                       partial, notApplicable) last verified on or after
 *                                       `snippetsRequiredFrom`. `lastVerified` is the access date.
 * @property {string} [reviewFlag]       For the data owner, not shown to students: a decision
 *                                       this entry raises (e.g. the matching engine still holds
 *                                       a value the source contradicts). Listed in the review report.
 *                                       Stored in <cycle>.review-flags.json, not in the shipped
 *                                       cycle file; the Node tooling merges it back in.
 *
 * Qualification categories only (verified / partial unless stated):
 * @property {'yes' | 'no' | 'unknown'} [accepted]  Is the qualification an entry route?
 *                                       'no' only with status notApplicable.
 * @property {string} [typicalOffer]     A-Level grades as held, e.g. "A*AA".
 * @property {string} [ucasTariff]       A-Level: UCAS tariff points the course accepts instead of
 *                                       grades, as published (display only — the engine does not read it).
 * @property {number} [overallScore]     IB points total as held, e.g. 39.
 * @property {{total?: number, min?: number, each?: number[], in?: Record<string, number>}} [hlGrades]  IB Higher Level scores.
 * @property {{by: string, levels: Array<{need: string | number, for: string}>}} [boundary]  A published lower
 *                                       boundary, not an offer: what each programme expects, lowest first.
 * @property {{name: string, code: string}} [degree]  Which degree the row is for, when the record holds two.
 * @property {any} [otherDegree]         The second degree's own grades and rules (docs/requirements-data.md).
 * @property {QualificationSubjects} [subjects]
 * @property {string} [detail]           Subject-grade detail as held, verbatim (e.g. "766 at HL").
 * @property {string} [practicalEndorsement]  A-Level science practical endorsement.
 * @property {string} [contextualOffer]  Contextual / adjusted offer.
 * @property {string} [coreNote]         IB Theory of Knowledge / Extended Essay / CAS.
 * @property {string} [testsInterview]   Qualification-specific test or interview note.
 * @property {Array<'typicalOffer' | 'overallScore' | 'detail'>} [withheld]
 *                                       Values the matching engine holds that the panel
 *                                       deliberately does not show (e.g. an admitted-student
 *                                       figure, which is not a requirement). Needs a note.
 *
 * @typedef {Record<string, RequirementEntry>} CourseRequirementRecord   keyed by category id
 *
 * @typedef {object} RequirementCycle
 * @property {string} cycle   Cycle id, e.g. "2027".
 * @property {string} label   Human label, e.g. "2027 entry".
 * @property {string} [carriedFrom]  Cycle this file was started from, if any.
 * @property {Record<string, CourseRequirementRecord>} courses  keyed by course id
 *
 * @typedef {'test-score' | 'language-test' | 'admissions-test' | 'subject-requirement'
 *   | 'qualification-grade' | 'other-qualification' | 'interview-portfolio-other'} RequirementType
 *   What kind of requirement a category holds (requirement-records.js).
 *
 * @typedef {object} RequirementCategory
 * @property {string} id
 * @property {RequirementType} requirementType
 * @property {string} label
 * @property {string} [hint]  What belongs in the category.
 * @property {'list' | 'qualification'} [kind]  Default 'list'.
 * @property {string} [scoreLabel]  Qualification categories: label for the grade field.
 *
 * @typedef {object} CycleInfo
 * @property {string} label
 * @property {string} applicationPeriod  When students apply for this entry year.
 *
 * @typedef {object} RequirementsConfig
 * @property {string} currentCycle
 * @property {string} [snippetsRequiredFrom]  ISO date: checked entries last verified on or after
 *                                            it must carry a `sourceSnippet`.
 * @property {Record<string, CycleInfo>} cycles
 * @property {RequirementCategory[]} categories
 */

(function (/** @type {any} */ root) {
  /** @type {RequirementsConfig} */
  const config = {
    // The cycle the site shows. Changed by `npm run new-cycle`.
    currentCycle: '2027',

    // From this date every newly checked entry quotes its source
    // (`sourceSnippet`). Entries checked earlier predate the rule.
    snippetsRequiredFrom: '2026-10-19',

    // Every cycle that has a data file in data/requirements/<id>.js.
    // Old cycles stay here (and on disk) for reference.
    cycles: {
      '2027': { label: '2027 entry', applicationPeriod: '2026–27 application cycle' },
    },

    // Categories, in display order. Every course in every cycle file
    // must carry an entry for each of these — even if only
    // { status: 'unverified' }. A-Level and IB were added in Phase 2.
    categories: [
      { id: 'satAct',               requirementType: 'test-score',                label: 'SAT / ACT',             hint: 'Standardised test policy and any required scores' },
      { id: 'englishLanguage',      requirementType: 'language-test',             label: 'English language',      hint: 'IELTS, TOEFL, Duolingo or other proof of English' },
      { id: 'admissionsTests',      requirementType: 'admissions-test',           label: 'Admissions tests',      hint: 'Course-specific tests such as UCAT, LNAT, TMUA, STEP' },
      { id: 'subjectPrerequisites', requirementType: 'subject-requirement',       label: 'Subject prerequisites', hint: 'Subjects the course requires or recommends' },
      { id: 'aLevel',               requirementType: 'qualification-grade',       label: 'A-Level requirements',  hint: 'UK GCE A-Level grades and subjects', kind: 'qualification', scoreLabel: 'Grades' },
      { id: 'ib',                   requirementType: 'qualification-grade',       label: 'IB requirements',       hint: 'IB Diploma points, Higher and Standard Level subjects', kind: 'qualification', scoreLabel: 'Overall score' },
      { id: 'otherQualifications',  requirementType: 'other-qualification',       label: 'Other qualifications',  hint: 'Advanced Placement (AP), Hong Kong DSE' },
      { id: 'otherRequirements',    requirementType: 'interview-portfolio-other', label: 'Other requirements',    hint: 'Interviews, portfolios, auditions, written work' },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = config;
  else root.AltioraRequirementsConfig = config;
})(typeof globalThis !== 'undefined' ? globalThis : this);
