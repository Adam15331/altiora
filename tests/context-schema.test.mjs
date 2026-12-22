// @ts-check
// The two open formats (context-schema.js): the published files and docs are current, the schemas are
// valid JSON Schema, the site's own validator agrees with Ajv, and their lists match the site's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT } from '../scripts/lib/requirements-io.mjs';
import { buildSchemaFiles } from '../scripts/build-schemas.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const Schemas = require('../context-schema.js');
/** @type {any} */ const Ajv2020 = require('ajv/dist/2020');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
ajv.addKeyword({ keyword: 'x-sensitive', schemaType: 'boolean' });
ajv.addKeyword({ keyword: 'x-section', schemaType: 'string' });
ajv.addFormat('date', { type: 'string', validate: (/** @type {string} */ s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s });
ajv.addFormat('date-time', { type: 'string', validate: (/** @type {string} */ s) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(s) && !Number.isNaN(Date.parse(s)) });
const ajvProposal = ajv.compile(Schemas.PROPOSAL);
const ajvContext = ajv.compile(Schemas.CONTEXT);

const proposal = (/** @type {any[]} */ changes, /** @type {any} */ extra = {}) => ({
  format: 'altiora-proposal', version: '1.0', createdAt: '2026-12-22T09:00:00Z', source: { name: 'Study helper' }, changes, ...extra });

test('the published schema files and the docs tables are current', () => {
  for (const [file, text] of Object.entries(buildSchemaFiles())) assert.equal(read(file), text, `${file} is stale: run npm run build-schemas`);
});

test('a published version never changes: context 1.0 is still served as it was', () => {
  const old = read('schemas/altiora-context-1.0.json');
  assert.equal(crypto.createHash('sha256').update(old).digest('hex'), '8d00e4fa6546bf847d3854bdcb933d98abab3d2d5468ceee7e6740669757d779');
});

test('both schemas are valid, versioned, and say what is required and sensitive', () => {
  for (const s of [Schemas.CONTEXT, Schemas.PROPOSAL]) {
    assert.equal(s.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.match(s.$id, /^https:\/\/usealtiora\.com\/schemas\/altiora-(context-1\.1|proposal-1\.0)\.json$/);
    assert.equal(s.properties.version.const, s === Schemas.PROPOSAL ? Schemas.PROPOSAL_VERSION : Schemas.VERSION);
    assert.equal(s.additionalProperties, false);
  }
  const p = Schemas.CONTEXT.properties;
  assert.ok(Object.values(p.profile.properties).every((/** @type {any} */ f) => f['x-sensitive'] === true), 'every profile field is marked sensitive');
  for (const k of ['targets', 'gapAnalysis', 'journey', 'progress', 'priorities', 'plan', 'deadlines']) assert.equal(p[k]['x-sensitive'], true, k);
  assert.notEqual(p.requirements['x-sensitive'], true, 'requirements are public facts');
  for (const k of ['profile', 'targets', 'requirements', 'gapAnalysis', 'journey', 'progress', 'priorities', 'plan', 'deadlines']) assert.ok(!Schemas.CONTEXT.required.includes(k), `${k} is optional`);
  assert.doesNotMatch(JSON.stringify([Schemas.CONTEXT, Schemas.PROPOSAL]), /openai|chatgpt|claude|gemini|copilot|anthropic/i);
});

test('the controlled lists match state.js, and every grade on every scale is a grade here', () => {
  /** @type {any} */ const ctx = { window: { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${read('state.js')}\nthis.S = AltioraState;`, ctx);
  const S = ctx.S;
  assert.deepEqual(Schemas.SYSTEMS, [...S.KNOWN_SYSTEMS]);
  assert.deepEqual(Schemas.TESTS, [...S.TESTS].map((/** @type {any} */ t) => t.id));
  assert.deepEqual(Schemas.TEST_STATUSES, [...S.TEST_STATUSES].map((/** @type {any} */ t) => t.id));
  assert.deepEqual(Schemas.TAGS, [...S.TARGET_TAGS].map((/** @type {any} */ t) => t.id));
  assert.equal(Schemas.TEXT_MAX, S.PLAN_TEXT_MAX);
  assert.equal(Schemas.TITLE_MAX, S.DEADLINE_TITLE_MAX);
  const re = new RegExp(Schemas.GRADE, 'u');
  for (const scale of Object.values(S.GRADE_SCALES)) for (const g of /** @type {string[]} */ (scale)) assert.match(g, re);
  for (let n = S.IB_TOTAL_MIN; n <= S.IB_TOTAL_MAX; n++) assert.match(String(n), re);
  for (const bad of ['23', '46', '8', 'F', 'a', 'A**', '6*', '']) assert.doesNotMatch(bad, re);
});

test('the site’s validator and Ajv agree on good and bad proposals', () => {
  const set = { id: '1', field: 'profile.currentGrades', action: 'set', subject: 'Physics', to: 'A' };
  const step = { id: '2', field: 'plan', action: 'add', value: { text: 'Do a paper.', dueDate: '2027-01-15' } };
  /** @type {Array<[string, any, boolean]>} */ const cases = [
    ['one of each field', proposal([set, step,
      { id: '3', field: 'profile.predictedGrades', action: 'set', to: '38' },
      { id: '4', field: 'profile.testPlans', action: 'add', value: { test: 'UCAT', status: 'planned', targetDate: '2027-08-01' } },
      { id: '5', field: 'profile.testPlans', action: 'update', itemId: 't', value: { status: 'taken' } },
      { id: '6', field: 'profile.testPlans', action: 'remove', itemId: 'u' },
      { id: '7', field: 'deadlines', action: 'add', value: { title: 'Reference', date: '2027-01-10', courseId: 'uk-cs-oxford' } },
      { id: '8', field: 'deadlines', action: 'update', itemId: 'd', value: { done: true } },
      { id: '9', field: 'deadlines', action: 'remove', itemId: 'e' },
      { id: '10', field: 'plan', action: 'update', itemId: 'p', value: { text: 'x' } },
      { id: '11', field: 'plan', action: 'remove', itemId: 'q' }]), true],
    ['with $schema and a note', proposal([set], { $schema: Schemas.PROPOSAL_URL, source: { name: 'x', note: 'y' } }), true],
    ['no changes', proposal([]), false],
    ['51 changes', proposal(Array.from({ length: 51 }, (_, i) => ({ ...set, id: String(i) }))), false],
    ['no source', { ...proposal([set]), source: undefined }, false],
    ['unknown top field', proposal([set], { requirements: [] }), false],
    ['unknown field in a change', proposal([{ ...set, sourceUrl: 'https://x' }]), false],
    ['a requirement', proposal([{ ...set, field: 'requirements' }]), false],
    ['wrong action', proposal([{ ...set, action: 'remove' }]), false],
    ['no grade', proposal([{ id: '1', field: 'profile.currentGrades', action: 'set', subject: 'Physics' }]), false],
    ['not a grade', proposal([{ ...set, to: 'A++' }]), false],
    ['a number for a grade', proposal([{ ...set, to: 7 }]), false],
    ['a date that does not exist', proposal([{ ...step, value: { text: 'x', dueDate: '2027-02-30' } }]), false],
    ['empty update', proposal([{ id: '1', field: 'plan', action: 'update', itemId: 'p', value: {} }]), false],
    ['too long', proposal([{ ...step, value: { text: 'x'.repeat(401), dueDate: '2027-01-15' } }]), false],
    ['400 characters outside the basic plane', proposal([{ ...step, value: { text: '😀'.repeat(400), dueDate: '2027-01-15' } }]), true],
    ['a list for a change', proposal([[]]), false],
    ['null change', proposal([null]), false],
    ['changes as an object', proposal(/** @type {any} */ ({})), false],
    ['another version', proposal([set], { version: '2.0' }), false],
    ['bad time', proposal([set], { createdAt: 'yesterday' }), false],
    ['a __proto__ key', JSON.parse(JSON.stringify(proposal([set])).replace('"format"', '"__proto__":{"a":1},"format"')), false],
    ['a list', [], false], ['null', null, false], ['text', 'x', false],
  ];
  for (const [name, data, ok] of cases) {
    const value = data === null ? null : JSON.parse(JSON.stringify(data));
    const target = name === 'a __proto__ key' ? data : value;
    assert.equal(ajvProposal(target), ok, `Ajv: ${name}`);
    assert.equal(Schemas.validate(Schemas.PROPOSAL, target).length === 0, ok, `site: ${name}`);
  }
  assert.equal(ajvContext({}), false);
  assert.ok(Schemas.validate(Schemas.CONTEXT, {}).length >= 1);
});

test('the validator throws on a keyword it does not support, and the page needs no eval', () => {
  assert.throws(() => Schemas.validate({ type: 'string', contentEncoding: 'base64' }, 'x'), /unsupported keyword/);
  for (const f of ['context-schema.js', 'shared-context.js', 'proposals.js', 'feature-flags.js']) assert.doesNotMatch(read(f), /\beval\(|new Function|\bfetch\(|XMLHttpRequest|localStorage/, f);
});

test('the example in the docs is a valid proposal', () => {
  const json = /** @type {RegExpExecArray} */ (/```json\n([\s\S]*?)```/.exec(read('docs/context-schema.md')))[1];
  assert.deepEqual(Schemas.validate(Schemas.PROPOSAL, JSON.parse(json)), []);
});

test('account sync is off, cannot be turned on from the page, and Stage 3 is written down', () => {
  /** @type {any} */ const Flags = require('../feature-flags.js');
  assert.deepEqual({ ...Flags.FLAGS }, { accountSync: false });
  assert.equal(Flags.isEnabled('accountSync'), false);
  for (const x of ['nope', 'constructor', '__proto__', 'toString']) assert.equal(Flags.isEnabled(x), false, x);
  assert.ok(Object.isFrozen(Flags) && Object.isFrozen(Flags.FLAGS));
  assert.doesNotMatch(read('feature-flags.js'), /location\.|URLSearchParams|sessionStorage/);
  const doc = read('docs/stage-3-sync.md');
  for (const h of ['What would sync, and what stays local', 'Encryption', 'Consent']) assert.ok(doc.includes(`## ${h}`), h);
});
