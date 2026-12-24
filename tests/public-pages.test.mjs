// @ts-check
/* The public pages in the redesign. Every course and university goes through the new templates here, not only the ones
 * published with them, so a page that would lose or change a fact is found before it is rolled out. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { buildModel, shown } from '../scripts/lib/course-pages.mjs';
import { NEW_LOOK, courseHtml, fieldHtml, headline, infoHtml, universityHtml } from '../scripts/lib/public-pages.mjs';
import { INFO_PAGE_CONTENT } from '../scripts/lib/info-pages.mjs';
import { appPieces } from '../scripts/lib/site-pages.mjs';

const require = createRequire(import.meta.url);
const { fieldProfiles } = require('../data/fieldProfiles.js'), { universityProfiles } = require('../data/university-profiles.js');
const view = require('../requirements-view.js'), First = require('../first-questions.js');
const config = loadConfig(), model = buildModel({ courses: loadCourses(), cycle: loadCycle(config.currentCycle), config, fieldProfiles, universityProfiles });
const env = { pieces: appPieces(), pagesCssV: '' };
/** The words on a page, without its markup. @param {string} html */
const words = html => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
const plain = (/** @type {string} */ s) => words(s.replace(/\*\*/g, ' ')).trim();
const mainButton = (/** @type {string} */ html) => /<a class="alt-action alt-action--main" href="([^"]+)">/.exec(html)?.[1];

test('a course page holds every checked requirement exactly as Altiora draws it, and names the rest', () => {
  for (const c of model.paged) {
    const html = courseHtml(model, c, env), url = /^https?:/.test(c.verification?.source ?? '') && (c.verification?.sourceStatus ?? 'ok') === 'ok' ? c.verification.source : null;
    for (const r of model.records(c)) {
      const cat = /** @type {any} */ (config.categories.find(x => x.id === r.category));
      if (shown(r) !== 'unverified' || r.conditions || r.recorded) assert.ok(html.includes(view.rowHtml(cat, r, url).replaceAll('</a> · <a', '</a> <a')), `${c.id} ${r.category}`);
      else assert.match(html, /Not verified yet<\/h3>[\s\S]*Insufficient verified data/, `${c.id} ${r.category}`);
    }
  }
});
test('the first lines come from checked records, and claim no more than the weakest of them', () => {
  for (const c of model.paged) {
    const facts = headline(model, c), html = courseHtml(model, c, env), top = html.slice(0, html.indexOf('id="requirements"'));
    for (const f of facts) assert.notEqual(shown(/** @type {any} */ (f.record)), 'unverified', `${c.id} ${f.label}`);
    if (facts.some(f => shown(/** @type {any} */ (f.record)) === 'partial')) assert.match(top, /Partly verified/, c.id);
    if (facts.length && facts.every(f => shown(/** @type {any} */ (f.record)) === 'verified')) assert.match(top, />Verified</, c.id);
    assert.ok(top.includes(model.cycleLabel), c.id);
  }
});
test('a published minimum is never shown as a usual offer', () => {
  const list = model.paged.filter(c => /minimum/i.test(model.recordOf(c, 'aLevel')?.entry?.typicalOffer ?? ''));
  assert.ok(list.length);
  for (const c of list) {
    const f = headline(model, c).find(x => x.label.startsWith('A-level'));
    assert.match(`${f?.label} ${f?.value}`, /minimum/i, c.id);
  }
});
test('the main button carries what the page is about, in words Altiora understands', () => {
  for (const c of model.paged) assert.deepEqual(First.arrival(new URL(String(mainButton(courseHtml(model, c, env))), 'https://x/courses/').search), { kind: 'course', id: c.id });
  for (const u of model.universities.values()) assert.deepEqual(First.arrival(new URL(String(mainButton(universityHtml(model, u, env))), 'https://x/universities/').search), { kind: 'university', id: First.universitySlug(u.name) });
});
test('a university page lists each of its courses once, with every figure it has', () => {
  for (const u of model.universities.values()) {
    const html = universityHtml(model, u, env), ids = u.courses.map(c => model.primary(c).id);
    assert.equal((html.match(/<th role="rowheader"/g) ?? []).length, new Set(ids).size, u.name);
    for (const c of u.courses) for (const id of ['aLevel', 'ib']) {
      const r = model.recordOf(c, id), v = r && shown(r) !== 'unverified' && model.pageOf(c) ? (id === 'ib' ? r.entry?.overallScore : r.entry?.typicalOffer) : null;
      // A lower boundary shows its whole range, and a second degree its own grades.
      const b = r?.entry?.boundary?.levels, end = b ? `${b.length > 1 ? ` to ${b[b.length - 1].need}` : ''}${id === 'ib' ? ' points' : ''}` : id === 'ib' ? ' points' : '', close = b || r?.entry?.otherDegree ? '<small>' : '</td>';
      if (v && String(v).length <= 12) assert.ok(html.includes(`${v}${end}${close}`), `${u.name} ${c.id} ${v}`);
    }
  }
});
test('a field guide keeps every word of its profile', () => {
  for (const [key, fp] of Object.entries(fieldProfiles)) {
    const text = words(fieldHtml(key, fp, fieldProfiles, model, 'd', env));
    const all = [fp.whatItIs, fp.dayInTheLife, fp.degreeVsSchool, fp.whoThrives, fp.careers.honestNote].flatMap(t => t.split('\n\n')).concat(fp.careers.paths, fp.branches.flatMap((/** @type {any} */ b) => [b.name, b.blurb]), fp.misconceptions.flatMap((/** @type {any} */ m) => [m.myth, m.reality]), (fp.oftenComparedWith ?? []).map((/** @type {any} */ c) => c.howToThinkAboutIt));
    for (const t of all) assert.ok(text.includes(plain(t)), `${key}: ${t.slice(0, 60)}`);
  }
});
test('an information page keeps every section, its text and its address', () => {
  for (const p of INFO_PAGE_CONTENT) {
    const html = infoHtml(p, { iso: '2026-12-24', text: '24 December 2026' }, { ...env, generator: 'g', source: 's' });
    for (const s of p.sections) { assert.ok(html.includes(s.body), `${p.file}: ${s.head}`); if (s.id) assert.ok(html.includes(`id="${s.id}"`)); }
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, p.file);
  }
});
test('the pages in the new design are on disk in it, without the old styles, a script or a tracker of what is read', () => {
  for (const f of NEW_LOOK) {
    const html = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.match(html, /pages\.css\?v=/, f);
    assert.doesNotMatch(html, /styles\.css|course-pages\.css|style="/, f);
    assert.equal((html.match(/<h1/g) ?? []).length, 1, f);
  }
});
