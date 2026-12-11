#!/usr/bin/env node
// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — sync-asset-versions.mjs
 *
 * Rewrites the ?v= cache-busting versions in the two hand-written
 * pages (index.html, app.html) to each asset's content hash, so
 * browsers fetch new code/data exactly when a file changes — no
 * manual version bumps to forget. Generated pages get their hashes
 * from the page generators; run `npm run build-pages` for those
 * (it runs this first).
 *
 * Usage:  npm run sync-assets
 * ═══════════════════════════════════════════════════════════════ */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/requirements-io.mjs';
import { syncAssetVersions } from './lib/asset-versions.mjs';

for (const file of ['index.html', 'app.html']) {
  const abs = path.join(ROOT, file);
  const before = fs.readFileSync(abs, 'utf8');
  const after = syncAssetVersions(before);
  if (after !== before) fs.writeFileSync(abs, after);
  console.log(`${file}: asset versions ${after === before ? 'already in sync' : 'updated'}.`);
}
