---
description: Quebra o design aprovado em tarefas pequenas e verificáveis
argument-hint: <NNN-nome-da-spec>
---

Spec alvo: $ARGUMENTS

1. Leia `docs/templates/tasks.md`, `docs/specs/<spec>/requirements.md` e `docs/specs/<spec>/design.md`.
2. Se o `design.md` não estiver com status "Aprovado", pare e avise.
3. Escreva `tasks.md` com tarefas que:
   - deixem o projeto compilando e os testes passando ao final de cada uma;
   - comecem pela lógica em `shared/` com testes, e só depois a parte visual no cliente;
   - tenham "O que fazer", "Verificação" e "Requisitos" atendidos;
   - sejam pequenas (idealmente menos de ~200 linhas alteradas cada).
4. Confira que todo critério de aceite aparece em pelo menos uma tarefa.
5. Marque o status como "Rascunho" e peça aprovação. Quando aprovado, mude para "Aprovado".
