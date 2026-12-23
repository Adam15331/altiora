// @ts-check
/* The weekly experience: timeline.js, counsel.js, progress.js, checkin.js and
 * the version 6 saved data. Every date is synthetic or from a frozen fixture. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Time = require('../timeline.js');
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const Progress = require('../progress.js');
/** @type {any} */ const Activities = require('../activities.js');
/** @type {any} */ const CheckIn = require('../checkin.js');
/** @type {any} */ const TC = require('../target-comparison.js');
/** @type {any} */ const Assessment = require('../course-assessment.js');
const Records = require('../requirement-records.js');
const Deadlines = require('../deadlines.js');
const Calendar = require('../calendar-export.js');
const F = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/engineering-2026-12.json'), 'utf8'));

const AL = ['A*', 'A', 'B', 'C', 'D', 'E'];
const CODES = ['Mathematics_Standard', 'Mathematics_Advanced', 'Physics'], CODE_OF = { Mathematics: CODES[0], 'Further Mathematics': CODES[1], Physics: CODES[2] };
// The comparison and the reading of it, as main.js makes them.
const read = (/** @type {any} */ c, /** @type {any} */ profile) => { const result = TC.compareTarget({ profile, target: c, records: c.records, studentCodes: CODES, codeOf: CODE_OF }); return { result, assessment: Assessment.assess({ course: c, records: c.records, result, hasSubjects: true, entryYear: 2028, codes: CODES }) }; };
const target = (/** @type {any} */ c, /** @type {any} */ profile = F.profile) => ({ id: c.id, name: `${c.university} ${c.name}`, courseName: c.name, university: c.university, url: 'https://example.org', field: c.category, country: c.country,
  ...read(c, profile) });
const base = (/** @type {any} */ over = {}) => ({ today: F.today, years: 1, entryYear: 2028, cycleEntryYear: 2027, profile: { ...F.profile, stories: 0 }, scale: AL, targets: [], fields: [], ...over });
const plan = (/** @type {any} */ a, /** @type {any} */ over = {}) => Time.reconcile({ items: [], wanted: a.wanted, today: F.today, ...over });
const textOf = (/** @type {any} */ a) => JSON.stringify([a.summary, a.now, a.waits]);

/* ─── The two December regressions ─── */
for (const source of ['frozen', 'live']) {
  const courses = async () => {
    if (source === 'frozen') return F.courses;
    const [cs, config, cycle] = [await loadCourses(), await loadConfig(), await loadCycle('2027')];
    return F.courses.map((/** @type {any} */ f) => { const c = cs.find((/** @type {any} */ x) => x.id === f.id); return { ...f, records: Records.recordsFor({ config, cycle, course: c }) }; });
  };
  test(`Imperial alone (${source} data): a source check, a teacher review and a comparison, with the uncertainty stated`, async () => {
    const [imperial] = await courses();
    const a = Counsel.advise(base({ targets: [target(imperial)], fields: ['engineering'] }));
    const types = a.wanted.map((/** @type {any} */ t) => t.type);
    for (const t of ['source-check', 'agenda', 'compare']) assert.ok(types.includes(t), t);
    assert.deepEqual(a.now.map((/** @type {any} */ c) => c.tasks[0].type).sort(), ['agenda', 'compare', 'source-check']);
    assert.match(a.summary, /ambitious at BBB/);
    assert.match(a.summary, /still need checking for 2028 entry/);
    assert.doesNotMatch(textOf(a), /ineligible|not eligible|rejected|impossible|can’t get in|chance|probab|likel/i);
    assert.ok(plan(a).items.length >= 6);
  });
  test(`Imperial and Cambridge (${source} data): never a test-only plan, and the 2027 rule is a question for 2028`, async () => {
    const both = (await courses()).map((/** @type {any} */ c) => target(c));
    const a = Counsel.advise(base({ targets: both, fields: ['engineering'] }));
    const { items } = plan(a);
    const by = (/** @type {string} */ x) => items.filter((/** @type {any} */ i) => i.area === x).length;
    assert.ok(by('academics') >= 2 && by('universities') >= 2);
    assert.ok(by('tests') <= 2 && by('tests') < items.length / 3, 'proportionate');
    assert.deepEqual(a.now.map((/** @type {any} */ c) => c.area).sort(), ['academics', 'universities', 'universities']);
    const check = a.wanted.find((/** @type {any} */ t) => t.type === 'test-check');
    assert.match(check.text, /whether 2028 entry needs the ESAT/);
    assert.ok(!a.wanted.some((/** @type {any} */ t) => ['test-book', 'test-timed'].includes(t.type)), 'no sitting or booking');
    // One shared test is one task, whatever asks for it.
    assert.equal(a.wanted.filter((/** @type {any} */ t) => t.type === 'test-check').length, 1);
    assert.deepEqual(check.targetIds.length, 2);
  });
}
test('an official 2027 date is never a 2028 deadline: it becomes an undated check', () => {
  const official = { entryYear: 2027, records: [{ id: 'esat-oct', kind: 'test', title: 'ESAT October sitting', date: '2026-10-12', applies: { test: 'ESAT' }, source: { url: 'https://esat-tmua.ac.uk/', label: 'x' }, sourceSnippet: 'q', lastVerified: '2026-10-19', status: 'verified' }] };
  const t = [{ id: 'c', name: 'C', country: 'UK', university: 'U', tests: ['ESAT'], testsVerified: true }];
  const now = Deadlines.buildDeadlines({ official, targets: t, student: [], applicationYear: 2027, today: F.today });
  assert.equal(now.records.length, 0);
  const before = Deadlines.buildDeadlines({ official, targets: t, student: [], applicationYear: 2026, today: '2026-01-01' });
  const entries = Time.build({ deadlines: now, earlier: { entryYear: 2027, records: before.records }, items: [], entryYear: 2028, today: F.today });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, 'check');
  assert.equal(entries[0].date, null);
  assert.match(entries[0].title, /not confirmed for 2028 entry/);
  assert.equal(Time.view(entries, 'week', F.today).checks.length, 1, 'undated checks stay visible in every view');
  assert.equal(Time.taskEvents(entries).length, 0, 'and never reach the calendar');
});

/* ─── Useful guidance without data ─── */
test('the landing page’s example week is what the rules really give that student', () => {
  const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const { now } = Counsel.advise(base({ targets: [target(F.courses[0])], fields: ['engineering'] }));
  assert.deepEqual(now.map((/** @type {any} */ c) => c.tasks[0].type), ['agenda', 'compare', 'source-check']);
  const example = index.slice(index.indexOf('id="example"'), index.indexOf('id="trust"'));
  const shown = [...example.matchAll(/data-sample-minutes="(\d+)">\1 min</g)].map(m => Number(m[1]));
  assert.deepEqual(shown, now.map((/** @type {any} */ c) => c.tasks[0].minutes));
  // Its three titles are the advice's own, in the same order.
  let at = -1;
  for (const c of now) { const i = example.indexOf(`>${c.title}<`, at + 1); assert.ok(i > at, c.title); at = i; }
});

test('no targets, no grades, no subjects: still something to do, and nothing invented', () => {
  const none = { qualificationSystem: 'UK_A_Level', subjects: [], predictedGrades: null, stories: 0 };
  const young = Counsel.advise(base({ years: 3, entryYear: 2030, reason: 'undecided', profile: none }));
  assert.equal(young.now[0].area, 'exploration');
  assert.equal(young.now[0].tasks[0].type, 'activity');
  assert.equal(young.now[0].tasks[2].type, 'reflect', 'it says when to reflect');
  const unsure = Counsel.advise(base({ years: null, entryYear: null, profile: none }));
  assert.ok(unsure.now.length >= 1);
  assert.doesNotMatch(textOf({ ...unsure, now: unsure.now.map((/** @type {any} */ c) => ({ ...c, milestone: c.milestone ?? '' })) }), /null|undefined|NaN/);
  const choosing = Counsel.advise(base({ years: 2, entryYear: 2029, reason: 'subjects', profile: none }));
  assert.equal(choosing.now[0].tasks[0].type, 'subjects');
});
test('everything met: maintenance and a next step, or an honest reason to wait', () => {
  const p = { ...F.profile, predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' }, stories: 2 };
  const a = Counsel.advise(base({ profile: p, targets: F.courses.map((/** @type {any} */ c) => target(c, p)) }));
  assert.ok(a.now.length >= 1);
  assert.match(a.summary, /isn’t the same as an offer/);
  const items = a.all.flatMap((/** @type {any} */ c) => c.tasks).map((/** @type {any} */ t) => ({ ...t, done: true, status: 'open' }));
  const after = Counsel.advise(base({ profile: p, targets: F.courses.map((/** @type {any} */ c) => target(c, p)), items }));
  assert.ok(after.now.every((/** @type {any} */ c) => c.tasks.some((/** @type {any} */ t) => !items.some((/** @type {any} */ i) => i.key === t.key))), 'finished work is never suggested again');
});
test('dismissing a suggestion is respected, and the ranking is the same every time', () => {
  const s = base({ targets: [target(F.courses[0])] });
  const a = Counsel.advise(s);
  assert.deepEqual(Counsel.advise(s), a);
  const items = a.now[0].tasks.map((/** @type {any} */ t) => ({ ...t, status: 'dismissed', done: false }));
  assert.ok(!Counsel.advise({ ...s, items }).all.some((/** @type {any} */ c) => c.key === a.now[0].key));
});
test('each difficulty leads to a different step, and progress is recognised without changing the prediction', () => {
  const entry = (/** @type {any} */ o) => ({ id: o.date, subject: 'Physics', kind: 'assessment', grade: '', score: null, outOf: null, topic: 'momentum', feedback: '', difficulty: '', ...o });
  const steps = Progress.DIFFICULTIES.map((/** @type {any} */ d) => {
    const a = Counsel.advise(base({ profile: { ...F.profile, gradeLog: [entry({ date: '2026-12-01', grade: 'C', difficulty: d.id })] } }));
    const c = a.all.find((/** @type {any} */ x) => x.key.startsWith('fix:'));
    assert.match(c.why, new RegExp(d.label.slice(0, 12)));
    return c.tasks[0].type;
  });
  assert.equal(new Set(steps).size, 6);
  const up = Counsel.advise(base({ targets: [target(F.courses[0])], profile: { ...F.profile, gradeLog: [entry({ date: '2026-11-01', grade: 'C' }), entry({ date: '2026-12-10', grade: 'B', difficulty: 'timing' })] } }));
  assert.match(JSON.stringify(up.areas), /Physics moved from C to B/);
  assert.match(up.summary, /BBB/, 'the prediction is still BBB');
  assert.ok(up.all.some((/** @type {any} */ c) => c.key === 'review'), 'and the review stays');
});
test('guides: every task type can be done, says what finishes it, and makes no claim about admission', () => {
  for (const type of Counsel.TYPES) {
    const g = Counsel.guideFor({ type });
    assert.ok(g.smaller, type);
    if (type !== 'activity') assert.ok(g.steps.length >= 1 && g.evidence, type);
    assert.doesNotMatch(JSON.stringify(g), /\bapp\b|chance|guarantee|probab|likel/i, type);
  }
  for (const [f, v] of Object.entries(Activities.FIELDS)) for (const a of v.activities) {
    assert.ok(a.minutes <= 60 && a.steps.length === 3 && a.output && a.reflect, `${f}/${a.id}`);
    assert.doesNotMatch(JSON.stringify(a), /universit|admission|impress|stand out|chance/i, a.id);
  }
});
/* ─── Dates ─── */
test('worked example: school 10 October, external 15 October', () => {
  const w = Time.workBack({ school: '2027-10-10', external: '2027-10-15', today: '2027-09-01' });
  assert.equal(w.binding, '2027-10-10');
  assert.deepEqual(w.steps.map((/** @type {any} */ s) => s.date), ['2027-09-12', '2027-09-26', '2027-10-03']);
  assert.equal(w.compressed, false);
  const late = Time.workBack({ school: '2027-10-10', external: '2027-10-15', today: '2027-09-30' });
  assert.deepEqual(late.missed, ['reference', 'draft']);
  assert.deepEqual(late.steps.map((/** @type {any} */ s) => s.ideal), ['2027-09-12', '2027-09-26', '2027-10-03'], 'the original dates are kept');
  assert.ok(late.compressed && late.feasible);
  assert.ok(late.steps.every((/** @type {any} */ s) => s.date >= '2027-09-30' && s.date < '2027-10-10'));
  assert.deepEqual([...late.steps].map((/** @type {any} */ s) => s.date).sort(), late.steps.map((/** @type {any} */ s) => s.date), 'in order');
  assert.equal(Time.workBack({ school: '2027-10-10', today: '2027-10-09' }).feasible, false);
  assert.equal(Time.workBack({ school: '2027-10-10', today: '2027-10-11' }).passed, true);
});
test('school date known, external unknown: the school date stays and a separate check is added', () => {
  const t = target(F.courses[0]);
  const dl = Deadlines.buildDeadlines({ official: null, targets: [{ id: t.id, name: t.name, country: 'UK', university: 'x', tests: [], testsVerified: false }], student: [{ id: 's1', title: 'School submission', date: '2027-10-10', courseId: null, done: false, owner: 'school' }], applicationYear: 2027, today: '2027-09-01' });
  const a = Counsel.advise(base({ today: '2027-09-01', years: 0, targets: [t], deadlines: dl }));
  assert.ok(a.wanted.some((/** @type {any} */ x) => x.type === 'date-check'));
  assert.deepEqual(a.wanted.filter((/** @type {any} */ x) => x.anchorId === 's1').map((/** @type {any} */ x) => x.date), ['2027-09-12', '2027-09-26', '2027-10-03']);
  assert.ok(!a.wanted.some((/** @type {any} */ x) => x.type === 'ask-school'), 'the school’s date is known');
});
test('a changed deadline moves only the untouched steps tied to it', () => {
  const step = (/** @type {any} */ o) => ({ key: o.key, type: 'draft', text: 'x', minutes: 30, origin: 'altiora', status: 'open', done: false, dueDate: '2027-09-26', anchorId: 's1', anchorDate: '2027-10-10', ...o });
  const wanted = ['a', 'b', 'c'].map(key => ({ key, type: 'draft', text: 'x', minutes: 30, date: '2027-10-03', anchorId: 's1', anchorDate: '2027-10-17' }));
  const r = Time.reconcile({ items: [step({ key: 'a' }), step({ key: 'b', edited: true }), step({ key: 'c', done: true })], wanted, today: '2027-09-01' });
  assert.deepEqual(r.moved.map((/** @type {any} */ x) => [x.key, x.from, x.dueDate]), [['a', '2027-09-26', '2027-10-03']]);
});
test('a school date added later moves the same steps to it: never a second set', () => {
  const t = target(F.courses[0]);
  const own = (/** @type {any[]} */ student) => Deadlines.buildDeadlines({ official: null, targets: [{ id: t.id, name: t.name, country: 'UK', university: 'x', tests: [], testsVerified: false }], student, applicationYear: 2027, today: '2027-09-01' });
  const uni = { id: 'u', title: 'University date', date: '2027-10-20', courseId: null, done: false, owner: 'university' }, school = { id: 's', title: 'School date', date: '2027-10-10', courseId: null, done: false, owner: 'school' };
  const ask = (/** @type {any[]} */ d) => Counsel.advise(base({ today: '2027-09-01', years: 0, entryYear: 2028, targets: [t], deadlines: own(d) })).wanted;
  const one = Time.reconcile({ items: [], wanted: ask([uni]), today: '2027-09-01' }).items.map((/** @type {any} */ x) => ({ done: false, pinned: false, edited: false, started: false, ...x }));
  const two = Time.reconcile({ items: one, wanted: ask([uni, school]), today: '2027-09-01' });
  assert.deepEqual(two.moved.map((/** @type {any} */ x) => [x.type, x.dueDate, x.anchorId]), [['reference', '2027-09-12', 's'], ['draft', '2027-09-26', 's'], ['review', '2027-10-03', 's']]);
  assert.equal(two.items.filter((/** @type {any} */ x) => x.type === 'draft').length, 1);
});
test('recalculating changes nothing the second time, and never rolls a late step on', () => {
  const a = Counsel.advise(base({ targets: [target(F.courses[0])] }));
  const one = plan(a);
  const again = Time.reconcile({ items: one.items, wanted: a.wanted, today: F.today });
  assert.equal(again.changed, false);
  assert.deepEqual(again.items, one.items);
  const later = Time.reconcile({ items: one.items, wanted: a.wanted, today: '2027-01-20' });
  assert.equal(later.items.find((/** @type {any} */ x) => x.key === 'review:agenda').dueDate, one.items.find((/** @type {any} */ x) => x.key === 'review:agenda').dueDate);
  const entries = Time.build({ deadlines: null, items: one.items.map((/** @type {any} */ x, /** @type {number} */ i) => ({ ...x, id: `p${i}` })), today: '2027-01-20' });
  assert.ok(Time.view(entries, 'week', '2027-01-20').late.length > 0);
});
test('weekly time, blocked days and what doesn’t fit', () => {
  const t = (/** @type {number} */ n, /** @type {number} */ m) => ({ key: `k${n}`, type: 'practice', text: `t${n}`, minutes: m });
  const r = Time.schedule({ tasks: [t(1, 60), t(2, 45), t(3, 30)], availability: { minutes: 60 }, today: '2027-01-04' });
  assert.deepEqual(r.placed.map((/** @type {any} */ x) => Math.floor(Time.daysBetween('2027-01-04', x.dueDate) / 7)), [0, 1, 2]);
  const block = { id: 'b', kind: 'exams', title: 'Mocks', from: '2027-01-04', to: '2027-01-17' };
  assert.equal(Time.capacity('2027-01-04', { minutes: 120, blocks: [block] }), 0);
  assert.ok(Time.schedule({ tasks: [t(1, 60)], availability: { minutes: 120, blocks: [block] }, today: '2027-01-04' }).placed[0].dueDate > '2027-01-17');
  assert.equal(Time.schedule({ tasks: [t(1, 60)], availability: { minutes: 0 }, today: '2027-01-04' }).waiting[0].reason, 'time');
  const items = [30, 60, 60].map((m, i) => ({ key: `i${i}`, minutes: m, dueDate: '2027-01-06', done: false, status: 'open', anchorId: i === 0 ? 'd' : null }));
  const l = Time.load({ items, availability: { minutes: 90 }, today: '2027-01-04' });
  assert.deepEqual([l.planned, l.available, l.over], [150, 90, 60]);
  assert.ok(l.defer.every((/** @type {any} */ x) => !x.anchorId));
  assert.equal(Time.addDays('2028-02-28', 1), '2028-02-29', 'leap year');
  assert.equal(Time.addDays('2027-03-27', 7), '2027-04-03', 'across a clock change');
});
test('a published UK time is shown in the student’s own zone as well', () => {
  assert.equal(Time.localTime('2027-01-13', '18:00 UK time', 'Asia/Dubai'), '22:00 your time');
  assert.equal(Time.localTime('2026-10-15', '18:00 UK time', 'Asia/Dubai'), '21:00 your time', 'British Summer Time');
  assert.equal(Time.localTime('2027-01-13', '18:00 UK time', 'Asia/Singapore'), '02:00 your time, the next day');
  assert.equal(Time.localTime('2027-01-13', '18:00 UK time', 'Europe/London'), '');
  assert.equal(Time.localTime('2027-01-13', null, 'Asia/Dubai'), '', 'no time is made up');
});
test('a follow-up date brings the task back once', () => {
  const items = [{ key: 'review:meeting', type: 'meeting', area: 'academics', text: 'Meet', done: true, followUp: '2026-12-20', data: { topic: 'momentum' }, targetIds: [], status: 'open' }];
  const c = Counsel.advise(base({ items })).all.find((/** @type {any} */ x) => x.key.startsWith('again:'));
  assert.match(c.title, /momentum/);
  assert.ok(!Counsel.advise(base({ items: [{ ...items[0], followUp: '2027-02-01' }] })).all.some((/** @type {any} */ x) => x.key.startsWith('again:')));
});
test('calendar: stable ids, all-day, suggestions say so', () => {
  const entries = Time.build({ deadlines: null, items: [{ id: 'plan_1', key: 'a', text: 'Do it, now', dueDate: '2027-02-28', minutes: 20, status: 'open' }], today: '2027-01-01' });
  const [e] = Time.taskEvents(entries);
  assert.deepEqual([e.uid, e.date, e.end], ['task-plan_1@usealtiora.com', '20270228', '20270301']);
  assert.match(e.summary, /^Suggested: /);
  const ics = Calendar.buildIcs([e], { now: new Date('2027-01-01T00:00:00Z') });
  assert.match(ics, /DTSTART;VALUE=DATE:20270228/);
  assert.match(ics.replace(/\r\n /g, ''), /Not a deadline/);
});

/* ─── Progress ─── */
test('SAT 990 then 1240: +250, section scores asked for, nothing guessed', () => {
  const attempts = [{ id: 'a', test: 'SAT', date: '2026-10-01', total: 990, sections: {} }, { id: 'b', test: 'SAT', date: '2026-12-01', total: 1240, sections: {} }];
  const s = Progress.testSummary(attempts, 'SAT');
  assert.equal(s.change, 250);
  assert.deepEqual(s.missing, ['Reading and Writing', 'Math']);
  assert.equal(s.weakest, null);
  const us = { id: 'us', name: 'A US course', country: 'USA', field: 'cs', result: { checks: [], provisional: [], unverified: [] } };
  const st = base({ years: 1, targets: [us], profile: { qualificationSystem: 'US_AP', subjects: ['AP Calculus BC'], predictedGrades: null, attempts, stories: 0 } });
  const c = Counsel.advise(st).all.find((/** @type {any} */ x) => x.area === 'tests');
  assert.match(c.why, /went up by 250/);
  assert.deepEqual(c.tasks.map((/** @type {any} */ t) => t.type), ['test-sections', 'test-review', 'test-topic', 'test-timed'], 'mistakes before another timed paper');
  assert.doesNotMatch(JSON.stringify(c), /1[34]\d\d|target score/i, 'no made-up target');
  // Exams first.
  const busy = Counsel.advise({ ...st, availability: { minutes: 120, blocks: [{ kind: 'exams', title: 'Mocks', from: '2027-01-04', to: '2027-01-15' }] } });
  assert.ok(busy.all.find((/** @type {any} */ x) => x.area === 'tests').tasks[0].week >= 3);
  // The last US course goes: practice carries on. The student may have reasons of their own.
  const gone = Counsel.advise({ ...st, targets: [{ ...us, country: 'UK' }] });
  assert.equal(gone.all.find((/** @type {any} */ x) => x.area === 'tests').tasks[0].type, 'test-sections');
});
test('test scales reject impossible scores and never sum what isn’t a total', () => {
  assert.deepEqual(Progress.attemptProblems({ test: 'SAT', total: 1240, sections: { rw: 600, math: 640 } }), []);
  assert.match(Progress.attemptProblems({ test: 'SAT', total: 1240, sections: { rw: 600, math: 600 } })[0], /add up to 1200/);
  assert.match(Progress.attemptProblems({ test: 'SAT', total: 1245, sections: {} })[0], /400 to 1600/);
  assert.match(Progress.attemptProblems({ test: 'ESAT', total: 15, sections: {} })[0], /no total/);
  assert.deepEqual(Progress.attemptProblems({ test: 'ESAT', total: null, sections: { m1: 5.4 } }), []);
  assert.deepEqual(Progress.attemptProblems({ test: 'IELTS', total: 7.5, sections: {} }), [], 'no scale assumed');
  for (const t of Object.values(Progress.TESTS)) assert.ok(/^https:/.test(t.source.url) && /^\d{4}-/.test(t.checked));
});
test('trends compare only the same kind on the same scale', () => {
  const e = (/** @type {any} */ o) => ({ subject: 'Physics', kind: 'assessment', grade: '', score: null, outOf: null, ...o });
  const t = (/** @type {any[]} */ entries, kind = 'assessment') => Progress.trend({ entries, subject: 'Physics', kind, scale: AL });
  assert.equal(t([e({ id: '1', date: '2026-10-01', grade: 'C' }), e({ id: '2', date: '2026-11-01', kind: 'predicted', grade: 'A' })]), null);
  assert.equal(t([e({ id: '1', date: '2026-10-01', grade: 'C' }), e({ id: '2', date: '2026-11-01', score: 60, outOf: 80 })]), null);
  assert.equal(t([e({ id: '1', date: '2026-10-01', grade: 'C' }), e({ id: '2', date: '2026-11-01', grade: 'A' })]).steps, 2);
  assert.equal(t([e({ id: '1', date: '2026-10-01', score: 30, outOf: 60 }), e({ id: '2', date: '2026-11-01', score: 60, outOf: 80 })]).steps, 25);
});
test('a project already under way is taken further before a new one is suggested', () => {
  const p = (/** @type {string} */ stage) => Counsel.advise(base({ fields: ['cs'], profile: { ...F.profile, projects: [{ id: 'p1', title: 'My website', stage }], stories: 1 } })).all.find((/** @type {any} */ c) => c.area === 'projects');
  assert.deepEqual(['try', 'feedback', 'change'].map(x => p(x).tasks[0].type), ['project-feedback', 'project-change', 'project-reflect']);
});

/* ─── The six check-in transitions ─── */
const saved = (/** @type {any} */ s, /** @type {string} */ on = F.today) => Time.reconcile({ items: [], wanted: Counsel.advise(s).wanted, today: on }).items.map((/** @type {any} */ x) => ({ data: {}, done: false, ...x }));
test('check-in: one hour instead of four', () => {
  const s = base({ targets: F.courses.map((/** @type {any} */ c) => target(c)), fields: ['engineering'] });
  const items = Time.reconcile({ items: [], wanted: Counsel.advise(s).wanted, availability: { minutes: 240 }, today: F.today }).items.map((/** @type {any} */ x) => ({ data: {}, done: false, ...x }));
  const r = CheckIn.propose({ items, wanted: Counsel.advise({ ...s, items }).wanted, today: '2026-12-22', minutes: 60 });
  assert.ok(r.load.planned <= 60, `${r.load.planned}`);
  assert.ok(r.moved.length > 0);
  assert.match(r.summary, /1 hour this week/);
  assert.equal(r.kept.length + r.moved.length + r.paused.length, items.length, 'nothing disappears');
});
test('check-in: three missed weeks is a small restart, and fixed dates stay', () => {
  const s = base({ targets: F.courses.map((/** @type {any} */ c) => target(c)), fields: ['engineering'] });
  const items = [...saved(s), { id: 'x', key: 'd', type: 'draft', text: 'Draft', minutes: 60, area: 'applications', origin: 'altiora', status: 'open', done: false, data: {}, dueDate: '2027-01-20', anchorId: 's1', anchorDate: '2027-01-27' }];
  const today = '2027-01-14';
  const r = CheckIn.propose({ items, wanted: Counsel.advise({ ...s, today, items }).wanted, today, minutes: 120, away: 23 });
  assert.ok(r.restart);
  const week = r.items.filter((/** @type {any} */ x) => Time.isOpen(x) && x.dueDate <= Time.addDays(today, 6) && !x.anchorId);
  assert.ok(week.length <= 2, `${week.length} steps`);
  assert.equal(r.items.find((/** @type {any} */ x) => x.key === 'd').dueDate, '2027-01-20');
  assert.ok(r.items.filter((/** @type {any} */ x) => Time.isOpen(x)).every((/** @type {any} */ x) => x.dueDate >= today), 'no backlog');
  assert.match(r.summary, /small restart/);
});
test('check-in: a removed target keeps the shared test and pauses what only it needed', () => {
  const s = base({ targets: F.courses.map((/** @type {any} */ c) => target(c)) });
  const items = saved(s);
  const after = { ...s, targets: s.targets.slice(1), items };
  const r = CheckIn.propose({ items, wanted: Counsel.advise(after).wanted, today: '2026-12-29', minutes: 120 });
  assert.ok(r.items.some((/** @type {any} */ x) => x.key === 'test-check:ESAT' && Time.isOpen(x)), 'Cambridge still asks for it');
  assert.ok(r.paused.some((/** @type {any} */ x) => x.key === `source:${F.courses[0].id}`));
});
test('check-in: a changed entry year re-asks about applicability and keeps history', () => {
  const s = base({ targets: [target(F.courses[1])] });
  const items = saved(s).map((/** @type {any} */ x) => (x.key.startsWith('source:') ? { ...x, done: true, doneOn: '2026-12-23' } : x));
  const early = Counsel.advise({ ...s, entryYear: 2029, years: 2, items });
  assert.ok(!early.all.some((/** @type {any} */ c) => c.tasks[0].type === 'source-check'), 'a page for 2029 entry isn’t usually out yet');
  const moved = Counsel.advise({ ...s, today: '2028-01-10', entryYear: 2029, years: 1, items });
  const again = moved.all.find((/** @type {any} */ c) => c.tasks[0].type === 'source-check');
  assert.match(JSON.stringify(again), /2029 entry/);
  assert.match(again.tasks[0].key, /@2029$/, 'a new check for a new year, beside the finished one');
  assert.ok(CheckIn.propose({ items, wanted: moved.wanted, today: '2026-12-29', minutes: 120 }).items.some((/** @type {any} */ x) => x.key.startsWith('source:') && x.done), 'finished work is kept');
});
test('check-in: a student’s own edits, pins and notes never move', () => {
  const s = base({ targets: [target(F.courses[0])] });
  const items = saved(s).map((/** @type {any} */ x, /** @type {number} */ i) => ({ ...x, ...(i === 0 ? { edited: true, text: 'My words' } : i === 1 ? { pinned: true } : i === 2 ? { data: { note: 'hello' } } : {}) }));
  const r = CheckIn.propose({ items, wanted: [], today: '2026-12-29', minutes: 30 });
  for (let i = 0; i < 3; i++) assert.deepEqual(r.items.find((/** @type {any} */ x) => x.key === items[i].key), items[i]);
});
test('check-in: due after seven days, and a last visit isn’t a last review', () => {
  assert.equal(CheckIn.due({ lastOn: '', nextOn: '', startedOn: '2026-12-22', today: '2026-12-28' }).due, false);
  assert.equal(CheckIn.due({ lastOn: '', nextOn: '', startedOn: '2026-12-22', today: '2026-12-29' }).due, true);
  assert.equal(CheckIn.due({ lastOn: '2026-12-29', nextOn: '', startedOn: '2026-12-22', today: '2027-01-02' }).due, false);
});

/* ─── Saved data, version 6 ─── */
function loadState(/** @type {Record<string, string>} */ initial = {}, full = false) {
  const store = new Map(Object.entries(initial));
  const localStorage = { getItem: (/** @type {string} */ k) => store.get(k) ?? null, removeItem: (/** @type {string} */ k) => { store.delete(k); },
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => { if (full && !k.includes('probe')) throw new Error('quota'); store.set(k, String(v)); } };
  /** @type {any} */ const ctx = { window: { localStorage }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\nthis.S = AltioraState;`, ctx);
  return { S: ctx.S, store };
}
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const step = (/** @type {any} */ o) => ({ priorityKey: 'p', priorityTitle: 'P', type: 'practice', area: 'academics', text: 'Do it', minutes: 30, addedOn: '2026-12-22', dueDate: '2026-12-24', requirementIds: [], targetIds: [], origin: 'altiora', ...o });

test('an old save is upgraded, and kept as it was', () => {
  const old = JSON.stringify({ schemaVersion: 5, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Physics'], predictedGrades: { Physics: 'B' } }, shortlist: ['uk-engineering-cambridge'], planItems: [{ key: 'test#1', type: 'test', text: 'ESAT', addedOn: '2026-12-01', dueDate: '2026-12-20' }], meta: { hasOnboarded: true } });
  const { S, store } = loadState({ altiora_state_v1: old });
  assert.equal(store.get('altiora_before_v6'), old);
  assert.equal(S.getState().schemaVersion, 8);
  assert.equal(S.getPlanItems()[0].origin, 'earlier');
  assert.equal(S.getPlanItems()[0].area, 'tests');
  assert.ok(!('altiora_before_v6' in S.exportBackup().data), 'the copy stays on the device');
});
test('histories, time and projects: added, cleaned, exported and restored', () => {
  const { S } = loadState();
  S.setProfile({ qualificationSystem: 'IB', subjects: ['Physics'] });
  assert.ok(S.addRecord('gradeLog', { subject: 'Physics', kind: 'assessment', grade: '5', date: '2026-12-01', difficulty: 'timing' }));
  assert.equal(S.addRecord('gradeLog', { subject: 'Physics', kind: 'guess', grade: '5', date: '2026-12-01' }), null);
  assert.equal(S.addRecord('gradeLog', { subject: 'Physics', kind: 'final', date: '2026-12-01' }), null, 'a grade or a score is needed');
  assert.ok(S.addRecord('attempts', { test: 'SAT', date: '2026-12-01', total: 1240 }));
  assert.ok(S.addRecord('projects', { title: 'Website' }));
  S.setAvailability({ minutes: 60, blocks: [{ kind: 'exams', title: 'Mocks', from: '2027-01-04', to: '2027-01-15' }, { from: 'x', to: 'y' }] });
  assert.equal(S.getProfile().availability.blocks.length, 1);
  assert.equal(S.setEntryYear(2029), true);
  assert.equal(S.setEntryYear(99), false);
  const other = loadState().S;
  assert.equal(other.importBackup(JSON.stringify(S.exportBackup())).ok, true);
  assert.deepEqual(plain(other.getProfile()), plain(S.getProfile()));
  const bad = S.exportBackup(); const inner = JSON.parse(bad.data.altiora_state_v1); inner.profile.gradeLog[0].kind = 'made-up';
  bad.data.altiora_state_v1 = JSON.stringify(inner); bad.checksum.value = S.sha256Hex(bad.data.altiora_state_v1);
  assert.equal(other.importBackup(JSON.stringify(bad)).ok, false);
});
test('a revision can be undone once, keeping what was finished since', () => {
  const { S } = loadState();
  S.revisePlan({ planItems: [step({ key: 'a' }), step({ key: 'b' })], label: 'Built', today: '2026-12-22' });
  const [a] = S.getPlanItems();
  S.revisePlan({ planItems: [{ ...a, dueDate: '2027-01-05' }], label: 'Check-in', today: '2026-12-29', minutes: 60, review: { nextOn: '2027-01-05', blocker: '', summary: 'x' } });
  assert.equal(S.getReview().lastOn, '2026-12-29');
  S.updatePlanItem(a.id, { done: true, doneOn: '2026-12-29' });
  assert.equal(S.undoRevision(), true);
  assert.deepEqual(plain(S.getPlanItems().map((/** @type {any} */ x) => [x.key, x.dueDate, x.done])), [['a', '2026-12-24', true], ['b', '2026-12-24', false]]);
  assert.equal(S.getReview().lastOn, '');
  assert.equal(S.getProfile().availability.minutes, null);
  assert.equal(S.undoRevision(), false);
  assert.equal(S.revisePlan({ planItems: [step({ key: 'a', dueDate: 'soon' })], label: 'bad', today: '2026-12-29' }), false);
  assert.equal(S.getPlanItems().length, 2, 'a bad revision changes nothing');
});
test('when the browser can’t save, the page is told', () => {
  assert.equal(loadState({}, true).S.savingWorks(), false);
  assert.equal(loadState().S.savingWorks(), true);
});
test('a recent mark with a stated cause leads; an older or rising one does not', () => {
  const t = target(F.courses[0]);
  const mark = (/** @type {string} */ id, /** @type {string} */ date, /** @type {string} */ grade) => ({ id, subject: 'Physics', grade, date, kind: 'assessment', difficulty: 'timing', topic: 'Circuits', feedback: '' });
  const top = (/** @type {any[]} */ gradeLog) => { const b = base({ targets: [t] }); return Counsel.advise({ ...b, profile: { ...b.profile, gradeLog } }).now[0].key; };
  const day = (/** @type {number} */ n) => Time.addDays(base({}).today, n);
  assert.equal(top([]), 'review');
  assert.equal(top([mark('m1', day(-7), 'C')]), 'fix:m1');
  assert.equal(top([mark('m1', day(-40), 'C')]), 'review');
  assert.equal(top([mark('m1', day(-40), 'C'), mark('m2', day(-7), 'B')]), 'review');
});
test('one thread of work on grades: the cause they named leads, and the general review waits for it', () => {
  const b = base({ targets: [target(F.courses[0])] });
  const a = Counsel.advise({ ...b, profile: { ...b.profile, gradeLog: [{ id: 'm1', subject: 'Physics', grade: 'C', date: Time.addDays(b.today, -7), kind: 'assessment', difficulty: 'timing', topic: 'Circuits', feedback: '' }] } });
  assert.ok(a.now.some((/** @type {any} */ c) => c.key === 'fix:m1'));
  assert.equal(a.waits.find((/** @type {any} */ w) => w.key === 'review')?.why, 'After your work on Circuits.');
});
test('during exams: one thing at most, and the rest says it waits', () => {
  const b = base({ targets: [target(F.courses[0])] });
  const a = Counsel.advise({ ...b, availability: { minutes: 60, blocks: [{ from: b.today, to: Time.addDays(b.today, 20), kind: 'exams' }] } });
  assert.equal(a.now.length, 1);
  assert.ok(a.waits.length >= 2 && a.waits.every((/** @type {any} */ w) => w.why === 'After your exams.'));
});
test('grades in place and nothing tried yet: a small activity is in the week', () => {
  const strong = { ...F.profile, predictedGrades: Object.fromEntries(F.profile.subjects.map((/** @type {string} */ x) => [x, 'A*'])) };
  assert.ok(Counsel.advise(base({ targets: [target(F.courses[0], strong)], fields: ['engineering'], profile: { ...strong, stories: 0 } })).now.some((/** @type {any} */ c) => c.key.startsWith('activity:')));
});
test('SAT practice with a US course: the lowest section, not whether to keep the test', () => {
  const t = { ...target(F.courses[0]), country: 'US', tests: [] };
  const b = base({ targets: [t] });
  const attempts = [{ id: 'a2', test: 'SAT', date: '2026-12-12', official: false, total: 1240, sections: { rw: 560, math: 680 } }];
  const keys = Counsel.advise({ ...b, profile: { ...b.profile, attempts } }).all.map((/** @type {any} */ c) => c.key);
  assert.ok(keys.includes('test-review:SAT:a2') && !keys.includes('test-reason:SAT'));
});
test('a school date two weeks away leads', () => {
  const t = target(F.courses[0]), b = base({ targets: [t], years: 0 });
  const deadlines = Deadlines.buildDeadlines({ official: null, targets: [], student: [{ id: 's', title: 'School date', date: Time.addDays(b.today, 14), courseId: null, done: false, owner: 'school' }], applicationYear: 2027, today: b.today });
  assert.match(Counsel.advise({ ...b, deadlines }).now[0].key, /^apply:/);
});
test('a shared copy leaves out paused and dismissed steps, and what was written in a step', () => {
  const step = (/** @type {any} */ o) => ({ id: o.key, text: `Step ${o.key}`, dueDate: '2026-12-24', done: false, status: 'open', requirementIds: [], targetIds: [], data: { note: 'PRIVATE' }, blocker: 'PRIVATE', ...o });
  const out = require('../shared-context.js').buildContext({ include: ['plan'], createdAt: '2026-12-22T09:00:00Z', profile: { ...F.profile, gradeLog: [{ feedback: 'PRIVATE' }] }, targets: [],
    planItems: [step({ key: 'a' }), step({ key: 'b', status: 'paused' }), step({ key: 'c', status: 'dismissed' }), step({ key: 'd', done: true })] });
  assert.deepEqual(out.plan.map((/** @type {any} */ x) => x.id), ['a', 'd']);
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE/);
});
test('nothing new enters a shared file', () => {
  const Shared = fs.readFileSync(path.join(ROOT, 'shared-context.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'context-schema.js'), 'utf8');
  for (const k of ['gradeLog', 'attempts', 'projects', 'availability', 'visitReason', 'blocker', 'data:']) assert.ok(!new RegExp(`\\b${k.replace(':', '')}\\b`).test(k === 'data:' ? '' : Shared), k);
});

/* ─── Starting points, and where each area stands ─── */
test('what a student came for leads, with nothing else known', () => {
  const none = { qualificationSystem: 'UK_A_Level', subjects: [], predictedGrades: null, stories: 0 };
  const first = (/** @type {string} */ reason, /** @type {any} */ more = {}) => Counsel.advise(base({ years: 1, entryYear: 2028, reason, profile: { ...none, ...more } })).now[0].tasks[0].type;
  assert.equal(first('undecided'), 'activity');
  assert.equal(first('subjects'), 'subjects');
  assert.equal(first('improve'), 'log-grade');
  assert.equal(first('courses'), 'find-course');
  assert.equal(first('tests'), 'test-choose', 'a test, but not which');
  assert.equal(first('tests', { testPlans: [{ id: 't', test: 'ESAT', status: 'planned', targetDate: '' }] }), 'test-try');
  const offered = Counsel.REASONS.filter((/** @type {any} */ r) => !r.past).map((/** @type {any} */ r) => r.id);
  assert.deepEqual(offered, ['undecided', 'subjects', 'improve', 'courses', 'tests', 'applying', 'other']);
  assert.ok(Counsel.REASONS.some((/** @type {any} */ r) => r.id === 'deadline'), 'an older save still means something');
});
test('until the first step is done, what they came for has a place, or the reason it hasn’t', () => {
  const none = { qualificationSystem: 'UK_A_Level', subjects: [], predictedGrades: null, stories: 0 };
  const at = (/** @type {string} */ today, /** @type {number} */ years, /** @type {string} */ reason, /** @type {any} */ more = {}) => Counsel.advise(base({ today, years, entryYear: 2027 + years, reason, profile: none, ...more }));
  for (const today of ['2026-10-05', '2026-12-23', '2027-02-20', '2027-06-01']) for (const years of [0, 1, 2, 3]) for (const r of Counsel.REASONS.filter((/** @type {any} */ x) => !x.past && x.id !== 'other')) {
    const a = at(today, years, r.id), leads = a.now[0]?.points.reason > 0;
    assert.ok(!a.now.length || leads !== !!a.came, `${today}, ${years}, ${r.id}`);
    if (a.came) { assert.ok(a.came.why.length > 20 && a.came.why.length < 200, a.came.why); assert.doesNotMatch(a.came.why, /undefined|chance|likel|probab/); if (a.came.below) assert.ok(a.now.some((/** @type {any} */ c) => c.key === a.came.key)); }
  }
  const done = at('2026-12-23', 0, 'courses', { items: [{ id: 'x', key: 'x', type: 'own', area: 'academics', text: 'x', done: true, doneOn: '2026-12-20', dueDate: '2026-12-20', status: 'open', origin: 'student' }] });
  assert.equal(done.came, null, 'only until something is done');
});
test('a test named without a course gets its official dates, and only those that hold for any course', () => {
  const official = require('../data/deadlines/2027.js');
  const all = Deadlines.testDates({ official, tests: ['ESAT', 'LNAT'], entryYear: 2027 });
  assert.deepEqual(all.map((/** @type {any} */ d) => d.date), ['2026-09-28', '2026-10-12', '2026-12-21', '2027-01-04']);
  assert.deepEqual(Deadlines.testDates({ official, tests: ['ESAT'], entryYear: 2028 }), [], 'never another year’s');
});
test('each area says where it stands in words, or nothing when it doesn’t apply', () => {
  const states = (/** @type {any} */ s) => Object.fromEntries(Counsel.advise(base(s)).areas.filter((/** @type {any} */ a) => a.state).map((/** @type {any} */ a) => [a.id, a.state]));
  assert.deepEqual(states({ years: 3, entryYear: 2030, profile: { qualificationSystem: 'UK_A_Level', subjects: [], predictedGrades: null, stories: 0 } }), {});
  const s = states({ targets: [target(F.courses[0])], fields: ['engineering'] });
  assert.equal(s.academics, 'Needs attention');
  assert.equal(s.universities, 'One ambitious course saved');
  assert.equal(s.applications, 'Not yet due');
  assert.doesNotMatch(JSON.stringify(s), /%|\bscore|likel|chance|ready/i);
});

/* ─── Release audit (December 2026) ─── */
const planned = (/** @type {any} */ o) => ({ id: o.key, type: 'practice', text: o.key, minutes: 30, origin: 'altiora', status: 'open', done: false, pinned: false, edited: false, started: false, outcome: '', data: {}, params: {}, addedOn: '2026-12-20', dueDate: '2026-12-28', ...o });
test('the same step asked for again under a new key keeps its place: never two of it', () => {
  const wanted = [{ key: 'test-review:two', type: 'test-review', text: 'Review your SAT mistakes by topic', minutes: 40, params: { attempt: 'two' }, priorityKey: 'p2' }];
  const old = planned({ key: 'test-review:one', type: 'test-review', text: 'Review your SAT mistakes by topic', params: { attempt: 'one' } });
  const r = Time.reconcile({ items: [old], wanted, today: F.today });
  assert.deepEqual(r.items.map((/** @type {any} */ x) => [x.id, x.key, x.dueDate, x.params.attempt]), [['test-review:one', 'test-review:two', '2026-12-28', 'two']]);
  assert.equal(r.changed, false);
  // Finished, begun or answered: that one belongs to the first score, and the new score gets its own.
  for (const o of [{ done: true }, { started: true }, { outcome: 'waiting' }, { data: { note: 'x' } }]) assert.equal(Time.reconcile({ items: [{ ...old, ...o }], wanted, today: F.today, valid: new Set(['test-review:one']) }).items.length, 2, JSON.stringify(o));
});
test('the step to do first is never dated after the ones beside it, unless a date or the student put it there', () => {
  const items = [planned({ key: 'a', dueDate: '2026-12-29' }), planned({ key: 'b', dueDate: '2026-12-25' }), planned({ key: 'c', dueDate: '2026-12-27' })], first = ['a', 'b', 'c'];
  const on = (/** @type {any} */ o) => Time.reconcile({ items: [{ ...items[0], ...o }, items[1], items[2]], wanted: items, today: '2026-12-23', first }).items[0].dueDate;
  assert.equal(on({}), '2026-12-25');
  for (const o of [{ pinned: true }, { edited: true }, { started: true }, { anchorId: 'x' }]) assert.equal(on(o), '2026-12-29', JSON.stringify(o));
});
test('a date that changes without moving a step isn’t called a move', () => {
  const it = planned({ key: 'a', type: 'reference', anchorId: 'u', anchorDate: '2027-01-13', dueDate: '2026-12-23' });
  const r = Time.reconcile({ items: [it], wanted: [{ ...it, date: '2026-12-23', anchorId: 's', anchorDate: '2027-01-08' }], today: '2026-12-23' });
  assert.deepEqual(r.moved, []);
  assert.equal(r.items[0].anchorDate, '2027-01-08');
});
test('a list that is empty again gets a new step to find a course, not “nothing to do”', () => {
  const found = planned({ key: 'find:first', type: 'find-course', done: true, doneOn: '2026-12-22' }), log = planned({ key: 'marks:log', type: 'log-grade', done: true, doneOn: '2026-12-22' });
  const a = Counsel.advise(base({ fields: ['engineering'], items: [found, log] }));
  assert.ok(a.all.some((/** @type {any} */ c) => c.key === 'find' && c.tasks[0].key === 'find:2'));
  // Turned down is an answer: it isn't asked again.
  assert.ok(!Counsel.advise(base({ fields: ['engineering'], items: [found, planned({ key: 'find:2', type: 'find-course', status: 'dismissed' })] })).all.some((/** @type {any} */ c) => c.key === 'find'));
});
test('with no grades entered, nothing suggests the grades are low', () => {
  const p = { ...F.profile, predictedGrades: null, stories: 0 }, t = F.courses.map((/** @type {any} */ c) => target(c, p));
  for (const years of [0, 1]) for (const subjects of [p.subjects, []]) {
    const a = Counsel.advise(base({ years, entryYear: years ? 2028 : 2027, profile: { ...p, subjects }, targets: t, fields: ['engineering'], alternatives: { list: [], limit: 'Altiora has no course within your grades yet.' } }));
    assert.doesNotMatch(textOf(a) + JSON.stringify(a.all), /within your grades yet|compare enough|ambitious/);
  }
});
test('sending waits for what has to be ready, until the last days', () => {
  const t = target(F.courses[0]);
  const deadlines = (/** @type {string} */ today) => Deadlines.buildDeadlines({ official: null, targets: [{ id: t.id, name: t.name, country: 'UK', university: 'x', tests: [], testsVerified: false }], applicationYear: 2026, today,
    student: [{ id: 'u', title: 'UCAS', date: '2027-01-13', courseId: null, done: false, owner: 'university' }, { id: 's', title: 'School date', date: '2027-01-08', courseId: null, done: false, owner: 'school' }] });
  const order = (/** @type {string} */ today) => Counsel.advise(base({ today, years: 0, entryYear: 2027, targets: [t], deadlines: deadlines(today) })).all.map((/** @type {any} */ c) => c.key.split(':')[0]).filter((/** @type {string} */ k) => ['apply', 'submit'].includes(k));
  assert.deepEqual(order('2026-12-23'), ['apply', 'submit']);
  assert.equal(order('2027-01-11')[0], 'submit');
});
test('a closing date missed and not applied: what is still possible comes first, and nobody is waiting for an answer', () => {
  const t = target(F.courses[0]), today = '2027-01-20';
  const deadlines = Deadlines.buildDeadlines({ official: null, targets: [{ id: t.id, name: t.name, country: 'UK', university: 'x', tests: [], testsVerified: false }], applicationYear: 2026, today,
    student: [{ id: 'u', title: 'UCAS', date: '2027-01-13', courseId: t.id, done: false, owner: 'university' }] });
  const of = (/** @type {any} */ answers) => Counsel.advise(base({ today, years: 0, entryYear: 2027, targets: [t], deadlines, journey: { applications: {}, answers } }));
  const a = of({ 'applied:UK:2027': { value: 'no', on: today } });
  assert.match(a.now[0].key, /^missed:/);
  assert.ok(!a.life.milestones.some((/** @type {any} */ m) => m.id === 'answers'));
  assert.ok(of({}).life.milestones.some((/** @type {any} */ m) => m.id === 'answers'), 'not said: still possible');
});
test('every kind of step has a short button, with no minutes or dates in it', () => {
  for (const type of [...Counsel.TYPES, ...Object.keys(Counsel.LABELS)]) {
    const label = Counsel.labelFor({ type });
    assert.ok(label !== 'Open step' && label.split(' ').length <= 4 && !/\d/.test(label), `${type}: ${label}`);
  }
});
test('a long reason is cut at a sentence, never inside one', () => {
  assert.equal(Counsel.brief('One short line. Another short line. Then ' + 'word '.repeat(20).trim() + '.'), 'One short line. Another short line.');
  assert.equal(Counsel.brief('Only one.'), 'Only one.');
});
