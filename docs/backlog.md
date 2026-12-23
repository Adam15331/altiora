# Product backlog

Known gaps and decisions kept for later. None of these is part of the current sprint (Prompts 1B to 6).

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
