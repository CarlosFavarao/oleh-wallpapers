# Prompts do orquestrador (modo automático)

Modo padrão desde 2026-12-19. Uma sessão do Claude Code em Opus é o orquestrador: lê o estado, despacha as threads de implementação (subagente `implementer`, em Sonnet), recebe os relatórios, revisa (subagente `reviewer`, em Opus), integra por PR e só te pergunta o que é crítico. A regra do que é crítico está em `docs/ORCHESTRATION.md`, seção "Quando perguntar ao operador".

O modo manual no T3 Code continua documentado em [`t3-code.md`](t3-code.md) e [`../T3-GUIDE.md`](../T3-GUIDE.md).

## Antes da primeira sessão automática

1. Commite e dê push no que está na pasta (os docs novos, `.claude/agents/` e `.claude/settings.json`).
2. Confira se o `gh` está logado: `gh auth status`. Se não estiver, `gh auth login`. O orquestrador abre e faz merge dos PRs com ele.
3. Abra um terminal na pasta do repositório e rode `claude`. Selecione o Opus com `/model`.
4. Troque o modo de permissão para **auto** com `Shift+Tab` (ou abra com `claude --permission-mode auto`). Nesse modo um classificador revisa os comandos no lugar de você, e as regras de `.claude/settings.json` liberam o dia a dia (pnpm, git, cargo, `gh pr`) e bloqueiam o perigoso (force push, `git reset --hard`, `gh repo`, `gh release`). Se o modo auto não aparecer para você, use **acceptEdits**: as mesmas regras evitam a maior parte das perguntas.
5. Deixe o PC sem suspender enquanto o orquestrador trabalha.

Por que o terminal e não o T3: subagentes em background e notificações de término são recursos do Claude Code que já confirmamos na documentação. No T3 isso não foi testado. Se quiser tentar lá, rode o mesmo prompt numa thread com **Full access** e veja se os subagentes aparecem.

## Primeira sessão automática

```text
/poteto-mode

Você é o orquestrador do Oleh Wallpapers, no modo automático. Leia CLAUDE.md, docs/ROADMAP.md (Estado atual), docs/ORCHESTRATION.md inteiro, docs/plans/M0.md e docs/briefs/README.md antes de qualquer coisa.

Como você trabalha agora:
- Você despacha as threads sozinho, com o subagente implementer (.claude/agents/implementer.md, Sonnet), uma por brief, cada uma numa worktree em .worktrees/<slug>. Use o "Prompt de despacho" de docs/ORCHESTRATION.md.
- Quando o relatório chegar, você revisa: repete a verificação na worktree, lê o diff, roda /no-comments e chama o subagente reviewer com o brief e a branch. Se precisar de ajuste, retome a mesma thread com SendMessage.
- Com tudo aprovado, você integra: rebase na main, push da branch, gh pr create, gh pr checks --watch quando houver CI, gh pr merge --rebase --delete-branch, git pull, remove a worktree e atualiza o brief e o ROADMAP.
- Só me pergunte o que for crítico pela seção "Quando perguntar ao operador". Todo o resto você decide, registra (ADR se for arquitetura, diário do ROADMAP no resto) e segue. Pergunta não crítica vai para a lista "Perguntas em aberto" do resumo de fim de sessão.
- Se precisar perguntar, junte tudo numa mensagem só, com sua recomendação, e continue o que não depende da resposta.
- Verificação visual no Windows não segura merge: junte os roteiros e me entregue no fechamento do marco.

Primeira tarefa:
1. git status e git log. Acrescente .worktrees/ em .git/info/exclude (o .gitignore só ganha essa linha no M0-01).
2. Faça push da main.
3. Siga a cadeia do docs/plans/M0.md a partir do M0-01: despache, revise, integre, e despache o que ficar desbloqueado (M0-04 e M0-05 rodam juntos). Vá até fechar o M0 ou até uma pergunta crítica travar todo o trabalho restante.
4. No fim, siga o ritual "Ao terminar" de docs/ORCHESTRATION.md.

Fale comigo em português, curto e direto.
```

## Sessões seguintes

```text
/poteto-mode

Retome o Oleh Wallpapers como orquestrador no modo automático. Siga o ritual "Ao começar" de docs/ORCHESTRATION.md (inclui o playbook Session pickup se houver branch ou worktree aberta). Me diga em até cinco linhas onde paramos e o que vai fazer, e siga sem esperar resposta. Só me pergunte o que for crítico. No fim, siga o ritual "Ao terminar".
```

## Atalhos úteis

| Quero | Digo |
| --- | --- |
| Começar o próximo marco | `Planeje o próximo marco do ROADMAP com o Multi-phase plan, escreva os briefs e comece a despachar.` |
| Ver como está | `Status: threads em andamento, PRs abertos, o que falta no marco.` |
| Parar tudo com segurança | `Pare de despachar, espere as threads em andamento terminarem, integre o que estiver aprovado e faça o ritual "Ao terminar".` |
| Entender uma parte do código | `/how como o Host e o Worker trocam os buffers?` |
| Registrar uma decisão nova | `Escreva um ADR para <decisão> usando o template e atualize os docs afetados.` |
| Mudar a API | `Proponha a mudança na spec como ADR, não implemente ainda.` |
