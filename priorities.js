/* ═══════════════════════════════════════════════════════════════
 * Altiora — priorities.js: at most three things to focus on now.
 *
 * rankPriorities() takes the target comparisons (target-comparison.js), the
 * student's profile and their targets in their own order, and returns a
 * ranked list. It only orders gaps the comparison already found against
 * VERIFIED requirements, plus the student's own dated deadlines. It never
 * adds a gap, and with nothing to rank it says why.
 *
 *   score = impact × urgency × confidence
 *
 *   impact      For each linked target: its weight × the size of the gap,
 *               added up. The weight comes from the student's own order
 *               (RULES.weights: 5, 4, 3, 2, then 1). The dream / reach /
 *               likely label is never used. Gap size (RULES.gap): 2 when the
 *               requirement is not met or nothing is planned, 1 when it is
 *               at risk or already planned.
 *   urgency     1–3. From a date when there is one (RULES.soonDays: within
 *               30 days → 3, within 90 → 2, later → 1), otherwise from the
 *               years until the student applies (RULES.urgency).
 *   confidence  1–3: how complete the data behind it is. 3 when a verified
 *               requirement is set against something the student entered; 2
 *               when they have not entered it (no test plan) or the date is
 *               their own. One less when a linked requirement was last
 *               checked more than RULES.freshDays ago. Never below 1.
 *
 * The score only orders this list. It is not a grade, a chance or a
 * measure of the student. Ties: higher impact, then higher urgency, then
 * the earlier target, then RULES.typeOrder, then the key.
 *
 * What can be ranked:
 *   grades    offers the student's grades fall short of, as one priority
 *   subjects  required subjects the student does not take, as one priority
 *   test      one per admissions test, only while it applies to the
 *             student's year (testAvailability)
 *   deadline  the student's own deadlines due within 90 days
 * "Build a project" is a plan the student can add. It is never ranked: no
 * requirement backs it.
 *
 * Deterministic and pure: no network, no AI, no clock (today is passed in).
 * Browser: classic script, exposes `AltioraPriorities`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {typeof import('./plan-templates.js')} */
  const Plans = node ? require('./plan-templates.js') : root.AltioraPlans;
  const Scales = node ? require('./grade-scales.js') : root.AltioraGradeScales;
  const { joinAnd, daysBetween } = Plans;

  const RULES = {
    max: 3,
    weights: [5, 4, 3, 2],     // the student's 1st, 2nd, 3rd, 4th target …
    weightRest: 1,             // … and every target after that
    gap: { full: 2, part: 1 },
    soonDays: { 3: 30, 2: 90 },
    freshDays: 180,
    // Years until applying → urgency. 'unknown': no confirmed year group.
    /** @type {Record<string, Record<string, number>>} */
    urgency: {
      grades:   { 3: 1, 2: 1, 1: 2, 0: 3, unknown: 1 },
      subjects: { 3: 2, 2: 3, 1: 3, 0: 2, unknown: 2 },   // highest while subjects are being chosen or have just started
      test:     { 1: 2, 0: 3 },
    },
    typeOrder: ['subjects', 'grades', 'test', 'deadline'],
  };

  // The last month of the typical registration and test windows, as stated in
  // data/admissionTestInfo.js (tests keep the two in step). After it, a test
  // is no longer suggested for this cycle. LNAT gives no single end ("later
  // for most others"), so it runs to January, when most UK courses close.
  /** @type {Record<string, {register: number, sit: number}>} */
  const TEST_WINDOW_END = {
    UCAT: { register: 9, sit: 9 },
    TMUA: { register: 9, sit: 1 },
    ESAT: { register: 9, sit: 1 },
    TARA: { register: 12, sit: 1 },
    LNAT: { register: 1, sit: 1 },
    STEP: { register: 5, sit: 6 },
  };

  /**
   * @typedef {{targetId: string, name: string, weight: number, gap: number, points: number}} ImpactPart
   * @typedef {{targetId: string, targetName: string, requirementId: string, label: string, status: string, required: string, yours: string,
   *   sourceUrl: string, sourceLabel: string, lastChecked: string}} Link
   * @typedef {{key: string, type: string, title: string, rationale: string, requirementIds: string[], targetIds: string[],
   *   links: Link[], nextActions: string[], params: any,
   *   ranking: {score: number, impact: number, urgency: number, confidence: number, impactParts: ImpactPart[], urgencyReason: string, confidenceReason: string}}} Priority
   * @typedef {{kind: string, text: string, requirementId?: string, targetId?: string, test?: string}} Note
   * @typedef {{status: 'ranked' | 'no-targets' | 'insufficient' | 'nothing-to-rank', priorities: Priority[], ranked: number, compared: number,
   *   targets: number, missing: Note[], notRanked: Note[]}} PriorityResult
   */

  /** The end of a month, as an ISO date. @param {number} year @param {number} month 1–12 */
  const monthEnd = (year, month) => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

  /**
   * Does this admissions test apply to the student now? Tests are for the year
   * before applying and the application year; one sat after offers (STEP)
   * only for the application year; and none once its window has closed.
   * @param {{test: string, info: any, years: number | null, applicationYear: number | null, today: string, planStatus?: string | null, targetDate?: string}} p
   * @returns {{ok: boolean, reason: 'ok' | 'unknown-test' | 'no-year' | 'later' | 'closed'}}
   */
  function testAvailability({ test, info, years, applicationYear, today, planStatus = null, targetDate = '' }) {
    const end = TEST_WINDOW_END[test];
    if (!info || !end || info.requiredStatus === 'postgraduate') return { ok: false, reason: 'unknown-test' };
    if (years == null || applicationYear == null) return { ok: false, reason: 'no-year' };
    const afterOffers = info.requiredStatus === 'offer-condition';
    if (years > (afterOffers ? 0 : 1)) return { ok: false, reason: 'later' };
    if (targetDate && targetDate >= today) return { ok: true, reason: 'ok' };
    // Sat in the application year, or the next one when the month comes before
    // registration opens, or after offers (the calendar export's own rule).
    const month = planStatus === 'registered' ? end.sit : end.register;
    const year = applicationYear + (afterOffers || month < info.regOpensMonth ? 1 : 0);
    return monthEnd(year, month) < today ? { ok: false, reason: 'closed' } : { ok: true, reason: 'ok' };
  }

  /** @param {number} days */
  const inDays = days => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);
  /** @param {number} days */
  const dateUrgency = days => (days <= RULES.soonDays[3] ? 3 : days <= RULES.soonDays[2] ? 2 : 1);
  const YEARS_TEXT = /** @type {Record<string, string>} */ ({ 3: 'You apply in three or more years.', 2: 'You apply in two years.', 1: 'You apply next year.', 0: 'This is your application year.', unknown: 'Your year group isn’t confirmed, so this uses a low setting.' });

  /**
   * @param {object} p
   * @param {Array<{id: string, name: string, result: any}>} p.targets  in the student's order; result: compareTarget()
   * @param {{qualificationSystem?: string | null, subjects?: string[]}} p.profile
   * @param {number | null} p.years            years until applying; null when not set or not confirmed
   * @param {number | null} p.applicationYear  the calendar year they apply in
   * @param {string} p.today                   YYYY-MM-DD
   * @param {Array<{id: string, title: string, date: string, courseId: string | null, done: boolean}>} [p.deadlines]
   * @param {Record<string, any>} [p.testInfo]  data/admissionTestInfo.js
   * @returns {PriorityResult}
   */
  function rankPriorities({ targets, profile, years, applicationYear, today, deadlines = [], testInfo = {} }) {
    const weightOf = (/** @type {number} */ i) => RULES.weights[i] ?? RULES.weightRest;
    const position = new Map(targets.map((t, i) => [t.id, i]));
    const yearKey = years ?? 'unknown';
    /** @type {Note[]} */ const missing = [];
    /** @type {Note[]} */ const notRanked = [];
    /** @type {Map<string, {type: string, found: Array<{target: any, index: number, check: any}>}>} */ const groups = new Map();
    let compared = 0;

    targets.forEach((target, index) => {
      /** @type {any[]} */ const checks = target.result?.checks ?? [];
      if (checks.some(c => c.status !== 'insufficient-data')) compared += 1;
      if (!checks.length) {
        missing.push({ kind: 'no-verified', targetId: target.id, text: `${target.name}: Altiora has no verified requirement it can compare with your profile yet.` });
      }
      for (const check of checks) {
        const gap = check.gap;
        if (check.status === 'met' || !gap) continue;
        const type = gap.kind === 'subject' ? 'subjects' : gap.kind === 'test' ? 'test' : 'grades';
        if (type === 'test') {
          const a = testAvailability({ test: gap.test, info: testInfo[gap.test], years, applicationYear, today, planStatus: gap.planStatus, targetDate: gap.targetDate });
          if (!a.ok) {
            const text = {
              'later': `${gap.test} (${target.name}): this comes later. Altiora will rank it when you are closer to applying.`,
              'closed': `${gap.test} (${target.name}): the typical window for this cycle has passed. Check the official page before you rely on this course.`,
              'unknown-test': `${gap.test} (${target.name}): Altiora has no timing for this test. Read the requirement on its source.`,
              'no-year': '',
            }[/** @type {'later'} */ (a.reason)];
            if (text) notRanked.push({ kind: `test-${a.reason}`, test: gap.test, targetId: target.id, requirementId: check.requirementId, text });
            continue;
          }
        }
        const key = type === 'test' ? `test:${gap.test}` : type;
        if (!groups.has(key)) groups.set(key, { type, found: [] });
        /** @type {any} */ (groups.get(key)).found.push({ target, index, check });
      }
    });

    // What the student could add so that more can be compared.
    if (targets.length) {
      const has = (/** @type {(c: any) => boolean} */ f) => targets.some(t => (t.result?.checks ?? []).some(f));
      const gapless = (/** @type {any} */ c) => c.status === 'insufficient-data' && !c.gap;
      if (!profile.qualificationSystem) missing.push({ kind: 'curriculum', text: 'Choose your curriculum, so Altiora can compare the right requirements.' });
      if (has(c => gapless(c) && /#(subject|hl):/.test(c.key))) missing.push({ kind: 'subjects', text: 'Add your subjects, so they can be compared with required subjects.' });
      if (has(c => gapless(c) && /#offer$/.test(c.key))) missing.push({ kind: 'grades', text: 'Add your predicted grades, so they can be compared with offers.' });
      if (years == null) missing.push({ kind: 'year', text: 'Set or confirm your year group. Until then Altiora leaves out admissions tests.' });
    }

    /** @type {Priority[]} */ const all = [];
    for (const [key, g] of groups) all.push(fromChecks(key, g));
    for (const d of deadlines) {
      if (d.done || d.date < today || daysBetween(today, d.date) > RULES.soonDays[2]) continue;
      if (d.courseId && !position.has(d.courseId)) continue;   // for a course no longer among the targets
      all.push(fromDeadline(d));
    }
    const first = (/** @type {Priority} */ p) => Math.min(...p.targetIds.map(id => position.get(id) ?? targets.length), targets.length);
    all.sort((a, b) => b.ranking.score - a.ranking.score || b.ranking.impact - a.ranking.impact || b.ranking.urgency - a.ranking.urgency
      || first(a) - first(b) || RULES.typeOrder.indexOf(a.type) - RULES.typeOrder.indexOf(b.type) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const priorities = all.slice(0, RULES.max);
    for (const p of priorities) p.nextActions = Plans.generatePlan({ priority: p, years, today }).slice(0, 2).map(s => s.text);

    const status = priorities.length ? 'ranked' : !targets.length ? 'no-targets' : (missing.length || !compared) ? 'insufficient' : 'nothing-to-rank';
    return { status, priorities, ranked: all.length, compared, targets: targets.length, missing, notRanked };

    /** @param {string} key @param {{type: string, found: Array<{target: any, index: number, check: any}>}} g @returns {Priority} */
    function fromChecks(key, { type, found }) {
      // One entry per target: its largest gap counts once.
      /** @type {Map<string, ImpactPart>} */ const parts = new Map();
      for (const { target, index, check } of found) {
        const inPlace = type === 'test' && ['planned', 'registered'].includes(check.gap.planStatus);
        const gap = (type === 'test' ? !inPlace : check.status === 'not-met') ? RULES.gap.full : RULES.gap.part;
        const weight = weightOf(index);
        const was = parts.get(target.id);
        if (!was || was.gap < gap) parts.set(target.id, { targetId: target.id, name: target.name, weight, gap, points: weight * gap });
      }
      const impactParts = [...parts.values()];
      const names = joinAnd(impactParts.map(p => p.name));
      const n = impactParts.length;
      const checks = found.map(f => f.check);

      let title, rationale, urgency = RULES.urgency[type][yearKey] ?? 1, urgencyReason = YEARS_TEXT[yearKey], entered = true;
      /** @type {any} */ let params;
      if (type === 'subjects') {
        params = { missing: [...new Set(checks.map(c => (c.gap.higherLevel ? `${c.gap.name} at Higher Level` : c.gap.name)))] };
        title = `Check your subject choices: ${joinAnd(params.missing)}`;
        rationale = `${names} require${n === 1 ? 's' : ''} ${joinAnd(params.missing)}${n === 1 ? '' : ' between them'}, and ${params.missing.length === 1 ? 'it isn’t' : 'they aren’t'} among the subjects you entered.`;
      } else if (type === 'grades') {
        const short = checks.some(c => c.status === 'not-met');
        const points = checks.filter(c => c.gap.kind === 'points').map(c => c.gap);
        if (points.length) {
          params = { points: { have: points[0].have, need: Math.max(...points.map(p => p.need)) } };
          title = 'Raise your predicted IB total';
          rationale = `Your predicted total is ${params.points.have} points. ${names} ask${n === 1 ? 's' : ''} for more${n === 1 ? '' : ' than that'}: ${joinAnd(found.map(f => `${f.check.required}`).filter((x, i, a) => a.indexOf(x) === i))}.`;
        } else {
          params = { subjects: mergeSubjects(checks) };
          const subj = joinAnd(params.subjects.map((/** @type {any} */ s) => s.subject));
          title = short ? `Raise your grades in ${subj}` : `Bring your current grades in ${subj} up to your predictions`;
          rationale = short
            ? `${names} ask${n === 1 ? 's' : ''} for grades above some of the ones you entered.`
            : `Your predicted grades meet the offer${n === 1 ? '' : 's'} from ${names}, but the current grades you entered don’t yet.`;
        }
      } else {
        const gap = checks[0].gap;
        const dated = gap.targetDate && gap.targetDate >= today;
        params = { test: gap.test, planStatus: gap.planStatus, date: dated ? gap.targetDate : '' };
        title = `Prepare for the ${gap.test}`;
        rationale = `${names} require${n === 1 ? 's' : ''} the ${gap.test}. ${gap.planStatus ? 'You have a plan for it but haven’t taken it yet.' : 'You haven’t added a plan for it yet.'}`;
        entered = !!gap.planStatus;
        if (dated) {
          const days = daysBetween(today, gap.targetDate);
          urgency = dateUrgency(days);
          urgencyReason = `Your test date is ${inDays(days)}.`;
        }
      }
      const oldest = checks.map(c => c.lastChecked).sort()[0];
      const stale = daysBetween(oldest, today) > RULES.freshDays;
      const confidence = Math.max(1, (entered ? 3 : 2) - (stale ? 1 : 0));
      const confidenceReason = [entered ? 'Verified requirements, set against what you entered.' : 'The requirement is verified, but you haven’t entered a plan for this test.',
        stale ? `One was last checked more than ${RULES.freshDays} days ago.` : ''].filter(Boolean).join(' ');
      const impact = impactParts.reduce((s, p) => s + p.points, 0);
      return {
        key, type, title, rationale,
        requirementIds: [...new Set(checks.map(c => c.requirementId))],
        targetIds: impactParts.map(p => p.targetId),
        links: found.map(({ target, check: c }) => ({ targetId: target.id, targetName: target.name, requirementId: c.requirementId, label: c.label, status: c.status,
          required: c.required, yours: c.yours, sourceUrl: c.sourceUrl, sourceLabel: c.sourceLabel, lastChecked: c.lastChecked })),
        nextActions: [], params,
        ranking: { score: impact * urgency * confidence, impact, urgency, confidence, impactParts, urgencyReason, confidenceReason },
      };
    }

    // Each subject once, with the highest grade any target needs from it.
    /** @param {any[]} checks */
    function mergeSubjects(checks) {
      const system = profile.qualificationSystem ?? '';
      /** @type {Map<string, any>} */ const by = new Map();
      for (const s of checks.flatMap(c => c.gap.subjects)) {
        const was = by.get(s.subject);
        if (!was || Scales.rank(system, s.need) < Scales.rank(system, was.need)) by.set(s.subject, { ...s });
      }
      const order = profile.subjects ?? [];
      return [...by.values()].sort((a, b) => order.indexOf(a.subject) - order.indexOf(b.subject));
    }

    /** @param {{id: string, title: string, date: string, courseId: string | null}} d @returns {Priority} */
    function fromDeadline(d) {
      const index = d.courseId ? /** @type {number} */ (position.get(d.courseId)) : 0;   // not tied to a course: counts like the first target
      const target = d.courseId ? targets[index] : null;
      const weight = weightOf(index);
      const days = daysBetween(today, d.date);
      const impact = weight * RULES.gap.full;
      const urgency = dateUrgency(days);
      return {
        key: `deadline:${d.id}`, type: 'deadline', title: `Meet your deadline: ${d.title}`,
        rationale: `You added this deadline${target ? ` for ${target.name}` : ''}. It is ${inDays(days)}.`,
        requirementIds: [], targetIds: target ? [target.id] : [], links: [], nextActions: [],
        params: { deadline: d.title, date: d.date },
        ranking: { score: impact * urgency * 2, impact, urgency, confidence: 2,
          impactParts: [{ targetId: target?.id ?? '', name: target?.name ?? 'Not tied to one target, so it counts like your first', weight, gap: RULES.gap.full, points: impact }],
          urgencyReason: `The date is ${inDays(days)}.`, confidenceReason: 'This is your own date. Altiora hasn’t checked it.' },
      };
    }
  }

  /**
   * In the application year, the targets with no deadline of the student's own:
   * one plan step to find the official date. Null when none are left, in any other
   * year, or after January of the next year, when applications have typically closed.
   * @param {{targets: Array<{id: string, name: string}>, deadlines: Array<{courseId: string | null}>, years: number | null, applicationYear: number | null, today: string}} p
   */
  function deadlineCheck({ targets, deadlines, years, applicationYear, today }) {
    if (years !== 0 || applicationYear == null || today > monthEnd(applicationYear + 1, 1)) return null;
    const dated = new Set(deadlines.map(d => d.courseId));
    const open = targets.filter(t => !dated.has(t.id));
    if (!open.length) return null;
    return { key: 'deadline-check', type: 'deadline-check', title: 'Find your application deadlines', requirementIds: [], targetIds: open.map(t => t.id),
      params: { targets: joinAnd(open.map(t => t.name)) } };
  }

  const api = { rankPriorities, testAvailability, deadlineCheck, RULES, TEST_WINDOW_END };
  if (node) module.exports = api;
  else root.AltioraPriorities = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
