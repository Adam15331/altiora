// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — activities.js: things to try and to make in every field Altiora
 * covers, at little or no cost, for ages 14 to 18.
 *
 *   activities  exploration: one sitting, to find out whether you like the work
 *   projects    development (a few weeks) and extension (a term or more). Each
 *               is a starting plan: starting one makes it the student's own
 *               project (projects.js), with its parts as milestones to change.
 *
 * None claims to help an application, none states a fact about a university,
 * and nothing here is required by one. Each has a finishable first part, an
 * output and a question to answer. Work with people asks for their agreement
 * and leaves out who they are.
 *
 * choose() starts from what the student has already shown they can do: it
 * never goes back below that (projects.js levelIn).
 *
 * Browser: `AltioraActivities`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  /** @typedef {{id: string, title: string, minutes: number, steps: string[], output: string, reflect: string}} Activity */
  /** @typedef {{id: string, level: 'develop' | 'extend', title: string, name: string, kind: string, weeks: number, needs: string, goal: string, outcome: string, parts: Array<[string, number]>}} Project */

  /** @type {Record<string, {label: string, activities: Activity[], projects: Project[]}>} */
  const FIELDS = {
    engineering: { label: 'Engineering', activities: [
      { id: 'eng-bridge', title: 'Build a paper bridge and find where it fails', minutes: 40, steps: ['Span 25 cm between two books using three sheets of paper and tape.', 'Add coins until it fails. Note where and how.', 'Change one thing and test it again.'], output: 'Two loads, a sketch of each failure, and the change you made.', reflect: 'Did you enjoy finding out why it failed, or only building it?' },
      { id: 'eng-estimate', title: 'Work out what a household device costs to run', minutes: 30, steps: ['Pick a device and find its power rating on the label.', 'Estimate how long it runs each week.', 'Calculate the energy and the cost, and say what you assumed.'], output: 'One page of working with your assumptions listed.', reflect: 'Was the calculation satisfying, or something to get through?' },
      { id: 'eng-system', title: 'Find out how one everyday system works', minutes: 40, steps: ['Choose a lift, a bike gear, a tap or a traffic light.', 'Draw its parts and what each one does.', 'Say which part you’d expect to fail first, then check.'], output: 'A labelled drawing and one surprise.', reflect: 'Did you want to take it apart?' },
    ], projects: [
      { id: 'eng-prototype', level: 'develop', title: 'Design and test something that solves a small problem at home', name: 'Small-problem prototype', kind: 'build', weeks: 5, needs: 'Card, tape or whatever you have', goal: 'Fix one small problem for someone at home.', outcome: 'A working version, and a record of what each test changed.',
        parts: [['Watch the problem happen three times and measure it', 45], ['Sketch three ideas and choose one, with a reason', 45], ['Build the roughest version that could work', 90], ['Test it, and write down exactly how it fails', 60], ['Change one thing and test it again', 60]] },
      { id: 'eng-compare', level: 'develop', title: 'Test one material or shape against another', name: 'Materials test', kind: 'inquiry', weeks: 4, needs: 'Card, string, weights you already have', goal: 'Find out which of two designs holds more, and why.', outcome: 'A results table, and an explanation someone could check.',
        parts: [['Choose what you’ll change, and keep everything else the same', 30], ['Run each test three times', 60], ['Plot the results and mark the odd ones', 45], ['Explain the result, and what would prove you wrong', 60]] },
      { id: 'eng-iterate', level: 'extend', title: 'Take one design through three versions', name: 'Three-version design', kind: 'build', weeks: 12, needs: 'Simple tools. Ask before using a workshop', goal: 'Design something real people will use, and improve it from evidence.', outcome: 'Three versions, the test results behind each change, and an engineering log.',
        parts: [['Agree what it must do with the person who’ll use it', 45], ['Set two numbers it has to reach', 30], ['Build and test version one', 120], ['Find the cause of the worst failure', 60], ['Build and test version two', 120], ['Give it to them for a week, and collect what happened', 60], ['Build version three and compare all three', 120]] },
      { id: 'eng-failure', level: 'extend', title: 'Investigate a real engineering failure', name: 'Failure investigation', kind: 'inquiry', weeks: 10, needs: 'Published reports, free online', goal: 'Explain what failed, why, and what changed afterwards.', outcome: 'A report with a model or calculation of your own.',
        parts: [['Choose a failure with a published official report', 45], ['Draw the chain of events from the report', 60], ['Model or calculate one step of it yourself', 120], ['Say which decision mattered most, with evidence', 60], ['Ask someone technical to challenge it', 45]] },
    ] },
    cs: { label: 'Computing', activities: [
      { id: 'cs-automate', title: 'Automate one boring task', minutes: 60, steps: ['Choose something you do by hand every week.', 'Write the steps in plain words.', 'Make a small program or spreadsheet that does one of them.'], output: 'Something that runs, and a list of what it can’t do yet.', reflect: 'When it broke, did you want to keep going?' },
      { id: 'cs-explain', title: 'Trace an algorithm by hand', minutes: 30, steps: ['Shuffle ten numbered cards.', 'Sort them using one fixed rule, and count the moves.', 'Try a second rule and compare the counts.'], output: 'Two counts and one sentence on why they differ.', reflect: 'Were you curious about why one rule was faster?' },
      { id: 'cs-break', title: 'Try to break something you use', minutes: 40, steps: ['Choose a form or a game you’re allowed to test.', 'Give it five inputs nobody would expect.', 'Write how you’d make it handle one of them.'], output: 'Five inputs and what happened.', reflect: 'Did you enjoy thinking of what could go wrong?' },
    ], projects: [
      { id: 'cs-tool', level: 'develop', title: 'Build a small tool for one real person', name: 'Tool for one person', kind: 'product', weeks: 6, needs: 'A computer', goal: 'Save one person time on something they do every week.', outcome: 'A tool they’ve used at least twice without your help.',
        parts: [['Watch them do it, and time it', 30], ['Write what it must do in three lines', 20], ['Build the smallest version that works', 120], ['Watch them use it, and don’t explain', 30], ['Fix what stopped them', 90]] },
      { id: 'cs-data', level: 'develop', title: 'Answer a question with a public data set', name: 'Data question', kind: 'inquiry', weeks: 5, needs: 'A computer', goal: 'Answer one question you care about, using data anyone can check.', outcome: 'A chart, the code or spreadsheet behind it, and what it can’t show.',
        parts: [['Write the question, and what answer would surprise you', 30], ['Find the data, and read how it was collected', 45], ['Clean it, and note every choice you made', 90], ['Make one chart that answers the question', 60], ['Write what it can’t show', 30]] },
      { id: 'cs-launch', level: 'extend', title: 'Build something strangers use, and improve it from what they do', name: 'My launched product', kind: 'product', weeks: 14, needs: 'A computer', goal: 'Solve a problem for people you don’t know.', outcome: 'A public version, evidence of how it’s used, and changes made because of it.',
        parts: [['Ask five people about the problem before you build', 60], ['Build the smallest useful version', 240], ['Put it where people can use it, with no personal data collected', 120], ['Get ten people to try it', 60], ['Choose one number that shows whether it helps', 30], ['Change it because of what you saw', 180]] },
      { id: 'cs-open', level: 'extend', title: 'Contribute to an open-source project', name: 'Open-source work', kind: 'group', weeks: 10, needs: 'A computer, and a parent’s agreement to an online account', goal: 'Improve something other people already rely on.', outcome: 'One accepted change, and what the review taught you.',
        parts: [['Use the project and read how it accepts changes', 60], ['Find one small problem you can reproduce', 60], ['Fix it in your own copy, with a test', 120], ['Send it, and answer the review politely', 60], ['Take on a second, harder one', 150]] },
    ] },
    economics: { label: 'Economics', activities: [
      { id: 'econ-price', title: 'Track one price and explain it', minutes: 30, steps: ['Choose something sold in three shops.', 'Record the prices.', 'Write two reasons they could differ, and what would show you were wrong.'], output: 'A small table and half a page.', reflect: 'Did you want to test your reasons with more data?' },
      { id: 'econ-data', title: 'Question one chart in the news', minutes: 40, steps: ['Find a chart about jobs, prices or trade.', 'Find where its data comes from.', 'Write what it shows, and what it leaves out.'], output: 'Three sentences: claim, evidence, gap.', reflect: 'Was checking the evidence more interesting than the headline?' },
      { id: 'econ-choice', title: 'Work out why people choose the queue they choose', minutes: 40, steps: ['Watch two queues or two bus stops for 20 minutes.', 'Count what people do.', 'Give one reason based on cost, and one that isn’t.'], output: 'Your counts and two reasons.', reflect: 'Did you want a bigger sample?' },
    ], projects: [
      { id: 'econ-survey', level: 'develop', title: 'Test an economic idea on people you know', name: 'Economics survey', kind: 'inquiry', weeks: 5, needs: 'Paper or a spreadsheet', goal: 'Find out whether people do what a textbook says they do.', outcome: 'A short report with your data and its limits.',
        parts: [['Choose one idea, such as what happens when a price rises', 30], ['Write five questions that don’t hint at an answer', 45], ['Ask 20 people, with no names', 90], ['Compare what you found with the idea', 60], ['Write what your 20 people can’t tell you', 30]] },
      { id: 'econ-brief', level: 'develop', title: 'Write a two-page brief on one local decision', name: 'Local decision brief', kind: 'inquiry', weeks: 4, needs: 'Public data, free online', goal: 'Help someone decide something that’s really being decided.', outcome: 'Two pages: the options, who gains and who pays.',
        parts: [['Choose a real local decision', 30], ['List who it affects and how', 45], ['Find two pieces of data', 60], ['Write the case for each option', 60], ['Recommend one, and say what would change your mind', 45]] },
      { id: 'econ-paper', level: 'extend', title: 'Write an original research paper', name: 'Research paper', kind: 'inquiry', weeks: 14, needs: 'Public data, free online', goal: 'Answer one narrow economic question with evidence you gathered yourself.', outcome: 'A paper of about 2,000 words that someone else has criticised.',
        parts: [['Narrow your topic to one question data could answer', 60], ['Read three serious sources and note where they disagree', 150], ['Collect your data and describe it honestly', 150], ['Test your idea against at least one other explanation', 120], ['Write a full draft', 180], ['Give it to someone who’ll argue with it', 45], ['Rewrite the weakest section', 90]] },
      { id: 'econ-model', level: 'extend', title: 'Build a simple model and test it against the past', name: 'Economic model', kind: 'inquiry', weeks: 10, needs: 'A spreadsheet', goal: 'See how far a few assumptions can explain something real.', outcome: 'A working model, and a clear account of where it fails.',
        parts: [['Choose something with ten years of public data', 45], ['Write your assumptions in plain words', 45], ['Build the model in a spreadsheet', 120], ['Compare it with what happened', 60], ['Change one assumption and explain the difference', 60]] },
    ] },
    medicine: { label: 'Medicine', activities: [
      { id: 'med-listen', title: 'Interview someone about being cared for', minutes: 40, steps: ['Ask a relative or neighbour if they’d talk about a time they needed care.', 'Listen more than you speak. Don’t write their name.', 'Note what helped them that wasn’t treatment.'], output: 'Half a page with no names or details that identify them.', reflect: 'What was hard about only listening?' },
      { id: 'med-ethics', title: 'Argue both sides of a care decision', minutes: 30, steps: ['Take one question, such as who should be seen first when there aren’t enough beds.', 'Write the best case for two different answers.', 'Say which you’d choose, and what still worries you.'], output: 'One page with both cases.', reflect: 'Could you live with a decision that has no clean answer?' },
      { id: 'med-claim', title: 'Check one health claim', minutes: 40, steps: ['Find a health claim in an advert or a post.', 'Look for the study behind it.', 'Write what the study really showed, and on whom.'], output: 'Claim, evidence and the gap between them.', reflect: 'Did you want to keep digging?' },
    ], projects: [
      { id: 'med-volunteer', level: 'develop', title: 'Help regularly somewhere people need it', name: 'Volunteering', kind: 'group', weeks: 8, needs: 'An organisation that takes volunteers your age', goal: 'Be useful to the same people for long enough to learn something.', outcome: 'Eight weeks of notes on what you saw, with nobody identifiable.',
        parts: [['Find a place that takes volunteers your age, and ask a parent', 45], ['Agree a regular time you can keep', 20], ['Go for three weeks, and write one thing after each visit', 120], ['Ask someone there what’s hardest about their work', 30], ['Write what changed in how you see it', 45]] },
      { id: 'med-review', level: 'develop', title: 'Compare what different studies say about one question', name: 'Study comparison', kind: 'inquiry', weeks: 5, needs: 'Free summaries online', goal: 'Find out why good studies can disagree.', outcome: 'One page a friend could follow, with your sources.',
        parts: [['Choose a question that isn’t about your own health', 30], ['Find three studies or official summaries', 60], ['Note who was studied, how many and for how long', 60], ['Explain why they differ', 60]] },
      { id: 'med-explain', level: 'extend', title: 'Make a health topic clear to people who find it confusing', name: 'Health explainer', kind: 'product', weeks: 12, needs: 'Official health information as your source', goal: 'Help one group understand something that official leaflets explain badly.', outcome: 'A guide tested on real readers and checked by someone qualified.',
        parts: [['Choose the group and the topic, and ask them what confuses them', 60], ['Collect what official sources say', 90], ['Draft it, with no medical advice of your own', 120], ['Test it on five readers and note where they stop', 60], ['Ask a teacher or health worker to check it', 30], ['Rewrite it, and give it to the people it’s for', 90]] },
      { id: 'med-data', level: 'extend', title: 'Investigate a public health question with open data', name: 'Public health data', kind: 'inquiry', weeks: 12, needs: 'Public data, free online', goal: 'Find a pattern in health data, and be honest about what causes it.', outcome: 'A report that separates what you found from what you suspect.',
        parts: [['Choose a question and a public data set', 60], ['Read how the data was collected', 45], ['Plot it for two groups or two places', 90], ['List every other explanation for the pattern', 60], ['Write it up, with its limits first', 120]] },
    ] },
    law: { label: 'Law', activities: [
      { id: 'law-rule', title: 'Read a rule closely', minutes: 30, steps: ['Take one school rule or a website’s terms.', 'Underline every word that could mean two things.', 'Write a case the rule doesn’t clearly cover, and decide it.'], output: 'Your decision and the words you relied on.', reflect: 'Did arguing over exact words interest you?' },
      { id: 'law-both', title: 'Argue the side you disagree with', minutes: 40, steps: ['Choose a public question you have a view on.', 'Write the strongest case against your view.', 'Ask someone to find its weakest point, and fix it.'], output: 'One page, with the change you made.', reflect: 'Did you enjoy making the other side stronger?' },
      { id: 'law-case', title: 'Read one real judgment’s summary', minutes: 40, steps: ['Open a court’s own website and choose a press summary.', 'Write what each side wanted, in one line.', 'Write the reason that decided it.'], output: 'Three lines: one side, the other side, the reason.', reflect: 'Did you want to read the full judgment?' },
    ], projects: [
      { id: 'law-moot', level: 'develop', title: 'Prepare and argue both sides of one case', name: 'Two-sided case', kind: 'group', weeks: 5, needs: 'Two friends', goal: 'Argue a position properly, then argue the opposite.', outcome: 'Two one-page arguments, and a judge’s notes.',
        parts: [['Choose a published case with two good sides', 45], ['Write the strongest argument for each side', 90], ['Ask a friend to be the judge, and argue it aloud', 45], ['Swap sides and do it again', 45], ['Write which argument surprised you', 30]] },
      { id: 'law-rights', level: 'develop', title: 'Write a plain guide to one law that affects students', name: 'Student law guide', kind: 'inquiry', weeks: 5, needs: 'Official legislation, free online', goal: 'Explain one rule accurately to someone who’s never read a law.', outcome: 'A one-page guide that says where its limits are.',
        parts: [['Choose one law and find its official text', 45], ['Mark the words that decide cases', 45], ['Write it in plain words without changing the meaning', 60], ['Ask two people to apply it to an example', 30], ['Fix what they got wrong', 45]] },
      { id: 'law-reform', level: 'extend', title: 'Argue for changing one rule, and answer the other side', name: 'Rule-change argument', kind: 'inquiry', weeks: 12, needs: 'Official sources, free online', goal: 'Make a case for one specific change that a critic would take seriously.', outcome: 'A 1,500-word argument with a reply to its best objection.',
        parts: [['Choose a rule and write what goes wrong under it', 60], ['Find how another country deals with it', 90], ['Write the exact words you’d change', 45], ['Write the argument', 120], ['Ask someone who disagrees to attack it', 45], ['Answer their best point in the text', 60]] },
      { id: 'law-club', level: 'extend', title: 'Run a regular debate or mock court at school', name: 'Debate or mock court', kind: 'group', weeks: 14, needs: 'A room and a teacher’s permission', goal: 'Give other people a place to argue well.', outcome: 'A run of sessions, and someone ready to take over.',
        parts: [['Ask a teacher for a room and permission', 20], ['Run one trial session with friends', 60], ['Ask what they’d change, and change it', 30], ['Run it every two weeks for a term', 240], ['Hand part of it to someone younger', 45]] },
    ] },
    architecture: { label: 'Architecture', activities: [
      { id: 'arch-measure', title: 'Measure and redraw a room', minutes: 60, steps: ['Measure a room and draw it to scale.', 'Watch how people move through it.', 'Redraw it with one change, and say who it helps.'], output: 'Two drawings to the same scale.', reflect: 'Did you care more about how it looks or how it’s used?' },
      { id: 'arch-light', title: 'Record light in one space through a day', minutes: 30, steps: ['Choose one spot.', 'Sketch or photograph it at three times of day.', 'Write what the light makes the space good for each time.'], output: 'Three images with a line under each.', reflect: 'Did you start noticing other rooms?' },
      { id: 'arch-how', title: 'Watch how people really use a public space', minutes: 40, steps: ['Sit in a square, a library or a school hall for 20 minutes.', 'Draw where people stop and where they don’t.', 'Say what the building is telling them to do.'], output: 'One annotated plan.', reflect: 'Did you want to change it?' },
    ], projects: [
      { id: 'arch-model', level: 'develop', title: 'Redesign one small space and make a model', name: 'Small-space model', kind: 'build', weeks: 6, needs: 'Card, a ruler and glue', goal: 'Make one space work better for the people who use it.', outcome: 'A scale model, and drawings before and after.',
        parts: [['Ask three people what’s wrong with the space', 30], ['Measure it and draw it to scale', 60], ['Sketch three different answers', 60], ['Build a card model of one', 120], ['Show it to them and note what they say', 30]] },
      { id: 'arch-study', level: 'develop', title: 'Draw one building until you understand it', name: 'Building study', kind: 'inquiry', weeks: 5, needs: 'Paper and a pencil', goal: 'Find out why one building looks the way it does.', outcome: 'Five drawings, each answering a question.',
        parts: [['Visit it, or find its drawings', 45], ['Draw its plan from memory, then check', 45], ['Draw how light gets in', 45], ['Draw how people move through it', 45], ['Write the one decision everything else follows from', 45]] },
      { id: 'arch-brief', level: 'extend', title: 'Design for a real person, from brief to final drawings', name: 'Design for a client', kind: 'build', weeks: 14, needs: 'Drawing materials or free software', goal: 'Take one real need through a complete design.', outcome: 'A set of drawings and a model, with the ideas you rejected.',
        parts: [['Interview the person and write a one-page brief', 60], ['Study two buildings that solved something similar', 90], ['Explore at least six ideas on paper', 120], ['Test the best two as rough models', 120], ['Take criticism from someone who doesn’t know you', 45], ['Draw the final version', 180]] },
      { id: 'arch-local', level: 'extend', title: 'Make a proposal for a neglected place near you', name: 'Neglected-place proposal', kind: 'group', weeks: 12, needs: 'A camera or sketchbook, daylight and company', goal: 'Show what one neglected place could become, with the people who use it.', outcome: 'A proposal you’ve shown to someone who could act on it.',
        parts: [['Record the place at different times, in daylight and with someone', 60], ['Ask ten people who pass it what they’d want', 60], ['Find out who owns or looks after it', 30], ['Draw two proposals: one cheap, one ambitious', 150], ['Show them to people there and change them', 60], ['Send it to whoever looks after the place', 30]] },
    ] },
    mathematics: { label: 'Mathematics', activities: [
      { id: 'math-unfamiliar', title: 'Spend 40 minutes on one problem you can’t do', minutes: 40, steps: ['Choose a problem that isn’t from your course.', 'Try small cases and write down everything, including dead ends.', 'Stop at 40 minutes and write what you’d try next.'], output: 'Your working, dead ends included.', reflect: 'Did being stuck annoy you or interest you?' },
      { id: 'math-two', title: 'Solve one problem in two different ways', minutes: 30, steps: ['Choose a problem you’ve already solved.', 'Find a completely different method.', 'Say what each method shows that the other hides.'], output: 'Two solutions side by side.', reflect: 'Did you care which was more elegant?' },
      { id: 'math-pattern', title: 'Find a pattern and try to break it', minutes: 30, steps: ['Draw dots on a circle, join them all and count the regions for 1 to 6 dots.', 'Guess the rule before you count six.', 'Check it.'], output: 'Your counts, your guess and what happened.', reflect: 'Did you want to know why it broke?' },
    ], projects: [
      { id: 'math-investigate', level: 'develop', title: 'Investigate one question past where your lessons stop', name: 'Maths investigation', kind: 'inquiry', weeks: 5, needs: 'Paper', goal: 'Follow one question until you can explain something you didn’t know.', outcome: 'A few pages with your own examples and one proof or counterexample.',
        parts: [['Choose a question, and write what you’d expect', 30], ['Work through at least five small cases', 60], ['State a pattern as exactly as you can', 30], ['Try to prove it, or find where it fails', 90], ['Explain it to someone who takes maths', 30]] },
      { id: 'math-model', level: 'develop', title: 'Model something real and check it', name: 'Maths model', kind: 'inquiry', weeks: 5, needs: 'A spreadsheet or paper', goal: 'Use maths to predict something you can then measure.', outcome: 'A model, a measurement, and why they differ.',
        parts: [['Choose something you can measure, such as how a drink cools', 20], ['Write your assumptions', 30], ['Make the model', 60], ['Measure it three times', 60], ['Explain the difference', 45]] },
      { id: 'math-expo', level: 'extend', title: 'Write the explanation you wish you’d had', name: 'Maths explanation', kind: 'product', weeks: 10, needs: 'Paper or a computer', goal: 'Teach one hard idea to people a year below you.', outcome: 'An article or video tested on real learners.',
        parts: [['Choose an idea that took you too long to understand', 30], ['Collect three explanations and what each leaves out', 60], ['Write or film your own', 150], ['Test it on two people and watch where they stop', 45], ['Rebuild that part', 90]] },
      { id: 'math-programme', level: 'extend', title: 'Work through a problem set harder than school', name: 'Hard problem set', kind: 'inquiry', weeks: 14, needs: 'Free problem sets online', goal: 'Get used to problems that take days.', outcome: 'A notebook of full solutions, with the ideas that unlocked them.',
        parts: [['Choose a free problem collection and pick ten', 30], ['Solve three, and write them up in full', 180], ['Study one solution better than yours', 45], ['Solve four more', 240], ['Explain the idea that unlocked most of them', 60], ['Try a past paper from a maths competition open to you', 120]] },
    ] },
    sciences: { label: 'Science', activities: [
      { id: 'sci-kitchen', title: 'Measure something nobody has measured for you', minutes: 40, steps: ['Drop a ball from five heights and record how high it bounces.', 'Plot it.', 'Say what your graph can’t tell you.'], output: 'A graph and one honest limit.', reflect: 'Did you want better equipment or a better question?' },
      { id: 'sci-news', title: 'Trace a science story back to its source', minutes: 40, steps: ['Find a science story in the news.', 'Find the study or the organisation behind it.', 'Write one thing the story left out.'], output: 'Story, source and what’s missing.', reflect: 'Was the source more interesting than the story?' },
      { id: 'sci-sky', title: 'Observe one thing for a week', minutes: 30, steps: ['Choose the moon, a plant or the temperature at one time of day.', 'Record it the same way each day.', 'Explain one change.'], output: 'Seven observations and one explanation.', reflect: 'Did you mind that it was slow?' },
    ], projects: [
      { id: 'sci-experiment', level: 'develop', title: 'Run a proper experiment at home', name: 'Home experiment', kind: 'inquiry', weeks: 5, needs: 'Safe household things only', goal: 'Answer one question with a fair test.', outcome: 'Data, a graph with its uncertainty, and a conclusion that doesn’t overreach.',
        parts: [['Write a question with one thing to change and one to measure', 30], ['Do a trial run and fix the method', 45], ['Repeat each measurement at least three times', 90], ['Plot it, and show the spread', 45], ['Write what it shows, and what it doesn’t', 45]] },
      { id: 'sci-citizen', level: 'develop', title: 'Take part in a real research project online', name: 'Citizen science', kind: 'group', weeks: 5, needs: 'A computer or phone', goal: 'Help scientists with real data, and learn what it’s for.', outcome: 'A record of what you did, and an explanation of the research.',
        parts: [['Choose a project that takes volunteers your age', 30], ['Do its tutorial and the first hour', 60], ['Read what the researchers want to find out', 45], ['Do three more sessions', 120], ['Explain the research to someone in two minutes', 20]] },
      { id: 'sci-long', level: 'extend', title: 'Follow one question for a whole term', name: 'Term-long question', kind: 'inquiry', weeks: 14, needs: 'Simple equipment. Ask a teacher about a lab', goal: 'Do an investigation long enough for the method to change.', outcome: 'A report with two rounds of results, and a method you improved.',
        parts: [['Read what’s already known, and find a gap you could fill', 120], ['Ask a science teacher to check that your plan is safe', 20], ['Collect the first round', 150], ['Find the biggest source of error', 45], ['Change the method and collect a second round', 150], ['Write it up as a short paper', 150]] },
      { id: 'sci-instrument', level: 'extend', title: 'Build an instrument and find out how good it is', name: 'Home-built instrument', kind: 'build', weeks: 10, needs: 'Cheap parts or a phone’s sensors', goal: 'Make something that measures, and know how far to trust it.', outcome: 'A working instrument with its accuracy tested.',
        parts: [['Choose what to measure, and how others do it', 60], ['Build the first version', 120], ['Compare it with something reliable, ten times', 60], ['Fix the largest error', 90], ['Use it to answer one question', 90]] },
    ] },
    business: { label: 'Business', activities: [
      { id: 'biz-why', title: 'Work out how one small shop makes money', minutes: 40, steps: ['Choose a small shop or stall.', 'List what it must pay for, and what it sells most of.', 'Estimate how many sales cover one day’s costs.'], output: 'One page of estimates, with your assumptions marked.', reflect: 'Did you want to ask the owner?' },
      { id: 'biz-complaint', title: 'Find a problem people already pay to solve', minutes: 30, steps: ['Ask three people what they last paid for because it annoyed them.', 'Write what they really wanted.', 'Say how you’d find out whether others want it too.'], output: 'Three problems and one test.', reflect: 'Were the answers what you expected?' },
      { id: 'biz-review', title: 'Read the bad reviews', minutes: 30, steps: ['Choose one product and read ten poor reviews.', 'Group the complaints.', 'Say which one you’d fix first, and what it might cost.'], output: 'Three groups and one choice.', reflect: 'Did you enjoy finding the pattern?' },
    ], projects: [
      { id: 'biz-test', level: 'develop', title: 'Test one idea without building it', name: 'Idea test', kind: 'product', weeks: 5, needs: 'Paper or a simple page', goal: 'Find out whether anyone wants something before you make it.', outcome: 'Evidence for or against, and a decision.',
        parts: [['Write the idea, and the one thing that must be true', 30], ['Ask eight people about the problem, not your idea', 90], ['Offer a rough version to three of them', 60], ['Count what they do, not what they say', 30], ['Decide: continue, change or stop', 30]] },
      { id: 'biz-case', level: 'develop', title: 'Study why one business changed direction', name: 'Business case study', kind: 'inquiry', weeks: 4, needs: 'Published accounts and news, free online', goal: 'Understand one real decision and its cost.', outcome: 'Two pages: the choice, the evidence and what you’d have done.',
        parts: [['Choose a business that changed something big', 30], ['Find its own account and a critical one', 60], ['Lay out the numbers you can find', 60], ['Write what you’d have done, and the risk', 60]] },
      { id: 'biz-run', level: 'extend', title: 'Run something small for a term', name: 'Small venture', kind: 'product', weeks: 14, needs: 'A small budget you can afford to lose, and a parent’s agreement', goal: 'Sell or provide something real, and keep honest records.', outcome: 'A term of simple accounts, and what you changed because of them.',
        parts: [['Agree the idea and the budget with a parent', 30], ['Sell or give the first five', 120], ['Record every cost and every sale', 60], ['Ask buyers why they bought', 45], ['Change the price, the product or the place', 90], ['Close the accounts and write what they show', 60]] },
      { id: 'biz-social', level: 'extend', title: 'Solve a problem for a local organisation', name: 'Local organisation project', kind: 'group', weeks: 12, needs: 'An organisation willing to talk to you', goal: 'Leave one organisation better at something it does.', outcome: 'A change they’ve kept using after you stopped.',
        parts: [['Ask an organisation what takes too much of its time', 45], ['Watch it happen', 60], ['Suggest two fixes, and let them choose', 45], ['Put one in place with them', 180], ['Check a month later whether it’s still used', 30]] },
    ] },
    psychology: { label: 'Psychology', activities: [
      { id: 'psy-memory', title: 'Test a memory trick on yourself', minutes: 30, steps: ['Learn two lists of 15 words, one by rereading and one by testing yourself.', 'Wait an hour and write down what you remember.', 'Say what else could explain the difference.'], output: 'Two scores and one other explanation.', reflect: 'Did you want to try it on more people?' },
      { id: 'psy-watch', title: 'Watch behaviour without explaining it', minutes: 30, steps: ['Sit somewhere public for 15 minutes.', 'Write only what people do, not why.', 'Then write two possible reasons for one thing you saw.'], output: 'Observations and explanations, kept apart.', reflect: 'Was it hard not to guess why?' },
      { id: 'psy-headline', title: 'Check one claim about the mind', minutes: 40, steps: ['Find a headline that starts with “psychologists say”.', 'Look for the study: how many people, and who?', 'Rewrite the headline so it’s fair.'], output: 'The old headline and yours.', reflect: 'Did the detail interest you?' },
    ], projects: [
      { id: 'psy-replicate', level: 'develop', title: 'Repeat a classic, harmless experiment', name: 'Classic experiment', kind: 'inquiry', weeks: 5, needs: 'Paper, and volunteers who agree', goal: 'See whether a well-known result holds for people you know.', outcome: 'A short report with results, limits and how you treated people fairly.',
        parts: [['Choose a simple memory or attention experiment', 30], ['Write what you’ll tell people, and let them say no or stop', 30], ['Try it on two people and fix the instructions', 45], ['Run it with at least 12, with no names', 120], ['Compare your result with the original', 60]] },
      { id: 'psy-diary', level: 'develop', title: 'Study one of your own habits for a month', name: 'Habit study', kind: 'inquiry', weeks: 5, needs: 'A notebook', goal: 'Change one thing and measure whether it matters.', outcome: 'A month of data and a careful conclusion.',
        parts: [['Choose a habit that’s safe to change, such as when you study', 20], ['Record two weeks as you are now', 60], ['Change one thing for two weeks', 60], ['Compare them, and say what else changed', 45]] },
      { id: 'psy-study', level: 'extend', title: 'Design and run your own study', name: 'My own study', kind: 'inquiry', weeks: 14, needs: 'Volunteers who agree, and a teacher to check it', goal: 'Answer a question about behaviour that you couldn’t look up.', outcome: 'A report with a method someone else could repeat.',
        parts: [['Read three studies and find what they didn’t ask', 120], ['Write a method, and ask a teacher to check that it’s fair and safe', 60], ['Pilot it with three people', 45], ['Run it with at least 20, with no names', 180], ['Analyse it, including results that don’t fit', 90], ['Write it up', 120]] },
      { id: 'psy-help', level: 'extend', title: 'Use what psychology knows to help people at school', name: 'School psychology project', kind: 'group', weeks: 12, needs: 'A teacher’s permission', goal: 'Turn one solid finding into something useful for others.', outcome: 'A session or guide that people used, and what they said about it.',
        parts: [['Choose a well-supported finding, such as how to revise', 60], ['Check it against two official or academic sources', 60], ['Turn it into something people can use in ten minutes', 90], ['Try it with a small group and ask what they kept', 60], ['Improve it and offer it to a year group', 90]] },
    ] },
  };

  const LEVELS = [{ id: 'explore', label: 'Try it once' }, { id: 'develop', label: 'A few weeks' }, { id: 'extend', label: 'A term or more' }];

  /** The first activity of a field not done yet. @param {string} field @param {string[]} done */
  const next = (field, done = []) => FIELDS[field]?.activities.find(a => !done.includes(a.id)) ?? null;

  /** Two fields to compare: the student's own first, then the two that differ most in kind. @param {string[]} fields @returns {string[]} */
  function pair(fields) {
    const own = fields.filter(f => FIELDS[f]);
    for (const f of ['engineering', 'law', 'economics']) if (own.length < 2 && !own.includes(f)) own.push(f);
    return own.slice(0, 2);
  }

  /** @param {string} id @returns {{field: string, level: number, item: any} | null} */
  function find(id) {
    for (const [field, f] of Object.entries(FIELDS)) {
      const a = f.activities.find(x => x.id === id);
      if (a) return { field, level: 0, item: a };
      const p = f.projects.find(x => x.id === id);
      if (p) return { field, level: p.level === 'develop' ? 1 : 2, item: p };
    }
    return null;
  }
  /**
   * The next thing to try in a field, at the level the student has reached.
   * When that level is used up, the one above. Never the one below.
   * @param {{field: string, level?: number, done?: string[], max?: number}} p  max: the largest that fits the time left
   * @returns {{field: string, level: number, item: any} | null}
   */
  function choose({ field, level = 0, done = [], max = 2 }) {
    const f = FIELDS[field];
    if (!f) return null;
    for (let l = Math.min(level, max); l <= max; l++) {
      const item = (l === 0 ? f.activities : f.projects.filter(p => (p.level === 'develop' ? 1 : 2) === l)).find(a => !done.includes(a.id));
      if (item) return { field, level: l, item };
    }
    return null;
  }

  const api = { FIELDS, LEVELS, next, pair, find, choose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraActivities = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
