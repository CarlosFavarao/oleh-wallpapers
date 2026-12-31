# Orquestração

Como o trabalho é dividido entre o orquestrador e as threads. Vale para qualquer sessão, começando do zero.

## Modos de operação

O projeto tem dois modos. O modo vigente está na linha **Modo de orquestração** do `docs/ROADMAP.md`. Desde 2026-12-19 é o **automático**. Os papéis, o catálogo de threads e as regras de paralelismo abaixo valem nos dois.

| | Automático (padrão) | Manual (T3 Code) |
| --- | --- | --- |
| Quem cria as threads | O orquestrador, com o subagente `implementer` (ou `/swarm` para fatias paralelas) | O operador, na interface do T3 |
| Onde mora o brief | Arquivo em `docs/briefs/`, em `main`. O prompt do subagente aponta para ele | Igual |
| Modelo da thread | `model: sonnet`, fixado em `.claude/agents/implementer.md` | Seletor do T3, escolhido pelo operador |
| Worktree | O orquestrador roda `git worktree add .worktrees/<slug> -b <branch> main` | **New worktree** do T3, a partir de `main` |
| Papel do orquestrador | Planeja, escreve briefs, despacha, revisa, integra e só pergunta o que é crítico | Chamado de **planejador**: planeja, escreve briefs, revisa e fecha o ciclo. Não dispara threads |
| Integração | O orquestrador abre o PR com `gh`, espera o CI e faz merge por rebase | PR pelo T3 e merge por rebase no GitHub |
| Onde roda | Claude Code no terminal, na pasta do repositório (ver [`prompts/orchestrator.md`](prompts/orchestrator.md)) | T3 Code ([`T3-GUIDE.md`](T3-GUIDE.md), [`prompts/t3-code.md`](prompts/t3-code.md)) |

As worktrees ficam em `.worktrees/`, dentro do repositório, para que os subagentes trabalhem sem sair da pasta que a sessão já tem permissão de editar. A pasta é ignorada pelo git.

No modo manual, o planejador usa subagentes só para pesquisa e revisão; tudo o que muda código passa por uma thread que o operador abriu.

## Papéis

| Papel | Quem | Faz | Não faz |
| --- | --- | --- | --- |
| **Operador** | o dono do projeto | Responde as perguntas críticas, decide produto e gosto, verifica no Windows real no fechamento de cada marco, aprova releases | Acompanhar cada thread (pode, mas não precisa) |
| **Orquestrador** | sessão principal do Claude Code, em `/poteto-mode`, modelo da sessão (Opus) | Lê o estado, planeja o marco, escreve os briefs, dispara threads, recebe os relatórios, revisa diffs, integra, atualiza ROADMAP, spec e ADRs | Implementar features grandes ele mesmo quando dá para delegar; parar o trabalho por dúvida que não é crítica |
| **Thread** | subagente `implementer` do Claude Code em **Sonnet**, em background, numa worktree própria em `.worktrees/` | Implementa uma unidade de trabalho do catálogo abaixo, com testes, em commits separados | Editar ROADMAP, spec, ADRs, CONVENTIONS ou este arquivo; tocar arquivos fora do escopo do brief; fazer merge |
| **Revisor** | subagente `reviewer` (Opus, só leitura e comandos de verificação) e os revisores do pstack (`/no-comments`) | Revisão independente antes do merge, sem ter visto a implementação | Revisar o próprio trabalho; editar arquivos |

Os modelos por papel estão em `.claude/pstack-models.md`. Se o `Agent` recusar `sonnet`, o orquestrador usa o modelo padrão do papel e registra isso no diário de sessões.

## Ritual de sessão do orquestrador

### Ao começar

1. `CLAUDE.md` já foi carregado. Leia `docs/ROADMAP.md` (Estado atual + marco atual).
2. `git status`, `git log --oneline -20`, `git branch -a`, `git worktree list`.
3. Se há branch ou worktree aberta do marco atual, rode o playbook **Session pickup** do poteto-mode antes de qualquer coisa nova.
4. Se o marco atual ainda não tem plano, rode o playbook **Multi-phase plan**, salve o plano em `docs/plans/<marco>.md` e os briefs em `docs/briefs/`. Mostre ao operador em poucas linhas e siga sem esperar resposta, a menos que o plano dependa de uma decisão crítica (seção abaixo). O operador pode interromper a qualquer momento.
5. Despache tudo o que estiver desbloqueado e siga o fluxo de um marco até ele fechar ou até uma pergunta crítica realmente travar todo o trabalho restante.

### Ao terminar

1. Marque os itens concluídos no ROADMAP (só com a verificação feita).
2. Atualize a tabela **Estado atual** e acrescente uma linha no **Diário de sessões**.
3. Commit `docs(roadmap): ...` e push.
4. Diga ao operador, em poucas linhas: o que fechou, o roteiro de verificação no Windows (se houver), as perguntas não críticas acumuladas com a decisão que você tomou em cada uma, e qual é o próximo passo.

## Fluxo de um marco

1. **Plano:** Multi-phase plan → `docs/plans/<marco>.md` com os PRs em ordem, dependências e arquivos de cada um.
2. **Contrato primeiro:** se várias threads vão compartilhar um tipo ou interface, o primeiro PR só cria esses tipos. As threads paralelas partem dele.
3. **Desenho:** para PR que cruza módulos, o orquestrador roda `/architect` e cola o esboço de tipos no brief.
4. **Despacho:** para cada brief desbloqueado, crie a worktree, marque o brief como `em andamento` e chame o subagente `implementer` com o prompt de despacho abaixo. Unidades independentes vão juntas (em background, ou com `/swarm`). Unidades dependentes vão em sequência. Enquanto as threads trabalham, prepare o próximo brief.
5. **Review:** quando o relatório chegar, repita os comandos de verificação na worktree, leia o diff, rode `/no-comments` e chame o subagente `reviewer` com o brief e a branch. Problema vira nova rodada: retome a mesma thread com `SendMessage` (ela guarda o contexto) ou abra uma nova com o brief original + o que falhou. Depois de três rodadas sem sair do lugar, é pergunta crítica.
6. **Integração:** `git rebase main` na branch, `git push -u origin <branch>`, `gh pr create` com o resumo do relatório, `gh pr checks --watch`, e com o CI verde `gh pr merge --rebase --delete-branch`. O PR não roda o build do desktop: se a mudança puder quebrá-lo (dependência, `tauri.conf.json`, Vite do desktop), rode antes `gh workflow run desktop.yml --ref <branch>` e espere ficar verde. Depois `git pull` na `main`, `git worktree remove .worktrees/<slug>` e brief como `merged`. Antes do M0-04 não existe CI: o critério é a verificação local passar.
7. **Verificação do marco:** os itens de Verificação do ROADMAP. Os que exigem olho humano no Windows seguem o protocolo abaixo.

## Regras de paralelismo

- **Uma thread, uma worktree, uma branch.** `git worktree add .worktrees/<slug> -b <branch> main`. Nada de duas threads na mesma worktree.
- **Escopos de arquivo não se sobrepõem** entre threads simultâneas. Se dois briefs precisam do mesmo arquivo, eles não rodam juntos, ou o arquivo compartilhado sai antes num PR de contrato.
- **Arquivos de registro do Rust e do monorepo** (`src-tauri/src/lib.rs`, `package.json` raiz, `pnpm-lock.yaml`) são os pontos de conflito previsíveis. O orquestrador resolve no merge; as threads mexem neles o mínimo possível.
- **Threads não esperam humano.** Decisão reversível, a thread toma e explica no relatório. Decisão de produto ou que muda a spec, a thread para e reporta como `BLOCKED`. Quem decide o que fazer com um `BLOCKED` é o orquestrador, seguindo a seção abaixo; só o que for crítico chega ao operador.

## Quando perguntar ao operador

O operador quer o desenvolvimento andando sem pausas. O orquestrador decide sozinho tudo que não for crítico, registra a decisão e segue.

**É crítico, e só isto:**

1. **Irreversível ou fora do repositório:** force push, reescrever histórico já publicado, apagar dados fora de `.worktrees/`, mudar visibilidade ou configurações do repositório no GitHub, publicar release, post ou deploy novo, criar conta ou usar serviço pago.
2. **Contrato ou segurança:** mudar `docs/wallpaper-api.md` de um jeito que altera o comportamento para quem escreve wallpapers, ou afrouxar uma regra inviolável do `CLAUDE.md` (Worker, CSP, validação na fronteira).
3. **Produto ou gosto sem saída razoável:** os docs não decidem, não existe um padrão sensato e a escolha muda o que o usuário final vê. A aprovação da direção visual em `docs/design.md` (M2) entra aqui.
4. **Só o operador pode fazer:** instalar software ou toolchain no PC, fazer login ou fornecer credencial, verificar algo visual no Windows real.
5. **Travado de verdade:** a mesma unidade falhou em três rodadas, ou o ambiente quebrou de um jeito que o orquestrador não consegue consertar.

**Não é crítico** (decida, registre e siga): escolha de biblioteca dentro da stack, nome de arquivo ou função, detalhe de configuração, ordem dos PRs, como quebrar um brief, conflito de merge, teste instável, um `BLOCKED` de escopo que o orquestrador resolve ajustando o brief. Decisão de arquitetura vira ADR; o resto vai para o diário do ROADMAP e para a lista "Perguntas em aberto" do resumo de fim de sessão.

**Como perguntar:**

- Uma mensagem só, com todas as perguntas críticas daquele momento, cada uma com contexto em uma linha, as opções e a sua recomendação.
- Enquanto espera, continue tudo o que não depende da resposta. Só pare de vez se todo o trabalho restante depender dela.
- Verificação visual no Windows não interrompe o fluxo: junte os roteiros e entregue no fechamento do marco (seção Verificação no Windows).

## Catálogo de threads

Cada thread do catálogo tem um escopo fixo. O brief de cada tarefa diz qual thread é, a unidade exata e a verificação.

| Thread | Escopo de arquivos | Escopo de commit | Lê antes | Marcos |
| --- | --- | --- | --- | --- |
| **repo** | raiz, `.github/`, configs compartilhadas, esqueletos dos pacotes | `repo` (tipos `build`, `ci`, `chore`) | CONVENTIONS, ARCHITECTURE (Ferramentas) | M0 |
| **engine-core** | `packages/engine/src/{manifest,package,graph,sprite}` e os tipos compartilhados em `src/` | `engine` | wallpaper-api (manifest, pacote), ARCHITECTURE (engine) | M1, M3, M4 |
| **runtime** | `packages/engine/src/runtime` | `runtime` | wallpaper-api (main.js inteiro, erros), ADR 0003 | M1, M4, Futuro |
| **renderer** | `packages/engine/src/renderer` | `renderer` | ARCHITECTURE (renderer), ADR 0004 | M1, M4 |
| **ui** | `packages/ui` | `ui` | ARCHITECTURE (ui), wallpaper-api (params), `docs/design.md` | M2, M3, M4, M6 |
| **web** | `apps/web` | `web` | ARCHITECTURE (web), `docs/design.md` | M1 (demo), M2 |
| **wallpapers** | `packages/wallpapers`, `scripts/bench` | `wallpapers` | wallpaper-api inteiro | M3, M4, M5 |
| **tauri** | `apps/desktop/src-tauri` | `tauri` | ARCHITECTURE (desktop), ADR 0005 | M6, M7, Futuro |
| **desktop-front** | `apps/desktop/src` | `desktop` | ARCHITECTURE (desktop), `docs/design.md` | M6, M7 |

As threads de interface (**ui**, **web** e **desktop-front**) usam a skill `/frontend-design`, sempre dentro da direção visual de `docs/design.md`. O brief delas lista a skill no campo Skills. No review de um brief de UI, o orquestrador roda também `/web-design-guidelines` nos arquivos de interface alterados: quem escreveu o código não faz essa revisão. O primeiro brief do M2 é criar o `design.md`; nenhum componente começa antes de ele ser aprovado pelo operador.

### O que cada thread entrega

- **repo:** workspace pnpm, tsconfig base, Biome, lefthook + commitlint, `.gitattributes`, esqueletos que compilam, workflows do GitHub Actions. Verifica rodando `pnpm check` e `pnpm test` e fazendo um commit inválido ser recusado.
- **engine-core:** schema zod do manifest, `parseManifest`, `resolveParams`, `readPackage`, `writePackage`, tipos compartilhados (`Result`, `GridBuffers`). Um teste por regra da spec. Sem dependência de DOM.
- **runtime:** protocolo de mensagens, bootstrap do Worker, ciclo de vida, `ctx`, modo célula, modo grade, scheduler, ping-pong de buffers, erros e watchdog. Testes com Worker real no navegador (ADR 0008).
- **renderer:** cálculo de grade, atlas de glyphs, texturas, shader. Testes de unidade para cálculo e atlas. O relatório inclui o que precisa de verificação visual.
- **ui:** `Preview`, `CodeEditor`, `ParamsPanel`, editor de manifest, `Library`, interface `LibraryStore`. Testes de comportamento com Testing Library.
- **web:** página de demo (M1), layout do playground, `LibraryStore` em IndexedDB, deploy no Pages. Verifica rodando `pnpm dev:web` e descrevendo o que viu.
- **wallpapers:** um wallpaper por brief (`manifest.json`, `main.js`, `preview.webp`, `README.md` com créditos) e o script de benchmark. No M5 roda em `/swarm`, uma thread por wallpaper.
- **tauri:** módulos Rust (`underlay`, `monitors`, `library`, `power`, `settings`, `tray`) e comandos. `cargo test`, `cargo clippy -- -D warnings`. O relatório inclui o roteiro de verificação manual no Windows.
- **desktop-front:** rotas `/` e `/wallpaper`, `LibraryStore` via comandos Tauri, integração com eventos. Reaproveita `packages/ui` sem duplicar componente.

### Paralelismo sugerido por marco

| Marco | Sequência |
| --- | --- |
| M0 | **repo** sozinha, em PRs pequenos e sequenciais |
| M1 | PR de contrato (**engine-core**: `Result`, `GridBuffers`, tipos do manifest) → em paralelo **engine-core** (manifest + package), **runtime**, **renderer** → **web** (demo) |
| M2 | **ui** em paralelo por componente (`Preview`, `CodeEditor`, `ParamsPanel`, `Library`) → **web** (layout, IndexedDB, deploy) |
| M3 | **engine-core** (schema e catálogo do grafo) → em paralelo **engine-core** (compilador) e **ui** (`NodeEditor`) → **wallpapers** (exemplo de nós, depois do compilador) → **web** (integração) |
| M4 | Em paralelo **engine-core + runtime** (sprites), **renderer** (brilho) e **engine-core** (contrato de cena) → conversor, compilador de cena e cena-demo → grupos e painel de sprites → editor de cena e Aquário (ver `docs/plans/M4.md`) |
| M5 | `/swarm` com uma thread **wallpapers** por wallpaper + uma para o benchmark |
| M6 | **tauri** (spike, com o operador) → em paralelo **tauri** (library, settings, comandos) e **desktop-front** |
| M7 | **tauri** em paralelo por módulo (`monitors`, `power`, `tray`), com merge sequencial por causa do `lib.rs` |

## Prompt de despacho

O brief vive em arquivo. O prompt que o orquestrador manda ao subagente `implementer` é curto, porque o subagente já carrega o `CLAUDE.md` e as próprias instruções:

```text
Brief: docs/briefs/<ID>.md
Worktree: <caminho absoluto de .worktrees/<slug>>  (branch <branch>, já criada a partir de main)
Trabalhe só dentro dessa worktree. <Contexto extra que surgiu depois do brief, se houver.>
```

Se o subagente não puder ser usado, o orquestrador chama o `Agent` com `model: sonnet` e cola o conteúdo de `.claude/agents/implementer.md` no prompt.

## Template de brief (legado)

O formato oficial do brief é [`briefs/_template.md`](briefs/_template.md). O bloco abaixo é o formato antigo, de quando o brief ia colado no prompt, e fica só como referência:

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
2. O orquestrador não segura o merge esperando o operador: integra com a verificação automática passando e junta os roteiros. No fechamento do marco, entrega todos de uma vez, numerados. No M6, o spike do underlay rodou no próprio PC do operador, com prova por janela e por ponto, e o que exigia matar o Explorer foi para o roteiro.
3. O operador responde com `ok` ou o número do passo que falhou, e um print se ajudar.
4. Só com o `ok` o item de Verificação é marcado no ROADMAP. Se um passo falhar, vira um brief de correção.

O orquestrador pode rodar `pnpm dev:web`, `pnpm dev:desktop`, testes e builds sozinho no PC do operador. O que ele não faz é afirmar algo visual que não viu.

O PC do operador está em uso enquanto as threads trabalham. Uma prova que mexe na área de trabalho (minimizar janelas, Win+D, foco, mouse ou teclado simulados) só roda depois de conferir que nenhum app está em tela cheia (`SHQueryUserNotificationState`) e que nenhuma janela cobre o monitor principal, e restaura tudo ao fim. Matar o Explorer ou qualquer processo que não seja da própria thread fica para o roteiro do operador. No M6-01, uma prova rodou durante um jogo em tela cheia.
