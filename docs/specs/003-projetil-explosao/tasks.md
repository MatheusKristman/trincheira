# Tarefas: Projétil e explosão

**Spec:** 003-projetil-explosao
**Status:** Concluído
**Design:** ./design.md

> Cada tarefa deve caber em uma sessão curta, deixar o projeto compilando e ter verificação clara.
> Ao fim de cada tarefa, `npm test` e `npm run lint` devem passar.

- [x] **T1. Trigonometria determinística**
  - O que fazer:
    - `shared/src/math/trig.ts`: `sinDeg` e `cosDeg`, com redução por octantes e série de Taylor por
      Horner (só `+ - * /`).
    - `eslint.config.js`: exceção em `sharedDeterminismExceptions` para `shared/src/math/trig.test.ts`
      (`no-restricted-properties`, com o motivo).
    - `tooling/eslint-rules.test.ts`: caso novo confirmando que a exceção vale só para esse arquivo.
    - `trig.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - erro < 1e-15 contra `Math.sin`/`Math.cos` em todos os quartos de grau de −360° a 360°;
      - valores exatos em 0°, 30°, 90°, 180° e 270°;
      - simetrias (`sin(−a) = −sin a`, `cos(90° − a) = sin a`);
      - hash congelado da tabela de saída.
    - `npm run lint` passa; `Math.sin` continua reprovado em qualquer outro arquivo do `shared/`.
  - Requisitos: R10.1 (base do ADR-003 para a mira)

- [x] **T2. Constantes de combate, arma e direção da mira**
  - O que fazer:
    - `shared/src/combat/constants.ts` com a tabela do design.
    - `shared/src/combat/weapons.ts`: `WeaponId`, `WeaponParams`, `BAZOOKA`, `WEAPONS`.
    - `shared/src/combat/aim.ts`: `aimDirection`.
    - Exportar pelo `index.ts`.
    - `aim.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - vetor unitário (`x² + y²` a 1e-15 de 1) em várias miras;
      - mira 0 → horizontal no sentido do `facing`; `AIM_MAX` → reto para cima; `AIM_MIN` → reto
        para baixo;
      - trocar o `facing` espelha só o `x`.
    - `npm run lint` passa.
  - Requisitos: R1.3, R9.1, RNF (números centralizados)

- [x] **T3. Lutador: mira, carga e disparo**
  - O que fazer:
    - `DeathCause` ganha `'explosion'` (e o código no `characterHash`, sem mudar os hashes
      existentes).
    - `shared/src/combat/fighter.ts`: `Fighter`, `createFighter`, `WeaponIntent` e
      `stepFighterWeapon`, com as regras do design.
    - Exportar pelo `index.ts`.
    - `fighter.test.ts`.
  - Verificação:
    - `npm test` passa, e os hashes congelados da spec 002 continuam iguais. Os testes cobrem:
      - mira sobe e desce `AIM_SPEED` por passo e para nos limites;
      - mira ignorada no ar e morto;
      - carga cresce 1 por passo; soltar dispara com `k / CHARGE_STEPS`;
      - em `CHARGE_STEPS`, dispara sozinho com força 1 e trava até soltar o botão;
      - sair do chão ou morrer cancela a carga, sem disparo, e trava se o botão seguir segurado;
      - `canFire = false` impede começar a carga e descarta o disparo pendente;
      - JSON ida e volta.
    - `npm run lint` passa.
  - Requisitos: R1.1, R1.2, R1.4, R2.1, R2.2, R2.3, R2.5, R3.2, R3.3

- [x] **T4. Projétil: disparo e voo**
  - O que fazer:
    - `shared/src/combat/projectile.ts`: `ProjectileState`, `ProjectileOutcome`, `spawnProjectile` e
      `stepProjectile` com gravidade, vento, subpassos de ≤ 1 px e as saídas `lost` (lateral e
      água). Por enquanto, sem colisão (vem na T5).
    - Exportar pelo `index.ts`.
    - `projectile.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - nasce no centro do corpo com `aimDirection × power × maxSpeed`;
      - sem vento, a posição a cada passo segue a conta da gravidade (valores exatos fixados);
      - com vento, o desvio é proporcional ao vento e à sensibilidade; com sensibilidade 0, igual ao
        sem vento;
      - o vento guardado no projétil não muda durante o voo;
      - acima do topo do mapa, continua e volta a cair;
      - sair pela esquerda ou pela direita → `lost: out-of-map`; tocar a água → `lost: water`;
      - JSON ida e volta.
    - `npm run lint` passa.
  - Requisitos: R3.1, R3.3, R4.1, R4.2, R4.5, R4.6

- [x] **T5. Projétil: impacto no terreno e nos personagens**
  - O que fazer:
    - Em `stepProjectile`: checagem de terreno (`isSolid`) e das caixas dos personagens vivos a cada
      subpasso, com `leftOwner` para o atirador.
    - Casos novos em `projectile.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - acerta o terreno no primeiro pixel sólido do caminho, com o ponto do impacto;
      - na velocidade mais alta possível, não atravessa uma parede de 1 px nem um personagem;
      - acerta qualquer personagem vivo, inclusive do mesmo time; ignora personagens mortos;
      - o atirador é ignorado enquanto o ponto está no corpo dele e passa a contar depois que sai;
      - mirando reto para baixo, explode aos pés do atirador.
    - `npm run lint` passa.
  - Requisitos: R4.4, R5.1, R5.2, R5.3

- [x] **T6. Explosão: cratera, dano e empurrão**
  - O que fazer:
    - `shared/src/combat/explosion.ts`: `explosionEffect` e `explode`, com o ponto mais próximo do
      corpo, queda linear, componente mínima para cima e a ordem do array.
    - Exportar pelo `index.ts`.
    - `explosion.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - a cratera é igual à do `carveCircle` com o raio da arma, e o `rect` é devolvido;
      - dano máximo com o centro dentro do corpo, metade a meio raio, zero na borda e fora;
      - acerto no pé conta como em cheio;
      - dano arredondado, vida nunca negativa, morte com causa `explosion`;
      - vários personagens processados na ordem do array, mortos ignorados;
      - empurrão para longe do centro, proporcional, com `grounded = false`;
      - atingido de cima: o empurrão tem a componente mínima para cima;
      - centros coincidentes → reto para cima;
      - quem morre pelo dano não é empurrado;
      - `explode` não altera o array recebido.
    - `npm run lint` passa.
  - Requisitos: R6.1, R7.2, R7.3, R7.4, R7.5, R8.1, R8.2, R8.5

- [x] **T7. Passo do mundo**
  - O que fazer:
    - `shared/src/simulation/simulation.ts`: `SimulationState`, `PlayerIntent`, `IDLE_INTENT`,
      `SimulationEvent`, `createSimulation`, `stepSimulation` (ordem do ADR-005) e
      `simulationHash`.
    - Exportar pelo `index.ts`.
    - `simulation.test.ts`, com terrenos pequenos.
  - Verificação:
    - `npm test` passa, cobrindo:
      - andar e mirar no mesmo passo;
      - durante a carga, andar, pular e virar são ignorados;
      - o disparo cria o projétil e o evento `fired`; o projétil só anda no passo seguinte;
      - um segundo lutador não dispara enquanto há projétil em voo, nem no mesmo passo;
      - impacto → evento `explosion` com o `rect`, terreno alterado e projétil removido;
      - projétil perdido → evento `projectile-lost`, sem cratera;
      - explosão sob um personagem: ele cai no passo seguinte;
      - tiro aos próprios pés machuca o atirador;
      - com vento máximo, um personagem no ar segue a mesma trajetória que com vento zero;
      - personagem arremessado pousa com dano de queda; arremessado na água ou para fora do mapa,
        morre;
      - `stepSimulation` não altera o estado recebido; o hash muda com cada campo do estado.
    - `npm run lint` passa.
  - Requisitos: R1.5, R2.4, R3.2, R4.3, R6.2, R7.1, R8.3, R8.4, R10.2

- [x] **T8. Cenário de referência do tiro e benchmark**
  - O que fazer:
    - `shared/src/simulation/reference.ts`: `runShotReference` com o roteiro do design (acerto
      perto de um alvo, tiro aos próprios pés com carga cheia, projétil perdido).
    - Exportar pelo `index.ts`.
    - `reference.test.ts` com os hashes congelados do estado final, dos checkpoints e do terreno.
    - `simulation.bench.ts`: 8 lutadores com projétil em voo; passo com explosão.
  - Verificação:
    - `npm test` passa, e rodar duas vezes dá os mesmos hashes.
    - O teste confere que o roteiro passou pelos casos previstos (dano e empurrão num alvo, dano
      próprio, projétil perdido sem cratera).
    - Mudar um parâmetro da `BAZOOKA` faz o `reference.test.ts` falhar (conferido à mão e
      revertido).
    - `npm run bench`: < 1 ms por passo com projétil em voo; < 2 ms no passo com explosão.
    - `npm run lint` passa.
  - Requisitos: R10.1, R10.3, RNF (desempenho, determinismo)

- [x] **T9. Cliente: simulação na cena, intenções do tiro, alvos e vento**
  - O que fazer:
    - `keyboardIntent`: ↑/↓ → `aim`, Espaço segurado → `fire` (capturado), devolvendo
      `PlayerIntent`.
    - `TerrainTestScene`: o personagem único vira um `SimulationState`:
      - C cria ou reposiciona o lutador controlado; T cria alvos sem controle, até 8 lutadores;
      - W sorteia o vento (aleatoriedade do cliente); F centraliza no controlado;
      - um `CharacterView` por lutador; troca de mapa remove lutadores e projétil;
      - eventos `explosion` chamam `TerrainView.redrawRect`;
      - HUD: vento, mira em graus, uma linha por lutador, `simulationHash` e hash do terreno.
    - O projétil ainda não é desenhado (vem na T10).
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - C e T criam lutadores; o nono é recusado com aviso no HUD;
      - ↑/↓ mudam a mira no HUD; W muda o vento no HUD;
      - segurar e soltar Espaço dispara: a cratera aparece onde o tiro cai, e o alvo perde vida;
      - o movimento da spec 002 continua funcionando.
  - Requisitos: R11.1, R11.2, R11.3, R11.4, R11.6
  - Verificado em 2026-12-01, no Chromium headless, com teclas por CDP (seed 20261127):
    - C e T criam lutadores, com uma linha cada no HUD; o nono mostra
      `erro: máximo de 8 lutadores na cena`;
    - ↑ muda a mira no HUD e W sorteia o vento (`vento → 74`);
    - segurar e soltar Espaço dispara: a cratera aparece onde o tiro cai e o hash do terreno muda;
      um tiro curto ao lado de um alvo tira vida do alvo e do atirador (100 → 69);
    - ← → continuam andando.

- [x] **T10. Cliente: mira, carga, projétil, explosão e clique**
  - O que fazer:
    - `client/src/combat/`: `AimView`, `PowerBarView`, `ProjectileView` e `ExplosionView`.
    - Na cena: desenhar a mira e a barra do lutador controlado, o projétil em voo e o clarão nos
      eventos `explosion`.
    - Clique: `explode` com a `BAZOOKA` no ponto sob o cursor, com o clarão e o redesenho.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - a mira gira com ↑/↓ e espelha ao virar;
      - a barra enche ao segurar Espaço e some ao disparar;
      - o projétil aparece em voo e desvia com o vento;
      - o clarão aparece na explosão;
      - o clique causa cratera, dano e empurrão; arremessar um alvo na água ou para fora do mapa o
        mata.
  - Requisitos: R11.5, R11.7, RNF (cliente não decide)
  - Verificado em 2026-12-01, no Chromium headless, com teclas e cliques por CDP (seed 20261127):
    - a mira aparece a 40 px do lutador e gira com ↑; a barra enche durante a carga e some no
      disparo; o projétil aparece em voo;
    - o clique ao lado de um alvo mostra o clarão, abre a cratera, tira vida (100 → 75) e o
      arremessa (`no ar`); com o alvo colado na borda direita, ele sai do mapa e morre
      (`morto (fora do mapa)`).
    - **Pendente na máquina do usuário:** o desvio do projétil pelo vento a olho, o espelhamento da
      mira ao virar e o arremesso na água (cobertos pelos testes do shared).

- [x] **T11. Referência do tiro na tecla V e desempenho**
  - O que fazer:
    - Tecla V: além das referências das specs 001 e 002, roda `runShotReference()` e mostra no HUD
      `ref. tiro <hash do estado> / <hash do terreno>`.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - V mostra os hashes iguais aos congelados em `simulation/reference.test.ts`, no **Chrome e no
        Firefox**;
      - o HUD mostra ≥ 60 FPS durante o voo e a explosão, na máquina do usuário.
  - Requisitos: R10.1 (navegadores), RNF (60 FPS)
  - Verificado em 2026-12-01, no Chromium headless: V mostra `ref. tiro 456498b7 / 9e386413`,
    igual a `SHOT_REFERENCE_HASH` e `SHOT_REFERENCE_TERRAIN_HASH`, junto com as referências das
    specs 001 (`6ec8dcde`) e 002 (`8204f6aa`).
  - Verificado pelo usuário em 2026-12-01, na máquina dele: os hashes da tecla V batem no Firefox,
    e a cena mantém 60 FPS durante o voo e a explosão. O Chromium headless renderiza por software
    e não serve para medir FPS.

- [x] **T12. Fechamento da spec**
  - O que fazer:
    - Conferir a tabela de cobertura abaixo contra os testes e as verificações manuais.
    - Anotar no `design.md` os valores de balanceamento que mudarem na cena de teste e as escolhas
      feitas na implementação (e atualizar os hashes congelados, se for o caso).
    - Status desta spec para "Concluído" e `ROADMAP.md` para "Concluída".
  - Verificação:
    - `npm test`, `npm run lint` e `npm run bench` passam.
    - Todo critério de aceite tem uma tarefa marcada `[x]`.
  - Requisitos: todos (revisão)
  - Feito em 2026-12-01: `npm test` (320 testes), `npm run lint` e `npm run bench` passam (passo com
    projétil ≈ 0,005 ms; com explosão ≈ 0,024 ms). Todo critério de aceite tem tarefa `[x]`,
    conferido contra a tabela abaixo. Nenhum valor de balanceamento mudou na cena de teste; as
    escolhas feitas na implementação estão em "Notas da implementação", no `design.md`.

## Cobertura dos critérios de aceite

| Requisito | Tarefas |
|---|---|
| R1.1, R1.2, R1.4 | T3 |
| R1.3 | T2 |
| R1.5 | T7 |
| R2.1–R2.3, R2.5 | T3 |
| R2.4 | T7 |
| R3.1 | T4 |
| R3.2 | T3 (lutador), T7 (mundo) |
| R3.3 | T3 (lutador), T4 (projétil) |
| R4.1, R4.2, R4.5, R4.6 | T4 |
| R4.3 | T4 (projétil), T7 (personagens ignoram o vento) |
| R4.4 | T5 |
| R5.1–R5.3 | T5 |
| R6.1 | T6 |
| R6.2 | T7 |
| R7.1 | T7 |
| R7.2–R7.5 | T6 |
| R8.1, R8.2, R8.5 | T6 |
| R8.3, R8.4 | T7 |
| R9.1, R9.2 | T2 (parâmetros), T4–T6 (uso só via `WEAPONS`) |
| R10.1 | T1 (trigonometria), T8 (Node), T11 (navegadores) |
| R10.2 | T7 |
| R10.3 | T8 |
| R11.1–R11.4, R11.6 | T9 |
| R11.5, R11.7 | T10 |
| RNF lógica no shared, cliente não decide | T1–T8, T10 |
| RNF < 1 ms / < 2 ms | T8 |
| RNF 60 FPS | T11 |
| RNF números centralizados | T2 |
