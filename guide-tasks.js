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

/* global $, AltioraDeadlines, APPLYING_SOON, AltioraTestSittings, esc, state, switchMode, courses, savedCourses, courseShortLabel, courseOfficialUrl, courseRequirementRecords, currentRequirementsCycle,
   showToast, isoToday, profileOptions,
   AltioraState, AltioraTimeline, AltioraCounsel, AltioraProgress, AltioraActivities, AltioraProjects, AltioraOpportunities, AltioraTrustUI, AltioraOutcomes, AltioraGuide, AltioraDiscover, renderApplyingPanel */
(() => {
  const G = AltioraGuide, Time = AltioraTimeline, UI = AltioraTrustUI, Acts = AltioraActivities, Proj = AltioraProjects, Pr = AltioraProgress, Out = AltioraOutcomes;
  let _id = '';          // the step on screen
  let _justDone = false; // show what comes next

  /* ─── Small form pieces ─── */
  const area = (it, key, label, { rows = 2, hint = '' } = {}) => `<label class="achv__label" for="t-${key}">${esc(label)}${hint ? ` <span class="achv__opt">${esc(hint)}</span>` : ''}
    <textarea id="t-${key}" class="achv__input achv__textarea" rows="${rows}" maxlength="1000" data-t-field="${key}">${esc(it.data[key] ?? '')}</textarea></label>`;
  const line = (it, key, label, { type = 'text', hint = '' } = {}) => `<label class="achv__label" for="t-${key}">${esc(label)}${hint ? ` <span class="achv__opt">${esc(hint)}</span>` : ''}
    <input id="t-${key}" class="achv__input" type="${type}" maxlength="300" data-t-field="${key}" value="${esc(it.data[key] ?? '')}"></label>`;
  // A choice from a list: the only answers about difficulty that Altiora reads. Free text is kept, never interpreted.
  const choice = (it, key, label, list, { hint = '', blank = 'Choose one' } = {}) => `<label class="achv__label" for="t-${key}">${esc(label)}${hint ? ` <span class="achv__opt">${esc(hint)}</span>` : ''}<div class="select-wrap"><select id="t-${key}" class="achv__select" data-t-field="${key}">${profileOptions(list, it.data[key] ?? '', blank)}</select></div></label>`;
  const subjectChoice = it => { const l = AltioraState.getProfile().subjects ?? []; return l.length ? choice(it, 'subject', 'Subject', l.map(s => ({ id: s, label: s }))) : line(it, 'subject', 'Subject'); };
  const projectOf = it => AltioraState.getProfile().projects.find(x => x.id === it.params.project) ?? null;
  const logHtml = p => (p.log.length ? `<ul class="reqs__items">${p.log.slice(-6).reverse().map(x => `<li><strong>${esc(Proj.LOG.find(l => l.id === x.kind)?.label ?? '')}</strong>, ${esc(G.fmt(x.on))}${x.text ? `: ${esc(x.text)}` : ''}</li>`).join('')}</ul>` : '');
  const followUp = it => `<label class="achv__label" for="t-follow">Look at this again on <span class="achv__opt">(optional)</span><input id="t-follow" class="achv__input" type="date" min="${isoToday()}" data-t-follow value="${esc(it.followUp)}"></label>`;
  const targetsOf = it => it.targetIds.map(id => courses.find(c => c.id === id)).filter(Boolean);
  const official = (url, label) => (url ? `<p class="reqs__meta"><span class="reqs__sources">${UI.sourceLinkHtml({ url, label })}</span></p>` : '');
  const testSource = id => { const t = Pr.pagesFor(id); return t ? `<p class="reqs__meta"><span class="reqs__sources">${UI.sourceLinksHtml([t.source, t.practice].filter(Boolean))}</span>${UI.lastCheckedHtml(t.checked)}</p>` : `<p class="card-uni-note">Use the ${esc(id)}’s own official site for practice and dates.</p>`; };

  // Someone who chose the SAT or ACT for reasons of their own can stop as easily.
  const pauseTest = it => { const t = it.params.test; return AltioraTestSittings.SOURCES[t] && !G.position().targets.some(x => x.satAct) ? `<div class="home-next__actions"><button type="button" class="home-next__btn" data-g="t-pause-test" data-id="${esc(t)}">I don’t need the ${esc(t)}</button></div><p class="card-uni-note">Your scores stay saved. You can plan it again from Your profile.</p>` : ''; };

  /* ─── Bodies by kind ─── */
  const agendaText = it => [`Meeting about: ${it.params.subjects || 'my subjects'}`, '', `1. Last piece of work: ${it.data.piece1 || ''}`, `2. The one before: ${it.data.piece2 || ''}`, `What went wrong in both: ${it.data.pattern || ''}`, `Question 1: ${it.data.q1 || ''}`, `Question 2: ${it.data.q2 || ''}`].join('\n');
  function meetingRecord(it) {
    return `<div class="achv__form"><h2 class="home-card__title">After you’ve met</h2>
      ${line(it, 'topic', 'The one topic to improve first')}
      ${choice(it, 'difficulty', 'What makes it hard?', Pr.DIFFICULTIES, { hint: '(this decides what to practise)', blank: 'Not sure' })}
      ${line(it, 'action', 'What you agreed to do next', { hint: '(optional)' })}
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
    'error-pattern': it => `<div class="achv__form">${subjectChoice(it)}${choice(it, 'group', 'The reason that came up most', Pr.DIFFICULTIES, { hint: '(this decides what to practise)', blank: 'Not sure' })}${line(it, 'topic', 'The topic it came up in', { hint: '(optional)' })}${area(it, 'pattern', 'One example', { hint: '(optional)' })}</div>`,
    practice: it => { const m = AltioraState.getPlanItems().filter(i => i.type === 'meeting' && i.priorityKey === it.priorityKey && i.data.action).pop(); return `${m ? `<p class="card-uni-note" data-agreed><strong>You agreed to:</strong> ${esc(m.data.action)}</p>` : ''}<div class="achv__form">${area(it, 'note', 'What came of it?', { hint: '(optional)', rows: 3 })}</div>`; },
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
    // The comparison itself is Compare courses. This page keeps the reasons.
    compare: it => {
      const ids = comparing(it).map(c => c.id), kept = [...savedCourses().map(c => c.id), ...ids].filter((id, i, l) => l.indexOf(id) === i);
      return kept.length ? `<div class="achv__form">${kept.map(id => line(it, `why-${id.replace(/[^\w-]/g, '')}`.slice(0, 40), `Why ${courseShortLabel(courses.find(c => c.id === id))}?`)).join('')}</div>` : '<p>Save a course first, then come back to compare.</p>';
    },
    'final-check': it => (targetsOf(it).length ? targetsOf(it) : savedCourses()).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join(''),
    activity: it => {
      const a = Acts.find(it.params.activity)?.item;
      if (!a?.steps) return '';
      const has = AltioraState.getProfile().projects.some(p => p.activity === a.id || p.title === a.title);
      return `<ol class="alt-steps">${a.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="card-uni-note"><strong>What you’ll have:</strong> ${esc(a.output)}</p>
        <div class="achv__form">${area(it, 'note', 'What happened', { rows: 3 })}${area(it, 'reflect', a.reflect)}</div>
        <div class="home-next__actions">${has ? '<span class="reqs__date">Saved as a project</span>' : '<button type="button" class="home-next__btn" data-g="t-project">Keep going: make this a project</button>'}</div>`;
    },
    reflect: it => `<div class="achv__form">${line(it, 'prefer', 'Which one would you do again?')}${area(it, 'note', 'Why, and what you’d try next')}</div>`,
    'project-start': it => { const x = Acts.find(it.params.activity); return x ? projectIdeaHtml(x.item) : ''; },
    'project-aim': it => { const p = projectOf(it); return p ? `<div class="achv__form"><label class="achv__label" for="t-goal">What it’s for<textarea id="t-goal" class="achv__input achv__textarea" rows="2" maxlength="300" data-t-project="goal" data-id="${esc(p.id)}">${esc(p.goal)}</textarea></label>
      <label class="achv__label" for="t-outcome">What finished would look like <span class="achv__opt">(optional)</span><textarea id="t-outcome" class="achv__input achv__textarea" rows="2" maxlength="300" data-t-project="outcome" data-id="${esc(p.id)}">${esc(p.outcome)}</textarea></label></div>
      <p class="card-uni-note">You can add parts and dates in My progress. If you don’t, Altiora suggests one next step at a time.</p>` : ''; },
    'project-first': it => projectNote(it, 'What you made, and what it can’t do yet'),
    'project-step': it => { const p = projectOf(it), m = p?.milestones.find(x => x.id === it.params.milestone); return m ? `${p.goal ? `<p class="card-uni-note"><strong>What it’s for:</strong> ${esc(p.goal)}</p>` : ''}${projectNote(it, 'What you did or found')}` : ''; },
    ...Object.fromEntries(['needs', 'assume', 'improve', 'measure', 'write'].map(k => [`project-${k}`, it => projectNote(it, Proj.move(k, projectOf(it) ?? {}, Number(it.params.round) || 0)?.ask ?? 'What you found')])),
    'project-review': it => { const p = projectOf(it); return p ? `${p.goal ? `<p class="card-uni-note"><strong>What it’s for:</strong> ${esc(p.goal)}</p>` : ''}${p.log.length ? `<h2 class="home-card__title">What you’ve recorded</h2>${logHtml(p)}` : ''}${projectNote(it, 'What’s different because of it')}` : ''; },
    'project-next': it => { const p = projectOf(it); return p ? `${p.reflection ? `<p class="card-uni-note"><strong>What you learned:</strong> ${esc(p.reflection)}</p>` : ''}${logHtml(p)}` : ''; },
    opportunity: it => opportunitiesHtml(it.params.field),
    'project-feedback': it => projectBody(it, 'feedback', 'What they did, and what confused them'),
    'project-change': it => projectBody(it, 'change', 'The problem, what you changed, and what happened next'),
    'project-reflect': it => `${projectBody(it, 'reflection', 'What you set out to do, what went wrong and what you’d do differently')}
      <label class="applying-task"><input type="checkbox" class="applying-task__box" id="t-consent"><span class="applying-task__body"><span class="applying-task__label">Also save this to my story bank</span><span class="applying-task__detail">Only if you want to use it later. You can edit or delete it there.</span></span></label>`,
    'test-sections': it => { const a = AltioraState.getProfile().attempts.find(x => x.id === it.params.attempt); return a ? G.attemptForm(a, { quiet: true }) : G.attemptForm({ test: it.params.test }, { quiet: true }); },
    'test-timed': it => `<p class="card-uni-note">Saving an attempt finishes this step.</p>${testSource(it.params.test)}${G.attemptForm({ test: it.params.test }, { quiet: true })}`,
    'test-try': it => `${testSource(it.params.test)}<div class="achv__form">${line(it, 'weak', 'The topics you found hardest', { hint: '(use the test’s own names, with commas between them)' })}${area(it, 'note', 'Anything else you noticed', { hint: '(optional)' })}</div>${pauseTest(it)}`,
    'test-choose': () => `<div class="achv__form"><label class="achv__label" for="t-which">The test you’re preparing for<div class="select-wrap"><select id="t-which" class="achv__select">${profileOptions(AltioraState.TESTS, '', 'Choose one')}</select></div></label></div>
      <div class="home-next__actions">${G.btn('t-which', 'Save my test', { primary: true })}</div><p class="card-uni-note">${G.link('t-tool', 'Look at courses and the tests they name', 'check')}</p>`,
    'test-check': it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'Does your entry year need it?')}${followUp(it)}</div>`,
    'test-book': it => `${testSource(it.params.test)}${G.sittingsHtml(it.params.test, true)}<div class="achv__form">${line(it, 'sitting', 'Your test date', { type: 'date' })}<p class="card-uni-note">Registering, booking, sitting and getting results are separate dates. Add each one you find in My plan.</p></div>`,
    'test-review': it => `${testSource(it.params.test)}<div class="achv__form">${line(it, 'topic', 'The topic with the most mistakes', { hint: '(Altiora uses this name in your next steps)' })}${choice(it, 'group', 'Why most of those marks went', Pr.DIFFICULTIES, { hint: '(this decides how to practise it)', blank: 'Not sure' })}${area(it, 'note', 'Your notes', { hint: '(optional)', rows: 3 })}</div>`,
    'test-topic': it => `${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'What you still miss', { hint: '(optional)', rows: 3 })}</div>`,
    'test-again': it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}${testSource(it.params.test)}<p class="card-uni-note">A higher score doesn’t guarantee a place anywhere. Your scores stay saved whichever you choose.</p>`,
    'test-reason': it => `<div class="achv__form">${area(it, 'note', 'Any other reason to keep it?')}</div><div class="home-next__actions"><button type="button" class="home-next__btn" data-g="t-pause-test" data-id="${esc(it.params.test)}">Pause my ${esc(it.params.test)} steps</button></div><p class="card-uni-note">Your scores stay saved. You can bring the steps back.</p>`,
    'ask-school': () => `${G.ownDateForm('task', G.position(), 'Add your school’s date', 'It goes in your plan next to the university’s date. Altiora plans from whichever is earlier.')}`,
    'date-check': it => `${official(it.params.url, 'Official source')}${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}${G.ownDateForm('task', G.position(), 'Add the date you found', 'It’s saved as added by you. Choose who set it.')}<div class="achv__form">${followUp(it)}</div>`,
    'results-check': () => resultsForm('Your results day', 'Altiora then asks on that day, and not before.'),
    'results-help': () => `<div class="alt-answers">${G.textLink('results-now', 'I have them now')}</div>${resultsForm('Did they give you a day?', 'Altiora will ask again then.')}`,
    'exam-dates': () => `<form data-g-form="block" data-where="task" class="achv__form"><input type="hidden" name="kind" value="finals"><div class="achv__form-row">
      <label class="achv__label" for="t-from">First exam<input id="t-from" name="from" type="date" class="achv__input" required></label>
      <label class="achv__label" for="t-to">Last exam<input id="t-to" name="to" type="date" class="achv__input" required></label></div>
      <p class="achv__error hidden" role="alert"></p><div class="achv__form-actions"><button type="submit" class="fo-btn">Save my exam dates</button></div></form>`,
    'interview-check': it => targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join(''),
    submit: it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}<div class="achv__form">${line(it, 'sent', 'The day you sent it', { type: 'date', hint: '(leave blank for today)' })}</div>`,
    'offer-conditions': it => `<div class="achv__form">${area(it, 'conditions', 'What the offer asks for', { rows: 3 })}${line(it, 'replyBy', 'Reply by', { type: 'date' })}</div>`,
    'test-late': it => `${testSource(it.params.test)}<div class="achv__form">${area(it, 'note', 'What they told you')}</div>`,
    'subject-check': it => `${targetsOf(it).map(c => official(courseOfficialUrl(c), `${courseShortLabel(c)}: official page`)).join('')}<div class="achv__form">${area(it, 'note', 'What the page says, and what your school said')}</div>`,
  };
  const resultsForm = (label, note) => `<form data-g-form="results" class="achv__form"><label class="achv__label" for="t-results">${label} <span class="achv__opt">(optional)</span><input id="t-results" name="date" type="date" class="achv__input" required></label><p class="card-uni-note">${note}</p>
      <p class="achv__error hidden" role="alert"></p><div class="achv__form-actions"><button type="submit" class="fo-btn">Save this day</button></div></form>`;
  // Something written about one project step. It joins the project's own record when the step is finished.
  const projectNote = (it, label) => `<div class="achv__form">${area(it, 'note', label, { rows: 3 })}</div><p class="card-uni-note">It’s added to your project’s record in My progress.</p>`;
  const projectIdeaHtml = G.projectIdeaHtml = a => `<p class="alt-text"><strong>What it’s for:</strong> ${esc(a.goal)}</p><p class="alt-text"><strong>What you’d have:</strong> ${esc(a.outcome)}</p><p class="alt-meta">${a.weeks >= 10 ? 'About a term' : `About ${a.weeks} weeks`}. You’d need: ${esc(a.needs.charAt(0).toLowerCase() + a.needs.slice(1))}.</p>
    <ol class="alt-steps">${a.parts.map(([x, m]) => `<li>${esc(x)} <span class="alt-opt">(${G.mins(m)})</span></li>`).join('')}</ol><p class="alt-meta">An idea, not a requirement. Change any of it.</p>`;
  const opportunitiesHtml = G.opportunitiesHtml = field => `<ul class="alt-rows">${AltioraOpportunities.forField(field).map(o => `<li class="alt-row"><div><strong class="alt-row__title">${esc(o.title)}</strong><p class="alt-meta">${esc(AltioraOpportunities.KINDS[o.kind])}${o.free ? ' · Free' : ''}</p><p class="alt-text">${esc(o.what)}${o.who ? ` ${esc(o.who)}` : ''}</p><p class="reqs__meta">${UI.lastCheckedHtml(o.checked)}<span class="reqs__sources">${UI.sourceLinkHtml({ url: o.url, label: o.title })}</span></p></div></li>`).join('')}</ul>
    <h3 class="alt-row__title">Before you join anything, find out</h3><ul class="alt-points">${AltioraOpportunities.CHECKS.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="alt-meta">Altiora doesn’t run these and doesn’t know this year’s dates or rules. Universities near you often run free talks too: look on their own sites.</p>`;
  function projectBody(it, key, label) {
    const p = AltioraState.getProfile().projects.find(x => x.id === it.params.project);
    if (!p) return '';
    return `<div class="achv__form">${p.feedback && key !== 'feedback' ? `<p class="card-uni-note"><strong>What confused them:</strong> ${esc(p.feedback)}</p>` : ''}${p.change && key === 'reflection' ? `<p class="card-uni-note"><strong>What you changed:</strong> ${esc(p.change)}</p>` : ''}
      <label class="achv__label" for="t-project">${esc(label)}<textarea id="t-project" class="achv__input achv__textarea" rows="4" maxlength="1000" data-t-project="${key}" data-id="${esc(p.id)}">${esc(p[key])}</textarea></label></div>`;
  }
  // The two saved courses at the top of the list, or one of them and what the step suggests. The page offers one more.
  const comparing = it => {
    const alts = String(it.params.alternatives ?? '').split(',').map(id => courses.find(c => c.id === id)).filter(Boolean), saved = savedCourses().slice(0, 2);
    return [...saved, ...(saved.length > 1 ? [] : alts.slice(0, 1))].filter((c, i, l) => l.indexOf(c) === i);
  };
  // The tool that does the work of a step, when there is one.
  const TOOL = { subjects: ['plan', 'Compare subjects'], 'find-course': ['check', 'Find a course'], compare: ['compare', 'Compare courses'], story: ['story', 'Open my story bank'], draft: ['story', 'Open my statement'], review: ['story', 'Open my statement'],
    'missed-date': ['timeline', 'See the original date'], grades: ['progress', 'Open My progress'], decide: ['progress', 'See my marks'], 'term-review': ['progress', 'Add last term’s marks'], predicted: ['check', 'Add my predicted grades'], notes: ['story', 'Open my story bank'],
    'interview-check': ['interview', 'Open Interview practice'], 'interview-practise': ['interview', 'Open Interview practice'], 'settle-list': ['shortlist', 'Open my saved courses'], 'compare-offers': ['applying', 'See my offers'], 'next-route': ['check', 'Find a course'], 'late-options': ['check', 'Find a course'], 'field-review': ['strengths', 'Explore other subjects'], project: ['progress', 'Open my projects'], test: ['progress', 'Open my tests'] };

  /* ─── Straight to the tool ───
   * These steps are done inside Altiora, so their button opens the tool itself.
   * The step is marked started, never finished: the bar on the tool finishes it,
   * and leads to this page for the notes. Every other step is done elsewhere, or
   * is written here, so its page is where it starts: a reference is asked for in
   * person, so its button opens what to say. */
  const DIRECT = ['subjects', 'find-course', 'compare', 'settle-list', 'compare-offers', 'interview-practise', 'story', 'notes', 'draft', 'review', 'grades', 'term-review', 'predicted', 'project', 'test'];
  let _step = '', _asking = false;   // the step the open tool is for; whether its question is showing
  const start = id => G.quiet(() => { const it = G.item(id); if (it && !it.done && !it.started) AltioraState.updatePlanItem(id, { started: true }); });
  G.openStep = id => { const it = G.item(id); if (it && !it.done && DIRECT.includes(it.type)) openTool(it); else G.openTask(id); };
  function openTool(it) {
    _step = it.id; _asking = false;
    start(it.id);
    if (it.type === 'compare') AltioraDiscover.compareCourses(comparing(it).map(c => c.id));
    else switchMode(TOOL[it.type][0]);
    if (it.type === 'predicted') AltioraDiscover.edit(true);
    window.scrollTo(0, 0);
    // The statement sits below the stories, so the step for it goes straight there.
    const part = ['draft', 'review'].includes(it.type) && $('stmtHead');
    if (part) { part.focus({ preventScroll: true }); part.scrollIntoView({ block: 'start' }); } else document.querySelector(`#panel-${state.mode} h1`)?.focus({ preventScroll: true });
  }
  G.stepRoute = () => _step;
  G.setStep = id => { _step = id; _asking = false; };
  // On a comparison the answer comes first: the bar is one line, and the step is finished below the result.
  const AFTER = { subjects: 'plan', compare: 'compare' };
  const askHtml = ask => `<p id="stepAsk" tabindex="-1">${esc(ask.ask)}</p><div class="alt-answers">${ask.options.map(o => `<button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="step-answer" data-id="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div>`;
  const DONE = '<button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="step-done">Mark done</button>';
  /** Fills the place a comparison keeps for “Mark done”, below its result. The page calls it each time it is drawn. */
  G.stepEnd = () => {
    const it = _step && G.item(_step), on = it && !it.done && AFTER[it.type] === state.mode, ask = on && _asking && Out.OUTCOMES[it.type];
    document.querySelectorAll('[data-step-end]').forEach(box => { box.className = on ? 'alt-stepend' : ''; box.innerHTML = !on ? '' : ask ? askHtml(ask) : DONE; });
  };
  /** The bar shows while the page belongs to the same place as the step's tool. */
  G.syncStep = mode => {
    const bar = $('stepBar'), it = _step && G.item(_step), on = it && !it.done && TOOL[it.type] && G.destOf(TOOL[it.type][0]) === G.destOf(mode);
    if (!on) _step = '';
    if (!bar) return;
    bar.classList.toggle('hidden', !on);
    const after = on && AFTER[it.type] === mode, ask = on && !after && _asking && Out.OUTCOMES[it.type], tips = '<button type="button" class="alt-link alt-link--tap" data-g="step-page">Notes and tips</button>';
    bar.classList.toggle('alt-stepbar--slim', !!after);
    bar.innerHTML = !on ? '' : ask ? askHtml(ask) : after ? `<p>Your step<span class="alt-sr">: ${esc(it.text)}</span></p>${tips}`
      : `<p><span class="alt-meta">Your step</span> <strong>${esc(it.text)}</strong></p><div class="alt-answers">${DONE}${tips}</div>`;
    G.stepEnd();
  };
  Object.assign(G.acts, {
    'step-done': () => {
      const it = G.item(_step);
      if (!it) return;
      if (!Out.needsAnswer(it.type)) { G.finish(it.id); return; }
      _asking = true; G.syncStep(state.mode); $('stepAsk')?.focus();
    },
    'step-answer': o => { _id = _step; G.finish(_step, o); },
    'step-page': () => G.openTask(_step),
  });

  /* ─── The page ─── */
  /* One order for every kind of step: what it is, the one thing to press, how to do it, a place to write, and how to finish.
   * Everything else (notes nobody asked for, the reasons, moving it) is one tap away. */
  function renderTask() {
    const panel = $('panel-task'), it = AltioraState.getPlanItems().find(i => i.id === _id);
    if (!panel) return;
    if (!it) { panel.innerHTML = `<div class="alt-page alt-wide alt-step-page"><h1 class="alt-heading" tabindex="-1">This step isn’t in your plan any more</h1><div class="alt-answers">${G.act('go-plan', 'Open my plan', { kind: '' })}</div></div>`; return; }
    if (it.done) { renderDone(panel, it); return; }
    const p = G.position(), c = p.advice.all.find(x => x.key === it.priorityKey), g = AltioraCounsel.guideFor(it, projectOf(it)), today = p.today, tool = TOOL[it.type], small = it.data.small === 'yes';
    const bare = ['late-options', 'exam-check'].includes(it.type), generic = !BODY[it.type] && !tool, ask = Out.OUTCOMES[it.type], body = BODY[it.type]?.(it) ?? '';
    // Said as a person would, with the exact day beside it.
    const at = G.when(it, today), exact = G.day(it.dueDate), planned = it.outcome ? '' : it.dueDate < today ? `late, planned ${exact}` : it.pinned ? `you chose ${exact}` : at === exact ? `suggested for ${exact}` : at === 'today' ? 'suggested today' : `suggested ${at}, ${exact}`;
    const notes = (generic || tool) && !bare ? area(it, 'note', 'Your notes', { hint: '(optional)', rows: 3 }) : '';
    panel.innerHTML = `
    <div class="alt-page alt-wide alt-step-page">
      <header class="alt-top"><p class="alt-eyebrow">${esc(it.priorityTitle && it.priorityTitle !== it.text ? it.priorityTitle : G.areaLabel(it.area))}</p>
        <h1 class="alt-heading" tabindex="-1">${esc(it.text)}</h1>
        <p class="alt-meta" data-planned>${[small ? '5 min to start' : G.mins(it.minutes), planned].filter(Boolean).map(esc).join(' · ')}</p>
        ${c ? `<p class="alt-text">${esc(c.why)}</p>` : ''}</header>
      ${small && g ? `<section class="alt-alert alt-alert--ask" data-smaller><h2 class="alt-row__title" tabindex="-1">Just start with this</h2><p class="alt-text">${esc(g.smaller)}</p><p class="alt-meta">That’s enough for today. Still stuck? Show this page to a teacher, a parent or a school adviser.</p></section>` : ''}
      ${tool ? `<div class="alt-answers">${G.act('t-tool', tool[1], { id: tool[0], kind: '' })}</div>` : ''}
      ${it.type !== 'activity' && g?.steps.length ? `<ol class="alt-steps">${g.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${body ? `<div class="alt-inner">${body}</div>` : ''}
      ${g?.evidence ? `<p class="alt-text" data-evidence><strong>You’re done when you have:</strong> ${esc(g.evidence.charAt(0).toLowerCase() + g.evidence.slice(1))}</p>` : ''}
      ${it.outcome ? `<p class="alt-meta" data-outcome-now>Last time: ${esc(Out.label(it))}.</p>` : ''}
      ${ask ? `<section class="alt-step-page__ask" aria-labelledby="tAsk" data-outcome><h2 class="alt-subheading" id="tAsk" tabindex="-1">${esc(ask.ask)}</h2><div class="alt-answers" role="group" aria-labelledby="tAsk">${ask.options.map(o => G.act('t-answer', o.label, { id: o.id })).join('')}</div><p class="alt-meta">${ask.options.every(o => o.again) ? 'It comes back later.' : 'One answer finishes this step. Waiting or unclear keeps it open.'}</p></section>` : ''}
      <div class="alt-answers">${ask ? '' : G.act('done', 'Done', { id: it.id, kind: tool || body.includes('fo-btn--primary') ? 'quiet' : '' })}${small ? '' : G.act('t-help', 'I need help', { id: it.id })}</div>
      <p class="alt-meta" role="status" data-t-status></p>
      <div class="alt-row__acts">${G.textLink('move', 'Move', it.id)}${G.textLink('t-drop', 'Not relevant', it.id)}</div>
      <div class="alt-inner hidden" data-move-slot="${esc(it.id)}"></div>
      <div class="alt-folds alt-gap--small">${notes ? `<details class="alt-more" data-notes${it.data.note ? ' open' : ''}><summary>Notes</summary><div class="alt-more__body alt-inner">${notes}</div></details>` : ''}
        ${c ? G.whyHtml(c) : ''}</div>
      <p class="alt-meta">${c ? '' : it.origin === 'student' ? 'You added this. ' : 'From an earlier version of your plan. '}What you write is saved on this device only.</p>
    </div>`;
  }

  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  function renderDone(panel, it) {
    const p = G.position(), next = p.items.filter(i => Time.isOpen(i) && i.id !== it.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    const follows = p.items.find(i => Time.isOpen(i) && i.priorityKey === it.priorityKey && i.id !== it.id) ?? next;
    const wrote = Object.entries(it.data).some(([k, v]) => k !== 'small' && v);
    const reflectOn = ['activity', 'practice', 'project-change', 'test-review', 'test-topic', 'error-pattern', 'meeting'].includes(it.type) || it.type.startsWith('fix-');
    const words = (k, v) => (['group', 'difficulty'].includes(k) ? Pr.DIFFICULTIES.find(d => d.id === v)?.label ?? v : v);
    panel.innerHTML = `
    <div class="alt-page alt-wide alt-step-page">
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">${_justDone ? 'Done' : 'Finished'}: ${esc(it.text)}</h1><p class="alt-meta">${esc(G.fmt(it.doneOn || it.dueDate))}</p></header>
      ${Out.label(it) ? `<p class="alt-text" data-outcome-done><strong>${esc(Out.OUTCOMES[it.type].ask)}</strong> ${esc(Out.label(it))}.${Out.option(it.type, it.outcome)?.then ? ` ${esc(Out.option(it.type, it.outcome).then)}` : ''}</p>` : ''}
      ${follows ? `<section class="alt-focus" data-follows><p class="alt-eyebrow">Next${follows.minutes ? ` · ${G.mins(follows.minutes)}` : ''}</p><h2 class="alt-subheading">${esc(follows.text)}</h2><p class="alt-meta">${esc(cap(G.when(follows, p.today)))}</p>${G.act('task', 'Open next step', { id: follows.id, kind: '' })}</section>` : ''}
      ${wrote ? `<div class="alt-inner"><dl class="home-card__dl">${Object.entries(it.data).filter(([k, v]) => !['small', 'asked', 'since'].includes(k) && v).map(([k, v]) => `<div><dt>${esc(({ topic: 'Topic', feedback: 'What was said', pattern: 'The pattern', note: 'Your note', prefer: 'You’d do again', reflect: 'Your answer', weak: 'Weakest topic', conditions: 'The offer asks for', replyBy: 'Reply by', sent: 'Sent on', sitting: 'Your test date', proof: 'How you’ll know', group: 'Why the marks went', difficulty: 'What makes it hard', subject: 'Subject', action: 'You agreed to' })[k] ?? 'You wrote')}</dt><dd>${esc(words(k, v))}</dd></div>`).join('')}</dl></div>`
      : reflectOn ? `<div class="alt-inner"><div class="achv__form" data-reflect>${area(it, 'note', 'What came of it?', { hint: '(optional, one line is plenty)' })}</div><p class="alt-meta">Altiora doesn’t assume anything improved. Your next mark will show that.</p></div>` : ''}
      ${it.followUp ? `<p class="alt-text">You’ll come back to this on ${esc(G.fmt(it.followUp))}.</p>` : ''}
      <div class="alt-answers">${G.act('go-home', 'Back to Home', { kind: follows ? 'quiet' : '' })}</div>
      <div class="alt-row__acts">${G.textLink('undone', 'Not done after all', it.id)}</div>
    </div>`;
  }

  G.openTask = (id, { fresh = true } = {}) => {
    if (_id !== id) _justDone = false;
    _id = id;
    if (fresh) start(id);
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
  // A finished step moves its project on. What was written is added to the project's record, and nothing in it is replaced.
  function advance(it) {
    const p = projectOf(it), note = (it.data.note ?? '').trim(), S = AltioraState, today = isoToday();
    if (!p) return;
    const to = { 'project-feedback': ['feedback', 'feedback'], 'project-change': ['change', 'change'], 'project-reflect': ['reflection', 'done'] }[it.type];
    if (to) {
      if (it.type === 'project-reflect' && $('t-consent')?.checked) G.saveStory(p.id);
      S.updateRecord('projects', p.id, { stage: to[1], ...(to[1] === 'done' ? { endedOn: today } : {}) });
    } else if (it.type === 'project-aim') S.logProject(p.id, 'aim', p.goal);
    else if (it.type === 'project-first') S.logProject(p.id, 'first', note, { stage: 'try' });
    else if (it.type === 'project-step') S.logProject(p.id, 'note', note || p.milestones.find(m => m.id === it.params.milestone)?.text, { milestones: p.milestones.map(m => (m.id === it.params.milestone ? { ...m, doneOn: today } : m)) });
    else if (it.type === 'project-review') { const o = G.item(it.id)?.outcome; S.logProject(p.id, 'review', note, o === 'finish' ? { stage: 'reflect' } : o === 'rest' ? { pausedOn: today } : {}); }
    else if (it.params.move) S.logProject(p.id, it.params.move, note);
  }
  // Unticked: the project goes back to where it was, so the step isn't skipped.
  function retreat(it) {
    const p = projectOf(it), kind = it.type === 'project-step' ? 'note' : it.params.move || { 'project-aim': 'aim', 'project-first': 'first' }[it.type], at = p && kind ? p.log.map(x => x.kind + x.on).lastIndexOf(kind + it.doneOn) : -1;
    if (at >= 0) AltioraState.updateRecord('projects', p.id, { log: p.log.filter((_, i) => i !== at), ...(it.type === 'project-first' ? { stage: 'idea' } : {}), ...(it.type === 'project-review' ? { stage: 'live', pausedOn: '' } : {}), milestones: p.milestones.map(m => (m.id === it.params.milestone ? { ...m, doneOn: '' } : m)) });
  }
  // A project's own record as a story bank entry. One entry for each project: what the student has edited there is never overwritten.
  G.saveStory = id => {
    const p = AltioraState.getProfile().projects.find(x => x.id === id), have = p && AltioraState.getAchievements().find(a => a.id === p.story);
    if (!p) return;
    const s = Proj.story(p);
    if (have) { AltioraState.updateAchievement(have.id, Object.fromEntries(Object.entries(s).filter(([k, v]) => typeof v === 'string' && v && !have[k]))); showToast('It’s already in your story bank. Empty parts were filled in.'); return; }
    const made = AltioraState.addAchievement(s);
    AltioraState.updateRecord('projects', id, { story: typeof made === 'string' ? made : made?.id ?? '' });
    showToast('Saved to your story bank');
  };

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
    't-tool': id => { const it = G.item(_id); if (it && TOOL[it.type]?.[0] === id) openTool(it); else { switchMode(id); window.scrollTo(0, 0); } },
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
    undone: id => { retreat(G.item(id)); G.change(id, { done: false, doneOn: '', outcome: '' }); _justDone = false; renderTask(); },
    't-copy': async () => { const it = G.item(_id); try { await navigator.clipboard.writeText(agendaText(it)); showToast('Agenda copied'); } catch { showToast('Couldn’t copy. Select the text instead.'); } },
    't-project': () => { const it = G.item(_id), a = Acts.find(it.params.activity).item; AltioraState.addRecord('projects', { title: a.title, field: it.params.field, activity: a.id, stage: 'try', startedOn: isoToday() }); renderTask(); },
    't-which': () => { const t = $('t-which')?.value; if (!t) { showToast('Choose a test first.'); return; } AltioraState.setTestPlan(t, 'planned', ''); G.go('home'); },
    't-pause-test': id => {
      G.quiet(() => AltioraState.getPlanItems().filter(i => Time.isOpen(i) && i.params.test === id && i.id !== _id).forEach(i => AltioraState.updatePlanItem(i.id, { status: 'paused' })));
      const { entryYear } = G.position();
      if (AltioraTestSittings.SOURCES[id] && entryYear) G.quiet(() => { AltioraState.setTestPlan(id, 'considering', ''); AltioraState.setAnswer(`sat:${id}:${entryYear}`, 'drop', ''); });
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
  // Every course with what the student recorded, in the stage it has reached. Nothing before the application year, unless they have recorded something.
  G.applications = () => {
    const p = G.position(), apps = AltioraState.getJourney().applications, out = { send: [], decide: [], enrol: [], out: [] };
    if (!p.targets.length || !(p.life.months == null || p.life.months <= 13 || Object.keys(apps).length)) return out;
    for (const c of p.targets) { const x = p.life.closing?.[c.id] ?? {}, a = { ...(apps[c.id] ?? {}), id: c.id, name: c.name, next: x.next ?? '', last: x.last ?? '' }; out[a.status === 'not-applying' ? 'out' : a.reply === 'accepted' ? 'enrol' : a.status === 'submitted' ? 'decide' : 'send'].push(a); }
    out.send.sort((a, b) => (a.next || '9').localeCompare(b.next || '9'));   // what closes first comes first
    return out;
  };
  // One course: what is known, and the one question that comes next. Earlier answers can still be changed.
  G.applicationRow = a => {
    const sel = (k, label, list) => `<label class="alt-pick" for="ap-${k}-${esc(a.id)}"><span>${label}<span class="alt-sr">: ${esc(a.name)}</span></span><span class="alt-pick__box"><select id="ap-${k}-${esc(a.id)}" class="alt-field" data-g-change="application" data-id="${esc(a.id)}" data-key="${k}">${profileOptions(list, a[k] ?? '')}</select></span></label>`;
    const ask = { status: sel('status', 'Application', STATUS), decision: sel('decision', 'Answer', DECISION), reply: sel('reply', 'Your reply', REPLY) };
    const offer = ['offer', 'conditional'].includes(a.decision), known = a.reply ? REPLY.find(r => r.id === a.reply).label : a.decision ? DECISION.find(d => d.id === a.decision).label : a.status === 'submitted' ? 'Waiting for an answer' : '';
    const order = a.status !== 'submitted' ? ['status'] : !a.decision ? ['decision', 'status'] : offer ? ['reply', 'decision', 'status'] : ['decision', 'status'], shut = a.decision && !offer || a.reply;
    const when = a.decidedOn ? `heard ${G.fmt(a.decidedOn)}` : a.status === 'submitted' && a.on ? `sent ${G.fmt(a.on)}` : '';
    const left = a.next ? AltioraDeadlines.daysBetween(G.position().today, a.next) : null, closes = a.status ? '' : a.next ? `<p class="alt-meta">${left <= APPLYING_SOON ? `<span class="alt-due">Closes in ${left === 1 ? '1 day' : `${left} days`}</span> · ` : 'Closes '}${esc(G.fmt(a.next))}</p>` : a.last ? `<p class="alt-meta">Closed ${esc(G.fmt(a.last))}</p>` : '';
    return `<li class="alt-row alt-row--app" data-application="${esc(a.id)}"><div><h3 class="alt-row__title">${esc(a.name)}</h3>${known ? `<p class="alt-meta"><span class="alt-status${offer && a.reply !== 'declined' ? ' alt-status--ok' : ''}">${known}</span>${when ? ` · ${esc(when)}` : ''}</p>` : closes}</div>
      ${shut ? '' : ask[order[0]]}${order.length > 1 || shut ? `<details class="alt-more alt-more--small" data-app-change><summary>Change<span class="alt-sr"> what you recorded for ${esc(a.name)}</span></summary><div class="alt-more__body"><div class="alt-fields__row">${(shut ? order : order.slice(1)).map(k => ask[k]).join('')}</div></div></details>` : ''}</li>`;
  };
  G.changes.application = el => {
    const { id, key } = el.dataset, on = isoToday(), v = el.value;
    G.applyEffects([{ do: 'application', ids: [id], patch: key === 'status' ? { status: v, on: v ? on : '', ...(v === 'submitted' ? {} : { decision: '', decidedOn: '', reply: '' }) } : key === 'decision' ? { decision: v, decidedOn: v ? on : '', ...(['offer', 'conditional'].includes(v) ? {} : { reply: '' }) } : { reply: v } }]);
    G.refresh('Your applications are updated.');
    if (state.mode !== 'applying') return;
    renderApplyingPanel();   // the course moves to the stage it has reached, and the focus goes with it
    const row = document.querySelector(`[data-application="${CSS.escape(id)}"]`), shown = e => e.getClientRects().length > 0;
    if (row) { row.classList.add('alt-row--moved'); G.refocus([...row.querySelectorAll('select, summary')].find(shown) ?? row.closest('details')?.querySelector('summary')); }
  };

  // After an answer on Applications: the page is drawn again, and the focus goes to what follows from it.
  G.answeredHere = id => {
    renderApplyingPanel();
    const panel = $('panel-applying'), [kind, test] = id.split(':'), row = ['registered', 'sat'].includes(kind) ? [...panel.querySelectorAll('[data-app-row^="test-"]')].find(e => e.dataset.appRow.endsWith(`:${test}`) && e.getClientRects().length) : null;
    const head = panel.querySelector('[data-next] h2, [data-here] h2') ?? panel.querySelector('h1');
    if (row && !head) G.refocus(row.querySelector('input, button, summary'));
    else { head.tabIndex = -1; G.refocus(head); }
  };
  // The step that asks what is still possible, while it is open.
  G.lateStep = test => { const { items, entryYear } = G.position(); return items.find(i => i.key === `test-late:${test}@${entryYear}` && AltioraTimeline.isOpen(i))?.id ?? ''; };

  G.views.task = renderTask;
})();
