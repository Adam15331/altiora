/* global switchMode, axe, openFieldOverview, AltioraGuide, AltioraState */
// axe-core WCAG 2.0 A/AA over every view in VIEWS below; also overflow at 375px, minimum text size, and any
// open menu, popover or dialog that hangs off the side of the viewport (at either width).
//   node scripts/verify-pass/matching/axe.mjs <root> <port> build    every view at 375px, details open (per build)
//   node scripts/verify-pass/matching/axe.mjs <root> <port> release  1280 + 375px, details closed and open (before release; default)
// Env: CHROMIUM_PATH, SWEEP_WORKERS (default 4), VIEWS (name filter), VERBOSE=1. Exits 1 on any failure.
// The site's own fonts (served from /fonts) are loaded, so overflow and text size are checked with real metrics.
// The sweep injects axe-core and evaluates its guards, both of which the pages' Content-Security-Policy would
// refuse, so its browser contexts bypass the policy (tests/e2e/csp.e2e.mjs is what checks the policy).
// reducedMotion reduce; each run waits for the page to settle (no DOM change for 300ms, max 3s).
// App views get a saved state whose year is stamped as set "now" in the page (no new-school-year prompt),
// except where a view says otherwise. On-demand surfaces are opened with real clicks. Every view has a
// guard: if what it is meant to check is not on screen, the run fails ("VIEW NOT SHOWN").
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import fs from 'node:fs';
const EXE = process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const [root, portArg] = process.argv.slice(2); const port = Number(portArg);
const AXE = fs.readFileSync(process.env.AXE_PATH ?? new URL('../../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const subs = ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry'];
const NOW = 'NOW';   // yearSetAt sentinel: replaced in the page with the page's own current time
const st = { profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', subjects: subs, predictedGrades: Object.fromEntries(subs.map(s => [s, 'A*'])), interests: [], candidateFields: [], achievements: [], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: NOW }, shortlist: ['uk-medicine-oxford', 'uk-medicine-ucl', 'uk-cs-cambridge'], progress: {}, meta: { firstVisit: null, lastVisit: null, hasOnboarded: true } };
const with_ = (/** @type {any} */ profile, /** @type {any} */ rest = {}) => ({ ...st, ...rest, profile: { ...st.profile, ...profile } });
const Y13 = with_({ stage: 'applying', yearGroup: 'Year 13', yearsUntilApplication: 0 });
const Y13_EMPTY = with_({ stage: 'applying', yearGroup: 'Year 13', yearsUntilApplication: 0 }, { shortlist: [] });
const RETIRED_SAVED = with_({}, { shortlist: ['ca-law-york', 'uk-cs-cambridge', 'made-up-course', 'ca-law-mcgill'] });   // retired ids, one course, one unknown id
const STALE_YEAR = with_({ yearSetAt: '2020-06-01T00:00:00.000Z' });   // set before this school year began
// The student data layer: every new part filled, and a target whose A-Level row is not verified (UBC).
const PROFILE_FILLED = with_({
  currentGrades: Object.fromEntries(subs.map(s => [s, 'A'])),
  testPlans: [{ id: 't1', test: 'UCAT', status: 'registered', targetDate: '2026-08-14' }, { id: 't2', test: 'SAT', status: 'considering', targetDate: '' }],
  notes: 'Ask about the reference before half term.',
}, {
  shortlist: ['uk-medicine-oxford', 'ca-engineering-ubc', 'uk-cs-cambridge'],
  targetTags: { 'uk-medicine-oxford': 'dream', 'uk-cs-cambridge': 'likely' },
  deadlines: [{ id: 'd1', title: 'School reference request for the UCAS form', date: '2026-09-30', courseId: 'uk-medicine-oxford', done: false }],
});
// Official dates show while 2027 entry is the student's own year; the own one is always there.
const DEADLINES = with_({ stage: 'applying', yearGroup: 'Year 13', yearsUntilApplication: 0 }, {
  shortlist: ['uk-law-ucl', 'uk-maths-cambridge', 'us-cs-mit'],
  deadlines: [{ id: 'd1', title: 'School reference request', date: '2030-01-10', courseId: 'uk-law-ucl', done: false }],
});

// Predicted BBB with two courses saved; still choosing subjects; and not sure of the qualification yet.
const LOWER = with_({ predictedGrades: Object.fromEntries(subs.map(s => [s, 'B'])), candidateFields: ['engineering'], yearGroup: 'Year 12', yearsUntilApplication: 1 }, { shortlist: ['uk-electrical-imperial'] });
const TWO_SAVED = { ...LOWER, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'] };
const CHOOSING = with_({ subjects: [], predictedGrades: null, candidateFields: ['cs'], visitReason: 'subjects', yearGroup: 'Year 10 or below', yearsUntilApplication: 3 }, { shortlist: [] });
const UNSURE = with_({ qualificationSystem: null, subjects: [], predictedGrades: null, candidateFields: ['engineering'], yearGroup: 'Year 10 or below', yearsUntilApplication: 3 }, { shortlist: [] });

// Marks, test attempts and a project, so My progress and a check-in have something to show.
const HISTORY = with_({
  gradeLog: [{ id: 'g1', subject: 'Physics', grade: 'C', date: '2026-10-10', kind: 'assessment', topic: 'Circuits', difficulty: 'timing', feedback: '' }, { id: 'g2', subject: 'Physics', grade: 'C', date: '2026-12-15', kind: 'assessment', topic: 'Waves', difficulty: 'technique', feedback: '' }],
  attempts: [{ id: 'a1', test: 'SAT', date: '2026-10-10', official: false, total: 990, sections: { rw: 480, math: 510 } }, { id: 'a2', test: 'SAT', date: '2026-12-12', official: false, total: 1240, sections: { rw: 560, math: 680 } }],
  testPlans: [{ id: 't1', test: 'SAT', status: 'planned', targetDate: '', target: 1400 }],
  projects: [{ id: 'p1', title: 'Study site', field: 'cs', stage: 'live', kind: 'product', goal: 'Help students revise', outcome: '', startedOn: '2026-09-01', milestones: [{ id: 'm1', text: 'Interview five users', minutes: 60, date: '', doneOn: '2026-12-10' }, { id: 'm2', text: 'Add search', minutes: 90, date: '2027-01-20', doneOn: '' }], log: [{ on: '2026-12-10', kind: 'needs', text: 'They want search.' }] },
    { id: 'p2', title: 'Bike light', field: 'engineering', stage: 'done', startedOn: '2026-03-01', endedOn: '2026-06-01' }],
}, { schemaVersion: 8 });

// ── Guards: is the surface this view checks actually on screen? ──
const visible = (/** @type {string} */ sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)});
  return !!el && el.getClientRects().length > 0 && !el.closest('.hidden') && getComputedStyle(el).visibility !== 'hidden'; })()`;
const appView = (/** @type {string} */ mode) => `${visible('#workspace')} && !${visible('#yearSelect')} && ${visible(`#panel-${mode}`)}`;
const page = () => 'document.querySelector("h1, main") !== null';

// ── Setups: real clicks only. ──
/** @param {any} p */
const onboardTo = (/** @type {number} */ step, year = 'Year 13') => async (p) => {
  if (step >= 1) await p.locator('#reasonSelect .alt-choice', { hasText: 'Find universities' }).click();
  if (step >= 2) await p.locator('#systemSelect .alt-choice', { hasText: 'UK A-Levels' }).click();
  if (step >= 3) await p.locator('#yearSelect .alt-choice', { hasText: year }).click();
};
const press = (/** @type {string[]} */ ...sels) => async (/** @type {any} */ p) => { for (const x of sels) await p.locator(x).first().click(); };
/** Opens folds, by selector, the way a student would. */
const unfold = (/** @type {string[]} */ ...sels) => async (/** @type {any} */ p) => { for (const x of sels) if (!(await p.locator(x).first().evaluate((/** @type {any} */ d) => d.open))) await p.locator(`${x} > summary`).first().click(); };
const wholePlan = press('[data-g="view"][data-id="all"]');
/** Home's first step, opened. @param {any} p */
const openTask = async (p) => { await p.evaluate(() => switchMode('home')); await p.locator('#panel-home [data-g="advice"]').first().click(); };
/** @param {any} p */
const statementReview = async (p) => {
  await p.locator('textarea[data-stmt-input]').first().click();
  await p.keyboard.type('I became curious about systems at the robotics club.');
  await p.getByRole('button', { name: 'Review my statement' }).click();
};
/** @param {any} p */
const restoreDialog = async (p) => {
  await p.locator('#panel-story details', { hasText: 'Keep a copy of your plan' }).locator('summary').click();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save my plan to a file' }).click()]);
  const file = await dl.path();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Restore my plan from a file' }).click()]);
  await chooser.setFiles(file);
  await p.locator('#planDialog[open]').waitFor();
};

/** @param {any} p */
const shareAll = async p => {
  for (const id of ['basics', 'grades', 'tests', 'notes', 'targets', 'requirements', 'gaps', 'journey', 'progress', 'plan', 'deadlines', 'priorities']) await p.check(`#share-${id}`);
  await p.click('[data-share-make]');
};
/** Later in the same student's life: the page's clock and save move on together. @param {string} at @param {any} o */
const later = (at, o) => async (/** @type {any} */ p) => {
  const subjects = ['Mathematics', 'Further Mathematics', 'Physics'];
  await p.clock.setFixedTime(new Date(at));
  await p.evaluate((/** @type {string} */ save) => localStorage.setItem('altiora_state_v1', save), JSON.stringify({ schemaVersion: 7,
    profile: { stage: 'applying', qualificationSystem: 'UK_A_Level', subjects, predictedGrades: Object.fromEntries(subjects.map(x => [x, 'B'])), candidateFields: ['engineering'], yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2028, yearSetAt: '2027-09-20T09:00:00Z' },
    shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], meta: { hasOnboarded: true, firstVisit: '2026-12-22T09:00:00Z', lastVisit: '2026-12-22T09:00:00Z' }, ...o }));
  await p.reload();
  await p.locator('#panel-home:not(.hidden)').waitFor();
};
const AWAY = later('2027-10-12T09:00:00Z', {});
const OFFER = later('2028-02-12T09:00:00Z', { meta: { hasOnboarded: true, firstVisit: '2026-12-22T09:00:00Z', lastVisit: '2028-02-01T09:00:00Z' }, journey: { applications: { 'uk-electrical-imperial': { status: 'submitted', on: '2027-12-10', decision: 'conditional' }, 'uk-engineering-cambridge': { status: 'submitted', on: '2027-10-10' } }, answers: {} } });
const EXAMS = later('2028-05-18T09:00:00Z', {}), BEFORE_EXAMS = later('2028-04-05T09:00:00Z', {});
/** @param {any} p */
const openSuggestions = async p => {
  const subject = await p.evaluate(() => AltioraState.getProfile().subjects[0]);
  await p.evaluate(() => { const d = document.querySelector('[data-proposal-paste]'); if (d) d.open = true; }); await p.fill('#proposalText', JSON.stringify({ format: 'altiora-proposal', version: '1.0', createdAt: '2026-12-22T09:00:00Z', source: { name: 'Study helper', note: 'From our chat.' }, changes: [
    { id: '1', field: 'plan', action: 'add', value: { text: 'Do one timed paper.', dueDate: '2099-01-15' }, reason: 'You asked for practice.' },
    { id: '2', field: 'profile.currentGrades', action: 'set', subject, from: 'E', to: 'D' },
    { id: '3', field: 'profile.currentGrades', action: 'set', subject: 'Latin', to: 'A' }] }));
  await p.click('[data-proposal-read]');
};

// [name, url, state (null = fresh browser), app mode, setup, guard]
const VIEWS = [
  ['Landing', '/index.html', null, null, null, page()],
  ['Landing (plan saved)', '/index.html', st, null, null, visible('#startBtn')],
  ['Home', '/app.html', st, 'home', null, appView('home')],
  ['Home (dates close by, a school date)', '/app.html', DEADLINES, 'home', null, `${appView('home')} && ${visible('#panel-home [data-advice]')}`],
  ['Home (back after months, with a question)', '/app.html', st, null, AWAY, `${visible('#panel-home [data-questions]')} && /Welcome back/.test(document.querySelector('#panel-home')?.textContent)`],
  ['Home (an offer, questions waiting)', '/app.html', st, null, OFFER, visible('#panel-home [data-questions]')],
  ['Home (exam weeks, nothing to do)', '/app.html', st, null, EXAMS, visible('#panel-home [data-quiet="on-track"]')],
  ['A step (exam dates)', '/app.html', st, null, async (/** @type {any} */ p) => { await BEFORE_EXAMS(p); await p.evaluate(() => { AltioraState.addPlanItems([{ key: 'exams:2028:dates', type: 'exam-dates', text: 'Add my exam dates', dueDate: '2028-04-07' }]); AltioraGuide.openTask(AltioraState.getPlanItems().find(i => i.type === 'exam-dates').id); }); }, visible('#panel-task [name="from"]')],
  ['A step (asks what came of it)', '/app.html', st, null, async (/** @type {any} */ p) => { await AWAY(p); await openTask(p); }, visible('#panel-task [data-outcome]')],
  ['Applying (where each application stands)', '/app.html', st, null, async (/** @type {any} */ p) => { await OFFER(p); await p.evaluate(() => switchMode('applying')); }, visible('#panel-applying [data-applications] select')],
  ['Change note (a course was saved)', '/app.html', st, 'shortlist', async (/** @type {any} */ p) => { await p.evaluate(() => AltioraState.addToShortlist('uk-maths-durham')); await p.locator('#changeNote:not(.hidden)').waitFor(); }, visible('#changeNote')],
  ['More tools open', '/app.html', PROFILE_FILLED, 'applying', async (/** @type {any} */ p) => { if (await p.locator('#moreTools').isVisible()) await p.click('#moreTools'); }, visible('#sectionNav [data-mode="interview"]')],
  ['Home (what can wait, area by area)', '/app.html', HISTORY, 'home', unfold('#panel-home [data-areas]'), visible('#panel-home [data-summary]')],
  ['Home (nothing chosen yet)', '/app.html', { ...st, shortlist: [], profile: { ...st.profile, subjects: [], predictedGrades: null, candidateFields: [] } }, 'home', null, `${appView('home')} && ${visible('#panel-home [data-main]')}`],
  ['My plan (this week)', '/app.html', st, 'timeline', null, `${appView('timeline')} && ${visible('#panel-timeline [data-task-row]')}`],
  ['My plan (to enrolment, official and own dates)', '/app.html', DEADLINES, 'timeline', wholePlan, `${appView('timeline')} && ${visible('#panel-timeline [data-source-type="student"]')}`],
  ['My plan (dates to confirm)', '/app.html', st, 'timeline', wholePlan, visible('#panel-timeline [data-checks]')],
  ['My plan (calendar)', '/app.html', DEADLINES, 'timeline', async (/** @type {any} */ p) => { await p.click('#panel-timeline [data-g="more-views"]'); await p.click('#panel-timeline [data-g="cal"]'); }, visible('#panel-timeline .alt-month, #panel-timeline table')],
  ['My plan (moving a step)', '/app.html', st, 'timeline', press('#panel-timeline [data-g="move"]'), visible('#panel-timeline [data-move-slot] input')],
  ['A step', '/app.html', PROFILE_FILLED, null, openTask, visible('#panel-task h1')],
  ['A step (made smaller)', '/app.html', PROFILE_FILLED, null, async (/** @type {any} */ p) => { await openTask(p); await p.click('#panel-task [data-g="t-help"]'); }, visible('#panel-task [data-smaller]')],
  ['My progress', '/app.html', HISTORY, 'progress', null, `${appView('progress')} && ${visible('#panel-progress [data-test-log]')} && ${visible('#panel-progress [data-project]')}`],
  ['A step (a project’s next part)', '/app.html', HISTORY, null, async (/** @type {any} */ p) => { await p.evaluate(() => switchMode('progress')); await p.locator('[data-project] .alt-action', { hasText: 'Open next step' }).first().click(); }, visible('#panel-task #t-note')],
  ['A step (a topic to work on)', '/app.html', { ...HISTORY, shortlist: [] }, null, async (/** @type {any} */ p) => p.locator('#panel-home').locator('.alt-focus, .alt-row', { hasText: 'Physics:' }).locator('[data-g="advice"]').first().click(), visible('#panel-task .alt-steps')],
  ['Check-in', '/app.html', HISTORY, 'checkin', unfold('[data-ci-more]'), `${appView('checkin')} && ${visible('#ciMinutes')}`],
  ['Check-in (proposed changes)', '/app.html', HISTORY, 'checkin', async (/** @type {any} */ p) => { await unfold('[data-ci-more]')(p); await p.selectOption('#ciMinutes', '30'); await p.click('[data-g-form="checkin"] [type="submit"]'); }, visible('#panel-checkin [data-ci-summary]')],
  ['Try grades', '/app.html', LOWER, 'whatif', press('#panel-whatif [data-rung]'), visible('#panel-whatif [data-whatif-result]')],
  ['Try grades (qualification not known yet)', '/app.html', UNSURE, 'whatif', null, visible('#panel-whatif [data-g="system"]')],
  ['All courses', '/app.html', LOWER, 'check', null, `${appView('check')} && ${visible('#panel-check [data-course]')}`],
  ['All courses (search, filter, details, one to compare)', '/app.html', LOWER, 'check', async (/** @type {any} */ p) => { await p.fill('#resultSearchInput', 'engineering'); await p.selectOption('#countryFilter', 'UK'); await p.locator('#panel-check [data-g="pick"]').first().click(); await p.locator('#panel-check [data-course-more] > summary').first().click(); }, `${visible('#compareTray')} && ${visible('#panel-check [data-assessment-text]')}`],
  ['All courses (editing the profile)', '/app.html', LOWER, 'check', press('#panel-check [data-g="uni-edit"]'), visible('#academicEdit')],
  ['All courses (qualification not known yet)', '/app.html', UNSURE, 'check', null, appView('check')],
  ['Compare courses', '/app.html', TWO_SAVED, 'compare', null, `${appView('compare')} && ${visible('#panel-compare [data-differences]')}`],
  ['Compare courses (nothing chosen)', '/app.html', Y13_EMPTY, 'compare', null, appView('compare')],
  ['Shortlist', '/app.html', st, 'shortlist', null, appView('shortlist')],
  ['Shortlist (retired courses notice)', '/app.html', RETIRED_SAVED, 'shortlist', null, `${appView('shortlist')} && ${visible('#panel-shortlist [data-retired-notice]')}`],
  ['Shortlist (targets: labels, order, unchecked flag)', '/app.html', PROFILE_FILLED, 'shortlist', null, `${appView('shortlist')} && ${visible('#panel-shortlist [data-target-unchecked]')}`],
  ['Shortlist (per-target breakdown open)', '/app.html', PROFILE_FILLED, 'shortlist',
    async (/** @type {any} */ p) => p.evaluate(() => document.querySelectorAll('#panel-shortlist [data-target-breakdown]').forEach((/** @type {any} */ d) => { d.open = true; })),
    `${visible('#panel-shortlist [data-target-check-row]')} && ${visible('#panel-shortlist [data-target-unverified]')}`],
  ['Shortlist (nothing saved)', '/app.html', Y13_EMPTY, 'shortlist', null, visible('#panel-shortlist .shortlist-empty')],
  ['Your profile', '/app.html', PROFILE_FILLED, 'profile', unfold('#panel-profile [data-pf="tests"]'), `${appView('profile')} && ${visible('#panel-profile [data-test-plan]')}`],
  ['Share a copy (everything ticked, preview open)', '/app.html', PROFILE_FILLED, 'share', shareAll, `${appView('share')} && ${visible('#panel-share [data-share-text]')}`],
  ['Review suggestions (each kind of change)', '/app.html', PROFILE_FILLED, 'share', async (/** @type {any} */ p) => openSuggestions(p), `${visible('#panel-share [data-proposal-state="ready"]')} && ${visible('#panel-share [data-proposal-state="blocked"]')}`],
  ['Review suggestions (after applying)', '/app.html', PROFILE_FILLED, 'share', async (/** @type {any} */ p) => { await openSuggestions(p); await p.locator('[data-proposal-choice][value="accept"]').first().check(); await p.click('[data-proposal-apply]'); }, visible('#panel-share [data-proposal-result]')],
  ['Review suggestions (refused file)', '/app.html', PROFILE_FILLED, 'share', async (/** @type {any} */ p) => { await p.evaluate(() => { const d = document.querySelector('[data-proposal-paste]'); if (d) d.open = true; }); await p.fill('#proposalText', '{"format":'); await p.click('[data-proposal-read]'); }, visible('#proposalErrors')],
  ['Unreadable saved plan', '/app.html', st, null, async (/** @type {any} */ p) => { await p.evaluate(() => localStorage.setItem('altiora_state_v1', '{"profile":')); await p.reload(); }, visible('[data-load-problem]')],
  ['Story', '/app.html', st, 'story', null, appView('story')],
  ['Interview practice', '/app.html', st, 'interview', null, appView('interview')],
  ['Applying (Year 12 preview)', '/app.html', st, 'applying', null, appView('applying')],
  // App modes
  ['Compare subjects', '/app.html', LOWER, 'plan', null, `${appView('plan')} && ${visible('#panel-plan [data-trade]')}`],
  ['Compare subjects (asks before it changes them)', '/app.html', LOWER, 'plan', press('#panel-plan [data-g="cs-use"]'), visible('#panel-plan .alt-confirm')],
  ['Compare subjects (opened from Home, with the step’s bar)', '/app.html', CHOOSING, 'home', press('#panel-home [data-main]'), `${appView('plan')} && ${visible('#stepBar')}`],
  ['Explore', '/app.html', CHOOSING, 'strengths', null, appView('strengths')],
  ['Explore (interests picked)', '/app.html', CHOOSING, 'strengths', async (/** @type {any} */ p) => p.locator('#panel-strengths [data-strength]').first().click(), `${appView('strengths')} && ${visible('#panel-strengths [data-featured]')}`],
  ['Field overview (in Altiora)', '/app.html', st, 'strengths', async (/** @type {any} */ p) => p.evaluate(() => openFieldOverview('engineering', { from: 'strengths' })), `${visible('#panel-field-overview')} && ${visible('#panel-field-overview [data-checked-subjects]')}`],
  ['Compare subjects (two fields)', '/app.html', with_({ candidateFields: ['engineering', 'cs'] }), 'plan', null, appView('plan')],
  ['Counsellor summary', '/app.html', st, 'summary', null, appView('summary')],
  ['Counsellor summary (nothing yet)', '/app.html', Y13_EMPTY, 'summary', null, appView('summary')],
  // From a public page
  ['One course (compared)', '/app.html?course=uk-maths-durham', st, null, null, appView('course')],
  ['One course (its first question)', '/app.html?course=uk-maths-durham', null, null, null, `${visible('#systemSelect')} && ${visible('#arrivalLine')}`],
  ['One course (subjects and grades)', '/app.html?course=uk-maths-durham', null, null, async (/** @type {any} */ p) => { await p.click('[data-system="UK_A_Level"]'); await p.click('[data-year-label="Year 12"]'); }, visible('#subjectOnboard')],
  ['Your profile (changing subjects and grades)', '/app.html', st, 'profile', press('[data-profile-subjects]'), visible('#subjectOnboard')],
  // Applying, other states
  ['Applying (Year 13, live checklist)', '/app.html', Y13, 'applying', null, `${appView('applying')} && ${visible('#panel-applying [data-app-task]')}`],
  ['Applying (empty shortlist)', '/app.html', Y13_EMPTY, 'applying', null, `${appView('applying')} && ${visible('#panel-applying [data-empty]')}`],
  // Onboarding (fresh browser, real clicks)
  ['Onboarding: reason', '/app.html', null, null, onboardTo(0), visible('#reasonSelect')],
  ['Onboarding: qualification', '/app.html', null, null, onboardTo(1), visible('#systemSelect')],
  ['Onboarding: year', '/app.html', null, null, onboardTo(2), visible('#yearSelect')],
  ['Onboarding: interests and entry year', '/app.html', null, null, onboardTo(3), visible('#aboutSelect')],
  ['Onboarding: entry year', '/app.html', null, null, async (/** @type {any} */ p) => { await onboardTo(3, 'Year 10')(p); await p.click('#aboutForm [type="submit"]'); await p.click('[data-g="go-entry"]'); }, visible('#entrySelect')],
  ['Onboarding: subject picker', '/app.html', null, null, async (/** @type {any} */ p) => { await onboardTo(3)(p); await p.click('#aboutForm [type="submit"]'); await p.locator('[data-advice="subjects:own"] [data-g="advice"]').click(); }, visible('#subjectOnboard')],
  ['New-school-year prompt', '/app.html', STALE_YEAR, null, null, `${visible('#yearSelect')} && /still your year group/.test(document.getElementById('yearSelectHeading').textContent)`],
  // On-demand surfaces (real clicks)
  ['Statement review panel', '/app.html', st, 'story', statementReview, visible('[data-stmt-review-out]')],
  ['Story-entry form', '/app.html', st, 'story', async (/** @type {any} */ p) => p.click('#achvAddBtn'), visible('#achvForm')],
  ['Restore-plan dialog', '/app.html', st, 'story', restoreDialog, 'document.getElementById("planDialog").open'],
  ['Erase-plan dialog', '/app.html', st, 'profile', async (/** @type {any} */ p) => { await p.click('#panel-profile [data-plan-erase]'); await p.locator('#planDialog[open]').waitFor(); },
    'document.getElementById("planDialog").open && document.getElementById("planDialogTitle").textContent.startsWith("Delete your plan")'],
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
    await page.goto(`http://localhost:${port}${url}`);
    if (mode) await page.evaluate(m => switchMode(m), mode);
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
      const clipped = [...document.querySelectorAll('[role="menu"], .stage-menu, .about-panel, dialog[open], [popover]')]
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
