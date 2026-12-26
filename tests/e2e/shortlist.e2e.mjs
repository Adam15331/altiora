// @ts-check
/* global document, getComputedStyle, innerHeight, Node */
/* My shortlist: the student's own grades, the ones they are only trying, and what each course asks for. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { few, open, plan } from './site.mjs';

const MPC = ['Mathematics', 'Physics', 'Chemistry'], SAVED = ['uk-engineering-bristol', 'us-cs-mit', 'uk-cs-warwick'], AStarAA = { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' };
const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, subjects: MPC };
const end = async (/** @type {any} */ p) => { assert.deepEqual(p.errors, []); await p.done(); };
const on = (/** @type {any} */ profile, more = {}) => open(plan({ ...Y12, ...profile }, { shortlist: SAVED, ...more }), 'shortlist', { mobile: true });
const pick = (/** @type {any} */ p, /** @type {string} */ act, /** @type {string} */ s, /** @type {string} */ g) => p.locator(`#main select[data-act="${act}"][data-id="${s}"]`).selectOption(g);
const trying = /Trying|only trying|If you were predicted|On your predicted grades|Back to my grades/;

test('Grades added on the shortlist are the student’s own, and are never shown as a scenario', async () => {
  await few([null, { Mathematics: 'A*' }], async predictedGrades => {
    const p = await on({ predictedGrades });
    // The fault: with one grade already saved, the heading said “If you were predicted A*” over controls that said A*AA.
    for (const [s, g] of Object.entries(AStarAA)) { await pick(p, 'my-grade', s, g); assert.doesNotMatch(await p.text(), trying); }
    assert.doesNotMatch(await p.text(), trying); assert.deepEqual((await p.saved()).profile.predictedGrades, AStarAA);
    assert.match(await p.text(), /Asks for A\*AA/); await p.reload(); await p.ready();
    assert.match(await p.text(), /You’re predicted A\*AA/); assert.doesNotMatch(await p.text(), trying); await end(p);
  });
});

test('Grades being tried are named in full beside the real ones, and one press goes back', async () => {
  const p = await on({ predictedGrades: AStarAA }); await p.click('.tryout summary'); await pick(p, 'grade', 'Physics', 'A*');
  assert.match(await p.text(), /Trying A\*A\*A\. Your predicted grades are still A\*AA\./); assert.match(await p.text(), /Asks for A\*A\*A, which you’d meet\s+On your predicted grades: higher than yours/);
  assert.deepEqual((await p.saved()).profile.predictedGrades, AStarAA);
  await p.click('[data-act="reset"]'); assert.match(await p.text(), /You’re predicted A\*AA/); assert.doesNotMatch(await p.text(), trying);
  // Leaving the screen ends it too.
  if (!await p.locator('.tryout[open]').count()) await p.click('.tryout summary');
  await pick(p, 'grade', 'Physics', 'A*');
  await p.at('plan'); await p.at('shortlist'); assert.match(await p.text(), /You’re predicted A\*AA/); assert.doesNotMatch(await p.text(), trying);
  assert.deepEqual((await p.saved()).profile.predictedGrades, AStarAA);
  assert.ok(await p.evaluate(() => Array.from(document.querySelectorAll('.tryout__set select')).every(x => parseFloat(getComputedStyle(x).fontSize) >= 16)), 'a menu under 16px makes an iPhone zoom in'); await end(p);
});

test('The grades come before the courses, and each course says what it requires, what only some applicants meet, and where the application is', async () => {
  const p = await on({ predictedGrades: AStarAA, yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027 }), text = await p.text();
  assert.equal(await p.evaluate(() => { const a = document.querySelector('.tryout'), b = document.querySelector('.rows--list'); return !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && b.getBoundingClientRect().top < innerHeight; }), true);
  assert.match(text, /SAT or ACT required · Interviews some applicants/); assert.match(text, /TMUA required/); assert.match(text, /Not sent yet/);
  assert.match(text, /No fixed grade offer\. Your grades still count/); assert.doesNotMatch(text, /No set grades/);
  assert.match(text, /Bristol Mechanical Engineering: some details of its subject and grade requirements aren’t confirmed/); assert.match(text, /MIT Computer Science & Engineering: we haven’t compared its advice on school subjects with yours/);
  await end(p);
});
