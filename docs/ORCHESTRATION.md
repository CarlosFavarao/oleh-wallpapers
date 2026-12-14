# Orquestração

Como o trabalho é dividido entre o orquestrador e as threads. Vale para qualquer sessão, começando do zero.

## Modos de operação

O projeto tem dois modos. O modo vigente está na linha **Modo de orquestração** do `docs/ROADMAP.md`. Os papéis, o catálogo de threads e as regras de paralelismo abaixo valem nos dois.

| | Automático | Manual (T3 Code) |
| --- | --- | --- |
| Quem cria as threads | O orquestrador, com `/swarm` ou `Agent` | O operador, na interface do T3 |
| Onde mora o brief | Colado no prompt da thread | Arquivo em `docs/briefs/`, em `main`, citado pelo prompt |
| Modelo da thread | `.claude/pstack-models.md` | Seletor do T3, escolhido pelo operador |
| Worktree | O orquestrador roda `git worktree add` | **New worktree** do T3, a partir de `main` |
| Papel do orquestrador | Planeja, delega, revisa e integra | Chamado de **planejador**: planeja, escreve briefs, revisa e fecha o ciclo. Não dispara threads de implementação |
| Integração | Rebase local ou PR | PR pelo T3 e merge por rebase no GitHub |
| Quando usar | Operador já domina o ciclo e quer velocidade | Operador está aprendendo a orquestrar |

No modo manual, o planejador pode usar subagentes só para pesquisa e revisão. Tudo o que muda código passa por uma thread que o operador abriu. O passo a passo do operador está em [`T3-GUIDE.md`](T3-GUIDE.md) e os prompts em [`prompts/t3-code.md`](prompts/t3-code.md).

## Papéis

| Papel | Quem | Faz | Não faz |
| --- | --- | --- | --- |
| **Operador** | o dono do projeto | Decide produto e gosto, verifica no Windows real, aprova merges e releases | Escrever código à mão (pode, mas não precisa) |
| **Orquestrador** | sessão principal do Claude Code, em `/poteto-mode`, modelo da sessão (Opus) | Lê o estado, planeja o marco, escreve os briefs, dispara threads, revisa diffs, integra, atualiza ROADMAP, spec e ADRs | Implementar features grandes ele mesmo quando dá para delegar |
| **Thread** | subagente do Claude Code em **Sonnet** (`model: sonnet`), em background, numa worktree própria | Implementa uma unidade de trabalho do catálogo abaixo, com testes, em commits separados | Editar ROADMAP, spec, ADRs, CONVENTIONS ou este arquivo; tocar arquivos fora do escopo do brief; fazer merge |
| **Revisor** | subagentes do pstack (`/no-comments` em Opus; verificação em Sonnet pelo `swarm workers`) | Revisão independente antes do merge | Revisar o próprio trabalho |

Os modelos por papel estão em `.claude/pstack-models.md`. Se o `Agent` recusar `sonnet`, o orquestrador usa o modelo padrão do papel e registra isso no diário de sessões.

## Ritual de sessão do orquestrador

### Ao começar

1. `CLAUDE.md` já foi carregado. Leia `docs/ROADMAP.md` (Estado atual + marco atual).
2. `git status`, `git log --oneline -20`, `git branch -a`, `git worktree list`.
3. Se há branch ou worktree aberta do marco atual, rode o playbook **Session pickup** do poteto-mode antes de qualquer coisa nova.
4. Se o marco atual ainda não tem plano, rode o playbook **Multi-phase plan** e salve o plano em `docs/plans/<marco>.md`. Mostre ao operador e espere o "vai" antes de executar.

### Ao terminar

1. Marque os itens concluídos no ROADMAP (só com a verificação feita).
2. Atualize a tabela **Estado atual** e acrescente uma linha no **Diário de sessões**.
3. Commit `docs(roadmap): ...` e push.
4. Diga ao operador, em poucas linhas: o que fechou, o que ele precisa verificar no Windows, qual é o próximo passo.

## Fluxo de um marco

1. **Plano:** Multi-phase plan → `docs/plans/<marco>.md` com os PRs em ordem, dependências e arquivos de cada um.
2. **Contrato primeiro:** se várias threads vão compartilhar um tipo ou interface, o primeiro PR só cria esses tipos. As threads paralelas partem dele.
3. **Desenho:** para PR que cruza módulos, o orquestrador roda `/architect` e cola o esboço de tipos no brief.
4. **Fan-out:** unidades independentes vão juntas com `/swarm` (uma thread por fatia, cada uma na sua worktree). Unidades dependentes vão em sequência.
5. **Review:** para cada branch pronta, o orquestrador lê o diff, roda `/no-comments` e checa o brief ponto a ponto. Problema vira nova rodada numa thread nova com o brief original + o que falhou.
6. **Integração:** rebase na `main`, CI verde, merge por rebase.
7. **Verificação do marco:** os itens de Verificação do ROADMAP. Os que exigem olho humano no Windows seguem o protocolo abaixo.

## Regras de paralelismo

- **Uma thread, uma worktree, uma branch.** `git worktree add ../oleh-wallpapers-<branch> -b <branch>`. Nada de duas threads na mesma worktree.
- **Escopos de arquivo não se sobrepõem** entre threads simultâneas. Se dois briefs precisam do mesmo arquivo, eles não rodam juntos, ou o arquivo compartilhado sai antes num PR de contrato.
- **Arquivos de registro do Rust e do monorepo** (`src-tauri/src/lib.rs`, `package.json` raiz, `pnpm-lock.yaml`) são os pontos de conflito previsíveis. O orquestrador resolve no merge; as threads mexem neles o mínimo possível.
- **Threads não esperam humano.** Decisão reversível, a thread toma e explica no relatório. Decisão de produto ou que muda a spec, a thread para e reporta como `BLOCKED`.

## Catálogo de threads

Cada thread do catálogo tem um escopo fixo. O brief de cada tarefa diz qual thread é, a unidade exata e a verificação.

| Thread | Escopo de arquivos | Escopo de commit | Lê antes | Marcos |
| --- | --- | --- | --- | --- |
| **repo** | raiz, `.github/`, configs compartilhadas, esqueletos dos pacotes | `repo` (tipos `build`, `ci`, `chore`) | CONVENTIONS, ARCHITECTURE (Ferramentas) | M0 |
| **engine-core** | `packages/engine/src/{manifest,package,result,grid}` | `engine` | wallpaper-api (manifest, pacote), ARCHITECTURE (engine) | M1 |
| **runtime** | `packages/engine/src/runtime` | `runtime` | wallpaper-api (main.js inteiro, erros), ADR 0003 | M1, Futuro |
| **renderer** | `packages/engine/src/renderer` | `renderer` | ARCHITECTURE (renderer), ADR 0004 | M1 |
| **ui** | `packages/ui` | `ui` | ARCHITECTURE (ui), wallpaper-api (params), `docs/design.md` | M2, M4 |
| **web** | `apps/web` | `web` | ARCHITECTURE (web), `docs/design.md` | M1 (demo), M2 |
| **wallpapers** | `packages/wallpapers`, `scripts/bench` | `wallpapers` | wallpaper-api inteiro | M3 |
| **tauri** | `apps/desktop/src-tauri` | `tauri` | ARCHITECTURE (desktop), ADR 0005 | M4, M5, Futuro |
| **desktop-front** | `apps/desktop/src` | `desktop` | ARCHITECTURE (desktop), `docs/design.md` | M4, M5 |

As threads de interface (**ui**, **web** e **desktop-front**) usam a skill `/frontend-design`, sempre dentro da direção visual de `docs/design.md`. O brief delas lista a skill no campo Skills. No review de um brief de UI, o planejador roda também `/web-design-guidelines` nos arquivos de interface alterados: quem escreveu o código não faz essa revisão. O primeiro brief do M2 é criar o `design.md`; nenhum componente começa antes de ele ser aprovado pelo operador.

### O que cada thread entrega

- **repo:** workspace pnpm, tsconfig base, Biome, lefthook + commitlint, `.gitattributes`, esqueletos que compilam, workflows do GitHub Actions. Verifica rodando `pnpm check` e `pnpm test` e fazendo um commit inválido ser recusado.
- **engine-core:** schema zod do manifest, `parseManifest`, `resolveParams`, `readPackage`, `writePackage`, tipos compartilhados (`Result`, `GridBuffers`). Um teste por regra da spec. Sem dependência de DOM.
- **runtime:** protocolo de mensagens, bootstrap do Worker, ciclo de vida, `ctx`, modo célula, modo grade, scheduler, ping-pong de buffers, erros e watchdog. Testes com Worker real em Vitest.
- **renderer:** cálculo de grade, atlas de glyphs, texturas, shader. Testes de unidade para cálculo e atlas. O relatório inclui o que precisa de verificação visual.
- **ui:** `Preview`, `CodeEditor`, `ParamsPanel`, editor de manifest, `Library`, interface `LibraryStore`. Testes de comportamento com Testing Library.
- **web:** página de demo (M1), layout do playground, `LibraryStore` em IndexedDB, deploy no Pages. Verifica rodando `pnpm dev:web` e descrevendo o que viu.
- **wallpapers:** um wallpaper por brief (`manifest.json`, `main.js`, `preview.webp`, `README.md` com créditos) e o script de benchmark. No M3 roda em `/swarm`, uma thread por wallpaper.
- **tauri:** módulos Rust (`underlay`, `monitors`, `library`, `power`, `settings`, `tray`) e comandos. `cargo test`, `cargo clippy -- -D warnings`. O relatório inclui o roteiro de verificação manual no Windows.
- **desktop-front:** rotas `/` e `/wallpaper`, `LibraryStore` via comandos Tauri, integração com eventos. Reaproveita `packages/ui` sem duplicar componente.

### Paralelismo sugerido por marco

| Marco | Sequência |
| --- | --- |
| M0 | **repo** sozinha, em PRs pequenos e sequenciais |
| M1 | PR de contrato (**engine-core**: `Result`, `GridBuffers`, tipos do manifest) → em paralelo **engine-core** (manifest + package), **runtime**, **renderer** → **web** (demo) |
| M2 | **ui** em paralelo por componente (`Preview`, `CodeEditor`, `ParamsPanel`, `Library`) → **web** (layout, IndexedDB, deploy) |
| M3 | `/swarm` com uma thread **wallpapers** por wallpaper + uma para o benchmark |
| M4 | **tauri** (spike, com o operador) → em paralelo **tauri** (library, settings, comandos) e **desktop-front** |
| M5 | **tauri** em paralelo por módulo (`monitors`, `power`, `tray`), com merge sequencial por causa do `lib.rs` |

## Template de brief

O orquestrador segue a regra de kickoff do poteto-mode (a primeira linha aponta para o `worker.md` do plugin). O resto do brief:

```markdown
Objetivo do projeto: Oleh Wallpapers, wallpapers ASCII animados para Windows escritos como módulos JS.
Objetivo desta tarefa: <uma frase com o resultado visível>.

Thread: <nome do catálogo>
Branch / worktree: <branch> em <caminho da worktree>
Base: <SHA ou branch de partida>

Leia antes: CLAUDE.md, docs/CONVENTIONS.md, <seções exatas dos docs>.

Escopo:
- Pode editar: <arquivos/pastas>
- Não pode editar: docs/ROADMAP.md, docs/wallpaper-api.md, docs/decisions/, qualquer coisa fora do escopo acima

Unidade:
<o que construir, com o esboço de tipos do /architect quando houver>

Commits esperados (um por mudança lógica, testes junto):
1. <type(scope): subject>
2. ...

Verificação:
- <comando> passa
- <comportamento observável que prova>

Relatório: PASS, ISSUES ou BLOCKED, com evidência (saída dos comandos), lista de commits com SHA, decisões reversíveis que você tomou e por quê, e o que precisa de verificação humana no Windows.
```

## Verificação no Windows

Coisas que nenhum teste prova: o wallpaper está atrás dos ícones, os ícones continuam clicáveis, a pausa em tela cheia funciona, o visual está bonito.

1. A thread (ou o orquestrador) escreve um roteiro curto: passos exatos e o resultado esperado de cada um.
2. O orquestrador entrega o roteiro ao operador no fim da sessão, numerado.
3. O operador responde com `ok` ou o número do passo que falhou, e um print se ajudar.
4. Só com o `ok` o item de Verificação é marcado no ROADMAP.

O orquestrador pode rodar `pnpm dev:web`, `pnpm dev:desktop`, testes e builds sozinho no PC do operador. O que ele não faz é afirmar algo visual que não viu.
