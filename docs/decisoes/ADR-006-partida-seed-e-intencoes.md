# ADR-006: Partida definida pela seed e pelas intenções do jogador da vez

**Status:** Aceito
**Data:** 2026-12-01
**Spec de origem:** 004-turnos-locais

## Contexto

A spec 004 cria a partida: mapa, posições iniciais, time que começa, vento por turno e turnos. Na
spec 005, a mesma partida roda no servidor, que decide o resultado, e nos clientes, que preveem e
desenham. Dois pontos precisam estar decididos antes disso:

- **De onde vem tudo que é sorteado.** O mapa já vem da seed (spec 001), mas a partida sorteia
  outras coisas, e isso não pode depender de quem roda nem quebrar se uma spec futura sortear mais
  alguma coisa.
- **O que entra na simulação a cada passo.** Os dois jogadores estão conectados, mas só um joga por
  vez.

## Decisão

- **Uma seed por partida.** O estado inicial inteiro sai dela:
  - o mapa usa a seed direto (`generateTerrain({ seed })`, sem mudança);
  - a partida tem um **RNG próprio**, `createRng((seed ^ MATCH_RNG_SALT) >>> 0)`. Ele sorteia, numa
    ordem fixa e documentada no design, as posições iniciais, o time que começa e o vento de cada
    turno. Specs futuras acrescentam sorteios **no fim** dessa ordem, ou num RNG com outro sal, para
    não mudar as partidas existentes sem querer.
- **O estado do RNG fica no estado da partida** (`MatchState.rng`), como dado simples, e entra no
  hash. Restaurar o estado continua a sequência exatamente de onde parou.
- **Uma intenção por passo: a do jogador da vez.** O `stepMatch` recebe uma única `MatchIntent` e a
  aplica só ao personagem ativo. Os outros personagens não recebem intenção. O cliente local manda
  o teclado. Na spec 005, o servidor usa só a intenção do jogador da vez e descarta as dos outros.
- **Uma partida é reproduzível** a partir da seed mais a lista de intenções por passo, o que serve
  para replay, para os testes e para depurar divergências entre cliente e servidor.

## Alternativas consideradas

- **Reusar o RNG do mapa para a partida:** qualquer mudança na geração do mapa (mais um sorteio)
  mudaria todas as posições e ventos, e vice-versa.
- **Sorteio no cliente** (por exemplo, o cliente sorteia o vento e envia): o resultado dependeria
  de quem sorteia e abriria espaço para trapaça (ADR-001).
- **Intenções de todos os jogadores a cada passo:** desnecessário em jogo por turnos. Exigiria
  definir o que fazer com a intenção de quem não é da vez, e a resposta seria ignorá-la de qualquer
  forma.

## Consequências

- O servidor da spec 005 só precisa da seed e das intenções do jogador da vez para reproduzir a
  partida. O estado inicial pode ser recriado em cada cliente sem transmitir o mapa.
- A cena de teste continua usando o `stepSimulation` direto, com intenções por lutador. Só a
  partida segue este formato.
- No 2x2 (spec 008), "jogador da vez" passa a seguir a ordem A1 → B1 → A2 → B2. O formato de uma
  intenção por passo continua o mesmo.
