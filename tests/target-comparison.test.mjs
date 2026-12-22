// @ts-check
// A student's profile against one target's verified requirements
// (target-comparison.js), with the grade rules of grade-scales.js.
// Covers met, not met, at risk, insufficient data and unverified
// requirements for two grade scales: A-Level (grades) and IB (points).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const R = require('../requirement-records.js');
/** @type {any} */ const S = require('../grade-scales.js');
/** @type {any} */ const T = require('../target-comparison.js');
// state.js is a browser script: run it in a sandbox for its grade scales.
const stateCtx = /** @type {any} */ ({ window: { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } }, TextEncoder, console });
vm.createContext(stateCtx);
vm.runInContext(`${fs.readFileSync(new URL('../state.js', import.meta.url), 'utf8')}\nthis.AltioraState = AltioraState;`, stateCtx);
const State = stateCtx.AltioraState;

const SRC = [{ url: 'https://www.example.ac.uk/course', label: 'Official course page' }];
const course = { id: 'x-test', university: 'Example University', name: 'Engineering MEng' };
const CATS = /** @type {Record<string, any>} */ ({
  aLevel: { id: 'aLevel', label: 'A-Level', requirementType: 'qualification-grade' },
  ib: { id: 'ib', label: 'IB Diploma', requirementType: 'qualification-grade' },
  admissionsTests: { id: 'admissionsTests', label: 'Admissions tests', requirementType: 'admissions-test' },
  englishLanguage: { id: 'englishLanguage', label: 'English language', requirementType: 'language-test' },
  satAct: { id: 'satAct', label: 'SAT / ACT', requirementType: 'admissions-test' },
  otherQualifications: { id: 'otherQualifications', label: 'Other qualifications', requirementType: 'qualification-grade' },
});
/** A record for one category. @param {string} cat @param {any} entry */
const rec = (cat, entry) => R.toRecord({ cycle: '2027', cycleLabel: '2027 entry', course, category: CATS[cat], entry });
const checked = (/** @type {any} */ e) => ({ status: 'verified', sources: SRC, lastVerified: '2026-10-19', sourceSnippet: 'quoted', ...e });
const aLevel = (/** @type {any} */ e = {}) => rec('aLevel', checked({ accepted: 'yes', typicalOffer: 'A*AA',
  subjects: { required: [{ name: 'Mathematics', code: 'Mathematics_Standard' }, { name: 'Physics', code: 'Physics' }] }, ...e }));
const ib = (/** @type {any} */ e = {}) => rec('ib', checked({ accepted: 'yes', overallScore: 38,
  subjects: { required: [{ name: 'Mathematics', code: 'Mathematics_Standard' }], higherLevel: [{ name: 'Physics', code: 'Physics' }] }, ...e }));

const SUBJ = ['Mathematics', 'Physics', 'Chemistry'];
const ukProfile = (/** @type {any} */ p = {}) => ({ qualificationSystem: 'UK_A_Level', subjects: SUBJ,
  predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' }, currentGrades: {}, testPlans: [], ...p });
const ibProfile = (/** @type {any} */ p = {}) => ({ qualificationSystem: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry SL'],
  predictedGrades: '39', currentGrades: {}, testPlans: [], ...p });
const UK_CODES = ['Mathematics_Standard', 'Physics', 'Chemistry'];
const CODE_OF = { Mathematics: 'Mathematics_Standard', 'Further Mathematics': 'Mathematics_Advanced', Physics: 'Physics', Chemistry: 'Chemistry', Biology: 'Biology', 'Mathematics: Analysis and Approaches HL': 'Mathematics_Advanced', 'Physics HL': 'Physics', 'Chemistry SL': 'Chemistry' };
const IB_CODES = ['Mathematics_Advanced', 'Physics', 'Chemistry'];

/** @param {any} profile @param {any[]} records @param {any} [extra] */
const run = (profile, records, extra = {}) => T.compareTarget({ profile, target: { id: course.id, ...extra.target }, records,
  studentCodes: extra.codes ?? (profile.qualificationSystem === 'IB' ? IB_CODES : UK_CODES), studentHLCodes: extra.hl ?? ['Mathematics_Advanced', 'Physics'], codeOf: extra.codeOf ?? CODE_OF });
/** @param {any} result @param {string} part */
const byPart = (result, part) => result.checks.find((/** @type {any} */ c) => c.key.endsWith(`#${part}`));

// ── The grade rules ─────────────────────────────────────────────
test('grade-scales: the scales match the ones a student can save (state.js)', () => {
  for (const [sys, scale] of Object.entries(State.GRADE_SCALES)) assert.deepEqual(S.RULES[sys]?.scale, JSON.parse(JSON.stringify(scale)), sys);
  assert.deepEqual(Object.keys(S.RULES).sort(), Object.keys(State.GRADE_SCALES).sort());
});

test('grade-scales: an offer is read only when it is exactly grades on the scale', () => {
  assert.deepEqual(S.parseOffer('UK_A_Level', 'A*AA'), ['A*', 'A', 'A']);
  assert.deepEqual(S.parseOffer('UK_A_Level', 'AA*A'), ['A*', 'A', 'A']);   // best first
  assert.equal(S.parseOffer('UK_A_Level', 'EEE (published minimum: Grade E in three subjects)'), null);
  assert.equal(S.parseOffer('UK_A_Level', 'AA'), null);
  assert.equal(S.parseOffer('UK_A_Level', ''), null);
  assert.equal(S.parseOffer('IB', '38'), null);                                // IB offers are points
});

test('grade-scales: grade by grade, best first; too few grades is insufficient data', () => {
  assert.equal(S.compareGrades('UK_A_Level', ['A', 'A*', 'A'], ['A*', 'A', 'A']), 'met');
  assert.equal(S.compareGrades('UK_A_Level', ['A*', 'A*', 'B'], ['A*', 'A', 'A']), 'not-met');
  assert.equal(S.compareGrades('UK_A_Level', ['A*', 'A*'], ['A*', 'A', 'A']), 'insufficient-data');
  assert.equal(S.comparePoints(38, 38), 'met');
  assert.equal(S.comparePoints(37, 38), 'not-met');
  assert.equal(S.comparePoints(null, 38), 'insufficient-data');
  assert.equal(S.parsePoints('IB', '50'), null);   // outside 24–45
  assert.equal(S.parsePoints('IB', '39'), 39);
});

// ── A-Level ─────────────────────────────────────────────────────
test('A-Level: met — predicted grades meet the offer; subjects present', () => {
  const r = run(ukProfile(), [aLevel()]);
  assert.equal(byPart(r, 'offer').status, 'met');
  assert.equal(byPart(r, 'offer').required, 'A*AA');
  assert.equal(byPart(r, 'subject:Physics').status, 'met');
  assert.equal(byPart(r, 'offer').requirementId, '2027:x-test:aLevel');
  assert.equal(byPart(r, 'offer').sourceUrl, SRC[0].url);
});

test('A-Level: not met — predicted grades below the offer; a required subject missing', () => {
  const r = run(ukProfile({ predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'B' } }), [aLevel()], { codes: ['Mathematics_Standard', 'Chemistry'] });
  assert.equal(byPart(r, 'offer').status, 'not-met');
  assert.equal(byPart(r, 'subject:Physics').status, 'not-met');
  assert.equal(byPart(r, 'subject:Mathematics_Standard').status, 'met');
});

test('A-Level: at risk — predicted meets the offer, current grades do not', () => {
  const r = run(ukProfile({ currentGrades: { Mathematics: 'A', Physics: 'B', Chemistry: 'B' } }), [aLevel()]);
  assert.equal(byPart(r, 'offer').status, 'at-risk');
  assert.match(byPart(r, 'offer').yours, /current ABB/);
  // Too few current grades entered: no "at risk", it stays met.
  const partial = run(ukProfile({ currentGrades: { Physics: 'C' } }), [aLevel()]);
  assert.equal(byPart(partial, 'offer').status, 'met');
});

test('A-Level: insufficient data — missing predicted grades or subjects, never "not met"', () => {
  const none = run(ukProfile({ predictedGrades: {} }), [aLevel()]);
  assert.equal(byPart(none, 'offer').status, 'insufficient-data');
  const two = run(ukProfile({ predictedGrades: { Mathematics: 'A*', Physics: 'A*' } }), [aLevel()]);
  assert.equal(byPart(two, 'offer').status, 'insufficient-data');
  const noSubjects = run(ukProfile({ subjects: [], predictedGrades: {} }), [aLevel()], { codes: [] });
  for (const c of noSubjects.checks) assert.equal(c.status, 'insufficient-data', c.key);
});

test('A-Level: unverified and needs-review records give no status and are listed', () => {
  const unverified = rec('aLevel', { status: 'unverified', typicalOffer: 'AAA' });
  const partial = rec('aLevel', checked({ status: 'partial', accepted: 'yes', typicalOffer: 'AAA' }));
  for (const record of [unverified, partial]) {
    const r = run(ukProfile(), [record]);
    assert.equal(r.checks.length, 0);
    assert.deepEqual(r.unverified.map((/** @type {any} */ u) => u.requirementId), ['2027:x-test:aLevel']);
  }
  // A "verified" row without a source or a date is not verified.
  const noSource = rec('aLevel', { status: 'verified', accepted: 'yes', typicalOffer: 'AAA', lastVerified: '2026-10-19' });
  assert.equal(run(ukProfile(), [noSource]).checks.length, 0);
});

test('A-Level: an offer in words and a further condition are listed, not compared', () => {
  const r = run(ukProfile(), [aLevel({ typicalOffer: 'EEE (published minimum)', detail: 'Must include grade A in Mathematics.' })]);
  assert.equal(byPart(r, 'offer'), undefined);
  assert.deepEqual(r.notCompared.map((/** @type {any} */ n) => n.text), ['Offer stated in words: EEE (published minimum)', 'Further condition: Must include grade A in Mathematics.']);
});

// ── IB ──────────────────────────────────────────────────────────
test('IB: met and not met on the points total; HL subjects', () => {
  assert.equal(byPart(run(ibProfile(), [ib()]), 'offer').status, 'met');
  assert.equal(byPart(run(ibProfile({ predictedGrades: '37' }), [ib()]), 'offer').status, 'not-met');
  assert.equal(byPart(run(ibProfile(), [ib()]), 'hl:Physics').status, 'met');
  assert.equal(byPart(run(ibProfile(), [ib()], { hl: ['Mathematics_Advanced'] }), 'hl:Physics').status, 'not-met');
  // HL Maths AA satisfies a "Mathematics" requirement (ib-hl.js).
  assert.equal(byPart(run(ibProfile(), [ib()]), 'subject:Mathematics_Standard').status, 'met');
});

test('IB: insufficient data — no total; HL grade conditions need HL grades the profile does not hold', () => {
  assert.equal(byPart(run(ibProfile({ predictedGrades: null }), [ib()]), 'offer').status, 'insufficient-data');
  const hl = byPart(run(ibProfile(), [ib({ detail: '776 at HL' })]), 'hl-grades');
  assert.equal(hl.status, 'insufficient-data');
  assert.equal(hl.required, '776 at HL');
});

test('IB: never "at risk" from grades (current grades are per subject, the offer a total)', () => {
  const r = run(ibProfile({ currentGrades: { 'Physics HL': '3' } }), [ib()]);
  assert.equal(byPart(r, 'offer').status, 'met');
});

test('IB: an unverified record is listed and gives no status; the A-Level record is not the IB student\'s', () => {
  const r = run(ibProfile(), [rec('ib', { status: 'unverified' }), aLevel()]);
  assert.equal(r.checks.length, 0);
  assert.deepEqual(r.unverified.map((/** @type {any} */ u) => u.category), ['ib']);
});

// ── Tests and text ──────────────────────────────────────────────
test('admissions tests: taken → met, planned → at risk, no plan → insufficient data, optional → listed', () => {
  const tests = rec('admissionsTests', checked({ items: ['ESAT required'], codes: ['ESAT', 'STEP'] }));
  const target = { admissionTestRelations: { STEP: 'optional-lower-offer' } };
  const taken = run(ukProfile({ testPlans: [{ id: 't', test: 'ESAT', status: 'taken', targetDate: '' }] }), [tests], { target });
  assert.equal(byPart(taken, 'test:ESAT').status, 'met');
  for (const status of ['considering', 'planned', 'registered']) {
    const r = run(ukProfile({ testPlans: [{ id: 't', test: 'ESAT', status, targetDate: '2027-10-10' }] }), [tests], { target });
    assert.equal(byPart(r, 'test:ESAT').status, 'at-risk', status);
  }
  const none = run(ukProfile(), [tests], { target });
  assert.equal(byPart(none, 'test:ESAT').status, 'insufficient-data');
  assert.equal(byPart(none, 'test:STEP'), undefined);
  assert.match(none.notCompared[0].text, /^STEP: optional/);
});

test('records about another route in are left out: SAT/ACT and other qualifications for an A-Level student', () => {
  const extra = [rec('satAct', checked({ items: [{ label: 'SAT', value: '1500' }] })), rec('otherQualifications', { status: 'unverified' })];
  const uk = run(ukProfile(), [aLevel(), ...extra]);
  assert.deepEqual(uk.unverified, []);
  assert.deepEqual(uk.notCompared, []);
  const ap = run({ qualificationSystem: 'US_AP', subjects: [], predictedGrades: {}, currentGrades: {}, testPlans: [] }, [aLevel(), ...extra]);
  assert.deepEqual(ap.checks, []);
  assert.deepEqual(ap.unverified.map((/** @type {any} */ u) => u.category), ['otherQualifications']);
  assert.deepEqual(ap.notCompared.map((/** @type {any} */ u) => u.category), ['satAct']);
});

test('verified text-only requirements are listed with their source, never compared', () => {
  const r = run(ukProfile(), [rec('englishLanguage', checked({ items: ['IELTS 7.5'] }))]);
  assert.equal(r.checks.length, 0);
  assert.equal(r.notCompared[0].requirementId, '2027:x-test:englishLanguage');
  assert.equal(r.notCompared[0].sourceUrl, SRC[0].url);
});

// ── Whole catalogue ─────────────────────────────────────────────
test('every status in the catalogue comes from a verified record with a source and a date; deterministic', () => {
  const config = loadConfig();
  const cycle = loadCycle(config.currentCycle);
  const profiles = [ukProfile(), ibProfile(), ukProfile({ subjects: [], predictedGrades: {} }), { qualificationSystem: 'HK_DSE', subjects: [], predictedGrades: {}, currentGrades: {}, testPlans: [] }];
  let n = 0;
  for (const c of loadCourses()) {
    const records = R.recordsFor({ config, cycle, course: c });
    const byId = new Map(records.map((/** @type {any} */ r) => [r.id, r]));
    for (const profile of profiles) {
      const a = run(profile, records, { target: c });
      const b = run(profile, records, { target: c });
      assert.deepEqual(a, b);
      for (const ch of a.checks) {
        n++;
        assert.equal(R.displayStatus(byId.get(ch.requirementId)), 'verified', ch.key);
        assert.ok(/^https?:\/\//.test(ch.sourceUrl) && /^\d{4}-\d{2}-\d{2}$/.test(ch.lastChecked), ch.key);
        assert.ok(T.STATUSES.includes(ch.status));
      }
      // Missing data is never "not met".
      if (!profile.subjects.length) assert.ok(a.checks.every((/** @type {any} */ ch) => ch.status !== 'not-met'), c.id);
    }
  }
  assert.ok(n > 500, `only ${n} checks`);
});

// ── Subject rules ───────────────────────────────────────────────
/** @param {any} rule @param {any} [profile] @param {any} [extra] */
const ruled = (rule, profile = ukProfile(), extra = {}) => { const ib_ = profile.qualificationSystem === 'IB'; const c = byPart(run(profile, [(ib_ ? ib : aLevel)({ rules: [{ quote: 'q', ...rule }] })], extra), 'rule:0'); return [c.status, c.required, c.gap]; };
const M = 'Mathematics_Standard', FM = 'Mathematics_Advanced';

test('rules: one of a list, two of a list, and grades in named subjects', () => {
  assert.deepEqual(ruled({ take: 1, of: ['Biology', 'Physics'] }), ['met', 'Biology or Physics', null]);
  assert.deepEqual(ruled({ take: 1, of: ['Biology', 'Geography'] }), ['not-met', 'Biology or Geography', { kind: 'subject', code: '', from: ['Biology', 'Geography'], take: 1, name: 'Biology or Geography', higherLevel: false }]);
  assert.deepEqual(ruled({ take: 2, of: ['Biology', 'Physics', 'Geography'] })[2].name, 'one more of Biology or Geography');
  assert.deepEqual(ruled({ take: 1, of: [M], grades: ['A*'] }).slice(0, 2), ['met', 'A* in Mathematics']);
  assert.deepEqual(ruled({ take: 1, of: ['Physics'], grades: ['A*'] })[2], { kind: 'grades', subjects: [{ subject: 'Physics', have: 'A', need: 'A*' }], named: true });
  // A*A in either order: the better grade is set against the higher one.
  assert.deepEqual(ruled({ take: 2, of: [M, 'Physics'], grades: ['A', 'A*'] }).slice(0, 2), ['met', 'AA* in Mathematics and Physics, in either order']);
  // The best of several counts.
  assert.equal(ruled({ take: 1, of: ['Chemistry', M], grades: ['A*'] })[0], 'met');
});

test('rules: what can’t be known is a question, never "not met"', () => {
  assert.equal(ruled({ take: 1, of: ['Biology'], also: ['Geology'] })[0], 'insufficient-data');
  assert.deepEqual(ruled({ take: 1, of: [FM], when: 'if your school offers it' }).slice(0, 2), ['insufficient-data', 'Further Mathematics, if your school offers it']);
  assert.equal(ruled({ take: 1, of: [M], grades: ['A*'], also: ['AS Mathematics at A'] }, ukProfile({ predictedGrades: { Mathematics: 'B', Physics: 'A', Chemistry: 'A' } }))[0], 'insufficient-data');
  // No grade entered, no subjects entered, or a subject Altiora doesn't recognise.
  assert.equal(ruled({ take: 1, of: [M], grades: ['A'] }, ukProfile({ predictedGrades: {} }))[0], 'insufficient-data');
  assert.equal(ruled({ take: 1, of: ['Biology'] }, ukProfile({ subjects: [] }))[0], 'insufficient-data');
  assert.equal(ruled({ take: 1, of: ['Biology'] }, ukProfile(), { codeOf: {} })[0], 'insufficient-data');
});

test('rules: IB counts Higher Level subjects only, and higher maths stands in for maths', () => {
  assert.deepEqual(ruled({ take: 1, of: [M, 'Biology'] }, ibProfile()).slice(0, 2), ['met', 'Mathematics or Biology at Higher Level']);
  assert.equal(ruled({ take: 1, of: ['Chemistry', 'Biology'] }, ibProfile())[0], 'not-met', 'Chemistry is at Standard Level');
  // At A-Level, Further Mathematics is never read as the Mathematics grade when both are taken.
  const both = ukProfile({ subjects: ['Mathematics', 'Further Mathematics', 'Physics'], predictedGrades: { Mathematics: 'A', 'Further Mathematics': 'A*', Physics: 'A' } });
  assert.equal(ruled({ take: 1, of: [M], grades: ['A*'] }, both, { codes: [M, FM, 'Physics'] })[0], 'not-met');
});

test('rules: read from a partly checked row, they are provisional like the rest of it', () => {
  const r = run(ukProfile(), [rec('aLevel', { ...checked({ accepted: 'yes', typicalOffer: 'AAA', rules: [{ take: 1, of: ['Biology'], quote: 'q' }] }), status: 'partial' })]);
  assert.equal(r.checks.length, 0);
  assert.equal(r.provisional.find((/** @type {any} */ c) => /#rule:0$/.test(c.key)).status, 'not-met');
});
