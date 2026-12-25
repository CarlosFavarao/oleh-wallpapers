# Design da interface

Direção visual do playground e, depois, do app desktop. Aprovada pelo operador em 2026-12-22. Toda thread de interface segue este arquivo. A `/frontend-design` ajuda a executar bem, mas não troca paleta, fontes, densidade nem movimento.

## Direção: Galeria

O wallpaper é a obra, e a interface é a galeria em volta dele: parede escura e quente, a obra emoldurada no centro e uma etiqueta de museu embaixo, com nome, autor e dados. O código e os parâmetros ficam num painel lateral, como a ficha técnica da obra.

![Esboço da Galeria](design/b-galeria.png)

### Princípios

1. **A obra primeiro.** O preview é a maior área da tela, e nada se sobrepõe a ele, a não ser o overlay de erro. Em volta dele, a interface é calma.
2. **Cor só no acento.** A interface é quase monocromática, em marrom quente. O laranja do acento marca o que está ativo, o que é a ação principal e onde está o foco. Cor de verdade, só a do wallpaper.
3. **Tipografia de museu.** Serifada itálica para títulos e nomes de obra, sem serifa para a interface, mono para código e números.
4. **Densidade de ferramenta no painel, respiro na galeria.** O painel lateral é compacto. A área da obra tem margens largas.

## Sistema de temas

A Galeria é o primeiro tema de um sistema que aceita outros. A decisão e as alternativas estão no ADR 0009. Resumo das regras:

- Cada tema é um objeto `Theme` em `packages/ui/src/theme/themes/<id>.ts`. O tipo exige todos os tokens abaixo.
- `applyTheme` escreve os tokens como variáveis CSS no `<html>`, junto com `data-theme` e `color-scheme`.
- **Componentes usam só variáveis.** Nada de cor, fonte, raio ou sombra escritos direto. A exceção é a escala compartilhada (tamanhos, espaços, durações), que não muda entre temas e também vira variável.
- As cores do tema ficam em `#rrggbb`. Transparências saem de `color-mix(in srgb, var(--color-x) 10%, transparent)` no CSS do componente.
- Cada componente marca suas partes com `data-part` (`preview-frame`, `tab`, `param-row`...). É o gancho para o CSS próprio de um tema, com `[data-theme="<id>"] [data-part="..."]`. O componente funciona sem esse CSS.
- Um teste confere o contraste de todos os temas do registro (ver Acessibilidade).
- O wallpaper não segue o tema.

### Tokens de tema

| Variável | Para quê | Galeria |
| --- | --- | --- |
| `--color-bg` | Fundo da página | `#13100c` |
| `--color-surface` | Painel lateral, overlays | `#1b1712` |
| `--color-raised` | Botões, campos, cards | `#241f18` |
| `--color-line` | Divisórias e bordas decorativas (não precisam de contraste) | `#322b22` |
| `--color-line-strong` | Borda de controle que precisa ser vista (3:1) | `#7a6e5d` |
| `--color-text` | Texto principal | `#efe6d6` |
| `--color-text-muted` | Texto secundário, rótulos, números de linha (4,5:1) | `#988b78` |
| `--color-accent` | Ativo, ação principal, foco, marca | `#ff5a36` |
| `--color-on-accent` | Texto sobre o acento | `#1a0d08` |
| `--color-danger` | Erros | `#ff6b81` |
| `--color-success` | "Ao vivo", salvo | `#7bd88f` |
| `--color-stage` | Fundo atrás do canvas, na moldura | `#000000` |
| `--font-display` | Títulos, nome da obra | `"Instrument Serif", Georgia, serif` |
| `--font-body` | Interface | `"Hanken Grotesk", "Segoe UI", sans-serif` |
| `--font-mono` | Código, números, versão | `"Fragment Mono", "Cascadia Mono", monospace` |
| `--radius-control` | Botões e chips | `999px` |
| `--radius-panel` | Cards, caixa de erro, campos | `10px` |
| `--radius-stage` | Moldura do preview | `6px` |
| `--shadow-stage` | Moldura em volta do preview | `0 0 0 1px #000, 0 0 0 10px #0c0a07, 0 0 0 11px #322b22, 0 40px 80px -30px rgb(0 0 0 / 0.8)` |
| `--backdrop` | Fundo completo da página | `radial-gradient(1200px 600px at 30% -10%, rgb(255 90 54 / 0.06), transparent 60%), #13100c` |

As fontes vêm do `@fontsource`, servidas pelo próprio site: a CSP fecha a rede. `loadFonts` do tema importa só os pesos usados:

- Instrument Serif: 400 normal e itálico;
- Hanken Grotesk: 400, 500 e 600;
- Fragment Mono: 400.

### Cores de sintaxe do editor

O tema do Monaco é derivado do objeto `Theme`:

- o fundo do editor é `surface`;
- os números de linha usam `text-muted`, e o da linha ativa usa `text`;
- a seleção é o acento a 25%;
- a linha com erro tem fundo `danger` a 10%.

| Token | Galeria |
| --- | --- |
| `keyword` | `#ff8f6b` |
| `string` | `#c3e88d` |
| `number` | `#f2c879` |
| `type` (objetos, `ctx`, `grid`) | `#9cc4ff` |
| `function` | `#fff3e0` |
| `comment` | `#988b78`, itálico |
| `plain` | `#efe6d6` |

## Escala compartilhada

Estes valores não mudam entre temas e ficam como variáveis em `packages/ui/src/theme/scale.css`.

**Texto:**

| Variável | Tamanho | Uso |
| --- | --- | --- |
| `--text-xs` | 11px | Rótulos em caixa alta, com `letter-spacing: 0.08em` |
| `--text-sm` | 13px | Botões e controles |
| `--text-md` | 14px | Corpo |
| `--text-code` | 12.5px | Código, com altura de linha 1.65 |
| `--text-lg` | 20px | Títulos de seção, em display itálico |
| `--text-xl` | 22px | Nome da obra na etiqueta |
| `--text-display` | 46px | Título da página |

O corpo usa altura de linha 1.5.

**Espaço:** base de 4px. Valores de `--space-1` a `--space-10`: 4, 8, 12, 16, 20, 24, 28, 32, 40, 48 px.

**Movimento:**

- `--motion-fast` (120ms) para hover e foco;
- `--motion-base` (200ms) para abas e painéis;
- curva `cubic-bezier(0.2, 0, 0, 1)` em `--ease`.

Com `prefers-reduced-motion: reduce`, as durações vão a 0. O wallpaper continua rodando, porque é o conteúdo.

## Layout de referência

Três colunas em tela cheia, sem rolagem da página:

1. **Trilho da biblioteca**, com 72px:
   - a marca (letra em display itálico, cor do acento);
   - miniaturas de 44px;
   - o botão de novo wallpaper, com borda tracejada em `line-strong`.

   A miniatura ativa tem contorno do acento com afastamento de 3px. A `Library` completa abre como painel sobre a galeria.
2. **Galeria**, que ocupa o resto da largura:
   - no topo, o título em display e a versão em mono;
   - as ações ficam à direita, com Exportar como botão primário;
   - no meio, a moldura (`--shadow-stage`, `--color-stage`);
   - embaixo, a etiqueta: o nome da obra em display itálico, fatos em rótulo caixa alta mais valor, e o indicador "ao vivo" com o fps.
3. **Painel**, com 480px e fundo `surface`:
   - abas Código e Manifest;
   - o editor;
   - a caixa de erro, quando houver;
   - os parâmetros, com um título em display itálico.

Abaixo de 1100px de largura, o painel vira uma gaveta sobre a galeria. A tela cheia mostra só a moldura, sem a borda externa, e sai com `Esc`.

## Componentes

| Peça | Como é |
| --- | --- |
| Botão | Pílula, fundo `raised`, borda `line`, texto `text-sm` peso 500. No hover, a borda vira `line-strong` |
| Botão primário | Fundo `accent`, texto `on-accent`. Um por área |
| Aba | Texto `text-muted`. A aba ativa fica em `text`, com um sublinhado de 2px do acento |
| Chip (select) | Pílula com borda `line`. O chip ativo tem borda e texto `text` |
| Slider (number) | Trilho de 4px em `line`, com o preenchimento no acento e o botão de 14px em `text`. O valor aparece em mono, alinhado à direita |
| Cor | Amostra redonda de 22px, mais o hex em mono |
| Booleano | Interruptor: trilho em `line`, preenchido com o acento quando ligado, botão em `text` |
| Caixa de erro | Fundo `danger` a 10% e borda `danger` a 35%. Mostra o tipo em `danger`, peso 600, a mensagem e a linha. Clicar leva o editor à linha |
| Campo de texto | Fundo `raised`, borda `line-strong`, `radius-panel` |
| Foco | `outline: 2px solid var(--color-accent)`, `outline-offset: 2px`, só em `:focus-visible`. Exceção: onde o acento já marca o item ativo (miniaturas do trilho), o foco usa `--color-text`, para ativo e focado nunca se confundirem; ativo e focado juntos mostram o acento por dentro e o creme por fora (M2-13) |

## Editor de nós

Entra no M3 (ADR 0010). Segue os tokens e componentes acima; o que é próprio dele está aqui.

**Lugar no layout.** Um wallpaper de nós ganha a aba Nodes no painel, antes de Code e Manifest. Com Nodes ativa, o painel alarga para `clamp(480px, 55vw, 960px)` com `--motion-base`, e a moldura encolhe mas continua ao vivo. Dentro do painel, de cima para baixo: a tela de nós, com no mínimo 60% da altura útil do painel e todo o espaço que sobrar; abaixo dela, numa área com rolagem própria, as propriedades do nó selecionado e os parâmetros, em seção recolhível aberta por padrão. Abaixo de 1100px a gaveta ocupa a largura toda. A aba Code de um wallpaper de nós mostra o código gerado, só leitura, com a ação "Convert to code".

| Peça | Como é |
| --- | --- |
| Tela | Fundo `bg` com grade de pontos em `line` a cada 24px. Sem minimapa. Zoom de 25% a 200% |
| Nó | Card em `raised`, borda `line`, `radius-panel`, largura de 184px. Título em `text-sm` peso 500, fonte do corpo. Valores sem ligação aparecem dentro do nó em mono `text-muted` |
| Nó selecionado | Borda do acento |
| Nó com erro | Borda `danger` e um ponto `danger` no título; a mensagem aparece nas propriedades e no `title` do nó |
| Porta | 10px, preenchida em `text-muted`, em `text` quando ligada. A forma diz o tipo, para não depender de cor: `number` círculo, `color` quadrado, `char` losango. O rótulo da porta fica ao lado, em `text-xs` |
| Ligação | Curva de 1,5px em `line-strong`; selecionada, no acento |
| Paleta | Botão "Add node" no canto da tela e `Shift+A` com a tela focada. Abre uma lista com busca, agrupada por Fontes, Matemática, Cor, Caractere. Enter adiciona no centro da vista |
| Propriedades | Lista compacta das entradas do nó selecionado. Cada entrada tem o valor (campo do tipo certo) e um seletor "Connect from…" com as saídas compatíveis do grafo. É o caminho do teclado para ligar nós |

O `output` não pode ser apagado. Apagar um nó com `Delete` ou `Backspace` vale só com a tela focada.

## Texto

Os textos da interface ficam em inglês, como o código e a API, porque o site é público e serve de portfólio. A capitalização é só a primeira letra maiúscula: "New wallpaper", "Go to line 12". O tom é direto e na segunda pessoa. Mensagens de erro dizem o que aconteceu e o que fazer.

## Acessibilidade

- O teste de contraste do registro exige:
  - 4,5:1 para `text` e `text-muted` sobre `bg`, `surface` e `raised`;
  - 4,5:1 para `on-accent` sobre `accent`;
  - 4,5:1 para `danger` sobre `bg` e `surface`;
  - 4,5:1 para cada cor de sintaxe sobre `surface`;
  - 3:1 para `accent` sobre `bg` e para `line-strong` sobre `raised`.
- `line` é decorativa e nunca separa sozinha duas coisas que o usuário precisa distinguir.
- Todo controle é alcançável pelo teclado e tem rótulo acessível. O slider usa `<input type="range">` estilizado, nunca um `div`.
- Os alvos têm pelo menos 32px de altura.
- O erro do wallpaper é anunciado com `role="alert"`.

## Não fazer

- Cor fora dos tokens, inclusive cinzas "só para este caso".
- Um segundo acento, ou gradientes de interface além do `--backdrop`.
- Sombras em botões e cards. A única sombra é a da moldura.
- Animação de entrada em cada elemento. O que se mexe é o wallpaper.
- Fonte de CDN.

## Temas futuros

Registrados no ROADMAP, em Futuro. Os esboços estão em `docs/design/`, feitos com o mesmo layout. Cada um vira um arquivo de tema, mais o CSS próprio para o que os tokens não cobrem.

| Tema | Ideia | Cores do esboço | Fontes | Além dos tokens |
| --- | --- | --- | --- | --- |
| Fósforo | Terminal âmbar antigo | fundo `#090b09`, painel `#0d100d`, linha `#243024`, texto `#c9d7c3`, secundário `#627660`, acento `#ffb000`, erro `#ff5c4d` | VT323 (display), IBM Plex Mono | Linhas de varredura e brilho do texto, cantos retos |
| Papel | Impressão em risografia, clara | fundo `#f1ece1`, painel `#e8e1d3`, texto `#1c1a17`, secundário `#5b554b`, acento `#2a4dff`, rosa `#ff3e9a`, amarelo `#ffd23c` | Bricolage Grotesque, Spline Sans Mono | Sombra chapada `4px 4px 0` de tinta, cores sem degradê |

As cores dos esboços ainda não passaram pelo teste de contraste. O `secundário` do Fósforo, por exemplo, precisa clarear.

## Referências

- Esboços: `docs/design/a-fosforo.png`, `docs/design/b-galeria.png` e `docs/design/c-papel.png`.
- Sistema de temas do `react-desk`, de um colega do operador: `github.com/lotexiu/ts-monorepo`, pasta `apps/react-desk/src/themes`. Usamos o conceito (tema como dado, variáveis no `<html>`, CSS do tema por atributo), não o visual.
