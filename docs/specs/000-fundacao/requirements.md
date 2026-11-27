# Requisitos: Fundação do projeto

**Spec:** 000-fundacao
**Status:** Aprovado

## Contexto

Antes de qualquer mecânica, o repositório precisa de uma base que siga a arquitetura do ADR-001
(`docs/decisoes/ADR-001-stack.md`) e as regras de código do `CLAUDE.md`: monorepo com `shared/` e
`client/`, TypeScript estrito, testes, um cliente rodando no navegador e garantias automáticas de que
`shared/` continua determinístico e livre de dependências de plataforma. Isso é pré-requisito da
simulação autoritativa no servidor (spec 005), que exige o mesmo resultado no cliente e no servidor.

A fundação também deixa prontas as ferramentas de qualidade (CI, hooks de commit, versão fixa do
Node) e um banco PostgreSQL local em contêiner, para que as specs seguintes não precisem mexer em
infraestrutura. O `server/` só entra na spec 005, e o uso do banco só na spec 010.

## Histórias de usuário

### R1. Ambiente de desenvolvimento
**Como** desenvolvedor, **quero** instalar e rodar o projeto com poucos comandos, **para** começar a trabalhar rápido.

**Critérios de aceite (EARS):**
1. QUANDO o desenvolvedor executar `npm install` na raiz, O SISTEMA DEVE instalar as dependências de todos os pacotes (npm workspaces).
2. QUANDO o desenvolvedor executar `npm run dev`, O SISTEMA DEVE subir o cliente em um servidor local com recarga automática ao salvar arquivos.
3. QUANDO o desenvolvedor executar `npm test`, O SISTEMA DEVE rodar os testes de todos os pacotes e terminar com código de saída diferente de zero se algum teste falhar.
4. QUANDO o desenvolvedor executar `npm run lint`, O SISTEMA DEVE rodar a análise estática, a checagem de tipos e a checagem de formatação em todos os pacotes.
5. SE a análise estática, a checagem de tipos ou a checagem de formatação encontrar problema, ENTÃO O SISTEMA DEVE terminar `npm run lint` com código de saída diferente de zero e indicar o arquivo (e a linha, para análise estática e tipos).
6. QUANDO o desenvolvedor executar `npm run format`, O SISTEMA DEVE reformatar os arquivos do projeto com Prettier.
7. O SISTEMA DEVE permitir rodar `npm run dev` e `npm test` sem o banco de dados ligado.

### R2. Versão do Node fixada
**Como** desenvolvedor, **quero** que todos usem a mesma versão do Node, **para** evitar diferenças entre máquinas e CI.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE declarar no repositório uma única versão LTS do Node.js, legível por gerenciadores de versão comuns e pela CI.
2. SE o desenvolvedor usar uma versão do Node fora da faixa declarada, ENTÃO O SISTEMA DEVE avisar durante o `npm install`.

### R3. Pacote compartilhado
**Como** desenvolvedor, **quero** um pacote `shared` importável pelo cliente, **para** escrever a lógica do jogo uma vez só.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE expor o pacote `@trincheira/shared`, importável a partir de `client/` sem etapa manual de build.
2. O SISTEMA DEVE expor em `shared/` a constante do passo de tempo fixo da simulação, igual a 1/60 s.
3. O SISTEMA DEVE expor em `shared/` as dimensões lógicas do jogo (1280x720).

### R4. Pureza e determinismo de `shared/` garantidos pelo lint
**Como** desenvolvedor, **quero** que o lint bloqueie código não determinístico ou dependente de plataforma em `shared/`, **para** que cliente e servidor sempre cheguem ao mesmo resultado.

**Critérios de aceite (EARS):**
1. SE um arquivo de `shared/` importar `phaser` ou qualquer pacote `colyseus`, ENTÃO O SISTEMA DEVE reprovar `npm run lint`.
2. SE um arquivo de `shared/` usar APIs do navegador (por exemplo `window`, `document`, `requestAnimationFrame`), ENTÃO O SISTEMA DEVE reprovar `npm run lint`.
3. SE um arquivo de `shared/` usar `Math.random()`, ENTÃO O SISTEMA DEVE reprovar `npm run lint` com mensagem indicando o uso do RNG com seed de `shared/`.
4. SE um arquivo de `shared/` ler o relógio ou depender de tempo real (`Date.now()`, `new Date()`, `performance.now()`, `setTimeout`, `setInterval`), ENTÃO O SISTEMA DEVE reprovar `npm run lint` com mensagem explicando a regra de determinismo.
5. O SISTEMA DEVE aplicar as restrições de R4.1 a R4.4 também aos arquivos de teste de `shared/`, exceto quando a exceção estiver declarada explicitamente na configuração.

### R5. Gerador de números aleatórios com seed
**Como** desenvolvedor, **quero** um RNG determinístico com estado salvável, **para** gerar mapas, vento e efeitos que se repetem igual no cliente, no servidor e em replays.

**Critérios de aceite (EARS):**
1. QUANDO dois RNGs forem criados com a mesma seed, O SISTEMA DEVE produzir a mesma sequência de valores.
2. QUANDO dois RNGs forem criados com seeds diferentes, O SISTEMA DEVE produzir sequências diferentes.
3. O SISTEMA DEVE produzir, para uma seed de referência, exatamente a mesma sequência registrada nos testes, em qualquer ambiente (Node e navegador).
4. O SISTEMA DEVE gerar números reais no intervalo [0, 1), inteiros em um intervalo fechado [mín, máx] e reais em um intervalo [mín, máx).
5. SE for pedido um intervalo com mínimo maior que o máximo, ENTÃO O SISTEMA DEVE lançar um erro.
6. QUANDO o estado de um RNG for salvo, O SISTEMA DEVE representá-lo como dado simples serializável em JSON.
7. QUANDO um RNG for restaurado a partir de um estado salvo, O SISTEMA DEVE continuar exatamente a mesma sequência que o RNG original produziria a partir daquele ponto.

### R6. Cliente mínimo
**Como** desenvolvedor, **quero** ver uma cena Phaser no navegador, **para** confirmar que a base funciona.

**Critérios de aceite (EARS):**
1. QUANDO o cliente abrir, O SISTEMA DEVE exibir uma cena Phaser com resolução lógica de 1280x720, escalando para caber na janela e mantendo a proporção.
2. QUANDO a janela for redimensionada, O SISTEMA DEVE reajustar a escala mantendo a proporção.
3. O SISTEMA DEVE exibir na cena um texto que use um valor vindo de `@trincheira/shared` (prova de integração).

### R7. Hooks de pré-commit
**Como** desenvolvedor, **quero** que problemas de lint e formatação sejam barrados antes do commit, **para** manter o histórico limpo.

**Critérios de aceite (EARS):**
1. QUANDO o desenvolvedor fizer um commit, O SISTEMA DEVE checar formatação e lint dos arquivos preparados (staged).
2. SE a checagem de pré-commit falhar, ENTÃO O SISTEMA DEVE bloquear o commit e mostrar os problemas.
3. QUANDO `npm install` for executado em um repositório git, O SISTEMA DEVE instalar os hooks automaticamente, sem passo manual.
4. SE `npm install` for executado fora de um repositório git, ENTÃO O SISTEMA DEVE concluir a instalação sem erro.

### R8. Integração contínua
**Como** desenvolvedor, **quero** que lint e testes rodem automaticamente no GitHub, **para** detectar quebras mesmo quando o hook local for pulado.

**Critérios de aceite (EARS):**
1. QUANDO houver push ou abertura/atualização de pull request no GitHub, O SISTEMA DEVE executar instalação limpa, `npm run lint` e `npm test` via GitHub Actions.
2. O SISTEMA DEVE usar na CI a mesma versão do Node declarada em R2.1.
3. SE qualquer etapa da CI falhar, ENTÃO O SISTEMA DEVE marcar a execução como falha.
4. O SISTEMA DEVE executar a CI sem banco de dados.

### R9. Banco de dados local em contêiner
**Como** desenvolvedor, **quero** subir um PostgreSQL local com um comando, **para** ter o banco pronto quando as specs de contas e ranking começarem.

**Critérios de aceite (EARS):**
1. QUANDO o desenvolvedor executar o comando documentado para subir o banco, O SISTEMA DEVE iniciar um PostgreSQL em contêiner Docker acessível pela máquina local.
2. QUANDO o desenvolvedor executar o comando documentado para parar o banco, O SISTEMA DEVE parar o contêiner mantendo os dados.
3. ENQUANTO o contêiner for recriado, O SISTEMA DEVE preservar os dados em volume persistente, até que o desenvolvedor os apague explicitamente.
4. O SISTEMA DEVE ler usuário, senha, nome do banco e porta de variáveis de ambiente, com um arquivo de exemplo versionado e valores padrão para desenvolvimento (porta padrão 5432).
5. O SISTEMA NÃO DEVE versionar o arquivo de variáveis de ambiente real (`.env`).
6. SE a porta configurada já estiver em uso, ENTÃO O SISTEMA DEVE falhar ao subir o banco com mensagem indicando a porta.
7. O SISTEMA DEVE usar uma versão major fixa do PostgreSQL: a estável mais recente no momento do design.

### R10. Documentação de uso
**Como** desenvolvedor, **quero** um README com os comandos do projeto, **para** não depender de memória ou de conversa.

**Critérios de aceite (EARS):**
1. O SISTEMA DEVE documentar no `README.md` os pré-requisitos (Node na versão fixada, Docker) e os comandos de instalação, desenvolvimento, testes, lint, formatação e banco.

## Requisitos não funcionais

- TypeScript com `strict: true` em todos os pacotes.
- `shared/` não pode depender de tipos do DOM: a checagem de tipos do pacote deve falhar se APIs do navegador forem usadas.
- Toda lógica em `shared/` tem teste (regra do `CLAUDE.md`); nesta spec, o RNG.
- `npm test` e `npm run lint` devem rodar em menos de 30 s em máquina de desenvolvimento comum nesta fase.
- O projeto deve funcionar em Linux (incluindo WSL2) e macOS.
- Navegadores-alvo: desktop moderno (versões recentes de Chrome, Firefox, Edge e Safari). Mobile fica fora de escopo.
- Nenhum segredo real é versionado; credenciais do banco local são apenas para desenvolvimento.

## Fora de escopo / ideias futuras

- Servidor Colyseus e pacote `server/` (spec 005).
- Qualquer código que conecte ao banco, migrações e esquema (spec 010).
- Deploy, ambientes de homologação/produção e CD.
- Banco de dados na CI.
- Cobertura de testes mínima obrigatória na CI (pode entrar depois).
- Contêiner para o cliente ou para o ambiente de desenvolvimento inteiro (devcontainer).
- Suporte a navegadores mobile e a controles por toque.

## Perguntas em aberto

- Nenhuma. Resolvidas na revisão: desktop moderno como alvo; PostgreSQL na versão estável mais recente, porta padrão 5432; repositório git e remoto já configurados.
