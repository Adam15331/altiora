// @ts-check
/* global window, document, localStorage, history, location, ErrorEvent, AltioraState, switchMode */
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
  // An answer from before the date says nothing about it: Altiora asks again once it has passed, before anything becomes a step.
  await p.evaluate(() => AltioraState.setAnswer('applied:UK:2027', 'no'));
  await p.clock.setFixedTime(new Date('2027-01-20T09:00:00Z'));
  await p.reload();
  const ask = p.locator('#panel-home [data-next][data-question="applied:UK:2027"]');
  await ask.waitFor();
  assert.match(await ask.innerText(), /A date has passed[\s\S]*Did you apply to/i);
  assert.equal(await p.locator('#panel-home :is([data-advice^="missed:"], [data-advice^="submit:"])').count(), 0, 'no overdue step before the answer');
  await ask.getByRole('button', { name: /^No/ }).click();
  const first = p.locator('#panel-home [data-next][data-advice^="missed:"]');
  await first.waitFor();
  assert.match(await first.innerText(), /Ask if .* still takes applications/);
  assert.equal(await p.locator('#panel-home [data-question="applied:UK:2027"]').count(), 0, 'asked once');
  assert.doesNotMatch(await p.locator('#panel-home').innerText(), /Next milestone:?\s+Hear back/);
  assert.deepEqual(errors, []);
  await close();
});
test('one Year 13 plan across its dates: nothing past its date ever leads, whether they answer or not', async () => {
  const s = student({ yearGroup: 'Year 13', yearsUntilApplication: 0 }, { shortlist: ['uk-electrical-imperial'], deadlines: [{ id: 's', title: 'School reference deadline', date: '2027-01-08', courseId: null, done: false, owner: 'school' }] });
  s.profile.testPlans = [{ id: 't', test: 'ESAT', status: 'taken', targetDate: '' }];   // the test is behind them: these are the application's own dates (tests.e2e.mjs has the test's)
  // What leads Home on each day, for someone who never answers, someone who missed both dates, and someone who met them.
  const DAYS = ['2027-01-06', '2027-01-10', '2027-01-14', '2027-01-20', '2027-02-20'];
  const paths = /** @type {[string, Record<string, string>, RegExp[]][]} */ ([
    ['never answers', {}, [/^apply:/, /^submit:/, /^asks applied:/, /^asks applied:/, /^(?!missed:|submit:|apply:)/]],
    ['missed both', { '2027-01-10': 'no', '2027-01-14': 'no' }, [/^apply:/, /^missed:s$/, /^missed:uk-deadline/, /^missed:uk-deadline/, /^(?!missed:|submit:|apply:)/]],
    ['met both', { '2027-01-10': 'yes', '2027-01-14': 'yes' }, [/^apply:/, /^submit:/, /^(?!missed:|submit:|apply:)/, /^(?!missed:|submit:|apply:)/, /^(?!missed:|submit:|apply:)/]],
  ]);
  for (const [who, answers, leads] of paths) {
    const { p, errors, close } = await open(s);
    for (const [i, day] of DAYS.entries()) {
      await p.clock.setFixedTime(new Date(`${day}T09:00:00Z`));
      await p.goto(base + '/app.html');
      await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
      if (answers[day]) await p.locator('#panel-home :is([data-question^="met:"], [data-question^="applied:"])').first().locator(`[data-value="${answers[day]}"]`).click();
      const top = await p.locator('#panel-home [data-next]').evaluate((/** @type {any} */ e) => e.dataset.advice ?? `asks ${e.dataset.question ?? e.dataset.quiet}`);
      assert.match(top, leads[i], `${who}, ${day}`);
      // The step it opens is never planned for a day that has gone.
      const late = await p.evaluate((/** @type {string[]} */ [k, today]) => AltioraState.getPlanItems().some((/** @type {any} */ x) => x.priorityKey === k && !x.done && x.status === 'open' && x.anchorDate && x.anchorDate < today), [top, day]);
      assert.equal(late, false, `${who}, ${day}: ${top}`);
    }
    assert.deepEqual(errors, []);
    await close();
  }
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

/* ─── The first questions, before the rest has loaded (first-questions.js) ─── */

/** A new student with the requirements (or another file) held back until `release()`. @param {string} [url] @param {RegExp} [late] */
async function early(url = '/app.html', late = /requirements\/2027\.js/) {
  /** @type {() => void} */ let release = () => {};
  const held = new Promise(r => { release = () => r(null); });
  const s = await open(null, { route: async r => { if (late.test(r.request().url())) await held; return r.continue(); } });
  await s.p.goto(base + url, { waitUntil: 'commit' });
  const answer = (/** @type {string} */ id, /** @type {string} */ text) => s.p.locator(`#${id}:not(.hidden) .alt-choice`, { hasText: text }).click();
  const opened = () => s.p.waitForFunction(() => typeof AltioraGuide !== 'undefined' && !document.getElementById('pageOpening'));
  return { ...s, answer, release, opened };
}
const heading = (/** @type {any} */ p) => p.locator('.alt-ask:not(.hidden) h1').innerText();
const saved = (/** @type {any} */ p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('altiora_state_v1') ?? 'null'); return s && { profile: { ...s.profile, yearSetAt: !!s.profile.yearSetAt }, onboarded: s.meta.hasOnboarded, plan: s.planItems?.length ?? 0 }; });

test('a new student answers three questions while the requirements are still loading, and what is saved is the same as waiting', async () => {
  const results = [];
  for (const wait of [false, true]) {
    const { p, errors, answer, release, opened, close } = await early();
    let after4 = async () => {};
    if (wait) { release(); await opened(); }
    else assert.equal(await p.evaluate(() => typeof AltioraGuide), 'undefined', 'the rest has not loaded');
    await answer('reasonSelect', 'Find universities');
    assert.equal(await heading(p), 'Which qualification?');
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'systemSelectHeading', 'the keyboard and a screen reader follow');
    // Back works before anything has loaded, too. It keeps its name where only the arrow shows.
    await p.setViewportSize({ width: 360, height: 640 });
    assert.equal(await p.locator('#navBack .alt-back__label').isVisible(), false);
    await p.getByRole('button', { name: 'Back', exact: true }).click();
    await p.setViewportSize({ width: 375, height: 667 });
    assert.equal(await heading(p), 'Where do you want to start?');
    await answer('reasonSelect', 'Improve my grades');
    await answer('systemSelect', 'International Baccalaureate');
    await answer('yearSelect', 'IB DP Year 1');
    if (!wait) {
      await p.locator('#pageOpening', { hasText: 'Getting your next question' }).waitFor();
      // The step stays where question 4 will have it, and the keyboard has a place meanwhile.
      const bar = (/** @type {string} */ s) => p.locator(`${s} .alt-step`).boundingBox();
      await p.waitForTimeout(400);
      const held = await bar('#pageOpening');
      assert.equal(await p.evaluate(() => document.activeElement?.textContent), 'Getting your next question…');
      after4 = async () => { await p.waitForTimeout(400); assert.deepEqual(await bar('#aboutSelect'), held); };
      assert.equal(await saved(p), null, 'nothing is saved by the early questions');
      release();
    }
    await p.locator('#aboutSelect:not(.hidden)').waitFor();
    await after4();
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'aboutSelectHeading');
    results.push(await saved(p));
    for (const h of ['Which year are you in?', 'Which qualification?', 'Where do you want to start?']) {
      await p.goBack();
      await p.locator('.alt-ask:not(.hidden) h1', { hasText: h }).waitFor();
      assert.equal(await p.locator('.alt-ask:not(.hidden) [aria-pressed="true"]').count(), 1, `${h} shows what was chosen`);
    }
    assert.deepEqual(errors, []);
    await close();
  }
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual([results[0].profile.visitReason, results[0].profile.qualificationSystem, results[0].profile.yearGroup, results[0].profile.yearsUntilApplication], ['improve', 'IB', 'IB DP Year 1', 1]);
});

test('loading finishes under a student’s finger: the question, their place in it and the tap are all kept', async () => {
  for (const at of ['first', 'third']) {
    const { p, errors, answer, release, opened, close } = await early();
    await p.locator('#reasonSelect:not(.hidden)').waitFor();
    if (at === 'third') { await answer('reasonSelect', 'Choose my subjects'); await answer('systemSelect', 'Not sure yet'); }
    const [box, last] = at === 'first' ? ['#reasonSelect', 'Something else'] : ['#yearSelect', 'Year 13 or Grade 12'], b = p.locator(`${box} .alt-choice`, { hasText: last });
    await p.waitForTimeout(400);
    await b.scrollIntoViewIfNeeded(); await b.evaluate((/** @type {any} */ e) => { e.dataset.same = '1'; });
    await p.waitForTimeout(400);
    const y = await p.evaluate(() => document.documentElement.scrollTop), r = await b.boundingBox();
    await p.mouse.move(r.x + 60, r.y + r.height / 2); await p.mouse.down();
    release(); await opened(); await p.waitForTimeout(400);
    assert.equal(await p.locator(`${box}:not(.hidden) [data-same]`).count(), 1, 'the same button');
    assert.equal(await p.evaluate(() => document.documentElement.scrollTop), y, 'the page did not move');
    await p.mouse.up();
    await p.locator(at === 'first' ? '#systemSelect:not(.hidden)' : '#aboutSelect:not(.hidden)').waitFor();
    assert.equal(await p.evaluate(() => AltioraState.getProfile().visitReason), at === 'first' ? 'other' : 'subjects');
    if (at === 'third') assert.deepEqual(await p.evaluate(() => [AltioraState.getProfile().qualificationSystem, AltioraState.getProfile().yearsUntilApplication]), [null, 0]);
    assert.deepEqual(errors, []);
    await close();
  }
});

test('a tap while only main.js is missing is kept, and nothing half-loaded hears it', async () => {
  // Every other file has run by now, and some of them listen for taps with helpers that main.js brings.
  const loaded = (/** @type {any} */ p) => p.waitForFunction(() => typeof AltioraGuide !== 'undefined');
  const elsewhere = (/** @type {any} */ p) => p.evaluate(() => { document.body.click(); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
  const { p, errors, answer, release, close } = await early('/app.html', /\/main\.js/);
  await loaded(p); await p.waitForTimeout(200);
  await elsewhere(p);
  await answer('reasonSelect', 'Improve my grades');
  await answer('systemSelect', 'International Baccalaureate');
  await p.locator('#navBack').click();
  await answer('systemSelect', 'UK A-Levels');
  await answer('yearSelect', 'Year 12');
  assert.deepEqual(errors, []);
  assert.equal(await p.locator('#pageOpening[role="alert"]').count(), 0, 'it does not say it failed');
  release();
  await p.locator('#aboutSelect:not(.hidden)').waitFor();
  assert.deepEqual(await p.evaluate(() => { const q = AltioraState.getProfile(); return [q.visitReason, q.qualificationSystem, q.yearGroup]; }), ['improve', 'UK_A_Level', 'Year 12']);
  assert.deepEqual(errors, []);
  await close();
  // A returning student who taps while it opens is not told it failed either, and everything works afterwards.
  /** @type {() => void} */ let go2 = () => {}; const held = new Promise(r => { go2 = () => r(null); });
  const back = await open(student(), { route: async r => { if (/\/main\.js/.test(r.request().url())) await held; return r.continue(); } });
  await back.p.goto(base + '/app.html', { waitUntil: 'commit' });
  await loaded(back.p); await back.p.waitForTimeout(200);
  await elsewhere(back.p); go2();
  await back.p.locator('#panel-home:not(.hidden)').waitFor();
  await go(back.p, 'explore'); await back.p.locator('#panel-strengths:not(.hidden)').waitFor();
  assert.deepEqual(back.errors, []);
  await back.close();
});

test('Altiora is ready once: opening, then ready or failed, and nothing after that changes it', async () => {
  const { p, answer, release, opened, close } = await early('/app.html', /\/main\.js/);
  const state = () => p.evaluate(() => /** @type {any} */ (window).AltioraBoot.state);
  await answer('reasonSelect', 'Improve my grades');
  assert.equal(await state(), 'opening');
  release(); await opened();
  assert.equal(await state(), 'ready');
  // An error afterwards is not a loading error.
  await p.evaluate(() => { window.dispatchEvent(new ErrorEvent('error', { message: 'x', filename: location.origin + '/main.js' })); window.dispatchEvent(new Event('load')); });
  assert.equal(await state(), 'ready');
  assert.equal(await p.locator('[role="alert"].data-error-banner').count(), 0);
  await close();
  // A file near the start fails and main.js still runs to its end: it stays failed.
  const bad = await open(null, { route: r => (/strengths-param\.js/.test(r.request().url()) ? r.abort() : r.continue()) });
  await bad.p.goto(base + '/app.html');
  await bad.p.locator('#pageOpening[role="alert"]').waitFor();
  assert.equal(await bad.p.evaluate(() => /** @type {any} */ (window).AltioraBoot.state), 'failed');
  await bad.close();
});

test('files that run before main.js only listen for events that wait until it is ready', async () => {
  const { p, release, opened, close } = await early('/privacy.html', /\/main\.js/);
  await p.addInitScript(() => {
    const seen = /** @type {any} */ (window).__heard = new Set(), add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (/** @type {any} */ type, /** @type {any[]} */ ...rest) { const from = new Error().stack?.split('\n')[2] ?? ''; if ((this === window || this === document) && from.includes(location.origin) && !/\/(boot|first-questions|main)\.js/.test(from)) seen.add(type); return add.call(this, type, .../** @type {[any]} */ (rest)); };
  });
  await p.goto(base + '/app.html', { waitUntil: 'commit' });
  await p.waitForFunction(() => typeof AltioraGuide !== 'undefined'); await p.waitForTimeout(200);
  const heard = await p.evaluate(() => Array.from(/** @type {any} */ (window).__heard));
  const held = [...(/for \(const type of \[([^\]]+)\]/.exec(await readFile(join(ROOT, 'boot.js'), 'utf8'))?.[1] ?? '').matchAll(/'(\w+)'/g)].map(m => m[1]);
  assert.ok(heard.includes('focusin') && held.includes('click'), 'both lists were read');
  assert.deepEqual(heard.filter((/** @type {string} */ x) => !held.includes(x)), []);
  release(); await opened(); await close();
});

test('a reload, or trying again after a file fails, keeps the answers given before Altiora was ready', async () => {
  const { p, errors, answer, release, opened, close } = await early();
  await answer('reasonSelect', 'Prepare for a test');
  await answer('systemSelect', 'International Baccalaureate');
  await p.reload({ waitUntil: 'commit' });
  await p.locator('#yearSelect:not(.hidden) .alt-choice', { hasText: 'IB DP Year 2' }).click();
  await p.reload({ waitUntil: 'commit' });
  await p.locator('#pageOpening', { hasText: 'Getting your next question' }).waitFor();
  await p.locator('#navBack').click();
  await answer('yearSelect', 'IB DP Year 1');
  release(); await opened();
  await p.locator('#aboutSelect:not(.hidden)').waitFor();
  assert.deepEqual(await p.evaluate(() => { const q = AltioraState.getProfile(); return [q.visitReason, q.qualificationSystem, q.yearGroup, 'early' in history.state, history.state.idx]; }), ['tests', 'IB', 'IB DP Year 1', false, 3]);
  assert.deepEqual(errors, []);
  await close();
  let broken = true; /** @type {() => void} */ let go2 = () => {}; const held = new Promise(r => { go2 = () => r(null); });
  const again = await open(null, { route: async r => { if (broken && /\/main\.js/.test(r.request().url())) { await held; return r.abort(); } return r.continue(); } });
  await again.p.goto(base + '/app.html', { waitUntil: 'commit' });
  await again.p.locator('#reasonSelect .alt-choice', { hasText: 'Something else' }).click();
  await again.p.locator('#systemSelect .alt-choice', { hasText: 'Not sure yet' }).click();
  go2(); await again.p.locator('#pageOpening[role="alert"]').waitFor();
  broken = false; await again.p.locator('#pageOpening button').click();
  await again.p.locator('#yearSelect:not(.hidden) .alt-choice', { hasText: 'Year 12' }).click();
  await again.p.locator('#aboutSelect:not(.hidden)').waitFor();
  assert.deepEqual(await again.p.evaluate(() => { const q = AltioraState.getProfile(); return [q.visitReason, q.qualificationSystem, q.yearsUntilApplication]; }), ['other', null, 1]);
  await again.close();
  // boot.js itself is missing: the questions work and no message is left behind.
  const none = await open(null, { route: r => (/\/boot\.js/.test(r.request().url()) ? r.abort() : r.continue()) });
  await none.p.goto(base + '/app.html');
  await none.p.locator('#reasonSelect:not(.hidden)').waitFor();
  assert.equal(await none.p.locator('#pageOpening').count(), 0);
  await none.close();
});

test('a browser that refuses to remember where the questions are still takes the answers', async () => {
  const { p, errors, answer, release, opened, close } = await early('/privacy.html');
  // Safari does this after 100 changes in 30 seconds. Only the early questions' own entries are refused here.
  await p.addInitScript(() => { const was = history.replaceState; history.replaceState = function (s, ...rest) { if (s?.early) throw new DOMException('too many', 'SecurityError'); return was.call(this, s, ...rest); }; });
  await p.goto(base + '/app.html', { waitUntil: 'commit' });
  await answer('reasonSelect', 'Improve my grades');
  await answer('systemSelect', 'UK A-Levels');
  assert.equal(await p.locator('[role="alert"].data-error-banner').count(), 0);
  release(); await opened();
  assert.deepEqual(await p.evaluate(() => { const q = AltioraState.getProfile(); return [q.visitReason, q.qualificationSystem]; }), ['improve', 'UK_A_Level']);
  assert.deepEqual(errors, []);
  await close();
});

test('another tab finishes first: its plan wins and no early question comes back over it', async () => {
  const { p, answer, release, opened, close } = await early();
  await answer('reasonSelect', 'Improve my grades');
  await p.evaluate((/** @type {string} */ s) => localStorage.setItem('altiora_state_v1', s), JSON.stringify(student()));
  release(); await opened();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  assert.equal(await p.evaluate(() => AltioraState.getProfile().visitReason ?? null), null);
  await go(p, 'explore'); await p.locator('#navBack').click();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  assert.equal(await p.locator('.alt-ask:not(.hidden)').count(), 0);
  await close();
});

test('the early questions are only for someone new, and never stay when something fails', async () => {
  // A saved plan, one that can't be read, and a link to a field's page all wait for Altiora as before.
  for (const [url, keep] of /** @type {[string, string | null][]} */ ([['/app.html', JSON.stringify(student())], ['/app.html', '{not json'], ['/app.html?field=cs', null]])) {
    const { p, release, opened, close } = await early('/privacy.html');
    await p.evaluate((/** @type {string | null} */ s) => { if (s) localStorage.setItem('altiora_state_v1', s); }, keep);
    await p.goto(base + url, { waitUntil: 'commit' });
    await p.locator('#pageOpening', { hasText: 'Opening Altiora' }).waitFor();
    assert.equal(await p.locator('.alt-ask:not(.hidden)').count(), 0, `${url} ${keep}`);
    if (keep) assert.equal(await p.evaluate(() => localStorage.getItem('altiora_state_v1')), keep);
    release(); await opened(); await close();
  }
  const { p, close } = await open(null, { route: r => (/counsel\.js/.test(r.request().url()) ? r.abort() : r.continue()) });
  await p.goto(base + '/app.html');
  await p.locator('#pageOpening[role="alert"]', { hasText: 'didn’t finish opening' }).waitFor();
  assert.equal(await p.locator('.alt-ask:not(.hidden)').count(), 0);
  await close();
});

test('the homepage never downloads Altiora’s data for someone who is only reading', async () => {
  const asked = /** @type {string[]} */ ([]);
  const { p, close } = await open(null, { route: r => { asked.push(new URL(r.request().url()).pathname); return r.continue(); } });
  await p.goto(base + '/'); await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500);
  assert.deepEqual(asked.filter(f => /^\/(data\/|main\.js|state\.js|counsel\.js|app\.html)/.test(f)), []);
  assert.equal(await p.locator('link[rel="prefetch"], link[rel="prerender"], script[type="speculationrules"]').count(), 0);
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

test('nothing fails behind the scenes when something is saved, on any page', async () => {
  const { p, errors, close } = await open(student({}, { shortlist: ['uk-electrical-imperial'] }));
  // A failure while a page is brought up to date is logged, not thrown, so pageerror alone never sees it.
  p.on('console', (/** @type {any} */ m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(base + '/app.html');
  await p.locator('#panel-home:not(.hidden)').waitFor();
  const views = await p.evaluate(() => Array.from(document.querySelectorAll('[id^="panel-"]')).map(e => e.id.slice(6)).filter(m => !['task', 'field-overview'].includes(m)));
  assert.ok(views.length > 12, views.join());
  for (const view of views) {
    await p.evaluate((/** @type {string} */ m) => {
      switchMode(m);
      AltioraState.addToShortlist('uk-maths-durham'); AltioraState.removeFromShortlist('uk-maths-durham');
      AltioraState.setProfile({ predictedGrades: { Mathematics: 'A', Physics: 'A' } });
    }, view);
    assert.deepEqual(errors, [], view);
  }
  // Through the page itself: a course saved with its button.
  await p.evaluate(() => switchMode('check'));
  await p.locator('#panel-check .alt-course [data-g="save"], #panel-check .alt-course button', { hasText: /^Save/ }).first().click();
  assert.equal(await p.evaluate(() => AltioraState.getShortlist().length), 2);
  assert.deepEqual(errors, []);
  await close();
});

test('a page drawn from the student’s interests is drawn again when they change', async () => {
  const { p, close } = await open(student());
  await p.goto(base + '/app.html');
  await p.locator('#panel-home:not(.hidden)').waitFor();
  for (const view of ['strengths', 'check']) {
    const drawn = await p.evaluate((/** @type {string} */ m) => {
      switchMode(m);
      const panel = /** @type {any} */ (document.getElementById(`panel-${m}`)), before = panel.innerText;
      AltioraState.removeCandidateField('engineering'); AltioraState.addCandidateField('law');
      const after = panel.innerText;
      AltioraState.removeCandidateField('law'); AltioraState.addCandidateField('engineering');
      return { changed: before !== after, law: /law/i.test(after) };
    }, view);
    assert.deepEqual(drawn, { changed: true, law: true }, view);
  }
  await close();
});
