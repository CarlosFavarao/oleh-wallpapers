# M0-02 · Hooks de commit

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/git-hooks` |
| Base | `main` |
| Depende de | M0-01 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O Git recusa commit com mensagem fora do padrão ou com arquivo mal formatado. Fecha os itens de lefthook e commitlint do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`, seção Commits

## Escopo

**Pode editar:**

- `lefthook.yml`, `commitlint.config.ts` (novos)
- `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`

**Não pode editar:** `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

O planejador já testou estas configurações nesta máquina.

### Instalação

1. Acrescente a `pnpm-workspace.yaml`, antes de instalar:

```yaml
allowBuilds:
  lefthook: false
```

Sem essa entrada, o pnpm 12 termina com `ERR_PNPM_IGNORED_BUILDS` e código 1. O valor é `false` porque quem instala os hooks é o script `prepare`, não o postinstall do lefthook.

2. Rode `pnpm add -Dw lefthook @commitlint/cli @commitlint/config-conventional`. As versões testadas foram 2.3.2 e 21.3.0.
3. Acrescente `"prepare": "lefthook install"` aos scripts do `package.json` e rode `pnpm install`.

### `lefthook.yml`

```yaml
pre-commit:
  commands:
    biome:
      glob: "*.{js,ts,tsx,json,jsonc,css,html}"
      run: pnpm exec biome check --no-errors-on-unmatched --files-ignore-unknown=true {staged_files}
commit-msg:
  commands:
    commitlint:
      run: pnpm exec commitlint --edit {1}
```

O hook só verifica. Ele não corrige arquivo sozinho, para o commit nunca levar mudança que ninguém viu.

### `commitlint.config.ts`

Exporte por padrão um objeto que estende `@commitlint/config-conventional`, com estas regras no nível 2 (erro):

- `type-enum`: os nove tipos de `docs/CONVENTIONS.md`
- `scope-empty`: `never`
- `scope-enum`: os treze escopos da tabela de `docs/CONVENTIONS.md`
- `body-max-line-length`: 72

Não importe `@commitlint/types`. O pacote não é dependência direta do projeto.

### Um detalhe sobre worktrees

Todas as worktrees compartilham a pasta `.git/hooks` do repositório principal. Seu `pnpm install` instala os hooks para todas elas. Isso é esperado. Uma branch sem `lefthook.yml` só mostra um aviso e o commit passa.

## Fora do escopo

- Rodar testes ou `tsc` no hook. Isso fica no CI.
- Rodar commitlint no CI.

## Commits esperados

1. `build(repo): check staged files with biome on commit`
2. `build(repo): enforce commit message convention`

## Verificação

- `pnpm install --frozen-lockfile` e `pnpm check` terminam com código 0
- Todos os commits existentes passam: `pnpm exec commitlint --from c2e8596 --to HEAD`
- Cada comando abaixo é recusado com código 1. Cole a saída de um deles no relatório.
  - `git commit --allow-empty -m "mensagem fora do padrao"`
  - `git commit --allow-empty -m "feat: no scope"`
  - `git commit --allow-empty -m "feat(foo): unknown scope"`
- Um arquivo `bad.ts` com `const a = {  b:1 }` em stage é recusado pelo hook `pre-commit`. Apague o arquivo depois.
- Seus próprios commits passaram pelos hooks, sem `--no-verify`
- `git log main..HEAD` não tem commit de teste sobrando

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
