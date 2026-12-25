# M3-07 · Tela de nós com altura de verdade

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m3/node-stage-height` |
| Base | `main` |
| Depende de | M3-05 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design` dentro do `docs/design.md` |
| Status | em andamento |

## Objetivo

O review do M3-05 mediu a tela de nós com 241 a 387 px de altura em janelas comuns de notebook (1280×720, 1280×800, 900×800), porque as propriedades e os parâmetros ocupam o resto do painel. Com o Aquário a tela vira uma faixa estreita. O `design.md` diz que a tela "ocupa o espaço livre"; este brief faz isso ser verdade sem esconder os parâmetros, que o autor ajusta ao vivo enquanto edita.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md`, seções Layout e Editor de nós (atualizada para este brief)
- `apps/web/src/playground/side-panel.tsx` e `side-panel.module.css`
- `packages/ui/src/node-editor/` (layout, `editor-view.tsx`, `initial-view.ts`)

## Escopo

**Pode editar:**

- `apps/web/src/playground/`
- `packages/ui/src/node-editor/` (layout, enquadramento e posição de nós novos da paleta)
- `packages/ui/src/primitives/`, se um componente de seção recolhível fizer falta e servir a outros lugares

**Não pode editar:** `docs/`, `packages/engine`, `packages/wallpapers` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- Com a aba Nodes ativa, a tela de nós tem no mínimo 60% da altura útil do painel e fica com todo o espaço que sobrar.
- Propriedades e parâmetros dividem o resto numa área com rolagem própria, sem empurrar a tela.
- "Parameters" vira seção recolhível com `<details>`/`<summary>`, aberta por padrão. O estado aberto ou fechado vale para a sessão do wallpaper (sobrevive à troca de aba e ao fork do rascunho, não precisa sobreviver ao reload).
- O enquadramento inicial (`initialFrame`) continua certo com a tela nova: o modelo de nós abre inteiro em 1280×720 e 900×800, e o Aquário abre em zoom 0,5 com o `output` visível.
- Abaixo de 1100 px (gaveta) vale a mesma regra.
- Teclado e leitor de tela: o `summary` é alcançável, tem rótulo, e o foco não se perde ao recolher.
- Nó novo da paleta no centro visível. O review do M3-05 achou que `freePosition` (`packages/ui/src/node-editor/editor-view.tsx`) empurra o nó para baixo de cada nó que ele sobrepõe, sem limite pela vista: em 1280×720 o nó cai na borda de baixo ou fora da tela e o React Flow move a vista uns 164 px. Procure espaço livre perto do centro e dentro da área visível (em espiral ou para os lados) antes de empurrar para fora; só saia da vista se não houver espaço, e então a vista acompanha.

## Fora do escopo

- Mudar as abas Code e Manifest.
- Redimensionar a divisória com o mouse.
- Mudar o enquadramento além do necessário.

## Commits esperados

1. `feat(web): give the node stage the free height of the panel`
2. `feat(web): collapse parameters on the nodes tab`
3. `fix(ui): place palette nodes inside the visible stage`

## Verificação

- `pnpm check:js` e `pnpm test` passam, inclusive os projetos de navegador de `apps/web` e `packages/ui`.
- Teste de navegador: nó adicionado pela paleta (clique e Enter) com o modelo de nós enquadrado fica inteiro dentro da tela, sem mover a vista, em 1280×720 e 1920×1080.
- Teste de navegador: com a aba Nodes, a altura da tela é pelo menos 60% da altura útil do painel em 1280×720 e 900×800.
- No navegador (build de Pages): altura da tela, zoom e nós visíveis do modelo de nós e do Aquário em 1280×720, 1280×800, 900×800 e 1920×1080; recolher e abrir Parameters pelo teclado.
- Lighthouse do preview sem regressão (performance e acessibilidade).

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
