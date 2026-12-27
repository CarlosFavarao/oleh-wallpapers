# M5-02 · Benchmark reproduzível

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m5/benchmark` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M5-01, M5-03, M5-07 |
| Modelo sugerido | Opus (perf) |
| Skills | `/benchmark-checklist` |
| Status | em andamento |

## Objetivo

Um comando mede o tempo de quadro de todos os wallpapers da vitrine em 1080p e 4K e imprime uma tabela com p50 e p95. Fecha o item "Benchmark reproduzível" da seção Performance do M5 no ROADMAP. A tabela é a régua do orçamento: p95 abaixo de 8 ms em 1080p.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`: runtime e renderer
- `docs/wallpaper-api.md`: modo célula, modo grade, `render.fontSize`
- `packages/engine/scripts/measure-frames.mjs` e `measure-glow.mjs`: o que já existe

## Escopo

**Pode editar:**

- `packages/engine/scripts/`
- `packages/engine/package.json` (só a entrada `scripts`) e o `package.json` da raiz (só um atalho `pnpm bench`)
- Testes do próprio script, se fizerem sentido

**Não pode editar:** `packages/engine/src/`, `packages/wallpapers/`, `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Um comando** (`pnpm bench`) que descobre sozinho os wallpapers de `packages/wallpapers/src/`, código e grafo. Não use uma lista fixa: os wallpapers do M5-04 a M5-08 entram sem mexer no script.
- **Os dois modos:** hoje o `measure-frames.mjs` só mede o modo célula. Os scripts de modo grade do M4 ficaram fora do repositório. O comando novo mede código em modo célula, código em modo grade e grafos.
- **Grades:**
  - 1080p e 4K;
  - o número de colunas e linhas vem do `render.fontSize` de cada wallpaper (ou do padrão da spec), com a mesma conta de célula que o app usa;
  - mostre na tabela a grade usada.
- **O que medir:**
  - o tempo do `frame` do wallpaper no runtime;
  - separado dele, o tempo de render no `GlyphRenderer`, com e sem `render.glow`, se der para medir de forma honesta;
  - se o render só der para medir no navegador, documente como, ou deixe para depois com motivo.
- **Saída:**
  - uma tabela no terminal, com wallpaper, modo, grade, p50, p95 e se passa no orçamento;
  - `--json` grava o resultado num arquivo, para o `docs/benchmarks.md` do fechamento.
- **Estabilidade:**
  - aquecimento, número de quadros e repetições configuráveis;
  - a variação entre rodadas é impressa;
  - o `/benchmark-checklist` guia o que anotar: limitador, ruído, se o trabalho de fato aconteceu.
- O script é ferramenta de desenvolvedor e não entra no bundle.

## Fora do escopo

- Otimizar wallpapers lentos. Liste-os no relatório.
- `docs/benchmarks.md`, que o orquestrador escreve no fechamento com os números do PC do operador.
- Rodar no CI.

## Commits esperados

1. `feat(engine): add a benchmark for every bundled wallpaper`
2. Outros commits só se forem mudanças lógicas separadas.

## Verificação

- `pnpm check:js` passa.
- `pnpm bench` roda do zero numa worktree limpa e imprime a tabela de todos os wallpapers.
- Três rodadas seguidas na mesma máquina, com a variação do p95 anotada no relatório.
- Mostre que a medida pega trabalho real: um wallpaper artificialmente mais lento (só local, sem commit) aparece mais lento na proporção esperada.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, a tabela de uma rodada e a variação entre rodadas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador rodar no Windows dele, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
