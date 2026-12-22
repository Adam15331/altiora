// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — outcomes.js: what finishing a step means.
 *
 * Most steps need only a tick. The kinds in OUTCOMES produce something the
 * plan depends on, so finishing one means choosing what happened:
 *   closed answer  the step is done, and `effects` say what else changes
 *   open answer    (`again`: days) still unknown or waiting for someone. The
 *                  step stays, comes back on that day, and is never ticked.
 *
 * What an answer never does:
 *   - change what Altiora shows as checked. A page the student read is their
 *     own note, not a verified requirement.
 *   - turn a practice paper into an official sitting, a mock into a working
 *     grade, or a working grade into a prediction.
 *
 * Effects are plain data. guide-tasks.js applies them through state.js, so
 * the plan, the checklist, My progress and a shared copy all read one record.
 *
 * CHECKLIST ties each line of the Applications checklist to that record.
 *
 * Pure. Browser: `AltioraOutcomes`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  /** @typedef {{id: string, label: string, again?: number}} Option */
  const WAIT = { id: 'waiting', label: 'I’m waiting for someone', again: 10 };
  const UNSURE = { id: 'unclear', label: 'Still not clear', again: 21 };
  /** @type {Record<string, {ask: string, options: Option[]}>} */
  const OUTCOMES = {
    'source-check': { ask: 'What did you find?', options: [{ id: 'same', label: 'It matches what Altiora shows' }, { id: 'different', label: 'Something is different' }, { id: 'unpublished', label: 'Not published yet for my year', again: 60 }, UNSURE] },
    'test-check': { ask: 'Does your entry year need it?', options: [{ id: 'required', label: 'Required' }, { id: 'not-required', label: 'Not required' }, { id: 'unpublished', label: 'Not published yet', again: 60 }, UNSURE] },
    'subject-check': { ask: 'What did you find?', options: [{ id: 'needed', label: 'I need it, and I can take it' }, { id: 'blocked', label: 'I need it, and I can’t take it' }, { id: 'not-needed', label: 'I don’t need it' }, WAIT, UNSURE] },
    'meeting': { ask: 'Did you meet?', options: [{ id: 'agreed', label: 'Yes, we agreed what to improve' }, { id: 'met', label: 'Yes, but nothing was agreed' }, { id: 'waiting', label: 'I’m waiting for a time', again: 10 }] },
    'log-grade': { ask: 'No mark to add?', options: [{ id: 'none', label: 'I don’t have a new mark yet', again: 21 }] },
    'term-review': { ask: 'How did last term go?', options: [{ id: 'better', label: 'Better than the term before' }, { id: 'same', label: 'About the same' }, { id: 'worse', label: 'Worse' }, { id: 'unsure', label: 'I’m not sure' }] },
    'decide': { ask: 'What will you do?', options: [{ id: 'continue', label: 'Keep working on it' }, { id: 'change', label: 'Change to something else' }, { id: 'enough', label: 'It’s good enough now' }] },
    'activity': { ask: 'Would you do more of this?', options: [{ id: 'liked', label: 'Yes' }, { id: 'mixed', label: 'Maybe' }, { id: 'disliked', label: 'No' }] },
    'field-review': { ask: 'What have you decided?', options: [{ id: 'keep', label: 'Keep going with it' }, { id: 'unsure', label: 'I’m less sure now' }, { id: 'changed', label: 'I want to change direction' }] },
    'compare': { ask: 'What did you decide?', options: [{ id: 'saved', label: 'I saved another course' }, { id: 'kept', label: 'I’m keeping my list as it is' }, { id: 'more', label: 'I need to look further', again: 21 }] },
    'settle-list': { ask: 'Is your list settled?', options: [{ id: 'settled', label: 'Yes' }, { id: 'open', label: 'Not yet', again: 21 }] },
    'test-book': { ask: 'Are you registered?', options: [{ id: 'booked', label: 'Yes, registered' }, { id: 'not-open', label: 'It isn’t open yet', again: 14 }, WAIT, { id: 'missed', label: 'It had already closed' }, { id: 'dropped', label: 'I’m not going to sit it' }] },
    'test-late': { ask: 'What did they say?', options: [{ id: 'possible', label: 'There’s another way to sit it' }, { id: 'closed', label: 'It’s too late for this year' }, WAIT] },
    'missed-date': { ask: 'What did you find out?', options: [{ id: 'applied', label: 'I had already done it' }, { id: 'possible', label: 'It’s still possible' }, { id: 'closed', label: 'It’s closed' }, WAIT] },
    'date-check': { ask: 'No date to add?', options: [{ id: 'unpublished', label: 'Not published yet', again: 30 }, UNSURE] },
    'ask-school': { ask: 'No date to add?', options: [{ id: 'none', label: 'My school has no date of its own' }, WAIT] },
    'reference': { ask: 'Has someone agreed?', options: [{ id: 'agreed', label: 'Yes' }, WAIT] },
    'submit': { ask: 'Did you send it?', options: [{ id: 'submitted', label: 'Yes, it’s sent' }, WAIT, { id: 'not-applying', label: 'I’m not applying there' }] },
    'next-route': { ask: 'What will you do?', options: [{ id: 'late', label: 'Apply this year, where it’s still open' }, { id: 'next-year', label: 'Apply for the year after' }, { id: 'other', label: 'Something other than university' }, { id: 'unclear', label: 'I haven’t decided', again: 14 }] },
  };

  // Ticking one of these off in a list already says what happened.
  /** @type {Record<string, string>} */
  const IMPLIED = { 'test-book': 'booked', submit: 'submitted', reference: 'agreed', 'settle-list': 'settled', meeting: 'agreed' };
  const implied = (/** @type {string} */ type) => IMPLIED[type] ?? '';

  /** Must a step of this kind be finished with an answer? The two that add a record can also finish by adding it. @param {string} type */
  const needsAnswer = type => !!OUTCOMES[type];
  /** @param {string} type @param {string} id */
  const option = (type, id) => OUTCOMES[type]?.options.find(o => o.id === id) ?? null;
  /**
   * When an open answer comes back. The same answer again waits twice as long
   * each time, up to six weeks: asking every week for the same thing isn't help.
   * A step with a last useful day comes back at least a week before it.
   * @param {any} it  the step, before this answer @param {Option} o @param {string} today
   * @returns {{outcome: string, dueDate: string, started: boolean, data: any}}
   */
  function reopen(it, o, today) {
    const times = it.outcome === o.id ? (Number(it.data?.asked) || 1) + 1 : 1, base = o.again ?? 7;
    const add = (/** @type {string} */ iso, /** @type {number} */ n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    let dueDate = add(today, Math.max(base, Math.min(42, base * 2 ** (times - 1))));
    const by = [it.params?.until, it.anchorDate].filter(Boolean).sort()[0];
    if (by) dueDate = [dueDate, [add(by, -7), add(today, 3)].sort()[1]].sort()[0];
    return { outcome: o.id, dueDate, started: true, data: { ...it.data, asked: String(times), since: times > 1 ? it.data?.since || today : today } };
  }
  /** @param {any} it */
  const label = it => option(it.type, it.outcome)?.label ?? '';

  /**
   * What an answer changes beyond the step itself.
   * @param {any} it  the step @param {string} outcome @param {{today: string, entryYear: number | null}} p
   * @returns {any[]}
   */
  function effects(it, outcome, { today, entryYear }) {
    const test = it.params?.test ?? '';
    if (it.type === 'test-book') {
      if (outcome === 'booked') return [{ do: 'testPlan', test, status: 'registered', date: it.data?.sitting ?? '' }];
      if (outcome === 'dropped') return [{ do: 'close', test }];
    }
    if (it.type === 'test-check' && outcome === 'not-required') return [{ do: 'close', test }];
    if (it.type === 'submit') {
      if (outcome === 'submitted') return [{ do: 'application', ids: it.targetIds ?? [], patch: { status: 'submitted', on: it.data?.sent || today } }];
      if (outcome === 'not-applying') return [{ do: 'application', ids: it.targetIds ?? [], patch: { status: 'not-applying', on: today } }];
    }
    if (it.type === 'missed-date' && outcome === 'applied') return [{ do: 'application', ids: it.targetIds ?? [], patch: { status: 'submitted', on: today } }, ...(it.params?.deadline ? [{ do: 'deadlineDone', id: it.params.deadline }] : [])];
    if (it.type === 'next-route' && outcome === 'next-year' && entryYear) return [{ do: 'entryYear', year: entryYear + 1 }];
    if (it.type === 'field-review' && outcome === 'changed') return [{ do: 'go', to: 'strengths' }];
    return [];
  }

  /* ─── The Applications checklist ─── */
  /**
   * The plan step behind a checklist line, or the test plan it stands for.
   * @param {string} id  main.js applyingTasks id @param {number | null} entryYear
   * @returns {{tests?: string[], status?: string, key?: string, type?: string, text?: string, country?: string} | null}
   */
  function checklist(id, entryYear) {
    const [kind, rest = ''] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    const y = entryYear ?? 'any';
    if (kind === 'test-reg') return { tests: rest.split('+'), status: 'registered' };
    if (kind === 'test-sit') return { tests: rest.split('+'), status: 'taken' };
    if (kind === 'deadline') return { key: `date-check:${y}:${rest}`, type: 'date-check', text: 'Confirm your application dates', country: rest };
    if (id === 'app:statement') return { key: `apply:${y}:draft`, type: 'draft', text: 'Finish a full draft' };
    if (id === 'app:references') return { key: `apply:${y}:reference`, type: 'reference', text: 'Ask for your reference' };
    if (id === 'app:grades') return { key: `apply:${y}:predicted`, type: 'predicted', text: 'Confirm your predicted grades with your school' };
    return null;
  }
  const ORDER = ['considering', 'planned', 'registered', 'taken'];
  /** Is a checklist line done, from the one record? @param {string} id @param {{items: any[], testPlans: any[], entryYear: number | null, ticks?: Record<string, boolean>}} p */
  function checklistDone(id, { items, testPlans, entryYear, ticks = {} }) {
    const c = checklist(id, entryYear);
    if (!c) return ticks[id] === true;
    if (c.tests) return c.tests.every(t => testPlans.some(p => p.test === t && ORDER.indexOf(p.status) >= ORDER.indexOf(c.status ?? '')));
    return items.some(i => i.key === c.key && i.done);
  }

  const api = { OUTCOMES, needsAnswer, implied, option, reopen, label, effects, checklist, checklistDone };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraOutcomes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
