// @ts-check
// The IB's two maths courses, Analysis and Approaches (AA) and Applications and Interpretation (AI): which one a course
// accepts, at which level, and what a student hears. One field on the row (`maths`) and one function (ib-hl.js mathsFit) decide it.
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
/** @type {any} */ const Ib = require('../ib-hl.js');
const Records = require('../requirement-records.js');
/** @type {any} */ const View = require('../requirements-view.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
/** @type {any} */ const MAP = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`);
const course = (/** @type {string} */ id) => courses.find(c => c.id === id), ib = (/** @type {string} */ id) => /** @type {any} */ (cycle.courses[id].ib);
const AA = 'Mathematics: Analysis and Approaches HL', AI = 'Mathematics: Applications and Interpretation HL', AASL = 'Mathematics: Analysis and Approaches SL', AISL = 'Mathematics: Applications and Interpretation SL', OLD = 'Mathematics HL';
const REST = ['Physics HL', 'Chemistry HL'];

/** What a student is told. `maths` replaces the row's own, to try a page Altiora doesn't hold. @param {string} id @param {string[]} subjects @param {{maths?: any, entryYear?: number}} [o] */
function read(id, subjects, { maths = null, entryYear = 2027 } = {}) {
  const codeOf = MAP.IB.subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(codes.every(Boolean), subjects.join());
  const data = maths ? { ...cycle, courses: { ...cycle.courses, [id]: { ...cycle.courses[id], ib: { ...ib(id), maths } } } } : cycle, records = Records.recordsFor({ config, cycle: data, course: course(id) });
  const profile = { qualificationSystem: 'IB', subjects, predictedGrades: '45', currentGrades: Object.fromEntries(subjects.map(s => [s, '7'])), testPlans: [] };
  const result = TC.compareTarget({ profile, target: course(id), records, studentCodes: codes, studentHLCodes: subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]), codeOf });
  return { ...A.assess({ course: course(id), records, interview: null, codes, entryYear, hasSubjects: true, result }), result };
}
const POSITIVE = ['fits', 'ungraded', 'unclear', 'close', 'below'];   // everything that says the subjects are fine

// The pages whose own words ask for Analysis and Approaches: the 16 found in review, Glasgow Mechanical Engineering before them, and Bath Mathematics.
const AA_ONLY = ['uk-cs-cambridge', 'uk-maths-cambridge', 'uk-naturalsciences-cambridge', 'uk-engineering-cambridge', 'uk-economics-cambridge', 'uk-cs-edinburgh', 'uk-engineering-edinburgh', 'uk-maths-edinburgh',
  'uk-cs-kcl', 'uk-cs-manchester', 'uk-maths-manchester', 'uk-maths-warwick', 'uk-cs-warwick', 'uk-maths-durham', 'uk-physics-durham', 'uk-cs-glasgow', 'uk-engineering-glasgow', 'uk-maths-bath'];

test('the 18 courses that ask for Analysis and Approaches are the ones the data says do', () => {
  assert.deepEqual(Object.keys(cycle.courses).filter(id => ib(id)?.maths?.hl === 'AA' && ib(id).maths.from === 'quote').sort(), [...AA_ONLY].sort());
});

for (const id of AA_ONLY) test(`${id}: Analysis and Approaches counts, Applications and Interpretation never does, and an old name is asked about`, () => {
  const yes = read(id, [AA, ...REST]), no = read(id, [AI, ...REST]), ask = read(id, [OLD, ...REST]), none = read(id, ['History HL', ...REST]);
  assert.ok(['met'].includes(Ib.mathsFit(ib(id).maths, [AA]).state));
  assert.ok(!['missing', 'gap'].includes(yes.key), `AA: ${yes.label}`);
  // Verified for the student's year closes it. Anything less says "may be".
  assert.ok(['missing', 'gap'].includes(no.key), `AI: ${no.label}`);
  assert.equal(no.tone, no.key === 'missing' ? 'red' : 'amber');
  assert.equal(no.key === 'missing', ib(id).status === 'verified', id);
  assert.match(no.explanation, /You take Mathematics: Applications and Interpretation HL, which isn’t the one it asks for/);
  assert.ok(no.subjects.missing.some((/** @type {string} */ m) => /Analysis and Approaches/.test(m)));
  assert.equal(ask.key, 'confirm', `old name: ${ask.label}`);
  assert.match(ask.explanation, /doesn’t say which course you take/);
  assert.equal(ask.result.confirmMaths, true);
  assert.ok(['missing', 'gap'].includes(none.key), 'no maths at all');
  for (const sl of [AASL, AISL]) assert.ok(['missing', 'gap'].includes(read(id, [sl, ...REST]).key), `${sl} isn’t Higher Level`);
  // A rule for 2027 never closes 2028.
  assert.notEqual(read(id, [AI, ...REST], { entryYear: 2028 }).tone, 'red');
});

test('either course accepted: both count, and so does an old name', () => {
  for (const id of ['uk-cs-oxford', 'uk-maths-oxford', 'uk-economics-ucl', 'uk-engineering-manchester', 'uk-economics-warwick', 'uk-cs-bristol', 'uk-cs-bath', 'uk-engineering-leeds']) {
    const keys = [AA, AI, OLD].map(m => read(id, [m, ...REST]).key);
    assert.equal(new Set(keys).size, 1, `${id}: ${keys}`);
    assert.ok(POSITIVE.includes(keys[0]), `${id}: ${keys[0]}`);
    assert.ok(['missing', 'gap'].includes(read(id, [AASL, ...REST]).key), `${id}: Standard Level`);
  }
});

test('a preferred course is mentioned, and counts for nothing', () => {
  const ai = read('uk-electrical-imperial', [AI, ...REST]), aa = read('uk-electrical-imperial', [AA, ...REST]);
  assert.deepEqual([ai.key, ai.tone], [aa.key, aa.tone]);
  assert.match(ai.explanation, /It prefers Mathematics: Analysis and Approaches/);
  assert.doesNotMatch(aa.explanation, /It prefers Mathematics/);
});

test('not confirmed: a student taking Applications and Interpretation is asked to check, not told yes or no', () => {
  for (const id of ['uk-economics-lse', 'uk-maths-ucl', 'uk-engineering-oxford', 'hk-engineering-hku']) {
    const a = read(id, [AI, ...REST]);
    assert.deepEqual([a.key, a.tone], ['confirm', 'amber'], id);
    assert.match(a.explanation, /Altiora hasn’t confirmed which this one accepts, so ask the university/);
    assert.notEqual(read(id, [AA, ...REST]).key, 'confirm', id);
  }
});

test('named only in Altiora’s own notes: a question, never a refusal', () => {
  assert.equal(ib('sg-cs-nus').maths.from, 'record');
  // NUS takes one of several subjects, so this student has no other that counts.
  const a = read('sg-cs-nus', [AI, 'Economics HL', 'History HL']);
  assert.deepEqual([a.key, a.tone], ['confirm', 'amber']);
  assert.match(a.explanation, /They hold no quote from the page/);
});

test('a page that asks for Applications and Interpretation would work the same way round', () => {
  const maths = { hl: 'AI', sl: 'none', from: 'quote' };
  assert.equal(read('uk-maths-warwick', [AA, ...REST], { maths }).key, 'missing');
  assert.ok(POSITIVE.includes(read('uk-maths-warwick', [AI, ...REST], { maths }).key));
});

test('Higher and Standard Level are read apart', () => {
  // UBC's notes: AA at either level, or AI at Higher Level.
  const ubc = (/** @type {string} */ m) => read('ca-cs-ubc', [m, ...REST]);
  for (const m of [AA, AI, AASL]) assert.ok(POSITIVE.includes(ubc(m).key), `${m}: ${ubc(m).label}`);
  assert.equal(ubc(AISL).key, 'confirm');
  // Bristol Economics' own words: the same, so there it is a no.
  for (const m of [AA, AI, AASL]) assert.ok(!['missing', 'gap'].includes(read('uk-economics-bristol', [m, ...REST]).key), m);
  assert.ok(['missing', 'gap'].includes(read('uk-economics-bristol', [AISL, ...REST]).key));
  assert.equal(read('ca-cs-sfu', [AASL, ...REST]).key, 'confirm', 'whether Standard Level is enough isn’t confirmed');
});

test('maths that is only recommended closes nothing', () => {
  const only = Object.keys(cycle.courses).filter(id => ib(id)?.status === 'verified' && !ib(id).maths && ib(id).subjects?.preferred?.some((/** @type {any} */ s) => /^Mathematics_/.test(s.code)));
  assert.ok(only.length > 3);
  for (const id of only) {
    const [aa, ai] = [AA, AI].map(m => read(id, [m, ...REST]));
    assert.deepEqual([ai.key, ai.tone], [aa.key, aa.tone], id);
  }
});

test('no course anywhere gives Applications and Interpretation a yes that its row doesn’t support', () => {
  for (const c of courses) {
    const m = ib(c.id)?.maths;
    if (!m) continue;
    const a = read(c.id, [AI, ...REST]), fixed = !(ib(c.id).rules ?? []).some((/** @type {any} */ r) => r.of.some((/** @type {string} */ x) => /^Mathematics_/.test(x)));
    if (m.hl === 'AA' && fixed) assert.ok(m.from === 'quote' ? ['missing', 'gap'].includes(a.key) : ['confirm', 'missing', 'gap'].includes(a.key), `${c.id}: ${a.label}`);
    if (m.hl === 'unstated' && fixed) assert.ok(!['fits', 'ungraded', 'unclear'].includes(a.key), `${c.id}: ${a.label}`);
  }
});

test('the row, its records and its page say it in the same words', () => {
  const recs = Records.recordsFor({ config, cycle, course: course('uk-cs-cambridge') });
  assert.match(JSON.stringify(recs), /IB maths course: Only Analysis and Approaches counts\./);
  assert.match(View.panelHtml({ record: { ib: ib('uk-cs-cambridge') }, categories: [{ id: 'ib', label: 'IB', kind: 'qualification' }], cycleLabel: '2027 entry' }), /IB maths course[\s\S]{0,200}Only Analysis and Approaches counts/);
  assert.equal(Ib.mathsText({ hl: 'unstated', sl: 'none' }), 'Not confirmed. If you take Applications and Interpretation, ask the university.');
});

test('a shared copy says the same, in the published format', () => {
  const Shared = /** @type {any} */ (require('../shared-context.js')), Schemas = /** @type {any} */ (require('../context-schema.js')), ids = ['uk-cs-cambridge', 'uk-economics-lse'];
  const profile = { qualificationSystem: 'IB', yearGroup: 'Year 13', yearsUntilApplication: 0, subjects: [AI, ...REST], predictedGrades: '45', currentGrades: {}, testPlans: [], achievements: [], statementDrafts: {}, interests: [], applicationTasks: {} };
  const readings = Object.fromEntries(ids.map(id => [id, read(id, profile.subjects)])), by = (/** @type {(id: string) => any} */ f) => Object.fromEntries(ids.map(id => [id, f(id)]));
  const copy = JSON.parse(Shared.toText(Shared.buildContext({ include: Shared.SECTIONS.map((/** @type {any} */ s) => s.id), createdAt: '2026-12-24T08:00:00.000Z', profile, targets: ids.map(course),
    records: by(id => Records.recordsFor({ config, cycle, course: course(id) })), comparisons: by(id => readings[id].result), assessments: readings })));
  assert.deepEqual(Schemas.validate(Schemas.CONTEXT, copy), []);
  const [no, ask] = ids.map(id => copy.gapAnalysis.find((/** @type {any} */ g) => g.courseId === id));
  assert.equal(no.assessment.label, 'Missing a required subject');
  assert.ok(no.checks.some((/** @type {any} */ c) => c.status === 'not-met' && /Analysis and Approaches/.test(c.required) && /Applications and Interpretation/.test(c.yours)));
  assert.equal(ask.assessment.label, 'Subject requirement to confirm');
});

test('the data can’t claim more than its evidence', () => {
  const base = ib('uk-cs-cambridge'), errors = (/** @type {any} */ change) => { /** @type {any[]} */ const out = [], e = { ...structuredClone(base), ...change }; for (const k in e) if (e[k] === undefined) delete e[k]; validateEntry(e, 'uk-cs-cambridge.ib', '2026-12-24', out, 'qualification', { snippetsRequiredFrom: '2026-10-19', year: 2027 }); return out.map(o => o.message).join(' | '); };
  assert.deepEqual(base.maths, { hl: 'AA', sl: 'none', from: 'quote' });
  assert.equal(errors({}), '');
  assert.match(errors({ maths: undefined }), /requires maths, so it needs "maths"/);
  assert.match(errors({ maths: { hl: 'AI', sl: 'none', from: 'quote' } }), /doesn’t/);
  assert.match(errors({ maths: { hl: 'AA', sl: 'none' } }), /"maths\.from"/);
  assert.match(errors({ maths: { hl: 'unstated', sl: 'none' } }), /doesn’t match "maths\.hl"/);
});
