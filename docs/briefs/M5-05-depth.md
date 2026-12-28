# M5-05 · Rain e Starfield com profundidade

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m5/depth` |
| Base | `main` |
| Depende de | M5-01 |
| Pode rodar junto com | M5-04, M5-06 |
| Modelo sugerido | Opus (arte) |
| Skills | padrão |
| Status | merged (#61) |

## Objetivo

Dois wallpapers novos em modo grade com sensação de profundidade. Fecha os itens "Rain (modo grade)" e "Starfield com profundidade (modo grade)" da seção Wallpapers do M5 no ROADMAP.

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

- `packages/wallpapers/src/deep-rain/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- `packages/wallpapers/src/starfield/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- Testes novos em `packages/wallpapers/src/` e `packages/wallpapers/src/previews.json` (gerado pelo script de miniaturas)
- `apps/web/src/store/bundled-wallpapers.ts` e o teste dele, só para registrar os novos exemplos em `EXAMPLES`

**Não pode editar:** `packages/engine`, `packages/ui`, o resto de `apps/`, `docs/` e os wallpapers que já existem. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **`deep-rain`** ("Rain" com nome que o diferencie do exemplo simples, por exemplo "Night Rain"): chuva em várias camadas de profundidade, longe fina, escura e lenta, perto grossa, clara e rápida. Respingos ao bater no chão, poças com reflexo ou névoa, se ficar bonito. O exemplo `rain` de 25 linhas continua como está.
- **`starfield`** ("Starfield"): voo por um campo de estrelas em perspectiva. Estrelas longe são pontos fracos, perto ganham glifo maior e rastro; cor levemente variada; `render.glow` para o brilho. Parâmetros como velocidade, densidade e direção.
- Estado entre quadros em modo grade (posições das gotas e estrelas em arrays tipados criados em `setup`/`resize`).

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

- Os wallpapers do M5-04 e do M5-06.

## Commits esperados

1. `feat(wallpapers): add the layered night rain`
2. `feat(wallpapers): add the starfield`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Cada wallpaper tem teste no padrão do `lighthouse.test.ts`: manifest válido, células válidas de 20×10 a 400×135, troca de tamanho no meio sem erro, determinismo.
- `pnpm bench deep-rain starfield`: tabela no relatório, com a carga da máquina anotada (outras threads rodam em paralelo).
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
