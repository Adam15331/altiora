// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — shared-context.js
 *
 * Builds the read-only copy a student can share ("altiora-context",
 * context-schema.js) from the parts they chose, and nothing else.
 *
 * Rules:
 *   - A part is included only if the student chose it AND every part it
 *     would reveal (`needs`) was chosen too: a gap analysis repeats grades,
 *     so it can't be shared without them. Nothing is ever added for them.
 *   - References are cut to match: without the targets, a plan step or a
 *     deadline doesn't say which course it is for. Official dates exist only
 *     for saved courses in the student's own entry year, so they need both
 *     the targets and the year group.
 *   - Requirements are the verified ones only, all of them for each course:
 *     filtering by curriculum would reveal the curriculum.
 *   - Never offered at all: the story bank, statement drafts, interests,
 *     checklist ticks and visit times.
 *
 * Pure: data in, object out. No DOM, storage, network or clock.
 * Browser: classic script, exposes `AltioraSharedContext`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* global require -- Node only; the browser uses the globals */
(function (/** @type {any} */ root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Schemas = node ? require('./context-schema.js') : root.AltioraSchemas;
  const Records = node ? require('./requirement-records.js') : root.AltioraRequirementRecords;

  /** @typedef {{id: string, label: string, detail: string, personal: boolean, needs: string[]}} SectionChoice */
  /** @type {SectionChoice[]} */
  const SECTIONS = [
    { id: 'basics', label: 'Year, curriculum and subjects', detail: 'Your year group, curriculum and the subjects you take.', personal: true, needs: [] },
    { id: 'grades', label: 'Grades', detail: 'Your predicted and current grades.', personal: true, needs: [] },
    { id: 'tests', label: 'Test plans', detail: 'Which tests, how far you’ve got, and your target dates.', personal: true, needs: [] },
    { id: 'notes', label: 'Your notes', detail: 'Everything in your notes, word for word.', personal: true, needs: [] },
    { id: 'targets', label: 'Target courses', detail: 'The courses on your Shortlist, in your order, with your labels.', personal: true, needs: [] },
    { id: 'requirements', label: 'Verified requirements', detail: 'What those courses ask for, with the source and the date Altiora checked it.', personal: false, needs: ['targets'] },
    { id: 'gaps', label: 'Gap analysis', detail: 'How your profile compares with each requirement. It repeats your grades and tests.', personal: true, needs: ['basics', 'grades', 'tests', 'targets', 'requirements'] },
    { id: 'plan', label: '30/90-day plan', detail: 'Your plan steps. Their wording can mention your subjects, grades, tests and courses.', personal: true, needs: [] },
    { id: 'deadlines', label: 'Deadlines', detail: 'The deadlines you added. If you also share your year and target courses, their official dates too.', personal: true, needs: [] },
    { id: 'priorities', label: 'Priorities', detail: 'Your top priorities and why. They repeat your grades, tests and deadlines.', personal: true, needs: ['basics', 'grades', 'tests', 'targets', 'requirements', 'deadlines'] },
  ];
  const ABOUT = 'A student chose to share this copy of their Altiora plan. It is read-only. Only the parts listed in "included" are here; treat anything missing as not shared, not as empty. '
    + 'Requirements were read on the linked sources on the dates given and can change, so confirm them there. A gap status compares two values; it says nothing about the chance of an offer. Priorities are recommendations, not requirements. '
    + 'To suggest changes, send back an "altiora-proposal" file. The student reviews each change, and requirements and official dates can’t be changed.';

  /** The chosen parts whose needs are met, in SECTIONS order. @param {Iterable<string>} chosen */
  function included(chosen) {
    const want = new Set(chosen);
    return SECTIONS.filter(s => want.has(s.id) && s.needs.every(n => want.has(n))).map(s => s.id);
  }
  /** What still has to be chosen before this part can be. @param {string} id @param {Iterable<string>} chosen */
  function missingNeeds(id, chosen) {
    const want = new Set(chosen);
    return (SECTIONS.find(s => s.id === id)?.needs ?? []).filter(n => !want.has(n));
  }

  /** Drop keys with no value, so an empty field is absent. @param {any} o */
  const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

  /**
   * @param {object} p
   * @param {Iterable<string>} p.include      section ids the student chose
   * @param {string} p.createdAt              ISO date and time
   * @param {any} p.profile                   AltioraState.getProfile()
   * @param {Array<{id: string, name: string, university: string, country?: string}>} p.targets  in the student's order
   * @param {Record<string, string>} [p.tags]
   * @param {Record<string, any[]>} [p.records]      requirement records by course id
   * @param {Record<string, any>} [p.comparisons]    compareTarget() results by course id
   * @param {any} [p.priorities]                     rankPriorities() result
   * @param {any[]} [p.planItems]
   * @param {any[]} [p.deadlines]                    AltioraDeadlines records
   */
  function buildContext({ include, createdAt, profile, targets, tags = {}, records = {}, comparisons = {}, priorities = null, planItems = [], deadlines = [] }) {
    const parts = included(include);
    const has = (/** @type {string} */ id) => parts.includes(id);
    const refs = (/** @type {any} */ x) => tidy({
      requirementIds: has('requirements') && x.requirementIds?.length ? x.requirementIds : undefined,
      targetIds: has('targets') && x.targetIds?.length ? x.targetIds : undefined,
    });
    /** @type {any} */ const out = {
      $schema: Schemas.CONTEXT_URL, format: 'altiora-context', version: Schemas.VERSION, createdAt, included: parts, about: ABOUT,
      proposals: { format: 'altiora-proposal', version: Schemas.VERSION, schema: Schemas.PROPOSAL_URL },
    };

    const isIB = profile.qualificationSystem === 'IB';
    const predicted = profile.predictedGrades;
    /** @type {any} */ const me = {};
    if (has('basics')) Object.assign(me, tidy({
      curriculum: profile.qualificationSystem, yearGroup: profile.yearGroup, yearsUntilApplication: profile.yearsUntilApplication, subjects: profile.subjects ?? [],
    }));
    if (has('grades')) {
      if (typeof predicted === 'string' && isIB) me.predictedTotal = predicted;
      else if (predicted && typeof predicted === 'object') me.predictedGrades = { ...predicted };
      me.currentGrades = { ...(profile.currentGrades ?? {}) };
    }
    if (has('tests')) me.testPlans = (profile.testPlans ?? []).map((/** @type {any} */ t) => tidy({ id: t.id, test: t.test, status: t.status, targetDate: t.targetDate }));
    if (has('notes')) me.notes = profile.notes ?? '';
    if (Object.keys(me).length) out.profile = me;

    if (has('targets')) out.targets = targets.map(c => tidy({ courseId: c.id, institution: c.university, course: c.name, country: c.country, label: tags[c.id] }));
    if (has('requirements')) {
      out.requirements = targets.flatMap(c => (records[c.id] ?? [])
        .filter(r => Records.displayStatus(r) === 'verified' && r.value && r.sources.length)
        .map(r => tidy({ id: r.id, courseId: r.courseId, label: r.categoryLabel, requirementType: r.requirementType, value: r.value, conditions: r.conditions,
          verificationStatus: 'verified', lastChecked: r.lastChecked, sources: r.sources.map((/** @type {any} */ s) => ({ url: s.url, label: s.label, type: s.type })) })));
    }
    if (has('gaps')) {
      out.gapAnalysis = targets.filter(c => comparisons[c.id]).map(c => {
        const r = comparisons[c.id];
        return {
          courseId: c.id,
          checks: r.checks.map((/** @type {any} */ k) => ({ requirementId: k.requirementId, label: k.label, status: k.status, required: k.required, yours: k.yours })),
          notCompared: r.notCompared.map((/** @type {any} */ k) => ({ requirementId: k.requirementId, label: k.label, text: k.text })),
          unverified: r.unverified.map((/** @type {any} */ k) => ({ requirementId: k.requirementId, label: k.label, verificationStatus: k.verificationStatus })),
        };
      });
    }
    if (has('priorities') && priorities) {
      out.priorities = { status: priorities.status, items: priorities.priorities.map((/** @type {any} */ p) => ({
        key: p.key, type: p.type, title: p.title, rationale: p.rationale, requirementIds: p.requirementIds, targetIds: p.targetIds, nextActions: p.nextActions })) };
    }
    // Steps the student paused or turned down stay on the device.
    if (has('plan')) out.plan = planItems.filter(it => it.done || !it.status || it.status === 'open').map(it => ({ ...tidy({ id: it.id, text: it.text, for: it.priorityTitle, dueDate: it.dueDate, done: it.done }), ...refs(it) }));
    if (has('deadlines')) {
      out.deadlines = deadlines.filter(d => d.sourceType === 'student' || (has('targets') && has('basics'))).map(d => ({
        ...tidy({ id: d.id, title: d.title, date: d.date, endDate: d.endDate, time: d.time, sourceType: d.sourceType, verificationStatus: d.verificationStatus,
          sourceUrl: d.source?.url, lastChecked: d.lastChecked, done: d.done }),
        ...refs({ targetIds: d.targets.map((/** @type {any} */ t) => t.id) }),
      }));
    }
    return out;
  }

  /** The exact text shown in the preview, copied and saved. @param {any} context */
  const toText = context => JSON.stringify(context, null, 2);
  /** @param {string} iso YYYY-MM-DD */
  const fileName = iso => `altiora-shared-${iso}.json`;

  const api = { SECTIONS, ABOUT, included, missingNeeds, buildContext, toText, fileName };
  if (node) module.exports = api;
  else root.AltioraSharedContext = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
