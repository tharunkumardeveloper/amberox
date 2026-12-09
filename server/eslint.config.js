import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', '.scratch'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['info', 'warn', 'error'] }],
      eqeqeq: ['error', 'always'],
      // Keep functions small and readable: one job each.
      complexity: ['error', 8],
      'max-lines-per-function': ['error', { max: 30, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 3],
      'max-params': ['error', 3],
      'max-nested-callbacks': ['error', 3],
      'sonarjs/cognitive-complexity': ['error', 10],
    },
  },
  {
    files: ['tests/**'],
    rules: { 'max-lines-per-function': 'off', 'max-lines': 'off', 'max-nested-callbacks': 'off', 'sonarjs/no-duplicate-string': 'off' },
  },
  {
    // The benchmark is a one-off measurement script, not shipped code.
    files: ['scripts/**'],
    rules: { 'max-lines-per-function': 'off', 'sonarjs/no-nested-conditional': 'off', 'sonarjs/no-nested-template-literals': 'off' },
  },
);
