import js from '@eslint/js';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/.next/**',
    '**/next-env.d.ts',
    'apps/api/drizzle/**',
    'fixtures/**',
    'coverage/**',
  ]),
  // Cấu hình của Next.js chỉ áp cho apps/web; đặt trước để parser của typescript-eslint
  // (trong tseslint.configs.recommended bên dưới) được dùng cho file .ts/.tsx
  {
    files: ['apps/web/**/*.{js,mjs,ts,tsx}'],
    extends: [nextCoreWebVitals],
    languageOptions: { globals: globals.browser },
    settings: { next: { rootDir: 'apps/web' } },
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    languageOptions: { globals: globals.node },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
]);
