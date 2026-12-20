# M1-05 · Runtime, lado do Host

| Campo | Valor |
| --- | --- |
| Thread | runtime |
| Branch | `m1/runtime-host` |
| Base | `main` |
| Depende de | M1-04 |
| Pode rodar junto com | M1-03, M1-06 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`WallpaperHost` roda um wallpaper em um Worker isolado, no ritmo do manifest, e sobrevive a código travado ou malicioso. Fecha os itens do ROADMAP sobre Host e erros.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seção Erros e limites
- `docs/ARCHITECTURE.md`, seções runtime/ e Segurança da janela de wallpaper
- `docs/decisions/0003-user-code-in-worker.md`, `0007-runtime-worker-bootstrap.md` e `0008-engine-tests-in-real-browser.md`

## Escopo

**Pode editar:** `packages/engine/src/runtime/`

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta. Não edite `src/index.ts`.

## O que construir

### Bootstrap

- `import workerUrl from "./worker?worker&url"`. O Worker é criado assim, nesta forma exata, que foi testada com a CSP do desktop em dev e em build:

```ts
const url = JSON.stringify(new URL(workerUrl, location.href).href);
new Worker(URL.createObjectURL(new Blob([`import(${url}).catch((error) => setTimeout(() => { throw error; }));`], { type: "text/javascript" })), { type: "module" });
```

- `import` estático no blob ou `?worker&inline` quebram com a CSP. Não troque. A URL do blob é revogada quando não é mais necessária.

### `worker.ts`

- Guarda `postMessage`, limpa o escopo, manda `ready` e atende `load` e `frame`. A lógica de desenho é a instância do M1-04. Aqui fica só a ligação.
- O wallpaper pode destacar os buffers, por exemplo com `grid.chars.buffer.transfer()`. Depois de cada frame, o Worker confere se os três ainda têm `cols * rows` posições. Se não têm, ele responde `frame-failed` com buffers novos do mesmo tamanho, criados com `createGridBuffers`.
- O wallpaper roda no mesmo escopo do Worker e pode trocar métodos globais, como `String.prototype.slice`. O Worker não tenta impedir. Quem se defende é o Host, com o schema.
- O código do usuário vira um blob e entra por `import()`. Use `/* @vite-ignore */`, que é uma diretiva do Vite e não conta como comentário.
- A limpeza do escopo fica em um módulo próprio. Ela remove do `globalThis` e de toda a cadeia de protótipos: `fetch`, `XMLHttpRequest`, `WebSocket`, `WebSocketStream`, `WebTransport`, `EventSource`, `importScripts`, `indexedDB`, `caches`, `BroadcastChannel`, `Worker`, `SharedWorker`, `RTCPeerConnection`, `Notification`, `webkitRequestFileSystem`, `webkitRequestFileSystemSync`, `webkitResolveLocalFileSystemURL`, `webkitResolveLocalFileSystemSyncURL`, `FontFace`, `fonts`, `postMessage`, `close` e `navigator`. Se algum nome continuar visível, o Worker manda `load-failed` em vez de `ready`.

### `WallpaperHost`

```ts
type StopReason =
  | { kind: "load-failed"; error: RuntimeError }
  | { kind: "too-many-errors"; error: RuntimeError }
  | { kind: "stuck"; during: "load" | "frame" }
  | { kind: "protocol-violation" };

type WallpaperHostOptions = {
  manifest: Manifest;
  code: string;
  shape: GridShape;
  overrides: Record<string, unknown>;
  onFrame(buffers: GridBuffers): void;
  onError(error: RuntimeError): void;
  onWarning(message: string): void;
  onStopped(reason: StopReason): void;
};

class WallpaperHost {
  constructor(options: WallpaperHostOptions);
  pause(): void;
  resume(): void;
  resize(shape: GridShape): void;
  setParams(overrides: Record<string, unknown>): void;
  dispose(): void;
}
```

- Construir já carrega e, quando carrega, já anima. Não existe `start` nem `load`.
- O estado interno é uma união discriminada, não vários booleanos. Depois de parado ou descartado, nenhum evento sai e nenhum método faz efeito. `onStopped` sai no máximo uma vez, e `dispose` não o dispara.
- **Buffers:** dois conjuntos. O da frente é o último desenhado e continua válido até o próximo `onFrame`. O outro viaja para o Worker por transferência. Frame com erro não troca a frente. `resize` cria buffers novos e deixa o da frente intacto.
- **Frames:** nunca há dois pedidos em voo. Pausado, nenhum `requestAnimationFrame` fica agendado.
- **Parâmetros:** `setParams` usa `resolveParams`. Se mudou um parâmetro com `restart: true`, o próximo frame vai com `restart`.
- **Erros:** cada `frame-failed` chama `onError`. O trigésimo seguido para com `too-many-errors`. Um frame bom zera a conta. `setup-failed` para com `load-failed`.
- **Mensagem do Worker é hostil.** Schema inválido, `id` diferente do pedido em voo, buffers de tamanho diferente do enviado ou mensagem fora de hora: encerra com `protocol-violation`.
- Erro não capturado e promessa rejeitada ficam no Worker, que cancela o evento e manda no máximo 20 avisos (`uncaught`) na vida dele. No Host, cada um vira `onWarning`. O evento `error` do Worker só chega ao Host se algo fugiu disso: antes de `ready` é `load-failed`, depois é `protocol-violation`. Sem esse limite, um loop de `reportError` derruba a página e atrasa o watchdog para sempre.
- O Worker ignora mensagem com `isTrusted` falso, porque o wallpaper pode despachar eventos no próprio escopo.
- O `console` do wallpaper é um substituto que escreve texto e para depois de 200 mensagens. Um `console.log` esquecido em `main` gastava 8 GB em 96 s.
- O Host aceita 40 avisos por wallpaper. O seguinte é `protocol-violation`.
- O schema recusa campos extras nas mensagens do Worker, limita o tamanho e a quantidade de textos, e exige três buffers distintos com o tamanho exato.
- `onFrame` sai antes de `onWarning`.

### Relógio de frames (módulo puro, testado em Node)

- Recebe o `fps` e, a cada `requestAnimationFrame`, diz se é hora de um frame e quantos segundos se passaram desde o último, sem contar o tempo pausado.
- A média precisa bater com o `fps` em monitores de 60, 75 e 144 Hz. Guarde o próximo instante devido em vez de comparar com o último frame, e aceite um adiantamento pequeno, porque com 60 fps em 60 Hz o intervalo oscila em torno do limite. Depois de um atraso grande, não tente recuperar os frames perdidos.

### Watchdog (módulo puro, testado em Node com timers falsos)

- Prazo de 2 s por frame e 10 s para a carga, contando desde a criação do Worker.
- Se o timer disparar com mais de 500 ms de atraso, a própria página é que ficou parada, por exemplo porque o PC dormiu. Nesse caso, arme o prazo de novo, uma vez por pedido, em vez de acusar o wallpaper.

## Fora do escopo

- Desenhar na tela (M1-06) e página de demo (M1-07)
- CSP de página

## Commits esperados

1. `feat(runtime): pace frames to the manifest fps`
2. `feat(runtime): detect stuck requests`
3. `feat(runtime): isolate user code in the worker scope`
4. `feat(runtime): run wallpapers from the host`

## Verificação

- `pnpm check` e `pnpm test` terminam com código 0
- Node: relógio em 60, 75 e 144 Hz simulados, pausa e atraso. Watchdog no prazo, cancelado e com o timer atrasado
- Navegador (`*.browser.test.ts`), com Worker real:
  - Os frames chegam, e `time` cresce
  - `while (true) {}` em `frame` para com `stuck` depois de 2 s, e um `setInterval` da página continua disparando durante o loop
  - O mesmo em `setup` para com `stuck` na carga
  - O wallpaper lê `typeof` de cada API da lista como `undefined`. O teste afirma isso para todos os nomes
  - Exceção em `frame` chega com a linha certa, e o trigésimo erro seguido para o wallpaper
  - Erro de sintaxe e exceção em `setup` param com `load-failed`
  - `pause` e `resume`: nenhum frame durante a pausa, e `time` não salta
  - `resize` chama `resize` do wallpaper, e o frame seguinte vem no tamanho novo
  - Parâmetro com e sem `restart`
  - Nada chega depois de `dispose`
- Rode `pnpm test` cinco vezes seguidas e reporte se algum teste oscilou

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
