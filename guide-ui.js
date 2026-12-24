/* ═══════════════════════════════════════════════════════════════
 * Altiora — guide-ui.js: Home and My plan.
 *
 * The page side of the weekly experience. It gathers what the student has
 * saved, asks the pure modules what follows from it, and shows the answer:
 *   lifecycle.js where they are, what is ahead, and what time has raised
 *   counsel.js   what to work on, and why
 *   roadmap.js   the steps between now and starting, worked back from what is ahead
 *   outcomes.js  what an answer or a finished step changes
 *   timeline.js  the one list of dates and tasks
 * guide-tasks.js adds the task page; guide-progress.js adds My progress,
 * the check-in and Try grades.
 *
 * refresh() keeps the saved plan up to date. It runs when Home or My plan
 * opens, when the day changes, and when anything it depends on is edited:
 *   - new steps are added at once, with a note of what changed and Undo
 *   - a step that would move or go is only PROPOSED (My plan shows it)
 *   - a step whose time has passed is set aside as passed, never as done
 *   - after four weeks or more away, late steps are planned again, with Undo
 *   - nothing the student pinned, edited, started or finished is touched
 *
 * Classic script, browser only. Uses main.js's helpers when called, so it is
 * loaded before it. Every handler is a [data-g] attribute, wired once below.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, showSubjectOnboard, AltioraTestSittings, renderProfilePanel, esc, state, courses, switchMode, savedCourses, courseShortLabel, shortUniversity, courseOfficialUrl,
   targetComparisonFor, assessmentFor, suggestedCourses, bestLift, planningContext, studentDeadlines, earlierDeadlines, currentRequirementsCycle, plannerFields, adviceLabelHtml,
   showToast, showYearSelect, profileOptions, localYmd, isoToday, CARD_CHEVRON_ICON, admissionTestInfo, ACADEMIC_YEAR_START_MONTH, courseInterview,
   AltioraLifecycle, AltioraRoadmap, AltioraActivities, AltioraProjects, AltioraOfficialDates, AltioraOpportunities, AltioraOutcomes, AltioraInterviewView, courseRequirementRecords, askSystem,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraCheckIn, AltioraTrustUI, AltioraDeadlines, AltioraCalendar, AltioraRequirementsView */
/* exported AltioraGuide */
const AltioraGuide = (() => {
  const Time = AltioraTimeline, Counsel = AltioraCounsel, UI = AltioraTrustUI, Life = AltioraLifecycle, Out = AltioraOutcomes;
  const BASIS = { url: 'how-altiora-works.html#weekly-plan', label: 'How Altiora chooses' };
  const fmt = iso => AltioraRequirementsView.formatDate(iso);
  const day = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  /**
   * A suggested date, in the words a person would use. Only for a step Altiora placed and nothing else depends on:
   * a date the student chose, one planned back from a deadline and one already late keep the date itself.
   * The date underneath is unchanged. A holiday is named only when the student entered it.
   * @param {any} it @param {string} today @param {{from: string, to: string, kind: string}[]} [blocks] */
  function when(it, today, blocks = AltioraState.getProfile().availability?.blocks ?? []) {
    const d = it.dueDate;
    if (it.pinned || it.anchorDate || it.outcome || it.origin === 'student' || d < today) return day(d);
    if (d === today) return 'today';
    if (blocks.some(b => b.kind === 'holiday' && b.from <= d && d <= b.to)) return 'in your holiday';
    const monday = iso => Time.addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7)), weeks = Math.round(Time.daysBetween(monday(today), monday(d)) / 7);
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    return weeks === 0 ? (wd === 0 || wd === 6 ? 'this weekend' : 'this week') : weeks === 1 ? 'next week' : weeks <= 8 ? `in ${weeks} weeks` : `in ${monthOf(d)}`;
  }
  const monthOf = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const mins = m => (m ? AltioraCheckIn.hours(m).replace(/^(\d+) minutes$/, '$1 min') : '');
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const fold = (title, body, attrs = '') => `<details class="card-uni-info" ${attrs}><summary>${title} ${CARD_CHEVRON_ICON}</summary><div class="card-uni-info__body">${body}</div></details>`;
  const btn = (act, text, { id = '', primary = false, label = '' } = {}) =>
    `<button type="button" class="home-next__btn${primary ? ' home-next__btn--primary' : ''}" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</button>`;
  const link = (act, text, id = '', label = '') => `<button type="button" class="applying-task__link" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</button>`;

  // The same three on a screen that has moved to the new design (design.css). The date and the time are never inside a button.
  const act = (name, text, { id = '', kind = 'quiet', label = '', attrs = '' } = {}) =>
    `<button type="button" class="alt-action${kind ? ` alt-action--${kind}` : ''}" data-g="${name}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}${attrs ? ` ${attrs}` : ''}>${esc(text)}</button>`;
  const textLink = (name, text, id = '', label = '') => `<button type="button" class="alt-link alt-link--tap" data-g="${name}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</button>`;
  const more = (title, body, attrs = '') => `<details class="alt-more" ${attrs}><summary>${esc(title)}</summary><div class="alt-more__body">${body}</div></details>`;

  const MINUTES = [0, 30, 60, 120, 180, 240, 360, 480];
  const minutesOptions = (cur, blank) => profileOptions([...new Set([...MINUTES, ...(cur == null ? [] : [cur])])].sort((a, b) => a - b)
    .map(m => ({ id: String(m), label: m ? AltioraCheckIn.hours(m) : 'No time this week' })), cur == null ? '' : String(cur), blank);
  const BLOCKS = [{ id: 'exams', label: 'Mocks or school exams' }, { id: 'finals', label: Life.FINALS }, { id: 'holiday', label: 'Holiday' }, { id: 'busy', label: 'Busy' }];

  /* ─── Where the student stands ─── */
  const asTarget = c => ({ id: c.id, name: courseShortLabel(c), uni: shortUniversity(c), courseName: c.name, university: c.university, url: courseOfficialUrl(c), field: c.category, country: c.country, result: targetComparisonFor(c), assessment: assessmentFor(c), satAct: AltioraRoadmap.needsSat(courseRequirementRecords(c)) });

  function position(now = new Date()) {
    const ctx = planningContext(now), { profile, years, today, entryYear } = ctx;
    const entries = AltioraState.getState().targetEntry;
    const targets = savedCourses().map(c => ({ ...asTarget(c), entryYear: entries[c.id] ?? null }));
    const found = studentDeadlines(now), items = AltioraState.getPlanItems(), earlier = earlierDeadlines(now);
    const deadlines = { ...found, testDates: AltioraDeadlines.testDates({ official: AltioraOfficialDates, tests: (profile.testPlans ?? []).map(t => t.test), entryYear }) };
    const advice = Counsel.advise({
      today, years, entryYear, cycleEntryYear: Number(currentRequirementsCycle()?.id) || null, reason: profile.visitReason,
      profile: { ...profile, stories: AltioraState.getAchievements().length }, scale: AltioraState.GRADE_SCALES[profile.qualificationSystem] ?? [],
      targets, fields: plannerFields(), deadlines, items, availability: profile.availability,
      testInfo: typeof admissionTestInfo !== 'undefined' ? admissionTestInfo : {}, sittings: AltioraTestSittings, alternatives: suggestedCourses(savedCourses()), lift: bestLift(),
      startMonth: ACADEMIC_YEAR_START_MONTH[profile.qualificationSystem] ?? 9, earlier, journey: AltioraState.getJourney(),
      experience: AltioraState.getAchievements().map(a => ({ type: a.type, fields: a.fields ?? [] })), opportunities: AltioraOpportunities.RECORDS,
      interviews: targets.filter(t => AltioraInterviewView.interviews(courseInterview(t.id))).map(t => t.id),
    });
    // A test they missed or don't need has no dates left to plan for.
    const off = Object.values(advice.life.tests).filter(x => ['missed', 'dropped'].includes(x.stage)).map(x => x.test), kept = l => l.filter(d => !(d.kind.startsWith('test') && off.some(id => d.title.startsWith(id))));
    if (off.length) Object.assign(deadlines, { records: kept(deadlines.records), upcoming: kept(deadlines.upcoming), passed: kept(deadlines.passed) });
    const all = Time.build({ deadlines, earlier, items, entryYear, today, steps: advice.roadmap.steps });
    return { ...ctx, targets, deadlines, items, advice, life: advice.life, entries: all, load: Time.load({ items, availability: profile.availability, today }) };
  }

  /* ─── Keeping the plan up to date ─── */
  const ready = () => { const s = AltioraState.getState(); return !!s.meta.hasOnboarded && s.profile.yearsUntilApplication != null; };
  let _pending = null;    // { removed, moved }: shown on My plan until answered
  let _busy = false;      // our own writes don't count as edits
  let _last = null;       // what the plan was last built from
  let _topKey = '';       // the first action, to notice when it changes

  const inputs = () => {
    const s = AltioraState.getState(), p = s.profile;
    return { shortlist: s.shortlist, subjects: [...(p.subjects ?? [])].sort(), predicted: p.predictedGrades, current: p.currentGrades, tests: p.testPlans, entry: [p.entryYear, p.entryUnsure, p.yearsUntilApplication, s.targetEntry],
      deadlines: s.deadlines, gradeLog: p.gradeLog, attempts: p.attempts, projects: p.projects, reason: p.visitReason, time: p.availability, stories: (p.achievements ?? []).map(a => [a.type, a.fields]), fields: p.candidateFields, system: p.qualificationSystem, journey: s.journey };
  };

  const daysAway = today => { const v = AltioraState.getState().meta.prevVisit; return v ? Math.max(0, Time.daysBetween(localIso(v), today)) : 0; };
  const localIso = stamp => isoToday(new Date(stamp));

  /* One activity, one record. Whatever the student recorded elsewhere finishes
   * the step it answers; a step whose time has gone is marked as passed. */
  function settle(p) {
    const J = AltioraState.getJourney().applications, prof = p.profile, log = prof.gradeLog ?? [], today = p.today;
    const set = (i, patch) => AltioraState.updatePlanItem(i.id, patch), done = (i, outcome = '', data) => set(i, { done: true, status: 'open', doneOn: today, ...(outcome ? { outcome } : {}), ...(data ? { data: { ...i.data, ...data } } : {}) });
    const plan = t => (prof.testPlans ?? []).find(x => x.test === t)?.status;
    // A step planned back from a date that has gone still counts while a later one is ahead: it moves there (timeline.js).
    const ahead = new Set(p.advice.known.filter(t => t.anchorDate && t.anchorDate >= today).map(t => t.key));
    let n = 0;
    for (const i of p.items) {
      if (i.done || ['dismissed', 'paused'].includes(i.status)) continue;
      const open = Time.isOpen(i), test = i.params?.test, sent = i.targetIds.length > 0 && i.targetIds.every(id => J[id]?.status === 'submitted');
      let did = true;
      if (open && i.type === 'find-course' && p.targets.length) done(i, '', { note: `Saved ${p.targets[0].name}.` });
      else if (open && i.type === 'add-subjects' && (prof.subjects ?? []).length) done(i);
      else if (open && i.type === 'test-choose' && (prof.testPlans ?? []).length) done(i);
      else if (open && i.type === 'log-grade' && markAnswers(i, p.items, log)) done(i);
      else if (open && i.type === 'test-timed' && (prof.attempts ?? []).some(a => a.test === test && a.date >= i.addedOn)) done(i);
      else if (i.type === 'test-book' && ['registered', 'taken'].includes(plan(test))) done(i, 'booked');
      else if (open && test && plan(test) === 'taken' && !['test-sections', 'test-review', 'test-reason', 'test-again'].includes(i.type)) set(i, { status: 'dismissed' });
      else if (open && i.params?.project && i.type !== 'project-next' && !(prof.projects ?? []).some(x => x.id === i.params.project && AltioraProjects.active(x))) set(i, { status: 'dismissed' });
      else if (i.type === 'submit' && sent) done(i, 'submitted');
      else if (open && ['missed-date', 'late-options'].includes(i.type) && sent) done(i, 'applied');
      else if (open && i.type === 'exam-dates' && !p.advice.valid.has(i.key) && p.life.finals && today < p.life.finals.from) done(i);
      else if (open && i.type === 'predicted' && prof.predictedOn && prof.predictedOn > i.addedOn) done(i);
      else if (open && i.type === 'compare' && /^compare:/.test(i.key) && p.targets.length > i.key.slice(8).split(',').length) done(i, 'saved');
      else if (open && i.type === 'date-check' && /^date-check:/.test(i.key) && !p.advice.valid.has(i.key) && (p.deadlines?.records ?? []).some(d => d.sourceType === 'student' && d.owner === 'university' && !d.done)) done(i);
      // Results day has come, or the results are in: getting ready for it is over, even for a step they moved or began. Finished ones stay finished.
      else if (open && i.origin !== 'student' && !p.advice.valid.has(i.key) && pastResults(i, p.life)) { if (i.type === 'results-help' && p.life.facts.result) done(i); else set(i, { status: 'missed' }); }
      else if (open && i.origin !== 'student' && !i.pinned && ((i.params?.until && i.params.until < today) || (i.anchorDate && i.anchorDate < today && !ahead.has(i.key) && !(i.anchorId ?? '').startsWith('sit:')))) set(i, { status: 'missed' });
      else if (open && Time.isFree(i) && !i.outcome && i.dueDate < Time.addDays(today, -7) && !p.advice.valid.has(i.key)) set(i, { status: 'missed' });
      else did = false;
      if (did) n += 1;
    }
    return n > 0;
  }
  const pastResults = (i, l) => {
    const prep = /^results:(\d{4})(:ifs|:find)?$/.exec(i.key), f = l.finals;
    if (!prep) return i.type === 'offer-conditions' && !!l.facts.result && l.facts.accepted.length > 0;
    return !!f && (Number(prep[1]) < f.year || (Number(prep[1]) === f.year && (prep[2] === ':find' ? !l.facts.resultsDue : !!l.facts.result || l.facts.resultsDue)));
  };
  // Does a mark logged since the step was planned answer it? A mark that should follow practice only counts once that is done.
  function markAnswers(i, items, log) {
    if (i.key === 'marks:log') return log.length >= 2;
    const fix = /^fix:(.+):log$/.exec(i.key), start = fix ? log.findIndex(e => e.id === fix[1]) : -1;
    if (start >= 0) return log.slice(start + 1).some(e => e.subject === log[start].subject && e.kind !== 'target');
    const before = items.filter(x => x.id !== i.id && x.priorityKey === i.priorityKey && i.priorityKey && x.key.split(':').slice(0, -1).join(':') === i.key.split(':').slice(0, -1).join(':'));
    if (before.some(x => !x.done)) return false;
    const since = [i.addedOn, ...before.map(x => x.doneOn)].sort().pop(), subject = /^Add your next (.+) mark$/.exec(i.text)?.[1];
    return log.some(e => ['assessment', 'mock', 'working'].includes(e.kind) && e.date > since && (!subject || e.subject === subject));
  }
  // Ticks saved by an older version of the Applications checklist become part of the one record.
  function adoptTicks() {
    const ticks = AltioraState.getApplicationTasks();
    for (const id of Object.keys(ticks)) if (ticks[id] && Out.checklist(id, planningContext().entryYear)) { tickChecklist(id, true); AltioraState.setApplicationTask(id, false); }
  }
  /** A line of the Applications checklist, ticked or unticked there. */
  function tickChecklist(id, on) {
    const { entryYear, today } = planningContext(), c = Out.checklist(id, entryYear), rank = ['considering', 'planned', 'registered', 'taken'];
    if (!c) { AltioraState.setApplicationTask(id, on); return; }
    if (c.tests) {
      for (const t of c.tests) {
        const has = rank.indexOf((AltioraState.getProfile().testPlans ?? []).find(x => x.test === t)?.status ?? ''), want = rank.indexOf(c.status);
        if (on ? has < want : has >= want) AltioraState.setTestPlan(t, on ? c.status : rank[want - 1]);
      }
      return;
    }
    const it = AltioraState.getPlanItems().find(i => i.key === c.key), outcome = Out.implied(c.type);
    if (it) AltioraState.updatePlanItem(it.id, on ? { done: true, doneOn: today, status: 'open', outcome } : { done: false, doneOn: '', outcome: '' });
    else if (on) AltioraState.addPlanItems([{ key: c.key, type: c.type, area: 'applications', text: c.text, minutes: 0, addedOn: today, dueDate: today, doneOn: today, done: true, outcome, origin: 'altiora', status: 'open', started: true, targetIds: [], requirementIds: [] }]);
  }
  const checklistDone = id => { const s = AltioraState.getState(); return Out.checklistDone(id, { items: s.planItems, testPlans: s.profile.testPlans ?? [], entryYear: planningContext().entryYear, ticks: s.applicationTasks }); };

  /** Everything an answer changes, in one place. Effects are listed in outcomes.js and lifecycle.js. */
  /** What an answer needs to know about the student's year and courses. @param {any} it */
  function where(it) {
    const p = position();
    return { entryYear: p.entryYear, examYear: p.life.finals?.year ?? null, countries: [...new Set(p.targets.filter(t => (it.targetIds ?? []).includes(t.id)).map(t => t.country))] };
  }
  function applyEffects(list) {
    const today = isoToday();
    let to = '';
    _busy = true;
    try {
      for (const e of list) {
        const open = () => AltioraState.getPlanItems().filter(Time.isOpen);
        if (e.do === 'testPlan') AltioraState.setTestPlan(e.test, e.status, e.date);
        else if (e.do === 'answer') AltioraState.setAnswer(e.id, e.value, e.again ?? '');
        else if (e.do === 'application') AltioraState.setApplication(e.ids, e.patch);
        else if (e.do === 'deadlineDone') AltioraState.updateDeadline(e.id, { done: true });
        else if (e.do === 'entryYear') { AltioraState.setEntryYear(e.year); }
        else if (e.do === 'gradesConfirmed') AltioraState.confirmGrades();
        else if (e.do === 'go') to = e.to;
        else if (e.do === 'project') { const x = AltioraActivities.find(e.activity); if (x) AltioraState.addRecord('projects', { ...AltioraProjects.fromLibrary(x.item, x.field), startedOn: today }); }
        else if (e.do === 'projectPatch') AltioraState.updateRecord('projects', e.id, e.patch);
        // They applied, so the preparation behind it was done. A test they've finished with needs no more steps.
        else if (e.do === 'close' && e.prefix) open().filter(i => i.key.startsWith(e.prefix)).forEach(i => AltioraState.updatePlanItem(i.id, { done: true, doneOn: today }));
        else if (e.do === 'close') open().filter(i => i.params?.test === e.test && i.id !== e.not).forEach(i => AltioraState.updatePlanItem(i.id, { status: 'dismissed' }));
        else if (e.do === 'finish') AltioraState.getPlanItems().filter(i => !i.done && i.type === e.type && i.params?.test === e.test).forEach(i => AltioraState.updatePlanItem(i.id, e.outcome === 'booked' ? { done: true, doneOn: today, status: 'open', outcome: e.outcome } : { status: e.outcome === 'missed' ? 'missed' : 'dismissed', outcome: e.outcome }));
      }
    } finally { _busy = false; }
    return to;
  }

  function refresh(label = 'New steps') {
    if (!ready()) return null;
    _busy = true;
    try {
      AltioraState.markVisit();
      adoptTicks();
      let p = position();
      // Once the entry year is known it stays: a new school year must not move it.
      if (p.entryYear != null && p.profile.entryYear == null) AltioraState.setEntryYear(p.entryYear);
      if (settle(p)) p = position();
      // Back after a long time: late suggestions get new dates, in a small plan. Undo brings the old one back.
      const away = daysAway(p.today), stale = p.items.some(i => Time.isOpen(i) && i.dueDate < p.today && Time.isFree(i) && !i.anchorId);
      if (away >= Life.RULES.awayDays && stale) {
        const c = AltioraCheckIn.propose({ items: p.items, wanted: p.advice.wanted, today: p.today, minutes: p.profile.availability?.minutes ?? null, blocks: p.profile.availability?.blocks ?? [], away });
        AltioraState.revisePlan({ planItems: c.items, label: 'Welcome back: your plan has new dates', today: p.today });
        p = position();
      }
      const r = Time.reconcile({ items: p.items, wanted: p.advice.wanted, availability: p.profile.availability, today: p.today, valid: p.advice.valid, known: p.advice.known, first: p.advice.first });
      _pending = r.removed.length || r.moved.length ? { removed: r.removed, moved: r.moved } : null;
      // Wording follows what the student has told us, on steps they haven't touched.
      const want = new Map(p.advice.wanted.map(t => [t.key, t]));
      // So does the date a step leads to, when the step itself doesn't need to move.
      const tied = new Map(r.items.filter(x => !r.moved.some(m => m.id === x.id)).map(x => [x.id, x]));
      const same = p.items.map(i => {
        const t = tied.get(i.id) ?? i, text = Time.isFree(i) && want.has(t.key) ? want.get(t.key).text : i.text;
        return text !== i.text || t.key !== i.key || (!t.anchorId && t.dueDate !== i.dueDate) || (t.anchorDate ?? '') !== (i.anchorDate ?? '') ? { ...i, ...(({ key, priorityKey, priorityTitle, params, targetIds, requirementIds, dueDate, anchorId, anchorDate }) => ({ key, priorityKey, priorityTitle, params, targetIds, requirementIds, dueDate, anchorId, anchorDate }))(t), text } : i;
      });
      const first = !p.items.length;
      if (r.added.length && p.items.length + r.added.length <= AltioraState.MAX_PLAN_ITEMS) {
        AltioraState.revisePlan({ planItems: [...same, ...r.added.map(t => ({ ...t, addedOn: p.today }))], label, today: p.today });
      } else if (same.some((x, i) => x !== p.items[i])) same.forEach((x, i) => { if (x !== p.items[i]) AltioraState.updatePlanItem(x.id, x); });
      return { added: r.added, removed: r.removed, moved: r.moved, first, top: p.advice.now[0] ?? null };
    } finally { _busy = false; _last = inputs(); _areas = areaMap(position()); }
  }

  // What an edit was, in the student's words.
  const nameOf = id => { const c = courses.find(x => x.id === id); return c ? courseShortLabel(c) : 'A course'; };
  function said(a, b) {
    const J = JSON.stringify, diff = k => J(a[k]) !== J(b[k]);
    const plus = b.shortlist.filter(x => !a.shortlist.includes(x)), minus = a.shortlist.filter(x => !b.shortlist.includes(x));
    if (plus.length) return `${nameOf(plus[0])} is saved.`;
    if (minus.length) return `${nameOf(minus[0])} is removed.`;
    if (diff('shortlist')) return 'Your order changed.';
    if (diff('predicted') && !diff('subjects')) return 'Your predicted grades changed.';   // before the history, which records each prediction too
    const made = (k, label) => { const x = b[k].find(y => !a[k].some(z => z.id === y.id)); return x ? label(x) : ''; };
    if (diff('gradeLog')) return b.gradeLog.length > a.gradeLog.length ? 'Your mark is saved.' : 'Your grade history changed.';
    if (diff('attempts')) return b.attempts.length > a.attempts.length ? 'Your test attempt is saved.' : 'Your test history changed.';
    if (diff('projects')) return made('projects', x => `“${x.title}” is saved.`) || 'Your project is updated.';
    if (diff('subjects')) return 'Your subjects changed.';
    if (diff('entry')) return 'Your entry year changed.';
    if (diff('deadlines')) return made('deadlines', x => `“${x.title}” is saved for ${day(x.date)}.`) || 'Your dates changed.';
    if (diff('journey')) return 'Your applications are updated.';
    if (diff('tests')) return 'Your test plans changed.';
    if (diff('time')) return 'Your available time changed.';
    if (diff('fields')) return 'Your fields of interest changed.';
    if (diff('reason')) return 'What you want to work out changed.';
    if (diff('stories')) return 'Your story bank is updated.';
    return 'Your profile changed.';
  }
  // What a change means where it isn't obvious.
  function meaning(a, b) {
    if (b.gradeLog.length <= a.gradeLog.length) return '';
    const x = b.gradeLog.find(y => !a.gradeLog.some(z => z.id === y.id));
    if (!x || !['assessment', 'mock'].includes(x.kind)) return '';
    return `One mark doesn’t change your predicted grades, so your courses compare as before.${x.difficulty ? '' : ' Say what made it hard and Altiora can suggest what to practise.'}`;
  }
  // The areas on Home whose few words changed, so a grade or a course shows its effect wherever it was entered.
  let _areas = null;
  const areaMap = p => Object.fromEntries(p.advice.areas.map(x => [x.id, x.state]));
  const areaChanges = (a, b) => (a ? AREA_ORDER.filter(([id]) => a[id] !== b[id] && b[id]).map(([id, label]) => `${label}: ${lower(b[id])}${a[id] ? ` (was: ${lower(a[id])})` : ''}.`) : []);
  const lower = t => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
  let _timer = 0;
  function onStateChange() {
    storageWarning();
    if (_busy || !ready()) return;
    if (!_last) { _last = inputs(); return; }
    clearTimeout(_timer);
    _timer = setTimeout(() => {
      const before = _last, now = inputs();
      if (JSON.stringify(before) === JSON.stringify(now) || $('workspace')?.classList.contains('hidden')) return;
      const top = _topKey, was = _areas, label = said(before, now), r = refresh(label);
      if (!r) return;
      const first = r.top?.key ?? '';
      const turned = !!first && first !== top;
      // On Home and My plan the change is already in view: only say so when something moved.
      const effects = areaChanges(was, _areas);
      if (!['home', 'timeline'].includes(state.mode) || r.added.length || r.removed.length || r.moved.length) changeNote(label, r, turned ? r.top : null, [...effects, meaning(before, now)].filter(Boolean));
      _topKey = first;
      if (state.mode === 'home') renderHome(); else if (state.mode === 'timeline') renderPlan();
    }, 400);
  }

  function changeNote(label, r, newTop, effects = []) {
    const lines = [...effects];
    if (r?.added.length) lines.push(`Added to your plan: ${r.added.slice(0, 2).map(t => t.text).join('; ')}${r.added.length > 2 ? `; and ${r.added.length - 2} more` : ''}.`);
    if (newTop) lines.push(`Up next: ${newTop.title}. ${newTop.short}`);
    if (r?.removed.length || r?.moved.length) lines.push(`${plural(r.removed.length + r.moved.length, 'step')} may need to change. You decide on My plan.`);
    if (lines.length === effects.length) lines.push('Your plan stays the same.');
    const el = $('changeNote'), step = newTop?.key ?? AltioraState.getPlanItems().find(i => i.key === r?.added[0]?.key)?.id ?? '';
    if (!el) return;
    el.innerHTML = `<p class="alt-row__title">${esc(label)}</p><ul class="alt-note__list">${lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="alt-note__actions">${step ? act(newTop ? 'advice' : 'task', 'Open step', { id: step, kind: '' }) : ''}${act('go-plan', 'View plan', { kind: step ? 'quiet' : '' })}${act('note-close', 'Close', { kind: 'plain' })}</div>`;
    $('toast')?.classList.remove('toast--visible');   // one message at a time
    showNote();
  }
  // The note sits over the bottom of the page. It steps aside while the student is filling in something it would cover,
  // and comes back when they've finished.
  let _noteWaits = false, _noteTimer = 0;
  const FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, select';
  const filling = () => { const e = document.activeElement; return e?.matches(FIELD) && !e.closest('#changeNote') ? e : null; };
  const noteOpen = () => $('changeNote')?.classList.contains('hidden') === false;
  const noteLater = (fn, ms) => { clearTimeout(_noteTimer); _noteTimer = setTimeout(fn, ms); };
  const covers = f => { const a = f.getBoundingClientRect(), b = $('changeNote').getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right; };
  // Judged once the page has finished scrolling, never on the way.
  const settleNote = () => noteLater(() => { const f = filling(); if (f && noteOpen() && covers(f)) { $('changeNote').classList.add('hidden'); _noteWaits = true; } }, 450);
  function showNote() { _noteWaits = false; $('changeNote').classList.remove('hidden'); settleNote(); }
  const closeNote = () => { clearTimeout(_noteTimer); _noteWaits = false; $('changeNote')?.classList.add('hidden'); };
  document.addEventListener('focusin', () => { if (noteOpen()) settleNote(); });
  // Long enough for the press that took them out of the field to land first.
  document.addEventListener('focusout', () => { if (_noteWaits) noteLater(() => { if (_noteWaits && !filling()) showNote(); }, 600); });

  // Undo the latest revision. What it added is paused, not deleted: it would
  // otherwise come straight back. What it removed is kept for good.
  function undo() {
    const r = AltioraState.getReview().undo;
    if (!r) return;
    const before = AltioraState.getPlanItems(), had = new Set(r.planItems.map(x => x.key));
    _busy = true;
    try {
      AltioraState.undoRevision();
      const now = AltioraState.getPlanItems(), have = new Set(now.map(x => x.key));
      const parked = before.filter(x => !had.has(x.key) && !have.has(x.key)).map(x => ({ ...x, status: 'paused' }));
      if (parked.length) AltioraState.addPlanItems(parked);
      const gone = new Set(before.map(x => x.key));
      now.filter(x => !gone.has(x.key) && Time.isOpen(x)).forEach(x => AltioraState.updatePlanItem(x.id, { pinned: true }));
    } finally { _busy = false; }
    closeNote();
    showToast('Undone');
    render(state.mode);
  }

  function answerPending(apply) {
    if (!_pending) return;
    const items = AltioraState.getPlanItems(), gone = new Set(_pending.removed.map(x => x.id)), to = new Map(_pending.moved.map(x => [x.id, x]));
    _busy = true;
    try {
      if (apply) {
        AltioraState.revisePlan({ label: 'Changes you accepted', today: isoToday(), planItems: items.map(i => (gone.has(i.id) ? { ...i, status: 'paused' }
          : to.has(i.id) ? { ...i, ...(({ dueDate, anchorId, anchorDate, params }) => ({ dueDate, anchorId, anchorDate, params }))(to.get(i.id)) } : i)) });
      } else items.filter(i => gone.has(i.id) || to.has(i.id)).forEach(i => AltioraState.updatePlanItem(i.id, { pinned: true }));
    } finally { _busy = false; }
    _pending = null;
    showToast(apply ? 'Plan updated' : 'Kept as it was');
    render(state.mode);
  }

  /* ─── Why this, and how sure ─── */
  const CLAIM = { official: 'Checked for your entry year', earlier: 'Checked for another entry year', partly: 'Partly checked', typical: 'Typical dates only', student: 'From what you entered', altiora: 'Altiora’s suggestion', unknown: 'Not known' };
  function sourceRow(l) {
    const source = UI.sourceLinkHtml({ url: l.sourceUrl, label: l.sourceLabel }, { short: true });
    if (!source) return '';
    return `<li class="reqs__row" data-requirement-id="${esc(l.requirementId)}"><p class="reqs__label">${esc(l.targetName)}</p>
      <div class="reqs__body"><p class="reqs__text">${esc(l.label)}: ${esc(l.required)}${l.yours ? `. Yours: ${esc(l.yours)}` : ''}</p></div>
      <p class="reqs__meta">${UI.statusBadgeHtml(l.sure ? 'verified' : 'partial')}${UI.lastCheckedHtml(l.lastChecked)}<span class="reqs__sources">${source}</span></p></li>`;
  }
  function whyHtml(c, reason = false, how = '') {
    const p = c.points, rows = c.links.map(sourceRow).filter(Boolean);
    return more('Why this, and how sure?', `<div class="alt-inner">${reason ? `<p>${esc(c.why)}</p>` : ''}${how}
      <dl class="home-card__dl">
        <div><dt>How sure</dt><dd><strong>${esc(CLAIM[c.claim.kind] ?? CLAIM.altiora)}.</strong> ${esc(c.claim.text)}</dd></div>
        <div><dt>Useful either way</dt><dd>${esc(c.either)}</dd></div>
        ${c.objective && !c.key.startsWith('project') ? `<div data-objective><dt>Working towards</dt><dd>${esc(c.objective)}${c.milestone ? ` Next milestone: ${esc(c.milestone.title)}, ${esc(when1(c.milestone))}.` : ''}</dd></div>` : ''}
        ${c.goals.length ? `<div><dt>Helps with</dt><dd>${esc(c.goals.join('; '))}</dd></div>` : ''}
        <div><dt>What would change this</dt><dd>${esc(c.change)}</dd></div>
      </dl>
      ${rows.length ? `<ul class="reqs__list home-list-plain">${rows.join('')}</ul>` : ''}
      <p class="card-uni-note">Order: consequence ${p.consequence} × 3, time ${p.time} × 2, goals ${p.goals}, unlocks ${p.unlocks}, quick start ${p.quick}, what you came for ${p.reason}${p.waited ? `, waited −${p.waited}` : ''}. Total ${c.score}. This only sorts the list. It isn’t a grade or a chance.</p></div>`, 'data-why');
  }

  /* ─── The step to open for a piece of advice ─── */
  function stepFor(c, items) {
    const by = new Map(items.map(i => [i.key, i]));
    const open = c.tasks.map(t => by.get(t.key)).find(i => i && Time.isOpen(i));
    return open ?? null;
  }
  // Opens the saved step, adding it first when there was no room to plan it.
  function openAdvice(key) {
    const p = position(), c = p.advice.all.find(x => x.key === key);
    if (!c) { render(state.mode); return; }
    let it = stepFor(c, p.items);
    if (!it) {
      const t = c.tasks.find(x => !p.items.some(i => i.key === x.key));
      if (!t) return;
      _busy = true;
      AltioraState.addPlanItems([{ ...t, origin: 'altiora', status: 'open', priorityKey: c.key, priorityTitle: c.about ?? c.title, addedOn: p.today, dueDate: t.date ?? p.today }]);
      _busy = false;
      it = AltioraState.getPlanItems().find(i => i.key === t.key);
    }
    // Nothing to read first: the subjects themselves are the step.
    if (it?.type === 'add-subjects' && AltioraState.getProfile().qualificationSystem) showSubjectOnboard();
    else if (it?.type === 'add-subjects') askSystem();
    else if (it) AltioraGuide.openStep(it.id);
  }

  /* ─── Home ─── */
  function weekLabel(today) {
    const end = Time.addDays(today, 6);
    return `${day(today)} to ${day(end)}`;
  }

  const whoSet = d => (d.sourceType !== 'student' ? 'Official date' : { school: 'School date, added by you', university: 'University date, added by you' }[d.owner] ?? 'Your own date');
  const span = d => `${fmt(d.date)}${d.endDate ? ` to ${fmt(d.endDate)}` : ''}`;
  function dateRow(e, p) {
    const d = e.deadline, zone = Time.localTime(e.date, e.time, p.profile.timeZone);
    const own = d.sourceType === 'student', source = own ? '' : UI.sourceLinkHtml(d.source, { short: true });
    if (!own && !source) return '';
    return `<li class="alt-row" data-source-type="${own ? 'student' : 'official'}" data-date-row="${esc(e.id)}"><div>
      <strong class="alt-row__title">${esc(d.title)}</strong>
      <p class="alt-meta"><time datetime="${esc(d.date)}">${esc(fmt(d.date))}</time>${d.endDate ? ` to ${esc(fmt(d.endDate))}` : ''}${d.time ? `, ${esc(d.time)}` : ''}${zone ? ` (${esc(zone)})` : ''} · ${esc(AltioraDeadlines.when(d, p.today))}</p>
      <p class="reqs__meta"><span class="reqs__date">${esc(whoSet(d))}</span>${UI.statusBadgeHtml(d.verificationStatus)}${own ? '<span class="reqs__date">Altiora hasn’t checked this date</span>' : `${UI.lastCheckedHtml(d.lastChecked)}<span class="reqs__sources">${source}</span>`}</p></div></li>`;
  }

  // Four kinds of date, by the same names everywhere.
  const SURE = { official: 'Official date', student: 'Your date', typical: 'Expected window, not official', suggested: 'Altiora suggestion' };
  const when1 = m => `${m.when}${m.sure === 'typical' ? ' (not confirmed)' : ''}`;
  // A date on Home: what, when, and where it came from.
  function homeDate(e, p) {
    const d = e.deadline, zone = Time.localTime(e.date, e.time, p.profile.timeZone), own = d.sourceType === 'student', source = own ? '' : UI.sourceLinkHtml(d.source, { short: true });
    if (!own && !source) return '';
    return `<li class="alt-row" data-source-type="${own ? 'student' : 'official'}" data-date-row="${esc(e.id)}"><div><strong class="alt-row__title">${esc(d.title)}</strong>
      <p class="alt-meta"><time datetime="${esc(d.date)}">${esc(fmt(d.date))}</time>${d.endDate ? ` to ${esc(fmt(d.endDate))}` : ''}${d.time ? `, ${esc(d.time)}` : ''}${zone ? ` (${esc(zone)})` : ''} · ${esc(AltioraDeadlines.when(d, p.today))}</p>
      <p class="reqs__meta">${UI.statusBadgeHtml(d.verificationStatus)}${own ? `<span class="reqs__date">Added by you</span>` : `${UI.lastCheckedHtml(d.lastChecked)}<span class="reqs__sources">${source}</span>`}</p></div></li>`;
  }
  // Why the first step isn't the one they came for, and a way straight to theirs.
  const cameHtml = m => (m ? `<p class="alt-text" data-came>You came to ${esc(m.to)}. ${esc(m.why)}${m.key ? ` ${textLink('advice', 'Do mine instead', m.key, `Do mine instead: ${m.title}`)}` : ''}</p>` : '');
  // What each part of the work is for now, and its next milestone.
  const streamsHtml = p => `<dl class="home-card__dl">${p.life.streams.filter(x => x.state === 'now').map(x => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.objective)}${x.next ? ` Next: ${esc(x.next.title)}, ${esc(when1(x.next))}.` : ''}</dd></div>`).join('')}</dl>`;
  // Only what Altiora can’t work out. Each answer is one tap, and all can be left.
  const answersHtml = (q, by, kind = 'quiet') => `<div class="alt-answers" role="group" aria-labelledby="${by}">${q.options.map(o => `<button type="button" class="alt-action alt-action--${kind}" data-g="answer" data-id="${esc(q.id)}" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>${q.link?.url ? `<a class="alt-link alt-link--tap" href="${esc(q.link.url)}" target="_blank" rel="noopener noreferrer">${esc(q.link.label)}</a>` : ''}`;
  // One is open. A second is one tap below, so leaving the first never hides it.
  // under: a question already leads the page, so these wait one tap below it.
  function questionsHtml(list, under = false) {
    if (!list.length) return '';
    const [first, ...rest] = under ? [null, ...list] : list;
    return `<section data-questions>${first ? `<div data-question="${esc(first.id)}"><h2 class="alt-subheading" id="hq-0" tabindex="-1">${esc(first.text)}</h2><p class="alt-text">${esc(first.why)}</p>${answersHtml(first, 'hq-0')}</div>` : ''}
      ${rest.length ? more('Another question', rest.map((q, n) => `<div data-question="${esc(q.id)}"><h3 class="alt-row__title" id="hq-${n + 1}">${esc(q.text)}</h3><p class="alt-text">${esc(q.why)}</p>${answersHtml(q, `hq-${n + 1}`)}</div>`).join(''), 'data-more-questions') : ''}</section>`;
  }
  // A question in place of the one thing to do: a date has passed, or an answer decides what comes next.
  const askPanel = (q, over, kind, where) => `<section class="alt-focus${where === 'home' ? ' alt-focus--art' : ''}" data-next data-quiet="${kind}" data-question="${esc(q.id)}" aria-labelledby="${where}Ask"><p class="alt-eyebrow">${over}</p><h2 class="alt-subheading" id="${where}Ask" tabindex="-1">${esc(q.text)}</h2><p class="alt-text">${esc(q.why)}</p>${answersHtml(q, `${where}Ask`, 'light')}</section>`;
  // What is different from last time, in one line under the summary.
  function sinceHtml(p, late) {
    const seen = AltioraState.getState().meta.prevVisit, last = seen ? localIso(seen) : AltioraState.getReview().lastOn;
    if (!last || last >= p.today) return '';
    const list = [
      [p.items.filter(i => i.done && i.doneOn >= last).length, 'step now done', 'steps now done'],
      [(p.profile.gradeLog ?? []).filter(g => g.date > last).length, 'mark added', 'marks added'],
      [late, 'step late', 'steps late'],
    ].filter(x => x[0]).map(([n, one, many]) => plural(n, one, many));
    return list.length ? `<p class="alt-text" data-since><strong>Since ${esc(day(last))}:</strong> ${esc(list.join(', '))}.</p>` : '';
  }
  // What went by while they were away. Facts about dates, never a guess about what they did.
  function awayHtml(p) {
    const away = daysAway(p.today), from = Time.addDays(p.today, -away);
    if (away < p.life.awayAfter) return '';
    const passed = p.life.milestones.filter(m => m.to >= from && m.to < p.today && !m.done).slice(-4), gone = p.items.filter(i => i.status === 'missed' && i.dueDate >= Time.addDays(from, -60)).length;
    const low = t => t.charAt(0).toLowerCase() + t.slice(1), said = (k, l) => (l.length ? `<p class="alt-text"><strong>${k}:</strong> ${esc(l.join('; '))}.</p>` : '');
    return `<div data-away><p class="alt-text">It’s been ${away >= 60 ? `about ${Math.round(away / 30.44)} months` : `${Math.round(away / 7)} weeks`}. Your plan restarts today, and finished work is kept.${gone ? ` ${plural(gone, 'old step')} set aside.` : ''}</p>
      ${said('Usually over by now', passed.filter(m => m.sure === 'typical').map(m => low(m.title)))}${said('Passed', passed.filter(m => m.sure !== 'typical').map(m => `${low(m.title)} (${fmt(m.to)})`))}</div>`;
  }
  const waitingHtml = (list, p) => (list.length ? `<section aria-labelledby="homeWaiting" data-waiting><h2 class="alt-subheading" id="homeWaiting">Waiting</h2><ul class="alt-rows">${list.map(w => `<li class="alt-row"><div><strong class="alt-row__title">${esc(w.text)}</strong><p class="alt-meta">${esc(Out.option(w.type, w.outcome)?.label ?? 'Not settled')} · Back ${p.today === w.on ? 'today' : esc(day(w.on))}</p></div>${act('task', 'Update', { id: w.id, label: `Update: ${w.text}` })}</li>`).join('')}</ul></section>` : '');

  // Why there is nothing to do. The last one is a gap in Altiora, so it says so.
  const QUIET = { 'on-track': 'You’re up to date', external: 'Nothing to do but wait', information: 'One question first', 'set-aside': 'You’re up to date', none: 'No suggestion this week' };

  // The year and the entry year sit above the one thing to do. Everything else about where they stand comes after it.
  const AREA_ORDER = [['academics', 'Academics', 'progress'], ['universities', 'Shortlist', 'universities'], ['exploration', 'Exploring', 'explore'], ['tests', 'Tests', 'progress'], ['projects', 'Projects', 'progress'], ['applications', 'Applications', 'applications']];
  const entryLine = p => `<p class="alt-eyebrow alt-home__who" data-entry-line>${[p.profile.yearGroup, p.entryYear == null ? 'Entry year not set' : `${p.entryYear} entry`].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('<span aria-hidden="true">/</span>')}${textLink('go-entry', 'Change', '', 'Change when you’d start university')}</p>`;
  function standingHtml(p) {
    const a = p.advice, prof = p.profile, name = f => AltioraActivities.FIELDS[f]?.label ?? '', next = p.life.ahead[0];
    const own = (prof.candidateFields ?? []).map(name).filter(Boolean), fields = own.length ? own : [...new Set(p.targets.map(t => name(t.field)).filter(Boolean))].slice(0, 3);
    const stat = (g, id, label, value, note = '', attrs = '') => `<li ${attrs}><button type="button" class="alt-stat" data-g="${g}"${id ? ` data-id="${id}"` : ''}><span class="alt-stat__label">${esc(label)}</span> <span class="alt-stat__value">${esc(value)}</span>${note ? ` <span class="alt-meta">${esc(note)}</span>` : ''}</button></li>`;
    const rows = AREA_ORDER.map(([id, label, to]) => ({ label, to, state: '', rank: 2, ...(x => (x ? { state: x.state, rank: x.concern ? 0 : x.next ? 1 : 2 } : {}))(a.areas.find(x => x.id === id)) })).filter(x => x.state);
    // Three to read: the next milestone, then what needs attention, then what has a next step. The rest is one press away.
    const all = [next ? stat('go-roadmap', '', 'Next milestone', next.title, next.when, 'data-phase') : '',
      ...rows.sort((x, y) => x.rank - y.rank).map(x => stat('go-area', x.to, x.label, x.state, '', 'data-area')),
      fields.length ? stat('go-area', 'explore', 'Interests', fields.join(', '), '', 'data-interests') : ''].filter(Boolean);
    return `<section aria-labelledby="homeStand" data-journey data-area-states><h2 class="alt-subheading" id="homeStand">Where you stand</h2><ul class="alt-stats">${all.slice(0, 3).join('')}</ul>
      ${all.length > 3 ? more(`Show all ${all.length}`, `<ul class="alt-stats">${all.slice(3).join('')}</ul>`, 'data-stand-more') : ''}</section>`;
  }

  /* The one thing to do: the same on Home and at the top of My plan's week, so the two never disagree.
   * It is the advice engine's first choice, which is what helps most now. It isn't whatever happens to be dated next. */
  const stepOf = (c, p) => { const it = stepFor(c, p.items), t = it ?? c.tasks[0], m = it?.minutes ?? t.minutes; return { it, label: AltioraCounsel.labelFor(it ?? t), time: m ? mins(m) : '' }; };
  const suggested = (it, p) => (!it ? '' : it.dueDate < p.today ? `Late, planned ${day(it.dueDate)}` : `Suggested ${when(it, p.today)}`);
  function nowHtml(c, p, where) {
    const a = p.advice, { it, label, time } = stepOf(c, p), after = it && a.exams && a.exams.from <= p.today && it.dueDate > a.exams.to, home = where === 'home';
    return `<section class="alt-focus${home ? ' alt-focus--art' : ''}" data-next data-advice="${esc(c.key)}" aria-labelledby="${where}Now">
        <p class="alt-eyebrow">${[after ? 'After your exams' : home ? 'Up next' : 'Start with this', time].filter(Boolean).map(esc).join(' · ')}</p>
        <h2 class="alt-subheading" id="${where}Now">${esc(c.title)}</h2>
        <p class="alt-text" data-short>${esc(c.short)}</p>
        ${act('advice', label, { id: c.key, kind: '', attrs: `data-main aria-describedby="${where}Now"` })}
        ${it ? `<p class="alt-meta">${esc(suggested(it, p))}${it.anchorDate ? ` · Before ${esc(day(it.anchorDate))}` : ''}</p>` : ''}
      </section>`;
  }
  // With nothing to do, the panel says why and when to come back. When an answer decides what comes next, it asks.
  function quietHtml(p, where) {
    const q = p.advice.quiet, l = p.life;
    if (q.kind === 'information' && l.questions.length) return askPanel(l.questions[0], QUIET.information, 'information', where);
    return `<section class="alt-focus${where === 'home' ? ' alt-focus--art' : ''}" data-next aria-labelledby="${where}Now" data-quiet="${q.kind}"><p class="alt-eyebrow">This week</p><h2 class="alt-subheading" id="${where}Now">${QUIET[q.kind]}</h2>
        <p class="alt-text">${esc(q.why)}${q.optional ? ` ${esc(q.optional)}` : ''}</p>${l.facts.examsOn ? '' : l.resultsQuestion && q.kind === 'external' ? act('results-now', 'I have my results', { kind: '', attrs: 'data-main' }) : act('go-progress', 'Log result', { kind: '', attrs: 'data-main' })}
        <p class="alt-meta">Check back ${esc(day(q.checkIn))}</p></section>`;
  }
  // Results the student says have come early, or between two times of asking, are asked about straight away.
  const leadOf = p => p.life.questions.find(q => q.leads) ?? (ui.results ? p.life.resultsQuestion : null);
  const resultsLink = p => (p.life.resultsQuestion && !leadOf(p) && (p.advice.now.length || p.advice.quiet.kind !== 'external') ? `<p class="alt-text" data-results-now>Already have your results? ${textLink('results-now', 'Add them')}</p>` : '');
  const topHtml = (p, where) => { const lead = leadOf(p), c = p.advice.now[0]; return lead ? askPanel(lead, lead.over ?? 'A date has passed', lead.over ? 'results' : 'passed', where) : c ? nowHtml(c, p, where) : quietHtml(p, where); };

  function renderHome() {
    const panel = $('panel-home');
    if (!panel) return;
    if (!ready()) { panel.innerHTML = `<div class="alt-page alt-home"><h1 class="alt-heading" tabindex="-1">Your journey</h1><section class="alt-focus"><h2 class="alt-subheading">Which year are you in?</h2><p class="alt-text">Your plan is built around it.</p>${act('year', 'Choose year', { kind: '', attrs: 'data-main' })}</section></div>`; return; }
    refresh();
    const p = position(), a = p.advice, l = p.life, now = a.now, review = AltioraState.getReview();
    _topKey = now[0]?.key ?? '';
    const urgent = Time.urgent(p.entries, p.today).filter(e => !(e.deadline.kind === 'results' && leadOf(p)?.over) && !(e.deadline.kind.startsWith('test') && Object.values(l.tests).some(x => x.ask && (x.unsure || ['ask', 'check'].includes(x.stage)) && e.deadline.title.startsWith(x.test))));   // the panel already says so
    const started = p.items.length ? p.items.map(i => i.addedOn).sort()[0] : '';
    const due = AltioraCheckIn.due({ lastOn: review.lastOn, nextOn: review.nextOn, startedOn: started, today: p.today });
    const lateCount = p.items.filter(i => Time.isOpen(i) && i.dueDate < p.today && !i.outcome).length;
    // What follows it: a line each, with its own button.
    const row = (c, i) => {
      const { it, label, time } = stepOf(c, p);
      return `<li class="alt-row" data-advice="${esc(c.key)}"><div><h3 class="alt-row__title" id="next-${i}">${esc(c.title)}</h3><p class="alt-meta">${[time, suggested(it, p), (it?.anchorDate ?? '') >= p.today ? `Before ${day(it.anchorDate)}` : ''].filter(Boolean).map(esc).join(' · ')}</p></div>${act('advice', label, { id: c.key, attrs: `aria-describedby="next-${i}"` })}</li>`;
    };

    const needDate = p.profile.visitReason === 'deadline' && !p.deadlines?.records.some(d => !d.done && d.date >= p.today);
    const dates = [...urgent, ...p.entries.filter(e => e.kind === 'fixed' && e.status === 'open' && (e.endDate ?? e.date) >= p.today && !urgent.includes(e)).slice(0, 2)];
    const away = awayHtml(p), notes = [now.length ? cameHtml(a.came) : '', away || sinceHtml(p, lateCount)].join('');
    const checkIn = due.due || lateCount >= AltioraCheckIn.RULES.restartLate, lead = leadOf(p), asks = lead ? l.questions.filter(q => q !== lead) : now.length || a.quiet.kind !== 'information' ? l.questions : l.questions.slice(1);
    const rows = [...(lead ? now : now.slice(1)).map(row), checkIn ? `<li class="alt-row" data-checkin><div><h3 class="alt-row__title">Check in on your week</h3><p class="alt-meta">2 min</p></div>${act('go-checkin', 'Check in')}</li>` : ''].join('');

    panel.innerHTML = `
    <div class="home week alt-page alt-home">
      <header class="alt-home__top">${entryLine(p)}<h1 class="alt-heading" tabindex="-1">${away ? 'Welcome back' : 'Your journey'}</h1></header>
      ${urgent.length ? `<div class="alt-alert" data-urgent>${urgent.slice(0, 2).map(e => `<p><strong>${esc(day(e.endDate ?? e.date))}${e.deadline.time ? `, ${esc(e.deadline.time)}` : ''}:</strong> ${esc(e.deadline.title)}</p>`).join('')}${urgent.length > 2 ? `<p>${urgent.length - 2} more under Dates</p>` : ''}</div>` : ''}
      ${topHtml(p, 'home')}
      ${notes ? `<div class="alt-notes">${notes}</div>` : ''}
      ${needDate ? ownDateForm('home', p, 'Add your deadline', 'Your plan will work back from it.') : ''}
      ${resultsLink(p)}${questionsHtml(asks, !!lead)}
      <section aria-labelledby="homeAlso"><div class="alt-section"><h2 class="alt-subheading" id="homeAlso">Coming up</h2>${textLink('go-plan', 'Full plan')}</div>
        ${rows ? `<ul class="alt-rows">${rows}</ul>` : `<p class="alt-text">Nothing else for now.</p>`}
        <div class="alt-meta" data-where>${adviceLabelHtml(BASIS)}</div></section>
      ${waitingHtml(a.waiting, p)}
      ${dates.length ? `<section aria-labelledby="homeDates"><h2 class="alt-subheading" id="homeDates">Dates</h2><ul class="alt-rows">${dates.map(e => homeDate(e, p)).join('')}</ul></section>` : ''}
      ${standingHtml(p)}
      <div class="alt-folds">${a.waits.length ? more('What can wait', `<ul class="alt-list">${a.waits.map(w => `<li><strong>${esc(w.title)}.</strong> ${esc(w.why)}</li>`).join('')}</ul>`, 'data-waits') : ''}
      ${more('Area by area', `<p data-summary>${esc(a.summary)}</p>${streamsHtml(p)}${areasHtml(a.areas)}`, 'data-areas')}</div>
      <p class="alt-meta" data-home-privacy data-privacy-note>Saved on this device only. ${UI.sourceLinkHtml({ url: 'privacy.html#never-sent', label: 'Your data' })}</p>
    </div>`;
  }
  const areasHtml = list => `<dl class="home-card__dl">${list.map(x => `<div><dt>${esc(x.label)}</dt><dd>${[
    x.strength ? `Going well: ${x.strength}` : '', x.concern ? `Watch: ${x.concern}` : '', x.missing ? `Not known yet: ${x.missing}` : '', x.next ? `Next: ${x.next}.` : '', x.done ? `${plural(x.done, 'step')} finished.` : '',
  ].filter(Boolean).map(esc).join('<br>') || 'Nothing to do here now.'}</dd></div>`).join('')}</dl>`;

  /* ─── Dates the student adds ─── */
  function ownDateForm(where, p, title, sub) {
    const id = k => `gd-${where}-${k}`;
    return `<form class="achv__form home-card" data-g-form="date" data-where="${where}">
      <h2 class="home-card__title">${esc(title)}</h2><p>${esc(sub)}</p>
      <label class="achv__label" for="${id('title')}">What is it?<input id="${id('title')}" name="title" class="achv__input" maxlength="${AltioraState.DEADLINE_TITLE_MAX}" required></label>
      <div class="achv__form-row">
        <label class="achv__label" for="${id('date')}">Date<input id="${id('date')}" name="date" type="date" class="achv__input" required></label>
        <label class="achv__label" for="${id('owner')}">Who set it?<div class="select-wrap"><select id="${id('owner')}" name="owner" class="achv__select">
          <option value="school">My school</option><option value="university">A university or application site</option><option value="me">Me</option></select></div></label>
        ${p.targets.length ? `<label class="achv__label" for="${id('course')}">Course <span class="achv__opt">(optional)</span><div class="select-wrap"><select id="${id('course')}" name="course" class="achv__select">${profileOptions(p.targets.map(t => ({ id: t.id, label: t.name })), '', 'All, or none in particular')}</select></div></label>` : ''}
      </div>
      <p class="achv__error hidden" role="alert"></p>
      <div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Add this date</button></div></form>`;
  }

  /* ─── My plan ─── */
  const ui = { results: false, view: 'week', more: false, group: 'all', cal: false, month: '', pick: '' };
  // The views most weeks need. The others, and the filter, are one tap away.
  const MAIN_VIEWS = ['week', 'quarter', 'all'];
  const VIEW_LABELS = [['week', 'This week'], ['month', '30 days'], ['quarter', '90 days'], ['year', 'This school year'], ['next', 'Next school year'], ['all', 'Full journey']];
  const GROUPS = [['all', 'Everything'], ['applications', 'Applications'], ['tests', 'Tests'], ['academics', 'Academics'], ['projects', 'Projects']];
  const areaLabel = id => Counsel.AREAS.find(a => a.id === id)?.label ?? '';

  const upper = t => t.charAt(0).toUpperCase() + t.slice(1);
  // When a step is for: a day the student or a deadline set, or the words a person would use. The exact day is inside the step.
  const whenLine = (it, p) => (it.outcome ? `${Out.label(it)}. Comes back ${day(it.dueDate)}` : it.pinned ? `You chose ${day(it.dueDate)}` : `Suggested ${when(it, p.today)}`);
  // `then`: the steps that follow this one towards the same thing, kept in the same row.
  function taskRow(e, p, then = []) {
    const it = e.item, note = t => `<p class="alt-meta">${t}</p>`;
    return `<li class="alt-row alt-task" data-task-row="${esc(it.id)}">
      ${it.done ? '' : `<button type="button" class="alt-tick" data-g="done" data-id="${esc(it.id)}" aria-label="Done: ${esc(it.text)}"></button>`}
      <div><button type="button" class="alt-row__title alt-open week-open" data-g="task" data-id="${esc(it.id)}">${esc(it.text)}</button>
      <p class="alt-meta">${it.done ? `Finished ${esc(fmt(it.doneOn || it.dueDate))}${Out.label(it) ? `. ${esc(Out.label(it))}` : ''}` : [mins(e.minutes), e.late ? '' : whenLine(it, p)].filter(Boolean).map(esc).join(' · ')}</p>
      ${e.late ? note(`<span data-late>${plural(Time.daysBetween(it.dueDate, p.today), 'day')} late. Do it, move it or drop it.</span>`) : ''}
      ${it.type === 'suggested' && it.priorityTitle ? note(esc(it.priorityTitle)) : ''}
      ${it.anchorDate && !it.done ? note(`Planned back from ${esc(fmt(it.anchorDate))}${it.params?.missed ? ', later than usual' : ''}`) : ''}
      ${then.length ? `<details class="alt-more alt-more--small" data-then><summary>Then ${plural(then.length, 'more step')}, ${mins(then.reduce((n, x) => n + x.minutes, 0))}</summary><ul class="alt-rows">${then.map(x => taskRow(x, p)).join('')}</ul></details>` : ''}</div>
      ${it.done ? '' : textLink('move', 'Change', it.id, `Change: ${it.text}`)}
      <div class="alt-slot alt-inner hidden" data-move-slot="${esc(it.id)}"></div></li>`;
  }
  /* The sittings a student could choose for the SAT or ACT, with where each
   * date comes from. Empty for a test that has one window a year. */
  function sittingsHtml(test, open = false) {
    const src = AltioraTestSittings.SOURCES[test];
    if (!src || !ready()) return '';
    const p = position(), plan = (p.profile.testPlans ?? []).find(x => x.test === test), T = Life.testTiming({ test, entryYear: p.entryYear, today: p.today, sittings: AltioraTestSittings, plan, blocks: p.profile.availability?.blocks ?? [] });
    if (!T || plan?.status === 'taken') return '';
    const range = r => (r.endDate ? `${Number(r.date.slice(8))} to ${fmt(r.endDate)}` : fmt(r.date));
    const on = r => !!plan?.targetDate && r.date <= plan.targetDate && plan.targetDate <= (r.endDate ?? r.date);
    return `<details class="week-month" data-sittings="${esc(test)}"${open ? ' open' : ''}><summary>${esc(test)} dates you could choose</summary>
      ${T.sittings.length ? `<ul class="home-list-plain">${T.sittings.map(r => `<li class="achv-card" data-sitting="${esc(r.id)}"><div><p class="applying-task__label">${esc(range(r))}</p>
        <p class="achv-card__meta">${r.status === 'published' ? `Official date · Register by ${esc(fmt(r.register < p.today ? r.late : r.register))}${r.register < p.today ? ' (late, costs extra)' : ''}` : `Expected, not official · ${esc(src.maker)} calls it “${esc(src.expected)}”`}${T.sitting?.id === r.id && !T.own ? ' · Altiora’s suggestion' : ''}</p></div>
        <div class="achv-card__actions">${on(r) ? '<span class="reqs__date">Your date</span>' : `<button type="button" class="achv-card__btn" data-g="sit-on" data-id="${esc(test)}|${esc(r.date)}" aria-label="Plan for the ${esc(test)} on ${esc(range(r))}">Plan for this</button>`}</div></li>`).join('')}</ul>` : `<p class="card-uni-note">${T.sitEnd < p.today ? 'No date is left whose score would arrive before applications usually close.' : 'No dates are published this far ahead.'}</p>`}
      <p class="card-uni-note">${esc(src.where)} Not every centre runs every date.</p>
      <p class="reqs__meta">${UI.lastCheckedHtml(src.lastVerified)}<span class="reqs__sources">${UI.sourceLinkHtml(src)}</span></p></details>`;
  }
  // What a step is for: something a date depends on, or a choice.
  const needs = s => (s.major ? '' : s.core ? ' · Needed' : ' · Helpful, your choice');
  // Something that comes later: the window it falls in, and whose it is. Suggestions can be put in the plan early, or left out.
  function stepRow(e) {
    const s = e.step, id = esc(s.id), dates = s.params.open === 'time';
    return `<li class="alt-row" data-step-row="${id}" data-date-type="${e.dateType}" data-source-type="${e.dateType === 'official' ? 'official' : 'student'}"><div><strong class="alt-row__title">${esc(e.title)}</strong>
      <p class="alt-meta">${esc(upper(s.when))}${s.minutes && !s.major ? ` · ${mins(s.minutes)}` : ''} · ${SURE[e.dateType]}${needs(s)}</p>
      ${s.late ? '<p class="alt-meta">The usual time for this has gone, so there’s less time for it.</p>' : ''}${e.note ? `<p class="alt-meta">${esc(e.note)}</p>` : ''}${s.source ? `<p class="reqs__meta">${UI.lastCheckedHtml(s.checked)}<span class="reqs__sources">${UI.sourceLinkHtml(s.source, { short: true })}</span></p>` : ''}</div>
      ${s.major ? '' : `<span class="alt-row__acts">${dates ? textLink('open-time', 'Add dates', '', `Add dates: ${e.title}`) : textLink('step-add', 'Add', s.id, `Add to my plan: ${e.title}`)}${textLink('step-drop', 'Skip', s.id, `Skip: ${e.title}`)}</span>`}</li>`;
  }
  function checkRow(e, p) {
    const d = e.deadline, source = UI.sourceLinkHtml(e.source, { short: true });
    if (!source) return '';
    const planned = p.items.some(i => i.key === `recheck:${d.id}`), again = checkStep(p, d.id);
    return `<li class="alt-row" data-source-type="student" data-check-row="${esc(e.id)}"><div><strong class="alt-row__title">${esc(e.title)}</strong>
      <p class="alt-text">Altiora has no confirmed date for your entry year. The ${esc(String(d.forEntryYear))} entry date was ${esc(fmt(d.date))}${d.time ? `, ${esc(d.time)}` : ''}. Don’t plan on it repeating.</p>
      ${e.targets.length ? `<p class="alt-meta">For: ${esc(e.targets.map(t => t.name).join('; '))}</p>` : ''}${planned ? '<p class="alt-meta">Reminder in your plan</p>' : again ? `<p class="alt-meta">Look again ${esc(again.when)}</p>` : ''}
      <p class="reqs__meta">${UI.lastCheckedHtml(e.lastChecked)}<span class="reqs__sources">${source}</span></p></div>
      ${planned ? '' : textLink('recheck', 'Remind me', d.id, `Remind me: ${e.title}`)}</li>`;
  }
  // The step that looks for this date again, when the roadmap has one.
  const checkStep = (p, id) => p.advice.roadmap.steps.find(s => s.keys.includes(`recheck:${id}`)) ?? null;
  const entryRow = (e, p, then) => (e.kind === 'task' ? taskRow(e, p, then) : e.kind === 'fixed' ? dateRow(e, p) : e.kind === 'step' ? stepRow(e) : checkRow(e, p));
  const rows = (list, p, then = new Map()) => `<ul class="alt-rows">${list.map(e => entryRow(e, p, then.get(e.id))).join('')}</ul>`;
  // Steps towards the same thing share a row: the first one, then the rest. Steps tied to a date, or placed by the student, keep their own.
  function together(list) {
    const lead = new Map(), then = new Map(), out = [];
    for (const e of list) {
      const k = e.kind === 'task' && e.status === 'open' && !e.late && !e.item.pinned && !e.item.anchorDate && !e.item.outcome ? e.item.priorityKey : '';
      if (k && lead.has(k)) { const id = lead.get(k); then.set(id, [...(then.get(id) ?? []), e]); continue; }
      if (k) lead.set(k, e.id);
      out.push(e);
    }
    return { list: out, then };
  }
  const placeOf = e => e.step?.place ?? e.date;
  const inOrder = v => { const at = new Map(position().entries.map((e, i) => [e.id, i])); return [...v.dated, ...v.steps].sort((a, b) => at.get(a.id) - at.get(b.id)); };

  // What the heading says a view covers. Only the week view is about this week.
  function rangeLabel(p, v) {
    if (ui.view === 'week') return weekLabel(p.today);
    if (ui.view === 'all') return p.entryYear ? `Now to starting university in ${p.entryYear}` : 'From now on';
    if (ui.view === 'year') return `Now to ${monthOf(v.to)}`;
    return ui.view === 'next' ? `${monthOf(v.from)} to ${monthOf(v.to)}` : `${fmt(v.from)} to ${fmt(v.to)}`;
  }

  /* A stretch of time on the line: its name, then what matters in it. Closed, it still says which dates and milestones
   * fall there, when, and whose each date is, so the way ahead can be read without opening anything. */
  const KIND = { official: 'Official date', typical: 'Expected', suggested: 'Suggested', student: 'Your date' };
  const ownerOf = d => (d.sourceType !== 'student' ? KIND.official : { school: 'School date', university: 'University date' }[d.owner] ?? KIND.student);
  function stopHtml(p, t, then, { now = false, open = false } = {}) {
    const big = t.entries.filter(e => e.kind === 'fixed' || e.step?.major), rest = t.entries.filter(e => !big.includes(e)), needed = rest.filter(e => e.step?.core).length;
    const line = e => (e.kind === 'fixed' ? [e.deadline.title, span(e.deadline), ownerOf(e.deadline)] : [e.title, upper(e.step.when), KIND[e.dateType]]);
    const glance = big.length ? big.map(e => { const [title, at, kind] = line(e); return `<li><strong>${esc(title)}</strong> <span class="alt-meta">${esc(at)} · ${kind}</span></li>`; }).join('') : rest.slice(0, 2).map(e => `<li>${esc(e.title)}</li>`).join('');
    const left = big.length ? rest.length : rest.length - 2;
    return `<li class="alt-stop${now ? ' alt-stop--now' : ''}" data-period="${esc(t.id)}">${now ? `<p class="alt-eyebrow">Now${t.phase ? ` · ${esc(t.phase)}` : ''}</p>` : ''}
      <details class="alt-more"${open ? ' open' : ''}><summary><span><span class="alt-stop__name" role="heading" aria-level="2">${esc(t.name)}</span>${t.span ? ` <span class="alt-meta">${esc(t.span)}</span>` : ''}</span></summary>${rows(t.entries, p, then)}</details>
      <ul class="alt-glance" data-glance>${glance}${left > 0 ? `<li class="alt-meta">${big.length ? '' : 'and '}${plural(left, big.length ? 'step' : 'more step')}${big.length && needed ? `, ${needed} needed` : ''}</li>` : ''}</ul></li>`;
  }
  const months = (a, b) => (monthOf(a) === monthOf(b) ? monthOf(a) : `${a.slice(0, 4) === b.slice(0, 4) ? monthOf(a).split(' ')[0] : monthOf(a)} to ${monthOf(b)}`);
  // The whole way there, a school term at a time.
  function journeyHtml(p, v) {
    const { list, then } = together(inOrder(v)), finals = p.life.finals, start = ACADEMIC_YEAR_START_MONTH[p.profile.qualificationSystem] ?? 9;
    const last = finals && !p.life.facts.examsDone ? finals.to : '', terms = new Map();
    for (const e of list) {
      const at = placeOf(e), t = last && at > last ? { id: 'after', label: 'after your final exams', from: Time.addDays(last, 1), to: '' } : p.life.facts.examsDone ? { id: 'after', label: 'before you start', from: p.today, to: '' } : Life.termOf(at, start, p.profile.qualificationSystem);
      if (!terms.has(t.id)) terms.set(t.id, { ...t, entries: [] });
      terms.get(t.id).entries.push(e);
    }
    if (!terms.size) return '<p class="alt-text"><button type="button" class="alt-link alt-link--tap" data-open-profile="entry">Choose when you’d start</button> to see the way there.</p>';
    return `<ol class="alt-line">${[...terms.values()].map(t => {
      const end = t.to || t.entries.map(e => e.step?.to ?? e.endDate ?? e.date).sort().pop(), now = t.from <= p.today;
      return stopHtml(p, { ...t, name: upper(t.label), span: months(now ? p.today : t.from, end), phase: p.life.phase.label }, then, { now });
    }).join('')}</ol>`;
  }
  // The shorter views, a month at a time. The first is open.
  function monthsHtml(p, v) {
    const by = new Map(), { list, then } = together(inOrder(v));
    for (const e of list) by.set(placeOf(e).slice(0, 7), [...(by.get(placeOf(e).slice(0, 7)) ?? []), e]);
    if (!by.size) return '<p class="alt-text">Nothing in this time yet.</p>';
    return `<ol class="alt-line">${[...by].map(([m, entries], i) => stopHtml(p, { id: m, name: monthOf(`${m}-01`), span: '', entries }, then, { now: m === p.today.slice(0, 7), open: !i })).join('')}</ol>`;
  }

  // A date the plan may not be ready for: how long there is, what is left, and the first thing to do.
  function risksHtml(p, week, shown) {
    const all = p.advice.roadmap.risks, near = r => week || (r.unconfirmed && r.left <= SOON);
    return riskList(p, all.filter(near), true, shown) + riskList(p, all.filter(r => !near(r)), false, shown);
  }
  const SOON = 30;   // days: nearer than this, a date nobody has confirmed is never folded away
  function riskList(p, list, week, shown) {
    if (!list.length) return '';
    const name = list.length === 1 ? 'A date that needs attention' : 'Dates that need attention', body = `<ul class="alt-rows">${list.map(r => {
      const first = p.items.find(i => Time.isOpen(i) && i.anchorId === r.id && i.text === r.steps[0]), moves = (r.options ?? []).filter(o => o.move);
      return `<li class="alt-row" data-risk="${esc(r.id)}"><div><h3 class="alt-row__title">${esc(r.title)}, ${esc(Counsel.inDays(r.left))}</h3><p class="alt-text">${esc(r.why)}${r.steps.length ? ` Still to do: ${esc(r.steps.map(x => `${x.charAt(0).toLowerCase()}${x.slice(1)}`.replace(/\bmy\b/g, 'your')).join('; '))}. That’s about ${mins(r.minutes)}, and you have about ${r.time ? mins(Math.max(30, Math.round(r.time / 30) * 30)) : 'no time'} before then.` : ''}</p>
        ${r.options ? more('What you could do', `<ul class="alt-points">${r.options.map(o => `<li>${esc(o.text)}</li>`).join('')}</ul>${moves.length ? `<div class="alt-answers">${moves.map(o => act('sit-on', o.label, { id: `${r.test}|${o.move}` })).join('')}</div>` : ''}`) : ''}
        ${first && first.id !== shown ? `<div class="alt-answers">${act('task', Counsel.labelFor(first), { id: first.id, label: `${Counsel.labelFor(first)}: ${first.text}` })}</div>` : ''}</div></li>`;
    }).join('')}</ul>`;
    // In full for this week, and in any view when it is close and not confirmed. Otherwise it folds to one line.
    return week ? `<section aria-labelledby="planRisks" data-risks><h2 class="alt-subheading" id="planRisks">${name}</h2>${body}</section>` : `<div class="alt-folds">${more(list.length === 1 ? name : `${name} (${list.length})`, body, 'data-risks')}</div>`;
  }

  function pendingHtml() {
    if (!_pending) return '';
    const why = [...new Set(_pending.moved.map(m => m.reason))].map(k => ({ date: 'A date you’re working towards has changed. If you downloaded a calendar file, download it again.', off: 'You added weeks you can’t work, and some steps were in them. Dates set by a school or university don’t move.', after: '' })[k] ?? '').filter(Boolean);
    return `<section class="alt-alert alt-alert--ask" aria-labelledby="planPending" data-pending><h2 class="alt-row__title" id="planPending">Suggested changes to your plan</h2>
      ${why.map(t => `<p class="alt-text">${t}</p>`).join('')}
      <ul class="alt-points">${_pending.moved.map(m => `<li>Move “${esc(m.text)}” from ${esc(day(m.from))} to ${esc(day(m.dueDate))}</li>`).join('')}${_pending.removed.length ? `<li>Pause ${plural(_pending.removed.length, 'step')} you may not need now</li>` : ''}</ul>
      ${_pending.removed.length ? more('See what would be paused', `<ul class="alt-points">${_pending.removed.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul><p class="alt-meta">You can bring any of them back.</p>`) : ''}
      <div class="alt-answers">${act('pending-yes', 'Make changes')}${act('pending-no', 'Keep my plan')}</div></section>`;
  }

  // The week's work against the time there is: one line, above everything it describes.
  function loadHtml(p) {
    const l = p.load, ex = p.advice.exams;
    if (!l.planned && !l.available && ex && ex.from <= p.today) return `<p class="alt-meta" data-load><span><strong>Exams first.</strong> Nothing planned until ${esc(day(ex.to).replace(/^\w+ /, ''))}.</span></p>`;
    if (!l.planned) return '';
    return `<p class="alt-meta" data-load><span><strong>${mins(l.planned)}</strong> of ${l.available ? `${l.assumed ? 'about ' : ''}${mins(l.available).replace(/ hours?$/, ' h')} planned` : 'no time'}</span> ${textLink('open-time', 'Set time')}</p>`;
  }
  // Only when it's too much: what could wait, and one button to move it.
  function overHtml(p) {
    const l = p.load;
    if (!l.over) return '';
    return `<div class="alt-alert alt-alert--ask" data-over><p class="alt-text"><strong>That’s ${mins(l.over)} too much.</strong>${l.defer.length ? ` These could wait: ${esc(l.defer.map(t => t.text).join('; '))}.` : ''}${l.stillOver ? ' What’s left is tied to a fixed date. Tell the teacher or adviser it’s for, before the date.' : ''}</p>
        ${l.defer.length ? `<div class="alt-answers">${act('defer', 'Move to next week', { label: `Move to next week: ${l.defer.map(t => t.text).join('; ')}` })}</div>` : ''}</div>`;
  }

  function calendarHtml(p, list) {
    const m = ui.month || p.today.slice(0, 7), first = `${m}-01`;
    const start = Time.addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
    const by = new Map();
    for (const e of list) if (e.date) by.set(e.date, [...(by.get(e.date) ?? []), e]);
    let body = '';
    for (let w = 0; w < 6; w++) {
      const days = Array.from({ length: 7 }, (_, i) => Time.addDays(start, w * 7 + i));
      if (w && days[0].slice(0, 7) !== m) break;
      body += `<tr>${days.map(d => {
        const on = by.get(d) ?? [], n = Number(d.slice(8));
        if (d.slice(0, 7) !== m) return '<td></td>';
        const fixed = on.filter(e => e.kind === 'fixed').length, tasks = on.length - fixed;
        const name = `${day(d)}${on.length ? `: ${[fixed ? plural(fixed, 'date') : '', tasks ? plural(tasks, 'step') : ''].filter(Boolean).join(', ')}` : ''}`;
        return `<td${d === p.today ? ' aria-current="date"' : ''}>${on.length ? `<button type="button" class="week-cal__day" data-g="cal-day" data-id="${d}" aria-label="${esc(name)}" aria-pressed="${ui.pick === d}">${n}<span aria-hidden="true">${fixed ? '◆' : ''}${tasks ? '•' : ''}</span></button>` : `<span class="week-cal__day">${n}</span>`}</td>`;
      }).join('')}</tr>`;
    }
    const picked = ui.pick.slice(0, 7) === m ? by.get(ui.pick) ?? [] : [];
    return `<div class="week-cal"><div class="week-cal__head">${textLink('cal-prev', 'Earlier', '', 'Earlier month')}<h2 class="alt-row__title" aria-live="polite">${esc(monthOf(first))}</h2>${textLink('cal-next', 'Later', '', 'Later month')}</div>
      <table><thead><tr>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
      <p class="alt-meta">◆ a date someone else set · • a step in your plan. Choose a day to see it.</p>
      ${picked.length ? `<h3 class="alt-row__title">${esc(day(ui.pick))}</h3>${rows(picked, p)}` : ''}</div>`;
  }

  function availabilityHtml(p, where) {
    const a = p.profile.availability ?? { minutes: null, blocks: [] }, id = k => `ga-${where}-${k}`;
    return `<div class="achv__form" data-availability>
      <label class="achv__label" for="${id('min')}">Time for this each week<div class="select-wrap"><select id="${id('min')}" class="achv__select" data-g-change="minutes">${minutesOptions(a.minutes, 'Not sure: Altiora plans about 2 hours')}</select></div></label>
      ${a.blocks.length ? `<ul class="home-list-plain">${a.blocks.map(b => `<li class="achv-card"><div><p class="applying-task__label">${esc(b.title || BLOCKS.find(x => x.id === b.kind)?.label)}</p><p class="achv-card__meta">${esc(fmt(b.from))} to ${esc(fmt(b.to))}</p></div><div class="achv-card__actions"><button type="button" class="achv-card__btn" data-g="block-remove" data-id="${esc(b.id)}" aria-label="Remove ${esc(b.title || b.kind)}">Remove</button></div></li>`).join('')}</ul>` : ''}
      <form data-g-form="block" class="achv__form-row">
        <label class="achv__label" for="${id('kind')}">Weeks you can’t work<div class="select-wrap"><select id="${id('kind')}" name="kind" class="achv__select">${profileOptions(BLOCKS, 'exams')}</select></div></label>
        <label class="achv__label" for="${id('from')}">From<input id="${id('from')}" name="from" type="date" class="achv__input" required></label>
        <label class="achv__label" for="${id('to')}">To<input id="${id('to')}" name="to" type="date" class="achv__input" required></label>
        <p class="achv__error hidden" role="alert"></p>
        <div class="achv__form-actions"><button type="submit" class="fo-btn">Add these weeks</button></div></form></div>`;
  }

  function exportHtml(p) {
    const fixed = p.entries.filter(e => e.kind === 'fixed' && e.status === 'open' && (e.endDate ?? e.date) >= p.today), tasks = p.entries.filter(e => e.kind === 'task' && e.status === 'open' && e.date >= p.today);
    const next = AltioraState.getReview().nextOn;
    if (!fixed.length && !tasks.length && !next) return '<p class="card-uni-note">Nothing with a date yet.</p>';
    const box = (id, on, label, note) => `<label class="applying-task"><input type="checkbox" class="applying-task__box" data-cal-pick="${esc(id)}"${on ? ' checked' : ''}><span class="applying-task__body"><span class="applying-task__label">${esc(label)}</span><span class="applying-task__detail">${esc(note)}</span></span></label>`;
    return `<fieldset class="week-pick"><legend class="applying-task-group__label">Choose what goes in the file</legend>
      ${fixed.map(e => box(e.id, true, e.title, `${fmt(e.date)} · ${e.deadline.sourceType === 'official' ? `official date, checked ${fmt(e.lastChecked)}` : 'added by you'}`)).join('')}
      ${next ? box('checkin', false, 'My next check-in', fmt(next)) : ''}
      ${tasks.length ? box('tasks', false, `Suggested steps (${tasks.length})`, 'Their titles start with “Suggested”, so they never look like deadlines') : ''}</fieldset>
      <div class="home-next__actions"><button type="button" class="home-next__btn" data-g="cal-export" data-cal-add>Download calendar file (.ics)</button></div>
      <p class="card-uni-note">The file is a copy of today’s plan, not a live subscription. Altiora can’t change your calendar, and it can’t remind you while you’re away from the website. If something changes, download it again: most calendars update the same events, and some add a second copy you’ll need to delete. Expected windows are never in it.</p>
      ${fixed.length ? fold('Google Calendar links', `<p class="card-uni-note">Opening a link sends that event’s title, date and details to Google.</p><span class="applying-task__links">${AltioraDeadlines.calendarEvents(fixed.map(e => e.deadline)).map(e => `<a class="applying-task__link" href="${esc(AltioraCalendar.googleCalendarUrl(e))}" target="_blank" rel="noopener noreferrer">${esc(e.summary)} →</a>`).join('')}</span>`, 'data-google') : ''}`;
  }

  const tab = (g, id, text, on) => `<button type="button" class="alt-seg" data-g="${g}"${id ? ` data-id="${id}"` : ''} aria-pressed="${on}">${text}</button>`;
  const viewBtn = ([id, l]) => tab('view', id, l, ui.view === id && !ui.cal);
  function renderPlan() {
    const panel = $('panel-timeline');
    if (!panel) return;
    if (!ready()) { panel.innerHTML = `<div class="alt-page alt-wide"><h1 class="alt-heading" tabindex="-1">My plan</h1><section class="alt-focus alt-gap--small"><h2 class="alt-subheading">Which year are you in?</h2><p class="alt-text">Your plan is built around it.</p>${act('year', 'Choose year', { kind: '', attrs: 'data-main' })}</section></div>`; return; }
    refresh();
    const p = position(), v = Time.view(p.entries, ui.view, p.today, ui.group, ACADEMIC_YEAR_START_MONTH[p.profile.qualificationSystem] ?? 9), review = AltioraState.getReview();
    const off = p.items.filter(i => !i.done && ['dismissed', 'paused', 'missed'].includes(i.status)), week = ui.view === 'week' && !ui.cal, extra = ui.more || !MAIN_VIEWS.includes(ui.view) || ui.cal || ui.group !== 'all';
    const under = ui.view === 'all' ? [] : v.steps.filter(e => e.step.from <= p.today), coming = { ...v, steps: v.steps.filter(e => !under.includes(e)) };
    // The panel at the top of the week is Home's first step, so the list below it leaves that one out.
    const shown = week && !leadOf(p) && p.advice.now[0] ? stepFor(p.advice.now[0], p.items)?.id ?? '' : '', others = l => l.filter(e => !shown || e.item?.id !== shown);
    const late = others(v.late), list = week ? others(inOrder(coming)).filter(e => !(p.life.facts.examsOn && e.step)) : [];   // in exam weeks, later steps aren't offered
    // Last year's date is close, and there is none for this year: that can't sit in a fold. Once every course it was for is settled, it can.
    const settled = e => (e.group === 'tests' ? (p.profile.testPlans ?? []).some(t => t.status === 'taken' && e.title.startsWith(t.test)) : e.targets.length > 0 && e.targets.every(t => p.life.facts.sent.some(s => s.id === t.id)));
    const soon = v.checks.filter(e => e.soon && !settled(e)), rest = v.checks.filter(e => !soon.includes(e));
    const agenda = ui.cal ? `<div class="alt-inner">${calendarHtml(p, p.entries.filter(e => (ui.group === 'all' || e.group === ui.group) && e.status === 'open' && e.kind !== 'step'))}</div>`
      : ui.view === 'all' ? journeyHtml(p, v)
      : week ? `<div class="alt-section"><h2 class="alt-subheading">${shown ? 'Also coming up' : 'Coming up'}</h2><p class="alt-meta" data-range>${esc(rangeLabel(p, v))}</p></div>${list.length ? rows(list, p) : `<p class="alt-text">Nothing${shown ? ' else' : ''} planned. That’s fine.</p>`}`
      : monthsHtml(p, coming);
    panel.innerHTML = `
    <div class="alt-page alt-wide alt-plan">
      <header class="alt-section"><h1 class="alt-heading" tabindex="-1">My plan</h1><button type="button" class="alt-link alt-link--tap" data-g="more-views" aria-expanded="${extra}" aria-controls="planMore">More views</button></header>
      <div class="alt-segs" role="group" aria-label="How far ahead">${VIEW_LABELS.filter(([id]) => MAIN_VIEWS.includes(id)).map(viewBtn).join('')}</div>
      <div id="planMore" class="alt-plan__more${extra ? '' : ' hidden'}" data-more-views>
        <div class="alt-segs alt-segs--wrap" role="group" aria-label="Other views">${VIEW_LABELS.filter(([id]) => !MAIN_VIEWS.includes(id)).map(viewBtn).join('')}${tab('cal', '', 'Calendar', ui.cal)}</div>
        <label class="alt-pick alt-plan__filter" for="planGroup">Show<span class="alt-pick__box"><select id="planGroup" class="alt-field" data-g-change="group">${profileOptions(GROUPS.map(([id, label]) => ({ id, label })), ui.group)}</select></span></label></div>
      ${week ? `${loadHtml(p)}${topHtml(p, 'plan')}${resultsLink(p)}${overHtml(p)}` : ''}
      ${week ? '' : `<p class="alt-meta alt-plan__range" data-range>${esc(ui.cal ? 'Calendar' : rangeLabel(p, v))}</p>`}
      ${pendingHtml()}
      ${ui.cal ? '' : risksHtml(p, week, shown)}
      ${soon.length ? `<section aria-labelledby="planConfirm" data-checks-now><h2 class="alt-subheading" id="planConfirm">Confirm ${soon.length === 1 ? 'this date' : 'these dates'} now</h2>${rows(soon, p)}</section>` : ''}
      ${late.length ? `<section aria-labelledby="planLate" data-late-list><h2 class="alt-subheading" id="planLate">Late</h2>${rows(late, p)}${late.length > 3 ? `<div class="alt-answers">${act('go-checkin', 'Make it smaller')}</div>` : ''}</section>` : ''}
      <section aria-label="${ui.cal ? 'Calendar' : VIEW_LABELS.find(x => x[0] === ui.view)[1]}" data-agenda>${agenda}</section>
      <div class="alt-answers">${act('go-checkin', 'Check in')}${review.undo?.planItems?.length ? act('undo', 'Undo last change', { label: `Undo last change: ${review.undo.label || 'your plan'}` }) : ''}</div>
      <div class="alt-folds alt-gap--small">
      ${under.length && !ui.cal ? more(`Under way now (${under.length})`, rows(under, p), 'data-under-way') : ''}
      ${rest.length ? more(`Dates still to confirm (${rest.length})`, rows(rest, p), 'data-checks') : ''}
      ${more('Add a date or a task', `<div class="alt-inner">${ownDateForm('plan', p, 'Add a date', 'A school date, a university date, or your own.')}
        <form class="achv__form home-card" data-g-form="own"><h2 class="home-card__title">Add a task</h2>
          <label class="achv__label" for="ownText">Task<input id="ownText" name="text" class="achv__input" maxlength="200" required></label>
          <div class="achv__form-row"><label class="achv__label" for="ownDate">Date<input id="ownDate" name="date" type="date" class="achv__input" required></label>
          <label class="achv__label" for="ownMin">Minutes<input id="ownMin" name="minutes" type="number" min="5" max="600" step="5" value="30" class="achv__input"></label>
          <label class="achv__label" for="ownArea">Kind<div class="select-wrap"><select id="ownArea" name="area" class="achv__select">${profileOptions(Counsel.AREAS, 'academics')}</select></div></label></div>
          <p class="achv__error hidden" role="alert"></p><div class="achv__form-actions"><button type="submit" class="fo-btn">Add this task</button></div></form></div>`, 'data-add')}
      ${more('Time you have, and weeks off', `<div class="alt-inner">${availabilityHtml(p, 'plan')}</div>`, 'data-time')}
      ${more('Put dates in my calendar', `<div class="alt-inner">${exportHtml(p)}</div>`, 'data-export')}
      ${more('What the dates mean', `<ul class="alt-points"><li><strong>${SURE.official}</strong>: read on an official page for your entry year. It never moves by itself.</li><li><strong>${SURE.typical}</strong>: the months it usually happens. Plan with it, and check it.</li><li><strong>${SURE.student}</strong>: you added it, or chose the day.</li><li><strong>${SURE.suggested}</strong>: a day or weeks that would work. Move it whenever you like.</li></ul>`, 'data-date-types')}
      ${off.length ? more(`Paused, passed or not relevant (${off.length})`, `<ul class="alt-rows">${off.map(i => `<li class="alt-row"><div><strong class="alt-row__title">${esc(i.text)}</strong><p class="alt-meta">${{ paused: 'Paused', missed: 'Its time passed' }[i.status] ?? 'Marked not relevant'}</p></div>${textLink('back', 'Bring back', i.id, `Bring back: ${i.text}`)}</li>`).join('')}</ul>`, 'data-off') : ''}
      ${v.done.length ? more(`Finished (${v.done.length})`, rows([...v.done].reverse(), p), 'data-finished') : ''}
      ${v.passed.length ? more(`Dates that have passed (${v.passed.length})`, `<p class="alt-text">Altiora never assumes an extension. If you missed one, open its source and ask what’s still possible.</p>${rows(v.passed, p)}`, 'data-passed') : ''}</div>
      <div class="alt-meta" data-where>${adviceLabelHtml(BASIS)}</div>
    </div>`;
  }

  /* ─── Calendar file ─── */
  function downloadIcs(events, now = new Date()) {
    if (!events.length) { showToast('Choose something to export'); return; }
    const ics = AltioraCalendar.buildIcs(events, { now });
    if (AltioraCalendar.openMethod(navigator) === 'data-url') { window.location.href = AltioraCalendar.dataUrl(ics); return; }
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = AltioraCalendar.fileName(localYmd(now));
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function checkInEvent() {
    const on = AltioraState.getReview().nextOn;
    return on ? [{ uid: 'checkin@usealtiora.com', date: on.replace(/-/g, ''), end: Time.addDays(on, 1).replace(/-/g, ''), summary: 'Altiora check-in (2 minutes)', description: 'Open Altiora on the device you planned on.\nhttps://usealtiora.com/app.html?view=checkin' }] : [];
  }
  function exportChosen() {
    const p = position(), picked = new Set([...document.querySelectorAll('[data-cal-pick]:checked')].map(x => x.dataset.calPick));
    downloadIcs([...AltioraDeadlines.calendarEvents(p.entries.filter(e => picked.has(e.id)).map(e => e.deadline)),
      ...(picked.has('tasks') ? Time.taskEvents(p.entries.filter(e => e.kind === 'task' && e.date >= p.today)) : []), ...(picked.has('checkin') ? checkInEvent() : [])]);
  }

  /* ─── Storage that isn't working ─── */
  function storageWarning() {
    const bad = !AltioraState.savingWorks() && !AltioraState.loadProblem(), el = document.querySelector('[data-storage-warning]');
    if (!bad) { el?.remove(); return; }
    if (el) return;
    const b = document.createElement('div');
    b.className = 'maths-warning-banner'; b.setAttribute('role', 'alert'); b.dataset.storageWarning = '';
    b.innerHTML = `<p class="maths-warning-banner__msg"><strong>This browser isn’t saving your plan.</strong> Private windows and full storage can cause this. Save a copy before you close the page.</p>
      <p class="maths-warning-banner__msg mt-8"><button type="button" class="export-csv-btn" data-plan-save>Save my plan to a file</button></p>`;
    document.querySelector('main')?.prepend(b);
  }

  /* ─── The next step, on the page it belongs to ───
   * The same advice Home ranks, narrowed to what this page is for, so every
   * main page opens with one thing to do. Empty when there is nothing. */
  const HERE = { strengths: ['exploration'], progress: ['academics', 'tests', 'projects'], applying: ['applications'] };
  // On Applications the tests that need a decision or a booking count too. Practice belongs on My progress.
  const isHere = (mode, c) => HERE[mode].includes(c.area) || (mode === 'applying' && c.area === 'tests' && /^(test-(book|check|late)|date-check|find-course)$/.test(c.tasks[0]?.type));
  function nextHere(mode) {
    if (!ready()) return null;
    const a = position().advice, mine = c => isHere(mode, c);
    return a.now.find(mine) ?? a.all.find(mine) ?? null;
  }
  function nextHereHtml(mode) {
    const c = nextHere(mode);
    if (!c) return '';
    const it = stepFor(c, AltioraState.getPlanItems()), t = it ?? c.tasks.find(x => !AltioraState.getPlanItems().some(i => i.key === x.key));
    if (!t) return '';
    return `<section class="alt-focus alt-focus--row" data-here="${esc(c.key)}" aria-labelledby="here-${mode}"><div><p class="alt-eyebrow">${['Next step', t.minutes ? mins(t.minutes) : ''].filter(Boolean).join(' · ')}</p>
      <h2 class="alt-subheading" id="here-${mode}">${esc(c.title)}</h2>${mode === 'applying' ? `<p class="alt-text">${esc(c.short)}</p>` : ''}</div>
      ${act('advice', AltioraCounsel.labelFor(t), { id: c.key, kind: 'main' })}</section>`;
  }
  /* Applications opens with one thing: a question whose answer decides the rest, or the next step. */
  const ABOUT = /^(registered|sat|applied):/;
  function topHere() {
    if (!ready()) return null;
    const q = position().life.questions.find(x => x.leads && ABOUT.test(x.id)), c = q ? null : nextHere('applying');
    return q ? { q } : c ? { c, it: stepFor(c, AltioraState.getPlanItems()) ?? c.tasks[0] } : null;
  }
  const topHereHtml = top => (!top ? '' : top.q ? askPanel(top.q, 'Answer this first', 'passed', 'applying') : nextHereHtml('applying'));
  /** Is this checklist line what the panel at the top is already about? */
  function isTop(top, t) {
    if (!top) return false;
    if (top.q) return !!t.question && t.question.id === top.q.id;
    const { it } = top, own = AltioraOutcomes.checklist(t.id, position().entryYear);
    return own?.key ? own.key === it.key || (own.type === 'draft' && it.type === 'review') : !!t.test && t.test === it.params?.test && t.id.startsWith(it.type === 'test-late' ? 'test-late' : it.type === 'test-book' ? 'test-reg' : '-');
  }

  /* ─── Navigation ─── */
  const DEST = { home: ['home'], plan: ['timeline', 'task', 'checkin'], explore: ['strengths', 'plan', 'whatif', 'field-overview'], universities: ['check', 'shortlist', 'compare', 'course'],
    progress: ['progress', 'story'], applications: ['applying', 'interview', 'summary'], profile: ['profile', 'share'] };
  const START = { home: 'home', plan: 'timeline', explore: 'strengths', progress: 'progress', applications: 'applying', profile: 'profile' };
  const destOf = mode => Object.keys(DEST).find(d => DEST[d].includes(mode)) ?? 'home';
  // Applications has no tab of its own. Plan is the one lit while it is open.
  const TAB = { applications: 'plan' };
  let _uni = '';   // the Universities page they were last on, so coming back finds the search as it was
  function go(dest) {
    const back = destOf(state.mode) !== 'universities' && _uni;
    switchMode(dest === 'universities' ? back || (savedCourses().length ? 'shortlist' : 'check') : START[dest] ?? dest);
    window.scrollTo(0, 0);
  }
  // A tool shows once it has something to work with. Until then it is under “More tools”, never gone.
  function relevant(tool) {
    const s = AltioraState.getState(), p = s.profile, last = p.yearsUntilApplication != null && p.yearsUntilApplication <= 1;
    switch (tool) {
      case 'story': return last || AltioraState.getAchievements().length > 0 || (p.projects ?? []).length > 0;
      case 'interview': return last && savedCourses().some(c => AltioraInterviewView.interviews(courseInterview(c.id)));
      case 'summary': return s.shortlist.length > 0;
      default: return true;
    }
  }
  let _more = '';   // the place whose folded tools were opened
  let _shown = '';
  function syncNav(mode) {
    if (destOf(mode) === 'universities' && mode !== 'course') _uni = mode;
    if (_shown && _shown !== mode) closeNote();   // it was about the page you were on
    _shown = mode;
    if (_more && _more !== destOf(mode)) _more = '';
    const dest = destOf(mode);
    document.querySelectorAll('.alt-bar [data-dest]').forEach(b => { if (b.dataset.dest === (TAB[dest] ?? dest)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    let shown = 0, folded = 0;
    document.querySelectorAll('#sectionNav [data-in]').forEach(b => {
      const on = b.dataset.in === dest, later = on && _more !== dest && b.dataset.mode !== mode && !relevant(b.dataset.mode ?? b.dataset.go ?? '');
      b.classList.toggle('hidden', !on || later);
      if (on) shown += 1;
      if (later) folded += 1;
      if (b.dataset.mode === mode) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('moreTools')?.classList.toggle('hidden', !folded);
    $('sectionNav')?.parentElement?.classList.toggle('hidden', shown < 2);
    AltioraGuide.syncStep(mode);
  }

  /* ─── Rendering and events ─── */
  const views = { home: renderHome, timeline: renderPlan };
  function render(mode) { views[mode]?.(); }
  const item = id => AltioraState.getPlanItems().find(i => i.id === id);
  function change(id, partial) { _busy = true; try { return AltioraState.updatePlanItem(id, partial); } finally { _busy = false; } }
  const fail = (form, text) => { const e = form.querySelector('.achv__error'); if (e) { e.textContent = text; e.classList.remove('hidden'); } };

  const acts = {
    'go-plan': () => { closeNote(); go('plan'); }, 'go-roadmap': () => { closeNote(); ui.view = 'all'; go('plan'); }, 'go-area': id => go(id), 'go-checkin': () => { switchMode('checkin'); window.scrollTo(0, 0); }, 'go-progress': () => go('progress'), 'note-close': closeNote,
    year: () => showYearSelect(), advice: id => openAdvice(id), // From My plan and the check-in a step opens on its own page; everywhere else, where its work is done.
    task: id => (['timeline', 'checkin', 'progress'].includes(state.mode) ? AltioraGuide.openTask(id) : AltioraGuide.openStep(id)), undo,
    'pending-yes': () => answerPending(true), 'pending-no': () => answerPending(false),
    view: id => { ui.view = id; ui.cal = false; renderPlan(); document.querySelector(`[data-g="view"][data-id="${id}"]`)?.focus(); },
    'more-views': () => { ui.more = document.getElementById('planMore').classList.contains('hidden'); renderPlan(); document.querySelector('[data-g="more-views"]')?.focus(); },
    cal: () => { ui.cal = !ui.cal; ui.pick = ''; ui.month = ''; renderPlan(); document.querySelector('[data-g="cal"]')?.focus(); },
    'cal-day': id => { ui.pick = id; renderPlan(); document.querySelector(`[data-g="cal-day"][data-id="${id}"]`)?.focus(); },
    'cal-prev': () => shiftMonth(-1), 'cal-next': () => shiftMonth(1), 'cal-export': exportChosen, 'checkin-export': () => downloadIcs(checkInEvent()),
    done: id => AltioraGuide.finish(id),
    answer: (id, b) => {
      const l = position().life, q = [...l.questions, l.resultsQuestion, ...Object.values(l.tests).map(x => x.ask)].find(x => x?.id === id), o = q?.options.find(x => x.value === b.dataset.value);
      if (!o) { render(state.mode); return; }
      ui.results = false;
      const to = applyEffects(o.effects), r = refresh('Your answer is saved.');
      if (to) { switchMode(to); window.scrollTo(0, 0); return; }
      changeNote('Your answer is saved.', r, null);
      if (state.mode === 'applying') { AltioraGuide.answeredHere(id); return; }
      const on = state.mode === 'timeline' ? 'timeline' : 'home';
      render(on);
      const at = document.querySelector(`#panel-${on} :is([data-questions], [data-next][data-question]) h2`) ?? document.querySelector(`#panel-${on} h1`);
      at?.scrollIntoView({ block: 'nearest' });
      at?.focus({ preventScroll: true });
    },
    'results-now': () => {
      ui.results = true;
      if (state.mode !== 'timeline' || ui.view !== 'week' || ui.cal) switchMode('home'); else renderPlan();
      const h = document.querySelector(`#panel-${state.mode} [data-next][data-question] h2`);
      h?.scrollIntoView({ block: 'nearest' }); h?.focus({ preventScroll: true });
    },
    drop: id => { change(id, { status: 'dismissed' }); showToast('Set aside. It’s under “Paused, passed or not relevant”.'); render(state.mode); },
    back: id => { change(id, { status: 'open', pinned: true, outcome: '', dueDate: item(id).dueDate < isoToday() ? isoToday() : item(id).dueDate }); render(state.mode); },
    move: id => {
      const slot = document.querySelector(`[data-move-slot="${CSS.escape(id)}"]`), it = item(id);
      if (!slot || !it) return;
      slot.classList.toggle('hidden');
      slot.innerHTML = `<form data-g-form="move" data-id="${esc(id)}" class="achv__form-row"><label class="achv__label" for="mv-${esc(id)}">New date<input id="mv-${esc(id)}" name="date" type="date" class="achv__input" min="${isoToday()}" value="${esc(it.dueDate < isoToday() ? Time.addDays(isoToday(), 2) : it.dueDate)}" required></label><div class="achv__form-actions"><button type="submit" class="fo-btn">Move it</button>${state.mode === 'task' ? '' : `<button type="button" class="fo-btn" data-g="drop" data-id="${esc(id)}">Not relevant</button>`}</div></form>${it.anchorDate ? `<p class="card-uni-note">Moving this doesn’t move ${esc(fmt(it.anchorDate))}.</p>` : ''}`;
      slot.querySelector('input').focus();
    },
    defer: () => { const l = position().load; l.defer.forEach(t => change(t.id, { dueDate: Time.addDays(isoToday(), 8) })); showToast(`${plural(l.defer.length, 'step')} moved to next week`); renderPlan(); },
    'block-remove': id => { const a = AltioraState.getProfile().availability; AltioraState.setAvailability({ blocks: a.blocks.filter(b => b.id !== id) }); keepOpen('[data-time]'); },
    recheck: id => {
      const e = position().entries.find(x => x.id === `check:${id}`);
      if (!e) return;
      const soon = Time.addDays(isoToday(), 60), at = checkStep(position(), id)?.from ?? soon;
      _busy = true;
      AltioraState.addPlanItems([{ key: `recheck:${id}`, type: 'date-check', area: 'applications', text: `Look for the ${e.title.split(':')[0]} date again`, minutes: 5, addedOn: isoToday(), dueDate: at, origin: 'student', status: 'open', targetIds: e.targets.map(t => t.id), params: { url: e.source?.url ?? '' } }]);
      _busy = false;
      showToast(`Added to your plan for ${fmt(at)}`); renderPlan();
    },
    // A later step, put in the plan now or left out. It becomes a saved step under the same key, so it is never suggested twice.
    'step-add': id => { const s = keepStep(id, {}); if (s) { showToast(`In your plan for ${fmt(s.on)}`); renderPlan(); } },
    'step-drop': id => { if (keepStep(id, { status: 'dismissed' })) { showToast('Set aside. It’s under “Paused, passed or not relevant”.'); renderPlan(); } },
    'open-time': () => keepOpen('[data-time]'),
    // A sitting picked from the list. A booked place is a new booking, so it goes back to planned.
    'sit-on': id => {
      const [test, date] = id.split('|');
      AltioraState.setTestPlan(test, 'planned', date);
      showToast(`Planning for the ${test} on ${fmt(date)}`);
      if (state.mode === 'profile') renderProfilePanel(); else render(state.mode);
    },
  };
  function keepStep(id, more) {
    const s = position().advice.roadmap.steps.find(x => x.id === id);
    if (!s) return null;
    const today = isoToday(), on = s.from > today ? s.from : Time.addDays(today, 2);
    _busy = true;
    try {
      const n = AltioraState.addPlanItems([{ key: s.key, type: s.type, area: s.area, text: s.title, minutes: s.minutes || Time.RULES.guess, addedOn: today, dueDate: on, origin: 'altiora', status: 'open', pinned: true, targetIds: s.targetIds, requirementIds: [], params: s.params, ...more }]);
      return n ? { on } : null;
    } finally { _busy = false; }
  }
  function shiftMonth(n) {
    const [y, m] = (ui.month || isoToday().slice(0, 7)).split('-').map(Number);
    ui.month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
    renderPlan();
    document.querySelector(`[data-g="cal-${n < 0 ? 'prev' : 'next'}"]`)?.focus();
  }
  // An iPhone or iPad opens a select's menu whenever a script focuses it, so a menu just used would open again
  // (docs/redesign.md, "Menus"). There the focus goes to the box around the select: same place, no menu.
  const opensOnFocus = () => CSS.supports('-webkit-touch-callout', 'none');
  function refocus(el, how) {
    if (!el) return;
    const box = el.matches('select') && opensOnFocus() ? el.parentElement : null;
    if (box) box.tabIndex = -1;
    (box ?? el).focus(how);
  }
  function keepOpen(sel) { render(state.mode); const d = document.querySelector(`#panel-${state.mode} ${sel}`); if (d) { d.open = true; refocus(d.querySelector('select, input, button')); } }

  const forms = {
    date: f => {
      const d = Object.fromEntries(new FormData(f));
      if (!AltioraState.addDeadline({ title: d.title, date: d.date, owner: d.owner, courseId: d.course || null })) { fail(f, 'Give it a name and a full date.'); return; }
      render(state.mode);
    },
    // The day final results come out. A new day replaces the one before it, so a delay is one change.
    results: f => {
      const date = f.elements.date.value, l = position().life, old = AltioraState.getState().deadlines.filter(d => AltioraDeadlines.isResultsDay(d.title) && (!l.finals || d.date > l.finals.from)).pop();
      _busy = true;   // the step is finished before the plan is worked out again
      const saved = old ? AltioraState.updateDeadline(old.id, { date, done: false }) : AltioraState.addDeadline({ title: AltioraDeadlines.RESULTS_DAY, date, owner: 'school' });
      _busy = false;
      if (!saved) { fail(f, 'Give a full date.'); return; }
      AltioraGuide.finish(AltioraGuide.taskRoute(), '');
    },
    own: f => {
      const d = Object.fromEntries(new FormData(f)), today = isoToday();
      _busy = true;
      const n = AltioraState.addPlanItems([{ key: `own:${Date.now().toString(36)}`, type: 'own', area: d.area, text: d.text, minutes: Number(d.minutes) || Time.RULES.guess, addedOn: today, dueDate: d.date, origin: 'student', status: 'open', pinned: true, targetIds: [], requirementIds: [] }]);
      _busy = false;
      if (!n) { fail(f, 'Give it some text and a full date.'); return; }
      showToast('Task added'); renderPlan();
    },
    move: f => { if (change(f.dataset.id, { dueDate: f.elements.date.value, pinned: true })) { showToast(`Moved to ${day(f.elements.date.value)}`); render(state.mode); } },
    block: f => {
      const d = Object.fromEntries(new FormData(f));
      if (!d.from || !d.to || d.from > d.to) { fail(f, 'The end date must be on or after the start.'); return; }
      const a = AltioraState.getProfile().availability;
      AltioraState.setAvailability({ blocks: [...a.blocks, { kind: d.kind === 'finals' ? 'exams' : d.kind, title: d.kind === 'finals' ? Life.FINALS : '', from: d.from, to: d.to }] });
      if (f.dataset.where === 'task') AltioraGuide.finish(AltioraGuide.taskRoute(), ''); else keepOpen('[data-time]');
    },
  };
  const changes = {
    group: el => { ui.group = el.value; renderPlan(); refocus($('planGroup')); },
    minutes: el => { AltioraState.setAvailability({ minutes: el.value === '' ? null : Number(el.value) }); keepOpen('[data-time]'); },
  };

  function init() {
    document.addEventListener('click', e => {
      const dest = e.target.closest?.('.alt-bar [data-dest], #sectionNav [data-go]');
      if (dest) { go(dest.dataset.dest ?? dest.dataset.go); return; }
      if (e.target.closest?.('#moreTools')) {
        const was = [...document.querySelectorAll('#sectionNav [data-in].hidden')];
        _more = destOf(state.mode); syncNav(state.mode);
        const el = was.find(b => !b.classList.contains('hidden')); (el?.matches('button') ? el : el?.querySelector('button'))?.focus();
        return;
      }
      const sec = e.target.closest?.('#sectionNav [data-mode]');
      if (sec) { switchMode(sec.dataset.mode); window.scrollTo(0, 0); return; }
      const b = e.target.closest?.('[data-g]');
      if (b && acts[b.dataset.g]) acts[b.dataset.g](b.dataset.id ?? '', b);
    });
    document.addEventListener('submit', e => { const f = e.target.closest?.('[data-g-form]'); if (f && forms[f.dataset.gForm]) { e.preventDefault(); forms[f.dataset.gForm](f); } });
    document.addEventListener('change', e => { const k = e.target.dataset?.gChange; if (k && changes[k]) changes[k](e.target); });
    // A page left open overnight, or changed in another tab, catches up when seen again.
    let shown = isoToday();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isoToday() !== shown) { shown = isoToday(); if (views[state.mode] && ['home', 'timeline'].includes(state.mode)) render(state.mode); } });
    // A field the browser wants corrected is never left inside a closed section.
    document.addEventListener('invalid', e => { const d = e.target.closest?.('details:not([open])'); if (d) d.open = true; }, true);
    AltioraState.subscribe(onStateChange);
    storageWarning();
    try { AltioraState.setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''); } catch { /* no zone: only the published time is shown */ }
    _last = ready() ? inputs() : null;
  }

  return { nextHere, nextHereHtml, answersHtml, topHere, topHereHtml, isTop, when, sittingsHtml, tickChecklist, checklistDone, applyEffects, where, when1, SURE, init, render, position, refresh, go, syncNav, destOf, views, acts, forms, changes, item, change, fail, keepOpen, refocus, closeNote, changeNote, downloadIcs, checkInEvent, availabilityHtml, ownDateForm, minutesOptions,
    whyHtml, dateRow, areaLabel, fold, btn, link, act, textLink, more, fmt, day, mins, plural, BASIS, BLOCKS, quiet: fn => { _busy = true; try { return fn(); } finally { _busy = false; } } };
})();
