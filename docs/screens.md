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
- A course never moves or disappears from the list a student is reading when they save it.
- Deleting is asked for, with the safe answer first.

- Courses are listed with offers the student meets first, then the nearest above. Grades Altiora hasn't compared come after, and say so.
  When nothing in their fields is within their grades, the page says that and links to official course lists.
- A country the student chose is respected in every list. Other countries are one press away and never mixed in.
- Trying subjects or grades always says it is only a comparison, and a course page says it uses the saved ones.
- A closing date that has passed is said beside the application, and never changes what the student said about it.

## Tests

`npm run test:e2e`: `reliability` (each fault reported before Phase 6B), `journeys`, `plans`, `courses`, `opening` (slow and
missing files, links from outside), `discovery` (Phase 6C: grades, countries, comparisons, next steps), `controls` (the smaller controls), `keeping` (policy, sharing, unreadable saves, print, iPhone calendar), `kept` (earlier
behaviour that must survive). `npm run a11y` covers every screen above.

`docs/redesign.md`, `docs/trust-checklist.md` and `docs/implementation-log.md` describe earlier releases and are kept as history.
