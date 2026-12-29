# M5-10 · Aquário dentro do orçamento

| Campo | Valor |
| --- | --- |
| Thread | engine-core ou wallpapers |
| Branch | `m5/aquarium-budget` |
| Base | `main` |
| Depende de | M5-01, M5-02 |
| Pode rodar junto com | M5-08, M5-09, M5-11 |
| Modelo sugerido | Opus (perf) |
| Skills | `/benchmark-checklist`, `/principle-explain-the-number` |
| Status | merged (#64) |

## Objetivo

O Aquário fica abaixo de 8 ms de p95 em 1080p no `pnpm bench`. Hoje ele fica em 11 a 12 ms (M5-02, máquina carregada). Fecha a parte do Aquário no item "Orçamento" da seção Performance do M5 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`: runtime, grafo e renderer
- `docs/wallpaper-api.md`: modo grade, grafo de cena (`graphVersion: 2`), sprites
- `packages/engine/scripts/bench*.mjs`: como o `pnpm bench` mede
- `packages/wallpapers/src/aquarium/` e `packages/engine/src/graph/`: o Aquário é um grafo que o engine compila para JS

## Escopo

**Pode editar:**

- `packages/engine/src/graph/` e `packages/engine/src/runtime/`, se o custo estiver no código gerado ou no runtime
- `packages/wallpapers/src/aquarium/` (`graph.json` e `preview.webp`), se o custo estiver na cena; e `packages/wallpapers/src/previews.json`
- Testes desses lugares

**Não pode editar:** `docs/`, `packages/ui`, `apps/`, o renderer e os outros wallpapers. Uma mudança que altere o que um grafo existente desenha, ou o contrato do grafo na spec, exige parar com `BLOCKED` e a proposta.

## O que construir

1. **Diagnóstico antes de otimizar.**
   - Rode `pnpm bench aquarium` e faça um perfil do quadro (DevTools do Edge, ou contadores no script local).
   - Diga onde vão os milissegundos: código gerado por nó, camadas, partículas, sprites, `fill`, ou a escrita na grade.
   - Separe o custo do `frame` do custo de render. O orçamento é do quadro do wallpaper, que o bench chama `frame`.
2. **Corrija a causa no lugar certo.**
   - Se o compilador gera código caro para um padrão que outros grafos também usam (alocação por célula, recomputar por célula o que é por quadro, laço que poderia ser fundido), corrija no `compile-scene` ou no `emit-*`. Assim todo grafo ganha.
   - Se o custo é da cena, ajuste o `graph.json` sem mudar o que ela parece. As capturas antes e depois têm que ser iguais a olho.
   - Prefira a primeira opção quando as duas servirem.
3. **Prove a equivalência.** Os testes de equivalência de cena (`compile-scene-equivalence`) e os do Aquário continuam passando. Se o código gerado mudou, um teste compara a grade de alguns quadros antes e depois da mudança, célula a célula.

## Fora do escopo

- O renderer e o brilho. É o M5-11, que roda em paralelo.
- Mudar a aparência do Aquário.
- Otimizar os outros wallpapers, a menos que caia de graça de uma correção no compilador. Nesse caso, anote os números deles.

## Commits esperados

1. `perf(engine): <o que mudou no código gerado ou no runtime>` ou `perf(wallpapers): <o que mudou no aquário>`
2. Um commit por mudança lógica, cada um com o teste junto.

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- `pnpm bench aquarium lighthouse`, com 3 rodadas antes e 3 depois, na mesma sessão e com a carga da máquina anotada. O Lighthouse serve de controle: se ele também mudar, a diferença é carga, não otimização. Siga o `/benchmark-checklist`.
- Se mexeu no compilador: `pnpm bench` completo antes e depois, para mostrar que nenhum outro wallpaper piorou.
- Capturas do Aquário em 1920×1080 aos 4 e 12 s, antes e depois, numa pasta temporária fora do repositório, com os caminhos absolutos no relatório.
- Se o `graph.json` mudou, rode `pnpm --filter @oleh-wallpapers/wallpapers thumbnails`.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <diagnóstico (onde iam os ms), tabelas antes e depois com a carga, controle, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
