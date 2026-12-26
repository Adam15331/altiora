// @ts-check
// Search and link-preview basics: the shared preview image on every page, sitemap dates, the fields/ and
// universities/ index pages, and the 404 page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/requirements-io.mjs';
import { SITE, SOCIAL_IMAGE, sitemapUrls } from '../scripts/lib/site-pages.mjs';
import { factsOf, pageDates, pageFacts, sitemapLastmod, updateDates } from '../scripts/lib/sitemap.mjs';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const htmlIn = (/** @type {string} */ dir) => fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.html')).map(f => dir ? `${dir}/${f}` : f);
const PAGES = [...htmlIn(''), ...htmlIn('courses'), ...htmlIn('universities'), ...htmlIn('fields')];
const meta = (/** @type {string} */ html, /** @type {string} */ key) =>
  html.match(new RegExp(`<meta (?:property|name)="${key.replace(/[:.]/g, '\\$&')}" content="([^"]*)"`))?.[1] ?? null;

test('og-image.png is a 1200×630 PNG', () => {
  const png = fs.readFileSync(path.join(ROOT, 'og-image.png'));
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), SOCIAL_IMAGE.width);
  assert.equal(png.readUInt32BE(20), SOCIAL_IMAGE.height);
  assert.deepEqual([SOCIAL_IMAGE.width, SOCIAL_IMAGE.height], [1200, 630]);
  // The URL carries the picture's content hash, so a changed picture is fetched afresh.
  assert.equal(SOCIAL_IMAGE.url, `${SITE}/og-image.png?v=${SOCIAL_IMAGE.version}`);
  assert.match(SOCIAL_IMAGE.version, /^[0-9a-f]{8}$/);
  assert.match(SOCIAL_IMAGE.alt, /Altiora logo/);
  // The builder draws the logo and the artwork: it doesn't read the landing page. Large previews are skipped by some apps.
  assert.doesNotMatch(read('scripts/build-og-image.mjs'), /index\.html'|<h1>|hero/);
  assert.ok(png.length < 600 * 1024, 'small enough to be shown');
});

test('every page carries the shared preview image and the large summary card with the same image', () => {
  assert.ok(PAGES.length >= 411, `only ${PAGES.length} pages`);
  for (const f of PAGES) {
    const html = read(f);
    assert.equal(meta(html, 'og:image'), SOCIAL_IMAGE.url, f);
    assert.equal(meta(html, 'og:image:width'), '1200', f);
    assert.equal(meta(html, 'og:image:height'), '630', f);
    assert.equal(meta(html, 'og:image:alt'), SOCIAL_IMAGE.alt, f);
    assert.equal(meta(html, 'og:site_name'), 'Altiora', f);
    assert.equal(meta(html, 'twitter:card'), 'summary_large_image', f);
    assert.equal(meta(html, 'twitter:image'), SOCIAL_IMAGE.url, f);
    assert.equal((html.match(/name="twitter:image"/g) ?? []).length, 1, f);
    assert.equal((html.match(/name="twitter:card"/g) ?? []).length, 1, f);
  }
});

test('the app page has a descriptive title', () => {
  const html = read('app.html');
  assert.match(html, /<title>Altiora · Find what you could study<\/title>/);
  assert.equal(meta(html, 'og:title'), 'Altiora · Find what you could study');
});

test('sitemap: <lastmod> only where the last change is known, and it is that day', () => {
  const xml = read('sitemap.xml');
  const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g)].map(m => [m[1], m[2] ?? null]);
  assert.deepEqual(entries.map(e => e[0]), sitemapUrls());
  const expected = sitemapLastmod();
  const today = new Date().toISOString().slice(0, 10);
  for (const [url, d] of entries) {
    assert.equal(d, expected.get(url) ?? null, url);
    if (d) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today, `${url} ${d}`);
  }
  // No date on the pages that keep no record of a change.
  for (const url of [`${SITE}/`, `${SITE}/app.html`, `${SITE}/courses/`, `${SITE}/universities/`, `${SITE}/fields/`, `${SITE}/fields/medicine.html`]) assert.ok(!expected.has(url), url);
  // Every course and university page has a recorded day, for what it says now: a changed requirement needs a rebuild.
  const dates = pageDates(), facts = pageFacts();
  assert.deepEqual(Object.keys(dates).sort(), Object.keys(facts).sort());
  for (const [page, f] of Object.entries(facts)) {
    assert.equal(dates[page].facts, f, `${page} changed: run npm run build-pages`);
    assert.equal(expected.get(`${SITE}/${page}`), dates[page].changed, page);
  }
  assert.equal(expected.get(`${SITE}/privacy.html`), read('privacy.html').match(/<time datetime="([^"]+)"/)?.[1]);
  assert.equal(expected.get(`${SITE}/accessibility.html`), read('accessibility.html').match(/<time datetime="([^"]+)"/)?.[1]);
  assert.ok(!xml.includes('404.html'));
});

test('a page’s day moves when a requirement changes, and not when it is only checked again', () => {
  const row = { status: 'verified', typicalOffer: 'AAA', lastVerified: '2026-10-01', sourceSnippet: 'q', reviewFlag: 'x' };
  assert.deepEqual(factsOf({ ...row, lastVerified: '2026-12-01', sourceSnippet: 'other', reviewFlag: undefined }), factsOf(row));
  assert.notDeepEqual(factsOf({ ...row, typicalOffer: 'A*AA' }), factsOf(row));
  assert.notDeepEqual(factsOf({ ...row, status: 'partial' }), factsOf(row));
  const was = { a: { facts: '1', changed: '2026-10-01' }, b: { facts: '2', changed: '2026-10-01' }, gone: { facts: '3', changed: '2026-10-01' } };
  assert.deepEqual(updateDates(was, { a: '1', b: '9', c: '4' }, '2026-12-26'), { a: was.a, b: { facts: '9', changed: '2026-12-26' }, c: { facts: '4', changed: '2026-12-26' } });
});

test('structured data: parses, names the site on the homepage, a breadcrumb on every page below it, and claims nothing else', () => {
  for (const f of PAGES) {
    const blocks = [...read(f).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const types = blocks.map(b => b['@type']);
    if (f === 'index.html') assert.deepEqual(types, ['WebApplication', 'WebSite']);
    else if (f.includes('/')) assert.deepEqual(types, ['BreadcrumbList'], f);
    // Ratings, reviews and question lists would be claims the pages can't back.
    assert.doesNotMatch(JSON.stringify(blocks), /Rating|Review|FAQPage/, f);
    for (const b of blocks.filter(x => x['@type'] === 'BreadcrumbList')) assert.equal(b.itemListElement.at(-1).item, read(f).match(/rel="canonical" href="([^"]+)"/)?.[1], f);
  }
  const site = JSON.parse([...read('index.html').matchAll(/ld\+json">([\s\S]*?)<\/script>/g)][1][1]);
  assert.equal(site.name, 'Altiora');
  assert.ok(fs.existsSync(path.join(ROOT, site.publisher.logo.replace(`${SITE}/`, ''))));
});

test('titles and descriptions: one of its own for every page, and the homepage and the app page differ', () => {
  for (const key of ['title', 'description']) {
    /** @type {Map<string, string>} */ const seen = new Map();
    for (const f of PAGES) {
      const v = key === 'title' ? read(f).match(/<title>(.*?)<\/title>/)?.[1] : meta(read(f), 'description');
      assert.ok(v && !seen.has(v), `${f}: same ${key} as ${seen.get(v ?? '')}`);
      seen.set(v, f);
      assert.equal(meta(read(f), `og:${key}`), v, f);
    }
  }
});

test('fields/ and universities/ have index pages that link to every page in the directory', () => {
  for (const dir of ['fields', 'universities']) {
    const index = read(`${dir}/index.html`);
    assert.match(index, new RegExp(`<link rel="canonical" href="${SITE}/${dir}/" />`), dir);
    const linked = new Set([...index.matchAll(/<li><a href="([a-z0-9-]+\.html)">/g)].map(m => m[1]));
    const pages = htmlIn(dir).map(f => f.slice(dir.length + 1)).filter(f => f !== 'index.html');
    assert.deepEqual([...linked].sort(), pages.sort(), dir);
    assert.equal((index.match(/<h1[\s>]/g) ?? []).length, 1, dir);
  }
  assert.match(read('courses/index.html'), /<a [^>]*href="\.\.\/universities\/">Universities<\/a>/);
});

test('404.html: kept out of search, no canonical, every link and asset root-absolute', () => {
  const html = read('404.html');
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(html, /rel="canonical"|og:url/);
  assert.match(html, /<h1 class="alt-heading">This page doesn’t exist<\/h1>/);
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  assert.ok(refs.length > 10);
  for (const r of refs) assert.ok(/^(\/|https:\/\/|mailto:|#)/.test(r), r);
  for (const target of ['/courses/', '/universities/', '/fields/', '/app.html', '/']) assert.ok(refs.includes(target), target);
});
