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
 *   step      a roadmap.js step that comes later: the window it falls in,
 *             and whose it is (expected, or Altiora’s suggestion)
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
    guess: 30,                  // minutes for a step nobody has given a time
    soonDays: 14,               // a fixed date this close is shown above everything else
    // Suggested lead times, in days before the date that binds. Editable
    // suggestions: no university or school sets them.
    leads: [
      { id: 'reference', days: 28, minutes: 10, text: 'Ask for your reference' },
      { id: 'draft', days: 14, minutes: 90, text: 'Finish a full draft' },
      { id: 'review', days: 7, minutes: 30, text: 'Have your draft read, and make the changes' },
    ],
  };
  // How far each view looks. The school years come from range(): they start when the student's does.
  const VIEWS = { week: 6, month: 30, quarter: 90 };

  /**
   * @typedef {{id: string, title: string, from: string, to: string}} Block  days the student can't work
   * @typedef {{minutes?: number | null, blocks?: Block[]}} Availability
   * @typedef {any} Task   a saved plan step (state.js planItems)
   * @typedef {{id: string, kind: 'fixed' | 'task' | 'check' | 'step', owner: 'official' | 'school' | 'university' | 'me' | 'altiora', title: string,
   *   date: string | null, endDate: string | null, time: string | null, area: string, group: string, status: string, late: boolean,
   *   minutes: number, targets: Array<{id: string, name: string}>, source: {url: string, label: string} | null, lastChecked: string | null,
   *   note: string | null, dateType: 'official' | 'typical' | 'student' | 'suggested', item?: Task, deadline?: any, step?: any, soon?: boolean}} Entry
   *   step: a roadmap.js step that isn't in the saved plan. Its date and endDate are the window it falls in.
   */

  /** Is the day blocked? @param {string} iso @param {Block[]} blocks */
  const blocked = (iso, blocks) => blocks.some(b => b.from <= iso && iso <= b.to);
  /** How many days are blocked between two dates. @param {string} from @param {string} to @param {Block[]} blocks */
  const blockedDays = (from, to, blocks) => { let n = 0; for (let d = from; d <= to; d = addDays(d, 1)) if (blocked(d, blocks)) n += 1; return n; };
  /**
   * The nearest free day to one inside a week off: before it when the step leads
   * to a date, after it otherwise. The same day when nothing is free in time.
   * @param {string} iso @param {Block[]} blocks @param {string} today @param {string | null} [by]  the date it leads to
   */
  function freeDay(iso, blocks, today, by = null) {
    if (!blocked(iso, blocks)) return iso;
    if (by) {
      for (let d = addDays(iso, -1); d >= today; d = addDays(d, -1)) if (!blocked(d, blocks)) return d;
      for (let d = addDays(iso, 1); d < by; d = addDays(d, 1)) if (!blocked(d, blocks)) return d;
      return iso;
    }
    for (let i = 1; i < 400; i++) if (!blocked(addDays(iso, i), blocks)) return addDays(iso, i);
    return iso;
  }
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
    for (const t of tasks) if (t.date) { const on = freeDay(t.date, availability.blocks ?? [], today, t.anchorDate ?? null); take(t, on); placed.push({ ...t, dueDate: on }); }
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
   * A new mark or score asks for the same work under a new key. The step already in the plan answers it, so it takes
   * the new key and keeps its date: never two of the same. One the student has begun belongs to what they began it for.
   * @param {Task[]} items @param {Task[]} wanted
   */
  function renew(items, wanted) {
    const have = new Set(items.map(t => t.key)), asked = new Set(wanted.map(t => t.key)), taken = new Set();
    return items.map(it => {
      if (!isOpen(it) || it.origin !== 'altiora' || it.started || it.outcome || asked.has(it.key) || Object.keys(it.data ?? {}).length) return it;
      const w = wanted.find(t => !have.has(t.key) && !taken.has(t.key) && t.type === it.type && t.text === it.text);
      if (!w) return it;
      taken.add(w.key);
      return { ...it, key: w.key, priorityKey: w.priorityKey, priorityTitle: w.priorityTitle, params: w.params ?? {}, targetIds: w.targetIds ?? it.targetIds, requirementIds: w.requirementIds ?? it.requirementIds };
    });
  }
  /**
   * The step Home puts first moves up to the earliest day of the others beside it. A date tied to something else, or
   * one the student chose, stays.
   * @param {Task[][]} lists @param {string[]} first @param {Block[]} blocks @param {string} today @param {Task[]} moved
   */
  function lead(lists, first, blocks, today, moved) {
    const at = (/** @type {string} */ k) => lists.flat().find(t => t.key === k), one = at(first[0]);
    if (!one || !isFree({ ...one, origin: one.origin ?? 'altiora' }) || one.anchorId || moved.some(m => m.id && m.id === one.id)) return;
    const day = first.slice(1).map(at).filter(t => t && isOpen(t) && t.dueDate >= today).map(t => /** @type {Task} */ (t).dueDate).sort()[0];
    if (!day || day >= one.dueDate || blocked(day, blocks)) return;
    for (const l of lists) { const i = l.indexOf(one); if (i >= 0) l[i] = { ...one, dueDate: day }; }
  }

  /**
   * Bring saved tasks in line with what is wanted now. Adds new tasks with a
   * date, and removes suggestions that no longer apply. Everything the student
   * touched stays. Returns the change in words the page can show, and undo.
   * `valid`: keys that still make sense though they aren't wanted right now.
   * `known`: every step Altiora can date, wanted now or not, so a saved one still follows its date.
   * `first`: the steps Home shows now, in order. The one to do first is never dated after the others.
   * @param {{items: Task[], wanted: Task[], availability?: Availability, today: string, valid?: Set<string>, known?: Task[], first?: string[]}} p
   */
  function reconcile({ items: saved, wanted, availability = {}, today, valid = new Set(), known = [], first = [] }) {
    const items = renew(saved, wanted);
    const want = new Map(wanted.map(t => [t.key, t])), dates = new Map(known.map(t => [t.key, t])), blocks = availability.blocks ?? [];
    /** @type {Task[]} */ const kept = [], removed = [], moved = [];
    for (const it of items) {
      const w = want.get(it.key);
      if (!w && isFree(it) && !valid.has(it.key)) { removed.push(it); continue; }
      // A step tied to a deadline follows that deadline when it changes.
      const at = w ?? dates.get(it.key);
      if (at?.date && isFree(it) && at.anchorDate !== it.anchorDate) {
        // Already on a day that suits the new date: it stays there.
        const suits = at.until && it.dueDate >= at.date && it.dueDate <= at.until && !blocked(it.dueDate, blocks);
        const to = { dueDate: suits ? it.dueDate : freeDay(at.date, blocks, today, at.anchorDate), anchorId: at.anchorId ?? null, anchorDate: at.anchorDate, params: at.params ?? it.params };
        if (to.dueDate !== it.dueDate) moved.push({ ...it, from: it.dueDate, ...to, reason: 'date' });
        kept.push({ ...it, ...to });
        continue;
      }
      // The student took the date away: the step stays, free of it, and never in the past.
      if (at && !at.date && isFree(it) && it.anchorId?.startsWith('sit:')) {
        const to = { dueDate: it.dueDate < today ? addDays(today, 7) : it.dueDate, anchorId: null, anchorDate: null };
        if (to.dueDate !== it.dueDate) moved.push({ ...it, from: it.dueDate, ...to, reason: 'date' });
        kept.push({ ...it, ...to });
        continue;
      }
      kept.push(it);
    }
    // Weeks off added since: free steps inside them move out, and what follows them moves too.
    // Dates other people set, and steps the student placed, stay where they are.
    const movedNow = (/** @type {Task} */ t) => moved.some(m => m.id === t.id);
    const move = (/** @type {Task} */ t, /** @type {string} */ on, /** @type {string} */ reason) => {
      if (on === t.dueDate) return;
      moved.push({ ...t, from: t.dueDate, dueDate: on, reason });
      kept[kept.findIndex(k => k.id === t.id)] = { ...t, dueDate: on };
    };
    // Placed again inside the student's weekly time, so a holiday doesn't pile everything onto the first day back.
    const again = (/** @type {Task[]} */ list, /** @type {string} */ reason) => {
      const others = kept.filter(k => !list.some(t => t.id === k.id));
      const tasks = [...list].sort((x, y) => x.dueDate.localeCompare(y.dueDate)).map(t => ({ ...t, after: kept.some(k => k.key === want.get(t.key)?.after && (k.done || isOpen(k))) ? want.get(t.key)?.after : undefined, week: Math.floor(daysBetween(today, t.dueDate) / 7) }));
      for (const p of schedule({ tasks, items: others, availability, today }).placed) move(/** @type {Task} */ (list.find(t => t.id === p.id)), p.dueDate, reason);
    };
    const off = kept.filter(t => isFree(t) && t.dueDate >= today && blocked(t.dueDate, blocks) && !movedNow(t));
    for (const t of off) if (t.anchorId) move(t, freeDay(t.dueDate, blocks, today, t.anchorDate || null), 'off');
    if (off.some(t => !t.anchorId)) again(off.filter(t => !t.anchorId), 'off');
    for (let n = 0; n < 4; n++) {
      const behind = kept.filter(t => { const b = kept.find(k => k.key === want.get(t.key)?.after); return !!b && isOpen(b) && movedNow(b) && isFree(t) && !t.anchorId && !movedNow(t) && t.dueDate <= b.dueDate; });
      if (!behind.length) break;
      again(behind, 'after');
    }
    const have = new Set(items.map(t => t.key));
    const { placed, waiting } = schedule({ tasks: wanted.filter(t => !have.has(t.key)), items: kept, availability, today });
    lead([kept, placed], first, blocks, today, moved);
    return { items: [...kept, ...placed.map(({ date: _d, after: _a, week: _w, until: _u, ...t }) => ({ ...t, addedOn: today }))], added: placed, removed, moved, waiting,
      changed: placed.length + removed.length + moved.length > 0 };
  }

  /* ─── The one list ─── */
  const CHECK = { before: 42, after: 30 };   // days around last year's date, moved to this entry year, when it can't wait to be confirmed
  const KIND_GROUP = /** @type {Record<string, string>} */ ({ 'application': 'applications', 'test-registration': 'tests', 'test': 'tests', 'interview': 'applications', 'own': 'applications' });
  const AREA_GROUP = /** @type {Record<string, string>} */ ({ academics: 'academics', tests: 'tests', projects: 'projects', exploration: 'projects', universities: 'applications', applications: 'applications' });

  /**
   * @param {object} p
   * @param {any} p.deadlines    deadlines.js buildDeadlines(): records and state
   * @param {any} [p.earlier]    { entryYear, records }: official dates of an earlier entry year that apply to the same courses
   * @param {Task[]} p.items
   * @param {number | null} [p.entryYear]
   * @param {any[]} [p.steps]    roadmap.js build(): what comes later, with the window each step falls in
   * @param {string} p.today
   */
  function build({ deadlines, earlier = null, items, entryYear = null, steps = [], today }) {
    /** @type {Entry[]} */ const entries = [];
    for (const d of deadlines?.records ?? []) {
      const owner = d.sourceType === 'official' ? 'official' : (d.owner ?? 'me');
      entries.push({
        id: d.id, kind: 'fixed', owner, title: d.title, date: d.date, endDate: d.endDate ?? null, time: d.time ?? null,
        area: 'applications', group: KIND_GROUP[d.kind] ?? 'applications',
        // A results day that has gone isn't a date anyone missed.
        status: d.done || (d.kind === 'results' && d.date < today) ? 'done' : (d.endDate ?? d.date) < today ? 'passed' : 'open', late: false, minutes: 0,
        targets: d.targets, source: d.source, lastChecked: d.lastChecked, note: d.note, deadline: d, dateType: d.sourceType === 'official' ? 'official' : 'student',
      });
    }
    // Last year's dates: facts about that year, so a question about this one.
    // One row per application route or test, however many dates it had.
    const asked = new Set(), whatOf = (/** @type {any} */ d) => d.kind === 'application' || !/^[A-Z]{3,}/.test(d.title) ? d.title : `${d.title.split(/[ :]/)[0]} dates`;
    // The same day in the student's own entry year. It is a reason to look now, never a date to plan on.
    const away = (/** @type {any} */ d) => (entryYear == null ? 1e4 : daysBetween(today, `${Number(d.date.slice(0, 4)) + entryYear - earlier.entryYear}${d.date.slice(4)}`)), near = (/** @type {any} */ d) => away(d) <= CHECK.before && away(d) >= -CHECK.after;
    for (const d of earlier?.records ?? []) {
      const what = whatOf(d);
      if (asked.has(what)) continue;
      asked.add(what);
      // The row quotes the date that makes it urgent: the next one, or the one just gone.
      const close = earlier.records.filter((/** @type {any} */ x) => whatOf(x) === what && near(x)), q = close.find((/** @type {any} */ x) => away(x) >= 0) ?? close[close.length - 1] ?? d;
      entries.push({
        id: `check:${d.id}`, kind: 'check', owner: 'official', title: `${what}: not confirmed for ${entryYear ?? 'your'} entry`, date: null, endDate: null, time: null,
        area: 'applications', group: KIND_GROUP[d.kind] ?? 'applications', status: 'open', late: false, minutes: 0,
        targets: d.targets, source: q.source, lastChecked: q.lastChecked, note: null, deadline: { ...d, date: q.date, time: q.time, forEntryYear: earlier.entryYear }, dateType: 'typical', soon: close.length > 0,
      });
    }
    for (const t of items) {
      if (['dismissed', 'paused', 'missed'].includes(t.status)) continue;
      entries.push({
        id: t.id, kind: 'task', owner: 'altiora', title: t.text, date: t.dueDate, endDate: null, time: null,
        area: t.area ?? 'applications', group: AREA_GROUP[t.area] ?? 'academics',
        status: t.done ? 'done' : 'open', late: !t.done && t.dueDate < today && !t.outcome, minutes: t.minutes || RULES.guess,
        targets: [], source: null, lastChecked: null, note: null, item: t, dateType: t.pinned || t.origin === 'student' ? 'student' : 'suggested',
      });
    }
    // A date the student or a university set is already in the list, so only windows and suggestions are added.
    for (const s of steps) {
      if (s.id === 'results' && (deadlines?.records ?? []).some((/** @type {any} */ d) => d.kind === 'results' && d.date === s.from)) continue;
      if (s.sure === 'official' || s.id.startsWith('date:') || (s.sure === 'student' && !s.major)) continue;
      entries.push({ id: `step:${s.id}`, kind: 'step', owner: s.sure === 'student' ? 'me' : 'altiora', title: s.title, date: s.from, endDate: s.to, time: null, area: s.area, group: AREA_GROUP[s.area] ?? 'applications',
        status: 'open', late: false, minutes: s.minutes, targets: [], source: null, lastChecked: null, note: s.note || null, dateType: s.sure, step: s });
    }
    // What has begun counts from today, and starting university is always last. Steps keep the order roadmap.js worked out.
    const order = new Map(steps.map((x, i) => [`step:${x.id}`, i])), begin = (/** @type {Entry} */ e) => (!e.date ? '9999' : e.step ? e.step.place : e.date);
    const rank = (/** @type {Entry} */ e) => (e.id === 'step:start' ? 3 : e.kind === 'fixed' ? 0 : e.kind === 'step' ? 2 : 1);
    entries.sort((a, b) => Number(a.id === 'step:start') - Number(b.id === 'step:start') || begin(a).localeCompare(begin(b)) || rank(a) - rank(b) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0) || a.id.localeCompare(b.id));
    return entries;
  }

  /**
   * The days a view covers. The school years start in the student's own month.
   * @param {'week' | 'month' | 'quarter' | 'year' | 'next' | 'all'} view @param {string} today @param {number} [startMonth]
   */
  function range(view, today, startMonth = 9) {
    if (view === 'all') return { from: today, to: '9999-12-31' };
    if (view === 'year' || view === 'next') {
      const y = Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) >= startMonth ? 1 : 0);
      const starts = (/** @type {number} */ n) => new Date(Date.UTC(n, startMonth - 1, 1)).toISOString().slice(0, 10);
      return view === 'year' ? { from: today, to: addDays(starts(y), -1) } : { from: starts(y), to: addDays(starts(y + 1), -1) };
    }
    return { from: today, to: addDays(today, VIEWS[view]) };
  }

  /**
   * One view of the one list: the entries that fall in its days. Late tasks show
   * in every view but next year's.
   *   dated   dates and planned tasks
   *   steps   windows listed in these days (roadmap.js `place`), so each is in one school year only
   * @param {Entry[]} entries @param {'week' | 'month' | 'quarter' | 'year' | 'next' | 'all'} view @param {string} today @param {string} [group] @param {number} [startMonth]
   */
  function view(entries, view, today, group = 'all', startMonth = 9) {
    const list = entries.filter(e => group === 'all' || e.group === group), { from, to } = range(view, today, startMonth);
    const open = list.filter(e => e.status === 'open'), point = open.filter(e => e.date && e.kind !== 'step' && !e.late);
    return {
      from, to,
      late: view === 'next' ? [] : open.filter(e => e.late),
      dated: point.filter(e => /** @type {string} */ (e.endDate ?? e.date) >= from && /** @type {string} */ (e.date) <= to),
      steps: open.filter(e => e.kind === 'step' && e.step.place >= from && e.step.place <= to),
      later: open.filter(e => e.date && (e.step?.place ?? e.date) > to).length,
      checks: open.filter(e => !e.date),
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
      summary: `Suggested: ${e.title}`, category: 'Altiora suggestion', description: `A preparation step from your Altiora plan${e.minutes ? `, about ${e.minutes} minutes` : ''}. Not a deadline: move it if you need to.\nhttps://usealtiora.com/app.html`,
      url: 'https://usealtiora.com/app.html',
    }));
  }

  /** "40 minutes", "2 hours" or "1 h 30 min" @param {number} m */
  const hours = m => (m < 60 ? `${m} minutes` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} hour${m === 60 ? '' : 's'}`);

  const api = { hours, RULES, VIEWS, addDays, daysBetween, capacity, blocked, blockedDays, freeDay, isOpen, isFree, workBack, schedule, load, reconcile, build, range, view, urgent, localTime, taskEvents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraTimeline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
