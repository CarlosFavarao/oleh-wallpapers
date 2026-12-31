# M6-01 · Relatório do spike do underlay

Rodado em 2026-12-31 nesta máquina, que é o Windows do operador (Windows 11, build 26300), no build de desenvolvimento e no de produção. Os protótipos e os scripts de prova ficam na branch local `m6/underlay-spike`, que não vai para o GitHub: as capturas mostram o desktop do operador.

## Resposta

O `tauri-plugin-desktop-underlay` 0.2.1 passa em todos os critérios. Mesmo assim, a decisão é **implementação própria** do módulo `underlay`, com o crate `windows` (ADR 0005 atualizado):

- o plugin rebaixa o `tauri` de 2.13.1 para 2.11.6 (ele depende de `gtk` 0.18 para Linux, e o resolver do cargo avalia todos os alvos). Um `cargo add` puro gera um lock que não compila; foi preciso fixar cinco crates do Tauri com `cargo update --precise`;
- ele não reanexa depois que o Explorer reinicia: guarda os rótulos das janelas já presas e ignora um segundo `set_desktop_underlay(true)`;
- o que ele faz são cerca de 50 linhas de Win32, que o app precisa conhecer de qualquer jeito para reanexar.

## Underlay

| Critério | Resultado |
| --- | --- |
| Hierarquia | `Progman` tem dois filhos: `SHELLDLL_DefView` (com a `SysListView32` dos ícones) em cima e uma `WorkerW` embaixo. A `WorkerW` é filha de `Progman` (layout do 24H2), não janela de nível superior, e só existe depois da mensagem `0x052C`. A janela do app vira filha dessa `WorkerW`, no retângulo (0,0)-(1920,1080) |
| Ordem | `DefView` no índice 0 e `WorkerW` no 1. `ChildWindowFromPointEx(Progman, centro)` devolve `SHELLDLL_DefView` |
| Ícones clicáveis | `WindowFromPoint` sobre o primeiro ícone (retângulo lido por `LVM_GETITEMRECT`) devolve a `SysListView32`, não a janela do app |
| Visível atrás dos ícones | Captura com as janelas minimizadas e render de `Progman` por `PrintWindow`: o padrão de teste aparece atrás dos ícones |
| Win+D | `ToggleDesktop()` duas vezes: a janela continua presa e visível |
| Animação | 30 fps com janelas por cima, com o desktop à mostra e durante o Win+D |

## Reanexar

Não testado: matar o Explorer fica para o roteiro do operador. Plano: uma janela de nível superior do app escuta a mensagem registrada `TaskbarCreated`, refaz `0x052C`, acha a `WorkerW` e faz `SetParent` de novo. Falta descobrir se a janela do WebView é destruída junto com a `WorkerW`, que pertence ao Explorer, ou se só fica órfã. Se for destruída, o app recria a janela de wallpaper.

## Isolamento

- O Tauri aplica a CSP do `tauri.conf.json` ao app inteiro, por cabeçalho, só no build de produção. No dev desktop ela não vale (o webview carrega o `devUrl` direto). Por isso a CSP estrita da janela de wallpaper vai **também** como `<meta>` no HTML dela: vale nos dois modos e se soma ao cabeçalho.
- O Tauri não acrescenta `ipc:` nem `http://ipc.localhost` ao `connect-src`. Com `connect-src 'none'`, o `invoke` da página cai no `postMessage` e funciona.
- De dentro de um Worker de blob na janela de wallpaper, no dev e no build, tudo foi recusado: `fetch` para a rede (cors e no-cors), `fetch` e XHR para `http://ipc.localhost` e `ipc://localhost` com e sem os cabeçalhos do `invoke`, `fetch` para a própria origem, `import()` de URL externa, `WebSocket` e `EventSource`. O Worker não tem `chrome.webview`, `ipc` nem `__TAURI_INTERNALS__`. Do lado do Rust, nenhum comando foi chamado pelo Worker.
- Controle sem nenhuma CSP (só no dev): o Worker alcança a rede e o endpoint de IPC, mas o Rust descarta o pedido sem a chave de invoke, que fica numa closure da página e não existe no Worker. É uma segunda barreira, não a principal.
- Capabilities: sem app manifest no `build.rs`, os comandos do app ficam abertos a toda janela. O M6-03 já declara o manifest; a janela de wallpaper fica fora das capabilities da `library`.

## Custo

Build de produção, 30 s, janela atrás dos ícones a 30 fps: 11% de um núcleo no total (0,9% da máquina de 12 núcleos): renderer do WebView2 7,1%, processo de GPU 3,9%, app perto de zero.

## Armadilhas para o M6-04

- Ordem que funcionou: janela sem moldura, fora da barra de tarefas, sem sombra, sem foco e invisível; posição e tamanho físicos do monitor; prender; mostrar.
- Depois de mostrar, a janela presa virou a janela em primeiro plano uma vez. Mostrar sem ativar (`SW_SHOWNOACTIVATE` ou `WS_EX_NOACTIVATE`).
- Depois do `SetParent`, as coordenadas são relativas à `WorkerW`, que cobre a tela virtual a partir de (0,0). Com um monitor à esquerda do principal, a origem fica negativa (M7).
- O WebView2 não reduz o ritmo quando está coberto: com um jogo em tela cheia por cima, o wallpaper seguiu a 30 fps. A pausa em tela cheia do M7 precisa ser explícita.

## Incidente

Na primeira rodada, o script minimizou as janelas e alternou o desktop por cerca de 30 s enquanto o operador jogava em tela cheia. Nenhuma janela mudou de estado; as capturas daquele momento foram apagadas. O script de prova passou a recusar `MinimizeAll` e `ToggleDesktop` quando `SHQueryUserNotificationState` indica tela cheia ou outra janela cobre o monitor principal. A regra entrou em `docs/ORCHESTRATION.md`, seção Verificação no Windows.
