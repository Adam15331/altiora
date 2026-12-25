# The screens (Phase 6)

Three places: **Explore**, **My shortlist**, **My plan**. Profile holds what a student changes or takes away.

| Screen | Address in `app.html` | File |
|---|---|---|
| Subjects: pick them, then what they allow | `#check`, `#answer` | `first-questions.js` (first question), `main.js` |
| Compare subjects (a trial, never saved until asked) | `#whatif` | `main.js` |
| Interests, all fields, one field | `#deciding`, `#fields`, `#field-<id>` | `first-questions.js`, `main.js`, `data/fields.js` |
| Courses, one course | `#courses`, `#course-<id>` | `main.js` |
| My shortlist, compare courses | `#shortlist`, `#versus` | `main.js` |
| Interview practice | `#interview-<course id>` | `tools.js`, `interview-view.js` |
| My plan (first things first, timeline below), statement | `#plan`, `#statement` | `main.js`, `advisor.js` |
| Profile, share, print, older notes | `#profile`, `#share`, `#summary`, `#older` | `main.js`, `tools.js`, `plan-steps.js` |

Older addresses (`?view=`, `?course=`, `?university=`, `?guide=`, `?field=`, `?mode=strengths`) still open the nearest screen:
`arrive()` in `main.js`.

## What is saved

One entry, `altiora_state_v1`, version 8, through `state.js` only. This release added one key, `profile.likes` (interests). Saved
fields are `profile.candidateFields`; fields in the older `profile.interests` are carried over once. Nothing saved by an older
version is removed, and a file without `likes` leaves the interests on the device alone. Trying grades or subjects is held in
memory and written only when the student says so.

## Rules the tests hold

- Saving a course is not applying. "Sent" is asked per course, and nothing is ticked for the student.
- The earliest date a student can still act on comes first, and names the course or university it belongs to.
- A course never moves or disappears from the list a student is reading when they save it.
- Deleting is asked for, with the safe answer first.

## Tests

`npm run test:e2e`: `reliability` (each fault reported before Phase 6B), `journeys`, `plans`, `courses`, `opening` (slow and
missing files, links from outside), `keeping` (policy, sharing, unreadable saves, print, iPhone calendar), `kept` (earlier
behaviour that must survive). `npm run a11y` covers every screen above.

`docs/redesign.md`, `docs/trust-checklist.md` and `docs/implementation-log.md` describe earlier releases and are kept as history.
