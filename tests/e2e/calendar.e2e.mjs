// @ts-check
/* global document, getComputedStyle -- used only inside page.evaluate (runs in the browser) */
// End-to-end: deadlines and the calendar file the way a student uses them.
// A fresh profile set up by clicks only, courses shortlisted from the list,
// then Upcoming deadlines on Home and This month, a deadline of the student's
// own, and the download button on every screen that has it. The page clock is
// fixed at 15 November 2026 so the expected dates do not drift.
//
// Run: npm run test:e2e  (playwright-core is a devDependency; set CHROMIUM_PATH if Chromium is not at /opt/pw-browsers/chromium)
// Env: ALTIORA_ROOT (site folder, default this checkout), CHROMIUM_PATH.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { firstQuestions, go, takeSubjects, unfold } from './nav.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
const CHROMIUM = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const TODAY = new Date('2026-11-15T12:00:00Z');

/** @type {import('node:http').Server} */ let server;
/** @type {any} */ let browser;
/** @type {any} */ let devices;
let base = '';

before(async () => {
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url || '/', 'http://x').pathname)).replace(/^([/\\])+/, '');
    try {
      const body = await readFile(join(ROOT, path || 'index.html'));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end();
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(undefined)));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  const pkg = 'playwright-core';
  const pw = await import(pkg);
  devices = pw.devices;
  browser = await pw.chromium.launch({ executablePath: CHROMIUM });
});

after(async () => {
  await browser?.close();
  await new Promise(r => server.close(() => r(undefined)));
});

const DOWNLOAD = 'Download calendar file (.ics)';
const DURHAM_OXFORD = [['Durham', 'Mathematics BSc'], ['University of Oxford', 'Medicine MBChB']];

/** @param {'Year 12'|'Year 13'} year @param {object} [ctxOpts] @param {string[][]} [shortlist] */
async function student(year, ctxOpts = { viewport: { width: 1280, height: 900 } }, shortlist = DURHAM_OXFORD) {
  const ctx = await browser.newContext({ ...ctxOpts, acceptDownloads: true });
  /** @type {string[]} */ const requests = [];
  ctx.on('request', (/** @type {any} */ r) => requests.push(r.url()));
  await ctx.route('**/*', (/** @type {any} */ r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.clock.setFixedTime(TODAY);
  /** @type {string[]} */ const errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
  await p.goto(`${base}/app.html`);
  await firstQuestions(p, year);
  await takeSubjects(p, ['Mathematics', 'Further Mathematics', 'Chemistry', 'Biology']);
  await go(p, 'universities');
  for (const [uni, course] of shortlist) {
    await p.fill('#resultSearchInput', uni);
    await p.locator('#panel-check .alt-course', { hasText: course }).filter({ hasText: uni }).locator('[data-g="save"]').first().click();
  }
  await p.fill('#resultSearchInput', '');
  return { ctx, p, requests, errors };
}

/** Download the calendar file from My plan, and read it. @param {any} p @param {string[]} requests @param {string[]} [also]  extra boxes to tick */
async function addToCalendar(p, requests, also = []) {
  await go(p, 'plan');
  await p.locator('[data-export] > summary').click();
  for (const id of also) await p.locator(`[data-cal-pick="${id}"]`).check();
  const before = requests.length;
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: DOWNLOAD }).click()]);
  const text = await readFile(await dl.path(), 'utf8');
  const fetched = requests.slice(before).filter(u => !u.startsWith('blob:') && !u.startsWith('data:'));
  return { name: dl.suggestedFilename(), text, fetched };
}

// SUMMARY values, unfolded and unescaped (\, \; \\).
const summaries = (/** @type {string} */ ics) => [...ics.replace(/\r\n /g, '').matchAll(/\r\nSUMMARY:(.*)\r\n/g)]
  .map(m => m[1].replace(/\\([,;\\])/g, '$1'));

/** A date the student adds on My plan. @param {any} p @param {string} title @param {string} date @param {string} [owner] */
async function addOwnDate(p, title, date, owner = 'me') {
  await go(p, 'plan');
  await p.locator('[data-add] > summary').click();
  const f = p.locator('#panel-timeline [data-g-form="date"]');
  await f.locator('[name="title"]').fill(title);
  await f.locator('[name="date"]').fill(date);
  await f.locator('[name="owner"]').selectOption(owner);
  await f.locator('[type="submit"]').click();
}
// The whole journey, with every term open: the dates themselves are read below.
const all = async (/** @type {any} */ p) => {
  await p.click('[data-g="view"][data-id="all"]');
  await p.locator('#panel-timeline [data-agenda] details, #panel-timeline details:has([data-check-row])').evaluateAll((/** @type {any[]} */ l) => l.forEach(d => { d.open = true; }));
};
const uids = (/** @type {string} */ ics) => [...ics.matchAll(/\r\nUID:(.*)\r\n/g)].map(m => m[1]);

const DURHAM_OXFORD_UPCOMING = [
  'TMUA booking closes (January sitting), 18:00 UK time', 'TMUA January test sitting',
  'UCAS application deadline, 18:00 UK time', 'STEP registration closes', 'STEP paper 2', 'STEP paper 3'].map(t => `${t} (official date)`);

test('Year 13: official dates on My plan, each with badge, source and date; the file holds them and no guesses', async () => {
  const { ctx, p, requests, errors } = await student('Year 13');
  const a = await addToCalendar(p, requests);
  assert.equal(a.name, 'altiora-calendar-2026-11-15.ics');
  assert.deepEqual(summaries(a.text), DURHAM_OXFORD_UPCOMING);
  assert.doesNotMatch(a.text, /typical|Suggested/i, 'no typical window, and no preparation step unless asked for');
  assert.match(a.text, /\r\nUID:uk-deadline-january-2027@usealtiora\.com\r\n[\s\S]*?DTSTART;VALUE=DATE:20270113\r\n/);
  assert.deepEqual(a.fetched, [], 'no network request while building and opening the file');
  // Google Calendar links: one per event, nothing requested until tapped.
  assert.equal(await p.locator('#panel-timeline a[href^="https://calendar.google.com/calendar/render?action=TEMPLATE"]').count(), 6);
  assert.ok(!requests.some(u => u.includes('calendar.google.com')));

  await all(p);
  const rows = p.locator('[data-agenda] [data-date-row]');
  assert.equal(await rows.count(), 6);
  for (const r of [...await rows.all(), ...await p.locator('[data-passed] [data-date-row]').all()]) {
    assert.equal(await r.getAttribute('data-source-type'), 'official');
    assert.equal(await r.locator('.reqs__badge[data-status="verified"]').count(), 1);
    assert.match(await r.locator('a[data-source-link]').getAttribute('href') ?? '', /^https:\/\/(www\.ucas\.com|www\.ucat\.ac\.uk|esat-tmua\.ac\.uk|www\.ocr\.org\.uk)\//);
    assert.match(await r.locator('[data-last-checked] time').getAttribute('datetime') ?? '', /^2026-\d\d-\d\d$/);
  }
  assert.match(await p.locator('[data-passed] > summary').innerText(), /Dates that have passed \(5\)/);

  // Preparation steps go in only when ticked, marked as suggestions; the official events keep their UIDs.
  await p.reload();
  const withSteps = await addToCalendar(p, requests, ['tasks']);
  assert.ok(summaries(withSteps.text).some(x => x.startsWith('Suggested: ')));
  for (const u of uids(a.text)) assert.ok(uids(withSteps.text).includes(u), u);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a date the student adds is visibly its own: who set it, "Not verified", dashed border; the plan works back from it; it keeps its UID', async () => {
  const { ctx, p, requests, errors } = await student('Year 13');
  await addOwnDate(p, 'School application date; Mr Khan', '2026-12-10', 'school');
  await all(p);
  const row = p.locator('[data-agenda] [data-date-row]', { hasText: 'Mr Khan' });
  const official = p.locator('[data-agenda] [data-source-type="official"]').first();
  assert.equal(await row.getAttribute('data-source-type'), 'student');
  assert.match(await row.innerText(), /in 25 days[\s\S]*School date, added by you[\s\S]*Not verified[\s\S]*hasn’t checked this date/i);
  assert.equal(await row.locator('[data-last-checked], [data-status="verified"]').count(), 0);
  const border = (/** @type {any} */ l) => l.evaluate((/** @type {any} */ e) => getComputedStyle(e).borderTopStyle);
  assert.equal(await border(row), 'dashed');
  assert.notEqual(await border(official), 'dashed');
  // The school date binds: the steps move only once the student says so.
  await p.locator('[data-pending] [data-g="pending-yes"]').click();
  await p.locator('[data-agenda] details').evaluateAll((/** @type {any[]} */ l) => l.forEach(d => { d.open = true; }));
  // the draft is planned 14 days before it, not before the later UCAS date.
  assert.match(await p.locator('[data-task-row]', { hasText: 'Finish a full draft' }).innerText(), /Suggested (Thu )?26 Nov[\s\S]*Planned back from 10 Dec 2026/);

  const first = await addToCalendar(p, requests);
  assert.equal(summaries(first.text)[0], 'School application date; Mr Khan (school date, added by you)');
  assert.match(uids(first.text)[0], /^own-[A-Za-z0-9_-]+@usealtiora\.com$/);
  // The same date keeps its UID after a reload, so importing again updates it.
  await p.reload();
  assert.deepEqual(uids((await addToCalendar(p, requests)).text), uids(first.text));
  await go(p, 'profile');
  await (await unfold(p.locator('#panel-profile [data-deadline-done]'))).check();
  assert.deepEqual(summaries((await addToCalendar(p, requests)).text), DURHAM_OXFORD_UPCOMING);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Year 12: a 2027 date is never shown as a 2028 deadline; it is a check with no date, and never in the file', async () => {
  const { ctx, p, requests, errors } = await student('Year 12');
  await go(p, 'plan');
  await all(p);
  assert.equal(await p.locator('[data-agenda] [data-date-row]').count(), 0, 'no official date');
  const checks = p.locator('[data-checks] [data-check-row]');
  assert.ok(await checks.count() >= 2);
  for (const c of await checks.all()) {
    assert.match(await c.innerText(), /not confirmed for 2028 entry[\s\S]*Don’t plan on it repeating/);
    assert.equal(await c.locator('a[data-source-link]').count(), 1);
    assert.doesNotMatch(await c.innerText(), /in \d+ (day|week|month)/, 'no countdown');
  }
  await addOwnDate(p, 'Open day', '2027-06-20');
  assert.deepEqual(summaries((await addToCalendar(p, requests)).text), ['Open day (added by you)']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('iPhone: the Apple path navigates to a text/calendar data: URL — no download attribute, no network', async () => {
  const { ctx, p, requests } = await student('Year 13', { ...devices['iPhone 13'] });
  await go(p, 'plan');
  await p.locator('[data-export] > summary').click();
  // Chromium (this test's engine) cannot show text/calendar, so the data:
  // navigation ends as a download of that same URL; real Safari is what
  // hands it to Calendar. The download's URL is the evidence of the path.
  /** @type {any[]} */ const downloads = [];
  p.on('download', (/** @type {any} */ d) => downloads.push(d));
  const before = requests.length;
  await p.getByRole('button', { name: DOWNLOAD }).click({ noWaitAfter: true, timeout: 5000 });
  await p.waitForTimeout(1500);
  assert.equal(downloads.length, 1);
  const url = downloads[0].url();
  assert.match(decodeURIComponent(url), /^data:text\/calendar;charset=utf-8,BEGIN:VCALENDAR\r\n[\s\S]*SUMMARY:STEP paper 2/);
  assert.equal(await p.locator('a[download]').count(), 0, 'no download attribute on the Apple path');
  assert.deepEqual(requests.slice(before).filter(u => /^https?:/.test(u)), []);
  await ctx.close();
});

test('Year 12, only UK courses with no admission test: what to prepare, then what to send, and no test', async () => {
  const { ctx, p, errors } = await student('Year 12', undefined,
    [['University of Oxford', 'History BA'], ['London School of Economics', 'Finance BSc']]);
  await go(p, 'applications', 'applying');
  assert.deepEqual(await p.locator('#panel-applying section[data-stage] > h2').allInnerTexts(), ['Prepare', 'Send']);
  const prepare = await p.locator('#panel-applying [data-stage="prepare"] [data-app-row] .alt-row__title').allInnerTexts();
  assert.ok(prepare.length >= 2 && prepare.some((/** @type {string} */ t) => /personal statement/.test(t)));
  assert.ok(!prepare.some((/** @type {string} */ t) => /^(Register for|Sit) /.test(t)), prepare.join(' | '));
  assert.match((await p.locator('#panel-applying [data-stage="send"] [data-app-row] .alt-row__title').allInnerTexts()).join(' | '), /closing dates/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Interview practice: every way in is a full-size button (44px or taller)', async () => {
  const { ctx, p, errors } = await student('Year 13', { viewport: { width: 375, height: 800 } },
    [['University of Oxford', 'Computer Science BA'], ['Durham', 'Mathematics BSc']]);
  /** @param {any} loc */
  const size = async loc => { await loc.scrollIntoViewIfNeeded(); return loc.evaluate((/** @type {any} */ e) => ({ h: e.getBoundingClientRect().height, fs: getComputedStyle(e).fontSize, text: e.innerText.trim() })); };
  await go(p, 'progress', 'story');
  const story = await size(p.locator('#panel-story [data-iv-open]'));
  await go(p, 'universities', 'shortlist');
  await p.evaluate(() => document.querySelectorAll('#panel-shortlist details').forEach((/** @type {any} */ d) => { d.open = true; }));
  const card = await size(p.locator('#panel-shortlist [data-iv-practise]').first());
  for (const [where, m] of [['Story', story], ['Shortlist card', card]]) {
    assert.ok(m.h >= 44, `${where}: ${m.h}px tall`);
    assert.ok(parseFloat(m.fs) >= 14, `${where}: ${m.fs}`);
    assert.match(m.text, /^Practise interview questions/, where);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
