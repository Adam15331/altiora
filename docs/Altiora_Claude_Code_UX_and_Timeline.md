# Altiora | Build a student’s weekly counselling experience

Claude Code implementation pack • 22 December 2026 • Follow-up to the 7 December brief

## Start here

Put this file in the Altiora repository. Paste the following into Claude Code. For smaller sessions, replace “all prompts” with one numbered prompt and keep the shared requirements in force.

```text
Read Altiora_Claude_Code_UX_and_Timeline.md in full and follow the repository instructions. Execute all prompts in order, starting with an audit, then implement, run and verify the changes. Treat this as a product redesign. Make actual changes in the working tree. A proposal, visual mock-up or new dashboard alone is insufficient. Show the before/after student journey, test the two engineering scenarios first and keep the app working after every increment. Maintain a concise implementation log with verified results and remaining gaps so the next session can resume. Preserve existing user work. Do not publish, push, add external services or change production settings. Proceed through reversible local changes without waiting for approval. If blocked, document the exact issue and complete independent work.
```

## Shared product requirements

Adam owns the product. The intended user is a student aged 14–18 who may have no counsellor. Within one minute of opening Altiora they should know what matters most, why, what to do this week, when to do it and what can wait. A week later they should see what changed.

Prioritise the standalone experience. Keep the site free, static, local-first and usable without an agent. Retain existing links, guides, course comparison, shortlist, story bank, statement tools, interviews, calendar, backup/restore and optional sharing. Keep private text private. No new tracking, accounts, chatbot, model calls, live agent connection or server. Defer those decisions until the core flow works. Preserve the earlier brief’s safeguards. This document takes precedence for UX and sequencing.

Every student-facing claim must distinguish an official fact, a student entry, an Altiora suggestion and an unknown. Show source, applicable intake and last check beside consequential facts. No invented admissions thresholds, dates, chances, achievement quotas or predicted grades. Use synthetic profiles for testing.

### The two failures this release must fix

Reproduce the December review with a fixed clock of 22 December 2026, Year 12, intended entry 2028, Maths / Further Maths / Physics, predicted BBB. Freeze fixtures to avoid later source changes invalidating the regression. Also run against current data and explain differences.

| Test | Observed in December | Required outcome |
|---|---|---|
| Imperial Electrical & Electronic Engineering alone, partly verified data | Course search showed a large apparent grade gap. Home could not rank anything. The plan was empty. | Offer an official-source check, a teacher review and a shortlist comparison. Explain what remains uncertain. Do not state ineligibility. |
| Add Cambridge Engineering, ESAT verified for an earlier cycle | The entire 90-day plan became six ESAT tasks. | Keep academic development and shortlist balance visible. Treat the earlier test rule as a reason to check applicability. Include proportionate preparation if appropriate. No invented sitting or registration date. |

These symptoms came from the live UI. Verify their causes in code. The goal is useful guidance under uncertainty. **Keep strict verification for facts and allow useful low-risk actions when facts are missing.**

## Prompt 1 | Audit the journeys and establish the baseline

Inspect routes, UI state, navigation, source records, matching, rankings, plan templates, grade types, test tracking, calendar generation, device storage, migrations, sharing schemas and tests. Read the deployed “How it works” and privacy copy in the repository. Identify where the same student gets conflicting messages across search, shortlist, Home and This month.

Run the site locally. Capture desktop and phone views for fresh, returning and incomplete profiles. Record the clicks from onboarding to first useful action, then from a saved course to the updated plan. Identify hidden controls, dead ends, duplicate lists, overwritten dates and lost edits. Trace both engineering cases from source fields to rendered output. Separate missing coverage from rejected data, eligibility logic and display issues.

Write a short map of current modules to proposed changes and add regression fixtures. Use the existing stack and test tooling. Preserve uncommitted work. Implement the following prompts against the actual codebase, adapting names as needed.

## Prompt 2 | Redesign the flow before adding more features

Rebuild the journey around decisions students make. Remove the need to understand Altiora’s internal stages to find a tool. Use this navigation as the starting design.

| Destination | What belongs there |
|---|---|
| Home | This week, next action, changed priorities, nearest deadlines, check-in |
| My plan | One timeline, calendar, completed steps and longer-term milestones |
| Explore | Interests, field guides, subject choices and trade-offs |
| Universities | Search, comparison, saved targets, balance and requirements |
| My progress | Grades, tests, projects, feedback and story evidence |
| Applications | References, statements, interviews, applications and decisions |

Keep a clearly labelled **Profile** control visible for year, intake, qualification, availability, preferences, backup and sharing. Use a compact mobile menu with Home and My plan always reachable. Keep deep links and browser back/forward predictable. Merge “This month” into My plan and preserve old routes. Map all existing tools to a new home before retiring any navigation.

**First visit**

1. Show a real example of a personalised week on the landing page. Suggested headline “What should I work on this week?” Main action “Build my plan”. Keep “Browse courses” immediately available.
2. Ask what decision brought the student here, then qualification, year and intended entry. Suggest an intake where defensible, show it explicitly and let the student change it or choose unsure. Allow gap years and multiple intakes.
3. Ask only what the next recommendation needs. Accept unknowns, no grades and no shortlist. Offer a quick route for applicants facing an urgent deadline.
4. Land on a useful Home with one doable action. Ask for more context when it changes advice. After saving a course, show exactly what it changed and give a direct “View my updated plan” action. No reload required.

**Returning visit**

Make Home the default on a normal return. Respect intentional deep links. Above the fold show one sentence assessing the situation, the highest-value action, its reason, duration, target date and a button that opens the actual task. Surface imminent hard deadlines even when unrelated work ranks higher. Below that show up to two more priorities, what can wait, changes since last review and the next check-in. Keep detailed scores and methodology behind “Why?”. Omit empty cards.

Example for the Imperial fixture, adapted to actual data

> Your preferred course looks ambitious at BBB. Some details still need checking for your entry year. This week, bring your last two assessments to your teacher and agree which topic to improve first.
>
> **Prepare my teacher meeting · 15 min** opens a short editable agenda with a place to record feedback and a follow-up date.

Use direct language, short headings, restrained colour, clear hierarchy, visible keyboard focus, labelled inputs, accessible status text and touch-friendly controls. Avoid a wall of cards or a task list full of navigation instructions. Test at 360, 390, 768 and 1440 px. Make the main action obvious at phone width.

**Pass when** a new student gets useful guidance without choosing a university, and a returning student can reach Home, edit grades or open the plan without hunting through a qualification menu.

## Prompt 3 | Make time the organising principle

Implement one shared timeline model. Every view, recommendation, export and check-in must read from it. Reuse existing storage and stable IDs. Separate externally fixed events, suggested preparation steps and personal commitments. A task can reference several courses or deadlines.

### Time model

Track the student’s school year, intended intake per application, application cycle, destination, qualification, local time zone, availability and optional exam/holiday blocks. Do not infer intake solely from age or silently promote school year in January. Ask for confirmation at transitions.

For each milestone record stable ID, kind, owner, course/application links, dependencies, status, source and verification, applicable cycle, checked date, precision, opening and closing dates where supplied, original time zone and exact time only if published. Keep a personal target separate from the external date. For tasks also store estimated effort, planned date, review date, completion, blocker, origin and whether the student edited or pinned it.

| Date type | Behaviour |
|---|---|
| Confirmed official date for this intake | Show source and countdown. Preserve original time and display local equivalent where known. Never move it automatically. |
| Official window | Show the interval. Only use a boundary as a cutoff if explicitly described that way. |
| School deadline or personal date | Label who entered it. A school deadline can drive preparation earlier while the university deadline remains visible. |
| Historical, typical, conflicting or unpublished | Explain uncertainty. Link to the official source. Schedule a suggested recheck, never a fictional official date or countdown. |
| Altiora preparation target | Label suggested, editable and distinct from the deadline. Explain the lead time. |

### Views and scheduling

- Home shows this week and nearest material deadlines. My plan opens on **This week**, with **30 days**, **90 days** and **To enrolment** views of the same records. Use a chronological agenda with expandable months. Show a compact calendar option and filters for applications, tests, academics and projects. Keep undated checks visible.
- Model the full sequence from subject decisions through predicted grades, tests, references, applications, interviews, offers, final results and enrolment where relevant. Show only relevant stages. Separate test registration, booking, sitting, results and score submission. Track multiple countries and application routes independently.
- Work backwards from the earliest relevant binding constraint. Generate dependencies and suggested lead times from editable, documented templates. Schedule forward from today for goals without a confirmed anchor. Deduplicate shared tests and count a shared task’s time once.
- Respect weekly capacity, blocked weeks, completed work and pinned dates. Show planned minutes versus available minutes. If the work cannot fit, show the conflict, suggest what to defer and identify whom to contact. Never compress a full programme into the remaining days or silently shift a deadline.
- Recompute on opening, day change, grade/test update, target addition/removal, check-in, changed source data and intake change. Keep stable IDs. Preview material schedule changes, explain old versus new and allow undo. Keep completed history. Never roll unfinished tasks forward indefinitely.
- Treat overdue personal tasks differently from expired external deadlines. For a missed official date, show the original source and suggest checking remaining options promptly. Never assume an extension. For changed verified dates, flag the change, list affected tasks and prompt calendar refresh.
- Export selected confirmed dates, personal commitments and opt-in preparation reminders as clearly differentiated calendar events. Use stable UIDs, revisions, correct all-day/time-zone semantics and deduplication. Do not export guesses as deadlines. State that downloaded calendars are snapshots. Explain re-export and possible duplicate handling. No promise of background monitoring, live sync or notifications from a closed static site.

**Worked scheduling test** • Synthetic dates only. School submission 10 October, external submission 15 October. Suggested lead times relative to the school date are 28 days for requesting a reference, 14 for a draft and 7 for review. Expect 12 September, 26 September and 3 October respectively. If the student starts on 30 September, show the missed preparation steps, offer a compressed feasible plan and retain both submission dates. If the external date is unknown, keep the school date and add a separate verification task.

**Pass when** dates agree across all views, a 2027 rule never becomes a confirmed 2028 deadline, an undated student still has a useful week, and a changed date or missed task produces an understandable revision.

## Prompt 4 | Broaden the counselling logic

Build a deterministic, independently tested recommendation engine. Reuse existing ranking where it helps. Separate the confidence of an admissions claim from the usefulness of the proposed action. Missing facts should trigger a check or a reversible development step. Never lower the threshold for publishing an official requirement.

Assess six areas separately without a composite readiness score. Each can show a strength, concern, missing information, next action and evidence of progress.

| Area | Example action and completion evidence |
|---|---|
| Academics | Compare two marked assessments, identify an error pattern and record a teacher-agreed next target |
| Tests | Complete an official practice set and record the weakest topic |
| Exploration | Compare two fields through short practical exercises and record which activity was more engaging |
| Projects | Test an existing prototype with independent users and document one resulting change |
| University strategy | Compare two courses with different academic demands and save a reason for each |
| Applications | Request a reference by a personal target and record whether it was confirmed |

Generate candidates from these areas plus deadlines and student constraints. Rank by consequence, time left after preparation, prerequisites, impact across goals, reversibility and workload. Always surface imminent hard dates and blockers separately. Group repetitive tasks under one priority. Prefer a mix of actions when several concerns matter. Do not force three. A single genuinely urgent issue may dominate.

For every action show why now, affected goals, confidence, what to do, effort, target, completion evidence and what would change the recommendation. Include “Start”, “Done”, “Move”, “Not relevant” and “I need help” with meaningful consequences. Offer a smaller first step for blocked students. Respect dismissals. Show what can wait and why.

Improve university strategy. Distinguish subject eligibility, grade gap, missing evidence and selectivity. Never equate meeting grades with admission. Where a list is too ambitious, suggest relevant alternatives from the actual dataset, explain the trade-offs and give a one-click comparison. If no suitable alternatives exist, explain the coverage limit and show what to research. Preserve ambitions. Avoid declaring an option impossible from an internal assessment. Let students preview the impact of dropping a subject or improving a grade without changing their saved record.

**Pass when** a student with no targets, one partly verified target, or all requirements met still gets an appropriate next action or an honest reason to wait. Neither engineering fixture may produce a blank plan or a test-only plan.

## Prompt 5 | Make learning and progress observable

Add dated histories for internal assessments, working grades, predictions, personal targets and final grades. Keep them distinct. Preserve original scales and existing records. Show comparable trends only. Ask for teacher feedback and an agreed next review. Use a short diagnostic for difficulties such as concepts, application, timing or exam technique. Link each answer to a different practical next step.

Extend test plans to support optional practice and official attempts, date, test version, section scores, weak domains, target, sitting and follow-up. Keep test status separate from preparation progress. Support SAT, ACT, ESAT, TMUA, UCAT and LNAT using verified test-specific structures and official resource links. If a format or policy is unclear, record notes and a source check instead of assuming a scoring scale. Do not hard-code expiry-prone policies. Support other existing tests without regression.

Test a synthetic SAT history of 990 then 1240. Show +250, ask for missing section scores, avoid guessing which section improved and recommend reviewing mistakes before another timed attempt. If school exams are imminent, offer to defer non-urgent practice. If all US targets disappear, check remaining reasons for the SAT before proposing to pause tasks. Preserve results.

Extend the story bank into guided development. Reuse logged work. For Engineering, Computing, Economics, Medicine, Law and Architecture, provide age-appropriate, low-cost activities with effort, output and reflection. Allow exploration, a first attempt, independent feedback, iteration and evidence. A student already building a website should be prompted to observe a user, fix a problem and document the outcome before starting another project. Let them move a completed reflection into their story bank with consent. Avoid fabricated impact or admissions promises.

**Pass when** entering a grade, a test attempt or project feedback changes the next action where relevant and visibly explains why. Retain qualification-specific treatment of IB, AP, Singapore A-Level and HK DSE.

## Prompt 6 | Build the weekly check-in and return experience

Offer a skippable check-in after seven days or on demand. Keep it under two minutes. Pre-fill known progress. Ask what was completed, what changed, what got in the way, how much time is available and whether priorities changed. Ask follow-ups only when they influence the plan.

Show a proposed revision grouped into kept, added, moved and paused items. Explain the trade-off in plain language. Apply only approved changes. Protect student edits and completed work. Distinguish “last visit” from “last reviewed”. Let the student undo the latest revision.

Test these transitions.

- One hour available instead of four. Reduce work and explain what waits.
- Three missed weeks. Offer a small restart, surface urgent dates and avoid a backlog dump.
- Physics improves from C to B. Recognise progress without assuming the prediction changed. Retain or lower priority based on remaining evidence.
- A target is removed. Retain shared tests still needed elsewhere.
- Student changes entry year. Reassess applicability, preserve history and separate obsolete milestones.
- A task is ticked complete without an outcome. Offer a brief reflection when useful. Do not infer academic improvement from a tick.

After approval, show the updated week and next check-in. Make it possible to add that check-in to an external calendar. The local site reviews changes when opened. Existing assistant handoffs remain optional snapshots.

## Prompt 7 | Verify, simplify and prepare the handover

Run the repository’s normal build and test suite. Add deterministic unit tests for ranking, dates, time zones, leap years, school versus external deadlines, collisions, missing data and repeated recalculation. Add end-to-end tests across onboarding, editing, plan generation, refresh, review, undo, calendar export and backup/restore.

Test old local records and backup files before migration. Validate new records before replacing anything, preserve recovery data and never wipe state on error. Show a persistent warning and backup action if browser storage is unavailable. Preserve sharing defaults, strict proposal validation, conflict detection and student approval. Newly added histories, constraints and reflections must not automatically enter shared files or analytics.

Run the following student journeys on desktop and mobile without an agent. Record actual output, expected output, timing and pass/fail for each.

| Student | Minimum useful outcome |
|---|---|
| 14, undecided | Try one concrete exploration exercise and know when to reflect |
| Choosing A-levels | Compare combinations and see specific options at risk before saving |
| Year 12, BBB, Imperial then Cambridge | Pass both original regressions |
| US applicant with 1240 SAT practice | See a targeted diagnostic and next review without a fabricated admissions target |
| Strong grades, little experience | Choose an accessible subject-related activity |
| No shortlist or predictions | Receive useful guidance without fake inputs |
| Overloaded during mocks | Get a smaller feasible week with explicit trade-offs |
| Applying across countries | See distinct registration, school, test and application dates with uncertainty visible |

Check keyboard and screen-reader navigation, text zoom, back behaviour, touch targets, contrast, narrow-screen overflow and broken links. Verify that user data stays local. Update “How it works”, privacy, accessibility and homepage claims to match actual behaviour. Derive course and page counts from their respective canonical data and explain differences.

Return a concise handover with changed files, test commands and results, screenshots, before/after outputs for both engineering cases, migration and rollback steps, known limits, and the next three highest-value improvements. Distinguish automated checks from real student testing. Do not claim deployment.

## Release order and student validation

1. **First reviewable build** — Prompts 1–4. Demonstrate a working mobile flow from first visit to a useful dated week. Fix the engineering regressions before expanding scope.
2. **Second build** — Prompts 5–6. Demonstrate how the same plan changes a week later when grades, available time or goals change.
3. **Release candidate** — Prompt 7. Resolve data-loss risks, false official dates and contradictory recommendations before release. Keep any unresolved limits visible.

For Adam’s first usability test, invite five students with different levels of certainty. Give no tour. Ask them to find their next action, explain why it matters, identify which date is binding, change their available time and return to their revised plan. Observe where they hesitate. Ask what they would do differently this week and why they would return. A suggested initial target is four out of five independently finding and explaining their next action within one minute, with nobody mistaking a suggested target for an official deadline. Treat this as an early usability signal, not statistical proof.

## Resume prompt for a new Claude Code session

```text
Read Altiora_Claude_Code_UX_and_Timeline.md and the implementation log. Inspect the current diff and run the relevant checks. Identify the earliest unmet acceptance condition, then continue from there through the remaining prompts. Preserve verified functionality and existing student data. Report what actually works, what was tested and what remains. Do not deploy.
```
