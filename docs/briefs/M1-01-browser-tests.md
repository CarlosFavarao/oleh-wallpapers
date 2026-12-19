# M1-01 · Testes do engine em navegador real

| Campo | Valor |
| --- | --- |
| Thread | repo |
| Branch | `m1/browser-tests` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`pnpm test` roda testes do engine em Node e em um navegador real, no Windows e no CI. Prepara os testes de runtime e renderer do M1.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/decisions/0008-engine-tests-in-real-browser.md`

## Escopo

**Pode editar:**

- `packages/engine/package.json`, `packages/engine/tsconfig.json`, `packages/engine/vitest.config.ts`
- `packages/engine/vitest.browser.config.ts` (novo), `packages/engine/src/webgl-support.browser.test.ts` (novo)
- `vitest.config.ts` da raiz, `pnpm-lock.yaml`
- `pnpm-workspace.yaml`, só se o pnpm exigir decidir um script de instalação em `allowBuilds` (decida `false`)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### Dependências de `packages/engine`

- `dependencies`: `zod` e `fflate`. Ninguém as usa ainda. Elas entram aqui para os próximos briefs, que rodam em paralelo, não brigarem pelo lockfile.
- `devDependencies`: `vite`, `@vitest/browser-playwright` e `playwright`.
- Versões testadas pelo orquestrador: zod 4.6.7, fflate 0.8.4, vite 8.4.4, @vitest/browser-playwright 5.1.2, playwright 1.66.1.

### TypeScript

- `tsconfig.json` do engine ganha `"types": ["vite/client"]` e inclui `vitest.browser.config.ts`.

### Vitest

- Raiz: `projects: ["packages/*/vitest*.config.ts"]`.
- `vitest.config.ts` do engine continua em Node e exclui `**/*.browser.test.ts`.
- `vitest.browser.config.ts` é o projeto `engine-browser`. Esta forma foi testada:

```ts
test: {
  name: "engine-browser",
  include: ["src/**/*.browser.test.ts"],
  browser: {
    enabled: true,
    headless: true,
    screenshotFailures: false,
    provider: playwright({
      launchOptions: { channel: process.platform === "win32" ? "msedge" : "chrome" },
    }),
    instances: [{ browser: "chromium" }],
  },
}
```

- Acrescente `optimizeDeps: { include: ["zod"] }` nesse projeto. Sem isso o Vite recarrega a página no meio do teste na primeira execução.
- Se `process` não tiver tipo, resolva com uma devDependency `@types/node` e `"types"`. Não use `as`.

### Teste

- `src/webgl-support.browser.test.ts` cria um canvas, pede `webgl2`, limpa com uma cor e confere o pixel com `readPixels`. Ele prova que o navegador do CI tem WebGL2.

## Fora do escopo

- Baixar navegador do Playwright
- Mudar `.github/workflows/`. Se o Chrome do CI precisar de algo, o orquestrador trata
- Qualquer código do engine

## Commits esperados

1. `build(engine): run tests in a real browser`
2. `build(engine): add zod and fflate`

## Verificação

- `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm test` terminam com código 0
- A saída de `pnpm test` mostra os projetos `engine`, `engine-browser` e `ui`
- Trocar a cor esperada no teste de WebGL2 faz ele falhar mostrando a cor lida. Desfaça depois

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
