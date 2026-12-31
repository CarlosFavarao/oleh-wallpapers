# 0005. Prender a janela atrás dos ícones com plugin, com plano B próprio

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

O Windows não tem API oficial para wallpaper animado. Lively e Wallpaper Engine usam a janela `WorkerW` criada pelo Explorer depois da mensagem `0x052C` para `Progman`. O Windows 11 24H2 mudou essa hierarquia de janelas e chegou a ter bloqueio de atualização em máquinas com apps de wallpaper.

## Decisão

Começar com `tauri-plugin-desktop-underlay`. O marco M6 abre com um spike que roda no Windows do operador. Se o plugin falhar, implementar o módulo `underlay` com o crate `windows`, cobrindo a hierarquia antiga e a do 24H2.

## Alternativas consideradas

- **Implementação própria desde o início:** mais controle, mais código e risco logo no primeiro passo do desktop.
- **Janela "always on bottom" sem underlay:** fica atrás das janelas, mas na frente dos ícones.

## Consequências

- O spike decide o caminho com evidência, no hardware real.
- Reiniciar o Explorer derruba o underlay; o app precisa detectar e reanexar.
- A janela atrás dos ícones não recebe mouse: interação (API 1.2) vem de polling do cursor no Rust.

## Resultado do spike (2026-12-31)

O plugin passou em todos os critérios no Windows do operador (build 26300, hierarquia do 24H2), mas a decisão final é a **implementação própria** com o crate `windows`. O plugin rebaixa o `tauri` de 2.13 para 2.11 e exige fixar cinco crates à mão para o lock compilar, não reanexa quando o Explorer reinicia, e o que ele faz são cerca de 50 linhas de Win32 que o app precisa dominar de qualquer jeito para reanexar. Detalhes e números em `docs/plans/M6-01-spike.md`.
