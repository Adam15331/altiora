/* ═══════════════════════════════════════════════════════════════
 * Altiora — plan-templates.js: the plan steps Altiora can suggest, and
 * the generator that fills them in.
 *
 * TEMPLATES is the whole library: every sentence a plan can contain is
 * written here and reviewed in the pull request that changes it. No AI and
 * no free text at run time: only the {placeholders} are filled in.
 *
 * Rules for a template:
 *   - It is advice about what the student can do. It never states a fact
 *     about a university, a grade, a date or a test; those come only from
 *     the requirement records a step links to by id.
 *   - It never says how likely an offer is.
 *   - Placeholders are filled from the priority (priorities.js) and the
 *     student's own profile. A step whose placeholder has no value is
 *     left out, never shown half-filled.
 *
 * TEMPLATES[type].steps[]:
 *   id      stable: a saved step's key is made from it. Never reuse one.
 *   days    due this many days from today (1–30 → 30-day plan, 31–90 →
 *           90-day plan) …
 *   before  … or this many days before the priority's own date
 *   years   years until the student applies this step fits (3, 2, 1, 0;
 *           'unknown' = no confirmed year). Default: all.
 *   when    a condition from the priority: 'grades' / 'points' (how the
 *           offer is stated), 'no-plan' (no test plan yet),
 *           'not-registered', 'has-field' / 'no-field'
 *   each    'subject': one step per subject that falls short
 *   text    the sentence, with {placeholders}
 *
 * generatePlan() is pure and deterministic: the same priority, year and
 * date always give the same steps. A step due after the priority's own date
 * (the test, the deadline) is left out; nothing is due before today.
 *
 * Browser: classic script, exposes `AltioraPlans`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  /**
   * @typedef {{id: string, days?: number, before?: number, years?: Array<number | 'unknown'>, when?: string, each?: 'subject', text: string}} Step
   * @typedef {{label: string, steps: Step[]}} Template
   * @typedef {{key: string, type: string, title: string, requirementIds: string[], targetIds: string[], params?: any}} PlanPriority
   * @typedef {{key: string, priorityKey: string, priorityTitle: string, type: string, text: string, addedOn: string, dueDate: string,
   *   requirementIds: string[], targetIds: string[]}} PlanStep
   */

  /** @type {Record<string, Template>} */
  const TEMPLATES = {
    grades: {
      label: 'Improve subject grades',
      steps: [
        { id: 'teacher', days: 14, when: 'grades', each: 'subject', text: 'Ask your {subject} teacher what you would need to show to move from {have} to {need}.' },
        { id: 'weak-topics', days: 21, when: 'grades', text: 'List the topics you lose most marks on in {subjects}, and start with the weakest.' },
        { id: 'papers', days: 60, when: 'grades', each: 'subject', text: 'Do two timed {subject} past papers and mark them with the mark scheme.' },
        { id: 'coordinator', days: 14, when: 'points', text: 'Ask your IB coordinator where you have most room to move your predicted total from {have} to {need}.' },
        { id: 'two-subjects', days: 21, when: 'points', text: 'Pick the two subjects with most room to improve, and list the topics you lose most marks on.' },
        { id: 'ib-papers', days: 60, when: 'points', text: 'Do two timed past papers in each of those two subjects and mark them with the mark scheme.' },
        { id: 'review-date', days: 30, years: [1, 0], text: 'Ask your school when your predicted grades are next reviewed.' },
        { id: 'update', days: 85, text: 'Update your grades on Altiora and look at your priorities again.' },
      ],
    },
    subjects: {
      label: 'Check your subject choices',
      steps: [
        { id: 'read-source', days: 7, text: 'Open the source for each linked requirement and read exactly what it says about {missing}.' },
        { id: 'ask-choose', days: 21, years: [3, 2], text: 'Ask your school whether you can take {missing}, and when you need to choose by.' },
        { id: 'ask-change', days: 14, years: [1, 0, 'unknown'], text: 'Ask your school whether adding or changing to {missing} is still possible for you.' },
        { id: 'ask-admissions', days: 30, years: [1, 0, 'unknown'], text: 'Ask the admissions office whether they would consider the subjects you take now.' },
        { id: 'settle', days: 75, years: [3, 2], text: 'Settle your subject choices with your school, and update them on Altiora.' },
        { id: 'alternatives', days: 60, years: [1, 0, 'unknown'], text: 'Find two courses you like that your subjects already fit, and add them to your Shortlist.' },
      ],
    },
    test: {
      label: 'Prepare for an admissions test',
      steps: [
        { id: 'read-official', days: 7, text: 'Read the official {test} page: what the test covers, and how to register.' },
        { id: 'add-plan', days: 7, when: 'no-plan', text: 'Decide when you will sit the {test}, and add it to Your profile.' },
        { id: 'register-now', days: 14, years: [0], when: 'not-registered', text: 'Check on the official page whether {test} registration is still open, and register if it is.' },
        { id: 'first-try', days: 25, text: 'Try a set of official {test} practice questions without a timer, to see where you stand.' },
        { id: 'weekly', days: 60, text: 'Practise {test} questions every week, and keep a list of the mistakes you make.' },
        { id: 'registration-dates', days: 75, years: [1], when: 'not-registered', text: 'Look up this cycle’s {test} registration dates on the official page, and add them to Your profile as deadlines.' },
        { id: 'timed', days: 85, text: 'Do one full {test} practice paper in timed conditions.' },
      ],
    },
    deadline: {
      label: 'Meet a deadline',
      steps: [
        { id: 'list', before: 21, text: 'List everything you need for “{deadline}”, and who you need it from.' },
        { id: 'confirm', before: 14, text: 'Confirm the exact date and time of “{deadline}” with whoever set it.' },
        { id: 'draft', before: 7, text: 'Finish a full draft of everything “{deadline}” needs, and ask someone to read it.' },
        { id: 'submit', before: 1, text: 'Finish and send everything for “{deadline}”, then tick the deadline off in Your profile.' },
      ],
    },
    // Added by the student, never ranked: no requirement backs it.
    project: {
      label: 'Build a project',
      steps: [
        { id: 'question-field', days: 14, years: [3, 2, 1, 'unknown'], when: 'has-field', text: 'Choose one question or problem in {field} that you want to explore, and write it in one sentence.' },
        { id: 'question', days: 14, years: [3, 2, 1, 'unknown'], when: 'no-field', text: 'Choose one question or problem that interests you, and write it in one sentence.' },
        { id: 'first-hours', days: 30, years: [3, 2, 1, 'unknown'], text: 'Spend an hour a week on your project, and keep short notes on what you try.' },
        { id: 'make', days: 75, years: [3, 2, 1, 'unknown'], text: 'Make something you can show from your project: a write-up, a design, an experiment, a program or a performance.' },
        { id: 'finish-one', days: 21, years: [0], text: 'Pick one project you have already started, and decide what would finish it.' },
        { id: 'finish', days: 45, years: [0], text: 'Finish that project, and write half a page on what you did and why.' },
        { id: 'story', days: 85, text: 'Add your project to Your story on Altiora, with what it taught you.' },
      ],
    },
    // Application year only, for targets with no verified application deadline.
    'deadline-check': {
      label: 'Find your application deadlines',
      steps: [
        { id: 'find', days: 7, years: [0], text: 'Find the exact application deadline on the official page for {targets}, and add it to Your profile.' },
      ],
    },
  };
  const TYPES = Object.keys(TEMPLATES);

  const DAY = 86400000;
  /** @param {string} iso @param {number} n */
  const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  /** Whole days from one ISO date to another. @param {string} from @param {string} to */
  const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
  /** @param {string[]} list */
  const joinAnd = list => (list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

  /** Fill {placeholders}; null when one has no value. @param {string} text @param {Record<string, any>} values */
  function fill(text, values) {
    let ok = true;
    const out = text.replace(/\{([a-z]+)\}/gi, (_, k) => {
      const v = values[k];
      if (v == null || v === '') ok = false;
      return String(v ?? '');
    });
    return ok ? out : null;
  }

  /** @param {string | undefined} when @param {any} params */
  function applies(when, params) {
    switch (when) {
      case undefined: return true;
      case 'grades': return (params.subjects ?? []).length > 0;
      case 'points': return !!params.points;
      case 'no-plan': return !params.planStatus;
      case 'not-registered': return params.planStatus !== 'registered';
      case 'has-field': return !!params.field;
      case 'no-field': return !params.field;
      default: return false;
    }
  }

  /**
   * The steps for one priority.
   * @param {{priority: PlanPriority, years: number | null, today: string}} p  today: YYYY-MM-DD
   * @returns {PlanStep[]} in order of due date, then template order
   */
  function generatePlan({ priority, years, today }) {
    const template = TEMPLATES[priority.type];
    if (!template) return [];
    const params = priority.params ?? {};
    const by = typeof params.date === 'string' && params.date >= today ? params.date : null;
    /** @type {PlanStep[]} */ const out = [];
    for (const step of template.steps) {
      if (step.years && !step.years.includes(years ?? 'unknown')) continue;
      if (!applies(step.when, params)) continue;
      let dueDate;
      if (step.before != null) {
        if (!by) continue;
        const due = addDays(by, -step.before);
        dueDate = due < today ? today : due;
      } else {
        dueDate = addDays(today, step.days ?? 30);
        if (by && dueDate > by) continue;
      }
      const shared = {
        subjects: joinAnd((params.subjects ?? []).map((/** @type {any} */ s) => s.subject)),
        have: params.points?.have, need: params.points?.need,
        missing: joinAnd(params.missing ?? []), test: params.test, deadline: params.deadline, field: params.field, targets: params.targets,
      };
      const variants = step.each === 'subject'
        ? (params.subjects ?? []).map((/** @type {any} */ s) => ({ suffix: `:${s.subject}`, values: { ...shared, ...s } }))
        : [{ suffix: '', values: shared }];
      for (const v of variants) {
        const text = fill(step.text, v.values);
        if (!text) continue;
        out.push({ key: `${priority.key}#${step.id}${v.suffix}`, priorityKey: priority.key, priorityTitle: priority.title, type: priority.type,
          text, addedOn: today, dueDate, requirementIds: [...priority.requirementIds], targetIds: [...priority.targetIds] });
      }
    }
    return out.map((s, i) => ({ s, i })).sort((a, b) => a.s.dueDate.localeCompare(b.s.dueDate) || a.i - b.i).map(x => x.s);
  }

  /** The project plan: the student's own choice, so it has no requirement. @param {string | null} [field] @returns {PlanPriority} */
  const projectPlan = (field = null) => ({ key: 'project', type: 'project', title: 'Build a project', requirementIds: [], targetIds: [], params: { field } });

  /** Which plan a step is in: due within 30 days of being added, or later. @param {{addedOn: string, dueDate: string}} step @returns {30 | 90} */
  const windowOf = step => (daysBetween(step.addedOn, step.dueDate) <= 30 ? 30 : 90);

  /**
   * Completed and total steps in each plan.
   * @param {Array<{addedOn: string, dueDate: string, done: boolean}>} items
   * @returns {Record<30 | 90, {done: number, total: number}>}
   */
  function progress(items) {
    const out = { 30: { done: 0, total: 0 }, 90: { done: 0, total: 0 } };
    for (const it of items) {
      const w = out[windowOf(it)];
      w.total += 1;
      if (it.done) w.done += 1;
    }
    return out;
  }

  const api = { TEMPLATES, TYPES, generatePlan, projectPlan, windowOf, progress, addDays, daysBetween, joinAnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraPlans = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
