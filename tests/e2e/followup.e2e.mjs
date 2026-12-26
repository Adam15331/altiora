// @ts-nocheck
/* global document, AltioraAdvisor */
/* What two independent reviews of the live site found (December 2026), each as a student would meet it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, plan, few } from './site.mjs';

const CUHK = 'hk-architecture-cuhk', LAW = ['uk-law-birmingham', 'uk-law-exeter'];
const G = (l, g) => Object.fromEntries(l.map((s, i) => [s, g[i]])), ARTS = ['History', 'Geography', 'Politics'];
const IB3 = ['Mathematics: Analysis and Approaches HL', 'Design Technology HL', 'Visual Arts HL'], IB6 = [...IB3, 'Physics SL', 'English A: Literature SL', 'French B SL'];
const apps = applications => ({ journey: { answers: {}, applications } });
const orderOf = p => p.locator('#found .row').evaluateAll(l => l.map(r => r.innerText));
const result = p => p.locator('.result').innerText();

test('the drawing question leads the plan, the route is asked, and the calendar holds the same dates', async () => {
  const p = await open(plan({ qualificationSystem: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'English A: Literature HL', 'Geography SL', 'French B SL', 'Visual Arts SL'], predictedGrades: '38' }, { shortlist: ['hk-architecture-hku', 'uk-architecture-ucl', CUHK] }), 'plan');
  assert.match(await p.locator('.focus h2').innerText(), /through JUPAS\?/);
  assert.match(await p.locator('.rows .row__name').first().innerText(), /^If you’re applying outside JUPAS, get your drawing test question/);
  await p.getByRole('button', { name: 'No, directly to CUHK' }).click();
  assert.equal(await p.locator('.focus h2').innerText(), 'Get your drawing test question for CUHK Architecture');
  assert.ok(!/JUPAS band A|If you’re applying/.test(await p.text()));
  await p.evaluate(() => { const make = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(t => { document.body.dataset.ics = t; }); return make(b); }; });
  await p.locator('[data-act="calendar"]').click(); await p.waitForFunction(() => document.body.dataset.ics);
  const ics = await p.evaluate(() => document.body.dataset.ics), dates = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map(m => m[1]);
  for (const d of ['20270103', '20270107', '20270110']) assert.ok(dates.includes(d), d);
  assert.ok(!dates.includes('20270502') && !dates.includes('20270509'));
  // Done moves on to the next date, can be undone, and the answer can be changed.
  await p.getByRole('button', { name: 'I’ve got it' }).click();
  assert.notEqual(await p.locator('.focus h2').innerText(), 'Get your drawing test question for CUHK Architecture');
  await p.locator('[data-act="undo"]').click();
  assert.equal(await p.locator('.focus h2').innerText(), 'Get your drawing test question for CUHK Architecture');
  await p.locator('[data-act="route"]').click(); assert.match(await p.locator('.focus h2').innerText(), /through JUPAS\?/);
  assert.deepEqual(p.errors, []); await p.done();
});

test('comparing subjects always says something: before a change, after every change, and with nothing left', async () => {
  const sets = [['IB', IB3], ['IB', IB6], ['UK_A_Level', ARTS], ['US_AP', ['AP Calculus AB', 'AP Biology', 'AP Psychology']], ['HK_DSE', ['Mathematics', 'Physics', 'Chemistry']], ['SG_A_Level', ['H2 Mathematics', 'H2 Physics', 'H2 Chemistry']]];
  await few(sets, async ([qualificationSystem, subjects]) => {
    const p = await open(plan({ qualificationSystem, subjects, predictedGrades: null }), 'answer'), said = [];
    await p.locator('[data-act="try"]').first().click();
    const say = async how => { const t = (await result(p)).trim(); if (t.length < 40) said.push(`${qualificationSystem} ${how}: “${t}”`); };
    await say('before a change');
    for (const s of subjects) { await p.locator(`[data-act="drop"][data-id="${s}"]`).click(); await say(`drop ${s}`); await p.locator(`[data-act="keep"][data-id="${s}"]`).click(); await say(`put back ${s}`); }
    for (const s of await p.locator('[data-act="add"] option').evaluateAll(l => l.map(o => o.value).filter(Boolean).filter((_, i) => i % 9 === 0))) { await p.locator('[data-act="add"]').selectOption(s); await say(`add ${s}`); await p.locator('[data-act="reset"]').click(); }
    for (const s of subjects) { const b = p.locator(`[data-act="drop"][data-id="${s}"]`); if (await b.count()) await b.click(); }
    await say('nothing left');
    assert.deepEqual(said, []); assert.deepEqual((await p.saved()).profile.subjects, subjects); assert.deepEqual(p.errors, []); await p.done();
  });
});

test('an IB subject is taken at one level, and one maths course at a time', async () => {
  const p = await open(plan({ qualificationSystem: 'IB', subjects: IB6, predictedGrades: null }), 'answer'); await p.locator('[data-act="try"]').first().click();
  const add = async s => { await p.locator('[data-act="add"]').selectOption(s); return [await p.locator('h1').innerText(), await result(p)]; };
  let [title] = await add('Mathematics: Analysis and Approaches SL'); assert.equal(title, 'What changes if you take Maths AA SL instead of Maths AA HL?');
  await p.locator('[data-act="reset"]').click(); const ai = await add('Mathematics: Applications and Interpretation HL');
  assert.equal(ai[0], 'What changes if you take Maths AI HL instead of Maths AA HL?'); assert.ok(ai[1].length > 100);
  await p.locator('[data-act="reset"]').click(); [title] = await add('Physics HL'); assert.equal(title, 'What changes if you take Physics HL instead of Physics SL?');
  assert.deepEqual((await p.saved()).profile.subjects, IB6);
  await p.at('answer'); assert.equal(await p.locator('h1').innerText(), 'Your 6 subjects'); await p.done();
});

test('courses are in the order the page says, on every way in', async () => {
  const sets = [['BBC', ARTS, 'law'], ['BCC', ['Economics', 'Geography', 'Mathematics'], 'economics'], ['BBB', ['Biology', 'Chemistry', 'Psychology'], 'psychology'], ['DDD', ['Mathematics', 'Geography', 'Business'], 'business'], ['AAB', ['Mathematics', 'Physics', 'Chemistry'], 'all-engineering']];
  await few(sets, async ([g, subjects, field]) => {
    const p = await open(plan({ subjects, predictedGrades: G(subjects, g) }), 'courses'); await p.locator('[data-act="f-field"]').selectOption(field);
    while (await p.locator('[data-act="more"]').count()) await p.locator('[data-act="more"]').click();
    const rows = await orderOf(p), text = await p.locator('#found').innerText();
    const { far, met } = await p.evaluate(() => { const E = AltioraAdvisor, l = [...document.querySelectorAll('#found .row__go[href^="#course-"]')].map(a => E.assess(E.byId(a.getAttribute('href').slice(8)))).filter(a => a.subjects.state !== 'missing').map(a => (a.grades.state === 'meets' ? 0 : a.grades.state === 'below' && a.grades.offer ? a.grades.short?.steps ?? 1 : 100)); return { far: l, met: l.includes(0) }; });
    assert.ok(rows.length && far.length); assert.deepEqual(far, [...far].sort((a, b) => a - b), `${g} ${field}`);
    if (!met) { assert.match(text, /We found no course here where you meet the grades/, `${g} ${field}`); assert.match(text, /official sites list them/); } else assert.ok(!/We found no course here/.test(text), `${g} ${field}`);
    assert.ok(!/chance|likely|safe/i.test(text)); await p.done();
  });
});

test('a field page says the same when nothing there is within the student’s grades', async () => {
  const p = await open(plan({ subjects: ARTS, predictedGrades: G(ARTS, 'BBC') }), 'field-law');
  assert.match(await p.text(), /You’re predicted BBC\. We found no course here where you meet the grades, so the nearest come first/); await p.done();
});

test('the country filter, its summary and the list agree', async () => {
  const p = await open(plan({ subjects: ARTS, predictedGrades: null, countries: ['UK'] }), 'courses'), sum = () => p.locator('[data-key="where"] small').innerText(), count = async () => Number((await p.locator('#found .fine').innerText()).match(/\d+/)[0]);
  await p.locator('[data-act="f-field"]').selectOption('law'); const uk = await count(); assert.equal(await sum(), 'The UK');
  await p.locator('[data-act="away"]').click(); assert.ok(await count() > uk); assert.match(await sum(), /Showing other countries too/);
  await p.locator('[data-act="f-field"]').selectOption('economics'); assert.equal(await sum(), 'The UK'); assert.ok((await orderOf(p)).every(t => !/\n(US|Hong Kong|Ireland)\b/.test(t)));
  await p.reload(); await p.ready(); assert.equal(await sum(), 'The UK'); await p.done();
  const q = await open(plan({ subjects: ARTS, predictedGrades: null, countries: ['US'] }), 'courses'); await q.locator('[data-act="f-field"]').selectOption('law');
  assert.match(await q.text(), /None of these are in the US/); assert.match(await q.locator('[data-key="where"] small').innerText(), /Showing other countries too/); await q.done();
});

test('one application sent changes nothing for the ones still to send', async () => {
  const sent = { [LAW[0]]: { status: 'submitted', on: '2026-12-20' } }, me = { subjects: ARTS, predictedGrades: G(ARTS, 'BBC') };
  const p = await open(plan(me, { shortlist: LAW, ...apps(sent) }), 'shortlist'), text = await p.text();
  assert.match(text, /Birmingham Law\s+Application sent/); assert.match(text, /Exeter Law\s+Asks for AAA, which is higher/); assert.match(text, /Try different grades/); assert.match(text, /Closer to BBC/);
  assert.deepEqual((await p.saved()).journey.applications[LAW[0]].status, 'submitted');
  await p.at('plan'); assert.match(await p.text(), /Exeter Law asks for more than BBC/); await p.done();
  const all = await open(plan(me, { shortlist: LAW, ...apps({ ...sent, [LAW[1]]: { status: 'submitted', on: '2026-12-20' } }) }), 'shortlist'); assert.ok(!/Try different grades|Closer to/.test(await all.text())); await all.done();
});

test('each step has its own button, and finishing one moves on', async () => {
  const p = await open(plan({}, { shortlist: ['uk-maths-warwick', LAW[0]], ...{ testPlans: [] } }), 'plan', { on: '2026-12-30T10:00:00' }), row = t => p.locator('.focus, .rows .row').filter({ hasText: t });
  while (await p.locator('.focus [data-act="reply"]').count()) await p.locator('.focus [data-act="reply"]').last().click();
  await row('Ask your school for your reference').getByRole('button', { name: 'I’ve asked' }).click();
  const draft = row('Finish a draft of your personal statement'); assert.ok(!/I’ve asked/.test(await draft.innerText()));
  await draft.getByRole('button', { name: 'I’ve finished a draft' }).click(); assert.equal(await row('Finish a draft of your personal statement').count(), 0); await p.done();
});

test('a quiet week’s button belongs to its next step', async () => {
  const p = await open(plan({ yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, subjects: ['Biology', 'Chemistry', 'Mathematics'], predictedGrades: null }, { shortlist: ['uk-medicine-kcl'] }), 'plan'), t = await p.locator('.quiet').innerText();
  assert.match(t, /Next: Check whether you’ll need the UCAT/); assert.match(t, /Official UCAT site/); assert.ok(!/Find another course/.test(t)); await p.done();
});

test('AP scores are said one by one', async () => {
  const l = ['AP Psychology', 'AP Statistics', 'AP English Literature and Composition'], p = await open(plan({ qualificationSystem: 'US_AP', subjects: l, predictedGrades: G(l, '544') }), 'course-uk-law-bristol');
  await p.at('answer'); assert.match(await p.text(), /Asks for AP scores of 4, 4 and 4/); assert.ok(!/\b444\b/.test(await p.text())); await p.done();
});

test('a deadline long gone is marked as passed, with what to do about it', async () => {
  const p = await open(plan({}, { shortlist: ['uk-maths-oxford', 'uk-maths-warwick'] }), 'plan', { on: '2026-12-26T10:00:00' }), row = p.locator('.row', { hasText: 'The deadline for Oxford Mathematics has passed' });
  assert.equal(await row.count(), 1); assert.match(await p.text(), /15 October[\s\S]{0,160}Passed/);
  await row.getByRole('button', { name: 'I applied' }).click(); assert.equal((await p.saved()).journey.applications['uk-maths-oxford'].status, 'submitted'); assert.equal(await row.count(), 0); await p.done();
});

test('starting a portfolio is a step on the plan, ticked once for every course it covers, and can be undone', async () => {
  const p = await open(plan({ yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028, subjects: ['Mathematics', 'Physics', 'Art and Design'], predictedGrades: null }, { shortlist: ['hk-architecture-hku', 'uk-architecture-ucl'] }), 'plan');
  const step = p.locator('.row, .focus').filter({ hasText: 'Start your portfolio for HKU' }), saved = async () => Object.keys((await p.saved()).journey.answers).filter(k => k.startsWith('step:portfolio:')).sort();
  assert.match(await step.innerText(), /UCL asks only some applicants\./);
  await step.getByRole('button', { name: 'I’ve started' }).click(); assert.deepEqual(await saved(), ['step:portfolio:hk-architecture-hku', 'step:portfolio:uk-architecture-ucl']); assert.equal(await step.count(), 0); assert.match(await p.locator('#said').innerText(), /Marked as started, not sent/);
  await p.locator('[data-act="undo"]').click(); assert.deepEqual(await saved(), []); assert.equal(await step.count(), 1);
  assert.deepEqual(p.errors, []); await p.done();
});

test('a portfolio comes after anything with a date, including the student’s own task and a question', async () => {
  const own = [{ id: 'o1', key: 'own:1', type: 'own', text: 'Email my art teacher', addedOn: '2026-12-20', dueDate: '2026-12-26', area: 'applications', status: 'open', done: false, origin: 'student' }], art = { subjects: ['Mathematics', 'Physics', 'Art and Design'], predictedGrades: null };
  for (const ids of [['hk-architecture-hku'], ['uk-architecture-ucl'], ['hk-architecture-hku', 'uk-architecture-ucl']]) {
    const p = await open(plan(art, { shortlist: ids, planItems: own }), 'plan'), rows = await p.locator('.row__name').allInnerTexts();
    assert.ok(rows.includes('Email my art teacher')); assert.match(rows.at(-1), /^Start (your|a) portfolio/); assert.equal(await p.locator('.focus h2').filter({ hasText: 'portfolio' }).count(), 0);
    assert.deepEqual(p.errors, []); await p.done();
  }
});
