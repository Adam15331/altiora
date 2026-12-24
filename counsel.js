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
  /** @type {typeof import('./projects.js')} */
  const Projects = node ? require('./projects.js') : root.AltioraProjects;
  /** @type {typeof import('./lifecycle.js')} */
  const Life = node ? require('./lifecycle.js') : root.AltioraLifecycle;
  /** @type {typeof import('./roadmap.js')} */
  const Road = node ? require('./roadmap.js') : root.AltioraRoadmap;
  /** @type {typeof import('./course-assessment.js')} */
  const Assessment = node ? require('./course-assessment.js') : root.AltioraAssessment;

  const AREAS = [
    { id: 'academics', label: 'Academics' }, { id: 'tests', label: 'Tests' }, { id: 'exploration', label: 'Exploration' },
    { id: 'projects', label: 'Projects' }, { id: 'universities', label: 'University choices' }, { id: 'applications', label: 'Applications' },
  ];
  // What brought the student here → the areas it speaks to.
  const REASONS = [
    { id: 'undecided', label: 'Explore my interests', areas: ['exploration'] },
    { id: 'subjects', label: 'Choose my subjects', areas: ['academics', 'exploration'], prefers: 'subjects' },
    { id: 'improve', label: 'Improve my grades', areas: ['academics'] },
    { id: 'courses', label: 'Find universities', areas: ['universities'] },
    { id: 'tests', label: 'Prepare for a test', areas: ['tests'] },
    { id: 'applying', label: 'Start applying', areas: ['applications', 'universities'] },
    { id: 'other', label: 'Something else', areas: [] },
    // Offered until December 2026. Still understood in older saves, and no longer asked.
    { id: 'deadline', label: 'I have a deadline coming up', areas: ['applications', 'tests'], past: true },
  ];
  // “You came to …”, for saying how the first step relates to it.
  const CAME = { undecided: 'explore your interests', subjects: 'choose your subjects', improve: 'improve your grades', courses: 'find universities', tests: 'prepare for a test', applying: 'apply to university', deadline: 'meet a deadline' };
  // Why a step comes before the one they came for. The first match of the key.
  const FIRST = /** @type {[RegExp, string][]} */ ([
    [/^ask-school/, 'your school may need things earlier than universities do'], [/^(apply|date-check|missed)/, 'an application date can’t be moved'], [/^exams/, 'your final exams have fixed dates'],
    [/^test-/, 'tests have booking dates of their own'], [/^subjects:own/, 'your subjects decide which courses can be compared'], [/^subjects/, 'many courses ask for particular subjects'],
    [/^(review|pattern|fix|marks)/, 'your grades affect every course you might choose'], [/^find/, 'one real course shows what to aim for'],
  ]);
  /** @param {any} app @param {string} test */
  const testOver = (app, test) => !!app && (app.status === 'not-applying' || app.decision === 'rejected' || (!!app.decision && test !== 'STEP'));
  const RULES = { max: 3, dominates: 3, planned: 6, examSoonDays: 21, followUpDays: 14, waitedDays: 56, spacingDays: 28, lightMinutes: 60, restDays: 14 };

  /**
   * @typedef {{key: string, area: string, type: string, text: string, minutes: number, after?: string, week?: number, date?: string,
   *   anchorId?: string | null, anchorDate?: string | null, targetIds: string[], requirementIds: string[], params?: Record<string, string>}} TaskPlan
   * @typedef {{key: string, area: string, title: string, about?: string, why: string, claim: {kind: string, text: string}, either: string, goals: string[], targetIds: string[],
   *   change: string, tasks: TaskPlan[], points: any, score: number, links: any[], stream: string, objective: string, milestone: any}} Candidate
   */

  /* ─── Task guides: how to do it, what shows it's done, a smaller start ─── */
  /** @type {Record<string, {steps: string[], evidence: string, smaller: string}>} */
  const GUIDES = {
    'agenda': { steps: ['Find your last two marked pieces of work.', 'Write one thing that went wrong in both.', 'Choose two questions to ask.'], evidence: 'An agenda you could hand to your teacher.', smaller: 'Find one marked piece of work and circle the first mark you lost.' },
    'meeting': { steps: ['Show your two pieces of work.', 'Ask which topic to improve first, and how you’ll both know it’s better.', 'Agree when to look at it again.'], evidence: 'The topic you agreed, and a date to review it.', smaller: 'Send your teacher one line asking for five minutes.' },
    'practice': { steps: ['Choose four questions on the topic.', 'Do them without notes, then mark them.', 'Redo any you missed the next day.'], evidence: 'Which questions you got wrong, and why.', smaller: 'Do one question with your notes open.' },
    'log-grade': { steps: ['Add the mark and the date.', 'Add what your teacher said.', 'Say what made it hard, if anything did.'], evidence: 'The mark, saved in My progress.', smaller: 'Add only the mark.' },
    'error-pattern': { steps: ['Put your last two marked pieces of work side by side.', 'Say why each mark went: didn’t understand, couldn’t use it, answered badly, ran out of time, made a slip, or hadn’t practised.', 'Choose the reason that comes up most below.'], evidence: 'The reason that comes up most, and the topic.', smaller: 'Do it for one page.' },
    'subjects': { steps: ['Open Compare subjects.', 'Compare two combinations you could really take.', 'Note which courses each one fits, and which need checking.'], evidence: 'The combination you prefer, and what it leaves to check.', smaller: 'Write down the one subject you’re least sure about.' },
    'subject-check': { steps: ['Open the official page and read the subject requirement.', 'Ask your school whether a change is still possible.', 'If it isn’t, look for courses that accept what you take.'], evidence: 'What the page says, and what your school said.', smaller: 'Read only the subject line on the official page.' },
    'source-check': { steps: ['Open the official page.', 'Choose your entry year, if the page has one.', 'Look for each detail listed below, and note what you find.'], evidence: 'What the page says for your entry year, or that it isn’t published yet.', smaller: 'Check only the first detail.' },
    'compare': { steps: ['Put your course beside one with different grades.', 'Compare what you’d study, not only the grades.', 'Keep your first choice if you still want it, and save a reason for each.'], evidence: 'One reason for each course.', smaller: 'Open one alternative and read what you’d study.' },
    'find-course': { steps: ['Search for one subject you’re curious about.', 'Open two courses at different universities.', 'Save the one you’d want to know more about.'], evidence: 'One saved course and what caught your interest.', smaller: 'Read one course page.' },
    'activity': { steps: [], evidence: '', smaller: 'Do only the first step.' },
    'reflect': { steps: ['Think about both activities.', 'Say which one you’d do again without being asked.', 'Say what you’d want to try next.'], evidence: 'Which one you preferred, and why.', smaller: 'Write one word for each.' },
    'project-feedback': { steps: ['Ask someone who hasn’t seen your work to use it or read it.', 'Watch or listen. Don’t explain.', 'Write the first thing that confused them.'], evidence: 'What they did, and what confused them.', smaller: 'Ask one person one question about it.' },
    'project-change': { steps: ['Choose the problem that mattered most to the person you asked.', 'Fix it.', 'Show them again and note what changed.'], evidence: 'The problem, the change, and what happened next.', smaller: 'Write down the fix before you make it.' },
    'project-reflect': { steps: ['Say what you set out to do.', 'Say what went wrong and what you changed.', 'Save it to your story bank if you’d want to use it later.'], evidence: 'A short account in your own words.', smaller: 'Write one sentence: “I changed … because …”.' },
    'project-start': { steps: ['Read what you’d make, and the first part.', 'Change anything that doesn’t suit you.', 'Start it, or ask for another.'], evidence: 'A project of your own, or a reason to look for another.', smaller: 'Read the first part only.' },
    'project-aim': { steps: ['Finish this: “It’s for … so that …”.', 'Say what you’d have when it’s finished.', 'Add two or three parts, if you know them.'], evidence: 'One line on what it’s for.', smaller: 'Say who it’s for.' },
    'project-first': { steps: ['Decide the one thing it has to do.', 'Make only that, roughly.', 'Stop when someone else could try it.'], evidence: 'Something rough that someone else could try.', smaller: 'Make the first piece of it.' },
    'project-step': { steps: ['Read this part and decide what finished means.', 'Do it, or as much as fits.', 'Write one line about what you found.'], evidence: 'This part finished, and one line about it.', smaller: 'Do the first ten minutes of it.' },
    'project-next': { steps: ['Look at what you finished and what you’d still like to know.', 'Going deeper usually teaches more than starting again.', 'Choose one. Resting counts.'], evidence: 'A decision for now.', smaller: 'Only answer the question below.' },
    'opportunity': { steps: ['Open one of the places below.', 'Check who runs it, who can enter, what it costs and when it closes.', 'If one suits you, add its date to My plan.'], evidence: 'One you’d like to do, or the knowledge that none suits you now.', smaller: 'Open one page.' },
    'story': { steps: ['Choose one thing you’ve done in or out of school.', 'Write what you did and what was hard.', 'Write one thing you’d do differently.'], evidence: 'One entry in your story bank.', smaller: 'Write only its title and the year.' },
    'test-choose': { steps: ['If you have a course in mind, open its official page and find “admissions tests”.', 'If it names one, choose it below.', 'If it names none, you may not need a test at all.'], evidence: 'The test you’re preparing for, or knowing that you don’t need one yet.', smaller: 'Open one course page and look for the word “test”.' },
    'add-subjects': { steps: ['Choose the subjects you take now.', 'Leave out anything you’ve dropped.'], evidence: 'Your subjects, saved.', smaller: 'Add one subject.' },
    'test-check': { steps: ['Open the official page.', 'Find whether applicants for your entry year sit this test.', 'If dates are out, add the booking date. If not, set a day to look again.'], evidence: 'Whether your entry year needs it, or when to look again.', smaller: 'Open the page and find its admissions tests section.' },
    'test-try': { steps: ['Use the test’s own practice material.', 'Do one short set with no clock.', 'Mark it and write down the weakest topic.'], evidence: 'Your weakest topic.', smaller: 'Do the first three questions.' },
    'test-book': { steps: ['Read the booking dates on the test’s official page.', 'Register and book a sitting before booking closes.', 'Save the confirmation.'], evidence: 'Your test date.', smaller: 'Create your account.' },
    'test-timed': { steps: ['Do one full official paper with a clock.', 'Mark it by section.', 'Save the scores in My progress.'], evidence: 'A score for each section.', smaller: 'Do one timed section.' },
    'test-sections': { steps: ['Find your score report.', 'Copy the score for each section.'], evidence: 'Your section scores.', smaller: 'Find the report.' },
    'test-review': { steps: ['List the questions you got wrong or guessed.', 'Sort them by topic.', 'Name the biggest group below, and why the marks went.'], evidence: 'The topic with most mistakes, in your own words.', smaller: 'Sort five wrong answers.' },
    'test-topic': { steps: ['Find ten questions on it in the official practice material.', 'Do them slowly, and say why each answer is right.', 'Redo the ones you missed a few days later.'], evidence: 'The ones you still miss.', smaller: 'Do three questions.' },
    'test-again': { steps: ['Put your score beside your own target.', 'Check what your courses publish, and whether they take your best score.', 'Look at the time another sitting would take from school.'], evidence: 'A decision either way.', smaller: 'Only answer the question below.' },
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
    'exam-dates': { steps: ['Find your exam timetable.', 'Add your first and last exam below.'], evidence: 'Your first and last exam in the plan.', smaller: 'Add the first day only.' },
    'exam-check': { steps: ['Put your plan beside what you’ve really done.', 'Mark the topics you still avoid.', 'Say how it’s going. That decides what comes next.'], evidence: 'One honest answer.', smaller: 'Only answer the question below.' },
    'results-plan': { steps: ['Write what you’d do if the results are what you hoped.', 'Write who you’d call if they’re just short.', 'Write what you’d do if they’re well below. Next year counts as an answer.'], evidence: 'Three short plans you hope not to need.', smaller: 'Write only the middle one.' },
    'year-plan': { steps: ['Write what you’d like to be true by the end of it.', 'Choose one thing to start this month.', 'Tell someone, so it’s real.'], evidence: 'One aim, and what you’ll start with.', smaller: 'Write one sentence.' },
    'late-options': { steps: ['If you’ve applied, say so below and stop there.', 'If not, ask your school what’s still open this year.', 'Compare that with applying next year.'], evidence: 'Where things stand, for now.', smaller: 'Only answer the question below.' },
    'results-help': { steps: ['Ask your school’s exams office if your results are out.', 'Ask how you get them: in person, by email or online.', 'If they’re late, tell any university that’s waiting for them.'], evidence: 'Your results, or the day you’ll get them.', smaller: 'Send your school one message.' },
    'results-check': { steps: ['Find out when and how you’ll get your results.', 'Note who to call if they’re different from what you expected.', 'Keep your offer details to hand.'], evidence: 'The date, and one contact.', smaller: 'Write the date down.' },
    'enrol': { steps: ['Read what your university has sent you about starting.', 'List what it asks for on housing, money and documents.', 'Do the one with the earliest date.'], evidence: 'A list with dates.', smaller: 'Find the welcome email.' },
  };
  // The kinds of work whose steps depend on what made it hard, or on the project.
  const FIXING = new Set([...Progress.DIFFICULTIES.map((/** @type {any} */ d) => d.task), 'practice', 'test-topic']);
  /** What the button says for each kind of step: what pressing it starts, in three words at most. The step's own page says the rest. */
  const LABELS = /** @type {Record<string, string>} */ ({
    agenda: 'Prepare questions', meeting: 'Plan the meeting', practice: 'Start practice', 'log-grade': 'Log result', 'error-pattern': 'Review my mistakes', decide: 'Decide now', 'term-review': 'Look back',
    'subject-check': 'Check requirement', 'add-subjects': 'Choose subjects', subjects: 'Compare subjects',
    'test-choose': 'Find my test', 'test-check': 'Check requirement', 'test-try': 'Start practice', 'test-topic': 'Start practice', 'test-timed': 'Start timed paper', 'test-review': 'Review mistakes', 'test-sections': 'Add scores', 'test-reason': 'Say why', 'test-again': 'Decide now', 'test-late': 'See options', 'test-book': 'Choose a sitting',
    activity: 'Start activity', reflect: 'Compare them', story: 'Write it down', opportunity: 'See what’s open', 'field-review': 'Review my choice',
    'project-start': 'See the idea', 'project-aim': 'Set the aim', 'project-next': 'Choose what’s next', 'project-review': 'Review project', 'project-reflect': 'Look back', 'project-feedback': 'Get feedback',
    'find-course': 'Explore courses', compare: 'Compare courses', 'source-check': 'Check requirements', 'final-check': 'Check requirements', visit: 'Find an event', 'settle-list': 'Review shortlist',
    'date-check': 'Find the date', 'ask-school': 'Prepare my question', 'missed-date': 'See options', 'late-options': 'See options', 'next-route': 'See my routes',
    predicted: 'Confirm grades', notes: 'Start notes', reference: 'Prepare my request', draft: 'Work on draft', review: 'Review draft', submit: 'Get ready to send',
    'interview-check': 'See the format', 'interview-practise': 'Start practice', 'offer-conditions': 'Record conditions', 'compare-offers': 'Compare offers',
    'exam-plan': 'Plan revision', 'exam-dates': 'Add exam dates', 'exam-check': 'Check my plan', 'results-check': 'Find the date', 'results-help': 'Find my results', 'results-plan': 'Plan for results', enrol: 'Get started', 'year-plan': 'Plan my year',
  });
  /** What each step before an application date is called where it leads. The date goes underneath. */
  const LEAD_TITLES = /** @type {Record<string, string>} */ ({ reference: 'Ask for your reference', draft: 'Finish a draft of your personal statement', review: 'Get your personal statement read' });
  /** @param {{type: string, key?: string}} it */
  const labelFor = it => (/^marks:/.test(it.key ?? '') ? 'Add my marks' : LABELS[it.type] ?? (it.type.startsWith('fix-') ? 'Start practice' : it.type.startsWith('project-') ? 'Continue project' : 'Open step'));
  /** The first sentence of a reason, and the next while both stay short. @param {string} text */
  function brief(text) {
    const [first = '', ...rest] = text.split(/(?<=[.?!]) (?=[A-Z“])/), words = (/** @type {string} */ x) => x.split(' ').length;
    let out = first;
    for (const x of rest) { if (words(out) + words(x) > 16) break; out += ` ${x}`; }
    return out;
  }

  // A school's date that has passed: the school is who to ask, not the university.
  const MISSED_SCHOOL = { steps: ['Go to whoever handles applications, today if you can.', 'Say which courses you want to apply to, and ask what they can still do.', 'If they can’t help, ask what you can send yourself.'], evidence: 'What they told you.', smaller: 'Find out who to ask.' };
  /** How to do one step. @param {any} it  a saved step, or one about to be @param {any} [project]  @returns {{steps: string[], evidence: string, smaller: string} | null} */
  function guideFor(it, project = null) {
    const x = it.params ?? {}, d = Progress.DIFFICULTIES.find((/** @type {any} */ y) => y.task === it.type)?.id ?? x.difficulty;
    if (d && FIXING.has(it.type)) return Progress.fix(d, Number(x.round) || 0, x.topic || '');
    const move = x.move || (it.type.startsWith('project-') ? it.type.slice(8) : '');
    if (Projects.MOVES[move]) { const m = Projects.move(move, project ?? {}, Number(x.round) || 0); if (m) return { steps: m.steps, evidence: `${m.ask}.`, smaller: m.steps[0] }; }
    return it.type === 'missed-date' && x.owner === 'school' ? MISSED_SCHOOL : GUIDES[it.type] ?? null;
  }
  /** Every kind of step that has a guide. */
  const TYPES = [...new Set([...Object.keys(GUIDES), ...Progress.DIFFICULTIES.map((/** @type {any} */ d) => d.task), ...Object.keys(Projects.MOVES).map(k => `project-${k}`)])];
  // Which piece of work a kind of advice belongs to (lifecycle.js STREAMS).
  const STREAM = /** @type {Record<string, string>} */ ({ academics: 'academics', tests: 'tests', exploration: 'exploration', projects: 'exploration', universities: 'research', applications: 'preparation' });

  /** @param {string[]} l */
  const joinAnd = l => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  /** @template T @param {T[]} l */
  const uniq = l => [...new Set(l)];

  /**
   * One saved course for this student, read by course-assessment.js, which every
   * page uses. grade: 'short' | 'close' | 'meets' | 'unknown'.
   * @param {any} t
   */
  function readTarget(t) {
    const f = Assessment.facts(t.result);
    return { ...t, grade: f.state === 'below' ? 'short' : f.state, sure: !!f.offer && f.sure(f.offer), offer: f.offer, focus: f.focus, subject: f.lacking, subjectSure: f.lacking.length > 0 && f.lacking.every(f.sure),
      tests: f.tests.map((/** @type {any} */ c) => ({ ...c, sure: f.sure(c) })), open: t.result?.unverified ?? [] };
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
   * @param {any[]} s.targets                  [{id, name, url, field, country, result, assessment}] in the student's order
   * @param {string[]} s.fields                fields they are considering
   * @param {any} [s.deadlines]                deadlines.js buildDeadlines()
   * @param {any[]} [s.items]                  saved plan steps
   * @param {any} [s.availability]
   * @param {Record<string, any>} [s.testInfo]
   * @param {any} [s.sittings]                 data/deadlines/sat-act.js
   * @param {any[]} [s.experience]             story bank entries: type and fields only
   * @param {any[]} [s.opportunities]          data/opportunities.js records
   * @param {{target?: any, list: any[], limit: string | null}} [s.alternatives]
   * @param {number} [s.startMonth]            first month of the school year
   * @param {any} [s.earlier]                  { entryYear, records }: official dates of another entry year
   * @param {any} [s.journey]                  what happened to applications, and answers given
   * @param {{subject: string, from: string, to: string, courses: number, field: string, years: Array<number | null>} | null} [s.lift]
   *                                           the one subject whose next grade opens the most checked courses (course-assessment.js ladder)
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
    // A course that has answered, or that they aren't applying to, no longer needs its test. STEP is the exception: an offer can ask for it.
    for (const t of targets) for (const c of t.tests) { const id = c.key.split('#test:')[1]; if (testOver(s.journey?.applications?.[t.id], id)) continue; tests.set(id, [...(tests.get(id) ?? []), { t, c }]); }
    // The SAT or ACT, where a saved course's checked record requires one. Either will do, so a plan for one of them stands for both.
    const SITTINGS = Object.keys(s.sittings?.SOURCES ?? {}), planned = plans.find((/** @type {any} */ p) => SITTINGS.includes(p.test))?.test;
    const wantSat = SITTINGS.length ? targets.filter(t => t.satAct && !['submitted', 'not-applying'].includes(s.journey?.applications?.[t.id]?.status)) : [];
    const satTaken = plans.some((/** @type {any} */ p) => SITTINGS.includes(p.test) && p.status === 'taken') || attempts.some((/** @type {any} */ a) => SITTINGS.includes(a.test) && a.official);
    const satId = planned ?? attempts.find((/** @type {any} */ a) => SITTINGS.includes(a.test))?.test ?? 'SAT';
    if (wantSat.length && !satTaken) tests.set(satId, wantSat.map(t => ({ t, c: { key: `${t.id}#test:${satId}`, sure: true } })));
    /** @type {Record<string, string>} */ const testNames = wantSat.length && !satTaken && !planned && !attempts.some((/** @type {any} */ a) => SITTINGS.includes(a.test)) ? { [satId]: 'SAT or ACT' } : {};
    // A student may choose the SAT or ACT for reasons of their own. Thinking about it is enough to plan for.
    const isChosen = (/** @type {any} */ p) => p.status !== 'considering' || (SITTINGS.includes(p.test) && ![`registered:${p.test}:${entryYear}`, `sat:${p.test}:${entryYear}`].some(k => s.journey?.answers?.[k]?.value));
    // Every saved course that asked for it has answered: the plan to sit it stays in the record, but nothing more is asked or advised.
    const settled = (/** @type {string} */ id) => !SITTINGS.includes(id) && !tests.has(id) && targets.some(t => t.tests.some((/** @type {any} */ c) => c.key.split('#test:')[1] === id));
    const testIds = uniq([...tests.keys(), ...plans.map((/** @type {any} */ p) => p.test), ...attempts.map((/** @type {any} */ a) => a.test)]);
    // Confirmed for this entry year: by a checked record, or by what the student found on the page.
    const needOf = (/** @type {string} */ id) => { const own = Life.testNeed(items, id, E), uses = tests.get(id) ?? []; return own || (uses.length && E != null && E === cycleEntryYear && uses.every(u => u.c.sure) ? 'required' : ''); };
    // Oxford and Cambridge need the first sitting, so a list with one of them plans for it.
    const earlyFor = (/** @type {string} */ id) => (tests.get(id) ?? []).some(u => Life.EARLY_UNIVERSITIES.includes(u.t.university));
    const life = Life.build({ today, startMonth: s.startMonth ?? 9, years, entryYear, profile, targets, items, deadlines: s.deadlines, earlier: s.earlier, testInfo, sittings: s.sittings, names: testNames, known: testIds,
      tests: testIds.filter(id => tests.has(id) || (!settled(id) && plans.some((/** @type {any} */ p) => p.test === id && isChosen(p)))), asked: [...tests.keys()], early: testIds.filter(earlyFor), required: testIds.filter(id => needOf(id) === 'required'), interviews: s.interviews ?? [], journey: s.journey, uses: Object.fromEntries([...tests].map(([id, l]) => [id, uniq(l.map(u => u.t.id))])) });
    const { sent, unsent, offers, accepted, result, examsOn, examsDone, resultsFirst } = life.facts, { apply, finals, calendars, chosenBy: CB } = life, m = life.months, term = life.term, answers = s.journey?.answers ?? {};
    // Between two points before starting, counted in months. Without an entry year, the years until applying decide.
    const within = (/** @type {number} */ from, /** @type {number} */ to) => m != null && m <= from && m > to;
    const upTo = (/** @type {number} */ n) => (m == null ? years == null || years * 12 + 12 <= n : m <= n);
    // Between two dates, for whatever follows the calendar of a country or a qualification rather than a count of months.
    const during = (/** @type {string} */ from, /** @type {string} */ to) => E != null && !!from && today >= from && today <= to;
    const studying = !examsOn && !examsDone, applying = E == null || ((unsent.length > 0 || !targets.length) && today <= Time.addDays(apply.close, 15));
    const usually = (/** @type {string[]} */ [from, to]) => (from.slice(0, 7) === to.slice(0, 7) ? Life.month(from).split(' ')[0] : `${Life.month(from).split(' ')[0]} or ${Life.month(to).split(' ')[0]}`);
    // When results come out: the usual month, or no month for a sitting Altiora has no dates for.
    const comeOut = life.finals?.day ? `come out on ${niceDate(life.finals.day)}` : life.finals?.resultsKnown === false ? 'come out on the day your exam board gives' : life.finals ? `usually come out in ${usually(life.finals.results)}` : '';
    // The end of the month a window closes in: a step left open after it is marked as passed.
    const until = (/** @type {number} */ months) => (E == null ? '' : new Date(Date.UTC(E, 8 - Math.floor(months), 0)).toISOString().slice(0, 10));
    const since = (/** @type {any[]} */ l) => l.map(i => i.doneOn || i.dueDate).sort().pop() ?? '';
    const earlier = entryYear != null && cycleEntryYear != null && entryYear !== cycleEntryYear;
    const forYear = entryYear ? `${entryYear} entry` : 'your entry year';
    const subjects = profile.subjects ?? [];
    // For a line on Home: one course by name, several by how many.
    const some = (/** @type {any[]} */ l) => (l.length === 1 ? names(l) : l.length === targets.length ? (l.length === 2 ? 'Both courses' : 'Your courses') : `${l.length} of your courses`);
    const names = (/** @type {any[]} */ l) => joinAnd(l.map(t => t.name));
    const exams = (availability.blocks ?? []).filter((/** @type {any} */ b) => b.kind === 'exams' && b.to >= today && Time.daysBetween(today, b.from) <= RULES.examSoonDays).sort((/** @type {any} */ a, /** @type {any} */ b) => a.from.localeCompare(b.from))[0] ?? null;
    const afterExams = exams ? Math.max(1, Math.ceil(Time.daysBetween(today, exams.to) / 7)) : 0;
    /** @type {Candidate[]} */ const all = [];

    const yours = (/** @type {string} */ x) => x.replace(/\bmy\b/g, 'your').replace(/\bI’d\b/g, 'you’d').replace(/\bI\b/g, 'you');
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
      // The heading is the step the button opens, not the piece of work it belongs to.
      const title = next.title ?? (next === list[0] ? c.title : yours(next.text));
      const full = { ...c, title, about: c.about ?? c.title, ...(asked > 1 ? { why: `This has been open since ${niceDate(have.data.since || have.addedOn)}. ${have.outcome === 'waiting' ? 'Ask once more, or ask someone else who could answer.' : 'Look once more. If it still isn’t clear, email the university and ask.'}`, short: `Open since ${niceDate(have.data.since || have.addedOn)}. ${have.outcome === 'waiting' ? 'Ask once more.' : 'Look once more, or ask the university.'}` } : {}), goals: targets.filter(t => targetIds.includes(t.id)).map(t => t.name), targetIds, links, tasks: list, points,
        stream: of?.id ?? '', objective: of?.objective ?? '', milestone: of?.next ?? life.ahead[0] ?? null,
        score: 3 * consequence + 2 * time + points.goals + points.unlocks + points.quick + points.reason - points.waited };
      all.push({ ...full, short: full.short || brief(full.why) });
    };

    /* ─── Academics ─── */
    // Courses still in play: once a place is accepted only that one, and never one that has said no.
    const inPlay = targets.filter(t => (accepted.length ? accepted.some((/** @type {any} */ a) => a.id === t.id) : s.journey?.applications?.[t.id]?.decision !== 'rejected' && s.journey?.applications?.[t.id]?.status !== 'not-applying'));
    const short = inPlay.filter(t => t.grade === 'short' || t.grade === 'close');
    /** @type {any[]} */ const log = Progress.byDate(profile.gradeLog ?? []);
    const lastLog = log.filter(e => ['assessment', 'working'].includes(e.kind)).pop();
    const met = items.filter(i => i.type === 'meeting' && i.done).pop();
    const topic = met?.data?.topic || lastLog?.topic || '';
    const gapSubjects = uniq(short.flatMap(t => (t.focus ?? []).map((/** @type {any} */ x) => x.subject)));
    // One subject can open more than the others: it goes first, and the step says what it would do.
    const lift = s.lift && gapSubjects.includes(s.lift.subject) ? s.lift : null;
    // The student's own targets, where they're working below one.
    const aims = Progress.aims({ entries: log, subjects, scale: s.scale, predicted: profile.predictedGrades }), aimFor = (/** @type {string} */ x) => aims.find((/** @type {any} */ a) => a.subject === x);
    const focus = lift ? [lift.subject, ...gapSubjects.filter(x => x !== lift.subject)] : gapSubjects.length ? gapSubjects : uniq([...aims.map((/** @type {any} */ a) => a.subject), ...subjects]);
    const opens = (/** @type {any} */ l) => `Going from ${l.from} to ${l.to} in ${l.subject} would meet the published requirements of ${l.courses} more ${l.field} course${l.courses === 1 ? '' : 's'}${l.years.length ? ` (${l.years.join(' and ')} entry)` : ''}.`;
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
      add({ key: rv, area: 'academics', title: newRound ? 'Plan a meeting with your teacher about a new topic' : 'Prepare for a meeting with your teacher',
        why: newRound ? (termAnswer && newRound === `@${term.id}` ? `You said last term went ${{ worse: 'worse', same: 'about the same', unsure: 'in a way you’re not sure about' }[/** @type {'same'} */ (termAnswer)]}. A short talk now changes this term, not only the next one.` : 'You chose to change topic. A teacher can say which one is worth your time now.') : short.length ? `${names(short)} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}. A teacher who marks your work can say which topic would move you most.` : 'A teacher who marks your work can say which topic would move you most.',
        short: newRound ? 'A short talk now can change this term.' : short.length ? `${some(short)} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}. Ask what would help most.` : 'Your teacher can say which topic would help most.',
        claim: !short.length ? { kind: 'student', text: 'From the grades you entered.' } : sure && !earlier ? { kind: 'official', text: 'Set against requirements checked for your entry year.' }
          : { kind: sure ? 'earlier' : 'partly', text: sure ? `The requirements are from ${cycleEntryYear} entry.` : 'Some of the grade details still need checking.' },
        either: lift ? `It helps whichever courses you choose. ${opens(lift)}` : 'It helps whichever courses you choose.', targetIds: short.map(t => t.id), links: short.map(t => t.offer && link(t, t.offer)).filter(Boolean),
        change: 'A new mark, or a teacher telling you the prediction has moved.',
        consequence: 3, time: years === 0 ? 3 : 2, unlocks: 1,
        tasks: [
          { key: `${rv}:agenda`, type: 'agenda', text: 'Prepare my teacher meeting', minutes: 15, params: { subjects: focus.join(', ') } },
          { key: `${rv}:meeting`, type: 'meeting', text: 'Meet your teacher and agree one topic', minutes: 20, after: `${rv}:agenda`, params: { subjects: focus.join(', ') } },
          { key: `${rv}:practice`, type: 'practice', ...agreed(met?.priorityKey === rv ? met : null, topic && !newRound ? topic : ''), after: `${rv}:meeting` },
          { key: `${rv}:log`, type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: `${rv}:practice`, week: 4 },
        ] });
    } else if ((subjects.length || reason?.id === 'improve') && !profile.predictedGrades && !log.length) {
      const came = reason?.id === 'improve';
      // Finished, but nothing was added: worth asking again in a new term once there are courses to compare with.
      const first = byKey.get('marks:log'), marksKey = first?.done && targets.length && (first.doneOn || '') < term.from ? `marks:log@${term.id}` : 'marks:log';
      add({ key: 'marks', area: 'academics', title: came ? 'Find what’s costing you marks' : 'Write down where you are now', why: came ? 'Two recent marks, and what made each one hard, show which topic to work on first.' : 'You haven’t added any grades. Two recent marks are enough to make this advice about you.',
        short: came ? 'Two recent marks show which topic to work on first.' : 'Two recent marks make this advice about you.',
        claim: { kind: 'student', text: 'You haven’t entered grades. That’s fine.' }, either: 'It gives you something to compare your next mark with.',
        change: 'Adding a grade.', consequence: came ? 3 : 2, time: 2, unlocks: 1,
        tasks: [{ key: marksKey, type: 'log-grade', text: 'Add your last two marks', minutes: 10 }, { key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25, after: marksKey }] });
    } else if (subjects.length) {
      add({ key: 'pattern', area: 'academics', title: 'Find the pattern in your lost marks', why: aims.length ? `You’re at ${aims[0].from} in ${aims[0].subject}, and your own target is ${aims[0].to}. Knowing why marks go is the quickest way there.` : targets.length ? 'Your grades meet what Altiora can compare so far. Keeping them there is still the most useful work.' : 'Most lost marks come from one or two habits. Finding yours makes revision shorter.',
        short: aims.length ? `You’re at ${aims[0].from} in ${aims[0].subject}. Your target is ${aims[0].to}.` : targets.length ? 'Your grades meet what Altiora can compare. Keep them there.' : 'Most lost marks come from one or two habits.',
        claim: { kind: 'student', text: 'From the grades you entered.' }, either: 'It helps in every subject.', targetIds: targets.filter(t => t.grade === 'meets').map(t => t.id),
        change: 'A lower mark, or a course with higher requirements.', consequence: 2, time: 1,
        tasks: [{ key: 'pattern:find', type: 'error-pattern', text: 'Compare your last two marked pieces of work', minutes: 25 }, { key: 'pattern:log', type: 'log-grade', text: 'Add your next mark and compare it', minutes: 10, after: 'pattern:find', week: 4 }] });
    }
    // New evidence is in: decide what it means before doing more of the same.
    const judged = new Set(items.filter(i => i.type === 'decide').map(i => i.key));
    const evidence = items.filter(i => i.type === 'log-grade' && i.done && !/^(marks|pattern):/.test(i.key) && Time.daysBetween(i.doneOn || i.dueDate, today) <= 60).sort((a, b) => (a.doneOn || '').localeCompare(b.doneOn || '')).pop();
    const waitingDecision = evidence && (!judged.has(`decide:${evidence.key}`) || !closed(`decide:${evidence.key}`));
    // A mark that says what made it hard already decides it: the work on that cause comes next, so there's nothing to ask.
    const answered = evidence && lastLog?.difficulty && lastLog.date >= Time.addDays(evidence.doneOn || evidence.dueDate, -14) && !((trendOf(s, lastLog.subject)?.steps ?? 0) > 0);
    // Two decisions with no new mark between them: a third would be the same guess again.
    const guesses = items.filter(i => i.type === 'decide' && i.done && (i.doneOn || '') > (lastLog?.date ?? '') && (i.doneOn || '') >= Time.addDays(today, -120)).length;
    if (studying && waitingDecision && !answered && guesses < 2) {
      const about = /^Add your next (.+) mark$/.exec(evidence.text)?.[1] ?? lastLog?.subject ?? '', t = about ? trendOf(s, about) : null;
      add({ key: `decide:${evidence.key}`, area: 'academics', title: `Decide what your new ${about ? `${about} ` : ''}mark means`,
        why: t ? `${about} went from ${t.from} to ${t.to}. ${t.steps > 0 ? 'Keep going, or is it good enough to move on?' : 'If the practice isn’t working, change it.'}` : 'You practised, and you have a new mark. Choose whether to keep going, change topic or stop.',
        short: t ? `${about} went from ${t.from} to ${t.to}.` : 'You practised, and you have a new mark.',
        claim: { kind: 'student', text: 'From the marks you logged.' }, either: 'It stops you repeating work that has already paid off, or that isn’t working.', targetIds: short.map(x => x.id), change: 'Your next mark.', consequence: 2, time: 3, unlocks: 1,
        tasks: [{ key: `decide:${evidence.key}`, type: 'decide', text: 'Decide whether to keep going, change or stop', minutes: 5 }] });
    }
    if (studying && lastDecide?.outcome === 'continue' && !inReview && guesses < 2) {
      const k = `keep:${lastDecide.id}`, on = lastLog?.topic || met?.data?.topic || '', vague = !on && !items.some(i => i.type === 'error-pattern' && i.done && i.key !== `${k}:do` && Time.daysBetween(i.doneOn || i.dueDate, today) <= 120);   // no topic named: finding it comes before more practice
      add({ key: k, area: 'academics', title: `Keep working on ${on || lastLog?.subject || 'the same topic'}`, why: 'You decided to keep going. A second round works best on the questions you still get wrong.', short: 'Start with the questions you still get wrong.',
        claim: { kind: 'student', text: 'From your own decision.' }, either: 'It’s the topic you know needs it.', targetIds: short.map(x => x.id),
        change: 'Your next mark.', consequence: 2, time: 2, tasks: [vague ? { key: `${k}:do`, type: 'error-pattern', text: `Find the ${lastLog?.subject ? `${lastLog.subject} ` : ''}topic that costs you most marks`, minutes: 25, params: { subjects: lastLog?.subject ?? '' } } : { key: `${k}:do`, type: 'practice', text: `Practise ${on || 'the same topic'} again, starting with what you got wrong`, minutes: 40 }, { key: `${k}:log`, type: 'log-grade', text: lastLog?.subject ? `Add your next ${lastLog.subject} mark` : 'Add your next mark and compare it', minutes: 10, after: `${k}:do`, week: 3 }] });
    }
    // Keyed to the term, so it asks once a term and never repeats an answer.
    if (studying && subjects.length && !term.isBreak && Time.daysBetween(term.from, today) <= 60 && items.some(i => i.addedOn < term.from) && !items.some(i => ['agenda', 'meeting'].includes(i.type) && Time.isOpen(i) && i.started)) {
      const prev = items.filter(i => i.type === 'term-review' && i.done && i.key !== termKey).sort((a, b) => a.key.localeCompare(b.key)).pop();
      add({ key: termKey, area: 'academics', title: 'Look back at last term', why: `The ${term.label} has started.${prev?.outcome ? ` Last time you said it went ${{ better: 'better', same: 'about the same', worse: 'worse', unsure: 'in a way you weren’t sure about' }[/** @type {'same'} */ (prev.outcome)] ?? 'fine'}.` : ''} Five minutes now decides what’s worth changing this term.`,
        short: 'Five minutes now shows what to change this term.',
        claim: { kind: 'student', text: 'Only you and your teachers know how it went.' }, either: 'If it went well, you’ll know what to keep.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Your answer.', consequence: 2, time: Time.daysBetween(term.from, today) <= 42 ? 3 : 2, unlocks: 1,
        tasks: [{ key: termKey, type: 'term-review', text: 'Look back at last term', minutes: 10, params: { until: Time.addDays(term.from, 60) } }] });
    }
    // A break with a year of school behind it and another ahead: one topic, not a timetable.
    if (studying && term.isBreak && subjects.length && Time.daysBetween(today, term.to) > 7 && items.some(i => i.done && i.addedOn < term.from)) add({ key: `break:${term.id}`, area: 'academics', title: 'Go back over one hard topic before term', why: 'Topics that were hard this year come back next year. One of them, done slowly now, is worth more than a full timetable.', short: 'One topic, done slowly now, saves catching up later.',
        claim: { kind: 'altiora', text: 'A suggestion. Rest counts too.' }, either: 'It’s one less thing to catch up on.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Your teacher setting something else.', consequence: 1, time: 2,
      tasks: [{ key: `break:${term.id}`, type: 'practice', text: 'Go back over the topic I found hardest this year', minutes: 45, params: { until: term.to } }] });
    // What makes a subject hard, in the student's own answers: their last mark, or a newer look at where marks go.
    const found = items.filter(i => i.type === 'error-pattern' && i.done && Progress.DIFFICULTIES.some((/** @type {any} */ d) => d.id === i.data?.group)).sort((a, b) => (a.doneOn || '').localeCompare(b.doneOn || '')).pop();
    const newer = found && (!lastLog || (found.doneOn || found.dueDate) >= lastLog.date) ? { id: found.id, subject: found.data.subject || '', topic: found.data.topic || '', difficulty: found.data.group, date: found.doneOn || found.dueDate } : null;
    const sign = newer ?? (lastLog?.difficulty ? lastLog : null);
    if (studying && sign) {
      const d = Progress.DIFFICULTIES.find(x => x.id === sign.difficulty), on = sign.topic || '', t = sign.subject ? trendOf(s, sign.subject) : null;
      // The same cause again keeps the same step, unless that step was already done before this mark.
      const run = newer ? [] : log.filter(e => e.subject === sign.subject);
      let from = sign;
      while (run.length && run[run.length - 1].difficulty === sign.difficulty && (run[run.length - 1].topic ?? '') === on) from = run.pop();
      const fix = `fix:${items.some(i => i.key === `fix:${from.id}:do` && i.done) ? sign.id : from.id}`;
      // Practice already done on this, for this reason. The next round is different work, and after three it's time to ask someone.
      const like = (/** @type {string} */ x) => x.trim().toLowerCase(), round = items.filter(i => i.done && i.key !== `${fix}:do` && i.type === d?.task && i.params?.subject === sign.subject && like(i.params?.topic ?? '') === like(on)).length;
      const seen = Progress.pattern({ entries: log, subject: sign.subject, topic: on, difficulty: sign.difficulty }), ask = round >= Progress.FIXES[sign.difficulty].length;
      // A recent mark says more than a prediction does, so it leads for two weeks. If marks are already rising, it doesn’t.
      const fresh = Time.daysBetween(sign.date, today) <= RULES.followUpDays && !(t && t.steps > 0), what = Progress.fix(sign.difficulty, round, on), aim = aimFor(sign.subject), name = sign.subject || 'Your marks';
      const why = [seen.both > 1 ? `You’ve named ${on} ${seen.both} times in ${sign.subject}${seen.inTests ? ' tests' : ''}, for the same reason: “${d?.label}”.`
        : seen.topic > 1 ? `Your recent ${sign.subject} marks suggest ${on} needs attention: it came up in ${seen.topic} of the last ${seen.marks}. This time you said “${d?.label}”.`
        : seen.difficulty > 1 ? `In ${seen.difficulty} of your last ${seen.marks} ${sign.subject} marks you said the same: “${d?.label}”.` : newer ? `Most of the marks you looked at went the same way: “${d?.label}”.` : `On ${sign.subject} you said: “${d?.label}”.`,
      ask ? 'Three rounds of practice haven’t settled it, so someone who can watch you work will help more than a fourth.' : round ? `You’ve done ${round === 1 ? 'one round' : 'two rounds'} on this, so the next one is different.` : '',
      t && t.steps > 0 ? `You’ve also moved from ${t.from} to ${t.to}, so what you’re doing is worth keeping.` : '', aim ? `Your own target is ${aim.to}.` : ''].filter(Boolean).join(' ');
      const params = { subject: sign.subject, topic: on, difficulty: sign.difficulty, round: String(round) };
      if (d && what) add({ key: fix, area: 'academics', title: `${name}: work on ${on || d.short}`, why,
        short: ask ? 'Practice hasn’t settled it. Someone watching you work will help more.' : seen.both > 1 ? `You’ve named ${on} ${seen.both === 2 ? 'twice' : `${seen.both} times`}, for the same reason.` : seen.topic > 1 ? `It came up in ${seen.topic} of your last ${seen.marks} ${sign.subject} marks.` : seen.difficulty > 1 ? `Same reason in ${seen.difficulty} of your last ${seen.marks} ${sign.subject} marks.` : `You said: “${d.label}”.`,
        claim: { kind: 'student', text: newer ? 'From the marks you looked at.' : 'From the mark you logged.' }, either: lift && lift.subject === sign.subject ? opens(lift) : 'Each cause needs a different kind of practice, so this is matched to yours.', targetIds: short.map(x => x.id),
        change: 'Your next mark, or a different answer to what made it hard.', consequence: 3, time: fresh ? 3 : 2, unlocks: fresh ? 1 : 0,
        tasks: [ask ? { key: `${fix}:do`, type: 'meeting', text: `Ask your ${sign.subject ? `${sign.subject} ` : ''}teacher to watch you do one question${on ? ` on ${on}` : ''}`, minutes: 20, params } : { key: `${fix}:do`, type: d.task, text: `${sign.subject ? `${sign.subject}: ` : ''}${sign.subject ? what.text : what.text.charAt(0).toUpperCase() + what.text.slice(1)}`, minutes: what.minutes, params },
          { key: `${fix}:log`, type: 'log-grade', text: sign.subject ? `Add your next ${sign.subject} mark` : 'Add your next mark and compare it', minutes: 10, after: `${fix}:do`, week: 3 }] });
    }
    const needSubjects = inPlay.filter(t => t.subject.length);
    // What the student found when they checked decides what is said about it from then on.
    const needKey = `subjects-missing:${needSubjects.map(t => t.id).sort().join(',')}`, needFound = needSubjects.length ? byKey.get(needKey)?.outcome ?? '' : '';
    if (needSubjects.length && subjects.length && applying) {
      const miss = uniq(needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => c.gap.higherLevel ? `${c.gap.name} at Higher Level` : c.gap.name)));
      const sure = needSubjects.every(t => t.subjectSure);
      add({ key: needKey, area: 'academics', title: miss.length > 2 ? 'Check the subjects your courses need' : `Check whether you need ${joinAnd(miss)}`,
        why: `${names(needSubjects)} ${needSubjects.length === 1 ? 'lists' : 'list'} ${joinAnd(miss)}, and you haven’t entered ${miss.length === 1 ? 'it' : 'them'}. ${(years ?? 1) >= 1 ? 'Subjects are easier to change early.' : 'Better grades wouldn’t fix this, so check it first.'}`,
        short: miss.length > 2 ? `${some(needSubjects)} ${needSubjects.length === 1 ? 'lists' : 'list'} subjects you haven’t entered.` : `${some(needSubjects)} ${needSubjects.length === 1 ? 'lists' : 'list'} ${joinAnd(miss)}, and you haven’t entered ${miss.length === 1 ? 'it' : 'them'}.`,
        claim: claimOf(sure, needSubjects), either: 'A clear answer decides whether to keep this course on your list.', targetIds: needSubjects.map(t => t.id), links: needSubjects.flatMap(t => t.subject.map((/** @type {any} */ c) => link(t, c))),
        change: 'The official page saying something different, or a change of subjects.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: needKey, type: 'subject-check', text: miss.length > 2 ? 'Check each subject your courses need' : `Check the ${joinAnd(miss)} requirement`, minutes: 15 }] });
    }
    // A plan from before the IB's maths courses had their names: asked once a saved course depends on the answer.
    const oldMaths = inPlay.filter(t => t.result?.confirmMaths);
    if (oldMaths.length && applying) {
      add({ key: 'subjects:maths', stream: 'subjects', area: 'academics', title: 'Say which maths course you take', why: `${names(oldMaths)} may only accept one of the IB’s two maths courses, and your plan doesn’t say which you take.`,
        short: `${some(oldMaths)} may only accept one of the two.`,
        claim: { kind: 'altiora', text: 'It reads only what you enter.' }, either: 'Then Altiora can compare your maths properly.', targetIds: oldMaths.map(t => t.id), change: 'Choosing your maths course.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: 'subjects:maths', type: 'add-subjects', text: 'Choose my maths course', minutes: 2 }] });
    }
    // Asked once it has a use, not on the first visit: which subjects a student in the last two years already takes.
    if (!subjects.length && years != null && years <= 1 && reason?.id !== 'subjects' && reason?.id !== 'undecided' && !examsOn && !result && !sent.length) {
      add({ key: 'subjects:own', stream: 'subjects', area: 'academics', title: 'Add the subjects you take', why: 'Many courses ask for particular subjects. With yours, Altiora can show which courses fit and which don’t.',
        short: 'Then Altiora can show which courses fit.',
        claim: { kind: 'altiora', text: 'It reads only what you enter.' }, either: 'Everything after this fits you better.', change: 'Adding your subjects.', consequence: 2, time: years === 0 ? 3 : 2, unlocks: 1,
        tasks: [{ key: 'subjects:own', type: 'add-subjects', text: 'Choose my subjects', minutes: 2 }] });
    }
    // Here to prepare for a test, without saying which.
    if (reason?.id === 'tests' && !testIds.length && !examsOn && !result && !sent.length) add({ key: 'test:which', area: 'tests', title: 'Find out which test you need', why: 'Courses use different tests, and many use none. Knowing which one tells you when to start, and saves preparing for the wrong one.',
      short: 'Courses use different tests, and many use none.',
        claim: { kind: 'altiora', text: 'The course’s own page decides.' }, either: 'If you don’t need one, that time goes to your grades.', change: 'Choosing a test, or saving a course that names one.', consequence: 3, time: 2, unlocks: 1,
      tasks: [{ key: 'test:which', type: 'test-choose', text: 'Find which test you need', minutes: 10 }] });
    const choosingWindow = within(CB + 6, CB - 2) && answers.subjects?.value !== 'settled' && subjects.length > 0 && items.some(i => i.addedOn < term.from);
    if ((!subjects.length && years !== 0 && !(years === 1 && !['subjects', 'undecided'].includes(reason?.id ?? ''))) || (reason?.id === 'subjects' && (years ?? 2) >= 1 && answers.subjects?.value !== 'settled') || choosingWindow) {
      add({ key: 'subjects', stream: 'subjects', area: 'academics', title: 'Compare two subject combinations', why: 'Many courses ask for particular subjects. Two real combinations side by side show the difference.',
        short: 'Many courses ask for particular subjects.',
        claim: { kind: 'altiora', text: 'Your school decides what you can take.' }, either: 'You’ll know what each choice leaves to check before you make it.', change: 'Settling your subjects.',
        // Undecided students try something first: a combination needs a direction.
        consequence: reason?.id === 'undecided' ? 2 : 3, time: reason?.id === 'subjects' ? 3 : reason?.id === 'undecided' ? 1 : 2, unlocks: 1,
        tasks: [{ key: 'subjects:compare', type: 'subjects', text: 'Compare two subject combinations', minutes: 20 }] });
    }

    // One topic, by the name the student gave it, practised in the way their mistakes ask for.
    function drillFor(/** @type {string} */ id, /** @type {any} */ seen, /** @type {string} */ from, /** @type {boolean} */ early) {
      const open = early ? null : seen.topics.find((/** @type {any} */ t) => !seen.practised.has(t.name.toLowerCase())) ?? seen.topics[0] ?? null, topic = open?.name ?? '';
      const what = seen.mistake && topic ? Progress.fix(seen.mistake, Math.max(0, seen.mistakeTimes - 1), topic) : null;
      return { key: `test-topic:${id}:${from}`, type: 'test-topic', text: what ? `${id}: ${what.text}` : topic ? `Practise ${topic} for the ${id}` : `Practise the ${id} topic you lost most marks on`, minutes: what?.minutes ?? 45, params: { test: id, topic, ...(what ? { difficulty: seen.mistake, round: String(Math.max(0, seen.mistakeTimes - 1)) } : {}) } };
    }
    // After an official score: stopping is as good an answer as another sitting.
    function again(/** @type {string} */ id, /** @type {any} */ plan, /** @type {any} */ sum, /** @type {string[]} */ ids, /** @type {any[]} */ links) {
      const last = sum?.last, T = life.timings[id];
      if (!last?.official || last.total == null || plan.target == null || last.total >= plan.target || !T?.sitting || sent.length || accepted.length || Time.daysBetween(last.date, today) > 90) return;
      add({ key: `test-again:${last.id}`, area: 'tests', title: `Decide whether to sit the ${id} again`, why: `Your official score is ${last.total}, and the target you set was ${plan.target}. Another sitting is possible. It also takes weeks you could give to school.`, short: `Your score is ${last.total}. Your target was ${plan.target}.`,
        claim: { kind: 'student', text: 'From your official score and your own target.' }, either: 'Stopping here is a good answer too.', targetIds: ids, links, change: 'What your courses publish about scores.', consequence: 2, time: 2,
        tasks: [{ key: `test-again:${last.id}`, type: 'test-again', text: `Decide whether to sit the ${id} again`, minutes: 15, params: { test: id }, ...(exams ? { week: afterExams } : {}) }] });
    }
    // Practice after a teacher meeting: what was agreed, matched to the kind of difficulty the student chose.
    function agreed(/** @type {any} */ m, /** @type {string} */ on) {
      const what = m?.data?.difficulty ? Progress.fix(m.data.difficulty, 0, m.data.topic || on) : null;
      if (what) return { text: `${what.text.charAt(0).toUpperCase()}${what.text.slice(1)}`, minutes: what.minutes, params: { topic: m.data.topic || on, difficulty: m.data.difficulty, round: '0' } };
      return { text: on ? `Practise ${on} with four questions` : 'Practise the topic you agreed with four questions', minutes: 45 };
    }

    /* ─── Tests ─── */
    /** @type {any[]} */ const dated = [];   // steps worked back from a sitting, whether or not they are due yet
    for (const id of testIds) {
      const uses = tests.get(id) ?? [];
      const plan = plans.find((/** @type {any} */ p) => p.test === id);
      const need = needOf(id);
      const ids = uniq(uses.map(u => u.t.id)), links = uses.map(u => link(u.t, u.c));
      const sum = Progress.testSummary(attempts, id), goal = plan?.target ?? null, seen = Progress.testFindings({ attempts, items, test: id });
      if (plan?.status === 'taken') again(id, plan, sum, ids, links);
      if (plan?.status === 'taken' || need === 'not-required') continue;
      const wait = exams ? { week: afterExams } : {};
      const T = life.timings[id], name = testNames[id] ?? id, chosen = !!plan && !!T?.sittings && isChosen(plan);
      // The steps before a sitting the student has a date for are worked back from it, and move when it does.
      const own = plan?.targetDate && plan.targetDate >= today ? plan.targetDate : '', left = (/** @type {string} */ k) => !items.some(i => i.key === k && i.done);
      const W = Road.fit({ anchor: own || T?.sitFrom || today, today, blocks: availability.blocks ?? [], list: Road.PREP.filter(x => (x.id !== 'try' || left(`test-try:${id}`)) && x.id !== 'look') });
      const tie = (/** @type {string} */ step, /** @type {any} */ t) => (own && W.at[step] ? { ...t, date: [Time.addDays(today, 1), W.at[step].from].sort()[1], until: W.at[step].to, anchorId: `sit:${id}`, anchorDate: own } : t);
      const mineOnly = T?.sittings && !uses.length ? `${targets.length ? 'None of your saved courses asks for it' : 'No saved course asks for it yet'}, so this is your own choice. ` : '';
      const planFor = T?.sitting && !own ? ` Altiora suggests ${T.when}, which leaves time to prepare. Choose another if it suits you better.` : '';
      if (T?.afterOffers && E != null && !offers.length) continue;   // only some offers ask for it, so it waits for one
      // Where registration stands (lifecycle.js). Practice is suggested only while the student can still sit it.
      const st = life.tests[id] ?? null, bookKey = `test-book:${id}@${y}`, asksFirst = need === 'required' || plan?.status === 'planned' || uses.length > 0;
      if (st?.stage === 'dropped' || st?.stage === 'later' || st?.unsure) continue;
      if (st && !st.some && ['ask', 'check'].includes(st.stage) && asksFirst) {
        // The question is asked first. "Not yet", with no confirmed date, means the official page has to say.
        if (st.said === 'no') add({ key: bookKey, area: 'tests', title: `Check whether ${name} registration is still open`, why: `${st.line} The official page will say.`, short: 'No closing date is confirmed for your year. The official page will say.',
          claim: { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'A few minutes settles it.', targetIds: ids, links, change: 'What the official page says.', consequence: 3, time: 4, unlocks: 1, tasks: [{ key: bookKey, type: 'test-book', text: `Check whether ${id} registration is still open`, minutes: 10, params: { test: id, year: y } }] });
        continue;
      }
      if (st?.missedFor.length || st?.stage === 'missed') {
        const lateKey = `test-late:${id}@${y}`, over = byKey.get(lateKey)?.done && byKey.get(lateKey).outcome === 'closed', hit = st.missedFor.length ? st.missedFor : uses.map(u => u.t), hitIds = hit.map((/** @type {any} */ c) => c.id), who = joinAnd(hit.map((/** @type {any} */ c) => c.name));
        const rest = st.open.length ? ` You can still register for ${joinAnd(st.open.map((/** @type {any} */ c) => c.name))}. ${st.register}` : ` Altiora has no other date for ${E} entry.`;
        if (over) add({ key: `without:${id}@${y}`, area: 'universities', stream: 'shortlist', title: `Look for a course that doesn’t need the ${id}`, why: `It’s too late for the ${id} this year. Other courses in your subject may not ask for it.`, claim: { kind: 'student', text: 'From what you found out.' }, either: 'It keeps this year open.', targetIds: hitIds, change: 'Saving another course.', consequence: 3, time: 3,
          tasks: [{ key: `without:${id}@${y}`, type: 'find-course', text: `Find a course that doesn’t ask for the ${id}`, minutes: 20, params: { test: id, year: y } }] });
        else add({ key: lateKey, area: 'tests', title: who ? `Ask ${hit.length === 1 ? who : 'your universities'} what’s possible without the ${id}` : `Check what’s still possible for the ${id}`, why: `${st.closedOn ? `You missed it. ${st.gone}` : 'You said you missed it.'}${who ? ` It affects ${who}.` : ''}${rest} Each university decides what it accepts, so ask.`, short: `You said you missed it${who && hit.length < 3 ? `. It affects ${who}` : ''}.`,
          claim: { kind: 'unknown', text: 'Not known. Altiora won’t assume it’s too late.' }, either: 'A quick answer lets you use the time on courses that are still open.', targetIds: hitIds, links: links.filter((/** @type {any} */ _, /** @type {number} */ n) => hitIds.includes(uses[n].t.id)), change: 'What the test or the university says.', consequence: 3, time: 3,
          tasks: [{ key: lateKey, type: 'test-late', text: `Ask what’s still possible for the ${id}`, minutes: 15, params: { test: id, year: y } }] });
        if (st.stage === 'missed') continue;
      }
      if (sum && !(T && T.sitEnd < today)) {
        const last = sum.last;
        const days = own ? Time.daysBetween(today, own) : null, close = days != null && days <= RULES.restDays;   // no new full paper just before the real one
        const drill = drillFor(id, seen, last.id, !byKey.get(`test-review:${last.id}`)?.done && !last.weak);
        const before = sum.change != null && sum.was ? ` Your total went ${sum.change === 0 ? `from ${sum.was.total} to the same again` : `${sum.change > 0 ? 'up' : 'down'} by ${Math.abs(sum.change)}, from ${sum.was.total}`}.${sum.change < 0 ? ' One paper can go either way.' : ''}` : '';
        const part = sum.missing.length ? ` Add ${joinAnd(sum.missing)} to see where the marks are.${sum.was?.sections && Object.keys(sum.was.sections).length && !Object.keys(last.sections ?? {}).length ? ' Until then, Altiora can’t tell which part changed.' : ''}` : sum.weakest ? ` ${sum.weakest} is your lowest section.` : '';
        const topics = seen.topics.slice(0, 2).map((/** @type {any} */ x) => x.name), repeats = seen.topics.find((/** @type {any} */ x) => x.times > 1);
        const says = repeats ? ` You’ve named ${repeats.name} ${repeats.times} times.` : topics.length ? ` You named ${joinAnd(topics)}.` : '';
        const far = goal != null && last.total != null ? (last.total >= goal ? ` That reaches the target you set, ${goal}${last.official ? '' : ', in practice'}.` : ` Your own target is ${goal}, so there are ${goal - last.total} to go.`) : '';
        add({ key: `test-review:${id}:${last.id}`, area: 'tests', title: close ? `Go into the ${id} rested` : `Learn from your last ${id} before another timed paper`,
          why: `${last.total != null ? `Your last ${id}${last.official ? '' : ' practice'} score was ${last.total}.` : `You logged ${/^[AEIOU]/.test(id) ? 'an' : 'a'} ${id} attempt.`}${before}${far}${part}${says}${close ? ` Your sitting is ${inDays(days ?? 0)}, so go over what you know. Another full paper now would tire you more than it teaches.` : ''}${exams ? ' Your exams come first, so this waits until after them.' : ''}`,
          short: close ? `Your sitting is ${inDays(days ?? 0)}. Go over what you know.` : last.total != null ? `Your last${last.official ? '' : ' practice'} score was ${last.total}${sum.weakest ? `. ${sum.weakest} was lowest` : ''}.` : 'What went wrong matters more than another paper.',
        claim: { kind: 'student', text: last.official ? 'From the scores you logged.' : 'From practice you logged. Practice isn’t an official result.' }, either: 'Reviewing mistakes finds what another full paper would only repeat.', targetIds: ids, links,
          change: 'Your section scores, or your next attempt.', consequence: 2, time: exams ? 1 : Time.daysBetween(last.date, today) <= RULES.followUpDays ? 3 : 2, unlocks: 0,
          tasks: [...(sum.missing.length ? [{ key: `test-sections:${last.id}`, type: 'test-sections', text: `Add your ${id} section scores`, minutes: 5, params: { test: id, attempt: last.id }, ...wait }] : []),
            { key: `test-review:${last.id}`, type: 'test-review', text: `Review your ${id} mistakes by topic`, minutes: 40, params: { test: id, attempt: last.id }, ...(sum.missing.length ? { after: `test-sections:${last.id}` } : wait) },
            { ...drill, after: `test-review:${last.id}`, week: afterExams + 1 },
            ...(close ? [] : [{ key: `test-next:${last.id}`, type: 'test-timed', text: `Do one timed ${id} paper`, minutes: 120, after: drill.key, params: { test: id }, ...(own && !exams ? { date: [[Time.addDays(today, 21), Time.addDays(own, -7)].sort()[0], Time.addDays(today, 1)].sort()[1], anchorId: `sit:${id}`, anchorDate: own } : { week: afterExams + 3 }) }])] });
        // Registering has a date, so practice results don’t hide it.
        if (!(T?.sittings && plan && plan.status !== 'registered' && T.closes >= today && Time.daysBetween(today, T.closes) <= 45)) continue;
      }
      const sure = uses.length > 0 && uses.every(u => u.c.sure);
      const booked = plan?.status === 'registered', wanted = need === 'required' || booked || plan?.status === 'planned' || chosen;
      const p = { test: id, year: y }, still = st?.some ? uses.map(u => u.t).filter(t => st.open.some((/** @type {any} */ c) => c.id === t.id)) : uses.map(u => u.t);
      // The first short set named something: practise that before a full paper.
      const first = !sum && seen.topics.length && !left(`test-try:${id}`) ? [{ ...drillFor(id, seen, 'first', false), after: `test-try:${id}`, week: 1 }] : [], afterTry = first.length ? first[0].key : `test-try:${id}`;
      if (wanted && own) dated.push(tie('try', { key: `test-try:${id}`, type: 'test-try', params: { test: id } }), tie('timed', { key: `test-timed:${id}@${y}`, type: 'test-timed', params: p }));
      if (wanted && T && !booked && T.closes < today) {
        /* its usual months have gone by: nothing to register for that Altiora can name */
      } else if (wanted && T && !booked && !T.sittings && today >= Time.addDays(T.opens, -30) && today < T.opens) {
        const key = `dates:${id}@${y}`;
        add({ key, area: 'tests', title: `Check when ${name} registration opens`, why: `It usually opens in ${Life.month(T.opens)}, and Altiora has no confirmed date. The official page has the real one.`, short: `It usually opens in ${Life.month(T.opens)}.`,
          claim: { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'Then you can book as soon as it opens.', targetIds: ids, links, change: 'The dates being published.', consequence: 2, time: 3, unlocks: 1, tasks: [{ key, type: 'date-check', text: `Check when ${id} registration opens`, minutes: 5, params: { test: id } }] });
      } else if (wanted && T && today >= Time.addDays(T.opens, -30) && today <= T.sitEnd) {
        const closeIn = Time.daysBetween(today, booked ? own || T.sitFrom : T.closes);   // booked: the sitting is what comes next
        const sits = st?.lost.length ? ` ${joinAnd(st.lost.map((/** @type {any} */ c) => c.name))} asked for an earlier sitting, so ask whether this one counts.` : '';
        add({ key: `test:${id}`, area: 'tests', title: booked ? sum ? `Do one timed ${name} paper` : `Try a short set before the ${id}` : `Register for the ${name}`, why: booked ? `${st?.line ?? 'You’re registered.'} Practice with a clock is what helps now.${sits}` : `${uses.length ? `${names(still)} ${still.length === 1 ? 'asks' : 'ask'} for it. ` : mineOnly}${T.late ? `The usual date has gone. Late registration closes on ${niceDate(T.late)}, and costs extra.` : T.closesSure ? `${T.sittings ? `Registration closes on ${niceDate(T.closes)}.` : st?.register}${T.notOxbridge ? ' Oxford and Cambridge applicants sit in October, so check that your course takes this sitting.' : ''}${planFor}` : T.sittings ? `${T.note}${planFor}` : st?.register ?? ''}`,
          short: booked ? st?.line ?? 'You’re registered. Practise against a clock.' : T.late ? `Late registration closes on ${niceDate(T.late)}, and costs extra.` : T.closesSure ? `Registration closes on ${niceDate(T.closes)}.${T.notOxbridge ? ' Oxford and Cambridge applicants sit in October.' : ''}` : T.sittings ? brief(T.note) : st?.register ?? '',
        claim: T.closesSure ? { kind: 'official', text: 'The closing date is official.' } : sure && !earlier ? { kind: 'typical', text: 'Your courses’ requirement is checked. The months are the usual ones: confirm the date.' } : { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'You can’t apply to a course that requires it without sitting it.', targetIds: ids, links, change: 'Removing the course, or sitting the test.', consequence: 3, time: closeIn <= 21 ? 4 : 3, unlocks: 1,
          tasks: [...(booked ? [] : [{ key: `test-book:${id}@${y}`, type: 'test-book', text: T.sittings ? `Choose a sitting and register for the ${name}` : `Check ${id} booking and book a sitting`, minutes: 20, params: { ...p, until: T.closes }, ...(T.sitting && own ? { date: [Time.addDays(T.closes, -21), Time.addDays(today, 1)].sort()[1], anchorId: `register:${id}`, anchorDate: T.closes } : {}) }]),
            ...(sum ? [] : [tie('try', { key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${name} set`, minutes: 45, params: { test: id } }), ...first,
            tie('timed', { key: `test-timed:${id}@${y}`, type: 'test-timed', text: `Do one timed ${name} paper`, minutes: 120, after: afterTry, params: p })])] });
      } else if (wanted && T && (own || T.sittings ? today >= Time.addDays(own || T.sitFrom, -Road.RULES.test.try[0] - 21) : within(17, 11))) {
        add({ key: `test-prep:${id}`, area: 'tests', stream: 'test-prep', title: sum ? `Do one timed ${name} paper` : `Try a short ${name} set to find your level`, why: `${mineOnly}${T.sitting || own ? `${own ? `You’re planning for ${niceDate(own)}.` : planFor.trim()} A short set now tells you how much practice you need before then.` : T.sittings ? 'No dates are published this far ahead. A short set now tells you how much practice you need.' : `Registration usually opens in ${Life.month(T.opens)}. A short set now tells you how much practice you need before then.`}`, short: own ? `You’re planning for ${niceDate(own)}. See how much practice you need.` : 'A short set shows how much practice you need.',
        claim: own ? { kind: 'student', text: T.sitSure ? 'Your choice of date. The test’s own site lists it.' : 'The date you’re planning for.' } : T.sittings ? { kind: 'altiora', text: 'The sitting is Altiora’s suggestion.' } : { kind: 'typical', text: 'Usual months, not a confirmed date.' }, either: 'You can stop if your list changes.', targetIds: ids, links, change: uses.length ? 'Removing the course.' : 'Deciding you don’t need it.', consequence: 2, time: 2,
          tasks: [tie('try', { key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${name} set, no clock`, minutes: 45, params: { test: id } }), ...first, tie('timed', { key: `test-timed:${id}@${y}`, type: 'test-timed', text: `Do one timed ${name} paper`, minutes: 120, after: afterTry, week: 5, params: p })] });
      } else if (wanted && reason?.id === 'tests' && !sum && !exams) {
        // Early, but it's what they came for: seeing the questions costs one sitting and settles nothing.
        add({ key: `test-prep:${id}`, area: 'tests', stream: 'test-prep', title: `Try a short set to see what the ${name} is like`, why: `A few real questions now show what the ${name} asks, and what to learn first.`,
          short: 'A few real questions show what to learn first.',
        claim: { kind: 'student', text: 'From your test plan.' }, either: 'If the test isn’t for you, you find out early.', targetIds: ids, links, change: 'A test date, or a course that doesn’t need it.', consequence: 3, time: 2, unlocks: 1,
          tasks: [{ key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${name} set, no clock`, minutes: 45, params: { test: id } }] });
      } else if (upTo(Life.RULES.checkRequirements) && !(T && T.sitEnd < today) && !wanted) {
        const inAYear = years === 1, soon = !!T && today >= Time.addDays(T.opens, -45);
        const ck = checkKey(`test-check:${id}`);
        add({ key: ck, area: 'tests', title: `Check whether ${forYear} needs the ${name}`,
          why: uses.length ? `${names(uses.map(u => u.t))} asked for the ${name} for ${cycleEntryYear} entry. ${earlier ? `Nothing here confirms it for ${entryYear}.` : 'That detail still needs checking.'}` : `You’re planning to sit the ${id}.`,
          short: uses.length ? `${some(uses.map(u => u.t))} asked for it for ${cycleEntryYear} entry.` : `You’re planning to sit the ${id}.`,
        claim: uses.length ? claimOf(sure, uses.map(u => u.t)) : { kind: 'student', text: 'From your test plan.' }, either: 'One look can save weeks of preparation you may not need.', targetIds: ids, links,
          change: `The official page confirming the test for ${forYear}.`, consequence: soon ? 3 : 2, time: soon ? 3 : 1,
          tasks: [{ key: ck, type: 'test-check', text: `Check whether ${forYear} needs the ${name}`, minutes: 10, params: p, week: exams ? afterExams : soon ? 0 : 1 },
            ...(inAYear ? [{ key: `test-try:${id}`, type: 'test-try', text: `Try one short official ${name} set, no clock`, minutes: 45, after: ck, week: 6, params: { test: id } }] : [])] });
      }
    }

    /* ─── Exploration and projects ─── */
    const fields = s.fields ?? [];
    const tried = items.filter(i => i.type === 'activity' && i.done);
    const did = tried.map(i => i.params?.activity).filter(Boolean);
    const disliked = (/** @type {string} */ f) => { const l = tried.filter(i => i.params?.field === f && i.outcome); return l.length > 0 && l[l.length - 1].outcome === 'disliked'; };
    // Space things out: a new activity follows the last one after a few weeks, not the same day.
    const rested = !tried.length || Time.daysBetween(since(tried), today) >= RULES.spacingDays;
    const exploring = m == null || (m > 9 && studying);
    const projects = profile.projects ?? [], touched = (/** @type {any} */ p) => [p.startedOn, ...(p.log ?? []).map((/** @type {any} */ x) => x.on), ...items.filter(i => i.params?.project === p.id && i.done).map(i => i.doneOn)].filter(Boolean).sort().pop() ?? '';
    // One project leads: the one worked on last. A second keeps its place and its own next step.
    const going = projects.filter(Projects.active).sort((/** @type {any} */ a, /** @type {any} */ b) => touched(b).localeCompare(touched(a))), project = going[0] ?? null;
    for (const p of going.slice(0, 2)) {
      const n = /** @type {any} */ (Projects.next(p)), just = touched(p) && Time.daysBetween(touched(p), today) < 5 && (p.log ?? []).length > 0;
      const soon = n.date && Time.daysBetween(today, n.date) <= 21, began = p.stage === 'live' || (p.log ?? []).length > 0 || p.stage !== 'idea';
      add({ key: `project:${p.id}`, area: 'projects', title: n.type === 'project-aim' ? `Give “${p.title}” a clear aim` : began ? `Take “${p.title}” one step further` : `Start “${p.title}”`, why: n.why,
        claim: { kind: 'student', text: 'From your own project. No university requires it.' }, either: 'It’s your own work, whatever you apply for. One project taken further teaches more than several begun.', change: 'What you find, or a different aim.', consequence: 2, time: soon ? 2 : 1, unlocks: 0,
        tasks: [{ key: `project:${p.id}:${n.id}`, type: n.type, text: `${p.title}: ${n.text}`, minutes: n.minutes, params: { project: p.id, ...(n.milestone ? { milestone: n.milestone } : {}), ...(n.move ? { move: n.move, round: String(n.round) } : {}) }, ...(exams ? { week: afterExams } : n.date ? { date: [n.date, Time.addDays(today, 1)].sort()[1] } : just ? { week: 1 } : {}) }] });
    }
    // One finished, or put down for a while: going deeper is offered before something new.
    const parkedProject = !project && projects.filter((/** @type {any} */ p) => (p.stage === 'done' && p.endedOn && Time.daysBetween(p.endedOn, today) <= 150) || (p.pausedOn && Time.daysBetween(p.pausedOn, today) >= RULES.waitedDays)).sort((/** @type {any} */ a, /** @type {any} */ b) => (b.endedOn || b.pausedOn).localeCompare(a.endedOn || a.pausedOn))[0];
    const nextKey = parkedProject ? `next:${parkedProject.id}@${parkedProject.endedOn || parkedProject.pausedOn}` : '', resting = !!parkedProject && byKey.get(nextKey)?.outcome === 'rest' && Time.daysBetween(byKey.get(nextKey).doneOn || today, today) < RULES.waitedDays;
    const choosingNext = !!parkedProject && !closed(nextKey) && exploring && studying;
    if (choosingNext) add({ key: nextKey, area: 'projects', title: `Decide what comes after “${parkedProject.title}”`, why: parkedProject.stage === 'done' ? 'You finished it, and what you learned is saved. Taking the same work further is usually worth more than starting from nothing.' : `You put it down on ${niceDate(parkedProject.pausedOn)}. Nothing is lost, and stopping for good is a fair answer.`,
      short: parkedProject.stage === 'done' ? 'Taking it further often beats starting again.' : 'Carry on, change it or stop. Each is a fair answer.',
        claim: { kind: 'student', text: 'From your own project.' }, either: 'Resting is one of the answers.', change: 'What you choose.', consequence: 1, time: 1, tasks: [{ key: nextKey, type: 'project-next', text: `Decide what comes after ${parkedProject.title}`, minutes: 10, params: { project: parkedProject.id, field: parkedProject.field || '' } }] });
    // No subject chosen, but they've said they'd do more of the same one at least twice: something deeper in it beats another pair.
    const likes = (/** @type {string} */ f) => tried.filter(i => i.params?.field === f && i.outcome === 'liked').length;
    const drawn = fields.length || targets.length || items.some(i => i.type === 'reflect' && Time.isOpen(i)) ? '' : Object.keys(Activities.FIELDS).filter(f => likes(f) >= 2 && !disliked(f) && Activities.FIELDS[f].projects.some(p => !items.some(i => i.key === `start:${p.id}` && !Time.isOpen(i)) && !projects.some((/** @type {any} */ x) => x.activity === p.id))).sort((a, b) => likes(b) - likes(a))[0] ?? '';
    if (project || choosingNext || resting) {
      /* the student's own work comes first: nothing unrelated is suggested beside it */
    } else if (!drawn && (reason?.id === 'undecided' || (!fields.length && !targets.length))) {
      // A pair already under way stays the pair. After that: fields not tried yet, leaving out what they disliked.
      const under = items.find(i => i.type === 'reflect' && Time.isOpen(i) && i.key.startsWith('reflect:'))?.key.slice(8).split('+') ?? null;
      const where = (/** @type {string} */ id) => Object.keys(Activities.FIELDS).find(f => Activities.FIELDS[f].activities.some(a => a.id === id)) ?? '';
      const pool = under?.every(where) ? under.map(where) : uniq([...Activities.pair(fields), ...Object.keys(Activities.FIELDS)]).filter(f => !disliked(f) && Activities.next(f, did)).slice(0, 2);
      const acts = pool.map((f, i) => ({ f, a: under ? Activities.FIELDS[f].activities.find(a => a.id === under[i]) : Activities.next(f, did) }));
      const liked = tried.filter(i => i.outcome === 'liked').map(i => Activities.FIELDS[i.params.field]?.label).filter(Boolean);
      if (acts.length === 2 && exploring && (under || rested)) add({ key: 'try-two', area: 'exploration', title: tried.length ? 'Try two more subjects and compare them' : 'Try two subjects and compare them', why: liked.length ? `You said you’d do more ${joinAnd(uniq(liked))}. Trying it beside something else shows whether that holds.` : 'Reading about a subject tells you less than half an hour of doing it. Two short activities give you something real to compare.',
        short: liked.length ? `You liked ${joinAnd(uniq(liked))}. See how it compares.` : 'Half an hour of doing tells you more than reading.',
        claim: { kind: 'altiora', text: 'They aren’t required by any university.' }, either: 'Finding out you dislike something is just as useful.', change: 'Which one you preferred.', consequence: 2, time: 2, unlocks: 1,
        tasks: [...acts.map(({ f, a }, i) => ({ key: `activity:${a.id}`, type: 'activity', text: `${Activities.FIELDS[f].label}: ${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}`, minutes: a.minutes, params: { activity: a.id, field: f }, ...(i ? { after: `activity:${acts[0].a.id}` } : {}) })),
          { key: `reflect:${acts.map(x => x.a.id).join('+')}`, type: 'reflect', text: 'Decide which one you’d do again', minutes: 10, after: `activity:${acts[1].a.id}` }] });
    } else if (exploring && (!(profile.stories > 0) || years == null || years >= 1)) {
      const active = items.find(i => ['activity', 'project-start'].includes(i.type) && Time.isOpen(i));
      // Not again: what they've tried, made, set aside or asked to swap.
      const seenIds = uniq([...did, ...projects.map((/** @type {any} */ p) => p.activity).filter(Boolean), ...items.filter(i => ['activity', 'project-start'].includes(i.type) && (i.done || i.status === 'dismissed' || i.status === 'missed')).map(i => i.params?.activity)]);
      // How large a piece of work fits: the months before applying, and the hours in a week.
      const left = m == null ? 24 : m - 11, weekly = availability.minutes ?? Time.RULES.defaultMinutes, max = left >= 6 && weekly >= 60 ? 2 : left >= 2.5 && weekly >= 45 ? 1 : 0;
      const level = (/** @type {string} */ f) => Projects.levelIn({ field: f, projects, tried, experience: s.experience ?? [] });
      const pick = (/** @type {string} */ f) => Activities.choose({ field: f, level: level(f), done: seenIds, max: Math.max(max, Math.min(level(f), 1)) });
      const f = active ? active.params?.field : rested ? uniq([...fields, ...targets.map(t => t.field), ...(drawn ? [drawn] : [])]).find(x => !disliked(x) && pick(x)) : '';
      const c = active ? Activities.find(active.params?.activity) : f ? pick(f) : null;
      // Grades already in place and nothing tried yet: this is where the time does most.
      const room = !(profile.stories > 0) && targets.length > 0 && targets.every(t => t.grade === 'meets'), sub = f ? (Activities.FIELDS[f]?.label ?? '').toLowerCase() : '';
      const about = { either: 'It costs little and you keep what you make.', claim: { kind: 'altiora', text: 'A suggestion. No university requires it.' }, targetIds: targets.filter(t => t.field === f).map(t => t.id).slice(0, 1), change: 'Adding work you’ve already done.', consequence: profile.stories > 0 || projects.length ? 1 : 2, time: room ? 2 : 1 };
      if (c && f && c.level === 0) add({ ...about, key: `activity:${c.item.id}`, area: 'projects', title: `Try something small in ${sub}`,
        why: tried.some(i => i.params?.field === f) ? `You’ve tried one thing in ${sub}. A different kind of work shows whether it’s the subject you like, or only that task.` : room ? 'Your grades meet what Altiora can compare, and you haven’t saved any experience yet. A small first attempt tells you whether you enjoy the work.' : profile.stories > 0 ? 'You have some experience saved. Something you make yourself shows you whether you enjoy the work.' : 'You haven’t saved any experience yet. A small first attempt tells you whether you enjoy the work, and gives you something true to write about.',
        short: tried.some(i => i.params?.field === f) ? 'Is it the subject you like, or only the last task?' : 'A small first try shows whether you enjoy the work.',
        tasks: [{ key: `activity:${c.item.id}`, type: 'activity', text: c.item.title, minutes: c.item.minutes, params: { activity: c.item.id, field: f }, ...(exams ? { week: afterExams } : { week: 1 }) },
          { key: `activity:${c.item.id}:story`, type: 'story', text: 'Save what you learned to your story bank', minutes: 15, after: `activity:${c.item.id}` }] });
      else if (c && f) add({ ...about, key: `start:${c.item.id}`, area: 'projects', title: `Choose your next project in ${sub}`,
        why: `${level(f) === 2 ? `You’ve already made something substantial in ${sub}, so this one asks more of you.` : projects.length ? 'You’ve finished a project before, so you’re ready for more than a first try.' : `You’ve tried ${sub} and want more of it.`} It would take ${c.item.weeks >= 10 ? 'about a term' : `about ${c.item.weeks} weeks`} at an hour or so a week. Your own idea is just as good.`,
        short: `About ${c.item.weeks >= 10 ? 'a term' : `${c.item.weeks} weeks`}, at an hour or so a week.`,
        tasks: [{ key: `start:${c.item.id}`, type: 'project-start', text: `Look at a project idea: ${c.item.title.charAt(0).toLowerCase()}${c.item.title.slice(1)}`, minutes: 15, params: { activity: c.item.id, field: f }, ...(exams ? { week: afterExams } : { week: 1 }) }] });
    }
    // Once a school year in each field, for a student who has shown interest: places to look, checked by Altiora, with nothing promised about them.
    const eager = fields.concat(targets.map(t => t.field), drawn ? [drawn] : []).find(f => !disliked(f) && (projects.some((/** @type {any} */ p) => p.field === f) || tried.some(i => i.params?.field === f && i.outcome === 'liked')) && (s.opportunities ?? []).some(o => o.fields.includes(f)));
    if (exploring && studying && !exams && eager && !term.isBreak) {
      const k = `opportunity:${eager}:${term.year}`;
      add({ key: k, area: 'exploration', title: `See what’s open to you in ${(Activities.FIELDS[eager]?.label ?? '').toLowerCase()}`, why: 'You’ve shown you like this work. A competition, a lecture or a real research project puts you beside other people who do too.', short: 'Meet other people who like this work.',
        claim: { kind: 'altiora', text: 'No university requires it. Check dates and rules with whoever runs it.' }, either: 'Free ones come first. Skipping all of them is fine.', change: 'What you find.', consequence: 1, time: 1,
        tasks: [{ key: k, type: 'opportunity', text: `Look for one thing to join in ${(Activities.FIELDS[eager]?.label ?? '').toLowerCase()}`, minutes: 20, week: 2, params: { field: eager, until: term.to } }] });
    }

    // Once a term while there's still time to change: is this still the direction?
    const fieldNames = uniq([...fields, ...targets.map(t => t.field)]).map(f => Activities.FIELDS[f]?.label ?? '').filter(Boolean);
    if (exploring && (m == null || m > 14) && fieldNames.length && tried.length && !term.isBreak && since(tried) < term.from && !going.some((/** @type {any} */ p) => fields.includes(p.field))) {   // a project in it is the answer, and it has its own review
      const k = `field:${term.id}`;
      add({ key: k, area: 'exploration', title: `Is ${joinAnd(fieldNames.slice(0, 2))} still what you want?`, why: 'You’ve tried something since you chose it. Checking once a term is cheaper than finding out after you’ve applied.', short: 'Checking once a term beats finding out after you apply.',
        claim: { kind: 'student', text: 'Only you can answer this.' }, either: 'Staying and changing are both good answers.', change: 'Trying something else.', consequence: 2, time: 1,
        tasks: [{ key: k, type: 'field-review', text: `Decide whether ${joinAnd(fieldNames.slice(0, 2))} ${fieldNames.length > 1 ? 'are' : 'is'} still what I want`, minutes: 10, params: { until: term.to } }] });
    }
    if (exploring && term.closing && items.some(i => i.done && i.addedOn < term.from)) {
      const k = `year-story:${term.year}`;
      add({ key: k, area: 'projects', title: 'Save one thing you did this year', why: 'You’ll need real examples when you apply, and details fade. One line now is enough.', short: 'Details fade. One line now is enough.',
        claim: { kind: 'altiora', text: 'No university requires it.' }, either: 'It’s yours whatever you apply for.', change: 'Adding an entry to your story bank.', consequence: 1, time: 2,
        tasks: [{ key: k, type: 'story', text: 'Save one thing you did this year', minutes: 15, params: { until: `${Number(term.year) + 1}-${String((s.startMonth ?? 9) === 1 ? 12 : 9).padStart(2, '0')}-15` } }] });
    }

    /* ─── University choices ─── */
    // A page for that entry year can't exist much earlier than this, so checking waits.
    // A course whose closing date has gone isn't one to check either: whether they applied, and whether it's still possible, come first.
    const open = targets.filter(t => (t.open.length || earlier) && !(life.closing[t.id]?.last && !life.closing[t.id].next)), checkable = upTo(Life.RULES.checkRequirements) && applying;
    if (open.length && checkable) {
      const first = open.slice(0, 3);
      add({ key: 'source', area: 'universities', title: `Check the official page${first.length === 1 ? '' : 's'} for ${forYear}`,
        why: earlier ? `Altiora’s requirements are for ${cycleEntryYear} entry${first.some(t => t.open.length) ? ', and some details aren’t confirmed' : ''}. ${names(first)} could change them for ${entryYear}.`
          : `Some details for ${names(first)} aren’t confirmed yet. Until you check, don’t rule ${first.length === 1 ? 'it' : 'them'} in or out.`,
        short: earlier ? `Requirements could change for ${entryYear}.` : 'Some details aren’t confirmed yet.',
        claim: { kind: first.some(t => t.open.length) ? 'partly' : 'earlier', text: first.some(t => t.open.length) ? 'Partly checked by Altiora.' : `Checked for ${cycleEntryYear} entry.` }, either: 'The official page is the only one that counts.', targetIds: first.map(t => t.id),
        change: `The page publishing its ${forYear} requirements.`, consequence: 2, time: 2, unlocks: 1,
        tasks: first.map((t, i) => ({ key: checkKey(`source:${t.id}`), params: { year: t.entryYear ? String(t.entryYear) : y }, type: 'source-check', text: `Check ${t.name} for ${t.entryYear ? `${t.entryYear} entry` : forYear}`, minutes: 10, targetIds: [t.id], week: Math.min(i, 2),
          requirementIds: t.open.map((/** @type {any} */ r) => r.requirementId) })) });
    }
    const alts = s.alternatives?.list ?? [];
    // Without grades there is nothing to compare, so nothing here may read as if the grades were low.
    const graded = !!profile.predictedGrades, ambitious = graded && targets.length > 0 && targets.every(t => t.grade !== 'meets');
    // The list as a whole, in the words the Shortlist uses for it.
    const review = Assessment.reviewList(targets.filter(t => t.assessment));
    // One comparison at a time: changing the list isn't a reason to compare again the same week.
    const compared = items.filter(i => i.type === 'compare' && i.done);
    if (applying && targets.length && (targets.length === 1 || ambitious || review.needsAlternative) && !(compared.length && Time.daysBetween(since(compared), today) < RULES.spacingDays)) {
      const t = targets.find(x => x.id === s.alternatives?.target?.id) ?? targets[0];
      add({ key: `compare:${targets.map(x => x.id).sort().join(',')}`, stream: 'shortlist', area: 'universities', title: 'Compare a course with different grades',
        why: `${targets.length === 1 && !ambitious ? 'You’ve saved one course.' : review.headline} Keep ${targets.length === 1 ? 'it' : 'them'}, and look at one you’d also be glad to do.${alts.length || !graded ? '' : ` ${s.alternatives?.limit ?? ''}`}`,
        short: targets.length === 1 && !ambitious ? 'You’ve saved one course. Find another you’d be glad to do.' : ambitious ? 'Keep these, and add one closer to your grades.' : 'Two good options are better than one.',
        claim: { kind: 'altiora', text: 'Meeting the grades isn’t the same as an offer.' }, either: 'Two good options are better than one, however your grades go.', targetIds: targets.map(x => x.id).slice(0, 2),
        change: 'Saving a course whose grades you already meet.', consequence: ambitious ? 3 : 2, time: years === 0 ? 3 : 1, unlocks: 0,
        tasks: [{ key: `compare:${targets.map(x => x.id).sort().join(',')}`, type: 'compare', text: `Compare ${t.name} with another course`, minutes: 20, params: { alternatives: alts.map((/** @type {any} */ x) => x.id).join(',') } }] });
    } else if (applying && !targets.length && (years == null || years <= 1 || reason?.id === 'courses' || upTo(Life.RULES.findCourse))) {
      // The list can be empty again after a course was found: looking for the next one is a new step.
      const found = items.filter(i => i.type === 'find-course' && i.done).length;
      add({ key: 'find', area: 'universities', title: `Save one ${fields.length ? `${Activities.FIELDS[fields[0]]?.label.toLowerCase() ?? ''} ` : ''}course you’re curious about`, why: 'You don’t need to decide. One real course shows what universities ask for.', short: 'One real course shows what universities ask for.',
        claim: { kind: 'altiora', text: 'It isn’t required by any university.' }, either: 'You can remove it at any time.',
        change: 'Saving a course.', consequence: 2, time: years === 0 || reason?.id === 'courses' ? 3 : 1, unlocks: 1, tasks: [{ key: found ? `find:${found + 1}` : 'find:first', type: 'find-course', text: 'Find one course you’re curious about', minutes: 20 }] });
    }

    if (within(Life.RULES.visit[0], Life.RULES.visit[1]) && (targets.length || fields.length)) add({ key: `visit:${y}`, area: 'universities', title: 'Go to an open day or online talk', why: 'An open day or a recorded talk tells you things an entry requirement can’t. Many are online and free.', short: 'It shows you what entry requirements can’t.',
        claim: { kind: 'typical', text: 'Dates are on each university’s own site.' }, either: 'It helps you choose between courses with the same grades.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Going to one.', consequence: 1, time: 2,
      tasks: [{ key: `visit:${y}`, type: 'visit', text: 'Go to one open day or online talk', minutes: 60, params: { until: until(Life.RULES.visit[1]) } }] });
    const settleBy = apply.close && Time.addDays(apply.close, -60);
    if (during(Life.addMonths(apply.open || today, -3), settleBy) && !examsOn && targets.length && unsent.length) add({ key: `settle:${y}`, area: 'universities', stream: 'shortlist', title: 'Settle the list you’ll apply to', why: `You have ${targets.length} course${targets.length === 1 ? '' : 's'} saved. ${ambitious ? 'None is clearly within your grades yet, so think about adding one that is.' : targets.length === 1 ? 'Decide whether one is enough.' : 'Decide which you’d really accept a place on.'}`, short: `You have ${targets.length} course${targets.length === 1 ? '' : 's'} saved. ${targets.length === 1 ? 'Decide whether one is enough.' : 'Which would you really accept?'}`,
        claim: { kind: 'typical', text: `Most students settle this before applications open, usually in ${Life.month(apply.open)}.` }, either: 'Everything after this is planned around the list.', targetIds: targets.slice(0, 2).map(t => t.id), change: 'Your answer, or a change to your list.', consequence: 3, time: 2, unlocks: 1,
      tasks: [{ key: `settle:${y}`, type: 'settle-list', text: 'Settle the list I’ll apply to', minutes: 30, params: { until: settleBy } }] });
    const checkBy = apply.close && Time.addDays(apply.close, -20);
    if (during(Life.addMonths(apply.open || today, -1), checkBy) && !examsOn && earlier && unsent.length) add({ key: `final:${y}`, area: 'universities', title: `Check every course page once more for ${forYear}`, why: `${E} entry requirements should be published by now. Pages change between years, and yours is the year that counts.`, short: `Requirements for ${E} should be published by now.`,
        claim: { kind: 'earlier', text: `Altiora’s requirements are for ${cycleEntryYear} entry.` }, either: 'It’s the last check before you apply.', targetIds: unsent.map(t => t.id), change: 'Something on a page being different.', consequence: 3, time: 2, unlocks: 1,
      tasks: [{ key: `final:${y}`, type: 'final-check', text: 'Check each course page once more', minutes: 30, targetIds: unsent.map(t => t.id), params: { until: checkBy } }] });

    /* ─── Applications ─── */
    const appRule = applicationRules();
    const records = s.deadlines?.records ?? [];
    const dates = records.filter((/** @type {any} */ d) => !d.done && ['application', 'own'].includes(d.kind) && !d.round);
    const upcoming = dates.filter((/** @type {any} */ d) => (d.endDate ?? d.date) >= today);
    const school = upcoming.find((/** @type {any} */ d) => d.owner === 'school'), external = upcoming.find((/** @type {any} */ d) => d.owner !== 'school' && (d.kind === 'application' || d.owner === 'university'));
    const preparing = E == null ? years === 0 : during(apply.prep, apply.close);   // from when preparing usually starts, wherever they apply
    if ((preparing && (!targets.length || unsent.length)) || school) {
      const wb = Time.workBack({ school: school?.date ?? null, external: external?.date ?? null, today });
      const anchor = school && (!external || school.date <= external.date) ? school : external;
      const usual = Life.usualApplyDate(s.earlier, E, unsent.map(t => t.id)), written = !calendars.length || apply.writes;
      // No confirmed date yet: prepare for the usual month, without calling it a deadline.
      if (!wb.binding && targets.length && !dates.length && written && today < (usual ?? apply.close)) add({ key: `apply:${y}`, area: 'applications', title: 'Start preparing your application', about: 'Your application', why: `${usual ? `The date is usually in ${Life.month(usual)}, and yours isn’t confirmed.` : `Applications usually close by ${Life.month(apply.close)}, and your dates aren’t confirmed.`} A reference and a draft take weeks, so they can’t wait for it.`, short: `${usual ? `It’s usually due in ${Life.month(usual)}` : `Applications usually close by ${Life.month(apply.close)}`}. References take weeks.`,
        claim: { kind: 'typical', text: 'The usual time of year. Not a deadline.' }, either: 'References and drafts take longer than they look.', targetIds: unsent.slice(0, 2).map(t => t.id), change: 'Adding the real date: these steps then move to fit it.', consequence: 3, time: 3, unlocks: 1,
        tasks: Time.RULES.leads.map((x, i) => ({ key: `apply:${y}:${x.id}`, type: x.id, title: LEAD_TITLES[x.id], text: x.text, minutes: x.minutes, week: i * 2, ...(i ? { after: `apply:${y}:${Time.RULES.leads[i - 1].id}` } : {}) })) });
      if (wb.binding && anchor) {
        const late = wb.compressed ? ' Some usual steps are already behind you, so the rest are closer together.' : '';
        add({ key: `apply:${entryYear ?? 'any'}`, area: 'applications', title: `Get ready for ${anchor.title}`, about: `${anchor.title}: ${niceDate(wb.binding)}`, why: `${anchor.owner === 'school' ? 'Your school’s date' : 'The date'} is ${niceDate(wb.binding)}.${anchor.owner === 'school' ? ' It comes before the university’s, so it’s the one to plan from.' : ''}${late}${wb.feasible ? '' : ' There may not be room for every step. Tell whoever handles applications at your school today.'}`,
          short: `${anchor.title}: ${niceDate(wb.binding)}.${wb.feasible ? '' : ' Time is short, so tell your school today.'}`,
        claim: { kind: anchor.sourceType === 'official' ? 'official' : 'student', text: anchor.sourceType === 'official' ? `Official date, checked ${anchor.lastChecked}.` : 'You entered this date.' }, either: 'References and drafts take longer than they look.',
          targetIds: anchor.targets.map((/** @type {any} */ t) => t.id), change: 'The date changing.', consequence: 3, time: Time.daysBetween(today, wb.binding) <= 14 || wb.compressed ? 4 : Time.daysBetween(today, wb.binding) <= 42 ? 3 : 2, unlocks: 1,   // behind already counts as close
          tasks: (written ? wb.steps : wb.steps.filter(x => !['reference', 'draft', 'review'].includes(x.id))).map(x => ({ key: `apply:${entryYear ?? 'any'}:${x.id}`, type: x.id, title: LEAD_TITLES[x.id], text: x.text, minutes: x.minutes, date: x.date, anchorId: anchor.id, anchorDate: wb.binding, params: { ideal: x.ideal, missed: x.missed ? 'yes' : '' } })) });
      }
      // The course that closed first last year comes first.
      const about = (/** @type {any} */ t) => Life.lastYearDate(s.earlier, E, t.id);
      const noDate = targets.filter(t => unsent.some(u => u.id === t.id) && !dates.some((/** @type {any} */ d) => d.targets.some((/** @type {any} */ x) => x.id === t.id) && d.owner !== 'school')).sort((a, b) => (about(a)?.about ?? '9').localeCompare(about(b)?.about ?? '9')), was = noDate.length ? about(noDate[0]) : null, close = !!was && was.about >= today && Time.daysBetween(today, was.about) <= 28, dc = `date-check:${y}:${noDate[0]?.country ?? 'UK'}`;
      if (!external && noDate.length && !dates.some((/** @type {any} */ d) => d.owner === 'university' && !d.targets.length)) add({ key: dc, area: 'applications', title: 'Find the university’s closing date', why: `${was ? `For ${was.forYear} entry, ${noDate[0].name} closed on ${niceDate(was.was)}. ${was.about < today ? 'If yours was the same, it may have passed, so check today.' : close ? 'If yours is the same, there isn’t long, so check today.' : 'Yours isn’t confirmed.'}` : `Altiora has no confirmed date for ${names(noDate.slice(0, 2))}. ${usualLine(noDate[0].country)}`}${school ? ' Your school’s date stays in the plan.' : ''}`,
        short: was ? `For ${was.forYear} entry it closed on ${niceDate(was.was)}.${was.about < today ? ' Yours may have passed, so check today.' : close ? ' Check today.' : ''}` : `There’s no confirmed date for ${names(noDate.slice(0, 1))} yet.`,
        claim: { kind: 'unknown', text: 'Not known. Altiora won’t guess it.' }, either: 'Everything else is planned back from it.', targetIds: noDate.slice(0, 2).map(t => t.id), change: 'Adding the date.', consequence: 3, time: close ? 5 : 3, unlocks: 1,
        tasks: [{ key: dc, type: 'date-check', text: `Find the closing date for ${noDate[0].name}`, minutes: 10 }] });
      if (!school && preparing && (E == null || today <= Time.addDays(apply.close, -30))) add({ key: 'ask-school', area: 'applications', title: 'Ask your school for its own date', why: 'Schools often need applications and references earlier than universities do. Altiora can’t know yours.', short: 'Schools often need applications before universities do.',
        claim: { kind: 'unknown', text: 'Only your school knows it.' },
        either: 'It can be the date that matters most.', change: 'Adding your school’s date.', consequence: 3, time: 3, unlocks: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask your school for its application date', minutes: 5 }] });
    } else if ((years === 1 || (years === 0 && today < apply.prep)) && targets.length && !examsOn && !closed('ask-school')) {
      add({ key: 'ask-school', area: 'applications', title: 'Ask how your school handles applications', why: `${apply.open ? `Applications usually open in ${Life.month(apply.open)}` : 'You apply next year'}. Knowing who writes references, and when, saves a rush later.`, short: 'Knowing who writes references saves a rush later.',
        claim: { kind: 'unknown', text: 'Only your school knows it.' }, either: 'It takes one question.',
        change: 'Adding your school’s date.', consequence: 1, time: 1, tasks: [{ key: 'ask-school', type: 'ask-school', text: 'Ask who handles university applications', minutes: 5, week: 7 }] });
    }
    // A date that has passed is a question first (lifecycle.js). It becomes a step only once they say that they missed it,
    // and the step is what can still be done: asking, then what else is open. The date itself is never the task.
    const missed = life.missed, openTo = (/** @type {string} */ id) => life.closing[id]?.next ?? '', stillOpen = unsent.filter(t => openTo(t.id)).sort((a, b) => openTo(a.id).localeCompare(openTo(b.id)));
    for (const d of missed.slice(-1)) {
      const hit = unsent.filter(t => d.covers.includes(t.id)), bySchool = d.owner === 'school', next = hit.map(t => openTo(t.id)).filter(Boolean).sort()[0], others = stillOpen.filter(t => !hit.includes(t)), country = hit[0]?.country ?? '', usual = country && calendars.length ? Life.calendarFor(country, profile.qualificationSystem, E ?? 0) : null;
      const was = `${bySchool ? 'Your school’s date' : 'The date'} was ${niceDate(d.date)}.`;
      const also = next ? `The university’s is ${niceDate(next)}, so there may still be time.` : others.length ? `${joinAnd(others.slice(0, 2).map(t => t.name))} ${others.length === 1 ? 'is' : 'are'} still open${others.length > 2 ? ', with others' : ''}: ${others.length === 1 ? 'the date is' : 'the first date is'} ${niceDate(openTo(others[0].id))}.` : usual && today < usual.close ? `Other courses may still be open. ${usualLine(country)}` : usual?.late ?? '';
      add({ key: `missed:${d.id}`, area: 'applications', title: bySchool ? 'Ask your school if it can still help' : `Ask if ${hit.length === 1 ? hit[0].name : hit.length ? 'your courses' : 'they'} still take${hit.length === 1 ? 's' : ''} applications`, why: `${was} ${also}${also ? ' ' : ''}Only ${bySchool ? 'your school' : 'the university'} can say what’s possible now.`,
        short: next ? `The university’s date is ${niceDate(next)}, so ask today.` : others.length ? `${was} ${others[0].name} is still open.` : `${was} Only ${bySchool ? 'your school' : 'the university'} can say what’s possible.`,
        claim: { kind: d.sourceType === 'official' ? 'official' : 'student', text: d.sourceType === 'official' ? 'The original official date.' : 'You entered this date.' }, either: others.length ? 'The others don’t wait for this answer.' : 'Options shrink with time.', targetIds: hit.map(t => t.id), change: 'Saying that you’ve applied.',
        // Where other courses are still open, those come first: this one has gone, and they haven't.
        consequence: 3, time: others.length && !next ? 2 : Time.daysBetween(d.endDate ?? d.date, today) > Life.RULES.missedLeads ? 3 : 5, tasks: [{ key: `missed:${d.id}`, type: 'missed-date', text: bySchool ? 'Ask my school what it can still do' : 'Ask what’s still possible', minutes: 15, date: today, params: { deadline: d.id, ...(bySchool ? { owner: 'school' } : {}) } }] });
    }
    appRule();
    if (E != null && !life.facts.started) finalYear();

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
    // Sending comes after what has to be ready first. In the last days it comes before: what isn't perfect goes as it is.
    const send = all.findIndex(c => c.key.startsWith('submit:')), ready = all.findIndex(c => c.key.startsWith('apply:') && c.tasks.some(t => ['reference', 'draft', 'review'].includes(t.type) && !closed(t.key)));
    if (send >= 0 && ready >= 0) {
      const by = all[send].tasks[0].anchorDate, last = !!by && Time.daysBetween(today, by) <= 3, [a, b] = last ? [send, ready] : [ready, send];
      if (a > b) all.splice(b, 0, ...all.splice(a, 1));
    }
    /** @type {Candidate[]} */ const now = [];
    const inExams = (!!exams && exams.from <= today) || examsOn;
    const max = inExams ? 1 : RULES.max;   // during exams, one thing at most
    // Work nobody set waits while exams are near, or when there's an hour a week and something else needs it.
    const light = (availability.minutes ?? Time.RULES.defaultMinutes) <= RULES.lightMinutes, own = (/** @type {Candidate} */ c) => ['projects', 'exploration'].includes(c.area) && c.points.time < 3;
    // One piece of work on grades at a time. A cause the student named beats a general review, which waits for it.
    const cause = sign && Time.daysBetween(sign.date, today) <= 2 * RULES.followUpDays && !((trendOf(s, sign.subject)?.steps ?? 0) > 0) ? all.find(c => c.key.startsWith('fix:')) : null, begun = items.some(i => i.key.startsWith(`${rv}:`) && (i.done || i.started)) && inReview, general = (/** @type {Candidate} */ c) => !!cause && !begun && c.area === 'academics' && (c.key === rv || c.key.startsWith('keep:'));
    const needed = all.filter(c => !own(c)), held = (/** @type {Candidate} */ c) => general(c) || (own(c) && (exams ? needed.length > 0 || inExams : light && uniq(needed.map(x => x.area)).length > 1));
    for (const c of all) {
      if (now.length === max) break;
      if (held(c)) continue;
      const same = now.find(x => x.area === c.area);
      const other = all.find(x => !now.includes(x) && !now.some(n => n.area === x.area));
      if (same && other && c.score - other.score < RULES.dominates) continue;
      now.push(c);
    }
    for (const c of all) if (now.length < max && !now.includes(c) && !held(c) && !now.some(n => n.area === c.area)) now.push(c);
    // Until the first step is done, what the student came for has a place in the first three. It never takes one with a date.
    const fits = (/** @type {Candidate} */ c) => c.points.reason > 0, fresh = !!reason && !!CAME[/** @type {keyof typeof CAME} */ (reason.id)] && !items.some(i => i.done);
    if (fresh && max > 1 && !now.some(fits)) {
      const mine = all.find(c => fits(c) && !held(c)), out = now.length < max ? null : [...now].reverse().find(c => c.points.time < 3);
      if (mine && out !== undefined) { if (out) now.splice(now.indexOf(out), 1); now.push(mine); }
    }
    now.sort((a, b) => all.indexOf(a) - all.indexOf(b));
    const came = fresh && now.length && !fits(now[0]) ? cameFor() : null;
    const rest = all.filter(c => !now.includes(c));
    const waits = rest.map(c => ({ key: c.key, title: c.title, why: waitWhy(c) }));
    const waiting = items.filter(i => parked(i.key) && (unsent.length || !['date-check', 'ask-school', 'reference'].includes(i.type))).map(i => ({ id: i.id, key: i.key, text: i.text, outcome: i.outcome, type: i.type, on: i.dueDate })).sort((a, b) => a.on.localeCompare(b.on));
    const wanted = [...now, ...rest].slice(0, RULES.planned).flatMap(c => c.tasks.map(t => ({ ...t, origin: 'altiora', status: 'open', priorityKey: c.key, priorityTitle: c.about })));
    return { now, waits, all, first: now.map(c => c.tasks.find(t => !closed(t.key))?.key ?? ''), wanted: dedupe(wanted), roadmap: roadmap(), known: [...dated, ...all.flatMap(c => c.tasks)], valid: new Set([...dated.map(t => t.key), ...all.flatMap(c => c.tasks.map(t => t.key)), ...waiting.map(i => i.key)]), areas: areas(), summary: summary(), notice: notice(), came, exams, life, waiting, quiet: now.length ? null : quietly() };

    // The same facts, further ahead: the steps between now and starting, and the dates the plan may not be ready for.
    function roadmap() {
      const about = testIds.map(id => ({ id, name: testNames[id], need: needOf(id), timing: life.timings[id], stage: life.tests[id]?.unsure ? 'ask' : life.tests[id]?.some ? '' : life.tests[id]?.stage ?? '', targetIds: uniq((tests.get(id) ?? []).map(u => u.t.id)) }))
        .filter(t => tests.has(t.id) || plans.some((/** @type {any} */ p) => p.test === t.id && isChosen(p)));
      const r = Road.build({ today, startMonth: s.startMonth ?? 9, entryYear: E, profile, targets: inPlay, fields: s.fields, items, life, tests: about, deadlines: s.deadlines, earlier: s.earlier, interviews: s.interviews ?? [], focus: gapSubjects });
      return { ...r, risks: Road.risks({ today, entryYear: E, deadlines: s.deadlines, items, availability, life, profile, tight: r.tight }) };
    }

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
          // A course whose date has gone can't be sent to, unless they found out that it can.
          const late = (/** @type {any} */ t) => missed.some((/** @type {any} */ x) => byKey.get(`missed:${x.id}`)?.outcome === 'possible' && x.covers.includes(t.id)), any = items.some(i => ['next-route', 'late-options'].includes(i.type) && i.outcome === 'late' && i.params?.year === y);
          const mine = unsent.filter(t => t.country === country && (known(t) || !life.closing[t.id]?.last || late(t) || any)).sort((a, b) => (known(a)?.date ?? '9').localeCompare(known(b)?.date ?? '9')), one = country === 'UK' ? null : mine[0], group = one ? [one] : mine;
          if (!mine.length) continue;
          const d = known(group[0]), cal = Life.calendarFor(country, profile.qualificationSystem, E), stillOpen = any || group.some(late);
          const readyToSend = d ? Time.daysBetween(today, d.date) <= 28 : stillOpen || (during([cal.open, Time.addDays(cal.close, -75)].sort()[1], cal.close) && answers[`applied:${country}:${E}`]?.value !== 'no');
          if (!readyToSend) continue;
          const days = d ? Time.daysBetween(today, d.date) : null, k = `submit:${y}:${one ? one.id : country}`;
          add({ key: k, area: 'applications', stream: 'submission', title: one ? `Send your application to ${one.name}` : `Send your UK application`, why: d ? `It closes on ${niceDate(d.date)}. Aim to send it a few days before.` : stillOpen ? 'You’re applying where it’s still open, so send it soon. Places can go.' : `Altiora has no confirmed closing date for it. ${usualLine(country)}`, short: d ? `It closes on ${niceDate(d.date)}. Send it a few days early.` : stillOpen ? 'Send it soon. Places can go.' : 'Its closing date isn’t confirmed.',
        claim: d?.official ? { kind: 'official', text: 'Official date.' } : d ? { kind: 'student', text: 'You entered this date.' } : { kind: 'typical', text: 'Usual time of year, not a confirmed date.' }, either: 'Nothing else counts until it’s sent.', targetIds: group.map(t => t.id), change: 'Recording that it’s sent.', consequence: 3, time: days != null && days <= 10 ? 4 : 3, unlocks: 1,
            tasks: [{ key: k, type: 'submit', text: one ? `Send my application to ${one.name}` : 'Send my UK application', minutes: 30, targetIds: group.map(t => t.id), ...(d ? { date: [Time.addDays(d.date, -3), today].sort()[1], anchorId: d.id, anchorDate: d.date } : {}) }] });
        }
        if (life.predicts && !resultsFirst && during(Time.addDays(apply.open || today, -45), Life.addMonths(apply.open || today, 2)) && targets.length && !term.isBreak && !examsOn) add({ key: `predicted:${y}`, area: 'applications', title: 'Confirm your predicted grades', why: 'Universities see the grades your school predicts. Knowing them before you settle your list avoids a surprise.', short: 'Universities see them, so know them before you settle your list.',
        claim: { kind: 'unknown', text: 'Your school decides when, and what evidence counts.' }, either: 'You can still show new evidence if you ask early.', targetIds: targets.slice(0, 1).map(t => t.id), change: 'Adding the grades your school gives.', consequence: 2, time: 2, unlocks: 1,
          tasks: [{ key: `apply:${y}:predicted`, type: 'predicted', text: 'Confirm your predicted grades with your school', minutes: 10, params: { until: Life.addMonths(apply.open, 2) } }] });
        if (during(Life.addMonths(apply.prep || today, -3), Time.addDays(apply.prep || today, -1)) && apply.writes && !examsOn && unsent.length) add({ key: `notes:${y}`, area: 'applications', title: 'Start rough notes for your application', why: `Applications usually open in ${Life.month(apply.open)}. Notes made slowly now are easier than a draft made in a week.`, short: 'Notes now are easier than a draft in a week.',
        claim: { kind: 'altiora', text: 'Not required. It makes the draft easier.' }, either: 'You’ll use them for interviews too.', targetIds: unsent.slice(0, 1).map(t => t.id), change: 'Having a draft already.', consequence: 2, time: 1,
          tasks: [{ key: `notes:${y}`, type: 'notes', text: 'Write rough notes for my application', minutes: 30, params: { until: Time.addDays(apply.prep, -1) } }] });
        const calls = sent.filter(t => (s.interviews ?? []).includes(t.id) && !s.journey?.applications?.[t.id]?.decision);
        if (calls.length && !accepted.length && !examsOn && !examsDone) add({ key: `interview:${y}`, area: 'applications', stream: 'selection', title: `Prepare for ${calls.length === 1 ? `${calls[0].name}’s interview` : 'interviews'}`, why: `${names(calls.slice(0, 2))} ${calls.length === 1 ? 'interviews' : 'interview'} some applicants. You may not be asked, and talking about your subject helps either way.`, short: 'You may not be asked, but it’s good practice either way.',
        claim: { kind: 'official', text: 'Interview details come from each course’s own page.' }, either: 'Explaining an idea aloud is also revision.', targetIds: calls.map(t => t.id), change: 'Recording an answer.', consequence: 2, time: 3,
          tasks: [{ key: `interview:${y}:check`, type: 'interview-check', text: `Find out how ${calls[0].name} interviews`, minutes: 15, targetIds: [calls[0].id] }, { key: `interview:${y}:practise`, type: 'interview-practise', text: 'Answer one interview question aloud', minutes: 20, after: `interview:${y}:check` }] });
        for (const t of offers.filter(o => s.journey?.applications?.[o.id]?.reply !== 'declined' && !(result && accepted.length)).slice(0, 3)) add({ key: `conditions:${t.id}`, area: 'applications', stream: 'offers', title: `Write down what ${t.name}’s offer needs`, why: 'The offer itself is the only place with your real conditions and your reply date.', short: 'Only the offer has your real conditions and reply date.', claim, either: 'It tells you exactly what your exams are for.', targetIds: [t.id], change: 'The university changing it.', consequence: 3, time: 4, unlocks: 1,
          tasks: [{ key: `conditions:${t.id}`, type: 'offer-conditions', text: `Write down what ${t.name}’s offer asks for`, minutes: 10, targetIds: [t.id] }] });
        if (offers.length > 1 && !accepted.length) add({ key: `offers:${offers.map(t => t.id).sort().join(',')}`, area: 'universities', stream: 'offers', title: 'Compare your offers', why: `You have ${offers.length} offers. The best one is the place you’d be glad to go, with conditions you can meet.`, short: `You have ${offers.length} offers. Where would you be glad to go?`, claim, either: 'You’ll be ready when a reply is due.', targetIds: offers.map(t => t.id), change: 'Accepting one.', consequence: 3, time: 2,
          tasks: [{ key: `offers:${offers.map(t => t.id).sort().join(',')}`, type: 'compare-offers', text: 'Compare my offers', minutes: 30, targetIds: offers.map(t => t.id) }] });
        const refused = sent.length > 0 && !offers.length && !life.facts.waitingFor.length;
        const told = Object.keys(answers).some(k => k.startsWith('applied:') && k.endsWith(`:${E}`)), late = uniq((sent.length ? sent : targets).map(t => Life.calendarFor(t.country, profile.qualificationSystem, E).late)).filter(Boolean).slice(0, 2).join(' ');
        // They asked and it's closed, and nothing else on the list is open.
        const shut = missed.length > 0 && !stillOpen.length && !sent.length && missed.every((/** @type {any} */ d) => byKey.get(`missed:${d.id}`)?.outcome === 'closed');
        const waitForExams = examsOn && result !== 'missed';   // a decision about next year keeps until the last exam
        if (!waitForExams && !life.facts.elsewhere && (refused || (result === 'missed' && !(accepted.length === 0 && offers.length)) || (life.facts.needsRoute && (told || result)) || shut)) add({ key: `route:${y}`, area: 'applications', stream: 'offers', title: 'Work out your next route', why: `${result === 'missed' && accepted.length ? 'Your results are below your offer. Call the university first: only it can say what happens now.' : result ? 'You have your results and no place recorded. That leaves more than one route, and none is a failure.' : refused ? 'None of your applications led to a place. There are usually other routes, and your school can help you see them.' : 'You haven’t recorded an application this year. Something may still be open, or next year may suit you better.'}${late ? ` ${late}` : ''}`, short: result === 'missed' && accepted.length ? 'Call the university first. Only it can say what happens now.' : result ? (late ? brief(late) : 'There’s more than one route from here.') : refused ? 'There are usually other routes.' : 'Something may still be open, or next year may suit you better.',
        claim: { kind: 'unknown', text: 'Altiora doesn’t know what is still open. Official pages do.' }, either: 'Every route is easier to take early.', targetIds: [], change: 'What you decide.', consequence: 3, time: result ? 4 : missed.length && !stillOpen.length ? 5 : 3, unlocks: 1,
          tasks: [{ key: `route:${y}`, type: 'next-route', text: 'Find out what’s still open to me', minutes: 30, params: { year: y } }] });
        // They haven't said whether they applied. What can still be done is worth knowing either way.
        else if (!examsOn && !life.facts.elsewhere && life.facts.needsRoute && !told && today > Time.addDays(apply.close, 7)) add({ key: `options:${y}`, area: 'applications', stream: 'offers', title: 'Know what’s still open if you haven’t applied', why: `Altiora doesn’t know whether you applied, and you don’t have to say. If you didn’t, there are still routes this year and next.${late ? ` ${late}` : ''}`, short: 'There are still routes this year and next.',
        claim: { kind: 'unknown', text: 'Altiora doesn’t know what is still open. Official pages do.' }, either: 'If you did apply, one tap says so and this goes away.', targetIds: unsent.map(t => t.id), change: 'Saying whether you applied.', consequence: 2, time: 3, unlocks: 1,
          tasks: [{ key: `options:${y}`, type: 'late-options', text: 'Say where things stand, or see what’s still open', minutes: 15, params: { year: y } }] });
        /** Finished at least this many days ago. @param {string} key @param {number} n */
        const since = (key, n) => { const i = byKey.get(key); return !!i?.done && Time.daysBetween(i.doneOn ?? i.dueDate, today) >= n; };
        // Between a place and the first day: one thing at a time, in the order the dates usually come.
        const place = accepted[0]?.university ?? accepted[0]?.name ?? '', from = result === 'met' ? 7 : 4;
        if (accepted.length && result !== 'missed' && m != null && !examsOn) {
          const step = (/** @type {string} */ id, /** @type {number} */ at, /** @type {string} */ title, /** @type {string} */ why, /** @type {string} */ text, /** @type {number} */ minutes) => { if (m <= Math.min(from, at)) add({ key: `enrol:${y}:${id}`, area: 'applications', stream: 'enrolment', title, why, claim: { kind: 'unknown', text: 'Your university has the dates. Altiora doesn’t.' }, either: 'Early is easier than urgent.', targetIds: accepted.map(t => t.id), change: 'What the university sends you.', consequence: 3, time: m <= 2.5 ? 3 : 2, tasks: [{ key: `enrol:${y}:${id}`, type: 'enrol', text, minutes }] }); };
          step('list', 7, `Get ready to start at ${place}`, 'Housing, money and documents each have their own date, and the university sends them.', 'List what I need before I start', 30);
          step('housing', 5, 'Sort out where you’ll live', 'Housing usually has the earliest date of all, and it can close before results.', 'Find out how housing works, and its date', 20);
          step('money', 4, 'Work out how it will be paid for', 'Fees, loans and scholarships each have their own form. Doing this with your family now avoids a surprise.', 'List what it costs and who pays by when', 30);
          step('documents', 2.8, 'Get your documents ready', 'Universities ask for proof of who you are and what you got. If you’re moving country, a visa takes weeks.', 'Gather my documents, and check whether I need a visa', 30);
          step('first-week', 1.4, 'Look at your first week', 'Knowing where to be on the first day makes the rest of it easier.', 'Find my first-week timetable and one thing I’d like to join', 15);
          // A long gap since the last exam: what helps then isn't a form.
          if (examsDone && m > 1.5 && m <= 8 && Time.daysBetween(finals?.to ?? today, today) > 100) add({ key: `bridge:${y}`, area: 'academics', stream: 'enrolment', title: 'Keep one subject warm', why: 'It’s been a while since your exams. The first weeks go better if the basics are still there.', short: 'The first weeks go better with the basics fresh.',
        claim: { kind: 'altiora', text: 'Not required. It makes the first weeks easier.' }, either: 'An hour a week is plenty.', targetIds: accepted.map(t => t.id), change: 'Your university sending its own preparation.', consequence: 1, time: 2,
            tasks: [{ key: `bridge:${y}:one`, type: 'practice', text: 'Go back over one topic your course starts with', minutes: 45 }, ...(since(`bridge:${y}:one`, 35) ? [{ key: `bridge:${y}:two`, type: 'practice', text: 'Do the same with a second topic', minutes: 45 }] : [])] });
        }
        // A year between school and university is time to use, not a gap to explain.
        if (examsDone && finals && finals.year < E && (result || today > finals.results[1]) && m != null && m > 5) add({ key: `year:${y}`, area: 'projects', stream: 'enrolment', title: 'Decide what this year is for', why: `You start in ${E}, so you have most of a year. Work, study, travel and rest are all good answers. Drifting is the only one people regret.`, short: `You start in ${E}. One clear aim is enough.`,
        claim: { kind: 'altiora', text: 'Your choice. No university requires a plan.' }, either: 'One clear aim is enough.', change: 'Changing your mind.', consequence: 2, time: 2,
          tasks: [{ key: `year:${y}:plan`, type: 'year-plan', text: 'Write down what I want from this year', minutes: 20 }, ...(since(`year:${y}:plan`, 84) ? [{ key: `year:${y}:look`, type: 'year-plan', text: 'Look back at what I wanted from this year', minutes: 15 }] : [])] });
      };
    }

    // Final exams, results and what they lead to. None of it depends on whether the student applied, or has said so.
    function finalYear() {
      if (!finals) return;
      const x = finals.year, to = Time.daysBetween(today, finals.from), hold = accepted.length ? accepted : offers, targetIds = hold.map(t => t.id);
      const sure = life.milestones.find(l => l.id === 'exams')?.sure === 'student', check = byKey.get(`exams:${x}:check`), typical = sure ? { kind: 'student', text: 'From the exam dates you added.' } : { kind: 'typical', text: 'Usual months. Your exam timetable has the real dates.' };
      const start = sure ? `They start on ${niceDate(finals.from)}.` : `They usually start in ${Life.month(finals.from)}.`;
      const depends = hold.length ? 'Your offer depends on them.' : resultsFirst ? 'You apply with these results.' : 'They count wherever you go next.';
      if (to > 0 && to <= 130) add({ key: `exams:${x}`, area: 'academics', stream: 'finals', title: 'Plan your final exams', why: `${start} ${depends}`, claim: typical, either: 'A plan made now is lighter than one made in the last month.', targetIds, change: 'Your timetable.', consequence: 3, time: to <= 75 ? 3 : 2,
        tasks: [{ key: `exams:${x}:plan`, type: 'exam-plan', text: 'Plan my revision, paper by paper', minutes: 40, params: { until: finals.from } }, ...(inReview || all.some(c => c.key === rv) ? [] : [{ key: `exams:${x}:paper`, type: 'practice', text: 'Do one past paper on my weakest topic', minutes: 90, after: `exams:${x}:plan`, week: 3, params: { until: finals.to } }])] });
      if (to > 0 && to <= 90 && !sure) add({ key: `exams:${x}:dates`, area: 'applications', stream: 'finals', title: 'Put your exam dates in the plan', why: 'Altiora only knows the usual months. With your own dates, it keeps those weeks clear.', short: 'Altiora will then keep those weeks clear.',
        claim: typical, either: 'Nothing will be suggested on top of an exam.', targetIds, change: 'Adding the dates.', consequence: 2, time: to <= 60 ? 3 : 2, tasks: [{ key: `exams:${x}:dates`, type: 'exam-dates', text: 'Add my exam dates', minutes: 5, params: { until: finals.from } }] });
      if (to > 7 && to <= 60) add({ key: `exams:${x}:check`, area: 'academics', stream: 'finals', title: 'Check that your revision plan is working', why: `There are about ${Math.round(to / 7)} weeks until your exams${sure ? '' : ' usually'} start. It’s still early enough to change the plan.`, claim: typical, either: 'A plan you don’t follow is worth changing, not feeling bad about.', targetIds, change: 'Your answer.', consequence: 3, time: 3, unlocks: 1,
        tasks: [{ key: `exams:${x}:check`, type: 'exam-check', text: 'Check whether my revision plan is working', minutes: 10, params: { until: finals.from } }] });
      if (to > 3 && check?.done && check.outcome === 'behind') add({ key: `exams:${x}:less`, area: 'academics', stream: 'finals', title: 'Make a smaller plan for the weeks left', why: 'You said you’re behind. A shorter plan for the topics worth most marks beats a full one you can’t finish.', short: 'Start with the topics worth most marks.',
        claim: { kind: 'student', text: 'From your own answer.' }, either: 'It’s your plan, so it can shrink.', targetIds, change: 'Catching up.', consequence: 3, time: 4,
        tasks: [{ key: `exams:${x}:less`, type: 'exam-plan', text: 'Cut my plan down to what’s worth most', minutes: 25, params: { until: finals.from } }] });
      if (to > 5 && to <= 40) add({ key: `exams:${x}:timed`, area: 'academics', stream: 'finals', title: 'Sit one full paper to time', why: 'Timing goes wrong more often than knowledge in the last month, and it’s easy to fix once you’ve seen it.', short: 'Timing is easy to fix once you’ve seen it.',
        claim: { kind: 'altiora', text: 'A suggestion, not a requirement.' }, either: 'It shows you what the day will feel like.', targetIds, change: 'Your teacher suggesting something else.', consequence: 2, time: 3,
        tasks: [{ key: `exams:${x}:timed`, type: 'practice', text: 'Do one full past paper to time, then mark it', minutes: 120, params: { until: finals.from } }] });
      if (today >= Time.addDays(finals.to, -14) && !life.facts.resultsDue && !result) add({ key: `results:${x}`, area: 'applications', stream: 'finals', title: 'Get ready for results day', why: `Results ${comeOut}${resultsFirst ? ', and you apply after that' : ''}. ${hold.length ? 'Knowing who to call matters most if they’re not what you expected.' : 'Deciding calmly now is easier than deciding on the day.'}`, claim: finals.day ? { kind: 'student', text: 'From the results day you added.' } : { kind: 'typical', text: 'Your exam board sets the date.' }, either: 'You can enjoy the time before it.', targetIds, change: 'Recording your results.', consequence: 2, time: 2,
        tasks: [{ key: `results:${x}`, type: 'results-check', text: 'Find out how and when I get my results', minutes: 10, params: { until: finals.results[1] } }, ...(examsDone ? [{ key: `results:${x}:ifs`, type: 'results-plan', text: 'Decide what I’d do with each result', minutes: 20, after: `results:${x}`, params: { until: finals.results[1] } }] : [])] });
      // They have said the results aren't in. Preparing is over: what helps now is finding them.
      if (life.facts.resultsDue && life.facts.noResults) add({ key: `results:${x}:find`, area: 'applications', stream: 'finals', title: 'Find out where your results are', why: `${finals.day ? `Your results day was ${niceDate(finals.day)}.` : `Results ${comeOut}.`} Your school can say whether yours are out, and how you get them.${hold.length ? ' Your offer depends on them.' : resultsFirst ? ' You apply with them.' : ''}`, short: 'Your school can say whether they’re out, and how you get them.',
        claim: { kind: 'unknown', text: 'Altiora doesn’t know whether they’re out.' }, either: 'It takes one message.', targetIds, change: 'Recording your results.', consequence: 3, time: 5, unlocks: 2,
        tasks: [{ key: `results:${x}:find`, type: 'results-help', text: 'Ask my school where my results are', minutes: 10, date: today }] });
    }
    // "UK applications usually close by January 2028."
    function usualLine(/** @type {string} */ country) {
      if (E == null) return '';
      const c = Life.calendarFor(country, profile.qualificationSystem, E);
      return `${c.rounds ? 'It takes applications in rounds, each with its own date.' : `${c.label ? `${c.label} applications` : 'Applications'} usually close by ${Life.month(c.close)}.`}${c.note ? ` ${c.note}` : ''}`;
    }

    // When there's nothing to do: why that's fine, what is optional, what comes next.
    function quietly() {
      // The reasons for having nothing to do, kept apart: on track, waiting for something external, waiting for an answer,
      // set aside by the student, or no advice. The last is a gap in Altiora, and the simulated students fail on it.
      const from = [term.from, Time.addDays(today, -60)].sort()[0], recent = items.filter(i => i.done && (i.doneOn || i.dueDate) >= from).length, aside = items.filter(i => !i.done && ['dismissed', 'paused'].includes(i.status) && i.dueDate >= from).length;
      const next = (examsOn && life.ahead.find((/** @type {any} */ l) => l.id === 'exams')) || (life.ahead[0] ?? null), one = life.questions.length === 1, still = life.facts.waitingFor;
      const is = (/** @type {string} */ kind, /** @type {string} */ why, optional = '') => ({ kind, why, optional, next, checkIn: life.checkIn });
      if (life.facts.started) return is('on-track', 'You’ve started university. Your plan stays here if you want to look back.');
      if (examsOn) return is('on-track', `Your final exams come first now, so there’s nothing else to do here.${targets.length && !sent.length && today > apply.close ? ' Altiora will ask about your applications afterwards.' : ''}`);
      if (life.questions.length) return is('information', `${recent ? 'What’s useful now is done. ' : ''}Your answer to the question${one ? '' : 's'} above decides what comes next.`);
      if (finals && examsDone && !result) return is('external', `You’re waiting for your results${finals.day ? (finals.day > today ? `, on ${niceDate(finals.day)}` : '') : finals.resultsKnown ? `, usually in ${usually(finals.results)}` : '. Your exam board says when they come out'}. Nothing you do now changes them.`, 'Rest. It counts.');
      if (still.length) return is('external', `You’re waiting to hear from ${still.length === 1 ? still[0].name : `${still.length} universities`}. ${still.length === 1 ? 'It answers' : 'They answer'} in ${still.length === 1 ? 'its' : 'their'} own time, usually by ${Life.month(still.map((/** @type {any} */ t) => Life.calendarFor(t.country, profile.qualificationSystem, E ?? 0).hear[1]).sort().pop() ?? today)}.`, studying ? 'If you have an hour: one past paper on your weakest topic.' : '');
      if (waiting.length) return is('external', `You’re waiting on ${waiting.length === 1 ? 'one thing' : `${waiting.length} things`}, and nothing else is due.`);
      if (life.facts.elsewhere) return is('on-track', 'You’re doing something other than university for now. Your plan stays here if that changes.');
      if (recent) return is('on-track', `You’ve finished ${recent} step${recent === 1 ? '' : 's'} ${term.isBreak ? 'in the last few weeks' : 'this term'}, and nothing needs you before the next milestone.`, m != null && m <= 3 ? 'Rest. It counts.' : 'If you have an hour: read or watch something about your subject that nobody set you.');
      if (aside) return is('set-aside', `You set aside ${aside === 1 ? 'the last thing' : 'the last things'} Altiora suggested, and nothing else is due. You can bring ${aside === 1 ? 'it' : 'them'} back in My plan.`);
      return is('none', 'Altiora has nothing useful to suggest right now. That’s a gap in Altiora, not a sign that you’re finished.');
    }

    /** @param {Candidate} c */
    function waitWhy(c) {
      if (inExams) return 'After your exams.';
      if (exams && (exams.from <= today || ['tests', 'projects', 'exploration'].includes(c.area))) return 'After your exams.';
      if (general(c)) return `After your work on ${sign?.topic || sign?.subject || 'what made it hard'}.`;
      if (held(c)) return 'You have about an hour a week, so what needs doing comes first.';
      if (c.area === 'tests' && years !== 0) return `Nothing to book yet for ${forYear}.`;
      if (c.area === 'applications' && apply.open && today < apply.open) return `Applications usually open in ${Life.month(apply.open)}.`;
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
      else if (needSubjects.length && subjects.length && needFound !== 'not-needed') parts.push(`${needSubjects[0].name} ${needFound === 'needed' ? 'needs a subject you said you can take, so add it in Your profile once it’s settled.' : needFound === 'blocked' ? 'needs a subject you said you can’t take, so look for courses that accept what you take.' : 'may need a subject you haven’t entered, so check that first.'}`);
      else if (short.length) parts.push(`${targets.length === 1 ? 'Your course' : short.length === targets.length ? 'Your courses' : short.length === 1 ? 'One of your courses' : `${short.length} of your courses`} ${short.length === 1 ? 'looks' : 'look'} ambitious${g ? ` at ${g}` : ''}.`);
      else if (targets.length && targets.some(t => t.grade === 'meets')) parts.push('Your grades meet what Altiora can compare so far. That isn’t the same as an offer.');
      else if (targets.length) parts.push(profile.predictedGrades ? `Altiora can’t compare your grades with your courses yet.${m != null && !urgentDate ? ` ${resultsFirst && finals && !examsDone && today >= Life.addMonths(finals.from, -7) ? gapLine() : meetsLine()}`.trimEnd() : ''}` : noGradesLine());
      else parts.push(years === 0 ? 'You’re applying this year and haven’t saved a course yet.' : tried.length ? triedLine() : subjects.length ? 'You have time to explore before choosing courses.' : 'You’re at the start, and nothing needs deciding today.');
      if (exams) parts.push(`Your exams ${exams.from <= today ? 'are on now' : `start ${inDays(Time.daysBetween(today, exams.from))}`}, so this week is kept light.`);
      else if (!stage && checkable && now.some(c => c.key === 'source' && !(short.length && c.points.waited)) && !urgentDate) parts.push(`Some details still need checking for ${forYear}.`);
      else if (!stage && short.length && m != null && !urgentDate) parts.push(gapLine());
      else if (!stage && !short.length && (!needSubjects.length || needFound === 'not-needed') && targets.some(t => t.grade === 'meets') && m != null && !urgentDate) parts.push(meetsLine());
      const recent = progressLine();
      if (recent && !exams) parts.push(recent);
      return parts.filter(Boolean).join(' ');
    }
    // The part of the summary that Home always shows: a season the student is in, or final exams that come before applying.
    // The rest is said by the areas.
    function notice() {
      const finalsFirst = resultsFirst && finals && !examsDone && today >= Life.addMonths(finals.from, -7) && !targets.some(t => t.grade === 'meets');
      return stageLine() || (finalsFirst ? gapLine() : '');
    }
    // The student came for one thing and something else leads: where theirs is, and why. With no step for it now, that is said.
    function cameFor() {
      const to = CAME[/** @type {keyof typeof CAME} */ (reason?.id)], mine = now.find(fits) ?? all.find(fits), because = FIRST.find(([k]) => k.test(now[0].key))?.[1] ?? 'it matters most at this point in the year';
      if (mine) return { to, key: mine.key, title: mine.title, below: now.includes(mine), why: `This is first because ${because}.` };
      const closed_ = E != null && !!apply.close && today > apply.close, later = 'If you’d start a year later, change your entry year above.';
      const shut = reason?.id === 'tests' && testIds.find(id => { const T = life.timings[id]; return T && T.closes < today && T.sitEnd >= today; }), S = shut ? life.timings[shut] : null;
      const why = S && !examsOn ? `Registration for the ${shut} ${S.closesSure ? 'closed on' : 'usually closes by'} ${niceDate(S.closes)}. Say below whether you registered, and Altiora plans from there.` : examsOn ? 'Your final exams come first now. The rest can wait until they’re over.' : examsDone ? 'Your results come next, and Altiora plans from there once you have them.'
        : reason?.id === 'subjects' ? 'By now your subjects are usually settled, so this starts from the ones you take.'
          : closed_ ? `${reason?.id === 'tests' ? `The tests for ${forYear} have usually been sat by now.` : `Applications for ${forYear} have usually closed by now.`} ${later}`
            : reason?.id === 'applying' && apply.open && today < apply.open ? `Applications usually open in ${Life.month(apply.open)}. What you do before then is what you’ll apply with.`
              : reason?.id === 'undecided' && now.some(c => c.key === 'find') ? 'Looking at one real course is a quick way to find out what suits you.' : `This is first because ${because}.`;
      return { to, key: '', title: '', below: false, why };
    }
    // What trying things has shown so far, in the student's own answers.
    function triedLine() {
      const name = (/** @type {any[]} */ l) => joinAnd(uniq(l.map(i => Activities.FIELDS[i.params?.field]?.label ?? '').filter(Boolean)).slice(0, 3));
      const last = [...tried].sort((a, b) => (a.params?.field ?? '').localeCompare(b.params?.field ?? '')), yes = name(last.filter(i => i.outcome === 'liked')), no = name(last.filter(i => i.outcome === 'disliked'));
      const by = [...tried].sort((a, b) => (b.doneOn || '').localeCompare(a.doneOn || '')), count = uniq(by.map(i => i.params?.field ?? '').filter(Boolean)).length;
      const many = count > 3 ? [Activities.FIELDS[by[0].params?.field]?.label, Activities.find(by[0].params?.activity)?.item.title].filter(Boolean).join(': ') : '';
      const did = name(last), next = m != null && m > CB + 12 && m <= CB + 14.5 ? 'Subject choices usually come up in the next school year.' : !subjects.length || m == null || m > CB + 12 ? 'Nothing needs deciding yet.' : m > CB + 9 ? 'Next, choose subjects that keep what you like open.' : m > CB + 7 ? 'It’s nearly time to settle your subjects, so compare two combinations.' : 'Next, look at one real course.';
      if (many) return `You’ve tried ${count} subjects so far. The latest was ${many.charAt(0).toUpperCase()}${many.slice(1)}. ${next}`;
      const latest = by.length > 2 ? Activities.find(by[0].params?.activity)?.item.title : '';
      return `You’ve tried ${did}${yes === did ? ', and you’d do more.' : `.${yes ? ` You’d do more ${yes}.` : ''}${no ? ` Not ${no}.` : ''}`} ${latest ? `The latest was “${latest}”. ` : ''}${next}`;
    }
    // Months left, counted so that applications open at twelve: the same scale wherever the student applies.
    /** With several countries, the nearest close is the one that matters. */
    function closing() { return `${calendars.length > 1 && apply.next !== apply.close ? 'The first of your applications usually closes' : 'Applications usually close'} by ${Life.month(apply.next || apply.close)}`; }
    function toOpening() { return apply.open ? 12 + Time.daysBetween(today, apply.open) / 30.44 : m ?? 0; }
    function examMonth() { return finals ? Life.month(finals.from) : ''; }
    // What a gap in grades means at this point of the year.
    function gapLine() {
      const left = toOpening();
      if (resultsFirst && finals && !examsDone && today >= Life.addMonths(finals.from, -7)) return `Final exams usually start in ${examMonth()}, before you apply, so ${today >= Life.addMonths(finals.from, -3) ? 'those grades are the ones that count' : 'this is the time to change them'}.`;
      return left > 20 ? `There’s time for that to change${sign && Time.daysBetween(sign.date, today) <= 90 && (sign.topic || sign.subject) ? `, starting with ${[sign.topic, sign.subject].filter(Boolean).join(' in ')}` : ''}.` : left > 16.5 ? (life.predicts ? 'Schools usually predict grades around the summer, so marks from now on help.' : `Final exams usually start in ${examMonth()}, so there’s time to move one subject at a time.`) : left > 14 ? (life.predicts ? 'Your school may predict your grades soon, so ask what evidence counts.' : 'Ask a teacher which subject is closest to moving up.')
        : left > 12.2 ? `Before applications open in ${Life.month(apply.open)}, decide which courses you’d be glad to get.` : left > 9.5 ? 'Before you apply, have one course your grades already meet.' : today <= apply.close ? `${closing()}, so decide whether to add a course your grades meet.` : '';
    }
    // Grades are where they need to be, so the work is somewhere else. Where depends on the time of year.
    function meetsLine() {
      const left = toOpening();
      return left > 19 ? 'You have time to find out which subject you’d enjoy most.' : left > 16.5 ? 'A visit or an online talk now would tell you more than a longer list.' : left > 14 ? 'Now look past the grades: what each course teaches, and where you’d live.'
        : left > 12.2 ? `Before applications open in ${Life.month(apply.open)}, decide which courses you’d be glad to get.` : left > 9.5 ? 'What’s left is the application itself.' : today <= apply.close ? `${closing()}, so finish and send what’s ready.` : '';
    }
    // No predicted grades yet: what to do about it depends on whether a school has usually given them by now.
    function noGradesLine() {
      const left = toOpening(), them = `Altiora can compare them with your course${targets.length === 1 ? '' : 's'}`;
      if (!life.predicts) return left > 18.5 ? `Add the grades you expect, and ${them}.` : left > 14.5 ? `Add the grades you’re working at, and ${them}.` : left > 12.2 ? `Applications usually open in ${Life.month(apply.open)}. Add the grades you expect before then, and ${them}.` : `You’re close to applying. Add the grades you expect, and ${them}.`;
      return left > 18.5 ? `Add your predicted grades, and ${them}.` : left > 14.5 ? `Schools usually predict grades around the summer. Add yours when you have them, and ${them}.`
        : left > 12.2 ? `Your school may have predicted your grades by now. Ask, then add them, and ${them}.` : `Your application needs predicted grades. Ask your school for them, then add them, and ${them}.`;
    }
    // After applying, where the applications stand matters more than a grade comparison.
    function stageLine() {
      const n = (/** @type {number} */ k, /** @type {string} */ w) => `${k} ${w}${k === 1 ? '' : 's'}`;
      if (life.facts.started) return 'You’ve started university. Congratulations.';
      const depends = s.journey?.applications?.[accepted[0]?.id]?.decision === 'conditional';
      if (accepted.length) return `You’ve accepted ${accepted[0].name}. ${result === 'met' ? startLine() : result === 'missed' ? 'Your results are below the offer, so call the university.' : examsDone ? 'Next come your results.' : examsOn ? `Your final exams are on${depends ? ', and they decide it' : ''}.` : depends ? 'Now it’s about meeting the offer.' : 'Check whether it still asks for your final grades.'}`;
      if (offers.length) return `You have ${n(offers.length, 'offer')}${life.facts.waitingFor.length ? ` and you’re waiting on ${life.facts.waitingFor.length} more` : ''}.`;
      if (sent.length && !unsent.length) return life.facts.waitingFor.length ? `You’ve applied to ${n(sent.length, 'course')} and you’re waiting to hear.${waitLine()}` : 'Your applications have been answered, and none led to a place. There are still routes.';
      if (E == null || !finals) return '';
      if (life.facts.elsewhere) return 'You’re doing something other than university for now.';
      const open = today <= apply.close;
      if (sent.length && unsent.length) return `You’ve applied to ${sent.length} of your ${targets.length} courses${open ? `, with ${unsent.length} still to send` : ''}.`;
      if (result && !sent.length) return `Your results are in${result === 'missed' ? ', and they’re lower than you hoped. There are still routes.' : `. ${open ? 'You can apply with them now.' : 'What’s left is deciding where they take you.'}`}`;
      if (resultsFirst && examsDone && open) return `Your exams are over. Results ${comeOut}, and you apply after that.`;
      if (resultsFirst && examsOn) return 'Your final exams are on. They come before your applications.';
      if (targets.length && !sent.length && !open) return !examsOn && !examsDone ? `Applications have usually closed by now, and Altiora doesn’t know whether you applied. ${Time.daysBetween(today, finals.from) > 45 ? 'Your final exams matter either way.' : `Either way, exams usually start in ${examMonth()}.`}`
        : examsOn ? 'Your final exams come first now. Whether you applied can wait until they’re over.' : today < finals.ask ? `Your exams are over, and results ${comeOut}.` : m != null && m > 0 ? `${finals.day ? 'Your results day has come' : !finals.resultsKnown ? 'You may have your results by now' : today > finals.results[1] ? 'Results have usually come out by now' : `Results ${comeOut}`}. They, and whether you applied, decide what comes next.` : 'University usually starts around now. If you’re not starting this year, there are still good routes.';
      if (E != null && years != null && years >= 1 && m != null && m > Life.RULES.checkRequirements && targets.length && !short.length) return `You have time: applications usually go in about ${Math.max(1, Math.round(toOpening() - 10.5))} months from now, and it’s early to check requirements for ${E} entry.`;
      return '';
    }
    // A place and results: what is still to do before the first day, from the steps themselves.
    function startLine() {
      if (m != null && m > 5) return 'Your place is settled, and there are months before you start.';
      const left = [['housing', 'housing'], ['money', 'money'], ['documents', 'documents'], ['first-week', 'your first week']].filter(([id]) => !closed(`enrol:${E}:${id}`)).map(x => x[1]);
      return left.length ? `Still to sort out before you start: ${joinAnd(left)}.` : 'Everything Altiora knows to do before you start is done.';
    }
    // What waiting is for, at this point of the year.
    function waitLine() {
      if (!finals || result) return result && !resultsFirst ? ' You already have your results.' : '';
      return examsOn ? ' Your final exams come first now.' : examsDone ? ` Your exams are over, and results ${comeOut}.` : today < finals.from && Time.daysBetween(today, finals.from) <= 60 ? ` Your final exams start in ${examMonth()}, so they matter most now.` : '';
    }
    // What has moved since the last few weeks, in the student's own record.
    function progressLine() {
      const from = Time.addDays(today, -35), up = uniq(log.filter(e => e.date >= from).map(e => e.subject)).map(x => trendOf(s, x)).filter(t => t && t.steps > 0);
      if (up.length) return `${joinAnd(up.map((/** @type {any} */ t) => `${t.subject} is up from ${t.from} to ${t.to}`))}.`;
      if (project && touched(project) >= from) {
        const parts = (project.milestones ?? []).filter((/** @type {any} */ x) => x.doneOn).length, of = (project.milestones ?? []).length, n = (project.log ?? []).length;
        if (parts || n) return parts && parts < of ? `${project.title}: ${parts} of ${of} parts done.` : n ? `You’ve recorded ${n} step${n === 1 ? '' : 's'} on ${project.title}.` : `Every part of ${project.title} is done.`;
      }
      const did = items.filter(i => i.done && (i.doneOn || '') >= from && (i.doneOn || '') < today), most = AREAS.find(a => did.filter(i => i.area === a.id).length * 2 > did.length);
      return did.length ? `You’ve finished ${did.length} step${did.length === 1 ? '' : 's'} in the last five weeks${most && did.length > 1 ? `, mostly on ${/** @type {Record<string, string>} */ ({ academics: 'your grades', tests: 'tests', exploration: 'exploring', projects: 'your own projects', universities: 'choosing courses', applications: 'your application' })[most.id]}` : ''}.` : '';
    }

    /**
     * Where each area stands, in a few words, for the summary at the top of Home. Facts the student recorded, or what the
     * calendar says. Never a score, and '' when the area doesn't apply to them yet.
     * @param {boolean} improving
     */
    function areaStates(improving) {
      const N = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], num = (/** @type {number} */ n) => N[n] ?? String(n);
      const above = targets.filter(t => t.grade === 'short' || t.grade === 'close').length, n = targets.length, some = n === 1 ? 'course' : 'courses', stopped = accepted.length > 0 || !!result;
      const doneTypes = (/** @type {string[]} */ l) => items.some(i => l.includes(i.type) && i.done);
      const wants = testIds.filter(id => (tests.has(id) || plans.some((/** @type {any} */ p) => p.test === id && isChosen(p))) && needOf(id) !== 'not-required');
      const at = (/** @type {string} */ id) => { const p = plans.find((/** @type {any} */ x) => x.test === id); return p?.status === 'taken' ? 3 : p?.status === 'registered' ? 2 : attempts.some((/** @type {any} */ a) => a.test === id) || items.some(i => i.params?.test === id && ['test-try', 'test-timed', 'test-review'].includes(i.type) && i.done) ? 1 : p || needOf(id) === 'required' ? 0 : -1; };
      const least = wants.length ? Math.min(...wants.map(at)) : null, unsaid = wants.filter(id => at(id) === least);
      const word = least == null ? '' : `${joinAnd(unsaid.map(id => testNames[id] ?? id))}: ${{ '-1': `check whether you need ${unsaid.length > 1 ? 'them' : 'it'}`, 0: 'preparation not started', 1: 'preparing', 2: 'booked', 3: 'taken' }[String(least)]}`;
      const finished = projects.filter((/** @type {any} */ p) => p.stage === 'done').length, tries = items.filter(i => i.type === 'activity' && i.done).length;
      return /** @type {Record<string, string>} */ ({
        academics: result ? '' : examsOn ? 'Final exams are on' : examsDone ? 'Waiting for results' : needSubjects.length && subjects.length && needFound !== 'not-needed' ? 'Check a required subject' : above ? 'Needs attention' : improving ? 'Improving'
          : targets.some(t => t.grade === 'meets') ? 'Grades meet what can be compared' : profile.predictedGrades || log.length ? 'Grades added' : n && subjects.length ? 'No grades added yet' : '',
        universities: stopped ? '' : !n ? '' : above === n ? `${num(n)} ambitious ${some} saved` : `${num(n)} ${some} saved${above ? `, ${num(above).toLowerCase()} ambitious` : ''}`,
        tests: stopped || sent.length === n && n > 0 ? '' : word,
        exploration: n || stopped ? '' : tries ? `${num(tries)} ${tries === 1 ? 'activity' : 'activities'} tried` : '',
        projects: stopped ? '' : project ? 'In progress' : parkedProject?.pausedOn ? 'Paused' : finished ? `${num(finished)} finished` : doneTypes(['story']) || profile.stories > 0 ? 'Saved in your story bank' : '',
        applications: accepted.length ? 'Place accepted' : offers.length ? `${num(offers.length)} ${offers.length === 1 ? 'offer' : 'offers'}` : result || !n ? '' : sent.length ? (sent.length === n ? 'All sent' : `${num(sent.length)} of ${n} sent`)
          : today < apply.prep ? 'Not yet due' : apply.open && today < apply.open ? 'Time to prepare' : (apply.close && today > apply.close) || (missed.some((/** @type {any} */ d) => d.kind === 'application' && d.targets.length) && !external) ? 'Check your dates' : 'Open now',
      });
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
      const states = areaStates(up.length > 0);
      return AREAS.map(a => ({ ...a, ...text[a.id], state: states[a.id] ?? '', next: of(a.id)?.tasks.find(t => !closed(t.key))?.text ?? '', done: doneIn(a.id) }));
    }
  }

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

  const api = { AREAS, REASONS, RULES, GUIDES, TYPES, LABELS, labelFor, testOver, brief, guideFor, advise, readTarget, niceDate, inDays, joinAnd };
  if (node) module.exports = api;
  else root.AltioraCounsel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
