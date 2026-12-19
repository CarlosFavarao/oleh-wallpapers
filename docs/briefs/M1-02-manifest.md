# M1-02 · Contrato do engine e manifest

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m1/manifest` |
| Base | `main` |
| Depende de | M1-01 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O engine valida um `manifest.json` por todas as regras da spec e resolve os parâmetros. Os tipos compartilhados do M1 passam a existir. Fecha a seção `manifest/` do M1 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seções manifest.json, ctx e Exemplos
- `docs/ARCHITECTURE.md`, seção packages/engine até package/
- `docs/plans/M1.md`, seção Pontos que a spec não cobre

## Escopo

**Pode editar:**

- `packages/engine/src/result.ts`, `grid-buffers.ts`, `color.ts`, `zod.ts` e os testes deles (novos)
- `packages/engine/src/manifest/` (novo)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta. Não edite `src/index.ts`: a API pública é do M1-07.

## O que construir

### Tipos compartilhados

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export function ok<T>(value: T): Result<T, never>;
export function err<E>(error: E): Result<never, E>;

export type GridSize = { cols: number; rows: number };
export type GridBuffers = GridSize & {
  chars: Uint32Array<ArrayBuffer>;
  fg: Uint32Array<ArrayBuffer>;
  bg: Uint32Array<ArrayBuffer>;
};
export function createGridBuffers(size: GridSize): GridBuffers;

export function parseHexColor(text: string): number | null;
```

- `parseHexColor` aceita `#rgb` e `#rrggbb`, em maiúsculas ou minúsculas, e devolve `0xRRGGBB`. Ela vai rodar por célula em frames: não guarde cache que cresce sem limite.
- `zod.ts` chama `z.config({ jitless: true })` e reexporta `z`. Todo o engine importa o zod daqui. Sem `jitless`, o zod testa `new Function` e a CSP da janela acusa violação (ADR 0007).

### manifest/

```ts
export type Manifest = z.infer<typeof manifestSchema>;
export type ParamSpec = Manifest["params"][string];
export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;
export type ManifestError = { path: string; message: string };

export function parseManifest(json: unknown): Result<Manifest, ManifestError[]>;
export function resolveParams(manifest: Manifest, overrides: Record<string, unknown>): ParamValues;
```

- O schema segue a tabela Campos e a tabela Tipos de parâmetro, regra por regra. Os valores padrão entram no parse: `manifest.render.fps` sempre existe, e `render.cols` fica opcional.
- Tipos de parâmetro são uma união discriminada por `type`. `default` precisa ser do tipo certo e estar dentro de `min` e `max` ou em `options`.
- Campo desconhecido é ignorado, não é erro.
- Cores ficam como string no `Manifest`.
- `path` é o caminho com pontos, como `render.fps` ou `params.speed.default`. Campo da raiz é só o nome. A mensagem diz a regra violada, em inglês. Todos os erros aparecem de uma vez.
- Cuidado com chave de parâmetro inválida: o zod devolve `invalid_key` com a regra dentro de `issues`.
- `resolveParams` devolve um valor para cada parâmetro do manifest. Override ausente, inválido ou desconhecido é ignorado e vale o `default`. Override de cor vem como string, e o resultado é `0xRRGGBB`. Um parâmetro pode se chamar `constructor`: leia overrides com `Object.hasOwn`.
- Não escreva a regra de validação duas vezes. O valor de um override passa pelas mesmas regras do `default`.

## Fora do escopo

- Leitura de zip, runtime e renderer
- Mensagens traduzidas

## Commits esperados

1. `feat(engine): add result and grid buffer types`
2. `feat(engine): parse hex colors`
3. `feat(engine): parse and validate manifest`
4. `feat(engine): resolve wallpaper params`

## Verificação

- `pnpm check` e `pnpm test` terminam com código 0
- Testes em Node: para cada linha da tabela Campos e da tabela Tipos de parâmetro, um caso válido e um inválido. O inválido afirma o `path`
- Os dois manifests de exemplo da spec são aceitos, e os padrões aparecem no resultado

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
