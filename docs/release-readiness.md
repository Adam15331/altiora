# Release readiness (Prompt 6)

> History: this describes the screens before Phase 6. The current ones are in `docs/screens.md`.

23 December 2026. The final functional audit before the independent review, five student sessions and the redesign.

## A. Summary

**Ready for Adam's review and for the independent review.** No P0 was found. Eleven P1 faults were found and fixed. Five P2 and
nine P3 findings are in `backlog.md`, not fixed.

Two things no test here can answer: whether real students understand it, and how it behaves on a real iPhone or in Safari.

What holds together: Home, My plan, Shortlist, Check my subjects, shared copies and the printed summary all read one saved
record, one course assessment and one set of advice. No page contradicted another in the runs below.

## B. Evidence

| Kind | What was done | Result |
|---|---|---|
| Automated, no browser | 430 unit tests, data validation, types, lint | All pass |
| Automated, in Chromium | 141 tests in 19 files | All pass |
| Longitudinal | 33 tests in 3 of those files: simulated students visiting for 6 to 36 months | All pass. No "nothing to do" without a reason |
| Matching | Five fixed students against all 328 course records | Identical to the live version |
| Accessibility | axe on 83 views, then the wider release sweep | See section H |
| Hidden controls | Tab through ten screens and three pages at two sizes | 0 of 2,311 stops hidden |
| Repeats under load | Navigation test 8 times, statement review 4, Home and first visit 4, four at a time | 16 of 16 pass |
| Walked through in a browser | Students A to H below, by clicking and typing, reading each screen | Faults in section C |
| Screen sizes, emulated | 360, 375, 390, 667, 768 and 1440 wide, several heights | Nothing runs off the side |
| Older saved plans | Saves and backup files made by seven older versions' own code | 22 to 66 values each, none lost |
| Source links | 535 official addresses requested; those that failed tried again | 424 open, counting 6 that had gone and were replaced. 111 refuse a script or send a bot check, so need a person |
| Estimated | Homepage to first step, reading every word, 28 starting points | 53 to 60 seconds. An estimate, not a measurement |
| Real phones, Safari, Firefox | Not done: only Chromium is available here | **Not tested** |
| Real students | Not done | **Not tested.** Use `usability-testing.md` |

### The eight students

| | Student | Outcome after the fixes |
|---|---|---|
| A | Year 10, undecided | Two small things to try first. Nothing about deadlines |
| B | Year 11, choosing subjects | Compares subject combinations, and says which subjects a course requires |
| C | Year 12, BBB, Imperial and Cambridge, 2028 | "Grades look below the offer (2027 entry)" on every page. A mock doesn't change the prediction. Better predictions change the assessment, the advice and Home |
| D | SAT 990, then 1240 | Practice stays practice; missing section scores are asked for. Choosing 13 March, then 28 August, moved registration, practice and the result each time |
| E | Year 13, deadlines | The reference and draft come before sending. A missed date leads to what is still possible. An unanswered question holds up only what depends on it |
| F | A launched software project | Taken further, not restarted |
| G | IB, Singapore, AP, HKDSE | Each on its own scale. Where grades can't be compared, it says so |
| H | Returning, with everything changed | Changes are proposed before they are made. Finished work stays |

## C. Faults found and fixed (all P1)

| What a student met | Now |
|---|---|
| A blank page while files were slow, or for good if one failed | Says it is opening, or what went wrong and that the plan is still saved, with "Try again" |
| Changed qualification: A-Level subjects stayed in an IB plan and the advice made no sense | Put aside, and back if they switch back |
| "engineering cambridge" or "lse economics" found nothing | Any order, and common initials |
| A second test score or mark made second copies of steps | One of each |
| The first step on Home was dated after the second | Never |
| "Send my application" came before the reference and the draft | After them, until three days before the deadline |
| A missed closing date, not applied: told to wait to hear back | What is still possible comes first |
| Removing every course left "nothing to do" | A step to find a course |
| No grades entered, but told no course was within their grades | Asks for grades |
| Told that a step had moved when its date was the same | Only real moves |
| Keyboard and screen reader users lost their place between the first-visit screens | Each screen starts at its heading |

Titles, the privacy introduction, the README and `llms.txt` still described a subject checker. They now describe a university
counsellor. Each fault has a permanent test, most of them in `tests/e2e/release.e2e.mjs` and `tests/weekly.test.mjs`.

Two simulated students were changed to say that they never send their application. That was always their story, but it had
depended on the order of the advice. What is expected of them is unchanged.

## D. Saved data

- One field was added (`profile.otherSystems`). Nothing was renamed or removed, and the version number is unchanged.
- Saves from versions 2 to 8 open, and restore from a backup file. They are kept in `tests/fixtures/saves` as a permanent test.
- A damaged save, or one from a newer version, is reported and never overwritten. If the browser blocks saving, the page says so.
- There is no copy anywhere but the device. Clearing the browser's data deletes the plan unless the student saved a file.

## E. Known limits

- Requirements are for 2027 entry. Most Year 12s start in 2028, so most of what they see says it isn't confirmed for their year.
- Singapore A-Levels, HKDSE and AP: grades can be compared for very few courses.
- The calendar file is a copy, not a live subscription. Altiora can't send reminders.
- Six source pages had moved or gone. Each was replaced and its facts checked again on 23 December 2026; what no official page
  confirms is now marked partly verified. 111 pages still need a person: [source-checks.md](source-checks.md).
- Safari, Firefox and physical phones are untested.

## F. For the redesign

In `backlog.md`. The three that matter most: show how well a course fits apart from how sure Altiora is; Home's first step on
the shortest phones; shorter Check my subjects and Shortlist pages.

## G. Watching students

`usability-testing.md` has five sessions, what to measure, questions for afterwards and a template to copy.

## H. Status

- Accessibility: 0 violations in the 83-view sweep, and 0 in the release sweep of the same views on a phone and a wide
  screen, with sections closed and open (332 runs). Two of those runs first failed because the sweep pressed a phone-only
  button on a wide screen; its steps were corrected and those views rerun.
- This work is a pull request until Adam merges it. It isn't on usealtiora.com until then. After merging, open the live site once
  on a real iPhone: start a new plan, save a course, close it and open it again.
- Functional work is now frozen until the independent review and the student sessions are done.
