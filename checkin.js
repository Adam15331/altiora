// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — checkin.js: the weekly review.
 *
 * propose() sets the saved plan against what is useful now and the time the
 * student has, and returns a revision in four groups: kept, added, moved,
 * paused. Nothing is applied here: main.js shows it, and the student decides.
 *
 *   - Finished steps, and anything pinned, edited, started or written in,
 *     are never moved or paused. Steps tied to a deadline keep their date.
 *   - A step that no longer fits this week moves later. It is not deleted.
 *   - After three weeks away, or with four or more late steps, it's a
 *     restart: at most two steps this week, a few after that, the rest
 *     paused. No backlog.
 *   - A suggestion nothing needs any more is paused, with the reason.
 *
 * Pure and deterministic. Browser: `AltioraCheckIn`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  /** @type {typeof import('./timeline.js')} */
  const Time = node ? require('./timeline.js') : root.AltioraTimeline;
  const RULES = { everyDays: 7, restartDays: 21, restartLate: 4, restartNow: 2, restartKeep: 5 };

  /** Is a check-in due? @param {{lastOn: string, nextOn: string, startedOn: string, today: string}} p  startedOn: when the plan began */
  function due({ lastOn, nextOn, startedOn, today }) {
    const next = nextOn || (lastOn || startedOn ? Time.addDays(lastOn || startedOn, RULES.everyDays) : '');
    return { due: !!next && next <= today, next, away: lastOn || startedOn ? Time.daysBetween(lastOn || startedOn, today) : 0 };
  }

  /**
   * @param {{items: any[], wanted: any[], today: string, minutes: number | null, blocks?: any[], away?: number}} p
   *   minutes: this week's time (null: not said) · away: days since the last review
   */
  function propose({ items, wanted, today, minutes, blocks = [], away = 0 }) {
    const availability = { minutes, blocks };
    const wantedKeys = new Map(wanted.map((t, i) => [t.key, i]));
    const late = items.filter(t => Time.isOpen(t) && t.dueDate < today);
    const restart = late.length > 0 && (away >= RULES.restartDays || late.length >= RULES.restartLate);
    const written = (/** @type {any} */ t) => Object.keys(t.data ?? {}).length > 0;
    const movable = (/** @type {any} */ t) => Time.isOpen(t) && !t.pinned && !t.anchorId && !(t.edited || t.started || written(t)) && t.origin !== 'student';
    /** @type {any[]} */ const kept = [], moved = [], paused = [], added = [], next = [];
    for (const t of items) if (!movable(t)) { next.push(t); if (Time.isOpen(t)) kept.push({ ...t, reason: t.anchorId ? 'Tied to a deadline.' : t.dueDate < today ? 'Yours, so it stays. It’s late.' : 'Yours, so it stays.' }); }

    // Suggestions, in order of usefulness now: saved ones and new ones together.
    const rank = (/** @type {any} */ t) => wantedKeys.get(t.key) ?? 999;
    const saved = items.filter(movable);
    for (const t of saved.filter(t => rank(t) === 999)) {
      paused.push({ ...t, reason: t.origin === 'earlier' ? 'From your earlier plan. The new steps replace it.' : 'Nothing you’re aiming for needs it right now.' });
      next.push({ ...t, status: 'paused' });
    }
    const have = new Set(items.map(t => t.key));
    const queue = [...saved.filter(t => rank(t) !== 999), ...wanted.filter(t => !have.has(t.key))].sort((a, b) => rank(a) - rank(b));
    const defs = new Map(wanted.map(t => [t.key, t]));
    let placedNow = 0, placedAll = 0;
    for (const t of queue) {
      const isNew = !have.has(t.key), d = defs.get(t.key);
      if (restart && placedAll >= RULES.restartKeep && !d.date) {
        if (!isNew) { paused.push({ ...t, reason: 'Waiting, so your restart stays small.' }); next.push({ ...t, status: 'paused' }); }
        continue;
      }
      const prev = d.after ? next.find(x => x.key === d.after) : null;
      const okAfter = !prev || prev.done || prev.dueDate < t.dueDate;
      const ahead = !isNew && t.dueDate >= today, off = ahead && Time.blocked(t.dueDate, blocks);
      const week = ahead ? Math.floor(Time.daysBetween(today, t.dueDate) / 7) : 0;
      const tooMany = restart && week === 0 && placedNow >= RULES.restartNow;
      if (ahead && !off && okAfter && !tooMany && room(next, week, t.minutes)) { next.push(t); kept.push({ ...t, reason: '' }); }
      else {
        const minWeek = Math.max(week, restart && placedNow >= RULES.restartNow ? 1 : 0, isNew ? (d.week ?? 0) : 0);
        const r = Time.schedule({ tasks: [{ ...t, date: d.date, after: d.after, week: minWeek }], items: next.filter(x => x.status !== 'paused'), availability, today });
        const p = r.placed[0];
        if (!p) {
          if (!isNew) { paused.push({ ...t, reason: r.waiting[0]?.reason === 'order' ? 'Waits for the step before it.' : 'Doesn’t fit in the time you have.' }); next.push({ ...t, status: 'paused' }); }
          continue;
        }
        const clean = saveable(p);
        next.push(isNew ? { ...clean, addedOn: today } : clean);
        if (isNew) added.push(clean);
        else if (p.dueDate === t.dueDate) kept.push({ ...t, reason: '' });
        else moved.push({ ...clean, from: t.dueDate, reason: t.dueDate < today ? 'It was late, so it has a new date.' : off ? 'It was in a week you can’t work.' : okAfter ? 'There isn’t room for it that week.' : 'The step before it moved.' });
      }
      placedAll += 1;
      if (Math.floor(Time.daysBetween(today, next[next.length - 1].dueDate) / 7) === 0) placedNow += 1;
    }
    const load = Time.load({ items: next, availability, today });
    return { kept, added, moved, paused, items: next, restart, load, summary: words(), nextOn: Time.addDays(today, RULES.everyDays) };

    /** @param {any[]} list @param {number} week @param {number} m */
    function room(list, week, m) {
      const from = Time.addDays(today, week * 7), to = Time.addDays(from, 6);
      const mine = list.filter(x => Time.isOpen(x) && x.dueDate >= from && x.dueDate <= to);
      const used = mine.reduce((s, x) => s + (x.minutes ?? 0), 0), cap = Time.capacity(from, availability);
      return used + m <= cap || (!mine.length && cap > 0 && m > (minutes ?? Time.RULES.defaultMinutes));
    }
    // The trade-off, in one or two sentences.
    function words() {
      const n = (/** @type {number} */ k, /** @type {string} */ w) => `${k} ${w}${k === 1 ? '' : 's'}`;
      const out = [];
      if (restart) out.push('You’ve been away for a while, so this is a small restart, not a catch-up.');
      else if (minutes != null && moved.some(m => m.from >= today)) out.push(`You have ${hours(minutes)} this week, so the most useful steps stay and ${n(moved.length, 'step')} ${moved.length === 1 ? 'moves' : 'move'} later.`);
      if (paused.length) out.push(`${n(paused.length, 'step')} ${paused.length === 1 ? 'is' : 'are'} paused. You can bring ${paused.length === 1 ? 'it' : 'them'} back.`);
      if (load.stillOver) out.push(`Your fixed steps still need ${load.stillOver} more minutes than you have. Tell the person you agreed them with.`);
      return out.join(' ') || (added.length || moved.length ? 'A few small changes.' : 'Your plan still fits. Nothing needs to change.');
    }
  }
  /** A placed task without its planning hints. @param {any} t */
  const saveable = ({ date: _d, after: _a, week: _w, ...t }) => t;
  /** @param {number} m */
  const hours = m => (m < 60 ? `${m} minutes` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} hour${m === 60 ? '' : 's'}`);

  const api = { RULES, due, propose, hours };
  if (node) module.exports = api;
  else root.AltioraCheckIn = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
