# 0004. Renderizar com WebGL2, atlas de glyphs e texturas de dados

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

Um wallpaper roda 24/7. Em 1080p com fonte de 16 px a grade tem cerca de 200 × 67 células, e com 4K ou vários monitores passa de 50 mil. Desenhar texto célula por célula com Canvas 2D gasta CPU à toa.

## Decisão

Um atlas de glyphs rasterizado sob demanda, três texturas do tamanho da grade (slot do glyph, cor de frente, cor de fundo) e um único triângulo de tela cheia por frame, com o fragment shader fazendo o resto.

## Alternativas consideradas

- **Canvas 2D `fillText` por célula:** o mais simples, mas o custo cresce com o número de células e cai na CPU.
- **Quads instanciados por célula:** também uma draw call, mas mais dados por frame que três texturas.
- **WebGPU:** API mais moderna, mas o ganho não compensa aqui e o WebGL2 é universal no WebView2.

## Consequências

- Custo por frame quase independente da complexidade do desenho.
- Caracteres largos (CJK, emoji) ficam fora: uma célula, um glyph.
- O renderer precisa de verificação visual no playground; teste unitário cobre só cálculos.
