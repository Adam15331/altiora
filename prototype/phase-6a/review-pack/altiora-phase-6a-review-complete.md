# Altiora Phase 6A: complete review

For independent review. 24 December 2026. A proposal, not an approved design. Nothing here is in production.

**Prototype:** https://rawcdn.githack.com/Adam15331/altiora/2429726d908c2f700b0eb10ab1ef71165fbd8af6/prototype/phase-6a/index.html
No login. GitHack shows a notice first: choose “Open the page”.
**Commit:** `2429726d908c2f700b0eb10ab1ef71165fbd8af6` on `claude/keen-ritchie-wti4v3`. Production is `da9c5659360913d4acca4356016325731dcd6132`.

Companion files: `altiora-taxonomy-complete.md` (all fields, interests, courses, links and codes), `screenshots/` (numbered folders, used as references below) and `altiora-phase-6a-prototype.html` (works offline).

1. [What Altiora is for](#1-what-altiora-is-for)
2. [Structure and navigation](#2-structure-and-navigation)
3. [All 57 feature decisions](#3-all-57-feature-decisions)
4. [Journeys, before and after](#4-journeys-before-and-after)
5. [Measurements](#5-measurements)
6. [Discovery](#6-discovery)
7. [Admissions accuracy](#7-admissions-accuracy)
8. [Saved plans and migration](#8-saved-plans-and-migration)
9. [Tests](#9-tests)
10. [Known problems in the prototype](#10-known-problems-in-the-prototype)
11. [Risks](#11-risks)
12. [Open decisions](#12-open-decisions)
13. [Order of work, if approved](#13-order-of-work-if-approved)
14. [How to review it](#14-how-to-review-it)

---

## 1. What Altiora is for

Free, no account, no AI needed. Students are 14 to 18. It should answer three questions:

- What could I study?
- Which courses do my subjects and grades keep open?
- What needs doing, and when?

Phase 6A tests whether a much smaller product answers these better.

## 2. Structure and navigation

**Live:** five places (Home, Plan, Explore, Universities, Progress) with 16 tabs inside them.
**Proposed:** three places with five tabs.

| Place | Contains |
| --- | --- |
| Public homepage | Three equal starts: my interests, my subjects, find a course. One subject example, one discovery example |
| **Explore** | **Interests**: pick what you enjoy, ideas, kept fields, all areas, field pages. **Subjects**: pick, see what fits, Try a change. **Courses**: search, filter, course page |
| **My shortlist** | Saved courses, application and offer on each, closer alternatives, Compare |
| **My plan** | **This week**, **Full journey**, personal statement |
| Profile (header) | Subjects, predicted grades, starting year, plan file, earlier steps and records |

Where a visit starts:

- A first visit opens the public homepage.
- A student with a saved course or step opens My plan.
- A student with subjects only opens what those subjects fit.
- A student with neither sees the homepage.

Public course, university and field pages keep their addresses. University pages have no place in the menu.

## 3. All 57 feature decisions

“Strategy document” is the consolidated Phase 6 recommendation. “Decision” is what the prototype proposes. Reviewers’ individual votes are left out, because this file is also on a public branch. Picture numbers match the screenshot folders.

| Strengthened | Retained | Simplified | Consolidated | Retired | Total |
| --- | --- | --- | --- | --- | --- |
| 10 | 13 | 13 | 10 | 11 | 57 |

Simplified means kept with a narrower job. Consolidated means its useful part moved into another screen.

| # | Feature | Strategy document | Decision | What happens | Pictures |
| --- | --- | --- | --- | --- | --- |
| 1 | Subject combinations | Invest | **Strengthened** | One screen, Try a change. Names every course ruled out, opened or left to check, saved ones first. | 07 |
| 2 | Subject rules and levels | Invest | **Strengthened** | The reason sits beside the course. Same rules as production. | 07, 09 |
| 3 | Try different grades | Invest | **Consolidated** | Merged with subject combinations. Same question, same screen. **Differs from the strategy document.** | 11 |
| 4 | Personal assessment | Invest | **Strengthened** | Subjects, grades and tests stay three separate facts. No overall score. | 09 |
| 5 | Evidence and freshness | Invest | **Strengthened** | Entry year, verification state, check date and official page on every course, always visible. | 09 |
| 6 | Saved shortlist | Invest | **Strengthened** | One line each, with reorder. “What changed since last visit” is not built. | 10 |
| 7 | Side-by-side comparison | Invest | **Strengthened** | Differences first. Shared facts folded. | 10 |
| 8 | Shortlist balance | Invest | **Strengthened** | Names a course closer to the student’s grades and what it avoids. Never adds or removes one. | 10 |
| 9 | Deadline tracking | Invest | **Strengthened** | Under This week, marked official or the student’s own. | 13, 14 |
| 10 | Test requirements | Invest | **Strengthened** | Tied to named courses. After a missed date, shows which course closed and which is open. | 13 |
| 11 | Requirement maintenance | Invest | **Retained** | Internal work. No change to what students see. | – |
| 12 | Home recommendation | Retire | **Retired** | Its one timely action leads This week. | 13 |
| 13 | Short activities | Retire | **Retired** | No longer suggested. Saved ones stay readable. | 21 |
| 14 | Opportunity directory | Retire | **Retired** | Removed from the interface. Saved records stay in the plan file. | – |
| 15 | Routine instruction pages | Retire | **Retired** | A button opens the tool or an official page. | – |
| 16 | Practice suggestions | Retire | **Retired** | Official preparation links stay with the test. | – |
| 17 | Classroom mark diary | Retire | **Retired** | No new marks collected. Old ones stay readable. | 21 |
| 18 | Lost-mark diagnosis | Retire | **Retired** | Removed from the interface. Saved records stay in the plan file. | – |
| 19 | Teacher meeting prompts | Retire | **Retired** | A real question for school can still appear. | – |
| 20 | Progress dashboard | Retire | **Retired** | Grades go to Try a change, scores to the test, drafts to My plan. | – |
| 21 | Review imported suggestions | Retire | **Retired** | Restoring a plan file stays. Accepted changes stay. | – |
| 22 | Journey summary | Merge | **Consolidated** | Year and next milestone, at the top of My plan. | 12 |
| 23 | Returning after a gap | Merge | **Consolidated** | Dates recalculate silently on return. | 19 |
| 24 | Project ideas | Merge | **Consolidated** | To become examples in field guides. Not shown in the prototype. | – |
| 25 | Weekly check-in | Merge | **Retired** | Removed outright. A question appears only when its answer changes a live decision. **Differs from the strategy document.** | 13 |
| 26 | Personal project manager | Merge | **Consolidated** | One record per experience, no recurring project tasks. | 17, 21 |
| 27 | Application stages | Merge | **Consolidated** | On each saved course. | 17 |
| 28 | References and drafts | Merge | **Consolidated** | The reference is a step. The statement stays in My plan, because one statement goes to every UK course. **Differs from the strategy document.** | 13, 17 |
| 29 | Missed deadlines | Merge | **Consolidated** | One question, then what is left. | 13 |
| 30 | Offers and replies | Merge | **Consolidated** | On each saved course. | 17 |
| 31 | First questions | Simplify | **Simplified** | Two questions before the first result. Entry year comes after, because it does not change which subjects fit. **Differs from the strategy document.** | 04 |
| 32 | Interests and strengths | Simplify | **Strengthened** | Grown into a full route: 14 interests, 121 fields. **Differs from the strategy document**, following the later instruction on discovery. | 02 |
| 33 | Field coverage totals | Simplify | **Simplified** | Below the findings on the answer page. | 05 |
| 34 | Multi-year roadmap | Simplify | **Simplified** | This week and Full journey. The 90-day view goes. | 15, 16 |
| 35 | Backward planning | Simplify | **Simplified** | Works unseen. | 15 |
| 36 | Task editing and holidays | Simplify | **Simplified** | Planned: move, pause and pin stay; holidays go. The prototype shows only Done and adding your own. | 12 |
| 37 | Outcome questions | Simplify | **Simplified** | Asked once, where it matters. | 13, 17 |
| 38 | Scores and targets | Simplify | **Simplified** | Planned under the test, practice apart from official. Not shown in the prototype. | – |
| 39 | Story bank | Simplify | **Simplified** | What you did, what changed, what you learned. | 17 |
| 40 | Statement review | Simplify | **Simplified** | Length and minimums only in the prototype. Repetition check stays in production. | 17 |
| 41 | Results and enrolment | Simplify | **Simplified** | Only for students at that stage. | 17 |
| 42 | Selective sharing | Simplify | **Simplified** | File export, under Profile. | 19 |
| 43 | Privacy and product guidance | Simplify | **Simplified** | Policies unchanged. Repeated reminders go. | – |
| 44 | Homepage and sample week | Keep | **Simplified** | Two worked examples: one subject decision, one discovery. The sample week goes. **Differs from the strategy document.** | 01 |
| 45 | Public entry points | Keep | **Retained** | A course link leads back to that course after subjects are added. | 08 |
| 46 | Field guides | Keep | **Consolidated** | In Explore. Each field ends on real courses or official searches. | 03 |
| 47 | Grade records | Keep | **Retained** | Current, predicted and final stay apart in the saved plan. Only predicted grades are shown in the prototype. | 19 |
| 48 | Course search | Keep | **Retained** | No profile needed. Also finds fields. | 08 |
| 49 | Public course pages | Keep | **Retained** | Public addresses unchanged. | – |
| 50 | University pages | Keep | **Retained** | Public only, not in the menu. | – |
| 51 | Calendar export | Keep | **Retained** | Planned inside Full journey. Not shown. | – |
| 52 | Choosing a sitting | Keep | **Retained** | Not shown. | – |
| 53 | Statement drafting | Keep | **Retained** | Removed from the interface. Saved records stay in the plan file. | 17 |
| 54 | Interview practice | Keep | **Retained** | Opened from the course that interviews. Not shown. | – |
| 55 | Profile and qualification changes | Keep | **Retained** | Removed from the interface. Saved records stay in the plan file. | 19 |
| 56 | Local data and backup | Keep | **Retained** | Export works in the prototype. Restore and erase are not shown. | 19 |
| 57 | Printed summary | Keep | **Retained** | Not shown. | – |

### What each removal touches

| Removed | Where students meet it | Code | Saved in | Tests to change |
| --- | --- | --- | --- | --- |
| Short activities | Home, Plan, field pages | `activities.js`, `counsel.js` | Plan steps, answers | 4 unit files, 5 browser files |
| Opportunity directory | Step pages | `data/opportunities.js`, `counsel.js` | Plan steps | 1 unit, 3 browser |
| Practice suggestions | Home, Plan, Progress | `counsel.js`, `progress.js` | Plan steps, test attempts | 4 unit, 4 browser |
| Mark diary and lost marks | Progress, check-in | `guide-progress.js`, `progress.js` | Mark log | 3 unit, 2 browser |
| Teacher meetings | Home, Plan | `counsel.js`, `guide-tasks.js` | Plan steps | 2 unit, 2 browser |
| Project manager | Progress, Plan | `projects.js`, `counsel.js` | Projects | 2 unit, 1 browser |
| Weekly check-in | Plan | `checkin.js` | Check-in history | 1 unit, 5 browser |
| Imported suggestions | Profile | `proposals.js` | Accepted changes stay | 1 unit, 1 browser |
| Holidays | Plan | `roadmap.js`, `timeline.js` | Time available | 3 unit, 3 browser |
| Instruction pages | Every step | `guide-tasks.js` | None | 12 browser files, the largest change |

## 4. Journeys, before and after

Same student, on a phone, from wherever Altiora opens.

### Discovery 1: I know my interests, not what to study (folders 02, 03)

- **Before:** eight taps through first questions, then up to 11 fields, all ones Altiora has courses for.
- **After:** Start with my interests, pick one or more, read the ideas. Six close fields, then up to four from other areas, then the rest. All 121 can be browsed with nothing chosen. A field page gives related school subjects, checked courses, official searches and similar fields. Keeping fields shows subjects that keep most of their courses open.

### Discovery 2: I know my subjects, not what to study (folders 04, 05, 06)

- **Before:** seven taps through first questions to a comparison of two example subject sets, in one field.
- **After:** pick a qualification and subjects. The next screen shows the subject that matters most, a possible swap, courses that fit in every area, and fields those subjects suit.

### Discovery 3: I know what I want and need universities (folder 08)

- **Before:** open the list of course pages, open a university, open its course. The student must already know the university. The same courses can be searched after first questions.
- **After:** type a subject. The matching field and every checked course appear together, from any university. The course page offers Check my subjects, then returns to that course.

### Should I drop a subject? (folder 07)

- **Before:** a count of courses for one field.
- **After:** every course ruled out or left to check, by name and reason, with saved courses first. The profile changes only if the student saves, and can be undone.

### What if my grades improve? (folder 11)

- **Before:** a count for one field.
- **After:** two more taps, but it names their saved courses and what each asks for. Grades are compared as facts, never as chances.

### My choices are too ambitious (folder 10)

- **Before:** the same suggestion, on a longer page.
- **After:** both ambitious courses stay. One closer course is offered, with its grades and what it does not need.

### I missed a test registration (folder 13)

- **Before:** four taps before the consequences are clear.
- **After:** one question. “No” shows which course closed, which is still open and until when.

### A quiet week (folder 12)

- **Before:** “Prepare for a meeting with your teacher”.
- **After:** “Nothing needs you this week”, and when to come back.

### Offers, statement and an old plan (folders 17, 21)

Decisions sit on the saved course. An old plan keeps the student’s own step. Retired ones move to Earlier steps and records and still export.

## 5. Measurements

Live routes were walked by us, so a shorter one may exist. Words are the main text of each screen as the student leaves it, including the options inside menus. Live figures were taken on 24 December on the production version named above. Proposed figures were measured again for this review.

| Journey | Taps, live → proposed | Screens | Words shown | Change in words |
| --- | --- | --- | --- | --- |
| First visit: do my subjects work? | 7 → 6 | 7 → 3 | 1,004 → 486 | −52% |
| First visit: undecided | 8 → 3 | 7 → 2 | 770 → 470 | −39% |
| Find a known subject’s course | 3 → 2, plus typing | 3 → 3 | 1,024 → 541 | −47% |
| Drop Further Maths? | 4 → 3 | 3 → 3 | 854 → 305 | −64% |
| What if I got A\*A\*A\*? | 3 → 5 | 3 → 3 | 478 → 304 | −36% |
| Find something closer to BBB | 3 → 2 | 2 → 2 | 448 → 140 | −69% |
| I missed ESAT registration | 4 → 1 | 4 → 1 | 975 → 102 | −90% |
| Open Altiora in a quiet week | 0 → 0 | 1 → 1 | 116 → 41 | −65% |

| Words on one screen | Live | Proposed |
| --- | --- | --- |
| Homepage | 358 | 199 |
| Course search, before searching | 898 | 274 |
| Shortlist, two courses | 332 | 87 |
| Plan, Year 12, quiet week | 128 | 41 |
| Year 13, test question waiting | 239 | 93 |

| Structure | Live | Proposed |
| --- | --- | --- |
| Places in the menu | 5 | 3 |
| Tabs inside those places | 16 | 5 |
| Most screens in one journey above | 7 | 3 |
| Screens, with first questions | 26 | 18 |
| Questions before the first course result | 5 | 2 |
| Kinds of step that can become a task | 82 | 28 |

Proposed screens are the 15 in the prototype plus experiences, interview practice and the printed summary.

**What got worse.** The discovery revision added words. The homepage went from 172 to 199, the subjects journey from 353 to 486 and the undecided journey from 382 to 470. With two interests chosen, the Interests screen is about 4.5 phone screens long. After “Show more” it is about 9. Trying grades takes two more taps than today.

## 6. Discovery

- 16 areas, 101 subjects, 20 specialisms, 14 interests. The full list is in the taxonomy file.
- An interest changes the order. It never removes a field.
- Interest, subjects and grades stay three separate facts on a field page. There is no combined score. Altiora does not show how competitive a course is.
- “Related school subjects” always reads “Useful background, not entry requirements”.

| What a field shows | Fields |
| --- | --- |
| Courses of its own | 34 |
| Only inside a wider degree, where the university names it | 22 |
| No checked courses; related degrees, labelled as not the same | 55 |
| Official searches and similar fields only | 10 |

65 of 121 fields (54%) have no checked course. Each says so and links to Discover Uni and, except where the subject usually follows a first degree, College Navigator.

**Correction.** An earlier message said all 327 courses were placed by hand, not by matching words. That was wrong. Home fields come from each course’s category and rules on its name. Joint degrees and 89 branches are hand-written lists. We have since read every title under its field and found none misplaced.

## 7. Admissions accuracy

The prototype loads production’s own assessment engine and data, unmodified. A fresh comparison of every course assessment, for five sample students:

| Student | Prototype branch | Production | Courses identical |
| --- | --- | --- | --- |
| A-levels | `375f3954` | `375f3954` | all 328 records |
| IB | `86b25506` | `86b25506` | all 328 records |
| Singapore A-levels | `7c40015b` | `7c40015b` | all 328 records |
| HKDSE | `8181ea11` | `8181ea11` | all 328 records |
| AP | `d684b7b4` | `d684b7b4` | all 328 records |

Each hash covers the course, its result, colour, label and explanation.

State of the subject rules for the 327 courses, inherited from production: 136 verified, 179 partial, 12 unverified. Partial or unverified rules read “to check”. Only a confirmed unmet rule reads “ruled out”.

**New advice, using existing rules.** “Chemistry instead of Psychology: 27 more would fit” did not exist before. It appears only when the student applies in two or more years, or has not given a year, and it says what would be lost. It is not offered for IB. It proposes swapping the subject that matters least for course choice, and does not know what the student enjoys or does well in.

**Entry year.** Requirements are for 2027 entry. Other years are told theirs is not checked yet.

## 8. Saved plans and migration

### What works now

- Saves from versions 2 to 8 open, survive every prototype screen and export unchanged.
- No saved record is deleted. The saved format stays at version 8.
- The prototype keeps its data under its own names (`altiora-proto-6a:`), so it cannot read or change a real plan.
- Seven students, 364 simulated weeks: no retired step reached the plan.

### What still needs building

| Gap | Work needed |
| --- | --- |
| Kept interests and fields are stored apart from the plan | An optional version 9 field, a migration, export and restore, and a line on the privacy page |
| Interests and fields students have **already saved** in the live site are kept, but the new Interests screen ignores them | Map the 11 live fields and saved interests to the new ones, so nobody starts again |
| Retired steps are filtered by the prototype, not by the shared engine | Apply one list in the advice engine, so the plan, calendar, shared copies and printed summary agree |
| A plan holds 300 steps, and retired ones still count | Leave retired ones out of the limit |
| Old addresses such as `?view=progress`, `checkin` and `applying` | Send them to My plan or My shortlist |
| Saved records with no screen in the prototype: current grades, the student’s own dream/reach/likely labels, time available, test scores | Decide where each is read and edited. All stay in the file |
| Production’s site checks reject the prototype’s pages | Expected. The branch must not be merged |

### Migration, reversible at each step

1. Classify every kind of step. Done: 28 plan, 12 in place, 42 retired. A check fails if a new kind is unsorted.
2. Filter once, in the advice engine. Reverting one file brings everything back.
3. Keep version 8. Add version 9 only for kept interests and fields.
4. Redirect old addresses. Public links stay.
5. Delete code last, one release after its screen has gone.

## 9. Tests

### Done for this review

| Test | Result |
| --- | --- |
| Course assessments, prototype branch against production | Identical, five of five |
| Production lint, types, data validation and unit tests, on a clean copy of main | 613 of 613 unit tests passed |
| Production browser tests, on a clean copy of main | 216 of 216 passed |
| Production accessibility sweep | 94 views, 0 violations |
| Live site against main: nine key files, including the engine and all requirement data | Identical |
| Prototype browser checks | 27 of 27 passed |
| Taxonomy checks | All passed |
| Prototype accessibility, overflow, target size and text size, at 320, 390 and 1280 pixels | 84 views, 0 problems |
| Public preview, phone and desktop sizes: homepage, picking subjects, result, refresh, changing student | Works, no errors |
| Every step pictured, phone and desktop | 158 captures, no page errors, no sideways scrolling |

The single-file prototype passed the same 27 checks with no network when it was built, earlier on 24 December. The prototype has not changed since.

### Not done

- **No student has used it.** Nothing here shows that students understand it or come back.
- No physical phone. Phone results are Chromium at phone sizes.
- No Safari or Firefox. Only Chromium is available here.
- No screen reader used by a person. The accessibility checks are automated.
- No teacher or counsellor has read the field descriptions, interests or related subjects.
- No slow-network test of this revision. The prototype loads all course data at once; production should not.
- Not in the prototype, so not tested: interview practice, printed summary, calendar file, choosing a sitting, practice scores, restoring or erasing a plan, sharing, moving or pausing steps, what changed since the last visit.

## 10. Known problems in the prototype

Found while preparing this review. Not fixed, because this request excluded further design work.

| Problem | Where |
| --- | --- |
| On a phone, course names in Compare are cut to “Cambr…” and “Imperi…” | 10, step 3 |
| The Interests screen is long on a phone, and grows as more is kept or shown | 02 |
| “Business and money” shows industrial engineering and construction before accounting and marketing. The first list takes at most two fields per area | Taxonomy, section 2 |
| “Health, sport and the body” shows pharmacology and veterinary medicine before nursing, for the same reason | Taxonomy, section 2 |
| A returning undecided student with no subjects sees the public homepage again, not their interests | 20 |
| “Gives subject advice, not a rule” is amber, though nothing is wrong | 09, step 5 |
| Students “Keep” a field but “Save” a course. Two words for similar actions | 02, 08 |
| With no profile, every course row says only “Requirements” | 08, step 1 |
| The saved message stays on screen after moving to another page | 10, step 3 |
| The homepage example says 22 courses to check. Try a change can say 20 for the same subjects. Both are right: the second student’s predicted grades already left two Oxford courses to check. Nothing explains it | 01, 07 |
| Many fields without courses look alike and thin | 03 |
| Discover Uni matches single words, so a few searches return loosely related courses | Taxonomy, section 7 |

## 11. Risks

| Risk | What we would do |
| --- | --- |
| Fewer reasons to return each week | Lead with dates and decisions. Ask students, do not add tasks |
| A count is read as a chance of an offer | Counts say “fit your subjects”. Grades are facts beside them |
| “Ruled out” is wrong because our rule is wrong | Only confirmed unmet rules count. Everything else reads “to check”, with the source beside it |
| A swap suggestion pushes a student off a subject they love | Always name what is lost. Decide whether to keep the feature at all |
| Students miss something removed | Records stay one tap from Profile. The change can be reverted |
| Discovery outgrows our data | Say so on every field and link to official searches |
| Interest links steer students badly | They only change order. Test with students, and have a counsellor read them |
| Outside links change or break | Recheck them on a schedule |
| Tests are deleted with the features they guard | Matching, saved-data and date tests stay. Assessments must be identical before and after each step |

## 12. Open decisions

| # | Question | Recommendation | Why it needs a person |
| --- | --- | --- | --- |
| 1 | Approve the 16 areas and 121 fields? | Yes, after a teacher or counsellor reads them | Editorial. No official source sets interests or similar fields |
| 2 | Fourteen interests, or the eleven suggested? | Fourteen. With eleven, 15 fields had no interest leading mainly to them | Three more choices on a phone |
| 3 | Three equal homepage buttons? | Yes | Breaks the rule of one main button per screen |
| 4 | Link out to official searches? | Yes | Students leave Altiora for sites we do not control |
| 5 | Save kept interests and fields in the plan? | Yes, when built | Changes what is stored, so the privacy page must say so |
| 6 | Suggest subject swaps? | Yes, only two or more years ahead, naming what is lost | New advice |
| 7 | Are quiet weeks acceptable? | Yes | Honest, but may mean fewer visits |
| 8 | Does sharing stay? | Keep file export. Remove importing suggestions | Reviewers disagreed |
| 9 | Does the calendar file stay? | Yes, in Full journey | Reviewers disagreed |
| 10 | Do holidays and weekly minutes go? | Yes. Few steps are left to schedule around | Reviewers disagreed |
| 11 | Show returning students what changed? | Later | Adds saved data |
| 12 | Which problems in section 10 must be fixed before building? | Compare on a phone, saved interests carrying over, and the length of the Interests screen | Sets the scope of the next round |

## 13. Order of work, if approved

Separate pull requests. Each can ship, or be reverted, alone.

1. Filter retired steps and add the check. No visible redesign.
2. Three-place menu. My plan replaces Home.
3. Check my subjects, the answer and Try a change.
4. Interests and fields, once approved.
5. Shortlist with applications and offers.
6. This week and Full journey.
7. Remove unused code, one release later.

**Before any of it:** five students, on their own phones, without help. Two undecided, one choosing subjects, one with ambitious courses, one applying. At least one on an iPhone in Safari. Record the time until they can explain one useful consequence, the first wrong turn and any uncertainty they missed. A confident wrong answer stops the release.

## 14. How to review it

The strip at the top is a review tool, not part of the design. It picks a made-up student and a date. No real student data is used.

| Student | Try | Look for |
| --- | --- | --- |
| First visit | Start with my interests | Are the ideas useful, and any surprising? |
| Year 10, undecided | Explore, Interests | Can a 14-year-old act on this? |
| Year 11, choosing subjects | Explore | Is the swap advice fair? |
| Year 12, dropping a subject? | Opens on the change | Are the consequences clear? |
| Year 12, aiming high on BBB | My shortlist, Try other grades | Honest without discouraging? |
| Year 13, back after a test date | Answer No | Is it clear what is still open? |
| Year 13, offers coming in | My shortlist, My plan | Is the next step right? |
| An old plan, full of retired tasks | My plan, Earlier steps and records | Has anything been lost? |

Questions worth challenging:

- Is 121 fields useful, or too many, when 65 have no checked course?
- Does the smaller plan still give a reason to return?
- Has anything students rely on been removed?
- Which words could still go?

## 15. Screenshots

Real captures of the prototype at commit `2429726`, with made-up students. Each step has a phone picture (390 pixels wide) and a desktop one (1280). They show the whole page, so the menu sits at the very bottom. The review strip is hidden.

| Folder | Journey | Pictures | Steps |
| --- | --- | --- | --- |
| `00-first-screens-phone` | Exactly what a phone shows before scrolling | 14 | homepage, no interests chosen, field without checked courses, kept fields and subjects that suit, subjects picked, what they fit, drop further maths, search mechanical, course no profile, two ambitious courses, try three a stars, quiet week, did you register, year 12 full journey |
| `01-homepage` | Homepage | 4 | homepage, dropping further maths example |
| `02-interests` | Interest-based discovery | 16 | start home, no interests chosen, two interests chosen, all matching ideas, one area open, field without checked courses, field kept and similar field, kept fields and subjects that suit |
| `03-interests-other-fields` | Four more field pages | 8 | field inside a wider degree, field microbiology no courses, field medicine with courses, specialism computational linguistics |
| `04-subjects-discovery` | Subject-based discovery | 14 | start home, choose qualification, subjects picked, what they fit, ideas from subjects, field from subjects, kept |
| `05-check-my-subjects` | Check my subjects, A-levels | 4 | year 11 subjects, year 11 answer |
| `06-check-ib` | Check my subjects, IB | 6 | ib empty, ib picked, ib answer |
| `07-compare-subjects` | Subject combinations | 12 | shortlist before, try a change, drop further maths, drop economics instead, add chemistry, reset |
| `08-courses` | Course search and details, no profile | 14 | all courses no profile, search mechanical, nothing found, field filter, course no profile, check against course, answer leads with that course |
| `09-courses-with-profile` | Course search and details, with a profile | 10 | courses with profile, fits me, course above grades, course hong kong, course us no set grades |
| `10-shortlist` | Shortlist and Compare | 6 | two ambitious courses, closer course saved, compare two |
| `11-grades` | Grade improvement | 12 | before, try bbb, try aaa, try three a stars, saved to profile, undone |
| `12-week-year-12` | This week, Year 12 | 4 | quiet week, own date added |
| `13-week-year-13` | This week, Year 13, missed registration | 6 | did you register, missed registration, shortlist after missing |
| `14-week-registered` | This week, Year 13, registered | 2 | registered |
| `15-timeline` | Full journey, Year 12 | 2 | year 12 full journey |
| `16-timeline-year-13` | Full journey, Year 13 | 2 | year 13 full journey |
| `17-offers` | Offers and personal statement | 10 | offers on shortlist, course with decision, week while waiting, full journey with offers, personal statement |
| `18-empty` | Empty states | 10 | shortlist empty, plan empty, full journey empty, profile empty, answer with no subjects |
| `19-returning` | Returning, with a plan | 8 | year 12 opens on plan, public homepage when returning, explore when returning, profile |
| `20-returning-undecided` | Returning, undecided | 4 | year 10 opens, year 10 interests |
| `21-returning-old-plan` | Returning, with an old plan | 4 | old plan week, earlier steps and records |
| `before-live-site` | The live site today, for comparison | 26 | applying y13, check y12, compare y12, explore y12, first question, home public, home y12, home y13, plan y12, progress y12, shortlist y12, timeline y12, whatif y12 |
