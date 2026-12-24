# Saved interests and fields: migration design

For approval before implementation. Proof: `node prototype/phase-6a/migration.mjs`. Not on the live site.

## The change

Two keys are added to the profile. The version stays at 8.

| Key | Holds | First value |
| --- | --- | --- |
| `likes` | Interests picked | Empty. The live site never recorded them |
| `fields` | Fields saved, in order, no limit of three | The student's `candidateFields`, then any older `interests` that name a field |

`candidateFields` and `interests` are left exactly as they are.

**Why no version 9.** Today's build refuses a plan from a newer version. If the release had to be withdrawn, every student who had opened it would be locked out. Unknown profile keys already survive loading, saving, export and restore in today's build, so none of that is needed.

## Going back

Withdraw the release. Today's build opens the plan, ignores the two keys and keeps them. `down()` removes them and gives back the original plan exactly. Fields saved after the release stay in `fields` but won't show on the old site.

## Proven on saves from versions 2 to 8

- Saved fields carry over in order.
- Running it twice changes nothing.
- Going back restores the plan exactly.
- Today's live build opens a migrated plan, saves over it and keeps both lists.
- A plan file with the new keys restores in today's live build.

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

## Privacy wording, for Adam's approval

Today: “your interests and the fields you’ve kept;”

Proposed: “the interests you pick and the fields you save;”

Remove the check-in line only when old check-ins can no longer be in a saved plan. Until then it stays true.
