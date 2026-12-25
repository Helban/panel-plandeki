import { defineConfig } from 'eslint/config';
import globals from 'globals';
import js from '@eslint/js';

export default defineConfig([
  { ignores: ['node_modules/', '.cloudflare/', '**/*.ts', 'src/domain/sample-readings.js'] },
  {
    files: ['**/*.js'],
    plugins: { js },
    extends: ['js/recommended'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'no-console': ['error', { allow: ['error'] }],
      eqeqeq: 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      radix: 'error',
      semi: ['error', 'always'],
      'comma-dangle': ['error', 'always-multiline'],
    },
  },
  {
    // The Workers runtime: fetch, Response, crypto, no window.
    files: ['src/**/*.js'],
    ignores: ['src/quote-file/page.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ['public/**/*.js', 'src/quote-file/page.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    // A dictionary, not code: one file per language, however many sentences the pages need.
    files: ['public/js/texts/*.js'],
    rules: { 'max-lines': 'off' },
  },
  {
    files: ['*.config.js', 'vite/**/*.js', 'test/**/*.js', 'scripts/**/*.js', 'eval/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'max-lines-per-function': 'off', 'no-console': 'off' },
  },
  {
    // Callbacks handed to page.evaluate run in the browser.
    files: ['test/browser/**/*.js', 'scripts/weekly-check.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
]);
