// @ts-check
/* global document, window, AltioraState, AltioraAdvisor, AltioraInterviewView, AltioraInterviewData */
/* The smaller controls kept from earlier versions: each one does what it says, and what it saves is still there afterwards. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MFP, open, plan } from './site.mjs';

const end = async (/** @type {any} */ p) => { assert.deepEqual(p.errors, []); await p.done(); };
const act = (/** @type {any} */ p, /** @type {string} */ a, /** @type {string} */ id = '') => p.locator(`[data-act="${a}"]${id ? `[data-id="${id}"]` : ''}`);
const TWO = ['uk-engineering-cambridge', 'uk-engineering-bristol'], Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 };

test('shortlist: change the order of three or more; a label kept from before can be changed', async () => {
  const p = await open(plan({}, { shortlist: [...TWO, 'uk-maths-durham'], targetTags: { [TWO[0]]: 'reach' } }), 'shortlist');
  assert.equal(await act(p, 'up').count(), 0); await act(p, 'order').click(); await act(p, 'up', TWO[1]).click();
  assert.deepEqual((await p.saved()).shortlist, [TWO[1], TWO[0], 'uk-maths-durham']); await act(p, 'order').click(); assert.equal(await act(p, 'up').count(), 0);
  await p.at(`course-${TWO[0]}`); await p.evaluate(() => document.querySelectorAll('#main details').forEach(d => d.setAttribute('open', ''))); await act(p, 'tag').selectOption('dream'); assert.equal((await p.saved()).targetTags[TWO[0]], 'dream');
  await end(p);
});
test('Compare entry requirements: choosing the other course swaps the two, never the same course twice', async () => {
  const p = await open(plan({}, { shortlist: [...TWO, 'uk-maths-durham'] }), 'versus'), a = act(p, 'pair', '0'), b = act(p, 'pair', '1'), was = [await a.inputValue(), await b.inputValue()];
  assert.notEqual(was[0], was[1]); await a.selectOption(was[1]); assert.deepEqual([await a.inputValue(), await b.inputValue()], [was[1], was[0]]); await end(p);
});
test('Compare subjects: a suggested subject opens already added, and Start again puts the subjects back', async () => {
  const p = await open(plan({ ...Y12, subjects: ['Mathematics', 'Economics', 'Geography'], predictedGrades: null }), 'answer');
  const add = act(p, 'try-add').first(), id = await add.getAttribute('data-id'); await add.click(); await p.waitForFunction(() => document.body.dataset.view === 'whatif');
  assert.ok((await p.locator('h1').innerText()).includes(id)); await act(p, 'reset').click(); assert.ok(!(await p.locator('h1').innerText()).includes(id));
  assert.deepEqual((await p.saved()).profile.subjects, ['Mathematics', 'Economics', 'Geography']); await end(p);
});
test('fields: search, then every course in one', async () => {
  const p = await open(plan(Y12), 'fields'); await p.fill('[data-act="fq"]', 'mechanical'); assert.match(await p.text(), /Mechanical engineering/); assert.doesNotMatch(await p.text(), /Dentistry/);
  await p.at('field-mechanical'); await act(p, 'field-courses').click(); await p.waitForFunction(() => document.body.dataset.view === 'courses'); assert.match(await p.locator('#found').innerText(), /Mechanical/); await end(p);
});
test('interests can be chosen again', async () => {
  const p = await open(plan({ ...Y12, likes: ['wo'] }), 'deciding'); await act(p, 'pick-again').click(); assert.ok(await act(p, 'like').count()); await end(p);
});
test('Profile: IB points and current grades are saved apart', async () => {
  const p = await open(plan({ ...Y12, qualificationSystem: 'IB', subjects: ['Physics HL', 'Chemistry HL'], predictedGrades: null }), 'profile');
  await p.locator('summary', { hasText: 'Add current ones' }).or(p.locator('summary', { hasText: 'add current' })).first().click().catch(() => p.evaluate(() => document.querySelectorAll('#main details').forEach(d => d.setAttribute('open', ''))));
  await act(p, 'now-grade', 'Physics HL').selectOption('6'); assert.equal((await p.saved()).profile.predictedGrades, null); assert.equal(`${(await p.saved()).profile.currentGrades['Physics HL']}`, '6');
  const pts = p.locator('[data-act="my-points"]'); if (await pts.evaluate((/** @type {any} */ e) => e.tagName === 'SELECT')) await pts.selectOption('36'); else { await pts.fill('36'); await pts.blur(); }
  assert.equal((await p.saved()).profile.predictedGrades, '36'); assert.equal(`${(await p.saved()).profile.currentGrades['Physics HL']}`, '6'); await end(p);
});
test('My plan: a task of your own can be finished or removed, and removing can be undone', async () => {
  const p = await open(plan({}, { shortlist: TWO }), 'plan');
  const add = async (/** @type {string} */ t) => { if (!await p.locator('#own').isVisible()) await p.locator('summary', { hasText: 'Add a task or date' }).click(); await p.fill('#own', t); await p.fill('#ownDate', '2026-12-26'); await p.locator('form[data-form="own"] button').click(); };
  await add('Ask for a reference'); await act(p, 'own-done').first().click(); assert.equal((await p.saved()).planItems.find((/** @type {any} */ i) => i.text === 'Ask for a reference').done, true);
  await p.clock.setFixedTime('2026-12-24T10:05:00'); await add('Email the school'); const has = async () => (await p.saved()).planItems.some((/** @type {any} */ i) => i.text === 'Email the school'); assert.ok(await has());
  await act(p, 'remove').first().click(); assert.ok(!await has()); await p.locator('[data-act="undo"]').click(); assert.ok(await has()); await end(p);
});
test('personal statement: answers and experiences are kept, and printing prints only the answers', async () => {
  const p = await open(plan({}, { shortlist: TWO }), 'statement');
  await act(p, 'draft', 'q1').fill('Bridges.'); await p.fill('#storyName', 'Robotics club'); await p.locator('form[data-form="story"] button').click();
  await p.evaluate(() => document.querySelectorAll('#main details').forEach(d => d.setAttribute('open', ''))); await act(p, 'story').last().fill('Patience.');
  await p.reload(); await p.ready(); assert.equal(await act(p, 'draft', 'q1').inputValue(), 'Bridges.'); assert.equal(await p.evaluate(() => AltioraState.getAchievements()[0].whatItTaught), 'Patience.');
  await p.evaluate(() => { window.print = () => { document.body.dataset.printed = document.getElementById('stmtPrintSheet')?.innerText ?? ''; }; }); await act(p, 'print-statement').click();
  assert.match(await p.evaluate(() => document.body.dataset.printed), /Bridges\./); await p.evaluate(() => window.dispatchEvent(new Event('afterprint'))); assert.equal(await p.locator('#stmtPrintSheet').count(), 0); await end(p);
});
test('interview practice: the timer runs and pauses, and the next question is a different one', async () => {
  const at = await open(plan({}, { shortlist: TWO }), 'shortlist'), id = await at.evaluate(() => AltioraAdvisor.list.find((/** @type {any} */ c) => (AltioraInterviewView.forCourse(AltioraInterviewData, c.id)?.questions?.length ?? 0) > 1)?.id); await end(at);
  const p = await open(plan({}, { shortlist: [id] }), `interview-${id}`), q = await p.locator('#ask').innerText(), t = await p.locator('#clock').innerText();
  await act(p, 'iv-timer').click(); assert.equal(await p.locator('#timer').innerText(), 'Pause'); await p.clock.setFixedTime('2026-12-24T10:00:07'); await p.waitForFunction((/** @type {string} */ x) => document.getElementById('clock')?.textContent !== x, t); await act(p, 'iv-timer').click(); assert.equal(await p.locator('#timer').innerText(), 'Start');
  await act(p, 'iv-next').click(); assert.notEqual(await p.locator('#ask').innerText(), q); await end(p);
});
test('SAT or ACT: said wherever the university requires it, with dates to choose from', async () => {
  const id = 'us-cs-mit', p = await open(plan(Y12, { shortlist: [id, TWO[1]] }), 'shortlist'); assert.match(await p.locator(`#main .row__go[href="#course-${id}"]`).innerText(), /SAT or ACT/);
  await p.at('versus'); assert.match(await p.text(), /Admissions test[\s\S]*SAT or ACT/);
  await p.at(`course-${id}`); assert.match(await p.text(), /Admissions test\s+SAT or ACT/); await p.locator('summary', { hasText: 'dates you could choose' }).first().click();
  const b = act(p, 'sit-on').first(), [name, date] = (await b.getAttribute('data-id')).split('|'); await b.click();
  const t = (await p.saved()).profile.testPlans.find((/** @type {any} */ x) => x.test === name); assert.equal(t.targetDate, date); assert.equal(t.status, 'planned'); await end(p);
  const q = await open(plan(Y12, { shortlist: [TWO[1]] }), `course-${TWO[1]}`); assert.doesNotMatch(await q.text(), /SAT or ACT/); await end(q);
});
test('older notes: edited, and a record removed only when asked', async () => {
  const p = await open(plan({ subjects: MFP, notes: 'Ask about bursaries', gradeLog: [{ id: 'g1', subject: 'Physics', kind: 'assessment', grade: 'A', date: '2026-05-01' }] }), 'older');
  await act(p, 'notes').fill('Ask about housing'); assert.equal((await p.saved()).profile.notes, 'Ask about housing'); assert.match(await p.text(), /Physics, A/);
  await act(p, 'forget').first().click(); assert.equal((await p.saved()).profile.gradeLog.length, 0); await p.locator('[data-act="undo"]').click(); assert.equal((await p.saved()).profile.gradeLog.length, 1); await end(p);
});
