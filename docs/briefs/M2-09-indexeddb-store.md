# M2-09 · `LibraryStore` em IndexedDB, exemplos e modelos

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m2/indexeddb-store` |
| Base | `main` |
| Depende de | M2-04 (merged) |
| Pode rodar junto com | M2-05, M2-06, M2-07, M2-08 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | pendente |

## Objetivo

O playground guarda a biblioteca no IndexedDB do navegador. A cada abertura, coloca os exemplos de `packages/wallpapers` e cria wallpapers novos a partir de dois modelos: modo célula e modo grade.

Fecha três itens do ROADMAP (M2):

- "`LibraryStore` em IndexedDB";
- "Wallpapers de exemplo pré-carregados";
- "Botão 'novo wallpaper' com template", na parte dos dados. O botão vem no M2-10.

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seções `packages/ui` e `apps/web`
- `docs/wallpaper-api.md`, seções manifest.json e main.js, com os dois modos `main` e `frame`
- `packages/ui/src/library-store/`, inteiro, inclusive `contract.ts`
- `packages/wallpapers/src/`, os exemplos e `examples.test.ts`
- `vitest.config.ts` da raiz

## Escopo

**Pode editar:**

- `apps/web/src/store/` (novo)
- `apps/web/vitest.config.ts` (novo), `apps/web/package.json` (dependências e dependências de desenvolvimento) e o lockfile
- `vitest.config.ts` da raiz: só para incluir `apps/*/vitest*.config.ts` nos projetos
- `packages/wallpapers/src/templates/` (novo) e `packages/wallpapers/src/examples.test.ts`
- `packages/ui/src/library-store/library-store.ts` e `index.ts`: só para acrescentar `parseWallpaperId`

**Não pode editar:**

- `apps/web/src/app.tsx`, `main.tsx` e os outros arquivos da demo (o M2-10 troca a demo pelo playground);
- `packages/ui/src/index.ts`;
- `docs/`.

Se precisar, pare com `BLOCKED`.

## O que construir

### O store (`apps/web/src/store/indexeddb-library-store.ts`)

`createIndexedDbLibraryStore(options?: { dbName?: string })` implementa `LibraryStore`.

- **Banco.** Nome padrão `oleh-wallpapers`, um object store `library` com chave `id`, versão 1. Use a API do IndexedDB direto, sem biblioteca de embrulho.
- **Registro guardado:** `{ id, origin, updatedAt, manifest, code, preview?, readme? }`. O manifest fica como o objeto JSON original, e o preview como `ArrayBuffer`.
- **Validação na leitura.** O que vem do disco é fronteira. Cada registro passa por:
  - `parseManifest`;
  - checagem de tipos dos outros campos;
  - `parseWallpaperId` no id.

  Se um registro falhar, `get` devolve `{ kind: "corrupt" }`, e `list` o deixa de fora e continua com os outros. Conte no relatório como isso fica visível (ou não) para quem usa.
- **Erros.** `QuotaExceededError` vira `quota`. Banco que não abre (modo privado, bloqueado, IndexedDB ausente) vira `unavailable`. As promessas nunca rejeitam: todo erro vira `Result`.
- **Contrato.** O store passa em `describeLibraryStoreContract` do `@oleh-wallpapers/ui/library-store/contract`, com `fake-indexeddb` e um banco novo por teste, apagado na limpeza.

### `parseWallpaperId` (`packages/ui/src/library-store/`)

`parseWallpaperId(text: string): WallpaperId | undefined` aceita os ids de `newWallpaperId()` (UUID) e os ids fixos dos exemplos (`example-<manifest.id>`). Teste os dois casos e uma string inválida.

### Exemplos (`apps/web/src/store/seed.ts`)

`seedExamples(store)` grava cada wallpaper de `packages/wallpapers` (plasma e rain) com:

- id `example-<manifest.id>`;
- `origin: "example"`;
- `updatedAt: 0`, para os exemplos irem para o fim da lista.

O código entra com `?raw` e o manifest com `parseManifest`.

Roda a cada abertura e sobrescreve os exemplos. Uma correção num exemplo chega a quem já tinha a biblioteca, e as entradas do usuário não são tocadas.

### Modelos

- `packages/wallpapers/src/templates/cell/` e `templates/grid/`, cada um com `manifest.json` e `main.js`.
  - O modelo de célula exporta `main`. O de grade exporta `frame`, com `setup` guardando estado.
  - Os dois são curtos, rodam de cara com algo animado e simples, e têm um parâmetro `speed` para o `ParamsPanel` ter o que mostrar.
- `examples.test.ts` passa a ignorar a pasta `templates` na lista de exemplos. Um teste novo confere que os modelos passam no `parseManifest` e exportam a função do modo certo.
- `apps/web/src/store/templates.ts` tem `newEntryFromTemplate(kind: "cell" | "grid", existing: readonly LibraryEntry[]): LibraryEntry`:
  - cria uma entrada do usuário com `newWallpaperId()`;
  - o `manifest.id` é `untitled`, ou `untitled-2`, `untitled-3`..., livre entre as existentes;
  - o nome é "Untitled", "Untitled 2"...;
  - `updatedAt` é a hora atual.

## Testes

- `apps/web/vitest.config.ts` roda em Node (ou jsdom, se precisar), com `fake-indexeddb/auto` só nos testes do store.
- A suíte do contrato passa para o store em IndexedDB.
- Testes próprios:
  - um registro corrompido, gravado direto no banco, some do `list` e dá `corrupt` no `get`;
  - o `QuotaExceededError` simulado vira `quota`;
  - `seedExamples` duas vezes deixa só dois exemplos;
  - `seedExamples` não apaga entradas do usuário;
  - `newEntryFromTemplate` escolhe ids e nomes livres.
- O `vitest.config.ts` da raiz inclui os projetos de `apps/`, e `pnpm test` na raiz roda os testes novos.

## Fora do escopo

- A interface: a `Library` é o M2-08, e o botão "novo" e o layout são o M2-10.
- Migrações de versão do banco. A versão 1 é a primeira.

## Commits esperados

1. `feat(ui): parse wallpaper ids from storage`
2. `feat(wallpapers): add the cell and grid templates`
3. `feat(web): store the library in indexeddb`
4. `feat(web): seed the examples and create wallpapers from templates`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Mostre que os testes de `apps/web` aparecem na saída do `pnpm test` da raiz.
- `pnpm build:web` passa.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/indexeddb-store
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: nada
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
