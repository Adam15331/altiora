# Data quality backlog

Known problems in the admissions data, by severity. **Nothing here is being worked on.** On 25 December 2026 all admissions research,
corrections, audits and monitoring were suspended, and the database and matching engine frozen, until product value is established. Product work is in [backlog.md](backlog.md). Pages a person needs to open are in [source-checks.md](source-checks.md).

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

### Added 25 December 2026, when the work was suspended

**Tests and dates**

- **CUHK Architecture’s drawing test has no task in the plan.** Its dates show on Home (3, 7 and 10 January 2027). The plan has the portfolio, not the test.
- **UCL Pharmacy’s own test isn’t in the plan.** The course result mentions it. Whether it still applies for 2027 needs a person: UCL’s site refuses scripts, and
  the wording was read through a third-party page reader on 19 October 2026.
- **A date’s note only reaches the calendar file.** The six CUHK and HPAT dates say who they are for in their titles. Notes on other dates aren’t shown on screen.
- **Applicant group isn’t asked.** The CUHK and HPAT dates show to everyone who saves those courses, whether or not they apply through JUPAS or as an EU applicant.
- **CUHK gives two portfolio dates**, 10 January on its admission page and 7 January in its guidelines. Altiora says 7 January.
- **NUS Medicine.** Not known: the entry year, which qualifications count with forecast IB results, and which tests other applicants need.
- **Warwick Economics.** TMUA is optional, and Warwick says its 2027 requirements are under review.
- **Optional tests, or tests for some applicants, held as words:** UCL Mathematics, Birmingham Engineering, Cambridge Computer Science (CSAT) and Cambridge Engineering (STEP).
- **Carnegie Mellon Engineering, Business and Maths** need one test result of the student’s choice. The plan doesn’t mention it.

**Shown on the course page, but not assessed or planned**

- Written work for Oxford History and Cambridge Law; Princeton’s graded paper; US supplementary essays; IE’s online assessment; work experience for Manchester
  Medicine; portfolio notes for NTU and PolyU Architecture.
- School-year minimums at Berkeley, UCLA, UIUC, Purdue, UNC, Georgia Tech, Northwestern Economics, Cornell Maths and Economics, Notre Dame Business, Georgetown and
  USC. They don’t name a subject an A-Level or IB student can be compared on.

**Suspended proposal**

- The data integrity proposal of 25 December 2026 (a 60-course measurement, a full audit, then weekly checking) was written and not approved. Nothing was built.

- **Generic “not confirmed” wording.** “Some requirements aren’t confirmed”, “Some of this isn’t confirmed, so read the university’s page before relying on it” and “You meet the subject
  requirements we’ve checked” don’t say which requirement is open, because the records often don’t either. Making them specific needs the open rows confirmed first, so it belongs
  with the admissions-data work, not the course-page design. Raised in the prototype review of 25 December 2026.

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
