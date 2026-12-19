# M1-03 · Pacote .oleh

| Campo | Valor |
| --- | --- |
| Thread | engine-core |
| Branch | `m1/package` |
| Base | `main` |
| Depende de | M1-02 |
| Pode rodar junto com | M1-04, M1-06 |
| Modelo sugerido | Sonnet |
| Skills | padrão |
| Status | em andamento |

## Objetivo

O engine lê e escreve pacotes `.oleh`, recusando os que fogem da spec. Fecha a seção `package/` do M1 no ROADMAP.

## Leia antes

- `CLAUDE.md`
- `docs/CONVENTIONS.md`
- `docs/wallpaper-api.md`, seções Visão geral, Erros e limites e Pacote .oleh
- `docs/ARCHITECTURE.md`, seção package/
- `docs/plans/M1.md`, seção Pontos que a spec não cobre

## Escopo

**Pode editar:** `packages/engine/src/package/` (novo)

**Não pode editar:** `docs/` e qualquer coisa fora da lista acima. Se precisar, pare e reporte `BLOCKED` com a mudança proposta. Não edite `src/index.ts` nem `package.json`: o `fflate` já está instalado.

## O que construir

```ts
export type WallpaperPackage = {
  manifest: Manifest;
  code: string;
  preview?: Uint8Array;
  readme?: string;
};
export type PackageError = { file: string | null; message: string };

export function readPackage(bytes: Uint8Array): Result<WallpaperPackage, PackageError[]>;
export function writePackage(pkg: WallpaperPackage): Uint8Array;
```

- O pacote vem de fora e é hostil. Nenhuma entrada faz `readPackage` lançar exceção, nem um array de bytes aleatórios.
- Só são aceitos `manifest.json`, `main.js`, `preview.webp` e `README.md`, na raiz, com o nome exato. Qualquer outro nome é erro: `..`, caminho absoluto, pasta e nome repetido. Quando os arquivos estão dentro de uma pasta, a mensagem diz que eles precisam ficar na raiz do zip.
- Limites: zip até 5 MB, `main.js` até 1 MB, `preview.webp` até 512 KB e soma descompactada até 5 MB.
- Cheque nomes e tamanhos antes de descompactar. O `filter` do `unzipSync` recebe `name` e `originalSize` de cada entrada, e o `fflate` limita a saída ao tamanho declarado. O orquestrador testou isso com um zip que mente o tamanho.
- Texto é UTF-8 estrito: byte inválido é erro no arquivo.
- JSON inválido e manifest inválido viram `PackageError` com `file: "manifest.json"`. A mensagem de campo inclui o caminho, como `render.fps: ...`.
- `writePackage` gera o formato que `readPackage` aceita.

## Fora do escopo

- Checar se `main.js` é um módulo válido, porque isso exige executar
- Checar o conteúdo da imagem

## Commits esperados

1. `feat(engine): read wallpaper packages`
2. `feat(engine): write wallpaper packages`

## Verificação

- `pnpm check` e `pnpm test` terminam com código 0
- Testes em Node para: round-trip com e sem os arquivos opcionais, `..`, caminho absoluto, pasta intermediária, arquivo extra, nome repetido, falta de cada arquivo obrigatório, cada limite de tamanho, JSON inválido, manifest inválido, UTF-8 inválido e bytes que não são zip
- Fora da suíte: crie um zip com `Compress-Archive` do PowerShell contendo o plasma da spec, leia com `readPackage` e mostre o resultado no relatório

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
