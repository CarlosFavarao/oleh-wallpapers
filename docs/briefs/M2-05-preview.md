# M2-05 · `Preview`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/preview` |
| Base | `main` |
| Depende de | M2-02, M2-04 (merged) |
| Pode rodar junto com | M2-06, M2-07, M2-08, M2-09 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Um componente `Preview` que roda um wallpaper emoldurado, no desenho da Galeria, e mostra o erro com a mensagem e a linha sem derrubar nada. Fecha o item "`Preview` com overlay de erro" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, em especial os princípios, a moldura (`--shadow-stage`, `--color-stage`) e a caixa de erro
- `docs/ARCHITECTURE.md`, seções `runtime/`, `renderer/` e `packages/ui`
- `docs/decisions/0008-engine-tests-in-real-browser.md`
- `apps/web/src/wallpaper-stage.tsx` e `output-state.ts`, a demo do M1. É o ponto de partida: o mesmo ciclo de vida, agora como componente da UI
- `packages/engine/src/index.ts` (`WallpaperHost`, `GlyphRenderer`, `StopReason`, `RuntimeError`)
- `packages/ui/src/primitives/` e `packages/ui/src/theme/`

## Escopo

**Pode editar:**

- `packages/ui/src/preview/` (novo)
- `packages/ui/specimen/preview.html` e `packages/ui/specimen/preview.tsx` (novos)
- `packages/ui/vitest.config.ts`, para um projeto de testes no navegador como o do engine
- `packages/ui/package.json`, só se o projeto de navegador precisar de dependência de desenvolvimento, e o lockfile

**Não pode editar:**

- `packages/ui/src/index.ts`, os `exports` do `package.json` e `packages/ui/specimen/index.html`/`specimen.tsx`;
- `apps/`, `packages/engine/`;
- `docs/` e qualquer coisa fora da lista acima.

Se precisar, pare com `BLOCKED`.

## O que construir

```ts
type PreviewStatus = {
  readonly state: "loading" | "running" | "paused" | "stopped";
  readonly cols: number;
  readonly rows: number;
  readonly fps: number;
};

type PreviewProps = {
  manifest: Manifest;
  code: string;
  params: Record<string, unknown>;
  playback: "playing" | "paused";
  onStatus?: (status: PreviewStatus) => void;
  onGoToLine?: (line: number) => void;
};
```

- **A moldura.** Fundo `--color-stage`, `--shadow-stage` e `--radius-stage`, com `data-part="preview-frame"`. O canvas ocupa a moldura inteira. Ele tem `role="img"` e `aria-label` com o nome do wallpaper.
- **O ciclo de vida.**
  - Trocar `manifest` ou `code` descarta o host e o renderer e cria outros. O canvas fica limpo, mesmo pausado: o renderer novo já limpa (M2-02).
  - Trocar `params` chama só `host.setParams`. O engine decide se reinicia, pelo `restart` do manifest.
  - `playback` pausa e retoma.
- **O overlay de erro.** É um `Callout` sobre a moldura, ancorado embaixo, que nunca cobre a obra inteira.
  - Um `RuntimeError` mostra a mensagem e, se tiver linha, a ação "Go to line N", que chama `onGoToLine`.
  - Um `StopReason` mostra um texto que diz o que aconteceu e o que fazer. `stuck` diz que o wallpaper demorou demais e foi parado, e sugere procurar um laço infinito. `load-failed` e `too-many-errors` mostram o erro.
  - Um quadro bom depois de um erro de quadro tira o overlay. Trocar o código também tira.
  - Falha do WebGL ao criar o renderer vira um overlay com a mensagem, e não uma exceção.
- **O status.** `onStatus` é chamado no máximo 2 vezes por segundo, com o fps medido nos quadros entregues e o tamanho da grade.
- **Textos da interface** em inglês, com só a primeira letra maiúscula (ver `docs/design.md`, Texto).

## Testes

O ciclo com Worker e WebGL só existe num navegador. Siga o ADR 0008:

- crie um projeto `ui-browser` no `vitest.config.ts` do ui, para `*.browser.test.tsx`, com Playwright, Edge (`channel: "msedge"`) no Windows e Chrome no CI;
- o projeto `ui` em jsdom continua como está.

Testes no navegador:

1. Um wallpaper simples desenha. Leia um pixel do canvas.
2. Uma exceção em `main` na linha 3 mostra o overlay com a mensagem e "Go to line 3", e o clique chama `onGoToLine(3)`.
3. Um `while (true) {}` termina com o overlay de travado.
4. Trocar o código depois do erro tira o overlay e volta a desenhar.
5. Trocar `params` não recria o host. O canvas continua desenhando sem passar por um quadro preto.

## Página de amostras

`specimen/preview.html` mostra o `Preview` com plasma, com rain e com um código que lança erro, com botões para trocar entre eles e para pausar. Importe os exemplos de `@oleh-wallpapers/wallpapers` com `?raw`. O Vite serve a página em `/preview.html` sem configuração nova.

## Fora do escopo

- A etiqueta de museu e o título, que vêm no layout (M2-10).
- A tela cheia (M2-10).
- Debounce da digitação: quem chama decide quando mandar código novo.

## Commits esperados

1. `test(ui): run component tests in a real browser` (o projeto `ui-browser`, com um teste mínimo)
2. `feat(ui): add the preview with an error overlay`

## Verificação

- `pnpm check:js` e `pnpm test` passam, com os testes de navegador incluídos.
- Abra `/preview.html` e tire prints de 1440×900 com Playwright: o plasma rodando e o overlay de erro. Diga os caminhos no relatório.
- O console da página fica sem erros, a não ser os do wallpaper com erro proposital.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/preview
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
