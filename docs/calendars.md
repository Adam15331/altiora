# Usual calendars

`lifecycle.js` plans with the usual months for each qualification (`SYSTEMS`) and each
country (`COUNTRIES`). This page says where each came from. All pages were read on
22 December 2026 with plain requests.

These months are for planning only. Home and My plan call them "Expected window, not official", and
they never go into a calendar file. When Altiora has an official date (`data/deadlines/`)
or the student adds their own, that date is used instead.

`tests/lifecycle.test.mjs` fails if a country in the course data or a supported
qualification has no calendar, or isn't listed here.

## Qualifications

| Key | Exams | Results | Where it comes from |
| --- | --- | --- | --- |
| `UK_A_Level` | May to June | August | Results: [UCAS](https://www.ucas.com/applying/after-you-apply/clearing-and-results-day/results-day), "Thursday 13 August A level results day 2026". Exam months: **no official page read** (JCQ refused the request). |
| `IB` | May | July | Results: [NTU](https://www.ntu.edu.sg/admissions/undergraduate/admissions/general-admission-requirements), "released in January or July". Exam month: **no official page read** (the IB refused the request). |
| `US_AP` | May | July | [College Board, exam dates](https://apcentral.collegeboard.org/exam-administration-ordering-scores/exam-dates), "AP Exams are administered each year in May." [Scores](https://apstudents.collegeboard.org/view-scores), "before scores are released in July." |
| `HK_DSE` | April to May | July | [HKEAA](https://www.hkeaa.edu.hk/en/hkdse/event_timetable/), 2027: "6 April – 3 May 2027 (tentative)" and "14 July 2027 (tentative)". |
| `SG_A_Level` | October to November, the year before starting | February to March | Results: [NTU](https://www.ntu.edu.sg/admissions/undergraduate/important-links/important-dates), "Day of A-level results release to 19 March 2027". Exam months: **no official page read** (SEAB refused the request). |

## Countries

| Key | Applications | Answers | Where it comes from |
| --- | --- | --- | --- |
| `UK` | September to January | To May | UCAS dates in `data/deadlines/2027.js`. Clearing: [UCAS](https://www.ucas.com/undergraduate/results-confirmation-and-clearing/what-clearing), "It's available July to October each year." |
| `US` | September to January | To April | **No single national page.** The months match dates in checked course records, such as Northwestern (1 November). Each university sets its own. |
| `CA` | October to February | To June | [UBC](https://you.ubc.ca/applying-ubc/dates-deadlines/), "January 15, 2027 Deadline to apply for Winter Session" and "November 2026 through to June 2027 Admissions decisions". [Waterloo](https://uwaterloo.ca/future-students/admissions/deadlines) lists January and February dates. |
| `SG` | October to March. With Singapore A-Levels, from results day | March to May | [NTU](https://www.ntu.edu.sg/admissions/undergraduate/admissions/general-admission-requirements), "15 Oct 2026 - 19 Mar 2027". For UK A-Levels with August results: "please submit your application in the subsequent admissions exercise." |
| `HK` | October to January | December to May. With the DSE, August | [JUPAS](https://www.jupas.edu.hk/en/application-procedures/application-other-submission-deadline/application-key-dates-and-deadlines/), "Period 1: Application & Other Submission Deadline (Oct 2026 – Jan 2027)" and "Period 4: Post-HKDSE Exam Results Announcement (Jul – Aug 2027)". [HKU](https://admissions.hku.hk/apply/international-qualifications), "From Dec First-round results to be released". |
| `IE` | November to 1 February | August to September | [UCC](https://www.ucc.ie/en/study/undergrad/how/), "Completed applications must be received in the CAO normally on or before 1 February of the proposed year of entry." Late applications: "between 6 March and 1 May". |
| `ES` | In rounds | Each round | [IE University](https://www.ie.edu/university/admission/admission-process/), "undergraduate admissions are organized into different admission rounds, each with its own application deadline." Every Spanish course in Altiora is at IE University. |

A course in a country that isn't listed gets a neutral calendar that names no country.

## Admissions tests

`TEST_SIT_FROM` and `TEST_WINDOW_END` hold the first and last month each test is usually sat, from
`data/admissionTestInfo.js`. Courses at Oxford and Cambridge need the October sitting, so a list with one of them uses
`TEST_EARLY`. A test with an official date for the student's year uses that date instead.

Altiora has no dates for the SAT or ACT. When a verified US record says one is required, the roadmap suggests sitting it
60 days before applications usually close. That is labelled as Altiora's suggestion, never as an expected window.

## Not covered

- The IB's November exams, with results in January, and any other sitting outside the usual months. A student who adds their own final exam dates gets advice built around those dates, in any month. Altiora then names no results month, because it doesn't know one.
- National service in Singapore, which moves the start for some students.
- Applicants to Ireland who don't go through the CAO, who may hear earlier.
- Term names and lengths, which are typical and differ between schools.
