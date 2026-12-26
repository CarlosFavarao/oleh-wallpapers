# M4-01 · Sprites no pacote e no runtime

| Campo | Valor |
| --- | --- |
| Thread | engine-core + runtime |
| Branch | `m4/sprites` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M4-02, M4-04 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um `.oleh` com `sprites/<nome>.json` abre, valida cada sprite na fronteira, e o wallpaper desenha esses sprites com `grid.sprite` e os lê em `ctx.sprites`, num Worker real. Fecha o item "Sprites no pacote" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`:
  - Visão geral;
  - `ctx` e `grid`;
  - Sprites (API 1.2), a seção inteira;
  - Erros e limites;
  - Pacote .oleh.
- `docs/decisions/0011-scenes.md`, `docs/decisions/0003-user-code-in-worker.md`, `docs/decisions/0007-runtime-worker-bootstrap.md`
- `docs/ARCHITECTURE.md`, seções `package/` e `runtime/`

## Escopo

**Pode editar:**

- `packages/engine/src/sprite/` (novo)
- `packages/engine/src/package/`
- `packages/engine/src/runtime/`
- `packages/engine/wallpaper-api.d.ts`
- `packages/engine/src/index.ts`

**Não pode editar:** `docs/`, `packages/engine/src/graph/`, `packages/engine/src/renderer/`, `packages/engine/src/manifest/`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **`sprite/`:**
  - Schema zod do arquivo, seguindo a tabela da spec à risca. Use `strictObject`: chave desconhecida é erro.
  - `parseSprite(name, json): Result<Sprite, SpriteError[]>`, que valida e decodifica para o `Sprite` do Worker:
    - `chars` em `Uint32Array`;
    - `fg` e `bg` em `Int32Array`, com `-1` para `------`.
  - `encodeSprite(sprite)`, que volta ao formato de arquivo para o `writePackage`.
  - Os erros dizem o arquivo e o caminho do campo, no mesmo estilo dos erros de manifest e grafo.
- **`package/`:**
  - `readPackage` aceita a pasta `sprites/`, só com `<nome>.json` de nome válido, até 32 arquivos de até 1,5 MB cada (a spec subiu de 512 KB no review: 400×200 não cabia).
  - O resultado traz os sprites decodificados, junto com manifest e grafo.
  - `writePackage` grava os sprites de volta. Um pacote lido e regravado preserva os sprites byte a byte, se o JSON vier na forma canônica do `encodeSprite`.
  - Os limites de 5 MB do pacote continuam valendo.
- **`runtime/`:**
  - `WallpaperHost` aceita `sprites` nas opções e os envia na mensagem `load`.
  - O Worker valida a mensagem com schema, como hoje: tamanhos dos arrays batem com `width * height`, e o nome segue o formato.
  - `ctx.sprites` é um objeto congelado; `{}` sem sprites.
  - `grid.sprite(sprite, x, y, options)` segue a spec:
    - aceita objeto ou nome;
    - nome inexistente gera um aviso pelo mesmo canal dos avisos de cor inválida;
    - posição com `floor`, corte na borda;
    - transparência de `bg` e de célula espaço;
    - `fg -1` vira a cor padrão;
    - `flip` troca os pares `()`, `[]`, `{}`, `<>` e `/\`, com a mesma tabela do nó `sprite` (reaproveite, não duplique);
    - `tint` substitui o `fg` das células cujo caractere não é espaço.
  - No modo célula, `ctx.sprites` também existe.
- **`wallpaper-api.d.ts`:** `ctx.sprites`, o tipo `Sprite`, `grid.sprite` e as opções, para o editor do playground completar.
- **Decisões já tomadas:**
  - O PNG não entra no pacote.
  - Ninguém escreve nos arrays do `Sprite`. Não copie por frame.

## Fora do escopo

- Conversor de PNG (M4-03).
- Painel de sprites e passar sprites pelo `Preview` (M4-07).
- Nós de cena (M4-04, M4-05).

## Commits esperados

1. `feat(engine): parse and encode sprite files`
2. `feat(engine): read and write sprites in packages`
3. `feat(runtime): draw sprites from the package in grid mode`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Um teste por regra da tabela de sprites da spec (dimensões, linhas, code points, cores, `------`, chaves extras, nome, quantidade, tamanho), com o arquivo e o campo na mensagem.
- `readPackage` → `writePackage` → `readPackage` preserva os sprites.
- Worker real (`*.browser.test.ts`): um wallpaper de modo grade desenha um sprite e o teste confere célula a célula:
  - transparência de `bg`;
  - célula espaço;
  - `fg` padrão;
  - corte nas quatro bordas;
  - `flip` com pares;
  - `tint`;
  - nome inexistente com aviso.
- Uma mensagem `load` com sprite malformado (array curto, nome inválido) é recusada pelo schema do Worker.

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
