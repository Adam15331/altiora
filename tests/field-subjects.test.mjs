// @ts-check
// "Which subjects do you need?" on four field guides: every number is recounted here from the raw records, and nothing
// uncertain is allowed to read as a requirement or as "no requirement".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle } from '../scripts/lib/requirements-io.mjs';
import { buildModel } from '../scripts/lib/course-pages.mjs';
import { ENOUGH, GUIDES, rowFor, subjectsFor, tally } from '../scripts/lib/field-subjects.mjs';
import { subjectAnswer } from '../scripts/lib/public-pages.mjs';
import { pageDates, pageFacts } from '../scripts/lib/sitemap.mjs';
const require = createRequire(import.meta.url);
const { fieldProfiles } = require('../data/fieldProfiles.js');
const cycle = loadCycle('2027'), courses = /** @type {any[]} */ (loadCourses());
const model = buildModel({ courses, cycle, config: loadConfig(), fieldProfiles });
const QUALS = /** @type {const} */ (['aLevel', 'ib']);
const row = (/** @type {string} */ id, /** @type {'aLevel' | 'ib'} */ q) => rowFor(model, courses.find(c => c.id === id), q);
const page = (/** @type {string} */ k) => readFileSync(new URL(`../fields/${k}.html`, import.meta.url), 'utf8');

test('the four guides answer the question, and the other fields are untouched', () => {
  assert.deepEqual(Object.keys(GUIDES).sort(), ['architecture', 'engineering', 'law', 'medicine']);
  for (const k of Object.keys(fieldProfiles)) assert.equal(page(k).includes('id="subjects"'), k in GUIDES, k);
});

test('required counts match a separate count of the raw records', () => {
  for (const k of Object.keys(GUIDES)) for (const q of QUALS) {
    const rows = subjectsFor(model, k, q).main;
    for (const s of tally(rows).subjects) {
      const by = rows.filter(r => {
        const e = /** @type {any} */ (cycle.courses)[r.course.id]?.[q], fam = (/** @type {string} */ c) => (q === 'ib' ? c.replace(/^Mathematics_.*/, 'Mathematics') : c);
        const codes = [...(e?.subjects?.required ?? []), ...(q === 'ib' ? e?.subjects?.higherLevel ?? [] : [])].map(x => fam(x.code)), code = r.required.includes(s.name);
        // Every subject counted as required is in the record's own required list, or is a rule with a single answer.
        const single = (e?.rules ?? []).some((/** @type {any} */ x) => !x.when && !x.unconfirmed && !x.named && !x.also && x.take >= new Set(x.of.map((/** @type {string} */ c) => (q === 'ib' ? c.replace(/^(English|Mathematics)_.*/, '$1') : c))).size);
        if (code) assert.ok(codes.length || single, `${r.course.id} ${q} ${s.name}`);
        return code;
      });
      assert.equal(s.required, by.length, `${k} ${q} ${s.name}`);
    }
  }
});

test('a choice, a condition, a preference and an unconfirmed rule are never counted as required', () => {
  for (const k of Object.keys(GUIDES)) for (const q of QUALS) for (const r of [...subjectsFor(model, k, q).main, ...subjectsFor(model, k, q).related]) {
    for (const n of r.required) assert.ok(![...r.choice, ...r.preferred].includes(n), `${r.course.id} ${q} ${n}`);
    if (r.state === 'unchecked') assert.deepEqual([r.required, r.choice, r.preferred, r.line], [[], [], [], ''], r.course.id);
    assert.doesNotMatch(r.line, /listed (HL )?subjects|more subject rules/, `${r.course.id}: the guide names every accepted subject`);
  }
  assert.deepEqual(row('uk-engineering-cambridge', 'aLevel').required, ['Mathematics', 'Physics']);
  assert.deepEqual(row('uk-engineering-cambridge', 'aLevel').conditional, ['Further Mathematics']);
  assert.deepEqual(row('uk-engineering-cambridge', 'aLevel').preferred, []);
  assert.deepEqual(row('hk-medicine-hku', 'aLevel').required, []);
  assert.deepEqual(row('hk-medicine-hku', 'aLevel').choice.sort(), ['Biology', 'Chemistry']);
  assert.deepEqual(row('uk-law-edinburgh', 'aLevel').required, [], 'two GCSEs are another way to meet the English rule');
  assert.deepEqual(row('uk-law-glasgow', 'aLevel').required, []);
  assert.equal(row('uk-law-glasgow', 'aLevel').state, 'own');
  assert.equal(row('uk-law-nottingham', 'ib').state, 'unconfirmed');
});

test('A-level and IB rules are kept apart', () => {
  assert.deepEqual(row('uk-medicine-glasgow', 'aLevel').required, ['Chemistry']);
  assert.deepEqual(row('uk-medicine-glasgow', 'ib').required.sort(), ['Biology', 'Chemistry']);
  assert.deepEqual(row('uk-engineering-glasgow', 'aLevel').choice.sort(), ['Design and Technology', 'Physics']);
  assert.ok(row('uk-engineering-glasgow', 'ib').required.includes('Physics'));
});

test('no rule on record is never written as "no required subject"', () => {
  for (const k of Object.keys(GUIDES)) for (const q of QUALS) for (const r of subjectsFor(model, k, q).main) {
    if (r.state !== 'none') continue;
    const p = /** @type {any} */ (cycle.courses)[r.course.id].subjectPrerequisites;
    assert.ok(p.none || (p.items ?? []).some((/** @type {string} */ i) => /^No\b/.test(i)), `${r.course.id} ${q}`);
  }
  assert.match(row('uk-architecture-edinburgh', 'aLevel').line, /artistic ability is normally required/, 'what qualifies the answer is said with it');
  assert.equal(row('us-engineering-mit', 'aLevel').state, 'silent');
  assert.match(subjectAnswer(subjectsFor(model, 'engineering', 'aLevel').main.filter(r => r.course.country === 'US'), 'US engineering', 'A-level'), /doesn’t mean there is none/);
});

test('the page says how many courses it covers, and draws no pattern from a few', () => {
  for (const k of Object.keys(GUIDES)) {
    const { main } = subjectsFor(model, k, 'aLevel'), uk = main.filter(r => r.course.country === 'UK'), html = page(k);
    assert.ok(html.includes(`From the ${main.length} ${GUIDES[k].noun} courses on Altiora`), k);
    assert.ok(html.includes('Other universities may ask for something else.'), k);
    if (uk.length < ENOUGH) assert.match(html, /too few to show a pattern/);
    else assert.match(html, new RegExp(`(?:all|of the) ${uk.length} UK`));
    assert.ok(html.includes(subjectAnswer(uk, `UK ${GUIDES[k].noun}`, 'A-level').replace(/'/g, '&#39;')) || uk.length < ENOUGH, `${k}: the built page is current`);
  }
});

test('an exception or a second route in the record is on the page, beside the rule it changes', () => {
  assert.equal(row('uk-medicine-glasgow', 'aLevel').besides, 'With International A-levels: Chemistry and Biology plus one of Physics or Mathematics');
  assert.equal(row('uk-medicine-glasgow', 'ib').besides, '');
  assert.match(row('uk-engineering-manchester', 'aLevel').besides, /^Exception: without Physics/);
  assert.equal(row('uk-engineering-manchester', 'ib').besides, '', 'Further Mathematics is an A-level');
  for (const q of QUALS) assert.match(row('uk-engineering-warwick', q).besides, /^Exception: .*studying only one of them may be considered$/);
  for (const k of Object.keys(GUIDES)) for (const q of QUALS) for (const r of subjectsFor(model, k, q).main) if (r.besides) assert.ok(page(k).includes(r.besides), r.course.id);
});

test('IB English is not called English Literature, and each guide leads to Check my subjects', () => {
  assert.deepEqual(row('hk-law-cuhk', 'ib').required, ['English']);
  for (const k of Object.keys(GUIDES)) {
    const to = `href="../app.html?guide=${k}"`, [top, rest] = page(k).split('id="subjects"');
    assert.ok(top.includes(`${to}>Check my subjects</a>`), k);
    assert.ok(rest.split('id="whatHead"')[0].includes(`${to}>See which ${GUIDES[k].noun} courses your subjects fit</a>`), k);
  }
});

test('a guide keeps its own title and breadcrumbs, and its sitemap date follows what it says about subjects', () => {
  const facts = pageFacts(), dates = pageDates();
  for (const k of Object.keys(GUIDES)) {
    assert.match(page(k), /<title>What A-level and IB subjects do you need for /, k);
    assert.match(page(k), /application\/ld\+json/, k);
    assert.equal(dates[`fields/${k}.html`].facts, facts[`fields/${k}.html`], k);
  }
});
