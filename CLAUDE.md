# Trincheira (nome provisório)

Jogo de navegador de artilharia por turnos, inspirado em Worms. Partidas 1x1 e 2x2,
4 clãs (Humanos, Robôs, Aliens, Soldados Zumbis), terreno destrutível e multiplayer online.

A visão completa do jogo está em `docs/produto/visao.md`. Leia antes de propor qualquer funcionalidade.

## Stack

- **Linguagem:** TypeScript (strict) em todo o projeto
- **Cliente:** Phaser + Vite (`client/`)
- **Servidor de jogo:** Node.js + Colyseus (`server/`) — entra a partir da spec de multiplayer
- **Código compartilhado:** física, terreno, regras e tipos (`shared/`)
- **Testes:** Vitest
- **Banco (futuro):** PostgreSQL

Decisões de arquitetura ficam em `docs/decisoes/` (formato ADR).

## Estrutura

```
shared/   # lógica pura do jogo: física, terreno, regras, tipos. Sem Phaser, sem Colyseus, sem DOM.
client/   # renderização, input, UI, áudio. Consome shared/.
server/   # salas Colyseus, validação e simulação autoritativa. Consome shared/.
docs/
  produto/   # visão do jogo (GDD)
  specs/     # uma pasta por funcionalidade: requirements.md, design.md, tasks.md
  decisoes/  # ADRs
  templates/ # modelos das specs
```

## Desenvolvimento orientado a specs (SDD)

Todo trabalho segue o fluxo abaixo. **Não pule etapas.**

1. **Requisitos** (`requirements.md`): o quê e por quê. Histórias de usuário + critérios de aceite no formato EARS.
2. **Design** (`design.md`): como. Módulos, tipos, fluxo de dados, decisões e alternativas.
3. **Tarefas** (`tasks.md`): passos pequenos, ordenados e verificáveis, cada um ligado a requisitos.
4. **Implementação**: uma tarefa por vez.

Comandos disponíveis: `/spec-requisitos`, `/spec-design`, `/spec-tarefas`, `/implementar`, `/status`.

### Regras do fluxo

- Nunca implemente código sem que a spec tenha `tasks.md` com status **Aprovado**.
- Cada etapa termina pedindo aprovação ao usuário. Não avance sozinho para a próxima.
- Implemente **uma tarefa por vez**, marque `[x]` em `tasks.md` ao concluir e pare para revisão.
- Se durante a implementação a spec se mostrar errada ou incompleta, **pare e proponha a alteração na spec** antes de mudar o código.
- Não implemente nada além do que a tarefa pede. Ideias extras vão para a seção "Fora de escopo / ideias futuras" da spec.

## Regras de código

- `shared/` é **determinístico**: passo de tempo fixo (1/60 s), sem `Math.random()` (use o RNG com seed de `shared/src/rng.ts`), sem `Date.now()`, sem dependência de framerate.
- `shared/` não importa Phaser, Colyseus nem APIs do navegador.
- Toda lógica em `shared/` tem teste em Vitest.
- O cliente nunca decide resultado de jogada em partida online: envia intenção, o servidor simula.
- Código, nomes de variáveis e commits em inglês; documentação e comentários explicativos em português.
- Prefira funções puras e dados simples; evite herança profunda.

## Comandos do projeto

```bash
npm install            # instala tudo (npm workspaces)
npm run dev            # sobe o cliente em modo desenvolvimento
npm test               # roda os testes de todos os pacotes
npm run lint           # lint + checagem de tipos
```

(Esses scripts são criados na spec `000-fundacao`.)
