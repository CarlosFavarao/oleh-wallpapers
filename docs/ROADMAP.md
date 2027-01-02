# Roadmap

Checklist de progresso do Oleh Wallpapers. **Só o orquestrador edita este arquivo**, normalmente no fim de cada sessão ou ao fechar um PR.

Como usar:

- `[ ]` pendente · `[x]` feito · `[~]` em andamento (branch aberta) · `[-]` descartado (com motivo na linha)
- Cada item que vira código tem a branch entre parênteses quando começa: `(m1/manifest-parser)`.
- Um marco só fecha quando todos os itens de **Verificação** dele estão marcados.

## Estado atual

| | |
| --- | --- |
| **Marco** | M6 · Desktop MVP (o fechamento do M5 espera o roteiro e o benchmark do operador) |
| **Último PR mergeado** | #69 · `feat(desktop): run the active wallpaper in the wallpaper window` |
| **Em andamento** | M6-07 (janela de gerenciamento) |
| **Modo de orquestração** | Automático: orquestrador no Claude Code despacha subagentes e só pergunta o que é crítico (ver `docs/ORCHESTRATION.md`) |
| **Próximo passo** | M6-07, depois o fechamento do M6 (CPU em `docs/benchmarks.md`, roteiro do operador). Quando o operador responder o roteiro do M5, escrever `docs/benchmarks.md` e fechar o M5 |
| **Bloqueios** | nenhum |
| **Atualizado em** | 2027-01-01 |

## Visão dos marcos

| Marco | Entrega | Pode postar? |
| --- | --- | --- |
| M0 · Fundação | Monorepo, tooling, CI, hooks | não |
| M1 · Engine | Formato, runtime em Worker, renderer WebGL2 | não |
| M2 · Playground | Editor web com preview, parâmetros, import/export, online | **sim**, primeiro post |
| M3 · Nós | Editor de nós no playground: wallpaper sem escrever código, com sprites | **sim** |
| M4 · Cenas | Sprites coloridos de PNG, brilho, nós de camada e grupos, cena-demo detalhada | **sim** |
| M5 · Vitrine | Wallpapers bonitos, miniaturas reais, cena no nível das referências, benchmark | **sim** |
| M6 · Desktop MVP | App Tauri com wallpaper atrás dos ícones e biblioteca | sim |
| M7 · Desktop completo | Multi-monitor, pausa, tray, instalador | não |
| M8 · Release 1.0 | Docs de autoria, README em inglês, release | **sim**, post principal |
| Futuro | Mouse, áudio, TS, galeria, conversor de vídeo | conforme sair |

---

## M0 · Fundação

**Objetivo:** repositório pronto para qualquer thread trabalhar sem perguntar nada.

### Repositório e tooling

- [x] `pnpm-workspace.yaml`, `package.json` raiz com scripts `dev:web`, `dev:desktop`, `test`, `check`, `build`
- [x] `tsconfig.base.json` com as flags de `docs/CONVENTIONS.md`
- [x] Biome configurado (lint + format) na raiz
- [x] `.gitattributes` com `* text=auto eol=lf` e `.editorconfig`
- [x] `.gitignore` para Node, Vite, Rust e Tauri
- [x] `LICENSE` MIT com o nome do operador
- [x] lefthook: `pre-commit` (biome check nos arquivos staged) e `commit-msg` (commitlint)
- [x] commitlint com tipos e escopos de `docs/CONVENTIONS.md`
- [x] Skill `frontend-design` instalada no projeto e commitada, depois de o operador ler o `SKILL.md` (comando em `docs/T3-GUIDE.md`)
- [x] Skill `web-design-guidelines` instalada no projeto e commitada do mesmo jeito, para o review de briefs de UI

### Esqueletos

- [x] `packages/engine` com Vitest e um teste trivial passando
- [x] `packages/ui` com React, Vitest e Testing Library
- [x] `packages/wallpapers` vazio, com a estrutura de pastas por wallpaper
- [x] `apps/web` Vite + React importando `packages/ui`, abre página em branco
- [x] `apps/desktop` Tauri 2 criado com `create-tauri-app`, frontend Vite + React, abre janela

### CI

- [x] GitHub Actions: job `check` (biome, tsc, vitest) em `ubuntu-latest`
- [x] Job `desktop` (cargo fmt, clippy, `tauri build`) em `windows-latest`
- [x] Badge de CI no README

### Verificação

- [x] `pnpm install && pnpm check && pnpm test` passa no Windows do operador
- [x] `pnpm dev:web` abre no navegador e `pnpm dev:desktop` abre uma janela, no Windows do operador
- [x] Commit com mensagem fora do padrão é recusado pelo hook
- [x] CI verde em `main`

---

## M1 · Engine

**Objetivo:** `packages/engine` implementa a API v1 inteira e desenha os dois exemplos da spec.

### manifest/

- [x] Schema zod do manifest com todas as regras de `docs/wallpaper-api.md`
- [x] `parseManifest` com erros que dizem caminho do campo e regra
- [x] `resolveParams` (defaults, overrides, cor para `0xRRGGBB`)
- [x] Testes: um caso válido e um inválido por regra da tabela de campos e de tipos de parâmetro

### package/

- [x] `readPackage` com fflate: arquivos permitidos, caminhos seguros, limites de tamanho
- [x] `writePackage`
- [x] Testes: round-trip, zip com `..`, zip com pasta intermediária, arquivo extra, acima do limite

### runtime/

- [x] Protocolo Host ⇄ Worker como união discriminada com schema
- [x] Worker: carrega módulo de blob, valida exports (`main` xor `frame`)
- [x] Worker: ciclo de vida (`setup`, `resize`, parâmetros com e sem `restart`)
- [x] Worker: `ctx` completo (`time`, `dt` limitado, `frame`, `cols`, `rows`, `aspect`, `params`, `random`, `rgb`, `hsl`, `input`)
- [x] Worker: modo célula com objeto `cell` reutilizado e `CellValue` nas três formas
- [x] Worker: objeto `grid` (`set`, `get`, `text`, `fill`, `keep`, arrays)
- [x] Host: scheduler limitado a `fps`, ping-pong de buffers por transferência
- [x] Host: `pause`, `resume`, `resize`, `setParams`, `dispose`
- [x] Erros: exceção com linha, regra dos 30 frames, watchdog de 2 s
- [x] Testes de runtime para cada item acima

### renderer/

- [x] Cálculo de `cols`, `rows`, `aspect` a partir de canvas, DPR, `fontSize` ou `cols` fixo (com testes)
- [x] Atlas de glyphs sob demanda com Cascadia Mono e fallback para `monospace`
- [x] Texturas de dados e shader de tela cheia
- [x] Caracteres largos viram `?`

### Verificação

- [x] `pnpm test` cobre manifest, package e runtime, verde no CI
- [x] Página de demo mínima em `apps/web` desenha o plasma e a chuva da spec, conferida pelo operador
- [x] Wallpaper com `while (true) {}` em `frame` é encerrado pelo watchdog sem travar a página
- [x] Mudar o tamanho da janela recalcula a grade e chama `setup` / `resize`

---

## M2 · Playground

**Objetivo:** um site onde qualquer pessoa escreve um wallpaper, vê ao vivo e exporta.

### packages/ui

- [x] `docs/design.md`: direção visual do app (paleta, tipografia, densidade, movimento, referências), esboçada com `/frontend-design` e aprovada pelo operador antes de qualquer componente
- [x] `Preview` com overlay de erro (mensagem e linha). Limpa o canvas ao trocar de wallpaper, mesmo pausado: a demo do M1 mantém a imagem do anterior
- [x] `GlyphRenderer.dispose` libera o contexto WebGL. Hoje ele fica até o GC, e montar muitos cards seguidos (`Library`) estoura o limite de contextos do navegador
- [x] `writePackage` e `WallpaperPackage.preview` com tipo `Uint8Array<ArrayBuffer>`, para o exportar montar um `Blob` sem cast
- [x] `CodeEditor` com Monaco e tipos da API para autocomplete
- [x] Geração do `.d.ts` da API a partir de `packages/engine`
- [x] `ParamsPanel` gerado do manifest, um controle por tipo
- [x] Editor de manifest (aba JSON com validação ao vivo)
- [x] `Library` com cards, importar `.oleh`, exportar, duplicar, remover. Exportar mostra os erros de limite que `writePackage` devolve
- [x] Interface `LibraryStore`

### apps/web

- [x] Layout: biblioteca, editor + preview lado a lado, painel de parâmetros
- [x] `LibraryStore` em IndexedDB
- [x] Wallpapers de exemplo pré-carregados de `packages/wallpapers`
- [x] Botão "novo wallpaper" com template em modo célula e em modo grade
- [x] Preview em tela cheia
- [x] CSP do site publicado, sem rede para o Worker (ver ADR 0007). Sem ela, `import()` de URL externa vaza dados
- [x] Deploy no GitHub Pages pelo CI a cada merge em `main`

### Verificação

- [x] Operador cria um wallpaper do zero no site publicado, exporta, apaga e importa de volta (roteiro do M2, 2026-12-25)
- [x] Caracteres de desenho de caixa (`─│┌`) emendam entre células, conferido pelo operador (veio do M1; roteiro do M2, 2026-12-25, inclusive em 125 %)
- [x] Erro de sintaxe e exceção em runtime mostram mensagem e linha sem quebrar o editor (site publicado, 2026-12-23: sintaxe com mensagem no preview e marcador do Monaco na linha; runtime com "Go to line")
- [x] Todo brief de UI passou por `/web-design-guidelines` no review, com os achados tratados ou descartados com motivo (passada final na interface inteira em 2026-12-23; achados corrigidos no M2-13, os descartados estão em "Fora do escopo" do brief e nas dívidas do plano)
- [x] Lighthouse de performance ≥ 90 na página inicial (site publicado, 2026-12-23: mobile 99, desktop 100)
- [x] GIF de 10 s do playground gravado para o post (rascunho do orquestrador aprovado pelo operador em 2026-12-25)

---

## M3 · Nós

**Objetivo:** quem não programa monta um wallpaper ligando nós no playground, vê ao vivo e exporta. O código continua como modo avançado (ADR 0010).

### packages/engine

- [x] Schema e validação do `graph.json` (catálogo de nós, tipos de porta, ciclos, parâmetros), com erro por nó e porta
- [x] `readPackage` e `writePackage` com `graph.json` opcional
- [x] Compilador do grafo para `main.js` em modo célula, determinístico, com testes de injeção
- [x] Ruído e sprite iguais à spec, com testes de valores fixos

### packages/ui

- [x] `NodeEditor` com React Flow, carregado sob demanda, no tema Galeria
- [x] Paleta para adicionar nós, com busca
- [x] Painel de propriedades que edita valores e faz ligações pelo teclado
- [x] Erro de validação marcado no nó

### apps/web

- [x] Wallpaper de nós no playground: abas Nós e Código, código gerado só leitura, preview ao vivo
- [x] "+" com modelo de nós
- [x] Exportar e importar com `graph.json`; na importação, `main.js` regerado do grafo
- [x] "Converter para código", com desfazer
- [x] Exemplo de nós com sprites (aquário: água, peixes e algas)

### Verificação

- [x] O compilador gera, a partir de um grafo, um wallpaper que desenha igual ao código escrito à mão (teste no navegador)
- [x] Lighthouse de performance ≥ 90 na página inicial continua valendo
- [x] Todo brief de UI passou por `/web-design-guidelines` no review
- [x] Operador monta um wallpaper só com nós no site publicado, sem tocar em código, exporta e importa de volta
- [x] Operador liga nós só com o teclado

---

## M4 · Cenas

**Objetivo:** montar uma cena (fundo, peixes nadando, bolhas, luz) com poucos nós, e chegar perto do detalhe das referências (ascii-lab, leo.code.art) rodando ao vivo (ADR 0011, spec 1.2).

### packages/engine

- [x] Sprites no pacote: schema de `sprites/<nome>.json`, `readPackage` e `writePackage`, `ctx.sprites` e `grid.sprite` no runtime
- [x] Conversor de imagem para sprite, puro: modo meio-bloco (`▀`, duas cores por célula) e modo ASCII por luminância, com transparência
- [x] Brilho no renderer (`render.glow`), com custo medido em 1080p e 4K
- [x] Grafo de cena (`graphVersion: 2`): taxa por porta, camadas, movimento e partículas, compilados para modo grade com o que é por frame calculado uma vez por frame
- [x] Grupos de nós: schema, validação com erro dentro do grupo e expansão no compilador

### packages/ui e apps/web

- [x] Painel de sprites no playground: importar PNG, escolher largura e modo, ver a prévia, nomear, apagar
- [x] Editor de nós com camadas (porta `layer`), seletor de sprite, erro de taxa e grupos (criar da seleção, entrar e sair)
- [x] "+" com modelo de cena

### packages/wallpapers

- [x] Aquário refeito como cena, com até 25 nós visíveis e sprites coloridos
- [x] Cena-demo original em código, com fonte de 8 px, sprites e brilho, no nível de detalhe das referências

### Verificação

- [x] O compilador de cena gera, para o mesmo grafo, o mesmo desenho que um `main.js` de modo grade escrito à mão (teste no navegador)
- [x] Aquário e cena-demo a 30 fps em 1080p com fonte de 8 px, com p95 medido (Aquário 13,9 ms, Lighthouse 4,6 ms de p95 em 409×116)
- [x] Lighthouse de performance ≥ 90 na página inicial continua valendo (2026-12-26: mobile 94, desktop 95)
- [x] Todo brief de UI passou por `/web-design-guidelines` no review
- [x] Operador monta uma cena com um PNG importado, um sprite que nada e partículas, só com nós
- [x] Operador compara a cena-demo com as referências e aprova o nível de detalhe (2026-12-27: "estamos indo no caminho certo")

---

## M5 · Vitrine

**Objetivo:** wallpapers que dão vontade de usar e provam que a API aguenta cenas complexas.

### Biblioteca

- [x] Miniaturas que identificam o wallpaper (#57). Hoje, sem `preview.webp` no pacote, a miniatura do trilho e da galeria é ruído gerado do id (`text-thumbnail.ts`), e não dá para saber qual wallpaper é qual (operador, 2026-12-27). Gerar a miniatura de um quadro real do wallpaper e mandar `preview.webp` nos wallpapers do repositório

### Wallpapers

- [x] Plasma (modo célula): Braille Plasma (#59)
- [x] Rain (modo grade): Night Rain (#61)
- [x] Starfield com profundidade (modo grade) (#61)
- [x] Ondas / campo de fluxo com braille (modo célula): Braille Flow Field (#59)
- [x] Relógio grande em ASCII (modo grade, usa `Date`) (#58)
- [x] Cena original no nível de detalhe das referências (ASCII Lab): Lâmpada de lava (#62); a comparação lado a lado fica para o roteiro do fechamento. Não é port: o objetivo é que a API permita fazer arte semelhante (operador, 2026-12-27). Um spike aponta o que falta antes

### Performance

- [x] Benchmark reproduzível: script que mede tempo de frame p50/p95 de cada wallpaper em grade 1080p e 4K (`pnpm bench`, #55)
- [ ] Orçamento: p95 abaixo de 8 ms em 1080p para todos os wallpapers da vitrine, medido no PC do operador. Primeira medida (M5-02, máquina carregada): o Aquário fica em 11 a 12 ms. Depois do M5-10 (#64), todos ficam abaixo de 8 ms na máquina de desenvolvimento (Aquário 7,2 a 8,0 ms com a máquina carregada, p50 de 6,2 ms); falta a medida no PC do operador
- [x] Brilho com halo largo: bloom em várias escalas no renderer (#63)
- [ ] Resultado registrado em `docs/benchmarks.md` com máquina, método e números
- [x] Página inicial volta a Lighthouse mobile ≥ 97 e desktop ≥ 98 (dívida do M4: TBT do bundle e CLS do rodapé da galeria). No site publicado depois do #56, mediana de 3: mobile 100 (97 a 100), desktop 100, CLS 0,0025. Depois do M5-01 (#57): mobile 100 (99 a 100), desktop 100, CLS 0,0025

### Verificação

- [ ] Todos os wallpapers rodam no playground sem aviso no console
- [ ] A cena original fica no patamar das referências, lado a lado (operador)
- [ ] Orçamento de performance cumprido

---

## M6 · Desktop MVP

**Objetivo:** o operador usa o Oleh Wallpapers como wallpaper de verdade no próprio PC.

### Spike

- [x] Spike do underlay com `tauri-plugin-desktop-underlay` no Windows do operador: janela atrás dos ícones, ícones clicáveis, sobrevive a Win+D (`docs/plans/M6-01-spike.md`; reiniciar o Explorer fica para o roteiro)
- [x] Decisão registrada: implementação própria (ADR 0005)

### App

- [x] Duas entradas no mesmo frontend: `index.html` (gerenciamento) e `wallpaper.html` (wallpaper, com a CSP estrita em `<meta>`) (#68)
- [x] Módulo `underlay` próprio (#68)
- [ ] Módulo `library`: pasta em `%APPDATA%`, importar, exportar, listar, remover, checagens do zip. Comandos e checagens no #67; importar e exportar pela tela no M6-07
- [x] Módulo `settings` com `tauri-plugin-store` (#69)
- [x] Comandos `set_active_wallpaper`, `get_active_wallpaper` e evento `wallpaper:changed` (#69)
- [x] CSP e capabilities da janela de wallpaper conforme `docs/ARCHITECTURE.md` (#69)
- [ ] Janela de gerenciamento reaproveitando `packages/ui` com `LibraryStore` via Tauri
- [ ] Wallpapers da vitrine instalados na primeira execução
- [x] `GlyphRenderer` criado sobre um contexto já perdido volta quando o contexto volta. Hoje fica parado até trocar de wallpaper, e a janela de wallpaper fica aberta por dias
- [x] Levar a janela para um monitor com outra escala recalcula a grade (`ResizeObserver` com `device-pixel-content-box`, mais `matchMedia` para a tela cheia) (#66). A troca de escala do Windows fica no roteiro

### Verificação

- [ ] Operador aplica um wallpaper, troca de wallpaper e ajusta parâmetros, tudo refletindo ao vivo no desktop
- [ ] Ícones do desktop continuam clicáveis e arrastáveis
- [ ] Reiniciar o Explorer (`taskkill /f /im explorer.exe` e reabrir) reanexa o wallpaper
- [ ] Wallpaper com `fetch` não consegue acessar a rede (conferido no devtools da janela)
- [ ] Uso de CPU com Plasma em 1080p 30 fps anotado em `docs/benchmarks.md`

---

## M7 · Desktop completo

**Objetivo:** o app se comporta como um app de wallpaper maduro.

- [ ] Módulo `monitors`: uma janela por monitor, wallpaper por monitor, reação a conectar e desconectar tela
- [ ] Módulo `power`: pausa com app em tela cheia e, opcionalmente, na bateria
- [ ] Tray: pausar, trocar wallpaper, abrir, sair
- [ ] Iniciar com o Windows (`tauri-plugin-autostart`), desligado por padrão
- [ ] Associação do `.oleh`: duplo clique abre o app e importa
- [ ] Configurações: fps máximo global, fonte, pausar na bateria
- [ ] Instalador NSIS gerado pelo CI e anexado à release

### Verificação

- [ ] Com um jogo ou vídeo em tela cheia, CPU do Worker vai a zero e volta ao sair
- [ ] Dois monitores com wallpapers diferentes, conferido pelo operador (se tiver dois monitores; senão, `[-]` com motivo)
- [ ] Instalar pelo instalador numa conta limpa do Windows funciona do zero

---

## M8 · Release 1.0

- [ ] `docs/authoring.md`: guia de criação de wallpapers com tutorial passo a passo
- [ ] README em inglês com GIFs, link do playground e download do instalador
- [ ] Página "sobre" no playground com link para o repositório
- [ ] `CHANGELOG.md` e tag `v1.0.0`
- [ ] Release no GitHub com instalador
- [ ] Post com vídeo do desktop rodando

- [ ] Ao fechar: avisar o operador da revisão do sistema de criação pedida em Futuro › Autoria

### Verificação

- [ ] Uma pessoa que não é o operador instala, cria um wallpaper e importa um `.oleh` seguindo só a documentação

---

## Futuro

Ideias priorizadas, sem compromisso de ordem. Cada uma vira marco próprio quando começar, com ADR quando mexer na spec.

### Interação (API 1.3)

- [ ] **Mouse:** `ctx.input.mouse` conforme a seção Planejado da spec. Web: eventos do canvas. Desktop: polling de `GetCursorPos` no Rust no ritmo do fps, enviado à janela de wallpaper só quando o manifest declara `"inputs": ["mouse"]`
- [ ] **Clique:** `mouse.down` no desktop via polling do estado do botão, sem hook global
- [ ] Wallpaper de exemplo que reage ao mouse (ex.: partículas que fogem do cursor)

### Áudio (API 1.3)

- [ ] **Captura:** loopback WASAPI do áudio do sistema no Rust (`cpal`), só quando o manifest declara `"inputs": ["audio"]`
- [ ] **Análise:** FFT (`realfft`), 32 bandas logarítmicas, nível e detecção de batida, enviados por evento a 30–60 Hz
- [ ] **Web:** mesma API via Web Audio com microfone ou aba compartilhada
- [ ] Wallpaper de exemplo: visualizador de espectro em ASCII

### Autoria

- [ ] **Revisar todo o sistema de criação de wallpapers (pedido do operador, 2026-12-27). Avisar o operador ao fechar o M8.** Se o projeto for distribuído, outras pessoas vão querer criar wallpapers, e criar tem que ser o mais fácil possível. Os nós melhoraram, mas ainda são difíceis de entender. A ideia: um editor de manipulação direta, em que a pessoa clica no elemento do preview com o mouse e o edita, ao lado dos nós e do código, como no Wallpaper Engine ou no Blender
- [ ] `ctx.noise` (Perlin 2D/3D) e outros utilitários de stdlib
- [ ] Lacunas de autoria achadas no spike do M5-07 (`docs/plans/M5-07-spike.md`), para a revisão do sistema de criação: biblioteca de autor (ruído, cor, composição) sem precisar de `import`, alfa e mistura na grade, raio do brilho, rampa de glifos medida na fonte, malhas 3D e sequências de quadros
- [ ] Autoria em TypeScript no editor (transpilação com esbuild-wasm ou sucrase)
- [ ] Modo "pasta local": o app observa uma pasta e recarrega ao salvar, para escrever no VS Code
- [ ] Exportar frame em PNG e loop em MP4/WebM

### Comunidade

- [ ] Compartilhar wallpaper por link (código comprimido na URL do playground)
- [ ] Galeria comunitária (GitHub como backend: PRs em uma pasta `community/`)
- [ ] Conversor de vídeo/GIF para wallpaper ASCII
- [ ] Quadros pré-renderizados: sequência de grades tocada como vídeo, para cenas pesadas demais para rodar ao vivo (ADR 0011, Alternativas)

### Interface

- [ ] Tema **Fósforo** (terminal âmbar) e tema **Papel** (risografia clara), esboçados no M2. Cores e fontes de partida em `docs/design.md`, seção Temas futuros
- [ ] Troca de tema na interface, com a escolha salva entre visitas (entra com o segundo tema, ver ADR 0009)

### Plataforma

- [ ] Dados do sistema em `ctx.input` (hora local, CPU, RAM)
- [ ] Modo protetor de tela
- [ ] Export para pacote do Lively Wallpaper
- [ ] Suporte a macOS e Linux. Linux: X11 é viável; no Wayland só onde há `wlr-layer-shell` (KDE, Hyprland, Sway), o GNOME não tem jeito oficial de pôr janela atrás dos ícones
- [ ] Motor em Rust que roda o `graph.json` sem WebView, para gastar menos memória por monitor (sugestão de um colega do operador). Reavaliar com a memória medida no M6. Só cobre wallpapers de nós; código JS continua precisando de WebView

---

## Diário de sessões

Uma linha por sessão do orquestrador, a mais recente no topo. Data, o que fechou, o que ficou aberto.

| Data | Sessão |
| --- | --- |
| 2027-01-01 | M6-05 integrado (#69): a janela atrás dos ícones roda o wallpaper ativo, troca de pacote quando o ativo muda e aplica parâmetros sem recarregar. O review provou no exe de release que o Worker não alcança rede nem IPC, e achou duas coisas: 40 `set_active_wallpaper` seguidos terminavam fora de ordem (os comandos viraram síncronos, na ordem do IPC, sob uma trava) e o `allow-emit-to` deixava a janela de wallpaper emitir qualquer evento (trocado pelo comando `report_wallpaper_stopped`). Decisão: manter `connect-src 'none'` mesmo com o IPC caindo no `postMessage`, que entrega bytes como array JSON; custa uma conversão por troca de pacote. O `Preview` ganhou o subpath `@oleh-wallpapers/ui/preview`. Brief do M6-07 escrito. |
| 2027-01-01 | M6-04 integrado (#68): módulo `underlay` próprio, janela `wallpaper-primary` vazia presa atrás dos ícones e reanexada no `TaskbarCreated`. A decisão de onde prender fica numa função pura testada sem Win32. O CI do desktop agora roda `cargo test` (antes só clippy). Armadilha achada: setters do tao na janela presa escondem a janela e tiram o `WS_CHILD`; o brief do M6-05 manda passar pelo `underlay`. A prova local roda só sem app em tela cheia e restaura o que toca; reiniciar o Explorer ficou para o roteiro do operador. |
| 2026-12-31 | Primeira onda do M6 integrada: #65 (a tela do playground virou o `Studio` em `packages/ui`, exposto por um subpath para não pesar no bundle de quem importa o pacote), #66 (escala) e #67 (`library` em Rust). O spike passou com o plugin em todos os critérios, mas a decisão foi o módulo próprio: o plugin rebaixa o Tauri e não reanexa (ADR 0005). Incidente: uma prova do spike minimizou as janelas durante um jogo em tela cheia do operador; virou regra no ORCHESTRATION. O review do #66 provou no Edge real que, em tela cheia, o `ResizeObserver` não dispara na troca de escala, só o `matchMedia`. O do #67 achou zips que o Rust aceitava e o engine lia diferente (cabeçalho local contra diretório central); fechado com `validate_header_consistency`. O antigo M6-04 virou dois PRs, underlay (M6-04) e janela de wallpaper (M6-05); o gerenciamento passou a M6-07. |
| 2026-12-31 | M6 começou enquanto o roteiro do M5 espera o operador, que mandou seguir e testar o que fosse preciso. Plano em `docs/plans/M6.md`: seis PRs. Decisões: o spike do underlay roda nesta máquina, que é o Windows do operador, com prova por `WindowFromPoint`, hierarquia de janelas e captura de tela; reiniciar o Explorer fica para o roteiro. O spike também prova que um Worker na janela de wallpaper não alcança a rede nem o IPC do Tauri, porque a CSP precisa liberar o IPC para a página e o Worker herda a CSP. A tela do playground vira o `Studio` em `packages/ui`, num PR que só move código, para o desktop montar a mesma interface. No disco, cada wallpaper é o próprio `.oleh` mais um `entry.json`, e o Rust confere id e zip antes de gravar e de entregar. |
| 2026-12-28 | M5-10 integrado (#64): o compilador de cena calcula a pintura de um preenchimento só onde a máscara está ligada e tira do laço de células o que só depende da linha ou da coluna. O Aquário foi de cerca de 12 ms para 7,2 a 8,0 ms de p95 em 1080p, com a máquina carregada; o grafo e a imagem são os mesmos. O review comparou 6300 grafos aleatórios entre o compilador antigo e o novo, sem nenhuma diferença. Um quadro de referência do Aquário (`aquarium-reference-frame.txt`) trava a equivalência: quando o `graph.json` mudar de propósito, o fixture e o teste dele são apagados, não regenerados. A terceira onda está completa. A simulação do roteiro no site publicado corrigiu três passos (2, 3 e 13). |
| 2026-12-28 | M5-11 integrado (#63): halo largo em várias escalas no renderer, sem mudar a API. A primeira rodada passava em todos os testes, mas era invisível nas cenas (diferença média de 0,7 por canal no Lighthouse): um teto absoluto baixo cortava justamente as luzes isoladas. Na segunda, a atenuação passou a depender da densidade local de luz, lida do nível mais grosso da cadeia; a lanterna do Lighthouse e o poste do Night Rain ganharam halo de 3 a 6 células, e texto claro denso foi de 46% para 50% de pixels brancos. +0,14 ms de GPU em 1080p; 4K ficou sem medida limpa por disputa de GPU. O teste do halo largo dá os mesmos valores na RX 580 e no SwiftShader. A lava da Lâmpada, de claridade média, fica abaixo do limiar; o brilho dela vem da poça no `bg`. |
| 2026-12-28 | M5-08 integrado (#62): Lâmpada de lava, cena original em modo grade (cera por isosuperfície de metaball com sombreamento pela normal do campo, empuxo simples com passo fixo e aquecimento no `setup`, vidro composto à mão, sala com janela, lua, cidade e luar na mesa), p95 de 3,1 ms em 1080p. Duas rodadas de arte: a sala passou na primeira; a lâmpada parecia disco octogonal listrado com uma linha branca atravessando o vidro. O review apertou dois testes de imagem frouxos. Achado: o gerador de miniaturas captura por tempo de relógio, então o `preview.webp` muda um pouco a cada execução (o teste de "em dia" usa a impressão digital e não quebra). M5-11 aprovado no review, com o halo largo refeito numa segunda rodada por estar invisível nas cenas. M5-10 cortou o Aquário pela metade no compilador (máscara antes da pintura, valores por linha e por coluna fora do laço de células), em review. |
| 2026-12-28 | M5-05 integrado (#61): Night Rain (poste com cone de luz, cidade em duas camadas, rua molhada que reflete, 4 camadas de chuva que caem cada uma até o próprio chão) e Starfield (rampa `.` `+` `*` `@`, rastros radiais célula a célula com `˙ · .`, três faixas de profundidade, fonte 12 porque em 8 a estrela some). Starfield precisou de duas rodadas de arte: a primeira não lia como ASCII e os rastros viravam faixas de scanline. Fim da segunda onda; M5-08 despachado. |
| 2026-12-28 | M5-09 integrado (#60): importar um `.oleh` abre o importado e tira o Undo pendente, nos quatro caminhos (novo, renomeado, Replace, Keep both); o editor cria Travel e Pingpong com `to: 20`. O review pediu teste para três caminhos de import sem cobertura; a segunda rodada (só testes e um objeto de opções no `useLibrary`) foi conferida pelo orquestrador sem novo review. `package-zip-limit` estoura 5 s sob carga porque o `import()` dinâmico conta no tempo do teste: mover para `beforeAll` no próximo brief de engine. M5-05: o review achou a chuva inclinada contra o movimento e a névoa contra o vento (só com vento forte, fora das capturas padrão), e o quadro 0 do Starfield meio vazio; corrigidos, em re-review. |
| 2026-12-28 | M5-04 integrado (#59): Braille Plasma (limiar com dither Bayer, gradiente vira densidade de pontos) e Braille Flow Field (correntes em linhas de pontos com faíscas), p95 de 3,7 e 4,3 ms em 1080p com a máquina livre. Arte aprovada na primeira rodada. O review confirmou que calcular tabelas em `cell.index === 0` e guardar no `state` segue a spec, e derrubou os testes: 8 de 9 mutações sobreviviam; no re-review, todas as do tipo pedido caíram. Briefs da terceira onda escritos (M5-08 a M5-11). M5-09 parou com BLOCKED certo: o `graph.json` não grava os padrões, então mudar o `To` do Pingpong no catálogo mudaria grafos salvos. Decisão: catálogo e spec ficam, e o editor grava valores visíveis ao criar Pingpong e Travel. |
| 2026-12-28 | M5-06 integrado (#58): relógio com dígitos de sete segmentos texturizados pela rampa `.:-=+*#%@`, fantasmas `·` nos segmentos apagados e brilho diagonal; p95 de 0,44–0,61 ms em 1080p. Duas rodadas de arte: a primeira parecia um LCD de blocos sólidos. O review pediu uma rodada de mudanças; o teste novo do modo 12h achou o AM/PM deslocado com hora de um dígito. A sessão parou no meio da segunda onda pelo limite de uso e retomou os agentes de onde estavam. Night Rain (M5-05) aprovado na primeira rodada; Starfield voltou para a segunda, por não ler como ASCII em 1080p. |
| 2026-12-27 | M5-01 integrado (#57), depois de dois reviews. A miniatura é um quadro real: o pacote roda no Worker por 4 s e o quadro vira WebP. Os wallpapers do repositório trazem o `preview.webp` commitado, com teste de "em dia" e o comando para gerar de novo; os do usuário geram em tempo ocioso. O primeiro desenho embutia os previews em base64 no bundle de entrada (+83 kB gzip, LCP mobile +0,5 s); buscar por `fetch` esbarra no `connect-src 'none'`, que fica como está porque protege o Worker; a solução foi mostrar o arquivo do exemplo direto por `<img src>`, com imagem desde o primeiro render. O review achou também autosave apagando a miniatura nova, aba oculta virando falha permanente e um teste dependente de relógio. Segunda onda despachada: M5-04, M5-05 e M5-06. |
| 2026-12-27 | M5-03 integrado (#56). O diagnóstico do M4 estava errado em parte: o TBT não vinha do tamanho do bundle, e sim da validação zod dos 4 exemplos no import do módulo (o Aquário levava uns 20 ms); agora cada exemplo é validado no primeiro uso. O CLS era o rodapé da galeria quebrando de linha quando a grade aparece; o espaço ficou reservado. O review derrubou um adiamento do chunk de templates que falhava em silêncio e ganhava 2,8 kB. No site publicado, mediana de 3: mobile 100, desktop 100, CLS 0,0025. O M5-01 refaz em cima disto, sem os previews em base64 no bundle de entrada. |
| 2026-12-27 | M5-02 integrado (#55): `pnpm bench` acha sozinho os wallpapers e mede `drawFrame` no Worker, com a grade do app em 1080p e 4K, mais CPU e GPU do renderer. O review conferiu a grade contra o playground e que atrasos de 2 e 5 ms aparecem no resultado. Os scripts antigos `measure-frames.mjs` e `measure-glow.mjs` saem num brief futuro de engine. |
| 2026-12-27 | Spike de capacidade (M5-07) concluído: com a API de hoje dá para fazer arte no nível das referências, com oito traços empilhados em 5,9 ms em 1080p (relatório em `docs/plans/M5-07-spike.md`). O que falta é ferramenta, e as lacunas que mudam a API foram para Futuro › Autoria. M5-08 será a cena original "Lâmpada de lava". O benchmark do M5-02 achou o Aquário acima do orçamento: aberto o M5-10. A lacuna do brilho sem mudar a API virou o M5-11. M5-01 e M5-02 em review. |
| 2026-12-27 | Plano do M5 aprovado pelo operador, com uma mudança: nada de port de cena de terceiros. O ASCII Lab era exemplo de arte que ele gostou; o objetivo é que dê para fazer algo semelhante. M5-07 virou spike de capacidade (o que falta na API e no engine) e M5-08, uma cena original nesse nível. Primeira onda despachada. |
| 2026-12-27 | **M4 fechado.** O operador rodou o roteiro do Windows (a maior parte dos passos) e aprovou o detalhe: "estamos indo no caminho certo". Dois pedidos dele: as miniaturas do trilho não dizem qual é o wallpaper (entrou no M5, seção Biblioteca); e, para o futuro, um editor de manipulação direta e uma revisão de todo o sistema de criação, porque os nós ainda são difíceis (Futuro › Autoria, com aviso ao fechar o M8). |
| 2026-12-26 | M4-12 integrado (#54). A dica do Tab era um defeito real: se o Monaco monta sob o cursor parado, o foco do teclado chega antes de o hook assinar o evento de foco, e o modo fica preso; o hook agora lê `hasTextFocus()` ao assinar. O `pending-focus` tinha a premissa errada: um render da medição do React Flow foca o nó pendente antes do gesto, como pede o outro teste do arquivo. scene-editor e side-panel ganharam tempo com base em medição. Quatro testes ainda instáveis e dois do engine foram para as dívidas do M4. |
| 2026-12-26 | M4-11 integrado (#52): ao sair de um grupo, a vista volta à de antes de entrar (pilha de vistas por nível da trilha) e, se o nó de chegada estiver fora da tela, centraliza nele sem mudar o zoom; o nó de grupo nasce no centro da seleção, no espaço livre mais próximo. O CI passou na segunda rodada; a falha da primeira é do M4-12. |
| 2026-12-26 | O CI da main continuou vermelho depois do #51: testes de navegador que falham sob carga, sem relação com as mudanças. #53 deu 20 s à suíte do Farol (1,7 s local, mais de 5 s no runner) e pôs a dica do Tab num `waitFor`. Esse diagnóstico estava errado: a dica nunca chega a `leaves`, e a falha continuou. O `pending-focus` reproduziu na main sem o M4-11 (1 em 4 rodadas da suíte sob carga). Aberto o M4-12, em Opus, para achar a causa de cada falha. O M4-11 segue em paralelo. |
| 2026-12-26 | M4-09 integrado (#50): Aquário refeito como cena, 23 nós visíveis em 6 grupos, 15 sprites procedurais que leem como glifos depois de uma rodada de arte (a primeira versão lia como pixel art), p95 de 13,9 ms em 409×116 contra 32 ms do antigo; grafos v2 abrem com zoom mínimo de 0,5. "+" ganhou "Scene". Fechamento: Lighthouse no site publicado 94 mobile e 95 desktop (era 99/100; TBT do bundle e CLS do rodapé da galeria, para o M5); docs conferidos contra o código, com quatro menções que faltavam na spec e quatro na ARCHITECTURE. Um teste do Aquário estourou 5 s no runner e deixou o CI da main vermelho: #51. A simulação do roteiro corrigiu seis passos e achou dois defeitos do editor de grupos (vista perdida ao sair do grupo, nó de grupo em cima de outro): aberto o M4-11. |
| 2026-12-26 | M4-06 (#46), M4-08 (#49) e dois consertos (#47, #48) integrados. Grupos: duas rodadas de review acharam colisão do nome `group` (reservado na spec), grafos hostis de segundos a minutos na thread principal (agora dezenas de ms, com cache de portas virtuais e uma aresta por entrada) e constantes sintetizadas que quebravam a equivalência; um teste de tempo falhou no runner e virou conferência de tamanho. Editor de cena: portas `layer`, novos tipos de valor com seletor de sprite, selo de taxa e erro na porta, criar grupo da seleção, entrar e sair com trilha, erros por instância e histórico de desfazer; o review simulou 800 agrupamentos sem mudar a imagem. #48: importar `.oleh` compilava o grafo sem os sprites. Aquário (M4-09) refeito com 23 nós visíveis e sprites que leem como glifos, aguardando o ajuste do enquadramento de cenas. |
| 2026-12-26 | M4-05 (#43) e M4-10 (#44) integrados; M4-07 em PR (#45). Compilador de cena aprovado de novo depois da taxa por porta: 3000 cenas aleatórias iguais a uma referência por célula. Cena-demo Lighthouse: quatro rodadas de arte sobre capturas do renderer real (farol, casa e rocha com glifos que seguem a forma, céu sem linhas de varredura, mar sem listras, relâmpago localizado, espuma quebrada), p95 de 5,7 ms em 400×135, sem sprites porque a prévia ainda não os passava; entrou nos exemplos do playground. Painel de sprites: o review achou que o limite de 5 MB contava só os sprites e não o pacote inteiro; corrigido e provado no byte exato. Grupos (M4-06): o review achou colisão de uma entrada chamada `group` com o valor do nó (a spec passou a reservar o nome), grafos hostis de 10 s na thread principal e constantes sintetizadas que quebravam a equivalência; correções pedidas, junto com erros por instância e `graphRates` com grupos para o M4-08. |
| 2026-12-26 | M4-03 integrado (#42): `imageToSprite` com filtro de área ponderado por alfa, modo meio-bloco e modo ASCII por luminância, limite de 200 linhas que reduz as colunas. M4-05 aprovado no review sem problemas: saída 1.1 byte a byte igual em mais de 1000 grafos aleatórios, sem caminho de injeção, cena com 200 partículas e 6 sprites a 3,9 ms de p95 em 480×135. O review achou um bug do M4-04: a taxa era por nó e não por porta (`wander.y` virava por célula quando só `x` era); a correção entrou no M4-05. A spec ganhou o limite de 1024 camadas desenhadas por cena. Cena-demo (M4-10): farol na tempestade a 4 ms de p95 em 400×135; capturas mostraram que farol e rocha liam como pixel art, então foi pedida uma rodada de glifos que seguem a forma, e o Lighthouse entra nos exemplos do playground. |
| 2026-12-26 | M4-04 (#40) e M4-02 (#41) integrados. Contrato de cena: `graphVersion: 2`, catálogo de camadas, movimento e partículas, `graphRates` com erro `depends on the cell` por porta, nomes de sprite validados, fuzz dirigido de 10 mil mutações. Brilho: passada MRT + desfoque separável em meia resolução, +0,48 ms de GPU em 1080p e +1,8 ms em 4K (RX 580), pixels idênticos com `glow: 0`, recuo para desenho direto se o framebuffer não fecha. Cena-demo (M4-10) despachada em Opus pela direção de arte. |
| 2026-12-26 | M4-01 integrado (#39): sprites no pacote (`sprites/<nome>.json`, até 32, 1,5 MB cada), validados no `readPackage` e de novo no schema da mensagem `load` do Worker; `ctx.sprites` congelado e `grid.sprite` com transparência, corte, `flip` e `tint`. O review achou que 400×200 não cabia em 512 KB: a spec subiu para 1,5 MB por arquivo. O review do M4-04 achou que as saídas do nó `sprite` são por célula mesmo sem ligação: a seção Taxa da spec passou a dizer isso. |
| 2026-12-25 | M3 fechado: o operador rodou o roteiro de 12 passos e respondeu que tudo funcionou. Mas achou o grafo do Aquário complexo demais (213 nós, sem caber na tela) e mostrou as referências que motivaram o projeto (ascii-lab e leo.code.art). Análise: as duas renderizam vídeo offline em Python, com células pequenas, cor por célula, brilho e desenhos pré-calculados. Já temos fonte de 8 px, 400 colunas e cor por célula; faltam brilho, sprites de PNG e nós de alto nível. O operador aprovou o M4 · Cenas antes da Vitrine (ADR 0011, spec 1.2): sprites no pacote, `render.glow`, grafo de cena com camadas, movimento, partículas, taxa por porta e grupos, Aquário refeito e uma cena-demo original. Vitrine, Desktop MVP, Desktop completo e Release passam a M5, M6, M7 e M8; mouse e áudio passam à API 1.3. O item de performance "calcular por frame o que é por frame" entrou no compilador de cena. |
| 2026-12-25 | M3-07 integrado (#38): na aba Nodes a tela fica com 60% da área do editor e propriedades e parâmetros dividem 40% fixos com rolagem própria, então selecionar nó ou recolher Parameters não mexe na vista. Parameters virou seção recolhível com chevron e alvo de 32 px. Nó da paleta vai para o espaço livre mais perto do centro visível. O React Flow cancelava o Espaço na página inteira: `panActivationKeyCode={null}` (perde-se Espaço+arrastar). Review com `/web-design-guidelines` sobre as telas do M3-05 e do M3-07 e simulação do roteiro do operador no navegador, que corrigiu 9 passos. Todos os briefs do M3 integrados; roteiro entregue ao operador. Dívidas em `docs/plans/M3.md`. |
| 2026-12-25 | M3-05 integrado (#37): wallpaper de nós no playground (aba Nodes, código gerado só leitura, "Convert to code" com desfazer, modelo de nós no "+", Aquário semeado, `graph.json` em rascunhos, biblioteca e importação). Seis rodadas de review, quase todas sobre o enquadramento inicial: o editor enquadra sozinho (grafo inteiro se couber em zoom ≥ 25%, senão 50% ao redor do `output`), reenquadra ao redimensionar até o usuário tocar na vista, e o foco espera a gaveta abrir. Modelo de nós refeito em 4 colunas. Escopo alargado e aceito: `packages/ui/src/node-editor`, o modelo de nós e um timeout de teste do engine. Lighthouse 0,99. Aberto o M3-07: a tela de nós fica com 241 a 387 px em notebook, e a paleta põe nó novo fora da vista. Sugestões não bloqueantes registradas: teste para a limpeza de foco pendente no `touchView`. |
| 2026-12-25 | M3-06 integrado (#36): `glyphAt` só lê dentro dos limites. Aquário de 13,7 para 6,2 ms por frame em 1080p (55,7 para 24,9 ms em 4K), resultado idêntico célula a célula; script de medição em `packages/engine/scripts/measure-frames.mjs`. Próxima alavanca registrada no M4 (Performance). |
| 2026-12-25 | M3-03 (#34) e M3-04 (#35) integrados. `NodeEditor` com React Flow 13, paleta, propriedades pelo teclado e atribuição visível; quatro rodadas de review, quase todas de foco e teclado. Aquário em nós (213 nós: peixes, cardume, algas, bolhas) e modelo de nós, com `main.js` gerado por `build:graphs` e conferido em teste. O review mediu o Aquário a ~13 ms por frame em 1080p, metade no `glyphAt` do compilador: aberto o M3-06. |
| 2026-12-25 | M3-02 integrado (#33): `compileGraph` gera `main.js` em modo célula, determinístico, com só os helpers usados. O grafo do plasma desenha igual ao plasma à mão, célula a célula, no `WallpaperHost` real. Review pediu guarda de não finitos (spec atualizada: `ramp`, `sprite` e nós de cor leem `NaN` e infinito como 0), literais com tipo forçado e exaustividade checada pelo tipo. Decisão: a atribuição do React Flow fica visível e discreta, porque a biblioteca pede que só assinantes Pro a escondam. |
| 2026-12-25 | M3-01 integrado (#32): catálogo de 37 nós, `parseGraph` na fronteira, `validateGraph` e `graph.json` no `.oleh`. Quatro rodadas de review: ordem dos erros, chaves extras em paradas de gradiente, nó `null` derrubando o `readPackage`. A spec passou a exigir caracteres desenháveis em `chars` e `art`. A revisão final passou 3282 JSONs mutados sem exceção. |
| 2026-12-25 | M2 fechado: o operador rodou o roteiro de 14 passos no Windows e aprovou o GIF. A partir das observações de um colega, o operador aprovou um editor de nós como próximo marco: entra o M3 · Nós (ADR 0010, spec 1.1 com `graph.json`), e Vitrine, Desktop MVP, Desktop completo e Release passam a M4, M5, M6 e M7. Planos e briefs antigos usam a numeração anterior. Linux e motor em Rust registrados em Futuro. |
| 2026-12-23 | M2-13 integrado (#31): teclado e foco no playground inteiro (Tab sai do editor com dica e Ctrl+M, painel e gaveta modais com `inert`, foco distinto e inteiro no trilho, foco devolvido em Reset e tela cheia, anúncios acessíveis). Três rodadas de review: a segunda introduziu foco no botão Fullscreen ao carregar, pego pelo revisor. Exceção do anel creme no trilho registrada em `design.md`. Incidente: um revisor criou cópias de pacotes dentro da worktree por um `ln -s` do Git Bash; removidas antes do merge. Roteiro do Windows do M2 escrito; GIF de rascunho em `Videos`. |
| 2026-12-23 | Fechamento do M2, parte 1: erros conferidos no site publicado; GIF de rascunho gravado com Playwright. A passada final da `/web-design-guidelines` na interface inteira achou 7 problemas obrigatórios de teclado e foco (Tab preso no Monaco, painel e gaveta sem `inert`, foco cortado e ambíguo no trilho, Reset jogando o foco no `body`). Aberto o M2-13. |
| 2026-12-23 | M2-12 integrado (#30): o editor mostra uma superfície estática até a intenção de editar (Monaco carrega no hover, foco, clique, "Go to line" ou marcador; teclas digitadas antes são reaplicadas) e a GPU é aquecida num worker antes do preview montar. O perfil mostrou que o custo era subir o processo de GPU no primeiro `getContext`, não compilar shaders. Duas rodadas de review (teclas perdidas na troca). Lighthouse no site publicado: mobile 99, desktop 100, TBT 0–10 ms. |
| 2026-12-23 | Pages ativado pelo operador; site no ar em `carlosfavarao.github.io/oleh-wallpapers/`, conferido no Edge (plasma rodando, fontes, CSP, console limpo, nenhuma requisição fora do `github.io`). Lighthouse: performance 77 (mobile e desktop), acessibilidade e boas práticas 100. TBT alto por Monaco carregado na abertura e compilação de shaders numa tarefa só. Aberto o M2-12. Fora de brief: #28 corrige dois testes de preview intermitentes (liam o canvas WebGL fora da chamada de desenho) e #29 faz o Pages ignorar pushes só de docs. |
| 2026-12-22 | M2-11 integrado (#27): CSP em `<meta>` só no build, com `connect-src 'none'` herdada pelo Worker de blob, e workflow do Pages com base `/oleh-wallpapers/`. Aprovado na primeira rodada. A CSP bloqueou fontes pequenas inlinadas como `data:`; agora fonte nunca é inlinada. Exemplos com rótulos em inglês. O primeiro deploy falhou com 404: falta o operador ativar o Pages. |
| 2026-12-22 | M2-10 integrado (#26): o playground substitui a demo, no layout da Galeria, com autosave, "+" com modelos de célula e grade, e tela cheia. Duas rodadas de review. O review pegou quatro bugs de estado: cópia de exemplo perdendo o id livre, remover desfeito pelo autosave, edição perdida ao clicar na miniatura ativa e o salvamento no `pagehide` que não terminava (a store passou a manter uma conexão aberta e dar `commit()`). Dívidas novas no plano. |
| 2026-12-22 | Lote M2-05 a M2-09: Preview (#21), store em IndexedDB com exemplos e modelos (#22), ParamsPanel (#23) e Library (#24) integrados; CodeEditor aprovado. Duas a três rodadas de review cada. O review pegou: ponto do modelo de grade preso fora da tela, foco roubado pela barra de Undo, regex no código do usuário tirando os tipos do editor, snap do slider ignorando o `min`, trilho desatualizado depois de ações no painel (emenda: `onChange` na `Library`). Dívidas anotadas em `docs/plans/M2.md`. |
| 2026-12-22 | M2-04 integrado (#20): sistema de temas com a Galeria, escala, oito primitivos, contrato do `LibraryStore` com suíte reusável e página de amostras. Duas rodadas de review (alvos de 32px, painéis de abas montados). Lote M2-05 a M2-09 disparado em paralelo. |
| 2026-12-22 | Direção visual escolhida pelo operador: Galeria, como tema principal de um sistema de temas (ADR 0009), inspirado no `react-desk` de um colega. Fósforo e Papel ficam em Futuro. `docs/design.md` escrito (M2-01). Repositório público. O operador autorizou o deploy no GitHub Pages a cada merge em `main` (M2-11). |
| 2026-12-21 | M1 fechado: o operador rodou os 8 passos do roteiro no Windows, inclusive o reinício do driver de vídeo, e tudo passou. |
| 2026-12-20 | M1 implementado e integrado em 7 PRs (#11 a #17), com review independente nos PRs #12 a #17. Falta o operador rodar o roteiro de `docs/plans/M1.md`. O review do M1-05 levou três rodadas: inundação de `reportError`, rejeições de promise e `console.log` chegavam a 8–14 GB. O Worker agora corta o console em 200 mensagens e copia o texto por um buffer fixo, e o Host para no 40º aviso. O leitor de `.oleh` descompacta em pedaços com prazo de 3 s, depois de o review achar um zip de 300 KB que virava 300 MB. Decisões novas estão na tabela "Pontos que a spec não cobre" do plano. Pendências do engine anotadas no M2 e no M5. |
| 2026-12-19 | M0 fechado: o operador conferiu o web e o desktop no Windows. `check:rust` usa `--locked` (PR #9). Com cache, o job `desktop` caiu de 481 s para 160 s; por decisão do operador, o build completo roda só na `main` e o PR roda só `check:rust`, em 95 s (PR #10). PR que só mexe em `packages/` não dispara o job. Custo aceito: quebra só do build de produção aparece depois do merge. |
| 2026-12-19 | M0 implementado e integrado em 8 PRs, com CI verde em `main`. Falta o operador conferir as duas telas. Decisões: versões novas ficaram como o pnpm resolveu (TypeScript 7.1.2, lefthook 2.3.3); `packages/ui` exige `react` `^19.0.0`; `.gitignore` passou a cobrir `gen/schemas/` em subpastas; `CLAUDE.md` mudou por PR, porque commit direto em `main` é só para `docs/`. O job `desktop` levou 8 min com cache frio. |
| 2026-12-19 | Modo de orquestração trocado para automático: subagentes `implementer` (Sonnet) e `reviewer` (Opus) em `.claude/agents/`, worktrees em `.worktrees/`, integração por PR com `gh`, permissões em `.claude/settings.json` e regra de perguntas só críticas. Plano e briefs do M0 já existiam (planejador no T3). |
| 2026-12-13 | Documentado o uso das skills `frontend-design` (construir UI, dentro de `docs/design.md`) e `web-design-guidelines` (revisar UI no review do planejador), ambas da Vercel, com itens no M0 e no M2. |
| 2026-12-11 | Projeto renomeado para Oleh Wallpapers (formato `.oleh`). Adicionado o modo manual com T3 Code: guia, briefs e prompts. |
| 2026-12-10 | Documentação inicial criada fora do repositório (spec, arquitetura, convenções, ADRs 0001–0006, roadmap). Nenhum código ainda. |
