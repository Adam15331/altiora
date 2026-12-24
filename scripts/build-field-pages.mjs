#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════
 * Altiora — build-field-pages.mjs
 *
 * Generates one static, crawlable HTML page per field profile:
 *   data/fieldProfiles.js  →  fields/<key>.html
 * and regenerates sitemap.xml (every generated page on disk, including the
 * course and university pages build-course-pages.mjs writes) plus the
 * field-links block in index.html
 * (between <!-- field-links:start --> and <!-- field-links:end -->).
 *
 * The profile prose is NOT transformed: every word of it is on the page (scripts/lib/public-pages.mjs, fieldHtml),
 * after the short way in that the profile keeps as `intro`. fieldRoadmaps (reading lists, competitions, projects)
 * are not rendered.
 *
 * Fails loudly (non-zero exit, nothing written) if any profile is missing a
 * field the template expects.
 *
 * Usage:  node scripts/build-field-pages.mjs
 * ═══════════════════════════════════════════════════════════════ */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appPieces, esc } from './lib/site-pages.mjs';
import { writeSitemap } from './lib/sitemap.mjs';
import { loadConfig, loadCourses, loadCycle } from './lib/requirements-io.mjs';
import { buildModel } from './lib/course-pages.mjs';
import { fieldHtml, fieldsHtml } from './lib/public-pages.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'data/fieldProfiles.js';
const OUT_DIR = path.join(ROOT, 'fields');

const { fieldProfiles } = require(path.join(ROOT, SRC));

/* ── Shape check: fail loudly, never emit a half page ──────────────── */
const REQUIRED = [
  ['name', 'string'], ['intro', 'string'], ['whatItIs', 'string'], ['dayInTheLife', 'string'],
  ['degreeVsSchool', 'string'], ['whoThrives', 'string'],
  ['branches', 'array'], ['misconceptions', 'array'],
  ['careers.paths', 'array'], ['careers.honestNote', 'string'],
];
function assertShape(key, fp) {
  for (const [field, type] of REQUIRED) {
    const v = field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), fp);
    const ok = type === 'array' ? Array.isArray(v) && v.length > 0 : typeof v === type && v.trim().length > 0;
    if (!ok) throw new Error(`Profile "${key}" is missing or empty field "${field}" (expected ${type}).`);
  }
  fp.branches.forEach((b, i) => { if (!b?.name || !b?.blurb) throw new Error(`Profile "${key}": branches[${i}] needs name and blurb.`); });
  fp.misconceptions.forEach((m, i) => { if (!m?.myth || !m?.reality) throw new Error(`Profile "${key}": misconceptions[${i}] needs myth and reality.`); });
}

/* ── Meta description: whole sentences from the profile's first paragraph,
 *    up to ~160 characters. Sentence boundaries only — never a rewrite. ── */
function describe(fp) {
  const first = String(fp.whatItIs).split('\n\n')[0].replace(/\*\*/g, '');
  const sentences = first.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [first];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trim().length > 160 && out) break;
    out += s;
  }
  return out.trim();
}

/* ── Build everything in memory first; write only when all pages built ── */
const keys = Object.keys(fieldProfiles);
const config = loadConfig();
const model = buildModel({ courses: loadCourses(), cycle: loadCycle(config.currentCycle), config, fieldProfiles });
const pages = new Map(), env = { pieces: appPieces() };
for (const key of keys) {
  assertShape(key, fieldProfiles[key]);
  pages.set(key, fieldHtml(key, fieldProfiles[key], fieldProfiles, model, describe(fieldProfiles[key]), env));
}

/* ── fields/index.html: every field guide ───────────────────────── */
const indexHtml = fieldsHtml(fieldProfiles, env);

fs.mkdirSync(OUT_DIR, { recursive: true });
// Remove stale pages for profiles that no longer exist (index.html is rewritten below).
for (const f of fs.readdirSync(OUT_DIR)) {
  if (f.endsWith('.html') && f !== 'index.html' && !pages.has(f.replace(/\.html$/, ''))) fs.unlinkSync(path.join(OUT_DIR, f));
}
for (const [key, html] of pages) fs.writeFileSync(path.join(OUT_DIR, `${key}.html`), html);
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), indexHtml);

/* ── sitemap.xml: rewritten from every generated page on disk ─────── */
const urlCount = writeSitemap();

/* ── index.html: the field-links block between the markers ────────── */
const indexPath = path.join(ROOT, 'index.html');
const index = fs.readFileSync(indexPath, 'utf8');
const START = '<!-- field-links:start -->', END = '<!-- field-links:end -->';
if (!index.includes(START) || !index.includes(END)) throw new Error('index.html is missing the field-links markers.');
const links = keys.map(k => `<a class="alt-link" href="fields/${k}.html">${esc(fieldProfiles[k].name)}</a>`).join(' · ');
const block = `${START}<p class="alt-text">Read the guides: ${links}.</p>${END}`;
fs.writeFileSync(indexPath, index.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => block));

console.log(`Built ${pages.size} field pages, fields/index.html, sitemap.xml (${urlCount} URLs), index.html field links.`);
