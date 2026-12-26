// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — deadlines.js
 *
 * One typed list of dates from two sources that are never mixed up:
 *   official  a date in data/deadlines/<entry year>.js: read on an official
 *             page, with its URL, a verbatim quote and the day it was read
 *   student   a date the student added in Your profile. Never checked by
 *             Altiora, so always "unverified" and with no last-checked date
 *
 * Pure and deterministic: data in, records out. No DOM, network, clock.
 *
 * Rules:
 *   - An official date shows only when it is verified, has a source and a
 *     last-checked date, belongs to the student's own entry year, and applies
 *     to a course on their list. Nothing is worked out from another year.
 *   - A date tied to a test applies only where the course's own checked
 *     record names that test. If that record is only partly verified, the
 *     target is marked `confirm`.
 *   - A course with no official application date is listed in `noOfficialDate`,
 *     never filled in with a typical one.
 *   - UIDs never change: "<record id>@usealtiora.com" for official dates,
 *     "own-<saved id>@usealtiora.com" for the student's. Importing a newer
 *     file updates the same events. (uk-deadline-*, ucat-reg-close-* and
 *     step-reg-close-* match the typical-window events older files held, so
 *     those are corrected too.)
 *
 * Browser: classic script, exposes `AltioraDeadlines`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  // The day final results come out, whoever named it. It isn't something to send, so no deadline rule applies to it.
  // Other results (a mock, a GCSE, an admissions test) are not final ones.
  const RESULTS_DAY = 'Final results day';
  const isResultsDay = (/** @type {string} */ title) => /^((my|the|final|exam|a[ -]?levels?|ib|ap|hk ?dse|dse) )*results( day| date| release)?$/i.test(String(title).trim());

  const APP_URL = 'https://usealtiora.com/app.html';
  const DAY = 86400000;

  /**
   * @typedef {{ courseIds?: string[], exceptCourseIds?: string[], country?: string, test?: string,
   *             universities?: string[], exceptUniversities?: string[] }} Applies
   * @typedef {{ id: string, kind: string, title: string, date: string, endDate?: string, time?: string, round?: string,
   *             applies: Applies, requirement?: string, source: {url: string, label: string}, status: string,
   *             lastVerified: string, sourceSnippet: string, note?: string }} OfficialDate
   * @typedef {{ id: string, name: string, country: string, university: string, tests: string[], testsVerified: boolean, url?: string | null }} Target
   * @typedef {{ id: string, title: string, date: string, courseId: string | null, done: boolean, owner?: string }} StudentDeadline
   * @typedef {{ id: string, uid: string, title: string, date: string, endDate: string | null, time: string | null, kind: string,
   *             sourceType: 'official' | 'student', source: {url: string, label: string} | null,
   *             verificationStatus: 'verified' | 'unverified', lastChecked: string | null,
   *             targets: Array<{id: string, name: string, confirm: boolean, url: string | null}>, note: string | null, owner?: string, done: boolean,
   *             when?: string, step?: any }} Deadline
   */

  /** @param {string} iso */
  const utc = iso => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  /** Whole days from one ISO date to another. @param {string} from @param {string} to */
  const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);

  /** Does an official date apply to this course? Every condition given must hold. @param {Applies} a @param {Target} t */
  function appliesTo(a, t) {
    return (!a.courseIds || a.courseIds.includes(t.id))
      && !(a.exceptCourseIds ?? []).includes(t.id)
      && (!a.country || a.country === t.country)
      && (!a.universities || a.universities.includes(t.university))
      && !(a.exceptUniversities ?? []).includes(t.university)
      && (!a.test || t.tests.includes(a.test));
  }

  /** Complete enough to show as verified? @param {OfficialDate} r */
  const isUsable = r => r.status === 'verified' && /^https:\/\//.test(r.source?.url ?? '') && !!r.lastVerified && !!r.sourceSnippet;

  /** The day a deadline is over: the last day of a range. @param {Deadline} d */
  const lastDay = d => d.endDate ?? d.date;

  /**
   * @param {object} p
   * @param {{entryYear: number, records: OfficialDate[]} | null} p.official
   * @param {Target[]} p.targets
   * @param {StudentDeadline[]} p.student
   * @param {number | null} p.applicationYear  null: year group missing or needs confirming
   * @param {string} p.today  YYYY-MM-DD, the student's local date
   * @param {Deadline[]} [p.chosen]  sittingDates(): official dates of a sitting the student picked
   * @param {any} [p.steps]  data/deadlines/steps.js: what a date asks for, and which way of applying it is for
   * @param {Record<string, any>} [p.answers]  the student's saved answers: which way they are applying, and which steps are done
   */
  function buildDeadlines({ official, targets, student, applicationYear, today, chosen = [], steps = null, answers = {} }) {
    const entryYear = applicationYear == null ? null : applicationYear + 1;
    /** @type {'ok' | 'no-targets' | 'no-year' | 'no-dates-for-year'} */
    const officialState = !targets.length ? 'no-targets' : entryYear == null ? 'no-year'
      : official?.entryYear === entryYear ? 'ok' : 'no-dates-for-year';
    const usable = officialState === 'ok' ? /** @type {any} */ (official).records.filter(isUsable) : [];

    /** @type {Map<string, any>} */ const routes = new Map();
    /** @type {Deadline[]} */
    const records = usable.flatMap((/** @type {OfficialDate} */ r) => {
      const mine = targets.filter(t => appliesTo(r.applies, t));
      if (!mine.length) return [];
      // A date for one way of applying. Left out once the student has said they are using the other, and conditional until they say.
      const step = steps?.STEPS[r.id] ?? null, way = step?.route ? steps.ROUTES[step.route] : null, said = way ? answers[`${step.route}:${entryYear}`]?.value : '', known = ['yes', 'no'].includes(said);
      if (way) { const x = routes.get(step.route) ?? { ...way, id: step.route, said: known ? said : '', text: known ? way.said[said] : '', targets: mine.map(t => t.id), dates: [] }; x.dates.push(r.endDate ?? r.date); routes.set(step.route, x); }
      if (known && said !== step.is) return [];
      return [{
        id: r.id, uid: `${r.id}@usealtiora.com`, title: r.title, date: r.date, endDate: r.endDate ?? null, time: r.time ?? null, kind: r.kind,
        sourceType: 'official', source: { url: r.source.url, label: r.source.label }, verificationStatus: 'verified', lastChecked: r.lastVerified,
        targets: mine.map(t => ({ id: t.id, name: t.name, confirm: !!r.applies.test && !t.testsVerified, url: t.url ?? null })),
        note: r.note ?? null, done: answers[`step:${r.id}`]?.value === 'yes',
        when: way && !known ? way.when[step.is] : '', step: step?.do ? step : null,
      }];
    });
    records.push(...chosen);
    for (const d of student) {
      const t = targets.find(x => x.id === d.courseId);
      records.push({
        id: d.id, uid: `own-${d.id.replace(/[^A-Za-z0-9_-]/g, '-')}@usealtiora.com`, title: d.title, date: d.date, endDate: null, time: null, kind: isResultsDay(d.title) ? 'results' : 'own',
        sourceType: 'student', source: null, verificationStatus: 'unverified', lastChecked: null,
        targets: t ? [{ id: t.id, name: t.name, confirm: false, url: t.url ?? null }] : [], note: null, done: d.done, owner: d.owner ?? 'me',
      });
    }
    records.sort((a, b) => a.date.localeCompare(b.date) || a.sourceType.localeCompare(b.sourceType) || a.id.localeCompare(b.id));

    // A single admissions round (Early Decision) is not the course's deadline.
    const dated = new Set(usable.filter((/** @type {OfficialDate} */ r) => r.kind === 'application' && !r.round)
      .flatMap((/** @type {OfficialDate} */ r) => targets.filter(t => appliesTo(r.applies, t)).map(t => t.id)));
    return {
      entryYear, officialState, records, routes: [...routes.values()],
      upcoming: records.filter(d => lastDay(d) >= today && !d.done),
      passed: records.filter(d => lastDay(d) < today && !d.done),
      noOfficialDate: officialState === 'ok' ? targets.filter(t => !dated.has(t.id)) : [],
    };
  }

  /**
   * The official dates of a test for one entry year, whichever course it is for. For a student who says they're
   * preparing for it and hasn't saved a course yet. Dates that hold only for named courses are left out.
   * @param {{official: any, tests: string[], entryYear: number | null}} p
   */
  function testDates({ official, tests, entryYear }) {
    return official?.entryYear !== entryYear ? [] : official.records.filter((/** @type {any} */ r) => isUsable(r) && tests.includes(r.applies.test) && !r.applies.courseIds && !r.applies.universities)
      .map((/** @type {any} */ r) => ({ sourceType: 'official', kind: r.kind, title: r.title, date: r.date, endDate: r.endDate ?? null, notOxbridge: !!r.applies.exceptUniversities }));
  }

  /**
   * The published dates of the SAT or ACT sitting a student is planning for.
   * Only a sitting its maker has published counts, whatever the entry year.
   * @param {{sittings: any, plans: Array<{test: string, status: string, targetDate: string}>, today: string}} p
   * @returns {Deadline[]}
   */
  function sittingDates({ sittings, plans, today }) {
    return plans.flatMap(p => {
      const src = sittings?.SOURCES[p.test], r = src && p.targetDate && !['taken', 'considering'].includes(p.status)
        ? sittings.records.find((/** @type {any} */ x) => x.test === p.test && x.status === 'published' && x.date <= p.targetDate && p.targetDate <= (x.endDate ?? x.date)) : null;
      if (!r) return [];
      const late = r.register < today;
      const one = (/** @type {string} */ id, /** @type {string} */ kind, /** @type {string} */ title, /** @type {string} */ date, /** @type {string} */ note, /** @type {string | null} */ endDate = null) => /** @type {Deadline} */ ({ id: `${r.id}-${id}`, uid: `${r.id}-${id}@usealtiora.com`, title, date, endDate, time: null, kind, sourceType: 'official',
        source: { url: src.url, label: src.label }, verificationStatus: 'verified', lastChecked: src.lastVerified, targets: [], note, done: false });
      return [...(p.status === 'registered' ? [] : [one('reg', 'test-registration', late ? `${p.test} late registration closes` : `${p.test} registration closes`, late ? r.late : r.register, `${late ? src.late : `Late registration is open until ${nice(r.late)}, and costs extra.`} ${src.where}`)]),
        one('sit', 'test', `${p.test} test day`, r.date, src.where, r.endDate ?? null)];
    });
  }
  const nice = (/** @type {string} */ iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  /** "today", "tomorrow", "in 22 days", or "on now" inside a range. @param {Deadline} d @param {string} today */
  function when(d, today) {
    const n = daysBetween(today, d.date);
    if (n < 0) return lastDay(d) >= today ? 'on now' : 'passed';
    return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
  }

  /** @param {string} iso */
  const compact = iso => iso.replace(/-/g, '');
  /** The day after (an all-day event's end is exclusive). @param {string} iso */
  const nextDay = iso => new Date(utc(iso) + DAY).toISOString().slice(0, 10);

  /**
   * Deadlines as all-day calendar events (calendar-export.js builds the file).
   * Every title says whose date it is. The published time is in the title: a timed event would move with the
   * student's time zone. The student's own dates say so in the title.
   * @param {Deadline[]} deadlines
   */
  function calendarEvents(deadlines) {
    return deadlines.map(d => {
      const names = d.targets.map(t => t.name).join('; ');
      const own = d.sourceType === 'student';
      return {
        uid: d.uid, date: compact(d.date), end: compact(nextDay(lastDay(d))),
        summary: own ? `${d.title} (${d.owner === 'school' ? 'school date, ' : d.owner === 'university' ? 'university date, ' : ''}added by you)` : `${d.title}${d.time ? `, ${d.time}` : ''} (official date)`,
        category: own ? 'Your date' : 'Official date',
        description: [
          own ? 'You added this date in Altiora. Altiora has not checked it.' : `Official date. Last checked ${d.lastChecked}. Confirm it on the official page before relying on it.`,
          names ? `For: ${names}` : '', d.note ?? '',
          d.targets.some(t => t.confirm) ? 'Confirm on the course page that your course asks for this test.' : '',
          d.source?.url ?? '', APP_URL,
        ].filter(Boolean).join('\n'),
      };
    });
  }

  const api = { RESULTS_DAY, isResultsDay, buildDeadlines, testDates, sittingDates, calendarEvents, appliesTo, isUsable, when, daysBetween, APP_URL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraDeadlines = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
