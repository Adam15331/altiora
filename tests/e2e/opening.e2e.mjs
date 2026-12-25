// @ts-nocheck
/* global document, localStorage, window, Element */
/* From the address to a page that hears the student: slow files, missing files, taps before it is ready, and links from elsewhere. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY, few, open, plan, site, visit } from './site.mjs';

const LATE = /advisor\.js|main\.js/, HELD = () => { let let_; const p = new Promise(r => { let_ = r; }); return [p, let_]; };
const Y12 = (p = {}, r = {}) => plan({ yearGroup: 'Year 12', yearsUntilApplication: 1, ...p }, r);
const tap = (p, id) => p.locator(`#main [data-act][data-id="${id}"]`).click();
const go = (p, url = '/app.html') => p.goto(site.base + url, { waitUntil: 'commit' });
const state = p => p.evaluate(() => window.AltioraBoot.state);
const profile = async p => (await p.saved())?.profile;

test('a returning student on a slow connection is told it is opening, and then it opens', async () => {
  const [held, release] = HELD(), p = await visit({ state: Y12({}, { shortlist: ['uk-maths-durham'] }), route: async r => { if (/advisor\.js/.test(r.request().url())) await held; return r.continue(); } });
  await go(p); await p.locator('#pageOpening', { hasText: 'Opening Altiora' }).waitFor(); assert.equal(await state(p), 'opening');
  release(); await p.ready(); assert.equal(await p.locator('#pageOpening').count(), 0); assert.equal(await p.view(), 'plan');
  assert.deepEqual(p.errors, []); await p.done();
});
test('a file that doesn’t arrive is said, the saved plan is untouched, and trying again works', async () => {
  await few(['state.js', 'advisor.js', 'fields.js', 'tools.js', 'main.js'], async file => {
    let broken = true; const p = await visit({ state: Y12({}, { shortlist: ['uk-engineering-cambridge'] }), route: r => (broken && r.request().url().includes(`/${file}`) ? r.abort() : r.continue()) });
    await go(p); const box = p.locator('#pageOpening[role="alert"]'); await box.waitFor();
    assert.match(await box.innerText(), /didn’t finish opening[\s\S]*still on this device/, file);
    assert.deepEqual((await p.saved()).shortlist, ['uk-engineering-cambridge'], file);
    broken = false; await box.locator('button').click(); await p.ready(); assert.equal(await p.locator('#pageOpening').count(), 0, file); await p.done();
  });
});
test('the first question can be answered while the rest loads, on both ways in, and the answer is kept', async () => {
  for (const [hash, id, read, want] of [['', 'IB', s => s.qualificationSystem, 'IB'], ['#deciding', 'wo', s => s.likes, ['wo']]]) {
    const [held, release] = HELD(), p = await visit({ route: async r => { if (LATE.test(r.request().url())) await held; return r.continue(); } });
    await go(p, `/app.html${hash}`); await tap(p, id); assert.equal(await state(p), 'opening');
    if (!hash) await p.locator('#pageOpening', { hasText: 'One moment' }).waitFor();
    release(); await p.ready(); assert.deepEqual(read(await profile(p)), want);
    if (!hash) assert.ok(await p.locator('.levels button').count() > 5, 'the subjects follow');
    else assert.equal(await p.locator('[data-id="wo"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(p.errors, []); await p.done();
  }
});
test('loading finishes under a student’s finger: the button, their place and the tap are kept', async () => {
  const [held, release] = HELD(), p = await visit({ route: async r => { if (LATE.test(r.request().url())) await held; return r.continue(); } });
  await go(p, '/app.html#deciding'); await tap(p, 'he');
  const b = p.locator('[data-id="wo"]'), box = await b.boundingBox();
  await p.mouse.move(box.x + 10, box.y + 10); await p.mouse.down(); release(); await p.ready(); await p.mouse.up();
  assert.deepEqual((await profile(p)).likes, ['he', 'wo']); assert.deepEqual(await b.boundingBox(), box);
  assert.deepEqual(p.errors, []); await p.done();
});
test('Altiora is ready once: ready or failed, and nothing after that changes it', async () => {
  const p = await open(null); await p.evaluate(() => { window.dispatchEvent(new window.ErrorEvent('error', { filename: `${window.location.origin}/main.js`, message: 'later' })); });
  assert.equal(await state(p), 'ready'); assert.equal(await p.locator('#pageOpening').count(), 0); await p.done();
  const bad = await visit({ route: r => (/tools\.js/.test(r.request().url()) ? r.abort() : r.continue()) }); await go(bad); await bad.waitForFunction(() => window.AltioraBoot?.state === 'failed');
  await bad.evaluate(() => window.AltioraBoot.ready()); assert.equal(await state(bad), 'failed'); assert.ok(await bad.locator('#pageOpening[role="alert"]').isVisible()); await bad.done();
});
test('files that run before main.js only listen for events that wait until it is ready', async () => {
  const p = await visit(); await p.addInitScript(() => {
    window.heard = []; const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, ...rest) { const from = new Error().stack?.split('\n')[2] ?? ''; if ((this === window || this === document || this instanceof Element) && window.AltioraBoot?.state === 'opening') window.heard.push([type, from.match(/\/([\w-]+\.js)/)?.[1] ?? '']); return add.call(this, type, ...rest); };
  });
  await go(p); await p.ready();
  const holds = ['click', 'focusin', 'focusout', 'change', 'input', 'submit', 'invalid', 'toggle', 'visibilitychange'];
  const bad = (await p.evaluate(() => window.heard)).filter(([t, f]) => f && !['boot.js', 'first-questions.js', 'main.js'].includes(f) && !holds.includes(t));
  assert.deepEqual(bad, []); await p.done();
});
test('another tab finishes first: its plan wins and no early answer comes back over it', async () => {
  const [held, release] = HELD(), p = await visit({ route: async r => { if (/state\.js/.test(r.request().url())) await held; return r.continue(); } });
  await go(p); await tap(p, 'IB'); await p.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(Y12({}, { shortlist: ['uk-maths-durham'] }))]);
  release(); await p.ready(); const s = await p.saved(); assert.deepEqual([s.profile.qualificationSystem, s.shortlist], ['UK_A_Level', ['uk-maths-durham']]); await p.done();
});
test('the first visit works from the keyboard alone, and each screen starts at its heading', async () => {
  const p = await open(null), tabTo = async want => { for (let i = 0; i < 90; i++) { await p.keyboard.press('Tab'); if ((await p.evaluate(() => document.activeElement.textContent.trim())).startsWith(want)) return; } throw new Error(`Tab never reached ${want}`); };
  await tabTo('A-levels'); await p.keyboard.press('Enter');
  for (const s of ['Mathematics', 'Physics']) { await tabTo(s); await p.keyboard.press('Space'); }
  await tabTo('See'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.body.dataset.view === 'answer');
  assert.equal(await p.evaluate(() => document.activeElement.closest('h1, #main') !== null), true);
  await tabTo('Save'); await p.keyboard.press('Enter'); assert.equal((await p.saved()).profile.candidateFields.length, 1);
  assert.deepEqual(p.errors, []); await p.done();
});
test('the homepage never downloads Altiora’s data for someone who is only reading', async () => {
  const asked = [], p = await visit({ route: r => { asked.push(new URL(r.request().url()).pathname); return r.continue(); } });
  await p.goto(`${site.base}/index.html`); await p.waitForLoadState('load'); await p.waitForTimeout(300);
  assert.deepEqual(asked.filter(f => /^\/(data\/|main\.js|state\.js|advisor\.js|app\.html)/.test(f)), []); await p.done();
});
test('links from public pages, older links and unknown ones open the right screen, and choose nothing for the student', async () => {
  const y = Y12({}, { shortlist: ['uk-maths-durham'] });
  for (const [s, url, view] of [[null, '?course=uk-maths-bath', 'check'], [y, '?course=uk-maths-bath', 'course'], [y, '?field=law', 'field'], [y, '?view=progress', 'plan'], [y, '?view=checkin', 'plan'], [y, '?view=applying', 'shortlist'],
    [null, '?mode=strengths', 'deciding'], [y, '?course=nothing-here', 'plan'], [y, '#course-nothing-here', null], [y, '#nonsense', null], [null, '?guide=medicine', null], [y, '?university=university-of-bath', null]]) {
    const p = await visit({ state: s }); await p.goto(`${site.base}/app.html${url}`); await p.ready();
    if (view) assert.equal(await p.view(), view, url); assert.ok((await p.text()).trim().length > 30, url);
    assert.deepEqual((await p.saved())?.shortlist ?? [], s?.shortlist ?? [], url); assert.deepEqual(p.errors, [], url); await p.done();
  }
});
test('a public course page asks someone new for their subjects, then leads to that course', async () => {
  const p = await visit({ context: { viewport: { width: 320, height: 640 } } }); await p.goto(`${site.base}/courses/uk-maths-bath.html`);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await p.locator('a[href*="app.html?course="]').first().click(); await p.ready(); assert.equal(await p.view(), 'check');
  await tap(p, 'UK_A_Level'); await tap(p, 'Mathematics'); await tap(p, 'Physics'); await p.locator('.dock a').click(); await p.locator('#main a[href="#course-uk-maths-bath"]').first().click();
  await p.waitForFunction(() => document.body.dataset.view === 'course'); assert.match(await p.text(), /Bath/);
  await p.locator('[data-act="save"]').first().click(); assert.deepEqual((await p.saved()).shortlist, ['uk-maths-bath']); assert.deepEqual(p.errors, []); await p.done();
});
