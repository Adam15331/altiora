// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — first-questions.js: the first screen, before the rest has loaded.
 *
 * A new student is asked what they study, or what they enjoy. Neither needs course data, so the question is on
 * screen as soon as the page has its styles. An answer is remembered here until main.js is ready, which takes
 * it once (handOver) and saves it the way any other tap is saved. If main.js is ready first, nothing here is seen.
 *
 * It holds the only copy of these two screens and the bar: main.js draws them from here, so what is on screen does
 * not change when it takes over, and a tap in progress keeps its button.
 * Browser: classic script, exposes `AltioraFirst`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  const KEY = 'altiora_state_v1';   // state.js, STORAGE_KEY
  const SYSTEMS = [['UK_A_Level', 'A-levels'], ['IB', 'IB'], ['US_AP', 'AP'], ['HK_DSE', 'HKDSE'], ['SG_A_Level', 'Singapore A-levels']];
  // The same as data/fields.js, which says what each one leads to. A test keeps them equal.
  const LIKES = [['ma', 'Maths and puzzles'], ['wo', 'How things work'], ['co', 'Computers and technology'], ['sc', 'Science and experiments'], ['he', 'Health, sport and the body'], ['ca', 'Helping people'], ['mi', 'How people think'], ['so', 'Society, politics and history'], ['mo', 'Business and money'], ['wr', 'Reading, writing and debating'], ['la', 'Languages and cultures'], ['de', 'Creating and designing'], ['mu', 'Music and performing'], ['na', 'Nature, animals and climate']];
  /** @param {unknown} s */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => (/** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }))[c]);

  /** The three parts of Explore. @param {string} now @param {boolean} [has] two or more subjects are saved */
  const tabs = (now, has = false) => `<div class="tabs" role="navigation" aria-label="Explore">${[['deciding', 'Interests'], ['answer', 'Subjects'], ['courses', 'Courses']].map(([id, t]) => `<a href="#${id === 'answer' && !has ? 'check' : id}"${now === id ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div>`;
  /** @param {string} place @param {boolean} [has] */
  const bar = (place, has = false) => `<a class="logo" href="./" aria-label="Altiora home page"><svg viewBox="0 0 88 88" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M0 88 41 5l10 19-33 64zM32 88l26-51 26 51H65l-8-15-7 15z"/></svg>Altiora</a><nav aria-label="Main">${[['explore', has ? 'answer' : 'deciding', 'Explore'], ['shortlist', 'shortlist', 'My shortlist'], ['plan', 'plan', 'My plan']].map(([p, to, t]) => `<a href="#${to}"${place === p ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav><a class="link" href="#profile"${place === 'profile' ? ' aria-current="page"' : ''}>Profile</a>`;
  /** @param {string | null | undefined} sys */
  const systems = sys => `<div class="chips" role="group" aria-label="Qualification">${SYSTEMS.map(([id, t]) => `<button type="button" class="chip" data-act="system" data-id="${id}" aria-pressed="${sys === id}">${t}</button>`).join('')}</div>`;
  /** Which qualification. The subjects follow, once main.js has them. */
  const ASK = 'Which subjects are you taking or considering?';
  const check = () => `<div class="wrap">${tabs('answer')}<h1>${ASK}</h1><p class="under">Start with your qualification.</p>${systems(null)}<p>Not chosen yet? <a class="link" href="#deciding">Start with what you enjoy</a></p></div>`;
  /** @param {string[]} liked @param {boolean} [has] */
  const deciding = (liked, has = false) => `<div class="wrap">${tabs('deciding', has)}<h1>What do you enjoy?</h1>
      <div class="chips" role="group" aria-label="Interests">${LIKES.map(([id, t]) => `<button type="button" class="chip" data-act="like" data-id="${id}" aria-pressed="${liked.includes(id)}">${esc(t)}</button>`).join('')}</div>
      <p class="index"><a class="link" href="#fields">Browse all fields</a></p></div>
      <div class="dock" aria-live="polite">${liked.length ? `<span>${liked.length} chosen</span><button type="button" class="btn btn--main" data-act="done-picking">See my ideas</button>` : '<span>Pick one or more</span>'}</div>`;

  /** @type {WeakMap<Element, string>} */ const drawn = new WeakMap();
  /** Draw it, or leave it alone if it is already there. @param {Element | null} el @param {string} html */
  function put(el, html) {
    if (!el || (drawn.get(el) === html && el.firstChild)) return false;
    el.innerHTML = html; drawn.set(el, html);
    return true;
  }

  /**
   * The same, around a menu or date the student has just used: everything else is redrawn and that control stays in place.
   * On an iPhone, a script that gives a menu focus opens it, so putting a new one there and moving focus to it opened the
   * menu again as soon as something was chosen. False if the new screen doesn't have it in the same place.
   * @param {HTMLElement} el @param {string} html @param {HTMLElement} used
   */
  function around(el, html, used) {
    const t = document.createElement('template'); t.innerHTML = html;
    const next = /** @type {HTMLElement | undefined} */ (Array.from(/** @type {NodeListOf<HTMLElement>} */ (t.content.querySelectorAll(used.tagName))).find(e => e.dataset.act === used.dataset.act && e.dataset.id === used.dataset.id));
    /** @param {Node | null | undefined} e @param {Node} top */
    const path = (e, top) => { const l = /** @type {HTMLElement[]} */ ([]); for (; e && e !== top; e = e.parentNode) l.unshift(/** @type {HTMLElement} */ (e)); return l; };
    const old = path(used, el), now = path(next, t.content);
    if (!next || !el.contains(used) || old.length !== now.length || old.some((x, i) => x.tagName !== now[i].tagName)) return false;
    old.forEach((x, i) => {
      const kids = Array.from(/** @type {Node} */ (now[i].parentNode).childNodes), k = kids.indexOf(now[i]);
      Array.from(/** @type {Node} */ (x.parentNode).childNodes).forEach(c => { if (c !== x) c.remove(); });
      x.before(...kids.slice(0, k)); x.after(...kids.slice(k + 1));
      // Whether a list is open is the student's own doing, and main.js keeps it.
      for (const { name } of Array.from(x.attributes)) if (name !== 'open' && !now[i].hasAttribute(name)) x.removeAttribute(name);
      for (const { name, value } of Array.from(now[i].attributes)) if (name !== 'open') x.setAttribute(name, value);
    });
    if (used instanceof HTMLSelectElement && next instanceof HTMLSelectElement) {
      const value = next.value, list = (/** @type {HTMLSelectElement} */ e) => Array.from(e.options).map(o => o.value + o.text).join();
      if (list(used) !== list(next)) used.replaceChildren(...Array.from(next.childNodes));
      used.value = value;
    }
    drawn.set(el, html);
    return true;
  }

  /* ─── Someone who came from a public page about one course, one university or one field ───
   * ?course=<id>, ?university=<slug>, ?guide=<field>. main.js, which has the courses, checks what it refers to. */
  /** @param {string} search @returns {{kind: 'course' | 'university' | 'guide', id: string} | null} */
  function arrival(search) {
    const q = new URLSearchParams(search);
    for (const kind of /** @type {const} */ (['course', 'university', 'guide'])) { const id = q.get(kind) ?? ''; if (/^[a-z0-9-]{1,80}$/.test(id)) return { kind, id }; }
    return null;
  }
  /** A university's name as its page's address has it: "King's College London" → "kings-college-london". @param {string} name */
  const universitySlug = name => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  /** @type {{ system: string, liked: string[], done: boolean } | null} */ let early = null;
  const $ = (/** @type {string} */ id) => document.getElementById(id);
  /** Nothing saved that another screen would open on, by the same test as main.js. A plan that can't be read is for main.js. */
  function isNew() {
    try {
      const raw = root.localStorage.getItem(KEY), s = raw === null ? null : JSON.parse(raw), p = s?.profile;
      return raw === null || !!p && !p.qualificationSystem && ![p.subjects, p.likes, p.candidateFields, p.interests, s.shortlist, s.planItems].some(l => Array.isArray(l) && l.length);
    } catch { return false; }
  }
  /** Which of the two is asked for, or '' for any other screen. */
  function screen() {
    const h = root.location.hash.slice(1), q = new URLSearchParams(root.location.search);
    if (h) return ['check', 'deciding'].includes(h) ? h : '';
    return q.get('mode') === 'strengths' ? 'deciding' : q.has('view') || q.has('field') ? '' : 'check';
  }
  function show() {
    const main = $('main'), at = screen(), box = $('pageOpening');
    if (!early || !main) return;
    const wait = !at || (at === 'check' && early.system) || (at === 'deciding' && early.done);
    if (box) box.hidden = !wait;
    main.hidden = !!wait;
    if (wait) { if (box) box.innerHTML = '<p class="wrap">One moment…</p><p class="wrap late">If this stays here, refresh the page.</p>'; return; }
    put(main, at === 'check' ? check() : deciding(early.liked));
    put($('bar'), bar('explore'));
    document.body.classList.toggle('has-dock', at === 'deciding');
  }
  /** @param {MouseEvent} e */
  function onClick(e) {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.('#main button[data-act]')), id = b?.dataset.id ?? '';
    if (!early || !b) return;
    if (b.dataset.act === 'system') early.system = id;
    else if (b.dataset.act === 'like') early.liked = early.liked.includes(id) ? early.liked.filter(x => x !== id) : [...early.liked, id];
    else early.done = true;
    show();
    /** @type {HTMLElement | null} */ (document.querySelector(`#main [data-id="${id}"]`))?.focus({ preventScroll: true });
  }
  function begin() {
    if (!isNew() || !screen()) return;
    early = { system: '', liked: [], done: false };
    show();
    root.addEventListener('click', onClick, true);   // on the window: boot.js lets nothing further in until main.js is ready
    root.addEventListener('hashchange', show);
  }
  function stop() { root.removeEventListener('click', onClick, true); root.removeEventListener('hashchange', show); const m = $('main'); if (m) m.hidden = false; }
  /** What has been answered so far. main.js calls this once, first thing, and carries on from here. */
  function handOver() {
    const was = early;
    if (!was) return null;
    early = null; stop();
    return was;
  }
  /** Something didn't load (boot.js): the questions can lead nowhere, so none is shown. */
  function cancel() {
    if (!early) return;
    early = null; stop();
    const m = $('main'); if (m) { m.innerHTML = ''; drawn.delete(m); }
  }

  const api = { ASK, KEY, SYSTEMS, LIKES, tabs, bar, systems, check, deciding, put, around, arrival, universitySlug, handOver, cancel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { /** @type {any} */ (root).AltioraFirst = api; begin(); }
})(typeof window !== 'undefined' ? window : /** @type {any} */ (globalThis));
