// @ts-check
// The typed requirement record model (requirement-records.js) and the
// validation that fails the build on an incomplete record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { loadConfig, loadCourses, loadCycle, ROOT } from '../scripts/lib/requirements-io.mjs';
import { validateCycle, sourceTypeProblems, validateConfig } from '../scripts/lib/validate-requirements.mjs';

const require = createRequire(import.meta.url);
/** @type {typeof import('../requirement-records.js')} */
const R = require('../requirement-records.js');

const config = loadConfig();
const cycle = loadCycle(config.currentCycle);
const courses = loadCourses();
const SRC = [{ url: 'https://www.example.ac.uk/course', label: 'Official course page' }];
const course = { id: 'x-test', university: 'Example University', name: 'History BA' };
/** @param {string} id */
const cat = id => /** @type {any} */ (config.categories.find(c => c.id === id));
/** @param {any} entry @param {string} [category] */
const rec = (entry, category = 'admissionsTests') => R.toRecord({ cycle: '2027', cycleLabel: '2027 entry', course, category: cat(category), entry });

test('every category has a requirement type the model knows', () => {
  for (const c of config.categories) assert.ok(R.REQUIREMENT_TYPES.includes(c.requirementType), c.id);
  const bad = { ...config, categories: [{ ...config.categories[0], requirementType: /** @type {any} */ ('guess') }] };
  assert.match(validateConfig(bad).map(p => p.message).join(), /requirementType must be one of/);
});

test('a record carries every field of the model', () => {
  const r = rec({ status: 'verified', items: ['LNAT — required'], codes: ['LNAT'], sources: SRC, lastVerified: '2026-10-19', note: 'Taken in the autumn.', sourceSnippet: 'Additional Requirement: LNAT' });
  assert.deepEqual(
    { ...r, entry: undefined },
    {
      id: '2027:x-test:admissionsTests', cycle: '2027', cycleLabel: '2027 entry', entryYear: 2027, courseId: 'x-test',
      institution: 'Example University', course: 'History BA', category: 'admissionsTests', categoryLabel: 'Admissions tests',
      requirementType: 'admissions-test', value: 'LNAT — required',
      sources: [{ url: SRC[0].url, label: SRC[0].label, type: 'official' }], sourceUrl: SRC[0].url, sourceType: 'official',
      verificationStatus: 'verified', lastChecked: '2026-10-19', conditions: 'Taken in the autumn.',
      quotes: ['Additional Requirement: LNAT'], recorded: null, entry: undefined,
    });
  assert.deepEqual(R.recordProblems(r), []);
});

test('statuses map to the model: partial is needs-review', () => {
  assert.equal(rec({ status: 'partial', items: ['x'], sources: SRC, lastVerified: '2026-10-19', note: 'n' }).verificationStatus, 'needs-review');
  assert.equal(rec({ status: 'notApplicable', sources: SRC, lastVerified: '2026-10-19', note: 'Graduate entry.' }, 'aLevel').verificationStatus, 'not-applicable');
  assert.equal(rec(null).verificationStatus, 'unverified');
});

test('an unverified record never has a value, even when a value was recorded without a source', () => {
  const r = rec({ status: 'unverified', recorded: 'UCAT required' });
  assert.equal(r.value, null);
  assert.equal(r.recorded, 'UCAT required');
  assert.equal(r.sourceUrl, null);
  assert.equal(r.lastChecked, null);
  assert.deepEqual(R.recordProblems(r), []);
  assert.match(R.recordProblems({ ...r, value: 'UCAT' }).join(), /unverified record carries a value/);
});

test('an incomplete checked record fails: no source URL, no date, no value', () => {
  assert.match(R.recordProblems(rec({ status: 'verified', items: ['x'], lastVerified: '2026-10-19' })).join(), /no source URL/);
  assert.match(R.recordProblems(rec({ status: 'verified', items: ['x'], sources: SRC })).join(), /no last-checked date/);
  assert.match(R.recordProblems(rec({ status: 'partial', sources: SRC, lastVerified: '2026-10-19', note: 'n' })).join(), /no value/);
  assert.match(R.recordProblems(rec({ status: 'verified', items: ['x'], sources: [{ url: 'not-a-url' }], lastVerified: '2026-10-19' })).join(), /no source URL/);
});

test('"verified" is never shown without a source URL and date, nor on secondary sources alone', () => {
  assert.equal(R.displayStatus(rec({ status: 'verified', items: ['x'], lastVerified: '2026-10-19' })), 'unverified');
  assert.equal(R.displayStatus(rec({ status: 'verified', items: ['x'], sources: SRC })), 'unverified');
  assert.equal(R.displayStatus(rec({ status: 'verified', items: ['x'], sources: SRC, lastVerified: '2026-10-19' })), 'verified');
  const secondary = rec({ status: 'verified', items: ['x'], sources: [{ ...SRC[0], type: 'secondary' }], lastVerified: '2026-10-19' });
  assert.equal(secondary.sourceType, 'secondary');
  assert.equal(R.displayStatus(secondary), 'needs-review');
  assert.match(R.recordProblems(secondary).join(), /no official source/);
});

test('every record in the current cycle is complete', () => {
  let n = 0;
  for (const c of courses) {
    for (const r of R.recordsFor({ config, cycle, course: c })) {
      n++;
      assert.deepEqual(R.recordProblems(r), [], r.id);
      if (r.verificationStatus !== 'unverified') {
        assert.ok(r.sourceUrl && r.lastChecked, r.id);
        assert.equal(R.displayStatus(r), r.verificationStatus, `${r.id} is shown as it is stored`);
      }
    }
  }
  assert.equal(n, courses.length * config.categories.length);
});

test('the build fails on an incomplete record', () => {
  const real = courses.find(c => c.id === 'uk-law-glasgow');
  const broken = structuredClone(cycle);
  delete broken.courses['uk-law-glasgow'].admissionsTests.lastVerified;
  const msgs = validateCycle(broken, { config, courses, today: '2026-12-18' }).filter(p => p.level === 'error').map(p => `${p.where}: ${p.message}`);
  assert.ok(real);
  assert.ok(msgs.some(m => /uk-law-glasgow › admissionsTests: record 2027:uk-law-glasgow:admissionsTests: checked record has no last-checked date/.test(m)), msgs.join('\n'));
});

test('every source host is registered as official, and a new host fails until it is', () => {
  const hosts = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/requirements/source-hosts.json'), 'utf8')).official);
  for (const [cid, r] of Object.entries(cycle.courses)) for (const [cat, e] of Object.entries(r)) assert.deepEqual(sourceTypeProblems(e, hosts), [], `${cid} › ${cat}`);
  const e = { status: 'verified', sources: [{ url: 'https://www.some-league-table.example/course' }] };
  assert.match(sourceTypeProblems(e, hosts).join(), /not in data\/requirements\/source-hosts\.json/);
  const secondaryOnly = { status: 'verified', sources: [{ url: 'https://www.some-league-table.example/course', type: 'secondary' }] };
  assert.match(sourceTypeProblems(secondaryOnly, hosts).join(), /needs at least one official source/);
  assert.deepEqual(sourceTypeProblems({ ...secondaryOnly, status: 'partial' }, hosts), []);
});

test('courseStatus and lastCheckedOf read only the records', () => {
  const v = rec({ status: 'verified', items: ['x'], sources: SRC, lastVerified: '2026-10-01' });
  const p = rec({ status: 'partial', items: ['x'], sources: SRC, lastVerified: '2026-11-02', note: 'n' });
  const u = rec(null);
  assert.equal(R.courseStatus([v]), 'verified');
  assert.equal(R.courseStatus([v, p]), 'needs-review');
  assert.equal(R.courseStatus([u]), 'unverified');
  assert.equal(R.lastCheckedOf([v, p, u]), '2026-11-02');
  assert.equal(R.lastCheckedOf([u]), null);
});
