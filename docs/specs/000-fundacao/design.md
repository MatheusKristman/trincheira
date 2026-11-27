# Design: Fundação do projeto

**Spec:** 000-fundacao
**Status:** Em revisão
**Requisitos:** ./requirements.md

## Visão geral

Monorepo com npm workspaces. `shared/` é uma biblioteca TypeScript pura consumida diretamente
pelo código-fonte (sem etapa de build própria nesta fase, via `paths`/exports apontando para `src/`).
`client/` é um app Vite + Phaser.

## Estrutura de pastas

```
/
├── package.json            # workspaces: ["shared", "client"], scripts raiz
├── tsconfig.base.json      # opções comuns (strict, target ES2022, moduleResolution bundler)
├── eslint.config.js        # config flat; regra no-restricted-imports para shared/
├── .prettierrc
├── shared/
│   ├── package.json        # name: @trincheira/shared, exports: ./src/index.ts
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts
│       ├── constants.ts    # FIXED_DT = 1/60, GAME_WIDTH, GAME_HEIGHT
│       ├── rng.ts
│       └── rng.test.ts
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.ts         # cria Phaser.Game
        └── scenes/
            └── BootScene.ts
```

## Módulos e interfaces

```ts
// shared/src/rng.ts — mulberry32: rápido, simples e determinístico
export interface Rng {
  next(): number;                       // [0, 1)
  int(min: number, max: number): number; // inteiro em [min, max]
  range(min: number, max: number): number;
}
export function createRng(seed: number): Rng;

// shared/src/constants.ts
export const FIXED_DT = 1 / 60;
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
```

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| npm workspaces | pnpm / Turborepo | Menos ferramentas para começar; dá para migrar depois |
| `shared` consumido pelo fonte | Build separado do shared | Menos configuração; Vite e Vitest entendem TS direto |
| mulberry32 | `seedrandom` (lib) | 10 linhas de código, sem dependência |

## Estratégia de testes

- Vitest em `shared/`: sequência do RNG é reprodutível; `int` respeita limites; seeds diferentes geram sequências diferentes.
- Manual: `npm run dev` abre a cena com o texto vindo do shared.

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1 | `package.json` raiz (scripts), configs de ESLint/TS |
| R2 | `shared/`, `rng.ts`, regra `no-restricted-imports` |
| R3 | `client/src/main.ts`, `BootScene.ts` |
