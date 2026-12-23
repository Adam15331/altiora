// @ts-check
// The student data layer (state.js): the profile model and its setters,
// targets (order and the student's own labels), the student's own deadlines,
// schema versions and migration, recovery from an unreadable save, and plan
// files that are invalid, partial, old or from a newer version. Plus the
// rule that decides when a target may show a verdict (requirements-view.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
const RV = require('../requirements-view.js');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const KEY = 'altiora_state_v1';

/** A fresh AltioraState in a sandbox with an in-memory localStorage. */
function loadState(/** @type {Record<string, string>} */ initial = {}) {
  const store = new Map(Object.entries(initial));
  let writes = 0;
  const localStorage = {
    getItem: (/** @type {string} */ k) => (store.has(k) ? store.get(k) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => { if (k === KEY) writes += 1; store.set(k, String(v)); },
    removeItem: (/** @type {string} */ k) => { store.delete(k); },
  };
  /** @type {any} */
  const ctx = { window: { localStorage }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${read('state.js')}\nthis.AltioraState = AltioraState;`, ctx);
  return { S: ctx.AltioraState, store, writes: () => writes };
}
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const stored = (/** @type {Map<string, string>} */ store) => JSON.parse(/** @type {string} */ (store.get(KEY)));

/** A plan with something in every part, the new fields included. */
function fillAll(/** @type {any} */ S) {
  S.setStage('building');
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
    predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' },
    yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-10-01T09:00:00.000Z' });
  S.setCurrentGrade('Mathematics', 'A');
  S.setCurrentGrade('Physics', 'B');
  S.addTestPlan({ test: 'ESAT', status: 'registered', targetDate: '2026-10-14' });
  S.addTestPlan({ test: 'SAT', status: 'considering' });
  S.setNotes('Ask about the reference — “early” please. 漢字');
  S.addCandidateField('engineering');
  S.addToShortlist('uk-maths-durham');
  S.addToShortlist('uk-maths-oxford');
  S.addToShortlist('uk-engineering-imperial');
  S.setTargetTag('uk-maths-oxford', 'dream');
  S.setTargetTag('uk-maths-durham', 'likely');
  S.addDeadline({ title: 'School reference request', date: '2026-09-30', courseId: 'uk-maths-durham' });
  S.addDeadline({ title: 'Open day', date: '2026-06-20' });
  S.addAchievement({ type: 'project', title: 'Robotics club', situation: 's', whatIDid: 'w' });
  S.setStatementDraft('q1', 'I want to study engineering because');
  S.setApplicationTask('test-reg:ESAT+TMUA+TARA', true);
  S.setOnboarded(true);
}

/** A plan file around a state object, with a correct checksum. */
function fileFor(/** @type {any} */ S, /** @type {any} */ inner, schemaVersion = 8) {
  const raw = JSON.stringify(inner);
  return JSON.stringify({ app: 'altiora', kind: 'plan', schemaVersion, exportedAt: '2026-12-01T10:00:00.000Z',
    data: { [KEY]: raw }, checksum: { algorithm: 'SHA-256', value: S.sha256Hex(raw) } });
}

/* ─── Profile model ─────────────────────────────────────────── */

test('a fresh state carries the schema version and empty new fields', () => {
  const { S, store } = loadState();
  const st = S.getState();
  assert.equal(st.schemaVersion, 8);
  assert.equal(S.SCHEMA_VERSION, 8);
  assert.deepEqual(plain(st.profile.currentGrades), {});
  assert.deepEqual(plain(st.profile.testPlans), []);
  assert.equal(st.profile.notes, '');
  assert.deepEqual(plain(st.targetTags), {});
  assert.deepEqual(plain(st.deadlines), []);
  assert.equal(stored(store).schemaVersion, 8, 'first open saves the versioned shape');
});

test('current grades come only from the curriculum’s own scale', () => {
  const { S } = loadState();
  assert.equal(S.setCurrentGrade('Mathematics', 'A'), false, 'no curriculum yet: nothing to check against');
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics'] });
  assert.equal(S.setCurrentGrade('Mathematics', 'A*'), true);
  for (const bad of ['A**', '7', 'a', ' A', 'Distinction', 5]) assert.equal(S.setCurrentGrade('Physics', bad), false, String(bad));
  assert.deepEqual(plain(S.getProfile().currentGrades), { Mathematics: 'A*' });
  assert.equal(S.setCurrentGrade('Mathematics', ''), true, 'empty clears');
  assert.deepEqual(plain(S.getProfile().currentGrades), {});
  // Every curriculum has its own list.
  const cases = { IB: ['7', '8'], US_AP: ['5', '6'], SG_A_Level: ['U', 'A*'], HK_DSE: ['5**', '6'] };
  for (const [sys, [good, bad]] of Object.entries(cases)) {
    const { S: T } = loadState();
    T.setProfile({ qualificationSystem: sys, subjects: ['X'] });
    assert.equal(T.setCurrentGrade('X', good), true, `${sys} ${good}`);
    assert.equal(T.setCurrentGrade('X', bad), false, `${sys} ${bad}`);
  }
});

test('changing curriculum clears current grades; dropping a subject drops its grade', () => {
  const { S } = loadState();
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics'] });
  S.setCurrentGrade('Mathematics', 'A');
  S.setCurrentGrade('Physics', 'B');
  S.setProfile({ subjects: ['Mathematics'] });
  assert.deepEqual(plain(S.getProfile().currentGrades), { Mathematics: 'A' });
  S.setProfile({ qualificationSystem: 'IB' });
  assert.deepEqual(plain(S.getProfile().currentGrades), {});
});

test('test plans: add, edit and remove, from the controlled lists only', () => {
  const { S } = loadState();
  assert.equal(S.addTestPlan({ test: 'MADE-UP' }), null);
  assert.equal(S.addTestPlan({ test: 'SAT', status: 'hoping' }), null);
  assert.equal(S.addTestPlan({ test: 'SAT', targetDate: '2026-02-30' }), null, 'not a real date');
  assert.equal(S.addTestPlan({ test: 'SAT', targetDate: '14/10/2026' }), null, 'not YYYY-MM-DD');
  const id = S.addTestPlan({ test: 'UCAT' });
  assert.ok(id);
  assert.deepEqual(plain(S.getTestPlans()), [{ id, test: 'UCAT', status: 'considering', targetDate: '' }]);
  assert.equal(S.updateTestPlan(id, { status: 'registered', targetDate: '2026-08-01' }), true);
  assert.equal(S.updateTestPlan(id, { status: 'nope' }), false);
  assert.equal(S.updateTestPlan(id, { test: 'GRE' }), false);
  assert.equal(S.updateTestPlan('missing', { status: 'taken' }), false);
  assert.deepEqual(plain(S.getTestPlans()), [{ id, test: 'UCAT', status: 'registered', targetDate: '2026-08-01' }]);
  assert.equal(S.updateTestPlan(id, { targetDate: '' }), true, 'the date can be cleared');
  assert.equal(S.removeTestPlan(id), true);
  assert.equal(S.removeTestPlan(id), false);
  assert.deepEqual(plain(S.getTestPlans()), []);
  // SAT and the admissions tests on Altiora's courses are all on the list.
  const ids = S.TESTS.map((/** @type {any} */ t) => t.id);
  for (const t of ['SAT', 'ACT', 'UCAT', 'LNAT', 'TMUA', 'ESAT', 'TARA', 'STEP']) assert.ok(ids.includes(t), t);
});

test('notes are kept verbatim and cut at the limit', () => {
  const { S } = loadState();
  S.setNotes('  spaced  ');
  assert.equal(S.getProfile().notes, '  spaced  ');
  S.setNotes('x'.repeat(S.NOTES_MAX + 50));
  assert.equal(S.getProfile().notes.length, S.NOTES_MAX);
  S.setNotes(null);
  assert.equal(S.getProfile().notes, '');
});

test('the grade scales match main.js, and the IB total stays 24–45', () => {
  const { S } = loadState();
  const main = read('main.js');
  const block = /const GRADE_SCALES = \{([\s\S]*?)\n\};/.exec(main)?.[1] ?? '';
  for (const sys of ['UK_A_Level', 'SG_A_Level', 'HK_DSE', 'US_AP']) {
    const m = new RegExp(`${sys}:\\s*\\[([^\\]]*)\\]`).exec(block);
    assert.ok(m, sys);
    const list = [...(m?.[1] ?? '').matchAll(/'([^']+)'/g)].map(x => x[1]);
    assert.deepEqual(plain(S.GRADE_SCALES[sys]), list, sys);
  }
  assert.equal(S.IB_TOTAL_MIN, 24);
  assert.equal(S.IB_TOTAL_MAX, 45);
  assert.match(main, /n >= 24 && n <= 45/);
});

/* ─── Targets ────────────────────────────────────────────────── */

test('targets: add, no duplicates, label, reorder and remove', () => {
  const { S } = loadState();
  S.addToShortlist('a'); S.addToShortlist('b'); S.addToShortlist('c'); S.addToShortlist('a');
  S.addToShortlist(''); S.addToShortlist(/** @type {any} */ (42));
  assert.deepEqual(plain(S.getShortlist()), ['a', 'b', 'c']);
  // Labels: the student's own, from the list, only on targets.
  assert.equal(S.setTargetTag('b', 'dream'), true);
  assert.equal(S.setTargetTag('b', 'safety'), false);
  assert.equal(S.setTargetTag('not-a-target', 'reach'), false);
  assert.deepEqual(plain(S.getTargetTags()), { b: 'dream' });
  // Move up / down, with the ends as limits.
  assert.equal(S.moveTarget('c', -1), true);
  assert.deepEqual(plain(S.getShortlist()), ['a', 'c', 'b']);
  assert.equal(S.moveTarget('a', -1), false);
  assert.equal(S.moveTarget('b', 1), false);
  assert.equal(S.moveTarget('zzz', 1), false);
  // Reorder must name exactly the current targets.
  assert.equal(S.reorderTargets(['b', 'a']), false);
  assert.equal(S.reorderTargets(['b', 'a', 'a']), false);
  assert.equal(S.reorderTargets(['b', 'a', 'x']), false);
  assert.equal(S.reorderTargets(['b', 'a', 'c']), true);
  assert.deepEqual(plain(S.getShortlist()), ['b', 'a', 'c']);
  // Removing a target drops its label; clearing a label leaves the target.
  S.removeFromShortlist('b');
  assert.deepEqual(plain(S.getTargetTags()), {});
  S.setTargetTag('a', 'likely');
  S.setTargetTag('a', '');
  assert.deepEqual(plain(S.getTargetTags()), {});
  S.setTargetTag('c', 'reach');
  S.removeCourseIds(['c']);
  assert.deepEqual(plain(S.getTargetTags()), {}, 'retired-course Dismiss drops the label too');
});

test('a target is a course id only: nothing from the course record is stored', () => {
  const { S, store } = loadState();
  S.addToShortlist('uk-maths-durham');
  S.setTargetTag('uk-maths-durham', 'reach');
  const st = stored(store);
  assert.deepEqual(st.shortlist, ['uk-maths-durham']);
  assert.deepEqual(st.targetTags, { 'uk-maths-durham': 'reach' });
  assert.doesNotMatch(JSON.stringify(st), /Durham University|aLevel|lastVerified|grades/);
});

/* ─── Deadlines ──────────────────────────────────────────────── */

test('the student’s own deadlines: add, edit, tick and remove', () => {
  const { S } = loadState();
  assert.equal(S.addDeadline({ title: '   ', date: '2026-09-30' }), null);
  assert.equal(S.addDeadline({ title: 'Ref', date: '2026-13-01' }), null);
  assert.equal(S.addDeadline({ title: 'Ref' }), null);
  const id = S.addDeadline({ title: '  Reference request  ', date: '2026-09-30', courseId: 'uk-maths-durham', done: true });
  assert.ok(id);
  assert.deepEqual(plain(S.getDeadlines()), [{ id, title: 'Reference request', date: '2026-09-30', courseId: 'uk-maths-durham', done: false, owner: 'me' }]);
  assert.equal(S.updateDeadline(id, { done: true }), true);
  assert.equal(S.updateDeadline(id, { date: 'soon' }), false);
  assert.equal(S.updateDeadline(id, { title: '' }), false);
  assert.equal(S.getDeadlines()[0].done, true);
  assert.equal(S.getDeadlines()[0].date, '2026-09-30');
  const long = S.addDeadline({ title: 'x'.repeat(500), date: '2027-01-01' });
  assert.equal(S.getDeadlines().find((/** @type {any} */ d) => d.id === long).title.length, S.DEADLINE_TITLE_MAX);
  assert.equal(S.removeDeadline(id), true);
  assert.equal(S.removeDeadline(id), false);
  assert.equal(S.getDeadlines().length, 1);
});

/* ─── Persistence and recovery ───────────────────────────────── */

test('everything survives a reload', () => {
  const a = loadState();
  fillAll(a.S);
  const b = loadState(Object.fromEntries(a.store));
  const strip = (/** @type {any} */ s) => ({ ...plain(s), meta: { ...s.meta, lastVisit: null } });
  assert.deepEqual(strip(b.S.getState()), strip(a.S.getState()));
});

test('an unreadable save is never overwritten: the student downloads it, restores a file or starts again', () => {
  for (const raw of ['{"profile": {', 'not json', '[]', '"a string"', 'null', '{"schemaVersion": "three"}', '{"schemaVersion": 2.5}']) {
    const { S, store, writes } = loadState({ [KEY]: raw });
    assert.deepEqual(plain(S.loadProblem()), { kind: 'unreadable' }, raw);
    assert.equal(S.damagedSave(), raw);
    // The page keeps working on a clean in-memory plan…
    S.setStage('choosing');
    S.addToShortlist('uk-maths-durham');
    S.setNotes('hello');
    assert.equal(S.getShortlist().length, 1);
    // …but nothing is written over the saved data.
    assert.equal(store.get(KEY), raw, raw);
    assert.equal(writes(), 0, raw);
    // Starting again is the student's choice, and only then is anything written.
    S.startAgain();
    assert.equal(S.loadProblem(), null);
    assert.equal(S.damagedSave(), null);
    assert.equal(stored(store).schemaVersion, 8);
    assert.deepEqual(stored(store).shortlist, []);
  }
});

test('a save from a newer version is kept untouched and reported as newer', () => {
  const future = JSON.stringify({ schemaVersion: 99, profile: { stage: 'applying' }, shortlist: ['x'] });
  const { S, store } = loadState({ [KEY]: future });
  assert.deepEqual(plain(S.loadProblem()), { kind: 'newer' });
  S.addToShortlist('uk-maths-durham');
  assert.equal(store.get(KEY), future);
});

test('restoring a plan file is also a way out of an unreadable save', () => {
  const a = loadState();
  fillAll(a.S);
  const file = JSON.stringify(a.S.exportBackup());
  const { S, store } = loadState({ [KEY]: '{broken' });
  assert.equal(S.importBackup(file).ok, true);
  assert.equal(S.loadProblem(), null);
  assert.deepEqual(stored(store).shortlist, ['uk-maths-durham', 'uk-maths-oxford', 'uk-engineering-imperial']);
});

test('a readable save with wrong types loads with safe defaults instead of failing', () => {
  const odd = JSON.stringify({
    profile: { stage: 'flying', qualificationSystem: 'UK_A_Level', subjects: 'Maths', interests: null,
      candidateFields: [1, 'cs'], predictedGrades: { Mathematics: 'A*', Physics: 'Z' },
      currentGrades: { Mathematics: 'A', Physics: 'banana' }, testPlans: [{ test: 'SAT', status: 'nope', targetDate: 'x' }, { test: 'GRE' }],
      notes: 42, yearsUntilApplication: 9 },
    shortlist: ['a', 'a', 7, 'b'], targetTags: { a: 'dream', b: 'safety', z: 'reach' },
    deadlines: [{ title: 'Ok', date: '2026-01-31' }, { title: 'Bad', date: 'tomorrow' }], meta: 'x',
  });
  const { S } = loadState({ [KEY]: odd });
  assert.equal(S.loadProblem(), null);
  const st = S.getState();
  assert.equal(st.profile.stage, null);
  assert.deepEqual(plain(st.profile.subjects), []);
  assert.deepEqual(plain(st.profile.interests), []);
  assert.deepEqual(plain(st.profile.candidateFields), ['cs']);
  assert.deepEqual(plain(st.profile.predictedGrades), { Mathematics: 'A*' });
  assert.deepEqual(plain(st.profile.currentGrades), { Mathematics: 'A' });
  assert.equal(st.profile.testPlans.length, 1);
  assert.equal(st.profile.testPlans[0].status, 'considering');
  assert.equal(st.profile.testPlans[0].targetDate, '');
  assert.equal(st.profile.notes, '');
  assert.equal(st.profile.yearsUntilApplication, null);
  assert.deepEqual(plain(st.shortlist), ['a', 'b']);
  assert.deepEqual(plain(st.targetTags), { a: 'dream' });
  assert.equal(st.deadlines.length, 1);
  assert.equal(st.meta.hasOnboarded, false);
});

test('a version-2 save (no version field) migrates to version 3 with nothing lost', () => {
  const v2 = { profile: { stage: 'choosing', qualificationSystem: 'IB', subjects: ['Physics HL'], predictedGrades: '38',
    interests: [], candidateFields: ['physics'], achievements: [], applicationTasks: { t: true }, interviewPractice: {},
    statementDrafts: { q1: 'a', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: null },
  shortlist: ['uk-physics-durham'], progress: {}, meta: { firstVisit: 'x', lastVisit: 'y', hasOnboarded: true } };
  const { S, store } = loadState({ [KEY]: JSON.stringify(v2) });
  assert.equal(S.loadProblem(), null);
  const st = stored(store);
  assert.equal(st.schemaVersion, 8);
  assert.equal(st.profile.predictedGrades, '38');
  assert.deepEqual(st.shortlist, ['uk-physics-durham']);
  assert.deepEqual(st.profile.applicationTasks, { t: true });
  assert.deepEqual(st.profile.testPlans, []);
  assert.deepEqual(st.deadlines, []);
  assert.equal(st.meta.firstVisit, 'x');
});

/* ─── Export / import ────────────────────────────────────────── */

test('export → import → export is lossless, and the file leaves out the visit times', () => {
  const a = loadState();
  fillAll(a.S);
  const env = a.S.exportBackup();
  assert.equal(env.schemaVersion, 8);
  const inner = JSON.parse(env.data[KEY]);
  assert.equal(inner.schemaVersion, 8);
  assert.deepEqual(inner.meta, { hasOnboarded: true }, 'no firstVisit / lastVisit in the file');
  assert.equal(inner.profile.testPlans.length, 2);
  assert.equal(inner.deadlines.length, 2);
  assert.deepEqual(inner.targetTags, { 'uk-maths-oxford': 'dream', 'uk-maths-durham': 'likely' });

  const b = loadState();
  const res = b.S.importBackup(JSON.stringify(env, null, 2));
  assert.equal(res.ok, true);
  const again = b.S.exportBackup();
  assert.equal(again.data[KEY], env.data[KEY], 'the same bytes come back out');
  // …and every part of the live state matches, apart from this device's visit times.
  const noVisit = (/** @type {any} */ s) => ({ ...plain(s), meta: { hasOnboarded: s.meta.hasOnboarded } });
  assert.deepEqual(noVisit(b.S.getState()), noVisit(a.S.getState()));
});

test('describePlan previews the new parts of a file', () => {
  const { S } = loadState();
  fillAll(S);
  const d = plain(S.describePlan(JSON.parse(S.exportBackup().data[KEY])));
  assert.equal(d.currentGrades, 2);
  assert.equal(d.testPlans, 2);
  assert.equal(d.notesChars, S.getProfile().notes.length);
  assert.equal(d.targetTags, 2);
  assert.equal(d.deadlines, 2);
  assert.deepEqual(d.shortlistIds, ['uk-maths-durham', 'uk-maths-oxford', 'uk-engineering-imperial']);
});

test('invalid, partial and future files are refused with a clear message, and nothing changes', () => {
  const { S, store } = loadState();
  fillAll(S);
  const before = store.get(KEY);
  const good = S.exportBackup();
  const goodInner = JSON.parse(good.data[KEY]);
  const text = JSON.stringify(good);
  /** @type {Array<[string, string, RegExp]>} */
  const cases = [
    ['not JSON', 'hello', /isn’t readable/],
    ['cut off half way', text.slice(0, Math.floor(text.length / 2)), /isn’t readable/],
    ['another app', JSON.stringify({ app: 'other', data: {} }), /isn’t an Altiora plan/],
    ['missing its plan', JSON.stringify({ app: 'altiora', schemaVersion: 4 }), /missing its saved plan/],
    ['future file version', JSON.stringify({ ...good, schemaVersion: 99 }), /newer version of Altiora/],
    ['future state version', fileFor(S, { ...goodInner, schemaVersion: 99 }), /newer version of Altiora/],
    ['state newer than its file', fileFor(S, goodInner, 2), /damaged or has been edited/],
    ['checksum mismatch', JSON.stringify({ ...good, checksum: { algorithm: 'SHA-256', value: '0'.repeat(64) } }), /damaged or has been edited/],
    ['plan cut short inside', JSON.stringify({ app: 'altiora', kind: 'plan', schemaVersion: 4, data: { [KEY]: '{"profile":' },
      checksum: { algorithm: 'SHA-256', value: S.sha256Hex('{"profile":') } }), /damaged or has been edited/],
    ['grade off the list', fileFor(S, { ...goodInner, profile: { ...goodInner.profile, currentGrades: { Mathematics: 'A**' } } }), /damaged or has been edited/],
    ['test off the list', fileFor(S, { ...goodInner, profile: { ...goodInner.profile, testPlans: [{ id: 't', test: 'GRE', status: 'planned', targetDate: '' }] } }), /damaged or has been edited/],
    ['bad test date', fileFor(S, { ...goodInner, profile: { ...goodInner.profile, testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '2026-02-31' }] } }), /damaged or has been edited/],
    ['notes too long', fileFor(S, { ...goodInner, profile: { ...goodInner.profile, notes: 'x'.repeat(5000) } }), /damaged or has been edited/],
    ['label off the list', fileFor(S, { ...goodInner, targetTags: { 'uk-maths-durham': 'safety' } }), /damaged or has been edited/],
    ['deadline without a date', fileFor(S, { ...goodInner, deadlines: [{ id: 'd', title: 'x', date: '' }] }), /damaged or has been edited/],
    ['deadlines not a list', fileFor(S, { ...goodInner, deadlines: {} }), /damaged or has been edited/],
  ];
  for (const [name, file, msg] of cases) {
    const v = S.validateBackup(file);
    assert.equal(v.ok, false, name);
    assert.match(v.error, msg, name);
    assert.match(v.error, /Nothing has been changed\./, name);
    const r = S.importBackup(file);
    assert.equal(r.ok, false, name);
    assert.equal(store.get(KEY), before, `${name}: storage untouched`);
  }
});

test('older files migrate: format 1 and format 2 load with the new fields empty', () => {
  const { S } = loadState();
  const oldState = { profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics'],
    predictedGrades: 'A', interests: [], candidateFields: [] }, shortlist: ['uk-cs-durham'], progress: {}, meta: { hasOnboarded: true } };
  const v1 = JSON.stringify({ app: 'altiora', schemaVersion: 1, exportedAt: '2026-03-01T10:00:00.000Z', data: { [KEY]: JSON.stringify(oldState) } });
  const v2 = fileFor(S, oldState, 2);
  for (const file of [v1, v2]) {
    const { S: T } = loadState();
    assert.equal(T.validateBackup(file).ok, true);
    assert.equal(T.importBackup(file).ok, true);
    const st = T.getState();
    assert.equal(st.schemaVersion, 8);
    assert.deepEqual(plain(st.profile.predictedGrades), { Mathematics: 'A' }, 'the single grade still migrates per subject');
    assert.deepEqual(plain(st.profile.testPlans), []);
    assert.deepEqual(plain(st.deadlines), []);
    assert.deepEqual(plain(st.shortlist), ['uk-cs-durham']);
  }
});

test('the profile setters can store nothing outside the controlled lists', () => {
  const { S } = loadState();
  S.setProfile({ qualificationSystem: 'HK_DSE', subjects: ['Physics'] });
  S.setCurrentGrade('Physics', 'A');
  S.addTestPlan({ test: 'LSAT' });
  S.addToShortlist('hk-x');
  S.setTargetTag('hk-x', '90%');
  const st = S.getState();
  assert.deepEqual(plain(st.profile.currentGrades), {});
  assert.deepEqual(plain(st.profile.testPlans), []);
  assert.deepEqual(plain(st.targetTags), {});
});

/* ─── When a target may show a verdict ───────────────────────── */

test('a target shows no verdict when a row that decides it is not verified', () => {
  const row = (/** @type {string} */ status, /** @type {string} */ date = '2026-10-19') => (status === 'unverified' ? { status } : { status, lastVerified: date, sources: [{ url: 'https://example.ac.uk/x' }] });
  /** @type {any} */
  const rec = { subjectPrerequisites: row('verified', '2026-10-01'), aLevel: row('partial', '2026-11-02'), ib: row('unverified'),
    otherQualifications: row('unverified'), satAct: row('verified', '2026-09-01') };
  assert.deepEqual(RV.drivingRows('UK_A_Level'), ['subjectPrerequisites', 'aLevel']);
  assert.deepEqual(RV.drivingRows('SG_A_Level'), ['subjectPrerequisites']);
  assert.deepEqual(RV.drivingRows(null), ['subjectPrerequisites']);
  const uk = RV.targetCheck(rec, 'UK_A_Level');
  assert.equal(uk.verdictAllowed, true, 'partly verified counts as checked');
  assert.equal(uk.lastChecked, '2026-11-02');
  assert.equal(uk.status, 'partial');
  const ib = RV.targetCheck(rec, 'IB');
  assert.equal(ib.verdictAllowed, false);
  assert.deepEqual(ib.uncheckedRows, ['ib']);
  assert.equal(RV.targetCheck(rec, 'US_AP').verdictAllowed, false);
  assert.equal(RV.targetCheck(rec, 'SG_A_Level').verdictAllowed, true);
  assert.equal(RV.targetCheck({ ...rec, subjectPrerequisites: row('unverified') }, 'SG_A_Level').verdictAllowed, false);
  const none = RV.targetCheck(null, 'UK_A_Level');
  assert.equal(none.verdictAllowed, false);
  assert.equal(none.lastChecked, null);
  assert.equal(none.status, 'unverified');
});

test('one assessment for every page: no page judges a course from subjects alone, or states a chance', () => {
  const main = read('main.js');
  // course-assessment.js is called from one place, and the labels it replaced are gone.
  assert.equal((['main.js', 'guide-ui.js', 'guide-tasks.js', 'guide-progress.js', 'discover.js', 'counsel.js'].map(read).join('').match(/AltioraAssessment\.assess\(/g) ?? []).length, 1);
  for (const f of ['main.js', 'app.html', 'guide-ui.js', 'guide-tasks.js', 'guide-progress.js', 'discover.js']) assert.doesNotMatch(read(f), /label: ?'(Strong match|Possible|Out of reach|Grades a stretch)'|strong matches|out of reach/i, f);
  // The engine it replaced is gone, from every script the site loads.
  for (const f of fs.readdirSync(ROOT).filter(x => x.endsWith('.js'))) assert.doesNotMatch(read(f), /\b(checkStatusFor|shortlistVerdictRaw|compareGradeToStudent|compareProfileToOffer|gradeGapInfo|apRequirementMet|function classify)\b/, f);
  // No likelihood wording in what the student reads.
  const strings = [...main.matchAll(/(['`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map(m => m[2]);
  for (const s of strings) {
    assert.doesNotMatch(s, /\b(chances? of (getting|an offer|admission)|probability|likelihood|likely to get|guaranteed safety|safeties|safer choices|ambitious reach)/i, s);
  }
  assert.doesNotMatch(main, /label: 'Safety'|label: 'Reach'|label: 'Match'/);
});

/* ─── The 30/90-day plan ────────────────────────────────────── */

test('plan steps: add once, edit, tick, remove; migrated, exported and cleaned', () => {
  const step = (/** @type {any} */ o = {}) => ({ key: 'grades#update', priorityKey: 'grades', priorityTitle: 'Raise your grades', type: 'grades', text: 'Update your grades.',
    addedOn: '2026-12-22', dueDate: '2027-01-05', requirementIds: ['2027:uk-maths-durham:aLevel'], targetIds: ['uk-maths-durham'], ...o });
  const { S, store } = loadState({ [KEY]: JSON.stringify({ schemaVersion: 3, profile: { subjects: ['Physics'] }, shortlist: ['uk-maths-durham'] }) });
  assert.deepEqual(plain(S.getPlanItems()), []);
  assert.deepEqual(plain(S.getShortlist()), ['uk-maths-durham']);
  assert.equal(S.addPlanItems([step(), step(), step({ key: 'b', dueDate: 'soon' }), step({ key: 'c', type: 'nope' }), step({ key: 'd', text: ' ' }), step({ key: 'e', type: 'project', requirementIds: [], targetIds: [] })]), 2);
  const [a, b] = plain(S.getPlanItems());
  assert.equal(S.updatePlanItem(a.id, { text: 'My words', done: true }), true);
  assert.equal(S.updatePlanItem(a.id, { text: '  ' }), false);
  assert.equal(S.updatePlanItem(a.id, { dueDate: '2027-02-31' }), false);
  assert.equal(S.addPlanItems([step()]), 0, 'an edited step is not overwritten');
  assert.deepEqual([S.getPlanItems()[0].text, S.getPlanItems()[0].done, S.getPlanItems()[0].key], ['My words', true, 'grades#update']);

  const inner = stored(store);
  assert.equal(S.describePlan(inner).planItems, 2);
  const other = loadState();
  assert.equal(other.S.importBackup(fileFor(S, inner)).ok, true);
  assert.deepEqual(plain(loadState(Object.fromEntries(other.store)).S.getPlanItems()), plain(S.getPlanItems()));
  for (const planItems of [{}, [{ ...inner.planItems[0], text: '' }], [{ ...inner.planItems[0], done: 'yes' }], [{ ...inner.planItems[0], requirementIds: 'x' }]]) {
    assert.equal(S.validateBackup(fileFor(S, { ...inner, planItems })).ok, false);
  }
  assert.equal(S.removePlanItem(b.id), true);
  assert.equal(S.removePlanItem(b.id), false);
  assert.equal(S.getPlanItems().length, 1);
});

test('a version 4 save and file load with nothing lost, and plan steps are marked as made earlier', () => {
  const { S, store } = loadState();
  fillAll(S);
  S.addPlanItems([{ key: 'grades#update', priorityKey: 'grades', priorityTitle: 'Raise', type: 'grades', text: 'Update your grades.', addedOn: '2026-12-01', dueDate: '2026-12-20', requirementIds: [], targetIds: [] }]);
  const v4 = { ...stored(store), schemaVersion: 4 };
  const { S: reopened } = loadState({ [KEY]: JSON.stringify(v4) });
  assert.equal(reopened.loadProblem(), null);
  const noTimes = (/** @type {any} */ x) => ({ ...plain(x.getState()), meta: null });   // the visit times move on
  const asEarlier = noTimes(S); asEarlier.planItems.forEach((/** @type {any} */ x) => { x.origin = 'earlier'; });
  assert.deepEqual(noTimes(reopened), asEarlier);
  const other = loadState();
  assert.equal(other.S.importBackup(fileFor(S, v4, 4)).ok, true);
  assert.deepEqual(plain(other.S.getPlanItems()), plain(S.getPlanItems()));
});

test('saves made by each older build’s own code open today with every value kept', () => {
  // tests/fixtures/saves: written by the build of each version, in a browser (docs/release-readiness.md).
  for (let v = 2; v <= 8; v++) {
    const raw = read(`tests/fixtures/saves/version-${v}.json`), was = JSON.parse(raw), { S } = loadState({ [KEY]: raw });
    assert.equal(S.loadProblem(), null, `version ${v}`);
    let seen = 0;
    const walk = (/** @type {any} */ a, /** @type {any} */ b, /** @type {string} */ at) => {
      if (/^(schemaVersion|meta|review)/.test(at) || a == null || a === '' || a === false) return;
      if (typeof a === 'object') { for (const k of Object.keys(a)) walk(a[k], b?.[k], at ? `${at}.${k}` : k); return; }
      seen += 1; assert.equal(b, a, `version ${v}: ${at}`);
    };
    walk(was, plain(S.getState()), '');
    assert.ok(seen >= 20, `version ${v}: ${seen} values`);
    const file = S.exportBackup(), other = loadState();
    assert.equal(other.S.importBackup(typeof file === 'string' ? file : JSON.stringify(file)).ok, true, `version ${v} as a file`);
  }
});

test('changing qualification puts the old subjects and grades aside, and brings them back', () => {
  const { S, store } = loadState();
  fillAll(S);
  const before = plain(S.getProfile()), pick = (/** @type {any} */ p) => [p.subjects, p.predictedGrades, p.currentGrades];
  assert.equal(S.switchSystem('IB', ['Physics HL', 'Physics SL']), true);
  assert.deepEqual(pick(plain(S.getProfile())), [[], null, {}]);
  assert.equal(S.getShortlist().length, 3);
  const again = loadState({ [KEY]: /** @type {string} */ (store.get(KEY)) }).S;   // kept through a reload
  again.setProfile({ subjects: ['Physics HL'], predictedGrades: '36' });
  assert.equal(again.switchSystem('UK_A_Level', []), true);
  assert.deepEqual(pick(plain(again.getProfile())), pick(before));
  assert.equal(again.switchSystem('IB', []), true);
  assert.deepEqual(pick(plain(again.getProfile())), [['Physics HL'], '36', {}]);
  // A subject both lists have stays; its grade, on another scale, doesn't.
  const c = loadState().S; fillAll(c); c.switchSystem('HK_DSE', ['Physics', 'Chemistry']);
  assert.deepEqual(pick(plain(c.getProfile())), [['Physics', 'Chemistry'], null, {}]);
});
