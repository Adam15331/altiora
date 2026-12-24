// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — trust-ui.js
 *
 * The small, reusable pieces that say how far to trust what is shown.
 * Every surface that shows a requirement or gives advice uses these, so
 * the wording, icons and markup are the same everywhere:
 *
 *   statusBadgeHtml      verification status: icon + text, never colour
 *                        alone, with an ARIA label naming it as a status
 *   sourceLinkHtml       a link to a source, saying it opens a new tab
 *   lastCheckedHtml      "Last checked 16 Aug 2026" in a <time> element
 *   whatThisMeansHtml    a keyboard-operable disclosure explaining a status
 *   recommendationLabelHtml
 *                        "Recommendation, not a requirement" on every
 *                        piece of Altiora's own advice
 *   insufficientDataHtml "Insufficient verified data" where no checked
 *                        value exists — no component ever fills one in
 *
 * Pure: data in, HTML out. Existing classes only (styles.css).
 * Browser: classic script, exposes `AltioraTrustUI`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** @param {unknown} s */
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** "2026-08-16" → "16 Aug 2026" (locale-independent, so output is stable). @param {string | null | undefined} iso */
  function formatDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
  }

  /** @param {unknown} url */
  const isUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url);
  /** A page of this site, e.g. "how-altiora-works.html#suggestions" or "../privacy.html". @param {unknown} url */
  const isSitePage = url => typeof url === 'string' && /^(\.\.\/)?[a-z0-9-]+\.html(#[a-z0-9-]+)?$/.test(url);

  // Status keys: the data's row statuses (CSS modifiers reqs__badge--<key>)
  // and the record model's names, which map onto them.
  /** @type {Record<string, 'verified' | 'partial' | 'unverified' | 'notApplicable'>} */
  const KEY = {
    'verified': 'verified',
    'partial': 'partial', 'needs-review': 'partial',
    'unverified': 'unverified',
    'notApplicable': 'notApplicable', 'not-applicable': 'notApplicable',
  };
  const STATUS_LABEL = { verified: 'Verified', partial: 'Partly verified', unverified: 'Not verified', notApplicable: 'Not applicable' };
  const STATUS_MEANING = {
    verified: 'Altiora checked this against the university’s own page on the date shown, and every part of it matched. Requirements can change, so confirm on the official page before you apply.',
    partial: 'Altiora checked this against the university’s own page, but part of it could not be confirmed there. The note says which part. Confirm on the official page before you rely on it.',
    unverified: 'Altiora has not checked this against an official source yet, so it shows no requirement here. Check the university’s own page.',
    notApplicable: 'Altiora checked the university’s own page: this qualification is not a way into this course.',
  };
  const RECOMMENDATION_TEXT = 'Recommendation, not a requirement';
  const INSUFFICIENT_DATA_TEXT = 'Insufficient verified data';

  /** @param {string | null | undefined} status */
  const keyOf = status => KEY[status ?? ''] ?? 'unverified';

  /**
   * Verification status badge. The icon is drawn by CSS (reqs__badge--*
   * ::before) and is decorative; the text says the status, and the ARIA
   * label names it as a verification status. "Verified" and "Partly
   * verified" are only ever shown with a source: pass `hasSource: false`
   * and the badge says "Not verified" instead.
   * @param {string | null | undefined} status  row or record status
   * @param {{hasSource?: boolean}} [opts]
   */
  function statusBadgeHtml(status, { hasSource = true } = {}) {
    let key = keyOf(status);
    if (!hasSource && key !== 'unverified') key = 'unverified';
    const label = STATUS_LABEL[key];
    return `<span class="reqs__badge reqs__badge--${key}" role="img" aria-label="Verification status: ${esc(label)}" data-status="${key}">${esc(label)}</span>`;
  }

  /**
   * A source link. Only http(s) URLs and pages of this site (such as
   * how-altiora-works.html#suggestions) render; anything else renders nothing.
   * `short`: the visible text is just "Source" (or "Secondary source"),
   * with the full title in the accessible name — for tight spaces.
   * @param {{url: string, label?: string, type?: string} | null | undefined} source
   * @param {{short?: boolean}} [opts]
   */
  function sourceLinkHtml(source, { short = false } = {}) {
    if (!source || !(isUrl(source.url) || isSitePage(source.url))) return '';
    const label = source.label || 'Source';
    const secondary = source.type === 'secondary';
    const text = short ? (secondary ? 'Secondary source' : 'Source') : label;
    const name = short && label !== text ? `${text}: ${label}` : label;
    const how = secondary && !short ? 'secondary source, opens in a new tab' : 'opens in a new tab';
    return `<a class="reqs__link" href="${esc(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`${name} (${how})`)}" data-source-link${secondary ? ' data-source-type="secondary"' : ''}>${esc(text)}</a>`;
  }

  /** Several source links, separated by a middle dot. @param {Array<{url: string, label?: string, type?: string}>} sources */
  function sourceLinksHtml(sources) {
    return (sources ?? []).map(s => sourceLinkHtml(s)).filter(Boolean).join(' · ');
  }

  /**
   * Last-checked date. With no date: "Not yet checked".
   * @param {string | null | undefined} iso
   * @param {{prefix?: string}} [opts]  default "Last checked"; '' for the date alone
   */
  function lastCheckedHtml(iso, { prefix = 'Last checked' } = {}) {
    const text = formatDate(iso);
    if (!text) return `<span class="reqs__date" data-last-checked>Not yet checked</span>`;
    return `<span class="reqs__date" data-last-checked>${prefix ? `${esc(prefix)} ` : ''}<time datetime="${esc(iso)}">${esc(text)}</time></span>`;
  }

  /**
   * "What this means": a native disclosure (keyboard and touch, no script)
   * explaining one status, or every status when none is given.
   * @param {string | null} [status]
   */
  function whatThisMeansHtml(status = null) {
    const keys = status ? [keyOf(status)] : /** @type {Array<keyof typeof STATUS_LABEL>} */ (['verified', 'partial', 'unverified', 'notApplicable']);
    const body = keys.map(k => `<p class="card-uni-note">${status ? '' : `<strong>${esc(STATUS_LABEL[k])}:</strong> `}${esc(STATUS_MEANING[k])}</p>`).join('');
    return `<details class="card-uni-info" data-what-this-means><summary>What this means</summary><div class="card-uni-info__body">${body}</div></details>`;
  }

  /**
   * The label every piece of Altiora's own advice carries, so it is never
   * mistaken for a university's requirement. `basis` (optional) is a link
   * to what the advice is based on, rendered with sourceLinkHtml.
   * @param {{basis?: {url: string, label?: string, type?: string} | null}} [opts]
   */
  function recommendationLabelHtml({ basis = null } = {}) {
    const link = sourceLinkHtml(basis);
    return `<span class="card-ib-hl" data-recommendation><span class="card-ib-chip">${esc(RECOMMENDATION_TEXT)}</span>${link ? ` <span class="reqs__sources">${link}</span>` : ''}</span>`;
  }

  /** Shown where no checked value exists. @param {string} [text] */
  function insufficientDataHtml(text = INSUFFICIENT_DATA_TEXT) {
    return `<span class="reqs__text--muted" data-insufficient-data>${esc(text)}</span>`;
  }

  // A comparison of the student's own data against one verified
  // requirement (target-comparison.js). Glyph and text, never colour alone.
  /** @type {Record<string, {cls: string, glyph: string, label: string}>} */
  const CHECK_STATUS = {
    'met': { cls: 'safety', glyph: '✓', label: 'Met' },
    'not-met': { cls: 'reach', glyph: '✕', label: 'Not met' },
    'at-risk': { cls: 'match', glyph: '!', label: 'At risk' },
    'insufficient-data': { cls: 'none', glyph: '?', label: 'Insufficient data' },
  };
  /** @type {typeof CHECK_STATUS} */
  const INDICATIVE = {
    'met': { cls: 'none', glyph: '✓', label: 'Reaches the indicative level' },
    'not-met': { cls: 'match', glyph: '!', label: 'Below the indicative level' },
    'at-risk': { cls: 'match', glyph: '!', label: 'Predicted grades reach the indicative level, current ones don’t yet' },
  };

  /**
   * The status of one requirement check: met / not met / at risk /
   * insufficient data. Unknown statuses read "Insufficient data". Shown
   * only beside the verified requirement it refers to and its source.
   * An indicative level isn't a requirement, so it is reached or not, never "Met" or "Not met".
   * @param {string} status @param {{levels: {met: boolean}[]} | null} [boundary]
   */
  function checkStatusHtml(status, boundary = null) {
    const key = CHECK_STATUS[status] ? status : 'insufficient-data';
    const s = (boundary && INDICATIVE[key]) ? { ...INDICATIVE[key], label: key === 'met' && boundary.levels.some(l => !l.met) ? 'Reaches the lowest indicative level' : INDICATIVE[key].label } : CHECK_STATUS[key];
    return `<span class="shortlist-verdict shortlist-verdict--${s.cls}" role="img" aria-label="Your profile: ${esc(s.label)}" data-check-status="${key}"><span aria-hidden="true">${s.glyph}</span> ${esc(s.label)}</span>`;
  }

  const api = {
    esc, formatDate, statusBadgeHtml, sourceLinkHtml, sourceLinksHtml, lastCheckedHtml, whatThisMeansHtml,
    recommendationLabelHtml, insufficientDataHtml, checkStatusHtml, keyOf,
    STATUS_LABEL, STATUS_MEANING, RECOMMENDATION_TEXT, INSUFFICIENT_DATA_TEXT, CHECK_STATUS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraTrustUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
