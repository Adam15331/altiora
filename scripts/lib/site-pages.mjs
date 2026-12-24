// @ts-check
/* Shared by the static-page generators (build-field-pages.mjs,
 * build-course-pages.mjs): HTML escaping, the page shell for the course and
 * university pages, and the list of public URLs (the sitemap itself is written by sitemap.mjs).
 *
 * The header lockup and analytics snippet are read out of app.html at
 * build time so generated pages cannot drift from the app; stylesheet
 * versions are content hashes (asset-versions.mjs). */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './requirements-io.mjs';
import { fileHash } from './asset-versions.mjs';

export { fileHash };

export const SITE = 'https://usealtiora.com';

/** The picture shown when any page is shared (og-image.png, built by scripts/build-og-image.mjs). */
// `version` is the ?v= on the URL: the picture's content hash, so apps that cached the old
// picture fetch the new one automatically (sync-assets does the hand-written copies).
const SOCIAL_IMAGE_VERSION = fileHash('og-image.png');
export const SOCIAL_IMAGE = { url: `${SITE}/og-image.png?v=${SOCIAL_IMAGE_VERSION}`, version: SOCIAL_IMAGE_VERSION, width: 1200, height: 630, alt: 'The Altiora logo above a river, a stone bridge and a sunlit university campus' };

/**
 * Link-preview tags every page carries after its og:title / og:description: the site name, the shared
 * picture and the large summary card with the same picture. index.html and app.html carry the same lines by hand.
 * @param {string} [indent]
 */
export function socialImageTags(indent = '  ') {
  return [
    '<meta property="og:site_name" content="Altiora" />',
    `<meta property="og:image" content="${SOCIAL_IMAGE.url}" />`,
    `<meta property="og:image:width" content="${SOCIAL_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${SOCIAL_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${esc(SOCIAL_IMAGE.alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:image" content="${SOCIAL_IMAGE.url}" />`,
  ].map(l => indent + l).join('\n');
}

/**
 * The one Content-Security-Policy, sent as a <meta> directly after <meta charset> on every page.
 * Scripts: the site's own files and the Cloudflare Web Analytics beacon — no inline scripts, no eval.
 * Styles: the site's own files plus inline style attributes. Fonts and images: the site's own.
 * Generated pages get it from pageShell(); index.html and app.html from their csp marked block
 * (build-info-pages.mjs).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** The policy as its <meta> tag. */
export const cspMeta = () => `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`;

/** Directories of generated pages, in sitemap order. */
export const PAGE_DIRS = ['fields', 'courses', 'universities'];
const BROWSE = /** @type {Record<string, string>} */ ({ fields: 'Field guides', courses: 'Courses', universities: 'Universities' });

/** Site-information pages at the root, built by build-info-pages.mjs. */
export const INFO_PAGES = [
  { file: 'privacy.html', label: 'Privacy' },
  { file: 'terms.html', label: 'Terms' },
  { file: 'accessibility.html', label: 'Accessibility' },
  { file: 'how-altiora-works.html', label: 'How it works' },
];
export const SUPPORT_EMAIL = 'support@usealtiora.com';

/**
 * The site-information links every page carries in its footer.
 * @param {string} base  path from the page to the site root ('' or '../')
 * @param {{email?: boolean}} [opts]  email: false where the page already has a support link
 */
export function infoLinksHtml(base, { email = true } = {}) {
  return [...INFO_PAGES.map(p => `<a href="${base}${p.file}">${p.label}</a>`),
    ...(email ? [`<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`] : [])].join(' · ');
}

/** The footer for generated pages (styles.css: footer, .footer-meta). @param {string} base */
export function footerHtml(base) {
  return `<footer>
    <p class="footer-meta">${infoLinksHtml(base)}</p>
  </footer>`;
}

/** @param {unknown} str */
export const esc = str => String(str)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON for a <script type="application/ld+json"> block ("<" cannot end the element). @param {unknown} data */
export const jsonLd = data => JSON.stringify(data).replace(/</g, '\\u003c');

/** Pieces of app.html every generated page repeats. @param {string} [root] */
export function appPieces(root = ROOT) {
  const appHtml = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
  /** @param {RegExp} re @param {string} what */
  const pick = (re, what) => {
    const m = appHtml.match(re);
    if (!m) throw new Error(`Could not find ${what} in app.html.`);
    return m[1] ?? m[0];
  };
  return {
    lockup: pick(/<span class="nav__logo">([\s\S]*?)<\/span>\s*<\/a>/, 'the header lockup'),
    analytics: pick(/<!-- Cloudflare Web Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->/, 'the analytics snippet'),
    stylesV: fileHash('styles.css', root),
    tokensV: fileHash('tokens.css', root),
    designV: fileHash('design.css', root),
    publicV: fileHash('pages.css', root),
  };
}


const PEAK = '<svg viewBox="0 0 88 88" aria-hidden="true" focusable="false"><path fill="currentColor" d="M0 88 41 5l10 19-33 64zM32 88l26-51 26 51H65l-8-15-7 15z"/></svg>';
/** The page in the redesign: the homepage's logo, the three ways to browse, and one way into Altiora. @param {string} base @param {string} start @param {string} body */
const newBody = (base, start, body) => `<body class="alt-page">
  <a class="alt-skip" href="#content">Skip to content</a>
  <header class="pg-top">
    <a class="alt-logo" href="${base || './'}" aria-label="Altiora, home">${PEAK}<span aria-hidden="true">Altiora</span></a>
    <nav aria-label="Main">
      ${PAGE_DIRS.map(d => `<a class="alt-action alt-action--plain" href="${base}${d}/">${BROWSE[d]}</a>`).join('')}
      <a class="alt-action alt-action--quiet" href="${esc(start)}">Check my subjects</a>
    </nav>
  </header>
  <main id="content" tabindex="-1" class="pg-main">${body}
  </main>
  <footer class="pg-foot">
    <nav aria-label="Browse">${PAGE_DIRS.map(d => `<a href="${base}${d}/">${BROWSE[d]}</a>`).join('')}</nav>
    <p>${infoLinksHtml(base)}</p>
  </footer>
</body>`;

/**
 * A full page: one directory below the site root (courses/, universities/)
 * by default, or at the root with base ''.
 * @param {object} p
 * @param {ReturnType<typeof appPieces>} p.pieces
 * @param {string} p.generator   script path, for the "generated file" banner
 * @param {string} p.source      what the page is built from, for the banner
 * @param {string} p.title
 * @param {string} p.description
 * @param {string | null} p.url  canonical URL (null: a page with no address of its own, e.g. 404.html)
 * @param {boolean} [p.noindex]  keep the page out of search results
 * @param {string} p.pagesCssV   cache-busting version for course-pages.css
 * @param {string | null} [p.accent]  field key for the accent colour
 * @param {unknown[]} [p.structuredData]  schema.org objects
 * @param {string} p.body        inner HTML of the page
 * @param {string} [p.base]      path from the page to the site root
 * @param {'old' | 'new'} [p.look]  'new': the redesign (design.css, pages.css; see public-pages.mjs)
 * @param {string} [p.start]     where “Check my subjects” leads: Altiora, with what this page is about
 */
export function pageShell({ pieces, generator, source, title, description, url, pagesCssV, accent = null, structuredData = [], body, base = '../', noindex = false, look = 'old', start = `${base}app.html` }) {
  const accentStyle = accent
    ? ` style="--fo-accent: var(--color-cat-${esc(accent)}); --fo-accent-bg: var(--color-cat-${esc(accent)}-bg);"`
    : '';
  return `<!DOCTYPE html>
<!-- GENERATED FILE — DO NOT EDIT BY HAND.
     Built by ${generator} from ${source}. Any manual edit here is
     overwritten on the next build; change the source data instead. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  ${cspMeta()}
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
${noindex ? '  <meta name="robots" content="noindex" />\n' : ''}${url ? `  <link rel="canonical" href="${esc(url)}" />\n` : ''}  <link rel="icon" href="${base}favicon.png" type="image/png" sizes="32x32" />
  <link rel="icon" href="${base}favicon.svg" type="image/svg+xml" sizes="any" />
  <meta property="og:type" content="website" />
${url ? `  <meta property="og:url" content="${esc(url)}" />\n` : ''}  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
${socialImageTags()}
${structuredData.map(d => `  <script type="application/ld+json">${jsonLd(d)}</script>`).join('\n')}
  <link rel="stylesheet" href="${base}tokens.css?v=${pieces.tokensV}" />
${look === 'new' ? `  <link rel="stylesheet" href="${base}design.css?v=${pieces.designV}" />
  <link rel="stylesheet" href="${base}pages.css?v=${pieces.publicV}" />` : `  <link rel="stylesheet" href="${base}styles.css?v=${pieces.stylesV}" />
  <link rel="stylesheet" href="${base}course-pages.css?v=${pagesCssV}" />`}
  ${pieces.analytics}
</head>
${look === 'new' ? newBody(base, start, body) : `<body>
  <nav class="nav" aria-label="Main navigation">
    <div class="nav__inner">
      <a class="nav__brand" href="${base || './'}" aria-label="Altiora — home" title="Altiora">
        <span class="nav__logo">${pieces.lockup}</span>
        <span class="nav__tagline">Your journey, guided.</span>
      </a>
      <div class="about-wrap"><a class="about-pill" href="${base}app.html">Check my subjects →</a></div>
    </div>
  </nav>
  <main>
    <div class="content">
      <div class="fo cp"${accentStyle}>
${body}
      </div>
    </div>
  </main>
  ${footerHtml(base)}
</body>`}
</html>
`;
}

/**
 * Replace a directory's generated .html files with exactly `pages`
 * (file name → HTML), removing pages that are no longer generated.
 * @param {string} dir  directory under the site root
 * @param {Map<string, string>} pages
 * @param {string} [root]
 */
export function writePages(dir, pages, root = ROOT) {
  const out = path.join(root, dir);
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) {
    if (f.endsWith('.html') && !pages.has(f)) fs.unlinkSync(path.join(out, f));
  }
  for (const [file, html] of pages) fs.writeFileSync(path.join(out, file), html);
}

/**
 * Every public URL: the two site pages, the info pages, and each generated page on disk
 * (index.html is listed as its directory).
 * @param {string} [root]
 */
export function sitemapUrls(root = ROOT) {
  const urls = [`${SITE}/`, `${SITE}/app.html`];
  for (const { file } of INFO_PAGES) if (fs.existsSync(path.join(root, file))) urls.push(`${SITE}/${file}`);
  for (const dir of PAGE_DIRS) {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) continue;
    const files = fs.readdirSync(abs).filter(f => f.endsWith('.html')).sort();
    if (files.includes('index.html')) urls.push(`${SITE}/${dir}/`);
    for (const f of files) if (f !== 'index.html') urls.push(`${SITE}/${dir}/${f}`);
  }
  return urls;
}

/**
 * Replace the block between two HTML comment markers in a file.
 * @param {string} file  path under the site root
 * @param {string} name  marker name: <!-- name:start --> … <!-- name:end -->
 * @param {string} html
 * @param {string} [root]
 */
export function replaceMarkedBlock(file, name, html, root = ROOT) {
  const abs = path.join(root, file);
  const text = fs.readFileSync(abs, 'utf8');
  const START = `<!-- ${name}:start -->`, END = `<!-- ${name}:end -->`;
  if (!text.includes(START) || !text.includes(END)) throw new Error(`${file} is missing the ${name} markers.`);
  fs.writeFileSync(abs, text.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => `${START}${html}${END}`));
}
