/* The admissions tests on every page: one registration record, said the same way on Home, My plan, Applications, the saved
 * courses, the printed summary and a shared copy. And the screens from the same review: headings that name the step they open,
 * My progress after a better score, and interview practice on a small phone. The rules are in tests/admissions-tests.test.mjs.
 *
 * Run: npm run test:e2e   (needs `npm i --no-save playwright-core`; uses $CHROMIUM_PATH if set) */
/* global document, window, localStorage, switchMode, innerWidth, scrollY, scrollTo, getComputedStyle, AltioraGuide, AltioraSharedContext, shareContext */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' });
/** @type {any} */ let browser, server, base = '';
before(async () => {
  const pw = await import('playwright-core');
  server = createServer(async (req, res) => {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)));
    try { if (!path.startsWith(ROOT)) throw new Error('outside'); const body = await readFile(path); res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(undefined)));
  base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'];
const profile = (/** @type {any} */ o = {}) => ({ stage: 'building', qualificationSystem: 'UK_A_Level', subjects: MATHS, predictedGrades: Object.fromEntries((o.subjects ?? MATHS).map((/** @type {string} */ s) => [s, 'B'])), candidateFields: ['engineering'], yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, yearSetAt: '2026-10-01', ...o });
const Y13 = { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027 }, CAM = 'uk-engineering-cambridge', IMP = 'uk-electrical-imperial', RQ = 'registered:ESAT:2027';
/** @param {string} today @param {any} saved @param {[number, number]} [size] */
async function open(today, saved, size = [375, 667]) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' }), p = await ctx.newPage();
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await p.clock.setFixedTime(new Date(`${today}T10:00:00Z`));
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.addInitScript((/** @type {string} */ v) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', v); }, JSON.stringify({ schemaVersion: 8, progress: {}, meta: { hasOnboarded: true }, ...saved }));
  await p.goto(`${base}/app.html`);
  await p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  const show = async (/** @type {string} */ mode) => { await p.evaluate((/** @type {string} */ m) => switchMode(m), mode); return p.locator(`#panel-${mode}`); };
  return { p, show, close: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
const words = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const all = async (/** @type {any} */ l) => (await l.evaluate((/** @type {any} */ e) => e.textContent)).replace(/\s+/g, ' ').trim();
const answered = (/** @type {string} */ value, /** @type {string} */ on) => ({ journey: { applications: {}, answers: { [RQ]: { value, on, again: '' } } } });

/* Every stage of one test, on every surface that speaks about it. */
const STAGES = /** @type {[string, string, any, string][]} */ ([
  ['before it opens', '2026-06-10', {}, 'before'],
  ['open', '2026-09-10', {}, 'open'],
  ['closed for one course, open for the other', '2026-11-20', { targets: [CAM, IMP] }, 'ask'],
  ['closed, nothing recorded', '2026-12-23', { targets: [CAM, IMP] }, 'ask'],
  ['registered', '2026-12-23', { testPlans: [{ id: 't', test: 'ESAT', status: 'registered', targetDate: '' }], ...answered('yes', '2026-12-23') }, 'registered'],
  ['taken', '2026-12-23', { testPlans: [{ id: 't', test: 'ESAT', status: 'taken', targetDate: '' }] }, 'taken'],
  ['missed', '2026-12-23', answered('no', '2026-12-23'), 'missed'],
  ['not needed', '2026-12-23', answered('drop', '2026-12-23'), 'dropped'],
]);
for (const [name, today, o, stage] of STAGES) test(`one test, ${name}: every page and the shared copy say the same`, async () => {
  const { targets = [IMP], testPlans = [], ...rest } = o, still = name.startsWith('closed for one'), { p, show, close } = await open(today, { profile: profile({ ...Y13, yearSetAt: today < '2026-09-01' ? '2026-06-01' : '2026-10-01', ...(today < '2026-09-01' ? { yearGroup: 'Year 12', yearsUntilApplication: 1 } : {}), testPlans }), shortlist: targets, ...rest });
  const t = await p.evaluate(() => { const x = AltioraGuide.position().life.tests.ESAT; return { stage: x.stage, say: x.say, ask: x.ask.text }; });
  assert.equal(t.stage, stage);
  const home = await words(await show('home')), plan = await words(await show('timeline')), apps = await all(await show('applying'));
  const summary = await all(await show('summary')), saved = await all(await show('shortlist')), shared = JSON.stringify(await p.evaluate(() => shareContext(AltioraSharedContext.SECTIONS.map((/** @type {any} */ s) => s.id))));
  for (const [where, text] of [['summary', summary], ['saved courses', saved]]) if (stage !== 'dropped') assert.ok(text.includes(t.say.replace(/\s+/g, ' ')), `${where}: ${t.say}`);
  for (const [where, text] of [['Home', home], ['My plan', plan], ['Applications', apps]]) {
    // With one course still open, an application date that has gone is asked first; this waits one tap below, or in Applications.
    if (!still || where === 'Applications') assert.equal(text.includes(t.ask), stage === 'ask', `${where} asks only when it is open: ${t.ask}`);
    if (['ask', 'missed', 'dropped', 'before'].includes(stage)) assert.doesNotMatch(text, /(Try|Do) (a short|one timed|one short)[^.]*ESAT/, `${where} doesn’t assume a place`);
    if (!['before', 'open'].includes(stage) && !still) assert.doesNotMatch(text, /Register for the ESAT/, `${where} doesn’t offer registration`);
    assert.doesNotMatch(text, /2028 entry/, `${where} stays with this year`);
  }
  if (stage === 'ask' && !still) { assert.ok(shared.includes(t.ask), 'the shared copy says it isn’t known'); assert.match(await (await show('home')).locator('[data-question] a').first().getAttribute('href'), /^https:\/\//); }
  assert.equal(shared.includes(t.ask), stage === 'ask', 'shared copy');
  await close();
});

test('Year 13, Imperial and Cambridge saved, 23 December: each heading says what its button opens', async () => {
  const { p, show, close } = await open('2026-12-23', { profile: profile(Y13), shortlist: [CAM, IMP] });
  for (const mode of ['home', 'timeline', 'applying']) {
    const panel = await show(mode), lead = panel.locator('.alt-focus').first();
    assert.equal(await words(lead.locator('h2')), 'Did you register for the ESAT?', mode);
    assert.match(await words(lead), /28 September for Cambridge and 21 December for Imperial/, mode);
    assert.doesNotMatch(await all(panel), /Get ready for UCAS|Plan my request/, mode);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, mode);
  }
  // Nothing on My plan is a bare “Start”.
  assert.deepEqual(await (await show('timeline')).locator('[data-risk] button').allInnerTexts(), ['Prepare my request']);
  // Answered, the next thing is named after the step it opens, with its date beside it.
  const home = await show('home');
  await home.locator('.alt-focus [data-value="yes"]').first().click();
  const row = home.locator('[data-advice]', { hasText: 'Ask for your reference' }).first();
  assert.match(await words(row), /Before \w+ 13 Jan/, 'the date it is for');
  await row.locator('[data-g="advice"]', { hasText: 'Prepare my request' }).click();
  assert.match(await words(p.locator('#panel-task h1')), /reference/i);
  await close();
});

test('the button of a step opens the place that step is done, named where they land', async () => {
  const WHERE = /** @type {[string, string, string, RegExp][]} */ ([
    ['reference', 'Ask for my reference', 'task', /reference/i], ['ask-school', 'Ask my school for its dates', 'task', /school/i], ['draft', 'Draft the first answer of my statement', 'story', /Your statement/], ['review', 'Ask someone to read my draft', 'story', /Your statement/],
    ['story', 'Write one story', 'story', /Your story/], ['predicted', 'Add my predicted grades', 'check', /course|universit/i], ['grades', 'Add my latest marks', 'progress', /My progress/], ['settle-list', 'Decide which courses to keep', 'shortlist', /saved|courses/i]]);
  const items = WHERE.map(([type, text], i) => ({ id: `s${i}`, key: `k:${type}`, type, text, area: 'applications', minutes: 10, addedOn: '2026-12-20', dueDate: '2026-12-24', origin: 'altiora', status: 'open', done: false }));
  const { p, close } = await open('2026-12-23', { profile: profile(Y13), shortlist: [CAM, IMP], planItems: items });
  for (const [i, [type, , mode, head]] of WHERE.entries()) {
    await p.evaluate((/** @type {string} */ id) => { switchMode('home'); AltioraGuide.openStep(id); }, `s${i}`);
    assert.equal(await p.evaluate(() => Array.from(document.querySelectorAll('.panel:not(.hidden)')).map(e => e.id).join()), `panel-${mode}`, type);
    const at = await p.evaluate(() => { const e = /** @type {any} */ (document.activeElement), r = e.getBoundingClientRect(); return { text: e.textContent, top: r.top, bottom: r.bottom }; });
    assert.match(at.text, head, type);
    assert.ok(at.top >= 0 && at.bottom <= 667, `${type}: its heading is on the screen, at ${at.top}`);
  }
  await close();
});

const SAT = (/** @type {any[]} */ attempts) => { const subjects = [...MATHS, 'Chemistry'];
  return { profile: profile({ subjects, attempts, testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '', target: 1400 }], gradeLog: subjects.map((subject, i) => ({ id: `g${i}`, subject, kind: 'assessment', grade: 'B', date: '2026-11-0' + (i + 1), topic: '', difficulty: '' })),
    projects: [{ id: 'p', title: 'Study site', field: 'engineering', stage: 'live', kind: 'product', goal: 'Help students revise', startedOn: '2026-11-01', milestones: [{ id: 'm', text: 'Add search', minutes: 60, date: '', doneOn: '' }], log: [] }] }), shortlist: [CAM, IMP] }; };
const FIRST = { id: 'a1', test: 'SAT', date: '2026-10-10', official: false, total: 990, sections: { rw: 480, math: 510 } };
test('My progress: a better SAT score is what they see first, and the rest is one press away', async () => {
  const { p, show, close } = await open('2026-12-23', SAT([{ ...FIRST, id: 'a0', date: '2026-09-12', total: 940, sections: { rw: 460, math: 480 } }, FIRST])), panel = await show('progress');
  await panel.locator('[data-add-attempt] > summary').click();
  await p.selectOption('#ga-test', 'SAT');
  await p.fill('#ga-s-rw', '560'); await p.fill('#ga-s-math', '680');
  await panel.locator('[data-g-form="attempt"] button[type="submit"]').click();
  const gain = panel.locator('[data-gain="tests"]');
  assert.match(await words(gain), /Latest improvement.*SAT.*990.*1240.*250 points/i);
  assert.equal(await p.evaluate(() => [document.activeElement?.id, scrollY].join()), 'progGain,0');
  assert.ok(((await gain.boundingBox())?.y ?? 999) < 667 / 2, 'on the first screen');
  assert.match(await words(panel.locator('[data-jump]')), /Grades 4 subjects Tests SAT 1240 Projects 1 active/i);
  for (const id of ['progTests', 'progProjects', 'progGrades']) { await panel.locator(`[data-jump] [data-id="${id}"]`).click(); assert.equal(await p.evaluate(() => document.activeElement?.id), id); }
  const courses = panel.locator('[data-ambitions]');
  assert.equal(await courses.evaluate((/** @type {any} */ e) => e.open), false, 'one line until they ask');
  assert.match(await words(courses.locator('summary')), /grades/);
  const history = panel.locator('details', { hasText: 'All 3 attempts' }).last();
  await history.locator('summary').first().click();
  assert.match(await words(history), /1240.*990.*940/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await close();
});

test('My progress: a missing required subject opens the course detail, and a fall is never called an improvement', async () => {
  const s = SAT([{ ...FIRST, total: 1240, sections: { rw: 560, math: 680 } }, { ...FIRST, id: 'a2', date: '2026-12-12' }]);
  s.profile.subjects = ['History', 'Economics']; s.profile.predictedGrades = { History: 'B', Economics: 'B' };
  const { show, close } = await open('2026-12-23', s), panel = await show('progress');
  assert.equal(await panel.locator('[data-gain]').count(), 0);
  assert.equal(await panel.locator('[data-ambitions]').evaluate((/** @type {any} */ e) => e.open), true);
  assert.match(await words(panel.locator('[data-ambitions] > summary')), /^2 saved courses may need a subject you don’t take$/);
  await close();
});

test('Interview practice on a small phone: the question, its timer and Start are on the first screen', async () => {
  for (const size of /** @type {[number, number][]} */ ([[375, 667], [360, 640]])) for (const shortlist of [['uk-medicine-manchester'], ['ca-cs-mcmaster', 'uk-medicine-manchester', 'uk-cs-oxford']]) {
    const { p, show, close } = await open('2026-12-23', { profile: profile(Y13), shortlist }, size), panel = await show('interview');
    const n = Number(/question \d+ of (\d+)/i.exec(await panel.locator('[data-iv-now]').innerText())?.[1]);
    assert.equal(n, shortlist.length > 1 ? 4 : 1);
    for (let i = 0; i < n; i++) {
      if (i) await panel.locator('[data-iv-next]').click();
      await p.evaluate(() => scrollTo(0, 0));
      const at = await p.evaluate(() => { const q = /** @type {any} */ (document.querySelector('#ivNow')), box = (/** @type {string} */ s) => /** @type {any} */ (document.querySelector(s)).getBoundingClientRect(); return { length: q.textContent.length, top: q.getBoundingClientRect().top, end: q.getBoundingClientRect().bottom, clock: box('.alt-clock').top, start: box('[data-iv-timer-toggle]').bottom, bar: box('.alt-tabs').top, size: parseFloat(getComputedStyle(q).fontSize) }; });
      const where = `${size}, question ${i + 1} of ${n}, ${at.length} characters`;
      assert.ok(at.start <= at.bar, `${where}: Start ends at ${at.start}, the bar is at ${at.bar}`);
      assert.ok(at.size >= 20, `${where}: ${at.size}px`);
      // The whole question is above its clock, or for the longest most of it is and the rest scrolls behind.
      if (size[1] === 667 && at.length <= 130) assert.ok(at.end <= at.clock, `${where}: it ends at ${at.end}, the clock is at ${at.clock}`);
      else assert.ok(at.clock - at.top > (at.end - at.top) / 2, where);
    }
    await close();
  }
});
