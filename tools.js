/* ═══════════════════════════════════════════════════════════════
 * Altiora — tools.js: the pages a student opens when they need them.
 *
 *   share      a copy of the parts they choose, to give to someone
 *   summary    a page to print
 *   interview  practice for one course that interviews
 *   review     length and repetition in a personal statement, and a sheet to print
 *   sittings   SAT and ACT dates to choose from
 *   notices    a save that can't be read, courses no longer listed, a browser that won't save
 *   dialog     restoring, deleting and starting again, each confirmed
 *
 * main.js gives it the helpers it draws with and shows what it returns. Nothing here judges a course or sends anything.
 * ═══════════════════════════════════════════════════════════════ */
/* exported AltioraTools */
/* global AltioraState, AltioraAdvisor, AltioraSharedContext, AltioraStatementReview, AltioraInterviewView, AltioraInterviewData, AltioraTestSittings, AltioraLifecycle, admissionTestInfo, qualificationMappings, retiredCourses */
const AltioraTools = ({ esc, and, n, day, cap, btn, go, say, save, draw, backTo, subjectLine, gradeLine, yearText }) => {
  const S = AltioraState, E = AltioraAdvisor, V = AltioraInterviewView, $ = id => document.getElementById(id);
  const out = (url, label) => `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;

  /* ─── One dialog: what will happen, and the safe answer first ─── */
  let then = null;
  function ask({ title, html, yes = '', no = 'Cancel', run = null }) {
    then = run;
    $('dialog').innerHTML = `<h2 id="dialogTitle">${esc(title)}</h2>${html}<div class="acts">${btn('dialog-no', yes ? no : 'OK', { kind: 'main' })}${yes ? btn('dialog-yes', yes, { kind: 'text' }) : ''}</div>`;
    if (!$('dialog').open) $('dialog').showModal();
    $('dialog').querySelector('[data-act="dialog-no"]').focus();
  }
  const close = () => { then = null; if ($('dialog').open) $('dialog').close(); };

  /* ─── Notices ─── */
  const retired = () => { const ids = new Set(S.getShortlist()); return retiredCourses.filter(r => ids.has(r.id)); };
  function notices() {
    const p = S.loadProblem(), gone = retired();
    if (p) return `<div class="notice" role="alert"><p><strong>Altiora couldn’t read the plan saved in this browser.</strong> ${p.kind === 'newer' ? 'A newer version of Altiora saved it. Refreshing the page may fix this.' : 'It may be damaged.'} It hasn’t been changed or deleted, and nothing you do now is saved until you choose.</p><div class="acts">${btn('damaged', 'Download the saved data')}<label class="btn"><input type="file" class="vh" data-plan-file accept=".json,application/json">Open a saved plan</label>${btn('start-again', 'Start again', { kind: 'link' })}</div></div>`;
    return `${S.savingWorks() ? '' : '<div class="notice" role="alert"><p><strong>This browser isn’t saving your answers.</strong> Private browsing or a full device can cause this. Download your plan from Profile before you close the page.</p></div>'}${gone.length ? `<div class="notice"><p>${esc(and(gone.map(r => `${r.name}, ${r.university}`)))} ${gone.length === 1 ? 'is' : 'are'} no longer on Altiora. Check the university’s website if you’re still interested.</p>${btn('drop-retired', gone.length === 1 ? 'Remove it from my shortlist' : 'Remove them from my shortlist')}</div>` : ''}`;
  }

  /* ─── Restoring and deleting ─── */
  const HOLDS = [['subjects', 'subject'], ['grades', 'predicted grade'], ['currentGrades', 'current grade'], ['likes', 'interest'], ['countries', 'country', 'countries'], ['fields', 'saved field'], ['shortlist', 'saved course'], ['applications', 'application'], ['deadlines', 'date'], ['planItems', 'step or task', 'steps and tasks'], ['story', 'experience'], ['draftWords', 'word in your statement', 'words in your statement'], ['testPlans', 'test'], ['gradeLog', 'mark'], ['attempts', 'test score'], ['projects', 'project']];
  function openPlan(file, open) {
    if (file.size > S.MAX_PLAN_FILE_BYTES) { ask({ title: 'This file can’t be opened', html: '<p>It’s too large to be an Altiora plan. Nothing has changed.</p>' }); return; }
    file.text().catch(() => '').then(text => {
      const ok = S.validateBackup(text);
      if (!ok.ok) { ask({ title: 'This file can’t be opened', html: `<p>${esc(ok.error)}</p>` }); return; }
      const d = S.describePlan(ok.inner), on = Date.parse(ok.envelope.exportedAt ?? ''), holds = HOLDS.filter(([k]) => d[k]).map(([k, one, many]) => n(d[k], one, many));
      ask({ title: 'Open this plan?', yes: 'Replace my plan', no: 'Keep my plan', run: () => open(text),
        html: `<p>It replaces everything saved in this browser.</p><p>${Number.isNaN(on) ? 'The file has no date' : `Saved on ${day(new Date(on).toLocaleDateString('en-CA'))}`}. ${holds.length ? `It holds ${esc(and(holds))}.` : 'It’s empty.'}</p>` });
    });
  }

  /* ─── Share ─── */
  let chosen = new Set(), preview = null;
  function context() {
    const saved = E.saved(), of = f => Object.fromEntries(saved.map(c => [c.id, f(c)])), P = E.position();
    return AltioraSharedContext.buildContext({ include: chosen, createdAt: new Date().toISOString(), profile: S.getProfile(), targets: saved, tags: S.getTargetTags(), records: of(E.records), comparisons: of(c => E.compare(c, S.getProfile())), assessments: of(c => E.assess(c)), advice: E.forSharing(P), planItems: E.active(S.getPlanItems()), deadlines: P.deadlines.records });
  }
  function share() {
    const label = id => AltioraSharedContext.SECTIONS.find(s => s.id === id).label;
    return `<div class="wrap wrap--read">${backTo()}<h1>Share a copy</h1><p>Choose what to include. Nothing is sent: you download or copy it yourself.</p>
      <div class="ticks">${AltioraSharedContext.SECTIONS.map(s => { const need = AltioraSharedContext.missingNeeds(s.id, chosen); return `<label class="tick"><input type="checkbox" data-act="share-part" data-id="${s.id}"${chosen.has(s.id) ? ' checked' : ''}${need.length ? ' disabled' : ''}><span><strong>${esc(s.label)}</strong><small>${esc(need.length ? `First tick ${and(need.map(x => label(x).toLowerCase()))}` : s.detail)}</small></span></label>`; }).join('')}</div>
      ${preview ? `<section id="copy" tabindex="-1"><h2>Exactly what you’ll share</h2><pre class="share-text" tabindex="0" role="region" aria-label="The full text you will share">${esc(preview)}</pre>
        <p>Whoever you give this to can read and keep it. If you put it into an AI assistant or another website, that company’s privacy rules apply, not Altiora’s. If you’re not sure, ask a parent, guardian or teacher first.</p>
        <div class="acts">${btn('share-save', 'Download this copy', { kind: 'main' })}${btn('share-copy', 'Copy this text')}</div></section>` : `<div class="acts">${btn('share-show', 'Preview the copy', { kind: 'main', more: chosen.size ? '' : ' disabled' })}</div>`}</div>`;
  }

  /* ─── A page to print ─── */
  function summary() {
    const p = S.getProfile(), saved = E.saved(), IB = p.qualificationSystem === 'IB', P = E.position();
    if (!saved.length && !(p.subjects ?? []).length) return `<div class="wrap wrap--read">${backTo()}<h1>Print a summary</h1><p>It starts with your subjects.</p><div class="acts">${go('check', 'Check my subjects', 'main')}</div></div>`;
    const facts = [['Qualification', qualificationMappings[p.qualificationSystem]?.systemLabel], ['Starting university', p.entryUnsure ? 'Not sure yet' : P.entryYear], ['Subjects', and((p.subjects ?? []).map(s => (!IB && p.predictedGrades?.[s] ? `${s} (${p.predictedGrades[s]})` : s)))], ...(IB && p.predictedGrades ? [['Predicted total', `${p.predictedGrades} points`]] : [])].filter(x => x[1]);
    const tests = Object.values(P.life.tests).filter(t => t.stage !== 'dropped');
    return `<div class="wrap wrap--read">${backTo()}<div class="acts acts--top no-print">${btn('print', 'Print or save as PDF', { kind: 'main' })}</div>
      <h1>University plan</h1><p class="under">${day(E.today)}</p><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${saved.length ? `<h2>Courses I’m considering</h2><ul class="plain sheet">${saved.map(c => { const a = E.assess(c); return `<li><strong>${esc(c.name)}</strong>, ${esc(c.university)}<br>${[subjectLine(c, a), gradeLine(a)].filter(Boolean).map(x => `${esc(x.text)}.`).join(' ')}</li>`; }).join('')}</ul>` : ''}
      ${tests.length ? `<h2>Admissions tests</h2><ul class="plain sheet">${tests.map(t => `<li><strong>${esc(t.name ?? t.test)}</strong><br>${esc(yearText(cap(t.say ?? t.line ?? '')))}</li>`).join('')}</ul>` : ''}
      <p class="fine">Check requirements, deadlines and test dates with each university. usealtiora.com</p></div>`;
  }

  /* ─── Personal statement: review and print ─── */
  // Read on UCAS's own page on the date shown. Entry year 2026 onwards: three questions, one total.
  const UCAS = { total: 4000, min: 350 };
  let reviewed = null;
  const answers = () => { const d = S.getStatementDrafts(); return ['q1', 'q2', 'q3'].map(q => d[q] ?? ''); };
  function review() {
    if (!answers().some(t => t.trim())) return '';
    if (!reviewed) return `<div class="acts">${btn('review', 'Check length and repetition')}${btn('print-statement', 'Print my answers', { kind: 'link' })}</div>`;
    const l = reviewed, block = (t, items) => `<h3>${t}</h3><ul class="plain">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    return `<section id="review" tabindex="-1"><h2>Length and repetition</h2>${block('Length', l.length)}${block('The same experience in more than one answer', l.sharedEntries)}${block('Repeated wording', l.repeatedWording)}${block('Experiences you haven’t used', l.unused)}<div class="acts">${btn('review', 'Check again')}${btn('print-statement', 'Print my answers', { kind: 'link' })}</div></section>`;
  }
  function printStatement(questions) {
    const sheet = Object.assign(document.createElement('div'), { id: 'stmtPrintSheet', className: 'stmt-print' }), text = answers();
    $('stmtPrintSheet')?.remove();
    sheet.innerHTML = `<p class="stmt-print__date">Printed ${day(E.today)}</p>${questions.map(([, t], i) => `<section class="stmt-print__q"><h2 class="stmt-print__question">${i + 1}. ${esc(t)}</h2><div class="stmt-print__answer${text[i].trim() ? '' : ' stmt-print__answer--empty'}">${text[i].trim() ? esc(text[i]) : 'Not written yet.'}</div><div class="stmt-print__space" aria-hidden="true"></div></section>`).join('')}`;
    document.body.append(sheet); document.body.classList.add('print-statement');
    window.addEventListener('afterprint', () => { sheet.remove(); document.body.classList.remove('print-statement'); }, { once: true });
    window.print();
  }

  /* ─── Interview practice ─── */
  const T = { id: '', at: 0, phases: [], i: 0, left: 0, tick: 0, ends: 0 };
  const record = id => V.forCourse(AltioraInterviewData, id), interviews = id => V.interviews(record(id));
  const prompts = v => [...v.questions.map(q => { const p = V.plainText(q.question); return { key: `q:${q.id}`, lines: p.readable ? p.lines : null, by: q.university, source: q.source }; }), ...S.getAchievements().map(a => ({ key: `story:${a.id}`, lines: [V.storyPrompt(a.title)] }))];
  const phases = v => (v.timing ? [...(v.timing.prepSeconds ? [['Preparation', v.timing.prepSeconds]] : []), [v.timing.kind === 'station' ? 'Station' : 'Interview', v.timing.answerSeconds]] : [['', V.PLAIN_TIMER_SECONDS]]);
  function stop() { clearInterval(T.tick); T.tick = 0; }
  function reset() { stop(); T.phases = phases(record(T.id)); T.i = 0; T.left = T.phases[0][1]; }
  function paint(text = null) {
    if (!$('clock')) { stop(); return; }
    $('clock').textContent = V.mmss(Math.max(0, T.left));
    if (text != null) $('phase').textContent = text;
    $('timer').textContent = T.tick ? 'Pause' : T.left <= 0 ? 'Start again' : 'Start';
  }
  function timer() {
    if (T.tick) { stop(); paint(); return; }
    if (T.left <= 0) reset();
    T.ends = Date.now() + T.left * 1000;
    T.tick = setInterval(() => {
      T.left = Math.ceil((T.ends - Date.now()) / 1000);
      if (T.left > 0) { paint(); return; }
      if (T.i < T.phases.length - 1) { T.left = T.phases[++T.i][1]; T.ends = Date.now() + T.left * 1000; paint(T.phases[T.i][0]); return; }
      stop(); T.left = 0; paint('Time is up.');
    }, 250);
    paint(T.phases[T.i][0]);
  }
  function interview(id) {
    const c = E.byId(id), v = c && record(id);
    if (!v || !interviews(id)) return `<div class="wrap wrap--read">${backTo()}<h1>Interview practice</h1><p>This course has no published interview details on Altiora.</p></div>`;
    const l = prompts(v), word = v.universityTerm ?? 'interview';
    if (T.id !== id) { T.id = id; T.at = Math.max(0, l.findIndex(p => !S.isInterviewPractised(p.key))); }
    reset();
    const p = l[T.at % (l.length || 1)], quotes = (t, items) => (items.length ? `<h3>${t}</h3><ul class="plain">${items.map(e => `<li>“${esc(e.sourceSnippet).split(' / ').join('<br>')}” ${out(e.source, 'Source')}</li>`).join('')}</ul>` : '');
    const fold = (t, body) => (body ? `<details class="moved"><summary>${esc(t)}</summary>${body}</details>` : '');
    return `<div class="wrap wrap--read">${backTo()}<h1 class="h1--long">${esc(cap(word))} practice</h1><p class="under">${esc(E.short(c))}</p>
      ${p ? `<section class="focus"><h2 class="focus__long" id="ask" tabindex="-1">${p.lines ? p.lines.map(esc).join('<br>') : 'This question uses mathematical notation. Open it on the university’s page.'}</h2><p>${p.by ? `Published by ${esc(p.by)}. ${p.source ? out(p.source, 'Source') : ''}` : 'From your experiences.'}</p>
        <p class="clock"><span id="clock" role="timer" aria-label="Time remaining">${V.mmss(T.left)}</span> <span id="phase" aria-live="polite"></span></p><p>${v.timing ? `Timed as ${esc(v.timingRecord.university)} states.` : esc(V.PLAIN_TIMER_LABEL)}</p>
        <div class="acts"><button type="button" class="btn btn--lime" id="timer" data-act="iv-timer">Start</button>${l.length > 1 ? btn('iv-next', 'Next question', { kind: 'light' }) : ''}</div>
        <label class="tick"><input type="checkbox" data-act="iv-done" data-id="${esc(p.key)}"${S.isInterviewPractised(p.key) ? ' checked' : ''}><span>Practised</span></label></section>
        <p class="fine">Question ${T.at % l.length + 1} of ${l.length}. ${l.filter(x => S.isInterviewPractised(x.key)).length} practised.</p>` : `<p>The university publishes no sample questions. Add your experiences to practise talking about them.</p><div class="acts">${go('statement', 'Add an experience', 'main')}</div>`}
      ${fold(`How the ${word} works`, `${v.universityTerm ? '' : `<p>${esc(V.INTERVIEWED_LABEL[v.interviewed] ?? v.interviewed)}</p>`}${quotes('Format', v.format)}${quotes('Stations', v.stations)}${quotes('Number and length', v.length)}${quotes('What is assessed', v.assessed)}${v.timing ? `<h3>Timer</h3><p>“${esc(v.timing.quote)}” ${out(v.timingRecord[v.timing.field].source, 'Source')}</p>` : ''}`)}
      ${v.prep.length ? fold(`How ${v.university} says to prepare`, quotes('In their words', v.prep)) : ''}</div>`;
  }

  /* ─── SAT and ACT dates to choose from ─── */
  function sittings(test, P) {
    const src = AltioraTestSittings.SOURCES[test], plan = (S.getProfile().testPlans ?? []).find(x => x.test === test);
    if (!src || P.entryYear == null || plan?.status === 'taken') return '';
    const t = AltioraLifecycle.testTiming({ test, entryYear: P.entryYear, today: E.today, sittings: AltioraTestSittings, plan, blocks: S.getProfile().availability?.blocks ?? [] });
    if (!t) return '';
    const mine = r => !!plan?.targetDate && r.date <= plan.targetDate && plan.targetDate <= (r.endDate ?? r.date);
    return `<details class="moved"><summary>${esc(test)} dates you could choose</summary>${t.sittings.length ? `<ul class="rows">${t.sittings.map(r => `<li class="row"><div class="row__go"><span class="row__name">${esc(r.endDate ? `${Number(r.date.slice(8))} to ${day(r.endDate)}` : day(r.date))}</span><span class="row__under">${r.status === 'published' ? `Official. Register by ${day(r.register < E.today ? r.late : r.register)}${r.register < E.today ? ' (late, costs extra)' : ''}` : 'Expected, not official'}</span></div>${mine(r) ? '<span>Your date</span>' : btn('sit-on', 'Choose', { id: `${test}|${r.date}`, kind: 'text', more: ` aria-label="Choose the ${esc(test)} on ${day(r.date)}"` })}</li>`).join('')}</ul>` : '<p>No date is left whose score would arrive in time, or none is published yet.</p>'}<p class="fine">Not every centre runs every date. ${out(src.url, 'Official dates')}</p></details>`;
  }
  // Where to register, on the test's own site.
  const official = test => (admissionTestInfo[test]?.officialUrl ? out(admissionTestInfo[test].officialUrl, `Official ${admissionTestInfo[test].name ?? test} site`) : '');

  const CLICK = {
    'dialog-no': close, 'dialog-yes': () => { const run = then; close(); run?.(); },
    damaged: () => { const raw = S.damagedSave(); if (raw != null) save(S.backupFilename().replace('altiora-plan-', 'altiora-unreadable-save-'), 'application/json', raw); },
    'start-again': () => ask({ title: 'Start again?', yes: 'Start again', no: 'Go back', html: '<p>The saved data Altiora couldn’t read will be replaced by an empty plan. This can’t be undone. To keep that data, go back and download it first.</p>', run: () => { S.startAgain(); window.location.replace(window.location.pathname); } }),
    erase: () => ask({ title: 'Delete your plan from this device?', yes: 'Delete everything', no: 'Keep my plan', html: `<p>This deletes everything Altiora has saved in this browser: your subjects, grades, saved courses and fields, dates, experiences and statement. It can’t be undone.</p><p>${btn('export', 'Download my plan first', { kind: 'link' })}</p>`, run: () => { S.erasePlan(); window.location.replace(window.location.pathname); } }),
    'drop-retired': () => { S.removeCourseIds(retired().map(r => r.id)); draw({ keep: true }); },
    'share-show': () => { if (!chosen.size) return; preview = AltioraSharedContext.toText(context()); draw({ keep: true }); $('copy')?.scrollIntoView(); $('copy')?.focus({ preventScroll: true }); },
    'share-save': () => { save(AltioraSharedContext.fileName(E.today), 'application/json', preview); say('The copy was saved to your device.'); },
    'share-copy': () => { const bad = () => say('Couldn’t copy. Download the copy instead.'); if (window.navigator.clipboard?.writeText) window.navigator.clipboard.writeText(preview).then(() => say('Copied.'), bad); else bad(); },
    print: () => window.print(),
    review: () => { reviewed = AltioraStatementReview.reviewLines(AltioraStatementReview.review({ answers: answers(), entries: S.getAchievements().map(a => ({ id: a.id, title: a.title })), totalLimit: UCAS.total, perAnswerMin: UCAS.min }), UCAS.total, UCAS.min); draw({ keep: true }); $('review')?.focus({ preventScroll: true }); },
    'iv-timer': timer,
    'iv-next': () => { T.at++; draw({ keep: true }); $('ask')?.focus({ preventScroll: true }); },
    'sit-on': id => { const [test, date] = id.split('|'); S.setTestPlan(test, 'planned', date); draw({ keep: true }); },
  };
  const CHANGE = {
    'share-part': (id, _, box) => { if (box.checked) chosen.add(id); else chosen.delete(id); chosen = new Set(AltioraSharedContext.included(chosen)); preview = null; draw({ keep: true }); },
    'iv-done': (id, _, box) => { S.setInterviewPractised(id, box.checked); },
  };
  /** Leaving a page: nothing chosen or reviewed there is still showing next time. */
  function leave() { stop(); T.id = ''; reviewed = null; preview = null; chosen = new Set(); }
  return { CLICK, CHANGE, ask, notices, openPlan, share, summary, review, printStatement, interview, interviews, sittings, official, leave };
};
