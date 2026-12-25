# M3-04 · Aquário e modelo de nós

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m3/node-examples` |
| Base | `main` |
| Depende de | M3-02 |
| Pode rodar junto com | M3-03 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um exemplo feito só de nós que mostra que o grafo vai além de padrões: um aquário com água ondulando, peixes nadando e algas balançando. Mais o modelo de nós que o "+" do playground vai usar. Fecha o item "Exemplo de nós com sprites" do M3 no ROADMAP (a integração no site é do M3-05).

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md` inteiro, em especial graph.json (API 1.1)
- `docs/decisions/0010-node-graph.md`
- `packages/wallpapers/` inteiro
- `packages/engine/src/graph/` (contrato e compilador)
- `packages/engine/scripts/build-author-types.mjs` e o teste que confere o arquivo gerado (padrão a seguir)

## Escopo

**Pode editar:**

- `packages/wallpapers/src/aquarium/` (novo): `manifest.json`, `graph.json`, `main.js` gerado
- `packages/wallpapers/src/templates/nodes/` (novo): `manifest.json`, `graph.json`, `main.js` gerado
- `packages/wallpapers/scripts/` (novo): script que regera os `main.js` a partir dos grafos
- `packages/wallpapers/package.json` (script `build:graphs`)
- `packages/wallpapers/src/examples.test.ts` e testes novos em `packages/wallpapers/src/`

**Não pode editar:** `docs/`, `packages/engine`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Aquário** (`id: "aquarium"`, nome "Aquarium"), todo em nós da spec, sem código à mão:
  - Água: fundo em gradiente azul escuro de cima para baixo (`bg`), com ondulação em caracteres leves (`ramp` com algo como `" .·~≈"`) movida por `noise` e `time`.
  - Peixes: pelo menos três sprites de ASCII art de tamanhos diferentes, com cores próprias, atravessando a tela em velocidades diferentes; pelo menos um nadando para a esquerda com `flip`. Volta pelo outro lado com `mod` em função de `cell.cols`. Leve sobe e desce com `sin`.
  - Algas: dois ou três sprites altos presos embaixo, balançando: o `x` do sprite depende de `cell.y` e de `time`, para cada linha andar diferente.
  - Bolhas, se couber: caracteres `o` e `°` subindo, com `noise` ou `fract`.
  - Composição com `switchChar` e `switchColor` usando os `mask` dos sprites, peixes na frente das algas.
  - Parâmetros no manifest: `speed` (number), `water` (color, a cor da água), e o que mais fizer sentido, até 4. Ligados no grafo por nós `param`.
  - Posições dos nós legíveis no editor: colunas da esquerda (fontes) para a direita (`output`), sem nós sobrepostos.
- **Modelo de nós** (`templates/nodes`): o grafo pequeno do exemplo da spec (onda com `ramp` e `gradient`), com um parâmetro `speed`. É o ponto de partida do "+" → Nodes.
- **Script** `pnpm --filter @oleh-wallpapers/wallpapers build:graphs`: para cada pasta com `graph.json`, valida e compila com `compileGraph` do engine e grava o `main.js`. Falha com a mensagem do erro e o nó se o grafo não compilar.
- **Teste**: o `main.js` versionado de cada grafo é igual ao que o compilador gera agora; cada exemplo roda no Worker real alguns frames sem aviso nem erro.

## Fora do escopo

- Registrar o exemplo no playground ou no IndexedDB (M3-05).
- `preview.webp`.
- Mudar o catálogo de nós. Se faltar um nó para algo, reporte em PENDÊNCIAS com o que ele faria.

## Commits esperados

1. `build(wallpapers): generate main.js from graph.json`
2. `feat(wallpapers): add the nodes template`
3. `feat(wallpapers): add the aquarium node example`

## Verificação

- `pnpm check:js` e `pnpm test` passam
- `build:graphs` rodado duas vezes não muda nada no `git status`
- Abra o `main.js` gerado do Aquário num preview local (a página de amostras do `Preview` em `packages/ui/specimen`, sem editá-la, ou a demo que achar mais simples sem mexer em arquivo fora do escopo) e descreva no relatório o que se vê: peixes, direção, algas balançando, água. Uma captura PNG no scratchpad ajuda o orquestrador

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
