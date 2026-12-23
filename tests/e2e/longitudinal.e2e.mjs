// @ts-check
/* End-to-end: counselling over 6 to 36 months, for students with A-Levels and
 * the IB. calendars.e2e.mjs has the other qualifications and countries, and
 * journeys.mjs the simulation and the rules every visit is checked against.
 *
 *   node --test tests/e2e/longitudinal.e2e.mjs            the checks
 *   REPORT=1 node --test tests/e2e/longitudinal.e2e.mjs   also one line for each student (2: every visit)
 *   ONLY="missed" …                                       one student (matches the name)
 *
 * What is judged is whether each visit is useful, timely and proportionate.
 * The number of steps is not a measure of anything. */
import assert from 'node:assert/strict';
import { ANSWER, MATHS, OPEN, all, journey, saw, simulate } from './journeys.mjs';

/* ─── The students ─── */
const Y12 = { yearGroup: 'Year 12', yearsUntilApplication: 1, entryYear: 2028 };
/** @type {Array<import('./journeys.mjs').Student & {expect: (visits: any[], end: any) => void}>} */
const STUDENTS = [
  { name: 'returns weekly, 12 months', from: '2026-12-22', to: '2027-12-20', every: 7, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], outcomes: { 'log-grade': 'B' },
    expect: v => { assert.ok(saw(v, 'test-book', '2027-06-01', '2027-09-30'), 'registration raised before it closes'); assert.ok(saw(v, 'draft', '2027-07-01', '2027-10-31'), 'a draft in time'); assert.ok(saw(v, 'submit', '2027-09-15', '2028-01-31'), 'sending it'); } },
  { name: 'returns monthly, 24 months', from: '2026-12-22', to: '2028-12-20', every: 30, does: 2, profile: { yearGroup: 'Year 11', yearsUntilApplication: 2, entryYear: 2029, candidateFields: ['engineering'] }, events: [['2027-05-15', 'save', 'uk-electrical-imperial']], outcomes: { 'log-grade': 'A' },
    expect: v => { assert.ok(saw(v, 'term-review', '2027-01-01', '2027-05-31'), 'looks back once a term'); assert.ok(!saw(v, 'source-check', '', '2027-11-30'), 'no page checks years early'); assert.ok(saw(v, 'source-check', '2027-12-01'), 'and they come in time'); } },
  { name: 'disappears for eight months', from: '2026-12-22', to: '2027-12-20', every: 14, gaps: [['2027-02-01', '2027-10-05']], does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-engineering-cambridge'], answers: id => (id.startsWith('registered:') || id.startsWith('sat:') ? 'no' : ANSWER(id)),
    expect: v => {
      const back = v.find(x => x.today > '2027-10-01');
      assert.ok(back.away, 'says how long it has been'); assert.ok(back.questions.length >= 1 && back.questions.length <= 2, 'asks only what it can’t know');
      assert.ok(back.items.filter((/** @type {any} */ i) => !i.done && i.status === 'open' && i.dueDate < back.today && !i.pinned && !i.outcome).length <= 1, 'no pile of late steps');
      assert.ok(saw(v, 'test-late', '2027-10-01') || saw(v, 'reference', '2027-10-01'), 'what is still possible');
    } },
  { name: 'does everything, 21 months to enrolment', from: '2026-12-22', to: '2028-10-15', every: 14, does: 3, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial', 'uk-maths-durham'], outcomes: { 'log-grade': 'A' },
    expect: (v, end) => {
      for (const [t, a, b] of [['settle-list', '2027-05-15', '2027-12-01'], ['reference', '2027-07-01', '2027-11-30'], ['submit', '2027-09-15', '2028-01-31'], ['offer-conditions', '2027-12-01', '2028-06-30'], ['exam-plan', '2028-01-01', '2028-05-01'], ['results-check', '2028-05-01', '2028-08-31'], ['enrol', '2028-05-01', '2028-09-30']]) assert.ok(saw(v, t, a, b), `${t} between ${a} and ${b}`);
      assert.match(v[v.length - 1].summary, /started university/);
      assert.ok(Object.values(end.journey.applications).some((/** @type {any} */ a) => a.reply === 'accepted'));
    } },
  { name: 'rarely updates grades, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], answers: id => (id.startsWith('grades:') ? 'unsure' : ANSWER(id)),
    expect: v => { assert.ok(v.some(x => x.questions.some((/** @type {string} */ q) => q.startsWith('grades:'))), 'asks whether the grades still stand'); assert.doesNotMatch(v.map(x => x.summary).join(), /is up from/, 'never assumes progress'); } },
  { name: 'changes degree, 12 months', from: '2026-12-22', to: '2027-12-20', every: 14, does: 1, profile: { ...Y12, subjects: ['Mathematics', 'History', 'Physics'], predictedGrades: all('A', ['Mathematics', 'History', 'Physics']), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'],
    events: [['2027-04-12', 'remove', 'uk-electrical-imperial'], ['2027-04-12', 'profile', { candidateFields: ['law'] }], ['2027-04-12', 'save', 'uk-law-glasgow']],
    expect: v => { const later = v.filter(x => x.today > '2027-05-01'); assert.doesNotMatch(JSON.stringify(later.map(x => x.now)), /ESAT|Imperial/, 'the old degree is gone from the advice'); assert.ok(later.some(x => /LNAT|Glasgow/.test(JSON.stringify(x.now))), 'and the new one is there'); assert.ok(v[v.length - 1].items.some((/** @type {any} */ i) => i.done && i.doneOn < '2027-04-12'), 'what they finished is kept'); } },
  { name: 'keeps changing the list, 6 months', from: '2026-12-22', to: '2027-06-22', every: 14, does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham'],
    events: [['2027-01-20', 'save', 'uk-electrical-imperial'], ['2027-02-15', 'remove', 'uk-maths-durham'], ['2027-03-20', 'save', 'uk-engineering-cambridge'], ['2027-04-20', 'remove', 'uk-electrical-imperial'], ['2027-05-20', 'save', 'uk-maths-durham']],
    expect: v => assert.ok(v.filter(x => x.today > '2027-04-25').every(x => !/Imperial/.test(JSON.stringify(x.now))), 'nothing for a course they removed') },
  { name: 'improves, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { 'term-review': 'better', decide: 'enough' },
    events: [['2027-01-20', 'mark', { subject: 'Physics', grade: 'B' }], ['2027-03-10', 'mark', { subject: 'Physics', grade: 'A' }], ['2027-06-10', 'predicted', all('A')], ['2027-09-20', 'predicted', { ...all('A*'), Physics: 'A*' }]],
    expect: v => { assert.ok(v.some(x => /Physics is up from B to A/.test(x.summary)), 'progress is said'); assert.ok(!v[v.length - 1].now.some((/** @type {any} */ c) => c.key.startsWith('review')), 'and the grade review goes when it isn’t needed'); } },
  { name: 'gets worse, 12 months', from: '2026-12-22', to: '2027-12-20', every: 21, does: 1, profile: { ...Y12, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham'], outcomes: { 'term-review': 'worse', decide: 'change' },
    events: [['2027-02-10', 'mark', { subject: 'Physics', grade: 'B', difficulty: 'concepts' }], ['2027-05-10', 'mark', { subject: 'Physics', grade: 'C' }], ['2027-06-10', 'predicted', { ...all('B'), Physics: 'C' }]],
    expect: v => { assert.ok(v.filter(x => x.today > '2027-06-10' && x.today < '2027-08-01').some(x => /ambitious/.test(x.summary)), 'the summary follows'); assert.ok(v.filter(x => x.today > '2027-01-10').filter(x => x.now.some((/** @type {any} */ c) => /review|fix|decide|keep|term/.test(c.key))).length >= 3, 'support keeps going'); } },
  { name: 'misses a registration deadline', from: '2027-05-01', to: '2028-02-20', every: 14, does: 1, profile: { ...Y12, yearSetAt: '2027-05-01T08:00:00Z', predictedGrades: all('A*'), candidateFields: ['engineering'], testPlans: [{ id: 't1', test: 'ESAT', status: 'planned', targetDate: '' }] }, shortlist: ['uk-engineering-cambridge'],
    outcomes: { 'test-book': 'waiting' }, answers: id => (id.startsWith('registered:') || id.startsWith('sat:') ? 'no' : ANSWER(id)),
    expect: v => {
      const asked = v.find(x => x.questions.some((/** @type {string} */ q) => q.startsWith('registered:')));
      assert.ok(asked && asked.today >= '2027-10-01', 'asks once registration has closed');
      const after = v.filter(x => x.today > asked.today);
      assert.ok(saw(v, 'test-late', asked.today), 'finds out what is still possible');
      assert.ok(after.some(x => x.now.some((/** @type {any} */ c) => c.key.startsWith('without:'))), 'then a course that doesn’t need it');
      assert.ok(after.every(x => !OPEN(x).includes('test-book')), 'never “register” again');
    } },
  { name: 'changes entry year', from: '2027-03-01', to: '2028-12-15', every: 21, does: 1, profile: { ...Y12, yearSetAt: '2027-03-01T08:00:00Z', predictedGrades: all('B'), candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], events: [['2027-10-20', 'entry', 2029]],
    expect: v => { const after = v.filter(x => x.today > '2027-10-20'); assert.ok(after.every(x => x.entryYear === 2029)); assert.doesNotMatch(JSON.stringify(after.map(x => x.now)), /2028 entry/); assert.ok(saw(after, 'submit', '2028-09-15'), 'the new year has its own application'); } },
  { name: 'applies in several countries', from: '2027-05-01', to: '2028-09-01', every: 14, does: 2, profile: { ...Y12, yearSetAt: '2027-05-01T08:00:00Z', predictedGrades: all('A*'), candidateFields: ['cs'], testPlans: [{ id: 't1', test: 'SAT', status: 'planned', targetDate: '2027-10-02' }] }, shortlist: ['uk-cs-oxford', 'us-cs-mit', 'hk-cs-hku'],
    answers: id => (id.startsWith('heard:us') ? 'rejected' : id.startsWith('heard:') ? 'offer' : ANSWER(id)),
    expect: (v, end) => { const sends = new Set(v.flatMap(x => x.now.flatMap((/** @type {any} */ c) => c.tasks.filter((/** @type {any} */ t) => t.type === 'submit').map((/** @type {any} */ t) => t.text)))); assert.ok(sends.size >= 3, `each country has its own step: ${[...sends]}`); assert.ok(saw(v, 'compare-offers'), 'offers are compared'); assert.equal(end.journey.applications['us-cs-mit'].decision, 'rejected'); } },
  { name: 'starts at 14, 36 months', from: '2026-12-22', to: '2029-12-20', every: 35, does: 1, profile: { yearGroup: 'Year 10 or below', yearsUntilApplication: 3, entryYear: 2030, subjects: [], stage: 'exploring' }, events: [['2027-09-20', 'profile', { subjects: MATHS, candidateFields: ['engineering'] }], ['2028-03-01', 'save', 'uk-electrical-imperial'], ['2028-10-01', 'predicted', all('B')]],
    expect: v => { assert.ok(!v.filter(x => x.today < '2028-09-01').some(x => OPEN(x).some((/** @type {string} */ t) => ['test-book', 'draft', 'submit', 'reference'].includes(t))), 'no application work years early'); assert.ok(new Set(v.map(x => x.phase)).size >= 4, 'the phase moves on'); assert.ok(saw(v, 'activity', '', '2027-06-30') && saw(v, 'submit', '2029-09-01')); } },
  { name: 'never adds a grade, 16 months', from: '2027-04-12', to: '2028-08-20', every: 28, does: 2, profile: { yearGroup: 'Year 11', yearsUntilApplication: 2, entryYear: 2029, candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { 'log-grade': '' },
    expect: v => { assert.doesNotMatch(v.map(x => x.summary).join(), /ambitious|meet what/, 'no verdict without grades'); assert.match(v[v.length - 1].summary, /predicted/, 'and it says what is missing'); } },
  { name: 'never answers a question', from: '2026-12-22', to: '2027-09-25', every: 21, does: 2, profile: { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'], outcomes: { submit: '' }, answers: () => '',
    expect: v => {
      const later = v.filter(x => x.today > '2027-02-20');
      const inExams = (/** @type {any} */ x) => x.today >= '2027-05-01' && x.today <= '2027-06-30';
      assert.ok(later.every(x => inExams(x) === !x.questions.some((/** @type {string} */ q) => q.startsWith('applied'))), 'the question stays, and is put off during exams');
      assert.ok(later.every(x => !/applied to|offer|started university/.test(x.summary)), 'nothing is assumed');
      // One unanswered question holds up only what depends on it.
      journey(v, [
        ['2027-02-02', '2027-04-30', { phase: 'wait', next: 'answers', step: ['exam-plan', 'exam-check', 'exam-dates', 'late-options'] }],
        ['2027-05-01', '2027-06-30', { phase: 'results', next: 'exams', step: ['results-check'], not: ['late-options', 'practice'] }],
        ['2027-07-01', '2027-08-31', { next: 'results', step: ['results-plan'] }]]);
      assert.ok(v.filter(x => x.today > '2027-05-01' && !x.now.length).every(x => ['on-track', 'external', 'information'].includes(x.quiet.kind)));
    } },
  { name: 'application year to enrolment', from: '2026-12-22', to: '2027-10-10', every: 21, does: 2, profile: { yearGroup: 'Year 13', yearsUntilApplication: 0, entryYear: 2027, stage: 'applying', predictedGrades: all('A'), candidateFields: ['maths'] }, shortlist: ['uk-maths-durham', 'uk-electrical-imperial'],
    expect: v => { assert.ok(!v.filter(x => x.today > '2027-02-01').some(x => OPEN(x).includes('date-check')), 'no closing-date checks after it closed'); for (const t of ['offer-conditions', 'exam-plan', 'results-check', 'enrol']) assert.ok(saw(v, t), t); assert.ok(v.every(x => x.entryYear === 2027), 'the entry year doesn’t roll over'); } },
  { name: 'IB, waits for people', from: '2026-12-22', to: '2028-01-20', every: 14, does: 1, profile: { ...Y12, yearGroup: 'IB Year 1', qualificationSystem: 'IB', subjects: ['Mathematics: Analysis and Approaches HL', 'Physics HL', 'Chemistry HL'], predictedGrades: '36', candidateFields: ['engineering'] }, shortlist: ['uk-electrical-imperial'], outcomes: { meeting: 'waiting', reference: 'waiting' },
    expect: v => assert.ok(v.some(x => x.waiting.length), 'what they wait for stays in view') },
];

simulate('counselling over time', STUDENTS);
