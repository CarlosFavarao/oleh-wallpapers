# M2-07 · `ParamsPanel`

| Campo | Valor |
| --- | --- |
| Thread | ui |
| Branch | `m2/params-panel` |
| Base | `main` |
| Depende de | M2-04 (merged) |
| Pode rodar junto com | M2-05, M2-06, M2-08, M2-09 |
| Modelo sugerido | Sonnet |
| Skills | `/frontend-design`, dentro de `docs/design.md` |
| Status | pendente |

## Objetivo

Um painel de parâmetros gerado do `params` do manifest, com um controle por tipo, que entrega valores no formato que o `WallpaperHost` aceita. Fecha o item "`ParamsPanel` gerado do manifest, um controle por tipo" do ROADMAP (M2).

## Leia antes

- `CLAUDE.md` e `docs/CONVENTIONS.md`
- `docs/design.md`, em especial o painel lateral e a tabela Componentes
- `docs/wallpaper-api.md`, seção Tipos de parâmetro
- `packages/engine/src/manifest/` (`ParamSpec`, `resolveParams`, `paramValueSchema` em `schema.ts`)
- `packages/ui/src/primitives/`

## Escopo

**Pode editar:**

- `packages/ui/src/params-panel/` (novo)
- `packages/ui/specimen/params-panel.html` e `packages/ui/specimen/params-panel.tsx` (novos)

**Não pode editar:**

- `packages/ui/src/index.ts`, `packages/ui/package.json`, os primitivos e o resto da página de amostras;
- `apps/`, `packages/engine/`;
- `docs/`.

Se um primitivo precisar mudar, pare com `BLOCKED` e diga o quê.

## O que construir

```ts
type ParamInput = number | boolean | string;
type ParamInputs = Readonly<Record<string, ParamInput>>;

type ParamsPanelProps = {
  params: Manifest["params"];
  values: ParamInputs;
  onChange: (key: string, value: ParamInput) => void;
  onReset: () => void;
};

function defaultParamInputs(params: Manifest["params"]): ParamInputs;
```

- **O formato dos valores** é o do manifest, que é o que `WallpaperHost.setParams` aceita: `number`, `boolean`, a string da opção ou a cor como `#rrggbb`. O painel nunca converte cor para número: quem converte é o engine. Uma cor `#rgb` do manifest aparece expandida para `#rrggbb`.
- **Um controle por tipo:**
  - `number` vira `Slider`, com `min`, `max` e `step` do manifest. Sem `step`, use 1/100 da faixa, arredondado para um número legível. O valor aparece formatado com as casas decimais que o passo pede;
  - `boolean` vira `Switch`;
  - `color` vira `ColorField`;
  - `select` vira `ChipGroup`.
- **Os parâmetros aparecem na ordem do manifest.** O `label` é o rótulo. A `description` fica como texto de ajuda em `text-muted`, ligada ao controle por `aria-describedby`.
- **`restart: true`** ganha uma marca discreta ao lado do rótulo, dizendo que mudar o valor reinicia o wallpaper. A marca tem texto acessível.
- **Cabeçalho:** "Parameters" em display itálico, e um botão "Reset" que só fica ativo quando algum valor difere do padrão.
- **Sem parâmetros**, o painel mostra uma frase curta dizendo que este wallpaper não tem parâmetros, no lugar da lista vazia.
- **Valores ausentes ou inválidos** em `values` caem no padrão do manifest, sem quebrar. O manifest muda enquanto a pessoa edita, e os valores salvos podem ficar velhos.
- **Textos** em inglês, com só a primeira letra maiúscula (`docs/design.md`, Texto).
- **Densidade de ferramenta:** linhas compactas, rótulo à esquerda e controle à direita, como no esboço. Ajuste a grade do slider para o rótulo não quebrar em nomes de até 40 caracteres (o máximo da spec).

## Testes

Com Testing Library, em jsdom:

1. Um manifest com os quatro tipos gera os quatro controles, encontrados pelo rótulo.
2. Mexer em cada controle chama `onChange` com a chave e o valor no formato certo, inclusive a cor como `#rrggbb`.
3. "Reset" fica desativado com tudo no padrão, ativa depois de uma mudança e chama `onReset`.
4. `defaultParamInputs` devolve os padrões, com a cor `#abc` expandida para `#aabbcc`.
5. Um valor fora da faixa ou do tipo errado em `values` mostra o padrão.
6. Sem parâmetros, aparece a frase de vazio.
7. A descrição fica ligada ao controle (`toHaveAccessibleDescription` ou equivalente).

## Página de amostras

`specimen/params-panel.html` mostra o painel com:

- os params do plasma e do rain de `@oleh-wallpapers/wallpapers`;
- um manifest inventado com os quatro tipos, `restart` e descrições longas;
- um manifest sem params.

O estado de cada painel fica num `useState`, e os valores aparecem em JSON abaixo.

## Fora do escopo

- Ligar o painel ao `Preview` (M2-10).
- Guardar os valores entre visitas.

## Commits esperados

1. `feat(ui): add the params panel generated from the manifest`

## Verificação

- `pnpm check:js` e `pnpm test` passam.
- Print de 1440×900 da página de amostras, com o caminho no relatório. O painel com os quatro tipos precisa caber na largura de 480px do painel lateral do `design.md`, sem quebrar o layout.

## Relatório final

```text
RESULTADO: PASS | ISSUES | BLOCKED
BRANCH: m2/params-panel
COMMITS: <SHA curto e assunto, um por linha>
VERIFICAÇÃO: <comandos rodados e o que apareceu>
DECISÕES: <decisões reversíveis que tomou e por quê>
PRECISA DE OLHO HUMANO: <o que só dá para julgar olhando, ou "nada">
PENDÊNCIAS: <o que ficou de fora e por quê, ou "nada">
```
