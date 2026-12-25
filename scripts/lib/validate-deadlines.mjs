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
  return quote.includes(`${m[1]}:${m[2]}`) || (h > 12 && quote.includes(`${h - 12}:${m[2]}pm`)) || (m[2] === '00' && new RegExp(`\\b${h > 12 ? h - 12 : h}${h >= 12 ? 'pm' : 'am'}\\b`).test(quote));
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

/**
 * Validates data/deadlines/sat-act.js. A published sitting needs its
 * registration dates; an expected one must not have any.
 * @param {any} data
 * @param {{ officialHosts: Set<string>, today: string }} ctx
 * @returns {Array<{level: 'error' | 'warning', where: string, message: string}>}
 */
export function validateSittings(data, { officialHosts, today }) {
  /** @type {Array<{level: 'error' | 'warning', where: string, message: string}>} */
  const out = [];
  const err = (/** @type {string} */ id, /** @type {string} */ message) => out.push({ level: 'error', where: `data/deadlines/sat-act.js ${id}`, message });
  for (const [test, s] of Object.entries(data?.SOURCES ?? {})) for (const src of [s, ...(s.scores ? [s.scores] : [])]) {
    let host = '';
    try { host = new URL(src.url).protocol === 'https:' ? new URL(src.url).hostname : ''; } catch { /* reported below */ }
    if (!host || !officialHosts.has(host)) err(test, `source host ${host || '(none)'} is not in data/requirements/source-hosts.json`);
    if (!src.label) err(test, 'source has no label');
    if (!isDate(s.lastVerified) || s.lastVerified > today) err(test, 'needs a lastVerified date that is not in the future');
    if (!s.where || !s.whereQuote) err(test, 'must say where its dates apply, with the quote');
  }
  // "12-13 February" states its first day too.
  const states = (/** @type {string} */ quote, /** @type {string} */ iso) => {
    const d = Number(iso.slice(8, 10)), month = MONTHS[Number(iso.slice(5, 7)) - 1];
    return new RegExp(`(?:\\b${d}(?:-\\d{1,2})?\\s+${month}\\b|\\b${month}\\s+${d}\\b)`).test(quote);
  };
  const days = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(b) - Date.parse(a)) / 86400000;
  const seen = new Set();
  for (const r of data?.records ?? []) {
    const id = r.id ?? '(no id)', cells = String(r.quote ?? '').split(' | ');
    if (seen.has(id)) err(id, 'duplicate id');
    seen.add(id);
    if (!data.SOURCES[r.test]) err(id, 'has no source for its test');
    if (id !== `${String(r.test).toLowerCase()}-${r.date}`) err(id, 'id must be the test and its first day');
    if (!['published', 'expected'].includes(r.status)) err(id, 'status must be published or expected');
    if (!isDate(r.date) || !states(cells[0], r.date) || !cells[0].includes(r.date.slice(0, 4))) err(id, 'the quote does not state the test date with its year');
    if (r.endDate && (!isDate(r.endDate) || r.endDate <= r.date || !states(cells[0], r.endDate))) err(id, 'the quote does not state endDate');
    if (r.status === 'expected') { for (const k of ['register', 'late', 'scores']) if (r[k]) err(id, `an expected sitting has no ${k} date yet`); continue; }
    for (const [k, cell] of /** @type {Array<[string, string]>} */ ([['register', cells[1]], ['late', cells[2]], ...(r.test === 'ACT' ? [['scores', cells[4]]] : [])])) {
      if (!isDate(r[k]) || !states(cell ?? '', r[k])) err(id, `the quote does not state ${k}`);
      else if (/\b\d{4}\b/.test(cell) && !cell.includes(r[k].slice(0, 4))) err(id, `the quote gives another year for ${k}`);
    }
    if (!(r.register <= r.late && r.late < r.date && days(r.register, r.date) <= 60)) err(id, 'registration must close shortly before the test');
    if (r.scores && !(r.scores > r.date && days(r.date, r.scores) <= 60)) err(id, 'scores must come out shortly after the test');
  }
  return out;
}
