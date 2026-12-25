// @ts-nocheck
/* data/fields.js: the fields of study. Checked against the UK and US classifications, the school subjects and the courses.
 * fixtures/field-classification.json holds titles copied from CAH version 1 (Office for Students, W22-36HE Annex B) and CIP 2020 (NCES). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadCourses } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const I = require('../data/fields.js');
/** @type {any} */ const First = require('../first-questions.js');
/** @type {any} */ const { cah, cip } = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/field-classification.json`, 'utf8'));
/** @type {any[]} */ const all = [...new Map(loadCourses().map((/** @type {any} */ c) => [`${c.university}|${c.name}`, c])).values()];
/** @type {any} */ const box = { __q: vm.runInNewContext(`${fs.readFileSync(`${ROOT}/data/qualificationMappings.js`, 'utf8')};qualificationMappings`) };
const check = (/** @type {any[]} */ bad, /** @type {string} */ name) => test(name, () => assert.deepEqual([...bad], []));

test('the first screen offers the same interests, before this list has loaded', () => assert.deepEqual(First.LIKES, I.LIKES.map((/** @type {any} */ l) => [l[0], l[1]])));
const ids = I.list.map(i => i.id), likes = I.LIKES.map(l => l[0]);

check(ids.filter((x, k) => ids.indexOf(x) !== k), 'Every field appears once', `${I.areas.length} areas, ${I.list.filter(i => !i.parent).length} subjects, ${I.list.filter(i => i.parent).length} specialisms`);
check(I.list.filter(i => i.parent && (!I.byId(i.parent) || I.byId(i.parent).parent)).map(i => i.id), 'Every specialism sits under a subject, never under another specialism');
check(I.list.filter(i => !i.cah.length || !i.cip.length || i.cah.some(c => !cah[c]) || i.cip.some(c => !cip[c])).map(i => i.id), 'Every field has a real UK and US classification code');
// Groups the list leaves out on purpose: residual headings, and narrow professional or regional ones. Each is listed in the document.
const used = new Set(I.list.flatMap(i => i.cah)), out = Object.keys(cah).filter(c => !used.has(c));
const LEFT = /non-specific|^others in|nursing|others|medicine by specialism|polymers|minerals|maritime|naval|complementary|Welsh|Gaelic|specific authors|information services|health studies|psychology and health|forestry|beverage|heritage|personal development|publishing|cultural studies|combined|hair and beauty/i;
check(out.filter(c => !LEFT.test(cah[c])).map(c => cah[c]), 'Every UK subject group is covered or left out for a stated reason', `${used.size} of ${Object.keys(cah).length} covered`);
check([...new Set(I.list.flatMap(i => [...i.near, ...i.strong, ...i.also]))].filter(x => !ids.includes(x) && !likes.includes(x)), 'Every related field and interest exists');
check(I.list.filter(i => !i.strong.length).map(i => i.id), 'Every field can be reached from an interest', I.LIKES.map(([k]) => I.list.filter(i => i.strong.includes(k) || i.also.includes(k)).length).join('/'));
check(I.list.filter(i => { const near = new Set(i.near.map(n => I.byId(n).area)); near.delete(i.area); return !near.size; }).map(i => i.id), 'Every field leads to at least one in another area');
check(Object.entries(I.SUBJECTS).filter(([, [, r]]) => !Object.values(box.__q).some(q => Object.keys(q.subjects).some(s => r.test(s)))).map(([k]) => k), 'Every related school subject is one Altiora knows');
check(all.filter(c => !I.byId(I.home(c))).map(c => c.id), 'Every checked course has one home field', `${all.length} courses`);
check(I.INSIDE.filter(([c, f]) => !all.some(x => x.id === c) || Object.keys(f).some(k => !ids.includes(k))).map(([c]) => c).concat(Object.entries(I.JOINT).filter(([c, f]) => !all.some(x => x.id === c) || f.split(' ').some(k => !ids.includes(k))).map(([c]) => c)), 'Every joint or wider degree names a real course and field', `${I.INSIDE.reduce((k, [, f]) => k + Object.keys(f).length, 0)} branches at ${I.INSIDE.length} universities`);
check(I.list.filter(i => i.line.length > 125 || !/\.$/.test(i.line) || /passion|exciting|unlock|dive|journey|world-class|—/i.test(i.line)).map(i => `${i.id} ${i.line.length}`), 'Every description is short and plain', `longest ${Math.max(...I.list.map(i => i.line.length))} characters`);
// An interest or a subject orders fields. It never removes one.
const L = likes.flatMap((a, k) => [[a], ...likes.slice(k + 1).map(b => [a, b])]), lost = L.filter(l => { const r = I.rank(l, []), p = I.pick(r); return r.some(x => !x.liked.length) || p.top.length + p.wider.length + p.rest.length !== r.length || p.top.length < 4 || !p.wider.length; });
check(lost.map(l => l.join('+')), 'Every interest, and every pair of interests, gives first ideas and wider ones', `${L.length} tried`);
// The order a student sees, fixed here so a later edit can't quietly bring back a list led by variety instead of relevance.
const EXPECT = { ma: 'mathematics statistics economics physics', wo: 'mechanical electrical civil engineering', co: 'cs software-engineering ai cybersecurity data-science', sc: 'biology chemistry physics', he: 'medicine nursing sport-science physiotherapy', ca: 'nursing medicine teaching social-work', mi: 'psychology neuroscience philosophy', so: 'history politics sociology law',
  mo: 'business economics finance accounting marketing', wr: 'english law history journalism', la: 'languages linguistics', de: 'graphic-design architecture product-design fine-art', mu: 'music drama dance music-technology', na: 'biology environment zoology geography' };
const PAIRS = { 'co mi': 'cognitive-science cs psychology ai', 'ma mo': 'economics finance actuarial', 'he ca': 'medicine nursing physiotherapy', 'sc he': 'biomedical-sciences biology medicine', 'wo de': 'product-design mechanical architecture', 'so wr': 'history law politics', 'la so': 'international-relations area-studies', 'mu co': 'music-technology', 'wr la': 'english languages', 'mi ca': 'psychology nursing', 'na he': 'biology veterinary medicine', 'mi wr': 'philosophy psychology english' };
const firsts = (l, k) => I.pick(I.rank(l, [])).top.slice(0, k).map(x => x.i.id);
check([...Object.entries(EXPECT), ...Object.entries(PAIRS)].filter(([l, w]) => { const got = firsts(l.split(' '), 6), want = w.split(' '); return l.includes(' ') ? want.some(x => !got.includes(x)) : want.some((x, k) => got[k] !== x); }).map(([l]) => `${l}: ${firsts(l.split(' '), 6).join(' ')}`), 'Each interest leads with its closest fields, and pairs with what they share', `${Object.keys(EXPECT).length} interests, ${Object.keys(PAIRS).length} pairs`);
check(I.list.filter(i => { const c = I.courses(i, all); return c.alone.some(x => c.joint.includes(x)); }).map(i => i.id), 'No course is both a dedicated and a joint degree in one field');
check(I.list.filter(i => !i.study || i.study.length > 75).map(i => i.id), 'Every field says what you would study', `longest ${Math.max(...I.list.map(i => i.study.length))} characters`);
