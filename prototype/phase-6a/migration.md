# Saved interests and fields: migration design

For approval before implementation. Proof: `node prototype/phase-6a/migration.mjs`. Not on the live site.

## The change

**Saved fields have one home: `candidateFields`**, the list the live site already reads, writes, exports and restores. One key is added to the profile. The version stays at 8.

| Key | Holds | On first opening |
| --- | --- | --- |
| `candidateFields` | Every saved field, in order. The new version has no limit of three | Kept as it is. Any older `interests` that name a field join the end, once |
| `likes` | Interests picked | Empty. The live site never recorded them |

`likes` also marks that the carry-over has happened, so the older `interests` list is read only once and a removed field can't come back. `interests` itself isn't changed.

An earlier draft kept a second list, `fields`. Fields saved in the older version afterwards never reached it. That draft is dropped.

## Moving between the two versions

| What the student does | Result |
| --- | --- |
| Saves a field in the older version, then opens the new one | It appears |
| Removes a field in either version | It is gone in both, and stays gone |
| Saves the same field twice, or in both versions | One entry |
| Saves more than three, or fields the older site has no page for, then goes back | All are kept. The older site shows only those it knows |
| Goes back, then tries to add one with three or more saved | The older site says its list is full. Nothing is dropped |
| Moves a plan file either way | Every field comes with it |

The one limit is that fifth row: after going back, a student with three or more saved fields must remove one before adding another, even if the older site doesn't show it.

## Plan files

In the prototype, “Download my plan” already writes `likes` into the file, and opening a file restores it. Nothing changes on the live site.

| File | Opened in the prototype | Opened on today's live site |
| --- | --- | --- |
| New, with `likes` | Interests, fields and everything else are restored | Opens. The interests are kept in the plan and in its next export, but not shown |
| Older, without `likes` | Everything in it is restored. Interests already picked on that device stay | As today |

Before the live site writes it, Adam needs to approve the new key and the privacy wording below. No conversion is needed, and the version doesn't change.

## Why the version stays at 8

The tests support it. Today's build opens, edits, saves, exports and restores a plan from the new version and keeps every field and interest. It refuses a plan marked version 9, so a new number would lock students out if the release were withdrawn.

## Proof

`node prototype/phase-6a/migration.mjs` runs today's unmodified `state.js` against saves from versions 2 to 8 and every row above. `check.mjs` repeats the main ones in a browser.

Versions below 8 still pass through the existing steps in `state.js`, which don't change. The save from before version 6 stays under its recovery key.

## What stays, and where a student finds it

| Record | Where | Can they change it |
| --- | --- | --- |
| Subjects, predicted and current grades, year | Profile | Yes |
| Courses, order, label | My shortlist, course page | Yes |
| Applications, offers, replies | Course page | Yes |
| Own tasks and dates | My plan | Yes |
| Experiences, statement drafts | Personal statement | Yes |
| Notes | Earlier steps and records | Yes |
| Marks, test scores, projects | Earlier steps and records | Remove, with Undo. Editing is to build |
| Retired steps | Earlier steps and records | Read only |
| Check-ins, holidays, weekly time | Plan file only | No. To decide: also list them in Earlier records? |

## Retired steps

`keep.js` lists every kind of step as active, moved or retired. In production one function, `active()`, must be read by This week, the calendar, the printed summary, shared copies and the cap of 300 steps. The cap is counted in seven places in `state.js` today, and retired steps use up places. Nothing is deleted. The cap needs a separate, higher limit on total stored steps so a plan file can't grow without end.

## Addresses

| Today | Becomes |
| --- | --- |
| `?view=progress`, `?view=checkin` | My plan |
| `?view=applying` | My shortlist |
| `/courses/…`, `/universities/…`, `/fields/…` | Unchanged |

## Privacy wording: approved in principle, waiting for Adam's confirmation

Today: “your interests and the fields you’ve kept;”

Proposed: “the interests you pick and the fields you save;”

Remove the check-in line only when old check-ins can no longer be in a saved plan. Until then it stays true.
