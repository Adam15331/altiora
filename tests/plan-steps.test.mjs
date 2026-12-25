// @ts-check
/* plan-steps.js: every kind of step is active, a control somewhere else, or retired, and retired ones never come back. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { site, plain } from './helpers/site.mjs';

const step = (/** @type {number} */ i, /** @type {string} */ type) => ({ id: `s${i}`, key: `k${i}`, type, text: `Step ${i}`, addedOn: '2026-11-01', dueDate: '2026-12-28', status: 'open', done: false, area: 'academics', targetIds: [], params: {}, data: {}, origin: 'altiora' });
const saved = { schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics'] }, planItems: [step(1, 'meeting'), step(2, 'activity'), step(3, 'own')] };

test('it covers every kind of step state.js can hold', () => {
  const { Steps, S } = site(), kinds = [...S.PLAN_TYPES ?? []];
  const list = kinds.length ? kinds.map((/** @type {any} */ t) => t.id ?? t) : [.../PLAN_TYPES = \[([\s\S]*?)\]/.exec(fs.readFileSync(new URL('../state.js', import.meta.url), 'utf8'))?.[1].matchAll(/'([^']+)'/g) ?? []].map(m => m[1]);
  assert.ok(list.length > 40);
  assert.deepEqual(list.filter(t => !Steps[t]), []);
});
test('a retired step is kept in the save and the file, and shown nowhere as something to do', () => {
  const { E, S } = site({ saved });
  assert.equal(S.getPlanItems().length, 3);
  assert.equal(JSON.parse(S.exportBackup().data.altiora_state_v1).planItems.length, 3);
  assert.deepEqual(plain(E.active(S.getPlanItems()).map((/** @type {any} */ i) => i.type)), ['own']);
  const w = E.week();
  assert.ok([...w.due, ...w.later].every((/** @type {any} */ c) => c.tasks.every((/** @type {any} */ t) => t.key !== 'k1' && t.key !== 'k2')));
});
