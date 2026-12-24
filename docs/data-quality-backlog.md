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

None open.

## S2

- **IB maths course not confirmed on 79 records.** The page’s own words aren’t held, so students taking Applications and Interpretation are asked to check. LSE, UCL Mathematics,
  Oxford Economics and Engineering, and HKUST matter most. Evidence: `"hl":"unstated"` in `data/requirements/2027.js`.
- **Verified without a quote.** 66 IB and 24 A-Level rows are marked verified and were checked by a person before quotes were required. They can’t be checked again without opening the page.
- **Maths conditions held only as words.** Leeds asks for different grades in the two maths courses. Durham, Bristol and Bath accept Standard Level only at a stated grade. The
  student is told to read the conditions.
- **HKU Medicine, IB 43 and A-Level A\*A\*A\*A\*.** HKU publishes these as an “expected lower boundary” too, and the record’s note says so, but it is still compared as an offer.
  It needs the `boundary` field the seven other HKU courses now have.
- **Subjects HKU leaves out of A-Level grades.** Languages, the Extended Project and General Studies don’t count. The rows say so, but a student who takes one still has its grade compared.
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

- **HKUST Business, Economics, Engineering and Computer Science, 24 December 2026.** Business no longer requires Mathematics, Economics accepts Analysis and Approaches at SL, and
  Engineering and Computer Science ask for one of four sciences (`tests/hkust-subjects.test.mjs`). The A-Level AAA held for Computer Science, Engineering and Mathematics described
  students who got in, so it is no longer shown as an offer.
- **HKU’s indicative scores, 24 December 2026.** Seven courses no longer call an out-of-date minimum “the published offer”. All seven hold HKU’s 2027 figures, marked as indicative
  (`tests/hku-indicative.test.mjs`).
- **IB maths course, 24 December 2026.** 18 courses that ask for Analysis and Approaches no longer tell a student taking Applications and Interpretation that their subjects fit
  (`tests/ib-maths.test.mjs`).
