# Convenções

Regras de código, commits, branches e PRs. O que dá para checar por máquina é checado por máquina (Biome, tsc, clippy, commitlint). Este documento cobre o resto.

## Código

### Geral

- **Sem comentários.** Se o código precisa de comentário para ser entendido, renomeie, extraia uma função ou mude o tipo. Exceção única: restrição externa que não controlamos (comportamento do WebView2, regra de uma API do Windows, limite do WebGL), escrita em uma linha com link para a fonte. `/no-comments` roda antes de todo review.
- **Menor mudança que resolve.** Sem abstração para um único chamador, sem camada "para o futuro", sem flag de configuração que ninguém pediu.
- **Nomeie o formato dos dados primeiro.** Antes de escrever lógica, escreva os tipos. Em mudança que cruza módulos, rode `/architect`.
- **Valide na fronteira, confie dentro.** Dado externo (arquivo, mensagem de Worker, payload do Rust, input do usuário) passa por schema na entrada. Depois disso, nada de checagem defensiva repetida.
- **Estados ilegais não compilam.** Uniões discriminadas em vez de booleanos combinados. `Result` em vez de exceção para erro esperado.
- **Teste comportamento.** O teste afirma o que quem usa o módulo enxerga. Refatorar por dentro não quebra teste.

### TypeScript

- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Proibido: `any`, `as` para "consertar" tipo (exceto em teste), `!` não nulo, `enum` (use união de strings), `export default`.
- Arquivos em `kebab-case.ts`. Tipos e componentes em `PascalCase`. Funções e variáveis em `camelCase`. Constantes de módulo em `SCREAMING_SNAKE_CASE` só quando são valores fixos de configuração.
- Um módulo exporta pouco. Se um arquivo passa de ~250 linhas, provavelmente são dois módulos.
- `Result<T, E>` do próprio engine (`{ ok: true, value } | { ok: false, error }`). Sem biblioteca para isso.
- React: componentes funcionais, props tipadas, sem estado global. Estado do app em hooks locais ou num reducer explícito.

### Wallpapers de nós

- O `graph.json` é a fonte. O `main.js` ao lado é gerado por `pnpm --filter @oleh-wallpapers/wallpapers build:graphs` e nunca é editado à mão; um teste confere que está em dia.
- O `main.js` gerado não segue o formatador do Biome. Todo exemplo de nós novo entra na lista de exclusões de `packages/wallpapers/biome.json`.
- Posições dos nós sem sobreposição no editor e com as ligações da esquerda para a direita; o teste de layout de `packages/wallpapers` confere todo `graph.json`.

### Rust

- `cargo fmt` e `cargo clippy --all-targets -- -D warnings` limpos.
- Erros com `thiserror` nos módulos e conversão para string só na borda do comando Tauri.
- Sem `unwrap`/`expect` fora de teste e da inicialização do app.
- Todo `unsafe` (chamadas Win32) fica em funções pequenas dentro do módulo dono, com o motivo da restrição externa em uma linha e link para a doc da Microsoft.
- Comandos Tauri finos: validam entrada, chamam uma função do módulo, convertem erro.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), em inglês, imperativo, sem ponto final. Checado por commitlint no hook `commit-msg`.

```
type(scope): subject

Body opcional explicando o porquê, não o como. Linhas de até 72 colunas.
```

### Tipos

`feat` · `fix` · `refactor` · `perf` · `test` · `docs` · `build` · `ci` · `chore`

### Escopos

| Escopo | Área |
| --- | --- |
| `engine` | `packages/engine` fora de runtime e renderer |
| `runtime` | `packages/engine/src/runtime` |
| `renderer` | `packages/engine/src/renderer` |
| `ui` | `packages/ui` |
| `web` | `apps/web` |
| `desktop` | `apps/desktop` (frontend) |
| `tauri` | `apps/desktop/src-tauri` (Rust) |
| `wallpapers` | `packages/wallpapers` |
| `spec` | `docs/wallpaper-api.md` |
| `adr` | `docs/decisions` |
| `roadmap` | `docs/ROADMAP.md` |
| `plans` | `docs/plans/` |
| `repo` | raiz, tooling, configs compartilhadas |

### Regras de separação

- **Um commit, uma mudança lógica.** Se a mensagem precisa de "and", são dois commits.
- **O teste vai junto do comportamento.** `feat(engine): parse manifest params` traz o parser e os testes dele.
- **Refatoração separada de feature.** Primeiro `refactor` que não muda comportamento (testes passam iguais), depois `feat` em cima.
- **Formatação nunca misturada.** Mudança só de formatação vai em `chore(repo): format`.
- **Todo commit compila e passa nos testes.** Nada de "WIP" no histórico de `main`.
- **Rode `/deslop` antes de commitar.**

### Exemplos

```
feat(engine): parse and validate manifest params
test(runtime): cover watchdog termination on stuck frame
refactor(renderer): extract atlas packing from GlyphRenderer
fix(tauri): reattach underlay after explorer restart
docs(adr): record choice of fflate for package io
docs(roadmap): mark M1 runtime items done
```

## Branches e PRs

- `main` sempre verde. Ninguém commita direto em `main`, com uma exceção: o orquestrador commita direto mudanças só de `docs/` (planos, briefs, ROADMAP, ADRs, convenções), porque as worktrees das threads partem de `main` e precisam enxergar os briefs. Código nunca entra assim.
- Branch por unidade de trabalho: `m1/manifest-parser`, `m4/underlay-spike`. Prefixo é o marco.
- Um PR por unidade verificável. Tamanho alvo: até ~400 linhas alteradas fora de testes e lockfile.
- Título do PR no formato de commit: `feat(engine): manifest parser`.
- Corpo do PR com até 40 linhas, nestas seções, omitindo as vazias: `## Why`, `## What changed`, `## Scope`, `## Tradeoffs`, `## Blast Radius`, `## Verification`.
- Merge por **rebase** (preserva os commits separados). Sem squash, porque os commits já são unidades.
- Antes do merge: CI verde, `/no-comments` rodado, review do orquestrador feito, itens do ROADMAP marcados pelo orquestrador.

## Docs

- Em português, frases curtas, sem enrolação.
- Toda decisão que muda arquitetura, formato ou dependência importante vira ADR em `docs/decisions/NNNN-titulo-curto.md`, usando o [template](decisions/0000-template.md).
- A spec da API só muda junto com um ADR e uma linha no Histórico dela.
