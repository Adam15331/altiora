// @ts-check
/* global document, window, NodeFilter, AltioraState, AltioraGuide, switchMode, localStorage, innerHeight, scrollTo */
/* ═══════════════════════════════════════════════════════════════
 * Is it easy? What a student sees and is asked on a phone.
 *
 *   - From the homepage to something worth doing within 60 seconds, even
 *     for someone who reads every word (238 words a minute, 1.5 s a tap).
 *   - One filled button on each screen, on the first screenful of the pages
 *     students open most.
 *   - Someone coming back sees what changed, where they stand and what's next.
 *   - What isn't relevant yet is folded, and never more than one tap away.
 * ═══════════════════════════════════════════════════════════════ */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { go } from './nav.mjs';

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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const student = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => ({ schemaVersion: 8,
  profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries(MATHS.map(s => [s, 'B'])), currentGrades: {}, testPlans: [], interests: [], candidateFields: ['engineering'], achievements: [],
    applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, notes: '', yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-01T09:00:00Z', ...profile },
  shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], targetTags: {}, deadlines: [], planItems: [], progress: {}, meta: { hasOnboarded: true }, ...rest });

/** @param {any} state @param {{on?: string, width?: number, height?: number, url?: string}} [o] */
async function open(state, { on = '2026-12-23', width = 375, height = 667, url = '/app.html' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage(), errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.clock.setFixedTime(new Date(`${on}T09:00:00Z`));
  if (state) await p.addInitScript((/** @type {string} */ s) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', s); }, JSON.stringify(state));
  await p.goto(base + url);
  return { p, close: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
/** Runs in the page: every word on show inside `box`, up to and including `stop`. @param {[string, string]} arg */
function wordsTo([box, stop]) {
  const end = stop ? document.querySelector(stop) : null, w = document.createTreeWalker(/** @type {any} */ (document.querySelector(box)), NodeFilter.SHOW_TEXT);
  let n = 0;
  while (w.nextNode()) {
    const t = /** @type {any} */ (w.currentNode);
    if (end && !end.contains(t) && (end.compareDocumentPosition(t) & 4)) break;
    if (t.parentElement.checkVisibility()) n += (t.data.trim().match(/\S+/g) ?? []).length;
  }
  return n;
}
/** Runs in the page: the filled buttons on show, and where the first one ends. */
function filled() {
  scrollTo(0, 0);
  const all = Array.from(document.querySelectorAll('#workspace > .panel:not(.hidden) :is(.home-next__btn--primary, .fo-btn--primary)')).filter(e => e.checkVisibility() && e.getClientRects().length);
  return { text: all.map(e => e.textContent?.trim()), bottom: all[0]?.getBoundingClientRect().bottom ?? 0, screen: innerHeight, wide: document.documentElement.scrollWidth > window.innerWidth };
}

test('from the homepage to something worth doing in under 60 seconds, reading every word', async () => {
  for (const [reason, year, first] of /** @type {const} */ ([
    ['I don’t know what to study', 'Year 12', /./], ['I’m deciding where to apply', 'Year 12', /marks/], ['I want better grades or test scores', 'Year 10', /./], ['I have a deadline coming up', 'Year 13', /./],
  ])) {
    const { p, close } = await open(null, { url: '/' });
    const cta = await p.locator('.hero a.btn').boundingBox();
    assert.ok(cta.y + cta.height < 667, 'the homepage button is on the first screen of a small phone');
    let words = await p.evaluate(wordsTo, ['.hero .wrap > div', '.hero a.btn']), taps = 1;
    await p.click('.hero a.btn');
    for (const [id, text] of [['reasonSelect', reason], ['systemSelect', 'UK A-Levels'], ['yearSelect', year]]) {
      await p.locator(`#${id}:not(.hidden)`).waitFor();
      words += await p.evaluate(wordsTo, [`#${id}`, '']); taps += 1;
      await p.locator(`#${id} .stage-card`, { hasText: text }).click();
    }
    assert.equal(await p.locator('#entrySelect').isVisible(), false, 'the entry year isn’t asked: the year group suggests it');
    if (await p.locator('#subjectOnboard').isVisible()) {
      words += 15;   // the heading and note; subjects are picked out, not read through
      for (const s of ['Mathematics', 'Physics', 'Chemistry']) { await p.locator('#subjectOnboardSlot label.subject-chip', { has: p.locator(`input[value="${s}"]`) }).click(); taps += 1; }
      await p.click('#subjectOnboardContinue'); taps += 1;
    }
    const act = p.locator('#panel-home .home-next [data-g="advice"]');
    await act.waitFor();
    words += await p.evaluate(wordsTo, ['#panel-home', '#panel-home .home-next__btn']);
    const seconds = Math.round(words / 238 * 60 + taps * 1.5);
    assert.ok(seconds <= 60, `${reason}: ${words} words and ${taps} taps, about ${seconds} seconds`);
    assert.match(await act.innerText(), first);
    await close();
  }
});

test('the entry year Altiora assumed is said on Home, and changed in two taps', async () => {
  const { p, close } = await open(student());
  assert.match(await p.locator('[data-entry-line]').innerText(), /Planning for 2028 entry, the usual year for Year 12\./);
  await p.click('[data-g="go-entry"]');
  await p.locator('#entrySelect [data-id="2029"]').click();
  assert.match(await p.locator('[data-entry-line]').innerText(), /Planning for 2029 entry\./);
  await p.click('[data-g="go-entry"]');
  await p.locator('#entrySelect [data-id="unsure"]').click();
  assert.match(await p.locator('[data-entry-line]').innerText(), /You haven’t chosen an entry year\./);
  await close();
});

const STUDENTS = /** @type {[string, any, string][]} */ ([
  ['Year 12, two ambitious courses', student(), '2026-12-23'],
  ['Year 10, nothing chosen', student({ yearGroup: 'Year 10', yearsUntilApplication: 3, subjects: [], predictedGrades: null, candidateFields: [] }, { shortlist: [] }), '2026-12-23'],
  ['Year 12, marks, a test and a project', student({ gradeLog: [{ id: 'g', subject: 'Physics', kind: 'assessment', grade: 'C', date: '2026-12-15', topic: 'Mechanics', difficulty: 'application' }], testPlans: [{ id: 't', test: 'ESAT', status: 'planned', targetDate: '' }],
    projects: [{ id: 'p', title: 'Study site', field: 'engineering', stage: 'live', kind: 'product', goal: 'Help students revise', startedOn: '2026-11-01', milestones: [{ id: 'm', text: 'Add search', minutes: 60, date: '', doneOn: '' }], log: [] }] }), '2026-12-23'],
  ['Year 13, applying', student({ yearGroup: 'Year 13', yearsUntilApplication: 0 }), '2026-11-10'],
]);
test('each main page has one filled button, and it is on the first screen', async () => {
  for (const [who, state, on] of STUDENTS) {
    const { p, close } = await open(state, { on });
    for (const mode of ['home', 'timeline', 'checkin', 'strengths', 'shortlist', 'progress', 'story', 'applying', 'profile']) {
      await p.evaluate((/** @type {string} */ m) => switchMode(m), mode);
      const f = await p.evaluate(filled);
      assert.ok(f.text.length <= 1, `${who}, ${mode}: ${f.text.join(' | ')}`);
      assert.equal(f.wide, false, `${who}, ${mode}: no sideways scrolling`);
      if (['home', 'progress', 'shortlist', 'applying'].includes(mode) && f.text.length) assert.ok(f.bottom <= f.screen + 60, `${who}, ${mode}: the button ends at ${Math.round(f.bottom)} of ${f.screen}`);
    }
    // The step itself: one thing to do there too.
    await p.evaluate(() => switchMode('home'));
    const act = p.locator('#panel-home .home-next [data-g="advice"]');
    if (await act.count()) { await act.click(); const f = await p.evaluate(filled); assert.ok(f.text.length <= 1, `${who}, step: ${f.text.join(' | ')}`); }
    await close();
  }
});

test('a page’s next step is Home’s advice for that part of the plan, never a second list', async () => {
  const { p, close } = await open(STUDENTS[2][1]);
  for (const mode of ['progress', 'shortlist', 'applying', 'strengths']) {
    await p.evaluate((/** @type {string} */ m) => switchMode(m), mode);
    const key = await p.locator(`#panel-${mode} [data-here]`).getAttribute('data-here');
    assert.ok(await p.evaluate((/** @type {string} */ k) => AltioraGuide.position().advice.all.some((/** @type {any} */ c) => c.key === k), key ?? ''), `${mode}: ${key}`);
  }
  await go(p, 'progress');
  const want = await p.locator('#panel-progress [data-here] button').innerText();
  await p.locator('#panel-progress [data-here] button').click();
  assert.ok(want.startsWith(await p.locator('#panel-task h1').innerText()), 'it opens that step');
  await close();
});

test('coming back: what changed, where they stand and what’s next, before anything is asked', async () => {
  const item = (/** @type {string} */ key, /** @type {any} */ more) => ({ id: key, key, type: 'own', area: 'academics', text: key, minutes: 20, origin: 'student', status: 'open', addedOn: '2026-12-10', dueDate: '2026-12-15', targetIds: [], requirementIds: [], pinned: true, ...more });
  const { p, close } = await open(student({}, { planItems: [item('Read chapter 3', { done: true, doneOn: '2026-12-16' }), item('Finish the worksheet', {})], meta: { hasOnboarded: true, lastVisit: '2026-12-16T18:00:00Z' } }));
  const since = await p.locator('[data-since]').innerText();
  assert.match(since, /^Since Wed,? 16 Dec: 1 step finished/);
  assert.match(since, /1 step late/);
  const top = await p.evaluate(() => ['[data-summary]', '[data-since]', '.home-next', '[data-where]'].map(q => document.querySelector(`#panel-home ${q}`)?.getBoundingClientRect().top ?? NaN));
  assert.deepEqual([...top].sort((a, b) => a - b), top, 'the summary, what changed, the next step, then the wider picture');
  assert.ok(await p.locator('#panel-home [data-question]:visible').count() <= 1, 'one question open at a time');
  await close();
  const fresh = await open(student());
  assert.equal(await fresh.p.locator('[data-since]').count(), 0, 'a first visit has nothing to compare with');
  await fresh.close();
});

test('tools that aren’t relevant yet are one tap away, and appear once they are', async () => {
  const { p, close } = await open(STUDENTS[1][1]);
  await go(p, 'applications');
  assert.equal(await p.locator('#sectionNav [data-mode="interview"]').isVisible(), false);
  await p.click('#moreTools');
  assert.equal(await p.locator('#moreTools').isVisible(), false);
  assert.ok(await p.evaluate(() => document.activeElement?.closest('#sectionNav') != null), 'focus moves to what was opened');
  await p.click('#sectionNav [data-mode="interview"]');
  await p.locator('#panel-interview:not(.hidden)').waitFor();
  await close();
  const later = await open(STUDENTS[0][1]);
  await go(later.p, 'applications');
  assert.ok(await later.p.locator('#sectionNav [data-mode="interview"]').isVisible(), 'Cambridge interviews, so practice shows');
  await later.close();
});

test('Check my subjects is read a few courses at a time, and searching still finds all of them', async () => {
  const { p, close } = await open(student());
  await go(p, 'universities', 'check');
  await p.locator('.results-group__all:visible').first().waitFor();
  const group = p.locator(`#${await p.evaluate(() => Array.from(document.querySelectorAll('.results-group__all')).find(b => b.checkVisibility())?.closest('.results-group')?.id)}`);
  const shown = () => group.locator('.course-card:visible').count();
  assert.equal(await shown(), 4);
  const total = await group.locator('.course-card').count(), last = (await group.locator('.course-card').last().getAttribute('data-search') ?? '').slice(0, 40);
  await p.fill('#resultSearchInput', last);
  await p.waitForFunction((/** @type {string} */ q) => Array.from(document.querySelectorAll('.course-card')).some(c => c.checkVisibility() && (/** @type {any} */ (c).dataset.search ?? '').startsWith(q)), last);
  await p.fill('#resultSearchInput', '');
  await group.locator('.results-group__all').click();
  assert.equal(await shown(), total);
  assert.match(await p.locator('#categoryPickerSection summary').innerText(), /Subject area: Engineering/);
  await close();
});

test('a mark takes four answers, and the rest is there when wanted', async () => {
  const { p, close } = await open(student());
  await go(p, 'progress');
  await p.click('[data-add-mark] > summary');
  const form = p.locator('[data-add-mark] form');
  assert.equal(await form.locator(':is(input, select, textarea):visible').count(), 4);
  await p.selectOption('#gg-progress-grade', 'C');
  await p.fill('#gg-progress-topic', 'Mechanics');
  await p.selectOption('#gg-progress-difficulty', 'application');
  await form.getByRole('button', { name: 'Save this mark' }).click();
  const log = await p.evaluate(() => AltioraState.getProfile().gradeLog);
  assert.deepEqual([log.length, log[0].grade, log[0].topic, log[0].date, log[0].kind], [1, 'C', 'Mechanics', '2026-12-23', 'assessment']);
  await p.click('#changeNote [data-g="note-close"]');
  // A date cleared inside the closed part is shown, not silently refused.
  await p.click('[data-add-mark] > summary');
  await p.click('[data-mark-more] > summary');
  await p.fill('#gg-progress-date', '');
  await p.click('[data-mark-more] > summary');
  await form.getByRole('button', { name: 'Save this mark' }).click();
  assert.ok(await p.locator('#gg-progress-date').isVisible());
  await close();
});
