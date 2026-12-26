# M4-11 · Vista ao sair de grupos e posição do nó de grupo

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m4/group-view` |
| Base | `main` |
| Depende de | M4-08, M4-09 |
| Pode rodar junto com | nada |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

A simulação do roteiro do M4 achou dois defeitos no editor de grupos:

- **Ao sair de um grupo, o nó focado fica fora da tela.** `editor-view.tsx:76` remonta o `Workspace`, que aplica de novo o enquadramento inicial (`workspace.tsx:156-183`) sem olhar `initialFocus`. Como o foco usa `preventScroll` (`workspace.tsx:226`), o nó volta a ter foco mas fica fora da vista, e o arrasto que a pessoa tinha feito antes de entrar no grupo se perde.
- **O nó de grupo nasce em cima de outro nó.** `group-ops.ts:233` põe o nó no canto superior esquerdo da seleção. No modelo de cena, agrupar o Sprite layer com o Pingpong cobre o nó Fill `water`.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md`, seção "Editor de nós"
- `packages/ui/src/node-editor/` (`editor-view.tsx`, `workspace.tsx`, `initial-view.ts`, `group-ops.ts`, `node-placement.ts`)

## Escopo

**Pode editar:** `packages/ui/src/node-editor/` e os testes dele.

**Não pode editar:** qualquer outra coisa.

## O que construir

- **Vista ao subir de nível:**
  - Guarde a vista (x, y, zoom) de cada nível da trilha ao entrar num grupo.
  - Ao voltar, por Esc ou pela trilha, restaure a vista guardada daquele nível.
  - Se não houver vista guardada, ou se o nó de chegada não estiver visível, centralize no nó de chegada sem mudar o zoom.
  - O foco cai no nó de chegada, visível.
- **Posição do nó de grupo:** o nó novo fica no lugar da seleção, sem sobrepor nós que ficaram fora dela.
  - Use o centro da seleção como ponto de partida e o espaço livre mais próximo, como o `node-placement.ts` já faz para a paleta.
  - A ordem do nó na lista de nós não muda: ele continua na posição do primeiro nó selecionado, para preservar o `main.js`.

## Fora do escopo

Qualquer outra mudança no editor.

## Commits esperados

1. `fix(ui): restore the view when leaving a node group`
2. `fix(ui): place a new group node where it overlaps nothing`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- **Testes de navegador:**
  - Arraste a vista, entre num grupo e saia com Esc e depois pela trilha. Nos dois casos a vista volta à de antes e o nó focado está dentro da área visível.
  - Agrupe dois nós do modelo de cena. O nó de grupo não sobrepõe nenhum outro nó, e o `main.js` compilado continua igual ao de antes do agrupamento.
- **No navegador** (`pnpm dev:web`, porta 5591, encerre pelo PID): repita o caso com o Aquário (arrastar até o `angel`, Enter, Esc) e com o modelo de cena (agrupar Sprite layer e Pingpong). Tire capturas.
- Rode `/no-comments` antes do relatório.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
