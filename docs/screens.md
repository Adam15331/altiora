# The screens (Phase 6)

Three places: **Explore**, **My shortlist**, **My plan**. Profile holds what a student changes or takes away.

| Screen | Address in `app.html` | File |
|---|---|---|
| Subjects: pick them, then what they allow | `#check`, `#answer` | `first-questions.js` (first question), `main.js` |
| Compare subjects (a trial, never saved until asked) | `#whatif` | `main.js` |
| Interests, all fields, one field | `#deciding`, `#fields`, `#field-<id>` | `first-questions.js`, `main.js`, `data/fields.js` |
| Courses, one course | `#courses`, `#course-<id>` | `main.js` |
| My shortlist, compare entry requirements | `#shortlist`, `#versus` | `main.js` |
| Interview practice | `#interview-<course id>` | `tools.js`, `interview-view.js` |
| My plan (first things first, timeline below), statement | `#plan`, `#statement` | `main.js`, `advisor.js` |
| Profile, share, print, older notes | `#profile`, `#share`, `#summary`, `#older` | `main.js`, `tools.js`, `plan-steps.js` |

Older addresses (`?view=`, `?course=`, `?university=`, `?guide=`, `?field=`, `?mode=strengths`) still open the nearest screen:
`arrive()` in `main.js`.

## What is saved

One entry, `altiora_state_v1`, version 8, through `state.js` only. This release added two keys: `profile.likes` (interests) and
`profile.countries` (where they would study; empty means anywhere). Saved
fields are `profile.candidateFields`; fields in the older `profile.interests` are carried over once. Nothing saved by an older
version is removed, and a file without `likes` leaves the interests on the device alone. Trying grades or subjects is held in
memory and written only when the student says so.

## Rules the tests hold

- Saving a course is not applying. "Sent" is asked per course, and nothing is ticked for the student.
- The earliest date a student can still act on comes first, and names the course or university it belongs to.
- Every official date that asks a student to do something reaches the plan in the three weeks before it closes: a university's own test, a portfolio or a
  separate registration as well as the application (`week` in advisor.js). `data/deadlines/steps.js` says what each asks for. It holds no dates.
- Where a course has two ways of applying with different dates, the student is asked which is theirs. It is never worked out from their
  qualification, and until they answer each step begins “If you’re applying …”. The answer can be changed under the dates.
- An offer's conditions come before accepting it, and nobody is asked to choose an offer while an application is still to send.
- Starting a portfolio is a step from the year before applying, for courses that ask for one. It has no date, says the timing is Altiora’s suggestion, and gives way to a dated step to send it. It comes last, after the student’s own tasks. Starting it is not sending it. After the usual closing time it asks the student to check, and only a recorded date ends it.
- A button always records the step it sits under. In a quiet week it belongs to the step named after “Next”.
- What is said about grades depends on each course's own application. One sent application changes nothing for the others.
- A course never moves or disappears from the list a student is reading when they save it.
- Deleting is asked for, with the safe answer first.

- Courses are listed with offers the student meets first, then the nearest above. Grades Altiora hasn't compared come after, and say so.
  Anything that comes before grades (their fields, their countries) is named, and a course that needs a subject they don't take is last.
  When nothing in their fields is within their grades, the page says that and links to official course lists.
- A country the student chose is respected in every list. Other countries are one press away, and while they show, the filter's summary says so.
- Predicted grades are added beside each subject on the subject screen (total points for the IB). They are optional, and can be changed later in Profile.
- On the shortlist, grades sit above the courses. The student’s own are called predicted. Ones being tried say “Trying”, name the real ones beside them, and go with “Back to my grades”. A copy taken before the student’s own grades changed is dropped (`from` in main.js).
- “Required” is only said of tests every applicant to that course needs. “Interviews some applicants” is said as that.
- Fewer than three A-levels in a comparison, down from more, is said once above the results. It is about the whole programme, so no course's assessment changes.
- Comparing subjects always has something to read, before any change too. In the IB another level, or the other maths course, takes the first one's place.
- A menu that was just used is never redrawn or given focus: on an iPhone that opens it again (`around` in first-questions.js).
- Trying subjects or grades always says it is only a comparison, and a course page says it uses the saved ones.
- A closing date that has passed is said beside the application, and never changes what the student said about it.

## Tests

`npm run test:e2e`: `reliability` (each fault reported before Phase 6B), `journeys`, `plans`, `courses`, `opening` (slow and
missing files, links from outside), `menus` (a menu closes and stays closed), `subjects` (grades beside subjects, fewer than three A-levels), `shortlist` (own grades, tried grades, what is required), `discovery` (Phase 6C: grades, countries, comparisons, next steps), `followup` (what two reviews of the live site found, December 2026), `controls` (the smaller controls), `keeping` (policy, sharing, unreadable saves, print, iPhone calendar), `kept` (earlier
behaviour that must survive). `npm run a11y` covers every screen above.

`docs/redesign.md`, `docs/trust-checklist.md` and `docs/implementation-log.md` describe earlier releases and are kept as history.
