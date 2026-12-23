// @ts-check
// Save / restore of the student's plan (state.js), the academic-year
// rollover rule (main.js), and the add-to-home-screen setup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { ROOT } from '../scripts/lib/requirements-io.mjs';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** A fresh AltioraState in a sandbox with an in-memory localStorage. */
function loadState(/** @type {Record<string, string>} */ initial = {}) {
  const store = new Map(Object.entries(initial));
  const localStorage = {
    getItem: (/** @type {string} */ k) => (store.has(k) ? store.get(k) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => { store.set(k, String(v)); },
    removeItem: (/** @type {string} */ k) => { store.delete(k); },
  };
  /** @type {any} */
  const ctx = { window: { localStorage }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${read('state.js')}\nthis.AltioraState = AltioraState;`, ctx);
  return { S: ctx.AltioraState, store, ctx };
}

/** A plan with something in every part of it. */
function fillPlan(/** @type {any} */ S) {
  S.setStage('building');
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics', 'Chemistry'],
    predictedGrades: { Mathematics: 'A*', Physics: 'A', Chemistry: 'A' },
    yearGroup: 'Year 12', yearsUntilApplication: 1, yearSetAt: '2026-10-01T09:00:00.000Z' });
  S.addCandidateField('engineering');
  S.addToShortlist('uk-maths-durham');
  S.addToShortlist('uk-maths-oxford');
  S.addAchievement({ type: S.ACHIEVEMENT_TYPES[0]?.id ?? 'project', title: 'Robotics club', situation: 's', whatIDid: 'w' });
  S.setStatementDraft('q1', 'I want to study engineering because');
  S.setApplicationTask('test-reg:ESAT+TMUA+TARA', true);
}
const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
// Visit times are device-only: a plan file leaves them out (format 3), so a
// restore keeps the device's own and they are not part of the comparison.
const withoutVisit = (/** @type {any} */ st) => ({ ...plain(st), meta: { ...st.meta, firstVisit: null, lastVisit: null } });

test('the plan file is named altiora-plan-YYYY-MM-DD.json and carries a format version and checksum', () => {
  const { S, ctx } = loadState();
  // A Date made inside the sandbox, as the browser would pass (a Date from
  // the test's own realm fails state.js's instanceof check).
  assert.equal(S.backupFilename(vm.runInContext('new Date(2026, 10, 14)', ctx)), 'altiora-plan-2026-11-14.json');
  const env = S.exportBackup();
  assert.equal(env.app, 'altiora');
  assert.equal(env.kind, 'plan');
  assert.equal(env.schemaVersion, 8);
  assert.equal(env.checksum.algorithm, 'SHA-256');
  assert.equal(env.checksum.value, crypto.createHash('sha256').update(env.data.altiora_state_v1, 'utf8').digest('hex'));
});

test('the built-in SHA-256 matches Node for ASCII, Unicode and block-boundary lengths', () => {
  const { S } = loadState();
  for (const t of ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'é漢字🎓'.repeat(40)]) {
    assert.equal(S.sha256Hex(t), crypto.createHash('sha256').update(t, 'utf8').digest('hex'), `length ${t.length}`);
  }
});

test('save → clear → restore brings back every part of the plan', () => {
  const a = loadState();
  fillPlan(a.S);
  const before = a.S.getState();
  const file = JSON.stringify(a.S.exportBackup(), null, 2);
  const b = loadState();                       // a browser with all site data cleared
  assert.equal(b.S.getShortlist().length, 0);
  const res = b.S.importBackup(file);
  assert.equal(res.ok, true);
  assert.deepEqual(withoutVisit(b.S.getState()), withoutVisit(before));
  // …and it was written to storage, not just held in memory.
  assert.deepEqual(withoutVisit(JSON.parse(/** @type {string} */ (b.store.get('altiora_state_v1')))), withoutVisit(before));
});

test('a format-1 file from an older version (older state shape) loads', () => {
  const oldState = {
    profile: { stage: 'choosing', qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics'],
      predictedGrades: 'A', interests: [], candidateFields: ['cs'] },   // single average grade, no story, no drafts, no year
    shortlist: ['uk-cs-durham'], progress: {}, meta: { hasOnboarded: true },
  };
  const file = JSON.stringify({ app: 'altiora', schemaVersion: 1, exportedAt: '2026-03-01T10:00:00.000Z',
    data: { altiora_state_v1: JSON.stringify(oldState) } });
  const { S } = loadState();
  assert.equal(S.validateBackup(file).ok, true);
  assert.equal(S.importBackup(file).ok, true);
  const p = S.getProfile();
  assert.deepEqual(plain(p.predictedGrades), { Mathematics: 'A', Physics: 'A' });   // average → per subject
  assert.deepEqual(plain(p.achievements), []);
  assert.deepEqual(plain(p.statementDrafts), { q1: '', q2: '', q3: '' });
  assert.deepEqual(plain(p.applicationTasks), {});
  assert.equal(p.yearsUntilApplication, null);
  assert.deepEqual(plain(S.getShortlist()), ['uk-cs-durham']);
  // A file with no version at all is treated as format 1.
  assert.equal(S.validateBackup(file.replace('"schemaVersion":1,', '')).ok, true);
});

test('invalid or tampered files are refused and change nothing', () => {
  const a = loadState();
  fillPlan(a.S);
  const good = a.S.exportBackup();
  const goodText = JSON.stringify(good);
  const b = loadState();
  b.S.addToShortlist('uk-law-lse');
  const snapshot = plain(b.S.getState());
  const edited = { ...good, data: { altiora_state_v1: good.data.altiora_state_v1.replace('Robotics club', 'Robotics champion') } };
  const wrongType = (() => { const st = JSON.parse(good.data.altiora_state_v1); st.shortlist = 'uk-maths-oxford';
    const raw = JSON.stringify(st); return { ...good, data: { altiora_state_v1: raw }, checksum: { algorithm: 'SHA-256', value: b.S.sha256Hex(raw) } }; })();
  const cases = {
    'not JSON': 'this is not a plan',
    'another app': JSON.stringify({ ...good, app: 'other' }),
    'edited after saving': JSON.stringify(edited),
    'checksum removed': JSON.stringify({ ...good, checksum: undefined }),
    'wrong field type (checksum recomputed)': JSON.stringify(wrongType),
    'newer format': JSON.stringify({ ...good, schemaVersion: 99 }),
    'no saved plan': JSON.stringify({ ...good, data: {} }),
    'truncated': goodText.slice(0, goodText.length - 40),
  };
  for (const [name, text] of Object.entries(cases)) {
    const res = b.S.importBackup(text);
    assert.equal(res.ok, false, name);
    assert.match(res.error, /Nothing has been changed\.$/, name);
    assert.deepEqual(plain(b.S.getState()), snapshot, `${name} changed state`);
  }
  assert.ok(b.S.validateBackup('x'.repeat(b.S.MAX_PLAN_FILE_BYTES + 1)).ok === false, 'oversized');
});

test('a file naming a stage or qualification the site does not have is refused, and nothing changes', () => {
  // The lists in state.js are the ones the site actually has.
  const { S } = loadState();
  const stages = [...read('main.js').match(/const STAGES = \{([\s\S]*?)\n\};/)?.[1].matchAll(/^ {2}(\w+):/gm) ?? []].map(m => m[1]);
  assert.deepEqual([...S.KNOWN_STAGES], stages);
  const ctx = vm.createContext({});
  vm.runInContext(read('data/qualificationMappings.js'), ctx);
  assert.deepEqual([...S.KNOWN_SYSTEMS], Object.keys(vm.runInContext('qualificationMappings', ctx)));

  const a = loadState(); fillPlan(a.S);
  const good = a.S.exportBackup();
  const withProfile = (/** @type {any} */ change) => {
    const st = JSON.parse(good.data.altiora_state_v1); Object.assign(st.profile, change);
    const raw = JSON.stringify(st);
    return JSON.stringify({ ...good, data: { altiora_state_v1: raw }, checksum: { algorithm: 'SHA-256', value: a.S.sha256Hex(raw) } });
  };
  const MESSAGE = 'That file names a stage or qualification that Altiora doesn’t have, so it can’t be restored. Nothing has been changed.';
  const b = loadState(); fillPlan(b.S);
  const before = JSON.stringify(b.S.getState()); const storedBefore = b.store.get('altiora_state_v1');
  for (const change of [{ stage: 'nonsense' }, { stage: '' }, { stage: 'Applying' }, { qualificationSystem: 'NL_VWO' }, { qualificationSystem: 'uk_a_level' }, { stage: 'building', qualificationSystem: '<img>' }]) {
    for (const res of [b.S.validateBackup(withProfile(change)), b.S.importBackup(withProfile(change))]) {
      assert.equal(res.ok, false, JSON.stringify(change));
      assert.equal(res.error, MESSAGE, JSON.stringify(change));
    }
    assert.equal(JSON.stringify(b.S.getState()), before, 'state untouched');
    assert.equal(b.store.get('altiora_state_v1'), storedBefore, 'storage untouched');
  }
  // Every known value, and "not set yet" (null / absent), still restores.
  for (const stage of [...S.KNOWN_STAGES, null]) for (const qualificationSystem of [...S.KNOWN_SYSTEMS, null]) {
    const c = loadState();
    assert.equal(c.S.importBackup(withProfile({ stage, qualificationSystem })).ok, true, `${stage} / ${qualificationSystem}`);
    assert.equal(c.S.getProfile().stage, stage); assert.equal(c.S.getProfile().qualificationSystem, qualificationSystem);
    assert.deepEqual([...c.S.getShortlist()], ['uk-maths-durham', 'uk-maths-oxford']);
  }
  const d = loadState();
  assert.equal(d.S.importBackup(JSON.stringify(good)).ok, true);
  assert.equal(typeof d.S.resetState, 'undefined');   // the old reset is gone: erasePlan() is the only wipe
});

test('describePlan describes an older file as it will load', () => {
  const { S } = loadState();
  const d = S.describePlan({ profile: { qualificationSystem: 'UK_A_Level', subjects: ['Mathematics', 'Physics'], predictedGrades: 'A' }, shortlist: ['uk-cs-durham'] });
  assert.equal(d.grades, 2);          // the single average becomes one grade per subject
  assert.equal(d.story, 0);
  assert.equal(d.draftWords, 0);
  assert.equal(d.shortlist, 1);
});

test('describePlan counts what the file will restore', () => {
  const { S } = loadState();
  fillPlan(S);
  assert.deepEqual(plain(S.describePlan(S.getState())), {
    qualificationSystem: 'UK_A_Level', yearGroup: 'Year 12', stage: 'building', subjects: 3, grades: 3,
    fields: 1, shortlist: 2, shortlistIds: ['uk-maths-durham', 'uk-maths-oxford'], story: 1, draftWords: 6, checklistTicks: 1,
    currentGrades: 0, testPlans: 0, notesChars: 0, targetTags: 0, deadlines: 0, planItems: 0, gradeLog: 0, attempts: 0, projects: 0, checkIns: 0, applications: 0,
  });
});

test('removeCourseIds drops the ids from the shortlist and progress in one change, and leaves the rest', () => {
  const { S } = loadState();
  fillPlan(S);
  S.addToShortlist('ca-law-york');
  S.addToShortlist('made-up-id');
  S.setProgress('ca-law-york', { applied: true });
  let calls = 0;
  S.subscribe(() => { calls += 1; });
  S.removeCourseIds(['ca-law-york', 'not-saved']);
  assert.equal(calls, 1);
  assert.deepEqual(plain(S.getShortlist()), ['uk-maths-durham', 'uk-maths-oxford', 'made-up-id']);
  assert.deepEqual(plain(S.getProgress()), {});
  S.removeCourseIds([]);
  S.removeCourseIds(['nothing-here']);
  assert.equal(calls, 1, 'no change, no notification');
});

/* ── Academic-year rollover (main.js) ─────────────────────────────── */
function yearRule() {
  const src = read('main.js');
  const pick = (/** @type {RegExp} */ re) => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };
  const code = [
    pick(/const ACADEMIC_YEAR_START_MONTH = \{[^}]+\};/),
    pick(/function academicYearStart\([\s\S]*?\n\}/),
    pick(/function yearNeedsConfirm\([\s\S]*?\n\}/),
  ].join('\n');
  /** @type {any} */
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${code}\nthis.academicYearStart = academicYearStart; this.yearNeedsConfirm = yearNeedsConfirm; this.START = ACADEMIC_YEAR_START_MONTH;`, ctx);
  return ctx;
}

test('every qualification system has an academic-year start month (Singapore January, others September)', () => {
  const { START } = yearRule();
  assert.deepEqual(plain(START), { UK_A_Level: 9, IB: 9, US_AP: 9, SG_A_Level: 1, HK_DSE: 9 });
});

test('a Singapore year group rolls over in January, not September', () => {
  const { yearNeedsConfirm, academicYearStart } = yearRule();
  const now = new Date(2026, 10, 14);                 // 14 Nov 2026
  assert.equal(academicYearStart('SG_A_Level', now).getTime(), new Date(2026, 0, 1).getTime());
  const sg = (/** @type {string} */ at) => ({ qualificationSystem: 'SG_A_Level', yearGroup: 'JC1', yearsUntilApplication: 1, yearSetAt: at });
  assert.equal(yearNeedsConfirm(sg(new Date(2025, 10, 20).toISOString()), now), true);    // November of the previous year → asked
  assert.equal(yearNeedsConfirm(sg(new Date(2026, 1, 10).toISOString()), now), false);    // February this year → not asked
  // The same February date would be stale for a September system.
  assert.equal(yearNeedsConfirm({ ...sg(new Date(2026, 1, 10).toISOString()), qualificationSystem: 'UK_A_Level' }, now), true);
});

test('a year group set before the current school year began must be confirmed', () => {
  const { yearNeedsConfirm, academicYearStart } = yearRule();
  const now = new Date(2026, 10, 14);                 // 14 Nov 2026
  assert.equal(academicYearStart('UK_A_Level', now).getTime(), new Date(2026, 8, 1).getTime());
  assert.equal(academicYearStart('UK_A_Level', new Date(2026, 7, 31)).getTime(), new Date(2025, 8, 1).getTime());
  const p = (/** @type {any} */ over) => ({ qualificationSystem: 'UK_A_Level', yearGroup: 'Year 12', yearsUntilApplication: 1, ...over });
  assert.equal(yearNeedsConfirm(p({ yearSetAt: new Date(2025, 10, 14).toISOString() }), now), true);   // a year ago
  assert.equal(yearNeedsConfirm(p({ yearSetAt: new Date(2026, 7, 31).toISOString() }), now), true);    // last day of last year
  assert.equal(yearNeedsConfirm(p({ yearSetAt: new Date(2026, 8, 1, 12).toISOString() }), now), false); // this school year
  assert.equal(yearNeedsConfirm(p({ yearSetAt: null }), now), true);                                    // no record of when
  assert.equal(yearNeedsConfirm(p({ yearsUntilApplication: null, yearSetAt: null }), now), false);      // no year to confirm
});

/* ── Add to home screen, without offline or caching ────────────────── */
test('the manifest names Altiora, uses token colours and points at real icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.name, 'Altiora');
  assert.equal(m.short_name, 'Altiora');
  const tokens = read('tokens.css');
  for (const c of [m.theme_color, m.background_color]) assert.ok(tokens.includes(c), `${c} is a token`);
  const sizes = (/** @type {string} */ f) => { const b = fs.readFileSync(path.join(ROOT, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const icon of m.icons) assert.equal(sizes(icon.src.replace(/^\//, '')), icon.sizes, icon.src);
  assert.ok(m.icons.some((/** @type {any} */ i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((/** @type {any} */ i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.equal(sizes('apple-touch-icon.png'), '180x180');
  for (const f of ['index.html', 'app.html']) {
    const html = read(f);
    assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/, f);
    assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"/, f);
  }
});

test('there is no service worker and no caching of pages or data', () => {
  const files = ['boot.js', 'first-questions.js', 'main.js', 'state.js', 'requirement-records.js', 'trust-ui.js', 'requirements-view.js', 'ib-hl.js', 'grade-scales.js', 'target-comparison.js', 'course-assessment.js', 'lifecycle.js', 'outcomes.js', 'deadlines.js', 'calendar-export.js', 'context-schema.js', 'shared-context.js', 'proposals.js', 'feature-flags.js', 'timeline.js', 'roadmap.js', 'progress.js', 'activities.js', 'projects.js', 'counsel.js', 'checkin.js', 'guide-ui.js', 'guide-tasks.js', 'guide-progress.js', 'discover.js', 'index.html', 'app.html', 'manifest.webmanifest'];
  for (const f of files) assert.doesNotMatch(read(f), /serviceWorker|caches\.|CacheStorage|applicationCache|\bsw\.js\b/, f);
  for (const f of fs.readdirSync(ROOT)) assert.doesNotMatch(f, /^(sw|service-worker)\.js$/);
});
