// @ts-check
// Suggested changes (proposals.js): reading, refusing, reviewing, accepting all / some / none, and the
// gap analysis and priorities worked out again. Saved through the real AltioraState in a sandbox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadCourses, loadConfig, loadCycle } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const P = require('../proposals.js');
/** @type {any} */ const Records = require('../requirement-records.js');
/** @type {any} */ const Comparison = require('../target-comparison.js');
/** @type {any} */ const Counsel = require('../counsel.js');
const KEY = 'altiora_state_v1';
const TODAY = '2026-12-22';
const OXFORD = 'uk-cs-oxford';   // A-Level A*AA, verified

const config = await loadConfig();
const cycle = await loadCycle('2027');
const course = (await loadCourses()).find((/** @type {any} */ c) => c.id === OXFORD);
const records = Records.recordsFor({ config, cycle, course });
const context = { today: TODAY, officialIds: ['ucas-2027'], targets: [{ id: OXFORD, name: 'Oxford CS' }] };

function loadState() {
  const store = new Map();
  let writes = 0;
  /** @type {any} */ const ctx = { window: { localStorage: { getItem: (/** @type {string} */ k) => store.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { if (k === KEY) writes += 1; store.set(k, v); }, removeItem: (/** @type {string} */ k) => store.delete(k) } }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\nthis.S = AltioraState;`, ctx);
  const S = ctx.S;
  S.setProfile({ stage: 'building', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'], predictedGrades: { Mathematics: 'A*', Physics: 'B', Chemistry: 'A' }, yearGroup: 'Year 12', yearsUntilApplication: 1 });
  S.setCurrentGrade('Physics', 'B');
  S.addToShortlist(OXFORD);
  return { S, store, writes: () => writes,
    test: S.addTestPlan({ test: 'TMUA', status: 'considering' }), deadline: S.addDeadline({ title: 'Reference', date: '2027-02-01' }),
    step: (S.addPlanItems([{ key: 'k', priorityKey: 'grades', priorityTitle: 'Raise', type: 'grades', text: 'Old step', addedOn: TODAY, dueDate: '2027-01-10', requirementIds: ['r'], targetIds: [OXFORD] }]), S.getPlanItems()[0].id) };
}
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const student = (/** @type {any} */ S) => plain({ profile: S.getProfile(), deadlines: S.getDeadlines(), planItems: S.getPlanItems() });
const file = (/** @type {any[]} */ changes, /** @type {any} */ extra = {}) => ({ format: 'altiora-proposal', version: '1.0', createdAt: '2026-12-22T09:00:00Z', source: { name: 'Study helper' }, changes, ...extra });
const parse = (/** @type {any} */ x) => { const r = P.parseProposal(typeof x === 'string' ? x : JSON.stringify(x)); assert.ok(r.ok, r.errors?.join()); return r.proposal; };
const refused = (/** @type {any} */ x) => { const r = P.parseProposal(typeof x === 'string' ? x : JSON.stringify(x)); assert.equal(r.ok, false); assert.ok(r.errors.length && r.errors.length <= 6); return r.errors.join(' '); };
const set = (/** @type {string} */ id, /** @type {string} */ subject, /** @type {string} */ to, field = 'profile.predictedGrades') => ({ id, field, action: 'set', subject, to });
const results = (/** @type {any} */ S) => {
  const profile = plain(S.getProfile());
  const result = Comparison.compareTarget({ profile, target: course, records, studentCodes: ['MATH', 'PHYS', 'CHEM'], studentHLCodes: [] });
  const targets = [{ id: OXFORD, name: 'Oxford CS', result }];
  const a = Counsel.advise({ today: TODAY, years: 1, entryYear: 2028, cycleEntryYear: 2027, reason: null, profile, scale: S.GRADE_SCALES.UK_A_Level, items: plain(S.getPlanItems()), availability: { minutes: null, blocks: [] },
    targets: [{ ...targets[0], university: course.university, country: course.country, field: course.category, url: '' }], journey: plain(S.getJourney()) });
  return { targets, priorities: { priorities: a.now.map((/** @type {any} */ c) => ({ key: c.key, title: c.title })) } };
};
const accept = (/** @type {any} */ S, /** @type {any} */ proposal, /** @type {string[]} */ acceptedIds) => {
  const res = P.applyAccepted({ proposal, student: student(S), context, acceptedIds });
  assert.ok(res.ok, res.error);
  if (res.applied.length) assert.equal(S.applyReviewed(res.next), true);
  return res;
};

test('accept: a better grade is saved, and the gap analysis and priorities change', () => {
  const { S, store } = loadState();
  const before = results(S);
  assert.equal(before.targets[0].result.checks.find((/** @type {any} */ c) => /#offer$/.test(c.key)).status, 'not-met');
  assert.ok(before.priorities.priorities.some((/** @type {any} */ p) => p.key === 'review'));
  accept(S, parse(file([set('1', 'Physics', 'A')])), ['1']);
  assert.equal(JSON.parse(store.get(KEY)).profile.predictedGrades.Physics, 'A');
  const after = P.compareResults(before, results(S));
  assert.equal(after.checks.length, 1);
  assert.equal(after.checks[0].requirementId, `2027:${OXFORD}:aLevel`);
  assert.equal(after.checks[0].from, 'not-met');
  // Predicted grades now meet A*AA. One current grade alone is too few to set against it.
  assert.equal(after.checks[0].to, 'met');
  assert.ok(after.dropped.some((/** @type {any} */ p) => p.key === 'review'));
  assert.ok(!results(S).priorities.priorities.some((/** @type {any} */ p) => p.key === 'review'));
});

test('reject: nothing accepted changes nothing', () => {
  const { S, store, writes } = loadState();
  const was = store.get(KEY);
  const n = writes();
  const res = accept(S, parse(file([set('1', 'Physics', 'A')])), []);
  assert.deepEqual([res.applied, res.next], [[], {}]);
  assert.equal(store.get(KEY), was);
  assert.equal(writes(), n);
});

test('partial accept: only the accepted changes are made, in one write', () => {
  const { S, writes, test: t, deadline, step } = loadState();
  const before = student(S);
  const proposal = parse(file([
    set('a', 'Physics', 'A'), set('b', 'Chemistry', 'A*'),
    { id: 'c', field: 'profile.testPlans', action: 'update', itemId: t, value: { status: 'registered', targetDate: '2027-10-12' } },
    { id: 'd', field: 'deadlines', action: 'remove', itemId: deadline },
    { id: 'e', field: 'deadlines', action: 'add', value: { title: 'Open day', date: '2027-03-01', courseId: OXFORD } },
    { id: 'f', field: 'plan', action: 'add', value: { text: 'Do a timed paper.', dueDate: '2027-01-15' } },
    { id: 'g', field: 'plan', action: 'update', itemId: step, value: { text: 'New words' } },
  ]));
  const n = writes();
  assert.deepEqual(accept(S, proposal, ['a', 'c', 'e', 'f']).applied, ['a', 'c', 'e', 'f']);
  assert.equal(writes(), n + 1);
  const now = student(S);
  assert.deepEqual(now.profile.predictedGrades, { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' });
  assert.deepEqual(now.profile.testPlans, [{ id: t, test: 'TMUA', status: 'registered', targetDate: '2027-10-12' }]);
  assert.deepEqual(now.deadlines.map((/** @type {any} */ d) => d.title), ['Reference', 'Open day']);
  assert.equal(now.planItems[0].text, 'Old step');
  const added = now.planItems[1];
  assert.deepEqual([added.type, added.priorityTitle, added.requirementIds, added.targetIds, added.done], ['suggested', 'Suggested by Study helper', [], [], false]);
  // An accepted grade is one fact: the profile and its history say the same.
  assert.deepEqual(now.profile.gradeLog.filter((/** @type {any} */ e) => e.kind === 'predicted').map((/** @type {any} */ e) => [e.subject, e.grade]), [['Physics', 'A']]);
  // Everything a proposal can't reach is exactly as it was.
  for (const k of Object.keys(before.profile)) if (!['predictedGrades', 'testPlans', 'predictedOn', 'gradeLog'].includes(k)) assert.deepEqual(now.profile[k], before.profile[k], k);
  // The same file again: what was applied has nothing left to do.
  const again = P.reviewProposal({ proposal, student: now, context });
  assert.deepEqual(again.map((/** @type {any} */ r) => r.state), ['no-change', 'ready', 'no-change', 'ready', 'no-change', 'no-change', 'ready']);
});

test('the plan with an accepted step saves to a file and loads back', () => {
  const { S } = loadState();
  accept(S, parse(file([{ id: 'f', field: 'plan', action: 'add', value: { text: 'Do a paper.', dueDate: '2027-01-15' } }])), ['f']);
  const text = JSON.stringify(S.exportBackup());
  const other = loadState();
  assert.equal(other.S.importBackup(text).ok, true);
  assert.deepEqual(student(other.S).planItems, student(S).planItems);
});

test('review: what each change would do, and why some cannot be applied', () => {
  const { S, test: t } = loadState();
  const review = (/** @type {any[]} */ changes) => P.reviewProposal({ proposal: parse(file(changes)), student: student(S), context });
  const one = (/** @type {any} */ c) => review([{ id: '1', ...c }])[0];
  const ok = one({ field: 'profile.predictedGrades', action: 'set', subject: 'Physics', from: 'B', to: 'A', reason: 'mock' });
  assert.deepEqual([ok.state, ok.rows, ok.stale, ok.reason], ['ready', [{ label: 'Grade', before: 'B', after: 'A' }], '', 'mock']);
  assert.match(one({ field: 'profile.predictedGrades', action: 'set', subject: 'Physics', from: 'C', to: 'A' }).stale, /when it was C\. It is now B/);
  /** @type {Array<[any, RegExp]>} */ const blocked = [
    [{ field: 'profile.predictedGrades', action: 'set', subject: 'History', to: 'A' }, /isn’t one of the subjects/],
    [{ field: 'profile.predictedGrades', action: 'set', subject: 'constructor', to: 'A' }, /isn’t one of the subjects/],
    [{ field: 'profile.predictedGrades', action: 'set', subject: 'Physics', to: '7' }, /isn’t a grade on your curriculum/],
    [{ field: 'profile.predictedGrades', action: 'set', to: '38' }, /which subject/],
    [{ field: 'profile.testPlans', action: 'remove', itemId: 'gone' }, /no longer/],
    [{ field: 'deadlines', action: 'update', itemId: 'ucas-2027', value: { date: '2027-01-20' } }, /official date\. Suggestions can’t change it/],
    [{ field: 'deadlines', action: 'add', value: { title: 'x', date: '2027-01-20', courseId: 'uk-law-glasgow' } }, /isn’t on your Shortlist/],
    [{ field: 'deadlines', action: 'add', value: { title: '   ', date: '2027-01-20' } }, /no name/],
    [{ field: 'plan', action: 'add', value: { text: 'x', dueDate: '2026-12-01' } }, /already passed/],
    [{ field: 'plan', action: 'update', itemId: 'gone', value: { done: true } }, /no longer/],
  ];
  for (const [c, why] of blocked) {
    const r = one(c);
    assert.equal(r.state, 'blocked', JSON.stringify(c));
    assert.match(r.problem, why);
    // Accepting it anyway does nothing.
    assert.deepEqual(P.applyAccepted({ proposal: parse(file([{ id: '1', ...c }])), student: student(S), context, acceptedIds: ['1'] }).applied, []);
  }
  assert.equal(one({ field: 'profile.testPlans', action: 'update', itemId: t, value: { status: 'considering' } }).state, 'no-change');
});

test('IB: one predicted total, checked on its own scale', () => {
  const ib = { profile: { qualificationSystem: 'IB', subjects: ['Physics'], predictedGrades: '36', currentGrades: {}, testPlans: [] }, deadlines: [], planItems: [] };
  const change = (/** @type {any} */ c) => parse(file([{ id: '1', field: 'profile.predictedGrades', action: 'set', ...c }]));
  assert.equal(P.reviewProposal({ proposal: change({ subject: 'Physics', to: '7' }), student: ib, context })[0].state, 'blocked');
  assert.equal(P.reviewProposal({ proposal: change({ to: '7' }), student: ib, context })[0].state, 'blocked');
  assert.deepEqual(P.applyAccepted({ proposal: change({ to: '39' }), student: ib, context, acceptedIds: ['1'] }).next, { predictedGrades: '39' });
});

test('malformed files are refused whole, in words', () => {
  const good = set('1', 'Physics', 'A');
  assert.match(refused(''), /nothing to read/);
  assert.match(refused('{"format":'), /isn’t readable/);
  assert.match(refused('Here you go: {}'), /extra text around it/);
  assert.match(refused('[]'), /isn’t an Altiora suggestions file/);
  assert.match(refused('x'.repeat(P.MAX_BYTES + 1)), /too large/);
  assert.match(refused({ format: 'altiora-context' }), /shared copy/);
  assert.match(refused({ app: 'altiora', kind: 'plan' }), /saved plan/);
  assert.match(refused(file([good], { version: '9.0' })), /version 9\.0.*reads version 1\.0/);
  assert.match(refused(file([good, { ...set('2', 'Physics', 'A'), to: 'A++' }])), /Change 2: “to” isn’t a grade/);
  assert.match(refused(file([{ ...good, extra: 1 }])), /Change 1: “extra” isn’t part of this format/);
  assert.match(refused(file([good, good])), /same id/);
  assert.match(refused(file([good, set('2', 'Physics', 'A*')])), /Changes 1 and 2 are about the same thing/);
  assert.match(refused(file(Array.from({ length: 20 }, (_, i) => ({ id: String(i), field: 'plan', action: 'nope' })))), /And 15 more/);
  assert.match(refused(file([good], { source: { name: '' } })), /source\.name.*is empty/);
});

test('a proposal cannot reach requirements, courses or anything else', () => {
  for (const field of ['requirements', 'requirements.2027:uk-cs-oxford:aLevel', 'targets', 'shortlist', 'profile.subjects', 'profile.qualificationSystem', 'profile.notes', 'meta', '__proto__']) {
    assert.match(refused(file([{ id: '1', field, action: 'set', to: 'A' }])), /tries to change .*Suggestions can only change/, field);
  }
  const { S, store } = loadState();
  const was = JSON.parse(store.get(KEY));
  S.applyReviewed({ currentGrades: { Physics: 'A' }, shortlist: [], profile: { notes: 'x' }, meta: null, requirements: {}, notes: 'x', subjects: [] });
  const now = JSON.parse(store.get(KEY));
  assert.deepEqual(now.profile.currentGrades, { Physics: 'A' });
  assert.deepEqual(now.profile.gradeLog.map((/** @type {any} */ e) => [e.kind, e.subject, e.grade]), [['working', 'Physics', 'A']], 'the grade and its history are one fact');
  now.profile.currentGrades = was.profile.currentGrades;
  now.profile.gradeLog = was.profile.gradeLog;
  assert.deepEqual(now, was);
  // The data files are only ever read here.
  for (const f of ['proposals.js', 'shared-context.js']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /requirementsCycle|AltioraOfficialDates|courseRequirements/, f);
});

test('the store takes all of it or none of it', () => {
  const { S, store } = loadState();
  const was = store.get(KEY);
  for (const bad of [null, { currentGrades: { Physics: 'Z' } }, { predictedGrades: { Physics: '7' } }, { testPlans: [{ test: 'NOPE' }] }, { deadlines: 'x' },
    { currentGrades: { Physics: 'A' }, planItems: [{ text: 'no dates' }] }, { deadlines: Array.from({ length: 101 }, () => ({ title: 'x', date: '2027-01-01' })) }]) {
    assert.equal(S.applyReviewed(bad), false, JSON.stringify(bad)?.slice(0, 60));
    assert.equal(store.get(KEY), was);
  }
  const { S: full } = loadState();
  for (let i = 0; i < 20; i++) full.addTestPlan({ test: 'SAT', status: 'planned' });
  const res = P.applyAccepted({ proposal: parse(file([{ id: '1', field: 'profile.testPlans', action: 'add', value: { test: 'ACT', status: 'planned' } }])), student: student(full), context, acceptedIds: ['1'] });
  assert.equal(res.ok, false);
  assert.match(res.error, /more than 20 tests/);
});

test('the inputs are never changed', () => {
  const { S } = loadState();
  const st = student(S);
  const proposal = parse(file([set('1', 'Physics', 'A'), set('2', 'Physics', 'A', 'profile.currentGrades'), { id: '3', field: 'plan', action: 'remove', itemId: st.planItems[0].id }]));
  const was = JSON.stringify([st, proposal]);
  P.applyAccepted({ proposal, student: st, context, acceptedIds: ['1', '2', '3'] });
  assert.equal(JSON.stringify([st, proposal]), was);
});
