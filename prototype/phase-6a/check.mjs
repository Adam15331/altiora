/* Phase 6A prototype: proves what the documents claim, in a real browser.
 * Run from the repo root:  CHROMIUM_PATH=/path/to/chromium node prototype/phase-6a/check.mjs */
/* global document, localStorage, location, KEEP, STUDENTS, IDEAS, Engine, AltioraState, qualificationMappings */
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd(), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] ?? 'text/plain' }); r.end(b); }); });
await new Promise(ok => { server.listen(0, ok); });
const URL_ = `http://localhost:${server.address().port}/prototype/phase-6a/`, browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let failed = 0;
// PART=1/3 runs every third block, so parts can run side by side. Without it, everything runs.
const [PART, OF] = (process.env.PART ?? '0/1').split('/').map(Number); let block = 0;
const mine = () => { block += 1; return block % OF === PART % OF; };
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

if (mine()) await Promise.all([
  journey('First visit, knows subjects: fields, then courses by subject requirement', 'new', '', ['a[href="#check"]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['Fields that use your subjects', 'Compare subjects', 'Subjects you don’t take', 'Courses to look at', 'You have the required subjects']),
  journey('The Year 10 student, start to finish: interests, a field, a course saved, then the plan', 'y10', '', ['a[href="#deciding"]', '[data-act=like][data-id=he]', '[data-act=done-picking]', '.rows a[href^="#field-"]', '[data-act=keep-idea]', 'main .row a[href^="#course-"]', '[data-act=save]', 'nav a[href="#shortlist"]', 'nav a[href="#plan"]'], ['Year 10', 'Settle your subjects', 'Sit the UCAT for Oxford']),
  journey('The Year 10 student, by subjects', 'y10', '', ['a[href="#check"]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['Fields that use your subjects', 'Courses to look at']),
  journey('First visit, knows nothing: interests, then ideas in order', 'new', '', ['a[href="#deciding"]', '[data-id=he]', '[data-act=done-picking]'], ['Medicine', 'Nursing', 'You might not have thought of', 'Browse all fields']),
  journey('Undecided and back: the saved ideas, not the homepage', 'back', '', [], ['Ideas for you', 'Saved', 'Artificial intelligence']),
  journey('Changing subjects: drop Further Maths', 'y12', 'answer', ['[data-act=try]', '[data-act=drop][data-id="Further Mathematics"]'], ['What changes if you drop Further Mathematics?', 'Your saved courses', 'Requires Further Mathematics if your school offers it', 'No change for LSE Economics and Imperial', 'You’d be missing a required subject for 4 courses', 'You might be missing a subject for 19 courses', 'such as Cambridge Mathematics', 'Altiora covers 327 courses', 'Ask your school']),
  journey('Trying grades from the shortlist: open it, then three taps', 'y12b', 'shortlist', ['.tryout summary', ['select[data-id=Mathematics]', 'A*'], ['select[data-id="Further Mathematics"]', 'A*'], ['select[data-id=Physics]', 'A*']], ['With A*A*A*', 'Before: higher than BBB', 'Your predicted grades are still BBB']),
  journey('Ambitious shortlist: the plan leads to nearer courses, the same subject apart from other branches', 'y12b', '', ['[data-act=closer]'], ['Closer to BBB', 'Keep the courses you want most', 'We found no engineering course on Altiora in the UK where you meet the subjects and grades', 'You meet the grades for these', 'Asks for BBB, which you meet', 'General engineering, Hong Kong', 'doesn’t guarantee an offer', 'Other branches of engineering', 'Birmingham', 'General engineering at other universities', 'Warwick']),
  journey('Back after a missed test date: what passed, what is open', 'y13', '', ['[data-id$="|no"]'], ['Ask Cambridge about the ESAT', 'Registration closed on 28 September 2026', 'Ask whether you still have an option', '21 December', 'ESAT registration closes for Imperial', 'Sit the ESAT for Imperial']),
  journey('Every saved course asks for more: the week says so', 'y12b', '', [], ['Every course you’ve saved asks for more than BBB', 'Keep the ones you want most', 'June to September', 'Decide which courses to apply for']),
  journey('An empty plan starts the student off', 'y10', 'plan', [], ['What could you study?', 'Explore my interests', 'Check my subjects']),
  journey('A saved field with no course yet leads back to it', 'back', 'plan', [], ['Where could you study', 'Save a course you like']),
  journey('I know what I want: search, open, save, see it', 'y12b', 'courses', [['#q', 'mechanical'], '#found a[href="#field-mechanical"]', '[data-act=save]', 'nav a[href="#shortlist"]'], ['Mechanical Engineering', 'Cambridge Engineering']),
  journey('A regulated field with no courses here offers no substitute degree', 'y12b', 'field-dentistry', [], ['Altiora hasn’t checked any dentistry courses yet', 'Discover Uni', 'A related degree on its own isn’t enough', 'Usually after a first degree']),
  journey('A course link, with no profile, then back to that course', 'new', 'course-uk-economics-lse', ['[data-act=against]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', 'a[href="#answer"]'], ['LSE Economics']),
]);

if (mine()) { // Trying something never writes to the profile, and saving it can be undone.
  const page = await open('y12b', 'shortlist'), grades = () => page.evaluate(() => JSON.stringify(AltioraState.getProfile().predictedGrades)), was = await grades();
  await page.tap_('.tryout summary'); await page.tap_('select[data-id=Physics]', 'A');
  const during = await grades(); await page.tap_('[data-act=use]'); const after = await grades(); await page.tap_('[data-act=undo]');
  report(was === during && after !== was && (await grades()) === was, 'A trial leaves the profile alone, Save writes it, Undo restores it');
  await page.context().close();
}
if (mine()) { // Every kind of step is accounted for, and a retired one never reaches the plan: every student, every fortnight for two years.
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
if (mine()) { // Every field page, with and without a profile: somewhere to go next, and background never shown as a requirement.
  for (const who of ['new', 'y12b']) {
    const page = await open(who, 'deciding'), r = await page.evaluate(async () => {
      const bad = [], ids = IDEAS.list.map(i => i.id); let words = 0;
      for (const id of ids) {
        location.hash = `field-${id}`; await new Promise(ok => { setTimeout(ok, 15); });
        const m = document.querySelector('main'), t = m.innerText, out = m.querySelectorAll('a[target=_blank]').length, near = m.querySelectorAll('a[href^="#field-"]').length;
        if (m.querySelector('h1').textContent !== IDEAS.byId(id).name || !out || near < 1 || !t.includes('Good preparation, not entry requirements') || !IDEAS.byId(id).study || /undefined|NaN|\bnull\b|\b0 courses/.test(t)) bad.push(id);
        words += t.split(/\s+/).length;
      }
      return { bad, words: Math.round(words / ids.length), n: ids.length };
    });
    report(!r.bad.length && !page.errors.length, `Every field page leads somewhere (${who === 'new' ? 'no profile' : 'with subjects'})`, `${r.n} pages, ${r.words} words on average ${r.bad.join(', ')}${page.errors.join('; ')}`);
    await page.context().close();
  }
}
if (mine()) { // Do the summaries say what the records say? For A-levels, required maths and sciences are also read straight from the raw records.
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
    for (const s of STUDENTS.filter(x => x.state)) { AltioraState.setProfile(JSON.parse(JSON.stringify(s.state.profile))); const l = (s.state.shortlist ?? []).map(E.byId).filter(Boolean), c = l.length ? E.closer(l, []) : null; if (!c) continue; for (const x of [...c.same, ...c.related]) { n += 1; const y = E.byId(x.id); if (l.includes(y)) bad.push('already saved'); if (!l.some(z => z.country === y.country)) bad.push(`${x.id} country`); const h = l.map(z => IDEAS.byId(IDEAS.home(z))), i = IDEAS.byId(IDEAS.home(y)), own = h.some(z => z.id === i.id), kin = h.some(z => (z.area === 'engineering' ? i.area === 'engineering' : z.near.includes(i.id) || i.near.includes(z.id) || z.parent === i.id || i.parent === z.id)); if (c.same.includes(x) !== own || (!own && !kin)) bad.push(`${x.id} field`); if (E.A.standing(E.assess(y)).kind === 'missing') bad.push(`${x.id} missing`); if (x.assessment.grades.state === 'below' && x.assessment.grades.short.steps >= Math.max(...l.map(z => E.assess(z).grades.short?.steps ?? 0))) bad.push(`${x.id} no nearer`); if (E.tier(E.assess(y)) === 'not') bad.push(`${x.id} subjects not met`); } }
    const groups = E.fields().flatMap(x => x.all.map(c => c.id)), options = [...document.querySelectorAll('[data-act=f-field] option')].map(o => o.value).filter(Boolean).filter(o => !E.inField(E.list, o).length);
    return { bad, n, groups: groups.length === E.list.length && new Set(groups).size === groups.length && !options.length };
  });
  report(!g.bad.length && g.n > 0, 'Nearer courses really are nearer, share a country, keep the same subject apart from related ones, and none is ruled out by subject', `${g.n} suggested ${g.bad.join(', ')}`);
  report(g.groups, 'Every course is in one group, and every field filter finds courses');
  await page.context().close();
}
if (mine()) { // A trial on the shortlist says exactly what the shortlist says once those grades are saved.
  const page = await open('y12b', 'shortlist'); await page.tap_('.tryout summary'); const says = () => page.evaluate(() => [...document.querySelectorAll('.rows--list .tone')].map(x => x.textContent).join('|'));
  for (const s of ['Mathematics', 'Further Mathematics', 'Physics']) await page.tap_(`select[data-id="${s}"]`, 'A');
  const trial = await says(); await page.tap_('[data-act=use]'); report(trial === (await says()) && /which is higher/.test(trial) && (await page.text()).includes('You’re predicted AAA'), 'Tried grades and saved grades give the same answers', trial.slice(0, 90));
  await page.context().close();
}
if (mine()) { // A missed date: the dates shown are the recorded ones, and nothing says a course is closed.
  const page = await open('y13', 'plan'); await page.tap_('[data-id$="|no"]');
  const r = await page.evaluate(() => { const t = [...document.querySelectorAll('main .row')].find(y => /^Ask .+ about the /.test(y.innerText)).innerText, all = document.querySelector('main').innerText, x = Object.values(Engine.position().life.tests).find(y => y.missedFor?.length), d = i => new Date(`${i}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); return { t, closed: t.includes(d(x.closedOn)), open: !x.closes || all.includes(d(x.closes).replace(/ \d{4}$/, '')), ids: x.missedFor.every(c => t.includes(Engine.uni(Engine.byId(c.id)))) && !x.open.some(c => t.includes(Engine.uni(Engine.byId(c.id)))) }; });
  report(r.closed && r.open && r.ids && !/course (is|has) closed|can’t apply|too late|no longer possible/i.test(r.t), 'The missed-date note matches the recorded dates and rules nothing out');
  await page.context().close();
}
if (mine()) { // Words that would claim too much, on every screen, for every student. The message bar never outlives its screen.
  const page = await open('y12b'), found = [], WORDS = /\b(courses? fits?|fits me|chances? of|probabilit|likelihood|idea [ab]\b|looks? right|only here|more advanced|subject rule|look met|fully checked|matching|checked here|entry\b(?! requirement)|matters most|matters least|safe choice|guaranteed|good match|strong match|undefined|NaN)\b/i;
  for (const s of await page.evaluate(() => STUDENTS.filter(x => x.state).map(x => x.id))) { await page.evaluate(i => { const x = STUDENTS.find(y => y.id === i); localStorage.setItem('bench', JSON.stringify({ id: i, today: x.today })); localStorage.setItem('altiora_state_v1', JSON.stringify(x.state)); }, s); await page.reload();
    for (const v of ['home', 'answer', 'whatif', 'courses', 'deciding', 'fields', 'shortlist', 'versus', 'plan', 'statement', 'older', 'profile']) { const t = await page.evaluate(async h => { location.hash = h; await new Promise(k => { setTimeout(k, 40); }); return document.querySelector('main').textContent; }, v); if (WORDS.test(t)) found.push(`${s} ${v}: ${t.match(WORDS)[0]}`); } }
  report(!found.length && !page.errors.length, 'No screen claims a fit, a chance or a best subject', [...found, ...page.errors].slice(0, 6).join('; '));
  await page.evaluate(() => { location.hash = 'field-physics'; }); await page.waitForTimeout(60); await page.tap_('[data-act=keep-idea]'); const shown = await page.locator('#said').innerText(); await page.evaluate(() => { location.hash = 'courses'; }); await page.waitForTimeout(60);
  report(/Physics/.test(shown) && !(await page.locator('#said').innerText()).trim(), 'A saved message goes when the screen changes');
  await page.context().close();
}
if (mine()) { // The calendar holds official and own dates only: no estimate, no retired step.
  const page = await open('y13', 'journey'), [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=calendar]').catch(() => null)]), ics = file ? fs.readFileSync(await file.path(), 'utf8') : '';
  // Each event has the day of a recorded date, and its title or, for a test, that test's name.
  const extra = await page.evaluate(t => { const ok = Engine.position().dates; return t.replace(/\r?\n /g, '').split('BEGIN:VEVENT').slice(1).map(e => [/DTSTART[^:]*:(\d{8})/.exec(e)[1], /SUMMARY:(.*)/.exec(e)[1].trim().replace(/\\/g, '')]).filter(([on, x]) => !ok.some(d => d.date.replace(/-/g, '') === on && (x.includes(d.title) || (/^test/.test(d.kind) && x.includes(d.title.split(/\W/)[0]))))).map(x => x.join(' ')); }, ics);
  report(/BEGIN:VEVENT/.test(ics) && !extra.length, 'The calendar file holds only recorded dates', `${(ics.match(/BEGIN:VEVENT/g) ?? []).length} dates ${extra.join(', ')}`);
  await page.context().close();
}
if (mine()) { // The words match the assessment, on every course page: confirmed, unconfirmed, not compared and not met never swap places.
  const SETS = [['UK_A_Level', ['Biology', 'Psychology', 'Mathematics']], ['UK_A_Level', ['History', 'English Literature', 'Economics']], ['IB', ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry HL', 'Economics SL', 'English A: Literature SL', 'Spanish B SL']], ['HK_DSE', ['Mathematics Compulsory Part', 'Physics', 'Chemistry']], ['US_AP', ['AP Calculus BC', 'AP Chemistry', 'AP Biology']], ['SG_A_Level', ['H2 Mathematics', 'H2 Physics', 'H2 Economics']], [null, []]];
  const all = await Promise.all(SETS.map(async ([sys, subjects]) => {
    const page = await open('y12b', 'shortlist'), bad = await page.evaluate(async ([q, l]) => {
      AltioraState.setProfile({ qualificationSystem: q, subjects: l, predictedGrades: null }); const E = Engine, out = [];
      for (const c of E.list) {
        location.hash = `course-${c.id}`; await new Promise(k => { setTimeout(k, 12); });
        const m = document.querySelector('main'), t = m.textContent, box = [...m.querySelectorAll('dl.facts > div')], cell = k => box.find(x => x.querySelector('dt').textContent === k)?.querySelector('dd'), line = cell('Subjects')?.firstChild?.textContent ?? '';
        if (/undefined|NaN|\bnull\b|Not used in|matching yet|see the note/.test(t)) out.push(`${c.id} system words`);
        const items = E.records(c).find(r => r.category === 'admissionsTests')?.entry?.items?.length; if (items && !cell('Admissions test') && !/^No admissions test/.test(E.records(c).find(r => r.category === 'admissionsTests').entry.items[0])) out.push(`${c.id} test left out`);
        if (!l.length) continue;
        const a = E.assess(c), tier = E.tier(a), says = { met: /^(You have the required subjects|No required subjects)$/, looks: /^(You meet the subject requirements we’ve checked|You take the subjects it names|We found no required subjects|We haven’t confirmed whether it requires any subjects)\.?$/, not: /^You’d need / }, w = E.A.standing(a).why;
        for (const [k, re] of Object.entries(says)) if (re.test(line) !== (tier === k)) out.push(`${c.id} ${tier}: ${line}`);
        if (w === 'maybe' && !/^You may need /.test(line)) out.push(`${c.id} maybe: ${line}`);
        if (['unread', 'unknown'].includes(w) && !/^(Not compared with your subjects|See what it says|Subject requirements not checked yet)/.test(line)) out.push(`${c.id} ${w}: ${line}`);
        // “We’ve checked” only where the page for the student's own qualification was read and their subjects met it.
        const row = k => !['unverified', undefined].includes(E.records(c).find(r => r.category === k)?.entry?.status), own = row({ UK_A_Level: 'aLevel', IB: 'ib' }[q] ?? 'otherQualifications');
        if (/we’ve checked\.?$/.test(line) && !(a.subjects.state === 'met' && own && /Other requirements may apply\./.test(cell('Subjects').textContent))) out.push(`${c.id} claims a check`);
        if (a.subjects.state === 'level' && !(/confirm which .+ it accepts$/.test(line) && /Ask the university: “Does .+\?”/.test(cell('Subjects').textContent))) out.push(`${c.id} level: ${cell('Subjects').textContent}`);
        const long = E.records(c).find(r => r.category === 'subjectPrerequisites')?.entry, full = cell('What it asks for');
        if (w === 'unread' && long?.note) {
          const lead = full?.firstChild?.textContent ?? '', core = long.note.replace(/^Official( \([^)]*\))?: /, '').slice(1);
          if (lead.length > 125 || !full.querySelector('details') || !full.textContent.includes(core) || full.querySelector('details a')?.href !== long.sources[0].url) out.push(`${c.id} guidance: ${lead}`);
          if (/^Requires/.test(lead) && !/requir|minimum|must/i.test(long.note)) out.push(`${c.id} lead overstates`);
        }
        if (tier !== 'not' && cell('Subjects').querySelector('.tone--stop')) out.push(`${c.id} red but unconfirmed`);
      }
      return out;
    }, [sys, subjects]);
    bad.push(...page.errors); await page.context().close(); return bad.map(x => `${sys} ${x}`);
  }));
  report(!all.flat().length, 'Every course page says what its assessment says, for every qualification', `${SETS.length} students ${all.flat().slice(0, 8).join('; ')}`);
}
if (mine()) { // Compare subjects: a confirmed change is confirmed, a possible one is not mixed in, and the question names the subjects.
  const swaps = [['y12b', ['Further Mathematics'], ['Chemistry'], 'What changes if you take Chemistry instead of Further Mathematics?'], ['y12b', ['Physics'], [], 'What changes if you drop Physics?'], ['y11', [], ['Chemistry'], 'What changes if you add Chemistry?'], ['y12b', ['Further Mathematics', 'Physics'], ['Economics', 'History'], 'What changes between these two combinations?']];
  const all = await Promise.all(swaps.map(async ([who, out, inn, want]) => {
    const page = await open(who, 'shortlist'); await page.evaluate(() => { location.hash = 'whatif'; }); await page.waitForTimeout(60);
    for (const x of out) await page.tap_(`[data-act=drop][data-id="${x}"]`); for (const x of inn) await page.tap_('[data-act=add]', x);
    const bad = await page.evaluate(([o, i, q]) => {
      const E = Engine, me = AltioraState.getProfile(), then = { ...me, subjects: [...me.subjects.filter(s => !o.includes(s)), ...i] }, a = E.assessor(me), b = E.assessor(then), bad2 = [], m = document.querySelector('main');
      const of = l => [...l].map(y => E.byId(y.getAttribute('href').slice(8))), lists = [...m.querySelectorAll('.result details')].map(x => [x.querySelector('summary').textContent, of(x.querySelectorAll('a')), x.open]), saved = of(m.querySelectorAll('.pairs a'));
      if (m.querySelector('h1').textContent !== q) bad2.push(m.querySelector('h1').textContent);
      const maybe = lists.filter(x => /might/.test(x[0])), sure = lists.filter(x => !maybe.includes(x));
      for (const [t, l] of sure) for (const c of l) if (/missing/.test(t) ? E.tier(b(c)) !== 'not' : /d have the required/.test(t) ? E.tier(b(c)) !== 'met' : false) bad2.push(`${t} ${c.id}`);
      for (const [t, l] of maybe) for (const c of l) if (['met', 'not'].includes(E.tier(b(c)))) bad2.push(`${t} ${c.id}`);
      const both = [...saved, ...lists.flatMap(x => x[1])].map(c => c.id); if (new Set(both).size !== both.length) bad2.push('a course is listed twice');
      if (!both.length) bad2.push('nothing listed');
      const lead = m.querySelector('.lead')?.textContent ?? ''; if (lead) bad2.push(`lead: ${lead}`); for (const [t, l, open2] of lists) if (open2 || !t.includes(` ${l.length} course${l.length === 1 ? '' : 's'}`) || !l.some(c => t.includes(E.short(c)))) bad2.push(`the closed heading doesn’t give the number and an example: ${t}`); if (!/Altiora covers \d+ courses/.test(m.innerText)) bad2.push('coverage not stated'); if (m.querySelector('.result').firstElementChild?.matches('details, .fine')) bad2.push('no consequence first'); if (m.querySelector('.trial [data-act=grade], .trial [data-act=points]')) bad2.push('asks for grades');
      const kind = f => c => ({ met: 'yes', looks: 'yes' }[E.tier(f(c))] ?? E.tier(f(c))); E.list.filter(c => kind(a)(c) !== kind(b)(c) && !both.includes(c.id)).forEach(c => bad2.push(`silent ${c.id}`));
      return bad2;
    }, [out, inn, want]);
    bad.push(...page.errors); await page.context().close(); return bad;
  }));
  report(!all.flat().length, 'Compare subjects names the subjects and keeps confirmed changes apart from possible ones', `${swaps.length} changes ${all.flat().slice(0, 6).join('; ')}`);
}
if (mine()) { // Moving about: Back names the screen before and returns to it, the menu shows the part the student came from, and a week is quiet only when nothing is left to do.
  const bad = [], page = await open('y12b', 'answer'), is = (what, ok) => { if (!ok) bad.push(what); }, at = () => page.evaluate(() => [location.hash.slice(1), document.querySelector('#bar nav [aria-current]')?.textContent, document.querySelector('.backto')?.textContent ?? ''].join('|'));
  const press = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(120); };
  await press('main a[href^="#field-"]'); is(`field from subjects ${await at()}`, /^field-.*\|Explore\|Back to subjects$/.test(await at()));
  await press('main .row a[href^="#course-"]'); is(`course from a field ${await at()}`, /^course-.*\|Explore\|Back to .+/.test(await at()));
  await press('.backto a'); await press('.backto a'); is(`back twice ${await at()}`, (await at()) === 'answer|Explore|');
  await press('nav a[href="#shortlist"]'); await press('main .row a[href^="#course-"]'); is(`course from the shortlist ${await at()}`, /\|My shortlist\|Back to my shortlist$/.test(await at()));
  await press('nav a[href="#plan"]'); const week = () => page.evaluate(() => { location.hash = 'profile'; return new Promise(k => { setTimeout(() => { location.hash = 'plan'; setTimeout(() => k(document.querySelector('main').innerText), 60); }, 60); }); });
  is('a plan with a next step is not quiet', !/Nothing to do/.test(await week()));
  await page.evaluate(() => AltioraState.addToShortlist('uk-engineering-birmingham')); is('with the nearest course here saved, only a course that matches is offered', /You meet the grades for Hong Kong Polytechnic Engineering/.test(await week()) && !/closer to your grades/.test(await week()));
  await page.evaluate(() => AltioraState.addToShortlist('hk-engineering-polyu')); is('with a match saved, it stops', !/asks for more than|You meet the grades for/.test(await week()));
  await page.evaluate(() => AltioraState.setProfile({ predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' } })); is('a quiet week is said when grades are met', /Nothing to do this week/.test(await week()) && !/asks for more/.test(await week()));
  bad.push(...page.errors); await page.context().close(); report(!bad.length, 'Back, the menu and a quiet week tell the truth', bad.join('; '));
}
if (mine()) { // Numbers of courses are not advice: none on the screens where a student decides.
  const bad = []; for (const w of ['y11', 'y12b', 'y13']) { const page = await open(w, 'answer'); for (const v of ['answer', 'whatif', 'field-mechanical', 'field-psychology', 'shortlist', 'deciding']) { const t = await page.evaluate(h => { location.hash = h; return new Promise(k => { setTimeout(() => k(document.querySelector('main').innerText), 60); }); }, v); if (/\d+ (met|to check|not met|not compared|courses?)\b/.test(t)) bad.push(`${w} ${v}: ${t.match(/\d+ (met|to check|not met|not compared|courses?)\b/)[0]}`); } await page.context().close(); }
  report(!bad.length, 'No screen where a student decides leads with a count of courses', bad.join('; '));
}
if (mine()) { // Further Mathematics is never left without Mathematics: in the picker, when dropping, when putting back and when adding.
  const bad = [], page = await open('y12b', 'shortlist'), title = () => page.evaluate(() => document.querySelector('main h1').textContent), text = () => page.evaluate(() => document.querySelector('main').innerText), is = (what, ok) => { if (!ok) bad.push(what); };
  const own = () => page.evaluate(() => AltioraState.getProfile().subjects.join()), was = await own(), tap = (act, id) => page.tap_(`[data-act=${act}][data-id="${id}"]`);
  await page.evaluate(() => { location.hash = 'whatif'; }); await page.waitForTimeout(60); await tap('drop', 'Mathematics');
  is('dropping Mathematics', await title() === 'What changes if you drop Mathematics and Further Mathematics?'); is('saved courses change', !/No change for[^.]*(Cambridge|Imperial)/.test(await text()));
  await tap('keep', 'Further Mathematics'); is('putting both back is no change', await title() === 'Which subjects are you deciding between?');
  await tap('drop', 'Mathematics'); await tap('keep', 'Mathematics'); is('Mathematics can come back alone', await title() === 'What changes if you drop Further Mathematics?'); is('nothing is saved', await own() === was);
  bad.push(...page.errors); await page.context().close();
  const add = await open('y11', 'whatif'); await add.tap_('[data-act=drop][data-id="Mathematics"]'); await add.tap_('[data-act=add]', 'Further Mathematics'); is('adding brings Mathematics', await add.evaluate(() => document.querySelector('main h1').textContent) === 'What changes if you add Further Mathematics?'); bad.push(...add.errors); await add.context().close();
  for (const [sys, more, base] of [['UK_A_Level', 'Further Mathematics', 'Mathematics'], ['SG_A_Level', 'H2 Further Mathematics', 'H2 Mathematics']]) {
    const p = await open('new', 'check'), list = () => p.evaluate(() => AltioraState.getProfile().subjects.join()); await p.tap_(`[data-id=${sys}]`); if (!(await p.locator(`[data-id="${more}"]`).count())) await p.tap_('[data-act=more-subjects]');
    await p.tap_(`[data-id="${more}"]`); is(`${more} brings ${base}`, await list() === `${base},${more}` && (await p.locator('.dock').innerText()).includes(`${base} added too`)); await p.tap_(`[data-id="${base}"]`); is(`${base} takes ${more} with it`, await list() === '');
    await p.tap_(`[data-id="${base}"]`); is(`${base} alone`, await list() === base); bad.push(...p.errors); await p.context().close();
  }
  report(!bad.length, 'Further Mathematics is never left without Mathematics', bad.join('; '));
}
if (mine()) for (const v of [2, 3, 4, 5, 6, 7, 8]) { // Old saves open, survive a tour of every screen, and export the same plan.
  const page = await open('new'), save = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8');
  await page.evaluate(s => { localStorage.setItem('altiora_state_v1', s); location.hash = 'plan'; }, save); await page.reload();
  const file = () => page.evaluate(async () => { const d = await AltioraState.exportBackup(); return JSON.stringify(d.data ?? d.keys ?? d).replace(/"exportedAt":"[^"]*"/, ''); }), was = await file();
  for (const h of ['answer', 'courses', 'deciding', 'fields', 'whatif', 'shortlist', 'versus', 'plan', 'journey', 'statement', 'older', 'profile', 'plan']) await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForTimeout(100);
  report(was === (await file()) && !page.errors.length && !(await page.evaluate(() => AltioraState.loadProblem())), `Version ${v} save opens and exports unchanged`, page.errors.join('; '));
  await page.context().close();
}
if (mine()) { // Saved fields have one home, shared with the live site: carried over once, never doubled, never lost, never back from the dead.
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
if (mine()) { // The button a student presses really saves their plan, old records included.
  const page = await open('old', 'older'), want = await page.evaluate(() => AltioraState.exportBackup().data);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=export]')]);
  const got = file && JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  const inner = d => { const x = JSON.parse(d.altiora_state_v1); delete x.profile.likes; return JSON.stringify({ ...d, altiora_state_v1: x }); }, text = got?.data.altiora_state_v1 ?? '';   // the interests are the one addition
  report(!!got && inner(got.data) === inner(want) && Array.isArray(JSON.parse(text).profile.likes) && got.checksum.value === crypto.createHash('sha256').update(text).digest('hex') && !page.errors.length, 'Download my plan saves the whole plan', file ? file.suggestedFilename() : 'nothing saved');
  await page.context().close();
}
if (mine()) { // One plan page: what to do now, then every date in order. An old link to the full journey opens it.
  const bad = [];
  for (const w of ['y12b', 'y13', 'y13f', 'old', 'back']) {
    const page = await open(w, 'plan'), r = await page.evaluate(() => {
      const m = document.querySelector('main'), at = s => (m.querySelector(s) ? [...m.querySelectorAll('*')].indexOf(m.querySelector(s)) : null), P = Engine.position(), days = [...m.querySelectorAll('.year li')].length;
      const soon = Engine.week(P).dates.filter(d => ![...m.querySelectorAll('.year li')].some(x => x.innerText.includes(d.title) || (/^test/.test(d.kind) && x.innerText.includes(d.title.split(/\W/)[0]) && (d.kind === 'test' ? /\bsit\b/i : /registration closes|Register for/).test(x.innerText)))).map(d => d.title);
      return { view: document.body.dataset.view, tabs: m.querySelectorAll('.tabs').length, days, soon, first: [at('.focus'), at('.rows'), at('section h1')].filter(x => x != null).every(x => x < at('.year')) };
    });
    if (r.view !== 'plan' || r.tabs || !r.days || r.soon.length || !r.first) bad.push(`${w} ${JSON.stringify(r)}`);
    bad.push(...page.errors); await page.context().close();
  }
  const cal = await open('y13', 'plan'); await cal.tap_('[data-id$="|no"]'); const [ics] = await Promise.all([cal.waitForEvent('download'), cal.tap_('[data-act=calendar]')]), days = fs.readFileSync(await ics.path(), 'utf8').match(/^DTSTART.*/gm).map(x => x.trim().slice(-8)).join();
  if (days !== '20261015,20261207,20261221,20270104,20270113') bad.push(`calendar after a missed test date: ${days}`); await cal.context().close();
  const page = await open('y13', 'journey'); if ((await page.evaluate(() => document.body.dataset.view)) !== 'plan') bad.push('old link'); await page.context().close();
  report(!bad.length, 'My plan is one page, with what to do now above the dates', bad.join('; '));
}
if (mine()) { // A course page never shows a date that belongs only to another course, whatever the student said about the test and whether or not the course is saved.
  const bad = [], says = ['', 'no', 'yes', 'drop'];
  await Promise.all(says.map(async v => {
    const page = await open('y13', 'plan'); if (v) await page.tap_(`[data-id$="|${v}"]`);
    bad.push(...await page.evaluate(async v2 => {
      const E = Engine, out = [], text = i => new Date(`${i}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      const all = E.list.filter(c => E.records(c).find(r => r.category === 'admissionsTests')?.entry?.codes?.length || E.saved().includes(c));
      for (const c of all) {
        location.hash = `course-${c.id}`; await new Promise(k => { setTimeout(k, 12); });
        const seen = [...document.querySelector('dl.facts').innerText.matchAll(/\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) \d{4}/g)].map(x => x[0]);
        const P = E.position([c]), mine = new Set([...P.deadlines.records, ...(P.deadlines.testDates ?? [])].filter(d => !d.targets?.length || d.targets.some(t => t.id === c.id)).flatMap(d => [d.date, d.endDate]).filter(Boolean).map(text));
        seen.filter(d => !mine.has(d)).forEach(d => out.push(`${v2 || 'not said'} ${c.id}: ${d}`));
      }
      location.hash = 'course-uk-engineering-cambridge'; await new Promise(k => { setTimeout(k, 30); });
      if (/21 December|January/.test(document.querySelector('dl.facts').innerText)) out.push(`${v2} Cambridge shows another course’s date`);
      return out;
    }, v), ...page.errors);
    await page.context().close();
  }));
  report(!bad.length, 'A course page shows only its own dates', bad.slice(0, 6).join('; '));
}
if (mine()) { // What a student adds, they can take away, and get back.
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
}
if (mine()) { // Every admissions test date names its courses, on the plan and in the calendar, and never one whose own date has gone.
  const bad = [], SETS = [['ESAT', ['uk-engineering-cambridge', 'uk-electrical-imperial'], 'Cambridge', 'Imperial'], ['TARA', ['uk-ppe-oxford', 'uk-cs-ucl'], 'Oxford', 'University College London'], ['LNAT', ['uk-law-oxford', 'uk-law-lse'], 'Oxford', 'LSE'], ['TMUA', ['uk-maths-cambridge', 'uk-maths-durham'], 'Cambridge', 'Durham (optional)'], ['UCAT', ['uk-medicine-oxford', 'uk-medicine-imperial'], 'Oxford and Imperial', ''], ['STEP', ['uk-maths-cambridge'], 'Cambridge', '']];
  await Promise.all(SETS.map(async ([test, list, early, late]) => {
    const page = await open('y13', 'shortlist');
    await page.evaluate(l => { AltioraState.getShortlist().forEach(c => AltioraState.removeFromShortlist(c)); l.forEach(c => AltioraState.addToShortlist(c)); Engine.today = '2026-09-05'; location.hash = 'plan'; }, list); await page.waitForTimeout(150);
    const [f] = await Promise.all([page.waitForEvent('download'), page.tap_('[data-act=calendar]')]), about = l => l.filter(x => new RegExp(`\\b${test}\\b`).test(x)), ics = about(fs.readFileSync(await f.path(), 'utf8').replace(/\r?\n /g, '').match(/^SUMMARY.*/gm).map(x => x.replace(/\\/g, ''))), plan = about((await page.text()).split('\n'));
    for (const [where, l] of [['plan', plan], ['calendar', ics]]) { if (l.length < 2 || l.some(x => !/ for /.test(x)) || !l.some(x => x.includes(`for ${early}`)) || (late && !l.some(x => x.includes(`for ${late}`))) || l.some(x => late && x.includes(early) && x.includes(late))) bad.push(`${test} ${where}: ${l.join(' | ')}`); }
    bad.push(...page.errors); await page.context().close();
  }));
  const page = await open('y13', 'plan'); await page.tap_('[data-id$="|no"]'); const l = (await page.text()).split('\n').filter(x => /ESAT/.test(x) && / for /.test(x)); if (l.length !== 2 || l.some(x => /Cambridge/.test(x))) bad.push(`missed: ${l.join(' | ')}`); await page.context().close();
  report(!bad.length, 'Every admissions test date names its courses, and a missed one is not offered a later date', bad.join('; '));
}
if (mine()) { // The shortlist puts courses that match first, says so plainly when there are none, and claims nothing it hasn't compared.
  const page = await open('y12b', 'shortlist'), d = await page.evaluate(() => {
    const E = Engine, bad = []; let n = 0, none = 0;
    for (const g of [['B', 'B', 'B'], ['A', 'A', 'B'], ['A', 'A', 'A'], ['A*', 'A', 'A'], ['C', 'C', 'C']]) for (const l of [['Mathematics', 'Further Mathematics', 'Physics'], ['Biology', 'Chemistry', 'Mathematics'], ['History', 'English Literature', 'Economics']]) {
      AltioraState.setProfile({ qualificationSystem: 'UK_A_Level', subjects: l, predictedGrades: Object.fromEntries(l.map((x, i) => [x, g[i]])) });
      for (const ids of [['uk-engineering-cambridge', 'uk-electrical-imperial'], ['uk-economics-lse'], ['uk-medicine-oxford', 'uk-law-oxford'], ['uk-engineering-cambridge', 'uk-economics-lse']]) {
        const saved = ids.map(E.byId), c = E.closer(saved, []); if (!c) continue; n += 1;
        for (const x of c.match) { const a = E.assess(E.byId(x.id)); if (a.grades.state !== 'meets' || E.tier(a) === 'not' || ids.includes(x.id)) bad.push(`${x.id} is no match`); if (!c.where.includes(E.byId(x.id).country) && !c.none.length) bad.push(`${x.id} abroad, unexplained`); }
        for (const x of [...c.same, ...c.related]) if (E.assess(E.byId(x.id)).grades.state === 'meets') bad.push(`${x.id} match listed as higher`);
        for (const k of c.none) { none += 1; const hit = E.list.find(y => !ids.includes(y.id) && c.where.includes(y.country) && (k === 'engineering' ? IDEAS.byId(IDEAS.home(y)).area === 'engineering' : IDEAS.home(y) === k) && E.assess(y).grades.state === 'meets' && E.assess(y).subjects.state !== 'missing'); if (hit) bad.push(`says none, but ${hit.id}`); }
      }
    }
    return { bad, n, none };
  });
  report(!d.bad.length && d.none > 0, 'Courses that match the predicted grades come first, and “We found no” is true', `${d.n} shortlists, ${d.none} with none ${[...new Set(d.bad)].slice(0, 6).join('; ')}`);
  await page.context().close();
}
if (mine()) { // Interests travel in the plan file. A file without them leaves this device's alone, and the live site's own reader accepts the new file.
  const bad = [], is = (t, ok) => { if (!ok) bad.push(t); }, likes = p => p.evaluate(() => JSON.parse(localStorage.getItem('ideas') ?? '{}').liked ?? []), put = async (p, buffer) => { await p.setInputFiles('#planFile', { name: 'plan.json', mimeType: 'application/json', buffer }); await p.waitForTimeout(200); };
  const from = await open('back', 'profile'), had = await likes(from), whole = p => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('altiora_state_v1')); delete s.meta; delete s.profile.likes; return JSON.stringify(s); }), was = await whole(from);
  const [f] = await Promise.all([from.waitForEvent('download'), from.tap_('[data-act=export]')]), file = fs.readFileSync(await f.path()), older = Buffer.from(await from.evaluate(() => JSON.stringify(AltioraState.exportBackup()))); await from.context().close();
  is('the sample has interests', had.length > 0); is('version unchanged', JSON.parse(file).schemaVersion === JSON.parse(older).schemaVersion);
  const to = await open('new', 'profile'); await put(to, file); is('interests restored', JSON.stringify(await likes(to)) === JSON.stringify(had)); is('everything else restored', await whole(to) === was);
  await to.reload(); is('still there after a reload', JSON.stringify(await likes(to)) === JSON.stringify(had) && await whole(to) === was);
  const [again] = await Promise.all([to.waitForEvent('download'), to.evaluate(() => { location.hash = 'profile'; }).then(() => to.tap_('[data-act=export]'))]); is('a second copy holds the same interests', JSON.stringify(JSON.parse(JSON.parse(fs.readFileSync(await again.path(), 'utf8')).data.altiora_state_v1).profile.likes) === JSON.stringify(had)); bad.push(...to.errors); await to.context().close();
  const kept = await open('back', 'profile'); kept.on('dialog', x => x.accept()); await put(kept, older); is('a file without interests leaves them', JSON.stringify(await likes(kept)) === JSON.stringify(had)); await kept.context().close();
  report(!bad.length, 'Interests travel in the plan file, and older files still open', bad.join('; '));
}
if (mine()) { // A downloaded plan opens again, on another device, from an older version too. A wrong file changes nothing.
  const bad = [], is = (what, ok) => { if (!ok) bad.push(what); }, data = p => p.evaluate(() => JSON.stringify(AltioraState.exportBackup().data).replace(/,?\\"likes\\":\[[^\]]*\]/, '').replace(/\\"(first|last|prev)Visit\\":(\\"[^"]*\\"|null),?/g, ''));
  const from = await open('old', 'profile'), [file] = await Promise.all([from.waitForEvent('download'), from.tap_('[data-act=export]')]), at = { name: 'plan.json', mimeType: 'application/json', buffer: fs.readFileSync(await file.path()) }, want = await data(from); await from.context().close();
  const to = await open('new', 'profile'); await to.setInputFiles('#planFile', at); await to.waitForTimeout(150); is('same plan on an empty device', (await data(to)) === want); is('says so', /saved plan is open/.test(await to.locator('#said').innerText()));
  await to.setInputFiles('#planFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"not":"a plan"}') }); await to.waitForTimeout(100); is('wrong file refused', (await data(to)) === want && /Nothing has been changed/.test(await to.locator('#said').innerText())); bad.push(...to.errors); await to.context().close();
  const has2 = await open('y13', 'profile'), was = await data(has2); let asked = 0, yes = false; has2.on('dialog', d => { asked += 1; return yes ? d.accept() : d.dismiss(); });
  await has2.setInputFiles('#planFile', at); await has2.waitForTimeout(150); is('Cancel keeps the plan', asked === 1 && (await data(has2)) === was);
  yes = true; await has2.setInputFiles('#planFile', at); await has2.waitForTimeout(150); is('replaced after a yes', asked === 2 && (await data(has2)) === want);
  await has2.click('#said [data-act=undo]'); is('Undo brings the first one back', (await data(has2)) === was); bad.push(...has2.errors); await has2.context().close();
  for (const v of [2, 5, 8]) { const p = await open('new', 'profile'); const old = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8'), f = await p.evaluate(([s, n, hash]) => { const b = AltioraState.exportBackup(); b.schemaVersion = n; b.data.altiora_state_v1 = s; b.checksum.value = hash; return JSON.stringify(b); }, [old, v, crypto.createHash('sha256').update(old).digest('hex')]); await p.setInputFiles('#planFile', { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(f) }); await p.waitForTimeout(150); is(`version ${v} file opens`, /saved plan is open/.test(await p.locator('#said').innerText())); bad.push(...p.errors); await p.context().close(); }
  report(!bad.length, 'A downloaded plan can be opened again, and a wrong file changes nothing', bad.join('; '));
}
if (mine()) { // Current grades are never compared, never stand in for a prediction, never lost, and only asked for when there is no prediction.
  const bad = [], is = (what, ok) => { if (!ok) bad.push(what); }, page = await open('y13', 'plan');
  const read = () => page.evaluate(async () => { const out = Engine.list.map(c => { const a = Engine.assess(c); return [c.id, a.key, a.label, a.explanation, a.grades.state].join('|'); }); for (const h of ['answer', 'shortlist', 'versus', 'plan', 'course-uk-engineering-cambridge']) { location.hash = h; await new Promise(k => { setTimeout(k, 40); }); out.push(document.querySelector('main').innerText); } return out.join('\n'); });
  const before = await read(); await page.evaluate(() => AltioraState.getProfile().subjects.forEach(s => AltioraState.setCurrentGrade(s, 'E'))); is('current grades change nothing beside a prediction', (await read()) === before);
  const kept = () => page.evaluate(() => Object.values(AltioraState.getProfile().currentGrades).join('')); await page.reload(); await page.evaluate(() => { location.hash = 'profile'; }); await page.waitForTimeout(60);
  is('kept, and still on Profile', (await kept()) === 'EEE' && (await page.locator('main summary').allInnerTexts()).some(t => /^Current grades/.test(t))); is('not called an older record', !/older notes/.test(await page.text()));
  await page.evaluate(() => { AltioraState.setProfile({ predictedGrades: null }); location.hash = 'course-uk-engineering-cambridge'; }); await page.waitForTimeout(60);
  is('without a prediction, shown as current', /Your current grades: E in Mathematics/.test(await page.text()) && !/predicted/i.test(await page.text())); is('and never compared', (await page.evaluate(() => Engine.list.every(c => !['meets', 'below', 'close'].includes(Engine.assess(c).grades.state)))) && (await kept()) === 'EEE');
  bad.push(...page.errors); await page.context().close();
  const p = await open('y13', 'profile'); is('not asked for beside a prediction', !/current/i.test(await p.text())); await p.context().close();
  const q = await open('y11', 'profile'); is('offered without one', /No predicted grades yet\? Add current ones/.test(await q.text())); await q.context().close();
  report(!bad.length, 'Current grades stay separate from predicted grades', bad.join('; '));
}
if (mine()) { // The live site's saved plan on the same address is never touched.
  const page = await open('new'), real = await page.evaluate(() => { const f = document.createElement('iframe'); f.src = '/robots.txt'; document.body.append(f); return new Promise(ok => { f.onload = () => { const s = f.contentWindow.localStorage; ok(Object.keys(s)); }; }); });
  report(real.length > 0 && real.every(k => k.startsWith('altiora-proto-6a:')), 'Only prototype keys are written', real.join(', '));
  await page.context().close();
}
console.log(failed ? `${failed} failed` : 'All passed');
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
