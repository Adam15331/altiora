// @ts-check
// The open format (context-schema.js): the published files and docs are current, the schema is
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
const ajvContext = ajv.compile(Schemas.CONTEXT);

test('the published schema files and the docs tables are current', () => {
  for (const [file, text] of Object.entries(buildSchemaFiles())) assert.equal(read(file), text, `${file} is stale: run npm run build-schemas`);
});

test('a published version never changes: the earlier files are still served as they were', () => {
  for (const [f, sha] of [['context-1.0', '8d00e4fa6546bf847d3854bdcb933d98abab3d2d5468ceee7e6740669757d779'], ['context-1.1', 'aba8a3bc91d4872fc9e031635e474fdb385566be76bc4666bb55c257e2bd8f27'], ['proposal-1.0', 'da4df3f154c61c545b377893ddb719ae79388a7595bfc04d8c433c90e2406de9']])
    assert.equal(crypto.createHash('sha256').update(read(`schemas/altiora-${f}.json`)).digest('hex'), sha, f);
});

test('the schema is valid, versioned, and says what is required and sensitive', () => {
  for (const s of [Schemas.CONTEXT]) {
    assert.equal(s.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.match(s.$id, /^https:\/\/usealtiora\.com\/schemas\/altiora-context-2\.0\.json$/);
    assert.equal(s.properties.version.const, Schemas.VERSION);
    assert.equal(s.additionalProperties, false);
  }
  const p = Schemas.CONTEXT.properties;
  assert.ok(Object.values(p.profile.properties).every((/** @type {any} */ f) => f['x-sensitive'] === true), 'every profile field is marked sensitive');
  for (const k of ['targets', 'gapAnalysis', 'journey', 'progress', 'priorities', 'plan', 'deadlines']) assert.equal(p[k]['x-sensitive'], true, k);
  assert.notEqual(p.requirements['x-sensitive'], true, 'requirements are public facts');
  for (const k of ['profile', 'targets', 'requirements', 'gapAnalysis', 'journey', 'progress', 'priorities', 'plan', 'deadlines']) assert.ok(!Schemas.CONTEXT.required.includes(k), `${k} is optional`);
  assert.doesNotMatch(JSON.stringify(Schemas.CONTEXT), /openai|chatgpt|claude|gemini|copilot|anthropic/i);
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

test('the site’s validator and Ajv agree on good and bad copies', () => {
  const good = { format: 'altiora-context', version: Schemas.VERSION, createdAt: '2026-12-22T09:00:00Z', included: ['basics'], about: 'x', profile: { subjects: ['Physics'] } };
  /** @type {Array<[string, any, boolean]>} */ const cases = [
    ['a small copy', good, true], ['with $schema', { ...good, $schema: Schemas.CONTEXT_URL }, true],
    ['another version', { ...good, version: '1.1' }, false], ['no list of parts', { ...good, included: undefined }, false],
    ['an unknown field', { ...good, statement: 'x' }, false], ['the old pointer for suggestions', { ...good, proposals: {} }, false],
    ['bad time', { ...good, createdAt: 'yesterday' }, false], ['a list', [], false], ['null', null, false], ['text', 'x', false], ['nothing', {}, false],
  ];
  for (const [name, data, ok] of cases) {
    const value = data === null ? null : JSON.parse(JSON.stringify(data));
    assert.equal(ajvContext(value), ok, `Ajv: ${name}`);
    assert.equal(Schemas.validate(Schemas.CONTEXT, value).length === 0, ok, `site: ${name}`);
  }
});

test('the validator throws on a keyword it does not support, and the page needs no eval', () => {
  assert.throws(() => Schemas.validate({ type: 'string', contentEncoding: 'base64' }, 'x'), /unsupported keyword/);
  for (const f of ['context-schema.js', 'shared-context.js', 'feature-flags.js']) assert.doesNotMatch(read(f), /\beval\(|new Function|\bfetch\(|XMLHttpRequest|localStorage/, f);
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
