// @ts-nocheck
/* global document, Storage, AltioraState, AltioraAdvisor */
/* What the site did before the Phase 6 screens and must go on doing on them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MFP, open, plan, visit } from './site.mjs';

const Y12 = (p = {}, r = {}) => plan({ yearGroup: 'Year 12', yearsUntilApplication: 1, ...p }, r);
const end = async p => { assert.deepEqual(p.errors, []); await p.done(); };
test('a course is found by its words in any order, and by the initials students use', async () => {
  const p = await open(Y12(), 'courses');
  for (const [q, name] of [['cambridge engineering', /Engineering/], ['engineering cambridge', /Engineering/], ['lse economics', /Economics/], ['nus computer', /Comput/], ['kings law', /Law/]]) { await p.fill('#q', q); assert.match(await p.locator('#found').innerText(), name, q); }
  await p.locator('#found a[href^="#course-"]').first().click(); await p.goBack(); await p.waitForFunction(() => document.body.dataset.view === 'courses'); assert.equal(await p.inputValue('#q'), 'kings law'); await end(p);
});
test('no Law course says no to a student for taking no humanities subject', async () => {
  const p = await open(Y12()); const bad = await p.evaluate(() => AltioraAdvisor.list.filter(c => /law/i.test(c.name) && !(c.requiredSubjects?.length)).filter(c => AltioraAdvisor.assess(c).key === 'missing').map(c => c.id)); assert.deepEqual(bad, []); await end(p);
});
test('a browser that can’t save says so, keeps working, and gives the student a copy', async () => {
  const p = await visit({ state: null }); await p.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; }); await p.go('/app.html');
  await p.locator('[data-id="UK_A_Level"]').click(); for (const s of MFP) await p.locator(`[data-act="subject"][data-id="${s}"]`).click(); await p.at('profile');
  assert.match(await p.locator('#notices').innerText(), /isn’t saving your answers/); const [f] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export"]')]); assert.match(f.suggestedFilename(), /^altiora-plan-/); await end(p);
});
test('once the page is open it needs no connection', async () => {
  const p = await open(Y12()); await p.context().setOffline(true); const asked = []; p.on('request', r => { if (/^http/.test(r.url()) && !/favicon/.test(r.url())) asked.push(r.url()); });
  for (const v of ['courses', 'course-uk-maths-durham', 'shortlist', 'plan', 'profile', 'statement']) await p.at(v); await p.locator('textarea[data-id="q1"]').fill('Hello'); assert.equal((await p.saved()).profile.statementDrafts.q1, 'Hello'); assert.deepEqual(asked, []); await end(p);
});
test('a date for 2027 entry is never shown to a 2028 applicant as theirs', async () => {
  const p = await open(Y12({ entryYear: 2028 }, { shortlist: ['uk-engineering-cambridge', 'uk-maths-durham'] }), 'plan'); const bad = await p.evaluate(() => AltioraAdvisor.position().official?.filter?.(d => d.date < '2027-06-01').map(d => d.title) ?? []); assert.deepEqual(bad, []);
  assert.doesNotMatch(await p.text(), /January 2027[\s\S]{0,80}UCAS|UCAS[\s\S]{0,80}January 2027/); await end(p);
});
test('an older IB plan that says only “Mathematics HL” keeps it and opens every screen', async () => {
  const p = await open(Y12({ qualificationSystem: 'IB', subjects: ['Mathematics HL', 'Physics HL', 'English A SL'], predictedGrades: { total: 38 } }, { shortlist: ['uk-engineering-cambridge'] }));
  for (const v of ['answer', 'check', 'shortlist', 'course-uk-engineering-cambridge', 'versus', 'profile']) await p.at(v); assert.ok((await p.saved()).profile.subjects.includes('Mathematics HL')); await end(p);
});
test('a choice from a list keeps the keyboard where it is, on every list', async () => {
  const p = await open(Y12({}, { shortlist: ['uk-engineering-cambridge', 'uk-maths-durham'] })); const seen = [];
  for (const v of ['courses', 'shortlist', 'course-uk-maths-durham', 'profile', 'versus']) { await p.at(v); await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    for (const id of await p.locator('#main select').evaluateAll(l => l.map(s => `${s.dataset.act}|${s.dataset.id ?? ''}`))) { const [a, i] = id.split('|'), s = p.locator(`#main select[data-act="${a}"]${i ? `[data-id="${i}"]` : ''}`).first(); if (!await s.isVisible().catch(() => false)) continue;
      const v2 = await s.evaluate(e => [...e.options].find(o => o.value !== e.value && !o.disabled)?.value); if (v2 == null) continue; await s.focus(); await s.selectOption(v2); seen.push(`${v} ${a} ${await p.evaluate(() => document.activeElement?.dataset?.act ?? document.activeElement?.tagName)}`); } }
  assert.ok(seen.length > 6); assert.deepEqual(seen.filter(x => { const [, a, b] = x.split(' '); return a !== b; }), []); await end(p);
});
test('a course can be saved only once, and the shortlist shows what is saved', async () => {
  const p = await open(Y12({}, { shortlist: ['uk-maths-durham', 'uk-engineering-cambridge'] }), 'shortlist');
  assert.equal(await p.locator('#main .row a[href^="#course-"], #main li a[href^="#course-"]').evaluateAll(l => new Set(l.map(a => a.hash)).size), 2); await p.evaluate(() => AltioraState.addToShortlist('uk-maths-durham')); assert.equal((await p.saved()).shortlist.length, 2); await end(p);
});
