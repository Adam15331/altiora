// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — official dates for 2027 entry.
 *
 * Every date Altiora shows without the student adding it is here, and each
 * one was read on an official page: its URL, a verbatim quote that states
 * the date and its year, and the day it was read (lastVerified).
 * `npm run validate` fails without any of these, or when the quote does not
 * contain the date.
 *
 * Adding or changing a date:
 *   1. Read it on the official page. If the page does not state the year,
 *      or only gives a month, it does not go in. Never work a date out.
 *   2. Copy the quote word for word ("…" marks a cut).
 *   3. Run npm run validate and add a line to data/requirements/CHANGELOG.md.
 * A new entry year gets its own file, once its dates are published.
 *
 * Fields:
 *   id        stable for ever: "<id>@usealtiora.com" is the calendar UID, so
 *             a corrected date updates the student's event. Never reuse one.
 *   kind      'application' | 'test-registration' | 'test' | 'interview'
 *   round     one admissions round only (Early Decision), so not the course's
 *             whole deadline
 *   date      YYYY-MM-DD; endDate for a range (inclusive); time as published
 *   applies   which courses: every condition given must hold
 *             courseIds / exceptCourseIds, country, test (the course's checked
 *             admissions-tests record names it), universities / exceptUniversities
 *   requirement  optional: the requirement category the date was taken from.
 *             validate checks it against that verified row for every course.
 *
 * Read, but left out because the page does not state the year: Purdue
 * (first-year engineering, "Nov. 1"), MIT test dates, Leeds University
 * Business School (international, "30 June").
 *
 * Browser: classic script, exposes `AltioraOfficialDates`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

/* exported AltioraOfficialDates */
const AltioraOfficialDates = (() => {
  const OXBRIDGE = ['University of Oxford', 'University of Cambridge'];

  // Oxford, Cambridge, and medicine elsewhere: UCAS's 15 October date.
  const UCAS_OCTOBER = [
    'uk-medicine-oxford', 'uk-cs-oxford', 'uk-maths-oxford', 'uk-physics-oxford', 'uk-ppe-oxford',
    'uk-engineering-oxford', 'uk-law-oxford', 'uk-biochemistry-oxford', 'uk-economics-oxford', 'uk-history-oxford',
    'uk-medicine-cambridge', 'uk-cs-cambridge', 'uk-maths-cambridge', 'uk-naturalsciences-cambridge', 'uk-engineering-cambridge',
    'uk-economics-cambridge', 'uk-law-cambridge', 'uk-medicine-imperial', 'uk-medicine-ucl', 'uk-medicine-edinburgh',
    'uk-medicine-kcl', 'uk-medicine-manchester', 'uk-medicine-bristol', 'uk-medicine-glasgow', 'uk-medicine-standrews',
    'uk-medicine-leeds', 'uk-medicine-nottingham', 'uk-medicine-birmingham',
  ];

  const UCAS = { url: 'https://www.ucas.com/applying/applying-to-university/dates-and-deadlines-for-uni-applications', label: 'UCAS: Dates and deadlines for uni applications' };
  const UCAT = { url: 'https://www.ucat.ac.uk/about-ucat/ucat-test-dates/', label: 'UCAT: 2026 test dates' };
  const UAT_DATES = { url: 'https://esat-tmua.ac.uk/deadlines/', label: 'UAT-UK: Key dates and deadlines for 2027 entry' };
  const UAT_HOME = { url: 'https://esat-tmua.ac.uk/', label: 'UAT-UK: test sittings' };
  const LNAT = { url: 'https://lnat.ac.uk/registration/dates-and-deadlines/', label: 'LNAT: Dates and deadlines' };
  const STEP = { url: 'https://www.ocr.org.uk/students/step-mathematics/key-dates-and-fees/', label: 'OCR: STEP key dates 2027' };
  const HPAT = { url: 'https://hpat-ireland.acer.org/registration', label: 'HPAT-Ireland: registration and test dates 2027' };
  const CUHK_ARCH = { url: 'https://www.arch.cuhk.edu.hk/programmes/admissions/ug-architecture-studies/', label: 'CUHK Architecture: BSSc admission' };
  const READ = '2026-12-22';
  const verified = { status: 'verified', lastVerified: READ };

  const UAT_BOOKING_QUOTE = 'The deadline to book for the October Test Sitting is Monday 28th September 2026 at 6pm (UK time) and for the January Test Sitting it is Monday 21st December 2026 at 6pm (UK time).';
  const UAT_NAMES = /** @type {const} */ ([['ESAT', 'esat'], ['TMUA', 'tmua'], ['TARA', 'tara']]);

  const records = [
    { id: 'uk-deadline-october-2026', kind: 'application', title: 'UCAS application deadline', date: '2026-10-15', time: '18:00 UK time',
      applies: { courseIds: UCAS_OCTOBER }, source: UCAS, ...verified,
      sourceSnippet: '2026 … 15 Oct … (18:00 UK time) Equal consideration date for applications to the universities of Oxford and Cambridge, and for most courses in medicine, dentistry, and veterinary medicine/science',
      note: 'UCAS says this covers Oxford, Cambridge and most medicine courses. Confirm it for your course.' },
    { id: 'uk-deadline-january-2027', kind: 'application', title: 'UCAS application deadline', date: '2027-01-13', time: '18:00 UK time',
      applies: { country: 'UK', exceptCourseIds: UCAS_OCTOBER }, source: UCAS, ...verified,
      sourceSnippet: '2027 … 13 Jan … (18:00 UK time) Equal consideration date for applications for most undergraduate courses',
      note: 'UCAS says this covers most undergraduate courses. Confirm it for your course.' },

    { id: 'ucat-reg-close-2026', kind: 'test-registration', title: 'UCAT booking closes', date: '2026-09-16', time: '15:00 UK time',
      applies: { test: 'UCAT' }, source: UCAT, ...verified,
      sourceSnippet: 'The booking deadline was 16 September 2026 (15:00 UK Time). We do not make any exceptions to this deadline.' },
    { id: 'ucat-last-day-2026', kind: 'test', title: 'Last UCAT test day', date: '2026-09-24',
      applies: { test: 'UCAT' }, source: UCAT, ...verified, sourceSnippet: '24 September 2026 … Last test day' },

    // ESAT, TMUA and TARA share one booking service; Oxford and Cambridge applicants sit in October.
    ...UAT_NAMES.flatMap(([test, key]) => [
      { id: `${key}-october-booking-close-2026`, kind: 'test-registration', title: `${test} booking closes (October sitting)`, date: '2026-09-28', time: '18:00 UK time',
        applies: { test }, source: UAT_DATES, ...verified, sourceSnippet: UAT_BOOKING_QUOTE },
      { id: `${key}-october-sitting-2026`, kind: 'test', title: `${test} October test sitting`, date: '2026-10-12', endDate: '2026-10-16',
        applies: { test }, source: UAT_HOME, ...verified, sourceSnippet: 'Test Sitting 1 … Monday 12th October 2026 – Friday 16th October 2026',
        note: 'Test days differ in China, Hong Kong and Macau.' },
      { id: `${key}-january-booking-close-2026`, kind: 'test-registration', title: `${test} booking closes (January sitting)`, date: '2026-12-21', time: '18:00 UK time',
        applies: { test, exceptUniversities: OXBRIDGE }, source: UAT_DATES, ...verified, sourceSnippet: UAT_BOOKING_QUOTE },
      { id: `${key}-january-sitting-2027`, kind: 'test', title: `${test} January test sitting`, date: '2027-01-04', endDate: '2027-01-08',
        applies: { test, exceptUniversities: OXBRIDGE }, source: UAT_HOME, ...verified, sourceSnippet: 'Test Sitting 2 … Monday 4th January 2027 – Friday 8th January 2027',
        note: 'Only if you booked the January sitting. Test days differ in China, Hong Kong and Macau.' },
    ]),

    { id: 'lnat-oxbridge-booking-2026', kind: 'test-registration', title: 'LNAT: last day to register and book', date: '2026-09-15',
      applies: { test: 'LNAT', universities: OXBRIDGE }, source: LNAT, ...verified,
      sourceSnippet: '1 August -15 September 2026: Register and book your LNAT test slot (in order to sit the test before or on, 15 October 2026).' },
    { id: 'lnat-oxbridge-sit-2026', kind: 'test', title: 'LNAT: last day to sit the test', date: '2026-10-15',
      applies: { test: 'LNAT', universities: OXBRIDGE }, source: LNAT, ...verified,
      sourceSnippet: '15 October 2026: Sit the LNAT before, or at the latest on, 15 October 2026.' },
    { id: 'lnat-london-sit-2026', kind: 'test', title: 'LNAT: last day to sit the test', date: '2026-12-31',
      applies: { courseIds: ['uk-law-kcl', 'uk-law-lse', 'uk-law-ucl'], test: 'LNAT' }, source: LNAT, ...verified,
      sourceSnippet: '2027 Deadlines for King’s College London (KCL) – London School of Economics (LSE) – and University College London (UCL) applicants … 31 December 2026: Sit the LNAT before or on 31 December 2026.' },
    { id: 'lnat-bristol-durham-booking-2027', kind: 'test-registration', title: 'LNAT: register and book before this date', date: '2027-01-13',
      applies: { courseIds: ['uk-law-bristol', 'uk-law-durham'], test: 'LNAT' }, source: LNAT, ...verified,
      sourceSnippet: '2026/27: Deadlines for the University of Bristol and the University of Durham … 13 January 2027: Register and book your LNAT test slot before this date' },
    { id: 'lnat-bristol-durham-sit-2027', kind: 'test', title: 'LNAT: last day to sit the test', date: '2027-01-13',
      applies: { courseIds: ['uk-law-bristol', 'uk-law-durham'], test: 'LNAT' }, source: LNAT, ...verified,
      sourceSnippet: '2026/27: Deadlines for the University of Bristol and the University of Durham … 13 January 2027: Sit the LNAT before or on 13. January 2027.' },
    { id: 'lnat-other-booking-2027', kind: 'test-registration', title: 'LNAT: register and book before this date', date: '2027-01-20',
      applies: { courseIds: ['uk-law-glasgow'], test: 'LNAT' }, source: LNAT, ...verified,
      sourceSnippet: '2026/27: Deadlines for all other LNAT universities except the University of Bristol and the University of Durham … 20 January 2027: Register and book your LNAT test slot before this date' },
    { id: 'lnat-other-sit-2027', kind: 'test', title: 'LNAT: last day to sit the test', date: '2027-01-25',
      applies: { courseIds: ['uk-law-glasgow'], test: 'LNAT' }, source: LNAT, ...verified,
      sourceSnippet: '2026/27: Deadlines for all other LNAT universities except the University of Bristol and the University of Durham … 25 January 2027: Sit the LNAT before or on 25 January 2027.' },

    { id: 'step-reg-close-2027', kind: 'test-registration', title: 'STEP registration closes', date: '2027-05-04',
      applies: { test: 'STEP' }, source: STEP, ...verified, sourceSnippet: '4 May 2027 … STEP registration closes',
      note: 'Only if a university asks you for STEP. This is the last date for test centres to register you. Your centre may set an earlier one.' },
    { id: 'step-2-2027', kind: 'test', title: 'STEP paper 2', date: '2027-06-14',
      applies: { test: 'STEP' }, source: STEP, ...verified, sourceSnippet: '14 June 2027 … STEP paper 2 test date', note: 'Only if a university asks you for STEP.' },
    { id: 'step-3-2027', kind: 'test', title: 'STEP paper 3', date: '2027-06-21',
      applies: { test: 'STEP' }, source: STEP, ...verified, sourceSnippet: '21 June 2027 … STEP paper 3 test date', note: 'Only if a university asks you for STEP.' },

    // Tests only one course asks for, so Altiora has no plan for them: the date and who it is for.
    { id: 'hpat-registration-close-2027', kind: 'test-registration', title: 'HPAT-Ireland registration closes, for EU applicants through the CAO', date: '2027-01-15', time: '17:15 UK time',
      applies: { courseIds: ['ie-medicine-trinity'] }, source: HPAT, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'Your online registration and payment must be completed by: 5:15pm GMT 15 January 2027.',
      note: 'Only if you’re an EU applicant applying through the CAO. Late registration costs extra and closes on 25 January 2027. The test runs from 12 to 21 February 2027.' },
    { id: 'cuhk-architecture-application-2027', kind: 'application', title: 'CUHK Architecture, outside JUPAS: applications close at 11:59pm, Hong Kong time', date: '2027-01-07', round: 'Outside JUPAS',
      applies: { courseIds: ['hk-architecture-cuhk'] }, source: CUHK_ARCH, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'Application for admission to BSSc (AS) programme should be submitted via the Office of Admissions and Financial Aid Online Application System no later than 7 January 2027 ( Regular Round ).', note: 'If you apply outside JUPAS, in the regular round. CUHK’s dates page says 11:59pm, Hong Kong time.' },
    { id: 'cuhk-architecture-question-2027', kind: 'test-registration', title: 'CUHK Architecture, outside JUPAS: last day to get your drawing test question', date: '2027-01-03',
      applies: { courseIds: ['hk-architecture-cuhk'] }, source: CUHK_ARCH, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'Applicants are required to generate the questions no later than 8 November 2026 (Advance Offer Round)/ 3 January 2027 (Regular Round)', note: 'If you apply outside JUPAS, in the regular round. Your drawings are due within a week of getting the question. CUHK gives no time of day, so don’t leave it to the last evening.' },
    { id: 'cuhk-architecture-portfolio-2027', kind: 'test', title: 'CUHK Architecture, outside JUPAS: drawing test due. Send your portfolio by 7 January', date: '2027-01-10',
      applies: { courseIds: ['hk-architecture-cuhk'] }, source: CUHK_ARCH, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'Applicants are required to submit a design portfolio to our Application Materials Collection Platform by 15 November 2026 (Advance Offer Round)/ 10 January 2027 (Regular Round)', note: 'If you apply outside JUPAS, in the regular round. CUHK’s portfolio guidelines say by the application deadline instead, 7 January, so send your portfolio by then.' },
    { id: 'cuhk-architecture-jupas-question-2027', kind: 'test-registration', title: 'CUHK Architecture, JUPAS band A: last day to get your drawing test question', date: '2027-05-02',
      applies: { courseIds: ['hk-architecture-cuhk'] }, source: CUHK_ARCH, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'Applicants are required to generate the questions no later than 2 May 2027', note: 'If you apply through JUPAS with this course as a band A choice.' },
    { id: 'cuhk-architecture-jupas-portfolio-2027', kind: 'test', title: 'CUHK Architecture, JUPAS: portfolio and drawing test due', date: '2027-05-09',
      applies: { courseIds: ['hk-architecture-cuhk'] }, source: CUHK_ARCH, status: 'verified', lastVerified: '2026-12-25',
      sourceSnippet: 'JUPAS applicants are required to submit a design portfolio to our Application Materials Collection Platform by 9 May 2027', note: 'If you apply through JUPAS. The drawing test is for band A choices. CUHK’s portfolio guidelines say by the application deadline instead, so send your portfolio as early as you can, and ask the School if you’re unsure.' },

    // Dates already held, with their year, in verified requirement rows.
    { id: 'northwestern-ed-2026', kind: 'application', title: 'Early Decision deadline', date: '2026-11-01', round: 'Early Decision',
      applies: { courseIds: ['us-cs-northwestern', 'us-economics-northwestern', 'us-engineering-northwestern'] }, requirement: 'satAct',
      source: { url: 'https://admissions.northwestern.edu/faqs/standardized-testing-policy/index.html', label: 'Northwestern: Standardized testing policy' },
      status: 'verified', lastVerified: '2026-10-19',
      sourceSnippet: 'For Early Decision (ED) applicants, you may submit scores from October or November test dates after our November 1, 2026 ED deadline.',
      note: 'Early Decision only. Check the official page for the other application rounds.' },
    { id: 'cambridge-interviews-2026', kind: 'interview', title: 'Cambridge main interview period', date: '2026-12-07', endDate: '2026-12-18',
      applies: { courseIds: ['uk-medicine-cambridge', 'uk-cs-cambridge', 'uk-maths-cambridge', 'uk-naturalsciences-cambridge', 'uk-engineering-cambridge', 'uk-economics-cambridge', 'uk-law-cambridge'] }, requirement: 'otherRequirements',
      source: { url: 'https://www.undergraduate.study.cam.ac.uk/apply/after/cambridge-interviews', label: 'Cambridge: Interviews' },
      status: 'verified', lastVerified: '2026-10-19', sourceSnippet: 'Main interview period: 7 December to 18 December 2026', note: 'Only if you are invited to interview.' },
    { id: 'nottingham-medicine-interviews-2027', kind: 'interview', title: 'Nottingham Medicine interview period', date: '2026-12-15', endDate: '2027-01-29',
      applies: { courseIds: ['uk-medicine-nottingham'] }, requirement: 'otherRequirements',
      source: { url: 'https://www.nottingham.ac.uk/studywithus/ugstudy/courses/UG/Medicine-BMBS.html', label: 'Nottingham: Medicine' },
      status: 'verified', lastVerified: '2026-10-19', sourceSnippet: 'Interviews are scheduled to take place between 15 December 2026 and 29 January 2027.', note: 'Only if you are invited to interview.' },
  ];

  return { entryYear: 2027, records };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AltioraOfficialDates;
