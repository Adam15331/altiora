// @ts-check
/* Getting around, the way a student does: the menu, then the page inside it. */

/** Open a menu destination, then a page inside it. @param {any} p @param {string} dest @param {string} [mode] */
export async function go(p, dest, mode) {
  if (dest === 'applications') {   // a page of its own inside My plan, and inside Universities
    await p.click('#mainNav [data-dest="plan"]');
    await p.click('#sectionNav [data-in="plan"][data-go="applications"]');
  } else await p.click(`.alt-bar [data-dest="${dest}"]`);
  if (!mode) return;
  const t = p.locator(`#sectionNav [data-mode="${mode}"]`);
  if (!(await t.isVisible())) await p.click('#moreTools');   // a tool that isn't relevant yet is one tap further
  await t.click();
}

/**
 * The first questions, up to Home. The last screen is left as it comes: no interests, and the usual entry year.
 * @param {any} p @param {string} year @param {string} [reason]
 */
export async function firstQuestions(p, year, reason = 'Find universities') {
  await p.locator('#reasonSelect .alt-choice', { hasText: reason }).click();
  await p.locator('#systemSelect .alt-choice', { hasText: 'UK A-Levels' }).click();
  await p.locator('#yearSelect .alt-choice', { hasText: year }).click();
  await p.click('#aboutForm [type="submit"]');
}

/** A course in All courses, found by searching for it. @param {any} p @param {string} id @param {string} search */
export async function findCourse(p, id, search) {
  await p.fill('#resultSearchInput', search);
  const row = p.locator(`#panel-check .alt-course[data-course="${id}"]`);
  await row.waitFor();
  return row;
}
/** The requirements and sources of a course's row, opened. @param {any} row */
export async function details(row) {
  const d = row.locator('[data-course-more]').first();
  if (!(await d.evaluate((/** @type {any} */ e) => e.open))) await d.locator('> summary').click();
  await d.locator('[data-assessment-text]').first().waitFor();
  return d;
}

/** From Home: “Choose my subjects”, then the subjects. @param {any} p @param {string[]} subjects */
export async function takeSubjects(p, subjects) {
  await p.locator('#panel-home [data-advice="subjects:own"] [data-g="advice"]').click();
  for (const s of subjects) await p.locator('#subjectOnboardSlot label.subject-chip', { has: p.locator(`input[value="${s}"]`) }).click();
  await p.click('#subjectOnboardContinue');
}

/**
 * Opens the folds around something, outermost first, by clicking them as a student would. Returns it, ready to use.
 * @param {any} l  a locator
 */
export async function unfold(l) {
  // My plan keeps its other views behind one button.
  const other = l.first().locator('xpath=ancestor::*[@data-more-views]');
  if (await other.count() && !(await other.isVisible())) await other.page().locator('[data-g="more-views"]').click();
  const folds = l.first().locator('xpath=ancestor::details');
  for (const d of await folds.all()) if (!(await d.evaluate((/** @type {any} */ e) => e.open))) await d.locator('> summary').click();
  return l;
}
