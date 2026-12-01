# Requisitos: Projétil e explosão

**Spec:** 003-projetil-explosao
**Status:** Aprovado

## Contexto

Atirar é o centro do jogo (ver `docs/produto/visao.md`). No turno, o jogador posiciona um
personagem, mira, escolhe a força e dispara. O vento desvia o tiro. A explosão abre uma cratera no
terreno da spec 001, causa dano e arremessa os personagens da spec 002, que podem cair na água ou
sair do mapa.

Esta spec cria **um projétil genérico, no estilo da bazuca**: sofre gravidade e vento e explode no
primeiro contato com o terreno ou com um personagem. Os parâmetros da arma (raio, dano, empurrão,
velocidade e efeito do vento) ficam em dados, para que a spec 006 crie o arsenal sem mudar a
simulação.

Ficam para outras specs:
- a granada, o resto do arsenal comum e as armas exclusivas dos clãs — spec 006;
- os turnos, o tempo de turno, os 3 s para se reposicionar depois do tiro e o sorteio do vento a
  cada turno — spec 004;
- a sincronização pela rede — spec 005.

Como o movimento, o tiro é simulação de jogo. No multiplayer, o cliente envia só a **intenção**
(ângulo e força no momento do disparo), e o servidor simula o resultado. Toda a lógica fica em
`shared/`, em passo fixo de 1/60 s, com resultado idêntico, bit a bit, em qualquer motor JavaScript
(ADR-003, ADR-004).

## Histórias de usuário

### R1. Mira
**Como** jogador, **quero** ajustar o ângulo da mira do meu personagem, **para** escolher para onde atirar.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE guardar no estado de cada personagem um ângulo de mira, relativo à direção para a qual ele está virado, entre um limite para baixo e um limite para cima (de reto para baixo a reto para cima).
2. ENQUANTO o personagem estiver vivo e no chão, QUANDO receber a intenção de subir ou descer a mira, O SISTEMA DEVE mudar o ângulo a uma velocidade fixa por passo, sem passar dos limites.
3. QUANDO o personagem virar, O SISTEMA DEVE manter o ângulo relativo, espelhando a mira para o novo lado.
4. ENQUANTO o personagem estiver no ar ou morto, O SISTEMA DEVE ignorar a intenção de mudar a mira.
5. O SISTEMA DEVE permitir andar e mirar no mesmo passo.

### R2. Força do tiro
**Como** jogador, **quero** carregar a força do tiro, **para** controlar o alcance.

**Critérios de aceite (EARS):**
1. ENQUANTO o personagem estiver vivo e no chão, QUANDO receber a intenção de começar a carregar, O SISTEMA DEVE aumentar a força a cada passo, de zero até o máximo, num tempo fixo.
2. QUANDO receber a intenção de disparar durante a carga, O SISTEMA DEVE disparar com a força acumulada.
3. QUANDO a força chegar ao máximo, O SISTEMA DEVE disparar sozinho, com a força máxima.
4. ENQUANTO o personagem carregar a força, O SISTEMA DEVE ignorar as intenções de andar e de pular.
5. SE o personagem sair do chão ou morrer durante a carga, ENTÃO O SISTEMA DEVE cancelar a carga sem disparar.

### R3. Disparo
**Como** jogador, **quero** disparar um projétil, **para** atingir os inimigos.

**Critérios de aceite (EARS):**
1. QUANDO o disparo acontecer, O SISTEMA DEVE criar o projétil junto ao corpo do atirador, no sentido da mira, com velocidade proporcional à força, até uma velocidade máxima da arma.
2. ENQUANTO houver um projétil em voo, O SISTEMA DEVE recusar um novo disparo.
3. O SISTEMA DEVE representar o projétil como dado simples, serializável em JSON e restaurável sem perda, como o personagem.

### R4. Trajetória e vento
**Como** jogador, **quero** que o tiro siga uma trajetória previsível, desviada pelo vento, **para** que mirar seja uma habilidade.

**Critérios de aceite (EARS):**
1. ENQUANTO o projétil estiver em voo, O SISTEMA DEVE acelerá-lo para baixo pela gravidade e na horizontal pelo vento, multiplicado pela sensibilidade ao vento da arma.
2. O SISTEMA DEVE representar o vento como um valor com sinal (negativo para a esquerda, positivo para a direita), dentro de uma faixa fixa, constante durante todo o voo.
3. O SISTEMA DEVE aplicar o vento só aos projéteis, nunca aos personagens.
4. O SISTEMA NÃO DEVE permitir que um projétil atravesse o terreno ou um personagem, em nenhuma velocidade.
5. QUANDO o projétil subir acima do topo do mapa, O SISTEMA NÃO DEVE removê-lo; ele continua sob a gravidade e o vento.
6. QUANDO o projétil sair pela borda esquerda ou direita do mapa, ou tocar a água, O SISTEMA DEVE removê-lo sem explosão.

### R5. Impacto
**Como** jogador, **quero** que o tiro exploda ao acertar alguma coisa, **para** atingir terreno e personagens.

**Critérios de aceite (EARS):**
1. QUANDO o projétil tocar um pixel sólido do terreno, O SISTEMA DEVE explodi-lo no ponto do contato.
2. QUANDO o projétil tocar o corpo de qualquer personagem vivo, inclusive do mesmo time, O SISTEMA DEVE explodi-lo no ponto do contato.
3. ENQUANTO o projétil ainda não tiver saído do corpo do atirador, O SISTEMA NÃO DEVE explodi-lo por contato com o atirador.

### R6. Explosão no terreno
**Como** jogador, **quero** que a explosão abra uma cratera, **para** que o terreno mude ao longo da partida.

**Critérios de aceite (EARS):**
1. QUANDO uma explosão acontecer, O SISTEMA DEVE abrir no terreno um buraco circular com o raio de explosão da arma, centrado no ponto da explosão, como na spec 001.
2. QUANDO a explosão remover o chão sob um personagem, O SISTEMA DEVE fazê-lo cair no passo seguinte, como na spec 002.

### R7. Dano da explosão
**Como** jogador, **quero** que a explosão machuque quem estiver perto, **para** que acertar perto do alvo valha a pena.

**Critérios de aceite (EARS):**
1. QUANDO uma explosão acontecer, O SISTEMA DEVE causar dano a todo personagem vivo dentro do raio da explosão, inclusive o atirador.
2. O SISTEMA DEVE calcular o dano pela distância entre o centro da explosão e o corpo do personagem: dano máximo da arma com distância zero, caindo linearmente até zero na borda do raio.
3. O SISTEMA DEVE arredondar o dano para um número inteiro e nunca deixar a vida negativa.
4. QUANDO a vida chegar a zero ou menos, O SISTEMA DEVE marcar o personagem como morto, com a causa "explosão".
5. QUANDO uma explosão atingir vários personagens, O SISTEMA DEVE aplicar o dano a todos numa ordem fixa, para que o resultado seja o mesmo em qualquer máquina.

### R8. Empurrão
**Como** jogador, **quero** que a explosão arremesse os personagens, **para** jogá-los na água, para fora do mapa ou em buracos.

**Critérios de aceite (EARS):**
1. QUANDO uma explosão atingir um personagem vivo, O SISTEMA DEVE somar à velocidade dele um empurrão para longe do centro da explosão, com intensidade máxima com distância zero, caindo linearmente até zero na borda do raio.
2. QUANDO o empurrão for aplicado, O SISTEMA DEVE colocar o personagem no ar, sem controle, como num pulo.
3. QUANDO um personagem arremessado pousar, O SISTEMA DEVE aplicar o dano de queda da spec 002.
4. QUANDO um personagem arremessado tocar a água ou sair pela lateral do mapa, O SISTEMA DEVE matá-lo, como na spec 002.
5. SE o centro da explosão coincidir com o centro do personagem, ENTÃO O SISTEMA DEVE empurrá-lo para cima.

### R9. Parâmetros da arma
**Como** sistema do jogo, **quero** descrever a arma por dados, **para** que a spec 006 crie o arsenal sem mudar a simulação.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE descrever a arma por parâmetros: raio da explosão, dano máximo, empurrão máximo, velocidade máxima de disparo e sensibilidade ao vento.
2. O SISTEMA DEVE usar os mesmos parâmetros no disparo, no voo, no impacto, no dano e no empurrão, sem valores da arma espalhados pela simulação.

### R10. Determinismo
**Como** desenvolvedor, **quero** que o tiro seja reproduzível, **para** que cliente e servidor cheguem ao mesmo resultado.

**Critérios de aceite (EARS):**
1. QUANDO o mesmo estado inicial (terreno, personagens, vento) e a mesma sequência de intenções forem simulados, O SISTEMA DEVE produzir o mesmo estado final (terreno, personagens e projétil), bit a bit, em qualquer motor JavaScript.
2. O SISTEMA DEVE avançar o projétil, a explosão e todos os personagens só em passos fixos de 1/60 s, numa ordem fixa dentro do passo.
3. O SISTEMA DEVE ter, nos testes, cenários de referência (terreno, personagens, vento, intenções e estado final) que falham se o comportamento do tiro mudar.

### R11. Cena de teste do tiro
**Como** desenvolvedor, **quero** atirar na cena de teste, **para** validar o tiro e ajustar os números.

**Critérios de aceite (EARS):**
1. ENQUANTO houver um personagem controlado vivo, QUANDO o desenvolvedor segurar as setas para cima ou para baixo, O SISTEMA DEVE enviar a intenção de mudar a mira.
2. ENQUANTO houver um personagem controlado vivo, QUANDO o desenvolvedor segurar e soltar Espaço, O SISTEMA DEVE enviar as intenções de carregar e de disparar.
3. QUANDO o desenvolvedor pressionar a tecla de criar alvo com o cursor sobre o mapa, O SISTEMA DEVE posicionar ali um personagem sem controle, até completar 8 personagens na cena.
4. QUANDO o desenvolvedor pressionar a tecla de vento, O SISTEMA DEVE sortear um vento novo dentro da faixa; o sorteio pode usar aleatoriedade do cliente, porque só escolhe o valor de entrada da simulação.
5. O SISTEMA DEVE desenhar a mira, a barra de força durante a carga, o projétil em voo e a explosão.
6. O SISTEMA DEVE exibir no HUD o vento, o ângulo da mira, a vida e o estado de cada personagem e o hash do estado da simulação.
7. ENQUANTO a cena de teste estiver ativa, O SISTEMA DEVE manter as teclas e as explosões por clique das specs 001 e 002; o clique passa a causar a explosão completa (cratera, dano e empurrão) com os parâmetros da bazuca.

## Requisitos não funcionais

- Lógica do tiro 100% em `shared/`, determinística (ADR-003), em passo fixo (ADR-004) e coberta
  por testes.
- O cliente nunca decide o resultado do tiro: só converte teclas em intenções e desenha o estado.
- Desempenho: um passo com 8 personagens e um projétil em voo deve custar menos de 1 ms em máquina
  de desenvolvimento comum, e o passo com a explosão (cratera, dano e empurrão), menos de 2 ms.
- A cena de teste deve manter 60 FPS durante o voo e a explosão.
- Valores numéricos (velocidades da mira e da carga, limites da mira, faixa do vento, parâmetros da
  bazuca) ficam centralizados em constantes do `shared/`, para ajuste de balanceamento.

## Fora de escopo / ideias futuras

- Granada (quique e pavio), demais armas do arsenal comum e armas exclusivas dos clãs (spec 006).
- Blindagem dos Robôs e outras passivas que mudam o dano ou o empurrão (spec 006).
- Turnos, tempo de turno, 3 s para se reposicionar depois do tiro e sorteio do vento por turno
  (spec 004).
- Mira por mouse e linha de trajetória prevista.
- Câmera que segue o projétil; sons, partículas e animações finais. O desenho desta spec é
  provisório.
- Números de dano flutuantes sobre os personagens.
- Explosões em cadeia (por exemplo, barris) e corpos que explodem (Zumbis, spec 006).
- Sincronização pela rede (spec 005).

## Perguntas em aberto

- Ponto de referência do dano e do empurrão: a proposta é usar o ponto do corpo do personagem mais
  próximo do centro da explosão (um acerto no pé conta como acerto em cheio), e não o centro do corpo.
  Definir no design.
- Tamanho do projétil: um ponto ou um pequeno círculo? A proposta é um ponto, para a colisão seguir
  os pixels como o personagem.
- Valores iniciais: velocidade da mira, tempo de carga, velocidade máxima, gravidade do projétil,
  faixa do vento, raio, dano e empurrão da bazuca. A proposta é definir no design, comparando com o
  Worms, e ajustar na cena de teste.
- Na cena de teste, como escolher qual personagem é controlado quando houver vários? A proposta é que
  a tecla C continue criando o personagem controlado, e os alvos fiquem sem controle.
