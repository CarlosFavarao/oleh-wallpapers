# M6-06 · Mudar de escala recalcula a grade do `Preview`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m6/dpi-resize` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M6-01, M6-02, M6-03 |
| Modelo sugerido | Sonnet |
| Skills | padrão (não muda tela) |
| Status | em andamento |

## Objetivo

A janela de wallpaper fica aberta por dias, e o usuário pode arrastar a janela de gerenciamento para um monitor com outra escala (100% para 150%, por exemplo). Hoje o `Preview` só recalcula a grade quando o tamanho em CSS do canvas muda. Se só o `devicePixelRatio` muda, a grade e o canvas ficam com a densidade antiga: imagem borrada ou fora de escala. Este PR faz o `Preview` reagir também à troca de escala.

## Leia antes

- `CLAUDE.md`
- `docs/ARCHITECTURE.md`, seções `renderer/` e `packages/ui`
- `packages/ui/src/preview/` inteiro
- `packages/engine/src/renderer/`: como `GlyphRenderer.resize` usa `devicePixelRatio`

## Escopo

**Pode editar:** `packages/ui/src/preview/`.

**Não pode editar:** `packages/engine/`, `apps/`, `docs/`. Se a correção precisar mexer no renderer, pare com `BLOCKED` e explique.

## O que construir

1. **Tamanho em pixels de tela.** O `ResizeObserver` do `Preview` passa a observar com `{ box: "device-pixel-content-box" }` e usa `devicePixelContentBoxSize` quando existe (WebView2 e Chromium têm), caindo para `contentRect × devicePixelRatio` quando não existe.
2. **Troca de escala.** Escute a mudança de `devicePixelRatio` com `matchMedia("(resolution: <dpr>dppx)")`, refazendo a consulta a cada troca, e recalcule a grade e o tamanho do canvas. Se o item 1 já dispara nesse caso no Chromium, confirme por teste e mantenha só um caminho.
3. **Sem trabalho repetido.** Uma troca de escala gera um `resize` no renderer e um no host, não dois.

## Fora do escopo

- Uma janela por monitor e reação a conectar ou desconectar tela. São M7.
- Mudanças no renderer.

## Commits esperados

1. `fix(ui): recompute the preview grid when the display scale changes`, com os testes.

## Verificação

- Teste de navegador (`*.browser.test.tsx`) que muda o `devicePixelRatio` sem mudar o tamanho em CSS e confere que o tamanho do canvas e a grade acompanham. O Playwright permite trocar o `deviceScaleFactor` de uma página nova; se o Vitest browser não deixar trocar no meio do teste, simule a troca disparando o caminho de escuta e explique a limitação no relatório.
- Teste de que uma troca gera um `resize` só no host.
- `pnpm check:js` e `pnpm test` passam.
- Roteiro curto para o operador: arrastar a janela do playground entre dois monitores com escalas diferentes (se tiver) ou mudar a escala do Windows com o playground aberto, e o que deve acontecer.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/dpi-resize
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
