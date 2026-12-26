# M4-09 · Aquário como cena e modelo de cena

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m4/aquarium-scene` |
| Base | `main`, depois do merge do M4-06 |
| Depende de | M4-05, M4-06, M4-07 |
| Pode rodar junto com | M4-08 |
| Modelo sugerido | Opus (direção de arte) |
| Skills | padrão |
| Status | merged (#50) |

## Objetivo

O Aquário vira um grafo de cena com sprites coloridos e grupos. No nível de cima ficam no máximo 25 nós visíveis, contra os 213 de hoje. Ele deve ficar mais bonito que o atual: peixes em meio-bloco com cor por célula, cardume, algas balançando, bolhas e luz na água, a 30 fps em 1080p com fonte de 8 px. O "+" ganha um modelo de cena pequeno para começar do zero. Fecha os itens "Aquário refeito como cena" e "Modelo de cena" do M4 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`: Sprites, `render.glow` e a seção graph.json inteira, com Cenas, Camadas, Movimento, Partículas e Grupos
- `docs/decisions/0011-scenes.md`
- `packages/wallpapers/src/aquarium/`, `packages/wallpapers/src/templates/`, `packages/wallpapers/scripts/build-graphs.mjs`
- `packages/wallpapers/src/lighthouse/main.js`: a cena-demo, como referência de nível visual
- `apps/web/src/store/bundled-wallpapers.ts`, `apps/web/src/store/templates.ts`, `apps/web/src/playground/new-menu.tsx`

## Escopo

**Pode editar:**

- `packages/wallpapers/src/aquarium/`: `graph.json`, `manifest.json`, `main.js` gerado e `sprites/`
- `packages/wallpapers/src/templates/`: um modelo novo `scene/`
- `packages/wallpapers/scripts/`: o `build:graphs` passa a ler `sprites/` e pode ganhar um script que gera os sprites
- os testes de `packages/wallpapers`
- `apps/web/src/store/bundled-wallpapers.ts`, `templates.ts`, `seed.ts` e os testes deles, para levar sprites e o modelo de cena
- `apps/web/src/playground/new-menu.tsx` e o teste dele, para a opção "Scene"

**Não pode editar:** `docs/`, `packages/engine`, `packages/ui`, o resto de `apps/web` e qualquer coisa fora da lista acima. Se o compilador ou o validador recusarem algo que a spec permite, pare com `BLOCKED` e mostre o grafo mínimo.

## O que construir

- **Sprites do Aquário:**
  - Arte original de peixes (pelo menos 3 espécies, com cores diferentes), alga e pedras, em meio-bloco com cor por célula.
  - Os arquivos ficam em `sprites/<nome>.json`, dentro dos limites da spec.
  - Se a arte nascer de um gerador (código que desenha e chama `encodeSprite`), o gerador fica em `scripts/` e o teste confere que os JSON estão em dia, como o `build:graphs` faz com o `main.js`.
  - Nada copiado de terceiros.
- **Grafo de cena:**
  - `graphVersion: 2` com `scene`.
  - Um grupo `fish` (sprite, nado com `pingpong`/`wander`, virada com `back`) usado várias vezes com espécies, linhas, velocidades e fases diferentes.
  - Um grupo de cardume.
  - Algas com `wave`, bolhas com `particles` de `rise`, fundo com gradiente de profundidade e raios de luz com `fill` por célula.
  - Os parâmetros do manifest controlam velocidade, quantidade de bolhas e cor da água.
  - No nível de cima, até 25 nós. `render.glow` baixo, por exemplo 0,2 a 0,35.
- **`main.js` gerado:** o `build:graphs` compila o grafo com os sprites. O teste confere que o `main.js` versionado está em dia.
- **Exemplo no playground:** `bundledPackage` aceita sprites, e o Aquário semeado leva `graph.json` e `sprites/`. O `seed.ts` atualiza o exemplo existente sem duplicar.
- **Modelo de cena:**
  - `templates/scene/` tem uma cena mínima e legível: fundo `fill`, um `spriteLayer` com `art` (sem depender de sprite importado) movido por `pingpong`, e `particles`. São até 8 nós.
  - O "+" ganha "Scene" ao lado de "Nodes", "Cell mode" e "Grid mode".

## Fora do escopo

- Mudanças no editor de nós (M4-08).
- Mudanças no engine.
- `preview.webp`.

## Commits esperados

1. `feat(wallpapers): draw the aquarium sprites`
2. `feat(wallpapers): rebuild the aquarium as a scene graph`
3. `feat(web): ship bundled sprites with the aquarium example`
4. `feat(wallpapers): add the scene template`, que inclui a opção no "+" ou vem num commit `feat(web)` separado

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- **Testes:**
  - O grafo do Aquário valida sem erro, tem até 25 nós no nível de cima e o `main.js` está em dia.
  - O modelo de cena valida.
  - O exemplo semeado traz os sprites.
  - O Aquário roda no Worker real, pelo teste de exemplos, sem aviso.
- **Medição:** p95 do Aquário em 240×67, 400×135 e 409×116, com `GridCanvas` em Node (o script do M4-10 serve de base). Meta: p95 abaixo de 20 ms em 409×116.
- **Capturas** do renderer real em 1920×1080, fonte 8, comparadas com o Aquário antigo. Itere olhando as capturas.
- **No navegador** (`pnpm dev:web`, porta exclusiva 5571, encerre pelo PID): abra o Aquário, veja-o rodando e o grafo com até 25 nós no editor. Crie uma cena pelo "+".
- Rode `/no-comments` antes do relatório.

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
