# 0001. Usar Tauri 2 + TypeScript num monorepo pnpm

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

O projeto precisa de um playground web (portfólio) e de um app desktop Windows que desenhe atrás dos ícones. O operador domina React e TypeScript e quer aprender Rust aos poucos. O trabalho é feito em grande parte pelo Claude Code.

## Decisão

Monorepo pnpm com `packages/engine` (TS puro), `packages/ui` (React), `apps/web` (Vite) e `apps/desktop` (Tauri 2). O mesmo engine e a mesma UI rodam no navegador e no app. O Rust fica restrito à integração com o Windows.

## Alternativas consideradas

- **Rust puro (winit + wgpu):** menor consumo de memória, mas editor e UI do zero (egui) e nenhum reaproveitamento no playground web.
- **Electron:** mesmo modelo de webview, binário e memória bem maiores, sem ganho para este caso.
- **Wallpaper só para Lively/Wallpaper Engine:** zero código de sistema, mas o app não seria do projeto e import/export ficaria preso ao formato deles.
- **Python (como o ASCII Lab):** ótimo para gerar vídeo, ruim para app desktop leve e interativo.

## Consequências

- Uma engine, duas superfícies. Bug corrigido no engine some nas duas.
- Depende do WebView2 do sistema (presente no Windows 11).
- O truque de janela atrás dos ícones não é API oficial e pode quebrar em atualização do Windows (ver 0005).
