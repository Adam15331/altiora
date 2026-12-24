// @ts-check
/* global window, document, localStorage, CSS, HTMLSelectElement, AltioraState, AltioraDiscover, switchMode */
/* ═══════════════════════════════════════════════════════════════
 * Menus close once something is chosen (docs/redesign.md, "Menus").
 * On an iPhone or iPad, WebKit opens a select's menu whenever a script
 * focuses it. Chromium doesn't, so `likeAnIphone` stands in for that rule.
 * ═══════════════════════════════════════════════════════════════ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unfold } from './nav.mjs';
import { createRequire } from 'node:module';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const { chromium } = createRequire(import.meta.url)('playwright-core');
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' });
const srv = createServer(async (q, res) => {
  const f = normalize(decodeURIComponent(new URL(q.url || '/', 'http://x').pathname)).replace(/^([/\\])+/, '') || 'index.html';
  try { const b = await readFile(join(ROOT, f)); res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
/** @type {any} */ let browser;
let base = '';
before(async () => {
  await new Promise(r => { srv.listen(0, () => r(null)); });
  base = `http://localhost:${/** @type {any} */ (srv.address()).port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
});
after(async () => { await browser?.close(); srv.close(); });

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const student = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => ({ schemaVersion: 8,
  profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries(MATHS.map(s => [s, 'B'])), candidateFields: ['engineering'], yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-01T09:00:00Z', ...profile },
  shortlist: [], meta: { hasOnboarded: true }, ...rest });

/** @param {any} state @param {{on?: string, route?: (r: any) => any, iphone?: boolean}} [o] */
async function open(state, { on = '2026-12-23', route, iphone = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true }), errors = /** @type {string[]} */ ([]);
  await ctx.route('**/*', (/** @type {any} */ r) => (!r.request().url().startsWith(base) ? r.abort() : route ? route(r) : r.continue()));
  const p = await ctx.newPage();
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.clock.setFixedTime(new Date(`${on}T09:00:00Z`));
  if (state) await p.addInitScript((/** @type {string} */ s) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', s); }, JSON.stringify(state));
  if (iphone) await p.addInitScript(likeAnIphone);
  return { p, errors, close: () => ctx.close() };
}

/** Counts a menu as open when a script focuses its select, as WebKit does on an iPhone. */
function likeAnIphone() {
  const w = /** @type {any} */ (window), had = CSS.supports.bind(CSS), focus = HTMLSelectElement.prototype.focus;
  CSS.supports = (/** @type {any[]} */ ...a) => (a[0] === '-webkit-touch-callout' ? true : /** @type {any} */ (had)(...a));
  w.__opened = [];
  HTMLSelectElement.prototype.focus = function (o) { w.__opened.push(this.id || this.outerHTML.slice(0, 90)); focus.call(this, o); };
}
const SAVED = ['uk-engineering-cambridge', 'uk-electrical-imperial', 'uk-engineering-manchester'];
const full = () => student({ testPlans: [{ id: 't1', test: 'SAT', status: 'planned', targetDate: '' }] }, { shortlist: SAVED });
const PANELS = ['check', 'plan', 'whatif', 'compare', 'shortlist', 'timeline', 'progress', 'profile', 'applying', 'checkin'];
/** Opens a panel with every section unfolded, and names its menus. @param {any} p @param {string} mode @returns {Promise<string[]>} */
const show = (p, mode) => p.evaluate((/** @type {string} */ m) => {
  if (/** @type {any} */ (window).__at !== m) { switchMode(m); if (m === 'check') AltioraDiscover.edit(true); /** @type {any} */ (window).__at = m; }
  document.querySelectorAll(`#panel-${m} details`).forEach(d => { /** @type {any} */ (d).open = true; });
  return Array.from(document.querySelectorAll(`#panel-${m} select`)).filter(e => e.getClientRects().length && !(/** @type {any} */ (e).disabled) && /** @type {any} */ (e).options.length > 1)
    .map(e => (e.id ? `#${CSS.escape(e.id)}` : `select[data-grade-subject="${/** @type {any} */ (e).dataset.gradeSubject}"]`)).filter(s => !s.includes('undefined'));
}, mode);

test('on an iPhone, no menu opens again after a choice, on any screen', async () => {
  const { p, errors, close } = await open(full(), { iphone: true });
  await p.goto(base + '/app.html');
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  let used = 0;
  for (const mode of PANELS) for (const sel of await show(p, mode)) {
    await show(p, mode);
    const at = p.locator(`#panel-${mode} ${sel}`);
    if (!await at.count()) continue;   // an earlier choice took this one away
    const was = await at.evaluate((/** @type {any} */ e) => { /** @type {any} */ (window).__opened = []; const o = [...e.options].findIndex((x, i) => i !== e.selectedIndex && !x.disabled && x.value); if (o < 0) return null; e.selectedIndex = o; e.dispatchEvent(new Event('change', { bubbles: true })); return o; });
    if (was === null) continue;
    used++;
    assert.deepEqual(await p.evaluate(() => /** @type {any} */ (window).__opened), [], `${mode} ${sel} opened its menu again`);
  }
  assert.ok(used >= 35, `${used} menus were used`);
  // The place on the page is kept: the focus is on the box around the menu that was used.
  await p.evaluate(() => switchMode('check'));
  await p.locator('#countryFilter').evaluate((/** @type {any} */ e) => { e.selectedIndex = 1; e.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await p.evaluate(() => document.activeElement?.querySelector('select')?.id), 'countryFilter');
  // "Set your year" elsewhere brings the year menu into view, closed.
  await p.evaluate(() => { switchMode('story'); window.scrollTo(0, 0); const b = document.createElement('button'); b.dataset.stmtOpenProfile = ''; document.querySelector('#panel-story')?.append(b); /** @type {any} */ (window).__opened = []; b.click(); });
  await p.waitForFunction(() => { const r = /** @type {any} */ (document.querySelector('#pfYear')).getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
  assert.deepEqual(await p.evaluate(() => [document.activeElement?.querySelector('select')?.id, /** @type {any} */ (window).__opened]), ['pfYear', []]);
  // Adding a test puts the student back at the menu without opening it.
  await show(p, 'profile');
  await p.evaluate(() => { /** @type {any} */ (window).__opened = []; });
  await (await unfold(p.locator('[data-test-add]'))).click();
  assert.deepEqual(await p.evaluate(() => /** @type {any} */ (window).__opened), []);
  assert.deepEqual(errors, []);
  await close();
});

test('with a keyboard, a menu keeps the focus after a choice, so the next arrow key still works', async () => {
  const { p, errors, close } = await open(full());
  await p.goto(base + '/app.html');
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  for (const [mode, id] of [['check', 'fieldFilter'], ['check', 'countryFilter'], ['whatif', 'tg-field'], ['timeline', 'planGroup'], ['timeline', 'ga-plan-min'], ['progress', 'gi-field'], ['profile', 'pfSystem'], ['profile', 'pfYear'], ['shortlist', 'tag-uk-engineering-cambridge']]) {
    await show(p, mode);
    if (id === 'planGroup') await p.locator('[data-g="more-views"]').click();
    const at = p.locator(`#${id}`), was = await at.evaluate((/** @type {any} */ e) => e.selectedIndex);
    await at.focus();
    await p.keyboard.press(was ? 'ArrowUp' : 'ArrowDown');
    await p.waitForFunction((/** @type {any[]} */ [i, w]) => /** @type {any} */ (document.getElementById(i))?.selectedIndex !== w, [id, was]);
    assert.equal(await p.evaluate(() => document.activeElement?.id), id, `${id} lost the focus`);
  }
  assert.deepEqual(errors, []);
  await close();
});

test('choosing an entry year closes the list, and arrow keys do not', async () => {
  const { p, errors, close } = await open(null);
  await p.goto(base + '/app.html');
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  await p.locator('#reasonCards button').filter({ hasText: 'grades' }).first().tap();
  await p.locator('#systemCards button').first().tap();
  await p.locator('#yearCards button').filter({ hasText: 'Year 12' }).tap();
  const list = p.locator('.alt-year'), head = list.locator('summary'), isOpen = () => list.evaluate((/** @type {any} */ e) => e.open), on = () => p.evaluate(() => document.activeElement?.tagName);
  await head.tap();
  assert.equal(await isOpen(), true);
  await list.getByRole('radio', { name: '2029' }).tap();
  assert.equal(await isOpen(), false);
  assert.match(await head.innerText(), /2029/);
  assert.equal(await on(), 'SUMMARY');
  // Choosing the year that is already chosen closes it too.
  await head.click();
  await list.getByRole('radio', { name: '2029' }).click();
  assert.equal(await isOpen(), false);
  // Arrow keys look through the years. Space or Escape closes the list.
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  await p.keyboard.press('ArrowRight');
  assert.equal(await isOpen(), true);
  assert.match(await head.innerText(), /not sure yet/);
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Space');
  assert.equal(await isOpen(), false);
  assert.equal(await on(), 'SUMMARY');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Escape');
  assert.equal(await isOpen(), false);
  assert.match(await head.innerText(), /2029/);
  await p.getByRole('button', { name: 'See my next step' }).tap();
  await p.waitForFunction(() => AltioraState.getProfile().entryYear === 2029);
  assert.deepEqual(errors, []);
  await close();
});

test('up to three fields can be chosen in Compare subjects, so that list stays open', async () => {
  const { p, errors, close } = await open(full());
  await p.goto(base + '/app.html');
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  await p.evaluate(() => switchMode('plan'));
  const list = p.locator('#panel-plan .alt-fieldpick'), picked = () => list.locator('input:checked').count();
  await list.locator('summary').tap();
  const had = await picked();
  for (let k = 1; had + k <= 3; k++) {
    await list.locator('input:not(:checked)').first().tap();
    assert.equal(await picked(), had + k);
    assert.equal(await list.evaluate((/** @type {any} */ e) => e.open), true);
  }
  assert.deepEqual(errors, []);
  await close();
});
