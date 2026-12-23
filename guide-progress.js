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

/* global $, finishOnboarding, esc, state, courses, savedCourses, courseShortLabel, assessorFor, assessmentLabelHtml, assessmentTextHtml, plannerFields,
   qualificationMappings, adviceLabelHtml, profileOptions, showToast, isoToday, planningContext, showEntryScreen, afterReason, CARD_CHEVRON_ICON, showWorkspaceHome, markRoute, CATEGORY_LABEL_MAP,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraProgress, AltioraCheckIn, AltioraTrustUI, AltioraOutcomes, AltioraActivities, AltioraProjects, applyProfileSystem, AltioraGuide */
(() => {
  const G = AltioraGuide, Time = AltioraTimeline, Pr = AltioraProgress, UI = AltioraTrustUI, Check = AltioraCheckIn, Acts = AltioraActivities, Proj = AltioraProjects;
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
        ${select(id('grade'), 'Grade', opts(scale.map(g => ({ id: g, label: g })), '', 'No grade'), 'name="grade"')}
      </div>
      ${input(id('topic'), 'Topic', 'name="topic" maxlength="120"', '(optional)')}
      ${select(id('difficulty'), 'What made it hard?', opts(Pr.DIFFICULTIES, '', 'Nothing in particular, or not sure'), 'name="difficulty"', '(this changes your next step)')}
      <details class="card-uni-info" data-mark-more><summary>Add a score, date or comment ${CARD_CHEVRON_ICON}</summary><div class="card-uni-info__body">
      <div class="achv__form-row">
        ${select(id('kind'), 'What kind?', opts(Pr.KINDS, 'assessment'), 'name="kind" data-g-change="gradeKind"')}
        ${input(id('date'), 'Date', `name="date" type="date" value="${isoToday()}" required`)}
      </div>
      <div class="achv__form-row">
        ${input(id('score'), 'Score', 'name="score" type="number" min="0" step="any" inputmode="decimal"', '(optional)')}
        ${input(id('outOf'), 'Out of', 'name="outOf" type="number" min="1" step="any" inputmode="decimal"')}
      </div>
      <label class="achv__label" for="${id('feedback')}">What your teacher said <span class="achv__opt">(optional)</span><textarea id="${id('feedback')}" name="feedback" class="achv__input achv__textarea" rows="2" maxlength="1000"></textarea></label>
      ${input(id('review'), 'Look at it again on', `name="review" type="date" min="${isoToday()}"`, '(optional)')}
      </div></details>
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
      ${input('ga-weak', 'Topics that went worst', `name="weak" maxlength="200" value="${esc(a.weak ?? '')}"`, '(optional, with commas between them)')}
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
  let _editing = '', _ideas = '', _open = '';
  const fields = () => Object.entries(CATEGORY_LABEL_MAP).map(([id, label]) => ({ id, label }));

  // The student's own target score for a test. A number they chose: nothing here says what it leads to.
  const goalForm = (id, plan) => { const t = Pr.TESTS[id]?.total; return t ? `<form class="achv__form" data-g-form="goal" novalidate data-id="${esc(id)}"><div class="achv__form-row">${input(`gt-${id}`, 'Your own target', `name="target" type="number" min="${t.min}" max="${t.max}" step="${t.step ?? 1}" inputmode="numeric" value="${plan?.target ?? ''}"`, '(optional)')}</div>${err}
    <div class="achv__form-actions"><button type="submit" class="fo-btn" aria-label="Save my ${esc(id)} target">Save my target</button></div><p class="card-uni-note">You choose this. Reaching a score doesn’t guarantee a place anywhere.</p></form>` : ''; };
  G.forms.goal = f => {
    const id = f.dataset.id, v = f.elements.target.value, t = Pr.TESTS[id].total, n = v === '' ? null : Number(v), plan = profile().testPlans.find(x => x.test === id);
    if (n != null && !Pr.onScale(n, t)) { G.fail(f, `Use a score from ${t.min} to ${t.max}${t.step ? `, in steps of ${t.step}` : ''}.`); return; }
    if (!plan) AltioraState.setTestPlan(id, 'planned', '');
    AltioraState.updateTestPlan((plan ?? profile().testPlans.find(x => x.test === id)).id, { target: n });
    showToast(n == null ? 'Target removed' : 'Target saved');
    renderProgress();
    $(`gt-${id}`)?.focus();
  };
  // What a test's history says: like with like, topics in the student's own words.
  function testText(p, id, sum, plan) {
    if (!sum) return '<p>No attempts yet.</p>';
    const kind = sum.last.official ? 'official' : 'practice', seen = Pr.testFindings({ attempts: p.attempts, items: AltioraState.getPlanItems(), test: id }), names = seen.topics.slice(0, 3).map(x => `${x.name}${x.times > 1 ? ` (${x.times} times)` : ''}`);
    return `<p data-test-change>${sum.last.total != null ? `<strong>Latest ${kind} total ${sum.last.total}.</strong> ` : ''}${sum.change != null ? `${sum.change >= 0 ? '+' : '−'}${Math.abs(sum.change)} since the ${kind} score before. ` : ''}${sum.sectionChange.length ? `${esc(sum.sectionChange.map(x => `${x.label} ${x.by >= 0 ? '+' : '−'}${Math.abs(x.by)}`).join(', '))}. ` : ''}${sum.missing.length ? `Add ${esc(AltioraCounsel.joinAnd(sum.missing))} to see where the marks are.` : sum.weakest ? `Lowest section: ${esc(sum.weakest)}.` : ''}</p>
      ${names.length ? `<p class="card-uni-note" data-test-topics>Topics you’ve named: ${esc(names.join(', '))}.</p>` : ''}${plan?.target != null && sum.last.total != null ? `<p class="card-uni-note" data-test-goal>${sum.last.total >= plan.target ? `At or above the target you set (${plan.target})${sum.last.official ? '' : ', in practice'}.` : `${plan.target - sum.last.total} below the target you set (${plan.target}).`}</p>` : ''}`;
  }

  /* ─── Projects ─── */
  function projectCard(x, todo) {
    const n = Proj.next(x), done = x.milestones.filter(m => m.doneOn).length, it = n && AltioraState.getPlanItems().find(i => i.key === `project:${x.id}:${n.id}` && Time.isOpen(i)), story = AltioraState.getAchievements().some(a => a.id === x.story), name = esc(x.title);
    const now = x.pausedOn ? `Resting since ${G.fmt(x.pausedOn)}.` : Proj.STAGES.find(s => s.id === x.stage)?.now ?? '';
    return `<li class="home-card" data-project="${esc(x.id)}"><h3 class="home-card__title">${name}</h3>
      <p class="achv-card__meta">${esc([now, x.milestones.length ? `${done} of ${G.plural(x.milestones.length, 'part')} done.` : ''].filter(Boolean).join(' '))}</p>
      ${x.goal ? `<p class="card-uni-note"><strong>What it’s for:</strong> ${esc(x.goal)}</p>` : ''}${n ? `<p data-project-next><strong>Next:</strong> ${esc(n.text)}.</p>` : ''}
      <div class="home-next__actions">${it ? G.btn('task', 'Open this step', { id: it.id, label: `Open the next step of ${x.title}` }) : n && todo.has(`project:${x.id}`) ? G.btn('advice', 'Open this step', { id: `project:${x.id}`, label: `Open the next step of ${x.title}` }) : ''}${n ? '' : G.btn('project-resume', x.stage === 'done' ? 'Take it further' : 'Pick it up again', { id: x.id, label: `${x.stage === 'done' ? 'Take' : 'Pick up'} ${x.title} ${x.stage === 'done' ? 'further' : 'again'}` })}${story || (x.stage === 'idea' && !x.log.length) ? '' : G.btn('project-story', 'Save to my story bank', { id: x.id, label: `Save ${x.title} to my story bank` })}</div>
      ${story ? '<p class="card-uni-note">In your story bank.</p>' : ''}
      ${x.log.length || x.feedback || x.change || x.reflection ? G.fold('What you’ve recorded', `<ul class="reqs__items">${[...x.log].reverse().map(l => `<li><strong>${esc(Proj.LOG.find(k => k.id === l.kind)?.label ?? '')}</strong>, ${esc(G.fmt(l.on))}${l.text ? `: ${esc(l.text)}` : ''}</li>`).join('')}${[['Feedback', x.feedback], ['Changed', x.change], ['What you learned', x.reflection]].filter(r => r[1]).map(r => `<li><strong>${r[0]}</strong>: ${esc(r[1])}</li>`).join('')}</ul>`) : ''}
      ${G.fold(`Change the aim or the parts`, projectForm(x), `data-project-edit${_open === x.id ? ' open' : ''}`)}</li>`;
  }
  // The same record the steps write to. Only a name is needed: everything else can wait, or never be filled in.
  function projectForm(x) {
    const id = k => `pe-${k}-${x.id}`, rows = [...x.milestones, ...(x.milestones.length < AltioraState.MAX_MILESTONES ? [{ id: '', text: '', date: '' }] : [])];
    return `<form class="achv__form" data-g-form="projectEdit" data-id="${esc(x.id)}">${input(id('title'), 'Name', `name="title" maxlength="120" required value="${esc(x.title)}"`)}
      <label class="achv__label" for="${id('goal')}">What it’s for<textarea id="${id('goal')}" name="goal" class="achv__input achv__textarea" rows="2" maxlength="300">${esc(x.goal)}</textarea></label>
      <label class="achv__label" for="${id('outcome')}">What finished would look like<textarea id="${id('outcome')}" name="outcome" class="achv__input achv__textarea" rows="2" maxlength="300">${esc(x.outcome)}</textarea></label>
      <div class="achv__form-row">${select(id('kind'), 'What kind?', opts(Proj.KINDS, Proj.kindOf(x)), 'name="kind"')}${select(id('stage'), 'How far is it?', opts(Proj.STAGES, x.stage), 'name="stage"')}</div>
      <fieldset class="share-fieldset"><legend class="achv__label">Parts, in order <span class="achv__opt">(a date is optional, and puts the part in My plan)</span></legend>
      ${rows.map((m, i) => `<div class="achv__form-row"><input type="hidden" name="mid" value="${esc(m.id)}">${input(id(`m${i}`), m.id ? `Part ${i + 1}${m.doneOn ? ' (done)' : ''}` : 'Add a part', `name="mtext" maxlength="200" value="${esc(m.text)}"`)}${input(id(`d${i}`), 'By', `name="mdate" type="date" value="${esc(m.date)}"`)}</div>`).join('')}
      <p class="card-uni-note">Clear a part’s name to remove it.</p></fieldset>
      ${err}<div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Save changes</button>${x.pausedOn || x.stage === 'done' ? '' : `<button type="button" class="fo-btn" data-g="project-rest" data-id="${esc(x.id)}">Rest it for now</button>`}<button type="button" class="fo-btn" data-g="record-remove" data-kind="projects" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">Remove</button></div></form>`;
  }
  G.forms.projectEdit = f => {
    const x = profile().projects.find(p => p.id === f.dataset.id), d = new FormData(f), ids = d.getAll('mid'), dates = d.getAll('mdate');
    if (!x) return;
    if (!String(d.get('title')).trim()) { G.fail(f, 'Give it a name.'); return; }
    const milestones = d.getAll('mtext').map((text, i) => ({ ...(x.milestones.find(m => m.id === ids[i]) ?? {}), text: String(text), date: dates[i] })).filter(m => m.text.trim()), stage = d.get('stage');
    AltioraState.updateRecord('projects', x.id, { title: d.get('title'), goal: d.get('goal'), outcome: d.get('outcome'), kind: d.get('kind'), stage, milestones, endedOn: stage === 'done' ? x.endedOn || isoToday() : '' });
    _open = x.id;
    showToast('Saved');
    renderProgress();
    _open = '';
    document.querySelector(`[data-project="${CSS.escape(x.id)}"] [data-project-edit] summary`)?.focus();
  };
  // Ideas from the library, for a student who wants to look for themselves.
  function ideasHtml(p) {
    const f = _ideas || plannerFields()[0] || p.projects[0]?.field || fields()[0].id, F = Acts.FIELDS[f], have = new Set(p.projects.map(x => x.activity));
    const level = (id, list) => `<h3 class="home-card__title">${esc(Acts.LEVELS.find(l => l.id === id).label)}</h3>${list}`;
    return `${select('gi-field', 'Subject area', opts(fields(), f), 'data-g-change="ideaField"')}
      ${level('explore', `<ul class="home-list-plain">${F.activities.map(a => `<li data-idea="${a.id}">${G.fold(`${esc(a.title)} <span class="achv__opt">(${G.mins(a.minutes)})</span>`, `<ol class="reqs__items week-steps">${a.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="card-uni-note"><strong>What you’ll have:</strong> ${esc(a.output)}</p>`)}</li>`).join('')}</ul>`)}
      ${['develop', 'extend'].map(l => level(l, `<ul class="home-list-plain">${F.projects.filter(a => a.level === l).map(a => `<li data-idea="${a.id}">${G.fold(esc(a.title), `${G.projectIdeaHtml(a)}<div class="home-next__actions">${have.has(a.id) ? '<span class="reqs__date">Already in your projects</span>' : G.btn('idea-start', 'Start this', { id: a.id, label: `Start this: ${a.title}` })}</div>`)}</li>`).join('')}</ul>`)).join('')}
      <p class="card-uni-note">Ideas, not requirements. One taken a long way teaches more than several begun.</p>`;
  }
  G.changes.ideaField = el => { _ideas = el.value; const b = el.closest('.card-uni-info__body'); if (b) { b.innerHTML = ideasHtml(profile()); $('gi-field')?.focus(); } const o = document.querySelector('[data-places] .card-uni-info__body'); if (o) o.innerHTML = G.opportunitiesHtml(_ideas); };

  function renderProgress() {
    const panel = $('panel-progress'), p = profile();
    if (!panel) return;
    const subjects = [...new Set([...(p.subjects ?? []), ...p.gradeLog.map(e => e.subject)])];
    const todo = p.projects.length ? new Set(G.position().advice.all.map(c => c.key)) : new Set();   // advice there is a step for, planned yet or not
    const pred = p.predictedGrades;
    const predText = s => (pred && typeof pred === 'object' ? pred[s] : '') || '';
    const logged = subjects.filter(s => p.gradeLog.some(e => e.subject === s));
    const tests = [...new Set([...p.attempts.map(a => a.test), ...p.testPlans.map(x => x.test)])];
    const stories = AltioraState.getAchievements().length, edit = p.attempts.find(a => a.id === _editing);
    const here = G.nextHereHtml('progress');
    panel.innerHTML = `
    <div class="applying week">
      <header class="applying__header"><h1 class="applying__title" tabindex="-1">My progress</h1><p class="applying__sub">Your marks, tests and projects over time. Altiora compares like with like, and never predicts a grade.</p></header>
      ${here}
      <section class="applying-section" aria-labelledby="progGrades"><h2 class="applying-section__head" id="progGrades" tabindex="-1">Grades</h2>
        <p class="card-uni-note">${pred ? `Predicted: ${esc(typeof pred === 'object' ? (p.subjects ?? []).map(s => `${s} ${predText(s) || '?'}`).join(', ') : `${pred}${p.qualificationSystem === 'IB' ? ' points' : ''}`)}.` : 'No predicted grades yet. That’s fine.'} ${G.link('t-tool', 'Change predicted grades', 'check')} ${G.link('t-tool', 'What if a grade changed?', 'whatif')}</p>
        ${logged.map(s => { const l = Pr.byDate(p.gradeLog.filter(e => e.subject === s)).reverse(); return `<div class="home-card" data-grade-subject-log="${esc(s)}"><h3 class="home-card__title">${esc(s)}</h3>${trendText(p, s) || '<p>Add another mark of the same kind to see a trend.</p>'}
          ${G.fold(`${G.plural(l.length, 'entry', 'entries')}`, `<ul class="home-list-plain">${l.map(e => recordRow('gradeLog', e.id, `${markText(e)} · ${kindLabel(e.kind)}`, `${G.fmt(e.date)}${e.topic ? ` · ${e.topic}` : ''}`, [e.difficulty ? Pr.DIFFICULTIES.find(d => d.id === e.difficulty)?.label : '', e.feedback].filter(Boolean).join(' · '))).join('')}</ul>`)}</div>`; }).join('')}
        ${G.fold('Add a mark', G.gradeForm('progress'), `data-add-mark${logged.length || here ? '' : ' open'}`)}
      </section>
      <section class="applying-section" aria-labelledby="progTests"><h2 class="applying-section__head" id="progTests" tabindex="-1">Tests</h2>
        ${tests.map(id => { const sum = Pr.testSummary(p.attempts, id), plan = p.testPlans.find(x => x.test === id), l = Pr.byDate(p.attempts.filter(a => a.test === id)).reverse(); return `<div class="home-card" data-test-log="${esc(id)}"><h3 class="home-card__title">${esc(id)}</h3>
          ${plan ? `<p class="card-uni-note">Your plan: ${esc(AltioraState.TEST_STATUSES.find(s => s.id === plan.status)?.label ?? '')}${plan.targetDate ? `, ${esc(G.fmt(plan.targetDate))}` : ''}</p>` : ''}
          ${testText(p, id, sum, plan)}${goalForm(id, plan) ? G.fold(plan?.target != null ? `Your target: ${plan.target}` : 'Set your own target', goalForm(id, plan), 'data-goal') : ''}
          ${l.length ? G.fold(G.plural(l.length, 'attempt'), `<ul class="home-list-plain">${l.map(a => recordRow('attempts', a.id, `${a.total ?? (Object.values(a.sections).join(', ') || 'Note only')} · ${a.official ? 'Official' : 'Practice'}`, `${G.fmt(a.date)}${a.version ? ` · ${a.version}` : ''}`, [Object.entries(a.sections).map(([k, v]) => `${Pr.TESTS[id]?.sections.find(s => s.id === k)?.label ?? k} ${v}`).join(', '), a.weak, a.note].filter(Boolean).join(' · '))).join('')}</ul>`) : ''}</div>`; }).join('')}
        ${edit ? `<h3 class="home-card__title">Edit this attempt</h3>${G.attemptForm(edit)}` : G.fold('Add a practice or official attempt', G.attemptForm({ test: tests[0] }), 'data-add-attempt')}
      </section>
      <section class="applying-section" aria-labelledby="progProjects"><h2 class="applying-section__head" id="progProjects" tabindex="-1">Projects</h2>
        ${p.projects.length ? `<ul class="home-list-plain">${[...p.projects].sort((a, b) => Number(Proj.active(b)) - Number(Proj.active(a))).map(x => projectCard(x, todo)).join('')}</ul>` : '<p class="card-uni-note">Anything you’ve made or are making counts: a website, a drawing, an experiment, an essay nobody asked for.</p>'}
        ${G.fold('Add your own project', `<form class="achv__form home-card" data-g-form="project">${input('gp-title', 'What is it?', 'name="title" maxlength="120" required')}
          <div class="achv__form-row">${select('gp-field', 'Subject area', opts(fields(), plannerFields()[0] ?? '', 'Not sure'), 'name="field"')}
          ${select('gp-stage', 'How far is it?', opts(Proj.STAGES, 'try'), 'name="stage"')}</div>${select('gp-kind', 'What kind?', opts(Proj.KINDS, '', 'Not sure'), 'name="kind"', '(this changes what comes next)')}${err}
          <div class="achv__form-actions"><button type="submit" class="fo-btn fo-btn--primary">Add this project</button></div></form>`, 'data-add-project')}
        ${G.fold('Look for an idea', ideasHtml(p), 'data-ideas')}
        ${G.fold('Competitions, lectures and real research', G.opportunitiesHtml(_ideas || plannerFields()[0] || p.projects[0]?.field || fields()[0].id), 'data-places')}
        <p class="card-uni-note">${stories ? `${G.plural(stories, 'entry', 'entries')} in your story bank.` : 'Your story bank is empty.'} ${G.link('t-tool', 'Open my story bank', 'story')}</p>
      </section>
    </div>`;
  }
  G.forms.project = f => {
    const d = Object.fromEntries(new FormData(f));
    if (!AltioraState.addRecord('projects', { ...d, startedOn: isoToday(), endedOn: d.stage === 'done' ? isoToday() : '' })) { G.fail(f, 'Give it a name.'); return; }
    renderProgress();
    $('progProjects')?.focus();
  };
  G.acts['record-remove'] = (id, b) => { AltioraState.removeRecord(b.dataset.kind, id); showToast('Removed'); renderProgress(); };
  Object.assign(G.acts, {
    'project-resume': id => { const p = profile().projects.find(x => x.id === id); AltioraState.updateRecord('projects', id, { pausedOn: '', endedOn: '', ...(p?.stage === 'done' ? { stage: 'live' } : {}) }); showToast('Back in your plan'); renderProgress(); $('progProjects')?.focus(); },
    'project-rest': id => { AltioraState.updateRecord('projects', id, { pausedOn: isoToday() }); showToast('Resting. Everything is kept.'); renderProgress(); $('progProjects')?.focus(); },
    'project-story': id => { G.saveStory(id); renderProgress(); $('progProjects')?.focus(); },
    'idea-start': id => { const x = Acts.find(id); if (x && AltioraState.addRecord('projects', { ...Proj.fromLibrary(x.item, x.field), startedOn: isoToday() })) showToast('Started. Its first part is in your plan.'); renderProgress(); $('progProjects')?.focus(); },
  });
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
        <details class="card-uni-info" data-ci-more${draft.blocker || (draft.minutes !== '' && draft.minutes !== p.profile.availability.minutes) ? ' open' : ''}><summary>Something got in the way, or your time changed? ${CARD_CHEVRON_ICON}</summary><div class="card-uni-info__body">
        ${select('ciMinutes', 'How much time do you have this week?', G.minutesOptions(draft.minutes === '' ? null : draft.minutes, 'Not sure'), 'data-ci="minutes"')}
        ${select('ciBlocker', 'What got in the way?', opts(BLOCKERS, draft.blocker), 'data-ci="blocker"')}
        <div class="achv__form-row${draft.blocker === 'exams' ? '' : ' hidden'}" data-ci-exams>${input('ciFrom', 'Exams from', `type="date" data-ci="from" value="${esc(draft.from)}"`)}${input('ciTo', 'to', `type="date" data-ci="to" value="${esc(draft.to)}"`)}</div>
        ${select('ciReason', 'What matters most now?', opts(AltioraCounsel.REASONS, draft.reason, 'No change'), 'data-ci="reason"')}
        <p class="card-uni-note">New mark, course or date? ${G.link('t-tool', 'Add a mark', 'progress')} ${G.link('t-tool', 'Change my courses', 'shortlist')} ${G.link('t-tool', 'Change my entry year', 'profile')} Your answers here are kept.</p></div></details>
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
    if (outcome) G.applyEffects(AltioraOutcomes.effects(it, outcome, { today, ...G.where(it) }).filter(e => e.do !== 'go').map(e => ({ ...e, not: it.id })));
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
  function whatIfProfile(p) {
    const subjects = p.subjects.filter(s => !wi.drop.has(s)).concat(wi.add ? [wi.add] : []);
    const pred = p.predictedGrades;
    const predictedGrades = p.qualificationSystem === 'IB' ? (wi.total || pred)
      : pred && typeof pred === 'object' || Object.keys(wi.grades).length ? Object.fromEntries(subjects.map(s => [s, wi.grades[s] ?? (pred && typeof pred === 'object' ? pred[s] : undefined)]).filter(([, g]) => g)) : pred;
    return { ...p, subjects, predictedGrades };
  }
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
      // The same assessment as every other page, for the student as they'd be then.
      const before = assessorFor({ ...p, subjects: have }), after = assessorFor(next);
      const eff = saved.map(c => ({ id: c.id, name: courseShortLabel(c), was: before(c), now: after(c) }));
      const pool = courses.filter(c => (fields.length ? fields.includes(c.category) : true) && !saved.some(s => s.id === c.id));
      const miss = of => new Map(pool.map(c => [c.id, of(c).subjects.missing]));
      const was = miss(before), now = miss(after);
      const closed = pool.filter(c => now.get(c.id).length > was.get(c.id).length), opened = pool.filter(c => now.get(c.id).length < was.get(c.id).length);
      const names = l => `${l.slice(0, 8).map(c => courseShortLabel(c)).join('; ')}${l.length > 8 ? `; and ${l.length - 8} more` : ''}`;
      out = `${eff.length ? `<ul class="home-list-plain">${eff.map(e => `<li class="achv-card" data-whatif="${esc(e.id)}"><div><p class="applying-task__label">${esc(e.name)}</p>
          ${e.was.label === e.now.label ? '<p class="achv-card__meta">No change</p>' : `<p class="achv-card__meta">Now: ${esc(e.was.label)}</p>`}${assessmentLabelHtml(e.now)}${assessmentTextHtml(e.now)}
          <p class="reqs__meta">${UI.statusBadgeHtml({ verified: 'verified', partly: 'partial', unchecked: 'unverified' }[e.now.confidence.level])}</p></div></li>`).join('')}</ul>` : ''}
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
  G.showReason = () => {
    $('reasonCards').innerHTML = AltioraCounsel.REASONS.filter(r => !r.past).map(r => `<button type="button" class="alt-choice" data-g="reason" data-id="${r.id}" aria-pressed="${r.id === AltioraState.getProfile().visitReason}">${esc(r.label)}</button>`).join('');
    showEntryScreen('reasonSelect');
    markRoute({ v: 'reason' });
  };
  G.acts.reason = id => { AltioraState.setProfile({ visitReason: id }); afterReason(); };
  let _about = null;   // what is on the form, so going back a question and forward again keeps it
  // One screen, nothing required: what they’re interested in, and the year they’d start.
  G.showAbout = () => {
    const c = planningContext(), y = c.suggestedEntry, reason = c.profile.visitReason, tests = reason === 'tests';
    const chip = (type, name, id, label, on) => `<label class="alt-chip${on ? ' alt-chip--on' : ''}"><input type="${type}" name="${name}" value="${esc(id)}"${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
    const list = tests ? AltioraState.TESTS : Object.entries(AltioraActivities.FIELDS).map(([id, f]) => ({ id, label: f.label }));
    const undecided = reason === 'undecided', kept = _about?.reason === reason ? _about : null, had = kept?.picked ?? (tests ? [] : c.profile.candidateFields ?? []);
    const chosen = kept?.entry === 'unsure' ? 'unsure' : String(y + (kept?.later ?? 0)), start = v => (v === 'unsure' ? 'Entry year: not sure yet' : `Starting university in ${v}`);
    const years = `<div class="alt-chips">${[[y, `${y} (usual)`], [y + 1, y + 1], ['unsure', 'Not sure']].map(([id, label]) => chip('radio', 'entry', id, label, String(id) === chosen)).join('')}</div>`;
    $('aboutSelectHeading').textContent = undecided ? 'When would you start university?' : tests ? 'Which test?' : 'What interests you?';
    $('aboutForm').innerHTML = `<form data-g-form="about" class="alt-form">
      ${undecided ? `<fieldset aria-labelledby="aboutSelectHeading">${years}</fieldset>` : `<p class="alt-text alt-ask__sub">${tests ? 'Not sure? Skip this.' : `Choose up to ${AltioraState.MAX_CANDIDATE_FIELDS}, or skip.`}</p>
      <fieldset aria-labelledby="aboutSelectHeading"><div class="alt-chips">${list.map(x => chip('checkbox', 'about', x.id, x.label, had.includes(x.id))).join('')}</div></fieldset>
      <p class="alt-meta" role="status" data-about-status></p>
      <details class="alt-year"><summary><span data-entry-now>${start(chosen)}</span> <span class="alt-link">Change</span></summary><fieldset><legend class="sr-only">When would you start university?</legend>${years}</fieldset></details>`}
      <button type="submit" class="alt-action alt-action--main">See my next step</button></form>`;
    showEntryScreen('aboutSelect');
    markRoute({ v: 'about' });
  };
  document.addEventListener('change', e => {
    if (!e.target.closest?.('#aboutForm')) return;
    const picked = [...document.querySelectorAll('#aboutForm [name="about"]:checked')], max = AltioraState.MAX_CANDIDATE_FIELDS, over = picked.length > max;
    if (over) e.target.checked = false;
    const note = document.querySelector('[data-about-status]'), y = document.querySelector('#aboutForm [name="entry"]:checked')?.value ?? '', now = document.querySelector('[data-entry-now]');
    if (now) now.textContent = y === 'unsure' ? 'Entry year: not sure yet' : `Starting university in ${y}`;
    _about = { reason: AltioraState.getProfile().visitReason, picked: [...document.querySelectorAll('#aboutForm [name="about"]:checked')].map(x => x.value), entry: y, later: y === 'unsure' ? 0 : Number(y) - planningContext().suggestedEntry };
    if (note) note.textContent = over ? `You can choose up to ${max}. Take one off to change it.` : '';
    document.querySelectorAll('#aboutForm .alt-chip').forEach(l => l.classList.toggle('alt-chip--on', l.querySelector('input').checked));
  });
  G.forms.about = f => {
    const d = new FormData(f), tests = AltioraState.getProfile().visitReason === 'tests', picked = d.getAll('about').map(String), entry = String(d.get('entry'));
    if (tests) picked.forEach(t => AltioraState.setTestPlan(t, 'planned', ''));
    else if (AltioraState.getProfile().visitReason !== 'undecided') { AltioraState.getProfile().candidateFields.filter(x => !picked.includes(x)).forEach(x => AltioraState.removeCandidateField(x)); picked.forEach(x => AltioraState.addCandidateField(x)); }
    AltioraState.setEntryYear(entry === 'unsure' ? 'unsure' : Number(entry));
    _about = null;
    finishOnboarding();
  };
  G.showEntry = () => {
    const c = planningContext(), y = c.suggestedEntry;
    const now = c.entryYear ?? 'unsure', card = (id, title, note) => `<button type="button" class="alt-choice" data-g="entry" data-id="${id}" aria-pressed="${id === now}">${esc(title)}<small>${esc(note)}</small></button>`;
    $('entrySub').textContent = `${c.profile.yearGroup} usually means ${y} entry.`;
    $('entryCards').innerHTML = card(y, `${y}`, 'Usual for your year') + card(y + 1, `${y + 1}`, 'A gap year or an extra year') + card('unsure', 'Not sure', 'You can set it later');
    showEntryScreen('entrySelect');
    markRoute({ v: 'entry' });
  };
  G.acts.entry = id => { AltioraState.setEntryYear(id === 'unsure' ? 'unsure' : Number(id)); showWorkspaceHome(); window.scrollTo(0, 0); };
  G.acts['go-entry'] = () => { G.showEntry(); window.scrollTo(0, 0); };

  /* ─── Profile: entry year and time (inserted by renderProfilePanel) ─── */
  G.profileTimeHtml = () => {
    const c = planningContext(), p = c.profile, base = c.suggestedEntry ?? new Date().getFullYear() + 1, te = AltioraState.getState().targetEntry;
    const years = [...new Set([base - 1, base, base + 1, base + 2, ...(p.entryYear ? [p.entryYear] : [])])].sort();
    const list = years.map(y => ({ id: String(y), label: `${y}${y === c.suggestedEntry ? ' (suggested from your year group)' : ''}` })).concat([{ id: 'unsure', label: 'I’m not sure' }]);
    return `<section class="applying-section" aria-labelledby="pfEntryHead"><h2 id="pfEntryHead" class="plan-keep__head">When you’d start</h2>
      <div class="achv__form-row">${select('pfEntry', 'Entry year', opts(list, p.entryUnsure ? 'unsure' : String(c.entryYear ?? '')), 'data-g-change="entryYear"')}
      ${select('pfReason', 'What you came to work out', opts(AltioraCounsel.REASONS.filter(r => !r.past || r.id === p.visitReason), p.visitReason ?? '', 'Not set'), 'data-g-change="visitReason"')}</div>
      ${savedCourses().length ? G.fold('A different entry year for one course', `<p class="card-uni-note">For example, if one application is for after a gap year.</p><div class="achv__form-row">${savedCourses().map((x, i) => select(`pfTe${i}`, courseShortLabel(x), opts(years.map(y => ({ id: String(y), label: String(y) })), te[x.id] ? String(te[x.id]) : '', 'Same as above'), `data-g-change="targetEntry" data-id="${esc(x.id)}"`)).join('')}</div>`, 'data-entry-each') : ''}
      ${G.fold('Time you have, and weeks off', G.availabilityHtml({ profile: p }, 'profile'), 'data-time')}</section>`;
  };
  G.changes.entryYear = el => { AltioraState.setEntryYear(el.value === 'unsure' ? 'unsure' : Number(el.value)); };
  G.changes.visitReason = el => { AltioraState.setProfile({ visitReason: el.value || null }); };
  G.changes.targetEntry = el => { AltioraState.setTargetEntry(el.dataset.id, el.value ? Number(el.value) : null); };

  Object.assign(G.views, { progress: renderProgress, checkin: renderCheckIn, whatif: renderWhatIf });
})();
