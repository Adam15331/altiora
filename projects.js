// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — projects.js: what a student's own project needs next.
 *
 * One project, one next step, read from the project's own record. There is no
 * second plan: counsel.js ranks the step with everything else, timeline.js
 * gives it a day, and roadmap.js shows milestones that have a date.
 *
 *   aim          what it's for and what finished looks like, once
 *   milestones   the student's own, in order, before anything Altiora suggests
 *   small        first version → feedback → one change → write it up → done
 *   live         people use it, or it's bigger than that: rounds of understand,
 *                test a guess, improve, measure, write down, look back. After
 *                each round the student chooses to go on, finish or rest.
 *
 * What a step produced is added to the project's `log` and never replaced, so
 * finishing, pausing or changing direction loses nothing. story() turns that
 * record into a story bank entry when the student asks for one.
 *
 * Every step is a suggestion. None is something a university asks for.
 *
 * Pure. Browser: `AltioraProjects`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const KINDS = [
    { id: 'product', label: 'Something people use', hint: 'a website, a tool, a guide' },
    { id: 'build', label: 'Something I make or design', hint: 'an object, a drawing, a model' },
    { id: 'inquiry', label: 'Something I’m finding out', hint: 'research, an experiment, an essay' },
    { id: 'group', label: 'Something I run or help with', hint: 'a club, an event, volunteering' },
  ];
  /** @type {Record<string, string>} */
  const USUAL = { cs: 'product', business: 'product', engineering: 'build', architecture: 'build' };
  const STAGES = [
    { id: 'idea', label: 'I have an idea', now: 'An idea so far.' },
    { id: 'try', label: 'I’ve made a first version', now: 'First version made.' },
    { id: 'feedback', label: 'Someone else has tried it', now: 'Someone else has tried it.' },
    { id: 'change', label: 'I changed it because of them', now: 'Changed because of what someone said.' },
    { id: 'live', label: 'People use it, or it’s already substantial', now: 'Under way, and past its first version.' },
    { id: 'reflect', label: 'I’m writing it up', now: 'Being written up.' },
    { id: 'done', label: 'It’s finished', now: 'Finished.' },
  ];
  const LOG = [
    { id: 'aim', label: 'Aim' }, { id: 'first', label: 'First version' }, { id: 'needs', label: 'What people need' }, { id: 'assume', label: 'Idea tested' }, { id: 'improve', label: 'Improved' },
    { id: 'measure', label: 'Measured' }, { id: 'write', label: 'Lesson' }, { id: 'review', label: 'Looked back' }, { id: 'note', label: 'Note' },
  ];
  // The order of a round. The aim comes before the first one.
  const ROUND = ['needs', 'assume', 'improve', 'measure', 'write', 'review'];

  /**
   * What each step is, for each kind of project. A second version is used in
   * every other round, so a long project isn't told the same thing twice.
   * @typedef {{text: string, ask: string, minutes: number, steps: string[]}} Move
   * @type {Record<string, Record<string, Move[]>>}
   */
  const MOVES = {
    needs: {
      product: [{ text: 'ask three people who use it what they came for', ask: 'What they came for, in their words', minutes: 45, steps: ['Choose three people who’ve used it, not close friends.', 'Ask what they were trying to do, and what they did before.', 'Write their words, not your summary.'] },
        { text: 'watch someone new use it, without helping', ask: 'Where they stopped or guessed', minutes: 40, steps: ['Find someone who’s never seen it.', 'Give them one thing to do, and stay quiet.', 'Write where they stopped, guessed or gave up.'] }],
      build: [{ text: 'ask the person it’s for what it must do', ask: 'What it must do, and what it must never do', minutes: 40, steps: ['Ask who’ll use it and when.', 'Write three things it must do, with a number for each if you can.', 'Ask what would make them stop using it.'] },
        { text: 'watch it being used where it will really be used', ask: 'What you hadn’t thought of', minutes: 40, steps: ['Take it to where it belongs.', 'Watch it being used, and don’t correct anyone.', 'Write what you hadn’t planned for.'] }],
      inquiry: [{ text: 'find what’s already known, and what isn’t', ask: 'The gap you could fill', minutes: 60, steps: ['Read two serious sources on your question.', 'Write where they agree.', 'Write one thing neither of them answers.'] },
        { text: 'find the strongest view against yours', ask: 'The best argument against you', minutes: 60, steps: ['Look for someone serious who disagrees.', 'Write their argument so that they’d accept it.', 'Say what evidence would settle it.'] }],
      group: [{ text: 'ask three people what they get out of it', ask: 'What they get out of it, and what they don’t', minutes: 40, steps: ['Ask someone who always comes, someone who’s new and someone who stopped.', 'Ask what would make it better for them.', 'Write their words.'] },
        { text: 'ask someone who doesn’t take part why not', ask: 'Why they don’t', minutes: 30, steps: ['Find two people it was meant for who don’t come.', 'Ask why, and don’t defend it.', 'Write the reason you could change.'] }],
    },
    assume: {
      product: [{ text: 'test one thing you’re assuming about the people who use it', ask: 'What you assumed, how you tested it, and what happened', minutes: 60, steps: ['Write three things that must be true for this to work.', 'Choose the one you’re least sure of.', 'Find the cheapest way to check it this week.'] },
        { text: 'offer one small change to a few people before you build it', ask: 'What they did, not only what they said', minutes: 45, steps: ['Describe or sketch the change.', 'Show it to four people and ask them to use it as if it existed.', 'Build it only if they tried to.'] }],
      build: [{ text: 'test the part you’re least sure of', ask: 'What you tested, and what happened', minutes: 60, steps: ['Name the part most likely to fail.', 'Test only that, before you build the rest.', 'Write the number you got and the number you need.'] },
        { text: 'push it until it fails, safely', ask: 'How it failed, and at what point', minutes: 60, steps: ['Decide what failing means.', 'Increase one thing at a time.', 'Record exactly how it failed.'] }],
      inquiry: [{ text: 'check one claim you’ve been taking for granted', ask: 'The claim, and what you found', minutes: 60, steps: ['Underline every claim you haven’t supported.', 'Choose the one that matters most.', 'Look for evidence both ways.'] },
        { text: 'test your method on something you already know', ask: 'Whether your method gave the right answer', minutes: 60, steps: ['Find a case with a known answer.', 'Run your method on it.', 'If it’s wrong, fix the method before you go on.'] }],
      group: [{ text: 'try one session a different way', ask: 'What you changed, and what happened', minutes: 60, steps: ['Choose one thing you’ve always done the same way.', 'Change it once.', 'Ask people afterwards which they’d choose.'] }],
    },
    improve: {
      product: [{ text: 'fix the problem that stopped the most people', ask: 'The problem, what you changed, and what happened next', minutes: 90, steps: ['Look back at what people told you.', 'Choose the problem that stopped the most of them, not the most interesting one.', 'Fix it, and show it to one of them.'] },
        { text: 'take something away', ask: 'What you removed, and whether anyone missed it', minutes: 60, steps: ['List every part of it.', 'Choose one that few people use.', 'Remove it, and see whether it’s easier to use.'] }],
      build: [{ text: 'change one thing because of a test', ask: 'What you changed, and why', minutes: 90, steps: ['Choose the worst result so far.', 'Find its cause before you change anything.', 'Change one thing, and test it the same way.'] }],
      inquiry: [{ text: 'rewrite the weakest part', ask: 'What was weak, and what you changed', minutes: 75, steps: ['Ask someone which part convinced them least.', 'Find out whether it needs evidence or clearer writing.', 'Fix it, and show them again.'] }],
      group: [{ text: 'change one thing people asked for', ask: 'What you changed, and what happened next', minutes: 60, steps: ['Choose the request you heard most.', 'Do it for the next session.', 'Tell people it was their idea.'] }],
    },
    measure: {
      product: [{ text: 'count one thing that shows whether it helps', ask: 'What you counted, and the number', minutes: 40, steps: ['Choose a number that would fall if it stopped helping, such as people who come back.', 'Count it without collecting personal details.', 'Write it down with today’s date.'] },
        { text: 'count the same thing again, and compare', ask: 'The number then and now, and what else could explain it', minutes: 30, steps: ['Find the last number you wrote down.', 'Count it the same way.', 'Say what else could have changed it.'] }],
      build: [{ text: 'measure it against what it had to do', ask: 'What you measured, and the result', minutes: 45, steps: ['Find the numbers you set at the start.', 'Measure each one three times.', 'Say which it meets and which it doesn’t.'] }],
      inquiry: [{ text: 'say how sure you are, and why', ask: 'What your evidence shows, and what it doesn’t', minutes: 45, steps: ['List your findings from surest to least sure.', 'For the surest, write what could still make it wrong.', 'Cut anything you can’t support.'] }],
      group: [{ text: 'count one thing that shows whether it’s working', ask: 'What you counted, and the number', minutes: 30, steps: ['Choose something simple, such as how many come back a third time.', 'Count it for a month.', 'Write it down with today’s date.'] }],
    },
    write: {
      product: [{ text: 'write down the hardest decision you made', ask: 'The decision, the other option, and what you’d do now', minutes: 25, steps: ['Choose one decision you argued with yourself about.', 'Write what else you could have done.', 'Say what you’d do now, knowing what happened.'] },
        { text: 'write down something that didn’t work', ask: 'What didn’t work, and what it taught you', minutes: 25, steps: ['Choose something you dropped or got wrong.', 'Write what you expected.', 'Write how you found out, and what you do differently.'] }],
    },
    review: {
      product: [{ text: 'look back, and choose what’s next', ask: 'What changed since you last looked', minutes: 20, steps: ['Read what you’ve recorded so far.', 'Say what’s different because of it.', 'Choose: keep going, finish or rest it.'] }],
    },
  };
  /** Is it past its first loop? @param {any} p */
  const kindOf = p => p.kind || USUAL[p.field] || 'inquiry';
  /** @param {string} step @param {any} p @param {number} [round] @returns {Move | null} */
  function move(step, p, round = 0) {
    const list = MOVES[step]?.[kindOf(p)] ?? MOVES[step]?.product;
    return list ? list[round % list.length] : null;
  }
  const FEEDBACK = /** @type {Record<string, [string, number]>} */ ({ product: ['watch someone use it', 40], build: ['put it in front of someone and watch', 40], inquiry: ['ask someone to read it and mark what’s unclear', 40], group: ['ask someone who took part what they’d change', 30] });
  const FIRST = /** @type {Record<string, [string, number]>} */ ({ product: ['make the smallest version that works', 90], build: ['make a rough first version', 90], inquiry: ['write one page with what you know so far', 60], group: ['run it once, small', 60] });

  /** Looked back on this many times and carried on. @param {any} p */
  const roundOf = p => (p.log ?? []).filter((/** @type {any} */ x) => x.kind === 'review').length;
  /** @param {any} p */
  function thisRound(p) {
    const l = p.log ?? [], i = l.map((/** @type {any} */ x) => x.kind).lastIndexOf('review');
    return new Set(l.slice(i + 1).map((/** @type {any} */ x) => x.kind));
  }
  const active = (/** @type {any} */ p) => p.stage !== 'done' && !p.pausedOn;

  /**
   * The next step of a project, or null when it's finished or resting. `id` is
   * unique to this step of this project, so a finished step never comes back.
   * @param {any} p
   * @returns {{id: string, type: string, text: string, minutes: number, why: string, date?: string, move?: string, round?: number, milestone?: string} | null}
   */
  function next(p) {
    if (!active(p)) return null;
    const k = kindOf(p), logged = new Set((p.log ?? []).map((/** @type {any} */ x) => x.kind)), m = (p.milestones ?? []).find((/** @type {any} */ x) => !x.doneOn), aimed = !!p.goal || logged.has('aim');
    if (!aimed && ['idea', 'live'].includes(p.stage)) return { id: 'aim', type: 'project-aim', text: 'say what it’s for, and what finished would look like', minutes: 15, why: p.stage === 'live' ? 'You’ve already made something real. A clear aim decides which of the many things you could do next is worth doing.' : 'One clear aim makes the first step obvious.' };
    if (m) {
      const n = p.milestones.filter((/** @type {any} */ x) => x.doneOn).length;
      return { id: `m:${m.id}`, type: 'project-step', text: m.text.charAt(0).toLowerCase() + m.text.slice(1), minutes: m.minutes, date: m.date || undefined, milestone: m.id, why: n ? `${n} of ${p.milestones.length} parts are done. This is the next one.` : `The first of ${p.milestones.length === 1 ? 'its parts' : `${p.milestones.length} parts`}. You can change them at any time.` };
    }
    if (p.stage === 'idea') return p.milestones?.length || logged.has('first') ? { id: 'try', type: 'project-feedback', text: FEEDBACK[k][0], minutes: FEEDBACK[k][1], why: 'You’ve made something. Seeing how someone else takes it will teach you more than starting another.' }
      : { id: 'first', type: 'project-first', text: FIRST[k][0], minutes: FIRST[k][1], why: 'A rough first version teaches you more than a better plan.' };
    if (p.stage === 'try') return { id: 'try', type: 'project-feedback', text: FEEDBACK[k][0], minutes: FEEDBACK[k][1], why: 'You’ve made something. Seeing how someone else takes it will teach you more than starting another.' };
    if (p.stage === 'feedback') return { id: 'feedback', type: 'project-change', text: 'fix one thing they found', minutes: 60, why: 'You know what someone found hard. Fixing it is what makes this a real project.' };
    if (p.stage === 'change' || p.stage === 'reflect') return { id: p.stage, type: 'project-reflect', text: 'write up what changed', minutes: 20, why: 'Write it up while you remember why you changed it.' };
    const round = roundOf(p), have = thisRound(p), step = ROUND.find(x => !have.has(x)) ?? 'review', mv = /** @type {Move} */ (move(step, p, round));
    return { id: `r${round}:${step}`, type: `project-${step}`, text: mv.text, minutes: mv.minutes, move: step, round, why: WHY[step] };
  }
  const WHY = /** @type {Record<string, string>} */ ({
    needs: 'It exists and it works. What helps most now is knowing what people really need from it.', assume: 'Every project rests on a guess. Checking one early is cheaper than finding out late.',
    improve: 'You have real evidence. Use it on the one change that matters most.', measure: 'A number you can trust shows whether the work made a difference.',
    write: 'The reasons behind a decision fade quickly, and they’re the part worth remembering.', review: 'A long project goes better when you choose to continue it, not only because you started.',
  });

  /**
   * How far the student has shown they can go in a field: 0 try it once,
   * 1 a few weeks, 2 a term or more. Read from what they've made and done.
   * Something substantial in another field lifts the start here to 1.
   * @param {{field: string, projects?: any[], tried?: any[], experience?: any[]}} p
   *   tried: finished activity steps · experience: story bank entries ({type, fields})
   */
  function levelIn({ field, projects = [], tried = [], experience = [] }) {
    const big = (/** @type {any} */ p) => p.stage === 'live' || (p.log ?? []).length >= 4 || (['reflect', 'done'].includes(p.stage) && (p.milestones ?? []).filter((/** @type {any} */ m) => m.doneOn).length >= 4);
    const here = projects.filter(p => p.field === field || !p.field);
    if (here.some(big)) return 2;
    const made = here.some(p => p.stage !== 'idea') || experience.some(e => ['project', 'competition', 'award', 'work', 'selftaught'].includes(e.type) && (e.fields ?? []).includes(field));
    return made || tried.some(i => i.params?.field === field && i.outcome === 'liked') || projects.some(big) ? 1 : 0;
  }

  /** A project as a story bank entry, from its own record. @param {any} p */
  function story(p) {
    const said = (/** @type {string[]} */ kinds) => (p.log ?? []).filter((/** @type {any} */ x) => kinds.includes(x.kind) && x.text.trim()).map((/** @type {any} */ x) => x.text.trim()), join = (/** @type {any[]} */ l) => l.filter(Boolean).join('\n').slice(0, 1000);
    const parts = (p.milestones ?? []).filter((/** @type {any} */ m) => m.doneOn).map((/** @type {any} */ m) => m.text);
    return { type: 'project', title: p.title, fields: p.field ? [p.field] : [], situation: join([p.goal, p.feedback, ...said(['needs'])]), whatIDid: join([p.change, ...said(['first', 'assume', 'improve']), ...(p.change || said(['first', 'assume', 'improve']).length ? [] : parts)]),
      whatItTaught: join([p.reflection, ...said(['write'])]), description: join([p.outcome, ...said(['measure'])]) };
  }

  /** A project from the library, ready to be changed by the student. @param {any} item @param {string} field */
  const fromLibrary = (item, field) => ({ title: item.name ?? item.title, field, stage: 'idea', kind: item.kind, activity: item.id, goal: item.goal, outcome: item.outcome, milestones: item.parts.map((/** @type {[string, number]} */ [text, minutes]) => ({ text, minutes })) });

  const api = { KINDS, STAGES, LOG, ROUND, MOVES, USUAL, kindOf, move, roundOf, active, next, levelIn, story, fromLibrary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraProjects = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
