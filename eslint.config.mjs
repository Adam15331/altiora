// ESLint (flat config). Lints the modules added for the requirements data
// model, the Node tooling and the tests. state.js predates any linter: it gets
// one rule, that every name it uses exists. The large data/*.js files
// are syntax-checked by scripts/check-syntax.mjs instead.
import js from '@eslint/js';
import globals from 'globals';

const OLDER = ['state.js'];
export default [
  {
    ignores: ['node_modules/**', 'fields/**', 'courses/**', 'universities/**', 'data/*.js', 'scripts/check-links.mjs'],
  },
  { ...js.configs.recommended, ignores: OLDER },
  {
    files: OLDER,
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: { 'no-undef': 'error' },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
  },
  {
    // Classic browser scripts that also export for Node.
    files: ['first-questions.js', 'requirement-records.js', 'trust-ui.js', 'requirements-view.js', 'statement-review.js', 'calendar-export.js', 'interview-view.js', 'ib-hl.js', 'grade-scales.js', 'target-comparison.js', 'course-assessment.js', 'lifecycle.js', 'outcomes.js', 'deadlines.js', 'timeline.js', 'roadmap.js', 'progress.js', 'activities.js', 'projects.js', 'counsel.js', 'plan-steps.js', 'context-schema.js', 'shared-context.js', 'feature-flags.js', 'data/requirements/*.js', 'data/deadlines/*.js', 'data/fields.js', 'data/school-guidance.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, module: 'writable' } },
  },
  {
    // The screens of app.html: browser only. Each names what it uses from the other scripts in a global comment.
    files: ['main.js', 'tools.js', 'advisor.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    // Small browser-only scripts (moved out of inline <script> blocks for the Content-Security-Policy).
    files: ['boot.js', 'resume.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    // Playwright scripts: code passed to page.evaluate runs in the browser.
    files: ['scripts/verify-pass/matching/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    ignores: OLDER,
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
];
