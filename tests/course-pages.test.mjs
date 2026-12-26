// @ts-check
// The generated course / university pages (scripts/lib/course-pages.mjs).
import { test } from 'node:test';
import { courseHtml } from '../scripts/lib/public-pages.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { appPieces, INFO_PAGES } from '../scripts/lib/site-pages.mjs';
import { buildModel, buildAll, hasPage, universitySlug, courseDescription, courseTitle, shown } from '../scripts/lib/course-pages.mjs';

const require = createRequire(import.meta.url);
const { fieldProfiles } = require('../data/fieldProfiles.js');

const config = loadConfig();
const data = { courses: loadCourses(), cycle: loadCycle(config.currentCycle), config, fieldProfiles };
const env = { pieces: appPieces() };
const model = buildModel(data);
const pages = buildAll(model, env);

test('universitySlug is a safe file name', () => {
  assert.equal(universitySlug("King's College London"), 'kings-college-london');
  assert.equal(universitySlug('Université de Montréal'), 'universite-de-montreal');
});

test('a course gets a page only when a requirement has been checked', () => {
  assert.equal(hasPage({ a: { status: 'unverified' }, b: { status: 'unverified' } }), false);
  const checked = { sources: [{ url: 'https://example.ac.uk/x' }], lastVerified: '2026-10-19' };
  assert.equal(hasPage({ a: { status: 'unverified' }, b: { status: 'partial', ...checked } }), true);
  // A checked row without its source does not count: it is shown as not verified.
  assert.equal(hasPage({ a: { status: 'partial' } }), false);
  assert.equal(hasPage(null), false);
  for (const c of data.courses) {
    assert.equal(pages.courses.has(`${c.id}.html`), model.pageOf(c) === c, c.id);
    if (model.primary(c) === c) assert.equal(model.pageOf(c) === c, hasPage(data.cycle.courses[c.id]), c.id);
  }
});

test('the meta description quotes a grade only from a fully verified row', () => {
  const course = { id: 'x-test', name: 'Testing BSc', university: 'Test University', country: 'UK', category: Object.keys(fieldProfiles)[0] };
  const unverified = Object.fromEntries(config.categories.map(c => [c.id, { status: 'unverified' }]));
  /** @param {any} rows */
  const describe = rows => {
    const m = buildModel({ ...data, courses: [course], cycle: { cycle: '2027', label: '2027 entry', courses: { 'x-test': { ...unverified, ...rows } } } });
    return courseDescription(m, course);
  };
  const src = { sources: [{ url: 'https://example.ac.uk', label: 'Official source' }], lastVerified: '2026-10-19' };
  assert.match(describe({ aLevel: { status: 'verified', accepted: 'yes', typicalOffer: 'A*AA', ...src } }), /A-Level A\*AA/);
  assert.doesNotMatch(describe({ aLevel: { status: 'partial', accepted: 'yes', typicalOffer: 'A*AA', note: 'n', ...src } }), /A\*AA/);
  assert.match(describe({ ib: { status: 'verified', accepted: 'yes', overallScore: 39, ...src } }), /IB 39 points/);
  // What isn't fully verified is named, never quoted, and never called checked.
  const partly = describe({ aLevel: { status: 'partial', accepted: 'yes', typicalOffer: 'A*AA', subjects: { required: [{ name: 'Chemistry', code: 'Chemistry' }] }, note: 'n', ...src } });
  assert.match(partly, /A-Level requirements partly verified\. IB not checked yet\./);
  assert.doesNotMatch(partly, /Chemistry|Checked on official pages/);
});

test('titles keep the degree and the entry year, and descriptions never drop what a grade is', () => {
  for (const c of model.paged) {
    const title = courseTitle(model, c), text = courseDescription(model, c);
    assert.ok(title.startsWith(c.name) && title.includes('2027'), title);
    assert.ok(text.includes(c.university) && text.includes('2027 entry'), text);
    for (const [id, label] of [['aLevel', 'A-Level'], ['ib', 'IB']]) {
      const r = model.recordOf(c, id), status = shown(r), quoted = new RegExp(`${label} (?:A|B|C|\\d)`).test(text);
      if (status !== 'verified') assert.ok(!quoted, `${c.id}: ${text}`);
      if (quoted && /** @type {any} */ (r?.entry)?.boundary) assert.match(text, /indicative/, c.id);
      if (quoted && /published minimum/.test(String(r?.entry?.typicalOffer))) assert.match(text, /published minimum/, c.id);
      if (status === 'unverified' && c.country !== 'US' && !/what it asks for/.test(text)) assert.match(text, new RegExp(`${label}[^.]* not checked yet`), c.id);
    }
    assert.doesNotMatch(text, /guarantee|chance|likely|\.\.|undefined|null/i, c.id);
  }
});

test('unsourced free text is never rendered', () => {
  const course = { id: 'x-test', name: 'Testing BSc', university: 'Test University', country: 'UK', category: Object.keys(fieldProfiles)[0],
    notes: 'ZZ-COURSE-NOTE', universityContext: { notes: 'ZZ-UNI-NOTE' }, verification: { source: 'https://example.ac.uk/c', notes: 'ZZ-VERIFICATION-NOTE' } };
  const rec = Object.fromEntries(config.categories.map(c => [c.id, { status: 'unverified' }]));
  rec.satAct = /** @type {any} */ ({ status: 'verified', none: true, sources: [{ url: 'https://example.ac.uk', label: 'Official source' }], lastVerified: '2026-10-19' });
  const m = buildModel({ ...data, courses: [course], cycle: { cycle: '2027', label: '2027 entry', courses: { 'x-test': rec } } });
  assert.doesNotMatch(courseHtml(m, course, env), /ZZ-/);
});

test('titles and canonical URLs are unique, and every internal link resolves', () => {
  const titles = new Set(), files = new Set(['fields/index.html']);
  for (const [dir, map] of Object.entries(pages)) for (const f of map.keys()) files.add(`${dir}/${f}`);
  for (const f of Object.keys(fieldProfiles)) files.add(`fields/${f}.html`);
  for (const { file } of INFO_PAGES) files.add(file);
  for (const [dir, map] of Object.entries(pages)) {
    for (const [file, html] of map) {
      const title = /<title>(.*?)<\/title>/.exec(html)?.[1];
      assert.ok(title && !titles.has(title), `duplicate or missing title: ${dir}/${file}`);
      titles.add(title);
      const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
      assert.equal(canonical, `https://usealtiora.com/${dir}/${file === 'index.html' ? '' : file}`);
      for (const [, href] of html.matchAll(/<a [^>]*href="(\.\.?\/[^"#?]*)/g)) {
        const target = new URL(href, `https://x/${dir}/${file}`).pathname.slice(1);
        if (target === '' || target === 'app.html') continue;
        assert.ok(files.has(target.endsWith('/') ? `${target}index.html` : target), `${dir}/${file} links to missing ${href}`);
      }
    }
  }
});
