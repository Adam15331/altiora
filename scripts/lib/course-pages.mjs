// @ts-check
/* Static, crawlable entry-requirements pages:
 *   courses/<course id>.html      one per course with at least one checked requirement
 *   courses/index.html            every course, by country and university
 *   universities/<slug>.html      one per university, its courses side by side
 *
 * Nothing here states a requirement. The course page embeds the same
 * "Entry requirements" panel the app shows, rendered by requirements-view.js
 * from the current cycle file, so a page says exactly what a course card
 * says: each value with its verification status, date and official source.
 * A course whose requirements are all unverified gets no page — it would
 * only say "not verified" — and is listed, unlinked, on its university page.
 * A course listed under two fields gets one page, not two copies.
 *
 * Free-text fields the engine holds without a per-statement source
 * (course.notes, universityContext.notes, university profile prose) are
 * deliberately not rendered.
 *
 * Pure: data in, HTML out. scripts/build-course-pages.mjs does the I/O. */
import { createRequire } from 'node:module';
import { courseKey } from './coverage-copy.mjs';
import { courseHtml, coursesHtml, universitiesHtml, universityHtml } from './public-pages.mjs';

const require = createRequire(import.meta.url);
/** @type {typeof import('../../requirements-view.js')} */
const view = require('../../requirements-view.js');
/** @type {typeof import('../../requirement-records.js')} */
const Records = require('../../requirement-records.js');
/** @type {typeof import('../../first-questions.js')} */
const First = require('../../first-questions.js');

// Display order and names: the app's country filter (main.js COUNTRY_LABELS).
export const COUNTRY_NAMES = /** @type {Record<string, string>} */ ({ UK: 'UK', US: 'US', CA: 'Canada', SG: 'Singapore', HK: 'Hong Kong', IE: 'Ireland', ES: 'Spain' });

/** The page's address and the link into Altiora (?university=) use the same words. */
export const universitySlug = First.universitySlug;

/**
 * A course gets a page when at least one requirement record has been checked.
 * @param {import('../../requirement-records.js').RequirementRecord[] | Record<string, any> | null | undefined} records
 */
export function hasPage(records) {
  return view.asRecords(records).some(r => Records.displayStatus(r) !== 'unverified');
}

/** Same rule as the app's courseOfficialUrl(): only a live http(s) source. @param {any} course */
export function officialUrl(course) {
  const src = course.verification?.source;
  const ok = (course.verification?.sourceStatus ?? 'ok') === 'ok';
  return (typeof src === 'string' && /^https?:\/\//i.test(src) && ok) ? src : null;
}

/** @typedef {import('../../requirement-records.js').RequirementRecord} RequirementRecord */
/** The row status a record is shown with. @param {RequirementRecord | null | undefined} r */
export const shown = r => Records.ROW_FROM_STATUS[Records.displayStatus(r)];

/** Grades / points held on a checked qualification record, or null. @param {RequirementRecord | null | undefined} r */
export function scoreOf(r) {
  const entry = r?.entry;
  if (!entry || shown(r) === 'unverified' || shown(r) === 'notApplicable') return null;
  // A lower boundary is never shown as an offer, or a record's first degree as its only one.
  const e = /** @type {any} */ (entry), levels = e.boundary?.levels, of = (/** @type {any} */ d) => d.typicalOffer ?? `${d.overallScore} points`;
  if (levels) return `${levels.length > 1 ? `${levels[0].need} to ` : ''}${levels.at(-1).need}${entry.overallScore != null ? ' points' : ''} (indicative${levels.length > 1 ? ', by programme' : ''})`;
  if (e.otherDegree) return `${of(e)} (${e.degree.name}), ${of(e.otherDegree)} (${e.otherDegree.degree.name})`;
  if (entry.typicalOffer) return String(entry.typicalOffer);
  if (entry.overallScore != null) return `${entry.overallScore} points`;
  return null;
}

/**
 * Everything the pages are built from, grouped and validated.
 * @param {object} d
 * @param {any[]} d.courses
 * @param {{cycle: string, label: string, courses: Record<string, any>}} d.cycle
 * @param {import('../../data/requirements/config.js').RequirementsConfig} d.config
 * @param {Record<string, {name: string}>} d.fieldProfiles
 * @param {Record<string, any>} [d.universityProfiles]
 */
export function buildModel({ courses, cycle, config, fieldProfiles, universityProfiles = {} }) {
  const cycleInfo = config.cycles[config.currentCycle];
  const cycleLabel = cycleInfo?.label ?? `${config.currentCycle} entry`;
  /** @type {Map<string, {name: string, slug: string, country: string, courses: any[], websiteUrl: string | null}>} */
  const universities = new Map();
  const slugs = new Map();
  const ids = new Set();
  for (const course of courses) {
    if (!/^[a-z0-9-]+$/.test(course.id)) throw new Error(`Course id "${course.id}" is not safe as a file name.`);
    if (ids.has(course.id)) throw new Error(`Duplicate course id "${course.id}".`);
    ids.add(course.id);
    if (!cycle.courses[course.id]) throw new Error(`No ${config.currentCycle} requirements record for "${course.id}".`);
    if (!fieldProfiles[course.category]) throw new Error(`Course "${course.id}" has unknown field "${course.category}".`);
    let uni = universities.get(course.university);
    if (!uni) {
      const slug = universitySlug(course.university);
      if (!slug) throw new Error(`University "${course.university}" has no usable slug.`);
      if (slugs.has(slug)) throw new Error(`Universities "${slugs.get(slug)}" and "${course.university}" share the slug "${slug}".`);
      slugs.set(slug, course.university);
      const site = universityProfiles[course.university]?.websiteUrl;
      uni = { name: course.university, slug, country: course.country, courses: [], websiteUrl: typeof site === 'string' && /^https:\/\//i.test(site) ? site : null };
      universities.set(course.university, uni);
    }
    uni.courses.push(course);
  }
  /** The course's typed requirement records (requirement-records.js). @param {any} course */
  const records = course => Records.recordsFor({ config, cycle, course });
  /** One category's record. @param {any} course @param {string} id */
  const recordOf = (course, id) => records(course).find(r => r.category === id) ?? null;
  // One course can be listed under two fields (two ids, same university,
  // name and degree). It gets one page, under the first id.
  /** @type {Map<string, any>} */
  const firstListing = new Map();
  for (const c of courses) {
    const key = courseKey(c);
    if (!firstListing.has(key)) firstListing.set(key, c);
  }
  const primary = (/** @type {any} */ course) => firstListing.get(courseKey(course));
  /** The course whose page shows this course, or null when there is none. */
  const pageOf = (/** @type {any} */ course) => (hasPage(records(primary(course))) ? primary(course) : null);
  const paged = courses.filter(c => pageOf(c) === c);
  // A university page needs at least one course page to link to.
  const pagedUniversities = [...universities.values()].filter(u => u.courses.some(c => pageOf(c)));
  return {
    courses, paged, records, recordOf, primary, pageOf, config, cycleLabel,
    applicationPeriod: cycleInfo?.applicationPeriod ?? null,
    fieldProfiles, universities, pagedUniversities,
  };
}
/** @typedef {ReturnType<typeof buildModel>} Model */

/** Two courses at one university can share a name; the degree tells them apart. @param {Model} model @param {any} course */
export function displayName(model, course) {
  const clash = model.universities.get(course.university)?.courses.some(c => c.name === course.name && model.primary(c) !== model.primary(course));
  return clash && course.degreeLevel ? `${course.name} (${course.degreeLevel})` : course.name;
}

/** @param {Model} model @param {any} course */
export function courseTitle(model, course) {
  return `${displayName(model, course)} at ${course.university}: entry requirements, ${model.cycleLabel} · Altiora`;
}

/**
 * Meta description. Quotes a grade only from a fully verified row — a search
 * snippet cannot carry a "partly verified" caveat the way the page does.
 * @param {Model} model @param {any} course
 */
export function courseDescription(model, course) {
  const bits = [];
  for (const cat of model.config.categories.filter(c => c.kind === 'qualification')) {
    const r = model.recordOf(course, cat.id);
    const score = shown(r) === 'verified' ? scoreOf(r) : null;
    if (score) bits.push(`${cat.label.replace(/ requirements$/, '')} ${score}`);
  }
  return `Entry requirements for ${displayName(model, course)} at ${course.university}, ${model.cycleLabel}` +
    `${bits.length ? `: ${bits.join(', ')}` : ''}. ` +
    'Each requirement is labelled verified, partly verified or not verified, with the date it was checked and a link to the official source.';
}

/** @param {Array<{name: string, url: string}>} trail */
export const breadcrumbs = trail => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: t.url })),
});

/**
 * Every generated file, in memory: directory → (file name → HTML).
 * @param {Model} model
 * @param {{pieces: ReturnType<typeof import('./site-pages.mjs').appPieces>}} env
 */
export function buildAll(model, env) {
  const coursePages = new Map([['index.html', coursesHtml(model, env)]]);
  for (const c of model.paged) coursePages.set(`${c.id}.html`, courseHtml(model, c, env));
  const universityPages = new Map([['index.html', universitiesHtml(model, env)]]);
  for (const u of model.pagedUniversities) universityPages.set(`${u.slug}.html`, universityHtml(model, u, env));
  return { courses: coursePages, universities: universityPages };
}
