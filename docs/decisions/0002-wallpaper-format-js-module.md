# 0002. Wallpaper é manifest JSON + módulo JS com dois modos

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

O operador quer que wallpapers sejam criados por código, sem editor visual. Usuários vão importar e exportar wallpapers de terceiros.

## Decisão

Um wallpaper é `manifest.json` + `main.js` (módulo ES). O módulo exporta `main` (função por célula) ou `frame` (acesso à grade inteira). Parâmetros ficam no manifest, não no código. Pacote de distribuição é um zip `.oleh`. Contrato completo em `docs/wallpaper-api.md`.

## Alternativas consideradas

- **Só função por célula (estilo play.core):** simples, mas inviabiliza simulações com estado e partículas como as do ASCII Lab.
- **Só modo grade:** poderoso, mas assusta quem quer escrever um efeito em cinco linhas.
- **Cena declarativa em JSON:** segura, mas exige editor visual para ser usável e limita a expressão.
- **Parâmetros exportados pelo código:** obrigaria executar código de terceiros só para listar a biblioteca ou montar o painel.

## Consequências

- O painel de parâmetros é gerado sem executar código.
- O runtime precisa suportar e testar os dois modos.
- Autoria em TypeScript fica para depois (roadmap), via transpilação no editor.
