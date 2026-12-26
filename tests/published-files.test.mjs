// @ts-check
// _config.yml keeps development files off usealtiora.com. Nothing a page, a style or a script loads may be among them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/requirements-io.mjs';
import { SITE, sitemapUrls } from '../scripts/lib/site-pages.mjs';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const excluded = [...read('_config.yml').matchAll(/^ {2}- (\S+)$/gm)].map(m => m[1]);
const hidden = (/** @type {string} */ f) => excluded.some(x => f === x || f.startsWith(`${x}/`));

test('development files, research, tests and audit records are not published', () => {
  for (const f of ['docs/backlog.md', 'research/ireland.md', 'tests/seo.test.mjs', 'scripts/page-dates.json', 'README.md', 'package.json', 'node_modules/x', 'data/requirements/CHANGELOG.md', 'data/requirements/2027.review-flags.json', 'data/requirements/2027.source-snippets.json']) assert.ok(hidden(f), f);
});

test('every page in the sitemap, and every file a page, style or script asks for, is published', () => {
  const pages = ['index.html', 'app.html', '404.html', ...sitemapUrls().map(u => u.slice(SITE.length + 1)).map(u => (u === '' || u.endsWith('/') ? `${u}index.html` : u))];
  const files = new Set(pages);
  const add = (/** @type {string} */ from, /** @type {string} */ ref) => {
    const clean = ref.replace(/[?#].*$/, '');
    if (!clean || /^(?:[a-z]+:|\/\/)/i.test(clean) || clean.includes('$')) return;
    const f = path.posix.normalize(clean.startsWith('/') ? clean.slice(1) : path.posix.join(path.posix.dirname(from), clean)).replace(/^\.\//, '');
    files.add(f === '.' || f === '' ? 'index.html' : f.endsWith('/') ? `${f}index.html` : f);
  };
  for (const p of new Set(pages)) for (const m of read(p).matchAll(/\s(?:href|src)="([^"]+)"/g)) add(p, m[1]);
  for (const f of [...files].filter(x => x.endsWith('.css'))) for (const m of read(f).matchAll(/url\(["']?([^"')]+)/g)) add(f, m[1]);
  // Pictures and data named inside scripts, and the files llms.txt points to.
  for (const f of [...files].filter(x => x.endsWith('.js'))) for (const m of read(f).matchAll(/["'`]((?:images|icons|schemas|data)\/[\w./-]+\.\w+)["'`]/g)) add('x', m[1]);
  for (const m of read('llms.txt').matchAll(/^- (data\/\S+\.js)/gm)) add('x', m[1]);
  for (const m of read('llms.txt').matchAll(/usealtiora\.com\/([\w./-]+\.\w+)/g)) add('x', m[1]);
  for (const i of JSON.parse(read('manifest.webmanifest')).icons) add('x', i.src);
  assert.ok(files.size > 450, `${files.size} files`);
  for (const f of ['CNAME', 'robots.txt', 'sitemap.xml', 'llms.txt', ...files]) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `missing: ${f}`);
    assert.ok(!hidden(f) && !f.split('/').some(x => /^[._]/.test(x)), `not published: ${f}`);
  }
});
