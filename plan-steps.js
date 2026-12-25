/* Altiora: plan-steps.js. What happens to every kind of plan step Altiora can make.
 *
 *   plan     may appear in This week. Each needs a date, an answer only the
 *            student has, or a decision that changes which courses are open
 *   place    still useful, but it is a control where the student needs it
 *            (a course, the shortlist, comparing subjects), never a task
 *   retired  no longer suggested. A saved one stays in “Your older notes and records” and in the
 *            exported file
 *
 * tests/plan-steps.test.mjs fails if state.js knows a kind this list doesn't. */
(function (root) {
  'use strict';
  const of = (use, types) => types.map(t => [t, use]);
  const AltioraPlanSteps = Object.fromEntries([
    ...of('plan', ['own', 'suggested', 'deadline', 'subject-check', 'ask-school', 'date-check', 'missed-date', 'late-options', 'test-check', 'test-book', 'test-late',
      'reference', 'draft', 'review', 'settle-list', 'predicted', 'final-check', 'submit', 'interview-check', 'offer-conditions', 'compare-offers', 'next-route',
      'exam-dates', 'exam-check', 'results-plan', 'results-check', 'results-help', 'enrol']),
    ...of('place', ['subjects', 'add-subjects', 'source-check', 'compare', 'find-course', 'test-choose', 'test-again', 'test-reason', 'interview-practise', 'story', 'notes', 'deadline-check']),
    ...of('retired', ['grades', 'test', 'project', 'agenda', 'meeting', 'practice', 'log-grade', 'fix-concepts', 'fix-application', 'fix-timing', 'fix-technique', 'fix-careless', 'fix-practice', 'error-pattern',
      'activity', 'reflect', 'field-review', 'visit', 'term-review', 'decide', 'year-plan', 'exam-plan', 'opportunity',
      'test-try', 'test-timed', 'test-sections', 'test-review', 'test-topic',
      'project-feedback', 'project-change', 'project-reflect', 'project-start', 'project-aim', 'project-first', 'project-step', 'project-needs', 'project-assume', 'project-improve', 'project-measure', 'project-write', 'project-review', 'project-next']),
  ]);
  if (typeof module !== 'undefined' && module.exports) module.exports = AltioraPlanSteps;
  else root.AltioraPlanSteps = AltioraPlanSteps;
}(globalThis));
