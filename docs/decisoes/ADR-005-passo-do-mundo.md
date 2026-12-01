# ADR-005: Passo único do mundo, com ordem fixa e terreno mutável

**Status:** Aceito
**Data:** 2026-12-01
**Spec de origem:** 003-projetil-explosao

## Contexto

Até a spec 002, cada passo simulava um único personagem (`stepCharacter`). A partir da spec 003, num
mesmo passo, vários lutadores mexem na mira e andam, um projétil voa e uma explosão altera o
terreno, causa dano e empurra todo mundo. O resultado depende da **ordem** dessas coisas. Por
exemplo, dois lutadores tentam disparar no mesmo passo, ou uma explosão atinge vários personagens.

Na spec 005, o servidor roda o jogo, e o cliente prevê as jogadas. Os dois precisam seguir a mesma
ordem. A spec 004 (turnos) e a 006 (armas) vão acrescentar regras a esse mesmo passo.

O terreno tem 2560 × 1440 células (3,7 MB). O ADR-004 pede funções puras que devolvem um estado novo,
mas copiar o terreno a cada passo é inviável.

## Decisão

- **Uma função de passo:** `stepSimulation(estado, intenções, mundo) → { estado, eventos }` é o
  único ponto de entrada da simulação de uma partida. Cliente, servidor e testes chamam a mesma
  função.
- **Ordem fixa dentro do passo, documentada no design de cada spec que a altera:**
  1. os lutadores, em ordem de índice: arma e depois movimento;
  2. o projétil: voo e impacto;
  3. as explosões resultantes;
  4. o contador de passos.

  A spec 004 acrescenta as regras de turno nesse mesmo esquema.
- **Estado das entidades:** lutadores, projétil, vento e contador de passos são **dados simples e
  imutáveis**, serializáveis em JSON, com hash próprio (`simulationHash`).
- **Terreno:** fica no `World` e é **alterado no lugar** pelas explosões, como já acontece com o
  `carveCircle` da spec 001. Ele tem hash próprio (`terrainHash`), calculado só quando necessário.
- **Eventos:** o passo devolve **eventos** (disparo, explosão com o retângulo alterado, projétil
  perdido) só para a apresentação. Eles não fazem parte do estado nem do hash e podem ser recriados
  rodando o mesmo passo.

## Alternativas consideradas

- **Cada entidade com seu passo, orquestrado por quem chama:** a ordem ficaria espalhada entre
  cliente e servidor e poderia divergir.
- **Terreno imutável, copiado a cada passo ou a cada explosão:** dá pureza total, mas custa 3,7 MB
  por cópia. Uma estrutura persistente (blocos com cópia na escrita) é possível, mas complexa demais
  para o ganho atual.
- **Guardar a última explosão no estado, para o cliente desenhar:** mistura apresentação com regra e
  muda o hash por um detalhe visual.

## Consequências

- O `stepSimulation` não é puro em relação ao terreno. Quem precisar voltar no tempo (previsão com
  correção na spec 005, replay com retrocesso) precisa guardar uma cópia do terreno ou refazer o
  passo a partir de uma cópia anterior. A spec 005 decide a estratégia.
- Comparar cliente e servidor exige os dois hashes: `simulationHash` a cada passo, ou quando for
  conveniente, e `terrainHash` depois das explosões.
- As specs seguintes acrescentam regras ao passo sem criar laços próprios. A spec 006 estende o
  `SimulationState` e a ordem do passo. A partida (spec 004) **envolve** o passo do mundo: o
  `stepMatch` chama o `stepSimulation` exatamente uma vez por passo e acrescenta turnos, relógios e
  morte súbita antes e depois dessa chamada (ver ADR-006). *Atualizado em 2026-12-01, na spec 004.*
