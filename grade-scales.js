/* ═══════════════════════════════════════════════════════════════
 * Altiora — grade-scales.js: the grade comparison rules, one place.
 *
 * Every rule a target comparison uses to set a student's grades against a
 * published offer lives here, per curriculum, as plain data (RULES) plus
 * a few pure functions. Nothing here guesses a grade, converts between
 * curricula, or states a chance: a comparison is a fact about two values,
 * or "insufficient data" when the student has not entered enough.
 *
 * RULES[system]:
 *   label           the curriculum's name
 *   scale           grades best first (the same lists as state.js
 *                   GRADE_SCALES; tests keep them in step)
 *   recordCategory  the requirement record that holds this curriculum's
 *                   offer (data/requirements/config.js)
 *   offer           how that record states the offer, or null when it is
 *                   text only (then nothing is compared):
 *     kind 'grades'  a string of grades, e.g. "A*AA". Only a value that is
 *                    exactly 3 or 4 grades on the scale is compared; an
 *                    offer written in words is never read.
 *     kind 'points'  a whole number of points, e.g. 38
 *   predicted       how the profile holds the predicted grades:
 *                   'per-subject' ({subject → grade}) or 'total' (points)
 *   current         'per-subject' when current grades can be set against
 *                   the same offer (for "at risk"), or null
 *
 * The rules:
 *   grades  Best first on both sides; the student needs at least as many
 *           grades as the offer has, and their i-th best grade must be at
 *           least the offer's i-th grade. Fewer grades entered than the
 *           offer names → insufficient data.
 *   points  The predicted total must be at least the offer's points.
 *           No total entered (or one outside min–max) → insufficient data.
 *   at risk Predicted grades meet the offer but the student's current
 *           grades (entered for at least as many subjects) do not. With
 *           too few current grades there is no "at risk": it stays met.
 *           IB current grades are per subject (7–1) and the offer is a
 *           points total, so IB has no "at risk" rule for grades.
 *
 * Pure: data in, result out. Browser: classic script, exposes
 * `AltioraGradeScales`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  /**
   * @typedef {{kind: 'grades', field: string, min: number, max: number, from?: 'course'} | {kind: 'points', field: string, min: number, max: number}} OfferRule
   * @typedef {{label: string, scale: string[], recordCategory: string, offer: OfferRule | null, predicted: 'per-subject' | 'total', current: 'per-subject' | null}} CurriculumRule
   * @typedef {'met' | 'not-met' | 'insufficient-data'} Outcome
   */

  /** @type {Record<string, CurriculumRule>} */
  const RULES = {
    UK_A_Level: {
      label: 'A-Level',
      scale: ['A*', 'A', 'B', 'C', 'D', 'E'],
      recordCategory: 'aLevel',
      offer: { kind: 'grades', field: 'typicalOffer', min: 3, max: 4 },
      predicted: 'per-subject',
      current: 'per-subject',
    },
    IB: {
      label: 'IB Diploma',
      scale: ['7', '6', '5', '4', '3', '2', '1'],
      recordCategory: 'ib',
      offer: { kind: 'points', field: 'overallScore', min: 24, max: 45 },
      predicted: 'total',
      current: null,
    },
    // Singapore A-Level figures are not checked against a source, and some are
    // past applicants' results, not offers: nothing is compared. HKDSE and AP
    // offers sit in the course itself (`from: 'course'`), backed by the
    // other-qualifications record; only a plain list of grades is compared,
    // so a general entrance minimum such as "332A33" never is.
    SG_A_Level: { label: 'Singapore A-Level', scale: ['A', 'B', 'C', 'D', 'E', 'S', 'U'], recordCategory: 'otherQualifications', offer: null, predicted: 'per-subject', current: null },
    HK_DSE:     { label: 'HKDSE', scale: ['5**', '5*', '5', '4', '3', '2', '1'], recordCategory: 'otherQualifications', offer: { kind: 'grades', field: 'hkDse', from: 'course', min: 4, max: 7 }, predicted: 'per-subject', current: null },
    US_AP:      { label: 'AP', scale: ['5', '4', '3', '2', '1'], recordCategory: 'otherQualifications', offer: { kind: 'grades', field: 'ap', from: 'course', min: 2, max: 7 }, predicted: 'per-subject', current: null },
  };

  /** @param {string} system */
  const ruleFor = system => RULES[system] ?? null;

  /** Position on the scale, 0 = best; -1 when not on it. @param {string} system @param {unknown} grade */
  function rank(system, grade) {
    const r = ruleFor(system);
    return r && typeof grade === 'string' ? r.scale.indexOf(grade) : -1;
  }

  /**
   * An offer string read as grades on the scale, best first, or null when it
   * is not exactly min–max grades (e.g. "EEE (published minimum …)").
   * Longest grade first, so "A*" is never read as "A" and "*".
   * @param {string} system @param {unknown} offer @returns {string[] | null}
   */
  function parseOffer(system, offer) {
    const r = ruleFor(system);
    if (!r || r.offer?.kind !== 'grades' || typeof offer !== 'string') return null;
    const tokens = [...r.scale].sort((a, b) => b.length - a.length);
    const out = [];
    let rest = offer.trim();
    while (rest) {
      const t = tokens.find(g => rest.startsWith(g));
      if (!t) return null;
      out.push(t);
      rest = rest.slice(t.length);
    }
    if (out.length < r.offer.min || out.length > r.offer.max) return null;
    return sortBest(system, out);
  }

  /** @param {string} system @param {string[]} grades */
  const sortBest = (system, grades) => [...grades].sort((a, b) => rank(system, a) - rank(system, b));

  /**
   * The grades in a {subject → grade} map for the given subjects, keeping
   * only grades on the scale. Order: best first.
   * @param {string} system @param {Record<string, string> | null | undefined} map @param {string[]} subjects
   */
  function gradesFor(system, map, subjects) {
    if (!map || typeof map !== 'object') return [];
    return sortBest(system, subjects.map(s => map[s]).filter(g => rank(system, g) >= 0));
  }

  /**
   * Grade by grade, best first. Fewer grades than the offer → insufficient.
   * @param {string} system @param {string[]} student @param {string[]} offer @returns {Outcome}
   */
  function compareGrades(system, student, offer) {
    if (student.length < offer.length) return 'insufficient-data';
    const best = sortBest(system, student);
    return offer.every((g, i) => rank(system, best[i]) <= rank(system, g)) ? 'met' : 'not-met';
  }

  /**
   * Which subjects fall short of an offer, under the same rule: the i-th
   * best grade against the offer's i-th grade. Equal grades keep the order
   * the student's subjects are in. Subjects without a grade on the scale
   * are left out.
   * @param {string} system @param {Record<string, string> | null | undefined} map @param {string[]} subjects @param {string[]} offer
   * @returns {Array<{subject: string, have: string, need: string}>}
   */
  function shortfalls(system, map, subjects, offer) {
    if (!map || typeof map !== 'object') return [];
    const best = subjects.map(subject => ({ subject, have: map[subject] }))
      .filter(x => rank(system, x.have) >= 0)
      .sort((a, b) => rank(system, a.have) - rank(system, b.have));
    return offer.flatMap((need, i) => (best[i] && rank(system, best[i].have) > rank(system, need)
      ? [{ ...best[i], need }] : []));
  }

  /**
   * A predicted points total: a whole number within the rule's min–max, or null.
   * @param {string} system @param {unknown} value
   */
  function parsePoints(system, value) {
    const r = ruleFor(system);
    if (!r || r.offer?.kind !== 'points') return null;
    const s = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
    if (!/^\d{1,2}$/.test(s)) return null;
    const n = Number(s);
    return n >= r.offer.min && n <= r.offer.max ? n : null;
  }

  /** @param {number | null} student @param {number} required @returns {Outcome} */
  function comparePoints(student, required) {
    if (student == null) return 'insufficient-data';
    return student >= required ? 'met' : 'not-met';
  }

  const api = { RULES, ruleFor, rank, parseOffer, gradesFor, compareGrades, shortfalls, parsePoints, comparePoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraGradeScales = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
