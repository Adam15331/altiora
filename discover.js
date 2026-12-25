/* ═══════════════════════════════════════════════════════════════
 * Altiora — discover.js: Explore and Universities.
 *
 *   Explore       fields to look at, and one field's own page
 *   Compare subjects   two combinations side by side
 *   Try grades    which published offers different predicted grades would meet
 *   All courses   search, filters and one row for each course
 *   Saved         the student's list, in their order
 *   Compare courses    the facts that differ, then the ones that don't
 *   One course    how it compares with the student; where a public course page leads
 *
 * Every judgement about a course is course-assessment.js, asked through
 * assessmentFor() for the saved profile or assessorFor() for a trial one.
 * Nothing here decides whether a course fits.
 *
 * What is tried here (subjects, grades, the courses being compared, the
 * filters) lives until the page closes. Two buttons write to the profile,
 * and each says so: “Use these subjects”, which asks first, and Edit.
 *
 * Classic script, browser only. Loaded after guide-ui.js, before main.js.
 * ═══════════════════════════════════════════════════════════════ */

/* global $, esc, state, courses, switchMode, showToast, savedCourseState, savedCourses, courseShortLabel, courseSearchText, searchWords, courseSourceLink, fieldFacts, fieldGuideHtml, buildRequirementsText, legacyCopyText, showManualCopyBox,
   assessmentFor, assessorFor, assessedCourse, wireTargetBreakdown, courseDetailsHtml, wireCardMore, toneIcon, suggestedCourses, gradeLadder, predictedLabel, shortlistBalance, shortlistFactsHtml,
   retiredNoticeHtml, wireRetiredNotice, exportShortlistToCSV, privacyNoteHtml, adviceLabelHtml, moveVisibleTarget, toggleShortlist, togglePinnedField, plannerFields, planningContext, studentYears,
   CATEGORIES, CATEGORY_LABEL_MAP, COUNTRY_LABELS, STRENGTH_FIELDS, STRENGTHS_OPTIONS, FIELD_ORDER, FIELD_COMBO_TAGS, MATHS_STD, qualificationMappings,
   comboLabels, combosForDisplay, isQuantitativeCategory, requirementLabels, tagExistsInSystem, courseRequirementRecords, openFieldOverview, applyProfileSystem, askSystem, openPicker, showSubjectOnboard, hasTheSubjects, strengthFieldCourses, courseRequirementRecord,
   AltioraState, AltioraIbHl, AltioraGuide, AltioraAssessment, AltioraGradeScales, AltioraTrustUI */
/* exported AltioraDiscover */
const AltioraDiscover = (() => {
  const G = AltioraGuide, A = AltioraAssessment, Scales = AltioraGradeScales, UI = AltioraTrustUI, S = AltioraState;
  const { joinAnd } = A;
  const profile = () => S.getProfile();
  const field = cat => CATEGORY_LABEL_MAP[cat] ?? cat, low = cat => field(cat).toLowerCase();
  const byId = id => courses.find(c => c.id === id);
  const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const button = (act, label, { id = '', kind = 'quiet', more = '' } = {}) => `<button type="button" class="alt-action${kind ? ` alt-action--${kind}` : ''}" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${more ? ` ${more}` : ''}>${esc(label)}</button>`;
  const link = (act, label, id = '', more = '') => `<button type="button" class="alt-link alt-link--tap" data-g="${act}"${id ? ` data-id="${esc(id)}"` : ''}${more ? ` ${more}` : ''}>${esc(label)}</button>`;
  const fold = (title, body, more = '') => `<details class="alt-more"${more ? ` ${more}` : ''}><summary>${esc(title)}</summary><div class="alt-more__body">${body}</div></details>`;
  const select = (id, label, options, more = '') => `<label class="alt-pick" for="${id}"><span>${esc(label)}</span><span class="alt-pick__box"><select id="${id}" class="alt-field"${more ? ` ${more}` : ''}>${options}</select></span></label>`;
  const art = (id, now = false) => `<img class="alt-art" src="images/fields/${id}.webp" width="720" height="450" alt=""${now ? '' : ' loading="lazy"'} decoding="async">`;
  // A page drawn again keeps the focus on the control that was used.
  function redraw(draw, sel) {
    draw();
    if (sel) G.refocus([...document.querySelectorAll(sel)].find(e => e.getClientRects().length), { preventScroll: true });
  }
  const top = () => window.scrollTo(0, 0);

  /* ═══ One course: fit and evidence, kept apart ═══════════════ */

  // How the course compares with the student. Green only when it is confirmed for their own year.
  // A fit against another year's requirements is still a fit: the line under it says which year. A missing
  // subject keeps its year in the label, because the rule may be different for theirs.
  function fit(a) {
    const good = ['fits', 'close'].includes(a.key), tone = a.tone === 'green' ? 'ok' : a.tone === 'red' ? 'stop' : a.grades.part ? 'caution' : good ? 'plain' : ['below', 'confirm', 'gap', 'missing'].includes(a.key) ? 'caution' : 'quiet';
    return { tone, text: a.key === 'gap' ? a.label : a.label.replace(/ \(\d{4} entry\)$/, ''), icon: { ok: 'green', plain: 'green', stop: 'red', caution: 'amber', quiet: 'unconfirmed' }[tone] };
  }
  const fitHtml = a => { const f = fit(a); return `<p class="alt-fit alt-fit--${f.tone}" data-assessment="${a.key}">${toneIcon(f.icon, 20)}<span>${esc(f.text)}</span></p>`; };
  // How far the requirements were checked, and for which year. Never coloured like a fit.
  function proof(a) {
    const c = a.confidence, year = c.forYear ? ` for ${c.forYear} entry` : '';
    if (c.level === 'unchecked') return 'Not checked yet';
    return `${c.level === 'verified' ? 'Verified' : 'Partly verified'}${year}${c.sameYear === false && c.yourYear ? `. ${c.yourYear} isn’t checked yet` : ''}`;
  }
  const proofHtml = a => `<p class="alt-proof" data-proof="${a.confidence.level}">${esc(proof(a))}</p>`;

  const mine = a => { const y = a.grades.yours; return !y || /^No /.test(y) ? '' : y.replace(/^Predicted /, '').replace(/;.*$/, ''); };
  function needs(course) {
    const sys = profile().qualificationSystem || '';
    return requirementLabels(course.requirements?.essential ?? [], sys, isQuantitativeCategory(course.category));
  }
  function subjectFact(course, a) {
    const s = a.subjects;
    if (a.key === 'start') { const l = needs(course); return s.state === 'unknown' ? 'Not checked' : l.length ? joinAnd(l) : 'None listed'; }
    if (s.state === 'missing') return `${s.sure ? 'Needs' : 'May need'} ${joinAnd(s.missing)}`;
    if (s.state === 'level') return `Confirm the level of ${joinAnd(s.level)}`;
    // The question itself, in its first sentence: the rest is under Requirements and sources.
    if (s.open) return s.asks.length ? /** @type {string} */ (s.asks[0].match(/^.*?[.?](?= |$)/)?.[0] ?? s.asks[0]) : s.check.length ? `Confirm: ${s.check[0]}` : 'One requirement to confirm';
    if (s.rule === 'unread') return 'Read its advice';
    return s.state === 'met' ? 'You have them' : s.state === 'none-listed' ? 'None required' : 'Not checked';
  }
  const testNames = a => a.extras.filter(e => e.kind === 'test' && !e.optional).map(e => e.name);
  const alsoNeeds = a => [...testNames(a), ...(a.extras.some(e => e.kind === 'interview') ? ['interview'] : []), ...(a.extras.some(e => e.kind === 'portfolio' && !/optional/i.test(e.text)) ? ['portfolio'] : [])];
  const asksFor = a => A.offerFact(a).text || (a.grades.reason === 'whole' ? 'No set grades' : 'Not compared');

  const chosen = new Set();   // the courses being compared
  const MOST = 4;
  const saveBtn = (c, main = false) => { const on = S.isInShortlist(c.id); return `<button type="button" class="alt-action ${main ? `alt-action--main${on ? ' alt-action--quiet' : ''}` : 'alt-action--quiet alt-action--small'}${on ? ' alt-action--on' : ''}" data-g="save" data-id="${esc(c.id)}" aria-pressed="${on}" aria-label="${on ? 'Saved' : 'Save'}: ${esc(courseShortLabel(c))}">${on ? 'Saved ✓' : main ? 'Save this course' : 'Save'}</button>`; };
  const compareBtn = c => { const on = chosen.has(c.id); return `<button type="button" class="alt-action alt-action--plain alt-action--small${on ? ' alt-action--on' : ''}" data-g="pick" data-id="${esc(c.id)}" aria-pressed="${on}" aria-label="${on ? 'Comparing' : 'Compare'}: ${esc(courseShortLabel(c))}">${on ? 'Comparing ✓' : 'Compare'}</button>`; };

  /** One course, one row. The details are written when they are opened, or straight away for a saved course. */
  function rowHtml(course, { place = 0, saved = false, last = 0 } = {}) {
    const a = assessmentFor(course), also = alsoNeeds(a), yours = mine(a), tag = S.TARGET_TAGS.find(t => t.id === S.getTargetTags()[course.id]);
    const facts = [[A.offerFact(a).label, asksFor(a)], ...(a.grades.offer ? [['You', yours || 'Add grades']] : []), ['Subjects', subjectFact(course, a)], ...(also.length ? [['Also needs', joinAnd(also)]] : [])];
    const name = `${courseShortLabel(course)}`;
    return `<li class="alt-course" data-course="${esc(course.id)}"${saved ? ` data-target-row="${esc(course.id)}"` : ''}>
      <div class="alt-course__name"><h3><span class="alt-course__uni">${place ? `<span class="alt-course__place">${place}</span> ` : ''}${esc(course.university)}</span> <span class="alt-course__title">${esc(course.name)}</span></h3>
        <p class="alt-meta">${esc(COUNTRY_LABELS[course.country] ?? course.country)}${tag && saved ? ` · Your label: ${esc(tag.label)}` : ''}</p></div>
      <div class="alt-course__read">${(profile().subjects ?? []).length ? fitHtml(a) : ''}<dl class="alt-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${proofHtml(a)}</div>
      <div class="alt-course__do">${saved ? `<button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="save" data-id="${esc(course.id)}" data-remove-course="${esc(course.id)}" aria-label="Remove: ${esc(name)}">Remove</button>` : saveBtn(course)}${compareBtn(course)}</div>
      <details class="alt-more" data-course-more="${esc(course.id)}"><summary>Requirements and sources<span class="alt-sr">: ${esc(name)}</span></summary><div class="alt-more__body alt-inner">${saved ? courseDetailsHtml(course, a, { saved }) : ''}</div></details>
      ${saved ? `<details class="alt-more" data-target-more${_open.includes(course.id) ? ' open' : ''}><summary>Order and label<span class="alt-sr">: ${esc(name)}</span></summary><div class="alt-more__body">
        ${select(`tag-${course.id}`, 'Your label', `<option value="">No label</option>${S.TARGET_TAGS.map(t => `<option value="${esc(t.id)}"${tag?.id === t.id ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}`, `data-target-tag="${esc(course.id)}" data-g-change="tag"`)}
        <p class="alt-meta">Dream, reach or likely is your own label. Altiora doesn’t predict offers.</p>
        <div class="alt-answers"><button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="move-target" data-target-move="-1" data-target-id="${esc(course.id)}" data-id="${esc(course.id)}" aria-label="Move up: ${esc(name)}"${place === 1 ? ' disabled' : ''}>Move up</button>
        <button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="move-target" data-target-move="1" data-target-id="${esc(course.id)}" data-id="${esc(course.id)}" aria-label="Move down: ${esc(name)}"${place === last ? ' disabled' : ''}>Move down</button></div></div></details>` : ''}
    </li>`;
  }

  /** One course on a page of its own: how it compares with the student, then what it asks for. */
  let _course = '';
  const courseId = () => _course, setCourse = id => { _course = id; };
  function openCourse(id) { _course = id; switchMode('course'); top(); }
  function renderCourse() {
    const panel = $('panel-course'), c = byId(_course);
    if (!panel) return;
    if (!c) { panel.innerHTML = `<div class="alt-wide"><h1 class="alt-heading" tabindex="-1">Course not found</h1><div class="alt-answers">${button('all-courses', 'Find a course', { kind: 'main' })}</div></div>`; return; }
    const a = assessmentFor(c), p = profile(), have = (p.subjects ?? []).length > 0, also = alsoNeeds(a), yours = mine(a), all = once(courses.filter(x => x.university === c.university)).length;
    const facts = [[A.offerFact(a).label, asksFor(a)], ...(a.grades.offer && have ? [['You', yours || 'No predicted grades yet']] : []), ['Subjects', subjectFact(c, a)], ...(also.length ? [['Also needs', joinAnd(also)]] : [])];
    panel.innerHTML = `<div class="alt-wide alt-one" data-one="${esc(c.id)}">
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">${esc(c.name)}</h1><p class="alt-text alt-lead">${esc(c.university)}, ${esc(COUNTRY_LABELS[c.country] ?? c.country)}</p></header>
      ${have ? `<div class="alt-one__fit">${fitHtml(a)}</div>` : `<section class="alt-focus" aria-labelledby="oneAsk"><h2 class="alt-subheading" id="oneAsk">See how you compare</h2><p class="alt-text">${p.qualificationSystem ? 'Add your subjects and predicted grades.' : 'Choose your qualification, then your subjects.'}</p>${p.qualificationSystem ? button('one-edit', 'Add my subjects', { kind: 'main' }) : button('system', 'Choose my qualification', { kind: 'main' })}</section>`}
      <dl class="alt-facts alt-facts--big">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${proofHtml(a)}
      <div class="alt-answers alt-gap--small">${saveBtn(c, have)}${have ? button('one-edit', 'Change subjects or grades') : ''}</div>
      <div class="alt-folds alt-gap--small alt-course">
        <details class="alt-more" data-course-more="${esc(c.id)}"><summary>Requirements and sources</summary><div class="alt-more__body alt-inner"></div></details></div>
      <div class="alt-answers alt-gap--small">${all > 1 ? link('one-university', `All ${all} courses at ${c.university}`, c.university) : ''}${link('field-courses', `More ${low(c.category)} courses`, c.category)}</div>
      <p class="alt-meta alt-gap--small" data-not-offer>Meeting a course’s requirements isn’t the same as an offer. Check the university’s own page.</p>
    </div>`;
  }

  let _open = [];
  function fillDetails(d) {
    const body = d.querySelector('.alt-more__body'), c = byId(d.dataset.courseMore);
    if (!c || body.childElementCount) return;
    body.innerHTML = courseDetailsHtml(c, assessmentFor(c), {});
    wireCardMore(body);
  }

  /* ═══ Explore ════════════════════════════════════════════════ */

  // What each field is, in one line. Descriptions, not claims about any course.
  const LINES = {
    engineering: 'Design things that work, then find out why they break.',
    cs: 'Turn hard problems into steps a computer can follow.',
    mathematics: 'Find patterns, then prove they always hold.',
    physics: 'Ask how the universe works, from atoms to galaxies.',
    architecture: 'Shape the places people live, work and meet.',
    medicine: 'Use science to look after people.',
    'natural-sciences': 'Study the living and physical world, then choose your corner.',
    psychology: 'Find out why people think, feel and act as they do.',
    law: 'Learn how rules are made, argued over and changed.',
    economics: 'Explain the choices people, companies and countries make.',
    business: 'See how organisations start, grow and sometimes fail.',
  };
  const ENJOY = { maths_physics: 'Maths and physics', biology_chemistry: 'Biology and chemistry' };
  const likes = new Set();   // “What do you enjoy?”, until the page closes
  const enjoyLabel = o => ENJOY[o.id] ?? o.label.replace(/ & /g, ' and ');
  const isField = id => kept().includes(STRENGTH_FIELDS[id].category);
  const kept = () => S.getCandidateFields();
  // Choosing subjects is still open: two or more years to go, or none entered.
  const choosing = () => (studentYears() ?? 3) >= 2 || !(profile().subjects ?? []).length;

  function reasonFor(id) {
    const why = STRENGTHS_OPTIONS.filter(o => likes.has(o.id) && o.fields.includes(id)).map(o => enjoyLabel(o).toLowerCase());
    if (why.length) return `Because you enjoy ${joinAnd(why)}.`;
    if (isField(id)) return 'One of your interests.';
    if (!choosing()) { const list = strengthFieldCourses(id, STRENGTH_FIELDS[id]), ok = list.filter(c => hasTheSubjects(assessmentFor(c))).length; if (ok) return `Your subjects look right for ${ok} of ${list.length} courses.`; }
    return '';
  }
  function ranked() {
    const score = id => STRENGTHS_OPTIONS.filter(o => likes.has(o.id) && o.fields.includes(id)).length * 2 + (isField(id) ? 1 : 0);
    return [...FIELD_ORDER].sort((a, b) => score(b) - score(a) || FIELD_ORDER.indexOf(a) - FIELD_ORDER.indexOf(b)).map(id => ({ id, score: score(id) }));
  }
  function renderExplore() {
    const panel = $('panel-strengths');
    if (!panel) return;
    const order = ranked(), first = order[0].score ? order[0].id : '', rest = order.filter(x => x.id !== first), suits = rest.filter(x => x.score), others = rest.filter(x => !x.score);
    const tile = ({ id }) => { const why = reasonFor(id); return `<li><button type="button" class="alt-tile" data-g="field" data-id="${id}">${art(id)}<span class="alt-tile__text"><span class="alt-tile__name">${esc(STRENGTH_FIELDS[id].name)}</span><span>${esc(LINES[id])}</span>${why ? `<span class="alt-meta">${esc(why)}</span>` : ''}</span></button></li>`; };
    const f = first && STRENGTH_FIELDS[first], step = G.nextHere('strengths'), activity = step?.tasks.find(t => t.type === 'activity');
    panel.innerHTML = `<div class="alt-wide">
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">Find something you’d love to study</h1></header>
      ${first ? `<section class="alt-feature" aria-labelledby="featured" data-featured="${first}">${art(first, true)}<div class="alt-feature__text">
          <h2 class="alt-subheading" id="featured">${esc(f.name)}</h2><p class="alt-text alt-lead">${esc(LINES[first])}</p>${reasonFor(first) ? `<p class="alt-meta">${esc(reasonFor(first))}</p>` : ''}
          <div class="alt-answers">${choosing() ? button('compare-subjects', 'Compare subjects', { id: f.category, kind: 'main' }) : button('field-courses', 'See courses', { id: first, kind: 'main' })}${link('field', `About ${f.name === 'Law' || f.name === 'Medicine' ? low(f.category) : f.name.toLowerCase()}`, first)}</div></div></section>` : ''}
      <fieldset class="alt-enjoy"><legend class="alt-subheading">What do you enjoy?</legend><div class="alt-chips">${STRENGTHS_OPTIONS.map(o => `<label class="alt-chip${likes.has(o.id) ? ' alt-chip--on' : ''}"><input type="checkbox" data-g-change="enjoy" data-strength="${o.id}"${likes.has(o.id) ? ' checked' : ''}>${esc(enjoyLabel(o))}</label>`).join('')}</div></fieldset>
      <div aria-live="polite" data-fields>${suits.length ? `<h2 class="alt-subheading alt-gap">Also worth a look</h2><ul class="alt-tiles">${suits.map(tile).join('')}</ul>` : ''}
      ${others.length ? `<h2 class="alt-subheading alt-gap">${first ? 'Every other field' : 'Every field'}</h2><ul class="alt-tiles">${others.map(tile).join('')}</ul>` : ''}</div>
      ${activity ? `<section class="alt-try" aria-labelledby="tryIt"><div><h2 class="alt-subheading" id="tryIt">Try it for real</h2><p class="alt-text">${esc(activity.text)}. ${esc(G.mins(activity.minutes))}.</p></div>${button('advice', 'Start activity', { id: step.key })}</section>` : ''}
      ${likes.size ? `<div class="alt-basis">${adviceLabelHtml()}</div>` : ''}
    </div>`;
  }
  G.changes.enjoy = el => {
    const id = el.dataset.strength;
    if (el.checked) likes.add(id); else likes.delete(id);
    redraw(renderExplore, `[data-strength="${id}"]`);
  };

  /* ─── One field's page ─── */
  let _field = '';
  function renderField(id) {
    _field = id;
    const panel = $('panel-field-overview'), f = STRENGTH_FIELDS[id];
    if (!panel || !f) return;
    const cat = f.category, on = kept().includes(cat), why = reasonFor(id), main = choosing();
    panel.innerHTML = `<div class="alt-wide alt-fieldpage">
      <section class="alt-feature" data-featured="${id}">${art(id, true)}<div class="alt-feature__text">
        <h1 class="alt-heading" tabindex="-1">${esc(f.name)}</h1><p class="alt-text alt-lead">${esc(LINES[id])}</p>${why && why !== 'One of your interests.' ? `<p class="alt-meta">${esc(why)}</p>` : ''}
        <div class="alt-answers">${main ? button('compare-subjects', 'Compare subjects', { id: cat, kind: 'main' }) : button('field-courses', 'See courses', { id, kind: 'main' })}${main ? button('field-courses', 'See courses', { id }) : button('compare-subjects', 'Compare subjects', { id: cat })}
          <button type="button" id="keepField" class="alt-link alt-link--tap" data-g="keep" data-id="${esc(cat)}" aria-pressed="${on}">${on ? 'In your interests ✓' : 'Add to my interests'}</button></div></div></section>
      ${fieldFactsHtml(id, f)}
      ${fieldGuideHtml(cat, f)}
    </div>`;
  }
  // Facts from checked records only, each with the number of courses behind it.
  function fieldFactsHtml(id, f) {
    const list = strengthFieldCourses(id, f), sys = profile().qualificationSystem || '', facts = fieldFacts(list, sys, isQuantitativeCategory(f.category));
    return `<section class="alt-gap" aria-labelledby="gettingIn"><h2 class="alt-subheading" id="gettingIn">Getting in</h2>
      <dl class="alt-facts alt-facts--big">${facts.map(([k, v]) => `<div${k === 'Subjects' ? ' data-checked-subjects' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`;
  }

  /* ═══ Compare subjects ═══════════════════════════════════════ */

  // Before a student knows their qualification, subjects go by their general names. Levels can't be checked then.
  const GENERAL = { Mathematics_Standard: 'Mathematics', Mathematics_Advanced: 'Higher-level mathematics' };
  function subjectNames(sys) {
    if (sys) return qualificationMappings[sys].subjects;
    const out = {};
    for (const [name, tag] of Object.entries(qualificationMappings.UK_A_Level.subjects)) { const label = GENERAL[tag] ?? name; if (!Object.values(out).includes(tag)) out[label] = tag; }
    return out;
  }
  const labelsFor = (tags, sys, quant) => (sys ? comboLabels(tags, sys, quant) : tags.map(t => Object.entries(subjectNames('')).find(([, v]) => v === t)?.[0]).filter(Boolean));

  let cs = null;   // { fields, combos: [names, names], ask: index | null, from: text }
  const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  /** Combinations worth starting from: the field's own, and the same core with Economics. */
  function starters(cat) {
    const sys = profile().qualificationSystem, quant = isQuantitativeCategory(cat), base = FIELD_COMBO_TAGS[cat] ?? [], core = combosForDisplay(cat, sys || 'UK_A_Level', quant, 1)[0]?.combo ?? base[0]?.slice(0, 2) ?? [];
    const lists = [...base, ...(core.includes(MATHS_STD) && core.length === 2 && !core.includes('Economics') ? [[...core, 'Economics']] : [])].filter(t => !sys || t.every(x => tagExistsInSystem(x, sys)));
    return lists.map(t => labelsFor(t, sys, quant)).filter((l, i, all) => l.length > 1 && all.findIndex(o => same(o, l)) === i);
  }
  // A list as long as the student's own: a suggested core, then the other subjects they take.
  function fill(names, own) {
    const map = subjectNames(profile().qualificationSystem), tags = new Set(names.map(x => map[x]));
    return [...names, ...own.filter(s => !tags.has(map[s])).slice(-Math.max(0, own.length - names.length) || own.length)].slice(0, Math.max(names.length, own.length));
  }
  function startSubjects(cats) {
    const own = profile().subjects ?? [], from = cats.flatMap(starters), use = own.length ? from.map(s => (own.length > s.length ? fill(s, own) : s)) : from;
    const first = own.length ? own.slice() : use[0] ?? [], second = use.find(s => !same(s, first)) ?? [];
    return { fields: cats, combos: [first, second], ask: null, open: false };
  }
  const _reads = new Map();
  // Where each course stands with these subjects: course-assessment.js standing(), remembered while the page is open.
  function reader(names) {
    const p = profile(), year = planningContext().entryYear, key = JSON.stringify([p.qualificationSystem, year, names]);
    if (_reads.size > 40) _reads.clear();
    if (_reads.has(key)) return _reads.get(key);
    const codes = names.map(s => subjectNames('')[s]), of = p.qualificationSystem ? assessorFor({ ...p, subjects: names, predictedGrades: null }) : null;
    const byName = c => { const r = A.standingByName(c, courseRequirementRecords(c), codes, year); return { ...r, need: r.need.map(t => labelsFor([t], '', false)[0] ?? t.replace(/_/g, ' ')) }; };
    const memo = new Map(), out = c => { if (!memo.has(c.id)) memo.set(c.id, of ? A.standing(of(c)) : byName(c)); return memo.get(c.id); };
    _reads.set(key, out);
    return out;
  }
  const names = l => l.map(courseShortLabel).sort((a, b) => a.localeCompare(b));
  const listHtml = l => `<ul class="alt-names">${names(l).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const letter = i => (i ? 'B' : 'A');
  const subjectWord = l => joinAnd(l.map(s => s.replace(/: Analysis and Approaches/, ' AA').replace(/: Applications and Interpretation/, ' AI')));

  const nameOf = i => (cs.combos[i].length ? comboName(i) : `idea ${letter(i)}`);
  const counts = t => `${t.fits.length} look${t.fits.length === 1 ? 's' : ''} right, ${t.check.length} to check, ${t.missing.length} missing a subject`;
  function comboHtml(i, tally) {
    const c = cs.combos[i], own = nameOf(i) === 'your subjects', all = Object.keys(subjectNames(profile().qualificationSystem)).filter(s => profile().qualificationSystem !== 'IB' || !AltioraIbHl.OLD_NAMES.includes(s));
    return `<section class="alt-combo" data-combo="${i}" aria-labelledby="combo-${i}">
      <h3 class="alt-combo__head" id="combo-${i}">${cap(nameOf(i))}</h3>
      <ul class="alt-combo__subjects">${c.map(s => `<li><span>${esc(s)}</span><button type="button" class="alt-x" data-g="cs-drop" data-id="${i}|${esc(s)}" aria-label="Remove ${esc(s)} from ${own ? 'this idea' : `idea ${letter(i)}`}">×</button></li>`).join('')}</ul>
      ${select(`cs-add-${i}`, `Add a subject to ${own ? 'your subjects' : `idea ${letter(i)}`}`, `<option value="">Add</option>${all.filter(s => !c.includes(s)).map(s => `<option>${esc(s)}</option>`).join('')}`, `data-g-change="cs-add" data-combo-add="${i}"`)}
      ${c.length ? (tally ? `<p class="alt-meta alt-now">${counts(tally)}.</p>` : '') : '<p class="alt-text">Add two or three subjects.</p>'}
    </section>`;
  }
  // One choice's result: its subjects, and the three things a course can be. The colours are named beside the bar.
  function resultHtml(i, t, of) {
    const pct = k => `${(100 * t[k].length / of).toFixed(1)}%`;
    return `<div data-combo-result="${i}"><h2 class="alt-combo__head">${cap(nameOf(i))}</h2><p class="alt-meta">${esc(cs.combos[i].map(s => subjectWord([s])).join(', '))}</p>
      <p class="alt-big"><strong>${t.fits.length}</strong> <span>of ${of} look right</span></p>
      <div class="alt-bars" aria-hidden="true"><span class="alt-bars__fits" style="--w:${pct('fits')}"></span><span class="alt-bars__check" style="--w:${pct('check')}"></span><span class="alt-bars__missing" style="--w:${pct('missing')}"></span></div>
      <ul class="alt-key"><li class="alt-key__check">${t.check.length} to check</li><li class="alt-key__missing">${t.missing.length} missing a subject</li></ul></div>`;
  }
  // Why a course isn't a clear fit with one choice.
  const aged = r => (r.sameYear === false ? ` (${r.forYear} entry)` : '');
  function whyText(r) {
    return r.kind === 'missing' ? `Asks for ${needWords(r)}${aged(r)}` : r.need.length ? `May need ${needWords(r)}` : { unread: 'Gives subject advice to read', choice: 'Has a subject rule to check', unknown: 'Not checked by Altiora yet' }[r.why] ?? 'To check';
  }
  const grouped = (l, key) => { const m = new Map(); l.forEach(c => { const k = key(c); m.set(k, [...(m.get(k) ?? []), c]); }); return [...m].sort((x, y) => y[1].length - x[1].length); };
  const groupsHtml = (l, key, none) => grouped(l, key).map(([k, x]) => `<p class="alt-meta">${esc(k)}: ${x.length}</p>${listHtml(x)}`).join('') || `<p class="alt-meta">${none}</p>`;
  function renderSubjects() {
    const panel = $('panel-plan');
    if (!panel) return;
    if (!cs) cs = startSubjects(plannerFields());
    const list = once(courses.filter(c => cs.fields.includes(c.category))), sys = profile().qualificationSystem, chips = CATEGORIES.map(c => `<label class="alt-chip${cs.fields.includes(c.id) ? ' alt-chip--on' : ''}"><input type="checkbox" data-g-change="cs-field" data-category="${c.id}"${cs.fields.includes(c.id) ? ' checked' : ''}>${esc(c.label)}</label>`).join('');
    const head = '<h1 class="alt-heading alt-heading--tool" tabindex="-1">Compare subjects</h1>';
    if (!cs.fields.length) { panel.innerHTML = `<div class="alt-wide">${head}<fieldset class="alt-enjoy"><legend class="alt-subheading">Which field are you thinking about?</legend><div class="alt-chips">${chips}</div></fieldset></div>`; return; }
    const [a, b] = cs.combos, both = a.length > 0 && b.length > 0, readA = reader(a), readB = reader(b), onlyIn = (x, y) => x.filter(s => !y.includes(s)).map(s => subjectWord([s])), own = profile().subjects ?? [];
    const d = both ? A.compareStandings(list, readA, readB) : null, mineOnly = { a: onlyIn(a, b), b: onlyIn(b, a) };
    const swaps = cs.fields.flatMap(starters).filter((l, i, all) => all.findIndex(o => same(o, l)) === i && !same(l, a) && !same(l, b));
    const result = !d ? '' : `<section class="alt-result" aria-live="polite" aria-label="How they compare" data-trade>
        <div class="alt-result__say">${A.differenceText(d, { what: joinAnd(cs.fields.map(low)), ...mineOnly, readA, readB }).map(x => `<p class="alt-text">${esc(x)}</p>`).join('')}</div>
        <div class="alt-result__two">${resultHtml(0, d.a, list.length)}${resultHtml(1, d.b, list.length)}</div>
        <p class="alt-meta">${esc([A.yearText(list.map(readA), planningContext().entryYear), 'Some are only partly checked.'].filter(Boolean).join(' '))}</p>
        ${swaps.length ? `<div class="alt-swaps"><p class="alt-meta">Try instead of ${esc(nameOf(1))}</p><div class="alt-chips">${swaps.map(l => `<button type="button" class="alt-chip" data-g="cs-swap" data-id="${esc(JSON.stringify(l))}">${esc(subjectWord(l))}</button>`).join('')}</div></div>` : ''}
      </section>`;
    const detail = !d ? '' : detailHtml(d, readA, readB);
    panel.innerHTML = `<div class="alt-wide">${head}${result}
      ${both ? '<div data-step-end></div>' : ''}
      <section class="${both ? 'alt-gap' : ''}" aria-labelledby="editHead"><h2 class="alt-subheading" id="editHead">${both ? 'Change the subjects' : 'Choose the subjects'}</h2><p class="alt-text">Try anything. Your saved subjects stay the same.</p>
        <details class="alt-more alt-fieldpick"${cs.open ? ' open' : ''}><summary><span>${esc(joinAnd(cs.fields.map(field)))}</span></summary><div class="alt-more__body"><fieldset><legend class="alt-meta">Choose up to three fields</legend><div class="alt-chips">${chips}</div></fieldset></div></details>
        <div class="alt-combos">${comboHtml(0, d?.a)}${comboHtml(1, d?.b)}</div></section>
      ${both ? '' : '<div data-step-end></div>'}${detail}
      ${sys ? `<section class="alt-use" aria-labelledby="useHead"><h2 class="alt-subheading" id="useHead">Decided?</h2><div class="alt-answers">${cs.combos.map((c, i) => (c.length && !same(c, own) ? button('cs-use', `Use ${comboName(i)}`, { id: String(i) }) : '')).join('')}</div>${cs.ask != null ? confirmHtml(own) : ''}</section>`
        : `<p class="alt-text alt-gap">This goes by subject name. ${link('system', 'Choose your qualification')} to check levels too.</p>`}
      <div class="alt-basis">${adviceLabelHtml()}<p class="alt-meta">Counts come from the requirements Altiora holds. “Looks right” isn’t a promise. Ask your school before you choose.</p></div></div>`;
    G.stepEnd();
  }
  /** Course by course: what only one of them fits, other fields, saved courses, and the full lists. */
  function detailHtml(d, readA, readB) {
    const read = [readA, readB], two = f => `<div class="alt-two"><div>${f(0)}</div><div>${f(1)}</div></div>`, title = i => `<h3 class="alt-row__title">${cap(nameOf(i))}</h3>`, sets = [d.a, d.b];
    const only = (i, l) => `<section data-only="${i}"><h3 class="alt-row__title">${l.length ? `Look right with ${nameOf(i)} only (${l.length})` : `Nothing extra with ${nameOf(i)}`}</h3>${l.length ? `<p class="alt-meta">With ${nameOf(1 - i)}:</p>${groupsHtml(l, c => whyText(read[1 - i](c)), '')}` : ''}</section>`;
    // Fields where any course differs, whether or not the totals do.
    const others = CATEGORIES.filter(c => !cs.fields.includes(c.id)).map(c => { const l = courses.filter(x => x.category === c.id), x = A.compareStandings(l, readA, readB); return { cat: c.id, of: l.length, a: x.a.fits.length, b: x.b.fits.length, onlyA: x.onlyA.length, onlyB: x.onlyB.length }; })
      .filter(o => o.onlyA || o.onlyB).sort((x, y) => y.onlyA + y.onlyB - x.onlyA - x.onlyB);
    const cell = (k, mine, of) => `<td${mine ? ' class="alt-more-of"' : ''}>${k} of ${of}${mine ? `<span class="alt-meta">${mine} only here</span>` : ''}</td>`, heads = `<th scope="col">${col(0)}</th><th scope="col">${col(1)}</th>`;
    const saved = savedCourses(), word = r => (r.kind === 'fits' ? `Looks right${aged(r)}` : whyText(r));
    return `<section class="alt-gap" aria-labelledby="eachHead"><h2 class="alt-subheading" id="eachHead">Course by course</h2>
      <div class="alt-two">${only(0, d.onlyA)}${only(1, d.onlyB)}</div>
      ${others.length ? `<h3 class="alt-row__title alt-gap--small">In other fields</h3><table class="alt-table" data-other-fields><thead><tr><th scope="col">Courses that look right</th>${heads}</tr></thead><tbody>${others.slice(0, 4).map(o => `<tr><th scope="row">${esc(field(o.cat))}</th>${cell(o.a, o.onlyA, o.of)}${cell(o.b, o.onlyB, o.of)}</tr>`).join('')}</tbody></table>` : ''}
      ${saved.length ? `<h3 class="alt-row__title alt-gap--small">Your saved courses</h3><table class="alt-table"><thead><tr><th scope="col">Course</th>${heads}</tr></thead><tbody>${saved.map(c => `<tr data-saved-effect="${esc(c.id)}"><th scope="row">${esc(courseShortLabel(c))}</th><td>${esc(word(readA(c)))}</td><td>${esc(word(readB(c)))}</td></tr>`).join('')}</tbody></table>` : ''}</section>
    <div class="alt-folds alt-gap">${fold('Courses that look right', two(i => title(i) + groupsHtml(sets[i].fits, c => `${read[i](c).sure ? 'Checked in full' : 'Partly checked'}${aged(read[i](c))}`, 'None yet.')), 'data-fits')}
      ${fold('Courses to check', two(i => title(i) + groupsHtml(sets[i].check, c => whyText(read[i](c)), 'Nothing to check.')), 'data-uncertain')}
      ${fold('Courses missing a subject', two(i => title(i) + groupsHtml(sets[i].missing, c => whyText(read[i](c)), 'None.')), 'data-missing')}</div>`;
  }
  // Outside the IB there is no Higher Level to take: they take the subject, and the course wants the harder maths, say.
  const needWords = r => joinAnd(r.need.map(x => (profile().qualificationSystem !== 'IB' && ((r.why === 'level' && x === 'Mathematics') || / at Higher Level$/.test(x)) ? `more advanced ${x.replace(/ at Higher Level$/, '')}` : x)));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const comboName = i => { const own = profile().subjects ?? []; return own.length && same(cs.combos[i], own) ? 'your subjects' : `idea ${letter(i)}`; };
  const col = i => (comboName(i) === 'your subjects' ? 'Yours' : cap(comboName(i)));
  const confirmHtml = own => { const c = cs.combos[cs.ask]; return `<div class="alt-confirm" role="group" aria-labelledby="askHead"><p class="alt-row__title" id="askHead" tabindex="-1">Change your saved subjects to ${esc(joinAnd(c))}?</p><p class="alt-text">${own.length ? `They’re ${esc(joinAnd(own))} now. Predicted grades stay for subjects you keep.` : 'Your plan and every course will use them.'}</p><div class="alt-answers">${button('cs-yes', 'Change my subjects', { kind: '' })}${button('cs-no', 'Keep trying', { kind: 'plain' })}</div></div>`; };
  Object.assign(G.changes, {
    'cs-field': el => {
      const cat = el.dataset.category, on = el.checked, next = on ? [...cs.fields, cat] : cs.fields.filter(x => x !== cat);
      if (next.length > 3) { el.checked = false; showToast('Three fields at most. Remove one first.'); return; }
      const fresh = !cs.fields.length || !cs.combos.some(c => c.length);
      cs = fresh || !next.length ? { ...startSubjects(next), open: !fresh } : { ...cs, fields: next, ask: null, open: true };
      redraw(renderSubjects, fresh ? '#panel-plan h1' : `#panel-plan [data-category="${cat}"]`);
    },
    'cs-add': el => {
      const i = Number(el.dataset.comboAdd), name = el.value;
      if (!name) return;
      const sys = profile().qualificationSystem, map = subjectNames(sys), clash = s => (sys === 'IB' || sys === 'US_AP') && map[s] && /^Mathematics_/.test(map[s]) && /^Mathematics_/.test(map[name]);
      cs.combos[i] = [...cs.combos[i].filter(s => !(sys === 'IB' && (clash(s) || s.replace(/ [HS]L$/, '') === name.replace(/ [HS]L$/, '')))), name];
      // Further Maths is always taken beside Maths.
      if (sys === 'UK_A_Level' && name === 'Further Mathematics' && !cs.combos[i].includes('Mathematics')) cs.combos[i].unshift('Mathematics');
      cs.ask = null;
      redraw(renderSubjects, `#cs-add-${i}`);
    },
  });

  /* ═══ Try grades ═════════════════════════════════════════════ */

  let tg = null;   // { cat, grades, total }
  function renderGrades() {
    const panel = $('panel-whatif'), p = profile(), rule = Scales.ruleFor(p.qualificationSystem), have = p.subjects ?? [];
    if (!panel) return;
    const saved = savedCourses(), cat = tg?.cat || plannerFields()[0] || saved[0]?.category || '';
    tg = tg ?? { cat, grades: {}, total: '' };
    const head = '<h1 class="alt-heading alt-heading--tool" tabindex="-1">Try different grades</h1>';
    const page = body => { panel.innerHTML = `<div class="alt-wide">${head}${body}</div>`; };
    if (!have.length) { page(`<div class="alt-ask-in"><p class="alt-text alt-lead">${p.qualificationSystem ? 'Which subjects do you take?' : 'Which qualification are you taking?'}</p><div class="alt-answers">${p.qualificationSystem ? button('ask-subjects', 'Add my subjects', { id: 'whatif', kind: 'main' }) : button('system', 'Choose', { kind: 'main' })}</div></div>`); return; }
    if (!rule?.offer) { page(`<p class="alt-text alt-lead">Altiora can’t compare ${esc(rule?.label ?? 'your')} grades with offers yet.</p><div class="alt-answers">${button('compare-subjects', 'Compare subjects', { kind: 'main' })}</div>`); return; }
    const total = rule.predicted === 'total', pred = p.predictedGrades, map = pred && typeof pred === 'object' ? pred : {}, now = total ? (Scales.parsePoints(p.qualificationSystem, pred) ?? '') : map;
    const trial = total ? (tg.total || (now ? String(now) : '')) : Object.fromEntries(have.map(s => [s, tg.grades[s] ?? map[s]]).filter(([, g]) => g)), word = g => (total ? (g ? `${g} points` : '') : Scales.gradesFor(p.qualificationSystem, g, have).join(''));
    const changed = total ? tg.total && tg.total !== String(now) : have.some(s => (tg.grades[s] ?? map[s] ?? '') !== (map[s] ?? '')), list = courses.filter(c => c.category === tg.cat);
    const before = assessorFor(p), after = assessorFor({ ...p, predictedGrades: trial }), reach = a => ['fits', 'close'].includes(a.key), counts = of => list.filter(c => { const a = of(c); return reach(a) && A.isReliable(a); });
    // Course by course: raising one grade and lowering another can leave the total the same.
    const was = pred ? counts(before) : [], will = counts(after), gains = will.filter(c => !was.includes(c)), drops = was.filter(c => !will.includes(c)), unsure = list.filter(c => { const a = after(c); return reach(a) && !A.isReliable(a) && !reach(before(c)); });
    const pre = list[0] && pred ? A.ladder({ system: p.qualificationSystem, subjects: have, predicted: pred, assessAll: g => { const of = assessorFor({ ...p, predictedGrades: g }); return list.map(c => ({ id: c.id, name: courseShortLabel(c), assessment: of(c) })); } }) : { steps: [], blocked: [] };
    const step = G.position().advice.all.find(c => /^review/.test(c.key)), blocked = pre.blocked[0];
    const trying = x => (total ? parseInt(x.text, 10) === Number(trial) : have.every(s => (x.changes.find(c => c.subject === s)?.to ?? map[s]) === trial[s]));
    const cats = CATEGORIES.map(c => `<option value="${c.id}"${c.id === tg.cat ? ' selected' : ''}>${esc(c.label)}</option>`).join('');
    const fieldPick = select('tg-field', 'Field', `${tg.cat ? '' : '<option value="">Choose a field</option>'}${cats}`, 'data-g-change="tg-field"'), moved = changed || !pred;
    if (!tg.cat) { page(fieldPick); return; }
    const today = word(pred && !total ? map : String(now)), then = word(trial) || 'the grades you choose', year = A.yearText([...new Set([...was, ...will])].map(c => after(c).confidence), planningContext().entryYear);
    const rows = (l, more) => `<ul class="alt-rows"${more}>${l.slice(0, 8).map(c => { const a = after(c); return `<li class="alt-row"><div><span class="alt-row__title">${esc(courseShortLabel(c))}</span><p class="alt-meta">${A.offerFact(a).label} ${esc(asksFor(a))}. ${reach(a) ? '' : `${esc(fit(a).text)}. `}${esc(proof(a))}.</p></div>${saveBtn(c)}</li>`; }).join('')}</ul>${l.length > 8 ? `<p class="alt-meta">And ${l.length - 8} more.</p>` : ''}`;
    page(`<div class="alt-try-grid">
      <section aria-live="polite" aria-label="What changes" data-whatif-result>
        <div class="alt-then">${pred ? `<p class="alt-big"><strong>${was.length}</strong> <span>${esc(low(tg.cat))} ${was.length === 1 ? 'course looks right' : 'courses look right'} at ${esc(today)}</span></p>` : ''}${moved ? `<p class="alt-big alt-big--new"><strong>${will.length}</strong> <span>at ${esc(then)}</span></p>` : ''}</div>
        ${pre.steps.length ? `<div class="alt-swaps"><p class="alt-meta">Quick tries</p><div class="alt-chips" data-ladder>${pre.steps.map(x => `<button type="button" class="alt-chip" data-g="tg-try" aria-pressed="${trying(x)}" data-rung="${esc(x.id)}" data-id="${esc(JSON.stringify(x.changes.length ? Object.fromEntries(x.changes.map(c => [c.subject, c.to])) : { total: parseInt(x.text, 10) }))}">${esc(x.text)}: ${x.more} more</button>`).join('')}</div></div>` : ''}
        ${year ? `<p class="alt-meta" data-year>${esc(year)}</p>` : ''}
        ${moved ? `${gains.length ? `<h2 class="alt-row__title alt-gap--small">These look right too</h2>${rows(gains, ' data-gains')}` : drops.length ? '' : trialText(word(trial))}
          ${drops.length ? `<h2 class="alt-row__title alt-gap--small">These no longer look right</h2>${rows(drops, ' data-drops')}` : ''}
          ${unsure.length ? `<p class="alt-text">${unsure.length === 1 ? 'One more may look right' : `${unsure.length} more may look right`}, but ${unsure.length === 1 ? 'its details aren’t' : 'their details aren’t'} confirmed.</p>` : ''}` : `<p class="alt-text">${pre.steps.length ? 'Pick a quick try, or change a grade.' : 'Change a grade to see what it does.'}</p>`}
        ${blocked ? `<p class="alt-text" data-ladder-blocked>Grades won’t change this: ${blocked.courses} ${esc(low(tg.cat))} ${blocked.courses === 1 ? 'course asks' : 'courses ask'} for ${esc(blocked.name)}, which you don’t take.</p>` : ''}
        ${saved.length && moved ? `<h2 class="alt-row__title alt-gap--small">Your saved courses</h2><ul class="alt-rows">${saved.map(c => `<li class="alt-row" data-whatif="${esc(c.id)}"><div><span class="alt-row__title">${esc(courseShortLabel(c))}</span>${before(c).key === after(c).key ? '<p class="alt-meta">No change</p>' : `<p class="alt-meta">Was: ${esc(fit(before(c)).text)}</p>`}${fitHtml(after(c))}${proofHtml(after(c))}</div></li>`).join('')}</ul>` : ''}
        ${changed && step ? `<div class="alt-answers alt-gap--small" data-ladder-plan>${button('advice', 'Plan how to improve', { id: step.key })}</div>` : ''}
      </section>
      <div class="alt-try-grid__edit">
        <fieldset class="alt-grades"><legend class="alt-subheading">Change the grades</legend><p class="alt-text">Your saved grades stay the same.</p>${total ? `<label class="alt-pick" for="tg-total"><span>Total points</span><input id="tg-total" class="alt-field" type="number" inputmode="numeric" min="24" max="45" value="${esc(tg.total || String(now))}" data-g-change="tg-total"></label>`
          : have.map((s, i) => select(`tg-${i}`, s, `<option value="">Not set</option>${rule.scale.map(g => `<option${(tg.grades[s] ?? map[s]) === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}`, `data-g-change="tg-grade" data-subject="${esc(s)}"`)).join('')}</fieldset>
        ${moved && word(trial) ? `<p class="alt-meta alt-now">${will.length} ${will.length === 1 ? 'looks right' : 'look right'} at ${esc(then)}.</p>` : ''}
        ${changed ? link('tg-reset', 'Start again') : ''}
        ${fieldPick}</div></div>
      <p class="alt-meta alt-gap">Counts only courses checked in full. Meeting the requirements isn’t the same as an offer.</p>`);
  }
  const trialText = w => (w ? '<p class="alt-text">These grades don’t change which courses look right.</p>' : '<p class="alt-text">Choose a grade for each subject.</p>');
  Object.assign(G.changes, {
    'tg-field': el => { tg.cat = el.value; redraw(renderGrades, '#tg-field'); },
    'tg-grade': el => { tg.grades[el.dataset.subject] = el.value; redraw(renderGrades, `#${el.id}`); },
    'tg-total': el => { const v = Number(el.value); if (!(v >= 24 && v <= 45)) { showToast('Choose a total from 24 to 45.'); return; } tg.total = String(v); redraw(renderGrades, '#tg-total'); },
  });

  /* ═══ Universities: all courses ══════════════════════════════ */

  const more = new Set();   // groups opened in full
  let _seen = '';
  const filtered = () => (_touched && state.selectedCategories.size > 0) || state.countryFilter !== 'All';
  let _touched = false;     // the student chose the field filter themselves
  const inFilter = c => (state.countryFilter === 'All' || c.country === state.countryFilter) && (!state.selectedCategories.size || state.selectedCategories.has(c.category));
  // Interests set the field until the student changes it. A search they haven't narrowed looks everywhere.
  function useInterests() { if (!_touched) state.selectedCategories = new Set(kept().filter(id => CATEGORY_LABEL_MAP[id])); }
  const placeText = () => { const f = [...state.selectedCategories].map(low), where = state.countryFilter === 'All' ? '' : ` in ${({ UK: 'the UK', US: 'the US', UAE: 'the UAE' })[state.countryFilter] ?? COUNTRY_LABELS[state.countryFilter]}`; return { f, where }; };

  function profileLine() {
    const p = profile(), have = p.subjects ?? [], pred = predictedLabel(p), entry = planningContext().entryYear, box = $('academicLine');
    if (!box) return;
    const editing = !$('academicEdit').classList.contains('hidden');
    $('academicEdit').classList.toggle('alt-edit--new', !have.length);
    box.innerHTML = `<p class="alt-text">${have.length ? `<strong>${esc(subjectWord(have))}</strong>${pred ? ` · ${esc(pred)}` : ''}` : p.qualificationSystem ? 'Add your subjects to see which courses fit.' : 'Choose your qualification to see which courses fit.'}${have.length && entry ? ` · ${entry} entry` : ''}</p>
      ${p.qualificationSystem ? `<button type="button" class="alt-action alt-action--quiet alt-action--small" data-g="uni-edit" aria-expanded="${editing}" aria-controls="academicEdit">${editing ? 'Done' : have.length ? 'Edit' : 'Add subjects'}</button>` : button('system', 'Choose', { more: 'data-small' })}`;
  }
  function filterBar() {
    const box = $('uniFilters');
    if (!box) return;
    const mineSet = kept().filter(id => CATEGORY_LABEL_MAP[id]), sel = [...state.selectedCategories], isMine = mineSet.length > 1 && same(sel, mineSet), one = sel.length === 1 ? sel[0] : '';
    box.innerHTML = `${select('fieldFilter', 'Field', `<option value="">All fields</option>${mineSet.length > 1 ? `<option value="mine"${isMine ? ' selected' : ''}>My interests</option>` : ''}${CATEGORIES.map(c => `<option value="${c.id}"${c.id === one ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}`, 'data-g-change="uni-field"')}
      ${select('countryFilter', 'Country', `<option value="All">All countries</option>${Object.entries(COUNTRY_LABELS).filter(([k]) => courses.some(c => c.country === k)).map(([k, l]) => `<option value="${esc(k)}"${k === state.countryFilter ? ' selected' : ''}>${esc(l)}</option>`).join('')}`, 'data-g-change="uni-country"')}
      ${sel.length || state.countryFilter !== 'All' ? link('uni-reset', 'Clear filters') : ''}`;
  }
  // A course kept under two fields is one course here. The saved copy is the one shown.
  const once = l => { const m = new Map(); l.forEach(c => { const k = JSON.stringify([c.university, c.name, c.degreeLevel]); if (!m.has(k) || S.isInShortlist(c.id)) m.set(k, c); }); return [...m.values()]; };
  function renderCourses() {
    const grid = $('courseGrid'), sum = $('resultSummary');
    if (!grid || !sum) return;
    useInterests();
    profileLine();
    filterBar();
    const words = searchWords(state.resultSearch), only = courses.find(c => c.university === state.resultSearch.trim())?.university,   // a university's whole name means that one, not every name it is part of
      hits = only ? courses.filter(c => c.university === only) : words.length ? courses.filter(c => words.every(w => courseSearchText(c).includes(w))) : courses, wide = words.length > 0 && !filtered();
    const pool = once(wide ? hits : hits.filter(inFilter)), beyond = words.length ? once(hits).length - pool.length : 0, have = (profile().subjects ?? []).length, { f, where } = placeText();
    const sig = JSON.stringify([state.resultSearch, [...state.selectedCategories], state.countryFilter]);
    if (sig !== _seen) { more.clear(); _seen = sig; }
    const groups = {};
    pool.forEach(c => { const a = assessmentFor(c); (groups[a.key] ??= []).push(c); });
    const first = kept(), rank = c => { const i = first.indexOf(c.category); return i < 0 ? 9 : i; }, gap = c => assessmentFor(c).grades.short?.steps ?? 0;
    Object.values(groups).forEach(l => l.sort((a, b) => rank(a) - rank(b) || gap(a) - gap(b) || a.university.localeCompare(b.university) || a.name.localeCompare(b.name)));
    const offers = k => (groups[k] ?? []).filter(c => !assessmentFor(c).grades.boundary).length, within = offers('fits') + offers('close'), ok = pool.filter(c => hasTheSubjects(assessmentFor(c))).length;
    const compared = within + offers('below');
    sum.textContent = `${n(pool.length, wide || !f.length ? 'course' : `${joinAnd(f)} course`)}${wide ? '' : where}${words.length ? ` for “${state.resultSearch.trim()}”` : ''}.${have && pool.length ? ` Your subjects look right for ${ok}.${compared ? ` Your grades look right for ${within} of the ${compared} Altiora can compare.` : ''}` : ''}`;
    const out = [];
    if (beyond) out.push(`<p class="alt-text alt-beyond">${n(beyond, 'more match', 'more matches')} outside your filters. ${link('uni-reset', beyond === 1 ? 'Show it' : 'Show them')}</p>`);
    if (!pool.length && !beyond) out.push(words.length ? `<p class="alt-text alt-lead" data-none>No course here matches “${esc(state.resultSearch.trim())}”. Altiora covers some universities, not all. Try the university or subject on its own.</p>`
      : `<p class="alt-text alt-lead" data-none>Altiora has no ${esc(joinAnd(f))} courses${esc(where)} yet. That’s a gap in Altiora, not proof there are none.</p>`);
    let i = 0;
    A.KEYS.filter(k => groups[k]?.length).forEach(k => {
      const l = groups[k], show = more.has(k) || l.length <= (i ? 5 : 8) ? l.length : i ? 3 : 6;
      out.push(`<section class="alt-group" id="results-group-${k}" data-group="${k}" aria-labelledby="group-${k}"><h2 class="alt-subheading" id="group-${k}">${esc(k === 'start' ? 'Courses to explore' : A.KINDS[k].group)} <span class="alt-group__n">${l.length}</span></h2>
        <ul class="alt-courses">${l.slice(0, show).map(c => rowHtml(c)).join('')}</ul>${show < l.length ? button('uni-more', `Show all ${l.length}`, { id: k }) : ''}</section>`);
      i += 1;
    });
    if (pool.length) out.push('<p class="alt-meta alt-gap" data-not-offer>Meeting a course’s requirements isn’t the same as an offer. Check the university’s own page.</p>');
    grid.innerHTML = out.join('');
    tray();
  }
  Object.assign(G.changes, {
    'uni-field': el => { _touched = true; state.selectedCategories = new Set(el.value === 'mine' ? kept() : el.value ? [el.value] : []); redraw(renderCourses, '#fieldFilter'); },
    'uni-country': el => { state.countryFilter = el.value; redraw(renderCourses, '#countryFilter'); },
    tag: el => { S.setTargetTag(el.dataset.targetTag, el.value); },
  });
  /** Open the list on one field. @param {string} cat */
  function showField(cat) { _touched = true; state.countryFilter = 'All'; state.resultSearch = ''; if ($('resultSearchInput')) $('resultSearchInput').value = ''; state.selectedCategories = new Set([cat]); switchMode('check'); top(); }
  /** Open the list on one university. @param {string} name */
  function showUniversity(name) { _touched = true; state.countryFilter = 'All'; state.selectedCategories = new Set(); state.resultSearch = name; if ($('resultSearchInput')) $('resultSearchInput').value = name; switchMode('check'); top(); }

  /* ═══ Universities: saved ════════════════════════════════════ */

  function renderSaved() {
    const panel = $('panel-shortlist');
    if (!panel) return;
    const { courses: saved, retired } = savedCourseState(), notice = retiredNoticeHtml(retired);
    _open = [...panel.querySelectorAll('[data-target-more][open]')].map(d => d.closest('[data-course]').dataset.course);
    const moreOpen = [...panel.querySelectorAll('[data-course-more][open]')].map(d => d.dataset.courseMore);
    if (!saved.length) {
      panel.innerHTML = `<div class="alt-wide">${notice}<div class="shortlist-empty"><header class="alt-top"><h1 class="alt-heading" tabindex="-1">Save a course you like</h1><p class="alt-text">It can be a maybe. You can remove it any time.</p></header>${button('all-courses', 'Find a course', { kind: 'main' })}</div></div>`;
      wireRetiredNotice(panel);
      return;
    }
    const review = shortlistBalance(saved), s = suggestedCourses(saved), ideas = s.list.map(x => byId(x.id));
    panel.innerHTML = `<div class="alt-wide">${notice}
      <header class="alt-top"><h1 class="alt-heading" tabindex="-1">Your saved courses</h1><p class="alt-text alt-lead" data-list-review="${esc(review.kind)}">${esc(review.headline)}</p></header>
      <div class="alt-answers alt-lead-actions">${saved.length > 1 ? button('compare-saved', saved.length === 2 ? 'Compare both' : 'Compare courses', { kind: 'main' }) : button('compare-saved', 'Compare with another', { kind: 'main' })}${button('all-courses', 'Find another course')}</div>
      <h2 class="alt-sr">Courses, in your order</h2>
      <ol class="alt-courses" data-targets aria-label="Your saved courses, in your order">${saved.map((c, i) => rowHtml(c, { place: i + 1, last: saved.length, saved: true })).join('')}</ol>
      ${review.lines.length || review.advice ? `<section class="alt-gap" aria-labelledby="listHead"><h2 class="alt-subheading" id="listHead">Your list as a whole</h2><p class="alt-text">${esc(review.advice)}</p>${review.lines.map(l => `<p class="alt-text">${esc(l)}</p>`).join('')}<div class="alt-basis">${adviceLabelHtml()}</div></section>` : ''}
      ${ideas.length ? `<section class="alt-gap" aria-labelledby="ideasHead" data-suggested><h2 class="alt-subheading" id="ideasHead">${review.needsAlternative ? 'Grades nearer yours' : 'Similar courses'}</h2>${s.within || !s.limit ? '' : `<p class="alt-text" data-coverage-limit>${esc(s.limit)}</p>`}<ul class="alt-courses">${ideas.map(c => rowHtml(c)).join('')}</ul></section>`
        : review.needsAlternative && s.limit ? `<p class="alt-text alt-gap" data-coverage-limit>${esc(s.limit)}</p>` : ''}
      ${gradeLadder(s.target).steps.length ? `<section class="alt-try"><div><h2 class="alt-subheading">What could better grades change?</h2></div>${button('grades', 'Try grades')}</section>` : ''}
      <div class="alt-folds alt-gap">${fold('Tests, dates and grades across your list', `<div class="alt-inner">${shortlistFactsHtml(saved)}</div>`)}${fold('Download or print', `<div class="alt-answers"><button id="exportCsvBtn" class="alt-action alt-action--quiet" type="button">Download my list (CSV)</button><button class="alt-action alt-action--quiet" type="button" data-open-summary>Print a summary</button></div>`)}</div>
      <div class="alt-inner">${privacyNoteHtml()}</div></div>`;
    panel.querySelector('#exportCsvBtn')?.addEventListener('click', exportShortlistToCSV);
    wireRetiredNotice(panel);
    wireCardMore(panel);
    panel.querySelectorAll('.alt-course').forEach(wireTargetBreakdown);
    moreOpen.forEach(id => { const d = panel.querySelector(`[data-course-more="${CSS.escape(id)}"]`); if (d) d.open = true; });
    tray();
  }

  /* ═══ Compare courses ════════════════════════════════════════ */

  const wide = window.matchMedia('(min-width: 811px)');
  let _own = false;   // the student picked them, so nothing replaces their choice
  function pickPair() {
    const saved = savedCourses(), s = suggestedCourses(saved);
    if (saved.length > 1) return saved.slice(0, wide.matches ? 3 : 2);
    if (saved.length) return [saved[0], ...s.list.slice(0, 1).map(x => byId(x.id))];
    const f = kept().filter(id => CATEGORY_LABEL_MAP[id]), pool = courses.filter(c => f.includes(c.category)), good = pool.filter(c => ['fits', 'close', 'below', 'ungraded', 'confirm'].includes(assessmentFor(c).key));
    return f.length ? [...good, ...pool].filter((c, i, l) => l.findIndex(x => x.university === c.university) === i).slice(0, 2) : [];
  }
  /** Start a comparison: these courses, or the best starting pair. @param {string[]} [ids] */
  function compareCourses(ids) {
    if (ids?.length) { chosen.clear(); ids.slice(0, MOST).forEach(id => chosen.add(id)); _own = true; }
    switchMode('compare');
    top();
  }
  function factsFor(c) {
    const a = assessmentFor(c), named = a.grades.named.map(x => `${x.need} in ${x.subject}`), req = needs(c), extra = a.extras.filter(e => e.kind !== 'test' && e.kind !== 'note').map(e => e.text);
    const subj = a.subjects.state === 'unknown' ? 'Not checked' : req.length ? joinAnd(req) : 'None listed', tests = testNames(a), opt = a.extras.filter(e => e.kind === 'test' && e.optional).map(e => e.name);
    return { c, a, facts: {
      'Published grades': `${asksFor(a)}${named.length ? `, with ${joinAnd(named)}` : ''}`,
      'Your predicted grades': mine(a) || (predictedLabel() || 'Not added'),
      'Required subjects': `${subj}${a.key === 'start' || subj === 'Not checked' || subj === 'None listed' ? '' : `. ${subjectFact(c, a)}`}`,
      'Admissions test': tests.length ? joinAnd(tests) : opt.length ? `${joinAnd(opt)} (optional)` : a.extras.some(e => e.test) ? a.extras.find(e => e.test).name ?? 'Only some applicants' : courseRequirementRecord(c, 'admissionsTests') ? 'None listed' : 'Not checked',
      'Also asks for': extra.join(' ') || 'Nothing else listed',
      Country: COUNTRY_LABELS[c.country] ?? c.country,
      'Entry year and checks': proof(a),
    } };
  }
  function renderCompare() {
    const panel = $('panel-compare');
    if (!panel) return;
    if (!_own || !chosen.size) { chosen.clear(); pickPair().filter(Boolean).forEach(c => chosen.add(c.id)); }
    const list = [...chosen].map(byId).filter(Boolean), head = '<h1 class="alt-heading alt-heading--tool" tabindex="-1">Compare courses</h1>';
    if (!list.length) { panel.innerHTML = `<div class="alt-wide">${head}<p class="alt-text alt-lead">Choose Compare on any two courses.</p>${button('all-courses', 'Find courses', { kind: 'main' })}<div data-step-end></div></div>`; G.stepEnd(); return; }
    const cols = list.map(factsFor), keys = Object.keys(cols[0].facts), differs = keys.filter(k => new Set(cols.map(x => x.facts[k])).size > 1), alike = keys.filter(k => !differs.includes(k) || cols.length < 2);
    const nearer = suggestedCourses(savedCourses()).list.map(x => byId(x.id)), near = shortlistBalance(savedCourses()).needsAlternative ? nearer.find(c => c && !chosen.has(c.id)) : null;   // grades nearer theirs
    const spare = [...savedCourses(), ...nearer].filter((c, i, l) => c && !chosen.has(c.id) && l.indexOf(c) === i);
    const src = x => { const l = courseSourceLink(x.c); return l ? `<span class="reqs__sources">${UI.sourceLinkHtml(l, { short: true })}</span>` : ''; };
    const doing = x => `<div class="alt-answers">${saveBtn(x.c)}<button type="button" class="alt-action alt-action--plain alt-action--small" data-g="cmp-out" data-id="${esc(x.c.id)}" aria-label="Take out ${esc(courseShortLabel(x.c))}">Take out</button></div>`;
    const title = x => `<span class="alt-course__uni">${esc(x.c.university)}</span> <span class="alt-course__title">${esc(x.c.name)}</span>`;
    const trade = list.length === 2 ? A.tradeoffs(assessedCourse(list[0]), assessedCourse(list[1])) : [];
    const shown = cols.length < 2 ? keys : differs;
    // A table where there is room; on a phone each fact is a small list, so nothing scrolls sideways.
    const body = wide.matches ? `<div class="alt-compare"><table class="alt-table alt-table--courses"><thead><tr><td></td>${cols.map(x => `<th scope="col" data-compare="${esc(x.c.id)}">${title(x)}</th>`).join('')}</tr></thead><tbody>
        <tr><th scope="row">Your fit</th>${cols.map(x => `<td>${fitHtml(x.a)}</td>`).join('')}</tr>${shown.map(k => `<tr data-fact="${esc(k)}"><th scope="row">${esc(k)}</th>${cols.map(x => `<td>${esc(x.facts[k])}</td>`).join('')}</tr>`).join('')}
        <tr><td></td>${cols.map(x => `<td>${doing(x)}${src(x)}</td>`).join('')}</tr></tbody></table></div>`
      : `<ol class="alt-compare__who">${cols.map((x, i) => `<li data-compare="${esc(x.c.id)}"><h2><span class="alt-course__place">${i + 1}</span> ${title(x)}</h2>${fitHtml(x.a)}</li>`).join('')}</ol>
        ${shown.map(k => `<section class="alt-compare__fact" data-fact="${esc(k)}"><h3 class="alt-meta">${esc(k)}</h3><dl>${cols.map((x, i) => `<div><dt><span aria-hidden="true">${i + 1}</span><span class="alt-sr">${esc(courseShortLabel(x.c))}</span></dt><dd>${esc(x.facts[k])}</dd></div>`).join('')}</dl></section>`).join('')}
        <ul class="alt-rows">${cols.map((x, i) => `<li class="alt-row"><div><span class="alt-row__title">${i + 1}. ${esc(courseShortLabel(x.c))}</span>${src(x)}</div>${doing(x)}</li>`).join('')}</ul>`;
    panel.innerHTML = `<div class="alt-wide">${head}
      ${trade.length ? `<section class="alt-diff" aria-labelledby="diffHead" data-differences><h2 class="alt-row__title" id="diffHead">${esc(courseShortLabel(list[1]))}, compared with ${esc(courseShortLabel(list[0]))}</h2><ul>${trade.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      <div aria-live="polite">${body}</div>
      ${cols.length > 1 && alike.length ? `<section class="alt-gap--small" data-alike><h2 class="alt-row__title">The same for ${cols.length === 2 ? 'both' : `all ${cols.length}`}</h2><dl class="alt-facts alt-facts--big">${alike.map(k => `<div><dt>${esc(k)}</dt><dd>${esc(cols[0].facts[k])}</dd></div>`).join('')}</dl></section>` : ''}
      <div data-step-end></div>
      <section class="alt-try"><div><h2 class="alt-subheading">${cols.length < 2 ? 'Add a second course' : 'Compare another'}</h2>${near && chosen.size < MOST ? `<p class="alt-text" data-nearer>Grades nearer yours: ${esc(courseShortLabel(near))} ${assessmentFor(near).grades.boundary ? 'gives an indicative' : 'asks for'} ${esc(asksFor(assessmentFor(near)))}. ${link('pick-near', 'Add it', near.id)}</p>` : ''}</div>${chosen.size < MOST && spare.length ? select('cmp-add', 'Add a saved or similar course', `<option value="">Choose a course</option>${spare.map(c => `<option value="${esc(c.id)}">${esc(courseShortLabel(c))}</option>`).join('')}`, 'data-g-change="cmp-add"') : ''}${button('all-courses', 'Find courses')}</section>
      <p class="alt-meta alt-gap">Popular courses turn away many people who meet their grades. Compare what you’d study and where you’d live too.</p></div>`;
    G.stepEnd();
  }
  wide.addEventListener?.('change', () => { if (state.mode === 'compare') renderCompare(); });
  G.changes['cmp-add'] = el => { if (!el.value) return; chosen.add(el.value); _own = true; redraw(renderCompare, '#cmp-add, [data-g="all-courses"]'); };

  // What has been picked to compare, along the bottom of the lists.
  function tray() {
    const box = $('compareTray');
    if (!box) return;
    const l = _own ? [...chosen].map(byId).filter(Boolean) : [], show = l.length > 0 && ['check', 'shortlist'].includes(state.mode);
    box.classList.toggle('hidden', !show);
    document.body.classList.toggle('has-tray', show);
    if (show) box.innerHTML = `<p>${l.length === 1 ? `${esc(courseShortLabel(l[0]))}. Pick another to compare.` : `${l.length} courses to compare`}</p><div>${l.length > 1 ? button('compare-picked', 'Compare', { kind: '' }) : ''}${button('pick-clear', 'Clear', { kind: 'plain' })}</div>`;
  }

  /* ═══ Actions ════════════════════════════════════════════════ */

  // With subjects saved the grades come first and the subjects fold away; without, the subjects are the question.
  const edit = on => { if (on) openPicker(!(profile().subjects ?? []).length); $('academicEdit').classList.toggle('hidden', !on); profileLine(); };
  Object.assign(G.acts, {
    field: id => openFieldOverview(id, { from: 'strengths' }),
    'field-courses': id => showField(STRENGTH_FIELDS[id]?.category ?? id),
    keep: cat => { togglePinnedField(cat); if (state.mode === 'field-overview') redraw(() => renderField(_field), '#keepField'); },
    'pick-near': id => { chosen.add(id); _own = true; redraw(renderCompare, '#cmp-add, #panel-compare [data-g="all-courses"]'); },
    'compare-subjects': cat => { if (cat && !(cs?.fields ?? []).includes(cat)) cs = startSubjects([cat]); switchMode('plan'); top(); },
    'cs-drop': id => { const [i, ...s] = id.split('|'), name = s.join('|'), k = Number(i); cs.combos[k] = cs.combos[k].filter(x => x !== name && !(name === 'Mathematics' && x === 'Further Mathematics')); cs.ask = null; redraw(renderSubjects, `#cs-add-${k}`); },
    'cs-swap': id => { cs.combos[1] = JSON.parse(id); cs.ask = null; redraw(renderSubjects, '#panel-plan [data-g="cs-swap"], #cs-add-1'); document.querySelector('#panel-plan [data-trade]')?.scrollIntoView({ block: 'nearest' }); },
    'cs-use': id => { cs.ask = Number(id); redraw(renderSubjects, '#askHead'); document.querySelector('#panel-plan .alt-confirm')?.scrollIntoView({ block: 'nearest' }); },
    'cs-no': () => { const i = cs.ask; cs.ask = null; redraw(renderSubjects, `[data-g="cs-use"][data-id="${i}"]`); },
    'cs-yes': () => {
      const c = cs.combos[cs.ask], p = profile(), pred = p.predictedGrades;
      S.setProfile({ subjects: c.slice(), ...(pred && typeof pred === 'object' ? { predictedGrades: Object.fromEntries(Object.entries(pred).filter(([k]) => c.includes(k))) } : {}) });
      applyProfileSystem(p.qualificationSystem);
      cs.ask = null;
      showToast('Your subjects are changed');
      redraw(renderSubjects, '#panel-plan h1');
      top();
    },
    grades: () => { switchMode('whatif'); top(); },
    'tg-try': id => { const v = JSON.parse(id); if (v.total) tg.total = String(v.total); else tg.grades = v; redraw(renderGrades, `[data-g="tg-try"][data-id="${CSS.escape(id)}"]`); },
    'tg-reset': () => { tg = { cat: tg.cat, grades: {}, total: '' }; redraw(renderGrades, '#tg-field'); },
    'ask-subjects': to => showSubjectOnboard({ then: to }),
    save: (id, b) => {
      const was = S.isInShortlist(id), removing = !!b.dataset.removeCourse;
      toggleShortlist(id);
      if (removing) { ($('panel-shortlist').querySelector('[data-remove-course]') ?? $('panel-shortlist').querySelector('h1'))?.focus({ preventScroll: true }); return; }
      if (state.mode === 'shortlist') { [...document.querySelectorAll(`#panel-shortlist [data-course="${CSS.escape(id)}"] button`)][0]?.focus({ preventScroll: true }); return; }
      const c = byId(id);
      document.querySelectorAll(`[data-g="save"][data-id="${CSS.escape(id)}"]`).forEach(x => { x.outerHTML = saveBtn(c, x.classList.contains('alt-action--main')); });
      document.querySelector(`#panel-${state.mode} [data-g="save"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      if (was) chosen.delete(id);
    },
    pick: id => {
      if (!_own) { chosen.clear(); _own = true; }
      if (chosen.has(id)) chosen.delete(id); else if (chosen.size >= MOST) { showToast(`Compare up to ${MOST} at once. Take one out first.`); return; } else chosen.add(id);
      const c = byId(id);
      document.querySelectorAll(`[data-g="pick"][data-id="${CSS.escape(id)}"]`).forEach(x => { x.outerHTML = compareBtn(c); });
      tray();
      document.querySelector(`#panel-${state.mode} [data-g="pick"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    },
    'pick-clear': () => { const ids = [...chosen]; chosen.clear(); _own = false; ids.forEach(id => document.querySelectorAll(`[data-g="pick"][data-id="${CSS.escape(id)}"]`).forEach(x => { x.outerHTML = compareBtn(byId(id)); })); tray(); document.querySelector(`#panel-${state.mode} h1`)?.focus({ preventScroll: true }); },
    system: () => askSystem(),
    'one-edit': () => showSubjectOnboard({ then: 'course', grades: true, edit: (profile().subjects ?? []).length > 0 }), 'one-university': name => showUniversity(name),
    'copy-reqs': (id, b) => {
      const text = buildRequirementsText(byId(id)), done = () => { b.textContent = 'Copied ✓'; }, byHand = () => { if (legacyCopyText(text)) done(); else { showManualCopyBox(b.parentElement, text); showToast('Couldn’t copy. The text is selected below: press Ctrl+C, or ⌘C on a Mac.'); } };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, byHand); else byHand();
    },
    'compare-picked': () => compareCourses(), 'compare-saved': () => { _own = false; chosen.clear(); compareCourses(); },
    'cmp-out': id => { chosen.delete(id); _own = chosen.size > 0; redraw(renderCompare, '#panel-compare h1'); },
    'all-courses': () => { switchMode('check'); top(); },
    'uni-edit': () => { const on = $('academicEdit').classList.contains('hidden'); edit(on); document.querySelector('[data-g="uni-edit"]')?.focus({ preventScroll: true }); },
    'uni-more': k => { more.add(k); const at = document.querySelectorAll(`#results-group-${k} .alt-course`).length; renderCourses(); const next = document.querySelectorAll(`#results-group-${k} .alt-course`)[at]; next?.querySelector('button')?.focus({ preventScroll: true }); },
    'uni-reset': () => { _touched = true; state.selectedCategories = new Set(); state.countryFilter = 'All'; redraw(renderCourses, '#fieldFilter'); },
    'move-target': (id, b) => {
      const by = Number(b.dataset.targetMove);
      if (!moveVisibleTarget(id, by)) return;
      const q = `#panel-shortlist [data-target-id="${CSS.escape(id)}"]`;
      (document.querySelector(`${q}[data-target-move="${by}"]:not([disabled])`) ?? document.querySelector(`${q}:not([disabled])`))?.focus();
    },
  });

  function init() {
    // “toggle” doesn't bubble, so it is caught on the way down.
    document.addEventListener('toggle', e => { const d = e.target; if (d.open && d.dataset?.courseMore) fillDetails(d); }, true);
    $('resultSearchInput')?.addEventListener('input', e => { state.resultSearch = e.target.value; renderCourses(); });
    $('uniSearch')?.addEventListener('submit', e => { e.preventDefault(); $('resultSummary')?.scrollIntoView({ block: 'nearest' }); });
  }
  const views = { strengths: renderExplore, plan: renderSubjects, whatif: renderGrades, check: renderCourses, shortlist: renderSaved, compare: renderCompare, course: renderCourse };
  function render(mode) { tray(); if (mode === 'field-overview' && _field) renderField(_field); else views[mode]?.(); }
  // The profile changed: trial grades and subjects start again from what is saved.
  function forget() { cs = null; tg = null; }
  return { init, render, renderField, renderCourses, compareCourses, showField, showUniversity, openCourse, setCourse, courseId, edit, forget, fit, fitHtml, proof, setFilterTouched: v => { _touched = v; } };
})();
