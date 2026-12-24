# M2-13 · Acessibilidade de teclado e foco do playground

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/keyboard-a11y` |
| Base | `main` |
| Depende de | M2-12 (merged) |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Corrigir os problemas de teclado, foco e leitor de tela que a passada final da `/web-design-guidelines` achou no site publicado, em 2026-12-23. Fecha o item "Todo brief de UI passou por `/web-design-guidelines`" da Verificação do M2.

A regra é a de `docs/design.md`, seção Acessibilidade: tudo dá para fazer só com o teclado, o foco é sempre visível e nunca cai no `body`.

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, inteiro, em especial Texto, Acessibilidade, Movimento e "Não fazer"
- `.claude/skills/web-design-guidelines/references/command.md` (as regras usadas na passada)
- Os arquivos citados abaixo

## O que corrigir

Cada item traz o arquivo e a linha da passada (no `main` de 2026-12-23) e o que foi visto. **[live]** foi reproduzido no site publicado.

### Obrigatório

1. **Tab preso no Monaco** (`packages/ui/src/code-editor/editor-surface.tsx:96`) **[live]**. Tab indenta dentro do editor e nada diz que Ctrl+M solta o foco (WCAG 2.1.2). Pela skip link e Tab, o usuário indentou o código sem querer e criou uma cópia do exemplo. Faça as duas coisas:
   - uma dica visível enquanto o editor tem foco vindo do teclado, ligada por `aria-describedby`, com o atalho do Monaco (Ctrl+M liga e desliga o modo em que Tab move o foco). O texto segue `design.md`, Texto, em inglês;
   - o editor entra no modo de Tab que move o foco quando o foco chega pelo teclado (Tab ou skip link), e sai dele quando o usuário digita outra tecla de edição ou clica. Se a API do Monaco não permitir isso de forma limpa, fique só com a dica e diga por quê.
2. **Foco perdido na troca da superfície estática pelo Monaco** (`editor-surface.tsx:153`, `static-code.tsx:107`) **[live]**. Um Tab até 150 ms depois de chegar à caixa de código deixa o foco no `body`. A superfície estática precisa tratar Tab como saída normal, mesmo com o Monaco carregando. O foco não pode ficar num elemento que vai ser desmontado.
3. **Painel da biblioteca não é modal** (`packages/ui/src/library/library-panel.tsx:58`, `apps/web/src/playground/playground.tsx:165`) **[live]**. O `role="dialog"` não tem `aria-modal`, o foco sai do painel e o resto da página não fica `inert`. Fullscreen, Export e Pause recebem foco escondidos atrás do painel. Esc fecha e devolve o foco a quem abriu, como já acontece.
4. **Gaveta abaixo de 1100px** (`apps/web/src/playground/side-panel.tsx:41`) **[live]**. Com a gaveta aberta, o resto da página fica `inert`. Mesma regra do painel.
5. **Anel de foco cortado no trilho** (`packages/ui/src/library/library-rail.module.css:29`) **[live]**. A lista com `overflow-y: auto` corta o anel nas laterais e no topo. O anel tem que aparecer inteiro.
6. **Ativo e focado iguais no trilho** (`library-rail.module.css:51` e `:86`) **[live]**. O contorno do item ativo e o anel de foco são iguais. Faça os dois serem distinguíveis dentro da paleta da Galeria, inclusive quando o item ativo está focado.
7. **Reset joga o foco no `body`** (`packages/ui/src/params-panel/params-panel.tsx:91`) **[live]**. Reset se desabilita ao ser apertado. O foco vai para um lugar que faça sentido (o título do painel ou o primeiro controle). Escolha e diga qual.

### Deve corrigir

8. Editor sem foco visível depois que o Monaco monta (`editor-surface.module.css:1`) **[live]**. Use um anel `:focus-within` igual ao da superfície estática.
9. Tela cheia nativa: o foco vai para o `body` ao entrar e não volta ao botão Fullscreen ao sair (`apps/web/src/playground/use-fullscreen.ts:23`, `:43`) **[live]**.
10. Tela cheia de reserva (quando a API falha): o resto da página continua focável atrás do palco fixo (`use-fullscreen.ts:25`, `gallery.module.css:145`) **[live]**. Use `inert` no resto ou mova o foco para o palco.
11. Botão "+" sem `aria-haspopup="menu"` e `aria-expanded` (`library-rail.tsx:51`) **[live]**.
12. A região `polite` do editor de manifest anuncia JSON parcial a cada tecla (`manifest-editor.tsx:54`). Anuncie só depois de uma pausa na digitação.
13. O card ativo do painel da biblioteca só se distingue pela cor da borda (`library-panel.tsx:136`). Ponha `aria-current="true"`.
14. O aviso de armazenamento no trilho é um ponto de 8px sem foco e só com `title` (`library-rail.tsx:26`). Torne a mensagem alcançável pelo teclado e pelo toque.
15. Miniaturas do trilho sem estado de hover (`library-rail.module.css:44`): a transição está no `border-color`, mas a borda é 0.
16. O aviso "Could not save" mostra o erro cru sem próximo passo (`playground.tsx:27`). Reuse os conselhos por tipo de erro de `packages/ui/src/library/store-notice.ts`.
17. No `Switch`, o espaço entre o rótulo e o controle não é clicável (`packages/ui/src/primitives/switch.module.css:4`). A linha inteira é o alvo.
18. `overscroll-behavior: contain` no painel da biblioteca (`library-panel.module.css:8`) e na rolagem de parâmetros da gaveta (`side-panel.module.css:47`).

### Miudezas (baratas, faça junto)

19. Rótulos de estado da galeria em minúsculas ("loading", "live", `gallery.tsx:13`). Primeira letra maiúscula, como diz `design.md`, e "Loading…" com reticências.
20. `Slider` sem `aria-valuetext={format(value)}` (`primitives/slider.tsx:38`): o leitor diz "0.1" e a tela mostra "0.10".
21. Espaço inseparável antes da versão no card (`library-panel.tsx:145`), para o "·" não sobrar no fim da linha.
22. `text-wrap: balance` no título da galeria e nos nomes dos cards.
23. `translate="no"` na versão, nos valores hex do `ColorField` e em ".oleh".
24. `overflow-wrap: anywhere` na mensagem do `Callout`.

## Fora do escopo

- O atalho `f` da tela cheia sem jeito de desligar (WCAG 2.1.4). Fica anotado no plano.
- Transições de cor nos primitivos, `touch-action`, safe area e preload de fontes.
- Mudar a aparência além do necessário para os itens acima. Quando um item pedir escolha visual (6, 1, 14), siga a paleta e a escala de `design.md` e mostre o print.

## Escopo

**Pode editar:**

- `packages/ui/src/` (primitives, code-editor, params-panel, library, preview), com os testes e as páginas de amostra;
- `apps/web/src/playground/` e `apps/web/src/app.tsx`.

**Não pode editar:**

- `packages/engine/`;
- `docs/`;
- `apps/web/csp.ts`, `apps/web/vite.config.ts`.

## Testes

- Cada item obrigatório tem um teste que falha sem a correção. Teste de navegador quando o comportamento depender de foco real ou de `inert`.
- Os testes existentes continuam passando.

## Commits esperados

Um por grupo de mudança, cada um com seu teste. Sugestão:

1. `fix(ui): let keyboard users leave the code editor`
2. `fix(ui): keep focus on the code editor swap`
3. `fix(web): make the library panel and the drawer modal`
4. `fix(ui): show a distinct, unclipped focus ring on the rail`
5. `fix(ui): keep focus when params are reset`
6. `fix(web): return focus around fullscreen`
7. `fix(ui): announce state and errors accessibly` (8, 11 a 14, 16, 20)
8. `fix(ui): polish hit targets and text wrapping` (15, 17, 18, 19, 21 a 24)

## Verificação

- `pnpm check:js`, `pnpm test` e `pnpm build:web` passam.
- No build do Pages servido por `vite preview --base=/oleh-wallpapers/`, com Playwright no Edge, só com o teclado, em 1440×900 e em 1000×800:
  - skip link → editor → Tab sai do editor sem mudar o código e sem criar cópia;
  - Tab logo depois de chegar à superfície estática não perde o foco (repita com 50, 150 e 400 ms);
  - com o painel da biblioteca aberto, e com a gaveta aberta, Tab nunca chega a um controle escondido. Confira com `document.elementFromPoint` no centro do elemento focado;
  - tela cheia (nativa e de reserva): o foco entra e volta ao botão;
  - Reset não deixa o foco no `body`;
  - em nenhuma parada o `activeElement` é o `body`, e o anel de foco está visível. Tire um print de cada parada do trilho, do editor e do Reset.
- Diga os caminhos dos prints.
- Mate só os processos que você abriu, pelo PID. Nunca `taskkill /IM node.exe`.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/keyboard-a11y
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
