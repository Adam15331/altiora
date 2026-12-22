/* ═══════════════════════════════════════════════════════════════
 * Altiora — guide-progress.js: My progress, the check-in, "What if?"
 * and the first questions a new student answers.
 *
 *   My progress  marks, tests and projects over time. Only marks of the same
 *                kind and scale are compared (progress.js).
 *   Check-in     two minutes: what was finished, what got in the way, how
 *                much time there is. checkin.js proposes; nothing changes
 *                until the student accepts, and each change can be refused.
 *   What if?     drop or add a subject, or change a predicted grade, and see
 *                what it does to real courses. Nothing here is saved.
 *
 * Classic script, browser only. Loaded after guide-ui.js and guide-tasks.js.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, esc, state, courses, savedCourses, courseShortLabel, courseRequirementRecords, tagsFromProfile, hlTagsFromProfile, plannerFields,
   qualificationMappings, adviceLabelHtml, profileOptions, showToast, isoToday, planningContext, showEntryScreen, afterReason, afterEntry, markRoute, CATEGORY_LABEL_MAP,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraProgress, AltioraCheckIn, AltioraTrustUI, AltioraTargetComparison, AltioraOutcomes, applyProfileSystem, AltioraGuide */
(() => {
  const G = AltioraGuide, Time = AltioraTimeline, Pr = AltioraProgress, UI = AltioraTrustUI, Check = AltioraCheckIn;
  const profile = () => AltioraState.getProfile();
  const opts = (list, cur, blank) => profileOptions(list, cur ?? '', blank);
  const select = (id, label, options, attrs = '', note = '') => `<label class="achv__label" for="${id}">${esc(label)}${note ? ` <span class="achv__opt">${esc(note)}</span>` : ''}<div class="select-wrap"><select id="${id}" class="achv__select" ${attrs}>${options}</select></div></label>`;
  const input = (id, label, attrs = '', note = '') => `<label class="achv__label" for="${id}">${esc(label)}${note ? ` <span class="achv__opt">${esc(note)}</span>` : ''}<input id="${id}" class="achv__input" ${attrs}></label>`;
  const err = '<p class="achv__error hidden" role="alert"></p>';
  const kindLabel = id => Pr.KINDS.find(k => k.id === id)?.label ?? id;
  const markText = e => [e.grade, e.score != null ? `${e.score}/${e.outOf}` : ''].filter(Boolean).join(', ');

  /* ─── Log a mark ─── */
  G.gradeForm = (where, { subject = '' } = {}) => {
    const p = profile(), id = k => `gg-${where}-${k}`, scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [];
    const subs = p.subjects ?? [];
    return `<form class="achv__form home-card" data-g-form="grade" data-where="${where}">
      <div class="achv__form-row">
        ${subs.length ? select(id('subject'), 'Subject', opts(subs.map(s => ({ id: s, label: s })), subs.includes(subject) ? subject : subs[0]), 'name="subject"') : input(id('subject'), 'Subject', 'name="subject" maxlength="80" required')}
        ${select(id('kind'), 'What kind?', opts(Pr.KINDS, 'assessment'), 'name="kind" data-g-change="gradeKind"')}
        ${input(id('date'), 'Date', `name="date" type="date" value="${isoToday()}" required`)}
      </div>
      <div class="achv__form-row">
        ${select(id('grade'), 'Grade', opts(scale.map(g => ({ id: g, label: g })), '', 'No grade'), 'name="grade"')}
        ${input(id('score'), 'Score', 'name="score" type="number" min="0" step="any" inputmode="decimal"', '(optional)')}
        ${input(id('outOf'), 'Out of', 'name="outOf" type="number" min="1" step="any" inputmode="decimal"')}
      </div>
      ${input(id('topic'), 'Topic', 'name="topic" maxlength="120"', '(optional)')}
      ${select(id('difficulty'), 'What made it hard?', opts(Pr.DIFFICULTIES, '', 'Nothing in particular, or not sure'), 'name="difficulty"', '(this changes your next step)')}
      <label class="achv__label" for="${id('feedback')}">What your teacher said <span class="achv__opt">(optional)</span><textarea id="${id('feedback')}" name="feedback" class="achv__input achv__textarea" rows="2" maxlength="1000"></textarea></label>
      ${input(id('review'), 'Look at it again on', `name="review" type="date" min="${isoToday()}"`, '(optional)')}
      <label class="applying-task hidden" data-use-grade><input type="checkbox" class="applying-task__box" name="use" checked><span class="applying-task__body"><span class="applying-task__label">Also use this grade when comparing courses</span></span></label>
      ${err}<div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Save this mark</button></div></form>`;
  };
  G.changes.gradeKind = el => el.closest('form').querySelector('[data-use-grade]').classList.toggle('hidden', !['predicted', 'working'].includes(el.value) || (el.value === 'predicted' && profile().qualificationSystem === 'IB'));
  G.forms.grade = f => {
    const d = Object.fromEntries(new FormData(f)), p = profile();
    if (d.date > isoToday()) { G.fail(f, 'That date is in the future.'); return; }
    if (d.score !== '' && d.outOf === '') { G.fail(f, 'Say what the score is out of.'); return; }
    if (d.score !== '' && Number(d.score) > Number(d.outOf)) { G.fail(f, 'The score is higher than the total.'); return; }
    const id = AltioraState.addRecord('gradeLog', { subject: d.subject, kind: d.kind, grade: d.grade, score: d.score === '' ? null : Number(d.score), outOf: d.outOf === '' ? null : Number(d.outOf), date: d.date, topic: d.topic, feedback: d.feedback, difficulty: d.difficulty });
    if (!id) { G.fail(f, 'Add a grade, or a score and what it’s out of.'); return; }
    // state.js made it the current or predicted grade. The Check page reads the same one.
    if (d.kind === 'predicted') applyProfileSystem(p.qualificationSystem);
    if (d.review) G.quiet(() => AltioraState.addPlanItems([{ key: `mark-review:${id}`, type: 'log-grade', area: 'academics', text: `Add your next ${d.subject} mark`, minutes: 10, addedOn: isoToday(), dueDate: d.review, origin: 'student', status: 'open', pinned: true }]));
    if (f.dataset.where === 'task') { G.finish(G.taskRoute(), ''); return; }
    renderProgress();
    $('progGrades')?.focus();
  };

  /* ─── Log a test attempt ─── */
  G.attemptForm = (a = {}) => {
    const tests = AltioraState.TESTS, cur = a.test || tests[0].id;
    return `<form class="achv__form home-card" data-g-form="attempt" data-id="${esc(a.id ?? '')}">
      <div class="achv__form-row">
        ${select('ga-test', 'Test', opts(tests, cur), `name="test" data-g-change="attemptTest"${a.id ? ' disabled' : ''}`)}
        ${select('ga-official', 'Kind', opts([{ id: 'no', label: 'Practice' }, { id: 'yes', label: 'Official sitting' }], a.official ? 'yes' : 'no'), 'name="official"')}
        ${input('ga-date', 'Date', `name="date" type="date" value="${esc(a.date ?? isoToday())}" required`)}
      </div>
      <div data-sections>${sectionsHtml(cur, a)}</div>
      ${input('ga-version', 'Which paper', `name="version" maxlength="80" value="${esc(a.version ?? '')}"`, '(optional)')}
      ${input('ga-weak', 'Weakest topic', `name="weak" maxlength="200" value="${esc(a.weak ?? '')}"`, '(optional)')}
      ${err}<div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Save this attempt</button></div></form>`;
  };
  function sectionsHtml(test, a = {}) {
    const t = Pr.TESTS[test];
    const num = (id, name, label, s, v) => input(id, label, `name="${name}" type="number" min="${s.min}" max="${s.max}" step="${s.step ?? 1}" inputmode="decimal" value="${v ?? ''}"`, `(${s.min} to ${s.max})`);
    if (!t) return `<label class="achv__label" for="ga-note">Your result, in the test’s own terms<textarea id="ga-note" name="note" class="achv__input achv__textarea" rows="2" maxlength="1000">${esc(a.note ?? '')}</textarea></label><p class="card-uni-note">Altiora hasn’t checked how the ${esc(test)} is scored, so it won’t assume a scale.</p>`;
    return `<div class="achv__form-row">${t.sections.map(s => num(`ga-s-${s.id}`, `s:${s.id}`, s.label, s, a.sections?.[s.id])).join('')}${t.total ? num('ga-total', 'total', 'Total', t.total, a.total) : ''}</div>
      <p class="card-uni-note">${esc(t.note ?? '')} Leave anything you don’t have blank.</p><p class="reqs__meta">${UI.lastCheckedHtml(t.checked)}<span class="reqs__sources">${UI.sourceLinkHtml(t.source)}</span></p>`;
  }
  G.changes.attemptTest = el => { el.closest('form').querySelector('[data-sections]').innerHTML = sectionsHtml(el.value); };
  G.forms.attempt = f => {
    const d = Object.fromEntries(new FormData(f)), id = f.dataset.id, test = d.test ?? f.elements.test.value;
    if (d.date > isoToday()) { G.fail(f, 'That date is in the future. Add a planned sitting in My plan.'); return; }
    const sections = Object.fromEntries(Object.entries(d).filter(([k, v]) => k.startsWith('s:') && v !== '').map(([k, v]) => [k.slice(2), Number(v)]));
    const a = { test, official: d.official === 'yes', date: d.date, version: d.version, weak: d.weak, note: d.note ?? '', total: d.total ? Number(d.total) : null, sections };
    const t = Pr.TESTS[test];
    if (a.total == null && t?.total?.sum?.every(k => sections[k] != null)) a.total = t.total.sum.reduce((x, k) => x + sections[k], 0);
    const bad = Pr.attemptProblems(a);
    if (bad.length) { G.fail(f, bad.join(' ')); return; }
    if (a.total == null && !Object.keys(sections).length && !a.note.trim()) { G.fail(f, 'Add a score or a note.'); return; }
    const ok = id ? AltioraState.updateRecord('attempts', id, a) : AltioraState.addRecord('attempts', a);
    if (!ok) { G.fail(f, 'Check the date and scores.'); return; }
    if (state.mode === 'task') { G.finish(G.taskRoute(), ''); return; }
    renderProgress();
    $('progTests')?.focus();
  };

  /* ─── My progress ─── */
  function trendText(p, subject) {
    const scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [], out = [];
    for (const k of Pr.KINDS) {
      const t = Pr.trend({ entries: p.gradeLog, subject, kind: k.id, scale });
      if (!t) continue;
      const how = !t.steps ? 'The same' : t.graded ? `${t.steps > 0 ? 'Up' : 'Down'} ${G.plural(Math.abs(t.steps), 'grade')}` : `${t.steps > 0 ? 'Up' : 'Down'} ${Math.abs(t.steps)} points`;
      out.push(`<p data-trend="${k.id}"><strong>${esc(k.label)}: ${esc(t.from)} to ${esc(t.to)}.</strong> ${how} between ${esc(G.fmt(t.fromDate))} and ${esc(G.fmt(t.toDate))}.${['assessment', 'working'].includes(k.id) && t.steps > 0 ? ' Real progress. It doesn’t change your prediction: only your teacher can.' : ''}</p>`);
    }
    return out.join('');
  }
  const recordRow = (kind, id, title, meta, desc = '') => `<li class="achv-card"><div><p class="applying-task__label">${esc(title)}</p><p class="achv-card__meta">${esc(meta)}</p>${desc ? `<p class="achv-card__desc">${esc(desc)}</p>` : ''}</div>
    <div class="achv-card__actions">${kind === 'attempts' ? `<button type="button" class="achv-card__btn" data-g="attempt-edit" data-id="${esc(id)}" aria-label="Edit ${esc(title)}, ${esc(meta)}">Edit</button>` : ''}<button type="button" class="achv-card__btn achv-card__btn--del" data-g="record-remove" data-kind="${kind}" data-id="${esc(id)}" aria-label="Remove ${esc(title)}, ${esc(meta)}">Remove</button></div></li>`;
  const STAGE_TEXT = { try: 'First version made. Next: show someone.', feedback: 'You’ve had feedback. Next: fix one thing.', change: 'You’ve changed it. Next: write it up.', reflect: 'Being written up.', done: 'Finished and written up.' };
  let _editing = '';

  function renderProgress() {
    const panel = $('panel-progress'), p = profile();
    if (!panel) return;
    const subjects = [...new Set([...(p.subjects ?? []), ...p.gradeLog.map(e => e.subject)])];
    const pred = p.predictedGrades;
    const predText = s => (pred && typeof pred === 'object' ? pred[s] : '') || '';
    const logged = subjects.filter(s => p.gradeLog.some(e => e.subject === s));
    const tests = [...new Set([...p.attempts.map(a => a.test), ...p.testPlans.map(x => x.test)])];
    const stories = AltioraState.getAchievements().length, edit = p.attempts.find(a => a.id === _editing);
    panel.innerHTML = `
    <div class="applying week">
      <header class="applying__header"><h1 class="applying__title" tabindex="-1">My progress</h1><p class="applying__sub">Your marks, tests and projects over time. Altiora compares like with like, and never predicts a grade.</p></header>
      <section class="applying-section" aria-labelledby="progGrades"><h2 class="applying-section__head" id="progGrades" tabindex="-1">Grades</h2>
        <p class="card-uni-note">${pred ? `Predicted: ${esc(typeof pred === 'object' ? (p.subjects ?? []).map(s => `${s} ${predText(s) || '?'}`).join(', ') : `${pred}${p.qualificationSystem === 'IB' ? ' points' : ''}`)}.` : 'No predicted grades yet. That’s fine.'} ${G.link('t-tool', 'Change predicted grades', 'check')} ${G.link('t-tool', 'What if a grade changed?', 'whatif')}</p>
        ${logged.map(s => { const l = Pr.byDate(p.gradeLog.filter(e => e.subject === s)).reverse(); return `<div class="home-card" data-grade-subject-log="${esc(s)}"><h3 class="home-card__title">${esc(s)}</h3>${trendText(p, s) || '<p>Add another mark of the same kind to see a trend.</p>'}
          ${G.fold(`${G.plural(l.length, 'entry', 'entries')}`, `<ul class="home-list-plain">${l.map(e => recordRow('gradeLog', e.id, `${markText(e)} · ${kindLabel(e.kind)}`, `${G.fmt(e.date)}${e.topic ? ` · ${e.topic}` : ''}`, [e.difficulty ? Pr.DIFFICULTIES.find(d => d.id === e.difficulty)?.label : '', e.feedback].filter(Boolean).join(' · '))).join('')}</ul>`)}</div>`; }).join('')}
        ${G.fold('Add a mark', G.gradeForm('progress'), `data-add-mark${logged.length ? '' : ' open'}`)}
      </section>
      <section class="applying-section" aria-labelledby="progTests"><h2 class="applying-section__head" id="progTests" tabindex="-1">Tests</h2>
        ${tests.map(id => { const sum = Pr.testSummary(p.attempts, id), plan = p.testPlans.find(x => x.test === id), l = Pr.byDate(p.attempts.filter(a => a.test === id)).reverse(); return `<div class="home-card" data-test-log="${esc(id)}"><h3 class="home-card__title">${esc(id)}</h3>
          ${plan ? `<p class="card-uni-note">Your plan: ${esc(AltioraState.TEST_STATUSES.find(s => s.id === plan.status)?.label ?? '')}${plan.targetDate ? `, ${esc(G.fmt(plan.targetDate))}` : ''}</p>` : ''}
          ${sum ? `<p data-test-change>${sum.last.total != null ? `<strong>Latest total ${sum.last.total}.</strong> ` : ''}${sum.change != null ? `${sum.change >= 0 ? '+' : '−'}${Math.abs(sum.change)} since the one before. ` : ''}${sum.sectionChange.length ? `${esc(sum.sectionChange.map(x => `${x.label} ${x.by >= 0 ? '+' : '−'}${Math.abs(x.by)}`).join(', '))}. ` : ''}${sum.missing.length ? `Add ${esc(AltioraCounsel.joinAnd(sum.missing))} to see where the marks are.` : sum.weakest ? `Lowest section: ${esc(sum.weakest)}.` : ''}</p>` : '<p>No attempts yet.</p>'}
          ${l.length ? G.fold(G.plural(l.length, 'attempt'), `<ul class="home-list-plain">${l.map(a => recordRow('attempts', a.id, `${a.total ?? (Object.values(a.sections).join(', ') || 'Note only')} · ${a.official ? 'Official' : 'Practice'}`, `${G.fmt(a.date)}${a.version ? ` · ${a.version}` : ''}`, [Object.entries(a.sections).map(([k, v]) => `${Pr.TESTS[id]?.sections.find(s => s.id === k)?.label ?? k} ${v}`).join(', '), a.weak, a.note].filter(Boolean).join(' · '))).join('')}</ul>`) : ''}</div>`; }).join('')}
        ${edit ? `<h3 class="home-card__title">Edit this attempt</h3>${G.attemptForm(edit)}` : G.fold('Add a practice or official attempt', G.attemptForm({ test: tests[0] }), 'data-add-attempt')}
      </section>
      <section class="applying-section" aria-labelledby="progProjects"><h2 class="applying-section__head" id="progProjects" tabindex="-1">Projects</h2>
        ${p.projects.length ? `<ul class="home-list-plain">${p.projects.map(x => recordRow('projects', x.id, x.title, STAGE_TEXT[x.stage], x.feedback)).join('')}</ul>` : '<p class="card-uni-note">Anything you’ve made or are making counts: a website, a drawing, an experiment, an essay nobody asked for.</p>'}
        ${G.fold('Add something you’ve made', `<form class="achv__form home-card" data-g-form="project">${input('gp-title', 'What is it?', 'name="title" maxlength="120" required')}
          <div class="achv__form-row">${select('gp-field', 'Subject area', opts(Object.entries(CATEGORY_LABEL_MAP).map(([id, label]) => ({ id, label })), plannerFields()[0] ?? '', 'Not sure'), 'name="field"')}
          ${select('gp-stage', 'How far is it?', opts([{ id: 'try', label: 'I’ve made a first version' }, { id: 'feedback', label: 'Someone else has tried it' }, { id: 'change', label: 'I changed it because of them' }], 'try'), 'name="stage"')}</div>${err}
          <div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Add this project</button></div></form>`, 'data-add-project')}
        <p class="card-uni-note">${stories ? `${G.plural(stories, 'entry', 'entries')} in your story bank.` : 'Your story bank is empty.'} ${G.link('t-tool', 'Open my story bank', 'story')}</p>
      </section>
    </div>`;
  }
  G.forms.project = f => {
    const d = Object.fromEntries(new FormData(f));
    if (!AltioraState.addRecord('projects', { ...d, startedOn: isoToday() })) { G.fail(f, 'Give it a name.'); return; }
    renderProgress();
    $('progProjects')?.focus();
  };
  G.acts['record-remove'] = (id, b) => { AltioraState.removeRecord(b.dataset.kind, id); showToast('Removed'); renderProgress(); };
  G.acts['attempt-edit'] = id => { _editing = id; renderProgress(); _editing = ''; $('ga-date')?.focus(); };

  /* ─── The check-in ─── */
  const BLOCKERS = [{ id: '', label: 'Nothing much' }, { id: 'work', label: 'Too much school work' }, { id: 'stuck', label: 'I didn’t know how to start' }, { id: 'waiting', label: 'I was waiting for someone' }, { id: 'exams', label: 'Exams or mocks' }, { id: 'interest', label: 'I lost interest in part of it' }, { id: 'life', label: 'Something else' }];
  let draft = null;      // answers so far
  let revision = null;   // what checkin.js proposed
  let _result = null;
  function freshDraft() {
    const p = G.position();
    return { done: {}, notes: {}, minutes: p.profile.availability.minutes ?? '', blocker: '', reason: p.profile.visitReason ?? '', from: '', to: '' };
  }
  function checkInItems(p) {
    const end = Time.addDays(p.today, 6);
    return p.items.filter(i => Time.isOpen(i) && (i.dueDate <= end || i.started)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 8);
  }
  function renderCheckIn() {
    const panel = $('panel-checkin');
    if (!panel) return;
    if (_result) { panel.innerHTML = resultHtml(); return; }
    if (revision) { panel.innerHTML = revisionHtml(); return; }
    draft = draft ?? freshDraft();
    const p = G.position(), r = AltioraState.getReview(), list = checkInItems(p);
    const doneSince = p.items.filter(i => i.done && (!r.lastOn || i.doneOn >= r.lastOn));
    panel.innerHTML = `
    <div class="applying week">
      <header class="applying__header"><h1 class="applying__title" tabindex="-1">Check in</h1><p class="applying__sub">About two minutes. Skip anything. ${r.lastOn ? `Last reviewed ${esc(G.fmt(r.lastOn))}.` : 'Your first one.'}</p></header>
      <form class="achv__form" data-g-form="checkin">
        ${doneSince.length ? `<p class="card-uni-note">Already finished: ${esc(doneSince.slice(-5).map(i => i.text).join('; '))}.</p>` : ''}
        ${list.length ? `<fieldset class="week-pick"><legend class="home-card__title">What did you finish?</legend>${list.map(i => `<label class="applying-task"><input type="checkbox" class="applying-task__box" data-ci-done="${esc(i.id)}"${draft.done[i.id] ? ' checked' : ''}><span class="applying-task__body"><span class="applying-task__label">${esc(i.text)}</span><span class="applying-task__detail">${i.dueDate < p.today ? 'Late, ' : ''}${esc(G.day(i.dueDate))}</span></span></label>
          <label class="achv__label${draft.done[i.id] ? '' : ' hidden'}" data-ci-note="${esc(i.id)}" for="ci-${esc(i.id)}">${AltioraOutcomes.needsAnswer(i.type) ? `${esc(AltioraOutcomes.OUTCOMES[i.type].ask)}<div class="select-wrap"><select id="ci-${esc(i.id)}" class="achv__select" data-ci-text="${esc(i.id)}">${opts(AltioraOutcomes.OUTCOMES[i.type].options, draft.notes[i.id] ?? AltioraOutcomes.implied(i.type), 'Not said')}</select></div>` : `What came of it? <span class="achv__opt">(optional)</span><input id="ci-${esc(i.id)}" class="achv__input" maxlength="300" data-ci-text="${esc(i.id)}" value="${esc(draft.notes[i.id] ?? '')}">`}</label>`).join('')}</fieldset>` : ''}
        ${select('ciMinutes', 'How much time do you have this week?', G.minutesOptions(draft.minutes === '' ? null : draft.minutes, 'Not sure'), 'data-ci="minutes"')}
        ${select('ciBlocker', 'What got in the way?', opts(BLOCKERS, draft.blocker), 'data-ci="blocker"')}
        <div class="achv__form-row${draft.blocker === 'exams' ? '' : ' hidden'}" data-ci-exams>${input('ciFrom', 'Exams from', `type="date" data-ci="from" value="${esc(draft.from)}"`)}${input('ciTo', 'to', `type="date" data-ci="to" value="${esc(draft.to)}"`)}</div>
        ${select('ciReason', 'What matters most now?', opts(AltioraCounsel.REASONS, draft.reason, 'No change'), 'data-ci="reason"')}
        <p class="card-uni-note">New mark, course or date? ${G.link('t-tool', 'Add a mark', 'progress')} ${G.link('t-tool', 'Change my courses', 'shortlist')} ${G.link('t-tool', 'Change my entry year', 'profile')} Your answers here are kept.</p>
        ${err}
        <div class="home-next__actions"><button type="submit" class="home-next__btn home-next__btn--primary">See my updated week</button>${G.btn('ci-skip', 'Skip this week')}</div>
      </form></div>`;
  }
  document.addEventListener('change', e => {
    const el = e.target;
    if (state.mode !== 'checkin' || !draft) return;
    if (el.dataset.ciDone) { draft.done[el.dataset.ciDone] = el.checked; document.querySelector(`[data-ci-note="${CSS.escape(el.dataset.ciDone)}"]`)?.classList.toggle('hidden', !el.checked); }
    if (el.dataset.ciText) draft.notes[el.dataset.ciText] = el.value;
    if (el.dataset.ci) { draft[el.dataset.ci] = el.dataset.ci === 'minutes' && el.value !== '' ? Number(el.value) : el.value; if (el.dataset.ci === 'blocker') document.querySelector('[data-ci-exams]')?.classList.toggle('hidden', el.value !== 'exams'); }
  });
  // Finished in the check-in: the same record, with the same answer, as finishing it on its own page.
  function finishItem(it, said, today) {
    const asks = AltioraOutcomes.needsAnswer(it.type), outcome = asks ? said || AltioraOutcomes.implied(it.type) : '', o = AltioraOutcomes.option(it.type, outcome);
    if (o?.again) { AltioraState.updatePlanItem(it.id, AltioraOutcomes.reopen(it, o, today)); return; }
    AltioraState.updatePlanItem(it.id, { done: true, doneOn: today, outcome, data: !asks && said ? { ...it.data, note: said } : it.data });
    if (outcome) G.applyEffects(AltioraOutcomes.effects(it, outcome, { today, entryYear: planningContext().entryYear }).filter(e => e.do !== 'go').map(e => ({ ...e, not: it.id })));
  }
  G.forms.checkin = f => {
    if (draft.blocker === 'exams' && (draft.from || draft.to) && !(draft.from && draft.to && draft.from <= draft.to)) { G.fail(f, 'Give both exam dates, the start before the end.'); return; }
    const before = G.position(), today = before.today, r = AltioraState.getReview();
    // The answers that are facts are saved now: they stay true whatever plan is chosen.
    G.quiet(() => {
      for (const [id, on] of Object.entries(draft.done)) if (on) { const it = G.item(id); if (it && !it.done) finishItem(it, draft.notes[id], today); }
      if (draft.blocker === 'stuck') before.items.filter(i => Time.isOpen(i) && i.dueDate <= today && !draft.done[i.id]).forEach(i => AltioraState.updatePlanItem(i.id, { data: { ...i.data, small: 'yes' } }));
      if (draft.reason) AltioraState.setProfile({ visitReason: draft.reason });
      if (draft.blocker === 'exams' && draft.from) AltioraState.setAvailability({ blocks: [...before.profile.availability.blocks, { kind: 'exams', title: '', from: draft.from, to: draft.to }] });
    });
    const p = G.position(), started = p.items.map(i => i.addedOn).sort()[0] ?? today, minutes = draft.minutes === '' ? null : draft.minutes;
    revision = { ...Check.propose({ items: p.items, wanted: p.advice.wanted, today, minutes, blocks: p.profile.availability.blocks, away: Time.daysBetween(r.lastOn || started, today) }), before: p.items, minutes, urgent: Time.urgent(p.entries, today), refused: new Set() };
    renderCheckIn();
    window.scrollTo(0, 0);
    document.querySelector('#panel-checkin h1')?.focus({ preventScroll: true });
  };
  function revisionHtml() {
    const v = revision, p = G.position();
    const pick = (t, text, note) => `<label class="applying-task"><input type="checkbox" class="applying-task__box" data-ci-accept="${esc(t.key)}"${v.refused.has(t.key) ? '' : ' checked'}><span class="applying-task__body"><span class="applying-task__label">${esc(t.text)}</span><span class="applying-task__detail">${esc([text, note].filter(Boolean).join(' '))}</span></span></label>`;
    const group = (id, title, list, body) => (list.length ? `<fieldset class="week-pick" data-group="${id}"><legend class="home-card__title">${title} (${list.length})</legend>${body}</fieldset>` : '');
    const l = v.load;
    return `<div class="applying week"><header class="applying__header"><h1 class="applying__title" tabindex="-1">Your suggested week</h1><p class="applying__sub" data-ci-summary>${esc(v.summary)}</p></header>
      <p class="card-uni-note">${l.planned ? G.mins(l.planned) : 'Nothing'} planned${v.minutes == null ? '' : `, ${v.minutes ? G.mins(v.minutes) : 'no time'} available`}. Untick any change you don’t want. Nothing is saved yet.</p>
      ${v.urgent.length ? `<section class="week-dates"><h2 class="applying-section__head">Close dates</h2><ul class="home-list-plain">${v.urgent.map(e => G.dateRow(e, p)).join('')}</ul></section>` : ''}
      ${group('moved', 'Moved', v.moved, v.moved.map(t => pick(t, `${G.day(t.from)} to ${G.day(t.dueDate)}.`, t.reason)).join(''))}
      ${group('added', 'Added', v.added, v.added.map(t => pick(t, `${G.day(t.dueDate)}${t.minutes ? `, ${G.mins(t.minutes)}` : ''}.`, '')).join(''))}
      ${v.paused.length > 3 ? G.fold(`Paused (${v.paused.length})`, v.paused.map(t => pick(t, '', t.reason)).join(''), 'data-ci-paused') : group('paused', 'Paused', v.paused, v.paused.map(t => pick(t, '', t.reason)).join(''))}
      ${v.kept.length ? `<section data-group="kept"><h2 class="home-card__title">Kept (${v.kept.length})</h2><ul class="reqs__items">${v.kept.map(t => `<li>${esc(t.text)} · ${esc(G.day(t.dueDate))}${t.reason ? `. ${esc(t.reason)}` : ''}</li>`).join('')}</ul></section>` : ''}
      ${adviceLabelHtml(G.BASIS)}
      <div class="home-next__actions">${G.btn('ci-accept', 'Use this plan', { primary: true })}${G.btn('ci-keep', 'Keep my old plan')}${G.btn('ci-back', 'Change my answers')}</div></div>`;
  }
  document.addEventListener('change', e => { const k = e.target.dataset?.ciAccept; if (k && revision) { if (e.target.checked) revision.refused.delete(k); else revision.refused.add(k); } });
  function saveRevision(accept) {
    const v = revision, today = isoToday(), old = new Map(v.before.map(i => [i.key, i]));
    let items = v.before;
    if (accept) items = v.items.map(i => (!v.refused.has(i.key) ? i : old.get(i.key) ? { ...old.get(i.key), pinned: true } : { ...i, status: 'paused' }));
    const label = accept ? 'Your check-in' : 'Your check-in (plan kept)';
    const ok = G.quiet(() => AltioraState.revisePlan({ planItems: items, label, today, minutes: v.minutes, review: { nextOn: v.nextOn, blocker: BLOCKERS.find(b => b.id === draft.blocker && b.id)?.label ?? '', summary: accept ? v.summary : 'Kept the plan as it was.' } }));
    if (!ok) { showToast('Couldn’t save that. Your plan is unchanged.'); return; }
    _result = { accept, nextOn: v.nextOn };
    revision = null; draft = null;
    renderCheckIn();
    window.scrollTo(0, 0);
    document.querySelector('#panel-checkin h1')?.focus({ preventScroll: true });
  }
  function resultHtml() {
    const p = G.position(), week = Time.view(p.entries, 'week', p.today).dated;
    return `<div class="applying week"><header class="applying__header"><h1 class="applying__title" tabindex="-1">${_result.accept ? 'Your week is updated' : 'Your plan stays as it was'}</h1><p class="applying__sub">Next check-in: ${esc(G.day(_result.nextOn))}.</p></header>
      ${week.length ? `<ul class="reqs__items" data-ci-week>${week.map(e => `<li><strong>${esc(G.day(e.date))}</strong> ${esc(e.title)}</li>`).join('')}</ul>` : '<p>Nothing is planned for this week.</p>'}
      <div class="home-next__actions">${G.btn('go-home', 'Go to this week', { primary: true })}<button type="button" class="home-next__btn" data-g="checkin-export">Add the check-in to my calendar</button>${AltioraState.getReview().undo ? G.btn('undo', 'Undo this') : ''}</div>
      <p class="card-uni-note">Altiora can’t remind you. It looks at your plan again when you open it.</p></div>`;
  }
  Object.assign(G.acts, {
    'ci-accept': () => saveRevision(true), 'ci-keep': () => saveRevision(false),
    'ci-back': () => { revision = null; renderCheckIn(); },
    'ci-skip': () => { const on = Time.addDays(isoToday(), Check.RULES.everyDays); AltioraState.setNextCheckIn(on); draft = null; showToast(`Skipped. Next check-in ${G.day(on)}`); G.go('home'); },
  });
  const undo = G.acts.undo;
  G.acts.undo = () => { const here = state.mode === 'checkin'; _result = null; undo(); if (here) G.go('home'); };
  const toCheckIn = G.acts['go-checkin'];
  G.acts['go-checkin'] = () => { _result = null; revision = null; toCheckIn(); };

  /* ─── What if? ─── */
  let wi = null;
  const codes = (p) => ({ studentCodes: tagsFromProfile(p), studentHLCodes: hlTagsFromProfile(p) });
  const compare = (p, c) => AltioraTargetComparison.compareTarget({ profile: p, target: c, records: courseRequirementRecords(c), ...codes(p) });
  const withResult = (p, c) => ({ id: c.id, name: courseShortLabel(c), result: compare(p, c) });
  function whatIfProfile(p) {
    const subjects = p.subjects.filter(s => !wi.drop.has(s)).concat(wi.add ? [wi.add] : []);
    const pred = p.predictedGrades;
    const predictedGrades = p.qualificationSystem === 'IB' ? (wi.total || pred)
      : pred && typeof pred === 'object' || Object.keys(wi.grades).length ? Object.fromEntries(subjects.map(s => [s, wi.grades[s] ?? (pred && typeof pred === 'object' ? pred[s] : undefined)]).filter(([, g]) => g)) : pred;
    return { ...p, subjects, predictedGrades };
  }
  const GRADE_WORD = { short: 'Above your grades', close: 'Close', meets: 'Grades met', unknown: 'Can’t compare' };
  function renderWhatIf() {
    const panel = $('panel-whatif'), p = profile();
    if (!panel) return;
    wi = wi ?? { drop: new Set(), add: '', grades: {}, total: '' };
    const all = Object.keys(qualificationMappings[p.qualificationSystem]?.subjects ?? {}), have = p.subjects ?? [], scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [], ib = p.qualificationSystem === 'IB', perSubject = ['UK_A_Level', 'SG_A_Level', 'HK_DSE'].includes(p.qualificationSystem);
    const pred = p.predictedGrades && typeof p.predictedGrades === 'object' ? p.predictedGrades : {};
    const next = whatIfProfile({ ...p, subjects: have }), changed = wi.drop.size || wi.add || Object.keys(wi.grades).length || wi.total;
    const saved = savedCourses(), fields = plannerFields();
    let out = '<p class="home-card__muted">Change something above to see what it would do.</p>';
    if (changed) {
      const eff = AltioraCounsel.whatIf({ before: saved.map(c => withResult({ ...p, subjects: have }, c)), after: saved.map(c => withResult(next, c)) });
      const pool = courses.filter(c => (fields.length ? fields.includes(c.category) : true) && !saved.some(s => s.id === c.id));
      const miss = who => new Map(pool.map(c => [c.id, AltioraCounsel.readTarget(withResult(who, c)).subject.map(x => x.gap.name)]));
      const was = miss({ ...p, subjects: have }), now = miss(next);
      const closed = pool.filter(c => now.get(c.id).length > was.get(c.id).length), opened = pool.filter(c => now.get(c.id).length < was.get(c.id).length);
      const names = l => `${l.slice(0, 8).map(c => courseShortLabel(c)).join('; ')}${l.length > 8 ? `; and ${l.length - 8} more` : ''}`;
      out = `${eff.length ? `<ul class="home-list-plain">${eff.map(e => `<li class="achv-card" data-whatif="${esc(e.id)}"><div><p class="applying-task__label">${esc(e.name)}</p><p class="achv-card__meta">Grades: ${GRADE_WORD[e.before.grade]}${e.after.grade !== e.before.grade ? ` → <strong>${GRADE_WORD[e.after.grade]}</strong>` : ', no change'}</p>
          ${e.after.missing.length ? `<p class="achv-card__desc">Lists a subject you wouldn’t have: ${esc(e.after.missing.join(', '))}.</p>` : e.before.missing.length ? '<p class="achv-card__desc">You’d now have every subject it lists.</p>' : ''}
          <p class="reqs__meta">${UI.statusBadgeHtml(e.sure ? 'verified' : 'partial')}</p></div></li>`).join('')}</ul>` : ''}
        ${wi.drop.size || wi.add ? `<div class="home-card" data-whatif-pool><h3 class="home-card__title">${fields.length ? `Other ${esc(fields.map(f => CATEGORY_LABEL_MAP[f]).join(' and '))} courses` : 'All other courses on Altiora'}</h3>
          <p><strong>${closed.length} would list a subject you wouldn’t have.</strong> ${closed.length ? esc(names(closed)) : ''}</p>${opened.length ? `<p><strong>${opened.length} you’d gain the subjects for.</strong> ${esc(names(opened))}</p>` : ''}</div>` : ''}
        <p class="card-uni-note">Set against ${esc(AltioraState.getProfile().entryYear ? 'the requirements Altiora has, which may be for an earlier entry year' : 'the requirements Altiora has')}. Some are only partly checked. Ask your school before changing a subject.</p>
        <div class="home-next__actions">${G.btn('wi-reset', 'Start again')}</div>`;
    }
    panel.innerHTML = `
    <div class="applying week"><header class="applying__header"><h1 class="applying__title" tabindex="-1">What if?</h1><p class="applying__sub">Try a subject or grade change on real courses. Nothing here is saved.</p></header>
      ${have.length ? `<fieldset class="week-pick"><legend class="home-card__title">Your subjects</legend>${have.map((s, i) => `<div class="week-whatif"><label class="applying-task"><input type="checkbox" class="applying-task__box" data-wi-drop="${esc(s)}"${wi.drop.has(s) ? ' checked' : ''}><span class="applying-task__body"><span class="applying-task__label">Drop ${esc(s)}</span></span></label>
        ${perSubject && !wi.drop.has(s) ? select(`wi-${i}`, `${s}: predicted`, opts(scale.map(g => ({ id: g, label: g })), wi.grades[s] ?? pred[s] ?? '', 'Not set'), `data-wi-grade="${esc(s)}"`) : ''}</div>`).join('')}</fieldset>`
      : `<p>Add the subjects you’re thinking of first. You can change them at any time.</p><div class="home-next__actions">${G.btn('t-tool', 'Choose subjects', { id: 'check', primary: true })}${G.btn('t-tool', 'See what fields need', { id: 'plan' })}</div>`}
      <div class="achv__form-row">${select('wiAdd', 'Add a subject', opts(all.filter(s => !have.includes(s)).map(s => ({ id: s, label: s })), wi.add, 'None'), 'data-wi-add')}
        ${ib ? input('wiTotal', 'Predicted total', `type="number" min="24" max="45" data-wi-total value="${esc(wi.total)}"`) : ''}</div>
      <section aria-live="polite" data-whatif-result><h2 class="applying-section__head">What it would do</h2>${out}</section></div>`;
  }
  document.addEventListener('change', e => {
    const el = e.target, d = el.dataset ?? {};
    if (state.mode !== 'whatif' || !wi) return;
    if (d.wiDrop) { if (el.checked) wi.drop.add(d.wiDrop); else wi.drop.delete(d.wiDrop); }
    else if (d.wiGrade) wi.grades[d.wiGrade] = el.value;
    else if ('wiAdd' in d) wi.add = el.value;
    else if ('wiTotal' in d) wi.total = Number(el.value) >= 24 && Number(el.value) <= 45 ? el.value : '';
    else return;
    const id = el.id, drop = d.wiDrop;
    renderWhatIf();
    (id ? $(id) : document.querySelector(`[data-wi-drop="${CSS.escape(drop)}"]`))?.focus();
  });
  G.acts['wi-reset'] = () => { wi = null; renderWhatIf(); };

  /* ─── The first questions ─── */
  const REASON_NOTE = { undecided: 'Start with something to try.', subjects: 'See what each choice keeps open.', courses: 'Compare real courses and grades.', improve: 'Find what to work on first.', deadline: 'The short way in. Straight to your dates.', other: 'We’ll start with a general week.' };
  G.showReason = () => {
    $('reasonCards').innerHTML = AltioraCounsel.REASONS.map(r => `<button type="button" class="stage-card" role="listitem" data-g="reason" data-id="${r.id}"><span class="stage-card__title">${esc(r.label)}</span><span class="stage-card__desc">${esc(REASON_NOTE[r.id])}</span></button>`).join('');
    showEntryScreen('reasonSelect');
    markRoute({ v: 'reason' });
  };
  G.acts.reason = id => { AltioraState.setProfile({ visitReason: id }); afterReason(); };
  G.showEntry = () => {
    const c = planningContext(), y = c.suggestedEntry;
    const card = (id, title, note) => `<button type="button" class="stage-card stage-card--year" role="listitem" data-g="entry" data-id="${id}"><span class="stage-card__title">${esc(title)}</span><span class="stage-card__desc">${esc(note)}</span></button>`;
    $('entrySub').textContent = `Most students in ${c.profile.yearGroup} would start in ${y}. Some dates and requirements depend on it.`;
    $('entryCards').innerHTML = card(y, `${y}`, 'Suggested from your year group') + card(y + 1, `${y + 1}`, 'A gap year, or an extra year at school') + card('unsure', 'I’m not sure', 'Fine. Altiora won’t assume a year.');
    showEntryScreen('entrySelect');
    markRoute({ v: 'entry' });
  };
  G.acts.entry = id => { AltioraState.setEntryYear(id === 'unsure' ? 'unsure' : Number(id)); afterEntry(); };

  /* ─── Profile: entry year and time (inserted by renderProfilePanel) ─── */
  G.profileTimeHtml = () => {
    const c = planningContext(), p = c.profile, base = c.suggestedEntry ?? new Date().getFullYear() + 1, te = AltioraState.getState().targetEntry;
    const years = [...new Set([base - 1, base, base + 1, base + 2, ...(p.entryYear ? [p.entryYear] : [])])].sort();
    const list = years.map(y => ({ id: String(y), label: `${y}${y === c.suggestedEntry ? ' (suggested from your year group)' : ''}` })).concat([{ id: 'unsure', label: 'I’m not sure' }]);
    return `<section class="applying-section" aria-labelledby="pfEntryHead"><h2 id="pfEntryHead" class="plan-keep__head">When you’d start, and the time you have</h2>
      <div class="achv__form-row">${select('pfEntry', 'Entry year', opts(list, p.entryUnsure ? 'unsure' : String(c.entryYear ?? '')), 'data-g-change="entryYear"')}
      ${select('pfReason', 'What you came to work out', opts(AltioraCounsel.REASONS, p.visitReason ?? '', 'Not set'), 'data-g-change="visitReason"')}</div>
      ${savedCourses().length ? G.fold('A different entry year for one course', `<p class="card-uni-note">For example, if one application is for after a gap year.</p><div class="achv__form-row">${savedCourses().map((x, i) => select(`pfTe${i}`, courseShortLabel(x), opts(years.map(y => ({ id: String(y), label: String(y) })), te[x.id] ? String(te[x.id]) : '', 'Same as above'), `data-g-change="targetEntry" data-id="${esc(x.id)}"`)).join('')}</div>`, 'data-entry-each') : ''}
      <div data-time>${G.availabilityHtml({ profile: p }, 'profile')}</div></section>`;
  };
  G.changes.entryYear = el => { AltioraState.setEntryYear(el.value === 'unsure' ? 'unsure' : Number(el.value)); };
  G.changes.visitReason = el => { AltioraState.setProfile({ visitReason: el.value || null }); };
  G.changes.targetEntry = el => { AltioraState.setTargetEntry(el.dataset.id, el.value ? Number(el.value) : null); };

  Object.assign(G.views, { progress: renderProgress, checkin: renderCheckIn, whatif: renderWhatIf });
})();
