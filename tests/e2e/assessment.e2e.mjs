// @ts-check
/* global localStorage, document, switchMode, courses, AltioraState, innerWidth -- used only inside page.evaluate / addInitScript (run in the browser) */
// End-to-end: one assessment on every page (course-assessment.js), at phone width.
// The acceptance cases of the matching audit, with the student it was written about: Year 12, BBB in
// Maths, Further Maths and Physics, with Imperial Electrical Engineering and Cambridge Engineering saved.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { details, findCourse, unfold } from './nav.mjs';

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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'], IMPERIAL = 'uk-electrical-imperial', CAMBRIDGE = 'uk-engineering-cambridge', POLYU = 'hk-engineering-polyu';
/** @param {any} [profile] @param {string[]} [shortlist] */
async function open(profile = {}, shortlist = [IMPERIAL, CAMBRIDGE], width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 } }), p = await ctx.newPage(), /** @type {string[]} */ errors = [];
  p.on('pageerror', (/** @type {any} */ e) => errors.push(String(e)));
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await p.clock.setFixedTime(new Date('2026-12-22T10:00:00Z'));
  const subjects = profile.subjects ?? MATHS;
  await p.addInitScript((/** @type {string} */ v) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', v); }, JSON.stringify({
    profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', subjects, predictedGrades: Object.fromEntries(subjects.map((/** @type {string} */ s) => [s, 'B'])), interests: [], candidateFields: [], achievements: [],
      applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-01T00:00:00Z', ...profile },
    shortlist, progress: {}, meta: { hasOnboarded: true } }));
  await p.goto(`${base}/app.html`);
  // @ts-ignore -- browser globals
  await p.waitForFunction(() => typeof switchMode === 'function' && typeof courses !== 'undefined');
  return { p, errors, close: () => ctx.close(), show: (/** @type {string} */ mode) => p.evaluate((/** @type {string} */ m) => switchMode(/** @type {any} */ (m)), mode) };
}
const clean = (/** @type {string} */ s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** What each page says about a course: { page: label }. @param {any} t @param {string} id */
async function everywhere({ p, show }, id) {
  /** @type {Record<string, string>} */ const said = {};
  const [name, uni] = await p.evaluate((/** @type {string} */ x) => { 
    // @ts-ignore -- browser globals
    const c = courses.find((/** @type {any} */ y) => y.id === x); return [c.name, c.university]; }, id);
  const label = async (/** @type {any} */ root) => clean(await root.locator('[data-assessment]').first().textContent());
  await show('shortlist');
  const row = p.locator(`[data-target-row="${id}"]`);
  said.saved = await label(row);
  assert.match(await row.locator('[data-proof]').innerText(), /2027 entry\. 2028 isn’t checked yet/, 'the year is said beside the fit, apart from it');
  await show('compare');
  said.compare = await label(p.locator(`#panel-compare [data-compare="${id}"]`));
  await show('check');
  said.check = await label(await findCourse(p, id, `${uni} ${name}`));
  await p.fill('#resultSearchInput', '');
  await show('reverse');   // an old address: the same search, on the one list
  said.search = await label(await findCourse(p, id, name));
  return said;
}

test('(a, b) BBB for Imperial and Cambridge: the same words on every page, and never a match', async () => {
  const t = await open();
  for (const id of [IMPERIAL, CAMBRIDGE]) {
    const said = await everywhere(t, id);
    assert.deepEqual([...new Set(Object.values(said).map(s => s.replace(/[^a-z0-9().’ ]/g, '').trim()))], ['grades look below the offer'], `${id}: ${JSON.stringify(said)}`);
  }
  await t.show('shortlist');
  await details(t.p.locator(`[data-target-row="${IMPERIAL}"]`));
  const text = await t.p.locator('#panel-shortlist').textContent();
  assert.match(text, /Every course on your list asks for grades well above your predicted ones/);
  assert.match(text, /Your subjects (?:are|look) suitable for this course, but your predicted grades \(BBB\) are below the published offer \(A\*A\*A\)\. You would also need to prepare for an admissions test \(ESAT\)/);
  // My progress folds the same courses under the same line. Applications leads to them and doesn't say it again.
  await t.show('progress');
  assert.match(await t.p.locator('#panel-progress [data-ambitions] > summary').innerText(), /^Every course on your list asks for grades well above your predicted ones$/);
  await t.show('applying');
  assert.equal(await t.p.locator('#panel-applying [data-app-go="shortlist"]').innerText(), 'See my saved courses');
  for (const mode of ['shortlist', 'check', 'reverse', 'compare', 'applying', 'home']) { await t.show(mode); assert.doesNotMatch(await t.p.locator('body').innerText(), /strong match|out of reach|good match|no verdict/i, mode); }
  assert.match(await t.p.locator('#panel-home [data-summary]').textContent(), /ambitious at BBB/);
  await t.p.locator('#panel-home [data-advice] [data-g="advice"]', { hasText: 'Compare courses' }).click();
  // The button opens the comparison itself, of the two courses they saved.
  for (const id of [IMPERIAL, CAMBRIDGE]) await t.p.locator(`#panel-compare:not(.hidden) [data-compare="${id}"]`).waitFor();
  assert.match(await t.p.locator('#panel-compare [data-differences]').innerText(), /Cambridge Engineering, compared with Imperial Electrical/);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test('the IB maths course: Applications and Interpretation is a no on every page of a course that asks for the other', async () => {
  const AI = 'Mathematics: Applications and Interpretation HL', id = 'uk-cs-cambridge', subjects = [AI, 'Physics HL', 'Economics HL'];
  const t = await open({ qualificationSystem: 'IB', subjects, predictedGrades: '45', yearGroup: 'Year 13', yearsUntilApplication: 0 }, [id, 'uk-economics-lse']);
  // The labels carry the entry year, so this student's year is the one the page was checked for.
  await t.show('shortlist');
  const row = t.p.locator(`[data-target-row="${id}"]`), other = t.p.locator('[data-target-row="uk-economics-lse"]');
  assert.match(clean(await row.locator('[data-assessment]').first().textContent()), /missing a required subject/);
  assert.match(clean(await other.locator('[data-assessment]').first().textContent()), /subject requirement to confirm/);
  await t.show('compare');
  assert.match(clean(await t.p.locator(`#panel-compare [data-compare="${id}"] [data-assessment]`).first().textContent()), /missing a required subject/);
  await t.show('check');
  assert.match(clean(await (await findCourse(t.p, id, 'Cambridge Computer Science')).locator('[data-assessment]').first().textContent()), /missing a required subject/);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test('an older plan that says “Mathematics HL” keeps it, is asked which course it is, and is right once answered', async () => {
  const id = 'uk-cs-cambridge', AA = 'Mathematics: Analysis and Approaches HL';
  const t = await open({ qualificationSystem: 'IB', subjects: ['Mathematics HL', 'Physics HL', 'Economics HL'], predictedGrades: '45', yearGroup: 'Year 13', yearsUntilApplication: 0 }, [id]);
  const label = async () => { await t.show('shortlist'); return clean(await t.p.locator(`[data-target-row="${id}"] [data-assessment]`).first().textContent()); };
  assert.match(await label(), /subject requirement to confirm/);
  // @ts-ignore -- browser globals
  assert.ok((await t.p.evaluate(() => AltioraState.getProfile().subjects)).includes('Mathematics HL'), 'the saved plan is not changed');
  await t.show('home');
  const step = t.p.locator('#panel-home [data-advice="subjects:maths"]');
  assert.match(await step.innerText(), /Say which maths course you take/);
  await step.locator('[data-g="advice"]').first().click();
  assert.match(await t.p.locator('#ibMathsHelp').innerText(), /Your plan says “Mathematics HL”/);
  assert.equal(await t.p.locator('#subjectPicker input[value="Mathematics SL"]').count(), 0, 'other old names are not offered');
  await t.p.locator('#subjectPicker label', { has: t.p.locator(`input[value="${AA}"]`) }).click();
  await t.p.locator('#subjectOnboardContinue').click();
  // @ts-ignore -- browser globals
  assert.deepEqual((await t.p.evaluate(() => AltioraState.getProfile().subjects)).filter((/** @type {string} */ s) => /^Math/.test(s)), [AA]);
  assert.match(await label(), /looks? right|fit/);
  await t.show('home');
  assert.equal(await t.p.locator('#panel-home [data-advice="subjects:maths"]').count(), 0, 'not asked again');
  assert.deepEqual(t.errors, []);
  await t.close();
});

test('(c) a missing required subject is a clear warning on every page', async () => {
  const t = await open({ subjects: ['History', 'Economics', 'English Literature'] });
  await t.show('shortlist');
  const card = t.p.locator('#panel-shortlist [data-target-row]').first();
  await details(card);
  assert.match(clean(await card.locator('[data-assessment]').first().textContent()), /missing a required subject/);
  assert.match(await card.locator('[data-assessment-text]').innerText(), /require .*(Mathematics|Physics), which you don’t take/);
  assert.match(await t.p.locator('#panel-shortlist [data-target-row]').first().innerText(), /missing a required subject/i);
  await t.show('home');
  assert.match(await t.p.locator('#panel-home').innerText(), /Mathematics|Physics/);
  await t.close();
});

test('(d, f) the entry year and what isn’t confirmed are said on the card, in the comparison and in the export', async () => {
  const t = await open({ predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' } });
  await t.show('shortlist');
  const card = t.p.locator('#panel-shortlist [data-target-row]').first();
  await details(card);
  assert.equal(clean(await card.locator('[data-assessment]').first().textContent()), 'subjects and grades look right');
  assert.equal(await card.locator('[data-proof]').innerText(), 'Partly verified for 2027 entry. 2028 isn’t checked yet');
  assert.match(await card.locator('[data-assessment-text]').innerText(), /These requirements are for 2027 entry, and some details aren’t confirmed\. The ones for 2028, when you’d start, haven’t been checked yet\. Meeting the requirements isn’t the same as an offer\./);
  const [file] = await Promise.all([t.p.waitForEvent('download'), (await unfold(t.p.locator('#exportCsvBtn'))).click()]);
  const csv = await readFile(await file.path(), 'utf8');
  assert.match(csv, /Subjects and grades look right \(2027 entry\)/);
  assert.match(csv, /The ones for 2028, when you’d start, haven’t been checked yet/);
  await t.close();
});

test('(e) a better predicted grade changes the row, the list, the count, Home and Try grades', async () => {
  const t = await open({}, [IMPERIAL, POLYU]), { p, show } = t;
  const read = async () => { await show('shortlist'); const label = clean(await p.locator(`[data-target-row="${IMPERIAL}"] [data-assessment]`).textContent()); const glance = await p.locator('#panel-shortlist').textContent(); await show('check'); const count = await p.locator('#panel-check').innerText(); await show('home'); return { label, glance, count: count.match(/Your grades look right for (\d+)/)?.[1], home: `${await p.locator('#panel-home [data-area-states]').innerText()} ${await p.locator('#panel-home [data-summary]').textContent()}` }; };
  const was = await read();
  // Try grades shows the change before it is made, and saves nothing.
  await show('whatif');
  for (const s of MATHS) await p.locator(`#panel-whatif [data-subject="${s}"]`).selectOption('A*');
  const what = clean(await p.locator(`[data-whatif="${IMPERIAL}"]`).textContent());
  assert.match(what, /was: grades look below the offer.*subjects and grades look right.*2027 entry/);
  assert.deepEqual(await p.evaluate(() => AltioraState.getProfile().predictedGrades.Physics), 'B');
  await p.evaluate(() => AltioraState.setProfile({ predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' } }));
  const now = await read();
  assert.match(was.label, /below the offer/); assert.match(now.label, /grades look right/);
  assert.ok(Number(now.count) > Number(was.count), `${was.count} to ${now.count}`);
  assert.notEqual(was.glance, now.glance); assert.notEqual(was.home, now.home); assert.doesNotMatch(now.home, /ambitious/);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test('the list helps: what better grades open, courses with nearer grades, nothing removed, one tap to save', async () => {
  const t = await open(), { p, show } = t;
  await show('shortlist');
  // What better grades open: which grades, how many courses, how sure it is, and one tap to work on it.
  await p.locator('#panel-shortlist [data-g="grades"]').click();
  assert.match(await p.locator('#panel-whatif [data-ladder]').innerText(), /ABB: \d+ more/);
  await p.locator('#panel-whatif [data-rung]').first().click();
  assert.match(await p.locator('#panel-whatif [data-gains]').innerText(), /Asks for [A-Z*]+\. Verified for 2027 entry/, 'each says its grades, year and how far it was checked');
  await p.locator('[data-ladder-plan] button').click();
  // It opens the plan's own teacher step, with the subject that opens the most first on the agenda.
  assert.match(await p.locator('#panel-task').innerText(), /Prepare my teacher meeting[\s\S]*Your agenda: Mathematics, /);
  await show('shortlist');
  const box = p.locator('[data-suggested]');
  assert.match(await box.innerText(), /^Grades nearer yours/);
  assert.match(await box.locator(`[data-course="${POLYU}"]`).innerText(), /Asks for\s+BBB\s+You\s+BBB/);
  await box.locator(`[data-course="${POLYU}"] [data-g="save"]`).click();
  assert.deepEqual(await p.evaluate(() => AltioraState.getShortlist()), [IMPERIAL, CAMBRIDGE, POLYU]);
  assert.doesNotMatch(await p.locator('#panel-shortlist').textContent(), /Every course on your list asks/);
  assert.doesNotMatch(await p.locator('#panel-shortlist').textContent(), /chance of|likelihood|probab/i);
  for (const width of [360, 768, 1440]) { await p.setViewportSize({ width, height: 900 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}`); }
  await t.close();
});

test('on a phone, Home shows the first step before any question', async () => {
  const t = await open({ yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027 });
  const [step, ask] = await t.p.evaluate(() => ['[data-next]', '[data-questions]'].map(q => document.querySelector(`#panel-home ${q}`)?.getBoundingClientRect().top ?? null));
  assert.ok(step != null && step < 844, `first step at ${step}`);
  if (ask != null) assert.ok(step < ask);
  await t.close();
});
