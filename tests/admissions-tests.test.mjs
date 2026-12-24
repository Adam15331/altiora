// @ts-check
/* Admissions test registration through the whole cycle, for every test, with the real course records and the real
 * dates (lifecycle.js tests, read by Home, My plan, Applications, the printed summary and shared copies).
 * What must hold: before it opens, when to check; open, register; a confirmed date gone, ask; registered, prepare for
 * the right sitting; missed, what is left and for which courses; no confirmed date, the official page and never "closed". */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const TC = require('../target-comparison.js');
/** @type {any} */ const Assessment = require('../course-assessment.js');
const Deadlines = require('../deadlines.js'), official = require('../data/deadlines/2027.js'), sittings = require('../data/deadlines/sat-act.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');
const Records = require('../requirement-records.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());

const PROFILE = { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'A' }, currentGrades: {}, testPlans: [], stories: 0 };
const shortName = (/** @type {any} */ c) => `${c.university} ${c.name}`;
/** @param {string} id @returns {any} */
function target(id) {
  const c = courses.find(x => x.id === id); assert.ok(c, id);
  const records = Records.recordsFor({ config, cycle, course: c });
  const result = TC.compareTarget({ profile: PROFILE, target: c, records, studentCodes: ['Mathematics_Standard', 'Physics', 'Chemistry'], codeOf: {} });
  return { id: c.id, name: shortName(c), courseName: c.name, university: c.university, url: 'https://example.org', field: c.category, country: c.country, tests: c.admissionTests ?? [], result, assessment: Assessment.assess({ course: c, records, result, profile: PROFILE }) };
}
const IMPERIAL = target('uk-electrical-imperial'), CAMBRIDGE = target('uk-engineering-cambridge');
/**
 * One student on one day.
 * @param {string} today @param {any} [o]
 */
function on(today, { targets = [IMPERIAL], plans = [], answers = {}, items = [], entryYear = 2027, applications = {}, attempts = [], student = [] } = {}) {
  const years = entryYear - 2027 + (today < '2027-09-01' ? 0 : -1);
  const deadlines = { ...Deadlines.buildDeadlines({ official, applicationYear: entryYear - 1, today, student, targets: targets.map((/** @type {any} */ t) => ({ id: t.id, name: t.name, country: t.country, university: t.university, tests: t.tests, testsVerified: true })) }),
    testDates: Deadlines.testDates({ official, tests: plans.map((/** @type {any} */ p) => p.test), entryYear }) };
  return Counsel.advise({ today, years, entryYear, cycleEntryYear: 2027, profile: { ...PROFILE, testPlans: plans, attempts }, scale: ['A*', 'A', 'B', 'C', 'D', 'E'], fields: [], targets, deadlines, items, testInfo: admissionTestInfo, sittings, journey: { applications, answers } });
}

/* One course per test, with that test's own confirmed closing date for 2027 entry. */
const TESTS = [
  { id: 'UCAT', t: target('uk-medicine-imperial'), open: '2026-08-10', last: '2026-09-16', next: '2026-09-17' },
  { id: 'TMUA', t: target('uk-cs-cambridge'), before: '2026-06-10', open: '2026-09-10', last: '2026-09-28', next: '2026-09-29' },
  { id: 'ESAT', t: CAMBRIDGE, before: '2026-06-10', open: '2026-09-10', last: '2026-09-28', next: '2026-09-29' },
  { id: 'TARA', t: target('uk-ppe-oxford'), before: '2026-06-10', open: '2026-09-10', last: '2026-09-28', next: '2026-09-29' },
  { id: 'LNAT', t: target('uk-law-oxford'), before: '2026-07-10', open: '2026-08-20', last: '2026-09-15', next: '2026-09-16' },
];
const words = (/** @type {any} */ a) => JSON.stringify([a.now, a.all.map((/** @type {any} */ c) => [c.title, c.why, c.short, c.tasks.map((/** @type {any} */ x) => x.text)])]);
const PRACTICE = /^(test-try|test-timed|test-topic|test-review)$/;
const practice = (/** @type {any} */ a, /** @type {string} */ id) => a.all.flatMap((/** @type {any} */ c) => c.tasks).filter((/** @type {any} */ x) => PRACTICE.test(x.type) && x.params?.test === id);
const roadPractice = (/** @type {any} */ a, /** @type {string} */ id) => a.roadmap.steps.filter((/** @type {any} */ x) => !x.done && (x.test === id || x.params?.test === id) && /practi|timed|score|register/i.test(x.title ?? x.text ?? ''));

for (const { id, t, before, open, last, next } of TESTS) {
  if (before) test(`${id}: before registration opens, it says when to check and never asks or offers it`, () => {
    const s = on(before, { targets: [t] }).life.tests[id];
    assert.equal(s.stage, 'before');
    assert.match(s.line, /usually opens in \w+ 2026\. Check the official page then\./);
    assert.ok(!on(before, { targets: [t] }).life.questions.some((/** @type {any} */ q) => q.id.startsWith('registered:')));
  });
  test(`${id}: open through its last day, with the confirmed date`, () => {
    for (const day of [open, last]) {
      const a = on(day, { targets: [t] }), s = a.life.tests[id];
      assert.equal(s.stage, 'open', day);
      assert.match(s.line, /^Registration closes on \d+ September 2026\.$/);
      assert.ok(!a.life.questions.some((/** @type {any} */ q) => q.id.startsWith(`registered:${id}`)));
    }
  });
  test(`${id}: the day after it closes, it asks, and nothing assumes the student registered`, () => {
    const a = on(next, { targets: [t] }), s = a.life.tests[id];
    assert.equal(s.stage, 'ask');
    assert.equal(s.ask.text, `Did you register for the ${id}?`);
    assert.match(s.say, /Not recorded: did you register\?$/);
    assert.match(s.link.url, /^https:\/\//);
    assert.deepEqual(practice(a, id), [], 'no practice');
    assert.deepEqual(roadPractice(a, id), [], 'no practice on the roadmap');
    assert.ok(!a.all.some((/** @type {any} */ c) => new RegExp(`^Register for the ${id}`).test(c.title)), 'no registration offered');
    const sit = a.life.milestones.find((/** @type {any} */ m) => m.id === `sit:${id}`);
    if (sit) assert.match(sit.title, /if you registered/);
  });
  test(`${id}: registered means prepare, and the question is not asked again`, () => {
    const a = on(next, { targets: [t], plans: [{ test: id, status: 'registered', targetDate: '' }], answers: { [`registered:${id}:2027`]: { value: 'yes', on: next, again: '' } } });
    assert.equal(a.life.tests[id].stage, 'registered');
    assert.ok(practice(a, id).length > 0);
    assert.ok(!a.life.questions.some((/** @type {any} */ q) => q.id === `registered:${id}:2027`));
  });
  test(`${id}: missed names the course and what is left, and never moves the student to another year`, () => {
    const a = on(next, { targets: [t], answers: { [`registered:${id}:2027`]: { value: 'no', on: next, again: '' } } }), s = a.life.tests[id], late = a.all.find((/** @type {any} */ c) => c.key.startsWith(`test-late:${id}`));
    assert.equal(s.stage, 'missed');
    assert.ok(late, 'a step about what is still possible');
    assert.ok(`${late.title} ${late.why}`.includes(t.name));
    assert.deepEqual(practice(a, id), []);
    assert.doesNotMatch(words(a), /2028 entry|next (year|cycle)/i);
    assert.ok(!a.life.milestones.some((/** @type {any} */ m) => [`sit:${id}`, `register:${id}`].includes(m.id)));
  });
  test(`${id}: "I don't need it" ends it`, () => {
    const a = on(next, { targets: [t], answers: { [`registered:${id}:2027`]: { value: 'drop', on: next, again: '' } } });
    assert.equal(a.life.tests[id].stage, 'dropped');
    assert.ok(!a.all.some((/** @type {any} */ c) => c.tasks.some((/** @type {any} */ x) => x.params?.test === id)));
  });
  test(`${id}: with no confirmed date, usual months are never called closed`, () => {
    for (let m = 0; m < 14; m++) {
      const day = new Date(Date.UTC(2027, 5 + m, 12)).toISOString().slice(0, 10), a = on(day, { targets: [t], entryYear: 2028 }), s = a.life.tests[id];
      if (!s) continue;
      assert.doesNotMatch(`${s.line} ${s.ask?.why ?? ''}`, /closed on/, day);
      if (day < `2028-04`) assert.notEqual(s.stage, 'missed', day);
      if (s.stage === 'check') assert.match(s.ask.why, /no confirmed date for 2028 entry/);
      assert.ok(!s.closedOn, day);
    }
  });
}

test('ESAT in the review’s Year 13 scenario: each course keeps its own date, and only the sitting it accepts is offered', () => {
  const both = [IMPERIAL, CAMBRIDGE], a = on('2026-12-23', { targets: both }), s = a.life.tests.ESAT;
  assert.equal(s.stage, 'ask');
  assert.match(s.ask.why, /^Registration closed in 2026: 28 September for University of Cambridge Engineering/);
  assert.match(s.ask.why, /21 December for Imperial College London/);
  assert.ok(a.life.questions.find((/** @type {any} */ q) => q.id === 'registered:ESAT:2027')?.leads);
  // Between the two dates only Imperial is still open, and the text says so.
  const m = on('2026-11-20', { targets: both }).life.tests.ESAT;
  assert.ok(m.some);
  assert.match(m.register, /Imperial/);
  assert.doesNotMatch(m.register, /Cambridge/);
  assert.match(m.gone, /Cambridge/);
  // Booked for January: Cambridge asked for October, so it is named rather than assumed to accept it.
  const b = on('2026-12-23', { targets: both, plans: [{ test: 'ESAT', status: 'registered', targetDate: '' }], answers: { 'registered:ESAT:2027': { value: 'yes', on: '2026-12-23', again: '' } } });
  assert.deepEqual(b.life.tests.ESAT.lost.map((/** @type {any} */ c) => c.id), ['uk-engineering-cambridge']);
  assert.match(words(b), /Cambridge Engineering BA\/MEng asked for an earlier sitting/);
});

test('STEP: only an offer brings it in', () => {
  const t = target('uk-maths-cambridge');
  for (const day of ['2027-03-10', '2027-05-05', '2027-07-20']) {
    const a = on(day, { targets: [t] });
    assert.equal(a.life.tests.STEP.stage, 'before', day);
    assert.ok(!a.life.questions.some((/** @type {any} */ q) => /STEP/.test(q.text)), day);
  }
  assert.equal(on('2027-03-10', { targets: [t], applications: { [t.id]: { status: 'submitted', on: '2026-10-10', decision: 'conditional', decidedOn: '2027-01-20' } } }).life.tests.STEP.stage, 'open');
  assert.equal(on('2027-05-05', { targets: [t], applications: { [t.id]: { status: 'submitted', on: '2026-10-10', decision: 'conditional', decidedOn: '2027-01-20' } } }).life.tests.STEP.stage, 'ask');
});

test('a course that has answered, or is off the list, no longer brings its test into the plan', () => {
  for (const app of [{ status: 'submitted', on: '2026-10-10', decision: 'rejected', decidedOn: '2026-12-20' }, { status: 'not-applying', on: '2026-10-10' }]) {
    for (const plans of [[], [{ test: 'ESAT', status: 'planned', targetDate: '' }]]) {
    const a = on('2026-12-23', { targets: [CAMBRIDGE], plans, applications: { [CAMBRIDGE.id]: app } });
    assert.ok(!a.life.questions.some((/** @type {any} */ q) => q.id.startsWith('registered:ESAT')));
    assert.ok(!a.all.some((/** @type {any} */ c) => c.tasks.some((/** @type {any} */ x) => x.params?.test === 'ESAT')));
    }
  }
});

test('SAT: each sitting has its own closing date, and one Altiora can’t find is sent to the official page', () => {
  const sat = (/** @type {string} */ day, /** @type {string} */ targetDate) => { const a = on(day, { targets: [], plans: [{ test: 'SAT', status: 'planned', targetDate }], entryYear: 2028 }); return { a, s: a.life.tests.SAT }; };
  assert.match(sat('2026-12-23', '2027-03-06').s.line, /^Registration closes on 19 February 2027\.$/);
  const shut = sat('2027-02-27', '2027-03-06');
  assert.equal(shut.s.stage, 'ask');
  assert.deepEqual(practice(shut.a, 'SAT'), []);
  // Not a published sitting: no closing date is made up, and it isn't called closed.
  const odd = sat('2026-12-23', '2027-03-13').s;
  assert.match(odd.line, /doesn’t list this day/);
  assert.equal(odd.closedOn, '');
});

/* Heading, step and button: whatever is recommended, the heading names the step the button opens. */
const COMMON = new Set(['your', 'with', 'this', 'that', 'what', 'about', 'entry', 'before', 'university', 'college', 'course', 'once', 'test', 'more', 'last', 'next']);
const stems = (/** @type {string} */ x) => new Set(x.toLowerCase().replace(/[^a-z ]/g, ' ').split(' ').filter(w => w.length > 3 && !COMMON.has(w)).map(w => w.slice(0, 4)));
test('every recommendation is headed by the step it opens', () => {
  /** @type {string[]} */ const bad = []; let seen = 0;
  const sets = [[], [IMPERIAL, CAMBRIDGE], [TESTS[0].t], [TESTS[4].t]], own = [{ id: 's', title: 'School reference deadline', date: '2027-01-08', courseId: null, done: false, owner: 'school' }];
  for (const entryYear of [2027, 2028]) for (let m = 0; m < 20; m++) {
    const day = new Date(Date.UTC(2026, 8 + m, 12)).toISOString().slice(0, 10);
    if (day > `${entryYear}-08`) continue;
    for (const targets of sets) for (const plans of [[], [{ test: 'SAT', status: 'planned', targetDate: '2027-05-01', target: 1400 }]]) {
      /** @type {any[]} */ let items = [];
      for (let k = 0; k < 3; k++) {
        const a = on(day, { targets, plans, items, entryYear, student: own }), done = new Set(items.map(i => i.key));
        for (const c of a.all) {
          const t = c.tasks.find((/** @type {any} */ x) => !done.has(x.key));
          if (!t || t.type === 'activity') continue;   // an activity is named in full on its own page
          seen++;
          const head = stems(c.title), step = stems(t.text);
          if (![...head].some(w => step.has(w))) bad.push(`${c.title} => ${t.text}`);
          assert.notEqual(Counsel.labelFor(t), 'Open step', t.type);
        }
        items = [...items, ...a.all.flatMap((/** @type {any} */ c) => { const t = c.tasks.find((/** @type {any} */ x) => !done.has(x.key)); return t ? [{ ...t, id: t.key, done: true, doneOn: day, addedOn: day, dueDate: day, status: 'open', outcome: '', data: {}, params: t.params ?? {} }] : []; })];
      }
    }
  }
  assert.ok(seen > 200, `only ${seen} looked at`);
  assert.deepEqual([...new Set(bad)], []);
});
