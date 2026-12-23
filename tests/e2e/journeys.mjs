// @ts-check
/* global AltioraState, AltioraGuide, AltioraOutcomes, AltioraSharedContext, AltioraSchemas, shareContext, switchMode, CSS, document, localStorage */
/* Simulated students for the longitudinal tests (longitudinal.e2e.mjs and
 * calendars.e2e.mjs). Each visits Home at their own pace while the clock is
 * moved between visits, so nobody's real date or record is touched. Every
 * visit is checked against the same rules (check()). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' });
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

export const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
export const all = (/** @type {string} */ g, subjects = MATHS) => Object.fromEntries(subjects.map(s => [s, g]));
export const plus = (/** @type {string} */ iso, /** @type {number} */ days) => new Date(Date.parse(`${iso}T09:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
export const days = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/**
 * @typedef {object} Student
 * @property {string} name
 * @property {string} from @property {string} to
 * @property {number} every      days between visits
 * @property {[string, string][]} [gaps]  away between these dates
 * @property {any} profile @property {string[]} [shortlist]
 * @property {number} does       steps finished at each visit
 * @property {Record<string, string | ((day: string) => string)>} [outcomes]  step type → answer, or what it is on a day; '' opens the step and leaves it
 * @property {(id: string, ctx: any) => string} [answers]  question id → answer value ('' leaves it)
 * @property {Array<[string, string, any?]>} [events]  [date, action, argument]
 */
/** @type {(profile: any) => any} */
const seed = ({ shortlist = [], ...profile }) => ({
  schemaVersion: 6,
  profile: { stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: null, currentGrades: {}, testPlans: [], interests: [], candidateFields: [], achievements: [],
    applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, notes: '', ...profile },
  shortlist, targetTags: {}, deadlines: [], planItems: [], progress: {}, meta: { hasOnboarded: true },
});

// What a student does with an answer when nothing special is said about them.
const OUTCOME = /** @type {Record<string, string>} */ ({ 'source-check': 'same', 'test-check': 'required', 'subject-check': 'needed', meeting: 'agreed', 'term-review': 'same', decide: 'continue', activity: 'liked', 'field-review': 'keep', compare: 'kept',
  'settle-list': 'settled', 'test-book': 'booked', 'test-late': 'closed', 'missed-date': 'closed', 'date-check': 'unpublished', 'ask-school': 'none', reference: 'agreed', submit: 'submitted', 'next-route': 'next-year', 'late-options': 'unclear', 'exam-check': 'working',
  'test-again': 'enough', 'project-start': 'start', 'project-step': 'finished', 'project-review': 'continue', 'project-next': 'further', opportunity: 'none' });
export const ANSWER = (/** @type {string} */ id) => ({ sat: 'yes', registered: 'yes', applied: 'yes', heard: 'conditional', reply: '', results: 'met', started: 'started', grades: 'same', subjects: 'settled' })[/** @type {'sat'} */ (id.split(':')[0])] ?? '';

/** Runs in the page: one look at Home, with everything the checks need. */
function look() {
  switchMode('home');
  const p = AltioraGuide.position(), a = p.advice, $$ = (/** @type {string} */ q) => Array.from(document.querySelectorAll(`#panel-home ${q}`));
  const text = (document.querySelector('#panel-home')?.textContent ?? '').replace(/\s+/g, ' ');
  const copy = shareContext(AltioraSharedContext.SECTIONS.map((/** @type {any} */ s) => s.id));
  return {
    today: p.today, summary: a.summary, phase: p.life.phase.label, phaseId: p.life.phase.id, term: p.life.term.label, months: p.life.months, entryYear: p.entryYear,
    cards: $$('[data-advice]').map(e => ({ key: /** @type {any} */ (e).dataset.advice, title: e.querySelector('h2,h3')?.textContent, step: e.querySelector('[data-g="advice"]')?.textContent, towards: !!a.now.find((/** @type {any} */ c) => c.key === /** @type {any} */ (e).dataset.advice)?.objective })),
    now: a.now.map((/** @type {any} */ c) => ({ key: c.key, title: c.title, why: c.why, short: c.short, claim: c.claim.kind, tasks: c.tasks.map((/** @type {any} */ t) => ({ key: t.key, type: t.type, text: t.text, until: t.params?.until ?? '', anchor: t.anchorDate ?? '', date: t.date ?? '' })) })),
    questions: $$('[data-question]').map(e => /** @type {any} */ (e).dataset.question), quiet: a.quiet, quietShown: !!document.querySelector('#panel-home [data-quiet]'), away: !!document.querySelector('#panel-home [data-away]'),
    waiting: a.waiting.map((/** @type {any} */ w) => w.text), apply: p.life.apply, ahead: p.life.ahead.map((/** @type {any} */ m) => ({ id: m.id, title: m.title, from: m.from, to: m.to, sure: m.sure })), checkIn: p.life.checkIn,
    items: p.items, bad: /undefined|NaN|\bnull\b|\[object/.exec(text)?.[0] ?? '', words: /\bchance of|likelihood|probab|guarante/i.exec(text)?.[0] ?? '',
    copy: { errors: AltioraSchemas.validate(AltioraSchemas.CONTEXT, copy).map((/** @type {any} */ e) => `${e.path.join('.')} ${e.message}`), titles: copy.priorities?.items.map((/** @type {any} */ i) => i.title), summary: copy.priorities?.summary, phase: copy.journey?.phase, checkIn: copy.journey?.nextCheckIn, milestones: copy.journey?.milestones.length },
  };
}
/** Runs in the page: answer one question the way a tap does. @param {[string, string]} qa */
function tap([id, value]) { /** @type {any} */ (document.querySelector(`#panel-home [data-question="${CSS.escape(id)}"] [data-value="${CSS.escape(value)}"]`))?.click(); }
/** Runs in the page: finish the first open step of a piece of advice, with an answer where it has one. @param {[string, Record<string, string>]} arg */
function act([key, outcomes]) {
  const p = AltioraGuide.position(), c = p.advice.all.find((/** @type {any} */ x) => x.key === key);
  if (!c) return null;
  AltioraGuide.acts.advice(key);
  const it = AltioraState.getPlanItems().find((/** @type {any} */ i) => i.id === (AltioraGuide.stepRoute() || AltioraGuide.taskRoute()));   // a tool with the step's bar on it, or the step's own page
  if (!it) return null;
  const out = outcomes[it.type];
  if (it.type === 'log-grade' && out) AltioraState.addRecord('gradeLog', { subject: AltioraState.getProfile().subjects[0], kind: 'assessment', grade: out, date: p.today });
  if (AltioraOutcomes.needsAnswer(it.type) && it.type !== 'log-grade') {
    /** @type {any} */ (document.querySelector('#stepBar [data-g="step-done"]'))?.click();
    /** @type {any} */ (document.querySelector(`#panel-task [data-g="t-answer"][data-id="${out}"], #stepBar [data-g="step-answer"][data-id="${out}"]`))?.click(); return `${it.text} [${out}]`; }
  AltioraGuide.finish(it.id, '');
  return it.text;
}
/** Runs in the page: something that happened in the student's life. @param {[string, any]} arg */
function happen([what, arg]) {
  const S = AltioraState;
  if (what === 'save') S.addToShortlist(arg);
  if (what === 'remove') S.removeFromShortlist(arg);
  if (what === 'predicted') S.setProfile({ predictedGrades: arg });
  if (what === 'mark') S.addRecord('gradeLog', { kind: 'assessment', date: AltioraGuide.position().today, ...arg });
  if (what === 'profile') S.setProfile(arg);
  if (what === 'entry') S.setEntryYear(arg);
  if (what === 'test') S.setTestPlan(...arg);
  if (what === 'deadline') S.addDeadline(arg);
  if (what === 'apply') S.setApplication(...arg);
  if (what === 'project') S.addRecord('projects', { startedOn: AltioraGuide.position().today, ...arg });
  if (what === 'attempt') S.addRecord('attempts', { date: AltioraGuide.position().today, official: false, sections: {}, ...arg });
  if (what === 'time') S.setAvailability(arg);
}

/** One phone, one day (22 December 2026 unless told otherwise): for tests that use the pages by hand. @param {any} profile @param {string} [on] */
export async function visit(profile, on = '2026-12-22') {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.clock.setFixedTime(new Date(`${on}T09:00:00Z`));
  await p.addInitScript((/** @type {[string, string]} */ [k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(seed(profile))]);
  p.setDefaultTimeout(8000);
  await p.goto(`${base}/app.html`);
  return { p, close: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}

/** Every visit of one student, in order. @param {Student} s */
async function live(s) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.clock.setFixedTime(new Date(`${s.from}T09:00:00Z`));
  await p.addInitScript((/** @type {[string, string]} */ [k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(seed({ yearSetAt: `${s.from}T08:00:00Z`, ...s.profile, shortlist: s.shortlist }))]);
  await p.goto(`${base}/app.html`);
  const answers = { ...OUTCOME, ...(s.outcomes ?? {}) }, events = [...(s.events ?? [])];
  /** @type {any[]} */ const visits = [];
  for (let day = s.from, n = 0; day <= s.to; day = plus(day, s.every)) {
    if (s.gaps?.some(([a, b]) => day > a && day < b)) continue;
    await p.clock.setFixedTime(new Date(`${day}T09:00:00Z`));
    if (n && n % 8 === 0) await p.reload();   // what was saved is what comes back
    n += 1;
    const year = p.locator('#yearSelect:not(.hidden)');
    if (await year.isVisible()) {   // a new school year: they say which one they're in now
      const cur = await p.evaluate(() => AltioraState.getProfile().yearsUntilApplication);
      await p.locator(`#yearSelect [data-years="${Math.max(0, cur - 1)}"]`).first().click();
    }
    /** @type {string[]} */ const happened = [];
    while (events.length && events[0][0] <= day) { const [, what, arg] = /** @type {any} */ (events.shift()); await p.evaluate(happen, [what, arg]); happened.push(what); }
    const v = await p.evaluate(look);
    v.happened = happened; v.did = []; v.said = [];
    for (let i = 0; i < 4; i++) {   // questions, one after another, as they appear
      const q = i ? await p.evaluate(() => /** @type {any} */ (document.querySelector('#panel-home [data-question]:not([data-seen])'))?.dataset.question ?? '') : v.questions[0] ?? '';
      if (!q || v.said.some((/** @type {any} */ x) => x[0] === q)) break;
      const say = s.answers?.(q, v) ?? ANSWER(q);
      const value = say || (q.startsWith('reply:') ? await p.evaluate(() => /** @type {any} */ (document.querySelector('#panel-home [data-question^="reply:"] [data-value]'))?.dataset.value ?? '') : '');
      if (!value) break;
      await p.evaluate(tap, [q, value]);
      v.said.push([q, value]);
    }
    if (s.does) {
      const outcomes = Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, typeof a === 'function' ? a(day) : a]));
      const left = v.said.length ? await p.evaluate(look) : v;
      if (left !== v) v.after = left;
      for (const c of left.now.slice(0, s.does)) { const t = await p.evaluate(act, [c.key, outcomes]); if (t) v.did.push(t); }
    }
    visits.push(v);
  }
  const end = JSON.parse(await p.evaluate((/** @type {string} */ k) => localStorage.getItem(k), KEY));
  await ctx.close();
  return { visits, errors, end };
}

/* ─── What every visit must be ─── */
/** @param {Student} s @param {any[]} visits */
function check(s, visits) {
  /** @type {string[]} */ const bad = [];
  /** @type {Map<string, string>} */ const finished = new Map();   // key → day
  /** @type {Map<string, any>} */ const answered = new Map();
  let run = { top: '', since: '', n: 0 };
  for (const v of visits) {
    const no = (/** @type {string} */ m) => bad.push(`${v.today}: ${m}`), items = new Map(v.items.map((/** @type {any} */ i) => [i.key, i]));
    if (v.bad) no(`the page says “${v.bad}”`);
    if (v.words) no(`the page says “${v.words}”`);
    // A clear next step, or a clear reason for having none.
    if (!v.cards.length && !(v.quietShown && v.quiet.why && v.quiet.checkIn > v.today)) no('nothing to do, and no reason given');
    // Of the reasons for having nothing to do, “Altiora has no advice” is never acceptable, and the others must be true.
    if (!v.cards.length) {
      const open = v.items.some((/** @type {any} */ i) => i.done && days(i.doneOn, v.today) <= 130), k = v.quiet.kind;
      if (k === 'none') no('Altiora has no advice');
      if (k === 'information' && !v.questions.length) no('waiting for information, but nothing is asked');
      if (k === 'on-track' && !open && !/exams|started university|other than university/.test(v.quiet.why)) no('“on track” with nothing finished');
    }
    if (v.cards.length > 3) no(`${v.cards.length} suggestions at once`);
    if (v.questions.length > 2) no('more than two questions');
    if (!v.summary || !v.phase) no('no summary or phase');
    for (const c of v.cards) if (!c.towards) no(`“${c.title}” has no objective`);
    // A few words on the button, with no minutes or dates in it, and one short reason.
    for (const c of v.cards) if (!c.step || c.step.trim().split(/\s+/).length > 4 || /\d/.test(c.step)) no(`“${c.title}” has the button “${c.step}”`);
    for (const c of v.now) if (!c.short || c.short.split(/\s+/).length > 30) no(`“${c.title}” has the reason “${c.short}”`);
    // Nothing expired is presented as upcoming.
    for (const m of v.ahead) if (m.to < v.today) no(`“${m.title}” is ahead, but it has passed`);
    for (const c of v.now) for (const t of c.tasks) if ((t.until && t.until < v.today) || (t.anchor && t.anchor < v.today) || (t.date && t.date < v.today)) no(`“${t.text}” has expired`);
    for (const i of v.items) if (!i.done && i.status === 'open' && !i.pinned && i.params?.until && i.params.until < v.today) no(`“${i.text}” is still open after its time`);
    // Finished stays finished: the same step never comes back, and the same words only after a while.
    for (const c of v.now) {
      const next = c.tasks.find((/** @type {any} */ t) => !items.get(t.key)?.done);
      if (!next) no(`“${c.title}” has nothing left to do`);
      else if (finished.has(next.key)) no(`“${next.text}” came back after it was finished`);
      const twin = next && v.items.find((/** @type {any} */ i) => i.done && i.key !== next.key && i.text === next.text && days(i.doneOn, v.today) < 14);
      if (twin) no(`“${next.text}” again, ${days(twin.doneOn, v.today)} days after it was finished`);
    }
    for (const i of v.items) if (i.done && !finished.has(i.key)) finished.set(i.key, i.doneOn);
    for (const q of v.questions) if (answered.has(q)) no(`asked “${q}” again after “${answered.get(q)}”`);
    for (const [q, a] of v.said) if (!['later', 'nothing', 'not-yet', 'waitlist', 'undecided', 'open', 'no', 'unsure', 'changed'].includes(a)) answered.set(q, a);
    // The shared copy says what Home says.
    if (v.copy.errors.length) no(`shared copy: ${v.copy.errors.slice(0, 2).join('; ')}`);
    if (JSON.stringify(v.copy.titles) !== JSON.stringify(v.cards.map((/** @type {any} */ c) => c.title))) no('the shared copy and Home differ');
    if (v.copy.summary !== v.summary || v.copy.phase !== v.phase || v.copy.checkIn !== v.checkIn) no('the shared assessment and Home differ');
    // A student who does the top step doesn't meet it again and again.
    const seen = v.after ?? v, doneNow = new Set(seen.items.filter((/** @type {any} */ i) => i.done).map((/** @type {any} */ i) => i.key));
    const top = seen.now[0]?.tasks.find((/** @type {any} */ t) => !doneNow.has(t.key))?.key ?? '';
    run = top && top === run.top ? { ...run, n: run.n + 1 } : { top, since: v.today, n: 1 };
    if (s.does && run.n > 2) no(`the same first step ${run.n} visits running: ${seen.cards[0]?.step}`);
  }
  // The assessment moves on: never the same words for a whole season.
  if (stale(visits) > 92) bad.push(`the summary stayed the same for ${stale(visits)} days`);
  // And the advice does too, not only the words: what to do, what's asked, what's next, or why there's nothing.
  if (stuck(visits) > 92) bad.push(`the advice itself stayed the same for ${stuck(visits)} days`);
  return bad;
}
/** What the student is being told to do, whatever words it comes in. @param {any} v */
const substance = v => JSON.stringify([v.phaseId, v.ahead[0]?.id ?? '', v.cards.map((/** @type {any} */ c) => c.step).sort(), [...v.questions].sort(), v.cards.length ? '' : v.quiet.kind]);
/** @param {any[]} visits */
function stuck(visits) {
  let worst = 0, start = visits[0];
  for (const v of visits) { if (substance(v) !== substance(start)) start = v; worst = Math.max(worst, days(start.today, v.today)); }
  return worst;
}
/** The assessment itself, without the running count of finished steps. @param {string} t */
const core = t => t.replace(/ ?You’ve finished \d+ steps? in the last five weeks[^.]*\./, '');
/** The longest stretch with an unchanged summary, in days. @param {any[]} visits */
function stale(visits) {
  let worst = 0, start = visits[0];
  for (const v of visits) { if (core(v.summary) !== core(start.summary) || v.phase !== start.phase) start = v; worst = Math.max(worst, days(start.today, v.today)); }
  return worst;
}
function print(/** @type {Student} */ s, /** @type {any[]} */ visits, /** @type {string[]} */ bad) {
  const empty = visits.filter(v => !v.cards.length);
  console.log(`\n##### ${s.name}: ${visits.length} visits, ${empty.length} with nothing due, longest unchanged summary ${stale(visits)} days, advice ${stuck(visits)} days, quiet ${JSON.stringify(empty.reduce((/** @type {Record<string, number>} */ o, v) => ({ ...o, [v.quiet?.kind]: (o[v.quiet?.kind] ?? 0) + 1 }), {}))}, ${bad.length} problems`);
  if (process.env.REPORT === '2') for (const v of visits) console.log(`${v.today}${v.happened.length ? ` <${v.happened}>` : ''}${v.away ? ' [welcome back]' : ''} [${v.phase} · ${v.months}] ${v.summary}\n    ${v.cards.map((/** @type {any} */ c) => c.step).join(' / ') || `QUIET ${v.quiet?.kind}: ${v.quiet?.why} ${v.quiet?.optional} next ${v.quiet?.next?.title}`}${v.waiting.length ? `\n    waiting: ${v.waiting.join('; ')}` : ''}${v.said.length ? `\n    said: ${v.said.map((/** @type {any} */ x) => x.join('=')).join(', ')}` : ''}`);
  for (const b of bad.slice(0, 12)) console.log(`   ! ${b}`);
}

/* ─── What the tests look for ─── */
export const OPEN = (/** @type {any} */ v) => [...v.now, ...(v.after?.now ?? [])].flatMap((/** @type {any} */ c) => c.tasks.map((/** @type {any} */ t) => t.type));
export const saw = (/** @type {any[]} */ visits, /** @type {string} */ type, from = '', to = '9999') => visits.find(v => v.today >= from && v.today <= to && OPEN(v).includes(type));

/**
 * The journey itself: what must be true between two dates. Each row is
 * [from, to, { phase?, next?, step?, kind?, not? }]. `phase` is the phase on
 * every visit in between; `next` a milestone id that leads at least once;
 * `step` step types of which each is suggested at least once; `not` types
 * that never are.
 * @param {any[]} visits @param {Array<[string, string, {phase?: string | string[], next?: string, step?: string[], not?: string[]}]>} rows
 */
export function journey(visits, rows) {
  for (const [from, to, want] of rows) {
    const at = visits.filter(v => v.today >= from && v.today <= to), when = `${from} to ${to}`;
    assert.ok(at.length, `no visit ${when}`);
    if (want.phase) for (const v of at) assert.ok([want.phase].flat().includes(v.phaseId), `phase on ${v.today} is ${v.phaseId}, not ${want.phase}`);
    if (want.next) assert.ok(at.some(v => v.ahead[0]?.id === want.next), `${want.next} is the next milestone ${when}, not ${[...new Set(at.map(v => v.ahead[0]?.id))]}`);
    for (const t of want.step ?? []) assert.ok(at.some(v => OPEN(v).includes(t)), `${t} is suggested ${when}, not only ${[...new Set(at.flatMap(OPEN))]}`);
    for (const t of want.not ?? []) assert.ok(!at.some(v => OPEN(v).includes(t)), `${t} isn’t suggested ${when}`);
  }
}
/** Run students side by side, each in a browser context of its own. @param {string} name @param {Array<Student & {expect: (visits: any[], end: any) => void}>} students */
export function simulate(name, students) {
  test(name, { concurrency: 4 }, async t => {
    await Promise.all(students.filter(x => !process.env.ONLY || x.name.includes(process.env.ONLY)).map(s => t.test(s.name, async () => {
      const { visits, errors, end } = await live(s), bad = check(s, visits);
      if (process.env.REPORT) print(s, visits, [...errors.map(e => `page error: ${e}`), ...bad]);
      assert.deepEqual(errors, []);
      assert.deepEqual(bad, []);
      s.expect(visits, end);
    })));
  });
}
