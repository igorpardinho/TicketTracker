# Bun + Elysia Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Substituir a base .NET por uma API Bun + Elysia com PostgreSQL.

**Architecture:** `createApp()` monta a API sem abrir porta nem banco; `src/index.ts`
valida o ambiente e inicia o servidor. O schema Drizzle gera as migrations.

**Tech Stack:** Bun 1.5, Elysia 1.4, Drizzle ORM 0.45, postgres.js, PostgreSQL 17

**Spec:** docs/superpowers/specs/2026-12-25-bun-elysia-design.md

## Global Constraints
- Drizzle estável (0.45.x), nunca a 1.0 RC.
- Postgres publicado só em `127.0.0.1`; credenciais só no `.env`.
- Sem endpoints de usuários/chamados e sem login.

## Review Focus
- `DATABASE_URL` vazia ou só com espaços: falha igual à ausente (Task 2).
- `PORT` inválida: falha com mensagem clara (Task 2).
- E-mail repetido com maiúsculas diferentes: rejeitado (Task 3).
- Chamado com usuário inexistente: rejeitado (Task 3).
- Status fora da lista: rejeitado pelo banco (Task 3).

### Task 1: Remover o .NET
- [x] Remover `TicketTracker.API/` e `TicketTracker.slnx`; commit separado.

### Task 2: Ambiente e aplicação
**Files:** `package.json`, `tsconfig.json`, `.gitignore`, `.env.example`, `src/env.ts`, `src/app.ts`, `src/index.ts`, `tests/env.test.ts`, `tests/app.test.ts`

**Produces:** `loadEnv(source: Record<string, string | undefined>): { databaseUrl: string; port: number }`, `createApp()`

- [x] Testes: `loadEnv` rejeita `DATABASE_URL` ausente/vazia e `PORT` inválida; porta padrão 3000; `GET /health` retorna 200 `{ status: "ok" }`; `GET /openapi/json` descreve `/health`.
- [x] Ver falhar, implementar, ver passar com `bun test`; `bun run typecheck` limpo.

### Task 3: Banco
**Files:** `docker-compose.yml`, `drizzle.config.ts`, `src/db/schema.ts`, `src/db/index.ts`, `drizzle/`, `tests/db.test.ts`

**Produces:** `createDb(url: string)` com `{ db, client }`; tabelas `usuarios` e `chamados`.

- [x] Testes contra um banco `_test` criado pelo próprio teste: padrão `aberto`, data como `Date`, os três casos do Review Focus e exclusão de usuário com chamados rejeitada.
- [x] Ver falhar, implementar, gerar a migration com `bun run db:generate`, ver passar.

### Task 4: README e verificação final
- [x] Documentar os comandos; seguir o README do zero, subir a API e consultar `/health` e `/openapi`.
