// @ts-check
// HKU publishes an "Expected Lower Boundary for Admissions" for each programme (2027 entry, read 24 December 2026).
// It is an indication, not an offer: being below it is never "not eligible", and reaching it never "meets the offer".
// The subjects HKU requires are separate, and still say clearly when one is missing.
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
/** @type {any} */ const Records = require('../requirement-records.js');
/** @type {any} */ const Roadmap = require('../roadmap.js');
const config = loadConfig(), cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
/** @type {any} */ const MAP = vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'data/qualificationMappings.js'), 'utf8')};qualificationMappings`);
const course = (/** @type {string} */ id) => courses.find(c => c.id === id), records = (/** @type {string} */ id) => Records.recordsFor({ config, cycle, course: course(id) });

/** @param {string} id @param {string} system @param {string[]} subjects @param {string | string[]} grade @param {any} [current] */
function read(id, system, subjects, grade, current = {}) {
  const codeOf = MAP[system].subjects, codes = subjects.map(s => codeOf[s]);
  assert.ok(codes.every(Boolean), subjects.join());
  const predictedGrades = system === 'IB' ? grade : Object.fromEntries(subjects.map((s, i) => [s, Array.isArray(grade) ? grade[i] : grade]));
  const profile = { qualificationSystem: system, subjects, predictedGrades, currentGrades: current, testPlans: [] };
  const result = TC.compareTarget({ profile, target: course(id), records: records(id), studentCodes: codes, studentHLCodes: system === 'IB' ? subjects.filter(s => / HL$/.test(s)).map(s => codeOf[s]) : [], codeOf });
  return A.assess({ course: course(id), records: records(id), interview: null, codes, entryYear: 2027, hasSubjects: true, result });
}
const AA = 'Mathematics: Analysis and Approaches HL', AI = 'Mathematics: Applications and Interpretation HL', AASL = 'Mathematics: Analysis and Approaches SL', ENG = 'English A: Literature HL';

// id: [IB points, A-Level grades, IB subjects that fit, A-Level subjects that fit]
/** @type {Record<string, [number, string, string[], string[]]>} */
const SEVEN = {
  'hk-cs-hku': [38, 'A*A*A', [AA, 'Physics HL', 'History HL'], ['Mathematics', 'Physics', 'History']],
  'hk-business-hku': [38, 'A*A*A*', [AA, ENG, 'History HL'], ['Mathematics', 'History', 'Economics']],
  'hk-economics-hku': [38, 'A*A*A*', [AA, ENG, 'History HL'], ['Mathematics', 'History', 'Economics']],
  'hk-law-hku': [40, 'A*A*A*', ['History HL', 'Geography HL', 'Economics HL'], ['History', 'Geography', 'Economics']],
  'hk-pharmacy-hku': [39, 'A*A*A*', ['Chemistry HL', 'Biology HL', 'Economics HL'], ['Chemistry', 'Biology', 'Economics']],
  'hk-psychology-hku': [38, 'A*A*A', ['History HL', 'Geography HL', 'Economics HL'], ['History', 'Geography', 'Economics']],
  'hk-architecture-hku': [34, 'A*AA', ['History HL', 'Geography HL', 'Economics HL'], ['History', 'Geography', 'Economics']],
};
const FORMAL = /published offer|grades fit|meets? the|not eligible|ineligible|asks for \d+ (?:IB )?points(?! across)|the offer/i;
const say = (/** @type {any} */ a) => `${a.label} ${a.explanation} ${A.describe(a).map((/** @type {any} */ x) => x.text).join(' ')}`;

test('each course holds HKU’s 2027 figures, marked as indicative, with HKU’s own words beside them', () => {
  for (const [id, [points, letters]] of Object.entries(SEVEN)) {
    const { ib, aLevel } = /** @type {any} */ (cycle.courses[id]), g = course(id).grades;
    assert.deepEqual([ib.overallScore, aLevel.typicalOffer, g.ib, g.aLevels], [points, letters, points, letters], id);
    assert.deepEqual([ib.boundary, aLevel.boundary], [{ by: 'HKU', levels: [{ need: points }] }, { by: 'HKU', levels: [{ need: letters }] }], id);
    assert.ok([ib.sourceSnippet].flat().some(q => q.includes(`Expected Lower Boundary for Admissions ${points}`)), id);
    const letter = letters.match(/A\*?/g) ?? [], stars = letter.filter(x => x === 'A*').length, short = `${stars}A*${stars < 3 ? `${3 - stars}A` : ''}`;
    assert.ok([aLevel.sourceSnippet].flat().some(q => q.includes(`Expected Lower Boundary for Admissions ${short} (`)), `${id} ${short}`);
  }
});

test('below, at and above the indicative level: never ineligible, never a formal offer', () => {
  for (const [id, [points, letters, ib, al]] of Object.entries(SEVEN)) {
    const below = read(id, 'IB', ib, String(points - 2));
    assert.deepEqual([below.key, below.tone], ['below', 'amber'], id);
    assert.match(below.label, /^Total below HKU’s indicative score/, id);
    assert.ok(below.explanation.includes(`HKU’s indicative score is ${points} IB points. Your predicted score is ${points - 2}. Admission is competitive and considers other factors.`), below.explanation);
    const need = letters.match(/A\*?/g) ?? [], low = read(id, 'UK_A_Level', al, 'A'), at = read(id, 'UK_A_Level', al, need);
    assert.deepEqual([low.key, low.tone], ['below', 'amber'], id);
    assert.ok(low.explanation.includes(`HKU’s indicative grades are ${letters}. Your predicted grades are AAA. Admission is competitive and considers other factors.`), low.explanation);
    for (const a of [read(id, 'IB', ib, String(points)), read(id, 'IB', ib, '45'), at]) {
      assert.equal(a.grades.state, 'meets', id);
      assert.match(a.explanation, /Reaching (it|them) isn’t an offer\. Admission is competitive and considers other factors\./, id);
      assert.ok(!A.isReliable(a), `${id}: never counted among the offers a student meets`);
      assert.doesNotMatch(say(a), FORMAL, id);
    }
    assert.doesNotMatch(say(below) + say(low), FORMAL, id);
  }
});

test('Computer Science: Mathematics and a second subject, whichever qualification', () => {
  const id = 'hk-cs-hku';
  for (const maths of [AA, AI]) assert.equal(read(id, 'IB', [maths, 'Economics HL', 'History HL'], '40').key, 'fits', `${maths}: HKU accepts both`);
  const none = read(id, 'IB', [AA, 'History HL', 'Geography HL'], '45');
  assert.deepEqual([none.key, none.tone, none.subjects.missing], ['missing', 'red', ['one of Biology, Chemistry, Physics, Economics or Computer Science']]);
  assert.equal(read(id, 'IB', ['Physics HL', 'History HL', 'Economics HL'], '45').key, 'missing');
  // Standard Level counts only at a stated grade, which a predicted total can't show: a question, not a refusal.
  for (const s of [[AASL, 'Physics HL', 'History HL'], [AA, 'Physics SL', 'History HL']]) {
    const a = read(id, 'IB', s, '45');
    assert.deepEqual([a.key, a.tone], ['confirm', 'amber'], s.join());
    assert.match(a.explanation, /at Standard Level only with grade [67]/);
  }
  assert.equal(read(id, 'UK_A_Level', ['Mathematics', 'History', 'Geography'], 'A*').key, 'missing');
  const low = read(id, 'UK_A_Level', ['Mathematics', 'Physics', 'History', 'Geography'], ['B', 'A*', 'A*', 'A*']);
  assert.deepEqual([low.key, low.label], ['below', 'One grade below what it asks for'], 'A in Mathematics is required, not indicative');
  assert.match(low.explanation, /It also asks for A in Mathematics, and you’re predicted B/);
  assert.equal(read(id, 'HK_DSE', ['Mathematics Compulsory Part', 'Chinese History', 'Geography'], '5').key, 'missing');
  assert.equal(read(id, 'HK_DSE', ['Mathematics Compulsory Part', 'Combined Science', 'Geography'], '5').key, 'confirm');
  assert.equal(read(id, 'SG_A_Level', ['H1 Mathematics', 'H2 Physics', 'H2 History'], 'A').key, 'confirm');
  assert.deepEqual(read(id, 'US_AP', ['AP Calculus AB', 'AP Biology', 'AP Chemistry'], '5').subjects.missing, ['AP Calculus BC']);
});

test('Business and Economics: Mathematics, and English for the IB', () => {
  for (const id of ['hk-business-hku', 'hk-economics-hku']) {
    assert.deepEqual(read(id, 'IB', ['History HL', ENG, 'Economics HL'], '45').subjects.missing, ['Mathematics'], id);
    assert.equal(read(id, 'IB', [AASL, ENG, 'Economics HL'], '45').key, 'confirm', id);
    // English B isn't a subject a student can pick in Altiora, and "Language A" may be another language.
    for (const s of [[AA, 'History HL', 'Economics HL'], [AA, 'Language A: Literature HL', 'Economics HL']]) {
      const a = read(id, 'IB', s, '45');
      assert.deepEqual([a.key, a.tone], ['confirm', 'amber'], `${id} ${s}`);
      assert.match(a.explanation, /English B at grade 6|grade 5 in English A, or grade 6 in English B/);
    }
    assert.equal(read(id, 'UK_A_Level', ['History', 'Geography', 'Economics'], 'A*').key, 'missing', id);
    // AP: Calculus, Economics or Statistics, so Mathematics itself isn't required.
    assert.notEqual(read(id, 'US_AP', ['AP Macroeconomics', 'AP Biology', 'AP Chemistry'], '5').subjects.state, 'missing', id);
    assert.equal(read(id, 'US_AP', ['AP Biology', 'AP Chemistry', 'AP Physics 1'], '5').key, 'missing', id);
  }
});

test('Law, Psychology and Architectural Studies require no subject, so English is never missing', () => {
  for (const id of ['hk-law-hku', 'hk-psychology-hku', 'hk-architecture-hku']) for (const [system, s] of /** @type {[string, string[]][]} */ ([['IB', ['Biology HL', 'Chemistry HL', 'Geography HL']], ['UK_A_Level', ['Biology', 'Chemistry', 'Geography']], ['SG_A_Level', ['H2 Biology', 'H2 Chemistry', 'H2 Geography']], ['HK_DSE', ['Biology', 'Chemistry', 'Geography']], ['US_AP', ['AP Biology', 'AP Chemistry', 'AP Physics 1']]])) {
    const a = read(id, system, s, system === 'IB' ? '45' : system === 'HK_DSE' || system === 'US_AP' ? '5' : 'A');
    assert.equal(a.subjects.state, 'none-listed', `${id} ${system}`);
    assert.doesNotMatch(a.explanation, /requires|prefers/, `${id} ${system}`);
  }
  // Law also sets Higher Level grades. A predicted total can't show them, so it is never green without them.
  const s = ['History HL', 'Geography HL', 'Economics HL'], hl = (/** @type {number[]} */ g) => Object.fromEntries(s.map((x, i) => [x, String(g[i])]));
  assert.equal(read('hk-law-hku', 'IB', s, '42').tone, 'amber');
  assert.equal(read('hk-law-hku', 'IB', s, '42', hl([7, 6, 6])).key, 'fits');
  for (const g of [[7, 7, 5], [6, 6, 6]]) assert.equal(read('hk-law-hku', 'IB', s, '42', hl(g)).key, 'close', g.join());
});

test('Pharmacy: Chemistry, at Higher Level for the IB, and Cantonese is always said', () => {
  const id = 'hk-pharmacy-hku';
  assert.deepEqual(read(id, 'IB', ['Chemistry SL', 'Biology HL', 'Economics HL'], '45').subjects.missing, ['Chemistry at Higher Level']);
  for (const [system, s] of /** @type {[string, string[]][]} */ ([['UK_A_Level', ['Biology', 'Physics', 'Economics']], ['HK_DSE', ['Biology', 'Physics', 'Economics']], ['SG_A_Level', ['H2 Biology', 'H2 Physics', 'H2 Economics']], ['US_AP', ['AP Biology', 'AP Physics 1', 'AP Calculus BC']]])) assert.equal(read(id, system, s, /DSE|AP/.test(system) ? '5' : 'A').tone, 'red', system);
  const a = read(id, 'IB', ['Chemistry HL', 'Biology HL', 'Economics HL'], '45');
  assert.deepEqual([a.key, a.tone], ['confirm', 'amber']);
  assert.match(a.explanation, /A good working knowledge of Cantonese/);
});

test('the SAT is one of two routes at HKU, so it is never planned as required', () => {
  for (const id of Object.keys(SEVEN)) assert.equal(Roadmap.needsSat(records(id)), false, id);
});

test('a saved list of these courses never says a university asks for the indicative level, or that it is an offer', () => {
  const s = [AA, ENG, 'Physics HL'], list = (/** @type {string} */ total) => A.reviewList(['hk-cs-hku', 'hk-business-hku'].map(id => ({ id, name: id, assessment: read(id, 'IB', s, total) })));
  const high = list('40'), low = list('30');
  assert.deepEqual([high.kind, high.counts.within], ['indicative', 0]);
  assert.match(high.headline, /reach the indicative level/);
  assert.match(low.headline, /looks for grades well above/);
  assert.match(low.lines.join(' '), /publishes an indicative level, not an offer\. Admission considers other factors too/);
});

test('public pages and descriptions call the figure indicative', () => {
  for (const [id, [points, letters]] of Object.entries(SEVEN)) {
    const html = fs.readFileSync(path.join(ROOT, `courses/${id}.html`), 'utf8'), text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(text.includes(`Indicative score, not an offer ${points} points`), id);
    assert.ok(text.includes(`Indicative grades, not an offer ${letters}`), id);
    assert.doesNotMatch(text, /Typical offer[^.]{0,20}(A\*|3\d points|40 points)/, id);
    assert.match(html, new RegExp(`<meta name="description" content="[^"]*${points} points \\(indicative\\)`), id);
  }
});

test('a boundary with one level names no programme, and several levels must', () => {
  const errors = (/** @type {any} */ boundary) => { /** @type {any[]} */ const out = []; validateEntry({ .../** @type {any} */ (cycle.courses['hk-psychology-hku'].ib), boundary }, 'x › ib', '2026-12-24', out, 'qualification', { snippetsRequiredFrom: '2026-10-19', year: 2027 }); return out.filter(x => /boundary/.test(x.message)).length; };
  assert.equal(errors({ by: 'HKU', levels: [{ need: 38 }] }), 0);
  assert.ok(errors({ by: 'HKU', levels: [{ need: 38, for: 'Psychology' }] }));
  assert.ok(errors({ by: 'HKU', levels: [] }));
  assert.ok(errors({ by: 'HKU', levels: [{ need: 38 }, { need: 40 }] }));
});
