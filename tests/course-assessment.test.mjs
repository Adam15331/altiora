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
    // Imperial's rows are only partly checked, so its subjects “look” suitable.
    assert.match(a.explanation, /^Your subjects (are|look) suitable for this course, but your predicted grades \(BBB\) are below the published offer \(A\*A\*A\)\./);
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
  assert.deepEqual([ubc.subjects.state, ubc.label], ['level', 'Subject level to confirm (2027 entry)']);
  assert.match(ubc.explanation, /^This course (requires|seems to require) Mathematics.*\. You take the subject, but Altiora hasn’t checked which level counts for your qualification, so ask the university\./);
  // Without any maths it is missing.
  assert.equal(assess(byId('ca-engineering-ubc'), p, { codes: ['Physics', 'Chemistry'] }).subjects.state, 'missing');
});

test('(d) a subject rule in words is never "no required subjects", or green', () => {
  const top = { ...student({ subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology'], predictedGrades: all('A*', ['Mathematics', 'Physics', 'Chemistry', 'Biology']) }) }, codes = ['Mathematics_Standard', 'Physics', 'Chemistry', 'Biology'];
  const read = courses.map(c => assess(c, top, { codes, entryYear: 2027 })), rule = read.filter(a => a.subjects.rule === 'choice');
  // The rules no subject list can hold, or that depend on the school. Read by hand on 22 December 2026:
  // a new course here means its row needs reading, and a rule adding if its words allow one.
  assert.deepEqual(rule.filter(a => a.subjects.state === 'rule').map(a => a.courseId).sort(), ['sg-cs-ntu', 'sg-cs-nus', 'sg-sciences-nus', 'uk-architecture-edinburgh', 'uk-law-edinburgh', 'uk-law-glasgow', 'uk-law-leeds', 'uk-law-manchester', 'uk-law-nottingham']);
  assert.deepEqual(rule.filter(a => a.subjects.state !== 'rule').map(a => a.courseId).sort(), ['sg-engineering-ntu', 'sg-pharmacy-nus', 'uk-cs-cambridge', 'uk-cs-oxford', 'uk-economics-glasgow', 'uk-engineering-cambridge', 'uk-maths-oxford']);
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
  assert.deepEqual(asked, ['es-architecture-ie', 'hk-architecture-hku', 'uk-architecture-ucl']);
  for (const id of ['us-cs-cmu', 'us-maths-berkeley']) assert.ok(!assess(byId(id)).extras.some((/** @type {any} */ e) => e.kind === 'portfolio'), `${id} does not accept portfolios`);
});

test('whole-application universities: no invented grades, and the rule holds in every country', () => {
  for (const c of courses.filter(x => x.holisticAdmission)) {
    const a = assess(c);
    if (a.grades.state !== 'unknown') continue;
    assert.ok(['whole', 'missing', 'confirm'].includes(a.key), `${c.id}: ${a.key}`);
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
  // A subject not taken is said apart, because no grade changes it: only where the page is confirmed for this qualification.
  assert.deepEqual(blocked, [], 'no engineering page confirmed for A-Level asks these students for another subject');
  assert.ok(ladder({}, { from: courses.filter(c => c.category === 'medicine') }).blocked.some((/** @type {any} */ b) => b.name === 'Chemistry' && b.courses > 1));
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
  assert.deepEqual([fm.key, fm.tone, fm.subjects.rule], ['confirm', 'amber', 'choice']);
  assert.match(fm.explanation, /if your school offers it\. Altiora can’t tell whether you have that/);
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

/* ─── Comparing subjects: what is known, and what isn't ─── */

const CS_A = ['Mathematics', 'Further Mathematics', 'Physics'], CS_B = ['Mathematics', 'Computer Science', 'Physics'];
/** Where a course stands with these subjects, for a student starting in 2030. @param {string[]} subjects */
const standsWith = (subjects, system = 'UK_A_Level', entryYear = 2030) => {
  const codes = subjects.map(s => CODE_OF[system][s]), hl = system === 'IB' ? codes.filter((_, i) => / HL$/.test(subjects[i])) : [], memo = new Map();
  return (/** @type {any} */ c) => { if (!memo.has(c.id)) memo.set(c.id, A.standing(assess(c, student({ qualificationSystem: system, subjects, predictedGrades: null }), { codes, hl, entryYear }))); return memo.get(c.id); };
};
const inField = (/** @type {string} */ f) => courses.filter(c => c.category === f);
const compare = (/** @type {string} */ f, /** @type {string[]} */ x, /** @type {string[]} */ y, system = 'UK_A_Level') => {
  const readA = standsWith(x, system), readB = standsWith(y, system), d = A.compareStandings(inField(f), readA, readB);
  return { d, readA, readB, say: A.differenceText(d, { what: f === 'cs' ? 'computer science' : f, a: x.filter(s => !y.includes(s)), b: y.filter(s => !x.includes(s)), readA, readB }) };
};
const CERTAIN = /\b(keeps?|stays?|closed?|closes|lost|loses?|inaccessible|out of reach|unavailable|rules? (you )?out|can’t (apply|study))\b/i;

test('comparing subjects, the reviewed case: 11 more look right, and all 11 only need checking without it', () => {
  // NTU and NUS Computing count as “to check”: their pages were read for the IB and Singapore A-Levels, not for A-Level students.
  const { d, readB, say } = compare('cs', CS_A, CS_B);
  assert.deepEqual([d.a.fits.length, d.a.check.length, d.a.missing.length], [36, 30, 0]);
  assert.deepEqual([d.b.fits.length, d.b.check.length, d.b.missing.length], [26, 40, 0]);
  assert.equal(d.onlyA.length, 11); assert.deepEqual(d.onlyB.map((/** @type {any} */ c) => c.id), ['us-cs-cmu'], 'it wants two years of Chemistry, Biology or Computer Science');
  const why = Object.fromEntries(['missing', 'level', 'choice'].map(k => [k, d.onlyA.filter((/** @type {any} */ c) => (readB(c).kind === 'missing' ? 'missing' : readB(c).why) === k).map((/** @type {any} */ c) => c.id)]));
  assert.deepEqual(why.missing, [], 'Western asks for Mathematics and any science, not Further Mathematics'); assert.equal(why.level.length, 9); assert.deepEqual(why.choice.sort(), ['uk-cs-cambridge', 'uk-cs-oxford']);
  assert.deepEqual(say, ['With Further Mathematics, you appear to have the subjects for 11 more computer science courses. With Computer Science instead, all 11 need checking.',
    'With Computer Science, you appear to have the subjects for 1 more computer science course. With Further Mathematics instead, it needs checking.']);
  // Every reading is from another entry year, and says so.
  assert.deepEqual([readB(byId('ca-cs-western')).forYear, readB(byId('ca-cs-western')).sameYear], [2027, false]);
  assert.equal(A.yearText(inField('cs').map(readB), 2030), 'These requirements are for 2027 entry. You’d start in 2030, so check again before you apply.');
  assert.equal(A.yearText(inField('cs').map(standsWith(CS_B, 'UK_A_Level', 2027)), 2027), '');
});

test('comparing subjects: equal totals never hide different courses', () => {
  const { d, say } = compare('sciences', CS_A, CS_B);
  assert.equal(d.a.fits.length, d.b.fits.length);
  assert.equal(d.onlyA.length, 1); assert.equal(d.onlyB.length, 1);
  assert.equal(say[0], 'The totals match, but the courses are different.');
  assert.match(say[1], /^With Further Mathematics, you appear to have the subjects for 1 more .* course\. With Computer Science instead, it needs checking\.$/);
  assert.match(say[2], /^With Computer Science, you appear to have the subjects for 1 more .* course\. With Further Mathematics instead, it needs checking\.$/);
});

test('comparing subjects: the words follow each course, for every mix of differences', () => {
  const at = (/** @type {string} */ kind) => ({ kind, why: '', need: [], sure: true, forYear: 2027, sameYear: true });
  /** One letter a course, for each choice: f fits, c check, m missing. */
  const say = (/** @type {string} */ x, /** @type {string} */ y, a = ['Physics'], b = ['History']) => {
    const K = /** @type {Record<string, string>} */ ({ f: 'fits', c: 'check', m: 'missing' }), read = (/** @type {string} */ s) => (/** @type {number} */ i) => at(K[s[i]]), list = [...x].map((_, i) => i), p = { readA: read(x), readB: read(y) };
    return A.differenceText(A.compareStandings(list, p.readA, p.readB), { what: 'law', a, b, ...p }).join(' ');
  };
  assert.equal(say('ff', 'ff'), 'Either way, you appear to have the subjects for the same 2 law courses.');
  assert.equal(say('cc', 'cc'), 'Altiora can’t confirm the subjects for any law course either way.');
  assert.equal(say('fff', 'fcc'), 'With Physics, you appear to have the subjects for 2 more law courses. With History instead, both need checking.');
  assert.equal(say('fff', 'mmm'), 'With Physics, you appear to have the subjects for 3 more law courses. With History instead, all 3 ask for a subject you wouldn’t have.');
  assert.equal(say('ff', 'cm', ['Physics'], []), 'With Physics, you appear to have the subjects for 2 more law courses. Without it, 1 asks for a subject you wouldn’t have and 1 needs checking.');
  assert.equal(say('c', 'f', [], ['Physics']), 'With Physics, you appear to have the subjects for 1 more law course. Without it, it needs checking.');
  // Neither gains a course, but one of them turns a course to check into one that is missing a subject.
  assert.equal(say('fc', 'fm'), 'Either way, you appear to have the subjects for the same 1 law course. With History, 1 other course asks for a subject you wouldn’t have. Otherwise it needs checking.');
});

test('comparing subjects, across fields and qualifications: every number is a count of courses, and nothing uncertain is called closed', () => {
  const SETS = { UK_A_Level: [CS_A, CS_B, ['Mathematics', 'Physics', 'Economics'], ['Biology', 'Chemistry', 'Mathematics'], ['History', 'English Literature', 'Politics'], ['Mathematics', 'Physics'], ['Mathematics']],
    IB: [['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry HL'], ['Mathematics: Analysis and Approaches SL', 'Physics HL', 'Biology HL'], ['Mathematics: Applications and Interpretation HL', 'Economics HL', 'History HL']] };
  let equal = 0;
  for (const [system, sets] of Object.entries(SETS)) for (const s of sets.flat()) assert.ok(CODE_OF[system][s], `${system}: ${s}`);
  for (const [system, sets] of Object.entries(SETS)) for (const f of new Set(courses.map(c => c.category))) for (const x of sets) for (const y of sets) {
    if (x === y) continue;
    const { d, readA, readB, say } = compare(f, x, y, system), on = `${system} ${f}: ${x} / ${y}`;
    for (const [side, read] of /** @type {Array<[any, any]>} */ ([[d.a, readA], [d.b, readB]])) {
      assert.equal(side.fits.length + side.check.length + side.missing.length, inField(f).length, on);
      for (const c of side.missing) assert.ok(read(c).sure && read(c).need.length, `${on}: ${c.id} is said to be missing a subject only from a checked page`);
      for (const c of side.fits) assert.equal(read(c).why, '', on);
    }
    assert.equal(d.a.fits.length - d.b.fits.length, d.onlyA.length - d.onlyB.length, on);
    assert.equal(d.onlyA.length + d.same.length, d.a.fits.length, on);
    if (d.onlyA.length && d.a.fits.length === d.b.fits.length) { equal += 1; assert.equal(say[0], 'The totals match, but the courses are different.', on); }
    assert.doesNotMatch(say.join(' '), CERTAIN, on);
    assert.doesNotMatch(say.join(' '), /undefined|NaN|With ,|With \./, on);
  }
  assert.ok(equal >= 2, `equal totals with different courses happen in the real data (${equal})`);
});

test('comparing subjects before a qualification is chosen: nothing is ever definitely missing', () => {
  const read = (/** @type {string[]} */ codes) => (/** @type {any} */ c) => A.standingByName(c, recordsOf(c), codes, 2030);
  for (const codes of [['Mathematics_Standard'], ['Mathematics_Advanced', 'Physics'], ['History'], []]) for (const c of courses) {
    const r = read(codes)(c);
    assert.notEqual(r.kind, 'missing', c.id);
    if (r.kind === 'fits') assert.ok((c.requirements.essential ?? []).length && !r.need.length, c.id);
  }
  // A rule kept in words is something to check, not a fit.
  assert.equal(read(['Mathematics_Standard', 'Physics'])(byId('uk-cs-oxford')).kind, 'check');
  assert.equal(read(['Mathematics_Advanced', 'Physics'])(byId('uk-cs-oxford')).kind, 'fits');
});

test('a saved list says which year a missing subject is for, and how sure its grades are', () => {
  const p = student({ subjects: ['History', 'Mathematics', 'Economics'], predictedGrades: all('A', ['History', 'Mathematics', 'Economics']) }), codes = ['History', 'Mathematics_Standard', 'Economics'];
  const listed = (/** @type {number} */ entryYear) => { const { course, records } = example(); return A.reviewList([{ id: 'x', name: 'Example Physics', assessment: assess(course, p, { records, codes, entryYear }) }]).lines.join(' '); };
  assert.equal(listed(2027), 'Example Physics requires Physics, which you don’t take.');
  assert.equal(listed(2028), 'For 2027 entry, Example Physics requires Physics, which you don’t take.');
});

test('several saved courses together: what they share is said once, what only one asks stays beside it', () => {
  const list = [CAMBRIDGE, IMPERIAL, byId('uk-engineering-bristol')], { about, groups } = A.together(list.map(c => assess(c, student(), { interview: c === CAMBRIDGE ? { some: false } : null })));
  assert.equal(groups.length, 1, 'three courses in the same position are one group');
  assert.deepEqual(groups[0].shared, ['Your subjects look suitable for these courses.', 'Your predicted grades (BBB) are below each published offer.']);
  assert.equal(about.filter((/** @type {string} */ t) => /2027 entry\. The ones for 2028/.test(t)).length, 1, 'the year is said once');
  const own = Object.fromEntries(groups[0].courses.map((/** @type {any} */ c) => [c.id, c.own.join(' ')]));
  assert.match(own[IMPERIAL.id], /A\* in Mathematics and A in Physics.*ESAT/, 'its own subject grades and test');
  assert.equal(own[CAMBRIDGE.id], 'Also needs ESAT and an interview.');
  assert.doesNotMatch(Object.values(own).join(' '), /2027|2028|\(BBB\)/, 'nothing shared is said again');
});

test('several saved courses together: a page with no entry year, or a rule read from other qualifications, is still said beside each course', () => {
  let seen = 0;
  for (const [system, subjects] of /** @type {const} */ ([['UK_A_Level', ['Mathematics', 'Physics', 'Chemistry']], ['IB', ['Physics HL', 'Chemistry HL', 'Mathematics: Analysis and Approaches HL']], ['US_AP', ['AP Physics C: Mechanics', 'AP Calculus BC']]])) for (const c of courses) {
    const p = student({ qualificationSystem: system, subjects: [...subjects], predictedGrades: null }), codes = subjects.map(s => CODE_OF[system][s]);
    const a = assess(c, p, { codes, hl: system === 'IB' ? codes : [] });
    if (!/doesn’t say which entry year|students with other qualifications/.test(a.confidence.text)) continue;
    seen++;
    for (const { courses: list, shared } of A.together([a, a]).groups) for (const one of list) assert.ok([...one.own, ...shared].some(t => t === a.confidence.text || /doesn’t say which entry year|students with other qualifications/.test(t)), `${c.id} ${system}`);
  }
  assert.ok(seen > 0, 'there are such courses');
});

test('across every course, together says exactly what each course says alone', () => {
  const people = [student(), student({ predictedGrades: null }), student({ subjects: ['History', 'English Literature'], predictedGrades: all('A', ['History', 'English Literature']) })];
  // The names, grades, subjects and tests in a sentence: what must not be lost or moved to another course.
  const facts = (/** @type {string} */ t) => [...new Set(t.match(/\b[A-Z]{3,}\b|[A-E]\*?[A-E*]+|A\*|\b(?:Mathematics|Further Mathematics|Physics|Chemistry|Biology|History|English Literature)\b|\bportfolio\b|\binterview\b/g) ?? [])];
  people.forEach((p, n) => {
    const codes = n === 2 ? ['History', 'English_Literature'] : CODES;
    for (let i = 0; i < courses.length; i += 7) {
      const set = courses.slice(i, i + 7).map(c => assess(c, p, { codes })), out = A.together(set), about = out.about.join(' ');
      assert.equal(out.groups.reduce((/** @type {number} */ s, /** @type {any} */ g) => s + g.courses.length, 0), set.length);
      for (const g of out.groups) for (const c of g.courses) {
        const a = set.find(x => x.courseId === c.id), said = [g.label, ...g.shared, ...c.own].join(' '), alone = `${a.label} ${a.explanation}`;
        // The offer, or the whole indicative range, is printed beside its course.
        const lost = facts(alone).filter(f => !said.includes(f) && !facts(a.grades.offer ?? '').includes(f)), added = facts(said).filter(f => !alone.includes(f));
        assert.deepEqual([lost, added], [[], []], `${c.id}: ${said} || ${alone}`);
        if (/requires|seems to require/.test(alone)) assert.match(said, /require/, c.id);
        if (a.confidence.forYear && a.confidence.level !== 'unchecked') assert.match(`${about} ${said}`, new RegExp(`${a.confidence.forYear} entry`), c.id);
        assert.equal(c.level, a.confidence.level);
      }
      for (const g of out.groups) {
        assert.equal(new Set(g.shared).size, g.shared.length);
        if (g.courses.length > 1) assert.doesNotMatch(g.shared.join(' '), /[Tt]his (course|university)/, g.shared.join(' '));
      }
    }
  });
});

test('HKU Medicine asks for Biology or Chemistry, never both, and always says that it is taught to people who speak Chinese', () => {
  const hku = byId('hk-medicine-hku'), SCI = /** @type {Record<string, string>} */ ({ Biology: 'Biology', Chemistry: 'Chemistry', Economics: 'Economics' });
  const look = (/** @type {string} */ third, grade = 'A*', entryYear = 2027) => {
    const subjects = [...MATHS, third];
    return assess(hku, student({ subjects, predictedGrades: all(grade, subjects) }), { codes: [...CODES, SCI[third]], entryYear });
  };
  for (const one of ['Biology', 'Chemistry']) {
    assert.deepEqual([look(one).key, look(one).subjects.state, look(one).grades.offer], ['confirm', 'met', 'A*A*A*A*'], `${one}: the science is met, and Chinese is still to confirm`);
    assert.equal(look(one, 'A').key, 'below', `${one}: four As are below four A*s`);
    assert.match(look(one).explanation, /also asks for “A good working knowledge of Chinese/);
  }
  assert.equal(look('Economics').key, 'missing');
  assert.match(look('Economics').explanation, /^This course requires Biology or Chemistry, which you don’t take\./);
  const ib = (/** @type {string[]} */ subjects, /** @type {string[]} */ hl) => assess(hku, student({ qualificationSystem: 'IB', subjects, predictedGrades: '44' }), { codes: subjects.map(s => CODE_OF.IB[s]), hl, entryYear: 2027 });
  const rest = ['Mathematics: Analysis and Approaches HL', 'English A: Literature HL'];
  assert.equal(ib([...rest, 'Biology HL'], ['Mathematics_Advanced', 'English', 'Biology']).subjects.state, 'met');
  const standard = ib([...rest, 'Biology SL', 'Physics HL'], ['Mathematics_Advanced', 'English', 'Physics']);
  assert.equal(standard.key, 'missing');
  assert.match(standard.explanation, /Biology or Chemistry at Higher Level/);
});

test('HKU Medicine: a missing science is said outright for HKDSE, Singapore and AP, and asked about where HKU doesn’t say if a subject counts', () => {
  const hku = byId('hk-medicine-hku');
  const look = (/** @type {string} */ system, /** @type {string} */ grade, /** @type {string[]} */ subjects) => {
    for (const s of subjects) assert.ok(CODE_OF[system][s], `${system}: ${s}`);
    return assess(hku, student({ qualificationSystem: system, subjects, predictedGrades: all(grade, subjects) }), { codes: subjects.map(s => CODE_OF[system][s]), entryYear: 2027 });
  };
  const DSE = ['Chinese Language', 'English Language', 'Mathematics Compulsory Part', 'Physics'], SG = ['H2 Mathematics', 'H2 Physics', 'H2 Economics'], AP = ['AP Calculus BC', 'AP Physics C: Mechanics'];
  for (const [system, grade, rest] of /** @type {const} */ ([['HK_DSE', '5**', [...DSE, 'Economics']], ['SG_A_Level', 'A', SG], ['US_AP', '5', AP]])) {
    const a = look(system, grade, [...rest]);
    assert.deepEqual([a.key, a.tone, a.subjects.missing], ['missing', 'red', ['Biology or Chemistry']], system);
    assert.match(a.explanation, /^This course requires Biology or Chemistry, which you don’t take\./, system);
  }
  for (const [system, grade, rest, one] of /** @type {const} */ ([['HK_DSE', '5**', DSE, 'Biology'], ['HK_DSE', '5**', DSE, 'Chemistry'], ['SG_A_Level', 'A', SG, 'H2 Biology'], ['SG_A_Level', 'A', SG, 'H2 Chemistry'], ['US_AP', '5', AP, 'AP Biology'], ['US_AP', '5', AP, 'AP Chemistry']])) {
    assert.equal(look(system, grade, [...rest, one]).subjects.state, 'met', `${system}: ${one}`);
  }
  // HKU doesn't say whether these count: a question, never a verdict.
  for (const [system, grade, rest] of /** @type {const} */ ([['HK_DSE', '5**', [...DSE, 'Combined Science']], ['HK_DSE', '5**', [...DSE, 'Integrated Science']], ['SG_A_Level', 'A', [...SG, 'H1 Biology']]])) {
    const a = look(system, grade, [...rest]);
    assert.deepEqual([a.subjects.state, a.tone], ['rule', 'amber'], `${system}: ${rest.at(-1)}`);
    assert.match(a.explanation, /asks for (one of )?Biology or Chemistry/, system);
  }
});

test('every subject a rule leaves open is one a student can pick', () => {
  for (const [id, rows] of Object.entries(cycle.courses)) for (const rule of /** @type {any} */ (rows).otherQualifications?.rules ?? []) {
    for (const n of rule.unclear ?? []) assert.ok(rule.for.some((/** @type {string} */ q) => CODE_OF[q][n]), `${id}: ${n}`);
  }
});
