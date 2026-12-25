# Language and presentation revision

Architecture, features, visual identity, admissions data and assessment logic are unchanged. [How Altiora speaks](style-guide.md) holds the wording rules.

## What changed, and why

| Screen | Before | Now | Why |
| --- | --- | --- | --- |
| Compare subjects | “Try a change”, then “No longer met 4”, “Now to check 19”, “Newly look met, not fully checked 14” | “What changes if you take Chemistry instead of Further Mathematics?” Saved courses first, each “With Further Mathematics” and “With Chemistry”. Then “Confirmed changes”, then “Possible changes, to check” | A student could not tell what would happen to them, or what was certain |
| Compare subjects | Loose underlined names | Aligned rows under the requirement they share | The reason is read once, and the list can be scanned |
| Compare subjects | A subject with no grade yet made courses look out of reach (“You: BB (3 needed)”) | “To compare grades too, choose your predicted grade in Chemistry” | An unanswered question was shown as a bad result |
| Compare subjects | A course that stayed “to check” but newly lacked a subject was not listed | Listed under possible changes | It was a real consequence, left out |
| My subjects | “248 to check” | 149 to check and 99 not compared, each explained and each a link to those courses | US universities that read the whole application were mixed with real gaps |
| Course, US | “Has subject advice to read”; without a profile, “Not used in Altiora’s matching yet” | The university’s own advice, on the page | The useful answer existed and was hidden |
| Course | Grades first, “Subjects look met, not fully checked” | Subjects first, a full sentence, then what to do about it | Subjects decide whether the rest matters |
| Compare courses | “None listed” for a test the record describes in words | That description, or “Not checked yet” | A test could be missed |
| Shortlist | “Asks A\*A\*A. You: BBB” | “Asks for A\*A\*A. You’re predicted BBB, which doesn’t meet this” | Colour alone carried the meaning |
| Full journey | Two entries called “UCAS application deadline”; estimates already past | Each names its courses; past estimates go | The student could plan around the wrong one |
| My plan, empty | “Altiora can’t see your next step yet” | “Your next steps will appear here” and what to add | It described our problem, not theirs |
| Fields | “Useful at school. Background, not entry requirements”; topics such as kinship and discrete maths | “Helpful at school. Good preparation, not entry requirements”; plainer topic names | |

The course list’s on/off button for subjects became a menu with the same groups as the counts.

## Found while rewriting, not changed

1. **The wording quoted in the review is on the live site**, not in the prototype: “Look right with … only”, “only here”, “Courses that look right” and “Has a subject rule to check” are in `discover.js`. Students see them today.
2. **Six courses describe an admissions test only in words**, so the shared assessment never lists it: UCL Pharmacy, Warwick Economics, NUS Medicine, HKU Medicine, CUHK Architecture and Trinity College Dublin Medicine. UCL’s is for all applicants. The prototype now shows the text.
3. **Caltech and Carnegie Mellon state school subjects as requirements**, but are grouped with universities that only recommend them. A student missing one is told “not compared”, not that something is missing.
4. **Some rules are only sentences in the record**, such as Leeds and Nottingham Law. Altiora can’t say whether a student meets them.

## Needs a person

1. A counsellor: is “Your subjects meet the requirements we’ve checked. Other requirements may apply.” cautious enough, and not so cautious that students ignore it? It is the commonest result for many students.
2. A counsellor: is “Does A-level Mathematics meet your maths requirement, or do I also need Further Mathematics?” the right question for Canadian courses?
3. A subject teacher or editor: the topics listed for 121 fields. They are typical, not sourced from one course.
4. Adam: long university advice (Columbia, Carnegie Mellon) is shown almost as recorded. Should it be shortened by hand?
