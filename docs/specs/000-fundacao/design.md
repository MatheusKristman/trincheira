# Design: Fundação do projeto

**Spec:** 000-fundacao
**Status:** Aprovado
**Requisitos:** ./requirements.md
**ADRs relacionados:** ADR-001 (stack), ADR-002 (shared consumido como código-fonte, aceito nesta spec)

## Visão geral

Monorepo com npm workspaces (`shared`, `client`) e ferramentas centralizadas na raiz: um único
ESLint (flat config), Prettier, Vitest com *projects* e um hook de pré-commit próprio com lint-staged. `shared/` é TypeScript
puro, consumido direto do código-fonte, sem build. Ele é escrito só com sintaxe "apagável" e imports
com extensão `.ts`, para rodar sem transformação no Vite, no Vitest e, na spec 005, no Node 26
(ver ADR-002). O determinismo de `shared/` é garantido em duas camadas:

- regras de ESLint restritas a `shared/**`, cobertas por testes automatizados;
- um tsconfig sem tipos de DOM nem de Node.

O RNG é um mulberry32 com estado serializável. Fora do código, a fundação traz a versão do Node
fixada (`.nvmrc` + `engines`), a CI no GitHub Actions e um PostgreSQL 19 local via Docker Compose.

## Arquitetura

```
/
├── package.json            # workspaces, scripts raiz, engines, devDependencies de tooling
├── package-lock.json
├── .nvmrc                  # "26"
├── tsconfig.base.json      # opções comuns a todos os pacotes
├── tsconfig.json           # checagem de tipos dos arquivos da raiz (configs) e de tooling/
├── eslint.config.js        # config flat única; bloco especial para shared/**
├── .prettierrc.json
├── .prettierignore
├── vitest.config.ts        # projects: shared, tooling
├── compose.yaml            # serviço db (PostgreSQL 19)
├── .env.example            # variáveis do banco com valores de desenvolvimento
├── .github/workflows/ci.yml
├── tooling/
│   ├── eslint-rules.test.ts  # garante que as regras de determinismo reprovam o que devem
│   ├── install-hooks.ts      # grava .git/hooks/pre-commit no npm install (script prepare)
│   └── install-hooks.test.ts
├── shared/
│   ├── package.json        # name: @trincheira/shared, exports → ./src/index.ts
│   ├── tsconfig.json       # só src/ (sem testes): lib ES2022, types: []
│   ├── tsconfig.test.json  # testes: inclui tipos do Vitest
│   └── src/
│       ├── index.ts
│       ├── constants.ts
│       ├── constants.test.ts
│       ├── rng.ts
│       └── rng.test.ts
└── client/
    ├── package.json        # name: @trincheira/client, depende de @trincheira/shared
    ├── tsconfig.json       # lib ES2022 + DOM, types: vite/client
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.ts         # cria o Phaser.Game com escala FIT
        └── scenes/
            └── BootScene.ts
```

**Por pacote:**

- **`shared/`**: constantes da simulação e o RNG. Não depende de nenhum pacote em tempo de
  execução. Os imports internos levam extensão `.ts` (`import { createRng } from './rng.ts'`).
- **`client/`**: Vite + Phaser. Importa `@trincheira/shared`, que o npm workspaces liga por symlink
  em `node_modules`; o Vite transpila o `.ts` do shared diretamente.
- **`server/`**: não existe nesta spec. O ADR-002 descreve como ele vai consumir o shared.
- **`tooling/`**: não é um pacote. Guarda só o teste das regras de lint, que roda na raiz porque
  depende da configuração do ESLint da raiz.
- **Infraestrutura**: `compose.yaml`, CI e hooks não dependem de nenhum pacote. `npm test`,
  `npm run dev` e a CI nunca tocam no banco (R1.7, R8.4).

## Módulos e interfaces

### `shared/src/constants.ts`

```ts
/** Passo de tempo fixo da simulação, em segundos. Toda física avança em múltiplos disso. */
export const FIXED_DT = 1 / 60;
/** Taxa de simulação derivada (ticks por segundo). */
export const TICK_RATE = 60;
/** Resolução lógica do jogo. O cliente escala para a janela; a simulação usa estas unidades. */
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
```

### `shared/src/rng.ts`

```ts
/** Estado serializável do RNG. Dado simples: sobrevive a JSON.stringify/parse sem perda. */
export interface RngState {
  readonly algorithm: 'mulberry32';
  /** Inteiro sem sinal de 32 bits (0 a 2^32 - 1). */
  readonly state: number;
}

export interface Rng {
  /** Real em [0, 1). */
  next(): number;
  /** Inteiro em [min, max] (fechado). min e max devem ser inteiros; RangeError se min > max. */
  int(min: number, max: number): number;
  /** Real em [min, max). Se min === max, retorna min. RangeError se min > max. */
  range(min: number, max: number): number;
  /** Retrato do estado atual. Restaurá-lo continua a sequência exatamente deste ponto. */
  getState(): RngState;
}

/**
 * Cria um RNG a partir de uma seed inteira. A seed é normalizada para uint32 (`seed >>> 0`).
 * RangeError se a seed não for um inteiro finito.
 */
export function createRng(seed: number): Rng;

/** Recria um RNG a partir de um estado salvo. RangeError se o estado for inválido. */
export function restoreRng(state: RngState): Rng;
```

**Detalhes do algoritmo:**

- `next()` aplica o passo do mulberry32 usando só operações inteiras de 32 bits (`Math.imul`,
  `>>>`, `^`, `+`) e divide o resultado por 2^32. Inteiros de 32 bits e essa divisão são exatos em
  IEEE-754, então a sequência é idêntica em qualquer motor JavaScript (R5.3).
- `int(min, max)` = `min + Math.floor(next() * (max - min + 1))`. Exige `max - min + 1 <= 2^32`.
  O viés é desprezível para os intervalos do jogo.
- `range(min, max)` = `min + next() * (max - min)`.
- O estado vive em uma *closure*. `getState()` devolve um objeto novo e congelado, e mutar esse
  objeto não afeta o RNG.
- `restoreRng` valida `algorithm === 'mulberry32'` e que `state` é um inteiro em [0, 2^32 - 1].
- **Seeds equivalentes:** como a seed é normalizada, `-1` e `4294967295` geram a mesma sequência.
  Isso fica documentado no código.

### `shared/src/index.ts`

Reexporta `constants.ts` e `rng.ts` (com `export type` para os tipos).

### `client/src/main.ts` e `BootScene.ts`

- `main.ts` cria o `Phaser.Game` com `width: GAME_WIDTH`, `height: GAME_HEIGHT`,
  `scale.mode: FIT` e `scale.autoCenter: CENTER_BOTH`. O Scale Manager do Phaser já reescala ao
  redimensionar a janela (R6.1, R6.2).
- `BootScene` mostra um texto com valores vindos do shared, por exemplo:
  `Trincheira — 1280x720 @ 60 Hz — RNG(42): 0.xxxxxx`. O valor do RNG é o mesmo registrado como
  referência no teste, o que permite conferir a R5.3 no navegador (R6.3).
- `index.html` não tem margem, usa fundo escuro e um `<div id="game">`.

### Configuração de TypeScript

| Arquivo | Principais opções |
|---|---|
| `tsconfig.base.json` | `strict`, `target`/`lib` ES2022, `module: ESNext`, `moduleResolution: bundler`, `noEmit`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`, `noUncheckedIndexedAccess`, `isolatedModules`, `skipLibCheck` |
| `shared/tsconfig.json` | `include: ["src"]`, `exclude: ["src/**/*.test.ts"]`, `types: []`, sem DOM: usar `window` ou `setTimeout` em `src/` dá erro de tipo |
| `shared/tsconfig.test.json` | inclui os testes; os tipos vêm dos imports explícitos de `vitest` (sem globals) |
| `client/tsconfig.json` | `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `types: ["vite/client"]` |
| `tsconfig.json` (raiz) | `include`: configs `.ts` da raiz e `tooling/`, `types: ["node"]` |

Versão do TypeScript: a estável mais recente suportada pelo `typescript-eslint`, que precisa ser
pelo menos 5.8 por causa de `erasableSyntaxOnly`. Fica fixada no lockfile.

### ESLint (`eslint.config.js`)

Blocos, em ordem:

1. **Ignorados:** `node_modules`, `dist`, `coverage`.
2. **Base para todos os `.ts`/`.js`:** `@eslint/js` recommended + `typescript-eslint` recommended
   (sem type-checking) + `eslint-config-prettier`, que desliga as regras que brigam com o Prettier.
   `linterOptions.reportUnusedDisableDirectives: 'error'`.
3. **`client/**`:** globals de navegador.
4. **Arquivos da raiz e `tooling/**`:** globals de Node.
5. **`shared/**` (src e testes, R4.5): determinismo e pureza.**

| Regra | Bloqueia | Requisito |
|---|---|---|
| `no-restricted-imports` | `phaser`, `phaser/*`, `colyseus`, `colyseus.js`, `@colyseus/*`, módulos nativos do Node (`node:*`, `fs`, `path`, …) | R4.1 |
| `no-restricted-globals` | `window`, `document`, `navigator`, `location`, `localStorage`, `sessionStorage`, `fetch`, `requestAnimationFrame`, `cancelAnimationFrame` | R4.2 |
| `no-restricted-properties` | `Math.random` → mensagem: "Math.random() não é determinístico. Use createRng(seed) de shared/src/rng.ts." | R4.3 |
| `no-restricted-globals` | `Date`, `performance`, `setTimeout`, `setInterval`, `setImmediate`, `queueMicrotask`, `crypto`, `process` → mensagem: "shared/ é determinístico: não leia o relógio nem agende por tempo real. Use o passo fixo FIXED_DT." | R4.4 |
| `@eslint-community/eslint-comments/no-restricted-disable` | comentários `eslint-disable` que desliguem as regras acima | R4.5 |

O bloqueio do global `Date` inteiro cobre `Date.now()` e `new Date()` com uma regra só.
Os módulos nativos do Node também ficam bloqueados: eles são dependência de plataforma tanto quanto
o DOM, e o shared roda no navegador. Isso interpreta o contexto da R4 ("livre de dependências de
plataforma").

**Exceções (R4.5):** uma lista nomeada `sharedDeterminismExceptions` no `eslint.config.js`
(`{ files, rules, reason }`), começando vazia e com um comentário explicando que toda exceção precisa
ser justificada ali. Cada item vira um bloco `shared-determinism-exceptions` logo após o bloco 5. O
ESLint não aceita bloco com `files` vazio, por isso o bloco só existe quando há exceção (ajuste feito
na T5). É o único jeito de abrir uma exceção, porque os comentários `eslint-disable` estão bloqueados.

**Limite conhecido:** o lint não é um sandbox. Acessos indiretos, como `globalThis['Math']`, passam.
A revisão de código continua sendo a última barreira.

### Prettier

- `.prettierrc.json`: `{ "printWidth": 100, "singleQuote": true }`. O resto fica no padrão.
- `.prettierignore`: `node_modules`, `dist`, `coverage`, `package-lock.json`, `docs/`, `*.md` e
  `.claude/`. A documentação fica como foi escrita, porque o Prettier realinharia as tabelas Markdown
  das specs. O Prettier cobre só código e config (`ts`, `js`, `json`, `yaml`, `html`, `css`).

### Scripts (`package.json` raiz)

```jsonc
{
  "engines": { "node": ">=26 <27" },
  "scripts": {
    "dev": "npm run dev -w @trincheira/client",
    "test": "vitest run",
    "lint": "npm run lint:eslint && npm run typecheck && npm run format:check",
    "lint:eslint": "eslint . --max-warnings=0",
    "typecheck": "tsc -p tsconfig.json && npm run typecheck --workspaces --if-present",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "db:up": "docker compose up -d --wait --force-recreate",
    "db:down": "docker compose down",
    "db:reset": "docker compose down -v",
    "db:logs": "docker compose logs -f db",
    "prepare": "node tooling/install-hooks.ts"
  }
}
```

- `shared`: `"typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.test.json"`.
- `client`: `"dev": "vite"` e `"typecheck": "tsc -p tsconfig.json"`.
- O `npm` já avisa (`EBADENGINE`) quando a versão do Node está fora de `engines` e continua a
  instalação. Isso atende a R2.2 sem configuração extra. Não usamos `engine-strict`.

### Vitest (`vitest.config.ts`)

Dois *projects*, rodados de uma vez por `vitest run`:

- `shared`: `root: 'shared'`, `environment: 'node'`;
- `tooling`: `include: ['tooling/**/*.test.ts']`, `environment: 'node'`.

O `client` entra na lista quando tiver testes. Por isso não usamos `passWithNoTests`: um projeto
listado sem testes deve falhar. O `vitest run` sai com código diferente de zero se algo falhar (R1.3).

### Pré-commit (script próprio + lint-staged)

> Revisado na T7 (2026-11-27). O design original usava Husky, mas o Husky define um
> `core.hooksPath` local, e isso anula hooks globais do desenvolvedor (por exemplo, um
> `core.hooksPath` global com um dispatcher que repassa para `.git/hooks`). O script próprio
> grava direto em `.git/hooks`, que é o lugar padrão do git, e não mexe em `core.hooksPath`.

- `tooling/install-hooks.ts`, rodado pelo script `prepare` (`node tooling/install-hooks.ts`, com o
  *type stripping* nativo do Node), instala os hooks no `npm install` (R7.3):
  - descobre o diretório do repositório com `git rev-parse --git-common-dir` (funciona também em
    *worktrees*) e grava `<git-common-dir>/hooks/pre-commit`, executável, rodando
    `npx --no-install lint-staged`;
  - o arquivo leva uma linha marcadora (`# trincheira:managed-hook`). Reinstalar sobrescreve só um
    hook que tenha o marcador. Um `pre-commit` de outra origem é preservado, e o script avisa;
  - fora de um repositório git, ou sem o git instalado, avisa e sai com código 0 (R7.4);
  - se houver `core.hooksPath` configurado (local ou global), avisa que o hook em `.git/hooks` só
    roda se esse diretório repassar para ele.
- A lógica fica numa função exportada (`installHooks`), testada em `tooling/install-hooks.test.ts`
  com repositórios git temporários.
- `lint-staged` (no `package.json` raiz) roda só nos arquivos *staged*:
  - `*.{ts,js}` → `eslint --max-warnings=0` e `prettier --check`;
  - `*.{json,yaml,yml,html,css}` → `prettier --check`.
- O hook só **checa** e não reescreve arquivos. Se reprovar, o commit é bloqueado e o problema
  aparece na saída (R7.1, R7.2). Para corrigir: `npm run format`.
- A checagem de tipos fica de fora do hook porque é do projeto inteiro e lenta; a CI cobre.

### CI (`.github/workflows/ci.yml`)

```yaml
on: [push, pull_request]
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - checkout
      - setup-node com node-version-file: .nvmrc e cache: npm   # R8.2
      - npm ci                        # instalação limpa
      - npm run lint
      - npm test
```

Cada passo que falha encerra o job com falha (R8.3). O workflow não tem serviço de banco (R8.4).
As actions oficiais (`actions/checkout`, `actions/setup-node`) ficam fixadas na versão major atual.

### Banco local (`compose.yaml` + `.env.example`)

```yaml
name: trincheira
services:
  db:
    image: postgres:19            # major fixa (R9.7)
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-trincheira}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-trincheira}
      POSTGRES_DB: ${POSTGRES_DB:-trincheira}
    ports:
      - '${POSTGRES_PORT:-5432}:5432'
    volumes:
      - pgdata:/var/lib/postgresql   # layout das imagens 18+ (PGDATA em subpasta por versão)
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}']
      interval: 2s
      retries: 15
volumes:
  pgdata:
```

- **Variáveis (R9.4):** o Compose lê o `.env` da raiz automaticamente. Sem `.env`, valem os padrões.
  O `.env.example` traz `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT=5432` e
  um `DATABASE_URL` comentado para a spec 010.
- **`.env` fora do git (R9.5):** o `.gitignore` atual já ignora `.env`.
- **Subir, parar e apagar:**
  - `db:up` sobe o banco e espera o healthcheck passar (`--wait`) (R9.1). Usa `--force-recreate`
    porque, depois de uma falha por porta ocupada, o Compose reaproveitaria o contêiner criado
    sem a porta publicada (achado na T9). Recriar não perde dados: eles ficam no volume;
  - `db:down` remove o contêiner e mantém o volume nomeado (R9.2, R9.3);
  - `db:reset` (`down -v`) é a única forma de apagar os dados, sempre explícita (R9.3).
- **Porta ocupada (R9.6):** o próprio Docker falha com "port is already allocated" citando a porta.
  O README explica como trocar `POSTGRES_PORT` no `.env`.

### README (R10)

O README atual ganha as seções:

- **Pré-requisitos:** Node 26 (via `.nvmrc`, por exemplo `nvm use`) e Docker com Compose.
- **Comandos:** tabela com `install`, `dev`, `test`, `lint`, `format`, `db:up`, `db:down`,
  `db:reset` e `db:logs`.
- **Banco:** como copiar o `.env.example` e o que fazer se a porta estiver em uso.

A seção atual sobre o fluxo com o Claude Code continua.

## Fluxo de dados

```mermaid
flowchart LR
  subgraph Local
    I[npm install] -->|prepare| H[install-hooks grava .git/hooks/pre-commit]
    D[npm run dev] --> V[Vite] -->|importa .ts| S[@trincheira/shared]
    T[npm test] --> VT[Vitest: shared + tooling]
    L[npm run lint] --> E[ESLint] --> TC[tsc por pacote] --> P[prettier --check]
    C[git commit] --> H2[pre-commit: lint-staged] -->|ok| G[commit criado]
    H2 -->|falha| X[commit bloqueado]
    DB[npm run db:up] --> DC[docker compose: postgres 19 + volume pgdata]
  end
  G -->|git push / PR| CI[GitHub Actions: npm ci → lint → test]
```

Em tempo de execução, o fluxo do cliente é: `main.ts` cria o jogo, a `BootScene` lê
`GAME_WIDTH`/`GAME_HEIGHT`/`TICK_RATE` e `createRng(42).next()` do shared e desenha o texto.

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| npm workspaces | pnpm / Turborepo | Menos ferramentas para começar; dá para migrar depois |
| `shared` consumido como fonte `.ts`, sintaxe apagável e imports com `.ts` (ADR-002) | Build separado do shared; imports sem extensão | Sem build: Vite e Vitest leem direto, e o Node 26 roda o mesmo arquivo com *type stripping* na spec 005 |
| mulberry32 com estado `{ algorithm, state }` | xoshiro128** / sfc32; lib `seedrandom` | Estado de um único uint32, trivial de serializar; período de 2^32 sobra para uma partida; sem dependência. O campo `algorithm` permite trocar de algoritmo no futuro sem ambiguidade |
| RNG como objeto com closure + `getState`/`restoreRng` | API puramente funcional (`next(state) → [valor, novoEstado]`) | Ergonomia nas specs de jogo; a pureza fica garantida pelo estado explícito e serializável |
| Seed não inteira lança erro | Aceitar qualquer número e truncar | Evita seeds diferentes colidindo em silêncio (1.2 e 1.7) |
| Determinismo garantido por ESLint (com teste das regras) + tsconfig sem DOM | Só revisão; só tsconfig | O lint dá mensagem clara e cobre `Math.random`/`Date`, que existem em qualquer `lib`. O tsconfig é uma segunda camada |
| Bloquear `eslint-disable` das regras de determinismo | Permitir disable inline | A R4.5 exige que exceções fiquem declaradas na configuração |
| ESLint sem type-checking | `recommendedTypeChecked` | Mais rápido, e o tsc já checa os tipos; reavaliar quando houver mais código |
| Prettier separado (`prettier --check`) + `eslint-config-prettier` | `eslint-plugin-prettier` | É a recomendação oficial do Prettier: mais rápido e sem ruído no ESLint. **Custo:** o Prettier aponta o arquivo, não a linha (R1.5 ajustada) |
| Prettier ignora `docs/` e `*.md` | Formatar Markdown | Não reescrever as specs nem realinhar tabelas |
| Vitest *projects* na raiz | `npm test --workspaces` | Uma execução só, e permite o projeto `tooling` com o teste das regras de lint |
| Script próprio gravando em `.git/hooks` + lint-staged, só checando (revisado na T7) | Husky; `simple-git-hooks`; lint-staged com `--write` | O Husky troca o `core.hooksPath` e anula hooks globais do desenvolvedor; o `simple-git-hooks` pode gravar dentro do `core.hooksPath` global. Gravar em `.git/hooks` funciona com ou sem hooks globais. Checar sem reescrever evita commits com conteúdo diferente do revisado |
| Node 26 (`.nvmrc` + `engines`) | Node 24 (instalado hoje na máquina) | O 26 é a LTS ativa desde out/2026, com suporte até abr/2029. O 24 já está em manutenção |
| `postgres:19` | `postgres:19-alpine`; versão 18 | A 19 é a estável mais recente (19/11/2026). A imagem Debian evita diferenças de locale/ICU do Alpine |
| `db:down` = `compose down` | `compose stop` | Recria o contêiner limpo a cada `up`; os dados ficam no volume nomeado |

## Ajuste na spec

A R1.5 foi ajustada na revisão do design (aprovado em 2026-11-27): o `prettier --check` indica só o
arquivo mal formatado; ESLint e tsc indicam arquivo e linha.

## Estratégia de testes

**Unidade (Vitest):**

- `shared/src/rng.test.ts`:
  - **R5.1:** mesma seed gera sequências iguais (1.000 valores).
  - **R5.2:** seeds diferentes (vários pares, incluindo 0 e 1) geram sequências diferentes.
  - **R5.3:** sequência de referência para `seed = 42`, com os 10 primeiros valores de `next()` e
    alguns de `int`/`range` congelados no teste. Um comentário avisa que mudar esses valores quebra
    replays e estados salvos.
  - **R5.4:** `next()` sempre em [0, 1); `int(1, 6)` atinge 1 e 6 e nunca sai do intervalo;
    `int(3, 3) === 3`; `range` em [min, max).
  - **R5.5:** `int(5, 1)` e `range(2, 1)` lançam `RangeError`; `int(1.5, 3)` também.
  - **R5.6:** `JSON.parse(JSON.stringify(rng.getState()))` gera um objeto igual ao estado original.
  - **R5.7:** depois de N valores, salvar → JSON → restaurar, e as próximas sequências do original e
    do restaurado são idênticas.
  - **Bordas:** `restoreRng` com estado inválido lança erro; seed não inteira ou `NaN` lança erro;
    mutar o objeto de `getState()` não altera o RNG.
- `shared/src/constants.test.ts`: `FIXED_DT === 1 / 60`, `TICK_RATE * FIXED_DT === 1` e as
  dimensões 1280x720.
- `tooling/eslint-rules.test.ts`: usa a API do ESLint (`lintText` com `filePath` fictício) e verifica:
  - em `shared/src/x.ts` e `shared/src/x.test.ts`, cada trecho proibido (import de `phaser`, de
    `@colyseus/schema`, de `node:fs`, `window`, `document.body`, `requestAnimationFrame`,
    `Math.random()`, `Date.now()`, `new Date()`, `performance.now()`, `setTimeout`, `setInterval`)
    gera o erro esperado, com a mensagem certa (R4.1–R4.5);
  - um `// eslint-disable-next-line no-restricted-globals` em `shared/` é reportado (R4.5);
  - o mesmo `window` ou `Math.random()` em `client/src/x.ts` **não** gera erro, o que prova que a
    restrição vale só para o shared.

**Manual (registrado na verificação de cada tarefa):**

- `npm run dev` abre a cena 1280x720 centralizada. Redimensionar a janela mantém a proporção.
  O valor `RNG(42)` exibido bate com a referência do teste (R5.3 no navegador, R6).
- `npm run lint` passa no projeto limpo. Um erro proposital de cada tipo (lint, tipo e formatação)
  faz o comando falhar com saída diferente de zero.
- Um commit com arquivo mal formatado é bloqueado e um commit limpo passa. `npm install` numa cópia
  sem `.git` termina sem erro (R7).
- Push para o GitHub dispara a CI e ela passa. Um push com teste quebrado deixa a execução vermelha (R8).
- O ciclo `db:up` → criar uma tabela → `db:down` → `db:up` mantém a tabela; `db:reset` a apaga.
  Com a porta 5432 ocupada, `db:up` falha citando a porta (R9).
- `npm install` com Node 24 mostra o aviso `EBADENGINE` (R2.2).

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1.1 | `package.json` raiz (`workspaces`) |
| R1.2 | script `dev` → Vite em `client/` (HMR) |
| R1.3 | script `test` → `vitest run` (projects shared + tooling) |
| R1.4 | script `lint` → ESLint + `typecheck` (tsc por pacote) + `format:check` |
| R1.5 | saída do ESLint/tsc/Prettier, encadeada com `&&` (R1.5 ajustada) |
| R1.6 | script `format` → `prettier --write .` |
| R1.7 | nenhum código de `client/`, `shared/` ou testes conecta ao banco |
| R2.1 | `.nvmrc` (`26`) e `engines.node` (`>=26 <27`); a CI lê o `.nvmrc` |
| R2.2 | aviso `EBADENGINE` nativo do npm |
| R3.1 | `shared/package.json` (`exports` → `src/index.ts`) + dependência no `client` |
| R3.2 | `shared/src/constants.ts` (`FIXED_DT`, `TICK_RATE`) |
| R3.3 | `shared/src/constants.ts` (`GAME_WIDTH`, `GAME_HEIGHT`) |
| R4.1 | `eslint.config.js`, bloco shared: `no-restricted-imports`; `tooling/eslint-rules.test.ts` |
| R4.2 | `eslint.config.js`: `no-restricted-globals` (DOM); `shared/tsconfig.json` sem DOM; teste das regras |
| R4.3 | `eslint.config.js`: `no-restricted-properties` (`Math.random`); teste das regras |
| R4.4 | `eslint.config.js`: `no-restricted-globals` (`Date`, `performance`, timers); teste das regras |
| R4.5 | bloco shared cobre testes; `no-restricted-disable`; bloco `shared-determinism-exceptions` |
| R5.1–R5.7 | `shared/src/rng.ts` + `shared/src/rng.test.ts` (casos listados na estratégia de testes) |
| R6.1, R6.2 | `client/src/main.ts` (escala FIT + CENTER_BOTH) |
| R6.3 | `client/src/scenes/BootScene.ts` (texto com constantes e RNG do shared) |
| R7.1, R7.2 | `.git/hooks/pre-commit` (gerado) + `lint-staged` (só checagem) |
| R7.3, R7.4 | `tooling/install-hooks.ts` via `prepare` + `tooling/install-hooks.test.ts` |
| R8.1–R8.4 | `.github/workflows/ci.yml` |
| R9.1–R9.3 | `compose.yaml` (volume `pgdata`, healthcheck) + scripts `db:*` |
| R9.4 | `compose.yaml` com `${VAR:-padrão}` + `.env.example` |
| R9.5 | `.gitignore` (já contém `.env`, mantém `!.env.example`) |
| R9.6 | erro nativo do Docker + instrução no README |
| R9.7 | `image: postgres:19` |
| R10.1 | `README.md` (pré-requisitos e comandos) |
| RNF strict | `tsconfig.base.json` (`strict: true`) herdado por todos |
| RNF sem DOM em shared | `shared/tsconfig.json` (`lib` ES2022, `types: []`, testes fora) |
| RNF testes em shared | `rng.test.ts`, `constants.test.ts` |
| RNF < 30 s | ESLint sem type-checking; hook só nos arquivos *staged*; projeto pequeno |
| RNF Linux/WSL2/macOS | só ferramentas multiplataforma; caminhos e scripts sem dependência de shell específico |
| RNF navegadores | `target` ES2022 (suportado por Chrome, Firefox, Edge e Safari recentes) |
| RNF sem segredos | `.env` ignorado; `.env.example` só com valores de desenvolvimento |
