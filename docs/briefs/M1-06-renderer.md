# M1-06 · Renderer WebGL2

| Campo | Valor |
| --- | --- |
| Thread | renderer |
| Branch | `m1/renderer` |
| Base | `main` |
| Depende de | M1-02 |
| Pode rodar junto com | M1-03, M1-04, M1-05 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`GlyphRenderer` desenha um `GridBuffers` em um canvas, em uma draw call. Fecha a seção `renderer/` do M1 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seção renderer/
- `docs/decisions/0004-webgl2-glyph-atlas-renderer.md` e `0008-engine-tests-in-real-browser.md`
- `docs/wallpaper-api.md`, seções Campos (linhas `render.*`), ctx (linha `aspect`) e Caracteres

## Escopo

**Pode editar:** `packages/engine/src/renderer/` (novo)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta. Não edite `src/index.ts`.

## O que construir

### Cálculo da grade (puro, testado em Node)

```ts
type FontMetrics = { advance: number; lineHeight: number };
type GridLayout = GridSize & { aspect: number; cellWidth: number; cellHeight: number; fontSize: number };
function computeGridLayout(input: {
  width: number;
  height: number;
  devicePixelRatio: number;
  render: Manifest["render"];
  metrics: FontMetrics;
}): GridLayout;
```

- `width`, `height`, `cellWidth`, `cellHeight` e `fontSize` do resultado são em pixels físicos. `render.fontSize` é em px CSS. `FontMetrics` é proporcional a uma fonte de 1 px.
- Com `render.cols`, o número de colunas é fixo e a fonte se ajusta. Sem ele, as colunas são quantas cabem com `render.fontSize`. Nunca menos que 1 × 1.
- A grade cobre o canvas inteiro: `cellWidth = width / cols` e `cellHeight = height / rows`, fracionários.

### Caracteres (puro, testado em Node)

- Viram `?`: code points acima de `0xFFFF`, surrogates, emoji (`\p{Emoji_Presentation}`) e os blocos largos do BMP: Hangul, Kana, CJK e formas de largura total.
- Caracteres de controle e o code point 0 são espaço.

### Atlas

- Canvas 2D fora da tela, fonte `"Cascadia Mono", monospace`. Texto branco em fundo preto opaco, enviado como `R8` com formato `RED`. O orquestrador testou esse envio direto do canvas.
- Métricas pelo `measureText`: `width` para o avanço e `fontBoundingBoxAscent + fontBoundingBoxDescent` para a altura.
- Cada caractere ocupa uma caixa de `ceil(cellWidth) × ceil(cellHeight)`. Se a fonte o desenha mais largo que a célula, ele é comprimido para caber (parâmetro `maxWidth` do `fillText`). Nada vaza para a caixa vizinha.
- Rasteriza na primeira vez que o caractere aparece. O slot 0 é o espaço.
- Cresce dobrando a altura, para os slots antigos ficarem no lugar. Limite de 4096 slots ou do `MAX_TEXTURE_SIZE`, o que vier antes. Cheio, caractere novo usa o slot do `?`.
- A conta de posições e de crescimento fica separada do canvas, testada em Node.

### `GlyphRenderer`

```ts
class GlyphRenderer {
  constructor(canvas: HTMLCanvasElement);
  resize(size: { width: number; height: number; devicePixelRatio: number; render: Manifest["render"] }): GridLayout;
  draw(buffers: GridBuffers): void;
  dispose(): void;
}
```

- `resize` ajusta o canvas, calcula o layout e refaz o atlas só se a caixa ou a fonte mudou. Como mudar o canvas apaga a imagem, ela redesenha os últimos buffers na hora, para não piscar.
- `draw` aceita buffers de um tamanho diferente do layout, que acontecem por um frame depois de um `resize`: estica a grade sobre o canvas.
- Texturas do tamanho da grade: slots em `R16UI`, `fg` e `bg` em `RGBA8`. `0xRRGGBB` em little-endian vira B, G, R, 0 na memória, então envie os bytes do `Uint32Array` sem converter e leia `.bgr` no shader.
- A tradução de `chars` para slots usa uma tabela de 65536 posições, não um `Map` por célula.
- Um triângulo que cobre a tela, sem vertex buffer. O fragment shader usa só aritmética inteira. Esta conta foi testada com células fracionárias:

```glsl
ivec2 px = ivec2(int(gl_FragCoord.x), uSize.y - 1 - int(gl_FragCoord.y));
ivec2 cell = (px * uGrid) / uSize;
ivec2 start = (cell * uSize + uGrid - 1) / uGrid;
ivec2 local = px - start;
```

- `local` fora da caixa do glyph é fundo.
- Se o contexto for perdido, `draw` não faz nada. Quando voltar, o renderer recria tudo e redesenha os últimos buffers.
- Sem WebGL2, o construtor lança um erro claro.
- `dispose` solta os recursos e os listeners.

## Fora do escopo

- Observar o tamanho da janela: quem usa o renderer chama `resize`
- Configuração de fonte pelo usuário (M5)

## Commits esperados

1. `feat(renderer): compute grid layout from canvas size`
2. `feat(renderer): replace unsupported characters`
3. `feat(renderer): pack glyphs into an atlas`
4. `feat(renderer): draw the grid with webgl2`
5. `feat(renderer): recover from context loss`

## Verificação

- `pnpm check` e `pnpm test` terminam com código 0
- Node: layout em 1080p, 4K, DPR 1.5, `cols` fixo e canvas minúsculo. Classificação de ASCII, box drawing, blocos, braille, CJK, emoji e controle. Crescimento e limite do atlas
- Navegador, lendo pixels do canvas:
  - `█` pinta a célula com `fg`, e espaço pinta com `bg`, nos quatro cantos da grade e com células fracionárias
  - Cores com R, G e B diferentes chegam na ordem certa
  - `漢` desenha o mesmo que `?`
  - Mais caracteres que a primeira capacidade do atlas: os antigos continuam certos depois de crescer
  - Depois de `WEBGL_lose_context`, `loseContext` e `restoreContext`, a imagem volta
  - `resize` sem um `draw` depois mantém a imagem
- Salve um PNG de uma grade com o texto `Oleh Wallpapers 0123456789 │╎█▓▒░⣿`, em várias cores, na pasta temporária do sistema. Abra o arquivo e descreva no relatório o que viu, com o caminho dele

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
