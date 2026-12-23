/* Results day in the browser: the same question on Home and in My plan, saved plans tidied up with their history kept, help when
 * results aren't in, and dates nobody has confirmed kept in view once they are close. The rules themselves are in
 * tests/results-day.test.mjs, for every qualification.
 *
 * Run: npm run test:e2e   (needs `npm i --no-save playwright-core`; uses $CHROMIUM_PATH if set) */
/* global document, window, localStorage, switchMode, AltioraState */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' });
/** @type {any} */ let browser, server, base = '';
before(async () => {
  const pw = await import('playwright-core');
  server = createServer(async (req, res) => {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)));
    try { if (!path.startsWith(ROOT)) throw new Error('outside'); const body = await readFile(path); res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(undefined)));
  base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const profile = (/** @type {any} */ o = {}) => ({ stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries(MATHS.map(s => [s, 'B'])), candidateFields: ['engineering'], yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, yearSetAt: '2026-09-05T09:00:00Z', ...o });
const Y13 = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027 };
/** @param {any} who @param {[number, number]} [size] */
async function open({ today = '2026-12-23', ...saved }, size = [375, 667]) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' }), p = await ctx.newPage();
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await p.clock.setFixedTime(new Date(`${today}T10:00:00Z`));
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.addInitScript((/** @type {string} */ v) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', v); }, JSON.stringify({ schemaVersion: 8, progress: {}, meta: { hasOnboarded: true }, ...saved }));
  await p.goto(`${base}/app.html`);
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  return { p, close: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
const words = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const plan = async (/** @type {any} */ p, view = 'week') => { await p.evaluate(() => { switchMode('home'); switchMode('timeline'); }); await p.locator(`#panel-timeline [data-g="view"][data-id="${view}"]`).first().click(); return p.locator('#panel-timeline'); };

const COURSE = 'uk-electrical-imperial', Q = 'results:2027', PREP = 'results:2027', IFS = 'results:2027:ifs';
const PLACE = { [COURSE]: { status: 'submitted', on: '2027-01-05', decision: 'conditional', decidedOn: '2027-03-01', reply: 'accepted' } };
const OFFER = { id: 'c', key: `conditions:${COURSE}`, type: 'offer-conditions', text: 'Write down what the offer asks for', done: true, doneOn: '2027-03-05' };
const step = (/** @type {any} */ o) => ({ area: 'applications', minutes: 10, addedOn: '2027-06-20', dueDate: '2027-08-16', origin: 'altiora', status: 'open', done: false, targetIds: [], requirementIds: [], params: {}, data: {}, outcome: '', ...o });
const leaver = (/** @type {string} */ today, /** @type {any} */ o = {}) => ({ today, profile: profile({ ...Y13, ...o.profile }), shortlist: [COURSE], journey: { applications: PLACE, answers: o.answers ?? {} }, deadlines: o.day ? [{ id: 'r', title: 'A-level results day', date: o.day, courseId: null, done: false, owner: 'school' }] : [], planItems: [step(OFFER), ...(o.items ?? [])] });
const status = (/** @type {any} */ p, /** @type {string} */ key) => p.evaluate((/** @type {string} */ k) => { const i = AltioraState.getPlanItems().find((/** @type {any} */ x) => x.key === k); return i ? (i.done ? 'done' : i.status) : 'none'; }, key);
const top = (/** @type {any} */ p, /** @type {string} */ panel) => words(p.locator(`#panel-${panel} .alt-focus`).first());
const press = (/** @type {any} */ p, /** @type {string} */ panel, /** @type {string} */ name) => p.locator(`#panel-${panel} .alt-focus button`, { hasText: name }).first().click();

test('on results day Home and My plan ask the same question, and a saved plan drops its preparation but keeps its history', async () => {
  // One they finished, one they had moved to after the day and begun: neither may stand beside the question.
  const items = [step({ id: 'a', key: PREP, type: 'results-check', text: 'Find out how and when I get my results', done: true, doneOn: '2027-07-01' }), step({ id: 'b', key: IFS, type: 'results-plan', text: 'Decide what I’d do with each result', pinned: true, started: true, data: { note: 'Ring the school' } })];
  for (const [day, over] of [['2027-08-12', 'RESULTS DAY'], ['', 'YOUR RESULTS']]) {
    const { p, close } = await open(leaver('2027-08-12', { items, day }));
    assert.match(await top(p, 'home'), new RegExp(`^${over} Do you have your final results\\?`, 'i'));
    await plan(p);
    assert.match(await top(p, 'timeline'), /Do you have your final results\?/);
    for (const view of ['week', 'quarter', 'all']) assert.doesNotMatch(await words((await plan(p, view)).locator('[data-agenda]')), /how and when I get|with each result/, view);
    assert.deepEqual([await status(p, PREP), await status(p, IFS)], ['done', 'missed']);
    assert.equal(await p.evaluate(() => AltioraState.getPlanItems().find((/** @type {any} */ i) => i.id === 'b').data.note), 'Ring the school', 'what they wrote is kept');
    assert.equal(await p.locator('#panel-home [data-urgent]', { hasText: 'results' }).count(), 0, 'said once');
    await close();
  }
});
test('the day before, the same plan still helps them get ready', async () => {
  const { p, close } = await open(leaver('2027-08-11', { items: [step({ id: 'b', key: IFS, type: 'results-plan', text: 'Decide what I’d do with each result', pinned: true })], day: '2027-08-12' }));
  assert.equal(await p.locator('#panel-home [data-question^="results"]').count(), 0);
  assert.equal(await status(p, IFS), 'open'); assert.equal(await status(p, PREP), 'open');
  await close();
});
test('not yet: it helps find them, takes a new day, and asks again then', async () => {
  const { p, close } = await open(leaver('2027-08-12'));
  await press(p, 'home', 'Not yet');
  assert.match(await top(p, 'home'), /Find out where your results are/);
  await plan(p); assert.match(await top(p, 'timeline'), /Find out where your results are/);
  await p.locator('#panel-timeline .alt-focus [data-main]').click();
  const page = p.locator('#panel-task');
  assert.match(await words(page), /Ask your school’s exams office if your results are out/);
  await page.locator('input[name="date"]').fill('2027-08-20'); await page.locator('button', { hasText: 'Save this day' }).click();
  assert.equal(await status(p, `${Q}:find`), 'done');
  await p.evaluate(() => switchMode('home'));
  assert.equal(await p.locator('#panel-home [data-question^="results"]').count(), 0, 'quiet until then');
  await p.clock.setFixedTime(new Date('2027-08-20T10:00:00Z')); await p.reload();
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  assert.match(await top(p, 'home'), /Results day Do you have your final results\? Your results day is today/i);
  // A second delay is one new date, not a second results day.
  await press(p, 'home', 'Not yet');
  assert.equal(await p.evaluate(() => AltioraState.getState().deadlines.length), 1);
  await close();
});
test('results that come early can be added at once, from Home or My plan, and the plan moves on', async () => {
  for (const where of ['home', 'timeline']) {
    const { p, close } = await open(leaver('2027-07-20'));
    if (where === 'timeline') await plan(p);
    await p.locator(`#panel-${where} [data-g="results-now"]`).first().click();
    assert.equal(await p.evaluate(() => document.activeElement?.textContent), 'Do you have your final results?');
    await press(p, where, 'below my offer');
    assert.match(await top(p, where), /Work out your next route Call the university first/);
    for (const k of [PREP, IFS]) assert.ok(!['open'].includes(await status(p, k)), k);
    assert.equal(await p.locator(`#panel-${where} [data-g="results-now"]`).count(), 0);
    await close();
  }
});
test('a date nobody has confirmed leaves the fold once it is close, in every view', async () => {
  const who = { profile: profile(), shortlist: [COURSE] };
  for (const [today, near] of /** @type {Array<[string, boolean]>} */ ([['2026-12-23', false], ['2027-12-10', true]])) {
    const { p, close } = await open({ ...who, today, profile: { ...who.profile, yearGroup: near ? 'Year 13' : 'Year 12', yearsUntilApplication: near ? 0 : 1, yearSetAt: near ? '2027-09-05T09:00:00Z' : '2026-09-05T09:00:00Z' } });
    for (const view of ['week', 'quarter', 'all']) {
      const panel = await plan(p, view), now = panel.locator('[data-checks-now]');
      assert.equal(await now.count(), near ? 1 : 0, `${today}, ${view}`);
      assert.doesNotMatch(await words(panel), /-\d+ weeks|, today You have/, 'no sitting that has gone is counted down to');
      if (near) { assert.match(await words(now), /UCAS.*not confirmed for 2028 entry/); assert.equal(await now.evaluate((/** @type {any} */ e) => !!e.closest('details')), false); }
      else assert.match(await words(panel.locator('[data-checks] summary')), /^Dates still to confirm \(\d+\)$/);
    }
    await close();
  }
});
test('a test date that is only expected, and close, is shown in full in the longer views; the student’s own folds to a line', async () => {
  const who = (/** @type {string} */ targetDate) => ({ today: '2027-09-14', shortlist: [COURSE], profile: profile({ yearGroup: 'Year 13', yearsUntilApplication: 0, yearSetAt: '2027-09-05T09:00:00Z', testPlans: [{ id: 't', test: 'ESAT', status: 'considering', targetDate }] }) });
  for (const [date, open_] of /** @type {Array<[string, boolean]>} */ ([['', true], ['2027-10-08', false]])) {
    const { p, close } = await open(who(date)), risk = (await plan(p, 'quarter')).locator('[data-risk="sit:ESAT"]').first();
    assert.equal(await risk.isVisible(), open_, date || 'expected only');
    await close();
  }
});
