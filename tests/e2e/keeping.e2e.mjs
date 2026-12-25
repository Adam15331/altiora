// @ts-nocheck
/* global document, localStorage, window, AltioraState */
/* What stays private and what is kept: the security policy on every flow, sharing, a save that can't be read, retired courses, statement review, interview practice, printing, iPhone calendars. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { KEY, ROOT, few, open, plan, site, visit } from './site.mjs';

const Schemas = createRequire(import.meta.url)('../../context-schema.js');
const Y13 = { yearGroup: 'Year 13', yearsUntilApplication: 0 };
const STORY = [{ id: 'r', type: 'club', title: 'Robotics club' }, { id: 'h', type: 'volunteering', title: 'Hospital volunteering' }];
const full = (p = {}, r = {}) => plan({ yearGroup: 'Year 12', yearsUntilApplication: 1, predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'B', Physics: 'A' }, notes: 'PRIVATE-NOTE', statementDrafts: { q1: 'PRIVATE-DRAFT', q2: '', q3: '' }, achievements: STORY, ...p }, { shortlist: ['uk-engineering-cambridge', 'uk-maths-durham'], ...r });
const got = async (p, press) => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return { name: f.suggestedFilename(), text: fs.readFileSync(await f.path(), 'utf8'), url: f.url() }; };
const end = async p => { assert.deepEqual(p.errors, []); await p.done(); };

async function watched(o = {}) {
  const hosts = {}, fonts = [], broken = [], p = await visit({ ...o, route: r => r.continue() });
  await p.context().unroute('**/*');
  await p.context().route('**/*', r => { const u = new URL(r.request().url()); if (/\.(woff2?|ttf|otf)$/.test(u.pathname)) fonts.push(u.href); if (u.origin === site.base) return r.continue(); hosts[u.host] = (hosts[u.host] ?? 0) + 1; return r.abort(); });
  await p.exposeFunction('cspSeen', v => { broken.push(v); });
  await p.addInitScript(() => document.addEventListener('securitypolicyviolation', e => window.cspSeen(`${e.violatedDirective} ${e.blockedURI}`)));
  p.on('console', m => { if (/Content Security Policy/i.test(m.text()) || (m.type() === 'error' && !/^Failed to load resource/.test(m.text()))) broken.push(m.text()); });
  return Object.assign(p, { hosts, fonts, broken });
}
const BEACON = ['static.cloudflareinsights.com', 'cloudflareinsights.com'];
test('no page breaks the security policy, downloads a font, or contacts anyone but the visit counter', async () => {
  const p = await watched({ state: full(Y13) });
  await p.go('/app.html');
  for (const v of ['answer', 'whatif', 'courses', 'deciding', 'fields', 'field-law', 'course-uk-engineering-cambridge', 'shortlist', 'versus', 'plan', 'interview-uk-engineering-cambridge', 'statement', 'profile', 'share', 'summary']) await p.at(v);
  await p.at('shortlist'); await p.click('.tryout summary'); await p.locator('select[data-act="grade"]').first().selectOption('A');
  await p.at('plan'); await p.locator('[data-act="calendar"]').first().click();
  await p.at('profile'); await got(p, () => p.click('[data-act="export"]'));
  await p.click('[data-act="erase"]'); await Promise.all([p.waitForEvent('load'), p.click('[data-act="dialog-yes"]')]); await p.ready();
  await p.locator('[data-act="system"]').first().click();
  for (const u of ['/index.html', '/courses/uk-maths-bath.html', '/universities/university-of-bath.html', '/fields/law.html', '/how-altiora-works.html', '/privacy.html', '/404.html']) { await p.goto(site.base + u); await p.waitForLoadState('load'); }
  assert.deepEqual(p.broken, []); assert.deepEqual(p.fonts, []); assert.deepEqual(Object.keys(p.hosts).filter(h => !BEACON.includes(h)), []); assert.ok(p.hosts[BEACON[0]] >= 1);
  await end(p);
});
test('the policy works: an inline script and an inline handler are refused and reported', async () => {
  const p = await watched(); await p.go('/app.html');
  await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.ran = 1'; document.head.append(s); const b = document.createElement('button'); b.setAttribute('onclick', 'window.ran = 2'); document.body.append(b); b.click(); });
  await p.waitForTimeout(150); assert.equal(await p.evaluate(() => window.ran), undefined); assert.ok(p.broken.length >= 2); await p.done();
});
test('sharing: nothing is chosen for the student, the preview is exactly what leaves, and nothing is sent', async () => {
  const asked = [], p = await visit({ state: full(), context: { permissions: ['clipboard-read', 'clipboard-write'] }, route: r => { asked.push(r.request().url()); return r.continue(); } }); await p.go('/app.html#share');
  const part = id => p.locator(`[data-act="share-part"][data-id="${id}"]`);
  assert.equal(await p.locator('[data-act="share-part"]:checked').count(), 0); assert.equal(await p.locator('[data-act="share-show"]').isDisabled(), true); assert.equal(await part('gaps').isDisabled(), true);
  await part('basics').check(); await p.click('[data-act="share-show"]');
  const shown = await p.locator('.share-text').textContent(), d = JSON.parse(shown); assert.deepEqual(Schemas.validate(Schemas.CONTEXT, d), []); assert.deepEqual(d.included, ['basics']); assert.doesNotMatch(shown, /PRIVATE|A\*|uk-maths/);
  const n = asked.length; assert.equal((await got(p, () => p.click('[data-act="share-save"]'))).text, shown);
  await p.click('[data-act="share-copy"]'); await p.locator('#said', { hasText: 'Copied' }).waitFor(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), shown);
  assert.deepEqual(asked.slice(n).filter(u => !u.startsWith('blob:')), []);
  for (const id of await p.locator('[data-act="share-part"]').evaluateAll(l => l.map(x => x.dataset.id))) if (!(await part(id).isDisabled())) await part(id).check();
  assert.equal(await p.locator('.share-text').count(), 0, 'an old preview can’t be shared');
  for (const id of await p.locator('[data-act="share-part"]:not(:checked)').evaluateAll(l => l.map(x => x.dataset.id))) await part(id).check();
  await p.click('[data-act="share-show"]'); const all = await p.locator('.share-text').textContent(); assert.deepEqual(Schemas.validate(Schemas.CONTEXT, JSON.parse(all)), []); assert.match(all, /PRIVATE-NOTE/); assert.doesNotMatch(all, /PRIVATE-DRAFT/);
  await part('grades').uncheck(); assert.equal(await part('gaps').isChecked(), false);
  await end(p);
});
test('a save that can’t be read is never written over: say so, download it, then start again', async () => {
  const broken = '{"profile": {"subjects": ["Maths"', p = await open(broken), raw = () => p.evaluate(k => localStorage.getItem(k), KEY), box = p.locator('#notices [role="alert"]');
  assert.match(await box.innerText(), /couldn’t read the plan saved in this browser[\s\S]*hasn’t been changed or deleted/);
  await p.evaluate(() => AltioraState.addToShortlist('uk-maths-durham')); assert.equal(await raw(), broken);
  const f = await got(p, () => p.click('[data-act="damaged"]')); assert.equal(f.text, broken); assert.match(f.name, /^altiora-unreadable-save-/);
  await p.click('[data-act="start-again"]'); await p.click('[data-act="dialog-no"]'); assert.equal(await raw(), broken);
  await p.click('[data-act="start-again"]'); await Promise.all([p.waitForEvent('load'), p.click('[data-act="dialog-yes"]')]); await p.ready();
  assert.deepEqual((await p.saved())?.shortlist ?? [], []); assert.equal(await box.count(), 0); await end(p);
});
test('a course Altiora no longer lists is named, kept until the student removes it, and breaks nothing', async () => {
  const id = fs.readFileSync(path.join(ROOT, 'data/courseRequirements.js'), 'utf8').match(/retiredCourses\s*=\s*\[[\s\S]*?id:\s*['"]([^'"]+)/)[1];
  const p = await open(full({}, { shortlist: ['uk-maths-durham', id] }), 'shortlist'); assert.match(await p.locator('#notices').innerText(), /no longer/);
  assert.ok((await p.saved()).shortlist.includes(id)); for (const v of ['plan', 'versus', 'summary', 'shortlist']) await p.at(v);
  await p.click('[data-act="drop-retired"]'); assert.deepEqual((await p.saved()).shortlist, ['uk-maths-durham']); assert.equal((await p.locator('#notices').innerText()).trim(), ''); await end(p);
});
test('the statement check reads all three answers as typed, and again after a reload', async () => {
  const p = await open(full({ statementDrafts: { q1: '', q2: '', q3: '' } }), 'statement');
  for (const [q, t] of [['q1', 'I became curious about systems at the robotics club, where I learned to break a problem into small testable steps every week.'], ['q2', 'In mathematics lessons I learned to break a problem into small testable steps whenever a proof got hard.'], ['q3', 'Outside lessons I ran weekly sessions at the robotics club for younger pupils.']]) await p.locator(`textarea[data-id="${q}"]`).fill(t);
  const check = async () => { await p.click('[data-act="review"]'); const t = await p.locator('#review').innerText(); assert.match(t, /“Robotics club” appears in answers 1 and 3/); assert.match(t, /same wording appears in answers 1 and 2: “I learned to break a problem into small testable steps”/); assert.match(t, /“Hospital volunteering”/); };
  await check(); await p.reload(); await p.ready(); await check(); await end(p);
});
test('interview practice uses the university’s own word, times an answer and remembers what was practised', async () => {
  const p = await open(full({}, { shortlist: ['ca-engineering-utoronto'] })); await p.at('interview-ca-engineering-utoronto');
  assert.equal(await p.locator('h1').innerText(), 'Personal Profile practice'); for (const h of await p.locator('#main h2, #main h3').allInnerTexts()) assert.doesNotMatch(h, /interview/i);
  await p.click('#timer'); assert.equal(await p.locator('#timer').innerText(), 'Pause'); await p.locator('[data-act="iv-done"]').check(); await p.reload(); await p.ready();
  assert.match(await p.text(), /1 practised/); await end(p);
});
test('the printed summary holds the plan and nothing private', async () => {
  const p = await open(full(), 'summary'); const t = await p.text(); for (const w of ['Mathematics (A*)', 'Cambridge', 'Durham']) assert.ok(t.includes(w), w); assert.doesNotMatch(t, /PRIVATE/);
  await p.emulateMedia({ media: 'print' }); assert.equal(await p.locator('#bar').isVisible(), false); assert.equal(await p.locator('.no-print').isVisible(), false); await end(p);
});
test('iPhone: the calendar opens as text/calendar, with no download attribute and no network', async () => {
  const asked = [], p = await visit({ state: full(Y13), context: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }, route: r => { asked.push(r.request().url()); return r.continue(); } }); await p.go('/app.html#plan');
  const files = []; p.on('download', d => files.push(d.url())); const n = asked.length; await p.locator('[data-act="calendar"]').first().click({ noWaitAfter: true }); await p.waitForTimeout(800);
  assert.equal(files.length, 1); assert.match(decodeURIComponent(files[0]), /^data:text\/calendar;charset=utf-8,BEGIN:VCALENDAR\r\n[\s\S]*SUMMARY:[^\r]*(Cambridge|Durham|UCAS)/);
  assert.equal(await p.locator('a[download]').count(), 0); assert.deepEqual(asked.slice(n).filter(u => /^https?:/.test(u)), []); await p.done();
});
test('every link to a source is a full-size target, and nothing scrolls sideways, from 320px up', async () => {
  await few([320, 390, 768, 1280], async width => { const p = await open(full(), '', { context: { viewport: { width, height: 800 } } }), bad = [];
    for (const v of ['answer', 'whatif', 'courses', 'deciding', 'fields', 'field-law', 'course-uk-engineering-cambridge', 'shortlist', 'versus', 'plan', 'interview-uk-engineering-cambridge', 'statement', 'profile', 'share', 'summary']) { await p.at(v);
      bad.push(...await p.evaluate(x => { document.querySelectorAll('details').forEach(d => { d.open = true; }); const o = document.documentElement.scrollWidth > window.innerWidth ? [`${x} scrolls`] : []; for (const a of document.querySelectorAll('#main a[target="_blank"], #main button, #main select')) { const r = a.getBoundingClientRect(); if (r.width && r.height < 43.5 && !a.closest('p, li')) o.push(`${x} ${a.textContent.trim().slice(0, 30)} ${r.height}`); } return o; }, v)); }
    assert.deepEqual([...new Set(bad)], [], String(width)); await end(p); });
});
