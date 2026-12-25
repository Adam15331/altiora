// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — course-assessment.js: the ONE reading of a course for a
 * student. Search, Check my subjects, the Shortlist, Home, What if,
 * suggested courses, the printed summary and shared copies all show what
 * assess() returns, so they cannot disagree.
 *
 * It takes the facts from target-comparison.js (the student's profile set
 * against the course's requirement records) and answers four questions,
 * separately:
 *   subjects    met | missing | none-listed | unknown, and what is preferred
 *   grades      meets | close | below | unknown, and why it is unknown
 *   extras      tests, interview, portfolio, English and conditions Altiora
 *               can list but not compare
 *   confidence  how far the deciding records were checked, for which entry
 *               year, and whether that is the student's own
 * then one label and a few plain sentences.
 *
 * Rules:
 *   - Suitable subjects alone never read as a match: the label says what is
 *     known about the grades too.
 *   - A figure that was not checked against a source is not compared.
 *   - A partly checked figure is compared, and its label says "look".
 *   - A subject requirement that is missing, still open, or met gives three
 *     different results. While one is open the label says so first, and
 *     nothing calls the subjects suitable.
 *   - Requirements for another entry year say which year they are for.
 *   - Meeting requirements is never described as a chance of an offer.
 *   - Altiora's own ideas about a field never count as a requirement.
 *
 * reviewList() reads a whole list; alternatives() and ladder() suggest
 * courses and show what better grades would open; tradeoffs() compares two.
 *
 * Pure: data in, result out. No clock, network or randomness.
 * Browser: classic script, exposes `AltioraAssessment`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Records = node ? require('./requirement-records.js') : root.AltioraRequirementRecords;
  const Scales = node ? require('./grade-scales.js') : root.AltioraGradeScales;

  /**
   * @typedef {'fits' | 'close' | 'below' | 'ungraded' | 'confirm' | 'whole' | 'unclear' | 'gap' | 'missing' | 'start'} Key
   * @typedef {{kind: 'test' | 'interview' | 'portfolio' | 'language' | 'condition' | 'note', text: string, name?: string, optional?: boolean, done?: boolean, test?: boolean}} Extra
   * @typedef {{state: 'met' | 'missing' | 'level' | 'rule' | 'none-listed' | 'unknown', missing: string[], level: string[], rule: '' | 'choice' | 'unread', check: string[], asks: string[], open: boolean, has: string[], preferred: string[], sure: boolean}} Subjects
   *   open: the course requires something about subjects that Altiora can't settle. has: the required subjects they do take
   * @typedef {{state: 'meets' | 'close' | 'below' | 'unknown', reason: '' | 'no-grades' | 'few-grades' | 'whole' | 'unchecked' | 'no-offer', offer: string, yours: string, short: {subjects: number, steps: number} | null, boundary?: boolean, asks?: string, part?: boolean, named: Array<{subject: string, have: string, need: string}>, sure: boolean}} Grades
   * @typedef {{level: 'verified' | 'partly' | 'unchecked', forYear: number | null, yourYear: number | null, sameYear: boolean | null, text: string, lastChecked: string | null}} Confidence
   * @typedef {{kind: string, text: string, pieces?: Array<{kind: string, text: string}>}} Part  `pieces`: the same, in smaller parts
   * @typedef {{courseId: string, key: Key, tone: string, icon: string, label: string, subjects: Subjects, grades: Grades, extras: Extra[], confidence: Confidence, parts: Part[], sentences: string[], explanation: string,
   *   checks: {offer: any, subjects: any[], tests: any[]}}} Assessment
   */

  // Order: how useful the group is to a student looking for courses.
  // Colour says what is known about the published requirements, never how an application would go:
  //   green  confirmed for the student's own entry year, and met
  //   red    confirmed for the student's own entry year, and an essential subject isn't taken
  //   amber  everything in between: a grade short, a possible gap, or something not confirmed
  /** @type {Record<Key, {tone: string, icon: string, group: string}>} tone: an .alt-status modifier in design.css */
  const KINDS = {
    // A group holds fully and partly checked courses, so its name says “look”. Each course says how sure it is.
    fits:     { tone: 'green', icon: '✓', group: 'Your subjects and grades look right' },
    close:    { tone: 'amber', icon: '◑', group: 'Your predicted grades look right, your current ones don’t yet' },
    ungraded: { tone: 'amber', icon: '◑', group: 'Subjects look right, or none are listed. Add your grades to compare' },
    // Everything else may be right, but one thing the course requires isn’t settled.
    confirm:  { tone: 'amber', icon: '◔', group: 'A subject requirement to confirm first' },
    below:    { tone: 'amber', icon: '◯', group: 'Your predicted grades look below the published ones' },
    whole:    { tone: 'unconfirmed', icon: '◔', group: 'No set grades: the whole application is read' },
    unclear:  { tone: 'amber', icon: '◔', group: 'Not enough checked information' },
    start:    { tone: 'none', icon: '', group: 'Add your subjects to compare' },
    gap:      { tone: 'amber', icon: '◔', group: 'You may be missing a required subject' },
    missing:  { tone: 'red', icon: '✕', group: 'Missing a required subject' },
  };
  const KEYS = /** @type {Key[]} */ (Object.keys(KINDS));

  /** @param {string[]} l */
  const joinAnd = l => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  /** @template T @param {T[]} l */
  const uniq = l => [...new Set(l)];
  /** @param {string} s */
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  /** @param {any} c */
  const isOffer = c => /#offer$/.test(c.key);
  /** @param {any} c */
  const isSubject = c => /#(subject|hl):/.test(c.key);
  /** @param {any} c */
  const isTest = c => /#test:/.test(c.key);
  /** @param {any} c */
  const isRule = c => /#rule:/.test(c.key);

  /** @param {any} gap @param {string} system @returns {{subjects: number, steps: number} | null} */
  function shortBy(gap, system) {
    if (gap?.kind === 'points') return { subjects: 0, steps: gap.need - gap.have };
    if (gap?.kind !== 'grades') return null;
    return { subjects: gap.subjects.length, steps: gap.subjects.reduce((/** @type {number} */ n, /** @type {any} */ s) => n + Scales.rank(system, s.have) - Scales.rank(system, s.need), 0) };
  }

  /**
   * What a comparison says, verified checks first and partly checked ones after.
   * named: grades asked for in named subjects that the student is predicted to miss.
   * focus: every subject whose grade falls short, those first, with the highest grade needed.
   * The only place a comparison's statuses are turned into grades and subjects.
   * @param {any} result  compareTarget()
   */
  function facts(result) {
    const checks = result?.checks ?? [], all = [...checks, ...(result?.provisional ?? [])];
    const offer = all.find(isOffer) ?? null, rules = all.filter(isRule), lacks = all.filter(c => c.status === 'not-met' && c.gap?.kind === 'subject'), fixed = new Set(lacks.filter(isSubject).map(c => c.gap.code));
    // "Biology or Chemistry" adds nothing when both are already named as required and missing.
    const lacking = lacks.filter(c => !isRule(c) || c.gap.from.filter((/** @type {string} */ x) => fixed.has(x)).length < c.gap.take);
    const subjectChecks = all.filter(c => isSubject(c) || (isRule(c) && (c.status === 'met' || c.gap)));
    const named = rules.flatMap(c => (c.gap?.kind === 'grades' ? c.gap.subjects : [])), focus = new Map();
    for (const s of [...named, ...(offer?.gap?.subjects ?? [])]) if (!focus.has(s.subject) || Scales.rank(result.system, s.need) < Scales.rank(result.system, focus.get(s.subject).need)) focus.set(s.subject, s);
    /** @type {'meets' | 'close' | 'below' | 'unknown'} */
    const state = offer?.status === 'not-met' || named.length ? 'below' : offer?.status === 'met' ? 'meets' : offer?.status === 'at-risk' ? 'close' : 'unknown';
    return { all, sure: (/** @type {any} */ c) => checks.includes(c), offer, state, subjectChecks, rules, named, focus: [...focus.values()], lacking, tests: all.filter(isTest) };
  }

  /**
   * A subject rule the row states in words and no subject code can hold: "Chemistry, plus one of…",
   * "two of…", or guidance Altiora doesn't compare. Anything not plainly a preference or "none" counts,
   * so a new row is hedged until someone reads it (tests/course-assessment.test.mjs lists them).
   * @param {any} row  the subjectPrerequisites record @param {boolean} fixed  the course also names subjects every student needs
   * @returns {'' | 'choice' | 'unread'}
   */
  function ruleInWords(row, fixed) {
    const items = /** @type {string[]} */ (row?.entry?.items ?? []);
    if (items.some(i => /^Not used in Altiora/.test(i))) return 'unread';
    const CHOICE = /\bone (or two )?(\([^)]*\) )?of\b(?! them)|\btwo (of|other)\b|\bplus (an?y?|at least|two)\b|requires a second|or a Humanities|if your school offers/i;
    if (fixed) return items.some(i => !/^(preferred|recommended|advisory|gcse)/i.test(i) && CHOICE.test(i)) ? 'choice' : '';
    return items.some(i => (/^no\b/i.test(i) ? /^no (single )?required subject —|normally required/i.test(i) : !/^(preferred|recommended|advisory|gcse)|highly recommended/i.test(i)) && !/^IB:/.test(i)) ? 'choice' : '';
  }

  /**
   * Whether a course asks for nothing beyond these subjects: its fixed ones, and any subject rule that
   * always applies. For choosing subjects before there is a profile to assess, so it says nothing about
   * grades. A rule Altiora can't fully look for counts only when the listed subjects meet it.
   * @param {any} course @param {Iterable<string>} codes @param {any[]} [rules]  the qualification's own record's rules
   */
  function opensWith(course, codes, rules = []) {
    const have = new Set(codes);
    if (have.has('Mathematics_Advanced')) have.add('Mathematics_Standard');
    return (course.requirements?.essential ?? []).every((/** @type {string} */ c) => have.has(c))
      && rules.every(x => x.when || x.of.filter((/** @type {string} */ c) => have.has(c)).length >= x.take);
  }

  /**
   * @param {object} p
   * @param {any} p.course                 the course (data/courseRequirements.js)
   * @param {any} p.result                 compareTarget() for this student and course
   * @param {any[]} p.records              its requirement records
   * @param {boolean} p.hasSubjects        the student has entered subjects
   * @param {number | null} [p.entryYear]  the year the student would start this course
   * @param {any} [p.interview]            what the course's interview record says: {some: boolean}
   * @param {Iterable<string>} [p.codes]   the student's subject codes
   * @returns {Assessment}
   */
  function assess({ course, result, records, hasSubjects, entryYear = null, interview = null, codes = [] }) {
    const system = result?.system ?? null, rule = system ? Scales.ruleFor(system) : null;
    const { all, sure, offer, state: gradeState, subjectChecks, rules, named, focus, lacking } = facts(result);
    const own = rule ? records.find(r => r.category === rule.recordCategory) : null;
    const subjectRow = records.find(r => r.category === 'subjectPrerequisites');
    // The record's second degree, read by itself: a BEng beside the MEng.
    const alt = result?.other ? assess({ course, result: result.other.result, records: result.other.records, hasSubjects, entryYear, interview, codes }) : null, first = own?.entry?.degree?.name ?? '', second = own?.entry?.otherDegree?.degree?.name ?? '';
    const shown = (/** @type {any} */ r) => Records.displayStatus(r);

    /* ── Subjects ── */
    const have = new Set(codes);
    if (have.has('Mathematics_Advanced')) have.add('Mathematics_Standard');
    // A subject the course names in a required choice isn't a preference as well, whichever qualification's row holds the choice.
    const listed = new Set(records.flatMap(r => r.entry?.rules ?? []).flatMap((/** @type {any} */ x) => x.of));
    const wanted = own?.entry?.subjects?.preferred ?? (course.requirements?.preferred ?? []).map((/** @type {string} */ code) => ({ code, name: subjectName(code, records) }));
    const preferred = hasSubjects ? uniq([...(result?.preferred ?? []), ...wanted.filter((/** @type {any} */ x) => x.code && !have.has(x.code) && !listed.has(x.code)).map((/** @type {any} */ x) => x.name)]) : [];
    const subjectsRead = [own, subjectRow].some(r => r && ['verified', 'needs-review'].includes(shown(r)));
    // A subject they take, at a level Altiora can't confirm for their qualification.
    const level_ = subjectChecks.filter(c => c.status === 'insufficient-data').map(c => c.required.replace(/ \(required\)$/, ''));
    // "Further Mathematics, if your school offers it" is met by taking it.
    const settled = have.has('Mathematics_Advanced') && (subjectRow?.entry?.items ?? []).some((/** @type {string} */ i) => /^Further Mathematics .*if your school offers/i.test(i));
    // Rules held as data are answered one by one; what can't be answered is put to the student in its own words.
    // Only a rule nobody has turned into data is left as "read it on the page".
    const pending = hasSubjects ? rules.filter(c => c.status === 'insufficient-data' && c.yours !== 'No predicted grade entered') : [], check = uniq(pending.map(c => c.required));
    const ruled = check.length ? 'choice' : rules.length ? '' : subjectRow && !settled && ['verified', 'needs-review'].includes(shown(subjectRow)) ? ruleInWords(subjectRow, subjectChecks.length > 0) : '';
    const noteKey = /** @type {Record<string, string>} */ ({ UK_A_Level: 'aLevels', IB: 'ib' })[system ?? ''], note = noteKey ? course.subjectNote?.[noteKey] : null;
    // The fixed subjects they take, once each: "Chemistry at Higher Level" says more than "Chemistry".
    const taken = subjectChecks.filter(c => isSubject(c) && c.status === 'met').map(c => c.required.replace(/ \([^)]*\)/g, '')), has = uniq(taken.filter(x => !taken.some(y => y !== x && y.startsWith(x))));
    // "Chemistry at Higher Level" already says "Chemistry", and "Mathematics: Analysis and Approaches" says "Mathematics".
    const once = (/** @type {string[]} */ l) => uniq(l).filter(x => !l.includes(`${x} at Higher Level`) && !l.some(y => y.startsWith(`${x.replace(/ at Higher Level$/, '')}: `)));
    /** @type {Subjects} */
    const subjects = {
      rule: ruled, check, asks: uniq(pending.map(c => c.ask).filter(Boolean)), has, open: hasSubjects && !lacking.length && (ruled === 'choice' || level_.length > 0 || !!note), level: hasSubjects ? uniq(level_) : [],
      state: !hasSubjects ? 'unknown' : lacking.length ? 'missing' : level_.length ? 'level' : subjectChecks.length ? 'met' : ruled ? 'rule' : subjectsRead ? 'none-listed' : 'unknown',
      missing: once((lacking.some(sure) ? lacking.filter(sure) : lacking).map(c => (c.gap?.higherLevel ? `${c.gap.name.replace(/ at Higher Level$/, '')} at Higher Level` : c.gap?.name ?? c.label))),
      preferred, sure: (lacking.length ? lacking.some(sure) : subjectChecks.every(sure)) && (subjectChecks.length > 0 || (!!subjectRow && shown(subjectRow) === 'verified')),
    };

    /* ── Grades ── */
    /** @type {Grades} */
    const grades = {
      state: gradeState,
      reason: '', offer: offer?.required ?? '', yours: offer?.yours ?? '', short: focus.length ? shortBy({ kind: 'grades', subjects: focus }, system ?? '') : shortBy(offer?.gap, system ?? ''), named,
      boundary: false, sure: !!offer && sure(offer) && (offer.status === 'not-met' || rules.filter(c => c.gap?.kind === 'grades').every(sure)),
    };
    // Higher Level scores the record holds as data. Current grades below them put the offer at risk; without any, it is a question.
    const higher = all.find(c => /#hl-grades$/.test(c.key)), scored = !!own?.entry?.hlGrades && !!higher, lowNow = scored && gradeState === 'meets' && higher.status === 'at-risk', askHigher = scored && higher.status === 'insufficient-data';
    if (lowNow) grades.state = 'close';
    // A published lower boundary isn't an offer: it indicates the grades the university expects. It can differ between the programmes one record covers.
    const boundary = offer?.boundary ?? null, reached = boundary?.levels.filter((/** @type {any} */ l) => l.met) ?? [], above = boundary?.levels.filter((/** @type {any} */ l) => !l.met) ?? [], several = (boundary?.levels.length ?? 0) > 1, indicative = boundary ? `${boundary.by}’s indicative ${rule?.predicted === 'total' ? 'score' : 'grades'}` : '', line = indicative.replace(/grades$/, 'level');
    if (boundary) Object.assign(grades, { boundary: true, part: grades.state === 'meets' && above.length > 0 });
    if (own?.entry?.otherDegree && alt?.grades.offer && grades.offer) grades.asks = `${grades.offer} for the ${own.entry.degree.name}, ${alt.grades.offer} for the ${own.entry.otherDegree.degree.name}`;
    if (boundary) grades.offer = `${several ? `${boundary.levels[0].need} to ` : ''}${boundary.levels.at(-1).need}${rule?.predicted === 'total' ? ' points' : ''}${several ? ', depending on the programme' : ''}`;
    // The offer is met on what was entered, but a grade it names is blank.
    const blank = ['meets', 'close'].includes(gradeState) && rules.some(c => c.yours === 'No predicted grade entered');
    if (blank) grades.state = 'unknown';
    if (grades.state === 'unknown') {
      grades.reason = blank ? 'few-grades' : offer ? (/^No /.test(offer.yours) ? 'no-grades' : 'few-grades')
        : course.holisticAdmission ? 'whole' : own && shown(own) !== 'unverified' ? 'no-offer' : 'unchecked';
    }

    /* ── What else it asks for ── */
    /** @type {Extra[]} */ const extras = all.filter(isTest).map(c => ({ kind: /** @type {const} */ ('test'), name: c.label.replace('Admissions test: ', ''), text: `${c.label}. ${c.yours}.`, done: c.status === 'met' }));
    for (const [t, rel] of Object.entries(course.admissionTestRelations ?? {})) if (rel === 'optional-lower-offer') extras.push({ kind: 'test', name: t, text: `${t}: optional, and can lower the offer.`, optional: true });
    if (interview) extras.push({ kind: 'interview', text: interview.some ? 'Interviews some applicants.' : 'Interviews applicants.', optional: false });
    const other = records.find(r => r.category === 'otherRequirements'), portfolio = other && shown(other) !== 'unverified'
      ? (other.entry?.items ?? []).find((/** @type {string} */ i) => /portfolio/i.test(i) && !/^no\b|lists no portfolio|not (accepted|considered|required|needed)/i.test(i)) : null;
    if (portfolio) extras.push({ kind: 'portfolio', text: `Portfolio: ${portfolio}.`.replace(/\.\.$/, '.'), optional: /optional/i.test(portfolio) });
    const english = records.find(r => r.category === 'englishLanguage');
    if (english && ['verified', 'needs-review'].includes(shown(english)) && !english.entry?.none) extras.push({ kind: 'language', text: 'English language: check whether you need to show a test result.' });
    const gcse = system === 'UK_A_Level' && (subjectRow?.entry?.items ?? []).some((/** @type {string} */ i) => /\bGCSEs?\b/.test(i));
    const conditions = [...(gcse ? ['GCSE grades: read them on the official page.'] : []),...all.filter(c => /#hl-grades$/.test(c.key)).map(c => `Higher Level grades: ${c.required}.`),
      ...(result?.notCompared ?? []).filter((/** @type {any} */ n) => /^Further condition: /.test(n.text)).map((/** @type {any} */ n) => n.text)];
    conditions.forEach(text => extras.push({ kind: 'condition', text }));
    // A test only some applicants need, on facts Altiora doesn't hold: said in full, never planned for.
    const testRow = records.find(r => r.category === 'admissionsTests')?.entry, maybe = testRow?.conditional?.[system ?? ''] ?? '';
    if (maybe) extras.push({ kind: 'condition', text: maybe, test: true, ...(testRow.ownTest ? { name: testRow.ownTest } : {}) });
    if (note) extras.push({ kind: 'note', text: `The university’s page also asks for “${note}”. Altiora can’t check this for you.` });

    /* ── How sure ── */
    const deciding = [offer && own, subjectChecks.length || !offer ? (subjectChecks.length && own && subjectChecks[0].requirementId === own.id ? own : subjectRow) : null].filter(Boolean);
    const statuses = deciding.map(shown), years = uniq(deciding.map(r => r.entryYear).filter(Number.isFinite));
    const level = !deciding.length || statuses.includes('unverified') ? 'unchecked' : statuses.every(s => s === 'verified') && !result?.borrowed ? 'verified' : 'partly';
    const forYear = years.length ? Math.min(...years) : null;
    const sameYear = forYear == null || entryYear == null ? null : forYear === entryYear;
    /** @type {Confidence} */
    const confidence = { level, forYear, yourYear: entryYear, sameYear, text: '', lastChecked: deciding.map(r => r.lastChecked).filter(Boolean).sort()[0] ?? null };
    confidence.text = level === 'unchecked' ? 'Altiora hasn’t checked enough of this course’s requirements, so read them on the official page.'
      : sameYear === false ? `These requirements are for ${forYear} entry${level === 'partly' ? ', and some details aren’t confirmed' : ''}. ${/** @type {number} */ (forYear) < /** @type {number} */ (entryYear) ? `The ones for ${entryYear}, when you’d start, haven’t been checked yet.` : `You’d start in ${entryYear}, so ask which ones apply to you.`}`
      : level === 'partly' ? `Some of the details${forYear ? ` for ${forYear} entry` : ''} aren’t confirmed yet, so check the official page.`
      : `Checked on the university’s page${forYear ? ` for ${forYear} entry` : ''}.`;
    const undated = level === 'partly' && !years.length && deciding.some(r => r.entry?.entryYearUnknown);
    if (undated) confidence.text = 'The university’s page doesn’t say which entry year this is for, so check it before you rely on it.';
    // A missing subject the page asks of the student's own qualification is confirmed, whatever the rest is.
    // Both are about one course alone, so several courses together still say them for each (together()).
    const borrowed = !!result?.borrowed && level === 'partly' && !(subjects.state === 'missing' && subjects.sure);
    if (borrowed) confidence.text = `The subjects come from what the university asks of students with other qualifications${forYear ? ` for ${forYear} entry` : ''}. Altiora hasn’t confirmed them for yours, so ask the university.`;

    /* ── One label ── */
    /** @type {Key} */
    const key = !hasSubjects ? 'start' : subjects.state === 'missing' ? (subjects.sure && sameYear !== false ? 'missing' : 'gap')
      : grades.state === 'below' ? 'below' : subjects.open ? 'confirm' : askHigher && grades.state === 'meets' && subjects.state !== 'unknown' ? 'ungraded' : grades.state === 'close' ? 'close' : grades.state === 'meets' ? (subjects.state === 'unknown' ? 'unclear' : 'fits')
        : grades.reason === 'whole' ? 'whole' : ['no-grades', 'few-grades'].includes(grades.reason) && subjects.state !== 'unknown' ? 'ungraded' : 'unclear';
    // Guidance to read ("we suggest four years of maths") is not a requirement, so it leaves the label standing.
    const none = subjects.state === 'none-listed', guide = subjects.state === 'rule' && subjects.rule === 'unread', certain = subjects.sure && !subjects.rule && (grades.sure || !offer), suit = subjects.sure ? 'Subjects fit' : 'Subjects look right';
    const words = /** @type {Record<Key, string>} */ ({
      fits: boundary && !guide ? `${none ? 'No required subjects listed' : suit}. ${rule?.predicted === 'total' ? 'Total reaches' : 'Grades reach'} ${line}${above.length ? ' for some programmes' : ''}` : guide ? 'Grades look right. Subject advice to read' : none ? (certain ? 'Grades fit. No required subjects listed' : 'Grades look right. No required subjects listed') : certain ? 'Subjects and grades fit' : 'Subjects and grades look right',
      close: boundary ? `Predicted ${rule?.predicted === 'total' ? 'total reaches' : 'grades reach'} ${line}, current grades to work on` : 'Predicted grades fit, current grades don’t yet',
      confirm: subjects.state === 'level' ? 'Subject level to confirm' : subjects.rule === 'choice' ? 'Subject requirement to confirm' : 'One requirement to confirm',
      below: boundary && offer?.status === 'not-met' ? `${rule?.predicted === 'total' ? 'Total' : 'Grades'} below ${line}` : alt && offer?.status === 'not-met' && alt.grades.state === 'meets' ? `${grades.sure ? `${alt.key === 'ungraded' ? 'Total meets' : 'Meets'} the ${second} offer, not the ${first}` : `Looks right for the ${second}, below the ${first} offer`}` : offer?.status !== 'not-met' ? `${named.length === 1 ? 'One grade' : 'Some grades'} ${grades.sure ? '' : named.length === 1 ? 'looks ' : 'look '}below what it asks for` : grades.sure ? 'Grades below the offer' : 'Grades look below the offer',
      ungraded: askHigher && offer?.status === 'met' ? `${boundary ? `Total reaches ${indicative}` : `${suit}, and so does your total`}. Higher Level grades to check` : guide || none ? 'Grades not compared yet' : `${suit}. Grades not compared yet`,
      whole: subjects.state === 'met' ? `${suit}. No set grades` : 'No set grades: whole application read',
      unclear: subjects.state === 'met' ? `${suit}. Grades can’t be compared` : 'Not enough checked information',
      missing: 'Missing a required subject',
      gap: subjects.sure ? 'Missing a required subject' : 'May be missing a required subject',
      start: 'Add your subjects to compare',
    });
    const dated = sameYear === false && !['start', 'whole', 'unclear', 'ungraded'].includes(key);
    const label = words[key] + (key === 'below' && subjects.open ? '. Subject to confirm' : '') + (dated ? ` (${forYear} entry)` : '');
    // Green is for what is known, for the student's own year. Anything less is amber.
    const known = key !== 'fits' || (certain && sameYear !== false && !above.length), tone = !known ? 'amber' : KINDS[key].tone;

    /* ── In plain words ── */
    /** The sentences, each with the job it does, so several courses can be described together (together()). @type {Part[]} */ const parts = [];
    const say = { push: (/** @type {string[]} */ ...t) => { t.forEach(text => parts.push({ kind: 'other', text })); } }, tell = (/** @type {string} */ kind, /** @type {string} */ text, /** @type {Array<{kind: string, text: string}>} */ pieces = []) => { parts.push({ kind, text, pieces }); };
    const mine = grades.yours.replace(/^Predicted /, '').replace(/;.*$/, '').replace(/ \(\d needed\)$/, '');
    const total = rule?.predicted === 'total', published = boundary ? indicative : `the published ${first ? `${first} ` : ''}offer`;
    const beyond = above.map((/** @type {any} */ x) => `${x.for} (${x.need})`).join(' or ');
    const pred = `your predicted ${total ? 'total' : 'grades'} (${mine})`, be = total ? 'is' : 'are', meet = total ? 'meets' : 'meet';
    const asked = `${joinAnd(named.map(s => `${s.need} in ${s.subject}`))}, and you’re predicted ${named.length === 1 ? named[0].have : joinAnd(named.map(s => `${s.have} in ${s.subject}`))}`;
    // One indicative figure is stated beside the student's own, with no verdict: neither "meets" nor "not eligible".
    const beside = boundary && !several && ['meets', 'close', 'below'].includes(grades.state) ? [`${indicative} ${be} ${total ? `${boundary.levels[0].need} IB points` : boundary.levels[0].need}. Your predicted ${total ? 'score' : 'grades'} ${be} ${mine.replace(/ points$/, '')}`,
      ...(lowNow ? [`It also asks for ${higher.required}, and your current ones are lower`] : grades.state === 'close' ? ['Your current grades are lower'] : grades.state === 'below' && offer?.status !== 'not-met' ? [`It also asks for ${asked}`] : [])].join('. ') : '';
    const gradeClause = beside ? beside : boundary && grades.state === 'meets' ? `${pred} ${total ? 'reaches' : 'reach'} ${published} for ${above.length ? `some programmes (${reached.map((/** @type {any} */ x) => x.need).join(' and ')}), but not for ${beyond}` : `every programme (${grades.offer.split(',')[0]})`}`
      : lowNow ? `${pred} ${meet} ${published} (${grades.offer}), but it also asks for ${higher.required}, and your current ones are lower`
      : grades.state === 'below' && offer?.status !== 'not-met' ? (offer ? `${pred} ${meet} ${published} overall (${grades.offer}), but it also asks for ${asked}` : `it asks for ${asked}`)
      : grades.state === 'below' ? `${pred} ${be} below ${published} (${grades.offer})`
      : grades.state === 'close' ? `${pred} ${meet} ${published} (${grades.offer}), but your current grades don’t yet`
        : grades.state === 'meets' ? `${pred} ${meet} ${published} (${grades.offer})` : '';
    const instead = lacking.find(c => c.gap?.instead)?.gap.instead ?? '';
    if (!hasSubjects) say.push('Add the subjects you take, and Altiora can compare them with this course.');
    else if (subjects.state === 'missing') {
      say.push(`${key === 'gap' && subjects.sure ? `For ${forYear} entry, this course requires` : `This course ${subjects.sure ? 'requires' : 'seems to require'}`} ${joinAnd(subjects.missing)}, which you ${instead ? 'don’t take' : subjects.missing.some(m => / at Higher Level$/.test(m)) ? 'don’t take at that level' : 'don’t take'}.${instead ? ` You take ${instead}, which isn’t the one it asks for.` : ''} Ask the university or your school about it before you plan around this course.`);
      if (gradeClause) tell('grades', `${cap(gradeClause)}.`);
    } else {
      const start = subjects.open ? '' : subjects.state === 'met' ? (subjects.sure ? 'Your subjects are suitable for this course' : 'Your subjects look suitable for this course') : none ? 'This course doesn’t list any required subjects' : '';
      const ask = subjects.state === 'level' ? `This course requires ${joinAnd(subjects.level)}. You take the subject, but Altiora hasn’t checked which level counts for your qualification, so ask the university.` : '';
      // What isn't settled comes first, then what is.
      if (ask) say.push(ask);
      if (check.length) say.push(...uniq(pending.map(c => c.ask || `This course requires ${c.required}. Altiora can’t tell whether you have that, so check it on the official page.`)));
      else if (subjects.rule === 'choice' && !note) say.push('This course has a subject requirement Altiora can’t compare. Read it under Entry requirements, and check that you meet it.');
      else if (guide) say.push('Altiora hasn’t compared your subjects with this course. Read what it suggests under Entry requirements.');
      if (note) say.push(extras[extras.length - 1].text);
      if (subjects.open && has.length) say.push(`You take ${joinAnd(has)}, which it ${subjects.sure ? 'requires' : 'seems to require'}.`);
      const joined = !!gradeClause && !!start && !beside;
      if (beside && start) tell('subjects', `${start}.`);
      if (joined) tell('fit', `${start}, ${grades.state === 'below' && offer?.status === 'not-met' ? 'but' : 'and'} ${gradeClause}.`, [{ kind: 'subjects', text: `${start}.` }, { kind: 'grades', text: `${cap(gradeClause)}.` }]);
      else if (gradeClause) tell('grades', `${cap(gradeClause)}.`);
      else say.push(start ? `${start}.` : subjects.open || guide ? '' : 'Altiora hasn’t checked which subjects this course needs.');
    }
    if (boundary && gradeClause) say.push(`${offer?.status === 'not-met' ? '' : `Reaching ${total ? 'it' : 'them'} isn’t an offer. `}Admission is competitive and considers other factors.`);
    const askFor = (/** @type {any} */ c, /** @type {string} */ who) => `${who} also asks for ${c.required}. Altiora only has your predicted total, so add your current Higher Level grades to compare them.`;
    if (askHigher && grades.state === 'meets' && subjects.state !== 'missing') say.push(askFor(higher, first ? `The ${first}` : 'It'));
    /** The record's second degree, in its own sentences. */
    const secondDegree = () => {
      if (!alt || !hasSubjects || subjects.state === 'missing') return;
      const is = own.entry.degree, two = own.entry.otherDegree.degree, asks = `The ${second} asks for ${alt.grades.offer}`;
      const named2 = joinAnd(alt.grades.named.map((/** @type {any} */ s) => `${s.need} in ${s.subject}`));
      const its = result.other.result, altHigher = [...its.checks, ...its.provisional].find((/** @type {any} */ c) => /#hl-grades$/.test(c.key));
      say.push(...(grades.state === 'below' && alt.grades.state === 'meets' ? [`${total ? 'It' : 'They'} ${meet} the ${second} offer (${alt.grades.offer}).`, `The ${second} (${two.code}) and ${first} (${is.code}) are separate choices when you apply, so check which one you pick.`, ...(alt.key === 'ungraded' && altHigher ? [askFor(altHigher, `The ${second}`)] : [])]
        : grades.state === 'below' && alt.grades.state === 'close' ? [`${total ? 'It meets' : 'They meet'} the ${second} offer (${alt.grades.offer}), but your current grades don’t yet${altHigher ? `: it also asks for ${altHigher.required}` : ''}.`]
        : grades.state === 'below' && alt.grades.state === 'below' ? [`${asks}${named2 ? `, with ${named2}` : ''}, which ${total ? 'your total doesn’t' : 'your grades don’t'} meet either.`]
        : [`${asks}${alt.key === 'fits' && grades.state !== 'meets' ? ', which your grades meet' : ''}.`]));
    };
    if (gradeClause) secondDegree();
    if (hasSubjects && !gradeClause) {
      if (grades.reason === 'no-grades') say.push(`Add your predicted ${total ? 'total to compare it' : 'grades to compare them'} with ${published} (${grades.offer}).`);
      else if (grades.reason === 'few-grades') say.push(`Add predicted grades for more of your subjects to compare them with ${published} (${grades.offer}).`);
      else if (grades.reason === 'whole') say.push('This university reads your whole application, so there’s no set of grades that’s enough on its own.');
      else if (grades.reason === 'no-offer') say.push('It doesn’t give grades for your qualification in a form Altiora can compare.');
      else if (subjects.state !== 'unknown') say.push('Altiora hasn’t checked the grades it asks for with your qualification.');
    }
    if (!gradeClause) secondDegree();
    if (named.length && offer?.status === 'not-met' && subjects.state !== 'missing') say.push(`${first ? `The ${first}` : 'It'} also asks for ${asked}.`);
    if (subjects.state === 'missing' && subjects.rule === 'choice') say.push(...(check.length ? uniq(pending.map(c => c.ask || `It also requires ${c.required}. Altiora can’t tell whether you have that.`)) : ['It has another subject requirement too. Read it under Entry requirements.']));
    if (preferred.length && subjects.state !== 'missing') say.push(`It prefers ${joinAnd(preferred)}, which you don’t take. Check how much that matters.`);
    if (note && subjects.state === 'missing') say.push(extras[extras.length - 1].text);
    const tests = extras.filter(e => e.kind === 'test' && !e.optional && !e.done).map(e => e.name);
    const need = [tests.length ? `for ${tests.length === 1 ? `an admissions test (${tests[0]})` : `admissions tests (${joinAnd(/** @type {string[]} */ (tests))})`}` : '',
      interview && !interview.some ? 'for an interview' : '', portfolio && !/optional/i.test(portfolio) ? 'a portfolio' : ''].filter(Boolean);
    if (hasSubjects && maybe) say.push(maybe);
    if (hasSubjects && need.length) tell('prepare', `You would also need to prepare ${joinAnd(need).replace(/ and for an interview/, ' and an interview')}.`, [{ kind: 'prepare', text: `Also needs ${joinAnd([.../** @type {string[]} */ (tests), ...(interview && !interview.some ? ['an interview'] : []), ...(portfolio && !/optional/i.test(portfolio) ? ['a portfolio'] : [])])}.` }]);
    if (conditions.some(t => !scored || !t.startsWith('Higher Level grades: ')) && ['meets', 'close'].includes(grades.state)) say.push(rules.length ? 'Read its full conditions on the official page too.' : 'It also sets conditions Altiora can’t compare, so read them on the official page.');
    if (hasSubjects && !(level === 'unchecked' && !gradeClause && grades.reason === 'unchecked' && subjects.state === 'unknown')) tell(borrowed || undated ? 'other' : 'sure', confidence.text);
    else if (hasSubjects) tell('sure', 'Read the requirements on the official page.');
    if ((key === 'fits' || key === 'close') && !boundary) say.push('Meeting the requirements isn’t the same as an offer.');

    return { courseId: course.id, key, tone, icon: known ? KINDS[key].icon : KINDS.close.icon, label, subjects, grades, extras, confidence, parts: parts.filter(p => p.text), sentences: parts.map(p => p.text).filter(Boolean), explanation: parts.map(p => p.text).filter(Boolean).join(' '),
      checks: { offer, subjects: lacking, tests: all.filter(isTest).map(c => ({ ...c, sure: sure(c) })) } };
  }

  /* ─── Several courses on one page ─── */
  /** A sentence about one course, for all of the courses it is true of. @param {string} t */
  const forAll = t => [[/^This course doesn’t list\b/, 'These courses don’t list'], [/^This course (seem|require|ask)s\b/, 'These courses $1'], [/\bthis course requires\b/, 'these courses require'], [/^This course has a subject requirement\b/, 'Each of these courses has a subject requirement'], [/\bwhich it requires\./, 'which they require.'], [/\bwhich it seems to require\./, 'which they seem to require.'], [/\bisn’t the one it asks for\b/, 'isn’t the one they ask for'],
    [/^This university reads your whole application\b/, 'These universities read your whole application'], [/\bfor this course\b/, 'for these courses'], [/\bwith this course\b/, 'with these courses'], [/\bplan around this course\b/, 'plan around them'], [/\bthis course needs\b/, 'these courses need'],
    [/^It doesn’t give\b/, 'They don’t give'], [/^It (also )?(ask|prefer|require|set)s\b/, 'They $1$2'], [/\bgrades it asks for\b/, 'grades they ask for'], [/\bRead what it suggests\b/, 'Read what they suggest'], [/\bRead its full conditions\b/, 'Read their full conditions'],
    [/\bthe published offer\b/, 'each published offer'], [/\bthe official page\b/, 'each official page'], [/^The university’s page\b/, 'Each university’s page']].reduce((x, [from, to]) => x.replace(/** @type {RegExp} */ (from), /** @type {string} */ (to)), t);

  /**
   * Saved courses for one page: what is true of several is said once, above them, and each course keeps only what is
   * its own. The sentences are the ones a course has alone, so the two can't disagree.
   * @param {Assessment[]} list
   * @returns {{about: string[], groups: Array<{key: Key, label: string, shared: string[], courses: Array<{id: string, level: Confidence['level'], own: string[]}>}>}}
   */
  function together(list) {
    const compared = list.filter(a => a.key !== 'start'), read = compared.filter(a => a.confidence.level !== 'unchecked');
    // The year is one line when it is the same year for all of them. Otherwise each course says its own.
    const years = uniq(read.map(a => `${a.confidence.forYear} ${a.confidence.yourYear}`)), oneYear = years.length === 1;
    const { forYear, yourYear, sameYear } = read[0]?.confidence ?? { forYear: null, yourYear: null, sameYear: null };
    const about = [];
    if (oneYear && forYear != null) about.push(sameYear === false ? `${read.length === compared.length ? 'These requirements' : 'The checked requirements'} are for ${forYear} entry. ${forYear < Number(yourYear) ? `The ones for ${yourYear}, when you’d start, haven’t been checked yet.` : `You’d start in ${yourYear}, so ask which ones apply to you.`}` : `${read.length === compared.length ? 'These requirements' : 'The checked requirements'} are for ${forYear} entry.`);
    if (read.some(a => a.confidence.level === 'partly')) about.push('Partly verified means some details aren’t confirmed yet, so check the official page.');
    if (read.length < compared.length) about.push('Not verified means Altiora hasn’t checked enough of the requirements, so read them on the official page.');

    const plain = (/** @type {Assessment} */ a) => (oneYear || a.confidence.level === 'unchecked' ? a.label.replace(/ \(\d{4} entry\)$/, '') : a.label);
    const same = (/** @type {string} */ label) => label.replace('Grades look below', 'Grades below');   // how sure is said beside each course
    const heads = uniq(KEYS.flatMap(k => list.filter(a => a.key === k).map(a => same(plain(a)))));
    const groups = heads.map(head => {
      const own = list.filter(a => same(plain(a)) === head), many = own.length > 1;
      const lines = own.map(a => a.parts.filter(p => p.kind !== 'sure' || (!oneYear && a.confidence.level !== 'unchecked')).flatMap(p => (p.pieces?.length && (many || p.kind === 'prepare') ? p.pieces : [p])).map(p => p.text));
      // An offer is printed beside its course, so the sentence without it is the same sentence for several.
      const bare = (/** @type {string} */ t, /** @type {number} */ i) => (own[i].grades.offer ? t.replace(` (${own[i].grades.offer})`, '') : t);
      const shared = many ? uniq(lines[0].map(t => bare(t, 0))).filter(t => lines.every((l, i) => l.some(x => bare(x, i) === t))) : [];
      // Suitable subjects for most of them: said once, and a course that differs already says so itself.
      const suits = 'Your subjects are suitable for this course.', fit = lines.filter(l => l.includes(suits)).length;
      const mostly = many && !shared.includes(suits) && fit > 2 && fit > own.length / 2;
      return { key: own[0].key, label: own.map(plain).find(l => l !== head) ?? head, shared: [...(mostly ? ['Your subjects are suitable for these courses, unless a course below says otherwise.'] : []), ...shared.map(forAll)],
        courses: own.map((a, i) => ({ id: a.courseId, level: a.confidence.level, own: lines[i].filter(t => !shared.includes(bare(t, i)) && !(mostly && t === suits)) })) };
    });
    return { about, groups };
  }

  /**
   * What the course publishes, as one fact: an offer, both degrees' offers where a record holds two, or a lower boundary, never called an offer.
   * @param {Assessment} a @returns {{label: string, text: string}}
   */
  const offerFact = a => ({ label: a.grades.boundary ? (/points/.test(a.grades.offer) ? 'Indicative score' : 'Indicative grades') : 'Asks for', text: a.grades.asks ?? a.grades.offer });

  /**
   * The four parts as short facts, for a card, a comparison or a copy.
   * @param {Assessment} a @returns {Array<{label: string, text: string}>}
   */
  function describe(a) {
    const s = a.subjects, g = a.grades;
    const subjects = s.state === 'missing' ? `${s.sure ? 'Missing' : 'May be missing'}: ${joinAnd(s.missing)}.` : s.open ? `To confirm: ${s.state === 'level' ? `the level of ${joinAnd(s.level)}` : s.check.length ? s.check.join('; ') : 'a requirement Altiora can’t compare'}.${s.has.length ? ` You take ${joinAnd(s.has)}.` : ''}`
      : s.state === 'rule' ? 'Not compared. Read its advice.' : s.state === 'met' ? (s.sure ? 'You have the ones it requires.' : 'You seem to have the ones it requires.') : s.state === 'none-listed' ? 'None listed as required.' : 'Not enough information.';
    const fact = offerFact(a), grades = g.offer ? `${fact.label} ${fact.text}${g.named.length ? `, with ${joinAnd(g.named.map(x => `${x.need} in ${x.subject}`))}` : ''}. You: ${g.yours.replace(/^No .*/, 'not added yet')}.` : g.reason === 'whole' ? 'None set. The whole application is read.' : 'Not enough information.';
    return [
      { label: 'Subjects', text: `${subjects}${s.preferred.length ? ` Also prefers ${joinAnd(s.preferred)}.` : ''}` },
      { label: 'Grades', text: grades },
      { label: 'Also asks for', text: a.extras.map(e => e.text).join(' ') || 'Nothing else listed.' },
      { label: 'How sure', text: a.confidence.text },
    ];
  }

  /** The subject's name as a requirement row gives it. @param {string} code @param {any[]} records */
  function subjectName(code, records) {
    for (const r of records ?? []) for (const list of Object.values(r.entry?.subjects ?? {})) for (const s of /** @type {any[]} */ (list)) if (s.code === code) return s.name;
    return code === 'Mathematics_Standard' ? 'Mathematics' : code === 'Mathematics_Advanced' ? 'Further Mathematics' : code.replace(/_/g, ' ');
  }

  /* ─── Subjects alone, and what two choices of them change ─── */

  /**
   * Where a course stands on subjects alone. Every count of courses “for these subjects” uses this.
   *   fits     every subject rule Altiora holds is met. sure: checked in full, or only partly
   *   missing  the checked page asks for a subject that isn't there
   *   check    Altiora can't say. why: maybe (a partly checked page seems to ask for more), level, choice, unread, unknown
   * The year is part of the answer: a rule for another entry year is not a rule for the student's own.
   * @typedef {{kind: 'fits' | 'missing' | 'check', why: '' | 'maybe' | 'level' | 'choice' | 'unread' | 'unknown', need: string[], sure: boolean, forYear: number | null, sameYear: boolean | null}} Standing
   * @param {Pick<Assessment, 'subjects' | 'confidence'>} a @returns {Standing}
   */
  function standing(a) {
    const s = a.subjects, { forYear, sameYear } = a.confidence;
    /** @param {Standing['kind']} kind @param {Standing['why']} [why] @param {string[]} [need] */
    const is = (kind, why = '', need = []) => ({ kind, why, need, sure: s.sure, forYear, sameYear });
    if (s.state === 'missing') return s.sure ? is('missing', '', s.missing) : is('check', 'maybe', s.missing);
    if (s.state === 'level') return is('check', 'level', s.level);
    if (s.open || s.rule || s.state === 'rule') return is('check', s.rule === 'unread' ? 'unread' : 'choice');
    return s.state === 'unknown' ? is('check', 'unknown') : is('fits');
  }

  /**
   * The same before a qualification is chosen. Subjects go by name and levels can't be checked, so a subject
   * that isn't there is only ever something to check.
   * @param {any} course @param {any[]} records @param {string[]} codes @param {number | null} [entryYear] @returns {Standing}
   */
  function standingByName(course, records, codes, entryYear = null) {
    const row = records.find(r => r.category === 'subjectPrerequisites'), have = new Set(codes), all = /** @type {string[]} */ (course.requirements?.essential ?? []);
    if (have.has('Mathematics_Advanced')) have.add('Mathematics_Standard');
    const lacks = all.filter(c => !have.has(c)), forYear = row?.entryYear ?? null, read = !!row && ['verified', 'needs-review'].includes(Records.displayStatus(row));
    const settled = have.has('Mathematics_Advanced') && (row?.entry?.items ?? []).some((/** @type {string} */ i) => /^Further Mathematics .*if your school offers/i.test(i)), rule = settled ? '' : ruleInWords(row, all.length > 0) || (records.some(r => (r.entry?.rules ?? []).some((/** @type {any} */ x) => x.of.filter((/** @type {string} */ c) => have.has(c)).length < x.take)) ? 'choice' : '');
    /** @param {Standing['kind']} kind @param {Standing['why']} [why] @param {string[]} [need] */
    const is = (kind, why = '', need = []) => ({ kind, why, need, sure: !!row && Records.displayStatus(row) === 'verified', forYear, sameYear: forYear == null || entryYear == null ? null : forYear === entryYear });
    return lacks.length ? is('check', 'maybe', lacks) : !read || !all.length ? is('check', 'unknown') : rule ? is('check', rule) : is('fits');
  }

  /**
   * Two choices of subjects, course by course. Totals can match while the courses don't, so nothing here is worked
   * out from totals.
   * @template T
   * @typedef {{a: Record<Standing['kind'], T[]>, b: Record<Standing['kind'], T[]>, onlyA: T[], onlyB: T[], worseA: T[], worseB: T[], same: T[]}} Difference
   *   onlyA: fits with A and not with B. worseA: missing a subject with A and only to check with B
   */
  /** @template T @param {T[]} list @param {(x: T) => Standing} a @param {(x: T) => Standing} b @returns {Difference<T>} */
  function compareStandings(list, a, b) {
    /** @param {(x: T) => Standing} of @returns {Record<Standing['kind'], T[]>} */
    const by = of => ({ fits: list.filter(x => of(x).kind === 'fits'), check: list.filter(x => of(x).kind === 'check'), missing: list.filter(x => of(x).kind === 'missing') });
    /** @param {Standing['kind']} x @param {Standing['kind'][]} y */
    const both = (x, y) => list.filter(c => a(c).kind === x && y.includes(b(c).kind));
    return { a: by(a), b: by(b), onlyA: both('fits', ['check', 'missing']), onlyB: list.filter(c => b(c).kind === 'fits' && a(c).kind !== 'fits'),
      worseA: both('missing', ['check']), worseB: both('check', ['missing']), same: both('fits', ['fits']) };
  }

  /**
   * That difference in words. A course that needs checking is never said to be closed, lost or out of reach.
   * @template T
   * @param {Difference<T>} d
   * @param {{what: string, a: string[], b: string[], readA: (x: T) => Standing, readB: (x: T) => Standing}} p
   *   what: “computer science”. a, b: the subjects only that choice has
   * @returns {string[]}
   */
  function differenceText(d, { what, a, b, readA, readB }) {
    const n = (/** @type {number} */ k, more = 'more ') => `${k} ${more}${what} ${k === 1 ? 'course' : 'courses'}`;
    const without = (/** @type {string[]} */ mine, /** @type {string[]} */ theirs) => (mine.length ? `With ${joinAnd(mine)}` : `Without ${joinAnd(theirs)}`);
    /** What the same courses are with the other choice. @param {T[]} l @param {(x: T) => Standing} of */
    const otherwise = (l, of) => {
      const miss = l.filter(x => of(x).kind === 'missing').length, check = l.length - miss;
      if (l.length === 1) return miss ? 'it asks for a subject you wouldn’t have' : 'it needs checking';
      const all = l.length === 2 ? 'both' : `all ${l.length}`;
      return !miss ? `${all} need checking` : !check ? `${all} ask for a subject you wouldn’t have` : `${miss} ${miss === 1 ? 'asks' : 'ask'} for a subject you wouldn’t have and ${check} ${check === 1 ? 'needs' : 'need'} checking`;
    };
    /** @param {T[]} l @param {string[]} mine @param {string[]} theirs @param {(x: T) => Standing} of */
    const gains = (l, mine, theirs, of) => (l.length ? [`${without(mine, theirs)}, ${mine === b && d.onlyA.length ? `it’s ${l.length} other ${l.length === 1 ? 'course' : 'courses'}` : `you appear to have the subjects for ${n(l.length)}`}. ${theirs.length ? `With ${joinAnd(theirs)}${mine.length ? ' instead' : ''}` : `Without ${mine.length === 1 ? 'it' : 'them'}`}, ${otherwise(l, of)}.`] : []);
    const say = [];
    if (!d.onlyA.length && !d.onlyB.length) say.push(d.same.length ? `Either way, you appear to have the subjects for the same ${n(d.same.length, '')}.` : `Altiora can’t confirm the subjects for any ${what} course either way.`);
    else if (d.onlyA.length === d.onlyB.length) say.push('The totals match, but the courses are different.');
    say.push(...gains(d.onlyA, a, b, readB), ...gains(d.onlyB, b, a, readA));
    [[d.worseA, a, b], [d.worseB, b, a]].forEach(([l, mine, theirs]) => { if (l.length) say.push(`${without(/** @type {string[]} */ (mine), /** @type {string[]} */ (theirs))}, ${l.length === 1 ? '1 other course asks' : `${l.length} other courses ask`} for a subject you wouldn’t have. Otherwise ${l.length === 1 ? 'it needs' : 'they need'} checking.`); });
    return say;
  }

  /**
   * Which entry year a set of requirements is for, when it isn't the student's own. Empty when it is, or isn't known.
   * @param {Array<{forYear: number | null, sameYear: boolean | null}>} list @param {number | null} yourYear
   */
  function yearText(list, yourYear) {
    const old = list.filter(x => x.sameYear === false);
    if (!old.length || !yourYear) return '';
    const years = uniq(old.map(x => String(x.forYear))).sort().join(' and ');
    return `${old.length === list.length ? 'These requirements are' : `${old.length} of these ${old.length === 1 ? 'is' : 'are'}`} for ${years} entry. You’d start in ${yourYear}, so check again before you apply.`;
  }

  /* ─── A whole list ─── */

  /** Several grades away: three steps on a grade scale, or four IB points. @param {Assessment} a */
  const isFar = a => a.key === 'below' && !!a.grades.short && a.grades.short.steps >= (a.grades.short.subjects ? 3 : 4);

  /**
   * What a saved list looks like as a whole. Nothing here suggests removing a course.
   * @param {Array<{id: string, name: string, assessment: Assessment}>} items  in the student's order
   */
  function reviewList(items) {
    const of = (/** @type {Key[]} */ ...ks) => items.filter(x => ks.includes(x.assessment.key));
    // Reaching a lower boundary isn't meeting an offer, so it is never counted as within the student's grades.
    const met = of('fits', 'close'), least = met.filter(x => x.assessment.grades.boundary), within = met.filter(x => !least.includes(x)), above = of('below'), missing = of('missing', 'gap'), whole = of('whole'), confirm = of('confirm'), open = [...of('unclear', 'ungraded', 'start'), ...least], totals = of('ungraded').length === items.length && items.every(x => x.assessment.grades.state === 'meets');
    // An indicative level isn't something a university asks for.
    const asks = above.some(x => x.assessment.grades.boundary) ? 'looks' : 'asks';
    const compared = within.length + above.length, far = above.filter(x => isFar(x.assessment));
    const n = (/** @type {number} */ k, one = 'course', many = 'courses') => `${k} ${k === 1 ? one : many}`;
    const kind = !items.length ? 'empty' : of('ungraded').length === items.length ? 'add-grades' : !compared ? (whole.length === items.length ? 'whole' : confirm.length === items.length ? 'confirm' : least.length === items.length ? 'indicative' : 'unclear')
      : !within.length ? (far.length === above.length ? 'very-ambitious' : 'ambitious') : !above.length ? 'comfortable' : far.length >= 3 && within.length === 1 ? 'top-heavy' : 'mixed';
    const all = above.length === items.length;
    const headline = /** @type {Record<string, string>} */ ({
      empty: 'Save a course to start your list.',
      'add-grades': totals ? `Your subjects and predicted total suit ${items.length === 1 ? 'this course' : 'these courses'}. Add your current Higher Level grades to check the rest.` : 'Your subjects suit these courses. Add predicted grades to see how the offers compare.',
      whole: 'These universities read the whole application, so there are no set grades to compare.',
      confirm: items.length === 1 ? 'Your course has a subject requirement to confirm first.' : 'Every course on your list has a subject requirement to confirm first.',
      indicative: `Your predicted grades reach the indicative level for ${items.length === 1 ? 'this course' : 'these courses'}.`,
      unclear: 'Altiora can’t compare enough of these courses with your grades yet.',
      'very-ambitious': `${all ? (items.length === 1 ? `Your course ${asks}` : `Every course on your list ${asks}`) : `The ${above.length === 1 ? 'course' : 'courses'} Altiora can compare ${above.length === 1 ? asks : asks.slice(0, -1)}`} for grades well above your predicted ones.`,
      ambitious: `${all ? (items.length === 1 ? `Your course ${asks}` : `Every course on your list ${asks}`) : `The ${above.length === 1 ? 'course' : 'courses'} Altiora can compare ${above.length === 1 ? asks : asks.slice(0, -1)}`} for a little more than your predicted grades.`,
      'top-heavy': `Most of your list ${asks} for grades well above your predicted ones.`,
      comfortable: `Your predicted grades ${within.every(x => x.assessment.grades.sure && x.assessment.confidence.sameYear !== false) ? 'meet' : 'look right for'} every offer Altiora can compare here.`,
      mixed: 'Your list has courses above your predicted grades and courses within them.',
    })[kind];
    const advice = /** @type {Record<string, string>} */ ({
      'very-ambitious': 'Keep the ones you care about. Add one or two you’d also be glad to do, with grades nearer yours.',
      ambitious: 'Keep them, and add one or two you’d also be glad to do whose grades you already meet.',
      'top-heavy': 'Keep the ones you care about, and add another course within your grades so your plans don’t rest on one.',
      comfortable: 'If there’s a course you’d love that asks for more, it can go on the list too.',
      mixed: 'That’s a useful spread. Make sure you’d be glad to do every one of them.',
      whole: 'Grades still matter, alongside essays, activities and references. A course that publishes its grades would give you something firmer to plan around.',
      confirm: 'Open it to see exactly what to check. Ask the university if its page doesn’t say.',
      indicative: 'That isn’t an offer, so add one or two courses whose published offers you already meet.',
      unclear: 'Check each official page, or save a course whose grades Altiora has checked.',
    })[kind] ?? '';
    const lines = [
      ...missing.map(x => { const { sure, missing: lacks } = x.assessment.subjects, c = x.assessment.confidence; return `${sure && c.sameYear === false ? `For ${c.forYear} entry, ` : ''}${x.name} ${sure ? 'requires' : 'seems to require'} ${joinAnd(lacks)}, which you don’t take.`; }),
      ...(whole.length && kind !== 'whole' ? [`${joinAnd(whole.map(x => x.name))} ${whole.length === 1 ? 'reads' : 'read'} the whole application, so ${whole.length === 1 ? 'it isn’t' : 'they aren’t'} counted as within or above your grades.`] : []),
      ...(kind === 'confirm' && items.length === 1 ? [] : confirm).map(x => `${x.name} has a subject requirement to confirm.`),
      ...least.map(x => `${x.name} publishes an indicative level, not an offer, so it isn’t counted as within your grades.`),
      ...above.filter(x => x.assessment.grades.boundary).map(x => `${x.name} publishes an indicative level, not an offer. Admission considers other factors too.`),
      ...(open.length > least.length && compared ? [`${n(open.length - least.length)} can’t be compared yet.`] : []),
    ];
    return { kind, headline, advice, lines, needsAlternative: ['very-ambitious', 'ambitious', 'top-heavy'].includes(kind) || (missing.length > 0 && !within.length),
      counts: { within: within.length, above: above.length, missing: missing.length, whole: whole.length, open: open.length + confirm.length } };
  }

  /**
   * Courses in the same field that ask for different grades: first ones the
   * student's grades meet, then ones nearer their grades than the target.
   * @param {{target: any, courses: any[], max?: number}} p  [{id, name, courseName, university, country, assessment}]
   */
  function alternatives({ target, courses, max = 3 }) {
    const words = (/** @type {string} */ s) => new Set(s.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3));
    const mine = words(target.courseName ?? target.name), steps = (/** @type {any} */ c) => c.assessment.grades.short?.steps ?? 0;
    const pool = courses.filter(c => c.id !== target.id && c.university !== target.university && c.assessment.subjects.state !== 'missing')
      .map(c => ({ ...c, tier: ['fits', 'close'].includes(c.assessment.key) ? (c.assessment.grades.boundary ? '' : 'within') : c.assessment.key === 'below' && (target.assessment.key !== 'below' || steps(c) < steps(target)) ? 'nearer' : '',
        near: [...words(c.courseName ?? c.name)].filter(w => mine.has(w)).length, home: c.country === target.country })).filter(c => c.tier);
    const rank = (/** @type {any} */ a, /** @type {any} */ b) => Number(b.home) - Number(a.home) || Number(b.assessment.grades.sure) - Number(a.assessment.grades.sure) || b.near - a.near || a.id.localeCompare(b.id);
    const within = pool.filter(c => c.tier === 'within').sort(rank), nearer = target.assessment.key === 'below' ? pool.filter(c => c.tier === 'nearer').sort((a, b) => steps(a) - steps(b) || rank(a, b)) : [];
    const list = [...within.slice(0, nearer.length ? Math.max(1, max - 1) : max), ...nearer].slice(0, max);
    return { list, within: within.length,
      limit: within.length ? null : `Altiora has no ${nearer.length ? 'other ' : ''}course in this field that it can say is within your grades yet. Look on official sites for the same subject with a foundation year, at a different university, or as a related degree.` };
  }

  /**
   * A course to count: checked on the university's page, with every subject rule answered. A course that
   * is only partly checked can look open; it is listed apart and never counted.
   * @param {Assessment} a
   */
  const isReliable = a => !a.grades.boundary && a.grades.sure && a.subjects.sure && !a.subjects.rule && !a.subjects.open && ['met', 'none-listed'].includes(a.subjects.state);

  /**
   * What better grades would open, and which subjects and grades make the difference.
   * Counts of published requirements, not predictions.
   *   one    raising a single subject by one grade: the subject that opens the most (anyOne: it makes no difference which)
   *   each   every subject up one grade; two: up two
   *   +n     a points total up by n
   * @typedef {{id: string, name: string, forYear: number | null, sameYear: boolean | null}} Opened
   * @typedef {{id: string, text: string, changes: Array<{subject: string, from: string, to: string}>, anyOne: boolean, more: number, opens: Opened[],
   *   confirmed: Opened[], earlier: Opened[], unsure: Opened[], drivers: Array<{subject: string, grade: string, courses: number}>, offers: Array<{offer: string, courses: number}>}} Step
   * @param {{system: string, subjects: string[], predicted: any, assessAll: (predicted: any) => Array<{id: string, name: string, assessment: Assessment}>}} p
   *   assessAll: every course in the field, assessed with a set of predicted grades
   * @returns {{steps: Step[], within: number, blocked: Array<{name: string, courses: number}>}}
   *   within: courses counted as within reach now. blocked: required subjects not taken, which no grade changes.
   */
  function ladder({ system, subjects, predicted, assessAll }) {
    const rule = Scales.ruleFor(system), none = { steps: [], within: 0, blocked: [] };
    if (!rule?.offer || predicted == null) return none;
    const reach = (/** @type {Assessment} */ a) => a.key === 'fits' || a.key === 'close';
    const base = assessAll(predicted), before = new Map(base.map(c => [c.id, c.assessment]));
    /** @param {string[]} l @returns {Array<[string, number]>} */
    const tally = l => [...l.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
    const blocked = tally(base.filter(c => c.assessment.subjects.state === 'missing' && c.assessment.subjects.sure)
      .flatMap(c => uniq(c.assessment.subjects.missing.map(m => m.replace(/ \([^)]*\)/g, '')).filter(m => !/ of | or /.test(m)).flatMap(m => m.split(' and '))))).map(([name, courses]) => ({ name, courses }));
    /** @param {string} id @param {string} text @param {any} map @param {Step['changes']} changes @returns {Step} */
    const step = (id, text, map, changes) => {
      const was = (/** @type {any} */ c) => /** @type {Assessment} */ (before.get(c.id));
      const now = assessAll(map).filter(c => reach(c.assessment) && !reach(was(c))), sure = now.filter(c => isReliable(c.assessment));
      const as = (/** @type {any} */ c) => ({ id: c.id, name: c.name, forYear: c.assessment.confidence.forYear, sameYear: c.assessment.confidence.sameYear }), opens = sure.map(as);
      const drivers = tally(sure.flatMap(c => was(c).grades.named.filter(n => changes.some(x => x.subject === n.subject)).map(n => `${n.need}|${n.subject}`)))
        .map(([k, courses]) => ({ grade: k.split('|')[0], subject: k.slice(k.indexOf('|') + 1), courses }));
      return { id, text, changes, anyOne: false, more: opens.length, opens, confirmed: opens.filter(o => o.sameYear !== false), earlier: opens.filter(o => o.sameYear === false), unsure: now.filter(c => !isReliable(c.assessment)).map(as),
        drivers, offers: tally(sure.map(c => c.assessment.grades.offer)).map(([offer, courses]) => ({ offer, courses })) };
    };
    /** @type {Step[]} */ const steps = [];
    if (rule.predicted === 'total') {
      const pts = Scales.parsePoints(system, predicted);
      if (pts == null) return none;
      for (const up of [2, 4]) if (pts + up <= 45) steps.push(step(`+${up}`, `${pts + up} points`, String(pts + up), []));
    } else {
      const graded = subjects.filter(s => Scales.rank(system, predicted?.[s]) >= 0);
      if (!graded.length || graded.length < Math.min(3, subjects.length)) return none;
      const up = (/** @type {string} */ g, n = 1) => rule.scale[Math.max(0, rule.scale.indexOf(g) - n)];
      const show = (/** @type {any} */ map) => Scales.gradesFor(system, map, subjects).join('');
      const raise = (/** @type {string[]} */ which, n = 1) => {
        const map = { ...predicted }, changes = which.filter(s => up(predicted[s], n) !== predicted[s]).map(s => ({ subject: s, from: predicted[s], to: up(predicted[s], n) }));
        changes.forEach(c => { map[c.subject] = c.to; });
        return { map, changes };
      };
      const ones = graded.map(s => raise([s])).filter(r => r.changes.length).map(r => step('one', show(r.map), r.map, r.changes));
      const best = [...ones].sort((a, b) => b.more - a.more || b.unsure.length - a.unsure.length || Scales.rank(system, b.changes[0].from) - Scales.rank(system, a.changes[0].from))[0];
      if (best) {
        const key = (/** @type {Step} */ s) => `${s.text}:${s.opens.map(o => o.id).sort().join()}`;
        steps.push({ ...best, anyOne: ones.length > 1 && ones.length === graded.length && ones.every(s => key(s) === key(best)) });
      }
      for (const [id, n] of /** @type {Array<[string, number]>} */ ([['each', 1], ['two', 2]])) {
        const r = raise(graded, n);
        if (r.changes.length > 1 && !steps.some(s => s.text === show(r.map))) steps.push(step(id, show(r.map), r.map, r.changes));
      }
    }
    let last = 0;
    return { steps: steps.filter(s => { const gain = s.more > last; last = Math.max(last, s.more); return gain; }), within: base.filter(c => reach(c.assessment) && isReliable(c.assessment)).length, blocked };
  }

  /**
   * One rung in words: what changes, how many courses, which grades did it, and for which year.
   * @param {Step} s @param {string} field @param {string} now  today's predicted grades
   */
  function ladderText(s, field, now) {
    const asks = (/** @type {number} */ k) => `${k} ${k === 1 ? 'asks' : 'ask'}`;
    const lead = !s.changes.length ? `${s.text} instead of ${now}` : s.anyOne ? `One grade higher in any one subject (${s.text})`
      : s.changes.length === 1 ? `${s.changes[0].subject} from ${s.changes[0].from} to ${s.changes[0].to} (${s.text})` : uniq(s.changes.map(c => c.to)).length === 1 && s.text === s.changes[0].to.repeat(s.changes.length) ? `${s.changes[0].to} in every subject (${s.text})`
        : `${joinAnd(s.changes.map(c => `${c.to} in ${c.subject}`))} (${s.text})`;
    const top = s.offers[0], why = [
      ...(top ? [`${top.courses < s.more ? asks(top.courses) : s.more === 1 ? 'It asks' : s.more === 2 ? 'Both ask' : `All ${s.more} ask`} for ${top.offer}`] : []),
      ...s.drivers.slice(0, 2).map(d => `${s.more === 1 ? 'it asks' : asks(d.courses)} for ${d.grade} in ${d.subject}`)];
    const years = uniq(s.earlier.map(o => String(o.forYear ?? '')).filter(Boolean)).join(' or ');
    return { lead, count: `${s.more} more ${field} ${s.more === 1 ? 'course' : 'courses'}, such as ${joinAnd(s.opens.slice(0, 2).map(o => o.name))}.`, why: why.length ? `${joinAnd(why)}.` : '',
      when: !s.earlier.length ? (s.confirmed.every(o => o.sameYear) ? 'Confirmed for your entry year.' : '') : !s.confirmed.length ? `From ${years} entry requirements. Your year’s haven’t been checked yet.` : `${s.confirmed.length} confirmed for your entry year, ${s.earlier.length} from ${years} entry.`,
      unsure: !s.unsure.length ? '' : s.unsure.length === 1 ? 'One other may open too, but its details aren’t confirmed.' : `${s.unsure.length} others may open too, but their details aren’t confirmed.` };
  }

  /**
   * What choosing b over a would trade, as facts.
   * @param {any} a @param {any} b  {name, country, countryName, assessment}
   */
  function tradeoffs(a, b) {
    /** @type {string[]} */ const out = [];
    const ga = a.assessment.grades, gb = b.assessment.grades, da = ga.short?.steps ?? 0, db = gb.short?.steps ?? 0;
    if (ga.offer && gb.offer && ga.offer !== gb.offer && (da !== db)) out.push(`Asks for ${db < da ? 'lower' : 'higher'} grades: ${gb.offer}, not ${ga.offer}.`);
    const tests = (/** @type {any} */ x) => x.assessment.extras.filter((/** @type {Extra} */ e) => e.kind === 'test' && !e.optional).map((/** @type {Extra} */ e) => e.name);
    const ta = tests(a), tb = tests(b);
    if (ta.length && !tb.length) out.push(`No admissions test listed. ${a.name} needs ${joinAnd(ta)}.`);
    else if (tb.length && joinAnd(ta) !== joinAnd(tb)) out.push(`Needs ${joinAnd(tb)}${ta.length ? `, not ${joinAnd(ta)}` : ''}.`);
    const iv = (/** @type {any} */ x) => x.assessment.extras.some((/** @type {Extra} */ e) => e.kind === 'interview');
    if (iv(a) !== iv(b)) out.push(iv(b) ? 'Has an interview.' : 'No interview listed.');
    if (a.country !== b.country) out.push(`In ${b.countryName ?? b.country}, not ${a.countryName ?? a.country}.`);
    if ((a.assessment.key === 'whole') !== (b.assessment.key === 'whole')) out.push(b.assessment.key === 'whole' ? 'Reads your whole application instead of setting grades.' : 'Publishes the grades it asks for.');
    return out;
  }

  const api = { KINDS, KEYS, facts, describe, offerFact, assess, opensWith, standing, standingByName, compareStandings, differenceText, yearText, reviewList, alternatives, isReliable, ladder, ladderText, tradeoffs, isFar, subjectName, joinAnd, together };
  if (node) module.exports = api;
  else root.AltioraAssessment = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
