# M6-07 · Janela de gerenciamento: Studio no desktop e "Set as wallpaper"

| Campo | Valor |
| --- | --- |
| Thread | desktop-front + ui |
| Branch | `m6/management-window` |
| Base | `main` |
| Depende de | M6-05 |
| Pode rodar junto com | nenhum brief de `apps/desktop` |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design` dentro de `docs/design.md` |
| Status | em andamento |

## Objetivo

A janela principal do app passa a ser o mesmo `Studio` do site, com a biblioteca guardada no disco pelos comandos do M6-03. Nela o usuário escolhe um wallpaper e o aplica na área de trabalho com "Set as wallpaper". Com o wallpaper aplicado, mexer nos parâmetros muda o desktop ao vivo. Na primeira execução, a vitrine já está na biblioteca.

## Leia antes

- `CLAUDE.md`, principalmente "Código de terceiros é hostil" e "Valide na fronteira"
- `docs/design.md` inteiro (o Studio no desktop segue a Galeria; nada de tema novo)
- `docs/ARCHITECTURE.md`, seção `apps/desktop`
- `docs/briefs/M6-05-wallpaper-window.md` e o relatório no PR do M6-05 (assinaturas dos comandos e eventos)
- `apps/web/src/app.tsx` e `apps/web/src/store/` (como o site monta o Studio sobre o IndexedDB)
- `packages/ui/src/library-store/` (contrato `LibraryStore`) e `packages/ui/src/studio/` (`bootStudio`, seed, autosave, export)
- `apps/desktop/src-tauri/src/library/` e `src/settings/`

## Escopo

**Pode editar:** `apps/desktop/` inteiro, `packages/ui/src/studio/` e `packages/ui/src/library/` (só o necessário para a ação de aplicar e o aviso), `packages/ui/package.json` se precisar de subpath, `pnpm-lock.yaml`.

**Não pode editar:** `packages/engine/`, `apps/web/` (a não ser para mover código compartilhado, ver item 5), `docs/`.

## Comandos que já existem (M6-03 e M6-05)

- `library_list()` → `Array<{ id, origin, updatedAt }>`
- `library_read({ id })` → bytes do `.oleh` (`ArrayBuffer` pelo protocolo custom, `number[]` pelo postMessage; aceite os dois, como `apps/desktop/src/wallpaper/bridge.ts`)
- `library_write(bytes, { headers: { "x-wallpaper-id", "x-origin", "x-updated-at" } })`
- `library_remove({ id })`
- `set_active_wallpaper({ id, params })`, `clear_active_wallpaper()`: só `main`
- Erros: `{ kind: "unavailable" | "quota" | "corrupt" | "invalid" | "missing", message }`
- Evento `wallpaper:stopped` para a `main`: `{ id, message }`. O `message` é texto escrito por código de terceiros.

## O que construir

1. **`LibraryStore` do Tauri** em `apps/desktop/src/store/`, com o mesmo contrato e os mesmos testes de contrato (`packages/ui/src/library-store/contract.ts`) que o IndexedDB passa.
   - Tudo que volta do Rust passa por schema (zod) e os bytes por `readPackage`. Entrada que não lê vira o mesmo tratamento que o IndexedDB dá a registro corrompido.
   - `get` de id inexistente (`missing`) devolve `undefined`. `remove` de id inexistente é sucesso.
   - Mapeie `invalid` e `missing` inesperados para os `kind` do contrato (`unavailable`, `quota`, `corrupt`) de um jeito documentado no teste.
   - `setPreview`: lê, confere o fingerprint, regrava com o preview novo **mantendo o `updatedAt`**, para que uma miniatura nova não recarregue a janela de wallpaper.
2. **Montar o Studio** em `apps/desktop/src/app.tsx` com `bootStudio(createTauriLibraryStore)`, do jeito que o site faz. O seed do `bootStudio` cobre a vitrine na primeira execução; confira que uma segunda execução não duplica nem sobrescreve o que o usuário mudou.
3. **Aplicar o wallpaper.** O Studio ganha uma prop opcional para a integração de desktop (o site não passa nada e não muda). Desenhe o tipo antes de codar; nome e forma são seus, por exemplo `desktop?: { activeId, apply(entry, params), clear() }`.
   - Botão "Set as wallpaper" no lugar de ação principal da obra aberta, seguindo a Galeria (laranja só na ação principal e no que está ativo). Se o rascunho ainda não foi gravado, grave antes de aplicar.
   - Quando a obra aberta é a ativa, o botão mostra o estado ("On the desktop" ou equivalente) e oferece parar (`clear_active_wallpaper`). A biblioteca marca qual é a ativa.
   - Parâmetros ao vivo: com a obra aberta ativa, mudar um parâmetro chama `set_active_wallpaper` com debounce (uns 100 ms) e nunca com estado velho depois do último valor.
   - A `main` precisa saber o ativo ao abrir: libere `get_active_wallpaper` também para a `main` (capability e teste de ACL) ou crie um comando só dela. Justifique no relatório.
4. **Aviso de parada.** Ouça `wallpaper:stopped`, parseie com schema, corte o `message` (uns 300 caracteres) e mostre como texto puro num aviso da Galeria (reuse o `Callout` ou a lista de avisos do Studio), com o nome da obra e uma ação para abrir a obra.
5. **CSP da janela principal no build.** Hoje `tauri.conf.json` tem `"csp": null`. Ponha a mesma política do site (`apps/web/csp.ts`), acrescida só do que o Tauri precisa, sem `connect-src` para rede. Evite duas cópias que divergem: um teste que falha se as duas políticas divergirem, ou a política num lugar só que as duas apps importam.
   - Prove no build de produção que o Studio da janela principal roda um wallpaper cujo `main.js` tenta `fetch` e `import()` para a rede e para `http://ipc.localhost`, e nada passa.
6. **Importar e exportar `.oleh` no app.** O Studio já importa por `<input type="file">` e exporta por download. Confira no WebView2 (build de produção) que os dois funcionam. Se o download não salvar um arquivo, pare com `BLOCKED` e descreva o que viu; não adicione plugin de diálogo ou de arquivo sem decisão do orquestrador.

## Fora do escopo

- Um wallpaper por monitor, pausa em tela cheia, bandeja do sistema, iniciar com o Windows: M7.
- Mudanças no formato do `settings` ou nos comandos do M6-05, fora a liberação do item 3.

## Commits esperados

1. `feat(desktop): keep the Studio library in the app data folder`: o `LibraryStore` do Tauri e o Studio montado, com testes.
2. `feat(ui): let the Studio set the open wallpaper on the desktop`: a prop, o botão, o estado ativo e os parâmetros ao vivo, com testes.
3. `feat(desktop): warn when the desktop wallpaper stops`: o aviso, com testes.
4. `feat(desktop): apply the site content security policy to the main window`: a CSP, com o teste de divergência.

## Verificação

- Testes de contrato do `LibraryStore` do Tauri com `invoke` simulado, mais os casos de bytes nos dois formatos, `missing` e entrada corrompida.
- Testes do Studio: sem a prop, nada muda (os testes do site passam iguais); com a prop, aplicar chama `apply`, a obra ativa mostra o estado, parâmetros com debounce mandam só o último valor.
- `pnpm check`, `pnpm test` dos projetos tocados, `pnpm build:desktop`, `pnpm build:web` (o site não pode crescer por causa da prop).
- No app (dev e build de produção), com o guard de `apps/desktop/scripts/win32.ps1` antes: primeira execução mostra a vitrine; "Set as wallpaper" põe a obra atrás dos ícones; mover um parâmetro muda o desktop sem piscar; parar deixa preto; um wallpaper que lança exceção mostra o aviso na janela principal. Capturas fora do repositório.
- `/web-design-guidelines` roda no review do orquestrador, não aqui.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/management-window
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos, tamanhos dos bundles, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
