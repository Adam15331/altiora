# Sources a person needs to check

Checked 23 December 2026. Altiora holds 535 official addresses. A script can open 424 of them, counting the six replaced
below. The other 111 refuse automated requests. That says nothing about whether the page is right: most of them open normally in a
browser. Altiora does not try to get round a block, so these need a person.

**How to use this list.** Open the page in a browser. Compare it with what the course page on Altiora shows. If it matches, tick the
row. If it differs, change the row in `data/requirements/2027.js` as `docs/requirements-data.md` describes. If the page is gone, find
its replacement or downgrade the row and say why. Work from the top: priority 1 is what decides whether a student can apply.

## Result of the 112 links

| Result | Links | What it means |
| --- | --- | --- |
| Opened on a second, slower try | 10 | King’s College London (8) and Oxford Physics (2). Nothing to do. |
| Refused a script | 99 | The site answers but blocks automated requests. St Andrews closes the connection; Queen’s sends an empty page. |
| Certificate not accepted | 2 | The site answers, but this checker can’t confirm its certificate. Likely to open in a browser. |
| Gone | 1 | `asd.sutd.edu.sg` no longer exists. Replaced, see below. |

Ten more pages were first counted as open, but what they send a script is a bot check, not the page: National University of
Singapore (2), Singapore Management University (1), City University of Hong Kong (4) and Toronto (3). They are on the list too.

## The six sources that had gone

| Course | Old page | Now checked on | Result |
| --- | --- | --- | --- |
| Oxford PPE | Economics department | ppe.ox.ac.uk | Confirmed: TARA |
| Oxford Economics and Management | Economics department | St Hugh’s and Hertford College pages | Offers and Mathematics confirmed. Interview wording downgraded: found on one college’s page only |
| Glasgow Medicine | International requirements | Medicine course page, 2027 entry | Confirmed. The ACT line is still partly verified: the page still misprints the score |
| NTU Electrical and Electronic Engineering | Grade profile | Subject requirement tables, November 2026 | Confirmed, with one correction: one science or computing subject, not Physics in particular |
| HKU Engineering | Admission requirements | Programme pages, 2027–28 entry | Corrected: A\*AA, not AAA; one science, not Physics in particular. “No admissions test” downgraded |
| CityUHK Business | College admission requirements | JUPAS, CityUHK’s 2027 leaflet, Global Business page | HKDSE minimum corrected to Level 3 in Mathematics. A-Level, subjects and “no admissions test” downgraded |
| SUTD Architecture | `asd.sutd.edu.sg` | SUTD admissions pages | IB, subjects and “no admissions test” downgraded: Mathematics confirmed, Art & Design not |

Oxford’s department page served two courses, so six pages cover seven rows here.

## Facts still open after this check

These go first. The likely page blocks scripts or does not say.

A reviewer read UCL’s Pharmacy page and NUS’s Medicine page on 24 December 2026, for the IB only. Those rows say so (`reviewed`), and the other
rows from the same pages still need a person. UCL’s page replaces its 2026 one, so there is one address fewer to check (110).

- ☐ **NUS Medicine:** which entry year is the page for, and which supplementary qualifications does it accept with forecast IB results? <https://medicine.nus.edu.sg/prospective-students/nus-medicine-pre-requisites/>

- ☐ **CityUHK Business:** is Mathematics required with A-Levels or the IB? Try <https://www.cityu.edu.hk/admo/admissions/non-jupas-year-1-admission>.
- ☐ **HKU Engineering:** must IB Mathematics and the science be at Higher Level? Choose the programme at <https://admissions.hku.hk/apply/international-qualifications>.
- ☐ **Oxford Economics and Management:** does the University’s own page agree with St Hugh’s? <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/economics-and-management>
- ☐ **SUTD Architecture:** is Art & Design, or IB Visual Arts, preferred anywhere? Ask SUTD.
- ☐ **HKU Engineering, CityUHK Business, SUTD Architecture:** is there really no admissions test? No page names one; none says so outright.
- ☐ **CityUHK Business Economics:** Altiora shows the general HKDSE minimum (332A). JUPAS lists Level 3 in Mathematics for this
  programme (JS1012). Not changed, because it was outside this check: <https://www.jupas.edu.hk/en/programme/cityuhk/JS1012/>.

## Priority 1: offers, required subjects, admissions tests and test dates (79)

Most-used pages first.

| Done | Page | Courses | Confirm | Held now | Why a script can’t |
| --- | --- | --- | --- | --- | --- |
| ☐ | <https://www.nus.edu.sg/oam/admissions/indicative-grade-profile> | 8 courses, National University of Singapore | IB offer, subjects, admissions tests |  | Bot check |
| ☐ | <https://mitadmissions.org/apply/firstyear/deadlines-requirements/> | 6 courses, MIT | admissions tests, SAT and ACT, other requirements |  | Refused |
| ☐ | <https://mitadmissions.org/apply/firstyear/international/> | 6 courses, MIT | A-Level offer, IB offer, subjects, SAT and ACT |  | Refused |
| ☐ | <https://mitadmissions.org/apply/firstyear/tests-scores/> | 6 courses, MIT | A-Level offer, IB offer, other qualifications, English |  | Refused |
| ☐ | <https://mitadmissions.org/apply/prepare/foundations/> | 6 courses, MIT | subjects |  | Refused |
| ☐ | <https://engineering.berkeley.edu/admissions/undergraduate-admissions/get-ready-to-apply-freshman/> | 5 courses, UC Berkeley | subjects, other requirements |  | Refused |
| ☐ | <https://admissions.smu.edu.sg/admissions-requirements/indicative-grade-profile> | 4 courses, Singapore Management University | IB offer, subjects, admissions tests |  | Bot check |
| ☐ | <https://undergrad.admissions.columbia.edu/apply/firstyear> | 4 courses, Columbia University | subjects, admissions tests, SAT and ACT, other requirements |  | Refused |
| ☐ | <https://undergrad.admissions.columbia.edu/apply/international> | 4 courses, Columbia University | A-Level offer, IB offer, other qualifications |  | Refused |
| ☐ | <https://undergrad.admissions.columbia.edu/apply/process/testing> | 4 courses, Columbia University | A-Level offer, IB offer, SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://www.durham.ac.uk/media/durham-university/study/admissions-policies/Admissions-Policy-2026-27.pdf> | 6 courses, Durham University | admissions tests, other requirements |  | Refused |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/academic-entry-explained/> | 4 courses, University of St Andrews | A-Level offer, admissions tests, other requirements |  | Connection closed |
| ☐ | <https://admissions.dartmouth.edu/apply/apply-dartmouth> | 2 courses, Dartmouth College | admissions tests, other requirements |  | Refused |
| ☐ | <https://admissions.dartmouth.edu/apply/testing-policy> | 2 courses, Dartmouth College | A-Level offer, IB offer, SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://admissions.dartmouth.edu/glossary-question/does-dartmouth-require-specific-high-school-courses> | 2 courses, Dartmouth College | subjects |  | Refused |
| ☐ | <https://apply.jhu.edu/college-planning-guide/preparing-for-college/> | 2 courses, Johns Hopkins University | subjects |  | Refused |
| ☐ | <https://apply.jhu.edu/frequently-asked-questions/> | 2 courses, Johns Hopkins University | subjects, SAT and ACT, other requirements |  | Refused |
| ☐ | <https://apply.jhu.edu/how-to-apply/application-deadlines-requirements/> | 2 courses, Johns Hopkins University | admissions tests, other requirements |  | Refused |
| ☐ | <https://apply.jhu.edu/how-to-apply/application-deadlines-requirements/standardized-testing/> | 2 courses, Johns Hopkins University | IB offer, SAT and ACT, other qualifications, English |  | Refused |
| ☐ | <https://apply.jhu.edu/international-applicants/> | 2 courses, Johns Hopkins University | A-Level offer, IB offer |  | Refused |
| ☐ | <https://csweb.rice.edu/academics/undergraduate-programs/undergraduate-admission> | 2 courses, Rice University | subjects |  | Refused |
| ☐ | <https://engineering.berkeley.edu/admissions/undergraduate-admissions/prospective-freshman-faqs/> | 2 courses, UC Berkeley | subjects, other requirements |  | Refused |
| ☐ | <https://bmundergrad.hkust.edu.hk/admissions/admission-information/international-qualifications> | Business & Management BBA, HKUST | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `A*A*A*; IB 41; no test` | Certificate |
| ☐ | <https://haas.berkeley.edu/undergrad/admissions/faq/> | Business Administration BS (Haas), UC Berkeley | subjects |  | Refused |
| ☑ IB only | <https://medicine.nus.edu.sg/prospective-students/nus-medicine-pre-requisites/> | Medicine MBBS, National University of Singapore | IB offer, subjects, admissions tests |  | Bot check |
| ☐ | <https://viterbiadmission.usc.edu/apply/> | Computer Science BS, University of Southern California | subjects, other requirements |  | Refused |
| ☐ | <https://www.artsci.utoronto.ca/future/ready-apply/admission-categories/computer-science> | Computer Science BSc, University of Toronto | IB offer, subjects, admissions tests | `IB 35; no test` | Bot check |
| ☐ | <https://www.artsci.utoronto.ca/future/ready-apply/admission-categories/life-sciences> | Life Sciences BSc (pre-med), University of Toronto | IB offer, subjects, admissions tests | `IB 28; no test` | Bot check |
| ☐ | <https://www.artsci.utoronto.ca/future/ready-apply/admission-categories/social-sciences> | Economics BA, University of Toronto | IB offer, subjects, admissions tests | `IB 28; no test` | Bot check |
| ☐ | <https://www.cityu.edu.hk/admo/admissions/jupas-admission> | Engineering BEng (department-based majors), City University of Hong Kong | A-Level offer, subjects, admissions tests, other qualifications | `EEE (published minimum: Grade E in three GCE A-Level/IAL subjects; actual admission competitive); no test` | Bot check |
| ☐ | <https://www.cityu.edu.hk/admo/programmes/bachelor-laws> | Law LLB, City University of Hong Kong | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `EEE (published minimum: Grade E in three GCE A-Level/IAL subjects; admission highly competitive); no test` | Bot check |
| ☐ | <https://www.cityu.edu.hk/admo/programmes/bsc-computer-science> | Computer Science BSc, City University of Hong Kong | A-Level offer, subjects, admissions tests, other qualifications | `EEE (published minimum: Grade E in three GCE A-Level/IAL subjects; actual admission competitive); no test` | Bot check |
| ☐ | <https://www.cityu.edu.hk/admo/programmes/economics-and-finance-majors-bba-business-economics-bba-finance> | Business Economics BBA, City University of Hong Kong | A-Level offer, subjects, admissions tests, other qualifications | `EEE (published minimum: Grade E in three GCE A-Level/IAL subjects; actual admission competitive); no test` | Bot check |
| ☐ | <https://www.durham.ac.uk/business/courses/economics-l100/> | Economics BA/BSc, Durham University | A-Level offer, IB offer, subjects, SAT and ACT, other qualifications | `A*AA; IB 37` | Refused |
| ☐ | <https://www.durham.ac.uk/study/courses/computer-science-g400/> | Computer Science BSc, Durham University | A-Level offer, IB offer, subjects, SAT and ACT, other qualifications | `A*AA; IB 37` | Refused |
| ☐ | <https://www.durham.ac.uk/study/courses/general-engineering-h100/> | Engineering BEng/MEng, Durham University | A-Level offer, IB offer, subjects, SAT and ACT, other qualifications | `A*AA; IB 37` | Refused |
| ☐ | <https://www.durham.ac.uk/study/courses/law-m101/> | Law LLB, Durham University | A-Level offer, IB offer, subjects, admissions tests, SAT and ACT, other qualifications, other requirements | `A*AA; IB 37; LNAT` | Refused |
| ☐ | <https://www.durham.ac.uk/study/courses/mathematics-g100/> | Mathematics BSc, Durham University | A-Level offer, IB offer, subjects, admissions tests, SAT and ACT, other qualifications | `A*A*A; IB 38; TMUA/STEP` | Refused |
| ☐ | <https://www.durham.ac.uk/study/courses/physics-f300/> | Physics BSc/MPhys, Durham University | A-Level offer, IB offer, subjects, SAT and ACT, other qualifications, other requirements | `A*A*A; IB 38` | Refused |
| ☐ | <https://www.durham.ac.uk/study/undergraduate/how-to-apply/entry-requirements/mathematics/> | Mathematics BSc, Durham University | admissions tests, other requirements | `TMUA/STEP` | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/economics-and-management> | Economics and Management BA, University of Oxford | admissions tests, English | `TARA` | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/engineering-science> | Engineering Science MEng, University of Oxford | A-Level offer, subjects, English | `A*A*A` | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/history> | History BA, University of Oxford | A-Level offer, IB offer, subjects, English, other requirements | `AAA; IB 38` | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/medicine> | Medicine MBChB, University of Oxford | A-Level offer, IB offer, subjects, admissions tests, English, other requirements | `A*AA; IB 39; UCAT` | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/philosophy-politics-and-economics> | Philosophy, Politics & Economics (PPE) BA, University of Oxford | A-Level offer, IB offer, subjects, English, other requirements | `AAA; IB 39` | Refused |
| ☐ | <https://www.polyu.edu.hk/study/ug/international/2025/js3003> | Business Administration (Bachelor's Degree Scheme) BBA, Hong Kong Polytechnic University | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `BBB; no test` | Refused |
| ☐ | <https://www.polyu.edu.hk/study/ug/jee/2026/js3214> | Architectural Studies BSc (Hons), Hong Kong Polytechnic University | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `BBB; no test` | Refused |
| ☐ | <https://www.polyu.edu.hk/study/ug/jupas/2025/js3868> | Computing and AI BSc (Hons) Scheme, Hong Kong Polytechnic University | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `BBB; no test` | Refused |
| ☐ | <https://www.polyu.edu.hk/study/ug/jupas/2026/js3005> | Engineering (Bachelor's Degree Scheme) BEng, Hong Kong Polytechnic University | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `BBB; no test` | Refused |
| ☐ | <https://www.polyu.edu.hk/study/ug/jupas/2026/js3648> | Nursing BSc (Hons), Hong Kong Polytechnic University | A-Level offer, IB offer, subjects, admissions tests, other qualifications | `BBB; no test` | Refused |
| ☐ | <https://www.queensu.ca/academic-calendar/arts-science/schools-departments-programs/economics/economics-major-arts-ba-honours/> | Economics BA (Hons) (via Arts & Science), Queen's University | IB offer, subjects, admissions tests | `IB 28; no test` | No content |
| ☐ | <https://www.st-andrews.ac.uk/subjects/computer-science/computer-science-bsc/> | Computer Science BSc, University of St Andrews | A-Level offer, IB offer, subjects | `AAA; IB 38` | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/economics/economics-ma/> | Economics MA, University of St Andrews | A-Level offer, IB offer, subjects | `AAA; IB 38` | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/mathematics/mathematics-bsc/> | Mathematics BSc/MMath, University of St Andrews | A-Level offer, IB offer, subjects, English | `A*A*A; IB 38` | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/medicine/entry-requirements/academic-requirements/uk-qualifications/> | Medicine MBChB, University of St Andrews | A-Level offer, IB offer, subjects | `AAA; IB 38` | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/medicine/medicine-bsc-a100/> | Medicine MBChB, University of St Andrews | admissions tests, other requirements | `UCAT` | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/medicine/selection/> | Medicine MBChB, University of St Andrews | admissions tests, other requirements | `UCAT` | Connection closed |
| ☐ | <https://www.ualberta.ca/en/business/programs/bachelor-of-commerce/degrees/bcom/admissions.html> | Business BCom (Alberta School of Business), University of Alberta | IB offer, subjects, admissions tests | `no test` | Refused |
| ☐ | <https://www.ualberta.ca/en/computing-science/undergraduate-studies/programs-and-admissions/index.html> | Computing Science BSc, University of Alberta | IB offer, subjects, admissions tests | `no test` | Refused |
| ☐ | <https://www.ualberta.ca/en/engineering/admissions-programs/undergraduate/admissions/index.html> | Engineering BSc, University of Alberta | IB offer, subjects, admissions tests | `no test` | Refused |
| ☐ | <https://www.ucl.ac.uk/engineering/computer-science/study/undergraduate/tara-admissions-test-computer-science-courses> | Computer Science BSc/MEng, University College London | A-Level offer, admissions tests, other requirements | `A*A*A; TARA` | Refused |
| ☐ | <https://www.ucl.ac.uk/laws/study/bachelor-laws-llb/applying-and-entry-requirements> | Laws LLB, University College London | A-Level offer, admissions tests, English, other requirements | `A*AA; LNAT` | Refused |
| ☐ | <https://www.ucl.ac.uk/maths/study/bscmsci-mathematics/admissions> | Mathematics BSc/MSci, University College London | IB offer | `IB 40` | Refused |
| ☐ | <https://www.ucl.ac.uk/medical-sciences/divisions/medical-school/study/undergraduate/mbbs-admissions/entry-requirements/2027-entry> | Medicine MBBS, University College London | A-Level offer, IB offer, subjects, SAT and ACT, other qualifications, English, other requirements | `A*AA; IB 39` | Refused |
| ☐ | <https://www.ucl.ac.uk/pharmacy/study/master-pharmacy-mpharm/applications-mpharm-pharmacy> | Pharmacy MPharm, University College London | admissions tests, other requirements |  | Refused |
| ☐ | <https://www.ucl.ac.uk/prospective-students/undergraduate/degrees/architecture-bsc-2026> | Architecture BSc/BArch, University College London | IB offer | `IB 36` | Refused |
| ☐ | <https://www.ucl.ac.uk/prospective-students/undergraduate/degrees/psychology-bsc-2026> | Psychology BSc, University College London | IB offer | `IB 39` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/architecture-bsc> | Architecture BSc/BArch, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `AAB; no test` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/biomedical-sciences-bsc> | Biomedical Sciences BSc, University College London | A-Level offer, IB offer, subjects, admissions tests, SAT and ACT, English, other requirements | `AAA; IB 38; no test` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/computer-science-bsc> | Computer Science BSc/MEng, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `A*A*A; TARA` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/computer-science-meng> | Computer Science BSc/MEng, University College London | IB offer, subjects, English | `IB 40` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/economics-bsc-econ> | Economics BSc, University College London | A-Level offer, IB offer, subjects, admissions tests, SAT and ACT, English, other requirements | `A*AA; IB 39; TMUA` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/law-llb> | Laws LLB, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `A*AA; LNAT` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/mathematics-bsc> | Mathematics BSc/MSci, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `A*A*A` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/mechanical-engineering-meng> | Mechanical Engineering MEng, University College London | A-Level offer, IB offer, subjects, admissions tests, SAT and ACT, English, other requirements | `A*AA; IB 39; TARA` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/medicine-mbbs-bsc> | Medicine MBBS, University College London | A-Level offer, subjects, admissions tests, other requirements | `A*AA; UCAT` | Refused |
| ☑ IB only | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/pharmacy-mpharm> | Pharmacy MPharm, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `AAB` | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/psychology-bsc> | Psychology BSc, University College London | A-Level offer, subjects, admissions tests, SAT and ACT, other requirements | `A*AA; no test` | Refused |
| ☐ | <https://lnat.ac.uk/registration/dates-and-deadlines/> | Law applicants who sit the LNAT | booking and test dates |  | Refused |

## Priority 2: SAT and ACT, other qualifications, English (24)

| Done | Page | Courses | Confirm | Held now | Why a script can’t |
| --- | --- | --- | --- | --- | --- |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/applying/for-international-students/english-language-requirements-visas> | 10 courses, University of Oxford | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/admissions-requirements/international-qualifications> | 7 courses, University of Oxford | SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://www.durham.ac.uk/study/international/entry-requirements/english-language-requirements/english-language-levels-required/> | 6 courses, Durham University | English |  | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospective-students/undergraduate/how-apply/english-language-requirements> | 6 courses, University College London | English |  | Refused |
| ☐ | <https://www.durham.ac.uk/study/international/entry-requirements/english-language-requirements/direct-entry-band-b/> | 5 courses, Durham University | English |  | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospectus/international-equivalency/undergraduate/2027/a_star_aa/US> | 5 courses, University College London | SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://undergrad.admissions.columbia.edu/apply/international/english-proficiency> | 4 courses, Columbia University | English |  | Refused |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/usa/> | 4 courses, University of St Andrews | SAT and ACT, other qualifications |  | Connection closed |
| ☐ | <https://admissions.dartmouth.edu/glossary-question/if-english-not-my-first-language-am-i-required-submit-language-proficiency-test> | 2 courses, Dartmouth College | English |  | Refused |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/language-requirements/profiles/7-d/> | 2 courses, University of St Andrews | English |  | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/language-requirements/undergraduate/> | 2 courses, University of St Andrews | English |  | Connection closed |
| ☐ | <https://www.ucl.ac.uk/study/prospectus/international-equivalency/undergraduate/2027/a_star_a_star_a/US> | 2 courses, University College London | SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://www.ucl.ac.uk/study/prospectus/international-equivalency/undergraduate/2027/aab/US> | 2 courses, University College London | SAT and ACT, other qualifications |  | Refused |
| ☐ | <https://www.durham.ac.uk/study/international/entry-requirements/english-language-requirements/direct-entry-band-a/> | Law LLB, Durham University | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/biochemistry-molecular-and-cellular> | Biochemistry MBiochem, University of Oxford | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/computer-science> | Computer Science BA, University of Oxford | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/law-jurisprudence> | Law (Jurisprudence) BA, University of Oxford | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/mathematics> | Mathematics BA, University of Oxford | English |  | Refused |
| ☐ | <https://www.ox.ac.uk/admissions/undergraduate/courses/course-listing/physics> | Physics BA/MPhys, University of Oxford | English |  | Refused |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/language-requirements/profiles/2-m/> | Medicine MBChB, University of St Andrews | English |  | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/entry/language-requirements/profiles/3-d/> | Economics MA, University of St Andrews | English |  | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/medicine/entry-requirements/academic-requirements/international-qualifications/> | Medicine MBChB, University of St Andrews | SAT and ACT, other qualifications |  | Connection closed |
| ☐ | <https://www.st-andrews.ac.uk/subjects/medicine/medicine-bsc-a100/entry-requirements/academic-requirements/> | Medicine MBChB, University of St Andrews | English, other requirements |  | Connection closed |
| ☐ | <https://www.ucl.ac.uk/study/prospectus/international-equivalency/undergraduate/2027/aaa/US> | Biomedical Sciences BSc, University College London | SAT and ACT, other qualifications |  | Refused |

## Priority 3: interviews, statements and everything else (7)

| Done | Page | Courses | Confirm | Held now | Why a script can’t |
| --- | --- | --- | --- | --- | --- |
| ☐ | <https://mitadmissions.org/apply/firstyear/interview/> | 6 courses, MIT | other requirements |  | Refused |
| ☐ | <https://mitadmissions.org/apply/firstyear/portfolios-additional-material/> | 6 courses, MIT | other requirements |  | Refused |
| ☐ | <https://admissions.dartmouth.edu/glossary-question/does-dartmouth-accept-initialview-interviews> | 2 courses, Dartmouth College | other requirements |  | Refused |
| ☐ | <https://admissions.dartmouth.edu/glossary-question/how-do-i-get-interview> | 2 courses, Dartmouth College | other requirements |  | Refused |
| ☐ | <https://haas.berkeley.edu/undergrad/admissions/application-process/high-school-students/> | Business Administration BS (Haas), UC Berkeley | other requirements |  | Refused |
| ☐ | <https://projecteuler.net/> | Practice site, not a requirement | the page opens |  | Refused |
| ☐ | <https://www.alumni.upenn.edu/interviews> | Interview information | the page opens |  | Certificate |
