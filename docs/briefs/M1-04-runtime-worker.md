# M1-04 · Runtime, lado do Worker

| Campo | Valor |
| --- | --- |
| Thread | runtime |
| Branch | `m1/runtime-worker` |
| Base | `main` |
| Depende de | M1-02 |
| Pode rodar junto com | M1-03, M1-06 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Existe uma função pura que recebe um módulo de wallpaper e desenha frames nos buffers da grade, seguindo a spec. Fecha os itens do ROADMAP sobre protocolo, exports, ciclo de vida, `ctx`, modo célula e `grid`.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seções main.js e Erros e limites, inteiras
- `docs/ARCHITECTURE.md`, seção runtime/
- `docs/decisions/0007-runtime-worker-bootstrap.md`
- `docs/plans/M1.md`, seção Pontos que a spec não cobre

## Escopo

**Pode editar:** `packages/engine/src/runtime/` (novo)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta. Não edite `src/index.ts`.

## O que construir

Este brief não cria Worker nem Host. Tudo aqui roda em Node, e o M1-05 liga as pontas.

### Protocolo (`protocol.ts`)

Duas uniões discriminadas por `type`, com schema zod (de `../zod`) e tipos por `z.infer`. O formato é este:

```ts
type GridShape = GridSize & { aspect: number };
type RuntimeError = { message: string; line: number | null };

type HostMessage =
  | { type: "load"; code: string; shape: GridShape; colors: { fg: number; bg: number }; params: ParamValues }
  | { type: "frame"; id: number; elapsed: number; aspect: number; params: ParamValues; restart: boolean; buffers: GridBuffers };

type FrameOutcome =
  | { kind: "drawn" }
  | { kind: "frame-failed"; error: RuntimeError }
  | { kind: "setup-failed"; error: RuntimeError };

type WorkerMessage =
  | { type: "ready" }
  | { type: "loaded" }
  | { type: "load-failed"; error: RuntimeError }
  | { type: "frame"; id: number; buffers: GridBuffers; outcome: FrameOutcome; warnings: string[] };
```

- O schema de `GridBuffers` exige `Uint32Array` e tamanho igual a `cols * rows` nos três.
- Não existe mensagem de resize: um frame com buffers de outro tamanho já é a mudança.

### Módulo (`wallpaper-module.ts`)

- `parseWallpaperModule(exports: unknown): Result<WallpaperModule, string>`. `WallpaperModule` é uma união entre modo célula e modo grade. Exportar `main` e `frame`, nenhum dos dois, ou algo que não é função é erro, com mensagem que diz o que falta.

### Instância (`wallpaper-instance.ts` e os módulos que você achar melhor separar)

- Criar a instância roda o `setup` e devolve `Result`. Depois, `drawFrame` recebe o pedido de frame e devolve `{ outcome, warnings }`. Exceção do usuário nunca escapa daqui.
- **Ciclo:** se `restart` é verdadeiro, roda `setup`. Senão, se o tamanho dos buffers mudou, roda `resize(ctx, state)` ou, sem ele, `setup`. Falha nessa etapa é `setup-failed`.
- **Tempo:** `elapsed` vem em segundos. `dt` é `elapsed` limitado a `0.1`, e `time` soma o `elapsed` inteiro. No primeiro frame depois de um `setup`, `time`, `dt` e `frame` são 0. `resize` não zera o tempo. `frame` conta também os frames com erro.
- **ctx:** objeto novo por frame, congelado, com `params` também congelado e `input` igual a `{}`.
- **random:** mulberry32 com semente fixa, reiniciada a cada `setup`.
- **rgb e hsl:** arredondam e limitam. `NaN` vira 0.
- **Modo célula:** o mesmo objeto `cell` em todas as chamadas. `u` e `v` são 0 quando há uma só coluna ou linha. Retorno fora das formas da spec é erro de frame, e a mensagem diz o que é aceito.
- **Modo grade:** `set`, `get`, `text`, `fill`, `keep`, `chars`, `fg` e `bg`, como na spec. Coordenada `NaN` está fora da grade. `text` anda por code point. `get` devolve `?` quando o usuário escreveu um code point inválido em `chars`.
- **keep:** o buffer do frame volta para o Host, então `keep()` precisa copiar a grade no fim do frame. Sem `keep()`, nada é copiado. Um frame que falhou não muda a cópia guardada, e mudança de tamanho a descarta.
- **char:** vale o primeiro code point, e string vazia é espaço. Trocar caractere largo por `?` é do renderer.
- **Cor:** número é mascarado para 24 bits. String passa por `parseHexColor`. String inválida usa a cor padrão e gera um aviso, uma vez por valor e no máximo 20 por instância.
- **Erro:** `describeError(thrown, moduleUrl)` devolve `RuntimeError`. A linha vem da primeira posição da pilha que aponta para `moduleUrl`, no formato `<url>:<linha>:<coluna>`. Sem isso, `null`. O valor lançado pode não ser um `Error` e pode lançar ao ser convertido em string. A mensagem é cortada em 1000 caracteres.

O modo célula roda dezenas de milhares de vezes por frame. No laço por célula, não crie objeto, closure nem array do lado do runtime.

## Fora do escopo

- `new Worker`, `postMessage`, limpeza do escopo global, agendamento e watchdog (M1-05)
- Contar 30 erros seguidos (M1-05, no Host)

## Commits esperados

1. `feat(runtime): define host and worker protocol`
2. `feat(runtime): validate wallpaper exports`
3. `feat(runtime): build wallpaper context`
4. `feat(runtime): draw wallpapers in cell mode`
5. `feat(runtime): draw wallpapers in grid mode`
6. `feat(runtime): report user code errors with line`

Se a ordem natural do código pedir outra divisão, ajuste e explique. Cada commit compila e passa nos testes.

## Verificação

- `pnpm check` e `pnpm test` terminam com código 0
- Testes em Node para cada item acima e para cada linha das tabelas Exports, ctx, cell, CellValue e grid da spec. Os testes usam a instância e olham os buffers, não funções internas
- Os dois `main.js` de exemplo da spec desenham 60 frames sem erro e com mais de um caractere diferente na grade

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
