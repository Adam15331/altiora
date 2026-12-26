// @ts-check
/* The subjects a course requires, in one short line for each qualification.
 *
 * A subject is always named with the qualification it is for: Durham asks A-level students for Further Mathematics and
 * IB students for one Higher Level course, so "Required: Mathematics, Further Mathematics" is wrong for half its
 * readers. Every line comes from that qualification's own checked record. What doesn't fit in a line is said to exist;
 * the full wording is always in the course's requirements. Pure. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
/** @type {typeof import('../../requirement-records.js')} */
const Records = require('../../requirement-records.js');

/** @typedef {import('../../requirement-records.js').RequirementRecord} RequirementRecord */
export const MORE = 'more subject rules apply';
const COUNT = ['none', 'one', 'two', 'three', 'four'];
const family = (/** @type {string} */ code) => code.replace(/_(Standard|Advanced)$/, '');
const checked = (/** @type {RequirementRecord | null} */ r) => !!r?.entry && !['unverified', 'notApplicable'].includes(Records.ROW_FROM_STATUS[Records.displayStatus(r)]);
const join = (/** @type {string[]} */ l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/** An IB Higher Level subject as recorded, with its level said once. @param {string} name */
function higher(name) {
  if (/\bSL\b/.test(name)) return name;   // "Mathematics (HL, or SL at grade 7)": the level is part of the rule
  const n = name.replace(/ at Higher Level$/, '').replace(/ HL\b/, '').replace(/\((?:Higher Level, |HL, )(?=grade)/, '(').replace(/ \((?:Higher Level|HL)\)$/, '')
    .replace(/\(Analysis and Approaches or Applications and Interpretations?\)|\(either HL course\)/, '(either course)').replace(/\(either HL course, /, '(either course, ')
    .replace('(Analysis and Approaches preferred; Applications and Interpretation accepted)', '(Analysis and Approaches preferred)');
  return `HL ${n}`;
}

/**
 * What one qualification's record requires, or '' when it names no required subject.
 * @param {RequirementRecord | null} r @param {{ib?: boolean, full?: boolean}} [opts]  full: every accepted subject by name, and nothing left for "more subject rules apply"
 */
export function subjectLine(r, { ib = false, full = false } = {}) {
  if (!checked(r)) return '';
  const e = /** @type {any} */ (/** @type {RequirementRecord} */ (r).entry), s = e.subjects ?? {};
  const need = /** @type {Array<{name: string, code: string}>} */ (s.required ?? []), hl = /** @type {typeof need} */ (ib ? s.higherLevel ?? [] : []), sl = /** @type {typeof need} */ (ib ? s.standardLevel ?? [] : []);
  let rules = /** @type {any[]} */ (e.rules ?? []);
  const codes = new Set(need.map(x => x.code));
  // Two required subjects with a grade shared between them ("A*A in Biology and Chemistry, in either order") are one rule.
  const whole = rules.find(x => !x.when && x.take > 1 && x.take === x.of.length && x.of.length === codes.size && x.of.every((/** @type {string} */ c) => codes.has(c)));
  /** @type {string[]} */ const parts = [], seen = new Set();
  let worded = false;   // a part that is a rule in words needs a semicolon, not "and"
  if (whole) { worded = true; parts.push(Records.ruleText(whole, ib)); rules = rules.filter(x => x !== whole); }
  else for (const x of need) {
    if (ib && seen.has(family(x.code))) continue;   // "Mathematics" and "Mathematics at Higher Level" are one subject
    seen.add(family(x.code));
    const level = hl.filter(h => family(h.code) === family(x.code)).pop(), other = need.filter(n => family(n.code) === family(x.code)).pop();
    const own = rules.find(q => !q.when && !q.also && q.take === 1 && q.of.length === 1 && q.of[0] === x.code && q.grades?.length);
    if (own) rules = rules.filter(q => q !== own);
    // "B in Mathematics, or AS Mathematics at A": another way to meet the same subject, said with it.
    const or = rules.find(q => !q.when && q.also && q.take === 1 && q.of.length === 1 && q.of[0] === x.code);
    if (or) { rules = rules.filter(q => q !== or); parts.push(Records.ruleText(or, ib)); worded = true; continue; }
    const name = level ? higher(level.name) : ib && / at Higher Level$/.test(other?.name ?? '') ? higher(String(other?.name)) : x.name;
    parts.push(own ? `${name.replace(/ \(grade [^)]*\)$/, '')} (${own.grades[0]})` : name);
  }
  // A Higher Level subject the record lists without saying it is required: the line says there is more.
  const loose = need.length > 0 && hl.some(h => !need.some(n => family(n.code) === family(h.code)));
  let long = loose && !full;
  if (full && loose) parts.push(...hl.filter(h => !need.some(n => family(n.code) === family(h.code))).map(h => higher(h.name)));
  let last = '';
  for (const q of rules) {
    // "One of Mathematics, Biology or Physics; two of them at some Colleges": the same list isn't said twice.
    const same = last === q.of.join() && !!q.when;
    last = q.of.join();
    if (same) { parts[parts.length - 1] += `, or ${COUNT[q.take]} ${q.when}`; continue; }
    const n = q.of.length + (q.also?.length ?? 0), text = Records.ruleText(q, ib);
    // Only a grade within subjects already named: the grade is in the full wording.
    if (q.of.every((/** @type {string} */ c) => codes.has(c)) && !q.also) { if (full && !parts.includes(text)) { parts.push(text); worded = true; } else if (!full) long = true; continue; }
    // “Any science”: the page lists none, so there is no list to count.
    // “One at Standard Level” is another way to meet the rule, not another subject.
    if (full || n <= 3 || q.named || (q.unconfirmed && q.also) || q.also?.some((/** @type {string} */ x) => /^one at /.test(x))) { parts.push(text); worded = true; }
    else parts.push(`${COUNT[q.take]} of ${n} listed ${ib ? 'HL ' : ''}subjects${q.when ? `, ${q.when}` : ''}`);
  }
  if (sl.length) { if (sl.length > 2 && !full) long = true; else parts.push(...sl.map(x => `SL ${x.name}`)); }
  if (!parts.length) return '';
  const line = parts.length > 1 && (worded || parts.some(p => /,| and /.test(p))) ? parts.join('; ') : join(parts);
  return line.replace(/^\w/, c => c.toUpperCase()) + (long ? `; ${MORE}` : '');
}
