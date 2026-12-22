// @ts-check
// The priority engine (priorities.js) and the plan generator
// (plan-templates.js): ranking order, insufficient data, which tests apply to
// which year, template selection, placeholders, windows and progress.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const P = require('../priorities.js');
/** @type {any} */ const Plans = require('../plan-templates.js');
const Counsel = require('../counsel.js');
/** @type {any} */ const T = require('../target-comparison.js');
/** @type {any} */ const Scales = require('../grade-scales.js');
/** @type {any} */ const R = require('../requirement-records.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');

const TODAY = '2026-12-22';
const CATS = /** @type {Record<string, any>} */ ({
  aLevel: { id: 'aLevel', label: 'A-Level', requirementType: 'qualification-grade' },
  ib: { id: 'ib', label: 'IB Diploma', requirementType: 'qualification-grade' },
  admissionsTests: { id: 'admissionsTests', label: 'Admissions tests', requirementType: 'admissions-test' },
});
const profileOf = (/** @type {any} */ p = {}) => ({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
  predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' }, currentGrades: {}, testPlans: [], ...p });
const CODES = ['Mathematics_Standard', 'Physics', 'Chemistry'];

/** A target with verified (or given) records, already compared with the profile. */
function target(/** @type {string} */ id, /** @type {Record<string, any>} */ entries, /** @type {any} */ profile = profileOf(), codes = CODES) {
  const course = { id, university: 'U', name: id };
  const records = Object.entries(entries).map(([cat, e]) => R.toRecord({ cycle: '2027', cycleLabel: '2027 entry', course, category: CATS[cat],
    entry: { status: 'verified', accepted: 'yes', sources: [{ url: `https://example.ac.uk/${id}`, label: 'Course page' }], lastVerified: '2026-10-19', sourceSnippet: 'q', ...e } }));
  return { id, name: id.toUpperCase(), result: T.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: [] }) };
}
const rank = (/** @type {any[]} */ targets, /** @type {any} */ o = {}) => P.rankPriorities({ targets, profile: profileOf(), years: 1, applicationYear: 2027, today: TODAY, deadlines: [], testInfo: admissionTestInfo, ...o });
const offer = (/** @type {string} */ typicalOffer, required = []) => ({ aLevel: { typicalOffer, subjects: { required } } });
const BIO = { name: 'Biology', code: 'Biology' };
const uses = (/** @type {string} */ code) => ({ admissionsTests: { codes: [code] } });

/* ─── Ranking ───────────────────────────────────────────────── */

test('ranking: score = impact × urgency × confidence, from the student’s own order', () => {
  const r = rank([target('a', offer('A*A*A')), target('b', { ...offer('A*A*A*'), ...uses('TMUA') }), target('c', offer('AAA', /** @type {any} */ ([BIO])))]);
  assert.equal(r.status, 'ranked');
  // grades: (5 + 4) × 2 × urgency 2 × 3 = 108; subjects: 3 × 2 × 3 × 3 = 54; TMUA, no plan: 4 × 2 × 2 × 2 = 32
  assert.deepEqual(r.priorities.map((/** @type {any} */ p) => [p.key, p.ranking.score]), [['grades', 108], ['subjects', 54], ['test:TMUA', 32]]);
  for (const p of r.priorities) {
    const k = p.ranking;
    assert.equal(k.score, k.impact * k.urgency * k.confidence);
    assert.equal(k.impact, k.impactParts.reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.weight * x.gap, 0));
    assert.ok(k.urgencyReason && k.confidenceReason && p.rationale && p.nextActions.length);
  }
  assert.deepEqual(r.priorities[0].targetIds, ['a', 'b']);
  assert.deepEqual(r.priorities[0].requirementIds, ['2027:a:aLevel', '2027:b:aLevel']);
});

test('ranking: moving a target up the list changes the order', () => {
  const bio = target('bio', offer('AAA', /** @type {any} */ ([BIO])));
  const ucat = target('ucat', uses('UCAT'), profileOf({ testPlans: [{ id: 't', test: 'UCAT', status: 'planned', targetDate: '2027-01-10' }] }));
  assert.deepEqual(rank([bio, ucat]).priorities.map((/** @type {any} */ p) => p.key), ['subjects', 'test:UCAT']);   // 5×2×3×3 = 90, 4×1×3×3 = 36
  const far = [target('x', offer('AAA')), target('y', offer('AAA')), target('z', offer('AAA'))];
  assert.deepEqual(rank([ucat, ...far, bio]).priorities.map((/** @type {any} */ p) => p.key), ['test:UCAT', 'subjects']);   // 45, then 1×2×3×3 = 18
});

test('ranking: at most three, ties broken the same way every time, input order of deadlines irrelevant', () => {
  const dl = (/** @type {string} */ id) => ({ id, title: id, date: '2027-01-05', courseId: null, done: false });
  const list = ['d', 'b', 'c', 'a'].map(dl);
  const one = rank([], { deadlines: list });
  assert.deepEqual(one.priorities.map((/** @type {any} */ p) => p.key), ['deadline:a', 'deadline:b', 'deadline:c']);
  assert.equal(one.ranked, 4);
  assert.deepEqual(rank([], { deadlines: [...list].reverse() }), one);
});

test('ranking: a target counts once however many of its subjects are missing', () => {
  const r = rank([target('a', offer('AAA', /** @type {any} */ ([BIO, { name: 'History', code: 'History' }])))]);
  assert.equal(r.priorities[0].ranking.impact, 10);
  assert.equal(r.priorities[0].title, 'Check your subject choices: Biology and History');
});

test('ranking: at risk counts half; an old check lowers confidence', () => {
  const atRisk = profileOf({ currentGrades: { Mathematics: 'A', Physics: 'B', Chemistry: 'A' } });
  const p = rank([target('a', offer('AAA'), atRisk)], { profile: atRisk }).priorities[0];
  assert.equal(p.ranking.impact, 5);
  assert.equal(p.ranking.confidence, 3);
  assert.equal(p.title, 'Bring your current grades in Physics up to your predictions');
  const old = rank([target('a', { aLevel: { typicalOffer: 'A*A*A', lastVerified: '2026-01-01' } })]).priorities[0];
  assert.equal(old.ranking.confidence, 2);
  assert.match(old.ranking.confidenceReason, /more than 180 days ago/);
});

test('IB: one priority for the points total, using the highest offer', () => {
  const ib = { qualificationSystem: 'IB', subjects: ['Physics HL'], predictedGrades: '36', currentGrades: {}, testPlans: [] };
  const r = rank([target('a', { ib: { overallScore: 38 } }, ib), target('b', { ib: { overallScore: 40 } }, ib)], { profile: ib });
  assert.equal(r.priorities[0].title, 'Raise your predicted IB total');
  assert.deepEqual(r.priorities[0].params, { points: { have: 36, need: 40 } });
  assert.ok(r.priorities[0].nextActions[0].includes('from 36 to 40'));
});

test('deadlines: the student’s own, within 90 days, not done, for a current target or none', () => {
  const t = [target('a', offer('AAA')), target('b', offer('AAA'))];
  const d = (/** @type {string} */ id, /** @type {any} */ o) => ({ id, title: id, date: '2027-01-10', courseId: null, done: false, ...o });
  const r = rank(t, { deadlines: [d('ok', { courseId: 'b' }), d('done', { done: true }), d('past', { date: '2026-12-21' }), d('far', { date: '2027-06-01' }), d('gone', { courseId: 'removed' })] });
  assert.deepEqual(r.priorities.map((/** @type {any} */ p) => p.key), ['deadline:ok']);
  assert.deepEqual([r.priorities[0].requirementIds, r.priorities[0].targetIds, r.priorities[0].ranking.score], [[], ['b'], 4 * 2 * 3 * 2]);
  assert.match(r.priorities[0].ranking.confidenceReason, /Altiora hasn’t checked it/);
});

/* ─── Not enough to rank ────────────────────────────────────── */

test('insufficient data: nothing is ranked, and the reasons are given', () => {
  assert.equal(rank([]).status, 'no-targets');
  const unverified = rank([target('a', { aLevel: { typicalOffer: 'A*A*A*', status: 'unverified' } }), target('b', { aLevel: { typicalOffer: 'A*A*A*', status: 'partial' } })]);
  assert.equal(unverified.status, 'insufficient');
  assert.deepEqual(unverified.priorities, []);
  assert.deepEqual(unverified.missing.map((/** @type {any} */ m) => [m.kind, m.targetId]), [['no-verified', 'a'], ['no-verified', 'b']]);

  const empty = profileOf({ subjects: [], predictedGrades: null });
  const blank = rank([target('a', offer('AAA', /** @type {any} */ ([BIO])), empty, [])], { profile: empty, years: null });
  assert.equal(blank.status, 'insufficient');
  assert.deepEqual(blank.missing.map((/** @type {any} */ m) => m.kind), ['subjects', 'grades', 'year']);

  const fine = rank([target('a', offer('AAA'))]);
  assert.equal(fine.status, 'nothing-to-rank');
  assert.deepEqual(fine.priorities, []);
});

/* ─── Year group and test windows ───────────────────────────── */

test('tests: only for the year before applying and the application year, and only while the window is open', () => {
  const at = (/** @type {string} */ code, /** @type {number | null} */ years, applicationYear = 2027, today = TODAY, more = {}) =>
    P.testAvailability({ test: code, info: admissionTestInfo[code], years, applicationYear, today, ...more }).reason;
  assert.deepEqual([3, 2, 1].map(y => at('UCAT', y)), ['later', 'later', 'ok']);
  assert.equal(at('UCAT', null), 'no-year');
  assert.equal(at('UCAT', 0, 2026, '2026-09-20'), 'ok');
  assert.equal(at('UCAT', 0, 2026), 'closed');
  assert.equal(at('TMUA', 0, 2026), 'closed');                                                // registration closed in September
  assert.equal(at('TMUA', 0, 2026, TODAY, { planStatus: 'registered' }), 'ok');               // the January sitting is still to come
  assert.equal(at('LNAT', 0, 2026), 'ok');
  assert.equal(at('LNAT', 0, 2026, '2027-02-01'), 'closed');
  assert.equal(at('STEP', 1), 'later');                                                       // sat after offers
  assert.equal(at('STEP', 0, 2026), 'ok');
  assert.equal(at('STEP', 0, 2026, '2027-06-01'), 'closed');
  assert.equal(at('LSAT', 0), 'unknown-test');
  const y11 = rank([target('a', uses('UCAT'))], { years: 2, applicationYear: 2028 });
  assert.deepEqual(y11.priorities, []);
  assert.deepEqual(y11.notRanked.map((/** @type {any} */ n) => n.kind), ['test-later']);
});

test('the test window table agrees with the windows in admissionTestInfo.js', () => {
  const M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const last = (/** @type {string} */ text) => { const all = [...text.toLowerCase().matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g)]; return M.indexOf(all[all.length - 1][1]) + 1; };
  for (const [code, end] of Object.entries(P.TEST_WINDOW_END)) {
    const info = admissionTestInfo[code];
    if (code === 'LNAT') { assert.match(info.typicalTestWindow, /later for most others/); continue; }
    assert.deepEqual(end, { register: last(info.typicalRegistrationWindow), sit: last(info.typicalTestWindow) }, code);
  }
});

/* ─── Plan templates ────────────────────────────────────────── */

const gradesPriority = { key: 'grades', type: 'grades', title: 'Raise your grades', requirementIds: ['2027:a:aLevel'], targetIds: ['a'],
  params: { subjects: [{ subject: 'Physics', have: 'B', need: 'A' }, { subject: 'Chemistry', have: 'C', need: 'A' }] } };
const testPriority = (/** @type {any} */ params) => ({ key: 'test:UCAT', type: 'test', title: 'Prepare for the UCAT', requirementIds: ['2027:a:admissionsTests'], targetIds: ['a'], params: { test: 'UCAT', planStatus: null, date: '', ...params } });
const ids = (/** @type {any[]} */ steps) => steps.map(s => s.key.split('#')[1]);
const gen = (/** @type {any} */ priority, /** @type {number | null} */ years = 1) => Plans.generatePlan({ priority, years, today: TODAY });

test('plans: the template follows the priority type; placeholders come from the profile', () => {
  const steps = gen(gradesPriority);
  assert.deepEqual(ids(steps), ['teacher:Physics', 'teacher:Chemistry', 'weak-topics', 'review-date', 'papers:Physics', 'papers:Chemistry', 'update']);
  assert.equal(steps[1].text, 'Ask your Chemistry teacher what you would need to show to move from C to A.');
  assert.equal(steps[2].text, 'List the topics you lose most marks on in Physics and Chemistry, and start with the weakest.');
  assert.deepEqual([steps[0].requirementIds, steps[0].targetIds, steps[0].priorityKey, steps[0].addedOn, steps[0].dueDate], [['2027:a:aLevel'], ['a'], 'grades', TODAY, '2027-01-05']);
  assert.deepEqual(gen(gradesPriority), steps);
  assert.deepEqual(gen({ ...gradesPriority, type: 'nope' }), []);
});

test('plans: steps fit the year group and the test plan', () => {
  assert.deepEqual(ids(gen(testPriority({}), 1)), ['read-official', 'add-plan', 'first-try', 'weekly', 'registration-dates', 'timed']);
  assert.deepEqual(ids(gen(testPriority({}), 0)), ['read-official', 'add-plan', 'register-now', 'first-try', 'weekly', 'timed']);
  assert.deepEqual(ids(gen(testPriority({ planStatus: 'registered' }), 0)), ['read-official', 'first-try', 'weekly', 'timed']);
  const subjects = { key: 'subjects', type: 'subjects', title: 't', requirementIds: [], targetIds: [], params: { missing: ['Biology'] } };
  assert.ok(ids(gen(subjects, 2)).includes('ask-choose') && !ids(gen(subjects, 2)).includes('ask-change'));
  assert.ok(ids(gen(subjects, 0)).includes('ask-change') && !ids(gen(subjects, 0)).includes('ask-choose'));
  assert.ok(gen(subjects, null).length > 0);
  assert.ok(gen(Plans.projectPlan('Engineering'), 1)[0].text.includes('in Engineering'));
  assert.deepEqual(ids(gen(Plans.projectPlan(), 0)), ['finish-one', 'finish', 'story']);
});

test('plans: nothing is due after the test or deadline, or before today', () => {
  const near = gen(testPriority({ planStatus: 'planned', date: '2027-01-20' }), 1);
  assert.ok(near.length && near.every((/** @type {any} */ s) => s.dueDate <= '2027-01-20'));
  const dl = (/** @type {string} */ date) => gen({ key: 'deadline:x', type: 'deadline', title: 't', requirementIds: [], targetIds: [], params: { deadline: 'Reference', date } });
  assert.deepEqual(dl('2027-03-01').map((/** @type {any} */ s) => s.dueDate), ['2027-02-08', '2027-02-15', '2027-02-22', '2027-02-28']);
  assert.ok(dl('2026-12-23').every((/** @type {any} */ s) => s.dueDate === TODAY));
  assert.ok(dl('2027-03-01')[0].text.includes('“Reference”'));
});

test('plans: 30 and 90-day windows and progress', () => {
  const steps = gen(gradesPriority).map((/** @type {any} */ s, /** @type {number} */ i) => ({ ...s, done: i === 0 || i === 4 }));
  assert.deepEqual(Plans.progress(steps), { 30: { done: 1, total: 4 }, 90: { done: 1, total: 3 } });
  assert.deepEqual(Plans.progress([]), { 30: { done: 0, total: 0 }, 90: { done: 0, total: 0 } });
  assert.equal(Plans.windowOf({ addedOn: '2026-12-22', dueDate: '2027-01-21' }), 30);
  assert.equal(Plans.windowOf({ addedOn: '2026-12-22', dueDate: '2027-01-22' }), 90);
});

test('application deadlines: one step, only in the application year, only for targets without a date', () => {
  const base = { targets: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], deadlines: [{ courseId: 'a' }], years: 0, applicationYear: 2026, today: TODAY };
  const p = P.deadlineCheck(base);
  assert.deepEqual(p.targetIds, ['b']);
  assert.match(gen(p, 0)[0].text, /official page for B,/);
  assert.equal(P.deadlineCheck({ ...base, years: 1 }), null);
  assert.equal(P.deadlineCheck({ ...base, today: '2027-02-01' }), null);
  assert.equal(P.deadlineCheck({ ...base, deadlines: [{ courseId: 'a' }, { courseId: 'b' }] }), null);
});

test('templates: no university, number, chance or requirement claim; unique step ids; every kind can be saved', () => {
  const courses = loadCourses();
  const unis = [...new Set(courses.map((/** @type {any} */ c) => c.university))];
  for (const [type, t] of Object.entries(Plans.TEMPLATES)) {
    const steps = /** @type {any[]} */ (/** @type {any} */ (t).steps);
    assert.equal(new Set(steps.map(s => s.id)).size, steps.length, type);
    for (const s of steps) {
      assert.ok(!unis.some(u => s.text.includes(u)), s.text);
// "linked requirement" points at a record; it claims nothing itself.
      assert.doesNotMatch(s.text.replace('linked requirement', ''), /\d|%|chance|likel|probab|guarantee|must\b|require|\bapp\b/i, `${type}/${s.id}`);
      assert.ok((s.days != null) !== (s.before != null) && (s.days ?? 1) >= 1 && (s.days ?? 1) <= 90, `${type}/${s.id}`);
    }
  }
  /** @type {any} */ const ctx = { window: { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\nthis.S = AltioraState;`, ctx);
  assert.deepEqual([...new Set(ctx.S.PLAN_TYPES)].sort(), [...new Set([...Plans.TYPES, 'suggested', 'own', ...Object.keys(Counsel.GUIDES)])].sort(), 'the templates, the task guides, accepted proposals and the student’s own');
});

test('grade shortfalls use the comparison’s own rule', () => {
  const s = Scales.shortfalls('UK_A_Level', { Mathematics: 'A', Physics: 'C', Chemistry: 'B' }, ['Mathematics', 'Physics', 'Chemistry'], ['A*', 'A', 'B']);
  assert.deepEqual(s, [{ subject: 'Mathematics', have: 'A', need: 'A*' }, { subject: 'Chemistry', have: 'B', need: 'A' }, { subject: 'Physics', have: 'C', need: 'B' }]);
});

/* ─── Whole catalogue ───────────────────────────────────────── */

test('every course: each priority comes only from verified records with a source; deterministic', () => {
  const config = loadConfig();
  const cycle = loadCycle(config.currentCycle);
  const profile = profileOf({ predictedGrades: { Mathematics: 'B', Physics: 'B', Chemistry: 'B' } });
  let n = 0;
  for (const c of loadCourses()) {
    const records = R.recordsFor({ config, cycle, course: c });
    const t = { id: c.id, name: c.name, result: T.compareTarget({ profile, target: c, records, studentCodes: CODES }) };
    const r = rank([t], { profile });
    assert.deepEqual(rank([t], { profile }), r);
    assert.ok(r.priorities.length <= 3);
    if (r.status !== 'ranked') assert.equal(r.priorities.length, 0);
    for (const p of r.priorities) {
      n++;
      assert.ok(p.requirementIds.length && p.links.length, c.id);
      for (const l of p.links) {
        const rec = records.find((/** @type {any} */ x) => x.id === l.requirementId);
        assert.equal(R.displayStatus(rec), 'verified');
        assert.match(l.sourceUrl, /^https?:\/\//);
      }
      assert.doesNotMatch([p.title, p.rationale, ...p.nextActions].join(' '), /undefined|null|\{|chance|likel|probab/i);
    }
  }
  assert.ok(n > 100, String(n));
});
