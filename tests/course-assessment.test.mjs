// @ts-check
// The one reading of a course (course-assessment.js), over the real requirement data. The six
// acceptance cases for the matching audit are marked (a) to (f); the same cases are followed
// through every page in tests/e2e/assessment.e2e.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const A = require('../course-assessment.js');
/** @type {any} */ const TC = require('../target-comparison.js');
const Records = require('../requirement-records.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
const byId = (/** @type {string} */ id) => { const c = courses.find(x => x.id === id); assert.ok(c, id); return c; };
const recordsOf = (/** @type {any} */ c) => Records.recordsFor({ config, cycle, course: c });

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'], CODES = ['Mathematics_Standard', 'Mathematics_Advanced', 'Physics'];
const all = (/** @type {string} */ g, subjects = MATHS) => Object.fromEntries(subjects.map(s => [s, g]));
const student = (/** @type {any} */ over = {}) => ({ qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: all('B'), currentGrades: {}, testPlans: [], ...over });
/** @param {any} course @param {any} [p] @param {any} [o] */
function assess(course, p = student(), { codes = CODES, hl = [], entryYear = 2028, records = recordsOf(course), interview = null } = {}) {
  return A.assess({ course, records, interview, codes, entryYear, hasSubjects: p.subjects.length > 0, result: TC.compareTarget({ profile: p, target: course, records, studentCodes: codes, studentHLCodes: hl }) });
}
const item = (/** @type {any} */ c, /** @type {any} */ p) => ({ id: c.id, name: `${c.university} ${c.name}`, courseName: c.name, university: c.university, country: c.country, assessment: assess(c, p) });
const CAMBRIDGE = byId('uk-engineering-cambridge'), IMPERIAL = byId('uk-electrical-imperial');
/** A made-up course with one checked A-Level row. @param {any} [entry] @param {any} [over] */
const example = (entry = {}, over = {}) => {
  const course = { id: 'x', name: 'Physics BSc', university: 'Example', country: 'UK', category: 'sciences', requirements: { essential: ['Physics'], preferred: [] }, admissionTestRelations: {}, ...over };
  const row = (/** @type {any} */ e) => ({ status: 'verified', sources: [{ url: 'https://example.ac.uk/p', label: 'P' }], lastVerified: '2026-10-19', ...e });
  const rows = { aLevel: row({ accepted: 'yes', typicalOffer: 'ABB', subjects: { required: [{ code: 'Physics', name: 'Physics' }] }, ...entry }), subjectPrerequisites: row({ items: ['Physics'], codes: ['Physics'] }) };
  return { course, records: Records.recordsFor({ config, cycle: { cycle: '2027', label: '2027 entry', courses: { x: rows } }, course }) };
};

test('(a, b) BBB for Cambridge and Imperial: suitable subjects, grades below, a test to prepare, and the year not confirmed', () => {
  for (const c of [CAMBRIDGE, IMPERIAL]) {
    const a = assess(c);
    assert.deepEqual([a.key, a.subjects.state, a.grades.state, a.grades.offer], ['below', 'met', 'below', 'A*A*A'], c.id);
    assert.notEqual(a.tone, 'green');
    assert.match(a.label, /below the offer \(2027 entry\)$/);
    assert.match(a.explanation, /^Your subjects are suitable for this course, but your predicted grades \(BBB\) are below the published offer \(A\*A\*A\)\./);
    assert.match(a.explanation, /You would also need to prepare for an admissions test \(ESAT\)/);
    assert.match(a.explanation, /These requirements are for 2027 entry.* The ones for 2028, when you’d start, haven’t been checked yet\./);
  }
});

test('(b) across every course, no student is told a course fits on subjects alone', () => {
  for (const c of courses) {
    for (const p of [student({ predictedGrades: null }), student()]) {
      const a = assess(c, p);
      if (a.key === 'fits') assert.equal(a.grades.state, 'meets', c.id);
      if (a.tone === 'green') assert.ok(a.key === 'fits' && a.grades.sure && a.subjects.sure && a.confidence.sameYear === true, c.id);
      if (a.grades.state === 'below') assert.ok(['below', 'missing'].includes(a.key), c.id);
      assert.doesNotMatch(`${a.label} ${a.explanation}`, /chance|likel|guarantee|probab|strong match|\bapp\b|undefined|null|NaN/i, c.id);
    }
  }
});

test('(c) a missing required subject is named first, whatever the grades', () => {
  const { course, records } = example();
  const p = student({ subjects: ['History', 'Mathematics', 'Economics'], predictedGrades: all('A*', ['History', 'Mathematics', 'Economics']) });
  const a = assess(course, p, { records, codes: ['History', 'Mathematics_Standard', 'Economics'] });
  assert.deepEqual([a.key, a.tone, a.label], ['missing', 'red', 'Missing a required subject (2027 entry)']);
  assert.match(a.explanation, /^This course requires Physics, which you don’t take\./);
  // A partly checked row says "may", and still warns.
  const oxford = assess(byId('uk-medicine-oxford'));
  assert.deepEqual([oxford.key, oxford.label], ['missing', 'May be missing a required subject (2027 entry)']);
  assert.match(oxford.explanation, /^This course seems to require Chemistry/);
});

test('(d) what was not checked is never a yes: partly checked is hedged, unchecked is not compared', () => {
  const top = student({ predictedGrades: all('A*') });
  const part = assess(IMPERIAL, top, { entryYear: 2027 });
  assert.deepEqual([part.key, part.tone, part.label, part.confidence.level], ['fits', 'amber', 'Subjects and grades look right', 'partly']);
  assert.match(part.explanation, /Some of the details for 2027 entry aren’t confirmed yet/);
  assert.match(part.explanation, /Meeting the requirements isn’t the same as an offer\.$/);
  const { course } = example();
  const records = Records.recordsFor({ config, cycle: { cycle: '2027', label: '2027 entry', courses: { x: { aLevel: { status: 'unverified', accepted: 'unknown' }, subjectPrerequisites: { status: 'unverified' } } } }, course });
  const none = assess({ ...course, grades: { aLevels: 'BBB' } }, top, { records });
  assert.deepEqual([none.key, none.label, none.grades.offer, none.confidence.level], ['unclear', 'Not enough checked information', '', 'unchecked']);
  // Singapore figures are unchecked, and some are past applicants' results: never an offer.
  const sg = { qualificationSystem: 'SG_A_Level', subjects: ['H2 Mathematics', 'H2 Physics', 'H2 Chemistry'], predictedGrades: all('A', ['H2 Mathematics', 'H2 Physics', 'H2 Chemistry']), currentGrades: {}, testPlans: [] };
  for (const c of courses.filter(x => x.country === 'SG')) assert.equal(assess(c, sg, { codes: ['Mathematics_Advanced', 'Physics', 'Chemistry'] }).grades.state, 'unknown', c.id);
  // A general entrance minimum is not read as a set of grades.
  const hk = { ...sg, qualificationSystem: 'HK_DSE', subjects: ['a', 'b', 'c', 'd', 'e'], predictedGrades: all('3', ['a', 'b', 'c', 'd', 'e']) };
  for (const c of courses.filter(x => /332A/.test(x.grades?.hkDse ?? ''))) assert.equal(assess(c, hk).grades.state, 'unknown', c.id);
});

test('(d) a course that lists no required subjects is never "missing" one because of Altiora’s own ideas', () => {
  const p = student({ subjects: ['History', 'English Literature', 'Politics'], predictedGrades: all('A', ['History', 'English Literature', 'Politics']) });
  const codes = ['History', 'English', 'Politics'];
  for (const c of courses.filter(x => !(x.requirements?.essential ?? []).length)) assert.notEqual(assess(c, p, { codes }).key, 'missing', c.id);
});

test('(d) a level Altiora can’t confirm for this qualification is a question, never "missing"', () => {
  const p = student({ subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: all('A', ['Mathematics', 'Physics', 'Chemistry']) }), codes = ['Mathematics_Standard', 'Physics', 'Chemistry'];
  const ubc = assess(byId('ca-engineering-ubc'), p, { codes });
  assert.deepEqual([ubc.subjects.state, ubc.label], ['level', 'One subject level to check']);
  assert.match(ubc.explanation, /^This course requires Mathematics.*\. You take the subject, but Altiora hasn’t checked which level counts for your qualification, so ask the university\./);
  // Without any maths it is missing.
  assert.equal(assess(byId('ca-engineering-ubc'), p, { codes: ['Physics', 'Chemistry'] }).key, 'missing');
});

test('(d) a subject rule in words is never "no required subjects", or green', () => {
  const top = { ...student({ subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology'], predictedGrades: all('A*', ['Mathematics', 'Physics', 'Chemistry', 'Biology']) }) }, codes = ['Mathematics_Standard', 'Physics', 'Chemistry', 'Biology'];
  const read = courses.map(c => assess(c, top, { codes, entryYear: 2027 })), rule = read.filter(a => a.subjects.rule === 'choice');
  // Read by hand on 22 December 2026. A new course here means its row needs reading too.
  assert.deepEqual(rule.filter(a => a.subjects.state === 'rule').map(a => a.courseId).sort(), ['ie-medicine-trinity', 'ie-naturalsciences-trinity', 'uk-architecture-edinburgh', 'uk-law-edinburgh', 'uk-law-glasgow', 'uk-law-leeds', 'uk-law-manchester', 'uk-law-nottingham', 'uk-medicine-manchester', 'uk-psychology-edinburgh', 'uk-psychology-kcl', 'uk-psychology-manchester', 'uk-psychology-ucl']);
  assert.deepEqual(rule.filter(a => a.subjects.state !== 'rule').map(a => a.courseId).sort(), ['uk-cs-cambridge', 'uk-cs-manchester', 'uk-cs-standrews', 'uk-economics-glasgow', 'uk-engineering-bristol', 'uk-engineering-cambridge', 'uk-engineering-durham',
    'uk-engineering-edinburgh', 'uk-maths-bristol', 'uk-medicine-birmingham', 'uk-medicine-bristol', 'uk-medicine-cambridge', 'uk-medicine-edinburgh', 'uk-medicine-glasgow', 'uk-medicine-oxford', 'uk-medicine-standrews', 'uk-naturalsciences-cambridge', 'uk-pharmacy-bath', 'uk-pharmacy-ucl']);
  for (const a of read.filter(x => x.subjects.rule)) { assert.notEqual(a.tone, 'green', a.courseId); assert.doesNotMatch(a.explanation, /doesn’t list any required subjects/, a.courseId); }
});

test('(e) a better predicted grade moves the reading, step by step', () => {
  const { course, records } = example();
  const at = (/** @type {string} */ g, over = {}) => assess(course, student({ predictedGrades: all(g), ...over }), { records, entryYear: 2027 });
  assert.deepEqual([at('C').key, at('B').key, at('A').key], ['below', 'below', 'fits']);
  assert.deepEqual([at('C').grades.short, at('B').grades.short], [{ subjects: 3, steps: 4 }, { subjects: 1, steps: 1 }]);
  assert.deepEqual([at('A').tone, at('A').label], ['green', 'Subjects and grades fit']);
  const close = at('A', { currentGrades: all('C') });
  assert.deepEqual([close.key, close.tone], ['close', 'amber']);
  assert.match(close.explanation, /but your current grades don’t yet/);
  const blank = at('A', { predictedGrades: null });
  assert.deepEqual([blank.key, blank.label], ['ungraded', 'Subjects fit. Grades not compared yet']);
});

test('(f) requirements for another year say which, and are never green for a later one', () => {
  const { course, records } = example({ typicalOffer: 'BBB' });
  const now = assess(course, student(), { records, entryYear: 2027 }), later = assess(course, student(), { records, entryYear: 2028 });
  assert.deepEqual([now.tone, now.confidence.sameYear, later.tone, later.confidence.sameYear, later.label], ['green', true, 'amber', false, 'Subjects and grades fit (2027 entry)']);
  assert.match(later.explanation, /These requirements are for 2027 entry\. The ones for 2028, when you’d start, haven’t been checked yet\./);
  // A row whose source is for an earlier year than the rest of the cycle.
  const old = example({ status: 'partial', typicalOffer: 'BBB', sourceEntryYear: 2026, note: 'The page is for 2026 entry.' });
  const a = assess(old.course, student(), { records: old.records, entryYear: 2027 });
  assert.deepEqual([a.confidence.forYear, a.tone, a.label], [2026, 'amber', 'Subjects and grades look right (2026 entry)']);
  assert.match(a.explanation, /These requirements are for 2026 entry, and some details aren’t confirmed\. The ones for 2027/);
  const caltech = /** @type {any} */ (recordsOf(byId('us-cs-caltech')).find((/** @type {any} */ r) => r.category === 'otherQualifications'));
  assert.equal(caltech.entryYear, 2026);
});

test('a portfolio is asked for only where the record asks for one', () => {
  const asked = courses.filter(c => /need to prepare[^.]*a portfolio/.test(assess(c).explanation)).map(c => c.id).sort();
  assert.deepEqual(asked, ['es-architecture-ie', 'uk-architecture-ucl']);
  for (const id of ['us-cs-cmu', 'us-maths-berkeley']) assert.ok(!assess(byId(id)).extras.some((/** @type {any} */ e) => e.kind === 'portfolio'), `${id} does not accept portfolios`);
});

test('whole-application universities: no invented grades, and the rule holds in every country', () => {
  for (const c of courses.filter(x => x.holisticAdmission)) {
    const a = assess(c);
    if (a.grades.state !== 'unknown') continue;
    assert.ok(['whole', 'missing'].includes(a.key), `${c.id}: ${a.key}`);
    assert.match(a.explanation, /reads your whole application|require/, c.id);
  }
  assert.ok(courses.some(c => c.country === 'US' && assess(c).key === 'whole'));
});

test('a list: ambitious is named, choices are kept, and an option is suggested', () => {
  const list = [item(IMPERIAL, student()), item(CAMBRIDGE, student())], r = A.reviewList(list);
  assert.deepEqual([r.kind, r.needsAlternative, r.counts.above], ['very-ambitious', true, 2]);
  assert.match(r.headline, /Every course on your list asks for grades well above your predicted ones/);
  assert.match(r.advice, /^Keep the ones you care about/);
  assert.doesNotMatch(JSON.stringify(r), /remove|delete|drop|give up|chance|likel/i);
  const field = courses.filter(c => c.category === 'engineering' && c.id !== IMPERIAL.id && c.id !== CAMBRIDGE.id).map(c => item(c, student()));
  const alt = A.alternatives({ target: list[0], courses: field });
  assert.equal(alt.list.length, 3);
  assert.equal(alt.list[0].tier, 'within');
  for (const x of alt.list) assert.ok(x.assessment.key !== 'missing' && (x.assessment.grades.short?.steps ?? 0) < list[0].assessment.grades.short.steps, x.id);
  assert.match(A.alternatives({ target: list[0], courses: [] }).limit, /has no course in this field/);
  assert.equal(A.reviewList([]).kind, 'empty');
  assert.equal(A.reviewList([item(IMPERIAL, student({ predictedGrades: null }))]).kind, 'add-grades');
});

test('better grades open more courses, counted; comparing two courses gives facts', () => {
  const eng = courses.filter(c => c.category === 'engineering');
  const count = (/** @type {any} */ predictedGrades) => eng.filter(c => ['fits', 'close'].includes(assess(c, student({ predictedGrades })).key)).map(c => ({ id: c.id, name: c.name }));
  const steps = A.ladder({ system: 'UK_A_Level', subjects: MATHS, predicted: all('B'), count });
  assert.deepEqual(steps.map((/** @type {any} */ s) => s.text), ['ABB', 'AAA', 'A*A*A*']);
  steps.reduce((/** @type {number} */ last, /** @type {any} */ s) => { assert.ok(s.more > last); return s.more; }, 0);
  assert.deepEqual(A.ladder({ system: 'UK_A_Level', subjects: MATHS, predicted: null, count }), []);
  assert.deepEqual(A.ladder({ system: 'SG_A_Level', subjects: ['x'], predicted: { x: 'B' }, count }), []);
  assert.equal(A.ladder({ system: 'IB', subjects: [], predicted: '45', count: () => [] }).length, 0);
  const t = A.tradeoffs(item(IMPERIAL, student()), item(byId('hk-engineering-polyu'), student()));
  assert.match(t.join(' '), /Asks for lower grades: BBB, not A\*A\*A\. No admissions test listed\./);
});
