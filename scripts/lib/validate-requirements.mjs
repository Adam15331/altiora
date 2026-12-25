// @ts-check
/* Validation rules for admissions-requirement cycle files. Pure: takes
 * data in, returns problems out — shared by `npm run validate` and the
 * unit tests. */

import { createRequire } from 'node:module';
import { apItem } from './engine-values.mjs';

/** @type {typeof import('../../requirement-records.js')} */
const records = createRequire(import.meta.url)('../../requirement-records.js');

/** @typedef {import('../../data/requirements/config.js').RequirementsConfig} RequirementsConfig */
/** @typedef {import('../../data/requirements/config.js').RequirementCycle} RequirementCycle */
/** @typedef {import('../../data/requirements/config.js').RequirementEntry} RequirementEntry */

/**
 * @typedef {object} Problem
 * @property {'error' | 'warning'} level
 * @property {string} where    e.g. "2027 › uk-maths-bristol › admissionsTests"
 * @property {string} message
 */

export const STATUSES = ['verified', 'partial', 'unverified', 'notApplicable'];
const COMMON_KEYS = ['sourceEntryYear', 'status', 'sources', 'lastVerified', 'note', 'recorded', 'sourceSnippet', 'reviewFlag', 'reviewed', 'entryYearUnknown'];
const LIST_KEYS = ['items', 'none', 'codes', 'conditional', 'ownTest'];
// Qualification categories (A-Level, IB): structured fields, no items.
const QUAL_VALUE_KEYS = ['typicalOffer', 'ucasTariff', 'overallScore', 'subjects', 'detail', 'practicalEndorsement', 'contextualOffer', 'coreNote', 'testsInterview'];
const QUAL_KEYS = ['accepted', 'withheld', 'rules', 'maths', 'hlGrades', 'boundary', 'degree', 'otherDegree', ...QUAL_VALUE_KEYS];
const QUAL_TEXT_KEYS = ['typicalOffer', 'ucasTariff', 'detail', 'practicalEndorsement', 'contextualOffer', 'coreNote', 'testsInterview'];
export const SUBJECT_GROUPS = ['required', 'preferred', 'excluded', 'higherLevel', 'standardLevel'];
const WITHHOLDABLE = ['typicalOffer', 'overallScore', 'detail'];
const STALE_AFTER_DAYS = 548; // ~18 months: warn, don't fail — a re-check is due.

/** @param {string} s */
export function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** @param {string} a @param {string} b  days from a to b */
function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** @param {unknown} xs */
const isNonEmptyStringArray = xs => Array.isArray(xs) && xs.length > 0 && xs.every(x => typeof x === 'string' && x.trim() !== '');

/** Same members regardless of order. @param {string[]} a @param {string[]} b */
const sameSet = (a, b) => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

/** @param {unknown} s */
const isNonEmptyString = s => typeof s === 'string' && s.trim() !== '';

/**
 * Source + date (+ snippet) rules shared by every checked status
 * (verified, partial, notApplicable).
 * @param {RequirementEntry} e @param {string} where @param {string} todayIso @param {Problem[]} out
 * @param {string} [snippetsRequiredFrom]
 */
function validateProvenance(e, where, todayIso, out, snippetsRequiredFrom) {
  const err = (/** @type {string} */ message) => out.push({ level: 'error', where, message });
  if (!Array.isArray(e.sources) || e.sources.length === 0) err(`a ${e.status} entry needs at least one source`);
  else e.sources.forEach((s, i) => {
    if (!s || typeof s.url !== 'string' || !/^https?:\/\/\S+$/i.test(s.url)) err(`sources[${i}].url must be an http(s) URL`);
    if (s && 'label' in s && (typeof s.label !== 'string' || !s.label.trim())) err(`sources[${i}].label must be a non-empty string`);
    if (s && 'type' in s && s.type !== 'official' && s.type !== 'secondary') err(`sources[${i}].type must be "official" or "secondary"`);
  });

  if (!isIsoDate(e.lastVerified ?? '')) err('"lastVerified" must be a real date in YYYY-MM-DD form');
  else if (/** @type {string} */ (e.lastVerified) > todayIso) err(`"lastVerified" ${e.lastVerified} is in the future`);
  else if (daysBetween(/** @type {string} */ (e.lastVerified), todayIso) > STALE_AFTER_DAYS) {
    out.push({ level: 'warning', where, message: `last verified ${e.lastVerified} — over 18 months ago, re-check due` });
  }

  if ('sourceSnippet' in e) {
    const sn = e.sourceSnippet;
    const ok = isNonEmptyString(sn) || (Array.isArray(sn) && sn.length > 0 && sn.every(isNonEmptyString));
    if (!ok) err('"sourceSnippet" must be a non-empty string, or an array of them (one per source)');
    else if (Array.isArray(sn) && Array.isArray(e.sources) && sn.length !== e.sources.length) {
      err(`"sourceSnippet" has ${sn.length} quotes for ${e.sources.length} sources — give one per source, in order`);
    }
  } else if (!e.reviewed && snippetsRequiredFrom && isIsoDate(e.lastVerified ?? '') && /** @type {string} */ (e.lastVerified) >= snippetsRequiredFrom) {
    err(`checked on ${e.lastVerified} but has no "sourceSnippet" — quote the source (required from ${snippetsRequiredFrom})`);
  }
}

// How a source may write a subject, where that isn't the code's own words.
const SAID = /** @type {Record<string, RegExp>} */ ({ Physics: /phys/i, Language_French: /french/i, Language_German: /german/i, Language_Spanish: /spanish/i, Language_Mandarin: /chinese|mandarin/i, Mathematics_Standard: /math|calculus/i, Mathematics_Advanced: /further math|calculus bc/i, Computer_Science: /comput|\bICT\b|information and communication technology/i, Economics: /economics/i, English: /english/i, English_Language: /english/i, Design_Technology: /design/i, Business: /business/i, Environmental_Science: /environmental (science|systems)/i, Physical_Education: /physical education|sports?,? exercise/i });
// The qualifications the "other qualifications" row covers.
const SHARED_ROW = ['SG_A_Level', 'HK_DSE', 'US_AP'];
const RULE_GRADES = ['A*', 'A', 'B', 'C', 'D', 'E'];

/**
 * Problems with an entry's subject rules (docs/requirements-data.md, "Subject rules"). A rule is a
 * reading of the entry's own quote, so the quote must be there word for word and must name every
 * subject and grade the rule uses.
 * On the row several qualifications share, each rule names its own ("for").
 * @param {any} e @param {boolean} [shared] @returns {string[]}
 */
export function ruleProblems(e, shared = false, ib = false) {
  if (!Array.isArray(e.rules) || !e.rules.length) return ['"rules" must be a non-empty array'];
  /** @type {string[]} */ const out = [];
  const snippets = [e.sourceSnippet, /** @type {any} */ (e).reviewed?.said].flat().filter(isNonEmptyString);
  e.rules.forEach((/** @type {any} */ r, /** @type {number} */ i) => {
    const say = (/** @type {string} */ m) => out.push(`rules[${i}] ${m}`);
    const extra = Object.keys(r ?? {}).filter(k => !['take', 'of', 'grades', 'also', 'when', 'for', 'unclear', 'sl', 'ask', 'read', 'unconfirmed', 'replaces', 'named', 'quote'].includes(k));
    if (extra.length) say(`has unknown field ${extra.map(k => `"${k}"`).join(', ')}`);
    if (!isNonEmptyStringArray(r?.of) || new Set(r.of).size !== r.of.length) { say('needs "of": subject codes, each once'); return; }
    if (!Number.isInteger(r.take) || r.take < 1 || r.take > Math.min(4, r.of.length)) say('needs "take": how many of them, from 1 to 4');
    if ('grades' in r && !(isNonEmptyStringArray(r.grades) && r.grades.length === r.take && r.grades.every((/** @type {string} */ g) => RULE_GRADES.includes(g)))) say('"grades" must give one A-Level grade for each subject taken');
    if ('replaces' in r && !(r.replaces === true && r.for?.length)) say('"replaces" must be true, on a rule with "for"');
    if ('also' in r && !isNonEmptyStringArray(r.also)) say('"also" must be a non-empty array of strings');
    if ('when' in r && !isNonEmptyString(r.when)) say('"when" must be a non-empty string');
    if ('named' in r && !/^subjects /.test(r.named)) say('"named" must start with "subjects"');
    if ('unclear' in r && !isNonEmptyStringArray(r.unclear)) say('"unclear" must be a non-empty array of subject names');
    if ('sl' in r && !(ib && (r.sl === true || isNonEmptyStringArray(r.sl)))) say('"sl" is for IB rows: true, or the Standard Level subjects that count, by name');
    if ('ask' in r && !(isNonEmptyString(r.ask) && /[.?]$/.test(r.ask))) say('"ask" must be a sentence');
    if (('unclear' in r || 'unconfirmed' in r) && !('ask' in r)) say('needs an "ask": what the student has to find out');
    if (shared !== 'for' in r) say(shared ? 'needs "for": the qualifications it applies to' : 'takes no "for": the row is about one qualification');
    else if (shared && !(isNonEmptyStringArray(r.for) && r.for.every((/** @type {string} */ q) => SHARED_ROW.includes(q)))) say(`"for" must name ${SHARED_ROW.join(', ')}`);
    // Without a quote it must say how it is known, and the row can't claim to be fully checked.
    if ('read' in r || 'unconfirmed' in r) {
      if ('quote' in r || ('read' in r && 'unconfirmed' in r)) say('takes one of "quote", "read" and "unconfirmed"');
      else if (!isNonEmptyString(r.read ?? r.unconfirmed)) say('must say in words where it was read');
      if ('read' in r && e.status !== 'partial') say('has no quote, so the row must be "partial"');
      return;
    }
    if (!isNonEmptyString(r.quote) || !snippets.some(s => s.includes(r.quote))) { say('needs a "quote" found word for word in this entry’s sourceSnippet'); return; }
    for (const c of r.of) if (!(SAID[c] ?? new RegExp(c.replace(/_/g, '.'), 'i')).test(r.quote)) say(`names ${c}, which its quote doesn’t`);
    for (const g of r.grades ?? []) if (!new RegExp(`${g.replace('*', '\\*')}(?![A-Za-z])|${g.replace('*', '\\*')}(?=[A-E])`).test(r.quote)) say(`asks for ${g}, which its quote doesn’t`);
  });
  return out;
}

/**
 * Evidence someone else read on the official page and gave to Altiora, and a page that names no entry year.
 * Supplied evidence is never stored as Altiora's own quote, and counts as verified only when it says which year it is for.
 * @param {any} e @param {(m: string) => void} err @param {number} [year]  the cycle's entry year
 */
function validateEvidence(e, err, year) {
  if ('reviewed' in e) {
    const r = e.reviewed, extra = Object.keys(r ?? {}).filter(k => !['on', 'said', 'entryYear', 'verbatim'].includes(k));
    if (!isIsoDate(r?.on ?? '') || r.on !== e.lastVerified) err('"reviewed.on" must be the date it was supplied, and the same as "lastVerified"');
    if (!isNonEmptyStringArray(r?.said)) err('"reviewed.said" must list what the reviewer reported');
    if (extra.length) err(`"reviewed" has unknown field ${extra.join(', ')}`);
    if ('verbatim' in (r ?? {}) && r.verbatim !== true) err('"reviewed.verbatim" is true or left out');
    if ('sourceSnippet' in e) err('has both "reviewed" and "sourceSnippet": wording a reviewer supplied is not a quote Altiora read');
    if (e.status === 'verified' && (!Number.isInteger(r?.entryYear) || (year && r.entryYear !== year))) err('evidence supplied by a reviewer is verified only when "reviewed.entryYear" is this cycle’s year');
    if (!/reviewer/.test(e.note ?? '')) err('"note" must say that a reviewer supplied this');
  }
  if ('entryYearUnknown' in e) {
    if (e.entryYearUnknown !== true) err('"entryYearUnknown" is true or left out');
    if (e.status !== 'partial') err('a page that names no entry year can only be partial');
    if (e.reviewed?.entryYear || 'sourceEntryYear' in e) err('names an entry year and says it is unknown');
  }
}

/**
 * Which IB maths course counts (docs/requirements-data.md, "IB maths course"). Every IB row that requires maths says so,
 * and "only this one" can close a course to a student only when the page's own words name it.
 * @param {any} e @param {(m: string) => void} err @param {boolean} ib
 */
function validateMaths(e, err, ib) {
  const maths = (/** @type {any[]} */ l) => (l ?? []).filter(s => /^Mathematics_/.test(s?.code)), higher = maths(e.subjects?.higherLevel);
  const needed = ib && (higher.length || maths(e.subjects?.required).length || (e.rules ?? []).some((/** @type {any} */ r) => r.of?.some((/** @type {string} */ c) => /^Mathematics_/.test(c))));
  if (!('maths' in e)) { if (needed) err('requires maths, so it needs "maths": which IB course counts at each level'); return; }
  if (!needed) { err('"maths" is for IB rows that require maths'); return; }
  const { hl, sl, from, prefers, ...rest } = e.maths ?? {};
  if (!['AA', 'AI', 'either', 'unstated'].includes(hl) || !['AA', 'AI', 'either', 'none', 'unstated', 'unclear'].includes(sl) || Object.keys(rest).length) { err('"maths" needs "hl" (AA, AI, either, unstated) and "sl" (AA, AI, either, none, unstated, unclear)'); return; }
  const named = [hl, sl].some(x => ['AA', 'AI', 'either'].includes(x)), said = [e.sourceSnippet, e.reviewed?.said].flat().filter(Boolean).join(' ');
  if (named ? !['quote', 'record'].includes(from) : from != null) err('"maths.from" is "quote" or "record" when a course is named, and left out when none is');
  if (from === 'quote') {
    const aa = /analysis (and|&) approaches|\bAA\b/i.test(said), ai = /applications? (and|&) interpretations?|\bAI\b/i.test(said), either = /either (HL|Higher Level) math|both (HL|Higher Level) math|\bIB math(ematics)? \(any\)/i.test(said);
    if ((hl === 'AA' || sl === 'AA') && !aa) err('"maths" says the page names Analysis and Approaches, but its quote doesn’t');
    if ((hl === 'AI' || sl === 'AI') && !ai) err('"maths" says the page names Applications and Interpretation, but its quote doesn’t');
    if (hl === 'either' && !(aa && ai) && !either) err('"maths" says the page accepts either course, but its quote doesn’t');
  }
  if (prefers != null && !(['AA', 'AI'].includes(prefers) && hl === 'either')) err('"maths.prefers" is AA or AI, where either course counts');
  // A name must not claim more than the row holds.
  for (const s of higher) {
    const aa = /Analysis/.test(s.name), ai = /Applications/.test(s.name), ok = hl === 'AA' ? aa && !ai : hl === 'AI' ? ai && !aa : hl === 'unstated' ? !aa && !ai && !/either/.test(s.name) : (aa && ai) || /either/.test(s.name);
    if (!ok) err(`"${s.name}" doesn’t match "maths.hl": ${hl}`);
  }
}

/** Higher Level scores, a published lower boundary and a second degree. @param {any} e @param {(m: string) => void} err @param {boolean} ib */
function validateOfferShape(e, err, ib) {
  const grade = (/** @type {any} */ n) => Number.isInteger(n) && n >= 1 && n <= 7, own = ib ? 'overallScore' : 'typicalOffer';
  const hl = (/** @type {any} */ h, /** @type {string} */ where) => {
    if (!ib) err(`${where} is for IB rows`);
    else if (!(h.each || h.total) || Object.keys(h).some(k => !['total', 'min', 'each', 'in'].includes(k)) || (h.total && !(h.total >= 3 && h.total <= 21)) || (h.min && !grade(h.min)) || (h.each && !(h.each.length === 3 && h.each.every(grade))) || !Object.values(h.in ?? {}).every(grade)) err(`${where} needs "total" with "min", or three grades in "each", and grades from 1 to 7`);
  };
  if (e.hlGrades) hl(e.hlGrades, '"hlGrades"');
  if (e.boundary) {
    const l = e.boundary.levels;
    if (!isNonEmptyString(e.boundary.by) || !Array.isArray(l) || !l.length || !l.every((/** @type {any} */ x) => x.need && (l.length === 1 ? !('for' in x) : isNonEmptyString(x.for)))) err('"boundary" needs "by" and "levels", each with "need", and with "for" when there is more than one');
    else if (l[0].need !== e[own]) err(`"boundary" must start at the row’s own ${own}`);
    if (!/guarantee/.test(e.note ?? '')) err('"note" must say a lower boundary doesn’t guarantee an offer');
  }
  if ('degree' in e !== 'otherDegree' in e) err('"degree" and "otherDegree" go together');
  if (e.otherDegree) {
    const o = e.otherDegree;
    for (const d of [e.degree, o.degree]) if (!isNonEmptyString(d?.name) || !isNonEmptyString(d?.code)) err('each degree needs a "name" and a course "code"');
    if (o[own] == null) err(`"otherDegree" needs its own ${own}`);
    if (o.hlGrades) hl(o.hlGrades, '"otherDegree.hlGrades"');
    if (o.rules) for (const m of ruleProblems({ ...e, rules: o.rules }, false, ib)) err(`otherDegree ${m}`);
  }
}

/**
 * The structured fields of a qualification entry (A-Level, IB).
 * @param {RequirementEntry} e @param {(m: string) => void} err @param {boolean} [catIsIb]
 */
function validateQualificationFields(e, err, catIsIb = false) {
  for (const k of QUAL_TEXT_KEYS) if (k in e && !isNonEmptyString(/** @type {any} */ (e)[k])) err(`"${k}" must be a non-empty string`);
  if ('overallScore' in e && !(Number.isInteger(e.overallScore) && /** @type {number} */ (e.overallScore) >= 1 && /** @type {number} */ (e.overallScore) <= 45)) {
    err('"overallScore" must be a whole number of IB points (1–45)');
  }
  if ('subjects' in e) {
    const s = e.subjects;
    if (!s || typeof s !== 'object' || Array.isArray(s)) err('"subjects" must be an object');
    else {
      for (const [group, list] of Object.entries(s)) {
        if (!SUBJECT_GROUPS.includes(group)) { err(`unknown subject group "${group}" (use ${SUBJECT_GROUPS.join(', ')})`); continue; }
        if (!Array.isArray(list) || list.length === 0) { err(`subjects.${group} must be a non-empty array (leave the group out when there are none)`); continue; }
        list.forEach((x, i) => {
          if (!x || !isNonEmptyString(x.name) || !isNonEmptyString(x.code)) err(`subjects.${group}[${i}] needs a non-empty "name" and "code"`);
        });
      }
    }
  }
  if ('rules' in e) for (const m of ruleProblems(e, false, catIsIb)) err(m);
  validateMaths(e, err, catIsIb);
  validateOfferShape(e, err, catIsIb);
  if ('withheld' in e) {
    if (!Array.isArray(e.withheld) || !e.withheld.length || !e.withheld.every(w => WITHHOLDABLE.includes(w))) {
      err(`"withheld" must be a non-empty array of ${WITHHOLDABLE.join(', ')}`);
    } else {
      for (const w of e.withheld) if (w in e) err(`"${w}" is listed as withheld but is also shown`);
      if (!isNonEmptyString(e.note)) err('an entry that withholds a value must say why in "note"');
    }
  }
}

/**
 * Validate one entry. Pushes onto `out`.
 * @param {RequirementEntry} e @param {string} where @param {string} todayIso @param {Problem[]} out
 * @param {'list' | 'qualification'} [kind]  the category's kind (default 'list')
 * @param {{snippetsRequiredFrom?: string, year?: number}} [opts]
 */
export function validateEntry(e, where, todayIso, out, kind = 'list', opts = {}) {
  const err = (/** @type {string} */ message) => out.push({ level: 'error', where, message });
  if (!e || typeof e !== 'object' || Array.isArray(e)) { err('entry must be an object'); return; }
  const shared = where.endsWith('otherQualifications');
  const allowed = [...COMMON_KEYS, ...(kind === 'qualification' ? QUAL_KEYS : LIST_KEYS), ...(shared ? ['rules'] : [])];
  for (const k of Object.keys(e)) if (!allowed.includes(k)) err(`unknown field "${k}"${kind === 'qualification' && LIST_KEYS.includes(k) ? ' (qualification categories use structured fields, not items/none/codes)' : ''}`);
  if (!STATUSES.includes(e.status)) { err(`status must be one of ${STATUSES.join(', ')} (got ${JSON.stringify(e.status)})`); return; }
  if ('note' in e && !isNonEmptyString(e.note)) err('"note" must be a non-empty string');
  if ('reviewFlag' in e && !isNonEmptyString(e.reviewFlag)) err('"reviewFlag" must be a non-empty string');

  if (e.status === 'unverified') {
    // An unverified entry may not look verified: no value, no source, no date.
    for (const k of ['items', 'none', 'sources', 'lastVerified', 'codes', 'withheld', 'sourceSnippet', ...QUAL_VALUE_KEYS]) {
      if (k in e) err(`unverified entries may not carry "${k}" — verify it (and set status) or remove it`);
    }
    if ('accepted' in e && e.accepted !== 'unknown') err('an unverified entry can only say accepted: "unknown"');
    if ('recorded' in e && !isNonEmptyString(e.recorded)) err('"recorded" must be a non-empty string');
    return;
  }

  if ('recorded' in e) err('"recorded" is only for unverified entries — the verified value goes in the entry itself');

  if (e.status === 'notApplicable') {
    if (kind !== 'qualification') err('notApplicable is only for qualification categories — a list category that lists nothing uses "none": true');
    if (e.accepted !== 'no') err('a notApplicable entry must say accepted: "no"');
    for (const k of ['items', 'none', 'codes', 'withheld', ...QUAL_VALUE_KEYS]) if (k in e) err(`a notApplicable entry may not carry "${k}"`);
    if (!isNonEmptyString(e.note)) err('a notApplicable entry must say why in "note"');
    validateProvenance(e, where, todayIso, out, opts.snippetsRequiredFrom);
    return;
  }

  // verified / partial
  if (kind === 'qualification') {
    if (e.accepted !== 'yes' && e.accepted !== 'unknown') err('a verified/partial qualification entry needs accepted: "yes" or "unknown" (use notApplicable when it is not an entry route)');
    if (!QUAL_VALUE_KEYS.some(k => k in e)) err(`a verified/partial qualification entry needs at least one of ${QUAL_VALUE_KEYS.join(', ')}`);
    validateQualificationFields(e, err, where.endsWith('ib'));
  } else {
    const hasItems = 'items' in e, hasNone = 'none' in e;
    if (hasItems === hasNone) err('needs exactly one of "items" (the requirement as published) or "none": true (source lists none)');
    if (hasItems && !isNonEmptyStringArray(e.items)) err('"items" must be a non-empty array of strings');
    if (hasNone && e.none !== true) err('"none" must be true');
    if ('codes' in e && !(Array.isArray(e.codes) && e.codes.every(c => typeof c === 'string'))) err('"codes" must be an array of strings');
    if ('rules' in e) for (const m of ruleProblems(e, true)) err(m);
  }

  // A source written for an earlier entry year: say which, and never call it verified for this cycle.
  if ('sourceEntryYear' in e) {
    const y = /** @type {any} */ (e.sourceEntryYear);
    if (!Number.isInteger(y) || y < 2020 || y > 2100) err('"sourceEntryYear" must be a year, e.g. 2026');
    else if (e.status !== 'partial') err('an entry whose source is for another entry year must be partial');
    else if (!String(e.note ?? '').includes(String(y))) err(`"note" must say the source is for ${y} entry`);
  }

  validateProvenance(e, where, todayIso, out, opts.snippetsRequiredFrom);
  validateEvidence(e, err, opts.year);
  if ('conditional' in e && (!['verified', 'partial'].includes(e.status) || !Object.values(/** @type {any} */ (e).conditional).every(isNonEmptyString))) err('"conditional" says, for each qualification, who needs the test. The entry must be verified or partial');
  if ('ownTest' in e && !(isNonEmptyString(e.ownTest) && 'conditional' in e)) err('"ownTest" names a test the university sets itself, and needs "conditional" to say who takes it');
  if (e.status === 'partial' && !isNonEmptyString(e.note)) err('a partial entry must say what is unconfirmed in "note"');
}

/** Subject codes in one group of a qualification entry. @param {RequirementEntry} e @param {string} group */
const groupCodes = (e, group) => (/** @type {any} */ (e.subjects)?.[group] ?? []).map((/** @type {any} */ s) => s.code);

/**
 * Cross-check a qualification entry against the matching engine's copy
 * of the same values in data/courseRequirements.js. Until the engine
 * reads the cycle file, the two must say the same thing.
 * @param {'aLevel' | 'ib'} catId @param {RequirementEntry} e @param {any} course
 * @returns {string[]} disagreements
 */
export function engineDisagreements(catId, e, course) {
  /** @type {string[]} */
  const out = [];
  const g = course.grades ?? {};
  const fmt = (/** @type {unknown} */ v) => JSON.stringify(v ?? null);
  const withheld = e.withheld ?? [];

  if (e.status === 'notApplicable') {
    const held = catId === 'aLevel' ? g.aLevels : (g.ib ?? (g.ibHL?.length ? g.ibHL : null) ?? g.ibHLNote);
    if (held) out.push(`marked notApplicable but the engine holds ${catId === 'aLevel' ? 'an A-Level offer' : 'IB data'} ${fmt(held)} and will match students on it — update both`);
    return out;
  }
  if (e.status === 'unverified') return out;

  /** @param {string} field @param {unknown} shown @param {unknown} engine @param {string} engineName */
  const same = (field, shown, engine, engineName) => {
    const withheldHere = withheld.includes(/** @type {any} */ (field));
    if (withheldHere) {
      if (engine == null || engine === '') out.push(`"${field}" is listed as withheld but the engine holds no ${engineName}`);
      return;
    }
    if ((shown ?? null) !== (engine ?? null)) out.push(`${field} ${fmt(shown)} disagrees with courseRequirements.js ${engineName} ${fmt(engine)} — update both`);
  };
  /** @param {string} group @param {string[]} engine @param {string} engineName */
  const sameCodes = (group, engine, engineName) => {
    const listed = groupCodes(e, group);
    if (!sameSet(listed, engine)) out.push(`subjects.${group} ${fmt(listed)} disagree with courseRequirements.js ${engineName} ${fmt(engine)} — update both`);
  };

  if (catId === 'aLevel') {
    same('typicalOffer', e.typicalOffer, g.aLevels, 'grades.aLevels');
  } else {
    same('overallScore', e.overallScore, typeof g.ib === 'number' ? g.ib : null, 'grades.ib');
    // The IB note is display text the engine does not match on: a verified
    // note may be added where the engine holds none, but must not
    // contradict one it holds.
    if (g.ibHLNote != null || withheld.includes('detail')) same('detail', e.detail, g.ibHLNote, 'grades.ibHLNote');
    sameCodes('higherLevel', g.ibHL ?? [], 'grades.ibHL');
  }
  sameCodes('required', course.requirements?.essential ?? [], 'requirements.essential');
  sameCodes('preferred', course.requirements?.preferred ?? [], 'requirements.preferred');
  return out;
}

/**
 * Validate a cycle file.
 * @param {RequirementCycle} cycle
 * @param {object} ctx
 * @param {RequirementsConfig} ctx.config
 * @param {any[]} ctx.courses     the course dataset (data/courseRequirements.js)
 * @param {string} ctx.today      YYYY-MM-DD
 * @param {Set<string>} [ctx.officialHosts]  data/requirements/source-hosts.json "official";
 *   when given, every source host must be listed there or the source marked type "secondary".
 * @returns {Problem[]}
 */
export function validateCycle(cycle, { config, courses, today, officialHosts }) {
  /** @type {Problem[]} */
  const out = [];
  const id = cycle?.cycle;
  const at = (/** @type {string[]} */ ...p) => [id ?? '?', ...p].join(' › ');
  const err = (/** @type {string} */ where, /** @type {string} */ message) => out.push({ level: 'error', where, message });

  if (typeof id !== 'string' || !config.cycles[id]) { err(at(), `cycle id ${JSON.stringify(id)} is not listed in config.cycles`); return out; }
  if (cycle.label !== config.cycles[id].label) err(at(), `label ${JSON.stringify(cycle.label)} does not match config label ${JSON.stringify(config.cycles[id].label)}`);
  if (!cycle.courses || typeof cycle.courses !== 'object') { err(at(), 'missing "courses" object'); return out; }

  const isCurrent = id === config.currentCycle;
  const catIds = config.categories.map(c => c.id);
  const byId = new Map(courses.map(c => [c.id, c]));

  // Coverage: the CURRENT cycle must describe every course on the site.
  // Older cycles are historical and may legitimately differ.
  if (isCurrent) {
    for (const c of courses) if (!(c.id in cycle.courses)) err(at(c.id), 'course has no requirements record in the current cycle');
    for (const cid of Object.keys(cycle.courses)) if (!byId.has(cid)) err(at(cid), 'record for a course id that does not exist in data/courseRequirements.js');
  }

  for (const [cid, rec] of Object.entries(cycle.courses)) {
    if (!rec || typeof rec !== 'object') { err(at(cid), 'record must be an object'); continue; }
    for (const cat of catIds) if (!(cat in rec)) err(at(cid, cat), 'missing required category');
    for (const cat of Object.keys(rec)) if (!catIds.includes(cat)) err(at(cid, cat), 'unknown category (add it to config.categories first)');
    for (const cat of config.categories) {
      if (cat.id in rec) validateEntry(rec[cat.id], at(cid, cat.id), today, out, cat.kind ?? 'list', { snippetsRequiredFrom: config.snippetsRequiredFrom, year: Number(id) });
    }

    // Cross-check against the matching engine's copy (current cycle only):
    // until the engine reads this file, both must say the same thing.
    const course = byId.get(cid);
    if (isCurrent && course) {
      const tests = rec.admissionsTests;
      if (tests && tests.status !== 'unverified') {
        const listed = tests.none ? [] : (tests.codes ?? []);
        if (!sameSet(listed, course.admissionTests ?? [])) {
          err(at(cid, 'admissionsTests'), `tests ${JSON.stringify(listed)} disagree with courseRequirements.js admissionTests ${JSON.stringify(course.admissionTests ?? [])} — update both`);
        }
      }
      const subj = rec.subjectPrerequisites;
      if (subj && subj.status !== 'unverified') {
        const listed = subj.none ? [] : (subj.codes ?? []);
        const engine = [...(course.requirements?.essential ?? []), ...(course.requirements?.preferred ?? [])];
        if (!sameSet(listed, engine)) {
          err(at(cid, 'subjectPrerequisites'), `subjects ${JSON.stringify(listed)} disagree with courseRequirements.js essential+preferred ${JSON.stringify(engine)} — update both`);
        }
      }
      // noSubjectRequirements exempts a course from the field-relevance
      // guard, so it needs a verified, quoted statement of no required subjects.
      if (course.noSubjectRequirements != null) {
        const ok = course.noSubjectRequirements === true
          && !(course.requirements?.essential ?? []).length && !(course.requirements?.preferred ?? []).length
          && subj?.status === 'verified' && !!subj.sourceSnippet;
        if (!ok) err(at(cid, 'subjectPrerequisites'), 'noSubjectRequirements needs true, empty essential/preferred and a verified, quoted subjectPrerequisites row');
      }
      // subjectNote: a subject requirement the engine cannot match on, shown
      // on the card in the university's own words. Display only. Each value
      // must appear word for word in that qualification's quoted row.
      for (const m of subjectNoteProblems(course.subjectNote, rec)) err(at(cid, 'subjectNote'), m);
      // Other qualifications: where the engine holds an AP requirement it
      // matches AP students on, the checked row must still show it.
      const oq = rec.otherQualifications;
      const engineAp = apItem(course);
      if (engineAp && oq && oq.status !== 'unverified' && !(oq.items ?? []).includes(engineAp)) {
        err(at(cid, 'otherQualifications'), `the engine's AP requirement ${JSON.stringify(engineAp)} is missing from items — keep it (mark the row partial and put the official value in the note) or update both`);
      }
      for (const q of /** @type {const} */ (['aLevel', 'ib'])) {
        const e = rec[q];
        if (e && typeof e === 'object') for (const m of engineDisagreements(q, e, course)) err(at(cid, q), m);
      }
      // The typed requirement records the site reads (requirement-records.js):
      // every checked record needs a source URL, a status and a last-checked date.
      for (const r of records.recordsFor({ config, cycle, course })) {
        for (const m of records.recordProblems(r)) err(at(cid, r.category), `record ${r.id}: ${m}`);
      }
    }
    if (officialHosts) for (const [cat, e] of Object.entries(rec)) {
      for (const m of sourceTypeProblems(e, officialHosts)) err(at(cid, cat), m);
    }
  }
  return out;
}

/**
 * Source types: a source counts as official only if its host is in the
 * registry (data/requirements/source-hosts.json); anything else must be
 * marked type "secondary", and a verified entry needs an official source.
 * @param {any} e  @param {Set<string>} officialHosts
 * @returns {string[]}
 */
export function sourceTypeProblems(e, officialHosts) {
  /** @type {string[]} */
  const out = [];
  if (!e || !Array.isArray(e.sources)) return out;
  e.sources.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
    let host;
    try { host = new URL(s?.url).hostname; } catch { return; }
    if (s.type !== 'secondary' && !officialHosts.has(host)) {
      out.push(`sources[${i}] host ${host} is not in data/requirements/source-hosts.json — confirm it is the institution's own site and add it, or mark the source type: "secondary"`);
    }
  });
  if (e.status === 'verified' && e.sources.length && e.sources.every((/** @type {any} */ s) => s?.type === 'secondary')) {
    out.push('a verified entry needs at least one official source; with secondary sources only, mark it partial');
  }
  return out;
}

/** The requirement row each subjectNote key must be quoted from. */
export const SUBJECT_NOTE_ROWS = /** @type {const} */ ({ aLevels: 'aLevel', ib: 'ib' });

/**
 * Problems with a course's optional subjectNote ({ aLevels?, ib? }): each
 * value is a non-empty string found word for word in the sourceSnippet of
 * that qualification's checked (not unverified) row in the record.
 * @param {unknown} note
 * @param {Record<string, any>} rec
 * @returns {string[]}
 */
export function subjectNoteProblems(note, rec) {
  if (note == null) return [];
  if (typeof note !== 'object' || Array.isArray(note) || !Object.keys(note).length) {
    return ['subjectNote must be an object keyed by aLevels and/or ib'];
  }
  /** @type {string[]} */
  const out = [];
  for (const [key, value] of Object.entries(note)) {
    const rowId = /** @type {Record<string, string>} */ (SUBJECT_NOTE_ROWS)[key];
    if (!rowId) { out.push(`unknown key ${JSON.stringify(key)} (allowed: ${Object.keys(SUBJECT_NOTE_ROWS).join(', ')})`); continue; }
    if (typeof value !== 'string' || !value.trim()) { out.push(`${key} must be a non-empty string`); continue; }
    const row = rec?.[rowId];
    const snippets = row && row.status !== 'unverified' ? [row.sourceSnippet].flat().filter(s => typeof s === 'string') : [];
    if (!snippets.some(s => s.includes(value))) {
      out.push(`${key} ${JSON.stringify(value)} must appear word for word in the sourceSnippet of the checked ${rowId} row`);
    }
  }
  return out;
}

/**
 * Validate the config itself.
 * @param {RequirementsConfig} config
 * @returns {Problem[]}
 */
export function validateConfig(config) {
  /** @type {Problem[]} */
  const out = [];
  const err = (/** @type {string} */ message) => out.push({ level: 'error', where: 'config', message });
  if (!config.cycles || !config.cycles[config.currentCycle]) err(`currentCycle ${JSON.stringify(config.currentCycle)} is not in config.cycles`);
  if ('snippetsRequiredFrom' in config && !isIsoDate(config.snippetsRequiredFrom ?? '')) err('snippetsRequiredFrom must be a YYYY-MM-DD date');
  for (const [cid, info] of Object.entries(config.cycles ?? {})) {
    if (!/^\d{4}$/.test(cid)) err(`cycle id ${JSON.stringify(cid)} must be a 4-digit entry year`);
    if (!info?.label || !info?.applicationPeriod) err(`cycle ${cid} needs label and applicationPeriod`);
  }
  const ids = (config.categories ?? []).map(c => c.id);
  if (!ids.length) err('no categories defined');
  if (new Set(ids).size !== ids.length) err('duplicate category ids');
  for (const c of config.categories ?? []) if (!c.id || !c.label) err('every category needs id and label');
  for (const c of config.categories ?? []) if ('kind' in c && c.kind !== 'list' && c.kind !== 'qualification') err(`category ${c.id}: kind must be "list" or "qualification"`);
  for (const c of config.categories ?? []) if (!records.REQUIREMENT_TYPES.includes(/** @type {any} */ (c).requirementType)) err(`category ${c.id}: requirementType must be one of ${records.REQUIREMENT_TYPES.join(', ')}`);
  // The matching engine reads A-Level and IB; the cross-check needs both.
  for (const [id, label] of [['aLevel', 'A-Level'], ['ib', 'IB']]) {
    const c = (config.categories ?? []).find(x => x.id === id);
    if (!c) err(`the ${label} category ("${id}") is missing — the matching engine reads ${label} data, so the requirements must cover it`);
    else if (c.kind !== 'qualification') err(`category ${id} must have kind: "qualification"`);
  }
  return out;
}

export const RETIRED_REASONS = ['graduate-entry: not open to school leavers', 'not open to school leavers: needs CEGEP or university credits'];

/**
 * Validate the retired-courses list (data/courseRequirements.js
 * retiredCourses). Course ids are a permanent API: a retired id may never
 * be a course id again, nor hold a requirements record in any cycle, nor be
 * mapped to interview records.
 * @param {any} retired
 * @param {object} ctx
 * @param {any[]} ctx.courses                       the course dataset
 * @param {Record<string, {courses: Record<string, any>}>} [ctx.cycles]  every cycle file, by id
 * @param {{courses?: Record<string, any>}} [ctx.interviews]            data/interviews.js interviewData
 * @param {string} ctx.today                        YYYY-MM-DD
 * @returns {Problem[]}
 */
export function validateRetired(retired, { courses, cycles = {}, interviews, today }) {
  /** @type {Problem[]} */
  const out = [];
  const err = (/** @type {string} */ where, /** @type {string} */ message) => out.push({ level: 'error', where: `retiredCourses › ${where}`, message });
  if (!Array.isArray(retired)) { err('?', 'must be an array'); return out; }
  const courseIds = new Set(courses.map(c => c.id));
  const seen = new Set();
  retired.forEach((r, i) => {
    const where = typeof r?.id === 'string' ? r.id : `#${i}`;
    if (!r || typeof r !== 'object') { err(where, 'entry must be an object'); return; }
    if (typeof r.id !== 'string' || !/^[a-z0-9-]+$/.test(r.id)) err(where, 'id must be a course id (a-z, 0-9, hyphens)');
    if (seen.has(r.id)) err(where, 'retired twice');
    seen.add(r.id);
    if (courseIds.has(r.id)) err(where, 'a retired id is a course id again — course ids are never reused');
    for (const [cid, cycle] of Object.entries(cycles)) if (cycle?.courses && r.id in cycle.courses) err(where, `still has a requirements record in cycle ${cid}`);
    if (interviews?.courses && r.id in interviews.courses) err(where, 'still mapped to interview records in data/interviews.js');
    for (const k of ['name', 'university']) if (!isNonEmptyString(r[k])) err(where, `needs "${k}" (as it was shown)`);
    if (!RETIRED_REASONS.includes(r.reason)) err(where, `reason must be one of: ${RETIRED_REASONS.map(x => JSON.stringify(x)).join(', ')}`);
    if (!isIsoDate(r.retired) || r.retired > today) err(where, '"retired" must be a YYYY-MM-DD date, not in the future');
    const e = r.evidence;
    if (!e || typeof e !== 'object') { err(where, 'needs evidence { source, accessed, sourceSnippet }'); return; }
    if (typeof e.source !== 'string' || !/^https:\/\//.test(e.source)) err(where, 'evidence.source must be an https URL');
    if (!isIsoDate(e.accessed) || e.accessed > today) err(where, 'evidence.accessed must be a YYYY-MM-DD date, not in the future');
    if (!isNonEmptyString(e.sourceSnippet)) err(where, 'evidence.sourceSnippet must quote the source verbatim');
    const extra = Object.keys(r).filter(k => !['id', 'name', 'university', 'reason', 'retired', 'evidence'].includes(k));
    if (extra.length) err(where, `unknown key(s): ${extra.join(', ')}`);
  });
  return out;
}
