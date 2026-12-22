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
 *   2 × time          1–5  how soon it has to happen to be worth doing
 *     + goals         0–2  one for each saved course it serves
 *     + unlocks       0–1  something else waits for it
 *     + quick         0–1  20 minutes or less to start
 *     + reason        0–2  it answers what the student came for
 *     − waited        0–8  suggested and never opened: 2 for every eight weeks, unless its time is now.
 *                          2 more when the student has answered “still waiting” more than once
 *
 * Then the top three are chosen, one per area, unless a second in the same
 * area scores RULES.dominates more. Fewer than three is fine. The points only
 * order the list. They are not a grade, a chance or a measure of anyone.
 *
 * Time is an input, not a trigger for repeats (lifecycle.js). A finished step
 * comes back only for a reason: a new term, a new mark, a decision to keep
 * going, a date the student set, or another entry year. Each of these gives
 * the step a new key, so what was finished stays finished.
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
  /** @type {typeof import('./lifecycle.js')} */
  const Life = node ? require('./lifecycle.js') : root.AltioraLifecycle;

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
  const RULES = { max: 3, dominates: 3, planned: 6, examSoonDays: 21, followUpDays: 14, waitedDays: 56, spacingDays: 28 };

  /**
   * @typedef {{key: string, area: string, type: string, text: string, minutes: number, after?: string, week?: number, date?: string,
   *   anchorId?: string | null, anchorDate?: string | null, targetIds: string[], requirementIds: string[], params?: Record<string, string>}} TaskPlan
   * @typedef {{key: string, area: string, title: string, why: string, claim: {kind: string, text: string}, either: string, goals: string[], targetIds: string[],
   *   change: string, tasks: TaskPlan[], points: any, score: number, links: any[], stream: string, objective: string, milestone: any}} Candidate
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
    'term-review': { steps: ['Look at your marks from last term.', 'Add any that aren’t in My progress.', 'Say how it went. That decides what comes next.'], evidence: 'One honest answer.', smaller: 'Only answer the question below.' },
    'decide': { steps: ['Put your new mark beside the one before.', 'Look at what changed, and what didn’t.', 'Choose what to do next.'], evidence: 'Keep going, change or stop.', smaller: 'Look only at the topic you practised.' },
    'field-review': { steps: ['Think about what you’ve tried so far.', 'Say what you’d miss if you stopped.', 'Choose whether to keep going.'], evidence: 'A decision for now. You can change it next term.', smaller: 'Say it out loud to someone.' },
    'visit': { steps: ['Look on a university’s official site for its next open day or online talk.', 'Go to one, or watch a recording.', 'Write one thing you didn’t know before.'], evidence: 'One thing you learned about studying there.', smaller: 'Watch ten minutes of one recorded talk.' },
    'settle-list': { steps: ['Check each course still suits you.', 'Make sure at least one is within your grades.', 'Remove any you wouldn’t accept a place on.'], evidence: 'A list you’d be content to send.', smaller: 'Remove the one you like least, or say why it stays.' },
    'test-late': { steps: ['Read what the test’s official page says about late registration.', 'Ask the university whether another sitting would count.', 'If not, look at courses that don’t need it.'], evidence: 'What they told you.', smaller: 'Find the test’s contact page.' },
    'notes': { steps: ['List five things you’ve done or read for your subject.', 'For each, write what you thought, not what you did.', 'Mark the two you could talk about longest.'], evidence: 'Rough notes you could start a draft from.', smaller: 'List them. Stop there.' },
    'predicted': { steps: ['Ask your school when predicted grades are set.', 'Ask what evidence they use.', 'Add them in Your profile when you know them.'], evidence: 'Your predicted grades, or the date you’ll get them.', smaller: 'Find out who decides them.' },
    'final-check': { steps: ['Open the official page for each course on your list.', 'Check grades, subjects, tests and the closing date for your entry year.', 'Note anything that changed since you last looked.'], evidence: 'Every course looked at once for your entry year.', smaller: 'Check your first choice only.' },
    'submit': { steps: ['Check the form is complete and your reference is in.', 'Read it once more, slowly.', 'Send it, and keep the confirmation.'], evidence: 'A confirmation that it was received.', smaller: 'Open the form and list what’s still missing.' },
    'interview-check': { steps: ['Open the course’s official page.', 'Find how it interviews, and when.', 'Note anything you’d need to prepare.'], evidence: 'What kind of interview it is.', smaller: 'Read only the interview section.' },
    'interview-practise': { steps: ['Choose one question in Interview practice.', 'Answer it aloud for two minutes.', 'Ask someone what they’d want explained again.'], evidence: 'The part you’d explain differently.', smaller: 'Answer one question alone.' },
    'offer-conditions': { steps: ['Read the offer itself, not a summary.', 'Write down every grade, subject and test it asks for.', 'Write down the date you must reply by, and add it in My plan.'], evidence: 'The conditions and the reply date.', smaller: 'Find the reply date.' },
    'compare-offers': { steps: ['Put the offers side by side.', 'Compare the course, the cost, the place and the grades each needs.', 'Talk it through with someone who knows you.'], evidence: 'Which you’d choose today, and why.', smaller: 'Write one reason for each.' },
    'next-route': { steps: ['Ask your school what’s still open this year.', 'Look at official pages for courses that still take applications.', 'Compare that with applying again next year.'], evidence: 'The route you’ll take, for now.', smaller: 'Tell one adult at school where things stand.' },
    'exam-plan': { steps: ['List your papers and their dates.', 'Give the weakest topics the first weeks.', 'Leave the last week for past papers.'], evidence: 'A week-by-week plan you’d keep to.', smaller: 'List only your papers.' },
    'results-check': { steps: ['Find out when and how you’ll get your results.', 'Note who to call if they’re different from what you expected.', 'Keep your offer details to hand.'], evidence: 'The date, and one contact.', smaller: 'Write the date down.' },
    'enrol': { steps: ['Read what your university has sent you about starting.', 'List what it asks for on housing, money and documents.', 'Do the one with the earliest date.'], evidence: 'A list with dates.', smaller: 'Find the welcome email.' },
  };
  // Which piece of work a kind of advice belongs to (lifecycle.js STREAMS).
  const STREAM = /** @type {Record<string, string>} */ ({ academics: 'academics', tests: 'tests', exploration: 'exploration', projects: 'exploration', universities: 'research', applications: 'preparation' });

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
   * @param {number} [s.startMonth]            first month of the school year
   * @param {any} [s.earlier]                  { entryYear, records }: official dates of another entry year
   * @param {any} [s.journey]                  what happened to applications, and answers given
   * @param {string[]} [s.interviews]          ids of saved courses that hold interviews
   */
  function advise(s) {
    const { today, years, entryYear, cycleEntryYear, profile, items = [], availability = {}, testInfo = {} } = s;
    const targets = s.targets.map(readTarget);
    const reason = REASONS.find(r => r.id === s.reason) ?? null;
    const byKey = new Map(items.map(i => [i.key, i]));
    const closed = (/** @type {string} */ k) => { const i = byKey.get(k); return !!i && (i.done || ['dismissed', 'paused', 'missed'].includes(i.status)); };
    // Waiting for someone, or for a page to be published: it comes back on its day.
    const parked = (/** @type {string} */ k) => { const i = byKey.get(k); return !!i && !i.done && i.status === 'open' && !!i.outcome && i.dueDate > today; };
    const E = entryYear, y = E == null ? 'any' : String(E);
    const plans = profile.testPlans ?? [], attempts = profile.attempts ?? [];
    /** @type {Map<string, Array<{t: any, c: any}>>} */ const tests = new Map();
    for (const t of targets) for (const c of t.tests) { const id = c.key.split('#test:')[1]; tests.set(id, [...(tests.get(id) ?? []), { t, c }]); }
    const testIds = uniq([...tests.keys(), ...plans.map((/** @type {any} */ p) => p.test), ...attempts.map((/** @type {any} */ a) => a.test)]);
    // Confirmed for this entry year: by a checked record, or by what the student found on the page.
    const needOf = (/** @type {string} */ id) => { const own = Life.testNeed(items, id, E), uses = tests.get(id) ?? []; return own || (uses.length && E != null && E === cycleEntryYear && uses.every(u => u.c.sure) ? 'required' : ''); };
    const life = Life.build({ today, startMonth: s.startMonth ?? 9, years, entryYear, profile, targets, items, deadlines: s.deadlines, earlier: s.earlier, testInfo,
      tests: testIds.filter(id => tests.has(id) || plans.some((/** @type {any} */ p) => p.test === id && p.status !== 'considering')), asked: [...tests.keys()], required: testIds.filter(id => needOf(id) === 'required'), interviews: s.interviews ?? [], journey: s.journey });
    const { sent, unsent, offers, accepted } = life.facts, m = life.months, term = life.term, answers = s.journey?.answers ?? {};
    // Between two points before starting, counted in months. Without an entry year, the years until applying decide.
    const within = (/** @type {number} */ from, /** @type {number} */ to) => m != null && m <= from && m > to;
    const upTo = (/** @type {number} */ n) => (m == null ? years == null || years * 12 + 12 <= n : m <= n);
    const finals = life.milestones.find(x => x.id === 'exams'), sitting = !!finals && finals.from <= today;   // the final exams have started
    const studying = (m == null || m > 2.2) && !sitting, applying = m == null || (m > 6.5 && (unsent.length > 0 || !targets.length));
    // The end of the month a window closes in: a step left open after it is marked as passed.
    const until = (/** @type {number} */ months) => (E == null ? '' : new Date(Date.UTC(E, 8 - Math.floor(months), 0)).toISOString().slice(0, 10));
    const since = (/** @type {any[]} */ l) => l.map(i => i.doneOn || i.dueDate).sort().pop() ?? '';
    const earlier = entryYear != null && cycleEntryYear != null && entryYear !== cycleEntryYear;
    const forYear = entryYear ? `${entryYear} entry` : 'your entry year';
    const subjects = profile.subjects ?? [];
    const names = (/** @type {any[]} */ l) => joinAnd(l.map(t => t.name));
    const exams = (availability.blocks ?? []).filter((/** @type {any} */ b) => b.kind === 'exams' && b.to >= today && Time.daysBetween(today, b.from) <= RULES.examSoonDays).sort((/** @type {any} */ a, /** @type {any} */ b) => a.from.localeCompare(b.from))[0] ?? null;
    const afterExams = exams ? Math.max(1, Math.ceil(Time.daysBetween(today, exams.to) / 7)) : 0;
    /** @type {Candidate[]} */ const all = [];

    /** @param {any} c */
    const add = ({ consequence, time, unlocks = 0, targetIds = [], links = [], tasks, stream = '', ...c }) => {
      const list = tasks.map((/** @type {any} */ t) => ({ targetIds, requirementIds: links.map((/** @type {any} */ l) => l.requirementId).filter(Boolean), area: c.area, ...t }));
      const next = list.find((/** @type {any} */ t) => !closed(t.key));
      if (!next || parked(next.key)) return;
      const have = byKey.get(next.key), left = have && !have.started && !have.done && !have.anchorId && time < 3 ? Math.min(3, Math.floor(Time.daysBetween(have.addedOn, today) / RULES.waitedDays)) : 0;
      // The same open answer more than once: say so, and let something else lead.
      const asked = have?.outcome && !have.done ? Number(have.data?.asked) || 0 : 0;
      const of = life.streams.find(x => x.id === (stream || STREAM[c.area])) ?? null;
      const points = { consequence, time, goals: Math.min(2, targetIds.length), unlocks, quick: next.minutes <= 20 ? 1 : 0,
        reason: reason?.areas.includes(c.area) && (!reason.prefers || c.key.startsWith(reason.prefers)) ? 2 : 0, waited: 2 * left + (asked > 1 ? 2 : 0) };
      all.push({ ...c, ...(asked > 1 ? { why: `This has been open since ${niceDate(have.data.since || have.addedOn)}. ${have.outcome === 'waiting' ? 'Ask once more, or ask someone else who could answer.' : 'Look once more. If it still isn’t clear, email the university and ask.'}` } : {}), goals: targets.filter(t => targetIds.includes(t.id)).map(t => t.name), targetIds, links, tasks: list, points,
        stream: of?.id ?? '', objective: of?.objective ?? '', milestone: of?.next ?? life.ahead[0] ?? null,
        score: 3 * consequence + 2 * time + points.goals + points.unlocks + points.quick + points.reason - points.waited });
    };

    /* ─── Academics ─── */
    const short = targets.filter(t => t.grade === 'short' || t.grade === 'close');
    /** @type {any[]} */ const log = Progress.byDate(profile.gradeLog ?? []);
    const lastLog = log.filter(e => ['assessment', 'working'].includes(e.kind)).pop();
    const met = items.filter(i => i.type === 'meeting' && i.done).pop();
    const topic = met?.data?.topic || lastLog?.topic || '';
    const gapSubjects = uniq(short.flatMap(t => (t.offer?.gap?.subjects ?? []).map((/** @type {any} */ x) => x.subject)));
    const focus = gapSubjects.length ? gapSubjects : subjects;
    // How last term went, once a term, for a student who was here before it began.
    const termKey = `term:${term.id}`, termAnswer = byKey.get(termKey)?.done ? byKey.get(termKey).outcome : '';
    const lastDecide = items.filter(i => i.type === 'decide' && i.done).sort((a, b) => (a.doneOn || '').localeCompare(b.doneOn || '')).pop();
    // One teacher review at a time. A new one starts only when a term went no better, or the student chose to change topic.
    const reviewDone = closed('review:agenda') && closed('review:meeting') && closed('review:practice');
    const newRound = reviewDone && (['worse', 'same', 'unsure'].includes(termAnswer) ? `@${term.id}` : lastDecide?.outcome === 'change' && !closed(`review@${lastDecide.id}:meeting`) ? `@${lastDecide.id}` : '');
    const rv = `review${newRound || ''}`;
    const inReview = byKey.has(`${rv}:agenda`) && !closed(`${rv}:log`), long = term.isBreak && Time.daysBetween(today, term.to) > 14;
    if (!studying) { /* final exams have started or finished: they come first, and nothing here changes a grade now */ }
    else if (long && !closed(`${rv}:meeting`)) { /* school is out: a teacher meeting waits for the new term */ }
    else if (short.length || newRound || (profile.predictedGrades && subjects.length && reason?.id === 'improve')) {
      const sure = short.length > 0 && short.every(t => t.sure);
      const g = predictedText(profile);
      add({ key: rv, area: 'academics', title: newRound ? 'Agree a new topic with a teacher' : 'Agree with a teacher what to improve first',
        why: newRound ? (termAnswer && newRound === `@${term.id}` ? `You said last term went ${{ worse: 'worse', same: 'about the same', unsure: 'in a way you’re not sure about' }[/** @type {'same'} */ (termAnswer)]}. A short talk now changes this term, not only the next one.` : 'You chose to change topic. A teacher can say which one is worth your time now.') : short.length ? `${names(short)} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}. A teacher who marks your work can say which topic would move you most.` : 'A teacher who marks your work can say which topic would move you most.',
        claim: !short.length ? { kind: 'student', text: 'From the grades you entered.' } : sure && !earlier ? { kind: 'official', text: 'Set against requirements checked for your entry year.' }
          : { kind: sure ? 'earlier' : 'partly', text: sure ? `The requirements are from ${cycleEntryYear} entry.` : 'Some of the grade details still need checking.' },
        either: 'It helps whichever courses you choose.', targetIds: short.map(t => t.id), links: short.map(t => t.offer && link(t, t.offer)).filter(Boolean),
        change: 'A new mark, or a teacher telling you the prediction has moved.',
        consequence: 3, time: years === 0 ? 3 : 2, unlocks: 1,
        tasks: [
          { key: `${rv}:agenda`, type: 'agenda', text: 'Prepare my teacher meeting', minutes: 15, params: { subjects: focus.join(', ') } },
          { key: `${rv}:meeting`, type: 'meeting', text: 'Meet your teacher and agree one topic', minutes: 20, after: `${rv}:agenda`, params: { subjects: focus.join(', ') } },
          { key: `${rv}:practice`, type: 'practice', text: topic && !newRound ? `Practise ${topic} with four questions` : 'Practise the topic you agreed with four questions', minutes: 45, after: `${rv}:meeting` },
          { key: `${rv}:log`, type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: `${rv}:practice`, week: 4 },
        ] });
    } else if (subjects.length && !profile.predictedGrades && !log.length) {
      // Finished, but nothing was added: worth asking again in a new term once there are courses to compare with.
      const first = byKey.get('marks:log'), marksKey = first?.done && targets.length && (first.doneOn || '') < term.from ? `marks:log@${term.id}` : 'marks:log';
      add({ key: 'marks', area: 'academics', title: 'Write down where you are now', why: 'You haven’t added any grades. Two recent marks are enough to make this advice about you.',
        claim: { kind: 'student', text: 'You haven’t entered grades. That’s fine.' }, either: 'It gives you something to compare your next mark with.',
        change: 'Adding a grade.', consequence: 2, time: 2, unlocks: 1,
        tasks: [{ key: marksKey, type: 'log-grade', text: 'Add your last two marks', minutes: 10 }, { key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25, after: marksKey }] });
    } else if (subjects.length) {
      add({ key: 'pattern', area: 'academics', title: 'Find the pattern in your lost marks', why: targets.length ? 'Your grades meet what Altiora can compare so far. Keeping them there is still the most useful work.' : 'Most lost marks come from one or two habits. Finding yours makes revision shorter.',
        claim: { kind: 'student', text: 'From the grades you entered.' }, either: 'It helps in every subject.', targetIds: targets.filter(t => t.grade === 'meets').map(t => t.id),
        change: 'A lower mark, or a course with higher requirements.', consequence: 2, time: 1,
        tasks: [{ key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25 }, { key: 'pattern:log', type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: 'pattern:find', week: 4 }] });
    }
    // New evidence is in: decide what it means before doing more of the same.
    const judged = new Set(items.filter(i => i.type === 'decide').map(i => i.key));
    const evidence = items.filter(i => i.type === 'log-grade' && i.done && !/^(marks|pattern):/.test(i.key) && Time.daysBetween(i.doneOn || i.dueDate, today) <= 60).sort((a, b) => (a.doneOn || '').localeCompare(b.doneOn || '')).pop();
    const waitingDecision = evidence && (!judged.has(`decide:${evidence.key}`) || !closed(`decide:${evidence.key}`));
    if (studying && waitingDecision) {
      const about = /^Add your next (.+) mark$/.exec(evidence.text)?.[1] ?? lastLog?.subject ?? '', t = about ? trendOf(s, about) : null;
      add({ key: `decide:${evidence.key}`, area: 'academics', title: `Decide what your new ${about ? `${about} ` : ''}mark means`,
        why: t ? `${about} went from ${t.from} to ${t.to}. ${t.steps > 0 ? 'Keep going, or is it good enough to move on?' : 'If the practice isn’t working, change it.'}` : 'You practised, and you have a new mark. Choose whether to keep going, change topic or stop.',
        claim: { kind: 'student', text: 'From the marks you logged.' }, either: 'It stops you repeating work that has already paid off, or that isn’t working.', targetIds: short.map(x => x.id), change: 'Your next mark.', consequence: 2, time: 3, unlocks: 1,
        tasks: [{ key: `decide:${evidence.key}`, type: 'decide', text: 'Decide whether to keep going, change or stop', minutes: 5 }] });
    }
    if (studying && lastDecide?.outcome === 'continue' && !inReview) {
      const k = `keep:${lastDecide.id}`, on = lastLog?.topic || met?.data?.topic || '';
      add({ key: k, area: 'academics', title: `Keep working on ${on || lastLog?.subject || 'the same topic'}`, why: 'You decided to keep going. A second round works best on the questions you still get wrong.', claim: { kind: 'student', text: 'From your own decision.' }, either: 'It’s the topic you know needs it.', targetIds: short.map(x => x.id),
        change: 'Your next mark.', consequence: 2, time: 2, tasks: [{ key: `${k}:do`, type: 'practice', text: `Practise ${on || 'the same topic'} again, starting with what you got wrong`, minutes: 40 }, { key: `${k}:log`, type: 'log-grade', text: lastLog?.subject ? `Add your next ${lastLog.subject} mark` : 'Add your next mark and compare it', minutes: 10, after: `${k}:do`, week: 3 }] });
    }
    // Keyed to the term, so it asks once a term and never repeats an answer.
    if (studying && subjects.length && !term.isBreak && Time.daysBetween(term.from, today) <= 60 && items.some(i => i.addedOn < term.from) && !items.some(i => ['agenda', 'meeting'].includes(i.type) && Time.isOpen(i) && i.started)) {
      const prev = items.filter(i => i.type === 'term-review' && i.done && i.key !== termKey).sort((a, b) => a.key.localeCompare(b.key)).pop();
      add({ key: termKey, area: 'academics', title: 'Look back at last term', why: `The ${term.label} has started.${prev?.outcome ? ` Last time you said it went ${{ better: 'better', same: 'about the same', worse: 'worse', unsure: 'in a way you weren’t sure about' }[/** @type {'same'} */ (prev.outcome)] ?? 'fine'}.` : ''} Five minutes now decides what’s worth changing this term.`,
        claim: { kind: 'student', text: 'Only you and your teachers know how it went.' }, either: 'If it went well, you’ll know what to keep.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Your answer.', consequence: 2, time: Time.daysBetween(term.from, today) <= 42 ? 3 : 2, unlocks: 1,
        tasks: [{ key: termKey, type: 'term-review', text: 'Look back at last term', minutes: 10, params: { until: Time.addDays(term.from, 60) } }] });
    }
    if (studying && lastLog?.difficulty) {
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
    if (needSubjects.length && subjects.length && applying) {
      const miss = uniq(needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => c.gap.higherLevel ? `${c.gap.name} at Higher Level` : c.gap.name)));
      const sure = needSubjects.every(t => t.subjectSure);
      add({ key: `subjects-missing:${needSubjects.map(t => t.id).sort().join(',')}`, area: 'academics', title: `Check whether you need ${joinAnd(miss)}`,
        why: `${names(needSubjects)} ${needSubjects.length === 1 ? 'lists' : 'list'} ${joinAnd(miss)}, and you haven’t entered ${miss.length === 1 ? 'it' : 'them'}. ${(years ?? 1) >= 1 ? 'Subjects are easier to change early.' : 'Better grades wouldn’t fix this, so check it first.'}`,
        claim: claimOf(sure, needSubjects), either: 'A clear answer decides whether to keep this course on your list.', targetIds: needSubjects.map(t => t.id), links: needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => link(t, c))),
        change: 'The official page saying something different, or a change of subjects.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: `subjects-missing:${needSubjects.map(t => t.id).sort().join(',')}`, type: 'subject-check', text: `Check the ${joinAnd(miss)} requirement`, minutes: 15 }] });
    }
    const choosingWindow = within(30, 22) && answers.subjects?.value !== 'settled' && subjects.length > 0 && items.some(i => i.addedOn < term.from);
    if ((!subjects.length && years !== 0) || (reason?.id === 'subjects' && (years ?? 2) >= 1 && answers.subjects?.value !== 'settled') || choosingWindow) {
      add({ key: 'subjects', stream: 'subjects', area: 'academics', title: 'Compare two subject combinations', why: 'What you take decides which courses stay open. Seeing two real combinations side by side makes the trade-off clear.',
        claim: { kind: 'altiora', text: 'Your school decides what you can take.' }, either: 'You’ll know what each choice closes before you make it.', change: 'Settling your subjects.',
        // Undecided students try something first: a combination needs a direction.
        consequence: reason?.id === 'undecided' ? 2 : 3, time: reason?.id === 'subjects' ? 3 : reason?.id === 'undecided' ? 1 : 2, unlocks: 1,
        tasks: [{ key: 'subjects:compare', type: 'subjects', text: 'Compare two subject combinations', minutes: 20 }] });
    }

    /* ─── Tests ─── */
    for (const id of testIds) {
      const uses = tests.get(id) ?? [];
      const plan = plans.find((/** @type {any} */ p) => p.test === id);
      const need = needOf(id);
      if (plan?.status === 'taken' || need === 'not-required') continue;
      const ids = uniq(uses.map(u => u.t.id)), links = uses.map(u => link(u.t, u.c));
      const sum = Progress.testSummary(attempts, id);
      const wait = exams ? { week: afterExams } : {};
      if (!uses.length && ['SAT', 'ACT'].includes(id) && targets.length && !targets.some(t => ['US', 'USA'].includes(t.country))) {
        add({ key: `test-reason:${id}`, area: 'tests', title: `Decide whether you still need the ${id}`, why: `No course you’ve saved is in the USA. Your ${id} ${sum ? 'scores stay' : 'plan stays'} saved either way.`,
          claim: { kind: 'student', text: 'From your saved courses. You may have another reason.' }, either: 'It could free time for something else.', change: 'Saving a US course.', consequence: 2, time: 2,
          tasks: [{ key: `test-reason:${id}`, type: 'test-reason', text: `Decide whether to keep the ${id}`, minutes: 10, params: { test: id } }] });
        continue;
      }
      const T = Life.testTiming({ test: id, info: testInfo[id], entryYear: E, deadlines: s.deadlines, today });
      if (T?.afterOffers && E != null && !offers.length && need !== 'required') continue;   // only some offers ask for it, so it waits for one
      if (sum && !(T && T.sitEnd < today)) {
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
      const booked = plan?.status === 'registered', wanted = need === 'required' || booked || plan?.status === 'planned';
      const missedIt = answers[`registered:${id}:${E}`]?.value === 'no' || answers[`sat:${id}:${E}`]?.value === 'no' || items.some(i => i.type === 'test-book' && i.params?.test === id && i.params?.year === y && i.outcome === 'missed');
      const dropped = [`registered:${id}:${E}`, `sat:${id}:${E}`].some(k => answers[k]?.value === 'drop');
      const p = { test: id, year: y };
      if (dropped) continue;
      if (missedIt) {
        const lateKey = `test-late:${id}@${y}`, over = byKey.get(lateKey)?.done && byKey.get(lateKey).outcome === 'closed';
        if (over) add({ key: `without:${id}@${y}`, area: 'universities', stream: 'shortlist', title: `Look for a course that doesn’t need the ${id}`, why: `It’s too late for the ${id} this year. Other courses in your subject may not ask for it.`, claim: { kind: 'student', text: 'From what you found out.' }, either: 'It keeps this year open.', targetIds: ids, change: 'Saving another course.', consequence: 3, time: 3,
          tasks: [{ key: `without:${id}@${y}`, type: 'find-course', text: `Find a course that doesn’t ask for the ${id}`, minutes: 20, params: p }] });
        else add({ key: lateKey, area: 'tests', title: `Check what’s still possible for the ${id}`, why: `You said you missed it. Some tests have another sitting, and some courses would still accept one. Altiora doesn’t know, so ask.`, claim: { kind: 'unknown', text: 'Not known. Altiora won’t assume it’s too late.' },
          either: 'A quick answer lets you use the time on courses that are still open.', targetIds: ids, links, change: 'What the test or the university says.', consequence: 3, time: 3, tasks: [{ key: lateKey, type: 'test-late', text: `Ask whether you can still sit the ${id}`, minutes: 15, params: p }] });
      } else if (wanted && T && !booked && T.closes < today) {
        /* registration has closed: lifecycle.js asks what happened first */
      } else if (wanted && T && today >= Time.addDays(T.opens, -30) && today <= T.sitEnd) {
        const closeIn = Time.daysBetween(today, T.closes);
        add({ key: `test:${id}`, area: 'tests', title: booked ? `Get ready for the ${id}` : `Register for the ${id}`, why: booked ? `You’re registered${plan.targetDate ? ` for ${niceDate(plan.targetDate)}` : ''}. Practice with a clock is what helps now.` : `${uses.length ? `${names(uses.map(u => u.t))} ${ids.length === 1 ? 'asks' : 'ask'} for it. ` : ''}${T.closesSure ? `Registration closes on ${niceDate(T.closes)}.` : `Registration usually opens in ${Life.month(T.opens)} and closes by ${Life.month(T.closes)}.`}`,
          claim: T.closesSure ? { kind: 'official', text: 'The closing date is official.' } : sure && !earlier ? { kind: 'typical', text: 'Your courses’ requirement is checked. The months are the usual ones: confirm the date.' } : { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'You can’t apply to a course that requires it without sitting it.', targetIds: ids, links, change: 'Removing the course, or sitting the test.', consequence: 3, time: closeIn <= 21 ? 4 : 3, unlocks: 1,
          tasks: [...(booked ? [] : [{ key: `test-book:${id}@${y}`, type: 'test-book', text: `Check ${id} booking and book a sitting`, minutes: 20, params: { ...p, until: T.closes } }]),
            { key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${id} set`, minutes: 45, params: { test: id } },
            { key: `test-timed:${id}@${y}`, type: 'test-timed', text: `Do one timed ${id} paper`, minutes: 120, after: `test-try:${id}`, params: p }] });
      } else if (wanted && T && within(17, 11)) {
        add({ key: `test-prep:${id}`, area: 'tests', stream: 'test-prep', title: `Find your starting level for the ${id}`, why: `Registration usually opens in ${Life.month(T.opens)}. A short set now tells you how much practice you need before then.`, claim: { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'You can stop if your list changes.', targetIds: ids, links, change: 'Removing the course.', consequence: 2, time: 2,
          tasks: [{ key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${id} set, no clock`, minutes: 45, params: { test: id } }, { key: `test-timed:${id}@${y}`, type: 'test-timed', text: `Do one timed ${id} paper`, minutes: 120, after: `test-try:${id}`, week: 5, params: p }] });
      } else if (upTo(Life.RULES.checkRequirements) && !(T && T.sitEnd < today) && !wanted) {
        const inAYear = years === 1, soon = !!T && today >= Time.addDays(T.opens, -45);
        const ck = checkKey(`test-check:${id}`);
        add({ key: ck, area: 'tests', title: `Check whether ${forYear} needs the ${id}`,
          why: uses.length ? `${names(uses.map(u => u.t))} asked for the ${id} for ${cycleEntryYear} entry. ${earlier ? `Nothing here confirms it for ${entryYear}.` : 'That detail still needs checking.'}` : `You’re planning to sit the ${id}.`,
          claim: uses.length ? claimOf(sure, uses.map(u => u.t)) : { kind: 'student', text: 'From your test plan.' }, either: 'One look can save weeks of preparation you may not need.', targetIds: ids, links,
          change: `The official page confirming the test for ${forYear}.`, consequence: soon ? 3 : 2, time: soon ? 3 : 1,
          tasks: [{ key: ck, type: 'test-check', text: `Check whether ${forYear} needs the ${id}`, minutes: 10, params: p, week: exams ? afterExams : soon ? 0 : 1 },
            ...(inAYear ? [{ key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${id} set, no clock`, minutes: 45, after: ck, week: 6, params: { test: id } }] : [])] });
      }
    }

    /* ─── Exploration and projects ─── */
    const fields = s.fields ?? [];
    const tried = items.filter(i => i.type === 'activity' && i.done);
    const did = tried.map(i => i.params?.activity).filter(Boolean);
    const disliked = (/** @type {string} */ f) => { const l = tried.filter(i => i.params?.field === f && i.outcome); return l.length > 0 && l[l.length - 1].outcome === 'disliked'; };
    // Space things out: a new activity follows the last one after a few weeks, not the same day.
    const rested = !tried.length || Time.daysBetween(since(tried), today) >= RULES.spacingDays;
    const exploring = m == null || m > 9;
    const project = (profile.projects ?? []).find((/** @type {any} */ p) => p.stage !== 'done');
    if (project) {
      const step = /** @type {any} */ ({ try: ['project-feedback', 'Watch someone use your work', 40], feedback: ['project-change', 'Fix one thing they found', 60], change: ['project-reflect', 'Write up what changed', 20] })[project.stage];
      if (step) add({ key: `project:${project.id}`, area: 'projects', title: `Take “${project.title}” one step further`,
        why: { try: 'You’ve made something. Seeing someone else use it will teach you more than starting another.', feedback: 'You know what confused someone. Fixing it is what makes this a real project.', change: 'Write it up while you remember why you changed it.' }[/** @type {'try'} */ (project.stage)],
        claim: { kind: 'student', text: 'From the project you logged.' }, either: 'It’s your own work, whatever you apply for.', change: 'Moving the project to its next step.', consequence: 2, time: 1,
        tasks: [{ key: `project:${project.id}:${project.stage}`, type: step[0], text: `${project.title}: ${step[1].charAt(0).toLowerCase()}${step[1].slice(1)}`, minutes: step[2], params: { project: project.id }, ...(exams ? { week: afterExams } : {}) }] });
    } else if (reason?.id === 'undecided' || (!fields.length && !targets.length)) {
      // A pair already under way stays the pair. After that: fields not tried yet, leaving out what they disliked.
      const under = items.find(i => i.type === 'reflect' && Time.isOpen(i) && i.key.startsWith('reflect:'))?.key.slice(8).split('+') ?? null;
      const where = (/** @type {string} */ id) => Object.keys(Activities.FIELDS).find(f => Activities.FIELDS[f].activities.some(a => a.id === id)) ?? '';
      const pool = under?.every(where) ? under.map(where) : uniq([...Activities.pair(fields), ...Object.keys(Activities.FIELDS)]).filter(f => !disliked(f) && Activities.next(f, did)).slice(0, 2);
      const acts = pool.map((f, i) => ({ f, a: under ? Activities.FIELDS[f].activities.find(a => a.id === under[i]) : Activities.next(f, did) }));
      const liked = tried.filter(i => i.outcome === 'liked').map(i => Activities.FIELDS[i.params.field]?.label).filter(Boolean);
      if (acts.length === 2 && exploring && (under || rested)) add({ key: 'try-two', area: 'exploration', title: tried.length ? 'Try two more subjects and compare them' : 'Try two subjects and compare them', why: liked.length ? `You said you’d do more ${joinAnd(uniq(liked))}. Trying it beside something else shows whether that holds.` : 'Reading about a subject tells you less than half an hour of doing it. Two short activities give you something real to compare.',
        claim: { kind: 'altiora', text: 'They aren’t required by any university.' }, either: 'Finding out you dislike something is just as useful.', change: 'Which one you preferred.', consequence: 2, time: 2, unlocks: 1,
        tasks: [...acts.map(({ f, a }, i) => ({ key: `activity:${a.id}`, type: 'activity', text: `${Activities.FIELDS[f].label}: ${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}`, minutes: a.minutes, params: { activity: a.id, field: f }, ...(i ? { after: `activity:${acts[0].a.id}` } : {}) })),
          { key: `reflect:${acts.map(x => x.a.id).join('+')}`, type: 'reflect', text: 'Decide which one you’d do again', minutes: 10, after: `activity:${acts[1].a.id}` }] });
    } else if (exploring && (!(profile.stories > 0) || years == null || years >= 1)) {
      const active = items.find(i => i.type === 'activity' && Time.isOpen(i));
      const f = active ? active.params?.field : rested ? [...fields, ...targets.map(t => t.field)].find(x => Activities.next(x, did) && !disliked(x)) : '';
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

    // Once a term while there's still time to change: is this still the direction?
    const fieldNames = uniq([...fields, ...targets.map(t => t.field)]).map(f => Activities.FIELDS[f]?.label ?? '').filter(Boolean);
    if (exploring && (m == null || m > 14) && fieldNames.length && tried.length && !term.isBreak && since(tried) < term.from) {
      const k = `field:${term.id}`;
      add({ key: k, area: 'exploration', title: `Is ${joinAnd(fieldNames.slice(0, 2))} still what you want?`, why: 'You’ve tried something since you chose it. Checking once a term is cheaper than finding out after you’ve applied.', claim: { kind: 'student', text: 'Only you can answer this.' }, either: 'Staying and changing are both good answers.', change: 'Trying something else.', consequence: 2, time: 1,
        tasks: [{ key: k, type: 'field-review', text: 'Decide whether to keep going with it', minutes: 10, params: { until: term.to } }] });
    }
    if (exploring && (term.n === 3 || term.isBreak) && items.some(i => i.done && i.addedOn < term.from)) {
      const k = `year-story:${term.year}`;
      add({ key: k, area: 'projects', title: 'Save one thing you did this year', why: 'You’ll need real examples when you apply, and details fade. One line now is enough.', claim: { kind: 'altiora', text: 'No university requires it.' }, either: 'It’s yours whatever you apply for.', change: 'Adding an entry to your story bank.', consequence: 1, time: 2,
        tasks: [{ key: k, type: 'story', text: 'Save one thing you did this year', minutes: 15, params: { until: `${Number(term.year) + 1}-${String((s.startMonth ?? 9) === 1 ? 12 : 9).padStart(2, '0')}-15` } }] });
    }

    /* ─── University choices ─── */
    // A page for that entry year can't exist much earlier than this, so checking waits.
    const open = targets.filter(t => t.open.length || earlier), checkable = upTo(Life.RULES.checkRequirements) && applying;
    if (open.length && checkable) {
      const first = open.slice(0, 3);
      add({ key: 'source', area: 'universities', title: `Check the official page${first.length === 1 ? '' : 's'} for ${forYear}`,
        why: earlier ? `Altiora’s requirements are for ${cycleEntryYear} entry${first.some(t => t.open.length) ? ', and some details aren’t confirmed' : ''}. ${names(first)} could change them for ${entryYear}.`
          : `Some details for ${names(first)} aren’t confirmed yet. Until you check, don’t rule ${first.length === 1 ? 'it' : 'them'} in or out.`,
        claim: { kind: first.some(t => t.open.length) ? 'partly' : 'earlier', text: first.some(t => t.open.length) ? 'Partly checked by Altiora.' : `Checked for ${cycleEntryYear} entry.` }, either: 'The official page is the only one that counts.', targetIds: first.map(t => t.id),
        change: `The page publishing its ${forYear} requirements.`, consequence: 2, time: 2, unlocks: 1,
        tasks: first.map((t, i) => ({ key: checkKey(`source:${t.id}`), params: { year: t.entryYear ? String(t.entryYear) : y }, type: 'source-check', text: `Check ${t.name} for ${t.entryYear ? `${t.entryYear} entry` : forYear}`, minutes: 10, targetIds: [t.id], week: Math.min(i, 2),
          requirementIds: t.open.map((/** @type {any} */ r) => r.requirementId) })) });
    }
    const alts = s.alternatives?.list ?? [];
    const ambitious = targets.length > 0 && targets.every(t => t.grade !== 'meets');
    // One comparison at a time: changing the list isn't a reason to compare again the same week.
    const compared = items.filter(i => i.type === 'compare' && i.done);
    if (applying && targets.length && (targets.length === 1 || ambitious) && !(compared.length && Time.daysBetween(since(compared), today) < RULES.spacingDays)) {
      const t = targets[0];
      add({ key: `compare:${targets.map(x => x.id).sort().join(',')}`, stream: 'shortlist', area: 'universities', title: 'Compare a course with different grades',
        why: `${targets.length === 1 ? 'You’ve saved one course.' : `${targets.length === 2 ? 'Both' : `All ${targets.length}`} of your courses look ambitious or aren’t clear yet.`} Keep ${targets.length === 1 ? 'it' : 'them'}, and look at one you’d also be glad to do.${alts.length ? '' : ` ${s.alternatives?.limit ?? ''}`}`,
        claim: { kind: 'altiora', text: 'Meeting the grades isn’t the same as an offer.' }, either: 'Two good options are better than one, however your grades go.', targetIds: targets.map(x => x.id).slice(0, 2),
        change: 'Saving a course whose grades you already meet.', consequence: ambitious ? 3 : 2, time: years === 0 ? 3 : 1, unlocks: 0,
        tasks: [{ key: `compare:${targets.map(x => x.id).sort().join(',')}`, type: 'compare', text: `Compare ${t.name} with another course`, minutes: 20, params: { alternatives: alts.map((/** @type {any} */ x) => x.id).join(',') } }] });
    } else if (applying && !targets.length && (years == null || years <= 1 || reason?.id === 'courses' || upTo(Life.RULES.findCourse))) {
      add({ key: 'find', area: 'universities', title: 'Save one course you’re curious about', why: 'You don’t need to decide. One real course shows what universities ask for.', claim: { kind: 'altiora', text: 'It isn’t required by any university.' }, either: 'You can remove it at any time.',
        change: 'Saving a course.', consequence: 2, time: years === 0 ? 3 : 1, unlocks: 1, tasks: [{ key: 'find:first', type: 'find-course', text: 'Find one course you’re curious about', minutes: 20 }] });
    }

    if (within(Life.RULES.visit[0], Life.RULES.visit[1]) && (targets.length || fields.length)) add({ key: `visit:${y}`, area: 'universities', title: 'See what studying there is like', why: 'An open day or a recorded talk tells you things an entry requirement can’t. Many are online and free.', claim: { kind: 'typical', text: 'Dates are on each university’s own site.' }, either: 'It helps you choose between courses with the same grades.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Going to one.', consequence: 1, time: 2,
      tasks: [{ key: `visit:${y}`, type: 'visit', text: 'Go to one open day or online talk', minutes: 60, params: { until: until(Life.RULES.visit[1]) } }] });
    if (within(Life.RULES.settleList[0], Life.RULES.settleList[1]) && targets.length && unsent.length) add({ key: `settle:${y}`, area: 'universities', stream: 'shortlist', title: 'Settle the list you’ll apply to', why: `You have ${targets.length} course${targets.length === 1 ? '' : 's'} saved. ${ambitious ? 'None is clearly within your grades yet, so think about adding one that is.' : targets.length === 1 ? 'Decide whether one is enough.' : 'Decide which you’d really accept a place on.'}`, claim: { kind: 'typical', text: 'Most students settle this over the summer before applying.' }, either: 'Everything after this is planned around the list.', targetIds: targets.slice(0, 2).map(t => t.id), change: 'Your answer, or a change to your list.', consequence: 3, time: 2, unlocks: 1,
      tasks: [{ key: `settle:${y}`, type: 'settle-list', text: 'Settle the list I’ll apply to', minutes: 30, params: { until: until(Life.RULES.settleList[1]) } }] });
    if (within(Life.RULES.finalCheck[0], Life.RULES.finalCheck[1]) && earlier && unsent.length) add({ key: `final:${y}`, area: 'universities', title: `Check every course page once more for ${forYear}`, why: `${E} entry requirements should be published by now. Pages change between years, and yours is the year that counts.`, claim: { kind: 'earlier', text: `Altiora’s requirements are for ${cycleEntryYear} entry.` }, either: 'It’s the last check before you apply.', targetIds: unsent.map(t => t.id), change: 'Something on a page being different.', consequence: 3, time: 2, unlocks: 1,
      tasks: [{ key: `final:${y}`, type: 'final-check', text: 'Check each course page once more', minutes: 30, targetIds: unsent.map(t => t.id), params: { until: until(Life.RULES.finalCheck[1]) } }] });

    /* ─── Applications ─── */
    const appRule = applicationRules();
    const records = s.deadlines?.records ?? [];
    const dates = records.filter((/** @type {any} */ d) => !d.done && ['application', 'own'].includes(d.kind) && !d.round);
    const upcoming = dates.filter((/** @type {any} */ d) => (d.endDate ?? d.date) >= today);
    const school = upcoming.find((/** @type {any} */ d) => d.owner === 'school'), external = upcoming.find((/** @type {any} */ d) => d.owner !== 'school' && (d.kind === 'application' || d.owner === 'university'));
    if ((years === 0 && (!targets.length || unsent.length) && (m == null || m > 3)) || school) {
      const wb = Time.workBack({ school: school?.date ?? null, external: external?.date ?? null, today });
      const anchor = school && (!external || school.date <= external.date) ? school : external;
      const usual = Life.usualApplyDate(s.earlier, E);
      // No confirmed date yet: prepare for the usual month, without calling it a deadline.
      if (!wb.binding && targets.length && !dates.length && today < (usual ?? `${E}-01-31`)) add({ key: `apply:${y}`, area: 'applications', title: 'Start preparing your application', why: `${usual ? `The date is usually in ${Life.month(usual)}, and yours isn’t confirmed.` : 'Your closing dates aren’t confirmed.'} A reference and a draft take weeks, so they can’t wait for it.`, claim: { kind: 'typical', text: 'The usual time of year. Not a deadline.' }, either: 'References and drafts take longer than they look.', targetIds: unsent.slice(0, 2).map(t => t.id), change: 'Adding the real date: these steps then move to fit it.', consequence: 3, time: 3, unlocks: 1,
        tasks: Time.RULES.leads.map((x, i) => ({ key: `apply:${y}:${x.id}`, type: x.id, text: x.text, minutes: x.minutes, week: i * 2, ...(i ? { after: `apply:${y}:${Time.RULES.leads[i - 1].id}` } : {}) })) });
      if (wb.binding && anchor) {
        const late = wb.compressed ? ' Some usual steps are already behind you, so the rest are closer together.' : '';
        add({ key: `apply:${entryYear ?? 'any'}`, area: 'applications', title: `Get ready for ${anchor.title}`, why: `${anchor.owner === 'school' ? 'Your school’s date' : 'The date'} is ${niceDate(wb.binding)}.${anchor.owner === 'school' ? ' It comes before the university’s, so it’s the one to plan from.' : ''}${late}${wb.feasible ? '' : ' There may not be room for every step. Tell whoever handles applications at your school today.'}`,
          claim: { kind: anchor.sourceType === 'official' ? 'official' : 'student', text: anchor.sourceType === 'official' ? `Official date, checked ${anchor.lastChecked}.` : 'You entered this date.' }, either: 'References and drafts take longer than they look.',
          targetIds: anchor.targets.map((/** @type {any} */ t) => t.id), change: 'The date changing.', consequence: 3, time: Time.daysBetween(today, wb.binding) <= 14 ? 4 : Time.daysBetween(today, wb.binding) <= 42 ? 3 : 2, unlocks: 1,
          tasks: wb.steps.map(x => ({ key: `apply:${entryYear ?? 'any'}:${x.id}`, type: x.id, text: x.text, minutes: x.minutes, date: x.date, anchorId: anchor.id, anchorDate: wb.binding, params: { ideal: x.ideal, missed: x.missed ? 'yes' : '' } })) });
      }
      // The course that closed first last year comes first.
      const about = (/** @type {any} */ t) => Life.lastYearDate(s.earlier, E, t.id);
      const noDate = targets.filter(t => unsent.some(u => u.id === t.id) && !dates.some((/** @type {any} */ d) => d.targets.some((/** @type {any} */ x) => x.id === t.id) && d.owner !== 'school')).sort((a, b) => (about(a)?.about ?? '9').localeCompare(about(b)?.about ?? '9')), was = noDate.length ? about(noDate[0]) : null, close = !!was && was.about >= today && Time.daysBetween(today, was.about) <= 28, dc = `date-check:${y}:${noDate[0]?.country ?? 'UK'}`;
      if (!external && noDate.length && !dates.some((/** @type {any} */ d) => d.owner === 'university' && !d.targets.length)) add({ key: dc, area: 'applications', title: 'Find the university’s closing date', why: `${was ? `For ${was.forYear} entry, ${noDate[0].name} closed on ${niceDate(was.was)}. ${was.about < today ? 'If yours was the same, it may have passed, so check today.' : close ? 'If yours is the same, there isn’t long, so check today.' : 'Yours isn’t confirmed.'}` : `Altiora has no confirmed date for ${names(noDate.slice(0, 2))}.`}${school ? ' Your school’s date stays in the plan.' : ''}`,
        claim: { kind: 'unknown', text: 'Not known. Altiora won’t guess it.' }, either: 'Everything else is planned back from it.', targetIds: noDate.slice(0, 2).map(t => t.id), change: 'Adding the date.', consequence: 3, time: close ? 5 : 3, unlocks: 1,
        tasks: [{ key: dc, type: 'date-check', text: `Find the closing date for ${noDate[0].name}`, minutes: 10 }] });
      if (!school && years === 0 && (m == null || m > 8)) add({ key: 'ask-school', area: 'applications', title: 'Ask your school for its own date', why: 'Schools often need applications and references earlier than universities do. Altiora can’t know yours.', claim: { kind: 'unknown', text: 'Only your school knows it.' },
        either: 'It can be the date that matters most.', change: 'Adding your school’s date.', consequence: 3, time: 3, unlocks: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask your school for its application date', minutes: 5 }] });
    } else if (years === 1 && targets.length && !closed('ask-school')) {
      add({ key: 'ask-school', area: 'applications', title: 'Ask how your school handles applications', why: 'You apply next year. Knowing who writes references, and when, saves a rush later.', claim: { kind: 'unknown', text: 'Only your school knows it.' }, either: 'It takes one question.',
        change: 'Adding your school’s date.', consequence: 1, time: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask who handles university applications', minutes: 5, week: 7 }] });
    }
    const missed = dates.filter((/** @type {any} */ d) => (d.endDate ?? d.date) < today && Time.daysBetween(d.endDate ?? d.date, today) <= 60 && years === 0 && (d.targets.length || d.owner));
    // A date the student hasn't told us about is a question first (lifecycle.js). It becomes a step once they say they missed it.
    const said = (/** @type {any} */ d) => !d.targets.length || d.owner === 'school' || d.owner === 'me' || (unsent.some(t => d.targets.some((/** @type {any} */ x) => x.id === t.id)) && uniq(targets.map(t => t.country)).some(c => answers[`applied:${c}:${E}`]?.value === 'no'));
    for (const d of missed.filter((/** @type {any} */ x) => said(x) && !(targets.length && !unsent.length)).slice(-1)) {
      add({ key: `missed:${d.id}`, area: 'applications', title: `Check what’s still possible: ${d.title}`, why: `This date was ${niceDate(d.date)}. If you’ve applied, mark it done. If not, ask quickly. Altiora can’t assume an extension.`,
        claim: { kind: d.sourceType === 'official' ? 'official' : 'student', text: d.sourceType === 'official' ? 'The original official date.' : 'You entered this date.' }, either: 'Options shrink with time.', targetIds: d.targets.map((/** @type {any} */ t) => t.id), change: 'Marking the date done.',
        consequence: 3, time: 3, tasks: [{ key: `missed:${d.id}`, type: 'missed-date', text: 'Ask what’s still possible', minutes: 15, params: { deadline: d.id } }] });
    }
    appRule();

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
    const waiting = items.filter(i => parked(i.key) && (unsent.length || !['date-check', 'ask-school', 'reference'].includes(i.type))).map(i => ({ id: i.id, key: i.key, text: i.text, outcome: i.outcome, type: i.type, on: i.dueDate })).sort((a, b) => a.on.localeCompare(b.on));
    const wanted = [...now, ...rest].slice(0, RULES.planned).flatMap(c => c.tasks.map(t => ({ ...t, origin: 'altiora', status: 'open', priorityKey: c.key, priorityTitle: c.title })));
    return { now, waits, all, wanted: dedupe(wanted), valid: new Set([...all.flatMap(c => c.tasks.map(t => t.key)), ...waiting.map(i => i.key)]), areas: areas(), summary: summary(), exams, life, waiting, quiet: now.length ? null : quietly() };

    // The key of a check that belongs to one entry year. Finished for another year, it is asked again under a new key.
    /** @param {string} base */
    function checkKey(base) {
      const i = byKey.get(base);
      return i && (i.done || i.outcome) && i.params?.year && E != null && i.params.year !== y ? `${base}@${y}` : base;
    }

    // Sending, interviews, answers, results and starting. Each follows from what the student recorded.
    function applicationRules() {
      return () => {
        if (E == null || life.facts.started) return;
        const claim = { kind: 'student', text: 'From what you recorded.' };
        const known = (/** @type {any} */ t) => records.filter((/** @type {any} */ d) => !d.round && (d.kind === 'application' || d.owner === 'university') && (d.targets.some((/** @type {any} */ x) => x.id === t.id) || (d.owner === 'university' && !d.targets.length))).map((/** @type {any} */ d) => ({ id: d.id, date: d.endDate ?? d.date, official: d.sourceType === 'official' })).sort((/** @type {any} */ a, /** @type {any} */ b) => a.date.localeCompare(b.date)).find((/** @type {any} */ d) => d.date >= today) ?? null;
        for (const country of uniq(unsent.map(t => t.country))) {
          const mine = unsent.filter(t => t.country === country), one = country === 'UK' ? null : mine[0], group = one ? [one] : mine, d = known(group[0]);
          const stillOpen = missed.some((/** @type {any} */ x) => byKey.get(`missed:${x.id}`)?.outcome === 'possible' && x.targets.some((/** @type {any} */ t) => group.some(g => g.id === t.id)));
          const readyToSend = d ? Time.daysBetween(today, d.date) <= 28 : stillOpen || (within(9.5, 7.2) && answers[`applied:${country}:${E}`]?.value !== 'no');
          if (!readyToSend) continue;
          const days = d ? Time.daysBetween(today, d.date) : null, k = `submit:${y}:${one ? one.id : country}`;
          add({ key: k, area: 'applications', stream: 'submission', title: one ? `Send your application to ${one.name}` : `Send your UK application`, why: d ? `It closes on ${niceDate(d.date)}. Aim to send it a few days before.` : stillOpen ? 'You found out it’s still possible, so send it soon.' : 'Altiora has no confirmed closing date for it. Most close by January.', claim: d?.official ? { kind: 'official', text: 'Official date.' } : d ? { kind: 'student', text: 'You entered this date.' } : { kind: 'typical', text: 'Usual time of year, not a confirmed date.' }, either: 'Nothing else counts until it’s sent.', targetIds: group.map(t => t.id), change: 'Recording that it’s sent.', consequence: 3, time: days != null && days <= 10 ? 4 : 3, unlocks: 1,
            tasks: [{ key: k, type: 'submit', text: one ? `Send my application to ${one.name}` : 'Send my UK application', minutes: 30, targetIds: group.map(t => t.id), ...(d ? { date: [Time.addDays(d.date, -3), today].sort()[1], anchorId: d.id, anchorDate: d.date } : {}) }] });
        }
        if (within(13.5, 10) && targets.length && !term.isBreak) add({ key: `predicted:${y}`, area: 'applications', title: 'Confirm your predicted grades', why: 'Universities see the grades your school predicts. Knowing them before you settle your list avoids a surprise.', claim: { kind: 'unknown', text: 'Your school decides when, and what evidence counts.' }, either: 'You can still show new evidence if you ask early.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Adding the grades your school gives.', consequence: 2, time: 2, unlocks: 1,
          tasks: [{ key: `apply:${y}:predicted`, type: 'predicted', text: 'Confirm your predicted grades with your school', minutes: 10, params: { until: until(10) } }] });
        if (within(Life.RULES.notes[0], Life.RULES.notes[1]) && unsent.length) add({ key: `notes:${y}`, area: 'applications', title: 'Start rough notes for your application', why: 'You apply this autumn. Notes made slowly over the summer are easier than a draft made in a week.', claim: { kind: 'altiora', text: 'Not required. It makes the draft easier.' }, either: 'You’ll use them for interviews too.', targetIds: unsent.slice(0, 1).map(t => t.id), change: 'Having a draft already.', consequence: 2, time: 1,
          tasks: [{ key: `notes:${y}`, type: 'notes', text: 'Write rough notes for my application', minutes: 30, params: { until: until(Life.RULES.notes[1]) } }] });
        const calls = sent.filter(t => (s.interviews ?? []).includes(t.id) && !s.journey?.applications?.[t.id]?.decision);
        if (calls.length && m != null && m > 4.5) add({ key: `interview:${y}`, area: 'applications', stream: 'selection', title: `Prepare for ${calls.length === 1 ? `${calls[0].name}’s interview` : 'interviews'}`, why: `${names(calls.slice(0, 2))} ${calls.length === 1 ? 'interviews' : 'interview'} some applicants. You may not be asked, and talking about your subject helps either way.`, claim: { kind: 'official', text: 'Interview details come from each course’s own page.' }, either: 'Explaining an idea aloud is also revision.', targetIds: calls.map(t => t.id), change: 'Recording an answer.', consequence: 2, time: 3,
          tasks: [{ key: `interview:${y}:check`, type: 'interview-check', text: `Find out how ${calls[0].name} interviews`, minutes: 15, targetIds: [calls[0].id] }, { key: `interview:${y}:practise`, type: 'interview-practise', text: 'Answer one interview question aloud', minutes: 20, after: `interview:${y}:check` }] });
        for (const t of offers.filter(o => s.journey?.applications?.[o.id]?.reply !== 'declined').slice(0, 3)) add({ key: `conditions:${t.id}`, area: 'applications', stream: 'offers', title: `Write down what ${t.name}’s offer needs`, why: 'The offer itself is the only place with your real conditions and your reply date.', claim, either: 'It tells you exactly what your exams are for.', targetIds: [t.id], change: 'The university changing it.', consequence: 3, time: 4, unlocks: 1,
          tasks: [{ key: `conditions:${t.id}`, type: 'offer-conditions', text: `Write down what ${t.name}’s offer asks for`, minutes: 10, targetIds: [t.id] }] });
        if (offers.length > 1 && !accepted.length) add({ key: `offers:${offers.map(t => t.id).sort().join(',')}`, area: 'universities', stream: 'offers', title: 'Compare your offers', why: `You have ${offers.length} offers. The best one is the place you’d be glad to go, with conditions you can meet.`, claim, either: 'You’ll be ready when a reply is due.', targetIds: offers.map(t => t.id), change: 'Accepting one.', consequence: 3, time: 2,
          tasks: [{ key: `offers:${offers.map(t => t.id).sort().join(',')}`, type: 'compare-offers', text: 'Compare my offers', minutes: 30, targetIds: offers.map(t => t.id) }] });
        const refused = sent.length > 0 && !offers.length && !life.facts.waitingFor.length;
        if (refused || answers[`results:${E}`]?.value === 'missed' || (life.facts.needsRoute && Object.keys(answers).some(k => k.startsWith('applied:') && k.endsWith(`:${E}`)))) add({ key: `route:${y}`, area: 'applications', stream: 'offers', title: 'Work out your next route', why: refused ? 'None of your applications led to a place. There are usually other routes, and your school can help you see them.' : answers[`results:${E}`]?.value === 'missed' ? 'Your results are below your offer. Call the university first: only it can say what happens now.' : 'You haven’t recorded an application this year. Something may still be open, or next year may suit you better.', claim: { kind: 'unknown', text: 'Altiora doesn’t know what is still open. Official pages and your school do.' }, either: 'Knowing your options is better than waiting.', targetIds: [], change: 'An offer, or your decision.', consequence: 3, time: 4,
          tasks: [{ key: `route:${y}`, type: 'next-route', text: 'Find out what’s still open to me', minutes: 30 }] });
        const f = Life.FINALS[profile.qualificationSystem] ?? Life.FINALS.UK_A_Level, results = life.milestones.find(x => x.id === 'results'), exam = life.milestones.find(x => x.id === 'exams');
        if (exam && today < exam.from && Time.daysBetween(today, exam.from) <= 130) add({ key: `exams:${y}`, area: 'academics', stream: 'finals', title: 'Plan your final exams', why: `They usually start in ${Life.month(exam.from)}. ${accepted.length || offers.length ? 'Your offer depends on them.' : 'Any offer depends on them.'}`, claim: { kind: 'typical', text: 'Your exam timetable has the real dates.' }, either: 'A plan made now is lighter than one made in the last month.', targetIds: (accepted.length ? accepted : offers).map(t => t.id), change: 'Your timetable.', consequence: 3, time: Time.daysBetween(today, exam.from) <= 75 ? 3 : 2,
          tasks: [{ key: `exams:${y}:plan`, type: 'exam-plan', text: 'Plan my revision, paper by paper', minutes: 40, params: { until: exam.from } }, { key: `exams:${y}:paper`, type: 'practice', text: 'Do one past paper on my weakest topic', minutes: 90, after: `exams:${y}:plan`, week: 3, params: { until: exam.to } }] });
        if (results && f && today > (exam?.from ?? today) && today <= results.to && !answers[`results:${E}`]) add({ key: `results:${y}`, area: 'applications', stream: 'finals', title: 'Get ready for results day', why: `Results usually come out in ${Life.month(results.from)}. Knowing who to call matters most if they’re not what you expected.`, claim: { kind: 'typical', text: 'Your exam board sets the date.' }, either: 'You can enjoy the time before it.', targetIds: accepted.map(t => t.id), change: 'Recording your results.', consequence: 2, time: 2,
          tasks: [{ key: `results:${y}`, type: 'results-check', text: 'Find out how and when I get my results', minutes: 10, params: { until: results.to } }] });
        if (accepted.length && m != null && m <= 4) add({ key: `enrol:${y}`, area: 'applications', stream: 'enrolment', title: `Get ready to start at ${accepted[0].university ?? accepted[0].name}`, why: 'Housing, money and documents each have their own date, and the university sends them.', claim: { kind: 'unknown', text: 'Your university has the dates. Altiora doesn’t.' }, either: 'The earliest one is usually housing.', targetIds: accepted.map(t => t.id), change: 'Finishing the list.', consequence: 3, time: m <= 2.5 ? 3 : 2,
          tasks: [{ key: `enrol:${y}:list`, type: 'enrol', text: 'List what I need before I start', minutes: 30 }] });
      };
    }

    // When there's nothing to do: why that's fine, what is optional, what comes next.
    function quietly() {
      // During final exams nothing else matters. Before and after them, an unanswered question is what holds the plan up.
      const inExams = sitting && today <= (life.milestones.find(x => x.id === 'exams')?.to ?? today);
      if (life.questions.length && !inExams) return { why: `Answer the question${life.questions.length === 1 ? '' : 's'} above, and Altiora can work out what comes next.`, optional: '', next: life.ahead[0] ?? null, checkIn: life.checkIn };
      const termDone = items.filter(i => i.done && (i.doneOn || i.dueDate) >= term.from).length, next = life.ahead[0] ?? null;
      const why = inExams && !life.facts.started ? 'Your final exams come first now, so there’s nothing else to do here.' : life.facts.started ? 'You’ve started university. Your plan stays here if you want to look back.'
        : waiting.length ? `You’re waiting on ${waiting.length === 1 ? 'one thing' : `${waiting.length} things`}, and nothing else is due.`
          : termDone ? `You’ve finished ${termDone} step${termDone === 1 ? '' : 's'} this term, and nothing needs you before the next milestone.`
            : term.isBreak ? 'It’s the summer break and nothing is due.' : m != null && m <= 1 ? 'You’ve done what Altiora can help with before you start.' : 'Everything that’s useful this early is done or set aside.';
      const optional = life.facts.started ? '' : m != null && m <= 3 ? 'Rest. It counts.' : !studying ? '' : m != null && m <= 9 ? 'If you have an hour: one past paper on your weakest topic.' : 'If you have an hour: read or watch something about your subject that nobody set you.';
      return { why, optional, next, checkIn: life.checkIn };
    }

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
      const stage = stageLine();
      if (stage) parts.push(stage);
      else if (needSubjects.length && subjects.length) parts.push(`${needSubjects[0].name} may need a subject you haven’t entered, so check that first.`);
      else if (short.length) parts.push(`${targets.length === 1 ? 'Your course' : short.length === targets.length ? 'Your courses' : short.length === 1 ? 'One of your courses' : `${short.length} of your courses`} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}.`);
      else if (targets.length && targets.some(t => t.grade === 'meets')) parts.push('Your grades meet what Altiora can compare so far. That isn’t the same as an offer.');
      else if (targets.length) parts.push(profile.predictedGrades ? 'Altiora can’t compare your grades with your courses yet.' : noGradesLine());
      else parts.push(years === 0 ? 'You’re applying this year and haven’t saved a course yet.' : tried.length ? triedLine() : subjects.length ? 'You have time to explore before choosing courses.' : 'You’re at the start, and nothing needs deciding today.');
      if (exams) parts.push(`Your exams ${exams.from <= today ? 'are on now' : `start ${inDays(Time.daysBetween(today, exams.from))}`}, so this week is kept light.`);
      else if (!stage && checkable && now.some(c => c.key === 'source' && !(short.length && c.points.waited)) && !urgentDate) parts.push(`Some details still need checking for ${forYear}.`);
      else if (!stage && short.length && m != null && !urgentDate) parts.push(gapLine());
      else if (!stage && !short.length && !needSubjects.length && targets.some(t => t.grade === 'meets') && m != null && !urgentDate) parts.push(meetsLine());
      const recent = progressLine();
      if (recent && !exams) parts.push(recent);
      return parts.filter(Boolean).join(' ');
    }
    // What trying things has shown so far, in the student's own answers.
    function triedLine() {
      const name = (/** @type {any[]} */ l) => joinAnd(uniq(l.map(i => Activities.FIELDS[i.params?.field]?.label ?? '').filter(Boolean)).slice(0, 3));
      const last = [...tried].sort((a, b) => (a.params?.field ?? '').localeCompare(b.params?.field ?? '')), yes = name(last.filter(i => i.outcome === 'liked')), no = name(last.filter(i => i.outcome === 'disliked'));
      const did = name(last), next = m != null && m > 36 && m <= 38.5 ? 'Subject choices usually come up in the next school year.' : !subjects.length || m == null || m > 36 ? 'Nothing needs deciding yet.' : m > 33 ? 'Next, choose subjects that keep what you like open.' : m > 31 ? 'It’s nearly time to settle your subjects, so compare two combinations.' : 'Next, look at one real course.';
      return `You’ve tried ${did}${yes === did ? ', and you’d do more.' : `.${yes ? ` You’d do more ${yes}.` : ''}${no ? ` Not ${no}.` : ''}`} ${next}`;
    }
    // What a gap in grades means at this point of the year.
    function gapLine() {
      const left = m ?? 0;
      return left > 20 ? 'There’s time for that to change.' : left > 16.5 ? 'Schools usually predict grades around the summer, so marks from now on help.' : left > 14 ? 'Your school may predict your grades soon, so ask what evidence counts.'
        : left > 12.2 ? 'Use the summer to decide which courses you’d be glad to get.' : left > 9.5 ? 'Before you apply, have one course your grades already meet.' : left > 7 ? 'Most applications close by January, so decide whether to add a course your grades meet.' : '';
    }
    // Grades are where they need to be, so the work is somewhere else. Where depends on the time of year.
    function meetsLine() {
      const left = m ?? 0;
      return left > 16.5 ? 'You have time to find out which subject you’d enjoy most.' : left > 14 ? 'Now look past the grades: what each course teaches, and where you’d live.'
        : left > 12.2 ? 'Use the summer to decide which courses you’d be glad to get.' : left > 9.5 ? 'What’s left is the application itself.' : left > 7 ? 'Most applications close by January, so finish and send what’s ready.' : '';
    }
    // No predicted grades yet: what to do about it depends on whether a school has usually given them by now.
    function noGradesLine() {
      const left = m ?? 0, them = `Altiora can compare them with your course${targets.length === 1 ? '' : 's'}`;
      return left > 18.5 ? `Add your predicted grades, and ${them}.` : left > 14.5 ? `Schools usually predict grades around the summer. Add yours when you have them, and ${them}.`
        : left > 12.2 ? `Your school may have predicted your grades by now. Ask, then add them, and ${them}.` : `Your application needs predicted grades. Ask your school for them, then add them, and ${them}.`;
    }
    // After applying, where the applications stand matters more than a grade comparison.
    function stageLine() {
      const n = (/** @type {number} */ k, /** @type {string} */ w) => `${k} ${w}${k === 1 ? '' : 's'}`;
      if (life.facts.started) return 'You’ve started university. Congratulations.';
      if (accepted.length) return `You’ve accepted ${accepted[0].name}. ${answers[`results:${E}`]?.value === 'met' ? 'Your results are in, so what’s left is getting ready to start.' : m != null && m <= 2.2 ? 'Next come your results.' : sitting ? 'Your final exams are on, and they decide it.' : 'Now it’s about meeting the offer.'}`;
      if (offers.length) return `You have ${n(offers.length, 'offer')}${life.facts.waitingFor.length ? ` and you’re waiting on ${life.facts.waitingFor.length} more` : ''}.`;
      if (sent.length && !unsent.length) return life.facts.waitingFor.length ? `You’ve applied to ${n(sent.length, 'course')} and you’re waiting to hear.` : 'Your applications have been answered, and none led to a place. There are still routes.';
      if (m != null && m > 7 && sent.length && unsent.length) return `You’ve applied to ${sent.length} of your ${targets.length} courses, with ${unsent.length} still to send.`;
      if (m != null && m <= 7 && targets.length) return sent.length ? `You’ve applied to ${sent.length} of your ${targets.length} courses.` : m > 4.5 ? 'Most closing dates have passed, and Altiora doesn’t know yet whether you applied.'
        : m > 2.2 ? 'Your final exams come first now. Altiora still doesn’t know whether you applied.' : m > 0.9 ? 'Results usually come out this summer. Tell Altiora whether you applied, and it can plan for them.' : 'University usually starts around now. Altiora doesn’t know whether you applied, so it can’t say what comes next.';
      if (E != null && years != null && years >= 1 && m != null && m > Life.RULES.checkRequirements && targets.length && !short.length) return `You have time: applications usually go in about ${Math.max(1, Math.round(m - 10.5))} months from now, and it’s early to check requirements for ${E} entry.`;
      return '';
    }
    // What has moved since the last few weeks, in the student's own record.
    function progressLine() {
      const from = Time.addDays(today, -35), up = uniq(log.filter(e => e.date >= from).map(e => e.subject)).map(x => trendOf(s, x)).filter(t => t && t.steps > 0);
      if (up.length) return `${joinAnd(up.map((/** @type {any} */ t) => `${t.subject} is up from ${t.from} to ${t.to}`))}.`;
      const did = items.filter(i => i.done && (i.doneOn || '') >= from && (i.doneOn || '') < today), most = AREAS.find(a => did.filter(i => i.area === a.id).length * 2 > did.length);
      return did.length ? `You’ve finished ${did.length} step${did.length === 1 ? '' : 's'} in the last five weeks${most && did.length > 1 ? `, mostly on ${/** @type {Record<string, string>} */ ({ academics: 'your grades', tests: 'tests', exploration: 'exploring', projects: 'your own projects', universities: 'choosing courses', applications: 'your application' })[most.id]}` : ''}.` : '';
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
