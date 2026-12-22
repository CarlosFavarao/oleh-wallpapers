# M2-11 · CSP do site e deploy no GitHub Pages

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m2/pages` |
| Base | `main` |
| Depende de | M2-10 (merged) |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | nenhuma |
| Status | pendente |

## Objetivo

Publicar o playground em `https://carlosfavarao.github.io/oleh-wallpapers/` a cada merge em `main`, com uma CSP que deixa o código do wallpaper sem rede.

Fecha os itens "CSP do site publicado" e "Deploy no GitHub Pages" do ROADMAP (M2). O operador autorizou o deploy a cada merge em 2026-12-22.

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/decisions/0003-user-code-in-worker.md` e `docs/decisions/0007-runtime-worker-bootstrap.md`, inteiras. A ADR 0007 explica por que só a CSP segura o `import()` de uma URL externa
- `docs/ARCHITECTURE.md`, seção "Segurança da janela de wallpaper"
- `docs/plans/M2.md`, linhas "CSP no Pages" e "Fontes da interface" das decisões, e os riscos
- `packages/engine/src/runtime/isolated-worker.ts` e `worker.ts`
- `packages/ui/src/code-editor/monaco-runtime.ts`, que cria os workers do Monaco
- `.github/workflows/ci.yml`, para copiar o padrão de setup

## Por que a CSP é do jeito que é

- O Pages não deixa mandar cabeçalhos HTTP. A CSP vai num `<meta http-equiv="Content-Security-Policy">`, que precisa ser o primeiro filho do `<head>`, antes de qualquer `<script>`, `<style>` ou `<link>`.
- O Worker do wallpaper nasce de um blob e herda a CSP da página (ADR 0007). Por isso `connect-src 'none'` na página vale para o código do usuário.
- Os workers do Monaco nascem de URL do próprio site (`?worker`). Eles precisam de `worker-src 'self'` e não herdam a CSP, o que é aceitável porque são código nosso. O Worker do wallpaper não consegue criar outro Worker, porque o escopo dele é limpo antes do `import`.
- O Monaco injeta estilos inline, e o `index.html` tem um `<style>` de fundo: `style-src` precisa de `'unsafe-inline'` (dívida já anotada no plano).
- Em dev, o `@vitejs/plugin-react` injeta um `<script>` inline e o HMR usa WebSocket. A CSP entra só no build. A prova de que ela funciona é feita no `vite preview`, que serve o build.

## Escopo

**Pode editar:**

- `apps/web/vite.config.ts`: um plugin pequeno, `apply: "build"`, que insere a CSP no `index.html` pelo `transformIndexHtml`
- um arquivo novo em `apps/web/` (fora de `src/`, por exemplo `apps/web/csp.ts`) com a política como dado e o teste dele
- `apps/web/index.html`, se precisar
- `apps/web/package.json`, para um script de build do Pages, se ajudar
- `.github/workflows/pages.yml` (novo)
- `packages/wallpapers/src/plasma/manifest.json` e `packages/wallpapers/src/rain/manifest.json`: só os `label`, de português para inglês (`Speed`, `Scale`, `Tint`). A interface é em inglês (`design.md`, Texto)
- testes que dependam desses rótulos, se houver

**Não pode editar:**

- `packages/engine/`, `packages/ui/`;
- `.github/workflows/ci.yml` e `desktop.yml`;
- `docs/`.

Se a CSP exigir mudar o engine ou a ui (um recurso que ela bloqueia e que não dá para trocar por configuração), pare com `BLOCKED` e diga qual e por quê.

## O que construir

### A política

Ponto de partida. Mude só com motivo, e diga qual no relatório:

```text
default-src 'self';
script-src 'self' blob:;
worker-src 'self' blob:;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'none';
object-src 'none';
base-uri 'none';
form-action 'none'
```

- Nada de `'unsafe-eval'`, de `'unsafe-inline'` em `script-src` e de origem externa.
- `frame-ancestors` não funciona em `<meta>`. Não coloque.
- Se o app de verdade precisar de `connect-src` (um `fetch` nosso que você ache), troque por outro caminho ou pare com `BLOCKED`. `connect-src 'self'` deixaria o wallpaper falar com qualquer coisa da mesma origem, e no `github.io` a origem é dividida com outros sites do mesmo dono.

### O plugin

- A política fica num só lugar, como dado (uma lista de diretivas), e o plugin a serializa.
- O plugin insere o `<meta>` como primeiro filho do `<head>`.

### A base do Pages

- O site publicado fica em `/oleh-wallpapers/`. A `base` padrão continua `/`, para o `pnpm dev` e o `pnpm build:web` do CI não mudarem.
- O build do Pages passa a base pela CLI do Vite (`--base=/oleh-wallpapers/`) ou por um script `build:pages` no `apps/web/package.json`. Escolha um e diga qual.
- Confira que nada no app usa caminho absoluto que ignore a base: o favicon, as fontes, os workers do Monaco, o worker do runtime e o `history.replaceState`.

### O workflow

`.github/workflows/pages.yml`:

- Dispara em `push` para `main` e em `workflow_dispatch`.
- Permissões no topo: `contents: read`. No job de deploy: `pages: write`, `id-token: write`.
- `concurrency` com grupo `pages` e `cancel-in-progress: false`, para um deploy não cortar outro no meio.
- Job `build`: o mesmo setup do `ci.yml` (checkout, pnpm, Node 26 com cache, `pnpm install --frozen-lockfile`), o build com a base do Pages e `actions/upload-pages-artifact` com `apps/web/dist`.
- Job `deploy`: `needs: build`, `environment: github-pages` com a URL de saída do passo, e `actions/deploy-pages`.
- Use a versão maior mais recente de cada action do Pages. Descubra com `git ls-remote --tags https://github.com/actions/upload-pages-artifact` (idem `deploy-pages`). `gh api` é negado neste repositório.
- Não use `actions/configure-pages` com `enablement`: o `GITHUB_TOKEN` não tem permissão para ativar o Pages. O operador ativa o Pages nas configurações do repositório.

## Testes

- A política serializada: começa com `default-src 'self'`, tem `connect-src 'none'`, não tem `unsafe-eval`, e `script-src` não tem `unsafe-inline`.
- O plugin: dado um `index.html` com `<style>` e `<script>` no `<head>`, o `<meta>` sai antes de todos.

## Fora do escopo

- Domínio próprio.
- Página 404 e rotas: o app é uma página só.
- Service worker e modo offline.
- Lighthouse e o GIF, que são do fechamento do M2.

## Commits esperados

1. `fix(wallpapers): label the example params in english`
2. `feat(web): add the content security policy to the build`
3. `feat(web): deploy the playground to github pages`

## Verificação

- `pnpm check:js`, `pnpm test` e `pnpm build:web` passam.
- O `index.html` do build tem o `<meta>` como primeiro filho do `<head>`. Mostre o trecho.
- Faça o build com a base do Pages e sirva com `vite preview --base=/oleh-wallpapers/` numa porta só sua. Com Playwright no Edge, em `http://localhost:<porta>/oleh-wallpapers/`, conte o resultado de cada passo:
  1. A página abre com as fontes da Galeria, e o plasma roda.
  2. A aba Code abre o Monaco com autocomplete (os workers dele carregam).
  3. Rode o fluxo da Verificação do M2: criar pelo "+" em modo grade, trocar o código, mexer num parâmetro, exportar, remover, importar de volta e recarregar.
  4. Durante tudo isso, nenhum evento `securitypolicyviolation` e nenhum erro no console. Registre os eventos com um listener na página.
  5. Um wallpaper cujo `setup` faz `await import("https://example.com/x.js")` mostra erro no preview, e o Playwright não vê nenhuma requisição para `example.com` (`page.on("request")`). Faça o mesmo com um `fetch` e um `new WebSocket` para fora (o escopo limpo já remove os dois; confira que mostram erro e que não sai requisição).
  6. Nenhuma requisição sai de `localhost`.
- O workflow passa no `actionlint`, se você conseguir rodá-lo sem instalar nada global (por exemplo com `pnpm dlx`). Se não, diga que não rodou.
- Não dá para rodar o deploy de verdade antes do merge. Diga isso no relatório.
- Mate só os processos que você abriu, pelo PID. Nunca `taskkill /IM node.exe`.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/pages
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
