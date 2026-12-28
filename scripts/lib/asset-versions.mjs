// @ts-check
/* Content-hash cache-busting for the site's own assets.
 *
 * Every local .css/.js/.png/.svg reference in the HTML carries ?v=<hash>,
 * the first 8 hex chars of the file's sha256. The hash changes exactly
 * when the file does, so a forgotten manual bump can no longer serve
 * stale data or code to returning students. Generated pages get their
 * hashes from the generators (site-pages.mjs / build-field-pages.mjs);
 * the two hand-written pages are rewritten by
 * scripts/sync-asset-versions.mjs (`npm run sync-assets`, also the
 * first step of `npm run build-pages`). tests/asset-versions.test.mjs
 * fails if any ?v= in any page disagrees with the file on disk. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './requirements-io.mjs';

/** Short content hash, used to cache-bust an asset. @param {string} file @param {string} [root] */
export function fileHash(file, root = ROOT) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 8);
}

/**
 * Rewrite every local asset ?v= in an HTML string to the file's content
 * hash. Handles root-relative, ../ and absolute usealtiora.com URLs;
 * the path as written is preserved, only the version changes.
 * @param {string} html @param {string} [root]
 */
export function syncAssetVersions(html, root = ROOT) {
  return html.replace(
    /((?:href|src|content)=")((?:https:\/\/usealtiora\.com\/|\/|\.\.\/)?([A-Za-z0-9_./-]+\.(?:css|js|png|svg)))\?v=[^"]+(")/g,
    (_m, pre, written, file, post) => `${pre}${written}?v=${fileHash(file, root)}${post}`,
  );
}
