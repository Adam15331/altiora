// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Validates data/deadlines/<entry year>.js for `npm run validate`.
 * An official date with no source, status, last-checked date or quote, or
 * whose quote does not state that date and year, fails the build.
 * ═══════════════════════════════════════════════════════════════ */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['application', 'test-registration', 'test', 'interview'];
const APPLIES = ['courseIds', 'exceptCourseIds', 'country', 'test', 'universities', 'exceptUniversities'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A real calendar date? @param {any} s */
const isDate = s => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Does the quote state this day and month, and its year? @param {string} quote @param {string} iso */
export function quoteStates(quote, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const month = `${MONTHS[m - 1].slice(0, 3)}(?:${MONTHS[m - 1].slice(3)})?`;
  const dayMonth = new RegExp(`(?:\\b0?${d}(?:st|nd|rd|th)?\\.?\\s+${month}\\b|\\b${month}\\s+0?${d}(?:st|nd|rd|th)?\\b)`);
  return dayMonth.test(quote) && new RegExp(`\\b${y}\\b`).test(quote);
}

/** Does the quote state this time ("18:00" or "6pm")? @param {string} quote @param {string} time */
function quoteStatesTime(quote, time) {
  const m = /^(\d{2}):(\d{2}) UK time$/.exec(time);
  if (!m) return false;
  const h = Number(m[1]);
  return quote.includes(`${m[1]}:${m[2]}`) || (m[2] === '00' && new RegExp(`\\b${h > 12 ? h - 12 : h}${h >= 12 ? 'pm' : 'am'}\\b`).test(quote));
}

/** UCAS's 15 October group: Oxford, Cambridge, and medicine, dentistry and veterinary courses. @param {any} c */
const isEarlyUk = c => c.country === 'UK' && (/\b(medicine|dentistry|dental|veterinary)\b/i.test(c.name)
  || ['University of Oxford', 'University of Cambridge'].includes(c.university));

/**
 * @param {any} data
 * @param {{ entryYear: number, courses: any[], cycle: any, officialHosts: Set<string>, today: string }} ctx
 * @returns {Array<{level: 'error' | 'warning', where: string, message: string}>}
 */
export function validateDeadlines(data, { entryYear, courses, cycle, officialHosts, today }) {
  /** @type {Array<{level: 'error' | 'warning', where: string, message: string}>} */
  const out = [];
  const file = `data/deadlines/${entryYear}.js`;
  const err = (/** @type {string} */ id, /** @type {string} */ message) => out.push({ level: 'error', where: `${file} ${id}`, message });
  if (data?.entryYear !== entryYear) err('', `entryYear must be ${entryYear}`);
  if (!Array.isArray(data?.records)) { err('', 'records must be a list'); return out; }

  const ids = new Set(courses.map(c => c.id));
  const universities = new Set(courses.map(c => c.university));
  const seen = new Set();
  for (const r of data.records) {
    const id = r?.id ?? '(no id)';
    if (!/^[a-z0-9-]+-\d{4}$/.test(id)) err(id, 'id must be lower-case words ending in the year');
    if (seen.has(id)) err(id, 'duplicate id: two events would share one calendar UID');
    seen.add(id);
    if (!KINDS.includes(r.kind)) err(id, `kind must be one of ${KINDS.join(', ')}`);
    if (!r.title) err(id, 'has no title');
    if (r.status !== 'verified') err(id, 'status must be "verified": a date that is not verified does not belong here');
    if (!isDate(r.lastVerified)) err(id, 'has no lastVerified date');
    else if (r.lastVerified > today) err(id, 'lastVerified is in the future');
    let host = '';
    try { host = new URL(r.source?.url).protocol === 'https:' ? new URL(r.source.url).hostname : ''; } catch { /* reported below */ }
    if (!host) err(id, 'has no https source URL');
    else if (!officialHosts.has(host)) err(id, `source host ${host} is not in data/requirements/source-hosts.json`);
    if (!r.source?.label) err(id, 'source has no label');

    const quote = typeof r.sourceSnippet === 'string' ? r.sourceSnippet : '';
    if (!quote) err(id, 'has no sourceSnippet');
    for (const [field, value] of [['date', r.date], ...('endDate' in r ? [['endDate', r.endDate]] : [])]) {
      if (!isDate(value)) err(id, `${field} is not a real YYYY-MM-DD date`);
      else if (quote && !quoteStates(quote, value)) err(id, `the quote does not state ${field} ${value} with its year`);
    }
    if (r.endDate && r.endDate < r.date) err(id, 'endDate is before date');
    if (r.time && !quoteStatesTime(quote, r.time)) err(id, `the quote does not state the time ${r.time}`);

    const a = r.applies ?? {};
    if (!Object.keys(a).length) err(id, 'applies is empty');
    for (const k of Object.keys(a)) if (!APPLIES.includes(k)) err(id, `applies.${k} is not a known condition`);
    for (const c of [...(a.courseIds ?? []), ...(a.exceptCourseIds ?? [])]) if (!ids.has(c)) err(id, `unknown course ${c}`);
    for (const u of [...(a.universities ?? []), ...(a.exceptUniversities ?? [])]) if (!universities.has(u)) err(id, `unknown university ${u}`);

    // A date taken from a requirement row must still match that row.
    if (r.requirement) {
      if (!a.courseIds?.length) err(id, 'a date taken from a requirement row must list its courseIds');
      for (const c of a.courseIds ?? []) {
        const row = cycle?.[c]?.[r.requirement];
        const quotes = [row?.sourceSnippet ?? []].flat();
        if (row?.status !== 'verified') err(id, `${c} ${r.requirement} is not verified`);
        else if (!quotes.some((/** @type {string} */ q) => q.includes(quote))) err(id, `${c} ${r.requirement} does not contain this quote`);
        else if (!row.sources?.some((/** @type {any} */ s) => s.url === r.source?.url)) err(id, `${c} ${r.requirement} does not list this source`);
        else if (row.lastVerified !== r.lastVerified) err(id, `${c} ${r.requirement} was last checked ${row.lastVerified}, not ${r.lastVerified}`);
      }
    }
  }

  // Every UK course gets exactly one UCAS date, and the right one.
  const ucas = data.records.filter((/** @type {any} */ r) => /^uk-deadline-/.test(r?.id ?? ''));
  if (ucas.length) {
    const october = new Set(ucas.find((/** @type {any} */ r) => r.date?.slice(5, 7) === '10')?.applies?.courseIds ?? []);
    const except = new Set(ucas.find((/** @type {any} */ r) => r.date?.slice(5, 7) === '01')?.applies?.exceptCourseIds ?? []);
    for (const c of courses) {
      if (october.has(c.id) !== isEarlyUk(c)) err('uk-deadline', `${c.id} is ${isEarlyUk(c) ? 'missing from' : 'wrongly in'} the 15 October list`);
      if (october.has(c.id) !== except.has(c.id)) err('uk-deadline', `${c.id} must be in both UCAS lists or neither`);
    }
  }
  return out;
}
