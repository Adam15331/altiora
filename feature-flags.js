// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — feature-flags.js
 *
 * Switches for work that is not ready. All are off. Turning one on takes a
 * change to this file: there is no address, storage key or console switch.
 *
 *   accountSync  Stage 3, optional encrypted sync. Not built: the only code
 *                behind it is an empty section on Your profile (main.js
 *                syncScaffoldHtml). Design: docs/stage-3-sync.md
 *
 * Browser: classic script, exposes `AltioraFlags`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const FLAGS = Object.freeze(/** @type {Record<string, boolean>} */ ({ accountSync: false }));
  /** Unknown names are off. @param {string} name */
  const isEnabled = name => Object.prototype.hasOwnProperty.call(FLAGS, name) && FLAGS[name] === true;
  const api = Object.freeze({ FLAGS, isEnabled });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraFlags = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
