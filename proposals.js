// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — proposals.js
 *
 * Reads a file of suggested changes ("altiora-proposal", context-schema.js),
 * works out what each would do, and applies the ones the student accepts.
 *
 *   parseProposal(text)   the file against the schema: { ok, proposal } or
 *                         { ok: false, errors } in words. One bad part
 *                         refuses the whole file; nothing is guessed.
 *   reviewProposal(...)   one entry per change: before, after, and whether
 *                         it can be accepted ('ready'), is already so
 *                         ('no-change') or doesn't fit ('blocked', with why)
 *   applyAccepted(...)    the student's data with ONLY the accepted, ready
 *                         changes made. The input is never modified.
 *   compareResults(...)   what changed in the gap analysis and priorities
 *
 * A proposal can reach predicted grades, current grades, test plans, the
 * student's own deadlines and plan steps. The schema has no field for
 * anything else, and applyAccepted returns only those five parts
 * (AltioraState.applyReviewed stores only those five). Requirements and
 * official dates are read-only data files that nothing here touches.
 *
 * Pure: no DOM, storage, network or clock. Text from a proposal is untrusted:
 * the page must escape it. Browser: classic script, exposes
 * `AltioraProposals`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Schemas = node ? require('./context-schema.js') : root.AltioraSchemas;
  const Scales = node ? require('./grade-scales.js') : root.AltioraGradeScales;

  const MAX_BYTES = 256 * 1024;
  const MAX_ERRORS = 5;

  /**
   * @typedef {{profile: any, deadlines: any[], planItems: any[]}} StudentData
   * @typedef {{officialIds?: Iterable<string>, targets?: Array<{id: string, name: string}>, today: string, labels?: {tests?: Record<string, string>, statuses?: Record<string, string>}, date?: (iso: string) => string,
   *   limits?: {testPlans: number, deadlines: number, planItems: number}}} ReviewContext
   * @typedef {{id: string, field: string, action: string, title: string, rows: Array<{label: string, before: string, after: string}>, reason: string,
   *   state: 'ready' | 'no-change' | 'blocked', problem: string, stale: string}} ReviewItem
   */

  const CAN_CHANGE = 'Suggestions can only change predicted grades, current grades, test plans, your own deadlines and plan steps';

  /** One schema error in words. @param {{path: Array<string | number>, code: string, message: string}} e @param {any} data */
  function explain(e, data) {
    const [first, i, ...rest] = e.path;
    if (first === 'changes' && typeof i === 'number') {
      if (e.code === 'field') {
        const f = data?.changes?.[i]?.field;
        return typeof f === 'string' ? `Change ${i + 1} tries to change “${f.slice(0, 60)}”. ${CAN_CHANGE}.` : `Change ${i + 1} doesn’t say what it changes.`;
      }
      return `Change ${i + 1}: ${rest.length ? `“${rest.join('.').slice(0, 60)}” ` : 'it '}${e.message}.`;
    }
    return `“${e.path.join('.').slice(0, 60) || 'The file'}” ${e.message}.`;
  }

  /** What a change is about: two changes to the same thing can't both be right. @param {any} c */
  const subjectOf = c => (c.itemId ? `${c.field}:${c.itemId}` : c.action === 'set' ? `${c.field}:${c.subject ?? ''}` : null);

  /**
   * @param {unknown} text
   * @returns {{ok: true, proposal: any} | {ok: false, errors: string[]}}
   */
  function parseProposal(text) {
    const no = (/** @type {string[]} */ ...errors) => ({ ok: /** @type {false} */ (false), errors });
    if (typeof text !== 'string' || !text.trim()) return no('There is nothing to read.');
    if (text.length > MAX_BYTES) return no('This is too large to be a suggestions file.');
    let data;
    try { data = JSON.parse(text); } catch { return no('This isn’t readable. It may be cut short, or have extra text around it.'); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return no('This isn’t an Altiora suggestions file.');
    if (data.format === 'altiora-context') return no('This is a shared copy of a plan, not a file of suggestions.');
    if (data.app === 'altiora') return no('This is a saved plan. Use “Restore my plan from a file” on Your profile.');
    if (data.format !== 'altiora-proposal') return no('This isn’t an Altiora suggestions file: its “format” should be “altiora-proposal”.');
    if (data.version !== Schemas.PROPOSAL_VERSION) return no(`This uses version ${typeof data.version === 'string' ? data.version.slice(0, 20) : 'unknown'} of the format. Altiora reads version ${Schemas.PROPOSAL_VERSION}.`);
    const found = Schemas.validate(Schemas.PROPOSAL, data);
    if (found.length) {
      const words = [...new Set(found.map((/** @type {any} */ e) => explain(e, data)))];
      return no(...words.slice(0, MAX_ERRORS), ...(words.length > MAX_ERRORS ? [`And ${words.length - MAX_ERRORS} more.`] : []));
    }
    /** @type {Map<string, number>} */ const ids = new Map();
    /** @type {Map<string, number>} */ const about = new Map();
    for (const [i, c] of data.changes.entries()) {
      if (ids.has(c.id)) return no(`Changes ${/** @type {number} */ (ids.get(c.id)) + 1} and ${i + 1} have the same id.`);
      ids.set(c.id, i);
      const key = subjectOf(c);
      if (key && about.has(key)) return no(`Changes ${/** @type {number} */ (about.get(key)) + 1} and ${i + 1} are about the same thing.`);
      if (key) about.set(key, i);
    }
    return { ok: true, proposal: data };
  }

  /** The key a step added by this change is saved under, so importing twice adds it once. @param {any} proposal @param {any} c */
  const stepKey = (proposal, c) => `suggested:${proposal.source.name}:${proposal.createdAt}:${c.id}`;

  /** @param {{proposal: any, student: StudentData, context: ReviewContext}} p @returns {ReviewItem[]} */
  function reviewProposal({ proposal, student, context }) {
    const { profile, deadlines, planItems } = student;
    const system = profile.qualificationSystem ?? null;
    const isIB = system === 'IB';
    const subjects = Array.isArray(profile.subjects) ? profile.subjects : [];
    const targets = new Map((context.targets ?? []).map(t => [t.id, t.name]));
    const official = new Set(context.officialIds ?? []);
    const label = (/** @type {'tests' | 'statuses'} */ kind, /** @type {string} */ id) => context.labels?.[kind]?.[id] ?? id;
    const day = (/** @type {string | undefined} */ iso) => (iso ? (context.date?.(iso) ?? iso) : '');
    const NONE = 'Not set';

    return proposal.changes.map((/** @type {any} */ c) => {
      /** @type {ReviewItem} */
      const item = { id: c.id, field: c.field, action: c.action, title: '', rows: [], reason: c.reason ?? '', state: 'ready', problem: '', stale: '' };
      const block = (/** @type {string} */ why) => { item.state = 'blocked'; item.problem = why; return item; };
      const row = (/** @type {string} */ l, /** @type {any} */ before, /** @type {any} */ after) => { item.rows.push({ label: l, before: before || NONE, after: after || NONE }); };
      const settle = () => { if (item.rows.every(r => r.before === r.after)) item.state = 'no-change'; return item; };

      if (c.action === 'set') {
        const predicted = c.field === 'profile.predictedGrades';
        const word = predicted ? 'Predicted' : 'Current';
        const total = predicted && isIB;
        item.title = c.subject ? `${word} grade: ${c.subject}` : `${word} IB total`;
        const map = predicted ? profile.predictedGrades : profile.currentGrades;
        const now = total ? (typeof map === 'string' ? map : '') : (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, c.subject) ? map[c.subject] : '');
        row(total ? 'Points' : 'Grade', now, c.to);
        if (!system) return block('Choose your curriculum on Your profile first.');
        if (total && c.subject) return block('Your predicted grade for IB is one total, not a grade for each subject.');
        if (!total && !c.subject) return block('This doesn’t say which subject it is for.');
        if (!total && !subjects.includes(c.subject)) return block('This isn’t one of the subjects you entered.');
        if (total ? Scales.parsePoints(system, c.to) == null || Number(c.to) < 24 : !onScale(system, c.to)) return block(`${c.to} isn’t ${total ? 'an IB total from 24 to 45' : 'a grade on your curriculum’s scale'}.`);
        if (c.from !== undefined && c.from !== now) item.stale = `This was suggested when it was ${c.from || 'not set'}. It is now ${now || 'not set'}.`;
        return settle();
      }

      if (c.field === 'profile.testPlans') {
        const list = profile.testPlans ?? [];
        if (c.action === 'add') {
          item.title = `Add a test: ${label('tests', c.value.test)}`;
          row('Status', '', label('statuses', c.value.status));
          row('Target date', '', day(c.value.targetDate));
          if (list.some((/** @type {any} */ t) => t.test === c.value.test && t.status === c.value.status && t.targetDate === (c.value.targetDate ?? ''))) { item.state = 'no-change'; }
          return item;
        }
        const t = list.find((/** @type {any} */ x) => x.id === c.itemId);
        if (!t) { item.title = c.action === 'remove' ? 'Remove a test' : 'Change a test'; return block('This test is no longer in your profile.'); }
        item.title = `${c.action === 'remove' ? 'Remove' : 'Change'} a test: ${label('tests', t.test)}`;
        if (c.action === 'remove') { row('Status', label('statuses', t.status), 'Removed'); return item; }
        if (c.value.status !== undefined) row('Status', label('statuses', t.status), label('statuses', c.value.status));
        if (c.value.targetDate !== undefined) row('Target date', day(t.targetDate), day(c.value.targetDate));
        return settle();
      }

      if (c.field === 'deadlines') {
        if (c.action === 'add') {
          item.title = `Add a deadline: ${c.value.title}`;
          row('Date', '', day(c.value.date));
          if (c.value.courseId) {
            row('Course', '', targets.get(c.value.courseId) ?? c.value.courseId);
            if (!targets.has(c.value.courseId)) return block('This is for a course that isn’t on your Shortlist.');
          }
          if (!c.value.title.trim()) return block('This deadline has no name.');
          if (deadlines.some(d => d.title === c.value.title.trim() && d.date === c.value.date)) item.state = 'no-change';
          return item;
        }
        const d = deadlines.find(x => x.id === c.itemId);
        if (!d) {
          item.title = c.action === 'remove' ? 'Remove a deadline' : 'Change a deadline';
          return block(official.has(c.itemId) ? 'This is an official date. Suggestions can’t change it.' : 'This deadline is no longer in your profile.');
        }
        item.title = `${c.action === 'remove' ? 'Remove' : 'Change'} a deadline: ${d.title}`;
        if (c.action === 'remove') { row('Date', day(d.date), 'Removed'); return item; }
        if (c.value.title !== undefined) { row('Name', d.title, c.value.title.trim()); if (!c.value.title.trim()) return block('This deadline would have no name.'); }
        if (c.value.date !== undefined) row('Date', day(d.date), day(c.value.date));
        if (c.value.done !== undefined) row('Finished', d.done ? 'Yes' : 'No', c.value.done ? 'Yes' : 'No');
        return settle();
      }

      // Plan steps.
      if (c.action === 'add') {
        item.title = 'Add a plan step';
        row('Step', '', c.value.text.trim());
        row('Due', '', day(c.value.dueDate));
        if (!c.value.text.trim()) return block('This step has no text.');
        if (c.value.dueDate < context.today) return block('Its date has already passed.');
        if (planItems.some(x => x.key === stepKey(proposal, c))) item.state = 'no-change';
        return item;
      }
      const step = planItems.find(x => x.id === c.itemId);
      if (!step) { item.title = c.action === 'remove' ? 'Remove a plan step' : 'Change a plan step'; return block('This step is no longer in your plan.'); }
      item.title = c.action === 'remove' ? 'Remove a plan step' : 'Change a plan step';
      if (c.action === 'remove') { row('Step', step.text, 'Removed'); return item; }
      if (c.value.text !== undefined) { row('Step', step.text, c.value.text.trim()); if (!c.value.text.trim()) return block('This step would have no text.'); } else item.title = `Change a plan step: ${step.text}`;
      if (c.value.dueDate !== undefined) row('Due', day(step.dueDate), day(c.value.dueDate));
      if (c.value.done !== undefined) row('Finished', step.done ? 'Yes' : 'No', c.value.done ? 'Yes' : 'No');
      return settle();
    });
  }
  /** @param {string} system @param {string} g */
  const onScale = (system, g) => (Scales.RULES[system]?.scale ?? []).includes(g);

  /**
   * @param {{proposal: any, student: StudentData, context: ReviewContext, acceptedIds: Iterable<string>}} p
   * @returns {{ok: true, next: any, applied: string[]} | {ok: false, error: string}}
   */
  function applyAccepted({ proposal, student, context, acceptedIds }) {
    const accepted = new Set(acceptedIds);
    // Checked again here, against the data as it is now.
    const ready = new Set(reviewProposal({ proposal, student, context }).filter(r => r.state === 'ready').map(r => r.id));
    const changes = proposal.changes.filter((/** @type {any} */ c) => accepted.has(c.id) && ready.has(c.id));
    const copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x ?? null));
    /** @type {any} */ const next = {};
    const part = (/** @type {string} */ key, /** @type {any} */ from) => { if (!(key in next)) next[key] = copy(from); return next[key]; };
    const { profile } = student;
    for (const c of changes) {
      if (c.field === 'profile.predictedGrades') {
        if (profile.qualificationSystem === 'IB') next.predictedGrades = c.to;
        else next.predictedGrades = { ...(typeof (next.predictedGrades ?? profile.predictedGrades) === 'object' ? (next.predictedGrades ?? profile.predictedGrades) : {}), [c.subject]: c.to };
      } else if (c.field === 'profile.currentGrades') {
        part('currentGrades', profile.currentGrades ?? {})[c.subject] = c.to;
      } else {
        const [key, from] = c.field === 'profile.testPlans' ? ['testPlans', profile.testPlans ?? []] : c.field === 'deadlines' ? ['deadlines', student.deadlines] : ['planItems', student.planItems];
        const rows = part(key, from);
        if (c.action === 'add') rows.push(key === 'planItems' ? {
          key: stepKey(proposal, c), priorityKey: '', priorityTitle: `Suggested by ${proposal.source.name}`, type: 'suggested', text: c.value.text.trim(),
          addedOn: context.today, dueDate: c.value.dueDate, requirementIds: [], targetIds: [], done: false,
        } : key === 'testPlans' ? { targetDate: '', ...copy(c.value) } : { courseId: null, done: false, ...copy(c.value) });
        else {
          const i = rows.findIndex((/** @type {any} */ x) => x.id === c.itemId);
          if (c.action === 'remove') rows.splice(i, 1);
          else Object.assign(rows[i], copy(c.value));
        }
      }
    }
    const limits = context.limits ?? { testPlans: 20, deadlines: 100, planItems: 100 };
    for (const [key, words] of /** @type {const} */ ([['testPlans', 'tests'], ['deadlines', 'deadlines'], ['planItems', 'plan steps']])) {
      if (next[key] && next[key].length > limits[key]) return { ok: false, error: `That would make more than ${limits[key]} ${words}. Accept fewer, or remove some first.` };
    }
    return { ok: true, next, applied: changes.map((/** @type {any} */ c) => c.id) };
  }

  /**
   * What the accepted changes did. Both sides are { targets: [{id, name, result}], priorities }.
   * @param {{targets: Array<{id: string, name: string, result: any}>, priorities: any}} before
   * @param {{targets: Array<{id: string, name: string, result: any}>, priorities: any}} after
   */
  function compareResults(before, after) {
    const was = new Map(before.targets.flatMap(t => (t.result?.checks ?? []).map((/** @type {any} */ c) => [c.key, c.status])));
    const checks = after.targets.flatMap(t => (t.result?.checks ?? [])
      .filter((/** @type {any} */ c) => was.has(c.key) && was.get(c.key) !== c.status)
      .map((/** @type {any} */ c) => ({ targetId: t.id, targetName: t.name, requirementId: c.requirementId, label: c.label, from: was.get(c.key), to: c.status, ...(c.boundary && { boundary: c.boundary }) })));
    const keys = (/** @type {any} */ r) => (r?.priorities ?? []).map((/** @type {any} */ p) => p.key);
    const old = keys(before.priorities);
    const now = keys(after.priorities);
    return {
      checks,
      priorities: (after.priorities?.priorities ?? []).map((/** @type {any} */ p) => ({ key: p.key, title: p.title, isNew: !old.includes(p.key) })),
      dropped: (before.priorities?.priorities ?? []).filter((/** @type {any} */ p) => !now.includes(p.key)).map((/** @type {any} */ p) => ({ key: p.key, title: p.title })),
      orderChanged: old.join('|') !== now.join('|'),
    };
  }

  const api = { parseProposal, reviewProposal, applyAccepted, compareResults, stepKey, MAX_BYTES };
  if (node) module.exports = api;
  else root.AltioraProposals = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
