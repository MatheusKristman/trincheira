# Tarefas: Turnos locais

**Spec:** 004-turnos-locais
**Status:** Aprovado
**Design:** ./design.md

> Cada tarefa deve caber em uma sessão curta, deixar o projeto compilando e ter verificação clara.
> Ao fim de cada tarefa, `npm test` e `npm run lint` devem passar.

- [ ] **T1. Constantes da partida, nascimento e água que sobe**
  - O que fazer:
    - `shared/src/match/constants.ts` com a tabela do design.
    - `shared/src/match/spawn.ts`: `spawnColumns`, com distância mínima, margem, redução e erro.
    - `shared/src/match/water.ts`: `drownTouched`.
    - Exportar pelo `index.ts`.
    - `spawn.test.ts` e `water.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - em 50 seeds do mapa padrão: 8 colunas válidas para `placeCharacter`, distância ≥
        `SPAWN_MIN_DISTANCE` entre todas e dentro da margem;
      - a mesma seed (mesmo RNG) dá as mesmas colunas;
      - num mapa estreito, a distância é reduzida e as 8 cabem;
      - num mapa sem terreno acima da água, `RangeError`;
      - `drownTouched`: mata com causa `water` só quem toca a água; mortos e quem está acima não
        mudam; a lista recebida não muda.
    - `npm run lint` passa.
  - Requisitos: R2.1, R2.2, R2.3, R9.2, RNF (números centralizados)

- [ ] **T2. Estado da partida e primeiro turno**
  - O que fazer:
    - `shared/src/match/match.ts`: `Team`, `MatchPhase`, `MatchState`, `MatchIntent`,
      `IDLE_MATCH_INTENT`, `MatchEvent`, `teamOf`, `createMatch` (mapa, RNG da partida,
      nascimento, time inicial, primeiro turno com vento e ativo) e `matchHash`.
    - `stepMatch` ainda só devolve o estado (vem na T3).
    - Exportar pelo `index.ts`.
    - `match.test.ts` com os casos de criação.
  - Verificação:
    - `npm test` passa, cobrindo:
      - 8 lutadores, `teamOf(i) = i % 2`, 4 por time, com o nível de água padrão;
      - o mapa é o de `generateTerrain({ seed })`;
      - a mesma seed dá o mesmo estado; seeds diferentes mudam as posições, o time inicial e o
        vento;
      - o primeiro turno: fase `turn`, ativo do time sorteado, relógio `TURN_STEPS`, vento na faixa,
        evento `turn-start`;
      - JSON ida e volta; o hash muda com cada campo do estado e da fase.
    - `npm run lint` passa.
  - Requisitos: R1.1, R1.2, R1.3, R3.1, R4.1 (primeiro ativo), R8.1 (primeiro vento)

- [ ] **T3. Fase de turno: personagem ativo, relógio e tiro único**
  - O que fazer:
    - Em `stepMatch`, a fase `turn` do design: Tab e trava, intenção só no ativo, tiro único,
      relógio com pausa durante o voo, recuo depois do tiro, fim por tempo ou ativo morto (zerando a
      carga de todos) e passagem para `settle`.
    - Casos novos em `match.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - Tab passa pelos vivos do time na ordem fixa e pula os mortos, com o evento
        `active-changed`;
      - depois de andar, pular, mirar ou carregar, Tab é ignorado;
      - só o ativo se move; os outros 7 ficam iguais;
      - o relógio anda 1 por passo e pausa com o projétil em voo;
      - depois do tiro: `clock = RETREAT_STEPS`, que só conta quando o projétil some; segurar
        Espaço não carrega de novo; andar e pular continuam;
      - o tempo acaba com carga em andamento: sem disparo, nem na espera;
      - o ativo morre no próprio turno → `turn-end` e fase `settle`.
    - `npm run lint` passa.
  - Requisitos: R4.2, R4.3, R4.4, R5.1, R5.2, R5.3, R5.4, R5.5, R6.1, R6.2

- [ ] **T4. Espera, próximo turno, morte súbita e fim da partida**
  - O que fazer:
    - Em `stepMatch`, a fase `settle`: passos sem intenção, condição de repouso, limite de espera e,
      ao acabar, morte súbita, avaliação do vencedor ou `startTurn` do outro time (rodízio e vento
      novo).
    - A fase `over` ignora intenções.
    - Casos novos em `match.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - a espera não aplica intenções e continua enquanto há projétil ou alguém no ar;
      - termina com tudo parado, ou no `SETTLE_MAX_STEPS`;
      - os times alternam; o rodízio começa do membro seguinte ao último usado e pula mortos;
      - vento novo a cada turno, constante dentro do turno; `turn` conta turnos;
      - a água sobe `WATER_RISE_PER_ROUND` só no início dos turnos 17, 19, … (evento
        `water-rise`) e afoga quem ela alcança;
      - um time sem vivos perde; os dois sem vivos é empate (evento `match-over`);
      - depois do fim, `stepMatch` devolve o mesmo estado para qualquer intenção.
    - `npm run lint` passa.
  - Requisitos: R3.2, R3.3, R4.1, R7.1, R7.2, R7.3, R7.4, R8.1, R8.2, R9.1, R9.2, R10.1, R10.2,
    R10.3

- [ ] **T5. Partida de referência e benchmark**
  - O que fazer:
    - `shared/src/match/reference.ts`: `runMatchReference`, com o roteiro do design.
    - Exportar pelo `index.ts`.
    - `reference.test.ts`: hashes congelados (estado, terreno, checkpoints); partida inteira sem
      intenções até `match-over`.
    - `match.bench.ts`.
  - Verificação:
    - `npm test` passa, e rodar duas vezes dá os mesmos hashes.
    - O teste confere que o roteiro passou por Tab, Tab ignorado, tiro com recuo e turno encerrado
      por tempo com carga.
    - A partida sem intenções termina pela morte súbita, com o mesmo vencedor e o mesmo número de
      passos em duas execuções.
    - Mudar `TURN_STEPS` faz o `reference.test.ts` falhar (conferido à mão e revertido).
    - `npm run bench`: o passo da partida custa perto do `stepSimulation` (bem abaixo de 1 ms).
    - `npm run lint` passa.
  - Requisitos: R13.1, R13.2, R13.3

- [ ] **T6. Cliente: Tab, cor do time, personagem ativo e vida sobre o corpo**
  - O que fazer:
    - `keyboardIntent`: Tab (capturado) registrado na descida e consumido no próximo passo;
      `next()` devolve `MatchIntent`. A cena de teste continua funcionando (o campo `cycle` é
      ignorado lá).
    - `CharacterView`: cor por parâmetro e `setActive` (seta sobre a cabeça).
    - `client/src/character/HealthLabelView.ts`.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:** a cena de teste continua igual (personagem, tiro, alvos).
  - Requisitos: R1.4, R12.2, R12.3 (componentes; uso na T7)

- [ ] **T7. Cena da partida e HUD**
  - O que fazer:
    - `client/src/match/MatchHud.ts`.
    - `client/src/scenes/MatchScene.ts`: `createMatch` com a seed recebida; views por time; mira
      e barra do ativo; loop fixo com `stepMatch`; eventos (explosão, água, `turn-start` com
      câmera, `match-over`); arrasto, zoom e F.
    - Por enquanto, aberta no dev por `?scene=match[&seed=N]`; o fim da partida só mostra o
      resultado no HUD (a tela de resultado vem na T8).
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - os 8 personagens nascem espalhados, nas cores dos times, com a vida sobre cada um;
      - a seta marca o ativo; Tab troca até a primeira ação;
      - o HUD mostra time da vez, relógio, recuo depois do tiro, turno, vento e vida por time;
      - o turno passa para o outro time depois do tempo ou do recuo, e a câmera vai ao novo ativo;
      - `?seed=N` repete o mesmo mapa e as mesmas posições.
  - Requisitos: R1.4, R4.2 (teclado), R5 (visível), R9.3, R12.1, R12.2, R12.3, R12.4

- [ ] **T8. Telas de início e fim**
  - O que fazer:
    - `MenuScene` ("Enter: nova partida", seed de `?seed=N` ou sorteada) e `ResultScene`
      (vencedor ou empate; Enter: outra partida com seed nova; Esc: menu).
    - `BootScene` vai para a `MenuScene`; no dev, `?scene=terrain` e `?scene=match` continuam.
    - `MatchScene` abre a `ResultScene` no evento `match-over`.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - menu → partida → resultado → Enter abre outra partida em outro mapa → Esc volta ao menu;
      - uma partida jogada até o fim (ou levada até a morte súbita) mostra o vencedor certo;
      - no build de produção (`npx vite build` e `npx vite preview` em `client/`), o jogo abre
        direto no menu.
  - Requisitos: R10.1, R10.2 (na tela), R11.1, R11.2, R11.3

- [ ] **T9. Fechamento da spec**
  - O que fazer:
    - Conferir a tabela de cobertura abaixo contra os testes e as verificações manuais.
    - Anotar no `design.md` os valores de balanceamento que mudarem jogando e as escolhas feitas na
      implementação (e atualizar os hashes congelados, se for o caso).
    - Status desta spec para "Concluído" e `ROADMAP.md` para "Concluída".
  - Verificação:
    - `npm test`, `npm run lint` e `npm run bench` passam.
    - **Manual, na máquina do usuário:** uma partida completa a 60 FPS, inclusive na morte súbita.
    - Todo critério de aceite tem uma tarefa marcada `[x]`.
  - Requisitos: todos (revisão), RNF (60 FPS)

## Cobertura dos critérios de aceite

| Requisito | Tarefas |
|---|---|
| R1.1–R1.3 | T2 |
| R1.4 | T6 (componentes), T7 (na partida) |
| R2.1–R2.3 | T1 |
| R3.1 | T2 |
| R3.2, R3.3 | T4 |
| R4.1 | T2 (primeiro ativo), T4 (rodízio) |
| R4.2–R4.4 | T3 (regra), T7 (teclado) |
| R5.1–R5.5 | T3 |
| R6.1, R6.2 | T3 |
| R7.1–R7.4 | T4 |
| R8.1 | T2 (primeiro vento), T4 (por turno) |
| R8.2 | T4 |
| R9.1 | T4 |
| R9.2 | T1 (`drownTouched`), T4 (na partida) |
| R9.3 | T7 |
| R10.1–R10.3 | T4 (regra), T8 (tela) |
| R11.1–R11.3 | T8 |
| R12.1–R12.4 | T6 (componentes), T7 |
| R13.1–R13.3 | T5 |
| RNF regras no shared, cliente não decide | T1–T5, T7 |
| RNF 60 FPS | T9 |
| RNF números centralizados | T1 |
