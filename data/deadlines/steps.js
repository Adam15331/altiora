/* Altiora: data/deadlines/steps.js. What a recorded date asks a student to do, and which way of applying it is for.
 *
 * It adds no date and changes none: every date, quote and source stays in data/deadlines/<year>.js, and each condition
 * here is the one that record's own title and note already state. deadlines.js joins the two by record id.
 *
 *   ROUTES  two ways of applying to the same course, each with its own dates. Only the student can say which is theirs. It is
 *           never worked out from their qualification.
 *           when   the condition, for “if you’re applying …”
 *           none   said for a route whose closing date Altiora doesn't hold
 *   STEPS   by record id: the action, the button once it is done, and the question once its day has gone */
(function (root) {
  'use strict';
  const ROUTES = {
    jupas: { ask: 'Are you applying to CUHK Architecture through JUPAS?', why: 'JUPAS is Hong Kong’s joint application system. Applying through it has different dates from applying to CUHK directly. Your school can tell you which you’re using.',
      labels: { yes: 'Yes, through JUPAS', no: 'No, directly to CUHK' }, said: { yes: 'You’re applying to CUHK through JUPAS.', no: 'You’re applying to CUHK directly, outside JUPAS.' }, when: { yes: 'through JUPAS', no: 'outside JUPAS' },
      none: { yes: { title: 'Apply through JUPAS for CUHK Architecture', why: 'Altiora doesn’t have the JUPAS closing date. Check it with your school now.' } } },
    'cao-eu': { ask: 'Are you applying to Trinity College Dublin Medicine as an EU applicant?', why: 'EU applicants apply through the CAO and need the HPAT-Ireland test. If you’re not sure which you are, ask Trinity.',
      labels: { yes: 'Yes', no: 'No' }, said: { yes: 'You’re applying to Trinity Medicine as an EU applicant.', no: 'You’re not applying to Trinity Medicine as an EU applicant.' }, when: { yes: 'as an EU applicant through the CAO', no: 'outside the CAO' } },
  };
  const STEPS = {
    'cuhk-architecture-application-2027': { route: 'jupas', is: 'no' },
    'cuhk-architecture-question-2027': { route: 'jupas', is: 'no', do: 'Get your drawing test question for CUHK Architecture', why: 'Your drawings are due within a week of getting it.', done: 'I’ve got it', ask: 'Did you get your drawing test question for CUHK Architecture?', about: 'the drawing test question' },
    'cuhk-architecture-portfolio-2027': { route: 'jupas', is: 'no', do: 'Send CUHK your portfolio and drawing test', why: 'Send the portfolio by 7 January.', done: 'I’ve sent them', ask: 'Did you send CUHK your portfolio and drawing test?', about: 'your portfolio and drawing test' },
    'cuhk-architecture-jupas-question-2027': { route: 'jupas', is: 'yes', do: 'Get your drawing test question for CUHK Architecture', why: 'It’s only for students who make this a band A choice.', done: 'I’ve got it', ask: 'Did you get your drawing test question for CUHK Architecture?', about: 'the drawing test question' },
    'cuhk-architecture-jupas-portfolio-2027': { route: 'jupas', is: 'yes', do: 'Send CUHK your portfolio, and your drawing test if you were set one', why: 'Send the portfolio as early as you can.', done: 'I’ve sent it', ask: 'Did you send CUHK your portfolio?', about: 'your portfolio' },
    'hpat-registration-close-2027': { route: 'cao-eu', is: 'yes', do: 'Register for the HPAT-Ireland test', why: 'Late registration costs extra and closes on 25 January 2027.', done: 'I’ve registered', ask: 'Did you register for the HPAT-Ireland test?', about: 'the HPAT-Ireland test' },
  };
  const api = { ROUTES, STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraDeadlineSteps = api;
}(globalThis));
