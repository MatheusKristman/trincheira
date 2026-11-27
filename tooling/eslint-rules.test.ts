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
