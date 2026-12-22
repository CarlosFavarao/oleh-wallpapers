# M2-04 · Contrato da UI: temas, escala, primitivos e `LibraryStore`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/ui-contract` |
| Base | `main` |
| Depende de | M2-01 (merged) |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Construir a base comum de `packages/ui` para os componentes M2-05 a M2-09, que rodam em paralelo depois deste brief:

- o sistema de temas com a Galeria;
- a escala compartilhada;
- os primitivos de controle;
- a interface `LibraryStore`.

Ao final, uma página de amostras mostra tudo isso no tema Galeria. Fecha o item "Interface `LibraryStore`" do ROADMAP (M2) e prepara os outros itens de `packages/ui`.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md`, inteiro. Ele manda nas cores, fontes, tamanhos e desenho dos controles.
- `docs/decisions/0009-ui-themes.md`
- `docs/ARCHITECTURE.md`, seção `packages/ui`
- `docs/wallpaper-api.md`, seção dos tipos de `params` (`number`, `boolean`, `color`, `select`), para os primitivos servirem ao `ParamsPanel`
- `packages/engine/src/index.ts` (tipos públicos, em especial `WallpaperPackage` e `Result`)
- `docs/design/b-galeria.png` (o esboço)

## Escopo

**Pode editar:**

- `packages/ui/src/theme/` (novo)
- `packages/ui/src/primitives/` (novo)
- `packages/ui/src/library-store/` (novo)
- `packages/ui/specimen/` (novo): a página de amostras
- `packages/ui/package.json` (dependências, scripts, `exports` por pasta)
- `packages/ui/tsconfig.json`, `packages/ui/vitest.config.ts`, `packages/ui/src/test-setup.ts`
- lockfile

**Não pode editar:**

- `packages/ui/src/index.ts`: só o M2-10 edita;
- `apps/`, `packages/engine/`, `packages/wallpapers/`;
- `docs/` e qualquer coisa fora da lista acima.

Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

### 1. Temas (`src/theme/`)

Esboço de tipos. Os nomes podem mudar se ficarem melhores, mas a forma fica:

```ts
type Hex = `#${string}`;

type ColorToken =
  | "bg" | "surface" | "raised" | "line" | "line-strong"
  | "text" | "text-muted" | "accent" | "on-accent"
  | "danger" | "success" | "stage";

type CodeToken = "keyword" | "string" | "number" | "type" | "function" | "comment" | "plain";

type Theme = {
  readonly id: string;
  readonly label: string;
  readonly colorScheme: "dark" | "light";
  readonly colors: Readonly<Record<ColorToken, Hex>>;
  readonly fonts: Readonly<{ display: string; body: string; mono: string }>;
  readonly shape: Readonly<{ radiusControl: string; radiusPanel: string; radiusStage: string; shadowStage: string; backdrop: string }>;
  readonly code: Readonly<Record<CodeToken, Hex>>;
  readonly loadFonts: () => Promise<unknown>;
};
```

- **`themes/galeria.ts`** tem exatamente os valores do `design.md`. `loadFonts` faz `import()` de um módulo que importa só os pesos listados lá, do `@fontsource`.
- **O registro** (`registry.ts`) exporta `themes` (só a Galeria por enquanto), `defaultTheme` e `findTheme(id: string): Theme | undefined`.
- **`applyTheme(root: HTMLElement, theme: Theme)`** faz três coisas:
  - escreve cada token como variável CSS, com os nomes da tabela do `design.md` (`--color-bg`, `--font-display`, `--radius-control`, `--shadow-stage`, `--backdrop`...);
  - põe `data-theme` com o id;
  - põe `style.colorScheme`.

  Ao trocar de tema, nenhuma variável do tema anterior pode sobrar com valor velho. As cores de sintaxe não viram variável CSS: o M2-06 lê do objeto.
- **`ThemeProvider({ theme, children })`** aplica o tema no `document.documentElement` e chama `loadFonts`. **`useTheme()`** devolve o tema ativo.
- **`scale.css`** declara a escala compartilhada do `design.md`:
  - os tamanhos de texto, os espaços, as durações e a curva;
  - a regra de `prefers-reduced-motion`;
  - o estilo base do `body` (fundo `--backdrop`, cor `--color-text`, fonte `--font-body`, `--text-md`, altura de linha 1.5).

### 2. Teste de contraste

Em `theme/contrast.ts`:

- a função de razão de contraste da WCAG 2.x, a partir de dois `Hex`;
- a lista de pares exigidos, tirada da seção Acessibilidade do `design.md`.

O teste percorre **todos os temas de `themes`**, e a mensagem de falha diz o tema, o par e a razão encontrada.

A função de contraste tem teste próprio com valores conhecidos:

- preto sobre branco dá 21;
- `#777777` sobre branco dá cerca de 4,48.

### 3. Primitivos (`src/primitives/`)

Cada primitivo é um componente React com CSS Module. Os valores vêm só das variáveis do tema e da escala. Cada um marca suas partes com `data-part` e segue a tabela Componentes do `design.md`.

| Primitivo | Base nativa | Notas |
| --- | --- | --- |
| `Button` | `<button>` | `variant: "default" \| "primary"`. `type="button"` por padrão |
| `Tabs` | `role="tablist"`, `tab` e `tabpanel` | Setas esquerda e direita trocam a aba, e `Home`/`End` vão às pontas. Controlado (`value`, `onChange`) |
| `ChipGroup` | `role="radiogroup"` com `role="radio"` | Para `select`. Navegação por setas |
| `Slider` | `<input type="range">` | `min`, `max`, `step`, rótulo e o valor em mono ao lado |
| `Switch` | `<button role="switch" aria-checked>` | Para `boolean` |
| `ColorField` | `<input type="color">` estilizado como amostra redonda | O hex aparece em mono ao lado |
| `TextField` | `<input>` | Rótulo associado |
| `Callout` | `<div role="alert">` | `tone: "danger"`. Título, mensagem e uma ação opcional ("ir para a linha 12") |

- Todo controle tem rótulo acessível, foco visível só em `:focus-visible` e altura mínima de 32px.
- Os testes usam Testing Library e testam comportamento: teclado nas abas e chips, `onChange` com o valor certo, `aria-checked` do switch e o rótulo encontrado por `getByLabelText`/`getByRole`.

### 4. `LibraryStore` (`src/library-store/`)

O adaptador de persistência que a `Library` (M2-08) recebe. O web implementa com IndexedDB (M2-09), e o desktop, com comandos Tauri (M4).

```ts
type WallpaperId = string & { readonly __brand: "WallpaperId" };

type LibraryEntry = {
  readonly id: WallpaperId;
  readonly origin: "example" | "user";
  readonly updatedAt: number;
  readonly pkg: WallpaperPackage;
};

type LibraryStoreError = { readonly kind: "unavailable" | "quota" | "corrupt"; readonly message: string };

interface LibraryStore {
  list(): Promise<Result<readonly LibraryEntry[], LibraryStoreError>>;
  get(id: WallpaperId): Promise<Result<LibraryEntry | undefined, LibraryStoreError>>;
  put(entry: LibraryEntry): Promise<Result<void, LibraryStoreError>>;
  remove(id: WallpaperId): Promise<Result<void, LibraryStoreError>>;
}
```

- `newWallpaperId()` gera um id com `crypto.randomUUID()`.
- `createMemoryLibraryStore(initial?)` é uma implementação em memória, para testes e para a página de amostras.
- `describeLibraryStoreContract(name, makeStore)` é a suíte de testes que toda implementação tem que passar, exportada para o M2-09 e o M4 reusarem:
  - `put` e depois `get` devolve a mesma entrada;
  - `put` com um id que já existe substitui a entrada;
  - `list` vem em ordem de `updatedAt`, do mais novo para o mais velho;
  - `remove` de um id que não existe não é erro;
  - mudar o objeto devolvido não altera o que está guardado.

  A implementação em memória roda essa suíte.
- `Result` vem de `@oleh-wallpapers/engine`. Se o engine não exportar algo necessário, pare com `BLOCKED`.

### 5. Página de amostras (`specimen/`)

`pnpm --filter @oleh-wallpapers/ui specimen` sobe um Vite com uma página que mostra, no tema Galeria:

- as cores com o nome do token;
- as três fontes;
- a escala de texto;
- todos os primitivos em todos os estados (normal, foco, desativado, primário);
- um `Callout` de erro.

É ela que prova que o sistema funciona: o operador e o review olham por ela. Não é parte do site publicado.

### Decisões já tomadas

- Estilo por CSS Modules, com valores só das variáveis. Nada de Tailwind ou CSS-in-JS.
- Cada pasta é exportada pelo próprio caminho em `package.json` (`"./theme"`, `"./primitives"`, `"./library-store"`), porque só o M2-10 edita `src/index.ts`.
- Sem troca de tema na interface e sem escolha salva entre visitas: entram com o segundo tema (ADR 0009).

## Fora do escopo

- `Preview`, `CodeEditor`, `ParamsPanel` e `Library` (M2-05 a M2-08).
- A implementação em IndexedDB (M2-09).
- O tema do Monaco (M2-06 deriva do objeto `Theme`).
- Os temas Fósforo e Papel.

## Commits esperados

Um por mudança lógica, teste junto do comportamento, todo commit compila e passa.

1. `feat(ui): add the theme system with the galeria theme`, com o tema, o registro, `applyTheme`, o provider, a escala, as fontes e o teste de contraste
2. `feat(ui): add the control primitives`
3. `feat(ui): define the library store contract`
4. `feat(ui): add a specimen page for the theme and primitives`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Mudar `text-muted` da Galeria para `#5e5446` faz o teste de contraste falhar com uma mensagem legível. Confira, desfaça e mostre a mensagem no relatório.
- Rode a página de amostras e tire um print de 1440×900 com Playwright. O `playwright` resolve a partir de `packages/engine`, e o Edge é `channel: "msedge"`. Salve o print fora do repositório e diga o caminho no relatório.
- O console da página de amostras fica sem erros e avisos. Nenhuma requisição sai para fora do `localhost`: as fontes vêm do próprio Vite.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/ui-contract
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
