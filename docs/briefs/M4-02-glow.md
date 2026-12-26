# M4-02 · Brilho no renderer

| Campo | Valor |
| --- | --- |
| Thread | renderer |
| Branch | `m4/glow` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M4-01, M4-04 |
| Modelo sugerido | Opus (shader e perf) |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Com `render.glow` acima de 0, os caracteres claros ganham um halo de luz em volta, como nas referências (o `shine` do leo.code.art). Com `glow` em 0, nenhum pixel muda. Fecha o item "Brilho no renderer" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, campos do manifest (`render.glow`)
- `docs/decisions/0011-scenes.md`, `docs/decisions/0004-webgl2-glyph-atlas-renderer.md`, `docs/decisions/0008-engine-tests-in-real-browser.md`
- `docs/ARCHITECTURE.md`, seção `renderer/`
- `packages/engine/src/renderer/` inteiro

## Escopo

**Pode editar:**

- `packages/engine/src/renderer/`
- `packages/engine/src/manifest/schema.ts` e o teste do manifest (só o campo `render.glow`)
- `packages/engine/scripts/` (um script de medição, se precisar)

**Não pode editar:** `docs/`, `packages/engine/src/{runtime,graph,package,sprite}/`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Manifest.** `render.glow` no schema: número de 0 a 1, opcional, padrão `0`. Teste nas bordas: 0, 1, fora do intervalo, não finito.
- **Opção no renderer.**
  - O `GlyphRenderer` lê `glow` de `render`, como já lê `fontSize`.
  - Expõe também um jeito de forçar o brilho desligado, para a configuração do app (M7) e para testes.
  - O `Preview` já passa `manifest.render` no `resize`; confira que isso basta e não mexa no ui.
- **Passada de pós-processamento** (desenho livre dentro destas decisões):
  - Desenhe a grade numa textura em vez de direto na tela.
  - Extraia os pixels de caractere ponderados pela luminância da cor de frente.
  - Desfoque em meia resolução com duas passadas separáveis (horizontal e vertical).
  - Some o resultado à imagem com intensidade proporcional a `glow`.
  - O raio do desfoque acompanha o tamanho da célula, para o halo parecer o mesmo com fonte 8 ou 16.
- **Em `glow: 0`:** o pipeline de hoje roda sem nenhuma passada a mais, com custo zero, e a imagem fica idêntica pixel a pixel.
- **Recursos:**
  - Texturas e framebuffers são recriados na mudança de tamanho e na perda e restauração do contexto, como o resto do renderer.
  - `dispose` libera tudo.

## Fora do escopo

- Chave de brilho na interface do playground ou do app.
- Brilho por célula ou cor de brilho diferente da cor de frente.

## Commits esperados

1. `feat(engine): accept render.glow in the manifest`
2. `feat(renderer): add a glow pass around bright glyphs`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- **Teste no navegador real:**
  - com `glow: 0`, os pixels lidos (`readPixels`) são idênticos aos de antes da mudança, numa grade fixa;
  - com `glow: 1`, pixels vizinhos de um caractere claro ficam mais claros que com 0, e a célula de fundo longe dele não muda;
  - perder e restaurar o contexto com brilho ligado volta a desenhar.
- **Medição** (script ou teste de perf no Edge local), em 1920×1080 e 3840×2160 com fonte de 8 px:
  - tempo de GPU ou de frame com e sem brilho;
  - o relatório explica de onde vem o custo (`principle-explain-the-number`).
  - Alvo: até 2 ms a mais em 1080p.
- Capturas PNG com `glow` 0, 0,5 e 1, salvas na pasta de scratch do agente e citadas no relatório.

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
