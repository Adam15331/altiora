// @ts-check
// A-Level Further Mathematics is asked for only where a university says so. The tag Mathematics_Advanced also stands for HL Maths,
// H2 Maths and Calculus BC, and was once shown to A-Level students as Further Mathematics on courses that don't ask for it.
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

/** What a student is told. @param {string} id @param {string} system @param {string[]} subjects @param {number} [entryYear] */
function read(id, system, subjects, entryYear = 2027) {
  const course = courses.find(c => c.id === id), codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(codes.every(Boolean), subjects.join());
  const records = Records.recordsFor({ config, cycle, course });
  const profile = { qualificationSystem: system, subjects, predictedGrades: system === 'IB' ? '45' : Object.fromEntries(subjects.map(s => [s, { UK_A_Level: 'A*', US_AP: '5', SG_A_Level: 'A', HK_DSE: '5' }[system]])), currentGrades: {}, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]), codeOf });
  return A.assess({ course, records, interview: null, codes, entryYear, hasSubjects: true, result });
}
const AL = 'UK_A_Level', NEEDS = ['hk-quantfin-hkust', 'uk-maths-bath', 'uk-maths-cambridge', 'uk-maths-durham', 'uk-maths-imperial', 'uk-maths-ucl', 'uk-maths-warwick'];

test('Further Mathematics is required of A-Level students on seven courses, and each row quotes the university asking for it', () => {
  const found = Object.entries(cycle.courses).filter(([, r]) => /** @type {any} */ (r.aLevel).subjects?.required?.some((/** @type {any} */ s) => s.code === 'Mathematics_Advanced'));
  assert.deepEqual(found.map(([id]) => id).sort(), NEEDS);
  for (const [id, r] of found) assert.match([/** @type {any} */ (r.aLevel).sourceSnippet].flat().join(' '), /Further Math/i, id);
});

test('nobody without Further Mathematics is told it is missing on any other course', () => {
  for (const c of courses) {
    const a = read(c.id, AL, ['Mathematics', 'Physics', 'Chemistry']), says = a.subjects.missing.some((/** @type {string} */ m) => /Further Math/.test(m));
    assert.equal(says, NEEDS.includes(c.id), `${c.id}: ${a.explanation}`);
  }
});

test('Western Computer Science: Mathematics and any science, for A-Levels and the IB', () => {
  const id = 'ca-cs-western';
  for (const s of [['Mathematics', 'Physics', 'History'], ['Mathematics', 'Further Mathematics', 'Chemistry']]) assert.equal(read(id, AL, s).subjects.state, 'met');
  assert.equal(read(id, AL, ['Physics', 'Chemistry', 'Biology']).key, 'missing', 'no maths');
  const open = read(id, AL, ['Mathematics', 'Economics', 'History']);
  assert.equal(open.key, 'confirm', 'no science the page names: a question, never a refusal'); assert.match(open.explanation, /doesn’t list which sciences count/);
  for (const m of ['Mathematics: Analysis and Approaches SL', 'Mathematics: Applications and Interpretation SL', 'Mathematics: Applications and Interpretation HL', 'Mathematics HL']) assert.ok(!['missing', 'gap', 'confirm'].includes(read(id, 'IB', [m, 'Physics SL', 'History HL', 'Economics HL']).key), m);
  assert.doesNotMatch(read(id, AL, ['Mathematics', 'Physics', 'History']).explanation, /published offer/, 'BBB is guidance, not an offer');
});

test('HKUST Mathematics: Mathematics, and Physics or Chemistry', () => {
  const id = 'hk-maths-hkust';
  for (const s of ['Physics', 'Chemistry']) assert.equal(read(id, AL, ['Mathematics', s, 'History']).subjects.state, 'met');
  for (const s of [['Mathematics', 'Further Mathematics', 'Biology'], ['Physics', 'Chemistry', 'Biology']]) assert.equal(read(id, AL, s).key, 'missing', s.join());
  assert.doesNotMatch(read(id, AL, ['Mathematics', 'Physics', 'History']).explanation, /AAA/, 'an admitted-student range is not an offer');
  assert.equal(read(id, AL, ['Mathematics', 'Biology', 'History'], 2028).tone, 'amber', 'a rule for 2027 never closes 2028');
});

test('HKUST Quantitative Finance: Further Mathematics, HL Mathematics or Calculus BC, and none of them for Hong Kong DSE', () => {
  const id = 'hk-quantfin-hkust';
  assert.equal(read(id, AL, ['Mathematics', 'Economics', 'Physics']).key, 'missing');
  assert.equal(read(id, AL, ['Mathematics', 'Further Mathematics', 'Physics']).subjects.state, 'met');
  assert.equal(read(id, 'IB', ['Mathematics: Analysis and Approaches SL', 'Physics HL', 'Economics HL']).key, 'missing');
  assert.equal(read(id, 'US_AP', ['AP Calculus AB', 'AP Chemistry']).key, 'missing');
  assert.equal(read(id, 'US_AP', ['AP Calculus BC', 'AP Chemistry']).subjects.state, 'met');
  const dse = read(id, 'HK_DSE', ['Mathematics Compulsory Part', 'Physics', 'Chemistry']);
  assert.equal(dse.subjects.state, 'met'); assert.doesNotMatch(dse.explanation, /Further Math/);
});

test('the public pages say what these universities ask for', () => {
  const page = (/** @type {string} */ id) => fs.readFileSync(path.join(ROOT, 'courses', `${id}.html`), 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(page('ca-cs-western'), /Mathematics; one of Physics, Chemistry, Biology or another science/); assert.doesNotMatch(page('ca-cs-western'), /listed (HL )?subjects|Further Mathematics required/);
  assert.match(page('hk-maths-hkust'), /Mathematics; Physics or Chemistry/); assert.match(page('hk-quantfin-hkust'), /A\*A\*A\* Further Mathematics/);
});
