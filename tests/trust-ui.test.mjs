// @ts-check
// The shared trust components (trust-ui.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** @type {typeof import('../trust-ui.js')} */
const UI = require('../trust-ui.js');

test('a status badge says its status in text, with an icon class and an ARIA label — never colour alone', () => {
  for (const [status, key, label] of [
    ['verified', 'verified', 'Verified'], ['partial', 'partial', 'Partly verified'], ['needs-review', 'partial', 'Partly verified'],
    ['unverified', 'unverified', 'Not verified'], ['notApplicable', 'notApplicable', 'Not applicable'], ['not-applicable', 'notApplicable', 'Not applicable'],
  ]) {
    const html = UI.statusBadgeHtml(status);
    assert.match(html, new RegExp(`class="reqs__badge reqs__badge--${key}"`), status);
    assert.match(html, new RegExp(`role="img" aria-label="Verification status: ${label}"`), status);
    assert.match(html, new RegExp(`>${label}</span>$`), status);
  }
  assert.match(UI.statusBadgeHtml('something-else'), /reqs__badge--unverified/);
});

test('"verified" is never shown without a source', () => {
  assert.match(UI.statusBadgeHtml('verified', { hasSource: false }), />Not verified</);
  assert.match(UI.statusBadgeHtml('partial', { hasSource: false }), />Not verified</);
});

test('a source link opens in a new tab, says so, and renders only for http(s) URLs', () => {
  const html = UI.sourceLinkHtml({ url: 'https://www.example.ac.uk/law', label: 'Law LLB (2027 entry)' });
  assert.match(html, /^<a class="reqs__link" href="https:\/\/www\.example\.ac\.uk\/law" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /aria-label="Law LLB \(2027 entry\) \(opens in a new tab\)"/);
  assert.match(html, />Law LLB \(2027 entry\)<\/a>$/);
  const short = UI.sourceLinkHtml({ url: 'https://www.example.ac.uk/law', label: 'Law LLB' }, { short: true });
  assert.match(short, /aria-label="Source: Law LLB \(opens in a new tab\)"/);
  assert.match(short, />Source<\/a>$/);
  assert.match(UI.sourceLinkHtml({ url: 'https://x.example/a', type: 'secondary' }), /secondary source, opens in a new tab/);
  assert.equal(UI.sourceLinkHtml({ url: 'javascript:alert(1)' }), '');
  assert.equal(UI.sourceLinkHtml(null), '');
});

test('the last-checked date is a <time> with its ISO date; no date says "Not yet checked"', () => {
  assert.equal(UI.lastCheckedHtml('2026-10-19'), '<span class="reqs__date" data-last-checked>Last checked <time datetime="2026-10-19">19 Oct 2026</time></span>');
  assert.equal(UI.lastCheckedHtml(null), '<span class="reqs__date" data-last-checked>Not yet checked</span>');
  assert.match(UI.lastCheckedHtml('2026-10-19', { prefix: '' }), /data-last-checked><time/);
});

test('"What this means" is a native disclosure explaining the status', () => {
  const one = UI.whatThisMeansHtml('partial');
  assert.match(one, /^<details class="card-uni-info" data-what-this-means><summary>What this means<\/summary>/);
  assert.match(one, /part of it could not be confirmed/);
  const all = UI.whatThisMeansHtml();
  for (const label of ['Verified', 'Partly verified', 'Not verified', 'Not applicable']) assert.match(all, new RegExp(`<strong>${label}:</strong>`));
});

test('the recommendation label reads "Recommendation, not a requirement", with an optional basis link', () => {
  assert.match(UI.recommendationLabelHtml(), /data-recommendation><span class="card-ib-chip">Recommendation, not a requirement<\/span><\/span>$/);
  const withBasis = UI.recommendationLabelHtml({ basis: { url: 'https://usealtiora.com/how-altiora-works.html#suggestions', label: 'How Altiora suggests this' } });
  assert.match(withBasis, /How Altiora suggests this<\/a>/);
});

test('insufficient data is said, never filled in', () => {
  assert.equal(UI.insufficientDataHtml(), '<span class="reqs__text--muted" data-insufficient-data>Insufficient verified data</span>');
});

test('checkStatusHtml: glyph and text for each comparison status, never colour alone', () => {
  for (const [status, label] of [['met', 'Met'], ['not-met', 'Not met'], ['at-risk', 'At risk'], ['insufficient-data', 'Insufficient data']]) {
    const html = UI.checkStatusHtml(status);
    assert.match(html, new RegExp(`data-check-status="${status}"`));
    assert.match(html, new RegExp(`aria-label="Your profile: ${label}"`));
    assert.match(html, new RegExp(`<span aria-hidden="true">[^<]+</span> ${label}</span>$`));
  }
  assert.match(UI.checkStatusHtml('likely'), /data-check-status="insufficient-data"/);
  // An indicative level is reached or not. It is never a requirement that is "Met" or "Not met".
  const one = { levels: [{ met: false }] }, some = { levels: [{ met: true }, { met: false }] };
  assert.match(UI.checkStatusHtml('not-met', one), />!<\/span> Below the indicative level</);
  assert.doesNotMatch(UI.checkStatusHtml('not-met', one), /✕|Not met|verdict--reach/);
  assert.match(UI.checkStatusHtml('met', { levels: [{ met: true }] }), /Reaches the indicative level/);
  assert.match(UI.checkStatusHtml('met', some), /Reaches the lowest indicative level/);
});
