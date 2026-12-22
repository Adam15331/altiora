// @ts-check
// The shared copy (shared-context.js): valid against the schema for every choice, and never holding
// anything the student did not choose. Uses the real requirement data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadCourses, loadConfig, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Schemas = require('../context-schema.js');
/** @type {any} */ const Shared = require('../shared-context.js');
/** @type {any} */ const Records = require('../requirement-records.js');
/** @type {any} */ const Comparison = require('../target-comparison.js');
/** @type {any} */ const Priorities = require('../priorities.js');
/** @type {any} */ const Deadlines = require('../deadlines.js');
/** @type {any} */ const Official = require('../data/deadlines/2027.js');

const config = await loadConfig();
const cycle = await loadCycle('2027');
const all = await loadCourses();
const ids = ['uk-medicine-nottingham', 'uk-cs-oxford'];
/** @type {any[]} */ const targets = ids.map(id => all.find((/** @type {any} */ c) => c.id === id));
const records = Object.fromEntries(targets.map(course => [course.id, Records.recordsFor({ config, cycle, course })]));
const TODAY = '2026-09-10';
const profile = {
  qualificationSystem: 'UK_A_Level', yearGroup: 'Year 13', yearsUntilApplication: 0, subjects: ['Mathematics', 'Physics', 'Chemistry'],
  predictedGrades: { Mathematics: 'A', Physics: 'A', Chemistry: 'B' }, currentGrades: { Physics: 'C' },
  testPlans: [{ id: 'test_1', test: 'UCAT', status: 'planned', targetDate: '2026-09-20' }], notes: 'NOTE-CANARY',
  achievements: [{ title: 'STORY-CANARY' }], statementDrafts: { q1: 'DRAFT-CANARY', q2: '', q3: '' }, interests: ['INTEREST-CANARY'], applicationTasks: { 'TICK-CANARY': true },
};
const own = [{ id: 'dl_1', title: 'DEADLINE-CANARY', date: '2026-09-25', courseId: ids[0], done: false }];
const comparisons = Object.fromEntries(targets.map(c => [c.id, Comparison.compareTarget({ profile, target: c, records: records[c.id], studentCodes: ['MATH', 'PHYS', 'CHEM'], studentHLCodes: [] })]));
const priorities = Priorities.rankPriorities({ targets: targets.map(c => ({ id: c.id, name: c.name, result: comparisons[c.id] })), profile, years: 0, applicationYear: 2026, today: TODAY, deadlines: own });
const deadlines = Deadlines.buildDeadlines({ official: Official, applicationYear: 2026, today: TODAY, student: own,
  targets: targets.map(c => ({ id: c.id, name: c.name, country: c.country, university: c.university, tests: ['UCAT'], testsVerified: true })) }).records;
const planItems = [{ id: 'plan_1', key: 'k', priorityKey: 'grades', priorityTitle: 'Raise your grades', type: 'grades', text: 'STEP-CANARY', addedOn: TODAY, dueDate: '2026-10-01', requirementIds: [`2027:${ids[0]}:aLevel`], targetIds: [ids[0]], done: false }];
const build = (/** @type {string[]} */ include) => JSON.parse(Shared.toText(Shared.buildContext({ include, createdAt: '2026-09-10T08:00:00.000Z', profile, targets, tags: { [ids[1]]: 'dream' }, records, comparisons, priorities, planItems, deadlines })));
const ALL = Shared.SECTIONS.map((/** @type {any} */ s) => s.id);
const errors = (/** @type {any} */ c) => Schemas.validate(Schemas.CONTEXT, c);

test('everything chosen: valid, complete, and requirements trace to an id, a source and a date', () => {
  const c = build(ALL);
  assert.deepEqual(errors(c), []);
  assert.deepEqual([...c.included].sort(), [...Schemas.CONTEXT.properties.included.items.enum].sort());
  assert.deepEqual(c.profile.predictedGrades, profile.predictedGrades);
  assert.equal(c.targets[1].label, 'dream');
  assert.ok(c.requirements.length >= 4);
  for (const r of c.requirements) assert.ok(r.verificationStatus === 'verified' && r.lastChecked && r.sources[0].url && r.id.startsWith('2027:'), r.id);
  const known = new Set(Object.values(records).flat().map((/** @type {any} */ r) => r.id));
  for (const g of c.gapAnalysis) for (const k of [...g.checks, ...g.notCompared, ...g.unverified]) assert.ok(known.has(k.requirementId));
  const given = new Set(c.requirements.map((/** @type {any} */ r) => r.id));
  for (const g of c.gapAnalysis) for (const k of g.checks) assert.ok(given.has(k.requirementId), `${k.requirementId} is compared, so it is in the copy`);
  assert.equal(c.priorities.items.length, 3);
  assert.ok(c.deadlines.some((/** @type {any} */ d) => d.sourceType === 'official' && d.sourceUrl && d.lastChecked && d.verificationStatus === 'verified'));
});

test('every combination of choices is valid and holds only what was chosen', () => {
  // What only one part may reveal: [part(s) that allow it, how to find it].
  /** @type {Array<[string[], (c: any, t: string) => boolean]>} */ const reveals = [
    [['basics'], c => !!c.profile && ['curriculum', 'yearGroup', 'yearsUntilApplication', 'subjects'].some(k => k in c.profile)],
    [['grades'], c => !!c.profile && ['predictedGrades', 'predictedTotal', 'currentGrades'].some(k => k in c.profile)],
    [['tests'], c => !!c.profile && 'testPlans' in c.profile],
    [['notes'], (_c, t) => t.includes('NOTE-CANARY')],
    [['targets'], (_c, t) => ids.some(id => t.includes(id))],
    [['plan'], (_c, t) => t.includes('STEP-CANARY')],
    [['deadlines'], (_c, t) => t.includes('DEADLINE-CANARY')],
  ];
  for (let mask = 0; mask < 2 ** ALL.length; mask++) {
    const include = ALL.filter((/** @type {string} */ _, /** @type {number} */ i) => mask & (1 << i));
    const c = build(include);
    const text = JSON.stringify(c);
    if (c.included.length) assert.deepEqual(errors(c), [], include.join());
    for (const id of c.included) assert.ok(include.includes(id), `${id} was not chosen`);
    for (const [allowed, found] of reveals) if (!allowed.some(a => include.includes(a))) assert.ok(!found(c, text), `${include.join()} reveals ${allowed[0]}`);
    assert.doesNotMatch(text, /STORY-CANARY|DRAFT-CANARY|INTEREST-CANARY|TICK-CANARY/);
    // An official date gives away the entry year and the courses.
    if (!(include.includes('basics') && include.includes('targets'))) assert.ok(!(c.deadlines ?? []).some((/** @type {any} */ d) => d.sourceType === 'official'));
    for (const [part, key] of [['requirements', 'requirements'], ['gaps', 'gapAnalysis'], ['priorities', 'priorities']]) if (!c.included.includes(part)) assert.ok(!(key in c), key);
  }
});

test('a part that repeats others cannot be shared without them', () => {
  assert.deepEqual(Shared.included(['gaps', 'targets']), ['targets']);
  assert.deepEqual(Shared.missingNeeds('gaps', ['targets', 'basics']), ['grades', 'tests', 'requirements']);
  assert.deepEqual(Shared.missingNeeds('requirements', ['targets']), []);
  const plan = build(['plan']).plan[0];
  assert.ok(!('targetIds' in plan) && !('requirementIds' in plan));
  // Filtering requirements by curriculum would give the curriculum away.
  const given = build(['targets', 'requirements']).requirements;
  assert.deepEqual(given, JSON.parse(Shared.toText(Shared.buildContext({ include: ['targets', 'requirements'], createdAt: '', profile: { ...profile, qualificationSystem: 'IB' }, targets, records }))).requirements);
});

test('an unverified requirement is never given a value', () => {
  const c = build(ALL);
  const shared = new Set(c.requirements.map((/** @type {any} */ r) => r.id));
  for (const r of /** @type {any[]} */ (Object.values(records).flat())) if (Records.displayStatus(r) !== 'verified') assert.ok(!shared.has(r.id), r.id);
  for (const g of c.gapAnalysis) for (const u of g.unverified) assert.deepEqual(Object.keys(u).sort(), ['label', 'requirementId', 'verificationStatus']);
});

test('IB: the predicted total is one value, and an empty profile is still valid', () => {
  const ib = { ...profile, qualificationSystem: 'IB', predictedGrades: '38', currentGrades: {} };
  const c = Shared.buildContext({ include: ['basics', 'grades'], createdAt: '2026-09-10T08:00:00.000Z', profile: ib, targets: [] });
  assert.equal(c.profile.predictedTotal, '38');
  assert.ok(!('predictedGrades' in c.profile));
  const empty = Shared.buildContext({ include: ALL, createdAt: '2026-09-10T08:00:00.000Z', profile: { qualificationSystem: null, subjects: [], predictedGrades: null }, targets: [] });
  assert.deepEqual(errors(JSON.parse(JSON.stringify(empty))), []);
});

test('the input is not changed, and the same input gives the same text', () => {
  const before = JSON.stringify([profile, planItems, deadlines]);
  assert.equal(JSON.stringify(build(ALL)), JSON.stringify(build(ALL)));
  assert.equal(JSON.stringify([profile, planItems, deadlines]), before);
});
