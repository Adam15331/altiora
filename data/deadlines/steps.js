/* Altiora: data/deadlines/steps.js. What a recorded date asks a student to do, and which way of applying it is for.
 *
 * It adds no date and changes none: every date, quote and source stays in data/deadlines/<year>.js, and each condition
 * here is the one that record's own title and note already state. deadlines.js joins the two by record id.
 *
 *   ROUTES  two ways of applying to the same course, each with its own dates. Only the student can say which is theirs. It is
 *           never worked out from their qualification.
 *           when   the condition, for “if you’re applying …”
 *           none   said for a route whose closing date Altiora doesn't hold
 *   STEPS   by record id: the action, the button once it is done, and the question once its day has gone
 *   PORTFOLIOS  by course: a portfolio takes longer than the weeks before a date, so starting one is a step of its own.
 *           all    true: every applicant sends one. false: only applicants the university asks
 *           why    what its own page says, never a date to start by. No university here sets one
 *           after  true: it is asked for once the student has applied, so the step can outlast the closing date
 *           recheck  said with the step while the record isn't fully confirmed
 *           sent   the recorded dates that ask for it to be sent. Near one of them, that step takes over
 *         Optional portfolios (most US universities) are never a step: the course page says they are optional. */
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
  const PORTFOLIOS = {
    'hk-architecture-hku': { name: 'HKU', all: true, after: true, why: 'HKU requires one, of up to five A4 pages. It emails you how to send it after you apply. If you’ve applied and had no email, ask HKU.',
      source: { url: 'https://www.arch.hku.hk/programmes/arch/bachelor-of-arts-in-architectural-studies/admissions/', label: 'HKU: portfolio' } },
    'hk-architecture-cuhk': { name: 'CUHK', all: true, why: 'CUHK requires one, of up to 15 A4 pages.', sent: ['cuhk-architecture-portfolio-2027', 'cuhk-architecture-jupas-portfolio-2027'],
      source: { url: 'https://www.arch.cuhk.edu.hk/programmes/admissions/ug-architecture-studies/', label: 'CUHK: portfolio' } },
    'es-architecture-ie': { name: 'IE University', all: true, why: 'IE University requires one.',
      source: { url: 'https://www.ie.edu/university/admission/admission-process/application-form/', label: 'IE University: portfolio' } },
    'sg-architecture-ntu': { name: 'NTU', all: true, why: 'NTU requires one, with a video, creative work and a drawing, and doesn’t review late work. Its page gives the last day for your qualification.',
      source: { url: 'https://www.ntu.edu.sg/adm/programmes/undergraduate-admissions/adm-admission-requirements', label: 'NTU: portfolio' } },
    'uk-architecture-ucl': { name: 'UCL', all: false, after: true, why: 'UCL asks for one if you meet, or are likely to meet, its requirements. Don’t send it until UCL asks.', recheck: 'Altiora last read UCL’s page in October 2026, so check it first.',
      source: { url: 'https://www.ucl.ac.uk/study/prospective-students/undergraduate/courses/architecture-bsc', label: 'UCL: portfolio' } },
    'hk-architecture-polyu': { name: 'PolyU', all: false, after: true, why: 'PolyU asks the applicants it selects.',
      source: { url: 'https://www.polyu.edu.hk/study/ug/jee/2027/js3214', label: 'PolyU: portfolio' } },
  };
  const api = { ROUTES, STEPS, PORTFOLIOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraDeadlineSteps = api;
}(globalThis));
