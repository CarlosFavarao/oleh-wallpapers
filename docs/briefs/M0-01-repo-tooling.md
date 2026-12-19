# M0-01 · Tooling da raiz

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/repo-tooling` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`pnpm install` e `pnpm check` funcionam em um clone limpo. Fecha os seis primeiros itens de "Repositório e tooling" do M0 no ROADMAP, exceto os scripts que dependem de apps e testes.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seção Ferramentas
- `docs/plans/M0.md`, seção Decisões técnicas

## Escopo

**Pode editar (todos são arquivos novos na raiz):**

- `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`
- `tsconfig.base.json`, `biome.json`
- `.gitattributes`, `.editorconfig`, `.gitignore`
- `LICENSE`

**Não pode editar:** `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

O planejador já testou estas configurações nesta máquina. Use como estão.

### `package.json`

```json
{
  "name": "oleh-wallpapers",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "license": "MIT",
  "packageManager": "pnpm@12.29.0",
  "engines": {
    "node": "^22.22.2 || ^24.15.0 || >=26.0.0"
  },
  "scripts": {
    "check": "pnpm check:js",
    "check:js": "biome check . && pnpm -r --if-present typecheck",
    "format": "biome check --write ."
  }
}
```

`check` só repassa para `check:js` por enquanto. O M0-06 acrescenta a parte de Rust em `check`, e o CI em Ubuntu continua chamando `check:js`.

Instale com `pnpm add -Dw typescript @biomejs/biome`. As versões testadas foram TypeScript 7.0.2 e Biome 2.6.11.

### `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

As pastas `apps/` e `packages/` ainda não existem. Não as crie. `pnpm -r` imprime "No projects matched the filters" e termina com código 0.

### `tsconfig.base.json`

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": []
  }
}
```

### `biome.json`

```json
{
  "$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
  "root": true,
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true, "defaultBranch": "main" },
  "files": {
    "includes": ["**", "!.agents", "!.claude", "!skills-lock.json", "!**/*.md"]
  },
  "formatter": { "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "linter": {
    "rules": {
      "preset": "recommended",
      "style": {
        "noDefaultExport": "error",
        "noEnum": "error",
        "noNonNullAssertion": "error",
        "useFilenamingConvention": {
          "level": "error",
          "options": { "filenameCases": ["kebab-case"] }
        }
      },
      "suspicious": { "noExplicitAny": "error" }
    }
  },
  "overrides": [
    {
      "includes": ["**/*.config.ts"],
      "linter": { "rules": { "style": { "noDefaultExport": "off" } } }
    }
  ]
}
```

Mantenha `!**/*.md`. O Biome 2.6 formata Markdown e reescreveria os docs do projeto.

### Os outros arquivos

- `.gitattributes`: uma linha, `* text=auto eol=lf`. O Git vai avisar "CRLF will be replaced by LF" para vários arquivos. É esperado: o repositório já guarda tudo em LF, e só a cópia local muda.
- `.editorconfig`: `root = true`. Para todos os arquivos: UTF-8, LF, newline final, sem espaço no fim da linha, 2 espaços. Para `*.rs`: 4 espaços. Para `*.md`: `trim_trailing_whitespace = false`.
- `.gitignore`: `node_modules/`, `dist/`, `coverage/`, `target/`, `gen/schemas/`, `*.log`, `.env`, `.env.*`, `.worktrees/`. Não ignore `Cargo.lock`, `.claude/` nem `.agents/`.
- `LICENSE`: texto padrão da licença MIT com `Copyright (c) 2026 Carlos Favarão`. Grave o arquivo em UTF-8 sem BOM.

## Fora do escopo

- lefthook e commitlint (M0-02)
- Vitest e o script `test` (M0-03)
- Scripts `dev:web`, `dev:desktop` e `build` (M0-05 e M0-06)
- Criar pacotes ou apps

## Commits esperados

Um por mudança lógica. A partir do commit 2, todo commit passa em `pnpm check`. Comece o assunto com verbo em minúscula: o commitlint do M0-02 recusa assunto que começa com maiúscula.

1. `chore(repo): normalize line endings and ignore build output`
2. `build(repo): set up pnpm workspace with typescript and biome`
3. `chore(repo): add mit license`

## Verificação

- `pnpm install --frozen-lockfile` termina com código 0
- `pnpm check` termina com código 0
- `git diff main --stat` não lista nenhum `.md` nem arquivo de `.claude/` ou `.agents/`
- As regras pegam erro de verdade. Crie `packages/tmp/src/BadName.ts` com o conteúdo abaixo, rode `pnpm check` e confirme os cinco erros: `noEnum`, `noDefaultExport`, `noExplicitAny`, `noNonNullAssertion` e `useFilenamingConvention`. Apague a pasta `packages` depois.

```ts
enum Q {
  A,
}
export default function f(a: any) {
  return a!.b as Q;
}
```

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
