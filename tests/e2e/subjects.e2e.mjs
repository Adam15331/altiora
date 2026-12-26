// @ts-check
/* global document */
/* Subjects and grades on one screen, in every qualification; and what a student is told before going below three A-levels. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { few, open, plan } from './site.mjs';

const end = async (/** @type {any} */ p) => { assert.deepEqual(p.errors, []); await p.done(); };
const act = (/** @type {any} */ p, /** @type {string} */ a, /** @type {string} */ id = '') => p.locator(`#main [data-act="${a}"]${id ? `[data-id="${id}"]` : ''}`);
const seen = (/** @type {any} */ p, /** @type {string} */ v) => p.waitForFunction((/** @type {string} */ x) => document.body.dataset.view === x, v);
const MPC = ['Mathematics', 'Physics', 'Chemistry'], Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, subjects: MPC, predictedGrades: null };
const ADVICE = /You would have only two A-levels\s+Most UK universities expect at least three\. US universities assess your overall academic programme\. Speak to your school before dropping a subject without replacing it\./;

const ALL = /** @type {[string, string[], string, string[]][]} */ ([
  ['UK_A_Level', MPC, 'A*', ['A*', 'A', 'B', 'C', 'D', 'E']],
  ['SG_A_Level', ['H2 Mathematics', 'H2 Physics', 'H2 Chemistry'], 'A', ['A', 'B', 'C', 'D', 'E', 'S', 'U']],
  ['HK_DSE', ['Mathematics Compulsory Part', 'Physics', 'Chemistry'], '5**', ['5**', '5*', '5', '4', '3', '2', '1']],
  ['US_AP', ['AP Calculus BC', 'AP Chemistry', 'AP Biology'], '5', ['5', '4', '3', '2', '1']],
  ['IB', ['Physics HL', 'Chemistry HL', 'Biology HL'], '38', []],
]);
test('all five qualifications: subjects, their grades beside them, and on; or on without any grades', async () => {
  await few(ALL.flatMap(x => [[...x, true], [...x, false]]), async ([system, subjects, grade, scale, graded]) => {
    const p = await open(null, 'check'), menus = act(p, 'my-grade'), at = `${system} ${graded}`;
    await act(p, 'system', system).click(); assert.equal(await menus.count(), 0);
    for (const s of subjects) {
      await act(p, 'subject', s).click();
      if (system !== 'IB') { const m = p.locator(`.graded:has([data-act="subject"][data-id="${s}"]) select`); assert.deepEqual((await m.locator('option').evaluateAll((/** @type {any[]} */ l) => l.map(o => o.value))).slice(1), scale, at); if (graded) await m.selectOption(grade); }
    }
    if (system === 'IB') { assert.equal(await act(p, 'my-points').count(), 1); if (graded) await act(p, 'my-points').selectOption(grade); }
    const button = p.locator('.dock a.btn--main'); assert.equal(await button.innerText(), 'See where my subjects can take me'); assert.equal(await p.locator('#main .btn--main').count(), 1);
    const b = await button.boundingBox(), nav = await p.locator('#bar nav').boundingBox(); assert.ok(b.height >= 44 && b.y + b.height <= nav.y, at);
    const want = !graded ? null : system === 'IB' ? grade : Object.fromEntries(subjects.map(s => [s, grade]));
    const kept = async () => { const f = (await p.saved()).profile; assert.deepEqual(f.subjects, subjects, at); assert.deepEqual(f.predictedGrades, want, at); };
    await kept(); await button.click(); await seen(p, 'answer'); assert.ok((await act(p, 'save').count()) > 0, `${at}: no courses`); await p.reload(); await p.ready(); await kept(); await end(p);
  });
});
test('a subject taken off and put back keeps its grade, and the others keep theirs', async () => {
  const p = await open(plan({ ...Y12, predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'B' } }), 'check');
  await act(p, 'subject', 'Physics').click(); assert.equal(await act(p, 'my-grade').count(), 2); await act(p, 'subject', 'Physics').click();
  assert.equal(await act(p, 'my-grade', 'Physics').inputValue(), 'A'); assert.equal(await act(p, 'my-grade', 'Mathematics').inputValue(), 'A*'); await end(p);
});
test('fewer than three A-levels: said once, above what changes, and a course that asks for nothing more isn’t called unaffected', async () => {
  const p = await open(plan(Y12, { shortlist: ['us-cs-mit', 'uk-engineering-bristol'] }), 'whatif'), box = p.locator('.notice--in');
  assert.equal(await box.count(), 0); await act(p, 'drop', 'Chemistry').click(); assert.match(await p.text(), ADVICE); assert.equal(await box.count(), 1);
  assert.equal(await p.evaluate(() => document.querySelector('.result')?.firstElementChild?.classList.contains('notice--in')), true);
  assert.match(await p.text(), /No change to the subject requirements for MIT Computer Science/); assert.doesNotMatch(await p.text(), /No change for|Many offers need/);
  await act(p, 'drop', 'Physics').click(); assert.match(await box.innerText(), /only one A-level\n/);
  await act(p, 'keep', 'Physics').click(); await act(p, 'add').selectOption('Economics'); assert.equal(await box.count(), 0, 'replaced, so three again');
  await act(p, 'drop', 'Economics').click(); assert.equal(await box.count(), 1); await act(p, 'keep', 'Chemistry').click(); assert.equal(await box.count(), 0);
  assert.deepEqual((await p.saved()).profile.subjects, MPC); await end(p);
});
test('nobody else is told: a list still being built, two subjects changed for two others, four to three, another qualification', async () => {
  const a = await open(plan({ ...Y12, subjects: MPC.slice(0, 2) }), 'check'); assert.doesNotMatch(await a.text(), /You would have/);
  await a.at('whatif'); await act(a, 'add').selectOption('Economics'); await act(a, 'drop', 'Physics').click(); assert.equal(await a.locator('.notice--in').count(), 0); await end(a);
  const b = await open(plan({ ...Y12, subjects: [...MPC, 'Economics'] }), 'whatif'); await act(b, 'drop', 'Economics').click(); assert.equal(await b.locator('.notice--in').count(), 0); await end(b);
  const c = await open(plan({ ...Y12, qualificationSystem: 'US_AP', subjects: ['AP Calculus BC', 'AP Chemistry', 'AP Biology'] }), 'whatif'); await act(c, 'drop', 'AP Biology').click(); assert.equal(await c.locator('.notice--in').count(), 0); await end(c);
});
