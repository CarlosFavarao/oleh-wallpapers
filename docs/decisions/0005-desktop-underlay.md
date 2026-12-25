# 0005. Prender a janela atrás dos ícones com plugin, com plano B próprio

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

O Windows não tem API oficial para wallpaper animado. Lively e Wallpaper Engine usam a janela `WorkerW` criada pelo Explorer depois da mensagem `0x052C` para `Progman`. O Windows 11 24H2 mudou essa hierarquia de janelas e chegou a ter bloqueio de atualização em máquinas com apps de wallpaper.

## Decisão

Começar com `tauri-plugin-desktop-underlay`. O marco M5 abre com um spike que roda no Windows do operador. Se o plugin falhar, implementar o módulo `underlay` com o crate `windows`, cobrindo a hierarquia antiga e a do 24H2.

## Alternativas consideradas

- **Implementação própria desde o início:** mais controle, mais código e risco logo no primeiro passo do desktop.
- **Janela "always on bottom" sem underlay:** fica atrás das janelas, mas na frente dos ícones.

## Consequências

- O spike decide o caminho com evidência, no hardware real.
- Reiniciar o Explorer derruba o underlay; o app precisa detectar e reanexar.
- A janela atrás dos ícones não recebe mouse: interação (API 1.2) vem de polling do cursor no Rust.
