// @ts-check
/* Coverage copy (course count, destination countries, verification counts)
 * in app.html, index.html and llms.txt — derived from the data, never typed.
 * Verification counts come from the row statuses in the current cycle file
 * (data/requirements/<cycle>.js), not from courseRequirements.js.
 * `npm run sync-copy` rewrites the strings; tests/coverage-copy.test.mjs
 * fails if any of them disagrees with the data. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, loadCourses, loadConfig, loadCycle } from './requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {typeof import('../../requirements-view.js')} */
const view = require('../../requirements-view.js');
/** @type {typeof import('../../requirement-records.js')} */
const Records = require('../../requirement-records.js');

// Display order and names: the country filter's order (main.js COUNTRY_LABELS).
const COUNTRY_NAMES = /** @type {Record<string, string>} */ ({ UK: 'UK', US: 'US', CA: 'Canada', SG: 'Singapore', HK: 'Hong Kong', IE: 'Ireland', ES: 'Spain' });

/**
 * Verification counts from the current cycle's row statuses. A course is
 * fully verified only when none of its rows is partial or unverified
 * (requirements-view.js courseVerificationStatus, which the course cards
 * use too). A course can have both partial and unverified rows.
 */
export function verificationFacts() {
  const config = loadConfig();
  const cycle = loadCycle(config.currentCycle);
  // Each course's typed records (requirement-records.js), as the cards read them.
  const perCourse = Object.keys(cycle.courses).map(id => Records.recordsFor({ config, cycle, course: { id } }));
  const has = (/** @type {any[]} */ rs, /** @type {string} */ s) => rs.some(r => Records.displayStatus(r) === s);
  return {
    cycle: config.currentCycle,
    fullyVerified: perCourse.filter(rs => view.courseVerificationStatus(rs) === 'verified').length,
    withPartial: perCourse.filter(rs => has(rs, 'needs-review')).length,
    withUnverified: perCourse.filter(rs => has(rs, 'unverified')).length,
  };
}

/**
 * The homepage Engineering hook, recomputed from the data: how many
 * engineering courses name Maths as an essential subject, overall and in
 * the UK. "Without Maths" means no Mathematics_* tag in essential[] — for
 * the US courses that is because holistic admissions names no essential
 * subjects at all, which the homepage copy has to say out loud.
 * @param {any[]} courses
 */
export function engineeringFacts(courses = loadCourses()) {
  const eng = courses.filter(c => c.category === 'engineering');
  const withoutMaths = eng.filter(c => !(c.requirements?.essential ?? []).some((/** @type {string} */ s) => s.startsWith('Mathematics')));
  const uk = eng.filter(c => c.country === 'UK');
  return {
    total: eng.length,
    withoutMaths: withoutMaths.length,
    withoutMathsCountries: [...new Set(withoutMaths.map(c => c.country))],
    ukTotal: uk.length,
    ukWithoutMaths: uk.filter(c => withoutMaths.includes(c)).length,
  };
}

/**
 * Two course records are one course when the university, name and degree
 * match: a course listed under two fields has a record under each.
 * @param {{university: string, name: string, degreeLevel?: string | null}} c
 */
export const courseKey = c => JSON.stringify([c.university, c.name, c.degreeLevel ?? '']);

/**
 * THE count behind every "N courses" on the site: distinct courses, so a
 * course listed under two fields counts once. The landing page, the
 * Check my subjects page, llms.txt and the generated university pages all
 * read it. (Course pages are counted by the page build: "N course pages".)
 * @param {Array<{university: string, name: string, degreeLevel?: string | null}>} courses
 */
export function distinctCourseCount(courses) {
  return new Set(courses.map(courseKey)).size;
}

/** Facts read from data/courseRequirements.js and the current cycle file. */
export function coverageFacts() {
  const courses = loadCourses();
  const present = new Set(courses.map(c => c.country));
  const countries = Object.keys(COUNTRY_NAMES).filter(k => present.has(k)).map(k => COUNTRY_NAMES[k]);
  const unknown = [...present].filter(k => !(k in COUNTRY_NAMES));
  if (unknown.length) throw new Error(`coverage-copy: no display name for country code(s) ${unknown.join(', ')}`);
  const v = verificationFacts();
  return { total: distinctCourseCount(courses), records: courses.length, countries, engineering: engineeringFacts(courses), ...v };
}

const LABELLED = 'Every requirement is labelled verified, partly verified or not yet checked.';
const SHOWN = 'Every requirement shows whether it has been checked against the university&rsquo;s own page.';

/** "A, B and C" / "A, B &amp; C". @param {string[]} xs @param {string} and */
const list = (xs, and) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}`;

/** Each managed string: file, a pattern that finds it whatever its current numbers/countries, and its text from the data. */
export function managedStrings(f = coverageFacts()) {
  const e = f.engineering;
  const hookNote = e.withoutMaths > 0 && e.withoutMathsCountries.length === 1 && e.withoutMathsCountries[0] === 'US'
    ? `Across all ${e.total} engineering courses, the only ones left without Maths are ${e.withoutMaths} holistic US courses, which name no essential subjects.`
    : `Across all ${e.total} engineering courses, ${e.withoutMaths} name no Maths as an essential subject.`;
  return [
    { file: 'app.html', re: /Covers [^·]*? &middot; \d+ courses/, text: `Covers ${list(f.countries, '&amp;')} &middot; ${f.total} courses` },
    // meta description, og:description and JSON-LD
    { file: 'index.html', re: /\d+ courses\. Every requirement is labelled verified, partly verified or not yet checked\./g, text: `${f.total} courses. ${LABELLED}` },
    // the Check my subjects page's meta description and og:description
    { file: 'app.html', re: /\d+ courses\. Every requirement is labelled verified, partly verified or not yet checked\./g, text: `${f.total} courses. ${LABELLED}` },
    // the hero paragraph
    { file: 'index.html', re: /across \d+ courses\. Every requirement shows whether it has been checked against the university&rsquo;s own page\./, text: `across ${f.total} courses. ${SHOWN}` },
    { file: 'index.html', re: /<p class="small">\d+ courses</, text: `<p class="small">${f.total} courses<` },
    // the About panels: the labelling claim, never "every requirement is checked"
    { file: 'index.html', re: /keeps your data on your device\. (?:Every university requirement is checked against an official source\.|Every requirement is labelled verified, partly verified or not yet checked\.)/, text: `keeps your data on your device. ${LABELLED}` },
    { file: 'app.html', re: /keeps your data on your device\. (?:Every university requirement is checked against an official source\.|Every requirement is labelled verified, partly verified or not yet checked\.)/, text: `keeps your data on your device. ${LABELLED}` },
    // the trust section headline claim
    { file: 'index.html', re: /<strong>Every requirement (?:is checked against the university's own admissions page|is labelled verified, partly verified or not yet checked)\.<\/strong>/, text: `<strong>${LABELLED}</strong>` },
    // the Engineering hook and its caveat, recomputed from essential[]
    { file: 'index.html', re: /<span class="step__example">Without Maths:[^<]*<\/span>(?:\s*<p class="step__desc step__note">[^<]*<\/p>)?/, text: `<span class="step__example">Without Maths: UK Engineering ${e.ukTotal} → ${e.ukWithoutMaths}</span>\n        <p class="step__desc step__note">${hookNote}</p>` },
    { file: 'llms.txt', re: /- Universities in the [^\n]*\./, text: `- Universities in the ${list(f.countries, 'and')}.` },
    { file: 'llms.txt', re: /- (?:Every course requirement is checked against an official university source\. Each record carries the source URL and the date it was checked\.|Every requirement is labelled verified, partly verified or not yet checked\.[^\n]*)/, text: `- ${LABELLED} Checked requirements carry the official source URL and the date they were checked; not-yet-checked ones are marked as such rather than presented as confirmed.` },
    { file: 'llms.txt', re: /The dataset holds \d+ course records[^\n]*?\(counted from the entries in data\/courseRequirements\.js\)\./, text: `The dataset holds ${f.records} course records for ${f.total} courses: a course listed under two fields has a record under each (counted from the entries in data/courseRequirements.js).` },
    { file: 'llms.txt', re: /of the \d+ records, \d+ are fully verified, [^\n]*?\(counted from the row statuses in data\/requirements\/\d+\.js\)/, text: `of the ${f.records} records, ${f.fullyVerified} are fully verified, ${f.withPartial} have at least one partly verified requirement and ${f.withUnverified} have at least one requirement not yet checked; a record can be in both of the last two groups (counted from the row statuses in data/requirements/${f.cycle}.js)` },
  ];
}

/** Rewrite (write=true) or check every managed string. Returns the strings that differ. */
export function syncCoverageCopy(write = false) {
  const stale = [];
  for (const m of managedStrings()) {
    const p = path.join(ROOT, m.file);
    const src = fs.readFileSync(p, 'utf8');
    const found = src.match(m.re);
    if (!found) throw new Error(`coverage-copy: pattern not found in ${m.file}: ${m.re}`);
    if (found.some(x => x !== m.text)) {
      stale.push({ file: m.file, was: found[0], now: m.text });
      if (write) fs.writeFileSync(p, src.replace(m.re, m.text));
    }
  }
  return stale;
}
