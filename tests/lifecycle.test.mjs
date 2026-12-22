// @ts-check
/* Time, outcomes and the one student record: lifecycle.js, outcomes.js and
 * the version 7 parts of state.js. The browser test over months and years is
 * tests/e2e/longitudinal.e2e.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
/** @type {any} */ const Life = require('../lifecycle.js');
/** @type {any} */ const Out = require('../outcomes.js');
/** @type {any} */ const Counsel = require('../counsel.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');

const IMP = { id: 'uk-electrical-imperial', name: 'Imperial Engineering', country: 'UK' }, CAM = { id: 'uk-engineering-cambridge', name: 'Cambridge Engineering', country: 'UK' };
const life = (/** @type {string} */ today, /** @type {any} */ o = {}) => Life.build({ today, years: 1, entryYear: 2028, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Physics'], predictedGrades: null, testPlans: [], ...o.profile }, targets: [IMP, CAM], testInfo: admissionTestInfo, ...o, ...(o.profile ? { profile: { qualificationSystem: 'UK_A_Level', subjects: ['Physics'], testPlans: [], ...o.profile } } : {}) });
const asks = (/** @type {any} */ l) => l.questions.map((/** @type {any} */ q) => q.id);

/* ─── Time ─── */
test('the phase moves with the date alone', () => {
  const at = (/** @type {string} */ d) => life(d).phase.id;
  assert.deepEqual(['2024-12-01', '2027-01-10', '2027-06-20', '2027-10-10', '2028-06-10'].map(at), ['explore', 'build', 'prepare', 'apply', 'results']);
});
test('milestones: nothing past is ahead, typical dates say so, and the check-in is never later than the next one needs', () => {
  for (const d of ['2026-12-22', '2027-07-01', '2027-10-20', '2028-03-01', '2028-08-20']) {
    const l = life(d, { tests: ['ESAT'] });
    assert.ok(l.ahead.every((/** @type {any} */ m) => m.to >= d), d);
    assert.ok(l.ahead.filter((/** @type {any} */ m) => m.sure === 'typical').every((/** @type {any} */ m) => /^usually /.test(m.when)), d);
    assert.ok(l.checkIn > d && Life.daysBetween(d, l.checkIn) <= 42, `${d}: ${l.checkIn}`);
  }
});
test('terms follow the school year, whichever month it starts', () => {
  assert.deepEqual([Life.termOf('2027-07-20').isBreak, Life.termOf('2027-09-02').label, Life.termOf('2027-02-02', 1).label], [true, 'autumn term', 'first term']);
  assert.equal(Life.termOf('2027-08-31').year, '2026');
});
test('the usual test months agree with admissionTestInfo.js', () => {
  const M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const last = (/** @type {string} */ text) => { const all = [...text.toLowerCase().matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g)]; return M.indexOf(all[all.length - 1][1]) + 1; };
  for (const [code, end] of Object.entries(Life.TEST_WINDOW_END)) {
    const info = admissionTestInfo[code];
    if (code === 'LNAT') { assert.match(info.typicalTestWindow, /later for most others/); continue; }   // no single end is stated (lifecycle.js says why)
    assert.deepEqual(end, { register: last(info.typicalRegistrationWindow), sit: last(info.typicalTestWindow) }, code);
  }
});
test('last year’s date for a course is quoted as last year’s, and only from an official record', () => {
  const rec = (/** @type {any} */ o) => ({ kind: 'application', date: '2026-10-15', sourceType: 'official', targets: [CAM], ...o });
  assert.deepEqual(Life.lastYearDate({ entryYear: 2027, records: [rec({})] }, 2028, CAM.id), { was: '2026-10-15', about: '2027-10-15', forYear: 2027 });
  assert.equal(Life.lastYearDate({ entryYear: 2027, records: [rec({ sourceType: 'student' })] }, 2028, CAM.id), null);
  assert.equal(Life.lastYearDate({ entryYear: 2027, records: [rec({})] }, 2028, IMP.id), null);
});

/* ─── Questions ─── */
test('questions come only when time has raised them, two at most, and an answer settles them', () => {
  assert.deepEqual(asks(life('2027-05-10', { tests: ['ESAT'], required: ['ESAT'] })), []);
  assert.deepEqual(asks(life('2027-10-05', { tests: ['ESAT'], required: ['ESAT'] })), ['registered:ESAT:2028']);
  assert.deepEqual(asks(life('2027-10-05', { tests: ['ESAT'], asked: ['ESAT'] })), ['registered:ESAT:2028'], 'also when only last year’s page asked for it');
  assert.deepEqual(asks(life('2027-10-05', { tests: ['ESAT'] })), [], 'not for a test nobody asked for');
  assert.deepEqual(asks(life('2027-10-05', { tests: ['ESAT'], required: ['ESAT'], journey: { applications: {}, answers: { 'registered:ESAT:2028': { value: 'no', on: '2027-10-05', again: '' } } } })), []);
  assert.deepEqual(asks(life('2028-02-10', {})), ['applied:UK:2028']);
  const later = { applications: {}, answers: { 'applied:UK:2028': { value: 'no', on: '2028-02-10', again: '2028-03-26' } } };
  assert.deepEqual([asks(life('2028-03-01', { journey: later })), asks(life('2028-03-27', { journey: later }))], [[], ['applied:UK:2028']], '“not yet” is asked once more, later');
});
test('old grades raise a question, never an assumption', () => {
  const p = { predictedGrades: { Physics: 'B' }, predictedOn: '2026-10-01' };
  assert.deepEqual(asks(life('2027-03-01', { profile: p })), ['grades:2026-t2']);
  assert.deepEqual(asks(life('2027-03-01', { profile: { ...p, predictedOn: '2027-02-20' } })), []);
  const old = life('2027-03-01', { profile: { predictedGrades: { Physics: 'B' }, predictedOn: '', yearSetAt: '2026-09-10T08:00:00Z' } });
  assert.deepEqual(asks(old), ['grades:2026-t2']);
  assert.doesNotMatch(old.questions[0].why, /2026/, 'no date is claimed that Altiora doesn’t have');
});
test('a school’s own date never replaces the university’s: both are ahead', () => {
  const school = { records: [{ id: 's', kind: 'own', owner: 'school', title: 'School application date', date: '2027-09-13', sourceType: 'student', targets: [], done: false }] };
  const ids = life('2026-12-22', { deadlines: school }).ahead.map((/** @type {any} */ m) => m.id);
  assert.ok(ids.includes('date:s') && ids.some((/** @type {string} */ x) => x.startsWith('apply')), ids.join());
});
test('coming back when Altiora suggested isn’t being away', () => {
  for (const d of ['2025-12-22', '2026-12-22', '2027-10-10']) { const l = life(d); assert.ok(l.awayAfter > Math.min(28, Life.daysBetween(d, l.checkIn)) - 1 && l.awayAfter >= 28, d); }
});

/* ─── Outcomes ─── */
test('an open answer comes back later each time, never after the step’s last useful day, and is never done', () => {
  const o = Out.option('test-book', 'waiting'), it = { type: 'test-book', outcome: '', data: { note: 'mine' }, params: {} };
  const one = Out.reopen(it, o, '2027-07-01'), two = Out.reopen({ ...it, ...one }, o, one.dueDate), three = Out.reopen({ ...it, ...two }, o, two.dueDate);
  assert.deepEqual([one.dueDate, two.dueDate, three.dueDate], ['2027-07-11', '2027-07-31', '2027-09-09']);
  assert.deepEqual([three.data.note, three.data.since, three.data.asked], ['mine', '2027-07-01', '3']);
  assert.ok(!('done' in three));
  assert.equal(Out.reopen({ ...it, ...two, params: { until: '2027-08-20' } }, o, '2027-07-31').dueDate, '2027-08-13');
  assert.equal(Out.reopen({ ...it, params: { until: '2027-07-05' } }, o, '2027-07-01').dueDate, '2027-07-04');
});
test('every kind that asks has a guide, a closed answer or a record to add, and plain labels', () => {
  for (const [type, q] of Object.entries(Out.OUTCOMES)) {
    assert.ok(Counsel.GUIDES[type], type);
    assert.ok(['log-grade', 'date-check', 'exam-dates'].includes(type) || q.options.some((/** @type {any} */ o) => !o.again), `${type} can be finished`);
    assert.doesNotMatch(JSON.stringify(q), /\bapp\b|chance|likel|guarantee/i, type);
  }
});
test('a page the student read never changes what Altiora shows as checked', () => {
  for (const o of Out.OUTCOMES['source-check'].options) assert.deepEqual(Out.effects({ type: 'source-check', params: {}, targetIds: [IMP.id] }, o.id, { today: '2027-01-01', entryYear: 2028 }), [], o.id);
});
test('the checklist and the plan are one record', () => {
  const items = [{ key: 'apply:2028:draft', type: 'draft', done: true }], plans = [{ test: 'ESAT', status: 'registered' }];
  const done = (/** @type {string} */ id) => Out.checklistDone(id, { items, testPlans: plans, entryYear: 2028, ticks: { 'x:own': true } });
  assert.deepEqual(['app:statement', 'app:references', 'test-reg:ESAT', 'test-sit:ESAT', 'x:own'].map(done), [true, false, true, false, true]);
});

/* ─── The one record (state.js) ─── */
function loadState(/** @type {string} */ at, /** @type {Map<string, string>} */ store = new Map()) {
  class FixedDate extends Date { constructor(/** @type {any[]} */ ...a) { if (a.length) super(...(/** @type {[any]} */ (a))); else super(clock.now); } static now() { return Date.parse(clock.now); } }
  const clock = { now: at };
  /** @type {any} */ const ctx = { window: { localStorage: { getItem: (/** @type {string} */ k) => store.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { store.set(k, v); }, removeItem: (/** @type {string} */ k) => { store.delete(k); } } }, TextEncoder, console, Date: FixedDate };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\nthis.S = AltioraState;`, ctx);
  return { S: ctx.S, store, clock };
}
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

test('one fact, one record: a working grade and its history agree, and a mock stays a mock', () => {
  const { S } = loadState('2027-01-10T09:00:00Z');
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Physics'], predictedGrades: { Physics: 'B' } });
  S.addRecord('gradeLog', { subject: 'Physics', kind: 'assessment', grade: 'A*', date: '2027-01-09' });
  assert.equal(S.getProfile().currentGrades.Physics, undefined, 'a mock is not a working grade');
  S.addRecord('gradeLog', { subject: 'Physics', kind: 'working', grade: 'A', date: '2027-01-09' });
  assert.equal(S.getProfile().currentGrades.Physics, 'A');
  assert.equal(S.getProfile().predictedGrades.Physics, 'B', 'nor is a working grade a prediction');
  S.setCurrentGrade('Physics', 'B');
  assert.ok(S.getProfile().gradeLog.some((/** @type {any} */ e) => e.kind === 'working' && e.grade === 'B' && e.date === '2027-01-10'), 'and the other way round');
});
test('one fact, one record: only an official sitting marks a test as taken', () => {
  const { S } = loadState('2027-01-10T09:00:00Z');
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Physics'] });
  S.setTestPlan('SAT', 'planned', '2027-01-09');
  S.addRecord('attempts', { test: 'SAT', date: '2027-01-08', official: false, total: 1300 });
  assert.equal(S.getProfile().testPlans[0].status, 'planned');
  S.addRecord('attempts', { test: 'SAT', date: '2027-01-09', official: true, total: 1300 });
  assert.equal(S.getProfile().testPlans[0].status, 'taken');
  assert.equal(S.getProfile().testPlans.length, 1);
  S.setTestPlan('SAT', 'planned', '2027-03-13');
  S.addRecord('attempts', { test: 'SAT', date: '2027-01-10', official: true, total: 1310 });
  assert.equal(S.getProfile().testPlans[0].status, 'planned', 'a later sitting still planned stays planned');
});
test('the journey: answers and applications are saved, exported, restored and cleaned', () => {
  const { S } = loadState('2028-01-10T09:00:00Z');
  S.addToShortlist(IMP.id); S.addToShortlist(CAM.id);
  S.setApplication([IMP.id, CAM.id], { status: 'submitted', on: '2027-10-14' });
  S.setApplication([IMP.id], { decision: 'conditional', reply: 'accepted' });
  S.setApplication([CAM.id], { decision: 'offer', reply: 'accepted' });
  S.setApplication(['not-saved'], { status: 'submitted', on: '2027-10-14' });
  S.setAnswer('sat:ESAT:2028', 'yes');
  const j = plain(S.getJourney());
  assert.deepEqual([j.applications[IMP.id].reply, j.applications[CAM.id].reply, 'not-saved' in j.applications], ['declined', 'accepted', false], 'one place can be accepted');
  const other = loadState('2028-01-11T09:00:00Z').S;
  assert.equal(other.importBackup(JSON.stringify(S.exportBackup())).ok, true);
  assert.deepEqual(plain(other.getJourney()), j);
  const damaged = plain(S.getState()); damaged.journey = { applications: { [IMP.id]: { status: 'nonsense' }, x: 3 }, answers: { a: 'text', b: { value: 'yes', on: 'never' } } };
  const read = loadState('2028-01-12T09:00:00Z', new Map([['altiora_state_v1', JSON.stringify(damaged)]])).S;
  assert.deepEqual(plain(read.getJourney()).answers, {});
  assert.equal(read.loadProblem(), null);
});
test('time away is measured between days, and stays on the device', () => {
  const store = new Map(), a = loadState('2027-01-10T09:00:00Z', store);
  a.S.setProfile({ stage: 'building', qualificationSystem: 'UK_A_Level' });
  const b = loadState('2027-09-10T09:00:00Z', store);
  assert.equal(b.S.markVisit().slice(0, 10), '2027-01-10');
  assert.equal(loadState('2027-09-10T20:00:00Z', store).S.markVisit().slice(0, 10), '2027-01-10', 'a second look the same day is the same visit');
  assert.doesNotMatch(JSON.stringify(b.S.exportBackup()), /prevVisit|lastVisit/);
  b.clock.now = '2027-09-12T09:00:00Z';
  assert.equal(b.S.markVisit().slice(0, 10), '2027-09-10', 'a page left open counts the next day');
});
test('a plan can hold every kind of step there is a guide for, and the older kinds', () => {
  const { S } = loadState('2027-01-10T09:00:00Z');
  const older = ['grades', 'subjects', 'test', 'deadline', 'project', 'deadline-check', 'suggested', 'own'];
  assert.deepEqual([...new Set(plain(S.PLAN_TYPES))].sort(), [...new Set([...older, ...Object.keys(Counsel.GUIDES)])].sort());
});

/* ─── Every qualification and country has its own calendar ─── */
const at = (/** @type {string} */ system, /** @type {string} */ country, /** @type {string} */ today, /** @type {any} */ o = {}) =>
  Life.build({ today, years: 1, entryYear: 2028, profile: { qualificationSystem: system, subjects: ['x'], predictedGrades: null, testPlans: [] }, targets: [{ id: 'c1', name: 'A course', country }], ...o });
test('every country in the course data and every qualification has a calendar, with its source written down', async () => {
  const { loadCourses } = await import('../scripts/lib/requirements-io.mjs');
  const countries = new Set(loadCourses().map((/** @type {any} */ c) => c.country)), doc = fs.readFileSync(path.join(ROOT, 'docs/calendars.md'), 'utf8');
  const State = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\n;AltioraState`, { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, structuredClone, console });
  for (const c of countries) { assert.ok(Life.COUNTRIES[c], `${c} has a calendar`); assert.ok(doc.includes(`| \`${c}\` |`), `${c} is in docs/calendars.md`); }
  for (const q of Object.keys(State.GRADE_SCALES)) { assert.ok(Life.SYSTEMS[q], `${q} has a calendar`); assert.ok(doc.includes(`| \`${q}\` |`), `${q} is in docs/calendars.md`); }
});
test('the same day means different things in different systems', () => {
  const phase = (/** @type {string} */ s, /** @type {string} */ c, /** @type {string} */ d) => at(s, c, d).phase.id;
  assert.equal(phase('UK_A_Level', 'UK', '2027-10-10'), 'apply');
  assert.equal(phase('SG_A_Level', 'SG', '2027-10-10'), 'finals');      // exams come before applying
  assert.equal(phase('SG_A_Level', 'SG', '2027-12-20'), 'between');     // and then results do
  assert.equal(phase('SG_A_Level', 'UK', '2027-12-20'), 'apply');       // the UK doesn't wait for them
  assert.equal(phase('IB', 'IE', '2027-09-20'), 'prepare');             // the CAO opens in November
  assert.equal(at('HK_DSE', 'HK', '2028-04-20').facts.examsOn, true);
  assert.equal(at('IB', 'HK', '2028-04-20').facts.examsOn, false);
});
test('a year between school and university keeps the exams where they were', () => {
  const l = at('UK_A_Level', 'UK', '2027-05-20', { journey: { applications: {}, answers: { 'finals:2028': { value: '2027', on: '2027-02-01' } } } });
  assert.equal(l.finals.year, 2027); assert.equal(l.facts.examsOn, true); assert.equal(l.facts.resultsFirst, true); assert.equal(l.ahead[0].id, 'exams');
});
test('during final exams, nothing is asked that can wait', () => {
  const o = { years: 0, entryYear: 2027 };
  assert.deepEqual(asks(at('UK_A_Level', 'UK', '2027-03-10', o)), ['applied:UK:2027']);
  assert.deepEqual(asks(at('UK_A_Level', 'UK', '2027-05-20', o)), []);
  assert.deepEqual(asks(at('UK_A_Level', 'UK', '2027-07-10', o)), ['applied:UK:2027']);
});

test('final exams the student dates count in any month; mocks never do; no results month is made up', () => {
  const at = (/** @type {string} */ today, /** @type {any[]} */ blocks) => life(today, { years: 0, entryYear: 2027, profile: { qualificationSystem: 'IB', availability: { minutes: null, blocks } } });
  const nov = { kind: 'exams', title: Life.FINALS, from: '2026-10-28', to: '2026-11-19' };
  const l = at('2026-11-05', [nov]);
  assert.deepEqual([l.finals.from, l.finals.to, l.facts.examsOn, l.finals.resultsKnown], ['2026-10-28', '2026-11-19', true, false]);
  assert.ok(!l.milestones.some((/** @type {any} */ m) => m.id === 'results'), 'no usual results month');
  const later = at('2027-05-12', [nov]);
  assert.deepEqual([later.facts.examsOn, later.facts.examsDone], [false, true], 'May is not an exam month for them');
  // The same weeks as mocks change nothing, and dates near the usual months still work without a title.
  assert.equal(at('2026-11-05', [{ ...nov, title: '' }]).facts.examsOn, false);
  const may = at('2027-05-12', [{ kind: 'exams', title: '', from: '2027-05-04', to: '2027-05-21' }]);
  assert.deepEqual([may.finals.from, may.finals.resultsKnown], ['2027-05-04', true]);
});
