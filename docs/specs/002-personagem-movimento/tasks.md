# Tarefas: Personagem e movimento

**Spec:** 002-personagem-movimento
**Status:** Concluído
**Design:** ./design.md

> Cada tarefa deve caber em uma sessão curta, deixar o projeto compilando e ter verificação clara.
> Ao fim de cada tarefa, `npm test` e `npm run lint` devem passar.

- [x] **T1. Mundo e nível da água**
  - O que fazer:
    - `shared/src/world.ts`: `World`, `DEFAULT_WATER_LEVEL` (100) e `waterY`.
    - `shared/src/terrain/generate.ts`: exportar `DEFAULT_MIN_THICKNESS`.
    - Exportar pelo `index.ts`.
    - `shared/src/world.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - `waterY` igual a `terrain.height - waterLevel`, com o nível padrão e com outro nível;
      - `DEFAULT_MIN_THICKNESS > DEFAULT_WATER_LEVEL`;
      - em 50 seeds, toda coluna do mapa gerado tem a superfície acima de `waterY` com o nível
        padrão.
    - `npm run lint` passa.
  - Requisitos: R7.1, R7.4

- [x] **T2. Constantes do movimento e terreno em texto para testes**
  - O que fazer:
    - `shared/src/character/constants.ts`, com todos os valores da tabela do design.
    - `shared/src/testing/asciiTerrain.ts`: monta um `Terrain` a partir de linhas de texto (`#`
      sólido, `.` vazio). Não é exportado pelo `index.ts`.
    - `shared/src/testing/asciiTerrain.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - largura e altura iguais às do desenho;
      - pixels sólidos e vazios nas posições desenhadas;
      - erro para linhas de tamanhos diferentes ou caracteres desconhecidos.
    - `npm run lint` passa, com o `asciiTerrain` sob as mesmas regras de determinismo do `shared/`.
  - Requisitos: RNF (números centralizados), base dos testes de R3–R8

- [x] **T3. Colisão da caixa do personagem**
  - O que fazer:
    - `shared/src/character/collision.ts`: `boxCollides` e `isSupported`, com a caixa de 12x20 do
      design.
    - `collision.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - caixa livre, encostada (sem colidir) e sobreposta por 1 px em cada lado;
      - coordenadas fracionárias (`x = 10,9` e `y = 30,5` usam `floor`);
      - caixa parcialmente e totalmente fora do mapa (fora é vazio);
      - `isSupported` com chão logo abaixo, com 1 px de folga e sem chão.
    - `npm run lint` passa.
  - Requisitos: R1.2

- [x] **T4. Estado do personagem, posicionamento e hash**
  - O que fazer:
    - `shared/src/character/character.ts`: `Facing`, `DeathCause`, `CharacterParams`,
      `CharacterState`, `placeCharacter` e `characterHash`.
    - Exportar pelo `index.ts`.
    - `character.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - `placeCharacter` em chão plano, em degrau e numa ilha (fica na superfície mais alta), com
        vida máxima, `grounded`, vivo e `vx = vy = 0`;
      - `RangeError` em coluna alagada, coluna vazia e coluna sem espaço para o corpo;
      - parâmetros parciais aplicados sobre os padrões (vida máxima 150, multiplicador 1,4);
      - `JSON.parse(JSON.stringify(state))` igual ao original e com o mesmo hash;
      - o hash muda ao alterar qualquer campo, inclusive os parâmetros;
      - o hash é sempre 8 dígitos hexadecimais.
    - `npm run lint` passa.
  - Requisitos: R1.1, R1.3, R1.4, R2.1, R2.2

- [x] **T5. Passo de simulação: intenções, morto e física no ar**
  - O que fazer:
    - `shared/src/character/step.ts`: `CharacterIntent`, `NO_INTENT` e `stepCharacter` com:
      - personagem morto devolvendo o mesmo estado;
      - virar sem andar no chão;
      - no ar: intenções ignoradas, gravidade até `MAX_FALL_SPEED`, subpassos de ≤ 1 px por eixo
        (x depois y), batida lateral, batida de cabeça e pouso (sem dano por enquanto).
    - Andar e pular ainda não fazem nada além de virar (vêm em T6 e T7).
    - Exportar pelo `index.ts`.
    - `step.test.ts`, com os casos desta tarefa.
  - Verificação:
    - `npm test` passa, cobrindo:
      - morto: qualquer intenção devolve estado igual, sem simular;
      - `face` muda só o `facing`;
      - queda livre: `vy` cresce `GRAVITY` por passo e para em `MAX_FALL_SPEED`;
      - queda na velocidade máxima sobre chão de 1 px de espessura pousa sem atravessar;
      - no ar com `vx ≠ 0` contra uma parede: `vx` zera e continua caindo;
      - subindo contra um teto: `vy` zera e volta a cair;
      - pouso zera `vx` e `vy` e marca `grounded`;
      - intenções de andar e pular no ar não mudam a trajetória;
      - `stepCharacter` não altera o estado recebido.
    - `npm run lint` passa.
  - Requisitos: R3.5, R3.6, R4.3, R4.4, R4.5, R4.6, R5.1, R5.3, R8.3, R9.2

- [x] **T6. Andar: degraus, rampas, paredes, bordas e chão destruído**
  - O que fazer:
    - Em `stepCharacter`: o algoritmo de andar do design, em pedaços de ≤ 1 px, com subida de
      degrau, descida de rampa, parada na parede e queda na borda.
    - Checagem de apoio no início do passo (chão destruído → no ar com `vy = 0`).
    - Casos novos em `step.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - em chão plano, anda 1 px por passo, e 1,4 px com multiplicador 1,4 (soma exata em 10 passos);
      - andar vira o personagem para o lado do movimento;
      - sobe um degrau de 5 px e para diante de um de 6 px, sem entrar no terreno;
      - desce uma rampa de 3 px por coluna sem sair do chão;
      - anda para além de uma borda e cai com `vx = 0`;
      - um `carveCircle` sob o personagem parado o faz ficar no ar no passo seguinte.
    - `npm run lint` passa.
  - Requisitos: R3.1, R3.2, R3.3, R3.4, R5.2, R5.3

- [x] **T7. Pulos para frente e para trás**
  - O que fazer:
    - Em `stepCharacter`: pulo para frente e para trás com `JUMP_FORWARD`/`JUMP_BACKWARD`,
      relativos ao `facing`; o pulo para trás não vira o personagem.
    - Casos novos em `step.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo, em chão plano e para os dois lados:
      - pulo para frente: altura máxima e alcance iguais aos esperados (~31 px e ~70 px, valores
        exatos fixados no teste);
      - pulo para trás: altura ~76 px, alcance ~44 px no sentido oposto, `facing` mantido;
      - um segundo pulo durante o voo é ignorado;
      - os dois pulos pousam no mesmo nível sem dano (vale depois de T8, e o teste é revisado lá).
    - `npm run lint` passa.
  - Requisitos: R4.1, R4.2, R4.3

- [x] **T8. Dano de queda**
  - O que fazer:
    - No pouso de `stepCharacter`: dano de queda com `FALL_DAMAGE_SPEED` e
      `FALL_DAMAGE_PER_SPEED`, `Math.round`, vida mínima 0 e morte com causa `fall`.
    - Casos novos em `step.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - impacto igual ao limite não causa dano;
      - impacto acima do limite tira o dano exato, arredondado;
      - queda na velocidade máxima tira 35;
      - com vida baixa, a vida vai a 0 (nunca negativa) e o personagem morre com causa `fall`;
      - os dois pulos em chão plano não causam dano.
    - `npm run lint` passa.
  - Requisitos: R6.1, R6.2, R6.3, R6.4

- [x] **T9. Morte na água e fora do mapa**
  - O que fazer:
    - Em `stepCharacter`: checagem de água e de bordas laterais a cada subpasso (andando e no ar);
      nenhuma checagem acima do topo.
    - Casos novos em `step.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - cair na água mata com causa `water`, com vida cheia, no subpasso em que o corpo toca a linha;
      - andar rampa abaixo até a água também mata;
      - sair inteiramente pela esquerda e pela direita mata com causa `out-of-map`; com metade do
        corpo para fora, continua vivo;
      - um pulo para trás saindo acima do topo do mapa volta a cair e pousa vivo;
      - depois de morto, nenhum passo muda o estado.
    - `npm run lint` passa.
  - Requisitos: R7.2, R8.1, R8.2, R8.3

- [x] **T10. Cenário de referência e benchmark**
  - O que fazer:
    - `shared/src/character/reference.ts`: `REFERENCE_SCRIPT` e `runCharacterReference`, cobrindo
      andar nos dois sentidos, rampas, os dois pulos, uma explosão sob o personagem e uma queda longa
      com dano.
    - Exportar pelo `index.ts`.
    - `reference.test.ts` com os hashes congelados do estado final e dos checkpoints.
    - `step.bench.ts`: 8 personagens andando e pulando no mapa completo.
  - Verificação:
    - `npm test` passa, e rodar duas vezes dá os mesmos hashes.
    - O teste confere que o roteiro passou pelos casos previstos (ao menos um pouso com dano, uma
      queda causada pela explosão e os dois sentidos de andar), para o cenário não ficar trivial.
    - Mudar uma constante de movimento faz o `reference.test.ts` falhar (conferido à mão e
      revertido).
    - `npm run bench` mostra média abaixo de 1 ms por passo para os 8 personagens.
    - `npm run lint` passa.
  - Requisitos: R9.1, R9.3, RNF (< 1 ms para 8 personagens, determinismo)

- [x] **T11. Cliente: laço de passos fixos e intenções do teclado**
  - O que fazer:
    - `client/src/sim/FixedStepLoop.ts`: acumulador de tempo real para passos de `FIXED_DT`, no
      máximo 5 por quadro.
    - `client/src/character/keyboardIntent.ts`: setas seguradas → `walk`; Enter e Backspace (na
      descida da tecla) → `jump`, consumido no passo seguinte.
    - Ainda sem uso na cena.
  - Verificação:
    - `npm run lint` passa (inclui a checagem de tipos do cliente).
    - `npm test` passa.
    - Revisão do código: o `FixedStepLoop` guarda a sobra do acumulador entre quadros, descarta o
      excesso acima de 5 passos e não chama `step` com `delta` menor que um passo.
  - Requisitos: R9.2, R10.2, R10.3

- [x] **T12. Água na cena de teste**
  - O que fazer:
    - `client/src/terrain/WaterView.ts`: faixa azul semitransparente de `waterY` até o fundo, por cima
      do terreno.
    - Na `TerrainTestScene`: criar o `World` com o terreno atual e `DEFAULT_WATER_LEVEL`; recriar a
      água nas trocas de mapa (N, I, V).
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - a água aparece no fundo, na altura do nível padrão, nos três tipos de mapa;
      - no mapa gerado, nenhuma coluna da superfície fica abaixo da água;
      - zoom e arrasto continuam funcionando.
  - Requisitos: R7.3

- [x] **T13. Personagem na cena de teste**
  - O que fazer:
    - `client/src/character/CharacterView.ts`: corpo 12x20 com "olho" do lado do `facing`, cinza
      quando morto.
    - Na `TerrainTestScene`:
      - tecla C: `placeCharacter` na coluna sob o cursor (posiciona ou reposiciona); erro no HUD;
      - `update` usando `FixedStepLoop` + `keyboardIntent` + `stepCharacter`;
      - tecla F: centraliza a câmera no personagem;
      - HUD: vida, estado (`no chão`, `no ar`, `morto (causa)`) e `characterHash`;
      - troca de mapa remove o personagem;
      - tecla V: além do cenário de terreno, roda `runCharacterReference()` e mostra no HUD
        `ref. personagem <hash>`;
      - explosões por clique continuam iguais.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - C posiciona sobre o terreno sob o cursor; C de novo reposiciona; C sobre a água mostra o erro;
      - setas andam subindo e descendo morros e param em paredes altas;
      - Enter e Backspace fazem os dois pulos;
      - explodir sob o personagem o faz cair; cair num buraco fundo tira vida no HUD;
      - cavar até a água e cair nela mata (`morto (água)`); sair pela lateral mata
        (`morto (fora do mapa)`);
      - F centraliza no personagem, e o arrasto continua livre;
      - V mostra o hash da referência do personagem igual ao congelado em `reference.test.ts`, no
        **Chrome e no Firefox**;
      - o HUD mostra ≥ 60 FPS com o personagem andando e pulando.
  - Requisitos: R9.1 (navegadores), R10.1, R10.2, R10.3, R10.4, R10.5, R10.6, RNF (cliente não
    decide, 60 FPS)
  - Verificado em 2026-11-28, no Chromium headless, com teclas e cliques por CDP (seed 20261127):
    - C posiciona sob o cursor; andar sobe o morro; Enter e Backspace pulam (`no ar` no HUD);
    - um poço de 5 explosões sob o personagem o derruba com dano (vida 100 → 65); cavar até a água
      o mata (`morto (água)`, desenho cinza); andar para fora pela esquerda mata
      (`morto (fora do mapa)`);
    - C sobre um poço cavado até a água mostra o erro no HUD. Com o cursor sobre a água de uma
      coluna que ainda tem chão acima dela, o personagem é posicionado nesse chão (R2.1: vale a
      coluna, não o ponto do cursor);
    - V mostra `ref. personagem 8204f6aa`, igual ao `CHARACTER_REFERENCE_HASH`, e a troca de mapa
      remove o personagem;
    - F centraliza no personagem, respeitando os limites da câmera.
    - **Pendente na máquina do usuário:** Firefox (hash da V), paredes altas no navegador e os
      60 FPS. O Chromium headless renderiza por software (26–40 FPS) e não serve para medir FPS.

- [x] **T14. Fechamento da spec**
  - O que fazer:
    - Conferir a tabela de cobertura abaixo contra os testes e as verificações manuais.
    - Anotar no `design.md` os valores de balanceamento que mudarem na cena de teste (e atualizar os
      hashes congelados, se for o caso).
    - Status desta spec para "Concluído" e `ROADMAP.md` para "Concluída".
  - Verificação:
    - `npm test`, `npm run lint` e `npm run bench` passam.
    - Todo critério de aceite tem uma tarefa marcada `[x]`.
  - Requisitos: todos (revisão)
  - Feito em 2026-11-28: `npm test` (225 testes), `npm run lint` e `npm run bench` passam (8
    personagens: ≈0,01 ms por passo). Todo critério de aceite tem tarefa `[x]`, conferido contra a
    tabela abaixo. Nenhum valor de balanceamento mudou na cena de teste; as escolhas feitas na
    implementação estão em "Notas da implementação", no `design.md`.
  - **Pendente, na máquina do usuário:** as verificações manuais de T13 que o Chromium headless não
    cobre (Firefox, paredes altas no navegador e 60 FPS).

## Cobertura dos critérios de aceite

| Requisito | Tarefas |
|---|---|
| R1.1, R1.3, R1.4 | T4 |
| R1.2 | T2 (constantes), T3 |
| R2.1, R2.2 | T4 |
| R3.1–R3.4 | T6 |
| R3.5, R3.6 | T5 |
| R4.1, R4.2 | T7 |
| R4.3 | T5, T7 |
| R4.4–R4.6 | T5 |
| R5.1 | T5 |
| R5.2 | T6 |
| R5.3 | T5 (queda), T6 (andar) |
| R6.1–R6.4 | T8 |
| R7.1 | T1 |
| R7.2 | T9 |
| R7.3 | T12 |
| R7.4 | T1 |
| R8.1, R8.2 | T9 |
| R8.3 | T5, T9 |
| R9.1 | T10 (Node), T13 (navegadores) |
| R9.3 | T10 |
| R9.2 | T5 (shared), T11 (cliente) |
| R10.1–R10.6 | T13 (R10.2 e R10.3 também em T11) |
| RNF lógica no shared, cliente não decide | T1–T10, T13 |
| RNF < 1 ms para 8 personagens | T10 |
| RNF 60 FPS | T13 |
| RNF números centralizados | T1, T2 |
