// @ts-check
/* Final results (lifecycle.js, counsel.js, roadmap.js, timeline.js): getting ready before the day, one question from the
 * day itself, help finding them if they aren't in, and what comes next once they are. The same for every qualification. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const Life = require('../lifecycle.js');
/** @type {any} */ const Time = require('../timeline.js');
const Deadlines = require('../deadlines.js');
const Sittings = require('../data/deadlines/sat-act.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');
const F = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/engineering-2026-12.json'), 'utf8'));
const Q = 'results:2027', PREP = ['results:2027', 'results:2027:ifs'];
const APPS = /** @type {Record<string, any>} */ ({ accepted: { status: 'submitted', on: '2026-12-01', decision: 'conditional', reply: 'accepted' }, offer: { status: 'submitted', on: '2026-12-01', decision: 'conditional' }, waiting: { status: 'submitted', on: '2026-12-01' }, none: null });
// Qualification, where they applied, a day before anyone is asked, and the first day results are asked about without a date.
const SYSTEMS = /** @type {Array<[string, string, string, string]>} */ ([['UK_A_Level', 'UK', '2027-07-20', '2027-08-12'], ['IB', 'UK', '2027-06-20', '2027-07-10'], ['US_AP', 'US', '2027-06-20', '2027-07-15'], ['HK_DSE', 'HK', '2027-06-20', '2027-07-14'], ['SG_A_Level', 'SG', '2027-01-20', '2027-03-01']]);

/** @param {string} today @param {any} [o] */
function at(today, { system = 'UK_A_Level', country = 'UK', app = 'accepted', day = '', title = 'Final results day', owner = 'school', answers = {}, items = [], gradeLog = [] } = {}) {
  const targets = [{ id: 'a', name: 'Course A', courseName: 'A', university: 'Uni A', country, field: 'engineering', url: '', result: null, assessment: null, grade: 'unknown' }];
  const student = day ? [{ id: 'r', title, date: day, courseId: null, done: false, owner }] : [];
  const deadlines = Deadlines.buildDeadlines(/** @type {any} */ ({ official: null, applicationYear: 2026, today, student, targets: [] }));
  const profile = { ...F.profile, qualificationSystem: system, stories: 0, gradeLog };
  return Object.assign(Counsel.advise({ today, years: 0, entryYear: 2027, cycleEntryYear: 2027, profile, scale: ['A*', 'A', 'B', 'C'], fields: [], targets, deadlines, items, journey: { applications: APPS[app] ? { a: APPS[app] } : {}, answers } }), { deadlines });
}
const asked = (/** @type {any} */ a) => a.life.questions.find((/** @type {any} */ q) => q.id === Q);
const said = (/** @type {string} */ value, /** @type {string} */ on, again = '') => ({ [Q]: { value, on, again } });
const offers = (/** @type {any} */ a, /** @type {string} */ key) => a.valid.has(key);
const again = (/** @type {any} */ a) => asked(a).options.find((/** @type {any} */ o) => o.value === 'not-yet').effects[0].again;

for (const [system, country, before, first] of SYSTEMS) {
  test(`${system}: preparation before, the question from the usual day, never both`, () => {
    const early = at(before, { system, country });
    assert.ok(offers(early, PREP[0]), 'getting ready is offered'); assert.ok(!asked(early));
    const eve = at(Time.addDays(first, -1), { system, country }); assert.ok(!asked(eve) && offers(eve, PREP[0]));
    for (const today of [first, Time.addDays(first, 10), Time.addDays(first, 60)]) {
      const a = at(today, { system, country });
      assert.equal(asked(a)?.text, 'Do you have your final results?', today);
      for (const k of PREP) { assert.ok(!offers(a, k), `${k} on ${today}`); assert.ok(!a.wanted.some((/** @type {any} */ t) => t.key === k)); }
      assert.ok(!a.roadmap.steps.some((/** @type {any} */ s) => s.id === 'results-plan'));
    }
    assert.equal(asked(at(first, { system, country })).leads, true, 'it comes before everything else on Home and in My plan');
  });
  test(`${system}: a known day decides, earlier or later than usual`, () => {
    for (const day of [Time.addDays(first, -6), Time.addDays(first, 12)]) {
      const eve = at(Time.addDays(day, -1), { system, country, day }), on = at(day, { system, country, day });
      assert.ok(!asked(eve) && offers(eve, PREP[0]), `the day before ${day}`);
      assert.deepEqual([asked(on).over, asked(on).why, asked(on).leads], ['Results day', 'Your results day is today.', true]);
      assert.ok(!PREP.some(k => offers(on, k)));
      assert.equal(asked(at(Time.addDays(day, 3), { system, country, day })).why, `Your results day was ${Life.nice(day)}.`);
    }
  });
  test(`${system}: once recorded, the question and every results step go, and what follows leads`, () => {
    for (const value of ['met', 'missed']) for (const app of Object.keys(APPS)) {
      const a = at(first, { system, country, app, answers: said(value, first) });
      assert.ok(!asked(a) && !a.life.resultsQuestion);
      assert.ok(![...PREP, `${Q}:find`].some(k => offers(a, k)), `${value}, ${app}`);
      assert.ok(a.now.length || a.life.questions.length || a.quiet.kind === 'external', `${value}, ${app}: something comes next`);
      assert.ok(!(app === 'accepted' && offers(a, 'conditions:a')), 'the offer has been met or missed, so its conditions are not homework');
    }
    const missed = at(first, { system, country, answers: said('missed', first) });
    assert.equal(missed.now[0].key, 'route:2027'); assert.match(missed.now[0].why, /Call the university first/);
  });
}

test('only a usual month is known: it says so, and never that results are out', () => {
  for (const today of ['2027-08-12', '2027-08-20', '2027-08-31']) {
    const a = at(today, { app: 'none' }), all = JSON.stringify([asked(a), a.summary, a.now, a.quiet]);
    assert.match(asked(a).why, /^They usually come out in August\. Your school has the exact day\.$/);
    assert.equal(asked(a).over, 'Your results');
    assert.doesNotMatch(all, /have usually come out|results are (in|out)\b(?! yet)/i, today);
  }
  assert.match(at('2027-08-02', { app: 'none', system: 'HK_DSE', country: 'HK' }).summary, /Results have usually come out by now/);
});
test('not yet: help finding them leads, and it asks again in days, sooner when a university is waiting', () => {
  assert.equal(again(at('2027-08-12', { app: 'none' })), '2027-08-19');
  for (const app of ['accepted', 'offer', 'waiting']) assert.equal(again(at('2027-08-12', { app })), '2027-08-14', app);
  assert.equal(again(at('2027-08-12', { day: '2027-08-12' })), '2027-08-13', 'its day has come');
  // Singapore's A-Levels: the application itself is waiting for them.
  assert.equal(again(at('2027-03-01', { system: 'SG_A_Level', country: 'SG', app: 'none' })), '2027-03-03');
  const a = at('2027-08-12', { answers: said('not-yet', '2027-08-12', '2027-08-14') });
  assert.ok(!asked(a)); assert.equal(a.now[0].key, `${Q}:find`);
  assert.equal(a.now[0].tasks[0].date, '2027-08-12'); assert.ok(!PREP.some(k => offers(a, k)), 'getting ready doesn’t come back');
  assert.ok(a.life.checkIn <= '2027-08-14'); assert.ok(a.life.resultsQuestion, 'they can say so before it asks');
  assert.ok(asked(at('2027-08-14', { answers: said('not-yet', '2027-08-12', '2027-08-14') })), 'asked again');
});
test('early results: they can be recorded before the usual day', () => {
  const a = at('2027-07-20');
  assert.ok(!asked(a)); assert.deepEqual(a.life.resultsQuestion.options.map((/** @type {any} */ o) => o.value), ['met', 'missed', 'not-yet']);
  assert.ok(!at('2027-06-01').life.resultsQuestion, 'not while exams are on'); assert.ok(!at('2027-04-01').life.resultsQuestion);
  const done = at('2027-07-20', { answers: said('met', '2027-07-20') });
  assert.ok(!PREP.some(k => offers(done, k))); assert.match(done.now[0].key, /^enrol:/);
  // Final grades in My progress say the same. Others don't, and nor do ones from before the exams.
  const grade = (/** @type {string} */ kind, /** @type {string} */ date) => at('2027-07-20', { gradeLog: [{ id: 'g', subject: 'Physics', kind, grade: 'A', date }] });
  assert.equal(asked(grade('final', '2027-07-19')).why, 'You added final grades to My progress.');
  assert.ok(!offers(grade('final', '2027-07-19'), PREP[0]));
  assert.ok(!asked(grade('final', '2027-03-01')) && !asked(grade('assessment', '2027-07-19')));
});
test('delayed results: a new day stops the asking, brings preparation back, and asks again on the day', () => {
  const o = { day: '2027-08-26', answers: said('not-yet', '2027-08-12', '2027-08-14') };
  const wait = at('2027-08-18', o);
  assert.ok(!asked(wait) && !offers(wait, `${Q}:find`) && offers(wait, PREP[0]));
  assert.equal(asked(at('2027-08-26', o)).over, 'Results day', 'an answer from before the day says nothing about it');
  assert.ok(!asked(at('2027-08-26', { ...o, answers: said('not-yet', '2027-08-26', '2027-08-27') })));
  assert.ok(asked(at('2027-08-27', { ...o, answers: said('not-yet', '2027-08-26', '2027-08-27') })));
});
test('only a final results day counts as one, and no deadline rule applies to it', () => {
  for (const t of ['Results day', 'A-level results day', 'A Level results', 'my IB results day', 'Final results day', 'HKDSE results release']) assert.ok(Deadlines.isResultsDay(t), t);
  for (const t of ['Mock results day', 'GCSE results day', 'SAT results', 'Collect results slip', 'Send results to UCL']) assert.ok(!Deadlines.isResultsDay(t), t);
  for (const owner of ['me', 'school', 'university']) {
    const a = at('2027-08-20', { day: '2027-08-12', title: 'Results day', owner });
    assert.ok(!a.life.questions.some((/** @type {any} */ q) => q.id.startsWith('met:')), 'nobody is asked if they met it');
    assert.ok(asked(a));
  }
  assert.equal(at('2027-03-01', { day: '2027-01-20', title: 'Results day' }).life.finals.day, '', 'before the exams, it isn’t theirs');
});
test('a saved plan: steps from before the day go, and finished ones stay', () => {
  const step = (/** @type {string} */ key, /** @type {any} */ more = {}) => ({ id: key, key, type: 'results-check', area: 'applications', text: key, minutes: 10, addedOn: '2027-06-20', dueDate: '2027-07-01', origin: 'altiora', status: 'open', done: false, outcome: '', data: {}, params: {}, targetIds: [], requirementIds: [], ...more });
  const items = [step(PREP[0], { done: true, doneOn: '2027-07-01' }), step(PREP[1], { type: 'results-plan' })];
  const run = (/** @type {string} */ today, answers = {}) => { const a = at(today, { items, answers }); return Time.reconcile({ items: /** @type {any} */ (items), wanted: a.wanted, today, valid: a.valid, known: a.known, first: a.first }).items.map(i => i.key); };
  assert.ok(run('2027-07-20').includes(PREP[1]));
  for (const keys of [run('2027-08-12'), run('2027-07-20', said('met', '2027-07-20'))]) { assert.ok(keys.includes(PREP[0]), 'history is kept'); assert.ok(!keys.includes(PREP[1])); }
});
test('a known results day is one line in the plan, and isn’t a date anyone missed', () => {
  const list = (/** @type {string} */ today) => { const a = at(today, { day: '2027-08-12' }); return Time.build({ deadlines: a.deadlines, items: [], entryYear: 2027, steps: a.roadmap.steps, today }).filter(e => /results/i.test(e.title) && e.kind !== 'task' && !e.step?.type?.startsWith('results-')); };
  assert.deepEqual(list('2027-07-20').map(e => [e.kind, e.date, e.status]), [['fixed', '2027-08-12', 'open']]);
  assert.equal(list('2027-08-20')[0].status, 'done');
});
test('a date with no confirmation is marked as urgent around the day it fell last year, and only then', () => {
  const earlier = { entryYear: 2027, records: [{ id: 'u', kind: 'application', title: 'UCAS deadline', date: '2027-01-13', targets: [{ id: 'a', name: 'A' }], source: { url: 'https://example.org' }, lastChecked: '2026-12-01' }] };
  const soon = (/** @type {string} */ today) => Time.build({ deadlines: { records: [] }, earlier, items: [], entryYear: 2028, steps: [], today })[0].soon;
  assert.deepEqual(['2027-06-01', '2027-12-01', '2027-12-02', '2028-01-13', '2028-02-12', '2028-02-13'].map(soon), [false, false, true, true, true, false]);
  // Several dates, one row: it quotes the one that is close.
  const two = { entryYear: 2027, records: [['a', '2026-09-28'], ['b', '2026-12-14']].map(([id, date]) => ({ id, kind: 'test-registration', title: 'ESAT registration', date, targets: [], source: { url: 'https://example.org' }, lastChecked: '2026-12-01' })) };
  const rows = Time.build({ deadlines: { records: [] }, earlier: two, items: [], entryYear: 2028, steps: [], today: '2027-12-10' });
  assert.deepEqual(rows.map((/** @type {any} */ e) => [e.id, e.deadline.date]), [['check:a', '2026-12-14']]);
});
test('a test whose months have begun, with no day of the student’s own, is never warned about as if it were ahead', () => {
  for (const name of ['ESAT', 'UCAT', 'LNAT', 'TMUA', 'SAT', 'ACT']) for (const status of ['considering', 'registered']) for (let today = '2027-06-01'; today < '2028-06-01'; today = Time.addDays(today, 9)) {
    const deadlines = Deadlines.buildDeadlines(/** @type {any} */ ({ official: null, applicationYear: 2027, today, student: [], targets: [] }));
    const a = Counsel.advise({ today, years: 0, entryYear: 2028, cycleEntryYear: 2028, profile: { ...F.profile, stories: 0, testPlans: [{ test: name, status, targetDate: null }] }, scale: ['A*', 'A', 'B', 'C'], fields: [], targets: [], deadlines, items: [], testInfo: admissionTestInfo, sittings: Sittings, journey: { applications: {}, answers: {} } });
    for (const r of a.roadmap.risks) assert.ok(r.date >= today && !/-\d/.test(r.why), `${name}, ${today}: ${r.title}, ${r.date}, ${r.why}`);
  }
});
