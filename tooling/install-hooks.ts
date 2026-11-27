// Instala o hook de pré-commit do projeto em <git-common-dir>/hooks/pre-commit.
// Roda no `npm install` (script `prepare`). Ver docs/specs/000-fundacao/design.md, "Pré-commit".
//
// Por que não Husky: ele troca o core.hooksPath do repositório, o que anula hooks globais do
// desenvolvedor. Gravar em .git/hooks (o lugar padrão do git) funciona com ou sem hooks globais.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const HOOK_MARKER = '# trincheira:managed-hook';

export const PRE_COMMIT_HOOK = `#!/bin/sh
${HOOK_MARKER}
# Gerado por tooling/install-hooks.ts no npm install. Não edite: as mudanças serão sobrescritas.
# Checa lint e formatação dos arquivos staged (R7). Para corrigir a formatação: npm run format.
exec npx --no-install lint-staged
`;

export type InstallStatus =
  'installed' | 'updated' | 'unchanged' | 'skipped-no-git' | 'skipped-foreign-hook';

export interface InstallResult {
  readonly status: InstallStatus;
  readonly hookPath?: string;
  readonly warnings: readonly string[];
}

function git(cwd: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    // Fora de um repositório, sem git instalado ou chave de config ausente.
    return undefined;
  }
}

export function installHooks(cwd: string): InstallResult {
  const warnings: string[] = [];
  const commonDir = git(cwd, ['rev-parse', '--git-common-dir']);
  if (commonDir === undefined) {
    return {
      status: 'skipped-no-git',
      warnings: ['não é um repositório git (ou o git não está instalado); hooks não instalados.'],
    };
  }

  const hooksPathConfig = git(cwd, ['config', '--get', 'core.hooksPath']);
  if (hooksPathConfig) {
    warnings.push(
      `core.hooksPath está definido (${hooksPathConfig}). O hook em .git/hooks só roda se ` +
        'esse diretório repassar a execução para ele.',
    );
  }

  const hooksDir = path.resolve(cwd, commonDir, 'hooks');
  const hookPath = path.join(hooksDir, 'pre-commit');
  mkdirSync(hooksDir, { recursive: true });

  let status: InstallStatus = 'installed';
  if (existsSync(hookPath)) {
    const current = readFileSync(hookPath, 'utf8');
    if (!current.includes(HOOK_MARKER)) {
      warnings.push(
        `${hookPath} já existe e não foi criado por este projeto; foi mantido. ` +
          'Para usar o hook do projeto, apague-o e rode npm install.',
      );
      return { status: 'skipped-foreign-hook', hookPath, warnings };
    }
    status = current === PRE_COMMIT_HOOK ? 'unchanged' : 'updated';
  }

  if (status !== 'unchanged') {
    writeFileSync(hookPath, PRE_COMMIT_HOOK);
  }
  chmodSync(hookPath, 0o755);
  return { status, hookPath, warnings };
}

if (import.meta.main) {
  const result = installHooks(process.cwd());
  for (const warning of result.warnings) {
    console.warn(`[install-hooks] aviso: ${warning}`);
  }
  if (result.hookPath && result.status !== 'skipped-foreign-hook') {
    console.log(`[install-hooks] pre-commit ${result.status}: ${result.hookPath}`);
  }
  // Nunca falha o npm install por causa de hooks (R7.4).
}
