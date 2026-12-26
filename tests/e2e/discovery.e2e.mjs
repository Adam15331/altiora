// @ts-check
/* global document, AltioraAdvisor, AltioraState */
/* Finding a course: students with moderate grades, students set on a country, and younger students who haven't decided. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MFP, open, plan, visit } from './site.mjs';

const YEAR12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 }, MEG = ['Mathematics', 'Economics', 'Geography'];
const grades = (/** @type {string[]} */ l, /** @type {string} */ g) => Object.fromEntries(l.map((s, i) => [s, g[i]]));
const bcc = (/** @type {any} */ profile = {}, /** @type {any} */ rest = {}) => plan({ ...YEAR12, subjects: MEG, predictedGrades: grades(MEG, 'BCC'), ...profile }, rest);
const y10 = (/** @type {any} */ profile = {}) => plan({ qualificationSystem: null, subjects: [], predictedGrades: null, yearGroup: 'Year 10', yearsUntilApplication: 3, entryYear: 2030, ...profile });
const listed = (/** @type {any} */ p) => p.evaluate(() => Array.from(document.querySelectorAll('#main .row__go[href^="#course-"]')).map(a => { const c = AltioraAdvisor.byId((a.getAttribute('href') ?? '').slice(8)), x = AltioraAdvisor.assess(c); return { id: c.id, country: c.country, state: x.grades.state, reason: x.grades.reason, steps: x.grades.short?.steps ?? null, offer: x.grades.offer, subjects: x.subjects.state, words: a.textContent }; }));
const end = async (/** @type {any} */ p) => { assert.deepEqual(p.errors, []); await p.done(); };

test('moderate grades: the nearest offers first, nothing they lack a subject for, and it says when none is within reach', async () => {
  const p = await open(bcc(), 'answer'), l = await listed(p), text = await p.text();
  assert.ok(l.length >= 4);
  assert.ok(l.every((/** @type {any} */ c) => c.subjects !== 'missing'), 'a course that needs a subject they don’t take');
  const known = l.filter((/** @type {any} */ c) => c.state === 'below' && c.offer).map((/** @type {any} */ c) => c.steps);
  assert.deepEqual(known, [...known].sort((a, b) => a - b));
  assert.notEqual(l[0].reason, 'whole', 'a course that sets no grades leads the list');
  assert.match(text, /You’re predicted BCC\. We found no course in these fields where you meet the grades, so the nearest come first\./);
  assert.ok(await p.locator('#main a[href^="https://www.ucas.com"]').count(), 'no official list to carry on with');
  for (const c of l) if (!c.offer && c.reason !== 'whole' && c.state === 'unknown') assert.match(c.words, /Grades not checked yet/, c.id);
  await end(p);
});
test('an offer within reach is not hidden by a subject question', async () => {
  const p = await open(plan({ ...YEAR12, qualificationSystem: 'IB', subjects: ['Economics HL', 'Geography HL', 'English A: Literature HL', 'Mathematics: Applications and Interpretation SL'], predictedGrades: '28' }), 'answer');
  const l = await listed(p); assert.equal(l[0].state, 'meets'); assert.doesNotMatch(await p.text(), /We found no course/); await end(p);
});
test('grades are added beside each subject, once, and the courses follow them; a younger student is not sent to add them', async () => {
  const p = await open(bcc({ predictedGrades: null }), 'answer'), add = p.locator('#main a', { hasText: 'Add predicted grades' });
  assert.equal(await p.locator('select[data-act="my-grade"]').count(), 0); await add.click(); await p.waitForFunction(() => document.body.dataset.view === 'check');
  for (const [i, s] of MEG.entries()) { await p.locator(`.graded:has([data-act="subject"][data-id="${s}"]) select[data-act="my-grade"]`).selectOption('BCC'[i]); assert.equal(await p.locator('select[data-act="my-grade"]').count(), 3); }
  await p.locator('.dock a', { hasText: 'See where my subjects can take me' }).click(); await p.waitForFunction(() => document.body.dataset.view === 'answer');
  assert.match(await p.text(), /You’re predicted BCC/); assert.equal(await add.count(), 0); assert.deepEqual((await p.saved()).profile.predictedGrades, grades(MEG, 'BCC'));
  await end(p);
  const q = await open(plan({ subjects: MEG, predictedGrades: null, yearGroup: 'Year 10', yearsUntilApplication: 3, entryYear: 2030 }), 'answer'); assert.doesNotMatch(await q.text(), /Add predicted grades/); await end(q);
});
test('the countries a student chooses are kept, used in every list, and other countries are one press away', async () => {
  const p = await open(bcc({ predictedGrades: grades(MEG, 'BBB') }), 'answer');
  await p.click('details[data-key="where"] summary'); await p.click('[data-act="country"][data-id="CA"]');
  assert.ok((await listed(p)).every((/** @type {any} */ c) => c.country === 'CA')); assert.deepEqual((await p.saved()).profile.countries, ['CA']);
  await p.reload(); await p.ready(); assert.ok((await listed(p)).every((/** @type {any} */ c) => c.country === 'CA'));
  await p.at('courses'); await p.fill('#q', 'economics'); assert.ok((await listed(p)).every((/** @type {any} */ c) => c.country === 'CA'));
  await p.click('[data-act="away"]'); assert.ok((await listed(p)).some((/** @type {any} */ c) => c.country !== 'CA')); await p.click('[data-act="away"]');
  // A search only another country answers is answered, and says so.
  await p.fill('#q', 'oxford'); assert.match(await p.text(), /None of these are in Canada\. They’re in other countries:/); assert.ok((await listed(p)).length);
  await p.at('field-economics'); assert.equal((await listed(p))[0].country, 'CA');
  await p.at('profile'); assert.match(await p.text(), /Where would you study\?\s+Canada/);
  await end(p);
});
test('a chosen country holds for closer courses too: nothing abroad is offered, and there is somewhere to look', async () => {
  const p = await open(bcc({ countries: ['UK'] }, { shortlist: ['uk-economics-lse'] }), 'shortlist');
  const l = (await listed(p)).slice(1); assert.ok(l.length > 0 && l.length <= 4); assert.ok(l.every((/** @type {any} */ c) => c.country === 'UK'));
  assert.match(await p.text(), /We found no economics course on Altiora in the UK where you meet the subjects and grades/);
  assert.ok(await p.locator('#closer a[href^="https://www.ucas.com"]').count()); assert.equal(await p.locator('#closer a[href*="jupas"]').count(), 0);
  await end(p);
});
test('comparing subjects speaks about the student’s own fields first, and never changes the profile', async () => {
  const BCP = ['Biology', 'Chemistry', 'Psychology'], p = await open(plan({ ...YEAR12, subjects: BCP, predictedGrades: null, likes: ['he'], candidateFields: ['medicine'] }), 'whatif'), was = JSON.stringify((await p.saved()).profile);
  await p.click('[data-act="drop"][data-id="Chemistry"]');
  const heads = await p.locator('.result h2').allInnerTexts(); assert.deepEqual(heads.slice(0, 2), ['You would have only two A-levels', 'Your fields']);
  assert.match(await p.locator('details[data-key="own-medicine"] summary').innerText(), /Medicine\s+You’d be missing a required subject for \d+ courses, such as /);
  assert.match(await p.text(), /This is only a comparison\. Your subjects are still Biology, Chemistry and Psychology\./);
  await p.click('details[data-key="own-medicine"] summary'); await p.locator('details[data-key="own-medicine"] a').first().click(); await p.waitForFunction(() => document.body.dataset.view === 'course');
  assert.match(await p.text(), /This page uses your saved subjects and grades, not the ones you’re comparing\./);
  assert.equal(JSON.stringify((await p.saved()).profile), was); await end(p);
  const q = await open(plan({ ...YEAR12, subjects: BCP, predictedGrades: null, likes: ['he'] }), 'whatif'); await q.click('[data-act="drop"][data-id="Psychology"]');
  assert.match(await q.text(), /No change to the subject requirements for the medicine, .* courses on Altiora\./); await end(q);
});
test('a passed deadline is said beside the application, and changes nothing the student said', async () => {
  const p = await open(plan({}, { shortlist: ['uk-engineering-cambridge', 'uk-engineering-bristol'] }), 'shortlist');
  const row = (/** @type {string} */ id) => p.locator(`#main .row__go[href="#course-${id}"]`).innerText();
  assert.match(await row('uk-engineering-cambridge'), /Not sent yet\. The deadline passed on 15 October 2026/); assert.doesNotMatch(await row('uk-engineering-bristol'), /passed/);
  await p.at('course-uk-engineering-cambridge'); assert.match(await p.text(), /Passed on 15 October 2026\s+Ask the university whether it still accepts applications/);
  assert.equal(await p.locator('select[data-act="app"]').inputValue(), ''); assert.deepEqual((await p.saved()).journey?.applications ?? {}, {});
  await p.locator('select[data-act="app"]').selectOption('submitted'); assert.doesNotMatch(await p.text(), /Passed on/); await p.at('shortlist'); assert.match(await row('uk-engineering-cambridge'), /Application sent/); assert.doesNotMatch(await row('uk-engineering-cambridge'), /passed/);
  await end(p);
  const y12 = await open(plan({ ...YEAR12 }, { shortlist: ['uk-engineering-cambridge'] }), 'shortlist'); assert.doesNotMatch(await y12.text(), /passed/); await end(y12);
});
test('undecided and younger: every empty screen leads on from what they chose', async () => {
  const p = await open(y10({ likes: ['mu'] }), 'shortlist'); assert.equal(await p.locator('#main .btn--main').innerText(), 'See my ideas'); await p.click('#main .btn--main'); await p.waitForFunction(() => document.body.dataset.view === 'deciding'); assert.match(await p.text(), /Music/); await end(p);
  const q = await open(y10({ likes: ['mu'], candidateFields: ['music'], countries: ['CA', 'IE'] }), 'plan');
  assert.match(await q.text(), /Altiora hasn’t checked any music courses yet, so its page links to official sites\./);
  await q.click('#main .btn--main'); await q.waitForFunction(() => document.body.dataset.view === 'field'); assert.match(await q.text(), /Ireland: CAO/); assert.match(await q.text(), /For Canada, look on each university’s own website\./);
  await end(q);
});
test('the homepage says it is free and needs no account, once, beside the buttons', async () => {
  const p = await visit(); await p.goto(`${(await import('./site.mjs')).site.base}/index.html`);
  assert.equal(await p.locator('#startNote').innerText(), 'Free. No account needed.'); assert.equal((await p.locator('body').innerText()).match(/No account/g)?.length, 1);
  await p.setViewportSize({ width: 1440, height: 900 }); assert.ok(await p.evaluate(() => { const mid = (/** @type {string} */ q) => { const r = /** @type {Element} */ (document.querySelector(q)).getBoundingClientRect(); return r.x + r.width / 2; }; return Math.abs(mid('#startNote') - mid('.hero__acts')) < 2; }), 'the note is centred under the buttons'); await end(p);
});
test('older plans have no countries: they open, and a file carries the ones chosen', async () => {
  const p = await open(plan({ ...YEAR12, subjects: MFP }), 'answer'); assert.match(await p.text(), /Where would you study\?\s+Anywhere/);
  await p.evaluate(() => AltioraState.setProfile({ countries: ['UK', 'IE'] })); const file = await p.evaluate(() => JSON.stringify(AltioraState.exportBackup()));
  await end(p); const q = await visit(); await q.go('/app.html'); assert.ok(await q.evaluate((/** @type {string} */ f) => AltioraState.importBackup(f).ok, file)); assert.deepEqual((await q.saved()).profile.countries, ['UK', 'IE']); await end(q);
});
test('someone who knows what they want: from the homepage straight to course search, with nothing asked first', async () => {
  const p = await visit(); await p.goto(`${(await import('./site.mjs')).site.base}/index.html`); await p.locator('.hero__acts a', { hasText: 'Find a course' }).click(); await p.ready();
  assert.equal(await p.evaluate(() => document.body.dataset.view), 'courses'); await p.fill('#q', 'economics oxford'); assert.ok((await p.locator('#found .row__go[href^="#course-"]').count()) > 0); await end(p);
});
test('a search with no result names the filters, keeps the words, and carries on', async () => {
  const p = await open(bcc(), 'courses'); await p.locator('select[data-act="f-field"]').selectOption('medicine'); await p.fill('#q', 'law');
  const text = await p.locator('#found').innerText(); assert.match(text, /No course on Altiora matches “law” with this filter: Medicine\./); await p.click('[data-act="clear"]');
  assert.equal(await p.inputValue('#q'), 'law'); assert.ok((await listed(p)).length); await end(p);
});
test('foundation years, clearing, gap years and apprenticeships are explained, not just empty', async () => {
  const p = await visit(); await p.go('/app.html#courses'); const say = async (/** @type {string} */ q) => { await p.fill('#q', q); return p.locator('#found').innerText(); };
  for (const [q, words] of [['foundation year', 'foundation years'], ['clearing', 'which courses have places in Clearing'], ['degree apprenticeship', 'apprenticeships']]) { const t = await say(q); assert.ok(t.includes(`Altiora doesn’t show ${words}, so finding nothing here doesn’t mean there are none.`), t); assert.match(t, /UK: UCAS/); }
  assert.match(await say('economics foundation year'), /^Economics/);
  assert.match(await say('gap year'), /Altiora doesn’t list gap years/); await p.locator('#found a[href="#profile"]').click(); await p.waitForFunction(() => document.body.dataset.view === 'profile'); assert.equal(await p.locator('select[data-act="entry"]').count(), 1); await end(p);
});
test('fields with few or no courses still say what they are and where to look', async () => {
  for (const [id, name] of [['dentistry', 'Dentistry'], ['product-design', 'Product design']]) { const p = await open(bcc(), `field-${id}`), t = await p.text(); assert.match(t, new RegExp(name)); assert.match(t, /You’d study/); assert.match(t, /Related fields/); assert.ok(await p.locator('#main a[target="_blank"]').count()); await end(p); }
});
test('an offer within their grades always comes before a higher one they also have the subjects for', async () => {
  for (const [subjects, g] of [[MEG, 'BBB'], [MEG, 'AAB'], [['Biology', 'Chemistry', 'Psychology'], 'BBB'], [['Biology', 'Chemistry', 'Psychology'], 'AAA']]) {
    const p = await open(plan({ ...YEAR12, subjects, predictedGrades: grades(/** @type {string[]} */ (subjects), /** @type {string} */ (g)) }), 'answer'), l = (await listed(p)).filter((/** @type {any} */ c) => c.subjects !== 'missing'), rank = l.map((/** @type {any} */ c) => (c.state === 'meets' ? 0 : c.state === 'below' && c.offer ? 1 : 2));
    assert.deepEqual(rank, [...rank].sort(), `${g} ${subjects}: ${JSON.stringify(l.map((/** @type {any} */ c) => [c.id, c.state]))}`); await end(p);
  }
});
