/* global axe, AltioraBoot */
// axe-core WCAG 2.0 A/AA over every view in VIEWS below; also overflow at 375px, minimum text size, and any
// open menu, popover or dialog that hangs off the side of the viewport (at either width).
//   node scripts/verify-pass/matching/axe.mjs <root> <port> build    every view at 375px, details open (per build)
//   node scripts/verify-pass/matching/axe.mjs <root> <port> release  1280 + 375px, details closed and open (before release; default)
// Env: CHROMIUM_PATH, SWEEP_WORKERS (default 4), VIEWS (name filter), VERBOSE=1. Exits 1 on any failure.
// The site's own fonts (served from /fonts) are loaded, so overflow and text size are checked with real metrics.
// The sweep injects axe-core and evaluates its guards, both of which the pages' Content-Security-Policy would
// refuse, so its browser contexts bypass the policy (tests/e2e/keeping.e2e.mjs is what checks the policy).
// reducedMotion reduce; each run waits for the page to settle (no DOM change for 300ms, max 3s).
// The year in a saved state is stamped as set "now" in the page. On-demand surfaces are opened with real clicks. Every view has a
// guard: if what it is meant to check is not on screen, the run fails ("VIEW NOT SHOWN").
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import fs from 'node:fs';
const EXE = process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const [root, portArg] = process.argv.slice(2); const port = Number(portArg);
const AXE = fs.readFileSync(process.env.AXE_PATH ?? new URL('../../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const MFP = ['Mathematics', 'Further Mathematics', 'Physics'], grades = (/** @type {string} */ g) => Object.fromEntries(MFP.map(s => [s, g]));
const NOW = 'NOW';   // yearSetAt sentinel: replaced in the page with the page's own current time
/** A saved plan. @param {any} [profile] @param {any} [rest] */
const plan = (profile = {}, rest = {}) => ({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: MFP, predictedGrades: grades('A'), yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: NOW, ...profile }, shortlist: ['uk-engineering-cambridge', 'uk-electrical-imperial', 'uk-maths-durham'], meta: { hasOnboarded: true }, ...rest });
const Y12 = plan({ likes: ['ma', 'wo'], candidateFields: ['mechanical'] });
const LOWER = plan({ predictedGrades: grades('B') });
const NONE_SAVED = plan({}, { shortlist: [] });
const NO_GRADES = plan({ predictedGrades: null });
const GAP = plan({ subjects: ['Mathematics', 'Economics', 'Geography'], predictedGrades: null, yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 }, { shortlist: ['uk-engineering-cambridge'] });
const NO_YEAR = plan({ yearGroup: null, yearsUntilApplication: null, entryYear: null }, { shortlist: [] });
const IB = plan({ qualificationSystem: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Economics HL', 'English A: Literature SL'], predictedGrades: '38' });
const RETIRED = plan({}, { shortlist: ['ca-law-york', 'uk-cs-cambridge', 'made-up-course'] });
// Every part filled, with older records from before these screens.
const FILLED = plan({
  yearGroup: 'Year 13', yearsUntilApplication: 0, notes: 'Ask about the reference before half term.', currentGrades: grades('B'),
  testPlans: [{ id: 't1', test: 'ESAT', status: 'registered', targetDate: '' }, { id: 't2', test: 'SAT', status: 'considering', targetDate: '' }],
  achievements: [{ id: 's1', type: 'project', title: 'Study site', whatIDid: 'Built it', whatItTaught: 'Simple wins' }], statementDrafts: { q1: 'I became curious about systems at the robotics club.', q2: '', q3: '' },
  gradeLog: [{ id: 'g1', subject: 'Physics', grade: 'C', date: '2026-10-10', kind: 'assessment', topic: 'Circuits' }], attempts: [{ id: 'a1', test: 'SAT', date: '2026-10-10', official: false, total: 990, sections: { rw: 480, math: 510 } }],
  projects: [{ id: 'p1', title: 'Bike light', field: 'engineering', stage: 'done', startedOn: '2026-03-01', endedOn: '2026-06-01' }],
}, {
  shortlist: ['uk-engineering-cambridge', 'uk-electrical-imperial', 'uk-law-ucl', 'us-cs-mit'], targetTags: { 'uk-law-ucl': 'dream' },
  deadlines: [{ id: 'd1', title: 'School reference request for the UCAS form', date: '2030-01-10', courseId: null, owner: 'school', done: false }],
  planItems: [{ id: 'i1', key: 'own:1', type: 'own', text: 'Email the tutor', addedOn: '2026-10-01', dueDate: '2030-01-20', area: 'universities', origin: 'student', status: 'open', done: false }],
  journey: { applications: { 'uk-electrical-imperial': { status: 'submitted', on: '2026-10-10', decision: 'offer', decidedOn: '2026-12-01' } }, answers: {} },
});

// ── Guards: is the surface this view checks actually on screen? ──
const visible = (/** @type {string} */ sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; })()`;
const on = (/** @type {string} */ view, /** @type {string[]} */ ...sels) => [`document.body.dataset.view === '${view}'`, visible('#main h1, #main h2'), ...sels.map(visible)].join(' && ');
const page = () => 'document.querySelector("h1, main") !== null';
// ── Setups: real clicks only. ──
const press = (/** @type {string[]} */ ...sels) => async (/** @type {any} */ p) => { for (const x of sels) await p.locator(x).first().click(); };
const DIALOG = '#dialog[open]';
/** @param {any} p */
const openPlan = async p => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export"]')]); await p.setInputFiles('#main [data-plan-file]', await dl.path()); await p.locator(DIALOG).waitFor(); };
/** @param {any} p */
const shareAll = async p => { for (let n = 0; n < 2; n++) for (const box of await p.locator('[data-act="share-part"]:not(:checked):not(:disabled)').evaluateAll((/** @type {any[]} */ l) => l.map(x => x.dataset.id))) await p.locator(`[data-act="share-part"][data-id="${box}"]`).check(); await p.click('[data-act="share-show"]'); };

// [name, url, state (null = fresh browser), screen (its address after #), setup, guard]
const VIEWS = [
  ['Landing', '/index.html', null, null, null, page()],
  ['Landing (plan saved)', '/index.html', Y12, null, null, visible('#startBtn')],
  ['First visit: qualification', '/app.html', null, null, null, on('check', '[data-act="system"]')],
  ['First visit: subjects', '/app.html', null, null, press('[data-id="UK_A_Level"]', '[data-id="Mathematics"]'), on('check', '[data-act="subject"][aria-pressed="true"]')],
  ['First visit: subjects (IB, all of them)', '/app.html', null, null, press('[data-id="IB"]', '[data-act="more-subjects"]', 'details[data-key="levels"] summary'), on('check', '.levels')],
  ['First visit: interests', '/app.html', null, 'deciding', press('[data-id="wo"]'), on('deciding', '.dock [data-act="done-picking"]')],
  ['First visit: from a course page', '/app.html?course=uk-maths-durham', null, null, null, on('check')],
  ['What your subjects allow', '/app.html', LOWER, 'answer', null, on('answer', '[data-act="save"]')],
  ['What your subjects allow (IB)', '/app.html', IB, 'answer', null, on('answer')],
  ['Interests, chosen', '/app.html', Y12, 'deciding', null, on('deciding')],
  ['All fields', '/app.html', Y12, 'fields', null, on('fields')],
  ['A field', '/app.html', Y12, 'field-mechanical', null, on('field')],
  ['A field with no courses yet', '/app.html', Y12, 'field-geography', null, on('field')],
  ['Courses', '/app.html', LOWER, 'courses', null, on('courses', '#q')],
  ['Courses (search, filters open)', '/app.html', LOWER, 'courses', async (/** @type {any} */ p) => { await p.fill('#q', 'engineering'); await p.click('details.full summary'); await p.click('details[data-key="where"] summary'); await p.click('[data-act="country"][data-id="UK"]'); }, on('courses', '#found')],
  ['Courses (nothing found)', '/app.html', LOWER, 'courses', async (/** @type {any} */ p) => p.fill('#q', 'zzzz'), on('courses', '[data-act="clear-q"]')],
  ['A course', '/app.html', FILLED, 'course-uk-engineering-cambridge', null, on('course', '[data-act="app"]')],
  ['A course (no grades yet)', '/app.html', NO_GRADES, 'course-uk-maths-durham', null, on('course')],
  ['My options (countries open)', '/app.html', NO_GRADES, 'answer', async (/** @type {any} */ p) => { await p.click('details[data-key="where"] summary'); await p.click('[data-act="country"][data-id="CA"]'); }, on('answer', '[data-act="country"]')],
  ['Compare subjects', '/app.html', LOWER, 'whatif', press('[data-act="drop"][data-id="Physics"]'), on('whatif')],
  ['Compare subjects (fewer than three A-levels)', '/app.html', NO_GRADES, 'whatif', async (/** @type {any} */ p) => { for (let i = 0; i < 9 && !await p.locator('.notice--in').count(); i++) await p.locator('[data-act="drop"]').first().click(); }, on('whatif', '.notice--in')],
  ['My shortlist', '/app.html', LOWER, 'shortlist', press('.tryout summary'), on('shortlist', '[data-act="grade"]')],
  ['My shortlist (trying grades)', '/app.html', LOWER, 'shortlist', async (/** @type {any} */ p) => { await p.click('.tryout summary'); const m = p.locator('.tryout select').first(); await m.selectOption(await m.inputValue() === 'A*' ? 'A' : 'A*'); }, on('shortlist', '[data-act="reset"]')],
  ['My shortlist (no grades yet)', '/app.html', NO_GRADES, 'shortlist', null, on('shortlist', '[data-act="my-grade"]')],
  ['My shortlist (nothing saved)', '/app.html', NONE_SAVED, 'shortlist', null, on('shortlist')],
  ['My shortlist (a course no longer listed)', '/app.html', RETIRED, 'shortlist', null, on('shortlist', '#notices [data-act="drop-retired"]')],
  ['Compare entry requirements', '/app.html', LOWER, 'versus', null, on('versus', '[data-act="pair"]')],
  ['My plan', '/app.html', FILLED, 'plan', null, on('plan', '.year')],
  ['My plan (a subject missing)', '/app.html', GAP, 'plan', null, on('plan', '.focus h1')],
  ['My plan (nothing saved, no starting year)', '/app.html', NO_YEAR, 'plan', null, on('plan', '[data-act="entry"]')],
  ['My plan (Year 12)', '/app.html', Y12, 'plan', null, on('plan')],
  ['My plan (nothing saved)', '/app.html', NONE_SAVED, 'plan', null, on('plan')],
  ['Interview practice', '/app.html', FILLED, 'interview-uk-engineering-cambridge', press('#timer'), on('interview', '#clock')],
  ['Your story and statement', '/app.html', FILLED, 'statement', press('[data-act="review"]'), on('statement', '#review')],
  ['Older notes and records', '/app.html', FILLED, 'older', null, on('older')],
  ['Your profile', '/app.html', FILLED, 'profile', null, on('profile', '[data-act="export"]')],
  ['Open a plan: asks first', '/app.html', FILLED, 'profile', openPlan, `${visible(DIALOG)} && ${visible('[data-act="dialog-yes"]')}`],
  ['Delete the plan: asks first', '/app.html', FILLED, 'profile', press('[data-act="erase"]'), visible(DIALOG)],
  ['Share a copy (everything ticked, preview open)', '/app.html', FILLED, 'share', shareAll, on('share', '.share-text')],
  ['Printed summary', '/app.html', FILLED, 'summary', null, on('summary')],
  ['Unreadable saved plan', '/app.html', Y12, null, async (/** @type {any} */ p) => { await p.evaluate(() => localStorage.setItem('altiora_state_v1', '{"profile":')); await p.reload(); }, visible('#notices [data-act="start-again"]')],
  // Generated pages
  ['courses/index', '/courses/index.html', null, null, null, page()],
  ['course page (uk-maths-durham)', '/courses/uk-maths-durham.html', null, null, null, page()],
  ['university page (durham-university)', '/universities/durham-university.html', null, null, null, page()],
  ['universities/index', '/universities/index.html', null, null, null, page()],
  ['404', '/404.html', null, null, null, page()],
  ...fs.readdirSync(new URL('../../../fields/', import.meta.url)).filter(f => f.endsWith('.html')).sort()
    .map(f => [`fields/${f.replace('.html', '')}`, `/fields/${f}`, null, null, null, page()]),
  ['privacy', '/privacy.html', null, null, null, page()],
  ['terms', '/terms.html', null, null, null, page()],
  ['accessibility', '/accessibility.html', null, null, null, page()],
  ['how-altiora-works', '/how-altiora-works.html', null, null, null, page()],
];

const only = process.env.VIEWS ? new RegExp(process.env.VIEWS, 'i') : null;   // optional filter by view name
// Which set: 'build' (every view at 375px, details open — run on every build)
// or 'release' (1280 and 375px, details closed and open — run before release).
const SET = process.argv[4] ?? process.env.SWEEP_SET ?? 'release';
if (!['build', 'release'].includes(SET)) throw new Error(`Unknown set "${SET}": use build or release`);
const WIDTHS = SET === 'build' ? [375] : [1280, 375];
const OPENS = SET === 'build' ? [true] : [false, true];
const WORKERS = Number(process.env.SWEEP_WORKERS ?? 4);   // runs in parallel, each in its own browser context

// Settled: no DOM change for 300ms (capped at 3s), and web fonts done. Replaces a fixed 2.5s wait.
/** @param {import('playwright-core').Page} page */
const settle = page => page.evaluate(() => new Promise(resolve => {
  let quiet;
  const done = () => { obs.disconnect(); clearTimeout(quiet); clearTimeout(cap); document.fonts.ready.then(() => resolve(undefined)); };
  const obs = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(done, 300); });
  obs.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  quiet = setTimeout(done, 300);
  const cap = setTimeout(done, 3000);
}));

/** One run → its output line and its failure count. */
async function run(/** @type {any} */ browser, /** @type {number} */ width, /** @type {any[]} */ view, /** @type {boolean} */ open) {
  const [name, url, state, mode, setup, guard] = view;
  const label = `${width}px ${name}${open ? ' (all panels open)' : ''}`;
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width, height: 900 }, acceptDownloads: true, bypassCSP: true });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);   // a setup that can’t find its control fails quickly, by name
    await page.route(/cloudflareinsights/, r => r.abort());
    if (state) {
      await page.addInitScript(s => {
        const saved = JSON.parse(s);
        if (saved.profile.yearSetAt === 'NOW') saved.profile.yearSetAt = new Date().toISOString();
        if (!sessionStorage.getItem('axe_seeded')) {   // seed once: a reload (e.g. after restore) keeps the app's own state
          localStorage.setItem('altiora_state_v1', JSON.stringify(saved));
          sessionStorage.setItem('axe_seeded', '1');
        }
      }, JSON.stringify(state));
    }
    await page.goto(`http://localhost:${port}${url}${mode ? `#${mode}` : ''}`);
    if (url.startsWith('/app.html')) await page.waitForFunction(() => AltioraBoot.state === 'ready');
    await settle(page);
    try {
      if (setup) { await setup(page); await settle(page); }
    } catch (e) { return { line: `${label}: SETUP FAILED (${String(/** @type {Error} */ (e).message).split('\n')[0]})`, fails: 1 }; }
    // Guard: a view that isn't on screen is a failed check, not a pass.
    if (!await page.evaluate(g => !!(0, eval)(g), guard)) return { line: `${label}: VIEW NOT SHOWN`, fails: 1 };
    const fonts = process.env.VERBOSE ? await page.evaluate(async () => { await document.fonts.ready; return [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')))].join('/'); }) : '';
    if (open) await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    await page.addScriptTag({ content: AXE });
    const res = await page.evaluate(async (verbose) => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations
      .map(v => verbose
        ? `${v.id} (${v.nodes.length})\n${v.nodes.map(n => `      ${n.target.join(' ')} — ${(n.any[0] || n.all[0] || n.none[0])?.message ?? n.failureSummary}`).join('\n')}`
        : `${v.id} (${v.nodes.length})`), !!process.env.VERBOSE);
    const extra = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      // Open menus, popovers and dialogs sit above the page and do not widen it, so the scrollWidth test
      // cannot see one that hangs off a side. Measure each open one against the viewport edges: its whole
      // box (padding and border included) must be inside.
      const vw = document.documentElement.clientWidth;
      const clipped = [...document.querySelectorAll('dialog[open], [popover]')]
        .filter(el => el.getClientRects().length && !el.closest('.hidden') && getComputedStyle(el).visibility !== 'hidden' && Number(getComputedStyle(el).opacity) > 0)
        .map(el => { const r = el.getBoundingClientRect(); return { el: el.id ? `#${el.id}` : `.${String(el.className).split(' ')[0]}`, left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10 }; })
        .filter(b => b.left < 0 || b.right > vw)
        .map(b => `${b.el} spans ${b.left}–${b.right} of 0–${vw}`);
      let min = 99; for (const el of document.querySelectorAll('body *')) { if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue; min = Math.min(min, parseFloat(cs.fontSize)); }
      return { overflow, min, clipped };
    });
    return {
      line: `${label}: ${res.length ? res.join(', ') : '0 violations'}; overflow=${extra.overflow}; minText=${extra.min}px${extra.clipped.length ? `; OFF SCREEN: ${extra.clipped.join(', ')}` : ''}${fonts ? `; fonts=${fonts}` : ''}`,
      fails: res.length + (extra.overflow && width === 375 ? 1 : 0) + (extra.min < 12 ? 1 : 0) + extra.clipped.length,
    };
  } finally { await ctx.close(); }
}

const started = Date.now();
const server = await serve(root, port);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? EXE });
const jobs = [];
for (const width of WIDTHS) for (const view of VIEWS) for (const open of OPENS) if (!only || only.test(view[0])) jobs.push([width, view, open]);
/** @type {Array<{line: string, fails: number}>} */
const results = new Array(jobs.length);
let next = 0;
await Promise.all(Array.from({ length: Math.max(1, WORKERS) }, async () => {
  while (next < jobs.length) { const i = next++; const [w, v, o] = jobs[i]; results[i] = await run(browser, w, v, o); }
}));
results.forEach(r => console.log(r.line));   // printed in the fixed order, whatever finished first
const total = results.reduce((n, r) => n + r.fails, 0);
console.log(`TOTAL violations: ${total} (${SET} set: ${jobs.length} runs, ${VIEWS.length} views, ${WORKERS} workers, ${Math.round((Date.now() - started) / 1000)}s)`);
await browser.close(); server.close();
process.exitCode = total ? 1 : 0;
