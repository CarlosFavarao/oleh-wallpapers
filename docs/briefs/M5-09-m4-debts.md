# M5-09 · Dívidas pequenas do M4

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m5/m4-debts` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M5-08, M5-10, M5-11 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design` se mexer em tela |
| Status | em andamento |

## Objetivo

Fechar duas dívidas do M4 que o operador vai encontrar no roteiro do Windows:

1. Depois de importar um `.oleh`, o app continua no wallpaper anterior até recarregar, e o "Undo" de remover continua na tela.
2. Um Pingpong novo vem com `To` 1, e o movimento quase não aparece.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md`
- `docs/plans/M4.md`, seção Dívidas anotadas no M4
- `docs/wallpaper-api.md`: grafo de cena e nós de movimento (Pingpong)
- `packages/engine/src/graph/catalog.ts`: os padrões dos nós
- `apps/web/src/`: o fluxo de import (procure por `importOleh`, `import` e o reducer do store)

## Escopo

**Pode editar:**

- `apps/web/src/` e `packages/ui/src/`, no fluxo de import e no aviso de Undo
- `packages/engine/src/graph/catalog.ts` e os testes dele, só nos padrões dos nós de movimento

**Não pode editar:** `docs/`, a spec, o resto do engine e os wallpapers. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Import abre o importado.**
  - Depois de importar um `.oleh` com sucesso, o app abre o wallpaper importado: preview, painel e editor.
  - O aviso de Undo de uma remoção anterior some, porque o Undo depois do import cria uma cópia (roteiro do M4, passo de importação).
  - Se o import falhar, nada muda e o erro aparece como hoje.
- **Padrões dos nós de movimento.**
  - O Pingpong novo nasce com um `To` que dá movimento visível numa grade comum, por exemplo a largura de um sprite pequeno atravessando um trecho da tela.
  - Revise os outros nós de movimento do catálogo pelo mesmo critério.
  - **Antes de mudar um padrão:** confira se `graph.json` grava os valores das portas ou depende do padrão do catálogo.
    - Se um grafo salvo que omite a porta mudaria de comportamento, a mudança afeta grafos existentes (o Aquário e os do usuário). Nesse caso pare com `BLOCKED` e a proposta.
    - Se os valores ficam gravados, siga.

## Fora do escopo

- As outras dívidas do M4.
- Testes de navegador instáveis.

## Commits esperados

1. `fix(web): open the imported wallpaper and drop the stale undo`, com o escopo que bater com os arquivos (`web` ou `ui`)
2. `fix(engine): give motion nodes defaults that visibly move`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Um teste para cada dívida, que falha sem a correção.
- **Playground** (`pnpm dev:web`, na porta indicada no despacho): remova um wallpaper (o aviso de Undo aparece), importe um `.oleh` e confira que o importado abre e o aviso some. Adicione um Pingpong num grafo e veja o movimento. Mande os prints com os caminhos absolutos no relatório.
- `/web-design-guidelines` roda no review do orquestrador, não aqui.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos, caminhos dos prints>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
