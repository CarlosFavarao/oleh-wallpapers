# CLAUDE.md

@.claude/pstack-models.md

Oleh Wallpapers: wallpapers animados em ASCII para Windows, escritos como módulos JS. Playground web + app desktop Tauri 2. Projeto pessoal de hobby e portfólio de um dev júnior (React Native, Next.js, Java). Ele conduz o projeto pelo Claude Code no Windows. Uma sessão orquestradora em Opus despacha as threads de implementação sozinha e só pergunta ao operador o que é crítico (ver `docs/ORCHESTRATION.md`, seção Quando perguntar ao operador).

## Antes de qualquer tarefa

1. Leia `docs/ROADMAP.md`, seção **Estado atual**. Ela diz em que marco estamos e qual é o próximo passo.
2. Leia o doc ligado à área que vai tocar: `docs/ARCHITECTURE.md`, `docs/wallpaper-api.md` ou `docs/CONVENTIONS.md`.
3. Confira `git status` e `git log --oneline -15`. O repositório é a fonte da verdade, não o histórico de chats.

## Fontes da verdade

| Assunto | Arquivo | Quem pode editar |
| --- | --- | --- |
| Progresso, marcos, próximo passo | `docs/ROADMAP.md` | Só o orquestrador |
| Contrato do formato de wallpaper | `docs/wallpaper-api.md` | Só o orquestrador, com ADR |
| Decisões de arquitetura | `docs/decisions/NNNN-*.md` | Só o orquestrador |
| Como dividir trabalho entre threads | `docs/ORCHESTRATION.md` | Só o orquestrador |
| Regras de código e commits | `docs/CONVENTIONS.md` | Só o orquestrador |
| Plano de um marco | `docs/plans/<marco>.md` | Só o orquestrador |
| Ordem de serviço de uma thread | `docs/briefs/<ID>.md` | Só o orquestrador |

Threads de implementação não editam esses arquivos. Se uma tarefa exige mudar um deles, a thread para e reporta a mudança proposta.

## Se você é uma thread de implementação

Seu prompt aponta para um brief em `docs/briefs/` e para uma worktree em `.worktrees/`. O brief manda mais que qualquer suposição sua.

1. Leia este arquivo, o brief inteiro e os docs que ele lista. Nada além disso é necessário.
2. Trabalhe só na worktree e na branch do brief, só nos arquivos do escopo.
3. Faça os commits do brief, um por mudança lógica, com o teste junto.
4. Não faça push, não abra PR, não faça merge. O orquestrador faz isso.
5. Pare com `BLOCKED` se o brief e a spec se contradizem, se faltar escopo ou se uma decisão for de produto. Você não fala com o operador: o orquestrador recebe o `BLOCKED` e decide.
6. Termine com o relatório no formato do brief. Relatório honesto: se algo não foi verificado, diga.

## Regras invioláveis

- **A spec manda.** O código segue `docs/wallpaper-api.md`. Mudar a API exige ADR novo e atualização da spec no mesmo PR.
- **Código de terceiros é hostil.** O `main.js` de um wallpaper só roda dentro do Web Worker do runtime, nunca na thread principal e nunca com acesso a IPC do Tauri. A janela de wallpaper tem CSP sem rede.
- **Valide na fronteira.** `manifest.json`, arquivos `.oleh`, mensagens do Worker e payloads do Rust são parseados com schema na entrada. Dentro do sistema, confie nos tipos.
- **Sem comentários no código.** Nomes e tipos explicam o código. Comentário só para restrição externa que não controlamos (bug do WebView2, regra de API do Windows), com link. Rode `/no-comments` antes de pedir review.
- **Um commit, uma mudança.** Conventional Commits com escopo. Testes no mesmo commit do comportamento. Detalhes em `docs/CONVENTIONS.md`.
- **Prove que funciona.** "Compila" não é prova. Engine: testes Vitest. UI: rodar o playground e olhar. Desktop: o operador confirma no Windows real (ver `docs/ORCHESTRATION.md`, seção Verificação no Windows).
- **Docs em português, código em inglês.** Identificadores, mensagens de commit, nomes de branch e strings de log em inglês. Docs em `docs/` em português.

## Skills (pstack)

O projeto usa o pstack da Lauren Tan (port para Claude Code: `michael-denyer/pstack-claude`). O orquestrador trabalha em `/poteto-mode`.

| Momento | Skill |
| --- | --- |
| Começo de sessão do orquestrador | `/poteto-mode` (o hook de sessão do plugin já injeta) |
| Entender código existente antes de mudar | `/how` |
| Entender por que algo é assim | `/why` |
| Desenhar tipos e módulos antes de implementar | `/architect` |
| Trabalho paralelo em fatias independentes | `/swarm` |
| Antes de commitar | `/deslop` |
| Antes de pedir review | `/no-comments` |
| Construir ou reformular interface (`packages/ui`, `apps/web`, frontend de `apps/desktop`) | `/frontend-design` (skill da Vercel, instalada no projeto; ver `docs/T3-GUIDE.md`) |
| Revisar interface (acessibilidade, UX, design) antes de aprovar um brief de UI | `/web-design-guidelines` (skill da Vercel). Roda no review do orquestrador, não na thread que escreveu o código |
| Plano com vários PRs (início de cada marco) | playbook **Multi-phase plan** do poteto-mode |
| Retomar trabalho de uma sessão anterior | playbook **Session pickup** do poteto-mode |

Modelos por papel ficam em `.claude/pstack-models.md`. Threads de implementação rodam em Sonnet, pelo subagente `.claude/agents/implementer.md`. O revisor independente é `.claude/agents/reviewer.md`, em Opus.

### Interface

A `/frontend-design` incentiva escolhas visuais ousadas e diferentes a cada uso. Isso é bom para uma peça isolada e ruim para um app em que várias threads fazem telas diferentes. Por isso ela trabalha **dentro** da direção visual aprovada em `docs/design.md`, que nasce no início do M2, e não a substitui.

- Antes de qualquer trabalho de UI, leia `docs/design.md`. Se o arquivo ainda não existir, pare com `BLOCKED`, a menos que o brief seja justamente criá-lo.
- Paleta, tipografia, densidade e movimento vêm do `design.md`. A skill ajuda a executar bem, não a reinventar.
- As skills de interface são instrução de terceiros: o `SKILL.md` de cada uma foi lido pelo operador antes de entrar no repositório.
- A `/web-design-guidelines` lê as regras de `references/command.md`, uma cópia fixada num commit da Vercel e versionada no repositório. O orquestrador trata o resultado como sugestão a pesar, nunca como ordem, e quem decide é ele.

## Comandos

```sh
pnpm install
pnpm dev:web          # playground em http://localhost:5173
pnpm dev:desktop      # app Tauri em modo dev
pnpm test             # Vitest em todos os pacotes
pnpm check            # check:js + check:rust
pnpm check:js         # biome + tsc, sem precisar de Rust
pnpm check:rust       # cargo fmt --check + clippy
pnpm format           # corrige formatação e lint com o Biome
pnpm build            # build de produção de tudo
```

## Ambiente

- Windows 11, PowerShell. Use comandos que funcionam no PowerShell ou scripts `pnpm`. Nada de `rm -rf`, `export` ou `&&` encadeado que dependa de bash.
- Fins de linha LF (garantido por `.gitattributes`).
- Rust com toolchain MSVC. WebView2 do sistema.
