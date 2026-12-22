# Open formats: shared context and proposals

Two JSON formats let a student take a copy of their plan to any person or tool, and
review changes suggested back. They name no assistant or company. Altiora has no API,
stores nothing on a server and sends nothing: the student moves each file.

| Format | Direction | Schema |
| --- | --- | --- |
| `altiora-context` 1.0 | Student → someone they choose. Read-only | [`schemas/altiora-context-1.0.json`](../schemas/altiora-context-1.0.json) |
| `altiora-proposal` 1.0 | Back to the student, for review | [`schemas/altiora-proposal-1.0.json`](../schemas/altiora-proposal-1.0.json) |

The schemas are JSON Schema draft 2020-12, published at `https://usealtiora.com/schemas/`.
Their source is `context-schema.js`. After changing it, run `npm run build-schemas`,
which rewrites the schema files and the tables below.

## Versions

- `version` is `<major>.<minor>`. A new optional field raises the minor number.
  Anything else raises the major number.
- A published schema file never changes. A new version is a new file.
- Altiora reads proposals in the current version only, and says so otherwise.

## Required, optional and sensitive

- **Required** and **optional** are the schema's own `required` lists. A field with no
  value is left out, never sent empty.
- **Sensitive** (`x-sensitive`) is personal information about the student.
- **Included by** (`x-section`) is the box the student ticks. Nothing is ticked for
  them. `included` lists what they chose: treat anything else as not shared.

Some parts repeat others, so they can't be ticked alone:

| Part | Needs |
| --- | --- |
| `requirements` | `targets` |
| `gaps` | `basics`, `grades`, `tests`, `targets`, `requirements` |
| `priorities` | the same, and `deadlines` |

Without `targets`, plan steps and deadlines don't say which course they are for.
Official dates need `targets` and `basics`, because they depend on the entry year.
Plan steps and deadlines are text, and their wording can mention grades or courses. The
page says so beside the box, and the preview shows it.

The story bank, statement drafts, interests, checklist ticks and visit times are never
offered.

## Reading a shared copy

- `requirements` holds verified records only. An id is
  `<entry year>:<course id>:<category>`. Each has its source and last-checked date.
  Requirements can change: confirm them on the source.
- `gapAnalysis` compares two values. It says nothing about the chance of an offer.
- `priorities` and `plan` are recommendations, not requirements.

<!-- fields:context:start -->

| Field | Value | Required | Sensitive | Included by | What it is |
| --- | --- | --- | --- | --- | --- |
| `$schema` | `https://usealtiora.com/schemas/altiora-context-1.0.json` | Optional |  |  | The address of this schema. |
| `format` | `altiora-context` | Required |  |  | Always "altiora-context". |
| `version` | `1.0` | Required |  |  | The version of this format. |
| `createdAt` | date and time | Required |  |  | When the student made this copy (UTC). |
| `included` | list of `basics`, `grades`, `tests`, `notes`, `targets`, `requirements`, `gaps`, `priorities`, `plan`, `deadlines` | Required |  |  | The parts the student chose. |
| `about` | text | Required |  |  | How to read this file, in words. |
| `proposals` | object | Required |  |  | How to suggest changes back. |
| `proposals.format` | `altiora-proposal` | Required |  |  | The format to answer in. |
| `proposals.version` | `1.0` | Required |  |  | Its version. |
| `proposals.schema` | `https://usealtiora.com/schemas/altiora-proposal-1.0.json` | Required |  |  | The address of its schema. |
| `profile` | object | Optional |  |  | The student’s own details. Only the chosen parts are present. |
| `profile.curriculum` | `UK_A_Level`, `IB`, `US_AP`, `SG_A_Level`, `HK_DSE` | Optional | Sensitive | `basics` | The curriculum. |
| `profile.yearGroup` | text | Optional | Sensitive | `basics` | The year group, in the student’s own system. |
| `profile.yearsUntilApplication` | integer | Optional | Sensitive | `basics` | Years until the student applies. 0 is the application year; 3 is three or more. |
| `profile.subjects` | list of text | Optional | Sensitive | `basics` | The subjects taken. |
| `profile.predictedGrades` | subject → grade | Optional | Sensitive | `grades` | Predicted grade for each subject (not IB). |
| `profile.predictedTotal` | grade | Optional | Sensitive | `grades` | Predicted IB total (IB only). |
| `profile.currentGrades` | subject → grade | Optional | Sensitive | `grades` | Current grade for each subject. |
| `profile.testPlans` | list of objects | Optional | Sensitive | `tests` | Tests the student is planning for. |
| `profile.testPlans[].id` | text | Required | Sensitive | `tests` | Use this id to suggest a change to it. |
| `profile.testPlans[].test` | `SAT`, `ACT`, `UCAT`, `LNAT`, `TMUA`, `ESAT`, `TARA`, `STEP`, `IELTS`, `TOEFL` | Required | Sensitive | `tests` | The test. |
| `profile.testPlans[].status` | `considering`, `planned`, `registered`, `taken` | Required | Sensitive | `tests` | How far the student has got. |
| `profile.testPlans[].targetDate` | date | Optional | Sensitive | `tests` | The student’s own target date. |
| `profile.notes` | text | Optional | Sensitive | `notes` | The student’s own notes, word for word. |
| `targets` | list of objects | Optional | Sensitive | `targets` | Saved courses, in the student’s own order. |
| `targets[].courseId` | text | Required | Sensitive | `targets` | Altiora’s permanent id for the course. |
| `targets[].institution` | text | Required | Sensitive | `targets` | The university. |
| `targets[].course` | text | Required | Sensitive | `targets` | The course name. |
| `targets[].country` | text | Optional | Sensitive | `targets` | The country. |
| `targets[].label` | `dream`, `reach`, `likely` | Optional | Sensitive | `targets` | The student’s own label. Not an estimate of anything. |
| `requirements` | list of objects | Optional |  | `requirements` | Verified requirements for those courses. Anything Altiora has not fully verified is left out. |
| `requirements[].id` | text | Required |  | `requirements` | Permanent id: &lt;entry year>:&lt;course id>:&lt;category>. |
| `requirements[].courseId` | text | Required |  | `requirements` | The course it belongs to. |
| `requirements[].label` | text | Required |  | `requirements` | What it covers. |
| `requirements[].requirementType` | text | Required |  | `requirements` | The type of requirement. |
| `requirements[].value` | text | Required |  | `requirements` | The requirement, as the record holds it. |
| `requirements[].conditions` | text | Optional |  | `requirements` | Notes and exceptions. |
| `requirements[].verificationStatus` | `verified` | Required |  | `requirements` | Always "verified". |
| `requirements[].lastChecked` | date | Required |  | `requirements` | When Altiora last read the source. |
| `requirements[].sources` | list of objects | Required |  | `requirements` | Where it was read. |
| `requirements[].sources[].url` | text | Required |  | `requirements` | The page. |
| `requirements[].sources[].label` | text | Required |  | `requirements` | Its name. |
| `requirements[].sources[].type` | `official`, `secondary` | Required |  | `requirements` | Who published it. |
| `gapAnalysis` | list of objects | Optional | Sensitive | `gaps` | The student’s profile against each course’s verified requirements. |
| `gapAnalysis[].courseId` | text | Required | Sensitive | `gaps` | The course. |
| `gapAnalysis[].checks` | list of objects | Required | Sensitive | `gaps` | One entry for each requirement compared. |
| `gapAnalysis[].checks[].requirementId` | text | Required | Sensitive | `gaps` | The requirement compared. |
| `gapAnalysis[].checks[].label` | text | Required | Sensitive | `gaps` | What was compared. |
| `gapAnalysis[].checks[].status` | `met`, `not-met`, `at-risk`, `insufficient-data` | Required | Sensitive | `gaps` | A fact about the two values, never a chance of an offer. |
| `gapAnalysis[].checks[].required` | text | Required | Sensitive | `gaps` | What the course asks for. |
| `gapAnalysis[].checks[].yours` | text | Required | Sensitive | `gaps` | What the student entered. |
| `gapAnalysis[].notCompared` | list of objects | Required | Sensitive | `gaps` | Verified requirements stated in words. Read the source. |
| `gapAnalysis[].notCompared[].requirementId` | text | Required | Sensitive | `gaps` | The requirement. |
| `gapAnalysis[].notCompared[].label` | text | Required | Sensitive | `gaps` | What it covers. |
| `gapAnalysis[].notCompared[].text` | text | Required | Sensitive | `gaps` | What it says. |
| `gapAnalysis[].unverified` | list of objects | Required | Sensitive | `gaps` | Requirements Altiora has not fully verified. No value is given. |
| `gapAnalysis[].unverified[].requirementId` | text | Required | Sensitive | `gaps` | The requirement. |
| `gapAnalysis[].unverified[].label` | text | Required | Sensitive | `gaps` | What it covers. |
| `gapAnalysis[].unverified[].verificationStatus` | `needs-review`, `unverified`, `not-applicable` | Required | Sensitive | `gaps` | Its status. |
| `priorities` | object | Optional | Sensitive | `priorities` | Altiora’s suggestions for what to do first. Recommendations, not requirements. |
| `priorities.status` | `ranked`, `no-targets`, `insufficient`, `nothing-to-rank` | Required | Sensitive | `priorities` | Whether anything could be ranked. |
| `priorities.items` | list of objects | Required | Sensitive | `priorities` | At most three, most important first. |
| `priorities.items[].key` | text | Required | Sensitive | `priorities` | Its key. |
| `priorities.items[].type` | text | Required | Sensitive | `priorities` | Its type. |
| `priorities.items[].title` | text | Required | Sensitive | `priorities` | What to focus on. |
| `priorities.items[].rationale` | text | Required | Sensitive | `priorities` | Why. |
| `priorities.items[].requirementIds` | list of text | Required | Sensitive | `priorities` | Ids of the requirement records this refers to. |
| `priorities.items[].targetIds` | list of text | Required | Sensitive | `priorities` | Course ids this is for. |
| `priorities.items[].nextActions` | list of text | Required | Sensitive | `priorities` | Suggested next steps. |
| `plan` | list of objects | Optional | Sensitive | `plan` | The student’s 30/90-day plan steps. |
| `plan[].id` | text | Required | Sensitive | `plan` | Use this id to suggest a change to it. |
| `plan[].text` | text | Required | Sensitive | `plan` | The step. |
| `plan[].for` | text | Optional | Sensitive | `plan` | The priority or suggestion it came from. |
| `plan[].dueDate` | date | Required | Sensitive | `plan` | When it is due. |
| `plan[].done` | boolean | Required | Sensitive | `plan` | Ticked by the student. |
| `plan[].requirementIds` | list of text | Optional | Sensitive | `plan` | Ids of the requirement records this refers to. |
| `plan[].targetIds` | list of text | Optional | Sensitive | `plan` | Course ids this is for. |
| `deadlines` | list of objects | Optional | Sensitive | `deadlines` | The student’s own deadlines, and official dates for the shared courses. |
| `deadlines[].id` | text | Required | Sensitive | `deadlines` | For one of the student’s own dates, use this id to suggest a change to it. |
| `deadlines[].title` | text | Required | Sensitive | `deadlines` | What it is. |
| `deadlines[].date` | date | Required | Sensitive | `deadlines` | The day, or the first day of a range. |
| `deadlines[].endDate` | date | Optional | Sensitive | `deadlines` | The last day of a range. |
| `deadlines[].time` | text | Optional | Sensitive | `deadlines` | The published time, if there is one. |
| `deadlines[].sourceType` | `official`, `student` | Required | Sensitive | `deadlines` | "official" was read on an official page; "student" was added by the student and never checked. |
| `deadlines[].verificationStatus` | `verified`, `unverified` | Required | Sensitive | `deadlines` | Official dates are verified; the student’s own are not. |
| `deadlines[].sourceUrl` | text | Optional | Sensitive | `deadlines` | The official page. |
| `deadlines[].lastChecked` | date | Optional | Sensitive | `deadlines` | When Altiora last read that page. |
| `deadlines[].targetIds` | list of text | Optional | Sensitive | `deadlines` | Course ids this is for. |
| `deadlines[].done` | boolean | Required | Sensitive | `deadlines` | Ticked by the student. |

<!-- fields:context:end -->

## Suggesting changes

A proposal can change predicted grades, current grades, test plans, the student's own
deadlines and plan steps. It can't change requirements, official dates, courses, subjects,
curriculum, year group, notes or anything else: the schema has no field for them.

```json
{
  "format": "altiora-proposal",
  "version": "1.0",
  "createdAt": "2026-12-22T09:00:00Z",
  "source": { "name": "Study helper" },
  "changes": [
    { "id": "1", "field": "profile.currentGrades", "action": "set", "subject": "Physics", "from": "B", "to": "A", "reason": "You said your last mock was an A." },
    { "id": "2", "field": "plan", "action": "add", "value": { "text": "Do one timed Physics paper.", "dueDate": "2027-01-15" } }
  ]
}
```

What happens to it:

1. The whole file is checked against the schema. One bad part refuses the file, with the
   reason in words. Text over 256 KB is refused. Two changes with the same id, or about
   the same thing, are refused.
2. Each change is shown beside the current value, as text. It can be accepted, is already
   true, or can't be applied (for example, a subject the student doesn't take, a grade not
   on their scale, or an official date).
3. If `from` no longer matches, the student is told.
4. Only accepted changes are applied, in one write. The gap analysis and priorities are
   then worked out again, and the page shows what changed.

An accepted plan step is saved as "Suggested by" and the source's name, with no
requirement linked to it.

<!-- fields:proposal:start -->

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `$schema` | `https://usealtiora.com/schemas/altiora-proposal-1.0.json` | Optional | The address of this schema. |
| `format` | `altiora-proposal` | Required | Always "altiora-proposal". |
| `version` | `1.0` | Required | The version of this format. |
| `createdAt` | date and time | Required | When the proposal was made. |
| `source` | object | Required | Who or what is suggesting this. Shown to the student. |
| `source.name` | text | Required | A name the student will recognise. |
| `source.note` | text | Optional | A short message. |
| `changes` | list of text | Required | The suggested changes. Each can be accepted or rejected on its own. |

#### `profile.predictedGrades`, `set`

Set a predicted grade. Give the subject, or leave it out for an IB total.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `subject` | text | Optional | The subject, spelled as in the shared context. |
| `from` | text | Optional | The value you saw. The student is told if it has changed since. |
| `to` | grade | Required | The new grade, on the student’s own scale. |

#### `profile.currentGrades`, `set`

Set a current grade.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `subject` | text | Required | The subject, spelled as in the shared context. |
| `from` | text | Optional | The value you saw. The student is told if it has changed since. |
| `to` | grade | Required | The new grade, on the student’s own scale. |

#### `profile.testPlans`, `add`

Add a test.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `value` | object | Required | The test plan. |
| `value.test` | `SAT`, `ACT`, `UCAT`, `LNAT`, `TMUA`, `ESAT`, `TARA`, `STEP`, `IELTS`, `TOEFL` | Required | The test. |
| `value.status` | `considering`, `planned`, `registered`, `taken` | Required | How far the student has got. |
| `value.targetDate` | date | Optional | The target date. |

#### `profile.testPlans`, `update`

Change a test’s status or date.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |
| `value` | object | Required | What changes. |
| `value.status` | `considering`, `planned`, `registered`, `taken` | Optional | How far the student has got. |
| `value.targetDate` | date | Optional | The target date. |

#### `profile.testPlans`, `remove`

Remove a test.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |

#### `deadlines`, `add`

Add one of the student’s own deadlines.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `value` | object | Required | The deadline. |
| `value.title` | text | Required | What it is. |
| `value.date` | date | Required | The day. |
| `value.courseId` | text | Optional | A saved course it is for. |

#### `deadlines`, `update`

Change one of the student’s own deadlines.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |
| `value` | object | Required | What changes. |
| `value.title` | text | Optional | What it is. |
| `value.date` | date | Optional | The day. |
| `value.done` | boolean | Optional | Whether it is finished. |

#### `deadlines`, `remove`

Remove one of the student’s own deadlines.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |

#### `plan`, `add`

Add a plan step.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `value` | object | Required | The step. |
| `value.text` | text | Required | The step. |
| `value.dueDate` | date | Required | When it is due. |

#### `plan`, `update`

Change a plan step.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |
| `value` | object | Required | What changes. |
| `value.text` | text | Optional | The step. |
| `value.dueDate` | date | Optional | When it is due. |
| `value.done` | boolean | Optional | Whether it is finished. |

#### `plan`, `remove`

Remove a plan step.

| Field | Value | Required | What it is |
| --- | --- | --- | --- |
| `itemId` | text | Required | The id of the item to change, from the shared context. |

<!-- fields:proposal:end -->
