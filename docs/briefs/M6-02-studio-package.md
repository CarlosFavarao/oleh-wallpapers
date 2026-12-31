# M6-02 · A interface do playground vira o `Studio` em `packages/ui`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m6/studio-package` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M6-01, M6-03, M6-06 |
| Modelo sugerido | Sonnet |
| Skills | padrão (não muda tela) |
| Status | merged (#65) |

## Objetivo

A janela de gerenciamento do desktop (M6-05) precisa da mesma tela do playground. Hoje essa tela mora em `apps/web/src/playground/` e só o web enxerga. Este PR **só move código**: a tela vira o `Studio` em `packages/ui`, e o `apps/web` passa a montar o `Studio` com o `LibraryStore` de IndexedDB. Nada muda para quem usa o site.

## Leia antes

- `CLAUDE.md`
- `docs/ARCHITECTURE.md`, seções `packages/ui` e `apps/web`
- `docs/CONVENTIONS.md`
- `apps/web/src/` inteiro e `apps/web/vite.config.ts`

## Escopo

**Pode editar:** `apps/web/`, `packages/ui/` (pasta nova `src/studio/`, `index.ts`, `package.json`, configs de teste), `pnpm-lock.yaml`.

**Não pode editar:** `packages/engine/`, `packages/wallpapers/`, `apps/desktop/`, `docs/`.

## O que construir

1. **Mover** com `git mv`, para `packages/ui/src/studio/`:
   - tudo de `apps/web/src/playground/`, com os testes e os CSS modules;
   - de `apps/web/src/store/`: `templates`, `seed`, `bundled-wallpapers` e `example-thumbnails`, com os testes.
   - Fica em `apps/web`: `indexeddb-library-store`, `library-record`, `csp.ts`, `browser-setup.ts`, `main.tsx` e `app.tsx`.
2. **API do `Studio`.** `packages/ui` exporta, pelo `index.ts`:
   - `Studio` (o atual `Playground`), que recebe o `Boot`;
   - `bootStudio(createStore)` (o atual `bootPlayground`), que recebe a fábrica do `LibraryStore` e continua caindo para o store em memória quando o persistente falha;
   - os tipos `Boot` e o que mais o `app.tsx` do web precisar.
   O `createIndexedDbLibraryStore` deixa de ser o padrão de `bootStudio`: o web passa a fábrica explicitamente. Fora isso, mantenha as assinaturas.
3. **`apps/web`** fica com o `app.tsx` montando `Studio` com `bootStudio(createIndexedDbLibraryStore)`, a tela de falha que já existe, e o `vite.config.ts` importando o `prefetch-editor` do lugar novo.
4. **Dependências.** `@oleh-wallpapers/wallpapers` passa de dev para dependência de `packages/ui`, porque `bundled-wallpapers` importa os pacotes da vitrine. O caminho do `import.meta.glob` dos sprites do Aquário muda junto. Mova para `packages/ui` as devDependencies de teste que os testes movidos usam.
5. **Testes.** Os testes movidos rodam pelos configs de `packages/ui` (jsdom e browser). Se um teste precisar de setup que só existe no web (por exemplo `browser-setup.ts` ou `test-setup.ts`), mova ou copie o setup para `packages/ui`, sem duplicar lógica de produção.
6. **Nomes.** `Playground` vira `Studio` e `bootPlayground` vira `bootStudio`. Os outros nomes de arquivo e de função ficam como estão, para o diff de similaridade ficar limpo.

## Fora do escopo

- Botão de aplicar, `LibraryStore` do Tauri, qualquer mudança visual ou de comportamento.
- Reorganizar os arquivos movidos além do necessário para compilar.

## Commits esperados

1. `refactor(ui): move the playground into packages/ui as the Studio`: o `git mv`, os imports e a API nova, com os testes movidos passando.
2. `refactor(web): mount the Studio with the IndexedDB store`: se couber separar; senão, tudo no primeiro commit, e diga por quê no relatório.

## Verificação

- `pnpm check:js` e `pnpm test` passam, com o mesmo número de testes de antes (anote antes e depois).
- `git diff -M --stat main` mostra os arquivos como renomeados, com similaridade alta.
- `pnpm build` e `pnpm -C apps/web build:pages` passam.
- Rode o playground (`pnpm -C apps/web exec vite --port <porta do prompt> --strictPort`) e confira: abrir um wallpaper, editar o código, criar pelo "+", "All", importar e exportar. Print da tela inicial e do "All".
- Lighthouse do build de produção local, antes e depois (mobile), para provar que o bundle não piorou.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/studio-package
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, contagem de testes antes e depois, caminhos dos prints, Lighthouse antes e depois>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos para o operador, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
