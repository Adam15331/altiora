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

## Found in the release audit (December 2026), not fixed

P2: worth fixing soon after the review. P3: small, or for the redesign.

**P2**

- Five official source pages no longer open at the address held (checked 23 December 2026). The facts and quotes were checked
  when the pages were up, and each row shows that date, but a student who taps Source gets an error page. Each needs the new
  page found and the fact checked again before the link changes: Oxford Economics admissions criteria (5 rows, also used by PPE),
  Glasgow Medicine international requirements (2), HKU Engineering (4), CityU Business (4), NTU grade profile (3).
  Of 535 links, 418 opened, 93 refused a script and 19 didn't answer in time; those 112 need a person to open them.
- On the shortest phones with the browser's bar showing (375 by 553), Home's first button is about 60 pixels below the
  screen. It is in view at 375 by 667 and on 390-wide phones.
- A school date that passed leads the Year 13 plan, ahead of a missed UCAS date, until the student says whether they applied.
- "Compare Imperial … with another course" stays in the plan after another course is saved, until the pause is accepted.
- "Working towards" shows a line about finding out what you enjoy on a project that has already launched.

**P3**

- When a later test date is chosen, an untouched timed paper can be moved earlier than it needs to be.
- "Find out how and when I get my results" is still offered after results have usually come out.
- The story bank calls a field with one entry "thin".
- "TMUA and SAT or ACT: check whether you need it" should say "them".
- "3 steps finished" counts steps Altiora ticked off from what the student recorded.
- Going back leaves keyboard focus on the navigation button, not on the page that came back.
- `index.html` has no `<main>` landmark.
- The course and field pages still say "Check your subjects against real courses". True, but narrower than what Altiora now is.
- Long pages on a phone: Check my subjects, the Shortlist, and My plan's longer views.
