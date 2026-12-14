# <ID> · <título curto>

| Campo | Valor |
| --- | --- |
| Thread | <nome do catálogo em docs/ORCHESTRATION.md> |
| Branch | `<marco>/<slug>` |
| Base | `main` |
| Depende de | <IDs de briefs que precisam estar `merged`, ou "nada"> |
| Pode rodar junto com | <IDs de briefs sem sobreposição de arquivos, ou "nenhum"> |
| Modelo sugerido | Sonnet |
| Skills | <`/frontend-design` em brief de interface; senão "padrão"> |
| Status | pendente |

## Objetivo

Uma frase com o resultado observável. Ligue ao item do ROADMAP que isso fecha.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- <seções exatas de docs/ARCHITECTURE.md, docs/wallpaper-api.md, ADRs>

## Escopo

**Pode editar:**

- <arquivos e pastas>

**Não pode editar:** `docs/ROADMAP.md`, `docs/wallpaper-api.md`, `docs/decisions/`, `docs/briefs/`, `docs/plans/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

<descrição objetiva da unidade. Cole aqui o esboço de tipos do /architect quando houver. Liste decisões já tomadas para a thread não reabrir.>

## Fora do escopo

<o que parece relacionado mas não é para fazer agora>

## Commits esperados

Um por mudança lógica, teste junto do comportamento, todo commit compila e passa.

1. `<type(scope): subject>`
2. `<type(scope): subject>`

## Verificação

- `<comando>` passa
- <comportamento observável que prova o resultado>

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
