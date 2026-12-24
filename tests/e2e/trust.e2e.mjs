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
  profile: { stage: 'applying', qualificationSystem: 'UK_A_Level', subjects: SUBJECTS, predictedGrades: Object.fromEntries(SUBJECTS.map(s => [s, 'A'])), interests: [], candidateFields: ['engineering', 'cs'], achievements: [{ id: 'a1', title: 'Robot club', type: 'project', fields: ['engineering'] }], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 13', yearsUntilApplication: 0, yearSetAt: '2026-10-01T09:00:00.000Z' },
  shortlist: ['uk-engineering-cambridge', 'uk-cs-oxford', 'uk-medicine-kcl', 'uk-law-glasgow'], progress: {}, meta: { hasOnboarded: true },
};

// The page clock is fixed: official dates belong to 2027 entry.
const TODAY = new Date('2026-12-22T12:00:00Z');

/** @param {string} mode @param {object} [extra]  more saved state */
async function open(mode, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.clock.setFixedTime(TODAY);
  await p.addInitScript((/** @type {string} */ s) => localStorage.setItem('altiora_state_v1', s), JSON.stringify({ ...STATE, ...extra }));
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

/** Opens the requirements and sources of every course shown. @param {any} p */
async function openRows(p) {
  await p.locator('[data-course-more]:visible').first().waitFor();
  await p.locator('.panel:not(.hidden) [data-course-more]').evaluateAll((/** @type {any[]} */ l) => l.forEach(d => { d.open = true; }));
  await p.waitForFunction(() => Array.from(document.querySelectorAll('.panel:not(.hidden) [data-course-more]')).every(d => d.querySelector('[data-assessment-text]')));
}
/** The panel a mode renders into. @param {string} mode */
const panelOf = mode => `#panel-${mode}`;

// Every screen that gives advice, and that advice's label.
const ADVICE_SCREENS = ['home', 'check', 'plan', 'strengths', 'field-overview', 'shortlist', 'applying', 'timeline', 'story', 'interview', 'summary'];

test('every advice screen labels Altiora\'s advice, each label with a basis link', async () => {
  for (const mode of ADVICE_SCREENS) {
    // Check states facts (course-assessment.js). It gives advice only where a course lists no required subjects and the student takes none its field usually builds on.
    const { ctx, p } = await open(mode, mode === 'check' ? { profile: { ...STATE.profile, subjects: ['History', 'English Literature', 'Politics'], predictedGrades: { History: 'B', 'English Literature': 'B', Politics: 'B' } } } : {});
    if (mode === 'check') await openRows(p);
    if (mode === 'check') assert.deepEqual(await p.locator('#panel-check [data-advice]').evaluateAll((/** @type {Element[]} */ els) => els.filter(e => !e.querySelector('[data-recommendation]')).map(e => e.outerHTML.slice(0, 120))), [], 'advice without its label');
    // Strengths gives advice once a strength is picked.
    if (mode === 'strengths') await p.locator('#panel-strengths [data-strength]').first().click();
    const labels = p.locator(`${panelOf(mode)} [data-recommendation]`);
    assert.ok(await labels.count() > 0, `${mode}: no recommendation label`);
    await p.locator(`${panelOf(mode)} details`).evaluateAll((/** @type {any[]} */ all) => all.forEach(d => { d.open = true; }));   // some advice is one tap away
    for (const l of await labels.all()) {
      assert.match(await l.innerText(), /^Recommendation, not a requirement/, mode);
      assert.equal(await l.locator('a[data-source-link]').count(), 1, `${mode}: label without a basis link`);
    }
    await ctx.close();
  }
});

test('"Verified" never shows without a source link beside it; badges are labelled, not colour alone', async () => {
  for (const mode of ['home', 'check', 'shortlist', 'timeline']) {
    const { ctx, p } = await open(mode);
    if (mode === 'check') await openRows(p);
    // Open every requirements panel so its rows render.
    // @ts-ignore -- browser globals
    await p.evaluate(() => document.querySelectorAll('details.reqs').forEach((/** @type {any} */ d) => { d.open = true; }));
    const result = await p.evaluate((/** @type {string} */ sel) => Array.from(/** @type {any} */ (document.querySelectorAll(`${sel} .reqs__badge`))).map((/** @type {any} */ b) => ({
      status: b.getAttribute('data-status'),
      role: b.getAttribute('role'),
      label: b.getAttribute('aria-label'),
      text: (b.textContent ?? '').trim(),
      source: !!b.closest('.reqs__meta, [data-record-trust], [data-target-check], .reqs__row, li')?.querySelector('a[data-source-link]'),
      date: !!b.closest('[data-date-row], .reqs__meta, [data-record-trust], .reqs__row, li')?.querySelector('[data-last-checked] time'),
    })), panelOf(mode));
    assert.ok(result.length > 0, `${mode}: no badges`);
    for (const b of result) {
      assert.equal(b.role, 'img', mode);
      assert.match(b.label ?? '', /^Verification status: /, mode);
      assert.ok(b.text.length > 0, `${mode}: badge with no text`);
      if (b.status === 'verified') assert.ok(b.source && b.date, `${mode}: verified without a source or last-checked date`);
    }
    await ctx.close();
  }
});

test('the advice itself sits in a labelled section, not just somewhere on the same screen', async () => {
  const { ctx, p } = await open('shortlist');
  const advice = p.locator('#panel-shortlist section[aria-labelledby="listHead"]');
  assert.match(await advice.locator('h2 + p').innerText(), /\S/);
  assert.equal(await advice.locator('[data-recommendation] a[data-source-link]').count(), 1);
  await ctx.close();
});

test('every test row in Applying has a last-checked date and an official page', async () => {
  const { ctx, p } = await open('applying');
  const rows = await p.locator('#panel-applying [data-app-row]').evaluateAll((/** @type {any[]} */ els) => els.filter(e => /^(Register for|Sit|Did you (register for|sit)) /.test(e.querySelector('.alt-row__title')?.textContent ?? ''))
    .map(e => ({ date: !!e.querySelector('[data-last-checked] time'), official: /https:\/\/(www\.ucat|esat-tmua|lnat|www\.ocr)/.test(Array.from(e.querySelectorAll('a')).map((/** @type {any} */ a) => a.href).join(' ')) })));
  assert.equal(rows.length, 4, 'four tests, a row each');
  for (const r of rows) assert.deepEqual(r, { date: true, official: true });
  await ctx.close();
});

test('deadlines: an official date has a badge, source and date; the student\'s own is never "Verified"', async () => {
  const { ctx, p } = await open('timeline', { deadlines: [{ id: 'd1', title: 'Reference', date: '2027-01-05', courseId: 'uk-law-glasgow', done: false }] });
  await p.click('[data-g="view"][data-id="all"]');
  const rows = await p.locator('#panel-timeline [data-date-row]').evaluateAll((/** @type {any[]} */ els) => els.map(e => ({
    type: e.dataset.sourceType, status: e.querySelector('.reqs__badge')?.dataset.status, date: !!e.querySelector('[data-last-checked] time'), source: !!e.querySelector('a[data-source-link]'), text: e.textContent })));
  assert.ok(rows.some(r => r.type === 'official') && rows.some(r => r.type === 'student'));
  for (const r of rows) {
    assert.equal(r.status, r.type === 'official' ? 'verified' : 'unverified');
    assert.equal(r.date, r.type === 'official');
    assert.match(r.text ?? '', r.type === 'official' ? /Official date/ : /Your own date|added by you/);
    if (r.type === 'official') assert.ok(r.source);
  }
  await ctx.close();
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
  await openRows(p);
  await p.locator('#panel-shortlist details.reqs').first().evaluate((/** @type {any} */ d) => { d.open = true; });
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

test('comparing subjects and a field’s page say what their counts come from, never "most courses"', async () => {
  for (const mode of ['plan', 'field-overview']) {
    const { ctx, p } = await open(mode);
    const text = await p.locator(panelOf(mode)).innerText();
    assert.doesNotMatch(text, /required together for most courses|typically ask for around|Typically needs/i, mode);
    assert.match(text, mode === 'plan' ? /Counts come from the requirements Altiora holds/ : /checked course/, mode);
    // Said beside the numbers, not only at the foot of the page.
    if (mode === 'plan') assert.match(await p.locator('#panel-plan [data-trade]').innerText(), /Some are only partly checked/);
    await ctx.close();
  }
});
