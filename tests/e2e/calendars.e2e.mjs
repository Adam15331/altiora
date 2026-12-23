// @ts-check
/* End-to-end: the same counselling for students whose school year, exams and
 * applications don't follow the UK calendar. journeys.mjs has the simulation
 * and the rules every visit is checked against. The usual months behind these
 * dates are in docs/calendars.md, with the official page for each. */
import assert from 'node:assert/strict';
import { ANSWER, all, journey, simulate } from './journeys.mjs';

// Each system's own subject names, as the profile saves them.
const SG = ['H2 Mathematics', 'H2 Economics', 'H2 Physics'], HK = ['Mathematics Extended Part Module 2 (M2)', 'Economics', 'Physics'];
const AP = ['AP Calculus BC', 'AP Macroeconomics', 'AP Physics C: Mechanics'], IB = ['Mathematics: Analysis and Approaches HL', 'Economics HL', 'Physics HL'];
const words = (/** @type {any[]} */ v) => v.map(x => `${x.summary} ${x.term} ${JSON.stringify(x.now)} ${x.quiet?.why ?? ''}`).join('\n');
const APPLYING = ['draft', 'reference', 'submit', 'notes'];

/** @type {Array<import('./journeys.mjs').Student & {expect: (visits: any[], end: any) => void}>} */
const STUDENTS = [
  { name: 'Singapore A-Levels, applying at home', from: '2026-08-10', to: '2028-08-25', every: 21, does: 2, profile: { yearGroup: 'JC1', yearsUntilApplication: 1, entryYear: 2028, qualificationSystem: 'SG_A_Level', subjects: SG, predictedGrades: all('B', SG), candidateFields: ['economics'] }, shortlist: ['sg-economics-nus', 'sg-economics-ntu'], outcomes: { 'log-grade': 'B' },
    expect: v => {
      journey(v, [
        ['2027-06-05', '2027-09-30', { phase: 'finals', step: ['exam-plan', 'exam-check'], not: APPLYING }],
        ['2027-10-01', '2027-11-30', { phase: 'finals', next: 'exams', not: APPLYING }],
        ['2027-12-01', '2028-01-31', { phase: 'between', next: 'results', step: ['results-plan'], not: APPLYING }],
        ['2028-02-01', '2028-03-20', { phase: ['apply', 'wait'], step: ['submit'] }],
        ['2028-05-01', '2028-08-25', { step: ['enrol'] }]]);
      assert.ok(v.some(x => x.today < '2028-04-01' && x.questions.includes('results:2028')), 'results are asked about in March, not August');
      assert.doesNotMatch(words(v), /autumn|spring term|summer|UCAS|Clearing|January, so/, 'nothing from the UK calendar');
    } },
  { name: 'Singapore A-Levels, applying to the UK', from: '2027-01-10', to: '2028-08-25', every: 21, does: 2, profile: { yearGroup: 'JC2', yearsUntilApplication: 0, entryYear: 2028, qualificationSystem: 'SG_A_Level', subjects: SG, predictedGrades: all('A', SG), candidateFields: ['economics'] }, shortlist: ['uk-economics-lse'],
    expect: v => {
      journey(v, [
        ['2027-01-10', '2027-05-31', { not: ['draft', 'reference', 'submit'] }],
        ['2027-06-01', '2027-09-30', { step: ['exam-plan'] }],
        ['2027-09-01', '2028-01-31', { phase: ['apply', 'wait'], step: ['reference', 'submit'] }]]);
      assert.ok(v.filter(x => x.today >= '2027-10-01' && x.today <= '2027-11-30').every(x => x.cards.length <= 1), 'one thing at most during final exams');
    } },
  { name: 'Hong Kong DSE, applying at home', from: '2026-12-22', to: '2028-09-25', every: 21, does: 2, profile: { yearGroup: 'Form 5', yearsUntilApplication: 1, entryYear: 2028, qualificationSystem: 'HK_DSE', subjects: HK, predictedGrades: all('5', HK), candidateFields: ['economics'] }, shortlist: ['hk-economics-hku', 'hk-economics-cuhk'],
    expect: v => {
      journey(v, [
        ['2027-10-01', '2028-01-31', { phase: ['apply', 'wait'], step: ['submit', 'exam-plan'], not: ['draft', 'reference'] }],
        ['2028-02-01', '2028-03-31', { phase: 'wait', step: ['exam-check'] }],
        ['2028-04-01', '2028-05-31', { phase: 'results', next: 'exams' }],
        ['2028-06-01', '2028-07-31', { next: 'results', step: ['results-plan'] }]]);
      assert.ok(!v.some(x => x.today < '2028-08-01' && x.questions.some((/** @type {string} */ q) => q.startsWith('heard:'))), 'JUPAS answers after results, so nobody is asked before');
      assert.ok(v.some(x => x.today >= '2028-08-01' && x.questions.some((/** @type {string} */ q) => q.startsWith('heard:'))));
      assert.doesNotMatch(words(v), /autumn|spring term|summer term|UCAS|predict/, 'nothing from the UK calendar');
    } },
  { name: 'APs, applying in the US', from: '2026-12-22', to: '2028-09-25', every: 21, does: 2, profile: { yearGroup: 'Grade 11', yearsUntilApplication: 1, entryYear: 2028, qualificationSystem: 'US_AP', subjects: AP, predictedGrades: all('5', AP), candidateFields: ['economics'] }, shortlist: ['us-economics-stanford', 'us-economics-harvard'], outcomes: { 'log-grade': '5' },
    answers: id => (id.startsWith('heard:us-economics-harvard') ? 'rejected' : ANSWER(id)),
    expect: v => {
      journey(v, [
        ['2027-09-01', '2028-01-31', { phase: ['apply', 'wait'], step: ['draft', 'reference', 'submit'] }],
        ['2028-05-01', '2028-05-31', { phase: 'results' }],
        ['2028-06-01', '2028-07-14', { next: 'results' }]]);
      assert.doesNotMatch(words(v), /autumn|spring term|summer term|UCAS|Clearing|Schools usually predict/, 'nothing from the UK calendar');
      assert.ok(v.some(x => /semester/.test(x.term)));
    } },
  { name: 'IB, applying in Ireland', from: '2026-12-22', to: '2028-10-10', every: 21, does: 2, profile: { yearGroup: 'IB DP Year 1', yearsUntilApplication: 1, entryYear: 2028, qualificationSystem: 'IB', subjects: IB, predictedGrades: '38', candidateFields: ['economics'] }, shortlist: ['ie-economics-trinity'],
    expect: v => {
      journey(v, [
        ['2027-11-01', '2028-02-01', { phase: ['apply', 'wait'], step: ['submit'], not: ['draft', 'reference'] }],
        ['2028-05-01', '2028-05-31', { phase: 'results', next: 'exams' }],
        ['2028-07-01', '2028-07-31', { next: 'results' }]]);
      assert.ok(!v.some(x => x.today < '2028-08-01' && x.questions.some((/** @type {string} */ q) => q.startsWith('heard:'))), 'the CAO answers after results');
    } },
  { name: 'IB, Canada, Singapore and Spain', from: '2027-06-01', to: '2028-09-25', every: 14, does: 2, profile: { yearGroup: 'IB DP Year 1', yearsUntilApplication: 1, entryYear: 2028, yearSetAt: '2027-06-01T08:00:00Z', qualificationSystem: 'IB', subjects: IB, predictedGrades: '40', candidateFields: ['economics'] }, shortlist: ['ca-economics-ubc', 'sg-economics-nus', 'es-economics-ie'],
    answers: id => (id.startsWith('heard:ca') ? 'offer' : id.startsWith('heard:sg') ? 'rejected' : ANSWER(id)),
    expect: v => {
      const asked = (/** @type {string} */ q) => v.find(x => x.questions.includes(q))?.today ?? '', sends = (/** @type {string} */ id) => v.filter(x => x.now.some((/** @type {any} */ c) => c.key === `submit:2028:${id}`)).map(x => x.today);
      assert.ok(sends('ca-economics-ubc').every(d => d <= '2028-02-29') && sends('ca-economics-ubc').length, 'Canada by February');
      assert.ok(sends('sg-economics-nus').every(d => d <= '2028-03-31') && sends('sg-economics-nus').length, 'Singapore by March');
      for (const q of ['applied:CA:2028', 'applied:SG:2028', 'applied:ES:2028']) assert.ok(!asked(q) || asked(q) > ({ CA: '2028-02-29', SG: '2028-03-31', ES: '2028-05-31' })[/** @type {'CA'} */ (q.slice(8, 10))], `${q} waits for that country’s own window`);
    } },
  { name: 'a student who starts a year later', from: '2026-12-22', to: '2028-10-10', every: 21, does: 2, profile: { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham'], outcomes: { 'late-options': 'next-year', submit: day => (day < '2027-02-01' ? '' : 'submitted') }, answers: id => (id === 'applied:UK:2027' ? '' : ANSWER(id)),
    expect: v => {
      const after = v.filter(x => x.entryYear === 2028);
      assert.ok(after.length && after[0].today < '2027-05-01', 'starting moves a year when they say so');
      journey(after, [
        ['2027-05-01', '2027-06-30', { next: 'exams' }],
        ['2027-07-01', '2027-08-14', { step: ['results-plan'] }],
        ['2027-09-01', '2028-01-31', { phase: ['apply', 'wait'], step: ['submit'], not: ['exam-plan', 'term-review', 'agenda', 'meeting'] }],
        ['2028-02-01', '2028-06-30', { not: ['exam-plan', 'exam-check', 'results-check'] }]]);
      assert.ok(v.some(x => x.questions.includes('results:2027')) && !v.some(x => x.questions.includes('results:2028')), 'their exams stay in the year they were');
    } },
];

simulate('counselling on other calendars', STUDENTS);
