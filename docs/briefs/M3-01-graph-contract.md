# M3-01 · Contrato do grafo de nós

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m3/graph-contract` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Criar o contrato que o compilador (M3-02) e o `NodeEditor` (M3-03) vão compartilhar: os tipos do grafo, o catálogo de nós como dado, o parse do `graph.json` na fronteira, a validação semântica e o `graph.json` opcional no pacote. Fecha os dois primeiros itens de `packages/engine` do M3 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seções Visão geral, manifest.json (Tipos de parâmetro), Pacote .oleh e **graph.json (API 1.1) inteira**
- `docs/decisions/0010-node-graph.md`
- `docs/ARCHITECTURE.md`, seções manifest/, package/ e graph/
- `packages/engine/src/manifest/` e `packages/engine/src/package/` inteiros, `packages/engine/src/zod.ts`, `packages/engine/src/color.ts`, `packages/engine/src/result.ts`

## Escopo

**Pode editar:**

- `packages/engine/src/graph/` (pasta nova)
- `packages/engine/src/package/`
- `packages/engine/src/index.ts` e `packages/engine/src/index.test.ts`

**Não pode editar:** `docs/`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

A spec é a fonte das regras. O esboço abaixo é o formato do contrato; nomes internos são seus.

```ts
// graph/catalog.ts
export type PortType = "number" | "color" | "char";

export type InputSpec = {
  readonly name: string;
  readonly label: string;
  readonly type: PortType;
  readonly default: number | string;
};

export type ValueSpec =
  | { readonly kind: "number"; readonly name: string; readonly label: string; readonly default: number }
  | { readonly kind: "color"; readonly name: string; readonly label: string; readonly default: string }
  | { readonly kind: "char"; readonly name: string; readonly label: string; readonly default: string }
  | { readonly kind: "text"; readonly name: string; readonly label: string; readonly default: string;
      readonly maxCodePoints: number; readonly maxLines: number }
  | { readonly kind: "param"; readonly name: "name"; readonly label: string }
  | { readonly kind: "stops"; readonly name: "stops"; readonly label: string; readonly default: readonly GradientStop[] };

export type OutputSpec = { readonly name: string; readonly label: string; readonly type: PortType | "param" };

export type NodeCategory = "source" | "math" | "color" | "char";

export type NodeSpec = {
  readonly type: NodeType;
  readonly label: string;
  readonly category: NodeCategory;
  readonly inputs: readonly InputSpec[];
  readonly values: readonly ValueSpec[];
  readonly outputs: readonly OutputSpec[];
};

export const NODE_CATALOG: { readonly [T in NodeType]: NodeSpec };
export type NodeType = "cell" | "time" | "param" | "number" | /* … todos os tipos da spec */ "output";

export function outputType(node: GraphNode, port: string, manifest: Manifest): PortType | null;

// graph/graph.ts
export type NodeId = string & { readonly __brand: "NodeId" };
export type GradientStop = { readonly at: number; readonly color: string };
export type GraphValue = number | string | readonly GradientStop[];
export type GraphNode = {
  readonly id: NodeId;
  readonly type: NodeType;
  readonly position: { readonly x: number; readonly y: number };
  readonly values?: Readonly<Record<string, GraphValue>>;
};
export type PortRef = { readonly node: NodeId; readonly port: string };
export type GraphEdge = { readonly from: PortRef; readonly to: PortRef };
export type Graph = { readonly graphVersion: 1; readonly nodes: readonly GraphNode[]; readonly edges: readonly GraphEdge[] };

export type GraphError = {
  readonly node: NodeId | null;
  readonly port: string | null;
  readonly path: string;
  readonly message: string;
};

export function parseGraph(json: unknown): Result<Graph, GraphError[]>;
export function validateGraph(graph: Graph, manifest: Manifest): GraphError[];
```

Decisões tomadas, não reabrir:

- **Fronteira x semântica**, como na tabela Limites da spec:
  - `parseGraph` recusa o que torna o arquivo ilegível: estrutura, `graphVersion`, limites de contagem, regex e unicidade de id, tipo fora do catálogo, posição não finita, chave de `values` que não é entrada nem valor do nó, valor do tipo errado ou fora dos limites (`text`, `stops`, `char` com um code point do BMP e sem caractere largo, cor `#rgb`/`#rrggbb`), ligação para nó que não existe.
  - `validateGraph` acha o que o editor mostra no nó: porta inexistente, tipos diferentes numa ligação, duas ligações na mesma entrada, ciclo, nenhum ou mais de um `output`, `param` sem `name` ou com parâmetro que não está no manifest.
- O schema usa o `z` de `src/zod.ts` (sem JIT, por causa da CSP). Os tipos saem do schema com `z.infer` quando der; o catálogo é escrito à mão como dado, com `satisfies`.
- Os padrões de cada entrada e valor vêm da tabela do catálogo da spec, um a um. Rótulos em inglês, só a primeira letra maiúscula (`design.md`, Texto): `"Add"`, `"Remap"`, `"In min"`.
- `param` tem saída do tipo `"param"`: `outputType` resolve pelo manifest (`number` e `boolean` e `select` dão `number`, `color` dá `color`). Sem parâmetro válido, `null`.
- Pacote: `WallpaperPackage` ganha `graph?: Graph`. `readPackage` faz `JSON.parse` e `parseGraph` do `graph.json`, com erros em `file: "graph.json"` e o `path` na mensagem, como já faz com o manifest. `writePackage` grava `JSON.stringify(graph, null, 2)` e recusa acima de 256 KB pela mesma tabela de limites de `unpack.ts`. Sem `graph`, o pacote fica igual a hoje.
- Exporte pelo `index.ts`: os tipos acima, `NODE_CATALOG`, `outputType`, `parseGraph`, `validateGraph`.
- Erros na ordem do grafo (nós na ordem do array, depois ligações), para a UI e os testes serem estáveis. No máximo 50 erros.

## Fora do escopo

- Compilador, ruído, sprite (M3-02).
- Qualquer UI.
- Mudar o runtime, o renderer ou o manifest.

## Commits esperados

Um por mudança lógica, teste junto do comportamento, todo commit compila e passa.

1. `feat(engine): describe the node catalog and graph types`
2. `feat(engine): parse graph.json at the boundary`
3. `feat(engine): validate graph wiring against the manifest`
4. `feat(engine): carry graph.json in .oleh packages`

## Verificação

- `pnpm check:js` passa
- `pnpm test` passa, com um teste por regra de "Regras do grafo", "Tipos de porta" e "Limites" da spec
- Um teste confere que o catálogo tem exatamente os tipos e os padrões da spec (lista escrita no teste a partir da tabela)
- O exemplo de `graph.json` da spec passa em `parseGraph` e em `validateGraph` com um manifest sem parâmetros
- `readPackage(writePackage(pkg))` devolve o mesmo grafo; um `graph.json` de 257 KB e um com schema inválido são recusados com mensagem que cita o arquivo e o campo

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
