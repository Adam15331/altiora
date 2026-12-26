// @ts-check
/* The one sitemap writer, shared by build-field-pages.mjs, build-course-pages.mjs and build-info-pages.mjs.
 * Each calls writeSitemap() last, so the sitemap is complete whichever one ran.
 *
 * <lastmod> is the day what the page says last changed, not the day someone checked it or the design moved:
 *   courses/<id>.html            the course's requirements changed (a value, a condition, a status or a source)
 *   universities/<slug>.html     the grades, subjects or courses it lists changed
 *   fields/<key>.html            the guide's own words, the courses it lists or the subjects they ask for changed
 *   courses/, universities/, fields/  what the list holds changed
 *   privacy, terms, accessibility  the page's "Last updated" date
 * scripts/page-dates.json holds a fingerprint of those facts for each page and the day it last changed; a build that
 * finds a new fingerprint records that day. The homepage and app.html keep no record of a change, so they get no <lastmod>. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, loadCourses, loadCycle, today } from './requirements-io.mjs';
import { SITE, sitemapUrls } from './site-pages.mjs';
import { buildModel } from './course-pages.mjs';
import { GUIDES, subjectsFor } from './field-subjects.mjs';
import { INFO_PAGE_CONTENT, LAST_UPDATED } from './info-pages.mjs';

const require = createRequire(import.meta.url);
const DATES = path.join(ROOT, 'scripts', 'page-dates.json');
/** @typedef {Record<string, {facts: string, changed: string}>} PageDates */
/** @returns {PageDates} */
export const pageDates = () => (fs.existsSync(DATES) ? JSON.parse(fs.readFileSync(DATES, 'utf8')).pages : {});

const AUDIT = ['lastVerified', 'sourceSnippet', 'reviewFlag'];
/** A requirement as a reader sees it: without its check date, or the quotes and flags kept for auditing. @param {any} row */
export const factsOf = row => Object.fromEntries(Object.entries(row ?? {}).filter(([k]) => !AUDIT.includes(k)));
const print = (/** @type {unknown} */ x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 12);
const UNIVERSITY_ROWS = ['aLevel', 'ib', 'subjectPrerequisites', 'satAct'];

/** What a guide's "Which subjects do you need?" says, without the day each record was checked. @param {import('./course-pages.mjs').Model} model @param {string} key */
const subjectAnswers = (model, key) => /** @type {const} */ (['aLevel', 'ib']).map(q => { const { main, related } = subjectsFor(model, key, q); return [main, related].map(l => l.map(r => [r.course.id, { ...r, course: null, date: null }])); });

/** Path → fingerprint of what a generated page says: its facts and its words, not its design. @returns {Record<string, string>} */
export function pageFacts() {
  const config = loadConfig(), cycle = loadCycle(config.currentCycle);
  const { fieldProfiles } = require(path.join(ROOT, 'data/fieldProfiles.js'));
  const { universityProfiles } = require(path.join(ROOT, 'data/university-profiles.js'));
  const model = buildModel({ courses: loadCourses(), cycle, config, fieldProfiles, universityProfiles });
  /** @type {Record<string, string>} */ const out = {};
  const rows = (/** @type {any} */ c, /** @type {string[]} */ ids) => ids.map(id => factsOf(/** @type {any} */ (cycle.courses[c.id])[id]));
  for (const c of model.paged) out[`courses/${c.id}.html`] = print([c.name, c.degreeLevel, c.university, rows(c, config.categories.map(x => x.id))]);
  for (const u of model.pagedUniversities) out[`universities/${u.slug}.html`] = print(u.courses.map(c => [c.name, c.degreeLevel, rows(c, UNIVERSITY_ROWS)]));
  const names = (/** @type {any[]} */ list) => list.map(c => [c.id, c.name, c.degreeLevel, c.university]);
  for (const [key, profile] of Object.entries(fieldProfiles)) out[`fields/${key}.html`] = print([profile, names(model.paged.filter(c => c.category === key)), ...(GUIDES[key] ? [subjectAnswers(model, key)] : [])]);
  out['courses/'] = print([model.cycleLabel, names(model.paged)]);
  out['universities/'] = print([model.cycleLabel, model.pagedUniversities.map(u => [u.name, u.country, names(u.courses)])]);
  out['fields/'] = print(Object.entries(fieldProfiles).map(([key, p]) => [key, /** @type {any} */ (p).name]));
  return out;
}

/** The recorded dates brought up to date: an unchanged page keeps its day, a new or changed one gets `day`. @param {PageDates} was @param {Record<string, string>} facts @param {string} day @returns {PageDates} */
export const updateDates = (was, facts, day) => Object.fromEntries(Object.entries(facts).sort(([a], [b]) => (a < b ? -1 : 1)).map(([page, f]) => [page, was[page]?.facts === f ? was[page] : { facts: f, changed: day }]));

/** URL → lastmod (YYYY-MM-DD) for every page whose last change is known. */
export function sitemapLastmod(dates = pageDates()) {
  /** @type {Map<string, string>} */
  const out = new Map(Object.entries(dates).map(([page, d]) => [`${SITE}/${page}`, d.changed]));
  for (const p of INFO_PAGE_CONTENT) out.set(`${SITE}/${p.file}`, (p.updated ?? LAST_UPDATED).iso);
  return out;
}

/**
 * Rewrite sitemap.xml from the generated pages on disk.
 * @param {string} [root]
 * @returns {number} how many URLs were written
 */
export function writeSitemap(root = ROOT) {
  const urls = sitemapUrls(root);
  const dates = updateDates(pageDates(), pageFacts(), today());
  if (root === ROOT) fs.writeFileSync(DATES, `${JSON.stringify({ note: 'Written by scripts/lib/sitemap.mjs. Do not edit by hand.', pages: dates }, null, 1)}\n`);
  const lastmod = sitemapLastmod(dates);
  fs.writeFileSync(path.join(root, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by scripts/lib/sitemap.mjs (build-field-pages.mjs, build-course-pages.mjs, build-info-pages.mjs) — do not edit by hand. -->\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map(u => `  <url>\n    <loc>${u}</loc>${lastmod.has(u) ? `\n    <lastmod>${lastmod.get(u)}</lastmod>` : ''}\n  </url>`).join('\n') + `\n</urlset>\n`);
  return urls.length;
}
