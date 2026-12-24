/* Phase 6A prototype: every course reads the same here as on the live site's Check my subjects page.
 *   node prototype/phase-6a/parity.mjs [folder of the production version]
 * Opens both pages in a browser with the same student and compares colour, result, label and wording for every course. */
/* global localStorage, Engine, assessmentFor, courses */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const HERE = process.cwd(), LIVE = path.resolve(process.argv[2] ?? HERE), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const serve = root => new Promise(ok => { const s = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[q.url.split('?')[0].split('.').pop()] ?? 'application/octet-stream' }); r.end(b); })); s.listen(0, () => ok(s)); });
const S = {
  UK_A_Level: [['Mathematics', 'Physics', 'Chemistry'], ['Mathematics', 'Further Mathematics', 'Physics'], ['Mathematics', 'Economics', 'History'], ['Biology', 'Chemistry', 'Psychology'], ['English Literature', 'History', 'Economics']],
  IB: [['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Economics HL'], ['Mathematics: Analysis and Approaches SL', 'Physics SL', 'History HL', 'Economics HL', 'Biology HL'], ['Mathematics: Applications and Interpretation SL', 'History HL', 'Economics HL', 'Biology HL'], ['Mathematics: Applications and Interpretation HL', 'Physics HL', 'Chemistry HL']],
  US_AP: [['AP Calculus AB', 'AP Chemistry'], ['AP Calculus BC', 'AP Physics C: Mechanics']],
  SG_A_Level: [['H2 Mathematics', 'H2 Physics', 'H2 Chemistry'], ['H1 Mathematics', 'H2 Economics', 'H2 History']],
  HK_DSE: [['Mathematics Compulsory Part', 'Physics', 'Chemistry'], ['Mathematics Compulsory Part', 'Economics', 'History']],
};
const [live, proto] = await Promise.all([serve(LIVE), serve(HERE)]), browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let compared = 0, different = 0;
for (const [system, sets] of Object.entries(S)) for (const subjects of sets) {
  const grades = system === 'IB' ? '40' : Object.fromEntries(subjects.map(s => [s, /AP|DSE/.test(system) ? '5' : 'A']));
  const save = JSON.stringify({ schemaVersion: 8, profile: { stage: 'choosing', qualificationSystem: system, subjects, predictedGrades: grades, yearGroup: 'Year 12', entryYear: 2027 }, shortlist: [], meta: { hasOnboarded: true } });
  const read = async (server, page_, key, ready, get) => {
    const context = await browser.newContext(), page = await context.newPage(); await page.route(/cloudflareinsights/, r => r.abort());
    await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [key, save]);
    await page.goto(`http://localhost:${server.address().port}/${page_}`); await page.waitForFunction(ready); const got = await page.evaluate(get); await context.close(); return got;
  };
  const [a, b] = await Promise.all([
    read(live, 'app.html', 'altiora_state_v1', () => typeof assessmentFor === 'function' && typeof courses !== 'undefined', () => courses.map(c => { const x = assessmentFor(c); return [c.id, x.tone, x.key, x.label, x.explanation].join(' | '); })),
    read(proto, 'prototype/phase-6a/index.html', 'altiora-proto-6a:altiora_state_v1', () => typeof Engine === 'object', () => courses.map(c => { const x = Engine.assess(c); return [c.id, x.tone, x.key, x.label, x.explanation].join(' | '); })),
  ]);
  if (a.length !== b.length || !a.length) { different += 1; console.log(`FAIL ${a.length} courses live, ${b.length} here`); }
  a.forEach((x, i) => { compared += 1; if (x !== b[i]) { different += 1; if (different < 6) console.log(`FAIL ${system} ${subjects.join(', ')}\n  live  ${x}\n  here  ${b[i]}`); } });
}
console.log(`${different ? 'FAIL' : 'ok  '} ${compared} readings compared, ${different} different`);
await browser.close(); live.close(); proto.close(); process.exit(different ? 1 : 0);
