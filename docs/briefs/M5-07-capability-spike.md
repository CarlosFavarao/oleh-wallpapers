# M5-07 · Spike de capacidade: arte no nível das referências

| Campo | Valor |
| --- | --- |
| Thread | wallpapers |
| Branch | `m5/capability-spike` (não entra no `main`) |
| Base | `main` |
| Depende de | nada |
| Pode rodar junto com | M5-01, M5-02, M5-03 |
| Modelo sugerido | Opus (arte) |
| Skills | padrão |
| Status | concluído (relatório em `docs/plans/M5-07-spike.md`) |

## Objetivo

Um relatório que responde: dá para fazer, com a API de hoje, arte no nível das referências que o operador gosta? Se não dá, o que falta? A resposta guia o M5-08, uma cena original nesse nível.

**Não é port.** O operador decidiu (2026-12-27): "aquilo era só um exemplo de uma arte que gostei e quero que seja possível fazer semelhante". Nenhuma cena de terceiros vira wallpaper.

## Leia antes

- `CLAUDE.md`
- `docs/wallpaper-api.md` inteiro
- `docs/decisions/0011-scenes.md`
- `packages/wallpapers/src/lighthouse/` e `packages/wallpapers/src/aquarium/`: o melhor que temos hoje
- Referências, só as artes publicadas:
  - https://github.com/sapozhkov/ascii-lab-public (README e imagens de prévia);
  - https://leo-code-art.vercel.app/ (galeria).

**Não leia nem copie o código das cenas das referências.** Olhe só as imagens e o que o README descreve. Imagens baixadas ficam na pasta temporária, nunca no repositório.

## Escopo

**Pode editar:**

- `packages/wallpapers/src/spike/`: protótipos originais e descartáveis
- Scripts de captura e medida dentro da worktree

**Não pode editar:** `packages/engine/`, `packages/ui/`, `apps/`, `docs/` e os wallpapers que já existem.

Nada desta branch entra no `main`. O orquestrador guarda o relatório em `docs/`.

## O que construir

1. **Traços visuais.** Olhe as artes das referências e liste o que faz o nível delas. Exemplos de traço a conferir:
   - sombreado denso com rampa de glifos;
   - cor por célula com degradê suave;
   - formas com volume e luz (normal, difusa, especular);
   - transparência e camadas;
   - brilho;
   - movimento orgânico e simulação;
   - densidade da grade.
2. **Um protótipo por traço.** Para cada traço, faça um protótipo original e pequeno com a API de hoje, modo grade ou célula, com `render.fontSize` e `render.glow` quando ajudar.
   - Capture o protótipo no renderer real, pelo playground ou por um script.
   - Meça o p95 em 1080p com `packages/engine/scripts/measure-frames.mjs` ou com um script de modo grade seu. O benchmark oficial é o M5-02, em paralelo.
3. **Lacunas.** Classifique cada traço em uma de três classes:
   - **dá hoje:** com que técnica;
   - **dá, mas é caro ou trabalhoso:** com o número medido, ou dizendo qual ajuda resolveria, por exemplo utilitários de ruído, rampa de glifos, cor HSL ou 3D simples;
   - **não dá:** o que falta na API ou no engine.
   Para cada lacuna, diga se resolver muda a API de autoria (precisa de ADR e do operador) ou não muda (engine, renderer, utilitário em biblioteca).
4. **Proposta do M5-08.** Uma cena original que use os traços. Descreva:
   - a ideia;
   - o modo;
   - a fonte;
   - os parâmetros;
   - o orçamento estimado;
   - o que dela depende de lacuna.
   Não proponha nada que imite uma cena das referências.

## Fora do escopo

- Wallpaper final, que é o M5-08.
- Mudanças no engine ou na API: só proponha.

## Commits esperados

Commits livres na branch, para o orquestrador poder abrir os protótipos. Assunto no padrão do projeto, por exemplo `chore(wallpapers): prototype the shading ramp`.

## Verificação

- Cada protótipo roda no playground sem erro no console.
- Cada protótipo tem uma captura e um p95 medido em 1080p.

## Relatório final

A thread termina com uma mensagem neste formato:

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m5/capability-spike
COMMITS: <SHA curto e assunto, um por linha>
TRAÇOS: <tabela: traço, classe (dá hoje / caro / não dá), técnica, p95 em 1080p, caminho da captura>
LACUNAS: <cada lacuna, se muda a API de autoria e a solução proposta>
PROPOSTA M5-08: <a cena proposta>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
