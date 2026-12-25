// @ts-check
// Tests and portfolios one course asks for, and two law schools' subject rules. Each was a line of text the assessment never used.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { validateEntry } from '../scripts/lib/validate-requirements.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const A = require('../course-assessment.js');
/** @type {any} */ const TC = require('../target-comparison.js');
/** @type {any} */ const Roadmap = require('../roadmap.js');
const Records = require('../requirement-records.js');
/** @type {any} */ const DATES = require('../data/deadlines/2027.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
/** @type {any} */ const MAP = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`);
const AL = 'UK_A_Level', SYSTEMS = [AL, 'IB', 'SG_A_Level', 'HK_DSE', 'US_AP'];

/** What a student is told. @param {string} id @param {string} system @param {string[]} subjects @param {any} [grade] */
function read(id, system, subjects, grade = null) {
  const course = courses.find(c => c.id === id), codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(course && codes.every(Boolean), `${id} ${subjects}`);
  const records = Records.recordsFor({ config, cycle, course });
  const profile = { qualificationSystem: system, subjects, predictedGrades: system === 'IB' ? grade : grade && Object.fromEntries(subjects.map(s => [s, grade])), currentGrades: {}, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]), codeOf });
  return A.assess({ course, records, interview: null, codes, entryYear: 2027, hasSubjects: true, result });
}
const SOME = /** @type {Record<string, string[]>} */ ({ UK_A_Level: ['Mathematics', 'Chemistry', 'Biology'], IB: ['Chemistry HL', 'Biology HL', 'History HL'], SG_A_Level: ['H2 Chemistry', 'H2 Biology'], HK_DSE: ['Chemistry', 'Biology'], US_AP: ['AP Chemistry', 'AP Biology'] });
const testLine = (/** @type {any} */ a) => a.extras.find((/** @type {any} */ e) => e.test);

test('a test the university sets itself is said to every student it applies to, and named', () => {
  for (const s of SYSTEMS) {
    const ucl = read('uk-pharmacy-ucl', s, SOME[s]); assert.equal(testLine(ucl)?.name, 'UCL’s own test', s); assert.match(ucl.explanation, /its own test for every applicant/);
    const cuhk = read('hk-architecture-cuhk', s, SOME[s]); assert.equal(testLine(cuhk)?.name, 'CUHK’s own drawing test', s);
    assert.match(cuhk.explanation, s === 'HK_DSE' ? /band A choice/ : /everyone applying outside JUPAS needs it/);
  }
});

test('HPAT is for some applicants, so it is explained and never listed as this student’s test', () => {
  for (const s of SYSTEMS) {
    const a = read('ie-medicine-trinity', s, SOME[s]);
    assert.match(a.explanation, /EU applicant applying through Ireland’s CAO, Trinity requires the HPAT-Ireland test/); assert.equal(testLine(a).name, undefined);
    assert.ok(!a.extras.some((/** @type {any} */ e) => e.kind === 'test'), s);
  }
});

test('CUHK Architecture’s portfolio is required, so it can be planned for', () => {
  const p = read('hk-architecture-cuhk', AL, SOME[AL]).extras.find((/** @type {any} */ e) => e.kind === 'portfolio');
  assert.ok(p && !p.optional); assert.match(p.text, /required from every applicant/);
});

test('CUHK’s two pages disagree on the portfolio date, so the student is told the earlier one', () => {
  const src = fs.readFileSync(new URL('../data/deadlines/2027.js', import.meta.url), 'utf8');
  assert.match(src.slice(src.indexOf("id: 'cuhk-architecture-portfolio-2027'")).slice(0, 1200), /date: '2027-01-10'[\s\S]*7 January, so send your portfolio by then/);
  assert.match(src.slice(src.indexOf("id: 'cuhk-architecture-application-2027'")).slice(0, 1000), /11:59pm, Hong Kong time/);
});

test('who a date is for is in its title, because only the calendar file carries the note', () => {
  const src = fs.readFileSync(new URL('../data/deadlines/2027.js', import.meta.url), 'utf8');
  const titles = [...src.matchAll(/id: '(?:cuhk-architecture|hpat)[^']*', kind: '[^']*', title: '([^']*)'/g)].map(m => m[1]);
  assert.equal(titles.length, 6);
  for (const t of titles) assert.match(t, /outside JUPAS|JUPAS|EU applicants/, t);
  assert.ok(titles.some(t => /Send your portfolio by 7 January/.test(t)));
});

test('Warwick Economics: TMUA is optional and can lower the offer, never required', () => {
  const a = read('uk-economics-warwick', AL, ['Mathematics', 'Economics', 'History'], 'A*');
  const t = a.extras.filter((/** @type {any} */ e) => e.kind === 'test'); assert.equal(t.length, 1); assert.equal(t[0].optional, true);
  assert.doesNotMatch(a.explanation, /prepare for an admissions test/);
});

test('Leeds Law: two A-Levels from its own list', () => {
  const id = 'uk-law-leeds';
  assert.equal(read(id, AL, ['History', 'Economics', 'Music'], 'A').subjects.state, 'met');
  const one = read(id, AL, ['History', 'Music', 'Drama'], 'A'); assert.equal(one.subjects.state, 'missing');
  assert.match(one.subjects.missing.join(), /^one more subject from Leeds Law’s accepted list/); assert.notEqual(one.tone, 'green');
  assert.equal(read(id, AL, ['Politics', 'Media Studies', 'History'], 'A').key, 'confirm', 'on the list, but Altiora has no code of their own for them');
  assert.doesNotMatch(read(id, 'IB', ['History HL', 'Economics HL', 'Music HL'], '36').explanation, /subject requirement Altiora can’t compare|List A/, 'an A-Level rule');
});

test('Nottingham Law: “not normally accepted” is a question, never a missing subject', () => {
  const id = 'uk-law-nottingham';
  assert.equal(read(id, AL, ['History', 'Economics', 'Computer Science'], 'A').subjects.state, 'met');
  const two = read(id, AL, ['History', 'Art and Design', 'Drama'], 'A'); assert.equal(two.key, 'confirm'); assert.deepEqual(two.subjects.missing, []); assert.match(two.explanation, /doesn’t normally accept more than one of/);
  assert.equal(read(id, 'IB', ['Theatre HL', 'Visual Arts HL', 'History HL'], '36').key, 'confirm');
  assert.equal(read(id, 'IB', ['Economics HL', 'Visual Arts HL', 'History HL'], '36').subjects.state, 'met');
});

test('a test Altiora can’t plan never becomes “you haven’t said you’re registered”', () => {
  const d = DATES.records.find((/** @type {any} */ r) => r.id === 'hpat-registration-close-2027'); assert.match(d.note, /^Only if you’re an EU applicant/);
  const out = Roadmap.risks({ today: '2027-01-05', entryYear: 2027, deadlines: { records: [{ ...d, targets: [{ id: 'ie-medicine-trinity', confirm: false }] }] }, items: [], life: { facts: { sent: [] } }, profile: {} });
  assert.deepEqual(out, []);
});

test('“ownTest” needs “conditional”', () => {
  /** @type {any[]} */ const out = [];
  const row = { ...cycle.courses['uk-pharmacy-ucl'].admissionsTests }; delete row.conditional;
  validateEntry(/** @type {any} */ (row), 'x', '2026-12-25', out);
  assert.ok(out.some(p => /conditional/.test(p.message)));
});
