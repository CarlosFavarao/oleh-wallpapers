# M6-03 · Módulo `library` em Rust

| Campo | Valor |
| --- | --- |
| Thread | tauri |
| Branch | `m6/library-module` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M6-01, M6-02, M6-06 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O app desktop guarda os wallpapers numa pasta do usuário. Este PR cria o módulo `library` do `src-tauri` e os comandos que o frontend vai usar (M6-04 e M6-05) para listar, ler, gravar e remover wallpapers, com as checagens de segurança do zip feitas no Rust antes de gravar e antes de entregar bytes.

## Leia antes

- `CLAUDE.md`, principalmente "Código de terceiros é hostil" e "Valide na fronteira"
- `docs/ARCHITECTURE.md`, seção `apps/desktop`
- `docs/wallpaper-api.md`, seções do pacote e "Erros e limites"
- `packages/engine/src/package/unpack.ts`: as regras de nome e tamanho que o frontend já aplica
- `packages/ui/src/library-store/library-store.ts`: o contrato que o frontend vai implementar em cima destes comandos (M6-05)
- `apps/desktop/src-tauri/`

## Escopo

**Pode editar:** `apps/desktop/src-tauri/` (código, `Cargo.toml`, `Cargo.lock`, `capabilities/`).

**Não pode editar:** `apps/desktop/src/`, `packages/`, `apps/web/`, `docs/`.

## O que construir

1. **Formato no disco.** Raiz: a pasta de dados do app (`app.path().app_data_dir()`, que no Windows fica em `%APPDATA%\io.github.carlosfavarao.oleh-wallpapers`), subpasta `wallpapers\<id>\`, com:
   - `package.oleh`: o zip do pacote, igual ao que o export gera;
   - `entry.json`: `{ "origin": "example" | "user", "updatedAt": <ms> }`.
   O módulo recebe a raiz por parâmetro, para os testes usarem uma pasta temporária.
2. **Id.** Um tipo `WallpaperId` que só nasce de um texto que bate com o UUID minúsculo ou com `^example-[a-z0-9][a-z0-9-]{1,47}$` (os mesmos padrões de `parseWallpaperId` em `library-store.ts`). Todo comando que recebe id converte primeiro; id inválido é erro, nunca caminho.
3. **Checagens do zip**, as mesmas regras de `unpack.ts`, num tipo que só existe depois de conferido:
   - zip de até 5 MB;
   - só entradas na raiz com os nomes aceitos (`manifest.json`, `main.js`, `graph.json`, `preview.webp`, `README.md`, `sprites/<nome>.json` com o nome de sprite da spec), sem `..`, sem barra invertida, sem caminho absoluto, sem nome repetido;
   - tamanho descompactado de cada entrada dentro do limite do arquivo, e total descompactado até 5 MB, conferidos pelo tamanho declarado **e** pelo que sai de fato ao descompactar (zip bomb);
   - até 32 sprites;
   - `manifest.json` e `main.js` presentes.
   Use o crate `zip` sem features de criptografia. O Rust não conhece o schema do manifest: isso é do `readPackage` no frontend.
4. **Comandos** (registrados no `lib.rs`):
   - `library_list() -> Vec<{ id, origin, updatedAt }>`: entradas com `entry.json` legível; uma pasta corrompida é pulada e registrada no log, sem derrubar a lista;
   - `library_read(id) -> tauri::ipc::Response`: os bytes do `package.oleh`, conferidos de novo antes de sair;
   - `library_write(request: tauri::ipc::Request)`: corpo cru com os bytes do zip, id, `origin` e `updatedAt` em cabeçalhos; confere tudo e grava de forma atômica (arquivo temporário na mesma pasta e `rename`), primeiro o `package.oleh`, depois o `entry.json`;
   - `library_remove(id)`: apaga a pasta do id; id que não existe não é erro.
   Erros voltam ao frontend como um objeto `{ kind: "unavailable" | "quota" | "corrupt" | "invalid", message }` serializado, sem caminho absoluto do disco na mensagem.
5. **Capabilities.** Só a janela `main` pode chamar estes comandos. A janela de wallpaper (M6-04) não recebe nenhum deles.

## Fora do escopo

- `LibraryStore` em TypeScript, seeding da vitrine e tela. São M6-05.
- `settings` e comandos do wallpaper ativo. São M6-04.
- Associação do `.oleh` com o Windows. É M7.

## Commits esperados

1. `feat(tauri): validate wallpaper ids and package zips`: os tipos e as checagens, com os testes.
2. `feat(tauri): store wallpapers in the app data folder`: os comandos, a gravação atômica e as capabilities, com os testes.

## Verificação

- `cargo test` (rode de `apps/desktop/src-tauri`) com um teste por regra: id inválido (com `..`, com barra, maiúsculo), entrada fora da lista, entrada em pasta, `..` no nome, nome repetido, arquivo acima do limite pelo tamanho declarado, arquivo que mente o tamanho declarado e descompacta mais (zip bomb), zip acima de 5 MB, mais de 32 sprites, falta de `manifest.json`, gravação que falha no meio não deixa `package.oleh` pela metade, pasta corrompida pulada na lista.
- Um teste com um `.oleh` de verdade, gerado pelo `writePackage` a partir de um wallpaper de `packages/wallpapers` e salvo como fixture de teste no `src-tauri`, passa nas checagens.
- `pnpm check:rust` passa (fmt e clippy com `-D warnings`).
- `pnpm build:desktop` passa.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/library-module
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos>
DECISÕES: <decisões reversíveis que tomou e por quê>
PARA O M6-05: <assinatura exata de cada comando, nomes dos cabeçalhos do library_write e formato do erro>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
