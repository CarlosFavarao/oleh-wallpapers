# M0-03 · Pacotes TypeScript e Vitest

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m0/ts-packages` |
| Base | `main` |
| Depende de | M0-02 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão (não use `/frontend-design`) |
| Status | em andamento |

## Objetivo

`pnpm test` roda um teste em `packages/engine` e um em `packages/ui`. Fecha os três primeiros itens de "Esqueletos" do M0 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seções packages/engine, packages/ui e Testes
- `docs/wallpaper-api.md`, seção Visão geral

## Escopo

**Pode editar:**

- `packages/engine/`, `packages/ui/`, `packages/wallpapers/` (novos)
- `vitest.config.ts` (novo, na raiz)
- `package.json`, `pnpm-lock.yaml`

**Não pode editar:** `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

**Sobre `docs/design.md`:** o arquivo ainda não existe e isso não bloqueia este brief. Aqui não há decisão visual. O único componente é um título sem estilo.

## O que construir

### Comum aos três pacotes

- Nome `@oleh-wallpapers/<pasta>`, `"version": "0.0.0"`, `"private": true`, `"type": "module"`.
- Em `engine` e `ui`: `"exports": "./src/index.ts"` e o script `"typecheck": "tsc"`. Os pacotes exportam o TypeScript direto e não têm script de build.
- O `tsconfig.json` de cada um estende `../../tsconfig.base.json`, usa `"lib": ["ES2023", "DOM", "DOM.Iterable"]` e inclui `src` e `vitest.config.ts`. O `ui` acrescenta `"jsx": "react-jsx"`.

### Vitest

- Instale `vitest` na raiz (`pnpm add -Dw vitest`) e em cada pacote que tem teste. A versão testada foi 5.1.2.
- `vitest.config.ts` da raiz usa `test.projects: ["packages/*/vitest.config.ts"]`.
- Cada pacote tem seu `vitest.config.ts` com `test.name` e `test.environment`: `node` em `engine`, `jsdom` em `ui`.
- Script na raiz: `"test": "vitest run"`.

### `packages/engine`

- `src/index.ts` exporta `API_VERSION = 1`, o valor de `apiVersion` na spec.
- `src/index.test.ts` afirma que o valor é 1.

### `packages/ui`

- `src/app-title.tsx` exporta `AppTitle`, que devolve `<h1>Oleh Wallpapers</h1>`.
- `src/index.ts` reexporta `AppTitle`.
- `src/app-title.test.tsx` usa Testing Library e afirma que existe um heading com o nome "Oleh Wallpapers".
- `src/test-setup.ts` chama `afterEach(cleanup)`, e o `vitest.config.ts` aponta para ele em `test.setupFiles`. Sem `globals: true`, a Testing Library não limpa o DOM sozinha, e o segundo teste do arquivo enxerga o componente do primeiro. O planejador reproduziu essa falha.
- `react` é `peerDependencies` e também `devDependencies`.
- Outras `devDependencies`: `react-dom`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/dom`, `jsdom`, `vite`, `vitest`, `typescript`.

### `packages/wallpapers`

- `package.json` só com os campos comuns, sem `exports`, sem script e sem dependência.
- `README.md` em português, curto, com a estrutura de uma pasta por wallpaper:

```text
src/<id>/
  manifest.json
  main.js
  preview.webp
  README.md
```

Diga que `<id>` é o `id` do manifest e aponte para `docs/wallpaper-api.md`.

## Fora do escopo

- `Result`, `GridBuffers`, zod e qualquer parte do engine (M1)
- Componentes reais de interface (M2)
- Wallpapers de exemplo (M1 e M3)
- Pastas vazias com `.gitkeep`

## Commits esperados

1. `build(engine): add package with vitest`
2. `build(ui): add react package with testing library`
3. `build(wallpapers): add package with folder layout`

## Verificação

- `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm test` terminam com código 0
- A saída de `pnpm check` mostra `typecheck` em `packages/engine` e em `packages/ui`
- A saída de `pnpm test` mostra 2 arquivos e 2 testes passando
- O teste da UI prova algo: troque o texto de `AppTitle`, rode `pnpm test`, confirme que ele falha procurando o heading "Oleh Wallpapers" e desfaça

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
