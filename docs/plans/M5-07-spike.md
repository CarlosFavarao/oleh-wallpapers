# M5-07 · Spike de capacidade

Pergunta: dá para fazer, com a API de hoje, arte no nível das referências que o operador gosta (ASCII Lab, galeria do Leo)? Não é port: nenhuma cena de terceiros vira wallpaper (operador, 2026-12-27).

**Resposta:** dá. Todos os traços olhados cabem no modo grade, e oito traços empilhados numa cena só ficam em 5,9 ms de p95 em 1080p. O que falta não é capacidade, é ferramenta.

Os protótipos são originais e ficaram na branch local `m5/capability-spike`, que não entra no `main`. Ninguém leu o código das cenas das referências, só as imagens e o README.

## Como foi medido

- Edge headless, 1920×1080, dpr 1, fonte 8, grade de 409×116.
- `GlyphRenderer` real e `createWallpaperInstance` do engine, na thread da página.
- 600 quadros depois de 120 de aquecimento. O p95 é do tempo de CPU do quadro do wallpaper.
- A máquina estava carregada pelas outras threads do M5. Os números servem para comparar traços, não como benchmark oficial (esse é o `pnpm bench` do M5-02).

## Traços

| Traço | Classe | Técnica | p95 em 1080p |
| --- | --- | --- | --- |
| Sombreado denso com rampa de glifos | caro | Ruído fbm com distorção sobre tabela 256² pré-calculada, rampa de 70 glifos, relevo pelo gradiente | 8,9 ms com 5 camadas e distorção; 3,5 ms com 3 camadas sem distorção |
| Cor por célula com degradê suave | dá, trabalhoso | O `bg` carrega a imagem e o glifo dá textura; mistura em luz linear com tabela, dither Bayer | 7,5 ms |
| Volume e luz | dá, para formas analíticas | Raio contra esfera e plano por célula, Lambert, Blinn-Phong, borda, sombras | 3,4 ms |
| Transparência e camadas | dá, trabalhoso | Composição em `Float32Array` RGB próprios, escrita na grade no fim | 4,9 ms |
| Brilho | dá, em parte | `render.glow` dá halo curto; halo largo só com poça de luz calculada no `bg` | 1,5 ms |
| Movimento orgânico | dá (campo de fluxo) | Tintas carregadas por campo de ruído curl, passo semi-Lagrangiano, estado entre quadros | 5,5 ms |
| Densidade | dá | Fonte 8 dá 409×116 células; meio bloco dá 409×232 pixels com duas cores; braille dá 818×464 pontos | 3,8 ms (uma cor), 6,8 ms (meio bloco) |
| Glifo que segue o contorno | dá | Metaballs; o glifo da borda sai do ângulo do gradiente corrigido pelo `aspect` | 4,9 ms |
| Traços empilhados | dá | Nebulosa, planeta com anel, véu translúcido, 160 partículas com poça de luz | 5,9 ms (23,2 ms em 4K) |

## Lacunas

| # | Lacuna | Sem mudar a API | Mudando a API (ADR e operador) |
| --- | --- | --- | --- |
| 1 | O `main.js` não faz `import`: cada cena copia ruído, cor e composição (40 a 80 linhas) | Biblioteca de autor que o editor ou um build copia para dentro do `main.js` | `ctx.noise` e ajudantes de cor no código |
| 2 | A grade não tem alfa nem modos de mistura | Utilitário de composição na biblioteca de autor | `grid.blend` |
| 3 | O brilho tem raio fixo e pequeno (sigma de 0,6 célula) e só olha o `fg` | Bloom em várias escalas no renderer (a spec não fixa o valor exato do brilho) | `render.glowRadius` |
| 4 | A rampa de glifos não foi medida na fonte real | Tabela de cobertura medida, na biblioteca de autor | `ctx.glyphRamp` |
| 5 | O custo cresce com as células (4K é cerca de 4×) | Técnicas de autor: meia resolução, textura pré-calculada, fundo em cache | nada |
| 6 | Malhas 3D | Rasterizador simples na biblioteca de autor | Asset de malha |
| 7 | Sequências de quadros pré-calculadas | nada | Formato novo (ADR 0011 deixou para o futuro) |
| 8 | Limites do meio: meio bloco dobra o custo; braille tem uma cor por célula e listra formas cheias | nada | nada |

## Decisões do orquestrador

- **M5-08:** cena original "Lâmpada de lava", a proposta do spike. Bolhas que se fundem com contorno orientado e domo com especular, simulação simples de empuxo, vidro translúcido composto à mão, poças de luz na mesa e na parede, céu em degradê pela janela. Sem reflexo espelhado embaixo, para não lembrar nenhuma cena das referências. Modo grade, fonte 8, brilho perto de 0,5, estimativa de 4 a 5 ms.
- **Lacuna 3 sem mudar a API:** entra no M5 como M5-11, bloom em várias escalas no renderer.
- **Lacunas que mudam a API (1, 2, 3, 4, 6, 7):** nenhuma é necessária no M5. Ficam no ROADMAP, em Futuro › Autoria, para a revisão do sistema de criação que o operador pediu para depois do M8.

## Capturas

As capturas ficaram fora do repositório, na pasta temporária do orquestrador. As principais: planeta com anel (volume e luz), metaballs com contorno e a cena empilhada.
