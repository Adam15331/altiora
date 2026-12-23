// @ts-check
// The one reading of a course (course-assessment.js), over the real requirement data. The six
// acceptance cases for the matching audit are marked (a) to (f); the same cases are followed
// through every page in tests/e2e/assessment.e2e.mjs.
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
const byId = (/** @type {string} */ id) => { const c = courses.find(x => x.id === id); assert.ok(c, id); return c; };
/** Subject name → code, by qualification (data/qualificationMappings.js). @type {Record<string, Record<string, string>>} */
const CODE_OF = Object.fromEntries(Object.entries(vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`)).map(([k, v]) => [k, /** @type {any} */ (v).subjects]));
const recordsOf = (/** @type {any} */ c) => Records.recordsFor({ config, cycle, course: c });

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'], CODES = ['Mathematics_Standard', 'Mathematics_Advanced', 'Physics'];
const all = (/** @type {string} */ g, subjects = MATHS) => Object.fromEntries(subjects.map(s => [s, g]));
const student = (/** @type {any} */ over = {}) => ({ qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: all('B'), currentGrades: {}, testPlans: [], ...over });
/** @param {any} course @param {any} [p] @param {any} [o] */
function assess(course, p = student(), { codes = CODES, hl = [], entryYear = 2028, records = recordsOf(course), interview = null } = {}) {
  return A.assess({ course, records, interview, codes, entryYear, hasSubjects: p.subjects.length > 0, result: TC.compareTarget({ profile: p, target: course, records, studentCodes: codes, studentHLCodes: hl, codeOf: CODE_OF[p.qualificationSystem] ?? {} }) });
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
      if (a.grades.state === 'below') assert.ok(['below', 'gap', 'missing'].includes(a.key), c.id);
      assert.doesNotMatch(`${a.label} ${a.explanation}`, /chance|likel|guarantee|probab|strong match|\bapp\b|undefined|null|NaN/i, c.id);
    }
  }
});

test('(c) a missing required subject is named first, whatever the grades', () => {
  const { course, records } = example();
  const p = student({ subjects: ['History', 'Mathematics', 'Economics'], predictedGrades: all('A*', ['History', 'Mathematics', 'Economics']) });
  const at = (/** @type {number} */ entryYear) => assess(course, p, { records, entryYear, codes: ['History', 'Mathematics_Standard', 'Economics'] });
  // Confirmed for the student's own year: red. Confirmed for another year: a warning, in amber, that says which.
  assert.deepEqual([at(2027).key, at(2027).tone, at(2027).label], ['missing', 'red', 'Missing a required subject']);
  assert.match(at(2027).explanation, /^This course requires Physics, which you don’t take\./);
  assert.deepEqual([at(2028).key, at(2028).tone, at(2028).label], ['gap', 'amber', 'Missing a required subject (2027 entry)']);
  assert.match(at(2028).explanation, /^For 2027 entry, this course requires Physics, which you don’t take\./);
  // A partly checked row says "may", and still warns.
  const oxford = assess(byId('uk-medicine-oxford'));
  assert.deepEqual([oxford.key, oxford.label], ['gap', 'May be missing a required subject (2027 entry)']);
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
  for (const c of courses.filter(x => !(x.requirements?.essential ?? []).length && !cycle.courses[x.id].aLevel?.rules)) assert.notEqual(assess(c, p, { codes }).subjects.state, 'missing', c.id);
});

test('(d) a level Altiora can’t confirm for this qualification is a question, never "missing"', () => {
  const p = student({ subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: all('A', ['Mathematics', 'Physics', 'Chemistry']) }), codes = ['Mathematics_Standard', 'Physics', 'Chemistry'];
  const ubc = assess(byId('ca-engineering-ubc'), p, { codes });
  assert.deepEqual([ubc.subjects.state, ubc.label], ['level', 'One subject level to check']);
  assert.match(ubc.explanation, /^This course requires Mathematics.*\. You take the subject, but Altiora hasn’t checked which level counts for your qualification, so ask the university\./);
  // Without any maths it is missing.
  assert.equal(assess(byId('ca-engineering-ubc'), p, { codes: ['Physics', 'Chemistry'] }).subjects.state, 'missing');
});

test('(d) a subject rule in words is never "no required subjects", or green', () => {
  const top = { ...student({ subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology'], predictedGrades: all('A*', ['Mathematics', 'Physics', 'Chemistry', 'Biology']) }) }, codes = ['Mathematics_Standard', 'Physics', 'Chemistry', 'Biology'];
  const read = courses.map(c => assess(c, top, { codes, entryYear: 2027 })), rule = read.filter(a => a.subjects.rule === 'choice');
  // The rules no subject list can hold, or that depend on the school. Read by hand on 22 December 2026:
  // a new course here means its row needs reading, and a rule adding if its words allow one.
  assert.deepEqual(rule.filter(a => a.subjects.state === 'rule').map(a => a.courseId).sort(), ['uk-architecture-edinburgh', 'uk-law-edinburgh', 'uk-law-glasgow', 'uk-law-leeds', 'uk-law-manchester', 'uk-law-nottingham']);
  assert.deepEqual(rule.filter(a => a.subjects.state !== 'rule').map(a => a.courseId).sort(), ['sg-engineering-ntu', 'uk-cs-cambridge', 'uk-cs-oxford', 'uk-economics-glasgow', 'uk-engineering-cambridge', 'uk-maths-bristol', 'uk-maths-oxford', 'uk-pharmacy-bath']);
  for (const a of read.filter(x => x.subjects.rule)) { assert.notEqual(a.tone, 'green', a.courseId); assert.doesNotMatch(a.explanation, /doesn’t list any required subjects/, a.courseId); }
});

test('(d) HKU Engineering asks for Mathematics and one science, not for Physics itself', () => {
  const hku = courses.find(c => c.id === 'hk-engineering-hku');
  /** @param {string[]} subjects @param {string[]} codes @param {object} [over] */
  const at = (subjects, codes, over = {}) => assess(hku, student({ subjects, predictedGrades: all('A*', subjects), ...over }), { codes, codeOf: Object.fromEntries(subjects.map((s, i) => [s, codes[i]])), entryYear: 2027 });
  assert.equal(at(['Mathematics', 'Chemistry', 'Economics'], ['Mathematics_Standard', 'Chemistry', 'Economics']).key, 'fits');
  assert.equal(at(['Mathematics', 'History', 'Economics'], ['Mathematics_Standard', 'History', 'Economics']).subjects.state, 'missing');
  // The page doesn't say which IB level, so an IB student is told about the rule and never shown green.
  const ib = at(['Mathematics AA HL', 'History HL', 'Economics HL'], ['Mathematics_Standard', 'History', 'Economics'], { qualificationSystem: 'IB', predictedGrades: '40' });
  assert.notEqual(ib.tone, 'green');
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

test('better grades: which subject and grade, counted only from fully checked courses, and for which year', () => {
  const eng = courses.filter(c => c.category === 'engineering');
  const ladder = (/** @type {any} */ over, /** @type {any} */ o = {}) => { const p = student(over); return A.ladder({ system: p.qualificationSystem, subjects: p.subjects, predicted: p.predictedGrades,
    assessAll: (/** @type {any} */ predictedGrades) => (o.from ?? eng).map((/** @type {any} */ c) => ({ id: c.id, name: c.name, assessment: assess(c, { ...p, predictedGrades }, o) })) }); };
  const { steps, blocked } = ladder({});
  assert.deepEqual(steps.map((/** @type {any} */ s) => s.text), ['ABB', 'AAA', 'A*A*A*']);
  steps.reduce((/** @type {number} */ last, /** @type {any} */ s) => { assert.ok(s.more > last); return s.more; }, 0);
  for (const s of steps) {
    // Counted: verified, no rule left open. Partly checked ones are listed apart, never counted.
    const map = Object.fromEntries(MATHS.map(m => [m, s.changes.find((/** @type {any} */ c) => c.subject === m)?.to ?? 'B']));
    for (const o of s.opens) { const a = assess(byId(o.id), student({ predictedGrades: map })); assert.ok(A.isReliable(a) && a.confidence.level === 'verified', o.id); }
    for (const o of s.unsure) assert.equal(A.isReliable(assess(byId(o.id), student({ predictedGrades: map }))), false, o.id);
    // A student who starts in 2028 is told these are 2027 requirements; one who starts in 2027 that they are confirmed.
    assert.equal(s.confirmed.length, 0);
    assert.match(A.ladderText(s, 'engineering', 'BBB').when, /^From 2027 entry requirements\. Your year’s haven’t been checked yet\.$/);
  }
  assert.equal(ladder({}, { entryYear: 2027 }).steps[1].earlier.length, 0);
  assert.match(A.ladderText(ladder({}, { entryYear: 2027 }).steps[1], 'engineering', 'BBB').when, /^Confirmed for your entry year\.$/);
  // A grade in a named subject is what holds Warwick back, and the step says which.
  const top = steps[2];
  assert.ok(top.drivers.some((/** @type {any} */ d) => d.subject === 'Mathematics' && d.grade === 'A*'), JSON.stringify(top.drivers));
  assert.ok(blocked.some((/** @type {any} */ b) => b.name === 'Chemistry' && b.courses > 1), 'a subject not taken is said apart: no grade changes it');
  // One subject stands out when only it is behind.
  const S = ['Mathematics', 'Economics', 'History'], econ = courses.filter(c => c.category === 'economics');
  const [one] = ladder({ subjects: S, predictedGrades: { Mathematics: 'B', Economics: 'A', History: 'A' } }, { from: econ, codes: ['Mathematics_Standard', 'Economics', 'History'], entryYear: 2027 }).steps;
  assert.deepEqual([one.id, one.anyOne, one.changes], ['one', false, [{ subject: 'Mathematics', from: 'B', to: 'A' }]]);
  assert.match(A.ladderText(one, 'economics', 'AAB').lead, /^Mathematics from B to A \(AAA\)$/);
  assert.match(A.ladderText(one, 'economics', 'AAB').why, /ask for AAA/);
  for (const s of steps) assert.doesNotMatch(Object.values(A.ladderText(s, 'engineering', 'BBB')).join(' '), /chance|likel|guarantee|probab|safe/i);
  assert.deepEqual(ladder({ predictedGrades: null }).steps, []);
  assert.deepEqual(ladder({ qualificationSystem: 'SG_A_Level', subjects: ['x'], predictedGrades: { x: 'B' } }).steps, []);
  assert.deepEqual(ladder({ qualificationSystem: 'IB', subjects: [], predictedGrades: '45' }).steps, []);
});

test('colour: red only for a confirmed gap in the student’s own year, green only for confirmed and met', () => {
  const people = [[MATHS, CODES], [['Chemistry', 'Biology', 'Mathematics'], ['Chemistry', 'Biology', 'Mathematics_Standard']], [['History', 'English Literature', 'French'], ['History', 'English', 'French']]];
  const seen = { red: 0, green: 0, amber: 0 };
  for (const [subjects, codes] of people) for (const g of ['A*', 'B']) for (const entryYear of [2027, 2028]) for (const c of courses) {
    const a = assess(c, student({ subjects, predictedGrades: all(g, subjects) }), { codes, entryYear });
    if (a.tone === 'red') { seen.red++; assert.ok(a.subjects.state === 'missing' && a.subjects.sure && a.confidence.sameYear !== false, c.id); }
    if (a.tone === 'green') { seen.green++; assert.ok(a.grades.state === 'meets' && a.grades.sure && a.subjects.sure && !a.subjects.rule && a.confidence.sameYear !== false, c.id); }
    if (a.key === 'below' || a.key === 'gap') { seen.amber++; assert.equal(a.tone, 'amber', c.id); }
    assert.notEqual(a.tone, 'grey', 'one colour for a grade shortfall');
    if (entryYear === 2028 && a.confidence.forYear === 2027) assert.ok(!['red', 'green'].includes(a.tone), c.id);
    assert.doesNotMatch(a.label + a.explanation, /chance|likel|guarantee|probab|safe/i);
  }
  assert.ok(seen.red > 50 && seen.green > 20 && seen.amber > 100, JSON.stringify(seen));
});

test('conditional subject rules: choices, "if your school offers it", and grades in named subjects', () => {
  const at = (/** @type {string} */ id, /** @type {string[]} */ subjects, /** @type {string[]} */ codes, /** @type {string[]} */ grades, entryYear = 2027) =>
    assess(byId(id), student({ subjects, predictedGrades: Object.fromEntries(subjects.map((s, i) => [s, grades[i]])) }), { codes, entryYear });
  const CMF = /** @type {const} */ ([['Chemistry', 'Mathematics', 'Further Mathematics'], ['Chemistry', 'Mathematics_Standard', 'Mathematics_Advanced']]);
  // Chemistry plus one of Biology, Mathematics or Physics.
  const met = at('uk-medicine-standrews', [...CMF[0]], [...CMF[1]], ['A*', 'A', 'A']);
  assert.deepEqual([met.key, met.subjects.state, met.subjects.rule], ['fits', 'met', '']);
  const lone = at('uk-medicine-standrews', ['Chemistry', 'History', 'French'], ['Chemistry', 'History', 'French'], ['A', 'A', 'A']);
  assert.equal(lone.subjects.state, 'missing');
  assert.match(lone.explanation, /one of Biology, Mathematics or Physics/);
  // A list that repeats a fixed subject isn't said twice.
  assert.deepEqual(at('uk-medicine-ucl', ['History', 'French', 'Economics'], ['History', 'French', 'Economics'], ['A', 'A', 'A']).subjects.missing, ['Chemistry', 'Biology']);
  // A verified choice, not met, is red in the student's own year and amber in another.
  const two = at('ie-medicine-trinity', [...CMF[0]], [...CMF[1]], ['A*', 'A', 'A']);
  assert.deepEqual([two.key, two.tone, two.subjects.missing], ['missing', 'red', ['one more of Physics or Biology']]);
  assert.deepEqual([at('ie-medicine-trinity', [...CMF[0]], [...CMF[1]], ['A*', 'A', 'A'], 2028).tone], ['amber']);
  // Mathematics required, Further Mathematics if the school offers it: a question, never "missing", and never green.
  const fm = at('uk-cs-oxford', ['Mathematics', 'Physics', 'Economics'], ['Mathematics_Standard', 'Physics', 'Economics'], ['A*', 'A*', 'A']);
  assert.deepEqual([fm.key, fm.tone, fm.subjects.rule], ['fits', 'amber', 'choice']);
  assert.match(fm.explanation, /if your school offers it\. Altiora can’t confirm that for you/);
  assert.doesNotMatch(fm.explanation, /It prefers Further/, 'said once');
  // The offer is met overall, and one named grade isn't.
  const star = at('uk-cs-warwick', MATHS, CODES, ['A', 'A*', 'A*']);
  assert.deepEqual([star.key, star.tone, star.label, star.grades.named], ['below', 'amber', 'One grade below what it asks for', [{ subject: 'Mathematics', have: 'A', need: 'A*' }]]);
  assert.match(star.explanation, /meet the published offer overall \(A\*A\*A\), but it also asks for A\* in Mathematics, and you’re predicted A\./);
  // Either subject can carry the higher grade.
  assert.equal(at('uk-economics-lse', MATHS, CODES, ['A', 'A*', 'B']).grades.named.length, 0);
  // Every rule in the data is read from its own row's words, and every course that has one is compared without a crash.
  const ruled = courses.filter(c => ['aLevel', 'ib'].some(k => cycle.courses[c.id]?.[k]?.rules));
  assert.ok(ruled.length > 60, String(ruled.length));
});

test('subject combinations are counted from the course and its rules, not from an idea of the field', () => {
  const rules = (/** @type {string} */ id) => cycle.courses[id].aLevel.rules;
  const std = byId('uk-medicine-standrews');
  assert.equal(A.opensWith(std, ['Chemistry'], rules(std.id)), false);
  assert.equal(A.opensWith(std, ['Chemistry', 'Mathematics_Standard'], rules(std.id)), true);
  assert.equal(A.opensWith(byId('uk-cs-oxford'), ['Mathematics_Standard'], rules('uk-cs-oxford')), true, '"if your school offers it" closes nothing');
  assert.equal(A.opensWith(byId('uk-maths-warwick'), ['Mathematics_Standard'], rules('uk-maths-warwick')), false);
});

test('comparing two courses gives facts', () => {
  const t = A.tradeoffs(item(IMPERIAL, student()), item(byId('hk-engineering-polyu'), student()));
  assert.match(t.join(' '), /Asks for lower grades: BBB, not A\*A\*A\. No admissions test listed\./);
});
