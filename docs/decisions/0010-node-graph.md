# 0010. Wallpaper também pode ser um grafo de nós, compilado para `main.js`

- **Status:** aceita
- **Data:** 2026-12-25

## Contexto

O ADR 0002 decidiu que wallpaper é criado só por código, sem editor visual. No fechamento do M2, o operador testou o playground e achou o código confuso para quem não programa. Um colega dele sugeriu scripts em nós, no estilo do Blender, e um motor que rode a mesma lógica em JS e em Rust. O operador aprovou os nós como próximo marco (M3) em 2026-12-25, com a condição de manter a essência do projeto: o código continua existindo.

Forças:

- Quem não programa precisa montar um efeito ligando blocos, vendo o resultado ao vivo.
- Quem programa não pode perder nada: modo célula, modo grade e `setup` seguem iguais.
- O runtime, o renderer, a biblioteca e o desktop não devem precisar saber que um wallpaper veio de nós.
- Um motor futuro em Rust (sugestão do colega, em Futuro) só consegue rodar o mesmo wallpaper se a lógica for dado com semântica fixa, não JS livre.

## Decisão

1. Um wallpaper pode ter um `graph.json` opcional: um grafo de nós tipados, descrito como dado em `docs/wallpaper-api.md` (API 1.1).
2. O grafo é a fonte da verdade quando existe. O `main.js` é gerado dele por um compilador puro em `packages/engine/src/graph`, e continua obrigatório no pacote. Quem roda o wallpaper (Worker, desktop) só vê o `main.js`.
3. A v1 do grafo gera **modo célula**: cada nó é uma função pura da célula, do tempo e dos parâmetros. Sprites de ASCII art entram como nó de consulta por célula, sem estado.
4. A semântica de cada nó (fórmula, padrões, casos de borda como divisão por zero) fica na spec, com precisão suficiente para outra implementação dar o mesmo resultado.
5. O editor de nós usa React Flow (`@xyflow/react`, MIT), carregado sob demanda como o Monaco. Toda ligação que se faz arrastando também se faz pelo teclado, num painel de propriedades.
6. Converter para código é de mão única: o grafo sai e o `main.js` gerado vira código editável.

## Alternativas consideradas

- **Interpretar o grafo no Worker, sem gerar código:** dispensa o compilador, mas o runtime ganharia um segundo caminho de execução e o desktop teria de conhecer grafos. Gerar `main.js` reaproveita tudo o que o M1 provou.
- **Grafo que gera modo grade, com estado e partículas:** cobre chuva e cardumes, mas exige laços e memória entre frames no grafo, o que complica a semântica e uma futura implementação em Rust. Fica para uma versão seguinte do grafo.
- **Editor de nós próprio, sem biblioteca:** controle total do visual, mas arrastar, conectar, dar zoom e mover com teclado já estão resolvidos no React Flow, que aceita tema por CSS.
- **Litegraph, Rete.js:** Litegraph desenha em canvas e não dá acessibilidade nem tema por CSS; Rete.js tem mais camadas de plugin que o necessário.
- **Motor em Rust já agora:** reduz memória por monitor, mas dobra o motor. Reavaliar depois do desktop no Windows (M6), com memória medida.

## Consequências

- O ADR 0002 continua valendo para o código. Este ADR acrescenta um segundo jeito de autoria em cima dele.
- O leitor de pacote aceita `graph.json` e valida o schema na entrada. Um `.oleh` com grafo continua rodando em qualquer lugar que rode `main.js`.
- Um `.oleh` de terceiros pode trazer um `main.js` que não bate com o grafo. Na importação, se o grafo compila, o `main.js` é regerado; o código continua rodando só no Worker.
- O compilador gera código a partir de dado de terceiros: strings entram só por `JSON.stringify`, ids de nó nunca viram identificadores, números são validados como finitos. Há testes de injeção.
- O bundle do playground ganha o React Flow num chunk separado, fora do carregamento inicial.
- Peixes, árvores e cenas com sprites cabem na v1. Partículas e simulações continuam em código até o grafo ganhar estado.
