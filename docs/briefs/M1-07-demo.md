# M1-07 · Demo do engine

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m1/demo` |
| Base | `main` |
| Depende de | M1-03, M1-05, M1-06 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

`pnpm dev:web` mostra os dois exemplos da spec animando em tela cheia. Fecha os itens de Verificação do M1 no ROADMAP que dependem de ver o engine rodando.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/ARCHITECTURE.md`, seções packages/engine e apps/web
- `docs/wallpaper-api.md`, seção Exemplos
- `packages/engine/src/runtime/` e `packages/engine/src/renderer/`, só as classes `WallpaperHost` e `GlyphRenderer`

## Escopo

**Pode editar:**

- `packages/engine/src/index.ts` e o teste dele
- `packages/wallpapers/`
- `apps/web/`
- `pnpm-lock.yaml`

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

**Sobre `docs/design.md`:** o arquivo ainda não existe e isso não bloqueia este brief. A demo é uma ferramenta de verificação, sem decisão visual, e o M2 a substitui. Use controles nativos sem estilo e não use `/frontend-design`.

## O que construir

### API pública do engine

- `src/index.ts` exporta o que os apps precisam: `API_VERSION`, `Result`, `GridBuffers`, `Manifest` e os tipos de parâmetro, `parseManifest`, `resolveParams`, `readPackage`, `writePackage`, `WallpaperHost`, `GlyphRenderer` e os tipos das opções, eventos e layout. Nada interno, como o protocolo, a tabela do atlas ou o `manifestSchema`: parte das regras vive em `parseManifest`.

### Exemplos

- `packages/wallpapers/src/plasma/` e `src/rain/`, com `manifest.json` e `main.js` copiados da spec sem mudança.
- O pacote expõe os arquivos com `"exports": { "./*": "./src/*" }`.
- Um teste em Node percorre `src/*/`: todo manifest passa em `parseManifest`, e o `id` é o nome da pasta.

### Demo

- Substitui o conteúdo de `App` em `apps/web`. Canvas cobrindo a janela, com um `select` de wallpaper, um botão de pausa e um controle para `speed` por cima.
- Opções do `select`: `plasma`, `rain` e `stuck`. O `stuck` é local da demo: anima por um segundo e entra em `while (true) {}`. `?wallpaper=<id>` na URL escolhe o inicial.
- Importa manifest e código como dados e passa o manifest por `parseManifest`. O `main.js` entra como texto (`?raw`) e só roda dentro do `WallpaperHost`. Nunca importe o módulo na página.
- O tamanho vem de um `ResizeObserver`, em pixels físicos. A ordem é `renderer.resize`, depois `host.resize` com o layout devolvido.
- Um elemento `output` mostra `cols × rows`, frames desenhados e, quando para, o motivo e a mensagem. Erros e avisos também aparecem ali.
- Funciona com `StrictMode`: montar, desmontar e montar de novo não deixa Worker vivo nem contexto WebGL sobrando.

## Fora do escopo

- `Preview`, painel de parâmetros completo, editor e biblioteca (M2)
- CSP e deploy do site (M2)
- Estilo visual

## Commits esperados

1. `feat(engine): export public api`
2. `feat(wallpapers): add plasma and rain examples`
3. `feat(web): add engine demo page`

## Verificação

- `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm test` e `pnpm build:web` terminam com código 0
- Com `pnpm dev:web` aberto em um navegador controlado por script (o `playwright` já está no repositório, com `channel: "msedge"`):
  - `plasma` e `rain` mudam de imagem entre duas capturas, sem erro no console
  - `stuck` mostra o motivo no `output` em até 4 s, e trocar para `plasma` depois disso funciona
  - Redimensionar a janela muda `cols × rows`, e a imagem continua
  - Pausar congela o contador de frames
- Salve as capturas na pasta temporária do sistema, abra e descreva o que viu, com os caminhos
- Encerre o servidor no fim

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
