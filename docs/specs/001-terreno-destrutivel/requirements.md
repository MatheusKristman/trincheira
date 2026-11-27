# Requisitos: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Aprovado

## Contexto

O terreno destrutível é o pilar central do jogo (ver `docs/produto/visao.md`): explosões abrem
buracos, personagens andam e caem sobre ele, e água ou queda para fora do mapa matam. Esta spec
cria o terreno, a geração de mapas, a destruição por explosões e uma cena de teste para ver e
experimentar tudo isso. Personagens, projéteis e água ficam para as specs 002 e 003.

No multiplayer (spec 005), o servidor é autoritativo, mas cliente e servidor precisam enxergar o
mesmo terreno: os dois geram o mapa a partir da mesma seed e aplicam as mesmas explosões. Por isso
toda a lógica fica em `shared/` e precisa dar resultado **idêntico, bit a bit, em qualquer motor
JavaScript** (Node, Chrome, Firefox, Safari). Funções como `Math.sin`, `Math.cos` e `Math.pow`
podem variar no último dígito entre motores e não podem decidir quais pixels são sólidos. O cliente
só desenha.

## Histórias de usuário

### R1. Representação do terreno
**Como** sistema do jogo, **quero** saber se qualquer ponto do mapa é sólido, **para** calcular colisões de personagens e projéteis.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE representar o terreno como uma grade de pixels de 2560x1440, em que cada pixel é sólido ou vazio.
2. QUANDO for consultado um ponto dentro do mapa, O SISTEMA DEVE informar se ele é sólido.
3. SE for consultado um ponto fora dos limites do mapa, ENTÃO O SISTEMA DEVE tratá-lo como vazio.
4. QUANDO for consultado um ponto com coordenadas não inteiras, O SISTEMA DEVE usar o pixel que contém o ponto (o pixel `(i, j)` cobre de `i` até antes de `i + 1` e de `j` até antes de `j + 1`).
5. O SISTEMA DEVE informar se um pixel sólido está na superfície, ou seja, tem um pixel vazio logo acima.

### R2. Geração procedural do mapa
**Como** jogador, **quero** mapas com relevo variado, **para** que cada partida tenha posições diferentes.

**Critérios de aceite (EARS):**
1. QUANDO um mapa for gerado com uma seed, O SISTEMA DEVE criar um relevo de morros e vales em que cada coluna tem uma única superfície: sólido da superfície até o fundo do mapa, sem cavernas nem ilhas flutuantes.
2. QUANDO a mesma seed for usada duas vezes, O SISTEMA DEVE gerar exatamente o mesmo terreno, em qualquer motor JavaScript.
3. QUANDO seeds diferentes forem usadas, O SISTEMA DEVE gerar terrenos diferentes.
4. O SISTEMA DEVE manter uma faixa vazia no topo do mapa (céu), garantindo que nenhuma coluna tenha terreno nessa faixa.
5. O SISTEMA DEVE manter terreno sólido em todas as colunas, com uma espessura mínima a partir do fundo do mapa.
6. O SISTEMA DEVE limitar a diferença de altura da superfície entre colunas vizinhas, evitando paredes verticais (o limite exato fica no design).

### R3. Mapa a partir de imagem
**Como** criador de mapas, **quero** criar o terreno a partir de uma imagem, **para** desenhar mapas à mão além dos gerados.

**Critérios de aceite (EARS):**
1. QUANDO forem fornecidos os pixels de uma imagem (RGBA) com o tamanho do mapa, O SISTEMA DEVE criar o terreno considerando sólido todo pixel com alfa maior ou igual a 128 (de 0 a 255) e vazio os demais.
2. SE a imagem tiver tamanho diferente do mapa ou dados incompletos, ENTÃO O SISTEMA DEVE recusar a criação com um erro que informe o tamanho esperado e o recebido.
3. O SISTEMA DEVE aceitar, a partir da imagem, qualquer formato de relevo, incluindo cavernas e ilhas. As regras de R2.1 e R2.4 a R2.6 valem só para mapas gerados.

### R4. Destruição por explosão
**Como** jogador, **quero** que explosões abram buracos no terreno, **para** mudar o mapa com minhas jogadas.

**Critérios de aceite (EARS):**
1. QUANDO uma explosão de raio R acontecer no ponto P, O SISTEMA DEVE tornar vazios todos os pixels cujo centro esteja a uma distância menor ou igual a R de P, e só eles.
2. O SISTEMA DEVE aceitar coordenadas e raios não inteiros para a explosão.
3. SE a explosão atingir parcialmente ou totalmente fora do mapa, ENTÃO O SISTEMA DEVE alterar apenas os pixels dentro dos limites, sem erro.
4. SE o raio for zero, negativo ou não finito, ou se o centro não for finito, ENTÃO O SISTEMA DEVE recusar a explosão com um erro.
5. QUANDO o terreno for alterado, O SISTEMA DEVE informar o menor retângulo que contém os pixels alterados, para que o cliente redesenhe só essa área.
6. QUANDO uma explosão não alterar nenhum pixel (área já vazia), O SISTEMA DEVE informar que nada mudou.

### R5. Determinismo e verificação do estado
**Como** desenvolvedor, **quero** garantir que cliente e servidor tenham o mesmo terreno, **para** que o multiplayer não divirja.

**Critérios de aceite (EARS):**
1. QUANDO a mesma sequência de explosões for aplicada ao mesmo terreno inicial, O SISTEMA DEVE produzir o mesmo terreno, bit a bit, em qualquer motor JavaScript.
2. O SISTEMA DEVE calcular uma impressão digital (hash) do estado do terreno, igual para terrenos iguais, para comparar estados entre cliente, servidor e testes.
3. O SISTEMA DEVE ter, nos testes, impressões digitais de referência para seeds e sequências de explosões fixas, que falham se a geração ou a destruição mudarem de comportamento.
4. O SISTEMA NÃO DEVE usar, na lógica de terreno, funções matemáticas cujo resultado pode variar entre motores JavaScript (como `Math.sin`, `Math.cos`, `Math.pow`, `Math.exp`, `Math.log`).

### R6. Renderização
**Como** jogador, **quero** ver o terreno e os buracos imediatamente, **para** entender o estado do mapa.

**Critérios de aceite (EARS):**
1. QUANDO a cena carregar, O SISTEMA DEVE desenhar o terreno com um preenchimento texturizado e uma faixa de superfície (grama) com aparência diferente, acompanhando o relevo.
2. QUANDO o terreno for alterado, O SISTEMA DEVE atualizar o desenho no mesmo frame, redesenhando só a área alterada.
3. QUANDO uma explosão expuser terreno que antes era interno, O SISTEMA DEVE desenhar essa nova borda com a mesma aparência do preenchimento, sem grama.
4. O SISTEMA DEVE desenhar o céu (área vazia) atrás do terreno, para que os buracos fiquem visíveis.

### R7. Cena de teste do terreno
**Como** desenvolvedor, **quero** uma cena para experimentar o terreno, **para** validar a geração, a destruição e o desempenho antes das próximas specs.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE oferecer uma cena de teste do terreno acessível no modo de desenvolvimento.
2. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor clicar com o botão esquerdo no mapa, O SISTEMA DEVE criar uma explosão de raio 40 no ponto do mapa correspondente ao clique, considerando a posição e o zoom da câmera.
3. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor arrastar com o botão direito, O SISTEMA DEVE mover a câmera pelo mapa, sem mostrar área fora dos limites do mapa.
4. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor usar a roda do mouse, O SISTEMA DEVE aplicar zoom centrado no cursor, entre o zoom que mostra o mapa inteiro e 2x.
5. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor pressionar a tecla de novo mapa, O SISTEMA DEVE gerar um mapa com uma nova seed.
6. ENQUANTO a cena de teste estiver ativa, QUANDO o desenvolvedor pressionar a tecla de mapa por imagem, O SISTEMA DEVE carregar um mapa de exemplo criado a partir de imagem.
7. ENQUANTO a cena de teste estiver ativa, O SISTEMA DEVE exibir a seed (ou a origem do mapa), os FPS e a impressão digital do terreno atual.

## Requisitos não funcionais

- Lógica de terreno 100% em `shared/`, determinística e coberta por testes (regras do `CLAUDE.md`).
- Consulta de pixel em tempo constante.
- Desempenho: pelo menos 60 FPS na cena de teste, com o mapa de 2560x1440 e uma explosão por segundo, em notebook com GPU integrada e navegador desktop moderno.
- Desempenho da lógica: uma explosão de raio 100 deve ser aplicada em menos de 1 ms em máquina de desenvolvimento comum.
- Memória: o estado do terreno deve ocupar no máximo cerca de 4 MB.
- A verificação de determinismo entre motores (R5.1) deve incluir pelo menos Node e um navegador.

## Fora de escopo / ideias futuras

- Água, nível da água e morte súbita (specs 002 e 004).
- Personagens, projéteis e colisão física (specs 002 e 003).
- Cavernas e ilhas flutuantes em mapas gerados; ruído mais elaborado (Perlin/Simplex).
- Terreno indestrutível (vigas, metal) e materiais diferentes.
- Partículas, detritos e efeitos visuais de explosão.
- Desabamento ou gravidade de terreno solto.
- Arte final do terreno e temas de mapa; nesta spec as texturas são provisórias.
- Editor de mapas e envio de imagens pelo jogador.
- Tamanhos de mapa diferentes de 2560x1440.
- Sincronização do terreno pela rede (spec 005).

## Perguntas em aberto

- A regra de R5.4 (sem funções matemáticas variáveis entre motores) deve valer para todo o
  `shared/`, inclusive a física das specs 002 e 003, com bloqueio no lint e um ADR? A proposta é
  decidir isso no design desta spec, porque afeta as próximas.
- Relação entre o relevo gerado e o nível da água (spec 002): o vale mais baixo deve ficar acima da
  água inicial? Não bloqueia esta spec, mas pode exigir um parâmetro de altura mínima da superfície.
