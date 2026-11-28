# ADR-004: Simulação em passos fixos dirigida por intenções

**Status:** Proposto
**Data:** 2026-11-27
**Spec de origem:** 002-personagem-movimento

## Contexto

A partir da spec 002, o jogo tem simulação contínua: personagens andam, pulam e caem; na spec 003,
projéteis voam e explosões empurram. Na spec 005, o servidor é autoritativo: o cliente só envia o que
o jogador quer fazer, e o servidor simula e transmite o resultado (ADR-001). Para isso funcionar, a
simulação precisa de um formato comum a todas as specs:
- como o tempo avança;
- o que entra na simulação;
- o que sai dela;
- em que unidades.

## Decisão

- **Tempo:** a simulação avança só em passos fixos de `FIXED_DT = 1/60 s`, contados como inteiros
  (passo 0, 1, 2…). Nenhuma lógica de `shared/` recebe tempo real ou `delta` de quadro.
- **Unidades:** velocidades em **px por passo** e acelerações em **px por passo²**. Durações são
  contadas em passos, por exemplo "3 s" vira `3 * TICK_RATE`. Isso evita multiplicar por `1/60`, que
  não é exato em binário.
- **Entrada:** cada entidade controlável recebe uma **intenção** por passo, um dado simples como
  `{ walk, jump, face }` que descreve o desejo do jogador, nunca o resultado. Intenções viajam pela
  rede (spec 005) e podem ser gravadas para replay.
- **Simulação:** são funções puras do tipo `step(estado, intenção, mundo) → novoEstado`. O estado é
  um dado simples, serializável em JSON, com hash próprio para comparar cliente e servidor.
- **Cliente:** converte tempo real em passos com um acumulador, com no máximo 5 passos por quadro, e
  só desenha o estado.
- **Servidor (spec 005):** roda os mesmos passos com as intenções recebidas. Divergências são
  detectadas pelo hash.

## Alternativas consideradas

- **Passo variável (`delta` do quadro):** o resultado dependeria do FPS de cada máquina e quebraria o
  determinismo e o servidor autoritativo.
- **Unidades em px/s multiplicadas por `FIXED_DT`:** são equivalentes, mas espalham multiplicações
  por um valor inexato e deixam os números de balanceamento menos legíveis.
- **Cliente envia posições (resultado) em vez de intenções:** é mais simples no começo, mas permite
  trapaça e contradiz o ADR-001.
- **Estado mutável com métodos (classes):** dificulta comparar estados, fazer replay e testar. O
  `CLAUDE.md` prefere funções puras e dados simples.

## Consequências

- As specs 003 (projéteis), 004 (turnos e timer, contados em passos) e 005 (rede) seguem este formato.
- Os números de balanceamento ficam em constantes por passo, em `shared/`.
- O replay de uma partida é a seed do mapa mais a lista de intenções por passo.
