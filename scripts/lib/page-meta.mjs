// @ts-check
/* Titles and descriptions of the generated pages, as search results and link previews show them.
 *
 * A snippet can be cut anywhere, and it can't carry the page's caveats. So a grade or a subject is quoted only from a
 * fully verified record, an indicative level or a published minimum says that it is one, and what is only partly
 * verified or not checked is named without its value. Length is a guide, not a limit: a course's degree and entry year
 * are never dropped to save space. Pure. */
import { headline, requiredTests } from './public-pages.mjs';
import { displayName, scoreOf, shown } from './course-pages.mjs';
import { MORE, subjectLine } from './subject-lines.mjs';

/** @typedef {import('./course-pages.mjs').Model} Model */

// What students call them. A university that isn't here keeps its name (a UK "University of X" loses its first two words).
const SHORT = /** @type {Record<string, string>} */ ({
  'London School of Economics': 'LSE', 'University College London': 'UCL', 'Imperial College London': 'Imperial', 'Durham University': 'Durham', 'King\'s College London': 'King’s College London',
  'University of Hong Kong': 'HKU', 'Chinese University of Hong Kong': 'CUHK', 'Hong Kong Polytechnic University': 'PolyU', 'City University of Hong Kong': 'CityUHK',
  'National University of Singapore': 'NUS', 'Nanyang Technological University': 'NTU Singapore', 'Singapore Management University': 'SMU Singapore', 'Singapore University of Technology & Design': 'SUTD',
  'University of British Columbia': 'UBC', 'University of Southern California': 'USC', 'University of Illinois Urbana-Champaign': 'UIUC', 'Washington University in St. Louis': 'WashU',
});
/** @param {{university: string, country: string}} c */
export const shortUniversity = c => SHORT[c.university] ?? (c.country === 'UK' ? c.university.replace(/^University of /, '') : c.university);
/** "the University of Bath", "LSE", "Durham University". @param {string} name */
export const withThe = name => (/^(University of|London School|National University|Chinese University|Hong Kong Polytechnic|Singapore University)/.test(name) ? `the ${name}` : name);
const year = (/** @type {Model} */ m) => m.cycleLabel.replace(/ entry$/, '');
const and = (/** @type {string[]} */ l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/** @param {Model} model @param {any} course */
export const courseTitle = (model, course) => `${displayName(model, course)} at ${shortUniversity(course)}: ${year(model)} entry requirements`;

/** @param {Model} model @param {any} course */
export function courseDescription(model, course) {
  const at = (/** @type {string} */ id) => model.recordOf(course, id), is = (/** @type {any} */ r) => (r ? shown(r) : 'unverified');
  const facts = headline(model, course), quals = /** @type {const} */ ([['aLevel', 'A-Level'], ['ib', 'IB']]);
  const build = (/** @type {number} */ detail) => {
    /** @type {string[]} */ const said = [], /** @type {string[]} */ partly = [], /** @type {string[]} */ waiting = [];
    let rules = false, soft = false;   // soft: a rule is named that isn't fully verified
    for (const [i, [id, label]] of quals.entries()) {
      const r = at(id), s = is(r), score = scoreOf(r), line = subjectLine(r, { ib: id === 'ib' }).replace(`; ${MORE}`, () => { rules = true; return ''; });
      if (s === 'unverified') { if (course.country !== 'US') waiting.push(label); continue; }
      if (s === 'partial') { if (score || line) partly.push(label); continue; }
      if (s !== 'verified' || !(score || line)) continue;
      const show = line && i < detail;
      if (line && !show) rules = true;
      if (!score && !show) continue;
      said.push(score ? `${label} ${score}${show ? ` with ${line.replace(/^(One|Two|Three|Any|Either) /, m => m.toLowerCase())}` : ''}` : `${label}: ${line}`);
    }
    for (const f of facts.rest) {
      if (f.label === 'Admissions test') continue;
      if (is(f.record) === 'verified' && !/hasn’t checked/.test(f.value)) said.push(f.label === 'Subjects' ? f.value.replace(/[.;].*$/, '').replace(/ \(“n\/a”\)/, '').replace(/^N/, 'n') : f.label === 'SAT / ACT' ? f.value : `required subjects: ${f.value.replace(/[.;]$/, '')}`);
      else if (is(f.record) !== 'verified' && !/^No/.test(f.value)) rules = soft = true;
    }
    const tests = requiredTests(at('admissionsTests'));
    if (tests.length) said.push(`${and(tests)} required${is(at('admissionsTests')) === 'partial' ? ' (partly verified)' : ''}`);
    const pre = at('subjectPrerequisites');
    if (is(pre) !== 'unverified' && /^Required/.test(String(pre?.entry?.items?.[0] ?? '')) && !said.some(x => / with |: /.test(x))) { rules = true; soft ||= is(pre) !== 'verified'; }
    const name = `${displayName(model, course)} at ${withThe(course.university)}, ${model.cycleLabel}`;
    if (!said.length && !partly.length) return `${name}: what it asks for, what Altiora has checked and what it hasn’t, with a link to each official source.`;
    const tail = [rules ? 'Subject rules apply.' : '', partly.length ? `${and(partly)} requirements partly verified.` : '', waiting.length ? `${and(waiting)} not checked yet.` : '', partly.length || waiting.length || soft ? 'Official sources linked.' : 'Checked on official pages, with links.'].filter(Boolean).join(' ');
    return `${name}${said.length ? `: ${said.join('; ')}` : ''}. ${tail}`;
  };
  return [2, 1, 0].map(build).find(d => d.length <= 200) ?? build(0);
}

/** @param {Model} model @param {{name: string}} uni @param {number} count @param {string[]} columns  the qualifications the page has figures for */
export const universityMeta = (model, uni, count, columns) => ({
  title: `${uni.name}: ${year(model)} entry requirements by course`,
  description: `${count === 1 ? 'What 1 course' : `What ${count} courses`} at ${withThe(uni.name)} ${count === 1 ? 'asks' : 'ask'} for, ${model.cycleLabel}${columns.length ? `: ${and(columns)} grades and subjects${count === 1 ? '' : ' side by side'}` : ''}. Each course says how far it has been checked and links to the official source.`,
});

/** @param {any} fp @param {string} intro  whole sentences from the guide */
export const fieldMeta = (fp, intro) => ({ title: `${fp.name}: what the degree is really like · Altiora`, description: intro });
