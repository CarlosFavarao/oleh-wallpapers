# M5-08 · Lâmpada de lava

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m5/lava-lamp` |
| Base | `main` |
| Depende de | M5-01, M5-07 |
| Pode rodar junto com | M5-09, M5-10, M5-11 |
| Modelo sugerido | Opus (arte) |
| Skills | padrão |
| Status | em andamento |

## Objetivo

Uma cena original, em modo grade, no nível das referências de que o operador gosta: uma lâmpada de lava numa mesa, de noite, perto de uma janela. Fecha o item "Cena original no nível das referências" da seção Wallpapers do M5 no ROADMAP. É a peça que prova que a API de hoje aguenta arte desse nível.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md` inteiro: modo grade, Caracteres, `render.fontSize`, `render.glow`
- `docs/plans/M5.md`, linhas "Sem port", "Rodadas de arte" e "Orçamento"
- `docs/plans/M5-07-spike.md` inteiro. A proposta da cena está em Decisões do orquestrador; as técnicas e os custos estão em Traços
- `packages/wallpapers/src/lighthouse/` e `packages/wallpapers/src/lighthouse.test.ts`: o padrão de wallpaper de vitrine e de teste
- Os protótipos do spike estão na branch local `m5/capability-spike` (`git show m5/capability-spike:packages/wallpapers/src/spike/<nome>/main.js`). Reaproveite técnicas, como metaballs com contorno, composição em `Float32Array` e poça de luz. Não copie cenas.

## Escopo

**Pode editar:**

- `packages/wallpapers/src/lava-lamp/` (novo: `manifest.json`, `main.js`, `README.md`, `preview.webp`)
- `packages/wallpapers/src/lava-lamp.test.ts` (novo) e `packages/wallpapers/src/previews.json`, que o script de miniaturas gera
- `apps/web/src/store/bundled-wallpapers.ts`, só para registrar o exemplo em `EXAMPLES`; as listas fixas de `apps/web/src/store/seed.test.ts` e `packages/wallpapers/src/previews.test.ts`

**Não pode editar:** `packages/engine`, `packages/ui`, o resto de `apps/`, `docs/` e os wallpapers que já existem. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

A proposta do spike, como ponto de partida. A arte decide o resto.

- **A lâmpada:** um vidro em cone, com base e tampa de metal. Dentro, bolhas de cera que se fundem e se separam (metaballs). Use o glifo que segue o contorno nas bordas, e um domo com luz especular em cada bolha.
- **Movimento:**
  - uma simulação simples de empuxo: a cera esquenta embaixo, sobe, esfria em cima e desce;
  - devagar e orgânico, sem loop visível em menos de um minuto;
  - estado entre quadros no `state`, com o tempo acumulado (`ctx.delta`), para que trocar a velocidade não faça o quadro saltar.
- **Luz:**
  - o vidro translúcido, composto à mão;
  - a lâmpada acende poças de luz na mesa e na parede, na cor da cera;
  - pela janela, um céu em degradê.
  - Não ponha reflexo espelhado embaixo da lâmpada, para não lembrar nenhuma cena das referências.
- **Parâmetros (4 a 6):** por exemplo cor da cera, cor do líquido, velocidade, quantidade de cera, e janela ligada ou desligada. Cada um precisa mudar a imagem de forma visível.
- **Render:** fonte 8 e brilho perto de 0,5 são o ponto de partida do spike; ajuste se a arte pedir. Use só glifos que existem na Cascadia Mono. Confira na tabela de caracteres de `C:\Windows\Fonts\CascadiaMono.ttf`.
- **Orçamento:** p95 abaixo de 8 ms em 1080p (a estimativa do spike é de 4 a 5 ms). Sem alocação por célula.
- Registre o exemplo em `EXAMPLES`, depois dos que já existem, com `previewUrl`, e gere o `preview.webp`.

## Fora do escopo

- Mudanças na API, no engine ou no renderer. O halo largo vem de uma poça calculada no `bg`; o bloom no renderer é o M5-11, que roda em paralelo.
- Biblioteca de autor e ajudantes compartilhados. Copie para dentro do `main.js` o que precisar (lacuna 1 do spike).

## Commits esperados

1. `feat(wallpapers): add the lava lamp scene`

## Verificação

- `pnpm check:js` e `pnpm test` passam. Teste no padrão do `lighthouse.test.ts`: manifest válido, células válidas de 20×10 a 400×135, troca de tamanho no meio sem erro, determinismo. Inclua testes que seguram o comportamento central: a cera sobe e desce, trocar a velocidade não salta o quadro, e um `resize` para o mesmo tamanho não muda o quadro seguinte. Prove cada teste aplicando a mutação correspondente e vendo falhar, e liste no relatório.
- `pnpm bench lava-lamp`: tabela no relatório, com a carga da máquina anotada, porque outras threads rodam em paralelo.
- **Capturas do renderer real** em 1920×1080, em pelo menos três momentos (3, 20 e 45 s), mais uma por variação de parâmetro e a miniatura de 44 px ampliada 4×. Ficam numa pasta temporária fora do repositório, com os caminhos absolutos no relatório. Olhe e itere na arte até ficar bonito, não só correto. O orquestrador avalia as capturas; duas rodadas sem chegar lá vão para o operador.
- O playground (`pnpm dev:web`, na porta indicada no despacho) abre o wallpaper sem aviso no console.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: <nome da branch>
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados, tabela do bench, mutações, caminhos das capturas>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <passos numerados para o operador conferir no Windows, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
