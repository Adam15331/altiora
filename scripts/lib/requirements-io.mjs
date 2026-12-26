// @ts-check
/* Shared I/O for the admissions-requirements tooling: load the config,
 * the course dataset and cycle files; write cycle files in the one
 * canonical, diff-friendly layout (one requirement per line).
 *
 * `reviewFlag` notes are for the data owner and are never rendered, so
 * they do not ship in the cycle file the browser downloads: they live in
 * a sidecar (<cycle>.review-flags.json, never loaded by the site) and
 * loadCycle() merges them back in for the Node tooling (validator,
 * review report, tests). writeCycle() extracts them again, so no writer
 * can accidentally re-ship them.
 *
 * `sourceSnippet` audit quotes get the same treatment, with one
 * exception: subjectPrerequisites quotes stay in the shipped file,
 * because requirement-records.js coversQualification() reads that
 * quote in the browser to tell which qualification a subject row was
 * written about. Every other category's quotes are audit-only (never
 * rendered) and live in <cycle>.source-snippets.json. */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const REQ_DIR = path.join(ROOT, 'data', 'requirements');
export const CONFIG_PATH = path.join(REQ_DIR, 'config.js');

/** @typedef {import('../../data/requirements/config.js').RequirementsConfig} RequirementsConfig */
/** @typedef {import('../../data/requirements/config.js').RequirementCycle} RequirementCycle */
/** @typedef {import('../../data/requirements/config.js').RequirementEntry} RequirementEntry */

/** Fresh (uncached) require, so scripts that rewrite a file and re-read it see the new content. */
function freshRequire(p) {
  delete require.cache[require.resolve(p)];
  return require(p);
}

/** @returns {RequirementsConfig} */
export function loadConfig() {
  return freshRequire(CONFIG_PATH);
}

/** @returns {any[]} the course dataset (data/courseRequirements.js) */
export function loadCourses() {
  return freshRequire(path.join(ROOT, 'data', 'courseRequirements.js')).courses;
}

/** @returns {any[]} retired course ids, with the name, university and evidence they had (data/courseRequirements.js) */
export function loadRetiredCourses() {
  return freshRequire(path.join(ROOT, 'data', 'courseRequirements.js')).retiredCourses ?? [];
}

/** @param {string} cycleId */
export function cyclePath(cycleId) {
  return path.join(REQ_DIR, `${cycleId}.js`);
}

/** Owner-only review flags for a cycle: data/requirements/<id>.review-flags.json. @param {string} cycleId */
export function reviewFlagsPath(cycleId) {
  return path.join(REQ_DIR, `${cycleId}.review-flags.json`);
}

/** Audit quotes for a cycle: data/requirements/<id>.source-snippets.json. @param {string} cycleId */
export function sourceSnippetsPath(cycleId) {
  return path.join(REQ_DIR, `${cycleId}.source-snippets.json`);
}

/** The one category whose quote the browser reads (coversQualification). */
export const SHIPPED_SNIPPET_CATEGORY = 'subjectPrerequisites';

/**
 * The audit quotes held in a cycle object, as { courseId: { category: snippet } },
 * excluding the shipped category above.
 * @param {RequirementCycle} cycle
 * @returns {Record<string, Record<string, string | string[]>>}
 */
export function extractSourceSnippets(cycle) {
  /** @type {Record<string, Record<string, string | string[]>>} */
  const snippets = {};
  for (const [id, rec] of Object.entries(cycle.courses)) {
    for (const [cat, entry] of Object.entries(rec)) {
      if (cat !== SHIPPED_SNIPPET_CATEGORY && entry?.sourceSnippet) (snippets[id] ??= {})[cat] = entry.sourceSnippet;
    }
  }
  return snippets;
}

/**
 * The review flags held in a cycle object, as { courseId: { category: flag } }.
 * @param {RequirementCycle} cycle
 * @returns {Record<string, Record<string, string>>}
 */
export function extractReviewFlags(cycle) {
  /** @type {Record<string, Record<string, string>>} */
  const flags = {};
  for (const [id, rec] of Object.entries(cycle.courses)) {
    for (const [cat, entry] of Object.entries(rec)) {
      if (entry?.reviewFlag) (flags[id] ??= {})[cat] = entry.reviewFlag;
    }
  }
  return flags;
}

/** @param {string} cycleId @returns {RequirementCycle} */
export function loadCycle(cycleId) {
  const p = cyclePath(cycleId);
  if (!fs.existsSync(p)) throw new Error(`No data file for cycle ${cycleId} (expected ${path.relative(ROOT, p)}).`);
  const cycle = freshRequire(p);
  const sidecar = reviewFlagsPath(cycleId);
  if (fs.existsSync(sidecar)) {
    const parsed = JSON.parse(fs.readFileSync(sidecar, 'utf8'));
    for (const [id, cats] of Object.entries(parsed.flags ?? {})) {
      for (const [cat, flag] of Object.entries(/** @type {Record<string, string>} */ (cats))) {
        const entry = cycle.courses[id]?.[cat];
        if (!entry) throw new Error(`${path.relative(ROOT, sidecar)}: review flag for unknown entry ${id} / ${cat}.`);
        if (entry.reviewFlag && entry.reviewFlag !== flag) {
          throw new Error(`${id} / ${cat}: reviewFlag in both ${cycleId}.js and the sidecar, with different text — keep one (the sidecar).`);
        }
        entry.reviewFlag = flag;
      }
    }
  }
  const snippetSidecar = sourceSnippetsPath(cycleId);
  if (fs.existsSync(snippetSidecar)) {
    const parsed = JSON.parse(fs.readFileSync(snippetSidecar, 'utf8'));
    for (const [id, cats] of Object.entries(parsed.snippets ?? {})) {
      for (const [cat, snippet] of Object.entries(/** @type {Record<string, string | string[]>} */ (cats))) {
        const entry = cycle.courses[id]?.[cat];
        if (!entry) throw new Error(`${path.relative(ROOT, snippetSidecar)}: source snippet for unknown entry ${id} / ${cat}.`);
        if (entry.sourceSnippet && JSON.stringify(entry.sourceSnippet) !== JSON.stringify(snippet)) {
          throw new Error(`${id} / ${cat}: sourceSnippet in both ${cycleId}.js and the sidecar, with different text — keep one (the sidecar).`);
        }
        entry.sourceSnippet = snippet;
      }
    }
  }
  return cycle;
}

/**
 * Serialise a cycle as a classic-script data file: registers itself on
 * globalThis.AltioraRequirementCycles in the browser, module.exports in
 * Node. One requirement entry per line keeps yearly diffs reviewable.
 * @param {RequirementCycle} cycle
 * @param {string[]} categoryOrder
 * @param {string} header  comment lines (without comment markers)
 */
export function serializeCycle(cycle, categoryOrder, header) {
  const { courses, ...meta } = cycle;
  const lines = [];
  lines.push('/* ═══════════════════════════════════════════════════════════════');
  for (const h of header.split('\n')) lines.push(` * ${h}`.trimEnd());
  lines.push(' * ═══════════════════════════════════════════════════════════════ */');
  lines.push('(function (root) {');
  lines.push(`  const cycle = ${JSON.stringify(meta).replace(/}$/, ',')} "courses": {`);
  const ids = Object.keys(courses);
  ids.forEach((id, i) => {
    lines.push(`    ${JSON.stringify(id)}: {`);
    const rec = courses[id];
    const cats = [...categoryOrder, ...Object.keys(rec).filter(k => !categoryOrder.includes(k))];
    cats.filter(k => k in rec).forEach((cat, j, arr) => {
      // reviewFlag is owner-only and never rendered: it ships in the
      // sidecar (see writeCycle), not in the file the browser downloads.
      const entry = { ...rec[cat] };
      delete entry.reviewFlag;
      // Audit quotes ship in the sidecar too, except the one category
      // whose quote the browser reads (see SHIPPED_SNIPPET_CATEGORY).
      if (cat !== SHIPPED_SNIPPET_CATEGORY) delete entry.sourceSnippet;
      lines.push(`      ${JSON.stringify(cat)}: ${JSON.stringify(entry)}${j < arr.length - 1 ? ',' : ''}`);
    });
    lines.push(`    }${i < ids.length - 1 ? ',' : ''}`);
  });
  lines.push('  } };');
  lines.push("  if (typeof module !== 'undefined' && module.exports) module.exports = cycle;");
  lines.push('  else (root.AltioraRequirementCycles = root.AltioraRequirementCycles || {})[cycle.cycle] = cycle;');
  lines.push("})(typeof globalThis !== 'undefined' ? globalThis : this);");
  return lines.join('\n') + '\n';
}

/** @param {RequirementCycle} cycle @param {string} header */
export function writeCycle(cycle, header) {
  const config = loadConfig();
  fs.writeFileSync(cyclePath(cycle.cycle), serializeCycle(cycle, config.categories.map(c => c.id), header));
  const flags = extractReviewFlags(cycle);
  const sidecar = reviewFlagsPath(cycle.cycle);
  if (Object.keys(flags).length || fs.existsSync(sidecar)) {
    fs.writeFileSync(sidecar, JSON.stringify({ cycle: cycle.cycle, flags }, null, 2) + '\n');
  }
  const snippets = extractSourceSnippets(cycle);
  const snippetSidecar = sourceSnippetsPath(cycle.cycle);
  if (Object.keys(snippets).length || fs.existsSync(snippetSidecar)) {
    fs.writeFileSync(snippetSidecar, JSON.stringify({ cycle: cycle.cycle, snippets }, null, 2) + '\n');
  }
}

/** Today's date as YYYY-MM-DD (UTC). Overridable for tests/CI via REQUIREMENTS_TODAY. */
export function today() {
  return process.env.REQUIREMENTS_TODAY || new Date().toISOString().slice(0, 10);
}
