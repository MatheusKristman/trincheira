---
description: Implementa a próxima tarefa pendente de uma spec aprovada
argument-hint: <NNN-nome-da-spec> [Tn]
---

Spec alvo: $ARGUMENTS

1. Leia `CLAUDE.md` e os três arquivos da spec (`requirements.md`, `design.md`, `tasks.md`).
2. Se `tasks.md` não estiver com status "Aprovado", pare e avise.
3. Escolha a tarefa indicada (ex.: T3) ou, se nenhuma foi indicada, a primeira com `[ ]`. Diga qual vai fazer.
4. Implemente **somente** essa tarefa, seguindo o design. Se o design estiver errado ou incompleto, pare e proponha a alteração na spec antes de continuar.
5. Escreva ou atualize os testes. Rode `npm test` e `npm run lint` e corrija até passarem.
6. Marque a tarefa com `[x]` em `tasks.md`. Se for a última, mude o status para "Concluído" e atualize o ROADMAP.
7. Termine com um resumo curto: o que mudou, como verificar manualmente e uma sugestão de mensagem de commit (Conventional Commits, em inglês). Não comece a próxima tarefa.
