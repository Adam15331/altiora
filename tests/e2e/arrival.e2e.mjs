// @ts-check
/* global AltioraState, switchMode, document, window, getComputedStyle -- used only inside page.evaluate (runs in the browser) */
/* End-to-end: a student arrives from a public course, university or field page.
 * They keep what they came for through the questions, a refresh, Back and a
 * visit cut short; nothing is saved for them; someone with a plan goes straight
 * to their own comparison. Also: the summary on paper, and questions that lead
 * with the safe answer.
 *
 *   node --test tests/e2e/arrival.e2e.mjs */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' });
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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const Y12 = { profile: { qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries(MATHS.map(s => [s, 'B'])), yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: new Date().toISOString() }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'] };

/** @param {(p: any, errors: string[]) => Promise<void>} run @param {object | null} [plan] */
async function visit(run, plan = null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await ctx.route(/cloudflare/, (/** @type {any} */ r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  if (plan) { await p.goto(`${base}/app.html`); await ready(p); await p.evaluate((/** @type {any} */ x) => { AltioraState.setProfile(x.profile); x.shortlist.forEach((/** @type {string} */ id) => AltioraState.addToShortlist(id)); }, plan); }
  await run(p, errors);
  assert.deepEqual(errors, []);
  await ctx.close();
}
const ready = (/** @type {any} */ p) => p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
const open = async (/** @type {any} */ p, /** @type {string} */ path) => { await p.goto(`${base}/${path}`); await ready(p); };
const step = (/** @type {any} */ p) => p.locator('.alt-ask:not(.hidden) .alt-step').first().innerText();
const h1 = (/** @type {any} */ p) => p.locator('.panel:not(.hidden) h1').first().innerText();
const kept = (/** @type {any} */ p) => p.evaluate(() => { const s = AltioraState.getState(); return { shortlist: s.shortlist, fields: s.profile.candidateFields ?? [], from: s.profile.arrivedFrom ?? null }; });
async function answer(/** @type {any} */ p) {
  for (const s of MATHS) await p.click(`#subjectPicker label:has(input[value="${s}"])`);
  await p.selectOption('#gradeSetAll', 'A');
  await p.click('#subjectOnboardContinue');
}

test('from a course page: three questions, then that course, and it is not saved for the student', () => visit(async p => {
  await p.goto(`${base}/courses/uk-maths-durham.html`);
  await p.locator('main a[href*="course=uk-maths-durham"]').first().click();
  await ready(p);
  assert.equal(await step(p), 'Step 1 of 3');
  assert.match(await p.locator('#arrivalLine').innerText(), /Mathematics.*Durham/);
  await p.click('[data-system="UK_A_Level"]');
  await p.reload(); await ready(p);
  assert.equal(await step(p), 'Step 2 of 3', 'a refresh keeps the place');
  await p.click('#navBack');
  assert.equal(await step(p), 'Step 1 of 3', 'Back goes one question back, after a refresh too');
  await p.click('[data-system="UK_A_Level"]');
  await p.click('[data-year-label="Year 12"]');
  assert.equal(await step(p), 'Step 3 of 3');
  // The tab was closed. The student comes back later without the link.
  await open(p, 'app.html');
  assert.match(await p.locator('#arrivalLine').innerText(), /Mathematics.*Durham/, 'a visit cut short keeps the course');
  await answer(p);
  assert.match(await h1(p), /Mathematics/);
  assert.match(await p.locator('#panel-course').innerText(), /Durham University/);
  assert.deepEqual(await kept(p), { shortlist: [], fields: [], from: null });
  await p.reload(); await ready(p);
  assert.match(await h1(p), /Mathematics/, 'a refresh stays on the course');
  await p.click('#panel-course [data-g="save"]');
  assert.deepEqual((await kept(p)).shortlist, ['uk-maths-durham'], 'the student saves it');
}));

test('from a university or a field page: the questions, then that university’s courses or that field', async () => {
  await visit(async p => {
    await open(p, 'app.html?university=durham-university');
    await p.click('[data-system="UK_A_Level"]'); await p.click('[data-year-label="Year 12"]'); await answer(p);
    const names = await p.locator('#panel-check .alt-course, #panel-check [data-course]').allInnerTexts();
    assert.ok(names.length > 0 && names.every((/** @type {string} */ t) => /Durham/.test(t)), 'only that university');
    assert.deepEqual((await kept(p)).shortlist, []);
  });
  await visit(async p => {
    await open(p, 'app.html?guide=engineering');
    await p.click('[data-system="UK_A_Level"]'); await p.click('[data-year-label="Year 12"]'); await answer(p);
    assert.deepEqual(await p.evaluate('[state.mode, ...state.selectedCategories]'), ['check', 'engineering']);
    assert.deepEqual(await kept(p), { shortlist: [], fields: [], from: null }, 'the field is shown, not chosen for them');
  });
});

test('with a plan already: straight to the comparison, nothing added, and Back works', () => visit(async p => {
  await open(p, 'app.html?course=uk-maths-durham');
  assert.equal(await p.locator('.alt-ask:not(.hidden)').count(), 0);
  assert.match(await h1(p), /Mathematics/);
  assert.match(await p.locator('#panel-course').innerText(), /BBB/);
  assert.deepEqual((await kept(p)).shortlist, Y12.shortlist);
  await p.click('[data-dest="home"]'); await p.goBack();
  assert.match(await h1(p), /Mathematics/);
}, Y12));

test('an address that names nothing real opens the ordinary first question or Home', async () => {
  for (const q of ['course=not-a-course', 'course=%3Cscript%3E', 'university=nowhere', 'guide=alchemy', 'course=us-medicine-harvard'])
    await visit(async p => { await open(p, `app.html?${q}`); assert.equal(await p.locator('.alt-ask:not(.hidden)').count(), 1, q); assert.equal((await kept(p)).from, null, q); });
  await visit(async p => { await open(p, 'app.html?course=not-a-course'); assert.equal(await p.locator('#panel-home:not(.hidden)').count(), 1); }, Y12);
});

test('Profile: a link to one thing opens that editor; subjects open their own and come back', () => visit(async p => {
  await open(p, 'app.html');
  await p.evaluate(() => switchMode('profile'));
  assert.equal(await p.locator('#panel-profile .pf-row[open]').count(), 0, 'what is known comes first, with every editor closed');
  assert.match(await p.locator('[data-pf="school"] > summary').innerText(), /Year 12 · A-Levels/);
  await p.click('[data-profile-subjects]');
  await p.locator('#subjectOnboard:not(.hidden)').waitFor();
  assert.equal(await p.locator('#subjectPicker input:checked').count(), 3);
  await p.click('#subjectOnboardContinue');
  assert.equal(await h1(p), 'Your profile');
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.openProfile = 'entry'; b.id = 'tmpLink'; switchMode('home'); document.querySelector('#panel-home')?.append(b); b.click(); });
  assert.equal(await p.locator('[data-pf="entry"][open]').count(), 1);
  assert.equal(await p.evaluate(() => document.activeElement?.closest('[data-pf]')?.getAttribute('data-pf')), 'entry');
}, Y12));

test('deleting the plan: the safe answer is first, focused and the only filled button', () => visit(async p => {
  await open(p, 'app.html');
  await p.evaluate(() => switchMode('profile'));
  await p.click('#panel-profile [data-plan-erase]');
  const look = await p.evaluate(() => Array.from(document.querySelectorAll('#planDialog .alt-dialog__actions button')).map(b => ({ text: b.textContent, fill: getComputedStyle(b).backgroundColor, focus: b === document.activeElement })));
  assert.deepEqual(look.map((/** @type {any} */ b) => [b.text, b.focus]), [['Keep my plan', true], ['Delete everything', false]]);
  assert.equal(look[1].fill, 'rgba(0, 0, 0, 0)');
  assert.notEqual(look[0].fill, look[1].fill);
  await p.keyboard.press('Escape');
  assert.deepEqual((await kept(p)).shortlist, Y12.shortlist);
}, Y12));

test('the summary on paper: no menus or buttons, offers whole, every page used, A4 and US Letter', () => visit(async p => {
  await open(p, 'app.html');
  await p.evaluate(() => switchMode('summary'));
  await p.emulateMedia({ media: 'print' });
  const seen = await p.evaluate(() => Array.from(document.querySelectorAll('button, nav, .alt-foot, .sum__bar')).filter(e => e.getClientRects().length).length);
  assert.equal(seen, 0);
  for (const [w, pages] of [[794, 'A4'], [816, 'Letter']]) {
    await p.setViewportSize({ width: Number(w), height: 1100 });
    const offers = await p.evaluate(() => Array.from(document.querySelectorAll('.sum__offer strong')).map(e => ({ t: e.textContent, lines: e.getClientRects().length })));
    assert.deepEqual(offers, [{ t: 'A*A*A', lines: 1 }, { t: 'A*A*A', lines: 1 }], `offers on ${pages}`);
    const pdf = await p.pdf({ format: String(pages) });
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length, 1, `two courses fit one ${pages} page`);
  }
  // Private things stay out, and the page says so.
  await p.emulateMedia({ media: 'screen' });
  await p.evaluate(() => { AltioraState.setNotes('PRIVATE-NOTE'); AltioraState.setCurrentGrade('Physics', 'A*'); switchMode('home'); switchMode('summary'); });
  assert.doesNotMatch(await p.locator('.sum__page').innerText(), /PRIVATE-NOTE|A\*$/m);
  assert.match(await p.locator('.sum__bar').innerText(), /Your notes, current grades, story and statement drafts are not in it/);
}, Y12));

test('every university page fits a 320px screen, also where grades are a range', () => visit(async p => {
  await p.setViewportSize({ width: 320, height: 700 });
  const pages = (await readdir(join(ROOT, 'universities'))).filter(f => f.endsWith('.html')), wide = [];
  for (const f of pages) {
    await p.goto(`${base}/universities/${f}`, { waitUntil: 'domcontentloaded' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth) - 320;
    if (over > 0) wide.push(`${f}: ${over}px`);
  }
  assert.deepEqual(wide, []);
}, null));
