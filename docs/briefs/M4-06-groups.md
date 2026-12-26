# M4-06 · Grupos de nós

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m4/groups` |
| Base | `main`, depois do merge do M4-05 |
| Depende de | M4-05 |
| Pode rodar junto com | M4-07, M4-10 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um grafo `graphVersion: 2` pode definir grupos em `groups` e usá-los com nós `group`, como os grupos de nós do Blender. O validador e o compilador expandem os grupos e chegam ao mesmo resultado de um grafo com os nós copiados no lugar. É isso que deixa o Aquário caber em 25 nós visíveis no M4-09. Fecha o item "Grupos" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`: a seção graph.json inteira, em especial Grupos, Taxa e Limites
- `docs/decisions/0010-node-graph.md`, `docs/decisions/0011-scenes.md`
- `packages/engine/src/graph/` inteiro: schema, catálogo, `rate.ts`, validador, `compile-shared.ts`, `compile-scene.ts`

## Escopo

**Pode editar:**

- `packages/engine/src/graph/`: schema, catálogo, validador, expansão, compilador e testes
- `packages/engine/src/index.ts` e `index.test.ts`, se precisar exportar algo

**Não pode editar:** `docs/`, o resto de `packages/engine`, `packages/ui`, `packages/wallpapers`, `apps/` e qualquer coisa fora da lista acima. Se a spec não decidir um ponto, pare com `BLOCKED`. O ponto do id dos nós expandidos, abaixo, já é seu para decidir.

## O que construir

- **Schema:**
  - O campo `groups` é aceito e deixa de ser recusado com "is not supported yet".
  - Os nós `groupInput`, `groupOutput` e `group` entram no catálogo, com as regras da tabela de Grupos da spec: limites de contagem, nomes, tipos e `default`.
  - `groupInput` e `groupOutput` só existem dentro de um grupo, e `output` e `scene` nunca existem dentro de um grupo.
- **Portas do nó `group`:** são as `inputs` e `outputs` do grupo referenciado. Uma entrada sem ligação usa o `values` do nó, depois o `default` do grupo, depois o padrão do tipo.
- **Expansão:** uma função pura recebe o grafo com grupos e devolve o grafo plano, ou erros.
  - Grupos dentro de grupos vão até 4 níveis. Um grupo que usa a si mesmo, direta ou indiretamente, é erro.
  - Depois de expandir, o grafo tem até 2048 nós.
  - A expansão é determinística.
  - Os ids dos nós copiados não podem colidir com os do grafo. A regra é sua: escolha uma e diga qual no relatório.
- **Validação:** roda sobre o grafo expandido, com a taxa calculada depois da expansão.
  - Um erro dentro de um grupo diz o grupo, o nó e a porta. O tipo `GraphError` ganha o caminho de grupos, de modo que o editor (M4-08) consiga apontar o nó dentro do grupo.
  - Um grupo sem uso é validado e não gera código.
- **Compilação:** o compilador recebe o grafo expandido. O `main.js` de um grafo com grupo é byte a byte igual ao do mesmo grafo com os nós copiados no lugar.

## Fora do escopo

- A interface de grupos no editor de nós (M4-08).
- O Aquário em grupos (M4-09).

## Commits esperados

1. `feat(engine): accept node groups in scene graphs`: schema, catálogo e validação.
2. `feat(engine): expand node groups before compiling`

## Verificação

- `pnpm check:js` e `pnpm test` passam. A saída 1.1 continua byte a byte igual: confira com o SHA1 do `main.js` do Aquário e do modelo de nós.
- **Equivalência:** um grafo com um grupo usado três vezes, com um grupo aninhado e com entradas ligadas, soltas e com `default` gera o mesmo `main.js` que o grafo com os nós copiados à mão no teste.
- **Erros:**
  - Recursão direta e indireta.
  - Profundidade 5.
  - 2049 nós depois de expandir.
  - `groupInput` fora de grupo e `scene` dentro de grupo.
  - Porta inexistente no nó `group` e id de grupo inexistente.
  - Taxa errada dentro de um grupo, com o caminho de grupos no erro.
- **Taxa:** uma saída do grupo é por célula quando a entrada do grupo recebe um valor por célula, e é por frame quando não recebe. Isso vale para dois usos do mesmo grupo no mesmo grafo.
- **Fuzz:** o `scene-fuzz.test.ts` passa a gerar grafos com grupos. Nenhuma mutação lança exceção.
- **Determinismo:** o mesmo grafo dá o mesmo `main.js`.
- **Catálogo** (sugestão do review do M4-05): um teste confere que todo nome em `dependsOn` é uma entrada do próprio nó, e outro que todo nó com `dependsOn` devolve `parts` no `emitNode`. Um erro de digitação em `dependsOn` faria um valor por célula ser calculado uma vez por frame.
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
