// @ts-check
// Unit tests for the requirements validator — each rule against small fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEntry, validateCycle, validateConfig, isIsoDate, subjectNoteProblems, ruleProblems } from '../scripts/lib/validate-requirements.mjs';

const TODAY = '2026-10-19';
const SRC = [{ url: 'https://www.example.ac.uk/course', label: 'Official source' }];

/** @param {any} entry */
function entryErrors(entry, today = TODAY) {
  /** @type {any[]} */ const out = [];
  validateEntry(entry, 'x', today, out);
  return out.filter(p => p.level === 'error').map(p => p.message);
}

test('isIsoDate accepts real dates and rejects impossible ones', () => {
  assert.equal(isIsoDate('2026-08-16'), true);
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('16/08/2026'), false);
  assert.equal(isIsoDate(''), false);
});

test('a subject rule must be complete and quoted word for word from its own row', () => {
  const quote = 'A in Chemistry and one of Biology, Physics or Mathematics';
  const of = ['Biology', 'Physics', 'Mathematics_Standard'];
  const say = (/** @type {any} */ rule, sourceSnippet = `We ask for ${quote}.`) => ruleProblems(/** @type {any} */ ({ sourceSnippet, rules: [rule] })).join();
  assert.equal(say({ take: 1, of, quote }), '');
  assert.equal(say({ take: 1, of: ['Chemistry'], grades: ['A'], quote }), '');
  assert.match(say({ take: 1, of, quote: 'one of Biology or Physics' }), /word for word/);
  assert.match(say({ take: 1, of: [...of, 'Geography'], quote }), /names Geography, which its quote doesn’t/);
  assert.match(say({ take: 1, of: ['Chemistry'], grades: ['A*'], quote }), /asks for A\*, which its quote doesn’t/);
  assert.match(say({ take: 4, of, quote }), /needs "take"/);
  assert.match(say({ take: 2, of, grades: ['A'], quote }), /one A-Level grade for each subject/);
  assert.match(say({ take: 1, of, quote, min: 2 }), /unknown field "min"/);
  assert.match(ruleProblems(/** @type {any} */ ({ rules: [] })).join(), /non-empty/);
  // The row three qualifications share: each rule says which it is about, and the other rows never do.
  const shared = (/** @type {any} */ over) => ruleProblems(/** @type {any} */ ({ sourceSnippet: 'HKDSE Biology or Chemistry', rules: [{ take: 1, of: ['Biology', 'Chemistry'], quote: 'HKDSE Biology or Chemistry', ...over }] }), true).join();
  assert.equal(shared({ for: ['HK_DSE'], unclear: ['Combined Science'], ask: 'Ask HKU whether it counts.' }), '');
  assert.match(shared({ for: ['HK_DSE'], unclear: ['Combined Science'] }), /needs an "ask"/);
  // No quote: the rule says who read it, or that nobody has confirmed it for this qualification, and what to ask.
  assert.match(say({ take: 1, of }), /word for word|quote/);
  assert.match(say({ take: 1, of, unconfirmed: 'The page says this for A-Level students' }), /needs an "ask"/);
  assert.equal(say({ take: 1, of, unconfirmed: 'The page says this for A-Level students', ask: 'Ask the university.' }), '');
  assert.match(say({ take: 1, of, quote, sl: true }), /"sl"/, 'levels are for the IB row only');
  assert.equal(ruleProblems(/** @type {any} */ ({ sourceSnippet: quote, rules: [{ take: 1, of, quote, sl: true }] }), false, true).join(), '');
  assert.match(shared({}), /needs "for"/);
  assert.match(shared({ for: ['IB'] }), /must name SG_A_Level, HK_DSE, US_AP/);
  assert.match(shared({ for: ['HK_DSE'], unclear: [] }), /"unclear" must be/);
  assert.match(say({ take: 1, of: ['Biology'], for: ['HK_DSE'], quote: 'Biology' }, 'Biology'), /takes no "for"/);
});

test('a complete verified entry passes', () => {
  assert.deepEqual(entryErrors({ status: 'verified', items: ['UCAT — required'], sources: SRC, lastVerified: '2026-08-16' }), []);
  assert.deepEqual(entryErrors({ status: 'verified', none: true, sources: SRC, lastVerified: '2026-08-16' }), []);
});

test('a verified entry without a source or date fails', () => {
  assert.match(entryErrors({ status: 'verified', items: ['x'], lastVerified: '2026-08-16' }).join(), /at least one source/);
  assert.match(entryErrors({ status: 'verified', items: ['x'], sources: SRC }).join(), /lastVerified/);
  assert.match(entryErrors({ status: 'verified', items: ['x'], sources: [{ url: 'not-a-url' }], lastVerified: '2026-08-16' }).join(), /http\(s\) URL/);
});

test('a future verification date fails', () => {
  assert.match(entryErrors({ status: 'verified', items: ['x'], sources: SRC, lastVerified: '2027-01-01' }).join(), /in the future/);
});

test('a verified entry needs exactly one of items / none', () => {
  assert.match(entryErrors({ status: 'verified', sources: SRC, lastVerified: '2026-08-16' }).join(), /exactly one of/);
  assert.match(entryErrors({ status: 'verified', items: ['x'], none: true, sources: SRC, lastVerified: '2026-08-16' }).join(), /exactly one of/);
  assert.match(entryErrors({ status: 'verified', items: [], sources: SRC, lastVerified: '2026-08-16' }).join(), /non-empty array/);
});

test('a partial entry must say what is unconfirmed', () => {
  assert.match(entryErrors({ status: 'partial', items: ['x'], sources: SRC, lastVerified: '2026-08-16' }).join(), /partial entry must say/);
  assert.deepEqual(entryErrors({ status: 'partial', items: ['x'], sources: SRC, lastVerified: '2026-08-16', note: 'Grades not stated.' }), []);
});

test('an unverified entry may not look verified', () => {
  assert.deepEqual(entryErrors({ status: 'unverified' }), []);
  assert.deepEqual(entryErrors({ status: 'unverified', recorded: 'SAT/ACT required' }), []);
  for (const k of ['items', 'none', 'sources', 'lastVerified', 'codes']) {
    const e = { status: 'unverified', [k]: k === 'none' ? true : k === 'lastVerified' ? '2026-08-16' : ['x'] };
    assert.match(entryErrors(e).join(), new RegExp(`may not carry "${k}"`));
  }
});

test('unknown status and unknown fields fail', () => {
  assert.match(entryErrors({ status: 'probably' }).join(), /status must be one of/);
  assert.match(entryErrors({ status: 'unverified', value: 'x' }).join(), /unknown field "value"/);
});

test('a stale verification date warns but does not fail', () => {
  /** @type {any[]} */ const out = [];
  validateEntry({ status: 'verified', items: ['x'], sources: SRC, lastVerified: '2024-01-01' }, 'x', TODAY, out);
  assert.equal(out.filter(p => p.level === 'error').length, 0);
  assert.equal(out.filter(p => p.level === 'warning').length, 1);
});

// ── Cycle-level rules ────────────────────────────────────────────
const config = {
  currentCycle: '2027',
  cycles: { '2027': { label: '2027 entry', applicationPeriod: '2026–27 application cycle' } },
  categories: [{ id: 'satAct', label: 'SAT / ACT', requirementType: /** @type {const} */ ('test-score') }, { id: 'admissionsTests', label: 'Admissions tests', requirementType: /** @type {const} */ ('admissions-test') }],
};
const courses = [
  { id: 'a', name: 'Medicine', university: 'Example University', admissionTests: ['UCAT'], requirements: { essential: [], preferred: [] } },
  { id: 'b', name: 'History', university: 'Example University', admissionTests: [], requirements: { essential: [], preferred: [] } },
];
const good = () => ({
  cycle: '2027', label: '2027 entry',
  courses: {
    a: { satAct: { status: 'unverified' }, admissionsTests: { status: 'verified', items: ['UCAT — required'], codes: ['UCAT'], sources: SRC, lastVerified: '2026-08-16' } },
    b: { satAct: { status: 'unverified' }, admissionsTests: { status: 'verified', none: true, sources: SRC, lastVerified: '2026-08-16' } },
  },
});
/** @param {any} cycle */
const cycleErrors = cycle => validateCycle(cycle, { config, courses, today: TODAY }).filter(p => p.level === 'error').map(p => `${p.where}: ${p.message}`);

test('a complete cycle passes', () => {
  assert.deepEqual(cycleErrors(good()), []);
});

test('a course missing from the current cycle fails', () => {
  const c = good(); delete /** @type {any} */ (c.courses).b;
  assert.match(cycleErrors(c).join(), /b: course has no requirements record/);
});

test('a record missing a category fails', () => {
  const c = good(); delete /** @type {any} */ (c.courses.a).satAct;
  assert.match(cycleErrors(c).join(), /a › satAct: missing required category/);
});

test('an unknown category fails', () => {
  const c = good(); /** @type {any} */ (c.courses.a).aLevel = { status: 'unverified' };
  assert.match(cycleErrors(c).join(), /unknown category/);
});

test('admissions tests that disagree with the course dataset fail', () => {
  const c = good(); c.courses.a.admissionsTests.codes = ['LNAT'];
  assert.match(cycleErrors(c).join(), /disagree with courseRequirements\.js/);
});

test('a cycle not listed in config fails', () => {
  assert.match(cycleErrors({ ...good(), cycle: '2031' }).join(), /not listed in config\.cycles/);
});

test('validateConfig catches a current cycle with no entry', () => {
  assert.match(validateConfig({ ...config, currentCycle: '2028' }).map(p => p.message).join(), /currentCycle "2028"/);
});

// ── subjectNote: the university's own words, quoted from a checked row ──
const noteRec = {
  aLevel: { status: 'partial', sourceSnippet: ['Summary', 'Additional Requirement: A-level Humanities at A'] },
  ib: { status: 'unverified' },
};

test('a subjectNote quoted word for word from a checked row passes', () => {
  assert.deepEqual(subjectNoteProblems({ aLevels: 'A-level Humanities at A' }, noteRec), []);
  assert.deepEqual(subjectNoteProblems(undefined, noteRec), []);
});

test('a subjectNote not found in the row snippet fails', () => {
  assert.match(subjectNoteProblems({ aLevels: 'A-level History at A' }, noteRec).join(), /word for word/);
});

test('a subjectNote quoted from an unverified or missing row fails', () => {
  assert.match(subjectNoteProblems({ ib: 'HL English at 6' }, noteRec).join(), /checked ib row/);
  assert.match(subjectNoteProblems({ ib: 'HL English at 6' }, {}).join(), /checked ib row/);
});

test('a malformed subjectNote fails', () => {
  assert.match(subjectNoteProblems('A-level Humanities at A', noteRec).join(), /must be an object/);
  assert.match(subjectNoteProblems({}, noteRec).join(), /must be an object/);
  assert.match(subjectNoteProblems({ hkDse: 'x' }, noteRec).join(), /unknown key "hkDse"/);
  assert.match(subjectNoteProblems({ aLevels: ' ' }, noteRec).join(), /non-empty string/);
});

test('validateCycle reports a bad subjectNote on the course', () => {
  const noteCourses = [{ ...courses[0], subjectNote: { aLevels: 'Not in the snippet' } }, courses[1]];
  const out = validateCycle(/** @type {any} */ (good()), { config, courses: noteCourses, today: TODAY }).filter(p => p.level === 'error');
  assert.match(out.map(p => `${p.where}: ${p.message}`).join(), /a › subjectNote: aLevels "Not in the snippet"/);
});
