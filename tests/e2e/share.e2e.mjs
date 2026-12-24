// @ts-check
/* global AltioraGuide, localStorage, sessionStorage, document, innerWidth -- used only inside page.evaluate / addInitScript (run in the browser) */
// End-to-end: sharing a copy and reviewing suggestions (Your profile → Share or review suggestions), at 375px.
// - Nothing is ticked to start with. The preview is exactly what is downloaded and copied, and no request is made.
// - A suggestions file is reviewed change by change; only accepted changes are saved; the gap analysis and
//   priorities follow, on Home, on Check and after a reload.
// - A bad file is refused with the reason, text from a file is never run as HTML, and account sync is absent.
// Run: npm i --no-save playwright-core && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { go } from './nav.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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

const require = createRequire(import.meta.url);
/** @type {any} */ const Schemas = require('../../context-schema.js');
const OXFORD_CS = 'uk-cs-oxford';   // A-Level A*AA verified
const seed = (/** @type {any} */ profile = {}) => JSON.stringify({
  schemaVersion: 6,
  profile: {
    stage: 'building', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
    predictedGrades: { Mathematics: 'A*', Physics: 'B', Chemistry: 'A' }, currentGrades: { Physics: 'C' },
    testPlans: [], notes: 'PRIVATE-NOTE', interests: [], candidateFields: [], achievements: [], applicationTasks: {},
    statementDrafts: { q1: 'PRIVATE-DRAFT', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: new Date().toISOString(), ...profile,
  },
  shortlist: [OXFORD_CS], progress: {}, meta: { hasOnboarded: true },
});
async function open(/** @type {string} */ raw = seed()) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const requests = /** @type {string[]} */ ([]);
  await ctx.route('**/*', (/** @type {any} */ r) => { requests.push(r.request().url()); return r.request().url().startsWith(base) ? r.continue() : r.abort(); });
  const p = await ctx.newPage();
  const errors = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  p.on('dialog', (/** @type {any} */ d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
  await p.addInitScript((/** @type {[string, string]} */ [k, s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, raw]);
  await p.goto(`${base}/app.html`);
  await p.locator('#panel-home:not(.hidden)').waitFor();
  await go(p, 'profile');
  await p.getByRole('button', { name: 'Share or review suggestions' }).click();
  await p.locator('#panel-share:not(.hidden)').waitFor();
  return { ctx, p, share: p.locator('#panel-share'), errors, requests };
}
const saved = (/** @type {any} */ p) => p.evaluate((/** @type {string} */ k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY);
const file = (/** @type {any[]} */ changes, /** @type {any} */ extra = {}) => JSON.stringify({ format: 'altiora-proposal', version: '1.0', createdAt: '2026-12-22T09:00:00Z', source: { name: 'Study helper' }, changes, ...extra });
const read = async (/** @type {any} */ p, /** @type {string} */ text) => { const paste = p.locator('[data-proposal-paste]'); if (await paste.getAttribute('open') === null) await paste.locator('summary').click(); await p.fill('#proposalText', text); await p.click('[data-proposal-read]'); };
const noOverflow = async (/** @type {any} */ p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 375px');

test('share: nothing is ticked, and the preview is exactly what is saved and copied', async () => {
  const { ctx, p, share, errors, requests } = await open();
  assert.equal(await share.locator('[data-share-section]').count(), 12);
  assert.equal(await share.locator('[data-share-section]:checked').count(), 0);
  await p.click('[data-share-make]');
  assert.equal(await share.locator('[data-share-preview]').count(), 0);
  assert.match(await share.locator('#shareError').innerText(), /at least one/);

  // A part that repeats others is off until they are ticked, and says which.
  assert.equal(await p.isDisabled('#share-gaps'), true);
  assert.equal(await share.locator('label:has(#share-gaps) [data-share-needs]').count(), 1);
  await p.check('#share-basics');
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'share-basics', 'the keyboard keeps its place');
  await p.click('[data-share-make]');
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'sharePreviewHead');
  const shown = await share.locator('[data-share-text]').textContent();
  const data = JSON.parse(shown);
  assert.deepEqual(Schemas.validate(Schemas.CONTEXT, data), []);
  assert.deepEqual(data.included, ['basics']);
  assert.deepEqual(Object.keys(data.profile).sort(), ['curriculum', 'subjects', 'yearGroup', 'yearsUntilApplication']);
  assert.doesNotMatch(shown, /PRIVATE|A\*|uk-cs-oxford/);
  await noOverflow(p);

  const before = requests.length;
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-share-download]')]);
  assert.match(dl.suggestedFilename(), /^altiora-shared-\d{4}-\d\d-\d\d\.json$/);
  assert.equal(await readFile(await dl.path(), 'utf8'), shown);
  await p.click('[data-share-copy]');
  await p.waitForFunction(() => document.getElementById('toast')?.textContent === 'Copied.');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), shown);
  assert.deepEqual(requests.slice(before).filter(u => !u.startsWith('blob:') && !u.startsWith(`${base}/fonts/`)), [], 'sharing makes no request');

  // Changing a tick removes the preview, so an old one can't be shared.
  await p.check('#share-notes');
  assert.equal(await share.locator('[data-share-preview]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('share: everything ticked is valid; unticking a part unticks what repeats it', async () => {
  const { ctx, p, share, errors } = await open();
  for (const id of ['basics', 'grades', 'tests', 'notes', 'targets', 'requirements', 'gaps', 'plan', 'deadlines', 'journey', 'progress', 'priorities']) await p.check(`#share-${id}`);
  await p.click('[data-share-make]');
  const shown = await share.locator('[data-share-text]').textContent();
  const data = JSON.parse(shown);
  assert.deepEqual(Schemas.validate(Schemas.CONTEXT, data), []);
  assert.ok(data.gapAnalysis[0].checks.some((/** @type {any} */ c) => c.requirementId === `2027:${OXFORD_CS}:aLevel` && c.status === 'not-met'));
  assert.ok(data.requirements.length && data.priorities.items.length);
  // The assessment that is shared is the one on Home, and what isn't settled says so.
  const home = await p.evaluate(() => { const g = AltioraGuide.position(); return { titles: g.advice.now.map((/** @type {any} */ c) => c.title), summary: g.advice.summary, phase: g.life.phase.label, checkIn: g.life.checkIn }; });
  assert.deepEqual({ titles: data.priorities.items.map((/** @type {any} */ i) => i.title), summary: data.priorities.summary, phase: data.journey.phase, checkIn: data.journey.nextCheckIn }, home);
  assert.match(shown, /PRIVATE-NOTE/);
  assert.doesNotMatch(shown, /PRIVATE-DRAFT/);
  await p.uncheck('#share-grades');
  assert.equal(await p.isChecked('#share-gaps'), false);
  assert.equal(await p.isChecked('#share-priorities'), false);
  assert.equal(await p.isChecked('#share-targets'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('suggestions: partly accepted; the gap analysis, priorities and the Check page follow', async () => {
  const { ctx, p, share, errors } = await open();
  const text = file([
    { id: 'phys', field: 'profile.predictedGrades', action: 'set', subject: 'Physics', from: 'B', to: 'A', reason: 'Your teacher raised it.' },
    { id: 'chem', field: 'profile.predictedGrades', action: 'set', subject: 'Chemistry', to: 'C' },
    { id: 'step', field: 'plan', action: 'add', value: { text: 'Do one timed Physics paper.', dueDate: '2099-01-15' } },
    { id: 'hist', field: 'profile.currentGrades', action: 'set', subject: 'History', to: 'A' },
  ]);
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-proposal-open]')]);
  await chooser.setFiles({ name: 'suggestions.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  const items = share.locator('[data-proposal-item]');
  await items.first().waitFor();
  assert.equal(await items.count(), 4);
  assert.equal(await share.locator('[data-proposal-choice]:checked').count(), 0, 'nothing is accepted in advance');
  assert.equal(await share.locator('[data-proposal-item="hist"] [data-proposal-choice]').count(), 0);
  assert.match(await share.locator('[data-proposal-item="hist"]').innerText(), /isn’t one of the subjects/);
  assert.match(await share.locator('[data-proposal-item="phys"]').innerText(), /Now\s*B\s*Suggested\s*A/i);
  assert.equal((await saved(p)).profile.predictedGrades.Physics, 'B', 'opening a file changes nothing');
  await p.click('[data-proposal-apply]');
  assert.match(await share.locator('#proposalApplyNote').innerText(), /haven’t accepted any/);
  await noOverflow(p);

  await share.locator('[data-proposal-choice="phys"][value="accept"]').check();
  await share.locator('[data-proposal-choice="chem"][value="reject"]').check();
  await share.locator('[data-proposal-choice="step"][value="accept"]').check();
  await p.click('[data-proposal-apply]');
  assert.match(await share.locator('#proposalResultHead').innerText(), /2 changes applied, 2 left out/);
  assert.match(await share.locator('[data-result-checks]').innerText(), /Not met[\s\S]*→[\s\S]*Met/i);
  assert.equal(await share.locator('[data-result-priorities]').count(), 1);
  await noOverflow(p);

  const want = { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' };
  assert.deepEqual((await saved(p)).profile.predictedGrades, want);
  await p.click('[data-share-home]');
  await go(p, 'plan');
  await p.click('[data-g="view"][data-id="all"]');
  assert.match(await p.locator('#panel-timeline [data-task-row]', { hasText: 'timed Physics paper' }).textContent(), /Suggested by Study helper/);
  // The Check page has the new grade, and does not write the old one back.
  await p.evaluate(() => /** @type {any} */ (globalThis).switchMode('check'));
  const rows = await p.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('#panel-check select')).map(s => [s.getAttribute('aria-label') ?? s.id, /** @type {any} */ (s).value])));
  assert.ok(Object.entries(rows).some(([k, v]) => /Physics/.test(k) && v === 'A'), JSON.stringify(rows));
  assert.deepEqual((await saved(p)).profile.predictedGrades, want);
  await p.reload();
  await p.locator('#panel-home:not(.hidden)').waitFor();
  assert.deepEqual((await saved(p)).profile.predictedGrades, want);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('suggestions: a bad file is refused with the reason; discarding changes nothing', async () => {
  const { ctx, p, share, errors } = await open();
  const was = await saved(p);
  const bad = file([{ id: '1', field: 'requirements', action: 'set', to: 'A' }]);
  await read(p, bad);
  assert.match(await share.locator('#proposalErrors').innerText(), /can’t be used\. Nothing has been changed[\s\S]*Change 1 tries to change “requirements”/);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'proposalErrors');
  assert.equal(await p.inputValue('#proposalText'), bad, 'the text is still there to correct');
  await read(p, '{"format":');
  assert.match(await share.locator('#proposalErrors').innerText(), /isn’t readable/);
  await noOverflow(p);

  // Text from a file is shown as text.
  const evil = '<img src=x onerror=alert(1)><b data-evil>x</b>';
  await read(p, file([{ id: '1', field: 'plan', action: 'add', value: { text: evil, dueDate: '2099-01-15' }, reason: evil }], { source: { name: evil, note: evil } }));
  await share.locator('[data-proposal-item]').waitFor();
  assert.equal(await share.locator('[data-evil], [data-proposal-review] img').count(), 0);
  await share.locator('[data-proposal-choice][value="accept"]').check();
  await p.click('[data-proposal-apply]');
  await p.click('[data-share-home]');
  await go(p, 'plan');
  await p.click('[data-g="view"][data-id="all"]');
  await p.locator('#panel-timeline [data-agenda] details').evaluateAll((/** @type {any[]} */ els) => els.forEach(e => { e.open = true; }));
  await p.locator('#panel-timeline [data-task-row]', { hasText: 'data-evil' }).locator('.alt-open').click();
  assert.equal(await p.locator('#panel-timeline [data-evil], #panel-timeline [data-task-row] img, #panel-task [data-evil], #panel-task img').count(), 0);
  assert.equal((await saved(p)).planItems.filter((/** @type {any} */ i) => i.type === 'suggested').length, 1);

  await p.evaluate(() => /** @type {any} */ (globalThis).switchMode('share'));
  await read(p, file([{ id: '1', field: 'profile.predictedGrades', action: 'set', subject: 'Physics', to: 'A' }]));
  await p.click('[data-proposal-discard]');
  assert.equal(await share.locator('[data-proposal-review]').count(), 0);
  assert.deepEqual((await saved(p)).profile, was.profile);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('account sync is absent, whatever the address or storage says', async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { localStorage.setItem('accountSync', 'true'); });
  await p.goto(`${base}/app.html?accountSync=true#accountSync`);
  await p.evaluate(() => /** @type {any} */ (globalThis).switchMode('profile'));
  assert.equal(await p.locator('[data-sync-scaffold]').count(), 0);
  assert.doesNotMatch(await p.locator('#panel-profile').innerText(), /sync/i);
  await ctx.close();
});
