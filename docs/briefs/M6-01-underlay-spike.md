# M6-01 · Spike do underlay e do isolamento da janela de wallpaper

| Campo | Valor |
| --- | --- |
| Thread | tauri |
| Branch | `m6/underlay-spike` (não entra no `main`) |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M6-02, M6-03, M6-06 |
| Modelo sugerido | Opus |
| Skills | padrão |
| Status | concluído (relatório em `docs/plans/M6-01-spike.md`) |

## Objetivo

Um relatório que decide como prender a janela de wallpaper atrás dos ícones e prova que o código de um wallpaper, rodando nessa janela, não alcança a rede nem o IPC do Tauri.

Esta máquina **é** o Windows do operador (Windows 11 Home, build 26300). O operador autorizou testar o que for preciso. Prove por evidência medida, não por leitura de documentação.

## Leia antes

- `CLAUDE.md`
- `docs/ARCHITECTURE.md`, seção `apps/desktop` inteira
- `docs/decisions/0005-desktop-underlay.md`
- `docs/decisions/0003-user-code-in-worker.md` e `docs/decisions/0007-runtime-worker-bootstrap.md`
- `apps/desktop/` inteiro (é um esqueleto)

## Escopo

**Pode editar:** tudo em `apps/desktop/` dentro da worktree, e scripts de prova na worktree.

**Não pode editar:** `packages/`, `apps/web/`, `docs/`.

Nada desta branch entra no `main`. O orquestrador guarda o relatório em `docs/plans/M6-01-spike.md`.

## O que construir

1. **Underlay com o plugin.** Adicione `tauri-plugin-desktop-underlay` (linha 0.2) e abra uma segunda janela, sem moldura, do tamanho do monitor principal, com uma página de cor e padrão bem reconhecíveis (por exemplo, xadrez magenta e verde com um contador de quadros). Prenda-a atrás dos ícones.
2. **Prova do underlay**, com um script PowerShell que chama a Win32 por P/Invoke:
   - a hierarquia: a janela do app, o pai dela, e onde fica em relação a `Progman`, `WorkerW` e `SHELLDLL_DefView`;
   - `WindowFromPoint` sobre a posição de um ícone do desktop devolve a lista de ícones (`SysListView32`), não a nossa janela;
   - uma captura da tela com o desktop à mostra, em que o padrão aparece atrás dos ícones. Para ver o desktop, use `(New-Object -ComObject Shell.Application).MinimizeAll()` e depois `UndoMinimizeALL()`, e restaure as janelas do operador ao terminar;
   - mostrar e esconder o desktop (`ToggleDesktop()` duas vezes, o efeito do Win+D): a janela continua presa e visível;
   - o contador de quadros continua andando com a janela atrás dos ícones.
   **Não mate o Explorer.** Reiniciar o Explorer fica para o roteiro do operador. Descreva no relatório como o app vai reanexar (por exemplo, a mensagem registrada `TaskbarCreated`) e se o plugin já faz isso.
3. **Plano B, só se o plugin falhar** em algum critério do passo 2: implemente o mínimo com o crate `windows` (mensagem `0x052C` para `Progman`, localizar a `WorkerW` ou o filho de `Progman` no 24H2, `SetParent`) e rode a mesma prova.
4. **Isolamento.** Na janela de wallpaper, ligue a CSP da ARCHITECTURE (`default-src 'self'; script-src 'self' blob:; worker-src blob:; connect-src 'none'; img-src 'self' data: blob:`), mais o que o Tauri exigir para o IPC da página funcionar. Registre a CSP final que o WebView recebe (o Tauri reescreve a CSP; leia a efetiva no DevTools ou por `document` e pelos cabeçalhos).
   - Crie um Worker de blob na página, como o runtime faz, e de dentro dele tente:
     - `fetch("https://example.com")`;
     - `fetch` para o endpoint de IPC do Tauri (`http://ipc.localhost/...`, e `ipc://localhost/...`), chamando um comando de verdade registrado só para o teste, com e sem os cabeçalhos que o `invoke` manda;
     - `import("https://example.com/x.js")`;
     - `new WebSocket("wss://example.com")`.
   - Na página principal, `invoke` do comando de teste funciona.
   - Registre o resultado de cada tentativa. **Se o Worker conseguir chamar um comando**, pare com `ISSUES`, descreva como e proponha a mitigação. Não afrouxe a CSP para passar.
5. **Custo.** Com a janela atrás dos ícones e o padrão animado a 30 fps, anote o uso de CPU do processo do app e do WebView2 por 30 s (`Get-Counter` ou `Get-Process`).

## Fora do escopo

- Wallpaper de verdade, `library`, `settings`, comandos do produto. São M6-03 e M6-04.
- Vários monitores e pausa em tela cheia. São M7.

## Commits esperados

Commits livres na branch, para o orquestrador poder rodar a prova de novo. Assunto no padrão do projeto, por exemplo `chore(tauri): prototype the desktop underlay`.

## Verificação

- `pnpm dev:desktop` na worktree abre as duas janelas sem erro.
- Os scripts de prova rodam de novo e dão o mesmo resultado.
- As janelas do operador voltam ao estado de antes ao fim de cada prova.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/underlay-spike
COMMITS: <SHA curto e assunto, um por linha>
DECISÃO: plugin | implementação própria, e por quê
UNDERLAY: <cada critério do passo 2, com o resultado medido e o caminho da captura>
REANEXAR: <como o app reanexa quando o Explorer reinicia, e se o plugin já faz isso>
ISOLAMENTO: <a CSP efetiva e o resultado de cada tentativa do Worker e da página>
CUSTO: <CPU do app e do WebView2 em 30 s>
PARA O M6-04: <o que o brief da janela de wallpaper precisa saber: crate e versão, configuração, armadilhas>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
