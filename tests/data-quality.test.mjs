// @ts-check
// Records corrected on 24 December 2026, where a course's own fields disagreed with each other
// (data/requirements/CHANGELOG.md). Each case is a student who was told the wrong thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const A = require('../course-assessment.js');
/** @type {any} */ const TC = require('../target-comparison.js');
const Records = require('../requirement-records.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
/** @type {any} */ const MAP = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`);
/** @param {string} id @param {string} system @param {string[]} subjects @param {any} predictedGrades @param {any} [extra] */
function look(id, system, subjects, predictedGrades, extra = {}) {
  const course = courses.find(c => c.id === id), codeOf = MAP[system].subjects, records = Records.recordsFor({ config, cycle, course });
  for (const s of subjects) assert.ok(codeOf[s], `${system}: ${s}`);
  const codes = subjects.map(s => codeOf[s]), hl = system === 'IB' ? subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]) : [];
  const profile = { qualificationSystem: system, subjects, predictedGrades, currentGrades: {}, testPlans: [], ...extra };
  return A.assess({ course, records, interview: null, codes, entryYear: 2027, hasSubjects: true, result: TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: hl, codeOf }) });
}
const uk = (/** @type {string} */ id, /** @type {Record<string, string>} */ g) => look(id, 'UK_A_Level', Object.keys(g), g);
const names = (/** @type {string} */ system) => Object.keys(MAP[system].subjects);
const ib = (/** @type {string} */ id, /** @type {RegExp[]} */ wanted, /** @type {any} */ predicted = '40') => look(id, 'IB', wanted.map(w => { const n = names('IB').find(x => w.test(x)); assert.ok(n, String(w)); return n; }), predicted);
const HL = { chem: /^Chemistry HL$/, bio: /^Biology HL$/, phys: /^Physics HL$/, hist: /^History HL$/, econ: /^Economics HL$/, aa: /Analysis.*HL$/, physSL: /^Physics SL$/ };

test('Glasgow Mechanical Engineering: Physics or Design & Technology for A-Level, Physics at Higher Level for the IB', () => {
  const id = 'uk-engineering-glasgow';
  assert.equal(uk(id, { Mathematics: 'A', 'Product Design': 'A', Economics: 'A' }).subjects.state, 'met');
  assert.equal(uk(id, { Mathematics: 'A', Physics: 'A', Economics: 'A' }).subjects.state, 'met');
  // Partly verified, because only one kind of Design & Technology counts: said as a possible gap, never as certain.
  assert.equal(uk(id, { Mathematics: 'A', Chemistry: 'A', Economics: 'A' }).key, 'gap');
  assert.notEqual(uk(id, { Mathematics: 'A', 'Design and Technology': 'A', Economics: 'A' }).tone, 'green');
  assert.equal(ib(id, [HL.aa, HL.chem, HL.econ]).key, 'missing');
});

test('HKUST Science asks for Mathematics and one science, not for Chemistry', () => {
  const id = 'hk-sciences-hkust';
  assert.equal(uk(id, { Mathematics: 'A', Physics: 'A', Economics: 'A' }).subjects.state, 'met');
  assert.equal(uk(id, { Chemistry: 'A', Biology: 'A', Economics: 'A' }).key, 'missing', 'Mathematics is required');
  assert.equal(uk(id, { Mathematics: 'A', History: 'A', Economics: 'A' }).key, 'missing', 'and one science');
  assert.equal(uk(id, { Mathematics: 'B', Physics: 'B', Economics: 'B' }).grades.offer || null, null, 'the grades of admitted students are not an offer');
  // HKUST says "senior level", not which IB level: a science at Standard Level is a question.
  assert.equal(ib(id, [HL.aa, HL.econ, HL.hist, HL.physSL]).tone, 'amber');
});

test('Singapore, Hong Kong DSE and AP students keep a warning or a question, in the university’s own words', () => {
  const sg = (/** @type {string} */ id, /** @type {string[]} */ s) => look(id, 'SG_A_Level', s, {}), dse = (/** @type {string} */ id, /** @type {string[]} */ s) => look(id, 'HK_DSE', s, {}), ap = (/** @type {string} */ id, /** @type {string[]} */ s) => look(id, 'US_AP', s, {});
  for (const id of ['uk-engineering-glasgow', 'hk-sciences-hkust']) {
    assert.equal(sg(id, ['H2 Mathematics', 'H2 Economics', 'H2 History']).key, 'missing', id);
    assert.equal(sg(id, ['H2 Mathematics', 'H2 Physics', 'H2 Economics']).subjects.state, 'met', id);
    // Neither page rules them out: a Honors course, or Mathematics Extended Module 1 or 2, may do.
    for (const a of [dse(id, ['Mathematics Compulsory Part', 'Economics', 'History']), ap(id, ['AP Calculus BC', 'AP Microeconomics', 'AP US History'])]) {
      assert.equal(a.tone, 'amber', id);
      assert.ok(['confirm', 'gap'].includes(a.key), `${id}: a rule still open, or another qualification’s, is never “Subjects fit”`);
      assert.match(a.explanation, /Physics/, id);
    }
  }
  assert.match(sg('hk-sciences-hkust', ['H2 Mathematics', 'H1 Physics', 'H2 Economics']).label, /^Subject requirement to confirm/, 'HKUST doesn’t say whether H1 counts');
  assert.match(dse('hk-sciences-hkust', ['Mathematics Compulsory Part', 'Combined Science', 'History']).label, /^Subject requirement to confirm/);
});

test('a recommendation is never a missing subject: SUTD, HKU and CUHK Architectural Studies', () => {
  for (const id of ['sg-engineering-sutd', 'sg-architecture-sutd', 'hk-architecture-hku', 'hk-architecture-cuhk']) {
    const a = ib(id, [HL.hist, HL.econ, HL.bio]);
    assert.notEqual(a.key, 'missing', id);
    assert.deepEqual(a.subjects.missing, [], id);
    assert.doesNotMatch(a.explanation, /requires/, id);
  }
  assert.equal(cycle.courses['hk-architecture-hku'].ib.overallScore, 34);
  assert.ok(!cycle.courses['hk-architecture-cuhk'].admissionsTests.none, 'CUHK sets its own drawing test');
});

test('NUS Medicine: Chemistry with Biology or Physics, and never certain while NUS can’t be read again', () => {
  assert.deepEqual(ib('sg-medicine-nus', [HL.chem, HL.phys, HL.aa]).subjects.missing, []);
  assert.notEqual(ib('sg-medicine-nus', [HL.chem, HL.phys, HL.aa]).tone, 'green');
  assert.notEqual(ib('sg-medicine-nus', [HL.econ, HL.phys, HL.aa]).tone, 'green');
});

test('a Higher Level subject is only listed where the record’s own source asks for it', () => {
  const of = (/** @type {string} */ id) => (cycle.courses[id].ib.subjects?.higherLevel ?? []).map((/** @type {any} */ s) => s.code);
  assert.deepEqual(of('uk-medicine-glasgow'), ['Chemistry', 'Biology']);
  assert.deepEqual(of('uk-pharmacy-ucl'), ['Chemistry']);
  assert.deepEqual(of('sg-medicine-nus'), ['Chemistry']);
});

test('course notes agree with the requirement rows', () => {
  const note = (/** @type {string} */ id) => courses.find(c => c.id === id).notes;
  for (const id of ['uk-medicine-oxford', 'uk-biochemistry-oxford']) assert.doesNotMatch(note(id), /Chemistry and Biology/, id);
  assert.match(note('uk-biomedical-ucl'), /^AAA\. Biology and Chemistry essential/);
});

test('Oxford Medicine is the BM BCh, on its pages and in Altiora', () => {
  const oxford = courses.find(c => c.id === 'uk-medicine-oxford');
  assert.deepEqual([oxford.name, oxford.degreeLevel], ['Medicine BM BCh', 'BM BCh']);
  for (const f of ['courses/uk-medicine-oxford.html', 'universities/university-of-oxford.html']) assert.ok(fs.readFileSync(path.join(ROOT, f), 'utf8').includes('Medicine BM BCh'), f);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'universities/university-of-oxford.html'), 'utf8'), /MBChB/);
});
