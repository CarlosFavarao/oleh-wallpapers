# M6-04 · Módulo `underlay` próprio e a janela de wallpaper vazia

| Campo | Valor |
| --- | --- |
| Thread | tauri (e a página mínima em `apps/desktop`) |
| Branch | `m6/underlay-module` |
| Base | `main` |
| Depende de | M6-01 (spike), M6-03 (app manifest no `build.rs`) |
| Pode rodar junto com | nenhum brief de `apps/desktop` |
| Modelo sugerido | Opus |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O app abre uma janela de wallpaper presa atrás dos ícones do desktop, no monitor principal, e a mantém presa mesmo quando o Explorer reinicia. Neste PR a janela ainda mostra só uma página preta com a CSP estrita; o wallpaper de verdade entra no M6-05.

O spike (M6-01) decidiu por implementação própria com o crate `windows`, sem `tauri-plugin-desktop-underlay`. Leia o relatório antes de começar: ele traz a hierarquia medida nesta máquina e as armadilhas.

## Leia antes

- `CLAUDE.md`
- `docs/plans/M6-01-spike.md` inteiro
- `docs/decisions/0005-desktop-underlay.md`
- `docs/ARCHITECTURE.md`, seção `apps/desktop`
- `docs/ORCHESTRATION.md`, seção Verificação no Windows: a regra de não mexer na área de trabalho com app em tela cheia
- A branch local `m6/underlay-spike` (não está no GitHub): `git show m6/underlay-spike:apps/desktop/spike/win32.ps1`, `hierarchy.ps1`, `underlay-probe.ps1` e `prove.ps1`. Reaproveite os scripts de prova; não copie o código do plugin.

## Escopo

**Pode editar:** `apps/desktop/src-tauri/` (código, `Cargo.toml`, `Cargo.lock`, `capabilities/`, `tauri.conf.json`), `apps/desktop/wallpaper.html`, `apps/desktop/vite.config.ts` (segunda entrada do build), `apps/desktop/scripts/` (scripts de prova).

**Não pode editar:** `apps/desktop/src/` além do necessário para a segunda entrada, `packages/`, `apps/web/`, `docs/`.

## O que construir

1. **Módulo `underlay`** em `src-tauri/src/underlay/`, com o crate `windows`:
   - mandar `0x052C` para `Progman` com `SendMessageTimeoutW`;
   - achar a `WorkerW` nos dois layouts: filha de `Progman` (24H2 em diante, o que esta máquina tem) e janela de nível superior irmã da que contém `SHELLDLL_DefView` (layout antigo);
   - `SetParent` da janela do app para a `WorkerW`, com posição e tamanho do monitor principal convertidos para as coordenadas da `WorkerW`;
   - mostrar sem ativar (`SW_SHOWNOACTIVATE`; o spike viu a janela roubar o foco uma vez).
   Separe a decisão do que fazer (qual janela é a `WorkerW`, que retângulo usar) do efeito Win32: a decisão é uma função pura sobre um retrato da árvore de janelas, testável com `cargo test` sem Windows de verdade.
2. **Reanexar.** Uma janela de nível superior do app (uma janela de mensagens oculta, ou a própria janela `main` por subclass) escuta a mensagem registrada `TaskbarCreated`. Ao receber, refaz `0x052C`, acha a `WorkerW` e prende de novo. Se a janela de wallpaper tiver sido destruída junto com a `WorkerW`, ela é recriada. O caminho de recriar existe e é testado pela parte pura, mesmo sem saber ainda qual dos dois casos o Windows produz: o roteiro do operador decide.
3. **Janela de wallpaper.** Rótulo `wallpaper-primary`, criada na inicialização a partir de `wallpaper.html`: sem moldura, fora da barra de tarefas, sem sombra, sem foco, invisível até ser presa. A página é preta, sem script do app além do necessário para existir, com a CSP da ARCHITECTURE num `<meta>` (o spike mostrou que a CSP do `tauri.conf.json` não vale no dev desktop):
   `default-src 'self'; script-src 'self' blob:; worker-src blob:; connect-src 'none'; img-src 'self' data: blob:`.
4. **Capabilities.** Um arquivo de capability para `wallpaper-*` com o mínimo para a página existir (nenhum comando do app, nenhum plugin). Confirme com `tauri::test` (como o review do M6-03 fez) que a janela `wallpaper-primary` não chama `library_*`.
5. **Prova** com um script em `apps/desktop/scripts/`, adaptado do spike: hierarquia, `WindowFromPoint` sobre um ícone, janela em primeiro plano depois de mostrar (não pode ser a de wallpaper), e captura com o desktop à mostra. O script respeita a regra do ORCHESTRATION: se `SHQueryUserNotificationState` indicar tela cheia, ou outra janela cobrir o monitor principal, ele não minimiza nada e diz por quê. Restaura as janelas ao fim. **Não mate o Explorer.** Capturas e saídas ficam fora do repositório (pasta temporária do sistema): o repositório é público e as capturas mostram o desktop do operador.

## Fora do escopo

- Wallpaper rodando, `settings`, comandos do wallpaper ativo: M6-05.
- Vários monitores, pausa em tela cheia, tray: M7.

## Commits esperados

1. `feat(tauri): attach a window behind the desktop icons`: o módulo e os testes da parte pura.
2. `feat(tauri): open the wallpaper window at startup and reattach it`: a janela, a página, a capability, o reanexar e o script de prova.

## Verificação

- `cargo test`, `pnpm check:rust`, `pnpm check:js`, `pnpm build:desktop`.
- Testes da parte pura: layout 24H2, layout antigo, sem `WorkerW`, `TaskbarCreated` com a janela viva e com a janela destruída.
- Teste de ACL: `wallpaper-primary` negado em `library_*`.
- Script de prova rodado no build de produção, com a saída no relatório. Se a regra de tela cheia impedir, espere e tente de novo mais tarde; se continuar impedido, entregue o resto e diga.
- Roteiro para o operador: abrir o app, conferir a tela preta atrás dos ícones, clicar e arrastar um ícone, Win+D, e reiniciar o Explorer (`taskkill /f /im explorer.exe`, depois `explorer.exe`) conferindo que a janela volta presa.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m6/underlay-module
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, testes novos, saída do script de prova, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
