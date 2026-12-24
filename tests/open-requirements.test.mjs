// @ts-check
// A missing mandatory requirement, one still to confirm, and one that is met must read differently,
// and nothing positive may lead while a mandatory requirement is open.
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
const recordsOf = new Map(courses.map(c => [c.id, Records.recordsFor({ config, cycle, course: c })]));

/** @param {any} course @param {string} system @param {string[]} subjects @param {any} grade @param {any} [records] */
function read(course, system, subjects, grade, records = recordsOf.get(course.id)) {
  const codeOf = MAP[system].subjects;
  for (const s of subjects) assert.ok(codeOf[s], `${system}: ${s}`);
  const codes = subjects.map(s => codeOf[s]), hl = system === 'IB' ? subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]) : [];
  const profile = { qualificationSystem: system, subjects, predictedGrades: system === 'IB' ? grade : Object.fromEntries(subjects.map(s => [s, grade])), currentGrades: {}, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course, records, studentCodes: codes, studentHLCodes: hl, codeOf });
  return { ...A.assess({ course, records, interview: null, codes, entryYear: 2027, hasSubjects: true, result }), result };
}
const at = (/** @type {string} */ id, /** @type {string} */ system, /** @type {string[]} */ subjects, /** @type {string} */ grade) => read(courses.find(c => c.id === id), system, subjects, grade);
const ib = (/** @type {string} */ id, /** @type {string[]} */ subjects, grade = '40') => at(id, 'IB', subjects, grade);
const uk = (/** @type {string} */ id, /** @type {string[]} */ subjects, grade = 'A') => at(id, 'UK_A_Level', subjects, grade);
const AA = 'Mathematics: Analysis and Approaches HL', AASL = 'Mathematics: Analysis and Approaches SL', AISL = 'Mathematics: Applications and Interpretation SL';
/** Anything a student would take as "my subjects are right". */
const POSITIVE = /subjects (and grades )?(fit|look right)|your subjects (are|look) suitable/i;

test('NUS Medicine: Higher Level Chemistry and either Biology or Physics', () => {
  const no = ib('sg-medicine-nus', ['Chemistry HL', 'History HL', 'Economics HL']);
  assert.deepEqual([no.key, no.label, no.subjects.missing], ['gap', 'May be missing a required subject', ['Biology or Physics at Higher Level']]);
  assert.doesNotMatch(`${no.label} ${no.explanation}`, /prefer|suitable|subjects fit/i);
  // Standard Level isn't enough, and neither is Biology without Chemistry.
  assert.equal(ib('sg-medicine-nus', ['Chemistry HL', 'Biology SL', 'Economics HL']).key, 'gap');
  assert.equal(ib('sg-medicine-nus', ['Biology HL', 'Physics HL', 'Economics HL']).key, 'gap');
  for (const second of ['Biology HL', 'Physics HL']) {
    const yes = ib('sg-medicine-nus', ['Chemistry HL', second, 'Economics HL']);
    assert.deepEqual([yes.subjects.state, yes.subjects.missing, yes.subjects.preferred], ['met', [], []], second);
    assert.notEqual(yes.tone, 'green', 'Altiora holds no quote from NUS, so it is never confirmed');
  }
  // The same rule for a Singapore student, from the Singapore A-Level record.
  assert.equal(at('sg-medicine-nus', 'SG_A_Level', ['H2 Chemistry', 'H2 History', 'H2 Economics'], 'A').key, 'gap');
  assert.equal(at('sg-medicine-nus', 'SG_A_Level', ['H2 Chemistry', 'H2 Physics', 'H2 Economics'], 'A').subjects.state, 'met');
});

test('Glasgow Mechanical Engineering: Design and Technology counts only once the student says which kind', () => {
  const id = 'uk-engineering-glasgow', open = uk(id, ['Mathematics', 'Design and Technology', 'Economics']);
  assert.deepEqual([open.key, open.tone, open.label], ['confirm', 'amber', 'Subject requirement to confirm']);
  assert.match(open.explanation, /^Glasgow accepts Design and Technology only as 3D Design or Product Design\. Confirm which one your A-Level is: if it’s another kind, you’d need Physics\./);
  assert.doesNotMatch(`${open.label} ${open.explanation}`, POSITIVE);
  assert.match(open.subjects.asks[0], /^Glasgow accepts Design and Technology only as 3D Design or Product Design\./, 'the course row shows this question');
  // Physics settles it whatever the specialism, and so does Product Design.
  for (const s of [['Mathematics', 'Product Design', 'Economics'], ['Mathematics', 'Physics', 'Design and Technology']]) assert.deepEqual([uk(id, s).key, uk(id, s).subjects.state], ['fits', 'met'], s.join());
  assert.equal(uk(id, ['Mathematics', 'History', 'Economics']).key, 'gap');
  // Low grades don't hide the open question.
  assert.match(uk(id, ['Mathematics', 'Design and Technology', 'Economics'], 'C').label, /^Grades look below the offer\. Subject to confirm/);
});

test('UCL Pharmacy: what is known, then what isn’t, for an IB student without a second science', () => {
  const open = ib('uk-pharmacy-ucl', ['Chemistry HL', 'History HL', 'Economics HL']);
  assert.deepEqual([open.key, open.tone, open.label], ['confirm', 'amber', 'Subject requirement to confirm']);
  assert.match(open.explanation, /^UCL asks A-Level students for Biology, Mathematics or Physics as well as Chemistry\. Altiora hasn’t confirmed the rule for the IB\. .*you may not be eligible, so ask UCL first\. You take Chemistry at Higher Level/);
  assert.doesNotMatch(`${open.label} ${open.explanation}`, POSITIVE);
  assert.equal(ib('uk-pharmacy-ucl', ['Chemistry HL', 'Biology HL', 'Economics HL']).key, 'fits');
  assert.equal(ib('uk-pharmacy-ucl', ['Biology HL', 'History HL', 'Economics HL']).key, 'gap');
  // For A-Level, UCL's page is confirmed, so the same gap is stated outright.
  assert.equal(uk('uk-pharmacy-ucl', ['Chemistry', 'History', 'Economics']).subjects.state, 'missing');
});

test('missing, still to confirm and met are three different answers, each with its own label, icon and opening', () => {
  const three = [ib('uk-economics-bristol', [AISL, 'History HL', 'Economics HL']), ib('hk-engineering-hku', [AA, 'Physics SL', 'Economics HL']), ib('uk-economics-bristol', [AASL, 'History HL', 'Economics HL'])];
  assert.deepEqual(three.map(a => [a.key, a.tone]), [['missing', 'red'], ['confirm', 'amber'], ['fits', 'green']]);
  for (const part of ['label', 'icon', 'key', 'tone']) assert.equal(new Set(three.map(a => a[part])).size, 3, part);
  assert.equal(new Set(three.map(a => a.explanation.split('.')[0])).size, 3);
  assert.deepEqual(three.map(a => a.subjects.open), [false, true, false]);
  // In the saved list too: one to replace or ask about, one to confirm, one that is fine.
  const review = A.reviewList(three.map((assessment, i) => ({ id: String(i), name: `Course ${i}`, assessment })));
  assert.match(JSON.stringify(review), /Course 1 has a subject requirement to confirm/);
});

const isRule = (/** @type {any} */ c) => /\brule:\d+/.test(c.key);
/** Students of every qualification, chosen to miss, half-meet and meet the usual choices. */
const STUDENTS = /** @type {[string, string[], string][]} */ ([
  ['UK_A_Level', ['Mathematics', 'Design and Technology', 'Economics'], 'A*'], ['UK_A_Level', ['Chemistry', 'History', 'Economics'], 'A*'],
  ['UK_A_Level', ['Mathematics', 'Physics', 'Further Mathematics', 'Chemistry'], 'A*'], ['UK_A_Level', ['Biology', 'Psychology', 'English Literature'], 'A*'],
  ['IB', ['Chemistry HL', 'History HL', 'Economics HL', AASL], '45'], ['IB', [AA, 'Economics HL', 'History HL', 'Physics SL'], '45'], ['IB', [AA, 'Physics HL', 'Chemistry HL', 'Biology SL'], '45'], ['IB', [AISL, 'Biology HL', 'Psychology HL', 'English A: Literature HL'], '45'],
  ['SG_A_Level', ['H2 Mathematics', 'H2 Economics', 'H2 History'], 'A'], ['SG_A_Level', ['H2 Chemistry', 'H1 Physics', 'H1 Mathematics', 'H2 History'], 'A'],
  ['HK_DSE', ['Mathematics Compulsory Part', 'Combined Science', 'Economics'], '5**'], ['HK_DSE', ['Mathematics Compulsory Part', 'Chemistry', 'History'], '5**'],
  ['US_AP', ['AP Calculus BC', 'AP US History', 'AP Microeconomics'], '5'], ['US_AP', ['AP Chemistry', 'AP Physics C: Mechanics', 'AP Calculus BC'], '5'],
]);

test('every course, every qualification: nothing positive leads while a mandatory requirement is open or missing', () => {
  let open = 0, missing = 0, met = 0, rules = 0;
  for (const course of courses) for (const [system, subjects, grade] of STUDENTS) {
    const a = read(course, system, subjects, grade), who = `${course.id} | ${system} | ${subjects.join(', ')}`;
    if (a.subjects.missing.length) { missing += 1; assert.ok(['missing', 'gap'].includes(a.key), who); assert.doesNotMatch(`${a.label} ${a.explanation}`, POSITIVE, who); }
    else if (a.subjects.open) { open += 1; assert.ok(!['fits', 'close'].includes(a.key), who); assert.notEqual(a.tone, 'green', who); assert.doesNotMatch(`${a.label} ${a.explanation}`, POSITIVE, who); }
    else if (a.subjects.state === 'met') met += 1;
    // A rule the comparison left open is always carried through, never dropped on the way.
    if ([...a.result.checks, ...a.result.provisional].filter(isRule).some((/** @type {any} */ c) => c.status === 'insufficient-data')) { rules += 1; assert.ok(a.subjects.open || a.subjects.missing.length || a.subjects.state === 'level', `${who}: open rule lost`); }
  }
  assert.ok(open > 100 && missing > 500 && met > 500 && rules > 50, `${open} open, ${missing} missing, ${met} met, ${rules} open rules`);
});

test('every course: a choice the university requires is never stored or shown as a preference', () => {
  for (const c of courses) {
    const rows = cycle.courses[c.id], rules = [rows.aLevel, rows.ib, rows.otherQualifications].flatMap(r => r.rules ?? []);
    const inChoice = (c.requirements?.preferred ?? []).filter((/** @type {string} */ p) => rules.some((/** @type {any} */ r) => !r.grades && r.of.length > r.take && r.of.includes(p)));
    // These three pages ask for the choice AND say they prefer, or recommend, more of it.
    if (!['uk-medicine-oxford', 'uk-biochemistry-oxford', 'uk-engineering-edinburgh'].includes(c.id)) assert.deepEqual(inChoice, [], c.id);
    // Whatever the student's qualification, and whichever row holds the choice, it is never "It prefers…".
    const named = new Set(rules.flatMap(r => r.of).map(code => Records.ruleText({ take: 1, of: [code] })));
    for (const [system, subjects, grade] of STUDENTS) {
      for (const p of read(c, system, subjects, grade).subjects.preferred) assert.ok(!named.has(p), `${c.id} | ${system}: ${p} is part of a required choice, not a preference`);
    }
  }
});

test('every course: a page read for one qualification never confirms anything for another', () => {
  const OTHER = /** @type {[string, string[], string][]} */ (STUDENTS.filter(s => ['SG_A_Level', 'HK_DSE', 'US_AP'].includes(s[0])));
  let borrowed = 0;
  for (const c of courses) for (const [system, subjects, grade] of OTHER) {
    const a = read(c, system, subjects, grade);
    if (!a.result.borrowed) continue;
    borrowed += 1;
    assert.notEqual(a.tone, 'green', `${c.id} | ${system}: another qualification’s page can’t confirm a fit`);
    // Red only where the page also states a rule for this qualification, and that rule is the one not met.
    const own = a.result.checks.some((/** @type {any} */ x) => isRule(x) && x.status === 'not-met');
    assert.equal(a.tone, own ? 'red' : 'amber', `${c.id} | ${system}`);
    if (own) assert.doesNotMatch(a.explanation, /hasn’t confirmed them for yours/); else assert.match(a.explanation, /hasn’t confirmed them for yours/, `${c.id} | ${system}`);
  }
  assert.ok(borrowed > 100, String(borrowed));
});

test('every rule left open says what the student has to find out', () => {
  for (const c of courses) for (const row of ['aLevel', 'ib', 'otherQualifications']) for (const r of cycle.courses[c.id][row].rules ?? []) {
    if (r.unclear || r.unconfirmed) assert.match(r.ask ?? '', /[.?]$/, `${c.id} ${row}`);
    if (r.unconfirmed || r.read) assert.ok(!r.quote, `${c.id} ${row}: no quote is claimed`);
  }
});

test('the requirement rows never state a rule that isn’t confirmed for that qualification', () => {
  const value = (/** @type {string} */ id, /** @type {string} */ category) => /** @type {any} */ (recordsOf.get(id)).find((/** @type {any} */ r) => r.category === category).value;
  const ucl = value('uk-pharmacy-ucl', 'ib');
  assert.match(ucl, /To confirm: UCL asks A-Level students for/);
  assert.doesNotMatch(ucl, /Also needed/);
  assert.match(value('uk-pharmacy-ucl', 'aLevel'), /Also needed: One of Biology, Mathematics or Physics/);
  assert.match(value('uk-engineering-glasgow', 'aLevel'), /Also needed: .*To confirm: Glasgow accepts Design and Technology only as 3D Design or Product Design/);
  assert.match(value('sg-cs-ntu', 'ib'), /Also needed: One of Mathematics, Physics or Computer Science at Higher Level/);
});
