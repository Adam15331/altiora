// ESLint (flat config). Lints the modules added for the requirements data
// model, the Node tooling and the tests. The legacy browser files — main.js
// (8.5k lines), state.js and the large data/*.js files — predate any
// linter; they are syntax-checked by scripts/check-syntax.mjs instead and
// can be brought under ESLint in their own cleanup pass.
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: ['node_modules/**', 'fields/**', 'courses/**', 'universities/**', 'main.js', 'state.js', 'data/*.js', 'scripts/check-links.mjs'],
  },
  js.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
  },
  {
    // Classic browser scripts that also export for Node.
    files: ['first-questions.js', 'requirement-records.js', 'trust-ui.js', 'requirements-view.js', 'statement-review.js', 'calendar-export.js', 'interview-view.js', 'ib-hl.js', 'grade-scales.js', 'target-comparison.js', 'course-assessment.js', 'lifecycle.js', 'outcomes.js', 'deadlines.js', 'timeline.js', 'roadmap.js', 'progress.js', 'activities.js', 'projects.js', 'counsel.js', 'checkin.js', 'context-schema.js', 'shared-context.js', 'proposals.js', 'feature-flags.js', 'data/requirements/*.js', 'data/deadlines/*.js', 'data/opportunities.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, module: 'writable' } },
  },
  {
    // The weekly plan's pages: browser only, on top of main.js's own helpers.
    files: ['guide-ui.js', 'guide-tasks.js', 'guide-progress.js', 'discover.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    // Small browser-only scripts (moved out of inline <script> blocks for the Content-Security-Policy).
    files: ['boot.js', 'about-pill.js', 'resume.js', 'strengths-param.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    // Playwright scripts: code passed to page.evaluate runs in the browser.
    files: ['scripts/verify-pass/matching/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
];
