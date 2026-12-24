// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — first-questions.js: the first three questions, before the rest has loaded.
 *
 * Why they came, their qualification and their year need no course data. A new
 * student gets them as soon as the page has its styles, while the requirements
 * and everything else download. The answers are only remembered here, and in the
 * page's history entry so a reload keeps them. main.js takes them once (handOver)
 * and runs them through the same functions a tap uses, so what is saved, the
 * history and Back have one source.
 * If main.js is ready first, nothing here is seen.
 *
 * It also holds what those questions say, for this file and for main.js.
 * Browser: classic script, exposes `AltioraFirst`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  const KEY = 'altiora_state_v1';   // state.js, STORAGE_KEY

  // The same reasons as counsel.js, which says what each one means for the advice. A test keeps them equal.
  const REASONS = [
    { id: 'undecided', label: 'Explore my interests' }, { id: 'subjects', label: 'Choose my subjects' }, { id: 'improve', label: 'Improve my grades' },
    { id: 'courses', label: 'Find universities' }, { id: 'tests', label: 'Prepare for a test' }, { id: 'applying', label: 'Start applying' }, { id: 'other', label: 'Something else' },
  ];
  // One line drawing for each answer, all from the same pen.
  /** @type {Record<string, string>} */
  const PEN = {
    undecided: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    subjects: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13C17 4.5 14 5 12 6.5zM12 6.5v13"/>',
    improve: '<path d="M3.5 17.5 9 12l3.5 3.5 8-8M15.5 7.5h5v5"/>',
    courses: '<path d="M4 9.5 12 4.5l8 5zM6 9.5v8M10 9.5v8M14 9.5v8M18 9.5v8M4 20h16"/>',
    tests: '<path d="M9 5H6v15.5h12V5h-3M9 3.5h6v3H9zM9 13.5l2 2 4-4"/>',
    applying: '<path d="M20.5 3.5 3.5 10.5l6.5 3 3 7zM10 13.5l5-5"/>',
    other: '<path d="M4 6h16v10.5H11L7 20v-3.5H4zM8.5 11.2h.01M12 11.2h.01M15.5 11.2h.01"/>',
  };
  /** @type {Record<string, {label: string, years: number, note?: string}[]>} */
  const YEAR_OPTIONS = {
    UK_A_Level: [
      { label: 'Year 10', years: 3 },
      { label: 'Year 11', years: 2 },
      { label: 'Year 12', years: 1 },
      { label: 'Year 13', years: 0 },
    ],
    IB: [
      { label: 'Pre-IB — Year 10 / Grade 9',  years: 3 },
      { label: 'Pre-IB — Year 11 / Grade 10', years: 2 },
      { label: 'IB DP Year 1', years: 1 },
      { label: 'IB DP Year 2', years: 0 },
    ],
    US_AP: [
      { label: 'Grade 9',  years: 3 },
      { label: 'Grade 10', years: 2 },
      { label: 'Grade 11', years: 1 },
      { label: 'Grade 12', years: 0 },
    ],
    SG_A_Level: [
      { label: 'Secondary 3', years: 3 },
      { label: 'Secondary 4', years: 2 },
      { label: 'JC1', years: 1 },
      { label: 'JC2', years: 0 },
    ],
    HK_DSE: [
      { label: 'Form 3', years: 3 },
      { label: 'Form 4', years: 2 },
      { label: 'Form 5', years: 1 },
      { label: 'Form 6', years: 0 },
    ],
  };
  // For someone who hasn't chosen a qualification: school years as several countries name them.
  const YEAR_OPTIONS_ANY = [
    { label: 'Year 10 or Grade 9', note: 'Secondary 3, Form 3', years: 3 },
    { label: 'Year 11 or Grade 10', note: 'Secondary 4, Form 4', years: 2 },
    { label: 'Year 12 or Grade 11', note: 'JC1, Form 5', years: 1 },
    { label: 'Year 13 or Grade 12', note: 'JC2, Form 6', years: 0 },
  ];
  /** @param {string | null | undefined} sys @returns {{label: string, years: number, note?: string}[]} */
  const yearOptions = sys => YEAR_OPTIONS[sys ?? ''] ?? YEAR_OPTIONS_ANY;

  const esc = (/** @type {unknown} */ s) => String(s).replace(/[&<>"]/g, c => (/** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }))[c]);
  const pen = (/** @type {string} */ id) => `<svg class="alt-choice__pen" aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${PEN[id] ?? ''}</svg>`;
  /** @param {string | null} [now] the reason already chosen */
  const reasonCards = now => REASONS.map(r => `<button type="button" class="alt-choice" data-g="reason" data-id="${r.id}" aria-pressed="${r.id === now}">${pen(r.id)}<span>${esc(r.label)}</span></button>`).join('');
  /** @param {string | null | undefined} sys @param {string | null} [now] the year already chosen */
  const yearCards = (sys, now) => yearOptions(sys).map(o => `<button type="button" class="alt-choice" data-year-label="${esc(o.label)}" data-years="${o.years}" aria-pressed="${o.label === now}">${esc(o.label)}${o.note ? `<small>${esc(o.note)}</small>` : ''}</button>`).join('');
  /** @type {WeakMap<Element, string>} */ const drawn = new WeakMap();
  /** Draw the answers, or leave them alone if they are already there: a tap in progress must not lose its button.
   * @param {Element | null} el @param {string} html */
  function put(el, html) {
    if (!el || drawn.get(el) === html) return;
    el.innerHTML = html;
    drawn.set(el, html);
  }

  /* ─── Someone who came from a public page about one course, one university or one field ───
   * ?course=<id>, ?university=<slug>, ?guide=<field>. They already know what they want to see, so only what the
   * answer needs is asked: qualification, year, then subjects and grades. The address keeps it through a reload
   * and Back. What it refers to is checked by main.js, which has the courses. */
  const ARRIVALS = { course: 'Checking one course', university: 'Checking one university', guide: 'Checking one field' };
  /** @param {string} search @returns {{kind: 'course' | 'university' | 'guide', id: string} | null} */
  function arrival(search) {
    const q = new URLSearchParams(search);
    for (const kind of /** @type {const} */ (['course', 'university', 'guide'])) { const id = q.get(kind) ?? ''; if (/^[a-z0-9-]{1,80}$/.test(id)) return { kind, id }; }
    return null;
  }
  /** A university's name as its page's address has it: "King's College London" → "kings-college-london". @param {string} name */
  const universitySlug = name => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  /** The step line over each question, and what the questions are for. @param {string} about '' for the ordinary four @param {string} [name] what it is, once known */
  function frame(about, name = '') {
    const four = ['reasonSelect', 'systemSelect', 'yearSelect', 'aboutSelect'], three = ['systemSelect', 'yearSelect', 'subjectOnboard'], list = about ? three : four;
    document.querySelectorAll('.alt-ask > .alt-step').forEach(el => {
      const n = list.indexOf(el.parentElement?.id ?? '') + 1;
      if (n) stepText(/** @type {HTMLElement} */ (el), n, list.length);
    });
    const line = $('arrivalLine');
    if (!line) return;
    line.classList.toggle('hidden', !about);
    if (about) line.textContent = name || ARRIVALS[/** @type {keyof typeof ARRIVALS} */ (about)];
  }
  /** @param {HTMLElement} el @param {number} n @param {number} of */
  function stepText(el, n, of) { el.textContent = `Step ${n} of ${of}`; el.style.setProperty('--step', `${Math.round(n / of * 100)}%`); }

  const SCREENS = ['reasonSelect', 'systemSelect', 'yearSelect'];
  /** @type {ReturnType<typeof arrival>} */ let from = null;
  const first = () => (from ? 1 : 0);   // the reason is known: they came to see that page's course, university or field
  const fromKey = () => (from ? `${from.kind}:${from.id}` : '');
  /** @type {{ at: string, reason?: string, system?: string, year?: { label: string, years: number } } | null} */
  let early = null;
  const $ = (/** @type {string} */ id) => document.getElementById(id);

  /** @param {string} at a question, or 'next' while the fourth is on its way */
  function show(at) {
    if (!early) return;
    early.at = at;
    // main.js clears it when it takes over. Safari refuses more than 100 of these in 30 seconds: a reload then starts further back.
    try { root.history.replaceState({ early: { ...early, from: fromKey() } }, ''); } catch { /* the answers are still in `early` */ }
    SCREENS.forEach(s => $(s)?.classList.toggle('hidden', s !== at));
    const box = $('pageOpening');
    box?.classList.toggle('hidden', at !== 'next');
    // The fourth question's own frame, where it will be, so only the question itself arrives.
    if (box && at === 'next') { box.className = 'alt-page alt-ask page-next'; box.removeAttribute('role'); box.innerHTML = '<p class="alt-step"></p><p class="alt-text page-next__text" tabindex="-1">Getting your next question…</p><p class="alt-text page-next__text page-next__late">If this stays here, refresh the page.</p>'; const n = from ? 3 : 4; stepText(/** @type {HTMLElement} */ (box.firstElementChild), n, n); }
    $('navBack')?.classList.toggle('hidden', at === SCREENS[first()]);
    root.scrollTo(0, 0);
  }
  /** The button just pressed is gone: a keyboard and a screen reader carry on from the new heading. @param {string} at */
  function go(at) {
    show(at);
    const h = /** @type {HTMLElement | null} */ (document.querySelector(at === 'next' ? '.page-next__text' : `#${at} h1`));
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  /** @param {MouseEvent} e */
  function onClick(e) {
    if (!early) return;
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.('#reasonCards button, #systemCards button, #yearCards button, #navBack'));
    if (!b) return;
    if (b.id === 'navBack') go(early.at === 'next' ? 'yearSelect' : SCREENS[Math.max(first(), SCREENS.indexOf(early.at) - 1)]);
    else if (b.dataset.id) { early.reason = b.dataset.id; go('systemSelect'); }
    else if (b.dataset.system !== undefined) { early.system = b.dataset.system; put($('yearCards'), yearCards(early.system)); go('yearSelect'); }
    else if (b.dataset.yearLabel) { early.year = { label: b.dataset.yearLabel, years: Number(b.dataset.years) }; go('next'); }
  }
  /** Someone who hasn't answered any of these, by the same test as main.js's init(). A plan that can't be read is for main.js. */
  function isNew() {
    try {
      const raw = root.localStorage.getItem(KEY), s = raw === null ? null : JSON.parse(raw);
      return raw === null || !!s?.profile && !!s.meta && !s.meta.hasOnboarded && !s.profile.qualificationSystem && !s.profile.visitReason;
    } catch { return false; }
  }
  /** Where a reload left off, if every answer up to there is one we offer. @param {any} was */
  function resume(was) {
    const n = was?.at === 'next' ? 3 : SCREENS.indexOf(was?.at);
    const ok = n >= first() && (was.from ?? '') === fromKey() && (n < 1 || !!from || REASONS.some(r => r.id === was.reason)) && (n < 2 || was.system === '' || Object.keys(YEAR_OPTIONS).includes(was.system))
      && (n < 3 || yearOptions(was.system).some(y => y.label === was.year?.label && y.years === was.year.years));
    return ok ? { at: was.at, reason: was.reason, system: was.system, year: was.year } : { at: SCREENS[first()] };
  }
  /** Only for someone new, and not when a link asks for a field's page. */
  function begin() {
    if (!isNew() || new URLSearchParams(root.location.search).has('field') || !$('reasonSelect')) return;
    from = arrival(root.location.search);
    frame(from?.kind ?? '');
    early = resume(root.history.state?.early);
    put($('reasonCards'), reasonCards());
    if (early.system !== undefined) put($('yearCards'), yearCards(early.system));
    show(early.at);
    root.addEventListener('click', onClick, true);   // on the window: boot.js lets nothing further in until main.js is ready
  }
  /** What has been answered so far, up to the question on screen. main.js calls this once, first thing, and carries on from here. */
  function handOver() {
    const was = early;
    if (!was) return null;
    early = null;
    root.removeEventListener('click', onClick, true);
    const n = was.at === 'next' ? 3 : SCREENS.indexOf(was.at);
    return { at: was.at, reason: n > 0 && !from ? was.reason : undefined, system: n > 1 ? was.system : undefined, year: n > 2 ? was.year : undefined };
  }
  /** Something didn't load (boot.js): no question can go anywhere, so none is shown. The answers are kept for the next try. */
  function cancel() {
    if (!early) return;
    root.removeEventListener('click', onClick, true);
    [...SCREENS, 'navBack', 'arrivalLine'].forEach(s => $(s)?.classList.add('hidden'));
  }

  const api = { KEY, REASONS, YEAR_OPTIONS, yearOptions, reasonCards, yearCards, put, arrival, universitySlug, frame, handOver, cancel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { /** @type {any} */ (root).AltioraFirst = api; begin(); }
})(typeof window !== 'undefined' ? window : /** @type {any} */ (globalThis));
