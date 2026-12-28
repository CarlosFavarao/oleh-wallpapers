# M5-04 · Plasma e Ondas em braille

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m5/braille` |
| Base | `main` |
| Depende de | M5-01 |
| Pode rodar junto com | M5-05, M5-06 |
| Modelo sugerido | Opus (arte) |
| Skills | padrão |
| Status | merged (#59) |

## Objetivo

Dois wallpapers novos em modo célula que usam braille para desenhar em resolução de 2×4 pontos por célula. Fecha os itens "Plasma (modo célula)" e "Ondas / campo de fluxo com braille (modo célula)" da seção Wallpapers do M5 no ROADMAP.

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

- `packages/wallpapers/src/braille-plasma/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- `packages/wallpapers/src/flow-field/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- Testes novos em `packages/wallpapers/src/` e `packages/wallpapers/src/previews.json` (gerado pelo script de miniaturas)
- `apps/web/src/store/bundled-wallpapers.ts` e o teste dele, só para registrar os novos exemplos em `EXAMPLES`

**Não pode editar:** `packages/engine`, `packages/ui`, o resto de `apps/`, `docs/` e os wallpapers que já existem. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

- **`braille-plasma`** ("Plasma Braille" ou nome melhor): um plasma caprichado. O campo é amostrado em 2×4 pontos por célula e vira o glifo braille certo (U+2800 + bits). A cor vem do campo, com degradê suave e paleta escolhida com gosto. Movimento lento e hipnótico. O exemplo `plasma` de 14 linhas continua como está.
- **`flow-field`** ("Flow Field" ou nome melhor): linhas finas de um campo de fluxo de ruído, desenhadas em braille, com rastro que some devagar. Em modo célula não há estado entre quadros: o desenho sai de uma função do tempo e da posição (por exemplo, linhas de corrente analíticas ou fases). Se o efeito pedir estado de verdade, use modo grade e diga por quê no relatório.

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

- Mexer no engine para facilitar braille.
- Os wallpapers do M5-05 e do M5-06.

## Commits esperados

1. `feat(wallpapers): add the braille plasma`
2. `feat(wallpapers): add the braille flow field`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Cada wallpaper tem teste no padrão do `lighthouse.test.ts`: manifest válido, células válidas de 20×10 a 400×135, troca de tamanho no meio sem erro, determinismo.
- `pnpm bench braille-plasma flow-field`: tabela no relatório, com a carga da máquina anotada (outras threads rodam em paralelo).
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
