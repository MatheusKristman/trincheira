import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HOOK_MARKER, PRE_COMMIT_HOOK, installHooks } from './install-hooks.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'trincheira-hooks-'));
  tempDirs.push(dir);
  return dir;
}

function makeGitRepo(): string {
  const dir = makeTempDir();
  execFileSync('git', ['init', '--quiet'], { cwd: dir });
  return dir;
}

const hookFile = (repo: string) => path.join(repo, '.git', 'hooks', 'pre-commit');

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('installHooks', () => {
  it('instala um pre-commit executável com o marcador num repositório git (R7.3)', () => {
    const repo = makeGitRepo();
    const result = installHooks(repo);

    expect(result.status).toBe('installed');
    expect(result.hookPath).toBe(hookFile(repo));
    const content = readFileSync(hookFile(repo), 'utf8');
    expect(content).toBe(PRE_COMMIT_HOOK);
    expect(content).toContain(HOOK_MARKER);
    expect(content).toContain('lint-staged');
    expect(statSync(hookFile(repo)).mode & 0o111).not.toBe(0);
  });

  it('funciona a partir de um subdiretório do repositório', () => {
    const repo = makeGitRepo();
    const sub = path.join(repo, 'shared');
    mkdirSync(sub);
    expect(installHooks(sub).hookPath).toBe(hookFile(repo));
  });

  it('é idempotente', () => {
    const repo = makeGitRepo();
    installHooks(repo);
    expect(installHooks(repo).status).toBe('unchanged');
    expect(readFileSync(hookFile(repo), 'utf8')).toBe(PRE_COMMIT_HOOK);
  });

  it('atualiza um hook antigo gerado pelo projeto', () => {
    const repo = makeGitRepo();
    installHooks(repo);
    writeFileSync(hookFile(repo), `#!/bin/sh\n${HOOK_MARKER}\necho versão antiga\n`);
    expect(installHooks(repo).status).toBe('updated');
    expect(readFileSync(hookFile(repo), 'utf8')).toBe(PRE_COMMIT_HOOK);
  });

  it('preserva um pre-commit de outra origem e avisa', () => {
    const repo = makeGitRepo();
    const foreign = '#!/bin/sh\necho meu hook\n';
    installHooks(repo);
    writeFileSync(hookFile(repo), foreign);

    const result = installHooks(repo);
    expect(result.status).toBe('skipped-foreign-hook');
    expect(result.warnings.join('\n')).toContain('já existe');
    expect(readFileSync(hookFile(repo), 'utf8')).toBe(foreign);
  });

  it('avisa quando core.hooksPath está configurado', () => {
    const repo = makeGitRepo();
    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: repo });
    const result = installHooks(repo);
    expect(result.status).toBe('installed');
    expect(result.warnings.join('\n')).toContain('core.hooksPath');
  });

  it('não falha fora de um repositório git (R7.4)', () => {
    const dir = makeTempDir();
    const result = installHooks(dir);
    expect(result.status).toBe('skipped-no-git');
    expect(result.hookPath).toBeUndefined();
  });
});
