# Product backlog

Known gaps and decisions kept for later. None of these is part of the sprint that ended with the final audit (Prompts 1B to 6). Functional work is frozen until the
independent review and the five student sessions in `usability-testing.md`.

## For the UX redesign

**Show how well a course fits and how sure Altiora is as two separate things.**

- Today one colour carries both. Amber can mean "your grades are below the offer" or "your year's requirements
  aren't published yet". Most Year 12s start in 2028 and the requirements are for 2027, so nearly every course they
  see is amber, even where their subjects and grades meet what was published.
- The redesign should give each its own visual. A student shouldn't read a list of unpublished years as a list of poor matches.
- The entry year and the verification status must stay as visible as they are now.
- The data is ready: `course-assessment.js` already returns the two apart (`subjects` and `grades`, and `confidence`
  with `level`, `forYear`, `sameYear` and `lastChecked`). Only `tone` merges them.
- Check my subjects is 17 phone screens for a student in one field, even with four courses showing in each group. The course
  cards are the long part. The Shortlist is over five, for the same reason.
- Time a few real students from the homepage to their first step. The 60 seconds in `tests/e2e/clarity.e2e.mjs` is an estimate.

## International qualifications

Counted on 22 December 2026 for a strong student in each system, starting in 2027, across 328 course records.
106 of the 328 set no comparable grades because they read the whole application, in every system.

| Qualification | Meets it, confirmed | Can't be compared in full |
|---|---|---|
| A-Levels | 68 | 67 |
| IB | 52 | 53 |
| Singapore A-Levels | 0 | 203 |
| HKDSE | 0 | 203 (9 of these compare subjects only) |
| AP | 1 | 215 |

- Singapore A-Levels: the figures held are unchecked, and some describe past applicants, so none is compared.
- HKDSE and AP: grades are compared only where a course publishes them for that qualification.
- Other-qualification rows: 150 verified, 85 partly verified, 93 unverified.
- IB: the profile holds one points total, so a grade in a named Higher Level subject can't be compared.

## Subject requirements

- Rules not fully held as data because the source isn't clear enough, or accepts something Altiora doesn't record: Edinburgh
  Architecture; Law at Edinburgh, Glasgow, Leeds, Manchester and Nottingham; Bristol Maths; Bath Pharmacy; Glasgow
  Economics. Each shows its rule and asks the student to check. The tested list is in
  `tests/course-assessment.test.mjs`.
- "If your school offers it" (Further Mathematics at Oxford and Cambridge) stays a question, because Altiora doesn't ask what
  a school offers.
- US subject guidance is shown but not compared.
- Subject prerequisites: 147 verified, 169 partly verified, 12 unverified. Only verified ones can be red.

## Entry years

- Every requirement is for 2027 entry. The 2028 cycle is the largest single improvement for today's Year 12s:
  start with the most-saved courses as their pages are published.

## For the visual redesign

- Home on a phone fits by tightening sizes. Worth designing properly: the areas after the first step, or as one compact
  strip; a shorter button label (some take three lines); the navigation row and the top bar as one.
- The change note is a panel over the page. A message inside the page, where the change was made, would cover nothing.
- Each screen has its own sticky bar under the top bar (results headings, field contents, statement total). One pattern would do.

## Speed plan for the first opening

Slow 4G, a slow phone, nothing cached (lab figures): a new student sees the first question at 0.7 s and can answer three while
the rest arrives, at about 5.2 s. A returning student with nothing cached waits 5.8 to 5.9 s for Home. The savings below are
estimates from compressed sizes at 195 KB a second, except where it says measured.

| Step | Saves | Size of the change |
|---|---|---|
| Done: download the scripts together (`defer`) | 6.5 s (measured) | One word on each tag |
| Done: ask the first three questions before the requirements arrive (`first-questions.js`) | 4.5 s to the first question (measured) | One small file, asked for first |
| Decided against: fetch the files while someone reads the homepage | | It would use 820 KB of data even if they leave. A test keeps the homepage free of it. |
| 1. Load `data/interviews.js` (37 KB) and `data/fieldProfiles.js` (28 KB) when first needed | 0.3 s | Small to medium. Home's advice reads the first, so its callers need to wait for it. |
| 2. Send requirements by field, or without the quotes until a course is opened | 0.2 s for the quotes; up to about 1 s by field | Large. Every screen that counts courses reads all of them today. |
| 3. Strip comments when publishing | 0.6 s | Adds a build step the project doesn't have. |

What is left mostly helps a returning student whose browser has cleared its files, and someone who answers three questions in
under five seconds.

## Found in the release audit (December 2026), not fixed

P2: worth fixing soon after the review. P3: small, or for the redesign.

**P2**

- 111 official pages refuse automated requests, so a person needs to open them. They are listed by importance in
  [source-checks.md](source-checks.md), with six facts still open. The six pages that had gone were replaced and checked again on
  23 December 2026.
- With nothing cached, a returning student waits about 6 seconds for Home on slow 4G (lab figure, December 2026; it was 12). A new
  student's first question shows in under a second. See the speed plan above.
- On the shortest phones with the browser's bar showing (375 by 553), Home's first button is about 60 pixels below the
  screen. It is in view at 375 by 667 and on 390-wide phones.

**P3**

- Unexplained: on 23 December 2026 one automated check of the live site waited 30 seconds and Altiora never became ready. It began about
  20 seconds after PR 208 was published and recorded no cause, and more than 100 later openings all worked. One possibility, not
  confirmed: GitHub Pages lets a page be cached for 10 minutes, so an old page can meet new files. We reproduced that with PR 207's page
  and PR 208's files: it says Altiora didn't finish opening, and "Try again" fixes it. If it happens again, record `AltioraBoot.state` and
  the failed requests.
- A fast double tap on one of the first questions also answers the next one, where the finger still is. Back undoes it.
- `index.html` has no `<main>` landmark.
- `styles.css` still holds the older rules for My progress, the check-in, Applications, the story bank and interview practice. Nothing on those
  pages uses them, but the profile and the printed summary share some. Remove them with those two pages.
- The course and field pages still say "Check your subjects against real courses". True, but narrower than what Altiora now is.

**Found in the review of December 2026**

- **P1. IB maths course.** Both Higher Level maths courses share one code, so a student taking Applications and Interpretation is told their subjects fit
  where the page asks for Analysis and Approaches. Fixed for Glasgow Mechanical Engineering only. The wording Altiora already holds asks for Analysis and Approaches
  on 16 more: Cambridge Computer Science, Mathematics, Natural Sciences, Engineering and Economics; Edinburgh Computer Science, Engineering and Mathematics; King’s
  Computer Science; Manchester Computer Science and Mathematics; Warwick Mathematics and Computer Science; Durham Mathematics and Physics; Glasgow Computer Science. Each
  needs `only` on its Higher Level subject (docs/requirements-data.md). More pages may ask for it without Altiora holding the words.
- **P2. Forecast or actual results.** Altiora doesn’t know which a student will apply with. NUS Medicine asks for supplementary qualifications only with forecast
  IB results, so Altiora says both and plans for neither. To plan for it, the profile would need to hold how they’ll apply, and someone would need to
  confirm which qualifications NUS accepts.
- **P2. Higher Level grades.** The IB prediction is one total. UCL Pharmacy and Glasgow Mechanical Engineering hold their Higher Level scores as data, so they stay amber until
  current grades are added. Other IB courses hold them in words, and can be green with a line saying to read the conditions.

## Unable to reproduce

Reported earlier and not seen again. Nothing shows they were fixed and no test covers them, so they stay open. Close one only with
a test that failed first, or evidence of the change that fixed it.

- **P2.** "Compare Imperial … with another course" stays in the plan after another course is saved, until the pause is accepted. Tried
  three times in December 2026 by saving another course. The step left each time.
- **P3.** When a later test date is chosen, an untouched timed paper can be moved earlier than it needs to be. Tried in December 2026 with
  four date changes. The paper wasn't moved too early in any of them.
