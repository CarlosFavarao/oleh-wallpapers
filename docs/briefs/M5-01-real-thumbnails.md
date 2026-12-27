# M5-01 · Miniaturas de um quadro real

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m5/real-thumbnails` |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M5-02, M5-03, M5-07 |
| Modelo sugerido | Sonnet |
| Skills | `/architect` antes do código, `/frontend-design` dentro de `docs/design.md` |
| Status | em andamento |

## Objetivo

No trilho e na galeria, cada wallpaper aparece como um quadro dele mesmo, e o operador sabe qual é qual só de olhar. Fecha o item "Miniaturas que identificam o wallpaper" da seção Biblioteca do M5 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/design.md`
- `docs/ARCHITECTURE.md`: runtime em Worker, renderer e biblioteca
- `docs/wallpaper-api.md`: Pacote (`preview.webp`, 16:9, até 512 KB)
- `docs/plans/M5.md`: a linha "De onde vem a miniatura" e as seguintes

## Escopo

**Pode editar:**

- `packages/ui/src/library/` e `packages/ui/src/library-store/`
- `packages/ui/src/preview/`, se precisar reaproveitar o caminho do preview
- `apps/web/src/store/` e `apps/web/src/playground/` (galeria, autosave, export)
- `packages/wallpapers/`: só os `preview.webp` gerados e o teste que confere se estão em dia
- Um script novo para gerar as miniaturas dos wallpapers do repositório, e a entrada dele no `package.json` do pacote que o hospeda

**Não pode editar:** `packages/engine/src/`, `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

Hoje, sem `preview.webp`, a miniatura é ruído gerado do id (`text-thumbnail.ts`). O operador reclamou (captura no ROADMAP, diário de 2026-12-27).

**Decisões já tomadas:**

1. **O quadro:** o pacote roda no Worker do runtime, numa grade pequena de proporção 16:9, até o tempo fixo de 4 s, com os parâmetros salvos. O quadro é desenhado com o `GlyphRenderer` numa canvas fora da tela e codificado em WebP. O código de terceiros só roda no Worker, como no preview.
2. **Tamanho:** a imagem é 16:9, com no máximo 512 KB. Mire em algo como 480×270 e poucas dezenas de KB.
3. **Wallpapers do repositório:**
   - Vêm com um `preview.webp` commitado, gerado por um comando (por exemplo `pnpm thumbnails`) que usa o mesmo caminho de render.
   - A página inicial não gera nada para eles: o TBT da página inicial já é dívida (M5-03).
   - Um teste falha quando o código, o grafo ou os parâmetros de um wallpaper do repositório mudaram e o `preview.webp` não foi gerado de novo. A mensagem do teste diz qual comando rodar.
4. **Wallpapers do usuário** (novos, editados, importados sem miniatura):
   - A miniatura é gerada no app, em tempo ocioso, um wallpaper por vez, com um contexto WebGL reaproveitado.
   - Gera de novo quando o código, o grafo ou os parâmetros salvos mudam.
   - Gerar a miniatura não pode mudar `updatedAt`, não pode reordenar o trilho e não pode disparar uma nova geração em laço.
5. **Pacote importado com `preview.webp` do autor:** fica com o do autor até a primeira edição. Depois da edição, vale a gerada.
6. **Export:** o `.oleh` exportado leva a miniatura atual.
7. **Miniatura de texto:** fica só enquanto a imagem não existe, ou quando não há WebGL2. Nesses casos ela continua como hoje.
8. **Quadro da miniatura:** o trilho e a galeria mostram a imagem 16:9 com o tamanho fixo de hoje, sem deslocar o layout (CLS zero). Recorte e enquadramento seguem `docs/design.md`.

**O que você decide:** onde guardar a impressão digital do conteúdo e se a miniatura gerada vive no pacote ou ao lado dele no registro. Use `/architect` e registre a escolha no relatório.

## Fora do escopo

- Desempenho geral da página inicial, que é o M5-03.
- Miniatura animada.
- Novos wallpapers.

## Commits esperados

1. `feat(ui): render a wallpaper frame into a WebP thumbnail` (o gerador e o teste dele)
2. `feat(web): generate thumbnails for user wallpapers when idle` (agenda, impressão digital, export)
3. `feat(wallpapers): ship real thumbnails for the bundled wallpapers` (script, imagens e teste de "em dia")

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- No playground (`pnpm dev:web`), conferido com capturas:
  - os wallpapers do repositório mostram o próprio quadro na galeria e no trilho;
  - um wallpaper novo ganha a miniatura sem precisar abrir;
  - mudar o código ou um parâmetro e salvar troca a miniatura;
  - exportar e importar mantém a miniatura.
- Lighthouse local da página inicial (`vite preview` e o CLI do Lighthouse, 3 rodadas, mediana) antes e depois: TBT e CLS não pioram.
- Quebre de propósito o teste de "em dia" (mude um wallpaper sem gerar de novo) e mostre que ele falha com a mensagem certa.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
