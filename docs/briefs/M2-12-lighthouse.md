# M2-12 · Lighthouse de performance ≥ 90

| Campo | Valor |
| --- | --- |
| Thread | web |
| Branch | `m2/lighthouse` |
| Base | `main` |
| Depende de | M2-11 (merged) |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Opus (trabalho de performance, `.claude/pstack-models.md`) |
| Skills | `/frontend-design` só se mexer na aparência, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Levar a performance do Lighthouse na página inicial a 90 ou mais, sem piorar o que o usuário vê. Fecha o item "Lighthouse de performance ≥ 90" da Verificação do M2.

## O que já se mediu

Lighthouse 13.9.1 no Edge headless, no site publicado (`https://carlosfavarao.github.io/oleh-wallpapers/`), em 2026-12-23:

| Perfil | Performance | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- |
| mobile (padrão) | 77 | 1.7 s | 1.7 s | 860 ms | 0.061 | 3.6 s |
| desktop | 77 | 0.2 s | 0.2 s | 540 ms | 0.001 | 1.2 s |

Acessibilidade e boas práticas: 100 nos dois.

O TBT derruba a nota. Tarefas longas no perfil mobile:

- **437 ms no chunk `index`, a 1,7 s:** a avaliação do módulo, o render do React e o construtor do `GlyphRenderer` (`getContext("webgl2")` e `createPipeline`, com a compilação dos shaders). Num perfil da CPU com throttling 4x, o construtor sozinho deu cerca de 370 ms. O Chrome headless usa GL emulado por software, e é isso que o Lighthouse mede.
- **400 ms no `monaco-runtime`, a 6,7 s:** a aba Code abre por padrão, e o Monaco (887 KB transferidos) carrega e monta logo no início. Só a leitura de fontes do Monaco (`readFontInfo`) leva cerca de 145 ms.
- Duas tarefas menores, de 132 ms e 95 ms.

O Lighthouse estima 710 KiB de JavaScript sem uso, quase tudo do Monaco.

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, seções Movimento, Componentes (editor) e Acessibilidade
- `docs/plans/M2.md`: a decisão "Editor de código" e o risco "Monaco pesa e derruba o Lighthouse"
- `packages/ui/src/code-editor/` (`code-editor.tsx`, `load-monaco.ts`, `editor-surface.tsx`)
- `packages/engine/src/renderer/glyph-renderer.ts` e `grid-pipeline.ts`
- `apps/web/src/playground/`, para ver como o editor e o preview são montados

## Direção

Meça antes de mudar e depois de cada mudança. As duas frentes abaixo são as hipóteses mais fortes, não ordens. Se o perfil mostrar outra coisa, siga o perfil e explique no relatório.

### 1. Monaco só quando o usuário vai editar

- Até o Monaco montar, o `CodeEditor` mostra o código numa superfície estática com a mesma aparência: mesma fonte, mesmas cores do tema, números de linha e rolagem. O usuário não pode perceber a troca. Sem layout shift.
- O Monaco carrega na primeira intenção de editar: ponteiro sobre a área, foco (Tab), clique. Também carrega quando algo precisa dele: "Go to line" ou um marcador de erro.
- O código e o estado não se perdem na troca: posição de rolagem e, se houver, a linha pedida pelo "Go to line".
- Acessibilidade: a superfície estática é alcançável pelo teclado. Ao receber foco, ela entrega o foco ao Monaco assim que ele monta. Leitor de tela lê o código como texto.
- Se não der para esconder a troca, carregar em `requestIdleCallback` depois do primeiro frame é a segunda opção. Explique por que a primeira não deu.

### 2. Construção do renderer em pedaços

- A compilação dos shaders não deve travar a thread principal numa tarefa só. Caminhos possíveis:
  - `KHR_parallel_shader_compile`: compilar, conferir `COMPLETION_STATUS_KHR` nos frames seguintes e só então linkar e desenhar;
  - separar a criação do contexto, a compilação e o atlas em tarefas diferentes.
- O contrato do `GlyphRenderer` com quem o usa (`Preview`, desktop) não muda de forma visível. Se ficar assíncrono por dentro, o primeiro frame espera o pipeline. A perda e restauração de contexto (testes do M2-02) continuam passando.
- Se o atlas de glifos também pesar no perfil, trate-o do mesmo jeito.

### Outras alavancas, só se o perfil pedir

- `modulepreload` ou ordem de carga do chunk inicial.
- Fontes: `font-display` e o que carrega antes do primeiro paint.
- Nada de cortar recurso visível para ganhar nota.

## Escopo

**Pode editar:**

- `packages/ui/src/code-editor/`
- `packages/engine/src/renderer/`
- `apps/web/src/` e `apps/web/vite.config.ts`, se a medição pedir
- os testes e as páginas de amostra desses módulos

**Não pode editar:**

- `docs/`;
- a API pública do engine de um jeito que mude o contrato do wallpaper (`docs/wallpaper-api.md`);
- a CSP (`apps/web/csp.ts`).

Se a meta exigir uma dessas coisas, pare com `BLOCKED` e diga o quê, com os números.

## Testes

- `CodeEditor`: antes da intenção de editar, o Monaco não carrega. Depois dela, carrega uma vez só. "Go to line" carrega e posiciona.
- Renderer: os testes de navegador existentes continuam passando. Se a compilação ficar assíncrona, um teste prova que o primeiro frame só sai com o pipeline pronto e que nenhum frame sai em branco por causa disso.

## Commits esperados

Um por mudança medida, cada um com o antes e o depois do Lighthouse no corpo da mensagem. Por exemplo:

1. `perf(ui): load the code editor on first intent to edit`
2. `perf(engine): compile the glyph shaders without blocking the main thread`

O tipo `perf` é aceito pelo commitlint. Os escopos são os de sempre (`ui`, `engine`, `renderer`, `web`). O corpo tem no máximo 72 colunas por linha.

## Verificação

- `pnpm check:js`, `pnpm test` e `pnpm build:web` passam.
- Lighthouse, sempre no build do Pages: `pnpm --filter @oleh-wallpapers/web build:pages` e depois `vite preview --base=/oleh-wallpapers/` numa porta só sua. Comando: `pnpm dlx lighthouse@13.9.1 <url> --only-categories=performance,accessibility,best-practices --chrome-flags="--headless=new"`, com `CHROME_PATH` apontando para o Edge. Rode 3 vezes em cada perfil (mobile e `--preset=desktop`) e informe a mediana e as métricas da mediana, antes e depois. Para comparar com a tabela acima, rode também o `main` local do mesmo jeito: o preview local não é o `github.io`.
- Meta: performance mobile ≥ 90, com acessibilidade e boas práticas em 100. Se a meta mobile não der por causa do GL em software, diga o número, o que sobrou no perfil e o que custaria, e entregue o melhor que conseguir sem gambiarra.
- Com Playwright no Edge, no mesmo preview:
  - o fluxo da Verificação do M2: criar pelo "+" em modo grade, trocar o código, mexer num parâmetro, exportar, remover, importar de volta e recarregar;
  - a troca da superfície estática pelo Monaco: print antes e depois, na mesma posição; a diferença visual deve ser nenhuma ou quase nenhuma;
  - "Go to line" a partir de um erro de runtime;
  - console sem erros e nenhum `securitypolicyviolation`.

  Diga os caminhos dos prints.
- Mate só os processos que você abriu, pelo PID. Nunca `taskkill /IM node.exe`.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/lighthouse
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu, com a tabela antes/depois do Lighthouse>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
