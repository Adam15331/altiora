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
import { NEW_LOOK, infoHtml } from './public-pages.mjs';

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
 * `lead`: what the section comes to, shown first. `body` then unfolds under it, titled `more`.
 * @typedef {{head: string, body: string, id?: string, lead?: string, more?: string}} Section
 * @typedef {{file: string, title: string, eyebrow: string, h1: string, intro: string, description: string, sections: Section[], updated?: {iso: string, text: string}}} InfoPage
 */

/** @type {InfoPage} */
const privacy = {
  file: 'privacy.html',
  // Its own date, so a change here does not move the date on terms.html (which uses LAST_UPDATED).
  updated: { iso: '2026-12-24', text: '24 December 2026' },
  title: 'Privacy policy · Altiora',
  eyebrow: 'Privacy',
  h1: 'Privacy policy',
  intro: 'Altiora is a free website that helps students explore what to study, compare course entry requirements with their own subjects and grades, and plan their way to university. This page explains, in plain English, what happens to your information when you use it.',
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
        'What you enter (your subjects, grades, tests, projects, shortlist, plan, deadlines and notes) is saved only in your own browser. It is not sent to us, and we can’t see it.',
        'We count visits with Cloudflare Web Analytics, which doesn’t use cookies and doesn’t receive anything you enter.',
      ]) },
    { head: 'What Altiora saves, and where',
      // Audit: state.js — one localStorage key, altiora_state_v1, with the fields
      // listed; a probe key written and removed at once; no fetch/XHR/beacon in
      // the site's own code. index.html, fields/, courses/, universities/ write
      // no storage.
      body: p('When you use the Check my subjects page, Altiora saves your progress in your browser’s <strong>local storage</strong>: a small storage area on your own device that belongs to this website. Your information is in one entry, called <code>altiora_state_v1</code>, which holds:') +
        list([
          'your qualification system, year group, intended entry year and the stage you’re at;',
          'what brought you to Altiora, the time you have each week, any weeks off or exam weeks, and your time zone;',
          'if you came from a course, university or field page, which one it was, from your first answer until you finish the first questions;',
          'your subjects, with your current and predicted grades and when you last changed the predicted ones (if you change qualification, the ones you had before are kept too), and the marks you log: date, topic, what your teacher said, the topic and what made it hard;',
          'your test plans (which test, how far you’ve got, a target date, and a target score if you set one), your practice and official scores, and your notes;',
          'projects you’re working on: what each is for, its parts and any dates you give them, how far it is, and what you recorded along the way;',
          'your interests and the fields you’ve kept;',
          'the courses on your shortlist, in your order, with any label you give them;',
          'deadlines you add yourself;',
          'your plan: each step’s text, dates, what you wrote in it, whether you finished, paused or turned it down, and the courses and requirements it is for (or who suggested it);',
          'your check-ins: the dates, the time you had, what got in the way, and the plan as it was before your last change, so you can undo it;',
          'what came of a step where the plan needs to know (for example “required”, “waiting for someone” or “sent”), your answers to the questions on Home, and where each application stands: sent, its answer and your reply;',
          'your story bank entries and application checklist ticks;',
          'your personal statement drafts;',
          'the date and time of your first and most recent visit, and of the one before it, so Altiora can tell when you’ve been away.',
        ]) +
        // Audit: state.js _init() — a first load stamps meta.firstVisit / lastVisit and saves, before any input.
        p('The entry is created the first time you open the Check my subjects page, with only those visit times, before you enter anything.') +
        // Audit: state.js — RECOVERY_KEY is written once, only when a save older than version 6 is opened; erasePlan removes it.
        p('If you used Altiora before the weekly plan was added, your browser also keeps one copy of your plan as it was then, called <code>altiora_before_v6</code>, in case something goes wrong. Erasing your plan removes it too.') +
        p('A backup file holds the same things, except the visit times.') +
        p('This stays in the browser on the device you used. It is not sent to us or to anyone else. If you use a different device or browser, your information won’t be there unless you move it with a backup file (see below).') +
        p('To check that saving works, Altiora writes a test value and deletes it straight away. If your browser blocks storage, Altiora still works but saves nothing.') +
        // Audit: strengths-param.js sets sessionStorage openStrengthsMode for ?mode=strengths; main.js init()
        // reads it and removes it at once.
        p('If you open the Check my subjects page from the “Start from your strengths and interests” link, one temporary marker is set in <strong>session storage</strong> when the link is opened, to tell the page to open that view, and it is removed as the page starts. Session storage lasts only for that browser tab.') +
        // Audit: first-questions.js keeps the early answers in history.state; main.js init() clears it.
        p('If you answer the first questions while the page is still loading, your browser keeps those answers in that tab’s history until the page is ready, so reloading doesn’t lose them. They are then saved in the entry above and removed from the tab’s history.') +
        // Audit: resume.js reads altiora_state_v1 on the home page, writes nothing and shows nothing from it.
        p('The home page, the field guides and the course and university pages save nothing. The home page looks at whether a plan is saved on this device, so its button can say “Continue my journey”. It shows nothing from the plan.') },
    { head: 'What Altiora never sends', id: 'never-sent',
      // Audit: no fetch/XHR/sendBeacon/WebSocket/form submission in the site's own code
      // (tests/info-pages.test.mjs checks SITE_CODE); logEvent is console-only; the
      // Cloudflare beacon is a separate script that reads no storage.
      body: p('Nothing you enter in Altiora leaves your device unless you move it yourself. Altiora does not send any of these to us, to Cloudflare or to anyone else:') +
        list([
          'your subjects, grades, marks and test scores;',
          'your test plans, projects, notes, deadlines, plan steps, check-ins and checklist ticks;',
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
          '<strong>Download calendar file</strong> creates a calendar (.ics) file on your device for you to open in your own calendar. You choose what goes in it: official dates for your saved courses, with the course names, dates you added, your next check-in and your preparation steps.',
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
          'Your story bank, statement drafts, interests, logged marks and scores, projects, check-ins, available time, checklist ticks and visit times can’t be included. Nor can what you write inside a plan step, or steps you paused. “Progress and outcomes” includes what you answered and where your applications stand, and says so before you tick it.',
          'You decide who gets it. Whoever you give it to can read and keep it, and Altiora can’t take it back. If you put it into an AI assistant or another website, that company’s privacy policy applies.',
        ]) +
        p('If someone sends you suggestions back, the file is read in your browser and is not uploaded. Nothing changes until you accept a change. If you accept a new plan step, the name given in the file is saved with it.') },
    { head: 'How to delete your information',
      // Audit: data is only in localStorage; Your profile's "Delete my profile and plan from this device"
      // removes every key the site owns (AltioraState.erasePlan).
      body: p('Because everything is stored in your browser, you delete it there. In your browser’s settings, clear the site data for <strong>usealtiora.com</strong> (browsers call this “site data”, “website data” or “cookies and site data”). This removes everything Altiora saved. You can also erase your plan on the website itself: open Profile and choose “Delete my profile and plan from this device”. If you made a backup file, delete that file too.') },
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
      body: p('We work to keep the information accurate, but we cannot guarantee that it is complete, correct or up to date. A result in Altiora, such as “Subjects and grades fit”, is not a prediction or a promise of an offer or of admission. Only universities make admissions decisions.') },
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
  updated: { iso: '2026-12-23', text: '23 December 2026' },
  sections: [
    { head: 'What we have done',
      // Each line: scripts/verify-pass/matching/axe.mjs (its VIEWS list, widths,
      // panels, WCAG 2.0 A/AA tags, 12px minimum text, 375px overflow) and the
      // keyboard pass recorded in the commit that added this page. Emoji icons
      // are aria-hidden; programmatic scrolling goes through scrollMotion().
      body: list([
        '<strong>Automated checks.</strong> We test the home page, the main views of the Check my subjects page (from the first questions to Home, My plan, a check-in and Applying, including its dialogs), the course list, a course page, a university page, every field guide and these information pages with axe-core against the WCAG 2.0 Level A and AA rules, at desktop and phone widths, with every expandable panel both open and closed. The most recent check found no violations.',
        '<strong>Contrast.</strong> Text colours are checked for contrast against WCAG AA as part of those automated checks.',
        '<strong>Text size.</strong> No text on the checked pages is smaller than 12px.',
        '<strong>Small screens.</strong> The checked pages fit a 375px-wide screen without sideways scrolling.',
        '<strong>Keyboard.</strong> Every link, button and form control can be reached and used with the keyboard, and shows a clear outline when it has focus. We have tested the main menu, a plan step, a check-in, the About panel, the subject picker, the grade selectors and the Entry requirements panels by keyboard.',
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
  updated: { iso: '2026-12-24', text: '24 December 2026' },
  intro: 'Where Altiora’s entry requirements come from, what the labels next to them mean, and how its own suggestions differ from a university’s requirements.',
  description: 'Where Altiora’s requirements come from, what verified, partly verified and not verified mean, and how its suggestions differ from requirements.',
  sections: [
    { head: 'Where the requirements come from', id: 'sources', more: 'How a requirement is recorded',
      lead: p('From official pages only. If Altiora hasn’t checked a requirement, it shows no value and points you to the university’s page.'),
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
    { head: 'How your subjects are compared', id: 'matching', more: 'What is compared, and what the colours mean',
      lead: p('Altiora compares your subjects and predicted grades with each course’s published requirements, and says how sure it is. A good fit is not an offer. Altiora never tells you how likely you are to get one.'),
      // Audit: course-assessment.js (assess), fed by target-comparison.js. main.js
      // assessmentFor() is the only caller, so every page says the same thing.
      body: p('Altiora reads each course in the same way on every page. It looks at four things separately:') +
        list([
          '<strong>Subjects:</strong> whether you take the ones it requires, and any it prefers.',
          '<strong>Grades:</strong> whether your predicted grades meet the published offer. If you’ve added current grades, it says when those are lower.',
          '<strong>What else it asks for:</strong> admissions tests, interviews, a portfolio, English language and other conditions.',
          '<strong>How sure Altiora is:</strong> whether the requirements were checked, and which entry year they are for.',
        ]) +
        p('Having the right subjects is never enough for Altiora to say a course fits. The label also covers your grades. It says “look” when a figure is only partly checked, and names the year when the requirements are for a different entry year from yours.') +
        p('Some universities set no grades because they read the whole application. Altiora says so instead of guessing. Rules such as “Chemistry plus one of Biology, Physics or Mathematics”, or an A* in one named subject, are compared where the university’s wording is clear. Where it isn’t, the card shows the rule and asks you to check it. Where a course lists no required subjects, a card may suggest what to ask about. That is Altiora’s own suggestion, not the university’s rule.') +
        p('The colours say how you compare with the published requirements, and nothing else:') +
        list([
          '<strong>Green:</strong> the subjects and grades were checked for your entry year, and yours meet them.',
          '<strong>Amber:</strong> your grades are below the offer, or something still needs checking. That includes requirements published for a different entry year.',
          '<strong>Red:</strong> the course requires a subject you don’t take, and that was checked for your entry year.',
        ]) +
        p('Green is not an offer and amber is not a no. Altiora never tells you how likely you are to get an offer. Only universities make admissions decisions.') },
    { head: 'How your targets are compared', id: 'comparison', more: 'What met, not met and at risk mean',
      lead: p('Each course you save is also compared one requirement at a time, with a link to the source of each.'),
      // Audit: target-comparison.js (compareTarget) and grade-scales.js (RULES).
      body: p('On your Shortlist, each target course also shows your profile against that course’s <strong>verified</strong> requirements, one requirement at a time. Each line links to the requirement it refers to and to its source, and says one of four things:') +
        list([
          '<strong>Met:</strong> your profile meets this requirement.',
          '<strong>Not met:</strong> your profile does not meet it, for example a required subject you have not chosen.',
          '<strong>At risk:</strong> your predicted grades meet it but the current grades you entered do not, or you plan to sit a required admissions test that you have not taken yet.',
          '<strong>Insufficient data:</strong> your profile does not hold what is needed to compare, for example no predicted grades, no plan for a test, or IB Higher Level grades.',
        ]) +
        p('A-Level grades are compared grade by grade, best against best. IB predictions are compared as a points total. A partly verified requirement is compared too, but it is listed separately and says “looks met” or “looks not met”. A requirement that is not verified, or that is stated only in words, is listed without a comparison so you can read it on the source. The comparison is a fact about grades and subjects, never a prediction of an offer.') },
    { head: 'Where deadlines come from', id: 'deadlines', more: 'Official dates, your dates and your calendar',
      lead: p('Every date says whether it is official or one you added. Official dates show only for courses you’ve saved and your own entry year. Always confirm them on the official page.'),
      // Audit: data/deadlines/2027.js, deadlines.js (buildDeadlines), scripts/lib/validate-deadlines.mjs.
      body: p('Home and My plan show two kinds of fixed date and always say which is which:') +
        list([
          '<strong>Official date:</strong> Altiora read it on the official page of a university, UCAS or a test provider. It shows “Verified”, a link to that page and the date it was checked. Altiora adds an official date only when the page states the day, month and year.',
          '<strong>Added by you:</strong> a date you typed in, such as one from your school. It has a dashed border and says “Not verified”, because Altiora does not check it.',
        ]) +
        p('Official dates show only for courses you have saved and only for your own entry year. If Altiora has no verified date for your entry year, it says so and links to the official page. It can tell you the date a course had the year before, always named as that year’s, so you know when to look. It never shows that as your deadline. The windows in the Applying checklist are typical times of year, so they are never put in your calendar.') +
        p('The SAT and ACT run several times a year, so you choose the date. Altiora lists the dates College Board and ACT publish. When they mark a later date as anticipated or projected, Altiora says it is expected and not official. ACT’s dates here are for countries outside the US.') +
        p('The calendar file holds the upcoming dates you choose, and preparation steps only if you add them, marked “Suggested”. The title of each event says whether it is an official date, one you added or a suggestion. The file is a copy of your plan on that day, not a live subscription. Altiora cannot change your calendar or send reminders while you are away: your own calendar does that. If a date changes, download the file again and open it in the same calendar, and it updates the events you already have. Dates can change, so always confirm them on the official page.') },
    { head: 'How your weekly plan is made', id: 'weekly-plan', more: 'How steps are chosen, moved and finished',
      lead: p('Home shows one step to do first, chosen by fixed rules, not AI. The same details always give the same steps, and your own changes come first.'),
      // Audit: counsel.js (RULES, advise), lifecycle.js (build), roadmap.js (RULES, build, risks), outcomes.js, timeline.js (RULES, schedule, reconcile, workBack), checkin.js (RULES).
      body: p('Home answers two questions: where are you on the way to university, and what should you do next? The first part gives your year, your next milestone and a few words for each area that applies to you, such as “Two ambitious courses saved”. Those words come from what you recorded and from the calendar. They are never a score. The second part shows one step to do first and up to two more, from fixed rules, not AI. The same details always give the same steps.') +
        p('Altiora looks at your grades and marks, tests, subjects, saved courses, projects and dates. Each possible step gets an order score: three times how much it matters, twice how soon it matters, plus a little for helping more than one goal, opening the way to other steps, being quick, and matching what you came for. A step you’ve left unopened for eight weeks or more moves down. “Why this, and how sure?” shows the numbers. They only sort the list. They are not a grade or a chance.') +
        p('The date is part of the answer. Altiora knows roughly where you are between choosing subjects and starting university, and what usually comes next. So the advice changes as the year goes on, even if you add nothing new. Usual months are always called usual.') +
        list([
          '<strong>Some steps end with an answer, not a tick.</strong> If a step was meant to find something out, Altiora asks what you found. You can say it isn’t clear yet or that you’re waiting for someone. It then stays open, comes back later, and is never counted as done.',
          '<strong>Finished steps stay finished.</strong> Something similar comes back only for a reason: a new term, a new mark, a date you set, your decision to keep going, or a different entry year.',
          '<strong>If you’ve been away,</strong> Altiora sets aside what ran out of time, asks one or two short questions about what it can’t know, and plans again from today. It never assumes you did something because time has passed.',
          '<strong>Sometimes there’s nothing to do.</strong> Then Altiora says why that’s fine, what comes next and when to look again.',
          '<strong>Partly checked details still count.</strong> If a requirement is only partly verified, or is for another entry year, Altiora can still suggest a step that helps either way, such as talking to a teacher. It says how sure it is, and never calls you eligible or not.',
          '<strong>Suggested dates are Altiora’s.</strong> You can move them. If you haven’t said how much time you have, Altiora assumes about two hours a week.',
          '<strong>Official dates never move by themselves.</strong> A date from another entry year is never shown as yours. My plan lists it as “not confirmed” and offers a reminder to look again.',
          '<strong>Working back from a deadline.</strong> Altiora suggests asking for a reference 28 days before, finishing a draft 14 days before and having it read 7 days before the earliest date that applies, including your school’s. These are Altiora’s suggestions, not a university’s rule.',
          '<strong>The way to university is one plan.</strong> My plan works back from each milestone to the steps before it, such as finding out what a test asks before you practise for it. This week, 30 days, 90 days, each school year and the whole journey are views of that same plan. Every date says what it is: an official date, an expected window, your own date or Altiora’s suggestion.',
          '<strong>Too little time gives a shorter plan.</strong> Altiora leaves steps out rather than squeezing months of work into weeks. If a close date has more left to do than time to do it, My plan says so.',
          '<strong>Weeks off are respected.</strong> If you add a holiday or exams, Altiora suggests moving the free steps out of them. Dates set by a school or university stay where they are.',
          '<strong>Your changes come first.</strong> New steps are added with a note and an Undo. Altiora asks before it pauses or moves a step, and never changes one you wrote, moved or started.',
        ]) +
        p('A check-in takes about two minutes, once a week or whenever you like. It suggests a revised week, and only the changes you accept are saved. Altiora can’t remind you: it looks at your plan again when you open it.') +
        p('If you share a copy of your plan, it can carry the same assessment and the same suggestions as Home. Requirements in it are still only the verified ones.') },
    { head: 'Suggestions are not requirements', id: 'suggestions',
      body: p('Some of what Altiora shows is its own guidance: weekly steps and plans, subjects that may be useful, field guides, subject plans, timelines and feedback on your personal statement. Each of these is labelled <strong>Recommendation, not a requirement</strong>.') +
        p('A suggestion is general guidance. Where it mentions a requirement, the requirement comes from the checked records above. A suggestion is never a university’s rule, and you can ignore it.') },
    { head: 'Sharing a copy, and suggested changes', id: 'sharing', more: 'What can be shared and changed',
      lead: p('You choose what goes into a copy, and nothing in your plan changes until you accept it.'),
      // Audit: context-schema.js (CONTEXT, PROPOSAL), shared-context.js, proposals.js, main.js applyProposal.
      body: p('From Your profile you can make a copy of parts of your plan, and review changes someone suggests. Both use open file formats that any person or tool can read and write. Altiora is not connected to any AI assistant.') +
        list([
          '<strong>The copy</strong> is read-only. It holds only the parts you tick. Requirements in it are the verified ones, each with its id, source and the date it was checked.',
          '<strong>Suggestions</strong> can change your grades, test plans, own deadlines and plan steps. They can’t change requirements, official dates or your courses.',
          'You see each change next to what you have now, and accept or reject it. Altiora doesn’t check who wrote it or whether it is right.',
          'When you apply changes, Altiora compares your targets again and works out your plan from the new details.',
        ]) +
        p('For developers: the formats are published as JSON Schema, for <a href="schemas/altiora-context-1.1.json">the shared copy</a> and for <a href="schemas/altiora-proposal-1.0.json">suggestions</a>.') },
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
  if (NEW_LOOK.has(page.file)) return infoHtml(page, page.updated ?? LAST_UPDATED, { ...env, generator: GENERATOR, source: SOURCE });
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
