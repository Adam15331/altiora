/* ═══════════════════════════════════════════════════════════════
 * Altiora — guide-ui.js: Home and My plan.
 *
 * The page side of the weekly experience. It gathers what the student has
 * saved, asks the pure modules what follows from it, and shows the answer:
 *   counsel.js   what to work on, and why
 *   timeline.js  the one list of dates and tasks
 * guide-tasks.js adds the task page; guide-progress.js adds My progress,
 * the check-in and "What if?".
 *
 * refresh() keeps the saved plan up to date. It runs when Home or My plan
 * opens, when the day changes, and when anything it depends on is edited:
 *   - new steps are added at once, with a note of what changed and Undo
 *   - a step that would move or go is only PROPOSED (My plan shows it)
 *   - nothing the student pinned, edited, started or finished is touched
 *
 * Classic script, browser only. Uses main.js's helpers when called, so it is
 * loaded before it. Every handler is a [data-g] attribute, wired once below.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, esc, state, courses, switchMode, savedCourses, courseShortLabel, courseOfficialUrl,
   targetComparisonFor, planningContext, studentDeadlines, earlierDeadlines, currentRequirementsCycle, plannerFields, adviceLabelHtml,
   privacyNoteHtml, showToast, showYearSelect, profileOptions, localYmd, isoToday, CARD_CHEVRON_ICON, admissionTestInfo,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraCheckIn, AltioraTrustUI, AltioraDeadlines, AltioraCalendar, AltioraRequirementsView */
/* exported AltioraGuide */
const AltioraGuide = (() => {
  const Time = AltioraTimeline, Counsel = AltioraCounsel, UI = AltioraTrustUI;
  const BASIS = { url: 'how-altiora-works.html#weekly-plan', label: 'How Altiora chooses' };
  const fmt = iso => AltioraRequirementsView.formatDate(iso);
  const day = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const monthOf = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const mins = m => (m ? AltioraCheckIn.hours(m).replace(/^(\d+) minutes$/, '$1 min') : '');
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const fold = (title, body, attrs = '') => `<details class="card-uni-info" ${attrs}><summary>${title} ${CARD_CHEVRON_ICON}</summary><div class="card-uni-info__body">${body}</div></details>`;
  const btn = (act, text, { id = '', primary = false, label = '' } = {}) =>
    `<button type="button" class="home-next__btn${primary ? ' home-next__btn--primary' : ''}" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</button>`;
  const link = (act, text, id = '', label = '') => `<button type="button" class="applying-task__link" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(text)}</button>`;

  const MINUTES = [0, 30, 60, 120, 180, 240, 360, 480];
  const minutesOptions = (cur, blank) => profileOptions([...new Set([...MINUTES, ...(cur == null ? [] : [cur])])].sort((a, b) => a - b)
    .map(m => ({ id: String(m), label: m ? AltioraCheckIn.hours(m) : 'No time this week' })), cur == null ? '' : String(cur), blank);
  const BLOCKS = [{ id: 'exams', label: 'Exams or mocks' }, { id: 'holiday', label: 'Holiday' }, { id: 'busy', label: 'Busy' }];

  /* ─── Where the student stands ─── */
  let _alts = { sig: '', value: null };
  // Courses in the first target's field that suit the grades entered.
  function alternativesFor(targets, profile) {
    const t = targets[0];
    if (!t) return null;
    const sig = JSON.stringify([t.id, targets.map(x => x.id), profile.subjects, profile.predictedGrades, profile.currentGrades, profile.qualificationSystem]);
    if (_alts.sig !== sig) {
      const mine = new Set(targets.map(x => x.id));
      const list = courses.filter(c => c.category === t.field && !mine.has(c.id)).map(asTarget);
      _alts = { sig, value: Counsel.alternatives({ target: t, courses: list }) };
    }
    return _alts.value;
  }
  const asTarget = c => ({ id: c.id, name: courseShortLabel(c), courseName: c.name, university: c.university, url: courseOfficialUrl(c), field: c.category, country: c.country, result: targetComparisonFor(c) });

  function position(now = new Date()) {
    const ctx = planningContext(now), { profile, years, today, entryYear } = ctx;
    const entries = AltioraState.getState().targetEntry;
    const targets = savedCourses().map(c => ({ ...asTarget(c), entryYear: entries[c.id] ?? null }));
    const deadlines = studentDeadlines(now), items = AltioraState.getPlanItems();
    const advice = Counsel.advise({
      today, years, entryYear, cycleEntryYear: Number(currentRequirementsCycle()?.id) || null, reason: profile.visitReason,
      profile: { ...profile, stories: AltioraState.getAchievements().length }, scale: AltioraState.GRADE_SCALES[profile.qualificationSystem] ?? [],
      targets, fields: plannerFields(), deadlines, items, availability: profile.availability,
      testInfo: typeof admissionTestInfo !== 'undefined' ? admissionTestInfo : {}, alternatives: alternativesFor(targets, profile),
    });
    const tests = [...new Set([...targets.flatMap(t => Counsel.readTarget(t).tests.map(c => c.key.split('#test:')[1])), ...(profile.testPlans ?? []).filter(p => p.status !== 'taken').map(p => p.test)])];
    const all = Time.build({ deadlines, earlier: earlierDeadlines(now), items, entryYear, today,
      stages: Time.stages({ countries: [...new Set(targets.map(t => t.country))], years, tests, choosing: profile.visitReason === 'subjects' || !(profile.subjects ?? []).length }) });
    return { ...ctx, targets, deadlines, items, advice, entries: all, load: Time.load({ items, availability: profile.availability, today }) };
  }

  /* ─── Keeping the plan up to date ─── */
  const ready = () => { const s = AltioraState.getState(); return !!s.meta.hasOnboarded && !!s.profile.qualificationSystem && s.profile.yearsUntilApplication != null; };
  let _pending = null;    // { removed, moved }: shown on My plan until answered
  let _busy = false;      // our own writes don't count as edits
  let _last = null;       // what the plan was last built from
  let _topKey = '';       // the first action, to notice when it changes

  const inputs = () => {
    const s = AltioraState.getState(), p = s.profile;
    return { shortlist: s.shortlist, subjects: [...(p.subjects ?? [])].sort(), predicted: p.predictedGrades, current: p.currentGrades, tests: p.testPlans, entry: [p.entryYear, p.entryUnsure, p.yearsUntilApplication, s.targetEntry],
      deadlines: s.deadlines, gradeLog: p.gradeLog, attempts: p.attempts, projects: p.projects, reason: p.visitReason, time: p.availability, stories: (p.achievements ?? []).length, fields: p.candidateFields, system: p.qualificationSystem };
  };

  function refresh(label = 'New steps') {
    if (!ready()) return null;
    _busy = true;
    try {
      let p = position();
      // Saving a course IS the outcome of looking for one.
      const find = p.items.find(i => i.type === 'find-course' && Time.isOpen(i));
      if (find && p.targets.length) {
        AltioraState.updatePlanItem(find.id, { done: true, doneOn: p.today, data: { note: `Saved ${p.targets[0].name}.` } });
        p = position();
      }
      // So is adding a mark, when that was the step.
      const log = p.profile.gradeLog ?? [];
      for (const i of p.items.filter(x => x.type === 'log-grade' && Time.isOpen(x))) {
        const fix = /^fix:(.+):log$/.exec(i.key), start = fix && log.findIndex(e => e.id === fix[1]);
        const did = i.key === 'marks:log' ? log.length >= 2 : fix ? start >= 0 && log.slice(start + 1).some(e => e.subject === log[start].subject) : false;
        if (did) { AltioraState.updatePlanItem(i.id, { done: true, doneOn: p.today }); p = position(); }
      }
      const r = Time.reconcile({ items: p.items, wanted: p.advice.wanted, availability: p.profile.availability, today: p.today });
      _pending = r.removed.length || r.moved.length ? { removed: r.removed, moved: r.moved } : null;
      // Wording follows what the student has told us, on steps they haven't touched.
      const want = new Map(p.advice.wanted.map(t => [t.key, t]));
      const same = p.items.map(i => (Time.isFree(i) && want.has(i.key) && want.get(i.key).text !== i.text ? { ...i, text: want.get(i.key).text } : i));
      const first = !p.items.length;
      if (r.added.length && p.items.length + r.added.length <= AltioraState.MAX_PLAN_ITEMS) {
        AltioraState.revisePlan({ planItems: [...same, ...r.added.map(t => ({ ...t, addedOn: p.today }))], label, today: p.today });
      } else if (same.some((x, i) => x !== p.items[i])) same.forEach((x, i) => { if (x !== p.items[i]) AltioraState.updatePlanItem(x.id, { text: x.text }); });
      return { added: r.added, removed: r.removed, moved: r.moved, first, top: p.advice.now[0] ?? null };
    } finally { _busy = false; _last = inputs(); }
  }

  // What an edit was, in the student's words.
  const nameOf = id => { const c = courses.find(x => x.id === id); return c ? courseShortLabel(c) : 'A course'; };
  function said(a, b) {
    const J = JSON.stringify, diff = k => J(a[k]) !== J(b[k]);
    const plus = b.shortlist.filter(x => !a.shortlist.includes(x)), minus = a.shortlist.filter(x => !b.shortlist.includes(x));
    if (plus.length) return `${nameOf(plus[0])} is saved.`;
    if (minus.length) return `${nameOf(minus[0])} is removed.`;
    if (diff('shortlist')) return 'Your order changed.';
    if (diff('gradeLog')) return b.gradeLog.length > a.gradeLog.length ? 'Your mark is saved.' : 'Your grade history changed.';
    if (diff('attempts')) return b.attempts.length > a.attempts.length ? 'Your test attempt is saved.' : 'Your test history changed.';
    if (diff('projects')) return 'Your project is updated.';
    if (diff('predicted')) return 'Your predicted grades changed.';
    if (diff('subjects')) return 'Your subjects changed.';
    if (diff('entry')) return 'Your entry year changed.';
    if (diff('deadlines')) return 'Your dates changed.';
    if (diff('tests')) return 'Your test plans changed.';
    if (diff('time')) return 'Your available time changed.';
    return 'Your profile changed.';
  }
  let _timer = 0;
  function onStateChange() {
    storageWarning();
    if (_busy || !ready()) return;
    if (!_last) { _last = inputs(); return; }
    clearTimeout(_timer);
    _timer = setTimeout(() => {
      const before = _last, now = inputs();
      if (JSON.stringify(before) === JSON.stringify(now) || $('workspace')?.classList.contains('hidden')) return;
      const top = _topKey, label = said(before, now), r = refresh(label);
      if (!r) return;
      const first = r.top?.key ?? '';
      const turned = !!first && first !== top;
      // On Home and My plan the change is already in view: only say so when something moved.
      if (!['home', 'timeline'].includes(state.mode) || r.added.length || r.removed.length || r.moved.length) changeNote(label, r, turned ? r.top : null);
      _topKey = first;
      if (state.mode === 'home') renderHome(); else if (state.mode === 'timeline') renderPlan();
    }, 400);
  }

  function changeNote(label, r, newTop) {
    const lines = [];
    if (r?.added.length) lines.push(`Added to your plan: ${r.added.slice(0, 2).map(t => t.text).join('; ')}${r.added.length > 2 ? `; and ${r.added.length - 2} more` : ''}.`);
    if (newTop) lines.push(`Most useful now: ${newTop.title}. ${newTop.why.split(/(?<=[.?!]) /).slice(0, 2).join(' ')}`);
    if (r?.removed.length || r?.moved.length) lines.push(`${plural(r.removed.length + r.moved.length, 'step')} may need to change. You decide on My plan.`);
    if (!lines.length) lines.push('Your plan stays the same.');
    const el = $('changeNote');
    if (!el) return;
    el.innerHTML = `<p class="home-card__title">${esc(label)}</p><ul class="reqs__items">${lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="home-next__actions">${btn('go-plan', 'View my updated plan', { primary: true })}${btn('note-close', 'Close')}</div>`;
    el.classList.remove('hidden');
    $('toast')?.classList.remove('toast--visible');   // one message at a time
  }
  const closeNote = () => $('changeNote')?.classList.add('hidden');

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
  function whyHtml(c) {
    const p = c.points, rows = c.links.map(sourceRow).filter(Boolean);
    return fold('Why this, and how sure?', `
      <dl class="home-card__dl">
        <div><dt>How sure</dt><dd><strong>${esc(CLAIM[c.claim.kind] ?? CLAIM.altiora)}.</strong> ${esc(c.claim.text)}</dd></div>
        <div><dt>Useful either way</dt><dd>${esc(c.either)}</dd></div>
        ${c.goals.length ? `<div><dt>Helps with</dt><dd>${esc(c.goals.join('; '))}</dd></div>` : ''}
        <div><dt>What would change this</dt><dd>${esc(c.change)}</dd></div>
      </dl>
      ${rows.length ? `<ul class="reqs__list home-list-plain">${rows.join('')}</ul>` : ''}
      <p class="card-uni-note">Order: consequence ${p.consequence} × 3, time ${p.time} × 2, goals ${p.goals}, unlocks ${p.unlocks}, quick start ${p.quick}, what you came for ${p.reason}. Total ${c.score}. This only sorts the list. It isn’t a grade or a chance.</p>`, 'data-why');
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
      AltioraState.addPlanItems([{ ...t, origin: 'altiora', status: 'open', priorityKey: c.key, priorityTitle: c.title, addedOn: p.today, dueDate: t.date ?? p.today }]);
      _busy = false;
      it = AltioraState.getPlanItems().find(i => i.key === t.key);
    }
    if (it) AltioraGuide.openTask(it.id);
  }

  /* ─── Home ─── */
  function weekLabel(today) {
    const end = Time.addDays(today, 6);
    return `${day(today)} to ${day(end)}`;
  }
  const whenText = (it, today) => (it.dueDate < today ? `planned for ${day(it.dueDate)}, now late` : `suggested for ${day(it.dueDate)}`);

  function dateRow(e, p) {
    const d = e.deadline, zone = Time.localTime(e.date, e.time, p.profile.timeZone);
    const own = d.sourceType === 'student';
    const who = !own ? 'Official date' : { school: 'School date, added by you', university: 'University date, added by you' }[d.owner] ?? 'Your own date';
    const source = own ? '' : UI.sourceLinkHtml(d.source, { short: true });
    if (!own && !source) return '';
    return `<li class="achv-card" data-source-type="${own ? 'student' : 'official'}" data-date-row="${esc(e.id)}"><div>
      <p class="applying-task__label">${esc(d.title)}</p>
      <p class="achv-card__meta"><time datetime="${esc(d.date)}">${esc(fmt(d.date))}</time>${d.endDate ? ` to ${esc(fmt(d.endDate))}` : ''}${d.time ? `, ${esc(d.time)}` : ''}${zone ? ` (${esc(zone)})` : ''} · ${esc(AltioraDeadlines.when(d, p.today))}</p>
      <p class="reqs__meta"><span class="reqs__date">${esc(who)}</span>${UI.statusBadgeHtml(d.verificationStatus)}${own ? '<span class="reqs__date">Altiora hasn’t checked this date</span>' : `${UI.lastCheckedHtml(d.lastChecked)}<span class="reqs__sources">${source}</span>`}</p></div></li>`;
  }

  function renderHome() {
    const panel = $('panel-home');
    if (!panel) return;
    if (!ready()) { panel.innerHTML = `<div class="home"><h1 class="home__welcome">This week</h1><p class="home__stage">Tell Altiora your year group to build your week.</p><div class="home-next__actions">${btn('year', 'Choose your year group', { primary: true })}</div></div>`; return; }
    refresh();
    const p = position(), a = p.advice, now = a.now, review = AltioraState.getReview();
    _topKey = now[0]?.key ?? '';
    const urgent = Time.urgent(p.entries, p.today);
    const started = p.items.length ? p.items.map(i => i.addedOn).sort()[0] : '';
    const due = AltioraCheckIn.due({ lastOn: review.lastOn, nextOn: review.nextOn, startedOn: started, today: p.today });
    const lateCount = p.items.filter(i => Time.isOpen(i) && i.dueDate < p.today).length;

    const card = (c, i) => {
      const it = stepFor(c, p.items), t = it ?? c.tasks[0];
      const when = it ? whenText(it, p.today).replace(/^./, x => x.toUpperCase()) : '';
      const H = i ? 'h3' : 'h2';
      return `<${i ? 'li' : 'section'} class="${i ? 'home-card' : 'home-next'} week-card" data-advice="${esc(c.key)}"${i ? '' : ' aria-labelledby="homeNow"'}>
        ${i ? '' : `<span class="home-next__eyebrow">${it && a.exams && a.exams.from <= p.today && it.dueDate > a.exams.to ? 'When your exams finish' : 'Do this first'}</span>`}
        <${H} class="${i ? 'home-card__title' : 'home-next__text'}"${i ? '' : ' id="homeNow"'}>${esc(c.title)}</${H}>
        <p class="week-card__why">${esc(c.why)}</p>
        <div class="home-next__actions"><button type="button" class="home-next__btn${i ? '' : ' home-next__btn--primary'}" data-g="advice" data-id="${esc(c.key)}">${esc(it?.text ?? t.text)}${it?.minutes ?? t.minutes ? ` · ${mins(it?.minutes ?? t.minutes)}` : ''}</button></div>
        <p class="achv-card__meta">${esc(i ? when : it ? `${when}. You can move it.` : '')}</p>
        ${whyHtml(c)}
      </${i ? 'li' : 'section'}>`;
    };

    const needDate = p.profile.visitReason === 'deadline' && !p.deadlines?.records.some(d => !d.done && d.date >= p.today);
    const since = review.lastOn ? [
      [p.items.filter(i => i.done && i.doneOn >= review.lastOn).length, 'step finished', 'steps finished'],
      [p.items.filter(i => i.addedOn > review.lastOn && !i.done && i.status === 'open').length, 'step added', 'steps added'],
      [(p.profile.gradeLog ?? []).filter(g => g.date > review.lastOn).length, 'mark logged', 'marks logged'],
    ].filter(x => x[0]).map(([n, one, many]) => plural(n, one, many)) : [];
    const near = p.entries.filter(e => e.kind === 'fixed' && e.status === 'open' && (e.endDate ?? e.date) >= p.today && !urgent.includes(e)).slice(0, 3);
    const entryNote = p.entryYear == null ? 'You haven’t chosen an entry year.' : `Planning for ${p.entryYear} entry.`;

    panel.innerHTML = `
    <div class="home week">
      <header class="home__header">
        <h1 class="home__welcome" tabindex="-1">This week</h1>
        <p class="home__stage" data-summary>${esc(a.summary)}</p>
        ${adviceLabelHtml(BASIS)}
      </header>
      ${urgent.length ? `<section class="week-dates" aria-labelledby="homeUrgent" data-urgent><h2 class="applying-section__head" id="homeUrgent">Close dates</h2><ul class="home-list-plain">${urgent.map(e => dateRow(e, p)).join('')}</ul></section>` : ''}
      ${needDate ? ownDateForm('home', p, 'Add your deadline', 'Altiora plans back from it.') : ''}
      ${now.length ? card(now[0], 0) : `<section class="home-next" aria-labelledby="homeNow"><h2 class="home-next__text" id="homeNow">Nothing needs doing this week</h2>
        <p class="week-card__why">You’ve done, moved or set aside everything Altiora would suggest. Come back when you have a new mark, a new course or a new date.</p><div class="home-next__actions">${btn('go-progress', 'Add a mark or a project', { primary: true })}</div></section>`}
      ${now.length > 1 ? `<section aria-labelledby="homeAlso"><h2 class="applying-section__head" id="homeAlso">Also worth doing</h2><ul class="home-list-plain week-list">${now.slice(1).map((c, i) => card(c, i + 1)).join('')}</ul></section>` : ''}
      ${near.length ? `<section class="week-dates" aria-labelledby="homeDates"><h2 class="applying-section__head" id="homeDates">Coming up</h2><ul class="home-list-plain">${near.map(e => dateRow(e, p)).join('')}</ul></section>` : ''}
      <section class="week-foot" aria-label="Your plan and check-in">
        ${due.due || lateCount >= AltioraCheckIn.RULES.restartLate ? `<p class="card-uni-note"><strong>Time for a check-in.</strong> It takes about two minutes, and you can skip it.</p>` : ''}
        <p class="card-uni-note" data-checkin-line>${review.lastOn ? `Last reviewed ${esc(fmt(review.lastOn))}. ` : ''}${since.length ? `Since then: ${esc(since.join(', '))}. ` : ''}${due.next && !due.due ? `Next check-in ${esc(day(due.next))}. ` : ''}${lateCount ? `${plural(lateCount, 'step')} late. ` : ''}${esc(entryNote)}</p>
        <div class="home-next__actions">${btn('go-checkin', due.due ? 'Start my check-in' : 'Check in now', { primary: due.due })}${btn('go-plan', 'Open my plan')}</div>
      </section>
      ${a.waits.length ? fold(`What can wait (${a.waits.length})`, `<ul class="reqs__items">${a.waits.map(w => `<li><strong>${esc(w.title)}.</strong> ${esc(w.why)}</li>`).join('')}</ul>`, 'data-waits') : ''}
      ${fold('Where you stand in each area', areasHtml(a.areas), 'data-areas')}
      <div class="mt-8" data-home-privacy>${privacyNoteHtml()}</div>
    </div>`;
  }
  const areasHtml = list => `<dl class="home-card__dl">${list.map(x => `<div><dt>${esc(x.label)}</dt><dd>${[
    x.strength ? `Going well: ${x.strength}` : '', x.concern ? `Watch: ${x.concern}` : '', x.missing ? `Not known yet: ${x.missing}` : '', x.next ? `Next: ${x.next}.` : '', x.done ? `${plural(x.done, 'step')} finished.` : '',
  ].filter(Boolean).map(esc).join('<br>') || 'Nothing to do here now.'}</dd></div>`).join('')}</dl><p class="card-uni-note">There’s no overall score. Each area is separate.</p>`;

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
  const ui = { view: 'week', group: 'all', cal: false, month: '', pick: '' };
  const VIEW_LABELS = [['week', 'This week'], ['month', '30 days'], ['quarter', '90 days'], ['all', 'To enrolment']];
  const GROUPS = [['all', 'Everything'], ['applications', 'Applications'], ['tests', 'Tests'], ['academics', 'Academics'], ['projects', 'Projects']];
  const areaLabel = id => Counsel.AREAS.find(a => a.id === id)?.label ?? '';

  function taskRow(e, p) {
    const it = e.item, late = e.late;
    return `<li class="achv-card" data-task-row="${esc(it.id)}"><div>
      <button type="button" class="week-open" data-g="task" data-id="${esc(it.id)}">${esc(it.text)}</button>
      <p class="achv-card__meta">${it.done ? `Finished ${esc(fmt(it.doneOn || it.dueDate))}` : `${it.pinned ? 'You chose' : 'Suggested'} ${esc(day(it.dueDate))}`}${it.minutes && !it.done ? ` · ${mins(it.minutes)}` : ''} · ${esc(areaLabel(it.area))}</p>
      ${late ? `<p class="card-uni-note" data-late>${plural(Time.daysBetween(it.dueDate, p.today), 'day')} late. Nothing is lost: do it, move it or drop it.</p>` : ''}
      ${it.type === 'suggested' && it.priorityTitle ? `<p class="card-uni-note">${esc(it.priorityTitle)}</p>` : ''}
      ${it.anchorDate && !it.done ? `<p class="card-uni-note">Planned back from ${esc(fmt(it.anchorDate))}.${it.params?.missed ? ` The usual time was ${esc(fmt(it.params.ideal))}, so this is a catch-up date.` : ''}</p>` : ''}</div>
      ${it.done ? '' : `<div class="achv-card__actions">${['done', 'move', 'drop'].map((a, i) => `<button type="button" class="achv-card__btn" data-g="${a}" data-id="${esc(it.id)}" aria-label="${['Done', 'Move', 'Not relevant'][i]}: ${esc(it.text)}">${['Done', 'Move', 'Not relevant'][i]}</button>`).join('')}</div>`}
      <div class="week-move hidden" data-move-slot="${esc(it.id)}"></div></li>`;
  }
  function checkRow(e, p) {
    if (e.id.startsWith('stage:')) return `<li class="achv-card" data-source-type="student"><div><p class="applying-task__label">${esc(e.title)}</p><p class="achv-card__meta">No date yet. ${esc(e.note)}</p></div></li>`;
    const d = e.deadline, source = UI.sourceLinkHtml(e.source, { short: true });
    if (!source) return '';
    return `<li class="achv-card" data-source-type="student" data-check-row="${esc(e.id)}"><div><p class="applying-task__label">${esc(e.title)}</p>
      <p class="achv-card__desc">Altiora has no confirmed date for your entry year. The ${esc(String(d.forEntryYear))} entry date was ${esc(fmt(d.date))}${d.time ? `, ${esc(d.time)}` : ''}. Don’t plan on it repeating.</p>
      ${e.targets.length ? `<p class="achv-card__meta">For: ${esc(e.targets.map(t => t.name).join('; '))}</p>` : ''}
      <p class="reqs__meta">${UI.lastCheckedHtml(e.lastChecked)}<span class="reqs__sources">${source}</span></p></div>
      <div class="achv-card__actions">${p.items.some(i => i.key === `recheck:${d.id}`) ? '<span class="reqs__date">Reminder in your plan</span>' : `<button type="button" class="achv-card__btn" data-g="recheck" data-id="${esc(d.id)}" aria-label="Plan a check: ${esc(e.title)}">Plan a check</button>`}</div></li>`;
  }
  const entryRow = (e, p) => (e.kind === 'task' ? taskRow(e, p) : e.kind === 'fixed' ? dateRow(e, p) : checkRow(e, p));
  const rows = (list, p) => `<ul class="home-list-plain">${list.map(e => entryRow(e, p)).join('')}</ul>`;

  function pendingHtml() {
    if (!_pending) return '';
    const dates = [...new Map(_pending.moved.map(m => [m.anchorId, m])).values()];
    return `<section class="home-card" aria-labelledby="planPending" data-pending><h2 class="home-card__title" id="planPending">Suggested changes to your plan</h2>
      ${dates.length ? '<p>A date you’re working towards has changed. If you downloaded a calendar file, download it again.</p>' : ''}
      <ul class="reqs__items">${_pending.moved.map(m => `<li>Move “${esc(m.text)}” from ${esc(day(m.from))} to ${esc(day(m.dueDate))}</li>`).join('')}${_pending.removed.length ? `<li>Pause ${plural(_pending.removed.length, 'step')} you may not need now</li>` : ''}</ul>
      ${_pending.removed.length ? fold('See what would be paused', `<ul class="reqs__items">${_pending.removed.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul><p>You can bring any of them back.</p>`) : ''}
      <div class="home-next__actions">${btn('pending-yes', 'Make these changes', { primary: true })}${btn('pending-no', 'Keep my plan as it is')}</div></section>`;
  }

  function loadHtml(p) {
    const l = p.load, ex = p.advice.exams;
    if (!l.planned && !l.available && ex && ex.from <= p.today) return `<div class="home-card" data-load><p><strong>Exams first.</strong> Nothing is planned until they finish on ${esc(fmt(ex.to))}. The longer views show what starts then.</p></div>`;
    return `<div class="home-card" data-load><p><strong>${l.planned ? mins(l.planned) : 'Nothing'} planned this week.</strong> ${l.assumed ? `Altiora assumes you have about ${mins(l.available)}. Set your own time below.` : `You have ${l.available ? mins(l.available) : 'no time'}.`}</p>
      ${l.over ? `<p>That’s ${mins(l.over)} too much.${l.defer.length ? ` These could wait: ${esc(l.defer.map(t => t.text).join('; '))}.` : ''}${l.stillOver ? ' What’s left is tied to a fixed date. Tell the teacher or adviser it’s for, before the date.' : ''}</p>
        ${l.defer.length ? `<div class="home-next__actions">${btn('defer', `Move ${l.defer.length === 1 ? 'it' : 'them'} to next week`)}</div>` : ''}` : ''}</div>`;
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
    return `<div class="week-cal"><div class="week-cal__head">${link('cal-prev', '← Earlier', '', 'Earlier month')}<h2 class="home-card__title" aria-live="polite">${esc(monthOf(first))}</h2>${link('cal-next', 'Later →', '', 'Later month')}</div>
      <table><thead><tr>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
      <p class="card-uni-note">◆ a date someone else set · • a step in your plan. Choose a day to see it.</p>
      ${picked.length ? `<h3 class="applying-task-group__label">${esc(day(ui.pick))}</h3>${rows(picked, p)}` : ''}</div>`;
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
      ${fixed.map(e => box(e.id, true, e.title, `${fmt(e.date)} · ${e.deadline.sourceType === 'official' ? `official, checked ${fmt(e.lastChecked)}` : 'added by you'}`)).join('')}
      ${next ? box('checkin', false, 'My next check-in', fmt(next)) : ''}
      ${tasks.length ? box('tasks', false, `Preparation steps (${tasks.length})`, 'Marked “Suggested”, so they never look like deadlines') : ''}</fieldset>
      <div class="home-next__actions"><button type="button" class="home-next__btn" data-g="cal-export" data-cal-add>Download calendar file (.ics)</button></div>
      <p class="card-uni-note">The file is a snapshot. Altiora can’t update your calendar or send reminders. If something changes, download it again: most calendars update the same events, and some add a second copy you’ll need to delete. Dates that aren’t confirmed for your entry year are never in it.</p>
      ${fixed.length ? fold('Google Calendar links', `<p class="card-uni-note">Opening a link sends that event’s title, date and details to Google.</p><span class="applying-task__links">${AltioraDeadlines.calendarEvents(fixed.map(e => e.deadline)).map(e => `<a class="applying-task__link" href="${esc(AltioraCalendar.googleCalendarUrl(e))}" target="_blank" rel="noopener noreferrer">${esc(e.summary)} →</a>`).join('')}</span>`, 'data-google') : ''}`;
  }

  function renderPlan() {
    const panel = $('panel-timeline');
    if (!panel) return;
    if (!ready()) { panel.innerHTML = `<h1 class="applying__title">My plan</h1><p>Tell Altiora your year group first.</p>${btn('year', 'Choose your year group', { primary: true })}`; return; }
    refresh();
    const p = position(), v = Time.view(p.entries, ui.view, p.today, ui.group), review = AltioraState.getReview();
    const off = p.items.filter(i => !i.done && ['dismissed', 'paused'].includes(i.status));
    let agenda;
    if (ui.cal) agenda = calendarHtml(p, p.entries.filter(e => (ui.group === 'all' || e.group === ui.group) && e.status === 'open'));
    else if (ui.view === 'week') agenda = v.dated.length ? rows(v.dated, p) : `<p class="home-card__muted">Nothing planned for the next seven days.</p>`;
    else {
      const months = new Map();
      for (const e of v.dated) months.set(monthOf(e.date), [...(months.get(monthOf(e.date)) ?? []), e]);
      agenda = [...months].map(([m, l], i) => `<details class="week-month"${i < 2 ? ' open' : ''}><summary>${esc(m)} <span class="applying-section__count">${l.length}</span></summary>${rows(l, p)}</details>`).join('') || '<p class="home-card__muted">Nothing with a date in this view.</p>';
    }
    panel.innerHTML = `
    <div class="applying week">
      <header class="applying__header"><h1 class="applying__title" tabindex="-1">My plan</h1>
        <p class="applying__sub">${esc(p.entryYear ? `For ${p.entryYear} entry` : 'No entry year chosen')} · ${esc(weekLabel(p.today))}</p></header>
      <p class="card-uni-note">Suggested dates are Altiora’s and you can move them. Official dates show their source and never move by themselves.</p>
      ${adviceLabelHtml(BASIS)}
      ${pendingHtml()}
      <div class="week-tabs" role="group" aria-label="How far ahead">${VIEW_LABELS.map(([id, l]) => `<button type="button" class="stage-tool${ui.view === id && !ui.cal ? ' stage-tool--active' : ''}" data-g="view" data-id="${id}" aria-pressed="${ui.view === id && !ui.cal}">${l}</button>`).join('')}
        <button type="button" class="stage-tool${ui.cal ? ' stage-tool--active' : ''}" data-g="cal" aria-pressed="${ui.cal}">Calendar</button></div>
      <label class="achv__label week-filter" for="planGroup">Show<div class="select-wrap"><select id="planGroup" class="achv__select" data-g-change="group">${profileOptions(GROUPS.map(([id, label]) => ({ id, label })), ui.group)}</select></div></label>
      ${ui.view === 'week' && !ui.cal ? loadHtml(p) : ''}
      ${v.late.length ? `<section aria-labelledby="planLate" data-late-list><h2 class="applying-section__head" id="planLate">Late</h2>${rows(v.late, p)}${v.late.length > 3 ? `<div class="home-next__actions">${btn('go-checkin', 'Start again with a smaller plan')}</div>` : ''}</section>` : ''}
      <section aria-label="${ui.cal ? 'Calendar' : VIEW_LABELS.find(x => x[0] === ui.view)[1]}" data-agenda>${agenda}</section>
      ${!ui.cal && v.later ? `<p class="card-uni-note">${plural(v.later, 'later item')} in the longer views.</p>` : ''}
      ${v.checks.length ? `<section aria-labelledby="planChecks" data-checks><h2 class="applying-section__head" id="planChecks">Dates still to confirm</h2>${rows(ui.view === 'week' ? v.checks.slice(0, 2) : v.checks, p)}${ui.view === 'week' && v.checks.length > 2 ? `<p class="card-uni-note">${v.checks.length - 2} more in the 30-day view.</p>` : ''}</section>` : ''}
      ${v.stages.length ? `<section aria-labelledby="planStages" data-stages><h2 class="applying-section__head" id="planStages">Still to come, in order</h2>${rows(v.stages, p)}</section>` : ''}
      <section class="week-foot"><div class="home-next__actions">${btn('go-checkin', 'Check in')}${review.undo?.planItems?.length ? btn('undo', `Undo: ${review.undo.label || 'last change'}`) : ''}</div>
      ${fold('Add a date or a task', `${ownDateForm('plan', p, 'Add a date', 'A school date, a university date, or your own.')}
        <form class="achv__form home-card" data-g-form="own"><h2 class="home-card__title">Add a task</h2>
          <label class="achv__label" for="ownText">Task<input id="ownText" name="text" class="achv__input" maxlength="200" required></label>
          <div class="achv__form-row"><label class="achv__label" for="ownDate">Date<input id="ownDate" name="date" type="date" class="achv__input" required></label>
          <label class="achv__label" for="ownMin">Minutes<input id="ownMin" name="minutes" type="number" min="5" max="600" step="5" value="30" class="achv__input"></label>
          <label class="achv__label" for="ownArea">Kind<div class="select-wrap"><select id="ownArea" name="area" class="achv__select">${profileOptions(Counsel.AREAS, 'academics')}</select></div></label></div>
          <p class="achv__error hidden" role="alert"></p><div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Add this task</button></div></form>`, 'data-add')}
      ${fold('Time you have, and weeks off', availabilityHtml(p, 'plan'), 'data-time')}
      ${fold('Put dates in my calendar', exportHtml(p), 'data-export')}
      ${off.length ? fold(`Paused or not relevant (${off.length})`, `<ul class="home-list-plain">${off.map(i => `<li class="achv-card"><div><p class="applying-task__label">${esc(i.text)}</p><p class="achv-card__meta">${i.status === 'paused' ? 'Paused' : 'Marked not relevant'}</p></div><div class="achv-card__actions"><button type="button" class="achv-card__btn" data-g="back" data-id="${esc(i.id)}" aria-label="Bring back: ${esc(i.text)}">Bring back</button></div></li>`).join('')}</ul>`, 'data-off') : ''}
      ${v.done.length ? fold(`Finished (${v.done.length})`, rows([...v.done].reverse(), p), 'data-finished') : ''}
      ${v.passed.length ? fold(`Dates that have passed (${v.passed.length})`, `<p class="card-uni-note">Altiora never assumes an extension. If you missed one, open its source and ask what’s still possible.</p>${rows(v.passed, p)}`, 'data-passed') : ''}</section>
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

  /* ─── Navigation ─── */
  const DEST = { home: ['home'], plan: ['timeline', 'task', 'checkin'], explore: ['strengths', 'plan', 'whatif', 'field-overview'], universities: ['shortlist', 'check', 'reverse'],
    progress: ['progress', 'story'], applications: ['applying', 'interview', 'summary'], profile: ['profile', 'share'] };
  const START = { home: 'home', plan: 'timeline', explore: 'strengths', progress: 'progress', applications: 'applying', profile: 'profile' };
  const destOf = mode => Object.keys(DEST).find(d => DEST[d].includes(mode)) ?? 'home';
  function go(dest) {
    closeMenu();
    switchMode(dest === 'universities' ? (savedCourses().length ? 'shortlist' : 'check') : START[dest] ?? dest);
    window.scrollTo(0, 0);
  }
  const closeMenu = () => { $('navMore')?.classList.remove('main-nav__more--open'); $('navMenuBtn')?.setAttribute('aria-expanded', 'false'); };
  let _shown = '';
  function syncNav(mode) {
    if (_shown && _shown !== mode) closeNote();   // it was about the page you were on
    _shown = mode;
    const dest = destOf(mode);
    document.querySelectorAll('#mainNav [data-dest]').forEach(b => { if (b.dataset.dest === dest) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('navMenuBtn')?.classList.toggle('main-nav__btn--within', !['home', 'plan', 'profile'].includes(dest));
    let shown = 0;
    document.querySelectorAll('#sectionNav [data-in]').forEach(b => {
      const on = b.dataset.in === dest;
      b.classList.toggle('hidden', !on);
      if (on) shown += 1;
      if (b.dataset.mode === mode) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('sectionNav')?.classList.toggle('hidden', shown < 2);
  }

  /* ─── Rendering and events ─── */
  const views = { home: renderHome, timeline: renderPlan };
  function render(mode) { views[mode]?.(); }
  const item = id => AltioraState.getPlanItems().find(i => i.id === id);
  function change(id, partial) { _busy = true; try { return AltioraState.updatePlanItem(id, partial); } finally { _busy = false; } }
  const fail = (form, text) => { const e = form.querySelector('.achv__error'); if (e) { e.textContent = text; e.classList.remove('hidden'); } };

  const acts = {
    'go-plan': () => { closeNote(); go('plan'); }, 'go-checkin': () => { switchMode('checkin'); window.scrollTo(0, 0); }, 'go-progress': () => go('progress'), 'note-close': closeNote,
    year: () => showYearSelect(), advice: id => openAdvice(id), task: id => AltioraGuide.openTask(id), undo,
    'pending-yes': () => answerPending(true), 'pending-no': () => answerPending(false),
    view: id => { ui.view = id; ui.cal = false; renderPlan(); document.querySelector(`[data-g="view"][data-id="${id}"]`)?.focus(); },
    cal: () => { ui.cal = !ui.cal; ui.pick = ''; ui.month = ''; renderPlan(); document.querySelector('[data-g="cal"]')?.focus(); },
    'cal-day': id => { ui.pick = id; renderPlan(); document.querySelector(`[data-g="cal-day"][data-id="${id}"]`)?.focus(); },
    'cal-prev': () => shiftMonth(-1), 'cal-next': () => shiftMonth(1), 'cal-export': exportChosen, 'checkin-export': () => downloadIcs(checkInEvent()),
    done: id => AltioraGuide.finish(id),
    drop: id => { change(id, { status: 'dismissed' }); showToast('Set aside. It’s under “Paused or not relevant”.'); render(state.mode); },
    back: id => { change(id, { status: 'open', pinned: true, dueDate: item(id).dueDate < isoToday() ? isoToday() : item(id).dueDate }); render(state.mode); },
    move: id => {
      const slot = document.querySelector(`[data-move-slot="${CSS.escape(id)}"]`), it = item(id);
      if (!slot || !it) return;
      slot.classList.toggle('hidden');
      slot.innerHTML = `<form data-g-form="move" data-id="${esc(id)}" class="achv__form-row"><label class="achv__label" for="mv-${esc(id)}">New date<input id="mv-${esc(id)}" name="date" type="date" class="achv__input" min="${isoToday()}" value="${esc(it.dueDate < isoToday() ? Time.addDays(isoToday(), 2) : it.dueDate)}" required></label><div class="achv__form-actions"><button type="submit" class="fo-btn">Move it</button></div></form>${it.anchorDate ? `<p class="card-uni-note">Moving this doesn’t move ${esc(fmt(it.anchorDate))}.</p>` : ''}`;
      slot.querySelector('input').focus();
    },
    defer: () => { const l = position().load; l.defer.forEach(t => change(t.id, { dueDate: Time.addDays(isoToday(), 8) })); showToast(`${plural(l.defer.length, 'step')} moved to next week`); renderPlan(); },
    'block-remove': id => { const a = AltioraState.getProfile().availability; AltioraState.setAvailability({ blocks: a.blocks.filter(b => b.id !== id) }); keepOpen('[data-time]'); },
    recheck: id => {
      const e = position().entries.find(x => x.id === `check:${id}`);
      if (!e) return;
      _busy = true;
      AltioraState.addPlanItems([{ key: `recheck:${id}`, type: 'date-check', area: 'applications', text: `Look for the ${e.title.split(':')[0]} date again`, minutes: 5, addedOn: isoToday(), dueDate: Time.addDays(isoToday(), 60), origin: 'student', status: 'open', targetIds: e.targets.map(t => t.id), params: { url: e.source?.url ?? '' } }]);
      _busy = false;
      showToast('Added to your plan in 60 days'); renderPlan();
    },
  };
  function shiftMonth(n) {
    const [y, m] = (ui.month || isoToday().slice(0, 7)).split('-').map(Number);
    ui.month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
    renderPlan();
    document.querySelector(`[data-g="cal-${n < 0 ? 'prev' : 'next'}"]`)?.focus();
  }
  function keepOpen(sel) { render(state.mode); const d = document.querySelector(`#panel-${state.mode} ${sel}`); if (d) { d.open = true; d.querySelector('select, input, button')?.focus(); } }

  const forms = {
    date: f => {
      const d = Object.fromEntries(new FormData(f));
      if (!AltioraState.addDeadline({ title: d.title, date: d.date, owner: d.owner, courseId: d.course || null })) { fail(f, 'Give it a name and a full date.'); return; }
      render(state.mode);
    },
    own: f => {
      const d = Object.fromEntries(new FormData(f)), today = isoToday();
      _busy = true;
      const n = AltioraState.addPlanItems([{ key: `own:${Date.now().toString(36)}`, type: 'own', area: d.area, text: d.text, minutes: Number(d.minutes) || 0, addedOn: today, dueDate: d.date, origin: 'student', status: 'open', pinned: true, targetIds: [], requirementIds: [] }]);
      _busy = false;
      if (!n) { fail(f, 'Give it some text and a full date.'); return; }
      showToast('Task added'); renderPlan();
    },
    move: f => { if (change(f.dataset.id, { dueDate: f.elements.date.value, pinned: true })) { showToast(`Moved to ${day(f.elements.date.value)}`); render(state.mode); } },
    block: f => {
      const d = Object.fromEntries(new FormData(f));
      if (!d.from || !d.to || d.from > d.to) { fail(f, 'The end date must be on or after the start.'); return; }
      const a = AltioraState.getProfile().availability;
      AltioraState.setAvailability({ blocks: [...a.blocks, { kind: d.kind, title: '', from: d.from, to: d.to }] });
      keepOpen('[data-time]');
    },
  };
  const changes = {
    group: el => { ui.group = el.value; renderPlan(); $('planGroup')?.focus(); },
    minutes: el => { AltioraState.setAvailability({ minutes: el.value === '' ? null : Number(el.value) }); keepOpen('[data-time]'); },
  };

  function init() {
    document.addEventListener('click', e => {
      const dest = e.target.closest?.('#mainNav [data-dest]');
      if (dest) { go(dest.dataset.dest); return; }
      if (e.target.closest?.('#navMenuBtn')) { const open = $('navMore').classList.toggle('main-nav__more--open'); $('navMenuBtn').setAttribute('aria-expanded', String(open)); return; }
      if (!e.target.closest?.('#mainNav')) closeMenu();
      const sec = e.target.closest?.('#sectionNav [data-mode]');
      if (sec) { switchMode(sec.dataset.mode); window.scrollTo(0, 0); return; }
      const b = e.target.closest?.('[data-g]');
      if (b && acts[b.dataset.g]) acts[b.dataset.g](b.dataset.id ?? '', b);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('navMore')?.classList.contains('main-nav__more--open')) { closeMenu(); $('navMenuBtn').focus(); } });
    document.addEventListener('submit', e => { const f = e.target.closest?.('[data-g-form]'); if (f && forms[f.dataset.gForm]) { e.preventDefault(); forms[f.dataset.gForm](f); } });
    document.addEventListener('change', e => { const k = e.target.dataset?.gChange; if (k && changes[k]) changes[k](e.target); });
    // A page left open overnight, or changed in another tab, catches up when seen again.
    let shown = isoToday();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isoToday() !== shown) { shown = isoToday(); if (views[state.mode] && ['home', 'timeline'].includes(state.mode)) render(state.mode); } });
    AltioraState.subscribe(onStateChange);
    storageWarning();
    try { AltioraState.setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''); } catch { /* no zone: only the published time is shown */ }
    _last = ready() ? inputs() : null;
  }

  return { init, render, position, refresh, go, syncNav, destOf, views, acts, forms, changes, item, change, fail, keepOpen, closeNote, changeNote, downloadIcs, checkInEvent, availabilityHtml, ownDateForm, minutesOptions,
    asTarget, whyHtml, dateRow, areaLabel, fold, btn, link, fmt, day, mins, plural, BASIS, BLOCKS, quiet: fn => { _busy = true; try { return fn(); } finally { _busy = false; } } };
})();
