/* ═══════════════════════════════════════════════════════════════
 * Altiora — guide-tasks.js: the page a step opens.
 *
 * Every step has the same frame: what to do, what shows it's done, a place
 * to write, and Done / Move / Not relevant / I need help. Some kinds have
 * their own body: a meeting agenda, a source check, a course comparison, a
 * mark to log, an activity, a project stage, a date to add.
 *
 * What the student writes is saved as they leave each box, on this device,
 * in the step's own `data`. It is never part of a shared copy.
 * A tick is only a tick: nothing here infers that anything improved.
 *
 * Classic script, browser only. Loaded after guide-ui.js.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, esc, state, switchMode, courses, savedCourses, courseShortLabel, courseOfficialUrl, courseRequirementRecords, currentRequirementsCycle,
   toggleShortlist, showToast, isoToday, profileOptions,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraProgress, AltioraActivities, AltioraTrustUI, AltioraOutcomes, AltioraGuide */
(() => {
  const G = AltioraGuide, Time = AltioraTimeline, UI = AltioraTrustUI, Acts = AltioraActivities, Out = AltioraOutcomes;
  let _id = '';          // the step on screen
  let _justDone = false; // show what comes next

  /* ─── Small form pieces ─── */
  const area = (it, key, label, { rows = 2, hint = '' } = {}) => `<label class="achv__label" for="t-${key}">${esc(label)}${hint ? ` <span class="achv__opt">${esc(hint)}</span>` : ''}
    <textarea id="t-${key}" class="achv__input achv__textarea" rows="${rows}" maxlength="1000" data-t-field="${key}">${esc(it.data[key] ?? '')}</textarea></label>`;
  const line = (it, key, label, { type = 'text', hint = '' } = {}) => `<label class="achv__label" for="t-${key}">${esc(label)}${hint ? ` <span class="achv__opt">${esc(hint)}</span>` : ''}
    <input id="t-${key}" class="achv__input" type="${type}" maxlength="300" data-t-field="${key}" value="${esc(it.data[key] ?? '')}"></label>`;
  const followUp = it => `<label class="achv__label" for="t-follow">Look at this again on <span class="achv__opt">(optional)</span><input id="t-follow" class="achv__input" type="date" min="${isoToday()}" data-t-follow value="${esc(it.followUp)}"></label>`;
  const targetsOf = it => it.targetIds.map(id => courses.find(c => c.id === id)).filter(Boolean);
  const official = (url, label) => (url ? `<p class="reqs__meta"><span class="reqs__sources">${UI.sourceLinkHtml({ url, label })}</span></p>` : '');
  const testSource = id => { const t = AltioraProgress.TESTS[id]; return t ? `<p class="reqs__meta"><span class="reqs__sources">${UI.sourceLinksHtml([t.source, t.practice])}</span>${UI.lastCheckedHtml(t.checked)}</p>` : `<p class="card-uni-note">Use the ${esc(id)}’s own official site for practice and dates.</p>`; };

  /* ─── Bodies by kind ─── */
  const agendaText = it => [`Meeting about: ${it.params.subjects || 'my subjects'}`, '', `1. Last piece of work: ${it.data.piece1 || ''}`, `2. The one before: ${it.data.piece2 || ''}`, `What went wrong in both: ${it.data.pattern || ''}`, `Question 1: ${it.data.q1 || ''}`, `Question 2: ${it.data.q2 || ''}`].join('\n');
  function meetingRecord(it) {
    return `<div class="achv__form"><h2 class="home-card__title">After you’ve met</h2>
      ${line(it, 'topic', 'The one topic to improve first')}
      ${area(it, 'feedback', 'What your teacher said')}
      ${line(it, 'proof', 'How you’ll both know it’s better', { hint: '(for example, a score on a similar question)' })}
      ${followUp(it)}</div>`;
  }
  const BODY = {
    agenda: it => {
      const meeting = AltioraState.getPlanItems().find(i => i.type === 'meeting' && i.priorityKey === it.priorityKey);
      return `<div class="achv__form"><h2 class="home-card__title">Your agenda${it.params.subjects ? `: ${esc(it.params.subjects)}` : ''}</h2>
        ${line(it, 'piece1', 'Your last marked piece of work', { hint: '(title and mark)' })}${line(it, 'piece2', 'The one before it', { hint: '(title and mark)' })}
        ${area(it, 'pattern', 'What went wrong in both')}
        ${area(it, 'q1', 'First question to ask', { hint: '(for example, “Which topic would gain me the most marks?”)' })}${area(it, 'q2', 'Second question', { hint: '(for example, “What would show you I’m ready for a higher prediction?”)' })}
        <div class="home-next__actions"><button type="button" class="home-next__btn" data-g="t-copy">Copy my agenda</button></div></div>
        <p class="card-uni-note">${meeting ? `${G.link('task', 'Already met? Record what you agreed', meeting.id)}` : 'After you’ve met, record what you agreed in the next step.'}</p>`;
    },
    meeting: meetingRecord,
    'log-grade': it => `<p class="card-uni-note">Saving a mark finishes this step.</p>${G.gradeForm('task', { subject: (it.text.match(/^Add your next (.+) mark$/) ?? [])[1] ?? '' })}`,
    'error-pattern': it => `<div class="achv__form">${area(it, 'pattern', 'The biggest group of lost marks, and one example', { rows: 3 })}</div>`,
    'source-check': it => {
      const c = targetsOf(it)[0];
      if (!c) return '';
      const recs = courseRequirementRecords(c).filter(r => it.requirementIds.includes(r.id)), url = courseOfficialUrl(c);
      const LAB = { '': 'Not looked at yet', same: 'Same as Altiora shows', diff: 'Different', none: 'Not published yet for my year' };
      const sel = (k, name, note) => `<label class="achv__label" for="t-${k}">${esc(name)}${note ? `<span class="card-uni-note">${esc(note)}</span>` : ''}<div class="select-wrap"><select id="t-${k}" class="achv__select" data-t-field="${k}">${Object.entries(LAB).map(([v, l]) => `<option value="${v}"${(it.data[k] ?? '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></label>`;
      const list = recs.map((r, i) => sel(`c${i}`, r.categoryLabel, r.value ? `Altiora shows: ${r.value}` : 'Altiora has nothing checked here.'));
      return `<div class="achv__form"><h2 class="home-card__title">${esc(courseShortLabel(c))}</h2>${official(url, 'Official course page')}
        ${list.length ? list.join('') : sel('c0', 'Entry requirements', `Altiora’s are for ${currentRequirementsCycle()?.label ?? 'another year'}.`)}
        ${area(it, 'note', 'What the page says for your entry year')}${followUp(it)}
        <p class="card-uni-note">This is your own note. It doesn’t change what Altiora shows as checked.</p></div>`;
    },
    compare: it => {
      const p = G.position(), t = p.targets[0], alts = G.alternatives(p);
      if (!t) return '<p>Save a course first, then come back to compare.</p>';
      const mine = AltioraCounsel.readTarget(t), saved = new Set(savedCourses().map(c => c.id));
      const box = (id, name, uni, asks, yours, sure, checked, src, own) => {
        const c = courses.find(x => x.id === id);
        return `<li class="home-card" data-compare="${esc(id)}"><h3 class="home-card__title">${esc(name)}</h3>
          <dl class="home-card__dl"><div><dt>University</dt><dd>${esc(uni)}${c?.country ? `, ${esc(c.country)}` : ''}</dd></div><div><dt>Course</dt><dd>${esc(c?.name ?? '')}</dd></div>
          <div><dt>Asks for</dt><dd>${asks ? esc(asks) : UI.insufficientDataHtml()}</dd></div><div><dt>You entered</dt><dd>${esc(yours || 'No grades yet')}</dd></div></dl>
          <p class="reqs__meta">${UI.statusBadgeHtml(sure ? 'verified' : 'partial')}${UI.lastCheckedHtml(checked)}<span class="reqs__sources">${UI.sourceLinkHtml({ url: src || courseOfficialUrl(c), label: 'Official page' })}</span></p>
          ${line(it, `why-${id.replace(/[^\w-]/g, '')}`.slice(0, 40), own ? 'Why you want this one' : 'Why you might want this one')}
          ${own ? '<p class="card-uni-note">Your first choice. Nothing here removes it.</p>' : `<div class="home-next__actions"><button type="button" class="home-next__btn" data-g="t-save-course" data-id="${esc(id)}">${saved.has(id) ? 'Saved ✓' : 'Save this course too'}</button></div>`}</li>`;
      };
      return `<ul class="home-list-plain week-compare">${box(t.id, t.name, t.university, mine.offer?.required, mine.offer?.yours, mine.sure, mine.offer?.lastChecked, mine.offer?.sourceUrl, true)}
        ${alts.list.map(a => box(a.id, a.name, a.university, a.required, a.yours, a.sure, a.lastChecked, a.sourceUrl, false)).join('')}</ul>
        ${alts.list.length ? '<p class="card-uni-note">Your grades meet the grades these ask for, on what Altiora has read. Popular courses still turn down many people who meet them. Compare what you’d study, where you’d live and what it costs.</p>' : `<p class="card-uni-note" data-coverage-limit>${esc(alts.limit)}</p>`}`;
    },
    activity: it => {
      const a = Acts.FIELDS[it.params.field]?.activities.find(x => x.id === it.params.activity);
      if (!a) return '';
      const has = AltioraState.getProfile().projects.some(p => p.title === a.title);
      return `<ol class="reqs__items week-steps">${a.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="card-uni-note"><strong>What you’ll have:</strong> ${esc(a.output)}</p>
        <div class="achv__form">${area(it, 'note', 'What happened', { rows: 3 })}${area(it, 'reflect', a.reflect)}</div>
        <div class="home-next__actions">${has ? '<span class="reqs__date">Saved as a project</span>' : '<button type="button" class="home-next__btn" data-g="t-project">Keep going: make this a project</button>'}</div>`;
    },
    reflect: it => `<div class="achv__form">${line(it, 'prefer', 'Which one would you do again?')}${area(it, 'note', 'Why, and what you’d try next')}</div>`,
    'project-feedback': it => projectBody(it, 'feedback', 'What they did, and what confused them'),
    'project-change': it => projectBody(it, 'change', 'The problem, what you changed, and what happened next'),
    'project-reflect': it => `${projectBody(it, 'reflection', 'What you set out to do, what went wrong and what you’d do differently')}
      <label class="applying-task"><input type="checkbox" class="applying-task__box" id="t-consent"><span class="applying-task__body"><span class="applying-task__label">Also save this to my story bank</span><span class="applying-task__detail">Only if you want to use it later. You can edit or delete it there.</span></span></label>`,
    'test-sections': it => { const a = AltioraState.getProfile().attempts.find(x => x.id === it.params.attempt); return a ? G.attemptForm(a) : G.attemptForm({ test: it.params.test }); },
    'test-timed': it => `<p class="card-uni-note">Saving an attempt finishes this step.</p>${testSource(it.params.test)}${G.attemptForm({ test: it.params.test })}`,
    'test-try': it => `${testSource(it.params.test)}<div class="achv__form">${line(it, 'weak', 'Your weakest topic')}${area(it, 'note', 'What to practise next')}</div>`,
    'test-check': it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'Does your entry year need it?')}${followUp(it)}</div>`,
    'test-book': it => `${testSource(it.params.test)}<div class="achv__form">${line(it, 'sitting', 'Your test date', { type: 'date' })}<p class="card-uni-note">Registering, booking, sitting and getting results are separate dates. Add each one you find in My plan.</p></div>`,
    'test-review': it => `${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'Your biggest group of mistakes', { rows: 3 })}</div>`,
    'test-reason': it => `<div class="achv__form">${area(it, 'note', 'Any other reason to keep it?')}</div><div class="home-next__actions"><button type="button" class="home-next__btn" data-g="t-pause-test" data-id="${esc(it.params.test)}">Pause my ${esc(it.params.test)} steps</button></div><p class="card-uni-note">Your scores stay saved. You can bring the steps back.</p>`,
    'ask-school': () => `${G.ownDateForm('task', G.position(), 'Add your school’s date', 'It goes in your plan next to the university’s date. Altiora plans from whichever is earlier.')}`,
    'date-check': it => `${official(it.params.url, 'Official source')}${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}${G.ownDateForm('task', G.position(), 'Add the date you found', 'It’s saved as added by you. Choose who set it.')}<div class="achv__form">${followUp(it)}</div>`,
    'exam-dates': () => `<form data-g-form="block" data-where="task" class="achv__form"><input type="hidden" name="kind" value="exams"><div class="achv__form-row">
      <label class="achv__label" for="t-from">First exam<input id="t-from" name="from" type="date" class="achv__input" required></label>
      <label class="achv__label" for="t-to">Last exam<input id="t-to" name="to" type="date" class="achv__input" required></label></div>
      <p class="achv__error hidden" role="alert"></p><div class="achv__form-actions"><button type="submit" class="fo-btn">Save my exam dates</button></div></form>`,
    'interview-check': it => targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join(''),
    submit: it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}<div class="achv__form">${line(it, 'sent', 'The day you sent it', { type: 'date', hint: '(leave blank for today)' })}</div>`,
    'offer-conditions': it => `<div class="achv__form">${area(it, 'conditions', 'What the offer asks for', { rows: 3 })}${line(it, 'replyBy', 'Reply by', { type: 'date' })}</div>`,
    'test-late': it => `${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'What they told you')}</div>`,
    'subject-check': it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}<div class="achv__form">${area(it, 'note', 'What the page says, and what your school said')}</div>`,
  };
  function projectBody(it, key, label) {
    const p = AltioraState.getProfile().projects.find(x => x.id === it.params.project);
    if (!p) return '';
    return `<div class="achv__form">${p.feedback && key !== 'feedback' ? `<p class="card-uni-note"><strong>What confused them:</strong> ${esc(p.feedback)}</p>` : ''}${p.change && key === 'reflection' ? `<p class="card-uni-note"><strong>What you changed:</strong> ${esc(p.change)}</p>` : ''}
      <label class="achv__label" for="t-project">${esc(label)}<textarea id="t-project" class="achv__input achv__textarea" rows="4" maxlength="1000" data-t-project="${key}" data-id="${esc(p.id)}">${esc(p[key])}</textarea></label></div>`;
  }
  // The tool that does the work of a step, when there is one.
  const TOOL = { subjects: ['whatif', 'Compare subject choices'], 'find-course': ['reverse', 'Find a course'], story: ['story', 'Open my story bank'], draft: ['applying', 'Open statement practice'], review: ['applying', 'Open statement practice'], reference: ['applying', 'Open Applications'],
    'missed-date': ['timeline', 'See the original date'], grades: ['progress', 'Open My progress'], decide: ['progress', 'See my marks'], 'term-review': ['progress', 'Add last term’s marks'], predicted: ['profile', 'Add my predicted grades'], notes: ['story', 'Open my story bank'],
    'interview-check': ['interview', 'Open Interview practice'], 'interview-practise': ['interview', 'Open Interview practice'], 'settle-list': ['shortlist', 'Open my Shortlist'], 'final-check': ['shortlist', 'Open my Shortlist'], 'compare-offers': ['applying', 'See my offers'], 'next-route': ['reverse', 'Find a course'], 'late-options': ['reverse', 'Find a course'], 'field-review': ['strengths', 'Explore other subjects'], project: ['progress', 'Open my projects'], test: ['progress', 'Open my tests'] };

  /* ─── The page ─── */
  function renderTask() {
    const panel = $('panel-task'), it = AltioraState.getPlanItems().find(i => i.id === _id);
    if (!panel) return;
    if (!it) { panel.innerHTML = `<h1 class="applying__title" tabindex="-1">This step isn’t in your plan any more</h1><div class="home-next__actions">${G.btn('go-plan', 'Open my plan', { primary: true })}</div>`; return; }
    if (it.done) { renderDone(panel, it); return; }
    const p = G.position(), c = p.advice.all.find(x => x.key === it.priorityKey), g = AltioraCounsel.GUIDES[it.type], today = p.today, tool = TOOL[it.type], small = it.data.small === 'yes';
    const bare = ['late-options', 'exam-check'].includes(it.type), generic = !BODY[it.type] && !tool, ask = Out.OUTCOMES[it.type];
    panel.innerHTML = `
    <div class="applying week week-task">
      <header class="applying__header"><span class="home-next__eyebrow">${esc(it.priorityTitle && it.priorityTitle !== it.text ? it.priorityTitle : G.areaLabel(it.area))}</span>
        <h1 class="applying__title" tabindex="-1">${esc(it.text)}</h1>
        <p class="applying__sub">${[small ? '5 min to start' : G.mins(it.minutes), `${it.pinned ? 'you chose' : 'suggested for'} ${G.day(it.dueDate)}`, it.dueDate < today && !it.outcome ? 'late' : ''].filter(Boolean).map(esc).join(' · ')}</p></header>
      ${c ? `<p class="week-card__why">${esc(c.why)}</p>` : ''}
      ${c?.objective ? `<p class="achv-card__meta" data-objective><strong>Working towards:</strong> ${esc(c.objective)}${c.milestone ? ` <strong>Next milestone:</strong> ${esc(c.milestone.title)}, ${esc(G.when1(c.milestone))}.` : ''}</p>` : ''}
      ${small && g ? `<section class="home-card" data-smaller><h2 class="home-card__title">Just start with this</h2><p>${esc(g.smaller)}</p><p class="card-uni-note">That’s enough for today. If you’re still stuck, show this page to a teacher, a parent or a school adviser.</p></section>` : ''}
      ${it.type !== 'activity' && g?.steps.length ? `<ol class="reqs__items week-steps">${g.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${BODY[it.type]?.(it) ?? ''}
      ${tool ? `<div class="home-next__actions">${G.btn('t-tool', tool[1], { id: tool[0] })}</div>` : ''}
      ${(generic || tool) && !bare ? `<div class="achv__form">${area(it, 'note', 'Your notes', { hint: '(optional)', rows: 3 })}</div>` : ''}
      ${g?.evidence ? `<p class="card-uni-note" data-evidence><strong>You’re done when you have:</strong> ${esc(g.evidence.charAt(0).toLowerCase() + g.evidence.slice(1))}</p>` : ''}
      <p class="achv__note" role="status" data-t-status></p>
      ${it.outcome ? `<p class="card-uni-note" data-outcome-now>Last time: ${esc(Out.label(it))}.</p>` : ''}
      ${ask ? `<section class="home-card" aria-labelledby="tAsk" data-outcome><h2 class="home-card__title" id="tAsk" tabindex="-1">${esc(ask.ask)}</h2><div class="home-next__actions week-answers" role="group" aria-labelledby="tAsk">${ask.options.map(o => `<button type="button" class="home-next__btn" data-g="t-answer" data-id="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div><p class="card-uni-note">${ask.options.every(o => o.again) ? 'It comes back later.' : 'One answer finishes this step. Waiting or unclear keeps it open.'}</p></section>` : ''}
      <div class="home-next__actions">${ask ? '' : G.btn('done', 'Done', { id: it.id, primary: true })}${small ? '' : G.btn('t-help', 'I need help', { id: it.id })}${G.btn('move', 'Move', { id: it.id })}${G.btn('t-drop', 'Not relevant', { id: it.id })}</div>
      <div class="week-move hidden" data-move-slot="${esc(it.id)}"></div>
      ${c ? G.whyHtml(c) : `<p class="card-uni-note">${it.origin === 'student' ? 'You added this.' : 'From an earlier version of your plan.'}</p>`}
      <p class="card-uni-note">What you write is saved on this device only.</p>
    </div>`;
  }

  function renderDone(panel, it) {
    const p = G.position(), next = p.items.filter(i => Time.isOpen(i) && i.id !== it.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    const follows = p.items.find(i => Time.isOpen(i) && i.priorityKey === it.priorityKey && i.id !== it.id) ?? next;
    const wrote = Object.entries(it.data).some(([k, v]) => k !== 'small' && v);
    const reflectOn = ['activity', 'practice', 'fix-concepts', 'fix-application', 'fix-timing', 'fix-technique', 'project-change', 'test-review', 'error-pattern', 'meeting'].includes(it.type);
    panel.innerHTML = `
    <div class="applying week week-task">
      <header class="applying__header"><h1 class="applying__title" tabindex="-1">${_justDone ? 'Done' : 'Finished'}: ${esc(it.text)}</h1><p class="applying__sub">${esc(G.fmt(it.doneOn || it.dueDate))}</p></header>
      ${Out.label(it) ? `<p data-outcome-done><strong>${esc(Out.OUTCOMES[it.type].ask)}</strong> ${esc(Out.label(it))}.${Out.option(it.type, it.outcome)?.then ? ` ${esc(Out.option(it.type, it.outcome).then)}` : ''}</p>` : ''}
      ${wrote ? `<dl class="home-card__dl">${Object.entries(it.data).filter(([k, v]) => !['small', 'asked', 'since'].includes(k) && v).map(([k, v]) => `<div><dt>${esc(({ topic: 'Topic', feedback: 'What was said', pattern: 'The pattern', note: 'Your note', prefer: 'You’d do again', reflect: 'Your answer', weak: 'Weakest topic', conditions: 'The offer asks for', replyBy: 'Reply by', sent: 'Sent on', sitting: 'Your test date', proof: 'How you’ll know' })[k] ?? 'You wrote')}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
      : reflectOn ? `<div class="achv__form" data-reflect>${area(it, 'note', 'What came of it?', { hint: '(optional, one line is plenty)' })}</div><p class="card-uni-note">Altiora doesn’t assume anything improved. Your next mark will show that.</p>` : ''}
      ${it.followUp ? `<p class="card-uni-note">You’ll come back to this on ${esc(G.fmt(it.followUp))}.</p>` : ''}
      ${follows ? `<section class="home-card"><h2 class="home-card__title">Next: ${esc(follows.text)}</h2><p>${esc(G.day(follows.dueDate))}${follows.minutes ? ` · ${G.mins(follows.minutes)}` : ''}</p></section>` : ''}
      <div class="home-next__actions">${G.btn('go-home', 'Back to this week', { primary: true })}${follows ? G.btn('task', 'Open the next step', { id: follows.id }) : ''}${G.btn('undone', 'Not done after all', { id: it.id })}</div>
    </div>`;
  }

  G.openTask = (id, { fresh = true } = {}) => {
    if (_id !== id) _justDone = false;
    _id = id;
    if (fresh) G.quiet(() => { const it = G.item(id); if (it && !it.done && !it.started) AltioraState.updatePlanItem(id, { started: true }); });
    switchMode('task');
    window.scrollTo(0, 0);
    document.querySelector('#panel-task h1')?.focus({ preventScroll: true });
  };
  G.taskRoute = () => _id;
  G.setTask = id => { if (id !== _id) _justDone = false; _id = id; };
  // outcome: undefined asks for one where the kind of step has answers; '' finishes without (a record was added instead).
  G.finish = (id, outcome) => {
    const it = G.item(id);
    if (!it) return;
    if (outcome === undefined && Out.needsAnswer(it.type)) { G.openTask(id); const h = $('tAsk'); h?.scrollIntoView({ block: 'center' }); h?.focus({ preventScroll: true }); return; }
    G.change(id, { done: true, doneOn: isoToday(), outcome: outcome ?? '' });
    advance(it);
    if (it.type === 'offer-conditions' && it.data.replyBy) G.quiet(() => AltioraState.addDeadline({ title: `Reply to ${targetsOf(it)[0] ? courseShortLabel(targetsOf(it)[0]) : 'my offer'}`, date: it.data.replyBy, owner: 'me', courseId: it.targetIds[0] ?? null }));
    const to = outcome ? G.applyEffects(Out.effects(it, outcome, { today: isoToday(), ...G.where(it) }).map(e => ({ ...e, not: id }))) : '';
    if (to) { switchMode(to); window.scrollTo(0, 0); return; }
    _id = id;
    _justDone = true;
    G.openTask(id, { fresh: false });
  };
  // A project moves on when the student finishes a stage of it with something written.
  function advance(it) {
    const to = { 'project-feedback': ['feedback', 'feedback'], 'project-change': ['change', 'change'], 'project-reflect': ['reflection', 'done'] }[it.type];
    const p = to && AltioraState.getProfile().projects.find(x => x.id === it.params.project);
    if (!p || !p[to[0]]) return;
    if (it.type === 'project-reflect' && $('t-consent')?.checked) {
      AltioraState.addAchievement({ type: 'project', title: p.title, whatIDid: p.change, whatItTaught: p.reflection, situation: p.feedback, fields: p.field ? [p.field] : [] });
      showToast('Saved to your story bank');
    }
    AltioraState.updateRecord('projects', p.id, { stage: to[1] });
  }

  let _saved = 0;
  function saveField(el) {
    const it = G.item(_id);
    if (!it) return;
    if (el.dataset.tField) G.change(_id, { data: { ...it.data, [el.dataset.tField]: el.value }, started: true });
    else if ('tFollow' in el.dataset) G.change(_id, { followUp: el.value });
    else if (el.dataset.tProject) AltioraState.updateRecord('projects', el.dataset.id, { [el.dataset.tProject]: el.value });
    else return;
    const s = document.querySelector('[data-t-status]');
    if (s) s.textContent = `Saved${_saved++ % 2 ? ' ' : ''}`;
  }

  Object.assign(G.acts, {
    'go-home': () => G.go('home'),
    't-tool': id => { switchMode(id); window.scrollTo(0, 0); },
    't-help': id => { const it = G.item(id); G.change(id, { data: { ...it.data, small: 'yes' }, started: true }); renderTask(); document.querySelector('[data-smaller] h2')?.scrollIntoView({ block: 'center' }); },
    't-answer': id => {
      const it = G.item(_id), o = it && Out.option(it.type, id);
      if (!o) return;
      if (!o.again) { G.finish(_id, o.id); return; }
      const kept = Out.reopen(it, o, isoToday());
      G.change(_id, kept);
      showToast(`Kept open. It comes back on ${G.day(kept.dueDate)}.`);
      G.go('home');
    },
    't-drop': id => { G.change(id, { status: 'dismissed' }); showToast('Set aside. Bring it back from My plan.'); G.go('home'); },
    undone: id => { G.change(id, { done: false, doneOn: '', outcome: '' }); _justDone = false; renderTask(); },
    't-copy': async () => { const it = G.item(_id); try { await navigator.clipboard.writeText(agendaText(it)); showToast('Agenda copied'); } catch { showToast('Couldn’t copy. Select the text instead.'); } },
    't-save-course': id => { if (!AltioraState.isInShortlist(id)) toggleShortlist(id); const b = document.querySelector(`[data-g="t-save-course"][data-id="${CSS.escape(id)}"]`); if (b) b.textContent = 'Saved ✓'; },
    't-project': () => { const it = G.item(_id), a = Acts.FIELDS[it.params.field].activities.find(x => x.id === it.params.activity); AltioraState.addRecord('projects', { title: a.title, field: it.params.field, stage: 'try', startedOn: isoToday() }); renderTask(); },
    't-pause-test': id => {
      G.quiet(() => AltioraState.getPlanItems().filter(i => Time.isOpen(i) && i.params.test === id && i.id !== _id).forEach(i => AltioraState.updatePlanItem(i.id, { status: 'paused' })));
      G.finish(_id, '');
      showToast(`${id} steps paused. Your scores are kept.`);
    },
  });
  // A date added from a step that asked for one finishes that step.
  const addDate = G.forms.date;
  G.forms.date = f => {
    const n = AltioraState.getDeadlines().length;
    addDate(f);
    if (f.dataset.where === 'task' && AltioraState.getDeadlines().length > n) G.finish(_id, '');
  };
  document.addEventListener('change', e => { if (state.mode === 'task') saveField(e.target); });

  /* ─── What happened to each application (Applications page) ─── */
  const STATUS = [{ id: '', label: 'Not sent yet' }, { id: 'submitted', label: 'Sent' }, { id: 'not-applying', label: 'Not applying' }];
  const DECISION = [{ id: '', label: 'Nothing yet' }, { id: 'offer', label: 'Offer' }, { id: 'conditional', label: 'Offer with conditions' }, { id: 'waitlist', label: 'Waiting list' }, { id: 'rejected', label: 'No place' }];
  const REPLY = [{ id: '', label: 'Not yet' }, { id: 'accepted', label: 'Accepted' }, { id: 'declined', label: 'Turned down' }];
  G.applicationsHtml = () => {
    const p = G.position(), apps = AltioraState.getJourney().applications;
    if (!p.targets.length || !(p.life.months == null || p.life.months <= 13 || Object.keys(apps).length)) return '';
    const sel = (c, k, label, list, v) => `<label class="achv__label" for="ap-${k}-${esc(c.id)}">${label}<div class="select-wrap"><select id="ap-${k}-${esc(c.id)}" class="achv__select" data-g-change="application" data-id="${esc(c.id)}" data-key="${k}">${profileOptions(list, v)}</select></div></label>`;
    return `<section class="applying-section" aria-labelledby="appsHead" data-applications><h2 class="applying-section__head" id="appsHead">Where each application stands</h2>
      <p class="card-uni-note">You record this. Altiora can’t see your applications.</p>
      <ul class="home-list-plain">${p.targets.map(c => { const a = apps[c.id] ?? {}; return `<li class="home-card" data-application="${esc(c.id)}"><h3 class="home-card__title">${esc(c.name)}</h3><div class="achv__form-row">${sel(c, 'status', 'Application', STATUS, a.status ?? '')}${a.status === 'submitted' ? sel(c, 'decision', 'Answer', DECISION, a.decision ?? '') : ''}${['offer', 'conditional'].includes(a.decision) ? sel(c, 'reply', 'Your reply', REPLY, a.reply ?? '') : ''}</div></li>`; }).join('')}</ul></section>`;
  };
  G.changes.application = el => {
    const { id, key } = el.dataset, on = isoToday(), v = el.value;
    G.applyEffects([{ do: 'application', ids: [id], patch: key === 'status' ? { status: v, on: v ? on : '', ...(v === 'submitted' ? {} : { decision: '', decidedOn: '', reply: '' }) } : key === 'decision' ? { decision: v, decidedOn: v ? on : '', ...(['offer', 'conditional'].includes(v) ? {} : { reply: '' }) } : { reply: v } }]);
    G.refresh('Your applications are updated.');
    const box = document.querySelector('[data-applications]');
    if (box) box.outerHTML = G.applicationsHtml();
    $(el.id)?.focus();
  };

  G.views.task = renderTask;
  G.alternatives = p => {
    const t = p.targets[0], mine = new Set(p.targets.map(x => x.id));
    return AltioraCounsel.alternatives({ target: t, courses: courses.filter(c => c.category === t.field && !mine.has(c.id)).map(G.asTarget) });
  };
})();
