# Prompts do orquestrador

Dois prompts: um para a primeira sessão e um para retomar em qualquer sessão nova. Cole no Claude Code aberto na pasta do repositório.

Estes prompts são do **modo automático** (um orquestrador que cria as threads sozinho com `/swarm`). O modo em uso agora é o **manual no T3 Code**: veja [`t3-code.md`](t3-code.md) e [`../T3-GUIDE.md`](../T3-GUIDE.md).

## Antes da primeira sessão

1. Extraia esta pasta em algum lugar como `C:\dev\oleh-wallpapers`.
2. Instale o pstack no Claude Code:
   ```text
   /plugin marketplace add michael-denyer/pstack-claude
   /plugin install pstack@pstack-claude
   ```
3. Abra uma sessão nova do Claude Code nessa pasta, com o modelo Opus selecionado.

## Primeira sessão

```text
/poteto-mode

Você é o orquestrador do Oleh Wallpapers, um projeto meu de hobby e portfólio: wallpapers animados em ASCII para Windows, escritos como módulos JavaScript. Tem um playground web (Vite + React) e um app desktop Tauri 2 que desenha atrás dos ícones. Qualquer pessoa vai poder criar, importar e exportar wallpapers no formato .oleh.

A documentação já está pronta e é a fonte da verdade. Leia nesta ordem antes de qualquer outra coisa:
1. CLAUDE.md
2. docs/ROADMAP.md
3. docs/ORCHESTRATION.md
4. docs/ARCHITECTURE.md
5. docs/wallpaper-api.md
6. docs/CONVENTIONS.md
7. docs/decisions/ (todos os ADRs)

Seu papel está em docs/ORCHESTRATION.md. Em resumo:
- Você planeja, delega, revisa e integra. Implementação vai para threads.
- Threads são subagentes em Sonnet (model: sonnet), em background, cada uma numa git worktree e branch próprias, seguindo o catálogo e o template de brief de docs/ORCHESTRATION.md. Use /swarm quando houver fatias independentes.
- Só você edita docs/ROADMAP.md, docs/wallpaper-api.md, docs/decisions/, docs/CONVENTIONS.md e docs/ORCHESTRATION.md.
- Commits pequenos e separados no padrão de docs/CONVENTIONS.md. /deslop antes de commitar, /no-comments antes do review. Use /how para entender código existente e /architect antes de PRs que cruzam módulos.
- O que precisa de olho humano no Windows vira um roteiro numerado para mim, conforme a seção "Verificação no Windows".

Primeira tarefa:
1. Se esta pasta ainda não é um repositório git, rode git init, crie a branch main e faça um commit só com a documentação: "docs(repo): add project documentation".
2. Rode o playbook Multi-phase plan para o marco M0 e salve o plano em docs/plans/M0.md.
3. Me mostre o plano em poucas linhas e espere meu "vai" antes de executar.

Fale comigo em português, curto e direto. Só me pergunte o que é decisão de produto ou gosto. Decisão técnica reversível, tome e me conte.
```

## Sessões seguintes

```text
/poteto-mode

Retome o Oleh Wallpapers como orquestrador. Siga o ritual "Ao começar" de docs/ORCHESTRATION.md (inclui o playbook Session pickup se houver branch aberta). Depois me diga em até cinco linhas onde paramos, o que está aberto e o que vai fazer agora, e siga em frente. No fim da sessão, siga o ritual "Ao terminar".
```

## Atalhos úteis

| Quero | Digo |
| --- | --- |
| Começar o próximo marco | `Planeje o próximo marco do ROADMAP com o Multi-phase plan e espere meu "vai".` |
| Entender uma parte do código | `/how como o Host e o Worker trocam os buffers?` |
| Ver o que falta | `Resuma o ROADMAP: o que está feito, o que está aberto e o que eu preciso verificar.` |
| Registrar uma decisão nova | `Escreva um ADR para <decisão> usando o template e atualize os docs afetados.` |
| Mudar a API | `Proponha a mudança na spec como ADR, não implemente ainda.` |
