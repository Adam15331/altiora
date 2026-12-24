// @ts-check
// How each requirement row is known, for the people who look after the data (docs/requirements-data.md, "Evidence").
// Worked out from what the row holds, so it can't drift from it.

/** @typedef {'direct' | 'reviewed' | 'relayed' | 'unquoted' | 'inferred' | 'unresolved'} Evidence */

/** @type {Record<Evidence, string>} */
export const EVIDENCE = {
  direct: 'Altiora opened the official page and holds its words',
  reviewed: 'A reviewer read the official page and supplied what it says. Altiora didn’t open it',
  relayed: 'Read through another service or a browser header, not opened directly. A person still has to check it',
  unquoted: 'Checked, but no wording from the page is held',
  inferred: 'A rule here comes from what the page asks of another qualification. Shown as a question, never as met or missing',
  unresolved: 'Not checked. Students see “Not verified”',
};

/** @param {any} e  a requirement row, with its review flag merged in @returns {Evidence} */
export function evidenceOf(e) {
  if (!e || e.status === 'unverified') return 'unresolved';
  if ((e.rules ?? []).some((/** @type {any} */ r) => r.unconfirmed)) return 'inferred';
  if (e.reviewed) return 'reviewed';
  if (/r\.jina\.ai|browser User-Agent/.test(e.reviewFlag ?? '')) return 'relayed';
  return e.sourceSnippet ? 'direct' : 'unquoted';
}

/** Which entry year the page is for: this cycle's, an earlier one, or not stated. @param {any} e @returns {'this' | 'earlier' | 'unknown'} */
export const entryYearOf = e => (e?.entryYearUnknown ? 'unknown' : e?.sourceEntryYear ? 'earlier' : 'this');
