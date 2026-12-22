// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — counsel.js: what to work on, and why.
 *
 * Two kinds of confidence are kept apart:
 *   the claim    what is known: an official page checked for this entry year,
 *                one from an earlier year, one only partly checked, or what
 *                the student entered
 *   the action   whether doing it helps even if the claim turns out wrong
 * A doubtful claim never gives a verdict. It can still lead to checking the
 * source, or to ordinary schoolwork that helps either way.
 *
 * advise() looks at six areas separately (AREAS). There is no overall score
 * of the student. Each rule below adds at most one candidate, made of one or
 * more tasks. Candidates are put in order by
 *
 *   3 × consequence   1–3  what is lost if it's never done
 *   2 × time          1–3  how soon it has to happen to be worth doing
 *     + goals         0–2  one for each saved course it serves
 *     + unlocks       0–1  something else waits for it
 *     + quick         0–1  20 minutes or less to start
 *     + reason        0–2  it answers what the student came for
 *
 * Then the top three are chosen, one per area, unless a second in the same
 * area scores RULES.dominates more. Fewer than three is fine. The points only
 * order the list. They are not a grade, a chance or a measure of anyone.
 *
 * Every wording here is an Altiora suggestion. Facts come only from the
 * records passed in, with their source, entry year and checked date.
 *
 * Pure and deterministic. Browser: `AltioraCounsel`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {typeof import('./timeline.js')} */
  const Time = node ? require('./timeline.js') : root.AltioraTimeline;
  /** @type {typeof import('./progress.js')} */
  const Progress = node ? require('./progress.js') : root.AltioraProgress;
  /** @type {typeof import('./activities.js')} */
  const Activities = node ? require('./activities.js') : root.AltioraActivities;
  const Priorities = node ? require('./priorities.js') : root.AltioraPriorities;

  const AREAS = [
    { id: 'academics', label: 'Academics' }, { id: 'tests', label: 'Tests' }, { id: 'exploration', label: 'Exploration' },
    { id: 'projects', label: 'Projects' }, { id: 'universities', label: 'University choices' }, { id: 'applications', label: 'Applications' },
  ];
  // What brought the student here → the areas it speaks to.
  const REASONS = [
    { id: 'undecided', label: 'I don’t know what to study', areas: ['exploration'] },
    { id: 'subjects', label: 'I’m choosing my subjects', areas: ['academics', 'exploration'], prefers: 'subjects' },
    { id: 'courses', label: 'I’m deciding where to apply', areas: ['universities'] },
    { id: 'improve', label: 'I want better grades or test scores', areas: ['academics', 'tests'] },
    { id: 'deadline', label: 'I have a deadline coming up', areas: ['applications', 'tests'] },
    { id: 'other', label: 'Something else', areas: [] },
  ];
  const RULES = { max: 3, dominates: 3, planned: 6, examSoonDays: 21, followUpDays: 14 };

  /**
   * @typedef {{key: string, area: string, type: string, text: string, minutes: number, after?: string, week?: number, date?: string,
   *   anchorId?: string | null, anchorDate?: string | null, targetIds: string[], requirementIds: string[], params?: Record<string, string>}} TaskPlan
   * @typedef {{key: string, area: string, title: string, why: string, claim: {kind: string, text: string}, either: string, goals: string[], targetIds: string[],
   *   change: string, tasks: TaskPlan[], points: any, score: number, links: any[]}} Candidate
   */

  /* ─── Task guides: how to do it, what shows it's done, a smaller start ─── */
  /** @type {Record<string, {steps: string[], evidence: string, smaller: string}>} */
  const GUIDES = {
    'agenda': { steps: ['Find your last two marked pieces of work.', 'Write one thing that went wrong in both.', 'Choose two questions to ask.'], evidence: 'An agenda you could hand to your teacher.', smaller: 'Find one marked piece of work and circle the first mark you lost.' },
    'meeting': { steps: ['Show your two pieces of work.', 'Ask which topic to improve first, and how you’ll both know it’s better.', 'Agree when to look at it again.'], evidence: 'The topic you agreed, and a date to review it.', smaller: 'Send your teacher one line asking for five minutes.' },
    'practice': { steps: ['Choose four questions on the topic.', 'Do them without notes, then mark them.', 'Redo any you missed the next day.'], evidence: 'Which questions you got wrong, and why.', smaller: 'Do one question with your notes open.' },
    'log-grade': { steps: ['Add the mark and the date.', 'Add what your teacher said.', 'Say what made it hard, if anything did.'], evidence: 'The mark, saved in My progress.', smaller: 'Add only the mark.' },
    'fix-concepts': { steps: ['Find the idea in your notes or textbook.', 'Explain it out loud in your own words, with one example.', 'Do two short questions on it.'], evidence: 'Your explanation in two or three sentences.', smaller: 'Write the one sentence where you get lost, and ask someone about it.' },
    'fix-application': { steps: ['Take three questions that use the idea in different ways.', 'For each, write which idea it needs before you start.', 'Check whether you picked the right one.'], evidence: 'The clue in each question that told you what to use.', smaller: 'Only name the idea each question needs. Don’t solve them.' },
    'fix-timing': { steps: ['Do one section with a clock, and note the time per question.', 'Find where the time went.', 'Repeat a similar section with a limit for each question.'], evidence: 'Your times before and after.', smaller: 'Time yourself on one question.' },
    'fix-technique': { steps: ['Put your answer beside the mark scheme.', 'Mark where a point was missing or unclear.', 'Rewrite that one answer.'], evidence: 'The rewritten answer, and the rule you’ll use next time.', smaller: 'Rewrite only the first line you lost a mark on.' },
    'error-pattern': { steps: ['Put your last two marked pieces of work side by side.', 'List every lost mark in one of four groups: didn’t understand, couldn’t use it, ran out of time, answered badly.', 'Pick the biggest group.'], evidence: 'The biggest group, and one example.', smaller: 'Do it for one page.' },
    'subjects': { steps: ['Open the Subject Planner.', 'Compare two combinations you could really take.', 'Note which course areas each one closes.'], evidence: 'The combination you prefer, and what it closes.', smaller: 'Write down the one subject you’re least sure about.' },
    'subject-check': { steps: ['Open the official page and read the subject requirement.', 'Ask your school whether a change is still possible.', 'If it isn’t, look for courses that accept what you take.'], evidence: 'What the page says, and what your school said.', smaller: 'Read only the subject line on the official page.' },
    'source-check': { steps: ['Open the official page.', 'Choose your entry year, if the page has one.', 'Look for each detail listed below, and note what you find.'], evidence: 'What the page says for your entry year, or that it isn’t published yet.', smaller: 'Check only the first detail.' },
    'compare': { steps: ['Put your course beside one with different grades.', 'Compare what you’d study, not only the grades.', 'Keep your first choice if you still want it, and save a reason for each.'], evidence: 'One reason for each course.', smaller: 'Open one alternative and read what you’d study.' },
    'find-course': { steps: ['Search for one subject you’re curious about.', 'Open two courses at different universities.', 'Save the one you’d want to know more about.'], evidence: 'One saved course and what caught your interest.', smaller: 'Read one course page.' },
    'activity': { steps: [], evidence: '', smaller: 'Do only the first step.' },
    'reflect': { steps: ['Think about both activities.', 'Say which one you’d do again without being asked.', 'Say what you’d want to try next.'], evidence: 'Which one you preferred, and why.', smaller: 'Write one word for each.' },
    'project-feedback': { steps: ['Ask someone who hasn’t seen your work to use it or read it.', 'Watch or listen. Don’t explain.', 'Write the first thing that confused them.'], evidence: 'What they did, and what confused them.', smaller: 'Ask one person one question about it.' },
    'project-change': { steps: ['Choose the problem that mattered most to the person you asked.', 'Fix it.', 'Show them again and note what changed.'], evidence: 'The problem, the change, and what happened next.', smaller: 'Write down the fix before you make it.' },
    'project-reflect': { steps: ['Say what you set out to do.', 'Say what went wrong and what you changed.', 'Save it to your story bank if you’d want to use it later.'], evidence: 'A short account in your own words.', smaller: 'Write one sentence: “I changed … because …”.' },
    'story': { steps: ['Choose one thing you’ve done in or out of school.', 'Write what you did and what was hard.', 'Write one thing you’d do differently.'], evidence: 'One entry in your story bank.', smaller: 'Write only its title and the year.' },
    'test-check': { steps: ['Open the official page.', 'Find whether applicants for your entry year sit this test.', 'If dates are out, add the booking date. If not, set a day to look again.'], evidence: 'Whether your entry year needs it, or when to look again.', smaller: 'Open the page and find its admissions tests section.' },
    'test-try': { steps: ['Use the test’s own practice material.', 'Do one short set with no clock.', 'Mark it and write down the weakest topic.'], evidence: 'Your weakest topic.', smaller: 'Do the first three questions.' },
    'test-book': { steps: ['Read the booking dates on the test’s official page.', 'Register and book a sitting before booking closes.', 'Save the confirmation.'], evidence: 'Your test date.', smaller: 'Create your account.' },
    'test-timed': { steps: ['Do one full official paper with a clock.', 'Mark it by section.', 'Save the scores in My progress.'], evidence: 'A score for each section.', smaller: 'Do one timed section.' },
    'test-sections': { steps: ['Find your score report.', 'Copy the score for each section.'], evidence: 'Your section scores.', smaller: 'Find the report.' },
    'test-review': { steps: ['List the questions you got wrong or guessed.', 'Sort them by topic.', 'Relearn the biggest group before any new timed paper.'], evidence: 'The biggest group of mistakes.', smaller: 'Sort five wrong answers.' },
    'test-reason': { steps: ['Check whether any course you might still apply to uses this test.', 'If none does, pause it. Your scores stay saved.'], evidence: 'Keep or pause, and why.', smaller: 'Check one course.' },
    'ask-school': { steps: ['Ask who handles university applications at your school.', 'Ask for the school’s own date for applications and references.', 'Add the date in My plan.'], evidence: 'The school’s date, or who will tell you.', smaller: 'Find out who to ask.' },
    'date-check': { steps: ['Open the official page.', 'Find the closing date for your entry year.', 'Add it in My plan, or set a day to look again.'], evidence: 'The date and the page you found it on.', smaller: 'Open the page.' },
    'missed-date': { steps: ['Read what the official page says about late applications.', 'Contact the admissions office and ask what is still possible.', 'Look at courses that are still open.'], evidence: 'What they told you.', smaller: 'Find the admissions office’s contact page.' },
    'reference': { steps: ['Choose a teacher who knows your work.', 'Ask in person, then send your course, your date and two things you’d like them to remember.', 'Agree when it will be done.'], evidence: 'Who said yes, and by when.', smaller: 'Write the message without sending it.' },
    'draft': { steps: ['Answer the questions in Statement practice.', 'Get to the end without editing.', 'Cut anything you couldn’t talk about for two minutes.'], evidence: 'A complete draft.', smaller: 'Write five rough lines.' },
    'review': { steps: ['Give your draft to someone who knows the subject.', 'Ask what was unclear.', 'Change it, then check the length.'], evidence: 'The change you made because of them.', smaller: 'Read it aloud once.' },
  };

  /** @param {string[]} l */
  const joinAnd = l => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  /** @template T @param {T[]} l */
  const uniq = l => [...new Set(l)];

  /**
   * What is known about one saved course for this student.
   * grade: 'short' | 'close' | 'meets' | 'unknown', from verified checks where
   * there are any, otherwise from partly checked ones (sure: false).
   * @param {any} t
   */
  function readTarget(t) {
    const checks = t.result?.checks ?? [], maybe = t.result?.provisional ?? [];
    const offer = (/** @type {any[]} */ l) => l.filter(c => /#offer$/.test(c.key));
    const pool = offer(checks).length ? offer(checks) : offer(maybe);
    const status = pool[0]?.status;
    const grade = !status || status === 'insufficient-data' ? 'unknown' : status === 'not-met' ? 'short' : status === 'at-risk' ? 'close' : 'meets';
    const subject = [...checks, ...maybe].filter(c => c.gap?.kind === 'subject' && c.status === 'not-met');
    const tests = [...checks.filter((/** @type {any} */ c) => c.gap?.kind === 'test' || /#test:/.test(c.key)).map((/** @type {any} */ c) => ({ ...c, sure: true })),
      ...maybe.filter((/** @type {any} */ c) => /#test:/.test(c.key)).map((/** @type {any} */ c) => ({ ...c, sure: false }))];
    return { ...t, grade, sure: offer(checks).length > 0, offer: pool[0] ?? null, subject, subjectSure: subject.length > 0 && subject.every(c => checks.includes(c)), tests, open: t.result?.unverified ?? [] };
  }

  /**
   * @param {object} s  everything known about the student's position
   * @param {string} s.today
   * @param {number | null} s.years            years until applying
   * @param {number | null} s.entryYear        the year they start; null when unsure
   * @param {number | null} s.cycleEntryYear   the entry year Altiora's requirements are for
   * @param {string} [s.reason]                REASONS id
   * @param {any} s.profile                    system, subjects, grades, testPlans, gradeLog, attempts, projects, stories (a count)
   * @param {string[]} s.scale                 the qualification's grades, best first
   * @param {any[]} s.targets                  [{id, name, url, field, country, result}] in the student's order
   * @param {string[]} s.fields                fields they are considering
   * @param {any} [s.deadlines]                deadlines.js buildDeadlines()
   * @param {any[]} [s.items]                  saved plan steps
   * @param {any} [s.availability]
   * @param {Record<string, any>} [s.testInfo]
   * @param {{list: any[], limit: string | null}} [s.alternatives]
   */
  function advise(s) {
    const { today, years, entryYear, cycleEntryYear, profile, items = [], availability = {}, testInfo = {} } = s;
    const targets = s.targets.map(readTarget);
    const reason = REASONS.find(r => r.id === s.reason) ?? null;
    const byKey = new Map(items.map(i => [i.key, i]));
    const closed = (/** @type {string} */ k) => { const i = byKey.get(k); return !!i && (i.done || ['dismissed', 'paused'].includes(i.status)); };
    const earlier = entryYear != null && cycleEntryYear != null && entryYear !== cycleEntryYear;
    const forYear = entryYear ? `${entryYear} entry` : 'your entry year';
    const subjects = profile.subjects ?? [];
    const names = (/** @type {any[]} */ l) => joinAnd(l.map(t => t.name));
    const exams = (availability.blocks ?? []).filter((/** @type {any} */ b) => b.kind === 'exams' && b.to >= today && Time.daysBetween(today, b.from) <= RULES.examSoonDays).sort((/** @type {any} */ a, /** @type {any} */ b) => a.from.localeCompare(b.from))[0] ?? null;
    const afterExams = exams ? Math.max(1, Math.ceil(Time.daysBetween(today, exams.to) / 7)) : 0;
    /** @type {Candidate[]} */ const all = [];

    /** @param {any} c */
    const add = ({ consequence, time, unlocks = 0, targetIds = [], links = [], tasks, ...c }) => {
      const list = tasks.map((/** @type {any} */ t) => ({ targetIds, requirementIds: links.map((/** @type {any} */ l) => l.requirementId).filter(Boolean), area: c.area, ...t }));
      const next = list.find((/** @type {any} */ t) => !closed(t.key));
      if (!next) return;
      const points = { consequence, time, goals: Math.min(2, targetIds.length), unlocks, quick: next.minutes <= 20 ? 1 : 0,
        reason: reason?.areas.includes(c.area) && (!reason.prefers || c.key.startsWith(reason.prefers)) ? 2 : 0 };
      all.push({ ...c, goals: targets.filter(t => targetIds.includes(t.id)).map(t => t.name), targetIds, links, tasks: list, points,
        score: 3 * consequence + 2 * time + points.goals + points.unlocks + points.quick + points.reason });
    };

    /* ─── Academics ─── */
    const short = targets.filter(t => t.grade === 'short' || t.grade === 'close');
    /** @type {any[]} */ const log = Progress.byDate(profile.gradeLog ?? []);
    const lastLog = log.filter(e => ['assessment', 'working'].includes(e.kind)).pop();
    const met = items.find(i => i.type === 'meeting' && i.done);
    const topic = met?.data?.topic || lastLog?.topic || '';
    const gapSubjects = uniq(short.flatMap(t => (t.offer?.gap?.subjects ?? []).map((/** @type {any} */ x) => x.subject)));
    const focus = gapSubjects.length ? gapSubjects : subjects;
    if (short.length || (profile.predictedGrades && subjects.length && reason?.id === 'improve')) {
      const sure = short.length > 0 && short.every(t => t.sure);
      const g = predictedText(profile);
      add({ key: 'review', area: 'academics', title: 'Agree with a teacher what to improve first',
        why: short.length ? `${names(short)} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}. A teacher who marks your work can say which topic would move you most.` : 'A teacher who marks your work can say which topic would move you most.',
        claim: !short.length ? { kind: 'student', text: 'From the grades you entered.' } : sure && !earlier ? { kind: 'official', text: 'Set against requirements checked for your entry year.' }
          : { kind: sure ? 'earlier' : 'partly', text: sure ? `The requirements are from ${cycleEntryYear} entry.` : 'Some of the grade details still need checking.' },
        either: 'It helps whichever courses you choose.', targetIds: short.map(t => t.id), links: short.map(t => t.offer && link(t, t.offer)).filter(Boolean),
        change: 'A new mark, or a teacher telling you the prediction has moved.',
        consequence: 3, time: years === 0 ? 3 : 2, unlocks: 1,
        tasks: [
          { key: 'review:agenda', type: 'agenda', text: 'Prepare my teacher meeting', minutes: 15, params: { subjects: focus.join(', ') } },
          { key: 'review:meeting', type: 'meeting', text: 'Meet your teacher and agree one topic', minutes: 20, after: 'review:agenda', params: { subjects: focus.join(', ') } },
          { key: 'review:practice', type: 'practice', text: topic ? `Practise ${topic} with four questions` : 'Practise the topic you agreed with four questions', minutes: 45, after: 'review:meeting' },
          { key: 'review:log', type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: 'review:practice', week: 4 },
        ] });
    } else if (subjects.length && !profile.predictedGrades && !log.length) {
      add({ key: 'marks', area: 'academics', title: 'Write down where you are now', why: 'You haven’t added any grades. Two recent marks are enough to make this advice about you.',
        claim: { kind: 'student', text: 'You haven’t entered grades. That’s fine.' }, either: 'It gives you something to compare your next mark with.',
        change: 'Adding a grade.', consequence: 2, time: 2, unlocks: 1,
        tasks: [{ key: 'marks:log', type: 'log-grade', text: 'Add your last two marks', minutes: 10 }, { key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25, after: 'marks:log' }] });
    } else if (subjects.length) {
      add({ key: 'pattern', area: 'academics', title: 'Find the pattern in your lost marks', why: targets.length ? 'Your grades meet what Altiora can compare so far. Keeping them there is still the most useful work.' : 'Most lost marks come from one or two habits. Finding yours makes revision shorter.',
        claim: { kind: 'student', text: 'From the grades you entered.' }, either: 'It helps in every subject.', targetIds: targets.filter(t => t.grade === 'meets').map(t => t.id),
        change: 'A lower mark, or a course with higher requirements.', consequence: 2, time: 1,
        tasks: [{ key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25 }, { key: 'pattern:log', type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: 'pattern:find', week: 4 }] });
    }
    if (lastLog?.difficulty) {
      const d = Progress.DIFFICULTIES.find(x => x.id === lastLog.difficulty);
      const t = trendOf(s, lastLog.subject);
      // The same cause again keeps the same step, unless that step was already done before this mark.
      const run = log.filter(e => e.subject === lastLog.subject);
      let from = lastLog;
      while (run.length && run[run.length - 1].difficulty === lastLog.difficulty && (run[run.length - 1].topic ?? '') === (lastLog.topic ?? '')) from = run.pop();
      const fix = items.some(i => i.key === `fix:${from.id}:do` && i.done) ? lastLog.id : from.id;
      // A recent mark says more than a prediction does, so it leads for two weeks. If marks are already rising, it doesn’t.
      const fresh = Time.daysBetween(lastLog.date, today) <= RULES.followUpDays && !(t && t.steps > 0);
      if (d) add({ key: `fix:${fix}`, area: 'academics', title: `${lastLog.subject}: work on ${lastLog.topic || 'what made it hard'}`,
        why: `On ${lastLog.subject} you said: “${d.label}”.${t && t.steps > 0 ? ` You’ve also moved from ${t.from} to ${t.to}, so what you’re doing is worth keeping.` : ''}`,
        claim: { kind: 'student', text: 'From the mark you logged.' }, either: 'Each cause needs a different kind of practice, so this is matched to yours.', targetIds: short.map(x => x.id),
        change: 'Your next mark, or a different answer to what made it hard.', consequence: 3, time: fresh ? 3 : 2, unlocks: fresh ? 1 : 0,
        tasks: [{ key: `fix:${fix}:do`, type: d.task, text: `${lastLog.subject}: ${FIX_TEXT[d.task]}${lastLog.topic ? ` (${lastLog.topic})` : ''}`, minutes: 40 },
          { key: `fix:${fix}:log`, type: 'log-grade', text: `Add your next ${lastLog.subject} mark`, minutes: 10, after: `fix:${fix}:do`, week: 3 }] });
    }
    const needSubjects = targets.filter(t => t.subject.length);
    if (needSubjects.length && subjects.length) {
      const miss = uniq(needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => c.gap.higherLevel ? `${c.gap.name} at Higher Level` : c.gap.name)));
      const sure = needSubjects.every(t => t.subjectSure);
      add({ key: `subjects-missing:${needSubjects.map(t => t.id).sort().join(',')}`, area: 'academics', title: `Check whether you need ${joinAnd(miss)}`,
        why: `${names(needSubjects)} ${needSubjects.length === 1 ? 'lists' : 'list'} ${joinAnd(miss)}, and you haven’t entered ${miss.length === 1 ? 'it' : 'them'}. ${(years ?? 1) >= 1 ? 'Subjects are easier to change early.' : 'Better grades wouldn’t fix this, so check it first.'}`,
        claim: claimOf(sure, needSubjects), either: 'A clear answer decides whether to keep this course on your list.', targetIds: needSubjects.map(t => t.id), links: needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => link(t, c))),
        change: 'The official page saying something different, or a change of subjects.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: `subjects-missing:${needSubjects.map(t => t.id).sort().join(',')}`, type: 'subject-check', text: `Check the ${joinAnd(miss)} requirement`, minutes: 15 }] });
    }
    if ((!subjects.length && years !== 0) || (reason?.id === 'subjects' && (years ?? 2) >= 1)) {
      add({ key: 'subjects', area: 'academics', title: 'Compare two subject combinations', why: 'What you take decides which courses stay open. Seeing two real combinations side by side makes the trade-off clear.',
        claim: { kind: 'altiora', text: 'Your school decides what you can take.' }, either: 'You’ll know what each choice closes before you make it.', change: 'Settling your subjects.',
        // Undecided students try something first: a combination needs a direction.
        consequence: reason?.id === 'undecided' ? 2 : 3, time: reason?.id === 'subjects' ? 3 : reason?.id === 'undecided' ? 1 : 2, unlocks: 1,
        tasks: [{ key: 'subjects:compare', type: 'subjects', text: 'Compare two subject combinations', minutes: 20 }] });
    }

    /* ─── Tests ─── */
    /** @type {Map<string, Array<{t: any, c: any}>>} */ const tests = new Map();
    for (const t of targets) for (const c of t.tests) { const id = c.key.split('#test:')[1]; tests.set(id, [...(tests.get(id) ?? []), { t, c }]); }
    const plans = profile.testPlans ?? [], attempts = profile.attempts ?? [];
    for (const id of uniq([...tests.keys(), ...plans.map((/** @type {any} */ p) => p.test), ...attempts.map((/** @type {any} */ a) => a.test)])) {
      const uses = tests.get(id) ?? [];
      const plan = plans.find((/** @type {any} */ p) => p.test === id);
      if (plan?.status === 'taken') continue;
      const ids = uniq(uses.map(u => u.t.id)), links = uses.map(u => link(u.t, u.c));
      const sum = Progress.testSummary(attempts, id);
      const wait = exams ? { week: afterExams } : {};
      if (!uses.length && ['SAT', 'ACT'].includes(id) && targets.length && !targets.some(t => ['US', 'USA'].includes(t.country))) {
        add({ key: `test-reason:${id}`, area: 'tests', title: `Decide whether you still need the ${id}`, why: `No course you’ve saved is in the USA. Your ${id} ${sum ? 'scores stay' : 'plan stays'} saved either way.`,
          claim: { kind: 'student', text: 'From your saved courses. You may have another reason.' }, either: 'It could free time for something else.', change: 'Saving a US course.', consequence: 2, time: 2,
          tasks: [{ key: `test-reason:${id}`, type: 'test-reason', text: `Decide whether to keep the ${id}`, minutes: 10, params: { test: id } }] });
        continue;
      }
      if (sum) {
        const last = sum.last;
        const moved = sum.change == null ? '' : ` Your total went ${sum.change >= 0 ? 'up' : 'down'} by ${Math.abs(sum.change)}.`;
        add({ key: `test-review:${id}:${last.id}`, area: 'tests', title: `Learn from your last ${id} before another timed paper`,
          why: `${last.total != null ? `Your last ${id} was ${last.total}.` : `You logged an ${id} attempt.`}${moved}${sum.missing.length ? ` Add ${joinAnd(sum.missing.map(m => (m === 'each section' ? m : m)))} to see where the marks are.` : sum.weakest ? ` ${sum.weakest} is your lowest section.` : ''}${exams ? ' Your exams come first, so this waits until after them.' : ''}`,
          claim: { kind: 'student', text: 'From the attempts you logged.' }, either: 'Reviewing mistakes finds what another full paper would only repeat.', targetIds: ids, links,
          change: 'Your section scores, or your next attempt.', consequence: 2, time: exams ? 1 : Time.daysBetween(last.date, today) <= RULES.followUpDays ? 3 : 2, unlocks: 0,
          tasks: [...(sum.missing.length ? [{ key: `test-sections:${last.id}`, type: 'test-sections', text: `Add your ${id} section scores`, minutes: 5, params: { test: id, attempt: last.id }, ...wait }] : []),
            { key: `test-review:${last.id}`, type: 'test-review', text: `Review your ${id} mistakes by topic`, minutes: 40, params: { test: id }, ...(sum.missing.length ? { after: `test-sections:${last.id}` } : wait) },
            { key: `test-next:${last.id}`, type: 'test-timed', text: `Do one timed ${id} paper`, minutes: 120, after: `test-review:${last.id}`, week: afterExams + 3, params: { test: id } }] });
        continue;
      }
      const sure = uses.length > 0 && uses.every(u => u.c.sure);
      const a = Priorities.testAvailability({ test: id, info: testInfo[id], years, applicationYear: entryYear == null ? null : entryYear - 1, today, planStatus: plan?.status ?? null, targetDate: plan?.targetDate ?? '' });
      if (years === 0 && sure && !earlier && a.ok) {
        add({ key: `test:${id}`, area: 'tests', title: `Get ready for the ${id}`, why: `${names(uses.map(u => u.t))} ${ids.length === 1 ? 'asks' : 'ask'} for it, and you’re applying this year.`,
          claim: claimOf(true, uses.map(u => u.t)), either: 'You can’t apply to a course that requires it without sitting it.', targetIds: ids, links, change: 'Removing the course, or sitting the test.', consequence: 3, time: 3, unlocks: 1,
          tasks: [...(plan?.status === 'registered' ? [] : [{ key: `test-book:${id}`, type: 'test-book', text: `Check ${id} booking and book a sitting`, minutes: 20, params: { test: id } }]),
            { key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${id} set`, minutes: 45, params: { test: id } },
            { key: `test-timed:${id}`, type: 'test-timed', text: `Do one timed ${id} paper`, minutes: 120, after: `test-try:${id}`, params: { test: id } }] });
      } else if (years === 0 && !a.ok && a.reason === 'closed') {
        add({ key: `test-late:${id}`, area: 'tests', title: `Check what’s still possible for the ${id}`, why: `The usual time to sit the ${id} for this round has passed.`, claim: { kind: 'typical', text: 'From typical test dates, not a confirmed one.' },
          either: 'A quick answer lets you use the time on courses that are still open.', targetIds: ids, links, change: 'The official page showing another sitting.', consequence: 3, time: 3,
          tasks: [{ key: `test-late:${id}`, type: 'missed-date', text: `Ask whether you can still sit the ${id}`, minutes: 15, params: { test: id } }] });
      } else if (years == null || years <= 2) {
        const inAYear = years === 1;
        add({ key: `test-check:${id}`, area: 'tests', title: `Check whether ${forYear} needs the ${id}`,
          why: uses.length ? `${names(uses.map(u => u.t))} asked for the ${id} for ${cycleEntryYear} entry. ${earlier ? `Nothing here confirms it for ${entryYear}.` : 'That detail still needs checking.'}` : `You’re planning to sit the ${id}.`,
          claim: uses.length ? claimOf(sure, uses.map(u => u.t)) : { kind: 'student', text: 'From your test plan.' }, either: 'One look can save weeks of preparation you may not need.', targetIds: ids, links,
          change: `The official page confirming the test for ${forYear}.`, consequence: 2, time: 1,
          tasks: [{ key: `test-check:${id}`, type: 'test-check', text: `Check whether ${forYear} needs the ${id}`, minutes: 10, params: { test: id }, week: exams ? afterExams : 1 },
            ...(inAYear ? [{ key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${id} set, no clock`, minutes: 45, after: `test-check:${id}`, week: 6, params: { test: id } }] : [])] });
      }
    }

    /* ─── Exploration and projects ─── */
    const fields = s.fields ?? [];
    const did = items.filter(i => i.type === 'activity' && i.done).map(i => i.params?.activity).filter(Boolean);
    const project = (profile.projects ?? []).find((/** @type {any} */ p) => p.stage !== 'done');
    if (project) {
      const step = /** @type {any} */ ({ try: ['project-feedback', 'Watch someone use your work', 40], feedback: ['project-change', 'Fix one thing they found', 60], change: ['project-reflect', 'Write up what changed', 20] })[project.stage];
      if (step) add({ key: `project:${project.id}`, area: 'projects', title: `Take “${project.title}” one step further`,
        why: { try: 'You’ve made something. Seeing someone else use it will teach you more than starting another.', feedback: 'You know what confused someone. Fixing it is what makes this a real project.', change: 'Write it up while you remember why you changed it.' }[/** @type {'try'} */ (project.stage)],
        claim: { kind: 'student', text: 'From the project you logged.' }, either: 'It’s your own work, whatever you apply for.', change: 'Moving the project to its next step.', consequence: 2, time: 1,
        tasks: [{ key: `project:${project.id}:${project.stage}`, type: step[0], text: `${project.title}: ${step[1].charAt(0).toLowerCase()}${step[1].slice(1)}`, minutes: step[2], params: { project: project.id }, ...(exams ? { week: afterExams } : {}) }] });
    } else if (reason?.id === 'undecided' || (!fields.length && !targets.length)) {
      const two = Activities.pair(fields);
      const acts = two.map(f => ({ f, a: Activities.next(f, did) ?? Activities.FIELDS[f].activities[0] }));
      add({ key: 'try-two', area: 'exploration', title: 'Try two subjects and compare them', why: 'Reading about a subject tells you less than half an hour of doing it. Two short activities give you something real to compare.',
        claim: { kind: 'altiora', text: 'They aren’t required by any university.' }, either: 'Finding out you dislike something is just as useful.', change: 'Which one you preferred.', consequence: 2, time: 2, unlocks: 1,
        tasks: [...acts.map(({ f, a }, i) => ({ key: `activity:${a.id}`, type: 'activity', text: `${Activities.FIELDS[f].label}: ${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}`, minutes: a.minutes, params: { activity: a.id, field: f }, ...(i ? { after: `activity:${acts[0].a.id}` } : {}) })),
          { key: `reflect:${acts.map(x => x.a.id).join('+')}`, type: 'reflect', text: 'Decide which one you’d do again', minutes: 10, after: `activity:${acts[1].a.id}` }] });
    } else if (!(profile.stories > 0) || years == null || years >= 1) {
      const f = [...fields, ...targets.map(t => t.field)].find(x => Activities.next(x, did));
      const a = f ? Activities.next(f, did) : null;
      // Grades already in place and nothing tried yet: this is where the time does most.
      const room = !(profile.stories > 0) && targets.length > 0 && targets.every(t => t.grade === 'meets');
      if (a && f) add({ key: `activity:${a.id}`, area: 'projects', title: `Try something small in ${Activities.FIELDS[f].label.toLowerCase()}`,
        why: room ? 'Your grades meet what Altiora can compare, and you haven’t saved any experience yet. A small first attempt tells you whether you enjoy the work.' : profile.stories > 0 ? 'You have some experience saved. Something you make yourself shows you whether you enjoy the work.' : 'You haven’t saved any experience yet. A small first attempt tells you whether you enjoy the work, and gives you something true to write about.',
        claim: { kind: 'altiora', text: 'No university requires it.' }, either: 'It costs little and you keep what you make.', targetIds: targets.filter(t => t.field === f).map(t => t.id).slice(0, 1), change: 'Adding work you’ve already done.',
        consequence: profile.stories > 0 ? 1 : 2, time: room ? 2 : 1,
        tasks: [{ key: `activity:${a.id}`, type: 'activity', text: a.title, minutes: a.minutes, params: { activity: a.id, field: f }, ...(exams ? { week: afterExams } : { week: 1 }) },
          { key: `activity:${a.id}:story`, type: 'story', text: 'Save what you learned to your story bank', minutes: 15, after: `activity:${a.id}` }] });
    }

    /* ─── University choices ─── */
    const open = targets.filter(t => t.open.length || earlier);
    if (open.length) {
      const first = open.slice(0, 3);
      add({ key: 'source', area: 'universities', title: `Check the official page${first.length === 1 ? '' : 's'} for ${forYear}`,
        why: earlier ? `Altiora’s requirements are for ${cycleEntryYear} entry${first.some(t => t.open.length) ? ', and some details aren’t confirmed' : ''}. ${names(first)} could change them for ${entryYear}.`
          : `Some details for ${names(first)} aren’t confirmed yet. Until you check, don’t rule ${first.length === 1 ? 'it' : 'them'} in or out.`,
        claim: { kind: first.some(t => t.open.length) ? 'partly' : 'earlier', text: first.some(t => t.open.length) ? 'Partly checked by Altiora.' : `Checked for ${cycleEntryYear} entry.` }, either: 'The official page is the only one that counts.', targetIds: first.map(t => t.id),
        change: `The page publishing its ${forYear} requirements.`, consequence: 2, time: 2, unlocks: 1,
        tasks: first.map((t, i) => ({ key: `source:${t.id}`, type: 'source-check', text: `Check ${t.name} for ${t.entryYear ? `${t.entryYear} entry` : forYear}`, minutes: 10, targetIds: [t.id], week: Math.min(i, 2),
          requirementIds: t.open.map((/** @type {any} */ r) => r.requirementId) })) });
    }
    const alts = s.alternatives?.list ?? [];
    const ambitious = targets.length > 0 && targets.every(t => t.grade !== 'meets');
    if (targets.length && (targets.length === 1 || ambitious)) {
      const t = targets[0];
      add({ key: `compare:${targets.map(x => x.id).sort().join(',')}`, area: 'universities', title: 'Compare a course with different grades',
        why: `${targets.length === 1 ? 'You’ve saved one course.' : `${targets.length === 2 ? 'Both' : `All ${targets.length}`} of your courses look ambitious or aren’t clear yet.`} Keep ${targets.length === 1 ? 'it' : 'them'}, and look at one you’d also be glad to do.${alts.length ? '' : ` ${s.alternatives?.limit ?? ''}`}`,
        claim: { kind: 'altiora', text: 'Meeting the grades never guarantees a place.' }, either: 'Two good options are better than one, however your grades go.', targetIds: targets.map(x => x.id).slice(0, 2),
        change: 'Saving a course whose grades you already meet.', consequence: ambitious ? 3 : 2, time: years === 0 ? 3 : 1, unlocks: 0,
        tasks: [{ key: `compare:${targets.map(x => x.id).sort().join(',')}`, type: 'compare', text: `Compare ${t.name} with another course`, minutes: 20, params: { alternatives: alts.map((/** @type {any} */ x) => x.id).join(',') } }] });
    } else if (!targets.length && (years == null || years <= 1 || reason?.id === 'courses')) {
      add({ key: 'find', area: 'universities', title: 'Save one course you’re curious about', why: 'You don’t need to decide. One real course shows what universities ask for.', claim: { kind: 'altiora', text: 'It isn’t required by any university.' }, either: 'You can remove it at any time.',
        change: 'Saving a course.', consequence: 2, time: years === 0 ? 3 : 1, unlocks: 1, tasks: [{ key: 'find:first', type: 'find-course', text: 'Find one course you’re curious about', minutes: 20 }] });
    }

    /* ─── Applications ─── */
    const records = s.deadlines?.records ?? [];
    const dates = records.filter((/** @type {any} */ d) => !d.done && ['application', 'own'].includes(d.kind) && !d.round);
    const upcoming = dates.filter((/** @type {any} */ d) => (d.endDate ?? d.date) >= today);
    const school = upcoming.find((/** @type {any} */ d) => d.owner === 'school'), external = upcoming.find((/** @type {any} */ d) => d.owner !== 'school' && (d.kind === 'application' || d.owner === 'university'));
    if (years === 0 || school) {
      const wb = Time.workBack({ school: school?.date ?? null, external: external?.date ?? null, today });
      const anchor = school && (!external || school.date <= external.date) ? school : external;
      if (wb.binding && anchor) {
        const late = wb.compressed ? ' Some usual steps are already behind you, so the rest are closer together.' : '';
        add({ key: `apply:${entryYear ?? 'any'}`, area: 'applications', title: `Get ready for ${anchor.title}`, why: `${anchor.owner === 'school' ? 'Your school’s date' : 'The date'} is ${niceDate(wb.binding)}.${anchor.owner === 'school' ? ' It comes before the university’s, so it’s the one to plan from.' : ''}${late}${wb.feasible ? '' : ' There may not be room for every step. Tell whoever handles applications at your school today.'}`,
          claim: { kind: anchor.sourceType === 'official' ? 'official' : 'student', text: anchor.sourceType === 'official' ? `Official date, checked ${anchor.lastChecked}.` : 'You entered this date.' }, either: 'References and drafts take longer than they look.',
          targetIds: anchor.targets.map((/** @type {any} */ t) => t.id), change: 'The date changing.', consequence: 3, time: Time.daysBetween(today, wb.binding) <= 14 ? 4 : Time.daysBetween(today, wb.binding) <= 42 ? 3 : 2, unlocks: 1,
          tasks: wb.steps.map(x => ({ key: `apply:${entryYear ?? 'any'}:${x.id}`, type: x.id, text: x.text, minutes: x.minutes, date: x.date, anchorId: anchor.id, anchorDate: wb.binding, params: { ideal: x.ideal, missed: x.missed ? 'yes' : '' } })) });
      }
      if (!external && targets.length) add({ key: 'date-check', area: 'applications', title: 'Find the university’s closing date', why: `Altiora has no confirmed date for ${names(targets.slice(0, 2))}.${school ? ' Your school’s date stays in the plan.' : ''}`,
        claim: { kind: 'unknown', text: 'Not known. Altiora won’t guess it.' }, either: 'Everything else is planned back from it.', targetIds: targets.slice(0, 2).map(t => t.id), change: 'Adding the date.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: 'date-check', type: 'date-check', text: `Find the closing date for ${targets[0].name}`, minutes: 10 }] });
      if (!school && years === 0) add({ key: 'ask-school', area: 'applications', title: 'Ask your school for its own date', why: 'Schools often need applications and references earlier than universities do. Altiora can’t know yours.', claim: { kind: 'unknown', text: 'Only your school knows it.' },
        either: 'It can be the date that matters most.', change: 'Adding your school’s date.', consequence: 3, time: 3, unlocks: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask your school for its application date', minutes: 5 }] });
    } else if (years === 1 && targets.length) {
      add({ key: 'ask-school', area: 'applications', title: 'Ask how your school handles applications', why: 'You apply next year. Knowing who writes references, and when, saves a rush later.', claim: { kind: 'unknown', text: 'Only your school knows it.' }, either: 'It takes one question.',
        change: 'Adding your school’s date.', consequence: 1, time: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask who handles university applications', minutes: 5, week: 7 }] });
    }
    const missed = dates.filter((/** @type {any} */ d) => (d.endDate ?? d.date) < today && Time.daysBetween(d.endDate ?? d.date, today) <= 60 && years === 0 && (d.targets.length || d.owner));
    for (const d of missed.slice(-1)) {
      add({ key: `missed:${d.id}`, area: 'applications', title: `Check what’s still possible: ${d.title}`, why: `This date was ${niceDate(d.date)}. If you’ve applied, mark it done. If not, ask quickly. Altiora can’t assume an extension.`,
        claim: { kind: d.sourceType === 'official' ? 'official' : 'student', text: d.sourceType === 'official' ? 'The original official date.' : 'You entered this date.' }, either: 'Options shrink with time.', targetIds: d.targets.map((/** @type {any} */ t) => t.id), change: 'Marking the date done.',
        consequence: 3, time: 3, tasks: [{ key: `missed:${d.id}`, type: 'missed-date', text: 'Ask what’s still possible', minutes: 15 }] });
    }

    /* ─── Things to look at again ─── */
    for (const i of items.filter(x => x.done && x.followUp && x.followUp <= today)) {
      const key = `again:${i.key}:${i.followUp}`;
      add({ key, area: i.area ?? 'academics', title: i.type === 'meeting' ? `Go back to ${i.data?.topic || 'the topic you agreed'}` : `Look again: ${i.text}`,
        why: `You set ${niceDate(i.followUp)} to come back to this.`, claim: { kind: 'student', text: 'Your own follow-up date.' }, either: 'Coming back is what shows whether it worked.', targetIds: i.targetIds ?? [],
        change: 'What you find this time.', consequence: 2, time: 3,
        tasks: [{ key, type: i.type === 'meeting' ? 'log-grade' : i.type, text: i.type === 'meeting' ? `Check ${i.data?.topic || 'your topic'} with a new mark` : `Look again: ${i.text.charAt(0).toLowerCase()}${i.text.slice(1)}`, minutes: 10, requirementIds: i.requirementIds ?? [], params: i.params ?? {} }] });
    }

    /* ─── Order, and the mix ─── */
    const order = AREAS.map(a => a.id);
    all.sort((a, b) => b.score - a.score || order.indexOf(a.area) - order.indexOf(b.area) || (a.key < b.key ? -1 : 1));
    /** @type {Candidate[]} */ const now = [];
    const inExams = !!exams && exams.from <= today;
    const max = inExams ? 1 : RULES.max;   // during exams, one thing at most
    for (const c of all) {
      if (now.length === max) break;
      const same = now.find(x => x.area === c.area);
      const other = all.find(x => !now.includes(x) && !now.some(n => n.area === x.area));
      if (same && other && c.score - other.score < RULES.dominates) continue;
      now.push(c);
    }
    for (const c of all) if (now.length < max && !now.includes(c) && !now.some(n => n.area === c.area)) now.push(c);
    now.sort((a, b) => all.indexOf(a) - all.indexOf(b));
    const rest = all.filter(c => !now.includes(c));
    const waits = rest.map(c => ({ key: c.key, title: c.title, why: waitWhy(c) }));
    const wanted = [...now, ...rest].slice(0, RULES.planned).flatMap(c => c.tasks.map(t => ({ ...t, origin: 'altiora', status: 'open', priorityKey: c.key, priorityTitle: c.title })));
    return { now, waits, all, wanted: dedupe(wanted), areas: areas(), summary: summary(), exams, quiet: !all.length };

    /** @param {Candidate} c */
    function waitWhy(c) {
      if (exams && (exams.from <= today || ['tests', 'projects'].includes(c.area))) return 'After your exams.';
      if (c.area === 'tests' && years !== 0) return `Nothing to book yet for ${forYear}.`;
      if (c.area === 'applications' && years === 1) return 'You apply next year.';
      return now.some(n => n.area === c.area) ? 'One thing at a time in this area.' : 'Useful, but the others help more this week.';
    }
    /** @param {boolean} sure @param {any[]} list */
    function claimOf(sure, list) {
      if (!sure) return { kind: 'partly', text: 'Partly checked. Confirm it on the official page.' };
      if (earlier) return { kind: 'earlier', text: `Checked for ${cycleEntryYear} entry, not ${entryYear}.` };
      return { kind: 'official', text: `Checked on the official page${list.length > 1 ? 's' : ''}.` };
    }

    // One or two sentences on where the student stands. Never a verdict on eligibility.
    function summary() {
      const g = predictedText(profile);
      const parts = [];
      const urgentDate = upcoming.find((/** @type {any} */ d) => Time.daysBetween(today, d.date) <= Time.RULES.soonDays);
      if (urgentDate) parts.push(`${urgentDate.title} is ${inDays(Time.daysBetween(today, urgentDate.date))}.`);
      if (needSubjects.length && subjects.length) parts.push(`${needSubjects[0].name} may need a subject you haven’t entered, so check that first.`);
      else if (short.length) parts.push(`${targets.length === 1 ? 'Your course' : short.length === targets.length ? 'Your courses' : short.length === 1 ? 'One of your courses' : `${short.length} of your courses`} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}.`);
      else if (targets.length && targets.some(t => t.grade === 'meets')) parts.push('Your grades meet what Altiora can compare so far. That isn’t the same as an offer.');
      else if (targets.length) parts.push('Altiora can’t compare your grades with your courses yet.');
      else parts.push(years === 0 ? 'You’re applying this year and haven’t saved a course yet.' : subjects.length ? 'You have time to explore before choosing courses.' : 'You’re at the start, and nothing needs deciding today.');
      if (exams) parts.push(`Your exams ${exams.from <= today ? 'are on now' : `start ${inDays(Time.daysBetween(today, exams.from))}`}, so this week is kept light.`);
      else if (targets.length && (earlier || open.some(t => t.open.length)) && !urgentDate) parts.push(`Some details still need checking for ${forYear}.`);
      return parts.join(' ');
    }

    function areas() {
      const of = (/** @type {string} */ a) => all.find(c => c.area === a) ?? null;
      const doneIn = (/** @type {string} */ a) => items.filter(i => i.area === a && i.done).length;
      const trends = uniq(log.map(e => e.subject)).map(x => trendOf(s, x)).filter(Boolean);
      const up = trends.filter(t => /** @type {any} */ (t).steps > 0);
      /** @type {Record<string, {strength: string, concern: string, missing: string}>} */
      const text = {
        academics: { strength: up.length ? joinAnd(up.map((/** @type {any} */ t) => `${t.subject} moved from ${t.from} to ${t.to}`)) : targets.length && !short.length && targets.some(t => t.grade === 'meets') ? 'Your grades meet what can be compared.' : '', concern: short.length ? `${short.length} saved course${short.length === 1 ? '' : 's'} above your grades.` : '', missing: !subjects.length ? 'Your subjects.' : !profile.predictedGrades && !log.length ? 'Any grades.' : '' },
        tests: { strength: plans.some((/** @type {any} */ p) => p.status === 'taken') ? 'A test is behind you.' : '', concern: '', missing: tests.size && earlier ? `Whether ${forYear} needs ${joinAnd([...tests.keys()])}.` : '' },
        exploration: { strength: fields.length ? `You’re considering ${fields.length} field${fields.length === 1 ? '' : 's'}.` : '', concern: '', missing: fields.length || targets.length ? '' : 'A field to try.' },
        projects: { strength: profile.stories > 0 ? `${profile.stories} saved in your story bank.` : '', concern: '', missing: profile.stories > 0 || project ? '' : 'Anything you’ve done or made.' },
        universities: { strength: targets.length > 1 ? `${targets.length} courses saved.` : '', concern: ambitious && targets.length ? 'No saved course is clearly within your grades.' : '', missing: open.length ? `Details for ${open.length} course${open.length === 1 ? '' : 's'}.` : !targets.length ? 'A course to compare.' : '' },
        applications: { strength: '', concern: missed.length ? 'A date has passed.' : '', missing: years === 0 && !school ? 'Your school’s own date.' : '' },
      };
      return AREAS.map(a => ({ ...a, ...text[a.id], next: of(a.id)?.tasks.find(t => !closed(t.key))?.text ?? '', done: doneIn(a.id) }));
    }
  }

  const FIX_TEXT = /** @type {Record<string, string>} */ ({ 'fix-concepts': 'explain the idea in your own words', 'fix-application': 'practise spotting which idea a question needs', 'fix-timing': 'practise one section against a clock', 'fix-technique': 'rewrite one answer using the mark scheme' });
  /** @param {any} s @param {string} subject */
  const trendOf = (s, subject) => { for (const kind of ['assessment', 'working']) { const t = Progress.trend({ entries: s.profile.gradeLog ?? [], subject, kind, scale: s.scale }); if (t) return t; } return null; };
  /** @param {any} t @param {any} c */
  const link = (t, c) => ({ targetId: t.id, targetName: t.name, requirementId: c.requirementId, label: c.label, required: c.required, yours: c.yours, sourceUrl: c.sourceUrl, sourceLabel: c.sourceLabel, lastChecked: c.lastChecked, sure: (t.result?.checks ?? []).some((/** @type {any} */ x) => x.key === c.key) });
  /** "BBB", "34 points", or nothing. @param {any} p */
  function predictedText(p) {
    const g = p.predictedGrades;
    if (g == null || g === '') return '';
    if (typeof g !== 'object') return p.qualificationSystem === 'IB' ? `${g} points` : String(g);
    const list = (p.subjects ?? []).map((/** @type {string} */ x) => g[x]).filter(Boolean);
    return list.length ? (list.every((/** @type {string} */ x) => /^(A\*|[A-E])$/.test(x)) ? list.join('') : list.join(', ')) : '';
  }
  /** @param {string} iso */
  const niceDate = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** @param {number} n */
  const inDays = n => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
  /** @param {TaskPlan[]} l */
  const dedupe = l => { const seen = new Set(); return l.filter(t => !seen.has(t.key) && seen.add(t.key)); };

  /**
   * Courses in the same field whose grades the student meets, from the dataset.
   * Checked records first, then partly checked ones (marked). Same country
   * first. With none, `limit` says so and what to look for instead.
   * @param {{target: any, courses: any[], max?: number}} p  courses: [{id, name, university, country, field, result}]
   */
  function alternatives({ target, courses, max = 3 }) {
    const words = (/** @type {string} */ n) => new Set(n.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3));
    const mine = words(target.courseName ?? target.name);
    const list = courses.filter(c => c.id !== target.id && c.university !== target.university).map(c => ({ ...c, read: readTarget(c) }))
      .filter(c => ['meets', 'close'].includes(c.read.grade) && !c.read.subject.length)
      .map(c => ({ id: c.id, name: c.name, university: c.university, country: c.country, sure: c.read.sure, required: c.read.offer.required, yours: c.read.offer.yours, sourceUrl: c.read.offer.sourceUrl, lastChecked: c.read.offer.lastChecked,
        near: [...words(c.courseName ?? c.name)].filter(w => mine.has(w)).length, home: c.country === target.country }))
      .sort((a, b) => Number(b.home) - Number(a.home) || Number(b.sure) - Number(a.sure) || b.near - a.near || a.id.localeCompare(b.id));
    return { list: list.slice(0, max), limit: list.length ? null : 'Altiora has no course in this field that it can compare with your grades yet. Look on official sites for the same subject with a foundation year, a different university, or a related degree.' };
  }

  /**
   * What a change would do to saved courses. Nothing is saved.
   * @param {{before: any[], after: any[]}} p  the same courses, compared before and after
   */
  function whatIf({ before, after }) {
    const was = before.map(readTarget);
    return after.map(readTarget).map((t, i) => ({ id: t.id, name: t.name, before: { grade: was[i].grade, missing: was[i].subject.map((/** @type {any} */ c) => c.gap.name) }, after: { grade: t.grade, missing: t.subject.map((/** @type {any} */ c) => c.gap.name) },
      sure: t.sure, changed: was[i].grade !== t.grade || was[i].subject.length !== t.subject.length }));
  }

  const api = { AREAS, REASONS, RULES, GUIDES, advise, alternatives, whatIf, readTarget, niceDate, inDays, joinAnd };
  if (node) module.exports = api;
  else root.AltioraCounsel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
