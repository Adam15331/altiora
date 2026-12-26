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
 * A subject is always named with the qualification it is for (subject-lines.mjs). */
import { createRequire } from 'node:module';
import { SITE, esc, pageShell } from './site-pages.mjs';
import { distinctCourseCount } from './coverage-copy.mjs';
import { subjectLine } from './subject-lines.mjs';
import { ENOUGH, GUIDES, subjectsFor, tally } from './field-subjects.mjs';
import { COUNTRY_NAMES, breadcrumbs, displayName, officialUrl, scoreOf, shown } from './course-pages.mjs';
import { courseDescription, courseTitle, fieldMeta, universityMeta } from './page-meta.mjs';

const require = createRequire(import.meta.url);
/** @type {typeof import('../../requirements-view.js')} */
const view = require('../../requirements-view.js');
/** @type {typeof import('../../trust-ui.js')} */
const UI = require('../../trust-ui.js');
/** @type {typeof import('../../requirement-records.js')} */
const Records = require('../../requirement-records.js');

/** @typedef {import('./course-pages.mjs').Model} Model */
/** @typedef {import('../../requirement-records.js').RequirementRecord} RequirementRecord */
/** @typedef {{pieces: ReturnType<typeof import('./site-pages.mjs').appPieces>}} Env */
/** @typedef {NonNullable<ReturnType<Model['universities']['get']>>} University */

const theCountry = (/** @type {string} */ code) => ({ UK: 'the UK', US: 'the US' })[code] ?? COUNTRY_NAMES[code] ?? code;
const theField = (/** @type {string} */ name) => name.toLowerCase();
/** @param {Array<[string, string]>} links */
const crumbs = links => `<nav class="pg-crumbs" aria-label="Breadcrumb">${links.map(([href, text]) => `<a href="${esc(href)}">${esc(text)}</a>`).join('<span aria-hidden="true">/</span>')}</nav>`;
/** The field's own picture. It is scenery: the words beside it say everything. @param {string} category */
const picture = category => `<img class="alt-art pg-art" src="../images/fields/${({ sciences: 'natural-sciences' })[category] ?? category}.webp" width="720" height="450" alt="" decoding="async">`;
/* A university page has a campus on it, not its own campus: none of these is a likeness of a real one, and which one a page
 * carries depends only on the country and its place in that country's list (scripts/build-field-art.mjs). */
const CAMPUS = /** @type {Record<string, string[]>} */ ({ UK: ['quad', 'clocktower', 'riverside', 'library'], US: ['library', 'lakeside', 'clocktower', 'quad'], CA: ['lakeside', 'clocktower', 'library'], HK: ['harbour', 'gardens'], SG: ['gardens', 'harbour'], IE: ['quad', 'riverside'], ES: ['arcade'] });
const campusOf = (/** @type {Model} */ model, /** @type {University} */ uni) => { const pool = CAMPUS[uni.country] ?? CAMPUS.UK; return pool[model.pagedUniversities.filter(u => u.country === uni.country).findIndex(u => u.slug === uni.slug) % pool.length] ?? pool[0]; };
const campus = (/** @type {string} */ name) => `<img class="alt-art pg-art pg-art--campus" src="../images/campus/${name}.webp" width="720" height="450" alt="" decoding="async">`;
const fold = (/** @type {string} */ title, /** @type {string} */ body, { heading = 'h3', note = '' } = {}) => `<details class="alt-more"><summary><${heading}>${esc(title)}</${heading}>${note ? `<span class="pg-note">${note}</span>` : ''}</summary><div class="alt-more__body">${body}</div></details>`;
/** @param {string} status */
const statusWord = status => `<span class="alt-status alt-status--${status === 'verified' ? 'ok' : status === 'partial' ? 'caution' : 'none'}">${esc(UI.STATUS_LABEL[/** @type {keyof typeof UI.STATUS_LABEL} */ (status)])}</span>`;

/** The tests a checked record says are required. Its codes name them; its words say whether they are required. @param {RequirementRecord | null} r */
export function requiredTests(r) {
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

/** The course's own line about subjects, where it isn't one qualification's. @param {RequirementRecord | null} pre @param {boolean} covered  a qualification above already names its subjects @returns {string | null} */
function subjectsInGeneral(pre, covered) {
  if (covered || !pre || shown(pre) === 'unverified') return null;
  if (pre.entry?.none) return 'None listed';
  const first = String(pre.entry?.items?.[0] ?? '');
  if (/^No /.test(first)) return first.length <= 130 ? first : 'None named, with conditions. Read them below.';
  return /^Required/.test(first) ? first.replace(/^Required: ?/, '').replace(/^\w/, c => c.toUpperCase()) : null;
}

/**
 * What the course asks for, in the fewest facts. Each qualification has its own grade and its own subjects, from its own
 * record, so what an A-level student needs is never read as what an IB student needs.
 * @param {Model} model @param {any} course
 */
export function headline(model, course) {
  const at = (/** @type {string} */ id) => model.recordOf(course, id), sat = at('satAct'), pre = at('subjectPrerequisites'), tests = at('admissionsTests');
  const quals = /** @type {const} */ ([['aLevel', 'A-level'], ['ib', 'IB']]).map(([id, label]) => {
    const r = at(id), o = offer(r);
    return { id, label: o?.kind ? `${label}, ${o.kind}` : label, name: label, value: o?.value ?? null, words: o?.words ?? null, subjects: subjectLine(r, { ib: id === 'ib' }), record: r, waiting: !r || shown(r) === 'unverified' };
  });
  const known = quals.filter(q => q.value || q.words || q.subjects), named = quals.some(q => q.subjects);
  // One qualification is known and the other is not: say so, or the known one reads as the rule for everyone.
  const waiting = known.length && course.country !== 'US' ? quals.filter(q => q.waiting).map(q => q.name) : [];
  // A checked qualification with no subject of its own, beside one that has: its subjects are in the full rules.
  const list = known.map(q => ({ ...q, subjects: q.subjects || (named ? 'Read the subject rules below' : '') }));
  /** @type {Array<{label: string, value: string, record: RequirementRecord | null}>} */ const rest = [];
  if (!known.some(q => q.value || q.words) && sat && shown(sat) !== 'unverified') { const v = String(sat.entry?.items?.[0] ?? '').split(/ — |;|:/)[0]; if (v && v.length < 60) rest.push({ label: 'SAT / ACT', value: v, record: sat }); }
  const general = subjectsInGeneral(pre, named);
  // No record of either qualification has been checked, so the level a student needs in it isn't known.
  if (general) rest.push({ label: /^No /.test(general) ? 'Subjects' : 'Required subjects', value: `${general}${!known.length && quals.every(q => q.waiting) && /^Required/.test(String(pre?.entry?.items?.[0])) ? '. Altiora hasn’t checked the exact A-level or IB subject yet.' : ''}`, record: pre });
  const need = requiredTests(tests);
  if (need.length) rest.push({ label: 'Admissions test', value: need.join(', '), record: tests });
  return { quals: list, rest, waiting, records: [...list, ...rest].map(f => f.record) };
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
const LABELS = /** @type {Record<string, string>} */ ({ aLevel: 'A-levels', ib: 'IB', subjectPrerequisites: 'Subjects, all qualifications', admissionsTests: 'Admissions tests', otherRequirements: 'Interviews and other requirements', englishLanguage: 'English language', otherQualifications: 'AP, Hong Kong DSE and other qualifications', satAct: 'SAT and ACT' });

/** A figure in a heading: an indicative level says that it is one. @param {ReturnType<typeof offer>} o */
const figureIn = o => (!o?.value ? '' : /^indicative/.test(o.kind) ? `${o.value}, indicative` : o.value);

/** A source whose record only says “Official source” is named by its site, so a link says where it goes. @param {RequirementRecord} r @returns {RequirementRecord} */
export const namedSources = r => ({ ...r, sources: r.sources.map(s => (s.label === 'Official source' ? { ...s, label: `Official page on ${new URL(s.url).hostname.replace(/^www\./, '')}` } : s)) });

/** @param {Model} model @param {any} course */
function requirementsHtml(model, course) {
  const url = officialUrl(course), recs = model.records(course);
  const rows = (course.country === 'US' ? ORDER_US : ORDER).map(id => ({ cat: /** @type {any} */ (model.config.categories.find(c => c.id === id)), r: /** @type {RequirementRecord} */ (recs.find(r => r.category === id)) })).filter(x => x.r && x.cat);
  if (rows.length !== model.config.categories.length) throw new Error(`${course.id}: a requirement category has no place on the page.`);
  const checked = rows.filter(x => shown(x.r) !== 'unverified'), not = rows.filter(x => shown(x.r) === 'unverified');
  const full = (/** @type {typeof rows[number]} */ x) => `<dl class="reqs__list">${view.rowHtml(x.cat, namedSources(x.r), url).replaceAll('</a> · <a', '</a> <a')}</dl>`;
  const short = (/** @type {RequirementRecord} */ r) => (shown(r) === 'notApplicable' ? '' : r.entry?.none ? 'None listed' : figureIn(offer(r)));
  return `<div class="alt-folds alt-inner">${checked.map(x => { const v = short(x.r); return fold(LABELS[x.cat.id], full(x), { note: `${v ? `${esc(v)} · ` : ''}${statusWord(shown(x.r))}` }); }).join('')}${not.length ? fold('Not verified yet', `<p class="alt-text">${UI.insufficientDataHtml()}. Altiora hasn’t checked these against an official page: ${esc(not.map(x => LABELS[x.cat.id]).join(', '))}. ${url ? `Check the <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">official course page<span class="alt-sr"> (opens in a new tab)</span></a>.` : 'Ask the university.'}</p>${not.filter(x => x.r.conditions || x.r.recorded).map(full).join('')}`, { note: `${not.length} of ${rows.length}` }) : ''}</div>`;
}

/** @param {Model} model @param {any[]} list */
const courseList = (model, list, withUniversity = false) => `<ul class="pg-links">${list.map(c => `<li><a href="../courses/${esc(c.id)}.html">${withUniversity ? `${esc(c.university)}<small>${esc(displayName(model, c))}</small>` : esc(displayName(model, c))}</a></li>`).join('')}</ul>`;
const CONFIRM = 'Requirements change every year. Always confirm them on the university’s official page before you apply.';

/** @param {Model} model @param {any} course @param {Env} env */
export function courseHtml(model, course, env) {
  const uni = /** @type {University} */ (model.universities.get(course.university)), field = model.fieldProfiles[course.category].name, name = displayName(model, course);
  const url = `${SITE}/courses/${course.id}.html`, official = officialUrl(course), facts = headline(model, course), s = standing(facts.records), latest = Records.lastCheckedOf(model.records(course));
  const siblings = uni.courses.filter(c => c !== course && model.pageOf(c) === c);
  const sameField = model.paged.filter(c => c !== course && c.category === course.category && c.country === course.country && c.university !== course.university);
  const start = `../app.html?course=${course.id}`, some = sameField.slice(0, 6), more = sameField.slice(6);
  const body = `
    <section class="pg-hero">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Courses'], [`../universities/${uni.slug}.html`, course.university]])}
        <h1 class="alt-heading">${esc(name)} <span class="pg-at">at ${esc(course.university)}</span></h1>
        <p class="alt-meta">${esc(COUNTRY_NAMES[course.country] ?? course.country)} · ${esc(model.cycleLabel)}</p>
        ${facts.records.length ? `<dl class="pg-facts" aria-label="Headline entry requirements">${facts.quals.map(q => `<div class="pg-facts__big"><dt>${esc(q.label)}</dt>${q.value ? `<dd>${esc(q.value)}</dd>` : ''}${q.words ? `<dd class="pg-facts__words">${esc(q.words)}</dd>` : ''}${q.subjects ? `<dd class="pg-facts__subjects">${esc(q.subjects)}</dd>` : ''}</div>`).join('')}${facts.rest.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>
        <p class="alt-meta">${statusWord(s.status)}${s.date ? ` · checked ${UI.lastCheckedHtml(s.date, { prefix: '' })}` : ''}${facts.waiting.length ? `. ${esc(facts.waiting.join(' and '))} not checked yet.` : ''}</p>` : `<p class="alt-text">Altiora holds no set grades for this course. <a class="alt-link" href="#requirements">What it asks for</a> is below.</p>${latest ? `
        <p class="alt-meta">${UI.lastCheckedHtml(latest)}</p>` : ''}`}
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
    ...env, generator: 'scripts/build-course-pages.mjs', source: 'data/courseRequirements.js and the current cycle file in data/requirements/', url, body, action: false,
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
  const cols = /** @type {const} */ ([['aLevel', 'A-level'], ['ib', 'IB']]).filter(([id]) => rows.some(x => x.page && (scoreOf(model.recordOf(x.c, id)) || subjectLine(model.recordOf(x.c, id), { ib: id === 'ib' })))), gone = ['A-level', 'IB'].filter(l => !cols.some(c => c[1] === l));
  const line = (/** @type {typeof rows[number]} */ { c, page }) => {
    const name = esc(displayName(model, c)), field = esc(model.fieldProfiles[c.category].name), at = (/** @type {string} */ id) => model.recordOf(c, id);
    if (!page) return `<tr role="row"><th role="rowheader" scope="row">${name}<small>${field}</small></th><td role="cell" colspan="${cols.length || 1}" class="pg-table__wide"><span class="pg-none">Not verified yet. Check with the university.</span></td></tr>`;
    const facts = headline(model, c), general = facts.rest.find(f => /ubjects$/.test(f.label)), sat = facts.rest.find(f => f.label === 'SAT / ACT'), own = [at('aLevel'), at('ib')].filter(r => scoreOf(r));
    const notes = [sat ? sat.value : '', general ? (general.label === 'Subjects' ? general.value : `Required subjects: ${general.value.replace(/^None/, 'none')}`) : '', same || !own.length ? '' : statusWord(standing(own).status)];
    const cell = (/** @type {'aLevel' | 'ib'} */ id) => { const r = at(id), subjects = subjectLine(r, { ib: id === 'ib' }); return `${subjects && !scoreOf(r) ? '' : figure(r)}${subjects ? `<small>${esc(subjects)}</small>` : ''}`; };
    return `<tr role="row"><th role="rowheader" scope="row"><a href="../courses/${esc(page.id)}.html">${name}</a>${notes.slice(0, 2).filter(Boolean).map(n => `<small>${esc(n)}</small>`).join('')}${notes[2] ? `<small>${notes[2]}</small>` : ''}</th>${cols.map(([id, label]) => `<td role="cell" data-label="${label}">${cell(id)}</td>`).join('')}</tr>`;
  };
  const cats = [...new Set(uni.courses.map(c => c.category))];
  const body = `
    <section class="pg-hero">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Universities']])}
        <h1 class="alt-heading">${esc(uni.name)}</h1>
        <p class="alt-meta">${esc(country)} · ${esc(model.cycleLabel)} · ${count === 1 ? '1 course' : `${count} courses`} on Altiora</p>
        <div class="pg-do"><a class="alt-action alt-action--main" href="${esc(start)}">Check my subjects</a>
        <p class="alt-meta">Compare your subjects and grades with ${count === 1 ? 'its course' : `all ${count}`}.</p></div>
      </div>
      ${campus(campusOf(model, uni))}
    </section>
    <section class="pg-part pg-part--first" aria-labelledby="listHead">
      <h2 class="alt-subheading" id="listHead">What each course asks for</h2>
      ${figures.length ? `<p class="alt-meta">${same ? `Every figure here is ${UI.STATUS_LABEL[/** @type {'verified' | 'partial'} */ (all.status)].toLowerCase()}` : 'Each course says how far its figures were checked'}${all.date ? `. Oldest check: ${UI.lastCheckedHtml(all.date, { prefix: '' })}` : ''}.</p>` : ''}${gone.length ? `<p class="alt-meta">Altiora has no set ${gone.join(' or ')} grades to show for these courses. Each course page says what was checked.</p>` : ''}
      <table class="pg-table" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Course</th>${cols.map(([, label]) => `<th role="columnheader" scope="col">${label}</th>`).join('')}${cols.length ? '' : '<th role="columnheader" scope="col"><span class="alt-sr">Checked</span></th>'}</tr></thead>
        <tbody role="rowgroup">${rows.map(line).join('\n        ')}</tbody>
      </table>
      <p class="alt-text">Open a course for every requirement, the date it was checked and the official source. ${CONFIRM}</p>${uni.websiteUrl ? `
      <p><a class="alt-action alt-action--quiet" href="${esc(uni.websiteUrl)}" target="_blank" rel="noopener noreferrer">Official university website <span aria-hidden="true">↗</span><span class="alt-sr"> (opens in a new tab)</span></a></p>` : ''}
      <p class="alt-meta">The drawing at the top is an imagined campus, not this one.</p>
    </section>
    <section class="pg-part" aria-labelledby="guideHead">
      <h2 class="alt-heading" id="guideHead">What would you be studying?</h2>
      <ul class="pg-links">${cats.map(k => `<li><a href="../fields/${esc(k)}.html">${esc(model.fieldProfiles[k].name)}</a></li>`).join('')}</ul>
    </section>`;
  return pageShell({
    ...env, generator: 'scripts/build-course-pages.mjs', source: 'data/courseRequirements.js and the current cycle file in data/requirements/', url, body, action: false,
    ...universityMeta(model, uni, count, cols.map(c => c[1])),
    structuredData: [breadcrumbs([{ name: 'Altiora', url: `${SITE}/` }, { name: 'Courses', url: `${SITE}/courses/` }, { name: uni.name, url }])],
  });
}

/* ─── A field guide ─── */
const bold = (/** @type {string} */ s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const paras = (/** @type {string} */ txt) => String(txt).split('\n\n').map(p => `<p>${bold(p)}</p>`).join('');

/* ─── "Which subjects do you need?", on the guides that answer it (field-subjects.mjs) ─── */
/** @typedef {import('./field-subjects.mjs').Row} Row */
const QUALS = /** @type {const} */ ([['aLevel', 'A-level'], ['ib', 'IB']]);
const OF = /** @type {Record<string, string>} */ ({ Canada: 'Canadian', Ireland: 'Irish', Spain: 'Spanish' });
/** "UK", "Canadian": the country, before "courses". @param {string} k */
const nation = k => OF[COUNTRY_NAMES[k]] ?? COUNTRY_NAMES[k];
const list = (/** @type {string[]} */ l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const courses = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what} course${n === 1 ? '' : 's'}`;

/** The answer in a sentence or two, for one country's courses. @param {Row[]} rows @param {string} what  "UK law" @param {string} qual  "A-level" */
export function subjectAnswer(rows, what, qual) {
  const t = tally(rows), of = t.checked === rows.length ? `the ${courses(rows.length, what)} on Altiora` : `the ${courses(t.checked, what)} Altiora has checked`;
  if (!t.checked) return `Altiora hasn’t checked the ${qual} requirements of its ${courses(rows.length, what)} yet.`;
  const most = t.subjects.filter(s => s.required * 2 > t.checked), next = t.subjects.filter(s => !most.includes(s) && (s.required + s.choice) * 2 > t.checked).slice(0, 1);
  if (most.length) return `${most.map(s => `${s.name} is required by ${s.required === t.checked ? `all ${of.replace(/^the /, '')}` : `${s.required} of ${of}`}`).map((x, i) => (i ? x.replace(/ of the .*$/, '').replace(/ all \d+ .*$/, ' all of them') : x)).join('; ')}.${next.map(s => ` ${s.name} is ${s.required ? `required by ${s.required} and one of the choices at ${s.choice} more` : `one of the choices at ${s.choice}`}.`).join('')}`;
  if (t.none * 2 > t.checked) return `${t.none} of ${of} name no required ${qual} subject.${t.none < t.checked ? (t.none + t.silent + t.unconfirmed < t.checked ? (t.silent + t.unconfirmed ? ' The others set a rule, or don’t say.' : ` The other ${t.checked - t.none} set a rule.`) : ' The others don’t say.') : ''}`;
  return t.silent * 2 > t.checked ? `Altiora has no ${qual} subject rule recorded for ${t.silent === t.checked ? of : `${t.silent} of ${of}`}. That doesn’t mean there is none.` : `No one ${qual} subject is required by most of ${of}.`;
}

/** The same answer in a few words, beside a country's name, so it needs no opening. @param {Row[]} rows */
function inShort(rows) {
  const t = tally(rows), top = t.subjects[0], of = t.checked === rows.length ? '' : `, ${rows.length - t.checked} not checked`;
  if (!t.checked) return `${rows.length}, not checked yet`;
  if (top && top.required * 2 > t.checked) return `${top.name} required by ${top.required} of ${rows.length}${of}`;
  return t.none * 2 > t.checked ? `No required subject at ${t.none} of ${rows.length}${of}` : `${rows.length}${of}`;
}

/** What one course asks for, in the record's words. @param {Row} r */
const asks = r => `${{ named: r.line, own: r.line, none: r.line || 'No required subject', silent: r.line || 'No subject rule recorded. Check its page.', unconfirmed: 'The university doesn’t say how its subject rule applies to this qualification.', unchecked: 'Not checked yet' }[r.state]}`
  + (r.preferred.length && !/^(?:Preferred|Recommended|Advisory)/.test(r.line) ? `<small>Preferred, not required: ${esc(list(r.preferred))}</small>` : '') + (r.besides ? `<small>${esc(r.besides)}</small>` : '');

/** @param {Model} model @param {Row[]} rows */
const courseRows = (model, rows) => `<table class="pg-table" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Course</th><th role="columnheader" scope="col">Subjects</th><th role="columnheader" scope="col">Source</th></tr></thead>
        <tbody role="rowgroup">${rows.map(r => { const page = model.pageOf(r.course), host = r.source && r.state !== 'unchecked' ? new URL(r.source).hostname.replace(/^www\./, '') : ''; return `<tr role="row"><th role="rowheader" scope="row">${page ? `<a href="../courses/${esc(page.id)}.html">${esc(r.course.university)}</a>` : esc(r.course.university)}<small>${esc(r.name)}</small></th><td class="pg-table__wide" role="cell" data-label="Subjects">${asks(r).replace(/^[^<]*/, esc)}</td><td class="pg-table__wide" role="cell" data-label="Source">${host ? `<a class="alt-link" href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${esc(host)}<span class="alt-sr">: ${esc(r.course.university)}, ${esc(r.name)} (opens in a new tab)</span></a><small>${statusWord(r.status)}</small>` : '<span class="pg-none">None yet</span>'}</td></tr>`; }).join('\n        ')}</tbody>
      </table>`;

/** Named by two courses or more: a subject only one course names is in the list, not the table. @param {{required: number, choice: number, preferred: number, conditional: number}} s */
const often = s => s.required + s.choice + s.preferred + s.conditional > 1;
/** @param {ReturnType<typeof tally>} t @param {boolean} ib */
function countTable(t, ib) {
  const subjects = t.subjects.filter(often), preferred = subjects.some(s => s.preferred);  // A column with nothing in it is left out.
  return `<table class="pg-table pg-table--count" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Subject</th><th role="columnheader" scope="col">Required</th><th role="columnheader" scope="col">One of a choice</th>${preferred ? '<th role="columnheader" scope="col">Preferred only</th>' : ''}</tr></thead>
        <tbody role="rowgroup">${subjects.map(s => `<tr role="row"><th role="rowheader" scope="row">${esc(s.name)}</th><td role="cell" data-label="Required">${s.required}${ib && s.required ? `<small>${s.higher === s.required ? 'at Higher Level' : `${s.higher} at Higher Level`}</small>` : ''}${s.conditional ? `<small>and ${s.conditional} in some cases</small>` : ''}</td><td role="cell" data-label="One of a choice">${s.choice}</td>${preferred ? `<td role="cell" data-label="Preferred only">${s.preferred}</td>` : ''}</tr>`).join('')}</tbody>
      </table>`;
}

/** @param {Model} model @param {string} key @param {string} start */
function subjectsHtml(model, key, start) {
  const { noun } = GUIDES[key], order = Object.keys(COUNTRY_NAMES);
  const groups = (/** @type {Row[]} */ rows) => order.map(k => /** @type {const} */ ([k, rows.filter(r => r.course.country === k)])).filter(([, l]) => l.length);
  const parts = QUALS.map(([id, label]) => {
    const { main, related } = subjectsFor(model, key, id), by = groups(main), uk = main.filter(r => r.course.country === 'UK'), few = uk.length < ENOUGH, t = tally(uk), extra = uk.filter(r => r.besides).length, table = t.subjects.some(s => (s.required + s.choice) * 2 > t.checked), rare = table && !t.subjects.every(often);
    const lead = few ? `Altiora has only ${courses(uk.length, `UK ${noun}`)}, too few to show a pattern. This is what each of its ${main.length} asks for.` : subjectAnswer(uk, `UK ${noun}`, label);
    const inside = (/** @type {string} */ k, /** @type {Row[]} */ rows) => `${k !== 'UK' && rows.length >= ENOUGH ? `<p class="alt-text">${esc(subjectAnswer(rows, `${nation(k)} ${noun}`, label))}</p>` : ''}${courseRows(model, rows)}`;
    const more = related.length ? fold('Related courses', courseRows(model, related), { heading: 'h4', note: `${related.length}, not counted above` }) : '';
    return `
      <h3 class="alt-subheading">${label === 'IB' ? 'IB subjects' : 'A-levels'}</h3>
      ${few && id === 'ib' ? '' : `<p class="alt-text alt-lead">${esc(lead)}</p>`}${!few && (t.standard + extra || rare) ? `
      <p class="alt-meta">${[t.standard ? `${t.standard} also set${t.standard === 1 ? 's' : ''} a Standard Level rule` : '', extra ? `${extra} ${extra === 1 ? 'has' : 'have'} an exception or a different rule for some applicants` : ''].filter(Boolean).map((x, i, l) => (i ? ', and ' : '') + x + (i === l.length - 1 ? '. ' : '')).join('')}${rare ? 'Subjects only one course names are in the list, not the table.' : 'See the list.'}</p>` : ''}
      ${few ? courseRows(model, by.flatMap(([, l]) => l)) : `${table ? countTable(t, id === 'ib') : ''}
      <div class="alt-folds">${by.map(([k, l]) => fold(`${nation(k)} courses`, inside(k, l), { heading: 'h4', note: k === 'UK' ? String(l.length) : inShort(l) })).join('')}${few ? '' : more}</div>`}${few && more ? `
      <div class="alt-folds">${more}</div>` : ''}`;
  });
  const every = QUALS.flatMap(([id]) => { const x = subjectsFor(model, key, id); return [...x.main, ...x.related]; }), dates = every.map(r => r.date).filter(Boolean).sort(), n = subjectsFor(model, key, 'aLevel').main.length;
  return `
    <section class="pg-part pg-part--first" id="subjects" aria-labelledby="subjectsHead">
      <h2 class="alt-heading" id="subjectsHead">Which subjects do you need?</h2>
      <p class="alt-meta">From the ${courses(n, noun)} on Altiora, ${esc(model.cycleLabel)}. Other universities may ask for something else.</p>${parts.join('')}
      <p><a class="alt-action alt-action--quiet" href="${esc(start)}">See which ${esc(noun)} courses your subjects fit</a></p>
      <p class="alt-meta">Checked ${UI.lastCheckedHtml(dates[0] ?? null, { prefix: '' })} to ${UI.lastCheckedHtml(dates.at(-1) ?? null, { prefix: '' })}. Grades, GCSEs and admissions tests are on each course’s page.</p>
    </section>`;
}

/** Title and description of a guide that answers the subject question. @param {Model} model @param {string} key */
function subjectMeta(model, key) {
  const { noun } = GUIDES[key], rows = subjectsFor(model, key, 'aLevel').main, uk = rows.filter(r => r.course.country === 'UK');
  return { title: `What A-level and IB subjects do you need for ${noun}? · Altiora`,
    description: `${uk.length < ENOUGH ? `The subjects ${courses(rows.length, noun)} ask for, course by course.` : subjectAnswer(uk, `UK ${noun}`, 'A-level')} A-level and IB subjects for ${model.cycleLabel}, each with its official source.` };
}

/**
 * A short way in (the profile's `intro`), then every word of the profile as it is written. Only the order of reading
 * changes: the parts most people come for are open, the rest unfold.
 * @param {string} key @param {any} fp @param {Record<string, any>} profiles @param {Model} model @param {string} description @param {Env} env
 */
export function fieldHtml(key, fp, profiles, model, description, env) {
  const url = `${SITE}/fields/${key}.html`, start = `../app.html?guide=${key}`, low = theField(fp.name), list = model.paged.filter(c => c.category === key), n = distinctCourseCount(model.courses.filter(c => c.category === key));
  const [first, ...rest] = String(fp.whatItIs).split('\n\n');
  const countries = Object.keys(COUNTRY_NAMES).map(k => /** @type {const} */ ([k, list.filter(c => c.country === k)])).filter(([, l]) => l.length);
  const myths = fp.misconceptions.map((/** @type {any} */ m) => `<div class="pg-myth"><p class="pg-myth__think"><span>People think</span>${esc(m.myth)}</p><p><span>Actually</span>${esc(m.reality)}</p></div>`).join('');
  const others = (fp.oftenComparedWith ?? []).map((/** @type {any} */ c) => `<h3>${esc(fp.name)} or ${esc(profiles[c.fieldId].name)}?</h3><p>${esc(c.howToThinkAboutIt)}</p><p><a class="alt-link--tap" href="${esc(c.fieldId)}.html">Read about ${esc(profiles[c.fieldId].name)}</a></p>`).join('');
  const body = `
    <section class="pg-hero">
      <div class="pg-hero__text">
        ${crumbs([['./', 'Field guides']])}
        <h1 class="alt-heading">${esc(fp.name)}</h1>
        <p class="alt-text alt-lead">${esc(fp.intro)}</p>
        <div class="pg-do"><a class="alt-action alt-action--main" href="${esc(start)}">${GUIDES[key] ? 'Check my subjects' : `See ${esc(low)} courses`}</a>
        <p class="alt-meta">${n} courses, compared with your subjects and grades.</p></div>
      </div>
      ${picture(key)}
    </section>
${GUIDES[key] ? subjectsHtml(model, key, start) : ''}
    <section class="pg-part${GUIDES[key] ? '' : ' pg-part--first'}" aria-labelledby="whatHead">
      <h2 class="alt-heading" id="whatHead">What it actually is</h2>
      <div class="alt-read"><p>${bold(first)}</p></div>
      ${rest.length ? `<div class="alt-folds">${fold('Read more about it', `<div class="alt-read">${rest.map(p => `<p>${bold(p)}</p>`).join('')}</div>`)}</div>` : ''}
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
  return pageShell({ ...env, generator: 'scripts/build-field-pages.mjs', source: 'data/fieldProfiles.js', url, body, action: false, ...fieldMeta(fp, description), ...(GUIDES[key] ? subjectMeta(model, key) : {}), structuredData: [breadcrumbs([{ name: 'Altiora', url: `${SITE}/` }, { name: 'Field guides', url: `${SITE}/fields/` }, { name: fp.name, url }])] });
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
  return pageShell({ ...env, base: '', url: `${SITE}/${page.file}`, title: page.title, description: page.description, body });
}

/* ─── The three lists: every course, every university, every field ─── */
const COURSES = { generator: 'scripts/build-course-pages.mjs', source: 'data/courseRequirements.js and the current cycle file in data/requirements/' };
/** @param {Model} model */
function byCountry(model) {
  const order = Object.keys(COUNTRY_NAMES);
  return [...new Set(model.pagedUniversities.map(u => u.country))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(code => ({ code, name: COUNTRY_NAMES[code] ?? code, unis: model.pagedUniversities.filter(u => u.country === code).sort((a, b) => a.name.localeCompare(b.name, 'en')) }));
}
const jump = (/** @type {ReturnType<typeof byCountry>} */ list) => `<nav class="pg-jump" aria-label="Countries">${list.map(c => `<a href="#${c.code.toLowerCase()}">${esc(c.name)}</a>`).join('')}</nav>`;
/** @param {{title: string, lead: string, meta: string, art: string, extra?: string}} h */
const listHero = h => `
    <section class="pg-hero">
      <div class="pg-hero__text">
        <h1 class="alt-heading">${esc(h.title)}</h1>
        <p class="alt-text alt-lead">${h.lead}</p>
        <div class="pg-do"><a class="alt-action alt-action--main" href="../app.html">Check my subjects</a>
        <p class="alt-meta">${h.meta}</p></div>
      </div>
      ${h.art}
    </section>`;
const crumbData = (/** @type {string} */ name, /** @type {string} */ url) => [breadcrumbs([{ name: 'Altiora', url: `${SITE}/` }, { name, url }])];

/** courses/index.html @param {Model} model @param {Env} env */
export function coursesHtml(model, env) {
  const url = `${SITE}/courses/`, list = byCountry(model);
  const body = `${listHero({ title: 'Entry requirements by course', lead: `${model.paged.length} course pages at ${model.pagedUniversities.length} universities, for ${esc(model.cycleLabel)}.`, meta: 'Compare your subjects and grades with every course at once. Free, no account.', art: campus('riverside') })}
    ${jump(list)}${list.map(c => `
    <section class="pg-part" id="${c.code.toLowerCase()}" aria-labelledby="${c.code.toLowerCase()}Head">
      <h2 class="alt-heading" id="${c.code.toLowerCase()}Head">${esc(c.name)}</h2>
      <div class="alt-folds">${c.unis.map(u => { const own = u.courses.filter(x => model.pageOf(x) === x); return fold(u.name, `${courseList(model, own)}${own.length > 1 ? `<p><a class="alt-action alt-action--quiet" href="../universities/${esc(u.slug)}.html">Compare them side by side<span class="alt-sr">: ${esc(u.name)}</span></a></p>` : ''}`, { note: own.length === 1 ? '1 course' : `${own.length} courses` }); }).join('')}</div>
    </section>`).join('')}`;
  return pageShell({ ...env, ...COURSES, url, body, action: false,
    title: `University entry requirements by course, ${model.cycleLabel} · Altiora`,
    description: `Entry requirements on ${model.paged.length} course pages at ${model.pagedUniversities.length} universities, ${model.cycleLabel}. Every requirement is labelled verified, partly verified or not verified, with a link to the official source.`,
    structuredData: crumbData('Courses', url) });
}

/** universities/index.html @param {Model} model @param {Env} env */
export function universitiesHtml(model, env) {
  const url = `${SITE}/universities/`, list = byCountry(model);
  const body = `${listHero({ title: 'Entry requirements by university', lead: `${model.pagedUniversities.length} universities. Open one to see its courses side by side.`, meta: 'Compare your subjects and grades with every course at once. Free, no account.', art: campus('library') })}
    ${jump(list)}${list.map(c => `
    <section class="pg-part" id="${c.code.toLowerCase()}" aria-labelledby="${c.code.toLowerCase()}Head">
      <h2 class="alt-heading" id="${c.code.toLowerCase()}Head">${esc(c.name)}</h2>
      <ul class="pg-links">${c.unis.map(u => { const n = distinctCourseCount(u.courses); return `<li><a href="${esc(u.slug)}.html">${esc(u.name)}<small>${n === 1 ? '1 course' : `${n} courses`}</small></a></li>`; }).join('')}</ul>
    </section>`).join('')}`;
  return pageShell({ ...env, ...COURSES, url, body, action: false,
    title: `Entry requirements by university, ${model.cycleLabel} · Altiora`,
    description: `Entry requirements at ${model.pagedUniversities.length} universities, ${model.cycleLabel}, grouped by country. Every requirement is labelled verified, partly verified or not verified, with a link to the official source.`,
    structuredData: crumbData('Universities', url) });
}

/** fields/index.html @param {Record<string, any>} profiles @param {Env} env */
export function fieldsHtml(profiles, env) {
  const url = `${SITE}/fields/`, keys = Object.keys(profiles);
  const body = `
    <header class="pg-head">
      <h1 class="alt-heading">Field guides</h1>
      <p class="alt-text alt-lead">What is it really like to study? Pick a subject area and find out: a day in the life, who thrives, and where it leads.</p>
    </header>
    <ul class="pg-cards">${keys.map(k => `<li><a href="${esc(k)}.html">${picture(k).replace(' pg-art"', '" loading="lazy"')}<span>${esc(profiles[k].name)}</span></a></li>`).join('')}</ul>`;
  return pageShell({ ...env, generator: 'scripts/build-field-pages.mjs', source: 'data/fieldProfiles.js', url, body,
    title: 'Field guides · Altiora',
    description: `Guides to ${keys.length} fields of study: what each one actually is, a day in the life, the degree versus the school subject, who thrives and where it leads.`,
    structuredData: crumbData('Field guides', url) });
}

/** 404.html is served at whatever address was missing, at any depth, so every link and asset is root-absolute. @param {Env} env */
export function notFoundHtml(env) {
  const body = `
    <header class="pg-head">
      <h1 class="alt-heading">This page doesn’t exist</h1>
      <p class="alt-text alt-lead">The link may be mistyped, or the page may have moved.</p>
      <div class="pg-do"><a class="alt-action alt-action--main" href="/">Go to the homepage</a></div>
    </header>
    <section class="pg-part pg-part--first" aria-labelledby="elseHead">
      <h2 class="alt-subheading" id="elseHead">Or look for it here</h2>
      <ul class="pg-links"><li><a href="/courses/">Entry requirements by course</a></li><li><a href="/universities/">Entry requirements by university</a></li><li><a href="/fields/">Field guides</a></li></ul>
    </section>`;
  return pageShell({ ...env, base: '/', url: null, noindex: true, generator: 'scripts/build-info-pages.mjs', source: 'scripts/lib/public-pages.mjs', body,
    title: 'Page not found · Altiora',
    description: 'This page does not exist. Find entry requirements by course or university, read the field guides, or check your subjects against real courses.' });
}
