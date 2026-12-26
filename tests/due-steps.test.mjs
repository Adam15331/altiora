// @ts-check
/* Every official date that asks a student to do something reaches the weekly plan before it closes, whatever kind of date it is and
 * whichever course it belongs to. The sweep reads the recorded dates themselves, so a new record is covered on the day it is added. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { site, plain } from './helpers/site.mjs';

const Notes = createRequire(import.meta.url)('../data/deadlines/steps.js');
const CUHK = 'hk-architecture-cuhk', UCL = 'uk-architecture-ucl';
const day = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const student = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => ({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'], yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, ...profile }, ...rest });
const on = (/** @type {string} */ now, /** @type {any} */ saved) => site({ now: `${now}T10:00:00`, saved });
const titles = (/** @type {any} */ w) => plain(w.due.map((/** @type {any} */ c) => c.title)), at = (/** @type {any} */ w) => plain(w.due.map((/** @type {any} */ c) => c.tasks[0].anchorDate ?? ''));
const said = (/** @type {Record<string, string>} */ a) => ({ applications: {}, answers: Object.fromEntries(Object.entries(a).map(([k, value]) => [k, { value, on: '2026-12-24' }])) });

test('every recorded application, registration and separate test date is in the plan five days before it', () => {
  const { E, Dates } = site(), missing = [];
  for (const r of Dates.records) {
    const a = r.applies, coded = !!a.test || /\b(LNAT|UCAT|ESAT|TMUA|TARA|STEP)\b/.test(r.title);
    // Sitting a coded test follows its registration, which is the step. STEP waits for an offer that asks for it (below).
    if (!['application', 'test-registration', 'test'].includes(r.kind) || (r.kind === 'test' && coded) || a.test === 'STEP') continue;
    const wants = /** @type {(c: any) => boolean} */ (c => (coded ? E.assess(c).extras.some((/** @type {any} */ e) => e.kind === 'test' && !e.optional && r.title.includes(e.name)) : true));
    const c = E.list.find((/** @type {any} */ x) => (!a.courseIds || a.courseIds.includes(x.id)) && (!a.universities || a.universities.includes(x.university)) && (!a.country || x.country === a.country) && !a.exceptCourseIds?.includes(x.id) && !a.exceptUniversities?.includes(x.university) && wants(x));
    assert.ok(c, `${r.id}: no course to check it with`);
    const last = r.endDate ?? r.date, w = on(day(last, -5), student({}, { shortlist: [c.id] })).E.week();
    if (!at(w).includes(last)) missing.push(`${r.id} (${c.id})`);
  }
  assert.deepEqual(missing, []);
});

test('a test only an offer can ask for is suggested once there is an offer, and not before', () => {
  const id = 'uk-maths-cambridge', w = (/** @type {any} */ more) => on('2027-04-29', student({ subjects: ['Mathematics', 'Further Mathematics', 'Physics'] }, { shortlist: [id], journey: { answers: {}, applications: { [id]: { status: 'submitted', on: '2026-10-01', ...more } } } })).E.week();
  assert.ok(!titles(w({})).includes('Register for the STEP'));
  assert.equal(titles(w({ decision: 'conditional', decidedOn: '2027-01-20' }))[0], 'Register for the STEP');
});

test('a drawing question due before anything else leads, and the rest follow in date order', () => {
  const w = on('2026-12-24', student({ qualificationSystem: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'English A: Literature HL', 'Geography SL', 'French B SL', 'Visual Arts SL'], predictedGrades: '38' }, { shortlist: ['hk-architecture-hku', UCL, CUHK], journey: said({ 'jupas:2027': 'no' }) })).E.week();
  assert.equal(titles(w)[0], 'Get your drawing test question for CUHK Architecture');
  const dates = at(w).filter(Boolean);
  assert.deepEqual(dates, [...dates].sort());
  for (const d of ['2027-01-03', '2027-01-07', '2027-01-10']) assert.ok(dates.includes(d), d);
});

test('the way they are applying is asked, never guessed from the qualification, and every step stays conditional until they say', () => {
  for (const [qualificationSystem, subjects] of /** @type {[string, string[]][]} */ ([['HK_DSE', ['Mathematics', 'Physics']], ['UK_A_Level', ['Mathematics', 'Physics']]])) {
    const { E } = on('2026-12-24', student({ qualificationSystem, subjects }, { shortlist: [CUHK] })), w = E.week();
    assert.match(w.questions[0].text, /through JUPAS\?/, qualificationSystem);
    assert.ok(titles(w).filter((/** @type {string} */ t) => /CUHK|Chinese University/.test(t)).every((/** @type {string} */ t) => t.startsWith('If you’re applying outside JUPAS')), titles(w).join(' | '));
  }
});

test('an answer keeps one set of dates in the plan, and changing it brings the question back', () => {
  const dates = (/** @type {string} */ v) => { const { E } = on('2026-12-24', student({}, { shortlist: [CUHK], journey: said({ 'jupas:2027': v }) })); return plain(E.position().dates.filter((/** @type {any} */ d) => d.sourceType === 'official').map((/** @type {any} */ d) => d.date)); };
  assert.deepEqual(dates('no'), ['2027-01-03', '2027-01-07', '2027-01-10']);
  assert.deepEqual(dates('yes'), ['2027-05-02', '2027-05-09']);
  const { E, S } = on('2026-12-24', student({}, { shortlist: [CUHK] })), q = E.week().questions[0];
  E.apply(q.options.find((/** @type {any} */ o) => o.value === 'yes').effects);
  assert.ok(!E.week().questions.some((/** @type {any} */ x) => x.id === q.id));
  E.apply([{ do: 'unanswer', id: q.id }]);
  assert.equal(E.week().questions[0].id, q.id);
  E.apply(q.options.find((/** @type {any} */ o) => o.value === 'unsure').effects);
  assert.ok(!E.week().questions.some((/** @type {any} */ x) => x.id === q.id), 'not asked again the same day');
  assert.ok(titles(E.week()).some((/** @type {string} */ t) => t.startsWith('If you’re applying outside JUPAS')));
  assert.equal(S.getProfile().subjects.length, 3);
});

test('a step that is done, or for a course they are not applying to, is not suggested', () => {
  const done = on('2026-12-24', student({}, { shortlist: [CUHK], journey: said({ 'jupas:2027': 'no', 'step:cuhk-architecture-question-2027': 'yes' }) }));
  assert.ok(!titles(done.E.week()).includes('Get your drawing test question for CUHK Architecture'));
  const not = on('2026-12-24', student({}, { shortlist: [CUHK], journey: { answers: {}, applications: { [CUHK]: { status: 'not-applying', on: '2026-12-20' } } } }));
  assert.ok(!titles(not.E.week()).some((/** @type {string} */ t) => /drawing|JUPAS/.test(t)));
});

test('a last day that has gone is a question first, and never a task', () => {
  const s = student({}, { shortlist: [CUHK], journey: said({ 'jupas:2027': 'no' }) }), { E } = on('2027-01-04', s), w = E.week();
  assert.ok(!titles(w).includes('Get your drawing test question for CUHK Architecture'));
  const q = w.questions.find((/** @type {any} */ x) => x.id === 'step:cuhk-architecture-question-2027');
  assert.ok(q);
  E.apply(q.options.find((/** @type {any} */ o) => o.value === 'no').effects);
  assert.deepEqual(plain(E.position().life.stepsMissed.map((/** @type {any} */ d) => d.id)), ['cuhk-architecture-question-2027']);
});

test('a card with several steps records the one it shows', () => {
  const { E } = on('2026-12-24', student({}, { shortlist: ['uk-law-birmingham'], planItems: [{ id: 'r', key: 'apply:2027:reference', type: 'reference', text: 'Ask', addedOn: '2026-12-20', dueDate: '2026-12-20', status: 'open', done: true, doneOn: '2026-12-20', area: 'applications', targetIds: [] }] })), c = E.week().due.find((/** @type {any} */ x) => x.key.startsWith('apply:'));
  assert.equal(c.title, 'Finish a draft of your personal statement');
  assert.equal(c.tasks[0].type, 'draft');
});

test('an offer’s conditions are read before it is accepted, and not while another application is still to send', () => {
  const [a, b] = ['uk-law-birmingham', 'uk-law-exeter'], one = (/** @type {any} */ rest, /** @type {any} */ items = []) => on('2026-12-24', student({}, { shortlist: [a, b], planItems: items, journey: { answers: {}, applications: { [a]: { status: 'submitted', on: '2026-12-01', decision: 'conditional', decidedOn: '2026-12-20' }, ...rest } } })).E.week();
  const w = one({});
  assert.ok(!w.questions.some((/** @type {any} */ q) => /accepting/.test(q.text)));
  assert.match(titles(w)[0], /^Write down what .*Birmingham.* offer needs$/);
  const settled = { [b]: { status: 'submitted', on: '2026-12-01', decision: 'rejected', decidedOn: '2026-12-20' } };
  assert.ok(!one(settled).questions.some((/** @type {any} */ q) => /accepting/.test(q.text)), 'not before the conditions are written down');
  const read = [{ id: 'c', key: `conditions:${a}`, type: 'offer-conditions', text: 'Read', addedOn: '2026-12-20', dueDate: '2026-12-20', status: 'open', done: true, doneOn: '2026-12-21', area: 'applications', targetIds: [a] }];
  assert.ok(one(settled, read).questions.some((/** @type {any} */ q) => /accepting/.test(q.text)));
});

test('what a date asks for adds no date, and names only records that exist', () => {
  const { Dates } = site(), ids = Dates.records.map((/** @type {any} */ r) => r.id), byId = Object.fromEntries(Dates.records.map((/** @type {any} */ r) => [r.id, r]));
  for (const [id, x] of Object.entries(Notes.STEPS)) {
    assert.ok(ids.includes(id), id);
    if (!x.route) continue;
    assert.ok(Notes.ROUTES[x.route], id);
    // The condition is the record's own: its title or note already says which way of applying it is for.
    assert.match(`${byId[id].title} ${byId[id].note}`, x.route === 'cao-eu' ? /EU applicant/ : x.is === 'no' ? /outside JUPAS/ : /through JUPAS/, id);
  }
  // Any record written for one way of applying has to be listed, or it would be shown to everyone as theirs.
  for (const r of Dates.records) if (/JUPAS|CAO/.test(`${r.title} ${r.note ?? ''}`)) assert.ok(Notes.STEPS[r.id]?.route, r.id);
});
