// @ts-check
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * AGENTS.md §4: app code never reads the system time directly; it uses the injected Clock
 * (src/contracts/time.ts) so debug time travel and tests work.
 * Allowed only in src/core/clock.ts, test files and scripts (see "time-exceptions" below).
 */
const clockHint = 'Use the injected Clock (src/contracts/time.ts) instead (AGENTS.md §4).';
const noDirectDate = [
  {
    selector: 'NewExpression[callee.name="Date"][arguments.length=0]',
    message: `\`new Date()\` reads the system time. ${clockHint}`,
  },
  {
    selector: 'CallExpression[callee.name="Date"]',
    message: `\`Date()\` reads the system time. ${clockHint}`,
  },
  {
    selector: 'MemberExpression[object.name="Date"][property.name="now"]',
    message: `\`Date.now()\` reads the system time. ${clockHint}`,
  },
];

export default defineConfig([
  globalIgnores([
    'dist/',
    'coverage/',
    'test-results/',
    'playwright-report/',
    'blob-report/',
    'android/',
  ]),
  {
    name: 'base',
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    extends: [js.configs.recommended],
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-restricted-syntax': ['error', ...noDirectDate],
    },
  },
  {
    name: 'typescript',
    files: ['**/*.{ts,mts,cts}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    name: 'browser',
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    name: 'service-worker',
    files: ['public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    name: 'node',
    files: ['*.{js,mjs,ts}', 'scripts/**/*.{js,mjs}', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    name: 'time-exceptions',
    files: ['src/core/clock.ts', '**/*.test.{ts,mjs}', 'tests/**', 'scripts/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
]);
