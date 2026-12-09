// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * Import boundaries (test PL2): `core` is pure logic and must work on every platform
 * (web, desktop, later mobile). It may not import UI, platform code, or any browser/Tauri/Node API.
 */
const coreBoundary = {
  patterns: [
    { group: ['@felt/ui', '@felt/ui/*'], message: 'core must not import ui.' },
    { group: ['@felt/platform', '@felt/platform/*'], message: 'core must not import platform.' },
    { group: ['@felt/web', '@felt/web/*'], message: 'core must not import apps.' },
    { group: ['react', 'react-dom', 'react/*', 'react-dom/*'], message: 'core has no UI code.' },
    { group: ['node:*', '@tauri-apps/*'], message: 'core must stay platform independent.' },
  ],
};

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', '**/.turbo/**', 'reference/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', coreBoundary] },
  },
  {
    files: ['packages/ui/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@felt/platform/*'],
              message: 'ui talks to platform only via its public interfaces.',
            },
          ],
        },
      ],
    },
  },
);
