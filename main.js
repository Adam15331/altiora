/* ═══════════════════════════════════════════════════════════════
 * Altiora — main.js
 *
 * Three modes:
 *   "check"   – pick subjects → what each course's published requirements say (course-assessment.js)
 *   "reverse" – search a degree → see required subjects per qualification system
 *   "plan"    – pick a subject area → see which subjects to take
 *
 * Data dependencies (loaded before this script):
 *   qualificationMappings  – data/qualificationMappings.js
 *   courses                – data/courseRequirements.js
 * ═══════════════════════════════════════════════════════════════ */

'use strict';

/* ─── Data load guard ───────────────────────────────────────────
 * Checked at parse time so init() and render functions can bail
 * immediately if a required data script failed to load.
 * ─────────────────────────────────────────────────────────────── */
const dataLoadError =
  typeof qualificationMappings === 'undefined' ||
  typeof courses               === 'undefined';

/* ─── State ─────────────────────────────────────────────────────
 * Single source of truth. Read everywhere; mutate only in named
 * handler functions so the render path stays predictable.
 * ─────────────────────────────────────────────────────────────── */
const state = {
  mode:               'strengths',
  checkSystem:        '',   // set from profile.qualificationSystem after onboarding
  planCategory:       '',
  selectedSubjects:   [],
  countryFilter:      'All',
  selectedCategories: new Set(),
  resultSearch:       '',   // free-text filter on Check results (uni / course name)
  predictedGrade:     null,
  exploreField:       null,   // { category, name, fieldId }: the field page that is open
  pickerCollapsed:    false,  // Check picker view: compact summary row vs full picker (session-only)
};

const COUNTRY_LABELS = { UK:'UK',  US:'US',  CA:'Canada', SG:'Singapore', HK:'Hong Kong', IE:'Ireland', ES:'Spain' };

// How many subjects a full set usually has. Only used to suggest adding more:
// it never changes what a course says.
const MIN_SUBJECTS = {
  UK_A_Level:   3,
  IB:           5,
  US_AP:        4,
  SG_A_Level:   3,
  HK_DSE:       6,
};

const CATEGORIES = [
  { id: 'medicine',      label: 'Medicine',            icon: '🏥' },
  { id: 'cs',           label: 'Computer Science',     icon: '💻' },
  { id: 'engineering',  label: 'Engineering',          icon: '⚙️' },
  { id: 'economics',    label: 'Economics & Finance',  icon: '📊' },
  { id: 'law',          label: 'Law',                  icon: '⚖️' },
  { id: 'business',     label: 'Business',             icon: '🏢' },
  { id: 'sciences',     label: 'Natural Sciences',     icon: '🔬' },
  { id: 'psychology',   label: 'Psychology & Social',  icon: '🧠' },
  { id: 'architecture', label: 'Architecture',         icon: '🏛️' },
  { id: 'mathematics',  label: 'Mathematics',           icon: '∑' },
];

const SYSTEM_GRADE_KEY = {
  UK_A_Level: 'aLevels',
  IB:         'ib',
  // US_AP has no grades key: grades.ap was removed from the schema; AP
  // requirements live in course.apRequirement.
  SG_A_Level: 'sgALevels',
  HK_DSE:     'hkDse',
};

const CATEGORY_LABEL_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c.label]));

// Short display labels for universal tags used in IB HL chips
const HL_TAG_LABELS = {
  'Mathematics_Advanced': 'Maths HL',
  'Mathematics_Standard': 'Maths',
  'Chemistry':            'Chemistry',
  'Biology':              'Biology',
  'Physics':              'Physics',
  'Computer_Science':     'Computer Science',
  'Economics':            'Economics',
  'English':              'English',
  'History':              'History',
  // IB-specific long names
  'Mathematics: Analysis and Approaches HL':         'Maths AA HL',
  'Mathematics: Applications and Interpretation HL': 'Maths AI HL',
  'Mathematics: Analysis and Approaches SL':         'Maths AA SL',
  'Mathematics: Applications and Interpretation SL': 'Maths AI SL',
  'Computer Science HL':   'CS HL',
  'Economics HL':          'Econ HL',
  'Physics HL':            'Physics HL',
  'Chemistry HL':          'Chem HL',
  'Biology HL':            'Bio HL',
  'History HL':            'History HL',
  'Psychology HL':         'Psych HL',
  'Philosophy HL':         'Phil HL',
  'Business Management HL':'Business HL',
  'Visual Arts HL':        'Art HL',
};
function hlTagLabel(tag) {
  return HL_TAG_LABELS[tag] ?? tag.replace(/_/g, ' ');
}

/* ─── DOM shortcuts ──────────────────────────────────────────────── */
const $  = id  => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// Every programmatic scroll goes through this: smooth normally, instant
// ('auto') when the device asks for reduced motion. Read at call time, so a
// change to the setting applies without a reload.
const scrollMotion = () =>
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/* ═══════════════════════════════════════════════════════════════
 * REVERSE-MAP UTILITIES
 * Build tag → [local subject names] per system; pick the best
 * representative name for display.
 * ═══════════════════════════════════════════════════════════════ */

const _rMapCache = {};

function getReverseMap(systemKey) {
  if (_rMapCache[systemKey]) return _rMapCache[systemKey];
  const src = qualificationMappings[systemKey]?.subjects ?? {};
  const map = {};
  for (const [name, tag] of Object.entries(src)) (map[tag] ??= []).push(name);
  _rMapCache[systemKey] = map;
  return map;
}

/**
 * Score subjects for display preference (higher = show first).
 *   2  – HL / H2 / AP  (standard advanced form)
 *   1  – neutral / no level marker
 *   0  – SL / H1
 *  -1  – "Further *"  (supplementary enrichment, not standalone)
 */
function subjectDisplayScore(name) {
  if (/\bFurther\b/.test(name))                                    return -1;
  if (/ HL$/.test(name) || /^H2 /.test(name) || /^AP /.test(name)) return  2;
  if (/ SL$/.test(name) || /^H1 /.test(name))                      return  0;
  return 1;
}

/**
 * Translate a universal tag to the best local subject name.
 * Sort: score DESC → length DESC (longer = more specific) → alpha ASC.
 */
function tagToLocal(tag, systemKey) {
  if (!systemKey) return readableTag(tag);
  const options = getReverseMap(systemKey)[tag];
  if (!options?.length) return readableTag(tag);
  return [...options].sort((a, b) => {
    const byScore = subjectDisplayScore(b) - subjectDisplayScore(a);
    if (byScore !== 0) return byScore;
    const byLen = b.length - a.length;
    return byLen !== 0 ? byLen : a.localeCompare(b);
  })[0];
}

// Qualifier words that describe a level/tier rather than the subject itself.
// When a tag ends with one of these, it's wrapped in parentheses for clarity.
const _TAG_QUALIFIERS = new Set(['Advanced', 'Standard', 'Higher', 'Basic', 'Core', 'Extended', 'Foundation', 'HL', 'SL']);

function readableTag(tag) {
  const parts = tag.split('_');
  const last  = parts[parts.length - 1];
  if (parts.length > 1 && _TAG_QUALIFIERS.has(last)) {
    return `${parts.slice(0, -1).join(' ')} (${last})`;
  }
  return parts.join(' ');
}

/* ─── Subject display normalisation (system + field aware) ───────
 * Two subtleties handled here, consistently across every screen:
 *  1) Maths variant — quantitative fields need the RIGOROUS maths in
 *     each system (IB Analysis & Approaches not Applications; AP Calc BC;
 *     SG H2; HK Extended Module), never the lighter applied variant.
 *  2) Maths levels — Mathematics_Standard/Advanced are two separate
 *     A-levels in the UK, but the SAME subject at two levels elsewhere
 *     (IB SL/HL, AP AB/BC, SG H1/H2, HK core/M2). They must never show
 *     as two subjects in a system where that is impossible.
 * ─────────────────────────────────────────────────────────────── */
const MATHS_STD = 'Mathematics_Standard';
const MATHS_ADV = 'Mathematics_Advanced';
const COLLAPSED_MATHS_LABEL = 'Mathematics (Advanced preferred)';

// Fields whose maths requirement must resolve to the rigorous variant.
const QUANTITATIVE_CATEGORIES = new Set(['engineering', 'cs', 'mathematics', 'sciences', 'economics']);
function isQuantitativeCategory(cat) { return QUANTITATIVE_CATEGORIES.has(cat); }

// Per-system maths subjects. `std` = standard level, `stdRigorous` =
// the variant a quantitative field needs at standard level, `adv` =
// advanced/rigorous level. `separate` = Advanced is a genuinely separate
// subject taken ALONGSIDE Standard (UK only); elsewhere the two are one
// subject at different levels and must collapse.
const MATHS_RESOLUTION = {
  UK_A_Level: { std: 'Mathematics', stdRigorous: 'Mathematics', adv: 'Further Mathematics', separate: true },
  IB:         { std: 'Mathematics: Analysis and Approaches SL', stdRigorous: 'Mathematics: Analysis and Approaches SL', adv: 'Mathematics: Analysis and Approaches HL', separate: false },
  US_AP:      { std: 'AP Calculus AB', stdRigorous: 'AP Calculus BC', adv: 'AP Calculus BC', separate: false },
  SG_A_Level: { std: 'H1 Mathematics', stdRigorous: 'H2 Mathematics', adv: 'H2 Mathematics', separate: false },
  HK_DSE:     { std: 'Mathematics Compulsory Part', stdRigorous: 'Mathematics Extended Part Module 2 (M2)', adv: 'Mathematics Extended Part Module 2 (M2)', separate: false },
};

// Does this system take Advanced maths as a separate subject (vs a level)?
function mathsAdvancedIsSeparate(system) {
  if (!system) return true;                 // generic: "Maths + Further Maths"
  return !!(MATHS_RESOLUTION[system]?.separate);
}

// Resolve a maths tag to a subject name for a system + quant context.
function mathsSubjectName(tag, system, isQuant) {
  if (!system) return tag === MATHS_ADV ? 'Further Mathematics' : 'Mathematics';
  const r = MATHS_RESOLUTION[system];
  if (!r) return tagToLocal(tag, system);
  if (tag === MATHS_ADV) return r.adv;
  return isQuant ? r.stdRigorous : r.std;
}

// Display label for a single subject tag, system + quant aware. Generic
// names (no HL/SL/AA/AI/H1-H2) when no system is selected.
function subjectTagLabel(tag, system, isQuant = false) {
  if (tag === MATHS_STD || tag === MATHS_ADV) return mathsSubjectName(tag, system, isQuant);
  if (system) return tagToLocal(tag, system);
  return readableTag(tag);
}

// Does a tag have a real subject in the selected system? Maths tags always
// resolve (MATHS_RESOLUTION); other tags must exist in the system's subject
// list — so we never recommend e.g. Psychology to a HK DSE student.
function tagExistsInSystem(tag, system) {
  if (!system) return true;
  if (tag === MATHS_STD || tag === MATHS_ADV) return true;
  return !!getReverseMap(system)[tag]?.length;
}

// Split a subject name into its base and level rank, generally across
// systems: IB "X SL/HL", Singapore "H1/H2/H3 X". Used to collapse the
// SAME base subject appearing at two levels in one list (impossible — a
// student takes a subject at one level). Distinct subjects (e.g. UK
// Mathematics vs Further Mathematics) have different bases and are kept.
function subjectBaseAndLevel(name) {
  let m = name.match(/^(.*\S)\s+(SL|HL)$/);
  if (m) return { base: m[1], rank: m[2] === 'HL' ? 2 : 1 };
  m = name.match(/^H([123])\s+(.*)$/);
  if (m) return { base: m[2], rank: Number(m[1]) };
  return { base: name, rank: 0 };
}

// Collapse any base subject that appears at multiple levels to a single
// entry, keeping the highest level. Order of first appearance preserved.
function collapseSameBaseLevels(labels) {
  const best = new Map();
  const order = [];
  for (const l of labels) {
    const { base, rank } = subjectBaseAndLevel(l);
    if (!best.has(base)) { best.set(base, { label: l, rank }); order.push(base); }
    else if (rank > best.get(base).rank) best.set(base, { label: l, rank });
  }
  return order.map(b => best.get(b).label);
}

// Labels for a REQUIREMENT LIST: the maths pair always becomes ONE entry
// (you take one maths choice). Subjects not offered in the system are
// dropped, and any base subject at two levels is collapsed.
function requirementLabels(tags, system, isQuant) {
  tags = tags.filter(t => tagExistsInSystem(t, system));
  const hasStd = tags.includes(MATHS_STD), hasAdv = tags.includes(MATHS_ADV);
  const out = [], seen = new Set();
  const add = l => { if (l && !seen.has(l)) { seen.add(l); out.push(l); } };
  let mathsDone = false;
  for (const t of tags) {
    if (t === MATHS_STD || t === MATHS_ADV) {
      if (mathsDone) continue;
      mathsDone = true;
      if (hasStd && hasAdv && mathsAdvancedIsSeparate(system)) {
        add(COLLAPSED_MATHS_LABEL);                               // "Mathematics (Advanced preferred)"
      } else {
        add(mathsSubjectName(hasAdv ? MATHS_ADV : MATHS_STD, system, isQuant));
      }
      continue;
    }
    add(subjectTagLabel(t, system, isQuant));
  }
  return collapseSameBaseLevels(out);
}

// Labels for a COMBINATION: the maths pair stays two subjects only where
// the system treats them as separate (UK); elsewhere it collapses to one.
// Subjects not offered in the system are dropped, and any base subject at
// two levels is collapsed — so a combo never shows the same subject twice.
function comboLabels(combo, system, isQuant) {
  combo = combo.filter(t => tagExistsInSystem(t, system));
  const hasStd = combo.includes(MATHS_STD), hasAdv = combo.includes(MATHS_ADV);
  const both = hasStd && hasAdv;
  const out = [], seen = new Set();
  const add = l => { if (l && !seen.has(l)) { seen.add(l); out.push(l); } };
  let mathsDone = false;
  for (const t of combo) {
    if (t === MATHS_STD || t === MATHS_ADV) {
      if (mathsDone) continue;
      mathsDone = true;
      if (both && mathsAdvancedIsSeparate(system)) {
        add(mathsSubjectName(MATHS_STD, system, isQuant));
        add(mathsSubjectName(MATHS_ADV, system, isQuant));
      } else {
        add(mathsSubjectName(both || hasAdv ? MATHS_ADV : MATHS_STD, system, isQuant));
      }
      continue;
    }
    add(subjectTagLabel(t, system, isQuant));
  }
  return collapseSameBaseLevels(out);
}

// For combination GENERATION: Advanced implies Standard in the matching
// logic, so a combo containing Advanced also carries Standard.
function normaliseComboTags(tags) {
  const out = [...tags];
  if (out.includes(MATHS_ADV) && !out.includes(MATHS_STD)) out.push(MATHS_STD);
  return [...new Set(out)];
}

/* ─── Field-level requirement aggregation ───────────────────────
 * What a TYPICAL course in a field needs — not the union of every
 * outlier. Maths (Standard/Advanced) is treated as ONE subject so its
 * level split doesn't fragment the share. Returns tag lists.
 *  core    – essential in a majority (>50%) of the field's courses
 *  helpful – appears (essential or preferred) in >50%, not core
 *  outliers- some courses have essential subjects outside the above
 *  poolTags- the meaningful subjects, used to build combinations
 * ─────────────────────────────────────────────────────────────── */
function fieldSubjectTags(category) {
  const cc = (typeof courses !== 'undefined' ? courses : []).filter(c => c.category === category);
  const n = cc.length || 1;

  const essCount = {}, anyCount = {};
  let mathsEss = 0, mathsAny = 0, advEss = 0, advAny = 0;
  cc.forEach(c => {
    const ess = c.requirements?.essential ?? [];
    const pref = c.requirements?.preferred ?? [];
    const anyAll = [...ess, ...pref];
    new Set(ess.filter(t => t !== MATHS_STD && t !== MATHS_ADV)).forEach(t => essCount[t] = (essCount[t] || 0) + 1);
    new Set(anyAll.filter(t => t !== MATHS_STD && t !== MATHS_ADV)).forEach(t => anyCount[t] = (anyCount[t] || 0) + 1);
    if (ess.includes(MATHS_STD) || ess.includes(MATHS_ADV)) mathsEss++;
    if (anyAll.includes(MATHS_STD) || anyAll.includes(MATHS_ADV)) mathsAny++;
    if (ess.includes(MATHS_ADV)) advEss++;
    if (anyAll.includes(MATHS_ADV)) advAny++;
  });

  const core = [], helpful = [];
  let outliers = false;

  // Maths placement (collapsed across levels).
  const mathsAdvanced = advEss / n > 0.7 || advAny / n > 0.5;
  if (mathsEss / n > 0.5) {
    core.push(MATHS_STD);
    if (advEss / n > 0.7) core.push(MATHS_ADV);
    else if (advAny / n > 0.5) helpful.push(MATHS_ADV);
  } else if (mathsAny / n > 0.5) {
    helpful.push(MATHS_STD);
    if (advAny / n > 0.5) helpful.push(MATHS_ADV);
  }

  // Non-maths subjects.
  new Set([...Object.keys(essCount), ...Object.keys(anyCount)]).forEach(t => {
    const essShare = (essCount[t] || 0) / n, anyShare = (anyCount[t] || 0) / n;
    if (essShare > 0.5) core.push(t);
    else if (anyShare > 0.5) helpful.push(t);
    else if ((essCount[t] || 0) > 0) outliers = true;
  });

  const byCount = (a, b) => (anyCount[b] ?? 0) - (anyCount[a] ?? 0);
  core.sort(byCount);
  helpful.sort(byCount);
  return { core, helpful, outliers, mathsAdvanced, poolTags: [...new Set([...core, ...helpful])] };
}

/* ─── Further Maths → Maths auto-imply ──────────────────────────
 * UK A-Level: "Further Mathematics" is a separate A-level that must
 * be taken alongside "Mathematics". Auto-select Maths when Further
 * Maths is chosen.
 * SG A-Level: "H2 Further Mathematics" requires "H2 Mathematics".
 * IB: not needed — HL and SL maths are mutually exclusive; the tag
 * engine already handles this via deriveTagsFromSubjects.
 * ─────────────────────────────────────────────────────────────── */
const MATHS_IMPLY = {
  UK_A_Level: { advanced: 'Further Mathematics',   standard: 'Mathematics'    },
  SG_A_Level: { advanced: 'H2 Further Mathematics', standard: 'H2 Mathematics' },
};

// True only while standard Maths is selected BECAUSE we added it — the student
// picked the advanced maths without the standard one already on. Picking Maths
// first and Further Maths second adds nothing, so nothing is announced: a
// message about an action that never happened reads as second-guessing.
// Reset whenever the advanced subject is dropped or the picker is rebuilt.
let _mathsAutoAdded = false;

// IB mutual-exclusion groups.
// Each entry is { label, subjects[] }. When a user selects a subject that
// belongs to a group, any other already-selected subject in the same group
// is automatically deselected.
// Language B: each language is its own group so you can take French B + German B,
// but not French B HL + French B SL simultaneously.
const IB_MUTUAL_EXCLUSION_GROUPS = [
  {
    label: 'Mathematics',
    subjects: [
      'Mathematics: Analysis and Approaches HL',
      'Mathematics: Analysis and Approaches SL',
      'Mathematics: Applications and Interpretation HL',
      'Mathematics: Applications and Interpretation SL',
      'Mathematics HL',
      'Mathematics SL',
      'Mathematical Studies SL',
      'Further Mathematics HL',
    ],
  },
  {
    label: 'Language A',
    subjects: [
      'Language A: Literature HL',
      'Language A: Literature SL',
      'Language A: Language and Literature HL',
      'Language A: Language and Literature SL',
      'English A: Literature HL',
      'English A: Literature SL',
      'English A: Language and Literature HL',
      'English A: Language and Literature SL',
      'French A: Literature HL',
      'French A: Literature SL',
      'French A: Language and Literature HL',
      'French A: Language and Literature SL',
      'German A: Literature HL',
      'German A: Literature SL',
      'German A: Language and Literature HL',
      'German A: Language and Literature SL',
      'Spanish A: Literature HL',
      'Spanish A: Literature SL',
      'Spanish A: Language and Literature HL',
      'Spanish A: Language and Literature SL',
      'Mandarin A: Literature HL',
      'Mandarin A: Literature SL',
      'Mandarin A: Language and Literature HL',
      'Mandarin A: Language and Literature SL',
    ],
  },
  // Language B: one group per language (can mix French B + German B, but not HL + SL of same)
  { label: 'French B',   subjects: ['French B HL',   'French B SL']   },
  { label: 'German B',   subjects: ['German B HL',   'German B SL']   },
  { label: 'Spanish B',  subjects: ['Spanish B HL',  'Spanish B SL']  },
  { label: 'Mandarin B', subjects: ['Mandarin B HL', 'Mandarin B SL'] },
  { label: 'Chinese B',  subjects: ['Chinese B HL',  'Chinese B SL']  },
  // Sciences: same subject at different levels conflicts
  { label: 'Biology',   subjects: ['Biology HL',   'Biology SL']   },
  { label: 'Chemistry', subjects: ['Chemistry HL', 'Chemistry SL'] },
  { label: 'Physics',   subjects: ['Physics HL',   'Physics SL']   },
];

/* ═══════════════════════════════════════════════════════════════
 * EMPTY STATE — MODE A SUGGESTIONS
 * ═══════════════════════════════════════════════════════════════ */

let _subjectDebounce = null;
// The picker's hint is for choosing: two or more years out, or nothing saved yet.
function updateCheckFraming() {
  $('subjectPickerHint')?.classList.toggle('hidden', (studentYears() ?? 3) <= 1 && (AltioraState.getProfile().subjects ?? []).length > 0);
}

/* ═══════════════════════════════════════════════════════════════
 * GRADE-AWARE HELPERS
 * ═══════════════════════════════════════════════════════════════ */

const A_LEVEL_RANK = { 'A*': 5, 'A': 4, 'B': 3, 'C': 2, 'D': 1, 'E': 0 };
// (AP→A-Level conversion removed: no published AP-to-A-Level equivalence
// exists. AP requirements live in course.apRequirement, stated directly.)
const DSE_RANK      = { '5**': 7, '5*': 6, '5': 5, '4': 4, '3': 3, '2': 2, '1': 1 };
// SG A-Levels grade below E: S (sub-pass) and U (ungraded). Offers never ask
// for them, but a student can honestly predict them.
const SG_RANK       = { 'A': 5, 'B': 4, 'C': 3, 'D': 2, 'E': 1, 'S': 0, 'U': -1 };

// Letter-profile systems: offers are grade PROFILES ("A*AA"), so the student
// side is per-subject predictions compared slot-by-slot — not one average.
const LETTER_GRADE_SYSTEMS = new Set(['UK_A_Level', 'SG_A_Level', 'HK_DSE']);
const GRADE_SCALES = {
  UK_A_Level: ['A*', 'A', 'B', 'C', 'D', 'E'],
  SG_A_Level: ['A', 'B', 'C', 'D', 'E', 'S', 'U'],
  HK_DSE:     ['5**', '5*', '5', '4', '3', '2', '1'],
  // AP scores are integers 1–5 ONLY — no letters, no A-Level equivalents.
  US_AP:      ['5', '4', '3', '2', '1'],
};
// Systems whose grade entry is one control per selected subject. AP shares
// the letter systems' rows machinery (same _gradeMap/commitGradeMap path);
// it stays OUT of LETTER_GRADE_SYSTEMS because its comparison semantics
// (apRequirement, digits) are its own.
const PER_SUBJECT_GRADE_SYSTEMS = new Set([...LETTER_GRADE_SYSTEMS, 'US_AP']);
const AP_SCORE_RE = /^[1-5]$/;
function systemRank(system) {
  return system === 'HK_DSE' ? DSE_RANK : system === 'SG_A_Level' ? SG_RANK : A_LEVEL_RANK;
}

function parseALevelGrades(str) {
  return (str ?? '').match(/A\*|[A-E]/g) ?? [];
}

const GRADE_CONVERSION_HINTS = {
  IB:         'IB 38 points ≈ A*AA at A-Level. Check university websites for specific conversion policies.',
  US_AP:      'US universities use holistic review – grades are one factor.',
  SG_A_Level: 'Singapore A-Level grades are roughly equivalent to UK A-Levels. Confirm with each university.',
  HK_DSE:     'DSE 5** ≈ A*; 5 ≈ A. Conversions vary – always verify.',
};

// Live per-subject predictions for letter systems (subject → grade). The
// derived value the pipeline reads is state.predictedGrade: a map with only
// the SELECTED subjects' set grades, or null when none — so every existing
// "grades set?" gate keeps working. A legacy single-average grade restored
// from an old save sits in _pendingUniform until subject rows exist, then
// fills them uniformly (the visible migration — nothing lost, nothing
// re-asked).
let _gradeMap = {};
let _pendingUniform = null;

function commitGradeMap({ render = true } = {}) {
  const entries = Object.entries(_gradeMap)
    .filter(([s, g]) => g && state.selectedSubjects.includes(s));
  state.predictedGrade = entries.length ? Object.fromEntries(entries) : null;
  syncGradeCompletenessPrompt();
  if (render) renderCheckResults();
}

// Counts what is still blank, and why it matters — the grade rows above
// already show WHICH subjects are blank, so this line never names them
// (nine named APs read as a paragraph). Calm and factual —
// no quota, no readiness score, no claim about what universities want.
// Reactive: re-run on every grade or subject change, and hidden the moment
// the profile is complete (or nothing has been entered at all, where the
// existing "leave blank to skip" help already says the right thing).
function syncGradeCompletenessPrompt() {
  const el = $('gradeIncomplete');
  if (!el) return;
  const missing = missingGradeSubjects(
    state.checkSystem, state.predictedGrade, state.selectedSubjects);
  const started = !!state.predictedGrade;
  const show = started && missing.length > 0;
  el.classList.toggle('hidden', !show);
  if (show) {
    el.textContent = missing.length === 1
      ? 'Add a grade for 1 more subject to compare all of them with each offer.'
      : `Add grades for ${missing.length} more subjects to compare all of them with each offer.`;
  }
  // "Optional — leave blank to skip" is the right thing to say to someone who
  // hasn't started, and a confusing contradiction to someone mid-way through.
  document.querySelector('.grade-input-help')?.classList.toggle('hidden', show);
}

// (Re)build one grade row per selected subject, preserving set values.
// Called on entry (buildGradeInput wiring) and on every subject toggle.
function syncGradeRows() {
  const rows = $('gradeRows');
  if (!rows) return;                           // not a letter-system input
  const scale = GRADE_SCALES[state.checkSystem] ?? [];
  if (_pendingUniform != null) {
    state.selectedSubjects.forEach(s => { if (!(s in _gradeMap)) _gradeMap[s] = _pendingUniform; });
  }
  if (!state.selectedSubjects.length) {
    rows.innerHTML = `<p class="grade-rows__empty">Choose your subjects first. Each has its own grade.</p>`;
  } else {
    rows.innerHTML = state.selectedSubjects.map(s => `
      <label class="grade-pair">
        <span class="grade-pair__subject">${esc(s)}</span>
        <select class="grade-inline-select" data-grade-subject="${esc(s)}" aria-label="Predicted grade for ${esc(s)}">
          <option value="">—</option>
          ${scale.map(g => `<option value="${esc(g)}"${_gradeMap[s] === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}
        </select>
      </label>`).join('');
  }
  commitGradeMap({ render: false });
}

function buildGradeInput(systemKey) {
  const section = $('gradeInputSection');
  if (!section) return;
  state.predictedGrade = null;
  _gradeMap = {};
  _pendingUniform = null;
  if (!systemKey) { section.classList.add('hidden'); section.innerHTML = ''; return; }

  // Rough cross-system conversion guidance (UK A-Level is the baseline, so
  // it has no hint). Always advise verifying with each university.
  const conversionHint = GRADE_CONVERSION_HINTS[systemKey]
    ? `<p class="grade-conversion-hint">${esc(GRADE_CONVERSION_HINTS[systemKey])}</p>`
    : '';

  // ONE merged section: the grade rows already name every subject, so this
  // header owns both concepts and carries the Edit affordance (opening the
  // same picker as before) — no separate "Your subjects" row repeating them.
  const isLetter = PER_SUBJECT_GRADE_SYSTEMS.has(systemKey);
  const setAllHtml = isLetter ? `
        <label class="grade-setall">
          <span class="grade-setall__label">Set all</span>
          <select id="gradeSetAll" class="grade-inline-select" aria-label="Set all predicted grades">
            <option value="">—</option>
            ${GRADE_SCALES[systemKey].map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
          </select>
        </label>` : '';
  const header = `
      <div class="grade-input-header">
        <span class="control-label">Predicted grades</span>
        <span class="grade-input-header__actions">
          ${setAllHtml}
          <button type="button" id="gradeEditSubjects" class="subject-summary__edit" aria-label="Edit your subjects">Edit subjects</button>
        </span>
      </div>`;
  // Leaving the input blank is itself "skip" → subject-only matching.
  const footer = `
      ${conversionHint}
      <p class="grade-input-help">Optional. Leave ${isLetter ? 'any ' : 'it '}blank to compare subjects only.</p>`;

  // Per-system grade body + a wiring callback. Everything else is shared.
  let bodyHtml = '';
  let wire     = null;

  if (PER_SUBJECT_GRADE_SYSTEMS.has(systemKey)) {
    // Per-subject predictions: offers in these systems are grade PROFILES
    // ("A*AA"), so each selected subject gets its own compact select. The
    // "Set all to" quick action keeps the uniform case one click. US_AP
    // shares this exact machinery — its scale is the digits 1–5, no letters.
    bodyHtml = `<div id="gradeRows" class="grade-rows"></div>
      <p id="gradeIncomplete" class="grade-incomplete hidden"></p>` + (systemKey === 'US_AP'
        ? `\n      <p class="grade-input-note">AP entry requirements aren't held yet, so this isn't compared to courses.</p>`
        : '');
    wire = () => {
      $('gradeSetAll').addEventListener('change', e => {
        const g = e.target.value;
        if (!g) return;
        state.selectedSubjects.forEach(s => { _gradeMap[s] = g; });
        syncGradeRows();
        commitGradeMap();
        e.target.value = '';
      });
      $('gradeRows').addEventListener('change', e => {
        const sel = e.target.closest('[data-grade-subject]');
        if (!sel) return;
        const subj = sel.dataset.gradeSubject;
        if (sel.value) _gradeMap[subj] = sel.value; else delete _gradeMap[subj];
        commitGradeMap();
      });
      syncGradeRows();
    };
  } else if (systemKey === 'IB') {
    bodyHtml = `
      <div class="grade-input-body">
        <label class="grade-option-label" for="gradeInputIB">Predicted IB total points (24–45)</label>
        <input type="number" id="gradeInputIB" class="grade-number-input" min="24" max="45" placeholder="e.g. 38" autocomplete="off"/>
      </div>`;
    wire = () => {
      $('gradeInputIB').addEventListener('input', e => {
        const v = parseInt(e.target.value, 10);
        state.predictedGrade = (!isNaN(v) && v >= 24 && v <= 45) ? String(v) : null;
        renderCheckResults();
      });
    };
  } else {
    section.classList.add('hidden');
    section.innerHTML = '';
    return;
  }

  section.innerHTML = header + bodyHtml + footer;
  section.classList.remove('hidden');
  wire();
}

/* ═══════════════════════════════════════════════════════════════
 * SUBJECTS THAT SUIT A FIELD
 * Altiora's own idea of what each field builds on. It orders suggested
 * subject combinations that open equally many courses, and gives the
 * "field check" tip on a course that lists no required subjects. It never
 * says whether a course fits: only course-assessment.js does that.
 * ═══════════════════════════════════════════════════════════════ */

// Each field has a list of GROUPS; a group is covered by ANY tag in it. Tags
// cover all systems (e.g. AP US Government maps to 'Sociology', Calculus BC →
// Mathematics_Advanced, Calculus AB → Mathematics_Standard).
const MATHS_TAGS = [MATHS_STD, MATHS_ADV];
const CORE_FIELD_GROUPS = {
  mathematics:  [ MATHS_TAGS ],
  engineering:  [ MATHS_TAGS, ['Physics'] ],
  cs:           [ MATHS_TAGS, ['Computer_Science', 'Physics'] ],
  sciences:     [ ['Chemistry', 'Biology', 'Physics', ...MATHS_TAGS] ],
  medicine:     [ ['Chemistry'], ['Biology'] ],
  economics:    [ [...MATHS_TAGS, 'Statistics', 'Economics'] ],
  business:     [ [...MATHS_TAGS, 'Statistics', 'Economics', 'Business'] ],
  law:          [ ['English', 'English_Language', 'History', 'Politics', 'Philosophy', 'Sociology'] ],
  psychology:   [ ['Psychology', 'Biology', 'Chemistry', 'Physics', ...MATHS_TAGS, 'Statistics'] ],
  architecture: [ [...MATHS_TAGS, 'Art_Design', 'Physics'] ],
};

// The tip for each field. The lists above are Altiora's own check, not
// something a university states, so each line says so and is shown with the
// recommendation label (how-altiora-works.html#matching).
const FIELD_CORE_REASON = {
  mathematics:  "Altiora's field check looks for calculus for Maths.",
  engineering:  "Altiora's field check looks for calculus and physics for Engineering.",
  cs:           "Altiora's field check looks for calculus and a computing or physics subject for Computer Science.",
  sciences:     "Altiora's field check looks for a relevant science (such as biology, chemistry or physics) for science courses.",
  medicine:     "Altiora's field check looks for biology and chemistry for Medicine-track courses.",
  economics:    "Altiora's field check looks for calculus or statistics for Economics.",
  business:     "Altiora's field check looks for calculus or statistics for Business.",
  law:          'Check whether this course prefers particular subjects.',
  psychology:   "Altiora's field check looks for a science or quantitative subject for Psychology.",
  architecture: "Altiora's field check looks for maths and a design or art subject for Architecture.",
};

// How many of a field's core subject GROUPS the student satisfies.
function fieldRelevance(category, userTags) {
  const groups = CORE_FIELD_GROUPS[category];
  if (!groups || !groups.length) return null;
  let satisfied = 0;
  for (const g of groups) if (g.some(t => userTags.has(t))) satisfied++;
  return { satisfied, total: groups.length, category };
}

// The two readings suggested combinations need: how many of these courses ask
// for nothing beyond the named subjects, and how much of the field they cover.
function combinationFit(list, category, tags, system) {
  const fr = fieldRelevance(category, tags);
  return {
    opens: list.filter(c => AltioraAssessment.opensWith(c, tags, AltioraRequirementRecords.rulesFor(ownRequirementRow(c, system), system))).length,
    suits: fr ? fr.satisfied / fr.total : 1,
  };
}
// The checked record for one qualification: where a course's subject rules are kept.
function ownRequirementRow(course, system) {
  const id = AltioraGradeScales.ruleFor(system)?.recordCategory;
  return id ? courseRequirementRecords(course).find(x => x.category === id)?.entry : null;
}

/* ═══════════════════════════════════════════════════════════════
 * TOAST NOTIFICATION
 * ═══════════════════════════════════════════════════════════════ */

let _toastTimer = null;

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('toast--visible');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('toast--visible'), 2400);
}

/* ═══════════════════════════════════════════════════════════════
 * ROUTER — app-wide back navigation via browser history.
 *
 * Each user-facing screen change records a lightweight route descriptor
 * into history.pushState; the browser Back/Forward buttons (and the
 * mobile back gesture) fire popstate, which re-renders the stored route
 * WITHOUT mutating persisted state — Back restores a view, never wipes
 * progress. A single in-app "← Back" control mirrors the browser Back.
 *
 * Route shapes:
 *   { v: 'reason' | 'year' | 'about' | 'entry' | 'osubjects' } – the other first questions
 *   { v: 'system' }                          – onboarding system select
 *   { v: 'ws', mode, task?, step? }          – a workspace view (task: the step open; step: the one its tool is for)
 *   { v: 'field', fieldId, from }            – a field profile
 * ═══════════════════════════════════════════════════════════════ */

let _pressed = '';             // the last control pressed: it may be redrawn before the next screen is recorded
let _restoringRoute = false;   // true while applying a popstate route — suppresses pushes
let _curIdx = 0;               // depth of the current entry in the app's linear history

function sameRoute(a, b) {
  return !!a && !!b && a.v === b.v && a.mode === b.mode
      && a.task === b.task && a.fieldId === b.fieldId && a.course === b.course;
}

// What was pressed to leave each screen, so coming back puts the focus there again.
const _leftFrom = /** @type {Record<number, string>} */ ({});
function openerOf(el) {
  if (!el || el === document.body) return '';
  const part = k => (el.dataset?.[k] ? `[data-${k}="${CSS.escape(el.dataset[k])}"]` : '');
  return el.id ? `#${CSS.escape(el.id)}` : ['g', 'id', 'dest', 'go', 'mode'].map(part).join('');
}
// The control that opened the screen just left, or the heading when it has gone.
function focusAfterBack() {
  const shown = e => e.getClientRects().length > 0 && !e.closest('.hidden'), all = q => [...document.querySelectorAll(q)].filter(shown);
  const was = _leftFrom[_curIdx], el = (was && all(was).find(e => !e.disabled)) || all('main h1, main h2')[0];
  if (!el) return;
  if (/^H[12]$/.test(el.tagName) && !el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.focus();
}

// Record the current screen into history. Replaces the entry when this is the
// first app route (no leading blank entry) or when asked; otherwise pushes a
// new entry. Duplicate routes are skipped so a redirect can't create a loop.
function markRoute(route, { replace = false } = {}) {
  if (_restoringRoute) return;                        // popstate is driving — don't touch history
  const top = history.state && history.state.altiora;
  if (!replace && sameRoute(top, route)) return;      // dedupe / loop guard
  if (replace || !top) {
    _curIdx = (history.state && typeof history.state.idx === 'number') ? history.state.idx : 0;
    history.replaceState({ altiora: route, idx: _curIdx }, '');
  } else {
    _leftFrom[_curIdx] = _pressed;
    _curIdx += 1;
    history.pushState({ altiora: route, idx: _curIdx }, '', arrivalUrl(route));
  }
  updateBackControl();
}

// Re-render a stored route (from popstate). _restoringRoute is set by the
// caller so the show/switch calls below don't push new history entries.
function renderRoute(route) {
  switch (route.v) {
    case 'reason':   AltioraGuide.showReason(); break;
    case 'system':   showSystemSelect();   break;
    case 'year':     showYearSelect();     break;
    case 'about':    AltioraGuide.showAbout(); break;
    case 'entry':    AltioraGuide.showEntry(); break;
    case 'osubjects': showSubjectOnboard(route); break;
    case 'field':
      if (route.fieldId && resolveFieldId(route.fieldId))
        openFieldOverview(route.fieldId, { from: route.from || 'strengths' });
      else showWorkspaceHome();
      break;
    case 'ws':
      showWorkspace();
      if (route.task) AltioraGuide.setTask(route.task);
      AltioraGuide.setStep(route.step ?? '');
      if (route.course) AltioraDiscover.setCourse(route.course);
      switchMode(route.mode || 'home');
      break;
    default:   // a screen that no longer exists (the old stage picker)
      goHome();
      break;
  }
}

// Show/hide the in-app back control based on whether there's an app entry
// to go back to (depth > 0). Keeps browser Back and the nav "← Back" in step.
function updateBackControl() {
  $('navBack')?.classList.toggle('hidden', _curIdx <= 0 || (state.mode === 'home' && !$('workspace').classList.contains('hidden')));   // Home is where Back leads
}

// One step back through the app's history. Falls back to Home only when
// there's no prior in-app entry (e.g. a deep link straight into a profile),
// so Back never drops the user out of the app into a broken state.
function appBack() {
  if (_curIdx > 0) history.back();
  else goHome();
}

function switchMode(mode) {
  // Pages that were merged: old links, saved history and shared addresses still work.
  if (mode === 'month') mode = 'timeline';
  if (mode === 'reverse') mode = 'check';
  state.mode = mode;
  if (_arrival && mode !== arrivalMode()) _arrival = null;   // they have gone on to something else
  logEvent('mode_switch', { mode });

  // One panel per view.
  $$('.panel').forEach(p => p.classList.toggle('hidden', p.id !== `panel-${mode}`));
  if (mode !== 'interview' && typeof ivTimerStop === 'function') ivTimerStop();
  AltioraGuide.syncNav(mode);
  $('storyLink')?.classList.toggle('shortlist-link--active', mode === 'story');

  if (mode === 'check') updateCheckFraming();
  AltioraDiscover.render(mode);
  if (mode === 'applying') {
    renderApplyingPanel();
  }
  if (mode === 'profile') {
    renderProfilePanel();
  }
  if (mode === 'share') {
    _sharePreview = null;   // the plan may have changed since it was made
    renderSharePanel();
  }
  // Home, My plan, a step, My progress, the check-in and “What if?” (guide-*.js).
  AltioraGuide.render(mode);
  if (mode === 'story') {
    renderStoryPanel();
  }
  if (mode === 'summary') {
    renderCounselorSummary();
  }
  if (mode === 'interview') {
    renderInterviewPanel();
  }

  // Record the workspace view in history (the field profile records itself,
  // with its fieldId, from openFieldOverview).
  if (mode !== 'field-overview') {
    markRoute({ v: 'ws', mode, ...(mode === 'task' ? { task: AltioraGuide.taskRoute() } : {}), ...(AltioraGuide.stepRoute() ? { step: AltioraGuide.stepRoute() } : {}), ...(mode === 'course' ? { course: AltioraDiscover.courseId() } : {}) });
  }
}

/* ═══════════════════════════════════════════════════════════════
 * JOURNEY STAGES
 * Each stage has one PRIMARY tool (shown by default) plus SECONDARY
 * tools surfaced as lighter sub-nav links — replacing the old bar of
 * co-equal tabs. The stage is persisted via AltioraState.
 * ═══════════════════════════════════════════════════════════════ */

const STAGES = {
  exploring: { name: 'Exploring fields',            primary: 'strengths', secondary: ['plan'] },
  choosing:  { name: 'Choosing my subjects',       primary: 'plan',      secondary: ['check'] },
  building:  { name: 'Building my university list', primary: 'check',     secondary: ['shortlist'] },
  applying:  { name: 'Applying',                    primary: 'applying',  secondary: [] },
};

const DEFAULT_STAGE = 'exploring';

// Short labels for the qualification system indicator/menu. The system is a
// first-class profile property (set once in onboarding) that drives every
// system-dependent display — never silently assumed per tool.
const SYSTEM_SHORT_LABELS = {
  UK_A_Level: 'A-Levels',
  IB:         'IB',
  US_AP:      'US APs',
  SG_A_Level: 'Singapore A-Levels',
  HK_DSE:     'Hong Kong DSE',
};

/* ═══════════════════════════════════════════════════════════════
 * YEAR GROUP — the counselor's first question.
 * Asked right after the qualification system (labels depend on it),
 * normalised to ONE scale that drives all logic:
 *   yearsUntilApplication — 3 (three or more years out) | 2 | 1 | 0
 *   where 0 = the application year.
 * The raw label (profile.yearGroup) exists ONLY for display; nothing
 * outside this labelling layer may branch on it.
 * ═══════════════════════════════════════════════════════════════ */

// The choices are in first-questions.js, which can ask before this file has loaded.
const yearOptions = AltioraFirst.yearOptions;

// The year → stage proposal. Proposed, never imposed.
const YEAR_IMPLIED_STAGE = { 3: 'exploring', 2: 'choosing', 1: 'building', 0: 'applying' };

function yearImpliedStage(years) {
  return YEAR_IMPLIED_STAGE[years] ?? null;
}

// The student's normalised distance from applying, or null when unset.
function studentYears() {
  const y = AltioraState.getProfile().yearsUntilApplication;
  return (typeof y === 'number' && y >= 0 && y <= 3) ? y : null;
}

/* ─── Academic-year rollover ──────────────────────────────────
 * A year group set last school year is wrong now. yearSetAt records when
 * the year was last set or confirmed; if that is before the most recent
 * start of the school year, the student is asked to confirm (never
 * advanced silently). The Singapore school year starts in January; the
 * other four systems use September (month 9). Change a value here if a
 * system's start month is wrong.
 * ───────────────────────────────────────────────────────────── */
const ACADEMIC_YEAR_START_MONTH = { UK_A_Level: 9, IB: 9, US_AP: 9, SG_A_Level: 1, HK_DSE: 9 };

// The most recent start of the school year (local time) on or before `now`.
function academicYearStart(sys, now = new Date()) {
  const m = (ACADEMIC_YEAR_START_MONTH[sys] ?? 9) - 1;
  const y = now.getMonth() >= m ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(y, m, 1);
}

// True when a year group is set but was set (or last confirmed) before the
// current school year began — or when the save has no record of when.
function yearNeedsConfirm(profile, now = new Date()) {
  if (!profile || profile.yearsUntilApplication == null) return false;
  const set = Date.parse(profile.yearSetAt ?? '');
  if (Number.isNaN(set)) return true;
  return set < academicYearStart(profile.qualificationSystem, now).getTime();
}

const YEAR_SELECT_COPY = {
  heading: 'Which year are you in?',
  sub: '',
};

// Show the full-screen year-selection screen for the CURRENT system
// (onboarding step 2, the one-time prompt for old saves missing a year, and
// — with { confirm: true } — the new-school-year confirmation).
function showYearSelect({ confirm = false } = {}) {
  const p = AltioraState.getProfile();
  const sys = p.qualificationSystem;
  const saved = p.yearGroup;
  const setOn = confirm && !Number.isNaN(Date.parse(p.yearSetAt ?? ''))
    ? ` on ${new Date(p.yearSetAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  $('yearSelectHeading').textContent = confirm ? 'Is this still your year group?' : YEAR_SELECT_COPY.heading;
  $('yearSelectSub').textContent = confirm
    ? `You were in ${saved}${setOn}. A new school year has started since.`
    : YEAR_SELECT_COPY.sub;
  AltioraFirst.put($('yearCards'), AltioraFirst.yearCards(sys, p.yearGroup));
  showEntryScreen('yearSelect');
  markRoute({ v: 'year' });
}

// Persist the chosen year. It suggests the entry year (planningContext), which
// the next screen shows already chosen.
function chooseYear(label, years) {
  if (!Number.isInteger(years) || years < 0 || years > 3) return;
  AltioraState.setProfile({
    yearGroup: label,
    yearsUntilApplication: years,
    yearSetAt: new Date().toISOString(),
  });
  logEvent('year_select', { label, years });
  if (_firstVisit) {
    AltioraState.setStage(yearImpliedStage(years) || DEFAULT_STAGE);
    if (!_arrival) { AltioraGuide.showAbout(); return; }
    if (AltioraState.getProfile().qualificationSystem) { showSubjectOnboard({ grades: true }); return; }
  }
  finishOnboarding();   // returning: the year was missing, or a new school year began
}

// “Not sure yet” is an answer: no qualification, and a year. Only a missing answer is asked for.
const needsSystem = p => !p.qualificationSystem && p.yearsUntilApplication == null;
// The steps after each first question. Every one can be changed in Your profile.
function afterReason() {
  const p = AltioraState.getProfile();
  if (_firstVisit || needsSystem(p)) showSystemSelect();
  else if (p.yearsUntilApplication == null) showYearSelect();
  else finishOnboarding();
}
// The first visit. Someone may have started answering while this file was still loading (first-questions.js):
// run their answers through the usual functions, and leave the question they're on, and their place in it, alone.
/** @param {ReturnType<typeof AltioraFirst.handOver>} had */
function startQuestions(had) {
  const y = window.scrollY, at = document.activeElement;
  if (_arrival) showSystemSelect(); else AltioraGuide.showReason();
  if (!had) return;
  if (had.reason) AltioraGuide.acts.reason(had.reason);
  if (had.system !== undefined) chooseSystem(had.system);
  if (had.year) chooseYear(had.year.label, had.year.years);
  if (!$(had.at)?.classList.contains('hidden')) window.scrollTo(0, y);
  if (at && at !== document.activeElement && at.getClientRects().length) at.focus({ preventScroll: true });
}
function finishOnboarding() {
  _firstVisit = false;
  showWorkspace();
  AltioraGuide.refresh('Your first plan');   // whatever opens first, the plan is ready
  if (AltioraState.getProfile().arrivedFrom) AltioraState.setProfile({ arrivedFrom: null });
  if (_arrival) { _linkedView = ''; openArrival(); window.scrollTo(0, 0); return; }
  const mode = _strengthsLinkPending ? 'strengths' : _linkedView || 'home';
  _strengthsLinkPending = false;
  _linkedView = '';
  switchMode(mode);
  window.scrollTo(0, 0);
}

/* ─── From a public page to the answer about it ─────────────────
 * A course page, a university page or a field guide links here with its own
 * name in the address (first-questions.js, arrival). Someone new is asked only
 * for their qualification, year, subjects and grades, and then sees that
 * course, that university's courses or that field's courses. Someone with a
 * plan goes straight there. Nothing is saved to their list or interests. */
/** @type {{kind: string, id: string, name: string} | null} */
let _arrival = null;
/** What the link is about, if Altiora has it. @param {{kind: string, id: string} | null} a */
function arrivalFrom(a) {
  if (!a) return null;
  if (a.kind === 'course') { const c = courses.find(x => x.id === a.id); return c ? { ...a, name: `${c.name} at ${c.university}` } : null; }
  if (a.kind === 'university') { const c = courses.find(x => AltioraFirst.universitySlug(x.university) === a.id); return c ? { ...a, name: c.university } : null; }
  return CATEGORY_LABEL_MAP[a.id] ? { ...a, name: CATEGORY_LABEL_MAP[a.id] } : null;
}
const arrivalMode = () => (_arrival?.kind === 'course' ? 'course' : 'check');
function openArrival() {
  const a = _arrival;
  if (a.kind === 'course') AltioraDiscover.openCourse(a.id);
  else if (a.kind === 'university') AltioraDiscover.showUniversity(a.name);
  else AltioraDiscover.showField(a.id);
}
// The address keeps the course while the student is on it or answering its questions, so a reload comes back
// to it. Anywhere else has the plain address.
function arrivalUrl(route) {
  return route.v === 'ws' && !_arrival && AltioraFirst.arrival(window.location.search) ? window.location.pathname : '';
}
let _linkedView = '';   // ?view=… opened by someone who still has questions to answer

/* ─── Subject capture, when it has a use ────────────────────────
 * Not one of the first questions. Home suggests it ("Choose my subjects",
 * counsel.js subjects:own) to a student in the last two years who hasn't
 * entered any, and it returns to Home with the plan rebuilt.
 *
 * This step is a PLACEMENT of the existing Check Combination picker, not a
 * new component: the live #subjectPickerSection node (same chips, same
 * Further-Maths-implies-Maths and IB-exclusion logic, same write-through
 * persistence to profile.subjects) is moved into the onboarding screen and
 * moved back when the step finishes. Grades are deliberately NOT asked here
 * — they stay optional and in-tool.
 * ─────────────────────────────────────────────────────────────── */

/* ─── The landing page's "Start from your strengths and interests" link ───
 * app.html?mode=strengths (strengths-param.js leaves the marker init() reads).
 * The link only ever OPENS the strengths view:
 *   - a returning student lands on Home as usual and the view opens on top;
 *   - a new student answers the first questions and the view opens where Home
 *     otherwise would.
 * Nothing is saved because of the link. */
let _strengthsLinkPending = false;
// A returning student: the workspace is already showing — open the view.
function openStrengthsIfLinked() {
  if (!_strengthsLinkPending) return;
  _strengthsLinkPending = false;
  switchMode('strengths');
}

let _subjectsEdit = false;
const SUBJECTS_COPY = {
  plain: { heading: 'Which subjects are you taking?', sub: 'Altiora uses them to match you with courses.', done: 'Save subjects' },
  arrival: { heading: 'Which subjects are you taking?', sub: 'Or the ones you’re thinking of. Add predicted grades if you have them.', done: 'See how I compare' },
  edit: { heading: 'Your subjects and grades', sub: '', done: 'Done' },
};
let _subjectsFor = '';   // the tool that asked for subjects, opened once they are in
// `grades`: predicted grades too, where the answer uses them. `edit`: opened to change what is there.
function showSubjectOnboard({ then = '', grades = false, edit = false } = {}) {
  _subjectsFor = then;
  _subjectsEdit = edit;
  const c = SUBJECTS_COPY[edit ? 'edit' : _arrival ? 'arrival' : 'plain'];
  $('subjectOnboardHeading').textContent = c.heading;
  $('subjectOnboardSub').textContent = c.sub;
  $('subjectOnboardContinue').textContent = c.done;
  $('subjectOnboardSkip').classList.toggle('hidden', edit);
  // Move the REAL picker in (placement, not a copy). Selection persists live
  // through the existing check write-through; the "3–5 for best results"
  // hint is choosing language and promises instant results, so it hides here.
  const pickerSection = $('subjectPickerSection');
  const slot = $('subjectOnboardSlot');
  if (pickerSection && slot && pickerSection.parentElement !== slot) slot.appendChild(pickerSection);
  pickerSection?.classList.remove('hidden');
  if (grades) slot.appendChild($('gradeInputSection'));   // after the subjects it is about
  $('subjectPickerHint')?.classList.add('hidden');
  syncPickerCollapse();   // the onboarding placement always shows the full picker
  showEntryScreen('subjectOnboard');
  if (edit) $('arrivalLine').classList.add('hidden');   // they're changing details, not answering for this course
  markRoute({ v: 'osubjects', then, grades, edit });
}

function finishSubjectOnboard(skipped) {
  // The write-through is debounced — persist the final selection now so the
  // workspace opens against the committed profile.
  if (!skipped) syncProfileFromCheck();
  logEvent('onboard_subjects', { skipped: !!skipped, count: state.selectedSubjects.length });
  // Subjects just entered → land on Check with the compact summary so the
  // computed results are the star, not the picker they've just used.
  if (state.selectedSubjects.length) state.pickerCollapsed = true;
  if (_subjectsFor && (!skipped || _subjectsEdit)) _linkedView = _subjectsFor;
  _subjectsFor = '';
  finishOnboarding();   // showWorkspace puts the picker back into the academic profile
}

// Return the picker to its home inside panel-check (no-op when it never
// moved) and re-apply the year-aware hint rule the onboarding step overrode.
function restoreSubjectPickerHome() {
  const pickerSection = $('subjectPickerSection');
  const home = $('academicEdit');
  if (pickerSection && home && pickerSection.parentElement?.id === 'subjectOnboardSlot') { home.prepend($('gradeInputSection')); home.append(pickerSection); }
  updateCheckFraming();
  syncPickerCollapse();   // back home: the compact-summary rule applies again
}

/* ═══════════════════════════════════════════════════════════════
 * BACKUP — export to a file, restore from one.
 * The file lives on the student's device. Nothing is uploaded, nothing
 * is stored by us, and the copy never says otherwise.
 * ═══════════════════════════════════════════════════════════════ */

function exportBackupFile() {
  let url = null;
  try {
    const envelope = AltioraState.exportBackup();
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = AltioraState.backupFilename();
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Your plan was saved to your device.');
    logEvent('backup_export', {});
  } catch (err) {
    console.error('[backup] export failed:', err);
    showToast('Couldn’t save your plan file.');
  } finally {
    // Revoke on the next frame so the download has taken the handle.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

// The restore dialog's Shortlist line, from savedCourseState like every other
// count: courses on Altiora plus retired ones, which are named as no longer
// available. Ids that are neither are not counted.
function shortlistSummary(ids) {
  const { courses: found, retired } = savedCourseState(ids);
  const total = found.length + retired.length;
  if (!total) return 'Empty';
  return `${total} course${total === 1 ? '' : 's'}${retired.length ? ` (${retired.length} no longer available)` : ''}`;
}

// What a plan holds, as the rows the restore dialog shows. Counts come from
// AltioraState.describePlan, i.e. from the data as it will actually load.
function planSummaryRows(d) {
  const sys = d.qualificationSystem
    ? (qualificationMappings[d.qualificationSystem]?.systemLabel ?? d.qualificationSystem) : null;
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  return [
    ['Qualification and year', [sys, d.yearGroup].filter(Boolean).join(' · ') || 'Not set'],
    ['Stage', d.stage ? (STAGES[d.stage]?.name ?? d.stage) : 'Not set'],
    ['Subjects', d.subjects ? n(d.subjects, 'subject', 'subjects') : 'None'],
    ['Predicted grades', d.grades ? `${d.grades} set` : 'None'],
    ['Current grades', d.currentGrades ? `${d.currentGrades} set` : 'None'],
    ['Test plans', d.testPlans ? n(d.testPlans, 'test', 'tests') : 'None'],
    ['Notes', d.notesChars ? n(d.notesChars, 'character', 'characters') : 'None'],
    ['Fields kept', d.fields ? n(d.fields, 'field', 'fields') : 'None'],
    ['Shortlist', shortlistSummary(d.shortlistIds ?? [])],
    ['Your labels on targets', d.targetTags ? n(d.targetTags, 'label', 'labels') : 'None'],
    ['Your deadlines', d.deadlines ? n(d.deadlines, 'deadline', 'deadlines') : 'None'],
    ['30/90-day plan', d.planItems ? n(d.planItems, 'step', 'steps') : 'None'],
    ['Story', d.story ? n(d.story, 'entry', 'entries') : 'Empty'],
    ['Statement drafts', d.draftWords ? n(d.draftWords, 'word', 'words') : 'Empty'],
    ['Checklist', d.checklistTicks ? n(d.checklistTicks, 'item ticked', 'items ticked') : 'Nothing ticked'],
  ];
}

// The restore dialog (a native <dialog>: modal, focus-contained, Escape
// closes). mode 'confirm' shows what the file holds and asks; mode 'error'
// shows why nothing was changed.
let _pendingPlanText = null;
let _pendingPlanErase = false;   // the open confirmation is "erase my plan", not a restore
function openPlanDialog({ mode, title, html, confirmLabel = 'Replace my plan', keepLabel = 'Keep my plan' }) {
  const dlg = $('planDialog');
  if (!dlg) return;
  $('planDialogTitle').textContent = title;
  $('planDialogBody').innerHTML = html;
  dlg.querySelector('[data-plan-confirm]').hidden = mode !== 'confirm';
  dlg.querySelector('[data-plan-confirm]').textContent = confirmLabel;
  dlg.querySelector('[data-plan-cancel]').textContent = mode === 'confirm' ? keepLabel : 'OK';   // keeping things as they are is the button that stands out
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('[data-plan-cancel]').focus();   // the safe choice has focus
}
function planRejected(message) {
  _pendingPlanText = null;
  openPlanDialog({ mode: 'error', title: 'This file can’t be restored', html: `<p class="alt-text">${esc(message)}</p>` });
  logEvent('backup_import_rejected', { reason: message });
}

// Read → validate → show what it holds → confirm → replace. Nothing changes
// unless the file validates AND the student confirms.
function importBackupFile(file) {
  if (!file) return;
  if (file.size > AltioraState.MAX_PLAN_FILE_BYTES) {
    planRejected('That file is too large to be an Altiora plan. Nothing has been changed.');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => planRejected('Couldn’t read that file. Nothing has been changed.');
  reader.onload = () => {
    const text = String(reader.result ?? '');
    const check = AltioraState.validateBackup(text);
    if (!check.ok) { planRejected(check.error); return; }
    const when = !Number.isNaN(Date.parse(check.envelope.exportedAt ?? ''))
      ? new Date(check.envelope.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      : null;
    const rows = planSummaryRows(AltioraState.describePlan(check.inner)), isEmpty = ([, v]) => /^(None|Empty|Not set|Nothing ticked)$/.test(v), held = rows.filter(r => !isEmpty(r)), empty = rows.filter(isEmpty);
    _pendingPlanText = text;
    _pendingPlanErase = false;
    _pendingStartAgain = false;
    openPlanDialog({
      mode: 'confirm',
      title: 'Restore this plan?',
      html: `
        <p class="alt-text"><strong>It replaces everything saved in this browser.</strong> This can’t be undone.</p>
        <p class="alt-text">${when ? `The file was saved on ${esc(when)}.` : 'The file has no save date.'} It holds:</p>
        <dl class="alt-dialog__list">${held.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${empty.length ? `<p class="alt-meta">Nothing in it for: ${esc(empty.map(([k]) => k.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())).join(', '))}.</p>` : ''}`,
    });
  };
  reader.readAsText(file);
}

function confirmPlanRestore() {
  const text = _pendingPlanText;
  _pendingPlanText = null;
  if (text == null) return;
  const res = AltioraState.importBackup(text);
  if (!res.ok) { planRejected(res.error); return; }
  logEvent('backup_import', {});
  $('planDialog')?.close();
  // Re-project everything from the restored state.
  location.reload();
}

// Erase my plan from this device: confirm (Cancel has focus), then the one wipe in state.js, then a clean
// load of the page so the student lands in fresh onboarding.
function askPlanErase() {
  _pendingPlanText = null;
  _pendingStartAgain = false;
  _pendingPlanErase = true;
  openPlanDialog({
    mode: 'confirm',
    title: 'Delete your plan from this device?',
    confirmLabel: 'Delete everything',
    html: `<p class="alt-text">This deletes everything Altiora has saved in this browser: your profile, grades, saved courses, plan, dates, notes, story and statement drafts. It can’t be undone.</p>
      <p><button type="button" class="alt-link alt-link--tap" data-plan-save>Save a copy to a file first</button></p>`,
  });
}
function confirmPlanErase() {
  _pendingPlanErase = false;
  AltioraState.erasePlan();
  logEvent('plan_erased', {});
  $('planDialog')?.close();
  window.location.replace(window.location.pathname);   // /app.html, without any ?mode=
}

function wireBackupControls() {
  $('backupImportFile')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    e.target.value = '';           // so re-picking the same file re-fires
    importBackupFile(file);
  });
  const dlg = $('planDialog');
  dlg?.querySelector('[data-plan-confirm]')?.addEventListener('click', () => (
    _pendingStartAgain ? confirmStartAgain() : _pendingPlanErase ? confirmPlanErase() : confirmPlanRestore()));
  dlg?.querySelector('[data-plan-cancel]')?.addEventListener('click', () => dlg.close());
  dlg?.addEventListener('close', () => { _pendingPlanText = null; _pendingPlanErase = false; _pendingStartAgain = false; });
  // Delegated: the Counselor Summary's export line and the Story panel's
  // plan controls are re-rendered, so they are handled here.
  document.addEventListener('click', e => {
    if (e.target.closest?.('[data-backup-export], [data-plan-save]')) { e.preventDefault(); exportBackupFile(); return; }
    if (e.target.closest?.('[data-plan-restore]')) { e.preventDefault(); $('backupImportFile')?.click(); return; }
    if (e.target.closest?.('[data-plan-erase]')) { e.preventDefault(); askPlanErase(); return; }
    const pf = e.target.closest?.('[data-open-profile]');
    if (pf) { e.preventDefault(); openProfile(pf.dataset.openProfile); }
  });
}

// The single global control: change the year everywhere. If the new year
// implies a different stage than the current one, gently re-propose by
// returning home where the year-aware nudge carries the reasoning — the
// stage is NEVER changed automatically.
function changeYear(label, years) {
  if (label === AltioraState.getProfile().yearGroup) return;
  // The entry year that came with the old year group goes with it. One they chose themselves stays.
  const ctx = planningContext();
  if (ctx.suggestedEntry != null && ctx.profile.entryYear === ctx.suggestedEntry) AltioraState.setEntryYear(null);
  AltioraState.setProfile({
    yearGroup: label,
    yearsUntilApplication: years,
    yearSetAt: new Date().toISOString(),
  });
  logEvent('year_change', { label, years });
  showToast(`Year updated to ${label}`);
  rerenderCurrentView();
}

// Keep the raw label meaningful when the SYSTEM changes: the normalised
// years value is system-agnostic, so re-express it in the new system's terms
// (e.g. UK "Year 12" → US "Grade 11", both years=1).
function remapYearLabelForSystem(sys) {
  const p = AltioraState.getProfile();
  if (p.yearsUntilApplication == null) return;
  const options = yearOptions(sys);
  if (options.some(o => o.label === p.yearGroup)) return;   // already valid
  const match = options.find(o => o.years === p.yearsUntilApplication);
  if (match) AltioraState.setProfile({ yearGroup: match.label });
}

// Show the full-screen qualification-system selection screen (first
// onboarding step / the one-time prompt for old saves missing a system).
function showSystemSelect() {
  const sys = AltioraState.getProfile().qualificationSystem;
  $$('#systemCards .alt-choice').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.system === sys)));
  showEntryScreen('systemSelect');
  markRoute({ v: 'system' });
}

// The first questions are full-screen: one at a time, the workspace hidden.
let _firstVisit = false;   // four counted steps, in order, each showing what was chosen when they come back to it
const ENTRY_SCREENS = ['reasonSelect', 'systemSelect', 'yearSelect', 'aboutSelect', 'entrySelect', 'subjectOnboard'];
function showEntryScreen(id) {
  const was = ENTRY_SCREENS.find(s => !$(s).classList.contains('hidden'));
  ENTRY_SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
  $('workspace').classList.toggle('hidden', !!id);
  ['mainNav', 'profileNavBtn'].forEach(x => $(x).classList.toggle('hidden', !!id));
  $('arrivalLine').classList.toggle('hidden', !id || !_arrival);
  if (id && !AltioraState.getProfile().stage) _firstVisit = true;
  $$('.alt-step').forEach(x => x.classList.toggle('hidden', !_firstVisit));
  if (id) window.scrollTo(0, 0);
  // The button just pressed is gone: the keyboard and a screen reader carry on from the new screen's heading.
  if (was && was !== id) queueMicrotask(() => {
    const h = document.querySelector(id ? `#${id} h1` : '#workspace > .panel:not(.hidden) h1'), at = document.activeElement;
    if (!h || (at && at !== document.body && at.checkVisibility())) return;
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  });
}

// Reveal the workspace, without choosing which view to show.
function showWorkspace() {
  // If the subject question's picker is still on its own screen, put it back
  // first — Check must never render without its picker.
  restoreSubjectPickerHome();
  showEntryScreen(null);
}

/* ─── Journey bar — the four stages, live, on every screen ────────
 * Replaces the old "Stage:" dropdown. Pure projection of existing
 * machinery: per-step state from stageProgress (the home strip's
 * logic), clicks run enterStage exactly as the dropdown did, and the
 * "Next →" chip runs the existing graduation acceptance. Subscribed
 * to state, so completing a stage's criteria lights the chip live. */

// Route into a stage and open its primary tool (resume / fresh entry).

// Returning-user landing: workspace home for the saved stage.
function showWorkspaceHome() {
  showWorkspace();
  switchMode('home');
}

// The "Altiora" wordmark is the single home control (replacing the old house
// icon + "← Home" link). Safe from any state, including onboarding where the
// workspace isn't built yet.
function goHome() {
  const p = AltioraState.getProfile();
  if (needsSystem(p)) { if (AltioraState.getState().meta.hasOnboarded || p.visitReason) showSystemSelect(); else AltioraGuide.showReason(); }
  else if (p.yearsUntilApplication == null) showYearSelect();
  else showWorkspaceHome();
}

// Asked for by a tool that needs it. The answer leads back to that tool.
function askSystem() {
  _linkedView = state.mode;
  showSystemSelect();
}

// The first answer is given: what they came for is saved with it, so stopping half way doesn't lose it.
function keepArrival() { if (_firstVisit && _arrival) AltioraState.setProfile({ arrivedFrom: `${_arrival.kind}:${_arrival.id}` }); }

// Onboarding system pick (or the one-time prompt for old saves). Stores the
// system, applies it everywhere, marks onboarded, then continues the journey.
function chooseSystem(sys) {
  if (!sys) {   // not sure yet
    AltioraState.setOnboarded(true);
    logEvent('system_select', { system: 'unsure' });
    keepArrival();
    if (_firstVisit || AltioraState.getProfile().yearsUntilApplication == null) { if (_firstVisit) AltioraState.setProfile({ qualificationSystem: null }); showYearSelect(); } else finishOnboarding();
    return;
  }
  if (!qualificationMappings[sys]) return;
  AltioraState.setProfile({ qualificationSystem: sys });
  keepArrival();
  applyProfileSystem(sys);
  AltioraState.setOnboarded(true);
  remapYearLabelForSystem(sys);
  logEvent('system_select', { system: sys });
  // Year comes right after the system (its labels depend on it).
  if (_firstVisit || AltioraState.getProfile().yearsUntilApplication == null) showYearSelect();
  else finishOnboarding();   // a returning student whose save had no system
}

// The single global control: change the qualification system everywhere.
// Persists to the profile, re-applies to every tool, and re-renders the
// current view in the new system.
function changeSystem(sys) {
  if (!qualificationMappings[sys] || sys === AltioraState.getProfile().qualificationSystem) return;
  const had = AltioraState.getProfile().subjects.length;
  AltioraState.switchSystem(sys, Object.keys(qualificationMappings[sys].subjects));
  applyProfileSystem(sys);
  remapYearLabelForSystem(sys);   // re-express the year in the new system's terms (same normalised value)
  logEvent('system_change', { system: sys });
  rerenderCurrentView();
  const name = SYSTEM_SHORT_LABELS[sys] ?? sys, now = AltioraState.getProfile().subjects.length;
  showToast(had && now < had ? `Now in ${name}. Your old subjects are kept if you switch back.` : `Now showing everything in ${name}`);
}

// Apply the profile system to all tool state + dropdowns and rebuild the
// (system-specific) subject picker. Does NOT persist or wipe profile.subjects.
function applyProfileSystem(sys) {
  if (!qualificationMappings[sys]) return;
  state.checkSystem   = sys;
  state.selectedSubjects = [];
  state.predictedGrade   = null;
  buildSubjectPicker(sys);                 // builds the subject picker + grade input
  // Saved subjects arrive pre-selected with results computed — a student who
  // has told us their subjects never faces an empty picker. (Unhides the
  // results section again via the normal toggle path when anything matched.)
  preloadCheckFromProfile();
  updateCheckFraming();
}

// Pre-load the student's saved profile.subjects into the Check Combination
// picker. The picker stays fully editable — it IS the one place to edit your
// subjects, and the existing write-through (syncProfileFromCheck) persists
// every change straight back. Subject names that don't exist in the active
// system (e.g. right after a system change) simply don't tick.
function preloadCheckFromProfile() {
  if (typeof AltioraState === 'undefined') return;
  const saved = AltioraState.getProfile().subjects;
  if (!Array.isArray(saved) || !saved.length) return;
  let any = false;
  $$('#subjectPicker input[type="checkbox"]').forEach(cb => {
    if (saved.includes(cb.value)) { cb.checked = true; any = true; }
  });
  // Pre-loaded subjects rarely change — default to the compact summary view
  // so the results lead the page. Edit/Done override for the session.
  if (any) state.pickerCollapsed = true;
  if (any) onSubjectToggle();   // the standard path: tags, FM lock, count, results
}

// Re-render whatever view is currently active (after a system change).
function rerenderCurrentView() {
  AltioraDiscover.forget();
  switch (state.mode) {
    case 'applying': renderApplyingPanel(); break;
    case 'story':    renderStoryPanel(); break;
    case 'summary':  renderCounselorSummary(); break;
    case 'interview': renderInterviewPanel(); break;
    case 'profile':   renderProfilePanel(); break;
    case 'share':     _sharePreview = null; renderSharePanel(); break;
    default: AltioraDiscover.render(state.mode); AltioraGuide.render(state.mode);
  }
}

// Minimal, honest Applying view: the saved shortlist + a what's-next
// checklist derived from it + an intentional roadmap note. No dead end.
// Application-year orientation for an EMPTY shortlist. A student with
// yearsUntilApplication === 0 needs the timing truths NOW, before they've
// saved a single course: this is their cycle, and admission-test
// registrations typically close well before application deadlines. Built
// from the same admissionTestInfo typical windows already in the data (no
// invented dates) with official links; once courses are saved, the existing
// per-course test checklist takes over and this block disappears.
/* ═══════════════════════════════════════════════════════════════
 * APPLYING — diagnosis first, then execution.
 *
 * The page opens with the single most consequential fact about the
 * application (the shortlist's balance), then the work. Tasks are
 * DERIVED from the saved shortlist; ids are stable and meaning-derived
 * ("test-reg:ESAT"), so ticks survive shortlist edits.
 *
 * What a test's line says comes from lifecycle.js: official dates where
 * Altiora has them, otherwise the usual months, which are never called
 * a deadline or a closed door.
 *
 * Deliberately NOT here: any instruction to drop or swap a specific
 * course, any quantified "effort saved", any invented score target.
 * The load is stated; the choice is the student's.
 * ═══════════════════════════════════════════════════════════════ */

const testInfoFor = t => (typeof admissionTestInfo !== 'undefined') ? admissionTestInfo[t] : null;

/* ─── Why a test is on the list ────────────────────────────────
 * Four strands, all either the student's OWN data or transcribed from the
 * test provider's own page (see admissionTestInfo's header for sources):
 *   who needs it  — derived from the shortlist
 *   what it is    — admissionTestInfo.description
 *   consequence   — ONLY where requiredStatus === 'required'
 *   practice      — admissionTestInfo.prepUrl
 * Never a score target, cutoff, difficulty rating or pass rate.
 * ─────────────────────────────────────────────────────────────── */

// A compact, recognisable course label: "Oxford Engineering Science".
function shortUniversity(c) {
  return String(c.university || '')
    .replace(/^(The\s+)?University of\s+/i, '')
    .replace(/\s+University$/i, '')
    .replace(/^Imperial College London$/i, 'Imperial')
    .replace(/^London School of Economics.*$/i, 'LSE');
}
function courseShortLabel(c) {
  const uni = shortUniversity(c);
  // Drop the trailing degree designation — it adds length, not recognition.
  const name = String(c.name || '')
    .replace(/\s+\(?(B[A-Z][a-z]?|M[A-Z][a-z]{1,4}|LLB|MBChB|MBBS|BEng|MEng|BSc|MSci|BA)\b[\w/()]*\)?\s*$/,'')
    .trim();
  return [uni, name].filter(Boolean).join(' ');
}

// The student's own saved courses that ask for any of these tests.
function coursesNeedingTests(members, savedCourses) {
  const want = new Set(members);
  return savedCourses.filter(c => (c.admissionTests || []).some(t => want.has(t)));
}

// How a course relates to one of its tests. Anything but an explicit
// "optional-lower-offer" hydrates as "required" — old saves and courses
// without the field fail safe in the strict direction.
function testRelationFor(course, test) {
  const rel = course?.admissionTestRelations?.[test];
  return rel === 'optional-lower-offer' ? 'optional-lower-offer' : 'required';
}

// "Needed for: A, B (2 of your 4 saved courses)" — their data, not a claim.
// Where the verified source says the test only lowers the offer, say that
// instead: "required" is requirement language we may not use for it.
function testNeedsLine(members, savedCourses) {
  const hits = coursesNeedingTests(members, savedCourses);
  if (!hits.length) return null;
  const want = new Set(members);
  const isRequiredFor = c => (c.admissionTests || [])
    .some(t => want.has(t) && testRelationFor(c, t) === 'required');
  const needed   = hits.filter(c => isRequiredFor(c));
  const optional = hits.filter(c => !isRequiredFor(c));
  const total = savedCourses.length;
  const parts = [];
  if (needed.length) {
    parts.push(`Needed for: ${needed.map(courseShortLabel).join(', ')} `
             + `(${needed.length} of your ${total} saved course${total === 1 ? '' : 's'})`);
  }
  if (optional.length) {
    parts.push(`Optional for: ${optional.map(courseShortLabel).join(', ')} `
             + `— can lower the offer. Not needed for the standard offer.`);
  }
  return parts.join(' · ');
}

// What the test actually is — transcribed description, named per test when a
// registration covers more than one.
function testWhatLine(members) {
  const parts = members.map(t => {
    const i = testInfoFor(t);
    if (!i?.description) return null;
    return members.length > 1 ? `${i.name} — ${i.description}` : i.description;
  }).filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}

// Stated ONLY where the provider's own page says the test is compulsory for
// the courses that use it. Course-dependent, offer-condition and postgraduate
// tests get no consequence line — an unverified consequence is worse than none.
function testConsequenceLine(members) {
  const req = members.filter(t => testInfoFor(t)?.requiredStatus === 'required');
  if (!req.length) return null;
  const names = req.map(t => testInfoFor(t)?.name ?? t);
  const one = req.length === 1;
  return `${names.join(' and ')} ${one ? 'is' : 'are'} required by the universities that use `
       + `${one ? 'it' : 'them'} — miss the registration deadline and you can't apply to those `
       + `courses this cycle.`;
}

// Official site + the provider's own free practice materials.
function testLinks(members, opts = {}) {
  const out = [];
  if (!opts.prepOnly) {
    const off = members.map(testInfoFor).find(i => i?.officialUrl);
    if (off) out.push({ url: off.officialUrl, label: 'Official site' });
  }
  const seen = new Set();
  members.forEach(t => {
    const i = testInfoFor(t);
    if (!i?.prepUrl || seen.has(i.prepUrl)) return;
    seen.add(i.prepUrl);
    out.push({
      url: i.prepUrl,
      label: members.length > 1 ? `${i.name} practice materials` : 'Practice materials',
    });
  });
  return out;
}

/* Every line of the checklist, each in one of four places:
 *   now    can be done today
 *   ask    a date has gone by, and only the student knows what happened
 *   ahead  not yet, with what to wait for
 *   done   finished, or not needed
 * A test is one line, which changes as registration opens, closes and is answered. What it says comes from
 * lifecycle.js tests: the same record Home, My plan, the printed summary and shared copies read. */
function applyingTasks(savedCourses, yrs) {
  const preview = yrs != null && yrs >= 1, life = AltioraGuide.position().life, today = isoToday(), tasks = [];
  const sent = AltioraState.getJourney().applications;
  const codes = [...new Set([...savedCourses.flatMap(c => (Array.isArray(c.admissionTests) ? c.admissionTests : []).filter(t => !AltioraCounsel.testOver(sent[c.id], t))), ...Object.values(life.tests).filter(x => x.wanted).map(x => x.test)])]
    .sort((a, b) => (testInfoFor(a)?.regOpensMonth ?? 98) - (testInfoFor(b)?.regOpensMonth ?? 98) || a.localeCompare(b));

  // 1. The tests.
  codes.forEach(code => {
    const info = testInfoFor(code), st = life.tests[code] ?? null, name = info?.name ?? st?.name ?? code;
    const base = {
      seq: 1, test: code, needs: testNeedsLine([code], savedCourses), whatItIs: testWhatLine([code]), checkedInfos: [info],
      links: testLinks([code]).length ? testLinks([code]) : st?.link.url ? [{ url: st.link.url, label: 'Official site' }] : [],
    };
    const add = (id, place, label, short, more = {}) => tasks.push({ id: `${id}:${code}`, place, label, short, ...base, ...more });
    // A test Altiora has no dates for at all: its own page is the only answer.
    if (!st) { add('test-reg', preview ? 'ahead' : 'now', `Register for the ${name}`, info ? `Registration ${info.typicalRegistrationWindow}. Check the official page.` : 'Check the official page for dates.'); return; }
    const left = st.closes ? AltioraDeadlines.daysBetween(today, st.closes) : null;
    const register = { consequence: testConsequenceLine([code]), due: left != null && left <= APPLYING_SOON ? left : null };
    if (st.unsure || ['ask', 'check'].includes(st.stage)) {
      // The student said "not yet" and no date is confirmed: the official page has to say.
      if (st.said === 'no') add('test-reg', 'now', `Check whether ${name} registration is still open`, st.line, { question: st.ask, change: true, check: st.link.url });
      else add('test-ask', 'ask', st.ask.text, st.ask.why, { question: st.ask });
    }
    // Missed for some courses, or for all of them. Only the courses it affects are named.
    if (st.stage === 'missed' || st.missedFor.length) add('test-late', 'now', `You missed the ${name}${st.some ? ` for ${joinNames(st.missedFor.map(c => c.name))}` : ''}`, st.gone, { late: AltioraGuide.lateStep(code), question: st.ask, change: true });
    if (st.stage === 'open' || (st.some && st.stage === 'ask')) add('test-reg', 'now', `Register for the ${name}`, st.register, register);
    if (st.stage === 'before') add('test-reg', 'ahead', `Register for the ${name}`, st.line);
    if (st.stage === 'registered' && !st.unsure && !st.over) add('test-sit', st.sitFrom <= today ? 'now' : 'ahead', `Sit the ${name}`, st.line + (st.lost.length ? ` ${joinNames(st.lost.map(c => c.name))} asked for an earlier sitting.` : ''));
    if (st.stage === 'later') add('test-sit', 'ahead', `Sit the ${name}`, st.line, { question: st.ask, change: true });
    if (st.stage === 'taken') add('test-sit', 'done', `Sit the ${name}`, '');
    if (st.stage === 'dropped') add('test-reg', 'done', `You don’t need the ${name}`, '', { question: st.ask, change: true });
  });

  // 2. The application itself.
  const entryCount = (typeof AltioraState !== 'undefined') ? AltioraState.getAchievements().length : 0;
  tasks.push({
    id: 'app:grades', seq: 3,
    label: 'Confirm your predicted grades with your school',
    detail: 'What your school submits is what universities see — check it matches what you entered here.',
    link: null,
  });
  tasks.push({
    id: 'app:statement', seq: 3,
    label: 'Draft your personal statement',
    // Factual state of the story bank — no quota, no readiness score.
    detail: entryCount
      ? `You have ${entryCount} story ${entryCount === 1 ? 'entry' : 'entries'} to draw on.`
      : 'Start by adding a few things you’ve done.',
    link: null,
    action: { mode: 'story', label: entryCount ? 'Open your story' : 'Start your story' },
  });
  tasks.push({
    id: 'app:references', seq: 3,
    label: 'Ask for your reference',
    detail: 'Referees need notice. Ask early rather than in the week the form closes.',
    link: null,
  });

  // 3. Deadlines, for each country with a course Altiora has no confirmed date for. Month-level SHAPES only,
  // each ending in confirm-officially. A course with a confirmed date shows it on its own line.
  const DEADLINE_SHAPE = {
    UK: 'Medicine, dentistry, veterinary and Oxford/Cambridge courses typically close in mid-October; most other UK courses in mid-January. Both shift year to year — confirm the exact date on UCAS and each course page.',
    US: 'Many early-application deadlines (early action/decision) typically fall around early November, with regular decision later. Every university sets its own — confirm on each admissions page.',
    CA: 'Deadlines are set per university and per province, and often differ by programme. Confirm on each course page.',
    SG: 'Application windows are set per university and differ for international applicants. Confirm on each admissions page.',
    HK: 'Application windows are set per university, with separate local and international routes. Confirm on each admissions page.',
  };
  const DEADLINE_ORDER = { UK: 0, US: 1 };
  const open = savedCourses.filter(c => { const x = life.closing?.[c.id]; return !x?.next && !x?.last; });
  const countries = [...new Set(open.map(c => c.country))]
    .sort((a, b) => (DEADLINE_ORDER[a] ?? 8) - (DEADLINE_ORDER[b] ?? 8)
      || (COUNTRY_LABELS[a] ?? a).localeCompare(COUNTRY_LABELS[b] ?? b));
  countries.forEach(k => {
    const label = COUNTRY_LABELS[k] ?? k, many = open.filter(c => c.country === k).length !== 1;
    tasks.push({
      id: `deadline:${k}`, seq: 4,
      label: `Find the closing date${many ? 's' : ''} for your ${label} course${many ? 's' : ''}`,
      detail: DEADLINE_SHAPE[k] ?? 'Each university sets its own dates — confirm on every course page on your list.',
    });
  });

  // What the student ticked or recorded is done, wherever it was. In a preview only the story can start early.
  tasks.forEach(t => {
    if (!t.question && AltioraGuide.checklistDone(t.id)) t.place = 'done';
    t.place ??= preview && t.id !== 'app:statement' ? 'ahead' : 'now';
  });
  return tasks;
}
const APPLYING_SOON = 21;   // days: a confirmed closing date this near is marked as urgent
const joinNames = l => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

// Where the applications are: how much of each stage is done, and the stage the student is in.
// Counts of what they ticked and recorded, never a score.
function applyingStages(tasks, yrs) {
  const preview = yrs != null && yrs >= 1, live = tasks.filter(t => t.seq < 4 && t.id.slice(0, 9) !== 'test-late');
  const apps = Object.values(AltioraGuide.applications()).flat().filter(a => a.status !== 'not-applying'), sent = apps.filter(a => a.status === 'submitted');
  const count = (n, of) => ({ n, of, text: of ? `${n} of ${of}` : '' });
  const stages = [
    { id: 'prepare', label: 'Prepare', ...count(live.filter(t => t.place === 'done').length, live.length) },
    { id: 'send', label: 'Send', ...count(sent.length, apps.length) },
    { id: 'decide', label: 'Decisions', ...count(sent.filter(a => a.decision).length, sent.length) },
    { id: 'enrol', label: 'Enrol', ...count(apps.filter(a => a.reply === 'accepted').length ? 1 : 0, sent.some(a => ['offer', 'conditional'].includes(a.decision)) ? 1 : 0) },
  ];
  const now = preview ? 0 : stages[3].n ? 3 : apps.length && sent.length === apps.length ? 2 : sent.length || (stages[0].of && stages[0].n === stages[0].of) ? 1 : 0;
  // Everything is sent: whatever wasn't ticked before that no longer matters.
  if (now > 1) stages.slice(0, now).forEach(x => { x.text = 'Done'; x.n = x.of = 1; });
  return { stages, now, preview };
}
function applyingPathHtml({ stages, now, preview }) {
  return stages.map((x, i) => `<li${i === now ? ' aria-current="step"' : ''}${i < now ? ' data-over' : ''}><strong>${x.label}</strong><span class="alt-meta">${i === 0 || !preview ? x.text || 'Later' : 'Later'}</span></li>`).join('');
}

// The lines of the checklist by what the student can do with them: what only they can answer, what else is open today,
// what is coming, and what is finished. The step already at the top of the page isn't repeated.
function applyingListsHtml(tasks, { top = '', open = new Set() } = {}) {
  const at = place => tasks.filter(t => t.place === place && t.id !== top).sort((a, b) => (a.due ?? 999) - (b.due ?? 999));
  const list = (l, id) => `<ul class="alt-apps" data-app-list="${id}">${l.map(t => applyingTaskHtml(t, open)).join('')}</ul>`;
  const part = (l, id, title) => (l.length ? `<h3 class="alt-part__sub" id="apps-${id}">${title}</h3>${list(l, id)}` : '');
  const ask = at('ask'), now = at('now'), ahead = at('ahead'), done = at('done');
  return part(ask, 'ask', 'Tell Altiora') + part(now, 'now', top ? 'You can also do' : 'You can do now') + part(ahead, 'ahead', 'Coming up')
    + (done.length ? `<details class="alt-more" data-app-more="done"${open.has('done') ? ' open' : ''}><summary>Done (${done.length})</summary><div class="alt-more__body">${list(done, 'done')}</div></details>` : '');
}

// One line. What can be done has a circle to tick; what is coming has none, so it never looks like something to do today.
function applyingTaskHtml(t, open) {
  const done = t.place === 'done', tick = !t.question && !t.late && (done || t.place === 'now'), by = `app-${t.id.replace(/\W/g, '-')}`;
  const due = t.due == null ? '' : `<span class="alt-due">${t.due === 0 ? 'Closes today' : t.due === 1 ? 'Closes tomorrow' : `Closes in ${t.due} days`}</span>`;
  const words = `<span><span class="alt-row__title" id="${by}">${esc(t.label)}</span>${due}${(t.short || t.action) && !done ? `<span class="alt-meta">${esc(t.short || t.detail)}</span>` : ''}</span>`;
  const links = (t.links || []).map(l => `<a class="alt-link alt-link--tap" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('');
  const more = [t.action ? '' : t.detail, t.whatItIs, t.needs, t.consequence].filter(Boolean).map(x => `<p class="alt-text">${esc(x)}</p>`).join('')
    + (t.checkedInfos?.some(Boolean) ? `<p class="reqs__meta">${testInfoCheckedHtml(t.checkedInfos)}${testTaskSourcesHtml(t)}</p>` : '') + (links ? `<div class="alt-row__acts">${links}</div>` : '');
  const fold = (id, title, body) => `<details class="alt-more alt-more--small" data-app-more="${esc(id)}"${open.has(id) ? ' open' : ''}><summary>${title}<span class="alt-sr">: ${esc(t.label)}</span></summary><div class="alt-more__body">${body}</div></details>`;
  const answers = t.question ? AltioraGuide.answersHtml(t.question, by) : '';
  return `<li class="alt-app${done ? ' alt-app--done' : ''}" data-app-row="${esc(t.id)}">
      ${tick ? `<label class="alt-check"><input type="checkbox" data-app-task="${esc(t.id)}"${done ? ' checked' : ''}>${words}</label>` : `<div class="alt-check alt-check--${t.place === 'ask' ? 'ask' : 'later'}">${words}</div>`}
      ${t.check ? `<a class="alt-link alt-link--tap" href="${esc(t.check)}" target="_blank" rel="noopener noreferrer">Check the official site</a>` : ''}
      ${t.late ? AltioraGuide.textLink('task', 'See my options', t.late, `See my options for the ${t.test}`) : ''}
      ${t.action && !done ? `<button type="button" class="alt-link alt-link--tap" data-app-go="${esc(t.action.mode)}">${esc(t.action.label)}</button>` : ''}
      ${t.question && !t.change ? answers : ''}
      ${t.change ? fold(`${t.id}:change`, 'Change', answers) : more && !done ? fold(t.id, 'Details', more) : ''}</li>`;
}

/* ─── Deadlines and the calendar file ────────────────────────
 * One list, two sources (deadlines.js): verified official dates for the
 * student's own entry year (data/deadlines/), and the dates the student
 * added. The typical windows Applying shows are never in it. Home, My plan
 * and the calendar file (guide-ui.js) all read this one list.
 * Nothing is requested from anywhere; the file is built in the browser.
 * ───────────────────────────────────────────────────────────── */
function localYmd(d) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

// A saved course as deadlines.js reads it. Tests come from the course's own
// checked admissions-tests record; an unverified record names none.
function deadlineTarget(c) {
  const rec = courseRequirementRecord(c, 'admissionsTests');
  const status = rec ? AltioraRequirementRecords.displayStatus(rec) : 'unverified';
  return {
    id: c.id, name: courseShortLabel(c), country: c.country, university: c.university, url: courseOfficialUrl(c),
    tests: status === 'unverified' ? [] : (rec.entry?.codes ?? []), testsVerified: status === 'verified',
  };
}

function studentDeadlines(now = new Date()) {
  const ctx = planningContext(now), own = AltioraState.getDeadlines(), groups = coursesByEntryYear(ctx.entryYear);
  const mine = new Set([...groups.values()].flat().map(c => c.id));
  const official = typeof AltioraOfficialDates !== 'undefined' ? AltioraOfficialDates : null;
  // One list per entry year the student is applying for, then joined.
  const lists = [...groups].map(([year, list], i) => AltioraDeadlines.buildDeadlines({
    official, targets: list.map(deadlineTarget), applicationYear: year == null ? null : year - 1, today: ctx.today,
    student: own.filter(d => (mine.has(d.courseId) ? list.some(c => c.id === d.courseId) : i === 0)),
    chosen: i === 0 ? AltioraDeadlines.sittingDates({ sittings: AltioraTestSittings, plans: ctx.profile.testPlans ?? [], today: ctx.today }) : [],
  }));
  const join = k => lists.flatMap(l => l[k]), byDate = k => join(k).sort((a, b) => a.date.localeCompare(b.date));
  return { ...lists[0], today: ctx.today, officialState: lists.find(l => l.officialState === 'ok')?.officialState ?? lists[0].officialState,
    records: byDate('records'), upcoming: byDate('upcoming'), passed: byDate('passed'), noOfficialDate: join('noOfficialDate') };
}

// Saved courses by the year the student would start each one.
function coursesByEntryYear(fallback) {
  const own = AltioraState.getState().targetEntry, groups = new Map();
  for (const c of savedCourses()) { const y = own[c.id] ?? fallback; groups.set(y, [...(groups.get(y) ?? []), c]); }
  return groups.size ? groups : new Map([[fallback, []]]);
}
// The same checked dates, for courses the student would start in another year.
// They are never the student's dates: My plan shows them as "still to confirm".
function earlierDeadlines(now = new Date()) {
  const official = typeof AltioraOfficialDates !== 'undefined' ? AltioraOfficialDates : null;
  if (!official) return null;
  const { entryYear, today } = planningContext(now);
  const list = [...coursesByEntryYear(entryYear)].filter(([y]) => y !== official.entryYear).flatMap(([, l]) => l);
  if (!list.length) return null;
  const r = AltioraDeadlines.buildDeadlines({ official, targets: list.map(deadlineTarget), student: [], applicationYear: official.entryYear - 1, today });
  return { entryYear: official.entryYear, records: r.records };
}

// Delegated once — survives every re-render of the panel.
function wireApplyingChecklist() {
  document.addEventListener('change', e => {
    const box = e.target.closest?.('[data-app-task]');
    if (!box) return;
    AltioraGuide.tickChecklist(box.dataset.appTask, box.checked);
    renderApplyingPanel();
    document.querySelector(`[data-app-task="${CSS.escape(box.dataset.appTask)}"]`)?.focus({ preventScroll: true });   // the list was drawn again
  });
  document.addEventListener('click', e => {
    const btn = e.target.closest?.('[data-app-go]');
    if (btn) { switchMode(btn.dataset.appGo); window.scrollTo(0, 0); }
  });
}

function renderApplyingPanel() {
  const panel = $('panel-applying');
  if (!panel) return;
  const savedList = savedCourses(), head = '<header class="alt-top"><h1 class="alt-heading" tabindex="-1">Applications</h1></header>';

  if (!savedList.length) {
    // The count is the same one the Check page's assessment gives, over every course.
    const fits = subjectsFitCount();
    panel.innerHTML = `
      <div class="alt-page alt-wide alt-plan">${head}
        <section class="alt-focus alt-focus--art" data-empty><p class="alt-eyebrow">Start here</p>
          <h2 class="alt-subheading">Save the courses you’re applying to</h2>
          <p class="alt-text">${fits > 0 ? `Your subjects look right for ${fits} course${fits === 1 ? '' : 's'} on Altiora. Grades and tests matter too.` : 'This page becomes your checklist, from first test to enrolment.'}</p>
          <button type="button" class="alt-action alt-action--main" data-app-go="check">Find courses</button></section>
      </div>`;
    return;
  }

  const yrs = studentYears(), tasks = applyingTasks(savedList, yrs), where = applyingStages(tasks, yrs), { now, preview } = where;
  const open = new Set([...panel.querySelectorAll('[data-app-more][open]')].map(d => d.dataset.appMore));
  const here = AltioraGuide.topHere(), top = tasks.find(t => AltioraGuide.isTop(here, t))?.id ?? '';
  const of = seq => applyingListsHtml(tasks.filter(t => (t.seq < 4) === (seq < 4)), { top, open });
  const apps = AltioraGuide.applications(), rows = k => apps[k].map(a => AltioraGuide.applicationRow(a)).join('');
  // A stage that is over is one line, still there to open.
  const part = (i, id, title, body, attrs = '') => (i < now ? `<details class="alt-more" data-stage="${id}"${attrs}><summary><span>${title}${where.stages[i].text ? ` <span class="alt-opt">(${where.stages[i].text.toLowerCase()})</span>` : ''}</span></summary><div class="alt-more__body">${body}</div></details>`
    : `<section class="alt-part" data-stage="${id}" aria-labelledby="stage-${id}"${attrs}><h2 class="alt-subheading" id="stage-${id}">${title}</h2>${body}</section>`);
  const parts = [
    part(0, 'prepare', 'Prepare', `${of(1)}`),
    part(1, 'send', 'Send', `${apps.send.length ? `<ul class="alt-rows" data-applications>${rows('send')}</ul>` : ''}${of(4)}<p class="alt-row__acts">${AltioraGuide.textLink('go-plan', 'See my dates')}<button type="button" class="alt-link alt-link--tap" data-app-go="shortlist">See my saved courses</button></p>`),
    ...(apps.decide.length ? [part(2, 'decide', 'Decisions', `<ul class="alt-rows" data-applications>${rows('decide')}</ul>`)] : []),
    ...(apps.enrol.length ? [part(3, 'enrol', 'Enrol', `<ul class="alt-rows" data-applications>${rows('enrol')}</ul>${AltioraGuide.act('go-plan', 'See what’s left to do')}`)] : []),
    ...(apps.out.length ? [`<details class="alt-more" data-stage="out"><summary>Not applying (${apps.out.length})</summary><div class="alt-more__body"><ul class="alt-rows" data-applications>${rows('out')}</ul></div></details>`] : []),
  ];
  const over = parts.slice(0, now), rest = parts.slice(now);
  panel.innerHTML = `
    <div class="alt-page alt-wide alt-plan">${head}
      <ol class="alt-path" data-path aria-label="Where your applications are">${applyingPathHtml(where)}</ol>
      ${AltioraGuide.topHereHtml(here)}
      ${rest.join('')}${over.length ? `<div class="alt-folds">${over.join('')}</div>` : ''}
      <div class="alt-meta alt-basis"><p>Usual windows change each year. Check the official page.${apps.send.length + apps.decide.length + apps.enrol.length ? ' You record what you’ve sent and heard: Altiora can’t see your applications.' : ''}</p>${adviceLabelHtml()}</div>
    </div>`;
}

/* ═══════════════════════════════════════════════════════════════
 * COUNSELOR SUMMARY — a printable one-page snapshot.
 *
 * Compiles what the student already has into something they can put on
 * a table in front of a parent, teacher or counselor. Every line is
 * READ from existing state through the existing helpers — no new
 * engines, no new data, and the shared wording functions
 * (shortlistBalance, storyCounsel) guarantee it says exactly what the
 * app says on screen.
 *
 * It also mitigates localStorage loss: a printed page (or browser
 * save-as-PDF) is a snapshot that survives a cleared browser.
 *
 * Timing is always the verified TYPICAL WINDOW from admissionTestInfo,
 * never a fixed date — same rule as the Applying checklist.
 * ═══════════════════════════════════════════════════════════════ */

// Subjects + per-subject predicted grades, in the student's own system.
function summarySubjectRows() {
  const p = AltioraState.getProfile();
  const subjects = Array.isArray(p.subjects) ? p.subjects : [];
  if (!subjects.length) return { rows: [], note: 'No subjects entered yet.' };
  const g = p.predictedGrades;
  const gradeFor = s => {
    if (!g) return null;
    if (typeof g === 'object') return g[s] ?? null;
    return (typeof g === 'string') ? g : null;   // IB points / AP letter / legacy average
  };
  const rows = subjects.map(s => ({ subject: s, grade: gradeFor(s) }));
  const anyGrade = rows.some(r => r.grade);
  return { rows, note: anyGrade ? null : 'No predicted grades entered.' };
}

function buildCounselorSummaryHtml() {
  const p = AltioraState.getProfile(), sys = p.qualificationSystem, saved = savedCourses(), pinned = activeCandidateFields(), ctx = planningContext();
  const none = txt => `<p class="alt-text">${esc(txt)}</p>`;
  const part = (id, title, body, whole) => `<section class="sum__part${whole ? ' sum__part--whole' : ''}" aria-labelledby="${id}"><h2 class="alt-subheading" id="${id}">${title}</h2>${body}</section>`;
  if (!saved.length && !(p.subjects ?? []).length) {
    return `<div class="alt-page alt-wide"><h1 class="alt-heading">Your summary</h1>
      <p class="alt-text">A page to print for a parent, teacher or counsellor. It starts with your subjects.</p>
      <p class="sum__start"><button type="button" class="alt-action alt-action--main" data-open-profile="subjects">Add my subjects</button></p></div>`;
  }

  /* ── Who and when ── */
  const facts = [
    ['Year', p.yearGroup],
    ['Qualification', sys ? qualificationMappings[sys]?.systemLabel ?? sys : ''],
    ['Starting university', p.entryUnsure ? 'Not sure yet' : ctx.entryYear],
    ['Interested in', pinned.map(f => CATEGORY_LABEL_MAP[f]).join(', ')],
  ].filter(([, v]) => v);

  /* ── Subjects and predicted grades ── */
  const { rows: subjRows, note: subjNote } = summarySubjectRows();
  const subjects = subjRows.length
    ? `<ul class="sum__subjects">${subjRows.map(r => `<li><span>${esc(r.subject)}</span>${r.grade && sys !== 'IB' ? `<strong>${esc(r.grade)}</strong>` : ''}</li>`).join('')}</ul>
       ${subjNote ? none(subjNote) : sys === 'IB' ? `<p class="alt-text">Predicted total: <strong>${esc(subjRows.find(r => r.grade)?.grade)} points</strong></p>` : ''}`
    : none(subjNote);

  /* ── Courses, each with its offer and how it compares ── */
  const gradeKey = SYSTEM_GRADE_KEY[sys];
  const reqFor = c => {
    const raw = gradeKey ? c.grades?.[gradeKey] : null;
    // A figure without a checked record says so, as the cards do.
    if (raw != null && raw !== '') return `<strong>${esc(raw)}</strong>${gradeChecked(c, gradeKey) ? '' : ' (not verified)'}`;
    return c.holisticAdmission ? 'No set grades' : 'Not published';
  };
  const order = saved.map(c => ({ c, a: assessmentFor(c) })).sort((x, y) => AltioraAssessment.KEYS.indexOf(x.a.key) - AltioraAssessment.KEYS.indexOf(y.a.key));
  const list = order.length ? `<ul class="sum__courses">${order.map(({ c, a }) => `
        <li><div><h3 class="alt-row__title">${esc(c.name)}</h3><p class="alt-meta">${esc(c.university)}, ${esc(COUNTRY_LABELS[c.country] ?? c.country)}</p></div>
          <p class="sum__offer"><span class="alt-meta">${a.grades.boundary ? AltioraAssessment.offerFact(a).label : 'Usual offer'}</span> ${a.grades.boundary ? `<strong>${esc(a.grades.offer)}</strong>` : reqFor(c)}</p>
          <p class="sum__fit">${esc(a.explanation)}</p></li>`).join('')}</ul>` : none('No courses saved yet.');

  /* ── Admissions tests across the saved courses (typical windows only) ── */
  const life = AltioraGuide.position().life;
  const tests = [...new Set(saved.flatMap(c => Array.isArray(c.admissionTests) ? c.admissionTests : []))]
    .sort((a, b) => (testInfoFor(a)?.regOpensMonth ?? 98) - (testInfoFor(b)?.regOpensMonth ?? 98) || a.localeCompare(b));
  // A test reads optional only when EVERY saved course carrying it stores the optional relation (testRelationFor, as the cards do).
  const optional = t => saved.filter(c => (Array.isArray(c.admissionTests) ? c.admissionTests : []).includes(t)).every(c => testRelationFor(c, t) === 'optional-lower-offer');
  const testList = tests.length ? `<ul class="sum__tests">${tests.map(t => {
    const i = testInfoFor(t), say = life.tests[t] ? life.tests[t].say : i ? `Registration: ${i.typicalRegistrationWindow}` : 'Check the official site';
    return `<li><div><h3 class="alt-row__title">${esc(i?.name ?? t)}${optional(t) ? ' <span class="alt-opt">(optional, can lower the offer)</span>' : ''}</h3>${i?.fullName ? `<p class="alt-meta">${esc(i.fullName)}</p>` : ''}</div>
          <div><p>${esc(say.charAt(0).toUpperCase() + say.slice(1))}</p>${i ? `<p class="alt-meta">${testInfoCheckedHtml([i])}${testInfoSourceHtml(i)}</p>` : ''}</div></li>`;
  }).join('')}</ul><p class="alt-meta">Confirm every date on the test’s official site.</p>` : none(saved.length ? 'None for these courses.' : 'No courses saved, so no tests to list.');

  /* ── Activities: how many, never what they say ── */
  const entries = AltioraState.getAchievements(), inField = f => entries.filter(a => (a.fields || []).includes(f)), general = entries.filter(a => !(a.fields || []).length).length;
  const count = n => `${n} ${n === 1 ? 'entry' : 'entries'}`;
  const story = entries.length || pinned.length
    ? `<p class="alt-text">${entries.length ? `${count(entries.length)} recorded.` : 'Nothing recorded yet.'}${entries.length ? ` ${[...pinned.map(f => `${CATEGORY_LABEL_MAP[f]}: ${inField(f).length || 'none yet'}`), ...(general ? [`Not linked to a field: ${general}`] : [])].join(' · ')}` : ''}</p>` : none('Nothing recorded yet.');

  /* ── What to talk about: Altiora's advice, in one place and labelled once ── */
  const bal = saved.length ? shortlistBalance(saved) : null, yrs = studentYears(), byText = new Map();
  // One line per DISTINCT piece of advice: thin fields can share the same sentence.
  pinned.forEach(f => { const { text } = storyCounsel(CATEGORY_LABEL_MAP[f], inField(f), yrs); byText.set(text, [...(byText.get(text) ?? []), CATEGORY_LABEL_MAP[f]]); });
  const talk = [...(bal ? [`<strong>${esc(bal.headline)}</strong> ${esc(bal.advice)}`, ...bal.lines.map(esc)] : []),
    ...[...byText].map(([text, labels]) => esc(`${labels.some(l => text.includes(l)) ? '' : `${labels.join(' and ')}: `}${text}`))];

  const made = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `
    <div class="alt-page alt-wide sum">
      <div class="sum__bar">
        <p class="alt-text"><strong>To print or save for a parent, teacher or counsellor.</strong> It holds what you see below: your subjects, predicted grades, saved courses, tests and how many activities you’ve recorded. Your notes, current grades, story and statement drafts are not in it.</p>
        <button type="button" class="alt-action" data-do-print>Print or save as PDF</button>
      </div>
      <article class="sum__page">
        <header class="sum__head">
          <h1 class="alt-heading">University plan</h1>
          <p class="alt-meta">Prepared with Altiora on ${esc(made)}</p>
          <p class="sum__name" aria-hidden="true">Name</p>
          <dl class="sum__facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        </header>
        ${part('sumSubjects', 'Subjects and predicted grades', subjects)}
        ${part('sumCourses', 'Courses I’m considering', list)}
        ${part('sumTests', 'Admissions tests', testList)}
        ${part('sumStory', 'Activities', story, true)}
        <div class="sum__end">${talk.length ? part('sumTalk', 'To talk about', `${adviceLabelHtml()}<ul class="sum__talk">${talk.map(t => `<li>${t}</li>`).join('')}</ul>`, true) : ''}
        <footer class="sum__foot"><p>Always check requirements, deadlines and test dates with each university. Altiora compares subjects and published offers. It is a planning aid, not an admissions decision. usealtiora.com</p></footer></div>
      </article>
      <p class="alt-meta sum__after">This is a picture of your plan today. To keep the plan itself, <button type="button" class="alt-link alt-link--tap" data-backup-export>save it to a file</button>.</p>
    </div>`;
}

function renderCounselorSummary() {
  const panel = $('panel-summary');
  if (!panel) return;
  panel.innerHTML = buildCounselorSummaryHtml();
}

/* ═══════════════════════════════════════════════════════════════
 * STORY BANK — not a record, a narrative.
 * A counselor doesn't inventory a student's activities; they mine
 * them for story: what you did, what it taught you, why it mattered.
 * Each entry pairs the basic facts with those three reflections and
 * can be tagged to the student's pinned candidate fields, so a student
 * can see "my Engineering story" and get calm, year-aware counsel on
 * where it's thin. Deliberately NO scoring, points, or "boost"
 * language, and NO implication that a university matches or requires
 * activities — universities publish no verifiable weightings. It's
 * about having a story to tell, which is honestly true.
 *
 * Reactivity: renderAchievementsList() (the story view) and
 * renderStoryHomeCard() are direct projections of
 * AltioraState.getAchievements() + getCandidateFields(), run on EVERY
 * state change via subscriptions registered in init — no surface
 * reads once and goes stale.
 * ═══════════════════════════════════════════════════════════════ */

function achievementTypeLabel(id) {
  const t = (AltioraState.ACHIEVEMENT_TYPES || []).find(t => t.id === id);
  return t ? t.label : id;
}

// Concrete micro-examples for the three story steps, per entry type — a
// blank "what did it teach you?" box causes form paralysis; a relatable
// example under each input kills it. s = situation, d = what you did,
// t = what it showed.
const STORY_STEP_EXAMPLES = {
  award:        { s: 'Entered the UK Physics Challenge after my teacher suggested it',
                  d: 'Worked through past papers every Friday lunchtime for a term',
                  t: 'I enjoy problems that look impossible at first' },
  certificate:  { s: 'Wanted a structured goal for piano after Grade 5 started feeling easy',
                  d: 'Practised 40 minutes a day and picked pieces outside my comfort zone',
                  t: 'I can stick with slow, unglamorous progress' },
  competition:  { s: "Our robotics team's sensor kept misreading distance in bright light",
                  d: 'Rewrote the calibration code and tested it in different rooms over two weekends',
                  t: "I like debugging more than building from scratch — and I don't stop until I find the cause" },
  // Self-directed work rotates between an EPQ voice and an Extended Essay
  // voice — the shape of an entry, never a result. No named universities,
  // no invented statistics, no outcome claims.
  project:      [
                  { s: 'Chose battery recycling for my EPQ after a chemistry lesson left me with more questions than answers',
                    d: 'Read past the syllabus, interviewed a local repair shop, and rewrote my question twice when the evidence pointed elsewhere',
                    t: 'I can run a long project on my own steam — and changing your question is progress, not failure' },
                  { s: 'Wrote my Extended Essay on how translation changes a poem, starting from one line that bothered me',
                    d: 'Compared three translations stanza by stanza and kept a log of every draft of my argument',
                    t: 'I argue better on paper after letting an idea sit for a week' },
                ],
  leadership:   { s: 'Our student council had ideas but meetings kept going in circles',
                  d: 'Started writing a one-page agenda and chasing actions between meetings',
                  t: "I'd rather organise quietly than talk loudly — and it works" },
  volunteering: { s: 'The care home near school needed weekend visitors',
                  d: 'Visited every Saturday and ran a music afternoon once a month',
                  t: 'Showing up consistently counts for more than grand gestures' },
  work:         { s: 'A local startup needed help cleaning up their customer data',
                  d: 'Built a small spreadsheet tool that cut a weekly job from hours to minutes',
                  t: 'I like finding the boring bottleneck nobody else wants to touch' },
  activity:     { s: 'Signed up for DofE Silver with two friends',
                  d: "Planned the expedition route and carried the group's navigation",
                  t: 'I stay calm when plans fall apart in the rain' },
  other:        { s: 'Taught myself video editing for a family project',
                  d: 'Cut a 20-minute film from six hours of footage over a holiday',
                  t: "I lose track of time when I'm making something" },
};

// Per-type hint under the Type select — discoverability only. Exists for
// students who already have such a piece of work; nothing here suggests
// anyone should do one.
const ACHIEVEMENT_TYPE_HINTS = {
  project: 'EPQ, Extended Essay, or any self-directed project or piece of research.',
};

// The three scaffold questions. Self-directed work has no external brief or
// pace-setter, so 'project' asks in those terms; every other type keeps the
// original questions.
const STORY_STEP_QUESTIONS = {
  default: {
    s: 'What challenge, project, or question did you take on?',
    d: 'What did you personally do about it?',
    t: 'What did it teach you, or show about you?',
  },
  project: {
    s: 'What question or problem did you choose — and why that one?',
    d: "How did you go about it? Research, building, writing, changing course when something didn't work?",
    t: "What did it teach you — about the subject, or about how you work when nobody's setting the pace?",
  },
};

// Reflect the selected TYPE's examples under the three step inputs, so a
// DofE student, a club captain, and a coder each see a relatable line.
// A type may carry an ARRAY of example sets — those rotate deterministically
// with the size of the story bank (same rotation rule as the invitations).
function updateStoryStepExamples() {
  const type = $('achvType')?.value;
  const raw = STORY_STEP_EXAMPLES[type] ?? STORY_STEP_EXAMPLES.other;
  const n = (typeof AltioraState !== 'undefined') ? AltioraState.getAchievements().length : 0;
  const ex = Array.isArray(raw) ? raw[n % raw.length] : raw;
  document.querySelectorAll('[data-step-eg]').forEach(el => {
    el.textContent = `e.g. “${ex[el.dataset.stepEg]}”`;
  });
  const qs = STORY_STEP_QUESTIONS[type] ?? STORY_STEP_QUESTIONS.default;
  document.querySelectorAll('[data-step-q]').forEach(el => {
    el.textContent = qs[el.dataset.stepQ];
  });
  const hint = $('achvTypeHint');
  if (hint) {
    const text = ACHIEVEMENT_TYPE_HINTS[type] ?? '';
    hint.textContent = text;
    hint.classList.toggle('hidden', !text);
  }
}

// The 150-character description target — a US-application convenience shown
// only when the shortlist holds a US course. A TARGET, never a limit: no
// truncation, no blocking, no error state; the count reads the same at 20,
// 150 and 300 characters.
function syncDescCharTarget() {
  const ta = $('achvDesc'), count = $('achvDescCount'), note = $('achvDescCountNote');
  if (!ta || !count || !note) return;
  const show = shortlistIncludesUS();
  count.classList.toggle('hidden', !show);
  note.classList.toggle('hidden', !show);
  if (show) count.textContent = `${ta.value.length} / 150`;
}

// The pinned candidate fields that resolve to a known category — the single
// source of truth for the story tag picker and the per-field story views.
function activeCandidateFields() {
  if (typeof AltioraState === 'undefined') return [];
  return AltioraState.getCandidateFields().filter(id => CATEGORY_LABEL_MAP[id]);
}

// An entry counts toward a "story" only once it carries a reflection — the
// facts alone are a record; the reflection is what a personal statement uses.
function entryHasReflection(a) {
  return !!(a && (a.whatIDid || a.whatItTaught || a.whyItMattered));
}

function achievementsSectionHtml() {
  const typeOptions = (AltioraState.ACHIEVEMENT_TYPES || [])
    .map(t => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('');
  const optional = '<span class="alt-opt">(optional)</span>';
  const step = (id, k) => `<label class="alt-pick" for="${id}"><span data-step-q="${k}"></span><input id="${id}" class="alt-field" type="text" maxlength="400"></label>`;
  return `
      <section class="alt-focus alt-focus--row" id="achvStart" aria-labelledby="achvInvite"><div><p class="alt-eyebrow">Worth adding</p>
        <h2 class="alt-subheading" id="achvInvite"></h2></div>
        <button type="button" id="achvAddBtn" class="alt-action alt-action--main">Add to your story</button></section>
      <form id="achvForm" class="alt-fields alt-add__body hidden" novalidate aria-labelledby="achvFormHead">
        <h2 class="alt-subheading" id="achvFormHead">Add to your story</h2>
        <div class="alt-fields__row">
          <label class="alt-pick" for="achvTitle"><span>What was it?</span>
            <input id="achvTitle" class="alt-field" type="text" maxlength="120"></label>
          <label class="alt-pick" for="achvType"><span>What kind?</span>
            <span class="alt-pick__box"><select id="achvType" class="alt-field">${typeOptions}</select></span></label>
        </div>
        <p class="alt-meta">Paid work, looking after family and things you taught yourself all count. <span id="achvTypeHint" class="hidden"></span></p>
        ${step('achvSituation', 's')}
        ${step('achvWhatIDid', 'd')}
        ${step('achvWhatItTaught', 't')}
        <details class="alt-more alt-more--small" data-achv-eg><summary>See an example</summary><div class="alt-more__body"><ol class="alt-points">
          <li data-step-eg="s"></li><li data-step-eg="d"></li><li data-step-eg="t"></li></ol></div></details>
        <div id="achvFields"></div>
        <details class="alt-more alt-more--small" data-achv-more><summary>Add where, when or a description</summary><div class="alt-more__body"><div class="alt-fields">
          <div class="alt-fields__row">
            <label class="alt-pick" for="achvOrg"><span>Organisation</span><input id="achvOrg" class="alt-field" type="text" maxlength="80"></label>
            <label class="alt-pick" for="achvLevel"><span>Level or result</span><input id="achvLevel" class="alt-field" type="text" maxlength="60"></label>
            <label class="alt-pick" for="achvDate"><span>When</span><input id="achvDate" class="alt-field" type="text" maxlength="30"></label>
          </div>
          <label class="alt-pick" for="achvDesc"><span>Short description ${optional}</span>
            <textarea id="achvDesc" class="alt-field" rows="2" maxlength="500"></textarea></label>
          <p class="alt-meta"><span id="achvDescCount" class="hidden" aria-live="polite"></span> <span id="achvDescCountNote" class="hidden">US applications cap this at 150 characters. Worth practising the short version.</span></p>
        </div></div></details>
        <p id="achvFormError" class="alt-error hidden" role="alert">Give it a name first.</p>
        <div class="alt-answers">
          <button type="submit" class="alt-action" id="achvSaveBtn">Save to your story</button>
          <button type="button" class="alt-link alt-link--tap" id="achvCancelBtn">Cancel</button>
        </div>
      </form>
      <div id="achvList"></div>`;
}

// Compose the three steps (plus any legacy "why it mattered" text) into ONE
// readable synthesis block — the personal-statement raw material, not a
// labelled form dump. Sentences flow: situation → what you did → what it
// showed.
function storySynthesis(a) {
  const dot = t => (/[.!?…”"]$/.test(t.trim()) ? t.trim() : t.trim() + '.');
  return [a.situation, a.whatIDid, a.whatItTaught, a.whyItMattered]
    .filter(v => v && v.trim())
    .map(dot)
    .join(' ');
}

// The three answers as labelled lines — the form's own steps. Only filled
// parts render; never an empty label. Legacy "why it mattered" text joins the
// last line.
function storyParts(a) {
  return [
    ['The situation',  a.situation],
    ['What you did',   a.whatIDid],
    ['What it showed', [a.whatItTaught, a.whyItMattered].filter(v => v && v.trim()).join(' ')],
  ].map(([l, v]) => [l, (v ?? '').trim()]);
}
function storyScaffoldHtml(a) {
  const lines = storyParts(a).filter(([, v]) => v);
  return lines.length ? `<dl class="alt-facts-list">${lines.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '';
}

// One entry: its name, and how much of it is told. opts.readOnly renders the
// SAME entry as a reference, with no Edit or Delete: the statement cites
// entries, it doesn't manage them. One renderer, two placements.
function storyCardHtml(a, opts = {}) {
  const meta = [achievementTypeLabel(a.type), a.organisation, a.level, a.date].filter(Boolean).join(' · ');
  const told = storyParts(a).map(([, v]) => !!v), n = told.filter(Boolean).length, readOnly = !!opts.readOnly;
  return `
    <details class="alt-more alt-entry" data-achv-id="${esc(a.id)}">
      <summary><span class="alt-entry__what"><span class="alt-row__title">${esc(a.title)}</span><span class="alt-meta">${esc(meta)}</span></span>
        ${readOnly ? '' : `<span class="alt-parts" aria-hidden="true">${told.map(t => `<span${t ? ' class="is-done"' : ''}></span>`).join('')}</span><span class="alt-sr">${n} of 3 parts told</span>`}</summary>
      <div class="alt-more__body">
        ${storyScaffoldHtml(a)}
        ${a.description ? `<p class="alt-text">${esc(a.description)}</p>` : ''}
        ${readOnly ? '' : `<div class="alt-row__acts">
          <button type="button" class="alt-link alt-link--tap" data-achv-edit="${esc(a.id)}" aria-label="Edit ${esc(a.title)}">${n < 3 ? 'Tell the rest' : 'Edit'}</button>
          <button type="button" class="alt-link alt-link--tap" data-achv-del="${esc(a.id)}">Delete<span class="alt-sr"> ${esc(a.title)}</span></button>
        </div>`}
      </div>
    </details>`;
}

// The same counsel as storyCounsel(), in one short line for the page.
function storyLine(entries, yrs, savedCount) {
  if (entries.filter(entryHasReflection).length >= 3) return 'Enough reflection here to draw on for a statement.';
  const lead = entries.length ? '' : savedCount ? `Nothing yet for your ${savedCount === 1 ? 'saved course' : `${savedCount} saved courses`}. ` : 'Nothing yet. ';
  if (yrs == null) return `${lead}A project, a competition or work all count.`;
  if (yrs >= 2) return `${lead}There’s time to build something.`;
  if (yrs === 1) return `${lead}There’s still time to finish one project.`;
  return `${lead}Tell the strongest version of what you have.`;
}

// What a thin story is worth doing about, given how far off applying is.
// One wording, shared by the pinned-field counsel and the shortlist-driven
// gap counsel, so the two can never drift. States what is worth doing —
// never a quota, a score, or a claim about what universities want.
function storyGapTail(yrs) {
  if (yrs == null) return 'a project, a competition, or documented work all count as real evidence.';
  if (yrs >= 2)   return 'there’s time to build something, and documented tinkering counts as real evidence.';
  if (yrs === 1)  return 'there’s still time for one project you actually finish, which is worth more than a list.';
  return 'focus on telling the strongest version of what you already have.';
}

// The counsel WORDING alone — shared by the story view and the printable
// Counselor Summary so the two can never drift apart.
//
// opts.savedCount: how many shortlisted courses sit in this field. When the
// student has saved courses here, the gap is anchored in their OWN shortlist
// rather than in a pinned field — which is what makes the counsel reach a
// student who saved four Computer Science courses and pinned nothing.
function storyCounsel(label, entries, yrs, opts = {}) {
  const reflective = entries.filter(entryHasReflection).length;
  const strong = reflective >= 3;
  const saved  = opts.savedCount ?? 0;
  let text, tone;
  if (strong) {
    text = `A solid ${label} story — the reflections here are personal-statement raw material.`;
    tone = 'strong';
  } else if (saved > 0) {
    tone = 'thin';
    const courses = `${saved} ${label} ${saved === 1 ? 'course' : 'courses'}`;
    const lead = entries.length === 0
      ? `You've saved ${courses} and have nothing in your story for it yet`
      : `You've saved ${courses} and your story for it is still light`;
    text = `${lead} — ${storyGapTail(yrs)}`;
  } else {
    tone = 'thin';
    const none = entries.length === 0;
    if (yrs == null) {
      text = `Building a ${label} story takes time — a project, a competition, or documented work all count as real evidence.`;
    } else if (yrs >= 2) {
      text = none
        ? `Nothing in your ${label} story yet — you have time. A project, a competition, or even documented tinkering builds real evidence.`
        : `Your ${label} story is still light — you have time. A project, a competition, or even documented tinkering builds real evidence.`;
    } else if (yrs === 1) {
      text = `Your ${label} story has room to grow — one focused project or role is worth more than many small additions.`;
    } else { // yrs === 0 — the application year
      text = `Focus on telling the strongest version of what you already have; your reflections are the raw material.`;
    }
  }
  return { text, tone };
}

// Fields the student's SAVED COURSES point at: category id → how many saved
// courses sit in it. A second signal alongside pinned fields — a shortlist is
// an expression of interest whether or not a field was ever pinned.
function shortlistFieldCounts() {
  if (typeof AltioraState === 'undefined' || typeof courses === 'undefined') return new Map();
  const counts = new Map();
  savedCourses()
    .filter(c => CATEGORY_LABEL_MAP[c.category])
    .forEach(c => counts.set(c.category, (counts.get(c.category) ?? 0) + 1));
  return counts;
}

// One field's story: how much there is, one line of year-aware counsel, then the entries.
function storyGroupHtml(bucket, showCounsel) {
  const n = bucket.entries.length;
  const line = showCounsel ? storyLine(bucket.entries, studentYears(), bucket.savedCount ?? 0) : bucket.inactive ? 'You no longer follow this field.' : '';
  return `
    <section class="alt-part" data-story-field="${esc(bucket.key)}"><h2 class="alt-subheading">${esc(bucket.label)}${n ? ` <span class="alt-opt">(${n})</span>` : ''}</h2>
      ${line ? `<p class="alt-text">${esc(line)}</p>` : ''}
      ${n ? `<div class="alt-folds">${bucket.entries.map(a => storyCardHtml(a)).join('')}</div>` : ''}
    </section>`;
}

// An invitation, never a requirement — one line offering a kind of story the
// student may not have thought to record. Deliberately phrased as "that
// counts", not "you need this": nothing here is asked for by any university.
const STORY_INVITATIONS = {
  cs:           ['Built something that broke and you fixed it? That’s a story.',
                 'Taught yourself something no class covered? That counts.'],
  engineering:  ['Built something that broke and you fixed it? That’s a story.',
                 'Taken something apart to see how it worked? That counts.'],
  mathematics:  ['Chased a problem past the point it was set? That’s a story.',
                 'Found a proof or a pattern that surprised you? That counts.'],
  sciences:     ['Run an experiment that didn’t work? That’s a story.',
                 'Read past the syllabus on something that caught you? That counts.'],
  medicine:     ['Spent time somewhere people were being cared for? That’s a story.',
                 'Changed your mind about what the work actually involves? That counts.'],
  law:          ['Read something that changed your mind? That counts.',
                 'Argued a side you didn’t agree with? That’s a story.'],
  psychology:   ['Read something that changed your mind? That counts.',
                 'Noticed something about how people behave and dug into it? That’s a story.'],
  economics:    ['Followed a story in the news until you understood it? That counts.',
                 'Made a case with numbers behind it? That’s a story.'],
  business:     ['Sold, organised, or ran something for real? That’s a story.',
                 'Persuaded people to back an idea of yours? That counts.'],
  architecture: ['Drawn, modelled, or built a space of your own? That’s a story.',
                 'Looked hard at a building and worked out why it works? That counts.'],
};

// One invitation for one field, rotating as the story grows so the same line
// doesn't sit there forever. Deterministic: same state → same line.
function storyInvitation(fieldIds, entryCount) {
  const withLines = fieldIds.filter(f => STORY_INVITATIONS[f]);
  if (!withLines.length) return '';
  const field = withLines[entryCount % withLines.length];
  const lines = STORY_INVITATIONS[field];
  return lines[Math.floor(entryCount / withLines.length) % lines.length];
}

// Direct projection of state → DOM: the story bank, grouped by field. Cheap
// no-op when the section isn't on screen; safe on every state change.
function renderAchievementsList() {
  const list = $('achvList');
  if (!list) return;

  const items  = AltioraState.getAchievements();
  const pinned = activeCandidateFields();
  // The shortlist is the second field signal: saving four Computer Science
  // courses says as much about direction as pinning the field does.
  const savedCounts = shortlistFieldCounts();
  const shortlistOnly = [...savedCounts.keys()]
    .filter(f => !pinned.includes(f))
    .sort((a, b) => savedCounts.get(b) - savedCounts.get(a)
      || CATEGORY_LABEL_MAP[a].localeCompare(CATEGORY_LABEL_MAP[b]));
  const fields = [...pinned, ...shortlistOnly];

  // The page opens with a question, not a description.
  const invite = $('achvInvite');
  if (invite) invite.textContent = storyInvitation(fields, items.length) || 'What have you done outside class that you’d tell someone about?';

  // Field buckets in priority order: pinned fields first (with counsel, even
  // when empty — that's the whole point for early years), then fields the
  // shortlist points at, then any field that is tagged but no longer pinned
  // (shown greyed, tag preserved), then the untagged "General" bucket last.
  // A field that is BOTH pinned and shortlisted appears once, with its saved
  // count folded into that single counsel line.
  const buckets = fields.map(f => ({
    key: f, label: CATEGORY_LABEL_MAP[f], inactive: false,
    fromShortlist: !pinned.includes(f),
    savedCount: savedCounts.get(f) ?? 0,
    entries: items.filter(a => (a.fields || []).includes(f)),
  }));

  const taggedIds = new Set(items.flatMap(a => a.fields || []));
  [...taggedIds]
    .filter(f => !fields.includes(f) && CATEGORY_LABEL_MAP[f])
    .sort((a, b) => CATEGORY_LABEL_MAP[a].localeCompare(CATEGORY_LABEL_MAP[b]))
    .forEach(f => buckets.push({
      key: f, label: CATEGORY_LABEL_MAP[f], inactive: true, savedCount: 0,
      entries: items.filter(a => (a.fields || []).includes(f)),
    }));

  const general = items.filter(a => !(a.fields || []).length);

  const groupsHtml =
    buckets.map(b => storyGroupHtml(b, !b.inactive)).join('') +
    (general.length
      ? storyGroupHtml({ key: '__general', label: 'General', inactive: false, entries: general }, false)
      : '');

  // An entry that is open stays open when the list is drawn again.
  const open = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.achvId));
  list.innerHTML = groupsHtml + (fields.length ? `<div class="alt-meta alt-basis">${adviceLabelHtml()}</div>` : '');
  list.querySelectorAll('details[data-achv-id]').forEach(d => { d.open = open.has(d.dataset.achvId); });
}

// Build the field tag picker for the form. Options = the pinned fields, plus
// any field already on the entry that is no longer pinned (marked inactive)
// so an edit can see and keep it. Selecting none = a General entry.
function renderAchievementFieldPicker(selected) {
  const wrap = $('achvFields');
  if (!wrap) return;
  const sel = Array.isArray(selected) ? selected : [];
  const pinned = activeCandidateFields();
  const extra = sel.filter(f => !pinned.includes(f) && CATEGORY_LABEL_MAP[f]);
  const opts = [...pinned, ...extra];
  if (!opts.length) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = `<fieldset class="alt-ticks"><legend class="alt-row__title">Which subject does it fit? <span class="alt-opt">(optional)</span></legend><div class="alt-chips">${opts.map(f =>
    `<button type="button" class="alt-chip" data-achv-field="${esc(f)}" aria-pressed="${sel.includes(f)}">${esc(CATEGORY_LABEL_MAP[f])}</button>`).join('')}</div></fieldset>`;
}

function openAchievementForm(entry) {
  const form = $('achvForm');
  if (!form) return;
  form.classList.remove('hidden');
  $('achvFormError')?.classList.add('hidden');
  form.dataset.editing = entry?.id || '';
  $('achvType').value  = entry?.type || (AltioraState.ACHIEVEMENT_TYPES[0]?.id ?? 'award');
  $('achvTitle').value = entry?.title || '';
  $('achvOrg').value   = entry?.organisation || '';
  $('achvLevel').value = entry?.level || '';
  $('achvDate').value  = entry?.date || '';
  $('achvDesc').value  = entry?.description || '';
  $('achvSituation').value    = entry?.situation || '';
  $('achvWhatIDid').value     = entry?.whatIDid || '';
  $('achvWhatItTaught').value = entry?.whatItTaught || '';
  updateStoryStepExamples();
  renderAchievementFieldPicker(entry?.fields || []);
  $('achvSaveBtn').textContent = entry ? 'Save changes' : 'Save to your story';
  $('achvFormHead').textContent = entry ? 'Edit this entry' : 'Add to your story';
  form.querySelector('[data-achv-more]').open = !!(entry && (entry.organisation || entry.level || entry.date || entry.description));
  $('achvStart')?.classList.add('hidden');
  form.scrollIntoView({ behavior: scrollMotion(), block: 'nearest' });
  syncDescCharTarget();
  $('achvTitle').focus();
}

function closeAchievementForm() {
  const form = $('achvForm');
  if (!form) return;
  const back = form.dataset.editing;
  form.classList.add('hidden');
  form.dataset.editing = '';
  $('achvStart')?.classList.remove('hidden');
  (back ? document.querySelector(`#achvList [data-achv-id="${CSS.escape(back)}"] > summary`) : $('achvAddBtn'))?.focus();
}

function submitAchievementForm() {
  const form = $('achvForm');
  if (!form) return;
  const fields = {
    type:          $('achvType').value,
    title:         $('achvTitle').value,
    organisation:  $('achvOrg').value,
    level:         $('achvLevel').value,
    date:          $('achvDate').value,
    description:   $('achvDesc').value,
    situation:     $('achvSituation').value,
    whatIDid:      $('achvWhatIDid').value,
    whatItTaught:  $('achvWhatItTaught').value,
    // whyItMattered is deliberately NOT sent: legacy text on an entry
    // survives an edit untouched (partial merge), and new entries default
    // it to '' in state.js — nothing destroyed, no fourth box to fill.
    fields: [...document.querySelectorAll('#achvFields [aria-pressed="true"]')].map(b => b.dataset.achvField),
  };
  const editingId = form.dataset.editing;
  const ok = editingId
    ? AltioraState.updateAchievement(editingId, fields)
    : AltioraState.addAchievement(fields) !== null;
  if (!ok) {
    $('achvFormError')?.classList.remove('hidden');
    $('achvTitle').focus();
    return;
  }
  closeAchievementForm();   // list re-renders via the state subscription
}

// Two-step delete: first click arms the button ("Sure?"), second click
// within 3s deletes. No blocking confirm dialog, no accidental loss.
let _achvDeleteArmTimer = null;
function handleAchievementDelete(btn) {
  if (btn.dataset.armed === '1') {
    clearTimeout(_achvDeleteArmTimer);
    AltioraState.removeAchievement(btn.dataset.achvDel);
    return;
  }
  document.querySelectorAll('[data-achv-del][data-armed]').forEach(b => {
    delete b.dataset.armed; b.textContent = 'Delete';
  });
  btn.dataset.armed = '1';
  btn.textContent = 'Sure?';
  clearTimeout(_achvDeleteArmTimer);
  _achvDeleteArmTimer = setTimeout(() => {
    if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Delete'; }
  }, 3000);
}

// Delegated wiring — survives every innerHTML re-render of the panel.
function wireAchievementsEvents() {
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t.closest) return;
    // "Open your story" from anywhere (Applying card, home card, quick access).
    if (t.closest('[data-open-story]')) { switchMode('story'); return; }
    // Printable Counselor Summary: open it, then print from within it.
    if (t.closest('[data-open-summary]')) { switchMode('summary'); return; }
    if (t.closest('[data-do-print]'))     { window.print(); return; }
    if (t.closest('#achvAddBtn'))    { openAchievementForm(null); return; }
    if (t.closest('#achvCancelBtn')) { closeAchievementForm(); return; }
    // Field tag chips in the form toggle in place (no form submit).
    const chip = t.closest('[data-achv-field]');
    if (chip) {
      const on = chip.getAttribute('aria-pressed') !== 'true';
      chip.setAttribute('aria-pressed', String(on));
      return;
    }
    const editBtn = t.closest('[data-achv-edit]');
    if (editBtn) {
      const entry = AltioraState.getAchievements().find(a => a.id === editBtn.dataset.achvEdit);
      if (entry) openAchievementForm(entry);
      return;
    }
    const delBtn = t.closest('[data-achv-del]');
    if (delBtn) handleAchievementDelete(delBtn);
  });
  document.addEventListener('submit', (e) => {
    if (e.target?.id === 'achvForm') {
      e.preventDefault();
      submitAchievementForm();
    }
  });
  // Live 150-character target on the description — document-delegated like
  // the rest of the form, so it survives any re-render.
  document.addEventListener('input', (e) => {
    if (e.target?.id === 'achvDesc') syncDescCharTarget();
  });
  // The step examples follow the chosen entry type (rotating relatable
  // placeholders); delegated so form re-renders can't orphan it.
  document.addEventListener('change', (e) => {
    if (e.target?.id === 'achvType') updateStoryStepExamples();
  });
}

/* ─── Story bank surfacing: dedicated panel + workspace-home card ─── */

// The cross-stage Story Bank panel — the single host of the story form/list
// (reachable from the Applying view and the workspace home).
function renderStoryPanel() {
  const panel = $('panel-story');
  if (!panel) return;
  panel.innerHTML = `
    <div class="alt-page alt-wide alt-plan" data-story>
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">Your story</h1></header>
      ${achievementsSectionHtml()}
      ${statementSectionHtml()}
      <div class="alt-folds"><details class="alt-more"><summary>Keep a copy of your plan</summary><div class="alt-more__body">
        <p class="alt-text">Your whole plan is saved only in this browser. A file keeps a copy, or moves it to another device. Nothing is uploaded.</p>
        <div class="alt-answers">
          <button type="button" class="alt-action alt-action--quiet" data-plan-save>Save my plan to a file</button>
          <button type="button" class="alt-link alt-link--tap" data-plan-restore>Restore my plan from a file</button>
        </div></div></details></div>
      <button type="button" class="alt-action alt-action--quiet" data-iv-open>Practise interview questions</button>
    </div>`;
  renderAchievementsList();
  renderStatementRefs();
  syncStatementCounters();
  syncStatementChrome();
}

/* ═══════════════════════════════════════════════════════════════
 * UCAS STATEMENT DRAFTING — assemble from your own material.
 * Three editors, one per official UCAS question, official wording
 * verbatim. The student's story-bank entries sit beside each question
 * as read-only references. Drafting here is scaffolding: the finished
 * statement is submitted on UCAS, not here.
 *
 * HARD RULE: prompting is QUESTIONS ONLY. No example sentences, no
 * sentence starters, no model paragraphs, no claims about what strong
 * statements do or what admissions tutors want.
 * ═══════════════════════════════════════════════════════════════ */

// Format transcribed by the maintainer from the official UCAS guidance,
// read directly on 2026-08-15 (ucas.com is unfetchable from this build
// environment, so this constant is the recorded source of truth).
// UCAS also states: the three answers are reviewed as ONE statement,
// there is no "wrong" place for a piece of evidence, and answers should
// not repeat each other — reflected in the prompting questions below.
const UCAS_STATEMENT = {
  source: 'https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/how-to-write-your-personal-statement-for-2026-entry-onwards',
  checkedDate: '2026-08-15',
  totalLimit: 4000,    // characters ACROSS all three answers, incl. spaces + line breaks
  perAnswerMin: 350,   // character minimum PER answer
  // Official question wording, verbatim. Question text does NOT count
  // toward the limit.
  questions: [
    { id: 'q1', text: 'Why do you want to study this course or subject?' },
    { id: 'q2', text: 'How have your qualifications and studies helped you to prepare for this course or subject?' },
    { id: 'q3', text: 'What else have you done to prepare outside of education, and why are these experiences useful?' },
  ],
};

// Altiora's own prompting — questions only, pointing the student back at
// their material, never at a formula.
const STATEMENT_PROMPTS = {
  q1: 'Which of your entries shows why this subject, and not a neighbouring one?',
  q2: 'Where did your studies go beyond what was asked of you — and what pulled you there?',
  q3: 'What did you do that nobody required — and what does it show? UCAS reads all three answers as one statement: does each experience appear only once?',
};

// Which story entries sit beside which question, by entry TYPE (Q2/Q3)
// or by the student's pinned fields (Q1). References, not rules — the
// full story bank is always right above.
const STATEMENT_Q2_TYPES = new Set(['certificate', 'award', 'competition', 'project', 'selftaught']);
const STATEMENT_Q3_TYPES = new Set(['leadership', 'volunteering', 'work', 'activity', 'caring', 'sport', 'arts', 'club', 'other']);

function statementRefsFor(qid) {
  const items = AltioraState.getAchievements();
  if (qid === 'q1') {
    const pinned = activeCandidateFields();
    return items.filter(a => (a.fields || []).some(f => pinned.includes(f)));
  }
  if (qid === 'q2') return items.filter(a => STATEMENT_Q2_TYPES.has(a.type));
  return items.filter(a => STATEMENT_Q3_TYPES.has(a.type));
}

// Visibility: the drafting surface is a UCAS artefact, so it exists only
// for UK A-Level students, and only near application (yearsUntilApplication
// <= 1). Earlier UK years get one plain line; other systems get nothing.
// True when the shortlist is non-empty and holds not a single UK course —
// the one case that hides the statement surface. The UCAS statement is a
// DESTINATION artefact: it follows where the student is applying, not which
// qualification they hold. An empty shortlist keeps the surface visible
// (deliberate: it must not flicker in and out as courses are saved and
// removed); country comes from course.country, the same field every other
// country filter reads.
function shortlistExcludesUK() {
  if (typeof courses === 'undefined') return false;
  const saved = savedCourses();
  return saved.length > 0 && !saved.some(c => c.country === 'UK');
}

// US twin of shortlistExcludesUK, same style, same course.country field:
// true when at least one saved course is a US course. Drives US-destination
// conveniences (the 150-character description target) the way its sibling
// drives the UCAS statement gate.
function shortlistIncludesUS() {
  if (typeof courses === 'undefined') return false;
  return savedCourses().some(c => c.country === 'US');
}

function statementDraftingState() {
  if (shortlistExcludesUK()) return 'hidden';
  const yrs = studentYears();
  return (yrs != null && yrs <= 1) ? 'active' : 'locked';
}

// The inputs the section's SHAPE depends on. When these change the section
// re-renders; a mere draft keystroke (which also commits state) must not —
// re-rendering mid-typing would destroy the textarea's focus and cursor.
function statementShapeSig() {
  return `${shortlistExcludesUK() ? 'noUK' : 'uk'}|${studentYears()}`;
}

function fmtChars(n) { return n.toLocaleString('en-GB'); }

function statementSectionHtml() {
  const mode = statementDraftingState();
  if (mode === 'hidden') return '';
  if (mode === 'locked') {
    // Two locked states, two truths: a KNOWN early year genuinely is early;
    // an UNSET year is us not knowing — saying "too early" there would be a
    // confident claim built on absent data.
    return `
    <section class="alt-part" data-stmt data-stmt-sig="${esc(statementShapeSig())}" aria-labelledby="stmtHead"><h2 class="alt-subheading" id="stmtHead" tabindex="-1">Your statement</h2>
      ${studentYears() == null
        ? '<p class="alt-text"><button type="button" class="alt-link alt-link--tap" data-stmt-open-profile>Set your year</button> to start drafting.</p>'
        : '<p class="alt-text">Drafting opens closer to application.</p>'}
    </section>`;
  }
  const drafts = AltioraState.getStatementDrafts();
  // The first answer that still needs words is open; the rest are one line each.
  const at = Math.max(0, UCAS_STATEMENT.questions.findIndex(q => (drafts[q.id] ?? '').length < UCAS_STATEMENT.perAnswerMin));
  const qs = UCAS_STATEMENT.questions.map((q, i) => `
    <details class="alt-more" data-stmt-q="${q.id}"${i === at ? ' open' : ''}>
      <summary><span class="alt-entry__what"><span class="alt-row__title">${i + 1}. ${esc(q.text)}</span><span class="alt-meta" data-stmt-count="${q.id}"></span></span></summary>
      <div class="alt-more__body alt-draft">
        <div class="alt-draft__write"><p class="alt-text">${esc(STATEMENT_PROMPTS[q.id])}</p>
          <textarea class="alt-field" data-stmt-input="${q.id}" aria-label="Your answer to: ${esc(q.text)}" spellcheck="true">${esc(drafts[q.id] ?? '')}</textarea>
          <button type="button" class="alt-link alt-link--tap" data-stmt-copy="${q.id}">Copy as plain text</button></div>
        <aside class="alt-draft__from" aria-label="From your story, for question ${i + 1}"><p class="alt-row__title">From your story</p>
          <div data-stmt-refs="${q.id}"></div></aside>
      </div>
    </details>`).join('');

  return `
    <section class="alt-part" data-stmt data-stmt-sig="${esc(statementShapeSig())}" aria-labelledby="stmtHead"><h2 class="alt-subheading" id="stmtHead" tabindex="-1">Your statement</h2>
      <div class="alt-load"><span class="alt-parts alt-parts--wide" aria-hidden="true">${UCAS_STATEMENT.questions.map(q => `<span data-stmt-bar="${q.id}"></span>`).join('')}</span>
        <p class="alt-meta" data-stmt-total aria-live="polite"></p></div>
      <div data-stmt-empty class="hidden"></div>
      <div class="alt-folds">${qs}
        <details class="alt-more" data-stmt-rules><summary>What UCAS asks for</summary><div class="alt-more__body">
          <p class="alt-text">Three answers, read as one statement: 4,000 characters in all, at least 350 each.</p>
          <p class="reqs__meta" data-record-trust="ucas-statement"><span class="reqs__item-label">Format</span>${AltioraTrustUI.lastCheckedHtml(UCAS_STATEMENT.checkedDate)}<span class="reqs__sources">${AltioraTrustUI.sourceLinkHtml({ url: UCAS_STATEMENT.source, label: 'UCAS: how to write your personal statement' }, { short: true })}</span></p>
          <div class="alt-meta">${adviceLabelHtml()}</div></div></details></div>
      <div class="alt-answers">
        <button type="button" class="alt-action alt-action--quiet" data-stmt-review>Review my statement</button>
        <button type="button" class="alt-link alt-link--tap" data-stmt-print>Print for a teacher or parent</button>
      </div>
      <section class="alt-review hidden" data-stmt-review-out aria-label="Review of your statement" aria-live="polite"></section>
      <p class="alt-meta alt-draft__note">Your drafts stay on this device. UCAS is where you send it.</p>
    </section>`;
}

/* ─── Review my statement ─────────────────────────────────────
 * Facts about the draft, computed by statement-review.js only when the
 * student presses the button (never live while typing). No grades, no
 * suggestions, no good/bad styling. Nothing leaves the browser.
 * ───────────────────────────────────────────────────────────── */
function renderStatementReview() {
  const out = document.querySelector('[data-stmt-review-out]');
  if (!out || typeof AltioraStatementReview === 'undefined') return;
  const vals = statementLiveValues();
  // Every saved story entry, whether or not it shows in a question's rail.
  const entries = AltioraState.getAchievements().map(a => ({ id: a.id, title: a.title }));
  const result = AltioraStatementReview.review({
    answers: UCAS_STATEMENT.questions.map(q => vals[q.id] ?? ''),
    entries,
    totalLimit: UCAS_STATEMENT.totalLimit, perAnswerMin: UCAS_STATEMENT.perAnswerMin,
  });
  const lines = AltioraStatementReview.reviewLines(result, UCAS_STATEMENT.totalLimit, UCAS_STATEMENT.perAnswerMin);
  const block = (head, items) => `<div data-review-check><h4 class="alt-row__title" data-review-head>${esc(head)}</h4><ul class="alt-points">${items.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`;
  out.innerHTML = `
        <h3 class="alt-subheading">Review of your statement</h3>
        <p class="alt-meta">Your draft as it was when you pressed Review.</p>
        <div class="alt-review__grid">${block('Length of each answer', lines.length)}
        ${block('The same experience in more than one answer', lines.sharedEntries)}
        ${block('Repeated wording', lines.repeatedWording)}
        ${block('Story entries you haven’t used', lines.unused)}</div>`;
  out.classList.remove('hidden');
  logEvent('statement_review', {});
}

/* ─── Print for a teacher or parent ───────────────────────────
 * A print-only sheet: each UCAS question with the prompt shown under it,
 * the draft verbatim (or "Not written yet."), a wide right margin and
 * space for comments, and the date. No app chrome, no review results.
 * Printed with the browser's own dialog; the sheet is removed afterwards.
 * ───────────────────────────────────────────────────────────── */
function buildStatementPrintSheet(now = new Date()) {
  document.getElementById('stmtPrintSheet')?.remove();
  const vals = statementLiveValues();
  const sheet = document.createElement('div');
  sheet.id = 'stmtPrintSheet';
  sheet.className = 'stmt-print';
  sheet.innerHTML = `
    <p class="stmt-print__date">Printed ${esc(now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
    ${UCAS_STATEMENT.questions.map((q, i) => {
      const draft = vals[q.id] ?? '';
      return `
    <section class="stmt-print__q">
      <h2 class="stmt-print__question">${i + 1} · ${esc(q.text)}</h2>
      <p class="stmt-print__prompt">${esc(STATEMENT_PROMPTS[q.id])}</p>
      <div class="stmt-print__answer${draft.trim() ? '' : ' stmt-print__answer--empty'}">${draft.trim() ? esc(draft) : 'Not written yet.'}</div>
      <div class="stmt-print__space" aria-hidden="true"></div>
    </section>`;
    }).join('')}`;
  document.body.appendChild(sheet);
  document.body.classList.add('print-statement');
  return sheet;
}
function clearStatementPrintSheet() {
  document.getElementById('stmtPrintSheet')?.remove();
  document.body.classList.remove('print-statement');
}
function printStatementSheet() {
  buildStatementPrintSheet();
  window.addEventListener('afterprint', clearStatementPrintSheet, { once: true });
  window.print();
}

// Read the LIVE textarea values (they lead the state by a debounce tick).
function statementLiveValues() {
  const out = {};
  UCAS_STATEMENT.questions.forEach(q => {
    const ta = document.querySelector(`[data-stmt-input="${q.id}"]`);
    out[q.id] = ta ? ta.value : (AltioraState.getStatementDrafts()[q.id] ?? '');
  });
  return out;
}

// How much is written: plain counts, and one bar per answer that fills as it reaches the UCAS minimum.
function syncStatementCounters() {
  const totalEl = document.querySelector('[data-stmt-total]');
  if (!totalEl) return;
  const vals = statementLiveValues(), min = UCAS_STATEMENT.perAnswerMin, limit = UCAS_STATEMENT.totalLimit;
  let total = 0;
  UCAS_STATEMENT.questions.forEach(q => {
    const n = vals[q.id].length;      // .length counts spaces and line breaks
    total += n;
    document.querySelector(`[data-stmt-bar="${q.id}"]`)?.style.setProperty('--w', `${Math.min(100, Math.round((100 * n) / min))}%`);
    const el = document.querySelector(`[data-stmt-count="${q.id}"]`);
    if (el) el.textContent = n < min ? `${min - n} characters to go` : `${fmtChars(n)} characters`;
  });
  totalEl.textContent = `${fmtChars(total)} of ${fmtChars(limit)} characters${total > limit ? `: ${fmtChars(total - limit)} over the limit` : ''}`;
  totalEl.classList.toggle('alt-over', total > limit);
}

// The read-only reference rail beside each question. Re-rendered on every
// state change (entries and pinned fields move); textareas are never
// touched here, so typing focus survives.
function renderStatementRefs() {
  if (statementDraftingState() !== 'active') return;
  const haveEntries = AltioraState.getAchievements().length > 0;
  const havePins    = activeCandidateFields().length > 0;
  // ZERO entries: one section-level line instead of three identical empty
  // rails. The rails (and their matching rules) are untouched — they simply
  // don't render until there is at least one entry to place.
  const section = document.querySelector('[data-stmt]');
  const emptySlot = section?.querySelector('[data-stmt-empty]');
  section?.classList.toggle('alt-no-entries', !haveEntries);
  if (emptySlot) {
    // Section-level notes, shown ONCE rather than repeated per question:
    // zero entries, or (with entries) zero pinned fields. Q1 matches by
    // pinned field, so "pin your fields" is genuinely different information
    // from "nothing fits" — but it belongs at the top, not in every rail.
    emptySlot.classList.toggle('hidden', haveEntries && havePins);
    emptySlot.innerHTML = !haveEntries ? '<p class="alt-meta">What you add to your story appears beside the question it fits.</p>'
      : !havePins ? '<p class="alt-meta">Choose your fields to see your entries here. <button type="button" class="alt-link alt-link--tap" data-stmt-open-fields>Open My fields</button></p>' : '';
  }
  if (!haveEntries) return;
  UCAS_STATEMENT.questions.forEach(q => {
    const host = document.querySelector(`[data-stmt-refs="${q.id}"]`);
    if (!host) return;
    const refs = statementRefsFor(q.id);
    if (refs.length) {
      // Preserve per-card expansion across the rail-only re-renders that
      // every state commit (e.g. a draft autosave) triggers.
      const openIds = new Set([...host.querySelectorAll('details[open]')].map(d => d.dataset.achvId));
      host.innerHTML = refs.map(a => storyCardHtml(a, { readOnly: true })).join('');
      openIds.forEach(id => {
        const d = host.querySelector(`details[data-achv-id="${CSS.escape(id)}"]`);
        if (d) d.open = true;
      });
      return;
    }
    // One empty state for every question: adaptive rails, consistent voice.
    // (The no-pins case renders once at the section top, never per rail.)
    host.innerHTML = '<p class="alt-meta">Nothing fits this question yet.</p><button type="button" class="alt-link alt-link--tap" data-stmt-add-entry>Add an entry</button>';
  });
}

// Shape changes (system/year) rebuild the section; everything else only
// refreshes the reference rails. Subscribed once at init.
function syncStatementSurface() {
  const panel = $('panel-story');
  if (!panel || !panel.querySelector('[data-story]')) return;
  const section = panel.querySelector('[data-stmt]');
  const sig = statementShapeSig();
  if ((section?.dataset.stmtSig ?? null) !== (statementDraftingState() === 'hidden' ? null : sig)) {
    renderStoryPanel();
    return;
  }
  renderStatementRefs();
}

// Auto-grow: the textarea tracks its content from ~6 lines up to 60vh,
// then scrolls. Presentation only — the value and autosave are untouched.
function autosizeStatementTextarea(ta) {
  if (!ta.offsetParent) return;                  // in a closed question: sized when it opens
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * 0.6)) + 'px';
}

// "Copy as plain text" is dimmed and inert while its box is empty; space is
// reserved (the disabled button keeps its footprint), so no layout shift.
function syncStatementCopyButtons() {
  UCAS_STATEMENT.questions.forEach(q => {
    const ta  = document.querySelector(`[data-stmt-input="${q.id}"]`);
    const btn = document.querySelector(`[data-stmt-copy="${q.id}"]`);
    if (ta && btn) btn.disabled = ta.value.length === 0;
  });
}

// Run after every (re)build of the section: size every box to its restored
// draft and set the copy buttons' live/dimmed state.
function syncStatementChrome() {
  document.querySelectorAll('[data-stmt-input]').forEach(autosizeStatementTextarea);
  syncStatementCopyButtons();
}

let _stmtSaveTimers = {};
function wireStatementDrafting() {
  document.addEventListener('toggle', e => { const ta = e.target.open && e.target.querySelector?.('[data-stmt-input]'); if (ta) autosizeStatementTextarea(ta); }, true);
  document.addEventListener('input', e => {
    const ta = e.target.closest?.('[data-stmt-input]');
    if (!ta) return;
    autosizeStatementTextarea(ta);               // grow with the content
    syncStatementCopyButtons();                  // live once any text exists
    syncStatementCounters();                     // instant feedback…
    const q = ta.dataset.stmtInput;
    clearTimeout(_stmtSaveTimers[q]);            // …debounced persistence
    _stmtSaveTimers[q] = setTimeout(() => AltioraState.setStatementDraft(q, ta.value), 500);
  });
  document.addEventListener('click', e => {
    if (e.target.closest?.('[data-stmt-review]')) { renderStatementReview(); return; }
    if (e.target.closest?.('[data-stmt-print]')) { printStatementSheet(); return; }
    const copy = e.target.closest?.('[data-stmt-copy]');
    if (copy) {
      const ta = document.querySelector(`[data-stmt-input="${copy.dataset.stmtCopy}"]`);
      const text = ta ? ta.value : '';
      const done = () => showToast('Copied as plain text.');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(done, () => {
          ta?.select(); document.execCommand('copy'); done();
        });
      } else {
        ta?.select(); document.execCommand('copy'); done();
      }
      return;
    }
    if (e.target.closest?.('[data-stmt-add-entry]')) {
      openAchievementForm(null);
      return;
    }
    if (e.target.closest?.('[data-stmt-open-fields]')) { switchMode('strengths'); window.scrollTo(0, 0); return; }
    // "Set your year": the profile pill popover, where the year lives.
    if (e.target.closest?.('[data-stmt-open-profile]')) {
      openProfile('year');
    }
  });
  // Flush a pending draft if the page is being left inside the debounce window.
  window.addEventListener('pagehide', () => {
    Object.keys(_stmtSaveTimers).forEach(q => {
      clearTimeout(_stmtSaveTimers[q]);
      const ta = document.querySelector(`[data-stmt-input="${q}"]`);
      if (ta) AltioraState.setStatementDraft(q, ta.value);
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
 * SAVED SHORTLIST
 * Save/bookmark buttons on course cards toggle membership in the
 * AltioraState shortlist (persisted to localStorage). The shortlist
 * view reuses the card visual system and shows live insights.
 * ═══════════════════════════════════════════════════════════════ */

// Toggle a course in the shortlist and keep all dependent UI in sync.
function toggleShortlist(courseId) {
  const willSave = !AltioraState.isInShortlist(courseId);
  if (willSave) {
    AltioraState.addToShortlist(courseId);
    showToast('Saved to your shortlist');
  } else {
    AltioraState.removeFromShortlist(courseId);
    showToast('Removed from your shortlist');
  }
  logEvent(willSave ? 'shortlist_add' : 'shortlist_remove', { courseId });
  // The count, Home, the Shortlist and Applying follow via syncShortlistSurfaces (subscribed).
}

/* ─── Saved courses: the ONE reading of the shortlist ─────────────
 * Every count and list of saved courses reads savedCourseState(): the
 * Home button and line, the stage-bar count, the Shortlist, the CSV, the
 * checklist and the restore dialog. Each saved id is one of:
 *   courses — a course on Altiora (shortlist order, each id once)
 *   retired — an id in retiredCourses (data/courseRequirements.js): once a
 *             course, no longer on Altiora; named on the Shortlist once
 *   unknown — neither: hidden and not counted, left in storage as it is
 * Pass ids to read a plan that is not loaded (a backup file). */
let _courseIndex = null;
let _retiredIndex = null;
function savedCourseState(ids = AltioraState.getShortlist()) {
  if (!_courseIndex) _courseIndex = new Map((typeof courses !== 'undefined' ? courses : []).map(c => [c.id, c]));
  if (!_retiredIndex) _retiredIndex = new Map((typeof retiredCourses !== 'undefined' ? retiredCourses : []).map(r => [r.id, r]));
  const out = { courses: [], retired: [], unknown: [] };
  const seen = new Set();
  for (const id of Array.isArray(ids) ? ids : []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const c = _courseIndex.get(id);
    if (c) out.courses.push(c);
    else if (_retiredIndex.has(id)) out.retired.push(_retiredIndex.get(id));
    else out.unknown.push(id);
  }
  return out;
}
// The saved courses that exist on Altiora, in shortlist order.
function savedCourses() {
  return savedCourseState().courses;
}

// Update the "My Shortlist (n)" count in the stage bar.
function updateShortlistCount() {
  const el = $('shortlistCount');
  if (el) el.textContent = String(savedCourses().length);
}

// Reactive fan-out for the shortlist: the stage-bar count, Home and the
// Shortlist re-render whenever the saved ids change (a save, a removal, the
// retired-courses Dismiss), whatever changed them.
let _lastShortlistSig = null;
function syncShortlistSurfaces() {
  const sig = AltioraState.getShortlist().join('|');
  if (sig === _lastShortlistSig) return;
  _lastShortlistSig = sig;
  updateShortlistCount();
  if (state.mode === 'shortlist') AltioraDiscover.render('shortlist');
  else if (state.mode === 'applying')  renderApplyingPanel();
}

// "My Story" nav count — the third durable student-owned asset, beside
// My fields and My Shortlist. Subscribed, like the other two.
function updateStoryCount() {
  const el = $('storyCount');
  if (el) el.textContent = String(AltioraState.getAchievements().length);
  $('storyLink')?.classList.toggle('shortlist-link--active', state.mode === 'story');
}

/* ─── When the student's interests change ─────────────────────────
 * Explore and All courses are drawn from them, so whichever is open is drawn
 * again. Only when the set really changed: this runs on every save. */
let _lastCandidateSig = null;
function syncCandidateFieldSurfaces() {
  const sig = (typeof AltioraState !== 'undefined' ? AltioraState.getCandidateFields() : []).join('|');
  if (sig === _lastCandidateSig) return;
  _lastCandidateSig = sig;

  if (['strengths', 'check'].includes(state.mode)) AltioraDiscover.render(state.mode);
}

// Reactive fan-out for profile.subjects (+ grades): every surface that
// projects the student's subjects re-renders when they change — the same
// anti-desync pattern as candidate fields. Check Combination itself is the
// editor (its live state IS the source), so it's deliberately not re-rendered
// here; everything else follows the profile.
let _lastSubjectsSig = '';
function subjectsSig() {
  if (typeof AltioraState === 'undefined') return '';
  const p = AltioraState.getProfile();
  return (Array.isArray(p.subjects) ? p.subjects : []).join('|') + '::' + JSON.stringify(p.predictedGrades ?? '');
}
function syncSubjectSurfaces() {
  const sig = subjectsSig();
  if (sig === _lastSubjectsSig) return;
  _lastSubjectsSig = sig;
  if (state.mode !== 'plan') AltioraDiscover.forget();   // Compare subjects redraws itself when it is what changed them
  if (state.mode === 'shortlist') AltioraDiscover.render('shortlist');
  else if (state.mode === 'applying')  renderApplyingPanel();
}

/* ─── Shortlist view ──────────────────────────────────────────── */

// Saved ids that are retired courses (savedCourseState().retired): named once,
// with the reason, until the student dismisses the notice. Dismiss removes
// those ids from the saved plan; nothing else changes.
function retiredLabel(r) {
  return `${r.name}, ${r.university} (${r.reason})`;
}
function retiredNoticeHtml(retired) {
  if (!retired.length) return '';
  const one = retired.length === 1;
  const lead = `${retired.length} course${one ? '' : 's'} on your list ${one ? 'is' : 'are'} no longer on Altiora`;
  const body = one
    ? `<p class="maths-warning-banner__msg">${esc(`${lead}: ${retiredLabel(retired[0])}`)}</p>`
    : `<p class="maths-warning-banner__msg">${esc(lead)}:</p>
       ${retired.map(r => `<p class="maths-warning-banner__msg mt-8" data-retired-course>${esc(retiredLabel(r))}</p>`).join('')}`;
  return `
    <div class="maths-warning-banner" role="status" data-retired-notice>
      ${body}
      <button type="button" class="export-csv-btn mt-8" data-retired-dismiss>Dismiss</button>
    </div>`;
}
function wireRetiredNotice(panel) {
  panel.querySelector('[data-retired-dismiss]')?.addEventListener('click', () => {
    const ids = savedCourseState().retired.map(r => r.id);
    AltioraState.removeCourseIds(ids);
    logEvent('shortlist_retired_dismiss', { count: ids.length });
    // syncShortlistSurfaces (subscribed) re-renders the Shortlist without the notice.
    $('panel-shortlist')?.querySelector('button, a[href]')?.focus();
  });
}

// Download the saved courses as a CSV file (client-side, no backend).
function exportShortlistToCSV() {
  const saved = savedCourses();
  if (!saved.length) { showToast('No saved courses to export'); return; }

  const reqCats = requirementsConfig()?.categories ?? [];
  const reqCycle = currentRequirementsCycle();
  const headers = ['Course Name', 'University', 'Country', 'Degree Level', 'Category', 'Admission Tests', 'Typical Grades',
    ...(reqCycle ? ['Requirements cycle'] : []), ...reqCats.map(cat => cat.label), 'Compared with my profile', 'What that means'];
  const cell = v => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const gradesOf = c => {
    const parts = [];
    const level = key => (isIndicative(c, key) ? ' (indicative, not an offer)' : '');
    if (c.grades?.aLevels) parts.push(`A-Level ${c.grades.aLevels}${level('aLevels')}`);
    if (typeof c.grades?.ib === 'number') parts.push(`IB ${c.grades.ib}${level('ib')}`);
    if (c.grades?.sgALevels) parts.push(`SG ${c.grades.sgALevels}`);
    if (c.grades?.hkDse) parts.push(`DSE ${c.grades.hkDse}`);
    return parts.join('; ');
  };

  const rows = saved.map(c => [
    c.name,
    c.university,
    COUNTRY_LABELS[c.country] ?? c.country,
    c.degreeLevel ?? '',
    CATEGORY_LABEL_MAP[c.category] ?? c.category,
    Array.isArray(c.admissionTests) ? c.admissionTests.join('; ') : '',
    gradesOf(c),
    ...(reqCycle ? [reqCycle.label] : []),
    ...reqCats.map(cat => requirementText(c, cat.id)),
    assessmentFor(c).label, assessmentFor(c).explanation,
  ].map(cell).join(','));

  // Leading BOM so Excel reads UTF-8 (and the ≈/£ etc.) correctly.
  const csv  = '﻿' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = 'altiora-shortlist.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  logEvent('shortlist_export_csv', { count: saved.length });
}

// Pure tag derivation from the saved profile (subjects + system). Unlike
// deriveTagsFromSubjects it has NO side effects, so it's safe to call when
// rendering the shortlist without disturbing live Check Combination state.
function tagsFromProfile(p = AltioraState.getProfile()) {
  const tags = new Set();
  const forward = qualificationMappings[p.qualificationSystem]?.subjects ?? {};
  (Array.isArray(p.subjects) ? p.subjects : []).forEach(name => {
    const t = forward[name];
    if (t) tags.add(t);
  });
  return tags;
}

/* ═══════════════════════════════════════════════════════════════
 * TARGETS — the student's saved courses as targets: their own order,
 * their own optional label, and, inline, what the requirement record
 * says about checking. A target is a course id that points at the
 * course and its requirement record; nothing is copied.
 * ═══════════════════════════════════════════════════════════════ */

// One sentence, shown wherever the student's own data is edited, with a
// link to the plain-language privacy page (what stays, what is never sent).
const PRIVACY_NOTE = 'Your profile, targets and deadlines stay on this device. Altiora never sends them to a server.';
const privacyNoteHtml = () =>
  `<p class="alt-text" data-privacy-note>${esc(PRIVACY_NOTE)} ${AltioraTrustUI.sourceLinkHtml({ url: 'privacy.html#never-sent', label: 'How Altiora handles your data' })}</p>`;

// Altiora's own advice is always labelled "Recommendation, not a
// requirement" (trust-ui.js), with a link to what it is based on: a
// checked requirement's source where the advice comes from one, otherwise
// the page that explains how Altiora makes suggestions.
const ADVICE_BASIS = { url: 'how-altiora-works.html#suggestions', label: 'How Altiora suggests this' };
const MATCHING_BASIS = { url: 'how-altiora-works.html#matching', label: 'How Altiora compares subjects' };
// The basis for advice drawn from one checked requirement: that record's
// own source. An unchecked record is no basis, so the general page is used.
// A course whose subject-requirements record is checked (verified or
// needs review). Planner counts include only these, so every "required by"
// number comes from a requirement with a source and a last-checked date.
function recordChecked(course, categoryId) {
  const r = courseRequirementRecord(course, categoryId);
  if (!r) return false;
  const shown = AltioraRequirementRecords.displayStatus(r);
  return shown === 'verified' || shown === 'needs-review';
}
const subjectsChecked = course => recordChecked(course, 'subjectPrerequisites');

// What checked courses in a field require, as counts: "Mathematics:
// required by 18 of 20 checked courses". Never a typical value: a field with
// no checked subject records reads "Insufficient verified data".
function checkedSubjectCountsHtml(list, sys, isQuant, top = 3) {
  const checked = list.filter(subjectsChecked);
  if (!checked.length) return AltioraTrustUI.insufficientDataHtml();
  const counts = new Map();
  for (const c of checked) {
    new Set(requirementLabels(essentialOf(c), sys, isQuant)).forEach(l => counts.set(l, (counts.get(l) ?? 0) + 1));
  }
  const m = checked.length;
  const of = `of ${m} checked course${m === 1 ? '' : 's'}`;
  const rows = [...counts].sort((a, b) => b[1] - a[1]).slice(0, top);
  if (!rows.length) return `No required subjects in the ${m} checked course${m === 1 ? '' : 's'}.`;
  return rows.map(([l, n], i) => `${esc(l)}: required by ${n}${i === 0 ? ` ${of}` : ''}`).join('; ') + '.';
}
// The courses a Strengths field card describes (Physics is the physics
// courses within Sciences).
const strengthFieldCourses = (fieldId, f) => courses.filter(c => c.category === f.category
  && (fieldId !== 'physics' || /-physics-/.test(c.id)));
const essentialOf = c => c.requirements?.essential ?? [];
function recordBasis(course, categoryId) {
  const r = courseRequirementRecord(course, categoryId);
  const R = AltioraRequirementRecords;
  if (!r || !r.sourceUrl || R.displayStatus(r) === 'unverified') return ADVICE_BASIS;
  return r.sources[0];
}
const adviceLabelHtml = (basis = ADVICE_BASIS) =>
  AltioraTrustUI.recommendationLabelHtml({ basis: basis ?? ADVICE_BASIS });

// What the target's requirement record says about checking, for this
// student's qualification (requirements-view.js targetCheck).
function targetCheckFor(course) {
  if (typeof AltioraRequirementsView === 'undefined') {
    return { status: 'unverified', lastChecked: null, verdictAllowed: false, uncheckedRows: ['subjectPrerequisites'] };
  }
  const system = (typeof AltioraState !== 'undefined') ? AltioraState.getProfile().qualificationSystem : null;
  return AltioraRequirementsView.targetCheck(courseRequirementRecords(course), system);
}

// The inline check line: status badge, last-checked date and a source
// (trust-ui.js), plus the flag when the rows an assessment rests on are not
// yet checked. The badge never says "verified" without a source link.
function targetCheckLineHtml(course, check = targetCheckFor(course)) {
  const UI = AltioraTrustUI;
  const labels = check.uncheckedRows
    .map(id => (requirementsConfig()?.categories ?? []).find(cat => cat.id === id)?.label ?? id);
  const flag = check.verdictAllowed ? '' : `
    <p class="card-unverified" data-target-unchecked><span aria-hidden="true">⚠</span> Not yet checked against the university’s page: ${esc(labels.join(' and '))}.</p>`;
  const source = courseSourceLink(course);
  return `<p class="reqs__meta" data-target-check>${UI.statusBadgeHtml(check.status, { hasSource: !!source })}${UI.lastCheckedHtml(check.lastChecked)}${source ? `<span class="reqs__sources">${UI.sourceLinkHtml(source, { short: true })}</span>` : ''}</p>${flag}`;
}

// ── One reading of a course (course-assessment.js) ───────────────────
// Check my subjects, search, the Shortlist, Home, What if, suggestions, the
// printed summary and shared copies all ask assessmentFor(). Same profile,
// same course, same answer. There is no other matching code in this file.
let _assessed = { sig: '', byId: new Map() };
function assessorFor(profile) {
  const entries = AltioraState.getState().targetEntry ?? {}, year = planningContext().entryYear;
  const codes = tagsFromProfile(profile), hl = hlTagsFromProfile(profile), hasSubjects = (profile.subjects ?? []).length > 0;
  return course => {
    const records = courseRequirementRecords(course), interview = courseInterview(course.id);
    return AltioraAssessment.assess({ course, records, codes, hasSubjects, entryYear: entries[course.id] ?? year,
      interview: AltioraInterviewView.interviews(interview) ? { some: interview.interviewed !== 'yes' } : null,
      result: AltioraTargetComparison.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: hl, codeOf: qualificationMappings[profile.qualificationSystem]?.subjects }) });
  };
}
function assessmentFor(course) {
  const p = AltioraState.getProfile();
  const sig = JSON.stringify([p.qualificationSystem, p.subjects, p.predictedGrades, p.currentGrades, p.testPlans, p.attempts, p.entryYear, p.entryUnsure, p.yearsUntilApplication, p.yearGroup, p.yearSetAt, AltioraState.getState().targetEntry, isoToday()]);
  if (_assessed.sig !== sig) _assessed = { sig, byId: new Map(), of: assessorFor(p) };
  if (!_assessed.byId.has(course.id)) _assessed.byId.set(course.id, _assessed.of(course));
  return _assessed.byId.get(course.id);
}
const assessedCourse = c => ({ id: c.id, name: courseShortLabel(c), courseName: c.name, university: c.university, country: c.country, countryName: COUNTRY_LABELS[c.country] ?? c.country, assessment: assessmentFor(c) });

// Icons by tone, so a label looks the same on every page.
const TONE_PATHS = {
  green: '<circle cx="10" cy="10" r="7"/><path d="M7 10l2 2 4-4"/>',
  amber: '<path d="M10 3a7 7 0 0 1 0 14V3z"/><circle cx="10" cy="10" r="7"/>',
  red:   '<circle cx="10" cy="10" r="7"/><path d="M8 8l4 4M12 8l-4 4"/>',
  grey:  '<path d="M10 2.5L18.5 17H1.5L10 2.5z"/><path d="M10 8v4M10 14.5v.5"/>',
  unconfirmed: '<circle cx="10" cy="10" r="7"/><path d="M8 8a2 2 0 1 1 2.6 1.9c-.4.15-.6.4-.6.8v.8"/><path d="M10 14.5v.2"/>',
};
const toneIcon = (tone, size = 13) => TONE_PATHS[tone]
  ? `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${TONE_PATHS[tone]}</svg>` : '';
const assessmentTextHtml = a => `<p class="reqs__text mt-8" data-assessment-text>${esc(a.explanation)}</p>`;
// Where a course lists no required subjects, Altiora's own idea of what to
// ask about. A labelled suggestion: it never changes the assessment.
function fieldTipHtml(course, a) {
  if (a.subjects.state !== 'none-listed' || a.subjects.preferred.length || course.noSubjectRequirements || a.extras.some(e => e.kind === 'note')) return '';
  const field = fieldRelevance(course.category, tagsFromProfile());
  return field && field.satisfied < field.total && FIELD_CORE_REASON[field.category] ? `<div data-advice="field-check">${adviceLabelHtml(MATCHING_BASIS)}<p class="card-field-core">${esc(FIELD_CORE_REASON[field.category])}</p></div>` : '';
}
// ── Target comparison (target-comparison.js) ─────────────────────────
// The student's own profile against one target's VERIFIED requirement
// records: one check per requirement part, each met / not met / at risk /
// insufficient data, tied to the record's id, source and date. Partly
// checked records are compared too, marked as such. assessmentFor() reads the
// same result.
function hlTagsFromProfile(p = AltioraState.getProfile()) {
  const tags = new Set();
  if (p.qualificationSystem !== 'IB') return tags;
  const forward = qualificationMappings.IB?.subjects ?? {};
  (Array.isArray(p.subjects) ? p.subjects : []).forEach(name => {
    // The same Higher Level rule as deriveTagsFromSubjects.
    if (forward[name] && (name.includes(' HL') || name.includes('Higher Level'))) tags.add(forward[name]);
  });
  return tags;
}
function targetComparisonFor(course) {
  if (typeof AltioraTargetComparison === 'undefined' || typeof AltioraState === 'undefined') return null;
  return AltioraTargetComparison.compareTarget({
    profile: AltioraState.getProfile(),
    target: course,
    records: courseRequirementRecords(course),
    studentCodes: tagsFromProfile(),
    studentHLCodes: hlTagsFromProfile(),
    codeOf: qualificationMappings[AltioraState.getProfile().qualificationSystem]?.subjects,
  });
}

// One check: its status chip beside the verified requirement it refers to
// (a button to that requirement's row on this card, by requirement id), the
// requirement and the student's own value, the badge, date and source. A
// check whose source does not render is not shown: no verdict without a
// linked verified requirement.
function targetCheckRowHtml(c) {
  const UI = AltioraTrustUI;
  const source = UI.sourceLinkHtml({ url: c.sourceUrl, label: c.sourceLabel }, { short: true });
  if (!source) return '';
  return `
    <div class="reqs__row" role="listitem" data-target-check-row data-requirement-id="${esc(c.requirementId)}">
      <p class="reqs__label">${esc(c.label)}</p>
      <div class="reqs__body">
        <p class="reqs__text">${UI.checkStatusHtml(c.status, c.boundary)}</p>
        <dl class="reqs__facts mt-8">
          <div class="reqs__fact"><dt>${c.boundary ? 'Indicative, not an offer' : 'Requirement'}</dt><dd>${esc(c.required)}</dd></div>
          <div class="reqs__fact"><dt>Yours</dt><dd>${esc(c.yours)}</dd></div>
        </dl>
      </div>
      <div class="reqs__meta">${UI.statusBadgeHtml('verified')}${UI.lastCheckedHtml(c.lastChecked)}<span class="reqs__sources">${source}</span><button type="button" class="applying-task__link" data-goto-requirement="${esc(c.requirementId)}" aria-label="Show requirement ${esc(c.requirementId)} in this course’s entry requirements">Requirement ${esc(c.requirementId)}</button></div>
    </div>`;
}

// A requirement listed without a verdict: not yet verified, or verified but
// stated in words. Its badge, date and source (or the official course page).
// A partly checked figure is set against the student's own in words: it has
// no status of its own, because the requirement isn't confirmed.
const PARTLY_WORDS = { met: 'Looks met', 'not-met': 'Looks not met', 'at-risk': 'Predicted grades look right, current ones don’t yet' };
function targetListedHtml(item, course, partly = []) {
  const UI = AltioraTrustUI;
  const shown = item.verificationStatus === 'verified' && item.sourceUrl ? 'verified'
    : item.verificationStatus === 'needs-review' && item.sourceUrl ? 'partial' : 'unverified';
  const link = item.sourceUrl ? UI.sourceLinkHtml({ url: item.sourceUrl, label: item.sourceLabel ?? 'Source' }, { short: true })
    : (courseOfficialUrl(course) ? UI.sourceLinkHtml({ url: courseOfficialUrl(course), label: 'Check the official course page' }) : '');
  return `<li data-target-listed data-requirement-id="${esc(item.requirementId)}"><span class="reqs__item-label">${esc(item.label)}</span>${item.text ? `: ${esc(item.text)}` : ''}${partly.map(c => ` <span data-partly="${esc(c.status)}">${esc(c.label)}: ${esc(c.required)}. Yours: ${esc(c.yours)}. ${PARTLY_WORDS[c.status]}.</span>`).join('')}
    <span class="reqs__meta-inline"> ${UI.statusBadgeHtml(shown, { hasSource: !!item.sourceUrl })}</span>${item.lastChecked && shown !== 'unverified' ? ` ${UI.lastCheckedHtml(item.lastChecked)}` : ''}${link ? ` <span class="reqs__sources">${link}</span>` : ''}</li>`;
}

function targetBreakdownHtml(course, a = assessmentFor(course), result = targetComparisonFor(course)) {
  if (!result) return '';
  const partly = new Map();
  result.provisional.filter(c => c.status !== 'insufficient-data').forEach(c => partly.set(c.requirementId, [...(partly.get(c.requirementId) ?? []), c]));
  const T = AltioraTargetComparison;
  const rows = result.checks.map(targetCheckRowHtml).filter(Boolean);
  const shownCounts = T.STATUSES.map(st => [st, result.checks.filter(c => c.status === st && !c.boundary && targetCheckRowHtml(c)).length])
    .filter(([, n]) => n).map(([st, n]) => `${n} ${T.STATUS_LABEL[st].toLowerCase()}`);
  if (result.checks.some(c => c.boundary)) shownCounts.push('1 indicative');
  const summary = [...(rows.length ? shownCounts : []), partly.size ? `${[...partly.values()].flat().length} partly checked` : ''].filter(Boolean).join(' · ') || 'nothing to compare yet';
  const noSystem = !result.system
    ? `<p class="card-uni-note"><button type="button" class="alt-link alt-link--tap" data-open-profile="school">Choose your qualification</button> to compare grades.</p>` : '';
  const unverified = result.unverified.length ? `
      <p class="reqs__label mt-8">Not fully checked: confirm these on the official page</p>
      <ul class="reqs__items" data-target-unverified>${result.unverified.map(x => targetListedHtml(x, course, partly.get(x.requirementId))).join('')}</ul>` : '';
  const words = result.notCompared.length ? `
      <p class="reqs__label mt-8">Not compared: read these on the source</p>
      <ul class="reqs__items" data-target-not-compared>${result.notCompared.map(x => targetListedHtml(x, course)).join('')}</ul>` : '';
  return `
    <details class="card-uni-info" data-target-breakdown="${esc(course.id)}">
      <summary>Your profile against each requirement: ${esc(summary)} ${CARD_CHEVRON_ICON}</summary>
      <div>
        <p class="card-uni-note">Facts from your profile next to this course’s requirements. Not a prediction of an offer.</p>
        ${noSystem}
        ${rows.length ? `<div class="reqs__list" role="list" aria-label="Requirement checks for ${esc(course.name)}, ${esc(course.university)}">${rows.join('')}</div>` : `<p class="card-uni-note">${AltioraTrustUI.insufficientDataHtml()}: no verified requirement for your curriculum to compare.</p>`}
        ${unverified}${words}
        <p class="card-uni-note mt-8"><a class="reqs__link" href="how-altiora-works.html#comparison">How Altiora compares your profile</a></p>
      </div>
    </details>`;
}

// "Requirement <id>": open this card's Entry requirements panel at that row.
function wireTargetBreakdown(card) {
  card.querySelectorAll('[data-goto-requirement]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    focusRequirementRow(card, btn.dataset.gotoRequirement);
  }));
}
function focusRequirementRow(card, id) {
  const row = card.querySelector(`.reqs [data-requirement-id="${CSS.escape(id)}"]`);
  if (!row) return;
  const panel = row.closest('details.reqs');
  if (panel) panel.open = true;
  row.setAttribute('tabindex', '-1');
  row.focus();
  row.scrollIntoView?.({ block: 'nearest' });
}

// The source a course-level status points at: the official course page when
// it is live, else the first source of the course's checked records.
function courseSourceLink(course) {
  const official = courseOfficialUrl(course);
  if (official) return { url: official, label: 'Official course page' };
  const r = courseRequirementRecords(course).find(x => x.sourceUrl);
  return r ? r.sources[0] : null;
}

// One requirement record as a trust line beside the fact it backs: what it
// is, its verification badge, last-checked date and source (trust-ui.js).
// No record (a qualification with no row of its own) reads "Not verified".
function recordTrustHtml(record, label, course) {
  const UI = AltioraTrustUI;
  const R = AltioraRequirementRecords;
  const shown = record ? R.ROW_FROM_STATUS[R.displayStatus(record)] : 'unverified';
  const checked = shown !== 'unverified';
  // One short link (the full list is in the Entry requirements panel).
  const links = checked ? UI.sourceLinkHtml(record.sources[0], { short: true })
    : (courseOfficialUrl(course) ? UI.sourceLinkHtml({ url: courseOfficialUrl(course), label: 'Check the official course page' }) : '');
  return `<p class="reqs__meta" data-record-trust="${esc(record?.category ?? 'none')}"><span class="reqs__item-label">${esc(label)}</span>${UI.statusBadgeHtml(shown, { hasSource: !checked || !!record.sourceUrl })}${checked ? UI.lastCheckedHtml(record.lastChecked) : ''}${links ? `<span class="reqs__sources">${links}</span>` : ''}</p>`;
}

// The record behind the grades a card shows for the student's own system
// (requirements-view.js drivingRows): A-Level, IB, or the other-qualifications
// row for AP and HKDSE. Singapore A-Levels have no row of their own: null.
function qualificationRecordFor(course, system = state.checkSystem) {
  const own = AltioraRequirementsView.drivingRows(system).find(id => id !== 'subjectPrerequisites');
  return own ? courseRequirementRecord(course, own) : null;
}

// Move a target up or down among the courses on Altiora. Retired or unknown
// ids keep their places in storage; only visible targets swap.
function moveVisibleTarget(courseId, delta) {
  const all = AltioraState.getShortlist();
  const vis = savedCourses().map(c => c.id);
  const i = vis.indexOf(courseId);
  const j = i + (delta < 0 ? -1 : 1);
  if (i === -1 || j < 0 || j >= vis.length) return false;
  const a = all.indexOf(vis[i]);
  const b = all.indexOf(vis[j]);
  [all[a], all[b]] = [all[b], all[a]];
  return AltioraState.reorderTargets(all);
}

/* ═══════════════════════════════════════════════════════════════
 * YOUR PROFILE — year, curriculum, subjects with current and predicted
 * grades, test plans, notes and the student's own deadlines. Every
 * value comes from a controlled list (AltioraState); nothing is sent
 * anywhere. Year and curriculum use the same controls as the profile
 * menu; subjects and predicted grades stay on the Check my subjects page.
 * ═══════════════════════════════════════════════════════════════ */

function profileOptions(list, current, blank) {
  return (blank != null ? [`<option value="">${esc(blank)}</option>`] : []).concat(list.map(o =>
    `<option value="${esc(o.id)}"${o.id === current ? ' selected' : ''}>${esc(o.label)}</option>`)).join('');
}

// Profile is read first and changed second: each line says what Altiora has, and opens the editor for that one thing.
const profileRow = (id, name, value, body) => `<details class="alt-more pf-row" data-pf="${id}"${_pfOpen.has(id) ? ' open' : ''}>
        <summary><span class="pf-row__name">${esc(name)}</span><span class="pf-row__value">${esc(value || 'Not set')}</span></summary>
        <div class="alt-more__body alt-inner">${body}</div></details>`;

function profileGradesHtml(p) {
  const sys = p.qualificationSystem, subjects = Array.isArray(p.subjects) ? p.subjects : [], { fields } = AltioraGuide;
  if (!sys) return '<p class="alt-text">Choose your qualification above first.</p>';
  if (!subjects.length) return '<p class="alt-text">Altiora compares courses with these.</p><p><button type="button" class="alt-action" data-profile-subjects>Add my subjects</button></p>';
  const scale = (AltioraState.GRADE_SCALES[sys] || []).map(g => ({ id: g, label: g }));
  const cur = p.currentGrades || {}, pred = p.predictedGrades, whole = sys === 'IB';
  const predicted = s => (pred && typeof pred === 'object' ? pred[s] || null : typeof pred === 'string' && sys !== 'US_AP' ? pred : null);
  const any = whole ? typeof pred === 'string' && !!pred : subjects.some(predicted), now = subjects.filter(s => cur[s]).length;
  return `<table class="pf-grades"><thead><tr><th scope="col">Subject</th>${whole ? '' : '<th scope="col">Predicted</th>'}<th scope="col">Now</th></tr></thead>
        <tbody>${subjects.map(s => `<tr><th scope="row">${esc(s)}</th>${whole ? '' : `<td>${esc(predicted(s) ?? '–')}</td>`}<td>${esc(cur[s] ?? '–')}</td></tr>`).join('')}</tbody></table>
      ${whole ? `<p class="alt-text">Predicted total: <strong>${any ? `${esc(pred)} points` : 'not set'}</strong></p>` : ''}
      <p><button type="button" class="alt-action${any ? ' alt-action--quiet' : ''}" data-profile-subjects>${any ? 'Change subjects or predicted grades' : 'Add predicted grades'}</button></p>
      <div class="alt-folds">${profileRow('grades', 'Current grades', now ? `${now} of ${subjects.length} added` : 'None yet', `
        <p class="alt-text">Courses are compared with your predicted grades. If a current grade is lower, Altiora says so.</p>
        <div class="alt-fields"><div class="alt-fields__row">${subjects.map((s, i) => fields.select(`pfCur${i}`, s, profileOptions(scale, cur[s] ?? '', 'Current grade: not set'), `data-current-grade="${esc(s)}" aria-label="Current grade for ${esc(s)}"`)).join('')}</div></div>`)}</div>`;
}

function profileTestPlansHtml(plans) {
  const { fields } = AltioraGuide;
  const list = plans.map(pl => `
      <li class="pf-item" data-test-plan="${esc(pl.id)}">
        <div class="alt-fields__row">
          ${fields.select(`pfT-${esc(pl.id)}`, 'Test', profileOptions(AltioraState.TESTS, pl.test), 'data-test-field="test"')}
          ${fields.select(`pfS-${esc(pl.id)}`, 'Where you are', profileOptions(AltioraState.TEST_STATUSES, pl.status), 'data-test-field="status"')}
          ${fields.input(`pfD-${esc(pl.id)}`, 'Test date', `type="date" data-test-field="targetDate" value="${esc(pl.targetDate)}"`)}
        </div>
        ${AltioraGuide.sittingsHtml(pl.test)}
        <button type="button" class="alt-link alt-link--tap" data-test-remove="${esc(pl.id)}" aria-label="Remove the ${esc(pl.test)} plan">Remove</button>
      </li>`).join('');
  return `${list ? `<ul class="pf-items">${list}</ul>` : ''}
      <div class="alt-fields">${list ? '<h3 class="alt-row__title">Add another test</h3>' : ''}
        <div class="alt-fields__row">
          ${fields.select('testAddTest', 'Test', profileOptions(AltioraState.TESTS, null))}
          ${fields.select('testAddStatus', 'Where you are', profileOptions(AltioraState.TEST_STATUSES, 'planned'))}
          ${fields.input('testAddDate', 'Test date', 'type="date"', 'optional')}
        </div>
        <p id="testAddError" class="alt-text alt-status--stop hidden" role="alert"></p>
        <button type="button" class="alt-action alt-action--quiet" data-test-add>Add this test</button>
      </div>`;
}

function profileDeadlinesHtml(deadlines) {
  const targets = savedCourses(), { fields } = AltioraGuide;
  const byId = new Map(targets.map(c => [c.id, c]));
  const courseName = id => {
    const c = byId.get(id) ?? (typeof courses !== 'undefined' ? courses.find(x => x.id === id) : null);
    return c ? `${c.name}, ${c.university}` : 'a course no longer on your list';
  };
  const list = deadlines.slice().sort((a, b) => a.date.localeCompare(b.date)).map(d => `
      <li class="alt-row" data-deadline="${esc(d.id)}" data-source-type="student">
        <div><p class="alt-row__title">${esc(d.title)}</p>
          <p class="alt-meta">${esc(AltioraRequirementsView.formatDate(d.date))}${d.courseId ? ` · ${esc(courseName(d.courseId))}` : ''}</p></div>
        <label class="pf-done"><input type="checkbox" data-deadline-done="${esc(d.id)}"${d.done ? ' checked' : ''}> Done</label>
        <button type="button" class="alt-link alt-link--tap" data-deadline-remove="${esc(d.id)}" aria-label="Remove ${esc(d.title)}">Remove</button>
      </li>`).join('');
  const courseOpts = [{ id: '', label: 'No course' }, ...targets.map(c => ({ id: c.id, label: `${c.name}, ${c.university}` }))];
  return `<p class="alt-text">Dates you add yourself. Altiora doesn’t check them. Official dates for your saved courses are in My plan.</p>
      ${list ? `<ul class="alt-rows">${list}</ul>` : ''}
      <div class="alt-fields">${list ? '<h3 class="alt-row__title">Add another date</h3>' : ''}
        ${fields.input('deadlineTitle', 'What it is', `type="text" maxlength="${AltioraState.DEADLINE_TITLE_MAX}" placeholder="e.g. School reference request"`)}
        <div class="alt-fields__row">
          ${fields.input('deadlineDate', 'Date', 'type="date"')}
          ${fields.select('deadlineCourse', 'Course', profileOptions(courseOpts, ''), '', 'optional')}
        </div>
        <p id="deadlineError" class="alt-text alt-status--stop hidden" role="alert"></p>
        <button type="button" class="alt-action alt-action--quiet" data-deadline-add>Add this date</button>
      </div>`;
}

/* ═══════════════════════════════════════════════════════════════
 * SHARE A COPY, AND REVIEW SUGGESTIONS (mode 'share')
 * shared-context.js builds the copy and proposals.js reads suggestions;
 * both are pure. This gathers their input and renders what they return.
 * Nothing is sent: the student downloads or copies the text themselves.
 * Choices and suggestions live only in memory, until the page is closed.
 * Everything from a suggestions file is untrusted and is always escaped.
 * ═══════════════════════════════════════════════════════════════ */
let _shareChosen = new Set();   // section ids ticked; nothing to start with
let _sharePreview = null;       // { context, text }: exactly what is shown is what is shared
let _proposal = null;           // the parsed file being reviewed
let _proposalChoice = {};       // change id → 'accept' | 'reject'
let _proposalErrors = [];
let _proposalResult = null;     // what the last accepted changes did

function shareContext(include, now = new Date()) {
  const saved = savedCourses();
  return AltioraSharedContext.buildContext({
    include, createdAt: now.toISOString(),
    profile: AltioraState.getProfile(),
    targets: saved, tags: AltioraState.getTargetTags(),
    records: Object.fromEntries(saved.map(c => [c.id, courseRequirementRecords(c)])),
    comparisons: Object.fromEntries(saved.map(c => [c.id, targetComparisonFor(c)])),
    assessments: Object.fromEntries(saved.map(c => [c.id, assessmentFor(c)])),
    advice: homeAdvice(now),
    planItems: AltioraState.getPlanItems(),
    deadlines: studentDeadlines(now)?.records ?? [],
  });
}

// What each chosen part holds, counted from the copy itself.
function shareSummaryRows(c) {
  const n = (k, one, many) => (k ? `${k} ${k === 1 ? one : many}` : 'None');
  const p = c.profile ?? {};
  const label = id => AltioraSharedContext.SECTIONS.find(s => s.id === id)?.label ?? id;
  const checks = (c.gapAnalysis ?? []).reduce((k, g) => k + g.checks.length, 0);
  const text = {
    basics: () => [p.curriculum ? (qualificationMappings[p.curriculum]?.systemLabel ?? p.curriculum) : '', p.yearGroup ?? '', (p.subjects ?? []).join(', ')].filter(Boolean).join(' · ') || 'Not set',
    grades: () => `${p.predictedTotal ? `Predicted total ${p.predictedTotal}` : `${Object.keys(p.predictedGrades ?? {}).length} predicted`}, ${Object.keys(p.currentGrades ?? {}).length} current`,
    tests: () => n((p.testPlans ?? []).length, 'test', 'tests'),
    notes: () => n((p.notes ?? '').length, 'character', 'characters'),
    targets: () => n((c.targets ?? []).length, 'course', 'courses'),
    requirements: () => n((c.requirements ?? []).length, 'requirement', 'requirements'),
    gaps: () => n(checks, 'comparison', 'comparisons'),
    priorities: () => n((c.priorities?.items ?? []).length, 'priority', 'priorities'),
    journey: () => [c.journey?.phase, n((c.journey?.milestones ?? []).length, 'milestone', 'milestones')].filter(Boolean).join(', '),
    progress: () => [n((c.progress?.finished ?? []).length, 'finished step', 'finished steps'), n((c.progress?.applications ?? []).length, 'application', 'applications'), n((c.progress?.unresolved ?? []).length, 'open question', 'open questions')].join(', '),
    plan: () => n((c.plan ?? []).length, 'step', 'steps'),
    deadlines: () => n((c.deadlines ?? []).length, 'date', 'dates'),
  };
  return c.included.map(id => [label(id), text[id]()]);
}

function shareChoicesHtml() {
  const label = id => AltioraSharedContext.SECTIONS.find(s => s.id === id)?.label ?? id;
  return AltioraSharedContext.SECTIONS.map(s => {
    const missing = AltioraSharedContext.missingNeeds(s.id, _shareChosen);
    return `
        <label class="applying-task">
          <input type="checkbox" class="applying-task__box" id="share-${s.id}" data-share-section="${s.id}"${_shareChosen.has(s.id) ? ' checked' : ''}${missing.length ? ' disabled' : ''}>
          <span class="applying-task__body">
            <span class="applying-task__label">${esc(s.label)}${s.personal ? ' (personal)' : ''}</span>
            <span class="applying-task__detail">${esc(s.detail)}</span>
            ${missing.length ? `<span class="applying-task__detail" data-share-needs>To include this, first tick: ${esc(missing.map(label).join('; '))}.</span>` : ''}
          </span>
        </label>`;
  }).join('');
}

function sharePreviewHtml() {
  if (!_sharePreview) return '';
  const { context, text } = _sharePreview;
  return `
      <div data-share-preview>
        <h3 class="home-card__title mt-8" id="sharePreviewHead" tabindex="-1">Preview: exactly what you will share</h3>
        <dl class="plan-dialog__list">${shareSummaryRows(context).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <p class="achv__note">The full text is below. The download and the copy are this text, with nothing added.</p>
        <pre class="share-text" tabindex="0" role="region" aria-label="The full text you will share" data-share-text>${esc(text)}</pre>
        <p class="card-uni-note mt-8">Whoever you give this to can read and keep it. If you put it into an AI assistant or another website, that company’s privacy rules apply, not Altiora’s. If you’re not sure, ask a parent, guardian or teacher first.</p>
        <div class="home-next__actions mt-8">
          <button type="button" class="home-next__btn home-next__btn--primary" data-share-download>Download this copy</button>
          <button type="button" class="home-next__btn" data-share-copy>Copy this text</button>
        </div>
      </div>`;
}

/* ─── Suggestions ─── */
function proposalContext() {
  const official = typeof AltioraOfficialDates !== 'undefined' ? [...AltioraOfficialDates.records.map(r => r.id), ...AltioraTestSittings.records.flatMap(r => [`${r.id}-reg`, `${r.id}-sit`])] : [];
  const byId = list => Object.fromEntries(list.map(x => [x.id, x.label]));
  return {
    today: isoToday(), officialIds: official, date: AltioraRequirementsView.formatDate,
    targets: savedCourses().map(c => ({ id: c.id, name: courseShortLabel(c) })),
    labels: { tests: byId(AltioraState.TESTS), statuses: byId(AltioraState.TEST_STATUSES) },
    limits: { testPlans: AltioraState.MAX_TEST_PLANS, deadlines: AltioraState.MAX_DEADLINES, planItems: AltioraState.MAX_PLAN_ITEMS },
  };
}
const proposalStudent = () => ({ profile: AltioraState.getProfile(), deadlines: AltioraState.getDeadlines(), planItems: AltioraState.getPlanItems() });
const reviewItems = () => AltioraProposals.reviewProposal({ proposal: _proposal, student: proposalStudent(), context: proposalContext() });
// The gap analysis and priorities as they stand now.
const planResults = () => ({ targets: savedCourses().map(c => ({ id: c.id, name: courseShortLabel(c), result: targetComparisonFor(c) })), priorities: homeAdvice() });

function readProposal(text) {
  const res = AltioraProposals.parseProposal(text);
  _proposalResult = null;
  _proposalChoice = {};
  _proposal = res.ok ? res.proposal : null;
  _proposalErrors = res.ok ? [] : res.errors;
  if (!res.ok) logEvent('proposal_rejected', { errors: res.errors.length });
  renderSharePanel();
  if (!res.ok && $('proposalText')) $('proposalText').value = text;   // still there to correct
  $(res.ok ? 'proposalHead' : 'proposalErrors')?.focus();
}

function proposalItemHtml(r) {
  const choice = _proposalChoice[r.id];
  const radio = (value, text) => `
          <label class="applying-task">
            <input type="radio" class="applying-task__box" name="proposal-${esc(r.id)}" value="${value}" data-proposal-choice="${esc(r.id)}"${choice === value ? ' checked' : ''}>
            <span class="applying-task__body"><span class="applying-task__label">${text}</span></span>
          </label>`;
  const outcome = r.state === 'blocked' ? `Can’t be applied. ${r.problem}` : r.state === 'no-change' ? 'Nothing to change: your plan already says this.' : '';
  return `
      <li class="achv-card" data-proposal-item="${esc(r.id)}" data-proposal-state="${r.state}">
        <fieldset class="share-fieldset">
          <legend class="home-card__title">${esc(r.title)}</legend>
          ${r.rows.map(x => `
          <p class="reqs__item-label mt-8">${esc(x.label)}</p>
          <dl class="reqs__facts">
            <div class="reqs__fact"><dt>Now</dt><dd>${esc(x.before)}</dd></div>
            <div class="reqs__fact"><dt>Suggested</dt><dd><strong>${esc(x.after)}</strong></dd></div>
          </dl>`).join('')}
          ${r.reason ? `<p class="card-uni-note mt-8">Their reason, not checked by Altiora: ${esc(r.reason)}</p>` : ''}
          ${r.stale ? `<p class="card-uni-note mt-8" data-proposal-stale>${esc(r.stale)}</p>` : ''}
          ${outcome ? `<p class="card-uni-note mt-8"><strong>${esc(outcome)}</strong></p>` : `<div class="share-choice">${radio('accept', 'Accept')}${radio('reject', 'Reject')}</div>`}
        </fieldset>
      </li>`;
}

function proposalReviewHtml() {
  const items = reviewItems();
  const src = _proposal.source;
  return `
      <div data-proposal-review>
        <h3 class="home-card__title mt-8" id="proposalHead" tabindex="-1">${items.length} suggested change${items.length === 1 ? '' : 's'} from “${esc(src.name)}”</h3>
        ${src.note ? `<p class="card-uni-note">Their message: ${esc(src.note)}</p>` : ''}
        <p class="achv__note">Altiora hasn’t checked who wrote this, or whether it is right. Nothing changes until you accept a change and apply it. Accept a grade only if it is really yours.</p>
        <ul class="home-list-plain">${items.map(proposalItemHtml).join('')}</ul>
        <p id="proposalApplyNote" class="achv__note" role="status"></p>
        <div class="home-next__actions mt-8">
          ${items.some(r => r.state === 'ready') ? '<button type="button" class="home-next__btn home-next__btn--primary" data-proposal-apply>Apply the changes I accepted</button>' : ''}
          <button type="button" class="home-next__btn" data-proposal-discard>Discard all suggestions</button>
        </div>
      </div>`;
}

function proposalResultHtml() {
  const r = _proposalResult;
  const UI = AltioraTrustUI;
  const count = `${r.applied} change${r.applied === 1 ? '' : 's'} applied${r.left ? `, ${r.left} left out` : ''}.`;
  return `
      <div data-proposal-result>
        <h3 class="home-card__title mt-8" id="proposalResultHead" tabindex="-1">${count}</h3>
        <p class="achv__note">Altiora compared your targets again and worked out your priorities from the new details.</p>
        <p class="reqs__item-label mt-8">Gap analysis</p>
        ${r.checks.length
    ? `<ul class="reqs__items" data-result-checks>${r.checks.map(c => `<li>${esc(c.targetName)}, ${esc(c.label)}: ${UI.checkStatusHtml(c.from, c.boundary)} → ${UI.checkStatusHtml(c.to, c.boundary)}
          <button type="button" class="applying-task__link" data-home-requirement="${esc(c.requirementId)}" data-home-target="${esc(c.targetId)}" aria-label="Show requirement ${esc(c.requirementId)} on your Shortlist">Requirement ${esc(c.requirementId)}</button></li>`).join('')}</ul>`
    : '<p class="card-uni-note" data-result-checks>No requirement changed status.</p>'}
        <p class="reqs__item-label mt-8">Your top priorities now</p>
        ${r.priorities.length ? `${adviceLabelHtml(PRIORITIES_BASIS)}<ol class="home-list-plain mt-8" data-result-priorities>${r.priorities.map((p, i) => `<li>${i + 1}. ${esc(p.title)}${p.isNew ? ' (new)' : ''}</li>`).join('')}</ol>`
    : '<p class="card-uni-note" data-result-priorities>Nothing is ranked right now. Home says why.</p>'}
        ${r.dropped.length ? `<p class="card-uni-note" data-result-dropped>No longer in your top priorities: ${esc(r.dropped.map(p => p.title).join('; '))}.</p>` : ''}
        <div class="home-next__actions mt-8"><button type="button" class="home-next__btn home-next__btn--primary" data-share-home>See your priorities on Home</button></div>
      </div>`;
}

function renderSharePanel() {
  const panel = $('panel-share');
  if (!panel || typeof AltioraSharedContext === 'undefined' || typeof AltioraProposals === 'undefined') return;
  panel.innerHTML = `
    <div class="applying profile">
      <header class="applying__header">
        <h1 class="applying__title">Share or review suggestions</h1>
        <p class="applying__sub">Give a copy of your plan to someone you choose, such as a counsellor or an AI assistant, and check any changes they suggest.</p>
      </header>
      <p class="plan-keep__text" data-privacy-note><span aria-hidden="true">🔒</span> Altiora sends nothing. You make the copy, and you decide who gets it. ${AltioraTrustUI.sourceLinkHtml({ url: 'privacy.html#sharing', label: 'What sharing a copy means' })}</p>
      <section class="applying-section" aria-labelledby="shareHead">
        <h2 id="shareHead" class="plan-keep__head">Share a copy</h2>
        <p class="achv__note">Tick only what you want to share. Nothing is ticked for you. Your story, statement drafts and checklist are never part of a copy.</p>
        <fieldset class="share-fieldset"><legend class="reqs__item-label">What to include</legend>${shareChoicesHtml()}</fieldset>
        <p id="shareError" class="achv__error hidden" role="alert"></p>
        <div class="home-next__actions mt-8"><button type="button" class="home-next__btn${_sharePreview ? '' : ' home-next__btn--primary'}" data-share-make>Preview the copy</button></div>
        ${sharePreviewHtml()}
      </section>
      <section class="applying-section" aria-labelledby="suggestHead">
        <h2 id="suggestHead" class="plan-keep__head">Review suggestions</h2>
        ${_proposal ? proposalReviewHtml() : `
        ${_proposalResult ? proposalResultHtml() : ''}
        <p class="achv__note mt-8">Open a suggestions file, or paste its text. You’ll see each change next to what you have now, and accept or reject it. Suggestions can change your grades, test plans, own deadlines and plan steps. They can’t change requirements or official dates.</p>
        <label class="achv__label" for="proposalText">Suggestions text
          <textarea id="proposalText" class="achv__input achv__textarea" rows="4" spellcheck="false" autocomplete="off"></textarea>
        </label>
        <div id="proposalErrors" tabindex="-1" role="alert" class="${_proposalErrors.length ? '' : 'hidden'}">
          <p class="achv__error">These suggestions can’t be used. Nothing has been changed.</p>
          <ul class="reqs__items">${_proposalErrors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
        </div>
        <div class="home-next__actions mt-8">
          <button type="button" class="home-next__btn" data-proposal-read>Check this text</button>
          <button type="button" class="home-next__btn" data-proposal-open>Open a suggestions file</button>
          <input id="proposalFile" type="file" accept="application/json,.json" class="hidden" aria-hidden="true" tabindex="-1">
        </div>`}
      </section>
      <p class="card-uni-note">${AltioraTrustUI.sourceLinkHtml({ url: 'how-altiora-works.html#sharing', label: 'How the two file formats work' })}</p>
    </div>`;
}

function applyProposal() {
  const accepted = Object.keys(_proposalChoice).filter(id => _proposalChoice[id] === 'accept');
  const note = text => { const el = $('proposalApplyNote'); if (el) el.textContent = text; };
  if (!accepted.length) { note('You haven’t accepted any change yet. Choose Accept on at least one, or discard them all.'); return; }
  const before = planResults();
  const res = AltioraProposals.applyAccepted({ proposal: _proposal, student: proposalStudent(), context: proposalContext(), acceptedIds: accepted });
  if (!res.ok) { note(res.error); return; }
  if (!res.applied.length || !AltioraState.applyReviewed(res.next)) { note('Those changes couldn’t be saved. Nothing has been changed.'); return; }
  // The Check page keeps its own copy of the grades: rebuild it from the saved profile.
  const sys = AltioraState.getProfile().qualificationSystem;
  if ('predictedGrades' in res.next && sys) applyProfileSystem(sys);
  _proposalResult = { applied: res.applied.length, left: _proposal.changes.length - res.applied.length, ...AltioraProposals.compareResults(before, planResults()) };
  logEvent('proposal_applied', { applied: res.applied.length, left: _proposalResult.left });
  _proposal = null;
  _proposalChoice = {};
  _sharePreview = null;   // it shows the plan as it was
  renderSharePanel();
  $('proposalResultHead')?.focus();
}

function wireSharePanel() {
  const panel = $('panel-share');
  if (!panel) return;
  panel.addEventListener('change', e => {
    const id = e.target.dataset?.shareSection;
    if (id) {
      if (e.target.checked) _shareChosen.add(id); else _shareChosen.delete(id);
      // Unticking a part also unticks what would repeat it.
      _shareChosen = new Set(AltioraSharedContext.included(_shareChosen));
      _sharePreview = null;
      renderShareChoices();
      return;
    }
    if (e.target.dataset?.proposalChoice) { _proposalChoice[e.target.dataset.proposalChoice] = e.target.value; const n = $('proposalApplyNote'); if (n) n.textContent = ''; return; }
    if (e.target.id === 'proposalFile') {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > AltioraProposals.MAX_BYTES) { _proposalErrors = ['This is too large to be a suggestions file.']; renderSharePanel(); $('proposalErrors')?.focus(); return; }
      file.text().then(readProposal, () => readProposal(''));
    }
  });
  panel.addEventListener('click', e => {
    const hit = sel => e.target.closest(sel);
    if (hit('[data-share-make]')) {
      if (!_shareChosen.size) {
        const err = $('shareError');
        if (err) { err.textContent = 'Tick at least one thing to include.'; err.classList.remove('hidden'); }
        return;
      }
      const context = shareContext(_shareChosen);
      _sharePreview = { context, text: AltioraSharedContext.toText(context) };
      renderSharePanel();
      $('sharePreviewHead')?.focus();
    } else if (hit('[data-share-download]') && _sharePreview) {
      downloadText(_sharePreview.text, AltioraSharedContext.fileName(isoToday()), 'application/json');
      showToast('The copy was saved to your device.');
    } else if (hit('[data-share-copy]') && _sharePreview) {
      const failed = () => showToast('Couldn’t copy. Download the copy instead.');
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(_sharePreview.text).then(() => showToast('Copied.'), failed);
      else failed();
    } else if (hit('[data-proposal-read]')) readProposal($('proposalText')?.value ?? '');
    else if (hit('[data-proposal-open]')) $('proposalFile')?.click();
    else if (hit('[data-proposal-apply]')) applyProposal();
    else if (hit('[data-proposal-discard]')) {
      _proposal = null; _proposalChoice = {};
      renderSharePanel();
      showToast('Suggestions discarded. Nothing was changed.');
      $('proposalText')?.focus();
    } else if (hit('[data-share-home]')) switchMode('home');
    else {
      const req = hit('[data-home-requirement]');
      if (req) openShortlistRequirement(req.dataset.homeTarget, req.dataset.homeRequirement);
    }
  });
}

// After a tick: redraw the choices and drop the preview, keeping whatever is
// being reviewed below, and the keyboard's place.
function renderShareChoices() {
  const at = document.activeElement?.id;
  const typed = $('proposalText')?.value;
  renderSharePanel();
  if (typed && $('proposalText')) $('proposalText').value = typed;
  if (at) $(at)?.focus();
}

function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Stage 3 scaffold, off (feature-flags.js): renders nothing.
const syncScaffoldHtml = () => (typeof AltioraFlags !== 'undefined' && AltioraFlags.isEnabled('accountSync')
  ? '<section class="plan-keep" aria-labelledby="syncHead" data-sync-scaffold><h2 id="syncHead" class="plan-keep__head">Sync between devices</h2><p class="plan-keep__text">Not available yet.</p></section>' : '');

const _pfOpen = new Set();   // sections of the profile left open while it re-renders
function renderProfilePanel() {
  const panel = $('panel-profile');
  if (!panel) return;
  _pfOpen.clear();
  panel.querySelectorAll('details[data-pf][open]').forEach(d => _pfOpen.add(d.dataset.pf));
  const p = AltioraState.getProfile();
  const sys = p.qualificationSystem;
  const systems = AltioraState.KNOWN_SYSTEMS
    .filter(id => qualificationMappings[id])
    .map(id => ({ id, label: qualificationMappings[id].systemLabel ?? id }));
  const years = yearOptions(sys).map(o => ({ id: o.label, label: o.label })), { fields } = AltioraGuide;
  const label = (list, id) => list.find(x => x.id === id)?.label ?? id, plans = p.testPlans || [], dates = AltioraState.getDeadlines(), words = (p.notes || '').trim().split(/\s+/).filter(Boolean).length;
  const testLine = plans.map(t => `${t.test}: ${label(AltioraState.TEST_STATUSES, t.status).toLowerCase()}`).join(' · ');
  panel.innerHTML = `
    <div class="alt-page alt-wide pf">
      <header><h1 class="alt-heading">Your profile</h1>
        <p class="alt-text">What Altiora knows about you. Open a line to change it.</p></header>
      <section class="alt-part" aria-labelledby="pfAbout"><h2 class="alt-subheading" id="pfAbout">About you</h2>
        <div class="alt-folds">${profileRow('school', 'Year and qualification', [p.yearGroup, sys && (SYSTEM_SHORT_LABELS[sys] ?? label(systems, sys))].filter(Boolean).join(' · '), `<div class="alt-fields"><div class="alt-fields__row">
          ${fields.select('pfSystem', 'Qualification', profileOptions(systems, sys, sys ? null : 'Choose your qualification'))}
          ${fields.select('pfYear', 'Year group', profileOptions(years, p.yearGroup, p.yearGroup ? null : 'Choose your year group'), years.length ? '' : 'disabled')}</div></div>`)}
          ${AltioraGuide.profileTimeHtml(profileRow)}</div></section>
      <section class="alt-part" aria-labelledby="pfGrades"><h2 class="alt-subheading" id="pfGrades">Subjects and grades</h2>
        ${profileGradesHtml(p)}</section>
      <section class="alt-part" aria-labelledby="pfMore"><h2 class="alt-subheading" id="pfMore">Tests, dates and notes</h2>
        <div class="alt-folds">${profileRow('tests', 'Tests', testLine || 'None yet', profileTestPlansHtml(plans))}
          ${profileRow('dates', 'Your own dates', dates.length ? `${dates.length} ${dates.length === 1 ? 'date' : 'dates'}` : 'None yet', profileDeadlinesHtml(dates))}
          ${profileRow('notes', 'Notes', words ? `${words} ${words === 1 ? 'word' : 'words'}` : 'None yet', `<div class="alt-fields">${fields.area('pfNotes', 'Your notes', `rows="5" maxlength="${AltioraState.NOTES_MAX}" aria-describedby="pfNotesCount"`, p.notes || '')}
            <p id="pfNotesCount" class="alt-meta">${(p.notes || '').length} / ${AltioraState.NOTES_MAX}</p></div>`)}</div></section>
      <section class="alt-part pf-data" aria-labelledby="pfData"><h2 class="alt-subheading" id="pfData">Your data</h2>
        ${privacyNoteHtml()}
        <p class="alt-text">Save a copy to move to another device. On a shared or school computer, delete your plan when you finish.</p>
        <ul class="alt-rows">
          <li><button type="button" class="alt-link alt-link--tap" data-plan-save>Save my plan to a file</button></li>
          <li><button type="button" class="alt-link alt-link--tap" data-plan-restore>Restore my plan from a file</button></li>
          <li><button type="button" class="alt-link alt-link--tap" data-open-share>Share or review suggestions</button></li>
          <li><button type="button" class="alt-link alt-link--tap pf-erase" data-plan-erase>Delete my profile and plan from this device</button></li>
        </ul>
        ${syncScaffoldHtml()}</section>
    </div>`;
  wireProfilePanel(panel);
}

/** Profile with one editor already open: where every “set your year” or “add your grades” link leads. @param {string} [part] */
function openProfile(part) {
  if (part === 'subjects') { showSubjectOnboard({ then: 'profile', grades: true, edit: true }); window.scrollTo(0, 0); return; }
  switchMode('profile');
  const year = part === 'year' && !!AltioraState.getProfile().qualificationSystem;   // the year needs a qualification first
  const row = part && $('panel-profile').querySelector(`[data-pf="${part === 'year' ? 'school' : part}"]`);
  if (!row) return;
  row.open = true;
  row.scrollIntoView({ block: 'center' });
  AltioraGuide.refocus(row.querySelector(year ? '#pfYear' : 'select, input, textarea'));
}

function wireProfilePanel(panel) {
  panel.querySelector('#pfSystem')?.addEventListener('change', e => {
    if (e.target.value) changeSystem(e.target.value);   // re-renders this view
    AltioraGuide.refocus($('pfSystem'));
  });
  panel.querySelector('#pfYear')?.addEventListener('change', e => {
    const o = yearOptions(AltioraState.getProfile().qualificationSystem).find(x => x.label === e.target.value);
    if (o) changeYear(o.label, o.years);
    AltioraGuide.refocus($('pfYear'));
  });
  panel.querySelectorAll('[data-current-grade]').forEach(sel => sel.addEventListener('change', () => {
    AltioraState.setCurrentGrade(sel.dataset.currentGrade, sel.value);
  }));
  panel.querySelector('[data-profile-subjects]')?.addEventListener('click', () => { showSubjectOnboard({ then: 'profile', grades: true, edit: true }); window.scrollTo(0, 0); });
  panel.querySelector('[data-open-share]')?.addEventListener('click', () => switchMode('share'));

  // Test plans: edits apply in place; add and remove re-render.
  panel.querySelectorAll('[data-test-plan]').forEach(row => {
    row.querySelectorAll('[data-test-field]').forEach(el => el.addEventListener('change', () => {
      const ok = AltioraState.updateTestPlan(row.dataset.testPlan, { [el.dataset.testField]: el.value });
      if (!ok) renderProfilePanel();   // an invalid value is never stored: show what is
    }));
  });
  panel.querySelectorAll('[data-test-remove]').forEach(btn => btn.addEventListener('click', () => {
    AltioraState.removeTestPlan(btn.dataset.testRemove);
    renderProfilePanel();
    AltioraGuide.refocus($('testAddTest'));
  }));
  panel.querySelector('[data-test-add]')?.addEventListener('click', () => {
    const date = $('testAddDate')?.value ?? '';
    const id = AltioraState.addTestPlan({ test: $('testAddTest')?.value, status: $('testAddStatus')?.value, targetDate: date });
    if (!id) {
      const err = $('testAddError');
      if (err) { err.textContent = 'Pick a test and status, and a full date if you add one.'; err.classList.remove('hidden'); }
      return;
    }
    renderProfilePanel();
    AltioraGuide.refocus($('testAddTest'));
  });

  // Deadlines.
  panel.querySelectorAll('[data-deadline-done]').forEach(cb => cb.addEventListener('change', () => {
    AltioraState.updateDeadline(cb.dataset.deadlineDone, { done: cb.checked });
  }));
  panel.querySelectorAll('[data-deadline-remove]').forEach(btn => btn.addEventListener('click', () => {
    AltioraState.removeDeadline(btn.dataset.deadlineRemove);
    renderProfilePanel();
    $('deadlineTitle')?.focus();
  }));
  panel.querySelector('[data-deadline-add]')?.addEventListener('click', () => {
    const id = AltioraState.addDeadline({
      title: $('deadlineTitle')?.value ?? '',
      date: $('deadlineDate')?.value ?? '',
      courseId: $('deadlineCourse')?.value || null,
    });
    if (!id) {
      const err = $('deadlineError');
      if (err) { err.textContent = 'Give the deadline a name and a full date.'; err.classList.remove('hidden'); }
      return;
    }
    renderProfilePanel();
    $('deadlineTitle')?.focus();
  });

  // Notes save as the student types (a short pause first).
  const notes = panel.querySelector('#pfNotes');
  let timer = null;
  notes?.addEventListener('input', () => {
    const count = $('pfNotesCount');
    if (count) count.textContent = `${notes.value.length} / ${AltioraState.NOTES_MAX}`;
    clearTimeout(timer);
    timer = setTimeout(() => AltioraState.setNotes(notes.value), 300);
  });
  notes?.addEventListener('change', () => { clearTimeout(timer); AltioraState.setNotes(notes.value); });
}

/* ═══════════════════════════════════════════════════════════════
 * AN UNREADABLE SAVE — the plan in this browser couldn't be read.
 * state.js never overwrites it on its own: the student can download
 * it, restore a file, or start again. Until then nothing is saved.
 * ═══════════════════════════════════════════════════════════════ */
let _pendingStartAgain = false;

function renderLoadProblemBanner() {
  const problem = (typeof AltioraState !== 'undefined' && AltioraState.loadProblem) ? AltioraState.loadProblem() : null;
  document.querySelector('[data-load-problem]')?.remove();
  if (!problem) return;
  const why = problem.kind === 'newer'
    ? 'It was saved by a newer version of Altiora. Reloading the page may fetch that version.'
    : 'It may be damaged.';
  const banner = document.createElement('div');
  banner.className = 'maths-warning-banner';
  banner.setAttribute('role', 'alert');
  banner.dataset.loadProblem = '';
  banner.innerHTML = `
    <p class="maths-warning-banner__msg"><strong>Altiora couldn’t read the plan saved in this browser.</strong> ${esc(why)} It has not been changed or deleted. Until you choose below, nothing you do here is saved.</p>
    <p class="maths-warning-banner__msg mt-8">
      <button type="button" class="export-csv-btn" data-load-download>Download the saved data</button>
      <button type="button" class="export-csv-btn" data-plan-restore>Restore my plan from a file</button>
      <button type="button" class="export-csv-btn" data-load-start-again>Start again</button>
    </p>`;
  document.querySelector('main')?.prepend(banner);
  banner.querySelector('[data-load-download]')?.addEventListener('click', downloadDamagedSave);
  banner.querySelector('[data-load-start-again]')?.addEventListener('click', askStartAgain);
}

function downloadDamagedSave() {
  const raw = AltioraState.damagedSave();
  if (raw == null) return;
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = AltioraState.backupFilename().replace('altiora-plan-', 'altiora-unreadable-save-');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function askStartAgain() {
  _pendingPlanText = null;
  _pendingPlanErase = false;
  _pendingStartAgain = true;
  openPlanDialog({
    mode: 'confirm',
    title: 'Start again?',
    confirmLabel: 'Start again',
    keepLabel: 'Go back',
    html: '<p class="alt-text">The saved data Altiora couldn’t read will be replaced by a new, empty plan. This can’t be undone. To keep that data, go back and download it first.</p>',
  });
}
function confirmStartAgain() {
  _pendingStartAgain = false;
  AltioraState.startAgain();
  $('planDialog')?.close();
  window.location.replace(window.location.pathname);
}

// The shape of the saved list and what could help, from the same assessments
// the cards show (course-assessment.js reviewList). Shared by the Shortlist,
// Applying and the printable summary, so they always say the same thing.
function shortlistBalance(saved) {
  const review = AltioraAssessment.reviewList(saved.map(c => ({ id: c.id, name: courseShortLabel(c), assessment: assessmentFor(c) })));
  const ukHeavy = saved.filter(c => c.country === 'UK').length > saved.length / 2;
  // UCAS allows five choices: a fact about the form, said when it is being filled in.
  return { ...review, advice: `${review.advice}${ukHeavy && studentYears() === 0 ? ' UK applications give you 5 UCAS choices.' : ''}`.trim() };
}

// Courses in the same field that ask for different grades. Measured from the
// first saved course the student's grades or subjects don't reach, else the first.
function suggestedCourses(saved) {
  const ids = new Set(saved.map(c => c.id));
  const target = saved.find(c => ['below', 'missing', 'gap'].includes(assessmentFor(c).key)) ?? saved[0];
  if (!target) return { target: null, list: [], within: 0, limit: null };
  // “Within your grades” says nothing until there are grades.
  const graded = !!AltioraState.getProfile().predictedGrades, found = AltioraAssessment.alternatives({ target: assessedCourse(target), courses: courses.filter(c => c.category === target.category && !ids.has(c.id)).map(assessedCourse) });
  return { target, ...found, limit: graded ? found.limit : null };
}

// What better predicted grades would open in the target's field, counting only
// courses checked in full. A count of published requirements, not a prediction.
let _ladder = { key: '', value: null };
function gradeLadder(target) {
  const p = AltioraState.getProfile();
  assessmentFor(target);   // brings _assessed.sig up to date with the profile
  const key = `${target.category}|${_assessed.sig}`;
  if (_ladder.key !== key) {
    const field = courses.filter(c => c.category === target.category);
    _ladder = { key, value: AltioraAssessment.ladder({ system: p.qualificationSystem, subjects: p.subjects ?? [], predicted: p.predictedGrades,
      assessAll: predicted => { const of = assessorFor({ ...p, predictedGrades: predicted }); return field.map(c => ({ id: c.id, name: courseShortLabel(c), assessment: of(c) })); } }) };
  }
  return _ladder.value;
}
// The single subject that makes the most difference, for the plan's academic
// step. Null when no one subject stands out.
function bestLift() {
  const target = suggestedCourses(savedCourses()).target, one = target && gradeLadder(target).steps.find(x => x.id === 'one' && !x.anyOne);
  return one ? { ...one.changes[0], courses: one.more, field: (CATEGORY_LABEL_MAP[target.category] ?? '').toLowerCase(), years: [...new Set(one.earlier.map(o => o.forYear))] } : null;
}

// "BBB", "38 points": the student's own predicted grades, for a sentence.
function predictedLabel(p = AltioraState.getProfile()) {
  const G = AltioraGradeScales, pts = G.parsePoints(p.qualificationSystem, p.predictedGrades);
  return pts != null ? `${pts} points` : p.predictedGrades ? G.gradesFor(p.qualificationSystem, p.predictedGrades, p.subjects ?? []).join('') : '';
}

// Admission-test facts (data/admissionTestInfo.js) carry their official
// page and last-checked date beside them.
function testInfoSourceHtml(info) {
  const link = AltioraTrustUI.sourceLinkHtml({ url: info?.officialUrl, label: `${info?.name ?? 'Test'} official page` }, { short: true });
  return link ? ` <span class="reqs__sources">${link}</span>` : '';
}
// A checklist test row's official pages, where its own links don't already include them.
function testTaskSourcesHtml(t) {
  const linked = new Set((t.links || []).map(l => l.url));
  return t.checkedInfos.filter(i => i?.officialUrl && !linked.has(i.officialUrl) && linked.add(i.officialUrl)).map(testInfoSourceHtml).join('');
}
function testInfoCheckedHtml(infos) {
  const dates = infos.map(i => i?.checkedDate).filter(d => typeof d === 'string' && d).sort();
  return AltioraTrustUI.lastCheckedHtml(dates[0] ?? null);
}

// Live, factual insights computed from the saved courses.
function shortlistFactsHtml(saved) {
  const unis      = new Set(saved.map(c => c.university));
  const countries = new Set(saved.map(c => c.country));
  const plural    = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Admission tests with per-test course counts (not blindly deduplicated),
  // most-required first — split by the SAME relation the cards and checklist
  // read (testRelationFor). "You'll need" may only claim tests whose
  // relation is required; optional-lower-offer tests get their own line.
  const testCounts = {};
  const reqCounts = {}, optCounts = {};
  saved.forEach(c => (Array.isArray(c.admissionTests) ? c.admissionTests : [])
    .forEach(t => {
      testCounts[t] = (testCounts[t] ?? 0) + 1;
      const bucket = testRelationFor(c, t) === 'optional-lower-offer' ? optCounts : reqCounts;
      bucket[t] = (bucket[t] ?? 0) + 1;
    }));
  const sortCounts = o => Object.entries(o)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const testEntries = sortCounts(testCounts);
  const reqEntries  = sortCounts(reqCounts);
  const optEntries  = sortCounts(optCounts);
  const testTags = entries => entries.map(([t, n]) =>
    `<span class="shortlist-insight-tag">${esc(t)} (${n} course${n === 1 ? '' : 's'})</span>`).join(' ');
  // Only-optional shortlists must NOT render the "you'll need" line at all;
  // with no tests anywhere the existing None line stays as before.
  const needLine = (reqEntries.length || !optEntries.length)
    ? `<li><span class="shortlist-insight-label">Admission tests you'll need:</span> ${reqEntries.length
        ? testTags(reqEntries)
        : `<span class="text-secondary">None across your saved courses</span>`}</li>`
    : '';
  const optLine = optEntries.length
    ? `<li><span class="shortlist-insight-label">Optional tests that can lower an offer:</span> ${testTags(optEntries)}</li>`
    : '';

  // Registration windows for the tests on the list (static verified data).
  // Each window carries its official source; the line ends with the
  // oldest last-checked date among them.
  const life = AltioraGuide.position().life;
  const regInfos = testEntries
    .map(([t]) => (typeof admissionTestInfo !== 'undefined') ? admissionTestInfo[t] : null)
    .filter(Boolean);
  const regBits = regInfos
    .map(i => `${esc(i.name)}: ${esc(life.tests[i.id] ? life.tests[i.id].say : i.regShort)}${testInfoSourceHtml(i)}`);
  const regLine = regBits.length
    ? `<li><span class="shortlist-insight-label">Test registration:</span> <span class="shortlist-reg-windows">${regBits.join(' · ')}</span> ${testInfoCheckedHtml(regInfos)}</li>`
    : '';

  // What the saved courses ask for — in the STUDENT'S system, honestly.
  const req = shortlistRequirementsSummary(saved);
  let gradeHtml = '';
  if (req.range || req.notes.length) {
    const bits = [];
    if (req.range) bits.push(`<strong>${esc(req.sysLabel)}: ${esc(req.range)}</strong>`);
    req.notes.forEach(n => bits.push(esc(n)));
    gradeHtml = `<li><span class="shortlist-insight-label">What your saved courses ask for:</span> ${bits.join(' · ')}</li>`;
  } else if (req.fallbackRows.length) {
    // Nothing on the list is expressible in the student's system — show what
    // IS published, honestly labelled, rather than nothing or a fake figure.
    gradeHtml = `<li><span class="shortlist-insight-label">What your saved courses ask for:</span>
        <span class="text-secondary">no ${esc(req.sysLabel)} figures published — shown as the universities state them:</span>
        <ul class="shortlist-grade-rows">
          ${req.fallbackRows.map(r => `<li><strong>${esc(r.label)}:</strong> ${esc(r.range)}</li>`).join('')}
        </ul></li>`;
  }

  // One-country observation — soft, only once the list has real shape (3+
  // saves all in one country). Never pushy; deliberate focus is fine.
  let countryNote = '';
  if (saved.length >= 3 && countries.size === 1) {
    const only = [...countries][0];
    const others = Object.keys(COUNTRY_LABELS)
      .filter(k => k !== only && (typeof courses !== 'undefined') && courses.some(c => c.country === k))
      .map(k => COUNTRY_LABELS[k]);
    if (others.length) {
      const otherTxt = others.length > 1
        ? `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}`
        : others[0];
      countryNote = `<li class="shortlist-country-note">All your choices are in ${esc(COUNTRY_LABELS[only] ?? only)} —
        if that's deliberate, great; if not, your subjects open courses in ${esc(otherTxt)} too. ${adviceLabelHtml()}</li>`;
    }
  }

  return `<ul class="shortlist-insights__list">
        <li><strong>${plural(saved.length, 'course', 'courses')}</strong> saved across
            <strong>${plural(unis.size, 'university', 'universities')}</strong> in
            <strong>${plural(countries.size, 'country', 'countries')}</strong></li>
        ${needLine}
        ${optLine}
        ${regLine}
        ${gradeHtml}
        ${countryNote}
      </ul>`;
}

// The entry-requirement summary for the glance, in the STUDENT'S OWN system
// only. Courses with indicative admissions (US holistic) are never forced
// into the range — they get an honest counted note instead. Falls back to
// the per-system rows only when nothing on the list is expressible in the
// student's system.
// The requirement record behind each grades key, so a grade range is built
// only from figures with a source and a last-checked date.
const GRADE_KEY_RECORD = { aLevels: 'aLevel', ib: 'ib', sgALevels: 'otherQualifications', hkDse: 'otherQualifications' };
// A published level the university expects, which isn't what it asks for.
const isIndicative = (course, key) => !!(GRADE_KEY_RECORD[key] && courseRequirementRecord(course, GRADE_KEY_RECORD[key])?.entry?.boundary);
const gradeChecked = (course, key) => !!GRADE_KEY_RECORD[key] && recordChecked(course, GRADE_KEY_RECORD[key]);

function shortlistRequirementsSummary(saved) {
  const system   = (typeof AltioraState !== 'undefined') ? AltioraState.getProfile().qualificationSystem : null;
  const key      = SYSTEM_GRADE_KEY[system];
  const sysLabel = SYSTEM_SHORT_LABELS[system] ?? 'grade';

  // Holistic-admission courses (all US, IE University) publish no fixed offer in any system.
  const holistic   = saved.filter(c => c.holisticAdmission && !(key && c.grades?.[key]));
  const rest       = saved.filter(c => !holistic.includes(c));
  const withAny    = key ? rest.filter(c => c.grades?.[key] != null && c.grades[key] !== '') : [];
  // The range uses checked figures only; unchecked ones are counted, not shown.
  const withFigure = withAny.filter(c => gradeChecked(c, key));
  const unchecked  = withAny.length - withFigure.length;
  const noFigure   = rest.length - withAny.length;

  const notes = [];
  if (holistic.length) {
    const usOnly = holistic.every(c => c.country === 'US');
    notes.push(`${holistic.length} ${usOnly ? 'US ' : ''}course${holistic.length === 1 ? ' uses' : 's use'} holistic admissions — no fixed offer`);
  }
  if (withAny.length && noFigure > 0) {
    notes.push(`${noFigure} course${noFigure === 1 ? " doesn't" : " don't"} publish a ${sysLabel} figure`);
  }
  if (unchecked > 0) {
    notes.push(`${unchecked} course${unchecked === 1 ? "'s" : "s'"} ${sysLabel} figure${unchecked === 1 ? ' is' : 's are'} not checked yet — see each card`);
  }

  const indicative = withFigure.filter(c => isIndicative(c, key)).length;
  if (indicative) notes.push(`${indicative === withFigure.length ? (indicative === 1 ? 'this' : 'these') : indicative} ${indicative === 1 ? 'is an indicative level' : 'are indicative levels'}, not ${indicative === 1 ? 'an offer' : 'offers'}`);

  let range = null;
  if (withFigure.length) {
    const vals = withFigure.map(c => c.grades[key]);
    if (system === 'IB') {
      const nums = vals.filter(v => typeof v === 'number' && !isNaN(v));
      if (nums.length) {
        const lo = Math.min(...nums), hi = Math.max(...nums);
        range = lo === hi ? `${lo} points` : `${lo}–${hi} points`;
      }
    } else if (system === 'UK_A_Level' || system === 'SG_A_Level') {
      // Strongest offer first, e.g. "A*AA–AAA"; a single value stands alone.
      const ranked = vals.slice().sort((a, b) => aLevelOfferStrength(b) - aLevelOfferStrength(a));
      range = ranked[0] === ranked[ranked.length - 1] ? ranked[0] : `${ranked[0]}–${ranked[ranked.length - 1]}`;
    } else {
      // HK DSE / AP — distinct spread (no reliable cross-grade ranking).
      const uniq = [...new Set(vals.map(String))].sort();
      range = uniq.length === 1 ? uniq[0] : `${uniq[0]}–${uniq[uniq.length - 1]}`;
    }
  }

  // Only when the student's system yields nothing: show what other systems
  // publish (minus figures for the holistic courses, which have none anyway).
  const fallbackRows = (!range && !unchecked && rest.length) ? shortlistGradeRange(rest) : [];
  return { range, notes, fallbackRows, sysLabel };
}

// Grade spread across saved courses, computed SEPARATELY per qualification
// system so mixed shortlists report e.g. "IB: 38–40" and "A-Level: A*AA–AAA"
// rather than collapsing systems into one misleading range. Returns an array
// of { label, range }, one entry per system that has data.
function shortlistGradeRange(saved) {
  const rows = [];

  // IB — numeric points.
  // Checked figures only (GRADE_KEY_RECORD).
  const ib = saved.filter(c => gradeChecked(c, 'ib')).map(c => c.grades?.ib).filter(v => typeof v === 'number' && !isNaN(v));
  if (ib.length) {
    const lo = Math.min(...ib), hi = Math.max(...ib);
    rows.push({ label: 'IB', range: lo === hi ? `${lo} points` : `${lo}–${hi} points` });
  }

  // Letter-grade offers (A-Level & Singapore A-Level share the same format),
  // ranked by offer strength.
  for (const [key, label] of [['aLevels', 'A-Level'], ['sgALevels', 'Singapore A-Level']]) {
    const offers = saved.filter(c => gradeChecked(c, key)).map(c => c.grades?.[key]).filter(Boolean);
    if (offers.length) {
      // Strongest offer first, e.g. "A*AA–AAA".
      const ranked = offers.slice().sort((a, b) => aLevelOfferStrength(b) - aLevelOfferStrength(a));
      const strongest = ranked[0], weakest = ranked[ranked.length - 1];
      rows.push({ label, range: strongest === weakest ? strongest : `${strongest}–${weakest}` });
    }
  }

  // HK DSE — list the distinct spread (no reliable cross-grade ranking).
  // (grades.ap removed from the schema; AP requirements live in apRequirement.)
  for (const [key, label] of [['hkDse', 'HK DSE']]) {
    const vals = saved.filter(c => gradeChecked(c, key)).map(c => c.grades?.[key]).filter(Boolean);
    if (vals.length) {
      const uniq = [...new Set(vals)].sort();
      rows.push({ label, range: uniq.length === 1 ? uniq[0] : `${uniq[0]}–${uniq[uniq.length - 1]}` });
    }
  }

  return rows;
}

// Total rank of the top three A-Level grades, for ordering offers.
function aLevelOfferStrength(str) {
  return parseALevelGrades(str).slice(0, 3)
    .reduce((sum, g) => sum + (A_LEVEL_RANK[g] ?? 0), 0);
}

// A grade only counts as "set" when it is present AND valid in the
// student's CURRENT system — a stale value left over from a previous
// system (e.g. IB points after switching to A-Level) must never feed a
// cross-system verdict.
// The subjects whose predicted grade is still blank, in selection order.
// Empty when the profile is complete (or when the system has a single input).
function missingGradeSubjects(system, grade, subjects) {
  const subs = Array.isArray(subjects) ? subjects : [];
  if (!PER_SUBJECT_GRADE_SYSTEMS.has(system) || !subs.length) return [];
  // A legacy single-average value applies to every subject — nothing missing.
  // (US_AP excepted: its old average letter is discarded, never applied.)
  if (typeof grade === 'string') {
    return (system !== 'US_AP' && hasValidGrade(system, grade)) ? [] : subs.slice();
  }
  const map  = (grade && typeof grade === 'object') ? grade : {};
  if (system === 'US_AP') return subs.filter(s => !AP_SCORE_RE.test(String(map[s] ?? '')));
  const rank = systemRank(system);
  return subs.filter(s => !Object.prototype.hasOwnProperty.call(rank, map[s]));
}

function hasValidGrade(system, grade) {
  if (!grade) return false;
  // Letter systems: the current shape is a per-subject map (valid when ANY
  // entry is a real grade on this system's scale); a legacy single-average
  // string stays valid too.
  if (LETTER_GRADE_SYSTEMS.has(system)) {
    const rank = systemRank(system);
    if (typeof grade === 'string') return Object.prototype.hasOwnProperty.call(rank, grade);
    if (typeof grade === 'object') {
      return Object.values(grade).some(v => Object.prototype.hasOwnProperty.call(rank, v));
    }
    return false;
  }
  if (system === 'US_AP') {
    // Per-subject digit map only. A legacy single-letter average is NOT
    // valid — there is no defensible AP-to-letter conversion, so it is
    // discarded rather than converted.
    return !!grade && typeof grade === 'object' && !Array.isArray(grade)
      && Object.values(grade).some(v => AP_SCORE_RE.test(String(v)));
  }
  if (system === 'IB') {
    const n = parseInt(grade, 10);
    return !isNaN(n) && n >= 24 && n <= 45;
  }
  return false;
}

/* ═══════════════════════════════════════════════════════════════
 * WHAT HOME AND MY PLAN READ
 * guide-ui.js shows Home and My plan. These gather what it needs from the
 * saved profile and the course data.
 * ═══════════════════════════════════════════════════════════════ */

// Write-through: mirror the live Check-Combination selections into the
// persisted profile, so every other view plans from the same subjects.
function syncProfileFromCheck() {
  if (typeof AltioraState === 'undefined') return;
  AltioraState.setProfile({
    qualificationSystem: state.checkSystem || null,
    subjects:            Array.isArray(state.selectedSubjects) ? state.selectedSubjects.slice() : [],
    predictedGrades:     state.predictedGrade || null,
  });
}

const PRIORITIES_BASIS = { url: 'how-altiora-works.html#weekly-plan', label: 'How Altiora ranks priorities' };
const isoToday = (now = new Date()) => localYmd(now).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');

// The years and dates everything plans from. A year group that needs
// confirming counts as not set. "I'm not sure" leaves the entry year open.
function planningContext(now = new Date()) {
  const profile = AltioraState.getProfile();
  const fromYear = profile.yearsUntilApplication != null && !yearNeedsConfirm(profile, now) ? studentYears() : null;
  const start = academicYearStart(profile.qualificationSystem, now).getFullYear();
  // The entry year a year group usually leads to. A suggestion until the student sets their own.
  const suggestedEntry = fromYear == null ? null : start + fromYear + 1;
  const entryYear = profile.entryUnsure ? null : profile.entryYear ?? suggestedEntry;
  const years = profile.entryYear != null ? Math.max(0, Math.min(3, profile.entryYear - 1 - start)) : fromYear;
  return { profile, years, today: isoToday(now), entryYear, suggestedEntry, applicationYear: entryYear == null ? null : entryYear - 1 };
}

// Home's advice (counsel.js), as a shared copy and a reviewed suggestion carry
// it: the same steps, in the same order, for the same reasons.
function homeAdvice(now = new Date()) {
  const p = AltioraGuide.position(now), a = p.advice, l = p.life;
  return {
    entryYear: p.entryYear,
    status: a.now.length ? 'ranked' : 'quiet', summary: a.summary, quiet: a.quiet, life: l, waiting: a.waiting, items: p.items, applications: AltioraState.getJourney().applications,
    priorities: a.now.map(c => ({ key: c.key, type: c.area, title: c.title, rationale: c.why, objective: c.objective, milestone: c.milestone,
      requirementIds: [...new Set(c.tasks.flatMap(t => t.requirementIds ?? []))], targetIds: c.targetIds, nextActions: c.tasks.filter(t => !p.items.some(i => i.key === t.key && i.done)).map(t => t.text) })),
  };
}

// Open the Shortlist at one target's requirement row.
function openShortlistRequirement(targetId, requirementId) {
  switchMode('shortlist');
  const card = document.querySelector(`#panel-shortlist [data-target-breakdown="${CSS.escape(targetId)}"]`)?.closest('.alt-course');
  if (!card) return;
  card.querySelector('[data-course-more]').open = true;
  focusRequirementRow(card, requirementId);
}

/* ═══════════════════════════════════════════════════════════════
 * SUBJECT PICKER  (check mode)
 * ═══════════════════════════════════════════════════════════════ */

function buildSubjectPicker(systemKey) {
  const section = $('subjectPickerSection');
  const picker  = $('subjectPicker');
  $('subjectFilterInput').value = '';

  // The IB maths-help banner lives outside #subjectPicker; clear any stale one
  // before (re)building so it never lingers across a system change.
  $('ibMathsHelp')?.remove();
  // A rebuilt picker has selected nothing, so no auto-add is outstanding.
  _mathsAutoAdded = false;
  hideMathsWarningBanner();

  if (!systemKey) {
    section.classList.add('hidden');
    picker.innerHTML = '';
    buildGradeInput('');
    return;
  }

  const hint = $('subjectPickerHint');
  if (hint) hint.textContent = `Select at least ${MIN_SUBJECTS[systemKey] ?? 3} subjects for best results. Results update instantly.`;

  // Maths names from before 2019 don't say which course it is, so they are only listed for a plan that already has one.
  const own = AltioraState.getProfile().subjects ?? [], subjects = Object.keys(qualificationMappings[systemKey]?.subjects ?? {}).filter(s => systemKey !== 'IB' || own.includes(s) || !AltioraIbHl.OLD_NAMES.includes(s));
  const frag = document.createDocumentFragment();
  subjects.forEach(name => {
    const label = document.createElement('label');
    label.className = 'subject-chip';
    label.innerHTML = `<input type="checkbox" value="${esc(name)}"><span>${esc(name)}</span><span class="auto-indicator hidden" aria-hidden="true"> ↻</span>`;
    label.querySelector('input').addEventListener('change', onSubjectToggle);
    frag.appendChild(label);
  });

  picker.innerHTML = '';
  picker.appendChild(frag);
  section.classList.remove('hidden');

  // IB students may take only one mathematics course — surface a persistent
  // help banner below the picker (the easily-missed toast wasn't enough).
  if (systemKey === 'IB') {
    const help = document.createElement('div');
    help.id = 'ibMathsHelp';
    help.className = 'ib-maths-help';
    const old = own.find(s => AltioraIbHl.OLD_NAMES.includes(s));
    help.textContent = old ? `ℹ️ Your plan says “${old}”. Choose Analysis and Approaches or Applications and Interpretation: some courses only accept one.` : 'ℹ️ IB students take only one mathematics course. Choose the level (HL/SL) that suits your target course.';
    picker.insertAdjacentElement('afterend', help);
  }

  buildGradeInput(systemKey);
  // buildGradeInput starts blank — restore the saved grade so the check
  // write-through never clobbers a persisted grade with the input's initial
  // empty state (matters now that saved subjects pre-load and render at load).
  restoreGradeFromProfile(systemKey);
  syncSubjectCount();
  syncPickerCollapse();
}

// Reflect profile.predictedGrades back into the (just-rebuilt) grade input.
// Only restores values valid for the active system's control — a grade saved
// under another system's format stays out rather than guessing.
function restoreGradeFromProfile(systemKey) {
  if (typeof AltioraState === 'undefined') return;
  const g = AltioraState.getProfile().predictedGrades;
  if (!g) return;

  // Letter systems: restore the per-subject map into the grade rows. A
  // legacy single-average string becomes a uniform fill (_pendingUniform),
  // applied as subject rows appear — the in-place migration; the next
  // write-through persists it as a map. Values invalid for this system's
  // scale stay out rather than guessing.
  if (PER_SUBJECT_GRADE_SYSTEMS.has(systemKey)) {
    const isAP  = systemKey === 'US_AP';
    const valid = isAP
      ? v => AP_SCORE_RE.test(String(v))
      : (rank => v => Object.prototype.hasOwnProperty.call(rank, v))(systemRank(systemKey));
    if (typeof g === 'string') {
      // Legacy AP single-average letter: DISCARDED, never converted — no
      // defensible AP-to-letter equivalence exists. The rows start blank
      // and the next grade edit persists the per-subject map (or null).
      if (isAP) { syncGradeRows(); return; }
      if (!valid(g)) return;
      _pendingUniform = g;
    } else if (g && typeof g === 'object') {
      Object.entries(g).forEach(([subj, v]) => { if (valid(v)) _gradeMap[subj] = String(v); });
    } else return;
    syncGradeRows();   // renders rows for any already-selected subjects + derives state.predictedGrade
    return;
  }

  const GRADE_INPUT_IDS = { IB: 'gradeInputIB' };
  const el = $(GRADE_INPUT_IDS[systemKey] ?? '');
  if (!el) return;
  const gs = (typeof g === 'string') ? g : null;   // IB/AP only ever store strings
  if (!gs) return;
  if (el.tagName === 'SELECT') {
    if (![...el.options].some(o => o.value === gs)) return;
    el.value = gs;
  } else {
    const v = parseInt(gs, 10);
    if (isNaN(v) || v < 24 || v > 45) return;   // IB points range
    el.value = String(v);
  }
  state.predictedGrade = gs;
}

/* ═══════════════════════════════════════════════════════════════
 * CATEGORY PICKER  (course interest filter)
 * ═══════════════════════════════════════════════════════════════ */

// Purely informational: standard Maths is auto-added (and locked) whenever
// Further Maths is selected, so the banner just explains what happened.
function showMathsWarningBanner(imply) {
  const pickerSection = $('subjectPickerSection');
  if (!pickerSection) return;
  // The picker is MOVED between the onboarding slot and the tool (placement,
  // not a copy), so an existing banner may be stranded in the old parent —
  // re-home it rather than leaving it orphaned and the new placement bare.
  let banner = $('mathsWarningBanner');
  if (banner) {
    if (banner.nextElementSibling !== pickerSection) {
      pickerSection.parentNode.insertBefore(banner, pickerSection);
    }
    return;
  }
  banner = document.createElement('div');
  banner.id = 'mathsWarningBanner';
  banner.className = 'maths-warning-banner';
  banner.innerHTML =
    `<span class="maths-warning-banner__msg">ℹ️ ${esc(imply.standard)} is required alongside ${esc(imply.advanced)} — we've added it for you.</span>`;
  pickerSection.parentNode.insertBefore(banner, pickerSection);
}

function hideMathsWarningBanner() {
  const banner = $('mathsWarningBanner');
  if (banner) banner.remove();
}

// When an IB maths choice replaces a previously-selected one, confirm the
// switch in the persistent help banner (it auto-reverts to the default hint).
let _ibMathsHelpTimer = null;
function updateIbMathsHelp(subjectName) {
  const help = $('ibMathsHelp');
  if (!help) return;
  const DEFAULT = 'ℹ️ IB students take only one mathematics course. Choose the level (HL/SL) that suits your target course.';
  help.textContent = `✓ Switched to ${subjectName} – only one maths allowed.`;
  help.classList.add('ib-maths-help--confirm');
  clearTimeout(_ibMathsHelpTimer);
  _ibMathsHelpTimer = setTimeout(() => {
    const el = $('ibMathsHelp');
    if (el) { el.textContent = DEFAULT; el.classList.remove('ib-maths-help--confirm'); }
  }, 4000);
}

// Returns the exclusion group entry the subject belongs to, or null.
// Only active for the IB system.
function getExclusionGroup(subjectName, systemKey) {
  if (systemKey !== 'IB') return null;
  return IB_MUTUAL_EXCLUSION_GROUPS.find(g => g.subjects.includes(subjectName)) ?? null;
}

function onSubjectToggle(e = null) {
  const changedValue = e?.target?.value ?? null;
  const wasChecked   = e?.target?.checked ?? null;
  const imply        = MATHS_IMPLY[state.checkSystem];

  // IB mutual exclusivity: when a subject is checked, uncheck any other subject
  // in the same exclusion group and notify the user. Track whether the switch
  // was within the Mathematics group so we can update the IB maths help text.
  let mathsSwitchedTo = null;
  if (changedValue && wasChecked === true) {
    const group = getExclusionGroup(changedValue, state.checkSystem);
    if (group) {
      $$('#subjectPicker input:checked').forEach(input => {
        if (input.value !== changedValue && group.subjects.includes(input.value)) {
          input.checked = false;
          if (group.label === 'Mathematics') mathsSwitchedTo = changedValue;
          else showToast(`Only one ${group.label} subject allowed. Switched to ${changedValue}.`);
        }
      });
    }
  }
  if (mathsSwitchedTo) updateIbMathsHelp(mathsSwitchedTo);

  // Read current checkbox state from DOM.
  state.selectedSubjects = Array.from($$('#subjectPicker input:checked')).map(c => c.value);

  // Auto-imply: Further Maths cannot stand alone, so standard Maths is forced
  // on and locked (disabled) for as long as Further Maths is selected. When
  // Further Maths is dropped, standard Maths is unlocked again.
  const autoAdded = new Set();
  if (imply) {
    const stdInput = Array.from($$('#subjectPicker input')).find(i => i.value === imply.standard);
    const hasAdv   = state.selectedSubjects.includes(imply.advanced);
    if (stdInput) {
      if (hasAdv) {
        // Only THIS branch is a genuine auto-add: the standard subject was not
        // selected and we selected it. If it was already on, we add nothing.
        if (!stdInput.checked) {
          stdInput.checked = true;
          state.selectedSubjects.push(imply.standard);
          _mathsAutoAdded = true;
        }
        // The lock is unconditional — standard maths can't be dropped while the
        // advanced one is selected, whichever order they were picked in.
        stdInput.disabled = true;
        stdInput.closest('.subject-chip')?.classList.add('subject-chip--locked');
        if (_mathsAutoAdded) autoAdded.add(imply.standard);
      } else {
        _mathsAutoAdded = false;
        stdInput.disabled = false;
        stdInput.closest('.subject-chip')?.classList.remove('subject-chip--locked');
      }
    }
  }

  if (changedValue) {
    logEvent('subject_toggle', {
      system:   state.checkSystem,
      subject:  changedValue,
      selected: wasChecked === true,
      count:    state.selectedSubjects.length,
    });
  }

  $$('#subjectPicker .subject-chip').forEach(chip => {
    const input     = chip.querySelector('input');
    const indicator = chip.querySelector('.auto-indicator');
    chip.classList.toggle('selected', input.checked);
    chip.classList.toggle('chip--auto-added', autoAdded.has(input.value));
    if (indicator) {
      // The marker means "this is held in place" — shown in BOTH orders, as
      // today. Only its wording distinguishes an auto-add from a subject the
      // student chose themselves and now can't drop.
      const wasAutoAdded = autoAdded.has(input.value);
      const isLocked     = input.checked && input.disabled;
      if (wasAutoAdded || isLocked) {
        indicator.classList.remove('hidden');
        if (imply) indicator.title = wasAutoAdded
          ? `Added automatically because you selected ${imply.advanced}`
          : `Kept while ${imply.advanced} is selected`;
      } else if (!input.checked) {
        indicator.classList.add('hidden');
      }
    }
  });

  // Announced ONLY when this selection genuinely added the standard subject.
  if (imply && _mathsAutoAdded) showMathsWarningBanner(imply);
  else hideMathsWarningBanner();

  syncSubjectCount();
  syncPickerCollapse();
  syncGradeRows();                    // per-subject grade rows track the selection
  clearTimeout(_subjectDebounce);
  _subjectDebounce = setTimeout(renderCheckResults, 100);
}

function syncSubjectCount() {
  const n = state.selectedSubjects.length;
  $('subjectCountBadge').textContent = n === 0 ? 'none selected' : `${n} selected`;
  $('clearSubjectsBtn')?.classList.toggle('hidden', n === 0);
}

// Compact picker view: students with subjects already selected see a one-line
// summary ("Your subjects: … [Edit]") instead of the full picker, moving the
// results meaningfully up the page. Edit expands the real picker (unchanged
// behaviour: filter, Clear all, FM lock); Done collapses it again. Never
// collapses with an empty selection, and never inside the onboarding
// placement (that step exists to enter subjects).
const openPicker = open => { state.pickerCollapsed = !open; syncPickerCollapse(); };
function syncPickerCollapse() {
  const section = $('subjectPickerSection');
  const row = $('subjectSummaryRow');
  if (!section || !row) return;
  const inOnboard = section.parentElement?.id === 'subjectOnboardSlot';
  const collapsed = !!state.pickerCollapsed && state.selectedSubjects.length > 0 && !inOnboard;
  section.classList.toggle('subject-picker-section--collapsed', collapsed);
  // The merged "Your subjects & predicted grades" section above already names
  // every subject and owns the Edit affordance, so the old standalone summary
  // row would just repeat it. It stays in the DOM (empty) purely as the
  // collapse anchor — for IB, whose grade control lists no subjects, it
  // still carries the list.
  const listsSubjects = !PER_SUBJECT_GRADE_SYSTEMS.has(state.checkSystem);
  row.classList.toggle('hidden', !collapsed || !listsSubjects);
  // The header "Edit subjects" exists to reopen the collapsed picker; while
  // the picker is already open it has nothing to do, so it hides.
  $('gradeEditSubjects')?.classList.toggle('hidden', !collapsed);
  row.innerHTML = (collapsed && listsSubjects) ? `
    <span class="subject-summary__label">Your subjects:</span>
    <span class="subject-summary__list">${state.selectedSubjects.map(esc).join(' <span class="subject-summary__dot">·</span> ')}</span>
    <button type="button" id="subjectSummaryEdit" class="subject-summary__edit" aria-label="Edit your subjects">Edit</button>` : '';
  $('collapsePickerBtn')?.classList.toggle('hidden', collapsed || state.selectedSubjects.length === 0 || inOnboard);
}

// Uncheck every subject and reset to the empty state — a one-click "start over".
function clearAllSubjects() {
  $$('#subjectPicker input:checked').forEach(cb => { cb.checked = false; });
  // onSubjectToggle re-derives state, re-enables any locked Maths chip, hides
  // the results, updates the count, and re-renders the empty state.
  onSubjectToggle();
}

$('subjectFilterInput').addEventListener('input', e => {
  const q = e.target.value.toLowerCase();
  $$('#subjectPicker .subject-chip').forEach(chip => {
    chip.classList.toggle('hidden', !!q && !chip.querySelector('span').textContent.toLowerCase().includes(q));
  });
});

$('clearSubjectsBtn')?.addEventListener('click', clearAllSubjects);

/* ═══════════════════════════════════════════════════════════════
 * CHECK MODE — RESULTS
 * ═══════════════════════════════════════════════════════════════ */

// The initials students use for universities whose name here is written out.
const UNIVERSITY_SHORT = {
  'London School of Economics': 'LSE', 'University College London': 'UCL', "King's College London": 'KCL',
  'National University of Singapore': 'NUS', 'Nanyang Technological University': 'NTU', 'Singapore Management University': 'SMU', 'Singapore University of Technology & Design': 'SUTD',
  'University of Hong Kong': 'HKU', 'Chinese University of Hong Kong': 'CUHK', 'Hong Kong Polytechnic University': 'PolyU', 'City University of Hong Kong': 'CityU',
  'University of Pennsylvania': 'UPenn', 'Carnegie Mellon University': 'CMU', 'New York University': 'NYU', 'Johns Hopkins University': 'JHU', 'University of Southern California': 'USC',
  'University of Virginia': 'UVA', 'University of Illinois Urbana-Champaign': 'UIUC', 'University of British Columbia': 'UBC', 'Simon Fraser University': 'SFU', 'Trinity College Dublin': 'TCD',
};
const searchable = text => String(text).toLowerCase().replace(/['’]/g, '');
const searchWords = query => searchable(query ?? '').split(/\s+/).filter(Boolean);
// What a course is found by: its university (and its initials) and its name, in any order.
const courseSearchText = c => searchable(`${c.university} ${UNIVERSITY_SHORT[c.university] ?? ''} ${c.name}`);

// Every subject rule Altiora holds for the course is met. Not a promise: it may be partly checked, or for another year.
const hasTheSubjects = a => AltioraAssessment.standing(a).kind === 'fits';

// Courses the student appears to have the subjects for, over every course on Altiora:
// what Applying quotes before anything is saved.
function subjectsFitCount() {
  if (typeof courses === 'undefined' || !(AltioraState.getProfile().subjects ?? []).length) return 0;
  return courses.filter(c => hasTheSubjects(assessmentFor(c))).length;
}

// The subjects or grades on the editor changed: keep them, then draw the list again.
function renderCheckResults() {
  if (dataLoadError) return;
  syncProfileFromCheck();
  syncGradeCompletenessPrompt();
  if (state.mode === 'check') AltioraDiscover.renderCourses();
}

/* ═══════════════════════════════════════════════════════════════
 * ADMISSIONS REQUIREMENTS — read from the central, cycle-tagged data in
 * data/requirements/ (config.js + <cycle>.js) and rendered by
 * requirements-view.js. Nothing here holds a requirement value: the
 * yearly update is a data edit, never a UI edit.
 * ═══════════════════════════════════════════════════════════════ */

function requirementsConfig() {
  return (typeof AltioraRequirementsConfig !== 'undefined') ? AltioraRequirementsConfig : null;
}
function currentRequirementsCycle() {
  const cfg = requirementsConfig();
  return cfg ? { id: cfg.currentCycle, label: cfg.cycles[cfg.currentCycle]?.label ?? `${cfg.currentCycle} entry` } : null;
}
// The course's typed requirement records for the current cycle
// (requirement-records.js): the one way the site reads requirement rows.
// Cached per course: the data does not change while the page is open.
const _courseRecordsCache = new Map();
function courseRequirementRecords(course) {
  const cfg = requirementsConfig();
  if (!cfg || typeof AltioraRequirementCycles === 'undefined' || typeof AltioraRequirementRecords === 'undefined') return [];
  if (!_courseRecordsCache.has(course.id)) {
    _courseRecordsCache.set(course.id, AltioraRequirementRecords.recordsFor({ config: cfg, cycle: AltioraRequirementCycles[cfg.currentCycle], course }));
  }
  return _courseRecordsCache.get(course.id);
}
// One category's record for a course, or null.
function courseRequirementRecord(course, categoryId) {
  return courseRequirementRecords(course).find(r => r.category === categoryId) ?? null;
}
// 'verified' | 'partial' | 'unverified', from the current cycle's row
// statuses (the same rule as the coverage copy; see requirements-view.js).
function courseVerificationStatus(course) {
  if (typeof AltioraRequirementsView === 'undefined') return 'unverified';
  return AltioraRequirementsView.courseVerificationStatus(courseRequirementRecords(course));
}
// The official course page an unverified row should send the student to —
// only when the stored source is a live URL (link-health sweep: unswept = ok).
function courseOfficialUrl(course) {
  const src = course.verification?.source;
  const ok = (course.verification?.sourceStatus ?? 'ok') === 'ok';
  return (typeof src === 'string' && /^https?:\/\//i.test(src) && ok) ? src : null;
}
// The structured "Entry requirements · 2027 entry" panel, shared by every
// card surface (Check, Shortlist, Course Finder).
function cardRequirementsHtml(course) {
  const cfg = requirementsConfig();
  const cycle = currentRequirementsCycle();
  if (!cfg || !cycle || typeof AltioraRequirementsView === 'undefined') return '';
  return AltioraRequirementsView.panelHtml({
    records: courseRequirementRecords(course),
    categories: cfg.categories,
    cycleLabel: cycle.label,
    fallbackUrl: courseOfficialUrl(course),
    // Display only: the university's own interview information, if any.
    extraRows: (typeof AltioraInterviewView !== 'undefined')
      ? AltioraInterviewView.sectionHtml(courseInterview(course.id), { fallbackUrl: courseOfficialUrl(course), practise: true })
      : '',
  });
}

/* ═══════════════════════════════════════════════════════════════
 * INTERVIEW PRACTICE
 * Display only — nothing here touches a verdict. Shows the university's
 * own format and preparation advice (data/interviews.js, verbatim, sourced)
 * and practice prompts drawn ONLY from:
 *   - the university's published sample questions, labelled and linked;
 *   - the student's own story entries, through the one fixed template
 *     AltioraInterviewView.storyPrompt().
 * No microphone, camera or recording; no network request. The only thing
 * saved is which prompts are marked practised (profile.interviewPractice).
 * ═══════════════════════════════════════════════════════════════ */
function courseInterview(courseId) {
  return (typeof AltioraInterviewView !== 'undefined' && typeof AltioraInterviewData !== 'undefined')
    ? AltioraInterviewView.forCourse(AltioraInterviewData, courseId) : null;
}

let _ivCourseId = null;      // the course being practised for
const _ivTimer = { phases: [], index: 0, left: 0, handle: null, endsAt: 0 };

// Shortlisted courses that interview, plus the course a card button opened.
function interviewPracticeCourses() {
  const ids = [...new Set([...AltioraState.getShortlist(), ...(_ivCourseId ? [_ivCourseId] : [])])];
  return savedCourseState(ids).courses.filter(c => AltioraInterviewView.interviews(courseInterview(c.id)));
}

function openInterviewPractice(courseId) {
  if (courseId) _ivCourseId = courseId;
  switchMode('interview');
}

function ivFactList(label, items) {
  if (!items.length) return '';
  return `<div class="reqs__fact"><dt>${esc(label)}</dt><dd><ul class="reqs__items">${items.map(e =>
    `<li>“${esc(e.sourceSnippet).split(' / ').join('<br>')}” <span class="reqs__sources">${AltioraTrustUI.sourceLinkHtml({ url: e.source, label: `${label}: official page` }, { short: true })}</span> ${AltioraTrustUI.lastCheckedHtml(e.accessed ?? null, { prefix: 'Read' })}</li>`).join('')}</ul></dd></div>`;
}

function ivTimerPhases(v) {
  const t = v?.timing;
  if (!t) return [{ name: '', secs: AltioraInterviewView.PLAIN_TIMER_SECONDS }];
  const answer = t.kind === 'station' ? 'Station' : 'Interview';
  return [...(t.prepSeconds ? [{ name: 'Preparation', secs: t.prepSeconds }] : []), { name: answer, secs: t.answerSeconds }];
}

function ivTimerLabelHtml(v) {
  const t = v?.timing;
  const mm = AltioraInterviewView.mmss;
  if (!t) return '';
  const rec = v.timingRecord;
  const what = t.kind === 'station'
    ? `${t.prepSeconds ? `${mm(t.prepSeconds)} preparation, then ` : ''}${mm(t.answerSeconds)} per station`
    : `${mm(t.answerSeconds)} for the whole interview`;
  return `<div class="reqs__fact"><dt>Timer</dt><dd>Timed to the format ${esc(rec.university)} states: ${what}. “${esc(t.quote)}” <a class="reqs__link" href="${esc(rec[t.field].source)}" target="_blank" rel="noopener noreferrer">Source</a></dd></div>`;
}

function ivTimerStop() { clearInterval(_ivTimer.handle); _ivTimer.handle = null; }
function ivTimerReset(v) {
  ivTimerStop();
  _ivTimer.phases = ivTimerPhases(v);
  _ivTimer.index = 0;
  _ivTimer.left = _ivTimer.phases[0].secs;
  ivTimerPaint();
}
function ivTimerPaint(announce = null) {
  const clock = document.querySelector('[data-iv-clock]');
  const phase = document.querySelector('[data-iv-phase]');
  const btn = document.querySelector('[data-iv-timer-toggle]');
  if (clock) clock.textContent = AltioraInterviewView.mmss(Math.max(0, _ivTimer.left));
  if (phase && announce !== null) phase.textContent = announce;
  else if (phase && !phase.textContent) phase.textContent = _ivTimer.phases[_ivTimer.index]?.name ?? '';
  const reset = document.querySelector('[data-iv-timer-reset]');   // nothing to reset until the clock has moved
  if (reset) reset.hidden = !_ivTimer.handle && !_ivTimer.index && _ivTimer.left === _ivTimer.phases[0].secs;
  if (btn) btn.textContent = _ivTimer.handle ? 'Pause' : (_ivTimer.left <= 0 && _ivTimer.index >= _ivTimer.phases.length - 1 ? 'Done' : 'Start');
}
function ivTimerToggle() {
  if (_ivTimer.handle) { ivTimerStop(); ivTimerPaint(); return; }
  if (_ivTimer.left <= 0 && _ivTimer.index >= _ivTimer.phases.length - 1) return;
  _ivTimer.endsAt = Date.now() + _ivTimer.left * 1000;
  _ivTimer.handle = setInterval(() => {
    _ivTimer.left = Math.ceil((_ivTimer.endsAt - Date.now()) / 1000);
    if (_ivTimer.left > 0) { ivTimerPaint(); return; }
    if (_ivTimer.index < _ivTimer.phases.length - 1) {
      _ivTimer.index++;
      _ivTimer.left = _ivTimer.phases[_ivTimer.index].secs;
      _ivTimer.endsAt = Date.now() + _ivTimer.left * 1000;
      ivTimerPaint(_ivTimer.phases[_ivTimer.index].name);
      return;
    }
    ivTimerStop();
    _ivTimer.left = 0;
    ivTimerPaint('Time is up.');
  }, 250);
  ivTimerPaint(_ivTimer.phases[_ivTimer.index].name);
}

// Every prompt for this course: the university's own questions first, then the student's story.
let _ivAt = 0;
function ivPrompts(v) {
  const V = AltioraInterviewView;
  return [
    ...v.questions.map(q => { const p = V.plainText(q.question); return { key: `q:${q.id}`, lines: p.readable ? p.lines : null, by: q.university, source: q.source }; }),
    ...AltioraState.getAchievements().map(a => ({ key: `story:${a.id}`, lines: [V.storyPrompt(a.title)], by: '', source: '' })),
  ];
}
const ivPromptText = p => (p.lines ? p.lines.map(esc).join('<br>') : 'This question is written in mathematical notation that can’t be shown here.');
const ivSourceHtml = (p, cls) => (p.source ? `<a class="${cls}" href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">${p.lines ? 'Source' : 'Open it on the source page'}</a>` : '');

// The question on show. The timer is not touched here: that is ivTimerReset's job.
function ivPaintPrompt(prompts) {
  const host = document.querySelector('[data-iv-now]'), p = prompts[_ivAt];
  if (!host || !p) return;
  const done = prompts.filter(x => AltioraState.isInterviewPractised(x.key)).length;
  host.innerHTML = `<p class="alt-eyebrow">Question ${_ivAt + 1} of ${prompts.length}</p>
      <h2 class="alt-subheading${(p.lines ?? []).join(' ').length > 70 ? ' alt-subheading--long' : ''}" id="ivNow" tabindex="-1">${ivPromptText(p)}</h2>
      <p class="alt-meta">${p.by ? `Published by ${esc(p.by)} ` : 'From your story '}${ivSourceHtml(p, 'alt-link')}</p>`;
  document.querySelector('[data-iv-tick]').innerHTML = `<label class="alt-check"><input type="checkbox" data-iv-practised="${esc(p.key)}"${AltioraState.isInterviewPractised(p.key) ? ' checked' : ''}><span class="alt-row__title">Practised</span></label>`;
  const bar = document.querySelector('[data-iv-progress]');
  bar.style.setProperty('--w', `${Math.round((100 * done) / prompts.length)}%`);
  bar.nextElementSibling.textContent = `${done} of ${prompts.length} practised`;
  document.querySelectorAll('[data-iv-list] [data-iv-practised]').forEach(b => { b.checked = AltioraState.isInterviewPractised(b.dataset.ivPractised); });
}

function renderInterviewPanel() {
  const panel = $('panel-interview');
  if (!panel || typeof AltioraInterviewView === 'undefined') return;
  ivTimerStop();
  const V = AltioraInterviewView;
  const options = interviewPracticeCourses();
  if (!options.some(c => c.id === _ivCourseId)) _ivCourseId = options[0]?.id ?? null;
  // A course whose university does not call it an interview (universityTerm, e.g. "Personal Profile"):
  // the title and headings use the university's word instead of "interview".
  const term = _ivCourseId ? courseInterview(_ivCourseId)?.universityTerm ?? null : null;
  const title = `${term ? term.charAt(0).toUpperCase() + term.slice(1) : 'Interview'} practice`;
  const page = body => { panel.innerHTML = `<div class="alt-page alt-wide alt-plan">${body}</div>`; };
  if (!options.length) {
    const saved = savedCourses().length;
    page(`<header class="alt-top"><h1 class="alt-heading" tabindex="-1">${esc(title)}</h1></header>
      <section class="alt-focus alt-focus--art" data-empty><p class="alt-eyebrow">Start here</p>
        <h2 class="alt-subheading">${saved ? 'None of your courses has published interview details' : 'Save a course that interviews'}</h2>
        <p class="alt-text">${saved ? 'Save one that has, and its questions appear here.' : 'Its published questions appear here, ready to practise.'}</p>
        <button type="button" class="alt-action alt-action--main" data-go-tool="${saved ? 'shortlist' : 'check'}">${saved ? 'See my courses' : 'Find courses'}</button></section>`);
    return;
  }
  const course = options.find(c => c.id === _ivCourseId), v = courseInterview(course.id), prompts = ivPrompts(v);
  _ivAt = Math.max(0, prompts.findIndex(p => !AltioraState.isInterviewPractised(p.key)));
  const fold = (id, head, body) => `<details class="alt-more" data-iv-fold="${id}"><summary><h2>${esc(head)}</h2></summary><div class="alt-more__body">${body}</div></details>`;
  // The time and its button share a line, so a question, its clock and Start fit on one phone screen.
  const timer = main => `<div class="alt-clock"><p class="alt-clock__time" data-iv-clock role="timer" aria-label="Time remaining"></p><button type="button" class="alt-action${main ? ' alt-action--main' : ' alt-action--quiet'}" data-iv-timer-toggle>Start</button></div>
      <p class="alt-meta"><span data-iv-phase aria-live="polite"></span> ${v.timing ? `Timed as ${esc(v.timingRecord.university)} states` : esc(V.PLAIN_TIMER_LABEL)}</p>
      <div class="alt-answers">${main && prompts.length > 1 ? '<button type="button" class="alt-action alt-action--light" data-iv-next>Next question</button>' : ''}<button type="button" class="alt-link alt-link--tap" data-iv-timer-reset hidden>Reset the timer</button></div>`;
  page(`<header class="alt-top"><h1 class="alt-heading" tabindex="-1">${esc(title)}</h1></header>
      ${options.length > 1 ? `<label class="alt-pick alt-pick--course"><span class="alt-sr">Course</span><span class="alt-pick__box"><select class="alt-field" data-iv-course>
          ${options.map(c => `<option value="${esc(c.id)}"${c.id === course.id ? ' selected' : ''}>${esc(courseShortLabel(c))}</option>`).join('')}</select></span></label>` : `<p class="alt-row__title alt-pick--course">${esc(courseShortLabel(course))}</p>`}
      ${prompts.length ? `<section class="alt-focus alt-ask-now" aria-labelledby="ivNow"><div data-iv-now></div>${timer(true)}<div data-iv-tick></div></section>
      <div class="alt-load"><span class="alt-load__bar" aria-hidden="true" data-iv-progress></span><p class="alt-meta"></p></div>`
    : `<section class="alt-focus alt-focus--row"><h2 class="alt-subheading">${esc(V.EMPTY_PRACTICE_TEXT)}</h2><button type="button" class="alt-action alt-action--main" data-open-story>Open your story</button></section>`}
      <div class="alt-folds">
        ${fold('format', term ? `How the ${term} works` : 'How this interview works', `<dl class="reqs__facts">
          ${term ? '' : `<div class="reqs__fact"><dt>Interviewed</dt><dd>${esc(V.INTERVIEWED_LABEL[v.interviewed] ?? v.interviewed)}</dd></div>`}
          ${ivFactList('Format', v.format)}${ivFactList('Stations', v.stations)}${ivFactList('Number and length', v.length)}${ivFactList('What is assessed', v.assessed)}${ivTimerLabelHtml(v)}</dl>`)}
        ${fold('prepare', `How ${v.university} says to prepare`, v.prep.length ? `<dl class="reqs__facts">${ivFactList('In their words', v.prep)}</dl>` : `<p class="alt-text">${esc(v.university)} publishes no preparation advice on the pages Altiora has read.</p>`)}
        ${prompts.length ? fold('all', `All ${prompts.length} questions`, `<ul class="alt-apps" data-iv-list>${prompts.map(p => `<li class="alt-app"><label class="alt-check"><input type="checkbox" data-iv-practised="${esc(p.key)}"><span><span class="alt-row__title">${ivPromptText(p)}</span><span class="alt-meta">${p.by ? `Published by ${esc(p.by)}` : 'From your story'}</span></span></label>${ivSourceHtml(p, 'alt-link alt-link--tap')}</li>`).join('')}</ul>`) : fold('timer', 'Timer', timer(false))}
      </div>
      <div class="alt-meta alt-basis">${adviceLabelHtml()}</div>`);
  ivPaintPrompt(prompts);
  ivTimerReset(v);
}

function wireInterviewPractice() {
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest) return;
    const practise = t.closest('[data-iv-practise]');
    if (practise) { e.preventDefault(); openInterviewPractice(practise.dataset.ivPractise); return; }
    if (t.closest('[data-iv-open]')) { e.preventDefault(); openInterviewPractice(null); return; }
    if (t.closest('[data-iv-timer-toggle]')) { ivTimerToggle(); return; }
    if (t.closest('[data-iv-next]')) {
      const v = courseInterview(_ivCourseId), prompts = ivPrompts(v);
      _ivAt = (_ivAt + 1) % prompts.length;
      ivPaintPrompt(prompts);
      const phase = document.querySelector('[data-iv-phase]');
      if (phase) phase.textContent = '';
      ivTimerReset(v);
      $('ivNow')?.focus({ preventScroll: true });
      return;
    }
    if (t.closest('[data-iv-timer-reset]')) { { const ph = document.querySelector('[data-iv-phase]'); if (ph) ph.textContent = ''; } ivTimerReset(courseInterview(_ivCourseId)); document.querySelector('[data-iv-timer-toggle]')?.focus(); return; }
    const go = t.closest('#panel-interview [data-go-tool]');
    if (go) switchMode(go.dataset.goTool);
  });
  document.addEventListener('change', e => {
    const box = e.target.closest?.('[data-iv-practised]');
    if (box) {
      AltioraState.setInterviewPractised(box.dataset.ivPractised, box.checked);
      const inPanel = !!box.closest('[data-iv-tick]');
      ivPaintPrompt(ivPrompts(courseInterview(_ivCourseId)));
      if (inPanel) document.querySelector('[data-iv-tick] input')?.focus();
      return;
    }
    const pick = e.target.closest?.('[data-iv-course]');
    if (pick) { _ivCourseId = pick.value; renderInterviewPanel(); }
  });
}
// One category as plain text (CSV export, copy-to-clipboard).
function requirementText(course, categoryId) {
  if (typeof AltioraRequirementsView === 'undefined') return '';
  return AltioraRequirementsView.entryText(courseRequirementRecord(course, categoryId));
}

/* ═══════════════════════════════════════════════════════════════
 * SHARED CARD DETAIL — "More about this course" expander. Used by every
 * surface that renders course cards (Check, shortlist, Course Finder).
 * ═══════════════════════════════════════════════════════════════ */

const CARD_CHEVRON_ICON  = `<svg aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8l5 5 5-5"/></svg>`;
const CARD_EXTERNAL_ICON = `<svg aria-hidden="true" focusable="false" width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4h5v5M15 4l-7 7M9 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-4"/></svg>`;

// Grade requirement line: a pill only when the string reads like a grade
// token ("A*AA", "39"); sentence-length requirement text (HK/SG/CA "IGP
// 10th percentile…" / "General minimum: 3 AL passes…") renders as a plain
// mono line instead of a text-stuffed oval. Same content, presentation only.
// (The dataset has a clean cliff: every grade string is <= 6 chars or >= 38,
// so the 10-char threshold is unambiguous.)
// The label of the trust line under a card's grades: the requirement row
// those grades come from (Singapore A-Levels have none of their own).
function qualificationTrustLabel(sys) {
  const own = AltioraRequirementsView.drivingRows(sys).find(id => id !== 'subjectPrerequisites');
  if (!own) return 'Grades';
  return (requirementsConfig()?.categories ?? []).find(c => c.id === own)?.label ?? 'Grades';
}

// The expandable detail state: "learn more" built ONLY from content we
// already hold — the authored field guide, the course's own structural
// notes, the generic US-holistic explainer (moved here from the per-card
// box), the university profile (formerly its own expander), and the stored
// official source URL. Nothing is authored per-course; verification.notes
// stay internal (they are source bookkeeping, not student guidance); empty
// fields render nothing. Returns '' when no section has content.
function cardMoreHtml(course) {
  const sections = [];

  // 1. Field guide — the discovery read we already authored for this field.
  const fieldId = resolveFieldId(course.category);
  const fp = (fieldId && typeof fieldProfiles !== 'undefined') ? fieldProfiles[course.category] : null;
  if (fp) {
    const catLabel = CATEGORY_LABEL_MAP[course.category] ?? course.category;
    sections.push(`
      <p class="card-more__guide">What's a ${esc(catLabel)} degree actually like?
        <button type="button" class="card-more__guide-link" data-field-guide="${esc(course.category)}">Read the field guide →</button>
      </p>`);
  }

  // 2. course.notes is not shown: it is free text with no source or check
  // date, and some notes state requirements. Requirements come only from the
  // typed records (the Entry requirements panel), as on the course pages.

  // 3. The generic US explainer — stated once here for those who want it.
  if (course.country === 'US' && course.usAdmissions) {
    sections.push(`<p class="card-more__us"><span aria-hidden="true">🇺🇸</span> US admissions is holistic — there is no fixed grade cutoff.</p>`);
  }

  // 4. University info (unified here from the old "About this university").
  const uniProfile = (typeof universityProfiles !== 'undefined') ? (universityProfiles[course.university] ?? null) : null;
  const uniWebsite = uniProfile?.websiteUrl ?? null;
  let uniLinkShown = false;
  if (uniProfile) {
    const cityPart = uniProfile.city ? ` · ${esc(uniProfile.city)}` : '';
    const tagLine  = uniProfile.tagline           ? `<p class="card-uni-tagline">${esc(uniProfile.tagline)}</p>` : '';
    const noteLine = uniProfile.internationalNote ? `<p class="card-uni-note">${esc(uniProfile.internationalNote)}</p>` : '';
    const webLink  = uniWebsite
      ? `<a class="card-uni-link" href="${esc(uniWebsite)}" target="_blank" rel="noopener noreferrer">${CARD_EXTERNAL_ICON} Visit website</a>`
      : '';
    uniLinkShown = !!webLink;
    if (tagLine || noteLine || webLink) {
      sections.push(`
        <div class="card-more__uni">
          <span class="card-more__head">About ${esc(course.university)}${cityPart}</span>
          ${tagLine}${noteLine}${webLink}
        </div>`);
    }
  } else if (course.universityContext?.notes) {
    sections.push(`
      <div class="card-more__uni">
        <span class="card-more__head">About ${esc(course.university)}</span>
        <p class="card-uni-note">${esc(course.universityContext.notes)}</p>
      </div>`);
  }

  // 5. Official course page — the university's own page beats anything we
  // could author. Only when the stored source is a real URL (skip 'UCAS'
  // and other non-URL bookkeeping strings). Link-rot protection: when the
  // health sweep (scripts/check-links.mjs) has flagged the source as dead
  // or redirected-to-homepage, a student must never hit the broken deep
  // link from inside Altiora — fall back to the university's own website
  // (unless the section above already links it). Unswept = 'ok'.
  const src = course.verification?.source;
  const srcIsUrl = typeof src === 'string' && /^https?:\/\//i.test(src);
  const srcOk = (course.verification?.sourceStatus ?? 'ok') === 'ok';
  if (srcIsUrl && srcOk) {
    sections.push(`<a class="card-uni-link card-more__official" href="${esc(src)}" target="_blank" rel="noopener noreferrer">${CARD_EXTERNAL_ICON} Official course page</a>`);
  } else if (srcIsUrl && !srcOk && uniWebsite && !uniLinkShown) {
    sections.push(`<a class="card-uni-link card-more__official" href="${esc(uniWebsite)}" target="_blank" rel="noopener noreferrer">${CARD_EXTERNAL_ICON} University website</a>`);
  }

  if (!sections.length) return '';
  // Wears .card-uni-info too: same expander interaction/styling as the old
  // "About this university" details, now unified into one detail area.
  return `
    <details class="card-uni-info card-more">
      <summary>More about this course ${CARD_CHEVRON_ICON}</summary>
      <div class="card-uni-info__body card-more__body">${sections.join('')}</div>
    </details>`;
}

// Wire the field-guide link (normal navigation — back-able via the router).
function wireCardMore(card) {
  card.querySelectorAll('[data-field-guide]').forEach(btn =>
    btn.addEventListener('click', e => {
      e.stopPropagation();
      logEvent('card_field_guide', { field: btn.dataset.fieldGuide, mode: state.mode });
      openFieldOverview(btn.dataset.fieldGuide, { from: state.mode === 'check' ? 'check' : 'card' });
    }));
}

// Everything behind one course's row: the reasons, the student's profile against
// each requirement when it is saved, and the sources. The row above it is discover.js.
function courseDetailsHtml(course, a, { saved = false } = {}) {
  const sys = AltioraState.getProfile().qualificationSystem;
  const ibHL = sys === 'IB' ? course.grades?.ibHL ?? [] : [], ibNote = sys === 'IB' ? course.grades?.ibHLNote : null;
  const ib = ibHL.length || ibNote ? `<div class="card-ib-hl">${ibHL.length ? `<span class="card-ib-chip">HL: ${ibHL.map(t => esc(hlTagLabel(t))).join(', ')}</span>` : ''}${ibNote ? `<span class="card-ib-chip card-ib-chip--note">${esc(ibNote)}</span>` : ''}</div>` : '';
  const ap = sys === 'US_AP' ? apNoteHtml(course) : '';
  return `${assessmentTextHtml(a)}${fieldTipHtml(course, a)}${targetCheckLineHtml(course)}
    ${saved ? targetBreakdownHtml(course, a) : ''}
    ${ib || ap ? `${ib}${ap}${recordTrustHtml(qualificationRecordFor(course), qualificationTrustLabel(sys), course)}` : ''}
    ${cardRequirementsHtml(course)}${cardMoreHtml(course)}
    <button type="button" class="alt-link alt-link--tap" data-g="copy-reqs" data-id="${esc(course.id)}">Copy requirements</button>`;
}

// AP entry requirements as the course record states them, or that none are held.
// An AP that doesn't count is said of this course, never of the subject.
function apNoteHtml(course) {
  const ar = course.apRequirement;
  if (ar == null) return '<p class="card-ap-note">AP entry requirements not held for this course.</p>';
  const lines = [];
  if (typeof ar.gpaMin === 'number') lines.push(`GPA minimum: ${ar.gpaMin}`);
  if (typeof ar.count === 'number') lines.push(`AP exams: ${ar.count}`);
  if (Array.isArray(ar.grades) && ar.grades.length) lines.push(`Grades: ${ar.grades.join(', ')}`);
  if (Array.isArray(ar.mustInclude) && ar.mustInclude.length) lines.push(`Must include: ${ar.mustInclude.join(', ')}`);
  (Array.isArray(ar.mustIncludeOneOf) ? ar.mustIncludeOneOf : []).forEach(set => { if (Array.isArray(set) && set.length) lines.push(`One of: ${set.join(' or ')}`); });
  (Array.isArray(ar.excluded) ? ar.excluded : []).forEach(x => lines.push(`${x} does not count towards this course's requirement.`));
  if (ar.note) lines.push(ar.note);
  return lines.map(l => `<p class="card-ap-note">${esc(l)}</p>`).join('')
    + (ar.sourceStatus === 'partial' ? '<p class="card-unverified">Some requirements not yet verified. Confirm with the university before relying on these.</p>' : '');
}

/* ═══════════════════════════════════════════════════════════════
 * REVERSE MODE — RESULTS
 * ═══════════════════════════════════════════════════════════════ */

// Legacy clipboard path for browsers/contexts where the async Clipboard API is
// unavailable or blocked. Returns true on success.
function legacyCopyText(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

// Last-resort fallback: reveal a read-only textarea pre-filled and selected so
// the user can copy manually. Reused (one per card) across repeated clicks.
function showManualCopyBox(card, text) {
  let box = card.querySelector('.copy-fallback');
  if (!box) {
    box = document.createElement('textarea');
    box.className = 'copy-fallback';
    box.setAttribute('readonly', '');
    box.setAttribute('aria-label', 'Course requirements — select all and copy');
    box.rows = 5;
    card.append(box);
  }
  box.value = text;
  box.classList.remove('hidden');
  box.focus();
  box.select();
}

/**
 * Build a plain-text representation of a course's requirements,
 * with tags translated to the active reverse system.
 */
function buildRequirementsText(course) {
  const sys     = AltioraState.getProfile().qualificationSystem || '';
  const country = COUNTRY_LABELS[course.country] ?? course.country;
  const fmt     = tags => requirementLabels(tags, sys, isQuantitativeCategory(course.category)).join(', ');
  const { essential = [], preferred = [], useful = [] } = course.requirements;

  // US admissions is holistic — there are no hard subject requirements, so
  // label the essential line accordingly instead of the misleading "Required".
  const essentialLabel = course.holisticAdmission
    ? 'Recommended for competitive applicants:'
    : 'Required:';

  // Every Phase-1 requirement category, from the central cycle data, each
  // with its verification status — never an unsourced figure.
  const reqCycle = currentRequirementsCycle();
  const reqLines = reqCycle
    ? ['', `Entry requirements (${reqCycle.label}):`,
       ...(requirementsConfig()?.categories ?? []).map(cat => `${cat.label}: ${requirementText(course, cat.id)}`)]
    : [];
  // Where each checked value comes from: every source URL, once.
  const sourceUrls = [...new Set(courseRequirementRecords(course)
    .filter(r => AltioraRequirementRecords.displayStatus(r) !== 'unverified')
    .flatMap(r => r.sources.map(x => x.url)))];

  const lines = [
    `${course.name}`,
    `${course.university} · ${country} · ${course.degreeLevel}`,
    '',
    `${essentialLabel} ${essential.length ? fmt(essential) : 'None specified'}`,
    ...(preferred.length ? [`Preferred: ${fmt(preferred)}`] : []),
    ...reqLines,
    ...(useful.length    ? ['', `Altiora's suggestion (recommendation, not a requirement): ${fmt(useful)} may be useful.`] : []),
    ...(sourceUrls.length ? ['', 'Sources:', ...sourceUrls] : []),
  ];

  return lines.join('\n');
}

/* ═══════════════════════════════════════════════════════════════
 * CANDIDATE FIELDS — the durable output of the exploring stage.
 * profile.candidateFields (max 3 category ids) is the single source
 * of truth: pinned from Strengths / Field Overview, selected directly
 * in the Subject Planner, and shown on the workspace home.
 * ═══════════════════════════════════════════════════════════════ */

// The planner's selected fields — always read fresh from the profile.
function plannerFields() {
  if (typeof AltioraState === 'undefined') return [];
  return AltioraState.getCandidateFields().filter(id => CATEGORY_LABEL_MAP[id]).slice(0, 3);
}

// Toggle a field pin from anywhere (strengths card, field overview,
// planner grid). Returns true if the set changed.
function togglePinnedField(catId, { silent = false } = {}) {
  const label = CATEGORY_LABEL_MAP[catId] ?? catId;
  const pinned = AltioraState.getCandidateFields().includes(catId);
  if (pinned) {
    AltioraState.removeCandidateField(catId);
    if (!silent) showToast(`${label} removed from your fields.`);
    logEvent('candidate_field_remove', { field: catId });
    return true;
  }
  if (!AltioraState.addCandidateField(catId)) {
    showToast(`You can keep up to ${AltioraState.MAX_CANDIDATE_FIELDS} fields — remove one to add ${label}.`);
    return false;
  }
  if (!silent) showToast(`${label} added to your fields (${AltioraState.getCandidateFields().length}/${AltioraState.MAX_CANDIDATE_FIELDS}).`);
  logEvent('candidate_field_add', { field: catId });
  return true;
}

function getCombinations(arr, size) {
  if (size === 1) return arr.map(x => [x]);
  const out = [];
  for (let i = 0; i <= arr.length - size; i++) {
    getCombinations(arr.slice(i + 1), size - 1).forEach(rest => out.push([arr[i], ...rest]));
  }
  return out;
}

// Rank subject combinations for a category by how many of its courses ask for
// nothing beyond them, reading live from the course data and its subject
// rules. Shared by Subject Planner and the Field Overview screen. Returns
// [{ combo: tags[], opens }], strongest first.
function rankCategoryCombinations(category, system, limit = 5) {
  const catCourses = courses.filter(c => c.category === category);
  if (!catCourses.length) return [];

  // Build combos only from the field's MEANINGFUL subjects (core +
  // helpful), so outlier requirements (e.g. Biology for general
  // Engineering) never form a recommended combination.
  const topTags = fieldSubjectTags(category).poolTags.slice(0, 6);
  if (!topTags.length) return [];

  // Generate candidate combos of 2–3 subjects, normalise the maths pair
  // (Advanced implies Standard, so "Further Maths" reads as "Maths +
  // Further Maths"), drop anything beyond 3 subjects (not a realistic
  // choice), and dedupe identical tag sets.
  const byKey = new Map();
  for (let size = 2; size <= 3; size++) {
    for (const raw of getCombinations(topTags, size)) {
      const tags = normaliseComboTags(raw);
      if (tags.length > 3) continue;
      const key = [...tags].sort().join('|');
      if (!byKey.has(key)) byKey.set(key, tags);
    }
  }

  const scored = [...byKey.values()].map(tags => ({ tags, ...combinationFit(catCourses, category, new Set(tags), system) })).filter(s => s.opens > 0);

  // Drop redundant supersets: if combo B's tags are a superset of a simpler
  // combo A, opens no more courses and suits the field no better, B's extra
  // subject adds nothing — keep only the simpler, genuinely-distinct A.
  const kept = scored.filter(b =>
    !scored.some(a =>
      a !== b &&
      a.tags.length < b.tags.length &&
      a.tags.every(t => b.tags.includes(t)) &&
      a.opens === b.opens && a.suits >= b.suits
    )
  );

  // Order each combo's subjects for display: Maths, then Further Maths,
  // then the rest.
  const order = t => t === MATHS_STD ? 0 : t === MATHS_ADV ? 1 : 2;
  return kept
    .sort((a, b) => b.opens - a.opens || b.suits - a.suits || a.tags.length - b.tags.length)
    .map(({ tags, opens }) => ({ combo: [...tags].sort((x, y) => order(x) - order(y)), opens }))
    .slice(0, limit);
}

// Dedupe ranked combos by how they DISPLAY in a given system — e.g. in
// AP/SG the standard and advanced maths resolve to the same subject, so
// two tag-combos can render identically; keep the strongest of each.
function combosForDisplay(category, system, isQuant, limit) {
  const seen = new Set();
  const out = [];
  for (const c of rankCategoryCombinations(category, system, 16)) {
    // Skip combos that rely on a subject not offered in this system.
    if (!c.combo.every(t => tagExistsInSystem(t, system))) continue;
    const key = comboLabels(c.combo, system, isQuant).join(' + ');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════
 * STRENGTHS MODE (Mode D)
 * ═══════════════════════════════════════════════════════════════ */

// Six strengths a student can recognise in themselves. Each maps to a set
// of FIELDS (degree areas) — never to specific courses or universities.
const STRENGTHS_OPTIONS = [
  { id:'maths_physics',     label:'Maths & Physics',          icon:'📐', description:'You enjoy problem-solving, patterns, and understanding how things work.',                          fields:['engineering','cs','physics','mathematics','architecture'] },
  { id:'biology_chemistry', label:'Biology & Chemistry',      icon:'🧬', description:"You're curious about living systems, health, and the molecular world.",                          fields:['medicine','natural-sciences','psychology'] },
  { id:'essays_writing',    label:'Essay writing & argument', icon:'📝', description:'You express ideas clearly, love reading, and can argue both sides.',                              fields:['law','economics','psychology'] },
  { id:'data_code',         label:'Data & code',              icon:'📊', description:'You spot patterns in data and enjoy making computers do the work.',                              fields:['cs','mathematics','economics'] },
  { id:'creative_design',   label:'Creative & design',        icon:'🎨', description:'You think visually and enjoy creating things that are both beautiful and functional.',           fields:['architecture','business'] },
  { id:'people_society',    label:'People & society',         icon:'👥', description:'You care about how people think, behave, and organise themselves.',                              fields:['psychology','law','business','economics'] },
];

// Fields of study (degree areas). `category` is the course-data category
// used to pre-filter Check Combination — country is never assumed.
const STRENGTH_FIELDS = {
  engineering: {
    name: 'Engineering', category: 'engineering',
    what: 'Designing and building the physical and digital systems the world runs on, from bridges and engines to renewable energy and robotics. Combines maths and physics with hands-on problem solving.',
    leads: 'Civil, mechanical, electrical or aerospace engineering, robotics, energy and sustainability, product design, and increasingly tech and finance.',
    needs: 'Maths essential, Physics usually required.',
  },
  cs: {
    name: 'Computer Science', category: 'cs',
    what: 'How computers and software actually work, from the logic underneath to building applications, AI systems, and large-scale platforms. More about problem-solving and logical thinking than just coding.',
    leads: 'Software engineering, AI and machine learning, cybersecurity, data science, fintech, startups, and research.',
    needs: 'Maths essential; Computer Science or Physics helpful but rarely required.',
  },
  mathematics: {
    name: 'Mathematics', category: 'mathematics',
    what: 'The deep study of patterns, structures, and logic that underpins almost every other field. Abstract and rigorous, rewarding for those who enjoy problems for their own sake.',
    leads: 'Finance and quantitative trading, data science, AI research, actuarial work, academia, and almost any analytical career.',
    needs: 'Maths essential, Further Maths strongly preferred.',
  },
  physics: {
    name: 'Physics', category: 'sciences',
    what: 'Understanding how the universe works at every scale, from subatomic particles to galaxies. The most fundamental science, heavy on maths and conceptual thinking.',
    leads: 'Research, engineering, finance, data science, energy, aerospace, and technology.',
    needs: 'Maths and Physics essential.',
  },
  architecture: {
    name: 'Architecture', category: 'architecture',
    what: 'Designing buildings and spaces where form meets function, blending creative vision with technical and structural understanding. A long professional path (typically 7 years to qualify).',
    leads: 'Architecture, urban design, landscape architecture, interior design, and the wider built environment.',
    needs: 'Usually no specific subjects, but a portfolio and often Maths or Art help.',
  },
  medicine: {
    name: 'Medicine', category: 'medicine',
    what: 'Training to diagnose, treat, and care for patients, combining deep science with human responsibility. A long, demanding, highly competitive path with admission tests and interviews.',
    leads: 'Hospital medicine, general practice, surgery, research, and specialist fields.',
    needs: 'Chemistry essential, Biology usually required; admission test (UCAT) and interviews.',
  },
  'natural-sciences': {
    name: 'Natural Sciences', category: 'sciences',
    what: 'Studying the living and physical world, spanning biology, chemistry, and related sciences, often with flexibility to specialise later.',
    leads: 'Research, biotech, pharmaceuticals, medicine-adjacent fields, environmental science, and academia.',
    needs: 'Two or more sciences, usually including Chemistry.',
  },
  psychology: {
    name: 'Psychology', category: 'psychology',
    what: 'The science of how people think, feel, and behave, combining biology, statistics, and social science. More rigorous and data-driven than many expect.',
    leads: 'Clinical and counselling psychology, research, human resources, UX and design, marketing, and healthcare.',
    needs: 'Usually no specific subjects, though Biology or Maths can help; some courses prefer a science.',
  },
  law: {
    name: 'Law', category: 'law',
    what: 'The study of how societies create and enforce rules, developing sharp reasoning, argument, and written analysis. Intellectually demanding and highly transferable.',
    leads: 'Solicitor or barrister, corporate and commercial law, politics, journalism, business, and policy.',
    needs: 'No specific subjects, but strong essay-writing; some courses require the LNAT admission test.',
  },
  economics: {
    name: 'Economics', category: 'economics',
    what: 'How individuals, businesses, and governments make decisions and allocate resources, blending maths, data, and social science.',
    leads: 'Finance, banking, consulting, government and policy, data analysis, and academia.',
    needs: 'Maths essential at most strong universities; Economics A-level rarely required.',
  },
  business: {
    name: 'Business', category: 'business',
    what: 'How organisations are built, run, and grown, covering strategy, finance, marketing, and management. Practical and applied.',
    leads: 'Management, consulting, marketing, entrepreneurship, finance, and operations.',
    needs: 'Usually no specific subjects, though Maths helps for finance-heavy courses.',
  },
};

// Canonical order, used to break ties when fields match equally.
const FIELD_ORDER = ['engineering','cs','mathematics','physics','architecture','medicine','natural-sciences','psychology','law','economics','business'];

// Resolve a course category to its canonical field (for "about this field"
// links that start from a category rather than a specific field).
const CATEGORY_TO_FIELD = {
  engineering:'engineering', cs:'cs', mathematics:'mathematics', sciences:'natural-sciences',
  architecture:'architecture', medicine:'medicine', psychology:'psychology', law:'law',
  economics:'economics', business:'business',
};

// Field-relevant suggested combinations, as canonical tags (translated to
// the active qualification system at render time). Used on the Check
// empty state when a field filter is active.
const FIELD_COMBO_TAGS = {
  cs:           [['Mathematics_Standard','Mathematics_Advanced','Physics'], ['Mathematics_Standard','Computer_Science','Physics']],
  engineering:  [['Mathematics_Standard','Physics','Mathematics_Advanced'], ['Mathematics_Standard','Physics','Chemistry']],
  medicine:     [['Chemistry','Biology','Mathematics_Standard'], ['Chemistry','Biology','Physics']],
  economics:    [['Mathematics_Standard','Economics','Mathematics_Advanced'], ['Mathematics_Standard','Economics','History']],
  law:          [['History','English','Sociology'], ['English','History','Economics']],
  mathematics:  [['Mathematics_Standard','Mathematics_Advanced','Physics'], ['Mathematics_Standard','Mathematics_Advanced','Computer_Science']],
  sciences:     [['Chemistry','Biology','Mathematics_Standard'], ['Chemistry','Physics','Mathematics_Standard']],
  psychology:   [['Biology','Psychology','Mathematics_Standard'], ['Biology','Chemistry','Psychology']],
  architecture: [['Mathematics_Standard','Art','Physics'], ['Mathematics_Standard','Physics','Art_Design']],
  business:     [['Mathematics_Standard','Economics','Business'], ['Mathematics_Standard','Business','Economics']],
};

/* ═══════════════════════════════════════════════════════════════
 * FIELD OVERVIEW  ("What [Field] needs")
 * A reusable orientation screen rendered from one function, reachable
 * from Start with Strengths, an "about this field" link in Check
 * Combination, and a ?field= URL parameter. All content is read live
 * from the course data + field descriptions.
 * ═══════════════════════════════════════════════════════════════ */

// Resolve a field id OR a category id to a field id.
function resolveFieldId(key) {
  if (STRENGTH_FIELDS[key]) return key;
  return CATEGORY_TO_FIELD[key] ?? null;
}

// Session memory: which field overviews the student has opened. Powers the
// graduation line ("you've explored N fields").

// The longer read about a field (fieldProfiles), one question to a section.
function fieldGuideHtml(cat, f) {
  const fp = typeof fieldProfiles !== 'undefined' ? fieldProfiles[cat] : null;
  const leads = `<section class="alt-gap" aria-labelledby="leadsTo"><h2 class="alt-subheading" id="leadsTo">Where it can lead</h2><p class="alt-text">${esc(f.leads)}</p></section>`;
  if (!fp) return leads;
  // **A bold lead-in** at the head of a paragraph is the only markup. Escaped
  // first, so the text can never inject anything.
  const paras = txt => String(txt).split('\n\n').map(p => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`).join('');
  const others = fp.oftenComparedWith ?? [];
  const sections = [
    ['What it actually is', paras(fp.whatItIs)],
    ['Where it branches', fp.branches.map(b => `<p><strong>${esc(b.name)}.</strong> ${esc(b.blurb)}</p>`).join('')],
    ['A day in the life', paras(fp.dayInTheLife)],
    ['The degree and the school subject', paras(fp.degreeVsSchool)],
    ['Who enjoys it, and who doesn’t', paras(fp.whoThrives)],
    ['What people get wrong', fp.misconceptions.map(m => `<p><strong>People think:</strong> ${esc(m.myth)}</p><p><strong>Actually:</strong> ${esc(m.reality)}</p>`).join('')],
    ['Jobs it leads to', `<ul>${fp.careers.paths.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${paras(fp.careers.honestNote)}`],
    ...(others.length ? [['Fields it’s compared with', others.map(c => { const name = CATEGORY_LABEL_MAP[c.fieldId] ?? c.fieldId; return `<p><strong>${esc(name)}.</strong> ${esc(c.howToThinkAboutIt)}</p><button type="button" class="alt-link alt-link--tap" data-g="field" data-id="${esc(c.fieldId)}">Open ${esc(name)}</button>`; }).join('')]] : []),
    ...(fp.roadmap ? [['Books, competitions and projects', fieldRoadmapHtml(fp.roadmap)]] : []),
  ];
  return `${leads}<section class="alt-gap" aria-labelledby="readMore"><h2 class="alt-subheading" id="readMore">Go deeper</h2>${adviceLabelHtml()}<div class="alt-folds">${sections.map(([h, b]) => `<details class="alt-more"><summary>${esc(h)}</summary><div class="alt-more__body alt-read">${b}</div></details>`).join('')}</div></section>`;
}

// Reading, verified competitions and projects to start. Makes no claim about
// what universities require or prefer.
function fieldRoadmapHtml(rm) {
  const list = (head, items) => (items.length ? `<h3>${head}</h3><ul>${items.join('')}</ul>` : '');
  return `<p>Pick one you’d enjoy. Depth beats a long list.</p>
    ${list('Read or listen', (rm.reading ?? []).map(r => `<li><strong>${esc(r.title)}</strong>, ${esc(r.by)}. ${esc(r.note)}</li>`))}
    ${list('Enter', (rm.competitions ?? []).map(c => `<li><strong>${esc(c.name)}</strong>. ${esc(c.line)} <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Official site</a></li>`))}
    <p>Dates and eligibility change each year. Check the official page first.</p>
    ${list('Make', (rm.projects ?? []).map(p => `<li>${esc(p)}</li>`))}
    <button type="button" class="alt-link alt-link--tap" data-open-story>Add something you’ve done to your story</button>`;
}

// Open one field's page, from its id or its category.
function openFieldOverview(key, { from = 'strengths' } = {}) {
  const fieldId = resolveFieldId(key), f = fieldId && STRENGTH_FIELDS[fieldId];
  if (!f) return;
  showWorkspace();   // a ?field= link can arrive before the workspace is shown
  state.exploreField = { category: f.category, name: f.name, fieldId };
  logEvent('field_overview_open', { field: fieldId, from });
  switchMode('field-overview');
  AltioraDiscover.renderField(fieldId);
  markRoute({ v: 'field', fieldId, from });
  window.scrollTo(0, 0);
}

// “Getting in” on a field page: facts from checked requirement records only,
// each with the number of courses behind it. Grade ranges are full, never trimmed.
function fieldFacts(list, sys, isQuant) {
  const of = n => ` of ${n} checked course${n === 1 ? '' : 's'}`, none = AltioraTrustUI.insufficientDataHtml();
  const tested = list.filter(c => recordChecked(c, 'admissionsTests')), counts = {};
  tested.forEach(c => (c.admissionTests ?? []).forEach(t => { counts[t] = (counts[t] ?? 0) + 1; }));
  const tests = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  // Only offers that start with grade letters go in the range (“AAA” of
  // “AAA including …”). An offer stated in words is counted beside it, never ranked.
  const al = list.filter(c => c.grades?.aLevels && recordChecked(c, 'aLevel')), letters = al.map(c => /^(?:A\*|[A-E]){3,4}/.exec(String(c.grades.aLevels).trim())?.[0]).filter(Boolean).sort((a, b) => aLevelOfferStrength(b) - aLevelOfferStrength(a));
  const ib = list.filter(c => typeof c.grades?.ib === 'number' && recordChecked(c, 'ib')).map(c => c.grades.ib).sort((a, b) => a - b);
  const hint = (l, key) => { const n = l.filter(c => isIndicative(c, key)).length; return n ? `; ${n} ${n === 1 ? 'is an indicative level' : 'are indicative levels'}, not ${n === 1 ? 'an offer' : 'offers'}` : ''; };
  const span = l => (l[0] === l[l.length - 1] ? `${l[0]}` : `${l[0]}–${l[l.length - 1]}`);
  const grades = [
    ...(letters.length && (!sys || sys === 'UK_A_Level') ? [`${span(letters)} at A-Level (${letters.length}${of(al.length)}${al.length > letters.length ? '; the rest say it in words' : ''}${hint(al, 'aLevels')})`] : []),
    ...(ib.length && (!sys || sys === 'IB') ? [`${span(ib)} IB points (${ib.length} checked course${ib.length === 1 ? '' : 's'}${hint(list, 'ib')})`] : []),
  ];
  const holistic = list.filter(c => c.holisticAdmission).length;
  return [
    ['Subjects', checkedSubjectCountsHtml(list, sys, isQuant)],
    ['Grades', grades.length ? esc(`${grades.join('; ')}.`) : none],
    ['Tests', !tested.length ? none : tests.length ? esc(`${tests.map(([t, n], i) => `${t}: ${n}${i ? '' : of(tested.length)}`).join('; ')}.`) : esc(`None named by the ${tested.length} checked courses.`)],
    ...(holistic >= list.length * 0.3 && holistic ? [['Whole application', esc(`${holistic} of ${list.length} courses, mostly in the US, read essays and activities beside grades.`)]] : []),
  ];
}

/* ═══════════════════════════════════════════════════════════════
 * UTILITY
 * ═══════════════════════════════════════════════════════════════ */

function esc(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function logEvent(eventName, properties = {}) {
  // Cloudflare Web Analytics is a page-view beacon with no custom-event API,
  // so interaction events stay console-only.
  console.log('[Analytics]', eventName, properties);
}

/* ═══════════════════════════════════════════════════════════════
 * INIT
 * ═══════════════════════════════════════════════════════════════ */

function init() {
  const early = AltioraFirst.handOver();   // from here on, only this file hears a tap
  // The admissions cycle the requirements data describes, stated once in
  // the footer (and on every card's requirements panel).
  const reqCycle = currentRequirementsCycle();
  document.querySelectorAll('[data-requirements-cycle]').forEach(el => {
    if (reqCycle) el.textContent = `Requirements shown for ${reqCycle.label}`;
  });
  if (dataLoadError) {
    const main = document.querySelector('main');
    if (main) {
      main.innerHTML = `
        <div class="data-error-banner" role="alert" aria-live="assertive">
          <p class="data-error-banner__msg">
            <span aria-hidden="true">⚠️</span> Failed to load course data. Please check your internet connection and refresh the page.
            If the problem persists, <a href="mailto:support@usealtiora.com">contact support</a>.
          </p>
          <button type="button" class="data-error-banner__retry">↺ Retry</button>
        </div>`;
      main.querySelector('.data-error-banner__retry')?.addEventListener('click', () => window.location.reload());
    }
    return;
  }

  // A plan saved here that couldn't be read: say so, and offer the choices.
  renderLoadProblemBanner();

  // System selection cards (second onboarding step)
  $$('#systemCards .alt-choice').forEach(card =>
    card.addEventListener('click', () => chooseSystem(card.dataset.system))
  );

  // Year cards (third step): redrawn for each qualification, so the listener is on their box.
  $('yearCards').addEventListener('click', e => {
    const card = e.target.closest?.('[data-year-label]');
    if (card) chooseYear(card.dataset.yearLabel, parseInt(card.dataset.years, 10));
  });

  // Onboarding subject capture (late years): continue commits the picker
  // selection; "I'll do this later" never gates onboarding.
  $('subjectOnboardContinue')?.addEventListener('click', () => finishSubjectOnboard(false));
  $('subjectOnboardSkip')?.addEventListener('click', () => finishSubjectOnboard(true));

  // Compact picker view: Edit expands (delegated — the summary row re-renders),
  // Done collapses. Session preference only, never persisted.
  // Edit lives in the merged grade-section header (and, for IB/AP, still in
  // the summary row). Delegated on document so both survive re-renders.
  document.addEventListener('click', e => {
    if (e.target.closest?.('#gradeEditSubjects')) {
      state.pickerCollapsed = false;
      syncPickerCollapse();
      $('subjectPickerSection')?.scrollIntoView({ behavior: scrollMotion(), block: 'nearest' });
    }
  });
  $('subjectSummaryRow')?.addEventListener('click', e => {
    if (e.target.closest('#subjectSummaryEdit')) { state.pickerCollapsed = false; syncPickerCollapse(); }
  });
  $('collapsePickerBtn')?.addEventListener('click', () => { state.pickerCollapsed = true; syncPickerCollapse(); });

  // profile.subjects fan-out: every subject-projecting surface re-renders
  // when the saved subjects change (seeded so init doesn't double-render).
  _lastSubjectsSig = subjectsSig();
  AltioraState.subscribe(syncSubjectSurfaces);

  // Saved shortlist: persistent link + live count (kept in sync via the
  // state subscription so it reflects changes from anywhere).
  AltioraState.subscribe(syncShortlistSurfaces);
  syncShortlistSurfaces();

  // Interests: the pages that show them redraw when they change (seeded so init doesn't draw twice).
  _lastCandidateSig = (AltioraState.getCandidateFields() || []).join('|');   // seed so init doesn't double-render
  AltioraState.subscribe(syncCandidateFieldSurfaces);

  // Achievements log: the list is a direct projection of state, re-rendered
  // on every change (same anti-desync pattern as the fan-outs above).
  AltioraState.subscribe(renderAchievementsList);
  AltioraState.subscribe(updateStoryCount);
  updateStoryCount();
  wireAchievementsEvents();

  // Applying checklist: ticks persist in state, and the list re-projects on
  // every change (a shortlist edit adds/removes tasks without a reload).
  wireApplyingChecklist();
  wireBackupControls();
  AltioraGuide.init();
  AltioraDiscover.init();
  wireSharePanel();
  wireInterviewPractice();
  wireStatementDrafting();
  AltioraState.subscribe(syncStatementSurface);

  // Workspace home: the wordmark is the home control; delegated actions on the home panel.
  // The wordmark is now a plain link to the landing page (href="./") — no JS.
  // In-app home stays reachable via goHome() callers (Back).

  // App-wide back: the nav "← Back" control and the browser Back/Forward
  // buttons (and the mobile back gesture) all resolve through the router.
  $('navBack')?.addEventListener('click', appBack);
  window.addEventListener('popstate', e => {
    const route = e.state && e.state.altiora;
    if (!route) return;                       // not one of our entries — ignore
    _curIdx = (typeof e.state.idx === 'number') ? e.state.idx : 0;
    _restoringRoute = true;
    try { renderRoute(route); } finally { _restoringRoute = false; }
    updateBackControl();
    focusAfterBack();
  });
  document.addEventListener('click', e => { _pressed = openerOf(e.target.closest?.('button, a, summary')); }, true);

  // ── Entry router ─────────────────────────────────────────────
  // New students answer the first questions, then land on Home. Returning
  // students land on Home, or on the view a link asked for (?view=, ?field=).
  // Clear any history state carried across a reload so the first screen below
  // becomes the base app entry (idx 0) — no stale back-stack into pre-reload
  // views, and the first markRoute replaces rather than pushes.
  history.replaceState({}, '');

  const _profile = AltioraState.getProfile();
  const _savedSystem = _profile.qualificationSystem;
  // Apply the saved system globally up front so every screen renders in it.
  if (_savedSystem && qualificationMappings[_savedSystem]) applyProfileSystem(_savedSystem);

  // The landing page's strengths link: remember it, change nothing (see _strengthsLinkPending).
  if (window.sessionStorage.getItem('openStrengthsMode') === 'true') {
    window.sessionStorage.removeItem('openStrengthsMode');
    _strengthsLinkPending = true;
  }
  const _params = new URLSearchParams(window.location.search);
  // Only plain views: a step or a field needs more than its name.
  const _view = _params.get('view') === 'month' ? 'timeline' : _params.get('view') ?? '';
  if (/^[a-z]+$/.test(_view) && !['task', 'home', 'course'].includes(_view) && (_view === 'reverse' || $(`panel-${_view}`))) _linkedView = _view;
  const _kept = _profile.arrivedFrom?.split(':');   // the questions for it were begun and not finished
  _arrival = arrivalFrom(AltioraFirst.arrival(window.location.search)) ?? (_kept ? arrivalFrom({ kind: _kept[0], id: _kept[1] }) : null);
  if (_arrival && !AltioraFirst.arrival(window.location.search)) history.replaceState({}, '', `${window.location.pathname}?${_arrival.kind}=${_arrival.id}`);   // picked up again: a refresh keeps it too
  AltioraFirst.frame(_arrival?.kind ?? '', _arrival?.name);
  if (!_savedSystem && !AltioraState.getState().meta.hasOnboarded && !_profile.visitReason) startQuestions(early);
  else if (needsSystem(_profile)) showSystemSelect();
  else if (_arrival && _kept && (_profile.yearsUntilApplication == null || (_savedSystem && !_profile.subjects.length))) {
    // Part way through: the questions already answered go back underneath, so Back still reaches them.
    _firstVisit = true;
    showSystemSelect();
    showYearSelect();
    if (_profile.yearsUntilApplication != null) showSubjectOnboard({ grades: true });
  }
  else if (_profile.yearsUntilApplication == null) showYearSelect();
  else if (_arrival) finishOnboarding();   // straight to what they came for: nothing of Home underneath, so Back returns to that page
  // A new school year has started since the year group was set: ask, never advance it silently.
  // Someone whose entry year has arrived has left school: Home asks about results and starting instead.
  else if (yearNeedsConfirm(_profile) && !AltioraState.getJourney().answers[`finals:${_profile.entryYear}`] && !(_profile.entryYear && _profile.entryYear <= academicYearStart(_savedSystem).getFullYear())) showYearSelect({ confirm: true });
  else {
    showWorkspaceHome();
    if (_strengthsLinkPending || _linkedView) finishOnboarding();
  }

  // Deep link: ?field=cs (or a category) opens that Field Overview directly.
  const _fieldParam = _params.get('field');
  if (_fieldParam && resolveFieldId(_fieldParam)) {
    openFieldOverview(_fieldParam, { from: 'direct' });
  }
}

init();
if (window.AltioraBoot) window.AltioraBoot.ready();
else $('pageOpening')?.remove();   // boot.js itself didn't arrive
