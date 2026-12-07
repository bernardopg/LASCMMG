/**
 * ESLint configuration for LASCMMG project
 *
 * Covers the backend, the scripts and the root config files. The frontend has
 * its own configuration in frontend-react/eslint.config.js.
 *
 * O projeto não tem código TypeScript, então usa só o parser padrão.
 */

import eslint from '@eslint/js';
import nPlugin from 'eslint-plugin-n';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import securityPlugin from 'eslint-plugin-security';
import globals from 'globals';

export default [
  // Global ignores - files and directories to exclude from linting
  {
    ignores: ['node_modules/', '*.json', 'tournaments/', 'temp/', 'frontend-react/'],
  },

  eslint.configs.recommended,

  // Backend Node.js files (CommonJS format)
  {
    files: ['backend/**/*.js', 'scripts/**/*.js', '*.config.js'],
    plugins: {
      security: securityPlugin,
      n: nPlugin,
    },
    languageOptions: {
      globals: { ...globals.node },
      sourceType: 'commonjs',
      ecmaVersion: 'latest',
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': 'warn',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'security/detect-object-injection': 'warn',
      'security/detect-non-literal-regexp': 'warn',
      'security/detect-unsafe-regex': 'warn',
      'security/detect-buffer-noassert': 'error',
      'n/no-deprecated-api': 'warn',
    },
  },

  // Root .mjs config files (ES modules)
  {
    files: ['eslint.config.mjs', 'vitest.config.mjs'],
    languageOptions: {
      globals: { ...globals.node },
      sourceType: 'module',
      ecmaVersion: 'latest',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  },

  // Backend test files (using Vitest/Jest syntax)
  {
    files: ['backend/tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.es2021 },
      sourceType: 'module',
      ecmaVersion: 'latest',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  },

  eslintPluginPrettierRecommended,

  // Global prettier configuration
  {
    rules: {
      'prettier/prettier': [
        'error',
        {
          endOfLine: 'auto',
          singleQuote: true,
          trailingComma: 'es5',
          printWidth: 100,
          tabWidth: 2,
        },
      ],
    },
  },
];
