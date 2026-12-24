// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — progress.js: grades and test attempts over time.
 *
 * Grade entries keep their own kind and scale. Only entries of the same
 * kind and scale are compared, so a mock is never set against a prediction,
 * and a percentage never against a letter. Nothing here predicts a grade.
 * A practice score is never set against an official one.
 *
 * What made something hard is always the student's own choice from a list.
 * Free text (a teacher's comment, a note) is kept and shown, never read.
 *
 * Test structures were read on each test's official page on the date in
 * `checked`. A test without one here takes notes and a total in the
 * student's own words, with no scale assumed.
 *
 * Pure and deterministic. Browser: `AltioraProgress`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const KINDS = [
    { id: 'assessment', label: 'Test or mock' },
    { id: 'working', label: 'Working grade' },
    { id: 'predicted', label: 'Predicted grade' },
    { id: 'target', label: 'My own target' },
    { id: 'final', label: 'Final grade' },
  ];

  // What made it hard. Each answer leads to different work, and to different
  // work again when the same answer comes back after a round of practice.
  const DIFFICULTIES = [
    { id: 'concepts', label: 'I didn’t understand the idea', short: 'understanding the idea', task: 'fix-concepts' },
    { id: 'application', label: 'I knew it but couldn’t use it in the question', short: 'using it in a question', task: 'fix-application' },
    { id: 'technique', label: 'I lost marks on how I answered', short: 'how you answer', task: 'fix-technique' },
    { id: 'timing', label: 'I ran out of time', short: 'running out of time', task: 'fix-timing' },
    { id: 'careless', label: 'I made slips I could have caught', short: 'slips', task: 'fix-careless' },
    { id: 'practice', label: 'I hadn’t practised it enough', short: 'not enough practice', task: 'fix-practice' },
  ];
  /** Three rounds for each. {t}: the topic, or "it". @type {Record<string, Array<{text: string, minutes: number, steps: string[], evidence: string, smaller: string}>>} */
  const FIXES = {
    concepts: [
      { text: 'explain {t} in your own words', minutes: 40, steps: ['Find {t} in your notes or textbook.', 'Explain it out loud in your own words, with one example.', 'Do two short questions on it.'], evidence: 'Your explanation in two or three sentences.', smaller: 'Write the one sentence where you get lost, and ask someone about it.' },
      { text: 'follow two worked examples of {t}, then do one alone', minutes: 45, steps: ['Cover the solution to a worked example and guess each line before you look.', 'Do the same with a second one.', 'Do a new question with everything closed.'], evidence: 'The line you couldn’t guess, and why it’s there.', smaller: 'Follow one worked example, saying why for each line.' },
      { text: 'learn {t} from a different explanation, then teach it to someone', minutes: 45, steps: ['Find a second book, video or person that explains it another way.', 'Write what this one says that yours didn’t.', 'Teach it to someone for five minutes, and note the question you couldn’t answer.'], evidence: 'The question you couldn’t answer.', smaller: 'Only find the second explanation.' },
    ],
    application: [
      { text: 'for three questions on {t}, name the idea each one needs', minutes: 40, steps: ['Take three questions that use {t} in different ways.', 'For each, write which idea it needs before you start.', 'Check whether you picked the right one.'], evidence: 'The clue in each question that told you what to use.', smaller: 'Only name the idea each question needs. Don’t solve them.' },
      { text: 'work through a short set of unfamiliar questions on {t}', minutes: 45, steps: ['Choose four questions on {t} you haven’t seen, not the ones in your notes.', 'Do them without help, as you would in a test.', 'For every lost mark, write why it went.'], evidence: 'The reason for each lost mark.', smaller: 'Do one question you’ve never seen.' },
      { text: 'mix {t} with two other topics, so you have to spot it', minutes: 50, steps: ['Choose six questions from three topics, and shuffle them.', 'Do them against a clock.', 'Mark where you chose the wrong method, not only the wrong answer.'], evidence: 'How often you chose the right method first.', smaller: 'Sort six questions by method. Don’t solve them.' },
    ],
    technique: [
      { text: 'rewrite one answer on {t} using the mark scheme', minutes: 40, steps: ['Put your answer beside the mark scheme.', 'Mark where a point was missing or unclear.', 'Rewrite that one answer.'], evidence: 'The rewritten answer, and the rule you’ll use next time.', smaller: 'Rewrite only the first line you lost a mark on.' },
      { text: 'answer two questions on {t}, then mark them as an examiner would', minutes: 45, steps: ['Answer two questions the way you would in a test.', 'Leave them for a day.', 'Mark them with the scheme as if someone else wrote them.'], evidence: 'The marks you wouldn’t have given yourself.', smaller: 'Mark one old answer again.' },
      { text: 'write a one-page checklist for answers on {t}, and use it', minutes: 40, steps: ['Look at every mark you’ve lost this way.', 'Write a short list of what an answer must have.', 'Answer one question with the list beside you, and one without it.'], evidence: 'Your checklist.', smaller: 'Write the first three lines of the list.' },
    ],
    timing: [
      { text: 'do one section on {t} against a clock', minutes: 40, steps: ['Do one section with a clock, and note the time per question.', 'Find where the time went.', 'Repeat a similar section with a limit for each question.'], evidence: 'Your times before and after.', smaller: 'Time yourself on one question.' },
      { text: 'practise leaving a question and coming back to it', minutes: 45, steps: ['Divide the time by the marks to get a limit for each question.', 'When a question passes its limit, mark it and move on.', 'Go back at the end, and count what you gained.'], evidence: 'The marks you gained by moving on.', smaller: 'Work out the time each mark is worth.' },
      { text: 'do half a paper to time, with {t} in it', minutes: 60, steps: ['Set half the time for half the paper.', 'Start with the questions you’re surest of.', 'Compare how far you got with last time.'], evidence: 'How far you got, and which question took too long.', smaller: 'Do the first quarter to time.' },
    ],
    careless: [
      { text: 'list your last five slips and find what they share', minutes: 30, steps: ['Go through your last two pieces of work and copy out five slips.', 'Say what each one was: a sign, a unit, a misread word, a copied number.', 'Choose the kind that happens most.'], evidence: 'The kind of slip you make most.', smaller: 'Find two slips.' },
      { text: 'do six questions, then check only for the slip you make most', minutes: 40, steps: ['Do six short questions on {t} at your usual speed.', 'Take two minutes at the end to check for that one slip.', 'Count what you caught.'], evidence: 'How many you caught, and how many got through.', smaller: 'Do two questions with a one-minute check.' },
      { text: 'check answers on {t} by a second method', minutes: 40, steps: ['Answer three questions.', 'Check each a different way: estimate it, work backwards or read the question again.', 'Choose the check that’s quick enough for a test.'], evidence: 'The check you’ll use in tests.', smaller: 'Estimate one answer before you work it out.' },
    ],
    practice: [
      { text: 'do four questions on {t} now, and four more in a few days', minutes: 40, steps: ['Do four questions on {t} and mark them.', 'Wait two or three days.', 'Do four more without looking at your notes.'], evidence: 'Your score on each set of four.', smaller: 'Do two questions today.' },
      { text: 'do ten minutes on {t} on four days this week', minutes: 40, steps: ['Choose eight questions.', 'Do two a day on four different days.', 'Redo any you missed on the last day.'], evidence: 'The ones you still miss.', smaller: 'Do today’s two.' },
      { text: 'do a mixed set that includes {t}', minutes: 45, steps: ['Choose eight questions: four on {t}, four on older topics.', 'Shuffle them and do them without notes.', 'Note which older topic has faded.'], evidence: 'One older topic to go back to.', smaller: 'Do four of them.' },
    ],
  };
  /** The round of practice for a difficulty, with the topic in it. @param {string} difficulty @param {number} round @param {string} topic */
  function fix(difficulty, round, topic) {
    const list = FIXES[difficulty];
    if (!list) return null;
    const f = list[Math.min(list.length - 1, Math.max(0, round))], put = (/** @type {string} */ x) => x.replace(/on \{t\}/g, topic ? `on ${topic}` : 'on that topic').replace(/\{t\}/g, topic || 'that topic');
    return { text: put(f.text), minutes: f.minutes, steps: f.steps.map(put), evidence: put(f.evidence), smaller: put(f.smaller) };
  }

  /**
   * @typedef {{id: string, subject: string, kind: string, grade: string, score: number | null, outOf: number | null, date: string, topic: string, feedback: string, difficulty: string}} GradeEntry
   * @typedef {{id: string, test: string, official: boolean, date: string, version: string, total: number | null, sections: Record<string, number>, weak: string, note: string}} Attempt
   */

  /** Oldest first. @template {{date: string, id: string}} T @param {T[]} list @returns {T[]} */
  const byDate = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const percent = (/** @type {GradeEntry} */ e) => Math.round((100 * /** @type {number} */ (e.score)) / /** @type {number} */ (e.outOf));
  /**
   * The entries for a subject that can fairly be set side by side: same kind, same scale as the newest. Oldest first.
   * @param {{entries: GradeEntry[], subject: string, kind: string, scale: string[]}} p  scale: best first
   */
  function series({ entries, subject, kind, scale }) {
    const mine = byDate(entries.filter(e => e.subject === subject && e.kind === kind)), last = mine[mine.length - 1];
    if (!last) return [];
    return mine.filter(e => (last.grade ? scale.includes(e.grade) : !e.grade && e.score != null && !!e.outOf));
  }
  /**
   * The last two of that series. steps > 0 means up. Null when there is nothing fair to compare.
   * @param {{entries: GradeEntry[], subject: string, kind: string, scale: string[]}} p  scale: best first
   */
  function trend(p) {
    const same = series(p), { subject, kind, scale } = p;
    if (same.length < 2) return null;
    const from = same[same.length - 2], to = same[same.length - 1], graded = !!to.grade;
    const steps = graded ? scale.indexOf(from.grade) - scale.indexOf(to.grade) : percent(to) - percent(from);
    return { subject, kind, from: graded ? from.grade : `${percent(from)}%`, to: graded ? to.grade : `${percent(to)}%`, steps, graded, fromDate: from.date, toDate: to.date };
  }

  /** The latest entry of a kind. @param {GradeEntry[]} entries @param {string} subject @param {string} kind */
  const latest = (entries, subject, kind) => byDate(entries.filter(e => e.subject === subject && e.kind === kind)).pop() ?? null;

  const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  /**
   * How often the same thing has come up in a subject's recent marks (the last
   * six that aren't targets or predictions).
   * @param {{entries: GradeEntry[], subject: string, topic?: string, difficulty?: string}} p
   */
  function pattern({ entries, subject, topic = '', difficulty = '' }) {
    const recent = byDate(entries.filter(e => e.subject === subject && ['assessment', 'working', 'final'].includes(e.kind))).slice(-6);
    const onTopic = topic ? recent.filter(e => same(e.topic, topic)) : [], alike = difficulty ? recent.filter(e => e.difficulty === difficulty) : [];
    const both = topic && difficulty ? onTopic.filter(e => e.difficulty === difficulty) : [];
    return { marks: recent.length, topic: onTopic.length, difficulty: alike.length, both: both.length, inTests: both.length > 0 && both.every(e => e.kind === 'assessment') };
  }
  /** Topics the student has named as hard, most often first, in their own words. @param {Array<{topic: string, date: string}>} list */
  function named(list) {
    /** @type {Map<string, {name: string, times: number, last: string}>} */ const m = new Map();
    for (const { topic, date } of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
      for (const name of topic.split(/[,;\n]/).map(x => x.trim().replace(/\.$/, '')).filter(x => x && x.length <= 60)) {
        const k = name.toLowerCase(), had = m.get(k);
        m.set(k, { name: had?.name ?? name, times: (had?.times ?? 0) + 1, last: date });
      }
    }
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last) || b.times - a.times);
  }
  /** Own target and latest grade, where the target is higher. @param {{entries: GradeEntry[], subjects: string[], scale: string[], predicted?: any}} p */
  function aims({ entries, subjects, scale = [], predicted = null }) {
    return subjects.flatMap(subject => {
      const to = latest(entries, subject, 'target')?.grade ?? '';
      const now = byDate(entries.filter(e => e.subject === subject && ['assessment', 'working'].includes(e.kind) && scale.includes(e.grade))).pop()?.grade ?? (predicted && typeof predicted === 'object' ? predicted[subject] : '') ?? '';
      return scale.includes(to) && scale.includes(now) && scale.indexOf(to) < scale.indexOf(now) ? [{ subject, from: now, to }] : [];
    });
  }

  const CHECKED = '2026-12-22';
  /** @type {Record<string, {sections: Array<{id: string, label: string, min: number, max: number, step?: number, lowerIsBetter?: boolean}>, total: {min: number, max: number, step?: number, sum?: string[]} | null, source: {url: string, label: string}, practice: {url: string, label: string}, checked: string, note?: string}>} */
  const TESTS = {
    SAT: { sections: [{ id: 'rw', label: 'Reading and Writing', min: 200, max: 800, step: 10 }, { id: 'math', label: 'Math', min: 200, max: 800, step: 10 }],
      total: { min: 400, max: 1600, step: 10, sum: ['rw', 'math'] },
      source: { url: 'https://satsuite.collegeboard.org/scores/what-scores-mean', label: 'College Board: what scores mean' }, practice: { url: 'https://satsuite.collegeboard.org/practice/practice-tests', label: 'College Board: full practice tests' }, checked: CHECKED },
    ACT: { sections: ['English', 'Math', 'Reading', 'Science'].map(l => ({ id: l.toLowerCase(), label: l === 'Science' ? 'Science (optional)' : l, min: 1, max: 36 })),
      total: { min: 1, max: 36 },
      source: { url: 'https://www.act.org/content/act/en/products-and-services/the-act/scores/understanding-your-scores.html', label: 'ACT: understanding your scores' }, practice: { url: 'https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/free-act-test-prep.html', label: 'ACT: free practice tests' }, checked: CHECKED,
      note: 'The Composite is the average of English, math and reading.' },
    ESAT: { sections: [['m1', 'Mathematics 1'], ['m2', 'Mathematics 2'], ['phys', 'Physics'], ['chem', 'Chemistry'], ['bio', 'Biology']].map(([id, label]) => ({ id, label, min: 1, max: 9, step: 0.1 })),
      total: null, source: { url: 'https://esat-tmua.ac.uk/about-the-tests/esat-test/', label: 'UAT-UK: the ESAT' }, practice: { url: 'https://esat-tmua.ac.uk/prepare/', label: 'UAT-UK: prepare' }, checked: CHECKED,
      note: 'Each module has its own score. There is no total.' },
    TMUA: { sections: [], total: { min: 1, max: 9, step: 0.1 },
      source: { url: 'https://esat-tmua.ac.uk/about-the-tests/tmua-test/', label: 'UAT-UK: the TMUA' }, practice: { url: 'https://esat-tmua.ac.uk/prepare/', label: 'UAT-UK: prepare' }, checked: CHECKED },
    UCAT: { sections: [...[['vr', 'Verbal Reasoning'], ['dm', 'Decision Making'], ['qr', 'Quantitative Reasoning']].map(([id, label]) => ({ id, label, min: 300, max: 900, step: 10 })),
      { id: 'sjt', label: 'Situational Judgement band', min: 1, max: 4, lowerIsBetter: true }],
      total: { min: 900, max: 2700, step: 10, sum: ['vr', 'dm', 'qr'] },
      source: { url: 'https://www.ucat.ac.uk/about-ucat/test-format-and-scoring/', label: 'UCAT: format and scoring' }, practice: { url: 'https://www.ucat.ac.uk/prepare/practice-tests/', label: 'UCAT: practice tests' }, checked: CHECKED,
      note: 'Band 1 is the highest Situational Judgement band. It isn’t part of the total.' },
    LNAT: { sections: [], total: { min: 0, max: 42 },
      source: { url: 'https://lnat.ac.uk/what-is-lnat/', label: 'LNAT: what the test is' }, practice: { url: 'https://lnat.ac.uk/how-to-prepare/practice-test/', label: 'LNAT: practice test' }, checked: CHECKED,
      note: 'The total is the multiple-choice mark. The essay isn’t marked by the test centre.' },
  };

  // Tests whose scoring Altiora hasn't checked: where their own practice is, and nothing about a scale.
  /** @type {Record<string, {source: {url: string, label: string}, practice?: {url: string, label: string}, checked: string}>} */
  const LINKS = {
    TARA: { source: { url: 'https://esat-tmua.ac.uk/about-the-tests/tara/', label: 'UAT-UK: the TARA' }, practice: { url: 'https://esat-tmua.ac.uk/prepare/', label: 'UAT-UK: prepare' }, checked: CHECKED },
    STEP: { source: { url: 'https://www.ocr.org.uk/students/step-mathematics/', label: 'OCR: STEP Mathematics' }, checked: CHECKED },
    IELTS: { source: { url: 'https://ielts.org/take-a-test/preparation-resources', label: 'IELTS: preparation resources' }, checked: CHECKED },
    TOEFL: { source: { url: 'https://www.ets.org/toefl/test-takers/ibt/prepare.html', label: 'ETS: prepare for the TOEFL iBT' }, checked: CHECKED },
  };
  /** The official pages for a test. @param {string} id */
  const pagesFor = id => TESTS[id] ?? LINKS[id] ?? null;

  /** Is a number on a scale? @param {any} n @param {{min: number, max: number, step?: number}} s */
  const onScale = (n, s) => typeof n === 'number' && Number.isFinite(n) && n >= s.min && n <= s.max && Math.abs(Math.round(n / (s.step ?? 1)) * (s.step ?? 1) - n) < 1e-9;

  /** Problems with an attempt, in words. Empty when it can be saved. @param {any} a */
  function attemptProblems(a) {
    const t = TESTS[a.test];
    const out = [];
    if (!t) return out;
    for (const s of t.sections) {
      const v = a.sections?.[s.id];
      if (v != null && !onScale(v, s)) out.push(`${s.label} is scored ${s.min} to ${s.max}${(s.step ?? 1) > 1 ? ` in steps of ${s.step}` : ''}.`);
    }
    if (a.total != null) {
      if (!t.total) out.push(`The ${a.test} has no total score. Enter each module.`);
      else if (!onScale(a.total, t.total)) out.push(`The ${a.test} total is ${t.total.min} to ${t.total.max}${(t.total.step ?? 1) > 1 ? ` in steps of ${t.total.step}` : ''}.`);
      else if (t.total.sum?.every(id => a.sections?.[id] != null)) {
        const sum = t.total.sum.reduce((x, id) => x + a.sections[id], 0);
        if (sum !== a.total) out.push(`Those sections add up to ${sum}, not ${a.total}. Check the numbers.`);
      }
    }
    return out;
  }

  /**
   * What a test's history shows: the change in the total since the last attempt
   * of the same kind (practice or official), the change in each section BOTH of
   * those have, what is missing, and the weakest section where
   * all sections share a scale. It never says which section moved the total
   * when the sections weren't entered.
   * @param {Attempt[]} attempts @param {string} test
   */
  function testSummary(attempts, test) {
    const mine = byDate(attempts.filter(a => a.test === test));
    if (!mine.length) return null;
    const t = TESTS[test];
    const last = mine[mine.length - 1];
    const alike = mine.filter(a => a.official === last.official), prev = alike[alike.length - 2];
    const was = last.total == null ? null : alike.slice(0, -1).filter(a => a.total != null).pop() ?? null, change = was ? /** @type {number} */ (last.total) - /** @type {number} */ (was.total) : null;
    const scored = (t?.sections ?? []).filter(s => !s.lowerIsBetter);
    const sectionChange = prev ? scored.filter(s => last.sections[s.id] != null && prev.sections[s.id] != null)
      .map(s => ({ id: s.id, label: s.label, by: Number((last.sections[s.id] - prev.sections[s.id]).toFixed(1)) })) : [];
    const have = scored.filter(s => last.sections[s.id] != null);
    // Only the SAT and UCAT ask for every section; ESAT modules and ACT Science depend on the student.
    const missing = t?.total?.sum ? scored.filter(s => last.sections[s.id] == null).map(s => s.label) : (t?.sections.length && !have.length ? ['each section'] : []);
    const weakest = have.length > 1 && !missing.length ? [...have].sort((a, b) => last.sections[a.id] - last.sections[b.id])[0] : null;
    const tied = weakest && have.filter(s => last.sections[s.id] === last.sections[weakest.id]).length > 1;
    return { test, attempts: mine.length, last, was, change, papers: mine.filter(a => !a.official).length, sectionChange, missing, weakest: weakest && !tied ? weakest.label : null };
  }

  /**
   * What test preparation has shown so far, in the student's own answers: the
   * topics they named (newest first), and the kind of mistake they find most.
   * @param {{attempts: Attempt[], items: any[], test: string}} p  items: plan steps
   */
  function testFindings({ attempts, items, test }) {
    const mine = attempts.filter(a => a.test === test), steps = items.filter(i => i.done && i.params?.test === test), on = (/** @type {any} */ i) => i.doneOn || i.dueDate;
    const topics = named([...mine.filter(a => a.weak).map(a => ({ topic: a.weak, date: a.date })),
      ...steps.filter(i => i.data?.weak || (i.type === 'test-review' && i.data?.topic)).map(i => ({ topic: i.type === 'test-review' ? i.data.topic ?? '' : i.data.weak, date: on(i) }))]);
    const kinds = steps.filter(i => i.type === 'test-review' && DIFFICULTIES.some(d => d.id === i.data?.group)).sort((a, b) => on(a).localeCompare(on(b))).map(i => i.data.group), kind = kinds[kinds.length - 1] ?? '';
    return { topics, mistake: kind, mistakeTimes: kinds.filter(k => k === kind).length, practised: new Set(steps.filter(i => i.type === 'test-topic').map(i => (i.params?.topic ?? '').toLowerCase()).filter(Boolean)) };
  }

  /**
   * The newest result that went up on the one before it, of the same kind: a grade, a mark or a test total. With none, the
   * newest finished part of a project. Null when nothing recent has moved up: a fall, or a single result, is never shown as a gain.
   * Predicted grades and targets are set, not achieved, so they don't count.
   * @param {{gradeLog: GradeEntry[], attempts: Attempt[], projects: any[], scale: string[], today: string}} p
   */
  function latestGain({ gradeLog, attempts, projects, scale, today }) {
    const from = new Date(Date.parse(`${today}T12:00:00Z`) - GAIN_DAYS * 864e5).toISOString().slice(0, 10), recent = (/** @type {string} */ d) => d >= from && d <= today;
    /** @type {any[]} */ const up = [];
    for (const subject of new Set(gradeLog.map(e => e.subject))) for (const kind of ['assessment', 'working', 'final']) {
      const t = trend({ entries: gradeLog, subject, kind, scale }), last = latest(gradeLog, subject, kind);
      if (t && t.steps > 0 && recent(t.toDate)) up.push({ area: 'grades', id: last?.id, name: subject, kind, from: t.from, to: t.to, by: t.steps, graded: t.graded, fromDate: t.fromDate, on: t.toDate });
    }
    for (const test of new Set(attempts.map(a => a.test))) {
      const s = testSummary(attempts, test);
      if (s?.change != null && s.change > 0 && s.was && recent(s.last.date)) up.push({ area: 'tests', id: s.last.id, name: test, kind: s.last.official ? 'official' : 'practice', from: String(s.was.total), to: String(s.last.total), by: s.change, graded: false, fromDate: s.was.date, on: s.last.date });
    }
    const best = up.sort((a, b) => b.on.localeCompare(a.on))[0];
    if (best) return best;
    const part = projects.flatMap(x => (x.milestones ?? []).filter((/** @type {any} */ m) => m.doneOn && recent(m.doneOn)).map((/** @type {any} */ m) => ({ area: 'projects', id: x.id, name: x.title, text: m.text, on: m.doneOn }))).sort((a, b) => b.on.localeCompare(a.on))[0];
    return part ?? null;
  }
  const GAIN_DAYS = 90;

  const api = { latestGain, KINDS, DIFFICULTIES, FIXES, fix, pattern, named, aims, TESTS, LINKS, pagesFor, testFindings, series, percent, trend, latest, byDate, onScale, attemptProblems, testSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
