// @ts-check
// Writes the published copies of the open formats from context-schema.js:
//   schemas/<name>-<version>.json     the JSON Schema files
//   docs/context-schema.md            the field tables between the generated markers
// Run after changing context-schema.js: npm run build-schemas
// `--check` writes nothing and fails if a file is stale (tests/context-schema.test.mjs does the same).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
/** @type {any} */ const Schemas = require('../context-schema.js');
const DOC = 'docs/context-schema.md';

/** @param {any} s */
function typeText(s) {
  if (s.const !== undefined) return `\`${s.const}\``;
  if (s.enum) return s.enum.map((/** @type {string} */ v) => `\`${v}\``).join(', ');
  if (s.type === 'array') return `list of ${s.items.oneOf || s.items.type === 'object' ? 'objects' : s.items.enum ? s.items.enum.map((/** @type {string} */ v) => `\`${v}\``).join(', ') : 'text'}`;
  if (s.format) return s.format === 'date' ? 'date' : 'date and time';
  return s.pattern === Schemas.GRADE ? 'grade' : s.additionalProperties && s.type === 'object' ? 'subject → grade' : s.type === 'string' ? 'text' : s.type;
}

/**
 * One row per field, depth first. A sensitive or section mark covers everything under it.
 * @param {any} schema @param {string} [prefix] @param {{sensitive?: boolean, section?: string}} [inherited] @returns {string[]}
 */
function rows(schema, prefix = '', inherited = {}) {
  return Object.entries(schema.properties ?? {}).flatMap(([key, s]) => {
    const sensitive = inherited.sensitive || s['x-sensitive'] === true;
    const section = s['x-section'] ?? inherited.section;
    const name = `${prefix}${key}`;
    const kids = s.type === 'array' ? s.items : s;
    return [
      `| \`${name}\` | ${typeText(s)} | ${(schema.required ?? []).includes(key) ? 'Required' : 'Optional'} | ${sensitive ? 'Sensitive' : ''} | ${section ? `\`${section}\`` : ''} | ${(s.description ?? '').replace(/</g, '&lt;')} |`,
      ...rows(kids, s.type === 'array' ? `${name}[].` : `${name}.`, { sensitive, section }),
    ];
  });
}

const contextTable = () => ['| Field | Value | Required | Sensitive | Included by | What it is |', '| --- | --- | --- | --- | --- | --- |', ...rows(Schemas.CONTEXT)].join('\n');
function proposalTables() {
  const { changes, ...top } = Schemas.PROPOSAL.properties;
  const simple = (/** @type {any} */ s) => rows(s).map(r => r.split(' | ').filter((_, i) => i !== 3 && i !== 4).join(' | '));
  const head = ['| Field | Value | Required | What it is |', '| --- | --- | --- | --- |'];
  const parts = [[...head, ...simple({ ...Schemas.PROPOSAL, properties: { ...top, changes: { ...changes, items: {} , description: changes.description } } })].join('\n')];
  for (const c of changes.items.oneOf) {
    const { field, action } = c.properties;
    const rest = Object.fromEntries(Object.entries(c.properties).filter(([k]) => !['id', 'field', 'action', 'reason'].includes(k)));
    parts.push(`#### \`${field.const}\`, \`${action.const}\`\n\n${c.description}\n\n${[...head, ...simple({ ...c, properties: rest })].join('\n')}`);
  }
  return parts.join('\n\n');
}

/** Every generated file and its text. */
export function buildSchemaFiles() {
  let doc = fs.readFileSync(path.join(ROOT, DOC), 'utf8');
  for (const [name, text] of [['context', contextTable()], ['proposal', proposalTables()]]) {
    const re = new RegExp(`(<!-- fields:${name}:start -->)[\\s\\S]*?(<!-- fields:${name}:end -->)`);
    if (!re.test(doc)) throw new Error(`${DOC}: markers for "${name}" are missing`);
    doc = doc.replace(re, (_, a, b) => `${a}\n\n${text}\n\n${b}`);
  }
  return {
    [`schemas/altiora-context-${Schemas.VERSION}.json`]: `${JSON.stringify(Schemas.CONTEXT, null, 2)}\n`,
    [`schemas/altiora-proposal-${Schemas.PROPOSAL_VERSION}.json`]: `${JSON.stringify(Schemas.PROPOSAL, null, 2)}\n`,
    [DOC]: doc,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  for (const [file, text] of Object.entries(buildSchemaFiles())) {
    const full = path.join(ROOT, file);
    const same = fs.existsSync(full) && fs.readFileSync(full, 'utf8') === text;
    if (same) continue;
    if (check) { console.error(`${file} is stale: run npm run build-schemas`); process.exitCode = 1; continue; }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
    console.log(`Wrote ${file}`);
  }
}
