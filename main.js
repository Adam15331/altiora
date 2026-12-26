/* ═══════════════════════════════════════════════════════════════
 * Altiora — main.js: the screens of app.html.
 *
 *   Explore       check, answer, whatif, courses, course-<id>, deciding, fields, field-<id>
 *   My shortlist  shortlist, versus, interview-<course id>
 *   My plan       plan, statement, older
 *   Header        profile, share, summary
 *
 * Each function returns HTML, and the address after # says which one is open. Judgements come from advisor.js, which asks
 * course-assessment.js, target-comparison.js, lifecycle.js and counsel.js. What a student enters is kept only by state.js.
 * ═══════════════════════════════════════════════════════════════ */
/* global admissionTestInfo, AltioraSchoolGuidance, AltioraRoadmap, AltioraFields, AltioraAdvisor, AltioraPlanSteps, AltioraState, AltioraAssessment, AltioraRequirementRecords, AltioraGradeScales, AltioraDeadlines, AltioraCalendar, AltioraFirst, AltioraTools, qualificationMappings */
(() => {
  const S = AltioraState, E = AltioraAdvisor, A = AltioraAssessment, IDEAS = AltioraFields, KEEP = AltioraPlanSteps, First = AltioraFirst;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const and = A.joinAnd, n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const btn = (act, label, { id = '', kind = '', more = '' } = {}) => `<button type="button" class="btn${kind ? ` btn--${kind}` : ''}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}${more}>${esc(label)}</button>`;
  const go = (to, label, kind = '') => `<a class="${kind === 'link' ? 'link' : `btn${kind ? ` btn--${kind}` : ''}`}" href="#${to}">${esc(label)}</a>`;
  const options = (list, now) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(now ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const select = (act, label, list, now, { id = '', seen = false } = {}) => `<label class="pick${seen ? '' : ' pick--bare'}"><span class="${seen ? 'pick__label' : 'vh'}">${esc(label)}</span><select data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}>${options(list, now)}</select></label>`;

  const COMMON = {
    UK_A_Level: ['Mathematics', 'Further Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics', 'English Literature', 'History', 'Geography', 'Computer Science', 'Psychology', 'Art and Design'],
    US_AP: ['AP Calculus BC', 'AP Calculus AB', 'AP Statistics', 'AP Physics C: Mechanics', 'AP Chemistry', 'AP Biology', 'AP Computer Science A', 'AP Macroeconomics', 'AP Microeconomics', 'AP English Literature and Composition', 'AP US History', 'AP Psychology'],
    HK_DSE: ['Chinese Language', 'English Language', 'Mathematics Compulsory Part', 'Mathematics Extended Part Module 1 (M1)', 'Mathematics Extended Part Module 2 (M2)', 'Physics', 'Chemistry', 'Biology', 'Economics', 'History', 'Geography', 'Information and Communication Technology'],
    SG_A_Level: ['H2 Mathematics', 'H2 Further Mathematics', 'H2 Physics', 'H2 Chemistry', 'H2 Biology', 'H2 Economics', 'H2 History', 'H2 Geography', 'H2 Literature in English', 'H2 Computing', 'H1 General Paper'],
    IB: ['Mathematics: Analysis and Approaches', 'Mathematics: Applications and Interpretation', 'Physics', 'Chemistry', 'Biology', 'Economics', 'History', 'Geography', 'Psychology', 'Computer Science', 'English A: Literature', 'English A: Language and Literature', 'Spanish B', 'French B'],
  };
  const sayYear = y => (y == null ? '' : `starting university in ${y}`);
  let trial = null, find = { q: '', field: '', away: false, tell: '', max: 20 }, pair = [], ordering = false, moreSubjects = false, undo = null, picking = false, findField = '';
  // What stays put while a screen is open: the courses suggested, the closer ones, the grades being entered, and an answer being chosen.
  let held = null, heldCloser = null, grading = false, choosing = null;

  // The advanced maths subject, and the one it is taken with.
  const PAIR = () => ({ UK_A_Level: ['Further Mathematics', 'Mathematics'], SG_A_Level: ['H2 Further Mathematics', 'H2 Mathematics'] })[me().qualificationSystem];
  const me = () => S.getProfile(), subjects = () => me().subjects ?? [], has = () => subjects().length >= 2;
  const field = id => E.GROUPS.find(g => g[0] === id)?.[1] ?? IDEAS.byId(id)?.name ?? IDEAS.areas.find(a => `all-${a.id}` === id)?.name ?? id;
  const isSaved = id => S.isInShortlist(id);

  /* ─── One course in one line ─── */
  function grades(p = me()) {
    const points = AltioraGradeScales.parsePoints(p.qualificationSystem, p.predictedGrades);
    return points != null ? `${points} points` : p.predictedGrades ? scores(AltioraGradeScales.gradesFor(p.qualificationSystem, p.predictedGrades, p.subjects ?? []).join('')) : '';
  }
  // “554” reads as one number. AP scores are said one by one.
  const scores = t => (me().qualificationSystem === 'US_AP' && /^[1-5]{2,}$/.test(t) ? and([...t]) : t);
  // The IB's full names, short enough for a heading. Lists and pickers keep the full name.
  const brief = s => s.replace('Mathematics: Analysis and Approaches', 'Maths AA').replace('Mathematics: Applications and Interpretation', 'Maths AI').replace('English A: Literature', 'English Literature').replace('English A: Language and Literature', 'English Language and Literature');
  // Every grade entered. Where some are missing, each one names its subject, so it never reads as the whole set.
  const complete = (p = me()) => p.qualificationSystem === 'IB' || (p.subjects ?? []).every(s => p.predictedGrades?.[s]);
  const gradesSaid = (p = me()) => (complete(p) && p.qualificationSystem !== 'US_AP' ? grades(p) : and((p.subjects ?? []).filter(s => p.predictedGrades?.[s]).map(s => `${p.predictedGrades[s]} in ${s}`)));
  // Current grades are only ever shown as that, beside what a course asks for, and only while there is no prediction. Nothing compares them.
  const nowGrades = () => { const p = me(), l = p.predictedGrades ? [] : (p.subjects ?? []).filter(s => p.currentGrades?.[s]); return l.length ? `Your current grades: ${and(l.map(s => `${p.currentGrades[s]} in ${s}`))}` : ''; };
  /* What Altiora says about a course.
   * advisor.js decides. This only puts the decision into words, and never makes an unconfirmed one sound settled. */
  const bucket = a => { const t = E.tier(a); return t === 'check' && ['unread', 'unknown'].includes(A.standing(a).why) ? 'apart' : t; };
  const TELL = { met: 'I have the required subjects', not: 'I’m missing a required subject' };
  const record = (c, k = 'subjectPrerequisites') => E.records(c).find(x => x.category === k), clean = t => t.replace(/, if your school offers it/, ' if your school offers it');
  // A rule Altiora holds only as a sentence: the rule itself if it is short, otherwise where to read it.
  function ruleText(c) {
    const own = c.subjectNote?.[{ UK_A_Level: 'aLevels', IB: 'ib' }[me().qualificationSystem] ?? ''], item = (record(c)?.entry?.items ?? []).map(i => i.match(/^(?:Required|Expected): (one of [^(;]+)/)?.[1]?.trim()).find(Boolean);
    return own ? { text: own } : item ? { text: item } : null;
  }
  // Maths named by level: the exact thing to confirm, in the words of the student's own qualification.
  const MATHS = { UK_A_Level: ['A-level ', 'Further Mathematics'], US_AP: ['AP ', 'AP Calculus BC'], HK_DSE: ['HKDSE ', 'the Extended Part (M1 or M2)'], SG_A_Level: ['Singapore A-Level ', 'H2 Further Mathematics'], IB: ['IB ', 'Mathematics at Higher Level'] };
  const levels = s => s.level.map(x => (me().qualificationSystem === 'IB' ? x : x.replace(' at Higher Level', '')));
  function levelQuestion(s) {
    const [, more] = MATHS[me().qualificationSystem] ?? [], mine = me().subjects.find(x => /Calculus/.test(x)) ?? me().subjects.find(x => /^(H\d )?Math/.test(x));
    if (!s.level.every(x => /Mathematics/.test(x)) || !mine || !more) return `Ask the university: “Does my level meet your requirement for ${and(levels(s))}?”`;
    const name = me().qualificationSystem === 'UK_A_Level' ? `A-level ${mine}` : mine;
    return `Ask the university: “Does ${name} meet your ${s.level.includes('Further Mathematics') ? 'Further Mathematics' : 'maths'} requirement, or do I also need ${more}?”`.replace('also need AP', 'need AP');
  }
  // Why a result isn't confirmed, said exactly. The student's subjects were compared only where the page for their own qualification was read.
  const QUAL = { UK_A_Level: 'A-levels', IB: 'the IB', US_AP: 'APs', HK_DSE: 'the HKDSE', SG_A_Level: 'Singapore A-Levels' };
  function unsure(c, none) {
    const read = k => !['unverified', undefined].includes(record(c, k)?.entry?.status), own = read({ UK_A_Level: 'aLevel', IB: 'ib' }[me().qualificationSystem] ?? 'otherQualifications');
    if (none && !read('subjectPrerequisites')) return ['We haven’t confirmed whether it requires any subjects', ''];
    if (!own) return [none ? 'We found no required subjects' : 'You take the subjects it names', `We haven’t checked its rules for ${QUAL[me().qualificationSystem]}.`];
    return [none ? 'We found no required subjects' : 'You meet the subject requirements we’ve checked', 'Other requirements may apply.'];
  }
  // The same for one course on the shortlist, in a few words: which part isn't confirmed. '' when nothing is open.
  function doubt(c, a) {
    const { level } = a.confidence, why = A.standing(a).why, partly = k => record(c, k)?.entry?.status === 'partial', own = { UK_A_Level: 'aLevel', IB: 'ib' }[me().qualificationSystem] ?? 'otherQualifications';
    if (level === 'unchecked') return 'we haven’t checked its requirements yet';
    if (why === 'unread') return 'we haven’t compared its advice on school subjects with yours';
    if (level === 'verified' && !['looks', 'check'].includes(E.tier(a))) return '';
    if (/^The subjects come from/.test(a.confidence.text)) return `we haven’t confirmed its subject rules for ${QUAL[me().qualificationSystem]}`;
    if (a.grades.offer && partly(own)) return 'some details of its subject and grade requirements aren’t confirmed';
    return 'some details of its subject requirements aren’t confirmed';
  }
  // The requirement alone, for the student's own subjects: “Requires Chemistry”. Unconfirmed ones say “May require”.
  function asksOf(c, a) {
    const s = a.subjects, r = s.check.length ? { text: s.check.map(clean).join('; ') } : ruleText(c);
    if (s.state === 'missing') return `${s.sure ? 'Requires' : 'May require'} ${and(s.missing.map(plainSubject))}`;
    if (s.state === 'level') return `Requires ${and(levels(s))}: confirm which ${s.level.every(x => /Mathematics/.test(x)) ? `${MATHS[me().qualificationSystem]?.[0] ?? ''}maths course` : 'level'} it accepts`;
    if (s.rule === 'unread') return 'See what it says about school subjects';
    if (s.open || s.rule || s.state === 'rule') return r ? (/^which /.test(r.text) ? `Check ${r.text}` : `Requires ${r.text}`) : 'See which subjects it accepts';
    return s.state === 'unknown' ? 'Subject requirements not checked yet' : 'No other subject required';
  }
  // Subjects and grades are two facts, on two lines. Red is a confirmed gap. Amber is something to sort out. An unconfirmed page is plain.
  function subjectLine(c, a) {
    if (a.key === 'start') return null;
    const t = E.tier(a), s = a.subjects, none = s.state === 'none-listed';
    if (t === 'met') return { tone: 'ok', text: none ? 'No required subjects' : 'You have the required subjects' };
    if (t === 'looks') { const [text, more] = unsure(c, none); return { tone: 'plain', text, more }; }
    if (s.state === 'missing') return { tone: t === 'not' ? 'stop' : 'caution', text: `${t === 'not' ? 'You’d need' : 'You may need'} ${and(s.missing.map(plainSubject))}` };
    return { tone: bucket(a) === 'apart' ? 'plain' : 'caution', text: asksOf(c, a) };
  }
  // One subject can be named twice, at two grades. The higher one covers the other.
  const askedIn = g => (g.named ?? []).filter((x, i, l) => l.findIndex(y => y.subject === x.subject) === i);
  const partial = g => /needed\)/.test(g.yours ?? '');
  // `said`: the student's own grades are already written on this screen, so the line doesn't repeat them.
  function gradeLine(a, said = false) {
    const g = a.grades, you = scores((g.yours ?? '').replace('Predicted ', '')), offer = scores(g.offer ?? ''), wants = me().qualificationSystem === 'US_AP' && offer !== g.offer ? `AP scores of ${offer}` : offer, asked = askedIn(g), named = asked.length ? `, with ${and(asked.map(x => `${x.need} in ${x.subject}`))}` : '';
    if (!g.offer) return g.reason === 'whole' ? { tone: 'plain', text: 'No fixed grade offer. Your grades still count' } : g.state === 'below' && asked.length ? { tone: 'caution', text: `Asks for ${and(asked.map(x => `${x.need} in ${x.subject}`))}. You’re predicted ${and(asked.map(x => x.have))}` } : null;
    const asks = `${g.boundary ? 'Guide grades' : 'Asks for'}${g.boundary ? ': ' : ' '}${wants}${named}`, meets = g.state === 'meets';
    if (!you || partial(g)) return { tone: 'plain', text: asks };
    // The two sets of grades say it. Where only one named subject falls short, that subject is said.
    if (g.state === 'below') {
      const gap = asked.length && !g.short?.steps ? asked.filter(x => x.have !== x.need) : [], short = and(gap.map(x => `${x.have} in ${x.subject}`));
      return { tone: 'caution', text: said ? (gap.length ? `${asks}. You’re predicted ${short}` : `${asks}, which is higher`) : `${asks}. You’re predicted ${you}${gap.length ? `, with ${short}` : g.short?.steps ? '' : ', which is lower'}` };
    }
    const sure = meets && g.sure && !g.boundary;
    return { tone: sure ? 'ok' : 'plain', text: said ? `${asks}${sure ? ', which you meet' : ''}` : asks + (meets ? `. You’re predicted ${you}` : '') };
  }
  const tone = (s, extra = '') => (s ? `<span class="tone tone--${s.tone}${extra}">${esc(s.text)}</span>` : '');
  const lines = (c, a, said) => { const s = subjectLine(c, a), g = gradeLine(a, said) ?? (graded() && a.grades.state !== 'meets' ? { tone: 'plain', text: 'Grades not checked yet' } : null); return `<span class="row__say">${tone(s)}${tone(g)}</span>`; };
  const row = (c, of = E.assess, { save = false, under = '', said = false } = {}) => `<li class="row"><a class="row__go" href="#course-${c.id}"><span class="row__name">${esc(E.uni(c))} <span>${esc(E.degree(c))}</span></span>${lines(c, of(c), said)}${under ? `<span class="row__under">${esc(under)}</span>` : ''}</a>${save ? saver(c) : ''}</li>`;
  // A saved course stays where it is in the list, and says so.
  const saver = c => btn('save', isSaved(c.id) ? 'Saved' : 'Save', { id: c.id, kind: 'text', more: ` aria-pressed="${isSaved(c.id)}" aria-label="${isSaved(c.id) ? 'Saved' : 'Save'} course: ${esc(E.short(c))}"` });
  /* ─── What to put first ───
   * Fields: the ones they saved, then the ones their interests and subjects lead to. Courses: nearest to their grades, then clearest on subjects. */
  const leads = () => { const { liked, kept } = ideas(), top = liked.length || has() ? IDEAS.pick(IDEAS.rank(liked, has() ? subjects() : []), 5, 0).top.map(x => x.i) : []; return [...new Set([...kept.map(IDEAS.byId), ...top])]; };
  // Offers the student meets, then the others by how far above theirs they are, then grades Altiora hasn't compared. A course that sets no grades
  // comes last, because nothing says how it would see theirs. American students are the exception: most of their courses work that way.
  const whole2 = a => a.grades.reason === 'whole' && me().qualificationSystem !== 'US_AP';
  const distance = a => (whole2(a) ? 200 : !grades() || a.grades.state === 'meets' ? 0 : a.grades.state === 'below' && a.grades.offer ? a.grades.short?.steps ?? 1 : 100);
  // Grades decide the order, so what the page says about it is true. Between two at the same distance, settled subjects come first. A course that
  // needs a subject they don't take comes after every other, and one that may need it comes just before those.
  const lacking = k => (bucket(k) === 'not' ? 2 : k.subjects.state === 'missing' ? 1 : 0), asking = (c, k) => Number(bucket(k) === 'apart' || subjectLine(c, k)?.tone === 'caution');
  const nearest = (x, y) => { const a = E.assess(x), b = E.assess(y); return lacking(a) - lacking(b) || distance(a) - distance(b) || asking(x, a) - asking(y, b) || E.TIERS.indexOf(E.tier(a)) - E.TIERS.indexOf(E.tier(b)); };
  // A few courses from each of those fields in turn, in the countries they chose, or else the ones on their shortlist first. Never one that names a subject they don't take.
  // The list is worked out once for these subjects, grades and interests, so saving one never moves the others.
  function suggested(k) {
    const p = me(), key = JSON.stringify([p.qualificationSystem, subjects(), p.predictedGrades, ideas().liked, E.countries(), k]);
    if (held?.key !== key) held = { key, kept: ideas().kept.join(), list: suggest(k) };
    return held.list;
  }
  function suggest(k) {
    const chosen = E.countries(), where = new Set(E.saved().map(c => c.country)), away = c => where.size > 0 && !where.has(c.country), above = c => Number(graded() && E.assess(c).grades.state !== 'meets');
    const lists = leads().map(i => IDEAS.every(i, E.list).filter(c => E.assess(c).subjects.state !== 'missing' && !isSaved(c.id) && (!chosen.length || chosen.includes(c.country))).sort((a, b) => above(a) - above(b) || away(a) - away(b) || nearest(a, b))), out = new Set();
    for (let i = 0; out.size < k && lists.some(l => l[i]); i++) lists.map(l => l[i]).filter(Boolean).sort((a, b) => above(a) - above(b)).forEach(c => out.add(c));
    return [...out].slice(0, k).sort(nearest);
  }
  const fieldName = c => IDEAS.byId(IDEAS.home(c)).name;
  // “mathematics and physics”: the fields most of these courses are in.
  const fieldsOf = l => { const k = new Map(); l.forEach(c => k.set(fieldName(c), (k.get(fieldName(c)) ?? 0) + 1)); return and([...k].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => low(x[0]))); };
  const yearLine = () => { const y = E.planning().entryYear; return `These are the requirements for starting in ${E.cycle}.${y && y !== E.cycle ? ` They could change for ${y}, so check again when that year is published.` : ''}`; };
  const forYear = () => { const y = E.planning().entryYear; return y && y !== E.cycle ? `with requirements for starting in ${E.cycle}, which could change for ${y}` : `for starting in ${E.cycle}`; };

  // Every predicted grade the offers are compared with is there.
  const graded = () => !!grades() && (me().qualificationSystem === 'IB' || subjects().every(s => me().predictedGrades?.[s]));
  /* ─── Where they would study ───
   * Asked beside the courses it changes, never before them. One answer, kept in the profile, used by every list of courses. */
  const inThe = c => `${/^U/.test(c) ? 'the ' : ''}${E.COUNTRY[c]}`, orList = l => and(l).replace(/ and ([^,]*)$/, ' or $1');
  const placeNames = () => orList(E.countries().map(inThe));
  // `all`: the list below also holds other countries, so the summary says that.
  const where = (all = false) => `<details class="moved moved--count" data-key="where"><summary><span>Where would you study?<small>${E.countries().length ? cap(placeNames()) + (all ? '. Showing other countries too' : '') : 'Anywhere'}</small></span></summary><div class="chips" role="group" aria-label="Countries">${Object.entries(E.COUNTRY).map(([k, t]) => `<button type="button" class="chip" data-act="country" data-id="${k}" aria-pressed="${E.countries().includes(k)}">${t}</button>`).join('')}</div></details>`;
  // The country is said on a course unless the student has chosen just one.
  const placed = c => (E.countries().length === 1 && E.countries()[0] === c.country ? '' : E.COUNTRY[c.country]);

  /* ─── Check my subjects ─── */
  let pairNote = '';
  const ONWARD = 'See where my subjects can take me';
  // Beside each subject, and the only place they are asked for on the way in. The IB's offers are compared by total points.
  const GRADE = () => (me().qualificationSystem === 'US_AP' ? 'Score' : 'Grade');
  const myGrade = (s, seen = false) => select('my-grade', seen ? s : `Predicted ${GRADE().toLowerCase()} in ${s}`, [['', seen ? 'Not yet' : GRADE()], ...(S.GRADE_SCALES[me().qualificationSystem] ?? []).map(g => [g, g])], me().predictedGrades?.[s], { id: s, seen });
  const myPoints = label => select('my-points', label, [['', 'Points'], ...Array.from({ length: 22 }, (_, i) => [45 - i, `${45 - i} points`])], AltioraGradeScales.parsePoints('IB', me().predictedGrades) ?? '', { seen: true });
  function check() {
    const p = me(), sys = p.qualificationSystem, all = Object.keys(qualificationMappings[sys]?.subjects ?? {});
    const top = `<h1>${First.ASK}</h1>${First.systems(sys)}${sys === 'IB' ? '<details class="moved" data-key="levels"><summary>What do HL, SL, AA and AI mean?</summary><p>HL is Higher Level and SL is Standard Level. The IB has two maths courses, often called AA (Analysis and Approaches) and AI (Applications and Interpretation). Ask your school if you’re not sure which you take.</p></details>' : ''}`;
    if (!sys) return First.check();
    const why = `<p class="under">Optional: add ${sys === 'IB' ? 'predicted points' : `predicted ${GRADE().toLowerCase()}s`} to see courses closer to the results you expect.</p>${sys === 'IB' ? myPoints('Predicted total points') : ''}`;
    let list;
    if (sys === 'IB') {
      const names = [...new Set(all.filter(s => / (HL|SL)$/.test(s)).map(s => s.replace(/ (HL|SL)$/, '')))], shown = names.filter(b => moreSubjects || COMMON.IB.includes(b) || subjects().some(s => s.startsWith(`${b} `))).sort((a, b) => (COMMON.IB.indexOf(a) + 99) % 99 - (COMMON.IB.indexOf(b) + 99) % 99);
      list = `<ul class="levels">${shown.map(b => `<li><span>${esc(b)}</span><span class="levels__set">${['HL', 'SL'].map(l => (all.includes(`${b} ${l}`) ? `<button type="button" class="chip" data-act="subject" data-id="${esc(`${b} ${l}`)}" aria-pressed="${subjects().includes(`${b} ${l}`)}" aria-label="${esc(`${b} ${l}`)}">${l}</button>` : '')).join('')}</span></li>`).join('')}</ul>`;
    } else {
      const shown = [...COMMON[sys], ...subjects().filter(s => !COMMON[sys].includes(s)), ...(moreSubjects ? all.filter(s => !COMMON[sys].includes(s) && !subjects().includes(s)) : [])];
      list = `<div class="chips chips--subjects" role="group" aria-label="Subjects">${shown.map(s => { const on = subjects().includes(s), chip = `<button type="button" class="chip" data-act="subject" data-id="${esc(s)}" aria-pressed="${on}">${esc(s.replace(/^AP /, ''))}</button>`; return on ? `<span class="graded">${chip}${myGrade(s)}</span>` : chip; }).join('')}</div>`;
    }
    return `<div class="wrap">${tabs('answer')}${top}${why}${list}${moreSubjects ? '' : btn('more-subjects', 'More subjects', { kind: 'link' })}${has() ? `<p class="under">Choosing between subjects? ${btn('try', 'Compare subjects', { kind: 'link' })}</p>` : ''}</div>
      <div class="dock" aria-live="polite">${has() ? `<span${pairNote ? '' : ' class="dock__count"'}>${esc(pairNote) || n(subjects().length, 'subject')}</span>${go('answer', ONWARD, 'main')}` : `<span>${esc(pairNote) || (subjects().length ? 'Pick one more' : 'Pick two or more')}</span>`}</div>`;
  }

  /* ─── What the subjects allow ───
   * Fields, then a subject they may be missing in those fields, then courses. No count of courses: Altiora holds more in some
   * fields than others, so a count is not advice. Each course's own page keeps the full assessment. */
  const asSubject = name => Object.keys(qualificationMappings[me().qualificationSystem]?.subjects ?? {}).find(x => [name, `H2 ${name}`, `AP ${name}`, `${name} HL`].includes(x));
  // “Mathematics (either HL course)” and “Mathematics” ask for the same thing.
  const plainSubject = x => x.replace(/ \(either HL course\)/, '');
  function limits() {
    const by = new Map();
    new Set(leads().flatMap(i => IDEAS.every(i, E.list))).forEach(c => { const a = E.assess(c); if (a.subjects.state === 'missing') { const k = and(a.subjects.missing.map(plainSubject)), x = by.get(k) ?? { sure: [], may: [] }; x[E.tier(a) === 'not' ? 'sure' : 'may'].push(c); by.set(k, x); } });
    return [...by].sort((a, b) => b[1].sure.length - a[1].sure.length || b[1].may.length - a[1].may.length).slice(0, 3).map(([name, x]) => {
      const l = x.sure.length ? x.sure : x.may, at = [...new Set(l.map(E.uni))], add = E.planning().years === 0 ? null : asSubject(name), text = `${x.sure.length ? 'Required' : 'May be required'} for some ${fieldsOf(l)} courses, including at ${at.length > 3 ? `${at.slice(0, 2).join(', ')} and others` : and(at)}`;
      const inside = `<span class="row__name">${esc(name)}</span><span class="row__text">${esc(text)}</span>`;
      return `<li class="row">${add ? `<a class="row__go row__go--idea" href="#whatif" data-act="try-add" data-id="${esc(add)}">${inside}</a>` : `<div class="row__go row__go--idea">${inside}</div>`}</li>`;
    });
  }
  // Someone who came from a public page sees what they came for first.
  function cameFor() {
    const [kind, id] = (me().arrivedFrom ?? '').split(/:(.*)/), c = kind === 'course' ? E.byId(id) : null, at = kind === 'university' ? uniOf(id) : '', i = kind === 'guide' ? IDEAS.byId(id) : null;
    return c ? row(c, E.assess, { save: true }) : i ? ideaRow({ i }) : at ? `<li class="row"><a class="row__go row__go--one" href="#courses" data-act="at" data-id="${esc(at)}"><span class="row__name">Courses at ${esc(at)}</span></a></li>` : '';
  }
  const uniOf = slug => E.list.find(c => First.universitySlug(c.university) === slug)?.university ?? '';
  // Predicted grades are asked for here, where they change the list, and only of someone old enough to have them.
  const askGrades = () => (graded() || (E.planning().years ?? 0) > 1 ? '' : go('check', me().qualificationSystem === 'IB' ? 'Add predicted points' : `Add predicted ${GRADE().toLowerCase()}s`, 'link'));
  // `none`: nothing in these fields is within their grades, so it says that too. Silent where Altiora has no offer to compare with.
  // `first`: what comes before grades in this list, so the order is described as it is.
  function nearLine(l, none = '', first = '') {
    const of = l.map(E.assess), order = none ? `${none}, so the nearest come first${first ? `, after ${first}` : ''}.` : first ? `${cap(first)} come first, then the nearest to your grades.` : 'The nearest to that come first.';
    if (!graded() || !of.some(a => ['meets', 'below'].includes(a.grades.state))) return '';
    return `<p>You’re predicted ${esc(gradesSaid())}. ${esc(order)}${of.some(lacking) && of.some(a => !lacking(a)) ? ' Courses that need a subject you don’t take are last.' : ''}</p>`;
  }
  // Nothing in this list has published grades the student meets, though some were compared.
  const allAbove = l => { const of = l.map(E.assess); return graded() && of.some(a => a.grades.state === 'below') && !of.some(a => a.grades.state === 'meets' && a.subjects.state !== 'missing'); };
  const MORE = 'Universities offer many more courses, and these official sites list them:';
  // In the student's fields and countries. Said only when their grades are complete and nothing Altiora has compared is within them.
  function noneMet() {
    if (!graded()) return '';
    const chosen = E.countries(), l = leads().flatMap(i => IDEAS.every(i, E.list)).filter(c => !chosen.length || chosen.includes(c.country)).map(E.assess);
    return l.some(a => a.grades.state === 'below') && !l.some(a => a.grades.state === 'meets' && a.subjects.state !== 'missing') ? `We found no course in these fields where you meet the grades${chosen.length ? ` in ${placeNames()}` : ''}` : '';
  }
  function answer() {
    if (!has()) return check();
    const p = me(), of = E.assess, came = cameFor(), { liked } = ideas(), short = limits(), list = suggested(5);
    return `<div class="wrap">${tabs('answer')}${subjects().length > 4 ? `<h1>Your ${subjects().length} subjects</h1><p class="under">${esc(and(subjects().map(brief)))}</p>` : `<h1 class="h1--long">${esc(and(subjects().map(brief)))}</h1>`}<div class="acts acts--top">${btn('try', 'Compare subjects')}${go('check', 'Change', 'link')}</div>
      ${came ? `<ul class="rows rows--lead">${came}</ul>` : ''}
      <section><h2>${liked.length ? 'Fields that suit your subjects and interests' : 'Fields that use your subjects'}</h2>${ideaRows(IDEAS.pick(IDEAS.rank(liked, subjects()), 5, 0).top)}<p class="index">${go('fields', 'Browse all fields', 'link')}${liked.length ? '' : go('deciding', 'Add my interests', 'link')}</p></section>
      ${short.length ? `<section><h2>Subjects you don’t take</h2><p>These could limit your choice in the fields ${ideas().kept.length ? 'you’ve saved and those above' : 'above'}.</p><ul class="rows">${short.join('')}</ul></section>` : ''}
      ${leads().length ? `<section><h2>Courses to look at</h2>${nearLine(list, noneMet())}${list.length ? `<ul class="rows">${list.map(c => row(c, of, { save: true, said: graded(), under: placed(c) })).join('')}</ul>` : `<p>Altiora has no course to suggest in ${esc(placeNames())} for these fields and subjects.</p>`}${where()}${!list.length || noneMet() ? `<p>${MORE}</p>${finders()}` : ''}<p class="index">${go('courses', 'Find more courses', 'link')}${askGrades()}</p></section>` : ''}
      ${E.planning().entryYear == null && !p.entryUnsure ? askYear() : ''}</div>`;
  }

  /* ─── Try a change: subjects on one screen, grades on the shortlist ─── */
  // Subjects and grades being tried start as a copy of the student's own. `from` says which: once their own change, the copy is out of
  // date and is dropped (in draw), so grades they have just saved are never shown as ones they are only trying.
  const mineNow = () => JSON.stringify([me().qualificationSystem, subjects(), me().predictedGrades ?? null]);
  const start = () => ({ from: mineNow(), subjects: [...subjects()], predicted: me().predictedGrades && typeof me().predictedGrades === 'object' ? { ...me().predictedGrades } : me().predictedGrades });
  const trying = () => ({ ...me(), subjects: trial.subjects, predictedGrades: trial.predicted });
  // The same subjects in another order are not a change.
  const changed = () => !!trial && JSON.stringify([[...trial.subjects].sort(), trial.predicted]) !== JSON.stringify([[...start().subjects].sort(), start().predicted]);
  // How many courses a change reaches, and which: the answer is in the heading, and the full list on aligned rows is one press away.
  function moved(title, l, why2) {
    if (!l.length) return '';
    const groups = new Map(); l.forEach(c => { const k = why2(c); groups.set(k, [...(groups.get(k) ?? []), c]); });
    return `<details class="moved moved--count"><summary><span>${esc(`${title} ${n(l.length, 'course')}`)}<small>${esc(such(l))}</small></span></summary>${[...groups].sort((a, b) => b[1].length - a[1].length).map(([k, g]) => `<h3>${esc(k)}</h3><ul class="names">${[...g].sort((a, b) => E.uni(a).localeCompare(E.uni(b))).map(c => `<li><a href="#course-${c.id}"><strong>${esc(E.uni(c))}</strong> <span>${esc(E.degree(c))}</span></a></li>`).join('')}</ul>`).join('')}</details>`;
  }
  // “Mathematics and computer science, such as Oxford Mathematics”: the student's own fields first.
  function such(l) {
    if (l.length === 1) return E.short(l[0]);
    const own = new Set(leads().flatMap(i => IDEAS.every(i, E.list))), mine = x => x[1].some(c => own.has(c)), k = new Map(); l.forEach(c => k.set(fieldName(c), [...(k.get(fieldName(c)) ?? []), c]));
    const top = [...k].sort((a, b) => mine(b) - mine(a) || b[1].length - a[1].length), names = top.slice(0, 2).map(x => low(x[0]));
    return `${cap(top.length > 2 ? `${names.join(', ')} and other subjects` : and(names))}, such as ${E.short(top[0][1][0])}`;
  }
  const byField = c => field(E.groupOf(c));
  // What this change is, in the student's own subjects.
  function change() {
    const now = subjects(), then = trial.subjects, out = now.filter(x => !then.includes(x)), inn = then.filter(x => !now.includes(x)), pair = l => l.length === 1 || l.length === 2 && l.every(x => PAIR()?.includes(x));
    if (!out.length && !inn.length) return 'Which subjects are you deciding between?';
    if (out.length === 1 && inn.length === 1) return `What changes if you take ${brief(inn[0])} instead of ${brief(out[0])}?`;
    if (pair(out) && !inn.length) return `What changes if you drop ${and(out.map(brief))}?`;
    if (pair(inn) && !out.length) return `What changes if you add ${and(inn.map(brief))}?`;
    return 'What changes between these two combinations?';
  }
  // What the change would mean for one course, or nothing if it makes no difference to this course.
  function effect(c, a, b) {
    const x = a(c), y = b(c), was = subjectLine(c, x), now = subjectLine(c, y), s = y.subjects, subject = was?.text !== now?.text, grade = ![x.grades, y.grades].some(partial) && x.grades.state !== y.grades.state;
    const text = s.state === 'missing' ? `You${s.sure ? '’d' : ' might'} be missing ${and(s.missing)}, which it ${s.sure ? 'requires' : 'may require'}` : now?.text.replace(/^You (have|meet|take) /, 'You’d $1 ');
    return subject || grade ? [subject && { ...now, text }, grade && gradeLine(y)].filter(Boolean) : null;
  }
  const named = c => `<strong>${esc(E.uni(c))}</strong> ${esc(E.degree(c))}`;
  const gradePick = s => select('grade', `Grade in ${s}`, [['', 'Grade'], ...(S.GRADE_SCALES[me().qualificationSystem] ?? []).map(g => [g, g])], trial.predicted?.[s], { id: s });
  const pointsPick = () => select('points', 'Predicted points', [['', 'Points'], ...Array.from({ length: 22 }, (_, i) => [45 - i, `${45 - i} points`])], AltioraGradeScales.parsePoints('IB', trial.predicted) ?? '');
  // What a count of courses can't say about a change of subjects.
  function practical() {
    const l = trial.subjects, sys = me().qualificationSystem, hl = l.filter(s => / HL$/.test(s)).length;
    return [sys === 'IB' && (hl < 3 || hl > 4) ? `The IB needs three Higher Level subjects, or sometimes four. This has ${hl}.` : '', 'Ask your school whether it offers these subjects together and whether you can still change.'].filter(Boolean).join(' ');
  }
  // About the whole programme, not any one course, so it is said once, above what changes for courses. Only a cut to fewer than
  // three is mentioned: someone still building a list of subjects isn't told they have too few.
  const tooFew = () => me().qualificationSystem === 'UK_A_Level' && trial.subjects.length < Math.min(3, subjects().length);
  const fewer = () => (tooFew() ? `<div class="notice notice--in"><h2>You would have ${['no A-levels', 'only one A-level', 'only two A-levels'][trial.subjects.length]}</h2><p>Most UK universities expect at least three. US universities assess your overall academic programme. Speak to your school before dropping a subject without replacing it.</p></div>` : '');
  function whatif() {
    if (!has()) return check();
    trial ??= start(); trial.predicted = start().predicted;
    const p = me(), all = Object.keys(qualificationMappings[p.qualificationSystem].subjects), rows = [...new Set([...subjects(), ...trial.subjects])], t = change();
    const left = `<section class="trial"><ul>${rows.map(s => { const has2 = trial.subjects.includes(s); return `<li${has2 ? '' : ' class="off"'}><span>${esc(s)}</span>${btn(has2 ? 'drop' : 'keep', has2 ? 'Drop' : 'Put back', { id: s, kind: 'text', more: ` aria-label="${has2 ? 'Drop' : 'Put back'} ${esc(s)}"` })}</li>`; }).join('')}</ul>
      <div class="trial__more">${select('add', 'Add a subject', [['', 'Add a subject'], ...all.filter(s => !trial.subjects.includes(s)).map(s => [s, s])], '')}</div></section>`;
    const own = `<p class="fine" role="status">This is only a comparison. Your subjects are still ${esc(and(subjects()))}.</p>`;
    if (!changed()) return `<div class="wrap">${backTo()}<h1 class="h1--long">${t}</h1><div class="two">${left}<section class="result" aria-live="polite"><p class="lead">Drop a subject or add one to see which courses it would affect.</p><p class="fine">This is only a comparison. Your saved subjects won’t change.</p></section></div></div>`;
    const d = E.difference(p, trying()), two = E.saved().map(c => ({ c, s: effect(c, d.a, d.b) })), hit = two.filter(x => x.s), same = two.filter(x => !x.s).map(x => E.short(x.c)), other = l => l.filter(c => !hit.some(x => x.c === c));
    // Two courses can both need checking for different reasons. One that may newly need a subject belongs with the possible losses, and the reverse.
    const open = E.list.filter(c => d.sa(c).kind === 'check' && d.sb(c).kind === 'check'), need2 = f => c => (f(c).why === 'maybe' ? f(c).need : []), more = (x, y) => c => x(c).some(k => !y(c).includes(k));
    const worse = open.filter(more(need2(d.sb), need2(d.sa))), better = open.filter(c => !worse.includes(c) && d.sa(c).why === 'maybe' && d.sb(c).why !== 'maybe');
    const full = p.qualificationSystem === 'IB' || trial.subjects.every(s => trial.predicted?.[s]), [lost, gain, up, down, lose, win] = [d.lost, d.newMet, full ? d.up : [], full ? d.down : [], [...d.toCheck, ...worse], [...d.newLooks, ...d.reopens, ...better]].map(other);
    const after = c => asksOf(c, d.b(c)), before = c => asksOf(c, d.a(c)), all2 = [lost, gain, up, down, lose, win].flat();
    // The student's own fields first, each course under one field. What is left is the rest of Altiora.
    const kinds = [['You’d be missing a required subject for', lost, after], ['You might be missing a subject for', lose, after], ['You’d no longer reach the grades for', down, byField], ['You’d have the required subjects for', gain, before], ['You might have the subjects for', win, before], ['You’d reach the grades for', up, byField]];
    const used = new Set(), inOwn = leads().map(i => { const l = IDEAS.every(i, E.list).filter(c => all2.includes(c) && !used.has(c)); l.forEach(c => used.add(c)); return { i, l }; }), touched = inOwn.filter(x => x.l.length), calm = inOwn.filter(x => !x.l.length && IDEAS.every(x.i, E.list).length && !IDEAS.every(x.i, E.list).some(c => all2.includes(c) || hit.some(h => h.c === c))).map(x => x.i);
    const ownRow = ({ i, l }) => { const parts = kinds.map(([k, of, why2]) => [k, l.filter(c => of.includes(c)), why2]).filter(x => x[1].length); return `<details class="moved moved--count" data-key="own-${i.id}"><summary><span>${esc(i.name)}${parts.map(([k, x]) => `<small>${esc(`${k} ${n(x.length, 'course')}, ${x.length > 1 ? 'such as ' : ''}${E.short(x[0])}`)}</small>`).join(' ')}</span></summary>${parts.map(([k, x, why2]) => `<h3>${esc(k)}</h3><ul class="names">${x.map(c => `<li><a href="#course-${c.id}"><strong>${esc(E.uni(c))}</strong> <span>${esc(E.degree(c))}. ${esc(why2(c))}</span></a></li>`).join('')}</ul>`).join('')}</details>`; };
    const rest = l => l.filter(c => !used.has(c)), left2 = rest(all2).length, chose = ideas().liked.length || ideas().kept.length;
    // With fewer than three A-levels, “no change” would sound like the choice makes no difference to the course.
    const still = tooFew() ? 'No change to the subject requirements' : 'No change';
    const mineFirst = touched.length || calm.length ? `<h2>${chose ? 'Your fields' : 'Fields that use your subjects'}</h2>${touched.map(ownRow).join('')}${calm.length ? `<p class="fine">${still} for the ${esc(and(calm.map(i => low(i.name))))} courses on Altiora.</p>` : ''}` : '';
    // Confirmed first. “Might” is kept for a requirement that isn't confirmed or that a choice could settle.
    const right = `<section class="result" aria-live="polite">${fewer()}${hit.length ? `<h2>Your saved courses</h2><ul class="pairs">${hit.map(x => `<li><a href="#course-${x.c.id}">${named(x.c)}</a>${x.s.map(y => tone(y)).join('')}</li>`).join('')}</ul>` : ''}
      ${same.length ? `<p>${still} for ${esc(and(same))}.</p>` : ''}${mineFirst}${left2 ? `<h2>${mineFirst ? 'Other fields' : hit.length || same.length ? 'Other courses on Altiora' : 'Courses on Altiora'}</h2>` : all2.length || hit.length || calm.length ? '' : `<p class="lead">Nothing changes for the ${E.list.length} courses on Altiora. You’d meet the same subject requirements as now.</p>`}
      ${kinds.map(([k, l, why2]) => moved(k, rest(l), why2)).join('')}
      <p class="fine">${lose.length || win.length ? '“Might” means it isn’t confirmed, or has conditions, so ask the university. ' : ''}${all2.length ? `Altiora covers ${E.list.length} courses, ${forYear()}. ` : ''}${practical()}</p>
      ${own}<div class="acts">${btn('use', 'Use these subjects')}${btn('reset', 'Start again', { kind: 'link' })}</div></section>`;
    return `<div class="wrap">${backTo()}<h1 class="h1--long">${esc(t)}</h1><div class="two">${left}${right}</div></div>`;
  }

  /* ─── Courses ─── */
  // The initials students use for universities whose name here is written out.
  const UNIVERSITY_SHORT = {
    'London School of Economics': 'LSE', 'University College London': 'UCL', "King's College London": 'KCL',
    'National University of Singapore': 'NUS', 'Nanyang Technological University': 'NTU', 'Singapore Management University': 'SMU', 'Singapore University of Technology & Design': 'SUTD',
    'University of Hong Kong': 'HKU', 'Chinese University of Hong Kong': 'CUHK', 'Hong Kong Polytechnic University': 'PolyU', 'City University of Hong Kong': 'CityU',
    'University of Pennsylvania': 'UPenn', 'Carnegie Mellon University': 'CMU', 'New York University': 'NYU', 'Johns Hopkins University': 'JHU', 'University of Southern California': 'USC',
    'University of Virginia': 'UVA', 'University of Illinois Urbana-Champaign': 'UIUC', 'University of British Columbia': 'UBC', 'Simon Fraser University': 'SFU', 'Trinity College Dublin': 'TCD',
  };
  const searchable = t => String(t).toLowerCase().replace(/['’]/g, '');
  function courses() {
    const q = searchable(find.q).split(/\s+/).filter(Boolean), of = E.assess, mine = new Set(leads().flatMap(i => IDEAS.every(i, E.list))), own = mine.size > 0 && !find.q && !find.field, lead = c => (!own || mine.has(c) && E.tier(of(c)) !== 'not' ? 0 : 1);
    let list = E.list.filter(c => (!find.field || E.inField(E.list, find.field).includes(c)) && q.every(w => searchable(`${c.university} ${UNIVERSITY_SHORT[c.university] ?? ''} ${c.name} ${field(IDEAS.home(c))} ${E.COUNTRY[c.country]}`).includes(w)));
    if (has()) { if (find.tell) list = list.filter(c => (find.tell === 'tocheck' ? ['looks', 'check'] : [find.tell]).includes(bucket(of(c)))); }
    list = [...list].sort((a, b) => lead(a) - lead(b) || (has() ? nearest(a, b) : 0));
    const chosen = E.countries(), here = chosen.length ? list.filter(c => chosen.includes(c.country)) : list, away = list.length - here.length, wide = away > 0 && (find.away || !here.length);
    return `<div class="wrap">${tabs('courses')}<h1 class="vh">Courses</h1><label class="search"><span class="vh">University or course</span><input type="search" id="q" data-act="q" placeholder="University or course" value="${esc(find.q)}" autocomplete="off"></label>
      <div class="filters">${pickField()}</div>
      ${where(wide)}${has() ? `<details class="full"${find.tell ? ' open' : ''}><summary>More filters</summary><div class="filters">${has() ? select('f-tell', 'Subject requirements', [['', 'Any subject requirements'], ['met', TELL.met], ['tocheck', 'I need to check the subjects'], ['apart', 'Not compared with my subjects'], ['not', TELL.not]], find.tell) : ''}</div></details>` : ''}
      <div id="found">${ideasFor(find.q)}${away && !here.length ? `<p>None of these are in ${esc(placeNames())}. They’re in other countries:</p>` : ''}${found(wide ? list : here, own)}${away && here.length ? btn('away', find.away ? `Only ${placeNames()}` : `Show ${away} in other countries`, { kind: 'link' }) : ''}</div></div>`;
  }
  // Every field with a checked course, under its area.
  const pickField = () => `<label class="pick pick--bare"><span class="vh">Field</span><select data-act="f-field"><option value="">Any field</option>${IDEAS.areas.map(a => [a, a.fields.filter(i => IDEAS.every(i, E.list).length)]).filter(([, l]) => l.length).map(([a, l]) => `<optgroup label="${esc(a.name)}">${options([...(l.length > 1 ? [[`all-${a.id}`, `All ${low(a.name)}`]] : []), ...l.map(i => [i.id, i.name])], find.field)}</optgroup>`).join('')}</select></label>`;
  // Routes Altiora doesn't cover. Said plainly, so an empty list isn't read as “there are none”.
  const PATHWAY = /\b(foundation( (years?|courses?))?|clearing|gap years?|years? out|defer\w*|(degree )?apprentic\w*|access (to he|courses?)|transfer\w*|part[- ]time|online)\b/i;
  function pathway(q) {
    const w = q.match(PATHWAY)?.[0].toLowerCase();
    if (!w) return '';
    if (/gap|out|defer/.test(w)) return `<p>Altiora doesn’t list gap years. You can change the year you start in your profile. If you’ve chosen a course, ask its university whether you could start a year later.</p><p>${go('profile', 'Change my starting year', 'link')}</p>`;
    const kind = /clearing/.test(w) ? 'which courses have places in Clearing' : /foundation/.test(w) ? 'foundation years' : /apprentic/.test(w) ? 'apprenticeships' : /access/.test(w) ? 'Access courses' : /transfer/.test(w) ? 'transfers' : `${/online/.test(w) ? 'online' : 'part-time'} courses`;
    return `<p>Altiora doesn’t show ${kind}, so finding nothing here doesn’t mean there are none. Ask the universities you’re interested in, or look on these official sites:</p>${finders()}`;
  }
  // What is narrowing an empty list, in the words on the filters.
  const narrowed = () => [find.field ? (IDEAS.byId(find.field)?.name ?? `All ${low(IDEAS.areas.find(a => `all-${a.id}` === find.field)?.name ?? '')}`) : '', { met: TELL.met, tocheck: 'I need to check the subjects', apart: 'Not compared with my subjects', not: TELL.not }[find.tell] ?? ''].filter(Boolean);
  // A search that names a field shows the field first, so a subject Altiora hasn't checked is never a dead end.
  const ideasFor = q => { const l = IDEAS.find(q.replace(PATHWAY, ' ').trim() || q).slice(0, 3); return l.length ? `<ul class="rows rows--lead">${l.map(i => ideaRow({ i })).join('')}</ul>` : ''; };
  const found = (list, own) => (list.length ? `<p class="fine">${n(list.length, 'course')} on Altiora, ${forYear()}.${own && !(has() && nearLine(list)) ? ' Your fields come first.' : ''}</p>${has() ? nearLine(list, allAbove(list) ? 'We found no course here where you meet the grades' : '', own ? 'your fields' : '') : ''}${has() && allAbove(list) ? `<p>${MORE}</p>${finders()}` : ''}<ul class="rows">${list.slice(0, find.max).map(c => row(c, E.assess, { save: true, said: graded(), under: placed(c) })).join('')}</ul>${list.length > find.max ? btn('more', `Show ${Math.min(20, list.length - find.max)} more`) : ''}`
    : `${narrowed().length ? `<p>No course on Altiora matches${find.q.trim() ? ` “${esc(find.q.trim())}”` : ''} with ${narrowed().length > 1 ? 'these filters' : 'this filter'}: ${esc(narrowed().join('; '))}.</p>${btn('clear', 'Clear filters', { kind: 'link' })}` : ''}${pathway(find.q) || `<p>${narrowed().length ? '' : `None of the ${E.list.length} courses on Altiora match. `}Universities offer many more, and these official sites list them:</p>${finders()}`}${narrowed().length ? '' : btn('clear-q', 'Clear search', { kind: 'link' })}`);

  const CHECKED = { verified: 'Confirmed on the university’s page', partly: 'Some of this isn’t confirmed, so read the university’s page before relying on it', unchecked: 'Altiora hasn’t checked this course yet, so use the university’s page' };
  const WHOSE = d => (d.sourceType === 'official' ? 'Official date' : d.owner === 'school' ? 'School date, added by you' : 'Added by you');
  // The record's own words for a test it describes without a code, so a test is never reported as absent when one is written down.
  function testText(c) {
    const e = record(c, 'admissionsTests')?.entry, st = record(c, 'admissionsTests') ? AltioraRequirementRecords.displayStatus(record(c, 'admissionsTests')) : 'unverified';
    if (e?.items?.length) return e.items.join('. ');
    return st === 'unverified' ? 'Not checked yet' : st === 'verified' ? 'None listed' : 'None found, but not confirmed';
  }
  const plainer = t => t.replace(/^Further condition: /, '').replace(/^English language: check whether you need to show a test result\.$/, 'English language: check whether you need to take a test.').replace(/^GCSE grades: read them on the official page\.$/, 'GCSE grades: see the university’s page.').replace(/^./, x => x.toUpperCase());
  // Long guidance: one line first, every word of it and the university's page one press away.
  function whole(c, advice) {
    const text = advice.replace(/^Official \(([^)]*)\): /, '$1: ').replace(/^Official: /, '').replace(/^./, x => x.toUpperCase()), lead = AltioraSchoolGuidance.of(c.id), url = record(c)?.entry?.sources?.[0]?.url;
    return ['What it asks for', lead || text, '', '', '', lead ? `<details class="full"><summary>Read all of it</summary><p>${esc(text)}</p>${url ? `<p><a class="link" href="${esc(url)}" target="_blank" rel="noopener">Read it on the university’s page</a></p>` : ''}</details>` : ''];
  }
  // Where the student stands with this course's test. `P` is worked out for this course alone, so no other course's date can appear.
  const testLine = (P, name) => plainly(P.life.tests[name]?.line ?? '').replace(/^You missed it\. (?=Registration closed)/, '');
  // This course's own next closing date, only where one is published for the student's year or they added it.
  const deadline = (P, id) => P.deadlines.upcoming.find(d => (d.kind === 'application' || d.kind === 'own') && d.targets.some(t => t.id === id));
  // The SAT or ACT is recorded apart from admissions tests. Said wherever those are, when the university's own page requires it.
  const wantsSat = c => AltioraRoadmap.needsSat(E.records(c));
  // The closing date that has gone, when no later one is left. It changes nothing the student said about their application.
  const closed = (P, id) => (P.deadlines.upcoming.some(d => d.kind === 'application' && d.targets.some(t => t.id === id)) ? null : P.deadlines.records.filter(d => d.kind === 'application' && d.targets.some(t => t.id === id) && (d.endDate ?? d.date) < E.today).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null);
  function course(id) {
    const c = E.byId(id);
    if (!c) return `<div class="wrap"><h1>That course isn’t here</h1>${go('courses', 'Find a course', 'main')}</div>`;
    const p = me(), blank = !p.qualificationSystem, a = blank ? E.assessor({ ...p, qualificationSystem: 'UK_A_Level', subjects: [] })(c) : E.assess(c), g = a.grades, recs = E.records(c), need = recs.find(r => r.category === 'subjectPrerequisites')?.entry?.items ?? [];
    const by = k => a.extras.filter(e => e.kind === k), tests = by('test'), P = E.position([c]), due = deadline(P, id), gone = closed(P, id), tag = S.getState().targetTags?.[id], app = S.getJourney().applications[c.id] ?? {}, on = isSaved(id);
    const sl = has() ? subjectLine(c, a) : null, gl = gradeLine(a), rule = a.subjects, apart = has() && bucket(a) === 'apart', advice = record(c)?.entry?.note ?? '', written = need.filter(i => !/^Not used in Altiora/.test(i)).map(i => i.replace(/^(Required|Expected): /, '')).slice(0, 2).join('. ');
    // Under the answer: what to do about it, or the rule itself when Altiora can't settle it.
    const under = !sl ? '' : apart ? '' : ['level', 'missing'].includes(rule.state) && !rule.sure || rule.state === 'level' ? (rule.state === 'level' ? levelQuestion(rule) : `Ask the university whether you need ${and(rule.missing.map(plainSubject))} before you plan around this course.`) : sl.tone === 'caution' ? `${/^See /.test(sl.text) && written ? `${written}. ` : ''}${rule.asks.length ? rule.asks.join(' ') : 'We can’t compare this rule with your subjects. Read it on the university’s page.'}` : E.tier(a) === 'looks' ? sl.more || 'Read its page to find out.' : '';
    const testNote = tests.length ? '' : testText(c);
    const facts = [
      ['Subjects', sl ? (apart && advice ? 'Not compared with your subjects' : `${sl.text}${sl.more ? '.' : ''}`) : written || (advice ? 'See what it asks for below' : 'Not checked yet. See the university’s page'), [under, rule.preferred.length ? `Also prefers ${and(rule.preferred)}` : ''].filter(Boolean).join(' '), '', sl?.tone ?? ''],
      ...(advice && (apart || !sl && !written) ? [whole(c, advice)] : []),
      ['Grades', g.offer ? `${g.boundary ? 'Guide grades: ' : ''}${g.asks ?? g.offer}${g.named.length ? `, with ${and(askedIn(g).map(x => `${x.need} in ${x.subject}`))}` : ''}${blank ? ' at A-level' : ''}` : g.reason === 'whole' ? 'No fixed grade offer. Your grades still count, as part of your whole application' : `Not checked for ${blank ? 'A-levels' : 'your qualification'}`, [grades() && g.offer && gl ? (gl.text.match(/You’re predicted .*$/)?.[0] ?? '') : g.offer ? nowGrades() : '', g.boundary ? 'The university gives this as a guide. It isn’t a minimum or a promise.' : ''].filter(Boolean).join('. '), g.boundary ? '' : g.state === 'below' ? 'caution' : g.state === 'meets' ? 'ok' : ''],
      ...(tests.length ? [['Admissions test', and(tests.map(e => `${e.name}${e.optional ? ' (optional)' : ''}`)), tests.map(e => [inFull(e.name) && (tests.length > 1 ? `${e.name}: ${inFull(e.name)}.` : `${inFull(e.name)}.`), testLine(P, e.name)].filter(Boolean).join(' ')).filter(Boolean).join(' ')]] : wantsSat(c) ? [['Admissions test', 'SAT or ACT', testLine(P, P.life.tests.ACT ? 'ACT' : 'SAT')]] : testNote && !/^None/.test(testNote) ? [['Admissions test', testNote, '']] : []),
      ...(by('interview').length ? [['Interview', /some/.test(by('interview')[0].text) ? 'Some applicants are invited' : 'Yes', '', '', '', tools.interviews(id) ? go(`interview-${id}`, 'Practise for it', 'link') : '']] : []),
      ...(due ? [['Apply by', day(due.date), WHOSE(due)]] : []),
      ...(gone && !app.status ? [['Deadline', `Passed on ${day(gone.date)}`, 'Ask the university whether it still accepts applications.', '', 'caution']] : []),
    ];
    const extra = [...by('portfolio'), ...by('condition'), ...by('language')].map(e => `<li>${esc(plainer(e.text))}</li>`).join('');
    return `<div class="wrap wrap--read">${backTo()}<h1>${esc(E.degree(c))}</h1><p class="under">${esc(c.university)}, ${esc(E.COUNTRY[c.country])}</p>
      <div class="acts acts--top">${has() ? '' : btn('against', 'Check my subjects', { id, kind: 'main' })}${on ? btn('save', 'Remove from shortlist', { id, kind: 'link' }) : btn('save', 'Save to shortlist', { id, kind: has() ? 'main' : '' })}${go(`field-${IDEAS.home(c)}`, `About ${low(field(IDEAS.home(c)))}`, 'link')}</div>
            <dl class="facts">${facts.map(([t, v, u, k = '', kv = '', rest = '']) => `<div><dt>${t}</dt><dd>${kv ? `<span class="tone--${kv}">${esc(v)}</span>` : esc(v)}${u ? `<span${k ? ` class="tone--${k}"` : ''}>${esc(u)}</span>` : ''}${rest}</dd></div>`).join('')}</dl>
      ${changed() ? '<p class="fine" role="status">This page uses your saved subjects and grades, not the ones you’re comparing.</p>' : ''}
      <p class="fine">${yearLine()} ${CHECKED[a.confidence.level]}. ${a.confidence.lastChecked ? `Last read on ${day(a.confidence.lastChecked)}.` : ''}</p>${E.url(c) ? `<p><a class="link" href="${esc(E.url(c))}" target="_blank" rel="noopener">University’s page for this course</a></p>` : ''}
      ${on && wantsSat(c) ? ['SAT', 'ACT'].filter(t => P.life.tests[t]).map(t => tools.sittings(t, P)).join('') : ''}
      ${extra ? `<details class="moved"><summary>Other requirements and documents</summary><ul class="plain">${extra}</ul></details>` : ''}
      ${on && (E.planning().years === 0 || app.status) ? `<div class="filters">${select('app', 'Your application', [['', 'Not sent yet'], ['submitted', 'Sent'], ['not-applying', 'Not applying']], app.status, { id, seen: true })}${app.status === 'submitted' ? select('decision', 'Their answer', [['', 'Still waiting'], ['offer', 'Offer'], ['conditional', 'Offer with conditions'], ['rejected', 'Not offered a place'], ['waitlist', 'On the waiting list']], app.decision, { id, seen: true }) : ''}</div>` : ''}
      ${tag ? select('tag', 'Your label', [['', 'None'], ...S.TARGET_TAGS.map(t => [t.id, t.label])], tag, { id, seen: true }) : ''}
      ${has() ? `<div class="acts">${btn('try', 'Compare subjects')}</div>` : ''}</div>`;
  }

  /* ─── Interests and fields ─── */
  const need = all => { const by = {}; all.forEach(c => (c.requirements?.essential ?? []).forEach(k => { by[k] = (by[k] ?? 0) + 1; })); return Object.entries(by).filter(([, k]) => k >= all.length * 0.4).sort((x, y) => y[1] - x[1]).map(([k]) => k.replace('Mathematics_Standard', 'Mathematics').replace('Mathematics_Advanced', 'Further Mathematics').replace(/_/g, ' ')); };
  const ART = { sciences: 'natural-sciences', physics: 'physics', engineering: 'engineering', cs: 'cs', mathematics: 'mathematics', economics: 'economics', business: 'business', medicine: 'medicine', psychology: 'psychology', law: 'law', architecture: 'architecture' };
  // Saved fields have one home, candidateFields, and the interests picked another, likes. Both are in the profile, so both are in the plan file.
  const ideas = () => ({ liked: me().likes ?? [], kept: [...new Set(S.getCandidateFields())].filter(IDEAS.byId) });
  const setLiked = likes => S.setProfile({ likes });
  const setFields = l => S.setProfile({ candidateFields: [...new Set(l)] });   // ids this version doesn't know stay in the list
  // Once only, for a plan made before likes: fields kept in the older place join the list. After that it is never read again, so a removed field can't return.
  function carryFields() {
    if (me().likes != null || !me().interests?.length) return;
    S.setProfile({ likes: [], candidateFields: [...new Set([...S.getCandidateFields(), ...me().interests.filter(IDEAS.byId)])] });
  }
  const low = t => (/^English/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)), like = k => low(IDEAS.LIKES.find(x => x[0] === k)[1]);
  const keeper = i => { const on = ideas().kept.includes(i.id); return btn('keep-idea', on ? 'Saved' : 'Save', { id: i.id, kind: 'text', more: ` aria-pressed="${on}" aria-label="${on ? 'Saved' : 'Save'} field: ${esc(i.name)}"` }); };
  const ideaRow = ({ i }) => `<li class="row"><a class="row__go row__go--idea" href="#field-${i.id}"><span class="row__name">${esc(i.name)}</span><span class="row__text">${esc(i.line)}</span></a>${keeper(i)}</li>`;
  const ideaRows = l => `<ul class="rows">${l.map(ideaRow).join('')}</ul>`;
  const links = l => `<p class="index">${l.map(i => `<a href="#field-${i.id}">${esc(i.name)}</a>`).join('')}</p>`;
  const outside = l => `<p class="index">${l.map(([where, name, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${where}: ${name}</a>`).join('')}</p>`;
  // Official sites for the countries the student chose. Where there is none, the university's own site is the place to look.
  function sites(l) {
    const chosen = E.countries(), names = chosen.map(k => E.COUNTRY[k]), hits = chosen.length ? l.filter(([at]) => names.includes(at)) : l, left = chosen.filter(k => !l.some(([at]) => at === E.COUNTRY[k]));
    return `${hits.length ? outside(hits) : ''}${left.length ? `<p>For ${esc(and(left.map(inThe)))}, look on each university’s own website.</p>` : ''}`;
  }
  const finders = () => sites(IDEAS.FINDERS);
  // Broad areas first. A specialism sits under the subject it usually belongs to.
  const tree = () => IDEAS.areas.map(a => `<details class="moved" name="areas"><summary>${esc(a.name)}</summary><ul class="tree">${a.fields.filter(i => !i.parent || IDEAS.byId(i.parent).area !== a.id).map(i => { const kids = IDEAS.under(i).filter(k => k.area === a.id); return `<li><a href="#field-${i.id}">${esc(i.name)}</a>${kids.length ? `<ul>${kids.map(k => `<li><a href="#field-${k.id}">${esc(k.name)}</a></li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ul></details>`).join('');
  // Choosing interests, then what they lead to. Coming back opens the second.
  function deciding() {
    const { liked, kept } = ideas();
    if (!liked.length || picking) return First.deciding(liked, has());
    const list = IDEAS.rank(liked, has() ? subjects() : []), { top, wider } = IDEAS.pick(list), here = kept.map(IDEAS.byId);
    return `<div class="wrap">${tabs('deciding')}<h1>Ideas for you</h1><p class="under">${esc(liked.map((k, i) => (i ? like(k) : cap(like(k)))).join(', '))}</p><p class="under">${btn('pick-again', 'Change interests', { kind: 'link' })}</p>
      ${here.length ? `<p class="index"><strong>Saved</strong>${here.map(i => `<a href="#field-${i.id}">${esc(i.name)}</a>`).join('')}</p>` : ''}
      <section><h2>Closest to what you enjoy</h2>${ideaRows(top)}</section>
      ${wider.length ? `<section><h2>You might not have thought of</h2>${ideaRows(wider)}</section>` : ''}
      <div class="acts">${go('fields', 'Browse all fields')}</div></div>`;
  }
  function fields() {
    const hits = IDEAS.find(findField);
    return `<div class="wrap">${tabs('deciding')}<h1>All fields</h1><label class="search"><span class="vh">Search fields</span><input type="search" id="fq" data-act="fq" placeholder="Search fields" value="${esc(findField)}" autocomplete="off"></label>
      ${findField.trim().length > 1 ? (hits.length ? ideaRows(hits.slice(0, 12).map(i => ({ i }))) : `<p>No field here by that name. A university may still teach it.</p>${finders()}`) : tree()}</div>`;
  }
  // Interests, subjects and grades are three separate facts, never one score. School subjects listed for a field are background, and say so.
  function fieldPage(id) {
    const i = IDEAS.byId(id);
    if (!i) return fields();
    const { alone, joint, inside } = IDEAS.courses(i, E.list), all = [...alone, ...joint], wide = inside.filter(c => !all.includes(c)), every = [...all, ...wide], art = ART[id], ok = has(), up = i.parent ? IDEAS.byId(i.parent) : null;
    const k = alone.length > 2 ? need(alone) : [], kept = ideas().kept.includes(id);
    const out2 = c => Number(E.countries().length > 0 && !E.countries().includes(c.country)), taught = f => (IDEAS.every(f, E.list).length ? 0 : 1);   // their countries first, and related fields with courses first
    const show = (l, m) => `<ul class="rows">${[...l].sort((x, y) => out2(x) - out2(y) || (ok ? nearest(x, y) : 0)).slice(0, m).map(c => row(c, E.assess, { save: true, said: graded(), under: placed(c) })).join('')}</ul>`;
    const placed2 = E.countries().length && new Set(every.map(out2)).size > 1 ? `courses in ${placeNames()}` : '', said2 = ok && every.length ? nearLine(every, allAbove(every) ? 'We found no course here where you meet the grades' : '', placed2) : '';
    const facts = [
      ['You’d study', cap(i.study), ''],
      ...(i.later ? [[`In ${i.later[0]}`, i.later[1], '']] : []),
      ...(i.regulated ? [['To work in it', 'You need a degree or training approved in the country where you’ll work', 'A related degree on its own isn’t enough']] : []),
      ...(k.length ? [['Often required', and(k), '']] : []),
    ];
    const name = low(i.name);
    return `<div class="wrap wrap--read">${backTo()}${art ? `<img class="art" src="images/fields/${art}.webp" alt="" width="720" height="450">` : ''}<h1>${esc(i.name)}</h1><p class="lead">${esc(i.line)}</p>
      ${up ? `<p class="index"><span>Can be its own degree, or part of</span><a href="#field-${up.id}">${esc(low(up.name))}</a></p>` : ''}
      <div class="acts">${btn('keep-idea', kept ? 'Saved' : 'Save field', { id, kind: 'main', more: ` aria-pressed="${kept}"` })}${ok ? '' : go('check', 'Check my subjects')}</div>
      <dl class="facts">${facts.map(([t, v, u]) => `<div><dt>${t}</dt><dd>${esc(v)}${u ? `<span>${esc(u)}</span>` : ''}</dd></div>`).join('')}</dl>${said2}
      ${alone.length ? `<section><h2>Courses</h2>${show(alone, 5)}${alone.length > 5 ? btn('field-courses', 'See all courses', { id }) : ''}</section>` : ''}
      ${joint.length ? `<section><h2>Combined with another subject</h2>${show(joint, 5)}</section>` : ''}
      ${wide.length ? `<section><h2>As part of a wider degree</h2><p>You’d apply for the wider degree and choose ${esc(name)} later. That can depend on your grades or a limited number of places, so ask the university.</p>${show(wide, 5)}${wide.length > 5 && alone.length <= 5 ? btn('field-courses', 'See all courses', { id }) : ''}</section>` : ''}
      <section><h2>Helpful at school</h2><p>${esc(IDEAS.school(i).map((x, n2) => (n2 ? x : cap(x))).join(', '))}. Good preparation, not entry requirements.</p></section>
      <section><h2>${every.length ? 'Find more courses' : 'Find courses'}</h2>${every.length ? '<p>Altiora covers only some courses. Official sites list more:</p>' : `<p>Altiora hasn’t checked any ${esc(name)} courses yet. Universities may well teach it. Official sites list courses:</p>`}${sites([...IDEAS.searches(i), ...(E.countries().length ? IDEAS.FINDERS.filter(([at]) => !IDEAS.searches(i).some(x => x[0] === at)) : [])])}${i.loose ? '<p class="fine">The UK site matches single words, so some results will be for other subjects.</p>' : ''}</section>
      <section><h2>Related fields</h2>${links([...new Set([...IDEAS.under(i), ...i.near.map(IDEAS.byId)])].sort((x, y) => (every.length ? 0 : taught(x) - taught(y))))}</section></div>`;
  }

  /* ─── My shortlist ─── */
  const STATUS = { offer: 'Offer', conditional: 'Offer with conditions', rejected: 'Not offered a place', waitlist: 'On the waiting list' };
  // Worked out once for these grades while the page is open, so saving a closer course doesn't take the others away.
  const nearer = (mine, g, key) => { if (heldCloser?.g !== `${g}|${key}`) heldCloser = { g: `${g}|${key}`, v: E.closer(mine, ideas().kept) }; return heldCloser.v; };
  function shortlist() {
    const mine = E.saved(), kept = ideas().kept.map(IDEAS.byId), savedFields = kept.length ? `<section><h2>Saved fields</h2>${links(kept)}</section>` : '';
    if (!mine.length) return `<div class="wrap"><h1>My shortlist</h1><p>No courses saved yet.</p><div class="acts">${has() ? go('answer', ONWARD, 'main') : ideas().liked.length ? go('deciding', 'See my ideas', 'main') + go('check', 'Check my subjects', 'link') : go('check', 'Check my subjects', 'main')}${go('courses', 'Find a course', 'link')}</div>${savedFields}</div>`;
    trial ??= start();
    const now = E.assess, of = changed() ? E.assessor(trying()) : now, sys = me().qualificationSystem, g = graded() ? grades() : '', P = E.position(), { years } = P, apps = S.getJourney().applications, still = mine.filter(c => !apps[c.id]?.decision && !['submitted', 'not-applying'].includes(apps[c.id]?.status)), sent = !still.length, close = sent || changed() || !g ? null : nearer(still, g, mine.length - still.length);
    const told = c => { const a = apps[c.id]; return a?.decision ? STATUS[a.decision] : a?.status === 'submitted' ? 'Application sent, waiting to hear' : a?.status === 'not-applying' ? 'Not applying' : ''; };
    // Once it is sent or decided, that is the news. Before then: the grades, and the subjects only if something is wrong or open.
    const passed = c => { const d = closed(P, c.id); return d ? { tone: 'caution', text: `Not sent yet. The deadline passed on ${day(d.date)}` } : null; };
    // What it requires, then what only some applicants meet. Neither is said as the other.
    const later = c => {
      const due = deadline(P, c.id), gone = closed(P, c.id), more = now(c).extras, tests = more.filter(e => e.kind === 'test' && !e.optional).map(e => e.name), meet = more.find(e => e.kind === 'interview');
      if (wantsSat(c)) tests.unshift('SAT or ACT');
      return [tests.length ? `${and(tests)} required` : '', more.some(e => e.kind === 'condition' && e.test) ? 'Another test may apply' : '', meet ? meet.text.replace(/\.$/, '') : '', due ? `Apply by ${new Date(`${due.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : '', years === 0 && !gone ? 'Not sent yet' : ''].filter(Boolean).join(' · ');
    };
    const was = c => { const x = now(c).grades.state, y = of(c).grades.state; return x === y ? '' : x === 'below' ? 'On your predicted grades: higher than yours' : x === 'meets' ? 'On your predicted grades: you meet this' : ''; };
    const item = (c, i) => { const t = told(c), sub = subjectLine(c, of(c)), own = gradeLine(of(c), !!g && !sent), gr = own && changed() ? { ...own, text: own.text.replace('You’re predicted', 'You’d have').replace('which you meet', 'which you’d meet') } : own, say2 = [gr, sub && (!gr || ['caution', 'stop'].includes(sub.tone)) ? sub : null];
      return `<li class="row"><a class="row__go" href="#course-${c.id}"><span class="row__name">${esc(E.uni(c))} <span>${esc(E.degree(c))}</span></span><span class="row__say">${t ? tone({ tone: 'plain', text: t }) : `${[passed(c), ...say2].map(x => tone(x)).join('')}${was(c) ? `<span>${esc(was(c))}</span>` : ''}`}</span>${!t && later(c) ? `<span class="row__under">${esc(later(c))}</span>` : ''}</a>${i && ordering ? btn('up', 'Move up', { id: c.id, kind: 'text', more: ` aria-label="Move ${esc(E.short(c))} up"` }) : ''}</li>`; };
    // What isn't confirmed, course by course, unless the course's own line already says it.
    const open2 = new Map(); mine.filter(c => !told(c) && !['caution', 'stop'].includes(subjectLine(c, now(c))?.tone)).forEach(c => { const d = doubt(c, now(c)); if (d) open2.set(d, [...(open2.get(d) ?? []), E.short(c)]); });
    if (!g) grading = true;
    // The student's own grades, or the ones they are trying. They sit above the courses they change, and never share a heading.
    const cells = sys === 'IB' ? pointsPick() : subjects().map(s => `<div><span aria-hidden="true">${esc(s)}</span>${gradePick(s)}</div>`).join('');
    const bar = sent ? '' : grading ? gradeForm() : `<p class="under" role="status">${changed() ? `Trying ${esc(gradesSaid(trying()) || 'no grades')}. Your predicted grades are still ${esc(gradesSaid())}.` : `You’re predicted ${esc(gradesSaid())}`}</p><details class="moved tryout"${changed() ? ' open' : ''}><summary>Try different grades</summary><div class="tryout__set">${cells}</div></details>${changed() ? `<div class="acts tryout__out">${btn('reset', 'Back to my grades')}${btn('use', 'Save these grades', { kind: 'link' })}</div>` : ''}`;
    return `<div class="wrap"><h1>My shortlist</h1>${bar}<ul class="rows rows--list">${mine.map(item).join('')}</ul>
      ${open2.size ? `<h2 class="h2--small">Still to confirm</h2><ul class="plain">${[...open2].map(([d, l]) => `<li>${esc(and(l))}: ${esc(d)}</li>`).join('')}</ul>` : ''}
      <div class="acts">${mine.length > 1 ? go('versus', 'Compare entry requirements') : ''}${go('courses', 'Find another course', 'link')}${mine.length > 2 ? btn('order', ordering ? 'Done' : 'Change order', { kind: 'link' }) : ''}</div>
      ${close ? closerCourses(close, g) : ''}${savedFields}</div>`;
  }
  // Courses nearer the student's grades: any that match first, wherever they are, then the nearest above. Nothing is taken off the shortlist.
  function closerCourses({ match, same, related, branch, none, where }, g) {
    const part = (l, title, under) => (l.length ? `<h3>${esc(title)}</h3><ul class="rows">${l.map(x => row(E.byId(x.id), E.assess, { save: true, said: true, under: under(E.byId(x.id)) })).join('')}</ul>` : ''), near2 = l => Math.min(...l.map(x => x.assessment.grades.short?.steps ?? 0));
    const parts = [[same, `${cap(fieldsOf(same.map(x => E.byId(x.id))))} at other universities`, () => ''], [related, branch ? 'Other branches of engineering' : 'Related subjects', fieldName]].filter(([l]) => l.length).sort((a, b) => near2(a[0]) - near2(b[0]));
    const no = none.length ? `We found no ${E.saved().some(c => E.assess(c).grades.state === 'meets') ? 'other ' : ''}${none.map(a => (a === 'engineering' ? a : low(IDEAS.byId(a).name))).join(' or ')} course on Altiora in ${where.map(inThe).join(' or ')} where you meet the subjects and grades.` : '';
    return `<section id="closer" tabindex="-1"><h2>Closer to ${complete() ? esc(g) : 'your grades'}</h2>${match.length || parts.length ? `<p>Keep the courses you want most. ${esc(no)}${match.length ? ' Meeting the grades doesn’t guarantee an offer.' : ''}</p>${part(match, 'You meet the grades for these', c => [fieldName(c), where.includes(c.country) ? '' : E.COUNTRY[c.country]].filter(Boolean).join(', '))}${parts.map(x => part(...x)).join('')}${match.length ? '' : `<p>Universities offer many more, and these official sites list them:</p>${finders()}`}` : `<p>Altiora has no course closer to your grades in these fields. Universities offer many more, and these official sites list them:</p>${finders()}`}</section>`;
  }
  function gradeForm() {
    const sys = me().qualificationSystem;
    if (!sys || !subjects().length) return '';
    return `<fieldset class="grades"><legend>Your predicted ${sys === 'IB' ? 'points' : sys === 'US_AP' ? 'scores' : 'grades'}</legend><div class="tryout__set">${sys === 'IB' ? myPoints('Total points') : subjects().map(s => `<div><span aria-hidden="true">${esc(s)}</span>${myGrade(s)}</div>`).join('')}</div></fieldset>`;
  }
  function versus() {
    const mine = E.saved();
    if (mine.length < 2) return shortlist();
    pair = [pair[0], pair[1]].map((id, i) => (mine.some(c => c.id === id) ? id : mine[i].id)); if (pair[0] === pair[1]) pair[1] = mine.find(c => c.id !== pair[0]).id;
    const P = E.position(), [x, y] = pair.map(E.byId), facts = c => { const a = E.assess(c), k = t => a.extras.filter(e => e.kind === t), due = deadline(P, c.id), gone = closed(P, c.id); return { Subjects: subjectLine(c, a)?.text ?? 'Add your subjects to compare', Grades: a.grades.offer ? `${a.grades.boundary ? 'Guide grades: ' : ''}${a.grades.asks ?? a.grades.offer}${a.grades.named.length ? `, with ${and(askedIn(a.grades).map(v => `${v.need} in ${v.subject}`))}` : ''}` : a.grades.reason === 'whole' ? 'No fixed grade offer. Your grades still count, as part of your whole application' : 'Not checked for your qualification', 'Admissions test': and(k('test').map(e => `${e.name}${e.optional ? ' (optional)' : ''}`)) || (wantsSat(c) ? 'SAT or ACT' : testText(c)), Interview: k('interview').length ? (/some/.test(k('interview')[0].text) ? 'Some applicants are invited' : 'Yes') : E.interview(c.id) ? 'None listed' : 'Not checked yet', 'Apply by': due ? day(due.date) : gone ? `${day(gone.date)}, which has passed` : 'No date published yet', Country: E.COUNTRY[c.country], 'How sure is this?': { verified: 'Confirmed on the university’s page', partly: 'Some details not confirmed', unchecked: 'Not checked yet' }[a.confidence.level] }; };
    const fx = facts(x), fy = facts(y), keys = Object.keys(fx).map(k => [k, fx[k], fy[k]]), diff = keys.filter(([, a, b]) => a !== b), same = keys.filter(([, a, b]) => a === b), who = c => `<span class="versus__who">${esc(E.short(c))}</span>`;
    const head = i => (mine.length > 2 ? select('pair', `Course ${i + 1}`, mine.map(c => [c.id, E.short(c)]), pair[i], { id: String(i) }) : esc(E.short([x, y][i])));
    return `<div class="wrap">${backTo()}<h1>Compare entry requirements</h1><table class="versus"><thead><tr><td></td><th scope="col">${head(0)}</th><th scope="col">${head(1)}</th></tr></thead><tbody>${diff.map(([k, a, b]) => `<tr><th scope="row">${k}</th><td>${who(x)}${esc(a)}</td><td>${who(y)}${esc(b)}</td></tr>`).join('') || '<tr><td colspan="3">Altiora has no differences recorded between these two.</td></tr>'}</tbody></table>
      ${same.length ? `<details class="moved"><summary>The same for both</summary><dl class="facts">${same.map(([k, a]) => `<div><dt>${k}</dt><dd>${esc(a)}</dd></div>`).join('')}</dl></details>` : ''}</div>`;
  }

  /* ─── My plan ─── */
  /* A test date belongs to the courses it is the last one for: Cambridge's ESAT closes in September, Imperial's in December. Once the
   * student has registered, it is the sitting they are taking. lifecycle.js works out each course's last dates; nothing is decided here. */
  const testOf = (P, d) => (d.kind?.startsWith('test') ? Object.values(P.life.tests).find(t => d.title.split(/\W+/).includes(t.test)) ?? optionalOnly(d) : null);
  // lifecycle.js keeps no record of a test that every saved course leaves optional, but its dates still apply.
  const optionalOnly = d => { const test = /^(UCAT|TMUA|ESAT|TARA|LNAT|STEP)\b/.exec(d.title)?.[1]; return test && { test, name: test, stage: 'open', shut: [], open: [], missedFor: [] }; };
  function testFor(P, t, d, reg) {
    const missed = c => t.missedFor.some(x => x.id === c), own = d.targets.map(x => x.id).filter(c => !missed(c)), known = [...t.shut, ...t.open], several = /last|paper/i.test(d.title);
    if (['registered', 'taken'].includes(t.stage) && (reg || !several)) return reg || d.date > t.sitFrom || (d.endDate ?? d.date) < t.sitFrom ? [] : own;
    // A course's last date of this kind: from its record where lifecycle.js keeps one, else (an optional test) from the dates listed for it.
    const last = c => known.find(x => x.id === c)?.[reg ? 'closes' : 'sitBy'] || P.dates.filter(x => x.kind === d.kind && testOf(P, x)?.test === t.test && x.targets.some(y => y.id === c)).map(x => x.endDate ?? x.date).sort().pop();
    return own.filter(c => !(reg && t.shut.some(x => x.id === c)) && (/paper/.test(d.title) ? last(c) >= d.date : last(c) === (d.endDate ?? d.date)));
  }
  const optional = (t, c) => E.records(E.byId(c)).find(r => r.category === 'admissionsTests')?.entry?.items?.some(x => x.startsWith(t.test) && /optional/i.test(x));
  // The dates that still apply to this student, each with only the courses it is for.
  const relevant = (P, l) => l.map(d => { const t = testOf(P, d); if (!t || !d.targets?.length) return d; const ids = testFor(P, t, d, d.kind === 'test-registration'); return { ...d, targets: d.targets.filter(x => ids.includes(x.id)), title: testTitle(t.name, d.kind === 'test-registration', d.title), last: true, optional: ids.filter(c => optional(t, c)) }; }).filter(d => !d.last || d.targets.length);
  const testTitle = (name, reg, was = '') => (reg ? (/before this date/.test(was) ? `Register for the ${name} before this date` : `${name} registration closes`) : /paper \d/.test(was) ? `Sit ${was}` : /last/i.test(was) ? `Last day to sit the ${name}` : `Sit the ${name}`);
  // The university is enough when every course saved there is included. Otherwise the course is named.
  const places = (ids, may = []) => { const l = [...new Set(ids.map(id => { const c = E.byId(id), at = E.saved().filter(x => x.university === c.university); return (at.every(x => ids.includes(x.id)) ? E.uni(c) : E.short(c)) + (may.includes(id) ? ' (optional)' : ''); }))]; return and(l); };
  // Which saved courses a date is for: always for a test, and otherwise when the student has saved others it doesn't apply to.
  const forWhom = d => { const ids = (d?.targets ?? []).map(t => t.id), all = E.saved(); return !ids.length || !d.last && (/: /.test(d.title) || all.some(c => d.title.startsWith(E.uni(c)))) ? '' : d.last ? ` for ${places(ids, d.optional)}` : ids.length < all.length ? ` for ${and(ids.map(id => E.short(E.byId(id))))}` : ''; };
  // The plan's sentences, without “2027 entry”.
  const plainly = t => String(t ?? '').replace(/^Ask for your reference$/, 'Ask your school for your reference').replace(/^Check whether (\d{4}) entry needs the (.+)$/, 'Check whether you’ll need the $2 to start in $1').replace(/\b(for|For) (\d{4}) entry/g, '$1 students starting in $2');
  const because = c => plainly(c.short ?? c.why).replace(/^UCAS application deadline: (.+)\.$/, 'The UCAS application deadline is $1.');
  const LEAD = { reference: ['ref', 'I’ve asked'], 'ask-school': ['ask', 'I’ve asked'], draft: ['draft', 'I’ve finished a draft'], 'offer-conditions': ['offer', 'I’ve written them down'], submit: ['sent', 'I’ve sent it'], 'test-book': ['booked', 'I’ve registered'] };
  // What a test's initials stand for, said once beside them.
  const inFull = name => admissionTestInfo[name]?.fullName.replace(/ \(.*\)$/, '') ?? '', TESTS = /\b(UCAT|TMUA|ESAT|TARA|LNAT|STEP)\b/;
  const standsFor = (...said) => { const t = said.join(' ').match(TESTS)?.[1]; return t ? ` ${t} stands for ${inFull(t)}.` : ''; };
  // The courses a test question is about, when neither the question nor its reason names one.
  function aboutTest(P, q) {
    const t = P.life.tests[q.id.split(':')[1]], ids = t ? [...new Set([...t.open, ...t.shut].map(x => x.id))] : [], said = `${q.text} ${q.why}`;
    return (!ids.length || ids.some(id => said.includes(E.uni(E.byId(id)))) ? '' : ` It’s for ${places(ids)}.`) + standsFor(q.text);
  }
  /* Which courses were sent. Saving a course never means applying to it, so when several could be meant none is ticked and the student says. */
  const whichSent = c => `<section class="focus" data-choosing><h2 id="which" tabindex="-1">Which applications have you sent?</h2><div class="ticks">${c.ids.map(id => `<label class="tick"><input type="checkbox" data-sent="${esc(id)}"><span>${esc(E.short(E.byId(id)))}</span></label>`).join('')}</div><div class="acts">${btn('sent-these', 'Save', { kind: 'lime' })}${btn('sent-none', 'Cancel', { kind: 'light' })}</div></section>`;
  const unsent = ids => { const apps = S.getJourney().applications; return (ids ?? []).filter(id => isSaved(id) && !['submitted', 'not-applying'].includes(apps[id]?.status)); };
  // The next five starts, with the school year each one follows, in the words of the student's qualification. A year already saved stays in the list.
  const SCHOOL = { IB: k => `Year ${13 - k} or Grade ${12 - k}`, US_AP: k => `Grade ${12 - k}`, HK_DSE: k => `Form ${6 - k}`, SG_A_Level: () => '' };
  function years(now) {
    const { startMonth } = E.planning(), y = Number(E.today.slice(0, 4)), next = Number(E.today.slice(5, 7)) >= startMonth ? y + 1 : y, stage = SCHOOL[me().qualificationSystem] ?? (k => `Year ${13 - k}`), l = [0, 1, 2, 3, 4].map(k => [next + k, `${next + k}${stage(k) ? ` (${stage(k)} now)` : ''}`]);
    return [['', 'Choose a year'], ...(now && !l.some(x => x[0] === now) ? [[now, now]] : []), ...l, ['unsure', 'Not sure']];
  }
  // Asked once. After “Not sure” it is a link, not a question.
  const askYear = () => (me().entryUnsure ? `<p class="index">${go('profile', 'Choose a starting year', 'link')}</p>` : select('entry', 'When would you start university?', years(), '', { seen: true }));
  /* Nothing saved yet: carry on from wherever the student got to. Someone two or more years away is choosing subjects, not courses, so
   * fields and subjects come first. Without a starting year, having no subjects yet says the same. */
  function begin(years) {
    const { liked, kept: ids } = ideas(), kept = ids.map(IDEAS.byId), at = kept.find(i => IDEAS.every(i, E.list).length) ?? kept[0], none = at && !IDEAS.every(at, E.list).length, name = at ? low(at.name) : '', early = (years ?? (has() ? 1 : 3)) >= 2, choosing2 = years === 2;
    const see = kind => go(`field-${at.id}`, `See ${name}`, kind), compare = kind => btn('try', 'Compare subjects', { kind }), mine = has() ? '' : go('check', 'Check my subjects', 'link'), others = kept.length > 1 ? go('shortlist', 'All your saved fields', 'link') : '';
    const save = none ? `Altiora hasn’t checked any ${name} courses yet. Find one on an official site, then add its dates below.` : 'Save a course you like, and its dates and next steps will appear here.';
    const away = none ? ` Altiora hasn’t checked any ${name} courses yet, so its page links to official sites.` : '';
    const [title, text, acts] = at && early ? (choosing2 ? [`Which subjects do you need for ${name}?`, (has() && !none ? 'Compare subjects to see which courses each choice opens or closes.' : 'See which school subjects are required, and which ones help.') + away, has() && !none ? compare('main') + see('link') : see('main') + mine]
        : [`What would you study in ${name}?`, `See the topics, and which school subjects help.${away}`, see('main') + (has() ? compare('link') : mine)])
      : at ? [`Where could you study ${name}?`, save, see('main') + mine]
      : liked.length ? ['Look through your ideas', early ? 'Save the fields you like, then see which school subjects they need.' : save, go('deciding', 'See my ideas', 'main') + (has() ? go('answer', ONWARD, 'link') : mine)]
      : has() ? (early ? ['Where could your subjects lead?', 'See the fields that use them, or compare a different choice.', go('answer', ONWARD, 'main') + compare('link')] : [years === 0 ? 'Find courses to apply for' : 'Find a course you like', years === 0 ? 'Each course has its own deadline. Save one to see its date and what to do next.' : save, go('answer', ONWARD, 'main') + go('deciding', 'Explore my interests', 'link')])
      : [choosing2 ? 'Choosing your subjects?' : 'What could you study?', choosing2 ? 'Start with what you enjoy, then see which school subjects each field needs.' : early && years ? 'You don’t need to choose a course yet. Start with what you enjoy.' : save, go('deciding', 'Explore my interests', 'main') + go('check', 'Check my subjects')];
    return `<section><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="acts">${acts}${others}</div></section>`;
  }
  // A saved course that names a subject the student doesn't take. Not once it is sent, dropped or closed: there is nothing left to do about it then.
  function missingSubject(P, mine) {
    const apps = S.getJourney().applications, l = has() ? mine.filter(c => !['submitted', 'not-applying'].includes(apps[c.id]?.status) && !apps[c.id]?.decision && !closed(P, c.id) && E.assess(c).subjects.state === 'missing') : [];
    if (!l.length) return null;
    const c = l.find(x => E.tier(E.assess(x)) === 'not') ?? l[0], a = E.assess(c), sure = E.tier(a) === 'not', it = a.subjects.missing.length > 1 ? 'them' : 'it', add = a.subjects.missing.length === 1 ? asSubject(plainSubject(a.subjects.missing[0])) : null, late = P.years === 0;
    return { title: `${E.short(c)} ${sure ? 'requires' : 'may require'} ${and(a.subjects.missing.map(plainSubject))}`,
      text: `You don’t take ${it}. ${sure ? (late ? 'Look for a similar course that doesn’t require it.'.replace('it.', `${it}.`) : `See what would change if you did, and ask your school whether you still can.`) : 'Ask the university before you plan around this course.'}${l.length > 1 ? ` Check ${and(l.filter(x => x !== c).map(E.short))} too.` : ''}`,
      course: c.id, act: late ? go('courses', 'Find another course', 'lime') : add ? btn('try-add', `Compare adding ${add}`, { id: add, kind: 'lime' }) : btn('try', 'Compare subjects', { kind: 'lime' }) };
  }
  // Every course still in play asks for more than the student is predicted. Null once one doesn't. It is about the ones not sent yet: nothing changes an application that has gone.
  function reaching(mine) {
    const apps = S.getJourney().applications, l = mine.filter(c => apps[c.id]?.status !== 'not-applying' && apps[c.id]?.decision !== 'rejected');
    const left = l.filter(c => apps[c.id]?.status !== 'submitted' && !apps[c.id]?.decision), some = left.length < l.length;
    if (!left.length || l.some(c => E.assess(c).grades.state !== 'below')) return null;
    const x = E.closer(left, ideas().kept), away = x?.match.length && x.match.every(m => !x.where.includes(m.country)) ? E.byId(x.match[0].id) : null, far = Math.min(...l.map(c => E.assess(c).grades.short?.steps ?? Infinity)), any = x && [...x.match, ...x.same, ...x.related].some(y => (y.assessment.grades.short?.steps ?? 0) < far), g = grades();
    return { title: left.length > 1 ? `Every course ${some ? 'you haven’t applied to yet' : 'you’ve saved'} asks for more than ${g}` : `${E.short(left[0])} asks for more than ${g}`, text: away ? `Keep ${l.length > 1 ? 'the ones you want most' : 'it if you want it'}. You meet the grades for ${E.short(away)}${away.university.includes(E.COUNTRY[away.country]) ? '' : ` in ${inThe(away.country)}`}.` : any ? `Keep ${l.length > 1 ? 'the ones you want most' : 'it if you want it'}, and add one or two ${x.match.length ? 'whose grades you meet' : 'closer to your grades'}.` : 'None in the same fields and countries is closer on Altiora. Look at another country or a related subject.', act: any ? ['closer', 'See closer courses'] : ['look', 'Find another course'] };
  }
  const remove = (kind, id, title) => btn('remove', 'Remove', { id: `${kind}|${id}`, kind: 'text', more: ` aria-label="Remove ${esc(title)}"` });
  // One page: what to do now, then everything with a date, in order.
  function plan() {
    const P = E.position(), w = E.week(P), mine = E.saved(), noYear = P.entryYear == null, gap = noYear || !has();
    const missed = Object.values(P.life.tests).filter(t => t.missedFor?.length), booked = Object.values(P.life.tests).filter(t => t.stage === 'registered' && !P.life.milestones.some(m => m.id === `sit:${t.test}` && !m.done));
    // Only what the dates show. Whether a university would still consider an application is the university's answer. The date still open is in the timeline.
    const ask = missed.map(t => `<li class="row"><div class="row__go"><span class="row__name">Ask ${esc(and([...new Set(t.missedFor.map(x => E.uni(E.byId(x.id))))]))} about the ${esc(t.name)}</span><span class="row__under">${esc(plainly(t.gone).replace(t.missedFor.length === 1 ? ` for ${t.missedFor[0].name}` : '\u0000', '') || `Registration closed on ${day(t.closedOn)}.`)} Ask whether you still have an option this year. <a class="link" href="${esc(t.link.url)}" target="_blank" rel="noopener">${esc(t.link.label)}</a></span></div></li>`).join('');
    const sat = booked.map(t => `<p class="lead">${esc(t.name)}: ${esc(t.line.replace('You’re registered. The next sitting is', 'your sitting is'))}</p>`).join('');
    // A portfolio has no date, so it leads only when nothing else is waiting, and otherwise comes last.
    const folio = w.due.filter(c => c.key.startsWith('portfolio')), due = w.due.filter(c => !folio.includes(c)), waiting = w.own.length || ask || sat || relevant(P, w.dates).length || (P.life.stepsMissed ?? []).length;
    const q = w.questions[0], lead = q ? null : due[0] ?? (waiting ? null : folio[0]) ?? null, rest = q ? due : due.slice(1), last = folio.filter(c => c !== lead), writes = !!lead && ['submit', 'draft'].includes(lead.tasks[0].type);
    const acts = c => { const t = c.tasks[0], [k, l] = t.type === 'deadline' ? ['took', c.done ?? 'Done'] : LEAD[t.type] ?? ['done', 'Done']; return btn('step', l, { id: `${k}|${c.key}`, kind: c === lead ? 'lime' : 'text' }); };
    const heading = c => plainly(c.title) + (c.ids && c.key.startsWith('register:') ? ` for ${places(c.ids)}` : ''), link = c => (c.source ? `<a class="link" href="${esc(c.source.url)}" target="_blank" rel="noopener">${esc(c.source.label)}</a>` : ['test-book', 'test-check'].includes(c.tasks[0].type) ? tools.official(c.tasks[0].params.test) : '');
    const top = choosing ? whichSent(choosing) : q ? `<section class="focus"><h2>${esc(q.text)}</h2><p>${esc(plainly(q.why) + aboutTest(P, q))}</p><div class="acts">${q.options.map((o, i) => btn('reply', o.label, { id: `${q.id}|${o.value}`, kind: i || q.even ? 'light' : 'lime' })).join('')}</div></section>`
      : lead ? `<section class="focus"><h2>${esc(heading(lead))}</h2><p>${esc(because(lead) + standsFor(lead.title))} ${link(lead)}</p><div class="acts">${acts(lead)}${writes ? go('statement', 'Personal statement', 'light') : ''}</div></section>` : '';
    // Closed too long ago to be asked about first, and still not marked. Either it was sent, or the university is the one to ask.
    const shut = mine.filter(c => { const d = closed(P, c.id), a = S.getJourney().applications[c.id]; return d && !a?.status && !a?.decision && AltioraDeadlines.daysBetween(d.date, E.today) > 60; });
    const late = shut.length ? `<li class="row"><div class="row__go"><span class="row__name">The deadline for ${esc(and(shut.map(E.short)))} has passed</span><span class="row__under">It was ${day(closed(P, shut[0].id).date)}. If you applied, record it here. If not, ask the university whether it still accepts applications.</span></div>${btn('applied', 'I applied', { id: shut.map(c => c.id).join('|'), kind: 'text' })}</li>` : '';
    const lostStep = (P.life.stepsMissed ?? []).map(d => `<li class="row"><div class="row__go"><span class="row__name">Ask ${esc(and([...new Set(d.targets.map(t => E.uni(E.byId(t.id))))]))} about ${esc(d.step.about)}</span><span class="row__under">The last day was ${day(d.endDate ?? d.date)}. Ask whether you still have an option this year. <a class="link" href="${esc(d.source.url)}" target="_blank" rel="noopener">${esc(d.source.label)}</a></span></div></li>`).join('');
    const reach = reaching(mine), lacks = missingSubject(P, mine), empty = !top && !choosing && !last.length && !w.own.length && !ask && !late && !lostStep && !sat && !relevant(P, w.dates).length;
    const ahead = [...relevant(P, P.dates).map(d => [d.date, d.title + forWhom(d)]), ...w.tasks.map(i => [i.dueDate, i.text])].filter(x => x[0] >= E.today).sort((a, b) => a[0].localeCompare(b[0]))[0], next = ahead ? `${ahead[1]}, ${day(ahead[0])}` : w.later[0] ? plainly(w.later[0].title) : '', then = ahead ? null : w.later[0] ?? null;
    // Quiet is only said when Altiora knows enough to say it.
    const started = has() || ideas().liked.length || ideas().kept.length, several = mine.length > 1, first = mine[0];
    const quiet = !empty ? '' : !mine.length ? begin(P.years) + (noYear && started ? askYear() : '')
      : !has() ? `<section><h1>${esc(several ? 'Check your subjects against your saved courses' : `What does ${E.short(first)} require?`)}</h1><p>Add the subjects you’re taking or considering to see what’s missing.</p><div class="acts">${go('check', 'Check my subjects', 'main')}</div></section>`
      : lacks ? `<section class="focus"><h1>${esc(lacks.title)}</h1><p>${esc(lacks.text)}</p><div class="acts">${lacks.act}${go(`course-${lacks.course}`, 'See course', 'light')}</div></section>`
      : reach ? `<section class="focus"><h1>${esc(reach.title)}</h1><p>${esc(reach.text)}</p><div class="acts">${btn(...reach.act, { kind: 'lime' })}</div></section>`
      // Never “nothing to do” while something is still open, even if it has no date yet.
      : noYear ? `<section><h1>${several ? 'What do your saved courses require?' : `What does ${esc(E.short(first))} require?`}</h1><p>Dates will appear here once you choose a starting year.</p><div class="acts">${several ? go('versus', 'Compare entry requirements', 'main') : go(`course-${first.id}`, 'See course', 'main')}</div></section>`
      : `<section class="quiet"><h1>${w.later.length || w.tasks.length ? 'No deadlines this week' : 'Nothing to do this week'}</h1>${next ? `<p>Next: ${esc(next)}.${standsFor(next)}</p>` : ''}${then ? `<div class="acts">${acts(then)}${link(then)}</div>` : P.years ? `<div class="acts">${P.years >= 2 ? btn('try', 'Compare subjects') : several ? go('versus', 'Compare entry requirements') : go('courses', 'Find another course')}</div>` : ''}</section>`;
    const row = c => `<li class="row"><div class="row__go"><span class="row__name">${esc(heading(c))}</span><span class="row__under">${esc(because(c))} ${link(c)}</span></div>${acts(c)}</li>`;
    const list = `${lacks && !quiet ? `<li class="row"><div class="row__go"><span class="row__name">${esc(lacks.title)}</span><span class="row__under">${esc(lacks.text)}</span></div>${go(`course-${lacks.course}`, 'See course', 'text')}</li>` : ''}${reach && (!quiet || lacks) ? `<li class="row"><div class="row__go"><span class="row__name">${esc(reach.title)}</span><span class="row__under">${esc(reach.text)}</span></div>${btn(reach.act[0], 'See courses', { kind: 'text' })}</li>` : ''}${rest.map(row).join('')}${ask}${lostStep}${late}${w.own.map(i => `<li class="row"><div class="row__go"><span class="row__name">${esc(i.text)}</span><span class="row__under">Your task, by ${day(i.dueDate)}</span></div>${btn('own-done', 'Done', { id: i.id, kind: 'text' })}${remove('task', i.id, i.text)}</li>`).join('')}${last.map(row).join('')}`;
    return `<div class="wrap"><p class="under">${esc([P.group, sayYear(P.entryYear)].filter(Boolean).join(' · '))}</p>${quiet || `<h1 class="vh">My plan</h1>${top}`}${sat}
      ${list ? `<ul class="rows">${list}</ul>` : ''}${gap && (!quiet || mine.length) ? `${noYear ? askYear() : ''}${has() || quiet ? '' : go('check', 'Check my subjects')}` : ''}${timeline(P, w, !!lacks)}${strip(P, writes)}</div>`;
  }
  const older = () => { const items = S.getPlanItems().filter(i => KEEP[i.type] === 'retired'), p = me(); return { items, marks: p.gradeLog ?? [], projects: p.projects ?? [], scores: p.attempts ?? [], notes: p.notes ?? '' }; };
  // A grade set on Profile is logged by state.js as it is saved. That alone is not an older record.
  const kept2 = o => o.items.length + o.marks.filter(m => !['working', 'predicted'].includes(m.kind)).length + o.projects.length + o.scores.length + (o.notes ? 1 : 0);
  // The statement appears when this student's own UK application is within six months and not sent, or once they have written something.
  function writing(P) {
    if (Object.values(S.getStatementDrafts()).some(Boolean)) return true;
    const apps = S.getJourney().applications, left = E.saved().filter(c => c.country === 'UK' && !['submitted', 'not-applying'].includes(apps[c.id]?.status)), on = left.map(c => deadline(P, c.id)?.date ?? P.life.milestones.find(m => m.id === 'apply')?.from).filter(Boolean).sort()[0];
    return !!on && on >= E.today && AltioraDeadlines.daysBetween(E.today, on) <= 183;
  }
  function strip(P, linked) {
    const k = kept2(older()), uk = !linked && writing(P);
    const links = [uk ? go('statement', 'Personal statement', 'link') : '', k ? go('older', 'Your older notes and records', 'link') : ''].filter(Boolean).join('');
    return `${links ? `<p class="strip">${links}</p>` : ''}<details class="moved"><summary>Add a task or date</summary><form class="own" data-form="own"><label for="own">What is it?</label><input id="own" maxlength="120" autocomplete="off"><label for="ownDate">Date</label><input id="ownDate" type="date" min="${E.today}"><label for="ownWho">Type</label><select id="ownWho"><option value="">My task</option><option value="me">A date to remember</option><option value="school">A school deadline</option></select><button type="submit" class="btn">Add</button></form></details>`;
  }
  // Only dates a university published or the student added. Estimates and retired steps never leave Altiora.
  const dated = P => relevant(P, P.dates).filter(d => !d.done);
  function timeline(P, w, lacks) {
    const asked = Object.values(P.life.tests).filter(t => t.missedFor?.length).map(t => t.test), later = w.later.filter(c => !(c.tasks[0].type === 'test-late' && asked.includes(c.tasks[0].params?.test)) && !(lacks && c.tasks[0].type === 'subject-check'));   // already asked about above
    const SURE = { official: 'Official', typical: 'Estimated', suggested: 'Suggested' }, own = S.getDeadlines(), mine = m => own.find(d => `date:${d.id}` === m.id), kind = m => SURE[m.sure] ?? (mine(m)?.owner === 'school' ? 'School date' : 'Yours');
    const tasks = P.items.filter(i => i.type === 'own' && !i.done && i.status === 'open' && !w.own.includes(i)).map(i => ({ id: '', task: i, title: i.text, from: i.dueDate, to: i.dueDate, sure: 'student' }));
    // A test's recorded dates replace its two milestones, so each names its own courses. The other recorded dates the milestones leave out are added.
    const set = t => P.life.milestones.some(m => m.id === `sit:${t?.test}` && m.sure === 'student'), all = relevant(P, P.dates).filter(d => !(d.last && d.kind === 'test' && set(testOf(P, P.dates.find(x => x.id === d.id))))), has2 = m => m.test && !m.done && m.sure !== 'student' && all.some(d => d.last && testOf(P, P.dates.find(x => x.id === d.id))?.test === m.test);
    const more = all.filter(d => !P.life.milestones.some(m => m.id === `date:${d.id}`)).map(d => ({ id: `date:${d.id}`, title: d.title, from: d.date, to: d.endDate ?? d.date, sure: d.sourceType === 'official' ? 'official' : 'student', done: d.done }));
    const list = [...P.life.milestones.filter(m => !has2(m)), ...more, ...tasks].filter(m => m.id !== 'first-courses').map(m => (mine(m) ? { ...m, done: mine(m).done } : m)).sort((a, b) => a.from.localeCompare(b.from)), done = list.filter(m => m.done), ahead = list.filter(m => !m.done && !(m.sure === 'typical' && m.to < E.today)), years2 = [...new Set(ahead.map(m => m.from.slice(0, 4)))];
    const on = m => { const t = P.life.tests[m.test]; return all.find(d => `date:${d.id}` === m.id) ?? P.deadlines.records.find(d => `date:${d.id}` === m.id) ?? (t && !m.done ? { title: m.title, last: true, targets: t.open.length ? t.open : t.shut.length ? t.shut : ['SAT', 'ACT'].includes(t.test) ? P.targets.filter(x => x.satAct) : [] } : null); };
    const span = m => (m.sure === 'typical' ? cap(m.when.replace(/^usually /, '')).replace(/ (\d{4})(?= to)/, (_, y2) => (m.from.slice(0, 4) === m.to.slice(0, 4) ? '' : ` ${y2}`)).replace(m.from.slice(0, 4) === m.to.slice(0, 4) ? ` ${m.from.slice(0, 4)}` : '\u0000', '') : [...new Set([m.from, m.to])].map(d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })).join(' to ').replace(/^(\d+) (\w+)(?= to \d+ \2$)/, '$1') + (on(m)?.time ? `, ${on(m).time}` : ''));
    const named2 = m => (/^Register for the/.test(m.title) && P.life.tests[m.test] ? (m.sure === 'official' ? testTitle(P.life.tests[m.test].name, true) : `${P.life.tests[m.test].name} registration`) : m.title.replace('Settle the list you’ll apply to', 'Decide which courses to apply for')) + forWhom(on(m));
    const undo2 = m => (m.task ? remove('task', m.task.id, m.title) : mine(m) ? remove('date', mine(m).id, m.title) : '');
    return `${years2.map(y => `<section class="year"><h2>${y}</h2><ol>${ahead.filter(m => m.from.startsWith(y)).map(m => `<li><span>${esc(span(m))}</span><span>${esc(named2(m))}<small${m.sure === 'official' ? ' class="tone--ok"' : ''}>${kind(m)}</small>${m.sure === 'official' && m.to < E.today ? '<small>Passed</small>' : ''}${undo2(m)}</span></li>`).join('')}</ol></section>`).join('')}
      ${(P.deadlines.routes ?? []).filter(r => r.said).map(r => `<p class="fine">${esc(r.text)} ${btn('route', 'Change', { id: `${r.id}:${P.deadlines.entryYear}`, kind: 'link' })}</p>`).join('')}
      ${ahead.some(m => m.sure === 'typical') ? '<p class="fine">Estimated dates are based on earlier years.</p>' : ''}
      ${dated(P).length ? `<div class="acts">${btn('calendar', `Add ${n(dated(P).length, 'date')} to my calendar`)}</div>` : ''}
      ${later.length ? `<details class="moved"><summary>To do, with no deadline <span>${later.length}</span></summary><ul class="plain">${later.map(c => `<li><strong>${esc(plainly(c.title))}.</strong> ${esc(because(c) + standsFor(c.title))}</li>`).join('')}</ul></details>` : ''}
      ${done.length ? `<details class="moved"><summary>Done <span>${done.length}</span></summary><ul class="plain">${done.map(m => `<li>${esc(m.title)}${mine(m) ? ` ${remove('date', mine(m).id, m.title)}` : ''}</li>`).join('')}</ul></details>` : ''}`;
  }
  const QUESTIONS = [['q1', 'Why do you want to study this course or subject?'], ['q2', 'How have your qualifications and studies helped you to prepare for this course or subject?'], ['q3', 'What else have you done to prepare outside of education, and why are these experiences useful?']];
  const lengths = () => { const d = S.getStatementDrafts(), k = QUESTIONS.map(([q]) => (d[q] ?? '').length); return { each: k, all: k.reduce((a, b) => a + b, 0) }; };
  const counts = () => { const l = lengths(), short = l.each.map((k, i) => (k && k < 350 ? i + 1 : 0)).filter(Boolean); return l.all ? `${l.all.toLocaleString('en-GB')} of 4,000 characters.${short.length ? ` ${short.length === 1 ? `Answer ${short[0]} needs` : `Answers ${and(short.map(String))} each need`} at least 350.` : ''}` : ''; };
  function statement() {
    const d = S.getStatementDrafts(), st = S.getAchievements();
    return `<div class="wrap wrap--read">${backTo()}<h1>Personal statement</h1><p class="fine" id="count">${counts()}</p>${QUESTIONS.map(([q, t]) => `<label class="write"><span>${esc(t)}</span><textarea data-act="draft" data-id="${q}" rows="6">${esc(d[q] ?? '')}</textarea></label>`).join('')}
      <div id="checks">${tools.review()}</div>
      <h2>Your experiences</h2><p>Note what you did and what it taught you, then use it in your answers above.</p>${st.map(a => `<details class="moved" data-key="${esc(a.id)}"><summary>${esc(a.title)}</summary><label class="write"><span>What I did</span><textarea data-act="story" data-id="${esc(a.id)}|${a.whatIDid || !a.description ? 'whatIDid' : 'description'}" rows="3">${esc(a.whatIDid || a.description)}</textarea></label><label class="write"><span>What it taught me</span><textarea data-act="story" data-id="${esc(a.id)}|whatItTaught" rows="3">${esc(a.whatItTaught)}</textarea></label>${remove('story', a.id, a.title)}</details>`).join('')}
      <form class="own" data-form="story"><label for="storyName">New</label><input id="storyName" maxlength="120" autocomplete="off" placeholder="A project, job, club or book"><button type="submit" class="btn">Add</button></form></div>`;
  }
  function olderPage() {
    const o = older(), item = (kind, x, text) => `<li class="row"><div class="row__go row__go--one">${text}</div>${btn('forget', 'Remove', { id: `${kind}|${x.id}`, kind: 'text', more: ` aria-label="Remove ${esc(x.title ?? x.subject ?? x.test)}"` })}</li>`;
    return `<div class="wrap wrap--read">${backTo()}<h1>Your older notes and records</h1>${kept2(o) ? '<p>Saved from earlier versions of Altiora, for you to look back on. You don’t need to do anything with them.</p>' : '<p>Nothing here.</p>'}
      ${o.notes ? `<label class="write"><span>Notes</span><textarea data-act="notes" rows="4">${esc(o.notes)}</textarea></label>` : ''}
      ${o.marks.length ? `<h2>Marks</h2><ul class="rows">${o.marks.map(m => item('gradeLog', m, esc([m.subject, m.grade || (m.score != null ? `${m.score}/${m.outOf}` : ''), m.topic, day(m.date)].filter(Boolean).join(', ')))).join('')}</ul>` : ''}
      ${o.scores.length ? `<h2>Test scores</h2><ul class="rows">${o.scores.map(x => item('attempts', x, esc([x.test, x.total, x.official ? 'official' : 'practice', x.date ? day(x.date) : ''].filter(v => v !== '' && v != null).join(', ')))).join('')}</ul>` : ''}
      ${o.projects.length ? `<h2>Projects</h2><ul class="rows">${o.projects.map(x => item('projects', x, `<strong>${esc(x.title)}</strong> ${esc([x.goal, ...(x.milestones ?? []).map(m => m.text)].filter(Boolean).join('. '))}`)).join('')}</ul>` : ''}
      ${o.items.length ? `<h2>Steps</h2><ul class="plain">${o.items.map(i => `<li>${esc(i.text)}${i.done ? ' (done)' : ''}</li>`).join('')}</ul>` : ''}<div class="acts">${btn('export', 'Download my plan')}</div></div>`;
  }
  function profile() {
    const p = me(), o = older(), scale = S.GRADE_SCALES[p.qualificationSystem === 'IB' ? 'IB' : p.qualificationSystem] ?? [], cur = p.currentGrades ?? {};
    return `<div class="wrap wrap--read">${backTo()}<h1>Profile</h1><dl class="facts"><div><dt>Subjects</dt><dd>${esc(subjects().length ? and(subjects()) : 'None yet')} ${go('check', 'Change', 'link')}</dd></div></dl>${gradeForm()}
      ${subjects().length && (!p.predictedGrades || Object.keys(cur).length) ? `<details class="moved"><summary>${p.predictedGrades ? 'Current grades' : 'No predicted grades yet? Add current ones'}</summary><fieldset class="grades"><legend class="vh">Current grades</legend>${subjects().map(s => select('now-grade', s, [['', 'Not added yet'], ...scale.map(g => [g, g])], cur[s], { id: s, seen: true })).join('')}</fieldset></details>` : ''}
      ${select('entry', 'Starting university', years(E.planning().entryYear), p.entryUnsure ? 'unsure' : E.planning().entryYear ?? '', { seen: true })}
      ${where()}
      <h2>Your data</h2><p>Everything is saved on this device only. Clearing your browser removes it, so download a copy to keep. On a shared or school computer, delete your plan when you finish.</p><div class="acts">${btn('export', 'Download my plan')}<label class="btn"><input type="file" class="vh" data-plan-file accept=".json,application/json">Open a saved plan</label></div>
      <div class="acts">${go('summary', 'Print a summary', 'link')}${go('share', 'Share a copy', 'link')}${kept2(o) ? go('older', 'Your older notes and records', 'link') : ''}${btn('erase', 'Delete my plan', { kind: 'link' })}</div></div>`;
  }

  /* ─── Frame ─── */
  const tools = AltioraTools({ esc, and, n, day, cap, btn, go, say: (...a) => say(...a), save: (...a) => save(...a), draw: (...a) => draw(...a), backTo: () => backTo(), subjectLine, gradeLine, yearText: t => plainly(t) });
  const tabs = now => First.tabs(now, has());
  /* Where the student has been, so a detail page can say where Back goes and the menu shows the part they came from. */
  let trail = []; const spots = {};
  const NAMED = { check: 'subjects', answer: 'subjects', whatif: 'comparing subjects', courses: 'courses', deciding: 'interests', fields: 'all fields', shortlist: 'my shortlist', versus: 'comparing courses', plan: 'my plan', statement: 'personal statement', older: 'older notes', profile: 'profile', share: 'sharing', summary: 'summary' };
  const PARENT = { course: 'courses', field: 'fields', whatif: 'answer', versus: 'shortlist', statement: 'plan', older: 'plan', interview: 'shortlist', share: 'profile', summary: 'profile' }, kindOf = h => h.match(/^(course|field|interview)-/)?.[1] ?? h;
  const nameOf = h => { const [, k, id] = h.match(/^(course|field|interview)-(.+)$/) ?? []; return k === 'interview' ? 'interview practice' : k === 'course' ? (E.byId(id) ? E.short(E.byId(id)) : 'courses') : k ? low(IDEAS.byId(id)?.name ?? 'all fields') : NAMED[h] ?? 'my plan'; };
  const backTo = () => { const p = trail.at(-2) ?? PARENT[kindOf(route())] ?? landing(); return `<p class="backto"><a class="link" href="#${p}">Back to ${esc(nameOf(p))}</a></p>`; };
  const section = name => (['course', 'field', 'whatif'].includes(name) ? PLACE[[...trail].reverse().find(h => !['course', 'field', 'whatif'].includes(kindOf(h)))] || 'explore' : PLACE[name] ?? 'explore');
  // Going to the screen before this one is going back: the list is where they left it.
  function moveTo(h) { if (trail.at(-2) === h) { trail.pop(); return spots[h] ?? 0; } if (trail.at(-1) !== h) trail = [...trail, h].slice(-30); return 0; }
  const VIEWS = { check, answer, whatif, courses, deciding, fields, shortlist, versus, plan, statement, older: olderPage, profile, share: tools.share, summary: tools.summary };
  const PLACE = { shortlist: 'shortlist', versus: 'shortlist', plan: 'plan', statement: 'plan', older: 'plan', interview: 'shortlist', profile: 'profile', share: 'profile', summary: 'profile' };
  const back = () => !!(E.saved().length || S.getPlanItems().length || S.getDeadlines().length);
  // Someone with a plan opens on it. Anyone else goes back to the last question they hadn't finished.
  const landing = () => (back() ? 'plan' : has() ? 'answer' : ideas().liked.length || ideas().kept.length ? 'deciding' : 'check');
  const route = () => { const h = location.hash.slice(1); return h === 'journey' ? 'plan' : VIEWS[h] || /^(course|field|interview)-./.test(h) ? h : landing(); };   // an old link to the full journey
  let _view = '', using = null;   // using: the menu whose choice is being acted on
  function draw({ keep = false } = {}) {
    const r = route(), [, kind, id] = r.match(/^(course|field|interview)-(.+)$/) ?? [], name = kind ?? r, place = section(name), open = keep ? [...document.querySelectorAll('main details')].map(x => [x.dataset.key ?? x.querySelector('summary')?.firstChild?.textContent.trim(), x.open]) : [], at = using ?? document.activeElement, mark = keep && at?.dataset?.act ? [at.dataset.act, at.dataset.id ?? '', at.getBoundingClientRect().top] : null;
    if (name !== 'whatif' && !keep) { trial = kind ? trial : null; ordering = false; }
    if (!keep) { if (_view !== r) tools.leave(); _view = r; heldCloser = null; grading = false; choosing = null; if (held && held.kept !== ideas().kept.join()) held = null; }
    if (trial && trial.from !== mineNow()) trial = null;
    First.put($('notices'), tools.notices());
    const html = kind === 'course' ? course(id) : kind === 'field' ? fieldPage(id) : kind === 'interview' ? tools.interview(id) : VIEWS[name](), stays = !!mark && at === using && First.around($('main'), html, at);
    if (!stays) First.put($('main'), html);
    document.body.dataset.view = name; document.body.classList.toggle('has-dock', !!$('main').querySelector('.dock'));
    First.put($('bar'), First.bar(place, has()));
    document.title = `${cap(kind ? nameOf(r) : NAMED[name])} · Altiora`;
    // A list the student opened or closed stays that way when a control on the same screen redraws it.
    if (open.length) { const was = new Map(open); $('main').querySelectorAll('details').forEach(x => { const k = x.dataset.key ?? x.querySelector('summary')?.firstChild?.textContent.trim(); if (was.has(k)) x.open = was.get(k); }); }
    // Never a menu: on an iPhone that opens it (First.around).
    const again = stays ? at : mark && [...$('main').querySelectorAll('[data-act]')].find(e => e.dataset.act === mark[0] && (e.dataset.id ?? '') === mark[1]);
    if (again && !stays && again.tagName !== 'SELECT') again.focus({ preventScroll: true });
    // Something above grew or shrank: what was pressed stays under the finger.
    if (again) window.scrollBy(0, again.getBoundingClientRect().top - mark[2]);
    if (!keep) { window.scrollTo(0, 0); if (at && at !== document.body) $('main').focus({ preventScroll: true }); }
  }
  let _said = 0;
  function say(text, back2 = null) { undo = back2; $('said').innerHTML = `<span>${esc(text)}</span>${back2 ? btn('undo', 'Undo', { kind: 'text' }) : ''}`; clearTimeout(_said); _said = setTimeout(() => { $('said').innerHTML = ''; }, 6000); }
  const hush = () => { undo = null; clearTimeout(_said); $('said').innerHTML = ''; };
  const to = h => { if (location.hash.slice(1) === h) draw(); else location.hash = h; };

  /* ─── What the controls do ─── */
  const setTrial = f => { trial ??= start(); f(trial); draw({ keep: true }); };
  // Further Mathematics is only taken with Mathematics: choosing it brings Mathematics, and dropping Mathematics drops it.
  const without = (l, id) => l.filter(s => s !== id && !(PAIR()?.[1] === id && s === PAIR()[0]));
  const together = l => { const [more, base] = PAIR() ?? []; return more && l.includes(more) && !l.includes(base) ? l.flatMap(s => (s === more ? [base, more] : [s])) : l; };
  // The student's own order first, so putting a subject back is no change.
  // The IB counts one level of a subject, and one of its two maths courses. Adding another takes the first one's place.
  const sameSubject = (a, b) => { const base = s => s.replace(/ (HL|SL)$/, '').replace(/^Mathematics: .*/, 'Mathematics'); return me().qualificationSystem === 'IB' && base(a) === base(b); };
  const withOne = (l, id) => { const all = together([...l.filter(s => s === id || !sameSubject(s, id)), id]), own = subjects(); return [...own.filter(s => all.includes(s)), ...all.filter(s => !own.includes(s))]; };
  const setSubjects = l => { S.setProfile({ subjects: l }); };
  const setGrade = (s, v) => { const g = { ...(typeof me().predictedGrades === 'object' ? me().predictedGrades : null) }; if (v) g[s] = v; else delete g[s]; S.setProfile({ predictedGrades: Object.keys(g).length ? g : null }); draw({ keep: true }); };
  function save(name, type, text) { const u = URL.createObjectURL(new Blob([text], { type })), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
  // Safari on an iPhone, iPad or Mac opens a calendar file from an address, not from a download (calendar-export.js).
  function saveCalendar(ics) {
    if (AltioraCalendar.openMethod(navigator) === 'data-url') { const a = Object.assign(document.createElement('a'), { href: AltioraCalendar.dataUrl(ics) }); document.body.append(a); a.click(); a.remove(); } else save(AltioraCalendar.fileName(E.today.replace(/-/g, '')), 'text/calendar', ics);
  }
  // An answer that several courses could be meant by waits for the student to say which.
  const several = (ids, after) => { choosing = { ids, after }; draw({ keep: true }); $('which')?.focus({ preventScroll: true }); $('which')?.scrollIntoView({ block: 'center' }); };
  const CLICK = {
    ...tools.CLICK,
    // Each qualification keeps its own subjects and grades, so changing it back brings them back.
    system: id => { if (S.switchSystem(id, Object.keys(qualificationMappings[id].subjects))) { trial = null; moreSubjects = false; } draw({ keep: true }); },
    subject: id => {
      const l = subjects(), on = l.includes(id), next = on ? without(l, id) : together([...l.filter(s => !sameSubject(s, id)), id]);
      setSubjects(next);
      pairNote = Math.abs(next.length - l.length) === 2 ? (on ? `${PAIR()[0]} removed too` : `${PAIR()[1]} added too`) : '';
      draw({ keep: true }); pairNote = '';
    },
    'more-subjects': () => { moreSubjects = true; draw({ keep: true }); },
    against: id => { S.setProfile({ arrivedFrom: `course:${id}` }); to('check'); },
    try: () => { if (!has()) { say('Pick two subjects first.'); return; } trial = start(); drawAt('whatif'); },
    'try-add': id => { trial = start(); trial.subjects = withOne(trial.subjects, id); drawAt('whatif'); },
    closer: () => { to('shortlist'); aim = 'closer'; }, look: () => to('courses'), at: id => { find = { q: id, field: '', away: false, tell: '', max: 20 }; to('courses'); }, order: () => { ordering = !ordering; draw({ keep: true }); },
    drop: id => setTrial(t => { t.subjects = without(t.subjects, id); }), keep: id => setTrial(t => { t.subjects = withOne(t.subjects, id); }),
    reset: () => { trial = start(); draw({ keep: true }); },
    use: () => { const was = start(); setSubjects(trial.subjects); S.setProfile({ predictedGrades: trial.predicted }); trial = start(); say('Your profile is updated.', () => { setSubjects(was.subjects); S.setProfile({ predictedGrades: was.predicted }); trial = start(); }); draw({ keep: true }); },
    undo: () => { undo?.(); $('said').innerHTML = ''; draw({ keep: true }); },
    save: id => {
      const name = E.short(E.byId(id));
      if (isSaved(id)) { const was = S.removeFromShortlist(id); say(`${name} removed.`, () => S.restoreToShortlist(was)); } else { S.addToShortlist(id); say(`${name} saved.`, () => S.removeFromShortlist(id)); }
      draw({ keep: true });
    },
    'field-courses': id => { find = { q: '', field: id, away: false, tell: '', max: 20 }; to('courses'); },
    country: id => { const on = E.countries(); S.setProfile({ countries: on.includes(id) ? on.filter(x => x !== id) : [...on, id] }); find.max = 20; find.away = false; heldCloser = null; draw({ keep: true }); },
    away: () => { find.away = !find.away; draw({ keep: true }); },
    more: () => { find.max += 20; draw({ keep: true }); }, clear: () => { find = { ...find, field: '', tell: '', max: 20 }; draw({ keep: true }); }, 'clear-q': () => { find.q = ''; draw({ keep: true }); $('q')?.focus(); },
    like: id => { const { liked } = ideas(); picking = true; setLiked(liked.includes(id) ? liked.filter(x => x !== id) : [...liked, id]); draw({ keep: true }); },
    'done-picking': () => { picking = false; draw(); }, 'pick-again': () => { picking = true; draw(); },
    'keep-idea': id => { const kept = S.getCandidateFields(), on = kept.includes(id); setFields(on ? kept.filter(x => x !== id) : [...kept, id]); say(`${IDEAS.byId(id).name} ${on ? 'removed from' : 'added to'} saved fields.`, () => setFields(kept)); draw({ keep: true }); },
    forget: id => { const [kind, k] = id.split('|'), was = me()[kind].find(x => x.id === k); S.removeRecord(kind, k); say('Removed.', () => S.addRecord(kind, was)); draw({ keep: true }); },
    remove: id => {
      const [kind, k] = id.split('|'), [list, off, on] = { date: [S.getDeadlines(), S.removeDeadline, S.addDeadline], task: [S.getPlanItems(), S.removePlanItem, x => S.addPlanItems([x])], story: [S.getAchievements(), S.removeAchievement, S.addAchievement] }[kind], was = list.find(x => x.id === k);
      if (!was) return;
      off(k); say(`${was.title ?? was.text} removed.`, () => { const again = on(was); if (was.done && kind === 'date') S.updateDeadline(again, { done: true }); }); draw({ keep: true });
    },
    calendar: () => { const e = AltioraDeadlines.calendarEvents(dated(E.position()).map(d => ({ ...d, title: d.title + forWhom(d) }))); saveCalendar(AltioraCalendar.buildIcs(e, { now: new Date() })); },
    up: id => { S.moveTarget(id, -1); draw({ keep: true }); },
    reply: id => {
      const [q, v] = [id.slice(0, id.lastIndexOf('|')), id.slice(id.lastIndexOf('|') + 1)], o = E.position().life.questions.find(k => k.id === q)?.options.find(x => x.value === v), sent = o?.effects.find(e => e.do === 'application' && e.patch.status === 'submitted');
      if (!o) return;
      // “Yes” to a question about several courses. The rest of the answer is kept only once every one of them is accounted for.
      if (sent?.ids.length > 1 && (o.label === 'Yes' || /all of them/.test(o.label))) { several(sent.ids, all => { if (all) E.apply(o.effects.filter(e => e !== sent)); }); return; }
      E.apply(o.effects); draw();
    },
    step: id => {
      const [k, key] = [id.slice(0, id.indexOf('|')), id.slice(id.indexOf('|') + 1)], w = E.week(), c = [...w.due, ...w.later].find(x => x.key === key), t = c?.tasks[0];
      if (!c) return;
      if (k === 'sent') { const ids = unsent(c.targetIds); if (ids.length > 1) { several(ids); return; } S.setApplication(ids, { status: 'submitted', on: E.today }); }
      else if (k === 'took') { const l = (t.params.records ?? [t.params.record]).map(r => `step:${r}`); l.forEach(q => S.setAnswer(q, 'yes')); say(t.params.started ? 'Marked as started, not sent.' : 'Marked as done.', () => l.forEach(q => S.clearAnswer(q))); }
      else if (k === 'booked') E.apply([{ do: 'testPlan', test: t.params.test, status: 'registered' }]);
      else { S.addPlanItems([{ key: t.key, type: t.type, text: t.text, addedOn: E.today, dueDate: E.today, area: c.area, targetIds: t.targetIds ?? [], params: t.params ?? {} }]); const it = S.getPlanItems().find(i => i.key === t.key); if (it) S.updatePlanItem(it.id, { done: true, doneOn: E.today }); }
      draw();
    },
    'sent-these': () => {
      const ids = [...document.querySelectorAll('[data-sent]')].filter(b => b.checked).map(b => b.dataset.sent), { ids: all, after } = choosing;
      if (!ids.length) { say('Tick the ones you’ve sent.'); return; }
      S.setApplication(ids, { status: 'submitted', on: E.today }); after?.(ids.length === all.length); draw();
    },
    'sent-none': () => draw(),
    applied: id => { const ids = id.split('|'); if (ids.length > 1) several(ids); else { S.setApplication(ids, { status: 'submitted', on: E.today }); draw({ keep: true }); } },
    route: id => { E.apply([{ do: 'unanswer', id }]); draw(); },
    'print-statement': () => tools.printStatement(QUESTIONS),
    'own-done': id => { S.updatePlanItem(id, { done: true, doneOn: E.today }); draw(); },
    export: () => save(S.backupFilename(), 'application/json', JSON.stringify(S.exportBackup(), null, 2)),
  };
  const CHANGE = {
    ...tools.CHANGE,
    entry: (_, v) => { S.setEntryYear(v === 'unsure' ? v : v ? Number(v) : null); draw({ keep: true }); },
    grade: (s, v) => setTrial(t => { t.predicted = { ...(t.predicted ?? {}) }; if (v) t.predicted[s] = v; else delete t.predicted[s]; }), points: (_, v) => setTrial(t => { t.predicted = v ? `${v}` : null; }),
    add: (_, v) => v && setTrial(t => { t.subjects = withOne(t.subjects, v); }), 'my-grade': setGrade, 'my-points': (_, v) => { S.setProfile({ predictedGrades: v || null }); draw({ keep: true }); },
    'f-field': (_, v) => { find.field = v; find.away = false; find.max = 20; draw({ keep: true }); },
    'f-tell': (_, v) => { find.tell = v; find.away = false; find.max = 20; draw({ keep: true }); },
    'now-grade': (s, v) => { S.setCurrentGrade(s, v); draw({ keep: true }); }, tag: (id, v) => { S.setTargetTag(id, v || null); draw({ keep: true }); },
    pair: (i, v) => { const k = Number(i), o = 1 - k; if (pair[o] === v) pair[o] = pair[k]; pair[k] = v; draw({ keep: true }); },
    app: (id, v) => { S.setApplication([id], { status: v, on: v ? E.today : '' }); draw({ keep: true }); }, decision: (id, v) => { S.setApplication([id], { decision: v, decidedOn: v ? E.today : '' }); draw({ keep: true }); },
  };
  // A plan the student downloaded. state.js checks the file and brings an older one up to date.
  function restore(text) {
    const was = JSON.stringify(S.exportBackup()), liked = ideas().liked, fresh = !!S.loadProblem(), res = S.importBackup(text);
    if (!res.ok) { say(res.error); return; }
    // A file from before interests were kept has none, so the ones picked on this device stay.
    carryFields(); if (!me().likes?.length && !res.envelope.data[S.STORAGE_KEY].includes('"likes":[') && liked.length) setLiked(liked);
    trial = null; picking = false; held = null; trail = ['plan'];
    const said = () => say('Your saved plan is open.', fresh ? null : () => { S.importBackup(was); trial = null; held = null; }), at = landing();
    // Changing screen clears the last message, so this one waits until the new screen is up.
    if (location.hash.slice(1) === at) { draw(); said(); } else { window.addEventListener('hashchange', said, { once: true }); to(at); }
  }
  let holding = false, aim = '';
  const drawAt = h => { holding = true; if (location.hash.slice(1) === h) { holding = false; draw({ keep: true }); window.scrollTo(0, 0); } else location.hash = h; };
  document.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) spots[route()] = window.scrollY; const b = e.target.closest('button[data-act], a[data-act]'); if (!b || b.disabled) return; spots[route()] = window.scrollY; if (b.tagName === 'A') e.preventDefault(); CLICK[b.dataset.act]?.(b.dataset.id ?? ''); });
  document.addEventListener('change', e => { if (e.target.matches('[data-plan-file]')) { const file = e.target.files[0]; e.target.value = ''; if (file) tools.openPlan(file, restore); return; } const f = CHANGE[e.target.dataset?.act]; if (!f) return; using = e.target; try { f(e.target.dataset.id ?? '', e.target.value, e.target); } finally { using = null; } });
  document.addEventListener('input', e => {
    const x = e.target;
    if (['q', 'fq'].includes(x.dataset?.act)) { if (x.id === 'q') { find.q = x.value; find.max = 20; } else findField = x.value; const at = x.selectionStart; draw({ keep: true }); const again = $(x.id); again.focus(); again.setSelectionRange(at, at); }
    if (x.dataset?.act === 'draft') { S.setStatementDraft(x.dataset.id, x.value); $('count').textContent = counts(); const c = $('checks'), now = tools.review(); if (!c.innerHTML !== !now) c.innerHTML = now; }
    if (x.dataset?.act === 'story') { const [id, k] = x.dataset.id.split('|'); S.updateAchievement(id, { [k]: x.value }); }
    if (x.dataset?.act === 'notes') S.setNotes(x.value);
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.dataset.form === 'story') { const t = $('storyName').value.trim(); if (t) S.addAchievement({ type: 'other', title: t }); draw({ keep: true }); return; }
    const t = $('own').value.trim(), d = $('ownDate').value || E.today, who = $('ownWho').value;
    if (!t) return;
    if (who) S.addDeadline({ title: t, date: d, owner: who }); else S.addPlanItems([{ key: `own:${Date.now()}`, type: 'own', text: t, addedOn: E.today, dueDate: d, area: 'universities', origin: 'student' }]);
    draw();
  });
  window.addEventListener('hashchange', () => {
    hush(); const y = moveTo(route());
    if (holding) { holding = false; draw({ keep: true }); window.scrollTo(0, 0); $('main').focus({ preventScroll: true }); } else draw();
    if (aim) { $(aim)?.scrollIntoView(); $(aim)?.focus({ preventScroll: true }); aim = ''; } else if (y) window.scrollTo(0, y);
  });

  // An address from a public page, or an older one: the screen it now leads to.
  const OLD = { strengths: 'deciding', check: 'courses', compare: 'versus', plan: 'whatif', whatif: 'shortlist', shortlist: 'shortlist', applying: 'shortlist', profile: 'profile', share: 'share', summary: 'summary', story: 'statement' };
  function arrive() {
    const q = new window.URLSearchParams(location.search), from = First.arrival(location.search), field2 = IDEAS.byId(q.get('field') ?? '') ? `field-${q.get('field')}` : '';
    const real = from && (from.kind === 'course' ? E.byId(from.id) : from.kind === 'university' ? uniOf(from.id) : IDEAS.byId(from.id));
    if (real) S.setProfile({ arrivedFrom: `${from.kind}:${from.id}` });
    const at = !real ? '' : !has() ? 'check' : from.kind === 'course' ? `course-${from.id}` : from.kind === 'guide' ? `field-${from.id}` : 'courses';
    if (at === 'courses') find.q = uniOf(from.id);
    const next = location.hash.slice(1) || at || field2 || (q.get('mode') === 'strengths' ? 'deciding' : q.has('view') ? OLD[q.get('view')] ?? 'plan' : '');
    // Always an address of its own, so the screen doesn't change under a student as they answer.
    history.replaceState(null, '', `${location.pathname}#${VIEWS[next] || kindOf(next) !== next ? next : route()}`);
  }
  // Left open overnight: the plan is about today.
  document.addEventListener('visibilitychange', () => { const d = E.day(); if (!document.hidden && E.today !== d) { E.today = d; if (route() === 'plan') draw({ keep: true }); } });

  carryFields();
  // Answers given while the page was loading. If another tab has saved a plan since, that plan stands.
  const had = First.handOver(), early = has() || back() || me().qualificationSystem || ideas().liked.length || ideas().kept.length ? null : had;
  if (early?.system) CLICK.system(early.system);
  if (early?.liked.length) { setLiked(early.liked); picking = !early.done; }
  arrive();
  moveTo(route());
  draw();
  window.AltioraBoot?.ready();
})();
