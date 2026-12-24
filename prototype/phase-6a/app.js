/* Phase 6A prototype: the screens.
 *
 *   Explore       check, answer, whatif, courses, course, deciding, field
 *   My shortlist  shortlist, versus
 *   My plan       plan, journey, statement, older
 *   Header        profile        Public   home
 *
 * Each function returns HTML. Judgements come from engine.js, which asks the
 * live site's modules. Nothing here is linked from the live site. */
/* global IDEAS, Engine, STUDENTS, KEEP, AltioraState, AltioraAssessment, AltioraGradeScales, AltioraDeadlines, qualificationMappings, fieldProfiles, window, document, location, localStorage, Blob, URL, setTimeout, clearTimeout */
(() => {
  const S = AltioraState, E = Engine, A = AltioraAssessment;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const and = A.joinAnd, n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const near = d => { const k = AltioraDeadlines.daysBetween(E.today, d); return k === 0 ? 'today' : k === 1 ? 'tomorrow' : `in ${k} days`; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const btn = (act, label, { id = '', kind = '', more = '' } = {}) => `<button type="button" class="btn${kind ? ` btn--${kind}` : ''}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}${more}>${esc(label)}</button>`;
  const go = (to, label, kind = '') => `<a class="${kind === 'link' ? 'link' : `btn${kind ? ` btn--${kind}` : ''}`}" href="#${to}">${esc(label)}</a>`;
  const options = (list, now) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(now ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const select = (act, label, list, now, { id = '', seen = false } = {}) => `<label class="pick${seen ? '' : ' pick--bare'}"><span class="${seen ? 'pick__label' : 'vh'}">${esc(label)}</span><select data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}>${options(list, now)}</select></label>`;

  const SYSTEMS = [['UK_A_Level', 'A-levels'], ['IB', 'IB'], ['US_AP', 'AP'], ['HK_DSE', 'HKDSE'], ['SG_A_Level', 'Singapore A-levels']];
  const COMMON = {
    UK_A_Level: ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics', 'English Literature', 'History', 'Geography', 'Computer Science', 'Psychology', 'Art and Design'],
    US_AP: ['AP Calculus BC', 'AP Calculus AB', 'AP Statistics', 'AP Physics C: Mechanics', 'AP Chemistry', 'AP Biology', 'AP Computer Science A', 'AP Macroeconomics', 'AP Microeconomics', 'AP English Literature and Composition', 'AP US History', 'AP Psychology'],
    HK_DSE: ['Chinese Language', 'English Language', 'Mathematics Compulsory Part', 'Mathematics Extended Part Module 1 (M1)', 'Mathematics Extended Part Module 2 (M2)', 'Physics', 'Chemistry', 'Biology', 'Economics', 'History', 'Geography', 'Information and Communication Technology'],
    SG_A_Level: ['H2 Mathematics', 'H2 Further Mathematics', 'H2 Physics', 'H2 Chemistry', 'H2 Biology', 'H2 Economics', 'H2 History', 'H2 Geography', 'H2 Literature in English', 'H2 Computing', 'H1 General Paper'],
    IB: ['Mathematics: Analysis and Approaches', 'Mathematics: Applications and Interpretation', 'Physics', 'Chemistry', 'Biology', 'Economics', 'History', 'Geography', 'Psychology', 'Computer Science', 'English A: Literature', 'English A: Language and Literature', 'Spanish B', 'French B'],
  };
  const sayYear = y => (y == null ? '' : `${y} entry`);
  let trial = null, find = { q: '', field: '', country: '', fit: false, max: 20 }, pair = [], allIdeas = false, moreSubjects = false, undo = null;

  const me = () => S.getProfile(), subjects = () => me().subjects ?? [], has = () => subjects().length >= 2;
  const field = id => E.FIELDS.find(f => f[0] === id)?.[1] ?? id;
  const isSaved = id => S.isInShortlist(id);

  /* ─── One course in one line ─── */
  function grades(p = me()) {
    const points = AltioraGradeScales.parsePoints(p.qualificationSystem, p.predictedGrades);
    return points != null ? `${points} points` : p.predictedGrades ? AltioraGradeScales.gradesFor(p.qualificationSystem, p.predictedGrades, p.subjects ?? []).join('') : '';
  }
  const why = a => {
    const s = a.subjects;
    if (s.state === 'missing') return `${s.sure ? 'Needs' : 'May need'} ${and(s.missing)}`;
    if (s.state === 'level') return `Check the level of ${and(s.level)}`;
    if (s.open) return s.check.length ? `Check: ${s.check.join('; ')}` : 'One subject rule to check';
    return s.state === 'rule' ? 'Gives subject advice, not a rule' : '';
  };
  function state(a) {
    const g = a.grades, asks = g.offer ? `${g.boundary ? 'Indicative' : 'Asks'} ${g.offer}` : '', s = why(a);
    if (a.key === 'start') return { tone: 'plain', text: asks || 'Requirements' };
    if (s) return { tone: a.subjects.state === 'missing' && a.subjects.sure ? 'stop' : 'caution', text: s };
    if (g.state === 'below') return { tone: 'caution', text: `${asks}. You: ${g.yours.replace('Predicted ', '')}` };
    if (g.state === 'meets') return { tone: 'ok', text: `${asks}. You: ${g.yours.replace('Predicted ', '')}` };
    return { tone: 'ok', text: `Subjects fit${asks ? `. ${asks}` : g.reason === 'whole' ? '. No set grades' : ''}` };
  }
  const line = a => { const s = state(a); return `<span class="tone tone--${s.tone}">${esc(s.text)}</span>`; };
  const row = (c, of = E.assess, { save = false, under = '' } = {}) => `<li class="row"><a class="row__go" href="#course-${c.id}"><span class="row__name">${esc(E.uni(c))} <span>${esc(E.degree(c))}</span></span>${line(of(c))}${under ? `<span class="row__under">${esc(under)}</span>` : ''}</a>${save && !isSaved(c.id) ? btn('save', 'Save', { id: c.id, kind: 'text', more: ` aria-label="Save ${esc(E.short(c))}"` }) : ''}</li>`;
  // Different fields first, so three names show the spread.
  function spread(list, k) {
    const mine = list.filter(c => isSaved(c.id)), rest = list.filter(c => !isSaved(c.id)), by = new Map();
    rest.forEach(c => by.set(c.category, [...(by.get(c.category) ?? []), c]));
    const groups = [...by.values()].sort((a, b) => b.length - a.length), out = [...mine];
    for (let i = 0; out.length < list.length && i < 60; i++) groups.forEach(g => { if (g[i]) out.push(g[i]); });
    return out.slice(0, k);
  }
  const named = (list, k = 3) => { const show = spread(list, k), left = list.length - show.length; return left ? `${show.map(E.short).join(', ')} and ${left} more` : and(show.map(E.short)); };
  const yearLine = () => { const y = E.planning().entryYear; return y && y !== E.cycle ? `Requirements are for ${E.cycle} entry. ${y} isn’t checked yet.` : `Requirements are for ${E.cycle} entry.`; };

  /* ─── Public homepage ─── */
  function home() {
    const base = { ...me(), qualificationSystem: 'UK_A_Level', predictedGrades: null, subjects: ['Mathematics', 'Further Mathematics', 'Physics', 'Economics'] }, d = E.difference(base, { ...base, subjects: base.subjects.filter(s => s !== 'Further Mathematics') });
    return `<section class="hero"><h1>Your next step <br>to <em>university.</em></h1><p>See which courses your subjects keep open.</p>
      <div class="acts">${go('check', 'Check my subjects', 'main')}${go('deciding', 'I’m still deciding')}</div>
      <picture class="hero__art"><source media="(max-width: 700px)" srcset="../../images/campus-narrow-1230.webp"><img src="../../images/campus-wide-2172.webp" alt="" width="2172" height="1086"></picture></section>
    <div class="wrap wrap--two"><section><h2>Dropping Further Maths?</h2><p>With Maths, Physics and Economics left:</p>
      <dl class="facts"><div><dt>Rules out ${d.noLonger.length}</dt><dd>${esc(named(d.noLonger, 3))}</dd></div><div><dt>Leaves ${d.toCheck.length} to check</dt><dd>${esc(named(d.toCheck, 3))}</dd></div><div><dt>Changes nothing for ${d.same.length}</dt><dd>${esc(named(d.same, 3))}</dd></div></dl>
      ${btn('example', 'Try it with your subjects', { kind: 'link' })}</section>
      <section><h2>Like both data and people?</h2><p>Some fields join them.</p><ul class="rows">${IDEAS.rank(['da', 'pe'], []).filter(x => x.liked.length > 1).slice(0, 4).map(x => `<li class="row"><a class="row__go row__go--idea" href="#field-${x.i.id}"><span class="row__name">${esc(x.i.name)}</span><span class="row__text">${esc(x.i.line)}</span></a></li>`).join('')}</ul>${go('deciding', 'Start from what you like', 'link')}</section></div><div class="wrap wrap--foot">
    <section><h2>From the universities’ own pages</h2><p>${E.list.length} courses in the UK, US, Canada, Ireland, Spain, Hong Kong and Singapore. Each one links to its source and says when it was checked.</p><p>Free. No account. Your answers stay on your device.</p>${go('courses', 'Find a course', 'link')}</section></div>`;
  }

  /* ─── Check my subjects ─── */
  function check() {
    const p = me(), sys = p.qualificationSystem, all = Object.keys(qualificationMappings[sys]?.subjects ?? {});
    const top = `<h1>${sys ? 'Pick your subjects' : 'What are you studying?'}</h1><div class="chips" role="group" aria-label="Qualification">${SYSTEMS.map(([id, t]) => `<button type="button" class="chip" data-act="system" data-id="${id}" aria-pressed="${sys === id}">${t}</button>`).join('')}</div>`;
    if (!sys) return `<div class="wrap">${top}</div>`;
    let list;
    if (sys === 'IB') {
      const names = [...new Set(all.filter(s => / (HL|SL)$/.test(s)).map(s => s.replace(/ (HL|SL)$/, '')))], shown = names.filter(b => moreSubjects || COMMON.IB.includes(b) || subjects().some(s => s.startsWith(`${b} `))).sort((a, b) => (COMMON.IB.indexOf(a) + 99) % 99 - (COMMON.IB.indexOf(b) + 99) % 99);
      list = `<ul class="levels">${shown.map(b => `<li><span>${esc(b)}</span><span class="levels__set">${['HL', 'SL'].map(l => (all.includes(`${b} ${l}`) ? `<button type="button" class="chip" data-act="subject" data-id="${esc(`${b} ${l}`)}" aria-pressed="${subjects().includes(`${b} ${l}`)}" aria-label="${esc(`${b} ${l}`)}">${l}</button>` : '')).join('')}</span></li>`).join('')}</ul>`;
    } else {
      const shown = [...COMMON[sys], ...subjects().filter(s => !COMMON[sys].includes(s)), ...(moreSubjects ? all.filter(s => !COMMON[sys].includes(s) && !subjects().includes(s)) : [])];
      list = `<div class="chips chips--subjects" role="group" aria-label="Subjects">${shown.map(s => `<button type="button" class="chip" data-act="subject" data-id="${esc(s)}" aria-pressed="${subjects().includes(s)}">${esc(s.replace(/^AP /, ''))}</button>`).join('')}</div>`;
    }
    const of = has() ? E.assessor(p) : null, fit = of ? E.list.filter(c => A.standing(of(c)).kind === 'fits').length : 0;
    return `<div class="wrap">${top}${list}${moreSubjects ? '' : btn('more-subjects', 'More subjects', { kind: 'link' })}</div>
      <div class="dock" aria-live="polite">${of ? `<span><strong>${fit}</strong> courses fit</span>${go('answer', 'See which', 'main')}` : `<span>${subjects().length ? 'One more to see courses' : 'Pick two or more'}</span>`}</div>`;
  }

  /* ─── What the subjects do ─── */
  function swap(p, w) {
    const { years } = E.planning(), pool = (COMMON[p.qualificationSystem] ?? []).filter(s => !(s === 'Further Mathematics' && !p.subjects.includes('Mathematics')));
    if ((years != null && years < 2) || p.qualificationSystem === 'IB') return null;
    const add = E.additions(p, pool)[0];
    if (!add) return null;
    const out = p.subjects.length >= 3 ? w.without.at(-1).subject : null, next = [...p.subjects.filter(s => s !== out), add.subject], d = E.difference(p, { ...p, subjects: next });
    return d.opens.length > d.onlyA.length ? { title: out ? `${add.subject} instead of ${out}` : `Add ${add.subject}`, next, d } : null;
  }
  function answer() {
    if (!has()) return check();
    const p = me(), of = E.assess, f = E.fields(of), w = E.weights(p), key = w.without[0], change = swap(p, w), came = /^course:/.test(p.arrivedFrom ?? '') ? E.byId(p.arrivedFrom.slice(7)) : null;
    const total = k => f.reduce((s, x) => s + x[k].length, 0), y = Number(E.today.slice(0, 4));
    return `<div class="wrap">${tabs('answer')}<h1 class="h1--long">${esc(and(subjects()))}</h1><p class="under">${go('check', 'Change', 'link')}</p>
      ${came ? `<ul class="rows rows--lead">${row(came, of, { save: true })}</ul>` : ''}
      <section class="finds">${key.courses.length ? `<button type="button" class="find" data-act="try-drop" data-id="${esc(key.subject)}"><strong>${esc(key.subject)} matters most</strong><span>Without it, ${n(key.courses.length, 'course')} stop fitting: ${esc(named(key.courses))}.</span></button>` : ''}
      ${change ? `<button type="button" class="find" data-act="try-set" data-id="${esc(change.next.join('|'))}"><strong>${esc(change.title)}</strong><span>${change.d.opens.length} more would fit: ${esc(named(change.d.opens))}. ${change.d.onlyA.length ? `${change.d.onlyA.length} would stop fitting.` : 'You’d lose none.'}</span></button>` : ''}</section>
      <h2>${total('fits')} courses fit your subjects</h2>
      <ul class="rows">${f.map(x => `<li class="row"><a class="row__go row__go--count" href="#courses" data-act="field-courses" data-id="${x.id}"><span class="row__name">${esc(x.name)}</span><span>${x.fits.length} of ${x.all.length}${x.missing.length ? `<span class="row__under">${x.missing.length} ruled out</span>` : ''}</span></a></li>`).join('')}</ul>
      <p class="fine">${total('check')} more have a rule to check. ${yearLine()}</p>
      ${E.planning().entryYear == null ? select('entry', 'When would you start university?', [['', 'Choose a year'], ...[1, 2, 3, 4].map(k => [y + k, y + k]), ['unsure', 'Not sure']], p.entryUnsure ? 'unsure' : '', { seen: true }) : ''}
      <div class="acts">${btn('try', 'Try a change', { kind: 'main' })}${go('deciding', 'Fields these lead to')}</div></div>`;
  }

  /* ─── What if: subjects and grades, one screen ─── */
  const start = () => ({ subjects: [...subjects()], predicted: me().predictedGrades && typeof me().predictedGrades === 'object' ? { ...me().predictedGrades } : me().predictedGrades });
  const reason = s => (s.need.length ? `${s.kind === 'missing' ? 'Needs' : s.why === 'level' ? 'Check the level of' : 'May need'} ${and(s.need)}` : s.why === 'choice' ? 'A choice of subjects to check' : 'A rule to check');
  function moved(title, list, why2, open = true) {
    if (!list.length) return '';
    const groups = new Map(); list.forEach(c => { const k = why2(c); groups.set(k, [...(groups.get(k) ?? []), c]); });
    return `<details class="moved"${open ? ' open' : ''}><summary>${esc(title)} <span>${list.length}</span></summary>${[...groups].sort((a, b) => b[1].length - a[1].length).map(([k, l]) => `<p>${k ? `<strong>${esc(k)}</strong>` : ''}${spread(l, 60).map(c => `<a href="#course-${c.id}">${esc(E.short(c))}</a>`).join('')}</p>`).join('')}</details>`;
  }
  const byField = c => field(c.category);
  function whatif() {
    if (!has()) return check();
    trial ??= start();
    const p = me(), sys = p.qualificationSystem, scale = S.GRADE_SCALES[sys] ?? [], next = { ...p, subjects: trial.subjects, predictedGrades: trial.predicted }, points = AltioraGradeScales.parsePoints(sys, trial.predicted), all = Object.keys(qualificationMappings[sys].subjects), rows = [...new Set([...subjects(), ...trial.subjects])];
    const graded = sys !== 'IB', d = E.difference(p, next), mine = E.saved(), changed = JSON.stringify([trial.subjects, trial.predicted]) !== JSON.stringify([start().subjects, start().predicted]);
    const left = `<section class="trial"><ul>${rows.map(s => { const on = trial.subjects.includes(s); return `<li${on ? '' : ' class="off"'}><span>${esc(s)}</span>${graded && on ? select('grade', `Grade in ${s}`, [['', 'Grade'], ...scale.map(g => [g, g])], trial.predicted?.[s], { id: s }) : ''}${btn(on ? 'drop' : 'keep', on ? 'Drop' : 'Keep', { id: s, kind: 'text', more: ` aria-label="${on ? 'Drop' : 'Keep'} ${esc(s)}"` })}</li>`; }).join('')}</ul>
      <div class="trial__more">${select('add', 'Add a subject', [['', 'Add a subject'], ...all.filter(s => !trial.subjects.includes(s)).map(s => [s, s])], '')}${graded ? '' : select('points', 'Predicted points', [['', 'Points'], ...Array.from({ length: 22 }, (_, i) => [45 - i, `${45 - i} points`])], points ?? '')}</div></section>`;
    const status = c => { const was = d.a(c), now = d.b(c), x = state(was).text, y = state(now), same = d.sa(c).kind === d.sb(c).kind && was.grades.state === now.grades.state; return `<li class="row"><a class="row__go" href="#course-${c.id}"><span class="row__name">${esc(E.uni(c))} <span>${esc(E.degree(c))}</span></span><span class="tone tone--${y.tone}">${esc(y.text)}</span>${same ? '' : `<span class="row__under">Was: ${esc(x)}</span>`}</a></li>`; };
    const right = `<section class="result" aria-live="polite">${mine.length ? `<h2>Your shortlist</h2><ul class="rows">${mine.map(status).join('')}</ul>` : ''}
      ${changed ? `${moved('Ruled out', d.noLonger, c => reason(d.sb(c)))}${moved('Opened up', d.opens, byField, d.opens.length < 13)}${moved('Grades now reach', d.up, byField, d.up.length < 13)}${moved('Grades fall short', d.down, byField, d.down.length < 13)}${moved('Now to check', d.toCheck, c => reason(d.sb(c)), d.noLonger.length === 0 && d.toCheck.length < 9)}
        ${[d.noLonger, d.opens, d.up, d.down, d.toCheck].some(l => l.length) ? '' : '<p>No course on Altiora changes.</p>'}<p class="fine">${n(d.same.length, 'course')} still fit. ${d.unknown.length} had a rule to check before and still do. ${yearLine()}</p>
        <div class="acts">${btn('use', 'Save to my profile')}${btn('reset', 'Reset', { kind: 'link' })}</div>` : mine.length ? '' : '<p>Change a subject or a grade.</p>'}</section>`;
    return `<div class="wrap">${tabs('answer')}<h1>Try a change</h1><div class="two">${left}${right}</div></div>`;
  }

  /* ─── Courses ─── */
  function courses() {
    const q = find.q.toLowerCase().split(/\s+/).filter(Boolean), of = E.assess, rank = { fits: 0, check: 1, missing: 2 };
    let list = E.list.filter(c => (!find.field || c.category === find.field) && (!find.country || c.country === find.country) && q.every(w => `${c.university} ${c.name} ${field(c.category)} ${E.COUNTRY[c.country]}`.toLowerCase().includes(w)));
    if (has()) { if (find.fit) list = list.filter(c => A.standing(of(c)).kind === 'fits' && of(c).grades.state !== 'below'); list = [...list].sort((a, b) => rank[A.standing(of(a)).kind] - rank[A.standing(of(b)).kind] || (of(a).grades.state === 'below') - (of(b).grades.state === 'below')); }
    return `<div class="wrap">${tabs('courses')}<h1 class="vh">Courses</h1><label class="search"><span class="vh">University or course</span><input type="search" id="q" data-act="q" placeholder="University or course" value="${esc(find.q)}" autocomplete="off"></label>
      <div class="filters">${select('f-field', 'Field', [['', 'Any field'], ...E.FIELDS], find.field)}${select('f-country', 'Country', [['', 'Any country'], ...Object.entries(E.COUNTRY)], find.country)}${has() ? `<button type="button" class="chip" data-act="f-fit" aria-pressed="${find.fit}">Fits me</button>` : ''}</div>
      <div id="found">${found(list)}</div></div>`;
  }
  const found = list => (list.length ? `<p class="fine">${n(list.length, 'course')}. ${yearLine()}</p><ul class="rows">${list.slice(0, find.max).map(c => row(c, E.assess, { save: true })).join('')}</ul>${list.length > find.max ? btn('more', `Show ${Math.min(20, list.length - find.max)} more`) : ''}`
    : `<p>Nothing here matches. Altiora has only checked ${E.list.length} courses, so it may still be open to you.</p>${finders()}${btn('clear', 'Clear filters', { kind: 'link' })}`);

  function course(id) {
    const c = E.byId(id);
    if (!c) return `<div class="wrap"><h1>That course isn’t here</h1>${go('courses', 'Find a course', 'main')}</div>`;
    const p = me(), blank = !p.qualificationSystem, a = blank ? E.assessor({ ...p, qualificationSystem: 'UK_A_Level', subjects: [] })(c) : E.assess(c), g = a.grades, s = a.subjects, recs = E.records(c), need = recs.find(r => r.category === 'subjectPrerequisites')?.entry?.items ?? [];
    const by = k => a.extras.filter(e => e.kind === k), tests = by('test'), life = E.position().life, app = S.getJourney().applications[c.id] ?? {}, y = E.planning().entryYear, on = isSaved(id);
    const facts = [
      ['Grades', g.offer ? `${g.boundary ? 'Indicative ' : ''}${g.asks ?? g.offer}${g.named.length ? `, with ${and(g.named.map(x => `${x.need} in ${x.subject}`))}` : ''}${blank ? ' at A-level' : ''}` : g.reason === 'whole' ? 'No set grades. The whole application is read.' : 'Not checked for your qualification', grades() && g.offer ? `You: ${grades()}` : '', g.state === 'below' ? 'caution' : g.state === 'meets' ? 'ok' : ''],
      ['Subjects', has() ? why(a) || (s.state === 'none-listed' ? 'None required' : 'You have what it requires') : need.length ? need.slice(0, 2).join('. ') : 'See the official page', s.preferred.length ? `Also prefers ${and(s.preferred)}` : '', '', has() ? state(a.grades.state === 'below' ? { ...a, grades: { ...g, state: 'unknown' } } : a).tone : ''],
      ...(tests.length ? [['Test', and(tests.map(e => `${e.name}${e.optional ? ' (optional)' : ''}`)), tests.map(e => life.tests[e.name]?.line).filter(Boolean).join(' ')]] : []),
      ...(by('interview').length ? [['Interview', by('interview').map(e => e.text).join(' '), '']] : []),
    ];
    const extra = [...by('portfolio'), ...by('condition'), ...by('language')].map(e => `<li>${esc(e.text)}</li>`).join('');
    return `<div class="wrap wrap--read"><h1>${esc(E.degree(c))}</h1><p class="under">${esc(c.university)}, ${esc(E.COUNTRY[c.country])}</p>
            <dl class="facts">${facts.map(([t, v, u, k = '', kv = '']) => `<div><dt>${t}</dt><dd>${kv ? `<span class="tone--${kv}">${esc(v)}</span>` : esc(v)}${u ? `<span${k ? ` class="tone--${k}"` : ''}>${esc(u)}</span>` : ''}</dd></div>`).join('')}</dl>
      <p class="fine">For ${a.confidence.forYear ?? E.cycle} entry${y && y !== E.cycle ? `. ${y} isn’t checked yet` : ''}. ${a.confidence.level === 'verified' ? 'Verified' : a.confidence.level === 'partly' ? 'Partly verified' : 'Not verified'}${a.confidence.lastChecked ? `, ${day(a.confidence.lastChecked)}` : ''}.${E.url(c) ? ` <a class="link" href="${esc(E.url(c))}" target="_blank" rel="noopener">Official page</a>` : ''}</p>
      ${extra ? `<details class="moved"><summary>Also asks for</summary><ul class="plain">${extra}</ul></details>` : ''}
      ${on && E.planning().years === 0 ? `<div class="filters">${select('app', 'Application', [['', 'Not sent'], ['submitted', 'Sent'], ['not-applying', 'Not applying']], app.status, { id, seen: true })}${app.status === 'submitted' ? select('decision', 'Answer', [['', 'Waiting'], ['offer', 'Offer'], ['conditional', 'Offer with conditions'], ['rejected', 'No place'], ['waitlist', 'Waiting list']], app.decision, { id, seen: true }) : ''}</div>` : ''}
      <div class="acts">${has() ? (on ? '' : btn('save', 'Save to shortlist', { id, kind: 'main' })) : btn('against', 'Check my subjects', { id, kind: 'main' })}${has() ? btn('try', 'Try a change', { kind: on ? 'main' : '' }) : on ? '' : btn('save', 'Save', { id })}${on ? btn('unsave', 'Remove', { id, kind: 'link' }) : ''}</div></div>`;
  }

  /* ─── Still deciding ─── */
  const need = id => { const all = E.inField(E.list, id), by = {}; all.forEach(c => (c.requirements?.essential ?? []).forEach(k => { by[k] = (by[k] ?? 0) + 1; })); return Object.entries(by).filter(([, k]) => k >= all.length * 0.4).sort((a, b) => b[1] - a[1]).map(([k]) => k.replace('Mathematics_Standard', 'Mathematics').replace('Mathematics_Advanced', 'Further Mathematics').replace(/_/g, ' ')); };
  let _best = { key: '', value: null };
  function keepOpen(ids, sys) {
    const key = `${ids}|${sys}`;
    if (_best.key === key) return _best.value;
    const pool = sys === 'IB' ? COMMON.IB.slice(0, 11).map(s => `${s} HL`) : COMMON[sys], groups = ids.map(f => E.inField(E.list, f)), p = { ...me(), qualificationSystem: sys, predictedGrades: null };
    const count = l => { const of = E.assessor({ ...p, subjects: l }); return groups.map(g => g.filter(c => A.standing(of(c)).kind === 'fits').length); };
    const score = k => Math.min(...k.map((x, i) => x / groups[i].length)) * 1000 + k.reduce((a, b) => a + b, 0) / 1000;
    let best = null;
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) {
      const l = [pool[i], pool[j], pool[k]];
      if (l.includes('Further Mathematics') && !l.includes('Mathematics')) continue;
      const got = count(l), s = score(got);
      if (!best || s > best.s) best = { l, got, s };
    }
    // Leave out a subject that adds nothing: that place is the student's own choice.
    for (const s of [...best.l].reverse()) { if (s === 'Mathematics' && best.l.includes('Further Mathematics')) continue; const l = best.l.filter(x => x !== s); if (l.length && String(count(l)) === String(best.got)) best.l = l; }
    _best = { key, value: { list: best.l, free: 3 - best.l.length, less: best.l.includes('Further Mathematics') ? count(best.l.filter(x => x !== 'Further Mathematics')) : null, got: ids.map((f, i) => ({ id: f, fits: best.got[i], all: groups[i].length })) } };
    return _best.value;
  }
  const art = id => ({ sciences: 'natural-sciences' })[id] ?? id;
  const ideas = () => { try { return { liked: [], kept: [], ...JSON.parse(localStorage.getItem('ideas')) }; } catch { return { liked: [], kept: [] }; } };
  const setIdeas = x => localStorage.setItem('ideas', JSON.stringify({ ...ideas(), ...x }));
  const low = t => (/^(Middle|Greece)/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)), like = k => low(IDEAS.LIKES.find(x => x[0] === k)[1]);
  const inIdea = i => IDEAS.courses(i, E.list);
  // Three separate things, never one score: what they like, what their subjects allow, and what grades are asked for.
  const keeper = i => { const on = ideas().kept.includes(i.id); return btn('keep-idea', on ? 'Kept' : 'Keep', { id: i.id, kind: 'text', more: ` aria-pressed="${on}" aria-label="${on ? 'Kept' : 'Keep'}: ${esc(i.name)}"` }); };
  const ideaRow = x => { const k = inIdea(x.i).length; return `<li class="row"><a class="row__go row__go--idea" href="#field-${x.i.id}"><span class="row__name">${esc(x.i.name)}</span><span class="row__text">${esc(x.i.line)}</span><span class="row__under">${k ? `${n(k, 'course')} here` : 'Not checked here yet'}</span></a>${keeper(x.i)}</li>`; };
  const links = l => `<p class="index">${l.map(i => `<a href="#field-${i.id}">${esc(i.name)}</a>`).join('')}</p>`;
  const finders = () => `<p class="index">${IDEAS.FINDERS.map(([where, name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name}, ${where}</a>`).join('')}</p>`;
  function deciding() {
    const { liked, kept } = ideas(), mine = has() ? subjects() : [], ranked = IDEAS.rank(liked, mine).filter(x => !kept.includes(x.i.id)), two = liked.length > 1, first2 = x => (two ? x.liked.length > 1 : x.i.likes.length === 1), max = allIdeas ? ranked.length : 6, here = kept.map(IDEAS.byId).filter(Boolean);
    const sys = me().qualificationSystem ?? 'UK_A_Level', open = [...new Set(here.map(i => (typeof i.here === 'string' ? i.here : inIdea(i)[0]?.category)).filter(Boolean))].slice(0, 3), r = open.length ? keepOpen(open, sys) : null;
    return `<div class="wrap">${tabs('deciding')}<h1>What do you like?</h1>
      <div class="chips" role="group" aria-label="What do you like?">${IDEAS.LIKES.map(([id, t]) => `<button type="button" class="chip" data-act="like" data-id="${id}" aria-pressed="${liked.includes(id)}">${t}</button>`).join('')}</div>
      ${here.length ? `<section class="keep"><h2>Kept</h2><ul class="rows">${here.map(i => ideaRow({ i, liked: i.likes.filter(k => liked.includes(k)), uses: [] })).join('')}</ul>
        ${r ? `<h3>${esc(and(r.list))}${r.free ? `, plus ${r.free === 1 ? 'one' : 'two'} you enjoy` : ''}</h3><p>${open.length > 1 ? 'Keeps the most open' : 'Keeps it widest open'}: ${esc(and(r.got.map(x => `${x.fits} of ${x.all} ${field(x.id).toLowerCase()} courses`)))}.${r.less ? ` Without Further Mathematics: ${and(r.less.map(String))}.` : ''}</p>
        <div class="acts">${btn('take', 'Look at this combination', { id: r.list.join('|'), kind: 'main' })}${mine.length ? '' : select('sys', 'Qualification', SYSTEMS, sys)}</div>` : ''}</section>` : ''}
      <div aria-live="polite">${ranked.length ? `<section>${(liked.length ? [[two ? 'Where they meet' : 'Straight into it', ranked.filter(first2)], [two ? 'One of them' : 'Mixed with something else', ranked.filter(x => !first2(x))]] : [[`From ${and(mine)}`, ranked]]).filter(([, l]) => l.length).map(([t, l]) => `<h2>${esc(t)}</h2><ul class="rows">${l.slice(0, max).map(ideaRow).join('')}</ul>`).join('')}${!allIdeas && ranked.length > 12 ? btn('all-ideas', `Show all ${ranked.length}`) : ''}</section>` : ''}</div>
      ${ranked.length ? `<details class="moved"><summary>Every field <span>${IDEAS.list.length}</span></summary>${IDEAS.GROUPS.map(([t, l]) => `<h3>${t}</h3>${links(l)}`).join('')}</details>` : IDEAS.GROUPS.map(([t, l]) => `<section class="group"><h2>${t}</h2>${links(l)}</section>`).join('')}
      <p class="fine">Universities teach many more. Altiora has only checked ${E.list.length} courses, so one that isn’t here may still be open to you.</p>${finders()}</div>`;
  }
  const first = (t, k = 1) => String(t ?? '').replace(/\*\*[^*]*\*\*\s*/g, '').split(/(?<=[.!?])\s+/).slice(0, k).join(' ');
  function fieldPage(id) {
    const i = IDEAS.byId(id);
    if (!i) return deciding();
    const { liked } = ideas(), all = inIdea(i), whole = typeof i.here === 'string', f = whole ? fieldProfiles[art(id)] ?? fieldProfiles[id] : null, k = whole ? need(id) : [], ok = has(), of = ok ? E.assess : null, kind = x => all.filter(c => A.standing(of(c)).kind === x).length, g = grades(), state2 = x => all.filter(c => of(c).grades.state === x).length;
    const match = i.likes.filter(x => liked.includes(x)), uses = i.uses.filter(u => subjects().some(s => s.includes(u))), tests = all.filter(c => (of ?? E.assessor({ ...me(), qualificationSystem: 'UK_A_Level', subjects: [] }))(c).extras.some(e => e.kind === 'test' && !e.optional)).length;
    const facts = [
      ['What you like', match.length ? cap(and(match.map(like))) : liked.length ? `Closer to ${and(i.likes.map(like))}` : 'Not known yet', ''],
      ['Your subjects', !ok ? 'Not known yet' : all.length ? [kind('fits') && `${kind('fits')} of ${all.length} courses fit`, kind('check') && `${kind('check')} to check`, kind('missing') && `${kind('missing')} ruled out`].filter(Boolean).join(', ') : uses.length ? `Builds on your ${and(uses)}` : 'No entry rules checked here yet', k.length ? `Often required: ${and(k)}` : ok && uses.length && !all.length ? 'No entry rules checked here yet' : ok ? '' : `Builds on ${and(i.uses)}`],
      ['Your grades', !all.length || !g ? 'Not known yet' : [state2('meets') && `${state2('meets')} ask for ${g} or less`, state2('below') && `${state2('below')} ask for more`].filter(Boolean).join(', ') || 'Not known yet', tests ? `${tests} of ${all.length} need an admissions test` : ''],
      ...(f ? [['Not like school', first(f.degreeVsSchool), '']] : []),
    ];
    const near = IDEAS.list.filter(x => x !== i).map(x => ({ x, s: x.likes.filter(l => i.likes.includes(l)).length * 2 + x.uses.filter(u => i.uses.includes(u)).length })).sort((a, b) => b.s - a.s).slice(0, 5).map(x => x.x);
    const some = ok ? [...all].sort((a, b) => ['fits', 'check', 'missing'].indexOf(A.standing(of(a)).kind) - ['fits', 'check', 'missing'].indexOf(A.standing(of(b)).kind)) : all;
    return `<div class="wrap wrap--read">${tabs('deciding')}${whole ? `<img class="art" src="../../images/fields/${art(id)}.webp" alt="" width="720" height="450">` : ''}<h1>${esc(i.name)}</h1><p class="lead">${esc(i.line)}</p>
      <dl class="facts">${facts.map(([t, v, u]) => `<div><dt>${t}</dt><dd>${esc(v)}${u ? `<span>${esc(u)}</span>` : ''}</dd></div>`).join('')}</dl>
      <div class="acts">${btn('keep-idea', ideas().kept.includes(id) ? 'Kept' : 'Keep', { id, kind: 'main', more: ` aria-pressed="${ideas().kept.includes(id)}"` })}${ok ? '' : go('check', 'Add my subjects')}${liked.length ? '' : go('deciding', 'Say what I like', 'link')}</div>
      ${all.length ? `<section><h2>${n(all.length, 'course')} here</h2><ul class="rows">${spread(some, 5).map(c => row(c, E.assess, { save: true })).join('')}</ul>${all.length > 5 && whole ? btn('field-courses', `See all ${all.length}`, { id }) : ''}<p class="fine">Other universities teach it too.</p>${finders()}</section>` : `<section><h2>Courses not checked here yet</h2><p>Universities do teach it. Search:</p>${finders()}</section>`}
      <section><h2>Close to it</h2>${links(near)}</section></div>`;
  }

  /* ─── My shortlist ─── */
  function shortlist() {
    const mine = E.saved();
    if (!mine.length) return `<div class="wrap"><h1>My shortlist</h1><p>No courses saved yet.</p><div class="acts">${go(has() ? 'answer' : 'check', has() ? 'See what fits' : 'Check my subjects', 'main')}${go('courses', 'Find a course', 'link')}</div></div>`;
    const of = E.assess, g = grades(), count = f => mine.filter(f).length, above = count(c => of(c).grades.state === 'below'), within = count(c => of(c).grades.state === 'meets'), bad = count(c => of(c).subjects.state === 'missing');
    const { years } = E.planning(), apps = S.getJourney().applications, close = years === 0 && Object.values(apps).some(a => a.status === 'submitted') ? null : E.closer(mine);
    const sent = mine.some(c => apps[c.id]?.status === 'submitted'), says = sent ? [] : [above ? `${above === mine.length && above > 1 ? (above === 2 ? 'Both ask' : `All ${above} ask`) : `${above} ${above === 1 ? 'asks' : 'ask'}`} for more than ${g}` : '', within ? `${within} within ${g}` : '', bad ? `${bad} may need another subject` : ''].filter(Boolean);
    const offer = ap => (ap?.decision ? { offer: 'Offer', conditional: 'Offer with conditions', rejected: 'No place', waitlist: 'Waiting list' }[ap.decision] : ap?.status === 'submitted' ? 'Sent, waiting' : ap?.status === 'not-applying' ? 'Not applying' : years === 0 ? 'Not sent' : '');
    const todo = c => [offer(apps[c.id]), ...(apps[c.id]?.status === 'submitted' ? [] : of(c).extras.filter(e => ['test', 'interview'].includes(e.kind) && !e.optional).map(e => (e.kind === 'test' ? e.name : 'interview')))].filter(Boolean).join(' · ');
    const alt = close ? [...new Map([close.list[0], close.list.find(x => x.country === close.target.country)].filter(Boolean).map(x => [x.id, x])).values()] : [];
    return `<div class="wrap"><h1>My shortlist</h1>${says.length ? `<p class="lead">${esc(cap(says.join(', ')))}.</p>` : ''}
      <ul class="rows">${mine.map((c, i) => `<li class="row"><a class="row__go" href="#course-${c.id}"><span class="row__name">${esc(E.uni(c))} <span>${esc(E.degree(c))}</span></span>${apps[c.id]?.status === 'submitted' ? `<span class="tone tone--${/offer|conditional/.test(apps[c.id].decision) ? 'ok' : 'plain'}">${esc(offer(apps[c.id]))}</span>${/rejected/.test(apps[c.id].decision) ? '' : `<span class="row__under">${esc(state(of(c)).text)}</span>`}` : `${line(of(c))}${todo(c) ? `<span class="row__under">${esc(todo(c))}</span>` : ''}`}</a>${i ? `<button type="button" class="up" data-act="up" data-id="${c.id}" aria-label="Move ${esc(E.short(c))} up">↑</button>` : ''}</li>`).join('')}</ul>
      ${sent ? '' : `<p class="fine">${yearLine()}</p>`}
      <div class="acts">${mine.length > 1 ? go('versus', 'Compare', sent ? '' : 'main') : ''}${years === 0 && close == null ? '' : btn('try', g ? 'Try other grades' : 'Try a change')}${go('courses', 'Find another', 'link')}</div>
      ${g ? '' : gradeForm()}
      ${alt.length ? `<section><h2>Closer to ${esc(g)}</h2><p>Same field as ${esc(E.short(close.target))}.</p><ul class="rows">${alt.map(x => row(E.byId(x.id), of, { save: true, under: A.tradeoffs(E.wrap(close.target), x).filter(t => !/^Asks for/.test(t)).slice(0, 1).join('') || E.COUNTRY[x.country] })).join('')}</ul></section>` : ''}</div>`;
  }
  function gradeForm() {
    const p = me(), sys = p.qualificationSystem, scale = S.GRADE_SCALES[sys] ?? [];
    if (!sys || !subjects().length) return '';
    return `<fieldset class="grades"><legend>Predicted grades</legend>${sys === 'IB' ? select('my-points', 'Total points', [['', 'Points'], ...Array.from({ length: 22 }, (_, i) => [45 - i, `${45 - i} points`])], AltioraGradeScales.parsePoints(sys, p.predictedGrades) ?? '', { seen: true })
      : subjects().map(s => select('my-grade', s, [['', 'Not yet'], ...scale.map(g => [g, g])], p.predictedGrades?.[s], { id: s, seen: true })).join('')}</fieldset>`;
  }
  function versus() {
    const mine = E.saved();
    if (mine.length < 2) return shortlist();
    pair = [pair[0], pair[1]].map((id, i) => (mine.some(c => c.id === id) ? id : mine[i].id)); if (pair[0] === pair[1]) pair[1] = mine.find(c => c.id !== pair[0]).id;
    const [x, y] = pair.map(E.byId), facts = c => { const a = E.assess(c), k = t => a.extras.filter(e => e.kind === t); return { 'Asks for': a.grades.asks ?? a.grades.offer ?? 'No set grades', 'Named grades': and((a.grades.named ?? []).map(v => `${v.need} in ${v.subject}`)) || 'None', 'Your subjects': why(a) || 'Fit', Test: and(k('test').map(e => e.name)) || 'None', Interview: k('interview').length ? k('interview')[0].text : 'None listed', Country: E.COUNTRY[c.country], Checked: `${a.confidence.level === 'verified' ? 'Verified' : 'Partly verified'} for ${a.confidence.forYear}` }; };
    const fx = facts(x), fy = facts(y), keys = Object.keys(fx), diff = keys.filter(k => fx[k] !== fy[k]), same = keys.filter(k => fx[k] === fy[k]), tr = k => `<tr><th scope="row">${k}</th><td>${esc(fx[k])}</td><td>${esc(fy[k])}</td></tr>`;
    const head = i => (mine.length > 2 ? select('pair', `Course ${i + 1}`, mine.map(c => [c.id, E.short(c)]), pair[i], { id: String(i) }) : esc(E.short([x, y][i])));
    return `<div class="wrap"><p class="under">${go('shortlist', 'My shortlist', 'link')}</p><h1>Differences</h1><table class="versus"><thead><tr><td></td><th scope="col">${head(0)}</th><th scope="col">${head(1)}</th></tr></thead><tbody>${diff.map(tr).join('') || '<tr><td colspan="3">Nothing Altiora records is different.</td></tr>'}</tbody></table>
      ${same.length ? `<details class="moved"><summary>The same for both</summary><dl class="facts">${same.map(k => `<div><dt>${k}</dt><dd>${esc(fx[k])}</dd></div>`).join('')}</dl></details>` : ''}</div>`;
  }

  /* ─── My plan ─── */
  // Dates for a sitting that closed without them are left out.
  const relevant = (P, l) => l.filter(d => !(d.kind.startsWith('test') && Object.values(P.life.tests).some(t => d.title.startsWith(t.test) && t.missedFor?.length && d.date < t.sitFrom)));
  const LEAD = { reference: ['ref', 'I’ve asked'], submit: ['sent', 'I’ve sent it'] };
  function plan() {
    const P = E.position(), w = E.week(P), y = P.entryYear, mine = E.saved();
    const head = `<p class="under">${esc([me().yearGroup, sayYear(y)].filter(Boolean).join(' · '))}</p>`, bar = `<div class="tabs" role="navigation" aria-label="My plan"><a href="#plan" aria-current="page">This week</a><a href="#journey">Full journey</a></div>`;
    if (!mine.length && !w.own.length && !w.questions.length) return `<div class="wrap">${head}<h1>My plan</h1><p>${y == null ? 'Your plan starts with a course and the year you’d begin.' : 'Save a course and its dates appear here.'}</p><div class="acts">${go(has() ? 'answer' : 'check', has() ? 'See what fits' : 'Check my subjects', 'main')}${y == null ? '' : go('journey', 'Full journey', 'link')}</div>${strip()}</div>`;
    const missed = Object.values(P.life.tests).filter(t => t.missedFor?.length), booked = Object.values(P.life.tests).filter(t => t.stage === 'registered');
    const note = missed.map(t => `<section class="note"><h2>${esc(t.name)}</h2><dl class="facts"><div><dt>Closed</dt><dd>${esc(and(t.missedFor.map(x => x.name)))}<span>Registration ended ${day(t.missedFor[0].closes)}. Ask the university before you count it out.</span></dd></div>${t.open.length ? `<div><dt>Still open</dt><dd>${esc(and(t.open.map(x => x.name)))}<span>Register by ${day(t.closes)}. Sit it ${esc(t.sitting)}.</span></dd></div>` : ''}</dl><a class="link" href="${esc(t.link.url)}" target="_blank" rel="noopener">${esc(t.link.label)}</a></section>`).join('') + booked.map(t => `<p class="lead">${esc(t.name)}: ${esc(t.line.replace('You’re registered. The next sitting is', 'your sitting is'))}</p>`).join('');
    const q = w.questions[0], sorted = [...w.due].sort((a, b) => (a.tasks[0].type === 'submit' ? -1 : 0) - (b.tasks[0].type === 'submit' ? -1 : 0)), lead = q ? null : sorted[0] ?? null, rest = q ? sorted : sorted.slice(1);
    const acts = c => { const t = c.tasks[0], [k, l] = LEAD[t.type] ?? ['done', 'Done']; return btn('step', l, { id: `${k}|${c.key}`, kind: c === lead ? 'lime' : 'text' }); };
    const top = q ? `<section class="focus"><h2>${esc(q.text)}</h2><p>${esc(q.why)}</p><div class="acts">${q.options.map((o, i) => btn('reply', o.label, { id: `${q.id}|${o.value}`, kind: i ? 'light' : 'lime' })).join('')}</div></section>`
      : lead ? `<section class="focus"><h2>${esc(lead.title)}</h2><p>${esc(lead.short ?? lead.why)}</p><div class="acts">${acts(lead)}${lead.tasks[0].type === 'submit' || lead.tasks[0].type === 'draft' ? go('statement', 'Personal statement', 'light') : ''}</div></section>` : '';
    const dates = relevant(P, w.dates), nextUp = P.life.milestones.filter(m => !m.done && m.from > E.today && m.id !== 'first-courses').sort((a, b) => a.from.localeCompare(b.from))[0];
    const quiet = !top && !w.own.length ? `<section class="quiet"><h1>Nothing needs you this week.</h1>${nextUp ? `<p>Next: ${esc(nextUp.title.charAt(0).toLowerCase() + nextUp.title.slice(1))}, ${esc(nextUp.when)}. Come back then, or when your grades or ideas change.</p>` : ''}<img src="../../images/campus/lakeside.webp" alt="" loading="lazy"></section>` : '';
    return `<div class="wrap">${head}${quiet ? bar + quiet : `<h1 class="vh">My plan</h1>${bar}${top}`}${note}
      ${rest.length || w.own.length ? `<ul class="rows">${rest.map(c => `<li class="row"><div class="row__go"><span class="row__name">${esc(c.title)}</span><span class="row__under">${esc(c.short ?? c.why)}</span></div>${acts(c)}</li>`).join('')}${w.own.map(i => `<li class="row"><div class="row__go"><span class="row__name">${esc(i.text)}</span><span class="row__under">Yours, by ${day(i.dueDate)}</span></div>${btn('own-done', 'Done', { id: i.id, kind: 'text' })}</li>`).join('')}</ul>` : ''}
      ${dates.length ? `<h2>Dates</h2><ul class="rows">${dates.map(d => `<li class="row"><div class="row__go"><span class="row__name">${esc(d.title)}</span><span>${day(d.date)}${d.time ? `, ${esc(d.time)}` : ''}<span class="row__under">${cap(near(d.date))}${d.sourceType === 'official' ? '. Official' : '. Yours'}</span></span></div></li>`).join('')}</ul>` : ''}${strip()}</div>`;
  }
  const older = () => { const items = S.getPlanItems().filter(i => KEEP[i.type] === 'retired'), p = me(); return { items, marks: p.gradeLog ?? [], projects: p.projects ?? [], notes: p.notes ?? '' }; };
  function strip() {
    const o = older(), k = o.items.length + o.marks.length + o.projects.length, uk = E.saved().some(c => c.country === 'UK') && (E.planning().years ?? 9) <= 1;
    const links = [uk ? go('statement', 'Personal statement', 'link') : '', k ? go('older', 'Earlier steps and records', 'link') : ''].filter(Boolean).join('');
    return `${links ? `<p class="strip">${links}</p>` : ''}<details class="moved"><summary>Add your own</summary><form class="own" data-form="own"><label for="own">What</label><input id="own" maxlength="120" autocomplete="off"><label for="ownDate">By</label><input id="ownDate" type="date" min="${E.today}"><button type="submit" class="btn">Add</button></form></details>`;
  }
  function journey() {
    const P = E.position(), w = E.week(P), SURE = { official: 'Official', student: 'Yours', typical: '' };
    const list = [...P.life.milestones].filter(m => !(m.id === 'first-courses')), done = list.filter(m => m.done), ahead = list.filter(m => !m.done), years = [...new Set(ahead.map(m => m.from.slice(0, 4)))];
    const span = m => (m.sure === 'typical' ? cap(m.when.replace(/^usually /, '')).replace(/ (\d{4})(?= to)/, (_, y2) => (m.from.slice(0, 4) === m.to.slice(0, 4) ? '' : ` ${y2}`)).replace(m.from.slice(0, 4) === m.to.slice(0, 4) ? ` ${m.from.slice(0, 4)}` : '\u0000', '') : new Date(`${m.from}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }));
    return `<div class="wrap"><p class="under">${esc([me().yearGroup, sayYear(P.entryYear)].filter(Boolean).join(' · '))}</p><h1 class="vh">Full journey</h1><div class="tabs" role="navigation" aria-label="My plan"><a href="#plan">This week</a><a href="#journey" aria-current="page">Full journey</a></div>
      ${ahead.length ? years.map(y => `<section class="year"><h2>${y}</h2><ol>${ahead.filter(m => m.from.startsWith(y)).map(m => `<li><span>${esc(span(m))}</span><span>${esc(m.title)}${SURE[m.sure] ? `<small>${SURE[m.sure]}</small>` : ''}</span></li>`).join('')}</ol></section>`).join('') : `<p>Choose the year you’d start university.</p>${go('profile', 'Set my year', 'main')}`}
      ${ahead.some(m => m.sure === 'typical') ? '<p class="fine">Months are the usual ones until a date is marked official.</p>' : ''}
      ${w.later.length ? `<details class="moved"><summary>Any time before then <span>${w.later.length}</span></summary><ul class="plain">${w.later.map(c => `<li><strong>${esc(c.title)}.</strong> ${esc(c.short ?? c.why)}</li>`).join('')}</ul></details>` : ''}
      ${done.length ? `<details class="moved"><summary>Done <span>${done.length}</span></summary><ul class="plain">${done.map(m => `<li>${esc(m.title)}</li>`).join('')}</ul></details>` : ''}</div>`;
  }
  const QUESTIONS = [['q1', 'Why do you want to study this course or subject?'], ['q2', 'How have your qualifications and studies helped you to prepare for this course or subject?'], ['q3', 'What else have you done to prepare outside of education, and why are these experiences useful?']];
  const lengths = () => { const d = S.getStatementDrafts(), k = QUESTIONS.map(([q]) => (d[q] ?? '').length); return { each: k, all: k.reduce((a, b) => a + b, 0) }; };
  const counts = () => { const l = lengths(), low = l.each.map((k, i) => (k < 350 ? i + 1 : 0)).filter(Boolean); return `${l.all} of 4,000 characters.${low.length ? ` ${low.length === 1 ? `Answer ${low[0]} is` : `Answers ${and(low.map(String))} are`} under the 350 minimum.` : ''}`; };
  function statement() {
    const d = S.getStatementDrafts(), st = S.getAchievements();
    return `<div class="wrap wrap--read"><h1>Personal statement</h1><p class="fine" id="count">${counts()}</p>${QUESTIONS.map(([q, t]) => `<label class="write"><span>${esc(t)}</span><textarea data-act="draft" data-id="${q}" rows="6">${esc(d[q] ?? '')}</textarea></label>`).join('')}
      ${st.length ? `<h2>Your experiences</h2><ul class="plain">${st.map(a => `<li><strong>${esc(a.title)}</strong> ${esc([a.whatIDid ?? a.description, a.whatItTaught].filter(Boolean).join('. '))}</li>`).join('')}</ul>` : ''}</div>`;
  }
  function olderPage() {
    const o = older(), kept = o.items.length + o.marks.length + o.projects.length;
    return `<div class="wrap wrap--read"><h1>Earlier steps and records</h1>${kept ? `<p>Kept as you left them. None come back as tasks, and all are in your plan file.</p>` : '<p>Nothing here.</p>'}
      ${o.items.length ? `<h2>Steps</h2><ul class="plain">${o.items.map(i => `<li>${esc(i.text)}${i.done ? ' (done)' : ''}</li>`).join('')}</ul>` : ''}${o.marks.length ? `<h2>Marks</h2><ul class="plain">${o.marks.map(m => `<li>${esc([m.subject, m.grade || (m.score != null ? `${m.score}/${m.outOf}` : ''), m.topic, day(m.date)].filter(Boolean).join(', '))}</li>`).join('')}</ul>` : ''}
      ${o.projects.length ? `<h2>Projects</h2><ul class="plain">${o.projects.map(x => `<li><strong>${esc(x.title)}</strong> ${esc([x.goal, ...(x.milestones ?? []).map(m => m.text)].filter(Boolean).join('. '))}</li>`).join('')}</ul>` : ''}${o.notes ? `<h2>Notes</h2><p>${esc(o.notes)}</p>` : ''}<div class="acts">${btn('export', 'Save my plan file')}</div></div>`;
  }
  function profile() {
    const p = me(), y = Number(E.today.slice(0, 4)), o = older();
    return `<div class="wrap wrap--read"><h1>Profile</h1><dl class="facts"><div><dt>Subjects</dt><dd>${esc(subjects().length ? and(subjects()) : 'None yet')} ${go('check', 'Change', 'link')}</dd></div></dl>${gradeForm()}
      ${select('entry', 'Starting university', [['', 'Choose a year'], ...[0, 1, 2, 3, 4].map(k => [y + k, y + k]), ['unsure', 'Not sure']], p.entryUnsure ? 'unsure' : E.planning().entryYear ?? '', { seen: true })}
      <h2>Your data</h2><p>Saved on this device only.</p><div class="acts">${btn('export', 'Save my plan file')}${o.items.length + o.marks.length + o.projects.length ? go('older', 'Earlier steps and records', 'link') : ''}</div></div>`;
  }

  /* ─── Frame ─── */
  const tabs = now => `<div class="tabs" role="navigation" aria-label="Explore">${[['answer', 'Subjects'], ['courses', 'Courses'], ['deciding', 'Fields']].map(([id, t]) => `<a href="#${id === 'answer' && !has() ? 'check' : id}"${now === id ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div>`;
  const VIEWS = { home, check, answer, whatif, courses, deciding, shortlist, versus, plan, journey, statement, older: olderPage, profile };
  const PLACE = { shortlist: 'shortlist', versus: 'shortlist', plan: 'plan', journey: 'plan', statement: 'plan', older: 'plan', profile: '' };
  const back = () => !!(S.getShortlist().length || S.getPlanItems().length);
  // Someone with a plan opens on it. Anyone else goes back to the last question they hadn't finished.
  const landing = () => (back() ? 'plan' : has() ? 'answer' : subjects().length || me().qualificationSystem ? 'check' : 'home');
  const route = () => { const h = location.hash.slice(1); return h || landing(); };
  function draw({ keep = false } = {}) {
    const r = route(), [, kind, id] = r.match(/^(course|field)-(.+)$/) ?? [], name = kind ?? (VIEWS[r] ? r : 'home'), place = PLACE[name] ?? 'explore', pub = name === 'home', at = document.activeElement, mark = keep && at?.dataset?.act ? [at.dataset.act, at.dataset.id ?? ''] : null;
    if (name !== 'whatif' && !keep) trial = name === 'course' ? trial : null;
    $('main').innerHTML = kind === 'course' ? course(id) : kind === 'field' ? fieldPage(id) : VIEWS[name]();
    document.body.dataset.view = name;
    $('bar').innerHTML = `<a class="logo" href="#${pub || !back() ? 'home' : 'plan'}"><svg viewBox="0 0 88 88" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M0 88 41 5l10 19-33 64zM32 88l26-51 26 51H65l-8-15-7 15z"/></svg>Altiora</a>${pub && !back() ? '' : `<nav aria-label="Main">${[['explore', has() ? 'answer' : 'check', 'Explore'], ['shortlist', 'shortlist', 'My shortlist'], ['plan', 'plan', 'My plan']].map(([p, to, t]) => `<a href="#${to}"${place === p && !pub ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`}${pub ? go('courses', 'Courses', 'link') : go('profile', 'Profile', 'link')}`;
    if (mark) [...$('main').querySelectorAll('[data-act]')].find(e => e.dataset.act === mark[0] && (e.dataset.id ?? '') === mark[1])?.focus({ preventScroll: true });
    if (!keep) { window.scrollTo(0, 0); if (at && at !== document.body) $('main').focus({ preventScroll: true }); }
  }
  let _said = 0;
  function say(text, back2 = null) { undo = back2; $('said').innerHTML = `<span>${esc(text)}</span>${back2 ? btn('undo', 'Undo', { kind: 'text' }) : ''}`; clearTimeout(_said); _said = setTimeout(() => { $('said').innerHTML = ''; }, 6000); }
  const to = h => { if (location.hash.slice(1) === h) draw(); else location.hash = h; };

  /* ─── The reviewer's strip ─── */
  const KEY = 'bench', bench = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
  function strap() {
    const b = bench(), s = STUDENTS.find(x => x.id === b.id) ?? STUDENTS[0];
    E.today = b.today ?? s.today;
    $('bench').innerHTML = `<span>Prototype</span>${select('student', 'Student', STUDENTS.map(x => [x.id, x.name]), s.id)}<label><span class="vh">Today</span><input type="date" data-act="today" value="${E.today}"></label>${btn('restart', 'Restart', { kind: 'text' })}`;
  }
  function load(id) {
    localStorage.removeItem('ideas'); allIdeas = false;
    const s = STUDENTS.find(x => x.id === id);
    localStorage.setItem(KEY, JSON.stringify({ id, today: s.today }));
    localStorage.removeItem(S.STORAGE_KEY); if (s.state) localStorage.setItem(S.STORAGE_KEY, JSON.stringify(s.state));
    if (s.drop) sessionDrop(s.drop);
    location.hash = s.open; location.reload();
  }
  const sessionDrop = d => localStorage.setItem('drop', d);

  /* ─── What the controls do ─── */
  const setTrial = f => { trial ??= start(); f(trial); draw({ keep: true }); };
  const setSubjects = l => { S.setProfile({ subjects: l }); };
  const setGrade = (s, v) => { const g = { ...(typeof me().predictedGrades === 'object' ? me().predictedGrades : null) }; if (v) g[s] = v; else delete g[s]; S.setProfile({ predictedGrades: Object.keys(g).length ? g : null }); draw({ keep: true }); };
  const CLICK = {
    system: id => { if (id !== me().qualificationSystem) S.setProfile({ qualificationSystem: id, subjects: [], predictedGrades: null }); draw({ keep: true }); },
    subject: id => { const l = subjects(), other = id.replace(/ HL$/, ' SL') === id ? id.replace(/ SL$/, ' HL') : id.replace(/ HL$/, ' SL'); setSubjects(l.includes(id) ? l.filter(s => s !== id) : [...l.filter(s => s !== other || other === id), id]); draw({ keep: true }); },
    'more-subjects': () => { moreSubjects = true; draw({ keep: true }); },
    example: () => { if (!me().qualificationSystem) S.setProfile({ qualificationSystem: 'UK_A_Level' }); to('check'); },
    against: id => { S.setProfile({ arrivedFrom: `course:${id}` }); to('check'); },
    'try-drop': id => { trial = start(); trial.subjects = trial.subjects.filter(s => s !== id); drawAt('whatif'); },
    'try-set': id => { trial = start(); trial.subjects = id.split('|'); drawAt('whatif'); },
    try: () => { trial = start(); drawAt('whatif'); },
    drop: id => setTrial(t => { t.subjects = t.subjects.filter(s => s !== id); }), keep: id => setTrial(t => { t.subjects = [...t.subjects, id]; }),
    reset: () => { trial = start(); draw({ keep: true }); },
    use: () => { const was = start(); setSubjects(trial.subjects); S.setProfile({ predictedGrades: trial.predicted }); trial = start(); say('Your subjects and grades are updated.', () => { setSubjects(was.subjects); S.setProfile({ predictedGrades: was.predicted }); trial = start(); }); draw({ keep: true }); },
    undo: () => { undo?.(); $('said').innerHTML = ''; draw({ keep: true }); },
    save: id => { S.addToShortlist(id); say(`${E.short(E.byId(id))} saved.`, () => S.removeFromShortlist(id)); draw({ keep: true }); },
    unsave: id => { const l = [...S.getShortlist()]; S.removeFromShortlist(id); say(`${E.short(E.byId(id))} removed.`, () => { S.addToShortlist(id); S.reorderTargets(l); }); draw({ keep: true }); },
    'field-courses': id => { find = { q: '', field: id, country: '', fit: false, max: 20 }; to('courses'); },
    'f-fit': () => { find.fit = !find.fit; draw({ keep: true }); }, more: () => { find.max += 20; draw({ keep: true }); }, clear: () => { find = { q: '', field: '', country: '', fit: false, max: 20 }; draw({ keep: true }); },
    like: id => { const { liked } = ideas(); allIdeas = false; setIdeas({ liked: liked.includes(id) ? liked.filter(x => x !== id) : [...liked, id] }); draw({ keep: true }); },
    'keep-idea': id => { const { kept } = ideas(); setIdeas({ kept: kept.includes(id) ? kept.filter(x => x !== id) : [...kept, id] }); draw({ keep: true }); },
    'all-ideas': () => { allIdeas = true; draw({ keep: true }); },
    take: id => { if (!me().qualificationSystem) S.setProfile({ qualificationSystem: 'UK_A_Level' }); setSubjects(id.split('|')); to(has() ? 'answer' : 'check'); },
    up: id => { S.moveTarget(id, -1); draw({ keep: true }); },
    reply: id => { const [q, v] = [id.slice(0, id.lastIndexOf('|')), id.slice(id.lastIndexOf('|') + 1)], x = E.position().life.questions.find(k => k.id === q); E.apply(x.options.find(o => o.value === v).effects); draw(); },
    step: id => { const [k, key] = [id.slice(0, id.indexOf('|')), id.slice(id.indexOf('|') + 1)], c = E.position().advice.all.find(x => x.key === key); if (k === 'sent') S.setApplication(c.targetIds, { status: 'submitted', on: E.today }); else { const t = c.tasks[0]; S.addPlanItems([{ key: t.key, type: t.type, text: t.text, addedOn: E.today, dueDate: E.today, area: c.area, targetIds: t.targetIds ?? [], params: t.params ?? {} }]); const it = S.getPlanItems().find(i => i.key === t.key); if (it) S.updatePlanItem(it.id, { done: true, doneOn: E.today }); } draw(); },
    'own-done': id => { S.updatePlanItem(id, { done: true, doneOn: E.today }); draw(); },
    export: () => { if (window.top !== window) { say('Saving a file is blocked in this preview.'); return; } const u = URL.createObjectURL(new Blob([JSON.stringify(S.exportBackup(), null, 2)], { type: 'application/json' })), a = Object.assign(document.createElement('a'), { href: u, download: S.backupFilename() }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); },
    restart: () => load(bench().id ?? 'new'),
  };
  const CHANGE = {
    student: (_, v) => load(v), today: (_, v) => { if (!v) return; localStorage.setItem(KEY, JSON.stringify({ ...bench(), today: v })); E.today = v; draw({ keep: true }); },
    entry: (_, v) => { S.setEntryYear(v === 'unsure' ? v : v ? Number(v) : null); draw({ keep: true }); },
    grade: (s, v) => setTrial(t => { t.predicted = { ...(t.predicted ?? {}) }; if (v) t.predicted[s] = v; else delete t.predicted[s]; }), points: (_, v) => setTrial(t => { t.predicted = v ? `${v}` : null; }),
    add: (_, v) => v && setTrial(t => { t.subjects = [...t.subjects, v]; }), 'my-grade': setGrade, 'my-points': (_, v) => { S.setProfile({ predictedGrades: v || null }); draw({ keep: true }); },
    'f-field': (_, v) => { find.field = v; find.max = 20; draw({ keep: true }); }, 'f-country': (_, v) => { find.country = v; find.max = 20; draw({ keep: true }); },
    sys: (_, v) => { if (v !== me().qualificationSystem) S.setProfile({ qualificationSystem: v, subjects: [], predictedGrades: null }); draw({ keep: true }); },
    pair: (i, v) => { const k = Number(i), o = 1 - k; if (pair[o] === v) pair[o] = pair[k]; pair[k] = v; draw({ keep: true }); },
    app: (id, v) => { S.setApplication([id], { status: v, on: v ? E.today : '' }); draw({ keep: true }); }, decision: (id, v) => { S.setApplication([id], { decision: v, decidedOn: v ? E.today : '' }); draw({ keep: true }); },
  };
  let holding = false;
  const drawAt = h => { holding = true; if (location.hash.slice(1) === h) { holding = false; draw({ keep: true }); window.scrollTo(0, 0); } else location.hash = h; };
  document.addEventListener('click', e => { const b = e.target.closest('button[data-act], a[data-act]'); if (!b || b.disabled) return; if (b.tagName === 'A') e.preventDefault(); CLICK[b.dataset.act]?.(b.dataset.id ?? ''); });
  document.addEventListener('change', e => { const f = CHANGE[e.target.dataset?.act]; if (f) f(e.target.dataset.id ?? '', e.target.value); });
  document.addEventListener('input', e => {
    const x = e.target;
    if (x.dataset?.act === 'q') { find.q = x.value; find.max = 20; const at = x.selectionStart; draw({ keep: true }); const again = $('q'); again.focus(); again.setSelectionRange(at, at); }
    if (x.dataset?.act === 'draft') { S.setStatementDraft(x.dataset.id, x.value); $('count').textContent = counts(); }
  });
  document.addEventListener('submit', e => { if (e.target.dataset.form !== 'own') return; e.preventDefault(); const t = $('own').value.trim(), d = $('ownDate').value || E.today; if (!t) return; S.addPlanItems([{ key: `own:${Date.now()}`, type: 'own', text: t, addedOn: E.today, dueDate: d, area: 'universities', origin: 'student' }]); draw(); });
  window.addEventListener('hashchange', () => { if (holding) { holding = false; draw({ keep: true }); window.scrollTo(0, 0); $('main').focus({ preventScroll: true }); } else draw(); });

  strap();
  const dropped = localStorage.getItem('drop'); if (dropped) { localStorage.removeItem('drop'); trial = start(); trial.subjects = trial.subjects.filter(s => s !== dropped); draw({ keep: true }); } else draw();
})();
