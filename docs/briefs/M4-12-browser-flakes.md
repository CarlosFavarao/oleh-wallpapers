# M4-12 · Estabilizar os testes de navegador

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m4/browser-flakes` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M4-11 |
| Modelo sugerido | Opus (bug-fix) |
| Skills | padrão; aplique `principle-fix-root-causes` e `principle-attack-the-premise` |
| Status | em andamento |

## Objetivo

O CI do `main` falhou em 4 das últimas 5 execuções. Nenhuma falha vem de uma mudança nova: são testes de navegador que falham sob carga e passam quando rodam sozinhos. O número de testes de navegador cresceu no M4, e a taxa de falha cresceu junto.

Encontre a causa de cada falha e corrija onde ela nasce: no produto, se o defeito for real, ou no teste, se a premissa dele for falsa. Aumentar o timeout ou repetir o teste só vale quando a medição mostra que a operação é lenta mesmo, não para esconder uma corrida.

## O que já se sabe

1. **`packages/ui/src/code-editor/editor-keyboard.browser.test.tsx`, "tells keyboard users how Tab behaves through aria-describedby".**
   - No CI do `main` (`c58dbb7`, `712215a`, `c1095e2`) e no PR #52 (duas vezes), a dica mostra "Tab indents here…" quando o teste espera "Tab leaves the editor…".
   - O #53 pôs a leitura num `waitFor`, e a falha continuou em `c1095e2`. Então o modo não fica em `leaves` nem depois de 1 s: não é uma leitura cedo demais.
   - `document.activeElement` é o input do Monaco: o `aria-describedby` dele aponta para a dica. O modo é `unfocused`, `pointer` ou `indents`, porque `tabHint` mostra o mesmo texto para os três (`tab-escape.ts:20`).
   - Hipóteses ainda não testadas:
     - o Monaco dispara `onDidBlurEditorText` sem que o foco saia do input, por exemplo num blur da janela ou da página;
     - `onDidChangeContent` dispara durante a montagem;
     - `markPointer` é chamado por um evento de ponteiro que sobrou de outro teste.
   - Não reproduziu localmente em 3 rodadas de `--project ui-browser`.
2. **`packages/ui/src/node-editor/pending-focus.browser.test.tsx`, "does not pull focus back to the added node after the user chose another node".**
   - Falhou no PR #52 e reproduziu no `main`, sem o M4-11: 1 falha em 4 rodadas de `--project ui-browser`, 0 em 12 rodadas do arquivo sozinho.
   - Os `focusin` gravados foram `['sin-2', 'wave', null, null, null]`: o `sin-2` ganha foco depois de `inert = false` e antes do clique em `wave`.
   - O efeito sem dependências em `workspace.tsx` (perto da linha 219) foca `pendingFocus` a cada render. Qualquer render entre tirar o `inert` e o clique foca o `sin-2`.
   - Decida, com evidência, qual caso é o real:
     - o render vem do próprio `pointerdown` em `wave`. Então é um defeito do produto: o foco pisca para o nó pendente quando a pessoa clica em outro nó, e `pendingFocus` deveria ser limpo no `pointerdown`, não no clique;
     - o render vem de outra coisa, antes do gesto. Então focar o nó pendente é o comportamento pedido pelo primeiro teste do arquivo, e a premissa do segundo teste está errada: ele só deve olhar o foco a partir do gesto da pessoa.
3. **`packages/ui/src/node-editor/group-navigation.browser.test.tsx`, "enters with Enter on the focused group node and with Open group".**
   - Falhou uma vez localmente sob carga, com `Unable to find role="group" and name "Group group, 1 input connected, press Enter to open"`.
4. **Outras falhas conhecidas sob carga**, já anotadas no diário do ROADMAP:
   - `side-panel`
   - preview "draws the wallpaper"
   - `author-types`
   - wallpaper-host "delivers frames"
   - `package-zip-limit`
   - scene-editor "builds a scene…"

   Trate cada uma se o tempo permitir, com a mesma regra.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `packages/ui/vitest.browser.config.ts`, `apps/web/vitest.browser.config.ts`
- `packages/ui/src/code-editor/` (`use-tab-escape.ts`, `editor-surface.tsx`, `tab-escape.ts`)
- `packages/ui/src/node-editor/workspace.tsx`

## Escopo

**Pode editar:**
- os testes de navegador de `packages/ui` e `apps/web`;
- `packages/ui/src/code-editor/` e `packages/ui/src/node-editor/workspace.tsx`, se a causa estiver no produto;
- os `vitest.browser.config.ts`, se a causa estiver na forma como a suíte roda. Se mexer neles, meça e diga quanto tempo a suíte ganhou ou perdeu.

**Não pode editar:** `.github/workflows/`, a spec, os docs.

## Como reproduzir

- Gere a carga do CI: rode `pnpm exec vitest run --project ui-browser` enquanto `--project wallpapers --project engine` roda em paralelo.
- Repita até falhar e grave os eventos dentro do teste (foco, ponteiro, transições de modo) para ver a ordem real.
- Tire a instrumentação antes de commitar.
- Uma correção só conta como provada com 10 rodadas sob carga sem a falha, e com o teste ainda falhando quando o comportamento que ele protege é quebrado de propósito.

## Fora do escopo

Mudar o comportamento que os testes protegem, a menos que seja o defeito encontrado.

## Commits esperados

Um commit por causa, com o escopo do pacote, por exemplo `fix(ui): …` ou `test(ui): …`. O corpo diz a causa encontrada e a evidência.

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Para cada teste corrigido: a ordem de eventos que mostrou a causa, e o resultado das 10 rodadas sob carga.
- Rode `/no-comments` antes do relatório.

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
