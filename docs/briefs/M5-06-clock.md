# M5-06 · Relógio grande em ASCII

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m5/clock` |
| Base | `main` |
| Depende de | M5-01 |
| Pode rodar junto com | M5-04, M5-05 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Um wallpaper de relógio, em modo grade, com a hora em dígitos grandes desenhados em ASCII. Fecha o item "Relógio grande em ASCII (modo grade, usa `Date`)" da seção Wallpapers do M5 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md` inteiro: modo célula, modo grade, Caracteres, `render.fontSize`, `render.glow`
- `docs/plans/M5.md`, linhas "Wallpapers da vitrine", "Rodadas de arte" e "Orçamento"
- `docs/plans/M5-07-spike.md`: técnicas medidas (rampa de glifos, cor no `bg`, meio bloco, braille, glifo de contorno, poça de luz)
- `packages/wallpapers/src/lighthouse/` e `packages/wallpapers/src/lighthouse.test.ts`: o padrão de wallpaper de vitrine e de teste
- Os protótipos do spike estão na branch local `m5/capability-spike` (`git show m5/capability-spike:packages/wallpapers/src/spike/<nome>/main.js`). Pode reaproveitar técnicas, não copiar cenas.

## Escopo

**Pode editar:**

- `packages/wallpapers/src/clock/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- Testes novos em `packages/wallpapers/src/` e `packages/wallpapers/src/previews.json` (gerado pelo script de miniaturas)
- `apps/web/src/store/bundled-wallpapers.ts` e o teste dele, só para registrar os novos exemplos em `EXAMPLES`

**Não pode editar:** `packages/engine`, `packages/ui`, o resto de `apps/`, `docs/` e os wallpapers que já existem. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- Hora local de `Date` (HH:MM, segundos opcionais por parâmetro, 12h ou 24h por parâmetro). A spec não proíbe `Date`, e ele existe no Worker.
- Dígitos grandes desenhados com uma fonte própria em meio bloco ou box drawing, centralizados, que se adaptam ao tamanho da grade (do 20×10 ao 400×135: em grade pequena, dígitos menores ou só HH:MM).
- Um fundo discreto e animado que não briga com a leitura (por exemplo, um campo de pontos que respira) e transição suave quando um dígito muda.
- Cor do dígito como parâmetro.
- **Teste determinístico:** `Date` varia, então isole a leitura da hora numa função pura que recebe o instante, e teste com instantes fixos (00:00, 12:59, 23:59, troca de minuto). O teste de "em dia" da miniatura olha o conteúdo do pacote, não a imagem, então a hora que aparece na miniatura é a da geração e isso basta.

**Regras de todo wallpaper da vitrine:**

- Original: nada que imite uma cena das referências.
- Até 6 parâmetros com rótulo curto em inglês; padrões que já ficam bonitos.
- Sem alocação por célula por quadro; tabelas e formas fixas em `setup`/`resize`.
- Determinístico com `ctx.random` quando houver acaso, para a miniatura sair sempre igual.
- `README.md` com descrição, controles e créditos (original, MIT).
- Registro em `EXAMPLES` (`apps/web/src/store/bundled-wallpapers.ts`), com `previewUrl`.
- Miniatura: rode `pnpm --filter @oleh-wallpapers/wallpapers thumbnails` depois da última mudança; o teste de "em dia" falha se esquecer. Olhe a miniatura: ela precisa identificar o wallpaper em 44 px (recorte central quadrado).
- Orçamento: p95 abaixo de 8 ms em 1080p no `pnpm bench <id>`.

## Fora do escopo

- Data, fuso escolhido, alarme.

## Commits esperados

1. `feat(wallpapers): add the big ASCII clock`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Cada wallpaper tem teste no padrão do `lighthouse.test.ts`: manifest válido, células válidas de 20×10 a 400×135, troca de tamanho no meio sem erro, determinismo.
- `pnpm bench clock`: tabela no relatório, com a carga da máquina anotada (outras threads rodam em paralelo).
- **Capturas do renderer real** em 1920×1080 (e uma em 44 px, a miniatura), em momentos diferentes, numa pasta temporária fora do repositório, com os caminhos absolutos no relatório. Olhe e itere na arte até ficar bonito, não só correto. O orquestrador avalia as capturas; duas rodadas sem chegar lá vão para o operador.
- O playground (`pnpm dev:web`, na porta indicada no despacho) abre cada wallpaper sem aviso no console.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, tabela do bench, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
