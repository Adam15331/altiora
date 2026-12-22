// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — lifecycle.js: where a student is on the way to university.
 *
 * build() takes the date, the entry year and what is saved, and returns:
 *   term        the school term today falls in
 *   phase       the main job now, in one line
 *   streams     thirteen pieces of work that overlap (STREAMS), each with
 *               its objective, whether it is current, and its next milestone
 *   milestones  what is ahead, in date order
 *   questions   what Altiora must ask because time has passed (at most two
 *               are shown at once). Each answer says what it changes.
 *   unresolved  steps the student left waiting or unsure
 *   checkIn     when it would be sensible to come back
 *
 * Dates have one of three standings, always shown:
 *   official  read on an official page for this entry year (deadlines.js)
 *   student   typed in by the student
 *   typical   the usual months. Planning only: never a deadline, never
 *             exported to a calendar, and replaced by a real date when known.
 *
 * Time passing is not progress. Nothing here marks work as done, and a date
 * going by only raises a question.
 *
 * Pure and deterministic: today is passed in.
 * Browser: `AltioraLifecycle`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const DAY = 86400000;
  /** @param {string} iso */
  const utc = iso => Date.parse(`${iso}T00:00:00Z`);
  /** @param {string} iso @param {number} n */
  const addDays = (iso, n) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
  /** @param {string} a @param {string} b */
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
  /** @param {number} y @param {number} m 1–12, or past 12 for the year after */
  const first = (y, m) => new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  /** @param {number} y @param {number} m */
  const last = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  /** "July 2027" @param {string} iso */
  const month = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** @param {string} iso */
  const nice = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** @param {string[]} l */
  const joinAnd = l => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

  const RULES = {
    // Months before starting university at which each thing becomes worth raising.
    checkRequirements: 21,   // an official page for that entry year may exist
    findCourse: 32, visit: [20, 12], settleList: [15, 9], notes: [15, 12], finalCheck: [13, 8], tryTest: 16, askSchool: 17,
    gradesStaleDays: 120,    // ask whether grades still stand
    awayDays: 28,            // this long away counts as coming back
    resultDays: 45,          // before asking whether a university has answered
    questions: 2,
  };

  // The last month of the usual registration and test windows, as stated in
  // data/admissionTestInfo.js (tests keep the two in step). LNAT gives no
  // single end, so it runs to January, when most UK courses close.
  /** @type {Record<string, {register: number, sit: number}>} */
  const TEST_WINDOW_END = {
    UCAT: { register: 9, sit: 9 }, TMUA: { register: 9, sit: 1 }, ESAT: { register: 9, sit: 1 },
    TARA: { register: 12, sit: 1 }, LNAT: { register: 1, sit: 1 }, STEP: { register: 5, sit: 6 },
  };
  // Usual months for final exams and results, counted from January of the year they start.
  /** @type {Record<string, {exams: [number, number], results: number}>} */
  const FINALS = {
    UK_A_Level: { exams: [5, 6], results: 8 }, IB: { exams: [5, 5], results: 7 }, US_AP: { exams: [5, 5], results: 7 },
    HK_DSE: { exams: [4, 5], results: 7 }, SG_A_Level: { exams: [-2, -1], results: 2 },
  };

  const STREAMS = [
    { id: 'exploration', label: 'Exploring what to study', objective: 'Find out what you enjoy doing, before you have to choose.' },
    { id: 'subjects', label: 'Choosing subjects', objective: 'Choose subjects that keep the courses you care about open.' },
    { id: 'academics', label: 'Grades', objective: 'Build the grades your courses ask for.' },
    { id: 'research', label: 'Researching universities', objective: 'Know what real courses ask for and what you’d study.' },
    { id: 'shortlist', label: 'Your list', objective: 'Settle on a list with ambitious courses and ones within your grades.' },
    { id: 'test-prep', label: 'Admissions test practice', objective: 'Know your starting level early enough to improve it.' },
    { id: 'tests', label: 'Admissions tests', objective: 'Register, sit and get results in time for your application.' },
    { id: 'preparation', label: 'Preparing your application', objective: 'Have your writing and your reference ready before the date.' },
    { id: 'submission', label: 'Applying', objective: 'Send every application before it closes.' },
    { id: 'selection', label: 'Interviews', objective: 'Be ready to talk about your subject.' },
    { id: 'offers', label: 'Offers and decisions', objective: 'Record each answer, and reply in time.' },
    { id: 'finals', label: 'Final exams and results', objective: 'Get the final grades your offer depends on.' },
    { id: 'enrolment', label: 'Getting ready to start', objective: 'Sort housing, money and documents before you start.' },
  ];
  const PHASES = /** @type {Record<string, string>} */ ({
    explore: 'Exploring what you might study', subjects: 'Choosing your subjects', build: 'Building your grades and finding courses', prepare: 'Getting ready to apply',
    apply: 'Applying', wait: 'Waiting for answers and keeping your grades up', results: 'Final exams, results and starting', done: 'Started',
  });

  /**
   * The school term a day falls in. Terms are the usual ones for a school year
   * starting in that month; a school's own dates may differ.
   * @param {string} today @param {number} startMonth
   */
  function termOf(today, startMonth = 9) {
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
    const year = m >= startMonth ? y : y - 1, i = (m - startMonth + 12) % 12;
    const parts = startMonth === 1 ? [[0, 2, 'first term'], [3, 5, 'second term'], [6, 8, 'third term'], [9, 11, 'last term']]
      : [[0, 3, 'autumn term'], [4, 6, 'spring term'], [7, 9, 'summer term'], [10, 11, 'summer break']];
    const n = parts.findIndex(p => i >= /** @type {number} */ (p[0]) && i <= /** @type {number} */ (p[1]));
    const [a, b, label] = /** @type {[number, number, string]} */ (parts[n]);
    const from = first(year, startMonth + a), to = last(year, startMonth + b);
    return { id: `${year}-t${n + 1}`, n: n + 1, label, from, to, year: String(year), isBreak: startMonth !== 1 && n === 3 };
  }

  /** Whole and part months from today to 1 September of the entry year. @param {string} today @param {number | null} entryYear */
  const monthsTo = (today, entryYear) => (entryYear == null ? null : Math.round((daysBetween(today, `${entryYear}-09-01`) / 30.44) * 10) / 10);

  /**
   * When a test is registered for and sat, for one entry year: official dates
   * where Altiora has them, otherwise the usual months.
   * @param {{test: string, info: any, entryYear: number | null, deadlines?: any, today: string}} p
   */
  function testTiming({ test, info, entryYear, deadlines = null, today }) {
    const end = TEST_WINDOW_END[test];
    if (!info || !end || info.requiredStatus === 'postgraduate' || entryYear == null) return null;
    const afterOffers = info.requiredStatus === 'offer-condition', year = entryYear - 1;
    const at = (/** @type {number} */ m) => year + (afterOffers || m < info.regOpensMonth ? 1 : 0);
    const dated = (/** @type {string} */ kind) => {
      const l = (deadlines?.records ?? []).filter((/** @type {any} */ d) => d.sourceType === 'official' && d.kind === kind && d.title.startsWith(test)).sort((/** @type {any} */ a, /** @type {any} */ b) => a.date.localeCompare(b.date));
      return l.find((/** @type {any} */ d) => (d.endDate ?? d.date) >= today) ?? l[l.length - 1] ?? null;
    };
    const reg = dated('test-registration'), sit = dated('test');
    return { afterOffers, opens: first(year + (afterOffers ? 1 : 0), info.regOpensMonth),
      closes: reg?.date ?? last(at(end.register), end.register), closesSure: !!reg, sitEnd: sit?.endDate ?? sit?.date ?? last(at(end.sit), end.sit), sitSure: !!sit };
  }

  /**
   * What the student found out about needing a test for this entry year.
   * @param {any[]} items @param {string} test @param {number | null} entryYear
   * @returns {'' | 'required' | 'not-required' | 'unclear'}
   */
  function testNeed(items, test, entryYear) {
    const it = items.filter(i => i.type === 'test-check' && i.params?.test === test && i.outcome && (!i.params.year || !entryYear || i.params.year === String(entryYear))).pop();
    return !it ? '' : ['required', 'not-required'].includes(it.outcome) ? it.outcome : 'unclear';
  }

  /**
   * Usual application date for these courses when none is confirmed: the first
   * of the month an earlier year's official date fell in. Null when Altiora
   * knows no earlier date either.
   * @param {any} earlier  { entryYear, records } @param {number | null} entryYear
   */
  function usualApplyDate(earlier, entryYear) {
    if (!earlier || entryYear == null) return null;
    const d = earlier.records.filter((/** @type {any} */ r) => r.kind === 'application' && !r.round).map((/** @type {any} */ r) => r.date).sort()[0];
    return d ? `${Number(d.slice(0, 4)) + entryYear - earlier.entryYear}${d.slice(4, 7)}-01` : null;
  }
  /**
   * The official application date one course had in the earlier year, and the
   * same day in this one. The second is a guide to plan by, never a deadline.
   * @param {any} earlier @param {number | null} entryYear @param {string} id
   * @returns {{was: string, about: string, forYear: number} | null}
   */
  function lastYearDate(earlier, entryYear, id) {
    if (!earlier || entryYear == null) return null;
    const was = earlier.records.filter((/** @type {any} */ r) => r.kind === 'application' && !r.round && r.sourceType === 'official' && r.targets.some((/** @type {any} */ t) => t.id === id)).map((/** @type {any} */ r) => r.endDate ?? r.date).sort()[0];
    return was ? { was, about: `${Number(was.slice(0, 4)) + entryYear - earlier.entryYear}${was.slice(4)}`, forYear: earlier.entryYear } : null;
  }

  /**
   * @param {object} s
   * @param {string} s.today
   * @param {number} [s.startMonth]  first month of the school year
   * @param {number | null} s.years
   * @param {number | null} s.entryYear
   * @param {any} s.profile
   * @param {Array<{id: string, name: string, country: string, university?: string}>} s.targets
   * @param {any[]} [s.items]
   * @param {any} [s.deadlines]
   * @param {any} [s.earlier]
   * @param {Record<string, any>} [s.testInfo]
   * @param {string[]} [s.tests]       tests that saved courses ask for, or the student plans
   * @param {string[]} [s.asked]       of those, the ones a saved course required in an earlier year
   * @param {string[]} [s.required]    of those, the ones confirmed for this entry year
   * @param {string[]} [s.interviews]  saved courses that hold interviews
   * @param {any} [s.journey]          state.js journey: applications and answers
   */
  function build(s) {
    const { today, startMonth = 9, entryYear: E, profile, targets, items = [], deadlines = null, earlier = null, testInfo = {}, tests = [], asked = [], required = [], interviews = [] } = s;
    const apps = s.journey?.applications ?? {}, answers = s.journey?.answers ?? {};
    const term = termOf(today, startMonth), m = monthsTo(today, E), ay = term.year;
    const app = (/** @type {string} */ id) => apps[id] ?? {};
    const answered = (/** @type {string} */ id) => { const a = answers[id]; return !!a && (!a.again || a.again > today); };
    const live = targets.filter(t => app(t.id).status !== 'not-applying');
    const sent = live.filter(t => app(t.id).status === 'submitted'), unsent = live.filter(t => app(t.id).status !== 'submitted');
    const offers = sent.filter(t => ['offer', 'conditional'].includes(app(t.id).decision)), accepted = sent.filter(t => app(t.id).reply === 'accepted');
    const waitingFor = sent.filter(t => !app(t.id).decision || app(t.id).decision === 'waitlist');
    const settled = answers.subjects?.value === 'settled' || (s.years != null && s.years <= 1);
    const started = answers[`started:${E}`]?.value === 'started';
    const finals = FINALS[profile.qualificationSystem] ?? FINALS.UK_A_Level;
    const plan = (/** @type {string} */ id) => (profile.testPlans ?? []).find((/** @type {any} */ p) => p.test === id) ?? null;

    /* ─── Milestones ─── */
    /** @type {any[]} */ const ms = [];
    const add = (/** @type {string} */ id, /** @type {string} */ stream, /** @type {string} */ title, /** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ sure, done = false, more = {}) =>
      ms.push({ id, stream, title, from, to, sure, done, when: sure === 'typical' ? (month(from) === month(to) ? `usually ${month(from)}` : `usually ${from.slice(0, 4) === to.slice(0, 4) ? month(from).split(' ')[0] : month(from)} to ${month(to)}`) : nice(from), ...more });
    if (E != null) {
      const y = E - 1;
      if (!settled) add('subjects', 'subjects', 'Settle your subjects', first(E - 2, startMonth === 1 ? 1 : 3), last(E - 2, startMonth === 1 ? 2 : 9), 'typical', settled);
      add('first-courses', 'research', 'Save a few real courses', first(y, 1), last(y, 6), 'typical', targets.length >= 2);
      for (const id of tests) {
        const t = testTiming({ test: id, info: testInfo[id], entryYear: E, deadlines, today }), p = plan(id);
        if (!t || testNeed(items, id, E) === 'not-required') continue;
        if (!t.afterOffers || offers.length) {
          add(`register:${id}`, 'tests', `Register for the ${id}`, t.closesSure ? t.closes : t.opens, t.closes, t.closesSure ? 'official' : 'typical', ['registered', 'taken'].includes(p?.status), { test: id });
          const mine = p?.targetDate;
          add(`sit:${id}`, 'tests', `Sit the ${id}`, mine || (t.sitSure ? t.sitEnd : first(Number(t.sitEnd.slice(0, 4)), Number(t.sitEnd.slice(5, 7)))), mine || t.sitEnd, mine ? 'student' : t.sitSure ? 'official' : 'typical', p?.status === 'taken', { test: id });
        }
      }
      add('list', 'shortlist', 'Settle the list you’ll apply to', first(y, 6), last(y, 9), 'typical', items.some(i => i.type === 'settle-list' && i.outcome === 'settled') || (sent.length > 0 && !unsent.length));
      const dates = (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.done && !d.round && (d.kind === 'application' || (d.kind === 'own' && ['school', 'university'].includes(d.owner))));
      for (const d of dates) add(`date:${d.id}`, 'submission', d.title, d.date, d.endDate ?? d.date, d.sourceType === 'official' ? 'official' : 'student', d.targets.length > 0 && d.targets.every((/** @type {any} */ t) => app(t.id).status === 'submitted'));
      const usual = usualApplyDate(earlier, E);
      if (!dates.length) add('apply', 'submission', 'Send your applications', usual ?? first(y, 9), usual ? last(Number(usual.slice(0, 4)), Number(usual.slice(5, 7))) : last(E, 1), 'typical', sent.length > 0 && !unsent.length);
      add('answers', 'offers', 'Hear back from universities', first(y, 12), last(E, 5), 'typical', sent.length > 0 && !waitingFor.length);
      add('exams', 'finals', 'Final exams', first(E, finals.exams[0]), last(E, finals.exams[1]), 'typical', !!answers[`results:${E}`] && answers[`results:${E}`].value !== 'not-yet');
      add('results', 'finals', 'Final results', first(E, finals.results), last(E, finals.results), 'typical', !!answers[`results:${E}`] && answers[`results:${E}`].value !== 'not-yet');
      add('start', 'enrolment', `Start university`, first(E, 8), last(E, 9), 'typical', started);
    }
    ms.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || (a.id < b.id ? -1 : 1));
    const ahead = ms.filter(x => !x.done && x.to >= today);

    /* ─── Streams: what is current ─── */
    const window = (/** @type {number} */ from, /** @type {number} */ to) => (m == null ? null : m > from ? 'later' : m >= to ? 'now' : 'past');
    /** @type {Record<string, any>} */
    const states = {
      exploration: started ? 'past' : m == null || m > 12 ? 'now' : 'past',
      subjects: settled ? 'done' : m == null || m > 23 ? 'now' : 'past',
      academics: m == null || m > 2 ? 'now' : 'past',
      research: window(32, 13), shortlist: window(20, 11),
      'test-prep': tests.length ? window(16, 7) : 'none', tests: tests.length ? window(15, 7) : 'none',
      preparation: window(15, 7), submission: sent.length && !unsent.length ? 'done' : window(13, 6),
      selection: interviews.length ? (sent.length || m == null || m > 12 ? window(12, 5) : 'later') : 'none',
      offers: sent.length ? (waitingFor.length || (offers.length && !accepted.length) ? 'now' : 'done') : window(9, 3) === 'now' ? 'later' : window(9, 3),
      finals: window(6, 0), enrolment: window(4, -1),
    };
    if (m == null) for (const k of Object.keys(states)) if (states[k] == null) states[k] = 'later';
    const streams = STREAMS.map(x => ({ ...x, state: states[x.id], next: ahead.find(a => a.stream === x.id) ?? null })).filter(x => x.state !== 'none');

    /* ─── Phase ─── */
    const phaseId = started ? 'done' : m == null ? (s.years != null && s.years <= 1 ? 'build' : 'explore')
      : m > 36 ? 'explore' : m > 24 ? (settled ? 'build' : 'subjects') : m > 15 ? 'build' : m > 12 ? 'prepare'
        : m <= 4 ? 'results' : sent.length && !unsent.length ? 'wait' : m > 7 ? 'apply' : 'wait';
    const phase = { id: phaseId, label: PHASES[phaseId] };

    /* ─── Questions time has raised ─── */
    /** @type {any[]} */ const qs = [];
    const ask = (/** @type {any} */ q) => { if (!answered(q.id)) qs.push(q); };
    const later = (/** @type {string} */ id, /** @type {string} */ value, /** @type {number} */ days) => ({ do: 'answer', id, value, again: addDays(today, days) });
    const say = (/** @type {string} */ id, /** @type {string} */ value) => ({ do: 'answer', id, value });
    if (E != null && !started) {
      // A test date the student gave, or the last usual day, has gone by.
      for (const id of tests) {
        const t = testTiming({ test: id, info: testInfo[id], entryYear: E, deadlines, today }), p = plan(id), need = testNeed(items, id, E) || (required.includes(id) ? 'required' : ''), q = `sat:${id}:${E}`;
        if (p?.status === 'taken' || need === 'not-required') continue;
        const mine = p?.status !== 'considering' ? p?.targetDate : '', over = mine ? mine < today : !!t && t.sitEnd < today && (p?.status === 'registered' || p?.status === 'planned' || need === 'required');
        if (over) ask({ id: q, text: `Did you sit the ${id}?`, why: mine ? `You planned it for ${nice(mine)}.` : `The usual time to sit it for ${E} entry has passed.`, options: [
          { value: 'yes', label: 'Yes', effects: [{ do: 'testPlan', test: id, status: 'taken', date: mine || '' }, say(q, 'yes'), { do: 'close', test: id }] },
          { value: 'later', label: 'No, on a later date', effects: [{ do: 'testPlan', test: id, status: 'planned', date: '' }, later(q, 'later', 30)] },
          { value: 'no', label: 'No, I missed it', effects: [{ do: 'testPlan', test: id, status: 'considering', date: '' }, say(q, 'no')] },
          { value: 'drop', label: 'I don’t need it now', effects: [say(q, 'drop'), { do: 'testPlan', test: id, status: 'considering', date: '' }, { do: 'close', test: id }] }] });
        else if (t && !mine && !['registered', 'taken'].includes(p?.status ?? '') && t.closes < today && t.sitEnd >= today && (need === 'required' || p?.status === 'planned' || asked.includes(id))) {
          const r = `registered:${id}:${E}`;
          ask({ id: r, text: `Did you register for the ${id}?`, why: `${need === 'required' || p?.status === 'planned' ? '' : 'Courses you saved asked for it last year. '}${t.closesSure ? 'Registration closed' : 'Registration usually closes by'} ${nice(t.closes)}.`, options: [
            { value: 'yes', label: 'Yes', effects: [{ do: 'testPlan', test: id, status: 'registered', date: '' }, say(r, 'yes'), { do: 'finish', type: 'test-book', test: id, outcome: 'booked' }] },
            { value: 'no', label: 'No, I missed it', effects: [say(r, 'no'), { do: 'finish', type: 'test-book', test: id, outcome: 'missed' }] },
            { value: 'drop', label: 'I don’t need it', effects: [say(r, 'drop'), { do: 'finish', type: 'test-book', test: id, outcome: 'dropped' }] }] });
        }
      }
      // Applications whose date has gone by, one question for each country.
      for (const c of [...new Set(unsent.map(t => t.country))]) {
        const mine = unsent.filter(t => t.country === c), ids = mine.map(t => t.id), q = `applied:${c}:${E}`;
        const known = (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.round && (d.kind === 'application' || (d.kind === 'own' && d.owner === 'university')) && d.targets.some((/** @type {any} */ t) => ids.includes(t.id))).map((/** @type {any} */ d) => d.endDate ?? d.date).sort();
        const over = known.length ? known[known.length - 1] : last(E, 1);
        if (over >= today) continue;
        ask({ id: q, text: mine.length === 1 ? `Did you apply to ${mine[0].name}?` : `Did you apply to your ${mine.length} ${c === 'UK' ? 'UK ' : ''}courses?`, why: `${known.length ? 'The date Altiora has was' : 'Most applications have closed by'} ${nice(over)}.`, options: [
          { value: 'yes', label: 'Yes', effects: [{ do: 'application', ids, patch: { status: 'submitted', on: over } }, say(q, 'yes'), { do: 'close', prefix: `apply:${E}:` }] },
          { value: 'no', label: 'Not yet', effects: [later(q, 'no', 45)] },
          { value: 'drop', label: 'I’m not applying', effects: [{ do: 'application', ids, patch: { status: 'not-applying', on: today } }, say(q, 'drop')] }] });
      }
      // Answers from universities, one course at a time.
      for (const t of waitingFor) {
        const a = app(t.id), q = `heard:${t.id}:${E}`;
        if (today < [addDays(a.on || today, RULES.resultDays), first(E - 1, 12)].sort()[1]) continue;
        const set = (/** @type {string} */ decision) => [{ do: 'application', ids: [t.id], patch: { decision, decidedOn: today } }, say(q, decision)];
        ask({ id: q, text: `Have you heard from ${t.name}?`, why: a.decision === 'waitlist' ? 'You said you were on its waiting list.' : `You applied${a.on ? ` by ${nice(a.on)}` : ''}.`, options: [
          { value: 'offer', label: 'An offer', effects: set('offer') }, { value: 'conditional', label: 'An offer with conditions', effects: set('conditional') },
          { value: 'rejected', label: 'No place', effects: set('rejected') }, { value: 'waitlist', label: 'Waiting list', effects: [{ do: 'application', ids: [t.id], patch: { decision: 'waitlist', decidedOn: today } }, later(q, 'waitlist', 30)] },
          { value: 'nothing', label: 'Nothing yet', effects: [later(q, 'nothing', 28)] }] });
        break;
      }
      if (offers.length && !accepted.length && (!waitingFor.length || today >= first(E, 4))) {
        const q = `reply:${E}`;
        ask({ id: q, text: 'Which offer are you accepting?', why: 'The offer says when to reply. Altiora doesn’t know that date.', options: [
          ...offers.slice(0, 5).map(t => ({ value: t.id, label: t.name, effects: [{ do: 'application', ids: [t.id], patch: { reply: 'accepted' } }, say(q, t.id)] })),
          { value: 'undecided', label: 'I haven’t decided', effects: [later(q, 'undecided', 14)] }] });
      }
      if (today >= addDays(first(E, finals.results), 9) && (sent.length || m != null && m <= 1)) {
        const q = `results:${E}`;
        ask({ id: q, text: 'Do you have your final results?', why: `They usually come out in ${month(first(E, finals.results))}.`, options: [
          { value: 'met', label: accepted.length ? 'Yes, and they meet my offer' : 'Yes, about what I expected', effects: [say(q, 'met')] }, { value: 'missed', label: accepted.length ? 'Yes, below my offer' : 'Yes, lower than I hoped', effects: [say(q, 'missed')] },
          { value: 'not-yet', label: 'Not yet', effects: [later(q, 'not-yet', 14)] }] });
      }
      if (today >= `${E}-09-15`) {
        const q = `started:${E}`;
        ask({ id: q, text: 'Have you started university?', why: `You planned to start in ${E}.`, options: [
          { value: 'started', label: 'Yes', effects: [say(q, 'started')] }, { value: 'next', label: `I’m aiming for ${E + 1}`, effects: [say(q, 'next'), { do: 'entryYear', year: E + 1 }] },
          { value: 'other', label: 'I’m doing something else', effects: [say(q, 'other')] }] });
      }
      // Grades entered long ago: time alone doesn't change them, so ask.
      // A plan from before Altiora kept that date is as old as its year group.
      const on = profile.predictedOn || (profile.yearSetAt ?? '').slice(0, 10);
      if (profile.predictedGrades && on && m != null && m > 2 && !term.isBreak && daysBetween(on, today) >= RULES.gradesStaleDays && term.from > on) {
        ask({ id: `grades:${term.id}`, text: 'Are your predicted grades still the same?', why: profile.predictedOn ? `You last told Altiora on ${nice(on)}.` : 'You haven’t changed them for a while.', options: [
          { value: 'same', label: 'Still the same', effects: [{ do: 'gradesConfirmed' }, say(`grades:${term.id}`, 'same')] },
          { value: 'changed', label: 'They’ve changed', effects: [{ do: 'go', to: 'profile' }] },
          { value: 'unsure', label: 'I’m not sure', effects: [say(`grades:${term.id}`, 'unsure')] }] });
      }
      if (!settled && m != null && m <= 27 && (profile.subjects ?? []).length) {
        ask({ id: 'subjects', text: 'Are your subjects settled?', why: 'Some courses need particular ones, and changing gets harder later.', options: [
          { value: 'settled', label: 'Yes', effects: [say('subjects', 'settled')] }, { value: 'open', label: 'Still deciding', effects: [later('subjects', 'open', 45)] },
          { value: 'changed', label: 'They’ve changed', effects: [{ do: 'go', to: 'profile' }] }] });
      }
    }
    const unresolved = items.filter(i => !i.done && i.status === 'open' && i.outcome).map(i => ({ id: i.id, key: i.key, text: i.text, outcome: i.outcome, again: i.dueDate }));

    /* ─── Coming back ─── */
    const open = items.filter(i => !i.done && i.status === 'open' && i.dueDate >= today).map(i => i.dueDate).sort()[0];
    const every = m == null || m > 24 ? 42 : m > 12 ? 28 : 14;
    const soon = ahead.map(x => addDays(x.from, -14)).filter(d => d > addDays(today, 3)).sort()[0];
    const nextTerm = addDays(term.to, 8);
    // Someone who comes back when Altiora suggested hasn't been away.
    const awayAfter = Math.max(RULES.awayDays, Math.round(every * 1.5));
    const checkIn = [addDays(today, every), soon, nextTerm > addDays(today, 3) ? nextTerm : '', open && open > today ? open : ''].filter(Boolean).sort()[0];

    return { term, months: m, phase, streams, milestones: ms, ahead, awayAfter, questions: qs.slice(0, RULES.questions), waitingQuestions: Math.max(0, qs.length - RULES.questions), unresolved, checkIn,
      facts: { live, sent, unsent, offers, accepted, waitingFor, settled, started, academicYear: ay, needsRoute: E != null && m != null && m <= 7 && !started && live.length > 0 && !offers.length && !waitingFor.length } };
  }

  const api = { RULES, STREAMS, PHASES, FINALS, TEST_WINDOW_END, termOf, monthsTo, testTiming, testNeed, usualApplyDate, lastYearDate, build, month, nice, addDays, daysBetween, joinAnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraLifecycle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
