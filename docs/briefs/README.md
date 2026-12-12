# Briefs

Um brief é a ordem de serviço de uma thread de implementação: um arquivo por unidade de trabalho (normalmente um PR). Vale para o modo manual com T3 Code. No modo automático o orquestrador cola o mesmo conteúdo no prompt da thread.

## Regras

- **Quem escreve:** só o orquestrador/planejador, a partir de [`_template.md`](_template.md). Threads de implementação só leem.
- **Onde vive:** em `main`. As worktrees das threads partem de `main`, então o brief precisa estar commitado lá antes de a thread abrir.
- **Nome:** `<marco>-<NN>-<slug>.md`, por exemplo `M1-02-manifest-parser.md`. `NN` é a ordem de execução dentro do marco.
- **Branch:** `<marco em minúsculas>/<slug>`, por exemplo `m1/manifest-parser`.
- **Um brief, um PR.** Se o brief não cabe em ~400 linhas alteradas fora de testes, quebre em dois.
- **Brief é imutável depois de despachado**, exceto o campo Status. Mudou o escopo no meio do caminho: feche o brief e escreva um novo.

## Status

O planejador atualiza o campo Status no próprio brief, em commits `docs(plans): ...` direto na `main`.

| Status | Significa |
| --- | --- |
| `pendente` | Escrito, ainda não despachado |
| `em andamento` | Thread aberta, branch existe |
| `em review` | Thread entregou relatório, planejador está revisando |
| `ajustar` | Review reprovou, correção em andamento |
| `merged` | PR integrado em `main` |
| `descartado` | Cancelado, com motivo na linha de Status |

## Índice

O planejador mantém a lista abaixo em ordem de execução.

| Brief | Thread | Depende de | Roda junto com | Status |
| --- | --- | --- | --- | --- |
| _nenhum ainda_ | | | | |
