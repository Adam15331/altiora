// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — SAT and ACT sittings.
 *
 * These belong to a testing year, not to one entry year, so they are kept
 * apart from the entry-year files. Read on the test makers' own pages.
 *
 *   published   the maker has set the date, and when registration closes
 *   expected    the maker lists the date as "anticipated" (SAT) or "projected"
 *               (ACT). Altiora plans with it and never calls it official. It
 *               has no registration date until the maker publishes one.
 *
 * Adding or changing a sitting:
 *   1. Read it on the page in SOURCES. `quote` is that table row, cell by cell.
 *   2. The ACT table gives the year on the test date only. Its other dates are
 *      in the same row, and `npm run validate` checks they fall close to it.
 *   3. When an expected sitting is published, keep its id and change its status.
 *   4. Add a line to data/requirements/CHANGELOG.md.
 *
 * `scores` for the SAT comes from the score release page, not the quoted row.
 *
 * Browser: classic script, exposes `AltioraTestSittings`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* exported AltioraTestSittings */
const AltioraTestSittings = (() => {
  const SOURCES = {
    SAT: { url: 'https://satsuite.collegeboard.org/sat/dates-deadlines', label: 'College Board: SAT dates and deadlines', maker: 'College Board', expected: 'anticipated', lastVerified: '2026-12-22',
      where: 'The same dates apply in every country.', whereQuote: 'These test dates and deadlines apply to all students—U.S. and international—taking the SAT:',
      late: 'Late registration costs extra.', lateQuote: 'Late registration is available worldwide. Additional fees apply.',
      scores: { url: 'https://satsuite.collegeboard.org/scores/score-release-dates', label: 'College Board: score release dates' } },
    ACT: { url: 'https://global.act.org/content/global/en/products-and-services/the-act-non-us/registration.html', label: 'ACT: dates outside the US', maker: 'ACT', expected: 'projected', lastVerified: '2026-12-22',
      where: 'These dates are for countries outside the US. Inside the US, ACT has different ones.', whereQuote: 'Non-US test dates are for all countries outside of the US, US territories, and Puerto Rico.',
      late: 'Late registration costs extra.', lateQuote: 'Late Fee Required' },
  };

  /** @type {Array<{id: string, test: 'SAT' | 'ACT', status: 'published' | 'expected', date: string, endDate?: string, register?: string, late?: string, scores?: string, quote: string}>} */
  const records = [
    { id: 'sat-2026-10-03', test: 'SAT', status: 'published', date: '2026-10-03', register: '2026-09-18', late: '2026-09-22', scores: '2026-10-16', quote: 'October 3, 2026 | September 18, 2026 | September 22, 2026' },
    { id: 'sat-2026-11-07', test: 'SAT', status: 'published', date: '2026-11-07', register: '2026-10-23', late: '2026-10-27', scores: '2026-11-20', quote: 'November 7, 2026 | October 23, 2026 | October 27, 2026' },
    { id: 'sat-2026-12-05', test: 'SAT', status: 'published', date: '2026-12-05', register: '2026-11-20', late: '2026-11-24', scores: '2026-12-18', quote: 'December 5, 2026 | November 20, 2026 | November 24, 2026' },
    { id: 'sat-2027-03-06', test: 'SAT', status: 'published', date: '2027-03-06', register: '2027-02-19', late: '2027-02-23', scores: '2027-03-19', quote: 'March 6, 2027 | February 19, 2027 | February 23, 2027' },
    { id: 'sat-2027-05-01', test: 'SAT', status: 'published', date: '2027-05-01', register: '2027-04-16', late: '2027-04-20', scores: '2027-05-14', quote: 'May 1, 2027 | April 16, 2027 | April 20, 2027' },
    { id: 'sat-2027-06-05', test: 'SAT', status: 'published', date: '2027-06-05', register: '2027-05-21', late: '2027-05-25', scores: '2027-06-21', quote: 'June 5, 2027 | May 21, 2027 | May 25, 2027' },
    { id: 'sat-2027-08-28', test: 'SAT', status: 'expected', date: '2027-08-28', quote: 'August 28, 2027' },
    { id: 'sat-2027-09-18', test: 'SAT', status: 'expected', date: '2027-09-18', quote: 'September 18, 2027' },
    { id: 'sat-2027-10-09', test: 'SAT', status: 'expected', date: '2027-10-09', quote: 'October 9, 2027' },
    { id: 'sat-2027-11-06', test: 'SAT', status: 'expected', date: '2027-11-06', quote: 'November 6, 2027' },
    { id: 'sat-2027-12-04', test: 'SAT', status: 'expected', date: '2027-12-04', quote: 'December 4, 2027' },
    { id: 'sat-2028-03-04', test: 'SAT', status: 'expected', date: '2028-03-04', quote: 'March 4, 2028' },
    { id: 'sat-2028-05-06', test: 'SAT', status: 'expected', date: '2028-05-06', quote: 'May 6, 2028' },
    { id: 'sat-2028-06-03', test: 'SAT', status: 'expected', date: '2028-06-03', quote: 'June 3, 2028' },
    { id: 'act-2026-09-05', test: 'ACT', status: 'published', date: '2026-09-05', register: '2026-08-07', late: '2026-08-21', scores: '2026-09-10', quote: '5 September, 2026 | 7 August | 21 August | 21 August | 10 September' },
    { id: 'act-2026-10-23', test: 'ACT', status: 'published', date: '2026-10-23', endDate: '2026-10-24', register: '2026-09-25', late: '2026-10-09', scores: '2026-10-29', quote: '23-24 October, 2026 | 25 September | 9 October | 9 October | 29 October' },
    { id: 'act-2026-12-11', test: 'ACT', status: 'published', date: '2026-12-11', endDate: '2026-12-12', register: '2026-11-13', late: '2026-11-27', scores: '2026-12-17', quote: '11-12 December, 2026 | 13 November | 27 November | 27 November | 17 December' },
    { id: 'act-2027-02-12', test: 'ACT', status: 'published', date: '2027-02-12', endDate: '2027-02-13', register: '2027-01-15', late: '2027-01-29', scores: '2027-02-18', quote: '12-13 February, 2027 | 15 January | 29 January | 29 January | 18 February' },
    { id: 'act-2027-04-02', test: 'ACT', status: 'published', date: '2027-04-02', endDate: '2027-04-03', register: '2027-03-05', late: '2027-03-19', scores: '2027-04-08', quote: '2-3 April, 2027 | 5 March | 19 March | 19 March | 8 April' },
    { id: 'act-2027-06-11', test: 'ACT', status: 'published', date: '2027-06-11', endDate: '2027-06-12', register: '2027-05-14', late: '2027-05-28', scores: '2027-06-17', quote: '11-12 June, 2027 | 14 May | 28 May | 28 May | 17 June' },
    { id: 'act-2027-07-09', test: 'ACT', status: 'published', date: '2027-07-09', endDate: '2027-07-10', register: '2027-06-11', late: '2027-06-25', scores: '2027-07-15', quote: '9-10 July, 2027 | 11 June | 25 June | 25 June | 15 July' },
    { id: 'act-2027-09-11', test: 'ACT', status: 'expected', date: '2027-09-11', quote: '11 September, 2027' },
    { id: 'act-2027-10-22', test: 'ACT', status: 'expected', date: '2027-10-22', endDate: '2027-10-23', quote: '22-23 October, 2027' },
    { id: 'act-2027-12-17', test: 'ACT', status: 'expected', date: '2027-12-17', endDate: '2027-12-18', quote: '17-18 December, 2027' },
    { id: 'act-2028-02-18', test: 'ACT', status: 'expected', date: '2028-02-18', endDate: '2028-02-19', quote: '18-19 February, 2028' },
    { id: 'act-2028-04-14', test: 'ACT', status: 'expected', date: '2028-04-14', endDate: '2028-04-15', quote: '14-15 April, 2028' },
    { id: 'act-2028-06-16', test: 'ACT', status: 'expected', date: '2028-06-16', endDate: '2028-06-17', quote: '16-17 June, 2028' },
    { id: 'act-2028-07-14', test: 'ACT', status: 'expected', date: '2028-07-14', endDate: '2028-07-15', quote: '14-15 July, 2028' },
  ];

  return { SOURCES, records };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AltioraTestSittings;
