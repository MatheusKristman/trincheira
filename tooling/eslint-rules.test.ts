// Garante que as regras de determinismo do eslint.config.js reprovam o que devem em shared/
// e não afetam o cliente (R4.1 a R4.5). Usa a API do ESLint com arquivos fictícios.
import { ESLint, type Linter } from 'eslint';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: repoRoot });

async function lint(relativePath: string, code: string): Promise<Linter.LintMessage[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(repoRoot, relativePath) });
  if (!result) throw new Error('ESLint não retornou resultado');
  return result.messages;
}

const PLATFORM = 'não pode depender de plataforma';
const RANDOM = 'Use createRng(seed)';
const TIME = 'Use o passo fixo FIXED_DT';

// [descrição, trecho proibido, regra esperada, trecho da mensagem esperada]
const forbidden: Array<[string, string, string, string]> = [
  [
    'import de phaser',
    "import Phaser from 'phaser';\nexport { Phaser };",
    'no-restricted-imports',
    PLATFORM,
  ],
  [
    'import de @colyseus/schema',
    "import { Schema } from '@colyseus/schema';\nexport { Schema };",
    'no-restricted-imports',
    PLATFORM,
  ],
  [
    'import de colyseus',
    "import * as c from 'colyseus';\nexport { c };",
    'no-restricted-imports',
    PLATFORM,
  ],
  [
    'import de node:fs',
    "import fs from 'node:fs';\nexport { fs };",
    'no-restricted-imports',
    PLATFORM,
  ],
  [
    'import de fs sem prefixo',
    "import fs from 'fs';\nexport { fs };",
    'no-restricted-imports',
    PLATFORM,
  ],
  ['window', 'export const w = window;', 'no-restricted-globals', PLATFORM],
  ['document.body', 'export const b = document.body;', 'no-restricted-globals', PLATFORM],
  ['requestAnimationFrame', 'requestAnimationFrame(() => {});', 'no-restricted-globals', PLATFORM],
  ['Math.random()', 'export const r = Math.random();', 'no-restricted-properties', RANDOM],
  ['Date.now()', 'export const t = Date.now();', 'no-restricted-globals', TIME],
  ['new Date()', 'export const d = new Date();', 'no-restricted-globals', TIME],
  ['performance.now()', 'export const p = performance.now();', 'no-restricted-globals', TIME],
  ['setTimeout', 'setTimeout(() => {}, 10);', 'no-restricted-globals', TIME],
  ['setInterval', 'setInterval(() => {}, 10);', 'no-restricted-globals', TIME],
];

describe('regras de determinismo em shared/', () => {
  for (const file of ['shared/src/fixture.ts', 'shared/src/fixture.test.ts']) {
    describe(file, () => {
      it.each(forbidden)('reprova %s', async (_label, code, ruleId, message) => {
        const messages = await lint(file, code);
        const match = messages.find((m) => m.ruleId === ruleId);
        expect(match, JSON.stringify(messages)).toBeDefined();
        expect(match?.severity).toBe(2);
        expect(match?.message).toContain(message);
      });
    });
  }

  it('reprova eslint-disable das regras de determinismo (R4.5)', async () => {
    const code = '// eslint-disable-next-line no-restricted-globals\nexport const w = window;';
    const messages = await lint('shared/src/fixture.ts', code);
    expect(messages.map((m) => m.ruleId)).toContain(
      '@eslint-community/eslint-comments/no-restricted-disable',
    );
  });

  it('aceita código determinístico', async () => {
    const code = "import { createRng } from './rng.ts';\nexport const v = createRng(1).next();";
    expect(await lint('shared/src/fixture.ts', code)).toEqual([]);
  });
});

describe('fora de shared/', () => {
  it('não restringe window nem Math.random() no cliente', async () => {
    const code = 'export const w = window;\nexport const r = Math.random();';
    expect(await lint('client/src/fixture.ts', code)).toEqual([]);
  });
});

describe('matemática determinística em shared/ (ADR-003)', () => {
  const INEXACT = 'ADR-003';
  const inexactFunctions = [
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

  it.each(inexactFunctions)('reprova Math.%s em shared/', async (fn) => {
    const messages = await lint('shared/src/fixture.ts', `export const v = Math.${fn}(1, 2);`);
    const match = messages.find((m) => m.ruleId === 'no-restricted-properties');
    expect(match, JSON.stringify(messages)).toBeDefined();
    expect(match?.message).toContain(INEXACT);
  });

  it.each([
    ['**', 'export const v = 2 ** 3;'],
    ['**=', 'let v = 2;\nv **= 3;\nexport { v };'],
  ])('reprova o operador %s em shared/', async (_op, code) => {
    const messages = await lint('shared/src/fixture.test.ts', code);
    const match = messages.find((m) => m.ruleId === 'no-restricted-syntax');
    expect(match, JSON.stringify(messages)).toBeDefined();
    expect(match?.message).toContain(INEXACT);
  });

  it('permite as operações exatas em shared/', async () => {
    const code = [
      'export const a = Math.sqrt(2) + Math.floor(1.5) + Math.ceil(1.5) + Math.round(1.5);',
      'export const b = Math.imul(3, 4) + Math.abs(-1) + Math.min(1, 2) + Math.max(1, 2);',
      'export const c = Math.trunc(1.5) + Math.sign(-2) + Math.fround(0.1) + Math.clz32(1);',
    ].join('\n');
    expect(await lint('shared/src/fixture.ts', code)).toEqual([]);
  });

  it('não restringe Math.sin nem ** no cliente', async () => {
    const code = 'export const v = Math.sin(1) + 2 ** 3;';
    expect(await lint('client/src/fixture.ts', code)).toEqual([]);
  });
});

describe('exceção declarada para arquivos .bench.ts', () => {
  it('permite performance.now() em shared/**/*.bench.ts', async () => {
    const code = 'export const t = performance.now();';
    expect(await lint('shared/src/fixture.bench.ts', code)).toEqual([]);
  });

  it('continua reprovando performance.now() fora de .bench.ts', async () => {
    const messages = await lint('shared/src/fixture.ts', 'export const t = performance.now();');
    expect(messages.map((m) => m.ruleId)).toContain('no-restricted-globals');
  });

  it('não libera Math.random nem funções inexatas em .bench.ts', async () => {
    const code = 'export const r = Math.random() + Math.sin(1);';
    const messages = await lint('shared/src/fixture.bench.ts', code);
    expect(messages.filter((m) => m.ruleId === 'no-restricted-properties')).toHaveLength(2);
  });
});

describe('exceção declarada para o teste da trigonometria (spec 003)', () => {
  const code = 'export const v = Math.sin(1) + Math.cos(1);';

  it('permite Math.sin/Math.cos em shared/src/math/trig.test.ts', async () => {
    expect(await lint('shared/src/math/trig.test.ts', code)).toEqual([]);
  });

  it('continua reprovando Math.sin/Math.cos no próprio trig.ts e em outros testes', async () => {
    for (const file of ['shared/src/math/trig.ts', 'shared/src/math/other.test.ts']) {
      const messages = await lint(file, code);
      expect(messages.filter((m) => m.ruleId === 'no-restricted-properties')).toHaveLength(2);
    }
  });

  it('continua reprovando ** no teste da trigonometria', async () => {
    const messages = await lint('shared/src/math/trig.test.ts', 'export const v = 2 ** 3;');
    expect(messages.map((m) => m.ruleId)).toContain('no-restricted-syntax');
  });
});
