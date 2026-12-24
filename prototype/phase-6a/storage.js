/* Phase 6A prototype: keeps its data apart from the live site's.
 * state.js runs unmodified, but every key it saves gets a prefix here, so a
 * real plan on the same address is never read or written. Loaded first. */
/* global window */
(() => {
  const PREFIX = 'altiora-proto-6a:', memory = new Map();
  let real = null;
  try { real = window.localStorage; real.setItem(`${PREFIX}probe`, '1'); real.removeItem(`${PREFIX}probe`); } catch { real = null; }
  const store = {
    getItem: k => (real ? real.getItem(PREFIX + k) : memory.get(k) ?? null),
    setItem: (k, v) => { if (real) real.setItem(PREFIX + k, String(v)); else memory.set(k, String(v)); },
    removeItem: k => { if (real) real.removeItem(PREFIX + k); else memory.delete(k); },
  };
  Object.defineProperty(window, 'localStorage', { value: store, configurable: true });
})();
