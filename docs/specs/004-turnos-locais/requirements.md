# Requisitos: Turnos locais

**Spec:** 004-turnos-locais
**Status:** Aprovado

## Contexto

Com o terreno (001), o movimento (002) e o tiro (003) prontos, falta a **partida**. Esta spec cria
uma partida 1x1 jogada por duas pessoas no mesmo computador, revezando o teclado. As regras seguem
`docs/produto/visao.md`:
- cada lado controla **4 personagens**;
- o jogador escolhe qual personagem vivo joga o turno;
- o turno dura 45 s, e depois do tiro restam 3 s para se reposicionar;
- o vento muda a cada turno;
- depois do turno 15, a água sobe a cada rodada (morte súbita);
- perde quem fica sem personagens vivos.

Ao concluir esta spec, o jogo fica testável de ponta a ponta. É o marco do roadmap para validar se é
divertido antes do multiplayer.

Os personagens ainda são genéricos (sem clãs), e a única arma é a bazuca da spec 003. As regras da
partida ficam em `shared/`, em passo fixo e determinísticas (ADR-003, ADR-004, ADR-005). Na spec
005, o servidor vai rodar exatamente estas regras, recebendo pela rede as intenções do jogador da
vez.

## Histórias de usuário

### R1. Partida
**Como** jogador, **quero** começar uma partida 1x1 num mapa novo, **para** jogar com um amigo no mesmo computador.

**Critérios de aceite (EARS):**
1. QUANDO uma partida começar, O SISTEMA DEVE criar dois times de 4 personagens cada, num mapa gerado pela seed da partida, com o nível de água padrão.
2. O SISTEMA DEVE usar a seed da partida, e só ela, para todas as escolhas sorteadas: mapa, posições iniciais, time que começa e vento de cada turno.
3. O SISTEMA DEVE representar o estado da partida como dado simples, serializável em JSON e restaurável sem perda, com hash próprio.
4. O SISTEMA DEVE distinguir os times por cor em todos os desenhos e no HUD.

### R2. Posicionamento inicial
**Como** jogador, **quero** que os personagens comecem espalhados pelo mapa, **para** que nenhum time comece em vantagem.

**Critérios de aceite (EARS):**
1. QUANDO uma partida começar, O SISTEMA DEVE posicionar os 8 personagens em colunas sorteadas pela seed, em pé sobre o terreno e acima da água, alternando os times na ordem do sorteio.
2. O SISTEMA DEVE manter uma distância horizontal mínima entre quaisquer dois personagens e uma margem mínima das bordas do mapa.
3. SE não houver posições suficientes com a distância mínima, ENTÃO O SISTEMA DEVE reduzi-la aos poucos até caber; SE ainda assim não couber, ENTÃO O SISTEMA DEVE recusar a seed com um erro.

### R3. Ordem dos turnos
**Como** jogador, **quero** que os times se revezem, **para** que a partida seja justa.

**Critérios de aceite (EARS):**
1. QUANDO uma partida começar, O SISTEMA DEVE sortear, pela seed, o time que joga o primeiro turno.
2. QUANDO um turno terminar, O SISTEMA DEVE passar a vez para o outro time.
3. O SISTEMA DEVE contar os turnos da partida e as rodadas (uma rodada = um turno de cada time).

### R4. Personagem do turno
**Como** jogador, **quero** escolher qual personagem joga o turno, **para** usar o que está em melhor posição.

**Critérios de aceite (EARS):**
1. QUANDO um turno começar, O SISTEMA DEVE ativar o próximo personagem vivo do time, em rodízio a partir do último usado por esse time.
2. ENQUANTO o personagem ativo ainda não tiver agido no turno, QUANDO o jogador pressionar Tab, O SISTEMA DEVE ativar o próximo personagem vivo do mesmo time.
3. QUANDO o personagem ativo andar, pular, mudar a mira ou começar a carregar o tiro, O SISTEMA DEVE fixá-lo como personagem do turno e ignorar Tab até o fim do turno.
4. O SISTEMA DEVE aplicar as intenções do jogador só ao personagem ativo; todos os outros personagens, dos dois times, ficam sem intenção.

### R5. Tempo do turno
**Como** jogador, **quero** um tempo limite por turno, **para** que a partida ande.

**Critérios de aceite (EARS):**
1. QUANDO um turno começar, O SISTEMA DEVE iniciar um relógio de 45 s, contado em passos de simulação.
2. ENQUANTO houver um projétil em voo, O SISTEMA DEVE pausar o relógio.
3. QUANDO o personagem ativo disparar, O SISTEMA DEVE trocar o tempo restante por 3 s de recuo, que começam quando o projétil deixar de existir.
4. QUANDO o tempo do turno ou do recuo acabar, O SISTEMA DEVE encerrar o turno; uma carga em andamento é cancelada sem disparo.
5. QUANDO o personagem ativo morrer durante o próprio turno, O SISTEMA DEVE encerrar o turno.

### R6. Um tiro por turno
**Como** jogador, **quero** um único tiro por turno, **para** que cada jogada conte.

**Critérios de aceite (EARS):**
1. QUANDO o personagem ativo disparar, O SISTEMA DEVE recusar novos disparos até o fim do turno.
2. ENQUANTO estiver no recuo, O SISTEMA DEVE continuar aceitando andar e pular.

### R7. Espera entre turnos
**Como** jogador, **quero** que o próximo turno só comece com o mapa parado, **para** não jogar com personagens ainda voando.

**Critérios de aceite (EARS):**
1. QUANDO um turno terminar, O SISTEMA DEVE entrar numa fase de espera em que nenhuma intenção é aplicada.
2. ENQUANTO houver projétil em voo ou algum personagem vivo no ar, O SISTEMA DEVE continuar a espera.
3. QUANDO não houver projétil e todos os personagens estiverem no chão ou mortos, O SISTEMA DEVE encerrar a espera e começar o próximo turno ou o fim da partida.
4. SE a espera passar de um tempo máximo, ENTÃO O SISTEMA DEVE encerrá-la mesmo assim, para a partida nunca travar.

### R8. Vento por turno
**Como** jogador, **quero** que o vento mude a cada turno, **para** que cada tiro exija ajuste.

**Critérios de aceite (EARS):**
1. QUANDO um turno começar, O SISTEMA DEVE sortear o vento pela seed da partida, dentro da faixa da spec 003.
2. O SISTEMA DEVE manter o vento constante durante todo o turno.

### R9. Morte súbita
**Como** jogador, **quero** que a água suba no fim da partida, **para** que ela não se arraste.

**Critérios de aceite (EARS):**
1. QUANDO uma rodada começar depois do turno 15, O SISTEMA DEVE subir o nível da água por uma quantidade fixa.
2. QUANDO a água subir, O SISTEMA DEVE matar imediatamente, com a causa "água", todo personagem cujo corpo passe a tocá-la.
3. O SISTEMA DEVE indicar no HUD que a morte súbita começou e mostrar a água no novo nível.

### R10. Fim da partida
**Como** jogador, **quero** saber quem venceu, **para** que a partida tenha um desfecho.

**Critérios de aceite (EARS):**
1. QUANDO a espera terminar com todos os personagens de um time mortos e algum do outro vivo, O SISTEMA DEVE encerrar a partida com a vitória do outro time.
2. QUANDO a espera terminar com todos os personagens dos dois times mortos, O SISTEMA DEVE encerrar a partida com empate.
3. QUANDO a partida terminar, O SISTEMA DEVE parar de aceitar intenções.

### R11. Telas de início e fim
**Como** jogador, **quero** começar e recomeçar partidas facilmente, **para** jogar várias em sequência.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE ter uma tela inicial com a opção de nova partida em mapa aleatório, usando a seed da URL (`?seed=N`) quando houver.
2. QUANDO a partida terminar, O SISTEMA DEVE mostrar uma tela de resultado com o vencedor (ou empate) e as opções de jogar de novo com outro mapa ou voltar à tela inicial.
3. O SISTEMA DEVE manter a cena de teste das specs anteriores disponível no modo de desenvolvimento.

### R12. Indicadores da partida
**Como** jogador, **quero** ver o estado da partida, **para** saber de quem é a vez e o que está acontecendo.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE mostrar no HUD o time da vez, o relógio do turno (ou do recuo), o número do turno e o vento.
2. O SISTEMA DEVE destacar o personagem ativo no mapa.
3. O SISTEMA DEVE mostrar a vida de cada personagem junto a ele e a vida total de cada time no HUD.
4. QUANDO um turno começar, O SISTEMA DEVE centralizar a câmera no personagem ativo; o arrasto, o zoom e a tecla F continuam funcionando.

### R13. Determinismo
**Como** desenvolvedor, **quero** que a partida seja reproduzível, **para** que o servidor da spec 005 chegue ao mesmo resultado.

**Critérios de aceite (EARS):**
1. QUANDO a mesma seed e a mesma sequência de intenções forem simuladas, O SISTEMA DEVE produzir o mesmo estado final da partida, bit a bit, em qualquer motor JavaScript.
2. O SISTEMA DEVE avançar a partida só em passos fixos de 1/60 s, inclusive os relógios e a espera.
3. O SISTEMA DEVE ter, nos testes, uma partida de referência (seed e intenções) com hashes congelados.

## Requisitos não funcionais

- Regras da partida 100% em `shared/`, determinísticas, em passo fixo e cobertas por testes.
- O cliente nunca decide resultado: só converte teclas em intenções do jogador da vez e desenha.
- A partida mantém 60 FPS na máquina de referência durante toda a partida, inclusive com 8
  personagens e explosões.
- Valores numéricos (tempo do turno, tempo de recuo, tempo máximo da espera, turno de início da morte
  súbita, subida da água por rodada, distância mínima e margem do nascimento) ficam centralizados em
  constantes do `shared/`, para ajuste de balanceamento.

## Fora de escopo / ideias futuras

- Multiplayer online, salas e convite por link (spec 005).
- Clãs, passivas, armas exclusivas, arsenal comum e escolha de arma (spec 006).
- Modo 2x2 e ordem A1 → B1 → A2 → B2 (spec 008).
- Revanche com aceite, troca de clã e placar da série (spec 009).
- Oponente controlado pelo computador.
- Pausa, menu de opções, nomes de jogadores e escolha de cores.
- Câmera que segue o projétil, sons e animações finais.
- Escolha de mapa por imagem na tela inicial (o mapa por imagem continua na cena de teste).
- Replay de partidas.

## Perguntas em aberto

- Valores iniciais: subida da água por rodada, tempo máximo da espera, distância mínima e margem do
  nascimento. A proposta é definir no design e ajustar jogando.
- O relógio continua correndo enquanto o personagem ativo está no ar (pulo ou arremesso) antes do
  tiro? A proposta é que sim: só o projétil em voo pausa o relógio.
- Tab passa pelos personagens em que ordem? A proposta é a ordem fixa do time, pulando os mortos.
