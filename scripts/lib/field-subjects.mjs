// @ts-check
/* "What A-levels do you need for law?", answered from the checked records of the courses Altiora has, and only for them.
 *
 * Every number, name and rule is worked out from data/requirements at build time. Nothing about a requirement is typed
 * here. How a course is counted, for one qualification at a time:
 *   required      the record names the subject, with no other way to meet it
 *   choice        the subject is one way to meet a rule ("Biology or Physics", "English, or GCSE English at A")
 *   conditional   asked for only in some cases ("if your school offers it", "at some Colleges")
 *   preferred     the record calls it preferred or recommended: never counted as required
 *   none          the university says no subject is required
 *   own           a rule that names no single subject ("a Humanities subject"): shown in the record's words, not counted
 *   silent        the checked record holds no subject rule. That is not the same as none.
 *   unconfirmed   a rule the university doesn't state for this qualification: counted nowhere, named as to confirm
 *   unchecked     nobody has checked the record
 * Pure. */
import { displayName, shown } from './course-pages.mjs';
import { subjectLine } from './subject-lines.mjs';

/** @typedef {import('./course-pages.mjs').Model} Model */
/** @typedef {'aLevel' | 'ib'} Qual */
/** @typedef {{course: any, name: string, state: string, status: string, line: string, required: string[], choice: string[], preferred: string[], conditional: string[], higher: string[], standard: boolean, besides: string, source: string | null, date: string | null}} Row */

/** The guides with this section, and which of the field's courses lead to the subject itself. The rest are listed apart. */
export const GUIDES = /** @type {Record<string, {noun: string, is: RegExp, not?: RegExp}>} */ ({
  law: { noun: 'law', is: /^(?:LLB )?Laws?\b|^Bachelor of Laws/ },
  medicine: { noun: 'medicine', is: /^Medicine\b/ },
  architecture: { noun: 'architecture', is: /^(?:Bachelor in )?Architect/ },
  engineering: { noun: 'engineering', is: /./ },
});
/** Below this many courses a count would read as a pattern, so none is given. */
export const ENOUGH = 5;

const PLAIN = /** @type {Record<string, string>} */ ({ Mathematics_Standard: 'Mathematics', Mathematics_Advanced: 'Further Mathematics', English: 'English Literature', Art_Design: 'Art and Design', Design_Technology: 'Design and Technology' });
/** A subject's name for one qualification. The IB has one Mathematics and one English A group, so the two codes of each are one name. @param {string} code @param {Qual} qual */
const nameOf = (code, qual) => (qual === 'ib' && /^(?:Mathematics_|English)/.test(code) ? code.replace(/_.*/, '') : PLAIN[code] ?? code.replace(/^Language_/, '').replace(/_/g, ' '));
const uniq = (/** @type {string[]} */ l) => [...new Set(l)];

/** What the shared subjects row says about one qualification, when the qualification's own record names nothing. @param {any} pre @param {Qual} qual */
function inWords(pre, qual) {
  if (!pre || shown(pre) === 'unverified') return null;
  if (pre.entry?.none) return { state: 'none', text: '' };
  const items = /** @type {string[]} */ (pre.entry?.items ?? []).filter(i => !/^Not used in Altiora/.test(i));
  const other = qual === 'aLevel' ? /^(?:IB|HKDSE)\b|\bfor the IB\b/ : /\bA[- ]levels?\b|^GCSE|^HKDSE/i, mine = items.filter(i => !other.test(i) || (qual === 'aLevel' ? /A[- ]level/i : /\bIB\b/).test(i));
  if (!mine.length) return null;
  const first = mine[0];
  if (/^No single required|^No required subject —/.test(first)) return { state: 'own', text: first };
  // "No required subjects; evidence of artistic ability is normally required": what follows is part of the answer.
  if (/^No\b/.test(first)) return { state: 'none', text: first.includes(';') ? first : '' };
  if (/^Required/.test(first)) return { state: 'own', text: first };
  return /^(?:Preferred|Recommended|Advisory)/.test(first) ? { state: 'silent', text: first } : null;
}

/** What the shared subjects row adds to a named rule: another route that asks for more, or applicants who may be considered without a subject. @param {any} pre @param {Qual} qual */
function besides(pre, qual) {
  if (!pre || shown(pre) === 'unverified') return '';
  for (const i of /** @type {string[]} */ (pre.entry?.items ?? [])) {
    const route = i.match(/^Required \((International A-level)\): (.+)$/), let_ = i.match(/^Required.*\(([^()]*\bconsidered\b[^()]*)\)/);
    if (route && qual === 'aLevel') return `With International A-levels: ${route[2]}`;
    // Further Mathematics is an A-level: an exception about it says nothing to an IB student.
    if (let_ && (qual === 'aLevel' || !/A[- ]level|Further Mathematics/.test(let_[1]))) return `Exception: ${let_[1]}`;
  }
  return '';
}

/** One course, for one qualification. @param {Model} model @param {any} course @param {Qual} qual @returns {Row} */
export function rowFor(model, course, qual) {
  const r = model.recordOf(course, qual), status = r ? shown(r) : 'unverified', e = /** @type {any} */ (r?.entry), s = e?.subjects ?? {};
  /** @type {Row} */
  const row = { course, name: displayName(model, course), state: 'unchecked', status, line: '', required: [], choice: [], preferred: [], conditional: [], higher: [], standard: false, besides: '', source: r?.sourceUrl ?? null, date: r?.lastChecked ?? null };
  if (status === 'unverified' || status === 'notApplicable') return row;
  row.required.push(...(s.required ?? []).map((/** @type {any} */ x) => nameOf(x.code, qual)));
  if (qual === 'ib') row.higher.push(...(s.higherLevel ?? []).map((/** @type {any} */ x) => nameOf(x.code, qual)), ...(s.required ?? []).filter((/** @type {any} */ x) => / at Higher Level$|\bHL\b/.test(x.name)).map((/** @type {any} */ x) => nameOf(x.code, qual)));
  // A Higher Level subject the record lists is asked for, even where only the IB route asks for it (Glasgow: Biology).
  row.required.push(...(qual === 'ib' ? s.higherLevel ?? [] : []).map((/** @type {any} */ x) => nameOf(x.code, qual)));
  row.standard = qual === 'ib' && !!s.standardLevel?.length;
  // Two ways to pass one required subject (AS or A level) is still another way to meet it.
  let unconfirmed = false, own = false;
  for (const q of e?.rules ?? []) {
    const names = uniq(q.of.map((/** @type {string} */ c) => nameOf(c, qual))), all = q.take >= names.length;
    if (q.unconfirmed) { unconfirmed = true; continue; }
    if (q.when) { if (all) row.conditional.push(...names); continue; }
    if (q.named) { own = true; continue; }
    if (all && !q.also) row.required.push(...names);
    else if (!names.every((/** @type {string} */ n) => row.required.includes(n)) || q.also) { row.choice.push(...names); if (q.also) row.required = row.required.filter(n => !names.includes(n)); }
  }
  row.preferred.push(...(s.preferred ?? []).map((/** @type {any} */ x) => nameOf(x.code, qual)));
  row.required = uniq(row.required);
  row.choice = uniq(row.choice).filter(n => !row.required.includes(n));
  row.preferred = uniq(row.preferred).filter(n => !row.required.includes(n) && !row.choice.includes(n) && !row.conditional.includes(n));
  row.line = subjectLine(r, { ib: qual === 'ib', full: true });
  const pre = model.recordOf(course, 'subjectPrerequisites'), words = inWords(pre, qual);
  row.besides = besides(pre, qual);
  // A subject the record does confirm stays; the rule nobody has confirmed is said to be open, never spelled out.
  if (unconfirmed && row.required.length) return { ...row, state: 'named', line: `${row.required.map(n => (row.higher.includes(n) ? `HL ${n}` : n)).join(' and ')}; another rule to confirm with the university` };
  if (unconfirmed && words?.state !== 'own') return { ...row, state: 'unconfirmed', line: '' };
  if (unconfirmed) own = true;
  if (own && row.line && !unconfirmed) return { ...row, state: 'own' };
  if (!own && (row.required.length || row.choice.length || row.line)) return { ...row, state: 'named' };
  if (!words) return { ...row, state: 'silent' };
  // The answer comes from the other record, so it stands on that one's check too.
  return { ...row, state: words.state, line: words.text, status: shown(/** @type {any} */ (pre)) === 'partial' || status === 'partial' ? 'partial' : 'verified', source: pre?.sourceUrl ?? row.source, date: [row.date, pre?.lastChecked ?? null].filter(Boolean).sort()[0] ?? null };
}

/** @param {Model} model @param {string} key @param {Qual} qual */
export function subjectsFor(model, key, qual) {
  const guide = GUIDES[key], seen = new Set();
  const all = model.courses.filter(c => c.category === key).filter(c => { const id = model.primary(c).id; return !seen.has(id) && !!seen.add(id); }).map(c => rowFor(model, c, qual));
  const main = all.filter(r => guide.is.test(r.course.name)), related = all.filter(r => !guide.is.test(r.course.name));
  return { main, related };
}

/** Counts over some rows: only what the checked records say. @param {Row[]} rows */
export function tally(rows) {
  const checked = rows.filter(r => !['unchecked'].includes(r.state));
  /** @type {Map<string, {required: number, higher: number, choice: number, preferred: number, conditional: number}>} */ const subjects = new Map();
  for (const r of checked) for (const k of /** @type {const} */ (['required', 'choice', 'preferred', 'conditional'])) for (const n of r[k]) { const x = subjects.get(n) ?? { required: 0, higher: 0, choice: 0, preferred: 0, conditional: 0 }; x[k]++; if (k === 'required' && r.higher.includes(n)) x.higher++; subjects.set(n, x); }
  const list = [...subjects].map(([name, n]) => ({ name, ...n })).sort((a, b) => b.required - a.required || b.choice - a.choice || b.preferred - a.preferred || a.name.localeCompare(b.name, 'en'));
  const count = (/** @type {string} */ s) => rows.filter(r => r.state === s).length;
  return { total: rows.length, checked: checked.length, standard: checked.filter(r => r.standard).length, partly: checked.filter(r => r.status === 'partial').length, subjects: list, none: count('none'), own: count('own'), silent: count('silent'), unconfirmed: count('unconfirmed'), unchecked: count('unchecked') };
}
