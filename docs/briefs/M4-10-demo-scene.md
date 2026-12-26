# M4-10 · Cena-demo: farol na tempestade

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m4/demo-scene` |
| Base | `main` |
| Depende de | M4-01, M4-02 |
| Pode rodar junto com | M4-03, M4-05 |
| Modelo sugerido | Opus (direção de arte) |
| Skills | padrão |
| Status | merged (#44) |

## Objetivo

Um wallpaper original em código, com fonte de 8 px e brilho, que chega perto do detalhe e da luz das referências (ascii-lab, leo.code.art) e roda ao vivo a 30 fps em 1080p. É a prova de que o projeto aguenta cenas detalhadas. Fecha o item "Cena-demo original" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`, seção de wallpapers
- `docs/wallpaper-api.md` inteiro, em especial modo grade, `render.glow`, Caracteres e Sprites
- `docs/decisions/0011-scenes.md`
- `packages/wallpapers/` (estrutura, testes e o `README.md` de um exemplo)
- Referências, só para calibrar o nível de detalhe e a luz, sem copiar nenhuma cena:
  - https://github.com/sapozhkov/ascii-lab-public (README e imagens);
  - https://leo-code-art.vercel.app/ (galeria).

## Escopo

**Pode editar:**

- `packages/wallpapers/src/lighthouse/` (novo: `manifest.json`, `main.js`, `README.md`)
- O registro dos exemplos em `packages/wallpapers`, se houver uma lista, para o playground oferecer o wallpaper
- Testes em `packages/wallpapers`

**Não pode editar:** `docs/`, `packages/engine`, `packages/ui`, `apps/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta.

## O que construir

**Cena:** um farol num rochedo, à noite, numa tempestade no mar. É uma cena original. Não use barcos com lanternas nem lago com castelo, que lembram o Castle Lake.

- **Céu:** nuvens em camadas que andam devagar, com ruído de várias oitavas e degradê de cor (azul-ardósia a quase preto). Uma lua aparece e some entre as nuvens.
- **Mar:** várias faixas de ondas com perspectiva, mais miúdas e escuras longe e maiores perto. Espuma clara nas cristas. Reflexo do feixe e da lua na água.
- **Farol:** desenhado com meio-bloco (`▀` `▄` `█`) e box drawing para ter forma nítida, com janelas acesas. O facho de luz gira devagar e varre a névoa e a chuva em cone. Ele é a principal fonte de brilho da cena.
- **Rochedo:** ondas quebrando contra ele, com borrifo de partículas.
- **Chuva inclinada:** em duas profundidades, com velocidade e cor diferentes.
- **Relâmpago:** raro, a cada 8 a 20 s, com `ctx.random`. Clareia as nuvens por alguns frames.
- **Parâmetros (até 6):**
  - velocidade do vento;
  - intensidade da chuva;
  - frequência de relâmpagos;
  - cor da luz do farol;
  - velocidade do facho;
  - liga e desliga da lua.
- **Manifest:**
  - `render.fontSize: 8`;
  - `render.glow` entre 0,4 e 0,8, ajustado olhando;
  - `fps: 30`;
  - `background` quase preto.
- **Técnica:**
  - Modo grade, escrevendo direto em `grid.chars`, `grid.fg` e `grid.bg` quando valer a pena.
  - Pré-calcule em `setup` e `resize` o que não muda (formas, tabelas).
  - Sem alocação por célula por frame.
  - Use `fg` e `bg` para a cor cheia e meio-blocos para dobrar a resolução vertical onde a forma importa.
  - Sprites, se usar, ficam no próprio `main.js` como dados. O painel de sprites e o `Preview` com sprites vêm no M4-07.
- **Autoria:** `README.md` com descrição, controles e créditos (original, MIT).

## Fora do escopo

- Port de cena das referências (é da Vitrine, M5).
- Som.
- Interação com o mouse.

## Commits esperados

1. `feat(wallpapers): add the lighthouse storm scene`
2. Ajustes de arte ou desempenho em commits próprios, se forem mudanças lógicas separadas.

## Verificação

- `pnpm check:js` e `pnpm test` passam. Os testes do pacote `wallpapers` cobrem o novo exemplo: manifest válido, roda no Worker real sem aviso, e `frame` não lança em grades de 20×10 a 400×135.
- **Medição:** `packages/engine/scripts/measure-frames.mjs` (ou equivalente) em 240×67 e 400×135. Informe mediana e p95. Alvo: p95 abaixo de 20 ms em 400×135, para caber em 30 fps com folga.
- **Capturas PNG do renderer real no navegador:**
  - quatro momentos: facho em lados diferentes, durante um relâmpago, sem lua;
  - em 1920×1080 com fonte 8 e brilho;
  - salvas na pasta de scratch do agente e citadas no relatório;
  - olhe as capturas e itere na arte até a cena ficar boa, não só correta.
- Compare lado a lado com duas imagens das referências e diga com honestidade onde a cena ainda fica atrás.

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
