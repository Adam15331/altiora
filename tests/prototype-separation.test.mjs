// @ts-check
// This branch carries a prototype the site must never ship. security.test.mjs checks the site; this file checks that the prototype
// stays apart from it, and holds the page students test to the rules that matter to them. The file exists only on the prototype branch:
// main has no prototype, and its own checks still read every file there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../scripts/lib/requirements-io.mjs';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const git = (/** @type {string[]} */ ...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const files = git('ls-files', '-co', '--exclude-standard').split('\n').filter(f => f && fs.existsSync(path.join(ROOT, f)));
const PROTO = files.filter(f => f.startsWith('prototype/')), SITE = files.filter(f => !f.startsWith('prototype/'));
const DIR = 'prototype/phase-6a/', PAGE = `${DIR}index.html`;

/** Where this run is headed: main itself, or a pull request into it. @param {Record<string, string | undefined>} env @param {string} branch */
const forMain = (env, branch) => env.GITHUB_BASE_REF === 'main' || env.GITHUB_REF === 'refs/heads/main' || branch === 'main';

test('the prototype can’t reach main: a pull request into main, or main itself, fails while the folder is there', () => {
  assert.ok(forMain({ GITHUB_BASE_REF: 'main' }, '') && forMain({ GITHUB_REF: 'refs/heads/main' }, '') && forMain({}, 'main'));
  assert.ok(!forMain({ GITHUB_REF: 'refs/heads/claude/some-branch' }, 'claude/some-branch'));
  assert.ok(!(PROTO.length && forMain(process.env, git('branch', '--show-current'))), 'prototype/ must not be merged into main. Rebuild what is approved as production code.');
});

test('the site never points to the prototype', () => {
  const served = SITE.filter(f => /\.(html|js|css|xml|txt|webmanifest)$/.test(f) && !/^(tests|scripts|docs|research)\//.test(f));
  assert.ok(served.length > 450 && served.includes('app.html') && served.includes('sitemap.xml'));
  for (const f of served) assert.doesNotMatch(read(f), /prototype\/|phase-6a/, f);
  assert.ok(!files.some(f => /^robots\.txt$/.test(f) && /prototype/.test(read(f))));
});

test('the page students test: not indexed, no inline script, no eval, nothing loaded from another site', () => {
  const html = read(PAGE), scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map(m => /\bsrc="([^"]+)"/.exec(m[1])?.[1]);
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(scripts.length > 20 && scripts.every(Boolean), 'every script has a file');
  assert.doesNotMatch(html, /<[a-zA-Z][^<>]*\son[a-z]+\s*=|href="javascript:/i);
  for (const src of [...scripts, ...[...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map(m => m[1])]) {
    assert.doesNotMatch(String(src), /^(https?:)?\/\//); assert.ok(fs.existsSync(path.join(ROOT, DIR, String(src).split('?')[0])), String(src));
  }
  for (const src of scripts.filter(s => !s?.startsWith('../'))) assert.doesNotMatch(read(DIR + src), /\bnew\s+Function\b|(?<![.\w])eval\s*\(|\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/, src);
});

test('the prototype can’t touch a real plan: its storage guard runs before anything else, and it uses the site’s own files', () => {
  const scripts = [...read(PAGE).matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map(m => m[1]);
  assert.equal(scripts[0], 'storage.js');
  assert.match(read(`${DIR}storage.js`), /const PREFIX = 'altiora-proto-6a:'/);
  for (const f of ['../../state.js', '../../course-assessment.js', '../../target-comparison.js', '../../data/courseRequirements.js', '../../data/requirements/2027.js']) assert.ok(scripts.includes(f), `${f}: a copy could drift from the site`);
  assert.ok(!PROTO.some(f => /(courseRequirements|\/2027)\.js$/.test(f)), 'no second copy of the requirements');
});
