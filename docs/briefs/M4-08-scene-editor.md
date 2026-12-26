# M4-08 · Editor de cena

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m4/scene-editor` |
| Base | `main`, depois do merge do M4-06 |
| Depende de | M4-04, M4-06, M4-07 |
| Pode rodar junto com | M4-09 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design` dentro de `docs/design.md` |
| Status | merged (#49) |

## Objetivo

O editor de nós passa a editar grafos de cena (`graphVersion: 2`). Ele mostra portas `layer`, escolhe sprites do pacote, mostra os erros de taxa na porta e trabalha com grupos: criar um grupo a partir da seleção, entrar nele e sair. Com isso, uma pessoa monta uma cena com sprite, partículas e movimento só com nós, sem que a tela vire o emaranhado de 213 nós do Aquário antigo. Fecha o item "Editor de nós com camadas" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md` inteiro, em especial "Editor de nós"
- `docs/wallpaper-api.md`: a seção graph.json inteira, com Cenas, Taxa, Camadas, Movimento, Partículas e Grupos
- `docs/decisions/0010-node-graph.md`, `docs/decisions/0011-scenes.md`
- `packages/ui/src/node-editor/` inteiro
- `packages/engine/src/graph/`: o catálogo (categorias, tipos de valor `integer`, `choice`, `sprite` e `text`, `perFrame`, `dependsOn`), `graphRates`, `GraphError` (`groups`, `instances`) e os tipos de grupo
- `apps/web/src/playground/`: como o rascunho passa grafo, erros e sprites ao `NodeEditor`

## Escopo

**Pode editar:**

- `packages/ui/src/node-editor/` e os testes dele
- `packages/ui/src/index.ts`, para exportar o necessário
- `apps/web/src/playground/`, só para passar ao `NodeEditor` os nomes dos sprites do rascunho e o que mais o editor precisar

**Não pode editar:** `docs/`, `packages/engine` (se faltar algo no engine, pare com `BLOCKED` e descreva a função que falta), `packages/wallpapers`, `apps/web/src/store` e qualquer coisa fora da lista acima.

## O que construir

- **Grafo de cena:**
  - O editor abre e edita grafos `graphVersion: 2`, com o nó `scene` no lugar de `output`.
  - A paleta mostra as categorias novas do catálogo (camadas, movimento, grupos) e esconde os nós que não valem para a versão do grafo.
  - Grafos 1.1 continuam como hoje.
- **Porta `layer`:** tem cor e forma próprias, diferentes das portas de valor, e só liga em outra porta `layer`. A cor vem dos tokens do `design.md`.
- **Valores novos nas propriedades:** `properties.tsx` desenha os tipos de valor que ainda faltam.
  - `integer`: campo numérico com passo 1.
  - `choice`: seleção.
  - `sprite`: seleção com os sprites do pacote, com miniatura se couber e com o estado "sem sprites, importe na aba Sprites".
  - `text` longo: `art` e `chars`.
- **Taxa:**
  - As portas por célula (de `graphRates`) têm um indicador visual discreto.
  - Uma ligação que o validador recusa com `depends on the cell` aparece com o erro na porta de entrada e na aresta, com a mensagem legível.
- **Grupos:**
  - **Criar da seleção:** com dois ou mais nós selecionados, uma ação cria um grupo.
    - As arestas que cruzam a fronteira viram entradas e saídas do grupo, com tipo e nome derivados da porta.
    - Os nós vão para dentro e um nó `group` fica no lugar.
    - Tudo é uma única edição, que o desfazer do editor reverte.
  - **Entrar e sair:**
    - Entra-se com duplo clique, Enter ou uma ação no nó `group`.
    - Dentro do grupo, a tela mostra os nós dele e uma trilha (grafo > grupo > grupo) para voltar. Esc sobe um nível.
    - Editar dentro do grupo muda a definição, e todos os usos mudam junto.
  - **Entradas e saídas:** dá para renomear, mudar o default e remover entradas e saídas no painel de propriedades do `groupInput` e do `groupOutput`. Nome inválido ou repetido mostra o erro no campo. O nome `group` é reservado.
  - **Erros dentro de grupos:** um erro com `groups` e `instances` marca o nó `group` no nível de cima, com contagem. Ao entrar, o erro aparece no nó e na porta de dentro.
- **Teclado e leitor de tela:** criar grupo, entrar, sair e a trilha funcionam pelo teclado, com nomes acessíveis. O foco cai num lugar sensato ao entrar e ao sair.

## Fora do escopo

- Reescrever o Aquário e o modelo de cena (M4-09).
- Biblioteca de grupos entre wallpapers.
- Editar o desenho de sprites.

## Commits esperados

1. `feat(ui): edit scene graphs with layer ports and new value kinds`
2. `feat(ui): show per-cell ports and rate errors in the node editor`
3. `feat(ui): create node groups from a selection`
4. `feat(ui): enter and leave node groups`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Os testes do editor 1.1 continuam com as mesmas expectativas.
- **Testes de navegador:**
  - Monte uma cena com `fill`, `spriteLayer` com sprite escolhido, `particles` e `pingpong`, ligue tudo ao `scene`, e o validador fica sem erro.
  - Cubra a porta `layer`, que recusa porta de valor, e o erro de taxa ao ligar `cell.x` numa posição.
  - Cubra criar grupo de três nós com arestas cruzando a fronteira, desfazer, entrar, editar, sair com Esc e pela trilha, e o erro dentro do grupo.
- **Equivalência:** o grafo criado pela ação de grupo compila para o mesmo `main.js` do grafo antes de agrupar.
- **No navegador** (`pnpm dev:web`, porta exclusiva 5561, encerre pelo PID):
  - Faça o roteiro: crie um wallpaper de nós de cena, importe um PNG na aba Sprites, use-o num `spriteLayer` que nada com `pingpong`, acrescente partículas, agrupe o peixe, entre e saia do grupo.
  - Tire capturas em 1600 e 1280 px.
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
