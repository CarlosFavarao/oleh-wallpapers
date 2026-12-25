# M3-03 · NodeEditor

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m3/node-editor` |
| Base | `main` |
| Depende de | M3-01 |
| Pode rodar junto com | M3-02 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | em andamento |

## Objetivo

Um componente `NodeEditor` em `packages/ui` que edita um `Graph` com mouse e teclado, no tema Galeria, e devolve o grafo editado. Fecha os quatro itens de `packages/ui` do M3 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md` inteiro, em especial **Editor de nós**, Componentes e Acessibilidade
- `docs/wallpaper-api.md`, seção graph.json (API 1.1)
- `docs/decisions/0010-node-graph.md` e `docs/decisions/0009-ui-themes.md`
- `docs/ARCHITECTURE.md`, seções graph/ e packages/ui
- `packages/engine/src/graph/` (contrato do M3-01)
- `packages/ui/src/code-editor/` (como o Monaco carrega sob demanda), `packages/ui/src/primitives/`, `packages/ui/src/params-panel/` (estilo de linhas compactas) e `packages/ui/specimen/`

## Escopo

**Pode editar:**

- `packages/ui/src/node-editor/` (pasta nova)
- `packages/ui/specimen/node-editor.html` e o script da página
- `packages/ui/package.json` (dependência `@xyflow/react` e export `./node-editor`), `pnpm-lock.yaml`

**Não pode editar:** `packages/ui/src/index.ts`, `docs/`, `packages/engine`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

```ts
export type NodeEditorProps = {
  readonly graph: Graph;
  readonly manifest: Manifest;
  readonly errors: readonly GraphError[];
  readonly onChange: (graph: Graph) => void;
};

export function NodeEditor(props: NodeEditorProps): JSX.Element;
```

- **Componente controlado.** O `graph` da prop é a verdade; cada ação chama `onChange` com um grafo novo. Posição muda com arrasto e entra no grafo ao soltar. O componente não compila nem roda nada.
- **Carregamento sob demanda.** O React Flow e o resto do editor ficam num chunk separado, carregado na primeira montagem, com um esqueleto estático do tamanho da tela enquanto isso. Importar `./node-editor` não pode puxar o React Flow para o chunk de quem importa.
- **Tela** com React Flow, nós e portas como em `design.md`: forma da porta por tipo, título, valores sem ligação em mono. Tipo de porta da saída de `param` vem de `outputType`.
- **Ligar:** arrastar de saída para entrada. Tipos diferentes não ligam (o React Flow recusa a conexão, com o cursor de proibido). Ligar numa entrada já ligada troca a ligação.
- **Paleta:** botão "Add node" e `Shift+A` com a tela focada. Lista com busca, agrupada pelas categorias do catálogo, navegável por setas, Enter adiciona no centro da vista. Id novo único e válido pela regra da spec.
- **Propriedades** do nó selecionado, abaixo da tela: para cada entrada, o campo do valor (número, cor, caractere) e o seletor "Connect from…" com as saídas compatíveis do grafo e "Not connected"; para cada valor (`text`, `param`, `stops`), um campo próprio: área de texto mono para `art` e `chars`, seletor dos parâmetros do manifest para `param`, lista de paradas para `stops`. Tudo pelo teclado.
- **Apagar:** `Delete` ou `Backspace` com a tela focada apaga a seleção, nunca o `output`. Também um botão "Delete node" nas propriedades.
- **Erros:** nó com erro em `errors` fica com borda `danger`; as propriedades mostram as mensagens daquele nó.
- **Acessibilidade:** nós focáveis com rótulo ("Add node, 2 inputs connected"), mover nó selecionado com setas, ações anunciadas numa região `aria-live` educada. Sem armadilha de foco: Tab sai da tela.
- Tema só com variáveis CSS e `data-part` (`node`, `port`, `edge`, `palette`, `properties`). O CSS padrão do React Flow é importado e sobrescrito por variáveis, sem cor escrita direto.
- Página de amostras `node-editor.html` com o grafo de exemplo da spec, um grafo com erro e um com sprite.

## Fora do escopo

- Integração no playground, abas, largura do painel (M3-05).
- Converter para código, compilar, preview.
- Desfazer e refazer dentro do editor.
- Minimapa, grupos, comentários em nós.

## Commits esperados

1. `build(ui): add react flow for the node editor`
2. `feat(ui): render and wire graphs in the node editor`
3. `feat(ui): add a searchable node palette`
4. `feat(ui): edit node values and links from the keyboard`

## Verificação

- `pnpm check:js` e `pnpm test` passam
- Testes de comportamento (Testing Library, em navegador onde o React Flow precisar de layout): adicionar pela paleta, ligar e trocar ligação pelo "Connect from…", recusar tipo errado, editar valor, apagar nó, não apagar `output`, mostrar erro no nó
- Teste ou checagem do build que prova que o React Flow fica fora do chunk de quem importa `./node-editor`
- Rodar a página de amostras e olhar: descreva no relatório o que viu em 1440 px e em 1000 px, e um caminho completo só com teclado (adicionar um `sin`, ligar `cell.u` nele, ligar no `ramp`)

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
