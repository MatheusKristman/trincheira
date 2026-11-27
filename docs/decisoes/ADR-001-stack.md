# ADR-001: Stack tecnológica

**Status:** Aceito
**Data:** 2026-11-27

## Contexto

Jogo 2D por turnos no navegador, com terreno destrutível e multiplayer online (1x1 e 2x2).
A simulação da física precisa dar o mesmo resultado no cliente (para prever e animar) e no servidor (autoridade).

## Decisão

- TypeScript em cliente, servidor e código compartilhado (monorepo com npm workspaces).
- Phaser para renderização, input e áudio no cliente; Vite como build.
- Física e terreno **próprios** em `shared/` (máscara de pixels + passo fixo), sem motor de física de terceiros.
- Node.js + Colyseus para o servidor de jogo (salas, matchmaking, reconexão).
- PostgreSQL para contas, histórico e ranking (fase posterior).
- Servidor autoritativo: cliente envia intenção, servidor simula e transmite o resultado.

## Alternativas consideradas

- **Django Channels no servidor de jogo:** aproveitaria experiência prévia, mas obrigaria duplicar a física em Python.
  Django continua sendo opção para a API de contas/ranking.
- **Matter.js / Arcade Physics do Phaser:** não lidam bem com terreno de pixels destrutível e não garantem determinismo.
- **Lockstep determinístico (clientes simulam):** menos tráfego, mas sujeito a dessincronização por ponto flutuante e a trapaça.

## Consequências

- `shared/` deve permanecer livre de dependências de plataforma e coberto por testes.
- Hospedagem do servidor exige suporte a WebSocket persistente (Fly.io, Railway, Render).
