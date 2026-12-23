// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — boot.js: what app.html shows until it is ready.
 *
 * Every screen in app.html starts hidden, and main.js opens the first one
 * after some forty files have loaded. If one of them doesn't arrive, or a
 * page kept from before an update meets newer files, nothing would open.
 * This loads first. It says the page is opening, and if it can't open it
 * says so and offers to try again. It never reads or changes saved data.
 *
 * It also holds the one answer to "is Altiora ready?": AltioraBoot.state.
 *   opening  from the start. Nothing but the first questions hears a tap.
 *   ready    main.js has run to its end and the first screen is open.
 *   failed   one of our files didn't arrive or stopped with an error first.
 * It leaves 'opening' once, for whichever comes first, and never changes again.
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const box = document.getElementById('pageOpening');
  /** @type {'opening' | 'ready' | 'failed'} */
  let state = 'opening';

  function fail() {
    if (state !== 'opening' || !box) return;
    state = 'failed';
    /** @type {any} */ (window).AltioraFirst?.cancel();
    box.className = 'data-error-banner';
    box.setAttribute('role', 'alert');
    box.innerHTML = '<h1 class="data-error-banner__title">Altiora didn’t finish opening</h1>'
      + '<p class="data-error-banner__msg">Part of the page didn’t load. Check your connection, then try again. Anything you’ve saved is still on this device.</p>'
      + '<button type="button" class="data-error-banner__retry">Try again</button>';
    box.querySelector('button')?.addEventListener('click', () => window.location.reload());
  }

  /** @param {string} url */
  const ours = url => url.startsWith(window.location.origin + '/');
  // A script that doesn't arrive reports here, and so does an error while the page is being set up.
  window.addEventListener('error', e => {
    if (state !== 'opening') return;
    const t = /** @type {any} */ (e.target);
    if (t instanceof HTMLScriptElement ? ours(t.src) : t === window && ours(e.filename || '')) fail();
  }, true);
  window.addEventListener('load', fail);   // every file runs before this, so main.js never reached its end

  // The files run one after another, and some listen for taps and focus with helpers that main.js, the last, brings.
  // Until it is ready they hear nothing: a tap in between would be an error, and say the page had failed to open.
  // first-questions.js listens on the window as well, so it still hears the answers.
  for (const type of ['click', 'focusin', 'focusout', 'change', 'input', 'submit', 'invalid', 'toggle', 'visibilitychange']) {
    window.addEventListener(type, e => { if (state === 'opening') e.stopPropagation(); }, true);
  }

  /** @type {any} */ (window).AltioraBoot = {
    get state() { return state; },
    /** main.js, once the first screen is open. If a file is missing, the message stays above it. */
    ready() { if (state === 'opening') { state = 'ready'; box?.remove(); } },
  };
}());
