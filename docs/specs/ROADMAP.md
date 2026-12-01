# Roadmap de specs

Ordem planejada. Cada item vira uma pasta em `docs/specs/` quando começar.

| # | Spec | Objetivo | Status |
|---|---|---|---|
| 000 | fundacao | Monorepo, TypeScript, Vite + Phaser, Vitest, lint, CI, hooks, PostgreSQL local (Docker) | Concluída |
| 001 | terreno-destrutivel | Máscara de pixels, geração do mapa, mapa por imagem, explosão abre buraco, renderização, cena de teste | Concluída |
| 002 | personagem-movimento | Andar, pular, cair, colisão com terreno, dano de queda, água com nível fixo, morte na água/fora do mapa | Concluída |
| 003 | projetil-explosao | Mira, força, gravidade, vento, explosão, dano e empurrão | Concluída |
| 004 | turnos-locais | Partida 1x1 no mesmo computador: turnos, timer, vitória/derrota | Tarefas aprovadas; implementação a fazer |
| 005 | multiplayer-1x1 | Salas Colyseus, servidor autoritativo, convite por link | A fazer |
| 006 | clas-e-armas | Os 4 clãs, passivas, armas exclusivas e arsenal comum | A fazer |
| 007 | counters-e-balanceamento | Tags, interações entre clãs, indicadores na UI, telemetria de confrontos | A fazer |
| 008 | modo-2x2 | Ordem de turnos, fogo amigo, espectador do time, chat e ping | A fazer |
| 009 | pos-partida | Revanche, troca de clã, placar da série, matchmaking | A fazer |
| 010 | contas-e-ranking | Login, perfil, histórico, ranking (PostgreSQL) | A fazer |

Marco importante: ao concluir a **004**, o jogo já é testável. Valide se é divertido antes de seguir para a 005.
