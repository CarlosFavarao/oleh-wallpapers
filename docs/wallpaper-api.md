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

Nenhum outro arquivo é aceito na v1.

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
| `params` | objeto | Opcional. Até 16 parâmetros. Chaves no formato `^[a-zA-Z][a-zA-Z0-9]{0,31}$`. |

Cores no manifest são strings `#rgb` ou `#rrggbb`.

O usuário pode sobrescrever `fontSize` e `fps` nas configurações do app. O wallpaper nunca deve assumir um tamanho de grade fixo.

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
| `input` | `object` | Reservado para a API 1.1 (mouse e áudio). Na 1.0 é `{}`. Ver [Planejado](#planejado-api-11). |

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
| `keep()` | Não limpa a grade antes do próximo frame (para rastros e efeitos acumulativos) |
| `chars` | `Uint32Array` de tamanho `cols * rows` com code points, índice `y * cols + x` |
| `fg` | `Uint32Array` com cores `0xRRGGBB` |
| `bg` | `Uint32Array` com cores `0xRRGGBB` |

Os arrays servem para simulações pesadas que querem escrever direto na memória. Eles só valem durante a chamada de `frame`. Não guarde referência a eles.

### Caracteres

Qualquer caractere do Plano Multilíngue Básico funciona. O runtime rasteriza cada caractere na primeira vez que ele aparece. A cobertura depende da fonte monoespaçada do sistema (o app usa Cascadia Mono, que vem no Windows 11). Funcionam bem: ASCII imprimível, box drawing (`U+2500` a `U+257F`), block elements (`U+2580` a `U+259F`) e braille (`U+2800` a `U+28FF`). Caracteres largos (CJK, emoji) não são suportados e viram `?`.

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

## Pacote .oleh

Zip com os arquivos da [Visão geral](#visão-geral) na raiz (sem pasta intermediária). Caminhos com `..`, absolutos ou fora da lista são recusados. A importação valida o manifest antes de instalar. Exportar gera o mesmo formato.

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

## Planejado (API 1.1)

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
