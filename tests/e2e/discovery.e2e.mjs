// @ts-check
/* global AltioraState, AltioraGuide, switchMode, document, innerHeight, innerWidth, getComputedStyle, scrollTo -- used only inside page.evaluate (run in the browser) */
// End-to-end: Explore, comparing subjects, trying grades, finding, saving and comparing courses, and the
// buttons that open those tools. A button opens the tool itself, asks only for what is missing, never
// marks a step done by opening it, and never changes the saved profile without a yes.
// Run: npm run test:e2e
import test from 'node:test';
import assert from 'node:assert/strict';
import { MATHS, all, visit } from './journeys.mjs';
import { details, findCourse, go } from './nav.mjs';

const IMPERIAL = 'uk-electrical-imperial', CAMBRIDGE = 'uk-engineering-cambridge', POLYU = 'hk-engineering-polyu';
const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-01T00:00:00Z', entryYear: 2028, candidateFields: ['engineering'], predictedGrades: all('B') };
const Y10 = { yearGroup: 'Year 10 or below', yearsUntilApplication: 3, yearSetAt: '2026-12-01T00:00:00Z', entryYear: 2030, subjects: [] };
const items = (/** @type {any} */ p) => p.evaluate(() => AltioraState.getPlanItems());
const profile = (/** @type {any} */ p) => p.evaluate(() => AltioraState.getProfile());
const text = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();

test('Home’s button opens the comparison of subjects itself: no page of instructions, a result at once, nothing saved', async () => {
  const { p, close } = await visit({ ...Y10, candidateFields: ['cs'], visitReason: 'subjects' });
  await p.locator('#panel-home [data-main]').click();
  await p.locator('#panel-plan:not(.hidden)').waitFor();
  assert.equal(await p.locator('#panel-task:not(.hidden)').count(), 0);
  // Two starting combinations, how many courses each keeps, and the trade-off between them.
  for (const i of [0, 1]) assert.match(await text(p.locator(`[data-combo-result="${i}"]`)), /\d+ of 66 look right \d+ to check \d+ missing a subject/);
  for (const list of ['fits', 'uncertain', 'missing']) assert.equal(await p.locator(`#panel-plan [data-${list}]`).count(), 1, list);
  assert.deepEqual((await profile(p)).subjects, []);
  // The step is started, not finished. The button below the result finishes it.
  const step = (await items(p)).find((/** @type {any} */ i) => i.type === 'subjects');
  assert.deepEqual([step.started, step.done], [true, false]);
  assert.equal(await p.locator('#stepBar [data-g="step-done"]').count(), 0);
  await p.locator('#panel-plan [data-step-end] [data-g="step-done"]').click();
  assert.equal((await items(p)).find((/** @type {any} */ i) => i.id === step.id).done, true);
  await close();
});

test('comparing subjects: trying is not choosing, and the saved subjects change only after a yes', async () => {
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL] });
  await go(p, 'explore', 'plan');
  assert.match(await text(p.locator('[data-combo="0"]')), /^Your subjects/i, 'their own subjects are where it starts');
  const other = p.locator('[data-combo="1"]');
  while (await other.locator('[data-g="cs-drop"]').count()) await other.locator('[data-g="cs-drop"]').first().click();
  for (const s of ['Mathematics', 'Physics', 'Economics']) await other.locator('[data-combo-add]').selectOption(s);
  assert.deepEqual((await profile(p)).subjects, MATHS, 'trying saves nothing');
  await p.locator('[data-g="cs-use"][data-id="1"]').click();
  assert.match(await text(p.locator('.alt-confirm')), /Change your saved subjects to Mathematics, Physics and Economics\? They’re Mathematics, Further Mathematics and Physics now/);
  await p.locator('[data-g="cs-no"]').click();
  assert.deepEqual((await profile(p)).subjects, MATHS);
  await p.locator('[data-g="cs-use"][data-id="1"]').click();
  await p.locator('[data-g="cs-yes"]').click();
  assert.deepEqual([...(await profile(p)).subjects].sort(), ['Economics', 'Mathematics', 'Physics']);
  assert.deepEqual((await profile(p)).predictedGrades, { Mathematics: 'B', Physics: 'B' }, 'grades stay for the subjects kept');
  await close();
});

test('a student who doesn’t know their qualification yet is asked for it only where it is needed, then carries on there', async () => {
  const { p, close } = await visit({ ...Y10, qualificationSystem: null, candidateFields: ['engineering'] });
  await p.locator('#panel-home:not(.hidden) [data-main]').waitFor();
  assert.equal(await p.locator('#systemSelect:not(.hidden)').count(), 0, 'not asked again on every visit');
  for (const mode of ['strengths', 'plan', 'check', 'shortlist', 'compare', 'timeline', 'progress', 'profile']) {
    await p.evaluate((/** @type {string} */ m) => switchMode(m), mode);
    assert.doesNotMatch(await p.locator(`#panel-${mode}`).innerText(), /undefined|null|NaN/, mode);
  }
  await p.evaluate(() => switchMode('whatif'));
  assert.match(await p.locator('#panel-whatif').innerText(), /Which qualification are you taking\?/);
  await p.locator('#panel-whatif [data-g="system"]').click();
  await p.locator('#systemSelect .alt-choice', { hasText: 'UK A-Levels' }).click();
  await p.locator('#panel-whatif:not(.hidden)').waitFor();
  assert.equal((await profile(p)).qualificationSystem, 'UK_A_Level');
  await close();
  // With no year either, the plan has nothing to stand on: that is still asked first.
  const none = await visit({ ...Y10, qualificationSystem: null, yearGroup: null, yearsUntilApplication: null, yearSetAt: null, entryYear: null });
  await none.p.locator('#systemSelect:not(.hidden)').waitFor();
  assert.equal(await none.p.locator('#systemSelect .alt-choice', { hasText: 'Not sure yet' }).count(), 1);
  await none.close();
});

test('finding a course: their field first, nearest grades first, fit and checking kept apart, and the way back keeps the search', async () => {
  const { p, close } = await visit({ ...Y12, visitReason: 'courses' });
  await go(p, 'universities');
  const search = await p.locator('#resultSearchInput').boundingBox();
  assert.ok(search.y + search.height < 400, 'the search is at the top');
  assert.equal(await p.locator('#fieldFilter').inputValue(), 'engineering');
  assert.match(await text(p.locator('#resultSummary')), /^\d+ engineering courses\. Your subjects look right for \d+\. Your grades look right for \d+ of the \d+ Altiora can compare\.$/);
  const row = p.locator(`#panel-check [data-course="${POLYU}"]`);
  assert.match(await text(row), /Asks for BBB You BBB Subjects You have them/);
  // How far it was checked is its own line, and never in a colour that means a fit.
  assert.match(await text(row.locator('[data-proof]')), /for 2027 entry\. 2028 isn’t checked yet/);
  const colour = (/** @type {any} */ l) => l.evaluate((/** @type {Element} */ e) => getComputedStyle(e).color);
  assert.equal(await colour(row.locator('[data-proof]')), await colour(row.locator('dt').first()));
  assert.doesNotMatch(await p.locator('#panel-check').innerText(), /\bchance|likelihood|probab|strong match|%/i);
  await p.fill('#resultSearchInput', 'cambridge');
  await p.selectOption('#countryFilter', 'UK');
  await p.locator(`[data-course="${CAMBRIDGE}"] [data-g="save"]`).click();
  await go(p, 'home'); await go(p, 'universities');
  assert.deepEqual([await p.inputValue('#resultSearchInput'), await p.inputValue('#countryFilter')], ['cambridge', 'UK']);
  await p.click('#panel-check [data-g="uni-reset"]');
  assert.equal(await p.locator('#panel-check [data-g="uni-reset"]').count(), 0);
  // Every course can be read without a filter, and each is listed once.
  await p.fill('#resultSearchInput', '');
  while (await p.locator('#panel-check [data-g="uni-more"]').count()) await p.locator('#panel-check [data-g="uni-more"]').first().click();
  const shown = await p.locator('#panel-check .alt-course h3').allInnerTexts();
  assert.deepEqual([shown.length, new Set(shown).size], [327, 327]);
  await close();
});

test('saved courses are listed once, and comparing them starts with what is different', async () => {
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL, CAMBRIDGE] });
  await go(p, 'universities', 'shortlist');
  assert.equal(await p.locator(`#panel-shortlist [data-course="${IMPERIAL}"]`).count(), 1);
  assert.equal(await p.locator('#panel-shortlist [data-main]').count() <= 1, true);
  await p.locator('#panel-shortlist [data-g="compare-saved"]').click();
  const panel = p.locator('#panel-compare:not(.hidden)');
  await panel.waitFor();
  assert.equal(await panel.locator('[data-compare]').count(), 2);
  assert.match(await text(panel.locator('[data-differences]')), /Has an interview/);
  assert.match(await text(panel.locator('[data-fact="Published grades"]')), /A\*A\*A, with A\* in Mathematics and A in Physics .*A\*A\*A/);
  // What is the same is said once, for both.
  assert.match(await text(panel.locator('[data-alike]')), /The same for both .*Admissions test ESAT.*Entry year and checks Partly verified for 2027 entry/);
  assert.equal(await panel.locator('[data-fact="Admissions test"]').count(), 0);
  assert.equal(await panel.locator('table').count(), 0, 'no table to scroll sideways on a phone');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.match(await text(panel.locator('[data-nearer]')), /Grades nearer yours: .* asks for BBB/);
  await panel.locator('[data-g="pick-near"]').click();
  assert.equal(await panel.locator('[data-compare]').count(), 3);
  await p.setViewportSize({ width: 1280, height: 800 });
  await panel.locator('table').waitFor();
  assert.equal(await panel.locator('thead [data-compare]').count(), 3);
  await close();
});

test('requirements are one press away, with their sources, and Remove can’t be missed', async () => {
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL] });
  await go(p, 'universities', 'check');
  const row = await findCourse(p, CAMBRIDGE, 'cambridge engineering');
  const open = await details(row);
  assert.ok(await open.locator('a[data-source-link]').count() >= 1);
  assert.match(await text(open), /Entry requirements 2027 entry/);
  await go(p, 'universities', 'shortlist');
  await p.getByRole('button', { name: /^Remove: / }).click();
  assert.deepEqual(await p.evaluate(() => AltioraState.getShortlist()), []);
  await p.locator('#panel-shortlist .shortlist-empty').waitFor();
  await close();
});

test('trying grades: a quick try shows what opens, then leads to the plan, and the saved grades stay', async () => {
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL] });
  await go(p, 'explore', 'whatif');
  await p.waitForTimeout(400);   // a click while the page fades in makes the test tool scroll; a tap doesn't
  await p.locator('#panel-whatif [data-rung]').first().click();
  assert.match(await text(p.locator('#panel-whatif [data-whatif-result]')), /looks? right at BBB \d+ at ABB .*These requirements are for 2027 entry\. You’d start in 2028.* These look right too/);
  await p.waitForTimeout(600);
  assert.equal(await p.locator('#panel-whatif [data-rung][aria-pressed="true"]').count(), 1, 'the try in use is marked');
  const answer = await p.locator('#panel-whatif [data-whatif-result] strong').first().boundingBox();
  assert.ok(answer && answer.y > 0 && answer.y + answer.height < 600, `the answer is on screen (${Math.round(answer?.y ?? -1)}px)`);
  assert.deepEqual((await profile(p)).predictedGrades, all('B'));
  assert.equal(await p.locator('#panel-whatif [data-ladder-plan] button').count(), 1);
  await close();
});

test('a suggested day is said the way people say it, and a real date is always said in full', async () => {
  const { p, close } = await visit({ ...Y12, deadlines: [] }, '2026-12-23');
  const say = (/** @type {any} */ it, blocks = /** @type {any[]} */ ([])) => p.evaluate((/** @type {[any, any[]]} */ [i, b]) => AltioraGuide.when(i, '2026-12-23', b), [{ dueDate: '2026-12-25', origin: 'advice', ...it }, blocks]);
  assert.equal(await say({}), 'this week');
  assert.equal(await say({ dueDate: '2027-01-01' }), 'next week');
  assert.equal(await say({ dueDate: '2027-01-12' }), 'in 3 weeks');
  assert.equal(await say({ dueDate: '2026-12-23' }), 'today');
  assert.equal(await say({}, [{ kind: 'holiday', from: '2026-12-20', to: '2027-01-04' }]), 'in your holiday', 'only for a holiday they entered');
  for (const real of [{ pinned: true }, { anchorDate: '2026-12-25' }, { origin: 'student' }, { dueDate: '2026-12-20' }]) assert.match(await say(real), /\d{1,2} Dec/, JSON.stringify(real));
  // Home says no invented day for a flexible step; the day behind it is still in the plan.
  assert.doesNotMatch(await p.locator('#panel-home [data-next]').innerText(), /25 Dec|1 Jan/);
  assert.ok((await items(p)).every((/** @type {any} */ i) => /^\d{4}-\d{2}-\d{2}$/.test(i.dueDate)));
  await close();
});

test('at 200% zoom and on a small phone nothing fixed sits on what is being used', async () => {
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL, CAMBRIDGE] });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  // Once it is in place: under reduced motion a move still takes a frame.
  const covered = async () => { await Promise.all((document.activeElement?.getAnimations() ?? []).map(a => a.finished.catch(() => null))); const e = document.activeElement, r = e?.getBoundingClientRect(); if (!e || !r || e === document.body || !r.width) return ''; const y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1), h = document.elementFromPoint(r.left + Math.min(r.width / 2, 20), y); return h && !e.contains(h) && !h.contains(e) && h.closest('.nav, .alt-bar, #changeNote, #compareTray') && !e.closest('.nav, .alt-bar, #changeNote, #compareTray') ? (e.id || e.textContent || '?').trim().slice(0, 40) : ''; };
  for (const [width, height] of [[640, 400], [320, 568]]) {
    await p.setViewportSize({ width, height });
    for (const mode of ['home', 'strengths', 'plan', 'check', 'shortlist', 'compare']) {
      await p.evaluate((/** @type {string} */ m) => { switchMode(m); scrollTo(0, 0); }, mode);
      if (mode === 'check') await p.locator('#panel-check [data-g="pick"]').first().click();
      for (let i = 0; i < 22; i++) { await p.keyboard.press('Tab'); assert.equal(await p.evaluate(covered), '', `${mode} at ${width}×${height}`); }
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${mode} at ${width}: no sideways scroll`);
    }
  }
  await close();
});

const add = async (/** @type {any} */ p, /** @type {number} */ i, /** @type {string[]} */ subjects) => {
  const box = p.locator(`#panel-plan [data-combo="${i}"]`);
  while (await box.locator('[data-g="cs-drop"]').count()) await box.locator('[data-g="cs-drop"]').first().click();
  for (const s of subjects) await box.locator('[data-combo-add]').selectOption(s);
};
const CERTAIN = /\b(keeps? .*open|stays? open|closed?|closes|lost|inaccessible|out of reach|unavailable)\b/i;

test('comparing subjects for computer science: what is missing, what needs checking and which year, never “closed”', async () => {
  const { p, close } = await visit({ ...Y10, candidateFields: ['cs'], visitReason: 'subjects' });
  await p.locator('#panel-home [data-main]').click();
  await p.locator('#panel-plan:not(.hidden) [data-trade]').waitFor();
  await add(p, 0, MATHS); await add(p, 1, ['Mathematics', 'Computer Science', 'Physics']);
  const result = await text(p.locator('[data-trade]'));
  assert.match(result, /^With Further Mathematics, you appear to have the subjects for 12 more computer science courses\. With Computer Science instead, 1 asks for a subject you wouldn’t have and 11 need checking\./);
  assert.match(result, /38 of 66 look right 28 to check 0 missing a subject .*26 of 66 look right 39 to check 1 missing a subject/);
  assert.match(result, /These requirements are for 2027 entry\. You’d start in 2030, so check again before you apply\. Some are only partly checked\./);
  assert.match(await text(p.locator('[data-only="0"]')), /^Look right with idea A only \(12\) With idea B: May need more advanced Mathematics: 9 .*Has a subject rule to check: 2 Cambridge Computer Science Oxford Computer Science Asks for Further Mathematics \(2027 entry\): 1 Western Computer Science$/);
  // Equal totals in another field, with a different course on each side.
  assert.match(await text(p.locator('[data-other-fields]')), /Natural Sciences (\d+) of 12 1 only here \1 of 12 1 only here/);
  await p.locator('[data-fits] summary').click();
  assert.match(await text(p.locator('[data-fits]')), /Checked in full \(2027 entry\): \d+ .*Partly checked \(2027 entry\): \d+/);
  assert.doesNotMatch(await p.locator('#panel-plan').innerText(), CERTAIN);
  await close();
});

test('a comparison on a phone starts with its answer: result, then Mark done, then the controls', async () => {
  const tops = (/** @type {any} */ p, /** @type {string[]} */ sel) => p.evaluate((/** @type {string[]} */ l) => l.map(s => { const e = Array.from(document.querySelectorAll(s)).find(x => x.getClientRects().length); return e ? Math.round(e.getBoundingClientRect().top + document.documentElement.scrollTop) : -1; }), sel);
  const inOrder = (/** @type {number[]} */ l) => l.every((x, i) => x > 0 && (!i || x > l[i - 1]));
  const y10 = await visit({ ...Y10, candidateFields: ['cs'], visitReason: 'subjects' });
  await y10.p.locator('#panel-home [data-main]').click();
  await y10.p.locator('#panel-plan [data-trade]').waitFor();
  const subjects = await tops(y10.p, ['#stepBar', '#panel-plan h1', '#panel-plan [data-trade] p', '#panel-plan [data-combo-result] strong', '#panel-plan [data-g="step-done"]', '#panel-plan [data-combo]']);
  assert.ok(inOrder(subjects), JSON.stringify(subjects));
  assert.ok(subjects[3] < 600, `the numbers are on the first screen (${subjects[3]}px)`);
  assert.ok((await y10.p.locator('#stepBar').boundingBox()).height <= 48, 'the step is one line');
  assert.equal(await y10.p.locator('#stepBar [data-g="step-page"]').count(), 1, 'its notes are one press away');
  await y10.close();
  const { p, close } = await visit({ ...Y12, shortlist: [IMPERIAL, CAMBRIDGE] });
  await p.locator('#panel-home button:has-text("Compare courses")').first().click();
  await p.locator('#panel-compare:not(.hidden)').waitFor();
  const compared = await tops(p, ['#stepBar', '#panel-compare h1', '#panel-compare [data-differences]', '#panel-compare [data-fact]', '#panel-compare [data-g="step-done"]', '#panel-compare #cmp-add, #panel-compare .alt-try']);
  assert.ok(inOrder(compared), JSON.stringify(compared));
  // Finishing asks its question where the button was.
  await p.locator('#panel-compare [data-g="step-done"]').click();
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'stepAsk');
  assert.ok(await p.locator('#panel-compare [data-step-end] [data-g="step-answer"]').count() >= 2);
  await go(p, 'explore', 'whatif');
  const grades = await tops(p, ['#panel-whatif h1', '#panel-whatif [data-whatif-result] strong', '#panel-whatif [data-rung]', '#panel-whatif #tg-0']);
  assert.ok(inOrder(grades) && grades[2] < 600, JSON.stringify(grades));
  await close();
});

test('trying grades follows each course: one that no longer fits is named, even when the total is the same', async () => {
  const { p, close } = await visit({ ...Y12, predictedGrades: all('A') });
  await go(p, 'explore', 'whatif');
  const set = async (/** @type {string[]} */ l) => { for (const [i, g] of l.entries()) await p.locator(`#tg-${i}`).selectOption(g); };
  const now = async () => Number(await text(p.locator('[data-whatif-result] .alt-big strong').last()));
  const before = Number(await text(p.locator('[data-whatif-result] .alt-big strong').first()));
  await set(['B', 'B', 'B']);
  const lost = await p.locator('[data-drops] li').count();
  assert.equal(before - lost + await p.locator('[data-gains] li').count(), await now());
  assert.ok(lost > 0);
  assert.match(await text(p.locator('[data-drops]')), /Asks for A[A*]*A?B?\. (Grades (look )?below the offer|One grade|Some grades).*Verified for 2027 entry/);
  await set(['A', 'A', '']);
  assert.doesNotMatch(await p.locator('#panel-whatif').innerText(), CERTAIN);
  assert.deepEqual((await profile(p)).predictedGrades, all('A'));
  await close();
});

