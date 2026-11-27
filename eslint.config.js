// Configuração única do ESLint (flat config) para todo o monorepo.
// As regras de determinismo de shared/ entram na T5 (ver docs/specs/000-fundacao/design.md).
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  // 1. Arquivos ignorados.
  {
    name: 'ignores',
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
  },

  // 2. Base para todo .ts/.js. O Prettier cuida da formatação; aqui só desligamos o que conflita.
  {
    name: 'base',
    files: ['**/*.{ts,js}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, prettier],
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
  },

  // 3. Cliente: roda no navegador.
  {
    name: 'client',
    files: ['client/**/*.{ts,js}'],
    languageOptions: {
      globals: globals.browser,
    },
  },

  // 4. Arquivos de configuração da raiz e tooling/: rodam no Node.
  {
    name: 'node-tooling',
    files: ['*.{ts,js}', 'tooling/**/*.{ts,js}'],
    languageOptions: {
      globals: globals.node,
    },
  },
]);
