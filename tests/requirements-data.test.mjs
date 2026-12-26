// @ts-check
// Tests over the REAL data: the current cycle is complete and traceable,
// A-Level and IB are covered as qualification categories (Phase 2), the
// site loads the right files, and the annual carry-forward produces a
// valid draft.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadConfig, loadCourses, loadCycle, cyclePath, reviewFlagsPath, extractReviewFlags, sourceSnippetsPath, extractSourceSnippets, SHIPPED_SNIPPET_CATEGORY, serializeCycle } from '../scripts/lib/requirements-io.mjs';
import { validateCycle, validateConfig } from '../scripts/lib/validate-requirements.mjs';
import { carryForward, cycleInfo } from '../scripts/lib/cycles.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const view = require('../requirements-view.js');
const config = loadConfig();
const courses = loadCourses();
const cycle = loadCycle(config.currentCycle);
const TODAY = new Date().toISOString().slice(0, 10);

test('the config is valid and names the current cycle', () => {
  assert.deepEqual(validateConfig(config), []);
  assert.ok(config.cycles[config.currentCycle].label.includes(config.currentCycle));
});

test('the current cycle validates with no errors', () => {
  const errors = validateCycle(cycle, { config, courses, today: TODAY }).filter(p => p.level === 'error');
  assert.deepEqual(errors, []);
});

test('owner-only reviewFlags ship in the sidecar, not the downloaded cycle file', () => {
  const shipped = fs.readFileSync(cyclePath(config.currentCycle), 'utf8');
  assert.doesNotMatch(shipped, /"reviewFlag":/, 'reviewFlag leaked into the browser payload');
  assert.ok(fs.existsSync(reviewFlagsPath(config.currentCycle)), 'review-flags sidecar exists');
  // …but the Node tooling still sees them, merged back in by loadCycle.
  const flags = extractReviewFlags(cycle);
  assert.ok(Object.values(flags).reduce((n, cats) => n + Object.keys(cats).length, 0) > 0);
  // And no writer can re-ship them: serialising strips them.
  const serialised = serializeCycle(cycle, config.categories.map(c => c.id), 'header');
  assert.doesNotMatch(serialised, /"reviewFlag":/);
});

test('audit-only sourceSnippets ship in the sidecar, except the category the browser reads', () => {
  const shipped = fs.readFileSync(cyclePath(config.currentCycle), 'utf8');
  // Only subjectPrerequisites quotes remain shipped: coversQualification()
  // reads that quote in the browser. Every other category's quote is
  // audit-only and must not leak back into the downloaded file.
  const shippedCount = (shipped.match(/"sourceSnippet":/g) ?? []).length;
  const kept = Object.values(cycle.courses).filter(rec => rec[SHIPPED_SNIPPET_CATEGORY]?.sourceSnippet).length;
  assert.equal(shippedCount, kept, 'only the shipped category keeps its quotes in the browser payload');
  assert.ok(fs.existsSync(sourceSnippetsPath(config.currentCycle)), 'source-snippets sidecar exists');
  // …but the Node tooling still sees every quote, merged back in by loadCycle.
  const snippets = extractSourceSnippets(cycle);
  assert.ok(Object.values(snippets).reduce((n, cats) => n + Object.keys(cats).length, 0) > 0);
  for (const [id, cats] of Object.entries(snippets)) {
    for (const cat of Object.keys(cats)) assert.ok(cycle.courses[id][cat].sourceSnippet, `${id} › ${cat}`);
  }
  // And no writer can re-ship them: serialising strips all but the kept category.
  const serialised = serializeCycle(cycle, config.categories.map(c => c.id), 'header');
  assert.equal((serialised.match(/"sourceSnippet":/g) ?? []).length, kept);
});

test('every course has every category', () => {
  for (const c of courses) {
    for (const cat of config.categories) assert.ok(cycle.courses[c.id]?.[cat.id], `${c.id} › ${cat.id}`);
  }
});

test('every verified or partial requirement has a source and a last-verified date', () => {
  for (const [id, rec] of Object.entries(cycle.courses)) {
    for (const [cat, e] of Object.entries(rec)) {
      if (e.status === 'unverified') continue;   // includes A-Level / IB rows with no data
      assert.ok(e.sources?.length && /^https?:\/\//.test(e.sources[0].url), `${id} › ${cat}: source`);
      assert.match(e.lastVerified ?? '', /^\d{4}-\d{2}-\d{2}$/, `${id} › ${cat}: date`);
    }
  }
});

test('Phase 2 scope: A-Level and IB are qualification categories shown in the one panel', () => {
  const ids = config.categories.map(c => c.id);
  for (const id of ['aLevel', 'ib']) {
    assert.ok(ids.includes(id), `config has ${id}`);
    assert.equal(config.categories.find(c => c.id === id)?.kind, 'qualification');
  }
  const html = view.panelHtml({ record: cycle.courses['uk-medicine-oxford'], categories: config.categories, cycleLabel: 'x' });
  const labels = [...html.matchAll(/<dt class="reqs__label">([^<]*)<\/dt>/g)].map(m => m[1]);
  assert.deepEqual(labels, config.categories.map(c => c.label));
  assert.equal((html.match(/<details class="reqs">/g) ?? []).length, 1, 'one panel, not a second one');
});

test('the site loads config, the current cycle and the renderer before main.js', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
  const at = (/** @type {string} */ s) => { const i = app.indexOf(s); assert.ok(i >= 0, `app.html loads ${s}`); return i; };
  const cfg = at('src="data/requirements/config.js');
  const data = at(`src="data/requirements/${config.currentCycle}.js`);
  const viewAt = at('src="requirements-view.js');
  const main = at('src="main.js');
  assert.ok(cfg < data && data < main && viewAt < main);
});

test('starting a new cycle resets everything to unverified and still validates', () => {
  const next = String(Number(config.currentCycle) + 1);
  const draft = carryForward(cycle, next);
  assert.equal(draft.cycle, next);
  assert.equal(draft.carriedFrom, config.currentCycle);
  const statuses = new Set(Object.values(draft.courses).flatMap(r => Object.values(r).map(e => e.status)));
  assert.deepEqual([...statuses], ['unverified']);
  // A previously verified value is kept for the reviewer, labelled with its old cycle.
  const someVerifiedId = Object.keys(cycle.courses).find(id => cycle.courses[id].admissionsTests.status === 'verified');
  assert.match(draft.courses[/** @type {string} */ (someVerifiedId)].admissionsTests.recorded ?? '', new RegExp(`${config.cycles[config.currentCycle].label}, verified`));
  // Valid as an additional (non-current) cycle.
  const cfg2 = { ...config, cycles: { ...config.cycles, [next]: cycleInfo(next) } };
  assert.deepEqual(validateCycle(draft, { config: cfg2, courses, today: TODAY }).filter(p => p.level === 'error'), []);
});

test('nothing reads the retired course-level verification.status', () => {
  // Course cards and the coverage copy read the cycle file's row statuses
  // (requirements-view.js courseVerificationStatus). The two one-off 2027
  // migration scripts, which refuse to run over the existing cycle file
  // without --force, are the only historical readers.
  const historical = ['scripts/migrate-requirements-2027.mjs', 'scripts/migrate-requirements-2027-qualifications.mjs'];
  /** @param {string} dir @returns {string[]} */
  const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(d => {
    const rel = path.join(dir, d.name);
    if (d.isDirectory()) return ['node_modules', 'tests'].includes(d.name) || d.name.startsWith('.') ? [] : walk(rel);
    return /\.m?js$/.test(d.name) ? [rel] : [];
  });
  for (const file of walk('.').filter(f => !historical.includes(f))) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, file), 'utf8'), /verification\??\.status/, file);
  }
});
