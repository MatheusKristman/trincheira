# Trincheira (nome provisório)

Jogo de navegador de artilharia por turnos, inspirado em Worms, com 4 clãs e terreno destrutível.

## Como começar com o Claude Code

1. Copie esta pasta para onde vai ficar o projeto e inicie o git:
   ```bash
   git init && git add . && git commit -m "docs: initial specs and project structure"
   ```
2. Abra o Claude Code na pasta (`claude`). Ele lê o `CLAUDE.md` automaticamente.
3. Revise as specs já escritas e aprove (pode pedir ajustes em linguagem natural):
   - `docs/specs/000-fundacao/`
   - `docs/specs/001-terreno-destrutivel/`
   Ao aprovar, mude o status dos arquivos para "Aprovado" (ou peça ao Claude).
4. Implemente tarefa por tarefa:
   ```
   /implementar 000-fundacao
   ```
   Revise, faça o commit e rode de novo para a próxima tarefa.
5. Para as próximas funcionalidades, siga o ciclo:
   ```
   /spec-requisitos 002-personagem-movimento
   /spec-design 002-personagem-movimento
   /spec-tarefas 002-personagem-movimento
   /implementar 002-personagem-movimento
   ```
6. A qualquer momento: `/status`.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `CLAUDE.md` | Contexto e regras para o Claude Code |
| `docs/produto/visao.md` | Visão do jogo: modos, clãs, counters, pós-partida |
| `docs/specs/ROADMAP.md` | Ordem das specs e status |
| `docs/specs/NNN-*/` | Requisitos, design e tarefas de cada funcionalidade |
| `docs/decisoes/` | ADRs (decisões de arquitetura) |
| `docs/templates/` | Modelos das specs |
| `.claude/commands/` | Comandos personalizados do fluxo SDD |
