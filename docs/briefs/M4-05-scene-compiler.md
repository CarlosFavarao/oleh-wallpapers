# M4-05 · Compilador de cena

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m4/scene-compiler` |
| Base | `main` |
| Depende de | M4-01, M4-04 |
| Pode rodar junto com | M4-03, M4-10 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | merged (#43) |

## Objetivo

`compileGraph` transforma um grafo de cena (`graphVersion: 2`, saída `scene`) num `main.js` de modo grade que desenha igual a um `main.js` escrito à mão. Os valores por frame são calculados uma vez por frame. Fecha o item "Grafo de cena" do M4 no ROADMAP, junto com o M4-04.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`:
  - `grid` (modo grade);
  - Sprites (API 1.2);
  - a seção graph.json inteira, com Cenas, Taxa, Camadas, Movimento e Partículas.
- `docs/decisions/0010-node-graph.md`, `docs/decisions/0011-scenes.md`
- `docs/ARCHITECTURE.md`, seção `graph/`
- `packages/engine/src/graph/` inteiro, em especial o compilador da 1.1, `rate.ts` e os helpers gerados

## Escopo

**Pode editar:**

- `packages/engine/src/graph/`: compilador, helpers gerados e testes
- `packages/engine/src/index.ts` e `index.test.ts`, se precisar exportar algo

**Não pode editar:** `docs/`, o schema e o catálogo de `graph/` (só leitura; se a spec e o catálogo divergirem, pare com `BLOCKED`), o resto de `packages/engine`, `packages/ui`, `packages/wallpapers`, `apps/` e qualquer coisa fora da lista acima.

## O que construir

- **Grafo com `scene`:** `compileGraph(graph, manifest, spriteNames)` gera um `main.js` de modo grade, com `export function frame(ctx, grid)`. Grafos com `output` seguem gerando modo célula, byte a byte iguais aos de hoje.
- **Ordem dentro do `frame`:**
  1. Todos os valores por frame alcançáveis a partir do `scene`, uma vez, na ordem topológica.
  2. As camadas, da `layer1` à `layer8`, com `stack` expandido em ordem.
  3. Cada `fill` é um laço sobre as células que calcula só os valores por célula que ele usa, com `mask`, e escreve direto em `grid.chars`, `grid.fg` e `grid.bg`.
  4. `spriteLayer` com `sprite` chama `grid.sprite(ctx.sprites[nome], x, y, { flip, tint })`. Com `art`, usa um helper gerado que desenha a arte com `flip` e `tint` sem mudar o fundo, reaproveitando a tabela de pares.
  5. `particles` segue o pseudocódigo da spec à risca, com o `hash` do ruído.
  6. `text` usa `grid.text`.
- **Valores não finitos:** `spriteLayer`, `particles` e `text` leem toda entrada `number` não finita como 0, como manda a spec.
- **Determinismo e segurança (ADR 0010):**
  - Strings (`text`, `art`, `chars`, nomes de sprite) entram só por `JSON.stringify`.
  - Ids de nó nunca viram identificadores.
  - Números são validados como finitos.
  - Só os helpers usados entram no código.
- **Nós sem código:** o `emit-node` deixa de devolver vazio para nós de cena; nó sem implementação vira erro explícito do compilador.
- **Cor das camadas:** `fg` e `bg` de camada sem ligação nem valor usam as cores padrão, que o modo grade já aplica ao limpar a grade. Confira a semântica de `fill` com `bg` sem ligação: ele escreve a cor de fundo padrão.

## Fora do escopo

- Grupos (M4-06).
- Editor (M4-08).
- Reescrever o Aquário (M4-09).

## Commits esperados

1. `feat(engine): compile scene graphs to grid mode`
2. `feat(engine): compile particles and motion nodes`
3. `test(engine): match scene graphs against hand-written grid wallpapers` (ou junto do 1, se o teste nascer com ele)

## Verificação

- `pnpm check:js` e `pnpm test` passam. Os testes do compilador da 1.1 continuam com as mesmas expectativas.
- **Equivalência** (Worker real): um grafo de cena com `fill` por célula, dois `spriteLayer` (um com `sprite`, outro com `art` e `flip`), `particles` e `text` desenha célula a célula igual a um `main.js` de modo grade escrito à mão no teste, em vários frames.
- **Partículas:** batem com uma implementação de referência escrita no teste a partir do pseudocódigo da spec, nos quatro `kind`, com e sem `chars`, e com região vazia.
- **Movimento:** `wave`, `travel`, `pingpong` e `wander` batem com as fórmulas da spec, inclusive `period = 0`.
- **Taxa:** um teste prova que um valor por frame aparece uma vez fora do laço de células no código gerado, e outro mede um frame de uma cena de exemplo antes e depois.
- **Injeção:** `text` e `art` com crase, `${`, `*/`, `</script>`, aspas e quebras de linha saem como dados.
- **Determinismo:** o mesmo grafo dá o mesmo `main.js`, byte a byte.
- **Medição:** use `packages/engine/scripts/measure-frames.mjs` numa cena com um `fill`, 6 sprites e 200 partículas, em 240×67 e 480×135, e informe mediana e p95.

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
