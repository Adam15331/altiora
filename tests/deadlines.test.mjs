// @ts-check
// Deadlines (deadlines.js) and the official dates file (data/deadlines/2027.js).
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { validateDeadlines, quoteStates } from '../scripts/lib/validate-deadlines.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const D = require('../deadlines.js');
/** @type {any} */ const R = require('../requirement-records.js');
/** @type {any} */ const official = require('../data/deadlines/2027.js');
const courses = loadCourses();
const config = loadConfig();
/** @type {any} */ const cycle = loadCycle('2027');
const officialHosts = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/requirements/source-hosts.json'), 'utf8')).official);

/** A course as main.js passes it in. @param {string} id */
const target = id => {
  const c = courses.find(x => x.id === id);
  const rec = R.recordsFor({ config, cycle, course: c }).find((/** @type {any} */ r) => r.category === 'admissionsTests');
  const status = R.displayStatus(rec);
  return { id, name: id, country: c.country, university: c.university, url: null,
    tests: status === 'unverified' ? [] : (rec.entry?.codes ?? []), testsVerified: status === 'verified' };
};
const run = (/** @type {string[]} */ ids, /** @type {any} */ over = {}) =>
  D.buildDeadlines({ official, targets: ids.map(target), student: [], applicationYear: 2026, today: '2026-06-01', ...over });
const ids = (/** @type {any[]} */ ds) => ds.map(d => d.id);
const validate = (/** @type {any} */ records) => validateDeadlines({ entryYear: 2027, records }, { entryYear: 2027, courses, cycle: cycle.courses, officialHosts, today: '2026-12-25' })
  .map(p => p.message);
const one = official.records.find((/** @type {any} */ r) => r.id === 'lnat-london-sit-2026');

test('official dates: the committed file passes, and every incomplete record fails', () => {
  assert.deepEqual(validate(official.records), []);
  const bad = (/** @type {any} */ change, /** @type {RegExp} */ message) => assert.match(validate([{ ...one, ...change }]).join('\n'), message);
  bad({ source: { label: 'x' } }, /no https source URL/);
  bad({ source: { url: 'https://example.com/', label: 'x' } }, /not in data\/requirements\/source-hosts\.json/);
  bad({ status: undefined }, /status must be "verified"/);
  bad({ status: 'partial' }, /status must be "verified"/);
  bad({ lastVerified: undefined }, /no lastVerified/);
  bad({ lastVerified: '2027-01-01' }, /in the future/);
  bad({ sourceSnippet: '' }, /no sourceSnippet/);
  bad({ date: '2026-12-30' }, /quote does not state date 2026-12-30/);
  bad({ date: '2026-02-30' }, /not a real/);
  bad({ time: '18:00 UK time' }, /does not state the time/);
  bad({ applies: { courseIds: ['uk-law-nowhere'] } }, /unknown course/);
  assert.match(validate([one, one]).join('\n'), /duplicate id/);
});

test('official dates: a quote with no year is not enough', () => {
  assert.equal(quoteStates('The priority application deadline is Nov. 1.', '2026-11-01'), false);
  assert.equal(quoteStates('by 31 December', '2026-12-31'), false);
  assert.equal(quoteStates('after our November 1, 2026 ED deadline', '2026-11-01'), true);
  assert.equal(quoteStates('Monday 28th September 2026', '2026-09-28'), true);
  assert.equal(quoteStates('21 December 2026', '2026-12-01'), false);
});

test('every UK course gets one UCAS date: 15 October for Oxford, Cambridge and medicine, 13 January for the rest', () => {
  for (const c of courses.filter(x => x.country === 'UK')) {
    const early = /^(University of Oxford|University of Cambridge)$/.test(c.university) || /medicine/i.test(c.name);
    const ucas = run([c.id]).records.filter((/** @type {any} */ d) => d.id.startsWith('uk-deadline-'));
    assert.deepEqual(ucas.map((/** @type {any} */ d) => d.date), [early ? '2026-10-15' : '2027-01-13'], c.id);
  }
});

test('test dates follow the course’s own checked test record; every LNAT course is in exactly one LNAT group', () => {
  assert.deepEqual(ids(run(['uk-law-lse']).records), ['lnat-london-sit-2026', 'uk-deadline-january-2027']);
  assert.deepEqual(ids(run(['uk-economics-lse']).records).filter(x => /tmua/.test(x)),
    ['tmua-october-booking-close-2026', 'tmua-october-sitting-2026', 'tmua-january-booking-close-2026', 'tmua-january-sitting-2027']);
  assert.ok(!ids(run(['uk-cs-cambridge']).records).some(x => /january/.test(x)), 'Cambridge applicants sit in October');
  assert.ok(!ids(run(['uk-history-oxford']).records).some(x => /lnat|ucat|tmua|esat|tara|step/.test(x)));
  const lnat = courses.filter(c => target(c.id).tests.includes('LNAT'));
  assert.ok(lnat.length >= 8);
  for (const c of lnat) assert.equal(ids(run([c.id]).records).filter(x => /^lnat-.*-sit-/.test(x)).length, 1, c.id);
});

test('a partly verified test record marks the course to confirm; an unverified one adds no test dates', () => {
  const ucl = run(['uk-law-ucl']).records.find((/** @type {any} */ d) => d.id === 'lnat-london-sit-2026');
  assert.equal(ucl.targets[0].confirm, true);
  assert.equal(run(['uk-law-lse']).records[0].targets[0].confirm, false);
});

test('only the student’s own entry year: another year, or none, shows no official date', () => {
  const y12 = run(['uk-law-lse'], { applicationYear: 2027 });
  assert.equal(y12.officialState, 'no-dates-for-year');
  assert.equal(y12.entryYear, 2028);
  assert.deepEqual(y12.records, []);
  assert.equal(run(['uk-law-lse'], { applicationYear: null }).officialState, 'no-year');
  assert.equal(run([]).officialState, 'no-targets');
  assert.deepEqual(run(['uk-law-lse'], { official: null }).records, []);
});

test('an official record missing its source, status, date checked or quote is never shown', () => {
  for (const change of [{ source: { url: '', label: 'x' } }, { status: 'partial' }, { lastVerified: '' }, { sourceSnippet: '' }]) {
    assert.deepEqual(run(['uk-law-lse'], { official: { entryYear: 2027, records: [{ ...one, ...change }] } }).records, []);
  }
});

test('student-added dates: always unverified, no source, no check date, and kept in every state', () => {
  const student = [{ id: 'd1', title: 'Reference', date: '2026-07-01', courseId: 'uk-law-lse', done: false }, { id: 'd2', title: 'Gone', date: '2026-07-02', courseId: 'uk-law-kcl', done: false }];
  for (const applicationYear of [2026, 2027, null]) {
    const own = run(['uk-law-lse'], { student, applicationYear }).records.filter((/** @type {any} */ d) => d.sourceType === 'student');
    assert.deepEqual(own.map((/** @type {any} */ d) => [d.uid, d.verificationStatus, d.source, d.lastChecked, d.targets.length]),
      [['own-d1@usealtiora.com', 'unverified', null, null, 1], ['own-d2@usealtiora.com', 'unverified', null, null, 0]]);
  }
  for (const d of run(['uk-law-lse'], { student }).records.filter((/** @type {any} */ x) => x.sourceType === 'official')) {
    assert.ok(d.source.url && d.lastChecked && d.verificationStatus === 'verified');
  }
});

test('upcoming and passed: the day itself is upcoming, a range until its last day, done dates in neither', () => {
  const at = (/** @type {string} */ today) => run(['uk-cs-cambridge'], { today, student: [{ id: 'd', title: 'x', date: '2026-12-31', courseId: null, done: true }] });
  assert.ok(ids(at('2026-10-15').upcoming).includes('uk-deadline-october-2026'));
  assert.ok(ids(at('2026-10-16').passed).includes('uk-deadline-october-2026'));
  assert.ok(ids(at('2026-12-18').upcoming).includes('cambridge-interviews-2026'));
  const interviews = at('2026-12-10').upcoming.find((/** @type {any} */ d) => d.id === 'cambridge-interviews-2026');
  assert.equal(D.when(interviews, '2026-12-10'), 'on now');
  assert.equal(D.when(interviews, '2026-12-07'), 'today');
  assert.equal(D.when(interviews, '2026-12-06'), 'tomorrow');
  assert.equal(D.when(interviews, '2026-11-07'), 'in 30 days');
  assert.ok(![...at('2026-06-01').upcoming, ...at('2027-06-01').passed].some((/** @type {any} */ d) => d.id === 'd'));
});

test('a course with no official application date is named; an Early Decision date alone does not count', () => {
  const r = run(['us-cs-northwestern', 'us-cs-mit', 'uk-law-lse']);
  assert.deepEqual(ids(r.noOfficialDate), ['us-cs-northwestern', 'us-cs-mit']);
  assert.ok(ids(r.records).includes('northwestern-ed-2026'));
});

test('deterministic: the same input gives the same list', () => {
  assert.deepEqual(run(['uk-law-lse', 'uk-maths-cambridge']), run(['uk-law-lse', 'uk-maths-cambridge']));
});
