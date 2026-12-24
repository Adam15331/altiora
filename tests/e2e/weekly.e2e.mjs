// @ts-check
/* global AltioraState, AltioraGuide, document, innerWidth, localStorage, Storage, window */
/* End-to-end: the week a student gets, on a phone and on a desktop. Eight
 * synthetic students (the brief's list), then editing, a check-in, undo,
 * help, moving and dropping a step, and a browser that can't save.
 * Needs playwright-core and a Chromium (see README). The clock is fixed. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { firstQuestions, go, unfold } from './nav.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' });
const KEY = 'altiora_state_v1';
const TODAY = '2026-12-22T09:00:00Z';
const SIZES = [{ width: 390, height: 844 }, { width: 1440, height: 900 }];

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
const grades = (/** @type {string[]} */ subjects, /** @type {string} */ g) => Object.fromEntries(subjects.map(s => [s, g]));
const seed = (/** @type {any} */ profile = {}, /** @type {any} */ extra = {}) => ({
  schemaVersion: 5,
  profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: grades(MATHS, 'B'), currentGrades: {}, testPlans: [], interests: [], candidateFields: ['engineering'], achievements: [],
    applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-20T09:00:00Z', notes: '', ...profile },
  shortlist: [], targetTags: {}, deadlines: [], planItems: [], progress: {}, meta: { hasOnboarded: true }, ...extra,
});

/** @param {any} state  saved once; null: a first visit @param {{width: number, height: number}} [viewport] @param {string} [at] */
async function open(state, viewport = SIZES[0], at = TODAY) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  /** @type {string[]} */ const outside = [];
  await ctx.route('**/*', (/** @type {any} */ r) => { if (r.request().url().startsWith(base)) return r.continue(); outside.push(r.request().url()); return r.abort(); });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(at));
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  if (state) await p.addInitScript((/** @type {[string, string]} */ [k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(state)]);
  await p.goto(`${base}/app.html`);
  const close = async () => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
    assert.deepEqual(errors, []);
    assert.deepEqual(outside.filter(u => !/cloudflareinsights/.test(u)), [], 'nothing leaves the site');
    await ctx.close();
  };
  return { p, ctx, close, home: p.locator('#panel-home') };
}
const text = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const saved = async (/** @type {any} */ p) => JSON.parse(await p.evaluate((/** @type {string} */ k) => localStorage.getItem(k), KEY));
// Every step the first three pieces of advice would open, in full.
const steps = (/** @type {any} */ p) => p.evaluate(() => AltioraGuide.position().advice.now.flatMap((/** @type {any} */ c) => c.tasks.map((/** @type {any} */ t) => t.text)));
const advice = async (/** @type {any} */ p) => (await p.locator('#panel-home [data-advice] [data-g="advice"]').allInnerTexts()).map((/** @type {string} */ x) => x.replace(/\s+/g, ' ').trim());
const NEVER = /\bchance|likelihood|probab|ineligible|not eligible|guarante/i;

for (const size of SIZES) {
  const on = size.width < 768 ? 'phone' : 'desktop';

  test(`${on} · Year 12, BBB, Imperial then Cambridge: a teacher review, a comparison and a source check, never a test-only plan`, async () => {
    const { p, home, close } = await open(seed({}, { shortlist: ['uk-electrical-imperial'] }), size);
    await home.locator('[data-advice]').first().waitFor();
    assert.match(await text(home.locator('[data-area-states]')), /Academics Needs attention Shortlist One ambitious course saved/);
    assert.match(await text(await unfold(home.locator('[data-summary]'))), /looks ambitious at BBB\. Some details still need checking for 2028 entry\./);
    assert.deepEqual(await advice(p), ['Prepare questions', 'Compare courses', 'Check requirements']);
    // The first action is in the first screenful, and it opens the task itself.
    const box = await home.locator('[data-main]').boundingBox();
    assert.ok(box.y + box.height < size.height, `the first action ends at ${box.y + box.height}px`);
    assert.doesNotMatch(await text(home), NEVER);

    // Save Cambridge: the note says what changed, without a reload.
    // @ts-ignore -- browser globals
    await p.evaluate(() => AltioraState.addToShortlist('uk-engineering-cambridge'));
    await p.locator('#changeNote:not(.hidden)').waitFor();
    assert.match(await text(p.locator('#changeNote')), /Cambridge Engineering is saved\..*View plan/);
    await p.click('#changeNote [data-g="go-plan"]');
    if (await p.locator('[data-pending]').count()) await p.click('[data-g="pending-yes"]');
    await (await unfold(p.locator('[data-g="view"][data-id="quarter"]'))).click();
    const s = await saved(p), open_ = s.planItems.filter((/** @type {any} */ i) => i.status === 'open');
    const areas = open_.map((/** @type {any} */ i) => i.area);
    assert.ok(areas.includes('academics') && areas.includes('universities'));
    assert.equal(open_.filter((/** @type {any} */ i) => i.type === 'test-check').length, 1, 'one shared ESAT check');
    assert.ok(!open_.some((/** @type {any} */ i) => ['test-book', 'test-timed'].includes(i.type)), 'no booking or timed paper');
    assert.match(await text(await unfold(p.locator('[data-checks] [data-check-row]').first().locator('xpath=..'))), /ESAT dates: not confirmed for 2028 entry/);
    await close();
  });

  test(`${on} · 14 and undecided: something to try today, and when to look back`, async () => {
    const { p, home, close } = await open(null, size);
    await firstQuestions(p, 'Year 10', 'Explore my interests');
    await home.locator('[data-advice]').first().waitFor();
    assert.equal(await home.locator('[data-advice]').first().getAttribute('data-advice'), 'try-two');
    await home.locator('[data-g="advice"]').first().click();
    assert.ok(await p.locator('#panel-task ol li').count() >= 2, 'concrete steps');
    await p.locator('#panel-task [data-t-field]').first().fill('I liked finding where it broke.');
    // Finishing it means saying whether they'd do more of it: the plan needs that, not a tick.
    assert.equal(await p.locator('#panel-task [data-g="done"]').count(), 0);
    await p.locator('#panel-task [data-outcome]').getByRole('button', { name: 'Yes' }).click();
    assert.match(await text(p.locator('#panel-task')), /^Done:/);
    const s = await saved(p);
    assert.ok(s.planItems.some((/** @type {any} */ i) => i.type === 'reflect' && i.dueDate > '2026-12-22'), 'a dated reflection');
    assert.equal(s.profile.entryYear, 2030);
    await close();
  });

  test(`${on} · choosing A-Levels: what dropping a subject does to real courses, before anything is saved`, async () => {
    const { p, close } = await open(seed({ yearGroup: 'Year 11', yearsUntilApplication: 2, stage: 'choosing', predictedGrades: null, visitReason: 'subjects' }, { shortlist: ['uk-electrical-imperial'] }), size);
    assert.equal(await p.locator('#panel-home [data-advice]').count() > 0, true);
    await go(p, 'explore', 'plan');
    // Their own subjects on one side, and the same without Physics on the other.
    assert.match(await text(p.locator('#panel-plan')), /Your saved subjects stay the same/);
    const other = p.locator('#panel-plan [data-combo="1"]');
    for (const s of await other.locator('[data-g="cs-drop"]').all()) { if (await s.count()) await other.locator('[data-g="cs-drop"]').first().click(); }
    for (const s of ['Mathematics', 'Further Mathematics', 'Economics']) await other.locator('[data-combo-add]').selectOption(s);
    const out = await text(p.locator('[data-saved-effect="uk-electrical-imperial"]'));
    assert.match(out, /^Imperial Electrical & Electronic Engineering Looks right \(2027 entry\) May need Physics$/);
    assert.match(await text(p.locator('#panel-plan [data-only="0"]')), /Look right with your subjects only \(\d+\) With idea B: .*(Asks for|May need) Physics/);
    assert.deepEqual((await saved(p)).profile.subjects.slice().sort(), MATHS.slice().sort(), 'nothing saved');
    await close();
  });

  test(`${on} · US applicant, SAT practice 990 then 1240: the weaker section comes next, and no target score is invented`, async () => {
    const { p, home, close } = await open(seed({ qualificationSystem: 'US_AP', subjects: [], predictedGrades: null, yearGroup: 'Grade 11', attempts: [
      { id: 'a1', test: 'SAT', date: '2026-10-10', official: false, total: 990, sections: { rw: 480, math: 510 } }, { id: 'a2', test: 'SAT', date: '2026-12-12', official: false, total: 1240, sections: { rw: 560, math: 680 } }] }, { schemaVersion: 6, shortlist: ['us-cs-mit'] }), size);
    await home.locator('[data-advice]').first().waitFor();
    const all = await text(home);
    assert.ok((await steps(p)).some((/** @type {string} */ x) => /Review your SAT mistakes by topic/.test(x)), 'a targeted review is in the top three');
    assert.equal(await home.locator('[data-advice^="test-review"]').count(), 1);
    await p.evaluate(() => { const c = AltioraGuide.position().advice.now.find((/** @type {any} */ x) => x.key.startsWith('test-review')); if (!/1240/.test(c.why)) throw new Error(c.why); });   // the reason uses their own score
    assert.doesNotMatch(all, /\b(1[3-6]\d\d)\b/, 'no score the student didn’t enter');
    await go(p, 'progress');
    const log = await text(p.locator('[data-test-log]'));
    assert.match(log, /1240/); assert.match(log, /250/); assert.match(log, /Reading and Writing/);
    await close();
  });

  test(`${on} · strong grades, no experience: one small subject activity`, async () => {
    const { p, home, close } = await open(seed({ predictedGrades: grades(MATHS, 'A*') }, { shortlist: ['uk-electrical-imperial'] }), size);
    await home.locator('[data-advice]').first().waitFor();
    const s = await saved(p);
    const act = s.planItems.find((/** @type {any} */ i) => i.type === 'activity');
    assert.ok(act && act.minutes <= 60, 'an activity of an hour or less');
    assert.ok((await steps(p)).some((/** @type {string} */ x) => /paper bridge/i.test(x)), 'and it is in the top three');
    assert.doesNotMatch(await text(home), NEVER);
    await close();
  });

  test(`${on} · no shortlist, no predictions: useful without inventing anything`, async () => {
    const { p, home, close } = await open(seed({ subjects: [], predictedGrades: null, candidateFields: [] }), size);
    await home.locator('[data-advice]').first().waitFor();
    assert.ok((await advice(p)).length >= 2);
    const s = await saved(p);
    assert.deepEqual([s.shortlist, s.profile.subjects, s.profile.predictedGrades], [[], [], null]);
    await close();
  });

  test(`${on} · overloaded during mocks: a lighter week that says what waits, and undo`, async () => {
    const { p, close } = await open(seed({ availability: { minutes: 240, blocks: [{ from: '2027-01-04', to: '2027-01-15', kind: 'exams' }] } }, { schemaVersion: 6, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'] }), size);
    await p.locator('#panel-home [data-advice]').first().waitFor();
    const before = (await saved(p)).planItems.map((/** @type {any} */ i) => [i.key, i.dueDate, i.status]);
    await go(p, 'plan', 'checkin');
    await (await unfold(p.locator('#ciMinutes'))).selectOption('30');
    await p.click('[data-g-form="checkin"] [type="submit"]');
    assert.match(await text(p.locator('[data-ci-summary]')), /You have 30 minutes this week|exam/i);
    assert.ok(await p.locator('[data-group="moved"] [data-ci-accept], [data-group="paused"] [data-ci-accept], [data-ci-paused] [data-ci-accept]').count() >= 1, 'something waits');
    assert.deepEqual((await saved(p)).planItems.map((/** @type {any} */ i) => [i.key, i.dueDate, i.status]), before, 'nothing saved before approval');
    await p.click('[data-g="ci-accept"]');
    assert.match(await text(p.locator('#panel-checkin')), /Next check-in/);
    assert.equal((await saved(p)).review.lastOn, '2026-12-22');
    await p.click('#panel-checkin [data-g="undo"]');
    assert.deepEqual((await saved(p)).planItems.map((/** @type {any} */ i) => [i.key, i.dueDate, i.status]), before, 'undone');
    assert.equal((await saved(p)).review.lastOn, '');
    await close();
  });

  test(`${on} · applying across countries: official, school and unknown dates are told apart`, async () => {
    const { p, home, close } = await open(seed({ yearGroup: 'Year 13', yearsUntilApplication: 0, stage: 'applying', predictedGrades: grades(MATHS, 'A') }, { schemaVersion: 6, shortlist: ['uk-maths-durham', 'us-cs-mit'],
      deadlines: [{ id: 'd1', title: 'School reference date', date: '2027-01-05', courseId: null, done: false, owner: 'school' }] }), size);
    await home.locator('[data-date-row]').first().waitFor();
    await go(p, 'plan');
    await p.click('[data-g="view"][data-id="all"]');
    const own = p.locator('[data-agenda] [data-date-row][data-source-type="student"]'), official = p.locator('[data-agenda] [data-date-row][data-source-type="official"]');
    assert.match(await text(await unfold(own)), /School date, added by you.*Not verified/i);
    assert.ok(await official.count() >= 1);
    for (const r of await official.all()) assert.equal(await r.locator('a[data-source-link]').count(), 1);
    assert.match(await text(official.filter({ hasText: 'UCAS' }).first()), /13 Jan 2027, 18:00.*UK time/);
    await close();
  });
}

test('a mark changes the plan and says so; a teacher meeting done with no outcome asks one short question', async () => {
  const { p, close } = await open(seed({}, { shortlist: ['uk-electrical-imperial'] }));
  await go(p, 'progress');
  const f = p.locator('[data-g-form="grade"]');
  await (await unfold(f.locator('[name="subject"]'))).selectOption('Physics');
  await f.locator('[name="grade"]').selectOption('C');
  await (await unfold(f.locator('[name="date"]'))).fill('2026-12-15');
  await f.locator('[name="topic"]').fill('Circuits');
  await f.locator('[name="difficulty"]').selectOption({ label: 'I ran out of time' });
  await f.locator('[type="submit"]').click();
  await p.locator('#changeNote:not(.hidden)').waitFor();
  assert.match(await text(p.locator('#changeNote')), /Your mark is saved\. One mark doesn’t change your predicted grades.* Added to your plan: Physics:/);
  await p.click('#changeNote [data-g="note-close"]');
  await go(p, 'home');
  const fix = p.locator('[data-advice^="fix:"]');
  assert.match(await text(fix), /Physics: work on Circuits.*You said: “I ran out of time/);
  assert.deepEqual((await saved(p)).profile.predictedGrades.Physics, 'B', 'the prediction is the teacher’s');

  await go(p, 'plan');
  const row = p.locator('[data-task-row]', { hasText: 'Prepare my teacher meeting' });
  await row.getByRole('button', { name: /^Done/ }).click();
  assert.match(await text(p.locator('#panel-task')), /Done: Prepare my teacher meeting/);
  await p.getByRole('button', { name: 'Open next step' }).click();
  await p.locator('#panel-task h1', { hasText: 'Meet your teacher' }).waitFor();
  // Still waiting: the step stays open, and Home says what it waits for.
  await p.locator('#panel-task [data-outcome]').getByRole('button', { name: 'I’m waiting for a time' }).click();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  assert.match(await text(p.locator('#panel-home [data-waiting]')), /Meet your teacher.*I’m waiting for a time · Back /);
  assert.deepEqual((await saved(p)).planItems.filter((/** @type {any} */ i) => i.type === 'meeting').map((/** @type {any} */ i) => [i.done, i.outcome]), [[false, 'waiting']]);
  await p.click('#panel-home [data-waiting] [data-g="task"]');
  await p.locator('#panel-task [data-outcome]').getByRole('button', { name: 'Yes, but nothing was agreed' }).click();
  assert.match(await text(p.locator('#panel-task')), /^Done:/);
  assert.deepEqual((await saved(p)).profile.predictedGrades.Physics, 'B', 'a tick is not an improvement');
  await close();
});

test('a step: the agenda is editable and kept; help makes it smaller; move and not relevant; back and forward', async () => {
  const { p, close } = await open(seed({}, { shortlist: ['uk-electrical-imperial'] }));
  await p.locator('#panel-home [data-g="advice"]').first().click();
  await p.locator('#panel-task h1').waitFor();
  await p.locator('#panel-task [data-t-field]').first().fill('Mechanics test, 54%');
  await p.click('#panel-task [data-g="t-help"]');
  assert.match(await text(p.locator('[data-smaller]')), /Find one marked piece of work/);
  await p.goBack();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  await p.goForward();
  await p.locator('#panel-task h1').waitFor();
  assert.equal(await p.locator('#panel-task [data-t-field]').first().inputValue(), 'Mechanics test, 54%');
  await p.reload();
  assert.match(JSON.stringify((await saved(p)).planItems), /Mechanics test, 54%/);

  await go(p, 'plan');
  const row = p.locator('[data-task-row]', { hasText: 'Compare Imperial' });
  await row.getByRole('button', { name: /^Change/ }).click();
  await row.locator('input[type="date"]').fill('2026-12-27');
  await row.locator('[data-move-slot] button').first().click();
  const moved = (await saved(p)).planItems.find((/** @type {any} */ i) => i.type === 'compare');
  assert.deepEqual([moved.dueDate, moved.pinned], ['2026-12-27', true]);
  const check = p.locator('[data-task-row]', { hasText: 'Check Imperial' });
  await check.getByRole('button', { name: /^Change/ }).click();
  await check.getByRole('button', { name: /^Not relevant/ }).click();
  assert.equal((await saved(p)).planItems.find((/** @type {any} */ i) => i.type === 'source-check').status, 'dismissed');
  await p.reload();
  assert.ok(!(await steps(p)).some((/** @type {string} */ x) => /Check Imperial/.test(x)), 'a dismissed step stays away');
  await close();
});

test('a new entry year: old dates stay in history, and nothing from another year becomes a deadline', async () => {
  const { p, close } = await open(seed({ yearGroup: 'Year 13', yearsUntilApplication: 0, stage: 'applying' }, { shortlist: ['uk-maths-durham'] }));
  await go(p, 'plan');
  await p.click('[data-g="view"][data-id="all"]');
  assert.ok(await p.locator('[data-agenda] [data-source-type="official"]').count() >= 1);
  await go(p, 'profile');
  await (await unfold(p.locator('#pfEntry'))).selectOption('2028');
  await p.locator('#changeNote:not(.hidden)').waitFor();
  await go(p, 'plan');
  await p.click('[data-g="view"][data-id="all"]');
  assert.equal(await p.locator('[data-agenda] [data-source-type="official"]').count(), 0);
  assert.match(await text(await unfold(p.locator('[data-checks] [data-check-row]').first().locator('xpath=..'))), /not confirmed for 2028 entry/);
  await close();
});

test('a browser that can’t save: a lasting warning with a way to keep a copy', async () => {
  const ctx = await browser.newContext({ viewport: SIZES[0], acceptDownloads: true });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await p.goto(`${base}/app.html`);
  await firstQuestions(p, 'Year 10');
  const w = p.locator('[data-storage-warning]');
  await w.waitFor();
  assert.match(await text(w), /save/i);
  const [dl] = await Promise.all([p.waitForEvent('download'), w.getByRole('button').first().click()]);
  assert.match(dl.suggestedFilename(), /\.json$/);
  await go(p, 'plan');
  assert.equal(await w.count(), 1, 'it stays');
  await ctx.close();
});

test('old routes and links still work', async () => {
  const { p, close } = await open(seed({}, { shortlist: ['uk-electrical-imperial'] }));
  await p.evaluate(() => /** @type {any} */ (globalThis).switchMode('month'));
  await p.locator('#panel-timeline:not(.hidden)').waitFor();
  await p.goto(`${base}/app.html?view=checkin`);
  await p.locator('#panel-checkin:not(.hidden)').waitFor();
  await close();
});

/* ─── Final year, answers and coming back ─── */
const FINAL = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, stage: 'applying', predictedGrades: grades(MATHS, 'A'), candidateFields: ['maths'] };
const top = (/** @type {any} */ p, /** @type {string} */ q) => p.locator(q).first().evaluate((/** @type {any} */ e) => Math.round(e.getBoundingClientRect().top + window.scrollY));

test('a Year 13 who hasn’t said whether they applied still gets help, and isn’t asked during exams', async () => {
  const state = seed(FINAL, { shortlist: ['uk-maths-durham', 'uk-electrical-imperial'] });
  const { p, close } = await open(state, SIZES[0], '2027-02-23T09:00:00Z');
  assert.equal(await p.locator('#panel-home [data-question]').count(), 1);
  assert.ok(await p.locator('#panel-home [data-advice]').count() >= 2, 'the question doesn’t block the rest');
  assert.ok(await top(p, '#panel-home [data-next]') < 844, 'the first step starts on the first screen, under the question');
  await p.clock.setFixedTime(new Date('2027-05-20T09:00:00Z')); await p.reload();
  assert.equal(await p.locator('#panel-home [data-question]').count(), 0, 'no questions during exams');
  assert.equal(await p.locator('#panel-home [data-quiet]').getAttribute('data-quiet'), 'on-track');
  await p.clock.setFixedTime(new Date('2027-08-20T09:00:00Z')); await p.reload();
  // Both answers that matter: results open, the other one tap below.
  const asked = await p.locator('#panel-home [data-question]').evaluateAll((/** @type {any[]} */ l) => l.map(e => [e.dataset.question.split(':')[0], e.checkVisibility({ contentVisibilityAuto: true })]));
  assert.deepEqual(asked, [['results', true], ['applied', false]]);
  await unfold(p.locator('#panel-home [data-question^="applied"]'));
  assert.ok(await p.locator('#panel-home [data-question^="applied"] button').first().isVisible());
  await p.locator('#panel-home [data-question^="results"] button', { hasText: 'lower' }).click();
  assert.match(await p.locator('#panel-home').innerText(), /next route[\s\S]*Clearing/, 'one tap changes the advice');
  await close();
});
test('saying “the year after” moves the plan and says so', async () => {
  const { p, close } = await open(seed(FINAL, { shortlist: ['uk-maths-durham'] }), SIZES[0], '2027-02-23T09:00:00Z');
  await p.locator('#panel-home [data-advice^="options:"] [data-g="advice"]').click();
  await p.locator('#panel-task [data-outcome] button', { hasText: 'the year after' }).click();
  assert.match(await p.locator('#panel-task [data-outcome-done]').innerText(), /Your plan now aims for that year/);
  await p.locator('#panel-task [data-g="go-home"]').click();
  assert.match(await p.locator('[data-entry-line]').innerText(), /2028 entry/i);
  assert.match(await (await unfold(p.locator('[data-summary]'))).innerText(), /Final exams usually start in May 2027/);
  assert.equal(await p.locator('#yearSelect:not(.hidden)').count(), 0, 'and doesn’t ask for their year again');
  await close();
});
test('exam dates are added inside the step, and used at once', async () => {
  const journey = { applications: { 'uk-maths-durham': { status: 'submitted', on: '2027-01-10', decision: 'conditional', reply: 'accepted' }, 'uk-electrical-imperial': { status: 'submitted', on: '2027-01-10', decision: 'rejected' } }, answers: {} };
  const { p, close } = await open(seed(FINAL, { schemaVersion: 7, journey, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'] }), SIZES[0], '2027-04-05T09:00:00Z');
  assert.doesNotMatch(await p.locator('#panel-home').innerText(), /Imperial/, 'nothing about a course that said no');
  const id = await p.evaluate(() => AltioraState.getPlanItems().find((/** @type {any} */ i) => i.type === 'exam-dates')?.id);
  assert.ok(id, 'the step is in the plan');
  await p.evaluate((/** @type {string} */ i) => AltioraGuide.openTask(i), id);
  await p.fill('#panel-task [name="from"]', '2027-05-12'); await p.fill('#panel-task [name="to"]', '2027-06-18');
  await p.click('#panel-task [data-g-form="block"] [type="submit"]');
  assert.match(await p.locator('#panel-task h1').innerText(), /^Done/);
  await p.locator('#panel-task [data-g="go-home"]').click();
  assert.match(await p.locator('#panel-home [data-phase]').innerText(), /Final exams\s+12 May 2027/);
  await close();
});
