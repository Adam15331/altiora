// @ts-check
/* global AltioraState, AltioraGuide, AltioraOutcomes, AltioraSharedContext, AltioraSchemas, shareContext, switchMode, CSS, document, localStorage */
/* End-to-end: counselling over 6 to 36 months. Simulated students visit Home
 * at their own pace, and the clock is moved between visits, so nobody's real
 * date or record is touched. Every visit is checked against the same rules
 * (check() below), then each student against what they in particular need.
 *
 *   node --test tests/e2e/longitudinal.e2e.mjs            the checks
 *   REPORT=1 node --test tests/e2e/longitudinal.e2e.mjs   also prints every visit
 *   ONLY="missed" …                                       one student (matches the name)
 *
 * What is judged is whether each visit is useful, timely and proportionate.
 * The number of steps is not a measure of anything. */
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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const all = (/** @type {string} */ g, subjects = MATHS) => Object.fromEntries(subjects.map(s => [s, g]));
const plus = (/** @type {string} */ iso, /** @type {number} */ days) => new Date(Date.parse(`${iso}T09:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
const days = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/**
 * @typedef {object} Student
 * @property {string} name
 * @property {string} from @property {string} to
 * @property {number} every      days between visits
 * @property {[string, string][]} [gaps]  away between these dates
 * @property {any} profile @property {string[]} [shortlist]
 * @property {number} does       steps finished at each visit
 * @property {Record<string, string>} [outcomes]  step type → answer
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
  'settle-list': 'settled', 'test-book': 'booked', 'test-late': 'closed', 'missed-date': 'closed', 'date-check': 'unpublished', 'ask-school': 'none', reference: 'agreed', submit: 'submitted', 'next-route': 'next-year' });
const ANSWER = (/** @type {string} */ id) => ({ sat: 'yes', registered: 'yes', applied: 'yes', heard: 'conditional', reply: '', results: 'met', started: 'started', grades: 'same', subjects: 'settled' })[/** @type {'sat'} */ (id.split(':')[0])] ?? '';

/** Runs in the page: one look at Home, with everything the checks need. */
function look() {
  switchMode('home');
  const p = AltioraGuide.position(), a = p.advice, $$ = (/** @type {string} */ q) => Array.from(document.querySelectorAll(`#panel-home ${q}`));
  const text = (document.querySelector('#panel-home')?.textContent ?? '').replace(/\s+/g, ' ');
  const copy = shareContext(AltioraSharedContext.SECTIONS.map((/** @type {any} */ s) => s.id));
  return {
    today: p.today, summary: a.summary, phase: p.life.phase.label, phaseId: p.life.phase.id, term: p.life.term.label, months: p.life.months, entryYear: p.entryYear,
    cards: $$('[data-advice]').map(e => ({ key: /** @type {any} */ (e).dataset.advice, title: e.querySelector('h2,h3')?.textContent, step: e.querySelector('[data-g="advice"]')?.textContent, towards: !!e.querySelector('[data-objective]') })),
    now: a.now.map((/** @type {any} */ c) => ({ key: c.key, title: c.title, why: c.why, claim: c.claim.kind, tasks: c.tasks.map((/** @type {any} */ t) => ({ key: t.key, type: t.type, text: t.text, until: t.params?.until ?? '', anchor: t.anchorDate ?? '', date: t.date ?? '' })) })),
    questions: $$('[data-question]').map(e => /** @type {any} */ (e).dataset.question), quiet: a.quiet, quietShown: !!document.querySelector('#panel-home [data-quiet]'), away: !!document.querySelector('#panel-home [data-away]'),
    waiting: a.waiting.map((/** @type {any} */ w) => w.text), ahead: p.life.ahead.map((/** @type {any} */ m) => ({ id: m.id, title: m.title, from: m.from, to: m.to, sure: m.sure })), checkIn: p.life.checkIn,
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
  const it = AltioraState.getPlanItems().find((/** @type {any} */ i) => i.id === AltioraGuide.taskRoute());
  if (!it) return null;
  const out = outcomes[it.type];
  if (it.type === 'log-grade' && out) AltioraState.addRecord('gradeLog', { subject: AltioraState.getProfile().subjects[0], kind: 'assessment', grade: out, date: p.today });
  if (AltioraOutcomes.needsAnswer(it.type) && it.type !== 'log-grade') { /** @type {any} */ (document.querySelector(`#panel-task [data-g="t-answer"][data-id="${out}"]`))?.click(); return `${it.text} [${out}]`; }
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
  const outcomes = { ...OUTCOME, ...(s.outcomes ?? {}) }, events = [...(s.events ?? [])];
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
    if (v.cards.length > 3) no(`${v.cards.length} suggestions at once`);
    if (v.questions.length > 2) no('more than two questions');
    if (!v.summary || !v.phase) no('no summary or phase');
    for (const c of v.cards) if (!c.towards) no(`“${c.title}” has no objective`);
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
  return bad;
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
  console.log(`\n##### ${s.name}: ${visits.length} visits, ${empty.length} with nothing due, longest unchanged summary ${stale(visits)} days, ${bad.length} problems`);
  if (process.env.REPORT === '2') for (const v of visits) console.log(`${v.today}${v.happened.length ? ` <${v.happened}>` : ''}${v.away ? ' [welcome back]' : ''} [${v.phase} · ${v.months}] ${v.summary}\n    ${v.cards.map((/** @type {any} */ c) => c.step).join(' / ') || `QUIET: ${v.quiet?.why} ${v.quiet?.optional} next ${v.quiet?.next?.title}`}${v.waiting.length ? `\n    waiting: ${v.waiting.join('; ')}` : ''}${v.said.length ? `\n    said: ${v.said.map((/** @type {any} */ x) => x.join('=')).join(', ')}` : ''}`);
  for (const b of bad.slice(0, 12)) console.log(`   ! ${b}`);
}

/* ─── The students ─── */
const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 };
const OPEN = (/** @type {any} */ v) => [...v.now, ...(v.after?.now ?? [])].flatMap((/** @type {any} */ c) => c.tasks.map((/** @type {any} */ t) => t.type));
const saw = (/** @type {any[]} */ visits, /** @type {string} */ type, from = '', to = '9999') => visits.find(v => v.today >= from && v.today <= to && OPEN(v).includes(type));

/** @type {Array<Student & {expect: (visits: any[], end: any) => void}>} */
const STUDENTS = [
  { name: 'returns weekly, 12 months', from: '2026-12-22', to: '2027-12-20', every: 7, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], outcomes: { 'log-grade': 'B' },
    expect: v => { assert.ok(saw(v, 'test-book', '2027-06-01', '2027-09-30'), 'registration raised before it closes'); assert.ok(saw(v, 'draft', '2027-07-01', '2027-10-31'), 'a draft in time'); assert.ok(saw(v, 'submit', '2027-09-15', '2028-01-31'), 'sending it'); } },
  { name: 'returns monthly, 24 months', from: '2026-12-22', to: '2028-12-20', every: 30, does: 2, profile: { yearGroup: 'Year 11', yearsUntilApplication: 2, entryYear: 2029, candidateFields: ['engineering'] }, events: [['2027-05-15', 'save', 'uk-electrical-imperial']], outcomes: { 'log-grade': 'A' },
    expect: v => { assert.ok(saw(v, 'term-review', '2027-01-01', '2027-05-31'), 'looks back once a term'); assert.ok(!saw(v, 'source-check', '', '2027-11-30'), 'no page checks years early'); assert.ok(saw(v, 'source-check', '2027-12-01'), 'and they come in time'); } },
  { name: 'disappears for eight months', from: '2026-12-22', to: '2027-12-20', every: 14, gaps: [['2027-02-01', '2027-10-05']], does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], answers: id => (id.startsWith('registered:') || id.startsWith('sat:') ? 'no' : ANSWER(id)),
    expect: v => {
      const back = v.find(x => x.today > '2027-10-01');
      assert.ok(back.away, 'says how long it has been'); assert.ok(back.questions.length >= 1 && back.questions.length <= 2, 'asks only what it can’t know');
      assert.ok(back.items.filter((/** @type {any} */ i) => !i.done && i.status === 'open' && i.dueDate < back.today && !i.pinned && !i.outcome).length <= 1, 'no pile of late steps');
      assert.ok(saw(v, 'test-late', '2027-10-01') || saw(v, 'reference', '2027-10-01'), 'what is still possible');
    } },
  { name: 'does everything, 21 months to enrolment', from: '2026-12-22', to: '2028-10-15', every: 14, does: 3, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-maths-durham'], outcomes: { 'log-grade': 'A' },
    expect: (v, end) => {
      for (const [t, a, b] of [['settle-list', '2027-05-15', '2027-12-01'], ['reference', '2027-07-01', '2027-11-30'], ['submit', '2027-09-15', '2028-01-31'], ['offer-conditions', '2027-12-01', '2028-06-30'], ['exam-plan', '2028-01-01', '2028-05-01'], ['results-check', '2028-05-01', '2028-08-31'], ['enrol', '2028-05-01', '2028-09-30']]) assert.ok(saw(v, t, a, b), `${t} between ${a} and ${b}`);
      assert.match(v[v.length - 1].summary, /started university/);
      assert.ok(Object.values(end.journey.applications).some((/** @type {any} */ a) => a.reply === 'accepted'));
    } },
  { name: 'rarely updates grades, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], answers: id => (id.startsWith('grades:') ? 'unsure' : ANSWER(id)),
    expect: v => { assert.ok(v.some(x => x.questions.some((/** @type {string} */ q) => q.startsWith('grades:'))), 'asks whether the grades still stand'); assert.doesNotMatch(v.map(x => x.summary).join(), /is up from/, 'never assumes progress'); } },
  { name: 'changes degree, 12 months', from: '2026-12-22', to: '2027-12-20', every: 14, does: 1, profile: { ...Y12, subjects: ['Mathematics', 'History', 'Physics'], predictedGrades: all('A', ['Mathematics', 'History', 'Physics']), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'],
    events: [['2027-04-12', 'remove', 'uk-electrical-imperial'], ['2027-04-12', 'profile', { candidateFields: ['law'] }], ['2027-04-12', 'save', 'uk-law-glasgow']],
    expect: v => { const later = v.filter(x => x.today > '2027-05-01'); assert.doesNotMatch(JSON.stringify(later.map(x => x.now)), /ESAT|Imperial/, 'the old degree is gone from the advice'); assert.ok(later.some(x => /LNAT|Glasgow/.test(JSON.stringify(x.now))), 'and the new one is there'); assert.ok(v[v.length - 1].items.some((/** @type {any} */ i) => i.done && i.doneOn < '2027-04-12'), 'what they finished is kept'); } },
  { name: 'keeps changing the list, 6 months', from: '2026-12-22', to: '2027-06-22', every: 14, does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham'],
    events: [['2027-01-20', 'save', 'uk-electrical-imperial'], ['2027-02-15', 'remove', 'uk-maths-durham'], ['2027-03-20', 'save', 'uk-engineering-cambridge'], ['2027-04-20', 'remove', 'uk-electrical-imperial'], ['2027-05-20', 'save', 'uk-maths-durham']],
    expect: v => assert.ok(v.filter(x => x.today > '2027-04-25').every(x => !/Imperial/.test(JSON.stringify(x.now))), 'nothing for a course they removed') },
  { name: 'improves, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { 'term-review': 'better', decide: 'enough' },
    events: [['2027-01-20', 'mark', { subject: 'Physics', grade: 'B' }], ['2027-03-10', 'mark', { subject: 'Physics', grade: 'A' }], ['2027-06-10', 'predicted', all('A')], ['2027-09-20', 'predicted', { ...all('A*'), Physics: 'A*' }]],
    expect: v => { assert.ok(v.some(x => /Physics is up from B to A/.test(x.summary)), 'progress is said'); assert.ok(!v[v.length - 1].now.some((/** @type {any} */ c) => c.key.startsWith('review')), 'and the grade review goes when it isn’t needed'); } },
  { name: 'gets worse, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham'], outcomes: { 'term-review': 'worse', decide: 'change' },
    events: [['2027-02-10', 'mark', { subject: 'Physics', grade: 'B', difficulty: 'concepts' }], ['2027-05-10', 'mark', { subject: 'Physics', grade: 'C' }], ['2027-06-10', 'predicted', { ...all('B'), Physics: 'C' }]],
    expect: v => { assert.ok(v.filter(x => x.today > '2027-06-10' && x.today < '2027-08-01').some(x => /ambitious/.test(x.summary)), 'the summary follows'); assert.ok(v.filter(x => x.today > '2027-01-10').filter(x => x.now.some((/** @type {any} */ c) => /review|fix|decide|keep|term/.test(c.key))).length >= 3, 'support keeps going'); } },
  { name: 'misses a registration deadline', from: '2027-05-01', to: '2028-02-20', every: 14, does: 1, profile: { ...Y12, yearSetAt: '2027-05-01T08:00:00Z', predictedGrades: all('A*'), candidateFields: ['engineering'], testPlans: [{ id: 't1', test: 'ESAT', status: 'planned', targetDate: '' }] }, shortlist: ['uk-engineering-cambridge'],
    outcomes: { 'test-book': 'waiting' }, answers: id => (id.startsWith('registered:') || id.startsWith('sat:') ? 'no' : ANSWER(id)),
    expect: v => {
      const asked = v.find(x => x.questions.some((/** @type {string} */ q) => q.startsWith('registered:')));
      assert.ok(asked && asked.today >= '2027-10-01', 'asks once registration has closed');
      const after = v.filter(x => x.today > asked.today);
      assert.ok(saw(v, 'test-late', asked.today), 'finds out what is still possible');
      assert.ok(after.some(x => x.now.some((/** @type {any} */ c) => c.key.startsWith('without:'))), 'then a course that doesn’t need it');
      assert.ok(after.every(x => !OPEN(x).includes('test-book')), 'never “register” again');
    } },
  { name: 'changes entry year', from: '2027-03-01', to: '2028-12-15', every: 21, does: 1, profile: { ...Y12, yearSetAt: '2027-03-01T08:00:00Z', predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], events: [['2027-10-20', 'entry', 2029]],
    expect: v => { const after = v.filter(x => x.today > '2027-10-20'); assert.ok(after.every(x => x.entryYear === 2029)); assert.doesNotMatch(JSON.stringify(after.map(x => x.now)), /2028 entry/); assert.ok(saw(after, 'submit', '2028-09-15'), 'the new year has its own application'); } },
  { name: 'applies in several countries', from: '2027-05-01', to: '2028-09-01', every: 14, does: 2, profile: { ...Y12, yearSetAt: '2027-05-01T08:00:00Z', predictedGrades: all('A*'), candidateFields: ['cs'], testPlans: [{ id: 't1', test: 'SAT', status: 'planned', targetDate: '2027-10-02' }] }, shortlist: ['uk-cs-oxford', 'us-cs-mit', 'hk-cs-hku'],
    answers: id => (id.startsWith('heard:us') ? 'rejected' : id.startsWith('heard:') ? 'offer' : ANSWER(id)),
    expect: (v, end) => { const sends = new Set(v.flatMap(x => x.now.flatMap((/** @type {any} */ c) => c.tasks.filter((/** @type {any} */ t) => t.type === 'submit').map((/** @type {any} */ t) => t.text)))); assert.ok(sends.size >= 3, `each country has its own step: ${[...sends]}`); assert.ok(saw(v, 'compare-offers'), 'offers are compared'); assert.equal(end.journey.applications['us-cs-mit'].decision, 'rejected'); } },
  { name: 'starts at 14, 36 months', from: '2026-12-22', to: '2029-12-20', every: 35, does: 1, profile: { yearGroup: 'Year 10 or below', yearsUntilApplication: 3, entryYear: 2030, subjects: [], stage: 'exploring' }, events: [['2027-09-20', 'profile', { subjects: MATHS, candidateFields: ['engineering'] }], ['2028-03-01', 'save', 'uk-electrical-imperial'], ['2028-10-01', 'predicted', all('B')]],
    expect: v => { assert.ok(!v.filter(x => x.today < '2028-09-01').some(x => OPEN(x).some((/** @type {string} */ t) => ['test-book', 'draft', 'submit', 'reference'].includes(t))), 'no application work years early'); assert.ok(new Set(v.map(x => x.phase)).size >= 4, 'the phase moves on'); assert.ok(saw(v, 'activity', '', '2027-06-30') && saw(v, 'submit', '2029-09-01')); } },
  { name: 'never adds a grade, 16 months', from: '2027-04-12', to: '2028-08-20', every: 28, does: 2, profile: { yearGroup: 'Year 11', yearsUntilApplication: 2, entryYear: 2029, candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { 'log-grade': '' },
    expect: v => { assert.doesNotMatch(v.map(x => x.summary).join(), /ambitious|meet what/, 'no verdict without grades'); assert.match(v[v.length - 1].summary, /predicted/, 'and it says what is missing'); } },
  { name: 'never answers a question', from: '2026-12-22', to: '2027-09-25', every: 21, does: 2, profile: { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'], answers: () => '',
    expect: v => {
      const later = v.filter(x => x.today > '2027-02-20');
      assert.ok(later.every(x => x.questions.some((/** @type {string} */ q) => q.startsWith('applied'))), 'the question stays');
      assert.ok(later.every(x => !/applied to|offer|started university/.test(x.summary)), 'nothing is assumed');
      assert.ok(v.filter(x => !x.now.length).every(x => (x.today < '2027-07-01' ? /final exams come first/ : /^Answer the question/).test(x.quiet.why)), 'exams first, then the answer that’s missing');
    } },
  { name: 'application year to enrolment', from: '2026-12-22', to: '2027-10-10', every: 21, does: 2, profile: { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, stage: 'applying', predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'],
    expect: v => { assert.ok(!v.filter(x => x.today > '2027-02-01').some(x => OPEN(x).includes('date-check')), 'no closing-date checks after it closed'); for (const t of ['offer-conditions', 'exam-plan', 'results-check', 'enrol']) assert.ok(saw(v, t), t); assert.ok(v.every(x => x.entryYear === 2027), 'the entry year doesn’t roll over'); } },
  { name: 'IB, waits for people', from: '2026-12-22', to: '2028-01-20', every: 14, does: 1, profile: { ...Y12, yearGroup: 'IB Year 1', qualificationSystem: 'IB', subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: '36', candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { meeting: 'waiting', reference: 'waiting' },
    expect: v => assert.ok(v.some(x => x.waiting.length), 'what they wait for stays in view') },
];

// Side by side, each in a browser context of its own.
test('counselling over time', { concurrency: 4 }, async t => {
  await Promise.all(STUDENTS.filter(x => !process.env.ONLY || x.name.includes(process.env.ONLY)).map(s => t.test(s.name, async () => {
    const { visits, errors, end } = await live(s), bad = check(s, visits);
    if (process.env.REPORT) print(s, visits, [...errors.map(e => `page error: ${e}`), ...bad]);
    assert.deepEqual(errors, []);
    assert.deepEqual(bad, []);
    s.expect(visits, end);
  })));
});
