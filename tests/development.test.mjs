/* Academic development, test coaching, projects and discovery (Prompt 4).
 * The letters are the acceptance scenarios of the brief. The 24-month one (I)
 * runs in a browser: tests/e2e/development.e2e.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadCourses } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** @type {any} */ const Counsel = require('../counsel.js');
/** @type {any} */ const Progress = require('../progress.js');
/** @type {any} */ const Activities = require('../activities.js');
/** @type {any} */ const Projects = require('../projects.js');
/** @type {any} */ const Outcomes = require('../outcomes.js');
/** @type {any} */ const Opps = require('../data/opportunities.js');
/** @type {any} */ const Sittings = require('../data/deadlines/sat-act.js');
const State = (store = new Map()) => { const localStorage = { getItem: (/** @type {string} */ k) => store.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => store.set(k, v), removeItem: (/** @type {string} */ k) => store.delete(k) };
  return vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'state.js'), 'utf8')}\n;AltioraState`, { window: { localStorage }, localStorage, structuredClone, console }); };

const TODAY = '2026-12-22', AL = ['A*', 'A', 'B', 'C', 'D', 'E'];
/** @param {any} [o] @returns {any} */
const student = ({ profile = {}, ...o } = {}) => ({ today: TODAY, years: 1, entryYear: 2028, cycleEntryYear: 2027, targets: [], fields: [], scale: AL, items: [], availability: { minutes: 180, blocks: [] }, sittings: Sittings, opportunities: Opps.RECORDS, ...o,
  profile: { qualificationSystem: 'UK_A_Level', subjects: ['Maths', 'Physics'], predictedGrades: { Maths: 'B', Physics: 'B' }, gradeLog: [], attempts: [], testPlans: [], projects: [], stories: 0, ...profile } });
let n = 0;
/** @param {any} o @returns {any} */
const mark = o => ({ id: `m${++n}`, subject: 'Physics', kind: 'assessment', grade: 'C', score: null, outOf: null, topic: 'Mechanics', difficulty: 'application', feedback: '', ...o });
/** @param {any} t @param {string} doneOn @param {any} [o] */
const done = (t, doneOn, o = {}) => ({ id: `i${++n}`, data: {}, params: {}, status: 'open', origin: 'altiora', targetIds: [], addedOn: doneOn, dueDate: doneOn, ...t, done: true, doneOn, ...o });
/** @param {any} s @param {string} start */
const card = (s, start) => Counsel.advise(s).all.find((/** @type {any} */ c) => c.key.startsWith(start));
const project = (/** @type {any} */ o) => ({ id: 'p1', title: 'Study site', field: 'cs', stage: 'live', kind: 'product', goal: '', outcome: '', milestones: [], log: [], feedback: '', change: '', reflection: '', startedOn: '2026-09-01', pausedOn: '', endedOn: '', story: '', activity: '', ...o });
const CLAIMS = /\bapp\b|chance|likel|guarantee|probab|impress|stand out|admissions? tutor/i;

/* ─── A. Academic development ─── */
test('A: advice about a weak topic gets more specific as the student says more', () => {
  const log = [mark({ date: '2026-12-10', topic: '' })];
  const one = card(student({ profile: { gradeLog: log } }), 'fix:');
  assert.match(one.why, /^On Physics you said/);
  assert.doesNotMatch(one.title, /Mechanics/);
  const topic = card(student({ profile: { gradeLog: [mark({ date: '2026-11-10', difficulty: 'concepts' }), mark({ date: '2026-12-10' })] } }), 'fix:');
  assert.match(topic.why, /recent Physics marks suggest Mechanics needs attention: it came up in 2 of the last 2/);
  const both = [mark({ date: '2026-11-10' }), mark({ date: '2026-12-10' })], same = card(student({ profile: { gradeLog: both } }), 'fix:');
  assert.match(same.why, /You’ve named Mechanics 2 times in Physics tests, for the same reason: “I knew it but couldn’t use it/);
  assert.match(same.tasks[0].text, /Mechanics/);
});
test('A: a round that didn’t settle it is followed by different work, then by a person', () => {
  const texts = [], log = [mark({ id: 'a0', date: '2026-10-01' })], items = [];
  for (let round = 0; round < 4; round++) {
    const today = `2026-${10 + Math.floor(round * 0.7)}-${20 + round}`, c = card(student({ today, items, profile: { gradeLog: [...log] } }), 'fix:'), t = c.tasks[0];
    texts.push(t.text);
    items.push(done(t, today));
    log.push(mark({ id: `a${round + 1}`, date: today }));
    if (round === 1) { assert.match(c.why, /one round/); assert.match(t.text, /unfamiliar questions on Mechanics/); assert.match(Counsel.guideFor(t).steps[2], /lost mark/); }
    if (round === 3) { assert.equal(t.type, 'meeting'); assert.match(c.why, /Three rounds/); }
  }
  assert.equal(new Set(texts).size, 4);
});
test('A: a better result changes the advice, and never the prediction', () => {
  const s = student({ profile: { gradeLog: [mark({ date: '2026-10-10', grade: 'C' }), mark({ date: '2026-12-15', grade: 'B', topic: 'Waves', difficulty: 'timing' })] } }), c = card(s, 'fix:');
  assert.match(c.title, /Waves/);
  assert.match(c.why, /moved from C to B/);
  assert.equal(c.tasks[0].type, 'fix-timing');
  assert.deepEqual(s.profile.predictedGrades, { Maths: 'B', Physics: 'B' });
});
test('six kinds of difficulty, each with three rounds of its own work', () => {
  assert.deepEqual(Progress.DIFFICULTIES.map((/** @type {any} */ d) => d.id), JSON.parse(JSON.stringify(State().DIFFICULTIES)));
  const all = [];
  for (const d of Progress.DIFFICULTIES) {
    assert.equal(Progress.FIXES[d.id].length, 3, d.id);
    for (let r = 0; r < 3; r++) for (const t of ['Mechanics', '']) { const f = Progress.fix(d.id, r, t); all.push(f.text + t); assert.doesNotMatch(JSON.stringify(f), /\{t\}|undefined|\bon on\b/); assert.doesNotMatch(JSON.stringify(f), CLAIMS); assert.ok(f.steps.length === 3 && f.minutes >= 20 && f.minutes <= 60); }
  }
  assert.equal(new Set(all).size, all.length);
});
test('what a teacher said is kept and never read; the student’s choices decide the practice', () => {
  const agenda = done({ key: 'review:agenda', type: 'agenda', priorityKey: 'review' }, '2026-12-10');
  const met = (/** @type {any} */ data) => done({ key: 'review:meeting', type: 'meeting', priorityKey: 'review', data }, '2026-12-15');
  const s = (/** @type {any} */ data) => student({ reason: 'improve', items: [agenda, met(data)] });
  const free = card(s({ topic: 'Waves', feedback: 'Runs out of time and makes careless slips' }), 'review').tasks[2];
  assert.equal(free.text, 'Practise Waves with four questions');
  const chosen = card(s({ topic: 'Waves', difficulty: 'timing', feedback: 'x' }), 'review').tasks[2];
  assert.match(chosen.text, /^Do one section on Waves against a clock/);
  const found = (/** @type {any} */ data) => card(student({ items: [done({ key: 'pattern:find', type: 'error-pattern', data }, '2026-12-20')] }), 'fix:');
  assert.equal(found({ pattern: 'mostly timing' }), undefined, 'a note is not a choice');
  assert.equal(found({ subject: 'Maths', group: 'careless', topic: 'Algebra' }).tasks[0].type, 'fix-careless');
});
test('own targets and published requirements are used, and a percentage is never made a grade', () => {
  const c = card(student({ profile: { gradeLog: [mark({ date: '2026-10-01', kind: 'target', grade: 'A', topic: '', difficulty: '' }), mark({ date: '2026-12-15' })] } }), 'fix:');
  assert.match(c.why, /Your own target is A\./);
  const pct = student({ profile: { gradeLog: [mark({ date: '2026-12-15', grade: '', score: 90, outOf: 100 }), mark({ date: '2026-10-01', kind: 'target', grade: 'A', topic: '', difficulty: '' })] } });
  assert.deepEqual(Progress.aims({ entries: pct.profile.gradeLog, subjects: ['Physics'], scale: AL, predicted: null }), [], '90% says nothing about a grade');
  assert.doesNotMatch(JSON.stringify(Counsel.advise(pct).all), /from .* to A\*/);
});

/* ─── B, C. Test coaching ─── */
const sat = [{ id: 'a', test: 'SAT', date: '2026-10-01', official: false, total: 990, sections: { math: 530, rw: 460 }, weak: '' }, { id: 'b', test: 'SAT', date: '2026-12-15', official: false, total: 1240, sections: {}, weak: '' }];
const US = { qualificationSystem: 'US_AP', subjects: ['AP Calculus BC'], predictedGrades: null };
test('B: 990 then 1240 is recognised, kept as practice, and nothing is guessed about the parts', () => {
  const s = student({ profile: { ...US, attempts: sat, testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '', target: 1400 }] } }), c = card(s, 'test-review:SAT');
  assert.match(c.why, /practice score was 1240\. Your total went up by 250, from 990/);
  assert.match(c.why, /Your own target is 1400, so there are 160 to go/);
  assert.match(c.why, /can’t tell which part changed/);
  assert.match(c.claim.text, /isn’t an official result/);
  assert.doesNotMatch(c.why, /lowest section|Math went|Reading and Writing went/);
  assert.deepEqual(c.tasks.map((/** @type {any} */ t) => t.type), ['test-sections', 'test-review', 'test-topic', 'test-timed']);
  const full = card(student({ profile: { ...US, attempts: [sat[0], { ...sat[1], sections: { math: 660, rw: 580 } }] } }), 'test-review:SAT');
  assert.match(full.why, /Reading and Writing is your lowest section/);
  assert.doesNotMatch(JSON.stringify([c, full]), CLAIMS);
});
test('B: an official score is never compared with practice', () => {
  const x = Progress.testSummary([...sat, { id: 'c', test: 'SAT', date: '2026-12-20', official: true, total: 1180, sections: {} }], 'SAT');
  assert.equal(x.change, null);
  assert.equal(x.last.official, true);
  assert.equal(Progress.testSummary([...sat.slice(0, 1), { ...sat[1], official: true, id: 'z', date: '2026-11-01' }, { ...sat[1], id: 'c', date: '2026-12-20', total: 1100 }], 'SAT').change, 110, 'practice with the practice before it');
});
test('B: topics are used by the student’s own names, one not practised yet first', () => {
  const attempts = [{ ...sat[0], weak: 'Quadratics' }, { ...sat[1], sections: { math: 660, rw: 580 }, weak: 'Punctuation, quadratics' }], s = (/** @type {any[]} */ items) => student({ items, profile: { ...US, attempts } });
  const c = card(s([]), 'test-review:SAT'), drill = c.tasks.find((/** @type {any} */ t) => t.type === 'test-topic');
  assert.match(c.why, /You’ve named Quadratics 2 times/);
  assert.doesNotMatch(JSON.stringify(c), /weakest topic/i);
  const other = card(s([done({ key: 'x', type: 'test-topic', params: { test: 'SAT', topic: drill.params.topic } }, '2026-12-16')]), 'test-review:SAT').tasks.find((/** @type {any} */ t) => t.type === 'test-topic');
  assert.notEqual(other.params.topic, drill.params.topic);
  // How the marks went decides how to practise.
  const timed = card(s([done({ key: 'test-review:b', type: 'test-review', params: { test: 'SAT' }, data: { topic: 'Quadratics', group: 'timing' } }, '2026-12-16')]), 'test-review:SAT').tasks.find((/** @type {any} */ t) => t.type === 'test-topic');
  assert.match(timed.text, /SAT: do one section on Quadratics against a clock/);
});
test('C: another sitting moves the preparation; close to it, no more full papers', () => {
  const at = (/** @type {string} */ targetDate) => card(student({ profile: { ...US, attempts: sat, testPlans: [{ id: 't', test: 'SAT', status: 'registered', targetDate }] } }), 'test-review:SAT');
  const far = at('2027-03-13').tasks.pop(), later = at('2027-06-05').tasks.pop(), near = at('2027-01-02');
  assert.equal(far.anchorDate, '2027-03-13');
  assert.equal(later.anchorDate, '2027-06-05');
  assert.ok(far.date <= '2027-03-06' && far.date > TODAY);
  assert.ok(!near.tasks.some((/** @type {any} */ t) => t.type === 'test-timed'));
  assert.match(near.title, /rested/);
  const busy = card(student({ availability: { minutes: 120, blocks: [{ kind: 'exams', title: 'Mocks', from: '2027-01-04', to: '2027-01-15' }] }, profile: { ...US, attempts: sat } }), 'test-review:SAT');
  assert.match(busy.why, /exams come first/);
  assert.ok(busy.tasks[0].week >= 3);
});
test('an official score below the student’s own target asks whether to sit again; stopping is an answer', () => {
  const s = (/** @type {any} */ o) => student({ profile: { ...US, attempts: [{ id: 'o', test: 'SAT', date: '2026-12-05', official: true, total: 1240, sections: {} }], testPlans: [{ id: 't', test: 'SAT', status: 'taken', targetDate: '2026-12-05', ...o }] } });
  assert.equal(card(s({}), 'test-again'), undefined, 'no target of their own, so no question');
  assert.equal(card(s({ target: 1200 }), 'test-again'), undefined);
  const c = card(s({ target: 1400 }), 'test-again');
  assert.equal(c.tasks[0].type, 'test-again');
  assert.match(c.either, /Stopping/);
  assert.deepEqual(Outcomes.effects({ type: 'test-again', params: { test: 'SAT' } }, 'again', { today: TODAY, entryYear: 2028 }), [{ do: 'testPlan', test: 'SAT', status: 'planned', date: '' }]);
  // Practice after that decision doesn’t mark the test as taken again.
  const S = State(); S.addRecord('attempts', { test: 'SAT', official: true, date: '2026-12-05', total: 1240, sections: {} });
  assert.equal(S.getProfile().testPlans[0].status, 'taken');
  S.setTestPlan('SAT', 'planned', '');
  S.addRecord('attempts', { test: 'SAT', official: false, date: '2026-12-15', total: 1300, sections: {} });
  assert.equal(S.getProfile().testPlans[0].status, 'planned');
});
test('every test has official pages, and only a checked one has a scale', () => {
  for (const { id } of State().TESTS) if (id !== 'Other') { const p = Progress.pagesFor(id); assert.ok(p?.source.url.startsWith('https://'), id); assert.ok(p.checked, id); }
  assert.ok(!('sections' in Progress.pagesFor('TARA')));
});

/* ─── D to H. Activities and projects ─── */
test('the library covers every field, at three levels, and claims nothing', () => {
  const wanted = new Set(loadCourses().map((/** @type {any} */ c) => c.category));
  assert.deepEqual(Object.keys(Activities.FIELDS).sort(), [...wanted].sort());
  const seen = new Set(), kinds = Projects.KINDS.map((/** @type {any} */ k) => k.id);
  for (const [f, v] of /** @type {any[]} */ (Object.entries(Activities.FIELDS))) {
    assert.ok(v.activities.length >= 3, f);
    for (const l of ['develop', 'extend']) assert.ok(v.projects.filter((/** @type {any} */ p) => p.level === l).length >= 2, `${f} ${l}`);
    for (const a of [...v.activities, ...v.projects]) { assert.ok(!seen.has(a.id), a.id); seen.add(a.id); assert.doesNotMatch(JSON.stringify(a), CLAIMS, a.id); assert.doesNotMatch(JSON.stringify(a), /universities (want|look|expect|require)/i); }
    for (const p of v.projects) { assert.ok(p.name.length <= 28, p.id); assert.ok(kinds.includes(p.kind) && p.parts.length >= 4 && p.goal && p.outcome && p.needs, p.id); assert.ok(p.parts.every((/** @type {any} */ x) => x[0].length <= 200 && x[1] <= 300), p.id); }
  }
  assert.deepEqual(kinds, JSON.parse(JSON.stringify(State().PROJECT_KINDS)));
  assert.deepEqual(Projects.LOG.map((/** @type {any} */ l) => l.id).sort(), [...State().PROJECT_LOG].sort());
  assert.deepEqual(Projects.STAGES.map((/** @type {any} */ l) => l.id), [...State().PROJECT_STAGES]);
});
test('D: Year 10 with no interests gets two short things to compare', () => {
  const c = card(student({ years: 3, entryYear: 2030, profile: { subjects: [], predictedGrades: null } }), 'try-two');
  assert.equal(c.tasks.filter((/** @type {any} */ t) => t.type === 'activity').length, 2);
  assert.ok(c.tasks.every((/** @type {any} */ t) => t.minutes <= 60));
  assert.match(c.claim.text, /aren’t required/);
});
test('D: liking the same subject twice leads to something deeper in it, not a tenth taster', () => {
  const liked = (/** @type {string} */ id, /** @type {string} */ field, /** @type {string} */ on) => done({ key: `activity:${id}`, type: 'activity', params: { activity: id, field } }, on, { outcome: 'liked' });
  const s = student({ years: 3, entryYear: 2030, profile: { subjects: [], predictedGrades: null }, items: [liked('cs-automate', 'cs', '2026-09-20'), liked('cs-explain', 'cs', '2026-11-01')] }), a = Counsel.advise(s);
  assert.equal(a.all.find((/** @type {any} */ c) => c.key.startsWith('start:')).tasks[0].params.field, 'cs');
  assert.ok(!a.all.some((/** @type {any} */ c) => c.key === 'try-two'));
});
test('E: a substantial product is taken further, one real step at a time', () => {
  const s = (/** @type {any} */ p) => student({ fields: ['cs'], profile: { projects: [project(p)] } });
  const all = Counsel.advise(s({})).all.filter((/** @type {any} */ c) => ['projects', 'exploration'].includes(c.area));
  assert.equal(all[0].tasks[0].type, 'project-aim');
  assert.ok(!all.some((/** @type {any} */ c) => /^(activity|start|try-two)/.test(c.key)), 'nothing unrelated beside it');
  /** @type {any} */ let p = project({ goal: 'Help students revise' });
  const seen = [];
  for (let i = 0; i < 12; i++) { const x = Projects.next(p); seen.push(x.text); assert.ok(Counsel.guideFor({ type: x.type, params: { move: x.move, round: String(x.round) } }, p).steps.length === 3); p = { ...p, log: [...p.log, { on: TODAY, kind: x.move, text: 'x' }] }; }
  assert.deepEqual(seen.slice(0, 6).map(x => x.split(' ')[0]), ['ask', 'test', 'fix', 'count', 'write', 'look']);
  assert.ok(new Set(seen).size >= 11, 'a second round is different work');
  assert.equal(Projects.levelIn({ field: 'cs', projects: [project({})] }), 2);
  assert.equal(Activities.choose({ field: 'cs', level: 2, done: [] })?.item.level, 'extend', 'never an introduction');
});
test('E: the student’s own parts and dates come before anything Altiora suggests', () => {
  const p = project({ goal: 'x', milestones: [{ id: 'm1', text: 'Interview five users', minutes: 60, date: '', doneOn: '2026-12-01' }, { id: 'm2', text: 'Add search', minutes: 90, date: '2027-01-20', doneOn: '' }] });
  const a = Counsel.advise(student({ fields: ['cs'], profile: { projects: [p] } })), c = a.all.find((/** @type {any} */ x) => x.key === 'project:p1');
  assert.equal(c.tasks[0].text, 'Study site: add search');
  assert.equal(c.tasks[0].date, '2027-01-20');
  assert.match(c.why, /1 of 2 parts are done/);
  const row = a.roadmap.steps.find((/** @type {any} */ x) => x.id === 'part:p1:m2');
  assert.ok(row && row.from === '2027-01-20' && row.sure === 'student', 'and the date is on the roadmap');
});
test('F: a finished project is kept, and becomes a story bank entry from its own record', () => {
  const p = project({ stage: 'done', endedOn: TODAY, goal: 'Help students revise', reflection: 'Ask earlier.', log: [{ on: TODAY, kind: 'improve', text: 'Rebuilt search.' }, { on: TODAY, kind: 'measure', text: '40 people came back.' }] }), e = Projects.story(p);
  assert.match(e.whatIDid, /Rebuilt search/);
  assert.match(e.description, /40 people/);
  assert.match(e.whatItTaught, /Ask earlier/);
  const S = State(), id = S.addAchievement(e);
  assert.ok(id);
  const c = card(student({ fields: ['cs'], profile: { projects: [p], stories: 1 } }), 'next:');
  assert.equal(c.tasks[0].type, 'project-next');
  assert.equal(Outcomes.effects({ type: 'project-next', params: { project: 'p1' } }, 'further', { today: TODAY, entryYear: 2028 })[0].patch.stage, 'live');
});
test('G: a change of field changes what comes next and keeps what was done', () => {
  const p = project({ id: 'e', field: 'engineering', title: 'Bike light', stage: 'done', endedOn: '2026-05-01', log: Array.from({ length: 5 }, () => ({ on: '2026-04-01', kind: 'improve', text: 'x' })) });
  const c = card(student({ fields: ['economics'], profile: { projects: [p], stories: 1 } }), 'start:');
  assert.equal(c.tasks[0].params.field, 'economics');
  assert.equal(Activities.find(c.tasks[0].params.activity).level, 1, 'what they can do carries over, at a new subject’s own start');
});
test('H: before mocks, or with an hour a week, work nobody set waits', () => {
  const p = { projects: [project({ goal: 'x' })], gradeLog: [mark({ date: '2026-12-15' })] };
  const free = Counsel.advise(student({ fields: ['cs'], profile: p }));
  assert.ok(free.now.some((/** @type {any} */ c) => c.area === 'projects'));
  const mocks = Counsel.advise(student({ fields: ['cs'], profile: p, availability: { minutes: 120, blocks: [{ kind: 'exams', title: 'Mocks', from: '2027-01-06', to: '2027-01-15' }] } }));
  assert.ok(!mocks.now.some((/** @type {any} */ c) => ['projects', 'exploration'].includes(c.area)));
  assert.equal(mocks.waits.find((/** @type {any} */ w) => w.key === 'project:p1').why, 'After your exams.');
  assert.ok(mocks.now.some((/** @type {any} */ c) => c.area === 'academics'), 'the weak topic comes first');
});
test('what a student sets aside or has finished isn’t suggested again', () => {
  const liked = done({ key: 'activity:cs-automate', type: 'activity', params: { activity: 'cs-automate', field: 'cs' } }, '2026-10-01', { outcome: 'liked' });
  const first = card(student({ fields: ['cs'], items: [liked] }), 'start:');
  assert.ok(first, 'liking the work leads to a real project');
  const aside = { ...done(first.tasks[0], '2026-11-20'), done: false, status: 'dismissed' };
  const second = card(student({ fields: ['cs'], items: [liked, aside] }), 'start:');
  assert.notEqual(second.key, first.key);
});
test('discovery: lasting pages, no dates or promises, and something for every field', () => {
  for (const f of Object.keys(Activities.FIELDS)) assert.ok(Opps.forField(f).length >= 2, f);
  for (const o of Opps.RECORDS) {
    assert.ok(o.url.startsWith('https://') && o.checked && Opps.KINDS[o.kind], o.id);
    assert.ok(o.fields.every((/** @type {string} */ f) => Activities.FIELDS[f]), o.id);
    assert.doesNotMatch(`${o.what} ${o.who ?? ''}`, /\b20\d\d\b|deadline|£|\$/, o.id);
    assert.doesNotMatch(o.what, CLAIMS);
  }
});
test('version 7 saves load, and a project keeps everything through a save', () => {
  const store = new Map([['altiora_state_v1', JSON.stringify({ schemaVersion: 7, profile: { projects: [{ id: 'old', title: 'Old', field: 'cs', stage: 'feedback', feedback: 'Hard to read', startedOn: '2026-01-01' }], testPlans: [{ id: 't', test: 'SAT', status: 'planned', targetDate: '' }] } })]]);
  const S = State(store), p = () => JSON.parse(JSON.stringify(S.getProfile().projects[0]));
  assert.deepEqual([p().stage, p().feedback, p().milestones, p().log], ['feedback', 'Hard to read', [], []]);
  assert.equal(Projects.next(p()).id, 'feedback', 'and carries on from the same step');
  S.updateRecord('projects', 'old', { milestones: [{ text: 'Part one', date: '2027-01-10' }, { text: ' ' }] });
  S.logProject('old', 'needs', 'They want search');
  assert.equal(S.logProject('old', 'nonsense', 'x'), false);
  assert.equal(p().milestones.length, 1);
  assert.equal(S.updateTestPlan('t', { target: 1400 }), true);
  const again = State(store);
  assert.equal(again.getProfile().projects[0].log[0].text, 'They want search');
  assert.equal(again.getProfile().testPlans[0].target, 1400);
});

test('series: only marks that can fairly be set side by side, oldest first', () => {
  const scale = ['A*', 'A', 'B', 'C'], e = (/** @type {any} */ o) => ({ id: o.date, subject: 'Physics', kind: 'assessment', grade: '', score: null, outOf: null, date: '2026-10-01', topic: '', feedback: '', ...o });
  const entries = [e({ grade: 'B', date: '2026-12-01' }), e({ grade: 'C', date: '2026-10-01' }), e({ grade: 'A', date: '2026-11-01', kind: 'homework' }), e({ score: 30, outOf: 40, date: '2026-11-10' }), e({ grade: '7', date: '2026-11-20' })];
  const run = Progress.series({ entries, subject: 'Physics', kind: 'assessment', scale });
  assert.deepEqual(run.map((/** @type {any} */ x) => x.grade), ['C', 'B']);
  assert.deepEqual(Progress.series({ entries, subject: 'Chemistry', kind: 'assessment', scale }), []);
  assert.equal(Progress.trend({ entries: entries.slice(0, 1), subject: 'Physics', kind: 'assessment', scale }), null);
});

/* The result My progress opens with. */
/** @param {any} [o] @returns {any} */
const gain = (o = {}) => Progress.latestGain({ gradeLog: [], attempts: [], projects: [], scale: AL, today: TODAY, ...o });
/** @param {string} date @param {number} total @param {any} [o] */
const paper = (date, total, o = {}) => ({ id: `s${date}`, test: 'SAT', official: false, date, version: '', total, sections: {}, weak: '', note: '', ...o });
const PART = { id: 'p1', title: 'Study site', milestones: [{ text: 'first page', doneOn: '2026-12-01' }, { text: 'add search', doneOn: '' }] };

test('latest improvement: an SAT practice total that rose from 990 to 1240', () => {
  const g = gain({ attempts: [paper('2026-10-10', 990), paper('2026-12-12', 1240)] });
  assert.deepEqual([g.area, g.name, g.kind, g.from, g.to, g.by, g.fromDate, g.on], ['tests', 'SAT', 'practice', '990', '1240', 250, '2026-10-10', '2026-12-12']);
});

test('latest improvement: the newest rise wins, whether a grade or a test', () => {
  const attempts = [paper('2026-10-10', 990), paper('2026-12-12', 1240)], rise = (/** @type {string} */ to) => [mark({ date: '2026-10-20', grade: 'C' }), mark({ date: to, grade: 'B' })];
  assert.equal(gain({ attempts, gradeLog: rise('2026-12-15') }).area, 'grades');
  assert.equal(gain({ attempts, gradeLog: rise('2026-12-01') }).area, 'tests');
});

test('latest improvement: a fall, no change or a single result is never shown as one', () => {
  assert.equal(gain({ attempts: [paper('2026-10-10', 1240), paper('2026-12-12', 990)] }), null);
  assert.equal(gain({ attempts: [paper('2026-12-12', 1240)] }), null);
  assert.equal(gain({ gradeLog: [mark({ date: '2026-10-20', grade: 'B' }), mark({ date: '2026-12-01', grade: 'C' })] }), null);
  assert.equal(gain({ gradeLog: [mark({ date: '2026-10-20', grade: 'B' }), mark({ date: '2026-12-01', grade: 'B' })] }), null);
  // An earlier rise doesn't hide a fall since.
  assert.equal(gain({ attempts: [paper('2026-10-10', 990), paper('2026-11-10', 1240), paper('2026-12-12', 1100)] }), null);
});

test('latest improvement: only results of the same kind are compared, and predicted grades never count', () => {
  assert.equal(gain({ attempts: [paper('2026-10-10', 990), paper('2026-12-12', 1240, { official: true })] }), null);
  assert.equal(gain({ gradeLog: [mark({ date: '2026-10-20', grade: 'C' }), mark({ date: '2026-12-01', grade: 'B', kind: 'working' })] }), null);
  assert.equal(gain({ gradeLog: [mark({ date: '2026-10-20', grade: 'C', kind: 'predicted' }), mark({ date: '2026-12-01', grade: 'A', kind: 'predicted' })] }), null);
});

test('latest improvement: with no better result, the newest finished part of a project', () => {
  const g = gain({ projects: [PART] });
  assert.deepEqual([g.area, g.name, g.text], ['projects', 'Study site', 'first page']);
  assert.equal(gain({ projects: [PART], attempts: [paper('2026-10-10', 990), paper('2026-11-12', 1240)] }).area, 'tests');
});

test('latest improvement: nothing older than 90 days, and nothing dated ahead', () => {
  const pair = (/** @type {string} */ d) => gain({ attempts: [paper('2026-05-10', 990), paper(d, 1240)] });
  assert.ok(pair('2026-09-23'));
  assert.equal(pair('2026-09-22'), null);
  assert.equal(pair('2026-12-23'), null);
  assert.equal(gain({ projects: [{ ...PART, milestones: [{ text: 'x', doneOn: '2026-08-01' }] }] }), null);
});
