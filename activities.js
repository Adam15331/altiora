// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — activities.js: things to try in six fields, at little or no
 * cost, for ages 14 to 18.
 *
 * Every activity has a finishable first attempt, an output, and a question
 * to answer afterwards. None claims to help an application, and none states
 * a fact about a university. Two activities of one field differ in kind, so
 * comparing fields compares the work, not the topic.
 *
 * STAGES is the order a project grows in. A student who has already made
 * something starts at "show it to someone", not at a new project.
 *
 * Browser: `AltioraActivities`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  /** @typedef {{id: string, title: string, minutes: number, steps: string[], output: string, reflect: string}} Activity */

  /** @type {Record<string, {label: string, activities: Activity[]}>} */
  const FIELDS = {
    engineering: { label: 'Engineering', activities: [
      { id: 'eng-bridge', title: 'Build a paper bridge and find where it fails', minutes: 40, steps: ['Span 25 cm between two books using three sheets of paper and tape.', 'Add coins until it fails. Note where and how.', 'Change one thing and test it again.'], output: 'Two loads, a sketch of each failure, and the change you made.', reflect: 'Did you enjoy finding out why it failed, or only building it?' },
      { id: 'eng-estimate', title: 'Work out what a household device costs to run', minutes: 30, steps: ['Pick a device and find its power rating on the label.', 'Estimate how long it runs each week.', 'Calculate the energy and the cost, and say what you assumed.'], output: 'One page of working with your assumptions listed.', reflect: 'Was the calculation satisfying, or something to get through?' },
    ] },
    cs: { label: 'Computing', activities: [
      { id: 'cs-automate', title: 'Automate one boring task', minutes: 60, steps: ['Choose something you do by hand every week.', 'Write the steps in plain words.', 'Make a small program or spreadsheet that does one of them.'], output: 'Something that runs, and a list of what it can’t do yet.', reflect: 'When it broke, did you want to keep going?' },
      { id: 'cs-explain', title: 'Trace an algorithm by hand', minutes: 30, steps: ['Shuffle ten numbered cards.', 'Sort them using one fixed rule, and count the moves.', 'Try a second rule and compare the counts.'], output: 'Two counts and one sentence on why they differ.', reflect: 'Were you curious about why one rule was faster?' },
    ] },
    economics: { label: 'Economics', activities: [
      { id: 'econ-price', title: 'Track one price and explain it', minutes: 30, steps: ['Choose something sold in three shops.', 'Record the prices.', 'Write two reasons they could differ, and what would show you were wrong.'], output: 'A small table and half a page.', reflect: 'Did you want to test your reasons with more data?' },
      { id: 'econ-data', title: 'Question one chart in the news', minutes: 40, steps: ['Find a chart about jobs, prices or trade.', 'Find where its data comes from.', 'Write what it shows, and what it leaves out.'], output: 'Three sentences: claim, evidence, gap.', reflect: 'Was checking the evidence more interesting than the headline?' },
    ] },
    medicine: { label: 'Medicine', activities: [
      { id: 'med-listen', title: 'Interview someone about being cared for', minutes: 40, steps: ['Ask a relative or neighbour if they’d talk about a time they needed care.', 'Listen more than you speak. Don’t write their name.', 'Note what helped them that wasn’t treatment.'], output: 'Half a page with no names or details that identify them.', reflect: 'What was hard about only listening?' },
      { id: 'med-ethics', title: 'Argue both sides of a care decision', minutes: 30, steps: ['Take one question, such as who should be seen first when there aren’t enough beds.', 'Write the best case for two different answers.', 'Say which you’d choose, and what still worries you.'], output: 'One page with both cases.', reflect: 'Could you live with a decision that has no clean answer?' },
    ] },
    law: { label: 'Law', activities: [
      { id: 'law-rule', title: 'Read a rule closely', minutes: 30, steps: ['Take one school rule or a website’s terms.', 'Underline every word that could mean two things.', 'Write a case the rule doesn’t clearly cover, and decide it.'], output: 'Your decision and the words you relied on.', reflect: 'Did arguing over exact words interest you?' },
      { id: 'law-both', title: 'Argue the side you disagree with', minutes: 40, steps: ['Choose a public question you have a view on.', 'Write the strongest case against your view.', 'Ask someone to find its weakest point, and fix it.'], output: 'One page, with the change you made.', reflect: 'Did you enjoy making the other side stronger?' },
    ] },
    architecture: { label: 'Architecture', activities: [
      { id: 'arch-measure', title: 'Measure and redraw a room', minutes: 60, steps: ['Measure a room and draw it to scale.', 'Watch how people move through it.', 'Redraw it with one change, and say who it helps.'], output: 'Two drawings to the same scale.', reflect: 'Did you care more about how it looks or how it’s used?' },
      { id: 'arch-light', title: 'Record light in one space through a day', minutes: 30, steps: ['Choose one spot.', 'Sketch or photograph it at three times of day.', 'Write what the light makes the space good for each time.'], output: 'Three images with a line under each.', reflect: 'Did you start noticing other rooms?' },
    ] },
  };

  const STAGES = [
    { id: 'try', label: 'First attempt' },
    { id: 'feedback', label: 'Shown to someone else' },
    { id: 'change', label: 'Changed because of it' },
    { id: 'reflect', label: 'Written up' },
  ];

  /** The first activity of a field not done yet. @param {string} field @param {string[]} done */
  const next = (field, done = []) => FIELDS[field]?.activities.find(a => !done.includes(a.id)) ?? null;

  /** Two fields to compare: the student's own first, then the two that differ most in kind. @param {string[]} fields @returns {string[]} */
  function pair(fields) {
    const own = fields.filter(f => FIELDS[f]);
    for (const f of ['engineering', 'law', 'economics']) if (own.length < 2 && !own.includes(f)) own.push(f);
    return own.slice(0, 2);
  }

  const api = { FIELDS, STAGES, next, pair };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraActivities = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
