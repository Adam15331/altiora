// @ts-check
/* The public pages: every course, university and field goes through its template here, so a page that would lose or change
 * a fact is found before it is published. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { buildModel, shown } from '../scripts/lib/course-pages.mjs';
import { courseHtml, coursesHtml, fieldHtml, fieldsHtml, headline, infoHtml, namedSources, notFoundHtml, universitiesHtml, universityHtml } from '../scripts/lib/public-pages.mjs';
import { subjectLine } from '../scripts/lib/subject-lines.mjs';
import { INFO_PAGE_CONTENT } from '../scripts/lib/info-pages.mjs';
import { appPieces } from '../scripts/lib/site-pages.mjs';

const require = createRequire(import.meta.url);
const { fieldProfiles } = require('../data/fieldProfiles.js'), { universityProfiles } = require('../data/university-profiles.js');
const view = require('../requirements-view.js'), First = require('../first-questions.js');
const config = loadConfig(), model = buildModel({ courses: loadCourses(), cycle: loadCycle(config.currentCycle), config, fieldProfiles, universityProfiles });
const env = { pieces: appPieces() };
/** The words on a page, without its markup. @param {string} html */
const words = html => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
const plain = (/** @type {string} */ s) => words(s.replace(/\*\*/g, ' ')).trim();
const mainButton = (/** @type {string} */ html) => /<a class="alt-action alt-action--main" href="([^"]+)">/.exec(html)?.[1];

test('a course page holds every checked requirement exactly as Altiora draws it, and names the rest', () => {
  for (const c of model.paged) {
    const html = courseHtml(model, c, env), url = /^https?:/.test(c.verification?.source ?? '') && (c.verification?.sourceStatus ?? 'ok') === 'ok' ? c.verification.source : null;
    for (const r of model.records(c)) {
      const cat = /** @type {any} */ (config.categories.find(x => x.id === r.category));
      if (shown(r) !== 'unverified' || r.conditions || r.recorded) assert.ok(html.includes(view.rowHtml(cat, namedSources(r), url).replaceAll('</a> · <a', '</a> <a')), `${c.id} ${r.category}`);
      else assert.match(html, /Not verified yet<\/h3>[\s\S]*Insufficient verified data/, `${c.id} ${r.category}`);
    }
  }
});
test('a source link says where it goes, and changes nothing else about the record', () => {
  for (const c of model.paged) for (const r of model.records(c)) {
    const n = namedSources(r);
    assert.deepEqual({ ...n, sources: n.sources.map((s, i) => ({ ...s, label: r.sources[i].label })) }, r);
    n.sources.forEach((s, i) => assert.equal(s.label, r.sources[i].label === 'Official source' ? `Official page on ${new URL(s.url).hostname.replace(/^www\./, '')}` : r.sources[i].label));
    assert.doesNotMatch(courseHtml(model, c, env), />Official source</, c.id);
  }
});
test('a course page says when it was last checked before its requirements begin', () => {
  for (const c of model.paged) { const html = courseHtml(model, c, env); assert.match(html.slice(0, html.indexOf('id="requirements"')), /<time datetime="\d{4}-\d\d-\d\d">/, c.id); }
});
test('the first lines come from checked records, and claim no more than the weakest of them', () => {
  for (const c of model.paged) {
    const facts = headline(model, c), html = courseHtml(model, c, env), top = html.slice(0, html.indexOf('id="requirements"'));
    const states = facts.records.map(x => shown(/** @type {any} */ (x)));
    assert.ok(!states.includes('unverified'), c.id);
    if (states.includes('partial')) assert.match(top, /Partly verified/, c.id);
    if (states.length && states.every(x => x === 'verified')) assert.match(top, />Verified</, c.id);
    assert.ok(top.includes(model.cycleLabel), c.id);
  }
});
test('a published minimum is never shown as a usual offer', () => {
  const list = model.paged.filter(c => /minimum/i.test(model.recordOf(c, 'aLevel')?.entry?.typicalOffer ?? ''));
  assert.ok(list.length);
  for (const c of list) {
    const f = headline(model, c).quals.find(x => x.id === 'aLevel');
    assert.match(`${f?.label} ${f?.value} ${f?.words}`, /minimum/i, c.id);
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
      const b = r?.entry?.boundary?.levels, end = b ? `${b.length > 1 ? ` to ${b[b.length - 1].need}` : ''}${id === 'ib' ? ' points' : ''}` : id === 'ib' ? ' points' : '';
      if (v && String(v).length <= 12) assert.ok([...(b || r?.entry?.otherDegree ? [] : ['</td>']), '<small>'].some(x => html.includes(`${v}${end}${x}`)), `${u.name} ${c.id} ${v}`);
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
test('a required subject is always named with the qualification it is for', () => {
  const at = (/** @type {string} */ id, /** @type {string} */ q) => headline(model, model.courses.find(c => c.id === id)).quals.find(x => x.id === q)?.subjects;
  // Durham Mathematics: Further Mathematics is an A-level, and IB students need one Higher Level course.
  assert.equal(at('uk-maths-durham', 'aLevel'), 'Mathematics and Further Mathematics');
  assert.equal(at('uk-maths-durham', 'ib'), 'HL Mathematics: Analysis and Approaches');
  for (const c of model.paged) {
    const top = headline(model, c), html = courseHtml(model, c, env), row = universityHtml(model, /** @type {any} */ (model.universities.get(c.university)), env);
    for (const id of /** @type {const} */ (['aLevel', 'ib'])) {
      const r = model.recordOf(c, id), line = subjectLine(r, { ib: id === 'ib' }), q = top.quals.find(x => x.id === id);
      const need = shown(r) === 'unverified' ? [] : [...(r?.entry?.subjects?.required ?? []), ...(r?.entry?.rules ?? [])];
      assert.equal(!!line, need.length > 0 || (id === 'ib' && shown(r) !== 'unverified' && !!r?.entry?.subjects?.standardLevel?.length), `${c.id} ${id}: a line exactly when something is required`);
      if (!line) continue;
      assert.equal(q?.subjects, line, `${c.id} ${id}`);
      assert.match(words(html), new RegExp(`${id === 'ib' ? 'IB' : 'A-level'}[^]{0,220}${line.slice(0, 20).replace(/[*.()+]/g, '\\$&')}`), `${c.id} ${id}: the subjects follow the qualification's name`);
      assert.ok(words(row).includes(line), `${c.id} ${id}: the university page has the same line`);
      // An A-level name never reaches an IB line.
      if (id === 'ib') assert.doesNotMatch(line, /Further Mathematics|A-level/i, c.id);
      else assert.doesNotMatch(line, /\bHL\b|\bSL\b|Higher Level/, c.id);
    }
    // A line for every qualification at once is used only when no qualification has its own.
    const general = top.rest.find(f => /ubjects$/.test(f.label));
    if (general) assert.ok(top.quals.every(q => !q.subjects), c.id);
    // One qualification known and the other not: the page says which isn't.
    if (top.quals.length === 1 && c.country !== 'US' && top.quals[0].record && shown(/** @type {any} */ (model.recordOf(c, top.quals[0].id === 'ib' ? 'aLevel' : 'ib'))) === 'unverified') assert.match(words(html), /(A-level|IB) not checked yet\./, c.id);
  }
});
test('what does not fit in a subject line is said to exist', () => {
  for (const c of model.paged) for (const id of ['aLevel', 'ib']) {
    const r = model.recordOf(c, id), line = subjectLine(r, { ib: id === 'ib' });
    if (!line) continue;
    for (const rule of r?.entry?.rules ?? []) if (!rule.named && rule.of.length + (rule.also?.length ?? 0) > 3) {
      const inFull = [...rule.of.map((/** @type {string} */ x) => x.replace(/_/g, ' ')), ...(rule.also ?? [])].every(x => line.includes(x));
      assert.ok(inFull || /of \d+ listed (HL )?subjects/.test(line), `${c.id} ${id}: ${line}`);
    }
  }
});
const lists = { 'courses/index.html': coursesHtml(model, env), 'universities/index.html': universitiesHtml(model, env), 'fields/index.html': fieldsHtml(fieldProfiles, env), '404.html': notFoundHtml(env) };
test('no page says “Check my subjects” twice, and each has one main button', () => {
  const pages = [...model.paged.map(c => courseHtml(model, c, env)), ...model.pagedUniversities.map(u => universityHtml(model, u, env)), ...Object.keys(fieldProfiles).map(k => fieldHtml(k, fieldProfiles[k], fieldProfiles, model, 'd', env)), ...Object.values(lists)];
  for (const html of pages) {
    const name = /<title>(.*?)</.exec(html)?.[1];
    assert.ok((html.match(/>Check my subjects</g) ?? []).length <= 1, name);
    assert.ok((html.match(/alt-action--main/g) ?? []).length <= 1, name);
  }
});
test('the lists link to every page there is', () => {
  for (const c of model.paged) assert.ok(lists['courses/index.html'].includes(`courses/${c.id}.html"`), c.id);
  for (const u of model.pagedUniversities) assert.ok(lists['universities/index.html'].includes(`href="${u.slug}.html"`), u.name);
  for (const k of Object.keys(fieldProfiles)) assert.ok(lists['fields/index.html'].includes(`href="${k}.html"`), k);
});
test('a field guide opens with a short way in', () => {
  for (const [key, fp] of Object.entries(fieldProfiles)) {
    const n = fp.intro.split(/\s+/).length;
    assert.ok(n >= 15 && n <= 36, `${key}: ${n} words`);
    assert.ok(words(fieldHtml(key, fp, fieldProfiles, model, 'd', env)).includes(plain(fp.intro)), key);
  }
});
test('every public page on disk is in this design, with no older style, inline style or script', () => {
  const root = new URL('../', import.meta.url), files = ['404.html', ...INFO_PAGE_CONTENT.map(p => p.file), ...['courses', 'universities', 'fields'].flatMap(d => fs.readdirSync(new URL(d, root)).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`))];
  assert.ok(files.length > 400);
  for (const f of files) {
    const html = fs.readFileSync(new URL(f, root), 'utf8');
    assert.match(html, /pages\.css\?v=/, f);
    assert.doesNotMatch(html, /styles\.css|course-pages\.css|style="|class="[^"]*\b(fo|cp|nav)[-_]/, f);
    assert.equal((html.match(/<h1/g) ?? []).length, 1, f);
    for (const [, src] of html.matchAll(/<img [^>]*src="([^"]+)"/g)) assert.ok(fs.existsSync(new URL(src.replace(/^\//, ''), new URL(src.startsWith('/') ? '' : f, root))), `${f}: ${src}`);
  }
});
