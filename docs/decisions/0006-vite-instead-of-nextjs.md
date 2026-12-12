# 0006. Usar Vite + React no playground em vez de Next.js

- **Status:** aceita
- **Data:** 2026-12-10

## Contexto

O operador conhece Next.js. O playground é uma SPA estática e o frontend do Tauri também precisa ser um bundle estático.

## Decisão

Vite + React nos dois apps, com os componentes em `packages/ui`.

## Alternativas consideradas

- **Next.js com `output: export`:** funciona, mas os recursos que justificam o Next (SSR, rotas de servidor, server components) não têm uso aqui, e seriam duas ferramentas de build no monorepo.

## Consequências

- Uma ferramenta de build, configuração parecida nos dois apps.
- Se o projeto ganhar uma galeria comunitária com backend, essa decisão pode ser revista para o site.
