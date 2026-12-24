/* Phase 6A prototype: checks the list of fields against the UK and US classifications, the school subjects and the checked courses.
 *   node prototype/phase-6a/taxonomy-check.mjs            run the checks
 *   node prototype/phase-6a/taxonomy-check.mjs --write    also rewrite prototype/phase-6a/taxonomy.md
 * classification.json holds titles copied from CAH version 1 (Office for Students, W22-36HE Annex B) and CIP 2020 (NCES). */
import fs from 'node:fs';
import vm from 'node:vm';

const box = { encodeURIComponent, console }; box.globalThis = box; box.window = box; vm.createContext(box);
const run = (f, tail = '') => vm.runInContext(fs.readFileSync(f, 'utf8') + tail, box);
run('data/courseRequirements.js', ';globalThis.__c = courses'); run('data/qualificationMappings.js', ';globalThis.__q = qualificationMappings'); run('prototype/phase-6a/ideas.js');
const I = box.IDEAS, { cah, cip } = JSON.parse(fs.readFileSync('prototype/phase-6a/classification.json', 'utf8')), all = [...new Map(box.__c.map(c => [`${c.university}|${c.name}`, c])).values()];
let failed = 0;
const check = (bad, name, more = '') => { if (bad.length) failed += 1; console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name}${more ? `: ${more}` : ''}${bad.length ? ` ${bad.join(', ')}` : ''}`); };
const ids = I.list.map(i => i.id), likes = I.LIKES.map(l => l[0]), every = i => I.every(i, all);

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
const counts = { own: I.list.filter(i => I.courses(i, all).own.length).length, any: I.list.filter(i => every(i).length).length };
console.log(`     ${counts.own} fields have their own checked courses, ${counts.any - counts.own} more are inside a wider checked degree, ${I.list.length - counts.any} have official searches only`);

if (process.argv.includes('--write')) {
  const like = k => I.LIKES.find(l => l[0] === k)[1], name = id => I.byId(id).name, uni = c => `${c.university}: ${c.name}`, lines = [];
  const entry = i => { const { own, joint, inside, alone: solo } = I.courses(i, all), wide = inside.filter(c => !own.includes(c)), some = l => `${l.slice(0, 4).map(uni).join('; ')}${l.length > 4 ? `; and ${l.length - 4} more` : ''}`;
    lines.push(`### ${i.parent ? `${name(i.parent)} › ` : ''}${i.name}`, '', i.line, '', `- You’d study: ${i.study}`, `- Interests: ${i.strong.map(like).join(', ')}${i.also.length ? `. Also: ${i.also.map(like).join(', ')}` : ''}`, `- Related school subjects: ${I.school(i).join(', ')}`, ...(i.later ? [`- In ${i.later[0]}: ${i.later[1].charAt(0).toLowerCase() + i.later[1].slice(1)}`] : []),
      ...(solo.length ? [`- Dedicated courses checked (${solo.length}): ${some(solo)}`] : []), ...(joint.length ? [`- Joint courses checked (${joint.length}): ${some(joint)}`] : []), ...(wide.length ? [`- Inside a wider degree (${wide.length}): ${wide.map(c => `${c.university}: “${I.INSIDE.find(([x]) => x === c.id)[1][i.id]}”`).join('; ')}`] : []),
      ...(solo.length + joint.length + wide.length ? [] : ['- No checked courses. Says so, and links to official searches']),
      `- Similar: ${i.near.map(name).join(', ')}`, `- UK: ${i.cah.map(c => `${cah[c]} (CAH${c})`).join(', ')}. US: ${i.cip.map(c => `${cip[c]} (CIP ${c})`).join(', ')}`, ''); };
  for (const a of I.areas) { lines.push(`## ${a.name}`, ''); a.fields.filter(i => !i.parent).forEach(i => { entry(i); a.fields.filter(k => k.parent === i.id).forEach(entry); }); a.fields.filter(i => i.parent && I.byId(i.parent).area !== a.id).forEach(entry); }
  const intro = fs.readFileSync('prototype/phase-6a/taxonomy-intro.md', 'utf8').replace('{{COUNTS}}', `${I.areas.length} broad areas, ${I.list.filter(i => !i.parent).length} subjects and ${I.list.filter(i => i.parent).length} specialisms`).replace('{{COVER}}', `${counts.own} fields have courses of their own, ${counts.any - counts.own} more appear inside a wider checked degree, and ${I.list.length - counts.any} have official searches only`)
    .replace('{{TREE}}', I.areas.map(a => `- **${a.name}**: ${a.fields.filter(i => !i.parent).map(i => { const kids = I.under(i); return i.name + (kids.length ? ` (${kids.map(k => k.name).join(', ')})` : ''); }).join('; ')}`).join('\n')).replace('{{LEFT}}', out.map(c => cah[c]).join('; '));
  fs.writeFileSync('prototype/phase-6a/taxonomy.md', `${intro}\n${lines.join('\n').trimEnd()}\n`);
}
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
