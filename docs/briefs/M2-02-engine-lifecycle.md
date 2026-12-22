# M2-02 · Engine pronto para o playground

| Campo | Valor |
| --- | --- |
| Thread | engine-core (com a pasta `renderer/`) |
| Branch | `m2/engine-lifecycle` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M2-03 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O playground precisa montar e desmontar previews e cards o tempo todo, e precisa exportar `.oleh`. Hoje três coisas atrapalham:

- `writePackage` não confere os limites.
- O contexto WebGL só é liberado quando o GC passa.
- Um renderer criado com o contexto perdido nunca volta.

Este brief fecha os três itens do ROADMAP (M2, packages/ui) sobre `writePackage` e `GlyphRenderer`.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seções Erros e limites e Pacote .oleh
- `docs/ARCHITECTURE.md`, seções package/ e renderer/
- `docs/decisions/0004-webgl2-glyph-atlas-renderer.md` e `docs/decisions/0008-engine-tests-in-real-browser.md`
- `packages/engine/src/package/` e `packages/engine/src/renderer/` inteiros

## Escopo

**Pode editar:**

- `packages/engine/src/package/`
- `packages/engine/src/renderer/`
- `packages/engine/src/index.ts` e `packages/engine/src/index.test.ts`, só se um tipo exportado mudar de nome
- `apps/web/src/` (só para acompanhar a assinatura nova, se a demo usar o que mudou)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### 1. `writePackage` com limites

```ts
export type WallpaperPackage = {
  manifest: Manifest;
  code: string;
  preview?: Uint8Array<ArrayBuffer>;
  readme?: string;
};

export function writePackage(pkg: WallpaperPackage): Result<Uint8Array<ArrayBuffer>, PackageError[]>;
```

- Valem os limites que `readPackage` aplica, tirados das mesmas constantes de `unpack.ts`, sem número duplicado:
  - por arquivo: `main.js` até 1 MB, `preview.webp` até 512 KB;
  - soma descompactada até 5 MB;
  - zip final até 5 MB.
- Os erros usam o mesmo formato e o mesmo texto de `readPackage`. Reúna todos os erros, sem parar no primeiro.
- `readPackage` devolve `preview` como `Uint8Array<ArrayBuffer>`. Copie se o fflate entregar uma view de outro buffer.
- `new Blob([bytes])` compila sem cast com o retorno das duas funções. Prove com um teste de tipo ou um uso real no teste.
- Round-trip: o que `writePackage` produz, `readPackage` lê de volta igual.

### 2. Ciclo de vida do contexto WebGL em `GlyphRenderer`

O comportamento esperado:

1. `dispose()` libera o contexto na hora, pela extensão `WEBGL_lose_context` (`loseContext()`), além do que já faz.
2. O construtor registra os listeners de `webglcontextlost` e `webglcontextrestored` **antes** de qualquer chamada de GL.
3. Se o contexto já está perdido na construção, o construtor não cria o pipeline:
   - pede `restoreContext()` pela extensão, o que funciona quando a perda veio de um `dispose` anterior no mesmo canvas, como no StrictMode;
   - espera o evento `webglcontextrestored` e só então cria o pipeline.
   - Se a perda veio da GPU, o navegador restaura sozinho e o mesmo evento chega.
4. Enquanto não houver pipeline, `resize` e `draw` guardam o último estado sem lançar. Quando o pipeline nasce, o renderer desenha o último frame guardado.
5. Um renderer novo limpa o canvas antes do primeiro frame, seja na construção ou na restauração. Assim a imagem do wallpaper anterior não fica sob o nome do próximo quando a demo está pausada.
6. `dispose()` duas vezes não lança. Um `webglcontextrestored` que chega depois do `dispose` é ignorado.

Testes no navegador (`*.browser.test.ts`), lendo pixels de verdade:

- Criar, desenhar, descartar e criar outro renderer no mesmo canvas. O segundo volta a desenhar depois da restauração.
- Perder o contexto com `loseContext()`, criar o renderer e chamar `restoreContext()`. O renderer desenha o último frame que recebeu.
- Um canvas com uma imagem anterior fica limpo depois de criar o renderer, antes de qualquer `draw`.
- 40 ciclos de criar e descartar com canvas novo a cada 10 ms não geram aviso de contextos demais nem perdem o contexto de um canvas que continua vivo. Hoje isso falha na 16ª montagem.

## Fora do escopo

- `ResizeObserver` com `device-pixel-content-box`, que é do `Preview` (M2-05).
- Mudar a API pública do runtime.
- Checagem de limites em outro lugar além de `writePackage`.

## Commits esperados

Um por mudança lógica, teste junto do comportamento, todo commit compila e passa.

1. `feat(engine): refuse packages over the size limits on write`
2. `fix(renderer): release the webgl context on dispose and recover a lost one`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Cada defesa nova tem um teste que falha quando você a remove. Diga no relatório quais você removeu de propósito para conferir.
- Os testes de navegador rodam no Edge local, e o relatório diz quanto tempo levaram.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/engine-lifecycle
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
