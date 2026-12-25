// @ts-check
/* advisor.js: what My plan puts first, and the entry year it works from. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { site, plain } from './helpers/site.mjs';

const student = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => ({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Further Mathematics', 'Physics'], predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A*', Physics: 'A' }, yearGroup: 'Year 13', yearsUntilApplication: 0, yearSetAt: '2026-09-05T09:00:00.000Z', ...profile }, ...rest });
const first = (/** @type {any} */ E) => E.week().due.map((/** @type {any} */ c) => c.key);

test('an earlier deadline comes before a later general one: registering for a test, then the application', () => {
  const { E } = site({ now: '2026-09-20T10:00:00', saved: student({}, { shortlist: ['uk-engineering-cambridge', 'uk-electrical-imperial'] }) });
  const due = E.week().due;
  assert.equal(due[0].key, 'register:ESAT');
  assert.deepEqual(plain(due[0].ids), ['uk-engineering-cambridge'], 'it says which course the closing date is for');
  assert.ok(due[0].tasks[0].anchorDate >= '2026-09-20' && due[0].tasks[0].anchorDate < '2026-10-15');
  assert.ok(due.length > 1, 'and the reference is still listed after it');
});
test('once registered, it is not asked for again', () => {
  const { E, S } = site({ now: '2026-09-20T10:00:00', saved: student({}, { shortlist: ['uk-engineering-cambridge'] }) });
  E.apply([{ do: 'testPlan', test: 'ESAT', status: 'registered' }]);
  assert.equal(S.getProfile().testPlans[0].status, 'registered');
  assert.ok(!first(E).includes('register:ESAT'));
});
test('a school date before the UCAS one leads', () => {
  const { E } = site({ saved: student({}, { shortlist: ['uk-maths-durham'], deadlines: [{ id: 'd', title: 'School deadline', date: '2027-01-05', courseId: null, owner: 'school', done: false }] }) });
  const dates = E.week().due.map((/** @type {any} */ c) => c.tasks[0].anchorDate).filter(Boolean);
  assert.deepEqual(plain(dates), [...plain(dates)].sort());
  assert.equal(dates[0], '2027-01-05');
});
test('saving a course is never an application, and one sent marks only itself', () => {
  const { S } = site({ saved: student() });
  S.addToShortlist('uk-maths-durham'); S.addToShortlist('uk-maths-oxford');
  assert.deepEqual(plain(S.getJourney().applications), {});
  S.setApplication(['uk-maths-durham'], { status: 'submitted', on: '2026-12-25' });
  assert.equal(S.getJourney().applications['uk-maths-durham'].status, 'submitted');
  assert.notEqual(S.getJourney().applications['uk-maths-oxford']?.status, 'submitted');
});
test('a course removed and saved again starts unsent; Undo brings back exactly what was there', () => {
  const { S } = site({ saved: student({}, { shortlist: ['uk-maths-durham', 'uk-maths-oxford'] }) });
  S.setApplication(['uk-maths-durham'], { status: 'submitted', on: '2026-12-25', decision: 'offer' });
  S.setTargetTag('uk-maths-durham', 'dream');
  const before = plain([S.getShortlist(), S.getJourney().applications, S.getTargetTags()]);
  const was = S.removeFromShortlist('uk-maths-durham');
  S.restoreToShortlist(was);
  assert.deepEqual(plain([S.getShortlist(), S.getJourney().applications, S.getTargetTags()]), before);
  S.removeFromShortlist('uk-maths-durham'); S.addToShortlist('uk-maths-durham');
  assert.notEqual(S.getJourney().applications['uk-maths-durham']?.status, 'submitted');
});
test('changing “Sent” back clears its answer too', () => {
  const { S } = site({ saved: student({}, { shortlist: ['uk-maths-durham'] }) });
  S.setApplication(['uk-maths-durham'], { status: 'submitted', on: '2026-12-25', decision: 'offer' });
  S.setApplication(['uk-maths-durham'], { status: '' });
  const a = S.getJourney().applications['uk-maths-durham'] ?? {};
  assert.ok(!a.decision && a.status !== 'submitted');
});
test('changing qualification and back keeps each one’s subjects and grades', () => {
  const { S, qualificationMappings: Q } = site({ saved: student() });
  const go = (/** @type {string} */ id) => S.switchSystem(id, Object.keys(Q[id].subjects)), was = plain([S.getProfile().subjects, S.getProfile().predictedGrades]);
  go('IB'); go('UK_A_Level');
  assert.deepEqual(plain([S.getProfile().subjects, S.getProfile().predictedGrades]), was);
});

/* ─── The entry year: what the student said, when they said it ─── */
const year = (/** @type {string} */ now, /** @type {any} */ p) => site({ now, saved: student(p) }).E.planning().entryYear;
test('a year group doesn’t drift: said in one school year, it means the same start a year later', () => {
  const p = { yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-09-05T09:00:00.000Z' };
  assert.equal(year('2026-09-06T10:00:00', p), 2028);
  assert.equal(year('2027-08-31T10:00:00', p), 2028);
  assert.equal(year('2027-09-20T10:00:00', p), 2028);
  assert.equal(site({ now: '2027-09-20T10:00:00', saved: student(p) }).E.planning().group ?? '', '', 'and the old year group is no longer shown as theirs');
});
test('a Singapore year starts in January, not September', () => {
  const p = { qualificationSystem: 'SG_A_Level', yearGroup: 'JC1', yearsUntilApplication: 1, subjects: [], predictedGrades: null, yearSetAt: '2026-02-10T09:00:00.000Z' };
  assert.equal(year('2026-02-11T10:00:00', p), year('2026-11-14T10:00:00', p));
  assert.equal(year('2027-02-10T10:00:00', p), year('2026-02-11T10:00:00', p));
});
test('today is the student’s own calendar day, even just after midnight', () => {
  assert.equal(site({ now: '2026-12-25T00:30:00' }).E.today, '2026-12-25');
  assert.equal(site({ now: '2026-12-25T23:30:00' }).E.today, '2026-12-25');
});
