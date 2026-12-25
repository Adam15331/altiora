// @ts-nocheck
/* global document, localStorage, location, AltioraPlanSteps, AltioraAdvisor, AltioraState */
/* My plan, its dates and what is kept from older versions. Checked in a real browser with the sample students in tests/fixtures/students.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STUDENTS } from '../fixtures/students.mjs';
import { ROOT, open as openSite } from './site.mjs';

const report = (ok, name, more = '') => assert.ok(ok, `${name}: ${more}`);
async function open(id, view = '') {
  const s = STUDENTS.find(x => x.id === id), page = await openSite(s.state, view, { on: `${s.today}T10:00:00` });
  let taps = 0; const screens = new Set([await page.view()]);
  page.tap_ = async (sel, value) => {
    const was = await page.view();
    if (value == null) await page.locator(sel).first().click(); else if (sel === '#q') await page.locator(sel).fill(value); else await page.locator(sel).first().selectOption(value);
    if (sel.includes('href="#')) await page.waitForFunction(v => document.body.dataset.view !== v, was);   // a link draws its screen a moment after the tap
    taps += 1; screens.add(await page.view()); };
  page.cost = () => ({ taps, screens: screens.size });
  return page;
}

test('Every kind of step is accounted for, and a retired one never reaches the plan', async () => {
  const page = await open('old'), r = await page.evaluate(STUDENTS => {
    const unknown = AltioraState.PLAN_TYPES.filter(t => !AltioraPlanSteps[t]), extra = Object.keys(AltioraPlanSteps).filter(t => !AltioraState.PLAN_TYPES.includes(t)), bad = new Set(); let weeks = 0, quiet = 0, most = 0;
    for (const s of STUDENTS) {
      if (!s.state) continue;
      const file = JSON.parse(JSON.stringify(s.state));
      AltioraState.setProfile(file.profile); AltioraState.setEntryYear(file.profile.entryYear ?? null);
      [...AltioraState.getShortlist()].forEach(id => AltioraState.removeFromShortlist(id)); (file.shortlist ?? []).forEach(id => AltioraState.addToShortlist(id));
      for (let k = 0; k < 52; k++) { const d = new Date(Date.UTC(2026, 8, 7 + k * 14)); AltioraAdvisor.today = d.toISOString().slice(0, 10); const w = AltioraAdvisor.week(); weeks += 1; const n = w.due.length + w.own.length + w.questions.length; if (!n && !w.dates.length) quiet += 1; most = Math.max(most, n); [...w.due, ...w.later].forEach(c => { if (AltioraPlanSteps[c.tasks[0].type] !== 'plan') bad.add(c.tasks[0].type); }); w.own.forEach(i => { if (AltioraPlanSteps[i.type] === 'retired') bad.add(i.type); }); }
    }
    return { unknown, extra, bad: [...bad], weeks, quiet, most };
  }, STUDENTS);
  report(!r.unknown.length && !r.extra.length, 'Every step kind Altiora can make is classified', [...r.unknown, ...r.extra].join(', '));
  report(!r.bad.length, 'No retired step appears', `${r.weeks} weeks checked, ${r.quiet} quiet, at most ${r.most} items ${r.bad.join(', ')}`);
  await page.context().close();
});
for (const v of [2, 3, 4, 5, 6, 7, 8]) test(`Version ${v} save`, async () => { // Old saves open, survive a tour of every screen, and export the same plan.
  const page = await open('new'), save = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8');
  await page.evaluate(s => { localStorage.setItem('altiora_state_v1', s); location.hash = 'plan'; }, save); await page.reload(); await page.ready();
  const file = () => page.evaluate(async () => { const d = await AltioraState.exportBackup(); return JSON.stringify(d.data ?? d.keys ?? d).replace(/"exportedAt":"[^"]*"/, ''); }), was = await file();
  for (const h of ['answer', 'courses', 'deciding', 'fields', 'whatif', 'shortlist', 'versus', 'plan', 'journey', 'statement', 'older', 'profile', 'plan']) await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForTimeout(100);
  report(was === (await file()) && !page.errors.length && !(await page.evaluate(() => AltioraState.loadProblem())), `Version ${v} save opens and exports unchanged`, page.errors.join('; '));
  await page.context().close();
});
test('Saved fields have one home, shared with the live site', async () => {
  const page = await open('new'), KEY = 'altiora_state_v1', kept = () => page.evaluate(() => { location.hash = ''; return new Promise(k => { location.hash = 'shortlist'; setTimeout(() => k([...document.querySelectorAll('section')].filter(x => x.querySelector('h2')?.textContent === 'Saved fields').flatMap(x => [...x.querySelectorAll('a')].map(y => y.getAttribute('href').slice(7)))), 80); }); });
  const inOld = f => page.evaluate(([k, code]) => { const s = JSON.parse(localStorage.getItem(k)); s.profile.candidateFields = new Function('l', code)(s.profile.candidateFields); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, f]).then(() => page.reload()).then(() => page.ready());
  const press = async f => { await page.evaluate(x => { location.hash = `field-${x}`; }, f); await page.waitForTimeout(80); await page.tap_('main .acts [data-act=keep-idea]'); };
  await page.evaluate(k => { localStorage.setItem(k, JSON.stringify({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics'], candidateFields: ['economics', 'law'], interests: ['law', 'psychology', 'gone'] }, shortlist: [], meta: { hasOnboarded: true } })); }, KEY); await page.reload(); await page.ready();
  report((await kept()).join() === 'economics,law,psychology', 'Fields saved on the live site appear, once each and in order', (await kept()).join());
  await press('psychology'); await page.reload(); await page.ready(); const removed = await kept(); await press('nursing'); await page.reload(); await page.ready();
  report(removed.join() === 'economics,law' && (await kept()).join() === 'economics,law,nursing', 'A removed field stays removed after a reload, and a new one stays saved');
  await inOld("return [...l, 'medicine', 'medicine', 'a-later-field']");
  report((await kept()).join() === 'economics,law,nursing,medicine', 'A field saved in the older version afterwards appears, without a double', (await kept()).join());
  await press('law'); const all = await page.evaluate(() => AltioraState.getProfile().candidateFields.join());
  report(all === 'economics,nursing,medicine,a-later-field', 'Removing one field keeps every other, even one this version has no page for', all);
  report(!page.errors.length, 'No errors', page.errors.join('; '));
  await page.context().close();
});
test('The button a student presses really saves their plan, old records included', async () => {
  const page = await open('old', 'older'), want = await page.evaluate(() => AltioraState.exportBackup().data);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=export]')]);
  const got = file && JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  const inner = d => { const x = JSON.parse(d.altiora_state_v1); return JSON.stringify({ ...d, altiora_state_v1: x }); }, text = got?.data.altiora_state_v1 ?? '';
  report(!!got && inner(got.data) === inner(want) && got.checksum.value === crypto.createHash('sha256').update(text).digest('hex') && !page.errors.length, 'Download my plan saves the whole plan', file ? file.suggestedFilename() : 'nothing saved');
  await page.context().close();
});
test('One plan page', async () => {
  const bad = [];
  for (const w of ['y12b', 'y13', 'y13f', 'old', 'back']) {
    const page = await open(w, 'plan'), r = await page.evaluate(() => {
      const m = document.querySelector('main'), at = s => (m.querySelector(s) ? [...m.querySelectorAll('*')].indexOf(m.querySelector(s)) : null), P = AltioraAdvisor.position(), days = [...m.querySelectorAll('.year li')].length;
      const soon = AltioraAdvisor.week(P).dates.filter(d => ![...m.querySelectorAll('.year li')].some(x => x.innerText.includes(d.title) || (/^test/.test(d.kind) && x.innerText.includes(d.title.split(/\W/)[0]) && (d.kind === 'test' ? /\bsit\b/i : /registration closes|Register for/).test(x.innerText)))).map(d => d.title);
      return { view: document.body.dataset.view, tabs: m.querySelectorAll('.tabs').length, days, soon, first: [at('.focus'), at('.rows'), at('section h1')].filter(x => x != null).every(x => x < at('.year')) };
    });
    if (r.view !== 'plan' || r.tabs || !r.days || r.soon.length || !r.first) bad.push(`${w} ${JSON.stringify(r)}`);
    bad.push(...page.errors); await page.context().close();
  }
  const cal = await open('y13', 'plan'); await cal.tap_('[data-id$="|no"]'); const [ics] = await Promise.all([cal.waitForEvent('download'), cal.tap_('[data-act=calendar]')]), days = fs.readFileSync(await ics.path(), 'utf8').match(/^DTSTART.*/gm).map(x => x.trim().slice(-8)).join();
  if (days !== '20261015,20261207,20261221,20270104,20270113') bad.push(`calendar after a missed test date: ${days}`); await cal.context().close();
  const page = await open('y13', 'journey'); if ((await page.evaluate(() => document.body.dataset.view)) !== 'plan') bad.push('old link'); await page.context().close();
  report(!bad.length, 'My plan is one page, with what to do now above the dates', bad.join('; '));
});
test('What a student adds, they can take away, and get back', async () => {
  const bad = [], page = await open('y13', 'plan'), is = (what, ok) => { if (!ok) bad.push(what); }, body = () => page.locator('main').innerText();
  const add = async (text, date, who) => { await page.evaluate(() => { document.querySelector('[data-form=own]').closest('details').open = true; }); await page.fill('#own', text); await page.fill('#ownDate', date); await page.selectOption('#ownWho', who); await page.click('[data-form=own] button'); };
  for (const [text, date, who] of [['Open day', '2026-11-07', 'me'], ['School UCAS date', '2026-10-09', 'school'], ['Email the tutor', '2026-10-06', ''], ['Visit Bristol', '2026-12-02', '']]) {
    await add(text, date, who); is(`${text} shown`, (await body()).includes(text));
    await page.click(`[aria-label="Remove ${text}"]`); is(`${text} removed`, !(await body()).includes(text));
    await page.click('#said [data-act=undo]'); is(`${text} back`, (await body()).includes(text)); await page.click(`[aria-label="Remove ${text}"]`);
  }
  is('nothing left behind', await page.evaluate(() => !AltioraState.getDeadlines().length && !AltioraState.getPlanItems().some(i => i.type === 'own')));
  await page.evaluate(() => { location.hash = 'statement'; }); await page.waitForTimeout(60); await page.fill('#storyName', 'Chess club'); await page.click('[data-form=story] button');
  await page.click('main details summary'); await page.fill('[data-id$="|whatIDid"]', 'Ran it'); await page.click('[aria-label="Remove Chess club"]'); is('experience removed', !(await body()).includes('Chess club'));
  await page.click('#said [data-act=undo]'); is('experience back with its notes', await page.evaluate(() => AltioraState.getAchievements().some(a => a.title === 'Chess club' && a.whatIDid === 'Ran it')));
  const later = await open('y13f', 'plan'); is('a future date of their own is not Done', await later.evaluate(() => [...document.querySelectorAll('.year li')].some(x => /Reply to Imperial/.test(x.innerText)))); bad.push(...later.errors); await later.context().close();
  bad.push(...page.errors); await page.context().close(); report(!bad.length, 'Own dates, tasks and experiences can be removed and restored', bad.join('; '));
});
test('Every admissions test date names its courses, on the plan and in the calendar, and never one whose own date has gone', async () => {
  const bad = [], SETS = [['ESAT', ['uk-engineering-cambridge', 'uk-electrical-imperial'], 'Cambridge', 'Imperial'], ['TARA', ['uk-ppe-oxford', 'uk-cs-ucl'], 'Oxford', 'University College London'], ['LNAT', ['uk-law-oxford', 'uk-law-lse'], 'Oxford', 'LSE'], ['TMUA', ['uk-maths-cambridge', 'uk-maths-durham'], 'Cambridge', 'Durham (optional)'], ['UCAT', ['uk-medicine-oxford', 'uk-medicine-imperial'], 'Oxford and Imperial', ''], ['STEP', ['uk-maths-cambridge'], 'Cambridge', '']];
  await Promise.all(SETS.map(async ([test, list, early, late]) => {
    const page = await open('y13', 'shortlist');
    await page.evaluate(l => { AltioraState.getShortlist().forEach(c => AltioraState.removeFromShortlist(c)); l.forEach(c => AltioraState.addToShortlist(c)); AltioraAdvisor.today = '2026-09-05'; location.hash = 'plan'; }, list); await page.waitForTimeout(150);
    const [f] = await Promise.all([page.waitForEvent('download'), page.tap_('[data-act=calendar]')]), about = l => l.filter(x => new RegExp(`\\b${test}\\b`).test(x) && !/^Registration closes on/.test(x)), ics = about(fs.readFileSync(await f.path(), 'utf8').replace(/\r?\n /g, '').match(/^SUMMARY.*/gm).map(x => x.replace(/\\/g, ''))), plan = about((await page.text()).split('\n'));
    for (const [where, l] of [['plan', plan], ['calendar', ics]]) { if (l.length < 2 || l.some(x => !/ for /.test(x)) || !l.some(x => x.includes(`for ${early}`)) || (late && !l.some(x => x.includes(`for ${late}`))) || l.some(x => late && x.includes(early) && x.includes(late))) bad.push(`${test} ${where}: ${l.join(' | ')}`); }
    bad.push(...page.errors); await page.context().close();
  }));
  const page = await open('y13', 'plan'); await page.tap_('[data-id$="|no"]'); const l = (await page.text()).split('\n').filter(x => /ESAT/.test(x) && / for /.test(x)); if (l.length !== 2 || l.some(x => /Cambridge/.test(x))) bad.push(`missed: ${l.join(' | ')}`); await page.context().close();
  report(!bad.length, 'Every admissions test date names its courses, and a missed one is not offered a later date', bad.join('; '));
});
test('Current grades are never compared, never stand in for a prediction, never lost, and only asked for when there is no prediction', async () => {
  const bad = [], is = (what, ok) => { if (!ok) bad.push(what); }, page = await open('y13', 'plan');
  const read = () => page.evaluate(async () => { const out = AltioraAdvisor.list.map(c => { const a = AltioraAdvisor.assess(c); return [c.id, a.key, a.label, a.explanation, a.grades.state].join('|'); }); for (const h of ['answer', 'shortlist', 'versus', 'plan', 'course-uk-engineering-cambridge']) { location.hash = h; await new Promise(k => { setTimeout(k, 40); }); out.push(document.querySelector('main').innerText); } return out.join('\n'); });
  const before = await read(); await page.evaluate(() => AltioraState.getProfile().subjects.forEach(s => AltioraState.setCurrentGrade(s, 'E'))); is('current grades change nothing beside a prediction', (await read()) === before);
  const kept = () => page.evaluate(() => Object.values(AltioraState.getProfile().currentGrades).join('')); await page.reload(); await page.ready(); await page.evaluate(() => { location.hash = 'profile'; }); await page.waitForTimeout(60);
  is('kept, and still on Profile', (await kept()) === 'EEE' && (await page.locator('main summary').allInnerTexts()).some(t => /^Current grades/.test(t))); is('not called an older record', !/older notes/.test(await page.text()));
  await page.evaluate(() => { AltioraState.setProfile({ predictedGrades: null }); location.hash = 'course-uk-engineering-cambridge'; }); await page.waitForTimeout(60);
  is('without a prediction, shown as current', /Your current grades: E in Mathematics/.test(await page.text()) && !/predicted/i.test(await page.text())); is('and never compared', (await page.evaluate(() => AltioraAdvisor.list.every(c => !['meets', 'below', 'close'].includes(AltioraAdvisor.assess(c).grades.state)))) && (await kept()) === 'EEE');
  bad.push(...page.errors); await page.context().close();
  const p = await open('y13', 'profile'); is('not asked for beside a prediction', !/current/i.test(await p.text())); await p.context().close();
  const q = await open('y11', 'profile'); is('offered without one', /No predicted grades yet\? Add current ones/.test(await q.text())); await q.context().close();
  report(!bad.length, 'Current grades stay separate from predicted grades', bad.join('; '));
});
