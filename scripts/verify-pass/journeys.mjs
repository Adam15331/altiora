#!/usr/bin/env node
/* The three students used to compare one version of the engine with another.
 *
 *   node scripts/verify-pass/journeys.mjs <root> [port]          prints every visit
 *   git worktree add /tmp/old <commit>                           an older version to compare with
 *
 * The student is the same whichever version is served: same start, same visits,
 * same events, and at each visit the two earliest open steps are marked done.
 * They never answer a question, because older versions have none to answer.
 * Every event is checked after it runs, so one that did nothing stops the run
 * instead of quietly giving the two versions different students. */
/* global AltioraState, document, localStorage, switchMode */
import { createRequire } from 'node:module';
import path from 'node:path';
import { serve } from './matching/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = path.resolve(process.argv[2] ?? '.'), port = Number(process.argv[3] ?? 8861);
const server = await serve(root, port);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });

const SUBJECTS = ['Mathematics', 'Further Mathematics', 'Physics'];
const grades = g => Object.fromEntries(SUBJECTS.map(s => [s, g]));
const START = '2026-12-22', DAY = 864e5;
/** [week, what to run in the page, what must then be true] */
const save = (week, id) => [week, `AltioraState.addToShortlist('${id}')`, `AltioraState.getState().shortlist.includes('${id}')`];
const predict = (week, g) => [week, `AltioraState.setProfile({ predictedGrades: ${JSON.stringify(grades(g))} })`, `Object.values(AltioraState.getProfile().predictedGrades).every(x => x === '${g}')`];
const STUDENTS = [
  { name: 'A: Year 11, adds little', weeks: 88, step: 4, year: 'Year 11', years: 2, events: [save(20, 'uk-electrical-imperial')] },
  { name: 'B: Year 12, BBB rising to AAA', weeks: 60, step: 3, year: 'Year 12', years: 1, profile: { predictedGrades: grades('B'), stage: 'building' }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], events: [predict(12, 'A')] },
  { name: 'C: Year 13, never says whether they applied', weeks: 42, step: 3, year: 'Year 13', years: 0, profile: { predictedGrades: grades('A'), stage: 'applying' }, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'], events: [] },
];

async function live({ name, weeks, step, year, years, profile = {}, shortlist = [], events }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('**/*', r => (r.request().url().startsWith(`http://localhost:${port}/`) ? r.continue() : r.abort()));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const saved = { schemaVersion: 6, shortlist, progress: {}, meta: { hasOnboarded: true }, profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', subjects: SUBJECTS, predictedGrades: null, interests: [], candidateFields: ['engineering'], achievements: [], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: year, yearsUntilApplication: years, yearSetAt: `${START}T09:00:00.000Z`, ...profile } };
  await page.addInitScript(s => { if (!localStorage.altiora_state_v1) localStorage.altiora_state_v1 = s; }, JSON.stringify(saved));
  const rows = [];
  for (let week = 0; week < weeks; week += step) {
    const now = new Date(Date.parse(`${START}T09:00:00Z`) + week * 7 * DAY), today = now.toISOString().slice(0, 10), notes = [];
    await page.clock.setFixedTime(now);
    await page.goto(`http://localhost:${port}/app.html`);
    const prompt = page.locator('#yearSelect:not(.hidden)');
    if (await prompt.isVisible()) {   // a new school year: they choose the next one
      const before = await page.evaluate(() => AltioraState.getProfile().yearsUntilApplication);
      await page.locator(`#yearSelect [data-years="${Math.max(0, before - 1)}"]`).first().click();
      notes.push('new school year');
    }
    for (const [at, run, holds] of events) {
      if (at < week || at >= week + step) continue;
      await page.evaluate(run);
      if (!await page.evaluate(holds)) throw new Error(`${name}: the event in week ${at} did nothing: ${run}`);
      notes.push('event');
    }
    await page.evaluate(() => switchMode('home'));
    const seen = await page.evaluate(() => ({
      steps: [...document.querySelectorAll('#panel-home [data-advice]')].map(e => (e.querySelector('[data-g=advice]')?.textContent ?? '').replace(/\s+/g, ' ').trim()),
      asks: document.querySelectorAll('#panel-home [data-question]').length,
      quiet: document.querySelector('#panel-home [data-quiet]')?.getAttribute('data-quiet') ?? '',
      summary: document.querySelector('#panel-home [data-summary]')?.textContent.trim() ?? '',
    }));
    rows.push({ today, notes, ...seen });
    await page.evaluate(day => AltioraState.getPlanItems().filter(x => !x.done && x.status === 'open').sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 2)
      .forEach(x => AltioraState.updatePlanItem(x.id, { done: true, doneOn: day })), today);
    await page.waitForTimeout(450);   // saving waits a moment after a change
  }
  await context.close();
  const top = new Map();
  for (const r of rows) if (r.steps[0]) top.set(r.steps[0], (top.get(r.steps[0]) ?? 0) + 1);
  const most = [...top].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const lines = rows.map(r => `${r.today}${r.notes.map(n => ` <${n}>`).join('')} ${r.asks ? `[${r.asks} asked] ` : ''}${r.summary.slice(0, 120)}\n    ${r.steps.join(' / ') || `NOTHING ${r.quiet}`}`);
  return `\n##### ${name}: ${rows.length} visits, ${rows.filter(r => !r.steps.length).length} with nothing to do, ${top.size} different first steps, most repeated ${most[1]}x “${most[0].slice(0, 70)}”, ${errors.length} errors\n${lines.join('\n')}`;
}

try { console.log((await Promise.all(STUDENTS.map(live))).join('\n')); }
finally { await browser.close(); server.close(); }
