// @ts-check
// HKUST asks different things of its business, engineering and computing applicants. Each rule here is on its own 2027 pages.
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

/** What a student is told. @param {string} id @param {string} system @param {string[]} subjects @param {string} [grade] */
function read(id, system, subjects, grade = 'A*') {
  const course = courses.find(c => c.id === id), codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(codes.every(Boolean), subjects.join());
  const records = Records.recordsFor({ config, cycle, course });
  const profile = { qualificationSystem: system, subjects, predictedGrades: system === 'IB' ? grade : Object.fromEntries(subjects.map(s => [s, grade])), currentGrades: {}, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]), codeOf });
  return A.assess({ course, records, interview: null, codes, entryYear: 2027, hasSubjects: true, result });
}
const AL = 'UK_A_Level', AI_SL = 'Mathematics: Applications and Interpretation SL', AA_SL = 'Mathematics: Analysis and Approaches SL';

test('HKUST Business and Management asks for no subject, so nobody is missing one', () => {
  const id = 'hk-business-hkust';
  for (const s of [['History', 'Economics', 'Psychology'], ['Mathematics', 'Physics', 'Chemistry']]) { const a = read(id, AL, s); assert.equal(a.key, 'fits', a.explanation); assert.deepEqual(a.subjects.missing, []); }
  assert.equal(read(id, 'IB', ['History HL', 'Economics HL', 'Biology HL', AI_SL], '36').key, 'fits');
  for (const [sys, s] of /** @type {[string, string[]][]} */ ([['US_AP', ['AP US History', 'AP Biology']], ['SG_A_Level', ['H2 History', 'H2 Economics']], ['HK_DSE', ['Mathematics Compulsory Part', 'History', 'Economics']]])) assert.deepEqual(read(id, sys, s, sys === 'US_AP' || sys === 'HK_DSE' ? '5' : 'A').subjects.missing, [], sys);
  const low = read(id, AL, ['History', 'Economics', 'Psychology'], 'B'); assert.equal(low.key, 'below', 'BBB is under the indicative AAB'); assert.equal(low.tone, 'amber'); assert.match(low.explanation, /indicative/);
});

test('HKUST Economics: Mathematics, and Analysis and Approaches at Standard Level counts', () => {
  const id = 'hk-economics-hkust';
  assert.equal(read(id, AL, ['History', 'Economics', 'Psychology']).key, 'missing');
  assert.equal(read(id, AL, ['Mathematics', 'Economics', 'History']).subjects.state, 'met');
  assert.equal(read(id, 'IB', [AA_SL, 'History HL', 'Economics HL', 'Biology HL'], '42').subjects.state, 'met');
  assert.equal(read(id, 'IB', [AI_SL, 'History HL', 'Economics HL', 'Biology HL'], '42').key, 'missing', 'the page names AA at Standard Level only');
});

test('HKUST Engineering and Computer Science: Mathematics, and any one of four sciences', () => {
  for (const id of ['hk-engineering-hkust', 'hk-cs-hkust']) {
    for (const s of ['Physics', 'Chemistry', 'Biology', 'Computer Science']) assert.equal(read(id, AL, ['Mathematics', s, 'History']).subjects.state, 'met', `${id} ${s}`);
    assert.match(read(id, AL, ['Mathematics', 'Economics', 'History']).subjects.missing.join(), /one of Physics, Chemistry, Biology or Computer Science/);
    assert.equal(read(id, AL, ['Physics', 'Chemistry', 'Biology']).key, 'missing', 'no maths');
    assert.equal(read(id, 'HK_DSE', ['Mathematics Compulsory Part', 'Information and Communication Technology', 'History'], '5').subjects.state, 'met');
    assert.doesNotMatch(read(id, AL, ['Mathematics', 'Physics', 'History']).explanation, /AAA/, 'an admitted-student range is not an offer');
  }
});

test('no HKUST subject rule is held without the words it comes from', () => {
  for (const [id, r] of Object.entries(cycle.courses)) if (/-hkust$/.test(id)) assert.ok(/** @type {any} */ (r.subjectPrerequisites).sourceSnippet, id);
});
