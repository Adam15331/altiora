// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — progress.js: grades and test attempts over time.
 *
 * Grade entries keep their own kind and scale. Only entries of the same
 * kind and scale are compared, so a mock is never set against a prediction,
 * and a percentage never against a letter. Nothing here predicts a grade.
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

  // What made it hard, and the different next step each answer leads to
  // (counsel.js TASKS).
  const DIFFICULTIES = [
    { id: 'concepts', label: 'I didn’t understand the idea', task: 'fix-concepts' },
    { id: 'application', label: 'I knew it but couldn’t use it in the question', task: 'fix-application' },
    { id: 'timing', label: 'I ran out of time', task: 'fix-timing' },
    { id: 'technique', label: 'I lost marks on how I answered', task: 'fix-technique' },
  ];

  /**
   * @typedef {{id: string, subject: string, kind: string, grade: string, score: number | null, outOf: number | null, date: string, topic: string, feedback: string, difficulty: string}} GradeEntry
   * @typedef {{id: string, test: string, official: boolean, date: string, version: string, total: number | null, sections: Record<string, number>, weak: string, note: string}} Attempt
   */

  /** Oldest first. @template {{date: string, id: string}} T @param {T[]} list @returns {T[]} */
  const byDate = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  /**
   * The last two comparable entries for a subject: same kind, same scale.
   * steps > 0 means up. Null when there is nothing fair to compare.
   * @param {{entries: GradeEntry[], subject: string, kind: string, scale: string[]}} p  scale: best first
   */
  function trend({ entries, subject, kind, scale }) {
    const mine = byDate(entries.filter(e => e.subject === subject && e.kind === kind));
    const last = mine[mine.length - 1];
    if (!last) return null;
    const graded = !!last.grade;
    const same = mine.filter(e => (graded ? scale.includes(e.grade) : !e.grade && e.score != null && !!e.outOf));
    if (same.length < 2) return null;
    const from = same[same.length - 2], to = same[same.length - 1];
    const pct = (/** @type {GradeEntry} */ e) => Math.round((100 * /** @type {number} */ (e.score)) / /** @type {number} */ (e.outOf));
    const steps = graded ? scale.indexOf(from.grade) - scale.indexOf(to.grade) : pct(to) - pct(from);
    return { subject, kind, from: graded ? from.grade : `${pct(from)}%`, to: graded ? to.grade : `${pct(to)}%`, steps, graded, fromDate: from.date, toDate: to.date };
  }

  /** The latest entry of a kind. @param {GradeEntry[]} entries @param {string} subject @param {string} kind */
  const latest = (entries, subject, kind) => byDate(entries.filter(e => e.subject === subject && e.kind === kind)).pop() ?? null;

  const CHECKED = '2026-12-22';
  /** @type {Record<string, {sections: Array<{id: string, label: string, min: number, max: number, step?: number, lowerIsBetter?: boolean}>, total: {min: number, max: number, step?: number, sum?: string[]} | null, source: {url: string, label: string}, practice: {url: string, label: string}, checked: string, note?: string}>} */
  const TESTS = {
    SAT: { sections: [{ id: 'rw', label: 'Reading and Writing', min: 200, max: 800, step: 10 }, { id: 'math', label: 'Math', min: 200, max: 800, step: 10 }],
      total: { min: 400, max: 1600, step: 10, sum: ['rw', 'math'] },
      source: { url: 'https://satsuite.collegeboard.org/scores/what-scores-mean', label: 'College Board: what scores mean' }, practice: { url: 'https://satsuite.collegeboard.org/practice', label: 'College Board: official practice' }, checked: CHECKED },
    ACT: { sections: ['English', 'Math', 'Reading', 'Science'].map(l => ({ id: l.toLowerCase(), label: l === 'Science' ? 'Science (optional)' : l, min: 1, max: 36 })),
      total: { min: 1, max: 36 },
      source: { url: 'https://www.act.org/content/act/en/products-and-services/the-act/scores/understanding-your-scores.html', label: 'ACT: understanding your scores' }, practice: { url: 'https://www.act.org/content/act/en/products-and-services/the-act.html', label: 'ACT: the test' }, checked: CHECKED,
      note: 'The Composite is the average of English, math and reading.' },
    ESAT: { sections: [['m1', 'Mathematics 1'], ['m2', 'Mathematics 2'], ['phys', 'Physics'], ['chem', 'Chemistry'], ['bio', 'Biology']].map(([id, label]) => ({ id, label, min: 1, max: 9, step: 0.1 })),
      total: null, source: { url: 'https://esat-tmua.ac.uk/about-the-tests/esat-test/', label: 'UAT-UK: the ESAT' }, practice: { url: 'https://esat-tmua.ac.uk/prepare/', label: 'UAT-UK: prepare' }, checked: CHECKED,
      note: 'Each module has its own score. There is no total.' },
    TMUA: { sections: [], total: { min: 1, max: 9, step: 0.1 },
      source: { url: 'https://esat-tmua.ac.uk/about-the-tests/tmua-test/', label: 'UAT-UK: the TMUA' }, practice: { url: 'https://esat-tmua.ac.uk/prepare/', label: 'UAT-UK: prepare' }, checked: CHECKED },
    UCAT: { sections: [...[['vr', 'Verbal Reasoning'], ['dm', 'Decision Making'], ['qr', 'Quantitative Reasoning']].map(([id, label]) => ({ id, label, min: 300, max: 900, step: 10 })),
      { id: 'sjt', label: 'Situational Judgement band', min: 1, max: 4, lowerIsBetter: true }],
      total: { min: 900, max: 2700, step: 10, sum: ['vr', 'dm', 'qr'] },
      source: { url: 'https://www.ucat.ac.uk/about-ucat/test-format-and-scoring/', label: 'UCAT: format and scoring' }, practice: { url: 'https://www.ucat.ac.uk/prepare/', label: 'UCAT: prepare' }, checked: CHECKED,
      note: 'Band 1 is the highest Situational Judgement band. It isn’t part of the total.' },
    LNAT: { sections: [], total: { min: 0, max: 42 },
      source: { url: 'https://lnat.ac.uk/what-is-lnat/', label: 'LNAT: what the test is' }, practice: { url: 'https://lnat.ac.uk/how-to-prepare/practice-test/', label: 'LNAT: practice test' }, checked: CHECKED,
      note: 'The total is the multiple-choice mark. The essay isn’t marked by the test centre.' },
  };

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
   * What a test's history shows: the change in the total, the change in each
   * section BOTH attempts have, what is missing, and the weakest section where
   * all sections share a scale. It never says which section moved the total
   * when the sections weren't entered.
   * @param {Attempt[]} attempts @param {string} test
   */
  function testSummary(attempts, test) {
    const mine = byDate(attempts.filter(a => a.test === test));
    if (!mine.length) return null;
    const t = TESTS[test];
    const last = mine[mine.length - 1];
    const totals = mine.filter(a => a.total != null);
    const change = totals.length > 1 ? /** @type {number} */ (totals[totals.length - 1].total) - /** @type {number} */ (totals[totals.length - 2].total) : null;
    const prev = mine[mine.length - 2];
    const scored = (t?.sections ?? []).filter(s => !s.lowerIsBetter);
    const sectionChange = prev ? scored.filter(s => last.sections[s.id] != null && prev.sections[s.id] != null)
      .map(s => ({ id: s.id, label: s.label, by: Number((last.sections[s.id] - prev.sections[s.id]).toFixed(1)) })) : [];
    const have = scored.filter(s => last.sections[s.id] != null);
    // Only the SAT and UCAT ask for every section; ESAT modules and ACT Science depend on the student.
    const missing = t?.total?.sum ? scored.filter(s => last.sections[s.id] == null).map(s => s.label) : (t?.sections.length && !have.length ? ['each section'] : []);
    const weakest = have.length > 1 && !missing.length ? [...have].sort((a, b) => last.sections[a.id] - last.sections[b.id])[0] : null;
    const tied = weakest && have.filter(s => last.sections[s.id] === last.sections[weakest.id]).length > 1;
    return { test, attempts: mine.length, last, change, sectionChange, missing, weakest: weakest && !tied ? weakest.label : null };
  }

  const api = { KINDS, DIFFICULTIES, TESTS, trend, latest, byDate, onScale, attemptProblems, testSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
