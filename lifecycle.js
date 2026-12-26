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
  /** @param {string} iso @param {number} n  the first of the month, n months on */
  const addMonths = (iso, n) => first(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) + n);
  /** @param {string} iso */
  const lastOf = iso => last(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
  /** Whole months from one date's month to another's. @param {string} a @param {string} b */
  const monthsApart = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
  /** The title of the student's own final exam dates, which tells them from mocks. */
  const FINALS = 'Final exams';
  /** "July 2027" @param {string} iso */
  const month = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** @param {string} iso */
  const nice = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** @param {string[]} l */
  const joinAnd = l => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  const monthOf = (/** @type {string} */ iso) => month(iso).split(' ')[0];
  /** "4 to 8 January 2027". @param {string} a @param {string} b */
  const range = (a, b) => (a === b ? nice(a) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))} to ${nice(b)}` : `${nice(a)} to ${nice(b)}`);

  const RULES = {
    // Months before starting university at which each thing becomes worth raising.
    checkRequirements: 21,   // an official page for that entry year may exist
    findCourse: 32, visit: [20, 12], settleList: [15, 9], notes: [15, 12], finalCheck: [13, 8], tryTest: 16, askSchool: 17,
    gradesStaleDays: 120,    // ask whether grades still stand
    awayDays: 28,            // this long away counts as coming back
    resultDays: 45,          // before asking whether a university has answered
    questions: 2,
    missedDays: 60,          // how long after a date has passed it is still worth asking what can be done
    resultsAgain: { day: 1, decision: 2, usual: 7 },   // days before asking again about results that aren't in: once their day has come, while a university is waiting, otherwise
    routeAgain: 7,           // days before asking again how they are applying, once they have said they aren't sure
    testLeads: 21,           // a sitting this close: whether they are registered comes first
    missedLeads: 28,         // and for how long that comes before everything else
  };

  // The last month of the usual registration and test windows, as stated in
  // data/admissionTestInfo.js (tests keep the two in step). LNAT gives no
  // single end, so it runs to January, when most UK courses close.
  /** @type {Record<string, {register: number, sit: number}>} */
  const TEST_WINDOW_END = {
    UCAT: { register: 9, sit: 9 }, TMUA: { register: 9, sit: 1 }, ESAT: { register: 9, sit: 1 },
    TARA: { register: 12, sit: 1 }, LNAT: { register: 1, sit: 1 }, STEP: { register: 5, sit: 6 },
  };
  // The first month each test can usually be sat, from the same file.
  /** @type {Record<string, number>} */
  const TEST_SIT_FROM = { UCAT: 7, TMUA: 10, ESAT: 10, TARA: 10, LNAT: 9, STEP: 6 };
  // Oxford and Cambridge need the October sitting (admissionTestInfo.js notes, data/deadlines/), so the later months don't apply.
  /** @type {Record<string, {register: number, sit: number}>} */
  const TEST_EARLY = { TMUA: { register: 9, sit: 10 }, ESAT: { register: 9, sit: 10 }, TARA: { register: 9, sit: 10 }, LNAT: { register: 9, sit: 10 } };
  const EARLY_UNIVERSITIES = ['University of Oxford', 'University of Cambridge'];
  /* Usual months, by qualification and by country. Read on official pages in
   * December 2026: docs/calendars.md has each page and what it says. Months
   * count from January of the entry year, so 0 is the December before and −2
   * the October before. They are for planning only, never shown as a deadline. */
  /**
   * exams, results and the first day to ask about results: the earliest day they are known to come out, where a page
   * says so (docs/calendars.md). A day the student gives replaces it. settled: years before
   * applying from which subjects are already chosen. choose: when they usually are.
   * predicts: schools give predicted grades around the summer before applying.
   * @type {Record<string, {exams: [number, number], results: [number, number], ask: string, settled: number, choose: [number, number], chosenBy: number, home: string, predicts?: boolean, terms?: Array<[number, number, string]>}>}
   */
  const SYSTEMS = {
    UK_A_Level: { exams: [5, 6], results: [8, 8], ask: '08-12', settled: 1, choose: [-21, -15], chosenBy: 24, home: 'UK', predicts: true },
    IB: { exams: [5, 5], results: [7, 7], ask: '07-10', settled: 1, choose: [-21, -15], chosenBy: 24, home: '', predicts: true },
    US_AP: { exams: [5, 5], results: [7, 7], ask: '07-15', settled: 1, choose: [-21, -15], chosenBy: 24, home: 'US', terms: [[0, 3, 'fall semester'], [4, 8, 'spring semester'], [9, 11, 'summer break']] },
    HK_DSE: { exams: [4, 5], results: [7, 7], ask: '07-14', settled: 2, choose: [-33, -28], chosenBy: 36, home: 'HK', terms: [[0, 4, 'first term'], [5, 9, 'second term'], [10, 11, 'summer break']] },
    SG_A_Level: { exams: [-2, -1], results: [2, 3], ask: '03-01', settled: 1, choose: [-23, -22], chosenBy: 31, home: 'SG', terms: [[0, 2, 'first term'], [3, 5, 'second term'], [6, 8, 'third term'], [9, 10, 'last term'], [11, 11, 'year-end break']] },
  };
  const TERMS = /** @type {Array<[number, number, string]>} */ ([[0, 3, 'autumn term'], [4, 6, 'spring term'], [7, 9, 'summer term'], [10, 11, 'summer break']]);
  /**
   * When each country usually takes applications, answers them and starts.
   * prep: when preparing usually begins. writes: false where the usual form has
   * no personal statement or reference to prepare. rounds: no single closing
   * date. with: what differs for one qualification. late: what may still be open.
   * @type {Record<string, any>}
   */
  const COUNTRIES = {
    UK: { label: 'UK', open: -3, close: 1, hear: [0, 5], start: [9, 10], late: 'In the UK, UCAS Clearing usually runs from July to October for courses that still have places.' },
    US: { label: 'US', open: -3, close: 1, hear: [0, 4], start: [8, 9] },
    CA: { label: 'Canadian', open: -2, prep: -3, close: 2, hear: [0, 6], start: [9, 9] },
    SG: { label: 'Singapore', open: -2, prep: -3, close: 3, hear: [3, 5], start: [8, 8],
      with: { SG_A_Level: { open: 2, prep: 1, close: 3, writes: false, note: 'Applications open when A-Level results come out.' }, UK_A_Level: { note: 'NTU asks A-Level students whose results come in August to apply in the next round, so check what each university says.' } } },
    HK: { label: 'Hong Kong', open: -2, prep: -3, close: 1, hear: [0, 5], start: [9, 9],
      with: { HK_DSE: { hear: [8, 8], writes: false, late: 'JUPAS lets you change your programme choices after results, and has a clearing round after the main offers.' } } },
    IE: { label: 'Irish', open: -1, close: 2, closeOn: '02-01', hear: [8, 9], start: [9, 9], writes: false, late: 'In Ireland, the CAO usually takes late applications until 1 May, but not for every course.' },
    ES: { label: 'Spanish', open: -3, close: 5, hear: [0, 6], start: [9, 9], rounds: true },
    '': { label: '', open: -3, close: 1, hear: [0, 5], start: [8, 9] },
  };
  /** @param {string | undefined} system */
  const systemOf = system => SYSTEMS[system ?? ''] ?? { ...SYSTEMS.IB, home: '' };
  /**
   * One country's usual calendar for one entry year and qualification.
   * @param {string} country @param {string | undefined} system @param {number} E
   */
  function calendarFor(country, system, E) {
    const c = COUNTRIES[country] ?? COUNTRIES[''], v = { ...c, ...(c.with?.[system ?? ''] ?? {}) };
    return { country, label: v.label, open: first(E, v.open), prep: first(E, v.prep ?? v.open), close: v.closeOn ? `${E}-${v.closeOn}` : last(E, v.close), hear: [first(E, v.hear[0]), last(E, v.hear[1])], start: [first(E, v.start[0]), last(E, v.start[1])],
      writes: v.writes !== false, rounds: !!v.rounds, late: v.late ?? '', note: v.note ?? '' };
  }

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
    finals: 'Final exams first, then applying', between: 'Waiting for results before you apply', start: 'Getting ready to start',
  });

  /**
   * The school term a day falls in. Terms are the usual ones for that
   * qualification; a school's own dates may differ.
   * @param {string} today @param {number} startMonth @param {string} [system]
   */
  function termOf(today, startMonth = 9, system = '') {
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
    const year = m >= startMonth ? y : y - 1, i = (m - startMonth + 12) % 12;
    const parts = SYSTEMS[system]?.terms ?? (startMonth === 1 ? /** @type {any} */ (SYSTEMS.SG_A_Level.terms) : TERMS);
    const n = parts.findIndex((/** @type {any} */ p) => i >= p[0] && i <= p[1]);
    const [a, b, label] = parts[n], isBreak = /break$/.test(label);
    return { id: `${year}-t${n + 1}`, n: n + 1, label, from: first(year, startMonth + a), to: last(year, startMonth + b), year: String(year), isBreak, closing: isBreak || n === parts.length - 2 };
  }

  /** Whole and part months from today to 1 September of the entry year. @param {string} today @param {number | null} entryYear */
  const monthsTo = (today, entryYear) => (entryYear == null ? null : Math.round((daysBetween(today, `${entryYear}-09-01`) / 30.44) * 10) / 10);

  const SCORE_DAYS = 60;    // sit the SAT or ACT this long before applications usually close: ACT's own advice is two months
  const PREP_DAYS = 150;    // a sitting this far off leaves time to prepare
  const oneDay = (/** @type {any} */ r) => (r.endDate ? `${nice(r.date).split(' ')[0]} to ${nice(r.endDate)}` : nice(r.date));
  /**
   * The SAT and ACT have several sittings a year, so the date is the student's
   * to choose. Theirs when they gave one, else a suggestion: the first sitting
   * that leaves time to prepare, or the latest whose score still arrives in time.
   * `sure` is the date's own standing: official only when the student chose a
   * sitting the test's maker has published.
   * @param {{test: string, entryYear: number, today: string, sittings: any, plan?: any, blocks?: any[]}} p
   */
  function sittingTiming({ test, entryYear: E, today, sittings, plan = null, blocks = [] }) {
    const src = sittings.SOURCES[test], all = sittings.records.filter((/** @type {any} */ r) => r.test === test), end = (/** @type {any} */ r) => r.endDate ?? r.date;
    const close = calendarFor('US', '', E).close, by = addDays(`${close.slice(0, 7)}-01`, -SCORE_DAYS), booked = plan?.status === 'registered';
    // Registration usually closes this many weeks before: read off the sittings whose dates are published.
    const known = all.filter((/** @type {any} */ r) => r.register), weeks = Math.round(known.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + daysBetween(r.register, r.date), 0) / Math.max(1, known.length) / 7);
    const ahead = all.filter((/** @type {any} */ r) => r.date >= today && r.date >= first(E - 2, 8) && r.date < close && (!r.late || r.late >= today));
    const own = plan?.targetDate && plan.targetDate >= today ? plan.targetDate : '';
    const fits = ahead.filter((/** @type {any} */ r) => r.date >= first(E - 1, 3) && r.date <= by && !blocks.some(b => b.from <= r.date && b.to >= r.date));
    const pick = own ? all.find((/** @type {any} */ r) => r.date <= own && own <= end(r)) ?? null : fits.find((/** @type {any} */ r) => daysBetween(today, r.date) >= PREP_DAYS) ?? fits[fits.length - 1] ?? null;
    const base = { test, afterOffers: false, sittings: ahead, sitting: pick, own, by, source: { url: src.url, label: src.label }, checked: src.lastVerified, where: src.where, late: '', closed: false, scores: pick?.scores ?? '' };
    if (pick) {
      const published = pick.status === 'published', closes = pick.register ?? addDays(pick.date, -7 * weeks);
      return { ...base, opens: addDays(closes, -60), closes: published && closes < today ? pick.late : closes, closesSure: published, sitFrom: own || pick.date, sitEnd: own || end(pick), sitSure: published,
        late: published && closes < today ? pick.late : '', closed: published && !booked && pick.late < today,
        sure: !own ? 'suggested' : published ? 'official' : 'typical', when: own && published ? nice(own) : published ? oneDay(pick) : `expected ${oneDay(pick)}`,
        note: `${published ? `${src.maker} has published this date.` : `${src.maker} lists this date as ${src.expected}, so it could change. It hasn’t published when registration closes: this year it closed about ${weeks} weeks before each test.`} ${src.where}` };
    }
    if (own) return { ...base, opens: addDays(own, -7 * weeks - 60), closes: addDays(own, -7 * weeks), closesSure: false, sitFrom: own, sitEnd: own, sitSure: false, sure: 'student', when: nice(own),
      note: `${src.maker} doesn’t list this day in the dates Altiora has. If your school runs it, your school registers you. Otherwise check it.` };
    // No date published that far ahead: spring of the year before, or what is left of that year.
    const spring = [first(E - 1, 3), last(E - 1, 6)], window = all.some((/** @type {any} */ r) => r.date >= spring[0]) && all[all.length - 1].date >= by ? null : spring[1] >= addDays(today, 60) ? spring : by > today ? [today > first(E - 1, 8) ? today : first(E - 1, 8), by] : null;
    if (window) return { ...base, opens: addDays(window[0], -7 * weeks - 60), closes: addDays(window[0], -7 * weeks), closesSure: false, sitFrom: window[0], sitEnd: window[1], sitSure: false, sure: 'typical', when: '',
      note: `A planning window. ${src.maker} hasn’t published dates this far ahead.` };
    return { ...base, opens: addDays(by, -120), closes: addDays(by, -7 * weeks), closesSure: false, sitFrom: by, sitEnd: by, sitSure: false, sure: 'typical', when: '', note: '' };
  }

  /**
   * When a test is registered for and sat, for one entry year: official dates
   * where Altiora has them, otherwise the usual months.
   * early: a saved course needs the first sitting.
   * @param {{test: string, info?: any, entryYear: number | null, deadlines?: any, today: string, early?: boolean, sittings?: any, plan?: any, blocks?: any[]}} p
   * @returns {any}
   */
  function testTiming({ test, info, entryYear, deadlines = null, today, early = false, sittings = null, plan = null, blocks = [] }) {
    if (sittings?.SOURCES[test]) return entryYear == null ? null : sittingTiming({ test, entryYear, today, sittings, plan, blocks });
    const end = (early && TEST_EARLY[test]) || TEST_WINDOW_END[test];
    if (!info || !end || info.requiredStatus === 'postgraduate' || entryYear == null) return null;
    const afterOffers = info.requiredStatus === 'offer-condition', year = entryYear - 1;
    const at = (/** @type {number} */ m) => year + (afterOffers || m < info.regOpensMonth ? 1 : 0);
    const dated = (/** @type {string} */ kind, from = today) => {
      // A saved course's own dates come first. Without one, the test's own (deadlines.js testDates).
      const mine = (deadlines?.records ?? []).some((/** @type {any} */ d) => d.sourceType === 'official' && d.title.startsWith(test) && d.kind.startsWith('test'));
      const l = ((mine ? deadlines.records : deadlines?.testDates) ?? []).filter((/** @type {any} */ d) => d.sourceType === 'official' && d.kind === kind && d.title.startsWith(test)).sort((/** @type {any} */ a, /** @type {any} */ b) => a.date.localeCompare(b.date));
      return l.find((/** @type {any} */ d) => (d.endDate ?? d.date) >= from) ?? l[l.length - 1] ?? null;
    };
    // Registration still open is for the sitting after it, not one about to be sat by those who booked earlier.
    const reg = dated('test-registration'), sit = dated('test', reg && reg.date >= today && plan?.status !== 'registered' ? reg.date : today);
    return { afterOffers, opens: first(year + (afterOffers ? 1 : 0), info.regOpensMonth),
      closes: reg?.date ?? [last(at(end.register), end.register), sit?.endDate ?? sit?.date ?? '9999'].sort()[0], closesSure: !!reg, sitFrom: sit?.date ?? first(at(TEST_SIT_FROM[test]), TEST_SIT_FROM[test]), sitEnd: sit?.endDate ?? sit?.date ?? last(at(end.sit), end.sit), sitSure: !!sit, lastDay: /last/i.test(sit?.title ?? ''), notOxbridge: !!reg?.notOxbridge };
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
   * @param {any} earlier  { entryYear, records } @param {number | null} entryYear @param {string[]} [ids]  only these courses
   */
  function usualApplyDate(earlier, entryYear, ids) {
    if (!earlier || entryYear == null) return null;
    const d = earlier.records.filter((/** @type {any} */ r) => r.kind === 'application' && !r.round && (!ids || r.targets.some((/** @type {any} */ t) => ids.includes(t.id)))).map((/** @type {any} */ r) => r.date).sort()[0];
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
   * @param {Array<{id: string, name: string, country: string, university?: string, uni?: string}>} s.targets
   * @param {any[]} [s.items]
   * @param {any} [s.deadlines]
   * @param {any} [s.earlier]
   * @param {Record<string, any>} [s.testInfo]
   * @param {string[]} [s.known]       every test to give the timing of, planned or not
   * @param {any} [s.sittings]         data/deadlines/sat-act.js
   * @param {Record<string, string>} [s.names]  what to call a test, where it isn't its id
   * @param {string[]} [s.tests]       tests that saved courses ask for, or the student plans
   * @param {string[]} [s.asked]       of those, the ones a saved course required in an earlier year
   * @param {string[]} [s.early]       of those, the ones a saved course needs in the first sitting
   * @param {string[]} [s.required]    of those, the ones confirmed for this entry year
   * @param {Record<string, string[]>} [s.uses]  test → ids of the saved courses that ask for it
   * @param {string[]} [s.interviews]  saved courses that hold interviews
   * @param {any} [s.journey]          state.js journey: applications and answers
   */
  function build(s) {
    const { today, startMonth = 9, entryYear: E, profile, targets, items = [], deadlines = null, earlier = null, testInfo = {}, sittings = null, names = {}, tests = [], asked = [], early = [], required = [], interviews = [], uses = {} } = s;
    const apps = s.journey?.applications ?? {}, answers = s.journey?.answers ?? {};
    const system = profile.qualificationSystem, sys = systemOf(system), m = monthsTo(today, E), ay = termOf(today, startMonth, system).year;
    const app = (/** @type {string} */ id) => apps[id] ?? {};
    const answered = (/** @type {string} */ id) => { const a = answers[id]; return !!a && (!a.again || a.again > today); };
    // An answer counts for a date only if it was given after that date had passed.
    const saidSince = (/** @type {string} */ id, /** @type {string} */ date) => ((answers[id]?.on ?? '') > date ? answers[id].value : '');
    const live = targets.filter(t => app(t.id).status !== 'not-applying');
    const sent = live.filter(t => app(t.id).status === 'submitted'), unsent = live.filter(t => app(t.id).status !== 'submitted');
    const offers = sent.filter(t => ['offer', 'conditional'].includes(app(t.id).decision)), accepted = sent.filter(t => app(t.id).reply === 'accepted');
    const waitingFor = sent.filter(t => !app(t.id).decision || app(t.id).decision === 'waitlist');
    const settled = answers.subjects?.value === 'settled' || (s.years != null && s.years <= sys.settled);
    const started = answers[`started:${E}`]?.value === 'started';
    // Final exams are usually in the entry year's own school year. Someone who moved their entry year back a year keeps the exam year they had.
    const F = E == null ? null : Number(answers[`finals:${E}`]?.value) || E;
    /** @type {{year: number, from: string, to: string, results: [string, string], resultsKnown: boolean, ask: string, day: string} | null} */
    const finals = F == null ? null : { day: '', year: F, from: first(F, sys.exams[0]), to: last(F, sys.exams[1]), results: [first(F, sys.results[0]), last(F, sys.results[1])], resultsKnown: true, ask: `${F}-${sys.ask}` };
    // The student's own final exam dates say when these exams really are, in any month. Other exam weeks (mocks) count only near the usual months.
    const blocks = !finals ? [] : (profile.availability?.blocks ?? []).filter((/** @type {any} */ b) => b.kind === 'exams');
    const named = blocks.filter((/** @type {any} */ b) => b.title === FINALS && finals && b.to >= addMonths(finals.from, -10) && b.from <= addDays(finals.to, 60));
    const own = named.length ? named : blocks.filter((/** @type {any} */ b) => finals && b.to >= addDays(finals.from, -30) && b.from <= addDays(finals.to, 30));
    const shift = finals && own.length && (own[0].to < addDays(finals.from, -30) || own[0].from > addDays(finals.to, 30)) ? monthsApart(finals.from, own[0].from) : 0;
    // A sitting in other months has other results dates. Altiora doesn't know them, so it names no month and asks later or sooner by the same gap.
    if (finals && shift) { finals.resultsKnown = false; finals.results = [addMonths(finals.results[0], shift), lastOf(addMonths(finals.results[1], shift))]; finals.ask = addMonths(finals.ask, shift).slice(0, 8) + finals.ask.slice(8); }
    if (finals && own.length) { finals.from = own.map((/** @type {any} */ b) => b.from).sort()[0]; finals.to = own.map((/** @type {any} */ b) => b.to).sort().pop(); }
    // The student's own results day settles it. The latest one counts, so a delay is one new date.
    const resultsDay = !finals ? '' : (deadlines?.records ?? []).filter((/** @type {any} */ d) => d.kind === 'results' && d.date > finals.from && d.date <= addDays(finals.results[1], 180)).map((/** @type {any} */ d) => d.date).sort().pop() ?? '';
    if (finals && resultsDay) Object.assign(finals, { results: [resultsDay, resultsDay], resultsKnown: true, ask: resultsDay, day: resultsDay });
    // Final grades added to My progress after the exams mean the results are out, whatever the calendar says.
    const gradesIn = !!finals && (profile.gradeLog ?? []).some((/** @type {any} */ g) => g.kind === 'final' && g.date > finals.to && g.date <= today);
    const result = F == null ? '' : ['met', 'missed'].includes(answers[`results:${F}`]?.value) ? answers[`results:${F}`].value : '';
    const examsOn = !!finals && finals.from <= today && today <= finals.to, examsDone = !!finals && finals.to < today;
    // The countries that matter now: those still to send, else those saved, else where this qualification usually leads.
    const calendars = E == null ? [] : [...new Set((unsent.length ? unsent : live.length ? live : [{ country: sys.home }]).map(t => t.country))].map(c => calendarFor(c, system, E));
    const calendar = (/** @type {string} */ c) => calendarFor(c, system, E ?? 0);
    const least = (/** @type {string[]} */ l) => [...l].sort()[0] ?? '', most = (/** @type {string[]} */ l) => [...l].sort()[l.length - 1] ?? '';
    const apply = { prep: least(calendars.map(c => c.prep)), open: least(calendars.map(c => c.open)), close: most(calendars.map(c => c.close)), next: least(calendars.map(c => c.close).filter(d => d >= today)), writes: calendars.some(c => c.writes) };
    // Results come first where exams finish before applications do (Singapore's A-Levels), and for anyone starting a year after their exams.
    const resultsFirst = !!finals && !!apply.open && (finals.year < (E ?? 0) || (finals.results[0] <= apply.close && calendars.every(c => c.open >= finals.results[0])));
    const inTerm = termOf(today, startMonth, system), term = examsDone ? { ...inTerm, label: 'after your final exams', isBreak: true } : inTerm;
    const plan = (/** @type {string} */ id) => (profile.testPlans ?? []).find((/** @type {any} */ p) => p.test === id) ?? null;
    const official = (/** @type {string} */ id) => [...(deadlines?.records ?? []), ...(deadlines?.testDates ?? [])].filter((/** @type {any} */ d) => d.sourceType === 'official' && d.title.startsWith(id));
    const day = (/** @type {any} */ d) => d.endDate ?? d.date, on = (/** @type {any} */ d, /** @type {string} */ target) => (d.targets ?? []).some((/** @type {any} */ x) => x.id === target);
    /** Each saved course's own last days to register for a test and to sit it. Tests with a choice of sittings have none. @param {string} id @returns {any[]} */
    const courseDates = id => live.filter(x => (uses[id] ?? []).includes(x.id)).map(x => {
      const of = (/** @type {string} */ kind) => official(id).filter(d => d.kind === kind && on(d, x.id)).map(day).sort().pop() ?? '';
      return { id: x.id, name: x.name, uni: x.uni ?? '', closes: of('test-registration'), sitBy: of('test') };
    });
    const lastFor = (/** @type {any} */ c) => c.closes || c.sitBy;
    /** @type {Record<string, any>} */ const _timing = {};
    const timing = (/** @type {string} */ id) => (id in _timing ? _timing[id] : (_timing[id] = timingOf(id)));
    /** The courses still open to them decide the date, not one whose own has gone or is later. @param {string} id */
    function timingOf(id) {
      const t = testTiming({ test: id, info: testInfo[id], entryYear: E, deadlines, today, early: early.includes(id), sittings, plan: plan(id), blocks: profile.availability?.blocks ?? [] });
      const next = t && !t.sittings ? courseDates(id).filter(c => lastFor(c) >= today).sort((a, b) => lastFor(a).localeCompare(lastFor(b)))[0] : null;
      return next ? { ...t, closes: lastFor(next), closesSure: !!next.closes } : t;
    }
    const nameOf = (/** @type {string} */ id) => names[id] ?? id;
    const later = (/** @type {string} */ id, /** @type {string} */ value, /** @type {number} */ days) => ({ do: 'answer', id, value, again: addDays(today, days) });
    const answer = (/** @type {string} */ id, /** @type {string} */ value) => ({ do: 'answer', id, value });
    const status = Object.fromEntries((s.known ?? tests).map(id => [id, testStatus(id)]).filter(x => x[1]));

    /**
     * Where the student stands with one test, for this entry year only. Home, My plan, Applications, the printed
     * summary and shared copies all read this, so they can't disagree.
     *   before      registration isn't open yet: when to check
     *   open        it can be registered for
     *   ask         a confirmed date has gone by, for every course that needs the test or for some: what happened?
     *   check       the usual months have gone by, and no date is confirmed: never said to be closed
     *   registered, taken, missed, later, dropped    what the student said
     * shut: the courses whose own date has gone. An alternative sitting is only ever named for the courses whose
     * official record gives it.
     * @param {string} id @returns {any}
     */
    function testStatus(id) {
      const t = timing(id), p = plan(id);
      if (!t) return null;
      const name = nameOf(id), step = items.find(i => i.type === 'test-book' && i.params?.test === id && i.params?.year === String(E) && ['missed', 'dropped'].includes(i.outcome))?.outcome ?? '';
      const mine = p?.status !== 'considering' ? p?.targetDate ?? '' : '', all = official(id), courses = t.sittings ? [] : courseDates(id);
      const shut = courses.filter(c => lastFor(c) && lastFor(c) < today), open = courses.filter(c => !shut.includes(c)), some = shut.length > 0 && open.length > 0, over = (mine || t.sitEnd) < today;
      const closedOn = t.closed ? t.sitting.late : shut.length ? shut.map(lastFor).sort().pop() : t.closesSure && t.closes < today ? t.closes : '';
      const passed = t.sittings ? null : all.filter(d => d.kind === 'test' && !/last/i.test(d.title) && day(d) < today && (!courses.length || courses.some(c => on(d, c.id)))).sort((a, b) => day(a).localeCompare(day(b))).pop() ?? null;
      // An answer is about the dates that had passed when it was given.
      const r = answers[`registered:${id}:${E}`], q = answers[`sat:${id}:${E}`], since = closedOn || (t.closes < today ? t.closes : ''), satSince = over ? mine || t.sitEnd : passed ? day(passed) : '';
      const toldR = r && since && r.on > since ? r.value : '', toldS = q && satSince && q.on > satSince && !(q.again && q.again <= today) ? q.value : '';
      const dropped = [r?.value, q?.value].includes('drop') && !['planned', 'registered', 'taken'].includes(p?.status ?? '') || (step === 'dropped' && p?.status !== 'planned') || testNeed(items, id, E) === 'not-required';
      const missed = ([toldR, toldS].includes('no') && (!!closedOn || over)) || (step === 'missed' && !some);
      const sitting = !over && t.sitSure && !t.sittings && !t.lastDay ? range(t.sitFrom, t.sitEnd) : '', waits = t.afterOffers && !offers.length;
      const booked = p?.status === 'registered', satLast = passed ? day(passed) : '', bookedOn = items.filter(i => i.type === 'test-book' && i.params?.test === id && i.outcome === 'booked').map(i => i.doneOn ?? '').sort().pop() ?? '',
        earlier = booked && passed && !over && !mine && !(r?.value === 'yes' && r.on > satLast) && !(bookedOn > satLast) && toldS !== 'later';   // which sitting it was isn't known
      const stage = p?.status === 'taken' ? 'taken' : booked ? 'registered' : dropped ? 'dropped' : toldS === 'later' ? 'later'
        : waits ? 'before' : missed && some ? 'open' : missed && (closedOn || step === 'missed' || over) ? 'missed'
        : closedOn || (over && t.sitEnd < today) ? 'ask' : t.closes < today && !(t.sittings && mine) ? 'check' : (t.sittings ? !t.closesSure : today < t.opens) ? 'before' : 'open';
      const link = { url: t.source?.url ?? testInfo[id]?.officialUrl ?? '', label: `${id} official page` };
      const who = (/** @type {any[]} */ l) => joinAnd(l.map(c => c.name));
      const missedFor = missed ? (shut.length ? shut : courses) : [], lost = booked && !over && (toldR === 'yes' || mine) ? shut.filter(c => c.sitBy && c.sitBy < (mine || t.sitFrom)) : [];
      // Said by name when the courses still open have different last days.
      const lasts = open.filter(lastFor), near = lasts.filter(c => lastFor(c) === t.closes), only = near.length && (near.length < open.length || some) ? ` for ${who(near)}` : '';
      const closeLine = t.late ? `Late registration closes on ${nice(t.late)}, and costs extra.` : t.closesSure ? `Registration${only} closes on ${nice(t.closes)}.` : t.sittings ? (t.sitting ? `Registration dates for ${oneDay(t.sitting)} aren’t published yet. Check the official page.` : t.note || 'No dates are published this far ahead. Check the official page later.') : near.length ? `The last day to sit it${only} is ${nice(t.closes)}. Check the official page for booking.` : `Registration usually closes by ${month(t.closes)}. Check the official page for the date.`;
// One date for everyone, or each course's own: two dates are never given as one.
      const groups = [...new Set(shut.map(lastFor))].sort().map(d => shut.filter(c => lastFor(c) === d));
      // Two dates are told apart by the university alone when that is enough.
      const ofUni = (/** @type {any[]} */ l) => [...new Set(l.map(c => c.uni))], brief = shut.every(c => c.uni) && [...groups, open].flatMap(ofUni).length === new Set([...shut, ...open].map(c => c.uni)).size;
      const whose = (/** @type {any[]} */ g) => (brief ? joinAnd(ofUni(g)) : who(g));
      const inYear = [...new Set(shut.map(c => lastFor(c).slice(0, 4)))];
      const shutLine = !shut.length ? `Registration closed on ${nice(closedOn)}.`
        : groups.length > 1 && inYear.length === 1 && shut.every(c => c.closes) ? `Registration closed in ${inYear[0]}: ${joinAnd(groups.map(g => `${nice(lastFor(g[0])).replace(/ \d{4}$/, '')} for ${whose(g)}`))}.` : groups.map((g, n) => { const each = some || groups.length > 1, d = nice(lastFor(g[0]));
        return g[0].closes ? `${groups[n - 1]?.[0].closes ? 'It' : 'Registration'} closed on ${d}${each ? ` for ${who(g)}` : ''}.` : `The last day to sit it${each ? ` for ${who(g)}` : ''} was ${d}.`; }).join(' ');
      const line = stage === 'taken' ? 'You’ve sat it.' : stage === 'dropped' ? 'You said you don’t need it.' : stage === 'later' ? 'You said you’ll sit it on a later date.'
        : stage === 'registered' ? `You’re registered.${mine ? ` Your date is ${nice(mine)}.` : earlier ? '' : sitting ? ` The next sitting is ${sitting}.` : t.sitSure && !t.sittings ? ` The last day to sit it is ${nice(t.sitEnd)}.` : ''}`
        : stage === 'missed' ? (closedOn ? `You missed it. ${shutLine}` : 'You said you missed it.')
        : stage === 'ask' ? (closedOn ? shutLine : `The usual time to sit it for ${E} entry has passed.`)
        : stage === 'check' ? `Registration usually closes by ${month(t.closes)}. Altiora has no confirmed date for ${E} entry.`
        : stage === 'before' ? waits ? 'Only if an offer asks for it.' : t.sittings ? closeLine : `Registration usually opens in ${month(t.opens)}. Check the official page then.`
        : closeLine;
      // For a list or a shared copy: an open question is said as one, so nobody reads it as registered.
      const say = ['ask', 'check'].includes(stage) || earlier ? `${line} Not recorded: did you register?` : line;
      return { test: id, name, stage, line, say, wanted: tests.includes(id), closes: t.closesSure && t.closes >= today ? t.closes : '', register: closeLine, gone: shutLine, link, closedOn, over, sitting, sitFrom: mine || t.sitFrom, some, unsure: earlier, shut, open, missedFor, lost, said: stage === 'check' && toldR === 'no' ? 'no' : '', ask: askTest() };

      /** The question a passed date raises, with everything each answer changes. */
      function askTest() {
        const rq = `registered:${id}:${E}`, sq = `sat:${id}:${E}`, again = !!t.sittings, base = { link };
        const taken = [{ do: 'testPlan', test: id, status: 'taken', date: mine || '' }], end = { do: 'close', test: id };
        if (over || earlier || (some && shut.every(c => c.sitBy && c.sitBy < today) && passed)) return { ...base, id: sq, text: `Did you sit the ${id}${!over && passed ? ` in ${monthOf(day(passed))}` : ''}?`,
          why: mine && over ? `You planned it for ${nice(mine)}.` : earlier ? `There was a sitting in ${monthOf(day(passed))}. The next is ${sitting}.` : some ? shutLine : t.sitSure && !t.sittings ? `The last day to sit it was ${nice(t.sitEnd)}.` : `The usual time to sit it for ${E} entry has passed.`, options: [
            { value: 'yes', label: 'Yes', effects: [...taken, answer(sq, 'yes'), end] },
            ...(earlier ? [{ value: 'later', label: `No, mine is in ${monthOf(t.sitFrom)}`, effects: [answer(sq, 'later')] }] : some ? [{ value: 'no', label: 'No', effects: [answer(sq, 'no')] }] : [
              { value: 'later', label: 'No, on a later date', effects: [{ do: 'testPlan', test: id, status: 'planned', date: '' }, later(sq, 'later', 30)] },
              { value: 'no', label: 'No, I missed it', effects: again ? [{ do: 'testPlan', test: id, status: 'planned', date: '' }] : [{ do: 'testPlan', test: id, status: 'considering', date: '' }, answer(sq, 'no')] }]),
            { value: 'drop', label: 'I don’t need it now', effects: [answer(sq, 'drop'), { do: 'testPlan', test: id, status: 'considering', date: '' }, end] }] };
        const lead = required.includes(id) || p?.status === 'planned' || testNeed(items, id, E) === 'required' || !(uses[id] ?? []).length && !asked.includes(id) || closedOn ? '' : 'Courses you saved have asked for it. ';
        const sure = !!closedOn, two = sure && !some && passed && sitting;
        return { ...base, id: rq, text: `Did you register for the ${id}?`, why: `${lead}${sure ? shutLine : `Registration usually closes by ${month(t.closes)}, but Altiora has no confirmed date for ${E} entry.`}`, options: [
          { value: 'yes', label: two ? `Yes, for ${sitting}` : 'Yes', effects: [{ do: 'testPlan', test: id, status: 'registered', date: mine || '' }, answer(rq, 'yes'), { do: 'finish', type: 'test-book', test: id, outcome: 'booked' }] },
          ...(two ? [{ value: 'sat', label: `I sat it in ${monthOf(day(passed))}`, effects: [...taken, answer(rq, 'yes'), end] }] : []),
          { value: 'no', label: some ? 'No' : sure ? 'No, I missed it' : 'Not yet', effects: again ? [{ do: 'testPlan', test: id, status: 'planned', date: '' }] : [answer(rq, 'no'), ...(sure && !some ? [{ do: 'finish', type: 'test-book', test: id, outcome: 'missed' }] : [])] },
          { value: 'drop', label: 'I don’t need it', effects: [answer(rq, 'drop'), ...(p ? [{ do: 'testPlan', test: id, status: 'considering', date: '' }] : []), { do: 'finish', type: 'test-book', test: id, outcome: 'dropped' }, end] }] };
      }
    }

    /* ─── Milestones ─── */
    /** @type {any[]} */ const ms = [];
    const add = (/** @type {string} */ id, /** @type {string} */ stream, /** @type {string} */ title, /** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ sure, done = false, more = {}) =>
      ms.push({ id, stream, title, from, to, sure, done, when: sure === 'typical' ? (month(from) === month(to) ? `usually ${month(from)}` : `usually ${from.slice(0, 4) === to.slice(0, 4) ? month(from).split(' ')[0] : month(from)} to ${month(to)}`) : nice(from), ...more });
    if (E != null) {
      const y = E - 1;
      if (!settled) add('subjects', 'subjects', 'Settle your subjects', first(E, sys.choose[0]), last(E, sys.choose[1]), 'typical', settled);
      add('first-courses', 'research', 'Save a few real courses', first(y, 1), last(y, 6), 'typical', targets.length >= 2);
      for (const id of tests) {
        const t = timing(id), p = plan(id);
        const at = status[id]?.stage;
        if (!t || ['missed', 'dropped'].includes(at) || testNeed(items, id, E) === 'not-required') continue;
        const unsure = ['ask', 'check'].includes(at) && !status[id].some;
        if (!t.afterOffers || offers.length) {
          if (!unsure) add(`register:${id}`, 'tests', `Register for the ${nameOf(id)}`, t.closesSure ? t.closes : t.opens, t.closes, t.sitting && !t.own ? 'suggested' : t.closesSure ? 'official' : 'typical', ['registered', 'taken'].includes(p?.status), { test: id, ...(t.sitting?.register ? { when: `by ${nice(t.closes)}` } : {}), ...(t.late ? { note: `The usual date has gone. Late registration is open until ${nice(t.late)}, and costs extra.` } : {}) });
          const mine = p?.targetDate;
          add(`sit:${id}`, 'tests', `Sit the ${nameOf(id)}${unsure ? ', if you registered' : ''}`, mine || t.sitFrom, mine || t.sitEnd, t.sure ?? (mine ? 'student' : t.sitSure ? 'official' : 'typical'), p?.status === 'taken', { test: id, ...(t.when ? { when: t.when } : {}), ...(t.sittings ? { note: t.note } : {}) });
        }
      }
      add('list', 'shortlist', 'Settle the list you’ll apply to', addMonths(apply.open, -3), lastOf(apply.open), 'typical', items.some(i => i.type === 'settle-list' && i.outcome === 'settled') || (sent.length > 0 && !unsent.length));
      const dates = (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.done && !d.round && (d.kind === 'application' || (d.kind === 'own' && ['school', 'university'].includes(d.owner))));
      for (const d of dates) add(`date:${d.id}`, 'submission', d.title, d.date, d.endDate ?? d.date, d.sourceType === 'official' ? 'official' : 'student', d.targets.length > 0 && d.targets.every((/** @type {any} */ t) => app(t.id).status === 'submitted'));
      // One line for each country that has no date of its own, in the months it usually takes applications.
      // A school's own date comes before a university's: it never stands for one.
      const closes = dates.filter((/** @type {any} */ d) => !(d.kind === 'own' && d.owner === 'school'));
      for (const c of calendars) {
        if (closes.some((/** @type {any} */ d) => (!d.targets.length && calendars.length === 1) || d.targets.some((/** @type {any} */ t) => live.some(l => l.id === t.id && l.country === c.country)))) continue;
        const mine = live.filter(t => t.country === c.country), usual = usualApplyDate(earlier, E, mine.map(t => t.id));
        add(calendars.length > 1 ? `apply:${c.country}` : 'apply', 'submission', calendars.length > 1 ? `Send your ${c.label} applications` : 'Send your applications', usual ?? c.open, usual ? lastOf(usual) : c.close, 'typical', mine.length > 0 && !mine.some(t => unsent.includes(t)), { country: c.country });
      }
      // Mocks and school exams the student has put in, and interviews in the months they were held last year.
      for (const b of blocks.filter((/** @type {any} */ x) => !own.includes(x) && x.title !== FINALS)) add(`mocks:${b.id}`, 'academics', b.title || 'Mocks or school exams', b.from, b.to, 'student');
      const called = interviews.filter(id => live.some(t => t.id === id) && !app(id).decision);
      const held = called.length && earlier ? earlier.records.filter((/** @type {any} */ d) => d.kind === 'interview' && d.targets.some((/** @type {any} */ t) => called.includes(t.id))).map((/** @type {any} */ d) => [d.date, d.endDate ?? d.date].map(x => `${Number(x.slice(0, 4)) + E - earlier.entryYear}${x.slice(4)}`)) : [];
      if (held.length) add('interviews', 'selection', 'Interviews', `${least(held.map((/** @type {string[]} */ h) => h[0])).slice(0, 7)}-01`, lastOf(most(held.map((/** @type {string[]} */ h) => h[1]))), 'typical');
      const hears = (sent.length ? [...new Set(sent.map(t => t.country))].map(calendar) : calendars);
      // Nothing was sent, and the usual closing dates have gone: there is no answer to wait for.
      const none = !sent.length && calendars.length > 0 && calendars.every(c => answers[`applied:${c.country}:${E}`]?.value === 'no')
        && (today > apply.close || (closes.length > 0 && closes.every((/** @type {any} */ d) => (d.endDate ?? d.date) < today)));
      if (!none) add('answers', 'offers', 'Hear back from universities', least(hears.map(c => c.hear[0])), most(hears.map(c => c.hear[1])), 'typical', sent.length > 0 && !waitingFor.length);
      if (finals) {
        add('exams', 'finals', 'Final exams', finals.from, finals.to, own.length ? 'student' : 'typical', !!result);
        if (finals.resultsKnown) add('results', 'finals', 'Final results', finals.results[0], finals.results[1], finals.day ? 'student' : 'typical', !!result);
      }
      const starts = accepted.length ? [calendar(accepted[0].country)] : calendars;
      add('start', 'enrolment', `Start university`, least(starts.map(c => c.start[0])), most(starts.map(c => c.start[1])), 'typical', started);
    }
    ms.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || (a.id < b.id ? -1 : 1));
    // What has already begun counts from today, and final exams and results lead what shares their time.
    // Nobody answers before something is sent, however early others hear.
    const sending = sent.length ? '' : least(ms.filter(x => x.stream === 'submission' && !x.done && x.to >= today).map(x => (x.from > today ? x.from : today)));
    const from = (/** @type {any} */ x) => { const d = x.from > today ? x.from : today; return x.id === 'answers' && sending > d ? sending : d; }, last1 = (/** @type {any} */ x) => (x.stream === 'finals' ? 0 : 1);
    const ahead = ms.filter(x => !x.done && x.to >= today).sort((a, b) => from(a).localeCompare(from(b)) || last1(a) - last1(b) || a.to.localeCompare(b.to) || (a.id < b.id ? -1 : 1));

    /* ─── Streams: what is current ─── */
    const window = (/** @type {number} */ from, /** @type {number} */ to) => (m == null ? null : m > from ? 'later' : m >= to ? 'now' : 'past');
    // The same, between two dates.
    const between = (/** @type {string} */ from, /** @type {string} */ to) => (m == null || !from ? null : today < from ? 'later' : today <= to ? 'now' : 'past');
    const hear = m == null ? null : between(least(calendars.map(c => c.hear[0])), most(calendars.map(c => c.hear[1])));
    /** @type {Record<string, any>} */
    const states = {
      exploration: started ? 'past' : m == null || m > 12 ? 'now' : 'past',
      subjects: settled ? 'done' : m == null || m > sys.chosenBy - 1 ? 'now' : 'past',
      academics: !finals || today <= finals.to ? 'now' : 'past',
      research: window(32, 13), shortlist: m == null ? null : m > 20 ? 'later' : today <= addMonths(apply.open, 1) ? 'now' : 'past',
      'test-prep': tests.length ? window(16, 7) : 'none', tests: tests.length ? window(15, 7) : 'none',
      preparation: apply.open ? between(addMonths(apply.prep, -3), apply.close) : null, submission: sent.length && !unsent.length ? 'done' : apply.open ? between(addMonths(apply.open, -1), addMonths(apply.close, 1)) : null,
      selection: interviews.length ? (sent.length || m == null || m > 12 ? window(12, 5) : 'later') : 'none',
      offers: sent.length ? (waitingFor.length || (offers.length && !accepted.length) ? 'now' : 'done') : hear === 'now' ? 'later' : hear,
      finals: result ? 'done' : finals ? between(addDays(finals.from, -130), addDays(finals.results[1], 31)) : null, enrolment: window(4, -1),
    };
    if (m == null) for (const k of Object.keys(states)) if (states[k] == null) states[k] = 'later';
    const streams = STREAMS.map(x => ({ ...x, state: states[x.id], next: ahead.find(a => a.stream === x.id) ?? null })).filter(x => x.state !== 'none');

    /* ─── Phase ─── */
    // Early years count back from starting. From fifteen months before, the calendars decide.
    const opening = calendars.some(c => c.open <= today && today <= c.close), toSend = unsent.length > 0 || !live.length;
    const phaseId = started ? 'done' : m == null || !finals ? (s.years != null && s.years <= 1 ? 'build' : 'explore')
      : m > sys.chosenBy + 12 ? 'explore' : m > sys.chosenBy ? (settled ? 'build' : 'subjects') : m > 15 ? 'build'
        : F === E && finals.from.slice(0, 4) === String(E) && today >= finals.from ? 'results'
          : resultsFirst && !examsDone && today >= addMonths(finals.from, -4) ? 'finals' : toSend && opening ? 'apply'
            : toSend && today < apply.open ? (examsDone && resultsFirst ? 'between' : 'prepare')
              : m <= 3 || accepted.length ? 'start' : 'wait';
    const phase = { id: phaseId, label: PHASES[phaseId] };

    /* ─── Dates that have passed ─── */
    // What is known about each course's closing date: the last one to pass, and the next one ahead.
    const applicationDates = (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.round && !d.when && (d.kind === 'application' || (d.kind === 'own' && d.owner === 'university')) && d.targets.length);
    const dateOf = (/** @type {string} */ id) => { const l = applicationDates.filter((/** @type {any} */ d) => d.targets.some((/** @type {any} */ t) => t.id === id)).map((/** @type {any} */ d) => d.endDate ?? d.date).sort(); return { last: l.filter((/** @type {string} */ d) => d < today).pop() ?? '', next: l.find((/** @type {string} */ d) => d >= today) ?? '' }; };
    const passed = s.years !== 0 ? [] : (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.done && !d.round && !d.when && ['application', 'own'].includes(d.kind) && (d.endDate ?? d.date) < today && daysBetween(d.endDate ?? d.date, today) <= RULES.missedDays && (d.targets.length || d.owner))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => (a.endDate ?? a.date).localeCompare(b.endDate ?? b.date));
    const covers = (/** @type {any} */ d) => unsent.filter(t => (d.targets.length ? d.targets.some((/** @type {any} */ x) => x.id === t.id) : true));
    // "Did you apply?" settles a university's date, and a school's date once the university's has gone as well.
    const askApplied = (/** @type {any} */ d) => covers(d).length > 0 && d.owner !== 'me' && covers(d).every(t => dateOf(t.id).last && !dateOf(t.id).next);
    const asksItself = (/** @type {any} */ d) => (d.owner === 'me' || !live.length || covers(d).length > 0) && !askApplied(d) && !(d.targets.length && d.owner !== 'school' && d.owner !== 'me');
    // Nothing becomes a step until the student has said that they missed it.
    const missed = passed.filter((/** @type {any} */ d) => d.owner !== 'me' && (askApplied(d) || asksItself(d)) && saidSince(askApplied(d) ? `applied:${covers(d)[0].country}:${E}` : `met:${d.id}`, d.endDate ?? d.date) === 'no')
      .map((/** @type {any} */ d) => ({ ...d, covers: covers(d).map(t => t.id) }));

    /* ─── Questions time has raised ─── */
    /** @type {any[]} */ const qs = [];
    /** @type {any} */ let unasked = null;   // the results question, when it isn't being asked
    // During final exams only a reply, which has a date of its own, is worth asking about. The rest waits.
    const ask = (/** @type {any} */ q) => { if ((q.again || !answered(q.id)) && (!examsOn || q.id.startsWith('reply:'))) qs.push(q); };
    /** @type {any[]} */ const stepsMissed = [];
    if (E != null && !started) {
      const inPlay = (/** @type {string[]} */ ids) => live.some(t => ids.includes(t.id) && !app(t.id).decision);
      // Two ways of applying, with different dates. Only the student knows which is theirs, so it is asked while either has a date near.
      for (const r of deadlines?.routes ?? []) {
        const q = `${r.id}:${E}`, gap = r.dates.map((/** @type {string} */ d) => daysBetween(today, d));
        if (!r.said && inPlay(r.targets) && gap.some((/** @type {number} */ n) => Math.abs(n) <= RULES.missedDays)) ask({ id: q, leads: gap.some((/** @type {number} */ n) => n >= 0 && n <= RULES.missedLeads), text: r.ask, why: r.why, even: true, options: [
          { value: 'yes', label: r.labels.yes, effects: [answer(q, 'yes')] }, { value: 'no', label: r.labels.no, effects: [answer(q, 'no')] }, { value: 'unsure', label: 'I’m not sure', effects: [later(q, 'unsure', RULES.routeAgain)] }] });
      }
      // The last day for one of those steps has gone. Asked first, and only then something to sort out with the university.
      for (const d of (deadlines?.records ?? []).filter((/** @type {any} */ x) => x.step && !x.when && !x.done && day(x) < today && daysBetween(day(x), today) <= RULES.missedLeads && inPlay(x.targets.map((/** @type {any} */ t) => t.id)))) {
        const q = `step:${d.id}`;
        if (answers[q]?.value === 'no') stepsMissed.push(d);
        else ask({ id: q, leads: true, text: d.step.ask, why: `The last day was ${nice(day(d))}.`, options: [{ value: 'yes', label: 'Yes', effects: [answer(q, 'yes')] }, { value: 'no', label: 'No', effects: [answer(q, 'no')] }] });
      }
      // A test's date has gone by: a confirmed closing date, the usual months, or the day the student gave.
      for (const id of tests) {
        const x = status[id], p = plan(id), need = testNeed(items, id, E) || (required.includes(id) ? 'required' : '');
        if (!x || x.said || !(need === 'required' || ['planned', 'registered'].includes(p?.status ?? '') || (!x.over && asked.includes(id)))) continue;
        const open = ['ask', 'check'].includes(x.stage) || (x.stage === 'registered' && (x.over || x.unsure));
        if (open) ask({ ...x.ask, again: x.stage !== 'later', leads: x.stage === 'ask' && !x.over && !x.some && daysBetween(today, x.sitFrom) <= RULES.testLeads });
      }
      // Applications whose date has gone by, one question for each country. Courses whose own date is still ahead aren't in doubt.
      for (const c of [...new Set(unsent.map(t => t.country))]) {
        const mine = unsent.filter(t => t.country === c), q = `applied:${c}:${E}`, cal = calendar(c);
        const gone = mine.filter(t => dateOf(t.id).last && !dateOf(t.id).next), dated = mine.some(t => dateOf(t.id).last || dateOf(t.id).next);
        if (!gone.length && (dated || cal.close >= today)) continue;
        const about = gone.length ? gone : mine, ids = about.map(t => t.id), over = gone.length ? /** @type {string} */ (gone.map(t => dateOf(t.id).last).sort().pop()) : cal.close, rest = mine.filter(t => !about.includes(t)), still = [...new Set(rest.map(t => dateOf(t.id).next))].length === 1 ? dateOf(rest[0].id).next : '';
        const before = saidSince(q, over);
        if (before && answered(q)) continue;
        const sent = (/** @type {any[]} */ l) => ({ do: 'application', ids: l.map(t => t.id), patch: { status: 'submitted', on: over } }), prepared = { do: 'close', prefix: `apply:${E}:` };
        ask({ id: q, again: true, leads: !!gone.length && !before && daysBetween(over, today) <= RULES.missedLeads, text: about.length === 1 ? `Did you apply to ${about[0].name}?` : `Did you apply to ${rest.length ? 'these' : 'your'} ${about.length} ${cal.label ? `${cal.label} ` : ''}courses?`,
          why: gone.length ? `The date was ${nice(over)}.${rest.length && about.length > 1 ? ` It was for ${joinAnd(about.map(t => t.name))}.` : ''}${still ? ` ${rest.length === 1 ? `${rest[0].name}’s` : 'For your others it'} is ${nice(still)}.` : ''}` : cal.rounds ? 'It takes applications in rounds, and most have usually closed by now.' : `${cal.label ? `${cal.label} applications` : 'Applications'} usually close by ${month(over)}.`, options: [
          { value: 'yes', label: rest.length ? (mine.length === 2 ? 'Yes, to both' : 'Yes, to all of them') : 'Yes', effects: [sent(mine), answer(q, 'yes'), prepared] },
          ...(rest.length ? [{ value: 'only', label: about.length === 1 ? 'Only this one' : 'Only these', effects: [sent(about), answer(q, 'only')] }] : []),
          { value: 'no', label: gone.length ? 'No' : 'Not yet', effects: [later(q, 'no', 45)] },
          { value: 'drop', label: rest.length ? 'I’m not applying there' : 'I’m not applying', effects: [{ do: 'application', ids, patch: { status: 'not-applying', on: today } }, answer(q, 'drop')] }] });
      }
      // A date the student added, from their school or for themselves. Whether it was met decides everything after it.
      const own = passed.filter((/** @type {any} */ d) => asksItself(d)).pop();
      if (own && !saidSince(`met:${own.id}`, own.endDate ?? own.date)) {
        const q = `met:${own.id}`, mine = own.owner === 'me', aheadOf = unsent.map(t => dateOf(t.id).next).filter(Boolean).sort()[0];
        ask({ id: q, again: true, leads: !mine && !aheadOf && daysBetween(own.endDate ?? own.date, today) <= RULES.missedLeads && (unsent.length > 0 || !live.length), text: own.owner === 'school' ? 'Did you meet your school’s date?' : 'Did you do this in time?', why: `${own.title}, ${nice(own.date)}.`, options: [
          { value: 'yes', label: 'Yes', effects: [{ do: 'deadlineDone', id: own.id }, answer(q, 'yes'), ...(own.owner === 'school' ? [{ do: 'close', prefix: `apply:${E}:` }] : [])] },
          mine ? { value: 'move', label: 'Not yet, change the date', effects: [{ do: 'go', to: 'profile' }] } : { value: 'no', label: 'No, I missed it', effects: [answer(q, 'no')] },
          { value: 'drop', label: 'It doesn’t matter now', effects: [answer(q, 'drop')] }] });
      }
      // Answers from universities, one course at a time.
      for (const t of waitingFor) {
        const a = app(t.id), q = `heard:${t.id}:${E}`;
        if (today < [addDays(a.on || today, RULES.resultDays), calendar(t.country).hear[0]].sort()[1]) continue;
        const set = (/** @type {string} */ decision) => [{ do: 'application', ids: [t.id], patch: { decision, decidedOn: today } }, answer(q, decision)];
        ask({ id: q, text: `Have you heard from ${t.name}?`, why: a.decision === 'waitlist' ? 'You said you were on its waiting list.' : `You applied${a.on ? ` by ${nice(a.on)}` : ''}.`, options: [
          { value: 'offer', label: 'An offer', effects: set('offer') }, { value: 'conditional', label: 'An offer with conditions', effects: set('conditional') },
          { value: 'rejected', label: 'No place', effects: set('rejected') }, { value: 'waitlist', label: 'Waiting list', effects: [{ do: 'application', ids: [t.id], patch: { decision: 'waitlist', decidedOn: today } }, later(q, 'waitlist', 30)] },
          { value: 'nothing', label: 'Nothing yet', effects: [later(q, 'nothing', 28)] }] });
        break;
      }
      // An offer with conditions is read before it is accepted, and nobody chooses between offers with applications still to send.
      const unread = offers.some(t => app(t.id).decision === 'conditional' && !items.some(i => i.key === `conditions:${t.id}` && i.done)), choosing = unsent.some(t => dateOf(t.id).next);
      if (offers.length && !accepted.length && !unread && !choosing && (!waitingFor.length || today >= first(E, 4))) {
        const q = `reply:${E}`;
        ask({ id: q, text: 'Which offer are you accepting?', why: 'The offer says when to reply. Altiora doesn’t know that date.', options: [
          ...offers.slice(0, 5).map(t => ({ value: t.id, label: t.name, effects: [{ do: 'application', ids: [t.id], patch: { reply: 'accepted' } }, answer(q, t.id)] })),
          { value: 'undecided', label: 'I haven’t decided', effects: [later(q, 'undecided', 14)] }] });
      }
      if (finals && examsDone && !result) {
        // Asked on the day the student gave, or from when results usually come out. An answer from before that day says nothing about it.
        const q = `results:${finals.year}`, out = !!finals.day && today >= finals.day, decided = offers.length > 0 || waitingFor.length > 0 || (resultsFirst && today <= apply.close);
        const soon = month(finals.results[0]).split(' ')[0], again = out ? RULES.resultsAgain.day : decided ? RULES.resultsAgain.decision : RULES.resultsAgain.usual;
        const item = { id: q, again: out && (answers[q]?.on ?? '') < finals.day, leads: daysBetween(finals.ask, today) <= RULES.missedLeads, over: out && today === finals.day ? 'Results day' : 'Your results', text: 'Do you have your final results?',
          why: gradesIn ? 'You added final grades to My progress.' : out ? `Your results day ${today === finals.day ? 'is today' : `was ${nice(finals.day)}`}.` : finals.day ? `Your results day is ${nice(finals.day)}.` : !finals.resultsKnown ? 'Your exam board says when they come out.'
            : `They usually come out in ${soon}${finals.results[0].slice(0, 7) === finals.results[1].slice(0, 7) ? '' : ` or ${month(finals.results[1]).split(' ')[0]}`}. Your school has the exact day.`, options: [
            { value: 'met', label: accepted.length ? 'Yes, and they meet my offer' : 'Yes, about what I expected', effects: [answer(q, 'met')] }, { value: 'missed', label: accepted.length ? 'Yes, below my offer' : 'Yes, lower than I hoped', effects: [answer(q, 'missed')] },
            { value: 'not-yet', label: 'Not yet', effects: [later(q, 'not-yet', again)] }] };
        if (today >= finals.ask || gradesIn) ask(item);
        // Results can come early, or between two times of asking, so the student can always say they have them.
        if (!qs.some(x => x.id === q)) unasked = { ...item, again: false };
      }
      if (today >= addDays(accepted.length ? calendar(accepted[0].country).start[0] : `${E}-09-01`, 14)) {
        const q = `started:${E}`;
        ask({ id: q, text: 'Have you started university?', why: `You planned to start in ${E}.`, options: [
          { value: 'started', label: 'Yes', effects: [answer(q, 'started')] }, { value: 'soon', label: 'Not yet, but soon', effects: [later(q, 'soon', 14)] }, { value: 'next', label: `I’m aiming for ${E + 1}`, effects: [answer(q, 'next'), answer(`finals:${E + 1}`, String(finals?.year ?? E)), { do: 'entryYear', year: E + 1 }] },
          { value: 'other', label: 'I’m doing something else', effects: [answer(q, 'other')] }] });
      }
      // Grades entered long ago: time alone doesn't change them, so ask.
      // A plan from before Altiora kept that date is as old as its year group.
      const on = profile.predictedOn || (profile.yearSetAt ?? '').slice(0, 10);
      if (profile.predictedGrades && on && finals && today < finals.from && !term.isBreak && daysBetween(on, today) >= RULES.gradesStaleDays && term.from > on) {
        ask({ id: `grades:${term.id}`, text: 'Are your predicted grades still the same?', why: profile.predictedOn ? `You last told Altiora on ${nice(on)}.` : 'You haven’t changed them for a while.', options: [
          { value: 'same', label: 'Still the same', effects: [{ do: 'gradesConfirmed' }, answer(`grades:${term.id}`, 'same')] },
          { value: 'changed', label: 'They’ve changed', effects: [{ do: 'go', to: 'profile' }] },
          { value: 'unsure', label: 'I’m not sure', effects: [answer(`grades:${term.id}`, 'unsure')] }] });
      }
      if (!settled && m != null && m <= sys.chosenBy + 3 && (profile.subjects ?? []).length) {
        ask({ id: 'subjects', text: 'Are your subjects settled?', why: 'Some courses need particular ones, and changing gets harder later.', options: [
          { value: 'settled', label: 'Yes', effects: [answer('subjects', 'settled')] }, { value: 'open', label: 'Still deciding', effects: [later('subjects', 'open', 45)] },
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
    const resultsAgain = finals && !result ? answers[`results:${finals.year}`]?.again ?? '' : '';
    const checkIn = [addDays(today, every), soon, resultsAgain > today ? resultsAgain : '', examsDone && !result && finals.day > today ? finals.day : '', nextTerm > addDays(today, 3) ? nextTerm : '', open && open > today ? open : ''].filter(Boolean).sort()[0];

    // One that decides everything after it comes first, then results, because Home opens only the first.
    const showing = [...qs].sort((a, b) => Number(!!b.leads) - Number(!!a.leads)).slice(0, RULES.questions).sort((a, b) => Number(!!b.leads) - Number(!!a.leads) || Number(b.id.startsWith('results')) - Number(a.id.startsWith('results')));
    return { stepsMissed, timings: Object.fromEntries((s.known ?? tests).map(id => [id, timing(id)])), term, months: m, phase, streams, milestones: ms, ahead, awayAfter, resultsQuestion: unasked, questions: showing, tests: status, waitingQuestions: Math.max(0, qs.length - RULES.questions), unresolved, checkIn, missed, closing: Object.fromEntries(live.map(t => [t.id, dateOf(t.id)])),
      calendars, apply, finals, chosenBy: sys.chosenBy, predicts: !!sys.predicts,
      facts: { live, sent, unsent, offers, accepted, waitingFor, settled, started, academicYear: ay, result, resultsDue: !!finals && !result && (gradesIn || today >= finals.ask), noResults: !!finals && answers[`results:${finals.year}`]?.value === 'not-yet', examsOn, examsDone, resultsFirst, elsewhere: E != null && (answers[`started:${E}`]?.value === 'other' || answers[`route:${E}`]?.value === 'other'),
        // Every usual window has closed, nothing is waiting, and no place is held.
        needsRoute: E != null && today > apply.close && !started && live.length > 0 && !offers.length && !waitingFor.length } };
  }

  const api = { RULES, FINALS, STREAMS, PHASES, SYSTEMS, COUNTRIES, calendarFor, TEST_WINDOW_END, TEST_SIT_FROM, TEST_EARLY, EARLY_UNIVERSITIES, termOf, monthsTo, testTiming, testNeed, usualApplyDate, lastYearDate, build, month, nice, addDays, addMonths, lastOf, daysBetween, joinAnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraLifecycle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
