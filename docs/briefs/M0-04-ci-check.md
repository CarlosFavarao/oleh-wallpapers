# M0-04 · CI de lint, tipos e testes

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/ci-check` |
| Base | `main` |
| Depende de | M0-03 |
| Pode rodar junto com | M0-05 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Cada PR e cada push em `main` roda lint, tipos e testes no GitHub Actions. Fecha os itens do job `check` e do badge do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`, seção Branches e PRs
- `docs/plans/M0.md`, seção Decisões técnicas

## Escopo

**Pode editar:**

- `.github/workflows/ci.yml` (novo)
- `README.md`, só para acrescentar o badge abaixo do título

**Não pode editar:** `package.json`, `pnpm-lock.yaml`, `apps/`, `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. O M0-05 roda ao mesmo tempo e é dono de `package.json` e do lockfile. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### `.github/workflows/ci.yml`

- `name: ci`
- Gatilhos: `pull_request` e `push` em `main`
- `permissions: contents: read`
- `concurrency` por workflow e ref, com `cancel-in-progress: true`
- Um job `check` em `ubuntu-latest`, com `timeout-minutes: 10` e estes passos:

```yaml
- uses: actions/checkout@v7
- uses: pnpm/action-setup@v6
- uses: actions/setup-node@v7
  with:
    node-version: 26
    cache: pnpm
- run: pnpm install --frozen-lockfile
- run: pnpm check:js
- run: pnpm test
```

`pnpm/action-setup` lê a versão do pnpm no campo `packageManager` do `package.json`. Não repita a versão no workflow.

Use `check:js`, não `check`. No M0-06 o `check` passa a exigir Rust, que este job não instala.

### Badge

Uma linha abaixo do título do `README.md`, com o badge do workflow `ci.yml` na branch `main`, linkando para a página do workflow em `CarlosFavarao/oleh-wallpapers`.

## Fora do escopo

- Job do desktop e build do web (M0-07)
- Deploy no GitHub Pages (M2)
- Commitlint no CI

## Commits esperados

1. `ci(repo): run lint, types and tests on pull requests`
2. `docs(repo): add ci badge to readme`

## Verificação

- Os comandos do job passam em um clone limpo. Clone a worktree para uma pasta temporária e rode `pnpm install --frozen-lockfile`, `pnpm check:js` e `pnpm test`. Apague o clone depois.
- `git diff main --stat` lista só `ci.yml` e `README.md`
- Você não faz push, então não consegue provar o workflow no GitHub. Diga isso no relatório e ponha em PRECISA DE OLHO HUMANO:
  1. Abrir o PR e esperar o job `check` ficar verde.
  2. Abrir o log do passo `pnpm test` e conferir que ele mostra 2 testes passando.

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
