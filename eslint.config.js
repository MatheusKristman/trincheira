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
const INEXACT_MATH_MESSAGE =
  'Função ou operador com resultado que varia entre motores JavaScript. shared/ só usa ' +
  'operações exatas (ADR-003: docs/decisoes/ADR-003-matematica-deterministica.md).';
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
// Funções Math "aproximadas pela implementação" na especificação ECMAScript (ADR-003).
const inexactMathFunctions = [
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
];
const nodeBuiltins = builtinModules.filter((name) => !name.startsWith('_'));

// Regras de determinismo e pureza de shared/. Também valem para os testes (R4.5 da spec 000)
// e incluem a matemática exata do ADR-003.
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
    ...inexactMathFunctions.map((property) => ({
      object: 'Math',
      property,
      message: INEXACT_MATH_MESSAGE,
    })),
  ],
  'no-restricted-syntax': [
    'error',
    { selector: "BinaryExpression[operator='**']", message: INEXACT_MATH_MESSAGE },
    { selector: "AssignmentExpression[operator='**=']", message: INEXACT_MATH_MESSAGE },
  ],
};

// Exceções às regras de determinismo (R4.5). Este é o ÚNICO lugar para abri-las:
// comentários eslint-disable dessas regras em shared/ são bloqueados.
// Cada exceção precisa de um motivo, por exemplo:
//   { files: ['shared/src/foo.bench.ts'], rules: ['no-restricted-globals'], reason: '...' }
const sharedDeterminismExceptions = [
  {
    files: ['shared/**/*.bench.ts'],
    rules: ['no-restricted-globals'],
    reason: 'Arquivos de medição de desempenho (vitest bench) podem usar performance e timers.',
  },
  {
    files: ['shared/src/math/trig.test.ts'],
    rules: ['no-restricted-properties'],
    reason:
      'O teste da trigonometria determinística compara com Math.sin/Math.cos só para medir a ' +
      'precisão (spec 003, T1). Nada da simulação usa essas funções.',
  },
];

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
