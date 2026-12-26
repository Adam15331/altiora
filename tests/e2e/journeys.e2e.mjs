// @ts-nocheck
/* global document, localStorage, location, AltioraAdvisor, AltioraState */
/* What a student does, start to finish, and what trying a change leaves alone. Checked in a real browser with the sample students in tests/fixtures/students.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STUDENTS } from '../fixtures/students.mjs';
import { few, open as openSite } from './site.mjs';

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
const has = async (page, ...words) => { const t = await page.text(); return words.filter(w => !t.includes(w)); };

async function journey(name, id, view, steps, words) {
  const page = await open(id, view);
  for (const s of steps) await page.tap_(...[s].flat());
  const missing = await has(page, ...words), c = page.cost();
  report(!missing.length && !page.errors.length, name, `${c.taps} taps, ${c.screens} screens${missing.length ? `, missing “${missing.join('”, “')}”` : ''}${page.errors.join('; ')}`);
  await page.context().close();
}

test('journeys', () => few([
  ['First visit, knows subjects: fields, then courses by subject requirement', 'new', '', ['[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['Fields that use your subjects', 'Compare subjects', 'Subjects you don’t take', 'Courses to look at', 'You have the required subjects']],
  ['The Year 10 student, start to finish: interests, a field, a course saved, then the plan', 'y10', '', ['a[href="#deciding"]', '[data-act=like][data-id=he]', '[data-act=done-picking]', '.rows a[href^="#field-"]', '[data-act=keep-idea]', 'main .row a[href^="#course-"]', '[data-act=save]', 'nav a[href="#shortlist"]', 'nav a[href="#plan"]'], ['Year 10', 'Settle your subjects', 'Sit the UCAT for Oxford']],
  ['The Year 10 student, by subjects', 'y10', '', ['[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['Fields that use your subjects', 'Courses to look at']],
  ['First visit, knows nothing: interests, then ideas in order', 'new', '', ['a[href="#deciding"]', '[data-id=he]', '[data-act=done-picking]'], ['Medicine', 'Nursing', 'You might not have thought of', 'Browse all fields']],
  ['Undecided and back: the saved ideas, not the homepage', 'back', '', [], ['Ideas for you', 'Saved', 'Artificial intelligence']],
  ['Changing subjects: drop Further Maths', 'y12', 'answer', ['[data-act=try]', '[data-act=drop][data-id="Further Mathematics"]'], ['What changes if you drop Further Mathematics?', 'Your saved courses', 'Requires Further Mathematics if your school offers it', 'No change for LSE Economics and Imperial', 'You’d be missing a required subject for 4 courses', 'Fields that use your subjects', 'Mechanical engineering', 'Other fields', 'You might be missing a subject for', 'such as Cambridge Mathematics', 'Altiora covers 327 courses', 'Ask your school']],
  ['Trying grades from the shortlist: open it, then three taps', 'y12b', 'shortlist', ['.tryout summary', ['select[data-id=Mathematics]', 'A*'], ['select[data-id="Further Mathematics"]', 'A*'], ['select[data-id=Physics]', 'A*']], ['Trying A*A*A*. Your predicted grades are still BBB.', 'On your predicted grades: higher than yours', 'Back to my grades']],
  ['Ambitious shortlist: the plan leads to nearer courses, the same subject apart from other branches', 'y12b', '', ['[data-act=closer]'], ['Closer to BBB', 'Keep the courses you want most', 'We found no engineering course on Altiora in the UK where you meet the subjects and grades', 'You meet the grades for these', 'Asks for BBB, which you meet', 'General engineering, Hong Kong', 'doesn’t guarantee an offer', 'Other branches of engineering', 'Birmingham', 'General engineering at other universities', 'Warwick']],
  ['Back after a missed test date: what passed, what is open', 'y13', '', ['[data-id$="|no"]'], ['Ask Cambridge about the ESAT', 'Registration closed on 28 September 2026', 'Ask whether you still have an option', '21 December', 'ESAT registration closes for Imperial', 'Sit the ESAT for Imperial']],
  ['Every saved course asks for more: the week says so', 'y12b', '', [], ['Every course you’ve saved asks for more than BBB', 'Keep the ones you want most', 'June to September', 'Decide which courses to apply for']],
  ['An empty plan starts the student off', 'y10', 'plan', [], ['What could you study?', 'Explore my interests', 'Check my subjects']],
  ['A saved field with no course yet leads back to it', 'back', 'plan', [], ['What would you study in', 'which school subjects help']],
  ['I know what I want: search, open, save, see it', 'y12b', 'courses', [['#q', 'mechanical'], '#found a[href="#field-mechanical"]', '[data-act=save]', 'nav a[href="#shortlist"]'], ['Mechanical Engineering', 'Cambridge Engineering']],
  ['A regulated field with no courses here offers no substitute degree', 'y12b', 'field-dentistry', [], ['Altiora hasn’t checked any dentistry courses yet', 'Discover Uni', 'A related degree on its own isn’t enough', 'Usually after a first degree']],
  ['A course link, with no profile, then back to that course', 'new', 'course-uk-economics-lse', ['[data-act=against]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', 'a[href="#answer"]'], ['LSE Economics']],
], x => journey(...x)));

test('Trying something never writes to the profile, and saving it can be undone', async () => {
  const page = await open('y12b', 'shortlist'), grades = () => page.evaluate(() => JSON.stringify(AltioraState.getProfile().predictedGrades)), was = await grades();
  await page.tap_('.tryout summary'); await page.tap_('select[data-id=Physics]', 'A');
  const during = await grades(); await page.tap_('[data-act=use]'); const after = await grades(); await page.tap_('[data-act=undo]');
  report(was === during && after !== was && (await grades()) === was, 'A trial leaves the profile alone, Save writes it, Undo restores it');
  await page.context().close();
});
test('A trial on the shortlist says exactly what the shortlist says once those grades are saved', async () => {
  const page = await open('y12b', 'shortlist'); await page.tap_('.tryout summary'); const says = () => page.evaluate(() => [...document.querySelectorAll('.rows--list .tone')].map(x => x.textContent).join('|'));
  for (const s of ['Mathematics', 'Further Mathematics', 'Physics']) await page.tap_(`select[data-id="${s}"]`, 'A');
  const trial = await says(); await page.tap_('[data-act=use]'); report(trial === (await says()) && /which is higher/.test(trial) && (await page.text()).includes('You’re predicted AAA'), 'Tried grades and saved grades give the same answers', trial.slice(0, 90));
  await page.context().close();
});
test('A missed date', async () => {
  const page = await open('y13', 'plan'); await page.tap_('[data-id$="|no"]');
  const r = await page.evaluate(() => { const t = [...document.querySelectorAll('main .row')].find(y => /^Ask .+ about the /.test(y.innerText)).innerText, all = document.querySelector('main').innerText, x = Object.values(AltioraAdvisor.position().life.tests).find(y => y.missedFor?.length), d = i => new Date(`${i}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); return { t, closed: t.includes(d(x.closedOn)), open: !x.closes || all.includes(d(x.closes).replace(/ \d{4}$/, '')), ids: x.missedFor.every(c => t.includes(AltioraAdvisor.uni(AltioraAdvisor.byId(c.id)))) && !x.open.some(c => t.includes(AltioraAdvisor.uni(AltioraAdvisor.byId(c.id)))) }; });
  report(r.closed && r.open && r.ids && !/course (is|has) closed|can’t apply|too late|no longer possible/i.test(r.t), 'The missed-date note matches the recorded dates and rules nothing out');
  await page.context().close();
});
test('Words that would claim too much, on every screen, for every student', async () => {
  const page = await open('y12b'), found = [], WORDS = /\b(courses? fits?|fits me|chances? of|probabilit|likelihood|idea [ab]\b|looks? right|only here|more advanced|subject rule|look met|fully checked|matching|checked here|entry\b(?! requirement)|matters most|matters least|safe choice|guaranteed|good match|strong match|undefined|NaN)\b/i;
  for (const s of STUDENTS.filter(x => x.state)) { await page.clock.setFixedTime(new Date(`${s.today}T10:00:00`)); await page.evaluate(x => localStorage.setItem('altiora_state_v1', JSON.stringify(x)), s.state); await page.reload(); await page.ready();
    for (const v of ['check', 'answer', 'whatif', 'courses', 'deciding', 'fields', 'shortlist', 'versus', 'plan', 'statement', 'older', 'profile']) { const t = await page.evaluate(async h => { location.hash = h; await new Promise(k => { setTimeout(k, 40); }); return document.querySelector('main').textContent; }, v); if (WORDS.test(t)) found.push(`${s.id} ${v}: ${t.match(WORDS)[0]}`); } }
  report(!found.length && !page.errors.length, 'No screen claims a fit, a chance or a best subject', [...found, ...page.errors].slice(0, 6).join('; '));
  await page.evaluate(() => { location.hash = 'field-physics'; }); await page.waitForTimeout(60); await page.tap_('[data-act=keep-idea]'); const shown = await page.locator('#said').innerText(); await page.evaluate(() => { location.hash = 'courses'; }); await page.waitForTimeout(60);
  report(/Physics/.test(shown) && !(await page.locator('#said').innerText()).trim(), 'A saved message goes when the screen changes');
  await page.context().close();
});
test('The calendar holds official and own dates only', async () => {
  const page = await open('y13', 'journey'), [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.tap_('[data-act=calendar]').catch(() => null)]), ics = file ? fs.readFileSync(await file.path(), 'utf8') : '';
  // Each event has the day of a recorded date, and its title or, for a test, that test's name.
  const extra = await page.evaluate(t => { const ok = AltioraAdvisor.position().dates; return t.replace(/\r?\n /g, '').split('BEGIN:VEVENT').slice(1).map(e => [/DTSTART[^:]*:(\d{8})/.exec(e)[1], /SUMMARY:(.*)/.exec(e)[1].trim().replace(/\\/g, '')]).filter(([on, x]) => !ok.some(d => d.date.replace(/-/g, '') === on && (x.includes(d.title) || (/^test/.test(d.kind) && x.includes(d.title.split(/\W/)[0]))))).map(x => x.join(' ')); }, ics);
  report(/BEGIN:VEVENT/.test(ics) && !extra.length, 'The calendar file holds only recorded dates', `${(ics.match(/BEGIN:VEVENT/g) ?? []).length} dates ${extra.join(', ')}`);
  await page.context().close();
});
test('Moving about', async () => {
  const bad = [], page = await open('y12b', 'answer'), is = (what, ok) => { if (!ok) bad.push(what); }, at = () => page.evaluate(() => [location.hash.slice(1), document.querySelector('#bar nav [aria-current]')?.textContent, document.querySelector('.backto')?.textContent ?? ''].join('|'));
  const press = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(120); };
  await press('main a[href^="#field-"]'); is(`field from subjects ${await at()}`, /^field-.*\|Explore\|Back to subjects$/.test(await at()));
  await press('main .row a[href^="#course-"]'); is(`course from a field ${await at()}`, /^course-.*\|Explore\|Back to .+/.test(await at()));
  await press('.backto a'); await press('.backto a'); is(`back twice ${await at()}`, (await at()) === 'answer|Explore|');
  await press('nav a[href="#shortlist"]'); await press('main .row a[href^="#course-"]'); is(`course from the shortlist ${await at()}`, /\|My shortlist\|Back to my shortlist$/.test(await at()));
  await press('nav a[href="#plan"]'); const week = () => page.evaluate(() => { location.hash = 'profile'; return new Promise(k => { setTimeout(() => { location.hash = 'plan'; setTimeout(() => k(document.querySelector('main').innerText), 60); }, 60); }); });
  is('a plan with a next step is not quiet', !/Nothing to do|No deadlines/.test(await week()));
  await page.evaluate(() => AltioraState.addToShortlist('uk-engineering-birmingham')); is('with the nearest course here saved, only a course that matches is offered', /You meet the grades for Hong Kong Polytechnic Engineering/.test(await week()) && !/closer to your grades/.test(await week()));
  await page.evaluate(() => AltioraState.addToShortlist('hk-engineering-polyu')); is('with a match saved, it stops', !/asks for more than|You meet the grades for/.test(await week()));
  await page.evaluate(() => AltioraState.setProfile({ predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A*' } })); is('a quiet week is said when grades are met', /Nothing to do this week|No deadlines this week/.test(await week()) && !/asks for more/.test(await week()));
  bad.push(...page.errors); await page.context().close(); report(!bad.length, 'Back, the menu and a quiet week tell the truth', bad.join('; '));
});
test('Numbers of courses are not advice', async () => {
  const bad = []; for (const w of ['y11', 'y12b', 'y13']) { const page = await open(w, 'answer'); for (const v of ['answer', 'whatif', 'field-mechanical', 'field-psychology', 'shortlist', 'deciding']) { const t = await page.evaluate(h => { location.hash = h; return new Promise(k => { setTimeout(() => k(document.querySelector('main').innerText), 60); }); }, v); if (/\d+ (met|to check|not met|not compared|courses?)\b/.test(t)) bad.push(`${w} ${v}: ${t.match(/\d+ (met|to check|not met|not compared|courses?)\b/)[0]}`); } await page.context().close(); }
  report(!bad.length, 'No screen where a student decides leads with a count of courses', bad.join('; '));
});
test('Compare subjects', async () => {
  const swaps = [['y12b', ['Further Mathematics'], ['Chemistry'], 'What changes if you take Chemistry instead of Further Mathematics?'], ['y12b', ['Physics'], [], 'What changes if you drop Physics?'], ['y11', [], ['Chemistry'], 'What changes if you add Chemistry?'], ['y12b', ['Further Mathematics', 'Physics'], ['Economics', 'History'], 'What changes between these two combinations?']];
  const all = await Promise.all(swaps.map(async ([who, out, inn, want]) => {
    const page = await open(who, 'shortlist'); await page.evaluate(() => { location.hash = 'whatif'; }); await page.waitForTimeout(60);
    for (const x of out) await page.tap_(`[data-act=drop][data-id="${x}"]`); for (const x of inn) await page.tap_('[data-act=add]', x);
    const bad = await page.evaluate(([o, i, q]) => {
      const E = AltioraAdvisor, me = AltioraState.getProfile(), then = { ...me, subjects: [...me.subjects.filter(s => !o.includes(s)), ...i] }, a = E.assessor(me), b = E.assessor(then), bad2 = [], m = document.querySelector('main');
      const of = l => [...l].map(y => E.byId(y.getAttribute('href').slice(8))), lists = [...m.querySelectorAll('.result details')].flatMap(x => { const t = x.querySelector('summary').textContent; return x.dataset.key ? [...x.querySelectorAll('h3')].map(h => [h.textContent, of(h.nextElementSibling.querySelectorAll('a')), x.open, t]) : [[t, of(x.querySelectorAll('a')), x.open, t]]; }), saved = of(m.querySelectorAll('.pairs a'));
      if (m.querySelector('h1').textContent !== q) bad2.push(m.querySelector('h1').textContent);
      const maybe = lists.filter(x => /might/.test(x[0])), sure = lists.filter(x => !maybe.includes(x));
      for (const [t, l] of sure) for (const c of l) if (/missing/.test(t) ? E.tier(b(c)) !== 'not' : /d have the required/.test(t) ? E.tier(b(c)) !== 'met' : false) bad2.push(`${t} ${c.id}`);
      for (const [t, l] of maybe) for (const c of l) if (['met', 'not'].includes(E.tier(b(c)))) bad2.push(`${t} ${c.id}`);
      const both = [...saved, ...lists.flatMap(x => x[1])].map(c => c.id); if (new Set(both).size !== both.length) bad2.push('a course is listed twice');
      if (!both.length) bad2.push('nothing listed');
      const lead = m.querySelector('.lead')?.textContent ?? ''; if (lead) bad2.push(`lead: ${lead}`); for (const [k, l, open2, t] of lists) if (open2 || !t.includes(k) || !t.includes(` ${l.length} course${l.length === 1 ? '' : 's'}`) || !l.some(c => t.includes(E.short(c)))) bad2.push(`the closed heading doesn’t give the number and an example: ${t}`); if (!/Altiora covers \d+ courses/.test(m.innerText)) bad2.push('coverage not stated'); if (m.querySelector('.result').firstElementChild?.matches('details, .fine')) bad2.push('no consequence first'); if (m.querySelector('.trial [data-act=grade], .trial [data-act=points]')) bad2.push('asks for grades');
      const kind = f => c => ({ met: 'yes', looks: 'yes' }[E.tier(f(c))] ?? E.tier(f(c))); E.list.filter(c => kind(a)(c) !== kind(b)(c) && !both.includes(c.id)).forEach(c => bad2.push(`silent ${c.id}`));
      return bad2;
    }, [out, inn, want]);
    bad.push(...page.errors); await page.context().close(); return bad;
  }));
  report(!all.flat().length, 'Compare subjects names the subjects and keeps confirmed changes apart from possible ones', `${swaps.length} changes ${all.flat().slice(0, 6).join('; ')}`);
});
test('Further Mathematics is never left without Mathematics', async () => {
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
});
