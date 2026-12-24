/* ═══════════════════════════════════════════════════════════════
 * Altiora — IB Higher Level requirement matching.
 *
 * Shared by main.js (browser global AltioraIbHl) and the tests (Node).
 *
 * A student's HL maths maps to Mathematics_Advanced
 * (data/qualificationMappings.js), so it also satisfies a
 * Mathematics_Standard HL requirement. Mathematics_Standard never
 * satisfies Mathematics_Advanced.
 *
 * Subject codes only say how high the maths is. Which of the IB's two
 * maths courses counts is each IB row's own `maths` field, and
 * mathsFit() below is the one place it is compared with a student.
 * ═══════════════════════════════════════════════════════════════ */
(function (/** @type {any} */ root) {
  /**
   * The HL requirement tags a student's HL subject tags satisfy.
   * @param {Iterable<string>} studentHLTags
   * @returns {Set<string>}
   */
  function satisfiedHLTags(studentHLTags) {
    const have = new Set(studentHLTags);
    if (have.has('Mathematics_Advanced')) have.add('Mathematics_Standard');
    return have;
  }

  /**
   * The required HL tags the student's HL subjects do not satisfy.
   * @param {string[]} requiredHLTags  course.grades.ibHL
   * @param {Iterable<string>} studentHLTags
   * @returns {string[]}
   */
  function missingHLTags(requiredHLTags, studentHLTags) {
    const have = satisfiedHLTags(studentHLTags);
    return requiredHLTags.filter(tag => !have.has(tag));
  }

  /* ─── Which IB maths course ─── */

  /** @type {Record<string, string>} */
  const COURSE = { AA: 'Mathematics: Analysis and Approaches', AI: 'Mathematics: Applications and Interpretation' };
  /** @type {Record<string, string>} */
  const SHORT = { AA: 'Analysis and Approaches', AI: 'Applications and Interpretation' };
  // Names from before 2019. Older plans can hold them; they don't say which of today's courses the student takes.
  const OLD_NAMES = ['Mathematics HL', 'Mathematics SL', 'Mathematical Studies SL', 'Further Mathematics HL'];

  /**
   * A student's IB maths subject: its course ('' when the name doesn't say) and level. Null for any other subject.
   * @param {string} name @returns {{course: 'AA' | 'AI' | '', higher: boolean} | null}
   */
  function mathsOf(name) {
    const higher = / HL$/.test(name);
    for (const c of /** @type {const} */ (['AA', 'AI'])) if (name.startsWith(COURSE[c])) return { course: c, higher };
    return OLD_NAMES.includes(name) ? { course: '', higher } : null;
  }

  /**
   * Whether one maths subject meets what a course asks for.
   * @param {{hl: string, sl: string, from?: string} | null | undefined} rule  the IB row's `maths`; none held means nothing is confirmed
   * @param {string} name  the student's subject
   * @returns {{state: 'met' | 'not' | 'ask', why: '' | 'level' | 'course' | 'name', name: string, ask: string}}
   *   not + level: Standard Level isn't enough. not + course: the page asks for the other course, in a quote Altiora holds
   */
  function fitOne(rule, name) {
    const mine = /** @type {{course: 'AA' | 'AI' | '', higher: boolean}} */ (mathsOf(name)), wants = rule ? (mine.higher ? rule.hl : rule.sl) : 'unstated';
    /** @param {'met' | 'not' | 'ask'} state @param {'' | 'level' | 'course' | 'name'} [why] @param {string} [ask] */
    const is = (state, why = '', ask = '') => ({ state, why, name, ask });
    if (wants === 'either') return is('met');
    if (wants === 'none') return is('not', 'level');
    if (!mine.course) return is('ask', 'name', `Your subjects say “${name}”, which doesn’t say which course you take. Choose Analysis and Approaches or Applications and Interpretation in your subjects.`);
    if (wants === 'unclear') return is('ask', 'level', 'Altiora hasn’t confirmed whether Standard Level maths is enough for this course, so ask the university.');
    if (wants === 'unstated') return mine.course === 'AA' ? is('met') : is('ask', 'course', `You take ${SHORT.AI}. Some courses only accept ${SHORT.AA}, and Altiora hasn’t confirmed which this one accepts, so ask the university.`);
    if (wants === mine.course) return is('met');
    return rule?.from === 'quote' ? is('not', 'course')
      : is('ask', 'course', `Altiora’s notes say this course asks for ${SHORT[wants]}${mine.higher ? '' : ' or a Higher Level course'}, and you take ${SHORT[mine.course]}${mine.higher ? '' : ' at Standard Level'}. They hold no quote from the page, so ask the university.`);
  }

  /**
   * The same for everything a student takes: their best answer. Null when they take no maths.
   * @param {any} rule @param {string[]} names
   */
  function mathsFit(rule, names) {
    const all = names.filter(mathsOf).map(n => fitOne(rule, n));
    return all.find(x => x.state === 'met') ?? all.find(x => x.state === 'ask') ?? all.find(x => x.why === 'course') ?? all[0] ?? null;
  }

  /** What a row holds about the maths course, in one line. @param {any} rule */
  function mathsText(rule) {
    const { hl, sl } = rule, noted = rule.from === 'record' ? ' From Altiora’s notes, without a quote from the page.' : '';
    if (hl === 'unstated') return `Not confirmed. If you take ${SHORT.AI}, ask the university.`;
    if (hl === 'either') return `${sl === 'AA' ? `${SHORT.AA} at either level, or ${SHORT.AI} at Higher Level.` : `Either course counts${rule.prefers ? `. ${SHORT[rule.prefers]} is preferred` : ''}.`}${noted}`;
    return `Only ${SHORT[hl]} counts.${noted}`;
  }

  const api = { satisfiedHLTags, missingHLTags, COURSE, OLD_NAMES, mathsOf, fitOne, mathsFit, mathsText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraIbHl = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
