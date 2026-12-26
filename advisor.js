/* Altiora: advisor.js. Asks the matching, date and advice modules on the student's behalf.
 *
 * No rule about a course, a grade, a test or a date is written here. This file hands the saved profile to
 * the modules that hold those rules, then orders what comes back: week() keeps a suggestion only when
 * plan-steps.js says its kind belongs in a plan, and puts the earliest real date first. */
/* global AltioraFields, courses, qualificationMappings, admissionTestInfo, AltioraPlanSteps, AltioraRequirementsConfig, AltioraRequirementCycles, AltioraRequirementRecords, AltioraTargetComparison, AltioraAssessment,
   AltioraGradeScales, AltioraOfficialDates, AltioraTestSittings, AltioraDeadlines, AltioraDeadlineSteps, AltioraLifecycle, AltioraTimeline, AltioraInterviewData, AltioraInterviewView, AltioraRoadmap, AltioraCounsel, AltioraState */
/* exported AltioraAdvisor */
const AltioraAdvisor = (() => {
  const A = AltioraAssessment, S = AltioraState, Scales = AltioraGradeScales;
  const COUNTRY = { UK: 'UK', US: 'US', CA: 'Canada', SG: 'Singapore', HK: 'Hong Kong', IE: 'Ireland', ES: 'Spain' };
  const START = { SG_A_Level: 1 };
  const list = [...new Map(courses.map(c => [`${c.university}|${c.name}`, c])).values()];
  const byId = id => courses.find(c => c.id === id) ?? null;
  const cycle = Number(AltioraRequirementsConfig.currentCycle);
  // The student's own calendar day, wherever they are.
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let today = day();

  const uni = c => c.university.replace(/^(The\s+)?University of\s+/i, '').replace(/\s+University$/i, '').replace(/^Imperial College London$/i, 'Imperial').replace(/^London School of Economics.*$/i, 'LSE');
  const degree = c => c.name.replace(/\s+\(?(BM BCh|B[A-Z][a-z]?|M[A-Z][a-z]{1,4}|LLB|MBChB|MBBS|BEng|MEng|BSc|MSci|BA)\b[\w/()]*\)?\s*$/, '').trim();
  const short = c => `${uni(c)} ${degree(c)}`;

  const _records = new Map();
  const records = c => { if (!_records.has(c.id)) _records.set(c.id, AltioraRequirementRecords.recordsFor({ config: AltioraRequirementsConfig, cycle: AltioraRequirementCycles[cycle], course: c })); return _records.get(c.id); };
  const url = c => ((c.verification?.sourceStatus ?? 'ok') === 'ok' && /^https?:/.test(c.verification?.source ?? '') ? c.verification.source : null);
  const interview = id => AltioraInterviewView.forCourse(AltioraInterviewData, id);

  /* ─── The student ─── */
  const map = p => qualificationMappings[p.qualificationSystem]?.subjects ?? {};
  const codes = p => new Set((p.subjects ?? []).map(s => map(p)[s]).filter(Boolean));
  const higher = p => (p.qualificationSystem === 'IB' ? new Set((p.subjects ?? []).filter(s => / HL/.test(s)).map(s => map(p)[s]).filter(Boolean)) : new Set());
  const schoolYear = (d, first) => (Number(d.slice(5, 7)) >= first ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1);
  /* An older plan holds a year group, not an entry year. The entry year follows from the day the year group was given, so a plan
   * opened again a school year later keeps the same one. Without that day there is nothing to count from, so it is asked. */
  function planning() {
    const profile = S.getProfile(), first = START[profile.qualificationSystem] ?? 9, start = schoolYear(today, first), said = Number.isNaN(Date.parse(profile.yearSetAt ?? '')) ? null : schoolYear(profile.yearSetAt, first);
    const from = profile.yearsUntilApplication, entryYear = profile.entryUnsure ? null : profile.entryYear ?? (from == null || said == null ? null : said + from + 1);
    return { profile, today, startMonth: first, entryYear, years: entryYear == null ? null : Math.max(0, Math.min(3, entryYear - 1 - start)), group: said === start ? profile.yearGroup : null };
  }

  /* ─── One reading of a course, for the saved profile or one being tried ─── */
  // Predicted grades are compared, and only those. Current grades stay on the profile and never stand in for a prediction or lower one.
  function compare(c, p) {
    return AltioraTargetComparison.compareTarget({ profile: { ...p, currentGrades: {} }, target: c, records: records(c), studentCodes: codes(p), studentHLCodes: higher(p), codeOf: map(p) });
  }
  function assessor(p, entryYear = planning().entryYear) {
    const seen = new Map(), mine = codes(p), own = S.getState().targetEntry ?? {};
    return c => {
      if (!seen.has(c.id)) {
        const iv = interview(c.id);
        seen.set(c.id, A.assess({ course: c, records: records(c), codes: mine, hasSubjects: (p.subjects ?? []).length > 0, entryYear: own[c.id] ?? entryYear,
          interview: AltioraInterviewView.interviews(iv) ? { some: iv.interviewed !== 'yes' } : null, result: compare(c, p) }));
      }
      return seen.get(c.id);
    };
  }
  let _now = { sig: '', of: null };
  function assess(c) {
    const { profile, entryYear } = planning(), sig = JSON.stringify([profile, entryYear, S.getState().targetEntry]);
    if (_now.sig !== sig) _now = { sig, of: assessor(profile, entryYear) };
    return _now.of(c);
  }
  const wrap = (c, of = assess) => ({ id: c.id, name: short(c), courseName: c.name, university: c.university, country: c.country, countryName: COUNTRY[c.country] ?? c.country, assessment: of(c) });

  /* ─── What is known about the subjects a course requires ───
   *   met    every subject rule is met, and was confirmed on the university's page
   *   looks  every rule Altiora holds is met, but the page was only partly checked. Shown as needing a check
   *   check  something is open: a choice, a level, advice to read, or nothing recorded
   *   not    a confirmed required subject isn't there
   * course-assessment.js standing() decides. This only keeps its “sure” apart, so a partly checked rule never reads as confirmed. */
  const tier = a => { const s = A.standing(a); return s.kind === 'missing' ? 'not' : s.kind === 'check' ? 'check' : s.sure ? 'met' : 'looks'; };
  const TIERS = ['met', 'looks', 'check', 'not'];
  const count = (l, of = assess) => { const k = { met: 0, looks: 0, check: 0, not: 0 }; l.forEach(c => { k[tier(of(c))] += 1; }); return k; };

  /* ─── What a change of subjects or grades does ─── */
  function difference(before, after, only = list) {
    const a = assessor(before), b = assessor(after), sa = c => A.standing(a(c)), sb = c => A.standing(b(c)), d = A.compareStandings(only, sa, sb);
    const met = x => x.grades.state === 'meets', graded = only.filter(c => sa(c).kind === sb(c).kind && a(c).grades.state !== b(c).grades.state && 'unknown' !== b(c).grades.state && 'unknown' !== a(c).grades.state);
    return { ...d, a, b, sa, sb, lost: [...d.onlyA.filter(c => sb(c).kind === 'missing'), ...d.worseB], toCheck: d.onlyA.filter(c => sb(c).kind === 'check'), newMet: d.onlyB.filter(c => sb(c).sure), newLooks: d.onlyB.filter(c => !sb(c).sure), reopens: d.worseA,
      up: graded.filter(c => met(b(c))), down: graded.filter(c => met(a(c))) };
  }
  // How the checked courses are grouped on screen. Economics and psychology are shown apart from the other social sciences.
  const ALONE = ['economics', 'psychology'], groupOf = c => { const i = AltioraFields.byId(AltioraFields.home(c)); return ALONE.includes(i.id) ? i.id : `all-${i.area}`; };
  const GROUPS = [...new Set(list.map(groupOf))].map(id => [id, id.startsWith('all-') ? AltioraFields.areas.find(a => `all-${a.id}` === id).name : AltioraFields.byId(id).name]);
  // A group, or one field with the wider degrees that offer it.
  const inField = (l, f) => { if (f.startsWith('all-')) return l.filter(c => groupOf(c) === f || `all-${AltioraFields.areaOf(AltioraFields.byId(AltioraFields.home(c))).id}` === f); const i = AltioraFields.byId(f), of = AltioraFields.every(i, list); return l.filter(c => of.includes(c)); };
  const fields = () => GROUPS.map(([id, name]) => ({ id, name, all: list.filter(c => groupOf(c) === id) }));

  /* ─── The shortlist ─── */
  const saved = () => S.getShortlist().map(byId).filter(Boolean);
  // Where the student said they would study. None chosen means anywhere.
  const countries = () => (S.getProfile().countries ?? []).filter(c => COUNTRY[c]);
  // Within this many grades of a published offer (AAB from BBB is two), a course is near.
  const NEAR = 3;
  /* Other courses whose published grades match the student's or are nearer to them: the same subjects, and apart from them, related
   * ones. For engineering that is every other branch. Elsewhere it is the fields data/fields.js links. Countries the student
   * chose are the only ones used. Otherwise the ones on their list come first, and a match elsewhere is offered only for a subject with
   * none there. `none` names that subject. With no match, only the nearest are kept: far above their grades isn't “closer”.
   * alternatives() in course-assessment.js still decides which match or are nearer and leaves out any missing a subject. */
  function closer(l, fieldsKept = []) {
    const low = l.filter(c => assess(c).grades.state === 'below'), target = low[0];
    if (!target || !S.getProfile().predictedGrades) return null;
    const ids = new Set([...S.getShortlist(), ...l.map(c => c.id)]), chosen = countries(), where = new Set(chosen.length ? chosen : l.map(c => c.country)), same = new Set([...low.map(AltioraFields.home), ...fieldsKept]), homes = [...new Set(low.map(AltioraFields.home))].map(AltioraFields.byId);
    const linked = i => homes.some(h => (h.area === 'engineering' ? i.area === 'engineering' : h.near.includes(i.id) || i.near.includes(h.id) || i.parent === h.id || h.parent === i.id));
    const rest = list.filter(c => !ids.has(c.id)), field = c => same.has(AltioraFields.home(c)) || linked(AltioraFields.byId(AltioraFields.home(c))), here = c => where.has(c.country), steps = x => x.assessment.grades.short?.steps ?? 0, meets = x => x.assessment.grades.state === 'meets';
    const pick = test => A.alternatives({ target: wrap(target), courses: rest.filter(c => field(c) && test(c)).map(c => wrap(c)), max: 60 }).list.sort((a, b) => steps(a) - steps(b) || same.has(AltioraFields.home(byId(b.id))) - same.has(AltioraFields.home(byId(a.id))));
    const near = pick(here), above = near.filter(x => !meets(x)), own = x => same.has(AltioraFields.home(byId(x.id)));
    // Each subject they are aiming at: a match in their own countries, or one elsewhere and its name in `none`.
    const engineer = i => AltioraFields.byId(i).area === 'engineering', aims = [...new Set([...same].map(i => (engineer(i) ? 'engineering' : i)))], at = a => c => (a === 'engineering' ? engineer(AltioraFields.home(c)) : AltioraFields.home(c) === a);
    const none = aims.filter(a => low.some(at(a)) && !rest.some(c => here(c) && at(a)(c) && assess(c).grades.state === 'meets' && assess(c).subjects.state !== 'missing'));
    const found = [near.filter(meets), ...(chosen.length ? [] : none).map(a => pick(c => !here(c) && at(a)(c)).filter(meets).slice(0, 1))], away = found.slice(1).flat(), first = aims.map(a => found[0].find(x => at(a)(byId(x.id)))).filter(Boolean), kept = [...new Set([...first, ...found[0]])].slice(0, Math.max(first.length, 3 - away.length)), match = [...kept, ...away].slice(0, 3);
    const close = above.filter(x => steps(x) <= NEAR), next = match.length || close.length ? above : above.slice(0, 2), keep = match.length ? next : next.filter(x => !close.length || steps(x) <= NEAR);
    return { target, match, none, where: [...where], same: keep.filter(own).slice(0, match.length ? 1 : 2), related: keep.filter(x => !own(x)).slice(0, match.length ? 2 : 3), branch: homes.every(h => h.area === 'engineering') };
  }

  /* ─── Where the student is: lifecycle.js, deadlines.js and counsel.js ─── */
  function forDates(c) {
    const r = records(c).find(x => x.category === 'admissionsTests'), status = r ? AltioraRequirementRecords.displayStatus(r) : 'unverified';
    return { id: c.id, name: short(c), country: c.country, university: c.university, url: url(c), tests: status === 'unverified' ? [] : r.entry?.codes ?? [], testsVerified: status === 'verified' };
  }
  // For the saved courses, or for the ones given: a course page asks about that course alone.
  function position(only = saved()) {
    const ctx = planning(), { profile, entryYear, years } = ctx, own = S.getState().targetEntry ?? {}, mine = only;
    const same = mine.filter(c => (own[c.id] ?? entryYear) === AltioraOfficialDates.entryYear), other = mine.filter(c => !same.includes(c));
    const deadlines = AltioraDeadlines.buildDeadlines({ official: AltioraOfficialDates, targets: (same.length ? same : mine).map(forDates), student: S.getDeadlines(), steps: AltioraDeadlineSteps, answers: S.getJourney().answers, applicationYear: same.length ? AltioraOfficialDates.entryYear - 1 : entryYear == null ? null : entryYear - 1, today,
      chosen: AltioraDeadlines.sittingDates({ sittings: AltioraTestSittings, plans: profile.testPlans ?? [], today }) });
    deadlines.testDates = AltioraDeadlines.testDates({ official: AltioraOfficialDates, tests: (profile.testPlans ?? []).map(t => t.test), entryYear });
    const earlier = other.length ? { entryYear: AltioraOfficialDates.entryYear, records: AltioraDeadlines.buildDeadlines({ official: AltioraOfficialDates, targets: other.map(forDates), student: [], applicationYear: AltioraOfficialDates.entryYear - 1, today }).records } : null;
    const targets = mine.map(c => ({ id: c.id, name: short(c), uni: uni(c), courseName: c.name, university: c.university, url: url(c), field: c.category, country: c.country, result: compare(c, profile), assessment: assess(c), satAct: AltioraRoadmap.needsSat(records(c)), entryYear: own[c.id] ?? null }));
    const items = S.getPlanItems();
    const advice = AltioraCounsel.advise({ today, years, entryYear, cycleEntryYear: cycle, reason: profile.visitReason, profile: { ...profile, stories: S.getAchievements().length }, scale: S.GRADE_SCALES[profile.qualificationSystem] ?? [], targets,
      fields: profile.candidateFields ?? [], deadlines, items, availability: profile.availability, testInfo: admissionTestInfo, sittings: AltioraTestSittings, startMonth: ctx.startMonth, earlier, journey: S.getJourney(),
      experience: S.getAchievements().map(a => ({ type: a.type, fields: a.fields ?? [] })), opportunities: [], interviews: targets.filter(t => AltioraInterviewView.interviews(interview(t.id))).map(t => t.id) });
    const off = Object.values(advice.life.tests).filter(x => ['missed', 'dropped'].includes(x.stage)).map(x => x.test);
    const dates = deadlines.upcoming.filter(d => !(d.kind.startsWith('test') && off.some(t => d.title.startsWith(t))));
    return { ...ctx, targets, deadlines, dates, advice, life: advice.life, items };
  }

  /* ─── This week ───
   * One rule: a date, an answer only the student has, or a decision. The earliest real date comes first, whoever set it: a
   * university's, a test's, the school's or the student's own. Every official date that asks the student to do something counts, not only
   * the day an application closes. Dates that are only information (an interview period, results) stay in the timeline. */
  const SOON = 21, OFFER = 14, nice = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), OWN = ['own', 'suggested'];
  const until = d => AltioraDeadlines.daysBetween(today, d);
  const mine = i => !i.done && i.status === 'open' && AltioraPlanSteps[i.type] === 'plan' && (OWN.includes(i.type) || i.origin === 'student');
  function week(p = position()) {
    const life = p.life, step = c => c.tasks[0], apps = S.getJourney().applications, lower = t => t.charAt(0).toLowerCase() + t.slice(1), only = (when, t) => (when ? `If you’re applying ${when}, ${lower(t)}` : t);
    // An offer says when to reply, and Altiora doesn't know that day, so reading it never waits behind something further off than this.
    const by = c => step(c).anchorDate || (step(c).type === 'offer-conditions' ? AltioraTimeline.addDays(today, OFFER) : '');
    // One card can hold several steps. The one still open is the one shown, so its button records that step and not the one before it.
    const over = new Set(p.items.filter(i => i.done || i.status !== 'open').map(i => i.key)), open1 = c => { const t = c.tasks.find(x => !over.has(x.key)); return !t || t === c.tasks[0] ? c : { ...c, tasks: [t, ...c.tasks.filter(x => x !== t)] }; };
    const cards = p.advice.all.map(open1), all = cards.filter(c => AltioraPlanSteps[step(c).type] === 'plan').map(c => (step(c).type === 'submit' ? sending(c) : c)).filter(Boolean);
    // An application to a course with two ways of applying. The date is only the student's once they have said which way is theirs.
    function sending(c) {
      const rec = p.deadlines.records.find(d => d.id === step(c).anchorId), way = p.deadlines.routes?.find(r => r.targets.some(id => c.targetIds.includes(id))), none = way?.none?.[way.said];
      if (rec?.when) return { ...c, title: only(rec.when, c.title) };
      if (rec || !way) return c;
      return none ? { ...c, title: none.title, why: none.why, short: none.why } : way.said ? c : null;
    }
    // Registration that is open and closing soon, or a test with a last day to sit it. lifecycle.js holds the date and which courses it is for.
    const lastDay = t => t.closes || t.open.map(x => x.sitBy).filter(d => d && d >= today).sort()[0] || '';
    const register = Object.values(life.tests).filter(t => t.stage === 'open' && t.wanted && lastDay(t) && until(lastDay(t)) >= 0 && until(lastDay(t)) <= SOON)
      .map(t => { const last = lastDay(t), at = t.open.filter(x => (t.closes ? x.closes : x.sitBy) === last); return { key: `register:${t.test}`, title: t.closes ? `Register for the ${t.name}` : `Book and sit the ${t.name}`, why: t.register, ids: (at.length ? at : t.open).map(x => x.id), tasks: [{ type: 'test-book', anchorDate: last, params: { test: t.test } }], points: { time: 5 } }; });
    // Anything else a university sets a last day for before or beside the application: its own test, a portfolio, a separate registration.
    const ofTest = d => Object.keys(admissionTestInfo).some(t => new RegExp(`\\b${t}\\b`).test(d.title)), open = id => { const a = apps[id]; return a?.status !== 'not-applying' && !a?.decision; };
    const steps = p.deadlines.upcoming.filter(d => d.sourceType === 'official' && ['test-registration', 'test'].includes(d.kind) && d.targets.some(t => open(t.id)) && (d.step || !ofTest(d)) && until(d.endDate ?? d.date) <= SOON)
      .map(d => { const last = d.endDate ?? d.date; return { key: `step:${d.id}`, title: only(d.when, d.step?.do ?? d.title), why: `The last day is ${nice(last)}${d.time ? `, ${d.time}` : ''}.${d.step ? ` ${d.step.why}` : ''}`, done: d.step?.done, source: d.source, targetIds: d.targets.map(t => t.id), tasks: [{ type: 'deadline', anchorDate: last, params: { record: d.id } }], points: { time: 5 } }; });
    // A portfolio takes longer than the weeks before a date, so starting one is a step from the year before applying. It has no date, so it never
    // comes before one that has. Where the date to send it is near, that step takes over.
    // `late`: applications have usually closed by now. That is an estimate, so the step becomes a question to ask and doesn't go. Only a recorded date ends it.
    const said = q => S.getJourney().answers[`step:${q}`]?.value === 'yes';
    const folios = p.years == null || p.years > 1 || today > `${p.entryYear}-08-31` ? [] : S.getState().shortlist.map(id => ({ id, ...AltioraDeadlineSteps.PORTFOLIOS[id] })).filter(f => f.why && byId(f.id) && open(f.id)).map(f => {
      const shut = life.closing[f.id], sends = p.deadlines.records.filter(d => f.sent?.includes(d.id)), left = sends.filter(d => (d.endDate ?? d.date) >= today), wanted = f.after && apps[f.id]?.status === 'submitted';
      if (sends.some(d => d.done) || (sends.length && !left.length) || left.some(d => until(d.endDate ?? d.date) <= SOON) || (shut?.last && !shut.next && !left.length && !wanted)) return null;
      const usual = AltioraLifecycle.calendarFor(byId(f.id).country, p.profile.qualificationSystem, p.entryYear);
      return { ...f, late: !left.length && !shut?.next && !wanted && !!usual && today > usual.close };
    }).filter(f => f && !said(`${f.late ? 'portfolio-check' : 'portfolio'}:${f.id}`));
    const listed = l => l.map(f => f.name).join(', ').replace(/, ([^,]*)$/, ' and $1'), card = (key, l, title, why, done, record) => ({ key, title, why, done, source: l.length === 1 ? l[0].source : null, targetIds: l.map(f => f.id), tasks: [{ type: 'deadline', params: { records: l.map(f => `${record}:${f.id}`), started: record === 'portfolio' } }], points: { time: 2 } });
    const early = folios.filter(f => !f.late), late = folios.filter(f => f.late), asked = early.filter(f => f.all), some = early.filter(f => !f.all), old = early.map(f => f.recheck).filter(Boolean).join(' ');
    const folio = [...(early.length ? [card('portfolio', early, asked.length ? `Start your portfolio for ${listed(asked)}` : `Start a portfolio in case ${listed(some)} ask${some.length > 1 ? '' : 's'} for one`,
      `${early.length === 1 ? early[0].why : `${asked.length ? `${listed(asked)} require${asked.length > 1 ? '' : 's'} one. ` : ''}${some.length ? `${listed(some)} ask${some.length > 1 ? '' : 's'} only some applicants. ` : ''}See each course page for what it asks.`}${old ? ` ${old}` : ''}${p.entryYear > cycle ? ` That’s for starting in ${cycle}, so check it again for ${p.entryYear}.` : ''} Starting now is Altiora’s suggestion, not a university date.`, 'I’ve started', 'portfolio')] : []),
    ...(late.length ? [card('portfolio-check', late, `Check whether ${listed(late)} still need${late.length > 1 ? '' : 's'} your portfolio`, `Applications have usually closed by now, but Altiora has no confirmed date for ${listed(late)}. If you’re still applying, or haven’t sent a portfolio you were asked for, ask today.`, 'I’ve checked', 'portfolio-check')] : [])];
    const booking = c => ['test-book', 'test-check'].includes(step(c).type) && register.some(x => step(x).params.test === step(c).params?.test);
    const soon = [...register, ...steps, ...all.filter(c => !booking(c) && (c.points.time >= 4 || (by(c) && until(by(c)) <= SOON)))];
    const tasks = p.items.filter(mine).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), own = tasks.filter(i => until(i.dueDate) <= 7);
    // With nothing else due, the next application step would have been on the page by itself. A portfolio joins it and doesn't replace it.
    const beside = folio.length && !soon.length && !own.length ? all.filter(c => c.area === 'applications').slice(0, 1) : [];
    const due = [...soon, ...beside, ...folio].map((c, i) => ({ c, i }))
      .sort((a, b) => (by(a.c) || '9').localeCompare(by(b.c) || '9') || a.i - b.i).map(x => x.c);
    return { questions: life.questions, due, own, tasks, dates: p.dates.filter(d => until(d.date) <= SOON), later: all.filter(c => !due.includes(c) && !booking(c)), hidden: cards.filter(c => AltioraPlanSteps[step(c).type] !== 'plan') };
  }

  /* What a shared copy says about the plan: the same steps, in the same order, for the same reasons. Retired steps are in neither. */
  const active = items => items.filter(i => AltioraPlanSteps[i.type] !== 'retired');
  function forSharing(p = position()) {
    const w = week(p), a = p.advice, items = active(p.items);
    return { entryYear: p.entryYear, status: w.due.length ? 'ranked' : 'quiet', summary: a.summary, quiet: a.quiet, life: p.life, waiting: a.waiting.filter(x => AltioraPlanSteps[x.type] !== 'retired'), items, applications: S.getJourney().applications,
      priorities: w.due.map(c => ({ key: c.key, type: c.area ?? 'tests', title: c.title, rationale: c.why, objective: c.objective, milestone: c.milestone, requirementIds: [...new Set(c.tasks.flatMap(t => t.requirementIds ?? []))], targetIds: c.targetIds ?? c.ids ?? [], nextActions: c.tasks.map(t => t.text ?? c.title) })) };
  }

  /* ─── What an answer changes  ─── */
  function apply(effects) {
    for (const e of effects) {
      const open = () => S.getPlanItems().filter(i => !i.done && i.status === 'open');
      if (e.do === 'testPlan') S.setTestPlan(e.test, e.status, e.date);
      else if (e.do === 'unanswer') S.clearAnswer(e.id);
      else if (e.do === 'answer') S.setAnswer(e.id, e.value, e.again ?? '');
      else if (e.do === 'application') S.setApplication(e.ids, e.patch);
      else if (e.do === 'deadlineDone') S.updateDeadline(e.id, { done: true });
      else if (e.do === 'entryYear') S.setEntryYear(e.year);
      else if (e.do === 'gradesConfirmed') S.confirmGrades();
      else if (e.do === 'close' && e.prefix) open().filter(i => i.key.startsWith(e.prefix)).forEach(i => S.updatePlanItem(i.id, { done: true, doneOn: today }));
      else if (e.do === 'close') open().filter(i => i.params?.test === e.test && i.id !== e.not).forEach(i => S.updatePlanItem(i.id, { status: 'dismissed' }));
      else if (e.do === 'finish') S.getPlanItems().filter(i => !i.done && i.type === e.type && i.params?.test === e.test).forEach(i => S.updatePlanItem(i.id, e.outcome === 'booked' ? { done: true, doneOn: today, status: 'open', outcome: e.outcome } : { status: 'dismissed', outcome: e.outcome }));
    }
  }

  return { GROUPS, groupOf, COUNTRY, list, byId, cycle, uni, degree, short, records, url, interview, planning, assessor, assess, wrap, tier, TIERS, count, difference, fields, inField, saved, countries, NEAR, closer, position, week, compare, day, active, forSharing, apply, Scales, A, S,
    get today() { return today; }, set today(d) { today = d; } };
})();
