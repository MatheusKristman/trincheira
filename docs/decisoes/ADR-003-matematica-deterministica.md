# ADR-003: Matemática determinística em `shared/`

**Status:** Aceito
**Data:** 2026-11-27
**Spec de origem:** 001-terreno-destrutivel

## Contexto

Cliente e servidor simulam o jogo com o mesmo código de `shared/` (ADR-001, ADR-002). No
multiplayer, cada cliente gera o terreno a partir da seed e prevê as jogadas, enquanto o servidor
decide o resultado. Se os dois calcularem valores diferentes, mesmo que só no último dígito, um pixel
ou uma trajetória pode divergir, e a divergência cresce a cada turno.

Em JavaScript, as operações `+`, `-`, `*`, `/`, `%` e `Math.sqrt` seguem o IEEE-754 com arredondamento
correto e dão o mesmo resultado em qualquer motor. Já `Math.sin`, `Math.cos`, `Math.pow`, `Math.exp`,
`Math.log` e afins são "aproximadas pela implementação" na especificação ECMAScript. V8 (Chrome e
Node), SpiderMonkey (Firefox) e JavaScriptCore (Safari) podem devolver resultados diferentes para a
mesma entrada. O operador `**` tem o mesmo problema que o `Math.pow`.

## Decisão

- Todo o código de `shared/` usa só operações exatas:
  - `+ - * / %`;
  - comparações;
  - operações de bits;
  - `Math.sqrt`, `Math.floor`, `Math.ceil`, `Math.round`, `Math.trunc`, `Math.abs`, `Math.min`,
    `Math.max`, `Math.sign`, `Math.imul`, `Math.fround` e `Math.clz32`.
- Ficam proibidos em `shared/`:
  - `Math.sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `asinh`,
    `acosh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log2`, `log10`, `pow`, `cbrt` e `hypot`;
  - os operadores `**` e `**=`.
- A regra é verificada pelo lint, no bloco `shared-determinism` do `eslint.config.js`, e coberta por
  testes em `tooling/eslint-rules.test.ts`. Ela entra junto com a spec 001.
- Quando a física precisar de trigonometria (mira, trajetória e empurrão, a partir da spec 003),
  `shared/` terá funções próprias e determinísticas, por exemplo uma tabela de seno e cosseno ou
  polinômios com só aritmética básica. Elas serão cobertas por valores de referência nos testes.
- O cliente pode usar qualquer função em código de apresentação (animação, câmera, efeitos), desde que
  isso não decida resultado de jogo.

## Alternativas consideradas

- **Servidor envia o estado em vez de os clientes recalcularem:** resolve o terreno inicial, que tem
  cerca de 3,7 MB, comprimível. Mas não resolve a previsão das jogadas no cliente e aumenta o tráfego.
  Continua possível como complemento: o hash do terreno permite detectar divergência e ressincronizar.
- **Aritmética de ponto fixo (inteiros) em todo o `shared/`:** é a garantia mais forte, mas deixa o
  código mais verboso. As operações básicas de ponto flutuante já são determinísticas, então não vale
  o custo agora.
- **Só documentar a regra:** seria esquecida na primeira fórmula de trajetória. A spec 000 já
  estabeleceu que regras de determinismo são automáticas.

## Consequências

- A geração de terreno usa value noise (só aritmética) em vez de senoides.
- A spec 003 precisa incluir funções trigonométricas determinísticas antes da física de projéteis.
- O `shared/src/rng.ts` troca `2 ** 32` por `0x100000000`.
- Testes com valores de referência (hashes e sequências) continuam sendo a forma de detectar mudanças
  de comportamento. A verificação entre motores é feita no Node pelos testes e no navegador pela cena
  de teste.
