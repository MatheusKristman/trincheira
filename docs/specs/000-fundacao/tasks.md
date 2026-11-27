# Tarefas: Fundação do projeto

**Spec:** 000-fundacao
**Status:** Rascunho
**Design:** ./design.md

- [ ] **T1. Monorepo e configurações base**
  - O que fazer: `package.json` raiz com workspaces e scripts (`dev`, `test`, `lint`), `tsconfig.base.json`, Prettier, `.gitignore`.
  - Verificação: `npm install` roda sem erro.
  - Requisitos: R1.1

- [ ] **T2. Pacote shared com RNG e constantes**
  - O que fazer: criar `shared/` conforme o design, com `rng.ts`, `constants.ts`, `index.ts` e testes do RNG.
  - Verificação: `npm test` passa.
  - Requisitos: R1.3, R2.1, R2.3, R2.4

- [ ] **T3. Cliente Vite + Phaser**
  - O que fazer: criar `client/` com `BootScene` em 1280x720 (escala FIT), exibindo texto que usa `GAME_WIDTH` do shared.
  - Verificação: `npm run dev` abre a cena no navegador.
  - Requisitos: R1.2, R3.1, R3.2

- [ ] **T4. Lint e restrição de imports**
  - O que fazer: ESLint flat config com TypeScript; `no-restricted-imports` bloqueando `phaser`, `colyseus*` em `shared/`; `lib` sem DOM no tsconfig do shared; script `lint` rodando ESLint + `tsc --noEmit`.
  - Verificação: `npm run lint` passa; importar `phaser` em `shared/` gera erro.
  - Requisitos: R1.4, R2.2
