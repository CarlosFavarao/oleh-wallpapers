# M4-07 · Painel de sprites no playground

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m4/sprites-panel` |
| Base | `main` |
| Depende de | M4-01, M4-03 |
| Pode rodar junto com | M4-05, M4-06, M4-10 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design` dentro de `docs/design.md` |
| Status | em andamento |

## Objetivo

No playground, a pessoa importa um PNG, vê o sprite convertido, dá um nome a ele e o usa no código com `ctx.sprites.<nome>`. O sprite fica salvo na biblioteca, vai junto na exportação do `.oleh` e volta na importação. Fecha o item "Painel de sprites" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md` inteiro
- `docs/wallpaper-api.md`: seção Sprites, `ctx.sprites`, `grid.sprite`, e a tabela Erros e limites
- `docs/decisions/0011-scenes.md`
- `packages/engine/src/sprite/` (`parseSprite`, `encodeSprite`, `imageToSprite`, `SPRITE_NAME`, `MAX_*`)
- `packages/engine/src/runtime/wallpaper-host.ts`: a opção `sprites`
- `apps/web/src/playground/` (`draft.ts`, `preview-source.ts`, `side-panel.tsx`, `export-draft.ts`, `use-playground.ts`)
- `apps/web/src/store/library-record.ts`
- `packages/ui/src/preview/`

## Escopo

**Pode editar:**

- `packages/ui/src/sprites/` (novo): o painel e os testes dele
- `packages/ui/src/preview/`: passar `sprites` ao `WallpaperHost`
- `packages/ui/src/index.ts` e o `package.json` do `ui`, para exportar o painel
- `apps/web/src/playground/`: rascunho, fonte da prévia, aba, exportação
- `apps/web/src/store/library-record.ts` e os testes dela

**Não pode editar:** `docs/`, `packages/engine` (se faltar algo no engine, pare com `BLOCKED`), `packages/wallpapers`, `packages/ui/src/node-editor`, `apps/desktop` e qualquer coisa fora da lista acima.

## O que construir

- **Dados do rascunho:**
  - O `Draft` ganha os sprites do pacote, lidos de `entry.pkg.sprites`.
  - Uma ação nova adiciona, renomeia ou apaga um sprite. Ela bifurca um exemplo como as outras edições (`fork`) e conta como edição para o autosave.
  - O pacote salvo, a exportação (`writePackage`) e a importação levam os sprites.
- **Biblioteca:**
  - `LibraryRecord` guarda os sprites como o JSON do arquivo (`encodeSprite`).
  - `fromRecord` faz o parse de novo com `parseSprite`, porque o IndexedDB é uma fronteira. Um sprite inválido torna o registro `corrupt`, como os outros campos.
  - Registros antigos, sem sprites, continuam abrindo.
- **Prévia:** a `PreviewSource` passa os sprites à `Preview`, e a `Preview` os entrega ao `WallpaperHost`. Trocar um sprite reinicia a prévia, como trocar o código.
- **Painel de sprites:** uma aba "Sprites" ao lado de Code e Manifest, visível também em wallpapers de nós.
  - **Importar PNG:**
    1. Um botão abre o seletor de arquivo (só `image/png`).
    2. O arquivo é decodificado com `createImageBitmap` e lido num `OffscreenCanvas`.
    3. Os pixels passam por `imageToSprite`.
  - **Antes de confirmar:**
    - Escolha de modo (meio-bloco ou ASCII) e de número de colunas, com a prévia atualizando.
    - O nome sugerido vem do nome do arquivo, ajustado ao padrão `SPRITE_NAME`. O campo de nome é validado na hora.
    - O tamanho resultante (colunas × linhas e o peso do arquivo) aparece na tela. Se o conversor reduziu as colunas por causa do limite de 200 linhas, a tela diz isso.
  - **Lista:** cada sprite tem uma miniatura desenhada com as cores dele (num canvas 2D, sem o renderer de glifos), o nome, o tamanho e as ações renomear e apagar.
    - Apagar tem desfazer, como o "Convert to code".
    - A lista mostra o trecho `ctx.sprites.<nome>` pronto para copiar.
  - **Limites:** 32 sprites, 1,5 MB por arquivo e 5 MB no pacote. O painel recusa antes de salvar e diz qual limite estourou. Um PNG que não decodifica vira uma mensagem de erro, não uma exceção.
  - **Teclado e leitor de tela:** tudo funciona pelo teclado, a mensagem de erro fica ligada ao campo, e o foco volta a um lugar sensato depois de apagar.

## Fora do escopo

- Seletor de sprite no editor de nós e porta `layer` (M4-08).
- Editar o desenho do sprite à mão.
- Tipos de `ctx.sprites` no autocompletar do editor de código.
- Desktop.

## Commits esperados

1. `feat(ui): pass package sprites to the preview`
2. `feat(web): keep sprites in drafts, the library and exports`
3. `feat(ui): add the sprites panel with PNG import`
4. `feat(web): add the sprites tab to the playground`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- **Prévia:** um teste de navegador abre a `Preview` com um sprite e um `main.js` que chama `grid.sprite(ctx.sprites.x, …)`, e confere que o host recebe o sprite.
- **Biblioteca:**
  - Um sprite salvo volta igual depois de `toRecord` e `fromRecord`.
  - Um sprite adulterado no registro dá `corrupt`.
  - Um registro sem sprites abre.
- **Exportação:** exportar um rascunho com sprite e importar o `.oleh` de volta preserva o sprite.
- **Painel:**
  - Os testes importam um PNG gerado no teste, trocam modo e colunas, nomeiam, confirmam, renomeiam e apagam com desfazer.
  - Cobrem também nome inválido, nome repetido, os limites e PNG corrompido.
- **No navegador** (`pnpm dev:web`, porta exclusiva 5551, encerre pelo PID):
  1. Importe um PNG real.
  2. Use o sprite no código.
  3. Veja o sprite na prévia.
  4. Recarregue a página e confira que o sprite continua lá.
  5. Exporte e importe o `.oleh`.
  - Tire capturas da aba, em tela larga e em 1280 px.
- Rode `/no-comments` antes do relatório.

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
