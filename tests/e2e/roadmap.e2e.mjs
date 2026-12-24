// @ts-check
/* global AltioraState, AltioraGuide, switchMode, document, innerWidth, localStorage -- used only inside page.evaluate (runs in the browser) */
/* End-to-end: My plan as one roadmap to the first day at university, for
 * fictional students with real course records. One test for each thing it was
 * asked to do. The page clock is fixed, so no real date matters. The rules
 * themselves are in tests/roadmap.test.mjs.
 *
 *   node --test tests/e2e/roadmap.e2e.mjs */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unfold } from './nav.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' });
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

const MATHS = ['Mathematics', 'Further Mathematics', 'Physics'], grades = (/** @type {string} */ g) => Object.fromEntries(MATHS.map(s => [s, g]));
const Y10 = { profile: { subjects: [], yearGroup: 'Year 10', yearsUntilApplication: 3 } };
const Y12 = { profile: { subjects: MATHS, predictedGrades: grades('B'), yearGroup: 'Year 12', yearsUntilApplication: 1 }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge', 'us-engineering-mit'] };
const Y13 = { profile: { subjects: MATHS, predictedGrades: grades('A'), yearGroup: 'Year 13', yearsUntilApplication: 0 }, shortlist: ['uk-engineering-leeds', 'uk-engineering-manchester'] };
const VIEWS = ['week', 'month', 'quarter', 'year', 'next', 'all'];

/** @param {any} who @param {string} [today] */
async function open(who, today = '2026-12-22') {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, acceptDownloads: true }), p = await ctx.newPage();
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await p.clock.setFixedTime(new Date(`${today}T10:00:00Z`));
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  const saved = { profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', interests: [], candidateFields: [], achievements: [], applicationTasks: {}, statementDrafts: { q1: '', q2: '', q3: '' }, yearSetAt: `${today}T00:00:00Z`, ...who.profile }, shortlist: who.shortlist ?? [], progress: {}, meta: { hasOnboarded: true } };
  await p.addInitScript((/** @type {string} */ v) => { if (!localStorage.getItem('altiora_state_v1')) localStorage.setItem('altiora_state_v1', v); }, JSON.stringify(saved));
  await p.goto(`${base}/app.html`);
  await p.evaluate(() => { switchMode('home'); switchMode('timeline'); });
  return { ctx, p, errors };
}
const steps = (/** @type {any} */ p) => p.evaluate(() => AltioraGuide.position().advice.roadmap.steps);
const items = (/** @type {any} */ p) => p.evaluate(() => AltioraState.getPlanItems());
const view = async (/** @type {any} */ p, /** @type {string} */ id) => { await (await unfold(p.locator(`#panel-timeline [data-g="view"][data-id="${id}"]`))).click(); return p.locator('#panel-timeline'); };
const words = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ');
// A change to the student's record, then a fresh look at My plan.
const change = (/** @type {any} */ p, /** @type {any} */ fn, /** @type {any} */ arg) => p.evaluate(fn, arg).then(() => p.evaluate(() => { switchMode('home'); switchMode('timeline'); }));

test('Year 10, nothing saved: a roadmap over four school years, with the next milestones in view', async () => {
  const { ctx, p, errors } = await open(Y10), panel = await view(p, 'all'), list = await steps(p);
  assert.equal(await panel.locator('[data-range]').innerText(), 'Now to starting university in 2030');
  // Nothing opened: each term still says what happens in it, and only one is marked as now.
  assert.equal(await panel.locator('[data-period] details[open]').count(), 0);
  const glances = panel.locator('[data-period] [data-glance]');
  assert.equal(await glances.count(), await panel.locator('[data-period]').count());
  for (const g of await glances.all()) assert.ok(await g.isVisible() && (await words(g)).length > 5);
  assert.deepEqual((await panel.locator('[data-period] > .alt-eyebrow').allInnerTexts()).map((/** @type {string} */ t) => /^now\b/i.test(t)), [true]);
  assert.ok(await panel.locator('[data-period]').count() >= 12, 'a term at a time');
  for (const y of ['2027', '2028', '2029', '2030']) assert.ok(list.some((/** @type {any} */ s) => s.from.startsWith(y)), y);
  for (const s of ['subjects', 'first-courses', 'list', 'apply', 'exams', 'start']) assert.ok(list.some((/** @type {any} */ x) => x.id === s), s);
  // The order on the page, not just in the data: applying, exams, results, then starting.
  const text = await words(panel.locator('[data-agenda]'));
  const at = ['Settle your subjects', 'Send your applications', 'Final exams', 'Final results', 'Start university'].map(t => text.lastIndexOf(t));
  assert.ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), String(at));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Year 12, UK and US: both journeys, overlapping, with the tests each needs', async () => {
  const { ctx, p, errors } = await open(Y12), list = await steps(p), at = (/** @type {string} */ id) => list.find((/** @type {any} */ s) => s.id === id);
  const uk = at('apply:UK'), us = at('apply:US');
  assert.ok(uk && us && uk.from <= us.to && us.from <= uk.to, 'they overlap');
  assert.ok(at('sit:ESAT').to <= '2027-10-31', 'the sitting Cambridge needs');
  assert.ok(at('sit:SAT').sure === 'suggested' && at('sit:SAT').from === '2027-06-05' && /collegeboard/.test(at('sit:SAT').source.url), 'the SAT or ACT, as a suggestion from a published list');
  assert.ok(at('form:US').after.includes('list') && us.after.includes('sit:SAT') && !uk.after.includes('sit:SAT') && uk.after.includes('sit:ESAT'));
  const autumn = await words((await view(p, 'all')).locator('[data-period]', { hasText: 'September to December 2027' }));
  for (const t of ['Sit the ESAT', 'Send your UK applications', 'Send your US applications', 'Interviews']) assert.ok(autumn.includes(t), t);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Year 13, three weeks before the deadline: it is said first, with what is left and the time there is', async () => {
  const { ctx, p, errors } = await open(Y13), panel = await view(p, 'week'), risk = panel.locator('[data-risks] [data-risk]').first();
  assert.match(await words(risk), /UCAS application deadline, in 22 days.*Still to do: .*reference.*draft.*That’s about .*and you have about/);
  assert.doesNotMatch(await words(risk), /chance|likel|probab/i);
  const top = (/** @type {any} */ l) => l.evaluate((/** @type {any} */ e) => e.getBoundingClientRect().top);
  assert.ok(await top(risk) < await top(panel.locator('[data-task-row]').first()), 'before the week’s steps');
  const tied = (await items(p)).filter((/** @type {any} */ i) => i.anchorId === 'uk-deadline-january-2027');
  assert.ok(tied.length >= 3 && tied.every((/** @type {any} */ i) => i.dueDate < '2027-01-13'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('another entry year: the whole roadmap moves, and finished work stays', async () => {
  const { ctx, p, errors } = await open(Y12), first = await steps(p), one = (await items(p))[0];
  await change(p, (/** @type {string} */ id) => { AltioraState.updatePlanItem(id, { done: true }); }, one.id);
  await change(p, () => { AltioraState.setEntryYear(2029); }, null);
  const then = await steps(p), from = (/** @type {any[]} */ l, /** @type {string} */ id) => l.find(s => s.id === id)?.from;
  for (const id of ['exams', 'results', 'start', 'sit:ESAT']) assert.equal(from(then, id), from(first, id).replace(/^\d{4}/, (/** @type {string} */ y) => String(Number(y) + 1)), id);
  assert.match(await words((await view(p, 'all')).locator('[data-range]')), /2029/);
  assert.ok((await items(p)).some((/** @type {any} */ i) => i.key === one.key && i.done), 'history is kept');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a school deadline: the steps before it are planned back from it', async () => {
  const { ctx, p, errors } = await open(Y12), before = await steps(p), at = (/** @type {any[]} */ l, /** @type {string} */ id) => l.find(s => s.id === id);
  await change(p, () => { AltioraState.addDeadline({ title: 'School application date', date: '2027-09-13', courseId: null, owner: 'school' }); }, null);
  const after = await steps(p), tied = (await items(p)).filter((/** @type {any} */ i) => i.anchorDate === '2027-09-13');
  assert.ok(at(before, 'draft').to > '2027-09-13');
  assert.deepEqual(tied.map((/** @type {any} */ i) => i.type), ['reference', 'draft', 'review'], 'the steps tied to it are in the plan, in order');
  assert.ok(tied.every((/** @type {any} */ i, /** @type {number} */ n) => i.dueDate < '2027-09-13' && (!n || i.dueDate > tied[n - 1].dueDate)));
  for (const id of ['reference', 'draft', 'review']) assert.equal(at(after, id), undefined, `${id} is listed once`);
  assert.ok(at(after, 'notes').from < '2027-06-20', 'months ahead, not the week before');
  assert.equal(at(after, 'ask-school'), undefined);
  assert.equal(at(after, 'apply:UK').from, at(before, 'apply:UK').from, 'the university’s own dates don’t move');
  const stop = (await view(p, 'all')).locator('[data-period]', { hasText: 'School application date' });
  assert.match(await words(stop.locator('[data-glance]')), /School application date.*13 Sep 2027 · School date/, 'dated and labelled before the term is opened');
  await stop.locator('summary').first().click();
  assert.match(await words(stop.locator('[data-date-row]')), /School application date.*13 Sep 2027.*School date, added by you.*Not verified/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a holiday: free steps move out of it once the student agrees; official dates and the student’s own days don’t', async () => {
  const { ctx, p, errors } = await open(Y13), start = await items(p);
  const free = start.filter((/** @type {any} */ i) => !i.done && !i.anchorId && i.dueDate >= '2026-12-24' && i.dueDate <= '2027-01-04'), mine = free[0];
  assert.ok(free.length >= 2);
  await change(p, (/** @type {any} */ i) => { AltioraState.updatePlanItem(i.id, { pinned: true }); }, mine);
  const fixed = () => p.evaluate(() => AltioraGuide.position().deadlines.records.map((/** @type {any} */ d) => `${d.id} ${d.date}`)), dates = await fixed();
  await change(p, () => { AltioraState.setAvailability({ blocks: [{ title: 'Away', kind: 'holiday', from: '2026-12-24', to: '2027-01-04' }] }); }, null);
  const box = p.locator('#panel-timeline [data-pending]');
  assert.match(await words(box), /You added weeks you can’t work.*Dates set by a school or university don’t move\..*Move “/);
  assert.deepEqual((await items(p)).filter((/** @type {any} */ i) => free.some((/** @type {any} */ f) => f.id === i.id)).map((/** @type {any} */ i) => i.dueDate), free.map((/** @type {any} */ f) => f.dueDate), 'nothing moves before the answer');
  await box.locator('[data-g="pending-yes"]').click();
  const now = await items(p), away = (/** @type {string} */ d) => d >= '2026-12-24' && d <= '2027-01-04';
  for (const f of free.slice(1)) assert.ok(!away(now.find((/** @type {any} */ i) => i.id === f.id).dueDate), f.text);
  assert.equal(now.find((/** @type {any} */ i) => i.id === mine.id).dueDate, mine.dueDate, 'a day the student chose stays');
  assert.ok(now.filter((/** @type {any} */ i) => i.anchorId === 'uk-deadline-january-2027' && !i.done).every((/** @type {any} */ i) => i.dueDate < '2027-01-13'));
  assert.deepEqual(await fixed(), dates);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('no official dates yet: a full roadmap of expected windows, a day to check each, and none of it in the calendar', async () => {
  const { ctx, p, errors } = await open(Y12), panel = await view(p, 'all'), list = await steps(p);
  assert.equal(await p.evaluate(() => AltioraGuide.position().deadlines.records.length), 0);
  assert.ok(list.length > 25);
  assert.ok(!list.some((/** @type {any} */ s) => s.sure === 'official'));
  for (const id of ['when:UK', 'when:US', 'dates:ESAT']) { const s = list.find((/** @type {any} */ x) => x.id === id); assert.ok(s && s.from > '2027-03-01' && s.from < '2027-09-30', id); }
  assert.ok(await panel.locator('[data-date-type="typical"]').count() >= 6);
  assert.equal(await panel.locator('[data-date-type="official"]').count(), 0);
  await p.locator('[data-export] > summary').click();
  assert.match(await words(p.locator('[data-export]')), /not a live subscription.*can’t remind you while you’re away from the website.*Expected windows are never in it/);
  await p.locator('[data-cal-pick="tasks"]').check();
  const get = async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download calendar file (.ics)' }).click()]); return (await readFile(await d.path(), 'utf8')).replace(/\r\n /g, ''); };
  const ics = await get(), titles = [...ics.matchAll(/\r\nSUMMARY:(.*)\r\n/g)].map(m => m[1]), uids = (/** @type {string} */ t) => [...t.matchAll(/\r\nUID:(.*)\r\n/g)].map(m => m[1]).sort();
  assert.ok(titles.length > 3 && titles.every(t => t.startsWith('Suggested: ')), titles.join());
  assert.doesNotMatch(ics, /Send your UK applications|Sit the ESAT|Hear back|Start university/);
  // A moved step keeps its identifier, so importing again updates it.
  await change(p, (/** @type {string} */ id) => { AltioraState.updatePlanItem(id, { dueDate: '2027-02-02', pinned: true }); }, (await items(p))[0].id);
  await p.locator('[data-export] > summary').click();
  await p.locator('[data-cal-pick="tasks"]').check();
  assert.deepEqual(uids(await get()), uids(ics));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('every view is the same plan: the same steps on the same dates, each with its kind of date and a time estimate', async () => {
  for (const who of [Y10, Y12, Y13]) {
    const { ctx, p, errors } = await open(who);
    /** @type {Record<string, Map<string, string>>} */ const seen = {};
    for (const v of VIEWS) {
      const panel = await view(p, v);
      seen[v] = new Map(await panel.locator('[data-task-row], [data-step-row], [data-date-row]').evaluateAll((/** @type {any[]} */ l) => l.map(e => [e.dataset.taskRow || e.dataset.stepRow || e.dataset.dateRow, (e.querySelector('.alt-meta') ?? e).textContent.replace(/\s+/g, ' ').trim()])));
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, v);
      const range = await words(panel.locator('[data-range]'));
      if (v !== 'week') assert.doesNotMatch(range, /28 Dec/, `${v} says ${range}`);
      const untimed = await panel.locator('[data-task-row] .alt-meta:first-of-type').evaluateAll((/** @type {any[]} */ l) => l.map(e => e.textContent).filter(t => /Suggested|Your date/.test(t) && !/\d+ (min|h)|hour/.test(t)));
      assert.deepEqual(untimed, [], `${v}: no time estimate`);
    }
    for (const v of VIEWS.slice(0, 5)) for (const [id, meta] of seen[v]) {
      assert.ok(seen.all.has(id), `${v}: ${id} isn’t in the whole journey`);
      if (meta.includes('·') && String(seen.all.get(id)).includes('·')) assert.equal(meta, seen.all.get(id), `${v}: ${id}`);
    }
    assert.ok([...seen.next.keys()].every(id => !seen.year.has(id)));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('a later step can be put in the plan or set aside, once, and stays that way', async () => {
  const { ctx, p, errors } = await open(Y12);
  const panel = await view(p, 'year'), row = (/** @type {string} */ id) => panel.locator(`[data-step-row="${id}"]`);
  await p.evaluate(() => document.querySelectorAll('#panel-timeline details').forEach(d => { /** @type {any} */ (d).open = true; }));
  await row('visit').locator('[data-g="step-add"]').click();
  const it = (await items(p)).find((/** @type {any} */ i) => i.key === 'visit:2028');
  assert.ok(it.pinned && it.minutes === 60 && it.dueDate >= '2027-01-01');
  assert.equal(await row('visit').count(), 0);
  await p.evaluate(() => document.querySelectorAll('#panel-timeline details').forEach(d => { /** @type {any} */ (d).open = true; }));
  await row('look:ESAT').locator('[data-g="step-drop"]').click();
  await p.reload();
  const list = await steps(p);
  assert.ok(!list.some((/** @type {any} */ s) => ['visit', 'look:ESAT'].includes(s.id)));
  assert.ok(list.some((/** @type {any} */ s) => s.id === 'practise:ESAT'), 'and the rest still follows');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a student who chose the SAT with no US course: picks a sitting, and the whole plan is worked back from it', async () => {
  const { ctx, p, errors } = await open({ ...Y12, shortlist: ['uk-engineering-leeds'], profile: { ...Y12.profile, testPlans: [{ id: 't1', test: 'SAT', status: 'considering', targetDate: '' }] } });
  const sat = async () => Object.fromEntries((await steps(p)).filter((/** @type {any} */ s) => /:SAT$/.test(s.id)).map((/** @type {any} */ s) => [s.id.split(':')[0], s]));
  assert.ok((await sat()).practise, 'thinking about it is enough');
  await p.evaluate(() => switchMode('profile'));
  const box = p.locator('[data-sittings="SAT"]');
  await unfold(box.locator('[data-sitting]'));
  assert.match(await words(box.locator('[data-sitting="sat-2027-05-01"]')), /1 May 2027 Official date · Register by 16 Apr 2027/);
  assert.match(await words(box.locator('[data-sitting="sat-2027-08-28"]')), /Expected, not official/);
  assert.match(await words(box), /every country.*Last checked.*College Board/);
  await box.locator('[data-sitting="sat-2027-05-01"] [data-g="sit-on"]').click();
  const first = await sat();
  assert.equal(first.sit.sure, 'official');
  await p.evaluate(() => switchMode('timeline'));
  const panel = await view(p, 'all');
  assert.equal(await panel.locator('[data-date-row="sat-2027-05-01-reg"][data-source-type="official"]').count(), 1);
  if (await panel.locator('[data-g="pending-yes"]').count()) await panel.locator('[data-g="pending-yes"]').click();
  const mine = async () => (await items(p)).filter((/** @type {any} */ i) => i.params?.test === 'SAT' && ['test-try', 'test-timed'].includes(i.type));
  const before = await mine();
  assert.ok(before.length === 2 && before.every((/** @type {any} */ i) => i.anchorDate === '2027-05-01' && i.dueDate < '2027-05-01'), JSON.stringify(before));

  // A later sitting: later steps, and the saved ones are offered new dates.
  await change(p, () => AltioraState.setTestPlan('SAT', 'planned', '2027-10-09'), null);
  const then = await sat();
  for (const k of ['look', 'practise', 'register']) if (first[k]) assert.ok(then[k].to > first[k].to, k);
  await p.locator('#panel-timeline [data-g="pending-yes"]').click();
  for (const i of await mine()) assert.ok(i.anchorDate === '2027-10-09' && i.dueDate > (before.find((/** @type {any} */ b) => b.key === i.key)?.dueDate ?? ''), i.key);

  // Too soon: why, and what could be done, one tap away.
  await change(p, () => AltioraState.setTestPlan('SAT', 'planned', '2027-01-16'), null);
  assert.match(await words(p.locator('#panel-timeline [data-risks] > summary')), /A date that needs attention/, 'one line in the longer views');
  await view(p, 'week');
  const risk = p.locator('#panel-timeline [data-risk="sit:SAT"]');
  assert.match(await words(risk), /about 3 weeks to prepare/);
  await risk.locator('summary').click();
  assert.match(await words(risk), /What you could do.*Sit it later.*shorter plan.*Leave it out/);
  await risk.locator('[data-g="sit-on"]').click();
  assert.equal(await p.locator('#panel-timeline [data-risk="sit:SAT"]').count(), 0);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
