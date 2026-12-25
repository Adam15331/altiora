// @ts-check
// Universities that read the whole application can still require subjects. Each rule here is on the university's own page.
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

/** What a student is told. @param {string} id @param {string} system @param {string[]} subjects */
function read(id, system, subjects) {
  const course = courses.find(c => c.id === id), codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(course && codes.every(Boolean), `${id} ${subjects}`);
  const records = Records.recordsFor({ config, cycle, course });
  const profile = { qualificationSystem: system, subjects, predictedGrades: null, currentGrades: {}, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]), codeOf });
  return A.assess({ course, records, interview: null, codes, entryYear: 2027, hasSubjects: true, result });
}
const AL = 'UK_A_Level', AA = 'Mathematics: Analysis and Approaches', AI = 'Mathematics: Applications and Interpretation';
const CALTECH = ['us-cs-caltech', 'us-physics-caltech', 'us-engineering-caltech', 'us-maths-caltech'];
const STATED = { 'us-cs-cornell': 'Cornell', 'us-engineering-cornell': 'Cornell', 'us-business-cornell': 'Cornell', 'us-cs-rice': 'Rice', 'us-engineering-rice': 'Rice', 'us-cs-notredame': 'Notre Dame', 'us-cs-cmu': 'Carnegie Mellon', 'us-engineering-cmu': 'Carnegie Mellon', 'us-business-cmu': 'Carnegie Mellon', 'us-maths-cmu': 'Carnegie Mellon' };

test('Caltech requires A-Level Maths, and Higher Level Math for the IB', () => {
  for (const id of CALTECH) {
    const none = read(id, AL, ['History', 'Economics', 'Psychology']);
    assert.equal(none.key, 'missing', id); assert.equal(none.tone, 'red'); assert.deepEqual(none.subjects.missing, ['Mathematics']);
    assert.equal(read(id, 'IB', [`${AA} SL`, 'History HL', 'Economics HL', 'Physics HL']).key, 'missing', 'Standard Level isn’t enough');
    const ib = read(id, 'IB', [`${AA} HL`, 'Physics HL', 'Chemistry SL', 'History HL']);
    assert.deepEqual([ib.key, ib.subjects.state], ['whole', 'met'], ib.explanation);
    assert.equal(read(id, 'IB', [`${AI} HL`, 'Physics HL', 'Chemistry HL']).key, 'confirm', 'the page doesn’t say which maths course');
    assert.deepEqual(read(id, AL, ['Mathematics', 'Physics', 'Chemistry']).subjects.missing, []);
  }
});

test('Caltech’s physics and chemistry are asked about, never counted as missing', () => {
  const a = read('us-cs-caltech', AL, ['Mathematics', 'Physics', 'Economics']);
  assert.equal(a.key, 'confirm'); assert.equal(a.tone, 'amber'); assert.deepEqual(a.subjects.missing, []);
  assert.match(a.explanation, /Caltech requires a year each of calculus, physics and chemistry at school/);
  assert.equal(read('us-cs-caltech', 'US_AP', ['AP US History', 'AP Biology']).key, 'confirm', 'the A-Level rule isn’t carried over to AP');
});

test('a subject stated in school years is a question for every qualification, said once', () => {
  for (const [id, name] of Object.entries(STATED)) for (const [sys, s] of /** @type {[string, string[]][]} */ ([[AL, ['History', 'Economics', 'Psychology']], ['IB', ['History HL', 'Economics HL', 'Philosophy HL', `${AI} SL`]],
    ['SG_A_Level', ['H2 History', 'H2 Economics']], ['HK_DSE', ['History', 'Economics']], ['US_AP', ['AP US History', 'AP Psychology']]])) {
    const a = read(id, sys, s);
    assert.equal(a.key, 'confirm', `${id} ${sys}`); assert.equal(a.tone, 'amber'); assert.deepEqual(a.subjects.missing, []);
    assert.equal(a.explanation.split(`${name} `).length > 1 && a.explanation.match(/earlier courses count towards that/g)?.length, 1, `${id} ${sys}: ${a.explanation}`);
    assert.doesNotMatch(a.explanation, /what it suggests/);
  }
});

test('any IB maths course is a year of maths', () => {
  assert.equal(read('us-cs-cornell', 'IB', [`${AI} SL`, 'Physics HL', 'Chemistry HL', 'History HL']).subjects.state, 'met');
});

test('nothing is asked of a student who takes every subject named', () => {
  for (const id of ['us-cs-cornell', 'us-engineering-rice', 'us-cs-notredame', 'us-cs-cmu']) assert.equal(read(id, AL, ['Mathematics', 'Physics', 'Chemistry']).subjects.state, 'met', id);
  assert.equal(read('us-business-cornell', AL, ['Mathematics', 'Biology', 'Chemistry']).subjects.state, 'met');
  assert.equal(read('us-engineering-cmu', AL, ['Mathematics', 'Physics', 'Chemistry']).key, 'confirm', 'biology too');
  for (const id of ['us-cs-cornell', 'us-cs-rice']) assert.doesNotMatch(read(id, AL, ['Mathematics', 'Physics', 'Chemistry']).explanation, /subjects are suitable/, 'how A-Levels count isn’t confirmed');
});

test('universities that only recommend subjects are not turned into requirements', () => {
  for (const id of ['us-cs-mit', 'us-cs-stanford', 'us-cs-harvard', 'us-cs-princeton', 'us-cs-yale', 'us-cs-washu', 'us-cs-vanderbilt', 'us-cs-duke', 'us-cs-jhu']) {
    const a = read(id, AL, ['History', 'Economics', 'Psychology']);
    assert.ok(!['confirm', 'missing', 'gap'].includes(a.key), `${id} ${a.key}`);
    for (const c of ['aLevel', 'ib', 'otherQualifications']) assert.ok(!(/** @type {any} */ (cycle.courses[id])[c]?.rules), `${id} ${c}`);
  }
});
