# M3-05 · Playground com wallpapers de nós

| Campo | Valor |
| --- | --- |
| Thread | web (com os ajustes em `packages/ui` listados no escopo) |
| Branch | `m3/playground-nodes` |
| Base | `main` |
| Depende de | M3-03, M3-04 |
| Pode rodar junto com | nenhum |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | em andamento |

## Objetivo

No site, a pessoa cria um wallpaper de nós pelo "+", liga nós, vê o preview mudar ao vivo, exporta e importa o `.oleh` com `graph.json`, e pode converter para código. O Aquário aparece entre os exemplos. Fecha os itens de `apps/web` do M3 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md` inteiro, em especial **Editor de nós** e Layout de referência
- `docs/wallpaper-api.md`, seção graph.json (API 1.1)
- `docs/decisions/0010-node-graph.md`
- `docs/ARCHITECTURE.md`, seções graph/, packages/ui e apps/web
- `docs/plans/M3.md` (decisões do plano) e a seção "Dívidas anotadas no M2-10" de `docs/plans/M2.md`
- `apps/web/src/` inteiro, `packages/ui/src/node-editor/`, `packages/ui/src/library/use-library.ts`, `packages/ui/src/code-editor/code-editor.tsx`, `packages/wallpapers/src/{aquarium,templates/nodes}/`

## Escopo

**Pode editar:**

- `apps/web/src/`
- `packages/ui/src/index.ts` (exportar o `NodeEditor`)
- `packages/ui/src/library/use-library.ts` e seus testes (regerar o `main.js` na importação)
- `packages/ui/src/code-editor/` só para uma prop `readOnly` no `CodeEditor`
- `packages/ui/src/library-store/` só se o contrato precisar acompanhar `graph` no pacote

**Não pode editar:** `docs/`, `packages/engine`, `packages/wallpapers`, `packages/ui/src/node-editor/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **Estado.** O `Draft` passa a carregar o grafo (`graph: Graph | null`) e os erros dele. Ação nova para editar o grafo, com o mesmo tratamento de fork que editar código tem hoje (editar um exemplo cria a cópia do usuário). A cada grafo novo, e a cada manifest novo de um wallpaper de nós, `compileGraph`: com sucesso, o código do draft vira o compilado e o preview atualiza; com erro, o código continua o último bom e os erros vão para o `NodeEditor`. Compilar é barato: sem debounce além do que o preview já tem.
- **Persistência.** O registro do IndexedDB guarda o `graph`. Na leitura, `parseGraph` na fronteira, como o manifest; grafo inválido é registro corrompido. O autosave e o exportar levam o grafo.
- **Importar.** Em `use-library.ts`, depois do `readPackage`: se o pacote tem grafo e ele compila com o manifest, o `code` vira o compilado (ADR 0010). Se não compila, o pacote entra como veio e o editor mostra os erros.
- **NodeEditor.** Monte com `key` igual ao id do wallpaper aberto, para trocar de wallpaper não carregar seleção nem viewport do anterior. O componente é controlado: o grafo do draft é a verdade.
- **Painel.** Para wallpaper de nós, abas Nodes, Code e Manifest, com Nodes ativa ao abrir. Com Nodes ativa, o painel alarga como em `design.md` e a moldura encolhe, ao vivo. Abaixo de 1100 px, a gaveta ocupa a largura toda. Wallpaper de código continua com Code e Manifest, sem mudança.
- **Code de um wallpaper de nós:** `CodeEditor` com `readOnly`, mostrando o código gerado, e o botão "Convert to code". Converter tira o grafo, mantém o código, troca as abas para as de código e mostra a barra com Undo que o app já usa; Undo devolve o grafo.
- **"+":** a opção "Nodes" entra primeiro no menu, com o modelo de `packages/wallpapers/src/templates/nodes`.
- **Exemplo:** o Aquário entra em `EXAMPLE_PACKAGES` depois de Plasma e Rain. O Plasma continua sendo o primeiro, para o chunk do editor de nós não carregar na abertura.
- **Atalhos:** com o foco dentro do `NodeEditor`, a tecla `f` não abre a tela cheia (o editor usa letras: `Shift+A`, setas, `Delete`).
- O preview de um wallpaper de nós roda o `main.js` compilado pelo mesmo caminho de hoje. Nada muda no runtime.

## Fora do escopo

- Desfazer e refazer dentro do editor de nós.
- Criar parâmetro a partir de uma entrada de nó (fica para depois; parâmetros novos continuam pela aba Manifest).
- `preview.webp` do Aquário.
- Converter código em nós.

## Commits esperados

1. `feat(web): keep node graphs in drafts and the library store`
2. `feat(ui): recompile graphs when importing packages`
3. `feat(web): edit node wallpapers in the side panel`
4. `feat(web): convert node wallpapers to code`
5. `feat(web): offer the nodes template and the aquarium example`

## Verificação

- `pnpm check:js`, `pnpm test` e `pnpm --filter @oleh-wallpapers/web build:pages` passam
- Testes do reducer: editar grafo compila e troca o código; grafo com erro mantém o último código bom; editar manifest recompila; editar grafo de exemplo cria fork; converter e desfazer
- Teste do store: grafo vai e volta do IndexedDB; grafo inválido no registro vira `corrupt`
- No navegador (Playwright com Edge, `vite preview` com a base do Pages), descreva no relatório: "+" → Nodes abre o modelo animando; ligar um nó pelo "Connect from…" muda o preview; exportar, remover, importar e recarregar volta com o grafo; o Aquário anima; "Convert to code" e Undo funcionam; o console fica limpo
- O chunk do React Flow não aparece na rede ao abrir a página inicial (Plasma)
- Lighthouse de performance ≥ 90 na página inicial do build local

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
