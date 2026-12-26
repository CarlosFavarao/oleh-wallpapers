# M4-03 · Conversor de imagem para sprite

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m4/image-to-sprite` |
| Base | `main` |
| Depende de | M4-01 |
| Pode rodar junto com | M4-05, M4-10 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`imageToSprite(image, options)` transforma pixels RGBA num sprite válido pela spec 1.2. É de onde vem o detalhe: o modo meio-bloco dá duas cores por célula, uma para cada metade. Fecha o item "Conversor de imagem para sprite" do M4 no ROADMAP. O painel do playground (M4-07) chama esta função.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seção Sprites (API 1.2)
- `docs/decisions/0011-scenes.md`
- `docs/ARCHITECTURE.md`, seção `sprite/`
- `packages/engine/src/sprite/` (do M4-01)

## Escopo

**Pode editar:**

- `packages/engine/src/sprite/convert.ts` e `packages/engine/src/sprite/convert.test.ts` (novos)
- `packages/engine/src/index.ts` e `packages/engine/src/index.test.ts`, para exportar `imageToSprite`, `parseSprite` e `encodeSprite`; o painel do M4-07 usa os três

**Não pode editar:** `docs/`, o resto de `packages/engine`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

```ts
type RgbaImage = { width: number; height: number; data: Uint8ClampedArray };
type ConvertOptions = {
  columns: number;
  mode: "blocks" | "ascii";
  ramp?: string;
  alphaThreshold?: number;
  cellAspect?: number;
};
function imageToSprite(image: RgbaImage, options: ConvertOptions): Result<SpriteFile, ConvertError[]>;
```

- **Tamanho:**
  - `columns` (1 a 400) é a largura do sprite em células. A altura sai da proporção da imagem e do `cellAspect` (largura da célula sobre a altura, padrão 0,5).
  - No modo `blocks` cada célula cobre dois pixels de altura amostrados. No modo `ascii`, um.
  - A altura é limitada a 200 linhas: se passar, reduza `columns` proporcionalmente e diga isso num campo do resultado, para a interface mostrar.
- **Amostragem:** média por área (box filter) dos pixels de origem que caem em cada amostra, com as cores ponderadas pelo alfa. Não use vizinho mais próximo, porque reduzir imagem grande com ele dá ruído.
- **Modo `blocks`:**
  - O caractere é `▀`, com `fg` da metade de cima e `bg` da metade de baixo.
  - Metade transparente: alfa médio abaixo de `alphaThreshold`, padrão 128.
    - Só a de baixo transparente: `▀` com `bg` `------`.
    - Só a de cima transparente: `▄` com `fg` da metade de baixo e `bg` `------`.
    - As duas transparentes: espaço com `bg` `------`, ou seja, célula toda transparente.
- **Modo `ascii`:**
  - O caractere vem da luminância (Rec. 709) mapeada na `ramp`, padrão `" .:-=+*#%@"`, e a cor de frente é a média da célula.
  - Abaixo do `alphaThreshold`, a célula é toda transparente.
  - A célula cujo caractere da rampa é espaço também é transparente.
- **Saída:**
  - A saída sempre passa pelo `parseSprite` do M4-01 num teste, para garantir que é válida.
  - Cores em hex minúsculo.
  - Determinística.
- **Pureza:** sem DOM, sem `ImageData`, sem canvas. O chamador decodifica o PNG.
- **Erros:** imagem vazia, `data` com tamanho errado, `columns` fora de 1 a 400, `ramp` vazia ou com caractere inválido.
- **Desempenho:** uma imagem de 2000×2000 convertida para 400 colunas em menos de 300 ms no Node, medido e relatado.

## Fora do escopo

- Pontilhado (dithering), braille e detecção de bordas. Podem vir depois como modo novo.
- Decodificar PNG e a interface (M4-07).

## Commits esperados

1. `feat(engine): convert images to sprites`
2. `feat(engine): export the sprite helpers` (se fizer sentido separar; senão, junto)

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Imagens pequenas montadas no teste (2×4, 3×3 com transparência, gradiente) dão o sprite esperado, célula a célula, nos dois modos, inclusive os casos `▄` e célula toda transparente.
- A proporção está certa para imagem larga e alta, e o corte em 200 linhas reduz `columns`.
- A saída passa no `parseSprite` em todos os testes, e `encodeSprite(parseSprite(x))` é igual a `x`.
- A medição de desempenho está no relatório.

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
