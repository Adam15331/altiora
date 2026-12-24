/* Phase 6A prototype: proves what the documents claim, in a real browser.
 * Run from the repo root:  CHROMIUM_PATH=/path/to/chromium node prototype/phase-6a/check.mjs */
/* global document, localStorage, location, KEEP, STUDENTS, IDEAS, Engine, AltioraState */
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
  await page.evaluate(([i, v]) => { const s = STUDENTS.find(x => x.id === i); localStorage.setItem('bench', JSON.stringify({ id: i, today: s.today })); if (s.state) localStorage.setItem('altiora_state_v1', JSON.stringify(s.state)); location.hash = v; }, [id, view]);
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
  journey('First visit: which courses do three A-levels fit, and which subject matters', 'new', '', ['a[href="#check"]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', '[data-id=Economics]', 'a[href="#answer"]'], ['Mathematics matters most', '148 courses fit']),
  journey('Changing subjects: drop Further Maths', 'y12', 'shortlist', ['[data-act=try]', '[data-act=drop][data-id="Further Mathematics"]'], ['Needs Further Mathematics', 'Cambridge Mathematics', 'Warwick Mathematics', '148 courses still fit']),
  journey('Where to apply: the gap, a closer course, saved with both kept', 'y12b', '', ['nav a[href="#shortlist"]', '[data-act=save]'], ['Hong Kong Polytechnic', 'Cambridge Engineering', 'Imperial Electrical']),
  journey('Trying grades: straight A*s, without touching the profile', 'y12b', 'shortlist', ['[data-act=try]', ['select[data-id=Mathematics]', 'A*'], ['select[data-id="Further Mathematics"]', 'A*'], ['select[data-id=Physics]', 'A*']], ['Was: Asks A*A*A. You: BBB', 'Asks A*A*A. You: A*A*A*']),
  journey('Back after a missed test date: asked once, then what is still open', 'y13', '', ['[data-id$="|no"]'], ['Cambridge Engineering', 'Imperial Electrical', '21 December 2026', '4 to 8 January 2027']),
  journey('Opening on a quiet week', 'y12b', '', [], ['Nothing needs you this week.', 'June to September 2027']),
  journey('I know my interests: two of them, fields from several areas, one kept, and subjects that keep it open', 'new', '', ['a[href="#deciding"]', '[data-id=co]', '[data-id=mi]', '[data-act=keep-idea][data-id=psychology]', '[data-act=keep-idea][data-id=cognitive-science]', 'a[href="#field-cognitive-science"]'], ['Cognitive science', 'Useful background, not entry requirements', 'Discover Uni', 'College Navigator', 'Related degrees checked here', 'Linguistics']),
  journey('I know my subjects: what they fit, and what they could lead to', 'new', '', ['a[href="#check"]', '[data-id=UK_A_Level]', '[data-id=Biology]', '[data-id=Chemistry]', '[data-id=Geography]', 'a[href="#answer"]', 'a[href="#deciding"]'], ['From Biology, Chemistry and Geography', 'You might not have thought of', 'All areas']),
  journey('I know what I want: search, open, save, see it on the shortlist', 'y12b', 'courses', [['#q', 'mechanical'], '#found a[href="#field-mechanical"]', '[data-act=save]', 'nav a[href="#shortlist"]'], ['Mechanical Engineering', 'Cambridge Engineering']),
  journey('A field with no courses here never reads as closed', 'y12b', 'field-microbiology', [], ['Altiora hasn’t checked any yet', 'Discover Uni', 'Related degrees checked here', 'Not microbiology, but close to it']),
  journey('A specialism names the subject it belongs to', 'new', 'field-computational-linguistics', [], ['Often studied within', 'linguistics']),
  journey('A course link, with no profile, then back to that course', 'new', 'course-uk-economics-lse', ['[data-act=against]', '[data-id=UK_A_Level]', '[data-id=Mathematics]', '[data-id=Physics]', 'a[href="#answer"]'], ['LSE Economics', 'Mathematics matters most']),
]);

{ // Trying something never writes to the profile, and saving it can be undone.
  const page = await open('y12b', 'shortlist'), grades = () => page.evaluate(() => JSON.stringify(AltioraState.getProfile().predictedGrades)), was = await grades();
  await page.tap_('[data-act=try]'); await page.tap_('select[data-id=Physics]', 'A');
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
        if (m.querySelector('h1').textContent !== IDEAS.byId(id).name || !out || near < 2 || !t.includes('Useful background, not entry requirements') || /undefined|NaN|\bnull\b|0 courses/.test(t)) bad.push(id);
        words += t.split(/\s+/).length;
      }
      return { bad, words: Math.round(words / ids.length), n: ids.length };
    });
    report(!r.bad.length && !page.errors.length, `Every field page leads somewhere (${who === 'new' ? 'no profile' : 'with subjects'})`, `${r.n} pages, ${r.words} words on average ${r.bad.join(', ')}${page.errors.join('; ')}`);
    await page.context().close();
  }
}
{ // Grouping courses by field changes no assessment and loses no course.
  const page = await open('y12b', 'courses'), r = await page.evaluate(() => {
    const groups = Engine.fields(Engine.assess), all = groups.flatMap(g => g.all.map(c => c.id)), kinds = groups.reduce((k, g) => k + g.fits.length + g.check.length + g.missing.length, 0);
    const options = [...document.querySelectorAll('[data-act=f-field] option')].map(o => o.value).filter(Boolean), empty = options.filter(o => !Engine.inField(Engine.list, o).length);
    return { total: Engine.list.length, all: all.length, unique: new Set(all).size, kinds, options: options.length, empty };
  });
  report(r.total === r.all && r.all === r.unique && r.kinds === r.total && !r.empty.length, 'Every course is in one group, and every field filter finds courses', `${r.total} courses, ${r.options} filters ${r.empty.join(', ')}`);
  await page.context().close();
}
for (const v of [2, 3, 4, 5, 6, 7, 8]) { // Old saves open, survive a tour of every screen, and export the same plan.
  const page = await open('new'), save = fs.readFileSync(path.join(ROOT, `tests/fixtures/saves/version-${v}.json`), 'utf8');
  await page.evaluate(s => { localStorage.setItem('altiora_state_v1', s); location.hash = 'plan'; }, save); await page.reload();
  const file = () => page.evaluate(async () => { const d = await AltioraState.exportBackup(); return JSON.stringify(d.data ?? d.keys ?? d).replace(/"exportedAt":"[^"]*"/, ''); }), was = await file();
  for (const h of ['answer', 'courses', 'deciding', 'shortlist', 'versus', 'journey', 'statement', 'older', 'profile', 'plan']) await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForTimeout(100);
  report(was === (await file()) && !page.errors.length && !(await page.evaluate(() => AltioraState.loadProblem())), `Version ${v} save opens and exports unchanged`, page.errors.join('; '));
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
