# Implementation log: the weekly counselling experience

Brief: `docs/Altiora_Claude_Code_UX_and_Timeline.md` (the "pack"). Read both, inspect
the diff, run the checks, then continue from the first unmet item below.
Nothing here is pushed or deployed unless Hosam asks.

## Status

| Prompt | State |
|---|---|
| 1 Audit and baseline | Done |
| 2 Flow and navigation | Not started |
| 3 Timeline | Not started |
| 4 Counselling logic | Not started |
| 5 Learning and progress | Not started |
| 6 Weekly check-in | Not started |
| 7 Verify and hand over | Not started |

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
| My plan | `timeline` (`month` now opens it), `task` |
| Explore | `strengths`, `plan` (Subject Planner), `field-overview` |
| Universities | `check`, `reverse`, `shortlist` |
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
| `guide-ui.js` | Browser only: Home, My plan, tasks, My progress, check-in |

`priorities.js` still ranks gaps against verified requirements. `counsel.js`
builds on it. `checkStatusFor` and the requirement data are not touched.

## Decisions

- An official claim and a useful action have separate confidence. A partly
  checked row never gives a verdict. It can lead to "check this" or to
  ordinary schoolwork.
- Requirements are for 2027 entry. For any other entry year every one of them
  is "from an earlier year", and the first step is to check it still applies.
- Suggestions keep the date they were first given. They don't roll forward.
