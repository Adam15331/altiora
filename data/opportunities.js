// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — opportunities.js: places to look, not a list of what's on.
 *
 * Competitions, courses, lectures, research and open-source work change
 * every year, and Altiora can't keep their dates or rules up to date. So each
 * record is a lasting page run by whoever organises the thing, with one line
 * on what it is, taken from that page. It holds no date, fee or age rule.
 * Where the page says who it is for, `who` says so. Free ones come first.
 *
 * Adding one: open the page with a plain request, check it says what `what`
 * says, set `checked`, and run `npm run validate`.
 *
 * Browser: `AltioraOpportunities`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* exported AltioraOpportunities */
const AltioraOpportunities = (() => {
  const CHECKED = '2026-12-22';
  const KINDS = { competition: 'Competition', learn: 'Learn on your own', research: 'Real research', open: 'Open source', talk: 'Lectures and talks', outreach: 'University outreach' };
  // What to find out before joining anything. The same questions for every kind.
  const CHECKS = ['Who runs it. A university, a school, a museum or a known charity is easy to check.', 'Who can enter: age, country, and whether your school has to sign you up.', 'What it costs. Good ones are often free, and paying doesn’t make one count for more.', 'When it closes, on its own page for this year.', 'What it asks you to share. Talk to a parent before giving personal details.'];
  /** @type {Array<{id: string, kind: string, title: string, url: string, what: string, who?: string, free?: boolean, fields: string[], checked: string}>} */
  const RECORDS = [
    { id: 'isaac-science', kind: 'learn', title: 'Isaac Science', url: 'https://isaacscience.org/', what: 'Practice questions in physics, chemistry, biology and maths.', free: true, fields: ['engineering', 'sciences', 'medicine', 'mathematics'], checked: CHECKED },
    { id: 'nrich', kind: 'learn', title: 'NRICH', url: 'https://nrich.maths.org/', what: 'Maths problems to think about for longer than a lesson.', free: true, fields: ['mathematics', 'engineering', 'cs', 'economics'], checked: CHECKED },
    { id: 'plus-maths', kind: 'learn', title: 'Plus Magazine', url: 'https://plus.maths.org/', what: 'Articles on what mathematics is used for.', free: true, fields: ['mathematics', 'economics', 'sciences'], checked: CHECKED },
    { id: 'project-euler', kind: 'learn', title: 'Project Euler', url: 'https://projecteuler.net/', what: 'Problems that need both maths and programming.', free: true, fields: ['cs', 'mathematics'], checked: CHECKED },
    { id: 'isaac-cs', kind: 'learn', title: 'Isaac Computer Science', url: 'https://isaaccomputerscience.org/', what: 'Computer science topics and questions.', free: true, fields: ['cs'], checked: CHECKED },
    { id: 'kaggle-learn', kind: 'learn', title: 'Kaggle Learn', url: 'https://www.kaggle.com/learn', what: 'Short courses in data and programming.', free: true, fields: ['cs', 'economics', 'business'], checked: CHECKED },
    { id: 'first-contributions', kind: 'open', title: 'First Contributions', url: 'https://firstcontributions.github.io/', what: 'A walk through making your first open-source change.', free: true, fields: ['cs'], checked: CHECKED },
    { id: 'open-source-guide', kind: 'open', title: 'How to contribute to open source', url: 'https://opensource.guide/how-to-contribute/', what: 'How projects work, and how to find one that wants help.', free: true, fields: ['cs'], checked: CHECKED },
    { id: 'bebras', kind: 'competition', title: 'Bebras', url: 'https://www.bebras.org/', what: 'A computational thinking challenge run in many countries.', who: 'Entered through schools. The site lists each country’s organiser.', fields: ['cs', 'mathematics'], checked: CHECKED },
    { id: 'ioi', kind: 'competition', title: 'International Olympiad in Informatics', url: 'https://ioinformatics.org/', what: 'A programming olympiad. Countries choose their own teams.', who: 'You start with your own country’s contest.', fields: ['cs'], checked: CHECKED },
    { id: 'imo', kind: 'competition', title: 'International Mathematical Olympiad', url: 'https://www.imo-official.org/', what: 'A maths olympiad. Its past problems are published.', who: 'You start with your own country’s contest.', fields: ['mathematics'], checked: CHECKED },
    { id: 'bpho', kind: 'competition', title: 'British Physics Olympiad', url: 'https://www.bpho.org.uk/', what: 'Physics competitions, with past papers to try.', who: 'Check on its site whether your school can enter.', fields: ['engineering', 'sciences'], checked: CHECKED },
    { id: 'crest', kind: 'research', title: 'CREST Awards', url: 'https://www.crestawards.org/', what: 'A scheme that recognises science and technology projects you design.', who: 'Ages 3 to 19. Check how it works outside the UK, and what it costs.', fields: ['engineering', 'sciences', 'cs', 'medicine', 'psychology'], checked: CHECKED },
    { id: 'zooniverse', kind: 'research', title: 'Zooniverse', url: 'https://www.zooniverse.org/projects', what: 'Research projects that need volunteers to look at real data.', free: true, fields: ['sciences', 'medicine', 'psychology', 'engineering'], checked: CHECKED },
    { id: 'owid', kind: 'research', title: 'Our World in Data', url: 'https://ourworldindata.org/', what: 'Open data and articles on health, economies and the environment.', free: true, fields: ['economics', 'medicine', 'sciences', 'business', 'psychology'], checked: CHECKED },
    { id: 'core-econ', kind: 'learn', title: 'CORE Econ', url: 'https://books.core-econ.org/', what: 'University economics textbooks to read online.', free: true, fields: ['economics', 'business'], checked: CHECKED },
    { id: 'find-case-law', kind: 'research', title: 'Find Case Law', url: 'https://caselaw.nationalarchives.gov.uk/', what: 'Judgments from courts in England and Wales, in full.', free: true, fields: ['law'], checked: CHECKED },
    { id: 'uk-supreme-court', kind: 'learn', title: 'UK Supreme Court', url: 'https://supremecourt.uk/', what: 'Cases and judgments from the UK’s highest court.', free: true, fields: ['law'], checked: CHECKED },
    { id: 'health-careers', kind: 'learn', title: 'Health Careers', url: 'https://www.healthcareers.nhs.uk/', what: 'What people in different health jobs do, from the NHS.', free: true, fields: ['medicine', 'psychology'], checked: CHECKED },
    { id: 'riba', kind: 'learn', title: 'RIBA', url: 'https://www.riba.org/', what: 'The UK’s professional body for architects.', fields: ['architecture'], checked: CHECKED },
    { id: 'va', kind: 'learn', title: 'V&A', url: 'https://www.vam.ac.uk/', what: 'A museum of art and design, with its collections online.', free: true, fields: ['architecture'], checked: CHECKED },
    { id: 'young-enterprise', kind: 'competition', title: 'Young Enterprise', url: 'https://www.young-enterprise.org.uk/', what: 'Enterprise programmes for young people in the UK.', who: 'Usually joined through a school. Check cost and country.', fields: ['business', 'economics'], checked: CHECKED },
    { id: 'mit-ocw', kind: 'talk', title: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu/', what: 'Materials from real MIT courses, with no sign-up.', free: true, fields: ['engineering', 'cs', 'mathematics', 'sciences', 'economics', 'business', 'architecture'], checked: CHECKED },
    { id: 'open-yale', kind: 'talk', title: 'Open Yale Courses', url: 'https://oyc.yale.edu/', what: 'Recorded introductory courses.', free: true, fields: ['economics', 'psychology', 'sciences', 'architecture'], checked: CHECKED },
    { id: 'oxford-podcasts', kind: 'talk', title: 'Oxford podcasts', url: 'https://podcasts.ox.ac.uk/', what: 'Public talks and lectures from the University of Oxford.', free: true, fields: ['law', 'medicine', 'economics', 'psychology', 'mathematics', 'sciences', 'business'], checked: CHECKED },
    { id: 'oxplore', kind: 'outreach', title: 'Oxplore', url: 'https://oxplore.org/', what: 'Big questions with no easy answer, from the University of Oxford.', free: true, fields: ['law', 'psychology', 'economics', 'medicine', 'sciences', 'architecture'], checked: CHECKED },
  ];
  /** For one field: free first, and one of each kind before a second of any. @param {string} field @param {number} [n] */
  function forField(field, n = 6) {
    const list = RECORDS.filter(r => r.fields.includes(field)).sort((a, b) => Number(!!b.free) - Number(!!a.free)), first = list.filter((r, i) => list.findIndex(x => x.kind === r.kind) === i);
    return [...first, ...list.filter(r => !first.includes(r))].slice(0, n);
  }
  return { KINDS, CHECKS, RECORDS, forField };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AltioraOpportunities;
