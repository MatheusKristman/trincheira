# Tarefas: Fundação do projeto

**Spec:** 000-fundacao
**Status:** Concluído
**Design:** ./design.md

> Cada tarefa deve caber em uma sessão curta, deixar o projeto compilando e ter verificação clara.
> Ao fim de cada tarefa, `npm test` e os comandos de checagem existentes até ali devem passar.

**Pré-requisito recomendado:** Node 26 instalado (`nvm install 26 && nvm use`). Com o Node 24, tudo
funciona, mas o `npm install` mostra o aviso de versão (que é justamente o que a T1 verifica).

- [x] **T1. Esqueleto do monorepo e formatação**
  - O que fazer:
    - `package.json` raiz: `private`, `type: module`, `workspaces: ["shared"]` (o `client` entra na
      T6), `engines.node: ">=26 <27"`, scripts `format` e `format:check`, Prettier como
      devDependency.
    - `.nvmrc` com `26`.
    - `tsconfig.base.json` com as opções do design.
    - `.prettierrc.json` e `.prettierignore`.
  - Verificação:
    - `npm install` roda sem erro e gera o `package-lock.json`.
    - Com Node 24, o `npm install` mostra o aviso `EBADENGINE`; com Node 26, não mostra.
    - `npm run format:check` passa.
    - Um `.json` mal formatado faz o `format:check` falhar citando o arquivo, e o `npm run format`
      corrige.
    - Os arquivos de `docs/` não são tocados.
  - Requisitos: R1.1, R1.6, R2.1, R2.2

- [x] **T2. Pacote shared com constantes e Vitest**
  - O que fazer:
    - `shared/package.json` (`@trincheira/shared`, `exports` → `./src/index.ts`, script `typecheck`).
    - `shared/tsconfig.json` (só `src`, sem testes, `types: []`) e `shared/tsconfig.test.json`.
    - `shared/src/constants.ts` (`FIXED_DT`, `TICK_RATE`, `GAME_WIDTH`, `GAME_HEIGHT`) e
      `constants.test.ts`.
    - `shared/src/index.ts`, com imports `.ts`.
    - Root `tsconfig.json` (configs da raiz) e `vitest.config.ts` com o projeto `shared`.
    - Scripts raiz `test` e `typecheck`.
  - Verificação:
    - `npm test` passa.
    - Um teste quebrado de propósito faz `npm test` sair com código diferente de zero.
    - `npm run typecheck` passa.
    - Um `window.alert('x')` temporário em `shared/src/constants.ts` faz o typecheck falhar com
      arquivo e linha (prova de que o shared não tem DOM).
  - Requisitos: R1.3, R3.2, R3.3, RNF (strict, shared sem DOM, testes em shared)

- [x] **T3. RNG com seed e estado serializável**
  - O que fazer:
    - `shared/src/rng.ts` (mulberry32, `createRng`, `restoreRng`, `Rng`, `RngState`), conforme o design.
    - Exportar pelo `index.ts`.
    - `shared/src/rng.test.ts` com todos os casos da estratégia de testes. Os valores de referência
      da seed 42 são gerados uma vez e congelados no teste, com o comentário de aviso.
  - Verificação:
    - `npm test` passa, cobrindo R5.1 a R5.7, as bordas de `restoreRng`/seed e a imutabilidade de
      `getState()`.
    - `npm run typecheck` passa.
  - Requisitos: R5.1, R5.2, R5.3, R5.4, R5.5, R5.6, R5.7

- [x] **T4. ESLint base e script `lint` completo**
  - O que fazer:
    - `eslint.config.js` com os blocos 1 a 4 do design: ignorados; base com `@eslint/js`,
      `typescript-eslint` e `eslint-config-prettier`; globals de `client/**`; globals de Node para a
      raiz e `tooling/**`. Incluir `reportUnusedDisableDirectives: 'error'`.
    - Scripts `lint:eslint` e `lint` (ESLint → typecheck → format:check).
  - Verificação:
    - `npm run lint` passa no projeto.
    - Uma variável não usada em `shared/` faz o lint falhar com arquivo e linha.
    - Um erro de tipo faz o lint falhar com arquivo e linha.
    - Um arquivo mal formatado faz o lint falhar citando o arquivo.
    - Nos três casos, a saída tem código diferente de zero.
  - Requisitos: R1.4, R1.5

- [x] **T5. Regras de determinismo do shared e teste das regras**
  - O que fazer:
    - Bloco 5 do `eslint.config.js` para `shared/**`, cobrindo src e testes, com as mensagens do
      design: `no-restricted-imports` (Phaser, Colyseus, módulos nativos do Node),
      `no-restricted-globals` (DOM, `Date`, `performance`, timers, `crypto`, `process`) e
      `no-restricted-properties` (`Math.random`).
    - `@eslint-community/eslint-comments/no-restricted-disable` para as regras acima.
    - Bloco `shared-determinism-exceptions` com `files: []` e um comentário explicando a regra.
    - `tooling/eslint-rules.test.ts` usando a API do ESLint.
    - Incluir `tooling` no `vitest.config.ts` e no `tsconfig.json` da raiz.
  - Verificação:
    - `npm test` passa, e o teste das regras confirma cada trecho proibido do design em
      `shared/src/x.ts` e em `shared/src/x.test.ts`, cada um com a mensagem esperada.
    - O teste confirma que o `eslint-disable` em `shared/` é reportado.
    - O teste confirma que `window` e `Math.random()` em `client/src/x.ts` **não** geram erro.
    - `npm run lint` passa.
  - Requisitos: R4.1, R4.2, R4.3, R4.4, R4.5

- [x] **T6. Cliente Vite + Phaser**
  - O que fazer:
    - Adicionar `client` aos workspaces.
    - `client/package.json` (`@trincheira/client`, depende de `@trincheira/shared`, scripts `dev` e
      `typecheck`), `client/tsconfig.json`, `vite.config.ts` e `index.html`.
    - `src/main.ts` com escala FIT e CENTER_BOTH.
    - `src/scenes/BootScene.ts` exibindo `GAME_WIDTH`x`GAME_HEIGHT`, `TICK_RATE` e
      `createRng(42).next()`.
    - Script raiz `dev`.
  - Verificação:
    - `npm install`, `npm test` e `npm run lint` passam.
    - **Manual:**
      - `npm run dev` abre a cena 1280x720 centralizada no navegador.
      - Redimensionar a janela mantém a proporção.
      - O valor `RNG(42)` exibido é igual ao primeiro valor de referência do `rng.test.ts`.
      - Editar o texto da cena recarrega a página sozinho.
      - Tudo isso funciona com o Docker/banco desligado.
  - Requisitos: R1.2, R1.7, R3.1, R5.3 (no navegador), R6.1, R6.2, R6.3, RNF (navegadores)

- [x] **T7. Hooks de pré-commit**
  - O que fazer (revisado: script próprio em vez de Husky, ver design):
    - `tooling/install-hooks.ts` com `installHooks()` e script `prepare` rodando o arquivo.
    - `tooling/install-hooks.test.ts` com repositórios git temporários.
    - lint-staged como devDependency e configuração no `package.json`, só checando, conforme o
      design.
  - Verificação:
    - `npm test` passa, cobrindo: instalação em repositório git, hook executável e com marcador,
      reinstalação idempotente, `pre-commit` de outra origem preservado e diretório sem git
      terminando sem erro.
    - Depois de `npm install`, existe `.git/hooks/pre-commit` e o `core.hooksPath` não foi alterado.
    - Um commit com `.ts` mal formatado ou com erro de lint é bloqueado e mostra o problema.
    - Um commit limpo passa.
    - Uma cópia do projeto sem `.git` (`git archive` em pasta temporária) roda o `prepare` sem erro.
  - Requisitos: R7.1, R7.2, R7.3, R7.4

- [x] **T8. CI no GitHub Actions**
  - O que fazer:
    - `.github/workflows/ci.yml` conforme o design: push e pull_request, `concurrency`,
      `setup-node` com `node-version-file: .nvmrc` e cache npm, `npm ci`,
      `npm run lint`, `npm test`. Sem serviço de banco.
  - Verificação:
    - `npm run format:check` passa, porque o YAML também é formatado.
    - Depois do push (feito pelo usuário ou com autorização dele), a execução na aba Actions fica
      verde e usa o Node 26.
    - Um teste quebrado num branch de teste deixa a execução vermelha. Depois, o branch é descartado.
  - Requisitos: R8.1, R8.2, R8.3, R8.4

- [x] **T9. PostgreSQL local com Docker Compose**
  - O que fazer:
    - `compose.yaml` conforme o design: `postgres:19`, variáveis com padrão, volume `pgdata` em
      `/var/lib/postgresql` e healthcheck.
    - `.env.example`.
    - Scripts `db:up`, `db:down`, `db:reset` e `db:logs`.
  - Verificação:
    - `npm run db:up` sobe o banco e espera ficar saudável.
    - `docker compose exec db psql -U trincheira -c 'select version()'` mostra a versão 19.
    - Criar uma tabela, rodar `db:down` e depois `db:up`: a tabela continua lá.
    - `db:reset` seguido de `db:up` mostra o banco vazio.
    - Com `.env` definindo outra porta, o banco sobe nela.
    - Com a porta ocupada (outro contêiner na 5432), `db:up` falha citando a porta.
    - `git status` não lista o `.env`.
    - `npm test` e `npm run lint` continuam passando com o banco desligado.
  - Requisitos: R9.1, R9.2, R9.3, R9.4, R9.5, R9.6, R9.7

- [x] **T10. README e checagem final**
  - O que fazer:
    - Atualizar o `README.md` com pré-requisitos (Node 26 via `.nvmrc`, Docker com Compose), a tabela
      de comandos e a seção do banco (copiar o `.env.example`, trocar a porta se estiver ocupada).
    - Manter a seção sobre o fluxo com o Claude Code.
  - Verificação:
    - Seguindo só o README, numa cópia limpa (`git clone` em pasta temporária), dá para rodar
      `npm install`, `npm test`, `npm run lint` e `npm run dev`.
    - `npm test` e `npm run lint` levam menos de 30 s cada (medir com `time`).
  - Requisitos: R10.1, RNF (< 30 s, Linux/WSL2)

## Cobertura dos critérios de aceite

| Requisito | Tarefas |
|---|---|
| R1.1 | T1 |
| R1.2 | T6 |
| R1.3 | T2 |
| R1.4, R1.5 | T4 |
| R1.6 | T1 |
| R1.7 | T6, T9 |
| R2.1, R2.2 | T1 (a CI lê o `.nvmrc` na T8) |
| R3.1 | T6 |
| R3.2, R3.3 | T2 |
| R4.1–R4.5 | T5 |
| R5.1–R5.7 | T3 (R5.3 no navegador: T6) |
| R6.1–R6.3 | T6 |
| R7.1–R7.4 | T7 |
| R8.1–R8.4 | T8 |
| R9.1–R9.7 | T9 |
| R10.1 | T10 |
| RNF strict / sem DOM / testes em shared | T2, T3 |
| RNF < 30 s, Linux/WSL2 | T10 |
| RNF navegadores-alvo | T6 |
| RNF sem segredos | T9 |

**RNF não verificado nesta spec:** macOS, por falta de máquina para testar. Todas as ferramentas
escolhidas são multiplataforma.
