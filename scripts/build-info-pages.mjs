#!/usr/bin/env node
// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — build-info-pages.mjs
 *
 * Generates the site-information pages privacy.html, terms.html and
 * accessibility.html from scripts/lib/info-pages.mjs, and 404.html (the page
 * GitHub Pages serves for any address that does not exist), rewrites the
 * info-links blocks in index.html and app.html (between
 * <!-- info-links:start --> and <!-- info-links:end -->) and their csp blocks
 * (the Content-Security-Policy <meta>, between <!-- csp:start --> and
 * <!-- csp:end -->), and regenerates
 * sitemap.xml.
 *
 * Usage:  node scripts/build-info-pages.mjs
 * ═══════════════════════════════════════════════════════════════ */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/requirements-io.mjs';
import { appPieces, cspMeta, infoLinksHtml, replaceMarkedBlock } from './lib/site-pages.mjs';
import { writeSitemap } from './lib/sitemap.mjs';
import { INFO_PAGE_CONTENT, infoPageHtml } from './lib/info-pages.mjs';
import { notFoundHtml } from './lib/public-pages.mjs';

const env = { pieces: appPieces() };
const pages = INFO_PAGE_CONTENT.map(page => [page.file, infoPageHtml(page, env)]);  // build all before writing
pages.push(['404.html', notFoundHtml(env)]);
for (const [file, html] of pages) fs.writeFileSync(path.join(ROOT, file), html);

// The Content-Security-Policy on the two hand-written pages: one source (CSP in site-pages.mjs).
for (const file of ['index.html', 'app.html']) replaceMarkedBlock(file, 'csp', cspMeta());
replaceMarkedBlock('index.html', 'info-links', infoLinksHtml(''));
// app.html's footer already has its "Report an issue" mailto link.
replaceMarkedBlock('app.html', 'info-links', ` · ${infoLinksHtml('', { email: false })}`);
const urls = writeSitemap();

console.log(`Built ${pages.length - 1} info pages, 404.html, index.html and app.html footer links, sitemap.xml (${urls} URLs).`);
