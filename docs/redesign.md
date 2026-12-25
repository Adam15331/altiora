# The redesign, phase by phase

> History: this describes the screens before Phase 6. The current ones are in `docs/screens.md`.

The approved direction: ivory paper, forest serif headings, one filled action per screen, the river panorama. It
moves over one phase at a time, and each phase is reviewed on its own. Advice, requirements, saved plans and routes
don't change.

| Phase | Screens | State |
|---|---|---|
| 1 | Shared foundation, public homepage | Approved |
| 2 | First questions, navigation, Home | Approved |
| 3 | Explore and Universities | Approved |
| 4, part A | My plan and each step's page | In review |
| 4, part B | Progress, the check-in, applying, your story and interviews | Not started |
| 5 | Everything else, including the generated pages | Not started |

## How it fits together

- **`tokens.css`**, the `--alt-*` set: every value a migrated screen uses. The older `--ce-*` and `--color-*` sets
  serve the other screens until they move, and go when nothing uses them.
- **`design.css`**: the shared parts. Every rule needs an `alt-` class, so it can't restyle a screen that hasn't moved.
- **`images/campus-*`**: made from the master artwork by `scripts/build-artwork.py`. The master isn't in this
  repository. If the art changes, give the files new names: they carry no `?v=`.
- **Type:** Georgia for headings and Helvetica Neue or Arial for reading, from the student's own device. Android has
  no Georgia and uses its own serif.
- **Temporary:** the "Forms and cards from the older pages" block in `design.css` gives the shared forms the new colours and
  type. My progress and Your profile use the same forms, so it goes when they move over.
- **Short copy:** each piece of advice in `counsel.js` has a `why` (said in full on its own page) and a `short` (one
  sentence, on Home). Button words come from `LABELS` there: a few words, never minutes or dates.

## Before phase 1 (commit `739b7bb`)

- Pages were drawn in Bricolage Grotesque, Hanken Grotesk and Space Mono from `/fonts`. `tokens.css` also names Lora,
  Plus Jakarta Sans and JetBrains Mono, which the site doesn't ship. `styles.css` names them early and overrides most
  of them later.
- No page loads `tokens/*.css`. Its colours and fonts match nothing on screen.
- `index.html` and `app.html` are written by hand, with marked blocks filled in by the generators. `courses/`,
  `universities/`, `fields/`, the information pages and `404.html` are generated, and take their logo from `app.html`.

| Homepage, lab measurements in Chromium | Before | After |
|---|---|---|
| Download at 390 × 844 | 145 KB | 130 KB |
| Download at 1440 × 900 | 145 KB | 279 KB |
| Largest paint at 390 × 844, slow 4G and a slow phone | 0.8 s | 1.0 s |
| Layout shift, worst size | 0.016 | 0 |
| Smallest text | 12 px | 14 px |
| Main button height | 42 px | 58 px |

## Phase 2: the first questions, navigation and Home

- **Navigation:** five places (Home, Plan, Explore, Universities, Progress) in the top bar, or in a bar at the bottom up
  to 810px. Profile stays in the header. Applications is a page inside Plan and inside Universities. The About panel
  inside Altiora is gone: its text is in the footer and on the homepage.
- **First questions:** one at a time, "Step n of 4". Back keeps every answer. A student with no direction isn't asked
  for a subject, only for an entry year.
- **Home, in order:** year and entry year, a date that is close, the one thing to do, what changed, a question if there
  is one, what follows, dates, where they stand, then two folds.
- **Said once the step is open, not on Home:** how to start, what they'll have at the end, the full reason, how sure
  Altiora is, and its sources.
- **Going back** puts the focus on what was pressed to leave, or on the heading if that has gone.

Home at 375 × 667, in Chromium, for 17 made-up students (`#panel-home` and the bars, folds closed):

| | Before (`2a613df`) | After |
|---|---|---|
| Words on show, all 17 | 3,857 | 2,038 (47% fewer) |
| Words on show, each student | 160 to 343 | 77 to 188 (38% to 60% fewer) |
| Main button ends at, 360 to 390 wide | 441 to 1,102px | 361 to 485px |
| Controls under 44px tall, each student | 7 to 15 | 0 |

The two under 40% are a student with a date three days away (38%) and one back after ten months (39%). What is left there
is the date, what passed, and a question whose answer changes the plan.

## Phase 3: Explore and Universities

`discover.js` draws every screen here: Explore, a field's page, Compare subjects, Try grades, All courses, Saved and
Compare courses. The comparisons themselves are the existing ones (`course-assessment.js`, `target-comparison.js`,
`requirements-view.js`). `main.js` keeps the grade editor and a course's requirements and sources.

**A button opens the tool it names.** Every recommendation is one of three kinds:

| Kind | What the button does | Steps |
|---|---|---|
| A. Done in Altiora | Opens the tool, with the step in a bar above it (Notes and tips). Mark done is in the bar, or below the result where there is one to read first (`AFTER`) | Compare subjects, find courses, compare courses, settle the list, compare offers, interview practice, story bank, notes, the statement and its review, reference notes, marks, term review, projects, test results |
| B. Done elsewhere | Opens the step's page: how to start, what to have at the end, links | Checking an official page, asking school, exam timetables, activities, opportunities, decisions |
| C. Something is missing | Asks for that one thing where it is needed, then opens the tool | Subjects, predicted grades, qualification |

`DIRECT` in `guide-tasks.js` is the list for A and C. Opening a tool marks a step started, never done.

- **Qualification** can be "Not sure yet". It is asked for on the first page that can't work without it, and the student
  carries on there. A student with no year is still asked both.
- **Compare subjects** starts from two combinations made from what the field's published requirements name, or from the
  student's own subjects. The result comes first, then Mark done, then the subjects to change. See "Saying what is known"
  below. Nothing is saved until "Change my subjects".
- **A course row** keeps four things apart: grades against the offer (the only coloured line), subjects, what else is
  needed, and which entry year was checked. The last is always grey: it says how sure Altiora is, not how well the
  course fits.
- **All courses** opens on the student's own field and lists what is nearest their grades first. Filters, search
  and place are kept on the way back. Saved courses are marked, not listed twice.
- **Compare courses** says what is different first, and what is the same once. A list on a phone, a table from 811px.
- **Dates:** a suggested day is said as "this week", "next week" or "in 3 weeks", and "in your holiday" only for a
  holiday the student entered. A date they chose, a deadline, a test date or anything overdue is always the date itself.
- **Old links:** the old Find a course page (`reverse`) opens All courses. The rest are unchanged.
- **Pictures:** `images/fields/*.webp` are drawn by `scripts/build-field-art.mjs` in the colours of the campus
  artwork. No university photographs: none is licensed for this site yet.

| `app.html` at 375 × 667, in Chromium | Before (`a8d48b3`) | After |
|---|---|---|
| Download, compressed | 843 KB | 821 KB |
| First screen, fast network and a slow phone | 1.6 s | 1.5 s |
| First screen, slow 4G and a slow phone | 12.1 s | 12.2 s, then 5.6 to 5.9 s after the review |
| Layout shift while opening | 0.49 | 0 |

### Saying what is known

The review found "Further Mathematics keeps 12 more computer science courses open than Computer Science". Of those 12, one asks
for a subject the student wouldn't have, nine may need more advanced maths, and two have a rule Altiora can't settle. So the
sentence was wrong for 11 of them.

`standing` in `course-assessment.js` is now the one answer to "what do these subjects mean for this course?":

| Kind | When | Words |
|---|---|---|
| `fits` | Every subject the course names is there | "Your subjects look right" |
| `missing` | A checked page names a subject that isn't there | "Asks for Physics (2027 entry)" |
| `check` | Anything else: the level isn't clear, a rule has a choice in it, the page is partly checked, or nothing is listed | "May need…", "Has a subject rule to check" |

- It also carries the entry year, and whether that is the student's own. A year that isn't theirs is said once, by the result.
- `compareStandings` compares course by course, never total by total. When the totals match and the courses don't, it says so.
- A course is never called open, closed, lost or out of reach. Try grades, Explore, All courses, Saved, Home's advice and
  Applying use the same function and the same words.
- Before a qualification is chosen, nothing is ever `missing`: subject names alone can't show it.
- Try grades names the courses that no longer look right as well as the ones that newly do.

### Old styles

Every element on the phase 1 to 3 screens was checked at rest, hovered, focused and pressed for the old yellow and the old
typefaces. One was left: the "Partly verified" badge in a course's requirements had a yellow tint. It is now an outline. Amber
stays where it is a caution, such as the "to check" pattern.

Still in the old style, for the phases that redesign them:

| Phase | Where | What |
|---|---|---|
| 4B | My progress, Applying, Your story and the statement, Interview practice | Yellow main buttons and the selected view; Space Mono labels, buttons and fields; Bricolage headings; Hanken text |
| 5 | Your profile, the weekly check-in, saved-plan dialogs | The same |
| 5 | `courses/`, `universities/`, `fields/`, the information pages and `404.html` | The same, plus the yellow highlight under headings |

### Why the first opening was slow

Not mainly its size. The security policy is a `<meta>` tag, because GitHub Pages can't send it as a header, and Chrome stops
looking ahead for files when it finds one. So 46 scripts were fetched one at a time, each waiting for the one before. The
scripts now have `defer`: they download together and still run in the same order. The policy is unchanged, and a test keeps
`defer` on every script.

| `app.html`, slow 4G and a slow phone, in Chromium | Before | After |
|---|---|---|
| First visit, to the first question | 11.5 to 11.6 s | 5.1 s |
| Returning student, nothing cached | 12.2 to 12.4 s | 5.6 to 5.9 s |
| Returning after the 10-minute cache has run out | 8.4 s | 2.3 s |

The rest is the download: 820 KB at 195 KB a second is 4.2 s.

### The first questions no longer wait for it

`first-questions.js` (3.4 KB compressed) runs straight after the page's own HTML and asks why the student came, their qualification and their
year. None of those needs a course. It only runs when nothing is saved on the device. It saves nothing itself: when `main.js` is
ready it takes the answers and puts them through the same functions a tap uses, so the saved plan, Back and the browser's history
come out the same. If someone is mid-tap at that moment, the button, the page's position and the keyboard's place are kept. If a
file fails, the question goes and the usual "didn't finish opening" message shows. The other files still download together.

| `app.html`, slow 4G and a slow phone, HTTP/2, in Chromium, three runs each | Before | After |
|---|---|---|
| New student, nothing cached: first question | 5.2 s | 0.7 s |
| New student, nothing cached: largest paint | 5.4 s | 0.9 to 1.0 s |
| New student, nothing cached: everything ready | 5.2 s | 5.1 to 5.2 s |
| New student, files cached but expired: first question | 0.9 to 1.0 s | 0.45 s |
| Returning student, nothing cached: Home | 5.9 to 6.0 s | 5.8 to 5.9 s |
| Returning student, files cached but expired: Home | 1.3 to 1.4 s | 1.4 to 1.5 s |

**When is Altiora ready?** `AltioraBoot.state` in `boot.js` is the only answer. It is `opening` from the start, and leaves it once: for
`ready` when `main.js` reaches its end, or for `failed` if one of our files doesn't arrive or stops with an error first. While it is
`opening`, only the first questions hear a tap. `main.js` takes their answers once, as the first thing `init()` does. A reload or
"Try again" before that keeps them, in the page's history entry. The browser's own Back button leaves the page until Altiora is ready,
as it did before; the Back on the page goes to the question before.

If all three answers come before the rest has loaded, "Step 4 of 4" stays where question 4 will have it, with "Getting your next
question…" under it after 0.6 seconds, and Back works. The way from question 3 to question 4 was also checked in WebKitGTK 2.52,
the Linux build of Safari's engine, at 390 by 664 and 375 by 553: taps, a press held while loading finishes, the keyboard, Back and
Forward, a reload, a return visit and a file that fails. That is a simulation. It sends clicks, not real touches, and is not a
test on an iPhone.

The differences for a returning student are within the spread between runs: nothing changed for them. The last row is lower than
the 2.3 s in the table above because this test uses HTTP/2, as the live site does. No layout shift in any run. The homepage does
not fetch any of these files in advance. What else could be done is in `docs/backlog.md`.

### Menus

Choosing one thing closes its list. Choosing several keeps it open.

- **Every menu is the browser's own `<select>`.** On an iPhone or iPad, WebKit opens a select's menu whenever a script
  focuses it. Altiora draws a panel again after a choice and then puts the focus back on the control that was used, so
  the menu a student had just used opened again and stayed until they tapped elsewhere. Browsers on a computer don't do this.
- **`AltioraGuide.refocus()` is the one way to put focus back on a control.** On an iPhone or iPad it focuses the box
  around the select, which keeps a screen reader's place and opens nothing. Everywhere else it focuses the select, so
  the arrow keys still work. Don't call `.focus()` on a select directly.
- **The entry-year list in the first questions** closes once a year is chosen. Arrow keys only move through the years;
  Space or Escape closes it. The list of up to three fields in Compare subjects stays open.
- `tests/e2e/menus.e2e.mjs` uses every menu with the iPhone rule switched on. The rule comes from WebKit's source
  (`WKContentViewInteraction`), not from a test on an iPhone.

### Counts that looked wrong and aren't

- **25 or 34 engineering courses that need maths.** 25 name Mathematics. Another 9, all in Canada, name advanced
  Mathematics. "Maths at any level" is 34, and "Mathematics as a named subject" is 25.
- **327 or 328 courses.** Trinity College Dublin's Business and Economics course is in the data under both fields. That
  is 328 records and 327 courses. All courses lists it once.

## Phase 4, part A: My plan and a step's page

`guide-ui.js` draws My plan and `guide-tasks.js` a step. What is advised, the dates, the calendar file and what is saved come from
the same places as before.

- **One first thing.** The panel at the top of This week is Home's first step, or the question or honest pause Home shows in its
  place. `topHtml` draws both, so they can't disagree. The list below leaves that step out.
- **The week's time is one line above it.** On a phone the main button is in view without scrolling. A test holds this for six kinds
  of student at 375 × 667 and 360 × 640.
- **Nothing to do is an answer.** The page says so. In exam weeks it no longer offers later steps to add.
- **Full journey** is a line of terms, all closed. Each shows its dates, whose they are, and how many steps it holds; the current one
  is marked with its phase. The prototype opened the first term. Here none is open, so the later dates come into
  view sooner.
- **Four labels for a date**: official, expected, school (or your own), and suggested. A date the student added keeps its dashed
  outline and "Altiora hasn't checked this date".
- **Suggested days are in words** in a list ("this weekend"). The step itself, and the calendar file, give the exact day. A step tied to
  a deadline always shows it.
- **Other views** (30 days, both school years, the calendar and the filter) are behind "More views".
- **Dates that need attention** are said in full in This week and fold to one line in the longer views.
- **A step's page** has one order for every kind of step: what it is, the button if it opens a tool, how to do it, the place to write,
  how to know it's done, then Done or the question that ends it. Moving it, notes and the reasons are a tap away.

| Phone, 375 × 667, screens to scroll | Before | After |
|---|---|---|
| Year 12, This week | 3.5 | 2.1 |
| Year 12, Full journey | 6.7 | 3.3 |
| Year 10, Full journey | 8.4 | 4.5 |

### Results day

`lifecycle.js` decides the day and the question, `counsel.js` what helps around it, and Home and My plan draw both with `topHtml`.

1. **Before.** Two steps: find out when and how, and decide what to do with each result. The first can save the day itself.
2. **From the day.** Both steps go and one question takes their place. In a saved plan they move to "Paused, passed or not relevant",
   with any notes, even if they were started or moved to a later date. Finished ones stay finished. The question leads for 28 days,
   then waits on Home.
3. **"Not yet".** The step becomes finding the results. Altiora asks again after 1 day once a day the student gave has come, after
   2 days while a university decision depends on them, and after 7 days otherwise. A new day replaces the old one and stops the asking.
4. **Early.** "Already have your results?" is on Home and in This week once exams are over. Final grades logged after the exams do the same.
5. **Recorded.** The next step follows from the answer and the student's applications: enrolment, a call to the university, another route,
   an application that needed results, or a reply to an offer.

A date without a confirmation leaves the fold in every view of My plan from 42 days before last year's date to 30 days after it. So does a warning about a test
day that is only expected and is within 30 days. Confirmed dates, and the student's own, still fold to one line there.

Tests: `tests/results-day.test.mjs` and `tests/e2e/results.e2e.mjs`.

## Phase 4, part B: My progress, check-in, Applications, Your story and interview practice

What is advised, how grades are compared and what is saved are unchanged. `guide-progress.js` draws My progress and the check-in. `main.js`
draws Applications, Your story and interview practice.

- **One filled button.** Each page opens with its one action: the next step, "Add to your story", or "Start" on the timer. Adding a mark, a score
  or a project is an outlined button beside its heading, and the form opens under it.
- **A result is a number first.** The latest mark or score is the largest thing in its row, with how it moved beside it. Two or more of the same
  kind also get columns. Each column shows its value and date in words, so the chart is its own table. One result gets no chart and no trend.
  Practice and official scores, and mocks and homework, are never in the same chart. A dashed column is the student's own target.
- **On a phone** the chart shows the last result, the one before it and the target. The rest are in the list below it.
- **Your courses** are one line, the same verdict as Universities, folded under Grades. It opens by itself only when a saved course may need a
  subject the student doesn't take. A mark never changes predicted grades.
- **Check-in.** Tick what's finished; everything else is one fold. The suggested week shows the time planned against the time there is, and a
  reason that every change shares is said once.
- **Applications** has four stages: Prepare, Send, Decisions, Enrol. A course sits in the stage it has reached and asks one question. Earlier
  answers are under "Change". A stage that is over folds. The bars count what the student ticked and recorded, never a chance of a place.
- **A year early**, what's coming has no circle to tick, and nothing asks about sending. The page no longer says "Later", because
  the order already does.
- **Your story.** Three small bars show how much of an entry is told. The statement has a bar for each answer, which fills at the UCAS minimum of 350
  characters. The first answer that needs more is open.
- **Interview practice** shows one question at a time with the clock. All the questions, their sources, the format and the
  university's advice are in folds.

| Phone, 390 × 844 | Words before | Words after | Height before | Height after |
|---|---|---|---|---|
| My progress, nothing logged | 110 | 85 | 1484 | 1544 |
| My progress, filled in | 244 | 208 | 3235 | 3064 |
| Check-in | 73 | 69 | 1306 | 1282 |
| Check-in, suggested week | 225 | 163 | 1787 | 1761 |
| Applications, a year early | 399 | 167 | 2815 | 2095 |
| Applications, applying now | 421 | 185 | 3258 | 2447 |
| Your story, empty | 387 | 170 | 3215 | 2415 |
| Your story, filled in | 515 | 207 | 4645 | 2784 |
| Your story, statement reviewed | 603 | 294 | 5348 | 3547 |
| Interview practice | 340 | 65 | 2780 | 1545 |

Tests: `tests/e2e/records.e2e.mjs`. It opens every fold on these pages and fails on monospace, strong yellow, a left border, text under 14px or
a control under 44px.

### After the independent review of part B

- **One record of each admissions test.** `lifecycle.js` works out where a test stands (`life.tests[id].stage`: before, open, ask, check, registered,
  taken, missed, later, dropped) and one sentence for it (`say`). Home, My plan, Applications, saved courses, the printed summary and shared copies all
  read it. The older rule in Applications, which looked only for the next time a window opens, is gone.
  - Only a confirmed date can say "closed". A usual month can only ask the student to check, with the official link.
  - Until the student answers, nothing suggests practice, and the sitting reads "if you registered".
  - Each course keeps its own date. A later sitting is offered only for the courses whose own date is still ahead, and the others are named.
  - Nothing moves a student to another entry year. A course that has answered, or is off the list, no longer brings its test in. STEP waits for an offer.
- **A heading names the step its button opens**, with the date it is for. A test walks every recommendation across two entry years and fails on a pair that
  shares no word. Asking for a reference opens what to say; working on a draft opens the statement.
- **Applications** opens with one thing. Then come questions only the student can answer, what else can be done, what is coming, and what is done.
  "Now" is gone. A closing date within 21 days is amber, and the sending list is in date order.
- **My progress** opens with the latest improvement from the last 90 days: a mark or score that went up, or else a finished part of a project. After a result
  is saved, that is where the page lands. Grades, Tests and Projects are a three-part row that jumps to each. A fall is never shown as an improvement.
- **Interview practice** on a phone keeps the clock and Start in view. A question over 70 characters is set at 22px. At 375 × 667 any published question up to
  130 characters is on the first screen whole; longer ones scroll behind the clock.

Tests: `tests/admissions-tests.test.mjs` (every stage of every test, and the headings) and `tests/e2e/admissions.e2e.mjs` (every page and the shared copy agree).

## Phase 5: public pages, Profile, the printed summary, sharing and messages

Every page is in the new design. Four stylesheets are left, each with one job: `tokens.css` (values), `design.css` (shared parts), `app.css` (only
`app.html`) and `pages.css` (only the public pages). `styles.css`, `course-pages.css`, the unused `tokens/` folder and all web fonts are gone: the site is
drawn with typefaces the device already has. `tests/security.test.mjs` fails if a font, an older token or a fifth stylesheet comes back, or if a page asks
for a value that doesn't exist.

- **From a public page to an answer.** A link carries `?course=<id>`, `?university=<slug>` or `?guide=<field>`. Someone new answers three questions
  (qualification, year, subjects) and then sees that course, that university or that field. Someone with a plan goes straight there.
  - The address holds it through a refresh and Back. `profile.arrivedFrom` holds it if the visit is cut short, and is cleared once the questions end.
  - Nothing is added to the student's saved courses or interests.
  - A course that doesn't exist, or has been retired, opens the ordinary first question or Home.
- **A course page** opens with the course, the university, the entry year, the checked offers and the required subjects, then one button. Anything
  unverified says so beside it, and never appears as a plain offer.
  - Subjects are always named under the qualification they belong to: A-level, then IB. `scripts/lib/subject-lines.mjs` writes both lines, and a test
    reads every course and university page. An IB line never repeats an A-level subject that the IB doesn't have.
- **A university page** opens with one of eight drawn campuses (`scripts/build-field-art.mjs`). They are imagined places, not pictures of the university,
  and the page says so.
- **A field guide** opens with two or three short sentences (`intro` in `data/fieldProfiles.js`). Everything it said before is still on the page.
- **Profile** says what Altiora has, a line at a time. Each line opens the editor for that one thing. `data-open-profile="<part>"` on any button opens
  Profile at that editor (`school`, `year`, `entry`, `reason`, `time`, `grades`, `tests`, `dates`, `notes`), or the subject picker (`subjects`).
- **Questions before something is replaced or deleted** (`#planDialog`): keeping the plan is the filled button and has the focus. The other choice is plain
  red text. Deleting offers a copy first.
- **The summary** says what several courses share once, above them, and each course keeps only what is its own (`together()` in `course-assessment.js`; a
  test checks that no fact is lost or moved to another course). It is one page for two courses on A4 and US Letter. An offer never splits, a heading stays with its text, and the closing lines never stand
  alone on a page. The screen says what is in it, and that notes, current grades, story and drafts are not.
- **Sharing** is one page: choose what to include, see exactly what will be shared, then download or copy. Suggestions from someone else are below it.
- **When something goes wrong**, the page says what happened, what is safe, and the one thing to do next. The parts are `.alt-notice` (beside other things)
  and `.alt-stopped` (the page itself couldn't open).

Tests: `tests/public-pages.test.mjs`, `tests/e2e/arrival.e2e.mjs`, `tests/e2e/share.e2e.mjs`, `tests/e2e/release.e2e.mjs` and `tests/security.test.mjs`.

### What is left of the older design

- Some class names in `app.css` are the older ones (`reqs__*`, `grade-*`, `subject-*`, `stage-tool`). Their look is new. Renaming them would touch many tests
  for no visible change.
- `reqs__` statuses use ✓ ◐ ! characters, and saved courses use drawn icons for the same idea.
