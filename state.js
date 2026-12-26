/* ═══════════════════════════════════════════════════════════════
 * Altiora — state.js
 *
 * Single source of truth for a student's journey data, persisted to
 * localStorage. This module owns the shape, the persistence, and the
 * change-notification plumbing. It does NOT touch the DOM — UI code
 * subscribes via AltioraState.subscribe() and reads through the
 * getters.
 *
 * Loaded as a plain script (no bundler), so it exposes one global:
 *   AltioraState
 *
 * Storage:
 *   key     "altiora_state_v1"   (versioned so we can migrate later)
 *   format  JSON-serialised state object
 *
 * If localStorage is unavailable (private browsing, blocked cookies),
 * everything still works against an in-memory copy — nothing is
 * persisted, but nothing throws either.
 * ═══════════════════════════════════════════════════════════════ */

'use strict';

const AltioraState = (() => {

  const STORAGE_KEY = 'altiora_state_v1';

  // The version of the saved data: the plan-file envelope AND the state
  // object inside it (state.schemaVersion) share one number. Every version
  // loads through _hydrateFromRaw — the same path old localStorage saves
  // take — so a lower number is just older data, migrated step by step
  // (MIGRATIONS below):
  //   1  { app, schemaVersion, exportedAt, data }            (backup files)
  //   2  adds kind: 'plan' and a SHA-256 checksum of the saved data
  //   3  the state carries schemaVersion; adds current grades, test plans,
  //      notes, target labels and the student's own deadlines; the file
  //      leaves out the visit times (device-only, not part of the plan)
  //   4  adds planItems: the student's 30/90-day plan steps
  //   5  plan steps can be of type 'suggested' (accepted from a proposal)
  //   6  adds the weekly experience: intended entry, time available, why the
  //      student came, grade and test histories, projects, check-ins, and
  //      more detail on each plan step. The save as it was before this step
  //      is kept once under RECOVERY_KEY.
  //   7  plan steps keep what came of them (outcome); adds the journey: what
  //      happened to each application, and answers to the questions Altiora
  //      asks when a date has passed; the date predicted grades last changed
  //   8  two more kinds of difficulty; the student's own target score for a
  //      test; projects keep an aim, milestones and a record of what was done
  // A HIGHER number was written by a newer build and is refused.
  const SCHEMA_VERSION = 8;
  // A plan file is a few KB to a few hundred KB; anything far larger is not one.
  const MAX_PLAN_FILE_BYTES = 5 * 1024 * 1024;

  // The stages and qualification systems the site knows (main.js STAGES and
  // data/qualificationMappings.js — tests/plan-file.test.mjs keeps the three in
  // step). A plan file naming any other is refused: nothing else can be shown.
  const KNOWN_STAGES = ['exploring', 'choosing', 'building', 'applying'];
  const KNOWN_SYSTEMS = ['UK_A_Level', 'IB', 'US_AP', 'SG_A_Level', 'HK_DSE'];

  /* ─── Controlled lists ────────────────────────────────────────
   * Every grade, test and label the student can save comes from one of
   * these lists: no free text, so anything that reads grades stays
   * deterministic. tests/student-data.test.mjs keeps the grade scales in
   * step with main.js GRADE_SCALES.
   * ───────────────────────────────────────────────────────────── */
  // Per-subject grade scales, best first. IB subjects are graded 7–1; the
  // IB PREDICTION stays one total (IB_TOTAL_MIN–IB_TOTAL_MAX) as before.
  const GRADE_SCALES = {
    UK_A_Level: ['A*', 'A', 'B', 'C', 'D', 'E'],
    SG_A_Level: ['A', 'B', 'C', 'D', 'E', 'S', 'U'],
    HK_DSE:     ['5**', '5*', '5', '4', '3', '2', '1'],
    US_AP:      ['5', '4', '3', '2', '1'],
    IB:         ['7', '6', '5', '4', '3', '2', '1'],
  };
  const IB_TOTAL_MIN = 24;
  const IB_TOTAL_MAX = 45;
  // Tests a student can plan for: the admissions tests on Altiora's courses
  // plus SAT/ACT and the two English tests the requirement rows name.
  const TESTS = [
    { id: 'SAT',   label: 'SAT' },
    { id: 'ACT',   label: 'ACT' },
    { id: 'UCAT',  label: 'UCAT' },
    { id: 'LNAT',  label: 'LNAT' },
    { id: 'TMUA',  label: 'TMUA' },
    { id: 'ESAT',  label: 'ESAT' },
    { id: 'TARA',  label: 'TARA' },
    { id: 'STEP',  label: 'STEP' },
    { id: 'IELTS', label: 'IELTS' },
    { id: 'TOEFL', label: 'TOEFL' },
  ];
  const TEST_STATUSES = [
    { id: 'considering', label: 'Thinking about it' },
    { id: 'planned',     label: 'Planning to sit' },
    { id: 'registered',  label: 'Registered' },
    { id: 'taken',       label: 'Taken' },
  ];
  // The student's own label for a target. Never computed, never a chance.
  const TARGET_TAGS = [
    { id: 'dream',  label: 'Dream' },
    { id: 'reach',  label: 'Reach' },
    { id: 'likely', label: 'Likely' },
  ];
  const NOTES_MAX = 2000;
  const DEADLINE_TITLE_MAX = 120;
  const MAX_TEST_PLANS = 20;
  const MAX_DEADLINES = 100;
  // The kinds of plan step: kinds only older plans have, 'suggested' for a step
  // a student accepted before Phase 6, 'own' for the student's own, and
  // counsel.js GUIDES (tests keep those in step).
  const PLAN_TYPES = ['grades', 'subjects', 'test', 'deadline', 'project', 'deadline-check', 'suggested',
    'agenda', 'meeting', 'practice', 'log-grade', 'fix-concepts', 'fix-application', 'fix-timing', 'fix-technique', 'error-pattern',
    'subject-check', 'source-check', 'compare', 'find-course', 'activity', 'reflect', 'project-feedback', 'project-change', 'project-reflect', 'story',
    'test-check', 'test-choose', 'add-subjects', 'test-try', 'test-book', 'test-timed', 'test-sections', 'test-review', 'test-reason', 'ask-school', 'date-check', 'missed-date',
    'reference', 'draft', 'review', 'own',
    'term-review', 'decide', 'field-review', 'visit', 'settle-list', 'test-late', 'notes', 'predicted', 'final-check', 'submit',
    'interview-check', 'interview-practise', 'offer-conditions', 'compare-offers', 'next-route', 'exam-plan', 'results-check', 'enrol',
    'exam-dates', 'exam-check', 'results-plan', 'results-help', 'late-options', 'year-plan',
    'fix-careless', 'fix-practice', 'test-topic', 'test-again', 'project-start', 'project-aim', 'project-first', 'project-step', 'project-needs', 'project-assume',
    'project-improve', 'project-measure', 'project-write', 'project-review', 'project-next', 'opportunity'];
  const PLAN_AREAS = ['academics', 'tests', 'exploration', 'projects', 'universities', 'applications'];
  const PLAN_STATUSES = ['open', 'dismissed', 'paused', 'missed'];   // missed: its date went by while it was open
  const PLAN_ORIGINS = ['altiora', 'student', 'earlier'];   // earlier: made before version 6
  const APPLICATION_STATUSES = ['', 'submitted', 'not-applying'];
  const DECISIONS = ['', 'offer', 'conditional', 'rejected', 'waitlist'];
  const REPLIES = ['', 'accepted', 'declined'];
  const DEADLINE_OWNERS = ['me', 'school', 'university'];
  const _arrivalOk = v => typeof v === 'string' && /^(course|university|guide):[a-z0-9-]{1,80}$/.test(v);
  const VISIT_REASONS = ['undecided', 'subjects', 'courses', 'improve', 'tests', 'applying', 'deadline', 'other'];
  const GRADE_KINDS = ['assessment', 'working', 'predicted', 'target', 'final'];
  const DIFFICULTIES = ['concepts', 'application', 'technique', 'timing', 'careless', 'practice'];
  const PROJECT_STAGES = ['idea', 'try', 'feedback', 'change', 'live', 'reflect', 'done'];
  // projects.js KINDS and LOG (tests/development.test.mjs keeps them in step).
  const PROJECT_KINDS = ['product', 'build', 'inquiry', 'group'];
  const PROJECT_LOG = ['aim', 'first', 'needs', 'assume', 'improve', 'measure', 'write', 'review', 'note'];
  const BLOCK_KINDS = ['exams', 'holiday', 'busy'];
  const TEXT_MAX = 1000;
  const MAX_LOG = 300;
  const MAX_BLOCKS = 30;
  const MAX_PROJECTS = 20;
  const MAX_MILESTONES = 12;
  const MAX_PROJECT_LOG = 60;
  const MAX_REVIEWS = 60;
  const MINUTES_MAX = 2400;   // 40 hours a week
  const PLAN_TEXT_MAX = 400;
  const MAX_PLAN_ITEMS = 600;   // kept steps, finished and retired ones included. It was 300: an older plan can arrive full and still take new steps
  const _TEST_IDS = new Set(TESTS.map(t => t.id));
  const _TEST_STATUS_IDS = new Set(TEST_STATUSES.map(t => t.id));
  const _TAG_IDS = new Set(TARGET_TAGS.map(t => t.id));
  const _ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  // A real calendar date in YYYY-MM-DD form ("2027-02-30" is not one).
  function isIsoDate(v) {
    if (typeof v !== 'string' || !_ISO_DATE.test(v)) return false;
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }
  function gradeOnScale(system, grade) {
    const scale = GRADE_SCALES[system];
    return !!scale && typeof grade === 'string' && scale.includes(grade);
  }
  function ibTotalValid(v) {
    if (typeof v !== 'string' || !/^\d{2}$/.test(v)) return false;
    const n = Number(v);
    return n >= IB_TOTAL_MIN && n <= IB_TOTAL_MAX;
  }
  const _newId = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Every localStorage key the app owns. There is exactly one today; the
  // export envelope is keyed by name so adding a second key later needs
  // no change to the file format.
  // RECOVERY_KEY holds the save exactly as it was before the version 6 step.
  const RECOVERY_KEY = 'altiora_before_v6';
  const OWNED_KEYS = [STORAGE_KEY, RECOVERY_KEY];
  // The one sessionStorage entry the site used to set; erasePlan() still clears it.
  const SESSION_MARKER = 'openStrengthsMode';
  // Set by erasePlan(): nothing is written back to storage between the wipe and the page reload.
  let _erased = false;
  // Set by _init() when the saved plan can't be read: { kind: 'unreadable' | 'newer', raw }.
  let _loadProblem = null;

  /* ─── Default shape ───────────────────────────────────────────
   * Returned fresh on first visit and after erasePlan(). Kept as a
   * factory (not a shared constant) so callers can never mutate the
   * canonical defaults by reference.
   * ───────────────────────────────────────────────────────────── */
  function freshState() {
    return {
      profile: {
        stage:               null,   // "exploring" | "choosing" | "building" | "applying"
        qualificationSystem: null,
        subjects:            [],      // subject tag strings
        predictedGrades:     null,    // letter systems: {subject → grade} map · IB: points string · AP: {subject → '1'-'5'} map (legacy single letter is discarded, never converted)
        interests:           [],      // category strings
        likes:               null,    // the interests picked (ids in data/fields.js). null: never asked, so main.js still has to carry fields over from `interests`
        countries:           [],      // where the student said they would study (the codes in advisor.js COUNTRY). Empty: anywhere
        candidateFields:     [],      // the fields the student saved (ids in data/fields.js), in their order
        achievements:        [],      // the student's STORY BANK: entries with reflections + optional field tags — see addAchievement()
        applicationTasks:    {},      // Applying checklist: { taskId: true } for completed tasks — see setApplicationTask()
        interviewPractice:   {},      // Interview practice: { promptKey: true } for prompts marked practised — see setInterviewPractised()
        statementDrafts:     { q1: '', q2: '', q3: '' },  // UCAS statement drafts, one string per official question — see setStatementDraft()
        yearGroup:            null,   // raw year label in the student's own system, e.g. "Year 12", "Grade 11", "Form 5"
        yearsUntilApplication: null,  // normalised scale driving ALL logic: 3 (3+ years out) | 2 | 1 | 0 (application year)
        yearSetAt:            null,   // ISO date the year was last set or confirmed — read by yearNeedsConfirm() in main.js
        currentGrades:        {},     // {subject → grade} on GRADE_SCALES[system]; never read by matching; target-comparison.js reads it for "at risk" only
        testPlans:            [],     // [{ id, test (TESTS), status (TEST_STATUSES), targetDate ('' | YYYY-MM-DD) }]
        notes:                '',     // the student's own notes, at most NOTES_MAX characters
        // Version 6. None of these is in a shared file unless shared-context.js says so.
        predictedOn:          null,   // YYYY-MM-DD the predicted grades last changed or were confirmed
        entryYear:            null,   // the year they start; null follows the year group
        entryUnsure:          false,  // "I'm not sure": no entry year is assumed
        visitReason:          null,   // VISIT_REASONS: what brought them here
        arrivedFrom:          null,   // 'course:<id>' | 'university:<slug>' | 'guide:<field>': the public page that brought them here, until its questions are answered
        availability:         { minutes: null, blocks: [] },  // minutes a week (null: not said) and [{ id, kind (BLOCK_KINDS), title, from, to }]
        gradeLog:             [],     // [{ id, subject, kind (GRADE_KINDS), grade, score, outOf, date, topic, feedback, difficulty }] oldest first
        attempts:             [],     // [{ id, test, official, date, version, total, sections: {id: n}, weak, note }]
        projects:             [],     // [{ id, title, field, stage (PROJECT_STAGES), kind, goal, outcome, milestones, log, feedback, change, reflection, … }] (_cleanProject)
        timeZone:             '',     // the device's own zone, for showing published times
        otherSystems:         {},     // { qualification system → { subjects, predictedGrades, currentGrades, predictedOn } }: what they entered before switching, put back if they return
      },
      schemaVersion: SCHEMA_VERSION,
      shortlist: [],                  // the student's TARGETS: course id strings, in the student's order
      targetTags: {},                 // { courseId → 'dream' | 'reach' | 'likely' } — the student's own label, optional
      deadlines:  [],                 // the student's own deadlines: [{ id, title, date (YYYY-MM-DD), courseId | null, done, owner (DEADLINE_OWNERS) }]
      planItems:  [],                 // the plan: see _cleanPlanItem for the shape
      targetEntry: {},                // { courseId → entry year } where one course is for another year
      // What happened next. applications: { courseId: { status (APPLICATION_STATUSES), on, decision (DECISIONS), decidedOn, reply (REPLIES) } }.
      // answers: { question id (lifecycle.js) → { value, on, again } }; `again` is when to ask once more.
      journey: { applications: {}, answers: {} },
      review: { lastOn: '', nextOn: '', log: [], undo: null },   // weekly check-ins; undo: the plan before the last revision
      progress:  {},                  // keyed by course id or milestone
      meta: {
        firstVisit:  null,            // ISO timestamp
        lastVisit:   null,            // ISO timestamp
        prevVisit:   null,            // ISO timestamp of the last visit on an earlier day: how long they were away
        hasOnboarded: false,
      },
    };
  }

  /* ─── localStorage availability probe ─────────────────────────
   * Some browsers expose localStorage but throw on write (Safari
   * private mode, quota-exceeded, disabled storage). We test with a
   * real round-trip and cache the result.
   * ───────────────────────────────────────────────────────────── */
  const _storageOK = (() => {
    try {
      const probe = '__altiora_probe__';
      window.localStorage.setItem(probe, probe);
      window.localStorage.removeItem(probe);
      return true;
    } catch (_) {
      return false;
    }
  })();

  /* ─── Internals ───────────────────────────────────────────────── */
  let _state       = null;     // the live state object (single instance)
  const _listeners = new Set(); // subscribe() callbacks

  /* ─── Migrations ──────────────────────────────────────────────
   * One step per version: MIGRATIONS[n] turns version-n data into
   * version n+1. Saved state carried no version before 3, so unversioned
   * data is version 2 (anything older is handled by the additive
   * normalisation in _hydrateParsed, which every version goes through).
   * ───────────────────────────────────────────────────────────── */
  const MIGRATIONS = {
    // 2 → 3: the new fields start empty (the defaults below fill them).
    2: s => ({ ...s, schemaVersion: 3 }),
    // 3 → 4: no plan steps yet.
    3: s => ({ ...s, schemaVersion: 4 }),
    // 4 → 5: nothing to change; an older build must not read the new step type.
    4: s => ({ ...s, schemaVersion: 5 }),
    // 5 → 6: the new fields start empty. Steps made before have no record of
    // being edited, so they are marked 'earlier' and only change with approval.
    5: s => ({ ...s, schemaVersion: 6, planItems: Array.isArray(s.planItems) ? s.planItems.map(x => (x && typeof x === 'object' ? { ...x, origin: 'earlier' } : x)) : s.planItems }),
  };
  MIGRATIONS[6] = s => ({ ...s, schemaVersion: 7 });   // 6 → 7: the new fields start empty
  MIGRATIONS[7] = s => ({ ...s, schemaVersion: 8 });   // 7 → 8: the new fields start empty
  function stateVersion(parsed) {
    return (parsed && Object.prototype.hasOwnProperty.call(parsed, 'schemaVersion')) ? parsed.schemaVersion : 2;
  }
  function migrate(parsed) {
    let s = parsed;
    let v = stateVersion(s);
    while (v < SCHEMA_VERSION) {
      const step = MIGRATIONS[v];
      if (!step) throw new Error(`no migration from version ${v}`);
      s = step(s);
      v += 1;
    }
    return s;
  }

  // Read a saved state string. { ok:true, state } or { ok:false, kind }:
  // 'unreadable' (not JSON, not an object, or a version that is not a
  // whole number) or 'newer' (saved by a newer build). Never throws.
  function _readSaved(raw) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch (_) { return { ok: false, kind: 'unreadable' }; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, kind: 'unreadable' };
    const v = stateVersion(parsed);
    if (!Number.isInteger(v) || v < 1) return { ok: false, kind: 'unreadable' };
    if (v > SCHEMA_VERSION) return { ok: false, kind: 'newer' };
    try {
      return { ok: true, state: _hydrateParsed(migrate(parsed)) };
    } catch (_) {
      return { ok: false, kind: 'unreadable' };
    }
  }

  // Shallow-merge persisted data onto a fresh default so that fields
  // added in future builds are always present even for old saves. Data
  // that can't be read at all hydrates as a clean state (callers that must
  // not lose it — _init — use _readSaved first).
  function _hydrateFromRaw(raw) {
    const res = _readSaved(raw);
    return res.ok ? res.state : freshState();
  }

  function _hydrateParsed(parsed) {
    const base   = freshState();
    const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
    const profile = { ...base.profile, ...(isObj(parsed.profile) ? parsed.profile : {}) };
    // Fields that main.js reads as arrays/strings: a wrong type is reset to
    // its default rather than passed through to code that would throw.
    ['subjects', 'interests', 'candidateFields', 'countries'].forEach(k => {
      profile[k] = Array.isArray(profile[k]) ? profile[k].filter(x => typeof x === 'string') : [];
    });
    profile.likes = Array.isArray(profile.likes) ? profile.likes.filter(x => typeof x === 'string') : null;
    if (!KNOWN_STAGES.includes(profile.stage)) profile.stage = null;
    if (!KNOWN_SYSTEMS.includes(profile.qualificationSystem)) profile.qualificationSystem = null;
    if (typeof profile.yearGroup !== 'string') profile.yearGroup = null;
    if (!(Number.isInteger(profile.yearsUntilApplication) && profile.yearsUntilApplication >= 0
        && profile.yearsUntilApplication <= 3)) profile.yearsUntilApplication = null;
    if (typeof profile.yearSetAt !== 'string') profile.yearSetAt = null;
    // Old saves have no achievements key (or, defensively, a corrupt one) —
    // normalise to a clean array so every caller can rely on the shape.
    if (!Array.isArray(profile.achievements)) profile.achievements = [];
    // Applying checklist state is additive: old saves have no key at all.
    // Normalise to a plain map of taskId → true so callers can rely on it.
    if (!profile.applicationTasks || typeof profile.applicationTasks !== 'object'
        || Array.isArray(profile.applicationTasks)) {
      profile.applicationTasks = {};
    } else {
      profile.applicationTasks = Object.fromEntries(
        Object.entries(profile.applicationTasks).filter(([, v]) => v === true));
    }
    // Interview practice marks are additive in the same way: old saves have
    // no key; keep only { promptKey: true }.
    profile.interviewPractice = (profile.interviewPractice && typeof profile.interviewPractice === 'object'
        && !Array.isArray(profile.interviewPractice))
      ? Object.fromEntries(Object.entries(profile.interviewPractice).filter(([, v]) => v === true))
      : {};
    // UCAS statement drafts are additive: old saves have no key. Normalise
    // to the three-question shape with plain strings so callers never guard.
    const drafts = profile.statementDrafts;
    profile.statementDrafts = {
      q1: (drafts && typeof drafts.q1 === 'string') ? drafts.q1 : '',
      q2: (drafts && typeof drafts.q2 === 'string') ? drafts.q2 : '',
      q3: (drafts && typeof drafts.q3 === 'string') ? drafts.q3 : '',
    };
    // Per-subject grade migration: letter-profile systems (UK/SG A-Levels,
    // HK DSE) moved from one average string to a {subject → grade} map. An
    // old save's single average hydrates as that grade for EVERY saved
    // subject — nothing lost, nothing re-asked. IB/AP strings pass through.
    const LETTER_SYSTEMS = ['UK_A_Level', 'SG_A_Level', 'HK_DSE'];
    if (typeof profile.predictedGrades === 'string' && profile.predictedGrades
        && LETTER_SYSTEMS.includes(profile.qualificationSystem)
        && Array.isArray(profile.subjects) && profile.subjects.length) {
      const uniform = profile.predictedGrades;
      profile.predictedGrades = Object.fromEntries(profile.subjects.map(s => [s, uniform]));
    }
    // Predicted grades come from the controlled scale of the student's own
    // system; anything else (a damaged or hand-edited value) is dropped, not
    // guessed at. Legacy shapes the pipeline already ignores stay as they
    // were (a US_AP single letter is discarded by main.js).
    profile.predictedGrades = _cleanPredicted(profile.qualificationSystem, profile.predictedGrades);
    profile.currentGrades = _cleanGradeMap(profile.qualificationSystem, profile.currentGrades);
    profile.otherSystems = Object.fromEntries(Object.entries(isObj(profile.otherSystems) ? profile.otherSystems : {})
      .filter(([k, v]) => KNOWN_SYSTEMS.includes(k) && k !== profile.qualificationSystem && isObj(v))
      .map(([k, v]) => [k, { subjects: Array.isArray(v.subjects) ? v.subjects.filter(x => typeof x === 'string') : [], predictedGrades: _cleanPredicted(k, v.predictedGrades), currentGrades: _cleanGradeMap(k, v.currentGrades), predictedOn: _iso(v.predictedOn) || null }]));
    profile.testPlans = (Array.isArray(profile.testPlans) ? profile.testPlans : [])
      .map(_cleanTestPlan).filter(Boolean).slice(0, MAX_TEST_PLANS);
    profile.notes = typeof profile.notes === 'string' ? profile.notes.slice(0, NOTES_MAX) : '';
    const list = (v, clean, max) => (Array.isArray(v) ? v : []).map(clean).filter(Boolean).slice(-max);
    profile.predictedOn = isIsoDate(profile.predictedOn) ? profile.predictedOn : null;
    if (!_entryYearOk(profile.entryYear)) profile.entryYear = null;
    profile.entryUnsure = profile.entryUnsure === true;
    if (!VISIT_REASONS.includes(profile.visitReason)) profile.visitReason = null;
    if (!_arrivalOk(profile.arrivedFrom)) profile.arrivedFrom = null;
    profile.availability = _cleanAvailability(profile.availability);
    profile.gradeLog = list(profile.gradeLog, _cleanGradeEntry, MAX_LOG);
    profile.attempts = list(profile.attempts, _cleanAttempt, MAX_LOG);
    profile.projects = list(profile.projects, _cleanProject, MAX_PROJECTS);
    profile.timeZone = _text(profile.timeZone, 60);
    // Additive story-bank fields: entries saved before the story rebuild have
    // no reflection prompts and no field tags. Backfill them so every entry
    // has the full shape (empty reflections, untagged = General). Pre-existing
    // data is preserved untouched.
    profile.achievements = profile.achievements
      .filter(a => a && typeof a === 'object')
      .map(a => {
        // Missing keys are appended, so an entry that already has them keeps
        // its key order: a restored plan saves back byte for byte.
        const out = { ...a };
        ['situation', 'whatIDid', 'whatItTaught', 'whyItMattered'].forEach(k => { if (!(k in out)) out[k] = ''; });
        out.fields = Array.isArray(a.fields) ? a.fields.filter(f => typeof f === 'string') : [];
        return out;
      });
    // Targets: unique course-id strings, order kept. Labels only for ids
    // that are targets, and only from TARGET_TAGS.
    const shortlist = Array.isArray(parsed.shortlist)
      ? [...new Set(parsed.shortlist.filter(id => typeof id === 'string' && id))] : base.shortlist;
    const tags = isObj(parsed.targetTags) ? parsed.targetTags : {};
    const targetTags = Object.fromEntries(Object.entries(tags)
      .filter(([id, tag]) => shortlist.includes(id) && _TAG_IDS.has(tag)));
    const deadlines = (Array.isArray(parsed.deadlines) ? parsed.deadlines : [])
      .map(_cleanDeadline).filter(Boolean).slice(0, MAX_DEADLINES);
    const seenKeys = new Set();
    const planItems = (Array.isArray(parsed.planItems) ? parsed.planItems : [])
      .map(_cleanPlanItem).filter(it => it && !seenKeys.has(it.key) && seenKeys.add(it.key)).slice(0, MAX_PLAN_ITEMS);
    const meta = { ...base.meta, ...(isObj(parsed.meta) ? parsed.meta : {}) };
    meta.hasOnboarded = meta.hasOnboarded === true;
    return {
      profile,
      schemaVersion: SCHEMA_VERSION,
      shortlist,
      targetTags,
      deadlines,
      planItems,
      targetEntry: Object.fromEntries(Object.entries(isObj(parsed.targetEntry) ? parsed.targetEntry : {}).filter(([id, y]) => shortlist.includes(id) && _entryYearOk(y))),
      journey: _cleanJourney(parsed.journey),
      review: _cleanReview(parsed.review),
      progress:  isObj(parsed.progress) ? { ...parsed.progress } : base.progress,
      // Note: any unknown top-level keys in old saves (from removed/experimental
      // features) are simply not copied here, so they're ignored cleanly.
      meta,
    };
  }

  // {subject → grade} keeping only grades on the system's scale.
  function _cleanGradeMap(system, map) {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
    return Object.fromEntries(Object.entries(map).filter(([s, g]) => typeof s === 'string' && gradeOnScale(system, g)));
  }
  function _cleanPredicted(system, grades) {
    if (grades == null || !system) return grades ?? null;
    if (system === 'IB') return ibTotalValid(grades) ? grades : null;
    if (typeof grades === 'string') return grades;   // legacy single value: main.js applies or discards it
    const clean = _cleanGradeMap(system, grades);
    return Object.keys(clean).length ? clean : null;
  }
  function _cleanTestPlan(p) {
    if (!p || typeof p !== 'object' || !_TEST_IDS.has(p.test)) return null;
    return {
      id: (typeof p.id === 'string' && p.id) ? p.id : _newId('test_'),
      test: p.test,
      status: _TEST_STATUS_IDS.has(p.status) ? p.status : 'considering',
      targetDate: isIsoDate(p.targetDate) ? p.targetDate : '',
      ...(_num(p.target, 0, 10000) == null ? {} : { target: p.target }),   // the student's own aim, never a requirement
    };
  }
  function _cleanDeadline(d) {
    if (!d || typeof d !== 'object' || !isIsoDate(d.date)) return null;
    const title = (typeof d.title === 'string') ? d.title.trim().slice(0, DEADLINE_TITLE_MAX) : '';
    if (!title) return null;
    return {
      id: (typeof d.id === 'string' && d.id) ? d.id : _newId('dl_'),
      title,
      date: d.date,
      courseId: (typeof d.courseId === 'string' && d.courseId) ? d.courseId : null,
      done: d.done === true,
      owner: DEADLINE_OWNERS.includes(d.owner) ? d.owner : 'me',
    };
  }

  /* ─── Version 6 shapes ─── */
  const _isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
  const _text = (v, max = TEXT_MAX) => (typeof v === 'string' ? v.slice(0, max) : '');
  const _iso = v => (isIsoDate(v) ? v : '');
  const _entryYearOk = y => Number.isInteger(y) && y >= 2020 && y <= 2100;
  const _num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
  // A flat map of short strings: task parameters and what the student wrote.
  const _strMap = m => Object.fromEntries(Object.entries(_isObj(m) ? m : {}).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && typeof v === 'string').slice(0, 20).map(([k, v]) => [k, v.slice(0, TEXT_MAX)]));
  function _cleanAvailability(a) {
    const src = _isObj(a) ? a : {};
    const minutes = _num(src.minutes, 0, MINUTES_MAX);
    return {
      minutes: minutes == null ? null : Math.round(minutes),
      blocks: (Array.isArray(src.blocks) ? src.blocks : []).filter(b => _isObj(b) && isIsoDate(b.from) && isIsoDate(b.to) && b.from <= b.to)
        .map(b => ({ id: _text(b.id, 40) || _newId('bl_'), kind: BLOCK_KINDS.includes(b.kind) ? b.kind : 'busy', title: _text(b.title, 80), from: b.from, to: b.to })).slice(0, MAX_BLOCKS),
    };
  }
  // A grade keeps the text it was given: it may be on another system's scale.
  function _cleanGradeEntry(e) {
    if (!_isObj(e) || !GRADE_KINDS.includes(e.kind) || !isIsoDate(e.date)) return null;
    const subject = _text(e.subject, 80).trim(), grade = _text(e.grade, 12).trim();
    const outOf = _num(e.outOf, 0.5, 10000), score = outOf == null ? null : _num(e.score, 0, outOf);
    if (!subject || (!grade && score == null)) return null;
    return { id: _text(e.id, 40) || _newId('gr_'), subject, kind: e.kind, grade, score, outOf: score == null ? null : outOf, date: e.date,
      topic: _text(e.topic, 120).trim(), feedback: _text(e.feedback), difficulty: DIFFICULTIES.includes(e.difficulty) ? e.difficulty : '' };
  }
  const _short = v => (typeof v === 'string' && /^[\w:.+-]{1,120}$/.test(v) ? v : '');
  function _cleanApplication(a) {
    if (!_isObj(a)) return null;
    const pick = (v, list) => (list.includes(v) ? v : '');
    const out = { status: pick(a.status, APPLICATION_STATUSES), on: _iso(a.on), decision: pick(a.decision, DECISIONS), decidedOn: _iso(a.decidedOn), reply: pick(a.reply, REPLIES) };
    return out.status || out.decision || out.reply ? out : null;
  }
  function _cleanJourney(j) {
    const src = _isObj(j) ? j : {};
    const map = (m, clean, max) => Object.fromEntries(Object.entries(_isObj(m) ? m : {}).map(([k, v]) => [_short(k), clean(v)]).filter(([k, v]) => k && v).slice(-max));
    return { applications: map(src.applications, _cleanApplication, 200),
      answers: map(src.answers, a => (_isObj(a) && _short(a.value) && isIsoDate(a.on) ? { value: a.value, on: a.on, again: _iso(a.again) } : null), 400) };
  }
  function _cleanAttempt(a) {
    if (!_isObj(a) || !_TEST_IDS.has(a.test) || !isIsoDate(a.date)) return null;
    return { id: _text(a.id, 40) || _newId('at_'), test: a.test, official: a.official === true, date: a.date, version: _text(a.version, 80), total: _num(a.total, 0, 10000),
      sections: Object.fromEntries(Object.entries(_isObj(a.sections) ? a.sections : {}).filter(([k, v]) => /^[\w-]{1,20}$/.test(k) && _num(v, 0, 10000) != null).slice(0, 12)),
      weak: _text(a.weak, 200), note: _text(a.note) };
  }
  function _cleanProject(p) {
    if (!_isObj(p) || !_text(p.title, 120).trim()) return null;
    return { id: _text(p.id, 40) || _newId('pr_'), title: _text(p.title, 120).trim(), field: _text(p.field, 40), stage: PROJECT_STAGES.includes(p.stage) ? p.stage : 'try',
      feedback: _text(p.feedback), change: _text(p.change), reflection: _text(p.reflection), startedOn: _iso(p.startedOn),
      kind: PROJECT_KINDS.includes(p.kind) ? p.kind : '', activity: _short(p.activity), goal: _text(p.goal, 300).trim(), outcome: _text(p.outcome, 300).trim(),
      milestones: (Array.isArray(p.milestones) ? p.milestones : []).filter(m => _isObj(m) && _text(m.text, 200).trim())
        .map(m => ({ id: _short(m.id).slice(0, 40) || _newId('mi_'), text: _text(m.text, 200).trim(), minutes: _num(m.minutes, 5, MINUTES_MAX) ?? 60, date: _iso(m.date), doneOn: _iso(m.doneOn) })).slice(0, MAX_MILESTONES),
      log: (Array.isArray(p.log) ? p.log : []).filter(x => _isObj(x) && PROJECT_LOG.includes(x.kind) && isIsoDate(x.on)).map(x => ({ on: x.on, kind: x.kind, text: _text(x.text) })).slice(-MAX_PROJECT_LOG),
      pausedOn: _iso(p.pausedOn), endedOn: _iso(p.endedOn), story: _short(p.story) };
  }
  function _cleanReview(r) {
    const src = _isObj(r) ? r : {};
    const undo = _isObj(src.undo) && Array.isArray(src.undo.planItems) ? {
      label: _text(src.undo.label, 200), on: _iso(src.undo.on), planItems: src.undo.planItems.map(_cleanPlanItem).filter(Boolean).slice(0, MAX_PLAN_ITEMS),
      minutes: _num(src.undo.minutes, 0, MINUTES_MAX), nextOn: _iso(src.undo.nextOn), lastOn: _iso(src.undo.lastOn), review: src.undo.review === true,
    } : null;
    return {
      lastOn: _iso(src.lastOn), nextOn: _iso(src.nextOn),
      log: (Array.isArray(src.log) ? src.log : []).filter(x => _isObj(x) && isIsoDate(x.on))
        .map(x => ({ on: x.on, minutes: _num(x.minutes, 0, MINUTES_MAX), blocker: _text(x.blocker, 200), summary: _text(x.summary, 400) })).slice(-MAX_REVIEWS),
      undo,
    };
  }

  // A plan step: a known kind, some text and two real dates, or nothing.
  // Requirement and target ids are references, kept as they are.
  function _cleanPlanItem(it) {
    if (!it || typeof it !== 'object' || !PLAN_TYPES.includes(it.type)) return null;
    if (typeof it.key !== 'string' || !it.key || !isIsoDate(it.addedOn) || !isIsoDate(it.dueDate)) return null;
    const text = typeof it.text === 'string' ? it.text.trim().slice(0, PLAN_TEXT_MAX) : '';
    if (!text) return null;
    const ids = v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x))] : []);
    return {
      id: (typeof it.id === 'string' && it.id) ? it.id : _newId('plan_'),
      key: it.key,
      priorityKey: typeof it.priorityKey === 'string' ? it.priorityKey : '',
      priorityTitle: typeof it.priorityTitle === 'string' ? it.priorityTitle.slice(0, PLAN_TEXT_MAX) : '',
      type: it.type,
      text,
      addedOn: it.addedOn,
      dueDate: it.dueDate,
      requirementIds: ids(it.requirementIds),
      targetIds: ids(it.targetIds),
      done: it.done === true,
      // Version 6
      area: PLAN_AREAS.includes(it.area) ? it.area : (_AREA_OF[it.type] ?? 'academics'),
      minutes: Math.round(_num(it.minutes, 0, 600) ?? 0),
      origin: PLAN_ORIGINS.includes(it.origin) ? it.origin : 'earlier',
      status: PLAN_STATUSES.includes(it.status) ? it.status : 'open',
      started: it.started === true, edited: it.edited === true, pinned: it.pinned === true,
      doneOn: _iso(it.doneOn), followUp: _iso(it.followUp),
      anchorId: typeof it.anchorId === 'string' && it.anchorId ? it.anchorId : null, anchorDate: _iso(it.anchorDate),
      blocker: _text(it.blocker, 200),
      outcome: _short(it.outcome),  // version 7: what came of it (outcomes.js). Set on an open step when the answer isn't known yet.
      params: _strMap(it.params),   // what the step is about: a test, an activity
      data: _strMap(it.data),       // what the student wrote while doing it
    };
  }
  const _AREA_OF = { test: 'tests', project: 'projects', deadline: 'applications', 'deadline-check': 'applications' };

  function _persist() {
    if (!_storageOK) return;            // in-memory fallback — no-op
    if (_erased) return;                // wiped: stay wiped until the page reloads
    if (_loadProblem) return;           // the unreadable save stays untouched until the student chooses
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(_state));
      _writeFailed = false;
    } catch (_) {
      // Write failed after the probe passed (e.g. quota). Altiora keeps
      // running on the in-memory copy, and savingWorks() says so.
      _writeFailed = true;
    }
  }
  let _writeFailed = false;
  // False when changes are not reaching this device's storage.
  const savingWorks = () => _storageOK && !_writeFailed && !_loadProblem;

  // Persist + notify. Called after every mutation.
  function _commit() {
    _persist();
    _notify();
  }

  function _notify() {
    // Pass a snapshot so listeners can't mutate live state by reference.
    const snapshot = getState();
    _listeners.forEach(cb => {
      try {
        cb(snapshot);
      } catch (err) {
        // A throwing listener must not break other listeners or the
        // mutation that triggered them.
        console.error('[AltioraState] subscriber threw:', err);
      }
    });
  }

  /* ─── Load / initialise ───────────────────────────────────────
   * Hydrate from storage if present, else start fresh with firstVisit
   * stamped. Either way, lastVisit is refreshed on every load.
   * ───────────────────────────────────────────────────────────── */
  function _noteVisit(now) {
    const m = _state.meta;
    if (m.lastVisit && m.lastVisit.slice(0, 10) !== now.slice(0, 10)) m.prevVisit = m.lastVisit;
    m.lastVisit = now;
  }
  // A page left open is visited again when it is next used on another day.
  function markVisit() {
    const now = new Date().toISOString();
    if ((_state.meta.lastVisit ?? '').slice(0, 10) !== now.slice(0, 10)) { _noteVisit(now); _persist(); }
    return _state.meta.prevVisit;
  }
  function _init() {
    let raw = null;
    try { raw = _storageOK ? window.localStorage.getItem(STORAGE_KEY) : null; } catch (_) { raw = null; }
    const now = new Date().toISOString();
    const saved = raw ? _readSaved(raw) : null;

    if (saved && !saved.ok) {
      // Something is saved but can't be read (damaged, or written by a newer
      // build). Never overwrite it: run on a clean in-memory plan and let the
      // student choose — download the saved data, restore a file, or start
      // again (loadProblem / startAgain). Nothing is written until then.
      _loadProblem = { kind: saved.kind, raw };
      _state = freshState();
      _state.meta.firstVisit = now;
      _state.meta.lastVisit  = now;
      return;
    }
    if (saved) {
      // Keep the save as it was before the version 6 step, once. If it can't
      // be kept (storage full), carry on: the old save is still valid data.
      try {
        if (stateVersion(JSON.parse(raw)) < 6 && window.localStorage.getItem(RECOVERY_KEY) == null) window.localStorage.setItem(RECOVERY_KEY, raw);
      } catch (_) { /* no room for a copy */ }
      _state = saved.state;
      _noteVisit(now);
    } else {
      _state = freshState();
      _state.meta.firstVisit  = now;
      _state.meta.lastVisit   = now;
      _state.meta.hasOnboarded = false;
    }
    _persist();   // write back the refreshed lastVisit / fresh defaults
  }

  /* ═══════════════════════════════════════════════════════════════
   * BACKUP: EXPORT / IMPORT
   * A file the student keeps. Nothing leaves the device and nothing is
   * stored by us — the envelope is written locally and read back locally.
   * ═══════════════════════════════════════════════════════════════ */

  /* SHA-256 (FIPS 180-4) over a UTF-8 string, synchronous so validation
   * stays a pure function. It detects a file edited or damaged after it
   * was saved; it is an integrity check, not security — anyone editing the
   * file on purpose could recompute it. */
  const _K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  function sha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str));
    const bitLen = bytes.length * 8;
    const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
    view.setUint32(padded.length - 4, bitLen >>> 0);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + _K[i] + W[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }

  // The full envelope, ready to serialise. `data` is keyed by localStorage
  // key name so a future second key needs no format change. The whole plan
  // — profile, subjects, grades, fields, shortlist, story, statement drafts,
  // checklist ticks — is the one state object under STORAGE_KEY.
  function exportBackup() {
    const data = {};
    [STORAGE_KEY].forEach(k => {
      if (k === STORAGE_KEY) {
        // Serialise the LIVE state, not the stored string: they are
        // equivalent, and this also works when storage is unavailable.
        // The visit times are device-only (ephemeral) and stay out.
        data[k] = JSON.stringify(planData(_state));
        return;
      }
      if (_storageOK) {
        const v = window.localStorage.getItem(k);
        if (v != null) data[k] = v;
      }
    });
    return {
      app: 'altiora',
      kind: 'plan',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data,
      checksum: { algorithm: 'SHA-256', value: sha256Hex(data[STORAGE_KEY]) },
    };
  }

  // The plan as it goes into a file: everything the student made, without the
  // device-only visit times. Pure; the same shape importBackup reads back.
  function planData(s) {
    const { firstVisit: _f, lastVisit: _l, prevVisit: _p, ...meta } = s.meta || {};
    return { ...s, meta };
  }

  // Plan filename: altiora-plan-YYYY-MM-DD.json (the student's local date).
  function backupFilename(now) {
    const d = now instanceof Date ? now : new Date();
    const pad = n => String(n).padStart(2, '0');
    return `altiora-plan-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  }

  // Structural check of the saved state inside a file. Hydration is
  // forgiving (it fills in missing fields for older files) — this catches
  // the opposite: a field that IS present but has the wrong type, which
  // only happens when a file was edited or damaged. Absent fields are fine.
  function _stateShapeError(inner) {
    const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
    const isStrArr = v => Array.isArray(v) && v.every(x => typeof x === 'string');
    const optional = (obj, key, ok) => !(key in obj) || obj[key] === null || ok(obj[key]);
    if ('profile' in inner && !isObj(inner.profile)) return 'profile';
    if ('shortlist' in inner && !isStrArr(inner.shortlist)) return 'shortlist';
    if ('progress' in inner && !isObj(inner.progress)) return 'progress';
    if ('meta' in inner && !isObj(inner.meta)) return 'meta';
    if ('targetTags' in inner && !(isObj(inner.targetTags) && Object.values(inner.targetTags).every(v => _TAG_IDS.has(v)))) return 'targetTags';
    if ('deadlines' in inner && !(Array.isArray(inner.deadlines) && inner.deadlines.length <= MAX_DEADLINES
        && inner.deadlines.every(d => isObj(d) && typeof d.title === 'string' && d.title.trim() && d.title.length <= DEADLINE_TITLE_MAX
          && isIsoDate(d.date) && optional(d, 'courseId', v => typeof v === 'string') && optional(d, 'owner', v => DEADLINE_OWNERS.includes(v)) && optional(d, 'done', v => typeof v === 'boolean')))) return 'deadlines';
    if ('planItems' in inner && !(Array.isArray(inner.planItems) && inner.planItems.length <= MAX_PLAN_ITEMS
        && inner.planItems.every(x => isObj(x) && _cleanPlanItem(x) && x.text.length <= PLAN_TEXT_MAX
          && optional(x, 'requirementIds', isStrArr) && optional(x, 'targetIds', isStrArr) && optional(x, 'done', v => typeof v === 'boolean')
          && optional(x, 'status', v => PLAN_STATUSES.includes(v)) && optional(x, 'origin', v => PLAN_ORIGINS.includes(v))
          && optional(x, 'params', _isObj) && optional(x, 'data', _isObj)))) return 'planItems';
    if ('targetEntry' in inner && !(isObj(inner.targetEntry) && Object.values(inner.targetEntry).every(_entryYearOk))) return 'targetEntry';
    if ('journey' in inner && !(isObj(inner.journey) && optional(inner.journey, 'applications', m => isObj(m) && Object.values(m).every(_cleanApplication))
        && optional(inner.journey, 'answers', isObj))) return 'journey';
    if ('review' in inner && !(isObj(inner.review) && optional(inner.review, 'log', Array.isArray) && optional(inner.review, 'undo', isObj))) return 'review';
    const p = inner.profile || {};
    const sys = KNOWN_SYSTEMS.includes(p.qualificationSystem) ? p.qualificationSystem : null;
    const checks = {
      stage:                 v => KNOWN_STAGES.includes(v),
      qualificationSystem:   v => KNOWN_SYSTEMS.includes(v),
      subjects:              isStrArr,
      predictedGrades:       v => typeof v === 'string' || (isObj(v) && Object.values(v).every(x => typeof x === 'string')),
      interests:             isStrArr,
      candidateFields:       isStrArr,
      likes:                 isStrArr,
      countries:             isStrArr,
      achievements:          v => Array.isArray(v) && v.every(isObj),
      applicationTasks:      isObj,
      interviewPractice:     isObj,
      statementDrafts:       v => isObj(v) && Object.values(v).every(x => typeof x === 'string'),
      yearGroup:             v => typeof v === 'string',
      yearsUntilApplication: v => Number.isInteger(v) && v >= 0 && v <= 3,
      yearSetAt:             v => typeof v === 'string' && !Number.isNaN(Date.parse(v)),
      // New in version 3, so strict: grades only from the system's scale.
      currentGrades:         v => isObj(v) && Object.values(v).every(g => sys ? gradeOnScale(sys, g)
                                    : KNOWN_SYSTEMS.some(k => gradeOnScale(k, g))),
      testPlans:             v => Array.isArray(v) && v.length <= MAX_TEST_PLANS && v.every(x => isObj(x)
                                    && _TEST_IDS.has(x.test) && _TEST_STATUS_IDS.has(x.status)
                                    && (x.targetDate === '' || x.targetDate == null || isIsoDate(x.targetDate))),
      notes:                 v => typeof v === 'string' && v.length <= NOTES_MAX,
      predictedOn:           isIsoDate,
      entryYear:             _entryYearOk,
      entryUnsure:           v => typeof v === 'boolean',
      visitReason:           v => VISIT_REASONS.includes(v),
      arrivedFrom:           _arrivalOk,
      availability:          v => isObj(v) && optional(v, 'minutes', n => _num(n, 0, MINUTES_MAX) != null) && optional(v, 'blocks', Array.isArray)
                                    && _cleanAvailability(v).blocks.length === (v.blocks ?? []).length,
      gradeLog:              v => Array.isArray(v) && v.length <= MAX_LOG && v.every(_cleanGradeEntry),
      attempts:              v => Array.isArray(v) && v.length <= MAX_LOG && v.every(_cleanAttempt),
      projects:              v => Array.isArray(v) && v.length <= MAX_PROJECTS && v.every(_cleanProject),
      timeZone:              v => typeof v === 'string',
    };
    for (const [key, ok] of Object.entries(checks)) if (!optional(p, key, ok)) return `profile.${key}`;
    return null;
  }

  const UNKNOWN_SETTING = 'That file names a stage or qualification that Altiora doesn’t have, so it can’t be restored. Nothing has been changed.';
  const DAMAGED = 'That file’s saved plan is damaged or has been edited, so it can’t be restored. Nothing has been changed.';
  const NEWER = 'That file was saved by a newer version of Altiora than this one. Nothing has been changed.';

  // Validate WITHOUT touching state. Returns { ok:true, envelope, inner } or
  // { ok:false, error } with a message meant to be shown to the student.
  // Accepts format 1 (no checksum) and 2 (checksum required and checked).
  function validateBackup(text) {
    if (typeof text !== 'string' || text.length > MAX_PLAN_FILE_BYTES) {
      return { ok: false, error: 'That file is too large to be an Altiora plan. Nothing has been changed.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return { ok: false, error: 'That file isn’t readable — it may be incomplete or not an Altiora plan file. Nothing has been changed.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.app !== 'altiora') {
      return { ok: false, error: 'That file isn’t an Altiora plan. Nothing has been changed.' };
    }
    // A LOWER version is not an error: it is an older file, and it goes
    // through the same hydration path old localStorage saves take.
    const v = parsed.schemaVersion ?? 1;
    if (!Number.isInteger(v) || v < 1) return { ok: false, error: DAMAGED };
    if (v > SCHEMA_VERSION) return { ok: false, error: NEWER };
    if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)
        || typeof parsed.data[STORAGE_KEY] !== 'string') {
      return { ok: false, error: 'That file is missing its saved plan. Nothing has been changed.' };
    }
    const raw = parsed.data[STORAGE_KEY];
    if (v >= 2) {
      const sum = parsed.checksum;
      if (!sum || sum.algorithm !== 'SHA-256' || typeof sum.value !== 'string'
          || sum.value.toLowerCase() !== sha256Hex(raw)) {
        return { ok: false, error: DAMAGED };
      }
    }
    // The payload must itself be parseable and well-formed before we accept
    // the file — otherwise a truncated export would validate and wipe state.
    let inner;
    try { inner = JSON.parse(raw); } catch (_) { return { ok: false, error: DAMAGED }; }
    if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return { ok: false, error: DAMAGED };
    // The state's own version: a newer one is refused like a newer file; one
    // that is not a whole number, or that claims to be newer than its file, is damage.
    const sv = stateVersion(inner);
    if (!Number.isInteger(sv) || sv < 1) return { ok: false, error: DAMAGED };
    if (sv > SCHEMA_VERSION) return { ok: false, error: NEWER };
    if ('schemaVersion' in inner && sv > v) return { ok: false, error: DAMAGED };
    const bad = _stateShapeError(inner);
    if (bad === 'profile.stage' || bad === 'profile.qualificationSystem') return { ok: false, error: UNKNOWN_SETTING };
    if (bad) return { ok: false, error: DAMAGED };
    return { ok: true, envelope: parsed, inner };
  }

  // What a plan holds, as counts, for the restore confirmation and for the
  // "currently on this device" comparison. Reads the HYDRATED shape, so an
  // older file is described exactly as it will load. Pure.
  function describePlan(stateLike) {
    // Always hydrate (idempotent on current state) so an older file's
    // missing fields are filled exactly as they will be on restore.
    const s = _hydrateFromRaw(JSON.stringify(stateLike ?? {}));
    const p = s.profile;
    const grades = p.predictedGrades;
    const drafts = Object.values(p.statementDrafts || {});
    return {
      qualificationSystem: p.qualificationSystem || null,
      yearGroup: p.yearGroup || null,
      stage: p.stage || null,
      subjects: p.subjects.length,
      grades: typeof grades === 'string' ? (grades ? 1 : 0)
        : (grades && typeof grades === 'object' ? Object.values(grades).filter(Boolean).length : 0),
      fields: p.candidateFields.length,
      likes: (p.likes ?? []).length,
      countries: p.countries.length,
      shortlist: s.shortlist.length,
      shortlistIds: s.shortlist.slice(),   // the ids themselves, so the caller can tell courses from retired ones
      story: p.achievements.length,
      draftWords: drafts.reduce((n, d) => n + (d.trim() ? d.trim().split(/\s+/).length : 0), 0),
      checklistTicks: Object.keys(p.applicationTasks).length,
      currentGrades: Object.keys(p.currentGrades).length,
      testPlans: p.testPlans.length,
      notesChars: p.notes.length,
      targetTags: Object.keys(s.targetTags).length,
      deadlines: s.deadlines.length,
      planItems: s.planItems.length,
      gradeLog: p.gradeLog.length,
      attempts: p.attempts.length,
      projects: p.projects.length,
      checkIns: s.review.log.length,
      applications: Object.keys(s.journey.applications).length,
    };
  }

  // All-or-nothing REPLACE. Validates first; only on success does any
  // state change happen. Returns the same result shape as validateBackup.
  function importBackup(text) {
    const res = validateBackup(text);
    if (!res.ok) return res;
    const raw = res.envelope.data[STORAGE_KEY];
    // The SAME hydration path old saves use — no parallel migration, so a
    // format-1 file and a format-2 file load identically.
    const next = _hydrateFromRaw(raw);
    // Visit times belong to this device, not to the file.
    next.meta.firstVisit = _state.meta.firstVisit;
    next.meta.prevVisit = _state.meta.prevVisit;
    next.meta.lastVisit = new Date().toISOString();
    _state = next;
    _loadProblem = null;   // restoring a file is one of the ways out of an unreadable save
    OWNED_KEYS.filter(k => k !== STORAGE_KEY).forEach(k => {
      const v = res.envelope.data[k];
      if (_storageOK && typeof v === 'string') {
        try { window.localStorage.setItem(k, v); } catch (_) { /* quota — keep going */ }
      }
    });
    _commit();
    return { ok: true, envelope: res.envelope };
  }

  /* ─── Deep-ish clone for reads ────────────────────────────────
   * structuredClone where available, JSON fallback otherwise. Keeps
   * getState() callers from mutating internal state by reference.
   * ───────────────────────────────────────────────────────────── */
  function _clone(obj) {
    if (typeof structuredClone === 'function') return structuredClone(obj);
    return JSON.parse(JSON.stringify(obj));
  }

  /* ═══════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════ */

  function getState()    { return _clone(_state); }
  function getProfile()  { return _clone(_state.profile); }
  function getShortlist(){ return _state.shortlist.slice(); }
  function getProgress() { return _clone(_state.progress); }

  function setStage(stage) {
    _state.profile.stage = stage;
    _commit();
  }

  // Merge a partial object into profile. Only known keys are copied so
  // a stray field can't pollute the shape.
  function setProfile(partial) {
    if (!partial || typeof partial !== 'object') return;
    const allowed = ['stage', 'qualificationSystem', 'subjects', 'predictedGrades', 'interests', 'likes', 'countries', 'candidateFields',
                     'yearGroup', 'yearsUntilApplication', 'yearSetAt', 'applicationTasks', 'visitReason', 'arrivedFrom'];
    const prevSystem = _state.profile.qualificationSystem, before = _state.profile.predictedGrades;
    allowed.forEach(key => {
      if (key in partial) _state.profile[key] = partial[key];
    });
    // Current grades belong to one system's scale and to the listed
    // subjects: a new system clears them, a dropped subject drops its grade.
    if (_state.profile.qualificationSystem !== prevSystem && 'qualificationSystem' in partial
        && prevSystem != null) {
      _state.profile.currentGrades = {};
    } else if ('subjects' in partial && Array.isArray(partial.subjects)) {
      _state.profile.currentGrades = Object.fromEntries(Object.entries(_state.profile.currentGrades || {})
        .filter(([s]) => partial.subjects.includes(s)));
    }
    if ('predictedGrades' in partial) _notePredicted(before, prevSystem === _state.profile.qualificationSystem);
    _commit();
  }

  /**
   * Another qualification. Its subjects and grades mean nothing on the new one's lists, so they are put aside, not
   * dropped, and come back if the student does. A subject both have stays. `names`: the subjects the new one has.
   */
  function switchSystem(sys, names) {
    const p = _state.profile, was = p.qualificationSystem;
    if (!KNOWN_SYSTEMS.includes(sys) || sys === was) return false;
    const kept = { ...p.otherSystems }, back = kept[sys];
    if (was && (p.subjects.length || p.predictedGrades)) kept[was] = { subjects: p.subjects, predictedGrades: p.predictedGrades, currentGrades: p.currentGrades, predictedOn: p.predictedOn };
    delete kept[sys];
    p.qualificationSystem = sys;
    p.subjects = back ? back.subjects : p.subjects.filter(s => names.includes(s));
    p.predictedGrades = back?.predictedGrades ?? null;
    p.currentGrades = back?.currentGrades ?? {};
    p.predictedOn = back?.predictedOn ?? null;
    p.otherSystems = kept;
    _commit();
    return true;
  }

  /* ─── One record for grades and tests ─────────────────────────
   * The history on My progress and the values on the profile are the same
   * facts, so each write keeps the other in step:
   *   working grade in the log   = the current grade (latest by date)
   *   predicted grade in the log = the predicted grade (latest by date)
   *   official test attempt      = the test plan is 'taken'
   * A mock, a target or a practice paper changes neither.
   * ───────────────────────────────────────────────────────────── */
  const _today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const _latest = (kind, subject) => _state.profile.gradeLog.filter(e => e.kind === kind && e.subject === subject && e.grade).pop() ?? null;
  // Log a grade the student set on their profile: one entry a day for each subject.
  function _logGrade(kind, subject, grade, date) {
    const log = _state.profile.gradeLog, same = log.find(e => e.kind === kind && e.subject === subject && e.date === date);
    if (same) { same.grade = grade; same.score = same.outOf = null; return; }
    const e = log.length < MAX_LOG ? _cleanGradeEntry({ kind, subject, grade, date }) : null;
    if (e) { log.push(e); log.sort((a, b) => a.date.localeCompare(b.date)); }
  }
  function _notePredicted(before, sameSystem) {
    const p = _state.profile, now = p.predictedGrades;
    if (JSON.stringify(before ?? null) === JSON.stringify(now ?? null)) return;
    const today = _today(), was = p.predictedOn;
    // A first grade is a starting point; a changed one is history worth keeping.
    if (sameSystem && _isObj(before) && _isObj(now)) for (const [s, g] of Object.entries(now)) {
      if (!before[s] || before[s] === g || !gradeOnScale(p.qualificationSystem, g)) continue;
      if (was && was < today && !_latest('predicted', s)) _logGrade('predicted', s, before[s], was);
      _logGrade('predicted', s, g, today);
    }
    p.predictedOn = now == null ? null : today;
  }
  // After the log changes: the latest working or predicted grade is the current value.
  function _syncGrade(kind, subject) {
    const p = _state.profile, e = _latest(kind, subject);
    if (!e || !p.subjects.includes(subject) || !gradeOnScale(p.qualificationSystem, e.grade)) return;
    if (kind === 'working') p.currentGrades = { ...p.currentGrades, [subject]: e.grade };
    if (kind === 'predicted' && p.qualificationSystem !== 'IB') {   // the IB prediction is one total, not a grade for each subject
      p.predictedGrades = { ...(_isObj(p.predictedGrades) ? p.predictedGrades : {}), [subject]: e.grade };
      if (!p.predictedOn || e.date > p.predictedOn) p.predictedOn = e.date;
    }
  }
  function _syncAttempt(test, was = null) {
    const p = _state.profile, last = p.attempts.filter(a => a.official && a.test === test).pop();
    const plan = p.testPlans.find(x => x.test === test && x.status !== 'taken') ?? p.testPlans.find(x => x.test === test);
    if (last) {
      if (!plan) { if (p.testPlans.length < MAX_TEST_PLANS) p.testPlans.push(_cleanTestPlan({ test, status: 'taken', targetDate: last.date })); }
      else if (!plan.targetDate || plan.targetDate <= last.date || plan.status === 'taken') { plan.status = 'taken'; plan.targetDate = last.date; }
    } else if (was && plan?.status === 'taken' && plan.targetDate === was.date) { plan.status = 'planned'; plan.targetDate = ''; }
  }
  function _syncRecord(kind, now, was) {
    if (kind === 'gradeLog') for (const e of [now, was]) { if (e) _syncGrade(e.kind, e.subject); }
    // Only an official sitting says anything about the plan: a practice paper never marks a test as taken.
    if (kind === 'attempts' && (now?.official || was?.official)) for (const t of new Set([now?.test, was?.test].filter(Boolean))) _syncAttempt(t, was?.official ? was : null);
  }
  function confirmGrades() { _state.profile.predictedOn = _today(); _commit(); }

  /* ─── Profile details: current grades, test plans, notes ──────
   * Each setter takes values from the controlled lists only and returns
   * whether the change was made, so a caller can never store free text
   * where a grade, test or status belongs.
   * ───────────────────────────────────────────────────────────── */
  // Set (or, with '' / null, clear) the current grade for one subject.
  function setCurrentGrade(subject, grade) {
    if (typeof subject !== 'string' || !subject) return false;
    const map = { ...(_state.profile.currentGrades || {}) };
    if (grade === '' || grade == null) delete map[subject];
    else if (gradeOnScale(_state.profile.qualificationSystem, grade)) map[subject] = grade;
    else return false;
    _state.profile.currentGrades = map;
    if (map[subject]) _logGrade('working', subject, grade, _today());
    _commit();
    return true;
  }
  function getTestPlans() { return _clone(_state.profile.testPlans || []); }
  // Returns the new plan's id, or null when the test or status is not on its list.
  function addTestPlan(plan) {
    if (!plan || typeof plan !== 'object' || !_TEST_IDS.has(plan.test)) return null;
    const list = _state.profile.testPlans || (_state.profile.testPlans = []);
    if (list.length >= MAX_TEST_PLANS) return null;
    const status = plan.status ?? 'considering';
    const targetDate = plan.targetDate ?? '';
    if (!_TEST_STATUS_IDS.has(status) || !(targetDate === '' || isIsoDate(targetDate))) return null;
    const entry = { id: _newId('test_'), test: plan.test, status, targetDate };
    list.push(entry);
    _commit();
    return entry.id;
  }
  // Change a plan's test, status or target date ('' clears the date).
  function updateTestPlan(id, partial) {
    const entry = (_state.profile.testPlans || []).find(x => x.id === id);
    if (!entry || !partial || typeof partial !== 'object') return false;
    const next = { ...entry };
    if ('test' in partial) next.test = partial.test;
    if ('status' in partial) next.status = partial.status;
    if ('targetDate' in partial) next.targetDate = partial.targetDate ?? '';
    if ('target' in partial) { if (_num(partial.target, 0, 10000) == null) delete next.target; else next.target = partial.target; }
    if (!_TEST_IDS.has(next.test) || !_TEST_STATUS_IDS.has(next.status)
        || !(next.targetDate === '' || isIsoDate(next.targetDate))) return false;
    if (!('target' in next)) delete entry.target;
    Object.assign(entry, next);
    _commit();
    return true;
  }
  function removeTestPlan(id) {
    const list = _state.profile.testPlans || [];
    const i = list.findIndex(x => x.id === id);
    if (i === -1) return false;
    list.splice(i, 1);
    _commit();
    return true;
  }
  // The plan for one test, whatever asks: the checklist, a finished step or an answer.
  function setTestPlan(test, status, targetDate) {
    const plan = (_state.profile.testPlans || []).find(p => p.test === test);
    if (!plan) return addTestPlan({ test, status, targetDate: targetDate ?? '' }) != null;
    return updateTestPlan(plan.id, targetDate === undefined ? { status } : { status, targetDate });
  }
  // Notes are the student's own words: kept verbatim, cut at NOTES_MAX.
  function setNotes(text) {
    _state.profile.notes = (text == null ? '' : String(text)).slice(0, NOTES_MAX);
    _commit();
  }

  /* ─── Targets ─────────────────────────────────────────────────
   * A target is a course id: a reference to the course and its
   * requirement record, never a copy. The order is the student's own.
   * ───────────────────────────────────────────────────────────── */
  function getTargetTags() { return { ..._state.targetTags }; }
  // The student's label for a target; '' or null clears it.
  function setTargetTag(courseId, tag) {
    if (!_state.shortlist.includes(courseId)) return false;
    if (tag === '' || tag == null) delete _state.targetTags[courseId];
    else if (_TAG_IDS.has(tag)) _state.targetTags[courseId] = tag;
    else return false;
    _commit();
    return true;
  }
  // Move a target up (-1) or down (+1) in the student's order.
  function moveTarget(courseId, delta) {
    const list = _state.shortlist;
    const i = list.indexOf(courseId);
    const j = i + (delta < 0 ? -1 : 1);
    if (i === -1 || j < 0 || j >= list.length) return false;
    [list[i], list[j]] = [list[j], list[i]];
    _commit();
    return true;
  }
  // Put the targets in a new order. Must name exactly the current ids.
  function reorderTargets(ids) {
    if (!Array.isArray(ids) || ids.length !== _state.shortlist.length
        || new Set(ids).size !== ids.length || !ids.every(id => _state.shortlist.includes(id))) return false;
    _state.shortlist = ids.slice();
    _commit();
    return true;
  }

  /* ─── The student's own deadlines ─────────────────────────────
   * Dates the student adds (a school's internal deadline, an open day).
   * Never mixed with the verified dates Altiora shows.
   * ───────────────────────────────────────────────────────────── */
  function getDeadlines() { return _clone(_state.deadlines); }
  // Returns the new deadline's id, or null when the title or date is not valid.
  function addDeadline(d) {
    if (_state.deadlines.length >= MAX_DEADLINES) return null;
    const clean = _cleanDeadline({ ...(d || {}), id: undefined, done: false });
    if (!clean) return null;
    _state.deadlines.push(clean);
    _commit();
    return clean.id;
  }
  function updateDeadline(id, partial) {
    const entry = _state.deadlines.find(x => x.id === id);
    if (!entry || !partial || typeof partial !== 'object') return false;
    const clean = _cleanDeadline({ ...entry, ...partial, id: entry.id });
    if (!clean) return false;
    Object.assign(entry, clean);
    _commit();
    return true;
  }
  function removeDeadline(id) {
    const i = _state.deadlines.findIndex(x => x.id === id);
    if (i === -1) return false;
    _state.deadlines.splice(i, 1);
    _commit();
    return true;
  }

  /* ─── The 30/90-day plan ──────────────────────────────────────
   * Steps made by counsel.js and kept here, so the student can edit,
   * tick and remove them. A step's key says which template step and priority
   * it came from: adding the same step twice changes nothing, so an edited
   * or ticked step is never overwritten.
   * ───────────────────────────────────────────────────────────── */
  function getPlanItems() { return _clone(_state.planItems); }
  // Add generated steps. Returns how many were new.
  function addPlanItems(steps) {
    const have = new Set(_state.planItems.map(x => x.key));
    let added = 0;
    for (const step of Array.isArray(steps) ? steps : []) {
      if (_state.planItems.length >= MAX_PLAN_ITEMS) break;
      const clean = _cleanPlanItem({ ...(step || {}), id: undefined, done: false });
      if (!clean || have.has(clean.key)) continue;
      have.add(clean.key);
      _state.planItems.push(clean);
      added += 1;
    }
    if (added) _commit();
    return added;
  }
  // Change a step's text, due date or tick. False when the result isn't valid.
  function updatePlanItem(id, partial) {
    const entry = _state.planItems.find(x => x.id === id);
    if (!entry || !partial || typeof partial !== 'object') return false;
    if ('key' in partial && _state.planItems.some(x => x !== entry && x.key === partial.key)) return false;   // one step to a key
    const next = { ...entry };
    ['key', 'priorityKey', 'priorityTitle', 'params', 'targetIds', 'requirementIds', 'text', 'dueDate', 'done', 'status', 'started', 'edited', 'pinned', 'doneOn', 'followUp', 'blocker', 'data', 'minutes', 'outcome', 'anchorId', 'anchorDate'].forEach(k => { if (k in partial) next[k] = partial[k]; });
    const clean = _cleanPlanItem(next);
    if (!clean) return false;
    Object.assign(entry, clean);
    _commit();
    return true;
  }
  function removePlanItem(id) {
    const i = _state.planItems.findIndex(x => x.id === id);
    if (i === -1) return false;
    _state.planItems.splice(i, 1);
    _commit();
    return true;
  }

  /* ─── The weekly experience (version 6) ─── */
  // The entry year: a year, 'unsure', or null to follow the year group.
  function setEntryYear(y) {
    if (!(y === null || y === 'unsure' || _entryYearOk(y))) return false;
    _state.profile.entryUnsure = y === 'unsure';
    _state.profile.entryYear = _entryYearOk(y) ? y : null;
    _commit();
    return true;
  }
  // One course for another entry year (null: the same as the rest).
  function setTargetEntry(courseId, y) {
    if (!_state.shortlist.includes(courseId) || !(y === null || _entryYearOk(y))) return false;
    if (y === null) delete _state.targetEntry[courseId]; else _state.targetEntry[courseId] = y;
    _commit();
    return true;
  }
  function setAvailability(partial) {
    _state.profile.availability = _cleanAvailability({ ..._state.profile.availability, ...(_isObj(partial) ? partial : {}) });
    _commit();
  }
  function setTimeZone(z) {
    if (typeof z !== 'string' || _state.profile.timeZone === z) return;
    _state.profile.timeZone = _text(z, 60);
    _commit();
  }
  // Histories: add, change or remove one entry. False or null when not valid.
  const _lists = { gradeLog: [_cleanGradeEntry, MAX_LOG], attempts: [_cleanAttempt, MAX_LOG], projects: [_cleanProject, MAX_PROJECTS] };
  function addRecord(kind, entry) {
    const [clean, max] = _lists[kind] ?? [];
    const e = clean && _state.profile[kind].length < max ? clean({ ...(entry || {}), id: '' }) : null;
    if (!e) return null;
    _state.profile[kind].push(e);
    if (e.date) _state.profile[kind].sort((a, b) => a.date.localeCompare(b.date));
    _syncRecord(kind, e, null);
    _commit();
    return e.id;
  }
  function updateRecord(kind, id, partial) {
    const [clean] = _lists[kind] ?? [];
    const i = clean ? _state.profile[kind].findIndex(x => x.id === id) : -1;
    const e = i < 0 ? null : clean({ ..._state.profile[kind][i], ...(_isObj(partial) ? partial : {}), id });
    if (!e) return false;
    const was = _state.profile[kind][i];
    _state.profile[kind][i] = e;
    if (e.date) _state.profile[kind].sort((a, b) => a.date.localeCompare(b.date));
    _syncRecord(kind, e, was);
    _commit();
    return true;
  }
  // One line in a project's own record: what was done, and when. Nothing is replaced.
  function logProject(id, kind, text = '', patch = {}) {
    const p = _state.profile.projects.find(x => x.id === id);
    return !!p && PROJECT_LOG.includes(kind) && updateRecord('projects', id, { ...patch, log: [...p.log, { on: _today(), kind, text }] });
  }
  function removeRecord(kind, id) {
    const i = _lists[kind] ? _state.profile[kind].findIndex(x => x.id === id) : -1;
    if (i < 0) return false;
    const [was] = _state.profile[kind].splice(i, 1);
    _syncRecord(kind, null, was);
    _commit();
    return true;
  }
  /* ─── What happened (version 7) ─── */
  function getJourney() { return _clone(_state.journey); }
  // Record what happened to one or more applications.
  function setApplication(ids, patch) {
    if (!Array.isArray(ids) || !_isObj(patch)) return false;
    const apps = _state.journey.applications;
    for (const id of ids) {
      if (!_state.shortlist.includes(id)) continue;
      // An answer belongs to an application that was sent. Saying it wasn't sent takes the answer away too.
      const unsent = 'status' in patch && patch.status !== 'submitted' ? { decision: '', decidedOn: '', reply: '' } : {};
      const a = _cleanApplication({ ...(apps[id] ?? {}), ...unsent, ...patch });
      if (a) apps[id] = a; else delete apps[id];
      // One place can be accepted: the rest are no longer accepted.
      if (patch.reply === 'accepted') for (const k of Object.keys(apps)) if (k !== id && apps[k].reply === 'accepted') apps[k].reply = 'declined';
    }
    _commit();
    return true;
  }
  // Answer one of the questions lifecycle.js asks. again: ask once more on that day.
  function setAnswer(id, value, again = '') {
    if (!_short(id) || !_short(value)) return false;
    _state.journey.answers[id] = { value, on: _today(), again: _iso(again) };
    _commit();
    return true;
  }
  function clearAnswer(id) { if (_state.journey.answers[id]) { delete _state.journey.answers[id]; _commit(); } }

  // Replace the plan with a revision, keeping the plan before it for one undo.
  // All or nothing: a step that isn't valid leaves the plan as it was.
  // `review`: this revision is a finished check-in.
  function revisePlan({ planItems, label, today, minutes, review = null }) {
    if (!Array.isArray(planItems) || planItems.length > MAX_PLAN_ITEMS) return false;
    const next = planItems.map(_cleanPlanItem);
    if (next.some(x => !x) || new Set(next.map(x => x.key)).size !== next.length) return false;
    const r = _state.review;
    r.undo = _cleanReview({ undo: { label, on: today, planItems: _state.planItems, minutes: _state.profile.availability.minutes, nextOn: r.nextOn, lastOn: r.lastOn, review: !!review } }).undo;
    _state.planItems = next;
    if (minutes !== undefined) _state.profile.availability = _cleanAvailability({ ..._state.profile.availability, minutes });
    if (review) {
      r.lastOn = _iso(today);
      r.nextOn = _iso(review.nextOn);
      r.log = _cleanReview({ log: [...r.log, { on: today, minutes, blocker: review.blocker, summary: review.summary }] }).log;
    }
    _commit();
    return true;
  }
  // Put the plan back as it was before the last revision. What was finished
  // or written since then is kept.
  function undoRevision() {
    const r = _state.review, u = r.undo;
    if (!u) return false;
    const now = new Map(_state.planItems.map(x => [x.key, x]));
    const kept = u.planItems.map(x => { const n = now.get(x.key); return n && (n.done || Object.keys(n.data).length) ? { ...x, done: n.done, doneOn: n.doneOn, data: n.data, started: n.started } : x; });
    const have = new Set(kept.map(x => x.key));
    _state.planItems = [...kept, ..._state.planItems.filter(x => !have.has(x.key) && (x.done || x.origin === 'student' || Object.keys(x.data).length))].slice(0, MAX_PLAN_ITEMS);
    _state.profile.availability = _cleanAvailability({ ..._state.profile.availability, minutes: u.minutes });
    if (u.review) { r.log.pop(); r.lastOn = u.lastOn; r.nextOn = u.nextOn; }
    r.undo = null;
    _commit();
    return true;
  }
  function setNextCheckIn(iso) {
    if (iso !== '' && !isIsoDate(iso)) return false;
    _state.review.nextOn = iso;
    _commit();
    return true;
  }
  function getReview() { return _clone(_state.review); }

  /* ─── Accepted suggestions ────────────────────────────────────
   * Store the result of changes a student accepted, in one write. These five parts are the only ones a
   * proposal can reach: any other key is ignored. All or nothing: if
   * cleaning would drop or cut any entry, nothing is stored.
   * ───────────────────────────────────────────────────────────── */
  function applyReviewed(next) {
    if (!next || typeof next !== 'object') return false;
    const p = _state.profile;
    const sys = p.qualificationSystem;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const out = {};
    if ('predictedGrades' in next) {
      out.predictedGrades = _cleanPredicted(sys, next.predictedGrades);
      if (!same(out.predictedGrades, next.predictedGrades)) return false;
    }
    if ('currentGrades' in next) {
      out.currentGrades = _cleanGradeMap(sys, next.currentGrades);
      if (!same(out.currentGrades, next.currentGrades)) return false;
    }
    const lists = { testPlans: [_cleanTestPlan, MAX_TEST_PLANS], deadlines: [_cleanDeadline, MAX_DEADLINES], planItems: [_cleanPlanItem, MAX_PLAN_ITEMS] };
    for (const [key, [clean, max]] of Object.entries(lists)) {
      if (!(key in next)) continue;
      if (!Array.isArray(next[key]) || next[key].length > max) return false;
      out[key] = next[key].map(clean);
      if (out[key].some(x => !x)) return false;
    }
    const before = p.predictedGrades;
    ['predictedGrades', 'currentGrades', 'testPlans'].forEach(k => { if (k in out) p[k] = out[k]; });
    if ('predictedGrades' in out) _notePredicted(before, true);
    if ('currentGrades' in out) for (const [s, g] of Object.entries(out.currentGrades)) if (_latest('working', s)?.grade !== g) _logGrade('working', s, g, _today());
    ['deadlines', 'planItems'].forEach(k => { if (k in out) _state[k] = out[k]; });
    _commit();
    return true;
  }

  /* ─── An unreadable save ──────────────────────────────────────
   * loadProblem() says whether the plan saved on this device could not be
   * read; damagedSave() is its exact text, for the student to download;
   * startAgain() replaces it with a fresh plan (the student's choice).
   * ───────────────────────────────────────────────────────────── */
  function loadProblem() { return _loadProblem ? { kind: _loadProblem.kind } : null; }
  function damagedSave() { return _loadProblem ? _loadProblem.raw : null; }
  function startAgain() {
    if (!_loadProblem) return;
    _loadProblem = null;
    const now = new Date().toISOString();
    _state = freshState();
    _state.meta.firstVisit = now;
    _state.meta.lastVisit = now;
    _commit();
  }

  /* ─── Candidate fields ────────────────────────────────────────
   * The fields a student has saved (data/fields.js ids), newest last. No limit.
   * ───────────────────────────────────────────────────────────── */
  function getCandidateFields() {
    const cf = _state.profile.candidateFields;
    return Array.isArray(cf) ? cf.slice() : [];
  }

  function addCandidateField(categoryId) {
    if (typeof categoryId !== 'string' || !categoryId) return false;
    if (!Array.isArray(_state.profile.candidateFields)) _state.profile.candidateFields = [];
    const cf = _state.profile.candidateFields;
    if (cf.includes(categoryId)) return true;
    cf.push(categoryId);
    _commit();
    return true;
  }

  function removeCandidateField(categoryId) {
    if (!Array.isArray(_state.profile.candidateFields)) return;
    const cf = _state.profile.candidateFields;
    const i = cf.indexOf(categoryId);
    if (i !== -1) {
      cf.splice(i, 1);
      _commit();
    }
  }

  /* ─── Achievements & activities log ───────────────────────────
   * A tracker only: the student's own record of awards, certificates,
   * roles, volunteering, work experience, and activities — for use in
   * personal statements, applications, and interviews. Deliberately NO
   * university-matching or scoring on top of this: universities don't
   * publish verifiable extracurricular weightings, so any matching
   * would mean fabricating data.
   * ───────────────────────────────────────────────────────────── */
  const ACHIEVEMENT_TYPES = [
    { id: 'award',        label: 'Award / Prize' },
    { id: 'certificate',  label: 'Certificate / Qualification' },
    { id: 'competition',  label: 'Competition' },
    { id: 'project',      label: 'Project' },
    { id: 'leadership',   label: 'Leadership / Role' },
    { id: 'volunteering', label: 'Volunteering / Community' },
    { id: 'work',         label: 'Work Experience / Internship' },
    { id: 'activity',     label: 'Extracurricular Activity' },
    // Widened categories — the things students overlook. "Paid work" and
    // "Volunteering or community" were specified but collide with the
    // existing work / volunteering types, which stay authoritative.
    { id: 'caring',       label: 'Caring or family responsibility' },
    { id: 'sport',        label: 'Sport' },
    { id: 'arts',         label: 'Arts or music' },
    { id: 'club',         label: 'Club or society' },
    { id: 'selftaught',   label: 'Self-taught or independent learning' },
    { id: 'other',        label: 'Other' },
  ];
  const _ACHIEVEMENT_TYPE_IDS = new Set(ACHIEVEMENT_TYPES.map(t => t.id));
  // Scalar (string) fields. Basic metadata first, then the three counsel-style
  // reflection prompts that turn a record into a story. `fields` (the field
  // tags) is an array and handled separately below.
  const _ACHIEVEMENT_FIELDS   = ['type', 'title', 'organisation', 'level', 'date', 'description',
                                 'situation', 'whatIDid', 'whatItTaught', 'whyItMattered'];

  function _achievementsRef() {
    if (!Array.isArray(_state.profile.achievements)) _state.profile.achievements = [];
    return _state.profile.achievements;
  }

  // Copy only known fields, as trimmed strings; unknown keys can't pollute
  // the shape, and optional fields normalise to '' rather than undefined.
  function _sanitizeAchievementFields(source, target) {
    _ACHIEVEMENT_FIELDS.forEach(key => {
      if (key in source) target[key] = (source[key] == null) ? '' : String(source[key]).trim();
    });
    return target;
  }

  // Field tags: an array of candidate-field category ids. Deduped, coerced to
  // non-empty strings. Kept even when a field is later unpinned — the caller
  // decides how to display an inactive tag; the data is never silently dropped.
  function _sanitizeAchievementFieldTags(source) {
    if (!Array.isArray(source)) return [];
    const out = [];
    source.forEach(f => {
      const s = (f == null) ? '' : String(f).trim();
      if (s && !out.includes(s)) out.push(s);
    });
    return out;
  }

  function getAchievements() {
    return _clone(_achievementsRef());
  }

  // Returns the new entry's id, or null when the entry is invalid
  // (type must be from ACHIEVEMENT_TYPES; title must be non-empty).
  function addAchievement(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const clean = _sanitizeAchievementFields(entry, {
      type: '', title: '', organisation: '', level: '', date: '', description: '',
      situation: '', whatIDid: '', whatItTaught: '', whyItMattered: '',
    });
    if (!_ACHIEVEMENT_TYPE_IDS.has(clean.type) || !clean.title) return null;
    clean.fields = _sanitizeAchievementFieldTags(entry.fields);
    clean.id = 'ach_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    _achievementsRef().push(clean);
    _commit();
    return clean.id;
  }

  // Merge a partial update into an existing entry. Returns true on success;
  // false when the entry doesn't exist or the update would break validity.
  function updateAchievement(id, partial) {
    if (!partial || typeof partial !== 'object') return false;
    const entry = _achievementsRef().find(a => a.id === id);
    if (!entry) return false;
    const merged = _sanitizeAchievementFields(partial, { ...entry });
    if (!_ACHIEVEMENT_TYPE_IDS.has(merged.type) || !merged.title) return false;
    if ('fields' in partial) merged.fields = _sanitizeAchievementFieldTags(partial.fields);
    Object.assign(entry, merged);
    _commit();
    return true;
  }

  function removeAchievement(id) {
    const list = _achievementsRef();
    const i = list.findIndex(a => a.id === id);
    if (i !== -1) {
      list.splice(i, 1);
      _commit();
    }
  }

  /* ─── Applying checklist ──────────────────────────────────────
   * Completed-task state for the Applying dashboard, keyed by STABLE
   * task ids (e.g. "test-reg:ESAT"). Because ids are derived from the
   * task's meaning rather than its position, a checked task keeps its
   * tick when the shortlist changes around it, and tasks that stop
   * applying simply stop being generated — their state is harmless.
   * ───────────────────────────────────────────────────────────── */
  function _tasksRef() {
    if (!_state.profile.applicationTasks || typeof _state.profile.applicationTasks !== 'object') {
      _state.profile.applicationTasks = {};
    }
    return _state.profile.applicationTasks;
  }

  function getApplicationTasks() {
    return { ..._tasksRef() };
  }

  function isApplicationTaskDone(taskId) {
    return _tasksRef()[taskId] === true;
  }

  function setApplicationTask(taskId, done) {
    if (typeof taskId !== 'string' || !taskId) return;
    const tasks = _tasksRef();
    if (done) tasks[taskId] = true; else delete tasks[taskId];
    _commit();
  }

  /* ─── Interview practice ──────────────────────────────────────
   * Only which prompts the student has marked as practised: a map of
   * promptKey → true ("story:<entryId>" or "q:<questionId>"). No answers,
   * recordings or timings are stored.
   * ───────────────────────────────────────────────────────────── */
  function _practiceRef() {
    if (!_state.profile.interviewPractice || typeof _state.profile.interviewPractice !== 'object') {
      _state.profile.interviewPractice = {};
    }
    return _state.profile.interviewPractice;
  }
  function isInterviewPractised(key) {
    return _practiceRef()[key] === true;
  }
  function setInterviewPractised(key, done) {
    if (typeof key !== 'string' || !key) return;
    const marks = _practiceRef();
    if (done) marks[key] = true; else delete marks[key];
    _commit();
  }

  /* ─── UCAS statement drafts ───────────────────────────────────
   * Three long-form strings, one per official question. Draft text is
   * stored verbatim (no trimming — whitespace is the student's own and
   * counts toward the UCAS character limit).
   * ───────────────────────────────────────────────────────────── */
  function _draftsRef() {
    const d = _state.profile.statementDrafts;
    if (!d || typeof d !== 'object') {
      _state.profile.statementDrafts = { q1: '', q2: '', q3: '' };
    }
    return _state.profile.statementDrafts;
  }

  function getStatementDrafts() {
    return { ..._draftsRef() };
  }

  function setStatementDraft(q, text) {
    if (!['q1', 'q2', 'q3'].includes(q)) return;
    _draftsRef()[q] = (text == null) ? '' : String(text);
    _commit();
  }

  function addToShortlist(courseId) {
    if (typeof courseId !== 'string' || !courseId) return;
    if (!_state.shortlist.includes(courseId)) {
      _state.shortlist.push(courseId);
      delete _state.journey.applications[courseId];   // saving a course says nothing about applying to it, whatever an earlier save of it held
      _commit();
    }
  }

  function removeFromShortlist(courseId) {
    const i = _state.shortlist.indexOf(courseId);
    if (i === -1) return null;
    const apps = _state.journey.applications, was = _clone({ id: courseId, at: i, tag: _state.targetTags[courseId] ?? null, entry: _state.targetEntry[courseId] ?? null, application: apps[courseId] ?? null });
    _state.shortlist.splice(i, 1);
    delete _state.targetTags[courseId];
    delete _state.targetEntry[courseId];
    delete apps[courseId];
    _commit();
    return was;
  }
  /** Undo a removal: the course goes back to its place with its label, entry year and application, from what removeFromShortlist() returned. */
  function restoreToShortlist(was) {
    if (!was || _state.shortlist.includes(was.id)) return false;
    _state.shortlist.splice(was.at, 0, was.id);
    if (was.tag) _state.targetTags[was.id] = was.tag;
    if (was.entry) _state.targetEntry[was.id] = was.entry;
    const a = _cleanApplication(was.application);
    if (a) _state.journey.applications[was.id] = a;
    _commit();
    return true;
  }

  // Remove several course ids from the saved plan in one change: the
  // shortlist and any progress entry keyed by the id. Used for retired
  // courses (the Shortlist notice's Dismiss). One commit, one notification.
  function removeCourseIds(ids) {
    const drop = new Set((Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string'));
    if (!drop.size) return;
    const before = _state.shortlist.length;
    _state.shortlist = _state.shortlist.filter(id => !drop.has(id));
    let changed = _state.shortlist.length !== before;
    drop.forEach(id => {
      if (Object.prototype.hasOwnProperty.call(_state.progress, id)) { delete _state.progress[id]; changed = true; }
      if (Object.prototype.hasOwnProperty.call(_state.journey.applications, id)) { delete _state.journey.applications[id]; changed = true; }
      if (Object.prototype.hasOwnProperty.call(_state.targetTags, id)) { delete _state.targetTags[id]; changed = true; }
    });
    if (changed) _commit();
  }

  function isInShortlist(courseId) {
    return _state.shortlist.includes(courseId);
  }

  function setProgress(key, value) {
    if (key == null) return;
    _state.progress[key] = value;
    _commit();
  }

  // Mark whether the student has completed the entry/stage-selection
  // flow. Defaults to true so callers can just call setOnboarded().
  function setOnboarded(value = true) {
    _state.meta.hasOnboarded = !!value;
    _commit();
  }

  // "Erase my plan from this device" — the ONLY wipe path. Removes every key the site owns from
  // localStorage and the one sessionStorage marker, and stops this page writing anything back. The caller
  // reloads the page, which starts again from a fresh first visit.
  function erasePlan() {
    _erased = true;
    OWNED_KEYS.forEach(k => {
      try { window.localStorage.removeItem(k); } catch (_) { /* storage blocked: nothing was saved */ }
    });
    try { window.sessionStorage.removeItem(SESSION_MARKER); } catch (_) { /* no session storage */ }
    _state = freshState();
  }

  /* ─── Reactivity ──────────────────────────────────────────────
   * subscribe(cb) registers a callback fired (with a state snapshot)
   * on every change. Returns an unsubscribe function.
   * ───────────────────────────────────────────────────────────── */
  function subscribe(callback) {
    if (typeof callback !== 'function') return () => {};
    _listeners.add(callback);
    return () => _listeners.delete(callback);
  }

  // Build initial state at module load.
  _init();

  return {
    getState,
    getProfile,
    getShortlist,
    getProgress,
    setStage,
    setProfile,
    getCandidateFields,
    addCandidateField,
    removeCandidateField,
    getApplicationTasks,
    isApplicationTaskDone,
    setApplicationTask,
    isInterviewPractised,
    setInterviewPractised,
    getStatementDrafts,
    setStatementDraft,
    getAchievements,
    addAchievement,
    updateAchievement,
    removeAchievement,
    ACHIEVEMENT_TYPES,
    addToShortlist,
    removeFromShortlist,
    restoreToShortlist,
    removeCourseIds,
    isInShortlist,
    // Targets: the shortlist's order and the student's own labels.
    getTargetTags,
    setTargetTag,
    moveTarget,
    reorderTargets,
    TARGET_TAGS,
    // Profile details.
    setCurrentGrade,
    getTestPlans,
    addTestPlan,
    updateTestPlan,
    removeTestPlan,
    setNotes,
    GRADE_SCALES,
    IB_TOTAL_MIN,
    IB_TOTAL_MAX,
    TESTS,
    TEST_STATUSES,
    NOTES_MAX,
    DEADLINE_TITLE_MAX,
    isIsoDate,
    // The student's own deadlines.
    getDeadlines,
    addDeadline,
    updateDeadline,
    removeDeadline,
    // The 30/90-day plan.
    getPlanItems,
    addPlanItems,
    updatePlanItem,
    switchSystem,
    removePlanItem,
    PLAN_TYPES: PLAN_TYPES.slice(),
    PLAN_TEXT_MAX,
    MAX_TEST_PLANS,
    MAX_DEADLINES,
    MAX_PLAN_ITEMS,
    // Changes the student accepted from a proposal.
    applyReviewed,
    // An unreadable save: never overwritten until the student chooses.
    loadProblem,
    damagedSave,
    startAgain,
    planData,
    savingWorks,
    markVisit, setTestPlan, confirmGrades, getJourney, setApplication, setAnswer, clearAnswer, APPLICATION_STATUSES: APPLICATION_STATUSES.slice(), DECISIONS: DECISIONS.slice(),
    setEntryYear, setTargetEntry, setAvailability, setTimeZone, addRecord, updateRecord, logProject, removeRecord, revisePlan, undoRevision, setNextCheckIn, getReview,
    PLAN_AREAS: PLAN_AREAS.slice(), DEADLINE_OWNERS: DEADLINE_OWNERS.slice(), VISIT_REASONS: VISIT_REASONS.slice(), GRADE_KINDS: GRADE_KINDS.slice(),
    DIFFICULTIES: DIFFICULTIES.slice(), PROJECT_STAGES: PROJECT_STAGES.slice(), PROJECT_KINDS: PROJECT_KINDS.slice(), PROJECT_LOG: PROJECT_LOG.slice(), MAX_MILESTONES, BLOCK_KINDS: BLOCK_KINDS.slice(), MINUTES_MAX, TEXT_MAX,
    RECOVERY_KEY,
    setProgress,
    setOnboarded,
    erasePlan,
    subscribe,
    // Backup: a file the student keeps. Nothing is uploaded anywhere.
    exportBackup,
    backupFilename,
    validateBackup,
    importBackup,
    describePlan,
    sha256Hex,
    MAX_PLAN_FILE_BYTES,
    KNOWN_STAGES: KNOWN_STAGES.slice(),
    KNOWN_SYSTEMS: KNOWN_SYSTEMS.slice(),
    // Exposed for debugging / future migrations.
    STORAGE_KEY,
    OWNED_KEYS: OWNED_KEYS.slice(),
    SESSION_MARKER,
    SCHEMA_VERSION,
    storageAvailable: _storageOK,
  };
})();

/* ─── Example usage (uncomment to try in the console) ─────────────
// AltioraState.subscribe(s => console.log('state changed →', s));
//
// AltioraState.setStage('exploring');
// AltioraState.setProfile({ qualificationSystem: 'IB', subjects: ['Mathematics_Advanced', 'Physics'] });
// AltioraState.addToShortlist('oxford-cs');
// AltioraState.addToShortlist('imperial-cs');
// console.log('shortlisted oxford-cs?', AltioraState.isInShortlist('oxford-cs')); // true
// AltioraState.removeFromShortlist('oxford-cs');
// AltioraState.setProgress('imperial-cs', { applied: true, personalStatement: 'draft' });
//
// console.log('profile  →', AltioraState.getProfile());
// console.log('shortlist→', AltioraState.getShortlist());
// console.log('progress →', AltioraState.getProgress());
// console.log('full     →', AltioraState.getState());
//
// ───────────────────────────────────────────────────────────────── */
