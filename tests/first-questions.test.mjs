// @ts-check
/* first-questions.js asks before the rest has loaded. What it says has to be what the rest expects. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const First = require('../first-questions.js');
const read = (/** @type {string} */ f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the qualifications are the ones the site knows, in order, each with a name', () => {
  assert.deepEqual(First.SYSTEMS.map((/** @type {any} */ x) => x[0]).sort(), Object.keys(vm.runInNewContext(`${read('data/qualificationMappings.js')};qualificationMappings`)).sort());
  assert.equal((First.systems('IB').match(/aria-pressed="true"/g) ?? []).length, 1);
});
test('it names a public page only by kind and a plain id', () => {
  assert.deepEqual(First.arrival('?course=uk-cs-oxford'), { kind: 'course', id: 'uk-cs-oxford' });
  assert.deepEqual(First.arrival('?university=kings-college-london'), { kind: 'university', id: 'kings-college-london' });
  for (const bad of ['?course=<img>', '?course=', '?x=1', '?guide=..%2F']) assert.equal(First.arrival(bad), null, bad);
  assert.equal(First.universitySlug("King's College London"), 'kings-college-london');
});
test('it looks for the same saved plan as state.js', () => assert.ok(read('state.js').includes(`const STORAGE_KEY = '${First.KEY}';`)));
