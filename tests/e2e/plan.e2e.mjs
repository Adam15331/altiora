/* My plan and a step's own page, as a student sees them (Phase 4 of the redesign): one thing to do first and in view, the week's
 * time in one line, an honest empty week, a journey that reads without opening anything, and exact dates where they are needed.
 *
 * Run: npm run test:e2e   (needs `npm i --no-save playwright-core`; uses $CHROMIUM_PATH if set) */
/* global document, window, localStorage, innerHeight, innerWidth, getComputedStyle, switchMode, AltioraState, AltioraGuide */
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
const TWO = ['uk-engineering-cambridge', 'uk-electrical-imperial'];
/** Students the plan has to serve, not only the tidy one. @type {Record<string, any>} */
const STUDENTS = {
  'Year 12, two courses': { profile: profile(), shortlist: TWO },
  'Year 12, no courses': { profile: profile(), shortlist: [] },
  'Year 12, almost nothing filled in': { profile: profile({ subjects: [], predictedGrades: null, candidateFields: [] }), shortlist: [] },
  'Year 10, nothing saved': { profile: profile({ subjects: [], predictedGrades: null, yearGroup: 'Year 10', yearsUntilApplication: 3, entryYear: 2030 }), shortlist: [] },
  'Year 13, a deadline near': { profile: profile(Y13), shortlist: ['uk-electrical-imperial'] },
  'Year 13, the date has passed': { today: '2027-01-20', profile: profile(Y13), shortlist: ['uk-electrical-imperial'] },
};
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

test('This week: the first thing is Home’s first thing, alone, and its button is above the bar on a phone', async () => {
  for (const [name, who] of Object.entries(STUDENTS)) for (const size of /** @type {Array<[number, number]>} */ ([[375, 667], [360, 640]])) {
    const { p, close } = await open(who, size), at = `${name}, ${size.join('×')}`;
    const home = await words(p.locator('#panel-home .alt-focus h2').first());
    const panel = await plan(p), main = panel.locator('.alt-focus');
    assert.equal(await main.count(), 1, `${at}: one main panel`);
    assert.equal(await words(main.locator('h2')), home, `${at}: the plan and Home agree`);
    const seen = await main.evaluate((/** @type {any} */ e) => {
      const bar = [...(/** @type {any} */ (document.querySelectorAll('nav')))].map(n => n.getBoundingClientRect()).filter(r => r.height && r.top > innerHeight / 2)[0]?.top ?? innerHeight;
      return { button: e.querySelector('button').getBoundingClientRect().bottom, bar, white: getComputedStyle(e.querySelector('h2')).color };
    });
    assert.ok(seen.button < seen.bar, `${at}: the button ends at ${seen.button}, the bar starts at ${seen.bar}`);
    assert.equal(seen.white, 'rgb(255, 255, 255)', `${at}: the heading reads on the dark panel`);
    // The time is one quiet line above it, never a second thing to do.
    const load = panel.locator('[data-load]');
    assert.ok(await load.evaluate((/** @type {any} */ e) => e.getBoundingClientRect().height) <= 48, `${at}: the week’s time takes one line`);
    // The step in the panel isn’t repeated in the list under it.
    const first = await p.evaluate(() => { const c = AltioraGuide.position(), key = c.life.questions.some((/** @type {any} */ q) => q.leads) ? '' : c.advice.now[0]?.tasks[0]?.key; return AltioraState.getPlanItems().find((/** @type {any} */ i) => key && i.key === key && !i.done)?.id ?? ''; });
    if (first) assert.equal(await panel.locator(`[data-agenda] [data-task-row="${first}"]`).count(), 0, `${at}: shown once`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, at);
    await close();
  }
});

test('nothing to do this week: it says so, and no step is made up', async () => {
  const { p, close } = await open({ today: '2027-06-03', profile: profile({ ...Y13, availability: { minutes: null, blocks: [{ id: 'f', kind: 'exams', title: '', from: '2027-05-20', to: '2027-06-18' }] } }), shortlist: ['uk-electrical-imperial'] });
  await p.evaluate(() => AltioraState.setApplication('uk-electrical-imperial', { status: 'submitted', on: '2027-01-10' }));
  const panel = await plan(p), text = await words(panel);
  assert.equal(await panel.locator('[data-quiet]').count(), 1);
  assert.match(text, /Exams first\./);
  assert.match(text, /That’s fine|nothing else to do/i);
  assert.equal(await panel.locator('[data-task-row], [data-agenda] [data-step-row]').count(), 0);
  assert.equal(await panel.locator('.alt-focus .alt-action').count(), 0, 'no button that only fills the space');
  await close();
});

test('Full journey: every term says what is in it while it is closed, and every date says whose it is', async () => {
  const { p, close } = await open({ profile: profile(Y13), shortlist: ['uk-electrical-imperial'] });
  await p.evaluate(() => AltioraState.addDeadline({ title: 'School reference deadline', date: '2027-01-08', courseId: null, owner: 'school' }));
  const panel = await plan(p, 'all'), stops = panel.locator('[data-period]');
  assert.match(await words(stops.first()), /^now · applying/i);
  assert.equal(await panel.locator('[data-period] > .alt-eyebrow').count(), 1, 'only one term is now');
  const spring = await words(stops.filter({ hasText: 'January to March 2027' }).locator('[data-glance]'));
  for (const one of [/School reference deadline 8 Jan 2027 · School date/, /UCAS application deadline 13 Jan 2027 · Official date/, /Hear back from universities Usually .* · Expected/]) assert.match(spring, one);
  // Open a term and its steps take the glance’s place. Close it and the glance is back.
  const term = stops.filter({ hasText: 'January to March 2027' }), glance = term.locator('[data-glance]');
  await term.locator('summary').first().click();
  assert.equal(await glance.isVisible(), false);
  assert.ok(await term.locator('[data-date-row], [data-task-row], [data-step-row]').first().isVisible());
  await term.locator('summary').first().click();
  assert.equal(await glance.isVisible(), true);
  await close();
});

test('a suggested day is said in words in the list and exactly inside the step, and official days stay exact', async () => {
  const { p, close } = await open({ profile: profile(), shortlist: TWO }), panel = await plan(p);
  const row = panel.locator('[data-task-row]').filter({ hasText: 'this weekend' }).first(), id = await row.getAttribute('data-task-row');
  assert.doesNotMatch(await words(row), /\d{1,2} (Dec|Jan)/);
  const due = await p.evaluate((/** @type {string} */ i) => { const it = AltioraState.getPlanItems().find((/** @type {any} */ x) => x.id === i); return AltioraGuide.day(it.dueDate); }, id);
  await row.locator('[data-g="task"]').click();
  assert.match(await words(p.locator('#panel-task [data-planned]')), new RegExp(`suggested this weekend, ${due}$`));
  await close();
});

test('a step’s page: one filled button at most, everything else a tap away, readable and big enough to press', async () => {
  const { p, close } = await open({ profile: profile(), shortlist: TWO });
  const ids = await p.evaluate(() => {
    AltioraState.addPlanItems(['draft', 'test-timed', 'date-check', 'log-grade', 'exam-dates', 'suggested'].map(type => ({ key: `x:${type}`, type, area: 'academics', text: `A step: ${type}`, minutes: 30, addedOn: '2026-12-23', dueDate: '2026-12-26', origin: 'altiora', status: 'open', params: { test: 'ESAT' }, targetIds: ['uk-electrical-imperial'] })));
    return AltioraState.getPlanItems().filter((/** @type {any} */ i) => !i.done).map((/** @type {any} */ i) => [i.id, i.type]);
  });
  assert.ok(ids.length >= 10);
  for (const [id, type] of ids) {
    const bad = await p.evaluate((/** @type {string} */ i) => {
      AltioraGuide.openTask(i);
      const el = /** @type {any} */ (document.getElementById('panel-task')), seen = (/** @type {any} */ e) => e.checkVisibility() && e.getClientRects().length;
      const controls = [...el.querySelectorAll('button, summary, select, input:not([type=hidden]), textarea')].filter(seen);
      return { filled: controls.filter(e => getComputedStyle(e).backgroundColor === 'rgb(16, 62, 51)').map(e => e.textContent.trim()), small: controls.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.trim() || e.id),
        tiny: [...el.querySelectorAll('*')].filter(e => seen(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.textContent?.trim().slice(0, 30)), wide: document.documentElement.scrollWidth - innerWidth };
    }, id);
    assert.ok(bad.filled.length <= 1, `${type}: ${bad.filled.join(', ')}`);
    assert.deepEqual([bad.small, bad.tiny, bad.wide], [[], [], 0], type);
    for (const one of ['Move', 'Not relevant']) assert.ok(await p.locator('#panel-task').getByRole('button', { name: new RegExp(`^${one}`) }).isVisible(), `${type}: ${one}`);
  }
  await close();
});
