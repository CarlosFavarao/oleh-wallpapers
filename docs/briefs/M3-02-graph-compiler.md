# M3-02 · Compilador do grafo

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m3/graph-compiler` |
| Base | `main` |
| Depende de | M3-01 |
| Pode rodar junto com | M3-03 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`compileGraph(graph, manifest)` gera o `main.js` em modo célula que desenha exatamente o que a spec diz para cada nó. Fecha os itens "Compilador" e "Ruído e sprite" de `packages/engine` do M3 no ROADMAP e a primeira linha da Verificação do M3.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`: main.js (Exports, ctx, cell, CellValue), Caracteres e **graph.json (API 1.1) inteira**, em especial o catálogo, Ruído e o exemplo de plasma em Exemplos
- `docs/decisions/0010-node-graph.md`, `docs/decisions/0003-user-code-in-worker.md`, `docs/decisions/0008-engine-tests-in-real-browser.md`
- `docs/ARCHITECTURE.md`, seção graph/
- `packages/engine/src/graph/` inteiro (vem do M3-01), `packages/engine/src/color.ts`
- Os testes de navegador de `packages/engine/src/runtime/` que sobem um `WallpaperHost` real, para reaproveitar o jeito de ler a grade

## Escopo

**Pode editar:**

- `packages/engine/src/graph/`: só arquivos novos (compilador, helpers gerados, testes). Mudar um arquivo do M3-01 só se for bug; diga no relatório.
- `packages/engine/src/index.ts` e `packages/engine/src/index.test.ts`, para exportar `compileGraph`

**Não pode editar:** `docs/`, `packages/ui`, `apps/`, `packages/wallpapers` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

```ts
export function compileGraph(graph: Graph, manifest: Manifest): Result<string, GraphError[]>;
```

- Chama `validateGraph`; com erro, devolve os erros e nenhum código.
- Gera só os nós que chegam ao `output`, em ordem topológica estável (desempate pela ordem do array de nós). Mesmo grafo e manifest dão o mesmo texto, byte a byte.
- Forma do código gerado: helpers no topo do módulo (só os usados), tabelas constantes no topo (rampas, sprites, paradas de gradiente, opções de `select`), e `export function main(cell, ctx) { … return { char, fg, bg }; }`. `fg` e `bg` sem ligação nem valor ficam fora do objeto. Sem comentários no código gerado.
- Identificadores gerados por posição (`n0_value`, `n3_mask`…), nunca a partir do id do nó ou do nome da porta. Strings só por `JSON.stringify`. Cores viram literais `0xRRGGBB`. Números já são finitos pelo schema; escreva-os de um jeito que `-0`, `1e-7` e inteiros grandes voltem iguais.
- Cada fórmula segue a tabela da spec, incluindo os casos de borda (divisão por zero, `remap` com intervalo vazio, `smoothstep` com bordas iguais, `power` não finito, `sqrt` negativo).
- `param`: lê `ctx.params[<nome>]` a cada chamada (parâmetros mudam ao vivo). `boolean` vira `1`/`0`; `select` vira o índice da opção, com as opções numa tabela constante.
- `hsl` e `rgb` chamam `ctx.hsl` e `ctx.rgb`. `mixColor` e `gradient` interpolam por canal e arredondam, como a spec.
- `noise` segue o pseudocódigo da spec, com `Math.imul` e `>>> 0`.
- `sprite`: a arte vira, no topo do módulo, uma tabela de linhas já completadas com espaço e separadas em code points (e a versão espelhada, se `flip` estiver ligado ou valer ≥ 0.5). Por célula, consulta direta, sem laço.
- Desempenho: nada de alocação por célula além do objeto de retorno.

## Fora do escopo

- Modo grade, estado, partículas.
- UI e playground.
- Otimizações como dobrar constantes.

## Commits esperados

1. `feat(engine): compile node graphs to cell-mode modules`
2. `feat(engine): compile noise and sprite nodes`
3. `test(engine): prove compiled graphs draw like hand-written code`

## Verificação

- `pnpm check:js` e `pnpm test` passam
- Teste no navegador: um grafo que reproduz o plasma da spec (mesma fórmula, mesmos parâmetros `speed` e `scale`) roda no `WallpaperHost` real e a grade sai igual, célula a célula, à do `main.js` de plasma da spec escrito à mão, em pelo menos 3 frames com tempos diferentes
- Teste de unidade para cada nó do catálogo: avalia o módulo gerado (no Worker ou com `import()` de um blob no teste de navegador) e compara com o valor esperado da tabela, inclusive os casos de borda
- Ruído: compara com uma implementação de referência escrita no próprio teste a partir do pseudocódigo da spec, em 1000 pontos com coordenadas negativas, grandes e fracionárias, e com 5 valores fixos anotados
- Sprite: arte de 3 linhas com linha curta, `flip`, `x` e `y` fracionários e fora da tela; `mask` certo
- Injeção: `chars`, `art` e nome de parâmetro com crase, `${`, `*/`, `</script>`, `\u2028`, aspas e `\n` geram código que roda e devolve o texto como dado
- Determinismo: compilar duas vezes dá o mesmo texto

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
