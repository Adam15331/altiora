// @ts-check
/* The site-information pages: privacy.html, terms.html, accessibility.html.
 *
 * EVERY factual statement in the privacy policy describes behaviour
 * confirmed in the code or by loading the pages in a browser — see the
 * audit notes beside each section. If the site's behaviour changes (a new
 * storage key, a new third-party request, a form), change this text in the
 * same commit. tests/info-pages.test.mjs checks the facts it can check.
 *
 * Edit the text here, then run: node scripts/build-info-pages.mjs */
import { SITE, SUPPORT_EMAIL, pageShell, esc } from './site-pages.mjs';

const GENERATOR = 'scripts/build-info-pages.mjs';
const SOURCE = 'scripts/lib/info-pages.mjs';

/** Shown on every page that has no `updated` of its own; change it whenever the text of such a page changes. */
export const LAST_UPDATED = { iso: '2026-11-17', text: '17 November 2026' };

export const OPERATOR = 'Adam Arab';
export const LOCATION = 'Dubai, UAE';

const mail = `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`;
const ACCENTS = ['fo-accent-yellow', 'fo-accent-coral', 'fo-accent-sage', 'fo-accent-lavender'];

/** @param {string[]} items */
const list = items => `<ul class="cp-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
/** @param {string} text */
const p = text => `<p class="fo-prose">${text}</p>`;

/**
 * @typedef {{head: string, body: string, id?: string}} Section
 * @typedef {{file: string, title: string, eyebrow: string, h1: string, intro: string, description: string, sections: Section[], updated?: {iso: string, text: string}}} InfoPage
 */

/** @type {InfoPage} */
const privacy = {
  file: 'privacy.html',
  // Its own date, so a change here does not move the date on terms.html (which uses LAST_UPDATED).
  updated: { iso: '2026-12-22', text: '22 December 2026' },
  title: 'Privacy policy · Altiora',
  eyebrow: 'Privacy',
  h1: 'Privacy policy',
  intro: 'Altiora is a free website that helps students compare university course entry requirements with their own subjects and grades. This page explains, in plain English, what happens to your information when you use it.',
  description: 'How Altiora handles your information: no accounts, no cookies, and what you enter stays in your own browser.',
  sections: [
    { head: 'Who runs Altiora',
      body: p(`Altiora is run by ${OPERATOR}, in ${LOCATION}. If you have a question about this policy or your information, email ${mail}.`) },
    { head: 'The short version',
      // Audit: zero cookies on every page type; app state only in localStorage;
      // third-party hosts are static.cloudflareinsights.com and
      // cloudflareinsights.com only (fonts are served from /fonts).
      body: list([
        'There are no accounts. You never give us a name, email address or password to use Altiora.',
        'Altiora does not use cookies.',
        'What you enter (your subjects, grades, test plans, shortlist, deadlines and notes) is saved only in your own browser. It is not sent to us, and we can’t see it.',
        'We count visits with Cloudflare Web Analytics, which doesn’t use cookies and doesn’t receive anything you enter.',
      ]) },
    { head: 'What Altiora saves, and where',
      // Audit: state.js — one localStorage key, altiora_state_v1, with the fields
      // listed; a probe key written and removed at once; no fetch/XHR/beacon in
      // the site's own code. index.html, fields/, courses/, universities/ write
      // no storage.
      body: p('When you use the Check my subjects page, Altiora saves your progress in your browser’s <strong>local storage</strong>: a small storage area on your own device that belongs to this website. It keeps one entry, called <code>altiora_state_v1</code>, which holds:') +
        list([
          'your qualification system, year group and the stage you’re at;',
          'your subjects, with your current and predicted grades;',
          'your test plans (which test, how far you’ve got, and a target date) and your notes;',
          'your interests and the fields you’ve kept;',
          'the courses on your shortlist, in your order, with any label you give them;',
          'deadlines you add yourself;',
          'your 30/90-day plan: each step’s text, dates, whether you ticked it, and the priority, requirements and courses it is for (or who suggested it);',
          'your story bank entries and application checklist ticks;',
          'your personal statement drafts;',
          'the date and time of your first and most recent visit.',
        ]) +
        // Audit: state.js _init() — a first load stamps meta.firstVisit / lastVisit and saves, before any input.
        p('The entry is created the first time you open the Check my subjects page, with only those visit times, before you enter anything.') +
        p('A backup file holds the same things, except the visit times.') +
        p('This stays in the browser on the device you used. It is not sent to us or to anyone else. If you use a different device or browser, your information won’t be there unless you move it with a backup file (see below).') +
        p('To check that saving works, Altiora writes a test value and deletes it straight away. If your browser blocks storage, Altiora still works but saves nothing.') +
        // Audit: strengths-param.js sets sessionStorage openStrengthsMode for ?mode=strengths; main.js init()
        // reads it and removes it at once.
        p('If you open the Check my subjects page from the “Start from your strengths and interests” link, one temporary marker is set in <strong>session storage</strong> when the link is opened, to tell the page to open that view, and it is removed as the page starts. Session storage lasts only for that browser tab.') +
        p('The home page, the field guides and the course and university pages save nothing.') },
    { head: 'What Altiora never sends', id: 'never-sent',
      // Audit: no fetch/XHR/sendBeacon/WebSocket/form submission in the site's own code
      // (tests/info-pages.test.mjs checks SITE_CODE); logEvent is console-only; the
      // Cloudflare beacon is a separate script that reads no storage.
      body: p('Nothing you enter in Altiora leaves your device unless you move it yourself. Altiora does not send any of these to us, to Cloudflare or to anyone else:') +
        list([
          'your subjects, current grades and predicted grades;',
          'your test plans, notes, deadlines, plan steps and checklist ticks;',
          'your shortlist and targets, and the labels you give them;',
          'your story bank and your personal statement drafts.',
        ]) +
        p('There are no accounts, no forms that send data, and no advertising or tracking of what you enter. The visit counter described below only learns which page was loaded, never what is on it.') },
    { head: 'Backups and downloads', id: 'export',
      // Audit: main.js exportBackupFile (Blob download), FileReader import,
      // shortlist CSV and calendar .ics (Blob downloads). No upload anywhere.
      body: p('Every file Altiora makes for you to keep is created on your own device and is never uploaded:') +
        list([
          '<strong>Save my plan to a file</strong> saves your whole plan (everything listed above except your visit times) as a file on your device. <strong>Restore my plan from a file</strong> reads a file you choose, in your browser.',
          '<strong>Download your shortlist</strong> creates a spreadsheet (CSV) file on your device.',
          '<strong>Download calendar file</strong> creates a calendar (.ics) file on your device for you to open in your own calendar. It holds the official dates for your saved courses, the names of those courses, and the deadlines you added.',
          '<strong>Google Calendar links</strong> are the one exception. If you open one, that event’s title, date and details (including the course names, and your own wording if it is a deadline you added) go to Google. Nothing is sent unless you open the link.',
        ]) +
        p('Once a file is on your device, it is yours: anyone you give it to can read it, so keep it as private as you would your notes.') },
    { head: 'Sharing a copy, and suggestions', id: 'sharing',
      // Audit: main.js renderSharePanel / applyProposal, shared-context.js (buildContext), proposals.js. The copy is a
      // Blob download or a clipboard write; the suggestions file is read with File.text(). No request is made.
      body: p('On Your profile you can make a copy of parts of your plan to give to someone, such as a counselor or an AI assistant. Altiora sends it to nobody:') +
        list([
          'You tick what to include. Nothing is ticked for you, and personal parts are marked.',
          'You see the full text before you download or copy it. It holds nothing else.',
          'Your story bank, statement drafts, interests, checklist ticks and visit times can’t be included.',
          'You decide who gets it. Whoever you give it to can read and keep it, and Altiora can’t take it back. If you put it into an AI assistant or another website, that company’s privacy policy applies.',
        ]) +
        p('If someone sends you suggestions back, the file is read in your browser and is not uploaded. Nothing changes until you accept a change. If you accept a new plan step, the name given in the file is saved with it.') },
    { head: 'How to delete your information',
      // Audit: data is only in localStorage; the profile menu's "Erase my plan from this device"
      // removes every key the site owns (AltioraState.erasePlan).
      body: p('Because everything is stored in your browser, you delete it there. In your browser’s settings, clear the site data for <strong>usealtiora.com</strong> (browsers call this “site data”, “website data” or “cookies and site data”). This removes everything Altiora saved. You can also erase your plan on the website itself: open the profile menu and choose “Erase my plan from this device”, or on Your profile choose “Delete my profile and plan from this device”. If you made a backup file, delete that file too.') },
    { head: 'Cookies and storage',
      // Audit: every page type loaded in a fresh browser; context cookies and
      // document.cookie empty; no cookie header sent to any third party.
      body: p('<strong>Altiora does not use any cookies</strong>, and neither does the service it loads (Cloudflare Web Analytics). We loaded every type of page in a fresh browser and no cookies were created. That is why there is no cookie banner.') +
        p('The only browser storage the site uses is the local storage and session storage described above. Only the Check my subjects page uses it, only to make that page work, and it is never sent anywhere.') },
    { head: 'Visit counting: Cloudflare Web Analytics',
      // Audit: beacon payload keys — location (query string removed), referrer
      // (when present), browser engine/version, load timings, memory, a random
      // page-load ID, site token; request headers carry user-agent and referer,
      // no cookie. No storage read.
      body: p('To see how many people visit and which pages are used, Altiora uses Cloudflare Web Analytics. It does not use cookies or browser storage. When a page loads, a small script from Cloudflare sends Cloudflare:') +
        list([
          'the address of the page you’re on, without anything after a “?” in the address;',
          'the address of the page that linked you there, if there was one;',
          'your browser type and version;',
          'technical measurements of how quickly the page loaded;',
          'like any request over the internet, your IP address.',
        ]) +
        p('It does not receive your subjects, grades, shortlist or anything else you enter. Cloudflare handles this information under its own privacy policy.') },
    { head: 'Hosting: GitHub Pages',
      // Audit: CNAME + README — the site is static files served by GitHub Pages.
      // What GitHub logs is not known from the code, so it is stated generally.
      body: p('The website is hosted on GitHub Pages, run by GitHub. Like any web host, GitHub’s servers receive your IP address and the details of each request your browser makes when a page loads, such as which file was requested and your browser type, and GitHub may keep records of these requests. GitHub handles this information under its own privacy statement.') },
    { head: 'Emailing us',
      // Audit: no contact form; support is a mailto: link only. The sentence on
      // how emails are used is the operator's commitment, not code behaviour.
      body: p(`There is no contact form. If you email ${mail}, your message reaches us as an ordinary email, with your email address and whatever you write. We use it only to reply to you and to deal with what you’ve told us. Please don’t include personal information we don’t need.`) },
    { head: 'Who Altiora is for',
      // Audit: no accounts, no sign-up, no form sends data off the device (the
      // story bank form saves to localStorage).
      body: p('Altiora is intended for students aged 14 and over. It does not collect personal information through forms: there are no accounts, no sign-up and no contact form, and anything you write is saved only in your browser.') },
    { head: 'Links to other websites',
      body: p('The Check my subjects page and the course pages link to universities’ own websites. When you follow one of those links you leave Altiora, and that website’s own privacy policy applies.') },
    { head: 'Changes to this policy',
      body: p('If the way the site handles information changes, we will update this page and the date at the top.') },
  ],
};

/** @type {InfoPage} */
const terms = {
  file: 'terms.html',
  title: 'Terms of use · Altiora',
  eyebrow: 'Terms',
  h1: 'Terms of use',
  intro: 'Altiora is free to use, with no account. By using it you agree to these terms. They are short, so please read them.',
  description: 'Altiora’s terms of use: free information only, not admissions advice, and always confirm requirements with the university.',
  sections: [
    { head: 'Free information, not advice',
      body: p('Altiora gives general information about university courses and their entry requirements, free of charge. It is not professional, careers or admissions advice, and it does not replace advice from your school, the university or a qualified adviser.') },
    { head: 'Always check with the university',
      body: p('Entry requirements change every year, and universities can change them at any time. Before you choose subjects or apply, always confirm the requirements on the university’s official course page.') },
    { head: 'How requirements are labelled',
      body: p('Each requirement in Altiora is labelled <strong>verified</strong>, <strong>partly verified</strong> or <strong>not verified</strong>, with the date it was checked and a link to the official source where there is one. Some requirements are only partly verified or have not yet been checked; they are marked that way so you know to check them yourself.') },
    { head: 'No guarantees',
      body: p('We work to keep the information accurate, but we cannot guarantee that it is complete, correct or up to date. A result in Altiora, such as a “strong match”, is not a prediction or a promise of an offer or of admission. Only universities make admissions decisions.') },
    { head: 'Your information',
      body: p('What you enter is saved only in your own browser. The <a href="privacy.html">privacy policy</a> explains what the site does with information.') },
    { head: 'Who runs Altiora',
      body: p(`Altiora is run by ${OPERATOR}, in ${LOCATION}. Contact: ${mail}.`) },
    { head: 'Changes to these terms',
      body: p('We may update these terms. The date at the top shows when they last changed.') },
  ],
};

/** @type {InfoPage} */
const accessibility = {
  file: 'accessibility.html',
  title: 'Accessibility · Altiora',
  eyebrow: 'Accessibility',
  h1: 'Accessibility',
  intro: 'Altiora should work for everyone, including people who use a keyboard, a screen reader, zoom or a small screen. This page says what has been done, what is still limited, and how to tell us about a problem.',
  description: 'What Altiora does for accessibility, its known limitations, and how to report a problem.',
  updated: { iso: '2026-11-18', text: '18 November 2026' },
  sections: [
    { head: 'What we have done',
      // Each line: scripts/verify-pass/matching/axe.mjs (its VIEWS list, widths,
      // panels, WCAG 2.0 A/AA tags, 12px minimum text, 375px overflow) and the
      // keyboard pass recorded in the commit that added this page. Emoji icons
      // are aria-hidden; programmatic scrolling goes through scrollMotion().
      body: list([
        '<strong>Automated checks.</strong> We test the home page, the main views of the Check my subjects page (from the first questions to Applying, including its pop-up panels and dialogs), the course list, a course page, a university page, every field guide and these information pages with axe-core against the WCAG 2.0 Level A and AA rules, at desktop and phone widths, with every expandable panel both open and closed. The most recent check found no violations.',
        '<strong>Contrast.</strong> Text colours are checked for contrast against WCAG AA as part of those automated checks.',
        '<strong>Text size.</strong> No text on the checked pages is smaller than 12px.',
        '<strong>Small screens.</strong> The checked pages fit a 375px-wide screen without sideways scrolling.',
        '<strong>Keyboard.</strong> Every link, button and form control can be reached and used with the keyboard, and shows a clear outline when it has focus. We have tested the About panel, the subject picker, the grade selectors and the Entry requirements panels by keyboard.',
        '<strong>Screen readers.</strong> Decorative icons are hidden from screen readers. Course statuses are always written out in words, never shown by colour or icon alone.',
        '<strong>Motion.</strong> If your device is set to reduce motion, animations are switched off.',
      ]) },
    { head: 'Known limitations',
      body: list([
        'Automated tools cannot find every problem, and we have not yet tested the site with a full range of screen readers and browsers.',
        'Requirement text is taken from universities’ own pages, so it can include their abbreviations and wording.',
        'The university websites we link to are outside our control and may not meet the same standard.',
      ]) },
    { head: 'Report a problem',
      body: p(`If something on Altiora is hard to use or doesn’t work with your device or assistive technology, email ${mail}. Tell us which page you were on and what happened, and we will look into it.`) },
  ],
};

/** @type {InfoPage} */
const howItWorks = {
  file: 'how-altiora-works.html',
  title: 'How Altiora works · Altiora',
  eyebrow: 'How it works',
  h1: 'How Altiora works',
  updated: { iso: '2026-12-22', text: '22 December 2026' },
  intro: 'Where Altiora’s entry requirements come from, what the labels next to them mean, and how its own suggestions differ from a university’s requirements.',
  description: 'Where Altiora’s requirements come from, what verified, partly verified and not verified mean, and how its suggestions differ from requirements.',
  sections: [
    { head: 'Where the requirements come from', id: 'sources',
      // Audit: requirement-records.js (one record per course × category of the
      // current cycle); npm run validate: checked records need a source URL and
      // date; source hosts must be in data/requirements/source-hosts.json;
      // config.snippetsRequiredFrom = 2026-10-19.
      body: p('Every entry requirement Altiora shows is one record: one course, one kind of requirement (for example A-Level grades, an admissions test or English language) and one admissions year. A record that has been checked holds the address of the page it was checked on and the date it was read. Records checked since 19 October 2026 also hold a short quote from that page.') +
        p('Altiora counts a page as an official source only if it belongs to the university itself (including its faculties and admissions office) or to an official admissions system or test provider. If a requirement has not been checked against an official source, Altiora shows <strong>Insufficient verified data</strong> instead of a value, and points you to the university’s page.') },
    { head: 'What the labels mean', id: 'labels',
      body: list([
        '<strong>Verified:</strong> Altiora checked this against the university’s own page on the date shown, and every part of it matched.',
        '<strong>Partly verified:</strong> it was checked against the university’s own page, but part of it could not be confirmed there. A note says which part.',
        '<strong>Not verified:</strong> it has not been checked against an official source yet, so no requirement is shown.',
        '<strong>Not applicable:</strong> the university’s page was checked and this qualification is not a way into the course.',
      ]) +
        p('Altiora never shows “Verified” without a link to the source and the date it was checked. Requirements change every year, so always confirm them on the university’s own page before you apply.') },
    { head: 'How your subjects are compared', id: 'matching',
      // Audit: main.js classify() (essential / preferred tags, the field-relevance
      // guard for courses with no required subjects) and the grade comparison.
      body: p('The Check my subjects page compares the subjects you take with the subjects each course requires or prefers, and your predicted grades with the grades the course asks for. Labels such as “Strong match” describe that comparison only.') +
        p('For courses that name no required subjects, Altiora also looks for subjects it considers core to the field (for example Mathematics for Engineering). If you have none or only some of them, it holds the course back from “Strong match”. That is Altiora’s own check, not the university’s rule, and the card says so.') +
        p('Altiora never tells you how likely you are to get an offer. Only universities make admissions decisions.') },
    { head: 'How your targets are compared', id: 'comparison',
      // Audit: target-comparison.js (compareTarget) and grade-scales.js (RULES).
      body: p('On your Shortlist, each target course shows your profile against that course’s <strong>verified</strong> requirements, one requirement at a time. Each line links to the requirement it refers to and to its source, and says one of four things:') +
        list([
          '<strong>Met:</strong> your profile meets this requirement.',
          '<strong>Not met:</strong> your profile does not meet it, for example a required subject you have not chosen.',
          '<strong>At risk:</strong> your predicted grades meet it but the current grades you entered do not, or you plan to sit a required admissions test that you have not taken yet.',
          '<strong>Insufficient data:</strong> your profile does not hold what is needed to compare, for example no predicted grades, no plan for a test, or IB Higher Level grades.',
        ]) +
        p('A-Level grades are compared grade by grade, best against best. IB predictions are compared as a points total. A requirement that is not yet verified, or that is stated only in words, is listed without a comparison so you can read it on the source. The comparison is a fact about grades and subjects, never a prediction of an offer.') },
    { head: 'Where deadlines come from', id: 'deadlines',
      // Audit: data/deadlines/2027.js, deadlines.js (buildDeadlines), scripts/lib/validate-deadlines.mjs.
      body: p('Upcoming deadlines, on Home and This month, mixes two kinds of date and always says which is which:') +
        list([
          '<strong>Official date:</strong> Altiora read it on the official page of a university, UCAS or a test provider. It shows “Verified”, a link to that page and the date it was checked. Altiora adds an official date only when the page states the day, month and year.',
          '<strong>Added by you:</strong> a date you typed in Your profile. It has a dashed border and says “Not verified”, because Altiora does not check it.',
        ]) +
        p('Official dates show only for courses you have saved and only for your own entry year. If Altiora has no verified date for a course, it says so and links to the official page. It never fills the gap with a typical date. The windows in the Applying checklist are typical times of year, so they are never put in your calendar.') +
        p('The calendar file holds the upcoming dates of both kinds. Altiora cannot send reminders: your own calendar does that. If a date changes, download the file again and open it in the same calendar, and it updates the events you already have. Dates can change, so always confirm them on the official page.') },
    { head: 'How your priorities and plan are made', id: 'priorities',
      // Audit: priorities.js (RULES, rankPriorities, testAvailability) and plan-templates.js (TEMPLATES, generatePlan).
      body: p('Home shows at most three things to focus on. They come from two places only: gaps between your profile and the <strong>verified</strong> requirements of the courses on your Shortlist, and deadlines you added yourself. If there is not enough verified data to rank, Altiora says so and ranks nothing.') +
        p('Each one gets an order score, which is three numbers multiplied together:') +
        list([
          '<strong>Impact on your targets:</strong> your first target counts 5, your second 4, your third 3, your fourth 2 and every other target 1. That is multiplied by 2 when a requirement is not met or a test is not planned, and by 1 when it is at risk or already planned, then added up over the targets it affects. Your own deadlines count 2.',
          '<strong>Urgency, 1 to 3:</strong> from the date when there is one (3 within 30 days, 2 within 90), otherwise from how close you are to applying. Subject choices count most in the two years before your application year.',
          '<strong>Data confidence, 1 to 3:</strong> 3 when a verified requirement is set against something you entered, and 2 when you have not entered it or the date is your own. It drops by 1 when a requirement was last checked more than 180 days ago.',
        ]) +
        p('The score only puts the list in order. Your Dream, Reach and Likely labels are not used. “Why this priority?” shows the numbers for each one.') +
        p('An admissions test is ranked only in the year before you apply or your application year, and only while its typical window is open. A test sat after offers, such as STEP, is ranked only in your application year.') +
        p('The 30/90-day plan is made from fixed templates, not AI. The same priorities, year group and date always give the same steps. You can edit, tick or remove any step, and you can add a project plan, which no requirement asks for. Plan steps are suggestions, never a university’s rule.') },
    { head: 'Suggestions are not requirements', id: 'suggestions',
      body: p('Some of what Altiora shows is its own guidance: next steps, priorities and plans, subjects that may be useful, field guides, subject plans, timelines and feedback on your personal statement. Each of these is labelled <strong>Recommendation, not a requirement</strong>.') +
        p('A suggestion is general guidance. Where it mentions a requirement, the requirement comes from the checked records above. A suggestion is never a university’s rule, and you can ignore it.') },
    { head: 'Sharing a copy, and suggested changes', id: 'sharing',
      // Audit: context-schema.js (CONTEXT, PROPOSAL), shared-context.js, proposals.js, main.js applyProposal.
      body: p('From Your profile you can make a copy of parts of your plan, and review changes someone suggests. Both use open file formats that any person or tool can read and write. Altiora is not connected to any AI assistant.') +
        list([
          '<strong>The copy</strong> is read-only. It holds only the parts you tick. Requirements in it are the verified ones, each with its id, source and the date it was checked.',
          '<strong>Suggestions</strong> can change your grades, test plans, own deadlines and plan steps. They can’t change requirements, official dates or your courses.',
          'You see each change next to what you have now, and accept or reject it. Altiora doesn’t check who wrote it or whether it is right.',
          'When you apply changes, Altiora compares your targets again and works out your priorities from the new details.',
        ]) +
        p('For developers: the formats are published as JSON Schema, for <a href="schemas/altiora-context-1.0.json">the shared copy</a> and for <a href="schemas/altiora-proposal-1.0.json">suggestions</a>.') },
    { head: 'Found a mistake?',
      body: p(`If a requirement looks wrong or out of date, email ${mail} with the course and the page you checked. We check every report against the university’s own page.`) },
    { head: 'Who runs Altiora',
      body: p(`Altiora is run by ${OPERATOR}, in ${LOCATION}.`) },
  ],
};

export const INFO_PAGE_CONTENT = [privacy, terms, accessibility, howItWorks];

/**
 * @param {InfoPage} page
 * @param {{pieces: ReturnType<typeof import('./site-pages.mjs').appPieces>, pagesCssV: string}} env
 */
export function infoPageHtml(page, env) {
  const sections = page.sections.map((s, i) =>
    `      <section class="fo-section"${s.id ? ` id="${esc(s.id)}"` : ''}><h2 class="fo-section__head ${ACCENTS[i % ACCENTS.length]}">${esc(s.head)}</h2>${s.body}</section>`).join('\n');
  const body = `      <header class="fo__header">
        <span class="fo__eyebrow">${esc(page.eyebrow)}</span>
        <h1 class="fo__title">${esc(page.h1)}</h1>
        <p class="fo__desc">${esc(page.intro)}</p>
        <p class="cp-crumbs">Last updated <time datetime="${(page.updated ?? LAST_UPDATED).iso}">${(page.updated ?? LAST_UPDATED).text}</time></p>
      </header>
${sections}
      <p><a class="fo-back" href="./">← Back to Altiora</a></p>`;
  return pageShell({
    ...env, base: '', generator: GENERATOR, source: SOURCE, body,
    title: page.title, description: page.description, url: `${SITE}/${page.file}`,
  });
}
