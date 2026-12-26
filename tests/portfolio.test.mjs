// @ts-check
/* A portfolio takes longer than the weeks before its date, so starting one is a step of its own, for every course that asks for one. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { site, plain } from './helpers/site.mjs';

const { PORTFOLIOS } = createRequire(import.meta.url)('../data/deadlines/steps.js');
const [HKU, CUHK, UCL, NTU, POLYU] = ['hk-architecture-hku', 'hk-architecture-cuhk', 'uk-architecture-ucl', 'sg-architecture-ntu', 'hk-architecture-polyu'];
const student = (/** @type {string[]} */ shortlist, /** @type {any} */ profile = {}, /** @type {any} */ journey = {}) => ({ schemaVersion: 8, shortlist, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Art and Design'], yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, ...profile }, journey: { applications: {}, answers: {}, ...journey } });
const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 }, route = (/** @type {string} */ value) => ({ answers: { 'jupas:2027': { value, on: '2026-10-01' } } });
const week = (/** @type {string} */ on, /** @type {any} */ saved) => site({ now: `${on}T10:00:00`, saved }).E.week();
const step = (/** @type {string} */ on, /** @type {any} */ saved) => plain(week(on, saved).due.filter((/** @type {any} */ c) => c.key === 'portfolio'))[0];

test('every course whose requirements ask for a portfolio has a step, and no other course does', () => {
  const { E } = site(), asks = E.list.filter((/** @type {any} */ c) => E.assess(c).extras.some((/** @type {any} */ e) => e.kind === 'portfolio' && !e.optional)).map((/** @type {any} */ c) => c.id);
  assert.deepEqual(plain(asks).sort(), Object.keys(PORTFOLIOS).sort());
});

test('it is there months ahead: from the year before applying, and not for a younger student', () => {
  for (const id of Object.keys(PORTFOLIOS)) {
    assert.ok(step('2026-10-05', student([id])), `${id}, applying this year`);
    assert.match(step('2026-10-05', student([id], Y12)).why, /That’s for starting in 2027, so check it again for 2028/, id);
    assert.equal(step('2026-10-05', student([id], { yearGroup: 'Year 10', yearsUntilApplication: 3, entryYear: 2030 })), undefined, id);
  }
});

test('required, asked of some, and optional are three different things', () => {
  assert.equal(step('2026-10-05', student([HKU])).title, 'Start your portfolio for HKU');
  const ucl = step('2026-10-05', student([UCL])); assert.equal(ucl.title, 'Start a portfolio in case UCL asks for one'); assert.match(ucl.why, /Don’t send it until UCL asks/);
  assert.equal(step('2026-10-05', student([POLYU])).title, 'Start a portfolio in case PolyU asks for one');
  assert.equal(step('2026-10-05', student(['us-cs-mit', 'us-cs-yale', 'uk-architecture-edinburgh', 'sg-architecture-sutd'])), undefined);
});

test('several courses share one step, which still says which of them require it', () => {
  const w = week('2026-10-05', student([HKU, UCL, NTU])), l = w.due.filter((/** @type {any} */ c) => /portfolio/i.test(c.title));
  assert.equal(l.length, 1); assert.equal(l[0].title, 'Start your portfolio for HKU and NTU'); assert.match(l[0].why, /HKU and NTU require one\. UCL asks only some applicants\./);
});

test('it has no date, says whose suggestion it is, and never comes before a step with a date', () => {
  for (const id of Object.keys(PORTFOLIOS)) { const c = step('2026-10-05', student([id])); assert.equal(c.tasks[0].anchorDate, undefined); assert.match(c.why, /Altiora’s suggestion, not a university date\.$/); }
  const l = week('2027-01-05', student([UCL])).due.map((/** @type {any} */ c) => c.key); assert.ok(l.length > 1); assert.equal(l.at(-1), 'portfolio');
});

test('a saved course that is no longer listed never stops the plan', () => {
  for (const id of ['ca-medicine-toronto', 'not-a-course']) assert.ok(step('2026-10-05', student([id, HKU])));
});

test('an estimated closing date never ends it: it becomes a question to ask, even once a portfolio was started', () => {
  const sent = (/** @type {string} */ id) => ({ applications: { [id]: { status: 'submitted', on: '2026-11-10' } } }), yes = (/** @type {string} */ q) => ({ [`step:${q}`]: { value: 'yes', on: '2026-12-01' } });
  const check = (/** @type {string} */ on, /** @type {any} */ saved) => plain(week(on, saved).due.filter((/** @type {any} */ c) => c.key === 'portfolio-check'))[0];
  for (const [id, before, after] of [[NTU, '2027-03-01', '2027-04-10'], [HKU, '2027-01-20', '2027-02-10'], [POLYU, '2027-01-20', '2027-02-10'], ['es-architecture-ie', '2027-05-20', '2027-06-20']]) {
    assert.ok(step(before, student([id])), id); assert.equal(check(before, student([id])), undefined, id);
    const c = check(after, student([id])); assert.match(c.title, /^Check whether .* still needs your portfolio$/, id); assert.match(c.why, /no confirmed date/); assert.equal(c.tasks[0].anchorDate, undefined);
    assert.ok(check(after, student([id], {}, { answers: yes(`portfolio:${id}`) })), `${id}: started isn’t sent`);
    assert.equal(check(after, student([id], {}, { answers: yes(`portfolio-check:${id}`) })), undefined, id);
  }
  assert.ok(check('2027-04-10', student([NTU], {}, sent(NTU))));                                                       // NTU doesn’t ask again after an application
  assert.ok(step('2027-04-10', student([HKU], {}, sent(HKU)))); assert.equal(check('2027-04-10', student([HKU], {}, sent(HKU))), undefined);   // HKU does
});

test('starting a portfolio never marks it, or the application, as sent', () => {
  const started = { answers: { [`step:portfolio:${CUHK}`]: { value: 'yes', on: '2026-10-01' }, 'jupas:2027': { value: 'no', on: '2026-10-01' } } }, w = week('2026-12-26', student([CUHK], {}, started)), l = w.due.map((/** @type {any} */ c) => c.title);
  assert.ok(l.includes('Send CUHK your portfolio and drawing test')); assert.ok(l.some((/** @type {string} */ t) => /^Send your application/.test(t)));
});

test('UCL’s record is still only partly confirmed, and the step says to check it', () => {
  const { E } = site(), r = E.records(E.byId(UCL)).find((/** @type {any} */ x) => x.category === 'otherRequirements');
  assert.equal(r.entry.status, 'partial'); assert.equal(r.entry.lastVerified, '2026-10-19');
  for (const ids of [[UCL], [UCL, HKU]]) assert.match(step('2026-10-05', student(ids)).why, /last read UCL’s page in October 2026, so check it first/);
});

test('it joins the next application step and never pushes it off the page', () => {
  assert.deepEqual(plain(week('2026-12-26', student([HKU])).due.map((/** @type {any} */ c) => c.title)), ['Ask for your reference', 'Start your portfolio for HKU']);
});

test('near CUHK’s own date the step to send it takes over, and after that date nothing asks for a start', () => {
  const said = (/** @type {string} */ on, /** @type {string} */ r) => plain(week(on, student([CUHK], {}, route(r))).due.map((/** @type {any} */ c) => c.title)).filter((/** @type {string} */ t) => /portfolio/.test(t));
  assert.deepEqual(said('2026-12-19', 'no'), ['Start your portfolio for CUHK']);
  assert.deepEqual(said('2026-12-20', 'no'), ['Send CUHK your portfolio and drawing test']);
  assert.deepEqual(said('2027-01-20', 'no'), []);
  assert.deepEqual(said('2027-01-20', 'yes'), ['Start your portfolio for CUHK']);
});

test('it stays after applying, where the portfolio is sent later, and goes once started, closed, dropped or decided', () => {
  const app = (/** @type {any} */ a) => ({ applications: { [UCL]: a } });
  assert.ok(step('2027-02-05', student([UCL], {}, app({ status: 'submitted', on: '2027-01-10' }))));
  assert.equal(step('2027-02-05', student([UCL])), undefined);
  assert.equal(step('2026-12-05', student([UCL], {}, app({ status: 'not-applying', on: '2026-12-01' }))), undefined);
  assert.equal(step('2027-02-05', student([UCL], {}, app({ status: 'submitted', on: '2026-12-01', decision: 'rejected' }))), undefined);
  const begun = { answers: { [`step:portfolio:${HKU}`]: { value: 'yes', on: '2026-10-01' } } };
  assert.equal(step('2026-10-05', student([HKU], {}, begun)), undefined);
  assert.equal(step('2026-10-05', student([HKU, NTU], {}, begun)).title, 'Start your portfolio for NTU');   // one saved later is still said
});
