# M0-05 · Esqueleto do web

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/web-skeleton` |
| Base | `main` |
| Depende de | M0-03 |
| Pode rodar junto com | M0-04 |
| Modelo sugerido | Sonnet |
| Skills | padrão (não use `/frontend-design`) |
| Status | em andamento |

## Objetivo

`pnpm dev:web` abre `http://localhost:5173` com o título "Oleh Wallpapers" vindo de `packages/ui`. Fecha o item `apps/web` de "Esqueletos" do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seção apps/web
- `docs/decisions/0006-vite-instead-of-nextjs.md`

## Escopo

**Pode editar:**

- `apps/web/` (novo)
- `package.json`, só os scripts
- `pnpm-lock.yaml`

**Não pode editar:** `.github/`, `README.md`, `packages/`, `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. O M0-04 roda ao mesmo tempo e é dono de `.github/` e `README.md`. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

**Sobre `docs/design.md`:** o arquivo ainda não existe e isso não bloqueia este brief. Aqui não há decisão visual. A página mostra um título sem estilo.

## O que construir

Escreva os arquivos à mão. Não use `create-vite`, que traz CSS, logos e contador para apagar.

- `package.json`: nome `@oleh-wallpapers/web`, campos comuns iguais aos de `packages/ui`, sem `exports`. Scripts `"dev": "vite"`, `"build": "vite build"`, `"typecheck": "tsc"`.
- Dependências: `@oleh-wallpapers/ui` como `workspace:*`, `react` e `react-dom`. Dev: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`. Use as mesmas versões de `packages/ui`.
- `tsconfig.json`: estende `../../tsconfig.base.json`, com `"jsx": "react-jsx"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"types": ["vite/client"]` e `include` de `src` e `vite.config.ts`.
- `vite.config.ts`: plugin React, `server.port` 5173 e `server.strictPort: true`. Com `strictPort`, o servidor falha se a porta estiver ocupada, em vez de trocar de porta sem avisar.
- `index.html`: `lang="pt-BR"`, charset, viewport, título "Oleh Wallpapers", `<div id="root">` e o script `/src/main.tsx`.
- `src/app.tsx`: exporta `App`, que devolve `<AppTitle />`.
- `src/main.tsx`: monta `App` em `StrictMode`. Se `#root` não existir, lança `Error("Missing #root element")`. Nada de `!` nem `as`.

Scripts novos na raiz:

```json
"dev:web": "pnpm --filter @oleh-wallpapers/web dev",
"build:web": "pnpm --filter @oleh-wallpapers/web build",
"build": "pnpm build:web"
```

## Fora do escopo

- CSS, rotas, estado e layout (M2)
- Teste em `apps/web`. O `AppTitle` já é testado em `packages/ui`.
- Configuração de deploy e `base` do Vite (M2)

## Commits esperados

1. `build(web): add vite app that renders the ui package`

## Verificação

- `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm test` e `pnpm build` terminam com código 0
- `pnpm dev:web` sobe em `http://localhost:5173`, e `http://localhost:5173/src/app.tsx` mostra o import de `packages/ui/src/index.ts`
- Encerre o servidor no fim e confirme que a porta 5173 ficou livre
- Se você não tiver navegador, diga no relatório que não viu a página. Ponha em PRECISA DE OLHO HUMANO:
  1. Rodar `pnpm dev:web` na worktree e abrir `http://localhost:5173`.
  2. Ver o título "Oleh Wallpapers" em uma página branca.
  3. Abrir o console do navegador (F12) e não ver erro.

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
