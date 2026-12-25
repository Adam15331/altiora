// @ts-check
/* global document, localStorage, sessionStorage, window */
/* What every browser test needs: a small server for this folder, a browser, and a student to open the site as. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { after, before } from 'node:test';

export const ROOT = resolve(process.env.ALTIORA_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
export const KEY = 'altiora_state_v1';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' });
const server = createServer(async (q, res) => {
  const f = normalize(decodeURIComponent(new URL(q.url || '/', 'http://x').pathname)).replace(/^([/\\])+/, '') || 'index.html';
  try { const b = await readFile(join(ROOT, f)); res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
/** @type {any} */ let browser;
export const site = { base: '' };
before(async () => {
  await new Promise(r => { server.listen(0, '127.0.0.1', () => r(null)); });
  site.base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
});
after(async () => { await browser?.close(); server.close(); });

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', acceptDownloads: true };
/**
 * A page, before it goes anywhere. Nothing outside this folder is fetched; `route` may hold or refuse a file.
 * The page has: errors, ready(), at(view), view(), text(), saved(), done().
 * @param {{state?: any, on?: string, route?: (r: any) => any, context?: any}} [o]
 * @returns {Promise<any>}
 */
export async function visit({ state = null, on = '2026-12-24T10:00:00', route, context = {} } = {}) {
  const ctx = await browser.newContext({ ...PHONE, ...context }), p = await ctx.newPage();
  await ctx.route('**/*', (/** @type {any} */ r) => (!r.request().url().startsWith(site.base) ? r.abort() : route ? route(r) : r.continue()));
  p.setDefaultTimeout(6000);
  p.errors = [];
  p.on('pageerror', (/** @type {Error} */ e) => p.errors.push(e.message));
  await p.clock.setFixedTime(new Date(on));
  if (state) await p.addInitScript(([k, s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, typeof state === 'string' ? state : JSON.stringify(state)]);
  p.ready = () => p.waitForFunction(() => /** @type {any} */ (window).AltioraBoot?.state === 'ready');
  p.go = async (/** @type {string} */ url) => { await p.goto(site.base + url); await p.ready(); return p; };
  p.at = async (/** @type {string} */ h) => { await p.evaluate((/** @type {string} */ x) => new Promise(ok => { if (window.location.hash.slice(1) === x) { ok(null); return; } window.addEventListener('hashchange', () => setTimeout(ok, 20), { once: true }); window.location.hash = x; }), h); return p; };
  p.view = () => p.evaluate(() => document.body.dataset.view);
  p.text = () => p.locator('#main').innerText();
  p.saved = () => p.evaluate((/** @type {string} */ k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
  p.done = () => ctx.close();
  return p;
}
/** The site opened as this student, on this screen. @param {any} state @param {string} [view] @param {any} [o] */
export async function open(state, view = '', o = {}) { return (await visit({ state, ...o })).go(`/app.html${view ? `#${view}` : ''}`); }

/** Every item, three pages at a time: more at once is slower than the pages' own time limit on a small machine. @param {any[]} list @param {(x: any) => Promise<any>} fn */
export async function few(list, fn) { const left = [...list]; await Promise.all([1, 2, 3].map(async () => { while (left.length) await fn(left.shift()); })); }

export const MFP = ['Mathematics', 'Further Mathematics', 'Physics'];
/** A plan as it is saved. @param {any} [profile] @param {any} [rest] */
export const plan = (profile = {}, rest = {}) => ({ schemaVersion: 8, profile: { qualificationSystem: 'UK_A_Level', subjects: MFP, predictedGrades: { Mathematics: 'A*', 'Further Mathematics': 'A', Physics: 'A*' }, yearGroup: 'Year 13', yearsUntilApplication: 0, yearSetAt: '2026-09-05T09:00:00.000Z', ...profile }, shortlist: [], meta: { hasOnboarded: true }, ...rest });
