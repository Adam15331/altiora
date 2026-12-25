# How Altiora speaks to students

For anyone writing a screen. The reader is 14 to 18, has never applied to a university, and may act on what we say.

## Before writing

1. Write down the question the student has on this screen. The first thing they read should answer it.
2. Say what happens to them, not what the system found. “You’d need Chemistry”, not “1 rule unmet”.
3. Use the real name: the subject, the course, the grade, the date.
4. Keep the doubt. If shortening a sentence removes “may” or “we’ve checked”, it is too short. Say exactly what isn’t known, never only that something isn’t.
5. If a sentence would be true of every course, say it once or not at all.

## On every screen

1. Say each fact once. Try deleting a sentence before rewriting it.
2. One question or answer to a screen, and at most one filled button.
3. Ask only on the screen that uses the answer, and only if it changes what the student sees.
4. Anything added can be removed. Anything downloaded can be opened again.
5. A course page shows only that course.
6. Before adding anything: what would a student do differently because of it?

## The words for subjects

| What Altiora knows | On a course |
| --- | --- |
| Confirmed, and the student has them | You have the required subjects |
| Confirmed, none needed | No required subjects |
| Meets everything found on the page for their qualification, and part of it isn’t confirmed | You meet the subject requirements we’ve checked. Other requirements may apply. |
| Takes the subjects named, but the rules for their qualification haven’t been read | You take the subjects it names. We haven’t checked its rules for A-levels. |
| None found, page not confirmed | We found no required subjects. Other requirements may apply. |
| The subject requirements haven’t been read | We haven’t confirmed whether it requires any subjects |
| A subject may be missing, not confirmed | You may need Chemistry |
| A level or rule Altiora can’t settle | Requires Mathematics: confirm which A-level maths course it accepts. The course page gives the question to ask: “Does A-level Mathematics meet your maths requirement, or do I also need Further Mathematics?” |
| Subjects never compared | Not compared with your subjects, then what the university says |
| Confirmed, and one is missing | You’d need Chemistry |

Green is confirmed. Red is a confirmed gap. Amber needs action. Unconfirmed is plain text, never green or red.

## The words for everything else

| Topic | Say | Meaning |
| --- | --- | --- |
| Published grades | Asks for A\*AA. You’re predicted AAB | The university’s stated grades |
| Predicted grades, already on the screen | Asks for A\*AA, which is higher. Asks for AAB, which you meet | A comparison of grades, not an answer about a place |
| Current grades | Your current grades: A in Physics | Only while there is no prediction. Never compared, and never called predicted |
| Courses whose published grades they meet | You meet the grades for these. Say “We found no … on Altiora” when there are none | Always with “Meeting the grades doesn’t guarantee an offer” |
| Indicative grades | Guide grades: 38 points | A guide the university gives. Not a minimum or a promise |
| No grades set | No set grades | It looks at the whole application |
| Test | The test’s name, or “None listed”, “None found, but not confirmed”, “Not checked yet” | Never “none” when a page is unread |
| Interview | Yes / Some applicants are invited | |
| What a change of subject means | You’d be missing a required subject for 4 courses. You might be missing a subject for 19 | “Might” only while the requirement isn’t confirmed. The number and an example are in the heading |
| Test dates | ESAT registration closes for Imperial | Always says for whom, on the plan and in the calendar |
| Published date | Official date | On the organisation’s own page |
| Date from earlier years | Estimated | Wait for the official one before planning around it |
| Year | Starting in 2027 | Not “2027 entry” or “cycle” |
| Our courses | on Altiora | Always with a count, so it never means every course |

## Not used

- *Looks right, fits, match, eligible, open to you:* they sound like admission.
- *Idea A, combination 1, option B:* name the subjects.
- *Rule, matching, checked here, sure, record, entry, cycle:* our words, not the student’s.
- *Chance, likely, realistic, safe:* Altiora doesn’t know.
- *Great, exciting, unlock, journey to success.*
- A number of courses as a reason to choose a subject. No screen where a student decides shows one.
- The same warning on every row. Say it once under the list, and name the courses it is about.

`check.mjs` opens every course page for seven kinds of student and fails if the words and the assessment disagree.

Long US guidance: one line of up to 125 characters, then “Read all of it” with every word and the university’s page. “Requires” only where the university says required. The lines are in `advice.js`.
