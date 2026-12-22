# M2-10 · Layout do playground e tela cheia

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m2/playground` |
| Base | `main` |
| Depende de | M2-05 a M2-09 (merged) |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Trocar a demo do M1 pelo playground de verdade, montando os componentes do lote anterior no layout da Galeria. Ao final, quem abre o site consegue:

- escolher um wallpaper;
- editar código, manifest e parâmetros, com o preview ao vivo;
- criar um wallpaper novo a partir de um modelo;
- importar e exportar `.oleh`;
- ver o preview em tela cheia.

Fecha os itens "Layout", "Botão 'novo wallpaper' com template" e "Preview em tela cheia" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, inteiro, em especial Layout de referência, Texto e Acessibilidade
- `docs/design/b-galeria.png`
- `docs/ARCHITECTURE.md`, seções `packages/ui` e `apps/web`
- `docs/plans/M2.md`, em especial "Dívidas anotadas" (o que já se sabe e não precisa resolver)
- Os `index.ts` de `packages/ui/src/{theme,primitives,library-store,preview,code-editor,params-panel,library}` e as páginas `packages/ui/specimen/*.tsx`, que mostram como cada componente é usado
- `apps/web/src/store/`

## Escopo

**Pode editar:**

- `apps/web/src/`: troque a demo inteira. Apague `catalog.ts`, `wallpaper-stage.tsx`, `output-state.ts` e o que mais for só da demo
- `apps/web/index.html`: `lang="en"`, `<meta name="color-scheme" content="dark">`, `<meta name="theme-color">` com o `bg` da Galeria e um `<style>` mínimo com o fundo do `html`, para não piscar branco antes do JS (ADR 0009)
- `apps/web/package.json` e o lockfile, se precisar
- `packages/ui/src/index.ts` (exporta a API pública de todas as pastas) e `packages/ui/package.json` (`exports`)
- `packages/ui/src/library/index.ts`: só para exportar `withFreeIdentity`, se o fluxo de cópia de exemplo precisar

**Não pode editar:**

- os componentes de `packages/ui` por dentro;
- `packages/engine/`, `apps/web/vite.config.ts` (a `base` do Pages é o M2-11);
- `docs/`.

Se um componente precisar mudar, pare com `BLOCKED` e diga o quê.

## O que construir

### Estado do playground

Concentre o estado num reducer puro (`apps/web/src/playground/`), testado sozinho. Esboço:

```ts
type Draft = {
  readonly entry: LibraryEntry;
  readonly code: string;
  readonly manifestText: string;
  readonly manifest: Manifest;
  readonly manifestErrors: readonly ManifestError[];
  readonly params: ParamInputs;
};
```

- **Abrir.** Abrir uma entrada cria o `Draft`.
  - O texto do manifest é o JSON formatado com 2 espaços.
  - Os parâmetros saem de `defaultParamInputs`.
- **Editar.** Código e manifest atualizam o `Draft`.
  - Um manifest inválido guarda os erros e mantém o último `manifest` válido. O preview e o painel seguem com ele.
  - Um manifest válido troca o `manifest` e mantém os valores de parâmetros que ainda existem.
- **Exemplo vira cópia.** A primeira edição de um exemplo (`origin: "example"`) cria uma cópia do usuário:
  - `newWallpaperId()` como id;
  - `manifest.id` livre, via `withFreeIdentity`, no modo de cópia;
  - nome com " (copy)".

  Daí em diante as edições vão para a cópia. Uma linha discreta perto do título diz que você está editando a sua cópia.
- **Salvar.** O salvamento é automático, 600 ms depois da última edição, com `store.put` e `updatedAt` novo.
  - Só salva com o manifest válido.
  - Depois de salvar, incrementa o `revision` da `Library`.
  - Um erro do store aparece num `Callout` no painel lateral, com a mensagem de `LibraryStoreError`.
- **Preview.** O preview recebe o código com debounce de 400 ms.

### Início

1. Crie o store (`createIndexedDbLibraryStore`) e rode `seedExamples`.
2. Abra a entrada do usuário mais recente. Se não houver nenhuma, abra o primeiro exemplo.
3. Se o IndexedDB estiver indisponível, o playground funciona só em memória, com `createMemoryLibraryStore` semeado com os exemplos, e mostra um aviso que diz que nada será salvo.

### Layout (`docs/design.md`, Layout de referência)

Grade em três colunas, sem rolagem da página:

1. **`LibraryRail`.**
   - Abrir uma entrada troca o `Draft`.
   - "+" abre um menu pequeno com "Cell mode" e "Grid mode", que chama `newEntryFromTemplate`, salva e abre.
   - "All" abre o `LibraryPanel` sobre a galeria.
   - O `onChange` da `Library` incrementa o `revision`.
   - Se a entrada aberta for removida ou substituída, abra outra.
2. **Galeria.**
   - No topo:
     - o nome do wallpaper em `--font-display`, `--text-display`;
     - a versão em mono;
     - à direita, "Fullscreen" e "Export", este como botão primário. O export usa `writePackage` e mostra o erro de limite.
   - No meio, o `Preview`.
   - Embaixo, a etiqueta:
     - nome em display itálico;
     - fatos em rótulo caixa alta mais valor: autor, modo (`cell` ou `grid`, pelo export do código), grade `cols × rows` e fps alvo;
     - à direita, o indicador "live" com o fps medido do `onStatus`. "paused" quando pausado.

     Um botão de play/pause fica junto do indicador.
3. **Painel lateral** (480px, `surface`).
   - `Tabs` com "Code" (`CodeEditor`) e "Manifest" (`ManifestEditor`), os dois montados.
   - Abaixo das abas, o `ParamsPanel`, com rolagem própria se passar da altura.
   - O erro de runtime vira marcador no editor, com a linha do erro.
   - "Go to line" do overlay do `Preview` muda para a aba Code e chama `revealLine`.

**Abaixo de 1100px de largura**, o painel lateral vira uma gaveta sobre a galeria, aberta por um botão "Edit" no topo e fechada com `Esc` ou com um botão. **Abaixo de 720px**, o trilho some e o "All" fica no topo. O playground não precisa ser bom no celular, só não pode quebrar.

### Tela cheia

- "Fullscreen" usa a Fullscreen API na moldura do `Preview`, sem o trilho nem o painel. A tecla `f` faz o mesmo, quando o foco não está num editor ou campo.
- `Esc` sai, pelo comportamento nativo do navegador.
- Em tela cheia, a moldura perde a sombra e o raio e ocupa a tela inteira.
- Se a Fullscreen API falhar, use um modo "tela cheia da janela" com `position: fixed`, que também sai com `Esc`.

### Acessibilidade e texto

- Uma região `main` com um `h1`, que é o nome do wallpaper.
- Um link "Skip to editor" no começo.
- Textos em inglês, só com a primeira letra maiúscula.
- Todos os atalhos funcionam pelo teclado.
- O `document.title` acompanha o nome do wallpaper aberto.

## Testes

- O reducer do playground, em Node ou jsdom:
  - abrir uma entrada;
  - editar o código;
  - manifest inválido mantém o último válido e guarda os erros;
  - manifest válido preserva os parâmetros que ainda existem;
  - a primeira edição de um exemplo cria a cópia, e as próximas não criam outra;
  - salvar só com o manifest válido.
- O debounce de salvar e do preview, com fake timers.
- O início com o store indisponível cai no modo em memória e mostra o aviso.

## Fora do escopo

- CSP e a `base` do Pages, que são o M2-11.
- Troca de tema na interface.
- Atalhos além de `f`.

## Commits esperados

1. `feat(ui): export the playground components from the package root`
2. `feat(web): add the playground state with autosave`
3. `feat(web): replace the demo with the galeria playground layout`
4. `feat(web): show the preview fullscreen`

## Verificação

- `pnpm check:js`, `pnpm test` e `pnpm build:web` passam. Diga o tamanho do chunk inicial: o Monaco tem que ficar fora dele.
- Com `pnpm --filter @oleh-wallpapers/web preview` (o build), rode o fluxo da Verificação do M2 com Playwright no Edge e conte o resultado de cada passo:
  1. criar um wallpaper em modo grade pelo "+";
  2. trocar o código e ver o preview mudar;
  3. mexer num parâmetro;
  4. exportar;
  5. remover;
  6. importar o arquivo de volta;
  7. recarregar a página e ver que ele continua lá.
- Um erro de sintaxe e uma exceção em runtime mostram mensagem e linha, sem quebrar o editor. "Go to line" leva ao lugar certo.
- Prints de 1440×900:
  - o playground com o plasma;
  - o painel da biblioteca aberto;
  - um erro;
  - a gaveta em 1000px;
  - a tela cheia.

  Diga os caminhos.
- O console fica sem erros, e nenhuma requisição sai do `localhost`.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/playground
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
