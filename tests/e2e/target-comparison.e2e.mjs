// @ts-check
/* global localStorage, sessionStorage, document, CSS -- used only inside page.evaluate / addInitScript (run in the browser) */
// End-to-end: the per-target breakdown on the Shortlist (target-comparison.js), at 375px.
// - Every status chip sits in a check row tied to a verified requirement: its id, a verified
//   badge, a last-checked date and an http(s) source link. No chip anywhere else on the Shortlist.
// - Met, not met, at risk and insufficient data from the student's own profile.
// - A requirement that is not verified is listed without a status.
// - "Requirement <id>" opens the card's Entry requirements at that row.
// - The engine's old "Predicted grades" pill is gone from target cards.
// Run: npm i --no-save playwright-core && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { details, go } from './nav.mjs';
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
const OXFORD_CS = 'uk-cs-oxford';              // English language partly verified (needs review)
const seed = (/** @type {any} */ extra = {}) => JSON.stringify({
  schemaVersion: 3,
  profile: {
    stage: 'building', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
    predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' },
    currentGrades: { Mathematics: 'A', Physics: 'B', Chemistry: 'B' },
    testPlans: [], interests: [], candidateFields: [], achievements: [], applicationTasks: {},
    statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: new Date().toISOString(),
    ...extra,
  },
  shortlist: [NOTTINGHAM, OXFORD_CS], progress: {}, meta: { hasOnboarded: true },
});

async function openShortlist(/** @type {string} */ raw) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  const errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.addInitScript((/** @type {[string, string]} */ [k, s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, raw]);
  await p.goto(`${base}/app.html`);
  await p.locator('#workspace:not(.hidden)').waitFor();
  await go(p, 'universities', 'shortlist');
  const panel = p.locator('#panel-shortlist:not(.hidden)');
  await panel.waitFor();
  return { ctx, p, panel, errors };
}
const card = (/** @type {any} */ panel, /** @type {string} */ id) =>
  panel.locator(`[data-target-row="${id}"]`);

test('breakdown: met, not met, at risk and insufficient data, each tied to a verified requirement and its source', async () => {
  const { ctx, p, panel, errors } = await openShortlist(seed());
  const notts = card(panel, NOTTINGHAM);
  await details(notts);
  const breakdown = notts.locator(`[data-target-breakdown="${NOTTINGHAM}"]`);
  assert.match((await breakdown.locator('summary').innerText()).replace(/\s+/g, ' '),
    /Your profile against each requirement: 1 met · 1 not met · 1 at risk · 1 insufficient data/);
  await breakdown.locator('summary').click();

  const status = async (/** @type {string} */ label) => {
    const row = breakdown.locator('[data-target-check-row]', { has: p.locator('.reqs__label', { hasText: label }) });
    return { row, status: await row.locator('[data-check-status]').getAttribute('data-check-status'), text: (await row.innerText()).replace(/\s+/g, ' ') };
  };
  const offer = await status('A-Level offer');
  assert.equal(offer.status, 'at-risk');
  assert.match(offer.text, /Requirement AAA Yours Predicted A\*AA; current ABB/);
  assert.equal((await status('Subject: Chemistry')).status, 'met');
  assert.equal((await status('Subject: Biology')).status, 'not-met');
  const ucat = await status('Admissions test: UCAT');
  assert.equal(ucat.status, 'insufficient-data');
  assert.match(ucat.text, /No plan for UCAT entered/);

  // Every chip on the Shortlist is inside a check row tied to a verified requirement of that card.
  const chips = await panel.locator('[data-check-status]').count();
  assert.ok(chips >= 4);
  assert.equal(await panel.locator('[data-target-check-row] [data-check-status]').count(), chips);
  const rows = await panel.locator('[data-target-check-row]').evaluateAll((/** @type {Element[]} */ els) => els.map(el => {
    const cardEl = el.closest('.alt-course');
    const id = el.getAttribute('data-requirement-id') ?? '';
    const req = cardEl?.querySelector(`.reqs [data-requirement-id="${CSS.escape(id)}"]`);
    return {
      id,
      badge: el.querySelector('[data-status]')?.getAttribute('data-status'),
      date: el.querySelector('[data-last-checked] time')?.getAttribute('datetime'),
      href: el.querySelector('[data-source-link]')?.getAttribute('href'),
      goto: el.querySelector('[data-goto-requirement]')?.getAttribute('data-goto-requirement'),
      panelBadge: req?.querySelector('.reqs__meta [data-status]')?.getAttribute('data-status'),
    };
  }));
  for (const r of rows) {
    assert.match(r.id, /^2027:uk-[a-z-]+:[a-zA-Z]+$/, r.id);
    assert.equal(r.badge, 'verified', r.id);
    assert.match(r.date ?? '', /^\d{4}-\d{2}-\d{2}$/, r.id);
    assert.match(r.href ?? '', /^https:\/\//, r.id);
    assert.equal(r.goto, r.id);
    assert.equal(r.panelBadge, 'verified', `${r.id}: the card's own requirement row is verified`);
  }

  // The engine's old grade pill is gone from target cards; nothing states a chance.
  assert.doesNotMatch(await panel.innerText(), /Predicted grades:|chance|likel(y|ihood) (of|to get)/i);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('breakdown: a registered test is at risk; an unverified requirement is listed with no status', async () => {
  const { ctx, p, panel, errors } = await openShortlist(seed({
    currentGrades: {},
    testPlans: [{ id: 'tp1', test: 'UCAT', status: 'registered', targetDate: '2027-08-10' }],
  }));
  await details(card(panel, NOTTINGHAM));
  await details(card(panel, OXFORD_CS));
  const notts = card(panel, NOTTINGHAM).locator(`[data-target-breakdown="${NOTTINGHAM}"]`);
  await notts.locator('summary').click();
  const ucat = notts.locator('[data-target-check-row]', { has: p.locator('.reqs__label', { hasText: 'Admissions test: UCAT' }) });
  assert.equal(await ucat.locator('[data-check-status]').getAttribute('data-check-status'), 'at-risk');
  assert.match(await ucat.innerText(), /Registered, 2027-08-10: not yet taken/);
  const offer = notts.locator('[data-target-check-row]', { has: p.locator('.reqs__label', { hasText: 'A-Level offer' }) });
  assert.equal(await offer.locator('[data-check-status]').getAttribute('data-check-status'), 'met');

  const ox = card(panel, OXFORD_CS).locator(`[data-target-breakdown="${OXFORD_CS}"]`);
  await ox.locator('summary').click();
  const unverified = ox.locator('[data-target-unverified] [data-target-listed]');
  assert.ok(await unverified.count() >= 1);
  const english = ox.locator('[data-target-unverified] [data-target-listed][data-requirement-id$=":englishLanguage"]');
  assert.match(await english.innerText(), /English language/);
  assert.equal(await english.locator('[data-check-status]').count(), 0);
  assert.equal(await english.locator('[data-status]').getAttribute('data-status'), 'partial');   // shown as "Partly verified", never compared
  // Not listed as a check either.
  assert.equal(await ox.locator('[data-target-check-row][data-requirement-id$=":englishLanguage"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('breakdown: "Requirement <id>" opens the entry requirements at that row; keyboard reachable', async () => {
  const { ctx, p, panel, errors } = await openShortlist(seed());
  const notts = card(panel, NOTTINGHAM);
  await details(notts);
  const summary = notts.locator(`[data-target-breakdown="${NOTTINGHAM}"] summary`);
  await summary.focus();
  await p.keyboard.press('Enter');
  assert.equal(await notts.locator(`[data-target-breakdown="${NOTTINGHAM}"]`).evaluate((/** @type {any} */ d) => d.open), true);
  const id = `2027:${NOTTINGHAM}:aLevel`;
  const go = notts.locator(`[data-target-check-row] [data-goto-requirement="${id}"]`).first();
  assert.equal(await go.getAttribute('aria-label'), `Show requirement ${id} in this course’s entry requirements`);
  await go.focus();
  await p.keyboard.press('Enter');
  assert.equal(await notts.locator('details.reqs').evaluate((/** @type {any} */ d) => d.open), true);
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-requirement-id')), id);
  // Chips do not overflow at 375px.
  const wide = await panel.locator('[data-target-check-row]').evaluateAll((/** @type {Element[]} */ els) =>
    els.filter(el => el.scrollWidth > el.clientWidth + 1).length);
  assert.equal(wide, 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
