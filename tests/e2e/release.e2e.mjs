// @ts-check
/* global window, document, localStorage, AltioraState, switchMode */
/* ═══════════════════════════════════════════════════════════════
 * The release audit (docs/release-readiness.md): faults found by walking
 * through Altiora as a student, each kept here so it can't come back.
 * ═══════════════════════════════════════════════════════════════ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { go, unfold } from './nav.mjs';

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

/** @param {any} state @param {{on?: string, route?: (r: any) => any}} [o] */
async function open(state, { on = '2026-12-23', route } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 } }), errors = /** @type {string[]} */ ([]);
  await ctx.route('**/*', (/** @type {any} */ r) => (!r.request().url().startsWith(base) ? r.abort() : route ? route(r) : r.continue()));
  const p = await ctx.newPage();
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.clock.setFixedTime(new Date(`${on}T09:00:00Z`));
  if (state) await p.addInitScript((/** @type {string} */ s) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', s); }, JSON.stringify(state));
  return { p, errors, close: () => ctx.close() };
}
const planned = (/** @type {any} */ p) => p.evaluate(() => AltioraState.getPlanItems().filter((/** @type {any} */ i) => !i.done && i.status === 'open').map((/** @type {any} */ i) => i.text));
/** The date under each step on Home, in the order shown. @param {any} p */
const homeDates = (/** @type {any} */ p) => p.evaluate(() => Array.from(document.querySelectorAll('#panel-home [data-advice]')).map(e => {
  const id = e.querySelector('[data-g="advice"]')?.getAttribute('data-id'), t = AltioraState.getPlanItems().filter((/** @type {any} */ i) => i.priorityKey === id && !i.done && i.status === 'open');
  return t[0]?.dueDate ?? '';
}).filter(Boolean));

test('a page that is slow to load says it is opening, and then opens', async () => {
  /** @type {() => void} */ let release = () => {};
  const held = new Promise(r => { release = () => r(null); });
  const { p, errors, close } = await open(student(), { route: async r => { if (/counsel\.js/.test(r.request().url())) await held; return r.continue(); } });
  await p.goto(base + '/app.html', { waitUntil: 'commit' });
  await p.locator('#pageOpening', { hasText: 'Opening Altiora' }).waitFor();
  release();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  assert.equal(await p.locator('#pageOpening').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});
test('a file that doesn’t arrive is said, the saved plan is untouched, and trying again works', async () => {
  for (const file of ['state.js', 'counsel.js', 'main.js', 'opportunities.js']) {
    let broken = true;
    const { p, close } = await open(student({}, { shortlist: ['uk-engineering-cambridge'] }), { route: r => (broken && r.request().url().includes(`/${file}`) ? r.abort() : r.continue()) });
    await p.goto(base + '/app.html');
    const box = p.locator('#pageOpening[role="alert"]');
    await box.waitFor();
    assert.match(await box.innerText(), /didn’t finish opening[\s\S]*still on this device/, file);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('altiora_state_v1') ?? '{}').shortlist[0]), 'uk-engineering-cambridge');
    broken = false;
    await box.locator('button').click();
    await p.locator('#panel-home:not(.hidden)').waitFor();
    assert.equal(await p.locator('#pageOpening').count(), 0, file);
    await close();
  }
});
test('a course is found by its words in any order, and by the initials students use', async () => {
  const { p, errors, close } = await open(student());
  await p.goto(base + '/app.html');
  await go(p, 'universities', 'check');
  for (const [q, name] of [['cambridge engineering', 'Engineering'], ['engineering cambridge', 'Engineering'], ['lse economics', 'Economics'], ['nus computer', 'Comput'], ['kings law', 'Law']]) {
    await p.fill('#resultSearchInput', q);
    assert.match(await p.locator('#courseGrid .alt-course').first().innerText(), new RegExp(name), q);
  }
  // Saved from its row: the row says so, and the search is still there on the way back.
  await p.fill('#resultSearchInput', 'cambridge engineering');
  const save = p.locator('#courseGrid [data-course="uk-engineering-cambridge"] [data-g="save"]');
  await save.click();
  assert.deepEqual([await save.innerText(), await save.getAttribute('aria-pressed')], ['Saved ✓', 'true']);
  await go(p, 'universities', 'shortlist');
  await p.locator('[data-target-row="uk-engineering-cambridge"]').waitFor();
  await go(p, 'universities', 'check');
  assert.equal(await p.inputValue('#resultSearchInput'), 'cambridge engineering');
  assert.deepEqual(errors, []);
  await close();
});
test('a second test score gives one set of steps, not two', async () => {
  const a = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ total) => ({ id, test: 'SAT', official: false, date, version: '', total, sections: {}, weak: '', note: '' });
  const s = student({ testPlans: [{ id: 't', test: 'SAT', status: 'considering', targetDate: '' }], attempts: [a('one', '2026-12-10', 990)] });
  const { p, errors, close } = await open(s);
  await p.goto(base + '/app.html');
  await p.locator('#panel-home [data-advice]').first().waitFor();
  assert.ok((await planned(p)).includes('Review your SAT mistakes by topic'));
  await p.evaluate(x => { AltioraState.addRecord('attempts', x); switchMode('home'); }, a('two', '2026-12-23', 1240));
  await p.reload();
  const list = await planned(p);
  assert.ok(list.includes('Review your SAT mistakes by topic'));
  assert.deepEqual(list.filter((/** @type {string} */ x, /** @type {number} */ i) => list.indexOf(x) !== i), []);
  assert.deepEqual(errors, []);
  await close();
});
test('Year 13: the first step is not dated after the next, and a missed closing date leads to what is still possible', async () => {
  const s = student({ yearGroup: 'Year 13', yearsUntilApplication: 0 }, { shortlist: ['uk-electrical-imperial'], deadlines: [{ id: 's', title: 'School reference deadline', date: '2027-01-08', courseId: null, done: false, owner: 'school' }] });
  const { p, errors, close } = await open(s);
  await p.goto(base + '/app.html');
  await p.locator('#panel-home [data-advice]').first().waitFor();
  const keys = await p.locator('#panel-home [data-advice]').evaluateAll((/** @type {Element[]} */ l) => l.map(e => e.getAttribute('data-advice') ?? '')), at = (/** @type {string} */ k) => keys.findIndex((/** @type {string} */ x) => x.startsWith(k));
  assert.ok(at('apply:') >= 0 && (at('submit:') < 0 || at('apply:') < at('submit:')), `the reference and the draft before sending: ${keys.join()}`);
  const d = await homeDates(p);
  assert.ok(d.length > 1 && d.every((/** @type {string} */ x) => d[0] <= x), d.join());
  await p.evaluate(() => AltioraState.setAnswer('applied:UK:2027', 'no'));
  await p.clock.setFixedTime(new Date('2027-01-20T09:00:00Z'));
  await p.reload();
  await p.locator('#panel-home [data-advice^="missed:"]').first().waitFor();
  assert.match(await p.locator('#panel-home [data-advice]').first().getAttribute('data-advice') ?? '', /^missed:/);
  assert.doesNotMatch(await p.locator('#panel-home').innerText(), /Next milestone:?\s+Hear back/);
  assert.deepEqual(errors, []);
  await close();
});
test('the first visit works from the keyboard alone, and each screen starts at its heading', async () => {
  const { p, errors, close } = await open(null);
  await p.goto(base + '/index.html');
  const text = () => p.evaluate(() => { const e = /** @type {HTMLElement} */ (document.activeElement); return (e.innerText || e.closest('label')?.innerText || e.getAttribute('aria-label') || '').trim(); });
  const tabTo = async (/** @type {RegExp} */ re) => { for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (re.test(await text())) return; } throw new Error(`Tab never reached ${re}`); };
  const heading = () => p.waitForFunction(() => document.activeElement?.tagName === 'H1');
  await tabTo(/^Find my path/); await p.keyboard.press('Enter');
  await p.locator('#reasonSelect:not(.hidden)').waitFor();
  for (const re of [/^Find universities/, /A-Levels/, /^Year 12/]) { await tabTo(re); await p.keyboard.press('Enter'); await heading(); }
  await tabTo(/^Engineering/); await p.keyboard.press('Space');
  for (let i = 0; i < 40 && await p.evaluate(() => /** @type {any} */ (document.activeElement).type !== 'submit'); i++) await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await p.locator('#panel-home [data-next]').waitFor();
  await heading();
  assert.match(await text(), /Your journey/);
  assert.deepEqual(errors, []);
  await close();
});
test('another qualification asks for its own subjects, and switching back brings the first ones back', async () => {
  const { p, errors, close } = await open(student({}, { shortlist: ['uk-engineering-cambridge'] }));
  await p.goto(base + '/app.html');
  await p.evaluate(() => switchMode('profile'));
  const pick = async (/** @type {string} */ v) => { const l = p.locator('#panel-profile select', { has: p.locator('option[value="HK_DSE"]') }).first(); await unfold(l); await l.selectOption(v); };
  await pick('IB');
  await go(p, 'home');
  assert.doesNotMatch(await p.locator('#panel-home').innerText(), /Check whether you need/);
  await p.reload();
  assert.deepEqual(await p.evaluate(() => AltioraState.getProfile().subjects), []);
  await p.evaluate(() => switchMode('profile'));
  await pick('UK_A_Level');
  assert.deepEqual(await p.evaluate(() => [AltioraState.getProfile().subjects, Object.values(AltioraState.getProfile().predictedGrades)]), [MATHS, ['B', 'B', 'B']]);
  assert.deepEqual(errors, []);
  await close();
});

test('every link to a source is a full-size touch target', async () => {
  const { p, close } = await open(student({}, { shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'] }));
  await p.goto(base + '/app.html');
  let n = 0;
  for (const mode of ['compare', 'shortlist', 'check', 'timeline', 'interview']) {
    await p.evaluate((/** @type {string} */ m) => { switchMode(m); Array.from(document.querySelectorAll('.panel:not(.hidden) details')).slice(0, 30).forEach(d => { /** @type {any} */ (d).open = true; }); }, mode);
    const sizes = await p.evaluate(() => Array.from(document.querySelectorAll('.panel:not(.hidden) :is(.reqs__sources, .reqs__meta-inline) > a')).filter(a => a.getClientRects().length).map(a => { const r = a.getBoundingClientRect(); return [a.textContent, r.width, r.height]; }));
    n += sizes.length;
    assert.deepEqual(sizes.filter((/** @type {any} */ [, w, h]) => w < 44 || h < 44), [], mode);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), mode);
  }
  assert.ok(n > 20, `${n} links checked`);
  await close();
});
