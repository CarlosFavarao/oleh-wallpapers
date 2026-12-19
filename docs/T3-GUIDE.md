# Guia: orquestrar no T3 Code

> **Desde 2026-12-19 o modo padrão é o automático** (orquestrador no Claude Code, ver [`prompts/orchestrator.md`](prompts/orchestrator.md)). Este guia fica para quando você quiser voltar a orquestrar à mão.

Guia do **operador** (você) para tocar o Oleh Wallpapers no T3 Code, no modo manual. O objetivo é aprender a orquestrar agentes: você faz o papel que no modo automático é do `/swarm`. Prompts prontos em [`prompts/t3-code.md`](prompts/t3-code.md). Papéis e regras em [`ORCHESTRATION.md`](ORCHESTRATION.md).

## O que você vai praticar

| Habilidade | Onde aparece |
| --- | --- |
| Escrever e ler um brief que uma thread entende sem contexto | Passo 1 do ciclo |
| Decidir o que roda em paralelo e o que não pode | Coluna "Roda junto com" dos briefs |
| Dar escopo de arquivos para evitar conflito entre agentes | Seção Escopo do brief |
| Desconfiar de relatório de agente | Review (P4) |
| Escolher o modo de permissão e o modelo certo por thread | Tabela de modos abaixo |
| Integrar trabalho paralelo sem bagunçar a `main` | Merge por rebase |

Uma expectativa realista: o **M0 é quase todo sequencial**, porque mexe em arquivos da raiz que todo mundo compartilha. Use o M0 para aprender o ciclo com uma thread de cada vez. O paralelismo de verdade começa no **M1**, com `engine-core`, `runtime` e `renderer` ao mesmo tempo.

## 1. Pré-requisitos

Instale uma vez, no PowerShell:

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install GitHub.cli
winget install T3Tools.T3Code
winget install Anthropic.ClaudeCode
```

**Feche o PowerShell e abra um novo.** O Windows só atualiza o PATH em terminais abertos depois da instalação. É a causa mais comum de "comando não reconhecido". Depois confira:

```powershell
git --version
node --version
npm --version
claude --version
```

Todos precisam imprimir um número de versão. O projeto pede Node 22 ou superior.

### pnpm sem corepack

O Node 25 ou mais novo não traz mais o `corepack`. Como o winget instala o Node LTS mais recente, é provável que você esteja nessa situação. Instale o pnpm direto pelo npm:

```powershell
npm install -g pnpm
pnpm --version
```

Se preferir o corepack, `npm install -g corepack` e depois `corepack enable`. Dá no mesmo para este projeto.

### Login do Claude Code

```powershell
claude auth login
```

Alternativa: rodar `claude` e seguir o login pelo navegador. O instalador nativo também existe (`irm https://claude.ai/install.ps1 | iex`), mas o winget já resolve.

Rust e as Build Tools do Visual Studio só são exigidos quando o brief do app Tauri aparecer no M0; o planejador avisa nessa hora (lista em `README.md`, seção Setup).

## 2. Preparar o repositório

```powershell
New-Item -ItemType Directory -Force C:\dev | Out-Null
Expand-Archive "$HOME\Downloads\oleh-wallpapers-docs.zip" -DestinationPath C:\dev
cd C:\dev\oleh-wallpapers
git init -b main
git add -A
git commit -m "docs(repo): add project documentation"
```

Se o Git reclamar de identidade: `git config --global user.name "Seu Nome"` e `git config --global user.email "voce@exemplo.com"`.

Crie o repositório no GitHub, público, e envie a `main`. Isso dá o botão de PR do T3, o CI do M0 e o GitHub Pages do M2 sem plano pago:

```powershell
gh auth login
gh repo create oleh-wallpapers --public --source . --push
```

## 3. Instalar o pstack

O plugin fica na sua conta do Claude Code, então instale uma vez num terminal comum:

```powershell
cd C:\dev\oleh-wallpapers
claude
```

Dentro do Claude Code:

```text
/plugin marketplace add michael-denyer/pstack-claude
/plugin install pstack@pstack-claude
```

Saia com `/exit`.

### Skill de interface (frontend-design)

Usada nos briefs de UI, do M2 em diante. Instale **no projeto**, para que toda worktree de thread já nasça com ela:

```powershell
cd F:\repositories\oleh-wallpapers
npx skills add https://github.com/vercel-labs/open-agents --skill frontend-design
```

Se o instalador perguntar o agente, escolha Claude Code e a instalação no projeto (não global). Depois:

1. `git status` mostra o que ele gravou: a cópia da skill em `.agents/skills/frontend-design/` e um `skills-lock.json` com a origem e o hash dela.
2. **Leia o `SKILL.md`** (`.agents/skills/frontend-design/SKILL.md`) antes de commitar. É instrução de terceiros que vai guiar seus agentes.
3. **Copie a skill para onde o Claude Code lê.** Ele carrega skills de `.claude/skills/`, não de `.agents/skills/`, e o instalador pode não criar o link. No Windows, com o git sem suporte a symlink, uma cópia de verdade é a opção segura:

```powershell
New-Item -ItemType Directory -Force .claude\skills | Out-Null
Copy-Item -Recurse -Force .agents\skills\* .claude\skills\
```

4. Commit: `git add .agents .claude/skills skills-lock.json` e `git commit -m "chore(repo): add frontend-design skill"`.
5. Repita o teste de fumaça numa thread nova do T3 e confirme que `frontend-design` aparece na lista de skills. Se não aparecer, o T3 não está carregando skills do projeto, e vale registrar isso no diário.

Se o `npx` acusar que scripts estão desabilitados, é a política de execução do PowerShell: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.

A skill sozinha produz visuais diferentes a cada uso. Para o app ficar coerente, as threads de UI trabalham dentro de `docs/design.md`, criado no início do M2.

### Skill de revisão de UI (web-design-guidelines)

Revisa código de interface quanto a design, acessibilidade e UX. Quem usa é o **planejador**, no review (P4) de briefs de UI, do M2 em diante. Instale do mesmo jeito, no projeto:

```powershell
npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines
git status
```

Mesmos cuidados e o mesmo passo de cópia para `.claude\skills` (comandos acima). Leia o `SKILL.md` antes de copiar e commite à parte: `git add .agents .claude/skills skills-lock.json` e `git commit -m "chore(repo): add web-design-guidelines skill"`.

A partir da versão 1.1.0, a skill não busca nada na internet. As regras vêm de `references/command.md`, fixado num commit de `vercel-labs/web-interface-guidelines`, e o SHA-256 está anotado no `SKILL.md`. Atualizar as regras é um commit como outro qualquer. O instalador cria um symlink em `.claude\skills`. Troque-o por uma cópia de verdade, como no passo 3. Mesmo assim, o planejador trata o resultado como sugestão, não como ordem.

## 4. Configurar o T3 Code

1. Abra o T3 Code. Em **Settings → Providers**, selecione o ambiente e ative **Claude**.
2. Se ele não achar o `claude`, informe o caminho do binário nas configurações do provider (`where.exe claude` mostra onde está).
3. Clique em **Add project** na barra lateral e escolha `C:\dev\oleh-wallpapers`. Atalho: com o app aberto, rode `t3 app` dentro da pasta do projeto.

### Teste de fumaça (5 minutos, antes de qualquer trabalho)

Abra uma thread no projeto, modelo Opus, e envie:

```text
Responda só com: (1) a seção "Estado atual" do docs/ROADMAP.md; (2) a lista das skills do pstack que você enxerga nesta sessão (poteto-mode, how, swarm, no-comments, deslop, architect, frontend-design, web-design-guidelines); (3) o conteúdo de .claude/pstack-models.md em uma linha.
```

| Resultado | O que fazer |
| --- | --- |
| Viu o ROADMAP e as skills | Tudo certo, siga em frente |
| Viu o ROADMAP, mas não as skills | O T3 não carrega plugins. Siga assim: os prompts já têm o plano B (regras do `CLAUDE.md` aplicadas à mão). Anote isso no diário de sessões |
| Não viu o ROADMAP | A thread não está na pasta do projeto. Confira o projeto adicionado |

## 5. Papéis das threads no T3

| Thread | Modelo | Pasta | Modo de permissão | Dura |
| --- | --- | --- | --- | --- |
| `PLAN` | Opus, esforço alto | A pasta do projeto, sem worktree (precisa ver `main`) | Auto-accept edits | A sessão toda; abra outra quando o contexto encher (use P2) |
| `W <ID>` | Sonnet | **New worktree**, a partir de `main` | Ver abaixo | Um brief e acabou |

Modos de permissão do T3, do mais fechado ao mais aberto: **Supervised** (pergunta antes de comandos e edições), **Auto-accept edits** (aprova edições, ainda pergunta por outras ações), **Auto** (revisão automática do provider aprova o rotineiro) e **Full access** (tudo sem perguntar). Atenção: o padrão de thread nova é **Full access**, então escolha o modo na hora de abrir.

Recomendação para começar:

1. No **primeiro** worker (M0-01), use **Supervised**. Você vai ver cada comando que ele roda. É a melhor aula.
2. Quando confiar no padrão dele, passe os workers para **Auto-accept edits**.
3. **Full access** só em worktree descartável e brief que você já leu inteiro, nunca na thread `PLAN`.

Os modelos configurados em `.claude/pstack-models.md` valem para o `/swarm` e os subagentes, não para as threads que você abre na mão. Aqui o modelo é o que você escolhe no seletor do T3.

Quando existir `package.json` (depois do M0-01), configure no T3 a ação de setup de worktree para rodar `pnpm install` ao criar uma worktree nova. Cada worktree tem seu próprio `node_modules`.

## 6. O ciclo, passo a passo

```text
PLAN escreve briefs → você lê → você abre W → W entrega → PLAN revisa → PR → merge → PLAN fecha
```

### Passo 1 · Plano e briefs

1. Abra a thread `PLAN`, em modo **Plan**, e cole o **P1**.
2. O planejador escreve `docs/plans/M0.md` e os briefs, e commita tudo em `main`. Esse commit direto em `main` é permitido só para arquivos de `docs/`, porque as worktrees partem de `main` e precisam enxergar os briefs.
3. **Leia os briefs.** Essa leitura é a parte do aprendizado que mais rende. Pergunte-se: o escopo de arquivos está claro? A verificação prova alguma coisa? Dá para duas threads rodarem sem pisar uma na outra?
4. Discorde na thread `PLAN` se algo estiver ruim. Ele ajusta e recommita.

### Passo 2 · Despachar

Para cada brief liberado (todas as dependências com status `merged`):

1. Nova thread no T3, nome `W <ID>`.
2. Modelo **Sonnet**, **New worktree** a partir de `main`, modo de permissão da tabela acima.
3. Cole o **P3** trocando `<ID>`.

Se dois briefs estão marcados "roda junto", abra as duas threads ao mesmo tempo. Senão, uma por vez.

### Passo 3 · Acompanhar

- Use o visualizador de diff por turno para ver o que mudou a cada passo do worker.
- Se ele responder `BLOCKED`, leia o motivo. Se for decisão de produto, é sua. Se for questão técnica, leve para a thread `PLAN`.
- Worker mexendo fora do escopo é o problema mais comum. Interrompa e lembre o escopo do brief.

### Passo 4 · Review

1. Quando o worker entregar o relatório, copie-o inteiro.
2. Na thread `PLAN`, cole o **P4** com a branch, o ID e o relatório.
3. `APROVADO`: siga. `AJUSTAR`: abra uma thread nova com o **P5**, colando a lista de problemas.

### Passo 5 · Integrar

1. Na thread do worker, use **Commit, Push & Create PR**. O T3 abre a página do PR no GitHub com título e corpo preenchidos. Confira se o título segue o padrão de commit.
2. Quando o CI existir, espere ficar verde. Até lá, a thread `PLAN` já rodou os comandos de verificação no P4.
3. No GitHub, faça o merge por **Rebase and merge**, nunca squash. Os commits separados são o objetivo.
4. No PowerShell: `cd C:\dev\oleh-wallpapers; git pull --ff-only`.
5. Remova a worktree usada (pelo T3, ou `git worktree remove <caminho>` e `git branch -D <branch>`).

Sem GitHub: peça ao `PLAN` para integrar localmente com `git rebase main <branch>` seguido de `git merge --ff-only <branch>` na `main`.

### Passo 6 · Fechar o ciclo

Na thread `PLAN`, cole o **P6**. Ele marca o ROADMAP, atualiza o brief e o diário, e diz o próximo brief. Só despache briefs dependentes **depois** disso, para as worktrees novas partirem da `main` atualizada.

### Passo 7 · Verificação no Windows

Quando o ROADMAP pedir olho humano, o planejador entrega um roteiro numerado. Responda `ok` ou o número do passo que falhou, com print se ajudar. Só então o item é marcado.

## 7. Regras de bolso

1. **Briefs em `main` antes de abrir a thread.** Worktree sem o brief é thread perdida.
2. **Uma thread, um brief, uma worktree.** Nunca reutilize thread para outro brief; o contexto contamina.
3. **Quem escreveu não revisa.** O worker não aprova o próprio trabalho.
4. **Lockfile e `src-tauri/src/lib.rs` são pontos de conflito previsíveis.** Se duas branches tocaram nos dois, o merge da segunda exige `git rebase main` e resolução. Peça ao `PLAN`.
5. **Relatório é alegação, não prova.** O review confere o diff e roda os comandos.
6. **Contexto enche.** Se o `PLAN` começar a esquecer, abra uma thread nova e cole o **P2**. O estado está no repositório.
7. **Dúvida de produto é sua, dúvida técnica é do `PLAN`.** Não gaste seu tempo com a segunda.

## 8. Quando algo dá errado

| Sintoma | Causa provável | Ação |
| --- | --- | --- |
| T3 não acha o `claude` | Fora do PATH ou instalado por version manager | Defina o caminho do binário nas configurações do provider |
| Skills `/poteto-mode`, `/deslop` não existem na thread | O T3 não carrega plugins, ou o plugin não foi instalado | Rode o teste de fumaça de novo; sem skills, use o plano B dos prompts |
| Worker diz que o brief não existe | Brief não estava em `main` quando a worktree foi criada | Peça ao `PLAN` para commitar; apague a worktree e crie outra |
| Branch com nome estranho do T3 | O T3 nomeia a branch sozinho | O P3 manda renomear com `git branch -m` antes do primeiro commit |
| `pnpm` não encontrado no worker | pnpm não instalado, ou o T3 foi aberto antes da instalação | Rode `npm install -g pnpm` e reinicie o T3 |
| Duas threads editaram o mesmo arquivo | Escopos sobrepostos no plano | Integre uma, rebase a outra, e reclame ao `PLAN`: o brief devia separar |
| Thread travada sem resposta | Comando esperando aprovação ou terminal travado | Olhe o painel de aprovação; se for `pnpm install` interativo, cancele |

## 9. Quando voltar ao modo automático

Quando você sentir que o ciclo está mecânico, passe para o modo automático descrito em `ORCHESTRATION.md`: o orquestrador cria as threads sozinho com `/swarm`, numa sessão do Claude Code. Os briefs em `docs/briefs/` continuam valendo, só deixam de ser despachados por você. Troque a linha "Modo de orquestração" do ROADMAP e registre no diário.
