import js from '@eslint/js'
import pluginReact from '@eslint-react/eslint-plugin'
import { defineConfig } from 'eslint/config'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import pluginImportX from 'eslint-plugin-import-x'
import pluginJSXA11y from 'eslint-plugin-jsx-a11y-x'
import pluginReactHooks from 'eslint-plugin-react-hooks'
import pluginTSDoc from 'eslint-plugin-tsdoc'
import pluginUnicorn from 'eslint-plugin-unicorn'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const reactFiles = ['src/**/*.{jsx,tsx}']

export default defineConfig([
  {
    ignores: [
      '.pnp.*',
      '.yarn/',
      'conf/',
      'coverage/',
      'dist/',
      // A hand-written browser script, outside the TypeScript project
      'example/',
    ],
  },
  js.configs.recommended,
  pluginUnicorn.configs.recommended,
  pluginImportX.flatConfigs.typescript,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { tsdoc: pluginTSDoc },
    settings: {
      // Yarn PnP keeps packages under .yarn/ in this directory
      'import-x/external-module-folders': ['node_modules', '.yarn'],
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      curly: 'warn',
      'no-console': ['warn', { allow: ['error', 'warn', 'debug'] }],
      'no-else-return': ['error', { allowElseIf: false }],
      'object-shorthand': 'warn',
      'prefer-destructuring': 'warn',
      'prefer-template': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/restrict-template-expressions': [
        'warn',
        { allowNumber: true },
      ],
      '@typescript-eslint/return-await': 'error',
      'import-x/export': 'error',
      'import-x/no-duplicates': ['warn', { 'prefer-inline': true }],
      'import-x/no-extraneous-dependencies': 'error',
      'import-x/no-named-as-default': 'warn',
      'import-x/order': [
        'warn',
        {
          named: true,
          'newlines-between': 'always',
          alphabetize: { order: 'asc' },
          groups: ['builtin', 'external', 'parent', 'sibling'],
        },
      ],
      'tsdoc/syntax': 'warn',
      'unicorn/filename-case': 'off',
      'unicorn/no-null': 'off',
      'unicorn/prefer-module': 'off',
      'unicorn/prevent-abbreviations': 'off',
    },
  },
  { ...pluginReactHooks.configs.flat.recommended, files: reactFiles },
  {
    ...pluginReact.configs['disable-conflict-eslint-plugin-react-hooks'],
    files: reactFiles,
  },
  { ...pluginReact.configs['recommended-typescript'], files: reactFiles },
  { ...pluginJSXA11y.configs.recommended, files: reactFiles },
  { files: ['*.{c,m,}js', '**/*.{c,m,}js'], rules: { 'tsdoc/syntax': 'off' } },
])
