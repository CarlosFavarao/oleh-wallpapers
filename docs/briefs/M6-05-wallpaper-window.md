# M6-05 · Janela de wallpaper: wallpaper ativo, `settings` e parâmetros ao vivo

| Campo | Valor |
| --- | --- |
| Thread | tauri + desktop-front |
| Branch | `m6/wallpaper-window` |
| Base | `main` |
| Depende de | M6-02, M6-03, M6-04 |
| Pode rodar junto com | nenhum brief de `apps/desktop` |
| Modelo sugerido | Opus |
| Skills | padrão (a janela não tem interface) |
| Status | merged (#69) |

## Objetivo

A janela de wallpaper presa atrás dos ícones (M6-04) passa a rodar o wallpaper ativo. O app guarda qual é o ativo e os parâmetros dele, a janela de gerenciamento troca o ativo e os parâmetros por comando, e a janela de wallpaper reage ao vivo: troca o pacote quando o ativo muda e aplica parâmetros sem recarregar.

## Leia antes

- `CLAUDE.md`, principalmente "Código de terceiros é hostil" e "Valide na fronteira"
- `docs/ARCHITECTURE.md`, seção `apps/desktop` (Fluxo: aplicar um wallpaper)
- `docs/plans/M6.md`, Decisões do plano
- `docs/plans/M6-01-spike.md`, seções Isolamento e Armadilhas
- `docs/wallpaper-api.md`, seção "Erros e limites" (o que o desktop faz com exceção em `main` e `frame`)
- `apps/desktop/src-tauri/src/library/` (M6-03) e `src/underlay/` (M6-04)
- `packages/ui/src/preview/` e `packages/engine/src/manifest/manifest.ts` (`resolveParams`)

## Escopo

**Pode editar:** `apps/desktop/` inteiro (`src-tauri/`, `wallpaper.html`, `src/wallpaper/`, `vite.config.ts`, `package.json`), `packages/ui/src/preview/` só se for preciso um modo sem sobreposição de erro, `pnpm-lock.yaml`.

**Não pode editar:** `packages/engine/`, `packages/ui/src/studio/`, `apps/web/`, `docs/`.

## O que construir

1. **`settings`** com `tauri-plugin-store` (linha estável 2.x), arquivo `settings.json` na pasta de dados do app. Formato por monitor, com uma chave só por enquanto:
   `{ "active": { "primary": { "id": "<WallpaperId>", "params": { "<nome>": <número | texto | booleano> } } } }`.
   O Rust lê e valida o que vem do disco (id pelo `WallpaperId` do M6-03; `params` só objeto plano de valores primitivos, até 64 KB serializado). Lixo no arquivo vira "nenhum ativo", sem derrubar o app.
2. **Comandos.**
   - `set_active_wallpaper({ id, params })`, só para a janela `main`: valida, confere que o id existe na `library`, grava em `settings`, cria a janela de wallpaper se ela não existir e emite `wallpaper:changed` para `wallpaper-primary`.
   - `clear_active_wallpaper()`, só para a `main`: apaga o ativo e emite o mesmo evento.
   - `get_active_wallpaper()`, só para `wallpaper-*`: devolve `{ id, params, updatedAt } | null`.
   - `read_active_package()`, só para `wallpaper-*`: devolve os bytes crus (`tauri::ipc::Response`) do pacote **ativo**, conferidos pela `library`. A janela de wallpaper nunca lê um id qualquer.
   - Gravar o pacote do id ativo pela `library_write` e remover o id ativo pela `library_remove` também emitem `wallpaper:changed` (remover limpa o ativo).
   O payload do evento é só um aviso (`{ revision }`); a janela de wallpaper busca o estado pelos comandos, para não haver dois caminhos de dados.
3. **Página da janela de wallpaper** (`src/wallpaper/`, entrada `wallpaper.html` do M6-04, mantendo a CSP em `<meta>`):
   - no carregamento e a cada `wallpaper:changed`, chama `get_active_wallpaper`; se o id ou o `updatedAt` mudou, chama `read_active_package` e passa os bytes por `readPackage` (fronteira); se só os parâmetros mudaram, aplica sem recarregar;
   - passa os parâmetros por `resolveParams` com o manifest do pacote;
   - mostra o `Preview` em tela cheia, sem nenhuma interface e sem a sobreposição de erro;
   - pacote inválido ou nenhum ativo: tela preta, e o erro vai para o log;
   - o `Preview` com erro mantém o último quadro bom; quando o host para (30 quadros seguidos com erro, regra da spec), a janela emite `wallpaper:stopped` para a `main`, que vai avisar o usuário no M6-07.
   - O bundle desta entrada não pode carregar o `Studio`, o Monaco nem o React Flow: importe só por subpaths que não os puxem e anote o tamanho do bundle no relatório.
4. **Capabilities.** `main`: `library_*`, `set_active_wallpaper`, `clear_active_wallpaper`, ouvir `wallpaper:stopped`. `wallpaper-*`: `get_active_wallpaper`, `read_active_package`, ouvir `wallpaper:changed`, emitir `wallpaper:stopped`. Nada além disso. Teste de ACL com `tauri::test` nos dois sentidos.
5. **Isolamento, de novo, no produto.** Um teste (manual com roteiro, ou automatizado se der) com um wallpaper cujo `main.js` tenta `fetch` para a rede e para `http://ipc.localhost`: nada passa, e o console da janela mostra a violação de CSP. Use o DevTools da janela de wallpaper no dev para conferir.

## Armadilha do M6-04

Depois do `SetParent`, o tao ainda acha que `wallpaper-primary` é uma janela de nível superior e oculta. Qualquer setter do Tauri nela (`show`, `set_size`, `set_focusable`, `set_ignore_cursor_events` e afins) roda o `apply_diff` do tao, que chama `ShowWindow(SW_HIDE)` e regrava o `GWL_STYLE` sem `WS_CHILD` (tao 0.38, `window_state.rs`). Não use a API de janela do Tauri nela. Se precisar recriar ou redimensionar, passe pelo módulo `underlay`, que prende de novo.

## Fora do escopo

- Botão "Set as wallpaper", `LibraryStore` do Tauri e seeding da vitrine: M6-07.
- Um wallpaper por monitor, pausa em tela cheia: M7.

## Commits esperados

1. `feat(tauri): store the active wallpaper and its params`: `settings`, os comandos, os eventos e as capabilities, com testes.
2. `feat(desktop): run the active wallpaper in the wallpaper window`: a página, com testes.

## Verificação

- `cargo test` (settings com lixo, params grandes ou aninhados, id inexistente, ACL dos comandos novos nos dois sentidos, eventos emitidos ao gravar e remover o ativo).
- Testes Vitest da página com `invoke` e `listen` simulados: troca de ativo recarrega; troca só de params não recarrega e aplica; pacote inválido dá tela preta; `wallpaper:stopped` emitido quando o host para.
- `pnpm check`, `pnpm build:desktop`, tamanho do bundle da entrada `wallpaper`.
- No app em dev: com um wallpaper gravado e ativado por um comando de teste (pelo DevTools da `main`, `invoke("set_active_wallpaper", …)`), a janela atrás dos ícones roda o wallpaper; mudar um parâmetro pelo mesmo caminho muda a imagem sem recarregar. Uma captura da janela por `PrintWindow`, fora do repositório, sem mexer nas janelas do operador.
- Roteiro para o operador.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/wallpaper-window
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos, tamanho do bundle, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PARA O M6-07: <assinaturas exatas dos comandos e eventos>
PRECISA DE OLHO HUMANO: <passos numerados para o operador>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
