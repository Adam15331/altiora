/* Phase 6A prototype: asks the live site's own modules, unmodified.
 *
 * No rule about a course, a grade, a test or a date is written here. What this
 * file repeats from main.js and guide-ui.js is only the glue that hands the
 * saved profile to those modules (assessorFor, planningContext, position).
 * What is new is a filter: week() keeps a suggestion only when keep.js says
 * its kind belongs in a plan and its time has come. */
/* global IDEAS, courses, qualificationMappings, admissionTestInfo, KEEP, AltioraRequirementsConfig, AltioraRequirementCycles, AltioraRequirementRecords, AltioraRequirementsView, AltioraTargetComparison, AltioraAssessment,
   AltioraGradeScales, AltioraOfficialDates, AltioraTestSittings, AltioraDeadlines, AltioraInterviewData, AltioraInterviewView, AltioraRoadmap, AltioraCounsel, AltioraState */
const Engine = (() => {
  const A = AltioraAssessment, S = AltioraState, Scales = AltioraGradeScales;
  const COUNTRY = { UK: 'UK', US: 'US', CA: 'Canada', SG: 'Singapore', HK: 'Hong Kong', IE: 'Ireland', ES: 'Spain' };
  const START = { SG_A_Level: 1 };
  const list = [...new Map(courses.map(c => [`${c.university}|${c.name}`, c])).values()];
  const byId = id => courses.find(c => c.id === id) ?? null;
  const cycle = Number(AltioraRequirementsConfig.currentCycle);
  let today = new Date().toISOString().slice(0, 10);

  const uni = c => c.university.replace(/^(The\s+)?University of\s+/i, '').replace(/\s+University$/i, '').replace(/^Imperial College London$/i, 'Imperial').replace(/^London School of Economics.*$/i, 'LSE');
  const degree = c => c.name.replace(/\s+\(?(B[A-Z][a-z]?|M[A-Z][a-z]{1,4}|LLB|MBChB|MBBS|BEng|MEng|BSc|MSci|BA)\b[\w/()]*\)?\s*$/, '').trim();
  const short = c => `${uni(c)} ${degree(c)}`;

  const _records = new Map();
  const records = c => { if (!_records.has(c.id)) _records.set(c.id, AltioraRequirementRecords.recordsFor({ config: AltioraRequirementsConfig, cycle: AltioraRequirementCycles[cycle], course: c })); return _records.get(c.id); };
  const url = c => ((c.verification?.sourceStatus ?? 'ok') === 'ok' && /^https?:/.test(c.verification?.source ?? '') ? c.verification.source : null);
  const interview = id => AltioraInterviewView.forCourse(AltioraInterviewData, id);

  /* ─── The student ─── */
  const map = p => qualificationMappings[p.qualificationSystem]?.subjects ?? {};
  const codes = p => new Set((p.subjects ?? []).map(s => map(p)[s]).filter(Boolean));
  const higher = p => (p.qualificationSystem === 'IB' ? new Set((p.subjects ?? []).filter(s => / HL/.test(s)).map(s => map(p)[s]).filter(Boolean)) : new Set());
  function planning() {
    const profile = S.getProfile(), y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), first = START[profile.qualificationSystem] ?? 9, start = m >= first ? y : y - 1;
    const from = profile.yearsUntilApplication, entryYear = profile.entryUnsure ? null : profile.entryYear ?? (from == null ? null : start + from + 1);
    return { profile, today, startMonth: first, entryYear, years: profile.entryYear != null ? Math.max(0, Math.min(3, profile.entryYear - 1 - start)) : from };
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
   * The live site's standing() decides. This only keeps its “sure” apart, so a partly checked rule never reads as confirmed. */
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
  const ALONE = ['economics', 'psychology'], groupOf = c => { const i = IDEAS.byId(IDEAS.home(c)); return ALONE.includes(i.id) ? i.id : `all-${i.area}`; };
  const GROUPS = [...new Set(list.map(groupOf))].map(id => [id, id.startsWith('all-') ? IDEAS.areas.find(a => `all-${a.id}` === id).name : IDEAS.byId(id).name]);
  // A group, or one field with the wider degrees that offer it.
  const inField = (l, f) => { if (f.startsWith('all-')) return l.filter(c => groupOf(c) === f || `all-${IDEAS.areaOf(IDEAS.byId(IDEAS.home(c))).id}` === f); const i = IDEAS.byId(f), of = IDEAS.every(i, list); return l.filter(c => of.includes(c)); };
  const fields = () => GROUPS.map(([id, name]) => ({ id, name, all: list.filter(c => groupOf(c) === id) }));

  /* ─── The shortlist ─── */
  const saved = () => S.getShortlist().map(byId).filter(Boolean);
  /* Other courses whose published grades match the student's or are nearer to them: the same subjects, and apart from them, related
   * ones. For engineering that is every other branch. Elsewhere it is the fields ideas.js links. The countries already on their list
   * come first. A match elsewhere is offered only for a subject with none there, and `none` names that subject.
   * alternatives() in the live site's course-assessment.js still decides which match or are nearer and leaves out any missing a subject. */
  function closer(l, fieldsKept = []) {
    const low = l.filter(c => assess(c).grades.state === 'below'), target = low[0];
    if (!target || !S.getProfile().predictedGrades) return null;
    const ids = new Set(l.map(c => c.id)), where = new Set(l.map(c => c.country)), same = new Set([...low.map(IDEAS.home), ...fieldsKept]), homes = [...new Set(low.map(IDEAS.home))].map(IDEAS.byId);
    const linked = i => homes.some(h => (h.area === 'engineering' ? i.area === 'engineering' : h.near.includes(i.id) || i.near.includes(h.id) || i.parent === h.id || h.parent === i.id));
    const rest = list.filter(c => !ids.has(c.id)), field = c => same.has(IDEAS.home(c)) || linked(IDEAS.byId(IDEAS.home(c))), here = c => where.has(c.country), steps = x => x.assessment.grades.short?.steps ?? 0, meets = x => x.assessment.grades.state === 'meets';
    const pick = test => A.alternatives({ target: wrap(target), courses: rest.filter(c => field(c) && test(c)).map(c => wrap(c)), max: 60 }).list.sort((a, b) => steps(a) - steps(b) || same.has(IDEAS.home(byId(b.id))) - same.has(IDEAS.home(byId(a.id))));
    const near = pick(here), above = near.filter(x => !meets(x)), own = x => same.has(IDEAS.home(byId(x.id)));
    // Each subject they are aiming at: a match in their own countries, or one elsewhere and its name in `none`.
    const engineer = i => IDEAS.byId(i).area === 'engineering', aims = [...new Set([...same].map(i => (engineer(i) ? 'engineering' : i)))], at = a => c => (a === 'engineering' ? engineer(IDEAS.home(c)) : IDEAS.home(c) === a);
    const none = aims.filter(a => low.some(at(a)) && !rest.some(c => here(c) && at(a)(c) && assess(c).grades.state === 'meets' && assess(c).subjects.state !== 'missing'));
    const found = [near.filter(meets), ...none.map(a => pick(c => !here(c) && at(a)(c)).filter(meets).slice(0, 1))], away = found.slice(1).flat(), first = aims.map(a => found[0].find(x => at(a)(byId(x.id)))).filter(Boolean), kept = [...new Set([...first, ...found[0]])].slice(0, Math.max(first.length, 3 - away.length)), match = [...kept, ...away].slice(0, 3);
    return { target, match, none, where: [...where], same: above.filter(own).slice(0, match.length ? 1 : 2), related: above.filter(x => !own(x)).slice(0, match.length ? 2 : 3), branch: homes.every(h => h.area === 'engineering') };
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
    const deadlines = AltioraDeadlines.buildDeadlines({ official: AltioraOfficialDates, targets: (same.length ? same : mine).map(forDates), student: S.getDeadlines(), applicationYear: same.length ? AltioraOfficialDates.entryYear - 1 : entryYear == null ? null : entryYear - 1, today,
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
   * One rule: a date, an answer only the student has, or a decision. */
  const SOON = 21;
  function week(p = position()) {
    const life = p.life, step = c => c.tasks[0];
    const all = p.advice.all.filter(c => KEEP[step(c).type] === 'plan');
    const due = all.filter(c => c.points.time >= 4 || (step(c).anchorDate && AltioraDeadlines.daysBetween(p.today, step(c).anchorDate) <= SOON));
    const own = p.items.filter(i => !i.done && i.status === 'open' && i.origin === 'student' && KEEP[i.type] === 'plan' && AltioraDeadlines.daysBetween(p.today, i.dueDate) <= 7);
    const dates = p.dates.filter(d => AltioraDeadlines.daysBetween(p.today, d.date) <= SOON);
    return { questions: life.questions, due, own, dates, later: all.filter(c => !due.includes(c)), hidden: p.advice.all.filter(c => KEEP[step(c).type] !== 'plan') };
  }

  /* ─── What an answer changes (the same list guide-ui.js applies) ─── */
  function apply(effects) {
    for (const e of effects) {
      const open = () => S.getPlanItems().filter(i => !i.done && i.status === 'open');
      if (e.do === 'testPlan') S.setTestPlan(e.test, e.status, e.date);
      else if (e.do === 'answer') S.setAnswer(e.id, e.value, e.again ?? '');
      else if (e.do === 'application') S.setApplication(e.ids, e.patch);
      else if (e.do === 'deadlineDone') S.updateDeadline(e.id, { done: true });
      else if (e.do === 'entryYear') S.setEntryYear(e.year);
      else if (e.do === 'gradesConfirmed') S.confirmGrades();
      else if (e.do === 'close' && e.prefix) open().filter(i => i.key.startsWith(e.prefix)).forEach(i => S.updatePlanItem(i.id, { done: true, doneOn: today }));
      else if (e.do === 'close') open().filter(i => i.params?.test === e.test).forEach(i => S.updatePlanItem(i.id, { status: 'dismissed' }));
      else if (e.do === 'finish') S.getPlanItems().filter(i => !i.done && i.type === e.type && i.params?.test === e.test).forEach(i => S.updatePlanItem(i.id, e.outcome === 'booked' ? { done: true, doneOn: today, status: 'open', outcome: e.outcome } : { status: 'dismissed', outcome: e.outcome }));
    }
  }

  return { GROUPS, groupOf, COUNTRY, list, byId, cycle, uni, degree, short, records, url, interview, planning, assessor, assess, wrap, tier, TIERS, count, difference, fields, inField, saved, closer, position, week, apply, Scales, A, S,
    get today() { return today; }, set today(d) { today = d; }, offers: () => AltioraRequirementsView };
})();
globalThis.Engine = Engine;
