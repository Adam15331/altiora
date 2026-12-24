# Phase 6A final prototype revision: change log

24 December 2026. Prototype only. Nothing on the live site, in the admissions data or in saved plans has changed.

- Preview, no login: [open the prototype](https://rawcdn.githack.com/Adam15331/altiora/8892245bd0cb36eff3b26b97e73989019f114036/prototype/phase-6a/index.html). GitHack shows a notice first: choose “Open the page”
- Screens: [revision-shots](revision-shots) (13 phone, 5 desktop)
- Saved data: [migration.md](migration.md)
- Student testing: [testing-protocol.md](testing-protocol.md)
- Fields: [taxonomy.md](taxonomy.md)

## 1. What changed, by section of the instruction

| Section | Change |
| --- | --- |
| 2 Homepage | “Where could your subjects take you?” with the supporting line supplied. Check my subjects is the main action; Explore my interests and Find a course sit beside it. “Free. No account.” The two example sections are gone. |
| 3 Discovery | Ideas are ordered by relevance only. The rule of two fields per area is removed. “Closest to what you enjoy” comes first, “Less obvious” is a separate list. The order for all 14 interests and 12 pairs is fixed in a test. Choosing interests and reading ideas are two screens. All fields has its own screen with search. A returning undecided student lands on their ideas. |
| 4 Fields | Each field says what you'd study. Fields with no checked courses say so and link to official searches; the list of related degrees in their place is removed. Regulated jobs say a related degree doesn't qualify you. Medicine, law and similar fields say where they follow a first degree. Named branches say you apply to the wider degree and moving across can have its own conditions. Seven fields no longer sit under one parent. |
| 5 Check my subjects | Order: fields to explore, courses, what isn't met and why, then an optional change. Three counts: met (confirmed), to check, not met. A partly checked rule reads “look met, not fully checked” and never counts as met. Entry year is in the text. “Matters most” and “fit” are gone. |
| 6 Subject changes | No subject is ranked and no swap is suggested. Shows saved courses, then saved fields, then what is lost, opened or left to check. Says the counts are Altiora's courses only, to ask the school, and when an IB set has too few or too many Higher Levels. Saving is a separate step with Undo. |
| 7 Shortlist | Grades can be tried on the shortlist itself. Each row shows subjects, grades, tests, interview, next date, what is unchecked, and application status. Compare on a phone names both courses in full at every difference. Nearer courses must share a field and a country with the list. |
| 8 My plan | “Nothing needs you this week” appears only when Altiora has a course, a year and subjects. Otherwise it says what is missing. A passed test date shows the date, who asks for the test, what is still open and what isn't affected. It never says a course is closed. Dates read Official, Estimated, School date or Yours. |
| 9 Design | Amber means something may stop an application. Messages clear when the screen changes. Bottom bars no longer cover content. No sideways scrolling at 320px. |
| 11 Saved data | Two added keys, no version change, proven both ways. See [migration.md](migration.md). |

## 2. Known defects from the last review

| Defect | Result |
| --- | --- |
| Compare cuts course names on a phone | Fixed |
| Interests screen is long | Fixed. 4.5 phone screens became 1.4 to choose and 2.6 to read |
| Business shows industrial engineering before accounting | Fixed: business, economics, finance, accounting, marketing |
| Health shows pharmacology before nursing | Fixed: medicine, nursing, sport science, physiotherapy |
| Returning undecided student sees the homepage | Fixed |
| Subject advice shown in amber | Fixed. Plain text |
| “Keep” and “Save” | Fixed. Save a field, Save a course |
| Rows say only “Requirements” with no profile | Fixed. They show the published grades instead |
| Saved message stays after moving | Fixed |
| Homepage says 22 to check, Try a change says 20 | No longer applicable. The example is removed |
| Fields without courses look alike and thin | Partly fixed. Topics and school subjects now differ. Deeper content is deferred to editorial review |
| Discover Uni returns loose results | Deferred. The site matches any single word and has no phrase search. Each field uses its most distinctive word, and 22 fields with a broad search say so |

## 3. Decision matrix: rows that changed or needed reconciling

“Not built here” is a limit of the prototype. “Removed” is intended for production.

| Capability | Decision | In production | In this prototype |
| --- | --- | --- | --- |
| Weekly check-in | Retired (was Merge) | Removed. History stays in the file | Removed |
| Holidays, weekly time | Retired (was Simplify) | Removed. Values stay in the file | Removed |
| Imported agent suggestions | Retired | Removed | Removed |
| Suggested swap, “matters most” | Retired | Replaced by the neutral comparison | Removed |
| Related degrees for fields with no courses | Retired | Replaced by official searches | Removed |
| Grade records | Retained | Predicted and current in Profile; marks in Earlier records | Now shown. Marks can be removed, not edited |
| Calendar export | Retained | Full journey, official and own dates | Now works |
| Test scores | Retained | Earlier records | Now shown. Can be removed, not edited |
| Experiences | Retained | With the personal statement | Now add and edit |
| Your own target label | Retained | On the course | Now shown |
| Task editing | Simplified | Move, pause, done | Not built here: only done and add |
| Choosing a test sitting | Retained | On the course | Not built here |
| Interview practice | Retained | From a course that interviews | Not built here |
| Statement repetition check | Retained | Unchanged | Not built here |
| Printed summary, sharing | Retained | Unchanged, without retired steps | Not built here |
| Restore and erase | Retained | Profile | Not built here |
| Public course and university pages | Retained | Same addresses | Not built here |
| Requirement maintenance | Retained | Internal. Students never see it | Not applicable |

## 4. Measurements

390 × 844, opening screen included. Words are those on every screen passed.

| Journey | Taps | Screens | Words |
| --- | --- | --- | --- |
| First visit, three A-levels | 6 → 6 | 3 → 3 | 486 → 315 |
| Undecided, two interests | 3 → 4 | 2 → 2 | 470 → 230 |
| Drop Further Maths | 3 → 3 | 3 → 3 | 305 → **463** |
| Try A\*A\*A\*, from opening | 5 → 4 | 3 → 2 | 304 → 151 |
| Try A\*A\*A\*, from the shortlist | 4 → 3 | 2 → 1 | |
| A nearer course for BBB | 2 → 2 | 2 → 2 | 140 → **176** |
| Missed ESAT date | 1 → 1 | 1 → 1 | 102 → **118** |
| Quiet week | 0 | 1 | 41 → 31 |

**What got longer, and why.** Dropping a subject now shows each saved course before and after, subjects and grades apart, and the limits of the count. The undecided journey has one extra tap because choosing and reading are separate. The homepage went from 199 words to 66.

## 5. Checks

| Check | Result |
| --- | --- |
| Prototype journeys and accuracy, real browser | All pass |
| “Met” never claims more than the record: 3,924 assessments, 12 student profiles, 5 systems | Pass |
| Every course that moves in a subject change is listed on the right side: 12 swaps | Pass |
| Grades tried on the shortlist give the same answers once saved | Pass |
| Nearer courses share a field and country, none ruled out by subject | Pass |
| Missed-date note matches the recorded dates | Pass |
| Saves from versions 2 to 8 open and export unchanged | Pass |
| Migration forward, back and with today's live build, versions 2 to 8 | Pass |
| Accessibility, target size, text size and overflow at 320, 390 and 1280px | 0 problems |
| Assessment results against the live site, five systems | Identical |
| Repository unit tests on this branch | 609 of 613 pass. The 4 failures are site-wide scans that also read this `prototype/` folder. They failed the same way before this revision and pass on main. **They must be resolved before anything here is merged** |

## 6. Course mapping review

327 courses. 309 are listed as dedicated degrees, 19 are taught with a second subject, and 17 wider degrees hold 93 named branches. NUS and HKUST Science moved from “joint” to “wider degree” for physics and chemistry. HKUST Quantitative Finance is no longer listed as joint finance. The review read course names and existing records; it did not reopen every university page.

**Possible admissions error, live today, not changed.** Three courses tell an A-level student that Further Mathematics is required:

| Course | What was found |
| --- | --- |
| Western Computer Science | [Western's page](https://welcome.uwo.ca/what-can-i-study/undergraduate-programs/computer-science.html) asks Ontario students for Calculus and Vectors and Advanced Functions. It doesn't mention Further Mathematics. Altiora's own IB note says Higher Level maths is “not mandatory” |
| HKUST Mathematics | [The cited page](https://science.hkust.edu.hk/programs/science_group_a_program) doesn't mention A-levels or Further Mathematics in the text we could read |
| HKUST Quantitative Finance | The cited JUPAS page couldn't be opened from here. JUPAS is the route for Hong Kong DSE students |

All three carry a “verified” mark from 3 July 2026 with no quotation. The likely cause is the tag “advanced mathematics” being shown as A-level Further Mathematics. A student without it is told “not met”, which may be wrong. The other six courses with this rule are UK mathematics degrees with details checked in October 2026.

## 7. Where this differs from the instruction

- **Discover Uni precision.** Longer search terms make results worse, because the site matches any one of the words.
- **Saved-plan version.** The instruction asks for a migration. The safest one adds two keys and keeps version 8, so rolling back needs no conversion.
- **Physical phones.** Not available here. The iPhone Safari check is the first step of the testing protocol.

## 8. Limits

- Tested in Chromium at phone sizes, not on a physical phone or in Safari.
- Topics, descriptions and interest orders are general guidance written for this prototype. They need editorial approval.
- School rules, such as which subject combinations a school offers, are unknown to Altiora. It says to ask.
- No student has tested this yet.
