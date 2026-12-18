// @ts-check
/* global localStorage, courses, switchMode, openFieldOverview, document, getComputedStyle -- used only inside page.evaluate / addInitScript (run in the browser: top-level names of main.js and the data files) */
// End-to-end: the trust layer on the main screens. Altiora's own advice carries
// "Recommendation, not a requirement"; every "Verified" badge sits beside a source
// link; badges are labelled for screen readers; the privacy page is linked from the
// dashboard and the profile; "What this means" opens from the keyboard.
// Run: npm run test:e2e  (set CHROMIUM_PATH if Chromium is not at /opt/pw-browsers/chromium)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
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

const SUBJECTS = ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry'];
const STATE = {
  profile: { stage: 'applying', qualificationSystem: 'UK_A_Level', subjects: SUBJECTS, predictedGrades: Object.fromEntries(SUBJECTS.map(s => [s, 'A'])), interests: [], candidateFields: ['engineering', 'cs'], achievements: [{ id: 'a1', title: 'Robot club', type: 'project', fields: ['engineering'] }], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 13', yearsUntilApplication: 0, yearSetAt: new Date().toISOString() },
  shortlist: ['uk-engineering-cambridge', 'uk-cs-oxford', 'uk-medicine-kcl', 'uk-law-glasgow'], progress: {}, meta: { hasOnboarded: true },
};

/** @param {string} mode */
async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.addInitScript((/** @type {string} */ s) => localStorage.setItem('altiora_state_v1', s), JSON.stringify(STATE));
  await p.goto(`${base}/app.html`);
  // @ts-ignore -- browser globals
  await p.waitForFunction(() => typeof switchMode === 'function' && typeof courses !== 'undefined');
  // @ts-ignore -- browser globals
  if (mode === 'field-overview') await p.evaluate(() => openFieldOverview('engineering', { from: 'strengths' }));
  // @ts-ignore -- browser globals
  else await p.evaluate((/** @type {string} */ m) => switchMode(m), mode);
  await p.waitForTimeout(300);
  return { ctx, p };
}

/** The panel a mode renders into. @param {string} mode */
const panelOf = mode => `#panel-${mode}`;

// Every screen that gives advice, and that advice's label.
const ADVICE_SCREENS = ['home', 'check', 'plan', 'strengths', 'field-overview', 'shortlist', 'applying', 'month', 'story', 'interview', 'summary'];

test('every advice screen labels Altiora\'s advice, each label with a basis link', async () => {
  for (const mode of ADVICE_SCREENS) {
    const { ctx, p } = await open(mode);
    // Strengths gives advice once a strength is picked.
    if (mode === 'strengths') await p.locator('#strengthsGrid [data-strength]').first().click();
    const labels = p.locator(`${panelOf(mode)} [data-recommendation]`);
    assert.ok(await labels.count() > 0, `${mode}: no recommendation label`);
    for (const l of await labels.all()) {
      assert.match(await l.innerText(), /^Recommendation, not a requirement/, mode);
      assert.equal(await l.locator('a[data-source-link]').count(), 1, `${mode}: label without a basis link`);
    }
    await ctx.close();
  }
});

test('"Verified" never shows without a source link beside it; badges are labelled, not colour alone', async () => {
  for (const mode of ['check', 'shortlist']) {
    const { ctx, p } = await open(mode);
    // Open every requirements panel so its rows render.
    // @ts-ignore -- browser globals
    await p.evaluate(() => document.querySelectorAll('details.reqs').forEach((/** @type {any} */ d) => { d.open = true; }));
    const result = await p.evaluate((/** @type {string} */ sel) => Array.from(/** @type {any} */ (document.querySelectorAll(`${sel} .reqs__badge`))).map((/** @type {any} */ b) => ({
      status: b.getAttribute('data-status'),
      role: b.getAttribute('role'),
      label: b.getAttribute('aria-label'),
      text: (b.textContent ?? '').trim(),
      source: !!b.closest('.reqs__meta, [data-record-trust], [data-target-check], .reqs__row, li')?.querySelector('a[data-source-link]'),
    })), panelOf(mode));
    assert.ok(result.length > 0, `${mode}: no badges`);
    for (const b of result) {
      assert.equal(b.role, 'img', mode);
      assert.match(b.label ?? '', /^Verification status: /, mode);
      assert.ok(b.text.length > 0, `${mode}: badge with no text`);
      if (b.status === 'verified') assert.ok(b.source, `${mode}: verified without a source`);
    }
    await ctx.close();
  }
});

test('the privacy page is linked from the dashboard and the profile', async () => {
  for (const mode of ['home', 'profile']) {
    const { ctx, p } = await open(mode);
    const link = p.locator(`${panelOf(mode)} [data-privacy-note] a[href="privacy.html#never-sent"]`);
    assert.equal(await link.count(), 1, mode);
    await ctx.close();
  }
  const page = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  assert.match(page, /id="never-sent"/);
  assert.match(page, /id="export"/);
});

test('"What this means" opens from the keyboard and is reachable by Tab', async () => {
  const { ctx, p } = await open('shortlist');
  const summary = p.locator('#panel-shortlist [data-what-this-means] > summary').first();
  await summary.focus();
  assert.equal(await summary.evaluate((/** @type {any} */ el) => el === document.activeElement), true);
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('#panel-shortlist [data-what-this-means]').first().evaluate((/** @type {any} */ d) => d.open), true);
  // A visible focus indicator: the focused summary has an outline or a box shadow.
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Tab');
  const ring = await summary.evaluate((/** @type {any} */ el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; });
  assert.ok(ring, 'no visible focus indicator');
  await ctx.close();
});

test('the planner and field overview state counts from checked records, never "most courses"', async () => {
  for (const mode of ['plan', 'field-overview']) {
    const { ctx, p } = await open(mode);
    const text = await p.locator(panelOf(mode)).innerText();
    assert.doesNotMatch(text, /required together for most courses|typically ask for around|Typically needs/i, mode);
    assert.match(text, /checked course/, mode);
    await ctx.close();
  }
});
