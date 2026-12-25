# M3-06 · Consulta de sprite sem caminho lento

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m3/sprite-lookup-perf` |
| Base | `main` |
| Depende de | M3-04 |
| Pode rodar junto com | M3-05 |
| Modelo sugerido | Opus (perf) |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O Aquário custa cerca de 13 ms por frame em 1080p (240×67 células, medido no review do M3-04), acima do orçamento de 8 ms que o M4 vai cobrar. Metade disso vem do helper `glyphAt` gerado pelo compilador: ele lê `rows[row]` e `line[column]` com índice negativo ou além do fim, e o V8 cai no caminho lento de propriedade. Com checagem de limites, o review mediu cerca de 6 ms. Este brief derruba esse custo sem mudar nenhum resultado.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seção graph.json (catálogo: `sprite`; Ruído)
- `docs/decisions/0010-node-graph.md`
- `packages/engine/src/graph/` inteiro, em especial `generated-helpers.ts`, `sprite-art.ts` e `emit-node.ts`
- `packages/wallpapers/src/aquarium/` e `packages/wallpapers/scripts/`

## Escopo

**Pode editar:**

- `packages/engine/src/graph/`
- `packages/wallpapers/src/*/main.js` gerados (só regerando com `build:graphs`, nunca à mão)
- Um script de medição em `packages/engine/scripts/` (novo)

**Não pode editar:** `docs/`, `packages/ui`, `apps/`, os `graph.json` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- Antes de mudar, meça. Script reproduzível que avalia o `main.js` de um wallpaper numa grade fixa (240×67 e 480×135), por N frames com tempo fixo, e imprime mediana, p95 e p99. Rode no Aquário e no plasma da spec. Explique de onde vem o número (perfil do V8, `--cpu-prof` ou equivalente) antes de concluir.
- `glyphAt` e o que mais o perfil apontar: acesso só dentro dos limites, sem `undefined` saindo de array, sem alocação por célula. Mantenha o resultado byte a byte igual ao de hoje para toda entrada, inclusive `x` e `y` fracionários, negativos, enormes e não finitos já tratados.
- Se o ruído aparecer no perfil, pode otimizar desde que o valor continue idêntico à referência da spec (o teste de 1000 pontos continua passando com `toBe`).
- Regere os `main.js` de `packages/wallpapers` com `build:graphs`; o teste de "main.js em dia" tem de passar.

## Fora do escopo

- Mudar a semântica de qualquer nó.
- Dobrar constantes ou reescrever a ordem do código gerado além do necessário.
- Otimizar o renderer ou o runtime.

## Commits esperados

1. `perf(engine): measure compiled wallpapers per frame`
2. `perf(engine): keep sprite lookups in bounds`
3. `build(wallpapers): regenerate graph examples`

## Verificação

- `pnpm check:js` e `pnpm test` passam, inclusive os testes de navegador do graph e do wallpapers
- O script mostra antes e depois para o Aquário em 240×67 e 480×135, com mediana e p95, na mesma máquina; o relatório explica o que limitava o número
- Os resultados das células são idênticos antes e depois: um teste compara o `main.js` antigo e o novo do Aquário célula a célula em vários frames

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
