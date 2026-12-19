# M0-07 · CI do desktop

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/ci-desktop` |
| Base | `main` |
| Depende de | M0-06 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um PR que mexe no app desktop compila o app em `windows-latest`. Fecha o item do job `desktop` do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/plans/M0.md`, seções Decisões técnicas e Riscos
- `.github/workflows/ci.yml`, que é o modelo

## Escopo

**Pode editar:**

- `.github/workflows/desktop.yml` (novo)
- `.github/workflows/ci.yml`, só para acrescentar o build do web

**Não pode editar:** `package.json`, `apps/`, `packages/`, `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### `.github/workflows/desktop.yml`

- `name: desktop`
- Gatilhos: `pull_request`, `push` em `main` e `workflow_dispatch`. Nos dois primeiros, filtre por `paths`: `apps/desktop/**`, `packages/**`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json` e `.github/workflows/desktop.yml`.
- `permissions` e `concurrency` iguais aos de `ci.yml`
- Um job `desktop` em `windows-latest`, com `timeout-minutes: 45` e estes passos:

```yaml
- uses: actions/checkout@v7
- uses: pnpm/action-setup@v6
- uses: actions/setup-node@v7
  with:
    node-version: 26
    cache: pnpm
- run: rustup toolchain install stable --profile minimal --component clippy,rustfmt
- uses: Swatinem/rust-cache@v2
  with:
    workspaces: apps/desktop/src-tauri
- run: pnpm install --frozen-lockfile
- run: pnpm check:rust
- run: pnpm build:desktop
```

O filtro de `paths` existe porque compilar Rust no runner Windows leva minutos, e um PR só de docs não precisa esperar por isso.

### `.github/workflows/ci.yml`

Acrescente `- run: pnpm build:web` depois de `pnpm test`.

## Fora do escopo

- Instalador, artefatos e release (M5)
- Deploy do web (M2)
- Cache além do que está acima

## Commits esperados

1. `ci(repo): build web app on pull requests`
2. `ci(repo): check and build desktop app on windows`

## Verificação

- `pnpm check:rust`, `pnpm build:web` e `pnpm build:desktop` terminam com código 0 na worktree
- `git diff main --stat` lista só os dois workflows
- Você não faz push, então não consegue provar os workflows no GitHub. Diga isso no relatório e ponha em PRECISA DE OLHO HUMANO:
  1. Abrir o PR e esperar `check` e `desktop` ficarem verdes. A primeira compilação do Rust é a mais demorada, porque o cache ainda está vazio.
  2. Anotar a duração do job `desktop` e informar ao planejador.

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
