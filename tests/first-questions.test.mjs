// @ts-check
/* first-questions.js asks before the rest has loaded. What it says has to be what the rest expects. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const First = require('../first-questions.js'), Counsel = require('../counsel.js');
const read = (/** @type {string} */ f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the early reasons are the ones the advice knows, in the same order', () => {
  assert.deepEqual(First.REASONS, Counsel.REASONS.filter((/** @type {any} */ r) => !r.past).map((/** @type {any} */ r) => ({ id: r.id, label: r.label })));
  for (const r of First.REASONS) assert.match(First.reasonCards(r.id), new RegExp(`data-id="${r.id}" aria-pressed="true"><svg[^>]*><`), `${r.id} has a drawing`);
});
test('every qualification on the page has its four years, and "Not sure yet" has its own', () => {
  const systems = [...read('app.html').matchAll(/data-system="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(systems, [...Object.keys(First.YEAR_OPTIONS), '']);
  for (const s of systems) assert.deepEqual(First.yearOptions(s).map((/** @type {any} */ y) => y.years), [3, 2, 1, 0], s);
  assert.equal((First.yearCards('IB', 'IB DP Year 2').match(/aria-pressed="true"/g) ?? []).length, 1);
});
test('it looks for the same saved plan as state.js', () => assert.ok(read('state.js').includes(`const STORAGE_KEY = '${First.KEY}';`)));
