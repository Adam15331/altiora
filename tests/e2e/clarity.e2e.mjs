// @ts-check
/* global courses, document, window, NodeFilter, AltioraState, AltioraGuide, switchMode, localStorage, innerHeight, innerWidth, scrollTo, location, getComputedStyle */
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
import { findCourse, go } from './nav.mjs';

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
  const all = Array.from(document.querySelectorAll('#workspace > .panel:not(.hidden) :is(button, summary, a)')).filter(e => e.checkVisibility() && e.getClientRects().length && (e.matches('[data-main], .home-next__btn--primary, .fo-btn--primary') || ['rgb(16, 62, 51)', 'rgb(220, 240, 153)'].includes(getComputedStyle(e).backgroundColor)));
  return { text: all.map(e => e.textContent?.trim()), bottom: all[0]?.getBoundingClientRect().bottom ?? 0, screen: innerHeight, wide: document.documentElement.scrollWidth > window.innerWidth };
}

test('from the homepage to something worth doing in 60 seconds, reading every word, from each starting point', async () => {
  await Promise.all(/** @type {[string, string, string, RegExp][]} */ ([
    ['Explore my interests', 'Year 12', '', /^Try two subjects/], ['Choose my subjects', 'Year 11', 'engineering', /subject combinations/],
    ['Improve my grades', 'Year 10', 'sciences', /costing you marks/], ['Find universities', 'Year 12', 'engineering', /engineering course/],
    ['Prepare for a test', 'Year 12', 'ESAT', /the ESAT/], ['Start applying', 'Year 13', 'law', /./],
  ]).map(async ([reason, year, pick, first]) => {
    const { p, close } = await open(null, { url: '/' });
    const cta = await p.locator('#startBtn').boundingBox();
    assert.ok(cta.y + cta.height < 667, 'the homepage button is on the first screen of a small phone');
    let words = await p.evaluate(wordsTo, ['.hero', '#startBtn']), taps = 1;
    await p.click('#startBtn');
    for (const [id, text] of [['reasonSelect', reason], ['systemSelect', 'UK A-Levels'], ['yearSelect', year]]) {
      await p.locator(`#${id}:not(.hidden)`).waitFor();
      words += await p.evaluate(wordsTo, [`#${id}`, '']); taps += 1;
      await p.locator(`#${id} .alt-choice`, { hasText: text }).click();
    }
    // Interests (or the test) and the entry year: nothing has to be chosen, and grades and courses aren't asked for.
    await p.locator('#aboutSelect:not(.hidden)').waitFor();   // the first three can be answered before it has loaded
    words += await p.evaluate(wordsTo, ['#aboutSelect', '']); taps += 1;
    assert.equal(await p.locator('#aboutForm [name="entry"]:checked').count(), 1, 'the usual entry year is already chosen');
    if (pick) { await p.locator('#aboutForm .alt-chip', { has: p.locator(`[value="${pick}"]`) }).click(); taps += 1; }
    await p.click('#aboutForm [type="submit"]');
    await p.locator('#panel-home [data-next] [data-main]').waitFor();
    words += await p.evaluate(wordsTo, ['#panel-home', '#panel-home [data-main]']);
    const seconds = Math.round(words / 238 * 60 + taps * 1.5);
    assert.ok(seconds <= 60, `${reason}: ${words} words and ${taps} taps, about ${seconds} seconds`);
    assert.match(await p.locator('#homeNow').innerText(), first, reason);
    await close();
  }));
});

test('the homepage says what Altiora is, and a returning student carries on from it', async () => {
  const fresh = await open(null, { url: '/' });
  assert.equal(await fresh.p.locator('h1').innerText(), 'Your next step to university.');
  assert.equal(await fresh.p.locator('#startBtn').innerText(), 'Find my path');
  assert.equal(await fresh.p.locator('#startNote').innerText(), 'Free. No account needed. Your data stays yours.');
  assert.equal(await fresh.p.locator('#journey .help').count(), 3);
  // The sample plan is for reading: it's on this page, has nothing to press, and saves nothing.
  assert.equal(await fresh.p.locator('#navStart').innerText(), 'Sample plan', 'the short label on a phone');
  await fresh.p.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await fresh.p.locator('#navStart').innerText(), 'View sample plan', 'the full one with room for it');
  await fresh.p.setViewportSize({ width: 375, height: 667 });
  await fresh.p.click('#navStart');
  await fresh.p.waitForFunction(() => location.hash === '#example');
  assert.match(await fresh.p.locator('.sample').innerText(), /sample plan[\s\S]*made-up student[\s\S]*Nothing here is saved/i);
  assert.equal(await fresh.p.locator('.sample :is(a, button, input, select)').count(), 0);
  assert.equal(await fresh.p.evaluate(() => localStorage.length), 0, 'looking at the sample writes nothing');
  await fresh.close();
  const back = await open(student({ yearGroup: 'Year 12' }), { url: '/' });
  assert.equal(await back.p.locator('#startBtn').innerText(), 'Continue my journey');
  assert.equal(await back.p.locator('#navStart').innerText(), 'My journey');
  assert.equal(await back.p.locator('#navStart').getAttribute('href'), 'app.html');
  assert.doesNotMatch(await back.p.locator('body').innerText(), /Imperial Electrical.*saved|Year 12 ·/, 'nothing from the plan is shown on a shared device');
  await back.p.click('#startBtn');
  await back.p.locator('#panel-home [data-journey]').waitFor();
  await back.close();
});

test('Home says the year and entry year, the one thing to do, then where they stand', async () => {
  const { p, close } = await open(STUDENTS[2][1]);
  assert.match(await p.locator('[data-entry-line]').innerText(), /^Year 12\s*\/\s*2028 entry/i);
  assert.match(await p.locator('[data-phase]').innerText(), /^Next milestone\s+\S/);
  // Three areas to begin with, the ones that matter most now. The rest are one tap away.
  const said = async () => (await p.locator('[data-area-states] [data-area]:visible').allInnerTexts()).map((/** @type {string} */ t) => t.replace(/\s*\n\s*/g, ': '));
  assert.equal(await p.locator('[data-area-states] .alt-stat:visible').count(), 3);
  assert.deepEqual(await said(), ['Academics: Needs attention', 'Shortlist: Two ambitious courses saved'], 'after the next milestone, what needs attention');
  await p.locator('[data-stand-more] > summary').click();
  const areas = await said();
  assert.match(await p.locator('[data-interests]').innerText(), /^Interests\s+Engineering$/);
  assert.deepEqual([...areas].sort(), ['Academics: Needs attention', 'Shortlist: Two ambitious courses saved', 'Tests: ESAT: preparation not started', 'Projects: In progress', 'Applications: Not yet due'].sort());
  assert.doesNotMatch(await p.locator('[data-journey]').innerText(), /%|score|ready/i, 'no readiness score');
  const tops = await p.evaluate(() => ['[data-entry-line]', '[data-next]', '#homeAlso', '[data-journey]'].map(q => document.querySelector(`#panel-home ${q}`)?.getBoundingClientRect().top ?? NaN));
  assert.deepEqual([...tops].sort((a, b) => a - b), tops, 'the status rows come after the recommendation and what follows it');
  await p.locator('[data-area-states] button', { hasText: 'Shortlist' }).click();
  await p.locator('#panel-shortlist:not(.hidden)').waitFor();
  // The first step says why, how long and when. How to begin and what it gives are said once it’s open.
  await go(p, 'home');
  const card = await p.locator('[data-next]').innerText();
  for (const part of [/\d+ min/i, /This week|Next week|Today|Late/i]) assert.match(card, part);
  assert.ok((await p.locator('[data-short]').innerText()).split(/\s+/).length <= 25, 'a short reason');
  assert.doesNotMatch(await p.locator('[data-main]').innerText(), /\d/, 'no minutes or dates in the button');
  await p.click('[data-main]');
  assert.ok(await p.locator('#panel-task .alt-steps li').count() >= 2, 'how to do it');
  assert.match(await p.locator('#panel-task').innerText(), /You’re done when you have:/);
  await close();
  // Nothing recorded: no empty areas to read.
  const young = await open(STUDENTS[1][1]);
  assert.equal(await young.p.locator('[data-area-states] [data-area]').count(), 0);
  await young.close();
});

test('the entry year is changed from Home in two taps', async () => {
  const { p, close } = await open(student());
  await p.click('[data-g="go-entry"]');
  await p.locator('#entrySelect [data-id="2029"]').click();
  assert.match(await p.locator('[data-entry-line]').innerText(), /2029 entry/i);
  await p.click('[data-g="go-entry"]');
  await p.locator('#entrySelect [data-id="unsure"]').click();
  assert.match(await p.locator('[data-entry-line]').innerText(), /Entry year not set/i);
  await close();
});

test('a mock result leads to what it means, then the step it suggests, then back to the plan', async () => {
  const { p, close } = await open(student());
  await p.locator('[data-area-states] button', { hasText: 'Academics' }).click();
  await p.click('[data-add-mark] > summary');
  await p.selectOption('#gg-progress-subject', 'Physics');
  await p.selectOption('#gg-progress-grade', 'C');
  await p.fill('#gg-progress-topic', 'Fields');
  await p.selectOption('#gg-progress-difficulty', 'application');
  await p.locator('[data-add-mark] form').getByRole('button', { name: 'Save this mark' }).click();
  const note = p.locator('#changeNote:not(.hidden)');
  await note.waitFor();
  assert.match(await note.innerText(), /One mark doesn’t change your predicted grades[\s\S]*Up next: Physics: work on Fields/);
  await note.getByRole('button', { name: 'Open step' }).click();
  assert.match(await p.locator('#panel-task h1').innerText(), /Physics:.*Fields/);
  await p.locator('#panel-task [data-g="done"], #panel-task [data-g="t-answer"]').first().click();
  await p.getByRole('button', { name: 'Back to Home' }).click();
  await p.locator('#panel-home [data-journey]').waitFor();
  await close();
});

test('what they came for is in the first advice, and if something else leads, it says why', async () => {
  const none = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, subjects: [], predictedGrades: null };
  const first = async (/** @type {any} */ profile, /** @type {string} */ on) => {
    const { p, close } = await open(student({ ...none, ...profile }, { shortlist: [], planItems: [] }), { on });
    const out = { title: await p.locator('#panel-home .alt-focus h2').first().innerText(), note: (await p.locator('[data-came]').allInnerTexts()).join(''), theirs: (await p.locator('[data-came] button').evaluateAll((/** @type {any[]} */ l) => l.map(e => e.getAttribute('aria-label')))).join(''), all: await p.locator('#panel-home').innerText() };
    if (out.note && await p.locator('[data-came] button').count()) { await p.locator('[data-came] button').click(); await p.locator(':is(#panel-task, #panel-check):not(.hidden)').waitFor(); }
    await close();
    return out;
  };
  assert.match((await first({ visitReason: 'improve' }, '2026-12-23')).title, /costing you marks/, 'grades, with the application date still in the list');
  const find = await first({ visitReason: 'courses' }, '2026-12-23');
  assert.match(find.title, /Ask your school/);
  assert.match(find.note, /^You came to find universities\. This is first because your school may need things earlier than universities do\. Do mine instead$/);
  assert.match(find.theirs, /^Do mine instead: Save one .*course/);
  // A test they named, with no course saved: the verified date, and what it doesn't cover.
  const esat = { visitReason: 'tests', testPlans: [{ id: 't', test: 'ESAT', status: 'planned', targetDate: '' }] };
  const open_ = await first(esat, '2026-11-20');
  assert.match(open_.title, /Register for the ESAT/);
  assert.match(open_.all, /Registration closes on 21 December 2026\. Oxford and Cambridge applicants sit in October/);
  const shut = await first(esat, '2026-12-23');
  assert.match(shut.title, /Did you register for the ESAT\?/, 'what they came for, asked first: the answer decides everything else about it');
  assert.match(shut.all, /Registration closed on 21 December 2026/);
});

test('nothing being filled in or tabbed to is left under the top bar or the change note', async () => {
  const { p, close } = await open(student());
  const note = p.locator('#changeNote');
  const covered = () => { const e = document.activeElement, r = e?.getBoundingClientRect(); if (!e || !r || e === document.body || !r.width) return ''; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && !e.contains(h) && h.closest('.nav, #changeNote') && !e.closest('.nav, #changeNote') ? (e.id || e.textContent || '?').slice(0, 40) : ''; };
  await go(p, 'progress', 'story');
  for (const title of ['Robotics club', 'Hospital volunteering', 'Chess team']) {
    await p.click('#achvAddBtn');
    await p.click('#achvTitle', { timeout: 5000 });
    await p.keyboard.type(title, { delay: 40 });   // long enough for the note about the last one to arrive
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(covered), '', `${title}: the field stays in view`);
    await p.click('#achvSaveBtn');
  }
  await note.waitFor();   // and is there once they've finished
  // Going straight back to a search box it doesn't cover leaves it to be read.
  await go(p, 'universities', 'check');
  await p.evaluate(() => AltioraState.addToShortlist('uk-maths-durham'));
  await note.waitFor();
  await p.focus('#resultSearchInput');
  await p.waitForTimeout(700);
  assert.equal(await note.isVisible(), true, 'not dismissed unread');
  await p.emulateMedia({ reducedMotion: 'reduce' });   // where the scroll ends, not on the way there
  for (const mode of ['home', 'shortlist', 'timeline']) {
    await p.evaluate((/** @type {string} */ m) => switchMode(m), mode);
    for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 24; i++) { await p.keyboard.press(key); assert.equal(await p.evaluate(covered), '', `${mode}, ${key}`); }
  }
  await close();
});

test('each kind of change says what it did', async () => {
  const { p, close } = await open(student());
  await p.evaluate(() => switchMode('profile'));
  const note = p.locator('#changeNote:not(.hidden)');
  /** @type {[() => void, RegExp][]} */ const changes = [
    [() => AltioraState.setProfile({ predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' } }), /^Your predicted grades changed\.[\s\S]*Academics: .*\(was: needs attention\)/],
    [() => AltioraState.removeFromShortlist('uk-engineering-cambridge'), /is removed\.[\s\S]*Shortlist: one course saved \(was: two courses saved\)/],
    [() => AltioraState.addRecord('projects', { title: 'Bridge model', field: 'engineering', stage: 'live', kind: 'product', startedOn: '2026-12-01' }), /^“Bridge model” is saved\.[\s\S]*Projects: in progress/],
    [() => AltioraState.addDeadline({ title: 'School date', date: '2027-10-01', owner: 'school', courseId: null }), /^“School date” is saved for /],
  ];
  for (const [change, says] of changes) {
    await p.evaluate(() => document.querySelector('#changeNote')?.classList.add('hidden'));
    await p.evaluate(change);
    await note.waitFor();
    assert.match(await note.innerText(), says);
  }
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
      if (['home', 'progress', 'shortlist', 'applying'].includes(mode) && f.text.length) assert.ok(f.bottom <= f.screen + (mode === 'home' ? 0 : 60), `${who}, ${mode}: the button ends at ${Math.round(f.bottom)} of ${f.screen}`);
    }
    // The step itself: one thing to do there too.
    await p.evaluate(() => switchMode('home'));
    const act = p.locator('#panel-home [data-next] [data-g="advice"]');
    if (await act.count()) { await act.click(); const f = await p.evaluate(filled); assert.ok(f.text.length <= 1, `${who}, step: ${f.text.join(' | ')}`); }
    await close();
  }
});

// Runs in the page: what the first screen of Home holds. When a date has passed, the first thing to press is an answer.
function homeScreen() {
  scrollTo(0, 0);
  const main = document.querySelector('#panel-home [data-main], #panel-home [data-next][data-question] .alt-action')?.getBoundingClientRect(), bar = document.querySelector('#mainNav')?.getBoundingClientRect();
  // Links inside a sentence are read with it; everything else is a target of its own.
  const small = Array.from(document.querySelectorAll('.alt-bar :is(a, button), #panel-home :is(button, a, summary)')).filter(e => e.checkVisibility() && e.getClientRects().length && !(e.closest('.reqs__meta') || (e.closest('p') && !e.closest('[data-entry-line]'))))
    .map(e => [e.textContent?.trim().slice(0, 30), Math.round(Math.max(e.getBoundingClientRect().height, parseFloat(getComputedStyle(e, '::after').height) || 0))]).filter(x => Number(x[1]) < 44);
  return { main: main?.bottom ?? 0, bar: bar?.top ?? 0, small, buttons: Array.from(document.querySelectorAll('#panel-home :is([data-main], .alt-row .alt-action)')).map(e => e.textContent?.trim() ?? '') };
}
test('Home on a phone: the first button ends within 500px, every control is 44px, and each button is a few words', async () => {
  const away = { meta: { hasOnboarded: true, lastVisit: '2026-04-20T18:00:00Z' } };
  const APPLYING = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, stage: 'applying' };
  const cases = /** @type {[string, any, string][]} */ ([...STUDENTS, ['back after eight months', student({}, away), '2026-12-23'], ['Year 13, back after the deadline', student(APPLYING, away), '2027-02-14'], ['Year 13, a date in three days', student(APPLYING, { deadlines: [{ id: 'd', title: 'School reference date', date: '2026-12-26', owner: 'school', courseId: null, done: false }] }), '2026-12-23']]);
  for (const [who, state, on] of cases) for (const [width, height] of [[360, 640], [375, 667], [390, 844]]) {
    const { p, close } = await open(state, { on, width, height });
    const s = await p.evaluate(homeScreen);
    assert.ok(s.main > 0 && s.main <= 500, `${who} at ${width}: the first button ends at ${Math.round(s.main)}`);
    assert.ok(s.main < s.bar, `${who} at ${width}: and isn’t under the bottom bar`);
    assert.deepEqual(s.small, [], `${who} at ${width}: small targets`);
    for (const b of s.buttons) assert.ok(b.split(/\s+/).length <= 3 && !/\d/.test(b), `${who}: “${b}”`);
    await close();
  }
});

test('Home stays short: no more words on show than this, whoever they are', async () => {
  // Before the redesign these ran from 160 to 343 words.
  { // The label under the list is one line of text, not stretched to the height of the link beside it.
    const { p, close } = await open(STUDENTS[0][1], { on: STUDENTS[0][2], width: 1440, height: 900 });
    assert.ok(((await p.locator('#panel-home [data-recommendation] .card-ib-chip').first().boundingBox())?.height ?? 99) < 34, 'the label is stretched');
    await close();
  }
  for (const [i, most] of [[0, 145], [1, 90], [2, 140], [3, 190]]) {
    const { p, close } = await open(STUDENTS[i][1], { on: STUDENTS[i][2] });
    const n = await p.evaluate(wordsTo, ['#panel-home', '']);
    assert.ok(n <= most, `${STUDENTS[i][0]}: ${n} words`);
    await close();
  }
});

test('going back puts the keyboard where it was, and opening a step puts it on that step', async () => {
  const { p, close } = await open(STUDENTS[0][1], { on: STUDENTS[0][2] });
  const focused = () => p.evaluate(() => (document.activeElement === document.body ? 'nothing' : document.activeElement?.closest('[data-main]') ? 'the main button' : document.activeElement?.tagName ?? ''));
  await p.focus('#panel-home [data-main]');
  await p.keyboard.press('Enter');
  await p.waitForSelector('#panel-task:not(.hidden)');
  assert.equal(await focused(), 'H1');
  await p.goBack();
  await p.waitForSelector('#panel-home [data-main]');
  await p.waitForFunction(() => document.activeElement !== document.body);
  assert.equal(await focused(), 'the main button');
  await close();
});

test('the first questions: Back keeps every answer, and nothing is assumed for a student with no direction', async () => {
  const { p, close } = await open(null);
  const step = () => p.locator('.alt-step:visible').innerText();
  assert.match(await step(), /Step 1 of 4/);
  await p.locator('#reasonSelect .alt-choice', { hasText: 'Find universities' }).click();
  assert.match(await step(), /Step 2 of 4/);
  await p.locator('#systemSelect .alt-choice', { hasText: 'International Baccalaureate' }).click();
  assert.match(await step(), /Step 3 of 4/);
  await p.locator('#yearSelect .alt-choice').first().click();
  assert.match(await step(), /Step 4 of 4/);
  await p.locator('#aboutForm .alt-chip', { hasText: 'Law' }).click();
  for (const id of ['yearSelect', 'systemSelect']) {
    await p.click('#navBack');
    await p.locator(`#${id}:not(.hidden)`).waitFor();
    assert.equal(await p.locator(`#${id} .alt-choice[aria-pressed="true"]`).count(), 1, `${id}: their answer is still marked`);
  }
  await p.locator('#systemSelect .alt-choice[aria-pressed="true"]').click();
  await p.locator('#yearSelect .alt-choice[aria-pressed="true"]').click();
  assert.equal(await p.locator('#aboutForm [name="about"]:checked').count(), 1, 'the interest is still ticked');
  await close();
  const none = await open(null);
  await none.p.locator('#reasonSelect .alt-choice', { hasText: 'Explore my interests' }).click();
  await none.p.locator('#systemSelect .alt-choice', { hasText: 'International Baccalaureate' }).click();
  await none.p.locator('#yearSelect .alt-choice').first().click();
  assert.equal(await none.p.locator('#aboutForm [name="about"]').count(), 0, 'not asked for the subject they said they don’t know');
  await none.p.click('#aboutForm [type="submit"]');
  await none.p.locator('#panel-home [data-main]').waitFor();
  const profile = await none.p.evaluate(() => AltioraState.getState().profile);
  assert.deepEqual([profile.candidateFields ?? [], profile.subjects], [[], []], 'nothing chosen for them');
  await none.close();
});

test('a page’s next step is Home’s advice for that part of the plan, never a second list', async () => {
  const { p, close } = await open(STUDENTS[2][1]);
  const known = async (/** @type {any} */ page, /** @type {string} */ mode, /** @type {string} */ at, /** @type {string} */ is) => {
    await page.evaluate((/** @type {string} */ m) => switchMode(m), mode);
    const key = await page.locator(`#panel-${mode} ${at}`).getAttribute(is);
    assert.ok(await page.evaluate((/** @type {string} */ k) => AltioraGuide.position().advice.all.some((/** @type {any} */ c) => c.key === k), key ?? ''), `${mode}: ${key}`);
  };
  for (const mode of ['progress', 'applying']) await known(p, mode, '[data-here]', 'data-here');
  const young = await open(STUDENTS[1][1]);   // someone still choosing: Explore offers something to try
  await known(young.p, 'strengths', '.alt-try [data-g="advice"]', 'data-id');
  await young.close();
  await go(p, 'progress');
  const key = await p.locator('#panel-progress [data-here]').getAttribute('data-here');
  await p.locator('#panel-progress [data-here] button').click();
  const step = await p.locator('#panel-task h1').innerText();
  assert.ok(await p.evaluate((/** @type {[string | null, string]} */ [k, t]) => AltioraGuide.position().advice.all.find((/** @type {any} */ c) => c.key === k)?.tasks.some((/** @type {any} */ x) => x.text === t), [key, step]), `it opens that step: ${key}, ${step}`);
  await close();
});

test('coming back: what changed, where they stand and what’s next, before anything is asked', async () => {
  const item = (/** @type {string} */ key, /** @type {any} */ more) => ({ id: key, key, type: 'own', area: 'academics', text: key, minutes: 20, origin: 'student', status: 'open', addedOn: '2026-12-10', dueDate: '2026-12-15', targetIds: [], requirementIds: [], pinned: true, ...more });
  const { p, close } = await open(student({}, { planItems: [item('Read chapter 3', { done: true, doneOn: '2026-12-16' }), item('Finish the worksheet', {})], meta: { hasOnboarded: true, lastVisit: '2026-12-16T18:00:00Z' } }));
  const since = await p.locator('[data-since]').innerText();
  assert.match(since, /^Since Wed,? 16 Dec: 1 step now done/);
  assert.match(since, /1 step late/);
  const top = await p.evaluate(() => ['[data-next]', '[data-since]', '[data-where]', '[data-journey]'].map(q => document.querySelector(`#panel-home ${q}`)?.getBoundingClientRect().top ?? NaN));
  assert.deepEqual([...top].sort((a, b) => a - b), top, 'the next step, what changed, what follows, then where they stand');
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
  // Their interest is the filter to begin with, and it can be seen and cleared.
  assert.equal(await p.locator('#fieldFilter').inputValue(), 'engineering');
  const key = await p.locator('#panel-check [data-g="uni-more"]').first().getAttribute('data-id'), group = p.locator(`#results-group-${key}`);
  const shown = () => group.locator('.alt-course').count(), before = await shown(), total = Number(await group.locator('.alt-group__n').innerText());
  assert.ok(before <= 6 && before < total, `${before} of ${total}`);
  await group.locator('[data-g="uni-more"]').click();
  assert.equal(await shown(), total);
  // The last of them is found by name from a fresh list, and so is a course outside the filter.
  const last = await group.locator('.alt-course').last().getAttribute('data-course');
  // @ts-ignore -- browser globals
  await findCourse(p, last ?? '', await p.evaluate((/** @type {string | null} */ id) => { const c = courses.find((/** @type {any} */ x) => x.id === id); return `${c.university} ${c.name}`; }, last));
  await findCourse(p, 'uk-law-warwick', 'warwick law');
  await p.fill('#resultSearchInput', '');
  await p.click('[data-g="uni-reset"]');
  assert.match(await p.locator('#resultSummary').innerText(), /^327 courses\./, 'every course, each once');
  assert.equal(await p.locator('#panel-check [data-g="uni-reset"]').count(), 0);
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

test('the homepage picture never gets in the way: with it blocked, the words and the button are where they were', async () => {
  for (const [width, height] of [[360, 640], [390, 844], [1440, 900]]) {
    const at = [];
    for (const blocked of [false, true]) {
      const { p, close } = await open(null, { url: '/404.html', width, height });
      if (blocked) await p.route(/\/images\//, (/** @type {any} */ r) => r.abort());
      await p.goto(new URL('/', p.url()).href);
      const box = await p.locator('#startBtn').boundingBox();
      assert.ok(box.y + box.height < height, 'on the first screen');
      assert.equal(await p.locator('h1').evaluate((/** @type {Element} */ e) => getComputedStyle(e).opacity), '1');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
      at.push(Math.round(box.y)); await close();
    }
    assert.equal(at[0], at[1], `${width}: the button doesn't move`);
  }
});
