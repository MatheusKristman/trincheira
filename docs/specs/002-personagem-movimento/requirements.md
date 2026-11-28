# Requisitos: Personagem e movimento

**Spec:** 002-personagem-movimento
**Status:** Aprovado

## Contexto

Os personagens são as peças da partida (ver `docs/produto/visao.md`). No turno, o jogador escolhe um
personagem vivo, anda, pula e se posiciona para atirar. Água e queda para fora do mapa matam na hora.
Esta spec cria um personagem genérico que anda, pula, cai e morre sobre o terreno destrutível da spec
001, e acrescenta a água com nível fixo.

Ficam para outras specs:
- os atributos de cada clã (vida, velocidade, pulo duplo) — spec 006, mas o personagem já nasce
  **parametrizável**;
- o dano e o empurrão de explosões — spec 003;
- os turnos e a subida da água na morte súbita — spec 004.

O movimento é simulação de jogo. No multiplayer (spec 005), o cliente envia só a **intenção**
(andar, pular), e o servidor simula o resultado. Por isso, toda a lógica fica em `shared/`, roda em
passo fixo de 1/60 s e precisa dar resultado idêntico, bit a bit, em qualquer motor JavaScript
(ADR-003). Personagens **atravessam uns aos outros**, como no Worms, e não colidem entre si.

## Histórias de usuário

### R1. Estado do personagem
**Como** sistema do jogo, **quero** representar cada personagem com um estado simples, **para** simular, sincronizar e desenhar.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE representar o personagem com posição, velocidade, direção (esquerda/direita), vida, se está vivo, se está no chão e a causa da morte, quando houver.
2. O SISTEMA DEVE representar o corpo do personagem por uma área de colisão de tamanho fixo, usada para colidir com o terreno e com a água.
3. O SISTEMA DEVE aceitar parâmetros por personagem: vida máxima (padrão 100) e multiplicador de velocidade ao andar (padrão 1,0), para que a spec 006 aplique os atributos dos clãs sem mudar a simulação.
4. O SISTEMA DEVE representar o estado como dado simples, serializável em JSON e restaurável sem perda.

### R2. Posicionamento no mapa
**Como** sistema do jogo, **quero** colocar um personagem sobre o terreno, **para** começar a partida ou testar o movimento.

**Critérios de aceite (EARS):**
1. QUANDO um personagem for posicionado numa coluna do mapa, O SISTEMA DEVE colocá-lo em pé sobre a superfície mais alta dessa coluna, com vida máxima e no chão.
2. SE a coluna não tiver terreno acima da água, ou se não houver espaço livre para o corpo do personagem, ENTÃO O SISTEMA DEVE recusar o posicionamento com um erro.

### R3. Andar
**Como** jogador, **quero** andar para a esquerda e para a direita, **para** me posicionar antes de atirar.

**Critérios de aceite (EARS):**
1. ENQUANTO o personagem estiver vivo e no chão, QUANDO receber a intenção de andar para um lado, O SISTEMA DEVE movê-lo nesse sentido com a velocidade base multiplicada pelo multiplicador de velocidade e virá-lo para esse lado.
2. ENQUANTO o personagem andar, O SISTEMA DEVE mantê-lo apoiado no chão: subir automaticamente desníveis de até um limite de altura (degrau) e descer rampas seguindo o terreno.
3. SE o desnível à frente for maior que o degrau máximo, ENTÃO O SISTEMA DEVE parar o personagem como numa parede, sem atravessar o terreno.
4. QUANDO o personagem andar para além de uma borda (sem chão à frente dentro do degrau de descida), O SISTEMA DEVE fazê-lo cair.
5. ENQUANTO o personagem estiver no ar, O SISTEMA DEVE ignorar a intenção de andar.
6. QUANDO receber a intenção de virar sem andar, O SISTEMA DEVE mudar só a direção do personagem.

### R4. Pular
**Como** jogador, **quero** pular para frente e para trás, **para** atravessar buracos e subir obstáculos.

**Critérios de aceite (EARS):**
1. ENQUANTO o personagem estiver vivo e no chão, QUANDO receber a intenção de pulo para frente, O SISTEMA DEVE lançá-lo com uma velocidade fixa para cima e no sentido para o qual está virado.
2. ENQUANTO o personagem estiver vivo e no chão, QUANDO receber a intenção de pulo para trás, O SISTEMA DEVE lançá-lo mais alto e com menor alcance, no sentido oposto ao que está virado, sem mudar a direção do personagem.
3. ENQUANTO o personagem estiver no ar, O SISTEMA DEVE ignorar novas intenções de pulo e de andar (sem controle no ar).
4. QUANDO o personagem no ar bater a cabeça no terreno, O SISTEMA DEVE zerar a velocidade para cima e deixá-lo cair.
5. QUANDO o personagem no ar bater lateralmente no terreno, O SISTEMA DEVE zerar a velocidade horizontal e deixá-lo cair.
6. QUANDO o personagem tocar o chão vindo de cima, O SISTEMA DEVE pousá-lo, zerando a velocidade.

### R5. Gravidade e queda
**Como** jogador, **quero** que os personagens caiam quando não há chão, **para** que buracos e bordas importem.

**Critérios de aceite (EARS):**
1. ENQUANTO o personagem não tiver chão sob os pés, O SISTEMA DEVE acelerá-lo para baixo pela gravidade, até uma velocidade máxima de queda.
2. QUANDO o terreno sob um personagem parado for destruído, O SISTEMA DEVE fazê-lo cair no passo de simulação seguinte.
3. O SISTEMA NÃO DEVE permitir que um personagem atravesse o terreno, em nenhuma velocidade.

### R6. Dano de queda
**Como** jogador, **quero** que quedas altas machuquem, **para** que posicionar-se tenha risco.

**Critérios de aceite (EARS):**
1. QUANDO o personagem pousar com velocidade de impacto acima de um limite, O SISTEMA DEVE reduzir a vida em proporção ao excesso de velocidade.
2. QUANDO o personagem pousar com velocidade de impacto igual ou abaixo do limite, O SISTEMA NÃO DEVE causar dano.
3. QUANDO a vida chegar a zero ou menos, O SISTEMA DEVE marcar o personagem como morto, com a causa "queda".
4. O SISTEMA DEVE arredondar o dano para um número inteiro e nunca deixar a vida negativa.

### R7. Água
**Como** jogador, **quero** água no fundo do mapa, **para** que cair nela seja um risco real.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE ter um nível de água configurável por partida, medido a partir do fundo do mapa.
2. QUANDO qualquer parte da área de colisão de um personagem tocar a água, O SISTEMA DEVE matá-lo imediatamente, com a causa "água", independentemente da vida.
3. O SISTEMA DEVE desenhar a água sobre o fundo do mapa, na altura do nível configurado.
4. O SISTEMA DEVE gerar mapas procedurais com toda a superfície inicial acima do nível de água padrão, para que nenhum personagem comece numa coluna alagada.

### R8. Sair do mapa
**Como** jogador, **quero** que cair para fora do mapa mate, **para** que as bordas sejam perigosas.

**Critérios de aceite (EARS):**
1. QUANDO o personagem sair inteiramente pela borda esquerda ou direita do mapa, O SISTEMA DEVE matá-lo, com a causa "fora do mapa".
2. QUANDO o personagem subir acima do topo do mapa, O SISTEMA NÃO DEVE matá-lo; ele continua sob a gravidade e volta a cair.
3. ENQUANTO o personagem estiver morto, O SISTEMA DEVE ignorar todas as intenções e não simulá-lo mais.

### R9. Determinismo
**Como** desenvolvedor, **quero** que o movimento seja reproduzível, **para** que cliente e servidor cheguem ao mesmo resultado.

**Critérios de aceite (EARS):**
1. QUANDO o mesmo estado inicial e a mesma sequência de intenções forem simulados no mesmo terreno, O SISTEMA DEVE produzir o mesmo estado final, bit a bit, em qualquer motor JavaScript.
2. O SISTEMA DEVE avançar a simulação só em passos fixos de 1/60 s, sem depender do tempo real nem da taxa de quadros.
3. O SISTEMA DEVE ter, nos testes, cenários de referência (terreno, intenções e estado final) que falham se o comportamento do movimento mudar.

### R10. Cena de teste do personagem
**Como** desenvolvedor, **quero** controlar um personagem na cena de teste, **para** validar o movimento e ajustar os números.

**Critérios de aceite (EARS):**
1. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor pressionar a tecla de criar personagem com o cursor sobre o mapa, O SISTEMA DEVE posicionar (ou reposicionar) o personagem na coluna sob o cursor.
2. ENQUANTO houver um personagem vivo, QUANDO o desenvolvedor segurar as setas esquerda e direita, O SISTEMA DEVE enviar a intenção de andar enquanto a tecla estiver pressionada.
3. ENQUANTO houver um personagem vivo, QUANDO o desenvolvedor pressionar Enter ou Backspace, O SISTEMA DEVE enviar a intenção de pulo para frente ou para trás.
4. O SISTEMA DEVE desenhar o personagem com uma indicação de direção e a água no nível configurado.
5. O SISTEMA DEVE exibir no HUD a vida, o estado (no chão, no ar ou morto, com a causa) e o hash do estado do personagem.
6. ENQUANTO a cena de teste estiver ativa, O SISTEMA DEVE manter as explosões por clique da spec 001, para testar a queda em crateras.

## Requisitos não funcionais

- Lógica de movimento 100% em `shared/`, determinística (ADR-003), em passo fixo e coberta por testes.
- O cliente nunca decide o movimento: só converte teclas em intenções e desenha o estado.
- Desempenho: simular 8 personagens (o máximo do 2x2) deve custar menos de 1 ms por passo de 1/60 s em máquina de desenvolvimento comum.
- A cena de teste deve manter os mesmos 60 FPS da spec 001 com o personagem em movimento.
- Valores numéricos (velocidades, gravidade, degrau, limite e escala do dano de queda, nível da água) ficam centralizados em constantes do `shared/`, para ajuste de balanceamento.

## Fora de escopo / ideias futuras

- Atributos dos clãs: vida e velocidade diferentes, pulo duplo e gravidade reduzida dos Aliens, Robôs
  que afundam na água (spec 006).
- Dano e empurrão de explosões nos personagens (spec 003).
- Turnos, escolha do personagem do turno, tempo de turno e os 3 s após o tiro (spec 004).
- Subida da água na morte súbita (spec 004).
- Escolha automática de pontos de nascimento para todos os personagens da partida (spec 004).
- Colisão entre personagens, escorregar em rampas, controle no ar e paraquedas.
- Corda e demais itens de movimento do arsenal (spec 006).
- Sprites, animações e sons finais; nesta spec, o desenho é provisório.
- Sincronização pela rede (spec 005).

## Perguntas em aberto

- Valores iniciais de velocidade, gravidade, pulo, degrau e dano de queda. A proposta é definir no
  design, comparando com o Worms, e ajustar na cena de teste.
- A câmera da cena de teste deve seguir o personagem automaticamente ou continuar livre, com arrasto?
  A proposta é manter livre, com uma tecla para centralizar no personagem.
