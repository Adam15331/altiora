// @ts-nocheck
/* global document, localStorage, window, AltioraState, AltioraAdvisor */
/* Faults students met, each reproduced on a clean profile first and kept here so it can't come back: what is saved, which application was
 * sent, what the plan puts first, and what a tap leaves alone. The rules behind them are in tests/advisor.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { KEY, MFP, ROOT, few, open, plan, visit } from './site.mjs';

const TWO = ['uk-engineering-cambridge', 'uk-electrical-imperial'], BBB = { Mathematics: 'B', 'Further Mathematics': 'B', Physics: 'B' };
const Y12 = (p = {}, r = {}) => plan({ predictedGrades: BBB, yearGroup: 'Year 12', yearsUntilApplication: 1, ...p }, r);
const status = p => p.evaluate(() => Object.fromEntries(Object.entries(AltioraState.getJourney().applications).map(([k, v]) => [k, v.status]).filter(x => x[1])));
const pick = (p, id) => p.locator(`#main [data-act][data-id="${id}"]`).first().click();
/** Everything a student entered, without when they last visited. */
const entered = p => p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); delete s.meta; return s; }, KEY);
const clean = async p => { assert.deepEqual(p.errors, []); await p.done(); };

/* ─── Saved, resumed, restored ─── */
test('a first visit starts empty: no student, no choice, no test control, and today’s real date', async () => {
  const p = await open(null, '', { on: '2027-03-04T10:00:00' });
  assert.equal(await p.view(), 'check');
  const s = await p.saved();
  assert.deepEqual([s?.profile?.qualificationSystem ?? null, s?.profile?.subjects ?? [], s?.shortlist ?? [], s?.planItems ?? [], s?.profile?.likes ?? null], [null, [], [], [], null]);
  assert.equal(await p.locator('#main [aria-pressed="true"]').count(), 0);
  assert.equal(await p.locator('#bench, [data-student]').count(), 0);
  assert.equal(await p.evaluate(() => AltioraAdvisor.today), '2027-03-04');
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), [KEY]);
  for (const f of ['app.html', 'main.js', 'tools.js', 'advisor.js', 'first-questions.js']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /STUDENTS|\bbench\b|students\.m?js|altiora-proto/, f);
  await clean(p);
});
test('every answer is still there after a reload, wherever the student is', async () => {
  const p = await open(null);
  await pick(p, 'UK_A_Level');
  for (const s of MFP) await pick(p, s);
  await p.reload(); await p.ready();
  assert.equal(await p.locator('#main .chips--subjects [aria-pressed="true"]').count(), 3);
  await p.at('deciding'); await pick(p, 'wo'); await p.click('[data-act="done-picking"]');
  await p.at('field-mechanical'); await p.locator('.acts [data-act="keep-idea"]').click();
  await p.at('course-uk-engineering-cambridge'); await p.locator('[data-act="save"]').click();
  await p.at('shortlist'); for (const s of MFP) await p.locator(`select[data-act="my-grade"][data-id="${s}"]`).selectOption('A');
  await p.at('profile'); await p.locator('select[data-act="entry"]').selectOption('2028');
  await p.at('statement'); await p.locator('textarea[data-id="q1"]').fill('Because I built a bridge.');
  const was = await entered(p);
  for (const v of ['', 'answer', 'courses', 'deciding', 'shortlist', 'plan', 'profile', 'statement', 'versus', 'fields']) { await p.at(v || 'plan'); await p.reload(); await p.ready(); }
  assert.deepEqual(await entered(p), was);
  assert.deepEqual([was.profile.likes, was.profile.candidateFields, was.shortlist, was.profile.entryYear, Object.values(was.profile.predictedGrades)], [['wo'], ['mechanical'], ['uk-engineering-cambridge'], 2028, ['A', 'A', 'A']]);
  await clean(p);
});
test('a returning student carries on from their own plan, from the homepage too', async () => {
  const p = await visit({ state: plan({}, { shortlist: TWO }), on: '2026-10-01T10:00:00' });
  await p.goto(`${(await import('./site.mjs')).site.base}/index.html`);
  const start = p.locator('#startBtn'); assert.match(await start.innerText(), /Continue/); await start.click(); await p.ready();
  assert.equal(await p.view(), 'plan');
  assert.match(await p.text(), /Cambridge/);
  await clean(p);
});
test('another entry year or other grades change nothing else', async () => {
  const p = await open(plan({ likes: ['wo'], candidateFields: ['mechanical'], notes: 'n', achievements: [{ id: 's1', type: 'project', title: 'Study site' }], statementDrafts: { q1: 'x', q2: '', q3: '' } }, { shortlist: TWO, deadlines: [{ id: 'd1', title: 'Open day', date: '2027-02-02', courseId: null, owner: 'me', done: false }], journey: { applications: { [TWO[0]]: { status: 'submitted', on: '2026-10-10' } }, answers: {} } }), 'profile');
  const rest = s => { const x = structuredClone(s); for (const k of ['entryYear', 'predictedGrades', 'predictedOn', 'gradeLog', 'entryUnsure', 'yearsUntilApplication', 'yearGroup', 'yearSetAt']) delete x.profile[k]; delete x.planItems; delete x.history; return x; };
  const was = rest(await entered(p));
  await p.locator('select[data-act="entry"]').selectOption('2028');
  await p.locator('select[data-act="my-grade"][data-id="Physics"]').selectOption('B');
  await p.at('plan'); await p.at('shortlist');
  assert.deepEqual(rest(await entered(p)), was);
  await clean(p);
});
test('changing qualification and back brings the first one’s subjects and grades back', async () => {
  const p = await open(Y12(), 'check');
  await pick(p, 'IB'); assert.equal(await p.locator('.chips--subjects [aria-pressed="true"]').count(), 0);
  await p.reload(); await p.ready(); await pick(p, 'UK_A_Level');
  assert.deepEqual(await p.evaluate(() => [AltioraState.getProfile().subjects, AltioraState.getProfile().predictedGrades]), [MFP, BBB]);
  await clean(p);
});

const FULL = () => plan({ likes: ['wo', 'co'], candidateFields: ['mechanical', 'cs'], currentGrades: { Physics: 'B' }, notes: 'Ask about the reference', achievements: [{ id: 's1', type: 'project', title: 'Study site', whatIDid: 'Built it', whatItTaught: 'Simple wins' }], statementDrafts: { q1: 'One', q2: 'Two', q3: 'Three' },
  testPlans: [{ id: 't1', test: 'ESAT', status: 'registered', targetDate: '' }], gradeLog: [{ id: 'g1', subject: 'Physics', kind: 'assessment', grade: 'C', date: '2026-10-10', topic: 'Circuits' }], projects: [{ id: 'p1', title: 'Bike light', field: 'cs', stage: 'done', startedOn: '2026-03-01' }], entryYear: 2027 },
{ shortlist: [...TWO, 'uk-maths-durham'], targetTags: { [TWO[0]]: 'dream' }, targetEntry: { 'uk-maths-durham': 2028 }, deadlines: [{ id: 'd1', title: 'Open day', date: '2027-02-02', courseId: null, owner: 'me', done: false }],
  planItems: [{ id: 'i1', key: 'own:1', type: 'own', text: 'Email the tutor', addedOn: '2026-10-01', dueDate: '2027-01-20', area: 'universities', origin: 'student', status: 'open', done: false }],
  journey: { applications: { [TWO[0]]: { status: 'submitted', on: '2026-10-10', decision: 'offer', decidedOn: '2026-12-01' } }, answers: {} } });
const put = async (p, buffer) => { await p.setInputFiles('#main [data-plan-file]', { name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(buffer) }); await p.locator('#dialog[open]').waitFor(); };
const download = async (p, press) => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return fs.readFileSync(await f.path(), 'utf8'); };
test('a plan downloaded on one device opens whole on another', async () => {
  const a = await open(FULL(), 'profile'), was = await entered(a), file = await download(a, () => a.click('[data-act="export"]')); await clean(a);
  for (const [k, v] of Object.entries({ likes: 2, candidateFields: 2, subjects: 3, achievements: 1, testPlans: 1, projects: 1 })) assert.equal(was.profile[k].length, v, k);
  const b = await open(null, 'profile'); await put(b, file);
  assert.match(await b.locator('#dialog').innerText(), /2 interests[\s\S]*3 saved courses/);
  await b.click('[data-act="dialog-yes"]'); await b.locator('#said', { hasText: 'Your saved plan is open' }).waitFor();
  assert.deepEqual(await entered(b), was);
  await b.reload(); await b.ready(); assert.deepEqual(await entered(b), was); assert.equal(await b.view(), 'plan');
  assert.deepEqual(await status(b), { [TWO[0]]: 'submitted' });
  await clean(b);
});
test('opening a file asks first; keeping, a wrong file and Undo leave the plan as it was', async () => {
  const a = await open(FULL(), 'profile'), file = await download(a, () => a.click('[data-act="export"]')); await clean(a);
  const p = await open(Y12({ likes: ['ma'] }, { shortlist: ['uk-maths-durham'] }), 'profile'), was = await entered(p);
  await put(p, '{"not":"a plan"}'); assert.match(await p.locator('#dialog').innerText(), /can’t be opened[\s\S]*Nothing has been changed/); await p.click('[data-act="dialog-no"]');
  await put(p, file); assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'dialog-no'); await p.click('[data-act="dialog-no"]');
  assert.deepEqual(await entered(p), was);
  await put(p, file); await p.click('[data-act="dialog-yes"]'); await p.click('#said [data-act="undo"]');
  assert.deepEqual(await entered(p), was);
  await clean(p);
});
test('plans saved by every earlier version still open, as a save and as a file', async () => {
  await few([2, 3, 4, 5, 6, 7, 8], async v => {
    const old = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8'), had = JSON.parse(old);
    const a = await open(old, 'plan'), kept = await entered(a);
    assert.deepEqual([kept.shortlist, kept.profile.subjects, kept.profile.predictedGrades], [had.shortlist, had.profile.subjects, had.profile.predictedGrades], `version ${v}`);
    for (const f of had.profile.interests ?? []) if (await a.evaluate(x => !!window.AltioraFields?.byId(x), f)) assert.ok(kept.profile.candidateFields.includes(f), `version ${v} ${f}`);
    await clean(a);
    const b = await open(Y12({ likes: ['ma'] }), 'profile');
    const file = await b.evaluate(([s, n, hash]) => { const e = AltioraState.exportBackup(); e.schemaVersion = n; e.data = { altiora_state_v1: s }; e.checksum.value = hash; return JSON.stringify(e); }, [old, v, crypto.createHash('sha256').update(old).digest('hex')]);
    await put(b, file); await b.click('[data-act="dialog-yes"]'); await b.locator('#said', { hasText: 'open' }).waitFor();
    const now = await entered(b);
    assert.deepEqual([now.shortlist, now.profile.subjects], [had.shortlist, had.profile.subjects], `version ${v} file`);
    assert.deepEqual(now.profile.likes, ['ma'], 'a file from before interests were kept leaves this device’s');
    await clean(b);
  });
});
test('deleting is asked for, with the safe answer first, and only a yes does it', async () => {
  const p = await open(Y12({}, { shortlist: TWO }), 'profile'), was = await entered(p);
  await p.click('[data-act="erase"]');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Keep my plan');
  await p.keyboard.press('Escape'); assert.deepEqual(await entered(p), was);
  await p.click('[data-act="erase"]'); await p.click('[data-act="dialog-no"]'); assert.deepEqual(await entered(p), was);
  await p.click('[data-act="erase"]'); await Promise.all([p.waitForEvent('load'), p.click('[data-act="dialog-yes"]')]); await p.ready();
  assert.equal(await p.view(), 'check'); assert.deepEqual((await p.saved())?.shortlist ?? [], []);
  await clean(p);
});

/* ─── Applications ─── */
test('saving a course is not applying, and “I’ve sent it” asks which', async () => {
  const p = await open(plan({ testPlans: [{ id: 't', test: 'ESAT', status: 'taken', targetDate: '2026-10-13' }] }, { shortlist: [...TWO, 'uk-maths-durham'] }), 'plan', { on: '2027-01-08T10:00:00' });
  assert.deepEqual(await status(p), {});
  const ask = p.locator('[data-act="step"][data-id^="sent|"], [data-act="reply"][data-id$="|yes"]').first(); await ask.click();
  const box = p.locator('[data-choosing]'); await box.waitFor();
  assert.equal(await box.locator('input:checked').count(), 0, 'none is assumed');
  await p.click('[data-act="sent-none"]'); assert.deepEqual(await status(p), {});
  await ask.click(); await p.locator('[data-sent="uk-maths-durham"]').check(); await p.click('[data-act="sent-these"]');
  assert.deepEqual(await status(p), { 'uk-maths-durham': 'submitted' });
  await p.at('shortlist'); await p.at('plan'); await p.reload(); await p.ready();
  assert.deepEqual(await status(p), { 'uk-maths-durham': 'submitted' });
  await clean(p);
});
test('each course keeps its own application: set on its page, removed, brought back, saved afresh', async () => {
  const p = await open(plan({}, { shortlist: TWO }), 'course-uk-electrical-imperial', { on: '2027-01-08T10:00:00' }), own = () => p.locator('select[data-act="app"]');
  await own().selectOption('submitted'); await p.locator('select[data-act="decision"]').selectOption('offer');
  await p.at('course-uk-engineering-cambridge'); assert.equal(await own().inputValue(), '');
  await p.at('course-uk-electrical-imperial'); assert.equal(await own().inputValue(), 'submitted');
  const was = await entered(p);
  await p.click('[data-act="save"]'); await p.click('#said [data-act="undo"]'); assert.deepEqual(await entered(p), was);
  await p.click('[data-act="save"]'); await p.click('[data-act="save"]'); assert.deepEqual(await status(p), {});
  await clean(p);
});

/* ─── What comes first ─── */
test('registering for a test leads over the later application, names its course, and is ticked off in one tap', async () => {
  const p = await open(plan({}, { shortlist: TWO }), 'plan', { on: '2026-09-20T10:00:00' });
  assert.match(await p.locator('.focus h2').innerText(), /ESAT.* Cambridge/);
  assert.doesNotMatch(await p.locator('.focus h2').innerText(), /Imperial/);
  await p.locator('.focus [data-act="step"]').click();
  assert.doesNotMatch(await p.locator('#main h2').first().innerText(), /Register/);
  assert.equal(await p.evaluate(() => AltioraState.getProfile().testPlans[0].status), 'registered');
  await clean(p);
});
test('a school date before the UCAS one is not hidden behind the application', async () => {
  const p = await open(plan({ testPlans: [{ id: 't', test: 'ESAT', status: 'taken', targetDate: '2026-10-13' }] }, { shortlist: ['uk-electrical-imperial'], deadlines: [{ id: 'd1', title: 'School UCAS date', date: '2027-01-05', courseId: null, owner: 'school', done: false }] }), 'plan', { on: '2027-01-02T10:00:00' });
  const t = await p.text(); assert.ok(t.includes('School UCAS date')); assert.ok(t.indexOf('5 January') < t.indexOf('13 January') || t.indexOf('13 January') < 0, t.slice(0, 600));
  await clean(p);
});
test('“nothing to do” is never said while something is outstanding', async () => {
  const p = await open(null);
  const bad = await p.evaluate(async state => {
    const out = [];
    for (const g of ['A*', 'B']) for (const list of [[], ['uk-maths-durham'], ['uk-engineering-cambridge', 'uk-electrical-imperial'], ['us-cs-mit'], ['hk-engineering-polyu', 'uk-law-ucl']]) for (const yg of [0, 1, 2]) {
      const s = structuredClone(state); s.shortlist = list; Object.assign(s.profile, { predictedGrades: Object.fromEntries(s.profile.subjects.map(x => [x, g])), entryYear: 2027 + yg, yearsUntilApplication: yg });
      const f = AltioraState.exportBackup(), text = JSON.stringify(s); f.data = { altiora_state_v1: text }; f.checksum.value = [...new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
      const r = AltioraState.importBackup(JSON.stringify(f)); if (!r.ok) { out.push(r.error); return out; }
      for (let k = 0; k < 26; k++) {
        const d = new Date(Date.UTC(2026, 8, 7 + k * 14)).toISOString().slice(0, 10); AltioraAdvisor.today = d;
        window.location.hash = 'profile'; await new Promise(ok => { setTimeout(ok, 4); }); window.location.hash = 'plan'; await new Promise(ok => { setTimeout(ok, 6); });
        const t = document.querySelector('#main').innerText, w = AltioraAdvisor.week();
        if (/Nothing to do/.test(t) && (w.due.length || w.later.length || w.own.length || w.tasks.length || w.questions.length)) out.push(`${d} ${list} ${yg}`);
      }
    }
    return out;
  }, plan());
  assert.deepEqual(bad, []);
  await clean(p);
});

/* ─── Taps that must leave the rest alone ─── */
test('the first grade does not take the other grades’ boxes away', async () => {
  const p = await open(Y12({ predictedGrades: null }, { shortlist: TWO }), 'shortlist');
  for (const s of MFP) await p.locator(`select[data-act="my-grade"][data-id="${s}"]`).selectOption('A');
  assert.deepEqual(await p.evaluate(() => AltioraState.getProfile().predictedGrades), { Mathematics: 'A', 'Further Mathematics': 'A', Physics: 'A' });
  await clean(p);
});
test('trying grades or subjects never changes the profile until it is asked to', async () => {
  const p = await open(Y12({}, { shortlist: TWO }), 'shortlist'), was = await entered(p);
  await p.click('.tryout summary'); await p.locator('select[data-act="grade"][data-id="Physics"]').selectOption('A*');
  assert.match(await p.text(), /Your predicted grades are still BBB/);
  await p.at('plan'); await p.at('shortlist'); await p.reload(); await p.ready();
  assert.deepEqual(await entered(p), was);
  await p.at('whatif'); await p.locator('[data-act="drop"][data-id="Physics"]').click(); await p.at('answer'); await p.at('whatif');
  assert.deepEqual(await entered(p), was); assert.equal(await p.locator('.trial .off').count(), 0, 'and an old try is not left behind');
  await clean(p);
});
test('a saved course stays where it is in the list, and so does the page', async () => {
  const p = await open(Y12(), 'answer');
  const order = () => p.evaluate(() => [...document.querySelectorAll('#main a[href^="#course-"]')].map(a => a.getAttribute('href')));
  const was = await order(), b = p.locator('[data-act="save"]').nth(1); await b.scrollIntoViewIfNeeded(); const y = (await b.boundingBox()).y;
  await b.click(); assert.deepEqual(await order(), was); assert.ok(Math.abs((await b.boundingBox()).y - y) < 2);
  assert.equal(await b.getAttribute('aria-pressed'), 'true');
  await b.click(); assert.deepEqual(await order(), was); assert.equal(await p.evaluate(() => AltioraState.getShortlist().length), 0);
  await p.at('courses'); await p.fill('#q', 'engineering'); const list = await order(); await p.locator('[data-act="save"]').nth(3).click(); assert.deepEqual(await order(), list); assert.equal(await p.inputValue('#q'), 'engineering');
  await clean(p);
});
test('clearing the filters keeps the search', async () => {
  const p = await open(Y12(), 'courses');
  await p.fill('#q', 'law'); await p.click('details.full summary'); await p.locator('select[data-act="f-country"]').selectOption('ES'); await p.locator('select[data-act="f-field"]').selectOption('medicine');
  await p.click('[data-act="clear"]'); assert.equal(await p.inputValue('#q'), 'law'); assert.match(await p.locator('#found').innerText(), /Law/);
  await p.fill('#q', 'zzzz'); await p.click('[data-act="clear-q"]'); assert.equal(await p.inputValue('#q'), '');
  await clean(p);
});
test('every menu and Back link opens what it says', async () => {
  const p = await open(Y12({}, { shortlist: TWO }), 'answer', { context: { viewport: { width: 1280, height: 900 }, isMobile: false } });
  for (const [name, view, h1] of [['Explore', 'answer', /Mathematics/], ['My shortlist', 'shortlist', /shortlist|Shortlist/], ['My plan', 'plan', /./]]) { await p.locator('#bar nav a', { hasText: name }).click(); await p.waitForFunction(v => document.body.dataset.view === v, view); assert.match(await p.locator('#main h1').first().innerText(), h1); assert.equal(await p.locator('#bar nav [aria-current]').innerText(), name); }
  await p.locator('#bar a[href="#profile"]').click(); await p.waitForFunction(() => document.body.dataset.view === 'profile');
  for (const [t, v] of [['Print a summary', 'summary'], ['Share a copy', 'share'], ['Change', 'check']]) { await p.at('profile'); await p.locator('#main a', { hasText: t }).first().click(); await p.waitForFunction(x => document.body.dataset.view === x, v); }
  await p.at('answer'); for (const [t, v] of [['Interests', 'deciding'], ['Courses', 'courses'], ['Subjects', 'answer']]) { await p.locator('.tabs a', { hasText: t }).click(); await p.waitForFunction(x => document.body.dataset.view === x, v); }
  await p.locator('.logo').click(); await p.waitForURL(/\/$/);
  p.errors.length = 0; await p.done();
});
test('a Year 10 student’s first visit, from the homepage: interests, a field, a course, then a plan with their year', async () => {
  const p = await visit(); await p.goto(`${(await import('./site.mjs')).site.base}/`);
  await p.locator('a[href*="app.html#deciding"], a[href*="app.html"]', { hasText: /enjoy|interest/i }).first().click(); await p.ready();
  assert.equal(await p.view(), 'deciding');
  await pick(p, 'he'); await p.click('[data-act="done-picking"]'); await p.locator('.rows a[href^="#field-"]').first().click();
  await p.locator('#main .row a[href^="#course-"]').first().click(); await p.locator('[data-act="save"]').first().click();
  await p.locator('#bar nav a', { hasText: 'My plan' }).click(); await p.locator('select[data-act="entry"]').selectOption('2030');
  assert.match(await p.text(), /2030/); assert.equal(await p.locator('.focus').count(), 0, 'nothing urgent is made up');
  assert.equal(await p.locator('select[data-act="entry"]').count(), 0, 'asked once');
  assert.deepEqual(await status(p), {});
  await clean(p);
});
