---
description: Cria ou revisa o requirements.md de uma spec
argument-hint: <NNN-nome-da-spec> [descrição curta]
---

Spec alvo: $ARGUMENTS

1. Leia `CLAUDE.md`, `docs/produto/visao.md`, `docs/specs/ROADMAP.md` e `docs/templates/requirements.md`.
2. Se a pasta `docs/specs/<spec>/` não existir, crie-a. Se já existir um `requirements.md`, revise-o em vez de recriar.
3. Antes de escrever, faça até 5 perguntas objetivas sobre o que estiver ambíguo. Espere as respostas.
4. Escreva `requirements.md` seguindo o template: histórias de usuário numeradas (R1, R2...), critérios de aceite no formato EARS, requisitos não funcionais, fora de escopo e perguntas em aberto.
5. Não escreva design nem código. Não mencione bibliotecas ou classes, a menos que seja uma restrição real.
6. Marque o status como "Em revisão", atualize o ROADMAP e peça aprovação.
