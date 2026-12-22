// @ts-check
/* global localStorage, sessionStorage, document, innerWidth -- used only inside page.evaluate / addInitScript (run in the browser) */
// End-to-end: the top priorities and the 30/90-day plan on Home, at 375px.
// - At most three priorities, each with a rationale, the recommendation label, next actions, a
//   verified badge, a source link and a requirement id, and "Why this priority?" with its inputs.
// - They replace "Your next step"; with nothing ranked it stays, and Home says why.
// - The plan: made from the priorities, ticked, edited and removed; progress follows; it survives a reload.
// Run: npm i --no-save playwright-core && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const KEY = 'altiora_state_v1';
/** @type {import('node:http').Server} */ let server;
/** @type {any} */ let browser;
let base = '';
before(async () => {
  server = createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url || '/', 'http://x').pathname)).replace(/^([/\\])+/, '');
    try { const body = await readFile(join(ROOT, p || 'index.html')); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(undefined)));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  const pkg = 'playwright-core';
  browser = await (await import(pkg)).chromium.launch({ executablePath: CHROMIUM });
});
after(async () => { await browser?.close(); await new Promise(r => server.close(() => r(undefined))); });

const NOTTINGHAM = 'uk-medicine-nottingham';   // A-Level AAA with Chemistry and Biology, UCAT: all verified
const OXFORD_CS = 'uk-cs-oxford';              // A-Level A*AA verified
const seed = (/** @type {any} */ profile = {}, /** @type {any} */ extra = {}) => JSON.stringify({
  schemaVersion: 3,
  profile: {
    stage: 'building', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
    predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'B' }, currentGrades: {},
    testPlans: [], interests: [], candidateFields: [], achievements: [], applicationTasks: {},
    statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: new Date().toISOString(),
    ...profile,
  },
  shortlist: [NOTTINGHAM, OXFORD_CS], progress: {}, meta: { hasOnboarded: true }, ...extra,
});

async function openHome(/** @type {string} */ raw) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  const errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.addInitScript((/** @type {[string, string]} */ [k, s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, raw]);
  await p.goto(`${base}/app.html`);
  await p.locator('#panel-home:not(.hidden)').waitFor();
  return { ctx, p, home: p.locator('#panel-home'), errors };
}
const text = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const saved = (/** @type {any} */ p) => p.evaluate((/** @type {string} */ k) => JSON.parse(localStorage.getItem(k) ?? '{}').planItems, KEY);

test('priorities: ranked, labelled, sourced and explained; they replace the next step', async () => {
  const { ctx, p, home, errors } = await openHome(seed());
  const items = home.locator('[data-priority]');
  assert.equal(await items.count(), 3);
  assert.equal(await home.getByText('Your next step').count(), 0);
  assert.equal(await items.first().getAttribute('data-priority'), 'grades');
  for (let i = 0; i < 3; i++) {
    const it = items.nth(i);
    assert.equal(await it.locator('[data-recommendation]').count(), 1);
    assert.ok(await text(it.locator('[data-priority-rationale]')));
    assert.ok(await it.locator('[data-priority-actions] li').count() >= 1);
    const link = it.locator('[data-priority-link]').first();
    assert.equal(await link.locator('.reqs__badge--verified').count(), 1);
    assert.match(await link.locator('.reqs__sources a').first().getAttribute('href'), /^https?:\/\//);
    assert.match(await text(link), /Last checked .* Requirement 2027:/i);
  }
  const why = items.first().locator('[data-priority-why]');
  await why.locator('summary').click();
  assert.match(await text(why), /Impact on your targets: 18\..*weight 5 × gap 2.*Urgency: 2 of 3\..*Data confidence: 3 of 3\..*18 × 2 × 3 = 108/);
  assert.doesNotMatch(await text(home), /\bchance|likelihood|probab/i);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await items.first().locator('[data-home-requirement]').first().click();
  await p.locator('#panel-shortlist:not(.hidden)').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-requirement-id')), `2027:${NOTTINGHAM}:aLevel`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('nothing to rank: the next step stays and Home says why', async () => {
  const none = await openHome(seed({}, { shortlist: [] }));
  assert.equal(await none.home.locator('[data-priority]').count(), 0);
  assert.equal(await none.home.getByText('Your next step').count(), 1);
  assert.equal(await none.home.locator('[data-no-priorities="no-targets"]').count(), 1);
  await none.ctx.close();

  const blank = await openHome(seed({ predictedGrades: null, yearGroup: 'Year 11', yearsUntilApplication: 2 }, { shortlist: [OXFORD_CS] }));
  assert.equal(await blank.home.locator('[data-priority]').count(), 0);
  const why = blank.home.locator('[data-no-priorities="insufficient"]');
  assert.match(await text(why), /Not enough verified data to rank priorities yet\..*Add your predicted grades/);
  assert.deepEqual(blank.errors, []);
  await blank.ctx.close();
});

test('a deadline of the student’s own is ranked as their own, with no requirement', async () => {
  const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const { ctx, home } = await openHome(seed({ predictedGrades: { Mathematics: 'A*', Physics: 'A*', Chemistry: 'A*' } },
    { shortlist: [OXFORD_CS], deadlines: [{ id: 'd1', title: 'Reference request', date, courseId: null, done: false }] }));
  const d = home.locator('[data-priority="deadline:d1"]');
  assert.match(await text(d), /Meet your deadline: Reference request.*Your own deadline, not a checked requirement/);
  assert.equal(await d.locator('.reqs__badge').count(), 0);
  await ctx.close();
});

test('the plan: make, tick, edit, remove, add a project; progress and storage follow', async () => {
  const { ctx, p, home, errors } = await openHome(seed());
  await home.locator('[data-plan-build]').click();
  const first = await saved(p);
  assert.ok(first.length > 5);
  assert.ok(first.every((/** @type {any} */ x) => x.requirementIds.length && x.priorityKey && !x.done));
  assert.equal(await home.locator('[data-plan-build]').count(), 0);
  const count = (/** @type {number} */ w) => text(home.locator(`[data-plan-progress="${w}"]`));
  const total = Number(/of (\d+)/i.exec(await count(30))?.[1]);
  assert.match(await count(30), /^0 of/i);

  await home.locator('[data-plan-done]').first().check();
  assert.match(await count(30), new RegExp(`^1 of ${total}`, 'i'));
  await home.locator('[data-plan-window="90"] > summary').click();
  await home.locator('[data-plan-window="90"] [data-plan-done]').first().check();
  assert.match(await count(90), /^1 of/i);
  assert.equal(await home.locator('[data-plan-window="90"]').getAttribute('open'), '');

  await home.locator('[data-plan-edit]').nth(1).click();
  await p.fill('#planEditText', '');
  await home.locator('[data-plan-form] [type=submit]').click();
  assert.equal(await p.locator('#planEditError:not(.hidden)').count(), 1);
  await p.fill('#planEditText', 'Email <b>Mr Khan</b> about Chemistry');
  await home.locator('[data-plan-form] [type=submit]').click();
  assert.equal(await home.getByText('Email <b>Mr Khan</b> about Chemistry').count(), 1);

  await home.locator('[data-plan-project]').click();
  const withProject = await saved(p);
  assert.ok(withProject.some((/** @type {any} */ x) => x.type === 'project' && x.requirementIds.length === 0));
  await home.locator('[data-plan-remove]').first().click();
  assert.equal((await saved(p)).length, withProject.length - 1);

  await p.reload();
  await home.locator('[data-plan-item]').first().waitFor();
  assert.equal(await home.getByText('Email <b>Mr Khan</b> about Chemistry').count(), 1);
  assert.equal(await home.locator('[data-plan-item]').count(), withProject.length - 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});
