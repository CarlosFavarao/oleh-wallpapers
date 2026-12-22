# M2-06 · `CodeEditor` e editor de manifest

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/code-editor` |
| Base | `main` |
| Depende de | M2-03, M2-04 (merged) |
| Pode rodar junto com | M2-05, M2-07, M2-08, M2-09 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Um editor de `main.js` com Monaco que autocompleta `ctx.`, `cell.`, `grid.` e os `params` do wallpaper aberto, mais um editor do `manifest.json` que valida enquanto a pessoa digita. Fecha os itens "`CodeEditor` com Monaco e tipos da API" e "Editor de manifest" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, em especial as cores de sintaxe do editor e a caixa de erro
- `docs/plans/M2.md`, decisões e riscos sobre o Monaco (carregar sob demanda, workers e CSP)
- `docs/wallpaper-api.md`, seções manifest.json e main.js
- `packages/engine/wallpaper-api.d.ts` e `packages/engine/src/manifest/params-declaration.ts` (M2-03)
- `packages/ui/src/theme/` (`Theme`, `useTheme`)

## Escopo

**Pode editar:**

- `packages/ui/src/code-editor/` (novo)
- `packages/ui/specimen/code-editor.html` e `packages/ui/specimen/code-editor.tsx` (novos)
- `packages/ui/package.json`: só a dependência `monaco-editor`. Não mexa nos `exports`
- lockfile
- `packages/engine/src/index.ts`: só a linha que exporta `paramsDeclaration`

**Não pode editar:**

- `packages/ui/src/index.ts`, `packages/ui/vitest.config.ts` e a página `specimen/index.html`/`specimen.tsx`;
- `apps/`;
- o resto de `packages/engine/`;
- `docs/`.

Se precisar, pare com `BLOCKED`.

## O que construir

### `CodeEditor`

```ts
type EditorMarker = { readonly line: number; readonly message: string };

type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  manifest: Manifest | null;
  markers: readonly EditorMarker[];
  revealLine?: { line: number; nonce: number };
  label: string;
};
```

- **Carregamento sob demanda.** O Monaco entra por `import()` dinâmico na primeira montagem e nunca vai para o chunk inicial. Enquanto carrega, aparece um `<pre>` com o código em `--font-mono`, no tamanho do editor, para nada pular quando o Monaco chegar.
- **Só o necessário.** Carregue só a API do editor e as linguagens JavaScript e JSON, e não o pacote inteiro.
- **Workers do próprio site.** Os workers vêm de `?worker` do Vite, configurados em `self.MonacoEnvironment.getWorker`. Nada sai para CDN: a CSP do site vai ter `worker-src 'self' blob:` (M2-11).
- **Tipos da API.**
  - `@oleh-wallpapers/engine/wallpaper-api.d.ts?raw` entra como extra lib do JavaScript, com `checkJs` ligado.
  - Quando `manifest` muda, a extra lib dos params é trocada pelo `paramsDeclaration(manifest)`. Exporte a função no `index.ts` do engine.
  - `main`, `frame`, `setup` e `resize` precisam ter `cell`, `ctx`, `state` e `grid` tipados sem JSDoc nenhum. Escolha o jeito e explique no relatório. Uma saída é uma extra lib que declara a assinatura dos exports esperados, ou um modelo com `@ts-check` implícito.
- **Tema.** `monacoTheme(theme: Theme)` é uma função pura que gera o tema do Monaco a partir do objeto `Theme`, conforme o `design.md`. O editor usa o tema de `useTheme()`.
- **`markers`.** Viram marcadores de erro do Monaco, com a linha inteira em `danger` a 10%. `revealLine` rola até a linha e põe o cursor nela. O `nonce` permite repetir a mesma linha.
- **Desfazer e cursor.** O modelo é criado uma vez por montagem. Um `value` vindo de fora, diferente do atual, troca o texto sem destruir o modelo nem o histórico de desfazer.
- **Acessibilidade.** O editor tem `ariaLabel` igual a `label`.

### `ManifestEditor`

```ts
type ManifestEditorProps = {
  value: string;
  onChange: (text: string, parsed: Result<Manifest, readonly ManifestError[]>) => void;
  label: string;
};
```

- Usa a mesma montagem do Monaco, com a linguagem JSON.
- A cada mudança, faz `JSON.parse` e depois `parseManifest`. Erro de sintaxe JSON vira um `ManifestError` com caminho vazio.
- Os erros aparecem como marcadores na linha do caminho, quando der para achar, e numa lista abaixo do editor, com o caminho em mono.

## Testes

O Monaco não roda em jsdom. Teste em jsdom o que é lógica pura:

- `monacoTheme`: as cores vêm do tema, e trocar o tema troca as cores;
- a validação do manifest: JSON inválido, manifest inválido e manifest válido;
- o mapeamento de um caminho de erro (`params.speed.max`) para uma linha do texto;
- a montagem das extra libs a partir do manifest.

O Monaco de verdade fica provado na página de amostras com Playwright (ver Verificação).

## Página de amostras

`specimen/code-editor.html` mostra os dois editores lado a lado, com o código e o manifest do plasma de `@oleh-wallpapers/wallpapers`. Tem também um botão que põe um marcador de erro na linha 3 e outro que revela a linha 3.

## Fora do escopo

- As abas Código/Manifest e o layout (M2-10).
- Ligar o editor ao `Preview` (M2-10).
- Autoria em TypeScript.

## Commits esperados

1. `feat(engine): export the params declaration`
2. `feat(ui): add the code editor with the wallpaper api types`
3. `feat(ui): add the manifest editor with live validation`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Na página de amostras, com Playwright no Edge:
  - digitar `ctx.` mostra `time` na lista de sugestões;
  - `ctx.params.` mostra `speed` e `scale` do plasma;
  - `ctx.tiem` ganha sublinhado de erro;
  - um manifest com `"fps": 100` mostra o erro na lista.

  Mande prints e diga os caminhos.
- `pnpm build:web` passa. Diga o tamanho do chunk inicial antes e depois da mudança: ele não pode crescer com o Monaco, porque a web ainda não importa o editor. Diga também o tamanho do chunk do Monaco na página de amostras construída (`vite build` com a página como entrada, no scratchpad).
- Nenhuma requisição sai do `localhost` na página de amostras.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/code-editor
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
