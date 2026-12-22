# M2-08 · `Library`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/library` |
| Base | `main` |
| Depende de | M2-02, M2-04 (merged) |
| Pode rodar junto com | M2-05, M2-06, M2-07, M2-09 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

A biblioteca de wallpapers do playground, em duas formas:

- o trilho estreito da Galeria;
- o painel completo de cards.

As duas operam sobre um `LibraryStore` qualquer: importar `.oleh`, exportar, duplicar e remover. Fecha o item "`Library` com cards, importar `.oleh`, exportar, duplicar, remover" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, em especial o layout de referência (trilho da biblioteca) e a tabela Componentes
- `docs/wallpaper-api.md`, seções manifest.json (regras de `id` e `name`) e Pacote `.oleh` (limites)
- `docs/plans/M2.md`, decisão sobre as miniaturas da `Library`
- `packages/engine/src/package/` (`readPackage`, `writePackage`, `PackageError`)
- `packages/ui/src/library-store/` e `packages/ui/src/primitives/`

## Escopo

**Pode editar:**

- `packages/ui/src/library/` (novo)
- `packages/ui/specimen/library.html` e `packages/ui/specimen/library.tsx` (novos)

**Não pode editar:**

- `packages/ui/src/index.ts`, `packages/ui/package.json`, `library-store/` e os primitivos;
- `apps/`, `packages/engine/`;
- `docs/`.

Se precisar, pare com `BLOCKED`.

## O que construir

```ts
type LibraryProps = {
  store: LibraryStore;
  revision: number;
  activeId: WallpaperId | null;
  onOpen: (entry: LibraryEntry) => void;
  onCreate: () => void;
};
```

`LibraryRail` e `LibraryPanel` recebem as mesmas props. `LibraryPanel` recebe também `onClose`, e `LibraryRail` recebe `onShowAll`. A lógica comum fica num hook `useLibrary(store, revision)`, testado sozinho.

### O que o hook faz

- **Carregar.** Lê `store.list()` ao montar e sempre que `revision` muda. Um `revision` novo é como o layout avisa que salvou algo.
- **Importar.** Recebe um `File`, lê os bytes e chama `readPackage`.
  - Erros do pacote aparecem num `Callout`, com o arquivo e a mensagem de cada um.
  - Um pacote válido vira uma entrada nova com `origin: "user"` e `id` de `newWallpaperId()`.
  - Se já existir uma entrada do usuário com o mesmo `manifest.id`, a interface pergunta "Replace" ou "Keep both". "Keep both" troca o `manifest.id` por um livre com sufixo `-2`, `-3`... e põe " (2)" no nome, sempre dentro das regras da spec: até 48 caracteres no id e 60 no nome.
  - Um exemplo nunca é substituído. A colisão com um exemplo sempre vira "Keep both".
- **Exportar.** Chama `writePackage`. Um erro de limite aparece no `Callout`. Com sucesso, baixa `<manifest.id>-<version>.oleh` por um link com object URL, revogado depois.
- **Duplicar.** Cria uma cópia do usuário, com `manifest.id` livre e nome com " (copy)", seguindo as mesmas regras de tamanho.
- **Remover.** Só vale para entradas do usuário, e um exemplo não tem a ação. O card some na hora, e uma barra "Removed <name> · Undo" fica 6 segundos. "Undo" põe a entrada de volta com `put`.
- **Erros do store** (`unavailable`, `quota`, `corrupt`) aparecem no `Callout` com o que fazer, sem quebrar a lista.

### `LibraryRail` (72px, do `design.md`)

- a marca da Galeria no topo;
- uma miniatura de 44px por entrada, a ativa com contorno do acento;
- o botão "+" tracejado, que chama `onCreate`;
- um botão que abre o painel.

Cada miniatura é um botão com o nome como rótulo acessível e um tooltip nativo.

### `LibraryPanel`

- uma grade de cards, cada um com a miniatura, o nome em display itálico, o autor e a versão em mono;
- as ações Open, Duplicate, Export e Remove;
- no topo, "Import .oleh" (um `<input type="file" accept=".oleh">` com rótulo, acionado por um `Button`) e "New wallpaper".

O painel fecha com `Esc` e devolve o foco a quem o abriu.

### Miniaturas

- Um wallpaper com `preview.webp` mostra a imagem por object URL, revogado ao desmontar, com `width`, `height` e `alt` vazio porque o nome já está ao lado.
- Sem imagem, a miniatura é um quadro fixo em texto, sem WebGL nem Worker: uma grade pequena de caracteres gerada de forma determinística do `manifest.id`, nas cores `render.background` e `render.foreground` do manifest. Todo card de um mesmo wallpaper sai igual.

## Testes

Com Testing Library, em jsdom, usando `createMemoryLibraryStore`:

1. A lista mostra as entradas, e um `revision` novo recarrega.
2. Importar um `.oleh` válido, feito com `writePackage` no teste, cria uma entrada. Um arquivo inválido mostra os erros.
3. Colisão de `manifest.id`: "Keep both" gera um id e um nome válidos, e "Replace" substitui.
4. Exportar chama o download com o nome certo. Use um stub de `URL.createObjectURL`.
5. Duplicar gera um id livre. Duplicar a cópia de novo gera outro id livre.
6. Remover some com o card. "Undo" volta. Depois de 6 segundos (fake timers), a entrada fica removida no store.
7. Um exemplo não tem "Remove".
8. Um store que devolve `unavailable` mostra a mensagem.
9. A miniatura de texto é a mesma para o mesmo id.

## Página de amostras

`specimen/library.html` mostra o trilho e o painel sobre um store em memória, com plasma e rain como exemplos e duas entradas do usuário. Tem também um botão "Simulate quota error".

## Fora do escopo

- Abrir no editor e criar a partir de modelo: só os callbacks (M2-10).
- IndexedDB (M2-09).

## Commits esperados

1. `feat(ui): add the library hook over a library store`
2. `feat(ui): add the library rail and panel`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Prints de 1440×900 da página de amostras, com o trilho e o painel aberto. Diga os caminhos.
- Na página de amostras, exporte um wallpaper e importe de volta. Conte no relatório como fez, com Playwright.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/library
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
