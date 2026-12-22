#!/usr/bin/env node
// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * npm run validate — fails (exit 1) if any admissions-requirement data
 * is malformed: a course with no record or a missing category, a
 * verified entry without a source or date, a future date, an unknown
 * status, or a current-cycle entry that disagrees with the matching
 * engine's copy in data/courseRequirements.js, or an official date whose
 * source, status, check date or quote is missing. Warnings (stale checks)
 * are printed but do not fail.
 * ═══════════════════════════════════════════════════════════════ */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadConfig, loadCourses, loadCycle, loadRetiredCourses, cyclePath, today } from './lib/requirements-io.mjs';
import { buildReport, REPORT_PATH } from './requirements-report.mjs';
import { validateConfig, validateCycle, validateRetired } from './lib/validate-requirements.mjs';
import { validateInterviews } from './lib/validate-interviews.mjs';
import { validateDeadlines, validateSittings } from './lib/validate-deadlines.mjs';
import { createRequire } from 'node:module';

const config = loadConfig();
// Hosts whose pages count as official requirement sources.
const officialHosts = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/requirements/source-hosts.json'), 'utf8')).official);
const courses = loadCourses();
const todayIso = today();

/** @type {import('./lib/validate-requirements.mjs').Problem[]} */
const problems = [...validateConfig(config)];
for (const cycleId of Object.keys(config.cycles ?? {})) {
  if (!fs.existsSync(cyclePath(cycleId))) {
    problems.push({ level: 'error', where: cycleId, message: `config lists cycle ${cycleId} but data/requirements/${cycleId}.js does not exist` });
    continue;
  }
  problems.push(...validateCycle(loadCycle(cycleId), { config, courses, today: todayIso, officialHosts }));
}

// Interview information (display only): same provenance rule as requirement rows.
const { interviewData } = createRequire(import.meta.url)(path.join(ROOT, 'data/interviews.js'));
problems.push(...validateInterviews(interviewData, { courses, today: todayIso }));

// Retired course ids: never a course id, a requirements record or an interview mapping again.
const retired = loadRetiredCourses();
const allCycles = Object.fromEntries(Object.keys(config.cycles ?? {}).filter(c => fs.existsSync(cyclePath(c))).map(c => [c, loadCycle(c)]));
problems.push(...validateRetired(retired, { courses, cycles: allCycles, interviews: interviewData, today: todayIso }));

// The site must load the CURRENT cycle's data file.
const appHtml = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
// Official dates, one file per entry year: every file is checked, and the site loads one of them.
const deadlineFiles = fs.readdirSync(path.join(ROOT, 'data/deadlines')).filter(f => /^\d{4}\.js$/.test(f));
let officialDates = 0;
for (const f of deadlineFiles) {
  const year = f.slice(0, 4);
  const data = createRequire(import.meta.url)(path.join(ROOT, 'data/deadlines', f));
  officialDates += data.records?.length ?? 0;
  problems.push(...validateDeadlines(data, {
    entryYear: Number(year), courses, officialHosts, today: todayIso,
    cycle: fs.existsSync(cyclePath(year)) ? /** @type {any} */ (loadCycle(year)).courses : {},
  }));
}
const sittings = createRequire(import.meta.url)(path.join(ROOT, 'data/deadlines/sat-act.js'));
problems.push(...validateSittings(sittings, { officialHosts, today: todayIso }));
// Places to look (competitions, lectures, real research): a page and a check date each, and nothing that goes out of date.
for (const o of createRequire(import.meta.url)(path.join(ROOT, 'data/opportunities.js')).RECORDS) {
  const bad = (/** @type {string} */ message) => problems.push({ level: 'error', where: `data/opportunities.js ${o.id}`, message });
  if (!/^https:\/\/\S+$/.test(o.url)) bad('needs an https link to the page of whoever runs it');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.checked) || o.checked > todayIso) bad('needs the day its page was checked, not in the future');
  if (!o.fields?.length || !o.what) bad('needs its subjects and what it is');
  if (/\b20\d\d\b|deadline|closes|£|\$/i.test(`${o.what} ${o.who ?? ''}`)) bad('holds a date, a price or a deadline, which would go out of date: leave it to the linked page');
}
if (!deadlineFiles.some(f => appHtml.includes(`src="data/deadlines/${f}`))) {
  problems.push({ level: 'error', where: 'app.html', message: 'does not load an official dates file from data/deadlines/' });
}
if (!appHtml.includes(`src="data/requirements/${config.currentCycle}.js`)) {
  problems.push({ level: 'error', where: 'app.html', message: `does not load data/requirements/${config.currentCycle}.js (the current cycle) — run npm run new-cycle, or fix the <script> tag` });
}

// The committed review list must match the data it describes.
if (!fs.existsSync(REPORT_PATH) || fs.readFileSync(REPORT_PATH, 'utf8') !== buildReport()) {
  problems.push({ level: 'error', where: 'docs/requirements-review.md', message: 'out of date with the data — run `npm run report` and commit the result' });
}

const errors = problems.filter(p => p.level === 'error');
const warnings = problems.filter(p => p.level === 'warning');
for (const p of warnings) console.warn(`warning  ${p.where}: ${p.message}`);
for (const p of errors) console.error(`error    ${p.where}: ${p.message}`);

const cycles = Object.keys(config.cycles).join(', ');
if (errors.length) {
  console.error(`\n✗ Requirements data invalid: ${errors.length} error(s), ${warnings.length} warning(s) across cycle(s) ${cycles}.`);
  process.exit(1);
}
console.log(`✓ Requirements data valid — cycle(s) ${cycles}, ${courses.length} courses × ${config.categories.length} categories, `
  + `${Object.keys(interviewData.records).length} interview records, ${officialDates} official dates, ${sittings.records.length} SAT and ACT sittings, ${retired.length} retired course ids, ${warnings.length} warning(s).`);
