# M5-03 · Desempenho da página inicial

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m5/home-perf` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M5-01, M5-02, M5-07 |
| Modelo sugerido | Opus (perf) |
| Skills | `/benchmark-checklist` |
| Status | merged (#56) |

## Objetivo

A página inicial volta a Lighthouse mobile ≥ 97 e desktop ≥ 98, com CLS abaixo de 0,01. Fecha o item da seção Performance do M5 no ROADMAP. É a dívida do M4: a nota caiu de 99/100 para 94/95.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`: `apps/web`
- `docs/design.md`, se mexer em CSS
- `docs/plans/M4.md`, seção Dívidas anotadas no M4, primeiro item

## Escopo

**Pode editar:**

- `apps/web/` (código, CSS, `vite.config.ts`, `index.html`)
- `packages/ui/src/index.ts` e pontos de entrada de `packages/ui`, se a divisão do bundle exigir
- CSS de `packages/ui/src/library/`, só para o CLS da galeria

**Não pode editar:** `packages/engine/`, `packages/wallpapers/`, `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

O diagnóstico do M4:

- **TBT:** o bundle `index-*.js` leva 1,6 s de execução no mobile.
- **CLS:** 0,059, no rodapé da galeria.

Antes de mudar qualquer coisa, confirme o diagnóstico:

1. Meça a linha de base local: `pnpm build`, `vite preview` e o CLI do Lighthouse, 3 rodadas de mobile e 3 de desktop, mediana.
2. Descubra o que o bundle inicial carrega e não precisa para a primeira tela. Candidatos: Monaco, `@xyflow/react`, o compilador de grafo e o editor de sprites.
3. Descubra qual elemento se desloca no rodapé.

Depois, corrija a causa:

- Carregue tarde o que não é da primeira tela.
- Reserve espaço para o que se desloca.

A página não pode ficar pior de usar: abrir o editor continua rápido. Se já existe prefetch do editor (`prefetch-editor.ts`), ele continua valendo.

**O M5-01 roda junto** e mexe na miniatura e na galeria. Fique no carregamento e no rodapé. Se os dois tocarem o mesmo arquivo, quem entrar depois refaz o rebase.

## Fora do escopo

- Desempenho de wallpapers e do renderer.
- Mudanças visuais além do necessário para o CLS.

## Commits esperados

Um commit por causa, cada um com a medida antes e depois na mensagem:

1. `perf(web): …` para o TBT
2. `fix(web): …` ou `fix(ui): …` para o CLS

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Lighthouse local, 3 rodadas, mediana, antes e depois, de mobile e de desktop: nota, TBT, CLS e LCP.
- O tamanho do bundle inicial antes e depois.
- O editor de código e o de nós abrem e funcionam no `vite preview` (captura).

A nota no site publicado é conferida pelo orquestrador depois do merge.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e a tabela antes e depois>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
