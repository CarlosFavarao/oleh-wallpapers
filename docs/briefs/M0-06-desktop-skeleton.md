# M0-06 · Esqueleto do desktop

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/desktop-skeleton` |
| Base | `main` |
| Depende de | M0-04, M0-05 e Rust instalado na máquina |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão (não use `/frontend-design`) |
| Status | em andamento |

## Antes de abrir (operador)

Instale o Rust e as Build Tools no PowerShell. A segunda instalação baixa vários GB.

```powershell
winget install --id Rustlang.Rustup
winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Feche e abra o PowerShell e o T3 Code. Depois `cargo --version` precisa imprimir uma versão, e `rustup show` precisa mostrar `stable-x86_64-pc-windows-msvc`.

## Objetivo

`pnpm dev:desktop` abre uma janela do Windows com o título "Oleh Wallpapers" vindo de `packages/ui`. Fecha o item `apps/desktop` de "Esqueletos" do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`, seções TypeScript e Rust
- `docs/ARCHITECTURE.md`, seção apps/desktop
- `docs/decisions/0001-tauri-typescript-monorepo.md`
- `apps/web/`, que é o modelo para o frontend

## Escopo

**Pode editar:**

- `apps/desktop/` (novo)
- `package.json`, só os scripts
- `.gitignore`
- `pnpm-lock.yaml`

**Não pode editar:** `.github/`, `packages/`, `apps/web/`, `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

**Sobre `docs/design.md`:** o arquivo ainda não existe e isso não bloqueia este brief. Aqui não há decisão visual. A janela mostra um título sem estilo.

## O que construir

O planejador testou o frontend e a configuração. **O lado Rust nunca foi compilado**, porque a máquina não tinha `cargo`. Se algo em Rust falhar, corrija com a menor mudança e registre em DECISÕES.

Primeiro rode `cargo --version`. Se o comando não existir, pare com `BLOCKED`.

### Gerar o projeto

Na pasta `apps`:

```powershell
pnpm dlx create-tauri-app@4.7.5 desktop --yes --manager pnpm --template react-ts --identifier io.github.carlosfavarao.oleh-wallpapers
```

### Frontend

Apague `public/`, `README.md`, `.vscode/`, `.gitignore`, `tsconfig.node.json`, `src/App.css`, `src/App.tsx`, `src/vite-env.d.ts` e `src/assets/`.

Deixe `index.html`, `tsconfig.json`, `src/main.tsx`, `src/app.tsx` e `package.json` iguais aos de `apps/web`, com estas diferenças no `package.json`:

- nome `@oleh-wallpapers/desktop`
- script `"tauri": "tauri"`
- `@tauri-apps/cli` em `devDependencies`
- sem `@tauri-apps/api` e sem `@tauri-apps/plugin-opener`, porque nada os usa ainda

`vite.config.ts`: plugin React, `clearScreen: false`, `server.port` 1420, `server.strictPort: true` e `server.watch.ignored: ["**/src-tauri/**"]`. Sem o bloco de `TAURI_DEV_HOST`, que serve só para celular.

### Rust, em `src-tauri/`

- Apague `.gitignore`. A raiz já ignora `target/` e `gen/schemas/`. Confirme que `Cargo.lock` é commitado.
- `Cargo.toml`: pacote `oleh-wallpapers`, versão `0.0.0`, `license = "MIT"`, `publish = false`, sem `authors` e sem comentários. Lib chamada `oleh_wallpapers_lib`, sem `crate-type` (os tipos do template servem para celular). Dependências: só `tauri`. Build: só `tauri-build`. Mantenha o `[profile.release]` do template.
- `src/lib.rs`: só `run()`, com o builder e `generate_context!()`. Apague o comando `greet`, o plugin `opener` e o `cfg_attr` de `mobile_entry_point`.
- `src/main.rs`: mantenha a linha `windows_subsystem = "windows"`, que evita um console extra em release. Apague o comentário dela.
- `capabilities/default.json`: permissões só `["core:default"]`.
- `icons/`: mantenha só `32x32.png`, `128x128.png`, `128x128@2x.png` e `icon.ico`.
- `tauri.conf.json`: `productName` e título da janela "Oleh Wallpapers", versão `0.0.0`, janela de 1200 por 800, `bundle.targets: "nsis"` e `bundle.icon` só com os quatro ícones acima.

### Scripts na raiz

```json
"dev:desktop": "pnpm --filter @oleh-wallpapers/desktop tauri dev",
"build:desktop": "pnpm --filter @oleh-wallpapers/desktop tauri build --no-bundle",
"build": "pnpm build:web && pnpm build:desktop",
"check:rust": "cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml --check && cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings",
"check": "pnpm check:js && pnpm check:rust"
```

Não mude `check:js`. O CI em Ubuntu depende dele.

## Fora do escopo

- Janela de wallpaper, rotas, underlay, tray, comandos e plugins (M4 e M5)
- CSP. O `csp: null` do template fica até o M4, quando a janela de wallpaper nasce.
- Ícone próprio do app
- Instalador (M5)
- CI (M0-07)

## Commits esperados

1. `build(desktop): add vite frontend`
2. `build(tauri): add window that loads the frontend`
3. `build(repo): include rust in check and build scripts`

## Verificação

- `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm test` terminam com código 0
- `pnpm check:rust` passa sem a pasta `apps/desktop/dist`. O CI vai rodar assim.
- `pnpm build` termina com código 0 e gera `apps/desktop/src-tauri/target/release/oleh-wallpapers.exe`
- `pnpm dev:desktop` compila e o processo da janela sobe sem erro no log. Encerre o processo e confirme que a porta 1420 ficou livre.
- `git status` fica limpo depois do build
- Ponha em PRECISA DE OLHO HUMANO:
  1. Rodar `pnpm dev:desktop` na worktree.
  2. Ver uma janela chamada "Oleh Wallpapers" com o mesmo texto em uma página branca.
  3. Fechar a janela e ver o comando terminar no terminal.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
