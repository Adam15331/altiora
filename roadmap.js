// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — roadmap.js
 *
 * Everything between today and the first day at university, as steps that
 * lead to each other. lifecycle.js says what the milestones are and when they
 * usually come; this file works back from each one to what has to happen
 * before it. timeline.js puts the steps in the one list My plan is made of,
 * beside the student's dates and saved steps, so every view shows the same
 * plan. It ranks nothing: what to do this week is counsel.js.
 *
 * Every step says what kind of date it has:
 *   official    read on an official page for this entry year
 *   typical     the usual months: an expected window, never a deadline
 *   student     the student's own date
 *   suggested   Altiora's, and free to move
 *
 * Rules:
 *   - Steps are planned back from a date or a window. With no date for the
 *     entry year, the window is used, and a step to check the date is added.
 *   - A step never starts before the one it follows.
 *   - With less time than usual, every step moves closer together. A step is
 *     left out only when too few days are left for it to help (`least`), and
 *     then the plan says so.
 *   - `core` steps are needed before a date. The rest help, and are the
 *     student's choice.
 *   - Suggested steps start after weeks the student can't work.
 *   - One activity, one row: a step already in the saved plan is shown there,
 *     and a finished or refused one doesn't come back.
 *
 * Pure and deterministic: today is passed in. No DOM, network or clock.
 * Browser: classic script, exposes `AltioraRoadmap`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {typeof import('./lifecycle.js')} */
  const Life = node ? require('./lifecycle.js') : root.AltioraLifecycle;
  /** @type {typeof import('./timeline.js')} */
  const Time = node ? require('./timeline.js') : root.AltioraTimeline;
  /** @type {typeof import('./progress.js')} */
  const Progress = node ? require('./progress.js') : root.AltioraProgress;
  /** @type {typeof import('./projects.js')} */
  const Projects = node ? require('./projects.js') : root.AltioraProjects;
  const { addDays, daysBetween, addMonths, lastOf } = Life;

  const RULES = {
    // Days before the date they lead to: [start, finish]. Suggestions, not anyone's rule.
    test: { check: [300, 240], look: [240, 180], try: [180, 130], practise: [130, 40], timed: [45, 10] },
    write: { notes: [120, 80], reference: [60, 28], draft: [45, 14], review: [14, 7] },
    portfolio: { choose: [200, 130], finish: [130, 30] },
    exams: { plan: [130, 90], papers: [90, 10] },
    mocks: [28, 10],
    interview: [45, 7],
    checkDate: 150,       // look for a closing date this long before the usual one
    checkBooking: 30,     // and for a test's dates this long before booking usually opens
    tight: 42,            // fewer clear days than this before a test is a risk worth explaining
    room: 84,             // a later sitting is worth offering when it leaves this many
    catchUp: 14,          // a core step on its own whose usual time has gone gets this long
    riskDays: 60,         // how far ahead a date can be at risk
  };
  const AREA = /** @type {Record<string, string>} */ ({ exploration: 'exploration', subjects: 'academics', academics: 'academics', finals: 'academics', research: 'universities', shortlist: 'universities',
    'test-prep': 'tests', tests: 'tests', projects: 'projects' });
  const FOLLOWS = ['exploration', 'subjects', 'academics', 'projects', 'research', 'shortlist', 'test-prep', 'tests', 'preparation', 'submission', 'selection', 'offers', 'finals', 'enrolment'];

  /**
   * @typedef {{id: string, stream: string, area: string, title: string, from: string, to: string, sure: 'official' | 'typical' | 'student' | 'suggested', major: boolean, core: boolean,
   *   after: string[], keys: string[], key: string, type: string, minutes: number, note: string, targetIds: string[], params: Record<string, string>, late: boolean, when: string, place: string, source: {url: string, label: string} | null, checked: string}} Step
   *   place: the day it is listed under. Never before what it follows.
   */

  /**
   * Does a course's checked record say the SAT or ACT is required of applicants?
   * Only the record's own first words count; anything else is left alone.
   * @param {any[]} records  requirement-records.js records of one course
   */
  function needsSat(records) {
    const r = records.find(x => x.category === 'satAct');
    return !!r && r.verificationStatus === 'verified' && /^(SAT or ACT|ACT or SAT) required\b|^Standardized testing required\b/.test(r.entry?.items?.[0] ?? '');
  }

  /** "March 2027", or "March to May 2027" @param {string} from @param {string} to */
  function span(from, to) {
    const a = Life.month(from), b = Life.month(to);
    return a === b ? a : `${from.slice(0, 4) === to.slice(0, 4) ? a.split(' ')[0] : a} to ${b}`;
  }

  /**
   * A run of steps worked back from one date, in the time there is. With enough
   * time each keeps its usual window. With less, all of them close up in the
   * same proportion, so nothing lands in the past and the order holds.
   * @param {{anchor: string, today: string, list: Array<{id: string, days: number[], least?: number}>, blocks?: any[]}} p
   * @returns {{at: Record<string, {from: string, to: string, late: boolean}>, left: number, free: number, usual: number, short: boolean, leftOut: string[]}}
   */
  function fit({ anchor, today, list, blocks = [] }) {
    const left = daysBetween(today, anchor), free = left - (left > 0 ? Time.blockedDays(today, anchor, blocks) : 0);
    const kept = list.filter(x => free >= (x.least ?? 0)), usual = list[0]?.days[0] ?? 0, first1 = kept[0]?.days ?? [0, 0];
    // Short once half of the first step's usual time has gone.
    const short = kept.length > 0 && left < (first1[0] + first1[1]) / 2, k = short ? Math.max(0, left) / first1[0] : 1;
    /** @type {Record<string, {from: string, to: string, late: boolean}>} */ const at = {};
    for (const x of kept) {
      const from = addDays(anchor, -Math.round(x.days[0] * k)), to = addDays(anchor, -Math.max(left > 1 ? 1 : 0, Math.round(x.days[1] * k)));
      at[x.id] = { from: from < today ? today : from, to: to < today ? today : to, late: addDays(anchor, -x.days[1]) < today };
    }
    return { at, left, free, usual, short, leftOut: list.filter(x => !kept.includes(x)).map(x => x.id) };
  }
  // Getting ready for a test. counsel.js dates the same steps when they are saved, so both move with the sitting.
  const PREP = [{ id: 'look', days: RULES.test.look, least: 42 }, { id: 'try', days: RULES.test.try }, { id: 'practise', days: RULES.test.practise, least: 14 }, { id: 'timed', days: RULES.test.timed }];

  /**
   * @param {object} s
   * @param {string} s.today
   * @param {number} [s.startMonth]     first month of the school year
   * @param {number | null} s.entryYear
   * @param {any} s.profile
   * @param {any[]} s.targets           saved courses still in play: {id, name, country, university, satAct, assessment}
   * @param {string[]} [s.fields]
   * @param {any[]} [s.items]           saved plan steps
   * @param {any} s.life                lifecycle.js build()
   * @param {Array<{id: string, name?: string, need: string, stage?: string, timing: any, targetIds: string[]}>} [s.tests]
   * @param {any} [s.deadlines]
   * @param {any} [s.earlier]
   * @param {string[]} [s.interviews]
   * @param {string[]} [s.focus]        subjects whose grade is below what a saved course asks for
   * @returns {{steps: Step[], covered: string[], tight: any[]}}
   */
  function build(s) {
    const { today, startMonth = 9, entryYear: E, profile, targets, fields = [], items = [], life, tests = [], deadlines = null, earlier = null, interviews = [], focus = [] } = s;
    const y = String(E ?? 'any'), { apply, finals, facts } = life, blocks = profile.availability?.blocks ?? [], system = profile.qualificationSystem;
    /** @type {Step[]} */ const steps = [];
    /** @type {string[]} */ const covered = [];
    /** @type {any[]} */ const tight = [];   // tests with too little time, and what could be done
    if (facts.started) return { steps, covered, tight };
    const has = (/** @type {string} */ id) => steps.some(x => x.id === id);
    const milestone = (/** @type {string} */ id) => life.milestones.find((/** @type {any} */ m) => m.id === id) ?? null;
    // The first day from here that isn't in a week off, if there is one in time.
    const clear = (/** @type {string} */ from, /** @type {string} */ to) => { let d = from; while (d < to && Time.blocked(d, blocks)) d = addDays(d, 1); return Time.blocked(d, blocks) ? from : d; };

    // A saved step that is this one: the row in the plan stands for it.
    const matching = (/** @type {string[]} */ keys) => items.filter(i => keys.some(k => (k.endsWith('*') ? i.key.startsWith(k.slice(0, -1)) : i.key === k)));

    /**
     * One step. Left out when its time has gone (unless it is core and what it leads to is still ahead), when it is done, or when it is already in the plan.
     * @param {string} id @param {string} stream @param {string} title @param {string} from @param {string} to @param {any} [more]
     */
    function step(id, stream, title, from, to, more = {}) {
      const { sure = 'suggested', after = [], keys = [], type = 'own', minutes = 0, major = false, core = false, note = '', targetIds = [], params = {}, before = '', done = false, when = '', source = null, checked = '' } = more;
      const key = keys.find((/** @type {string} */ k) => !k.endsWith('*')) ?? `road:${id}@${y}`, mine = matching([...keys, key]);
      if (done || mine.length) { covered.push(id); return; }
      let late = !!more.late;
      if (to < today) {
        if (!core || !before || before <= today) return;
        late = true; from = today; to = [addDays(today, RULES.catchUp), addDays(before, -1)].sort()[0];
        if (to < today) to = today;
      }
      if (from < today && sure === 'suggested') from = today;
      if (sure === 'suggested') from = clear(from, to);
      steps.push({ id, stream, area: AREA[stream] ?? 'applications', title, from, to, sure, major, core, after: after.filter(Boolean), keys, key, type, minutes, note, targetIds, params, late, when, place: from, source, checked });
    }
    // A run of steps back from one date. Each follows the last one that is still there.
    const chain = (/** @type {string} */ anchor, /** @type {Array<[string, string, string, number[], any]>} */ list, /** @type {string} */ first = '') => {
      let prev = first;
      // What is done, or already in the plan, takes no more of the time.
      const open = list.filter(([id, , , , more]) => !matching([...(more.keys ?? []), more.keys?.find((/** @type {string} */ k) => !k.endsWith('*')) ?? `road:${id}@${y}`]).length);
      const plan = fit({ anchor, today, blocks, list: open.map(([id, , , days, more]) => ({ id, days, least: more.least })) });
      for (const [id, stream, title, days, more] of list) {
        const w = plan.at[id] ?? { from: addDays(anchor, -days[0]), to: addDays(anchor, -days[1]), late: false };
        if (plan.leftOut.includes(id) || anchor <= today) continue;
        step(id, stream, title, w.from, w.to, { before: anchor, ...more, late: w.late && more.core, after: [prev, ...(more.after ?? [])] });
        if (has(id)) prev = id;
      }
      return prev;
    };

    // Milestones first: the same ones Home shows, by the same names.
    const seen = new Set();
    for (const m of life.ahead) {
      seen.add(m.id);
      step(m.id, m.stream, m.title, m.from, m.to, { sure: m.sure, major: true, when: m.when, note: m.note ?? '', core: m.stream === 'tests' });
    }
    const link = (/** @type {string} */ id, /** @type {string[]} */ after) => { const x = steps.find(z => z.id === id); if (x) x.after.push(...after.filter(Boolean)); };

    if (E == null || !finals) {
      if (!fields.length && !targets.length) step('explore', 'exploration', 'Try two or three subjects', today, addDays(today, 180), { minutes: 60, keys: ['activity:*'] });
      return finish();
    }
    const done = facts.accepted.length > 0, applied = facts.sent.length > 0 && !facts.unsent.length, unsent = targets.filter(t => facts.unsent.some((/** @type {any} */ u) => u.id === t.id));
    const studying = !facts.examsOn && !facts.examsDone, exploring = studying && !applied && !done && today < apply.open;

    /* ─── Exploring, subjects and what to study ─── */
    const choose = milestone('subjects'), firstCourses = milestone('first-courses');
    if (exploring && !fields.length && !targets.length) step('explore', 'exploration', 'Try two or three subjects', today, choose?.from > addDays(today, 30) ? addDays(choose.from, -1) : addDays(today, 180), { minutes: 60, keys: ['activity:*'], type: 'own' });
    if (choose && has('subjects')) {
      step('subjects-compare', 'subjects', 'Compare the subjects you could take', addDays(choose.from, -60), addDays(choose.from, 30), { minutes: 20, type: 'subjects', keys: ['subjects:compare'], after: ['explore'] });
      link('subjects', ['subjects-compare']);
    }
    if (exploring && !targets.length && fields.length !== 1 && firstCourses) {
      step('narrow', 'exploration', 'Choose one or two fields to look at properly', addMonths(firstCourses.from, -4), addDays(firstCourses.from, 30), { minutes: 20, after: ['explore', 'subjects'] });
      link('first-courses', ['narrow']);
    }
    link('first-courses', ['subjects']);
    if (exploring) step('visit', 'research', 'Go to one open day or online talk', first(E, 1 - 12), last(E, 9 - 12), { minutes: 60, type: 'visit', keys: [`visit:${y}`], after: ['first-courses'] });
    if (exploring && !tests.length) step('tests-check', 'research', 'Find out whether your courses need an admissions test', first(E, 1 - 12), first(E, 4 - 12), { minutes: 15, core: true, before: apply.open, after: ['first-courses'], note: 'Altiora adds the test and its steps when a saved course asks for one.' });
    link('list', ['first-courses', 'visit']);

    /* ─── Grades, school exams and projects, a school year at a time ─── */
    if (studying) {
      const names = Life.joinAnd(focus.slice(0, 2));
      const until = life.predicts && !facts.resultsFirst && today < addMonths(apply.open, -2) ? addDays(addMonths(apply.open, -2), -1) : addDays(finals.from, -30);
      if (names && daysBetween(today, until) > 30) step('raise', 'academics', `Raise your grade in ${names}`, today, until, { minutes: 60, note: `About an hour a week, on one topic at a time.${life.predicts && until < apply.open ? ' Schools usually predict grades around the summer.' : ''}`, keys: ['raise'] });
      const years = [];
      for (let d = Life.termOf(today, startMonth, system); d.from < finals.from; d = Life.termOf(addDays(d.to, 1), startMonth, system)) years.push(d);
      const byYear = new Map();
      for (const t of years) byYear.set(t.year, [...(byYear.get(t.year) ?? []), t]);
      let n = 0;
      for (const [year, terms] of byYear) {
        n += 1;
        const taught = terms.filter((/** @type {any} */ t) => !t.isBreak), closing = taught.filter((/** @type {any} */ t) => t.closing).pop() ?? taught[taught.length - 1];
        const finalYear = finals.from >= terms[0].from && finals.from <= addDays(terms[0].from, 366) && terms[0].year === Life.termOf(finals.from, startMonth, system).year;
        const known = blocks.some((/** @type {any} */ b) => b.kind === 'exams' && b.title !== Life.FINALS && b.to >= today && Life.termOf(b.from, startMonth, system).year === year);
        // Schools set their own exam weeks, so Altiora asks for them and names no month.
        if (!known && taught.length) { const at = taught.find((/** @type {any} */ t) => daysBetween(today, t.to) > 21) ?? taught[0]; step(`school-exams:${year}`, 'academics', finalYear ? 'Add the dates of your mock exams' : 'Add the dates of your school exams', addDays(at.from, 14), addDays(at.from, 45), { minutes: 5, note: 'Your school sets them. Altiora keeps those weeks clear.', params: { open: 'time' } }); }
        if (!finalYear && closing) step(`marks:${year}`, 'academics', targets.length ? 'Compare this year’s marks with what your courses ask for' : 'Look at this year’s marks and choose one subject to work on', closing.from, addDays(closing.from, 60), { minutes: 15, after: n > 1 ? [`marks:${Number(year) - 1}`] : [] });
      }
      // Topics named with a recent mark, in the student's own words.
      const hard = Progress.named((profile.gradeLog ?? []).filter((/** @type {any} */ e) => e.topic && e.difficulty && e.date >= addDays(today, -150)).map((/** @type {any} */ e) => ({ topic: e.topic, date: e.date }))).slice(0, 2).map((/** @type {any} */ x) => x.name);
      for (const m of life.ahead.filter((/** @type {any} */ x) => x.id.startsWith('mocks:'))) {
        chain(m.from, [[`revise:${m.id}`, 'academics', 'Choose what to revise for your school exams', RULES.mocks, { minutes: 30, least: 7, note: hard.length ? `Start with ${Life.joinAnd(hard)}: you said ${hard.length === 1 ? 'it was' : 'they were'} hard.` : '' }]]);
        link(m.id, [`revise:${m.id}`]);
        step(`after:${m.id}`, 'academics', 'Add your exam marks and compare them', addDays(m.to, 7), addDays(m.to, 35), { minutes: 10, after: [m.id] });
      }
      // The long breaks before applying: enough for one real project, taken a step further each year.
      const breaks = years.filter(t => t.isBreak && t.to > addDays(today, 14) && t.from < apply.open);
      const open = (profile.projects ?? []).find(Projects.active);
      // Parts of a project the student gave a date. The rest follow one at a time on Home.
      for (const p of (profile.projects ?? []).filter(Projects.active)) for (const x of (p.milestones ?? []).filter((/** @type {any} */ z) => z.date && !z.doneOn && z.date >= today)) step(`part:${p.id}:${x.id}`, 'projects', `${p.title}: ${x.text}`, x.date, x.date, { sure: 'student', minutes: x.minutes, keys: [`project:${p.id}:m:${x.id}`], note: 'Your own date.' });
      breaks.forEach((t, i) => {
        const lastOne = i === breaks.length - 1;
        step(`project:${t.year}`, 'projects', lastOne ? (open ? `Finish “${open.title}”, and write up what you learned` : 'Finish one project you’d enjoy talking about') : i === 0 ? 'Try a project that takes more than a day' : 'Take one project a step further', t.from, t.to,
          { minutes: 180, note: 'No university requires it. It shows you whether you like the work.', after: i ? [`project:${breaks[i - 1].year}`] : [] });
      });
    }

    /* ─── Admissions tests ─── */
    /** @type {Array<{id: string, targetIds: string[]}>} */ const ready = [];   // what an application waits for
    for (const t of tests) {
      const T = t.timing, id = t.id, name = t.name ?? id, plan = (profile.testPlans ?? []).find((/** @type {any} */ p) => p.test === id), p = { test: id, year: y };
      if (!T || plan?.status === 'taken' || t.need === 'not-required' || applied || done) continue;
      const booked = plan?.status === 'registered', own = plan?.targetDate && plan.targetDate >= today ? plan.targetDate : '', sit = own || T.sitFrom;
      if (T.sitEnd < today) continue;
      // Not registered, or not known to be: no practice or results are planned for a sitting they may not have.
      if (['ask', 'check', 'missed', 'dropped', 'later'].includes(t.stage ?? '')) {
        if (T.closed) tight.push(shortOf(t, name, sit, fit({ anchor: sit, today, list: PREP, blocks }), { own, booked, needed: t.targetIds.length > 0 }));
        continue;
      }
      if (T.afterOffers && !has(`sit:${id}`)) {
        if (targets.length) step(`maybe:${id}`, 'tests', `Sit the ${name}, if an offer asks for it`, T.sitFrom, T.sitEnd, { sure: T.sitSure ? 'official' : 'typical', major: true, note: 'Universities ask for it after making an offer.', targetIds: t.targetIds, after: ['answers'] });
        continue;
      }
      const earlierDate = earlier?.records.find((/** @type {any} */ d) => ['test-registration', 'test'].includes(d.kind) && d.title.startsWith(id));
      const need = t.need === 'required' || (!!plan && (plan.status !== 'considering' || !!T.sittings)), choosing = name !== id;
      const lead = chain(sit, [
        ...(need ? [] : [/** @type {any} */ ([`test-check:${id}`, 'tests', `Check whether ${E} entry needs the ${name}`, RULES.test.check, { minutes: 10, type: 'test-check', keys: [`test-check:${id}`, `test-check:${id}@${y}`], params: p, targetIds: t.targetIds, core: true }])]),
        [`look:${id}`, 'test-prep', choosing ? 'Choose between the SAT and the ACT' : `See what the ${name} asks`, RULES.test.look, { minutes: 20, params: p, least: choosing ? 0 : PREP[0].least, core: choosing }],
        [`try:${id}`, 'test-prep', `Try one short official ${name} set, to find your starting level`, RULES.test.try, { minutes: 45, type: 'test-try', keys: [`test-try:${id}`], params: { test: id }, core: true }],
        [`practise:${id}`, 'test-prep', `Practise your weakest ${name} topics, a little each week`, RULES.test.practise, { minutes: 60, params: p, least: PREP[2].least, core: true }],
        [`timed:${id}`, 'test-prep', `Do timed ${name} papers, and learn from each one`, RULES.test.timed, { minutes: 120, type: 'test-timed', keys: [`test-timed:${id}@${y}`, 'test-next:*'], params: p, core: true }],
      ]);
      if (!T.sittings && !booked && !T.closesSure && T.opens > today) step(`dates:${id}`, 'tests', `Check the ${name} dates for ${E} entry`, addDays(T.opens, -RULES.checkBooking), T.opens, { minutes: 5, type: 'date-check', keys: [earlierDate ? `recheck:${earlierDate.id}` : `dates:${id}@${y}`], core: true, note: 'Altiora has no official dates for your year yet. They’re usually published before booking opens.', params: { test: id }, targetIds: t.targetIds, after: [need ? '' : `test-check:${id}`] });
      link(`register:${id}`, [`test-check:${id}`, `dates:${id}`, choosing ? `look:${id}` : '']);
      // Some tests are booked and sat in the same months, so sitting follows booking only where booking comes first.
      link(`sit:${id}`, [`register:${id}`, lead]);
      const end = own || T.sitEnd, out = T.scores || addDays(end, 1);
      step(`score:${id}`, 'tests', `Get your ${name} result, and check it reaches your universities`, out, addDays(out, 45), { minutes: 10, after: [`sit:${id}`], params: p, core: true, note: T.scores ? `Scores for this sitting come out on ${Life.nice(T.scores)}.` : id === 'UCAT' ? 'UCAT results go to your chosen universities automatically.' : 'Each university says how it gets your result.' });
      if (T.source) for (const k of [`register:${id}`, `sit:${id}`]) { const z = steps.find(x => x.id === k); if (z) { z.source = T.source; z.checked = T.checked; z.targetIds = t.targetIds; } }
      ready.push({ id: `sit:${id}`, targetIds: t.targetIds });

      // Too few clear days before it: say so, with what could be done instead. Once a test's months have begun and the student
      // has given no day, there is no day to count to, so nothing is said about one.
      const f = fit({ anchor: sit, today, list: PREP, blocks }), prepared = items.some(i => i.done && ['test-timed'].includes(i.type) && i.params?.test === id);
      if (!prepared && sit >= today && (f.free < RULES.tight || T.closed)) tight.push(shortOf(t, name, sit, f, { own, booked, needed: t.targetIds.length > 0 }));
    }

    /** What to tell a student whose test is too close. @param {any} t @param {string} name @param {string} sit @param {any} f @param {any} o */
    function shortOf(t, name, sit, f, { own, booked, needed }) {
      const T = t.timing, weeks = Math.floor(f.free / 7), availability = profile.availability ?? {};
      const minutes = 45 + 60 * Math.max(0, weeks - 1) + 120;
      let time = 0;
      for (let w = 0; w * 7 < f.left; w++) time += Math.round(Time.capacity(addDays(today, w * 7), availability) * Math.min(1, (f.left - w * 7) / 7));
      const after = (T.sittings ?? []).filter((/** @type {any} */ r) => r.date > sit && r.date <= T.by), later = after.find((/** @type {any} */ r) => daysBetween(today, r.date) >= RULES.room) ?? after[after.length - 1] ?? null;
      const wk = (/** @type {string} */ d) => Math.floor(daysBetween(today, d) / 7);
      /** @type {Array<{text: string, move?: string, label?: string}>} */ const options = [];
      if (later) options.push({ text: `Sit it later. ${later.status === 'published' ? `There’s one on ${Life.nice(later.date)}` : `One is expected on ${Life.nice(later.date)}`}, ${wk(later.date)} weeks from now.${booked ? ' You’d need to change your booking.' : ''}`, move: later.date, label: `Plan for ${Life.nice(later.date)}` });
      else if (!T.sittings && T.sitEnd >= addDays(sit, 21) && own) options.push({ text: `Sit it later. This test usually runs until ${Life.month(T.sitEnd)}, so ask whether a later day is free.` });
      else options.push({ text: T.sittings ? 'There’s no later sitting whose score would arrive before applications usually close. Some courses take later scores: ask.' : 'Altiora knows of no later sitting for this entry year. The test’s own site would say.' });
      if (!T.closed) options.push({ text: `Keep the date with a shorter plan: one official set${f.leftOut.includes('practise') ? '' : ', your weakest topics each week'}, then a timed paper. That’s about ${Time.hours(Math.round(minutes / 30) * 30)}, and you have about ${time ? Time.hours(Math.max(30, Math.round(time / 30) * 30)) : 'no time'} before then.` });
      options.push({ text: needed ? 'Save a course that doesn’t ask for it as well, so your list doesn’t rest on one test.' : 'Leave it out. None of your saved courses asks for it.' });
      const off = f.left - f.free;
      return { id: `sit:${t.id}`, unconfirmed: !own && !T.sitSure, test: t.id, title: own ? `Your ${name} sitting` : `The ${name}`, date: sit, left: f.left, steps: [], minutes, time, options, leftOut: f.leftOut,
        why: T.closed ? `Registration for this sitting closed on ${Life.nice(T.sitting.late)}.` : `You have ${weeks ? `about ${weeks} week${weeks === 1 ? '' : 's'}` : 'a few days'} to prepare${off > 6 ? `, after the ${off} days you’ve blocked out` : ''}. Altiora’s usual plan takes about ${Math.round(f.usual / 30)} months, so expect to cover less.` };
    }

    /* ─── Applications ─── */
    const records = (deadlines?.records ?? []).filter((/** @type {any} */ d) => !d.done && !d.round && (d.endDate ?? d.date) >= today);
    const schoolDate = records.filter((/** @type {any} */ d) => d.kind === 'own' && d.owner === 'school').map((/** @type {any} */ d) => d.date).sort()[0] ?? '';
    const sends = (/** @type {string} */ c) => life.milestones.filter((/** @type {any} */ m) => m.stream === 'submission' && (m.country === c || m.id === 'apply' || (m.id.startsWith('date:') && records.some((/** @type {any} */ d) => `date:${d.id}` === m.id && (!d.targets.length || d.targets.some((/** @type {any} */ t) => targets.some(z => z.id === t.id && z.country === c)))))));
    // When every course they saved has closed, there is nothing left to prepare. lifecycle.js asks what happened first.
    const over = unsent.length > 0 && unsent.every(t => life.closing?.[t.id]?.last && !life.closing[t.id].next);
    if (!applied && !done && !over && !(facts.examsOn)) {
      const routes = life.calendars.filter((/** @type {any} */ c) => c.close >= today).map((/** @type {any} */ c) => {
        const mine = unsent.filter(t => t.country === c.country), ids = mine.map(t => t.id);
        const date = records.filter((/** @type {any} */ d) => (d.kind === 'application' || (d.kind === 'own' && d.owner === 'university')) && (!d.targets.length || d.targets.some((/** @type {any} */ t) => ids.includes(t.id)))).map((/** @type {any} */ d) => d.date).sort()[0] ?? '';
        const usual = Life.usualApplyDate(earlier, E, ids) ?? '';
        const anchor = date || usual || (c.rounds ? addDays(c.open, 60) : `${c.close.slice(0, 7)}-01`);
        return { c, ids, date, anchor: anchor < today ? c.close : anchor };
      }).sort((/** @type {any} */ a, /** @type {any} */ b) => a.anchor.localeCompare(b.anchor));
      const main = routes.find((/** @type {any} */ r) => r.c.writes), anchor = main ? [main.anchor, schoolDate].filter(Boolean).sort()[0] : '';
      const schools = records.filter((/** @type {any} */ d) => d.kind === 'own' && d.owner === 'school').map((/** @type {any} */ d) => `date:${d.id}`);
      const label = (/** @type {any} */ c) => (c.label ? `${c.label} ` : '');
      step('ask-school', 'preparation', 'Ask your school for its own application date', addMonths(apply.open, -6), addMonths(apply.open, -3), { minutes: 5, type: 'ask-school', keys: ['ask-school'], note: 'Schools often want applications and references earlier than universities do.', done: !!schoolDate, core: true, before: anchor || apply.close });
      if (life.predicts && !facts.resultsFirst) step('predicted', 'academics', 'Confirm your predicted grades with your school', addDays(apply.open, -75), addDays(apply.open, 30), { minutes: 10, type: 'predicted', keys: [`apply:${y}:predicted`], after: ['raise'], params: { until: addMonths(apply.open, 2) } });
      let written = '';
      if (main) {
        const lead = (/** @type {string} */ id, /** @type {any} */ more) => ({ type: id, keys: [`apply:${y}:${id}`], params: { until: anchor }, core: true, ...more });
        const L = Object.fromEntries(Time.RULES.leads.map(x => [x.id, x]));
        written = chain(anchor, [
          ['notes', 'preparation', 'Write rough notes for your application', RULES.write.notes, { minutes: 30, least: 35, type: 'notes', keys: [`notes:${y}`] }],
          ['reference', 'preparation', L.reference.text, RULES.write.reference, lead('reference', { minutes: L.reference.minutes, after: ['ask-school'] })],
          ['draft', 'preparation', L.draft.text, RULES.write.draft, lead('draft', { minutes: L.draft.minutes })],
          ['review', 'preparation', L.review.text, RULES.write.review, lead('review', { minutes: L.review.minutes })],
        ], 'list');
      }
      const nearest = routes[0]?.anchor ?? apply.close;
      if (unsent.length) step('final', 'preparation', `Check every course page once more for ${E} entry`, addDays(nearest, -45), addDays(nearest, -15), { done: daysBetween(today, nearest) <= 60 && matching(['source:*']).some(i => !i.done), minutes: 30, type: 'final-check', core: true, before: nearest, keys: [`final:${y}`], after: ['list'], targetIds: unsent.map(t => t.id) });
      for (const r of routes) {
        const c = r.c, k = c.country || 'other', ms = sends(c.country);
        if (c !== main?.c) step(`form:${k}`, 'preparation', c.writes ? `Write what your ${label(c)}applications ask for` : `Fill in your ${label(c)}application`, addDays(r.anchor, -45), addDays(r.anchor, -10), { minutes: c.writes ? 120 : 45, core: true, before: r.anchor, after: ['list', written], targetIds: r.ids });
        if (!r.date && r.ids.length) {
          const old = earlier?.records.find((/** @type {any} */ d) => d.kind === 'application' && !d.round && d.targets.some((/** @type {any} */ t) => r.ids.includes(t.id)));
          const at = addDays(r.anchor, -RULES.checkDate);
          step(`when:${k}`, 'submission', `Check the ${label(c)}closing date${r.ids.length === 1 ? '' : 's'} for ${E} entry`, at > today ? at : addDays(today, 7), addDays(at > today ? at : addDays(today, 7), 30), { minutes: 10, core: true, type: 'date-check', keys: [...(old ? [`recheck:${old.id}`] : []), `date-check:${y}:${c.country}`], note: 'Not confirmed for your year. Altiora plans with the usual months until it is.', targetIds: r.ids });
        }
        for (const m of ms) if (!schools.includes(m.id)) link(m.id, ['list', ...schools, `when:${k}`, c === main?.c ? written : `form:${k}`, ...ready.filter(x => x.targetIds.some(id => r.ids.includes(id))).map(x => x.id)]);
      }
      // A portfolio takes months, so it starts long before the form.
      const folio = unsent.filter(t => (t.assessment?.extras ?? []).some((/** @type {any} */ e) => e.kind === 'portfolio' && !e.optional));
      if (folio.length) {
        const due = routes.find((/** @type {any} */ r) => folio.some(t => r.ids.includes(t.id)))?.anchor ?? apply.close;
        const last1 = chain(due, [
          ['folio-choose', 'preparation', 'Choose the work for your portfolio', RULES.portfolio.choose, { minutes: 60, core: true, targetIds: folio.map(t => t.id) }],
          ['folio-finish', 'preparation', 'Finish and check your portfolio', RULES.portfolio.finish, { minutes: 180, core: true, targetIds: folio.map(t => t.id) }]]);
        for (const m of life.milestones.filter((/** @type {any} */ x) => x.stream === 'submission')) link(m.id, [last1]);
      }
    }

    /* ─── Interviews, answers and offers ─── */
    const calls = targets.filter(t => interviews.includes(t.id) && !facts.offers.some((/** @type {any} */ o) => o.id === t.id));
    const sendIds = steps.filter(x => x.stream === 'submission' && x.major).map(x => x.id), hear = milestone('answers');
    if (calls.length && !done && hear && !facts.examsOn) {
      const at = milestone('interviews')?.from ?? [hear.from, addMonths(apply.close, 1)].sort()[1];
      step('practise-talking', 'selection', 'Practise talking about your subject out loud', addDays(at, -RULES.interview[0]), addDays(at, -RULES.interview[1]), { minutes: 20, type: 'interview-practise', keys: [`interview:${y}:practise`], core: true, before: at, targetIds: calls.map(t => t.id), note: `${Life.joinAnd(calls.slice(0, 2).map(t => t.name))} interview${calls.length === 1 ? 's' : ''} applicants.` });
      link('interviews', ['practise-talking', ...sendIds]);
    }
    link('answers', sendIds);
    if (!done && hear && !facts.elsewhere) step('reply', 'offers', 'Compare your offers, and reply', addDays(hear.from, 60) > today ? addDays(hear.from, 60) : today, addDays(hear.to, 30), { minutes: 30, core: true, keys: ['offers:*'], after: ['answers'], note: 'Each offer says when to reply.' });

    /* ─── Final exams and results ─── */
    const x = finals.year;
    if (!facts.examsDone && has('exams')) {
      if (life.milestones.find((/** @type {any} */ m) => m.id === 'exams').sure !== 'student') step('exam-dates', 'finals', 'Put your final exam dates in the plan', addDays(finals.from, -120), addDays(finals.from, -75), { minutes: 10, core: true, before: finals.from, type: 'exam-dates', keys: [`exams:${x}:dates`], note: 'Altiora only knows the usual months until you do.' });
      const lead = chain(finals.from, [
        ['exam-plan', 'finals', 'Plan your revision, paper by paper', RULES.exams.plan, { minutes: 40, type: 'exam-plan', keys: [`exams:${x}:plan`], core: true }],
        ['papers', 'finals', 'Work through past papers, weakest topics first', RULES.exams.papers, { minutes: 90, core: true, keys: [`exams:${x}:timed`] }]]);
      link('exams', [lead]);
    }
    if (has('results') && !facts.resultsDue) {
      step('results-plan', 'finals', 'Decide what you’d do with each result', addDays(finals.results[0], -30), addDays(finals.results[0], -3), { minutes: 20, type: 'results-plan', keys: [`results:${x}:ifs`], after: ['exams'] });
      link('results', ['exams', 'results-plan']);
    }

    /* ─── Getting ready to start ─── */
    const start = milestone('start');
    if (start) {
      const place = facts.accepted[0]?.university ?? '';
      const b4 = (/** @type {number} */ n) => addDays(start.from, -Math.round(n * 30.44));
      /** @type {Array<[string, string, number, number, number]>} */
      const list = [['housing', 'Find out how housing works, and its date', 5, 3.6, 20], ['money', 'List what it costs, and who pays by when', 4, 2.8, 30], ['documents', 'Gather your documents, and check whether you need a visa', 2.8, 1.4, 30], ['first-week', 'Find your first-week timetable', 1.4, 0.2, 15]];
      let prev = facts.accepted.length ? '' : 'answers';
      for (const [id, title, a, b, minutes] of list) {
        step(`enrol:${id}`, 'enrolment', place && id === 'housing' ? `${title}, at ${place}` : title, b4(a), b4(b), { minutes, core: id !== 'first-week', before: start.from, type: 'enrol', keys: [`enrol:${y}:${id}`], after: [prev] });
        if (has(`enrol:${id}`)) prev = `enrol:${id}`;
      }
      link('start', [...steps.filter(z => z.id !== 'start' && z.major).map(z => z.id), prev]);
    }
    return finish();

    // In order: nothing starts before what it follows, and starting university is always last.
    function finish() {
      const at = new Map(steps.map(z => [z.id, z]));
      for (const z of steps) z.after = [...new Set(z.after)].filter(a => at.has(a) && a !== z.id);
      // Altiora's own steps start no sooner than what they follow. A window someone else sets stays as it is.
      for (let i = 0, moved = true; moved && i < steps.length; i++) {
        moved = false;
        for (const z of steps) if (z.sure === 'suggested') for (const a of z.after) {
          const p = /** @type {Step} */ (at.get(a));
          if (z.from >= p.from) continue;
          z.from = p.from;
          if (z.to < z.from) z.to = p.to > z.from ? p.to : z.from;
          moved = true;
        }
      }
      // Where each one comes in the order: when it begins, or once what it follows has begun.
      for (const z of steps) z.place = z.from > today ? z.from : today;
      for (let i = 0, moved = true; moved && i < steps.length; i++) {
        moved = false;
        for (const z of steps) for (const a of z.after) { const p = /** @type {Step} */ (at.get(a)).place; if (z.place < p) { z.place = p; moved = true; } }
      }
      const rank = new Map();
      const depth = (/** @type {Step} */ z, /** @type {number} */ n = 0) => { if (!rank.has(z.id)) rank.set(z.id, n > 40 || !z.after.length ? 0 : 1 + Math.max(...z.after.map(a => depth(/** @type {Step} */ (at.get(a)), n + 1)))); return /** @type {number} */ (rank.get(z.id)); };
      for (const z of steps) depth(z);
      steps.sort((a, b) => Number(a.id === 'start') - Number(b.id === 'start') || a.place.localeCompare(b.place) || depth(a) - depth(b) || a.to.localeCompare(b.to) || FOLLOWS.indexOf(a.stream) - FOLLOWS.indexOf(b.stream) || (a.id < b.id ? -1 : 1));
      for (const z of steps) if (!z.when) z.when = z.sure === 'student' ? Life.nice(z.from) : z.from <= today ? `now to ${Life.month(z.to)}` : span(z.from, z.to);
      return { steps, covered, tight };
    }
  }
  /** @param {number} y @param {number} m */
  const first = (y, m) => new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  /** @param {number} y @param {number} m */
  const last = (y, m) => lastOf(first(y, m));

  /**
   * Dates in the next two months that the plan may not be ready for, and why.
   * A fact about time and unfinished steps, never a guess at the outcome.
   * @param {{today: string, entryYear: number | null, deadlines: any, items: any[], availability?: any, life: any, profile: any, tight?: any[]}} p
   */
  function risks({ today, entryYear, deadlines, items, availability = {}, life, profile, tight = [] }) {
    const out = [...tight];
    const sent = new Set(life.facts.sent.map((/** @type {any} */ t) => t.id));
    for (const d of deadlines?.records ?? []) {
      const left = daysBetween(today, d.date);
      if (d.done || d.round || left < 0 || left > RULES.riskDays) continue;
      const mine = d.targets.length > 0 && d.targets.every((/** @type {any} */ t) => sent.has(t.id));
      if (d.kind === 'test-registration') {
        const test = d.title.split(/[ :]/)[0], plan = (profile.testPlans ?? []).find((/** @type {any} */ p) => p.test === test);
        // A test Altiora can't plan (HPAT, a university's own) has no "registered" to report, so it is never a risk.
        if (left <= 21 && Life.TEST_WINDOW_END[test] && !['registered', 'taken'].includes(plan?.status ?? '') && !(d.targets.length && d.targets.every((/** @type {any} */ t) => t.confirm)) && Life.testNeed(items, test, entryYear) !== 'not-required') out.push({ id: d.id, title: d.title, date: d.date, left, why: 'You haven’t told Altiora you’re registered.', steps: [], minutes: 0, time: 0 });
        continue;
      }
      if (mine || !['application', 'own'].includes(d.kind) || (d.kind === 'own' && d.owner === 'me')) continue;
      const steps = items.filter(i => Time.isOpen(i) && i.anchorId === d.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      if (!steps.length) continue;
      const minutes = steps.reduce((n, i) => n + (i.minutes || Time.RULES.guess), 0);
      let time = 0;
      for (let w = 0; w * 7 < left; w++) time += Math.round(Time.capacity(addDays(today, w * 7), availability) * Math.min(1, (left - w * 7) / 7));
      const behind = steps.filter(i => i.params?.missed), off = Time.blockedDays(today, d.date, availability.blocks ?? []);
      const why = minutes > time ? 'There’s more to do than time to do it in.' : behind.length ? 'The usual time for some steps has gone.' : off * 2 > left ? 'More than half the days before it are weeks off.' : '';
      if (why) out.push({ id: d.id, title: d.title, date: d.date, left, why, steps: steps.map(i => i.text), minutes, time });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  }

  const api = { RULES, PREP, build, risks, fit, needsSat, span };
  if (node) module.exports = api;
  else root.AltioraRoadmap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
