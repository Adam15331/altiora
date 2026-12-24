// @ts-check
/* A date that has passed (lifecycle.js, counsel.js). Three things are settled, in this order, before anything
 * becomes a step: did they already apply, can anything still be done, and what else is open. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const Outcomes = require('../outcomes.js');
/** @type {any} */ const TC = require('../target-comparison.js');
/** @type {any} */ const Assessment = require('../course-assessment.js');
const Deadlines = require('../deadlines.js'), official = require('../data/deadlines/2027.js');
const F = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/engineering-2026-12.json'), 'utf8'));
const CODES = ['Mathematics_Standard', 'Mathematics_Advanced', 'Physics'], CODE_OF = { Mathematics: CODES[0], 'Further Mathematics': CODES[1], Physics: CODES[2] };
const target = (/** @type {any} */ c) => { const result = TC.compareTarget({ profile: F.profile, target: c, records: c.records, studentCodes: CODES, codeOf: CODE_OF });
  return { id: c.id, name: `${c.university} ${c.name}`, courseName: c.name, university: c.university, url: 'https://example.org', field: c.category, country: c.country, result, assessment: Assessment.assess({ course: c, records: c.records, result, profile: F.profile }) }; };
const [IMP, CAM] = F.courses.map(target);
const SCHOOL = { id: 's', title: 'School reference deadline', date: '2027-01-08', courseId: null, done: false, owner: 'school' };
/** A Year 13 applying for 2027. @param {string} today @param {any} [o] */
function year13(today, { targets = [IMP], own = [], answers = {}, items = [], applications = {} } = {}) {
  const deadlines = Deadlines.buildDeadlines({ official, applicationYear: 2026, today, student: own, targets: targets.map(t => ({ id: t.id, name: t.name, country: 'UK', university: t.university, tests: [], testsVerified: false })) });
  return Counsel.advise({ today, years: 0, entryYear: 2027, cycleEntryYear: 2027, profile: { ...F.profile, stories: 0 }, scale: ['A*', 'A', 'B', 'C', 'D', 'E'], fields: [], targets, deadlines, items, journey: { applications, answers } });
}
const said = (/** @type {string} */ value, /** @type {string} */ on) => ({ value, on, again: '' });
const lead = (/** @type {any} */ a) => a.life.questions.find((/** @type {any} */ q) => q.leads)?.id ?? '';
const step = (/** @type {any} */ a) => a.all.find((/** @type {any} */ c) => c.key.startsWith('missed:'));
const APPLIED = 'applied:UK:2027';

test('a closing date has passed: they are asked first, and nothing overdue is made from it', () => {
  const a = year13('2027-01-20', { own: [SCHOOL] });
  assert.equal(lead(a), APPLIED);
  assert.equal(a.life.questions.filter((/** @type {any} */ q) => q.id.startsWith('met:')).length, 0, 'one question settles both dates');
  assert.ok(!a.all.some((/** @type {any} */ c) => /^(missed|submit|apply):/.test(c.key)), a.all.map((/** @type {any} */ c) => c.key).join());
});
test('already applied: the date is settled and never comes back', () => {
  const a = year13('2027-01-20', { own: [SCHOOL], applications: { [IMP.id]: { status: 'submitted', on: '2027-01-05' } } });
  assert.equal(lead(a), '');
  assert.ok(!step(a) && !a.all.some((/** @type {any} */ c) => c.key.startsWith('submit:')));
});
test('not applied, and it’s the only course: ask the university first, with what else there is', () => {
  const a = year13('2027-01-20', { answers: { [APPLIED]: said('no', '2027-01-20') } });
  assert.equal(a.now[0].key, 'missed:uk-deadline-january-2027');
  assert.match(a.now[0].title, /^Ask if .*Imperial.* still takes applications$/);
  assert.match(a.now[0].why, /was 13 January 2027.*Only the university can say/);
  assert.equal(a.now[0].tasks[0].date, '2027-01-20', 'for today, not for two weeks’ time');
  assert.equal(lead(a), '');
});
test('an answer from before the date says nothing about it', () => {
  assert.equal(lead(year13('2027-01-20', { answers: { [APPLIED]: said('no', '2027-01-10') } })), APPLIED);
});
test('one course has closed and another hasn’t: only the first is asked about, and the open one keeps its place', () => {
  const a = year13('2026-12-20', { targets: [CAM, IMP] }), q = a.life.questions.find((/** @type {any} */ x) => x.id === APPLIED);
  assert.match(q.text, /Cambridge/); assert.doesNotMatch(q.text, /Imperial/);
  assert.match(q.why, /15 October 2026.*Imperial.*13 January 2027/);
  assert.deepEqual(q.options.map((/** @type {any} */ o) => o.value), ['yes', 'only', 'no', 'drop']);
  const only = q.options[1].effects[0], all = q.options[0].effects[0];
  assert.deepEqual([only.ids, all.ids.length], [[CAM.id], 2]);
  const b = year13('2026-12-20', { targets: [CAM, IMP], answers: { [APPLIED]: said('no', '2026-12-20') } }), send = b.all.find((/** @type {any} */ c) => c.key.startsWith('submit:'));
  assert.deepEqual(send.targetIds, [IMP.id], 'an application is never sent to a course that has closed');
  assert.match(send.why, /13 January 2027/);
  assert.ok(!step(b) || b.all.indexOf(step(b)) > b.all.indexOf(send), 'what is open comes before what has gone');
});
test('the school’s date has gone but the university’s hasn’t: sending it leads, and the school is asked today', () => {
  const a = year13('2027-01-10', { own: [SCHOOL] });
  assert.equal(a.now[0].key, 'submit:2027:UK');
  assert.ok(a.life.questions.some((/** @type {any} */ q) => q.id === 'met:s' && !q.leads));
  const b = year13('2027-01-10', { own: [SCHOOL], answers: { 'met:s': said('no', '2027-01-10') } });
  assert.equal(b.now[0].key, 'missed:s');
  assert.match(b.now[0].title, /^Ask your school/); assert.match(b.now[0].why, /13 January 2027/);
  assert.match(Counsel.guideFor(b.now[0].tasks[0]).steps[0], /handles applications/);
  const c = year13('2027-01-10', { own: [SCHOOL], answers: { 'met:s': said('yes', '2027-01-10') } });
  assert.ok(!step(c));
});
test('they asked and it’s closed: the next step is another route, not the same date again', () => {
  const key = 'missed:uk-deadline-january-2027', answers = { [APPLIED]: said('no', '2027-01-20') };
  const items = [{ id: 'm', key, type: 'missed-date', done: true, status: 'open', outcome: 'closed', doneOn: '2027-01-21', dueDate: '2027-01-20', addedOn: '2027-01-20', params: {}, targetIds: [IMP.id], area: 'applications', text: 'Ask', data: {}, minutes: 15, origin: 'altiora' }];
  const a = year13('2027-01-22', { answers, items });
  assert.equal(a.now[0].key, 'route:2027'); assert.ok(!step(a));
  const open = year13('2027-01-22', { answers, items: [{ ...items[0], outcome: 'possible' }] });
  assert.ok(open.all.some((/** @type {any} */ c) => c.key === 'submit:2027:UK'), 'or, if it’s possible, sending it');
});
test('after a month nothing about it comes before the rest, and after two it isn’t raised', () => {
  assert.equal(lead(year13('2027-02-20')), '');
  assert.doesNotMatch(year13('2027-02-20', { answers: { [APPLIED]: said('no', '2027-01-20') } }).now[0].key, /^missed:/);
  assert.ok(!step(year13('2027-04-10', { answers: { [APPLIED]: said('no', '2027-01-20') } })));
});
test('a date they set for themselves can be moved, and never becomes a question for a university', () => {
  const mine = { id: 'm', title: 'Finish my project log', date: '2026-12-18', courseId: null, done: false, owner: 'me' };
  const a = year13('2026-12-23', { own: [mine] }), q = a.life.questions.find((/** @type {any} */ x) => x.id === 'met:m');
  assert.ok(q && !q.leads); assert.deepEqual(q.options.map((/** @type {any} */ o) => o.value), ['yes', 'move', 'drop']);
  assert.ok(!step(a));
});
test('no answer is a judgement about them, and none promises anything', () => {
  for (const [on, o] of /** @type {[string, any][]} */ ([['2027-01-20', {}], ['2027-01-20', { answers: { [APPLIED]: said('no', '2027-01-20') } }], ['2027-01-10', { own: [SCHOOL], answers: { 'met:s': said('no', '2027-01-10') } }]])) {
    const a = year13(on, o), text = JSON.stringify([a.life.questions, a.now, Outcomes.OUTCOMES['missed-date']]);
    assert.doesNotMatch(text, /\bapp\b|chance|likel|guarantee|too late|overdue|fail/i);
  }
});
test('every saved course has closed: nothing is planned towards an application that can’t be sent, or a page that no longer matters', () => {
  const PREP = ['notes', 'reference', 'draft', 'review', 'final', 'apply:UK'];
  const steps = (/** @type {any} */ a) => a.roadmap.steps.map((/** @type {any} */ s) => s.id);
  const after = year13('2027-01-20'), before = year13('2027-01-05');
  assert.ok(steps(before).some((/** @type {string} */ id) => PREP.includes(id)), 'before the date, the application is prepared');
  assert.deepEqual(steps(after).filter((/** @type {string} */ id) => PREP.includes(id)), []);
  assert.ok(!after.all.some((/** @type {any} */ c) => c.key === 'source'));
  // One course still open: its application goes on being prepared.
  assert.ok(steps(year13('2026-12-20', { targets: [CAM, IMP] })).some((/** @type {string} */ id) => PREP.includes(id)));
});
