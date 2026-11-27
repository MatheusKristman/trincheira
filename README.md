# Trincheira (nome provisório)

Jogo de navegador de artilharia por turnos, inspirado em Worms, com 4 clãs e terreno destrutível.

## Pré-requisitos

- **Node.js 26** (versão fixada em `.nvmrc`). Com o [nvm](https://github.com/nvm-sh/nvm):
  ```bash
  nvm install   # lê o .nvmrc
  nvm use
  ```
  Com outra versão, o `npm install` mostra um aviso `EBADENGINE`.
- **Docker com Compose**, só para o banco de dados local. O resto do projeto funciona sem ele.
- **git**. Os hooks de pré-commit são instalados no `npm install`.

## Primeiros passos

```bash
git clone git@github.com:MatheusKristman/trincheira.git
cd trincheira
npm install      # instala tudo (npm workspaces) e o hook de pré-commit
npm run dev      # abre o cliente em http://localhost:5173
```

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências de todos os pacotes e grava `.git/hooks/pre-commit` |
| `npm run dev` | Sobe o cliente (Vite + Phaser) com recarga automática |
| `npm test` | Roda os testes (Vitest) de `shared/` e `tooling/` |
| `npm run lint` | ESLint, checagem de tipos e checagem de formatação |
| `npm run format` | Formata o código com Prettier |
| `npm run db:up` | Sobe o PostgreSQL local e espera ficar pronto |
| `npm run db:down` | Para o banco, mantendo os dados |
| `npm run db:reset` | Para o banco e **apaga** os dados |
| `npm run db:logs` | Acompanha os logs do banco |

## Banco de dados local

PostgreSQL 19 em contêiner, definido em `compose.yaml`. Por enquanto nenhum código usa o banco: ele
fica pronto para a spec de contas e ranking.

- Os valores padrão (usuário, senha e banco `trincheira`, porta `5432`) funcionam sem configurar nada.
- Para mudar algum valor, copie o exemplo e edite. O `.env` não é versionado:
  ```bash
  cp .env.example .env
  ```
- **Porta em uso?** Se o `db:up` falhar com `port is already allocated`, troque `POSTGRES_PORT` no
  `.env` (por exemplo, `5433`) e rode `npm run db:up` de novo.
- Para acessar o `psql`: `docker compose exec db psql -U trincheira`.

## Qualidade

- **Pré-commit:** checa lint e formatação dos arquivos *staged* e bloqueia o commit se houver
  problema. Ele não corrige nada sozinho: rode `npm run format` e tente de novo.
- **CI (GitHub Actions):** roda `npm run lint` e `npm test` a cada push e pull request.
- **Determinismo:** o lint bloqueia em `shared/` tudo o que dependa de plataforma ou de tempo real
  (`Math.random`, `Date`, timers, DOM, Phaser, Colyseus...). Use o RNG com seed de
  `shared/src/rng.ts`. Detalhes em `CLAUDE.md`.

## Como trabalhar com o Claude Code

O projeto segue desenvolvimento orientado a specs (SDD). As regras completas estão no `CLAUDE.md`.

1. Abra o Claude Code na pasta (`claude`). Ele lê o `CLAUDE.md` automaticamente.
2. Para cada funcionalidade do `docs/specs/ROADMAP.md`, siga o ciclo, aprovando cada etapa:
   ```
   /spec-requisitos 002-personagem-movimento
   /spec-design 002-personagem-movimento
   /spec-tarefas 002-personagem-movimento
   /implementar 002-personagem-movimento
   ```
3. O `/implementar` faz uma tarefa por vez. Revise, faça o commit e rode de novo para a próxima.
4. A qualquer momento: `/status`.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `shared/` | Lógica pura do jogo (física, terreno, regras, RNG), sem Phaser, DOM ou Node |
| `client/` | Cliente Vite + Phaser: renderização, input, UI |
| `tooling/` | Scripts e testes de infraestrutura (instalador do hook, testes das regras de lint) |
| `compose.yaml` | Banco PostgreSQL local |
| `CLAUDE.md` | Contexto e regras para o Claude Code |
| `docs/produto/visao.md` | Visão do jogo: modos, clãs, counters, pós-partida |
| `docs/specs/ROADMAP.md` | Ordem das specs e status |
| `docs/specs/NNN-*/` | Requisitos, design e tarefas de cada funcionalidade |
| `docs/decisoes/` | ADRs (decisões de arquitetura) |
| `docs/templates/` | Modelos das specs |
| `.claude/commands/` | Comandos personalizados do fluxo SDD |
