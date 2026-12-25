// @ts-nocheck
/* global document, location, AltioraFields, AltioraAdvisor, AltioraState, qualificationMappings */
/* What the course, field and comparison screens say, against the records they come from. Checked in a real browser with the sample students in tests/fixtures/students.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDENTS } from '../fixtures/students.mjs';
import { open as openSite } from './site.mjs';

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

test('Every field page, with and without a profile', async () => {
  for (const who of ['new', 'y12b']) {
    const page = await open(who, 'deciding'), r = await page.evaluate(async () => {
      const bad = [], ids = AltioraFields.list.map(i => i.id); let words = 0;
      for (const id of ids) {
        location.hash = `field-${id}`; await new Promise(ok => { setTimeout(ok, 15); });
        const m = document.querySelector('main'), t = m.innerText, out = m.querySelectorAll('a[target=_blank]').length, near = m.querySelectorAll('a[href^="#field-"]').length;
        if (m.querySelector('h1').textContent !== AltioraFields.byId(id).name || !out || near < 1 || !t.includes('Good preparation, not entry requirements') || !AltioraFields.byId(id).study || /undefined|NaN|\bnull\b|\b0 courses/.test(t)) bad.push(id);
        words += t.split(/\s+/).length;
      }
      return { bad, words: Math.round(words / ids.length), n: ids.length };
    });
    report(!r.bad.length && !page.errors.length, `Every field page leads somewhere (${who === 'new' ? 'no profile' : 'with subjects'})`, `${r.n} pages, ${r.words} words on average ${r.bad.join(', ')}${page.errors.join('; ')}`);
    await page.context().close();
  }
});
test('Do the summaries say what the records say? For A-levels, required maths and sciences are also read straight from the raw records', async () => {
  const page = await open('y12b', 'courses'), r = await page.evaluate(() => {
    const E = AltioraAdvisor, SETS = { UK_A_Level: [['Mathematics', 'Physics', 'Economics'], ['Biology', 'Chemistry', 'Geography'], ['History', 'English Literature', 'French'], ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry']] };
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
    const E = AltioraAdvisor, me = { ...AltioraState.getProfile(), qualificationSystem: 'UK_A_Level', predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'A' }, currentGrades: {} }, S3 = ['Mathematics', 'Physics', 'Chemistry'], bad = []; let n = 0;
    for (const drop of S3) for (const add of ['Biology', 'History', 'Economics', 'Further Mathematics']) {
      const to = { ...me, subjects: [...S3.filter(s => s !== drop), add] }, from = { ...me, subjects: S3 }, x = E.difference(from, to), a = E.assessor(from), b = E.assessor(to), T = f => c => E.tier(f(c)), is = (l, k, f) => l.filter(c => !k.includes(T(f)(c))).forEach(c => bad.push(`${add} for ${drop}: ${c.id}`));
      is(x.lost, ['not'], b); is(x.lost, ['met', 'looks', 'check'], a); is(x.toCheck, ['check'], b); is(x.newMet, ['met'], b); is(x.newLooks, ['looks'], b); is([...x.newMet, ...x.newLooks], ['check', 'not'], a);
      const said = new Set([...x.lost, ...x.toCheck, ...x.newMet, ...x.newLooks, ...x.reopens].map(c => c.id)), kind = f => c => ({ met: 'yes', looks: 'yes' }[T(f)(c)] ?? T(f)(c));
      E.list.filter(c => kind(a)(c) !== kind(b)(c) && !said.has(c.id)).forEach(c => bad.push(`silent ${c.id}`)); n += 1;
    }
    return { bad, n };
  });
  report(!d.bad.length, 'A change of subject lists every course that moves, on the right side', `${d.n} swaps ${d.bad.slice(0, 6).join('; ')}`);
  const g = await page.evaluate(STUDENTS => {
    const E = AltioraAdvisor, bad = []; let n = 0;
    for (const s of STUDENTS.filter(x => x.state)) { AltioraState.setProfile(JSON.parse(JSON.stringify(s.state.profile))); const l = (s.state.shortlist ?? []).map(E.byId).filter(Boolean), c = l.length ? E.closer(l, []) : null; if (!c) continue; for (const x of [...c.same, ...c.related]) { n += 1; const y = E.byId(x.id); if (l.includes(y)) bad.push('already saved'); if (!l.some(z => z.country === y.country)) bad.push(`${x.id} country`); const h = l.map(z => AltioraFields.byId(AltioraFields.home(z))), i = AltioraFields.byId(AltioraFields.home(y)), own = h.some(z => z.id === i.id), kin = h.some(z => (z.area === 'engineering' ? i.area === 'engineering' : z.near.includes(i.id) || i.near.includes(z.id) || z.parent === i.id || i.parent === z.id)); if (c.same.includes(x) !== own || (!own && !kin)) bad.push(`${x.id} field`); if (E.A.standing(E.assess(y)).kind === 'missing') bad.push(`${x.id} missing`); if (x.assessment.grades.state === 'below' && x.assessment.grades.short.steps >= Math.max(...l.map(z => E.assess(z).grades.short?.steps ?? 0))) bad.push(`${x.id} no nearer`); if (E.tier(E.assess(y)) === 'not') bad.push(`${x.id} subjects not met`); } }
    const groups = E.fields().flatMap(x => x.all.map(c => c.id)), options = [...document.querySelectorAll('[data-act=f-field] option')].map(o => o.value).filter(Boolean).filter(o => !E.inField(E.list, o).length);
    return { bad, n, groups: groups.length === E.list.length && new Set(groups).size === groups.length && !options.length };
  }, STUDENTS);
  report(!g.bad.length && g.n > 0, 'Nearer courses really are nearer, share a country, keep the same subject apart from related ones, and none is ruled out by subject', `${g.n} suggested ${g.bad.join(', ')}`);
  report(g.groups, 'Every course is in one group, and every field filter finds courses');
  await page.context().close();
});
test('The words match the assessment, on every course page', async () => {
  const SETS = [['UK_A_Level', ['Biology', 'Psychology', 'Mathematics']], ['UK_A_Level', ['History', 'English Literature', 'Economics']], ['IB', ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry HL', 'Economics SL', 'English A: Literature SL', 'Spanish B SL']], ['HK_DSE', ['Mathematics Compulsory Part', 'Physics', 'Chemistry']], ['US_AP', ['AP Calculus BC', 'AP Chemistry', 'AP Biology']], ['SG_A_Level', ['H2 Mathematics', 'H2 Physics', 'H2 Economics']], [null, []]];
  const all = await Promise.all(SETS.map(async ([sys, subjects]) => {
    const page = await open('y12b', 'shortlist'), bad = await page.evaluate(async ([q, l]) => {
      AltioraState.setProfile({ qualificationSystem: q, subjects: l, predictedGrades: null }); const E = AltioraAdvisor, out = [];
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
});
test('A course page never shows a date that belongs only to another course, whatever the student said about the test and whether or not the course is saved', async () => {
  const bad = [], says = ['', 'no', 'yes', 'drop'];
  await Promise.all(says.map(async v => {
    const page = await open('y13', 'plan'); if (v) await page.tap_(`[data-id$="|${v}"]`);
    bad.push(...await page.evaluate(async v2 => {
      const E = AltioraAdvisor, out = [], text = i => new Date(`${i}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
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
});
test('The shortlist puts courses that match first, says so plainly when there are none, and claims nothing it hasn’t compared', async () => {
  const page = await open('y12b', 'shortlist'), d = await page.evaluate(() => {
    const E = AltioraAdvisor, bad = []; let n = 0, none = 0;
    for (const g of [['B', 'B', 'B'], ['A', 'A', 'B'], ['A', 'A', 'A'], ['A*', 'A', 'A'], ['C', 'C', 'C']]) for (const l of [['Mathematics', 'Further Mathematics', 'Physics'], ['Biology', 'Chemistry', 'Mathematics'], ['History', 'English Literature', 'Economics']]) {
      AltioraState.setProfile({ qualificationSystem: 'UK_A_Level', subjects: l, predictedGrades: Object.fromEntries(l.map((x, i) => [x, g[i]])) });
      for (const ids of [['uk-engineering-cambridge', 'uk-electrical-imperial'], ['uk-economics-lse'], ['uk-medicine-oxford', 'uk-law-oxford'], ['uk-engineering-cambridge', 'uk-economics-lse']]) {
        const saved = ids.map(E.byId), c = E.closer(saved, []); if (!c) continue; n += 1;
        for (const x of c.match) { const a = E.assess(E.byId(x.id)); if (a.grades.state !== 'meets' || E.tier(a) === 'not' || ids.includes(x.id)) bad.push(`${x.id} is no match`); if (!c.where.includes(E.byId(x.id).country) && !c.none.length) bad.push(`${x.id} abroad, unexplained`); }
        for (const x of [...c.same, ...c.related]) if (E.assess(E.byId(x.id)).grades.state === 'meets') bad.push(`${x.id} match listed as higher`);
        for (const k of c.none) { none += 1; const hit = E.list.find(y => !ids.includes(y.id) && c.where.includes(y.country) && (k === 'engineering' ? AltioraFields.byId(AltioraFields.home(y)).area === 'engineering' : AltioraFields.home(y) === k) && E.assess(y).grades.state === 'meets' && E.assess(y).subjects.state !== 'missing'); if (hit) bad.push(`says none, but ${hit.id}`); }
      }
    }
    return { bad, n, none };
  });
  report(!d.bad.length && d.none > 0, 'Courses that match the predicted grades come first, and “We found no” is true', `${d.n} shortlists, ${d.none} with none ${[...new Set(d.bad)].slice(0, 6).join('; ')}`);
  await page.context().close();
});
