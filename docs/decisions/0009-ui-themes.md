# 0009. Definir a aparência da interface por temas

- **Status:** aceita
- **Data:** 2026-12-22

## Contexto

O operador escolheu a direção visual Galeria para o playground e quer que outros temas entrem depois, como o Fósforo e o Papel, que também foram esboçados (ver `docs/design.md`). Cada parte da interface é feita por uma thread diferente. Se uma cor ou fonte ficar escrita direto num componente, cada tema novo vai exigir procurar e trocar valores no app inteiro.

Um colega do operador resolveu o mesmo problema no `react-desk` (`github.com/lotexiu/ts-monorepo`, pasta `apps/react-desk/src/themes`). Nesse app:

- cada tema é um objeto de dados com id, nome e descrição;
- uma biblioteca transforma esse objeto em tokens;
- os tokens viram variáveis CSS no `<html>`, que também recebe `data-style`;
- o que os tokens não expressam fica num CSS do tema, escrito com seletores `[data-style='x']`.

## Decisão

A aparência da interface vem de um objeto `Theme` por tema, em `packages/ui/src/theme/`. Os componentes usam só as variáveis CSS que esse objeto gera.

- **O objeto `Theme`.** Cada tema declara:
  - `id`, `label` e `colorScheme` (`dark` ou `light`);
  - as cores com nome de função (`bg`, `surface`, `text`, `accent`...), em `#rrggbb`;
  - as três famílias de fonte (`display`, `body`, `mono`);
  - os tokens de forma (raios, a sombra da moldura, o fundo da página);
  - as cores de sintaxe do editor;
  - `loadFonts`, um import dinâmico das fontes do tema.

  O tipo exige todas as chaves. Um tema novo que esqueça um token não compila.
- **`applyTheme(root, theme)`.** Escreve as variáveis no elemento raiz, junto com `data-theme` e `color-scheme`. Só o tema ativo baixa as próprias fontes.
- **O registro.** `themes` lista os temas e `defaultTheme` aponta a Galeria. `findTheme(id)` devolve o tema ou `undefined`, para validar um id salvo antes de usar.
- **Contraste testado.** Um teste percorre todos os temas do registro e confere, pelo cálculo da WCAG:
  - 4,5:1 para os pares de texto;
  - 3:1 para bordas de controle e o acento usado como marca.

  Um tema novo entra no teste sem ninguém precisar lembrar dele.
- **Editor.** O tema do Monaco é derivado do mesmo objeto. Por isso as cores ficam em hex, e não em `oklch` nem `color-mix`.
- **Personalidade além dos tokens.** Um tema pode ter um CSS próprio com seletores `[data-theme="<id>"] [data-part="<parte>"]`. É o caso das linhas de varredura do Fósforo. Os componentes marcam suas partes com `data-part` e nunca dependem desse CSS para funcionar.

O que fica para quando o segundo tema entrar: a troca de tema na interface e a escolha salva entre visitas. Hoje há um tema só, e a troca ainda não teria uso.

## Alternativas consideradas

- **Paletas geradas de uma cor-semente em OKLCH, com contraste ajustado em tempo de execução (como no `react-desk`):** permite trocar o acento e alternar claro e escuro em qualquer tema. Teremos poucos temas, cada um com cores escolhidas à mão a partir de um esboço. O teste de contraste dá a mesma garantia sem uma biblioteca de cor no bundle.
- **Ajustes do usuário (arredondamento, densidade, animação), como no `react-desk`:** ficam fora do escopo do playground. A animação segue o `prefers-reduced-motion` do sistema.
- **Um modo claro e um escuro por tema:** dobra o trabalho de cada tema. O Papel é claro e a Galeria é escura: cada tema tem um esquema só.
- **Variáveis CSS escritas à mão num arquivo por tema:** não dá para testar contraste nem gerar o tema do Monaco sem ler CSS.
- **Biblioteca de CSS-in-JS ou um tema do Tailwind:** mais uma dependência para o que variáveis CSS já fazem.

## Consequências

- Um tema novo é um arquivo em `packages/ui/src/theme/themes/`, as fontes dele e, se precisar, um CSS com `[data-theme]`.
- Escrever cor, fonte ou raio direto num componente é erro de review. O `design.md` lista os tokens.
- Os componentes escolhem o próprio jeito de aplicar estilo (CSS Modules), mas os valores sempre vêm das variáveis do tema.
- O fundo do `<html>` precisa existir antes do JavaScript rodar, para não piscar branco: `color-scheme` e a cor de fundo da Galeria ficam também no `index.html` (M2-10).
- O wallpaper não segue o tema: as cores dele são as do código do autor. O tema só pinta a moldura em volta.
