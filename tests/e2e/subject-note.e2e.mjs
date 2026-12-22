// @ts-check
/* global localStorage, courses, checkStatusFor, switchMode -- used only inside page.evaluate / addInitScript (run in the browser: top-level names of main.js and the data files) */
// End-to-end: course.subjectNote. A subject requirement the engine cannot match on (Glasgow Law:
// "A-level Humanities at A", IB "HL English at 6") shows on the card in the university's own words,
// on every status and in place of the generic Law line. Display only: the verdict does not move.
// Run: npm run test:e2e  (playwright-core is a devDependency; set CHROMIUM_PATH if Chromium is not at /opt/pw-browsers/chromium)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const BASE_PROFILE = { stage: 'building', interests: [], candidateFields: [], achievements: [], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1 };
const STUDENTS = /** @type {Record<string, {sys: string, subjects: string[], predicted: any}>} */ ({
  // A matching-hash fixture: no humanities subject.
  ukSciences: { sys: 'UK_A_Level', subjects: ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry'], predicted: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*', Chemistry: 'A*' } },
  // History at B: the overall offer is met, the Humanities-at-A requirement is not.
  ukHistoryB: { sys: 'UK_A_Level', subjects: ['History', 'Mathematics', 'Economics', 'Physics'], predicted: { History: 'B', Mathematics: 'A*', Economics: 'A*', Physics: 'A*' } },
  ib: { sys: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry HL'], predicted: '38' },
  sg: { sys: 'SG_A_Level', subjects: ['H2 Mathematics', 'H2 Physics', 'H2 Chemistry'], predicted: { 'H2 Mathematics': 'A', 'H2 Physics': 'A', 'H2 Chemistry': 'A' } },
});

/** @param {typeof STUDENTS[string]} s */
async function glasgowLaw(s) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const st = { profile: { ...BASE_PROFILE, qualificationSystem: s.sys, subjects: s.subjects, predictedGrades: s.predicted, yearSetAt: new Date().toISOString() }, shortlist: [], progress: {}, meta: { hasOnboarded: true } };
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.addInitScript((/** @type {string} */ v) => localStorage.setItem('altiora_state_v1', v), JSON.stringify(st));
  await p.goto(`${base}/app.html`);
  // @ts-ignore -- browser globals
  await p.waitForFunction(() => typeof checkStatusFor === 'function' && typeof courses !== 'undefined');
  // @ts-ignore -- browser globals
  await p.evaluate(() => switchMode('check'));
  await p.locator('#panel-check .course-card').first().waitFor();
  await p.fill('#resultSearchInput', 'University of Glasgow');
  const card = p.locator('#panel-check .course-card:not(.hidden)', { hasText: 'Law LLB' }).filter({ hasText: 'University of Glasgow' }).first();
  await card.waitFor();
  // @ts-ignore -- browser globals
  const status = await p.evaluate(() => checkStatusFor(courses.find((/** @type {any} */ c) => c.id === 'uk-law-glasgow')).status);
  const lines = (await card.locator('.card-field-core').allInnerTexts()).map(t => t.trim());
  const text = await card.locator('[data-assessment-text]').innerText();
  const label = (await card.locator('.card-status').innerText()).trim();
  await ctx.close();
  return { status, lines, text, label };
}

const ukLine = 'The university’s page also asks for “A-level Humanities at A”. Altiora can’t check this for you.';

test('no humanities subject: the card quotes Glasgow\'s requirement instead of the generic Law line', async () => {
  const r = await glasgowLaw(STUDENTS.ukSciences);
  assert.equal(r.status, 'amber', 'the old engine does not move');
  assert.deepEqual(r.lines, [], 'not the generic Law line too');
  assert.ok(r.text.includes(ukLine), r.text);
  assert.match(r.label, /one subject rule to check/i);
});

test('History at B: the requirement shows, and the card is not called a match', async () => {
  const r = await glasgowLaw(STUDENTS.ukHistoryB);
  assert.equal(r.status, 'green', 'the old engine does not move, and no page shows it');
  assert.doesNotMatch(r.label, /strong match|^subjects and grades fit$/i);
  assert.ok(r.text.includes(ukLine), r.text);
});

test('IB: the card quotes the IB requirement', async () => {
  const r = await glasgowLaw(STUDENTS.ib);
  assert.ok(r.text.includes('The university’s page also asks for “HL English at 6”. Altiora can’t check this for you.'), r.text);
});

test('a system with no subjectNote keeps the existing card', async () => {
  const r = await glasgowLaw(STUDENTS.sg);
  assert.doesNotMatch(r.text, /also asks for “/);
  assert.ok(r.lines.every(t => t === 'Check whether this course prefers particular subjects.'), JSON.stringify(r.lines));
});
