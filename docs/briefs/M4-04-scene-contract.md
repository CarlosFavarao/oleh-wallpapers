# M4-04 · Grafo de cena: contrato

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m4/scene-contract` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M4-01, M4-02 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um `graph.json` com `graphVersion: 2` e nós de cena (camadas, movimento, partículas, `scene`) é aceito na fronteira e validado com erro por nó e porta, inclusive o erro de taxa `depends on the cell`. Prepara o compilador de cena (M4-05) e o editor (M4-08).

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seção graph.json inteira, com Cenas (API 1.2). A seção Grupos é do M4-06; aqui só os nós de cena.
- `docs/decisions/0010-node-graph.md`, `docs/decisions/0011-scenes.md`
- `docs/ARCHITECTURE.md`, seção `graph/`
- `packages/engine/src/graph/` inteiro

## Escopo

**Pode editar:**

- `packages/engine/src/graph/`: schema, catálogo, validação e seus testes. Não toque no compilador, só no que for preciso para ele continuar compilando grafos v1 e recusar v2 com um erro claro até o M4-05.
- `packages/engine/src/index.ts`

**Não pode editar:** `docs/`, os arquivos do compilador em `graph/` além do mínimo acima, `packages/engine/src/{runtime,renderer,package,sprite,manifest}/`, `packages/ui`, `packages/wallpapers`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Schema:**
  - `graphVersion` aceita 1 ou 2;
  - `groups` é recusado nesta unidade com um erro de "not supported yet", para não aceitar o que não sabemos validar (M4-06 abre);
  - a regra de `output` e `scene` segue a tabela "Regras do grafo".
- **Catálogo:**
  - Tipo de porta `layer` e os nós `fill`, `spriteLayer`, `particles`, `text`, `stack`, `scene`, `wave`, `travel`, `pingpong` e `wander`, como dado, no mesmo `NODE_CATALOG`.
  - Padrões, valores obrigatórios, enumerações (`kind`) e limites (`count`, `chars`, `text`, `art`) exatamente como na spec.
  - Cada entrada marca se exige taxa por frame.
  - `spriteLayer` exige exatamente um de `sprite` ou `art`.
- **Versão:** nó de cena em `graphVersion: 1` é erro no nó.
- **Taxa:**
  - Função pura que marca cada saída como por frame ou por célula, a partir de `cell.x`, `cell.y`, `cell.u` e `cell.v`, propagando pelas ligações.
  - `validateGraph` usa essa função e devolve `depends on the cell` na entrada que exige por frame.
  - Exporte a função: o compilador e o editor vão usá-la.
- **Sprites:**
  - `validateGraph` ganha a lista de nomes de sprite do pacote como argumento (`spriteNames: readonly string[]`, vazio por padrão).
  - `spriteLayer` com nome que não está na lista é erro no nó.
  - Atualize quem chama: o compilador passa adiante.
- **Ordem dos erros:** determinística, como na 1.1.

## Fora do escopo

- Gerar código para cena (M4-05).
- Grupos (M4-06).
- Editor (M4-08).

## Commits esperados

1. `feat(engine): accept graph version 2 and the scene node catalog`
2. `feat(engine): track per-frame and per-cell values in graphs`
3. `feat(engine): check sprite names in scene graphs`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Os testes de grafo v1 seguem verdes, sem mudar expectativa.
- Um teste por regra nova da spec:
  - `scene` e `output` juntos;
  - nó de cena em v1;
  - `layer` em `values`;
  - `kind` inválido;
  - `count` fora de 1 a 2000;
  - `chars` e `text` fora do limite;
  - `spriteLayer` com os dois valores ou nenhum;
  - sprite inexistente;
  - taxa: `cell.u` ligado em `spriteLayer.x` dá `depends on the cell`, e `cell.cols` não;
  - `groups` recusado.
- O fuzz de mutação de JSON do M3-01 cobre também grafos v2 sem nenhuma exceção (relate o número de mutações).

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
