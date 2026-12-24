/* Phase 6A prototype: the proposed carry-over of saved interests and fields, and its proof. Nothing here runs on the live site.
 *   node prototype/phase-6a/migration.mjs
 * The rule: add two keys to the profile, change nothing else, and keep the version number. Today's build then opens a plan
 * saved by the new one, so going back needs no conversion and locks nobody out. */
import fs from 'node:fs';
import vm from 'node:vm';

const KEY = 'altiora_state_v1', read = f => fs.readFileSync(f, 'utf8'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const box = { console, encodeURIComponent }; box.globalThis = box; vm.createContext(box); vm.runInContext(`${read('prototype/phase-6a/ideas.js')}\n${read('prototype/phase-6a/keep.js')}`, box);
const { IDEAS, KEEP } = box, isField = id => !!IDEAS.byId(id), isLike = k => IDEAS.LIKES.some(l => l[0] === k);

/** Forward: fields come from the fields saved on the live site, in the same order. Runs once: a list already there wins. */
export function up(state) {
  const p = state.profile ?? {};
  if (Array.isArray(p.fields) && Array.isArray(p.likes)) return state;
  const list = x => (Array.isArray(x) ? x : []);
  return { ...state, profile: { ...p, likes: list(p.likes).filter(isLike), fields: Array.isArray(p.fields) ? p.fields : [...new Set([...list(p.candidateFields), ...list(p.interests)])].filter(isField) } };
}
/** Back: drop the two keys. The live site's own lists were never edited. */
export function down(state) { const p = { ...state.profile }; delete p.likes; delete p.fields; return { ...state, profile: p }; }
/** Steps that count as active: the cap of 300, This week, calendar, print and shared copies all read this. */
export const active = items => items.filter(i => KEEP[i.type] !== 'retired');

function live(saved) {   // today's state.js, unmodified
  const store = new Map(saved ? [[KEY, JSON.stringify(saved)]] : []);
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const ctx = { window: { localStorage }, TextEncoder, console: { ...console, warn() {} } }; vm.createContext(ctx); vm.runInContext(`${read('state.js')}\nthis.S = AltioraState;`, ctx);
  return { S: ctx.S, get: () => JSON.parse(store.get(KEY)) };
}
let failed = 0; const ok = (yes, name) => { if (!yes) failed += 1; console.log(`${yes ? 'ok  ' : 'FAIL'} ${name}`); };

if (process.argv[1]?.endsWith('migration.mjs')) {
  for (const v of [2, 3, 4, 5, 6, 7, 8]) {
    const raw = JSON.parse(read(`tests/fixtures/saves/version-${v}.json`)), a = live(raw); a.S.setNotes(a.S.getProfile().notes ?? '');
    const now = a.get(), next = up(now), extra = Object.keys(next.profile).filter(k => !(k in now.profile));
    const b = live(next); const opens = !b.S.loadProblem(); b.S.setNotes('Changed on the live site'); const kept = b.get().profile;
    ok(same(next.profile.fields, now.profile.candidateFields) && same(extra, ['likes', 'fields']) && same(up(next), next), `Version ${v}: saved fields carry over, two keys are added, a second run changes nothing`);
    ok(same(down(next), now), `Version ${v}: going back restores the plan exactly`);
    ok(opens && same(kept.fields, next.profile.fields) && same(kept.likes, next.profile.likes), `Version ${v}: today's live build opens it, saves over it and keeps both lists`);
  }
  const full = live(up(JSON.parse(read('tests/fixtures/saves/version-8.json')))), file = JSON.stringify(full.S.exportBackup()), c = live(null), got = c.S.importBackup(file);
  ok(got.ok && same(c.S.getProfile().fields, full.S.getProfile().fields), "A plan file holding the new keys restores in today's live build with both lists");
  const items = [...Array(300)].map((_, i) => ({ type: i < 290 ? 'meeting' : 'own' }));
  ok(active(items).length === 10 && items.length === 300, 'Retired steps are kept but take none of the 300 places');
  console.log(failed ? `${failed} failed` : 'All passed'); process.exit(failed ? 1 : 0);
}
