// @ts-check
// Cache-busting: every local asset reference in every page carries
// ?v=<content hash>, so changing a file without re-running
// `npm run sync-assets` / `npm run build-pages` fails here instead of
// serving stale code or data to returning students.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/requirements-io.mjs';
import { fileHash, syncAssetVersions } from '../scripts/lib/asset-versions.mjs';

const htmlIn = (/** @type {string} */ dir) =>
  fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.html')).map(f => (dir ? `${dir}/${f}` : f));
const PAGES = [...htmlIn(''), ...htmlIn('courses'), ...htmlIn('universities'), ...htmlIn('fields')];

test('every ?v= asset version in every page is the file content hash', () => {
  let checked = 0;
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    for (const m of html.matchAll(/(?:href|src|content)="(?:https:\/\/usealtiora\.com\/|\/|\.\.\/)?([A-Za-z0-9_./-]+\.(?:css|js|png))\?v=([^"]+)"/g)) {
      checked++;
      assert.equal(m[2], fileHash(m[1]), `${page}: ${m[1]}?v=${m[2]} — run npm run build-pages`);
    }
  }
  assert.ok(checked > 1000, `only ${checked} asset references checked`);
});

test('syncAssetVersions rewrites stale versions and is idempotent', () => {
  const stale = '<script src="main.js?v=1"></script><link href="../styles.css?v=2">'
    + '<meta content="https://usealtiora.com/og-image.png?v=3">';
  const synced = syncAssetVersions(stale);
  assert.ok(synced.includes(`main.js?v=${fileHash('main.js')}`));
  assert.ok(synced.includes(`../styles.css?v=${fileHash('styles.css')}`));
  assert.ok(synced.includes(`https://usealtiora.com/og-image.png?v=${fileHash('og-image.png')}`));
  assert.equal(syncAssetVersions(synced), synced);
});
