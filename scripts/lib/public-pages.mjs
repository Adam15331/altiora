// @ts-check
/* The public pages in the redesign: one course, one university, one field guide, and the site-information pages.
 *
 * Each is a possible first meeting with Altiora. The first phone screen says what the page is about, the headline
 * facts and what to do next. The rest is there to read, one part at a time. What a page is about goes with the student
 * into Altiora through the address of its main button (first-questions.js, arrival).
 *
 * Nothing here states a requirement: values, statuses, dates and sources come from the typed records, and each full
 * row is drawn by requirements-view.js, as inside Altiora. Pure: data in, HTML out.
 *
 * NEW_LOOK lists the pages that have moved over. The rest keep the older templates until the design is approved. */
import { createRequire } from 'node:module';
import { SITE, esc, pageShell } from './site-pages.mjs';
import { distinctCourseCount } from './coverage-copy.mjs';
import { COUNTRY_NAMES, breadcrumbs, courseDescription, courseTitle, displayName, officialUrl, scoreOf, shown } from './course-pages.mjs';

const require = createRequire(import.meta.url);
/** @type {typeof import('../../requirements-view.js')} */
const view = require('../../requirements-view.js');
/** @type {typeof import('../../trust-ui.js')} */
const UI = require('../../trust-ui.js');

/** @typedef {import('./course-pages.mjs').Model} Model */
/** @typedef {import('../../requirement-records.js').RequirementRecord} RequirementRecord */
/** @typedef {{pieces: ReturnType<typeof import('./site-pages.mjs').appPieces>, pagesCssV: string}} Env */
/** @typedef {NonNullable<ReturnType<Model['universities']['get']>>} University */

/** The pages in the new design. */
export const NEW_LOOK = new Set(['courses/uk-maths-durham.html', 'universities/durham-university.html', 'fields/engineering.html', 'how-altiora-works.html']);

const theCountry = (/** @type {string} */ code) => ({ UK: 'the UK', US: 'the US' })[code] ?? COUNTRY_NAMES[code] ?? code;
const theField = (/** @type {string} */ name) => name.toLowerCase();
/** @param {Array<[string, string]>} links */
const crumbs = links => `<nav class="pg-crumbs" aria-label="Breadcrumb">${links.map(([href, text]) => `<a href="${esc(href)}">${esc(text)}</a>`).join('<span aria-hidden="true">/</span>')}</nav>`;
/** The field's own picture. It is scenery: the words beside it say everything. @param {string} category */
const picture = category => `<img class="alt-art pg-art" src="../images/fields/${({ sciences: 'natural-sciences' })[category] ?? category}.webp" width="720" height="450" alt="" decoding="async">`;
const fold = (/** @type {string} */ title, /** @type {string} */ body, { heading = 'h3', note = '' } = {}) => `<details class="alt-more"><summary><${heading}>${esc(title)}</${heading}>${note ? `<span class="pg-note">${note}</span>` : ''}</summary><div class="alt-more__body">${body}</div></details>`;
/** @param {string} status */
const statusWord = status => `<span class="alt-status alt-status--${status === 'verified' ? 'ok' : status === 'partial' ? 'caution' : 'none'}">${esc(UI.STATUS_LABEL[/** @type {keyof typeof UI.STATUS_LABEL} */ (status)])}</span>`;

/** The names of the subjects a checked record requires. @param {RequirementRecord | null} r @returns {string[]} */
const required = r => (r && !['unverified', 'notApplicable'].includes(shown(r)) ? (r.entry?.subjects?.required ?? []).map((/** @type {{name: string}} */ s) => s.name) : []);

/** The tests a checked record says are required. Its codes name them; its words say whether they are required. @param {RequirementRecord | null} r */
function requiredTests(r) {
  if (!r || shown(r) === 'unverified' || r.entry?.none) return [];
  const items = r.entry?.items ?? [];
  return (r.entry?.codes ?? []).filter((/** @type {string} */ c) => items.some((/** @type {string} */ i) => new RegExp(`^${c}\\b[^.;]*— required`).test(i)));
}

/** An offer as a figure. A published minimum says so: it is not what a university usually offers. An offer in words has no figure. @param {RequirementRecord | null} r */
function offer(r) {
  const v = scoreOf(r), min = v && /^(\S+) \(published minimum/.exec(v), e = /** @type {any} */ (r?.entry), levels = e?.boundary?.levels, two = e?.otherDegree;
  if (v && levels) return { value: `${levels.length > 1 ? `${levels[0].need} to ` : ''}${levels.at(-1).need}${e.overallScore != null ? ' points' : ''}`, kind: `indicative${levels.length > 1 ? ', by programme' : ''}` };
  if (v && two) return { value: e.typicalOffer ?? `${e.overallScore} points`, kind: `${e.degree.name}. ${two.degree.name}: ${two.typicalOffer ?? `${two.overallScore} points`}` };
  return !v ? null : min ? { value: min[1], kind: 'published minimum' } : v.length <= 12 ? { value: v, kind: '' } : { words: v, kind: '' };
}

/** What the course asks for, in the fewest facts: each with the record it came from. @param {Model} model @param {any} course */
export function headline(model, course) {
  const at = (/** @type {string} */ id) => model.recordOf(course, id), a = at('aLevel'), ib = at('ib'), sat = at('satAct'), pre = at('subjectPrerequisites'), tests = at('admissionsTests');
  /** @type {Array<{label: string, value: string, big?: boolean, record: RequirementRecord | null}>} */ const out = [];
  for (const [label, r] of /** @type {const} */ ([['A-level', a], ['IB', ib]])) { const o = offer(r); if (o?.value) out.push({ label: o.kind ? `${label}, ${o.kind}` : label, value: o.value, big: true, record: r }); else if (o?.words) out.push({ label, value: o.words, record: r }); }
  if (!out.length && sat && shown(sat) !== 'unverified') { const v = String(sat.entry?.items?.[0] ?? '').split(/ — |;|:/)[0]; if (v && v.length < 60) out.push({ label: 'SAT / ACT', value: v, record: sat }); }
  const names = required(a).length ? required(a) : required(ib), first = String(pre?.entry?.items?.[0] ?? '');
  if (names.length) out.push({ label: 'Required subjects', value: names.join(', '), record: required(a).length ? a : ib });
  else if (pre && shown(pre) !== 'unverified' && pre.entry?.none) out.push({ label: 'Required subjects', value: 'None listed', record: pre });
  else if (pre && shown(pre) !== 'unverified' && /^Required: /.test(first) && first.length < 90) out.push({ label: 'Required subjects', value: first.replace(/^Required: /, ''), record: pre });
  const need = requiredTests(tests);
  if (need.length) out.push({ label: 'Admissions test', value: need.join(', '), record: tests });
  return out;
}

/** The lowest status and the oldest date among some records: a line over several facts can't claim more than the weakest. @param {Array<RequirementRecord | null>} records */
function standing(records) {
  const list = records.filter(r => r && shown(r) !== 'notApplicable'), dates = list.map(r => r?.lastChecked).filter(Boolean).sort();
  const status = !list.length || list.some(r => shown(r) === 'unverified') ? 'unverified' : list.some(r => shown(r) === 'partial') ? 'partial' : 'verified';
  return { status, date: dates[0] ?? null };
}

// The order a reader needs: how they are judged first, the routes that are less common last.
const ORDER = ['aLevel', 'ib', 'subjectPrerequisites', 'admissionsTests', 'otherRequirements', 'englishLanguage', 'otherQualifications', 'satAct'];
const ORDER_US = ['satAct', 'subjectPrerequisites', 'admissionsTests', 'otherRequirements', 'otherQualifications', 'ib', 'aLevel', 'englishLanguage'];
const LABELS = /** @type {Record<string, string>} */ ({ aLevel: 'A-levels', ib: 'IB', subjectPrerequisites: 'Subjects', admissionsTests: 'Admissions tests', otherRequirements: 'Interviews and other requirements', englishLanguage: 'English language', otherQualifications: 'AP, Hong Kong DSE and other qualifications', satAct: 'SAT and ACT' });

/** @param {Model} model @param {any} course */
function requirementsHtml(model, course) {
  const url = officialUrl(course), recs = model.records(course);
  const rows = (course.country === 'US' ? ORDER_US : ORDER).map(id => ({ cat: /** @type {any} */ (model.config.categories.find(c => c.id === id)), r: /** @type {RequirementRecord} */ (recs.find(r => r.category === id)) })).filter(x => x.r && x.cat);
  if (rows.length !== model.config.categories.length) throw new Error(`${course.id}: a requirement category has no place on the page.`);
  const checked = rows.filter(x => shown(x.r) !== 'unverified'), not = rows.filter(x => shown(x.r) === 'unverified');
  const full = (/** @type {typeof rows[number]} */ x) => `<dl class="reqs__list">${view.rowHtml(x.cat, x.r, url).replaceAll('</a> · <a', '</a> <a')}</dl>`;
  const short = (/** @type {RequirementRecord} */ r) => (shown(r) === 'notApplicable' ? '' : r.entry?.none ? 'None listed' : offer(r)?.value ?? '');
  return `<div class="alt-folds alt-inner">${checked.map(x => { const v = short(x.r); return fold(LABELS[x.cat.id], full(x), { note: `${v ? `${esc(v)} · ` : ''}${statusWord(shown(x.r))}` }); }).join('')}${not.length ? fold('Not verified yet', `<p class="alt-text">${UI.insufficientDataHtml()}. Altiora hasn’t checked these against an official page: ${esc(not.map(x => LABELS[x.cat.id]).join(', '))}. ${url ? `Check the <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">official course page<span class="alt-sr"> (opens in a new tab)</span></a>.` : 'Ask the university.'}</p>${not.filter(x => x.r.conditions || x.r.recorded).map(full).join('')}`, { note: `${not.length} of ${rows.length}` }) : ''}</div>`;
}

/** @param {Model} model @param {any[]} list */
const courseList = (model, list, withUniversity = false) => `<ul class="pg-links">${list.map(c => `<li><a href="../courses/${esc(c.id)}.html">${withUniversity ? `${esc(c.university)}<small>${esc(displayName(model, c))}</small>` : esc(displayName(model, c))}</a></li>`).join('')}</ul>`;
const CONFIRM = 'Requirements change every year. Always confirm them on the university’s official page before you apply.';

/** @param {Model} model @param {any} course @param {Env} env */
export function courseHtml(model, course, env) {
  const uni = /** @type {University} */ (model.universities.get(course.university)), field = model.fieldProfiles[course.category].name, name = displayName(model, course);
  const url = `${SITE}/courses/${course.id}.html`, official = officialUrl(course), facts = headline(model, course), big = facts.filter(f => f.big), rest = facts.filter(f => !f.big), s = standing(facts.map(f => f.record));
  const siblings = uni.courses.filter(c => c !== course && model.pageOf(c) === c);
  const sameField = model.paged.filter(c => c !== course && c.category === course.category && c.country === course.country && c.university !== course.university);
  const start = `../app.html?course=${course.id}`, some = sameField.slice(0, 6), more = sameField.slice(6);
  const body = `
    <section class="pg-hero">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Courses'], [`../universities/${uni.slug}.html`, course.university]])}
        <h1 class="alt-heading">${esc(name)} <span class="pg-at">at ${esc(course.university)}</span></h1>
        <p class="alt-meta">${esc(COUNTRY_NAMES[course.country] ?? course.country)} · ${esc(model.cycleLabel)}</p>
        ${facts.length ? `<dl class="pg-facts" aria-label="Headline entry requirements">${big.map(f => `<div class="pg-facts__big"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}${rest.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>
        <p class="alt-meta">${statusWord(s.status)}${s.date ? ` · checked ${UI.lastCheckedHtml(s.date, { prefix: '' })}` : ''}</p>` : `<p class="alt-text">Altiora holds no set grades for this course. <a class="alt-link" href="#requirements">What it asks for</a> is below.</p>`}
        <div class="pg-do"><a class="alt-action alt-action--main" href="${esc(start)}">Check my subjects</a>
        <p class="alt-meta">See how your subjects and grades compare. Free, no account.</p></div>
      </div>
      ${picture(course.category)}
    </section>
    <section class="pg-part" id="requirements" aria-labelledby="reqHead">
      <h2 class="alt-heading" id="reqHead">Entry requirements</h2>
      <p class="alt-text">For ${esc(model.cycleLabel)}${model.applicationPeriod ? `, the ${esc(model.applicationPeriod)}` : ''}. Open one for the detail, the date it was checked and the official source.</p>
      ${requirementsHtml(model, course)}
      <p class="alt-text">${CONFIRM}</p>${official ? `
      <p><a class="alt-action alt-action--quiet" href="${esc(official)}" target="_blank" rel="noopener noreferrer">Official course page <span aria-hidden="true">↗</span><span class="alt-sr"> (opens in a new tab)</span></a></p>` : ''}
      ${fold('What verified and partly verified mean', Object.entries(UI.STATUS_MEANING).map(([k, v]) => `<p class="alt-text"><strong>${esc(UI.STATUS_LABEL[/** @type {keyof typeof UI.STATUS_LABEL} */ (k)])}:</strong> ${esc(v)}</p>`).join(''))}
    </section>${siblings.length ? `
    <section class="pg-part" aria-labelledby="hereHead">
      <h2 class="alt-heading" id="hereHead">More at ${esc(course.university)}</h2>
      ${courseList(model, siblings)}
      <p><a class="alt-action alt-action--quiet" href="../universities/${esc(uni.slug)}.html">Compare them side by side</a></p>
    </section>` : ''}
    <section class="pg-part" aria-labelledby="fieldHead">
      <h2 class="alt-heading" id="fieldHead">More in ${esc(theField(field))}</h2>
      <p class="alt-text">Not sure it’s for you? <a class="alt-link" href="../fields/${esc(course.category)}.html">Read what ${esc(theField(field))} is like</a>.</p>
      ${some.length ? courseList(model, some, true) : ''}${more.length ? fold(`${more.length} more in ${theCountry(course.country)}`, courseList(model, more, true)) : ''}
    </section>`;
  return pageShell({
    ...env, look: 'new', generator: 'scripts/build-course-pages.mjs', source: 'data/courseRequirements.js and the current cycle file in data/requirements/', url, body, start,
    title: courseTitle(model, course), description: courseDescription(model, course),
    structuredData: [breadcrumbs([{ name: 'Altiora', url: `${SITE}/` }, { name: 'Courses', url: `${SITE}/courses/` }, { name: course.university, url: `${SITE}/universities/${uni.slug}.html` }, { name, url }])],
  });
}

/** One figure in the comparison: the value, or in words why there is none. @param {RequirementRecord | null} r */
function figure(r) {
  const o = offer(r);
  if (o) return o.value ? `${esc(o.value)}${o.kind ? `<small>${esc(o.kind)}</small>` : ''}` : '<span class="pg-none">See its page</span>';
  if (!r || shown(r) === 'unverified') return '<span class="pg-none">Not verified</span>';
  return `<span class="pg-none">${esc(shown(r) === 'notApplicable' ? 'Not a route in' : (r.entry?.withheld ?? []).some((/** @type {string} */ w) => w === 'typicalOffer' || w === 'overallScore') ? 'See its page' : 'None recorded')}</span>`;
}

/** @param {Model} model @param {University} uni @param {Env} env */
export function universityHtml(model, uni, env) {
  const url = `${SITE}/universities/${uni.slug}.html`, count = distinctCourseCount(uni.courses), start = `../app.html?university=${uni.slug}`;
  const country = COUNTRY_NAMES[uni.country] ?? uni.country, seen = new Set();
  // A course listed under two fields is one row here.
  const rows = uni.courses.map(c => ({ c, page: model.pageOf(c) })).filter(x => { const k = model.primary(x.c).id; return !seen.has(k) && !!seen.add(k); });
  const figures = rows.filter(x => x.page).flatMap(x => [model.recordOf(x.c, 'aLevel'), model.recordOf(x.c, 'ib')]).filter(r => r && scoreOf(r));
  const all = standing(figures), same = new Set(figures.map(r => shown(r))).size < 2;
  // A column with no figure in it is said once, not in every row.
  const cols = /** @type {const} */ ([['aLevel', 'A-level'], ['ib', 'IB']]).filter(([id]) => rows.some(x => x.page && scoreOf(model.recordOf(x.c, id)))), gone = ['A-level', 'IB'].filter(l => !cols.some(c => c[1] === l));
  const line = (/** @type {typeof rows[number]} */ { c, page }) => {
    const name = esc(displayName(model, c)), field = esc(model.fieldProfiles[c.category].name), at = (/** @type {string} */ id) => model.recordOf(c, id);
    if (!page) return `<tr role="row"><th role="rowheader" scope="row">${name}<small>${field}</small></th><td role="cell" colspan="${cols.length + 1}" class="pg-table__wide"><span class="pg-none">Not verified yet. Check with the university.</span></td></tr>`;
    const subjects = headline(model, c).find(f => f.label === 'Required subjects')?.value, own = [at('aLevel'), at('ib')].filter(r => scoreOf(r));
    return `<tr role="row"><th role="rowheader" scope="row"><a href="../courses/${esc(page.id)}.html">${name}</a>${same || !own.length ? '' : `<small>${statusWord(standing(own).status)}</small>`}</th>${cols.map(([id, label]) => `<td role="cell" data-label="${label}">${figure(at(id))}</td>`).join('')}<td role="cell" data-label="Required subjects" class="pg-table__wide">${subjects ? esc(subjects) : '<span class="pg-none">See its page</span>'}</td></tr>`;
  };
  const cats = [...new Set(uni.courses.map(c => c.category))];
  const body = `
    <section class="pg-hero pg-hero--short">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Universities']])}
        <h1 class="alt-heading">${esc(uni.name)}</h1>
        <p class="alt-meta">${esc(country)} · ${esc(model.cycleLabel)} · ${count === 1 ? '1 course' : `${count} courses`} on Altiora</p>
        <div class="pg-do"><a class="alt-action alt-action--main" href="${esc(start)}">Check my subjects</a>
        <p class="alt-meta">Compare your subjects and grades with ${count === 1 ? 'its course' : `all ${count}`}.</p></div>
      </div>
    </section>
    <section class="pg-part pg-part--first" aria-labelledby="listHead">
      <h2 class="alt-subheading" id="listHead">What each course asks for</h2>
      ${figures.length ? `<p class="alt-meta">${same ? `Every figure here is ${UI.STATUS_LABEL[/** @type {'verified' | 'partial'} */ (all.status)].toLowerCase()}` : 'Each course says how far its figures were checked'}${all.date ? `. Oldest check: ${UI.lastCheckedHtml(all.date, { prefix: '' })}` : ''}.</p>` : ''}${gone.length ? `<p class="alt-meta">Altiora has no set ${gone.join(' or ')} grades to show for these courses. Each course page says what was checked.</p>` : ''}
      <table class="pg-table" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Course</th>${cols.map(([, label]) => `<th role="columnheader" scope="col">${label}</th>`).join('')}<th role="columnheader" scope="col">Required subjects</th></tr></thead>
        <tbody role="rowgroup">${rows.map(line).join('\n        ')}</tbody>
      </table>
      <p class="alt-text">Open a course for every requirement, the date it was checked and the official source. ${CONFIRM}</p>${uni.websiteUrl ? `
      <p><a class="alt-action alt-action--quiet" href="${esc(uni.websiteUrl)}" target="_blank" rel="noopener noreferrer">Official university website <span aria-hidden="true">↗</span><span class="alt-sr"> (opens in a new tab)</span></a></p>` : ''}
    </section>
    <section class="pg-part" aria-labelledby="guideHead">
      <h2 class="alt-heading" id="guideHead">What would you be studying?</h2>
      <ul class="pg-links">${cats.map(k => `<li><a href="../fields/${esc(k)}.html">${esc(model.fieldProfiles[k].name)}</a></li>`).join('')}</ul>
    </section>`;
  return pageShell({
    ...env, look: 'new', generator: 'scripts/build-course-pages.mjs', source: 'data/courseRequirements.js and the current cycle file in data/requirements/', url, body, start,
    title: `${uni.name}: entry requirements by course, ${model.cycleLabel} · Altiora`,
    description: `Entry requirements for ${count === 1 ? '1 course' : `${count} courses`} at ${uni.name}, ${model.cycleLabel}: A-Level and IB offers side by side, each labelled verified, partly verified or not verified, with official sources.`,
    structuredData: [breadcrumbs([{ name: 'Altiora', url: `${SITE}/` }, { name: 'Courses', url: `${SITE}/courses/` }, { name: uni.name, url }])],
  });
}

/* ─── A field guide ─── */
const bold = (/** @type {string} */ s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const paras = (/** @type {string} */ txt) => String(txt).split('\n\n').map(p => `<p>${bold(p)}</p>`).join('');

/**
 * Every word of the profile, as it is written. Only the order of reading changes: the parts most people come for are
 * open, the rest unfold.
 * @param {string} key @param {any} fp @param {Record<string, any>} profiles @param {Model} model @param {string} description @param {Env} env
 */
export function fieldHtml(key, fp, profiles, model, description, env) {
  const url = `${SITE}/fields/${key}.html`, start = `../app.html?guide=${key}`, low = theField(fp.name), list = model.paged.filter(c => c.category === key), n = distinctCourseCount(model.courses.filter(c => c.category === key));
  const [lead, ...rest] = String(fp.whatItIs).split('\n\n');
  const countries = Object.keys(COUNTRY_NAMES).map(k => /** @type {const} */ ([k, list.filter(c => c.country === k)])).filter(([, l]) => l.length);
  const myths = fp.misconceptions.map((/** @type {any} */ m) => `<div class="pg-myth"><p class="pg-myth__think"><span>People think</span>${esc(m.myth)}</p><p><span>Actually</span>${esc(m.reality)}</p></div>`).join('');
  const others = (fp.oftenComparedWith ?? []).map((/** @type {any} */ c) => `<h3>${esc(fp.name)} or ${esc(profiles[c.fieldId].name)}?</h3><p>${esc(c.howToThinkAboutIt)}</p><p><a class="alt-link--tap" href="${esc(c.fieldId)}.html">Read about ${esc(profiles[c.fieldId].name)}</a></p>`).join('');
  const body = `
    <section class="pg-hero">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Field guides']])}
        <h1 class="alt-heading">${esc(fp.name)}</h1>
        <p class="alt-text alt-lead">${bold(lead)}</p>
        <div class="pg-do"><a class="alt-action alt-action--main" href="${esc(start)}">See ${esc(low)} courses</a>
        <p class="alt-meta">${n} courses, compared with your subjects and grades.</p></div>
      </div>
      ${picture(key)}
    </section>
    <section class="pg-part pg-part--first" aria-labelledby="whatHead">
      <h2 class="alt-heading" id="whatHead">What it actually is</h2>
      <div class="alt-read">${rest.map(p => `<p>${bold(p)}</p>`).join('')}</div>
    </section>
    <section class="pg-part" aria-labelledby="branchHead">
      <h2 class="alt-heading" id="branchHead">Where it branches</h2>
      <dl class="pg-branches">${fp.branches.map((/** @type {any} */ b) => `<div><dt>${esc(b.name)}</dt><dd>${esc(b.blurb)}</dd></div>`).join('')}</dl>
    </section>
    <section class="pg-part" aria-labelledby="dayHead"><div class="pg-day">
      <h2 class="alt-heading" id="dayHead">A day in the life</h2>
      <div class="alt-read">${paras(fp.dayInTheLife)}</div></div>
    </section>
    <section class="pg-part" aria-labelledby="youHead">
      <h2 class="alt-heading" id="youHead">Is it for you?</h2>
      <div class="alt-folds alt-read">${[
        ['Who thrives, and who doesn’t', paras(fp.whoThrives)], ['The degree and the school subject', paras(fp.degreeVsSchool)], ['What people get wrong', myths],
        ['Where it leads', `<ul>${fp.careers.paths.map((/** @type {string} */ p) => `<li>${esc(p)}</li>`).join('')}</ul>${paras(fp.careers.honestNote)}`], ...(others ? [['Often compared with', others]] : []),
      ].map(([h, b]) => fold(h, b)).join('')}</div>
    </section>${list.length ? `
    <section class="pg-part" aria-labelledby="whereHead">
      <h2 class="alt-heading" id="whereHead">Where you can study it</h2>
      <p class="alt-text">The ${esc(low)} courses Altiora has entry requirements for. There are others.</p>
      <div class="alt-folds">${countries.map(([k, l]) => fold(COUNTRY_NAMES[k], courseList(model, l, true), { note: l.length === 1 ? '1 course' : `${l.length} courses` })).join('')}</div>
    </section>` : ''}`;
  return pageShell({ ...env, look: 'new', generator: 'scripts/build-field-pages.mjs', source: 'data/fieldProfiles.js', url, body, start, title: `${fp.name} · Altiora`, description });
}

/* ─── A site-information page ─── */
/** @param {import('./info-pages.mjs').InfoPage} page @param {{iso: string, text: string}} updated @param {Env & {generator: string, source: string}} env */
export function infoHtml(page, updated, env) {
  const id = (/** @type {import('./info-pages.mjs').Section} */ s) => s.id ?? s.head.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const body = `
    <header class="pg-head">
      <h1 class="alt-heading">${esc(page.h1)}</h1>
      <p class="alt-text alt-lead">${esc(page.intro)}</p>
      <p class="alt-meta">Last updated <time datetime="${updated.iso}">${updated.text}</time></p>
    </header>
    <div class="pg-info">
      <nav class="pg-toc" aria-label="On this page"><details class="alt-more"><summary>On this page</summary><ol>${page.sections.map(s => `<li><a href="#${esc(id(s))}">${esc(s.head)}</a></li>`).join('')}</ol></details></nav>
      <div class="pg-info__body">${page.sections.map(s => `
        <section id="${esc(id(s))}" class="alt-read"><h2 class="alt-subheading">${esc(s.head)}</h2>${s.lead ? `${s.lead}${fold(s.more ?? 'Read the detail', s.body)}` : s.body}</section>`).join('')}
      </div>
    </div>`;
  return pageShell({ ...env, look: 'new', base: '', url: `${SITE}/${page.file}`, title: page.title, description: page.description, body });
}
