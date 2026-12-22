# M2-03 · Tipos da API para quem escreve wallpaper

| Campo | Valor |
| --- | --- |
| Thread | runtime |
| Branch | `m2/author-types` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M2-02 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Gerar um arquivo `.d.ts` com os tipos da API de wallpaper, tirado dos tipos que o runtime já usa. O `CodeEditor` do M2-06 carrega esse arquivo para autocompletar `ctx.`, `cell.` e `grid.`. Fecha o item "Geração do `.d.ts` da API a partir de `packages/engine`" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seção main.js inteira (Exports, Ciclo de vida, ctx, cell, CellValue, grid)
- `packages/engine/src/runtime/wallpaper-types.ts` e `packages/engine/src/runtime/wallpaper-module.ts`
- `packages/wallpapers/src/` (os dois exemplos da spec)

## Escopo

**Pode editar:**

- `packages/engine/src/runtime/wallpaper-types.ts` e quem importa dele dentro de `runtime/`, se um tipo precisar mudar de forma
- `packages/engine/scripts/` (novo)
- `packages/engine/wallpaper-api.d.ts` (novo, gerado)
- `packages/engine/package.json` (script e `exports` do arquivo gerado)
- `packages/engine/src/author-types.test.ts` (novo) ou outro teste dentro de `packages/engine/src/`
- `packages/engine/tsconfig.json` e `vitest.config.ts` do engine, se o teste precisar
- lockfile, se precisar de dependência de desenvolvimento

**Não pode editar:** `docs/`, `packages/wallpapers/`, `packages/engine/src/index.ts` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### O arquivo gerado

`packages/engine/wallpaper-api.d.ts` declara tipos **globais**, sem `import` nem `export`, para o editor enxergar sem nenhuma linha de import no `main.js`:

| Tipo global | Vem de |
| --- | --- |
| `WallpaperContext` | `WallpaperContext` |
| `Cell` | `CellInfo` |
| `Grid` | `GridApi` |
| `GridCell` | `GridCell` |
| `ColorInput` | `ColorInput` |
| `CellValue` | novo em `wallpaper-types.ts`: `string \| { char: string; fg?: ColorInput; bg?: ColorInput } \| null \| undefined`, como na spec |
| `Params` | `Readonly<Record<string, number \| string \| boolean>>`, o tipo de `ctx.params` visto pelo autor |

- `wallpaper-types.ts` continua sendo a única fonte. O runtime segue importando dele. Os tipos que o runtime usa e os que o autor vê não podem divergir.
- O tipo de `ctx.params` visto pelo autor não depende de zod nem de `Manifest`. O arquivo gerado não pode citar nada de fora dele.
- Um script `pnpm --filter @oleh-wallpapers/engine build:author-types` regenera o arquivo. O jeito de gerar é escolha sua: emitir declarações com `tsc` e transformar, ou montar o texto a partir da API do compilador. Diga no relatório qual escolheu e por quê.
- O arquivo é versionado. `package.json` do engine o expõe em `exports` como `./wallpaper-api.d.ts`, para o M2-06 importar com `?raw`.

### Testes

1. **Sem divergência:** gerar de novo produz exatamente o arquivo versionado. Se alguém mudar `wallpaper-types.ts` e esquecer de regenerar, o CI falha com uma mensagem que diz qual comando rodar.
2. **Serve para o autor:** os dois exemplos de `packages/wallpapers/src/`, copiados para uma pasta temporária com anotações JSDoc (`@param {Cell} cell`, `@param {WallpaperContext} ctx`, `@param {Grid} grid`, `@returns {CellValue}`), passam no `tsc --noEmit --allowJs --checkJs` junto com o arquivo gerado.
3. **Pega erro:** a mesma checagem falha com `ctx.tiem` e com `grid.sett(...)`.

Os testes rodam no Node, sem navegador. Use o `tsc` do workspace. O teste não pode depender de rede.

## Fora do escopo

- Integrar com o Monaco (M2-06).
- Texto de ajuda nos tipos (TSDoc). O projeto não usa comentários. A ajuda do editor fica para depois, se fizer falta.
- Tipar `ctx.params` a partir do manifest de cada wallpaper.

## Commits esperados

Um por mudança lógica, teste junto do comportamento, todo commit compila e passa.

1. `feat(runtime): generate the wallpaper author types`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Mudar um campo em `wallpaper-types.ts` sem regenerar faz o teste de divergência falhar. Confira e conte no relatório.
- Mostre no relatório o arquivo gerado inteiro.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/author-types
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: nada
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
