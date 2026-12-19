# 0008. Testar Worker e WebGL2 em um navegador real

- **Status:** aceita
- **Data:** 2026-12-19

## Contexto

`docs/ARCHITECTURE.md` previa `@vitest/web-worker` para o runtime. Esse pacote simula o Worker na mesma thread: um teste com `while (true) {}` travaria o próprio teste. O renderer também ficaria sem teste automático, porque o Node não tem WebGL2.

## Decisão

O engine tem dois projetos no Vitest:

- `engine`, em Node, para lógica pura. Arquivos `*.test.ts`.
- `engine-browser`, no browser mode do Vitest com Playwright, para Worker real, watchdog e pixels do renderer. Arquivos `*.browser.test.ts`.

O navegador é o que já está instalado: Edge no Windows (`channel: "msedge"`) e Chrome no runner do GitHub (`channel: "chrome"`). Nada é baixado.

## Alternativas consideradas

- **`@vitest/web-worker`:** não prova isolamento nem watchdog.
- **`worker_threads` do Node:** prova o encerramento, mas não tem CSP, blob nem WebGL2.
- **Chromium do Playwright:** versão fixa, em troca de um download por máquina e no CI. Vale rever se uma atualização do navegador quebrar os testes.

## Consequências

- `pnpm test` precisa de Edge ou Chrome na máquina.
- O que dá para testar em Node fica em Node. O navegador é só para o que depende dele.
- O visual ainda precisa de olho humano: o teste de pixels prova posição e cor, não beleza.
