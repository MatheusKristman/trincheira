// Configuração única do ESLint (flat config) para todo o monorepo.
// Ver docs/specs/000-fundacao/design.md, seção "ESLint".
import js from '@eslint/js';
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import { builtinModules } from 'node:module';
import tseslint from 'typescript-eslint';

const PLATFORM_MESSAGE =
  'shared/ não pode depender de plataforma (Phaser, Colyseus, navegador ou Node): ' +
  'ele roda igual no cliente e no servidor.';
const RANDOM_MESSAGE =
  'Math.random() não é determinístico. Use createRng(seed) de shared/src/rng.ts.';
const TIME_MESSAGE =
  'shared/ é determinístico: não leia o relógio nem agende por tempo real. ' +
  'Use o passo fixo FIXED_DT.';

const browserGlobals = [
  'window',
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'fetch',
  'requestAnimationFrame',
  'cancelAnimationFrame',
];
const timeAndEntropyGlobals = [
  'Date',
  'performance',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'queueMicrotask',
  'crypto',
  'process',
];
const nodeBuiltins = builtinModules.filter((name) => !name.startsWith('_'));

// Regras de determinismo e pureza de shared/. Também valem para os testes (R4.5).
const determinismRules = {
  'no-restricted-imports': [
    'error',
    {
      paths: ['phaser', 'colyseus', 'colyseus.js', ...nodeBuiltins].map((name) => ({
        name,
        message: PLATFORM_MESSAGE,
      })),
      patterns: [{ group: ['phaser/*', '@colyseus/*', 'node:*'], message: PLATFORM_MESSAGE }],
    },
  ],
  'no-restricted-globals': [
    'error',
    ...browserGlobals.map((name) => ({ name, message: PLATFORM_MESSAGE })),
    ...timeAndEntropyGlobals.map((name) => ({ name, message: TIME_MESSAGE })),
  ],
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: RANDOM_MESSAGE },
  ],
};

// Exceções às regras de determinismo (R4.5). Este é o ÚNICO lugar para abri-las:
// comentários eslint-disable dessas regras em shared/ são bloqueados.
// Cada exceção precisa de um motivo, por exemplo:
//   { files: ['shared/src/foo.bench.ts'], rules: ['no-restricted-globals'], reason: '...' }
const sharedDeterminismExceptions = [];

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

  // 5. shared/ (código e testes): determinismo e pureza (R4.1 a R4.5).
  {
    name: 'shared-determinism',
    files: ['shared/**/*.{ts,js}'],
    plugins: { '@eslint-community/eslint-comments': eslintComments },
    rules: {
      ...determinismRules,
      '@eslint-community/eslint-comments/no-restricted-disable': [
        'error',
        ...Object.keys(determinismRules),
      ],
    },
  },

  // 6. Exceções declaradas acima (o ESLint não aceita bloco com `files` vazio).
  ...sharedDeterminismExceptions.map(({ files, rules }) => ({
    name: 'shared-determinism-exceptions',
    files,
    rules: Object.fromEntries(rules.map((rule) => [rule, 'off'])),
  })),
]);
