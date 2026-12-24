/* ═══════════════════════════════════════════════════════════════
 * Altiora — guide-progress.js: My progress, the check-in and the first questions a new student answers.
 *
 *   My progress  marks, tests and projects over time. Only marks of the same
 *                kind and scale are compared (progress.js).
 *   Check-in     two minutes: what was finished, what got in the way, how
 *                much time there is. checkin.js proposes; nothing changes
 *                until the student accepts, and each change can be refused.
 *
 * Classic script, browser only. Loaded after guide-ui.js and guide-tasks.js.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, finishOnboarding, esc, state, savedCourses, courseShortLabel, plannerFields,
   adviceLabelHtml, profileOptions, showToast, isoToday, planningContext, showEntryScreen, afterReason, assessmentFor, shortlistBalance, showWorkspaceHome, markRoute, CATEGORY_LABEL_MAP,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraProgress, AltioraCheckIn, AltioraTrustUI, AltioraOutcomes, AltioraActivities, AltioraProjects, applyProfileSystem, AltioraGuide, AltioraFirst, AltioraDiscover, AltioraAssessment */
(() => {
  const G = AltioraGuide, Time = AltioraTimeline, Pr = AltioraProgress, UI = AltioraTrustUI, Check = AltioraCheckIn, Acts = AltioraActivities, Proj = AltioraProjects;
  const profile = () => AltioraState.getProfile();
  const opts = (list, cur, blank) => profileOptions(list, cur ?? '', blank);
  const opt = note => (note ? ` <span class="alt-opt">${esc(note)}</span>` : '');
  const select = (id, label, options, attrs = '', note = '') => `<label class="alt-pick" for="${id}"><span>${esc(label)}${opt(note)}</span><span class="alt-pick__box"><select id="${id}" class="alt-field" ${attrs}>${options}</select></span></label>`;
  const input = (id, label, attrs = '', note = '') => `<label class="alt-pick" for="${id}"><span>${esc(label)}${opt(note)}</span><input id="${id}" class="alt-field" ${attrs}></label>`;
  const area = (id, label, attrs, text = '', note = '') => `<label class="alt-pick" for="${id}"><span>${esc(label)}${opt(note)}</span><textarea id="${id}" class="alt-field" ${attrs}>${esc(text)}</textarea></label>`;
  const check = (attrs, title, meta = '', more = '') => `<label class="alt-check"${more ? ` ${more}` : ''}><input type="checkbox" ${attrs}><span><span class="alt-row__title">${esc(title)}</span>${meta ? `<span class="alt-meta">${esc(meta)}</span>` : ''}</span></label>`;
  const row = (...parts) => `<div class="alt-fields__row">${parts.join('')}</div>`;
  const save = text => `<button type="submit" class="alt-action">${esc(text)}</button>`;
  const err = '<p class="alt-error achv__error hidden" role="alert"></p>';
  // A button that opens its form in place.
  const add = (text, body, attrs, { open = false, main = false } = {}) => `<details class="alt-add" ${attrs}${open ? ' open' : ''}><summary class="alt-action alt-action--small${main ? '' : ' alt-action--quiet'}">${esc(text)}</summary><div class="alt-add__body">${body}</div></details>`;
  const list = (body, attrs = '') => `<ul class="alt-rows"${attrs ? ` ${attrs}` : ''}>${body}</ul>`;
  const kindLabel = id => Pr.KINDS.find(k => k.id === id)?.label ?? id;
  const markText = e => [e.grade, e.score != null ? `${e.score}/${e.outOf}` : ''].filter(Boolean).join(', ');

  /* ─── Log a mark ─── */
  G.gradeForm = (where, { subject = '' } = {}) => {
    const p = profile(), id = k => `gg-${where}-${k}`, scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [];
    const subs = p.subjects ?? [];
    return `<form class="alt-fields" data-g-form="grade" data-where="${where}">
      ${row(subs.length ? select(id('subject'), 'Subject', opts(subs.map(s => ({ id: s, label: s })), subs.includes(subject) ? subject : subs[0]), 'name="subject"') : input(id('subject'), 'Subject', 'name="subject" maxlength="80" required'),
    select(id('grade'), 'Grade', opts(scale.map(g => ({ id: g, label: g })), '', 'No grade'), 'name="grade"'))}
      ${input(id('topic'), 'Topic', 'name="topic" maxlength="120"', '(optional)')}
      ${select(id('difficulty'), 'What made it hard?', opts(Pr.DIFFICULTIES, '', 'Nothing in particular, or not sure'), 'name="difficulty"', '(this changes your next step)')}
      ${G.more('Add a score, date or comment', `<div class="alt-fields">${row(select(id('kind'), 'What kind?', opts(Pr.KINDS, 'assessment'), 'name="kind" data-g-change="gradeKind"'), input(id('date'), 'Date', `name="date" type="date" value="${isoToday()}" required`))}
      ${row(input(id('score'), 'Score', 'name="score" type="number" min="0" step="any" inputmode="decimal"', '(optional)'), input(id('outOf'), 'Out of', 'name="outOf" type="number" min="1" step="any" inputmode="decimal"'))}
      ${area(id('feedback'), 'What your teacher said', 'name="feedback" rows="2" maxlength="1000"', '', '(optional)')}
      ${input(id('review'), 'Look at it again on', `name="review" type="date" min="${isoToday()}"`, '(optional)')}</div>`, 'data-mark-more')}
      ${check('name="use" checked', 'Also use this grade when comparing courses', '', 'hidden data-use-grade')}
      ${err}${save('Save this mark')}</form>`;
  };
  G.changes.gradeKind = el => el.closest('form').querySelector('[data-use-grade]').toggleAttribute('hidden', !['predicted', 'working'].includes(el.value) || (el.value === 'predicted' && profile().qualificationSystem === 'IB'));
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
    landed(id, 'progGrades');
  };

  /* ─── Log a test attempt ─── */
  G.attemptForm = (a = {}, { quiet = false } = {}) => {
    const tests = AltioraState.TESTS, cur = a.test || tests[0].id;
    return `<form class="alt-fields" data-g-form="attempt" data-id="${esc(a.id ?? '')}">
      ${row(select('ga-test', 'Test', opts(tests, cur), `name="test" data-g-change="attemptTest"${a.id ? ' disabled' : ''}`),
    select('ga-official', 'Kind', opts([{ id: 'no', label: 'Practice' }, { id: 'yes', label: 'Official sitting' }], a.official ? 'yes' : 'no'), 'name="official"'),
    input('ga-date', 'Date', `name="date" type="date" value="${esc(a.date ?? isoToday())}" required`))}
      <div class="alt-fields" data-sections>${sectionsHtml(cur, a)}</div>
      ${input('ga-weak', 'Topics that went worst', `name="weak" maxlength="200" value="${esc(a.weak ?? '')}"`, '(optional, with commas between them)')}
      ${input('ga-version', 'Which paper', `name="version" maxlength="80" value="${esc(a.version ?? '')}"`, '(optional)')}
      ${err}${quiet ? save('Save this score').replace('alt-action"', 'alt-action alt-action--quiet"') : save('Save this score')}</form>`;
  };
  function sectionsHtml(test, a = {}) {
    const t = Pr.TESTS[test];
    const num = (id, name, label, s, v) => input(id, label, `name="${name}" type="number" min="${s.min}" max="${s.max}" step="${s.step ?? 1}" inputmode="decimal" value="${v ?? ''}"`, `(${s.min} to ${s.max})`);
    if (!t) return `${area('ga-note', 'Your result, in the test’s own terms', 'name="note" rows="2" maxlength="1000"', a.note ?? '')}<p class="alt-meta">Altiora hasn’t checked how the ${esc(test)} is scored, so it won’t assume a scale.</p>`;
    return `${row(...t.sections.map(s => num(`ga-s-${s.id}`, `s:${s.id}`, s.label, s, a.sections?.[s.id])), t.total ? num('ga-total', 'total', 'Total', t.total, a.total) : '')}
      <p class="alt-meta">${esc(t.note ?? '')} Leave anything you don’t have blank.</p><p class="reqs__meta">${UI.lastCheckedHtml(t.checked)}<span class="reqs__sources">${UI.sourceLinkHtml(t.source)}</span></p>`;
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
    landed(id || ok, 'progTests');
  };

  /* ─── My progress ─── */
  const short = d => G.fmt(d).replace(d.slice(0, 4) === isoToday().slice(0, 4) ? / \d{4}$/ : /$^/, '');
  const signed = n => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;
  /* What went up last, said once at the top. */
  const gain = () => { const p = profile(); return Pr.latestGain({ gradeLog: p.gradeLog, attempts: p.attempts, projects: p.projects, scale: AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [], today: isoToday() }); };
  // A result just saved: if it is the improvement, that is what the student sees. Otherwise its own section.
  const landed = (id, section) => { const el = $(gain()?.id === id ? 'progGain' : section); el?.focus(); if (el?.id === 'progGain') window.scrollTo(0, 0); };
  function gainHtml(g) {
    if (!g) return '';
    const kind = g.area === 'grades' ? (g.kind === 'assessment' ? '' : ` ${kindLabel(g.kind).toLowerCase()}`) : ` ${g.kind}`, by = g.graded ? G.plural(g.by, 'grade') : G.plural(g.by, 'point');
    return `<section class="alt-gain" data-gain="${g.area}" aria-labelledby="progGain"><p class="alt-eyebrow">Latest improvement</p>${g.area === 'projects' ? `<h2 class="alt-subheading" id="progGain" tabindex="-1">${esc(g.name)}</h2><p class="alt-text"><strong>Done:</strong> ${esc(g.text)}</p><p class="alt-meta">${esc(short(g.on))}</p>`
      : `<h2 class="alt-row__title" id="progGain" tabindex="-1">${esc(g.name + kind)}<span class="alt-sr">: up ${by}</span></h2>
        <p class="alt-gain__move"><span class="alt-sr">From </span><span>${esc(g.from)}</span><svg viewBox="0 0 32 16" width="32" height="16" aria-hidden="true" focusable="false"><path d="M1 8h28M22 1.5 29 8l-7 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="alt-sr"> to </span><strong>${esc(g.to)}</strong></p>
        <p class="alt-change">Up ${by} since ${esc(short(g.fromDate))}</p>`}</section>`;
  }
  /* Grades, tests and projects in a line each: what is there now, and a way straight to it. */
  function jumpHtml(p, logged, tests) {
    const scored = tests.map(t => ({ t, s: Pr.testSummary(p.attempts, t) })).find(x => x.s?.last.total != null), live = p.projects.filter(Proj.active);
    const now = [
      ['progGrades', 'Grades', logged.length ? G.plural(logged.length, 'subject') : 'None yet'],
      ['progTests', 'Tests', scored ? `${scored.t} ${scored.s.last.total}` : tests.length ? tests.slice(0, 2).join(', ') : 'None yet'],
      ['progProjects', 'Projects', live.length ? `${live.length} active` : p.projects.length ? `${p.projects.length} resting` : 'None yet'],
    ];
    return `<ul class="alt-jump" data-jump>${now.map(([id, label, text]) => `<li><button type="button" data-g="prog-jump" data-id="${id}"><strong>${label}</strong> <span class="alt-meta">${esc(text)}</span></button></li>`).join('')}</ul>`;
  }
  G.acts['prog-jump'] = id => { const h = $(id); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start' }); };

  // Results of one kind, side by side. One result is a number, never a chart: nothing can be read from it alone.
  // Every column carries its own value and date, so the words say what the picture does.
  function columns(results, goal = null) {
    if (results.length < 2) return '';
    const col = (x, cls = '') => `<li class="alt-col${cls}" style="--h:${Math.max(0.06, Math.min(1, x.h)).toFixed(2)}"><span class="alt-col__top">${esc(x.top)}</span><span class="alt-col__bar" aria-hidden="true"></span><span class="alt-col__under">${esc(x.under)}</span></li>`;
    const shown = results.slice(-5);
    return `<ol class="alt-cols" data-chart>${shown.map((x, i) => col(x, i === shown.length - 1 ? ' alt-col--now' : '')).join('')}${goal ? col(goal, ' alt-col--goal') : ''}</ol>`;
  }
  const moved = t => (!t.steps ? 'The same' : t.graded ? `${t.steps > 0 ? 'Up' : 'Down'} ${G.plural(Math.abs(t.steps), 'grade')}` : `${t.steps > 0 ? 'Up' : 'Down'} ${Math.abs(t.steps)} points`);
  function trendText(p, subject) {
    const scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [];
    return Pr.KINDS.map(k => {
      const t = Pr.trend({ entries: p.gradeLog, subject, kind: k.id, scale });
      return t ? `<p class="alt-text" data-trend="${k.id}"><strong>${esc(k.label)}: ${esc(t.from)} to ${esc(t.to)}.</strong> ${moved(t)} between ${esc(G.fmt(t.fromDate))} and ${esc(G.fmt(t.toDate))}.</p>` : '';
    }).join('');
  }
  const recordRow = (kind, id, title, meta, desc = '') => `<li class="alt-row"><div><strong class="alt-row__title">${esc(title)}</strong><p class="alt-meta">${esc(meta)}</p>${desc ? `<p class="alt-meta">${esc(desc)}</p>` : ''}</div>
    <div class="alt-row__acts">${kind === 'attempts' ? G.textLink('attempt-edit', 'Edit', id, `Edit ${title}, ${meta}`) : ''}<button type="button" class="alt-link alt-link--tap" data-g="record-remove" data-kind="${kind}" data-id="${esc(id)}" aria-label="Remove ${esc(title)}, ${esc(meta)}">Remove</button></div></li>`;
  let _editing = '', _ideas = '', _open = '';
  const fields = () => Object.entries(CATEGORY_LABEL_MAP).map(([id, label]) => ({ id, label }));

  /** One subject: the latest mark, how it moved, and the marks like it. */
  function subjectHtml(p, s) {
    const scale = AltioraState.GRADE_SCALES[p.qualificationSystem] ?? [], l = Pr.byDate(p.gradeLog.filter(e => e.subject === s)).reverse();
    const main = l.find(e => ['assessment', 'working', 'final'].includes(e.kind)) ?? l[0], like = { entries: p.gradeLog, subject: s, kind: main.kind, scale };
    const run = Pr.series(like), last = run[run.length - 1] ?? main, t = Pr.trend(like), aim = main.kind === 'target' ? '' : Pr.latest(p.gradeLog, s, 'target')?.grade ?? '';
    const high = g => (scale.length - scale.indexOf(g)) / scale.length, value = e => e.grade || `${Pr.percent(e)}%`;
    return `<article class="alt-track" data-grade-subject-log="${esc(s)}"><div class="alt-track__now"><h3 class="alt-row__title">${esc(s)}</h3>
        <p class="alt-big"><strong>${esc(value(last))}</strong> ${esc(kindLabel(last.kind))}, ${esc(short(last.date))}</p>
        ${t ? `<p class="alt-change" data-change>${moved(t)} since ${esc(short(t.fromDate))}</p>` : '<p class="alt-meta">One more like it shows a trend</p>'}</div>
      ${columns(run.map(e => ({ h: e.grade ? high(e.grade) : Pr.percent(e) / 100, top: value(e), under: short(e.date) })), last.grade && scale.includes(aim) ? { h: high(aim), top: aim, under: 'Target' } : null)}
      ${G.more(l.length > 1 ? `All ${l.length} marks` : 'This mark', `${trendText(p, s)}${list(l.map(e => recordRow('gradeLog', e.id, `${markText(e)} · ${kindLabel(e.kind)}`, `${G.fmt(e.date)}${e.topic ? ` · ${e.topic}` : ''}`, [e.difficulty ? Pr.DIFFICULTIES.find(d => d.id === e.difficulty)?.label : '', e.feedback].filter(Boolean).join(' · '))).join(''))}`, `data-marks="${esc(s)}"`).replace('alt-more"', 'alt-more alt-more--small"')}</article>`;
  }

  /** What the grades mean for the courses saved: the same assessment, in the same words, as Universities. */
  function coursesHtml(p) {
    const saved = savedCourses(), pred = p.predictedGrades;
    const now = !pred ? 'No predicted grades yet' : typeof pred === 'object' ? (p.subjects ?? []).map(s => `${s} ${pred[s] || '?'}`).join(' · ') : `${pred}${p.qualificationSystem === 'IB' ? ' points' : ''}`;
    const body = `<p class="alt-text">${pred ? 'Predicted: ' : ''}<strong>${esc(now)}</strong>${pred ? '. Only your teacher can change these' : ''}.</p>
      ${saved.length && (p.subjects ?? []).length ? list(saved.slice(0, 5).map(c => { const a = assessmentFor(c); return `<li class="alt-row" data-ambition="${esc(c.id)}"><div><strong class="alt-row__title">${esc(courseShortLabel(c))}</strong>${a.grades.offer ? `<p class="alt-meta">${AltioraAssessment.offerFact(a).label} ${esc(AltioraAssessment.offerFact(a).text)}</p>` : ''}</div><div>${AltioraDiscover.fitHtml(a)}</div></li>`; }).join('')) : ''}
      <div class="alt-row__acts">${saved.length > 5 ? G.textLink('t-tool', `See all ${saved.length} courses`, 'shortlist') : saved.length ? '' : G.textLink('t-tool', 'Find a course to compare with', 'check')}${G.textLink('t-tool', 'Try other grades', 'whatif')}${G.textLink('t-tool', pred ? 'Change predicted grades' : 'Add predicted grades', 'check')}</div>`;
    // In one line, the same verdict on the list as Universities. Open only when a course needs a subject they don't take.
    const lack = saved.map(c => assessmentFor(c).subjects).filter(s => s.state === 'missing'), act = lack.length;
    return G.more(act ? `${G.plural(act, 'saved course')} ${lack.every(s => s.sure) ? (act > 1 ? 'need' : 'needs') : 'may need'} a subject you don’t take` : saved.length && pred ? shortlistBalance(saved).headline.replace(/\.$/, '') : 'How your predicted grades compare', body, `data-ambitions${act ? ' open' : ''}`);
  }

  // The student's own target score for a test. A number they chose: nothing here says what it leads to.
  const goalForm = (id, plan) => { const t = Pr.TESTS[id]?.total; return t ? `<form class="alt-fields" data-g-form="goal" novalidate data-id="${esc(id)}">${input(`gt-${id}`, 'Your own target', `name="target" type="number" min="${t.min}" max="${t.max}" step="${t.step ?? 1}" inputmode="numeric" value="${plan?.target ?? ''}"`, '(optional)')}${err}
    <button type="submit" class="alt-action alt-action--quiet" aria-label="Save my ${esc(id)} target">Save my target</button><p class="alt-meta">You choose this. Reaching a score doesn’t guarantee a place anywhere.</p></form>` : ''; };
  G.forms.goal = f => {
    const id = f.dataset.id, v = f.elements.target.value, t = Pr.TESTS[id].total, n = v === '' ? null : Number(v), plan = profile().testPlans.find(x => x.test === id);
    if (n != null && !Pr.onScale(n, t)) { G.fail(f, `Use a score from ${t.min} to ${t.max}${t.step ? `, in steps of ${t.step}` : ''}.`); return; }
    if (!plan) AltioraState.setTestPlan(id, 'planned', '');
    AltioraState.updateTestPlan((plan ?? profile().testPlans.find(x => x.test === id)).id, { target: n });
    showToast(n == null ? 'Target removed' : 'Target saved');
    renderProgress();
    document.querySelector(`[data-test-log="${CSS.escape(id)}"] [data-goal] summary`)?.focus();
  };
  /** One test: the latest score of its kind, how it moved, and each section. Practice and official are never mixed. */
  function testHtml(p, id) {
    const sum = Pr.testSummary(p.attempts, id), plan = p.testPlans.find(x => x.test === id), l = Pr.byDate(p.attempts.filter(a => a.test === id)).reverse(), t = Pr.TESTS[id], last = sum?.last;
    const planText = plan ? `${AltioraState.TEST_STATUSES.find(s => s.id === plan.status)?.label ?? ''}${plan.targetDate ? `, ${G.fmt(plan.targetDate)}` : ''}` : '';
    const kind = last?.official ? 'official' : 'practice', run = last ? Pr.byDate(p.attempts.filter(a => a.test === id && a.official === last.official && a.total != null)) : [], high = (v, s) => (v - s.min) / (s.max - s.min);
    const topics = last ? Pr.testFindings({ attempts: p.attempts, items: AltioraState.getPlanItems(), test: id }).topics.slice(0, 3).map(x => `${x.name}${x.times > 1 ? ` (${x.times} times)` : ''}`) : [];
    const lines = last && t ? t.sections.filter(s => last.sections[s.id] != null).map(s => { const by = sum.sectionChange.find(x => x.id === s.id)?.by; return `<div><dt>${esc(s.label)}</dt><dd>${s.lowerIsBetter ? '' : `<span class="alt-lines__bar" aria-hidden="true" style="--w:${Math.round(high(last.sections[s.id], s) * 100)}%"></span>`}<span>${esc(last.sections[s.id])}${by == null ? '' : ` <span class="alt-meta">${signed(by)}</span>`}</span></dd></div>`; }).join('') : '';
    return `<article class="alt-track" data-test-log="${esc(id)}"><div class="alt-track__now"><h3 class="alt-row__title">${esc(id)}</h3>
        ${last?.total != null ? `<p class="alt-big"><strong>${esc(last.total)}</strong> Latest ${kind} total${t?.total ? `, out of ${t.total.max}` : ''}</p>` : last ? `<p class="alt-meta">Latest ${kind} attempt, ${esc(short(last.date))}</p>` : `<p class="alt-meta">${esc(planText || 'In your list')}. No scores yet.</p>`}
        ${sum && (sum.change != null || last.total != null) ? `${sum.change != null ? `<p class="alt-change" data-test-change>${signed(sum.change)} since your last ${kind} score</p>` : '<p class="alt-meta">One more like it shows a trend</p>'}` : ''}
        ${plan?.target != null && last?.total != null ? `<p class="alt-meta" data-test-goal>${last.total >= plan.target ? `At or above the target you set (${plan.target})${last.official ? '' : ', in practice'}` : `${plan.target - last.total} below the target you set (${plan.target})`}</p>` : ''}</div>
      ${t?.total ? columns(run.map(a => ({ h: high(a.total, t.total), top: String(a.total), under: short(a.date) })), plan?.target != null ? { h: high(plan.target, t.total), top: String(plan.target), under: 'Target' } : null) : ''}
      ${lines ? `<dl class="alt-lines">${lines}</dl>` : ''}
      ${sum?.missing.length ? `<p class="alt-meta" data-test-missing>Add ${esc(AltioraCounsel.joinAnd(sum.missing))} to see where the marks are.</p>` : ''}
      ${topics.length ? `<p class="alt-meta" data-test-topics>Topics you’ve named: ${esc(topics.join(', '))}</p>` : ''}
      <div class="alt-track__more">${goalForm(id, plan) ? G.more(plan?.target != null ? 'Change your target' : 'Set your own target', goalForm(id, plan), 'data-goal') : ''}
      ${l.length ? G.more(l.length > 1 ? `All ${l.length} attempts` : 'This attempt', list(l.map(a => recordRow('attempts', a.id, `${a.total ?? (Object.values(a.sections).join(', ') || 'Note only')} · ${a.official ? 'Official' : 'Practice'}`, `${G.fmt(a.date)}${a.version ? ` · ${a.version}` : ''}`, [Object.entries(a.sections).map(([k, v]) => `${t?.sections.find(s => s.id === k)?.label ?? k} ${v}`).join(', '), a.weak, a.note].filter(Boolean).join(' · '))).join('')), 'data-attempts') : ''}</div></article>`.replaceAll('class="alt-more"', 'class="alt-more alt-more--small"');
  }

  /* ─── Projects ─── */
  function projectCard(x, todo) {
    const n = Proj.next(x), done = x.milestones.filter(m => m.doneOn).length, all = x.milestones.length, it = n && AltioraState.getPlanItems().find(i => i.key === `project:${x.id}:${n.id}` && Time.isOpen(i)), story = AltioraState.getAchievements().some(a => a.id === x.story), name = esc(x.title);
    const now = x.pausedOn ? `Resting since ${G.fmt(x.pausedOn)}` : Proj.STAGES.find(s => s.id === x.stage)?.now ?? '', kept = [['What it’s for', x.goal], ['Feedback', x.feedback], ['Changed', x.change], ['What you learned', x.reflection]].filter(r => r[1]);
    const open = it ? G.act('task', 'Open next step', { id: it.id, label: `Open the next step of ${x.title}` }) : n && todo.has(`project:${x.id}`) ? G.act('advice', 'Open next step', { id: `project:${x.id}`, label: `Open the next step of ${x.title}` }) : '';
    return `<li class="alt-track alt-track--project" data-project="${esc(x.id)}"><div class="alt-track__now"><h3 class="alt-row__title">${name}</h3>
        ${all ? `<span class="alt-parts" aria-hidden="true">${x.milestones.map(m => `<span${m.doneOn ? ' class="is-done"' : ''}></span>`).join('')}</span>` : ''}
        <p class="alt-meta">${esc(all && !x.pausedOn && x.stage !== 'done' ? `${done} of ${G.plural(all, 'part')} done` : now.replace(/\.$/, ''))}${story ? ' · In your story bank' : ''}</p>
        ${n ? `<p class="alt-text" data-project-next><strong>Next:</strong> ${esc(n.text)}</p>` : ''}</div>
      <div class="alt-answers">${open}${n ? '' : G.act('project-resume', x.stage === 'done' ? 'Take it further' : 'Pick it up again', { id: x.id, label: `${x.stage === 'done' ? 'Take' : 'Pick up'} ${x.title} ${x.stage === 'done' ? 'further' : 'again'}` })}${story || (x.stage === 'idea' && !x.log.length) ? '' : G.textLink('project-story', 'Save to my story', x.id, `Save ${x.title} to my story bank`)}</div>
      <div class="alt-track__more">${x.log.length || kept.length ? G.more('What you’ve recorded', `<ul class="alt-points">${kept.map(r => `<li><strong>${r[0]}:</strong> ${esc(r[1])}</li>`).join('')}${[...x.log].reverse().map(l => `<li><strong>${esc(Proj.LOG.find(k => k.id === l.kind)?.label ?? '')}</strong>, ${esc(G.fmt(l.on))}${l.text ? `: ${esc(l.text)}` : ''}</li>`).join('')}</ul>`) : ''}
      ${G.more('Change the aim or the parts', projectForm(x), `data-project-edit${_open === x.id ? ' open' : ''}`)}</div></li>`.replaceAll('class="alt-more"', 'class="alt-more alt-more--small"').replaceAll('alt-action--quiet"', 'alt-action--quiet alt-action--small"');
  }
  // The same record the steps write to. Only a name is needed: everything else can wait, or never be filled in.
  function projectForm(x) {
    const id = k => `pe-${k}-${x.id}`, rows = [...x.milestones, ...(x.milestones.length < AltioraState.MAX_MILESTONES ? [{ id: '', text: '', date: '' }] : [])];
    return `<form class="alt-fields" data-g-form="projectEdit" data-id="${esc(x.id)}">${input(id('title'), 'Name', `name="title" maxlength="120" required value="${esc(x.title)}"`)}
      ${area(id('goal'), 'What it’s for', 'name="goal" rows="2" maxlength="300"', x.goal)}
      ${area(id('outcome'), 'What finished would look like', 'name="outcome" rows="2" maxlength="300"', x.outcome)}
      ${row(select(id('kind'), 'What kind?', opts(Proj.KINDS, Proj.kindOf(x)), 'name="kind"'), select(id('stage'), 'How far is it?', opts(Proj.STAGES, x.stage), 'name="stage"'))}
      <fieldset class="alt-fields"><legend class="alt-row__title">Parts, in order <span class="alt-opt">(a date puts the part in My plan)</span></legend>
      ${rows.map((m, i) => `<div class="alt-fields__row"><input type="hidden" name="mid" value="${esc(m.id)}">${input(id(`m${i}`), m.id ? `Part ${i + 1}${m.doneOn ? ' (done)' : ''}` : 'Add a part', `name="mtext" maxlength="200" value="${esc(m.text)}"`)}${input(id(`d${i}`), 'By', `name="mdate" type="date" value="${esc(m.date)}"`)}</div>`).join('')}
      <p class="alt-meta">Clear a part’s name to remove it.</p></fieldset>
      ${err}<div class="alt-answers">${save('Save changes').replace('alt-action"', 'alt-action alt-action--quiet"')}${x.pausedOn || x.stage === 'done' ? '' : G.textLink('project-rest', 'Rest it for now', x.id)}<button type="button" class="alt-link alt-link--tap" data-g="record-remove" data-kind="projects" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">Remove</button></div></form>`;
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
    const level = (id, body) => `<h3 class="alt-row__title">${esc(Acts.LEVELS.find(l => l.id === id).label)}</h3><ul class="alt-folds">${body}</ul>`;
    return `${select('gi-field', 'Subject area', opts(fields(), f), 'data-g-change="ideaField"')}
      ${level('explore', F.activities.map(a => `<li data-idea="${a.id}">${G.more(`${a.title} (${G.mins(a.minutes)})`, `<ol class="alt-points">${a.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="alt-text"><strong>What you’ll have:</strong> ${esc(a.output)}</p>`)}</li>`).join(''))}
      ${['develop', 'extend'].map(l => level(l, F.projects.filter(a => a.level === l).map(a => `<li data-idea="${a.id}">${G.more(a.title, `${G.projectIdeaHtml(a)}<div class="alt-answers">${have.has(a.id) ? '<span class="alt-meta">Already in your projects</span>' : G.act('idea-start', 'Start this', { id: a.id, label: `Start this: ${a.title}` })}</div>`)}</li>`).join(''))).join('')}
      <p class="alt-meta">Ideas, not requirements. One taken a long way teaches more than several begun.</p>`;
  }
  G.changes.ideaField = el => { _ideas = el.value; const b = document.querySelector('[data-ideas] > .alt-more__body'); if (b) { b.innerHTML = ideasHtml(profile()); G.refocus($('gi-field')); } const o = document.querySelector('[data-places] > .alt-more__body'); if (o) o.innerHTML = G.opportunitiesHtml(_ideas); };

  function renderProgress() {
    const panel = $('panel-progress'), p = profile();
    if (!panel) return;
    const subjects = [...new Set([...(p.subjects ?? []), ...p.gradeLog.map(e => e.subject)])], logged = subjects.filter(s => p.gradeLog.some(e => e.subject === s));
    const todo = p.projects.length ? new Set(G.position().advice.all.map(c => c.key)) : new Set();   // advice there is a step for, planned yet or not
    const tests = [...new Set([...p.attempts.map(a => a.test), ...p.testPlans.map(x => x.test)])].sort((a, b) => Number(p.attempts.some(x => x.test === b)) - Number(p.attempts.some(x => x.test === a)));
    const edit = p.attempts.find(a => a.id === _editing), here = G.nextHereHtml('progress'), first = !here && !logged.length, up = gainHtml(gain());
    const working = p.projects.filter(Proj.active), resting = p.projects.filter(x => !Proj.active(x)), cards = l => `<ul class="alt-tracks">${l.map(x => projectCard(x, todo)).join('')}</ul>`;
    panel.innerHTML = `
    <div class="alt-page alt-wide alt-plan">
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">My progress</h1></header>
      ${up || here ? `<div class="alt-lead-pair">${up}${here}</div>` : ''}
      ${logged.length || p.attempts.length || p.projects.length ? jumpHtml(p, logged, tests) : ''}
      <section class="alt-part" aria-labelledby="progGrades"><h2 class="alt-subheading" id="progGrades" tabindex="-1">Grades</h2>
        ${add('Add a mark', G.gradeForm('progress'), 'data-add-mark', { open: first, main: !here && !first })}
        ${logged.map(s => subjectHtml(p, s)).join('') || '<p class="alt-text">No marks yet. Add the last one you got back.</p>'}
        <div class="alt-folds">${coursesHtml(p)}</div>
      </section>
      <section class="alt-part" aria-labelledby="progTests"><h2 class="alt-subheading" id="progTests" tabindex="-1">Tests</h2>
        ${edit ? '' : add('Add a score', G.attemptForm({ test: tests[0] }), 'data-add-attempt')}
        ${edit ? `<h3 class="alt-row__title">Edit this attempt</h3>${G.attemptForm(edit)}` : ''}
        ${tests.map(id => testHtml(p, id)).join('') || '<p class="alt-text">No admission tests yet. Practice counts too.</p>'}
      </section>
      <section class="alt-part" aria-labelledby="progProjects"><h2 class="alt-subheading" id="progProjects" tabindex="-1">Projects</h2>
        ${add('Add a project', `<form class="alt-fields" data-g-form="project">${input('gp-title', 'What is it?', 'name="title" maxlength="120" required')}
          ${row(select('gp-field', 'Subject area', opts(fields(), plannerFields()[0] ?? '', 'Not sure'), 'name="field"'), select('gp-stage', 'How far is it?', opts(Proj.STAGES, 'try'), 'name="stage"'))}
          ${select('gp-kind', 'What kind?', opts(Proj.KINDS, '', 'Not sure'), 'name="kind"', '(this changes what comes next)')}${err}${save('Add this project')}</form>`, 'data-add-project')}
        ${p.projects.length ? '' : '<p class="alt-text">Anything you’ve made counts: a website, a drawing, an experiment.</p>'}
        ${working.length ? cards(working) : resting.length ? cards(resting) : ''}
        <div class="alt-folds">${working.length && resting.length ? G.more(`Finished or resting (${resting.length})`, cards(resting), 'data-resting') : ''}
        ${G.more('Look for an idea', ideasHtml(p), 'data-ideas')}
        ${G.more('Competitions, lectures and real research', G.opportunitiesHtml(_ideas || plannerFields()[0] || p.projects[0]?.field || fields()[0].id), 'data-places')}</div>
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
  const needsMore = p => draft.blocker || (draft.minutes !== '' && draft.minutes !== p.profile.availability.minutes);
  function renderCheckIn() {
    const panel = $('panel-checkin');
    if (!panel) return;
    if (_result) { panel.innerHTML = resultHtml(); return; }
    if (revision) { panel.innerHTML = revisionHtml(); return; }
    draft = draft ?? freshDraft();
    const p = G.position(), r = AltioraState.getReview(), open = checkInItems(p);
    const doneSince = p.items.filter(i => i.done && (!r.lastOn || i.doneOn >= r.lastOn));
    const came = i => (AltioraOutcomes.needsAnswer(i.type) ? select(`ci-${esc(i.id)}`, AltioraOutcomes.OUTCOMES[i.type].ask, opts(AltioraOutcomes.OUTCOMES[i.type].options, draft.notes[i.id] ?? AltioraOutcomes.implied(i.type), 'Not said'), `data-ci-text="${esc(i.id)}"`)
      : input(`ci-${esc(i.id)}`, 'What came of it?', `maxlength="300" data-ci-text="${esc(i.id)}" value="${esc(draft.notes[i.id] ?? '')}"`, '(optional)'));
    panel.innerHTML = `
    <div class="alt-page alt-wide alt-step-page">
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">Check in</h1><p class="alt-meta">Two minutes. Skip anything.${r.lastOn ? ` Last one: ${esc(G.fmt(r.lastOn))}.` : ''}</p></header>
      <form class="alt-fields" data-g-form="checkin">
        ${open.length ? `<fieldset class="alt-ticks"><legend class="alt-subheading">What did you finish?</legend>${open.map(i => `${check(`data-ci-done="${esc(i.id)}"${draft.done[i.id] ? ' checked' : ''}`, i.text, `${i.dueDate < p.today ? 'Late, ' : ''}${G.day(i.dueDate)}`)}
          <div class="alt-ticks__note${draft.done[i.id] ? '' : ' hidden'}" data-ci-note="${esc(i.id)}">${came(i)}</div>`).join('')}</fieldset>` : '<p class="alt-text">Nothing was due this week.</p>'}
        ${doneSince.length ? `<p class="alt-meta" data-ci-already>Already finished: ${esc(doneSince.slice(-5).map(i => i.text).join('; '))}</p>` : ''}
        ${G.more('Something got in the way, or your time changed?', `<div class="alt-fields">
        ${select('ciMinutes', 'How much time do you have this week?', G.minutesOptions(draft.minutes === '' ? null : draft.minutes, 'Not sure'), 'data-ci="minutes"')}
        ${select('ciBlocker', 'What got in the way?', opts(BLOCKERS, draft.blocker), 'data-ci="blocker"')}
        <div class="alt-fields__row${draft.blocker === 'exams' ? '' : ' hidden'}" data-ci-exams>${input('ciFrom', 'Exams from', `type="date" data-ci="from" value="${esc(draft.from)}"`)}${input('ciTo', 'to', `type="date" data-ci="to" value="${esc(draft.to)}"`)}</div>
        ${select('ciReason', 'What matters most now?', opts(AltioraCounsel.REASONS, draft.reason, 'No change'), 'data-ci="reason"')}
        <div class="alt-row__acts">${G.textLink('t-tool', 'Add a mark', 'progress')}${G.textLink('t-tool', 'Change my courses', 'shortlist')}${G.textLink('t-tool', 'Change my entry year', 'profile')}</div><p class="alt-meta">Your answers here are kept.</p></div>`, `data-ci-more${!open.length || needsMore(p) ? ' open' : ''}`)}
        ${err}
        <div class="alt-answers">${save('See my updated week')}${G.textLink('ci-skip', 'Skip this week')}</div>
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
  // The time the week would take, beside the time there is.
  function loadHtml(planned, free) {
    const over = free != null && planned > free;
    return `<div class="alt-load" data-ci-load>${free ? `<span class="alt-load__bar" aria-hidden="true" style="--w:${Math.min(100, Math.round((100 * planned) / free))}%"></span>` : ''}<p class="alt-meta">${planned ? `<strong>${G.mins(planned)}</strong> planned` : 'Nothing planned'}${free == null ? '' : ` of ${free ? G.mins(free) : 'no time'} available${over ? '. That’s more than you have' : ''}`}</p></div>`;
  }
  function revisionHtml() {
    const v = revision, p = G.position();
    // A reason every change shares is said once, above them.
    const group = (id, title, changes, line) => {
      if (!changes.length) return '';
      const why = changes.length > 1 && changes[0].reason && changes.every(t => t.reason === changes[0].reason) ? changes[0].reason : '';
      return `<fieldset class="alt-ticks" data-group="${id}"><legend class="alt-row__title">${title} (${changes.length})</legend>${why ? `<p class="alt-meta">${esc(why)}</p>` : ''}
        ${changes.map(t => check(`data-ci-accept="${esc(t.key)}"${v.refused.has(t.key) ? '' : ' checked'}`, t.text, [line(t), why ? '' : t.reason].filter(Boolean).join(' '))).join('')}</fieldset>`;
    };
    const paused = group('paused', 'Paused', v.paused, () => '');
    return `<div class="alt-page alt-wide alt-step-page"><header class="alt-top"><h1 class="alt-heading" tabindex="-1">Your suggested week</h1><p class="alt-text" data-ci-summary>${esc(v.summary)}</p></header>
      ${loadHtml(v.load.planned, v.minutes)}
      ${v.urgent.length ? `<section class="alt-part"><h2 class="alt-row__title">Close dates</h2>${list(v.urgent.map(e => G.dateRow(e, p)).join(''))}</section>` : ''}
      ${v.moved.length || v.added.length || v.paused.length ? '<p class="alt-meta">Untick any change you don’t want. Nothing is saved yet.</p>' : ''}
      ${group('moved', 'Moved', v.moved, t => `${G.day(t.from)} to ${G.day(t.dueDate)}.`)}
      ${group('added', 'Added', v.added, t => `${G.day(t.dueDate)}${t.minutes ? `, ${G.mins(t.minutes)}` : ''}.`)}
      ${v.paused.length > 3 ? G.more(`Paused (${v.paused.length})`, paused, 'data-ci-paused') : paused}
      ${v.kept.length ? `<div data-group="kept">${G.more(`Kept as it was (${v.kept.length})`, list(v.kept.map(t => `<li class="alt-row"><div><strong class="alt-row__title">${esc(t.text)}</strong><p class="alt-meta">${esc(G.day(t.dueDate))}${t.reason ? `. ${esc(t.reason)}` : ''}</p></div></li>`).join('')))}</div>` : ''}
      <div class="alt-answers">${G.act('ci-accept', 'Use this plan', { kind: '' })}${G.act('ci-keep', 'Keep my old plan')}${G.textLink('ci-back', 'Change my answers')}</div>
      <div class="alt-meta alt-basis">${adviceLabelHtml(G.BASIS)}</div></div>`;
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
    return `<div class="alt-page alt-wide alt-step-page"><header class="alt-top"><h1 class="alt-heading" tabindex="-1">${_result.accept ? 'Your week is updated' : 'Your plan stays as it was'}</h1><p class="alt-meta">Next check-in: ${esc(G.day(_result.nextOn))}</p></header>
      ${week.length ? `<ol class="alt-line" data-ci-week>${week.map((e, i) => `<li class="alt-stop${i ? '' : ' alt-stop--now'}"><p class="alt-eyebrow">${esc(G.day(e.date))}</p><p class="alt-row__title">${esc(e.title)}</p></li>`).join('')}</ol>` : '<p class="alt-text">Nothing is planned for this week.</p>'}
      <div class="alt-answers">${G.act('go-home', 'Go to this week', { kind: '' })}${AltioraState.getReview().undo ? G.textLink('undo', 'Undo this') : ''}${G.textLink('checkin-export', 'Add the check-in to my calendar')}</div>
      <p class="alt-meta">Altiora can’t remind you, so a calendar entry helps.</p></div>`;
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

  /* ─── The first questions ─── */
  // What they say is in first-questions.js, which can show them before this file has loaded.
  G.showReason = () => {
    AltioraFirst.put($('reasonCards'), AltioraFirst.reasonCards(AltioraState.getProfile().visitReason));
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
    wireYears(document.querySelector('#aboutForm .alt-year'));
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
  // One year is all there is to choose, so choosing it closes the list. Arrow keys only move through the years:
  // Space or Escape closes it for a keyboard. Set on the list itself each time it is drawn.
  function wireYears(list) {
    if (!list) return;
    let arrow = false;
    const close = () => { list.open = false; list.querySelector('summary').focus({ preventScroll: true }); };
    list.addEventListener('keydown', e => {
      arrow = e.key.startsWith('Arrow');
      if (list.open && (e.key === 'Escape' || (e.key === ' ' && e.target.checked))) { e.preventDefault(); close(); }
    });
    list.addEventListener('keyup', () => { arrow = false; });
    list.addEventListener('click', e => { if (!arrow && e.target.name === 'entry') close(); });
  }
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

  /* ─── Profile: entry year, reason and time (rows for renderProfilePanel, which passes how a row is drawn) ─── */
  G.fields = { select, input, area };
  G.profileTimeHtml = row => {
    const c = planningContext(), p = c.profile, base = c.suggestedEntry ?? new Date().getFullYear() + 1, te = AltioraState.getState().targetEntry, a = p.availability ?? { minutes: null, blocks: [] };
    const years = [...new Set([base - 1, base, base + 1, base + 2, ...(p.entryYear ? [p.entryYear] : [])])].sort();
    const list = years.map(y => ({ id: String(y), label: `${y}${y === c.suggestedEntry ? ' (usual for your year group)' : ''}` })).concat([{ id: 'unsure', label: 'I’m not sure' }]);
    const off = a.blocks.length, time = [a.minutes == null ? '' : a.minutes ? `${AltioraCheckIn.hours(a.minutes)} a week` : 'No time this week', off ? `${off} ${off === 1 ? 'break' : 'breaks'} planned` : ''].filter(Boolean).join(' · ');
    return `${row('entry', 'Starting university', p.entryUnsure ? 'Not sure yet' : c.entryYear ? `${c.entryYear}` : '', `<div class="alt-fields">${select('pfEntry', 'Entry year', opts(list, p.entryUnsure ? 'unsure' : String(c.entryYear ?? '')), 'data-g-change="entryYear"')}
      ${savedCourses().length ? G.more('A different entry year for one course', `<div class="alt-fields"><p class="alt-text">For example, if one application is for after a gap year.</p>${savedCourses().map((x, i) => select(`pfTe${i}`, courseShortLabel(x), opts(years.map(y => ({ id: String(y), label: String(y) })), te[x.id] ? String(te[x.id]) : '', 'Same as above'), `data-g-change="targetEntry" data-id="${esc(x.id)}"`)).join('')}</div>`, 'data-entry-each') : ''}</div>`)}
      ${row('reason', 'What you’re here for', AltioraCounsel.REASONS.find(r => r.id === p.visitReason)?.label ?? '', `<div class="alt-fields">${select('pfReason', 'What would help most?', opts(AltioraCounsel.REASONS.filter(r => !r.past || r.id === p.visitReason), p.visitReason ?? '', 'Not set'), 'data-g-change="visitReason"')}</div>`)}
      ${row('time', 'Time you have', time, G.availabilityHtml({ profile: p }, 'profile'))}`;
  };
  G.changes.entryYear = el => { AltioraState.setEntryYear(el.value === 'unsure' ? 'unsure' : Number(el.value)); };
  G.changes.visitReason = el => { AltioraState.setProfile({ visitReason: el.value || null }); };
  G.changes.targetEntry = el => { AltioraState.setTargetEntry(el.dataset.id, el.value ? Number(el.value) : null); };

  Object.assign(G.views, { progress: renderProgress, checkin: renderCheckIn });
})();
