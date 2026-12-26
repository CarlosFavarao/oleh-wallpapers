# Wallpaper API v1

Contrato entre um wallpaper e o runtime do Oleh Wallpapers. O código do engine segue este documento. Mudar qualquer coisa aqui exige um ADR em `docs/decisions/` e o bump de versão descrito em [Versionamento](#versionamento).

## Visão geral

Um wallpaper é uma pasta (ou um zip `.oleh`) com:

| Arquivo | Obrigatório | Conteúdo |
| --- | --- | --- |
| `manifest.json` | sim | Metadados, configuração de render e parâmetros |
| `main.js` | sim | Módulo ES com o código do wallpaper |
| `preview.webp` | não | Miniatura 16:9 para a biblioteca (até 512 KB) |
| `README.md` | não | Descrição longa, créditos |
| `graph.json` | não | Grafo de nós que gera o `main.js` (API 1.1, ver [graph.json](#graphjson-api-11)) |
| `sprites/<nome>.json` | não | Sprites coloridos, até 32 (API 1.2, ver [Sprites](#sprites-api-12)) |

Nenhum outro arquivo é aceito.

O runtime desenha uma **grade** de `cols × rows` células. Cada célula tem um caractere, uma cor de frente (`fg`) e uma cor de fundo (`bg`). O wallpaper preenche a grade a cada frame em um de dois modos:

- **Modo célula:** exporta `main(cell, ctx, state)`, chamada uma vez por célula por frame. Simples, parecido com um fragment shader.
- **Modo grade:** exporta `frame(ctx, state, grid)`, chamada uma vez por frame, com acesso à grade inteira. Serve para simulações com partículas, z-buffer e afins.

Um módulo exporta exatamente um dos dois. Exportar os dois, ou nenhum, é erro de carregamento.

## manifest.json

```json
{
  "apiVersion": 1,
  "id": "rain",
  "name": "Rain",
  "version": "1.0.0",
  "author": "Seu Nome",
  "description": "Chuva caindo em colunas.",
  "license": "MIT",
  "render": {
    "fps": 30,
    "fontSize": 16,
    "background": "#05070a",
    "foreground": "#c8d3e0"
  },
  "params": {
    "speed": { "type": "number", "label": "Velocidade", "min": 0.1, "max": 3, "step": 0.1, "default": 1 },
    "tint": { "type": "color", "label": "Cor", "default": "#7fd4ff" },
    "trails": { "type": "boolean", "label": "Rastro", "default": true },
    "style": { "type": "select", "label": "Estilo", "options": ["thin", "heavy"], "default": "thin", "restart": true }
  }
}
```

### Campos

| Campo | Tipo | Regra |
| --- | --- | --- |
| `apiVersion` | inteiro | Obrigatório. `1` nesta versão. |
| `id` | string | Obrigatório. `^[a-z0-9][a-z0-9-]{1,47}$`. Único na biblioteca do usuário. |
| `name` | string | Obrigatório. 1 a 60 caracteres. |
| `version` | string | Obrigatório. SemVer `MAJOR.MINOR.PATCH`. |
| `author` | string | Obrigatório. 1 a 60 caracteres. |
| `description` | string | Opcional. Até 280 caracteres. |
| `license` | string | Opcional. Identificador SPDX. |
| `render.fps` | inteiro | Opcional. 1 a 60. Padrão `30`. |
| `render.fontSize` | número | Opcional. Tamanho da fonte em px CSS, 8 a 48. Padrão `16`. Define `cols` e `rows` junto com o tamanho da tela. |
| `render.cols` | inteiro | Opcional. 20 a 400. Fixa o número de colunas; o runtime ajusta a fonte para caber. Tem prioridade sobre `fontSize`. |
| `render.background` | cor | Opcional. Cor de fundo padrão das células. Padrão `#000000`. |
| `render.foreground` | cor | Opcional. Cor de frente padrão. Padrão `#ffffff`. |
| `render.glow` | número | Opcional. 0 a 1. Padrão `0`. Brilho em volta dos caracteres claros (API 1.2). O renderer soma à imagem um desfoque dos pixels dos caracteres, mais forte nas cores de frente claras. É efeito visual, sem valor exato; em `0` a imagem é a mesma da 1.1. |
| `params` | objeto | Opcional. Até 16 parâmetros. Chaves no formato `^[a-zA-Z][a-zA-Z0-9]{0,31}$`. |

Cores no manifest são strings `#rgb` ou `#rrggbb`.

O usuário pode sobrescrever `fontSize` e `fps` e desligar o brilho nas configurações do app. O wallpaper nunca deve assumir um tamanho de grade fixo.

### Tipos de parâmetro

| `type` | Campos extras | Valor em `ctx.params` |
| --- | --- | --- |
| `number` | `min`, `max` obrigatórios; `step` opcional | `number` |
| `boolean` | nenhum | `boolean` |
| `color` | nenhum | `number` no formato `0xRRGGBB` |
| `select` | `options`: array de 2 a 16 strings | `string` |

Todo parâmetro tem `label` (obrigatório, até 40 caracteres), `default` (obrigatório, do tipo certo e dentro dos limites), `description` (opcional, até 140 caracteres) e `restart` (opcional, padrão `false`).

Os parâmetros ficam no manifest, e não no código, para que o app monte o painel de configurações e liste a biblioteca sem executar código de terceiros.

## main.js

Módulo ES. Sem `import` de outros arquivos ou URLs na v1. O código roda em um Web Worker sem acesso a DOM, rede ou APIs do app.

### Exports

| Export | Assinatura | Obrigatório |
| --- | --- | --- |
| `setup` | `(ctx) => state` | Não. Sem ele, `state` é `undefined`. |
| `main` | `(cell, ctx, state) => CellValue` | Um dos dois |
| `frame` | `(ctx, state, grid) => void` | Um dos dois |
| `resize` | `(ctx, state) => state` | Não. Sem ele, `setup` roda de novo quando a grade muda de tamanho. |

### Ciclo de vida

1. O runtime carrega o módulo e valida os exports.
2. Chama `setup(ctx)` e guarda o retorno como `state`.
3. A cada frame, atualiza `ctx` e chama `main` para cada célula (da linha 0 à última, da esquerda para a direita) ou `frame` uma vez.
4. Quando a grade muda de tamanho, chama `resize(ctx, state)` se existir, senão `setup(ctx)`. O retorno vira o novo `state`.
5. Quando um parâmetro com `restart: true` muda, chama `setup(ctx)` de novo. Os outros parâmetros mudam ao vivo em `ctx.params`, sem reiniciar.

`state` pode ser qualquer valor. O wallpaper pode mutá-lo livremente.

### ctx

Objeto recriado a cada frame. Somente leitura.

| Campo | Tipo | Significado |
| --- | --- | --- |
| `time` | `number` | Segundos desde o último `setup`, contando só o tempo não pausado |
| `dt` | `number` | Segundos desde o frame anterior, limitado a `0.1` |
| `frame` | `number` | Contador de frames desde o último `setup`, começa em 0 |
| `cols` | `number` | Colunas da grade |
| `rows` | `number` | Linhas da grade |
| `aspect` | `number` | Largura da célula dividida pela altura, em pixels (em fonte mono, perto de 0.5) |
| `params` | `object` | Valores atuais dos parâmetros, tipados como na tabela acima |
| `random` | `() => number` | Gerador pseudoaleatório em `[0, 1)`, com semente fixa reiniciada a cada `setup` |
| `rgb` | `(r, g, b) => number` | Componentes de 0 a 255 para `0xRRGGBB`. Valores são arredondados e limitados ao intervalo. |
| `hsl` | `(h, s, l) => number` | `h` em graus (qualquer valor, é normalizado), `s` e `l` de 0 a 1, para `0xRRGGBB` |
| `sprites` | `object` | Sprites do pacote por nome (API 1.2, ver [Sprites](#sprites-api-12)). `{}` se o pacote não tem sprites. |
| `input` | `object` | Reservado para a API 1.3 (mouse e áudio). Hoje é `{}`. Ver [Planejado](#planejado-api-13). |

Use `ctx.random` em vez de `Math.random` quando quiser que o wallpaper se repita igual a cada execução. `Math.random` continua disponível.

### cell (modo célula)

| Campo | Tipo | Significado |
| --- | --- | --- |
| `x` | `number` | Coluna, de `0` a `cols - 1`, da esquerda para a direita |
| `y` | `number` | Linha, de `0` a `rows - 1`, de cima para baixo |
| `u` | `number` | `x / (cols - 1)`, de 0 a 1 |
| `v` | `number` | `y / (rows - 1)`, de 0 a 1 |
| `index` | `number` | `y * cols + x` |

O mesmo objeto `cell` é reutilizado entre chamadas. Não guarde referência a ele.

### CellValue (retorno de `main`)

| Retorno | Efeito |
| --- | --- |
| `string` | Usa o primeiro code point como caractere, com as cores padrão |
| `{ char, fg?, bg? }` | `char` como acima; `fg` e `bg` sobrescrevem as cores padrão |
| `null` ou `undefined` | Célula vazia: espaço com a cor de fundo padrão |

Cores em `fg` e `bg` são `number` (`0xRRGGBB`) ou string `#rgb` / `#rrggbb`. Números são mais rápidos. Strings inválidas viram a cor padrão e geram um aviso no console do editor.

### grid (modo grade)

O runtime limpa a grade antes de cada `frame` com espaço e as cores padrão, a menos que o wallpaper chame `grid.keep()` naquele frame.

| Método / campo | Efeito |
| --- | --- |
| `set(x, y, char, fg?, bg?)` | Escreve uma célula. Coordenadas fora da grade são ignoradas. `x` e `y` são truncados para inteiro. |
| `get(x, y)` | Retorna `{ char, fg, bg }` ou `null` fora da grade |
| `text(x, y, str, fg?, bg?)` | Escreve uma string na horizontal a partir de `(x, y)`, cortando na borda |
| `fill(char, fg?, bg?)` | Preenche a grade toda |
| `sprite(sprite, x, y, options?)` | Desenha um sprite (API 1.2, ver [Sprites](#sprites-api-12)) |
| `keep()` | Não limpa a grade antes do próximo frame (para rastros e efeitos acumulativos) |
| `chars` | `Uint32Array` de tamanho `cols * rows` com code points, índice `y * cols + x` |
| `fg` | `Uint32Array` com cores `0xRRGGBB` |
| `bg` | `Uint32Array` com cores `0xRRGGBB` |

Os arrays servem para simulações pesadas que querem escrever direto na memória. Eles só valem durante a chamada de `frame`. Não guarde referência a eles.

### Caracteres

Qualquer caractere do Plano Multilíngue Básico funciona. O runtime rasteriza cada caractere na primeira vez que ele aparece. A cobertura depende da fonte monoespaçada do sistema (o app usa Cascadia Mono, que vem no Windows 11). Funcionam bem: ASCII imprimível, box drawing (`U+2500` a `U+257F`), block elements (`U+2580` a `U+259F`) e braille (`U+2800` a `U+28FF`). Caracteres largos (CJK, emoji) não são suportados e viram `?`.

## Sprites (API 1.2)

Um sprite é um desenho colorido de até 400×200 células que o wallpaper desenha onde quiser. Fica no pacote em `sprites/<nome>.json`, com nome `^[a-z0-9][a-z0-9-]{0,31}$`. São até 32 sprites, e cada arquivo tem até 1,5 MB (um sprite de 400×200 com `fg` e `bg` ocupa cerca de 1,2 MB). O limite de 5 MB do pacote continua valendo. O editor cria sprites a partir de imagens PNG; o pacote guarda só o JSON.

```json
{
  "spriteVersion": 1,
  "width": 4,
  "height": 2,
  "chars": ["><> ", " ~~ "],
  "fg": ["ff9f43ff9f43ff9f43------", "------7fd4ff7fd4ff------"],
  "bg": ["------------------------", "------------------------"]
}
```

| Campo | Regra |
| --- | --- |
| `spriteVersion` | Obrigatório. `1` nesta versão. |
| `width` | Obrigatório. Inteiro de 1 a 400. |
| `height` | Obrigatório. Inteiro de 1 a 200. |
| `chars` | Obrigatório. `height` linhas, cada uma com exatamente `width` code points, cada um válido como caractere de célula (ver [Caracteres](#caracteres)). |
| `fg` | Obrigatório. `height` linhas, cada uma com `width` grupos de 6 caracteres: uma cor hex `RRGGBB` (maiúsculas ou minúsculas) ou `------`. |
| `bg` | Opcional. Igual a `fg`. Sem `bg`, toda célula tem `------`. |
| Outras chaves | Erro. |

Em cada célula, `fg` `------` usa a cor de frente padrão. `bg` `------` é fundo transparente: mantém o fundo que já está na grade. Uma célula com caractere espaço e `bg` `------` é toda transparente e não muda nada na grade.

No Worker, `ctx.sprites` é um objeto congelado com um `Sprite` por nome:

| Campo | Tipo | Significado |
| --- | --- | --- |
| `name` | `string` | Nome do arquivo, sem `.json` |
| `width`, `height` | `number` | Tamanho em células |
| `chars` | `Uint32Array` | Code points, `width * height`, índice `y * width + x` |
| `fg` | `Int32Array` | `0xRRGGBB`, ou `-1` para a cor de frente padrão |
| `bg` | `Int32Array` | `0xRRGGBB`, ou `-1` para fundo transparente |

Os arrays duram enquanto o wallpaper roda e são os mesmos em todo frame: não escreva neles.

`grid.sprite(sprite, x, y, options?)`, no modo grade:

- `sprite` é um objeto de `ctx.sprites` ou o nome dele. Com nome inexistente, nada é desenhado e o editor mostra um aviso. Qualquer outro valor lança `TypeError`, que vira erro de frame.
- O canto superior esquerdo fica na célula `(floor(x), floor(y))`. O que sai da grade é cortado.
- `options.flip` (`boolean`): espelha na horizontal, e os pares `()`, `[]`, `{}`, `<>` e `/\` trocam de lado, como no nó `sprite`.
- `options.tint` (cor): substitui o `fg` de toda célula cujo caractere não é espaço.
- Valem as regras de transparência acima.

No modo célula, `ctx.sprites` também existe, só para leitura.

## Erros e limites

| Situação | Comportamento |
| --- | --- |
| Manifest inválido | O wallpaper não é instalado. O app mostra o campo e a regra violada. |
| Exports inválidos | Erro de carregamento com a mensagem exata. |
| Exceção em `setup` | Erro de carregamento. |
| Exceção em `main` / `frame` | No editor: overlay com a mensagem e a linha. No desktop: o último frame bom fica na tela; após 30 frames seguidos com erro, o wallpaper para e o app avisa. |
| Frame mais lento que o orçamento | O runtime pula frames. `dt` reflete o tempo real. |
| Frame passa de 2 segundos | O Worker é encerrado e o wallpaper é marcado como travado. |
| Pacote acima de 5 MB ou `main.js` acima de 1 MB | Recusado na importação. |
| Sprite inválido ou acima dos limites | Recusado na importação, com o arquivo e o caminho do campo. |

## Pacote .oleh

Zip com os arquivos da [Visão geral](#visão-geral) na raiz (sem pasta intermediária). Caminhos com `..`, absolutos ou fora da lista são recusados. A única pasta aceita é `sprites/`, só com arquivos `<nome>.json` de nome válido. A importação valida o manifest antes de instalar. Exportar gera o mesmo formato.

## graph.json (API 1.1)

Opcional. Descreve o wallpaper como um grafo de nós em vez de código (ADR 0010). Quando existe, ele é a fonte da verdade: o editor gera o `main.js` a partir dele, em modo célula (grafo que termina em `output`) ou em modo grade (grafo que termina em `scene`, API 1.2, ver [Cenas](#cenas-api-12)), e o pacote leva os dois. Quem roda o wallpaper só lê o `main.js`.

```json
{
  "graphVersion": 1,
  "nodes": [
    { "id": "cell", "type": "cell", "position": { "x": 0, "y": 0 } },
    { "id": "time", "type": "time", "position": { "x": 0, "y": 160 } },
    { "id": "wave", "type": "add", "position": { "x": 240, "y": 80 } },
    { "id": "sin", "type": "sin", "position": { "x": 440, "y": 80 } },
    { "id": "level", "type": "remap", "position": { "x": 640, "y": 80 }, "values": { "inMin": -1, "inMax": 1 } },
    { "id": "ramp", "type": "ramp", "position": { "x": 840, "y": 40 }, "values": { "chars": " .:-=+*#%@" } },
    { "id": "tint", "type": "gradient", "position": { "x": 840, "y": 160 }, "values": { "stops": [{ "at": 0, "color": "#13304a" }, { "at": 1, "color": "#7fd4ff" }] } },
    { "id": "out", "type": "output", "position": { "x": 1080, "y": 80 } }
  ],
  "edges": [
    { "from": { "node": "cell", "port": "u" }, "to": { "node": "wave", "port": "a" } },
    { "from": { "node": "time", "port": "time" }, "to": { "node": "wave", "port": "b" } },
    { "from": { "node": "wave", "port": "value" }, "to": { "node": "sin", "port": "x" } },
    { "from": { "node": "sin", "port": "value" }, "to": { "node": "level", "port": "x" } },
    { "from": { "node": "level", "port": "value" }, "to": { "node": "ramp", "port": "t" } },
    { "from": { "node": "level", "port": "value" }, "to": { "node": "tint", "port": "t" } },
    { "from": { "node": "ramp", "port": "value" }, "to": { "node": "out", "port": "char" } },
    { "from": { "node": "tint", "port": "value" }, "to": { "node": "out", "port": "fg" } }
  ]
}
```

### Regras do grafo

| Campo | Regra |
| --- | --- |
| `graphVersion` | Obrigatório. `1` ou `2`. Use `2` quando o grafo tem nós de cena ou grupos (API 1.2). Com `1`, esses nós são erro. |
| `nodes` | 1 a 256 nós. Exatamente um do tipo `output` ou, só em `graphVersion: 2`, exatamente um do tipo `scene`, nunca os dois. |
| `nodes[].id` | `^[A-Za-z0-9_-]{1,32}$`, único no grafo. |
| `nodes[].type` | Um tipo do [catálogo](#catálogo-de-nós). |
| `nodes[].position` | `{ x, y }` finitos, em pixels do editor. Não afeta o resultado. |
| `nodes[].values` | Opcional. Chaves são entradas ou valores do nó, do tipo certo. Chave desconhecida é erro. |
| `groups` | Opcional, só em `graphVersion: 2`. Ver [Grupos](#grupos-api-12). |
| `edges` | 0 a 1024. `from.port` é uma saída de `from.node`, `to.port` é uma entrada de `to.node`, e os dois têm o mesmo tipo. |

- Cada entrada recebe no máximo uma ligação. Ciclos são erro.
- O valor de uma entrada é, nesta ordem: a ligação, o `values` do nó, o padrão do catálogo.
- Erros de validação dizem o nó e a porta. O grafo inteiro é validado, inclusive nós soltos; o código gerado só inclui o que chega ao `output`.
- Gerar o código é determinístico: o mesmo grafo e o mesmo manifest dão o mesmo `main.js`, byte a byte.

### Tipos de porta

| Tipo | Valor | Em `values` |
| --- | --- | --- |
| `number` | `number` finito | número |
| `color` | `0xRRGGBB` | string `#rgb` ou `#rrggbb` |
| `char` | Um code point do Plano Multilíngue Básico, sem caracteres largos | string com um code point |
| `layer` | Algo desenhado na grade (API 1.2) | não aceita; entrada `layer` sem ligação não desenha nada |

### Catálogo de nós

Nas tabelas, `entrada = padrão`. Toda saída `number` de um nó matemático se chama `value`.

**Fontes**

| Tipo | Entradas e valores | Saídas | Resultado |
| --- | --- | --- | --- |
| `cell` | nenhum | `x`, `y`, `u`, `v`, `cols`, `rows`, `aspect` (`number`) | Os campos de `cell` e de `ctx` com o mesmo nome |
| `time` | nenhum | `time`, `frame` (`number`) | `ctx.time` e `ctx.frame` |
| `param` | valor `name`: chave de um parâmetro do manifest, obrigatório | `value` | `number` → `number`; `boolean` → `number` 1 ou 0; `color` → `color`; `select` → `number` com o índice da opção. Parâmetro inexistente é erro |
| `number` | valor `value = 0` | `value` (`number`) | O valor |
| `color` | valor `value = #ffffff` | `value` (`color`) | O valor |
| `char` | valor `value = "#"` | `value` (`char`) | O valor |

**Matemática** (entradas e saída `number`)

| Tipo | Entradas | Resultado |
| --- | --- | --- |
| `add` | `a = 0`, `b = 0` | `a + b` |
| `subtract` | `a = 0`, `b = 0` | `a - b` |
| `multiply` | `a = 1`, `b = 1` | `a * b` |
| `divide` | `a = 0`, `b = 1` | `a / b`; `0` se `b` é `0` |
| `mod` | `a = 0`, `b = 1` | `a - b * floor(a / b)`; `0` se `b` é `0` |
| `power` | `a = 0`, `b = 1` | `a ** b`; `0` se o resultado não é finito |
| `sqrt` | `x = 0` | `√x`; `0` se `x < 0` |
| `sin`, `cos` | `x = 0` | Seno e cosseno, em radianos |
| `abs`, `floor` | `x = 0` | Valor absoluto, piso |
| `fract` | `x = 0` | `x - floor(x)` |
| `min`, `max` | `a = 0`, `b = 0` | Menor, maior |
| `clamp` | `x = 0`, `min = 0`, `max = 1` | `min(max(x, min), max)` |
| `mix` | `a = 0`, `b = 1`, `t = 0.5` | `a + (b - a) * t` |
| `step` | `edge = 0.5`, `x = 0` | `0` se `x < edge`, senão `1` |
| `smoothstep` | `edge0 = 0`, `edge1 = 1`, `x = 0` | `t = clamp((x - edge0) / (edge1 - edge0), 0, 1)`, resultado `t * t * (3 - 2 * t)`; se `edge0 = edge1`, igual a `step(edge0, x)` |
| `remap` | `x = 0`, `inMin = 0`, `inMax = 1`, `outMin = 0`, `outMax = 1` | `outMin + (x - inMin) * (outMax - outMin) / (inMax - inMin)`, sem limitar; `outMin` se `inMin = inMax` |
| `distance` | `x1 = 0`, `y1 = 0`, `x2 = 0`, `y2 = 0` | `√((x2 - x1)² + (y2 - y1)²)` |
| `noise` | `x = 0`, `y = 0`, `z = 0` | Ruído de valor 3D em `[0, 1)`, definido abaixo |

**Cor**

| Tipo | Entradas e valores | Saída | Resultado |
| --- | --- | --- | --- |
| `hsl` | `h = 0`, `s = 1`, `l = 0.5` | `value` (`color`) | Igual a `ctx.hsl(h, s, l)` |
| `rgb` | `r = 255`, `g = 255`, `b = 255` | `value` (`color`) | Igual a `ctx.rgb(r, g, b)` |
| `mixColor` | `a = #000000`, `b = #ffffff` (`color`), `t = 0.5` | `value` (`color`) | Por canal: `round(a + (b - a) * clamp(t, 0, 1))` |
| `gradient` | `t = 0`; valor `stops`: 2 a 8 de `{ at, color }`, `at` de 0 a 1 em ordem não decrescente, padrão preto em 0 e branco em 1 | `value` (`color`) | Antes do primeiro `at`, a primeira cor; depois do último, a última; entre dois, interpolação por canal como `mixColor` |

**Caractere e composição**

| Tipo | Entradas e valores | Saídas | Resultado |
| --- | --- | --- | --- |
| `ramp` | `t = 0`; valor `chars = " .:-=+*#%@"`, 1 a 64 code points, cada um válido como `char` | `value` (`char`) | `chars[round(clamp(t, 0, 1) * (n - 1))]`, com `n` code points |
| `sprite` | `x = 0`, `y = 0`, `flip = 0`; valor `art`: até 64 linhas separadas por `\n`, até 160 code points cada, cada um válido como `char` (`\r` é recusado) | `char` (`char`), `mask` (`number`) | Desenho com o canto superior esquerdo na célula `(floor(x), floor(y))`. Linhas curtas são completadas com espaço até a mais larga. Na célula coberta por um caractere que não é espaço: esse caractere e `mask = 1`. Fora do desenho ou em espaço: `" "` e `mask = 0`. Com `flip ≥ 0.5`, o desenho é espelhado na horizontal e os pares `()`, `[]`, `{}`, `<>`, `/\` trocam de lado |
| `switchNumber` | `when = 0`, `a = 0`, `b = 0` | `value` (`number`) | `a` se `when ≥ 0.5`, senão `b` |
| `switchColor` | `when = 0`, `a = #ffffff`, `b = #000000` | `value` (`color`) | Idem |
| `switchChar` | `when = 0`, `a = "#"`, `b = " "` | `value` (`char`) | Idem |
| `output` | `char = " "`, `fg`, `bg` (`color`) | nenhuma | O `CellValue` da célula. `fg` e `bg` sem ligação nem valor usam as cores padrão do manifest |

Somas e produtos muito grandes podem estourar para infinito, e daí virar `NaN`. Por isso os nós que transformam número em caractere ou cor (`ramp`, `sprite`, `hsl`, `rgb`, `mixColor`, `gradient`) leem toda entrada `number` não finita como `0`. Os outros nós seguem a fórmula sem esse cuidado.

Os valores `art` e `x`, `y` por célula permitem desenhos que ondulam: ligue em `x` uma conta que depende de `cell.y` e cada linha do sprite anda de um jeito.

### Ruído

`noise(x, y, z)` é ruído de valor com interpolação suave, igual em qualquer implementação:

```text
hash(i, j, k):
  h = (imul(i, 374761393) + imul(j, 668265263) + imul(k, 1274126177)) | 0
  h = imul(h ^ (h >>> 13), 1103515245)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296

noise(x, y, z):
  i, j, k = floor(x), floor(y), floor(z), convertidos com ToInt32
  fx, fy, fz = x - floor(x), y - floor(y), z - floor(z)
  sx, sy, sz = f * f * (3 - 2 * f) para cada eixo
  interpolação trilinear de hash nos 8 cantos (i..i+1, j..j+1, k..k+1) com sx, sy, sz:
  primeiro ao longo de x, depois de y, depois de z, cada passo como a + (b - a) * s
```

`imul` é a multiplicação inteira de 32 bits com sinal (`Math.imul`), e `>>>` é o deslocamento sem sinal de 32 bits.

### Cenas (API 1.2)

Um grafo com `graphVersion: 2` pode terminar em `scene` em vez de `output`. Ele gera um `main.js` em modo grade: a cada frame a grade é limpa com as cores padrão, e as camadas ligadas em `scene` são desenhadas da `layer1` (fundo) à `layer8` (frente). Os nós da 1.1 valem nas duas versões do grafo.

**Taxa.** Todo valor `number`, `color` ou `char` é por frame ou por célula. São por célula as saídas `x`, `y`, `u` e `v` do nó `cell`, as saídas `char` e `mask` do nó `sprite` (que consulta a célula), e tudo o que depende delas por ligação. O resto, inclusive `cols`, `rows` e `aspect`, é por frame. Portas `layer` não têm taxa. Uma entrada marcada como "por frame" no catálogo recusa valor por célula, com o erro `depends on the cell` na porta. Valores por frame são calculados uma vez por frame. Num grafo que termina em `output`, a taxa não muda o resultado.

**Camadas** (saída `layer`)

| Tipo | Entradas e valores | Desenho |
| --- | --- | --- |
| `fill` | `char = " "`, `fg`, `bg` (`color`), `mask = 1`, todas aceitam valor por célula | Em cada célula com `mask ≥ 0.5`, escreve `char`, `fg` e `bg`. `fg` e `bg` sem ligação nem valor usam as cores padrão |
| `spriteLayer` | valor `sprite` (nome de um sprite do pacote) ou valor `art` (como no nó `sprite`), exatamente um dos dois; `x = 0`, `y = 0`, `flip = 0` e `tint` (`color`), por frame | Com `sprite`: igual a `grid.sprite(sprite, x, y, { flip: flip ≥ 0.5, tint })`, com `tint` só se ligado ou com valor. Com `art`: cada caractere que não é espaço é escrito com `tint`, ou com a cor de frente padrão, sem mudar o fundo, com o mesmo `flip`. Sprite inexistente é erro no nó |
| `particles` | valores `kind` (`"fall"`, `"rise"`, `"drift"` ou `"twinkle"`, padrão `"fall"`), `count = 40` (inteiro de 1 a 2000), `seed = 1` (inteiro), `chars` opcional (1 a 16 code points, cada um válido como `char`); `speed = 1`, `left = 0`, `right = 1`, `top = 0`, `bottom = 1`, `char = "*"` e `color`, por frame | Definido em Partículas, abaixo |
| `text` | valor `text` (1 a 200 code points, cada um válido como `char`); `x = 0`, `y = 0` e `color`, por frame | Igual a `grid.text(floor(x), floor(y), text, color)`. `color` sem ligação nem valor usa a cor de frente padrão |
| `stack` | `a`, `b`, `c`, `d` (`layer`) | Desenha `a`, `b`, `c` e `d`, nessa ordem |
| `scene` | `layer1` a `layer8` (`layer`) | Saída do grafo. Desenha as camadas em ordem |

Uma saída `layer` ligada em duas entradas é desenhada duas vezes. `spriteLayer`, `particles` e `text` leem toda entrada `number` não finita como `0`.

**Movimento** (saídas `number`; usam `ctx.time` e são por frame quando as entradas são por frame)

| Tipo | Entradas e valores | Saídas | Resultado |
| --- | --- | --- | --- |
| `wave` | `center = 0`, `amplitude = 1`, `period = 4`, `phase = 0` | `value` | `center + amplitude * sin(2π * (time / period + phase))`; `center` se `period = 0` |
| `travel` | `from = 0`, `to = 1`, `period = 10`, `phase = 0` | `value` | Com `p = fract(time / period + phase)`: `from + (to - from) * p`; `from` se `period = 0` |
| `pingpong` | as de `travel` | `value`, `back` | Com `p` de `travel`: `value = from + (to - from) * (1 - abs(2 * p - 1))` e `back = 1` se `p ≥ 0.5`, senão `0`. Se `period = 0`, `value = from` e `back = 0` |
| `wander` | `x = 0`, `y = 0`, `radius = 4`, `speed = 0.2`; valor `seed = 1` (inteiro) | `x`, `y` | `x + (noise(time * speed, seed, 0) * 2 - 1) * radius` e `y + (noise(time * speed, seed, 7) * 2 - 1) * radius` |

`fract(a)` é `a - floor(a)`, e `noise` é o da seção Ruído. Um peixe que vai e volta é um `pingpong` ligado no `x` de um `spriteLayer`, com `back` ligado em `flip`.

**Partículas.** Cada partícula `i`, de `0` a `count - 1`, é desenhada nessa ordem, então as últimas ficam por cima. `hash` é o da seção Ruído:

```text
r1, r2, r3 = hash(i, seed, 0), hash(i, seed, 1), hash(i, seed, 2)
x0, x1 = left * cols, right * cols
y0, y1 = top * rows, bottom * rows
w, h = x1 - x0, y1 - y0          se w ≤ 0 ou h ≤ 0, nada é desenhado
v = speed * (4 + 8 * r3)           células por segundo

fall:    x = x0 + r1 * w
         y = y0 + fract(r2 + time * v / h) * h
rise:    x = x0 + r1 * w + sin(time * 2 + r3 * 2π)
         y = y1 - fract(r2 + time * v / h) * h
drift:   x = x0 + fract(r1 + time * v / w) * w
         y = y0 + r2 * h + sin(time + r3 * 2π)
twinkle: x = x0 + r1 * w
         y = y0 + r2 * h
         desenha só se sin(time * speed * (1 + r3) * 3 + r1 * 2π) > 0

caractere = chars[floor(r3 * n)] se chars tem n code points, senão char
grid.set(floor(x), floor(y), caractere, color), sem mudar o fundo
```

`color` sem ligação nem valor usa a cor de frente padrão. Fora da grade, a partícula é ignorada.

### Grupos (API 1.2)

Um grupo junta nós num bloco reutilizável, como os grupos de nós do Blender. Ele é definido em `groups` e usado por um nó `group`.

```json
"groups": [
  {
    "id": "fish",
    "name": "Fish",
    "inputs": [{ "name": "row", "type": "number", "default": 10 }],
    "outputs": [{ "name": "layer", "type": "layer" }],
    "nodes": [
      { "id": "in", "type": "groupInput", "position": { "x": 0, "y": 0 } },
      { "id": "swim", "type": "pingpong", "position": { "x": 200, "y": 0 }, "values": { "from": 0, "to": 60 } },
      { "id": "body", "type": "spriteLayer", "position": { "x": 400, "y": 0 }, "values": { "art": "><>" } },
      { "id": "out", "type": "groupOutput", "position": { "x": 600, "y": 0 } }
    ],
    "edges": [
      { "from": { "node": "in", "port": "row" }, "to": { "node": "body", "port": "y" } },
      { "from": { "node": "swim", "port": "value" }, "to": { "node": "body", "port": "x" } },
      { "from": { "node": "swim", "port": "back" }, "to": { "node": "body", "port": "flip" } },
      { "from": { "node": "body", "port": "layer" }, "to": { "node": "out", "port": "layer" } }
    ]
  }
]
```

| Campo | Regra |
| --- | --- |
| `groups` | 0 a 32 grupos. |
| `id` | `^[A-Za-z0-9_-]{1,32}$`, único entre os grupos. |
| `name` | 1 a 40 caracteres. É o título do nó `group` no editor. |
| `inputs` | 0 a 16 de `{ name, type, default? }`. `name` no formato `^[a-zA-Z][a-zA-Z0-9]{0,31}$`, único e diferente de `group`, que é o valor do nó `group` com o id do grupo. `type` é `number`, `color`, `char` ou `layer`. `default` do tipo, como em `values`, e proibido em `layer`. Sem `default`: `0`, `#ffffff` ou `" "`. |
| `outputs` | 1 a 8 de `{ name, type }`, com as mesmas regras de nome e tipo. O nome `group` só é reservado nas entradas. |
| `nodes`, `edges` | As regras do grafo, com 1 a 256 nós, sem `output` nem `scene`, com exatamente um `groupInput` e um `groupOutput`. |

| Tipo | Entradas e valores | Saídas | Resultado |
| --- | --- | --- | --- |
| `groupInput` | nenhum | as `inputs` do grupo | Só dentro de um grupo. O valor que chega na entrada do nó `group` |
| `groupOutput` | as `outputs` do grupo | nenhuma | Só dentro de um grupo. Entrada sem ligação dá o padrão do tipo, e `layer` não desenha nada |
| `group` | valor `group`: id de um grupo; as `inputs` do grupo | as `outputs` do grupo | O grupo, como se seus nós estivessem no lugar do nó. Entrada sem ligação usa `values` do nó, depois o `default` do grupo |

- Um grupo não pode usar a si mesmo, direta ou indiretamente. Grupos dentro de grupos vão até 4 níveis.
- Com os grupos expandidos, o grafo tem até 2048 nós e até 2048 usos de grupo, contando os usos dentro de outros grupos.
- A taxa é calculada depois de expandir: uma saída do grupo é por célula se depende de algo por célula, inclusive de uma entrada ligada a um valor por célula.
- Erros dentro de um grupo dizem o grupo, o nó e a porta. Um grupo que não é usado é validado e não gera código.
- Expandir é determinístico. O `main.js` é o mesmo de um grafo com os nós copiados no lugar.

### Limites

| Situação | Comportamento |
| --- | --- |
| `graph.json` acima de 256 KB | Recusado na importação |
| Schema inválido | Recusado na importação, com o caminho do campo |
| Tipo de porta errado, ciclo, parâmetro inexistente, sprite inexistente, taxa errada | O pacote é aceito; o editor mostra o erro no nó e o `main.js` do pacote continua rodando |
| Cena que, ao seguir as ligações de `stack` e `scene`, desenharia mais de 1024 camadas (a mesma camada ligada em várias entradas conta cada vez) | Erro de compilação no nó `scene`; o pacote é aceito como no caso acima |

## Exemplos

### Modo célula: plasma

`manifest.json`:

```json
{
  "apiVersion": 1,
  "id": "plasma",
  "name": "Plasma",
  "version": "1.0.0",
  "author": "Oleh Wallpapers",
  "params": {
    "speed": { "type": "number", "label": "Velocidade", "min": 0.1, "max": 3, "step": 0.1, "default": 1 },
    "scale": { "type": "number", "label": "Escala", "min": 0.02, "max": 0.3, "step": 0.01, "default": 0.1 }
  }
}
```

`main.js`:

```js
const RAMP = " .:-=+*#%@";

export function main(cell, ctx) {
  const t = ctx.time * ctx.params.speed;
  const s = ctx.params.scale;
  const x = cell.x * s;
  const y = (cell.y * s) / ctx.aspect;
  const v = Math.sin(x + t) + Math.sin(y - t * 0.7) + Math.sin((x + y) * 0.5 + t * 0.5);
  const n = (v + 3) / 6;
  return {
    char: RAMP[Math.round(n * (RAMP.length - 1))],
    fg: ctx.hsl(200 + n * 160, 0.7, 0.3 + n * 0.4),
  };
}
```

### Modo grade: chuva

`manifest.json`:

```json
{
  "apiVersion": 1,
  "id": "rain",
  "name": "Rain",
  "version": "1.0.0",
  "author": "Oleh Wallpapers",
  "render": { "background": "#05070a" },
  "params": {
    "speed": { "type": "number", "label": "Velocidade", "min": 0.2, "max": 4, "step": 0.1, "default": 1 },
    "tint": { "type": "color", "label": "Cor", "default": "#7fd4ff" }
  }
}
```

`main.js`:

```js
const TRAIL = 8;

export function setup(ctx) {
  return {
    heads: Array.from({ length: ctx.cols }, () => ctx.random() * ctx.rows),
    speeds: Array.from({ length: ctx.cols }, () => 10 + ctx.random() * 20),
  };
}

export function frame(ctx, state, grid) {
  const r = (ctx.params.tint >> 16) & 255;
  const g = (ctx.params.tint >> 8) & 255;
  const b = ctx.params.tint & 255;

  for (let x = 0; x < ctx.cols; x++) {
    state.heads[x] += state.speeds[x] * ctx.params.speed * ctx.dt;
    if (state.heads[x] - TRAIL > ctx.rows) state.heads[x] = 0;

    const head = Math.floor(state.heads[x]);
    for (let i = 0; i < TRAIL; i++) {
      const fade = 1 - i / TRAIL;
      grid.set(x, head - i, i === 0 ? "│" : "╎", ctx.rgb(r * fade, g * fade, b * fade));
    }
  }
}
```

## Versionamento

- `apiVersion` muda só com quebra de compatibilidade. Wallpapers `apiVersion: 1` continuam rodando enquanto o app suportar a v1.
- Adições compatíveis (campo novo em `ctx`, tipo novo de parâmetro) são versões menores da spec: 1.1, 1.2. O manifest continua com `apiVersion: 1`. O wallpaper que usa algo novo deve checar se existe antes de usar.
- Cada versão menor ganha uma linha no [Histórico](#histórico).

## Planejado (API 1.3)

Ainda não implementado. Está aqui para que o design da 1.0 não feche a porta.

```ts
ctx.input.mouse?: { x: number; y: number; inside: boolean; down: boolean }
ctx.input.audio?: { level: number; bands: Float32Array; beat: boolean }
ctx.noise?: { perlin2(x: number, y: number): number; perlin3(x: number, y: number, z: number): number }
```

- `mouse.x` e `mouse.y` em coordenadas de célula (float). No desktop, vem de polling do cursor global feito no Rust, já que a janela atrás dos ícones não recebe eventos.
- `audio.level` de 0 a 1; `bands` com 32 bandas logarítmicas de 0 a 1; `beat` verdadeiro no frame de um pico. No desktop, vem de captura loopback WASAPI do áudio do sistema.
- O manifest vai declarar o que usa, por exemplo `"inputs": ["mouse", "audio"]`, para o app só ativar a captura quando necessário.

## Histórico

| Versão | Mudança |
| --- | --- |
| 1.0 | Versão inicial |
| 1.1 | `graph.json` opcional: wallpaper como grafo de nós, compilado para `main.js` em modo célula (ADR 0010) |
| 1.2 | Sprites coloridos no pacote (`sprites/`, `ctx.sprites`, `grid.sprite`), `render.glow`, e grafo de cena com camadas, movimento, partículas, taxa por porta e grupos (`graphVersion: 2`) (ADR 0011) |
