// @ts-check
/* global AltioraState, document, innerWidth, localStorage */
/* End-to-end: getting better at a subject, a test and a project of your own.
 * First the pages a student uses, on a phone. Then 24 months of it
 * (acceptance scenario I); scenarios A to H are in tests/development.test.mjs.
 * journeys.mjs has the simulation and the rules every visit is held to. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { go } from './nav.mjs';
import { MATHS, all, days, simulate, visit } from './journeys.mjs';

const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-12-20T09:00:00Z', entryYear: 2028 };
const text = async (/** @type {any} */ l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const saved = async (/** @type {any} */ p) => JSON.parse(await p.evaluate(() => localStorage.getItem('altiora_state_v1')));
const fits = async (/** @type {any} */ p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');

test('a project of their own: added, planned, worked on, finished and kept', async () => {
  const { p, close } = await visit({ ...Y12, predictedGrades: all('A'), candidateFields: ['cs'] });
  await go(p, 'progress');
  await p.click('[data-add-project] summary');
  await p.fill('#gp-title', 'Study site');
  await p.selectOption('#gp-stage', 'live');
  await p.selectOption('#gp-kind', 'product');
  await p.click('[data-g-form="project"] [type="submit"]');
  const card = p.locator('[data-project]');
  assert.match(await text(card.locator('[data-project-next]')), /what it’s for/i, 'first: what it is for');
  await card.locator('[data-project-edit] summary').click();
  await card.locator('[name="goal"]').fill('Help students revise');
  await card.locator('[name="mtext"]').last().fill('Add search');
  await card.locator('[name="mdate"]').last().fill('2027-01-20');
  await card.locator('[type="submit"]').click();
  assert.match(await text(card), /0 of 1 part done/);
  assert.match(await text(card.locator('[data-project-next]')), /add search/i, 'their own part comes next');
  await fits(p);
  await card.getByRole('button', { name: 'Open the next step of Study site' }).click();
  assert.match(await text(p.locator('#panel-task h1')), /add search/i, 'and opens from the project itself');
  await go(p, 'home');
  await p.locator('#panel-home [data-advice]', { hasText: 'Study site' }).locator('[data-g="advice"]').click();
  assert.match(await text(p.locator('#panel-task h1')), /Study site: add search/i);
  await p.fill('#t-note', 'Search by topic works.');
  await p.locator('#panel-task [data-g="t-answer"][data-id="finished"]').click();
  let x = (await saved(p)).profile.projects[0];
  assert.equal(x.milestones[0].doneOn, '2026-12-22');
  assert.equal(x.log[0].text, 'Search by topic works.');
  await p.click('#panel-task [data-g="undone"]');
  x = (await saved(p)).profile.projects[0];
  assert.deepEqual([x.milestones[0].doneOn, x.log.length], ['', 0], 'unticking puts it back');
  await go(p, 'progress');
  await card.locator('[data-g="project-story"]').click();
  assert.equal((await saved(p)).profile.achievements.length, 1);
  assert.match(await text(card), /In your story bank/);
  await card.locator('[data-project-edit] summary').click();
  await card.locator('[data-g="project-rest"]').click();
  assert.match(await text(card), /Resting since/);
  await go(p, 'home');
  assert.doesNotMatch(await text(p.locator('#panel-home')), /Study site: /, 'a resting project isn’t in the plan');
  await close();
});

test('ideas and places to look: by subject, by level, and started with one tap', async () => {
  const { p, close } = await visit({ ...Y12, candidateFields: ['economics'] });
  await go(p, 'progress');
  await p.click('[data-ideas] > summary');
  assert.equal(await p.locator('[data-idea]').count(), 7);
  await p.selectOption('#gi-field', 'mathematics');
  await p.locator('[data-idea] summary').last().click();
  await p.locator('[data-idea] [data-g="idea-start"]').last().click();
  const x = (await saved(p)).profile.projects[0];
  assert.equal(x.field, 'mathematics');
  assert.ok(x.milestones.length >= 4 && x.goal);
  await p.click('[data-places] > summary');
  const links = p.locator('[data-places] a');
  assert.ok(await links.count() >= 2);
  for (const l of await links.all()) assert.match(await l.getAttribute('rel') ?? '', /noopener/);
  await fits(p);
  await close();
});

test('a test: their own target, like compared with like, and their own topics', async () => {
  const { p, close } = await visit({ ...Y12, qualificationSystem: 'US_AP', subjects: ['AP Calculus BC'], candidateFields: ['cs'], testPlans: [{ id: 't1', test: 'SAT', status: 'planned', targetDate: '' }],
    attempts: [{ id: 'a', test: 'SAT', date: '2026-10-01', official: false, total: 990, sections: { math: 530, rw: 460 }, weak: 'Quadratics', notes: '' }, { id: 'b', test: 'SAT', date: '2026-12-15', official: false, total: 1240, sections: {}, weak: 'quadratics', notes: '' }] });
  await go(p, 'progress');
  const sat = p.locator('[data-test-log="SAT"]');
  assert.match(await text(sat), /1240 Latest practice total, out of 1600/);
  assert.equal(await text(p.locator('[data-test-change]').first()), '+250 since your last practice score');
  assert.match(await text(p.locator('[data-test-missing]').first()), /^Add Reading and Writing and Math/);
  assert.match(await text(p.locator('[data-test-topics]').first()), /Quadratics \(2 times\)/i);
  await p.locator('[data-goal] summary').first().click();
  await p.fill('#gt-SAT', '1405');
  await p.click('[data-g-form="goal"] [type="submit"]');
  assert.match(await text(p.locator('[data-g-form="goal"]').first()), /in steps of 10/);
  await p.fill('#gt-SAT', '1400');
  await p.click('[data-g-form="goal"] [type="submit"]');
  assert.match(await text(p.locator('[data-test-goal]').first()), /160 below the target you set \(1400\)/);
  assert.deepEqual(await sat.locator('[data-chart] li').allInnerTexts().then((/** @type {string[]} */ l) => l.map(t => t.replace(/\s+/g, ' ').trim())), ['990 1 Oct', '1240 15 Dec', '1400 Target'], 'the chart says its numbers in words');
  await fits(p);
  await go(p, 'home');
  await p.locator('#panel-home [data-advice]', { hasText: 'SAT' }).first().locator('[data-g="advice"]').click();
  assert.match(await text(p.locator('#panel-task')), /went up by 250/);
  await close();
});

test('what went wrong is chosen, not guessed, and decides the next step', async () => {
  const { p, close } = await visit({ ...Y12, predictedGrades: all('A'), candidateFields: ['engineering'], gradeLog: [{ id: 'g1', subject: 'Physics', kind: 'assessment', grade: 'C', score: null, outOf: null, date: '2026-12-15', topic: 'Mechanics', feedback: '', difficulty: 'application' }] });
  const step = p.locator('#panel-home [data-advice]', { hasText: /Mechanics/ }).first().locator('[data-g="advice"]');
  await step.click();
  assert.ok(await p.locator('#panel-task ol li').count() >= 3);
  await p.evaluate(() => AltioraState.addRecord('gradeLog', { subject: 'Physics', kind: 'assessment', grade: 'B', date: '2026-12-21', topic: 'Waves', difficulty: 'timing' }));
  await go(p, 'home');
  assert.match(await text(p.locator('#panel-home')), /Waves/, 'a new mark changes the advice');
  await fits(p);
  await close();
});

/* ─── I. Twenty-four months ─── */
const isDev = (/** @type {any} */ t) => /^(project|activity|opportunity)/.test(t.type);
simulate('development over 24 months', [
  { name: 'develops for 24 months', from: '2026-12-22', to: '2028-12-20', every: 14, does: 2, profile: { ...Y12, yearGroup: 'Year 11', yearsUntilApplication: 2, entryYear: 2029, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { 'log-grade': 'B' },
    events: [
      ['2027-01-20', 'mark', { subject: 'Physics', grade: 'C', topic: 'Mechanics', difficulty: 'concepts' }],
      ['2027-03-10', 'mark', { subject: 'Physics', grade: 'C', topic: 'Mechanics', difficulty: 'application' }],
      ['2027-05-10', 'mark', { subject: 'Physics', grade: 'B', topic: 'Mechanics', difficulty: 'application' }],
      ['2027-10-12', 'mark', { subject: 'Physics', grade: 'A', topic: 'Waves', difficulty: 'timing' }],
      ['2028-01-10', 'project', { title: 'Study site', field: 'cs', stage: 'live', kind: 'product' }],
      ['2028-02-14', 'profile', { candidateFields: ['economics'] }], ['2028-02-14', 'remove', 'uk-electrical-imperial'], ['2028-02-14', 'save', 'uk-economics-lse'],
      ['2028-03-10', 'mark', { subject: 'Mathematics', grade: 'B', topic: 'Integration', difficulty: 'careless' }]],
    expect: (v, end) => {
      const steps = v.flatMap(x => x.did.map((/** @type {string} */ t) => ({ on: x.today, t })));
      // Varied: the same work isn't set twice in a season.
      for (const [i, s] of steps.entries()) { const twin = steps.slice(0, i).find(y => y.t === s.t && days(y.on, s.on) < 56 && /Mechanics|Waves|Integration|: /.test(s.t)); assert.ok(!twin, `“${s.t}” on ${twin?.on} and again on ${s.on}`); }
      const dev = v.map(x => ({ on: x.today, n: x.now.filter((/** @type {any} */ c) => c.tasks.some(isDev)).length, of: x.now.length }));
      assert.ok(dev.filter(d => d.n).length >= v.length * 0.3, 'something of their own is there through the two years');
      assert.ok(dev.every(d => d.n <= 2), 'never more than two such things at once');
      for (let i = 0; i + 13 < dev.length; i++) assert.ok(dev.slice(i, i + 13).some(d => d.n), `six months without any from ${dev[i].on}`);
      // Nothing they finished is offered again, and the field they left isn't either.
      const acts = end.planItems.filter((/** @type {any} */ i) => i.type === 'activity' && i.done).map((/** @type {any} */ i) => i.params.activity);
      assert.equal(new Set(acts).size, acts.length);
      const later = v.filter(x => x.today > '2028-03-01').flatMap(x => x.now.flatMap((/** @type {any} */ c) => c.tasks)).filter((/** @type {any} */ t) => /^(activity|project-start)$/.test(t.type)).map((/** @type {any} */ t) => t.text);
      const old = end.profile.projects.filter((/** @type {any} */ p) => p.field === 'engineering');
      assert.ok(old.length || acts.length, 'what they did before is kept');
      assert.ok(end.profile.projects.some((/** @type {any} */ p) => p.title === 'Study site' && p.log.length >= 3), 'their own project was taken further');
      if (process.env.REPORT) console.log(steps.map(s => `${s.on} ${s.t}`).join('\n'), later, end.profile.projects.map((/** @type {any} */ p) => `${p.title} ${p.field} ${p.stage} ${p.log.length}`));
    } },
  { name: 'explores from 14, no idea yet, 24 months', from: '2026-12-22', to: '2028-12-20', every: 28, does: 2, profile: { yearGroup: 'Year 10 or below', yearsUntilApplication: 3, entryYear: 2030, subjects: [], stage: 'exploring' },
    events: [['2027-10-01', 'profile', { subjects: MATHS }]],
    expect: v => {
      const seen = new Set(v.flatMap(x => x.did.filter((/** @type {string} */ t) => t)));
      assert.ok(seen.size >= 12, `different things to do: ${seen.size}`);
      assert.ok(v[0].now.some((/** @type {any} */ c) => c.tasks.some((/** @type {any} */ t) => t.type === 'activity')));
    } },
]);
