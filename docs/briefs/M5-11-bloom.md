# M5-11 · Bloom em várias escalas

| Campo | Valor |
| --- | --- |
| Thread | renderer |
| Branch | `m5/bloom` |
| Base | `main` |
| Depende de | M5-02 |
| Pode rodar junto com | M5-08, M5-09, M5-10 |
| Modelo sugerido | Opus |
| Skills | `/benchmark-checklist` |
| Status | em andamento |

## Objetivo

O `render.glow` passa a dar um halo largo e macio em volta das luzes fortes, além do halo curto de hoje. Assim um farol ou uma lâmpada brilham sem que o autor precise calcular uma poça de luz no `bg`. É a lacuna 3 do spike resolvida sem mudar a API: a spec diz que o brilho é "efeito visual, sem valor exato".

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`: renderer
- `docs/wallpaper-api.md`: a linha de `render.glow`
- `docs/plans/M5-07-spike.md`: linha "Brilho" de Traços e lacuna 3
- `docs/plans/M4.md`, Dívidas anotadas no M4: o brilho custa 1,8 ms de GPU em 4K, e dá para cortar com amostras lineares
- `packages/engine/src/renderer/glow-pass.ts`, `glow-kernel.ts`, `shaders.ts` e `glyph-renderer.ts`

## Escopo

**Pode editar:**

- `packages/engine/src/renderer/` e os testes dele
- `packages/engine/scripts/bench*.mjs`, só se a medida de GPU com brilho precisar de ajuste
- `packages/wallpapers/src/*/preview.webp` e `packages/wallpapers/src/previews.json`, regerados com `--all`, porque o brilho muda a imagem dos wallpapers que o usam

**Não pode editar:** `docs/`, o schema do manifest, a spec, os `main.js` e os `manifest.json` dos wallpapers, `packages/ui` e `apps/`. Um parâmetro novo de autor (por exemplo `render.glowRadius`) é mudança de API: pare com `BLOCKED` e a proposta.

## O que construir

- **Bloom em várias escalas:**
  - uma cadeia de mips em meia resolução, ou o equivalente: desfoque em 3 a 5 níveis, somados com pesos que caem com a escala;
  - o halo curto de hoje continua, e por cima dele entra um halo largo, que só aparece nas cores de frente bem claras (com limiar e joelho suave);
  - o resultado tem que parecer luz, não neblina sobre a tela toda.
- **Contrato:**
  - em `glow: 0`, a imagem é idêntica byte a byte à de hoje;
  - o valor do `glow` continua sendo a força geral;
  - a forma do halo pode mudar, desde que um wallpaper com `glow` baixo não fique estourado.
- **Custo:**
  - medir antes e depois o tempo de GPU com brilho, em 1080p e 4K;
  - o custo extra em 1080p cabe no orçamento: o quadro inteiro, CPU do wallpaper mais render, segue abaixo de 8 ms nos wallpapers da vitrine;
  - aproveite a dívida do M4: amostras lineares no desfoque.
- **Testes:** os do `glow-kernel` e um teste de navegador que prova o halo largo, com um pixel claro isolado que acende pixels a uma distância que o halo curto de hoje não alcança, e que `glow: 0` não muda nada.
- Rode `pnpm --filter @oleh-wallpapers/wallpapers thumbnails --all` no fim. As miniaturas dos wallpapers com brilho vão mudar.

## Fora do escopo

- O `disableGlow` e a tela de configurações (M7).
- Mudar o `render.glow` de algum wallpaper. Se algum ficar ruim com o bloom novo, anote no relatório com a captura; o orquestrador decide.

## Commits esperados

1. `feat(renderer): add a wide multi-scale bloom to the glow pass`
2. `chore(wallpapers): regenerate the previews for the new glow`, se as miniaturas mudarem (escopo `wallpapers`)

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- `pnpm bench`, completo, antes e depois. Na tabela entram a GPU com e sem brilho e a carga da máquina anotada.
- **Capturas do renderer real** em 1920×1080 do `lighthouse`, do `aquarium`, do `starfield` e do `deep-rain` (se já estiverem no `main`), antes e depois, numa pasta temporária fora do repositório, com os caminhos absolutos no relatório. Mais uma captura de um caso extremo: `glow: 1` num fundo com muito texto claro.
- O playground (`pnpm dev:web`, na porta indicada no despacho) abre os wallpapers com brilho sem aviso no console.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, tabelas antes e depois, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
