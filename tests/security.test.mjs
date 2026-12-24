// @ts-check
// Security hardening: self-hosted fonts (no third-party font service), one Content-Security-Policy on
// every page, nothing in the site that the policy would have to be loosened for, and the one wipe path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../scripts/lib/requirements-io.mjs';
import { CSP, cspMeta } from '../scripts/lib/site-pages.mjs';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tracked = (/** @type {string[]} */ ...globs) => execFileSync('git', ['ls-files', '-co', '--exclude-standard', ...globs], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(f => f && !f.startsWith('prototype/') && fs.existsSync(path.join(ROOT, f)));   // the site. prototype-separation.test.mjs keeps the prototype off main
const HTML = tracked('*.html');
// JavaScript the site serves to a browser (not the Node tooling or the tests).
const SHIPPED_JS = tracked('*.js').filter(f => !/^(scripts|tests|node_modules|research)\//.test(f));

test('fonts are self-hosted: nothing references the Google Fonts hosts', () => {
  // Spelt in two parts so this file does not match itself.
  const hosts = ['fonts.' + 'googleapis.com', 'fonts.' + 'gstatic.com'];
  const files = tracked('*.html', '*.css', '*.js', '*.mjs');
  assert.ok(files.length > 450, `only ${files.length} files`);
  for (const f of files) {
    const text = read(f);
    for (const h of hosts) assert.ok(!text.includes(h), `${f} references ${h}`);
  }
});

test('fonts: the site draws with typefaces the device already has, so no page downloads one', () => {
  const css = tracked('*.css');
  assert.deepEqual(css.sort(), ['app.css', 'design.css', 'pages.css', 'tokens.css'], 'one set of stylesheets, each with a job');
  for (const f of [...css, ...HTML]) {
    const text = read(f);
    if (f.endsWith('.css')) {   // one stray bracket silently drops the rules after it
      let depth = 0;
      for (const ch of text.replace(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'/g, '')) { if (ch === '{') depth += 1; if (ch === '}') depth -= 1; assert.ok(depth >= 0, `${f}: an extra closing bracket`); }
      assert.equal(depth, 0, `${f}: a bracket left open`);
    }
    assert.doesNotMatch(text, /@font-face|@import|\.woff2?|rel="preload" as="font"/, f);
    assert.doesNotMatch(text, /Bricolage|Hanken|Space Mono|Lora|Jakarta|JetBrains/, `${f} names a typeface the site no longer has`);
  }
  assert.ok(!fs.existsSync(path.join(ROOT, 'fonts')));
  // Every --token a stylesheet or page asks for exists, so nothing falls back by accident.
  const tokens = read('tokens.css'), all = css.map(read).join('\n') + HTML.map(read).join('\n');
  const asked = new Set([...(all + tracked('*.js').map(read).join('\n')).matchAll(/var\((--[a-z0-9-]+)\s*\)/g)].map(m => m[1]));
  const made = new Set([...all.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
  for (const set of ['--w', '--h', '--step']) made.add(set);   // given per element by the scripts
  assert.deepEqual([...asked].filter(t => !made.has(t)), []);
  assert.doesNotMatch(tokens, /--(ce|color|font|text|space|radius)-/, 'the older set is gone');
  // Every page loads tokens.css, at the version of its contents (asset-versions.test.mjs checks every asset on every page).
  for (const f of HTML) assert.match(read(f), /<link rel="stylesheet" href="[./]*tokens\.css\?v=[0-9a-f]{8}"/, f);
  const tokensV = read('app.html').match(/tokens\.css\?v=([0-9a-f]{8})"/)?.[1];
  assert.ok(tokensV);
  assert.ok(read('index.html').includes(`tokens.css?v=${tokensV}"`));
});

test('Content-Security-Policy: the constant is the agreed policy', () => {
  assert.equal(CSP, "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; "
    + "font-src 'self'; img-src 'self' data:; connect-src 'self' https://cloudflareinsights.com; manifest-src 'self'; object-src 'none'; "
    + "base-uri 'self'; form-action 'self'");
  const script = /script-src ([^;]+)/.exec(CSP)?.[1] ?? '';
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval|\*|data:|blob:/);
});

test('Content-Security-Policy: exactly one on every page, identical to the constant, directly after <meta charset>', () => {
  assert.ok(HTML.length >= 411, `only ${HTML.length} pages`);
  const meta = cspMeta();
  for (const f of HTML) {
    const html = read(f);
    assert.equal((html.match(/http-equiv="Content-Security-Policy"/gi) ?? []).length, 1, f);
    assert.ok(html.includes(meta), `${f}: policy differs from the constant`);
    // Directly after <meta charset> (the two hand-written pages wrap it in their csp markers).
    assert.match(html, /<meta charset="UTF-8"\s*\/?>\n\s*(?:<!-- csp:start -->)?<meta http-equiv="Content-Security-Policy"/, f);
    // Before any script or stylesheet.
    const at = html.indexOf(meta);
    const first = html.search(/<script[\s>]|<link[^>]+rel="stylesheet"|<style[\s>]/);
    assert.ok(first === -1 || at < first, `${f}: something loads before the policy`);
  }
});

test('nothing the policy would block: no inline scripts, no inline event handlers, no eval', () => {
  const HANDLER = /<[a-zA-Z][^<>]*\son[a-z]+\s*=/;                    // an on…= attribute inside a tag
  for (const f of HTML) {
    const html = read(f);
    // Every <script> either has a src or is a JSON-LD data block.
    for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
      assert.ok(/\bsrc=/.test(m[1]) || /type="application\/ld\+json"/.test(m[1]), `${f}: inline <script${m[1]}>`);
    }
    assert.doesNotMatch(html, HANDLER, f);
    assert.doesNotMatch(html, /href="javascript:/i, f);
  }
  assert.ok(SHIPPED_JS.includes('main.js') && SHIPPED_JS.includes('strengths-param.js') && SHIPPED_JS.includes('about-pill.js'));
  for (const f of SHIPPED_JS) {
    const js = read(f);
    assert.doesNotMatch(js, HANDLER, `${f}: inline event handler in a template`);
    assert.doesNotMatch(js, /\bnew\s+Function\b|(?<![.\w])eval\s*\(|set(?:Timeout|Interval)\(\s*['"`]/, f);
  }
  // Every script a page loads from the site itself exists.
  for (const f of ['index.html', 'app.html']) {
    for (const m of read(f).matchAll(/<script[^>]+src="([^":]+?)(?:\?v=[^"]+)?"/g)) assert.ok(fs.existsSync(path.join(ROOT, m[1])), `${f} → ${m[1]}`);
  }
});

test('the scripts download together: the policy tag stops the browser looking ahead, so each one after the first two is deferred', () => {
  const tags = [...read('app.html').matchAll(/<script\b([^>]*\bsrc="(?!https:)([^"?]+)[^>]*)>/g)].map(m => ({ attrs: m[1], src: m[2] }));
  assert.ok(tags.length > 40);
  assert.deepEqual(tags.slice(0, 2).map(t => t.src), ['boot.js', 'first-questions.js']); assert.equal(tags.at(-1)?.src, 'main.js');   // deferred scripts run in this order
  // These say the page is opening and ask the first questions, so they run at once. Asked for early, so nothing waits for them.
  for (const t of tags.slice(0, 2)) { assert.doesNotMatch(t.attrs, /\bdefer\b/, t.src); assert.match(read('app.html'), new RegExp(`<link rel="preload" as="script" href="${/src="([^"]+)"/.exec(t.attrs)?.[1].replace(/[.?]/g, '\\$&')}"`), `${t.src}: the same address`); }
  for (const t of tags.slice(2)) assert.match(t.attrs, /^\s*defer\s/, `${t.src} would hold up every script after it`);
  // A deferred script runs when the page has been read, so none may wait for an event that tells it so.
  for (const t of tags) assert.doesNotMatch(read(t.src), /DOMContentLoaded|document\.readyState|document\.write\(/, t.src);
});

test('erase my plan: the wipe removes every key the site owns and the session marker, and writes nothing back', () => {
  const mk = () => {
    const m = new Map();
    return { m, api: { getItem: (/** @type {string} */ k) => (m.has(k) ? m.get(k) : null), setItem: (/** @type {string} */ k, /** @type {string} */ v) => { m.set(k, String(v)); }, removeItem: (/** @type {string} */ k) => { m.delete(k); } } };
  };
  const local = mk(), session = mk();
  local.m.set('someone-elses-key', 'kept');
  session.m.set('openStrengthsMode', 'true');
  /** @type {any} */
  const ctx = { window: { localStorage: local.api, sessionStorage: session.api }, TextEncoder, console };
  vm.createContext(ctx);
  vm.runInContext(`${read('state.js')}\nthis.AltioraState = AltioraState;`, ctx);
  const S = ctx.AltioraState;
  S.setProfile({ qualificationSystem: 'UK_A_Level', subjects: ['Mathematics'], yearGroup: 'Year 12' });
  S.addToShortlist('uk-maths-durham');
  S.setStatementDraft('q1', 'A draft.');
  assert.deepEqual([...S.OWNED_KEYS], ['altiora_state_v1', 'altiora_before_v6']);
  local.m.set(S.RECOVERY_KEY, '{}');   // written only when an old save is upgraded
  assert.equal(S.SESSION_MARKER, 'openStrengthsMode');
  for (const k of S.OWNED_KEYS) assert.ok(local.m.has(k), `${k} saved before the wipe`);

  S.erasePlan();
  for (const k of S.OWNED_KEYS) assert.ok(!local.m.has(k), `${k} removed`);
  assert.ok(!session.m.has('openStrengthsMode'));
  assert.equal(local.m.get('someone-elses-key'), 'kept');           // only the site's own keys
  // The page still running must not save anything back before it reloads.
  S.addToShortlist('uk-maths-oxford');
  S.setStatementDraft('q1', 'Typed after the wipe.');
  for (const k of S.OWNED_KEYS) assert.ok(!local.m.has(k), `${k} stays removed`);
  assert.deepEqual([...S.getState().profile.subjects], []);
  // It is the only wipe in the site's code, and the session marker name matches the one that sets it.
  assert.match(read('strengths-param.js'), /sessionStorage\.setItem\('openStrengthsMode'/);
  for (const f of SHIPPED_JS.filter(f => f !== 'state.js')) assert.doesNotMatch(read(f), /localStorage\.(removeItem|clear)\(/, f);
  assert.equal((read('state.js').match(/localStorage\.removeItem\(k\)/g) ?? []).length, 1);
});

test('erase my plan: the control on Your profile, its note and the confirmation wording', () => {
  const main = read('main.js');
  assert.match(main, /data-plan-save>Save my plan to a file<\/button>[\s\S]{1,120}data-plan-restore>Restore my plan from a file<\/button>[\s\S]{1,400}data-plan-erase>Delete my profile and plan from this device<\/button>/);
  assert.ok(main.includes('On a shared or school computer, delete your plan when you finish.'));
  assert.match(read('app.html'), /<input id="backupImportFile"/);
  assert.ok(main.includes("title: 'Delete your plan from this device?'"));
  assert.ok(main.includes("confirmLabel: 'Delete everything'"));
  assert.ok(main.includes('This deletes everything Altiora has saved in this browser: your profile, grades, saved courses, plan, dates, notes, story and statement drafts. It can’t be undone.'));
  assert.match(read('privacy.html'), /You can also erase your plan on the website itself: open Profile and choose “Delete my profile and plan from this device”\./);
  // The policy no longer mentions Google Fonts (self-hosted). It does say what opening a Google Calendar link sends.
  assert.doesNotMatch(read('privacy.html'), /Google Fonts|fonts\.google/);
  assert.match(read('privacy.html'), /Google Calendar links<\/strong> are the one exception/);
});
