// @ts-check
/* global document, AltioraState */
/* My plan at each stage of school: what it puts first for someone in Year 10, 11, 12 or 13, or with no starting year, and that nothing which matters is
 * hidden behind a quiet week. Then the words a student meets for the first time: test initials, HL and SL. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, plan, visit } from './site.mjs';

const BCP = ['Biology', 'Chemistry', 'Psychology'], MEG = ['Mathematics', 'Economics', 'Geography'], none = { qualificationSystem: null, subjects: [], predictedGrades: null };
const year = (/** @type {number} */ n) => ({ yearGroup: `Year ${n}`, yearsUntilApplication: 13 - n, entryYear: 2040 - n }), noYear = { yearGroup: null, yearsUntilApplication: null, entryYear: null };
const grades = (/** @type {string[]} */ l, /** @type {string[]} */ m) => Object.fromEntries(l.map((s, i) => [s, m[i]]));
const main = (/** @type {any} */ p) => p.evaluate(() => { const h = document.querySelector('#main h1:not(.vh), #main .focus h2'), b = document.querySelector('#main .btn--main, #main .btn--lime'); return { title: h?.textContent, first: b?.textContent, mains: document.querySelectorAll('#main .btn--main, #main .btn--lime').length }; });

/** @type {[string, any, string[], string, string][]} */ const FIRST = [
  ['Year 10, nothing chosen', { ...none, ...year(10) }, [], 'What could you study?', 'Explore my interests'],
  ['Year 10, interests picked: carries on from them', { ...none, ...year(10), likes: ['he'] }, [], 'Look through your ideas', 'See my ideas'],
  ['Year 10, a field saved', { ...none, ...year(10), candidateFields: ['mechanical'] }, [], 'What would you study in mechanical engineering?', 'See mechanical engineering'],
  ['Year 11, nothing chosen', { ...none, ...year(11) }, [], 'Choosing your subjects?', 'Explore my interests'],
  ['Year 11, subjects and a field', { ...year(11), subjects: BCP, predictedGrades: null, candidateFields: ['medicine'] }, [], 'Which subjects do you need for medicine?', 'Compare subjects'],
  ['Year 11, a field Altiora has no courses for', { ...year(11), subjects: BCP, predictedGrades: null, candidateFields: ['dentistry'] }, [], 'Which subjects do you need for dentistry?', 'See dentistry'],
  ['Year 11, subjects only', { ...year(11), subjects: MEG, predictedGrades: null }, [], 'Where could your subjects lead?', 'See where my subjects can take me'],
  ['Year 11, a saved course needs subjects they don’t take', { ...year(11), subjects: BCP, predictedGrades: null }, ['uk-engineering-cambridge'], 'Cambridge Engineering may require Mathematics and Physics', 'Compare subjects'],
  ['Year 12, moderate grades, nothing saved', { ...year(12), subjects: MEG, predictedGrades: grades(MEG, ['B', 'C', 'C']) }, [], 'Find a course you like', 'See where my subjects can take me'],
  ['Year 12, every saved course asks for more', { ...year(12), subjects: MEG, predictedGrades: grades(MEG, ['B', 'B', 'B']) }, ['uk-economics-lse', 'uk-economics-leeds'], 'Every course you’ve saved asks for more than BBB', 'See closer courses'],
  ['Year 12, one subject short', { ...year(12), subjects: MEG, predictedGrades: grades(MEG, ['A*', 'A*', 'A*']) }, ['uk-engineering-cambridge'], 'Cambridge Engineering may require Physics', 'Compare adding Physics'],
  ['Year 13, applying late', { subjects: MEG, predictedGrades: grades(MEG, ['A', 'B', 'B']) }, [], 'Find courses to apply for', 'See where my subjects can take me'],
  ['Year 13, a test to settle comes before everything', { subjects: MEG, predictedGrades: grades(MEG, ['A*', 'A*', 'A*']) }, ['uk-engineering-cambridge', 'uk-economics-leeds'], 'Did you sit the ESAT?', 'Yes'],
  ['Unsure when, with a saved course', { subjects: MEG, ...noYear, entryUnsure: true }, ['uk-economics-leeds'], 'What does Leeds Economics require?', 'See course'],
  ['Unsure when, with a field', { ...none, ...noYear, entryUnsure: true, candidateFields: ['music'] }, [], 'What would you study in music?', 'See music'],
];
test('each stage of school starts from what matters then, with one main button', async () => {
  for (const [who, profile, shortlist, title, first] of FIRST) { const p = await open(plan(profile, { shortlist }), 'plan'); assert.deepEqual(await main(p), { title, first, mains: 1 }, who); await p.done(); }
});
test('a subject they lack is never hidden behind “No deadlines this week”, and the button compares it', async () => {
  const p = await open(plan({ ...year(12), subjects: MEG, predictedGrades: grades(MEG, ['A*', 'A*', 'A*']) }, { shortlist: ['uk-engineering-cambridge'] }), 'plan');
  assert.doesNotMatch(await p.text(), /No deadlines this week|Nothing to do this week/);
  await p.click('#main [data-act="try-add"]'); await p.waitForFunction(() => document.body.dataset.view === 'whatif');
  assert.match(await p.text(), /What changes if you add Physics\?/); assert.deepEqual(await p.evaluate(() => AltioraState.getProfile().subjects), MEG);
  await p.done();
});
test('once that course is sent or dropped, it is not raised again', async () => {
  for (const status of ['submitted', 'not-applying']) { const p = await open(plan({ subjects: MEG, predictedGrades: grades(MEG, ['A*', 'A*', 'A*']) }, { shortlist: ['uk-engineering-cambridge'], journey: { applications: { 'uk-engineering-cambridge': { status } }, answers: {} } }), 'plan'); assert.doesNotMatch(await p.text(), /may require Physics/, status); await p.done(); }
});
test('the starting year is asked once: “Not sure” becomes a link, and guidance stays', async () => {
  const p = await open(plan({ subjects: MEG, predictedGrades: null, ...noYear }), 'plan'), s = '#main select[data-act="entry"]';
  assert.equal(await p.locator(s).count(), 1); await p.locator(s).selectOption('unsure');
  for (const at of ['plan', 'answer', 'plan']) { await p.at(at); assert.equal(await p.locator(s).count(), 0, at); }
  assert.match(await p.text(), /See where my subjects can take me/); await p.locator('#main a', { hasText: 'Choose a starting year' }).click(); await p.waitForFunction(() => document.body.dataset.view === 'profile');
  assert.equal(await p.locator(s).inputValue(), 'unsure'); await p.locator(s).selectOption('2028'); await p.at('plan'); assert.match(await p.text(), /starting university in 2028[\s\S]*Send your applications/);
  await p.done();
});
test('the years on offer can still be started, and say which school year each follows', async () => {
  const list = async (/** @type {any} */ profile) => { const p = await open(plan(profile), 'profile'), l = await p.locator('#main select[data-act="entry"] option').allTextContents(); await p.done(); return l; };
  assert.deepEqual((await list({ subjects: MEG })).slice(1, 3), ['2027 (Year 13 now)', '2028 (Year 12 now)']);
  assert.equal((await list({ qualificationSystem: 'US_AP', subjects: ['AP Biology', 'AP Chemistry'], predictedGrades: null }))[1], '2027 (Grade 12 now)');
  assert.ok((await list({ subjects: MEG, entryYear: 2026 })).includes('2026'), 'a year already saved is kept');
});
test('test initials are spelled out where a student acts on them', async () => {
  const p = await open(plan({ ...year(12) }, { shortlist: ['uk-engineering-cambridge', 'uk-maths-durham'] }), 'plan'); assert.match(await p.text(), /ESAT stands for Engineering and Science Admissions Test\./);
  await p.at('course-uk-engineering-cambridge'); assert.match(await p.text(), /ESAT\s+Engineering and Science Admissions Test\./);
  await p.at('course-uk-maths-durham'); assert.match(await p.text(), /TMUA: Test of Mathematics for University Admission\. STEP: Sixth Term Examination Paper\./); await p.done();
});
test('the subject question is the same before and after everything loads, and explains HL, SL, AA and AI', async () => {
  const p = await visit(); await p.go('/app.html#check'); const h = () => p.locator('#main h1').innerText();
  assert.equal(await h(), 'Which subjects are you taking or considering?'); await p.click('[data-act="system"][data-id="IB"]'); assert.equal(await h(), 'Which subjects are you taking or considering?');
  await p.locator('#main summary', { hasText: 'What do HL' }).click(); assert.match(await p.text(), /HL is Higher Level and SL is Standard Level[\s\S]*AA \(Analysis and Approaches\)[\s\S]*AI \(Applications and Interpretation\)/); await p.done();
});
