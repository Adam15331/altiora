# Trust checklist

> History: this describes the screens before Phase 6. The current ones are in `docs/screens.md`.

Every screen of the Check my subjects page, checked for the trust principles:

- Altiora's own advice is labelled "Recommendation, not a requirement", with a
  link to what it is based on.
- Every requirement fact carries a verification badge, a source link and a
  last-checked date.
- No value is invented. Where no checked value exists, the screen says
  "Insufficient verified data".
- Privacy is explained where the student's own data is edited.

The components are in `trust-ui.js` (`AltioraTrustUI`) and the record model is
in `requirement-records.js`. `tests/e2e/trust.e2e.mjs` checks the labels, the
badges and the privacy links on the screens below.

Audited 22 Dec 2026, with every advice surface in place: 12 screens, each as an
application-year student, a Year 12 student and a new student with nothing saved.

Found and fixed in this audit:

- Applying, "Your list at a glance": the balance advice had no recommendation
  label of its own (only the checklist below it did).
- Applying, "Sit" rows for admission tests: a last-checked date but no link to the
  official page.
- The calendar file held typical windows. It now holds only verified official
  dates and the student's own.

Added 22 Dec 2026, after that audit: the Share a copy, or review suggestions screen,
checked against the same four principles.

## Components

| Component | Function | Used for |
| --- | --- | --- |
| Verification badge | `statusBadgeHtml` | Icon and text (✓ Verified, ◐ Partly verified, ! Not verified), `role="img"` and an `aria-label`. With no source it shows "Not verified", so "Verified" never appears without one. |
| Source link | `sourceLinkHtml` | Official pages, opening in a new tab, with an accessible name that says so. Secondary sources are marked. |
| Last checked | `lastCheckedHtml` | `<time>` with the ISO date, or "Not yet checked". |
| What this means | `whatThisMeansHtml` | A `<details>` explaining the three statuses. |
| Deadline row | `dateRow` (`guide-ui.js`) | "Official date" with badge, source and last-checked date, or who set it ("School date, added by you") with "Not verified", a dashed border and no check date. |
| Recommendation label | `recommendationLabelHtml` | Chip plus a basis link: the record's source, or `how-altiora-works.html#suggestions` / `#matching`. |
| Insufficient data | `insufficientDataHtml` | Shown in place of any value that has no checked record. |

## Screens

| Screen | Advice (labelled) | Facts (badge, source, date) | Privacy |
| --- | --- | --- | --- |
| Home | One to three steps for this week, labelled once at the top (basis: `#weekly-plan`); each step's "Why this, and how sure?" gives its reason, its basis (official, earlier year, partly checked, your entry, Altiora's suggestion, not known) and what would change it. Milestones are official, the student's, or "usually …" with "(not confirmed)". Questions ask for facts Altiora can't know; an answer is never taken from the date alone | Linked requirements in the same fold: badge, date, source. Close and coming dates: official ones have a badge, source and last-checked date; the student's own say who set them, "Not verified" and "Altiora hasn’t checked this date" | Note with a link to `privacy.html#never-sent` |
| My plan, and each step | Suggested dates and steps, labelled once at the top (same basis) | Dates as on Home. A date from another entry year is listed under "Dates still to confirm", with its source and no countdown | What is written in a step stays on the device (stated on the step) |
| My progress | Trends compare like with like only; no prediction | The student's own marks and scores, marked as theirs | Stays on the device |
| Check-in | Proposed changes, applied only when accepted | Fixed dates never move | Answers stay on the device |
| What if? | Comparison only, nothing saved | The shared assessment before and after; counts from subject records | n/a |
| Check my subjects: cards | Altiora's field check, only where a course lists no required subjects (basis: `#matching`); empty-state suggestions | The shared assessment (`course-assessment.js`): label, explanation, four facts, with the entry year and how far it was checked. Grade line, IB HL and AP lines, admission tests: badge, date, source. Entry requirements panel: every row, plus "What this means". Unverified rows: "Insufficient verified data" and the official course page. | n/a |
| Subject planner | Essential subjects, critical pairs, combinations, AP guidance | Counts come only from courses whose subject record is checked ("required by N of M checked courses"); a pair shows only if checked courses need both | n/a |
| Explore fields (Strengths) | Field matches | "Checked requirements" counts per field (replaces the authored "Typically needs") | n/a |
| Field overview | Field guide prose; subject groupings; combinations | Subject counts, admission tests and grade ranges from checked records only, full range with the number of courses; otherwise "Insufficient verified data" | n/a |
| Shortlist | List review, suggested courses and what better grades would open, all counted from the shared assessment; one-country note | Grade summary from checked figures only (unchecked figures counted, not shown); test registration windows with the official page and last-checked date; targets: badge, date, source, "What this means"; per-target breakdown (`target-comparison.js`): each check shows its status chip with the verified record's badge, date, source and requirement id; partly checked figures compared in words ("Looks met") with no chip; unverified and words-only requirements listed without a comparison | Note with the link |
| Applying | List review; checklist | Test windows: official page and last-checked date on every row. The calendar file holds only the dates listed under Upcoming deadlines | Google Calendar links say what they send |
| Your story | Counsel lines; statement prompts | UCAS statement format: source and last-checked date | Drafts stay on the device (existing note) |
| Interview practice | Practice prompts | Format, stations, length, assessed and preparation quotes: source and date read | n/a |
| Counselor summary | List review; story counsel | Each course's shared assessment. Unverified grade figures marked "(not verified)"; test windows with date and source | Backup line (existing) |
| Your profile | n/a | The student's own deadlines: "Added by you", "Not verified" | Note with the link |
| Share a copy, or review suggestions | Your top priorities after changes are applied (labelled, basis: `#weekly-plan`) | The preview is the exact text shared; requirements in it are verified only, each with id, source and date. Suggested changes say "Altiora hasn't checked who wrote this, or whether it is right". A changed requirement status links to its requirement id | Note with a link to `privacy.html#sharing`; personal parts marked; what happens to a shared copy |
| Course, field and university pages (generated) | n/a | Badge, source and date on every row (`scripts/lib/course-pages.mjs`) | Footer link to the privacy page |

## Facts and recommendations kept apart

- Requirement values come only from `requirement-records.js`. An unverified
  record has no value (`valueOf` returns null).
- Altiora's own rules (the field check, the pair list, field groupings) are
  worded as Altiora's own, and shown with the label.
- Grade comparisons ("Offer met") stay grade facts. "Reach" is only the
  student's own label.

## Not covered, and why

- The journey bar's "Next →" button moves between stages. It is navigation, not advice.
- University taglines and context notes on cards describe the university. They
  make no requirement claims, so they are kept without a label.
- The landing page's "No account. No tracking." copy, compared with the
  Cloudflare visit counter, is an earlier open flag and is not changed here.
