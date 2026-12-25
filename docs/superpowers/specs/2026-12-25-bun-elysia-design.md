# Migração da base para Bun + Elysia

Status: aprovado em 2026-12-25

## Intenção
Trocar a API .NET por Bun + Elysia com PostgreSQL enquanto o projeto é pequeno
(dois modelos, uma migration, nenhum endpoint).

## Objetivos
- Projeto TypeScript na raiz: `src/` para o código, `drizzle/` para as migrations.
- Remover o projeto .NET em um commit separado.
- Usuários: nome, e-mail único, perfil (`solicitante`, `atendente`, `admin`).
- Chamados: título, descrição, status (`aberto`, `em_andamento`, `resolvido`,
  `fechado`; padrão `aberto`), data de criação em UTC, usuário obrigatório.
- Impedir a exclusão de usuário que tenha chamados.
- `.env` ignorado pelo git e `.env.example` versionado.
- Falhar na inicialização, com mensagem clara, se faltar `DATABASE_URL`.
- Postgres publicado apenas em `127.0.0.1`.
- `GET /health`, documentação OpenAPI, testes com `bun test`, README com comandos.

## Fora do escopo
Endpoints de usuários e chamados, login, permissões, front-end e migração de
dados do MariaDB (não há dados neste ambiente).

## Abordagens
- **Bun + Elysia + Drizzle 0.45 (escolhida):** leve, próxima do SQL, versão estável.
- **Bun + Elysia + Prisma:** viável, porém mais pesada.
- **.NET 10 + EF Core:** recomendada inicialmente; o usuário preferiu trocar de stack.

Drizzle 1.0 fica de fora por ainda ser release candidate.

## A cargo de quem implementa
Nomes de arquivos, driver do Postgres, versões exatas e organização dos testes.
