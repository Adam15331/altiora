// ESLint (flat config). Lints the modules added for the requirements data
// model, the Node tooling and the tests. main.js and state.js predate any
// linter: they get one rule, that every name they use exists, so a function
// can't be deleted while something still calls it. The large data/*.js files
// are syntax-checked by scripts/check-syntax.mjs instead.
import js from '@eslint/js';
import globals from 'globals';

const OLDER = ['main.js', 'state.js'];
/** What main.js uses from the other scripts app.html loads. */
const FROM_OTHER_FILES = Object.fromEntries(['AltioraAssessment', 'AltioraCounsel', 'AltioraDeadlines', 'AltioraDiscover', 'AltioraFirst', 'AltioraFlags',
  'AltioraGradeScales', 'AltioraGuide', 'AltioraInterviewData', 'AltioraInterviewView', 'AltioraOfficialDates', 'AltioraProposals', 'AltioraRequirementCycles',
  'AltioraRequirementRecords', 'AltioraRequirementsConfig', 'AltioraRequirementsView', 'AltioraSharedContext', 'AltioraState', 'AltioraStatementReview',
  'AltioraIbHl', 'AltioraTargetComparison', 'AltioraTestSittings', 'AltioraTrustUI', 'admissionTestInfo', 'courses', 'fieldProfiles', 'qualificationMappings',
  'retiredCourses', 'universityProfiles'].map(n => [n, 'readonly']));

export default [
  {
    ignores: ['node_modules/**', 'fields/**', 'courses/**', 'universities/**', 'data/*.js', 'scripts/check-links.mjs'],
  },
  { ...js.configs.recommended, ignores: OLDER },
  {
    files: OLDER,
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, ...FROM_OTHER_FILES } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: { 'no-undef': 'error' },
  },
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
    ignores: OLDER,
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
];
