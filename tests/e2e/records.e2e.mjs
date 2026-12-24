// @ts-check
/* global document, AltioraState, switchMode, localStorage, innerWidth, getComputedStyle */
/* ═══════════════════════════════════════════════════════════════
 * My progress, check-in, Applications, Your story and interview practice.
 *
 *   - Nothing is left of the older look, with every fold open.
 *   - One result is a number, never a trend. Practice and official scores
 *     are never in the same chart, and every chart says its numbers in words.
 *   - An application moves to the stage it has reached, and asks one thing.
 * ═══════════════════════════════════════════════════════════════ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'], IMP = 'uk-electrical-imperial', CAM = 'uk-engineering-cambridge';
const mark = (/** @type {string} */ id, /** @type {string} */ grade, /** @type {string} */ date, /** @type {any} */ o = {}) => ({ id, subject: 'Mathematics', kind: 'assessment', grade, score: null, outOf: null, date, topic: '', feedback: '', difficulty: '', ...o });
const sat = (/** @type {string} */ id, /** @type {number} */ total, /** @type {string} */ date, /** @type {any} */ o = {}) => ({ id, test: 'SAT', date, official: false, total, sections: {}, weak: '', notes: '', ...o });
const story = (/** @type {string} */ id, /** @type {string} */ title, /** @type {any} */ o = {}) => ({ id, title, type: 'project', fields: ['engineering'], organisation: '', level: '', date: '', description: '', situation: '', whatIDid: '', whatItTaught: '', ...o });
const student = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => ({ schemaVersion: 8,
  profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries(MATHS.map(s => [s, 'B'])), currentGrades: {}, testPlans: [], interests: [], candidateFields: ['engineering'], achievements: [],
    applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, notes: '', yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, yearSetAt: '2026-12-01T09:00:00Z', ...profile },
  shortlist: [IMP, CAM], targetTags: {}, deadlines: [], planItems: [], progress: {}, meta: { hasOnboarded: true }, ...rest });
const Y13 = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027 };

/** @param {any} state @param {{on?: string, width?: number, height?: number}} [o] */
async function open(state, { on = '2026-12-23', width = 375, height = 667 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage(), errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.clock.setFixedTime(new Date(`${on}T09:00:00Z`));
  await p.addInitScript((/** @type {string} */ s) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', s); }, JSON.stringify(state));
  await p.goto(`${base}/app.html`);
  await p.waitForFunction(() => /** @type {any} */ (globalThis).AltioraBoot?.state === 'ready');
  return { p, show: (/** @type {string} */ m) => p.evaluate((/** @type {string} */ x) => switchMode(x), m), close: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
const words = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();

/** Runs in the page: what is left of the older look in the panel on show, every fold open. */
function older() {
  const panel = /** @type {any} */ (document.querySelector('#workspace > .panel:not(.hidden)')), bad = /** @type {string[]} */ ([]);
  for (let i = 0; i < 3; i++) panel.querySelectorAll('details').forEach((/** @type {any} */ d) => { d.open = true; });
  /** A strong yellow, by hue. @param {string} c */
  const yellow = c => {
    const [r, g, b, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number), M = Math.max(r, g, b), d = M - Math.min(r, g, b);
    if (a < 0.1 || !d || d / M < 0.35) return false;
    const h = ((M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360;
    return h > 38 && h < 66;
  };
  for (const e of panel.querySelectorAll('*')) {
    if (!e.getClientRects().length) continue;
    const c = getComputedStyle(e), says = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim()), what = `${e.tagName.toLowerCase()}.${e.className} “${(e.innerText ?? '').trim().slice(0, 30)}”`;
    if (says && /mono/i.test(c.fontFamily)) bad.push(`monospace: ${what}`);
    if (says && parseFloat(c.fontSize) < 14) bad.push(`${c.fontSize}: ${what}`);
    if (yellow(c.backgroundColor) || (says && c.textDecorationLine !== 'none' && yellow(c.textDecorationColor)) || (parseFloat(c.borderBottomWidth) && yellow(c.borderBottomColor))) bad.push(`yellow: ${what}`);
    if (parseFloat(c.borderLeftWidth) > 1.6 && !parseFloat(c.borderRightWidth)) bad.push(`left border: ${what}`);
    if (e.matches('button, summary, select, textarea, .alt-check, input:not([type=checkbox], [type=hidden])') && e.getBoundingClientRect().height < 43.5) bad.push(`${Math.round(e.getBoundingClientRect().height)}px tall: ${what}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('scrolls sideways');
  return bad;
}

const FULL = student({ gradeLog: [mark('a', 'C', '2026-10-20'), mark('b', 'B', '2026-12-11', { topic: 'Integration' })], attempts: [sat('s1', 990, '2026-10-10'), sat('s2', 1240, '2026-12-12', { sections: { math: 680, rw: 560 }, weak: 'Punctuation' })],
  testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '', target: 1400 }], achievements: [story('e1', 'Study site', { situation: 'No timetable', whatIDid: 'Built one', whatItTaught: 'Ask first' }), story('e2', 'Swimming team', { type: 'sport', fields: [] })],
  statementDrafts: { q1: 'x'.repeat(400), q2: 'y'.repeat(200), q3: '' }, projects: [{ id: 'p', title: 'Study site', field: 'engineering', stage: 'live', kind: 'product', goal: 'Help students revise', startedOn: '2026-11-01', milestones: [{ id: 'm', text: 'Add search', minutes: 60, date: '', doneOn: '' }, { id: 'n', text: 'Logins', minutes: 60, date: '', doneOn: '2026-12-01' }], log: [] }] });

test('nothing is left of the older look on these pages, with every fold open', async () => {
  const EMPTY = student({}, { shortlist: [] });
  await Promise.all([['empty', EMPTY], ['filled in', FULL], ['applying now', student(Y13)]].map(async ([who, state]) => {
    const { p, show, close } = await open(state);
    for (const mode of ['progress', 'checkin', 'applying', 'story', 'interview']) {
      await show(mode);
      if (mode === 'story') await p.click('#achvAddBtn');
      assert.deepEqual(await p.evaluate(older), [], `${who}, ${mode}`);
    }
    if (who === 'filled in') {   // the page of changes, and the one after it
      await show('checkin');
      await p.locator('[data-g-form="checkin"] [type="submit"]').click();
      assert.deepEqual(await p.evaluate(older), [], 'changes');
      await p.click('[data-g="ci-accept"]');
      assert.deepEqual(await p.evaluate(older), [], 'after a check-in');
    }
    await close();
  }));
});

test('My progress: one mark is a number, two of a kind are a comparison, and a target is the student’s own', async () => {
  const one = await open(student({ gradeLog: [mark('a', 'C', '2026-10-20'), mark('w', 'B', '2026-12-01', { kind: 'homework' })], attempts: [sat('s1', 990, '2026-10-10'), sat('s2', 1240, '2026-12-12', { official: true })] }));
  await one.show('progress');
  const maths = one.p.locator('[data-grade-subject-log="Mathematics"]');
  assert.equal(await one.p.locator('#panel-progress [data-chart]').count(), 0, 'no chart from one result, or from a practice and an official score');
  assert.equal(await one.p.locator('#panel-progress :is([data-change], [data-test-change], [data-trend])').count(), 0);
  assert.match(await words(maths), /One more like it shows a trend/);
  assert.match(await words(one.p.locator('[data-test-log="SAT"]')), /1240 Latest official total, out of 1600/);
  await one.close();
  const { p, show, close } = await open(FULL);
  await show('progress');
  const m = p.locator('[data-grade-subject-log="Mathematics"]');
  assert.equal(await m.locator('[data-change]').innerText(), 'Up 1 grade since 20 Oct');
  assert.deepEqual((await m.locator('[data-chart] li').allInnerTexts()).map((/** @type {string} */ t) => t.replace(/\s+/g, ' ')), ['C 20 Oct', 'B 11 Dec']);
  // What it means for their courses: the words Universities uses, from the predicted grades, which a mark never changes.
  const here = await p.locator('[data-ambition]').evaluateAll((/** @type {any[]} */ l) => l.map(e => [e.dataset.ambition, e.querySelector('.alt-fit')?.textContent.trim()]));
  assert.equal(here.length, 2);
  await show('shortlist');
  for (const [id, fit] of here) assert.equal((await p.locator(`#panel-shortlist [data-course="${id}"] .alt-fit`).first().textContent()).trim(), fit, id);
  assert.deepEqual(await p.evaluate(() => AltioraState.getProfile().predictedGrades), Object.fromEntries(MATHS.map(s => [s, 'B'])));
  await close();
});

test('Applications: a course moves to the stage it has reached, asks one thing, and keeps the focus', async () => {
  const { p, show, close } = await open(student(Y13), { on: '2026-12-01' });
  await show('applying');
  const now = () => p.locator('[data-path] [aria-current] strong').innerText(), at = (/** @type {string} */ id) => p.locator(`#panel-applying [data-application="${id}"]`);
  const stage = (/** @type {string} */ id) => at(id).evaluate((/** @type {any} */ e) => e.closest('[data-stage]').dataset.stage);
  const asked = (/** @type {string} */ id) => at(id).locator('select:visible').evaluateAll((/** @type {any[]} */ l) => l.map(e => e.dataset.key));
  assert.equal(await now(), 'Prepare');
  assert.deepEqual([await stage(IMP), await asked(IMP)], ['send', ['status']]);
  await p.selectOption(`#ap-status-${IMP}`, 'submitted');
  assert.deepEqual([await stage(IMP), await asked(IMP), await stage(CAM), await now()], ['decide', ['decision'], 'send', 'Send']);
  assert.equal(await p.evaluate((/** @type {string} */ id) => !!document.activeElement?.closest(`[data-application="${id}"]`), IMP), true, 'the focus follows it');
  await p.selectOption(`#ap-decision-${IMP}`, 'conditional');
  assert.deepEqual(await asked(IMP), ['reply']);
  await p.selectOption(`#ap-status-${CAM}`, 'submitted');
  assert.equal(await now(), 'Decisions');
  await p.selectOption(`#ap-reply-${IMP}`, 'accepted');
  assert.deepEqual([await stage(IMP), await asked(IMP), await now()], ['enrol', [], 'Enrol']);
  assert.equal(await p.locator('#panel-applying details[data-stage="prepare"]').evaluate((/** @type {any} */ e) => e.open), false, 'what is over is folded');
  // An earlier answer can still be put right.
  await at(IMP).locator('[data-app-change] summary').click();
  await p.selectOption(`#ap-reply-${IMP}`, '');
  assert.equal(await stage(IMP), 'decide');
  assert.deepEqual(await p.evaluate((/** @type {string} */ id) => { const a = AltioraState.getJourney().applications[id]; return [a.status, a.decision, a.reply ?? '']; }, IMP), ['submitted', 'conditional', '']);
  await close();
});

test('Applications, a year early: what is coming can’t be ticked, and nothing is asked about sending', async () => {
  const { p, show, close } = await open(student());
  await show('applying');
  assert.equal(await p.locator('#panel-applying [data-application]').count(), 0);
  const rows = await p.locator('#panel-applying [data-app-row]').evaluateAll((/** @type {any[]} */ l) => l.map(e => [e.querySelector('.alt-row__title').textContent, !!e.querySelector('input'), e.querySelector('.alt-app__now')?.textContent ?? '']));
  assert.ok(rows.some((/** @type {any[]} */ r) => !r[1]) && rows.some((/** @type {any[]} */ r) => r[1]), JSON.stringify(rows));
  assert.deepEqual(rows.filter((/** @type {any[]} */ r) => r[2]), [], 'nothing says Now or Later');
  await close();
});

test('Your story: a name is enough, one question of the statement is open, and the bar follows the writing', async () => {
  const { p, show, close } = await open(FULL);
  await show('story');
  assert.deepEqual(await p.locator('[data-stmt-q][open]').evaluateAll((/** @type {any[]} */ l) => l.map(e => e.dataset.stmtQ)), ['q2'], 'the first answer that needs more');
  const bar = () => p.locator('[data-stmt-bar="q2"]').evaluate((/** @type {any} */ e) => e.style.getPropertyValue('--w'));
  assert.equal(await bar(), '57%');
  await p.locator('[data-stmt-input="q2"]').fill('z'.repeat(350));
  assert.equal(await bar(), '100%');
  assert.match(await p.locator('[data-stmt-total]').innerText(), /^750 of 4,000 characters$/);
  await p.click('#achvAddBtn');
  assert.equal(await p.locator('#achvForm :is(input, select, textarea):visible').count(), 5, 'the name, the kind and three short questions');
  await p.click('#achvSaveBtn');
  assert.match(await p.locator('#achvFormError').innerText(), /name/);
  await p.fill('#achvTitle', 'Chess club');
  await p.locator('[data-achv-field="engineering"]').click();
  await p.click('#achvSaveBtn');
  const entry = p.locator('[data-story-field="engineering"] [data-achv-id]', { hasText: 'Chess club' });
  assert.match(await words(entry.locator('summary')), /0 of 3 parts told/);
  await entry.locator('summary').click();
  await entry.locator('[data-achv-edit]').click();
  await p.fill('#achvSituation', 'Nobody ran it');
  await p.click('#achvSaveBtn');
  assert.match(await words(entry.locator('summary')), /1 of 3 parts told/);
  assert.equal(await p.evaluate(() => document.activeElement?.closest('[data-achv-id]')?.querySelector('.alt-row__title')?.textContent), 'Chess club', 'back where they were');
  await close();
});

test('Interview practice: one question at a time, a timer, and what has been practised', async () => {
  const { p, show, close } = await open(FULL);
  await show('interview');
  const question = () => p.locator('#ivNow').innerText(), first = await question(), panel = p.locator('#panel-interview');
  assert.match(await panel.locator('[data-iv-now]').innerText(), /question 1 of \d+/i);
  assert.equal(await panel.locator('[data-iv-timer-reset]').isVisible(), false, 'nothing to reset yet');
  await panel.locator('[data-iv-tick] input').check();
  assert.match(await panel.innerText(), /1 of \d+ practised/);
  await panel.locator('[data-iv-next]').click();
  assert.notEqual(await question(), first);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'ivNow');
  await panel.locator('[data-iv-timer-toggle]').click();
  assert.equal(await panel.locator('[data-iv-timer-toggle]').innerText(), 'Pause');
  assert.equal(await panel.locator('[data-iv-timer-reset]').isVisible(), true);
  await show('home');
  await show('interview');
  assert.notEqual(await question(), first, 'it opens at the first one not practised');
  await panel.locator('[data-iv-fold="all"] summary').click();
  assert.equal(await panel.locator('[data-iv-list] input:checked').count(), 1);
  await close();
});
