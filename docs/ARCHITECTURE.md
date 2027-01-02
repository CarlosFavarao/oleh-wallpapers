# Arquitetura

Como as peças do Oleh Wallpapers se encaixam. O contrato com os wallpapers está em [`wallpaper-api.md`](wallpaper-api.md). O porquê de cada escolha está em [`decisions/`](decisions/).

## Visão de cima

```
┌──────────────────────── apps/web (playground) ───────────────────────┐
│  packages/ui: Editor (Monaco) · NodeEditor · ParamsPanel · Library   │
│               · Preview · SpritesPanel                               │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ usa
┌───────────────────────────────▼──────── packages/engine ─────────────┐
│  manifest/   parse + validação (zod)                                  │
│  package/    leitura e escrita de .oleh (zip)                     │
│  graph/      grafo de nós: validação + compilador para main.js       │
│  sprite/     sprites do pacote + conversor de imagem                 │
│  runtime/    Host (thread principal)  ⇄  Worker (código do usuário)   │
│  renderer/   WebGL2: atlas de glyphs + texturas de dados              │
└───────────────────────────────▲──────────────────────────────────────┘
                                │ usa
┌───────────────────────────────┴──────── apps/desktop ────────────────┐
│  Frontend (React): janela de gerenciamento + janela de wallpaper      │
│  src-tauri (Rust): underlay, monitores, biblioteca, energia, tray     │
└──────────────────────────────────────────────────────────────────────┘
```

O engine não conhece React nem Tauri. A UI não conhece Tauri. Só `apps/desktop` fala com o Rust.

## packages/engine

Pacote TypeScript puro, sem framework. Exporta funções e classes pequenas, testáveis em Node com Vitest.

### manifest/

- `parseManifest(json: unknown): Result<Manifest, ManifestError[]>` é a única porta de entrada de um manifest. Usa zod. Erros dizem o caminho do campo e a regra.
- `resolveParams(manifest, overrides)` devolve os valores tipados que vão para `ctx.params` (cores viram `0xRRGGBB`).
- Os tipos `Manifest`, `ParamSpec` e `ParamValues` saem do schema zod com `z.infer`. Não há tipo escrito à mão duplicando o schema.

### package/

- `readPackage(bytes: Uint8Array): Result<WallpaperPackage, PackageError[]>` abre o zip (fflate), aplica as regras de [Pacote .oleh](wallpaper-api.md#pacote-oleh-wallpapers) e chama `parseManifest` e, se houver `graph.json`, `parseGraph`. Erros dos dois arquivos voltam juntos.
- `writePackage(pkg): Result<Uint8Array, PackageError[]>` faz o caminho inverso e recusa o que passa dos limites da spec, com as mesmas mensagens da leitura.
- A leitura descompacta em pedaços e conta os bytes que saem, sem confiar no tamanho declarado no zip. Desiste depois de 3 s. Lê só os cabeçalhos locais e não confere o CRC, porque um arquivo corrompido falha no parse do manifest ou roda com outro conteúdo, sem risco para o app.
- A mesma função serve o playground (upload no navegador) e o desktop (o Rust entrega os bytes).

### graph/

- `parseGraph(json: unknown): Result<Graph, GraphError[]>` valida o schema do `graph.json` na entrada (zod), como o manifest.
- `NODE_CATALOG` descreve cada tipo de nó como dado: entradas, valores, saídas, tipos e padrões. O editor e o compilador leem dele, e a spec é a fonte das fórmulas.
- `validateGraph(graph, manifest, spriteNames)` confere o que o schema não vê: tipos das ligações, ciclos, parâmetros, um `output`. Cada erro diz o nó e a porta.
- `compileGraph(graph, manifest, spriteNames): Result<string, GraphError[]>` gera o `main.js` (modo célula para `output`, modo grade para `scene`). É puro e determinístico. Strings entram só por `JSON.stringify` e ids de nó não viram identificadores (ADR 0010).
- Grafo de cena (`graphVersion: 2`, ADR 0011): uma função pura marca cada valor como por frame ou por célula; `validateGraph` recebe os nomes de sprite do pacote; o compilador gera modo grade, calcula os valores por frame uma vez por frame e expande os grupos antes de gerar. Nos preenchimentos, o que só depende da linha ou da coluna sai do laço de células, e a pintura só é calculada onde a máscara está ligada.

### sprite/

- `parseSprite(name, json): Result<Sprite, SpriteError[]>` valida um `sprites/<nome>.json` na entrada e decodifica para o `Sprite` do Worker (`Uint32Array` de code points, `Int32Array` de cores com `-1` para padrão ou transparente). `encodeSprite` faz o caminho de volta para o `writePackage`.
- `imageToSprite(image, options)` converte pixels RGBA (`{ width, height, data }`) em sprite, sem DOM: modo meio-bloco (`▀`, `fg` no pixel de cima e `bg` no de baixo) ou ASCII por luminância, com transparência pelo alfa. O editor decodifica o PNG com `createImageBitmap` e chama esta função; o PNG não entra no pacote.

### runtime/

Dois lados que conversam por `postMessage`. O protocolo é uma união discriminada de mensagens, validada com zod no lado que recebe. Detalhes do bootstrap e do isolamento na [ADR 0007](decisions/0007-runtime-worker-bootstrap.md).

**Host** (thread principal), classe `WallpaperHost`. Uma instância é um wallpaper rodando: construir carrega, e trocar de wallpaper é `dispose` e uma instância nova.

- Cria o Worker de um blob que importa o script do runtime, e envia o `main.js` do usuário como texto. O Worker importa o texto via `URL.createObjectURL` + `import()`.
- Agenda frames com `requestAnimationFrame` limitado ao `fps` do manifest. Não pede frame novo enquanto o anterior não voltou.
- Cada pedido de frame leva tudo que o frame precisa: tempo decorrido, `aspect`, parâmetros, se deve reiniciar, e os buffers. Mudança de tamanho é só um buffer de outro tamanho.
- Mantém dois conjuntos de buffers (`chars`, `fg`, `bg`) e os alterna com o Worker por transferência. Sem cópia e sem `SharedArrayBuffer`.
- Watchdog: frame sem resposta em 2 s ou carga sem resposta em 10 s encerra o Worker.
- Conta frames seguidos com erro e para no trigésimo.
- Expõe `pause`, `resume`, `resize`, `setParams`, `dispose` e os eventos `onFrame`, `onError`, `onWarning` e `onStopped`.

**Worker** (`runtime/worker.ts`):

- Limpa o escopo global, recebe o módulo, valida os exports e chama `setup`.
- A cada pedido de frame, monta `ctx`, roda `main` por célula ou `frame` uma vez, escreve nos buffers recebidos e os devolve.
- Captura exceções e devolve mensagem e linha. Erro não capturado é cancelado no próprio Worker e vira no máximo 20 avisos, para um loop de erros não inundar a thread principal.
- Troca o `console` por um substituto que para depois de 200 mensagens, porque o navegador guarda tudo que é impresso.
- Ignora mensagens despachadas pelo próprio wallpaper (`isTrusted` falso).
- Implementa `ctx.random` (mulberry32 com semente fixa), `ctx.rgb`, `ctx.hsl`, `ctx.sprites` e o objeto `grid`, com `grid.sprite`. Os sprites chegam na mensagem `load`, validados com schema, e ficam congelados.
- Copia a grade só quando o wallpaper chama `grid.keep()`, porque o buffer vai embora na transferência.

### renderer/

`GlyphRenderer` recebe um `<canvas>` e desenha a grade em WebGL2 numa draw call por frame.

- **Atlas de glyphs:** um canvas 2D offscreen onde cada caractere é rasterizado uma vez com a fonte mono, enviado como textura `R8`. Uma tabela com uma posição por caractere do BMP guarda os slots. Caractere novo entra no próximo slot livre; o atlas dobra de tamanho até 4096 glyphs.
- **Texturas de dados:** a cada frame, os `chars` viram índices de slot (Uint16) e sobem junto com `fg` e `bg` como texturas do tamanho da grade (`R16UI`, `RGBA8`, `RGBA8`).
- **Shader:** um triângulo que cobre a tela. O fragment shader descobre a célula do pixel, lê o slot e as cores e amostra o atlas. Fundo e frente se misturam pela cobertura do glyph.
- Calcula `cols`, `rows` e `aspect` a partir do tamanho do canvas, do `devicePixelRatio` e da `fontSize` (ou `cols` fixo). A grade cobre o canvas inteiro: o tamanho da célula é fracionário, e cada célula começa em um pixel inteiro.
- **Brilho** (`render.glow > 0`, ADR 0011): a grade é desenhada numa textura e os pixels de caractere claros são extraídos. Duas contribuições são somadas à imagem: o halo curto, desfocado em meia resolução em duas passadas com amostras lineares, e o halo largo, uma cadeia de reduções (limiar com joelho suave em 1/4, soma dos níveis de 1/16 para baixo com pesos que caem com a escala). O nível mais grosso da cadeia mede a densidade de luz em volta e atenua o halo largo em texto claro denso, para ele não virar véu. Com `glow: 0` o pipeline é o de antes.
- Recria os recursos quando o contexto WebGL é perdido e restaurado, porque um wallpaper fica aberto por dias.
- `dispose` libera o contexto na hora, sem esperar o GC. Um renderer novo no mesmo canvas pede a restauração e desenha quando o contexto volta.

## packages/ui

Componentes React compartilhados pelo playground e pelo app desktop.

- `theme/`: objetos `Theme` (um por tema), `applyTheme` e a escala compartilhada. Os componentes usam só as variáveis CSS do tema ativo. Regras e tokens em `docs/design.md`, decisão no ADR 0009.

- `Preview`: canvas + `WallpaperHost` + `GlyphRenderer`, com overlay de erro.
- `CodeEditor`: Monaco com os tipos da API (`.d.ts` gerado a partir de `packages/engine`) para autocomplete.
- `NodeEditor`: React Flow sobre o `NODE_CATALOG`, carregado sob demanda. Paleta para adicionar nós e painel de propriedades que faz pelo teclado tudo o que se faz arrastando. Recebe o `Graph`, o manifest, os erros de validação e os sprites do pacote, e devolve o grafo editado; não compila nem roda nada. Em grafos de cena, cria grupos a partir da seleção e navega para dentro deles com uma trilha; tem histórico de desfazer próprio.
- `ParamsPanel`: gerado do `params` do manifest. Um controle por tipo.
- `SpritesPanel`: importa PNG (decodificado com `createImageBitmap` e convertido por `imageToSprite`), mostra a prévia, nomeia, renomeia e apaga com desfazer, e recusa o que passa dos limites do pacote.
- `primitives/`: botões, campos, abas e demais peças compartilhadas, sobre os tokens do tema.
- `Library`: grade de cards com preview, importar, exportar, duplicar, remover. A miniatura é o `preview.webp` do pacote; sem ele, `render-thumbnail.ts` roda o pacote num `WallpaperHost` (o mesmo Worker do preview) numa grade 16:9 pequena, captura o quadro de 4 s com o `GlyphRenderer` numa canvas fora da tela e codifica em WebP. A miniatura de texto fica só enquanto a imagem não existe ou sem WebGL.
- `Studio` (subpath `@oleh-wallpapers/ui/studio`): a tela inteira do playground, com biblioteca, preview, editores, miniaturas e os wallpapers da vitrine. `bootStudio(createStore)` recebe a fábrica do `LibraryStore` e cai para o store em memória se o persistente falhar. O web e a janela de gerenciamento do desktop montam o mesmo `Studio`. Fica fora do barrel raiz para não pesar no bundle de quem só usa o `Preview`.
- Persistência fica fora: os componentes recebem um adaptador (`LibraryStore`) que o web implementa com IndexedDB e o desktop com comandos Tauri.

## apps/web

Vite + React. Monta o `Studio` de `packages/ui` com o `LibraryStore` de IndexedDB; os wallpapers de `packages/wallpapers` vêm pré-carregados pelo `Studio`. Build estático publicado no GitHub Pages pelo CI (`.github/workflows/pages.yml`, base `/oleh-wallpapers/`). O Pages não manda cabeçalhos, então a CSP vai num `<meta>` inserido no build (`apps/web/csp.ts`): `connect-src 'none'`, herdada pelo Worker de blob do runtime (ADR 0007). O Monaco carrega só na primeira intenção de editar; até lá o editor mostra uma superfície estática igual. Um wallpaper de nós guarda o `graph.json` no rascunho e no `LibraryStore`, e os sprites do pacote vão junto, validados de novo com `parseSprite` ao ler do IndexedDB. O "+" oferece os modelos Nodes, Scene, Cell mode e Grid mode; cada edição no `NodeEditor` passa por `validateGraph` e `compileGraph` na thread principal (só gera texto, não executa), e o `main.js` gerado vai para o runtime como qualquer outro. O React Flow vem num chunk próprio, carregado só quando a aba Nodes abre. O `thumbnail-scheduler.ts` do `Studio` gera as miniaturas em tempo ocioso, uma por vez e com um contexto WebGL reaproveitado, de novo quando o código, o grafo ou os parâmetros salvos mudam; o export leva a miniatura gerada.

## apps/desktop

Tauri 2. Dois tipos de janela, um build do Vite com duas entradas.

| Janela | Label | Entrada | Papel |
| --- | --- | --- | --- |
| Gerenciamento | `main` | `index.html` | Biblioteca, editor, configurações. Janela normal. |
| Wallpaper | `wallpaper-primary` (depois `wallpaper-<monitor>`) | `wallpaper.html` | Só o `Preview` em tela cheia, sem UI e sem a sobreposição de erro, importado por `@oleh-wallpapers/ui/preview` para não carregar Studio, Monaco nem React Flow. Presa atrás dos ícones. Nenhum setter de janela do Tauri nela depois de presa: o tao esconde a janela e tira o `WS_CHILD`. |

### src-tauri (Rust)

| Módulo | Responsabilidade |
| --- | --- |
| `underlay` | Prende uma janela atrás dos ícones, com implementação própria sobre o crate `windows` (ADR 0005): mensagem `0x052C` para `Progman`, localizar a `WorkerW` (filha de `Progman` no 24H2, irmã do `SHELLDLL_DefView` antes), `SetParent`, mostrar sem ativar. Reanexa ao receber `TaskbarCreated`. |
| `monitors` | Lista monitores, cria e posiciona uma janela de wallpaper por monitor, reage a mudanças de tela. |
| `library` | Pasta de dados do app (`%APPDATA%\io.github.carlosfavarao.oleh-wallpapers`), `wallpapers\<id>\package.oleh` (o mesmo zip do export) e `entry.json` (`origin`, `updatedAt`). Comandos `library_list`, `library_read` (bytes crus), `library_write` (corpo cru, metadados em cabeçalhos, gravação atômica) e `library_remove`, só para a janela `main` (app manifest no `build.rs`). Confere o id e as regras do zip de `unpack.ts`, inclusive cabeçalhos locais contra o diretório central, antes de gravar e antes de entregar; o frontend roda `readPackage` em tudo que recebe. |
| `power` | Detecta app em tela cheia (`SHQueryUserNotificationState`) e bateria (`GetSystemPowerStatus`); emite eventos de pausa e retomada. |
| `settings` | `settings.json` na pasta de dados, por `tauri-plugin-store`: `{ active: { primary: { id, params } \| null } }`. O Rust valida o que lê do disco (id, params planos de primitivos até 64 KB); lixo vira "nenhum ativo". Comandos `set_active_wallpaper` e `clear_active_wallpaper` (só `main`, síncronos na thread principal e sob uma trava comum com os ganchos da `library`, para a última chamada vencer), `get_active_wallpaper` e `read_active_package` (só `wallpaper-*`; só o pacote ativo) e `report_wallpaper_stopped` (só `wallpaper-*`; id validado, mensagem cortada em 1024 caracteres, evento fixo `wallpaper:stopped` para a `main`). Gravar ou remover o id ativo emite `wallpaper:changed` (`{ revision }`); remover limpa o ativo antes. Fps e fonte entram no M7. |
| `tray` | Ícone na bandeja: pausar, trocar wallpaper, abrir, sair. |

### Segurança da janela de wallpaper

- CSP: `default-src 'self'; script-src 'self' blob:; worker-src blob:; connect-src 'none'; img-src 'self' data: blob:`. Workers criados de blob herdam a CSP, então o código do usuário fica sem rede. A limpeza do escopo não alcança o `import()` de uma URL externa, então só a CSP segura esse caminho.
- A CSP fica no `<meta>` do `wallpaper.html`. No dev, um plugin do Vite acrescenta um nonce por execução para o React Refresh; o HTML versionado e o build mantêm a política acima, conferida por teste. Com `connect-src 'none'`, o IPC da página cai no `postMessage` e os bytes crus chegam como array JSON; a página aceita `ArrayBuffer` e `number[]`.
- Capabilities do Tauri (app manifest no `build.rs`): a janela de wallpaper só tem `get_active_wallpaper`, `read_active_package`, `report_wallpaper_stopped`, `listen` e `unlisten`. Nada de `emit`, store, filesystem, shell ou dialog. Testes de ACL com `tauri::test` nos dois sentidos.
- O código do usuário nunca roda na janela de gerenciamento fora do `Preview`, que também usa Worker.

### Fluxo: aplicar um wallpaper

1. Na janela de gerenciamento, o usuário escolhe um wallpaper (um monitor por enquanto; vários no M7).
2. O frontend chama `set_active_wallpaper({ id, params })`.
3. O Rust confere que o id existe na `library`, grava em `settings`, recria a janela de wallpaper se ela sumiu e emite `wallpaper:changed` para `wallpaper-primary`.
4. A janela de wallpaper chama `get_active_wallpaper`. Se o id ou o `updatedAt` mudou, chama `read_active_package` e passa os bytes por `readPackage`; se só os parâmetros mudaram, aplica sem recarregar.
5. Se o `Preview` para (30 quadros seguidos com erro), a janela chama `report_wallpaper_stopped`, e a `main` recebe `wallpaper:stopped`.

### Fluxo: pausar em tela cheia

1. `power` faz polling a cada 2 s (barato) e emite `power:pause` ou `power:resume` quando o estado muda.
2. As janelas de wallpaper chamam `host.pause()` / `host.resume()`. Pausado, não há frame agendado: zero CPU no Worker.

## Testes

| Camada | Como |
| --- | --- |
| `manifest`, `package` | Vitest, casos válidos e inválidos por regra da spec |
| `runtime` | Lógica do Worker em Node; Host, isolamento e watchdog com Worker real no navegador ([ADR 0008](decisions/0008-engine-tests-in-real-browser.md)) |
| `renderer` | Cálculo de grade e atlas em unidade; pixels lidos no navegador; visual conferido no playground |
| `ui` | Testes de comportamento do `ParamsPanel` e da `Library` com Testing Library |
| `desktop` | `cargo test` para `library` (zip) e `settings`; verificação manual no Windows guiada pelo checklist do marco |

## Ferramentas

- `pnpm bench`: mede p50 e p95 do tempo de frame de cada wallpaper da vitrine em grade 1080p e 4K, no Edge sem janela (Playwright). Orçamento: p95 abaixo de 8 ms em 1080p.
- `pnpm --filter @oleh-wallpapers/wallpapers thumbnails`: gera o `preview.webp` dos wallpapers do repositório que mudaram (`--all` gera todos); `previews.json` guarda a impressão digital do conteúdo, e um teste falha se uma miniatura ficou para trás.

pnpm workspaces · TypeScript strict · Vite · Vitest · Biome (lint + format) · Rust stable MSVC · clippy com `-D warnings` · lefthook + commitlint · GitHub Actions (`ubuntu-latest` para TS, `windows-latest` para build do Tauri).
