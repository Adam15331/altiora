# Implementation log: the weekly counselling experience

Brief: `docs/Altiora_Claude_Code_UX_and_Timeline.md` (the "pack"). Read both, inspect
the diff, run the checks, then continue from the first unmet item below.
Nothing here is pushed or deployed unless Hosam asks.

## Status

| Prompt | State |
|---|---|
| 1 Audit and baseline | Done |
| 2 Flow and navigation | Done |
| 3 Timeline | Done |
| 4 Counselling logic | Done |
| 5 Learning and progress | Done |
| 6 Weekly check-in | Done |
| 7 Verify and hand over | Done with automated checks. No real student, screen reader or physical phone has tested it |

Nothing is pushed or deployed.

## Audit (22 December 2026, before any change)

Run on `4b72a6b`, clock fixed to 22 December 2026, Year 12, A-Levels, Maths,
Further Maths and Physics, predicted BBB.

**Both December failures reproduce, on current data.**

| Case | Home | This month | Course card | Cause |
|---|---|---|---|---|
| Imperial EEE alone | "Not enough verified data to rank priorities yet." Plan empty, no button to fill it. | "Nothing on your shortlist has a … window open" | "Grades a stretch … 5 grades short across 3 subjects" | All 8 Imperial rows are `needs-review`. `target-comparison.js` compares only `verified` rows, so `checks` is empty, and `priorities.js` ranks only checks. The card uses the matching engine, which reads the same row whatever its status. |
| Plus Cambridge Engineering | One priority: "Prepare for the ESAT". The whole plan is ESAT steps. | As above | As above | Cambridge's `aLevel` row is `needs-review`. `admissionsTests` is its only verified row that can be compared, so the ESAT is the only gap. The row is for 2027 entry; the student enters in 2028. Nothing compared the two years. |

So: coverage is not missing. Data is rejected (correctly) as a *verdict*, and
nothing else was allowed to produce an *action*. The two are now separated.

**Conflicting messages.** Card: five grades short. Home: not enough data.
This month: add a few more courses. Three different next steps for one student.

**Journey, by clicks.** Onboarding to first tool: qualification, year, accept the
stage, subjects, continue (5), and it lands in a search tool, not on an action.
Saved course to updated plan: Home was reachable only by "← Back" (the wordmark
leaves for the landing page), then "Make my plan" (3).

**Hidden or duplicated.** Grades, tests, notes and deadlines sat inside the
qualification menu. No visible Home control. "Next step" was on Home and This
month with different text. Home repeated the header's links under "Quick
access". Tools depended on the stage, so the Subject Planner disappeared for
some students. Plan steps were created once and never revised.

## Where each tool goes

| Destination | Modes (`switchMode`) |
|---|---|
| Home | `home` |
| My plan | `timeline` (`month` now opens it), `task`, `checkin` |
| Explore | `strengths`, `plan` (Compare subjects), `whatif` (Try grades), `field-overview` |
| Universities | `check` (`reverse` now opens it), `shortlist`, `compare` |
| My progress | `progress`, `story` |
| Applications | `applying`, `interview`, `summary` |
| Profile (always visible) | `profile`, `share`, and the qualification, year and backup menu |

## New modules (pure, tested, no clock, no network)

| Module | Job |
|---|---|
| `timeline.js` | One list of dates and tasks. Working back from dates, weekly capacity, revisions, calendar events |
| `counsel.js` | What to suggest: six areas, ranking, wording, task templates |
| `progress.js` | Grade and test histories, trends, diagnostics |
| `activities.js` | Low-cost activities for six fields |
| `checkin.js` | The weekly review: what to keep, add, move and pause |
| `guide-ui.js`, `guide-tasks.js`, `guide-progress.js` | Browser only: Home and My plan; steps and What if?; My progress and check-in |

`priorities.js` and `plan-templates.js` were retired later (see "One record,
time and outcomes" below). `checkStatusFor` and the requirement data are not touched.

## Decisions

- An official claim and a useful action have separate confidence. A partly
  checked row never gives a verdict. It can lead to "check this" or to
  ordinary schoolwork.
- Requirements are for 2027 entry. For any other entry year every one of them
  is "from an earlier year", and the first step is to check it still applies.
- Suggestions keep the date they were first given. They don't roll forward.
- New steps are added at once, with a note and Undo. Moving or removing a step
  is only ever proposed; the student accepts or keeps things as they were.
- Preparation steps are keyed by entry year, not by the date they lead to, so a
  school date added later moves the same steps instead of adding a second set.
- A mark or practice test from the last 14 days, with a stated cause, outranks
  the general advice. A rising mark does not. Predictions never change by themselves.
- During exams Home shows one thing at most. A fixed date within 14 days leads.

## Before and after: the two engineering cases

Year 12, A-Levels, predicted BBB, 22 December 2026.

| | Before (`4b72a6b`) | After |
|---|---|---|
| Imperial EEE | "Not enough verified data to rank priorities yet." Empty plan | 1 Prepare my teacher meeting (15 min). 2 Compare Imperial with another course (20 min). 3 Check Imperial for 2028 entry (10 min) |
| Plus Cambridge Engineering | One priority, the ESAT. The whole plan was ESAT steps | The same three, now naming both courses. The ESAT is one shared 10-minute check. No booking or timed paper |
| 2027 dates | Could read as the student's own | "Not confirmed for 2028 entry", undated |

## The eight students

Synthetic, clock fixed to 22 December 2026, no agent. Time is from opening the
page to a usable first action on a local server, phone width. The same journeys
run at 390px and 1440px in `tests/e2e/weekly.e2e.mjs`.

| Student | Expected | First actions shown | Time | Result |
|---|---|---|---|---|
| 14, undecided | An exercise, and when to reflect | Build a paper bridge (40 min); compare two subject combinations. Finishing adds a dated reflection | 4 choices, 2.4 s | Pass |
| Choosing A-Levels | Options at risk before saving | Compare two combinations. What if? names the courses that list a dropped subject and saves nothing | 0.8 s | Pass |
| BBB, Imperial then Cambridge | Both regressions | As above | 0.9 s | Pass |
| US, 1240 SAT practice | A targeted diagnostic, no invented target | "Review your SAT mistakes by topic" is third; names the lower section | 1.5 s | Pass |
| Strong grades, no experience | A subject activity | The activity is second | 0.8 s | Pass |
| No shortlist or predictions | Useful without fake inputs | Compare combinations; an activity; find one course | 0.6 s | Pass |
| Overloaded in mocks | A smaller week, with trade-offs | One item, "When your exams finish"; five others say "After your exams" | 0.7 s | Pass |
| UK and US | Distinct dates, uncertainty visible | "Ask for your reference" leads; official and school dates look different; MIT's date is a check | 0.7 s | Pass |

The first run of this table failed four of the eight (US, no experience, mocks,
UK and US). The rules were changed, not the expectations.

## Checks

| Command | Result |
|---|---|
| `npm run check` (lint, types, data, unit) | Pass, 343 unit tests |
| `npm run test:e2e` | Pass, 68 browser tests in 12 files |
| `npm run a11y` | 72 views, 0 violations at 375px |
| Desktop accessibility, new screens | 0 violations in 84 runs (1280px and 375px, folds closed and open) |
| Matching output, five fixtures | Identical to `4b72a6b`: `d1ecdc94` `8995950e` `00e9a1be` `65491294` `a790cf6f` |
| Widths 360, 390, 768, 1440; 200% zoom; 200% text | No sideways scroll |
| Keyboard only: menu, plan, a step, a check-in | Pass at 390px and 1280px; focus always visible |
| Internal links | 11,714 on 412 pages, none broken |

## Migration and rollback

- Saved data goes from version 5 to 6. Every new field is added, none is removed.
  Before the first upgrade the old save is kept, unchanged, as `altiora_before_v6`.
  Old backup files restore through the same steps.
- To roll back, revert these commits. The older site refuses a version 6 save
  rather than overwriting it, so a student would see the "couldn't read your
  plan" notice. To avoid that, keep `state.js` when rolling back the screens.
- New marks, feedback, availability, projects and notes are left out of shared copies.

## Known limits

- No real student has used it. The brief's five-student test is the next evidence.
- Not tried with a screen reader, on a real iPhone or in Safari.
- All requirements are for 2027 entry, so most Year 12 advice starts with a check.
- Almost all official dates are for the UK and its tests. Most other countries show a check instead.
- Changes are noticed when the page is opened. There are no reminders except the calendar file.
- The full `a11y:release` sweep of the older screens at desktop width was not re-run.

## Next three improvements

1. Run the five-student test and fix where they hesitate.
2. Confirm 2028 requirements for the most-saved courses as pages publish them.
3. Ask real students whether the questions on Home feel useful or like homework.

# One record, time and outcomes (December 2026)

## What changed

- **One activity, one record.** A plan step is the only record of an activity. The
  Applications checklist, Home, My plan, the check-in and shared copies read it.
  Ticking a checklist line finishes the step, and finishing the step ticks the line.
- **Facts that look alike stay apart.** A mock is not a working grade, a working grade is
  not a prediction, a practice score is not an official one, and a page the student
  checked is not a requirement Altiora verified.
- **Time is an input.** `lifecycle.js` turns today's date and the entry year into a phase,
  milestones, questions and a check-in date.
- **Some steps end with an answer.** `outcomes.js` lists them. "Not sure" and "waiting"
  keep the step open. It comes back later, less often each time.
- **One engine.** `priorities.js` and `plan-templates.js` are gone. `counsel.js` is the only
  place advice is ranked.

## Saved data

Version 6 goes to 7. New fields start empty and none is removed. Older saves and
files load through the same steps. Rolling back has the same effect as before: keep `state.js`.

## Decisions

- A quiet week is a result. Home gives the reason, the next milestone and optional work.
- Last year's date for a course can be quoted, always with its year. It is never a deadline.
- At most two questions show at once, only about things a date can't answer.
- Every rule for the simulated students is in `check()` in `tests/e2e/journeys.mjs`.

## Every calendar, and one question at a time

Reviewing the first version found these, all fixed:

- **The UK calendar was applied to everyone.** `lifecycle.js` now has one table of usual
  months for each qualification and one for each country. `docs/calendars.md` has the
  official page behind each. A Singapore student sits exams before applying, a Hong Kong
  student hears after results, and an Irish application has no reference to ask for.
- **One missing answer held up everything.** Final exams, results and other routes are now
  their own piece of work. They don't wait for "did you apply?".
- **"Nothing to do" had one meaning.** It now has a reason: on track, waiting for something
  outside, waiting for an answer, or set aside by the student. A fifth, no advice, is
  a fault in Altiora. Home says so, and any simulated student who sees it fails the test.
- **A year out was treated as a year of school.** Someone who starts a year later keeps
  their exam year, isn't told to wait for predicted grades, and applies with results.
- **Follow-ups came back too soon.** A look back "in 12 weeks" appeared at the next visit.
- **A warning outlived its answer.** After the student checked a missing subject, Home
  went on telling them to check it.

From using the pages at phone size:

- Answers sit side by side, so a question no longer pushes the first step off the screen.
- Nothing is asked during final exams, except a reply that has its own date.
- Exam dates are added inside the step. Before, it sent the student to Your profile.
- "I'll apply for the year after" now says what it changed.
- Advice stops naming a course that has turned the student down.

## Before and after

`scripts/verify-pass/journeys.mjs` runs the same three students on any version: the same
start, visits and events, with the two earliest steps done each time. They answer nothing.
Each event is checked after it runs.

**Correction.** An earlier version of this table said the runs were identical. In the old
Year 12 run, the rise from BBB to AAA had not been applied. The rerun applies it to both.
The old engine's counts came out the same.

| Student | Visits | Nothing to do, before | Nothing to do, after | Different first steps |
| --- | --- | --- | --- | --- |
| Year 11, adds little, 20 months | 22 | 16 | 2 | 6, then 11 |
| Year 12, BBB rising to AAA, 14 months | 20 | 11 | 3 | 8, then 13 |
| Year 13, never says whether they applied, 10 months | 14 | 4 | 5 | 7, then 8 |

The Year 13 count is no lower, and that is right. Two of the five are exam weeks, and
three come after all that can be done without an answer. Before, five of the ten
busy visits asked for a closing date that had already passed.

## Tests over time

- `tests/e2e/longitudinal.e2e.mjs`: 17 students with A-Levels or the IB.
- `tests/e2e/calendars.e2e.mjs`: 7 more, covering the other qualifications and countries
  and a year out.
- `tests/e2e/journeys.mjs`: the rules for every visit, used by both.

A summary that stays the same for over 92 days still fails. So does advice that does:
the steps, the questions, the phase and the next milestone are compared without their
wording. `journey()` also checks which phase, milestone and steps appear between two dates.

## Known limits

- The simulated students are scripts. They show that advice is timely and consistent, not
  that a real student finds it useful.
- Most dates outside the UK are typical months, marked as not confirmed. Exam months for
  A-Levels, the IB and Singapore, and US application months, have no official page behind
  them yet. `docs/calendars.md` says which.
- National service in Singapore isn’t covered.
- (Fixed since: the first step now comes before the questions.) After a long absence, the first step was below the first screen
  on a phone. The questions are on it.
- After an offer, conditions are the student's own note. Altiora doesn't compare grades with them.

---

# One assessment of every course (Prompt 2, 22 December 2026)

## The fault

A Year 12 student predicted BBB in Maths, Further Maths and Physics saved Imperial
Electrical & Electronic Engineering and Cambridge Engineering. Home called them
ambitious. The Shortlist called both "Strong match". The two pages worked it out
separately: the Shortlist badge read subjects only, and Home read the grades too.

## What changed

`course-assessment.js` reads each course once. It keeps four things apart: subjects,
grades, what else is asked for, and how sure Altiora is and for which year. `main.js`
calls it in one place. Results, search, the Shortlist, Applying, Home, What if, the
printed summary, the CSV and shared copies all show its label and its sentences.

Every course, for that student, in the old Shortlist and the new one:

| Old label | New reading | Courses |
| --- | --- | --- |
| Strong match | Grades below the offer | 86 |
| Strong match | No set grades: the whole application is read | 102 |
| Strong match | Subjects and grades in line with the offer | 3 |

Removed: "Strong match", "Possible", "Out of reach", "Grades a stretch", "No verdict",
"Offer met / not met / above", and red for a course only because of Altiora's own idea of
what its field needs. A course is red only when it requires a subject the student doesn't take.

Green needs all of these: verified subjects and grades, no unread subject rule, and
requirements for the student's own entry year.

## Found while testing

- **Subject rules in words.** 33 courses ask for "Chemistry plus one of…" or similar, which no
  subject code can hold. 14 of them, Manchester and Trinity Medicine included, name no fixed
  subject, so they looked as if they required none. They now say there is a rule to read. Both
  lists are pinned in `tests/course-assessment.test.mjs`.
- **89 US courses** have subject guidance Altiora doesn't compare. They say so.
- **Levels.** A row not written for the student's qualification can ask for "advanced
  mathematics". A student who takes the subject is told to ask, never that it is missing.
- **HKDSE and AP grades** are compared where a course publishes them. A general entrance minimum
  (332A33) is no longer read as a course's grades. Singapore figures are unchecked and some
  describe past applicants, so none is used.
- **11 rows** quote a page for 2026 entry. They now say so (`sourceEntryYear`).

## The list as a whole

`reviewList` names a list that is very ambitious, says to keep the choices, and asks for one or two
more. `alternatives` finds courses in the same field with nearer grades, `ladder` counts what
better grades would open, and `tradeoffs` compares two courses. Nothing is ever removed.

## Carried over from the last round

- Final exams the student dates count in any month, such as the IB's November sitting. Mocks don't.
  Altiora names no results month it doesn't know.
- Home shows the first step before its questions.

## Known limits

- With Singapore A-Levels, HKDSE or AP, most courses have no checked grades to compare, and say so.
- Canadian universities mostly publish no comparable A-Level grades.
- `checkStatusFor` and `shortlistVerdictRaw` were unchanged at this point. They have since been removed (see below).

# Refinements to the assessment (December 2026)

## Colours

| Colour | Means |
|---|---|
| Green | Verified subjects and grades for the student's own entry year, all met, with no rule left to read |
| Amber | Grades below the offer, a possible subject gap, something unconfirmed, or another year's requirements |
| Red | A verified, required subject the student doesn't take, for their own entry year |
| Grey | Nothing to compare |

A missing subject that isn't confirmed for the student's year is its own amber state (`gap`). It names the subject and
the year. Most Year 12s start in 2028, so 2027 requirements are never red or green for them.
No colour, label or sentence says anything about the chance of an offer.

## Subject rules

`rules` on a requirement row holds "one of Biology, Physics or Mathematics" and "A* in Mathematics" as data
(`docs/requirements-data.md`). There is no code for any single course. Anything open-ended ("if your school offers
it", a GCSE alternative, a subject Altiora doesn't recognise) is a question, never "not met". Some maths, law,
architecture and pharmacy wordings aren't clear enough to hold, so they stay in words. The current list is in `tests/course-assessment.test.mjs`. The requirements tables show each rule as "Also needed".

## What better grades open

`ladder` tries one grade higher in each subject, in any one, in all, and so on. For each step it says which courses
open, which subject made the difference and why. It counts only courses whose verified requirements could be compared in full, and says
which entry year they are for. Courses blocked by a missing subject are counted apart: grades don't change them.
The subject that opens the most goes into the teacher-meeting step of the plan, and "Work on this with a teacher" opens it.

## One engine

`checkStatusFor`, `classify`, `shortlistVerdictRaw` and everything only they used (about 490 lines) are gone from
`main.js`. The audit found no saved data, public page or shared copy that read them. Two things still did, and now read
the shared assessment: suggested subject combinations, and the field coverage line.
`CORE_FIELD_GROUPS` stays for the field-check tip and the order of combinations. It never judges a course.
`scripts/verify-pass/matching/hash.mjs` now hashes the assessment.

New baseline, from `hash.mjs` (a student starting in 2027). Later changes compare against these:

| Student | Hash | Green | Amber | Red | Not compared |
|---|---|---|---|---|---|
| UK, 4 A* | `35d7fedc` | 68 | 138 | 16 | 106 |
| IB 38 | `8cf46ce9` | 52 | 152 | 18 | 106 |
| Singapore, all A | `16cf2c68` | 0 | 206 | 16 | 106 |
| HKDSE, all 5** | `ce9a8817` | 0 | 206 | 16 | 106 |
| AP, nine 5s | `95b02e7a` | 1 | 221 | 0 | 106 |

For the same students before these refinements, no course turned from green or amber to red. Three or four courses
went from red to amber because their subject requirement is only partly verified. St Andrews Medicine left red because
its data was wrong. Two Trinity Dublin courses turned green because their rule can now be read.

# One roadmap to enrolment (Prompt 3, December 2026)

## What was already there

Prompt 1B had milestones in the right order, one list for dates and steps, and work planned back from a deadline.
The enrolment view the brief describes, with enrolment listed before applying, was the older version. A test now guards the order.

What was missing: steps between this month and the milestones, a school-year view, what each step depends on, any plan for the
SAT or ACT, the October sitting for Cambridge, moving steps out of a holiday added later, and a heading that matched the view.

## What changed

- `roadmap.js` is new and pure. It adds no ranking and no second list: `counsel.js` calls it, `timeline.js` holds the result.
- Six views, all ranges of one list. A step belongs to one school year. The whole journey is grouped by term, with the
  milestones readable without opening anything.
- Four kinds of date, named the same way on Home, My plan and in the calendar file.
- Too little time left steps out without saying so. Replaced below: see “Test dates, and planning back from them”.
- A date to check becomes a step with its own time, 150 days before a usual closing date or 30 days before booking usually opens.
- Weeks off: free steps are proposed new days inside the student's weekly time, with the reason. Nothing moves until the student agrees.
- Dates at risk: up to three, with what is left and the time there is. It is a sum, never a prediction.
- Steps towards one piece of work share a row in the longer views.
- Every step has a time estimate. A saved one without its own shows 30 minutes.
- Calendar titles say "(official date)", "added by you" or "Suggested:". Event identifiers didn't change, so a new file updates the old events.

## Found while testing

- Adding a school's own application date hid the usual application windows for every country, because it was read as
  the closing date. Now it comes before them.
- A step set aside from the longer views came back, because it was looked up under the wrong key.

## Known limits

- The lead times are Altiora's suggestions (`RULES` in `roadmap.js`). They are not from any university.
- Altiora doesn't know when a school holds exams, so it asks for the dates and names no month.
- Deleting something from the plan doesn't remove it from a calendar that already has it. The student deletes that event.

# Test dates, and planning back from them (Prompt 3 follow-up)

## What was wrong

- Altiora had no SAT or ACT dates, and planned for them only when a saved US course required one. A student who
  chose the SAT for their own reasons was asked whether they still needed it.
- The roadmap's test steps were worked back from the sitting, but the steps already saved in the plan were not. They
  were placed a few weeks from today, so changing the test date didn't move them.
- When a step's usual time had passed, optional steps disappeared with no explanation. Some that matter went too:
  practising for a test, choosing portfolio work, adding final exam dates and finding out how housing works.
- One practice SAT was read as having sat it, which hid the rest of the journey.

## What changed

- `data/deadlines/sat-act.js`: 28 sittings from College Board and ACT, with where they apply. Published dates are
  official. Dates the makers call "anticipated" or "projected" are shown as expected, never as official.
- The SAT and ACT now go through the same path as every other test (`lifecycle.js` `testTiming`). Their separate
  block in `roadmap.js` is gone.
- Choosing a sitting is one tap, in Your profile, on the registration step, or from a warning.
- One rule, `Road.fit`, dates every run of steps back from its anchor. With less time than usual, all of them close up
  in proportion. `counsel.js` uses it for the saved steps too, so both move together. Nothing moves until the student agrees.
- A step is left out only when too few days are left for it to help. With under six clear weeks before a test,
  Altiora says how much time there is and gives options: a later sitting, a shorter plan, or going without it.
  Weeks the student has blocked don't count as time.
- Steps are marked "Needed" when a date depends on them, or "Helpful, your choice".

## Found while testing

- The shared copy's published format has three words for how sure a date is, and none for a suggestion. A published
  format never changes, so a suggested sitting is shared as "typical" and its text says Altiora suggested it.
- After a missed sitting, "No, I missed it" used to stop the plan. With later sittings ahead, it now plans for the next.

## Known limits

- ACT's dates inside the US are different and aren't held.
- Altiora doesn't know which test centres run which date, and says so.
- Lead times, the six-week line and the 150 days are Altiora's own (`RULES` in `roadmap.js`, `PREP_DAYS` in `lifecycle.js`).
- A student who sat the SAT but never recorded it is asked once the usual time has passed.

# Grades, tests and projects through the school years (Prompt 4)

## What was there, and what was wrong

- Marks, test attempts, starter activities and projects all existed. The advice built on them stopped early: one step for
  each of four difficulties, then the same step again.
- Four pieces of advice about grades could run side by side (the teacher review, the topic work, "keep going" and
  "decide what your mark means"). In a 24-month simulation they kept a student's own project waiting for months.
- The library had two activities in six of the ten fields. Projects ended after four stages.
- One finished practice paper after an official sitting marked the test as taken again.
- The UCAT practice link was dead, and the TARA link had moved.

## What changed

- **Grades.** Six kinds of difficulty, each with three rounds of different practice. After three rounds without a change,
  Altiora suggests a person. Repeated topics and causes are counted from the student's own choices. Teacher feedback is
  kept but never interpreted: the student picks the topic, the difficulty and the next action. One thread at a time: a
  cause the student named leads, and the general review waits. A new mark with a cause isn't followed by another question.
- **Tests.** Practice is compared with practice and official with official. The student can set their own target. Weak
  topics are used by name. Missing section scores are asked for, never guessed. Close to a sitting, no more full papers.
- **Activities.** Ten fields, three levels: 30 short activities and 40 projects. What a student has already made decides
  where they start, and a change of field keeps that. Someone with no field who likes the same subject twice is offered
  something deeper in it.
- **Their own projects.** An aim, an outcome, parts with optional dates, one next step at a time, a review, a rest, and a
  record that becomes a story bank entry. Dated parts appear in My plan. Only a name is needed to start.
- **Places to look.** 26 pages from the organisations that run them, all opened on 22 December 2026. No dates or prices are held.
- **Limited time.** With exams near, or an hour a week, work nobody set waits, and Altiora says why.

## Saved data

Version 8 adds fields only: a test's own target, and a project's kind, aim, outcome, parts, record, rest and finish dates.
Older saves and files load unchanged.

## Known limits

- Altiora can't see a student's work. It relies on what they choose to say about it.
- Three rounds, the hour a week and the two-week and four-week windows are Altiora's own (`RULES` in `counsel.js`).
- Links can break. `checked` says when each was last opened. Nothing checks them automatically.
- Several useful sites refuse automated checks (UKMT and the Khan Academy among them), so they aren't listed.

# The same product, easier to use (Prompt 5)

## What the audit found (a 390-pixel phone)

- The homepage button was below the first screen of a small phone. Up to five questions came before any guidance, and
  someone who read every word needed about 96 to 115 seconds.
- Home had two filled buttons. My plan, the Shortlist, Applying and Fields and strengths had none, so nothing said where to start.
- Check my subjects was 47 screens long. The check-in asked seven things. Adding a mark meant ten fields.
- Every tool was on show from the first visit, including interview practice for someone in Year 10.

## What changed

- **First visit.** The entry year is no longer asked: the year group suggests it, Home says so, and Change is next to it.
  The descriptions that repeated each choice are gone. Reading every word now takes about 49 to 59 seconds (an estimate:
  238 words a minute and 1.5 seconds a tap, for four students in `tests/e2e/clarity.e2e.mjs`, which fails over 60).
- **At most one filled button on each page** (Check my subjects and Your profile have none). Fields and strengths, the Shortlist, My progress and Applying open with "Next step
  here": the highest-ranked advice Home already has for that part of the plan. It is the same step, not another list.
- **Coming back.** Home says where things stand, what has happened since the last visit, what to do first, then the phase
  and the next milestone. One question is open at a time; a second is a tap below it. On
  results day the results question comes first.
- **My plan** has four views. 30 days, 90 days, next school year and the filter are under "More views". Each step has Done
  and Change; Change holds the date, the time and "Not relevant".
- **Folded until wanted.** Tools that aren't relevant yet are under "More tools". A mark takes four answers. The check-in
  starts with what was finished. Each group in Check my subjects shows four courses, then all; searching finds every one.

Nothing was added to the advice, the saved data or the rules that judge a course.

## Known limits

- The 60 seconds is an estimate. No student has been timed.
- Check my subjects is still 17 screens for a student in one field, and the Shortlist is over five. Both are for the redesign.

# A counsellor, not a weekly planner (Prompt 5)

## Homepage

- The headline, description, button and trust line are the ones in the brief. Six cards say how Altiora helps. The example
  week is further down, as a demonstration.
- `resume.js` reads whether a plan is saved on this device. If so, the same button says "Continue my journey". It writes
  nothing and shows nothing from the plan, because a device can be shared.

## First questions

- Six starting points (plus "Something else"), then the qualification, the year, and one last screen: interests, or the test
  for someone who came for one, and the entry year with the usual one already chosen. Nothing on it is required.
- Subjects are no longer asked before Home. A student in the last two years is offered "Choose my subjects" there.
- What they came for leads: marks for grades, a real course for universities, sample questions for a test, or finding out
  which test when they don't know. These are candidates in `counsel.js`, ranked with everything else.
- "I have a deadline coming up" is no longer offered. Saves that hold it still load and still work.

## Home

- "Your journey" comes first: year, entry year, fields, the next milestone, and a few words for each area that applies
  (`areaStates` in `counsel.js`). No percentages and no score. With nothing recorded, no areas show.
- The first step says why, how to begin, what you'll have, how long and when. The others say it in their fold.
- To make room, the phase, the summary sentence and the detail for each area moved into the folds below.
- A change note says what the change did to each area ("Academics: grades meet what can be compared (was: needs
  attention)") and opens the step it leads to. After a mark it says that one mark doesn't change predicted grades.

## Known limits

- The 60 seconds is still an estimate (about 53 to 60 seconds). No student has been timed.

# Final audit (Prompt 6)

## The first advice and what the student came for

- Checked: six starting points, four year groups, five times of year, with nothing recorded and with grades and two courses
  (240 cases). In 71, nothing in the first three steps answered what they came for, and nothing said why.
- Now, until the first step is done, their reason has a place in the first three. It never takes one from a step that has a
  date. When something else leads, the card says why and links to theirs. When there is no step for it (final exams are on, or
  applications have closed), the card says that. `cameFor` in `counsel.js`.
- Someone in Year 13 who came for a test and had saved no course was told registration "usually closes by 30 September",
  though Altiora holds the verified 21 December date for the January sitting. The test they name now brings its own official
  dates (`testDates` in `deadlines.js`), with the note that Oxford and Cambridge applicants sit in October. Dates that hold
  only for named courses are left out. No date was added.
- Between the two sittings, registration still open is no longer paired with the sitting about to be sat.

## Home on a phone

- The first button ends within a 375 by 667 screen for every student in the test, which now requires it. The journey summary
  is unchanged in content; only sizes and spacing changed, on phones.

## Things that covered other things

- The test that failed once was right. The field was under the fixed top bar or under the change note, which could cover 60%
  of the screen, and no scroll position cleared both. A student adding a second activity could meet the same thing.
- Pages now leave room for the bar and the note when they scroll or take focus. The note is at most 45% of the screen, steps
  aside while it would cover a field being filled in, and comes back afterwards.
- Tabbing through ten screens and three public pages at two sizes: 483 of 2,311 stops were hidden before, none of 2,311 now.

## The release audit

The full report is `release-readiness.md`. What changed in the code:

- `boot.js` is new and loads first. If a file is slow the page says it is opening; if one fails, or something breaks before the
  page is ready, it says so, says the saved plan is still on the device, and offers to try again. Before, the page stayed blank.
- `renew` in `timeline.js`: the same step asked for again under a new key takes the new key, so a second test score or mark
  no longer makes a second copy. `lead`: the step Home puts first is never dated after the ones beside it.
- `counsel.js`: nothing says grades are low when there are none; an emptied list gets a step to find a course; the reference,
  draft and review come before sending until three days before the deadline; a missed closing date leads once the student says
  they haven't applied. `lifecycle.js`: nobody waits to hear back from an application they said they didn't send.
- `switchSystem` in `state.js`: subjects and grades from another qualification are put aside in `profile.otherSystems` and come
  back if the student does. Before, A-Level subjects stayed in an IB plan and the advice made no sense.
- Both course searches match every word in any order, and initials such as LSE and NUS.
- During the first visit each screen starts at its heading for keyboard and screen reader users.
- Two simulated students are now said not to send their application. They were always meant not to, but it had depended on the
  order of the advice. What the tests expect of them didn't change.

## A date that has passed (Phase 4, first part)

A missed date used to become a step straight away. Now three things are settled first, in this order:

1. **Did they already apply?** Once every date that covers a course has gone, Altiora asks, and for 28 days the question takes
   the place of the first step on Home. A yes closes it. An answer given before the date had passed doesn't count.
2. **Can anything still be done?** After a "no", the first step is to ask today: the school for a school date, the university
   for its own. It says which of their courses are still open and until when. If they learn it's closed, the date isn't raised again.
3. **What else is open?** Courses whose date is still ahead keep their own steps, and an application is never suggested for a course
   that has closed. When nothing is open, another route comes first.

When every saved course has closed, Altiora also stops planning the reference, draft and final checks for them, and stops asking the
student to check their pages.

A month after the date, other work leads. After 60 days it isn't raised. A date the student set for themselves can be moved.
Rules: `missedDays` and `missedLeads` in `lifecycle.js`. Tests: `tests/missed-dates.test.mjs`, and one Year 13 plan followed across
its dates in `tests/e2e/release.e2e.mjs`.
