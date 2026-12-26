# 0011. Cenas: sprites coloridos, brilho e grafo de camadas

- **Status:** aceita
- **Data:** 2026-12-25

## Contexto

No fechamento do M3, o operador testou o editor de nós e achou o resultado complexo demais para o que ele faz. O Aquário tem 213 nós, e nem com o zoom máximo dá para ver o grafo inteiro. O ADR 0010 fez cada nó ser uma conta por célula, como um shader. Isso funciona, mas é baixo nível demais para montar uma cena: um peixe que nada vira dezenas de nós de seno, resto e comparação.

O operador mostrou as referências que motivaram o projeto: o [ascii-lab](https://github.com/sapozhkov/ascii-lab-public) (MIT) e o [leo.code.art](https://leo-code-art.vercel.app/). O que dá detalhe a elas:

- Células pequenas. O Canal City usa 180×156 células de 6×9 px.
- Cor de frente e fundo por célula.
- Um pós-processamento de brilho, que faz as luzes "acenderem".
- Desenhos e quadros pré-calculados.
- Centenas de linhas de código por cena.

As duas renderizam vídeo offline, em Python. Aqui o wallpaper roda ao vivo.

O que já existe cobre parte disso: fonte de 8 px, até 400 colunas, `fg` e `bg` por célula e renderer WebGL2. Faltam o brilho, sprites coloridos (de PNG) e um jeito de compor cena nos nós sem descer à conta por célula. O operador aprovou esse caminho em 2026-12-25, como o marco M4 · Cenas, antes da Vitrine.

Forças:

- Quem não programa quer montar "fundo + peixes nadando + bolhas" com poucos blocos.
- Quem programa quer usar os mesmos sprites e o mesmo brilho no código.
- O runtime continua rodando só `main.js` no Worker. O grafo continua gerando código, sem interpretador.
- A semântica dos nós segue fixa na spec, para que um motor futuro em Rust dê o mesmo resultado.
- O orçamento é de tempo real: 30 fps numa grade de 400×135.

## Decisão

1. **Sprites no pacote (API 1.2).**
   - O `.oleh` aceita arquivos `sprites/<nome>.json`. Cada um é uma grade com caractere, `fg` e `bg` por célula, com transparência.
   - O formato está na spec, em texto compacto: cores em hex por linha.
   - O pacote não guarda o PNG de origem. A conversão de PNG para sprite acontece no editor, por uma função pura do engine, e o resultado é o JSON.
   - No Worker, os sprites chegam já validados e ficam em `ctx.sprites`.
   - O modo grade ganha `grid.sprite(sprite, x, y, options)`.
2. **Brilho (API 1.2).**
   - `render.glow` (de 0 a 1) liga um pós-processamento no renderer: desfoque dos pixels claros somado à imagem.
   - É efeito visual, sem valor exato na spec. Em 0, a imagem é a mesma da 1.1.
   - O usuário pode desligar o brilho nas configurações do app.
3. **Grafo de cena (`graphVersion: 2`, API 1.2).**
   - **Saída de cena.** Um grafo termina em `output`, como na 1.1, que gera modo célula, ou em `scene`, que gera modo grade. A cena empilha até 8 camadas.
   - **Camadas.** `fill` é um campo por célula, com máscara. `spriteLayer` desenha um sprite do pacote ou uma arte em texto. `particles` tem quatro tipos (cair, subir, derivar, piscar), em forma fechada sobre o tempo, sem estado. `text` escreve texto. `stack` junta camadas.
   - **Movimento.** `wave`, `travel`, `pingpong` e `wander` dão números que mudam com o tempo, para posicionar camadas. Um peixe que vai e volta é um `pingpong` ligado em `x`, com a saída `back` ligada em `flip`.
   - **Taxa por porta.** Cada valor é "por frame" ou "por célula". É por célula se depende de `x`, `y`, `u` ou `v` do nó `cell`. Entradas de posição de camada só aceitam valores por frame: o validador recusa o resto com erro na porta. O compilador calcula os valores por frame uma vez por frame. Isso resolve o item de performance do M3-06.
   - **Grupos.** Um grafo pode definir grupos, cada um com entradas e saídas tipadas. Um nó `group` usa o grupo como um bloco só. O compilador expande os grupos, sem recursão e com até 4 níveis de profundidade.
4. A spec passa a 1.2. As entradas planejadas (mouse e áudio) passam a 1.3.

## Alternativas consideradas

- **Manter nós por célula e só esconder a complexidade com grupos:** reduziria a tela, mas o grafo gerado continuaria fazendo por célula o que é por frame, e um peixe continuaria sendo uma pilha de contas. Grupos entram, mas em cima das camadas.
- **Partículas com estado (posição e velocidade guardadas entre frames):** mais livres, mas o grafo passaria a ter memória, e a semântica e um motor em Rust ficariam mais difíceis. A forma fechada sobre o tempo cobre chuva, neve, bolhas e estrelas, e quem quiser física escreve código.
- **Guardar o PNG no pacote e converter no Worker:** permitiria reconverter, mas leva decodificação de imagem de terceiros para o runtime e aumenta o pacote. O JSON é simples de validar na fronteira.
- **Quadros pré-renderizados (uma sequência de grades como vídeo):** é como o ascii-lab entrega cenas pesadas. Fica em Futuro: sprites e camadas atendem as cenas do marco, e uma sequência de quadros pede um formato e um limite de tamanho próprios.
- **Brilho no Worker, escrevendo cores:** não dá brilho de verdade, que precisa espalhar luz entre pixels. No shader, custa uma passada de desfoque em meia resolução.

## Consequências

- **Compatibilidade.** O leitor de pacote passa a aceitar `sprites/` e valida cada arquivo na entrada, e a mensagem de init do Worker leva os sprites. Um pacote 1.1 continua igual.
- **Novos nós.** O catálogo cresce com camadas, movimento e grupos. Os nós por célula da 1.1 continuam valendo dentro de `fill`.
- **Exemplos.** O Aquário é refeito como cena, com poucos nós e sprites. O modelo de nós do "+" vira uma cena.
- **Editor.** O editor ganha o tipo de porta `layer`, o seletor de sprite e a navegação de grupos. O playground ganha um painel de sprites com importação de PNG.
- **Renderer.** O renderer ganha uma passada de pós-processamento. O custo é medido em 1080p e 4K, e no desktop o brilho tem chave nas configurações (M7).
- **Detalhe.** Cenas no nível das referências continuam sendo escritas em código, agora com sprites e brilho. O marco entrega uma cena-demo original que prova isso.
