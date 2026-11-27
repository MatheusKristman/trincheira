# ADR-002: `shared/` consumido como código-fonte TypeScript, sem build

**Status:** Aceito
**Data:** 2026-11-27
**Spec de origem:** 000-fundacao

## Contexto

O `shared/` (física, terreno, regras, RNG) precisa rodar em três lugares com exatamente o mesmo
código: no cliente (Vite), nos testes (Vitest) e, a partir da spec 005, no servidor Node + Colyseus.
Um passo de build para o shared acrescentaria configuração e o risco de cliente e servidor rodarem
versões diferentes do mesmo código. O Node 26 (LTS ativa) já executa arquivos `.ts` nativamente
por *type stripping*, que remove as anotações de tipo sem transformar o resto do código.

## Decisão

- O `shared/` é publicado no workspace apontando `exports` para `./src/index.ts`. Não existe `dist/`.
- O `shared/` usa só sintaxe TypeScript "apagável". `erasableSyntaxOnly` fica ligado e proíbe
  `enum`, `namespace` com código e *parameter properties*. Em vez de `enum`, usamos uniões de
  literais e objetos `as const`.
- Os imports relativos levam a extensão `.ts` (`allowImportingTsExtensions`). Os imports de tipo
  usam `import type` (`verbatimModuleSyntax`).
- Os pacotes que consomem o shared o importam pelo nome (`@trincheira/shared`). O npm workspaces liga
  o pacote por symlink, e o caminho real fica fora de `node_modules`.

## Alternativas consideradas

- **Build do shared com tsc, publicando `dist/` com `.js` e `.d.ts`:** funciona em qualquer runtime,
  mas exige um modo *watch* em desenvolvimento e traz o risco de o `dist/` ficar desatualizado.
- **Imports sem extensão (`moduleResolution: bundler` puro):** mais comum em projetos Vite, mas o
  Node não resolve imports sem extensão em ESM. O servidor precisaria de um bundler ou de um loader
  como `tsx`.
- **Servidor rodando via `tsx`/`vite-node`:** continua possível como plano B se o *type stripping*
  não bastar na spec 005.

## Consequências

- Vite, Vitest e Node 26 executam o mesmo arquivo `.ts`, sem etapa intermediária.
- O código do shared fica um pouco mais restrito: sem `enum` e com extensão nos imports.
- **A verificar na spec 005:** o Node só remove tipos de arquivos fora de `node_modules`. Ele deve
  aceitar o shared porque resolve o symlink do workspace para o caminho real, mas o primeiro passo
  do `server/` precisa confirmar isso. Se não funcionar, cai-se no plano B acima e este ADR é
  revisado.
