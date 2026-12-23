// @ts-check
/* global localStorage, sessionStorage, document, AltioraState -- used only inside page.evaluate / addInitScript (run in the browser) */
// End-to-end: the student data layer in a real browser at 375px.
// - Your profile: create, edit and delete with the network off; nothing is requested; a reload keeps it.
// - Targets: search and add, label, reorder; a target whose deciding rows are not verified shows no verdict.
// - An unreadable save: a banner, the saved data left untouched, download it, start again.
// - Restore: the preview lists the new parts; a future-version file is refused and nothing changes.
// Run: npm i --no-save playwright-core && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { go, unfold } from './nav.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const KEY = 'altiora_state_v1';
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

const seedState = (/** @type {string[]} */ shortlist) => JSON.stringify({ profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' }, interests: [], candidateFields: [], achievements: [], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: new Date().toISOString() }, shortlist, progress: {}, meta: { hasOnboarded: true } });

/** Open the Check my subjects page with `raw` saved once (null: nothing saved). */
async function open(/** @type {string | null} */ raw) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, acceptDownloads: true });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  const errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  if (raw != null) {
    await p.addInitScript((/** @type {[string, string]} */ [k, s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, raw]);
  }
  await p.goto(`${base}/app.html`);
  return { ctx, p, errors };
}
const saved = async (/** @type {any} */ p) => p.evaluate((/** @type {string} */ k) => localStorage.getItem(k), KEY);
const savedState = async (/** @type {any} */ p) => JSON.parse(await saved(p) ?? 'null');
const workspace = async (/** @type {any} */ p) => p.locator('#workspace:not(.hidden)').waitFor();

test('profile: create, edit and delete with the network off; nothing is requested; a reload keeps it', async () => {
  const { ctx, p, errors } = await open(seedState(['uk-maths-durham']));
  await workspace(p);
  // From here on the page has no network at all, and every request is counted.
  let requests = 0;
  // (A font weight used for the first time comes from this site and carries nothing.)
  p.on('request', (/** @type {any} */ r) => { if (!r.url().startsWith(`${base}/fonts/`)) requests += 1; });
  await ctx.setOffline(true);

  await go(p, 'profile');
  const panel = p.locator('#panel-profile:not(.hidden)');
  await panel.waitFor();
  assert.match(await panel.locator('[data-privacy-note]').innerText(), /stay on this device\. Altiora never sends them to a server\./);
  // Grades come from the curriculum's own list: the select offers exactly that list.
  const physics = panel.locator('[data-current-grade="Physics"]');
  assert.deepEqual(await physics.locator('option').allInnerTexts(), ['Current grade: not set', 'A*', 'A', 'B', 'C', 'D', 'E']);
  await physics.selectOption('B');
  await unfold(panel.locator('#testAddTest'));
  await panel.locator('#testAddTest').selectOption('ESAT');
  await panel.locator('#testAddStatus').selectOption('registered');
  await panel.locator('#testAddDate').fill('2026-10-14');
  await panel.locator('[data-test-add]').click();
  await unfold(panel.locator('#deadlineTitle'));
  await panel.locator('#deadlineTitle').fill('School reference request');
  await panel.locator('#deadlineDate').fill('2026-09-30');
  await panel.locator('#deadlineCourse').selectOption('uk-maths-durham');
  await panel.locator('[data-deadline-add]').click();
  await unfold(panel.locator('#pfNotes'));
  await panel.locator('#pfNotes').fill('Ask Ms K about the reference.');
  await panel.locator('#pfNotes').blur();
  // An incomplete deadline is refused with a message, and nothing is added.
  await panel.locator('#deadlineTitle').fill('No date yet');
  await panel.locator('[data-deadline-add]').click();
  assert.equal(await panel.locator('#deadlineError').innerText(), 'Give the deadline a name and a full date.');

  const st = await savedState(p);
  assert.deepEqual(st.profile.currentGrades, { Physics: 'B' });
  assert.deepEqual(st.profile.testPlans.map((/** @type {any} */ x) => [x.test, x.status, x.targetDate]), [['ESAT', 'registered', '2026-10-14']]);
  assert.deepEqual(st.deadlines.map((/** @type {any} */ d) => [d.title, d.date, d.courseId, d.done]), [['School reference request', '2026-09-30', 'uk-maths-durham', false]]);
  assert.equal(st.profile.notes, 'Ask Ms K about the reference.');
  assert.equal(requests, 0, 'editing the profile sends no request');

  // Edit and delete single items, still offline.
  await panel.locator('[data-test-plan] [data-test-field="status"]').selectOption('taken');
  await panel.locator('[data-deadline-done]').check();
  assert.equal((await savedState(p)).profile.testPlans[0].status, 'taken');
  assert.equal((await savedState(p)).deadlines[0].done, true);
  assert.equal(requests, 0);

  // A reload (the page itself needs the network to load) keeps everything.
  await ctx.setOffline(false);
  await p.reload();
  await workspace(p);
  await go(p, 'profile');
  await panel.waitFor();
  assert.equal(await panel.locator('[data-current-grade="Physics"]').inputValue(), 'B');
  assert.equal(await panel.locator('[data-test-plan] [data-test-field="test"]').inputValue(), 'ESAT');
  assert.equal(await panel.locator('[data-test-plan] [data-test-field="status"]').inputValue(), 'taken');
  assert.equal(await panel.locator('#pfNotes').inputValue(), 'Ask Ms K about the reference.');
  await unfold(panel.locator('[data-deadline]'));
  assert.match(await panel.locator('[data-deadline]').innerText(), /School reference request[\s\S]*30 Sep 2026 · Mathematics BSc, Durham University/);
  assert.equal(await panel.locator('[data-deadline-done]').isChecked(), true);

  // Remove one item, then delete the whole profile, offline again.
  await ctx.setOffline(true);
  requests = 0;
  await (await unfold(panel.locator('[data-test-remove]'))).click();
  assert.deepEqual((await savedState(p)).profile.testPlans, []);
  await panel.locator('[data-plan-erase]').click();
  await p.locator('#planDialog[open]').waitFor();
  assert.equal(await p.locator('#planDialogTitle').innerText(), 'Erase your plan from this device?');
  await ctx.setOffline(false);   // the erase reloads the page
  await Promise.all([p.waitForEvent('load'), p.click('#planDialog [data-plan-confirm]')]);
  const after = await savedState(p);
  assert.deepEqual(after.shortlist, []);
  assert.deepEqual(after.profile.testPlans, []);
  assert.equal(after.profile.notes, '');
  assert.equal(after.meta.hasOnboarded, false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('targets: search and add, label, reorder; a target with unchecked deciding rows shows no verdict', async () => {
  const { ctx, p, errors } = await open(seedState(['uk-maths-durham', 'ca-engineering-ubc']));
  await workspace(p);
  await go(p, 'universities', 'shortlist');
  const panel = p.locator('#panel-shortlist:not(.hidden)');
  await panel.waitFor();
  const targets = panel.locator('[data-targets]');
  assert.match(await panel.locator('[data-privacy-note]').innerText(), /never sends them to a server/);

  // Inline verification status and last-checked date on every target.
  const ubc = targets.locator('[data-target-row="ca-engineering-ubc"]');
  assert.match((await ubc.locator('[data-target-check]').innerText()).replace(/\s+/g, ' '), /^Partly verified Last checked \d{1,2} [A-Z][a-z]{2} \d{4} Source$/);
  // UBC's A-Level row is not verified: flagged. It asks for "advanced mathematics", which A-Level Maths may already be, so the card says to ask, never "missing".
  assert.match(await ubc.locator('[data-target-unchecked]').innerText(), /Not yet checked against the university’s page: A-Level requirements\./);
  const ubcCard = panel.locator('.course-card--saved', { hasText: 'University of British Columbia' });
  assert.match(await ubcCard.locator('.card-status').textContent(), /One subject level to check/);
  // No grade verdict: its A-Level row is not verified, so nothing compares against it.
  assert.doesNotMatch(await ubcCard.innerText(), /Predicted grades:/);
  assert.equal(await ubcCard.locator('[data-target-check-row][data-requirement-id$=":aLevel"]').count(), 0);
  // Durham's deciding rows are checked, so its card compares them.
  const durhamCard = panel.locator('.course-card--saved', { hasText: 'Durham University' });
  assert.equal(await durhamCard.locator('[data-target-unchecked]').count(), 0);
  assert.doesNotMatch(await panel.innerText(), /\b(Reach|Match|Safety) =|safet(y|ies)\b|chance/i);

  // Search and add.
  await targets.locator('#targetSearch').fill('oxford mathematics');
  const add = targets.getByRole('button', { name: 'Add Mathematics BA, University of Oxford to your targets' });
  await add.click();
  assert.deepEqual((await savedState(p)).shortlist, ['uk-maths-durham', 'ca-engineering-ubc', 'uk-maths-oxford']);
  assert.equal(await p.locator('#shortlistCount').innerText(), '3');

  // Label and reorder.
  await (await unfold(panel.locator('[data-target-tag="uk-maths-oxford"]'))).selectOption('dream');
  await panel.getByRole('button', { name: 'Move Mathematics BA, University of Oxford up' }).click();
  await panel.getByRole('button', { name: 'Move Mathematics BA, University of Oxford up' }).click();
  const st = await savedState(p);
  assert.deepEqual(st.shortlist, ['uk-maths-oxford', 'uk-maths-durham', 'ca-engineering-ubc']);
  assert.deepEqual(st.targetTags, { 'uk-maths-oxford': 'dream' });
  assert.equal(await panel.getByRole('button', { name: 'Move Mathematics BA, University of Oxford up' }).isDisabled(), true);
  // Targets are references: the saved plan holds the ids, nothing copied from the course.
  assert.doesNotMatch(await saved(p), /University of Oxford|lastVerified|aLevels/);

  // A reload keeps the order and the label.
  await p.reload();
  await workspace(p);
  await go(p, 'universities', 'shortlist');
  await panel.waitFor();
  assert.deepEqual((await panel.locator('[data-target-row] .achv-card__title').allInnerTexts()).map(s => s.replace(/^(\d+)\..*$/s, '$1')), ['1', '2', '3']);
  assert.match(await panel.locator('[data-target-row]').first().innerText(), /^1\. Mathematics BA/);
  assert.equal(await panel.locator('[data-target-tag="uk-maths-oxford"]').inputValue(), 'dream');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an unreadable save: a banner, the data left untouched, download it, then start again', async () => {
  const broken = '{"profile": {"stage": "building", "subjects": ["Maths"';
  const { ctx, p, errors } = await open(broken);
  await p.locator('[data-load-problem]').waitFor();
  const banner = p.locator('[data-load-problem]');
  assert.equal(await banner.getAttribute('role'), 'alert');
  assert.match(await banner.innerText(), /Altiora couldn’t read the plan saved in this browser\. It may be damaged\. It has not been changed or deleted\. Until you choose below, nothing you do here is saved\./);
  // Using the page changes nothing in storage.
  // @ts-ignore -- browser globals
  await p.evaluate(() => AltioraState.addToShortlist('uk-maths-durham'));
  assert.equal(await saved(p), broken);
  // Download gives back the exact saved text.
  const [dl] = await Promise.all([p.waitForEvent('download'), banner.getByRole('button', { name: 'Download the saved data' }).click()]);
  assert.match(dl.suggestedFilename(), /^altiora-unreadable-save-\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(await readFile(await dl.path(), 'utf8'), broken);
  // Start again asks first; Cancel keeps the data.
  await banner.getByRole('button', { name: 'Start again' }).click();
  await p.locator('#planDialog[open]').waitFor();
  await p.click('#planDialog [data-plan-cancel]');
  assert.equal(await saved(p), broken);
  await banner.getByRole('button', { name: 'Start again' }).click();
  await Promise.all([p.waitForEvent('load'), p.click('#planDialog [data-plan-confirm]')]);
  const fresh = await savedState(p);
  assert.equal(fresh.schemaVersion, 8);
  assert.deepEqual(fresh.shortlist, []);
  assert.equal(await p.locator('[data-load-problem]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('restore: the preview lists the new parts and replaces only on confirm; a future-version file changes nothing', async () => {
  const { ctx, p, errors } = await open(seedState(['uk-maths-durham', 'uk-maths-oxford']));
  await workspace(p);
  await p.evaluate(() => {
    // @ts-ignore -- browser globals
    const S = AltioraState;
    S.setCurrentGrade('Mathematics', 'A');
    S.addTestPlan({ test: 'TMUA', status: 'planned', targetDate: '2026-10-15' });
    S.setNotes('Hello');
    S.setTargetTag('uk-maths-oxford', 'reach');
    S.addDeadline({ title: 'Open day', date: '2026-06-20' });
  });
  // Home brings the plan up to date with what was just added. Looking again adds nothing.
  await go(p, 'home');
  const settled = await saved(p);
  await go(p, 'profile');
  await go(p, 'home');
  assert.deepEqual(JSON.parse(await saved(p) ?? '{}').planItems, JSON.parse(settled ?? '{}').planItems, 'a second look changes nothing');
  await go(p, 'profile');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#panel-profile [data-plan-save]')]);
  const file = await readFile(await dl.path(), 'utf8');
  const before = await saved(p);
  assert.doesNotMatch(file, /firstVisit|lastVisit/, 'visit times stay on the device');

  // On a second device: preview, Cancel changes nothing, confirm replaces.
  const other = await open(null);
  await other.p.locator('#planDialog').waitFor({ state: 'attached' });
  const dir = await mkdtemp(join(tmpdir(), 'altiora-'));
  const planPath = join(dir, 'plan.json');
  await writeFile(planPath, file);
  await other.p.setInputFiles('#backupImportFile', planPath);
  await other.p.locator('#planDialog[open]').waitFor();
  const rows = Object.fromEntries(await other.p.locator('#planDialog .plan-dialog__list div').evaluateAll(
    (/** @type {Element[]} */ els) => els.map(el => [el.querySelector('dt')?.textContent, el.querySelector('dd')?.textContent])));
  assert.equal(rows['Current grades'], '1 set');
  assert.equal(rows['Test plans'], '1 test');
  assert.equal(rows.Notes, '5 characters');
  assert.equal(rows['Your labels on targets'], '1 label');
  assert.equal(rows['Your deadlines'], '1 deadline');
  assert.equal(rows.Shortlist, '2 courses');
  const blank = await saved(other.p);
  await other.p.click('#planDialog [data-plan-cancel]');
  assert.equal(await saved(other.p), blank, 'Cancel replaces nothing');
  await other.p.setInputFiles('#backupImportFile', planPath);
  await other.p.locator('#planDialog[open]').waitFor();
  await Promise.all([other.p.waitForEvent('load'), other.p.click('#planDialog [data-plan-confirm]')]);
  const restored = JSON.parse(await saved(other.p) ?? '{}');
  const mine = JSON.parse(before ?? '{}');
  const noVisit = (/** @type {any} */ s) => ({ ...s, meta: { hasOnboarded: s.meta.hasOnboarded } });
  assert.deepEqual(noVisit(restored), noVisit(mine), 'round trip: every part of the plan came back');

  // A file from a newer version: refused, nothing changed.
  const env = JSON.parse(file);
  const futurePath = join(dir, 'future.json');
  await writeFile(futurePath, JSON.stringify({ ...env, schemaVersion: 99 }));
  const beforeFuture = await saved(other.p);
  await other.p.setInputFiles('#backupImportFile', futurePath);
  await other.p.locator('#planDialog[open]').waitFor();
  assert.equal(await other.p.locator('#planDialogTitle').innerText(), 'This file can’t be restored');
  assert.match(await other.p.locator('#planDialogBody').innerText(), /saved by a newer version of Altiora than this one\. Nothing has been changed\./);
  assert.equal(await saved(other.p), beforeFuture);
  assert.deepEqual(errors, []);
  assert.deepEqual(other.errors, []);
  await other.ctx.close();
  await ctx.close();
});
