// Runs the scripts app.html loads, in its order, up to the screens: every judgement and all the advice, with no page.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { ROOT } from '../../scripts/lib/requirements-io.mjs';

const files = [...fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8').matchAll(/<script defer src="([^"?]+)\?/g)].map(m => m[1]).filter(f => !['main.js', 'tools.js', 'resume.js'].includes(f));
const code = new vm.Script(files.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;')
  + ';this.site = { E: AltioraAdvisor, S: AltioraState, F: AltioraFields, Steps: AltioraPlanSteps, Dates: AltioraOfficialDates, qualificationMappings };');

/** A site opened on `now`, with what the browser has saved. @param {{now?: string, saved?: any, store?: Map<string, string>}} [o] @returns {any} */
export function site({ now = '2026-12-25T10:00:00', saved = null, store = new Map(saved ? [['altiora_state_v1', JSON.stringify(saved)]] : []) } = {}) {
  const at = new Date(now).getTime();
  class Clock extends Date { constructor(/** @type {any[]} */ ...a) { if (a.length) super(...(/** @type {[any]} */ (a))); else super(at); } static now() { return at; } }
  /** @type {any} */
  const box = { console, TextEncoder, Intl, URL, setTimeout, clearTimeout, structuredClone, Date: Clock, localStorage: {
    getItem: (/** @type {string} */ k) => store.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {any} */ v) => store.set(k, String(v)), removeItem: (/** @type {string} */ k) => store.delete(k) } };
  box.window = box; vm.createContext(box); code.runInContext(box);
  return { ...box.site, store };
}
export const plain = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
