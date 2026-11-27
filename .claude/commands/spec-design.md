---
description: Cria o design.md a partir dos requisitos aprovados
argument-hint: <NNN-nome-da-spec>
---

Spec alvo: $ARGUMENTS

1. Leia `CLAUDE.md`, `docs/decisoes/`, `docs/templates/design.md` e `docs/specs/<spec>/requirements.md`.
2. Se o `requirements.md` não estiver com status "Aprovado", pare e avise.
3. Leia o código existente que será afetado (principalmente `shared/`) para o design encaixar no que já existe.
4. Escreva `design.md` seguindo o template: arquitetura por pacote, interfaces em TypeScript, fluxo de dados, decisões com alternativas descartadas, estratégia de testes e tabela de rastreabilidade cobrindo **todos** os requisitos.
5. Respeite as regras do `CLAUDE.md` (determinismo em `shared/`, servidor autoritativo).
6. Se uma decisão for estrutural e afetar outras specs, proponha também um novo ADR em `docs/decisoes/`.
7. Não escreva código de produção. Marque o status como "Em revisão" e peça aprovação.
