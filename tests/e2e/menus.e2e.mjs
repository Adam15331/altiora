// @ts-check
/* global document, window, HTMLElement */
/* A menu closes when something is chosen, and stays closed. On an iPhone, giving a menu focus from a script opens it, so
 * redrawing the screen must leave the menu that was used where it is: never a new one in its place, given focus. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { few, open, plan } from './site.mjs';

const TWO = ['uk-engineering-cambridge', 'uk-engineering-bristol'], NONE = { predictedGrades: null };
const system = (/** @type {string} */ qualificationSystem, /** @type {string[]} */ subjects) => plan({ qualificationSystem, subjects, predictedGrades: null });
/** screen, plan, the menu, whether the screen may do without it once it is answered */
const MENUS = /** @type {[string, any, string, boolean?][]} */ ([
  ['check', plan(NONE), '[data-act="my-grade"][data-id="Physics"]'],
  ['check', system('US_AP', ['AP Calculus BC', 'AP Chemistry']), '[data-act="my-grade"][data-id="AP Chemistry"]'],
  ['check', system('HK_DSE', ['Physics', 'Chemistry']), '[data-act="my-grade"][data-id="Chemistry"]'],
  ['check', system('SG_A_Level', ['H2 Mathematics', 'H2 Physics']), '[data-act="my-grade"][data-id="H2 Physics"]'],
  ['check', system('IB', ['Physics HL', 'Chemistry HL']), '[data-act="my-points"]'],
  ['answer', plan({ entryYear: null, yearGroup: null, yearsUntilApplication: null }), '[data-act="entry"]', true],
  ['plan', plan({ entryYear: null, yearGroup: null, yearsUntilApplication: null }), '[data-act="entry"]', true],
  ['whatif', plan(), '[data-act="add"]'],
  ['courses', plan(), '[data-act="f-field"]'],
  ['courses', plan(), '[data-act="f-tell"]'],
  ['course-uk-engineering-bristol', plan({}, { shortlist: TWO }), '[data-act="app"]'],
  ['course-uk-engineering-bristol', plan({}, { shortlist: TWO, targetTags: { [TWO[1]]: 'reach' } }), '[data-act="tag"]'],
  ['shortlist', plan(NONE, { shortlist: TWO }), '[data-act="my-grade"][data-id="Physics"]'],
  ['shortlist', plan({}, { shortlist: TWO }), '[data-act="grade"][data-id="Physics"]'],
  ['versus', plan({}, { shortlist: [...TWO, 'uk-maths-durham'] }), '[data-act="pair"][data-id="0"]'],
  ['profile', plan(NONE), '[data-act="my-grade"][data-id="Physics"]'],
  ['profile', plan(NONE), '[data-act="now-grade"][data-id="Physics"]'],
  ['profile', plan(NONE), '[data-act="entry"]'],
]);
test('every menu: the choice is kept, and the menu used is neither replaced nor given focus again', async () => {
  const wrong = /** @type {string[]} */ ([]);
  await few(MENUS, async ([view, state, menu, goes]) => {
    const p = await open(state, view), at = `${view} ${menu}`;
    await p.evaluate(() => { document.querySelectorAll('#main details').forEach(d => d.setAttribute('open', '')); /** @type {any} */ (window).focused = []; const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (o) { /** @type {any} */ (window).focused.push(this.tagName); return f.call(this, o); }; });
    if (!await p.locator(menu).count()) { wrong.push(`${at}: not there`); await p.done(); return; }
    const said = await p.locator(menu).first().evaluate(async (/** @type {HTMLSelectElement} */ e) => {
      e.focus(); /** @type {any} */ (window).focused = []; const v = Array.from(e.options).map(o => o.value).filter(x => x && x !== e.value)[1];
      const act = e.dataset.act, id = e.dataset.id; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(ok => { setTimeout(ok, 60); });
      const now = /** @type {HTMLSelectElement | undefined} */ (Array.from(document.querySelectorAll('select')).find(x => x.dataset.act === act && x.dataset.id === id));
      return { there: e.isConnected, same: now === e, active: document.activeElement === e, value: now?.value, v, again: /** @type {any} */ (window).focused.includes('SELECT'), act };
    });
    if (said.again) wrong.push(`${at}: a menu was given focus`);
    if (!said.same && !(goes && said.value === undefined)) wrong.push(`${at}: replaced`);
    if (said.same && !said.active) wrong.push(`${at}: lost its place for a keyboard`);
    if (said.same && said.value !== (said.act === 'add' ? '' : said.v)) wrong.push(`${at}: shows ${said.value}, not ${said.v}`);
    assert.deepEqual(p.errors, []); await p.done();
  });
  assert.deepEqual(wrong, []);
});

