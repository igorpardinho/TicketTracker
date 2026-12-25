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

### No GitHub Codespaces
Em **Code → Codespaces**, crie um codespace. Ele instala o Bun, gera o `.env` com uma senha aleatória, sobe o banco e aplica as migrations. Depois, rode `bun run admin:criar` e `bun run dev`.

## Comandos
| Comando | O que faz |
|---|---|
| `bun run dev` | Sobe a API e reinicia a cada alteração |
| `bun run start` | Sobe a API |
| `bun run test` | Roda os testes (exige o banco no ar; recria os bancos `ticket_tracker_test_*`) |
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
| `POST /auth/senha` | Usuário com login; troca a própria senha |
| `POST /usuarios` | Admin |
| `GET /usuarios` | Admin |
| `PUT /usuarios/:id/senha` | Admin; redefine a senha de outra pessoa |
| `PATCH /usuarios/:id/ativo` | Admin; desativa ou reativa outra conta |
| `POST /chamados` | Solicitante |
| `GET /chamados` e `GET /chamados/:id` | Todos com login; solicitante vê só os próprios |
| `PATCH /chamados/:id/status` | Atendente e admin |
| `GET` e `POST /chamados/:id/comentarios` | Quem pode ver o chamado; só atendente e admin veem e criam comentários internos |

O status segue `aberto` → `em_andamento` → `resolvido` → `fechado`. Um chamado `resolvido` pode voltar para `aberto`; `fechado` é definitivo.

A sessão fica em um cookie `HttpOnly` e dura 7 dias. Trocar a senha encerra as outras sessões. Depois de 5 senhas erradas, a conta fica bloqueada por até 15 minutos. Em produção, use HTTPS e `COOKIE_SECURE=true`.
