/* Phase 6A prototype: proves what the documents claim, in a real browser.
 * Run from the repo root:  CHROMIUM_PATH=/path/to/chromium node prototype/phase-6a/check.mjs */
/* global document, localStorage, location, KEEP, STUDENTS, IDEAS, Engine, AltioraState, qualificationMappings */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd(), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] ?? 'text/plain' }); r.end(b); }); });
await new Promise(ok => { server.listen(0, ok); });
const URL_ = `http://localhost:${server.address().port}/prototype/phase-6a/`, browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let failed = 0;
const report = (ok, name, more = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? `: ${more}` : ''}`); };

async function open(id, view = '') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000); page.on('pageerror', e => errors.push(e.message)); page.errors = errors;
  await page.goto(URL_);
  await page.evaluate(([i, v]) => { const s = STUDENTS.find(x => x.id === i); localStorage.setItem('bench', JSON.stringify({ id: i, today: s.today })); if (s.state) localStorage.setItem('altiora_state_v1', JSON.stringify(s.state)); if (s.ideas) localStorage.setItem('ideas', JSON.stringify(s.ideas)); location.hash = v; }, [id, view]);
  await page.reload();
  let taps = 0; const screens = new Set([await page.evaluate(() => document.body.dataset.view)]);
  page.tap_ = async (sel, value) => {
    const was = await page.evaluate(() => document.body.dataset.view);
    if (value == null) await page.locator(sel).first().click(); else if (sel === '#q') await page.locator(sel).fill(value); else await page.locator(sel).first().selectOption(value);
    if (sel.includes('href="#')) await page.waitForFunction(v => document.body.dataset.view !== v, was);   // a link draws its screen a moment after the tap
    taps += 1; screens.add(await page.evaluate(() => document.body.dataset.view)); };
  page.cost = () => ({ taps, screens: screens.size });
  page.text = () => page.locator('main').innerText();
  return page;
}
const has = async (page, ...words) => { const t = await page.text(); return words.filter(w => !t.includes(w)); };
async function journey(name, id, view, steps, words) {
  const page = await open(id, view);
  for (const s of steps) await page.tap_(...[s].flat());
  const missing = await has(page, ...words), c = page.cost();
  report(!missing.length && !page.errors.length, name, `${c.taps} taps, ${c.screens} screens${missing.length ? `, missing “${missing.join('”, “')}”` : ''}${page.errors.join('; ')}`);
  await page.context().close();
}

await Promise.all([
  journey('First visit, knows subjects: fields, then courses by subject requirement', 'new', '', ['a[href="#check"]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['What you could explore', '67 met', 'to check', 'not met', 'Meeting the subjects is one part']),
  journey('First visit, knows nothing: interests, then ideas in order', 'new', '', ['a[href="#deciding"]', '[data-id=he]', '[data-act=done-picking]'], ['Medicine', 'Nursing', 'Less obvious', 'All fields']),
  journey('Undecided and back: the saved ideas, not the homepage', 'back', '', [], ['Ideas for you', 'Saved', 'Artificial intelligence']),
  journey('Changing subjects: drop Further Maths', 'y12', 'shortlist', ['[data-act=try]', '[data-act=drop][data-id="Further Mathematics"]'], ['Needs Further Mathematics', 'Cambridge Mathematics', 'No longer met', 'Not a measure of which choice is better', 'Ask your school']),
  journey('Trying grades from the shortlist: three taps', 'y12b', 'shortlist', [['select[data-id=Mathematics]', 'A*'], ['select[data-id="Further Mathematics"]', 'A*'], ['select[data-id=Physics]', 'A*']], ['Was: Asks A*A*A. You: BBB', 'Asks A*A*A. You: A*A*A*', 'Your profile still says BBB']),
  journey('Nearer grades: same field and country only, said plainly', 'y12b', 'shortlist', [], ['Published grades nearer BBB', 'don’t make an offer more likely', 'Warwick Engineering']),
  journey('Back after a missed test date: what passed, what is open', 'y13', '', ['[data-id$="|no"]'], ['Date passed', 'Cambridge Engineering', 'Still open', 'Imperial Electrical', '21 December 2026', 'Ask admissions']),
  journey('A quiet week Altiora can vouch for', 'y12b', '', [], ['Nothing needs you this week.', 'June to September 2027']),
  journey('An empty plan is not called quiet', 'y10', 'plan', [], ['Altiora can’t see your next step yet', 'a saved course']),
  journey('I know what I want: search, open, save, see it', 'y12b', 'courses', [['#q', 'mechanical'], '#found a[href="#field-mechanical"]', '[data-act=save]', 'nav a[href="#shortlist"]'], ['Mechanical Engineering', 'Cambridge Engineering']),
  journey('A regulated field with no courses here offers no substitute degree', 'y12b', 'field-dentistry', [], ['Altiora hasn’t checked any dentistry courses yet', 'Discover Uni', 'A related degree doesn’t give you one', 'Usually after a first degree']),
  journey('A course link, with no profile, then back to that course', 'new', 'course-uk-economics-lse', ['[data-act=against]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', 'a[href="#answer"]'], ['LSE Economics']),
]);

{ // Trying something never writes to the profile, and saving it can be undone.
  const page = await open('y12b', 'shortlist'), grades = () => page.evaluate(() => JSON.stringify(AltioraState.getProfile().predictedGrades)), was = await grades();
  await page.tap_('select[data-id=Physics]', 'A');
  const during = await grades(); await page.tap_('[data-act=use]'); const after = await grades(); await page.tap_('[data-act=undo]');
  report(was === during && after !== was && (await grades()) === was, 'A trial leaves the profile alone, Save writes it, Undo restores it');
  await page.context().close();
}
{ // Every kind of step is accounted for, and a retired one never reaches the plan: every student, every fortnight for two years.
  const page = await open('old'), r = await page.evaluate(() => {
    const unknown = AltioraState.PLAN_TYPES.filter(t => !KEEP[t]), extra = Object.keys(KEEP).filter(t => !AltioraState.PLAN_TYPES.includes(t)), bad = new Set(); let weeks = 0, quiet = 0, most = 0;
    for (const s of STUDENTS) {
      if (!s.state) continue;
      const file = JSON.parse(JSON.stringify(s.state));
      AltioraState.setProfile(file.profile); AltioraState.setEntryYear(file.profile.entryYear ?? null);
      [...AltioraState.getShortlist()].forEach(id => AltioraState.removeFromShortlist(id)); (file.shortlist ?? []).forEach(id => AltioraState.addToShortlist(id));
      for (let k = 0; k < 52; k++) { const d = new Date(Date.UTC(2026, 8, 7 + k * 14)); Engine.today = d.toISOString().slice(0, 10); const w = Engine.week(); weeks += 1; const n = w.due.length + w.own.length + w.questions.length; if (!n && !w.dates.length) quiet += 1; most = Math.max(most, n); [...w.due, ...w.later].forEach(c => { if (KEEP[c.tasks[0].type] !== 'plan') bad.add(c.tasks[0].type); }); w.own.forEach(i => { if (KEEP[i.type] === 'retired') bad.add(i.type); }); }
    }
    return { unknown, extra, bad: [...bad], weeks, quiet, most };
  });
  report(!r.unknown.length && !r.extra.length, 'Every step kind Altiora can make is classified', [...r.unknown, ...r.extra].join(', '));
  report(!r.bad.length, 'No retired step appears', `${r.weeks} weeks checked, ${r.quiet} quiet, at most ${r.most} items ${r.bad.join(', ')}`);
  await page.context().close();
}
{ // Every field page, with and without a profile: somewhere to go next, and background never shown as a requirement.
  for (const who of ['new', 'y12b']) {
    const page = await open(who, 'deciding'), r = await page.evaluate(async () => {
      const bad = [], ids = IDEAS.list.map(i => i.id); let words = 0;
      for (const id of ids) {
        location.hash = `field-${id}`; await new Promise(ok => { setTimeout(ok, 15); });
        const m = document.querySelector('main'), t = m.innerText, out = m.querySelectorAll('a[target=_blank]').length, near = m.querySelectorAll('a[href^="#field-"]').length;
        if (m.querySelector('h1').textContent !== IDEAS.byId(id).name || !out || near < 1 || !t.includes('Background, not entry requirements') || !IDEAS.byId(id).study || /undefined|NaN|\bnull\b|\b0 courses/.test(t)) bad.push(id);
        words += t.split(/\s+/).length;
      }
      return { bad, words: Math.round(words / ids.length), n: ids.length };
    });
    report(!r.bad.length && !page.errors.length, `Every field page leads somewhere (${who === 'new' ? 'no profile' : 'with subjects'})`, `${r.n} pages, ${r.words} words on average ${r.bad.join(', ')}${page.errors.join('; ')}`);
    await page.context().close();
  }
}
{ // Do the summaries say what the records say? For A-levels, required maths and sciences are also read straight from the raw records.
  const page = await open('y12b', 'courses'), r = await page.evaluate(() => {
    const E = Engine, SETS = { UK_A_Level: [['Mathematics', 'Physics', 'Economics'], ['Biology', 'Chemistry', 'Geography'], ['History', 'English Literature', 'French'], ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry']] };
    for (const sys of Object.keys(qualificationMappings)) if (!SETS[sys]) { const all = Object.keys(qualificationMappings[sys].subjects), f = re => all.find(x => re.test(x)); SETS[sys] = [[f(/^(H2 )?(Math|AP Calc)/), f(/Physics/), f(/Chem/)].filter(Boolean), [f(/Hist/), f(/Geog/), f(/Econ/)].filter(Boolean)]; }
    const bad = []; let looked = 0, students = 0;
    for (const [sys, sets] of Object.entries(SETS)) for (const subjects of sets) {
      students += 1; const of = E.assessor({ ...AltioraState.getProfile(), qualificationSystem: sys, subjects, predictedGrades: null, currentGrades: {} }), k = E.count(E.list, of), map = qualificationMappings[sys].subjects;
      const held = new Set(subjects.flatMap(s => [map[s]].flat(2).map(x => x?.key ?? x)).filter(x => typeof x === 'string'));
      if (k.met + k.looks + k.check + k.not !== E.list.length) bad.push(`${sys} total`);
      for (const c of E.list) { const t = E.tier(of(c)), a = of(c); looked += 1;
        if (t === 'met' && a.confidence.level === 'unchecked') bad.push(`${c.id} met but unchecked`);
        if (t === 'met' && a.subjects.missing?.length) bad.push(`${c.id} met with a gap`);
        if (t === 'not' && !a.subjects.missing?.length) bad.push(`${c.id} not met, no reason`);
        if (t === 'not' && !a.subjects.sure) bad.push(`${c.id} not met, unconfirmed`);
        if (sys === 'UK_A_Level' && t === 'met' && held.size) { const gap = (c.requirements?.essential ?? []).filter(e => /^(Physics|Chemistry|Biology|Mathematics_Standard|Mathematics_Advanced)$/.test(e) && !subjects.includes({ Mathematics_Standard: 'Mathematics', Mathematics_Advanced: 'Further Mathematics' }[e] ?? e)); if (gap.length) bad.push(`${c.id} met without ${gap}`); }
      }
    }
    return { bad: [...new Set(bad)], looked, students };
  });
  report(!r.bad.length, 'Met, to check and not met never claim more than the record holds', `${r.looked} assessments, ${r.students} students ${r.bad.slice(0, 12).join('; ')}`);
  const d = await page.evaluate(() => {
    const E = Engine, me = { ...AltioraState.getProfile(), qualificationSystem: 'UK_A_Level', predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'A' }, currentGrades: {} }, S3 = ['Mathematics', 'Physics', 'Chemistry'], bad = []; let n = 0;
    for (const drop of S3) for (const add of ['Biology', 'History', 'Economics', 'Further Mathematics']) {
      const to = { ...me, subjects: [...S3.filter(s => s !== drop), add] }, from = { ...me, subjects: S3 }, x = E.difference(from, to), a = E.assessor(from), b = E.assessor(to), T = f => c => E.tier(f(c)), is = (l, k, f) => l.filter(c => !k.includes(T(f)(c))).forEach(c => bad.push(`${add} for ${drop}: ${c.id}`));
      is(x.lost, ['not'], b); is(x.lost, ['met', 'looks', 'check'], a); is(x.toCheck, ['check'], b); is(x.newMet, ['met'], b); is(x.newLooks, ['looks'], b); is([...x.newMet, ...x.newLooks], ['check', 'not'], a);
      const said = new Set([...x.lost, ...x.toCheck, ...x.newMet, ...x.newLooks, ...x.reopens].map(c => c.id)), kind = f => c => ({ met: 'yes', looks: 'yes' }[T(f)(c)] ?? T(f)(c));
      E.list.filter(c => kind(a)(c) !== kind(b)(c) && !said.has(c.id)).forEach(c => bad.push(`silent ${c.id}`)); n += 1;
    }
    return { bad, n };
  });
  report(!d.bad.length, 'A change of subject lists every course that moves, on the right side', `${d.n} swaps ${d.bad.slice(0, 6).join('; ')}`);
  const g = await page.evaluate(() => {
    const E = Engine, bad = []; let n = 0;
    for (const s of STUDENTS.filter(x => x.state)) { AltioraState.setProfile(JSON.parse(JSON.stringify(s.state.profile))); const l = (s.state.shortlist ?? []).map(E.byId).filter(Boolean), c = l.length ? E.closer(l, []) : null; if (!c) continue; for (const x of c.list) { n += 1; const y = E.byId(x.id); if (l.includes(y)) bad.push('already saved'); if (!l.some(z => z.country === y.country)) bad.push(`${x.id} country`); if (!l.some(z => IDEAS.home(z) === IDEAS.home(y))) bad.push(`${x.id} field`); if (E.tier(E.assess(y)) === 'not') bad.push(`${x.id} subjects not met`); } }
    const groups = E.fields().flatMap(x => x.all.map(c => c.id)), options = [...document.querySelectorAll('[data-act=f-field] option')].map(o => o.value).filter(Boolean).filter(o => !E.inField(E.list, o).length);
    return { bad, n, groups: groups.length === E.list.length && new Set(groups).size === groups.length && !options.length };
  });
  report(!g.bad.length && g.n > 0, 'Nearer courses share a field and a country, and none is ruled out by subject', `${g.n} suggested ${g.bad.join(', ')}`);
  report(g.groups, 'Every course is in one group, and every field filter finds courses');
  await page.context().close();
}
{ // A trial on the shortlist says exactly what the shortlist says once those grades are saved.
  const page = await open('y12b', 'shortlist'), says = () => page.evaluate(() => [...document.querySelectorAll('.rows--list .tone')].map(x => x.textContent).join('|'));
  for (const s of ['Mathematics', 'Further Mathematics', 'Physics']) await page.tap_(`select[data-id="${s}"]`, 'A');
  const trial = await says(); await page.tap_('[data-act=use]'); report(trial === (await says()) && trial.includes('AAA'), 'Tried grades and saved grades give the same answers', trial.slice(0, 90));
  await page.context().close();
}
{ // A missed date: the dates shown are the recorded ones, and nothing says a course is closed.
  const page = await open('y13', 'plan'); await page.tap_('[data-id$="|no"]');
  const r = await page.evaluate(() => { const t = document.querySelector('.note').innerText, x = Object.values(Engine.position().life.tests).find(y => y.missedFor?.length), d = i => new Date(`${i}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); return { t, closed: t.includes(d(x.closedOn)), open: !x.closes || t.includes(d(x.closes)), ids: x.missedFor.every(c => t.includes(Engine.short(Engine.byId(c.id)))) }; });
  report(r.closed && r.open && r.ids && !/course (is|has) closed|can’t apply|too late|no longer possible/i.test(r.t), 'The missed-date note matches the recorded dates and rules nothing out');
  await page.context().close();
}
{ // Words that would claim too much, on every screen, for every student. The message bar never outlives its screen.
  const page = await open('y12b'), found = [], WORDS = /\b(courses? fits?|fits me|chances? of|probabilit|likelihood|matters most|matters least|safe choice|guaranteed|good match|strong match|undefined|NaN)\b/i;
  for (const s of await page.evaluate(() => STUDENTS.filter(x => x.state).map(x => x.id))) { await page.evaluate(i => { const x = STUDENTS.find(y => y.id === i); localStorage.setItem('bench', JSON.stringify({ id: i, today: x.today })); localStorage.setItem('altiora_state_v1', JSON.stringify(x.state)); }, s); await page.reload();
    for (const v of ['home', 'answer', 'whatif', 'courses', 'deciding', 'fields', 'shortlist', 'versus', 'plan', 'journey', 'statement', 'older', 'profile']) { const t = await page.evaluate(async h => { location.hash = h; await new Promise(k => { setTimeout(k, 40); }); return document.querySelector('main').innerText; }, v); if (WORDS.test(t)) found.push(`${s} ${v}: ${t.match(WORDS)[0]}`); } }
  report(!found.length && !page.errors.length, 'No screen claims a fit, a chance or a best subject', [...found, ...page.errors].slice(0, 6).join('; '));
  await page.evaluate(() => { location.hash = 'field-physics'; }); await page.waitForTimeout(60); await page.tap_('[data-act=keep-idea]'); const shown = await page.locator('#said').innerText(); await page.evaluate(() => { location.hash = 'courses'; }); await page.waitForTimeout(60);
  report(/Physics/.test(shown) && !(await page.locator('#said').innerText()).trim(), 'A saved message goes when the screen changes');
  await page.context().close();
}
{ // The calendar holds official and own dates only: no estimate, no retired step.
  const page = await open('y13', 'journey'), [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=calendar]').catch(() => null)]), ics = file ? fs.readFileSync(await file.path(), 'utf8') : '';
  const extra = await page.evaluate(t => { const ok = Engine.position().dates.map(d => d.title); return [...t.replace(/\r?\n /g, '').matchAll(/SUMMARY:(.*)/g)].map(m => m[1].trim().replace(/\\/g, '')).filter(x => !ok.some(y => x.includes(y) || y.includes(x))); }, ics);
  report(/BEGIN:VEVENT/.test(ics) && !extra.length, 'The calendar file holds only recorded dates', `${(ics.match(/BEGIN:VEVENT/g) ?? []).length} dates ${extra.join(', ')}`);
  await page.context().close();
}
for (const v of [2, 3, 4, 5, 6, 7, 8]) { // Old saves open, survive a tour of every screen, and export the same plan.
  const page = await open('new'), save = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8');
  await page.evaluate(s => { localStorage.setItem('altiora_state_v1', s); location.hash = 'plan'; }, save); await page.reload();
  const file = () => page.evaluate(async () => { const d = await AltioraState.exportBackup(); return JSON.stringify(d.data ?? d.keys ?? d).replace(/"exportedAt":"[^"]*"/, ''); }), was = await file();
  for (const h of ['answer', 'courses', 'deciding', 'fields', 'whatif', 'shortlist', 'versus', 'journey', 'statement', 'older', 'profile', 'plan']) await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForTimeout(100);
  report(was === (await file()) && !page.errors.length && !(await page.evaluate(() => AltioraState.loadProblem())), `Version ${v} save opens and exports unchanged`, page.errors.join('; '));
  await page.context().close();
}
{ // Saved fields have one home, shared with the live site: carried over once, never doubled, never lost, never back from the dead.
  const page = await open('new'), KEY = 'altiora_state_v1', kept = () => page.evaluate(() => { location.hash = ''; return new Promise(k => { location.hash = 'shortlist'; setTimeout(() => k([...document.querySelectorAll('section')].filter(x => x.querySelector('h2')?.textContent === 'Saved fields').flatMap(x => [...x.querySelectorAll('a')].map(y => y.getAttribute('href').slice(7)))), 80); }); });
  const inOld = f => page.evaluate(([k, code]) => { const s = JSON.parse(localStorage.getItem(k)); s.profile.candidateFields = new Function('l', code)(s.profile.candidateFields); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, f]).then(() => page.reload());
  const press = async f => { await page.evaluate(x => { location.hash = `field-${x}`; }, f); await page.waitForTimeout(80); await page.tap_('main .acts [data-act=keep-idea]'); };
  await page.evaluate(k => { localStorage.removeItem('ideas'); localStorage.setItem(k, JSON.stringify({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics'], candidateFields: ['economics', 'law'], interests: ['law', 'psychology', 'gone'] }, shortlist: [], meta: { hasOnboarded: true } })); }, KEY); await page.reload();
  report((await kept()).join() === 'economics,law,psychology', 'Fields saved on the live site appear, once each and in order', (await kept()).join());
  await press('psychology'); await page.reload(); const removed = await kept(); await press('nursing'); await page.reload();
  report(removed.join() === 'economics,law' && (await kept()).join() === 'economics,law,nursing', 'A removed field stays removed after a reload, and a new one stays saved');
  await inOld("return [...l, 'medicine', 'medicine', 'a-later-field']");
  report((await kept()).join() === 'economics,law,nursing,medicine', 'A field saved in the older version afterwards appears, without a double', (await kept()).join());
  await press('law'); const all = await page.evaluate(() => AltioraState.getProfile().candidateFields.join());
  report(all === 'economics,nursing,medicine,a-later-field', 'Removing one field keeps every other, even one this version has no page for', all);
  report(await page.evaluate(() => JSON.parse(localStorage.getItem('ideas')).kept === undefined) && !page.errors.length, 'No second copy of the list is kept', page.errors.join('; '));
  await page.context().close();
}
{ // The button a student presses really saves their plan, old records included.
  const page = await open('old', 'older'), want = await page.evaluate(() => AltioraState.exportBackup().data);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=export]')]);
  const got = file && JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  report(!!got && JSON.stringify(got.data) === JSON.stringify(want) && !page.errors.length, 'Save my plan file saves the whole plan', file ? file.suggestedFilename() : 'nothing saved');
  await page.context().close();
}
{ // The live site's saved plan on the same address is never touched.
  const page = await open('new'), real = await page.evaluate(() => { const f = document.createElement('iframe'); f.src = '/robots.txt'; document.body.append(f); return new Promise(ok => { f.onload = () => { const s = f.contentWindow.localStorage; ok(Object.keys(s)); }; }); });
  report(real.length > 0 && real.every(k => k.startsWith('altiora-proto-6a:')), 'Only prototype keys are written', real.join(', '));
  await page.context().close();
}
console.log(failed ? `${failed} failed` : 'All passed');
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
