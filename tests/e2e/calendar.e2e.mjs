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
  await p.locator('.stage-card', { hasText: 'UK A-Levels' }).click();
  await p.locator('.stage-card', { hasText: year }).click();
  await p.click('#stageProposalAccept');
  for (const s of ['Mathematics', 'Further Mathematics', 'Chemistry', 'Biology']) {
    await p.locator('#subjectOnboardSlot label.subject-chip', { has: p.locator(`input[value="${s}"]`) }).click();
  }
  await p.click('#subjectOnboardContinue');
  if (year === 'Year 13') await p.getByRole('button', { name: /See the \d+ courses your subjects fit/ }).click();
  for (const [uni, course] of shortlist) {
    await p.fill('#resultSearchInput', uni);
    await p.locator('.course-card', { hasText: course }).filter({ hasText: uni }).locator('.save-btn').first().click();
  }
  await p.fill('#resultSearchInput', '');
  return { ctx, p, requests, errors };
}

/** Press the download button in the visible panel and read the downloaded file. @param {any} p @param {string[]} requests */
async function addToCalendar(p, requests) {
  const before = requests.length;
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: DOWNLOAD }).click()]);
  const text = await readFile(await dl.path(), 'utf8');
  const fetched = requests.slice(before).filter(u => !u.startsWith('blob:') && !u.startsWith('data:'));
  return { name: dl.suggestedFilename(), text, fetched };
}

// SUMMARY values, unfolded and unescaped (\, \; \\).
const summaries = (/** @type {string} */ ics) => [...ics.replace(/\r\n /g, '').matchAll(/\r\nSUMMARY:(.*)\r\n/g)]
  .map(m => m[1].replace(/\\([,;\\])/g, '$1'));

/** The student's own deadline, added through Your profile. @param {any} p @param {string} title @param {string} date */
async function addOwnDeadline(p, title, date) {
  await p.locator('[data-deadlines] [data-go-tool="profile"]').first().click();
  await p.fill('#deadlineTitle', title);
  await p.fill('#deadlineDate', date);
  await p.click('[data-deadline-add]');
}
const uids = (/** @type {string} */ ics) => [...ics.matchAll(/\r\nUID:(.*)\r\n/g)].map(m => m[1]);

const DURHAM_OXFORD_UPCOMING = [
  'TMUA booking closes (January sitting), 18:00 UK time', 'TMUA January test sitting',
  'UCAS application deadline, 18:00 UK time', 'STEP registration closes', 'STEP paper 2', 'STEP paper 3'];

test('Year 13: upcoming deadlines on This month and Home, each official one with badge, source and date; the same file from every screen', async () => {
  const { ctx, p, requests, errors } = await student('Year 13');
  await p.locator('.journey-bar__step', { hasText: 'Applying' }).click();
  const a = await addToCalendar(p, requests);
  assert.equal(a.name, 'altiora-calendar-2026-11-15.ics');
  assert.deepEqual(summaries(a.text), DURHAM_OXFORD_UPCOMING);
  assert.doesNotMatch(a.text, /typical/i, 'no typical window in the file');
  assert.match(a.text, /\r\nUID:uk-deadline-january-2027@usealtiora\.com\r\n[\s\S]*?DTSTART;VALUE=DATE:20270113\r\n/);
  assert.deepEqual(a.fetched, [], 'no network request while building and opening the file');
  // Google Calendar links: one per event, nothing requested until tapped.
  assert.equal(await p.locator('#panel-applying a[href^="https://calendar.google.com/calendar/render?action=TEMPLATE"]').count(), 6);
  assert.ok(!requests.some(u => u.includes('calendar.google.com')));

  await p.click('#monthLink');
  const m = await addToCalendar(p, requests);
  assert.deepEqual(uids(m.text), uids(a.text));

  await p.reload();   // a returning student opens on Home
  const section = p.locator('#panel-home [data-deadlines]');
  await section.waitFor();
  const rows = section.locator('[data-deadline-record]');
  assert.equal(await rows.count(), 6 + 5);   // upcoming, and the passed UCAT, TMUA and October dates
  for (const r of await rows.all()) {
    assert.equal(await r.getAttribute('data-source-type'), 'official');
    assert.equal(await r.locator('.reqs__badge[data-status="verified"]').count(), 1);
    assert.match(await r.locator('a[data-source-link]').getAttribute('href') ?? '', /^https:\/\/(www\.ucas\.com|www\.ucat\.ac\.uk|esat-tmua\.ac\.uk|www\.ocr\.org\.uk)\//);
    assert.match(await r.locator('[data-last-checked] time').getAttribute('datetime') ?? '', /^2026-\d\d-\d\d$/);
  }
  assert.match(await section.locator('[data-deadlines-passed] > summary').innerText(), /5 dates already passed/);
  const h = await addToCalendar(p, requests);
  assert.deepEqual(uids(h.text), uids(a.text));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a student-added deadline is visibly its own: label, "Not verified", dashed border, no check date; it joins the file and leaves when done', async () => {
  const { ctx, p, requests, errors } = await student('Year 13');
  await p.click('#monthLink');
  await addOwnDeadline(p, 'Reference request; Mr Khan', '2026-11-20');
  const own = p.locator('#panel-profile [data-deadline]');
  assert.match(await own.innerText(), /Added by you[\s\S]*Not verified/i);
  await p.click('#monthLink');
  const row = p.locator('#panel-month [data-deadline-record]').first();
  const official = p.locator('#panel-month [data-source-type="official"]').first();
  assert.equal(await row.getAttribute('data-source-type'), 'student');
  assert.match(await row.innerText(), /Added by you[\s\S]*in 5 days[\s\S]*Not verified[\s\S]*hasn’t checked this date/i);
  assert.equal(await row.locator('[data-last-checked], [data-status="verified"]').count(), 0);
  assert.match(await official.innerText(), /Official date/i);
  const border = (/** @type {any} */ l) => l.evaluate((/** @type {any} */ e) => getComputedStyle(e).borderTopStyle);
  assert.equal(await border(row), 'dashed');
  assert.equal(await border(official), 'solid');

  const first = await addToCalendar(p, requests);
  assert.equal(summaries(first.text)[0], 'Reference request; Mr Khan (added by you)');
  assert.match(uids(first.text)[0], /^own-[A-Za-z0-9_-]+@usealtiora\.com$/);
  // The same deadline keeps its UID after a reload, so importing again updates it.
  await p.reload();
  await p.click('#monthLink');
  assert.deepEqual(uids((await addToCalendar(p, requests)).text), uids(first.text));
  await p.locator('[data-deadlines]:visible [data-go-tool="profile"]').click();
  await p.locator('#panel-profile [data-deadline-done]').check();
  await p.click('#monthLink');
  assert.deepEqual(summaries((await addToCalendar(p, requests)).text), DURHAM_OXFORD_UPCOMING);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Year 12: no official date is shown or guessed for the next entry year; the student\'s own still export', async () => {
  const { ctx, p, requests, errors } = await student('Year 12');
  await p.locator('.journey-bar__step', { hasText: 'Applying' }).click();
  assert.equal(await p.locator('#panel-applying [data-cal-add]').count(), 0, 'nothing to download yet');
  await p.click('#monthLink');
  const section = p.locator('#panel-month [data-deadlines]');
  assert.match(await section.innerText(), /Altiora has no verified official dates for 2028 entry yet\./);
  assert.equal(await section.locator('[data-deadline-record]').count(), 0);
  await addOwnDeadline(p, 'Open day', '2027-06-20');
  await p.click('#monthLink');
  assert.deepEqual(summaries((await addToCalendar(p, requests)).text), ['Open day (added by you)']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a course with no verified application deadline says so, with its official page', async () => {
  const { ctx, p, errors } = await student('Year 13', undefined, []);
  await p.fill('#resultSearchInput', 'MIT');
  await p.locator('[data-save-course="us-cs-mit"]').first().click();
  await p.click('#monthLink');
  const none = p.locator('#panel-month [data-no-official-date]');
  assert.match(await none.locator('> summary').innerText(), /No verified application deadline for 1 course/);
  await none.locator('> summary').click();
  assert.equal(await none.locator('li a[data-source-link]').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('iPhone: the Apple path navigates to a text/calendar data: URL — no download attribute, no network', async () => {
  const { ctx, p, requests } = await student('Year 13', { ...devices['iPhone 13'] });
  await p.locator('.journey-bar__step', { hasText: 'Applying' }).click();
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

test('Year 12, only UK courses with no admission test: sections numbered from 1', async () => {
  const { ctx, p, errors } = await student('Year 12', undefined,
    [['University of Oxford', 'History BA'], ['London School of Economics', 'Finance BSc']]);
  await p.locator('.journey-bar__step', { hasText: 'Applying' }).click();
  const groups = await p.locator('#applyingChecklist .applying-task-group__label').allTextContents();
  assert.deepEqual(groups.map(g => g.trim()), ['1 · Your application', '2 · Deadlines']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Interview practice: every way in is a full-size button (44px or taller)', async () => {
  const { ctx, p, errors } = await student('Year 13', { viewport: { width: 375, height: 800 } },
    [['University of Oxford', 'Computer Science BA'], ['Durham', 'Mathematics BSc']]);
  /** @param {any} loc */
  const size = async loc => { await loc.scrollIntoViewIfNeeded(); return loc.evaluate((/** @type {any} */ e) => ({ h: e.getBoundingClientRect().height, fs: getComputedStyle(e).fontSize, text: e.innerText.trim() })); };
  await p.reload();   // a returning student opens on Home
  const home = await size(p.locator('#panel-home [data-iv-open]'));   // Oxford Computer Science has interview data
  await p.click('#storyLink');
  const story = await size(p.locator('#panel-story [data-iv-open]'));
  await p.click('#shortlistLink');
  await p.evaluate(() => document.querySelectorAll('#panel-shortlist details').forEach((/** @type {any} */ d) => { d.open = true; }));
  const card = await size(p.locator('#panel-shortlist [data-iv-practise]').first());
  for (const [where, m] of [['Home', home], ['Story', story], ['Shortlist card', card]]) {
    assert.ok(m.h >= 44, `${where}: ${m.h}px tall`);
    assert.equal(m.fs, '14px', where);
    assert.match(m.text, /^Practise interview questions/, where);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
