# 0007. Iniciar o Worker do runtime por um blob com import dinâmico e escopo limpo

- **Status:** aceita
- **Data:** 2026-12-19

## Contexto

A [ADR 0003](0003-user-code-in-worker.md) depende de o Worker herdar a CSP da janela, e só um Worker criado de blob herda. Um protótipo no Edge 159 com Vite 8.4, usando a CSP de `docs/ARCHITECTURE.md`, mostrou:

- `?worker&inline` do Vite gera blob no build, mas uma URL comum em dev. Com `worker-src blob:`, o navegador bloqueia o Worker em dev.
- Um blob com `import "<url>"` estático é bloqueado por `worker-src`. Com `import("<url>")` dinâmico, passa, porque segue `script-src`.
- A CSP barra `fetch`, `import()` de outra origem e o `fetch` de um Worker criado pelo wallpaper. Ela não barra `indexedDB` nem `BroadcastChannel`, que são da mesma origem do app.

## Decisão

- O Host cria o Worker de um blob cujo conteúdo é só `import("<url do worker>")`. A URL vem de `./worker?worker&url`. O caminho é o mesmo em dev e em build.
- O Worker manda `ready` quando termina de carregar. O Host só envia mensagens depois disso.
- Antes de importar o código do wallpaper, o Worker guarda o que precisa e remove do escopo global, inclusive dos protótipos, as APIs de rede, armazenamento, mensagens e criação de Workers.
- O Host trata o Worker como hostil: toda mensagem passa por schema, e mensagem inválida encerra o Worker.
- Todo código do usuário roda dentro de um pedido com prazo. Frame: 2 s, como diz a spec. Carga (import e primeiro `setup`): 10 s, que a spec não define.

## Alternativas consideradas

- **`?worker&inline`:** não funciona em dev com a CSP do desktop, e em dev sem CSP esconde a diferença.
- **`worker-src 'self' blob:`:** um Worker criado por URL não herda a CSP da janela e ficaria com rede.
- **Só a CSP, sem limpar o escopo:** um wallpaper importado leria e apagaria a biblioteca do playground no IndexedDB.
- **Prazo de 2 s também na carga:** encerraria wallpapers com um `setup` pesado, e a spec só limita o frame.

## Consequências

- A janela precisa de `'self'` e `blob:` em `script-src`, como já está em `docs/ARCHITECTURE.md`.
- Limpar o escopo é uma segunda barreira. A primeira continua sendo a CSP: sem ela, `import("https://...")` alcança a rede. O site publicado no M2 precisa de CSP própria.
- O zod testa `new Function` na primeira validação e gera um aviso de CSP. O engine usa `jitless`.
- Erro de sintaxe no `main.js` chega sem número de linha, porque o navegador não informa. No editor, os marcadores do Monaco cobrem esse caso.
