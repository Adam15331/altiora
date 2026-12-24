// @ts-check
// Four courses checked in an independent review (24 December 2026): UCL Pharmacy, NUS Medicine, Glasgow
// Mechanical Engineering and HKU Engineering. And what the data may claim about evidence someone else supplied.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { validateEntry } from '../scripts/lib/validate-requirements.mjs';
import { evidenceOf, entryYearOf } from '../scripts/lib/evidence.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const A = require('../course-assessment.js');
/** @type {any} */ const TC = require('../target-comparison.js');
const Records = require('../requirement-records.js');
/** @type {any} */ const View = require('../requirements-view.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
/** @type {any} */ const MAP = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`);
const course = (/** @type {string} */ id) => courses.find(c => c.id === id), records = (/** @type {string} */ id) => Records.recordsFor({ config, cycle, course: course(id) });

/** @param {string} id @param {string} system @param {string[]} subjects @param {any} predicted @param {any} [current] @param {number} [entryYear] */
function read(id, system, subjects, predicted, current = {}, entryYear = 2027) {
  const codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(codes.every(Boolean), subjects.join());
  const profile = { qualificationSystem: system, subjects, predictedGrades: predicted, currentGrades: current, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course(id), records: records(id), studentCodes: codes, studentHLCodes: system === 'IB' ? subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]) : [], codeOf });
  return A.assess({ course: course(id), records: records(id), interview: null, codes, entryYear, hasSubjects: true, result });
}
/** @param {string[]} subjects @param {(string | number)[]} grades */
const grades = (subjects, grades) => Object.fromEntries(subjects.map((s, i) => [s, String(grades[i])]));
const AA = 'Mathematics: Analysis and Approaches HL', AI = 'Mathematics: Applications and Interpretation HL', AASL = 'Mathematics: Analysis and Approaches SL';

/* ── UCL Pharmacy ── */
const UCL = 'uk-pharmacy-ucl';

test('UCL Pharmacy, IB: a student with no second subject is missing one, for 2027 entry only', () => {
  const no = read(UCL, 'IB', ['Chemistry HL', 'History HL', 'Economics HL'], '40');
  assert.deepEqual([no.key, no.tone, no.label], ['missing', 'red', 'Missing a required subject']);
  assert.match(no.explanation, /^This course requires one of Biology, Mathematics or Physics at Higher Level, which you don’t take/);
  assert.equal(read(UCL, 'IB', ['Chemistry HL', AASL, 'History HL', 'Economics HL'], '40').key, 'missing', 'Standard Level doesn’t count');
  assert.equal(read(UCL, 'IB', ['Biology HL', AA, 'Economics HL'], '40').key, 'missing', 'Chemistry itself is required');
  const later = read(UCL, 'IB', ['Chemistry HL', 'History HL', 'Economics HL'], '40', {}, 2028);
  assert.deepEqual([later.key, later.tone], ['gap', 'amber'], 'a 2027 rule never closes 2028');
  assert.match(later.label, /\(2027 entry\)/);
});

test('UCL Pharmacy, IB: Biology, Physics and both Mathematics courses count at Higher Level', () => {
  for (const second of ['Biology HL', 'Physics HL', AA, AI]) {
    const subjects = ['Chemistry HL', second, 'Economics HL'], a = read(UCL, 'IB', subjects, '40', grades(subjects, [6, 6, 5]));
    assert.deepEqual([a.key, a.tone, a.label], ['fits', 'green', 'Subjects and grades fit'], second);
    assert.match(a.explanation, /Meeting the requirements isn’t the same as an offer/);
  }
});

test('UCL Pharmacy, IB: Higher Level scores that are too low, or not known', () => {
  const s = ['Chemistry HL', AI, 'Economics HL'];
  // 7 + 7 + 4 is 18 points, but one is below 5. 6 + 5 + 5 has none below 5, but is 16.
  for (const low of [[7, 7, 4], [6, 5, 5]]) {
    const a = read(UCL, 'IB', s, '40', grades(s, low));
    assert.deepEqual([a.key, a.tone], ['close', 'amber'], low.join());
    assert.match(a.explanation, /17 points across three Higher Level subjects, with none below 5, and your current ones are lower/);
  }
  assert.equal(read(UCL, 'IB', s, '40', grades(s, [7, 5, 5])).key, 'fits', '17 exactly, none below 5');
  // One known grade below 5 is enough to say so. One good grade isn't enough to say yes.
  assert.equal(read(UCL, 'IB', s, '40', { [s[0]]: '4' }).key, 'close');
  for (const some of [{}, { [s[0]]: '7' }]) {
    const a = read(UCL, 'IB', s, '40', some);
    assert.deepEqual([a.key, a.tone, a.label], ['ungraded', 'amber', 'Subjects fit, and so does your total. Higher Level grades to check']);
    assert.match(a.explanation, /Altiora only has your predicted total, so add your current Higher Level grades/);
  }
  // With four Higher Level subjects the best three count, once all are known.
  const four = [...s, 'History HL'];
  assert.equal(read(UCL, 'IB', four, '40', grades(four, [6, 6, 5, 4])).key, 'fits');
  assert.equal(read(UCL, 'IB', s, '35', grades(s, [6, 6, 5])).label, 'Grades below the offer');
});

/* ── NUS Medicine ── */
const NUS = 'sg-medicine-nus';

test('NUS Medicine, IB: forecast and actual results are told apart, and UCAT is never the only answer', () => {
  const a = read(NUS, 'IB', ['Chemistry HL', 'Biology HL', 'Economics HL'], '42');
  assert.match(a.explanation, /If you apply with forecast IB results, NUS asks for supplementary qualifications as well\. If you apply with your actual results, it doesn’t\./);
  assert.match(a.explanation, /Don’t assume UCAT is the only one/);
  assert.doesNotMatch(a.explanation, /need to prepare for an admissions test/);
  assert.equal(a.tone, 'amber');
  // Nothing is planned for: no test is attached to the course, and the row links to the official page.
  assert.deepEqual([course(NUS).admissionTests, a.checks.tests], [[], []]);
  assert.equal(records(NUS).find((/** @type {any} */ r) => r.category === 'admissionsTests')?.sourceUrl, 'https://medicine.nus.edu.sg/prospective-students/nus-medicine-pre-requisites/');
  // It isn't about Singapore A-Level.
  assert.doesNotMatch(read(NUS, 'SG_A_Level', ['H2 Chemistry', 'H2 Biology', 'H2 Mathematics'], {}).explanation, /forecast|UCAT/);
});

test('NUS Medicine: no entry year is claimed, and nothing is confirmed without one', () => {
  for (const cat of ['ib', 'subjectPrerequisites', 'otherQualifications', 'admissionsTests']) assert.equal(records(NUS).find((/** @type {any} */ r) => r.category === cat)?.entryYear, null, cat);
  const no = read(NUS, 'IB', ['Chemistry HL', 'History HL', 'Economics HL'], '42');
  assert.deepEqual([no.key, no.tone, no.confidence.forYear], ['gap', 'amber', null]);
  assert.match(no.explanation, /doesn’t say which entry year/);
  assert.doesNotMatch(no.explanation, /20\d\d entry/);
});

/* ── Glasgow Mechanical Engineering ── */
const GLA = 'uk-engineering-glasgow';

test('Glasgow, A-Level: the BEng and the MEng are compared separately', () => {
  const s = ['Mathematics', 'Physics', 'Economics'], at = (/** @type {string[]} */ ...g) => read(GLA, 'UK_A_Level', s, grades(s, g));
  assert.equal(at('A', 'A', 'A').key, 'fits');
  for (const g of [['A', 'B', 'A'], ['A', 'A', 'B']]) {
    const a = at(...g);
    assert.deepEqual([a.key, a.tone, a.label], ['below', 'amber', 'Looks right for the BEng, below the MEng offer'], g.join());
    assert.match(a.explanation, /below the published MEng offer \(AAA\)\. They meet the BEng offer \(AAB\)\. The BEng \(H300\) and MEng \(H302\) are separate choices/);
  }
  // Both degrees ask for A in Mathematics, so AAB with the B there meets neither.
  const maths = at('B', 'A', 'A');
  assert.doesNotMatch(maths.label, /BEng/);
  assert.match(maths.explanation, /The BEng asks for AAB, with A in Mathematics, which your grades don’t meet either/);
  assert.match(at('A', 'C', 'A').explanation, /don’t meet either/, 'Physics must be A or B for the BEng');
  assert.match(at('B', 'B', 'B').explanation, /don’t meet either/);
  // Product Design stands in for Physics, for both.
  const d = ['Mathematics', 'Product Design', 'Economics'];
  assert.match(read(GLA, 'UK_A_Level', d, grades(d, ['A', 'B', 'A'])).label, /^Looks right for the BEng/);
  // The specialism still comes first when it isn't known.
  const open = ['Mathematics', 'Design and Technology', 'Economics'];
  assert.match(read(GLA, 'UK_A_Level', open, grades(open, ['A', 'A', 'A'])).label, /to confirm/);
});

test('Glasgow, IB: 38 with 6, 6, 6 is the MEng, 36 with 6, 6, 5 is the BEng', () => {
  const s = [AA, 'Physics HL', 'Economics HL'], at = (/** @type {string} */ total, /** @type {any[]} */ g) => read(GLA, 'IB', s, total, g.length ? grades(s, g) : {});
  assert.deepEqual([at('38', [6, 6, 6]).key, at('38', [6, 6, 6]).tone], ['fits', 'green']);
  assert.deepEqual([at('38', []).key, at('38', []).tone], ['ungraded', 'amber'], 'the total alone never confirms 6, 6, 6');
  assert.equal(at('38', [6, 6, 5]).key, 'close');
  assert.match(at('38', [6, 6, 5]).explanation, /The BEng asks for 36 points, which your grades meet/);
  assert.equal(at('36', [6, 5, 6]).label, 'Meets the BEng offer, not the MEng');
  assert.equal(at('36', []).label, 'Total meets the BEng offer, not the MEng');
  assert.match(at('36', [5, 6, 6]).explanation, /your current grades don’t yet: it also asks for 6, 6 and 5 at Higher Level, with at least 6 in Mathematics/);
  assert.match(at('35', []).explanation, /The BEng asks for 36 points, which your total doesn’t meet either/);
});

test('Glasgow, IB: Applications and Interpretation is not the Mathematics it asks for', () => {
  const a = read(GLA, 'IB', [AI, 'Physics HL', 'Economics HL'], '40');
  assert.deepEqual([a.key, a.tone, a.subjects.missing], ['missing', 'red', ['Mathematics: Analysis and Approaches at Higher Level']]);
  assert.match(a.explanation, /You take Mathematics: Applications and Interpretation HL, which isn’t the one it asks for/);
});

test('a card names both of Glasgow’s offers, and never says HKU “asks for” its lower boundary', () => {
  const s = ['Mathematics', 'Physics', 'Economics'], g = read(GLA, 'UK_A_Level', s, grades(s, ['A', 'B', 'A'])), h = read('hk-engineering-hku', 'UK_A_Level', s, grades(s, ['A*', 'A', 'A']));
  assert.deepEqual(A.offerFact(g), { label: 'Asks for', text: 'AAA for the MEng, AAB for the BEng' });
  assert.deepEqual(A.offerFact(read(GLA, 'IB', [AA, 'Physics HL', 'Economics HL'], '36')), { label: 'Asks for', text: '38 points for the MEng, 36 points for the BEng' });
  assert.deepEqual(A.offerFact(h), { label: 'Indicative grades', text: 'A*AA to A*A*A*A, depending on the programme' });
  assert.doesNotMatch(A.describe(h).map((/** @type {any} */ x) => x.text).join(' '), /Asks for/);
  assert.deepEqual(A.offerFact(read(UCL, 'IB', ['Chemistry HL', 'Biology HL', 'Economics HL'], '40')), { label: 'Asks for', text: '36 points' });
});

/* ── HKU Engineering ── */
const HKU = 'hk-engineering-hku';

test('HKU Engineering: a lower boundary is never an offer, and differs between programmes', () => {
  const s = [AA, 'Physics HL', 'Economics HL'];
  for (const [total, tone, says] of /** @type {[string, string, RegExp][]} */ ([['34', 'amber', /some programmes \(34\), but not for Robotics .*\(39\) or the Elite Programme \(40\)/], ['39', 'amber', /some programmes \(34 and 39\), but not for the Elite Programme \(40\)/], ['40', 'green', /every programme \(34 to 40 points\)/]])) {
    const a = read(HKU, 'IB', s, total);
    assert.equal(a.tone, tone, total);
    assert.match(a.explanation, says);
    assert.match(a.explanation, /Reaching it isn’t an offer\. Admission is competitive and considers other factors\./);
    assert.doesNotMatch(`${a.label} ${a.explanation}`, /grades fit|published offer|meets the/);
  }
  assert.equal(read(HKU, 'IB', s, '33').label, 'Total below HKU’s indicative score');
  const al = ['Mathematics', 'Physics', 'Economics'];
  assert.match(read(HKU, 'UK_A_Level', al, grades(al, ['A*', 'A', 'A'])).explanation, /some programmes \(A\*AA\), but not for/);
  assert.ok(!A.isReliable(read(HKU, 'IB', s, '40')), 'never counted among the offers a student meets');
  assert.match(View.entryText(records(HKU).find((/** @type {any} */ r) => r.category === 'ib')), /^Indicative score, not an offer: 34 points for Civil/);
});

test('HKU Engineering: Mathematics and one science, with the level left as a question', () => {
  for (const science of ['Biology HL', 'Chemistry HL', 'Physics HL']) {
    assert.equal(read(HKU, 'IB', [AA, science, 'Economics HL'], '40').key, 'fits', science);
    assert.equal(read(HKU, 'IB', [AI, science, 'Economics HL'], '40').key, 'confirm', 'HKU doesn’t say which maths course counts');
  }
  assert.equal(read(HKU, 'IB', [AA, 'Physics SL', 'Economics HL'], '40').key, 'confirm');
  const no = read(HKU, 'IB', [AA, 'History HL', 'Economics HL'], '40');
  assert.deepEqual([no.key, no.tone, no.subjects.missing], ['missing', 'red', ['one of Biology, Chemistry or Physics']]);
  // Every programme page the record covers says the same thing about subjects.
  for (const cat of ['ib', 'aLevel']) for (const q of /** @type {string[]} */ (/** @type {any} */ (cycle.courses[HKU][cat]).sourceSnippet)) assert.match(q, /Mathematics and one Science subject \(Biology or Chemistry or Physics\) are required$/);
});

test('a saved list never counts a lower boundary as within the student’s grades, or asks again for a total it has', () => {
  const s = [AA, 'Physics HL', 'Economics HL'], item = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, assessment: read(id, 'IB', s, '40') }), hku = item('hk-engineering-hku', 'HKU Engineering');
  const alone = A.reviewList([hku]);
  assert.deepEqual([alone.counts.within, alone.counts.open], [0, 1]);
  assert.doesNotMatch(alone.headline, /offer/);
  assert.match(alone.lines.join(' '), /publishes an indicative level, not an offer/);
  assert.match(A.reviewList([item(GLA, 'Glasgow')]).headline, /predicted total suit this course\. Add your current Higher Level grades/);
  assert.equal(read('hk-engineering-hku', 'IB', s, '34').grades.part, true);
  assert.equal(hku.assessment.grades.part, false);
});

test('the public pages never show a boundary as an offer, or the MEng’s grades as the BEng’s', () => {
  const page = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), figures = (/** @type {string} */ html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const hku = figures(page('universities/university-of-hong-kong.html')), gla = figures(page('universities/university-of-glasgow.html'));
  assert.match(hku, /34 to 40 points \(?indicative, by programme/);
  assert.match(gla, /AAA \(MEng\), AAB \(BEng\)|AAA MEng\. BEng: AAB/);
  assert.match(figures(page('courses/hk-engineering-hku.html')), /Indicative score, not an offer 34 points for Civil/);
});

/* ── Evidence ── */

test('evidence a reviewer supplied is never recorded as read by Altiora', () => {
  const rows = Object.entries(cycle.courses).flatMap(([id, r]) => Object.entries(r).map(([cat, e]) => ({ id, cat, e: /** @type {any} */ (e) }))), kinds = new Set(rows.map(x => evidenceOf(x.e)));
  assert.deepEqual([...kinds].sort(), ['direct', 'inferred', 'relayed', 'reviewed', 'unquoted', 'unresolved']);
  const given = rows.filter(x => x.e.reviewed);
  assert.deepEqual(given.map(x => `${x.id}:${x.cat}`), ['uk-pharmacy-ucl:ib', 'sg-medicine-nus:admissionsTests', 'sg-medicine-nus:subjectPrerequisites', 'sg-medicine-nus:ib']);
  for (const x of given) {
    assert.equal(evidenceOf(x.e), 'reviewed');
    assert.ok(!('sourceSnippet' in x.e));
    const r = records(x.id).find((/** @type {any} */ y) => y.category === x.cat);
    assert.deepEqual(r?.quotes, [], 'a shared copy never carries it as a quote');
    assert.match(View.panelHtml({ records: [/** @type {any} */ (r)], categories: config.categories.filter((/** @type {any} */ c) => c.id === x.cat), cycleLabel: '2027 entry' }), /Read on the official page by an independent reviewer, not by Altiora/);
  }
  assert.ok(rows.filter(x => entryYearOf(x.e) === 'unknown').every(x => x.e.status === 'partial'));
});

test('the validator holds supplied evidence and unknown entry years to their rules', () => {
  const base = { accepted: 'yes', overallScore: 36, sources: [{ url: 'https://www.ucl.ac.uk/x', label: 'x' }], lastVerified: '2026-12-24', note: 'Supplied by a reviewer.' };
  const said = { on: '2026-12-24', said: ['36 points overall'] };
  /** @param {any} e */ const errors = e => { /** @type {any[]} */ const out = []; validateEntry({ ...base, ...e }, 'x', '2026-12-24', out, 'qualification', { snippetsRequiredFrom: '2026-10-19', year: 2027 }); return out.map(o => o.message).join(' | '); };
  assert.equal(errors({ status: 'verified', reviewed: { ...said, entryYear: 2027 } }), '');
  assert.equal(errors({ status: 'partial', reviewed: said, entryYearUnknown: true }), '');
  assert.match(errors({ status: 'verified', reviewed: said }), /only when "reviewed.entryYear"/);
  assert.match(errors({ status: 'verified', reviewed: { ...said, entryYear: 2026 } }), /only when "reviewed.entryYear"/);
  assert.match(errors({ status: 'verified', reviewed: { ...said, entryYear: 2027 }, sourceSnippet: '36 points' }), /not a quote Altiora read/);
  assert.match(errors({ status: 'verified', reviewed: { ...said, entryYear: 2027 }, note: 'Checked.' }), /must say that a reviewer/);
  assert.match(errors({ status: 'verified', sourceSnippet: '36', entryYearUnknown: true }), /can only be partial/);
});
