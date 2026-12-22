// @ts-check
/* roadmap.js: the steps between now and starting university, their order, what
 * each follows, and which kind of date each has. Then the views and the rules
 * for weeks off in timeline.js. The same behaviour on the real page, with real
 * course records, is tests/e2e/roadmap.e2e.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** @type {any} */ const Road = require('../roadmap.js');
/** @type {any} */ const Time = require('../timeline.js');
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const CheckIn = require('../checkin.js');
/** @type {any} */ const Deadlines = require('../deadlines.js');
const official = require('../data/deadlines/2027.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');

const T0 = '2026-12-22', SCALE = ['A*', 'A', 'B', 'C', 'D', 'E'];
const course = (/** @type {string} */ id, /** @type {string} */ country, /** @type {any} */ o = {}) => ({ id, name: id, courseName: id, university: id, url: 'https://example.org', field: 'engineering', country, tests: [], testsVerified: false, tag: '',
  result: { system: 'UK_A_Level', checks: [], unverified: [], provisional: (o.tests ?? []).map((/** @type {string} */ t) => ({ key: `${id}#test:${t}`, status: 'insufficient-data', text: t })) },
  assessment: { extras: [], subjects: { state: 'met', rules: [] }, grades: { state: 'unknown' }, overall: { id: 'unknown', label: '' }, confidence: {}, minutes: 0 }, ...o });
/** @param {any} [o] */
function advise(o = {}) {
  const { today = T0, entryYear = 2028, targets = [], student = [], items = [], profile = {}, ...rest } = o;
  const deadlines = entryYear === 2027 ? Deadlines.buildDeadlines({ official, targets, student, applicationYear: 2026, today }) : Deadlines.buildDeadlines({ official: null, targets, student, applicationYear: entryYear - 1, today });
  return { deadlines, items, today, entryYear, ...Counsel.advise({ today, years: entryYear - 2027, entryYear, cycleEntryYear: 2027, startMonth: 9, scale: SCALE, fields: [], targets, deadlines, items, testInfo: admissionTestInfo,
    profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics'], predictedGrades: null, testPlans: [], stories: 0, projects: [], attempts: [], gradeLog: [], availability: { minutes: null, blocks: [] }, journey: { applications: {}, answers: {} }, ...profile }, ...rest }) };
}
const steps = (/** @type {any} */ a) => a.roadmap.steps;
const find = (/** @type {any} */ a, /** @type {string} */ id) => steps(a).find((/** @type {any} */ s) => s.id === id);
const entries = (/** @type {any} */ a) => Time.build({ deadlines: a.deadlines, items: a.items, entryYear: a.entryYear, today: a.today, steps: steps(a) });
const STUDENTS = /** @type {Record<string, any>} */ ({
  'Year 10, nothing saved': { entryYear: 2030, profile: { subjects: [] } },
  'Year 12, UK and US': { targets: [course('uk-a', 'UK', { tests: ['ESAT'] }), course('us-b', 'US', { satAct: true })] },
  'Year 13, UK': { entryYear: 2027, targets: [course('uk-a', 'UK')] },
  'Year 12, STEP and a portfolio': { targets: [course('uk-m', 'UK', { tests: ['STEP'] }), course('uk-d', 'UK', { assessment: { extras: [{ kind: 'portfolio', optional: false }], subjects: { state: 'met', rules: [] }, grades: { state: 'unknown' }, overall: { id: 'unknown', label: '' }, confidence: {} } })] },
  'summer before applying': { today: '2027-08-20', targets: [course('uk-a', 'UK', { tests: ['TMUA'] })] },
  'after the exams': { today: '2028-07-05', targets: [course('uk-a', 'UK')] },
});

test('every student: in order, nothing before what it follows, starting university last, no step twice', () => {
  for (const [who, o] of Object.entries(STUDENTS)) {
    const list = steps(advise(o)), at = new Map(list.map((/** @type {any} */ s, /** @type {number} */ i) => [s.id, i]));
    assert.ok(list.length > 3, who);
    assert.equal(at.size, list.length, `${who}: ids are unique`);
    assert.equal(new Set(list.map((/** @type {any} */ s) => `${s.title}|${s.from}`)).size, list.length, `${who}: titles are unique`);
    assert.equal(list[list.length - 1].id, 'start', who);
    list.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
      assert.ok(s.from <= s.to, `${who}: ${s.id}`);
      if (i) assert.ok(s.id === 'start' || s.place >= list[i - 1].place, `${who}: ${s.id} is out of order`);
      for (const a of s.after) assert.ok(Number(at.get(a)) < i, `${who}: ${s.id} comes before ${a}`);
      if (!s.major) assert.ok(s.minutes > 0, `${who}: ${s.id} has no time estimate`);
      assert.doesNotMatch(`${s.title} ${s.note}`, /\bapp\b|chance|likel|guarantee|probab/i);
    });
  }
});
test('only a date on an official page is called official, and windows say they are expected', () => {
  for (const [who, o] of Object.entries(STUDENTS)) for (const s of steps(advise(o))) {
    if ((o.entryYear ?? 2028) !== 2027) assert.notEqual(s.sure, 'official', `${who}: ${s.id}`);
    if (s.sure === 'typical') assert.doesNotMatch(s.when, /^\d/, `${who}: ${s.id} gives a day`);
  }
  assert.equal(find(advise(STUDENTS['Year 13, UK']), 'date:uk-deadline-january-2027').sure, 'official');
});
test('a test: understand, find a level, practise, check dates, register, sit, result', () => {
  const list = steps(advise({ targets: [course('uk-a', 'UK', { tests: ['ESAT'] })], items: [{ key: 'test-check:ESAT@2028', type: 'test-check', done: true, outcome: 'required', status: 'open', params: { test: 'ESAT', year: '2028' }, dueDate: T0, data: {} }] })).map((/** @type {any} */ s) => s.id);
  const at = ['look:ESAT', 'try:ESAT', 'practise:ESAT', 'dates:ESAT', 'register:ESAT', 'sit:ESAT', 'score:ESAT'].map(id => list.indexOf(id));
  assert.ok(at.every(i => i >= 0), String(at));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
test('Oxford and Cambridge plan for the first sitting; STEP comes after offers', () => {
  const early = find(advise({ targets: [course('c', 'UK', { tests: ['ESAT'], university: 'University of Cambridge' })] }), 'sit:ESAT'), other = find(advise({ targets: [course('i', 'UK', { tests: ['ESAT'] })] }), 'sit:ESAT');
  assert.equal(early.to, '2027-10-31');
  assert.ok(other.to > '2027-12-31');
  const step = advise({ targets: [course('m', 'UK', { tests: ['STEP'] })] });
  assert.ok(steps(step).filter((/** @type {any} */ s) => s.id === 'register:STEP' || s.id === 'maybe:STEP').every((/** @type {any} */ s) => s.from >= '2028-01-01'));
});
test('the SAT or ACT is planned only when a checked US record requires it, and its timing is a suggestion', () => {
  const rec = (/** @type {string} */ text, status = 'verified') => [{ category: 'satAct', verificationStatus: status, entry: { items: [text] } }];
  assert.equal(Road.needsSat(rec('SAT or ACT required for all applicants')), true);
  for (const r of [rec('SAT or ACT optional'), rec('Test-optional'), rec('SAT or ACT required', 'unverified'), []]) assert.equal(Road.needsSat(r), false);
  const a = advise({ targets: [course('us-b', 'US', { satAct: true })] });
  assert.equal(find(a, 'sit:SAT').sure, 'suggested');
  assert.ok(find(a, 'sit:SAT').to < '2028-01-01');
  assert.match(find(a, 'register:SAT').note, /no dates for this test/);
  assert.equal(find(advise({ targets: [course('us-b', 'US')] }), 'sit:SAT'), undefined);
});
test('too little time gives fewer steps, not a crush: only what matters stays, and says it is late', () => {
  const far = advise({ targets: [course('uk-a', 'UK', { tests: ['TMUA'] })] }), near = advise({ today: '2027-09-10', targets: [course('uk-a', 'UK', { tests: ['TMUA'], university: 'University of Cambridge' })] });
  const prep = (/** @type {any} */ a) => steps(a).filter((/** @type {any} */ s) => s.stream === 'test-prep');
  assert.ok(prep(near).length < prep(far).length + 1);
  assert.ok(!prep(near).some((/** @type {any} */ s) => s.id === 'look:TMUA'), 'no months of preparation in weeks');
  assert.ok(prep(near).filter((/** @type {any} */ s) => s.late).every((/** @type {any} */ s) => s.core));
});
test('a school date moves the writing, not the official or expected dates', () => {
  const targets = [course('uk-a', 'UK')], school = [{ id: 's1', title: 'School application date', date: '2027-09-20', courseId: null, owner: 'school', done: false }];
  const before = advise({ targets }), after = advise({ targets, student: school });
  assert.ok(find(before, 'draft').to > '2027-09-20');
  for (const id of ['notes', 'reference', 'draft', 'review']) assert.ok(find(after, id).to < '2027-09-20', id);
  assert.equal(find(after, 'ask-school'), undefined, 'it isn’t asked for again');
  assert.ok(find(after, 'apply').after.includes('date:s1'), 'applications go after the school’s own date');
  assert.equal(find(after, 'apply').to, find(before, 'apply').to);
});
test('a step in the saved plan isn’t listed twice, and a finished or refused one doesn’t come back', () => {
  const targets = [course('uk-a', 'UK')];
  for (const over of [{ status: 'open', done: false }, { status: 'open', done: true }, { status: 'dismissed', done: false }]) {
    const a = advise({ targets, items: [{ id: 'p1', key: 'visit:2028', type: 'visit', text: 'x', area: 'universities', dueDate: '2027-02-01', params: {}, data: {}, outcome: '', ...over }] });
    assert.equal(find(a, 'visit'), undefined, JSON.stringify(over));
    assert.ok(a.roadmap.covered.includes('visit'));
  }
});
test('another entry year moves the whole journey a year', () => {
  const targets = [course('uk-a', 'UK')], a = advise({ targets }), b = advise({ targets, entryYear: 2029 });
  for (const id of ['apply', 'exams', 'results', 'start']) assert.equal(find(b, id).from, `${Number(find(a, id).from.slice(0, 4)) + 1}${find(a, id).from.slice(4)}`, id);
});

/* ─── One list, six views ─── */
test('the six views are ranges of one list: each step in one school year, and nothing lost', () => {
  for (const [who, o] of Object.entries(STUDENTS)) {
    const a = advise(o), all = entries(a), ids = (/** @type {string} */ v) => { const x = Time.view(all, v, a.today); return [...x.dated, ...x.steps].map(e => e.id); };
    const [week, month, quarter, year, next, whole] = ['week', 'month', 'quarter', 'year', 'next', 'all'].map(ids);
    const inside = (/** @type {string[]} */ x, /** @type {string[]} */ y) => x.every(id => y.includes(id));
    assert.ok(inside(week, month) && inside(month, quarter) && inside(quarter, whole) && inside(year, whole) && inside(next, whole), who);
    assert.deepEqual(year.filter(id => next.includes(id)), [], `${who}: in both years`);
    const later = whole.filter(id => !year.includes(id) && !next.includes(id)), end = Time.range('next', a.today).to;
    assert.ok(later.every(id => { const e = all.find((/** @type {any} */ z) => z.id === id); return (e.step?.place ?? e.date) > end; }), who);
    assert.equal(whole.length, all.filter((/** @type {any} */ e) => e.status === 'open' && e.date).length, who);
  }
  assert.deepEqual([Time.range('year', '2026-12-22'), Time.range('next', '2026-12-22'), Time.range('year', '2027-02-01', 1)], [{ from: '2026-12-22', to: '2027-08-31' }, { from: '2027-09-01', to: '2028-08-31' }, { from: '2027-02-01', to: '2027-12-31' }]);
});

/* ─── Weeks off ─── */
const saved = (/** @type {string} */ key, /** @type {string} */ dueDate, /** @type {any} */ o = {}) => ({ id: key, key, type: 'own', area: 'academics', text: key, minutes: 60, dueDate, origin: 'altiora', status: 'open', done: false, pinned: false, edited: false, started: false, params: {}, data: {}, ...o });
const HOLIDAY = { minutes: 120, blocks: [{ id: 'b', title: 'Away', kind: 'holiday', from: '2026-12-26', to: '2027-01-09' }] };
test('a holiday moves free steps out, spread over the student’s time, and gives the reason', () => {
  const items = [saved('a', '2026-12-28'), saved('b', '2026-12-30'), saved('c', '2027-01-04'), saved('d', '2027-01-06'), saved('mine', '2026-12-29', { pinned: true }), saved('own', '2026-12-31', { origin: 'student' }), saved('done', '2026-12-28', { done: true })];
  const r = Time.reconcile({ items, wanted: items.filter(i => i.origin === 'altiora'), availability: HOLIDAY, today: T0 });
  assert.deepEqual(r.moved.map((/** @type {any} */ m) => m.id).sort(), ['a', 'b', 'c', 'd']);
  const on = r.moved.map((/** @type {any} */ m) => m.dueDate);
  assert.ok(on.every((/** @type {string} */ d) => !Time.blocked(d, HOLIDAY.blocks)));
  assert.equal(new Set(on).size, 4, 'not all on the first day back');
  assert.ok(r.moved.every((/** @type {any} */ m) => m.reason === 'off'));
});
test('a step tied to a date moves earlier, never past the date, and what follows a moved step follows it', () => {
  const tied = saved('draft', '2026-12-28', { anchorId: 'x', anchorDate: '2027-01-11' });
  const r = Time.reconcile({ items: [tied], wanted: [{ ...tied, date: '2026-12-28' }], availability: HOLIDAY, today: T0 });
  assert.equal(r.moved[0].dueDate, '2026-12-25');
  const first = saved('one', '2027-01-08'), second = saved('two', '2027-01-10'), q = Time.reconcile({ items: [first, second], wanted: [first, { ...second, after: 'one' }], availability: HOLIDAY, today: T0 });
  const by = Object.fromEntries(q.items.map((/** @type {any} */ i) => [i.key, i.dueDate]));
  assert.ok(by.two > by.one, JSON.stringify(by));
  assert.equal(q.moved.find((/** @type {any} */ m) => m.id === 'two').reason, 'after');
});
test('the check-in moves a step out of a week off too', () => {
  const it = saved('a', '2026-12-28'), r = CheckIn.propose({ items: [it], wanted: [it], today: T0, minutes: 120, blocks: HOLIDAY.blocks });
  assert.equal(r.moved.length, 1);
  assert.match(r.moved[0].reason, /can’t work/);
  assert.ok(!Time.blocked(r.moved[0].dueDate, HOLIDAY.blocks));
});

/* ─── Dates at risk ─── */
test('a date is at risk when the work left doesn’t fit the time left, or its usual steps are late', () => {
  const targets = [course('uk-a', 'UK')], a = advise({ entryYear: 2027, targets }), id = 'uk-deadline-january-2027';
  const tied = (/** @type {number} */ minutes, /** @type {any} */ params = {}) => [saved('draft', '2027-01-02', { minutes, params, anchorId: id, anchorDate: '2027-01-13', text: 'Finish a draft' })];
  const risk = (/** @type {any[]} */ items, /** @type {any} */ availability = { minutes: 120, blocks: [] }, today = T0) => Road.risks({ today, entryYear: 2027, deadlines: a.deadlines, items, availability, life: a.life, profile: { testPlans: [] } }).find((/** @type {any} */ r) => r.id === id);
  assert.equal(risk(tied(60)), undefined);
  assert.match(risk(tied(900)).why, /more to do than time/);
  assert.match(risk(tied(60, { missed: '1' })).why, /usual time/);
  assert.match(risk(tied(60), { minutes: 600, blocks: HOLIDAY.blocks }).why, /weeks off/);
  assert.equal(risk(tied(900), undefined, '2026-10-20'), undefined, 'not months ahead');
});
