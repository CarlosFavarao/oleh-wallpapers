# 0003. Executar código de wallpaper em Web Worker sem rede

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

Wallpapers importados são código arbitrário de terceiros. Eles rodam o tempo todo, inclusive no desktop, onde a webview tem acesso a IPC do Tauri.

## Decisão

O `main.js` roda num Web Worker módulo criado a partir de blob. A janela que hospeda o Worker tem CSP com `connect-src 'none'`, herdada pelo Worker. Os buffers da grade são trocados por transferência (ping-pong). Um watchdog encerra o Worker se um frame passar de 2 s.

## Alternativas consideradas

- **Rodar na thread principal:** acesso total a DOM e IPC, e um loop infinito trava a janela.
- **iframe sandbox:** isola, mas não protege contra travar a thread se for same-process, e complica a troca de buffers.
- **QuickJS/WASM:** isolamento mais forte, mas muito mais lento para o modo célula e bem mais complexo.
- **SharedArrayBuffer:** exige cross-origin isolation (COOP/COEP) no playground e no Tauri; a transferência resolve sem isso.

## Consequências

- Loop infinito em wallpaper não trava o app: o watchdog mata o Worker.
- Sem rede no Worker. Wallpapers não podem buscar dados externos na v1.
- O protocolo Host ⇄ Worker é uma fronteira e precisa de validação de mensagens.
