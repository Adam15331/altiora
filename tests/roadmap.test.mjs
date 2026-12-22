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
const Sittings = require('../data/deadlines/sat-act.js');
const { admissionTestInfo } = require('../data/admissionTestInfo.js');

const T0 = '2026-12-22', SCALE = ['A*', 'A', 'B', 'C', 'D', 'E'];
const course = (/** @type {string} */ id, /** @type {string} */ country, /** @type {any} */ o = {}) => ({ id, name: id, courseName: id, university: id, url: 'https://example.org', field: 'engineering', country, tests: [], testsVerified: false, tag: '',
  result: { system: 'UK_A_Level', checks: [], unverified: [], provisional: (o.tests ?? []).map((/** @type {string} */ t) => ({ key: `${id}#test:${t}`, status: 'insufficient-data', text: t })) },
  assessment: { extras: [], subjects: { state: 'met', rules: [] }, grades: { state: 'unknown' }, overall: { id: 'unknown', label: '' }, confidence: {}, minutes: 0 }, ...o });
/** @param {any} [o] */
function advise(o = {}) {
  const { today = T0, entryYear = 2028, targets = [], student = [], items = [], profile = {}, ...rest } = o;
  const chosen = Deadlines.sittingDates({ sittings: Sittings, plans: profile.testPlans ?? [], today });
  const deadlines = entryYear === 2027 ? Deadlines.buildDeadlines({ official, targets, student, applicationYear: 2026, today, chosen }) : Deadlines.buildDeadlines({ official: null, targets, student, applicationYear: entryYear - 1, today, chosen });
  return { deadlines, items, today, entryYear, ...Counsel.advise({ today, years: entryYear - 2027, entryYear, cycleEntryYear: 2027, startMonth: 9, scale: SCALE, fields: [], targets, deadlines, items, testInfo: admissionTestInfo, sittings: Sittings,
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
    if ((o.entryYear ?? 2028) !== 2027) assert.notEqual(s.sure, 'official', `${who}: ${s.id}`);   // no student here has chosen an SAT or ACT date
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
test('which records ask for the SAT or ACT: only a checked one that says required', () => {
  const rec = (/** @type {string} */ text, status = 'verified') => [{ category: 'satAct', verificationStatus: status, entry: { items: [text] } }];
  assert.equal(Road.needsSat(rec('SAT or ACT required for all applicants')), true);
  for (const r of [rec('SAT or ACT optional'), rec('Test-optional'), rec('SAT or ACT required', 'unverified'), []]) assert.equal(Road.needsSat(r), false);
});

/* ─── The SAT and ACT ─── */
const US = [course('us-b', 'US', { satAct: true })], plan = (/** @type {string} */ test, /** @type {string} */ targetDate = '', status = 'planned') => ({ profile: { testPlans: [{ id: 't', test, status, targetDate }] } });
test('a course that requires it: a suggested sitting with time to prepare, its source, and both tests still open', () => {
  const a = advise({ targets: US }), sit = find(a, 'sit:SAT');
  assert.equal(sit.title, 'Sit the SAT or ACT');
  assert.equal(sit.sure, 'suggested', 'the date is published, but choosing it is Altiora’s idea');
  assert.equal(sit.from, '2027-06-05');
  assert.match(sit.source.url, /^https:\/\/satsuite\.collegeboard\.org\//);
  assert.match(sit.note, /every country/);
  assert.equal(find(a, 'look:SAT').title, 'Choose between the SAT and the ACT');
  assert.equal(find(advise({ targets: [course('us-b', 'US')] }), 'sit:SAT'), undefined, 'not when no record asks for it');
});
test('a student can choose it with no course that asks for it, even while only considering it', () => {
  for (const targets of [[], [course('uk-a', 'UK')]]) for (const status of ['considering', 'planned']) {
    const a = advise({ targets, ...plan('ACT', '', status) }), ids = steps(a).map((/** @type {any} */ s) => s.id);
    for (const id of ['try:ACT', 'practise:ACT', 'timed:ACT', 'register:ACT', 'sit:ACT', 'score:ACT']) assert.ok(ids.includes(id), `${status} ${targets.length}: ${id}`);
    assert.match(find(a, 'sit:ACT').note, /outside the US/);
    const card = a.all.find((/** @type {any} */ c) => c.key === 'test-prep:ACT');
    assert.match(card.why, /your own choice/);
  }
  const dropped = advise({ ...plan('ACT', '', 'considering'), journey: { applications: {}, answers: { 'sat:ACT:2028': { value: 'drop' } } } });
  assert.equal(find(dropped, 'sit:ACT'), undefined, 'and can put it down again');
});
test('official, expected, unknown and unpublished dates are never mixed up', () => {
  const official1 = advise(plan('SAT', '2027-05-01'));
  assert.equal(find(official1, 'sit:SAT').sure, 'official');
  assert.deepEqual(official1.deadlines.records.map((/** @type {any} */ d) => [d.id, d.date, d.sourceType]), [['sat-2027-05-01-reg', '2027-04-16', 'official'], ['sat-2027-05-01-sit', '2027-05-01', 'official']]);
  const expected = advise(plan('SAT', '2027-08-28')), s = find(expected, 'sit:SAT');
  assert.equal(s.sure, 'typical');
  assert.match(`${s.when} ${s.note}`, /^expected 28 August 2027 .*anticipated.*could change.*hasn’t published when registration closes/);
  assert.deepEqual(expected.deadlines.records, [], 'an expected date is never listed as a fixed one');
  const odd = find(advise(plan('SAT', '2027-04-14')), 'sit:SAT');
  assert.equal(odd.sure, 'student');
  assert.match(odd.note, /doesn’t list this day/);
  const far = find(advise({ entryYear: 2030, ...plan('SAT') }), 'sit:SAT');
  assert.deepEqual([far.sure, far.from, far.to], ['typical', '2029-03-01', '2029-06-30']);
  assert.match(far.note, /planning window/);
});
test('ACT’s two-day sittings, and the last day to register late', () => {
  const a = advise({ today: '2027-01-20', ...plan('ACT', '2027-02-13') });
  assert.deepEqual(a.deadlines.records.map((/** @type {any} */ d) => [d.title, d.date, d.endDate]), [['ACT late registration closes', '2027-01-29', null], ['ACT test day', '2027-02-12', '2027-02-13']]);
  assert.match(a.all.find((/** @type {any} */ c) => c.key === 'test:ACT').why, /Late registration closes on 29 January/);
});

/* ─── Worked back from the date ─── */
const PREP = ['look', 'try', 'practise', 'timed'];
test('another sitting moves every step before it, by the same number of days', () => {
  for (const [id, one, two, extra] of [['SAT', '2027-10-09', '2027-11-06', {}], ['ESAT', '2027-10-12', '2027-10-19', { targets: [course('uk-a', 'UK', { tests: ['ESAT'] })] }]]) {
    const a = advise({ ...plan(/** @type {string} */ (id), /** @type {string} */ (one)), .../** @type {any} */ (extra) }), b = advise({ ...plan(/** @type {string} */ (id), /** @type {string} */ (two)), .../** @type {any} */ (extra) });
    const by = Time.daysBetween(one, two);
    for (const k of PREP) for (const end of ['from', 'to']) assert.equal(Time.daysBetween(find(a, `${k}:${id}`)[end], find(b, `${k}:${id}`)[end]), by, `${id} ${k} ${end}`);
  }
  assert.ok(find(advise(plan('SAT', '2027-05-01')), 'register:SAT').to < find(advise(plan('SAT', '2027-06-05')), 'register:SAT').to);
});
test('steps already saved move with the sitting too, wherever they are in the order, and one the student placed stays', () => {
  const first = advise(plan('SAT', '2027-05-01')), task = (/** @type {string} */ type, /** @type {any} */ o = {}) => { const t = first.known.find((/** @type {any} */ x) => x.type === type); return saved(t.key, t.date, { type, anchorId: t.anchorId, anchorDate: t.anchorDate, params: t.params, ...o }); };
  const items = [task('test-try'), task('test-timed')], later = advise({ ...plan('SAT', '2027-10-09'), items });
  const move = (/** @type {any[]} */ list, /** @type {any} */ a) => Time.reconcile({ items: list, wanted: [], today: T0, valid: a.valid, known: a.known });
  const r = move(items, later);
  assert.equal(r.removed.length, 0, 'not due for months, but still needed');
  assert.equal(r.moved.length, 2);
  for (const m of r.moved) assert.ok(m.dueDate > m.from && m.reason === 'date' && m.anchorDate > '2027-05-01', m.key);
  const kept = move([task('test-timed', { pinned: true })], later);
  assert.equal(kept.moved.length, 0);
  const cleared = advise({ ...plan('SAT'), items }), q = move(items, cleared);
  assert.ok(q.items.every((/** @type {any} */ i) => !i.anchorId), 'no date: no longer tied to one');
});
test('less time: every step closes up, in order, and none is dropped without saying so', () => {
  const T = '2027-01-10';
  const near = advise({ today: T, ...plan('SAT', '2027-05-01') }), at = PREP.map(k => find(near, `${k}:SAT`));
  assert.ok(at.every(Boolean), 'sixteen weeks: all four are still there');
  for (const [i, s] of at.entries()) { assert.ok(s.from >= T && s.to < '2027-05-01'); if (i) assert.ok(s.from >= at[i - 1].from && s.to >= at[i - 1].to); }
  assert.deepEqual(near.roadmap.risks, []);
  const tight = advise({ today: T, ...plan('SAT', '2027-02-10') });
  assert.equal(find(tight, 'look:SAT'), undefined);
  assert.deepEqual(['try', 'practise', 'timed'].map(k => !!find(tight, `${k}:SAT`)), [true, true, true]);
  const risk = tight.roadmap.risks[0];
  assert.match(risk.why, /about 4 weeks.*usual plan takes about 8 months.*cover less/);
  assert.doesNotMatch(JSON.stringify(risk), /chance|likel|guarantee|probab/i);
});
test('too little time gives real options: a later sitting, a shorter plan, or going without', () => {
  const o = (/** @type {any} */ x) => advise({ today: '2027-02-01', ...x }).roadmap.risks.find((/** @type {any} */ r) => r.id === 'sit:SAT');
  const alone = o(plan('SAT', '2027-03-06'));
  assert.equal(alone.options[0].move, '2027-05-01');
  assert.match(alone.options[1].text, /shorter plan.*timed paper.*That’s about \d.* and you have about/);
  assert.match(alone.options[2].text, /None of your saved courses asks for it/);
  assert.match(o({ targets: US, ...plan('SAT', '2027-03-06') }).options[2].text, /doesn’t ask for it as well/);
  assert.match(o(plan('SAT', '2027-03-06', 'registered')).options[0].text, /change your booking/);
  const last1 = advise({ today: '2027-10-01', targets: US, ...plan('SAT', '2027-10-09') }).roadmap.risks.find((/** @type {any} */ r) => r.id === 'sit:SAT');
  assert.ok(!last1.options.some((/** @type {any} */ x) => x.move), 'no invented sitting');
  assert.match(last1.options[0].text, /no later sitting whose score would arrive/);
  const missed = o(plan('SAT', '2027-03-06')) && advise({ today: '2027-02-25', ...plan('SAT', '2027-03-06') });
  assert.match(missed.roadmap.risks[0].why, /Registration for this sitting closed on 23 February 2027/);
  assert.ok(missed.life.questions.some((/** @type {any} */ q) => q.id === 'registered:SAT:2028'));
});
test('weeks the student has blocked count as time they don’t have', () => {
  const p = { testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '2027-05-01' }] }, blocks = [{ id: 'b', title: 'Mocks', kind: 'exams', from: '2027-03-10', to: '2027-04-20' }];
  assert.equal(advise({ today: '2027-03-01', profile: { ...p } }).roadmap.risks.length, 0);
  assert.match(advise({ today: '2027-03-01', profile: { ...p, availability: { minutes: null, blocks } } }).roadmap.risks[0].why, /days you’ve blocked out/);
});
test('what a date needs and what only helps are told apart', () => {
  const a = advise({ targets: [course('uk-a', 'UK', { tests: ['ESAT'] })] });
  for (const id of ['draft', 'reference', 'final', 'exam-dates', 'try:ESAT', 'dates:ESAT', 'when:UK', 'enrol:housing']) assert.equal(find(a, id).core, true, id);
  for (const id of ['visit', 'look:ESAT', 'notes', 'project:2026', 'results-plan', 'enrol:first-week']) assert.equal(find(a, id).core, false, id);
});
test('a needed step whose usual time has gone stays, with a catch-up date', () => {
  const a = advise({ today: '2028-03-20', targets: [course('uk-a', 'UK')], journey: { applications: { 'uk-a': { status: 'submitted', on: '2028-01-10' } }, answers: {} } }), s = find(a, 'exam-dates');
  assert.ok(s?.late && s.to >= '2028-03-20', 'exam dates are still asked for six weeks before');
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
