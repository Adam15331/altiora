# Data quality backlog

Known problems in the admissions data, by severity. Nothing here is being worked on: the audit is frozen (24 December 2026) while Phase 5 and
Phase 6 go ahead. Product work is in [backlog.md](backlog.md). Pages a person needs to open are in [source-checks.md](source-checks.md).

| Severity | Meaning | What happens |
|---|---|---|
| **S1** | Could mislead a student about whether they can apply, or make them miss a date | Reported to Hosam and Adam at once. Fixed only with their yes. |
| **S2** | Wrong or incomplete, but the student is told to check, or it changes no result | Waits for a planned data round |
| **S3** | Wording, labels and tidiness | When the row is next opened |

Each entry says what is wrong, what a student sees, and the evidence. Add new ones here and carry on.

## S1

- **Seven HKU courses call an indicative minimum “the published offer”.** Computer Science, Law, Business, Economics, Pharmacy, Psychology and Architectural Studies.
  - A student with IB 36 sees “Subjects and grades fit” in green, and “meets the published offer (36 points)”, for Computer Science.
  - Evidence: those rows’ own notes call the number HKU’s “expected lower boundary (indicative)”, and the Computer Science note adds that “competitive intake is higher”. Six of the
    seven hold no quote for it. Architecture’s quote says “Expected Lower Boundary for Admissions 34”.
  - The fix exists: HKU Engineering already marks its number as a boundary and shows amber. It needs the same field on these rows, and a look at their A-Level grades, which may be boundaries too.

## S2

- **IB maths course not confirmed on 82 records.** The page’s own words aren’t held, so students taking Applications and Interpretation are asked to check. LSE, UCL Mathematics,
  Oxford Economics and Engineering, and HKUST matter most. Evidence: `"hl":"unstated"` in `data/requirements/2027.js`.
- **HKUST Computer Science, Engineering and Mathematics, A-Level AAA.** The IB figures beside them were withdrawn because they describe students who got in, and the A-Level ones may too. No quote is held.
- **Verified without a quote.** 66 IB and 24 A-Level rows are marked verified and were checked by a person before quotes were required. They can’t be checked again without opening the page.
- **Maths conditions held only as words.** Leeds asks for different grades in the two maths courses. Durham, Bristol and Bath accept Standard Level only at a stated grade. The
  student is told to read the conditions.
- **UCL Pharmacy, A-Level.** Its new page has been read for the IB only. The A-Level row is from the page it replaced.
- **UCL Psychology, IB.** Whether its subject rule applies to the IB isn’t confirmed. It shows as a question.
- **Glasgow Medicine.** The page has a separate rule for applicants from outside the UK. It is in the row’s note, not compared.
- **NUS Medicine.** The entry year of the page and the supplementary qualifications accepted with forecast results are both open. Altiora doesn’t know whether a student
  will apply with forecast or final results, so it says both.
- **HKDSE Combined Science counts as Biology.** Universities may read it differently.
- **Higher Level grades.** The IB prediction is one total. Only UCL Pharmacy and Glasgow Mechanical Engineering hold Higher Level scores as data. Elsewhere they are words, with a line saying to read them.

## S3

- Oxford Medicine is labelled “MBChB”. Oxford’s degree is the BM BCh.
- The interview record for HKU Medicine still says “manual review”.
- The Privacy page has the US spelling “counselor”. Changing it needs Adam’s approval.

## Closed

- **IB maths course, 24 December 2026.** 18 courses that ask for Analysis and Approaches no longer tell a student taking Applications and Interpretation that their subjects fit
  (`tests/ib-maths.test.mjs`).
