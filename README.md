# Oleh Wallpapers

[![ci](https://github.com/CarlosFavarao/oleh-wallpapers/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/CarlosFavarao/oleh-wallpapers/actions/workflows/ci.yml)

> Nome provisório. Para trocar, faça um find/replace de `oleh-wallpapers` / `Oleh Wallpapers` no repositório.

Wallpapers animados em ASCII para Windows, escritos em código. Cada wallpaper é um módulo JavaScript pequeno que diz qual caractere e qual cor cada célula da tela deve ter a cada instante. O Oleh Wallpapers roda esse módulo isolado, desenha a grade com WebGL e coloca o resultado atrás dos ícones do desktop.

Inspiração: os reels procedurais do [ASCII Lab](https://github.com/sapozhkov/ascii-lab-public) e o [play.core](https://play.ertdfgcvb.xyz/).

## O que o projeto entrega

- **Playground web:** editor de código com preview ao vivo, painel de parâmetros gerado automaticamente e import/export de wallpapers. Publicado online como demo de portfólio.
- **App desktop (Tauri):** biblioteca de wallpapers, aplicação atrás dos ícones, um wallpaper por monitor, pausa automática em tela cheia, tray e início com o Windows.
- **Formato aberto:** um wallpaper é um `.oleh` (zip com `manifest.json` + `main.js`). Qualquer pessoa cria, exporta e compartilha.

## Exemplo

```js
const RAMP = " .:-=+*#%@";

export function main(cell, ctx) {
  const t = ctx.time * ctx.params.speed;
  const v = Math.sin(cell.x * 0.1 + t) + Math.sin(cell.y * 0.2 - t * 0.7);
  const n = (v + 2) / 4;
  return { char: RAMP[Math.round(n * (RAMP.length - 1))], fg: ctx.hsl(n * 360, 0.7, 0.55) };
}
```

A API completa está em [`docs/wallpaper-api.md`](docs/wallpaper-api.md).

## Estrutura

```
apps/web          playground (Vite + React)
apps/desktop      app Tauri 2 (React + Rust)
packages/engine   formato, runtime em Worker e renderer WebGL2
packages/ui       componentes React compartilhados (editor, parâmetros, biblioteca)
packages/wallpapers  wallpapers que acompanham o app
docs/             arquitetura, spec, roadmap, decisões, convenções
```

## Setup no Windows

1. [Node.js](https://nodejs.org) 22 ou superior e pnpm: `npm install -g pnpm`. O Node 25+ não traz mais o `corepack`.
2. [Rust](https://rustup.rs) com o toolchain MSVC padrão.
3. Visual Studio Build Tools com a carga "Desenvolvimento para desktop com C++".
4. WebView2 já vem no Windows 11.
5. `pnpm install`, depois `pnpm dev:web` (playground) ou `pnpm dev:desktop` (app).

Os comandos exatos ficam no `package.json` da raiz a partir do marco M0.

## Documentação

| Arquivo | Para quê |
| --- | --- |
| [`CLAUDE.md`](CLAUDE.md) | Regras para agentes de IA que trabalham no repositório |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Marcos, checklist de progresso e estado atual |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Como as peças se encaixam |
| [`docs/wallpaper-api.md`](docs/wallpaper-api.md) | Contrato do formato de wallpaper (API v1) |
| [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md) | Código, commits, branches e PRs |
| [`docs/ORCHESTRATION.md`](docs/ORCHESTRATION.md) | Como o orquestrador divide o trabalho entre threads |
| [`docs/decisions/`](docs/decisions/) | Registro de decisões de arquitetura (ADRs) |
| `docs/plans/` | Plano de cada marco, escrito pelo orquestrador ao começar o marco |
| [`docs/T3-GUIDE.md`](docs/T3-GUIDE.md) | Passo a passo do operador para orquestrar no T3 Code (modo manual) |
| [`docs/briefs/`](docs/briefs/) | Ordens de serviço das threads de implementação, um arquivo por PR |
| [`docs/prompts/t3-code.md`](docs/prompts/t3-code.md) | Prompts prontos do modo manual (planejador e workers) |
| [`docs/prompts/orchestrator.md`](docs/prompts/orchestrator.md) | Prompts do modo automático, o padrão: o orquestrador no Claude Code despacha as threads sozinho |

## Licença

MIT. Cenas portadas do ASCII Lab mantêm o crédito e a licença MIT do original.
