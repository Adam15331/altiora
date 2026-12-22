// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — timeline.js: the one list of dates and tasks.
 *
 * Home, My plan, the calendar file and the check-in all read build().
 * Three kinds of record are never mixed up:
 *   fixed     a date someone else sets: official (deadlines.js, checked on
 *             its page), or a school, university or personal date the
 *             student typed in. Never moved by Altiora.
 *   task      something to do, with a suggested date the student can move
 *   check     a question with no date yet, such as next year's deadline.
 *             Shown without a date or a countdown.
 *
 * Rules:
 *   - A date from another entry year is a `check`, never a deadline.
 *   - Work is planned back from the EARLIEST fixed date that applies (a
 *     school deadline before the university's). Both dates stay visible.
 *   - A task's minutes count once, however many courses it serves.
 *   - Nothing pinned, edited, started or finished is moved or removed here.
 *   - An overdue task keeps its date and is marked late. It never rolls on.
 *
 * Pure and deterministic: today is passed in. No DOM, network or clock.
 * Browser: classic script, exposes `AltioraTimeline`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const DAY = 86400000;
  /** @param {string} iso */
  const utc = iso => Date.parse(`${iso}T00:00:00Z`);
  /** @param {string} iso @param {number} n */
  const addDays = (iso, n) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
  /** @param {string} from @param {string} to */
  const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);

  const RULES = {
    defaultMinutes: 120,        // a week, until the student says otherwise
    weeks: 13,                  // how far ahead new tasks are placed
    soonDays: 14,               // a fixed date this close is shown above everything else
    // Suggested lead times, in days before the date that binds. Editable
    // suggestions: no university or school sets them.
    leads: [
      { id: 'reference', days: 28, minutes: 10, text: 'Ask for your reference' },
      { id: 'draft', days: 14, minutes: 90, text: 'Finish a full draft' },
      { id: 'review', days: 7, minutes: 30, text: 'Have your draft read, and make the changes' },
    ],
  };
  const VIEWS = { week: 6, month: 30, quarter: 90, all: Infinity };

  /**
   * @typedef {{id: string, title: string, from: string, to: string}} Block  days the student can't work
   * @typedef {{minutes?: number | null, blocks?: Block[]}} Availability
   * @typedef {any} Task   a saved plan step (state.js planItems)
   * @typedef {{id: string, kind: 'fixed' | 'task' | 'check', owner: 'official' | 'school' | 'university' | 'me' | 'altiora', title: string,
   *   date: string | null, endDate: string | null, time: string | null, area: string, group: string, status: string, late: boolean,
   *   minutes: number, targets: Array<{id: string, name: string}>, source: {url: string, label: string} | null, lastChecked: string | null,
   *   note: string | null, item?: Task, deadline?: any}} Entry
   */

  /** Is the day blocked? @param {string} iso @param {Block[]} blocks */
  const blocked = (iso, blocks) => blocks.some(b => b.from <= iso && iso <= b.to);
  /** Minutes free in the 7 days from `start`: blocked days take their share. @param {string} start @param {Availability} a */
  function capacity(start, a) {
    const minutes = a.minutes ?? RULES.defaultMinutes;
    let free = 0;
    for (let i = 0; i < 7; i++) if (!blocked(addDays(start, i), a.blocks ?? [])) free += 1;
    return Math.round((minutes * free) / 7);
  }
  /** @param {Task} t */
  const isOpen = t => !t.done && (t.status ?? 'open') === 'open';
  /** May Altiora move or remove it? @param {Task} t */
  const isFree = t => isOpen(t) && t.origin === 'altiora' && !t.pinned && !t.edited && !t.started;

  /* ─── Working back from a date ─── */
  /**
   * Suggested dates for the steps before a deadline. The earlier of the school
   * and the external date binds. A step whose date has gone is `missed`; the
   * missed ones are offered again, in order, between today and the next step
   * still ahead. With no time left they share the last days. No fixed date moves.
   * @param {{school?: string | null, external?: string | null, today: string, leads?: Array<{id: string, days: number, minutes: number, text: string}>}} p
   */
  function workBack({ school = null, external = null, today, leads = RULES.leads }) {
    const binding = [school, external].filter(Boolean).sort()[0] ?? null;
    if (!binding) return { binding: null, steps: [], missed: [], compressed: false, feasible: true, passed: false };
    const passed = binding < today;
    const steps = [...leads].sort((a, b) => b.days - a.days).map(l => {
      const ideal = addDays(/** @type {string} */ (binding), -l.days);
      return { ...l, ideal, missed: ideal < today, date: ideal };
    });
    const missed = steps.filter(s => s.missed);
    if (missed.length && !passed) {
      const next = steps.find(s => !s.missed)?.ideal ?? addDays(/** @type {string} */ (binding), -1);
      const room = Math.max(0, daysBetween(today, next));
      missed.forEach((s, i) => { s.date = addDays(today, Math.min(room, Math.floor((room * i) / missed.length))); });
    }
    const span = Math.max(1, daysBetween(today, binding));
    return { binding, steps, missed: missed.map(s => s.id), compressed: missed.length > 0 && !passed, feasible: !passed && span >= steps.length, passed };
  }

  /* ─── Placing tasks in weeks ─── */
  /**
   * Give each new task a date, in the order given, inside the student's weekly
   * time. A task with `date` keeps it. `after` names a task key it must follow,
   * `week` the earliest week to use. What doesn't fit is returned in `waiting`.
   * @param {{tasks: Task[], items?: Task[], availability?: Availability, today: string}} p
   */
  function schedule({ tasks, items = [], availability = {}, today }) {
    const weekOf = (/** @type {string} */ iso) => Math.max(0, Math.floor(daysBetween(today, iso) / 7));
    /** @type {number[]} */ const used = Array(RULES.weeks).fill(0);
    /** @type {number[]} */ const count = Array(RULES.weeks).fill(0);
    /** @type {Map<string, string>} */ const placedOn = new Map();
    const take = (/** @type {Task} */ t, /** @type {string} */ date) => {
      const w = weekOf(date);
      placedOn.set(t.key, date);
      if (w < RULES.weeks) { used[w] += t.minutes ?? 0; count[w] += 1; }
    };
    for (const t of items) if (isOpen(t) && t.dueDate) take(t, t.dueDate); else if (t.done) placedOn.set(t.key, t.doneOn ?? t.dueDate);
    /** @type {Task[]} */ const placed = [], waiting = [];
    // Steps tied to a date go in first, so the rest is planned around them.
    for (const t of tasks) if (t.date) { take(t, t.date); placed.push({ ...t, dueDate: t.date }); }
    for (const t of tasks) {
      if (t.date) continue;
      const follows = t.after ? placedOn.get(t.after) : null;
      if (t.after && !follows) { waiting.push({ ...t, reason: 'order' }); continue; }
      let w = Math.max(t.week ?? 0, follows ? weekOf(follows) + (follows < today ? 0 : 1) : 0);
      const start = (/** @type {number} */ i) => addDays(today, i * 7);
      const fits = (/** @type {number} */ i) => {
        const cap = capacity(start(i), availability);
        return used[i] + t.minutes <= cap || (count[i] === 0 && cap > 0 && t.minutes > capacityFull(availability));
      };
      while (w < RULES.weeks && !fits(w)) w += 1;
      if (w >= RULES.weeks) { waiting.push({ ...t, reason: 'time' }); continue; }
      let day = addDays(start(w), Math.min(6, 2 + 2 * count[w]));
      for (let i = 0; i < 7 && blocked(day, availability.blocks ?? []); i++) day = addDays(start(w), (daysBetween(start(w), day) + 1) % 7);
      take(t, day);
      placed.push({ ...t, dueDate: day });
    }
    return { placed, waiting };
  }
  /** @param {Availability} a */
  const capacityFull = a => a.minutes ?? RULES.defaultMinutes;

  /**
   * Planned against available minutes for the next 7 days, and what could wait
   * when it doesn't fit: the latest free tasks first, never one tied to a date.
   * @param {{items: Task[], availability?: Availability, today: string}} p
   */
  function load({ items, availability = {}, today }) {
    const end = addDays(today, VIEWS.week);
    const week = items.filter(t => isOpen(t) && t.dueDate >= today && t.dueDate <= end).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const planned = week.reduce((s, t) => s + (t.minutes ?? 0), 0);
    const available = capacity(today, availability);
    /** @type {Task[]} */ const defer = [];
    let over = planned - available;
    for (const t of [...week].reverse()) {
      if (over <= 0) break;
      if (t.anchorId || t.pinned || week.length - defer.length <= 1) continue;
      defer.push(t);
      over -= t.minutes ?? 0;
    }
    return { planned, available, assumed: availability.minutes == null, over: Math.max(0, planned - available), defer, stillOver: Math.max(0, over) };
  }

  /* ─── Keeping the plan up to date ─── */
  /**
   * Bring saved tasks in line with what is wanted now. Adds new tasks with a
   * date, and removes suggestions that no longer apply. Everything the student
   * touched stays. Returns the change in words the page can show, and undo.
   * @param {{items: Task[], wanted: Task[], availability?: Availability, today: string}} p
   */
  function reconcile({ items, wanted, availability = {}, today }) {
    const want = new Map(wanted.map(t => [t.key, t]));
    /** @type {Task[]} */ const kept = [], removed = [], moved = [];
    for (const it of items) {
      const w = want.get(it.key);
      if (!w && isFree(it)) { removed.push(it); continue; }
      // A step tied to a deadline follows that deadline when it changes.
      if (w?.date && isFree(it) && w.anchorDate !== it.anchorDate) {
        const to = { dueDate: w.date, anchorId: w.anchorId ?? null, anchorDate: w.anchorDate, params: w.params ?? it.params };
        moved.push({ ...it, from: it.dueDate, ...to });
        kept.push({ ...it, ...to });
        continue;
      }
      kept.push(it);
    }
    const have = new Set(items.map(t => t.key));
    const { placed, waiting } = schedule({ tasks: wanted.filter(t => !have.has(t.key)), items: kept, availability, today });
    return { items: [...kept, ...placed.map(({ date: _d, after: _a, week: _w, ...t }) => ({ ...t, addedOn: today }))], added: placed, removed, moved, waiting,
      changed: placed.length + removed.length + moved.length > 0 };
  }

  /* ─── The one list ─── */
  const KIND_GROUP = /** @type {Record<string, string>} */ ({ 'application': 'applications', 'test-registration': 'tests', 'test': 'tests', 'interview': 'applications', 'own': 'applications' });
  const AREA_GROUP = /** @type {Record<string, string>} */ ({ academics: 'academics', tests: 'tests', projects: 'projects', exploration: 'projects', universities: 'applications', applications: 'applications' });

  /**
   * @param {object} p
   * @param {any} p.deadlines    deadlines.js buildDeadlines(): records and state
   * @param {any} [p.earlier]    { entryYear, records }: official dates of an earlier entry year that apply to the same courses
   * @param {Task[]} p.items
   * @param {number | null} [p.entryYear]
   * @param {Array<{id: string, title: string, note: string, group?: string}>} [p.stages]  what comes after, with no dates
   * @param {string} p.today
   */
  function build({ deadlines, earlier = null, items, entryYear = null, stages = [], today }) {
    /** @type {Entry[]} */ const entries = [];
    for (const d of deadlines?.records ?? []) {
      const owner = d.sourceType === 'official' ? 'official' : (d.owner ?? 'me');
      entries.push({
        id: d.id, kind: 'fixed', owner, title: d.title, date: d.date, endDate: d.endDate ?? null, time: d.time ?? null,
        area: 'applications', group: KIND_GROUP[d.kind] ?? 'applications',
        status: d.done ? 'done' : (d.endDate ?? d.date) < today ? 'passed' : 'open', late: false, minutes: 0,
        targets: d.targets, source: d.source, lastChecked: d.lastChecked, note: d.note, deadline: d,
      });
    }
    // Last year's dates: facts about that year, so a question about this one.
    // One row per application route or test, however many dates it had.
    const asked = new Set();
    for (const d of earlier?.records ?? []) {
      const what = d.kind === 'application' || !/^[A-Z]{3,}/.test(d.title) ? d.title : `${d.title.split(/[ :]/)[0]} dates`;
      if (asked.has(what)) continue;
      asked.add(what);
      entries.push({
        id: `check:${d.id}`, kind: 'check', owner: 'official', title: `${what}: not confirmed for ${entryYear ?? 'your'} entry`, date: null, endDate: null, time: null,
        area: 'applications', group: KIND_GROUP[d.kind] ?? 'applications', status: 'open', late: false, minutes: 0,
        targets: d.targets, source: d.source, lastChecked: d.lastChecked, note: null, deadline: { ...d, forEntryYear: earlier.entryYear },
      });
    }
    for (const t of items) {
      if (['dismissed', 'paused'].includes(t.status)) continue;
      entries.push({
        id: t.id, kind: 'task', owner: 'altiora', title: t.text, date: t.dueDate, endDate: null, time: null,
        area: t.area ?? 'applications', group: AREA_GROUP[t.area] ?? 'academics',
        status: t.done ? 'done' : 'open', late: !t.done && t.dueDate < today, minutes: t.minutes ?? 0,
        targets: [], source: null, lastChecked: null, note: null, item: t,
      });
    }
    for (const s of stages) {
      entries.push({ id: `stage:${s.id}`, kind: 'check', owner: 'altiora', title: s.title, date: null, endDate: null, time: null, area: 'applications', group: s.group ?? 'applications',
        status: 'open', late: false, minutes: 0, targets: [], source: null, lastChecked: null, note: s.note });
    }
    entries.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.kind === 'fixed' ? 0 : 1) - (b.kind === 'fixed' ? 0 : 1) || a.id.localeCompare(b.id));
    return entries;
  }

  /**
   * One view of the list. Late tasks show in every view; undated checks only
   * in the two longer ones and in `checks`.
   * @param {Entry[]} entries @param {'week' | 'month' | 'quarter' | 'all'} view @param {string} today @param {string} [group]
   */
  function view(entries, view, today, group = 'all') {
    const list = entries.filter(e => group === 'all' || e.group === group);
    const span = VIEWS[view];
    const end = span === Infinity ? '9999-12-31' : addDays(today, span);
    const open = list.filter(e => e.status === 'open');
    return {
      late: open.filter(e => e.late),
      dated: open.filter(e => e.date && !e.late && (e.endDate ?? e.date) >= today && e.date <= end),
      later: open.filter(e => e.date && e.date > end).length,
      checks: open.filter(e => !e.date && !e.id.startsWith('stage:')),
      stages: view === 'all' ? open.filter(e => e.id.startsWith('stage:')) : [],
      passed: list.filter(e => e.status === 'passed'),
      done: list.filter(e => e.status === 'done'),
    };
  }

  /** Fixed dates close enough to come before everything else. @param {Entry[]} entries @param {string} today */
  const urgent = (entries, today) => entries.filter(e => e.kind === 'fixed' && e.status === 'open' && e.date && (e.endDate ?? e.date) >= today && daysBetween(today, e.date) <= RULES.soonDays);

  /**
   * A published UK time in the student's own time zone, or '' when it's the
   * same or not stated as UK time. The published time is always shown too.
   * @param {string} date @param {string | null} time  "18:00 UK time" @param {string} zone
   */
  function localTime(date, time, zone) {
    const m = /^(\d{2}):(\d{2}) UK time$/.exec(time ?? '');
    if (!m || !zone) return '';
    try {
      const part = (/** @type {number} */ t, /** @type {string} */ tz) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(p => [p.type, p.value]));
      const wall = Date.parse(`${date}T${m[1]}:${m[2]}:00Z`);
      const uk = part(wall, 'Europe/London');
      const at = wall - (Date.parse(`${uk.year}-${uk.month}-${uk.day}T${uk.hour}:${uk.minute}:00Z`) - wall);
      const me = part(at, zone), day = `${me.year}-${me.month}-${me.day}`;
      if (`${me.hour}:${me.minute}` === `${m[1]}:${m[2]}` && day === date) return '';
      return `${me.hour}:${me.minute} your time${day === date ? '' : day > date ? ', the next day' : ', the day before'}`;
    } catch { return ''; }
  }

  /* ─── After applying: order only, never a date ─── */
  /**
   * The rest of the route to enrolment, for the countries saved.
   * @param {{countries: string[], years: number | null, tests: string[], choosing: boolean}} p
   */
  function stages({ countries, years, tests, choosing }) {
    const out = [];
    if (choosing) out.push({ id: 'subjects', title: 'Settle your subjects', note: 'Your school sets when you choose.', group: 'academics' });
    if (years == null || years >= 1) out.push({ id: 'predicted', title: 'Predicted grades agreed', note: 'Your school decides when, and what evidence counts.', group: 'academics' });
    if (tests.length) out.push({ id: 'tests', title: `Admissions test: register, book, sit, get results (${tests.join(', ')})`, note: 'Four separate dates. Some tests also need scores sent.', group: 'tests' });
    out.push({ id: 'reference', title: 'Reference written', note: 'Ask early: your school may set its own date.' });
    if (countries.includes('UK')) out.push({ id: 'ucas', title: 'UCAS application sent', note: 'One application covers up to five courses.' });
    for (const c of countries.filter(x => x !== 'UK')) out.push({ id: `apply-${c.toLowerCase().replace(/[^a-z]+/g, '-')}`, title: `${c} applications sent`, note: 'Each university or portal has its own form and date.' });
    out.push({ id: 'interviews', title: 'Interviews, where a course holds them', note: 'Dates come with an invitation.' });
    out.push({ id: 'offers', title: 'Offers, and your replies', note: 'Reply dates depend on when offers arrive.' });
    out.push({ id: 'results', title: 'Final results', note: 'Set by your exam board.', group: 'academics' });
    out.push({ id: 'enrol', title: 'Enrolment', note: 'Housing, finance and visas, if you need them.' });
    return out;
  }

  /* ─── Calendar ─── */
  /**
   * Chosen entries as all-day events for calendar-export.js. Preparation steps
   * say "Suggested" and keep their own UID. Undated checks are never exported.
   * @param {Entry[]} entries
   */
  function taskEvents(entries) {
    const compact = (/** @type {string} */ iso) => iso.replace(/-/g, '');
    return entries.filter(e => e.kind === 'task' && e.date && e.status === 'open').map(e => ({
      uid: `task-${e.id.replace(/[^A-Za-z0-9_-]/g, '-')}@usealtiora.com`, date: compact(/** @type {string} */ (e.date)), end: compact(addDays(/** @type {string} */ (e.date), 1)),
      summary: `Suggested: ${e.title}`, description: `A preparation step from your Altiora plan${e.minutes ? `, about ${e.minutes} minutes` : ''}. Not a deadline: move it if you need to.\nhttps://usealtiora.com/app.html`,
      url: 'https://usealtiora.com/app.html',
    }));
  }

  const api = { RULES, VIEWS, addDays, daysBetween, capacity, isOpen, isFree, workBack, schedule, load, reconcile, build, view, urgent, stages, localTime, taskEvents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraTimeline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
