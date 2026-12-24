/* Phase 6A prototype: the proposed carry-over of saved interests and fields, and its proof. Nothing here runs on the live site.
 *   node prototype/phase-6a/migration.mjs
 * The rule: one list of saved fields, the one the live site has; one new key for interests; the same version number. Today's build then
 * opens a plan saved by the new one, so going back needs no conversion and locks nobody out. */
import fs from 'node:fs';
import vm from 'node:vm';

const KEY = 'altiora_state_v1', read = f => fs.readFileSync(f, 'utf8'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const box = { console, encodeURIComponent }; box.globalThis = box; vm.createContext(box); vm.runInContext(`${read('prototype/phase-6a/ideas.js')}\n${read('prototype/phase-6a/keep.js')}`, box);
const { IDEAS, KEEP } = box, isField = id => !!IDEAS.byId(id), isLike = k => IDEAS.LIKES.some(l => l[0] === k);

/** Forward. Saved fields have one home, `candidateFields`: the list the live site already reads, writes and exports. Only `likes` is new.
 * Its presence also says the older `interests` have been carried over, so that list is read once and a removed field can't come back. */
export function up(state) {
  const p = state.profile ?? {}, list = x => (Array.isArray(x) ? x : []);
  if (Array.isArray(p.likes)) return state;
  return { ...state, profile: { ...p, candidateFields: [...new Set([...list(p.candidateFields), ...list(p.interests).filter(isField)])], likes: [] } };
}
/** Going back needs nothing: today's build opens the plan as it is. This only drops the one new key. */
export function down(state) { const p = { ...state.profile }; delete p.likes; return { ...state, profile: p }; }
/** What the new experience shows: the same list, without a repeat or an id it has no page for. Nothing is removed from the plan. */
export const shown = list => [...new Set(list)].filter(isField);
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
    ok(same(next.profile.candidateFields.slice(0, now.profile.candidateFields.length), now.profile.candidateFields) && same(extra, ['likes']) && same(up(next), next), `Version ${v}: saved fields stay where they are, one key is added, a second run changes nothing`);
    ok(same({ ...down(next), profile: { ...down(next).profile, candidateFields: now.profile.candidateFields } }, now), `Version ${v}: nothing else in the plan changes`);
    ok(opens && b.get().schemaVersion === now.schemaVersion && same(kept.candidateFields, next.profile.candidateFields) && same(kept.likes, next.profile.likes), `Version ${v}: today's live build opens it, saves over it and keeps every field and interest`);
  }
  // One student moving between the two versions. The new one writes through setProfile, as the prototype does.
  const base = JSON.parse(read('tests/fixtures/saves/version-8.json')); base.profile.candidateFields = ['economics']; base.profile.interests = ['law', 'economics', 'not a field'];
  const old = saved => live(saved), fresh = saved => { const x = live(up(saved)), get = () => [...x.S.getCandidateFields()]; return { ...x, get, plan: () => x.get(), add: id => x.S.setProfile({ candidateFields: [...new Set([...get(), id])] }), drop: id => x.S.setProfile({ candidateFields: get().filter(f => f !== id) }) }; };
  let n = fresh(base); n.S.setProfile({ candidateFields: n.get(), likes: ['co'] }); n.S.setNotes('x');
  ok(same(n.get(), ['economics', 'law']), 'Older saves: fields and older interests appear once each, in order; an entry that names no field is not a field');
  ok(same(up(n.plan()).profile.interests, base.profile.interests), 'The older interests list is left as it was');
  n.drop('law'); let o = old(n.plan()); o.S.addCandidateField('psychology'); n = fresh(o.get());
  ok(same(n.get(), ['economics', 'psychology']), 'A field saved in the older version appears in the new one, and a field removed in the new one stays removed');
  o = old(n.plan()); o.S.removeCandidateField('economics'); n = fresh(o.get());
  ok(same(n.get(), ['psychology']), 'A field removed in the older version is removed in the new one');
  n.add('psychology'); n.add('nursing'); n.add('ai'); n.add('law');
  ok(same(n.get(), ['psychology', 'nursing', 'ai', 'law']), 'Saving the same field twice keeps one entry');
  o = old(n.plan()); o.S.setNotes('Saved in the older version'); const refused = o.S.addCandidateField('medicine'); n = fresh(o.get());
  ok(refused === false && same(n.get(), ['psychology', 'nursing', 'ai', 'law']), 'Fields the older version has no page for, and more than its three, survive it. It says its list is full instead of dropping one');
  o = old(n.plan()); o.S.removeCandidateField('law'); ok(same(o.get().profile.candidateFields, ['psychology', 'nursing', 'ai']), 'Removing one field there leaves the others, known or not');
  const odd = [...n.get(), 'from-a-later-version']; ok(same(shown(odd), n.get()) && odd.length === 5, 'An id this version has no page for is not shown and not deleted');
  const file = JSON.stringify(n.S.exportBackup()), c = live(null), got = c.S.importBackup(file);
  ok(got.ok && same([...c.S.getCandidateFields()], n.get()) && Array.isArray(c.get().profile.likes), "A plan file from the new version restores in today's live build with every field and interest");
  const older = live(base), into = live(null); into.S.importBackup(JSON.stringify(older.S.exportBackup())); ok(same(fresh(into.get()).get(), ['economics', 'law']), 'A plan file from the older version opens in the new one with its fields');
  const refusedNew = live({ ...n.plan(), schemaVersion: 9 }); ok(!!refusedNew.S.loadProblem(), 'Why the version stays 8: today’s build refuses to open a version 9 plan, so going back would lock students out');
  const items = [...Array(300)].map((_, i) => ({ type: i < 290 ? 'meeting' : 'own' }));
  ok(active(items).length === 10 && items.length === 300, 'Retired steps are kept but take none of the 300 places');
  console.log(failed ? `${failed} failed` : 'All passed'); process.exit(failed ? 1 : 0);
}
