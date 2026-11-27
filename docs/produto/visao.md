# Visão do jogo (GDD resumido)

> Documento vivo. Mudanças de regra de jogo começam aqui e depois viram specs.

## Conceito

Jogo de artilharia por turnos no navegador, inspirado em Worms. Dois lados se enfrentam num mapa
2D com terreno destrutível. Cada clã tem identidade própria e um sistema de counters em ciclo.
Diferencial de plataforma: entrar numa partida por link, sem instalação.

## Modos

### 1x1
- Cada jogador escolhe **um clã** e controla **4 personagens** desse clã.
- O jogador perde quando todos os seus personagens morrem.
- Espelho (mesmo clã dos dois lados) é permitido; times se distinguem por cor.

### 2x2
- Cada jogador escolhe um clã e controla **2 personagens** (4 por time).
- Os dois jogadores do time podem ser de clãs diferentes.
- Ordem de turnos: A1 → B1 → A2 → B2 → repete.
- Fogo amigo: **ligado**.
- Jogador sem personagens vivos vira espectador do time (chat continua ativo).
- O time perde quando os 4 personagens morrem.

## Regras de turno

- O jogador escolhe qual dos seus personagens vivos joga no turno.
- Tempo de turno: 45 s (a ajustar). Após disparar, 3 s para se reposicionar.
- Vento muda a cada turno.
- Morte súbita: após o turno 15, o nível da água sobe a cada rodada.
- Água e queda para fora do mapa matam instantaneamente.

## Clãs

Cada clã tem uma **passiva** e uma **arma exclusiva**, além do arsenal comum (bazuca, granada, corda, ...).

| Clã | Vida | Movimento | Passiva | Arma exclusiva |
|---|---|---|---|---|
| Humanos | 100 | 1.0 | Começa com um item extra (kit médico ou munição) | Ataque aéreo: bombardeio em linha |
| Robôs | 130 | 0.7 | Blindagem: reduz dano de explosão; imune a infecção; afunda na água na hora | Laser: atravessa o terreno em linha reta |
| Aliens | 80 | 1.4 | Pulo duplo / gravidade reduzida | Raio trator: puxa o inimigo |
| Zumbis | 100 | 0.9 | Ao morrer, levanta uma vez com pouca vida (corpo pode explodir) | Ataque infectante: dano por turno |

Tags por clã (usadas pelas regras): Humanos `organico`; Robôs `mecanico`, `pesado`;
Aliens `organico`, `leve`; Zumbis `organico`, `morto-vivo`.

## Counters

Ciclo: **Robôs → Zumbis → Humanos → Aliens → Robôs** (seta = tem vantagem contra).

- Robôs > Zumbis: imunes à infecção; blindagem aguenta explosões de corpos.
- Zumbis > Humanos: infecção não é curada pelo kit médico; reviver anula foco em um alvo.
- Humanos > Aliens: dano em área do ataque aéreo pune pouca vida e mobilidade.
- Aliens > Robôs: raio trator arrasta robôs para a água; mobilidade explora lentidão.
- Neutros: Robôs x Humanos (depende do mapa), Zumbis x Aliens (arma alien desintegra corpo e impede reviver).

Princípios: counters suaves (meta de ~60/40), vindos de mecânicas, visíveis na interface.
Registrar taxa de vitória por confronto para balancear.

## Pós-partida

- Revanche exige aceite de todos os jogadores (timeout de 15 s → volta ao lobby).
- É permitido trocar de clã antes da revanche.
- Placar da série exibido enquanto os mesmos jogadores continuarem em revanche.
- Opções: Partida rápida (matchmaking) e Convidar amigo (link).

## Decisões em aberto

- Nome final do jogo.
- Valores de dano, alcance e efeitos das armas.
- Bônus de combinação de clãs no 2x2 (talvez).
- Ação limitada para jogador eliminado no 2x2 (ex.: soltar caixa de suprimento).
