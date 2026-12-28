# TicketTracker
Sistema de Gestão de Chamados (Help Desk)

API em [Bun](https://bun.sh) + [Elysia](https://elysiajs.com), com PostgreSQL e [Drizzle](https://orm.drizzle.team), e front em [Svelte](https://svelte.dev).

## Demonstração
**[Abrir a demonstração](https://tickettracker-nine.vercel.app)**

Entre com um clique como solicitante, atendente ou admin. Cada visita tem um banco só dela, com chamados fictícios, que some em 24 horas.

![Capa da demonstração, com a escolha entre os três perfis](docs/capturas/capa.png)
![Fila de chamados, vista pelo atendente](docs/capturas/fila.png)
![Ficha de um chamado, com a conversa e a mudança de situação](docs/capturas/ficha.png)

Para rodar no seu computador: `bun run build:demonstracao && bun run demonstracao`, depois da instalação abaixo.

## Como rodar
Requisitos: Bun 1.5+, Docker e Node 24 (só para checar os tipos dos arquivos Svelte).

```bash
bun install
cp .env.example .env      # troque a senha nas duas variáveis
docker compose up -d --wait
bun run db:migrate
bun run admin:criar        # cria o primeiro admin
bun run dev
```

O front abre em http://localhost:5173. A API sobe em http://localhost:3000, com a documentação em `/openapi` (ligada por `DOCUMENTACAO=true` no `.env`).

A equipe busca os chamados na fila, responde, anota na via interna e muda a situação pelo carimbo. O solicitante abre chamados, acompanha os próprios nos canhotos e responde neles. O admin cadastra, desativa e reativa contas e redefine senhas, e cada pessoa troca a própria.

Em produção, a própria API serve o front, em um endereço só:

```bash
bun install && bun run build                          # compila o front
rm -rf node_modules && bun install --production       # opcional: deixa só o que a API usa
bun run db:migrate                                    # a cada versão nova, antes de subir
bun run admin:criar                                   # só na primeira vez
bun run start
```

O `.env.example` traz valores de desenvolvimento: em produção, use `COOKIE_SECURE=true` e `DOCUMENTACAO=false`.

A API não aplica migrations ao subir. Em `db:migrate`, use a conexão direta do banco, não a de um pooler: uma trava impede que duas publicações migrem ao mesmo tempo, e ela não funciona pelo pooler.

### No GitHub Codespaces
Em **Code → Codespaces**, crie um codespace. Ele instala o Bun, o Node e o navegador dos testes, gera o `.env` com uma senha aleatória, sobe o banco e aplica as migrations. Depois, rode `bun run admin:criar` e `bun run dev`.

## Comandos
| Comando | O que faz |
|---|---|
| `bun run dev` | Sobe a API e o front, atualizados a cada alteração |
| `bun run dev:api` | Sobe só a API |
| `bun run demonstracao` | Sobe a demonstração local, em que cada visita tem um banco próprio; rode `bun run build:demonstracao` antes para ver as telas |
| `bun run build` | Compila o front em `web/dist` |
| `bun run build:demonstracao` | Compila o front da demonstração, com a capa e a faixa, em `web/dist-demonstracao` |
| `bun run start` | Sobe a API, com o front se ele estiver compilado |
| `bun run test` | Roda os testes (exige o banco no ar; recria os bancos `ticket_tracker_test_*`) |
| `bun run test:telas` | Compila o front e testa as telas no navegador (exige o banco no ar) |
| `bun run typecheck` | Verifica os tipos |
| `bun run db:generate` | Gera uma migration a partir de `src/db/schema.ts` |
| `bun run db:migrate` | Aplica as migrations |
| `bun run admin:criar` | Cria um admin pelo terminal |

Na primeira vez, instale o navegador dos testes de tela: `bunx --bun playwright install --with-deps chromium-headless-shell`.

## Onde mexer
Cada assunto da API é uma pasta em `src/modules/`. Um pedido passa por `routes.ts` (HTTP), `service.ts` (o que acontece, passo a passo) e `repositorio.ts` (o banco). Em `auth`, o service se divide em `senhas.ts`, `sessoes.ts` e `tentativas.ts`.

| Para | Mexa em |
|---|---|
| Mudar de qual situação um chamado passa para qual | `ORIGENS`, em `src/modules/chamados/regras.ts`, e os botões da tela, em `ACOES` (`web/src/lib/ficha.ts`) |
| Acrescentar um campo ao chamado | `src/db/schema.ts`, `bun run db:generate` e `bun run db:migrate`; em `chamados`, `repositorio.ts` e `model.ts` |
| Deixar a pessoa preencher esse campo | Também `NovoChamado` e `mesmoChamado`, em `regras.ts`, e `abrirChamado`, em `service.ts`: sem isso, a API aceita o campo e grava o valor padrão |
| Criar uma rota | `routes.ts` do módulo, com `perfis`, chamando uma função do `service.ts` |
| Recusar algo por uma regra nova | Uma classe no `erros.ts` do módulo, lançada pelo `service.ts`; o status sai do tipo dela |

Os testes ficam em `tests/`, e `tests/arquitetura.test.ts` avisa se um arquivo importar o que não deve.

## Endpoints
| Rota | Quem acessa |
|---|---|
| `GET /health` | Todos; responde 503 se o banco não atender |
| `POST /auth/login` | Todos |
| `POST /auth/logout` | Todos |
| `GET /auth/eu` | Usuário com login |
| `POST /auth/senha` | Usuário com login; troca a própria senha |
| `POST /usuarios` | Admin |
| `GET /usuarios` | Admin |
| `PUT /usuarios/:id/senha` | Admin; redefine a senha de outra pessoa |
| `PATCH /usuarios/:id/ativo` | Admin; desativa ou reativa outra conta |
| `POST /chamados` | Solicitante; aceita `Idempotency-Key` |
| `GET /chamados` e `GET /chamados/:id` | Todos com login; solicitante vê só os próprios |
| `PATCH /chamados/:id/status` | Atendente e admin |
| `GET` e `POST /chamados/:id/comentarios` | Quem pode ver o chamado; só atendente e admin veem e criam comentários internos; o `POST` aceita `Idempotency-Key` |

O status segue `aberto` → `em_andamento` → `resolvido` → `fechado`. Um chamado `resolvido` pode voltar para `aberto`; `fechado` é definitivo.

A sessão fica em um cookie `HttpOnly` e dura 7 dias. Trocar a senha encerra as outras sessões. Depois de 5 senhas erradas, a conta fica bloqueada por até 15 minutos para aquele endereço de rede, sem impedir a pessoa de entrar de outro. Há também um limite por endereço e um geral por conta.

Em produção, use HTTPS e `COOKIE_SECURE=true`, e deixe `DOCUMENTACAO=false`. Se houver um proxy na frente, use `PROXY_CONFIAVEL=true`: sem isso, todas as pessoas parecem vir do mesmo endereço. Só ligue se o proxy informar o endereço real em `X-Forwarded-For`, pois sem ele qualquer um pode forjar esse valor.

## Publicação
A demonstração pública é publicada pela esteira de CI/CD: veja [docs/publicacao.md](docs/publicacao.md).
