// @ts-check
/* Getting around, the way a student does: the menu, then the page inside it. */

/** Open a menu destination, then a page inside it. @param {any} p @param {string} dest @param {string} [mode] */
export async function go(p, dest, mode) {
  const b = p.locator(`#mainNav [data-dest="${dest}"]`);
  if (!(await b.isVisible())) await p.click('#navMenuBtn');
  await b.click();
  if (!mode) return;
  const t = p.locator(`#sectionNav [data-mode="${mode}"]`);
  if (!(await t.isVisible())) await p.click('#moreTools');   // a tool that isn't relevant yet is one tap further
  await t.click();
}

/**
 * The first questions, up to the subject step (or Home for a student with years to go).
 * @param {any} p @param {string} year @param {string} [reason]
 */
export async function firstQuestions(p, year, reason = 'I’m deciding where to apply') {
  await p.locator('#reasonSelect .stage-card', { hasText: reason }).click();
  await p.locator('#systemSelect .stage-card', { hasText: 'UK A-Levels' }).click();
  await p.locator('#yearSelect .stage-card', { hasText: year }).click();
}

/**
 * Opens the folds around something, outermost first, by clicking them as a student would. Returns it, ready to use.
 * @param {any} l  a locator
 */
export async function unfold(l) {
  const folds = l.first().locator('xpath=ancestor::details');
  for (const d of await folds.all()) if (!(await d.evaluate((/** @type {any} */ e) => e.open))) await d.locator('> summary').click();
  return l;
}
