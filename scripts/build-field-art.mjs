/* Draws one small scene for each field of study (images/fields/<field>.webp) and a few
 * imagined campuses for the university pages (images/campus/<name>.webp), in the colours
 * of the campus artwork. Original drawings: no
 * photograph, no other artist's work, and no real building.
 *
 * Development only. Run it after changing a drawing:
 *   CHROMIUM_PATH=/path/to/chromium node scripts/build-field-art.mjs
 * Pass a field or campus id to draw one, or "campus" for all the campuses. The website only loads the saved pictures.
 */
/* global document, Image */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const W = 720, H = 450, SHORE = 330;
const STONE = '#ead7a8', SHADE = '#cdb078', DEEP = '#a98a55', SLATE = '#8f9ca0', SLATE2 = '#6f7f84', LINE = '#6d5c3c', GLASS = '#c9dcd2';

/** The same picture every time: a small seeded generator. @param {string} seed */
function random(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h += 0x6d2b79f5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const poly = (points, fill, more = '') => `<polygon points="${points}" fill="${fill}" ${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, width = 1.4, colour = LINE, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" ${more}/>`;
const range = n => [...Array(n).keys()];

const GREENS = [['#7d9850', '#a9bb63', '#5b7a43'], ['#5f8450', '#8fa95c', '#446a42'], ['#94a655', '#c3c970', '#6d8648']];
function tree(r, x, y, size, kind = 0) {
  const [mid, light, dark] = GREENS[kind];
  const blob = (cx, cy, s, fill, o) => `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${s.toFixed(1)}" ry="${(s * 0.82).toFixed(1)}" fill="${fill}" opacity="${o}"/>`;
  return `${rect(x - size * 0.06, y - size * 0.5, size * 0.12, size * 0.5, '#7b6544')}
    ${range(9).map(() => blob(x + (r() - 0.5) * size * 0.95, y - size * (0.45 + r() * 0.6), size * (0.24 + r() * 0.12), dark, 0.85)).join('')}
    ${range(12).map(() => blob(x + (r() - 0.55) * size * 0.85, y - size * (0.6 + r() * 0.55), size * (0.17 + r() * 0.1), mid, 0.9)).join('')}
    ${range(12).map(() => blob(x + (r() - 0.65) * size * 0.75, y - size * (0.75 + r() * 0.45), size * (0.07 + r() * 0.07), light, 0.8)).join('')}`;
}
const bushes = (r, from, to, y, size = 26) => range(Math.round((to - from) / (size * 0.8))).map(i => tree(r, from + i * size * 0.8, y + r() * 5, size * (0.8 + r() * 0.5), Math.floor(r() * 3))).join('');
const windows = (x, y, cols, rows, dx, dy, w, h, fill = '#8b7a55') => range(cols).flatMap(i => range(rows).map(j => path(`M${x + i * dx} ${y + j * dy + h} v${-h + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 v${h - w / 2} z`, fill, 'opacity=".75"'))).join('');
/** A long stone range with a pitched roof. */
const hall = (x, y, w, h, cols, roof = SLATE) => `${rect(x, y, w, h, STONE)}${rect(x + w * 0.72, y, w * 0.28, h, SHADE, 'opacity=".45"')}${poly(`${x - 5},${y} ${x + 12},${y - 24} ${x + w - 12},${y - 24} ${x + w + 5},${y}`, roof)}${line(`M${x - 5} ${y} h${w + 10} M${x} ${y + h / 2} h${w}`, 1.2)}${windows(x + 12, y + 9, cols, h > 60 ? 2 : 1, (w - 20) / cols, h / 2, 9, 19)}`;
const spire = (x, y, w, h) => `${rect(x, y, w, h, STONE)}${rect(x + w * 0.6, y, w * 0.4, h, SHADE, 'opacity=".55"')}${poly(`${x - 3},${y} ${x + w / 2},${y - h * 0.8} ${x + w + 3},${y}`, SLATE)}${poly(`${x + w / 2},${y - h * 0.8} ${x + w + 3},${y} ${x + w / 2},${y}`, SLATE2, 'opacity=".6"')}${windows(x + w / 2 - 5, y + 10, 1, 2, 0, h * 0.42, 10, 24)}${line(`M${x} ${y} h${w}`, 1.2)}`;
const person = (x, y, coat, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${path('M-5 0 L-4 -17 Q0 -21 4 -17 L5 0 Z', coat)}<circle cx="0" cy="-23" r="4.2" fill="#8c5f42"/>${path('M-4.3 -23 a4.3 4.3 0 0 1 8.6 0 z', '#3a2c22')}</g>`;
const boat = (x, y, sail) => `${poly(`${x},${y - 6} ${x},${y - 58} ${x + 30},${y - 10}`, sail)}${poly(`${x - 3},${y - 8} ${x - 3},${y - 48} ${x - 22},${y - 8}`, '#f6eccf')}${line(`M${x - 1} ${y - 62} V${y}`, 2)}${path(`M${x - 30} ${y - 5} H${x + 34} Q${x + 26} ${y + 9} ${x} ${y + 9} Q${x - 22} ${y + 9} ${x - 30} ${y - 5} Z`, '#7b5a3a')}`;

/** What stands on the far bank in each picture. `front` is drawn over the water. */
const SCENES = {
  engineering: r => ({ back: `${hall(24, 262, 150, 62, 6)}${spire(150, 226, 28, 96)}${bushes(r, 10, 190, 334, 30)}${bushes(r, 560, 720, 332, 34)}`,
    front: `${[214, 500].map(x => `${rect(x - 11, 150, 22, 226, STONE)}${rect(x + 2, 150, 9, 226, SHADE, 'opacity=".7"')}${rect(x - 15, 142, 30, 12, SHADE)}${path(`M${x - 5} 262 v-60 a5 5 0 0 1 10 0 v60 z`, '#8b7a55', 'opacity=".55"')}`).join('')}
      ${line('M0 232 Q110 252 214 152 Q357 322 500 152 Q610 252 720 232', 4, '#5d6d68')}
      ${range(27).map(i => { const x = 230 + i * 10; const t = (x - 214) / 286, y = 152 * (1 - t) ** 2 + 2 * 322 * t * (1 - t) + 152 * t * t; return line(`M${x} ${y.toFixed(1)} V292`, 1.3, '#5d6d68'); }).join('')}
      ${rect(0, 290, W, 12, SHADE)}${rect(0, 288, W, 4, STONE)}${line('M0 302 H720', 1.6)}${range(48).map(i => line(`M${i * 15} 288 v-9`, 1.1)).join('')}${line('M0 279 H720', 1.4)}${person(330, 288, '#9a4f3c')}${person(346, 288, '#3f6273', 0.95)}` }),
  cs: r => ({ back: `${rect(250, 160, 240, 170, '#e7dcbc')}${rect(418, 160, 72, 170, SHADE, 'opacity=".45"')}${rect(240, 150, 260, 12, SLATE)}${range(11).flatMap(i => range(6).map(j => rect(263 + i * 20, 174 + j * 25, 13, 16, r() > 0.42 ? '#f4d37c' : '#7f9896', 'opacity=".92"'))).join('')}
      ${line('M452 150 V92 M452 104 l-13 12 M452 104 l13 12', 2.4, '#5d6d68')}<circle cx="452" cy="90" r="4" fill="#c4623f"/>${path('M292 150 q-4 -34 30 -36 z', '#dfe5dc')}${line('M292 150 q-4 -34 30 -36 M307 130 l14 -2', 1.8, '#5d6d68')}
      ${hall(90, 268, 150, 60, 6)}${hall(500, 268, 150, 60, 6)}${bushes(r, 60, 250, 338, 32)}${bushes(r, 490, 700, 338, 34)}`, front: '' }),
  mathematics: r => ({ back: `${rect(278, 232, 164, 92, STONE)}${rect(390, 232, 52, 92, SHADE, 'opacity=".5"')}${range(8).map(i => rect(286 + i * 20.5, 236, 7, 86, '#f5e8c4')).join('')}${rect(268, 222, 184, 12, SHADE)}${path('M288 222 a72 72 0 0 1 144 0 z', SLATE)}${path('M360 150 a72 72 0 0 1 72 72 h-40 q0 -50 -32 -72 z', SLATE2, 'opacity=".5"')}${line('M360 150 V222 M360 150 Q318 170 314 222 M360 150 Q402 170 406 222', 1.3, '#eef0e6')}${rect(352, 132, 16, 20, STONE)}${path('M350 132 a10 10 0 0 1 20 0 z', SLATE)}
      ${[96, 70, 44, 20].map((s, i) => `<ellipse cx="560" cy="318" rx="${s}" ry="${s * 0.17}" fill="${i % 2 ? '#dbe0a4' : '#87a05a'}"/>`).join('')}${poly('552,318 562,268 572,318', DEEP)}${[96, 70, 44, 20].map((s, i) => `<ellipse cx="158" cy="318" rx="${s}" ry="${s * 0.17}" fill="${i % 2 ? '#dbe0a4' : '#87a05a'}"/>`).join('')}${tree(r, 158, 318, 74, 1)}
      ${bushes(r, 0, 60, 330, 44)}${bushes(r, 668, 720, 330, 44)}`, front: '' }),
  physics: r => ({ sky: ['#3f5f68', '#d9b98a'], back: `${range(46).map(() => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 170).toFixed(0)}" r="${(0.7 + r() * 1.5).toFixed(1)}" fill="#fff6d8" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`).join('')}${line('M560 40 l46 22', 1.8, '#fff6d8', 'opacity=".8"')}
      ${path('M230 330 Q360 262 500 330 z', '#5d7a52')}${rect(302, 212, 116, 88, STONE)}${rect(376, 212, 42, 88, SHADE, 'opacity=".6"')}${rect(294, 204, 132, 10, SHADE)}${path('M298 204 a62 62 0 0 1 124 0 z', '#b9c3bf')}${path('M360 142 a62 62 0 0 1 62 62 h-34 q-2 -44 -28 -62 z', SLATE2, 'opacity=".55"')}${path('M332 204 Q330 164 352 143 L372 144 Q352 166 354 204 z', '#22393d')}
      <g transform="rotate(-38 346 176)">${rect(322, 168, 74, 13, '#e2e4d8')}${rect(390, 165, 9, 19, '#c4623f')}</g>${windows(316, 228, 4, 1, 26, 0, 12, 30, '#f4d37c')}${hall(110, 276, 130, 50, 5, SLATE2)}${bushes(r, 40, 230, 336, 34)}${bushes(r, 480, 720, 336, 40)}`, front: '' }),
  architecture: r => ({ back: `${rect(230, 214, 200, 112, STONE)}${range(5).map(i => path(`M${244 + i * 36} 326 v-42 a13 13 0 0 1 26 0 v42 z`, '#8b7a55', 'opacity=".55"')).join('')}${windows(250, 226, 5, 1, 36, 0, 14, 26)}${path('M430 214 h84 v112 h-84 z', '#efe3c0')}${range(5).map(i => line(`M${432 + i * 20} 186 V326`, 2, '#8a6c44')).join('')}${range(5).map(i => line(`M430 ${198 + i * 30} H516`, 2, '#8a6c44')).join('')}${range(4).map(i => line(`M${432 + i * 20} ${228 + (i % 2) * 30} l20 30`, 1.4, '#8a6c44')).join('')}
      ${path('M230 214 a100 62 0 0 1 200 0 z', SLATE)}${line('M330 152 V214 M280 160 L262 214 M380 160 L398 214', 1.3, '#eef0e6')}${line('M556 326 V92 M546 326 V92 M546 110 h10 M546 140 h10 M546 170 h10 M546 200 h10 M546 230 h10 M546 260 h10 M546 290 h10', 2, '#b0673f')}${line('M388 96 H622 M388 90 H600 M551 72 L400 92 M551 72 L616 92 M551 72 V96', 2, '#b0673f')}${line('M430 96 V176', 1.2)}${rect(418, 176, 24, 13, STONE)}${bushes(r, 60, 222, 336, 36)}${bushes(r, 580, 720, 336, 38)}`, front: '' }),
  medicine: r => ({ back: `${hall(150, 238, 178, 86, 7)}${hall(402, 238, 178, 86, 7)}${rect(322, 196, 86, 128, STONE)}${rect(380, 196, 28, 128, SHADE, 'opacity=".5"')}${poly('314,196 365,158 416,196', SHADE)}${rect(348, 118, 34, 44, STONE)}${path('M344 118 a21 21 0 0 1 42 0 z', SLATE)}<circle cx="365" cy="140" r="11" fill="#fbf5e6" stroke="${LINE}" stroke-width="1.4"/>${line('M365 140 V133 M365 140 h5', 1.6)}${path('M352 324 v-40 a13 13 0 0 1 26 0 v40 z', '#6b5a3b')}${windows(334, 212, 3, 1, 23, 0, 12, 30)}
      ${range(6).map(i => { const x = 96 + i * 92 + (i > 2 ? 26 : 0); return `${path(`M${x} 330 h64 l-7 -12 h-50 z`, '#8a6a45')}${range(12).map(k => `<circle cx="${x + 10 + (k % 6) * 9}" cy="${316 - Math.floor(k / 6) * 6}" r="5" fill="${['#7d9850', '#b98bb0', '#a9bb63', '#e0b95c', '#7d9850', '#c98a72'][(k + i) % 6]}"/>`).join('')}`; }).join('')}${tree(r, 60, 332, 84, 2)}${tree(r, 676, 332, 90, 1)}`, front: '' }),
  'natural-sciences': r => ({ back: `${[[196, 246, 84], [444, 246, 84]].map(([x, y, w]) => `${rect(x, y, w, 80, GLASS)}${path(`M${x} ${y} a${w / 2} 34 0 0 1 ${w} 0 z`, '#dbe8dd')}${range(7).map(i => line(`M${x + i * (w / 6)} ${y - (i % 6 ? 20 : 0)} V326`, 1.3, '#f7f5e8')).join('')}${line(`M${x} ${y} h${w} M${x} ${y + 34} h${w}`, 2, '#f7f5e8')}`).join('')}
      ${rect(280, 206, 164, 120, GLASS)}${path('M280 206 a82 84 0 0 1 164 0 z', '#dbe8dd')}<g opacity=".8">${tree(r, 330, 324, 92, 1)}${tree(r, 396, 324, 108, 0)}${tree(r, 238, 326, 58, 2)}${tree(r, 486, 326, 58, 0)}</g>${range(9).map(i => line(`M${280 + i * 20.5} 206 V326`, 1.6, '#f7f5e8')).join('')}${range(5).map(i => line(`M362 122 Q${300 + i * 31} 150 ${290 + i * 36} 206`, 1.6, '#f7f5e8')).join('')}${line('M280 206 h164 M280 246 h164 M280 286 h164', 2, '#f7f5e8')}${rect(355, 108, 14, 16, '#f7f5e8')}
      ${tree(r, 92, 334, 118, 0)}${tree(r, 632, 334, 132, 2)}${bushes(r, 140, 200, 338, 24)}${bushes(r, 530, 590, 338, 24)}`, front: '' }),
  psychology: r => ({ back: `${hall(420, 256, 230, 70, 9)}${spire(612, 218, 28, 106)}${bushes(r, 400, 720, 338, 28)}
      ${path('M176 340 Q190 250 180 196 Q200 190 212 196 Q206 260 226 340 z', '#7b6544')}${range(56).map(() => { const x = 60 + r() * 270, top = 120 + Math.abs(x - 195) * 0.28 + r() * 26, len = 80 + r() * 90, k = GREENS[2][Math.floor(r() * 3)]; return `<path d="M${x.toFixed(0)} ${top.toFixed(0)} q${((x - 195) * 0.12).toFixed(0)} ${(len / 2).toFixed(0)} ${((x - 195) * 0.08).toFixed(0)} ${len.toFixed(0)}" stroke="${k}" stroke-width="${(5 + r() * 9).toFixed(0)}" stroke-linecap="round" fill="none" opacity=".72"/>`; }).join('')}
      ${rect(292, 306, 92, 6, '#8a6a45')}${rect(292, 292, 92, 4, '#8a6a45')}${line('M298 312 v16 M378 312 v16', 3.4, '#6b5236')}${person(320, 310, '#9a4f3c', 1.25)}${person(354, 310, '#3f6273', 1.25)}`, front: '' }),
  law: r => ({ back: `${range(5).map(i => rect(196 - i * 9, 296 + i * 7, 328 + i * 18, 8, i % 2 ? SHADE : STONE)).join('')}${rect(204, 176, 312, 120, '#d8c18b')}${range(8).map(i => `${rect(212 + i * 40.5, 180, 15, 116, '#f5e8c4')}${rect(221 + i * 40.5, 180, 6, 116, SHADE, 'opacity=".8"')}${rect(209 + i * 40.5, 176, 21, 6, SHADE)}`).join('')}${path('M346 296 v-60 a14 14 0 0 1 28 0 v60 z', '#6b5a3b')}${rect(194, 164, 332, 14, STONE)}${poly('190,164 360,104 530,164', STONE)}${poly('224,158 360,112 496,158', SHADE, 'opacity=".6"')}${line('M190 164 L360 104 L530 164 Z', 1.6)}<circle cx="360" cy="140" r="9" fill="${STONE}" stroke="${LINE}" stroke-width="1.2"/>
      ${bushes(r, 30, 180, 334, 40)}${bushes(r, 560, 720, 334, 42)}${person(300, 318, '#3a4b46')}${person(424, 325, '#9a4f3c')}`, front: '' }),
  economics: r => ({ back: `${range(7).map(i => { const x = 128 + i * 68, h = 66 + i * 19, c = ['#e6cf9c', '#dfb58f', '#ead7a8', '#c9cfae', '#e8c9a0', '#d9d3b4', '#e6cf9c'][i]; return `${rect(x, 326 - h, 64, h, c)}${rect(x + 44, 326 - h, 20, h, SHADE, 'opacity=".4"')}${poly(`${x - 3},${326 - h} ${x + 32},${326 - h - 26} ${x + 67},${326 - h}`, i % 2 ? '#b0775a' : SLATE)}${windows(x + 9, 326 - h + 10, 3, Math.max(1, Math.floor((h - 34) / 28)), 18, 28, 9, 17)}${poly(`${x + 6},302 ${x + 58},302 ${x + 63},313 ${x + 1},313`, ['#c4623f', '#3f6a55', '#e0b95c'][i % 3])}${rect(x + 8, 313, 48, 13, '#7d6844', 'opacity=".7"')}`; }).join('')}${bushes(r, 0, 120, 336, 40)}${bushes(r, 620, 720, 336, 44)}`, front: '' }),
  business: r => ({ back: `${range(5).map(i => { const x = 60 + i * 124; return `${rect(x, 232, 116, 94, ['#ead7a8', '#d9b48e', '#e7dcbc', '#c9cfae', '#ead7a8'][i])}${rect(x + 84, 232, 32, 94, SHADE, 'opacity=".4"')}${poly(`${x - 4},232 ${x + 12},204 ${x + 104},204 ${x + 120},232`, i % 2 ? SLATE : '#b0775a')}${windows(x + 14, 242, 4, 1, 25, 0, 11, 22)}${range(6).map(k => poly(`${x + 6 + k * 17},280 ${x + 23 + k * 17},280 ${x + 25 + k * 17},294 ${x + 4 + k * 17},294`, k % 2 ? '#f6eccf' : ['#c4623f', '#3f6a55', '#d8a43e', '#3f6273', '#9a4f3c'][i])).join('')}${rect(x + 12, 294, 90, 32, '#5f5138', 'opacity=".55"')}`; }).join('')}${bushes(r, 0, 60, 336, 36)}${bushes(r, 676, 720, 336, 40)}${person(250, 330, '#3f6273')}${person(268, 330, '#9a4f3c')}${person(500, 330, '#3f6a55')}`,
    front: `${boat(170, 382, '#c4623f')}${boat(420, 396, '#d8a43e')}${boat(590, 376, '#f6eccf')}` }),
};

/* Imagined campuses. None is a likeness of a real university, so no page can seem to show one: which picture a
 * university page carries depends only on its country and its place in the list (public-pages.mjs, campusOf). */
const dome = (x, y, w, h, fill = '#b9c3bf') => `${path(`M${x} ${y} a${w / 2} ${h} 0 0 1 ${w} 0 z`, fill)}${path(`M${x + w * 0.62} ${y - h * 0.92} q${w * 0.3} ${h * 0.3} ${w * 0.34} ${h * 0.92} h${-w * 0.22} q0 ${-h * 0.6} ${-w * 0.12} ${-h * 0.92} z`, SLATE2, 'opacity=".35"')}${rect(x + w / 2 - 4, y - h - 13, 8, 14, STONE)}${poly(`${x + w / 2 - 6},${y - h - 12} ${x + w / 2},${y - h - 27} ${x + w / 2 + 6},${y - h - 12}`, SLATE)}`;
const tower = (x, y, w, h, fill, cols, rows, lit = GLASS) => `${rect(x, y, w, h, fill)}${rect(x + w * 0.68, y, w * 0.32, h, SHADE, 'opacity=".4"')}${range(cols).flatMap(i => range(rows).map(j => rect(+(x + 7 + i * ((w - 10) / cols)).toFixed(1), +(y + 10 + j * ((h - 14) / rows)).toFixed(1), +((w - 10) / cols - 4).toFixed(1), +((h - 14) / rows - 5).toFixed(1), lit))).join('')}`;
const clock = (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="#f5e8c4" stroke="${LINE}" stroke-width="1.6"/>${line(`M${x} ${y} v-7 M${x} ${y} l5 3`, 1.6)}`;
const palm = (r, x, y, h) => `${path(`M${x - 3} ${y} q${4 + r() * 4} ${-h / 2} 1 ${-h} h4 q4 ${h / 2} 2 ${h} z`, '#8a6a45')}${range(9).map(i => { const a = Math.PI * (i / 8), l = h * (0.36 + r() * 0.1); return line(`M${x} ${y - h} q${(Math.cos(a) * l * 0.6).toFixed(1)} ${(-Math.sin(a) * l * 0.7 - 5).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(l * 0.35 - Math.sin(a) * l * 0.5).toFixed(1)}`, 4.5, GREENS[i % 3][i % 2]); }).join('')}`;
const AUTUMN = [['#c98a3c', '#e2b356', '#a5642f'], ['#b8583a', '#d98554', '#8c4430'], ['#94a655', '#c3c970', '#6d8648']];
/** @type {Record<string, (r: () => number) => {back: string, front: string, sky?: string[]}>} */
const CAMPUSES = {
  quad: r => ({ back: `${hall(70, 250, 250, 78, 10)}${hall(400, 250, 250, 78, 10)}${rect(318, 196, 86, 132, STONE)}${rect(376, 196, 28, 132, SHADE, 'opacity=".5"')}${spire(306, 170, 20, 158)}${spire(396, 170, 20, 158)}${path('M342 328 v-44 a19 19 0 0 1 38 0 v44 z', '#6d5c3c', 'opacity=".75"')}${windows(338, 214, 3, 1, 17, 0, 10, 28)}
      ${tree(r, 50, 334, 124, 0)}${tree(r, 672, 334, 136, 1)}${bushes(r, 120, 300, 338, 20)}${bushes(r, 424, 610, 338, 20)}${person(352, 336, '#9a4f3c')}${person(372, 338, '#3f6273')}`, front: '' }),
  clocktower: r => ({ back: `${range(3).map(i => `${rect(60 + i * 90, 244, 84, 84, '#c98d6a')}${rect(120 + i * 90, 244, 24, 84, DEEP, 'opacity=".35"')}${poly(`${54 + i * 90},244 ${102 + i * 90},206 ${150 + i * 90},244`, SLATE)}${windows(74 + i * 90, 258, 3, 2, 21, 32, 11, 22, '#f1e4bf')}`).join('')}
      ${rect(362, 122, 58, 206, '#c98d6a')}${rect(400, 122, 20, 206, DEEP, 'opacity=".35"')}${rect(356, 114, 70, 10, STONE)}${rect(356, 176, 70, 7, STONE)}${poly('360,114 391,58 422,114', SLATE)}${clock(389, 148)}${windows(376, 200, 2, 3, 20, 40, 10, 28, '#f1e4bf')}
      ${hall(424, 252, 226, 76, 9)}${tree(r, 30, 334, 96, 2)}${tree(r, 560, 336, 96, 0)}${tree(r, 684, 334, 128, 1)}${bushes(r, 70, 340, 338, 20)}`, front: '' }),
  riverside: r => ({ back: `${path('M330 330 Q470 214 720 236 V340 H330 Z', '#8fa565')}${hall(440, 214, 210, 62, 8)}${spire(424, 164, 30, 112)}${spire(640, 164, 30, 112)}${bushes(r, 380, 720, 300, 34)}${range(5).map(i => { const x = 24 + i * 66, h = [58, 72, 50, 66, 54][i]; return `${rect(x, 328 - h, 62, h, ['#ead7a8', '#d9b48e', '#e7dcbc', '#dfb58f', '#ead7a8'][i])}${poly(`${x - 4},${328 - h} ${x + 31},${302 - h} ${x + 66},${328 - h}`, i % 2 ? SLATE : '#a86a4c')}${windows(x + 10, 338 - h, 3, 1, 17, 0, 9, 20)}`; }).join('')}${bushes(r, 0, 420, 338, 18)}`,
    front: `${range(3).map(i => path(`M${-20 + i * 130} 372 v-34 h130 v34 h-16 a49 34 0 0 0 -98 0 z`, i % 2 ? '#dcc692' : STONE)).join('')}${rect(-10, 330, 384, 10, SHADE)}${person(120, 330, '#9a4f3c')}${person(146, 330, '#3a4b46')}${boat(560, 400, '#f6eccf')}` }),
  library: r => ({ back: `${hall(80, 256, 190, 72, 8)}${hall(450, 256, 190, 72, 8)}${rect(262, 212, 196, 116, STONE)}${range(7).map(i => rect(274 + i * 26, 220, 9, 96, '#f5e8c4')).join('')}${rect(252, 202, 216, 12, SHADE)}${poly('262,202 360,166 458,202', STONE)}${rect(306, 150, 108, 22, STONE)}${dome(302, 152, 116, 56)}${range(3).map(i => rect(262 - i * 9, 314 + i * 6, 196 + i * 18, 7, i % 2 ? STONE : SHADE)).join('')}
      ${tree(r, 40, 334, 112, 1)}${tree(r, 686, 334, 116, 0)}${bushes(r, 90, 240, 338, 22)}${bushes(r, 480, 640, 338, 22)}${person(330, 330, '#3f6273')}${person(402, 332, '#9a4f3c')}`, front: '' }),
  lakeside: r => { const at = (x, y, s, k) => { const keep = GREENS.splice(0, 3, ...AUTUMN), t = tree(r, x, y, s, k); GREENS.splice(0, 3, ...keep); return t; };
    return { back: `${hall(150, 246, 200, 82, 8, '#7c6a5c')}${rect(344, 176, 60, 152, STONE)}${rect(384, 176, 20, 152, SHADE, 'opacity=".5"')}${range(5).map(i => rect(340 + i * 14, 166, 8, 12, STONE)).join('')}${clock(374, 200)}${windows(356, 226, 2, 2, 20, 42, 10, 28)}${hall(404, 246, 180, 82, 7, '#7c6a5c')}${[[40, 130, 0], [112, 104, 1], [620, 122, 1], [688, 140, 0], [560, 84, 2], [186, 66, 0]].map(([x, s, k]) => at(x, 336, s, k)).join('')}${range(18).map(i => at(16 + i * 41, 340, 22 + r() * 10, i % 3)).join('')}`,
      front: `${boat(300, 392, '#f6eccf')}` }; },
  harbour: r => ({ back: `${path('M0 330 Q120 190 270 236 T560 206 T720 250 V340 H0 Z', '#8fa57a')}${tower(120, 150, 62, 178, '#e7dcbc', 4, 11)}${tower(196, 196, 74, 132, '#dfe0cc', 5, 8)}${tower(470, 128, 58, 200, '#e7dcbc', 4, 12)}${tower(540, 178, 78, 150, '#dfe0cc', 5, 9)}
      ${rect(280, 262, 182, 66, STONE)}${range(7).map(i => path(`M${290 + i * 24} 328 v-36 a8 8 0 0 1 16 0 v36 z`, '#8b7a55', 'opacity=".6"')).join('')}${rect(272, 252, 198, 12, SHADE)}${rect(346, 214, 50, 40, STONE)}${dome(342, 216, 58, 30)}${palm(r, 100, 334, 78)}${palm(r, 652, 334, 92)}${palm(r, 628, 336, 62)}${bushes(r, 0, 280, 338, 26)}${bushes(r, 470, 720, 338, 26)}`,
    front: `${boat(190, 396, '#c4623f')}${boat(520, 386, '#f6eccf')}` }),
  gardens: r => ({ back: `${rect(150, 214, 420, 114, '#e7dcbc')}${range(4).map(j => `${rect(138, 208 + j * 29, 444, 8, STONE)}${range(26).map(i => `<ellipse cx="${(150 + i * 17 + r() * 8).toFixed(0)}" cy="${206 + j * 29}" rx="${(8 + r() * 6).toFixed(1)}" ry="${(4 + r() * 4).toFixed(1)}" fill="${GREENS[i % 3][i % 2]}"/>`).join('')}`).join('')}${range(18).flatMap(i => range(3).map(j => rect(160 + i * 23, 220 + j * 29, 16, 15, GLASS))).join('')}
      ${tower(300, 118, 104, 88, '#dfe0cc', 6, 5)}${range(12).map(i => `<ellipse cx="${300 + i * 9.5}" cy="116" rx="8" ry="6" fill="${GREENS[i % 3][0]}"/>`).join('')}${palm(r, 110, 334, 104)}${palm(r, 62, 336, 76)}${palm(r, 622, 334, 112)}${tree(r, 684, 336, 104, 1)}${bushes(r, 0, 720, 340, 24)}`, front: '' }),
  arcade: r => ({ back: `${rect(96, 236, 528, 92, '#ecd3a0')}${range(13).map(i => path(`M${108 + i * 40} 328 v-44 a14 14 0 0 1 28 0 v44 z`, '#8b6a45', 'opacity=".6"')).join('')}${poly('84,236 104,214 616,214 636,236', '#b8684a')}${range(12).map(i => rect(118 + i * 42, 246, 11, 15, '#8b7a55', 'opacity=".5"')).join('')}${rect(330, 150, 60, 88, '#ecd3a0')}${rect(370, 150, 20, 88, SHADE, 'opacity=".5"')}${path('M344 206 v-22 a16 16 0 0 1 32 0 v22 z', '#6d5c3c', 'opacity=".7"')}${poly('322,150 360,120 398,150', '#b8684a')}
      ${[48, 72, 654, 684].map((x, i) => `${path(`M${x} 334 q-15 -66 0 -${118 + (i % 2) * 22} q15 ${52 + (i % 2) * 22} 0 ${118 + (i % 2) * 22} z`, i % 2 ? '#5b7a43' : '#446a42')}`).join('')}${tree(r, 146, 338, 48, 2)}${tree(r, 566, 338, 52, 2)}${person(300, 336, '#3f6273')}${person(430, 337, '#9a4f3c')}`, front: '' }),
};

/** The whole picture: sky, hills, the scene, its reflection and the near bank. @param {string} id */
function draw(id) {
  const r = random(id), s = (SCENES[id] ?? CAMPUSES[id])(r), [top, low] = s.sky ?? ['#fbf5e6', '#f6eacb'];
  const dusk = !!s.sky, hills = dusk ? ['#6d7f78', '#5b7263'] : ['#cfd5bd', '#b3c09b'];
  const reeds = range(120).map(() => { const x = r() * W, y = H + 4, h = 14 + r() * 30; return line(`M${x.toFixed(0)} ${y} q${(r() * 6 - 3).toFixed(1)} ${(-h / 2).toFixed(0)} ${(r() * 16 - 8).toFixed(1)} ${(-h).toFixed(0)}`, 1.6, ['#6d8648', '#8fa95c', '#4c6b41', '#b9b56a'][Math.floor(r() * 4)]); }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dusk ? '#7d9089' : '#c3d0ba'}"/><stop offset="1" stop-color="${dusk ? '#38545a' : '#6f988c'}"/></linearGradient>
    <filter id="hand" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4"/></filter>
    <filter id="ripple" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".012 .16" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="20"/><feGaussianBlur stdDeviation="1.1"/></filter>
    <filter id="wash"><feTurbulence type="fractalNoise" baseFrequency=".014" numOctaves="4" seed="11"/><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .34  0 0 0 0 .18  0 0 0 1.1 -.42"/></filter>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="2"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .25  0 0 0 0 .15  0 0 0 .5 -.2"/></filter>
    <clipPath id="river"><rect x="0" y="${SHORE + 12}" width="${W}" height="${H}"/></clipPath>
  </defs>
  ${rect(0, 0, W, H, 'url(#sky)')}
  <g filter="url(#hand)">
    ${path(`M0 262 Q90 214 190 244 T400 232 T600 240 T720 222 V340 H0 Z`, hills[0])}
    ${path(`M0 286 Q120 250 240 276 T480 268 T720 262 V340 H0 Z`, hills[1], 'opacity=".85"')}
    ${dusk ? '' : line('M140 84 q7 -7 13 0 q7 -7 13 0 M184 106 q6 -6 11 0 q6 -6 11 0 M118 112 q5 -5 9 0 q5 -5 9 0', 1.7, '#6d6a58')}
    ${path(`M0 316 Q180 304 360 314 T720 310 V${SHORE + 16} H0 Z`, dusk ? '#647f58' : '#b7c27c')}
    <g id="far">${s.back}</g>
    ${path(`M0 ${SHORE + 2} Q200 ${SHORE - 6} 380 ${SHORE + 4} T720 ${SHORE} V${SHORE + 15} H0 Z`, dusk ? '#4f6d4c' : '#93a75c')}
  </g>
  <g clip-path="url(#river)">${rect(0, SHORE + 12, W, H, 'url(#water)')}
    <g filter="url(#ripple)" opacity=".5"><g transform="translate(0 ${2 * SHORE + 24}) scale(1 -1)">${s.back}</g></g>
    ${range(26).map(() => { const x = r() * W, y = SHORE + 20 + r() * 96; return line(`M${x.toFixed(0)} ${y.toFixed(0)} h${(20 + r() * 70).toFixed(0)}`, 1.3, '#f8f1da', `opacity="${(0.15 + r() * 0.3).toFixed(2)}"`); }).join('')}</g>
  <g filter="url(#hand)">${s.front}${reeds}</g>
  <rect width="${W}" height="${H}" filter="url(#wash)" opacity=".2" style="mix-blend-mode:multiply"/>
  <rect width="${W}" height="${H}" filter="url(#paper)" opacity=".3" style="mix-blend-mode:multiply"/>
</svg>`;
}

const only = process.argv[2], browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const dir of ['fields', 'campus']) await mkdir(`images/${dir}`, { recursive: true });
for (const id of [...Object.keys(SCENES), ...Object.keys(CAMPUSES)].filter(x => !only || x === only || (only === 'campus' && x in CAMPUSES))) {
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${draw(id)}`);
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  // The browser is the encoder, so no image library is needed.
  const webp = await page.evaluate(async data => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }); c.getContext('2d')?.drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.8).split(',')[1];
  }, png);
  await writeFile(`images/${id in SCENES ? 'fields' : 'campus'}/${id}.webp`, Buffer.from(webp, 'base64'));
}
await browser.close();
