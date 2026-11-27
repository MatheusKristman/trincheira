# Requisitos: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Em revisão

## Contexto

O terreno destrutível é o pilar central do jogo (ver `docs/produto/visao.md`). Ele precisa ser
representado de forma idêntica no cliente e no servidor, por isso a lógica fica em `shared/`
e o cliente só desenha.

## Histórias de usuário

### R1. Representação do terreno
**Como** sistema do jogo, **quero** saber se qualquer ponto do mapa é sólido, **para** calcular colisões de personagens e projéteis.

**Critérios de aceite:**
1. O SISTEMA DEVE representar o terreno como uma grade de pixels com largura e altura definidas, onde cada pixel é sólido ou vazio.
2. QUANDO for consultado um ponto dentro do mapa, O SISTEMA DEVE informar se ele é sólido.
3. SE for consultado um ponto fora dos limites do mapa, ENTÃO O SISTEMA DEVE tratá-lo como vazio.
4. O SISTEMA DEVE aceitar coordenadas não inteiras, arredondando para o pixel correspondente.

### R2. Geração do mapa
**Como** jogador, **quero** mapas com relevo variado, **para** que cada partida tenha posições diferentes.

**Critérios de aceite:**
1. QUANDO um mapa for gerado com uma seed, O SISTEMA DEVE criar um relevo contínuo (morros e vales) a partir dessa seed.
2. QUANDO a mesma seed for usada duas vezes, O SISTEMA DEVE gerar exatamente o mesmo terreno.
3. O SISTEMA DEVE manter uma faixa vazia no topo do mapa (céu) e garantir que o terreno não toque a borda superior.
4. QUANDO for fornecida uma imagem de mapa (canal alfa), O SISTEMA DEVE criar o terreno a partir dela, considerando sólido todo pixel com alfa acima de 50%.

### R3. Destruição
**Como** jogador, **quero** que explosões abram buracos no terreno, **para** mudar o mapa com minhas jogadas.

**Critérios de aceite:**
1. QUANDO uma explosão de raio R acontecer no ponto P, O SISTEMA DEVE tornar vazios todos os pixels a distância ≤ R de P.
2. SE a explosão atingir parcialmente fora do mapa, ENTÃO O SISTEMA DEVE alterar apenas os pixels dentro dos limites.
3. QUANDO o terreno for alterado, O SISTEMA DEVE informar a região retangular afetada, para que o cliente redesenhe só essa área.

### R4. Renderização
**Como** jogador, **quero** ver o terreno e os buracos imediatamente, **para** entender o estado do mapa.

**Critérios de aceite:**
1. QUANDO a cena carregar, O SISTEMA DEVE desenhar o terreno com uma textura de preenchimento e uma borda superior (grama) diferenciada.
2. QUANDO o terreno for alterado, O SISTEMA DEVE atualizar o desenho no mesmo frame.
3. ENQUANTO estiver em modo de teste, QUANDO o jogador clicar no mapa, O SISTEMA DEVE criar uma explosão de raio 40 no ponto clicado.
4. O SISTEMA DEVE manter pelo menos 60 FPS em um mapa de 2560x1440 com uma explosão por segundo, em um notebook comum.

## Requisitos não funcionais

- Lógica 100% em `shared/`, determinística e testada.
- Consulta de pixel em tempo constante.

## Fora de escopo / ideias futuras

- Água, lava, terreno indestrutível (vigas/metal) e materiais diferentes.
- Partículas e detritos de explosão.
- Desabamento/gravidade do terreno solto.
- Editor de mapas desenhado pelo jogador.

## Perguntas em aberto

- Tamanho padrão do mapa: proposta de 2560x1440 com câmera que segue a ação. Confirmar.
