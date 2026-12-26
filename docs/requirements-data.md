# Admissions requirements data

Every course card shows an **Entry requirements** panel for the current
admissions cycle (e.g. "2027 entry"): one row per requirement category, each
with its verification status, the date it was last verified, and links to the
official source(s). This document is how that data is structured and kept up
to date.

## Where things live

| File | What it is |
|---|---|
| `data/requirements/config.js` | The current cycle, every cycle that exists, and the requirement categories (in display order). |
| `data/requirements/<year>.js` | One file per admissions cycle — the requirements for every course. **The source of truth for the panel.** This is the file the browser downloads. |
| `data/requirements/<year>.review-flags.json` | Owner-only `reviewFlag` notes for that cycle, keyed by course then category. Never loaded by the site; the Node tooling merges them back in (`scripts/lib/requirements-io.mjs`). |
| `data/requirements/CHANGELOG.md` | Audit trail: every change, with date, course, category and source. |
| `docs/requirements-review.md` | Generated list of everything not verified or partly verified, with reviewer hints. |
| `requirements-view.js` | Renders the panel. Holds no requirement values — change data, never this file, to update requirements. |

No requirement value or category label is hard-coded in the UI.

## The schema

A cycle file holds, for **every** course id in `data/courseRequirements.js`,
an entry for **every** category in `config.categories`:

```js
"uk-maths-bristol": {
  "satAct":               {"status":"unverified"},
  "admissionsTests":      {"status":"verified","items":["STEP — optional; a good result can lower the offer"],"codes":["STEP"],
                           "sources":[{"url":"https://www.bristol.ac.uk/…","label":"Official source"}],"lastVerified":"2026-08-16"},
  …
}
```

| Field | Rule |
|---|---|
| `status` | `verified`, `partial`, `unverified` — or, for A-Level / IB only, `notApplicable`. |
| `items` | The requirement as published, one statement per string. Verified/partial only. |
| `none: true` | The official source was checked and lists nothing in this category. Use instead of `items`. |
| `codes` | Machine codes — admissions test codes / subject tags. Cross-checked against `data/courseRequirements.js` (see below). |
| `sources` | At least one `{url, label}` for verified/partial. Official university, programme or test-provider pages only. |
| `lastVerified` | `YYYY-MM-DD`, the day you checked the source. Required for verified/partial; never in the future. |
| `note` | Caveat. **Required for partial** — say exactly what is unconfirmed. |
| `sourceEntryYear` | Partial only: the page the value comes from is written for an earlier entry year than this cycle, e.g. `2026`. Students see “The source is for 2026 entry”, and any comparison names that year. The note must name the year too. Remove it when the page is updated. |
| `recorded` | Unverified only: a value previously held without (current) verification, shown as "Previously recorded, not verified". |
| `sourceSnippet` | A verbatim quote (one or two sentences) from the source that supports the value — a string, or an array with one quote per `sources` entry, in order; "…" separates excerpts from the same page. **Required** on every verified, partial or not-applicable entry last verified on or after `snippetsRequiredFrom` in the config (2026-10-19). Not shown to students; it lets a reviewer audit without re-researching. **Stored in `<year>.source-snippets.json`, not in the cycle file** (the browser downloads that), except `subjectPrerequisites`, whose quote the browser reads to tell which qualification a subject row was written about; edit the sidecar quotes there. A test fails if an audit-only quote leaks back into the shipped file. `lastVerified` is the access date. |
| `reviewFlag` | For the data owner, never shown to students: a decision the entry raises — e.g. the matching engine still holds a value the official source contradicts. Listed under "Flags for the data owner" in the review report. **Stored in `<year>.review-flags.json`, not in the cycle file** (the browser downloads that and never renders flags); edit it there. A test fails if a flag leaks back into the shipped file. |

An **unverified** entry may not carry `items`, `none`, `sources`, `lastVerified`
or `codes` — it cannot look verified. Students see **Not verified — check the
official course page**.

Categories: SAT / ACT · English language · Admissions tests · Subject
prerequisites · A-Level requirements · IB requirements · Other qualifications
(AP, Hong Kong DSE) · Other requirements (interviews, portfolios).

### A-Level and IB (qualification categories)

`aLevel` and `ib` have `kind: 'qualification'` in the config. Their entries
use structured fields instead of `items` / `none` / `codes`:

```js
"aLevel": {"status":"verified","accepted":"yes","typicalOffer":"A*AA",
           "subjects":{"required":[{"name":"Chemistry","code":"Chemistry"},{"name":"Biology","code":"Biology"}],
                       "preferred":[{"name":"Physics","code":"Physics"}]},
           "sources":[{"url":"https://www.medsci.ox.ac.uk/…","label":"Official source"}],"lastVerified":"2026-06-23"},
"ib":     {"status":"verified","accepted":"yes","overallScore":39,
           "subjects":{"required":[…],"preferred":[…],"higherLevel":[{"name":"Chemistry","code":"Chemistry"},…]},
           "detail":"766 at HL","sources":[…],"lastVerified":"2026-06-23"}
```

| Field | Rule |
|---|---|
| `accepted` | `yes` (verified/partial), `no` (notApplicable only), `unknown` (unverified only, optional). |
| `typicalOffer` | A-Level grades exactly as `grades.aLevels` holds them. Shown as "Grades". |
| `ucasTariff` | A-Level rows: UCAS tariff points the course accepts instead of grades, exactly as published. Shown as "UCAS points". Display only — the engine does not read it. |
| `overallScore` | IB points, a whole number 1–45, exactly as `grades.ib`. Shown as "Overall score". |
| `subjects` | Any of `required`, `preferred`, `excluded`, `higherLevel`, `standardLevel`; each a non-empty list of `{name, code}`. `name` is the qualification's own subject name; `code` is the engine's subject tag. Leave a group out when there are none. |
| `detail` | Detail as stated: for IB, verbatim from `grades.ibHLNote` (e.g. "766 at HL"); for a row checked on an official page where the engine holds none, the policy as the page states it (e.g. how IB scores are used). Shown as "Details". Cross-checked against `grades.ibHLNote` whenever the engine holds one. |
| `practicalEndorsement`, `contextualOffer`, `coreNote` (TOK / EE / CAS), `testsInterview` | Free text, only when the official source states it. None are populated yet — the repo holds no structured data for them. |
| `withheld` | Values the engine holds that are deliberately **not shown** (`typicalOffer`, `overallScore`, `detail`) — e.g. an IB note that quotes admitted-student figures, which are not requirements. Needs a `note` saying why; the panel shows "Not shown — see note". |

#### Subject rules

`rules` (optional, on the A-Level, IB and other-qualifications rows) holds what a flat subject list can't: a choice of subjects, or a grade in a
named one. Each rule says: take `take` of the subjects in `of`.

```js
"rules": [
  { "take": 1, "of": ["Biology", "Physics", "Mathematics_Standard"], "quote": "Chemistry and one from Biology, Physics or Maths" },
  { "take": 1, "of": ["Mathematics_Standard"], "grades": ["A*"], "quote": "A* in Mathematics" }
]
```

| Field | Rule |
|---|---|
| `take`, `of` | How many, and the subject codes to choose from. Every rule in the row must hold. |
| `grades` | A-Level only: one grade for each subject taken. `["A*","A"]` for two subjects means either way round. |
| `also` | Something else the page accepts that has no code, in words ("Geology", "AS Mathematics at A"). |
| `when` | The rule only applies sometimes, in words ("if your school offers it"). |
| `named` | What to call a long list, in place of its subjects, after the number: "subjects from Leeds Law’s accepted list (List A)". |
| `for` | Other-qualifications row only, and needed there: which of `SG_A_Level`, `HK_DSE` and `US_AP` the rule is about. |
| `unclear` | Subjects a student can pick in Altiora that may or may not count, by name ("H1 Biology", "Combined Science"). Taking one makes it a question. |
| `sl` | IB only: Standard Level counts too. `true` for any course at that level, or a list of the ones that do (`["Mathematics: Analysis and Approaches SL"]`). |
| `ask` | What the student has to find out, as a sentence. Needed with `unclear` and `unconfirmed`. It leads the course's explanation while the rule is open. |
| `quote` | Word for word from this row's own `sourceSnippet`. It must name every subject and grade in the rule. |
| `read` | Instead of `quote`, where Altiora holds none: who read the page and when. The row must be "partial", so it is never red or green. |
| `unconfirmed` | Instead of `quote`, where the page states the rule for another qualification, or asks for "a science" without saying which. Never "not met": always a question. |

A rule with `also` or `when`, or a subject Altiora doesn't recognise, is never "not met": it becomes a question.
Give Singapore A-Level, HKDSE or AP a rule only when the source covers that qualification, and never carry one over from A-Level or IB.
HKU Medicine is the example: HKU states the rule for HKDSE, Singapore A-Level and AP separately, so each has its own.
"Mathematics required, Further Mathematics preferred" needs no rule: use `subjects.required` and `subjects.preferred`.
A choice the university requires is a rule, never `subjects.preferred`: a student without it would be told it was optional.
If the wording is unclear, use `unclear` or `unconfirmed` with an `ask`. IB rules count Higher Level subjects only, unless
they have `sl`. In a shared row, `replaces: true` says the rule stands instead of the course's
subject list for those qualifications, because the source states them separately. `requirement-records.js` (`ruleText`) puts a rule in words, and `target-comparison.js`
(`compareRules`) compares it.

A course reads as one of three things, and never as two (`tests/open-requirements.test.mjs`): a required subject is
missing; something required is still to confirm (key `confirm`, amber, "Subject requirement to confirm"); or the
subjects are met. Nothing positive about the subjects leads while one is open.

The subject list is compared with a qualification only when its source covers it: the row names the qualification or
says "equivalent", or its quote names none. Otherwise it is **borrowed** (`coversQualification` in
`requirement-records.js`), and the course says the subjects aren't confirmed for the student's qualification.

#### Higher Level scores, lower boundaries and two degrees in one record

| Field | Rule |
|---|---|
| `hlGrades` | IB: `{ total, min }` ("17 points across three, none below 5") or `{ each: [6,6,5], in: { Mathematics_Advanced: 6 } }`. Altiora holds the IB prediction as one total, so only current Higher Level grades can answer. Without them the course is never green. |
| `boundary` | `{ by, levels: [{ need, for }] }`, lowest first: the level a university publishes as an indication, not an offer, for each programme. One level has no `for`. It is called "indicative" everywhere. Below it is amber, never "not eligible". Reaching it is never "meets the offer" and isn't counted among the offers a student meets. Several levels are green only when every programme's is reached. Subjects and grades the university requires stay in `subjects` and `rules`. |
| `degree`, `otherDegree` | Where one record covers two degrees ("BEng/MEng"). The row's own values are for `degree`. `otherDegree` holds the other's grades, scores and rules. They are compared separately and never mixed. |
| `conditional` | Admissions tests: by qualification, who needs a test when that turns on something Altiora doesn't know. Said in full. Its published dates go in `data/deadlines/`. |
| `ownTest` | Admissions tests: the name of a test the university sets itself ("UCL’s own test"). Needs `conditional`, which says who takes it. |

#### IB maths course

The IB has two maths courses, Analysis and Approaches (AA) and Applications and Interpretation (AI), each at two levels. A subject code only says
how high the maths is, so every IB row that requires maths says which course counts, in one field, `maths`. `ib-hl.js` `mathsFit()` is the only
place it is compared with a student, so a new page or course needs no code.

| `maths` | Meaning |
|---|---|
| `hl` | Which course counts at Higher Level: `AA`, `AI`, `either`, or `unstated` when Altiora holds nothing that says. |
| `sl` | The same at Standard Level. Also `none`: Standard Level isn’t enough. `unclear`: Altiora hasn’t confirmed whether it is. |
| `from` | `quote`: the page’s own words name the course. `record`: only Altiora’s notes do. Left out when nothing is named. |
| `prefers` | `AA` or `AI`, where either counts but the page prefers one. Said to the student, never counted against them. |

What a student taking the other course is told:

| The row holds | Result |
|---|---|
| Their course excluded, from a quote | Missing a required subject. Red when the row is verified for their year, amber otherwise. |
| Their course excluded, from notes only | A question for the university. |
| `unstated` | A question for a student taking AI. AA is accepted, because no page Altiora holds asks for AI alone. |
| `either` | Counts. |

A plan from before the courses had these names can hold “Mathematics HL”. It counts where either course does. Anywhere else the student is asked which one they take.
Subjects that are only preferred need no `maths`.

`npm run validate` fails when a row requires maths without `maths`, when `from: quote` isn’t backed by the quote, or when a subject’s name claims more than `maths` does.

#### Evidence

Every row is one of these. `npm run report` counts them, from what the row holds (`scripts/lib/evidence.mjs`).

| Evidence | In the data |
|---|---|
| Opened directly | `sourceSnippet`, the page's words |
| Read by a reviewer and supplied | `reviewed: { on, said, entryYear, verbatim }` and no `sourceSnippet`. Students see that Altiora didn't read it itself |
| Relayed by another service, or by a browser header | a review flag that says so. A person still has to check it |
| Inferred from another qualification | a rule with `unconfirmed` |
| Unresolved | `unverified`, or a rule with an `ask` |

A page that names no entry year has `entryYearUnknown: true` and can only be partial, so it is never red or green. Evidence a reviewer
supplied can be verified, but only with the entry year the page states. `npm run validate` enforces both.

`notApplicable` means the official source was checked and the qualification
is not an entry route (e.g. a graduate-entry law or medicine programme). It
needs `accepted: "no"`, a source, a date and a `note`, and carries no values.
A verified/partial entry that holds no grade shows "Not recorded" — absent
data is never shown as a value.

A course that is not open to school leavers at all (every applicant needs a
degree, university credits or CEGEP) is **retired**, not kept with
`notApplicable` rows: remove its record from `data/courseRequirements.js` and
from the cycle file, and add it to `retiredCourses` in
`data/courseRequirements.js` with the name and university it had, the reason
and the official eligibility quote (`source`, `accessed`, `sourceSnippet`).
Course ids are a permanent API: a retired id is never a course id again.
Saved plans that still hold it show a one-time notice on the Shortlist.

How the 2027 entries were made (`scripts/migrate-requirements-2027-qualifications.mjs`):
values come only from the engine's structured fields; status, source and date
come from the course's verification record (as Phase 1 did for subject
prerequisites). A record verified only on one qualification route's page
(an IB-applicants page, an A-Level page) keeps that qualification verified and
makes the other partial. A course the engine holds nothing for is unverified.

## Checks

```
npm install        # once — dev tooling only; the site itself has no build step
npm run validate   # data rules (below) — fails on any error
npm run report     # regenerate docs/requirements-review.md
npm test           # unit tests: schema, validator, renderer, cycle tooling
npm run check      # lint + typecheck + validate + test (what CI runs)
```

`npm run validate` fails when:

- the current cycle has no record for a course, or a record misses a category;
- a verified/partial entry has no source, no date, a malformed or future date,
  or neither `items` nor `none`; a partial entry has no `note`;
- an A-Level / IB entry is missing, has no value (verified/partial), has a
  malformed field (`overallScore` outside 1–45, an unknown subject group, a
  subject without `name`/`code`), withholds a value without a note, or is
  `notApplicable` without `accepted: "no"`, a source, a date and a note;
- an unverified entry carries a value, source or date;
- the config has no `aLevel` or `ib` category (the engine reads both);
- (current cycle) admissions tests, subject prerequisites, or any A-Level / IB
  value (offer, points, Higher Level subjects, IB note, required / preferred
  subjects) disagrees with `data/courseRequirements.js`, which the matching
  engine still reads — update both until the engine moves onto this data. A
  withheld value must still exist in the engine; a `notApplicable` entry fails
  while the engine holds an offer for that qualification;
- a retired id (`retiredCourses`) is a course id, has a requirements record or
  an interview mapping, or lacks its name, university, reason or evidence;
- `app.html` does not load the current cycle's file;
- `docs/requirements-review.md` is out of date.

- an entry checked on or after `snippetsRequiredFrom` has no `sourceSnippet`, or
  an array snippet does not have one quote per source; an unverified entry
  carries a snippet;

It warns (does not fail) when an entry was last verified over 18 months ago.
CI (`.github/workflows/checks.yml`) runs `npm run check` on every push and pull request.

## Fixing a single requirement

1. Open the official source. Do not use third-party sites, forums or memory.
2. Edit the course's line in `data/requirements/<current year>.js`: set
   `status`, `items` (or `none: true`), `sources`, `lastVerified` (today), and
   `note` if anything is unconfirmed. Remove any `recorded`.
3. If you changed admissions tests, subject prerequisites, or an A-Level / IB
   value, make the same change in `data/courseRequirements.js` (and check the
   matching results — the engine reads that file).
4. Add an entry to `data/requirements/CHANGELOG.md`.
5. `npm run report && npm run check`, then commit.
6. Run `npm run sync-assets` so the cycle file's content-hash `?v=` in
   `app.html` updates and browsers fetch the new data.

If you cannot verify something, leave it `unverified` — never fill it in.

### Updating an A-Level or IB requirement

1. Use the university's page for that qualification (A-Level / international
   entry page, IB applicants page) or the course page — the official source only.
2. Edit the course's `aLevel` or `ib` line: `typicalOffer` / `overallScore`
   as published, the `subjects` groups with the qualification's own subject
   names and the engine's tag as `code`, `detail` for subject grades, and the
   optional practical-endorsement / contextual-offer / TOK-EE-CAS /
   tests-interview fields only if the source states them. Set `status`,
   `sources`, `lastVerified`, and `note` for anything unconfirmed.
3. Make the same change in `data/courseRequirements.js` (`grades.aLevels`,
   `grades.ib`, `grades.ibHL`, `grades.ibHLNote`, `requirements`), otherwise
   `npm run validate` fails — and the matching results change with it.
4. Admitted-student ranges and averages are **not** requirements: never put
   them in `typicalOffer`, `overallScore` or `detail`. If the engine still
   holds one, list the field in `withheld` with a note.
5. Not an entry route (graduate-entry)? Use `notApplicable` with the reason.
   Changelog, `npm run report && npm run sync-assets && npm run check`.

## Verifying against official pages (the US pass, and any re-check)

1. Fetch the official pages themselves — admissions site, testing policy,
   English-proficiency page for international applicants, the course page, the
   IB / A-Level page if one exists. Never use search-result summaries,
   aggregators, forums or prep-company sites as source text.
2. For each category, record the requirement as the page states it — no
   stronger. Copy one or two supporting sentences verbatim into `sourceSnippet`
   (one per source) and check each quote against the page text.
3. Admitted-student ranges, averages, percentiles and "most competitive
   applicants score …" are **not** requirements. If that is all a page
   publishes, say so in a note and record no score.
4. Nothing listed (no subject prerequisites, no course-specific test)? Use
   `none: true` with a snippet from the page that lists the requirements.
5. Admissions tests, subject prerequisites, A-Level and IB are read by the
   matching engine. If the official value differs from
   `data/courseRequirements.js`, keep the engine's value, mark the row
   `partial`, put the official value in `note` (with the snippet and URL), and
   add a `reviewFlag` (in `<year>.review-flags.json`). For the other
   categories, correct the row.
6. If a page cannot be reached or read, leave the row `unverified` with a
   `note` naming the URL tried and what happened (e.g. "returned 403 on
   2026-10-19") — the review report lists it as the action item.
7. Changelog entry (old → new, URL, access date, snippet), `npm run report &&
   npm run sync-assets && npm run check`.

## The annual update

Requirements change every year. Each year (for UK entry, once universities
publish the next year's course pages — typically spring):

1. **Draft the new cycle** — `npm run new-cycle -- 2028`. This creates
   `data/requirements/2028.js` with every entry — A-Level and IB included, and
   `notApplicable` ones too — reset to `unverified` (the previous value kept
   as `recorded`, e.g. "A*AA; Required subjects: Chemistry (2027 entry,
   verified 23 Jun 2026)") and registers 2028 in the config. The site keeps
   showing the current cycle.
2. **Verify** — work through `docs/requirements-review.md` (regenerate it with
   `npm run report`), re-checking every requirement against the official
   source, as in "Fixing a single requirement". Log each change in the changelog.
3. **Switch** — `npm run new-cycle -- 2028 --make-current`. Sets
   `currentCycle` and points `app.html` at `2028.js`. The UI then labels
   everything "2028 entry".
4. `npm run report && npm run check`, commit, open a pull request.

Old cycle files stay in the repo as the record of what was published for that
year; they are validated for structure but not for coverage.
