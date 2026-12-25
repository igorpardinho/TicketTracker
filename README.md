# TicketTracker
Sistema de Gestão de Chamados (Help Desk)

API em [Bun](https://bun.sh) + [Elysia](https://elysiajs.com), com PostgreSQL e [Drizzle](https://orm.drizzle.team).

## Como rodar
Requisitos: Bun 1.5+ e Docker.

```bash
bun install
cp .env.example .env      # troque a senha nas duas variáveis
docker compose up -d --wait
bun run db:migrate
bun run admin:criar        # cria o primeiro admin
bun run dev
```

A API sobe em http://localhost:3000, com a documentação em `/openapi`.

## Comandos
| Comando | O que faz |
|---|---|
| `bun run dev` | Sobe a API e reinicia a cada alteração |
| `bun run start` | Sobe a API |
| `bun run test` | Roda os testes (exige o banco no ar; usa e recria o banco `ticket_tracker_test`) |
| `bun run typecheck` | Verifica os tipos |
| `bun run db:generate` | Gera uma migration a partir de `src/db/schema.ts` |
| `bun run db:migrate` | Aplica as migrations |
| `bun run admin:criar` | Cria um admin pelo terminal |

## Endpoints
| Rota | Quem acessa |
|---|---|
| `POST /auth/login` | Todos |
| `POST /auth/logout` | Todos |
| `GET /auth/eu` | Usuário com login |
| `POST /usuarios` | Admin |
| `GET /usuarios` | Admin |

A sessão fica em um cookie `HttpOnly` e dura 7 dias. Em produção, use HTTPS e `COOKIE_SECURE=true`.
