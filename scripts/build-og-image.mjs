#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════
 * Altiora — build-og-image.mjs
 *
 * Renders og-image.png (1200×630), the picture shown when a link to any
 * Altiora page is shared (WhatsApp, iMessage, Instagram, LinkedIn, X…):
 * the river and campus from the homepage, with the logo's peak in the sky
 * above it. The peak's shape comes from favicon.svg. No words.
 *
 * Crop-safe: some apps show only the central square of the picture, so the
 * peak and the dome sit inside the central 630×630. The build fails if the
 * peak doesn't.
 *
 * Saved with 256 colours, which keeps a painted picture small enough for
 * the apps that skip large previews. The build fails over MAX_KB.
 *
 * Dev tooling only. Run after changing favicon.svg or the artwork, then
 * `npm run build-pages` so its content-hash ?v= updates everywhere:
 *   node scripts/build-og-image.mjs  (playwright-core; python3 with Pillow)
 * CHROMIUM_PATH overrides the browser binary.
 * ═══════════════════════════════════════════════════════════════ */
/* global document */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'og-image.png');
const peak = /<path[^>]* d="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8'))?.[1];
const token = (/** @type {string} */ name) => new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(fs.readFileSync(path.join(ROOT, 'tokens.css'), 'utf8'))?.[1];
const paper = token('--alt-paper'), forest = token('--alt-forest');
if (!peak || !paper || !forest) throw new Error('Could not read the peak from favicon.svg, or its colours from tokens.css.');
const art = `data:image/jpeg;base64,${fs.readFileSync(path.join(ROOT, 'images/campus-wide-2172.jpg')).toString('base64')}`;

const W = 1200, H = 630, SQUARE = 630, CLEAR = 60, MAX_KB = 600;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.setContent(`<!DOCTYPE html><html><body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative;background:${paper}">
  <img src="${art}" alt="" style="position:absolute;left:-330px;bottom:0;width:1620px;-webkit-mask-image:linear-gradient(transparent,#000 30%)">
  <svg viewBox="0 0 84 83" width="136" style="position:absolute;left:532px;top:62px"><path transform="translate(0 -5)" fill="${forest}" d="${peak}"/></svg></body></html>`);
await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
const box = await page.locator('svg path').boundingBox();
if (!box || box.x < (W - SQUARE) / 2 + CLEAR || box.x + box.width > (W + SQUARE) / 2 - CLEAR || box.y < CLEAR) throw new Error(`The peak (${JSON.stringify(box)}) is too near the edge of the central square.`);
await page.screenshot({ path: OUT });
await browser.close();
execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image; p = sys.argv[1]; Image.open(p).convert("RGB").quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)', OUT]);
const kb = Math.round(fs.statSync(OUT).size / 1024);
if (kb > MAX_KB) throw new Error(`og-image.png is ${kb} KB: some apps won't show it.`);
console.log(`og-image.png  ${W}×${H}  ${kb} KB  peak ${Math.round(box.x)}–${Math.round(box.x + box.width)}, ${Math.round(box.y)}–${Math.round(box.y + box.height)}`);
