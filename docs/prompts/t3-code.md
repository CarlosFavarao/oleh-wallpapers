# Prompts para o modo manual (T3 Code)

Prompts de copiar e colar. O passo a passo de quando usar cada um está em [`docs/T3-GUIDE.md`](../T3-GUIDE.md).

Convenção de nomes das threads no T3: `PLAN` para o planejador e `W <ID do brief>` para cada thread de implementação, por exemplo `W M0-01-repo-tooling`.

## P1 · Planejador, primeira sessão

Thread `PLAN`: modelo Opus, pasta do projeto (sem worktree), modo Plan para o planejamento e depois modo de chat.

```text
/poteto-mode

Você é o planejador e orquestrador do Oleh Wallpapers, um projeto meu de hobby e portfólio: wallpapers animados em ASCII para Windows, escritos como módulos JavaScript. Tem um playground web (Vite + React) e um app desktop Tauri 2 que desenha atrás dos ícones. Qualquer pessoa vai poder criar, importar e exportar wallpapers no formato .oleh.

Estamos no MODO MANUAL: eu uso o T3 Code e sou o despachante. Eu abro cada thread de implementação (Sonnet, numa worktree própria) e colo o prompt dela. Você NÃO dispara threads de implementação. Você planeja, escreve briefs, revisa branches e integra. Pode usar subagentes só para pesquisa e revisão.

Leia nesta ordem antes de qualquer coisa:
1. CLAUDE.md
2. docs/ROADMAP.md
3. docs/ORCHESTRATION.md (seção "Modos de operação" e o catálogo de threads)
4. docs/ARCHITECTURE.md
5. docs/wallpaper-api.md
6. docs/CONVENTIONS.md
7. docs/decisions/ (todos os ADRs)
8. docs/briefs/README.md e docs/briefs/_template.md

Primeira tarefa:
1. Confirme com git status e git log que esta pasta é um repositório git com o commit da documentação em main. Se não for, me avise e pare. Não rode git init sozinho.
2. Rode o playbook Multi-phase plan para o marco M0 e escreva docs/plans/M0.md.
3. Escreva um brief por PR em docs/briefs/M0-NN-slug.md, a partir de docs/briefs/_template.md, na ordem de execução. Em cada um, preencha "Depende de" e "Pode rodar junto com". Atualize o índice em docs/briefs/README.md.
4. Commite direto em main, em dois commits: "docs(plans): add M0 plan" e "docs(plans): add M0 briefs". As worktrees das threads partem de main e precisam enxergar os briefs.
5. Me responda com a tabela dos briefs (ID, thread, depende de, roda junto com) e diga qual eu devo abrir primeiro e com qual prompt.

Fale comigo em português, curto e direto. Só me pergunte o que é decisão de produto ou gosto. Decisão técnica reversível, tome e me conte. Explique em uma linha o porquê da ordem dos briefs, estou aprendendo a orquestrar.
```

## P2 · Planejador, retomar

Thread `PLAN` nova, em qualquer sessão seguinte.

```text
/poteto-mode

Retome o Oleh Wallpapers como planejador no modo manual (T3 Code). Siga o ritual "Ao começar" de docs/ORCHESTRATION.md e rode o playbook Session pickup se houver branch ou worktree aberta (git worktree list). Cruze com o índice de docs/briefs/README.md. Depois me diga em até cinco linhas: onde paramos, quais briefs estão em andamento ou em review, qual é o próximo brief a despachar e o que eu preciso fazer agora.
```

## P3 · Worker, abrir uma thread de implementação

Nova thread no T3: modelo Sonnet, **New worktree** a partir de `main`, modo de permissão conforme o guia. Troque `<ID>` pelo nome do arquivo do brief sem `.md`.

```text
Você é uma thread de implementação do Oleh Wallpapers, projeto de wallpapers ASCII animados para Windows.

Seu brief: docs/briefs/<ID>.md

1. Leia CLAUDE.md e depois o brief inteiro, e os documentos que ele manda ler.
2. Se o arquivo do brief não existir nesta worktree, pare e responda RESULTADO: BLOCKED.
3. Confira a branch com git branch --show-current. Se for diferente da branch do brief, renomeie antes do primeiro commit: git branch -m <branch do brief>.
4. Faça só o que o brief pede, só nos arquivos do escopo. Não edite docs/ROADMAP.md, docs/wallpaper-api.md, docs/decisions/, docs/briefs/ nem docs/plans/.
5. Um commit por mudança lógica, no padrão de docs/CONVENTIONS.md, com o teste junto do comportamento. Rode /deslop antes de cada commit e /no-comments no final. Se o brief mexe em interface, use também /frontend-design e leia docs/design.md antes do primeiro componente. Se essas skills não estiverem disponíveis aqui, aplique as regras do CLAUDE.md na mão: sem comentários, tipos explícitos, validação só na fronteira.
6. Não faça push nem abra PR. Eu faço isso pelo T3.
7. Se precisar de algo fora do escopo, ou a spec parecer errada, pare e responda BLOCKED com a mudança proposta. Decisão reversível, tome e registre em DECISÕES.

Termine com o relatório no formato da seção "Relatório final" do brief, e nada depois dele.
```

## P4 · Planejador, revisar uma branch

Na thread `PLAN`, depois que o worker entregou o relatório. Cole o relatório inteiro no fim.

```text
Revise a branch <branch> do brief <ID>.

1. Rode git log main..<branch> --oneline e git diff main...<branch> --stat. Confira se os commits seguem docs/CONVENTIONS.md e se nenhum arquivo fora do escopo do brief foi tocado.
2. Leia o diff inteiro. Compare com a spec (docs/wallpaper-api.md) e com a arquitetura.
3. Rode /no-comments no diff e os comandos de verificação do brief, na worktree da branch. Se o brief for de interface, rode também /web-design-guidelines nos arquivos de UI alterados e trate os achados como sugestões a pesar, não como ordens.
4. Cheque o relatório da thread contra o que você viu. Relatório otimista demais conta como problema.
5. Responda com APROVADO ou AJUSTAR. Em AJUSTAR, liste os problemas numerados, com arquivo e linha, e escreva o texto da correção para eu colar numa nova thread (P5).

Relatório da thread:
<cole aqui>
```

## P5 · Worker, rodada de correção

Nova thread Sonnet, **na worktree da mesma branch** (não crie worktree nova; abra a thread na branch existente) ou numa worktree nova a partir da branch, conforme o T3 permitir.

```text
Você está corrigindo a branch <branch> do brief docs/briefs/<ID>.md, depois de um review que pediu ajustes.

Leia CLAUDE.md e o brief. Os problemas encontrados no review:
<cole a lista numerada do planejador>

Corrija só esses pontos, em commits novos e separados (nada de reescrever o histórico já entregue). Mesmas regras do brief: escopo, commits, sem comentários, sem push. Termine com o relatório no formato do brief.
```

## P6 · Planejador, fechar o ciclo

Na thread `PLAN`, depois do PR integrado em main e do `git pull`.

```text
O PR do brief <ID> foi integrado em main e já dei git pull. Faça o fechamento:
1. Confirme com git log que os commits estão em main.
2. Marque no docs/ROADMAP.md só os itens que o brief fechou e cuja verificação foi feita. Se algo depende de olho humano meu no Windows, deixe como [~] e me dê o roteiro numerado.
3. Mude o Status do brief para merged e atualize o índice de docs/briefs/README.md.
4. Atualize "Estado atual" do ROADMAP e acrescente uma linha no Diário de sessões.
5. Commit direto em main: "docs(roadmap): ..." e "docs(plans): ...".
6. Me diga qual é o próximo brief a despachar, quais já estão liberados para rodar em paralelo e peça para eu abrir as threads.
```

## P7 · Planejador, planejar o próximo marco

```text
O marco <Mx> fechou. Rode o playbook Multi-phase plan para o <My> conforme docs/ROADMAP.md, escreva docs/plans/<My>.md e os briefs em docs/briefs/, na ordem de execução e com "Depende de" e "Pode rodar junto com" preenchidos. Antes de escrever, rode /architect para os pontos que cruzam módulos e cole o esboço de tipos nos briefs que o compartilham. Commite em main e me entregue a tabela e o plano de paralelismo: quantas threads eu abro ao mesmo tempo e por quê.
```
