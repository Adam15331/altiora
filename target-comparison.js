/* ═══════════════════════════════════════════════════════════════
 * Altiora — target-comparison.js: a student's profile against one
 * target's verified requirements.
 *
 * compareTarget({ profile, target, records, studentCodes, studentHLCodes })
 * returns, for one target course:
 *   checks      one entry per requirement part Altiora compares, each with
 *               a status — met / not-met / at-risk / insufficient-data —
 *               the requirement record's id, its source and its date, plus
 *               `gap`: what falls short, as data (subjects and grades, a
 *               points total, a missing subject, a test), or null
 *   unverified  records that are not verified (needs review or not yet
 *               checked): listed, never compared
 *   notCompared verified requirements stated in words (English tests,
 *               SAT/ACT, interviews, further conditions …): listed with
 *               their source for the student to read, never compared
 * Records about another route in (another curriculum's row; SAT/ACT for
 * anyone but an AP student) are left out of all three.
 *
 * Rules:
 *   - Only a record whose displayed status is "verified" (official source
 *     and a last-checked date, requirement-records.js) gives a status.
 *   - Missing student data gives "insufficient-data", never "not-met".
 *   - Grades are compared by grade-scales.js (one rule per curriculum).
 *   - Required subjects come from the curriculum's own record
 *     (subjects.required; IB also subjects.higherLevel), or from the
 *     course's subject record when that one isn't checked. A subject is
 *     "not-met" only when the student has entered subjects and it is not
 *     among them; with no subjects entered it is "insufficient-data".
 *   - Subject rules (entry.rules): choices from a list, and grades in named
 *     subjects. See compareRules().
 *   - IB Higher Level grade conditions ("776 at HL") need per-subject HL
 *     predicted grades, which the profile does not hold: always
 *     "insufficient-data".
 *   - Admissions tests named by the record: taken → met; considering,
 *     planned or registered → at-risk (not yet taken); no plan for the
 *     test → insufficient-data. A test the course marks optional (it can
 *     lower the offer) is listed as not compared. A test is never
 *     "not-met": the profile holds no test scores.
 *   - At risk for grades: see grade-scales.js (predicted meets, current
 *     does not).
 *
 * Deterministic and pure: no network, no clock, no randomness; the same
 * inputs always give the same result. What a student is shown about a
 * course is course-assessment.js reading this result.
 * Browser: classic script, exposes `AltioraTargetComparison`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Records = node ? require('./requirement-records.js') : root.AltioraRequirementRecords;
  const Scales = node ? require('./grade-scales.js') : root.AltioraGradeScales;
  const IbHl = node ? require('./ib-hl.js') : root.AltioraIbHl;

  /**
   * @typedef {'met' | 'not-met' | 'at-risk' | 'insufficient-data'} CheckStatus
   * @typedef {{key: string, requirementId: string, category: string, label: string, status: CheckStatus,
   *   required: string, yours: string, sourceUrl: string, sourceLabel: string, lastChecked: string, gap: Gap | null, ask?: string}} Check
   * @typedef {{kind: 'grades', subjects: Array<{subject: string, have: string, need: string}>, named?: boolean}
   *   | {kind: 'points', have: number, need: number}
   *   | {kind: 'subject', code: string, name: string, higherLevel: boolean, from?: string[], take?: number}
   *   | {kind: 'test', test: string, planStatus: string | null, targetDate: string}} Gap
   * @typedef {{requirementId: string, category: string, label: string, verificationStatus: string,
   *   sourceUrl: string | null, sourceLabel: string | null, lastChecked: string | null}} Listed
   * @typedef {Listed & {text: string}} NotCompared
   * @typedef {{targetId: string, system: string | null, checks: Check[], unverified: Listed[], notCompared: NotCompared[],
   *   provisional: Check[], counts: Record<CheckStatus, number>, borrowed: boolean}} TargetResult
   *   borrowed: the subjects come from a page about other qualifications, so nothing about them is confirmed
   */

  const STATUS_LABEL = /** @type {Record<CheckStatus, string>} */ ({
    'met': 'Met', 'not-met': 'Not met', 'at-risk': 'At risk', 'insufficient-data': 'Insufficient data',
  });
  const STATUSES = /** @type {CheckStatus[]} */ (['met', 'not-met', 'at-risk', 'insufficient-data']);

  // Records whose verified text is listed for the student to read: nothing
  // in them is structured enough to compare.
  const TEXT_ONLY = new Set(['satAct', 'englishLanguage', 'otherRequirements', 'otherQualifications', 'subjectPrerequisites']);

  // Records about one route in: A-Level, IB, other qualifications (the
  // record for Singapore A-Levels, HKDSE and AP) and SAT/ACT (with AP).
  // Every other category applies to every student.
  /** @type {Record<string, string[]>} */
  const ROUTE = {
    aLevel: ['UK_A_Level'], ib: ['IB'],
    otherQualifications: ['SG_A_Level', 'HK_DSE', 'US_AP'], satAct: ['US_AP'],
  };
  /** With no curriculum chosen, every record is listed. @param {string} category @param {string | null} system */
  const relevantTo = (category, system) => !system || !ROUTE[category] || ROUTE[category].includes(system);

  /** Checked against its source, but not every detail confirmed. @param {any} r */
  const isPartly = r => Records.displayStatus(r) === 'needs-review';
  /** @param {any} r */
  const isVerified = r => Records.displayStatus(r) === 'verified';

  /** @param {any} r @returns {Listed} */
  const listed = r => ({
    requirementId: r.id, category: r.category, label: r.categoryLabel,
    verificationStatus: Records.displayStatus(r),
    sourceUrl: r.sourceUrl ?? null, sourceLabel: r.sources?.[0]?.label ?? null, lastChecked: r.lastChecked ?? null,
  });

  /**
   * One check, tied to its record (always verified: the caller ensures it).
   * @param {any} r @param {string} part @param {string} label @param {CheckStatus} status
   * @param {string} required @param {string} yours @param {Gap | null} [gap] @returns {Check}
   */
  const check = (r, part, label, status, required, yours, gap = null, ask = '') => ({
    key: `${r.id}#${part}`, requirementId: r.id, category: r.category, label, status, required, yours,
    sourceUrl: r.sourceUrl, sourceLabel: r.sources?.[0]?.label ?? 'Source', lastChecked: r.lastChecked, gap, ...(ask ? { ask } : {}),
  });

  /** @param {string[]} list */
  const joinAnd = list => list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;

  /**
   * The offer in the student's own curriculum record.
   * @param {any} r @param {any} profile @param {any} target @param {string} system @param {Check[]} checks @param {NotCompared[]} notCompared @param {Record<string, string>} [codeOf]
   */
  function compareOffer(r, profile, target, system, checks, notCompared, codeOf = {}) {
    const rule = Scales.ruleFor(system);
    const e = r.entry ?? {};
    const subjects = Array.isArray(profile.subjects) ? profile.subjects : [];
    if (e.accepted && e.accepted !== 'yes') {
      notCompared.push({ ...listed(r), text: `Whether ${rule.label} is accepted: read the source.` });
      return;
    }
    const raw = rule.offer?.kind !== 'grades' ? null : rule.offer.from !== 'course' ? e[rule.offer.field]
      : system === 'US_AP' ? (target?.apRequirement?.grades ?? []).join('') : target?.grades?.[rule.offer.field];
    const offer = rule.offer?.kind === 'grades' ? Scales.parseOffer(system, raw) : null;
    if (rule.offer?.kind === 'grades' && !offer) {
      if (typeof raw === 'string' && raw.trim()) notCompared.push({ ...listed(r), text: `Offer stated in words: ${raw.trim()}` });
    } else if (offer) {
      const offerText = offer.join('');
      // AP subjects this course doesn't count are left out.
      const counted = system === 'US_AP' ? subjects.filter((/** @type {string} */ s) => !(target?.apRequirement?.excluded ?? []).includes(s)) : subjects;
      const predicted = Scales.gradesFor(system, profile.predictedGrades, counted);
      let status = Scales.compareGrades(system, predicted, offer);
      let yours = predicted.length ? `Predicted ${predicted.join('')}` : 'No predicted grades entered';
      if (status === 'insufficient-data' && predicted.length) yours += ` (${offer.length} needed)`;
      /** @type {Gap | null} */
      let gap = status === 'not-met' ? { kind: 'grades', subjects: Scales.shortfalls(system, profile.predictedGrades, counted, offer) } : null;
      if (status === 'met' && rule.current === 'per-subject') {
        const current = Scales.gradesFor(system, profile.currentGrades, subjects);
        if (Scales.compareGrades(system, current, offer) === 'not-met') {
          status = 'at-risk';
          yours += `; current ${current.join('')}`;
          gap = { kind: 'grades', subjects: Scales.shortfalls(system, profile.currentGrades, subjects, offer) };
        }
      }
      checks.push({ ...check(r, 'offer', `${rule.label} ${e.boundary ? 'indicative grades' : 'offer'}`, status, offerText, yours, gap), ...levelsOf(e, need => Scales.compareGrades(system, predicted, Scales.parseOffer(system, need) ?? []) === 'met') });
    } else if (rule.offer?.kind === 'points') {
      const need = e[rule.offer.field];
      if (typeof need !== 'number') return;
      const pts = Scales.parsePoints(system, profile.predictedGrades);
      const status = Scales.comparePoints(pts, need);
      checks.push({ ...check(r, 'offer', `${rule.label} ${e.boundary ? 'indicative score' : 'points'}`, status, `${need} points`,
        pts == null ? 'No predicted total entered' : `Predicted ${pts} points`,
        status === 'not-met' ? { kind: 'points', have: /** @type {number} */ (pts), need } : null), ...levelsOf(e, n => pts != null && pts >= Number(n)) });
    }
    // A further written condition: IB Higher Level grades cannot be checked
    // (the profile holds one predicted total); anything else is listed.
    if (typeof e.detail === 'string' && e.detail.trim()) {
      if (system === 'IB' && e.hlGrades) {
        checks.push(check(r, 'hl-grades', 'Higher Level grades', ...compareHigher(e.hlGrades, profile, codeOf)));
      } else if (system === 'IB' && /\bHL\b|Higher Level/i.test(e.detail)) {
        checks.push(check(r, 'hl-grades', 'Higher Level grades', 'insufficient-data', e.detail.trim(),
          'Altiora holds your IB prediction as one total, not your Higher Level grades'));
      } else {
        notCompared.push({ ...listed(r), text: `Further condition: ${e.detail.trim()}` });
      }
    }
  }

  /** A published lower boundary, programme by programme, and which ones the student reaches. @param {any} e @param {(need: any) => boolean} reaches */
  const levelsOf = (e, reaches) => (e.boundary ? { boundary: { by: e.boundary.by, levels: e.boundary.levels.map((/** @type {any} */ l) => ({ ...l, met: reaches(l.need) })) } } : {});

  /**
   * Higher Level scores (docs/requirements-data.md, "Higher Level scores"). The prediction is one total, so only the
   * student's current grades can answer: low ones put the offer at risk, and without them it stays a question.
   * @param {any} hl @param {any} profile @param {Record<string, string>} codeOf @returns {[CheckStatus, string, string]}
   */
  function compareHigher(hl, profile, codeOf) {
    const higher = (Array.isArray(profile.subjects) ? profile.subjects : []).filter(isHigher), graded = higher.map((/** @type {string} */ s) => ({ s, g: Number(profile.currentGrades?.[s]) })).filter((/** @type {any} */ x) => x.g >= 1);
    const best = graded.map((/** @type {any} */ x) => x.g).sort((/** @type {number} */ a, /** @type {number} */ b) => b - a).slice(0, 3), sum = best.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0);
    const each = hl.each ?? (hl.min ? [hl.min, hl.min, hl.min] : []), all = graded.length === higher.length && best.length === 3;
    // With three subjects, one low grade can't be made up for by another. With more, it can, so every grade is needed first.
    const low = graded.some((/** @type {any} */ x) => x.g < (hl.in?.[codeOf[x.s]] ?? 0)) || ((all || higher.length === 3) && best.some((/** @type {number} */ g, /** @type {number} */ i) => (all ? g < each[i] : g < Math.min(...each, 7)))) || (all && !!hl.total && sum < hl.total);
    const yours = graded.length ? `Current Higher Level grades: ${graded.map((/** @type {any} */ x) => `${x.g} in ${x.s.replace(/ HL$/, '')}`).join(', ')}` : 'Altiora holds your IB prediction as one total. Add your current Higher Level grades to compare them';
    return [low ? 'at-risk' : all ? 'met' : 'insufficient-data', Records.higherText(hl), yours];
  }

  /** What an AP requirement asks for besides scores. @param {any} target @returns {string[]} */
  function apConditions(target) {
    const ap = target?.apRequirement;
    if (!ap?.grades?.length) return [];
    return [ap.gpaMin != null ? `a GPA of at least ${ap.gpaMin}` : '', ap.mustInclude?.length ? joinAnd(ap.mustInclude) : '', ...(ap.mustIncludeOneOf ?? []).map((/** @type {string[]} */ l) => `one of ${l.join(' or ')}`)]
      .filter(Boolean).map(text => `Further condition: ${text}.`);
  }

  /**
   * Required subjects (and IB Higher Level subjects) from the same record.
   * @param {any} r @param {any} profile @param {string} system @param {Set<string>} codes @param {Set<string>} hlCodes @param {Check[]} checks
   */
  function compareSubjects(r, profile, system, codes, hlCodes, checks, generalRow = false) {
    const subs = r.entry?.subjects ?? {};
    const entered = Array.isArray(profile.subjects) && profile.subjects.length > 0;
    const have = new Set(codes);
    if (have.has('Mathematics_Advanced')) have.add('Mathematics_Standard');   // the same rule as the matching engine
    // IB maths is two courses at two levels, and a code only says how high. The row's own `maths` says which count.
    const isMaths = (/** @type {string} */ code) => /^Mathematics_/.test(code), fit = profile.qualificationSystem === 'IB' && entered ? IbHl.mathsFit(r.entry?.maths, profile.subjects) : null;
    // Several lines can name maths ("Mathematics", "Mathematics at Higher Level"). The strictest one carries the answer.
    const deciding = system === 'IB' && (subs.higherLevel ?? []).some((/** @type {any} */ s) => isMaths(s.code)) ? '' : (subs.required ?? []).some((/** @type {any} */ s) => s.code === 'Mathematics_Advanced') ? 'Mathematics_Advanced' : 'Mathematics_Standard';
    let asked = false;
    /** True when the answer is a question. @param {any} s */
    const mathsAsk = s => {
      if (!fit || !isMaths(s.code) || fit.state !== 'ask') return false;
      if (!asked) checks.push(check(r, 'rule:maths', 'Subject rule: which IB maths course counts', 'insufficient-data', 'which IB maths course counts', `You take ${fit.name}`, null, fit.ask));
      return (asked = true);
    };
    for (const s of subs.required ?? []) {
      if (!s?.code) continue;
      const mine = !!fit && isMaths(s.code) && !(generalRow && s.code === 'Mathematics_Advanced'), own = mine && (s.code === 'Mathematics_Advanced' || s.code === deciding);
      if (mine && mathsAsk(s)) continue;
      if (own) {
        const met = fit.state === 'met', instead = fit.why === 'course' ? fit.name : '';
        checks.push(check(r, `subject:${s.code}`, `Subject: ${s.name}`, met ? 'met' : 'not-met', `${s.name} (required)`, met ? 'In your subjects' : instead ? `You take ${instead}, which isn’t the one it asks for` : 'Not in your subjects',
          met ? null : { kind: 'subject', code: s.code, name: instead ? IbHl.COURSE[r.entry.maths[/ HL$/.test(instead) ? 'hl' : 'sl']] : s.name, higherLevel: false, ...(instead ? { instead } : {}) }));
        continue;
      }
      // A row not written for this qualification can ask for a level ("advanced mathematics") that the student's own subject may already reach.
      const level = generalRow && !have.has(s.code) && have.has(s.code.replace(/_Advanced$/, '_Standard'));
      const status = !entered || level ? 'insufficient-data' : have.has(s.code) ? 'met' : 'not-met';
      checks.push(check(r, `subject:${s.code}`, `Subject: ${s.name}`, status, `${s.name} (required)`,
        !entered ? 'No subjects entered' : have.has(s.code) ? 'In your subjects' : level ? 'You take this subject. Altiora hasn’t checked which level counts for your qualification' : 'Not in your subjects',
        status === 'not-met' ? { kind: 'subject', code: s.code, name: s.name, higherLevel: false } : null));
    }
    if (system === 'IB') {
      const satisfied = IbHl.satisfiedHLTags(hlCodes);
      for (const s of subs.higherLevel ?? []) {
        if (!s?.code) continue;
        if (mathsAsk(s)) continue;
        const own = fit && isMaths(s.code) ? fit : null, has = own ? own.state === 'met' : satisfied.has(s.code), instead = own?.why === 'course' ? own.name : '';
        const status = !entered ? 'insufficient-data' : has ? 'met' : 'not-met';
        checks.push(check(r, `hl:${s.code}`, `Higher Level: ${s.name}`, status, `${s.name} at Higher Level`,
          !entered ? 'No subjects entered' : has ? 'In your Higher Level subjects' : instead ? `You take ${instead}, which isn’t the one it asks for` : 'Not among your Higher Level subjects',
          status === 'not-met' ? { kind: 'subject', code: s.code, name: s.name.replace(/ (HL|\(HL\)|at Higher Level)$/, ''), higherLevel: true, ...(instead ? { instead } : {}) } : null));
      }
    }
  }

  /**
   * The subject rules a qualification row holds as data (docs/requirements-data.md, "Subject rules"):
   * take `take` of the subjects in `of`, at `grades` if it names any. One shape covers "plus one of
   * Biology, Physics or Mathematics", "A* in Mathematics" and "two of these at A*A".
   *   also  accepted too, but nothing Altiora can look for: a subject it has no code for, or a GCSE
   *   when  the rule only applies sometimes ("if your school offers it")
   *   for   the qualifications it is about, on the row that several share
   *   unclear  the student's own subjects that may or may not count ("H1 Biology", "Design and Technology")
   *   unconfirmed  where the rule was read, when that isn't the page for this qualification
   *   sl    IB: Standard Level counts too, for every subject (true) or only for the ones named
   *   ask   what the student needs to find out, in one or two sentences
   * `also`, `when`, `unclear` and `unconfirmed` turn "you don't have it" into a question, and so does a subject Altiora doesn't
   * recognise: only a plain, complete rule can be not met.
   * @param {any} r @param {any} profile @param {string} system @param {Set<string>} hlCodes @param {Record<string, string>} codeOf @param {Check[]} checks
   */
  function compareRules(r, profile, system, hlCodes, codeOf, checks) {
    const scale = Scales.ruleFor(system), names = Array.isArray(profile.subjects) ? profile.subjects : [], ib = system === 'IB';
    const satisfied = ib ? IbHl.satisfiedHLTags(hlCodes) : new Set(), unknown = names.some((/** @type {string} */ n) => !codeOf[n]);
    for (const [i, rule] of Records.rulesFor(r.entry, system).entries()) {
      const unsure = names.filter((/** @type {string} */ n) => rule.unclear?.includes(n));
      let mathsAsk = '';
      // One subject for each code, the best grade where two subjects share one.
      const best = new Map();
      for (const s of names) {
        if (unsure.includes(s)) continue;
        const own = codeOf[s], rank = Scales.rank(system, profile.predictedGrades?.[s]);
        // Higher maths stands in for maths only when maths isn't one of their subjects.
        const code = !rule.of.includes(own) && own === 'Mathematics_Advanced' && !names.some((/** @type {string} */ n) => codeOf[n] === 'Mathematics_Standard') ? 'Mathematics_Standard' : own;
        if (!rule.of.includes(code) || (ib && !(rule.sl === true || rule.sl?.includes(s) || (satisfied.has(code) && isHigher(s))))) continue;
        // Which maths course counts here is the row's own `maths`, as for a fixed subject.
        const fit = ib && IbHl.mathsOf(s) ? IbHl.fitOne(r.entry?.maths, s) : null;
        if (fit?.state === 'ask') { unsure.push(s); mathsAsk = fit.ask; }
        if (fit && fit.state !== 'met') continue;
        const had = best.get(code);
        if (!had || (rank >= 0 && (had.rank < 0 || rank < had.rank))) best.set(code, { subject: s, have: profile.predictedGrades?.[s] ?? '', rank });
      }
      const mine = [...best.values()], text = Records.ruleText(rule, ib), open = !!(rule.also?.length || rule.when || rule.unconfirmed || unsure.length) || unknown;
      // Its own question, where the rule is what leaves it open. A rule open only for some subjects asks only when one of them is taken.
      const ask = [mathsAsk, rule.ask && (rule.unclear ? names.some((/** @type {string} */ n) => rule.unclear.includes(n)) : true) ? rule.ask : ''].filter(Boolean).join(' ');
      const add = (/** @type {CheckStatus} */ status, /** @type {string} */ yours, /** @type {any} */ gap = null) => checks.push(check(r, `rule:${i}`, `Subject rule: ${text}`, status, text, yours, gap, ask));
      if (!names.length) { add('insufficient-data', 'No subjects entered'); continue; }
      const short = rule.take - mine.length;
      if (short > 0) {
        const have = joinAnd([...mine.map(m => m.subject), ...unsure]), left = rule.of.filter((/** @type {string} */ c) => !best.has(c));
        if (open) add('insufficient-data', `${have ? `You take ${have}` : 'None of these are in your subjects'}. Altiora can’t tell whether that’s enough`);
        else add('not-met', have ? `You take ${have}` : 'None of these are in your subjects', { kind: 'subject', code: rule.of.length === 1 ? rule.of[0] : '', from: left, take: short, name: Records.ruleText({ ...rule, take: short, of: left, grades: undefined, also: undefined, when: undefined }, !!rule.sl, mine.length > 0, ib), higherLevel: ib && !rule.sl && !rule.unclear?.some((/** @type {string} */ u) => / SL$/.test(u)) });
        continue;
      }
      if (!rule.grades?.length || scale?.predicted !== 'per-subject') { add('met', `You take ${joinAnd(mine.map(m => m.subject))}`); continue; }
      const graded = mine.filter(m => m.rank >= 0).sort((a, b) => a.rank - b.rank).slice(0, rule.take);
      if (graded.length < rule.take) { add('insufficient-data', 'No predicted grade entered'); continue; }
      const need = [...rule.grades].sort((a, b) => Scales.rank(system, a) - Scales.rank(system, b));
      const low = graded.flatMap((m, k) => (m.rank > Scales.rank(system, need[k]) ? [{ subject: m.subject, have: m.have, need: need[k] }] : []));
      const yours = `Predicted ${joinAnd(graded.map(m => `${m.have} in ${m.subject}`))}`;
      if (low.length && (rule.also?.length || rule.when || rule.unconfirmed || unsure.length)) add('insufficient-data', `${yours}. Altiora can’t tell whether something else you have counts`);
      else add(low.length ? 'not-met' : 'met', yours, low.length ? { kind: 'grades', subjects: low, named: true } : null);
    }
  }

  const isHigher = (/** @type {string} */ s) => / HL$|Higher Level/.test(s);
  /**
   * Admissions tests the record names, against the student's test plans.
   * @param {any} r @param {any} profile @param {any} target @param {Check[]} checks @param {NotCompared[]} notCompared
   */
  function compareTests(r, profile, target, checks, notCompared) {
    const codes = Array.isArray(r.entry?.codes) ? r.entry.codes : [];
    const plans = Array.isArray(profile.testPlans) ? profile.testPlans : [];
    const optional = [];
    for (const code of codes) {
      if (target?.admissionTestRelations?.[code] === 'optional-lower-offer') { optional.push(code); continue; }
      const plan = plans.find(p => p?.test === code);
      const status = !plan ? 'insufficient-data' : plan.status === 'taken' ? 'met' : 'at-risk';
      const yours = !plan ? `No plan for ${code} entered`
        : plan.status === 'taken' ? 'Taken'
        : `${PLAN_LABEL[plan.status] ?? 'Not yet taken'}${plan.targetDate ? `, ${plan.targetDate}` : ''}: not yet taken`;
      checks.push(check(r, `test:${code}`, `Admissions test: ${code}`, status, `${code} (required)`, yours,
        status === 'met' ? null : { kind: 'test', test: code, planStatus: plan?.status ?? null, targetDate: plan?.targetDate ?? '' }));
    }
    if (optional.length) notCompared.push({ ...listed(r), text: `${joinAnd(optional)}: optional, can lower the offer.` });
  }
  const PLAN_LABEL = /** @type {Record<string, string>} */ ({ considering: 'Thinking about it', planned: 'Planning to sit', registered: 'Registered' });

  /**
   * @param {object} p
   * @param {{qualificationSystem?: string | null, subjects?: string[], predictedGrades?: any, currentGrades?: any, testPlans?: any[]}} p.profile
   * @param {{id: string, admissionTestRelations?: Record<string, string>, requirements?: any, grades?: any, country?: string, apRequirement?: any}} p.target
   * @param {any[]} p.records             requirement-records.js records for the target
   * @param {Iterable<string>} [p.studentCodes]    subject codes of the student's subjects
   * @param {Iterable<string>} [p.studentHLCodes]  IB: subject codes taken at Higher Level
   * @param {Record<string, string>} [p.codeOf]    subject name → code, for rules about named subjects
   * @returns {TargetResult}
   */
  function compareTarget({ profile, target, records, studentCodes = [], studentHLCodes = [], codeOf = {} }) {
    const system = profile?.qualificationSystem ?? null;
    const rule = system ? Scales.ruleFor(system) : null;
    /** @type {Check[]} */ const checks = [];
    /** @type {Listed[]} */ const unverified = [];
    /** @type {NotCompared[]} */ const notCompared = [];
    /** @type {Check[]} */ const provisional = [];
    const codes = new Set(studentCodes);
    const hlCodes = new Set(studentHLCodes);

    for (const r of records ?? []) {
      const shown = Records.displayStatus(r);
      if (shown === 'not-applicable') continue;
      // A qualification other than the student's is not theirs to compare or list.
      if (!relevantTo(r.category, system)) continue;
      if (!isVerified(r)) {
        unverified.push(listed(r));
        // What a partly checked row SEEMS to say: never a verdict, never counted.
        // counsel.js uses it only to suggest checking the source, or schoolwork.
        if (isPartly(r)) {
          if (r.category === 'admissionsTests') compareTests(r, profile, target, provisional, []);
          else if (rule && r.category === rule.recordCategory && rule.offer) {
            compareOffer(r, profile, target, /** @type {string} */ (system), provisional, [], codeOf);
            if (system === 'US_AP') apConditions(target).forEach(text => notCompared.push({ ...listed(r), text }));
            compareSubjects(r, profile, /** @type {string} */ (system), codes, hlCodes, provisional);
            compareRules(r, profile, /** @type {string} */ (system), hlCodes, codeOf, provisional);
          } else if (r.category === rule?.recordCategory) compareRules(r, profile, /** @type {string} */ (system), hlCodes, codeOf, provisional);
        }
        continue;
      }
      if (r.category === 'admissionsTests') {
        compareTests(r, profile, target, checks, notCompared);
      } else if (rule && r.category === rule.recordCategory && rule.offer) {
        compareOffer(r, profile, target, /** @type {string} */ (system), checks, notCompared, codeOf);
        if (system === 'US_AP') apConditions(target).forEach(text => notCompared.push({ ...listed(r), text }));
        if (rule.offer.from === 'course') notCompared.push({ ...listed(r), text: 'Stated in words: read it on the source.' });
        compareSubjects(r, profile, /** @type {string} */ (system), codes, hlCodes, checks);
        compareRules(r, profile, /** @type {string} */ (system), hlCodes, codeOf, checks);
      } else if (TEXT_ONLY.has(r.category) || r.category === rule?.recordCategory) {
        if (r.entry?.none) continue;   // the record states there is nothing to meet
        if (r.category === rule?.recordCategory) compareRules(r, profile, /** @type {string} */ (system), hlCodes, codeOf, checks);   // no offer to compare, but its rules can be
        notCompared.push({ ...listed(r), text: 'Stated in words: read it on the source.' });
      }
    }
    // With no checked row for the student's own qualification that lists subjects,
    // the course's subject row says which ones it needs. A row written about other qualifications is only a sign of it.
    const own = rule ? records.find(r => r.category === rule.recordCategory) : null, prereq = (records ?? []).find(r => r.category === 'subjectPrerequisites');
    const ownLists = own && (isVerified(own) || isPartly(own)) && (['aLevel', 'ib'].includes(own.category) || Records.rulesFor(own.entry, system).some((/** @type {any} */ x) => x.replaces));
    const essential = target?.requirements?.essential ?? [], borrowed = !!prereq && !ownLists && essential.length > 0 && !Records.coversQualification(prereq, system, target?.country);
    if (system && !ownLists && prereq && essential.length && (isVerified(prereq) || isPartly(prereq))) {
      const named = (/** @type {string} */ code) => (records ?? []).flatMap(r => Object.values(r.entry?.subjects ?? {}).flat()).find((/** @type {any} */ s) => s.code === code)?.name ?? code.replace(/_(Standard|Advanced)$/, '').replace(/_/g, ' ');
      compareSubjects({ ...prereq, entry: { subjects: { required: essential.map((/** @type {string} */ code) => ({ code, name: named(code) })) } } },
        profile, '', codes, hlCodes, isVerified(prereq) && !borrowed ? checks : provisional, true);
    }
    const counts = /** @type {Record<CheckStatus, number>} */ (Object.fromEntries(STATUSES.map(s => [s, checks.filter(c => c.status === s).length])));
    // One record can hold two degrees with their own requirements ("BEng/MEng"). Each is compared by itself, never mixed.
    const second = own?.entry?.otherDegree, apart = second ? records.map(r => (r === own ? { ...r, entry: { ...r.entry, ...second, degree: second.degree, otherDegree: undefined } } : r)) : null;
    const other = apart ? { records: apart, result: compareTarget({ profile, target, records: apart, studentCodes, studentHLCodes, codeOf }) } : null;
    // A preferred maths course decides nothing: it is only worth knowing.
    const prefers = system === 'IB' && own && (isVerified(own) || isPartly(own)) ? own.entry?.maths?.prefers : null, takes = prefers ? (profile.subjects ?? []).map(IbHl.mathsOf).filter(Boolean) : [];
    const preferred = takes.length && takes.every((/** @type {any} */ m) => m.course && m.course !== prefers) ? [IbHl.COURSE[prefers]] : [];
    // An older plan's "Mathematics HL" doesn't say which course it is, and this course needs to know.
    const confirmMaths = system === 'IB' && [...checks, ...provisional].some((/** @type {any} */ c) => c.key.includes('#rule:') && c.ask) && IbHl.mathsFit(own?.entry?.maths, profile.subjects ?? [])?.why === 'name';
    return { targetId: target.id, system, checks, unverified, notCompared, provisional, counts, borrowed, ...(preferred.length ? { preferred } : {}), ...(confirmMaths ? { confirmMaths } : {}), ...(other ? { other } : {}) };
  }

  const api = { compareTarget, STATUS_LABEL, STATUSES };
  if (node) module.exports = api;
  else root.AltioraTargetComparison = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
