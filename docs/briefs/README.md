# Briefs

Um brief é a ordem de serviço de uma thread de implementação: um arquivo por unidade de trabalho (normalmente um PR). Vale para os dois modos. No automático, o prompt de despacho do orquestrador só aponta para o arquivo (ver `docs/ORCHESTRATION.md`, Prompt de despacho).

## Regras

- **Quem escreve:** só o orquestrador/planejador, a partir de [`_template.md`](_template.md). Threads de implementação só leem.
- **Onde vive:** em `main`. As worktrees das threads partem de `main`, então o brief precisa estar commitado lá antes de a thread abrir.
- **Nome:** `<marco>-<NN>-<slug>.md`, por exemplo `M1-02-manifest-parser.md`. `NN` é a ordem de execução dentro do marco.
- **Branch:** `<marco em minúsculas>/<slug>`, por exemplo `m1/manifest-parser`.
- **Um brief, um PR.** Se o brief não cabe em ~400 linhas alteradas fora de testes, quebre em dois.
- **Brief é imutável depois de despachado**, exceto o campo Status. Mudou o escopo no meio do caminho: feche o brief e escreva um novo.

## Status

O orquestrador atualiza o campo Status no próprio brief, em commits `docs(plans): ...` direto na `main`.

| Status | Significa |
| --- | --- |
| `pendente` | Escrito, ainda não despachado |
| `em andamento` | Thread aberta, branch existe |
| `em review` | Thread entregou relatório, planejador está revisando |
| `ajustar` | Review reprovou, correção em andamento |
| `merged` | PR integrado em `main` |
| `descartado` | Cancelado, com motivo na linha de Status |

## Índice

O planejador mantém a lista abaixo em ordem de execução.

| Brief | Thread | Depende de | Roda junto com | Status |
| --- | --- | --- | --- | --- |
| [M0-01-repo-tooling](M0-01-repo-tooling.md) | repo | nada | nenhum | merged |
| [M0-02-git-hooks](M0-02-git-hooks.md) | repo | M0-01 | nenhum | merged |
| [M0-03-ts-packages](M0-03-ts-packages.md) | repo | M0-02 | nenhum | merged |
| [M0-04-ci-check](M0-04-ci-check.md) | repo | M0-03 | M0-05 | merged |
| [M0-05-web-skeleton](M0-05-web-skeleton.md) | repo | M0-03 | M0-04 | merged |
| [M0-06-desktop-skeleton](M0-06-desktop-skeleton.md) | repo | M0-04, M0-05, Rust instalado | nenhum | merged |
| [M0-07-ci-desktop](M0-07-ci-desktop.md) | repo | M0-06 | nenhum | merged |
| [M1-01-browser-tests](M1-01-browser-tests.md) | repo | nada | nenhum | merged |
| [M1-02-manifest](M1-02-manifest.md) | engine-core | M1-01 | nenhum | merged |
| [M1-03-package](M1-03-package.md) | engine-core | M1-02 | M1-04, M1-06 | merged |
| [M1-04-runtime-worker](M1-04-runtime-worker.md) | runtime | M1-02 | M1-03, M1-06 | merged |
| [M1-05-runtime-host](M1-05-runtime-host.md) | runtime | M1-04 | M1-03, M1-06 | merged |
| [M1-06-renderer](M1-06-renderer.md) | renderer | M1-02 | M1-03, M1-04, M1-05 | merged |
| [M1-07-demo](M1-07-demo.md) | web | M1-03, M1-05, M1-06 | nenhum | merged |
| [M2-02-engine-lifecycle](M2-02-engine-lifecycle.md) | engine-core | nada | M2-03 | merged |
| [M2-03-author-types](M2-03-author-types.md) | runtime | nada | M2-02 | merged |
| [M2-04-ui-contract](M2-04-ui-contract.md) | ui | M2-01 | nenhum | merged |
| [M2-05-preview](M2-05-preview.md) | ui | M2-02, M2-04 | M2-06 a M2-09 | merged |
| [M2-06-code-editor](M2-06-code-editor.md) | ui | M2-03, M2-04 | M2-05, M2-07 a M2-09 | merged |
| [M2-07-params-panel](M2-07-params-panel.md) | ui | M2-04 | M2-05, M2-06, M2-08, M2-09 | merged |
| [M2-08-library](M2-08-library.md) | ui | M2-02, M2-04 | M2-05 a M2-07, M2-09 | merged |
| [M2-09-indexeddb-store](M2-09-indexeddb-store.md) | web | M2-04 | M2-05 a M2-08 | merged |
| [M2-10-playground-layout](M2-10-playground-layout.md) | web | M2-05 a M2-09 | nenhum | merged |
| [M2-11-csp-pages](M2-11-csp-pages.md) | web | M2-10 | nenhum | merged |
| [M2-12-lighthouse](M2-12-lighthouse.md) | web | M2-11 | nenhum | merged |
| [M2-13-keyboard-a11y](M2-13-keyboard-a11y.md) | ui | M2-12 | nenhum | merged |
| [M3-01-graph-contract](M3-01-graph-contract.md) | engine-core | nada | nenhum | merged |
| [M3-02-graph-compiler](M3-02-graph-compiler.md) | engine-core | M3-01 | M3-03 | merged |
| [M3-03-node-editor](M3-03-node-editor.md) | ui | M3-01 | M3-02, M3-04 | merged |
| [M3-04-node-examples](M3-04-node-examples.md) | wallpapers | M3-02 | M3-03 | merged |
| [M3-05-playground-nodes](M3-05-playground-nodes.md) | web | M3-03, M3-04 | nenhum | merged |
| [M3-06-sprite-lookup-perf](M3-06-sprite-lookup-perf.md) | engine-core | M3-04 | M3-05 | merged |
| [M3-07-node-stage-height](M3-07-node-stage-height.md) | web | M3-05 | nenhum | merged |
| [M4-01-sprites](M4-01-sprites.md) | engine-core + runtime | nada | M4-02, M4-04 | merged |
| [M4-02-glow](M4-02-glow.md) | renderer | nada | M4-01, M4-04 | merged |
| [M4-04-scene-contract](M4-04-scene-contract.md) | engine-core | nada | M4-01, M4-02 | merged |
| [M4-03-image-to-sprite](M4-03-image-to-sprite.md) | engine-core | M4-01 | M4-05, M4-10 | merged |
| [M4-05-scene-compiler](M4-05-scene-compiler.md) | engine-core | M4-01, M4-04 | M4-03, M4-10 | merged |
| [M4-10-demo-scene](M4-10-demo-scene.md) | wallpapers | M4-01, M4-02 | M4-03, M4-05 | merged |
| [M4-06-groups](M4-06-groups.md) | engine-core | M4-05 | M4-07, M4-10 | merged |
| [M4-07-sprites-panel](M4-07-sprites-panel.md) | ui | M4-01, M4-03 | M4-05, M4-06, M4-10 | merged |
| [M4-08-scene-editor](M4-08-scene-editor.md) | ui | M4-04, M4-06, M4-07 | M4-09 | merged |
| [M4-09-aquarium-scene](M4-09-aquarium-scene.md) | wallpapers | M4-05, M4-06, M4-07 | M4-08 | merged |
| [M4-11-group-view](M4-11-group-view.md) | ui | M4-08, M4-09 | nada | merged |
| [M4-12-browser-flakes](M4-12-browser-flakes.md) | ui | nada | M4-11 | merged |
| [M5-01-real-thumbnails](M5-01-real-thumbnails.md) | ui | nada | M5-02, M5-03, M5-07 | merged |
| [M5-02-benchmark](M5-02-benchmark.md) | engine-core | nada | M5-01, M5-03, M5-07 | merged |
| [M5-03-home-perf](M5-03-home-perf.md) | web | nada | M5-01, M5-02, M5-07 | merged |
| [M5-07-capability-spike](M5-07-capability-spike.md) | wallpapers | nada | M5-01, M5-02, M5-03 | concluído (relatório em `docs/plans/M5-07-spike.md`) |
| [M5-04-braille](M5-04-braille.md) | wallpapers | M5-01 | M5-05, M5-06 | merged |
| [M5-05-depth](M5-05-depth.md) | wallpapers | M5-01 | M5-04, M5-06 | merged |
| [M5-06-clock](M5-06-clock.md) | wallpapers | M5-01 | M5-04, M5-05 | merged |
| [M5-08-lava-lamp](M5-08-lava-lamp.md) | wallpapers | M5-01, M5-07 | M5-09, M5-10, M5-11 | merged |
| [M5-09-m4-debts](M5-09-m4-debts.md) | ui | nada | M5-08, M5-10, M5-11 | merged |
| [M5-10-aquarium-budget](M5-10-aquarium-budget.md) | engine-core ou wallpapers | M5-01, M5-02 | M5-08, M5-09, M5-11 | merged |
| [M5-11-bloom](M5-11-bloom.md) | renderer | M5-02 | M5-08, M5-09, M5-10 | merged |
| [M6-01-underlay-spike](M6-01-underlay-spike.md) | tauri | nada | M6-02, M6-03, M6-06 | concluído |
| [M6-02-studio-package](M6-02-studio-package.md) | ui | nada | M6-01, M6-03, M6-06 | merged |
| [M6-03-library-module](M6-03-library-module.md) | tauri | nada | M6-01, M6-02, M6-06 | merged |
| [M6-04-underlay-module](M6-04-underlay-module.md) | tauri | M6-01, M6-03 | nenhum de `apps/desktop` | merged |
| [M6-05-wallpaper-window](M6-05-wallpaper-window.md) | tauri + desktop-front | M6-02, M6-03, M6-04 | nenhum de `apps/desktop` | merged |
| [M6-06-dpi-resize](M6-06-dpi-resize.md) | ui | nada | M6-01, M6-02, M6-03 | merged |
| [M6-07-management-window](M6-07-management-window.md) | desktop-front + ui | M6-05 | nenhum de `apps/desktop` | em andamento |
