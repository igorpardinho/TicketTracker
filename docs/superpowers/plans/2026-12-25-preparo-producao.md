# Demonstração, entrega 1: preparo para produção. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma instalação só com as dependências de produção consegue aplicar as migrations, e `/health` diz a verdade quando o banco está fora.

**Architecture:** `migrar(url)` usa o migrador do `drizzle-orm`, que já é dependência de produção, sob uma trava do Postgres. `bun run db:migrate` passa a chamá-lo, em desenvolvimento e em produção. `/health` consulta o banco com prazo curto e responde 503 quando ele não atende.

**Tech Stack:** a atual; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-demonstracao-design.md`, seção "Antes de publicar".

## Global Constraints
- O comando continua sendo `bun run db:migrate`, usado pelo README, pelo devcontainer e por quem já tem o projeto.
- Bancos já migrados pelo `drizzle-kit` continuam valendo: a tabela de controle é a mesma, `drizzle.__drizzle_migrations`.
- Nenhuma migration existente muda.
- Todo erro que vai para o log ou para o terminal passa por `resumirErro`. A URL do banco nunca aparece.
- `src/index.ts` e os scripts são os únicos que leem `process.env`.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit; o Playwright espera `/health` para começar. Branch: `feat/preparo-producao`, criada de `docs/demonstracao`, para o PR levar também o design e este plano.

## Review Focus
1. **Duas publicações migrando ao mesmo tempo:** uma espera a outra, e as duas terminam bem (Tarefa 1).
2. **Banco que aceita a conexão e não responde:** `/health` responde 503 em cerca de 2 segundos, sem ficar pendurado (Tarefa 2).
3. **Banco que volta depois de cair:** `/health` volta a 200 sem reiniciar a API (Tarefa 2).
4. **Comando rodado fora da pasta do projeto:** encontra as migrations do mesmo jeito (Tarefa 1).
5. **Falha ao migrar:** termina com código 1, para a publicação parar, e não mostra a senha do banco (Tarefa 1).

## Decisões
- **Um comando só**, em vez de um para desenvolvimento e outro para produção: o que vai para produção é o mesmo que todos usam no dia a dia. `drizzle-kit` continua só para gerar migrations.
- **A API não migra ao iniciar.** Com várias instâncias, cada uma tentaria; migrar é um passo da publicação.
- **`/health` responde 503 com `{ status: "indisponivel" }`**, sem dizer o motivo. O motivo vai para o log.
- **Um endereço de saúde só.** Separar "processo no ar" de "pronto para atender" não tem uso hoje.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `src/db/migrar.ts` | `migrar(url)`: aplica o que falta, sob trava |
| `scripts/migrar.ts` | Lê o ambiente, chama `migrar` e define o código de saída |
| `src/saude.ts` | Rota `/health` |
| `src/prazo.ts` | `comPrazo`: deixa de esperar uma operação depois do prazo |
| `src/app.ts` | Usa `saude(db)` no lugar da rota atual |
| `package.json` | `db:migrate` chama o script |
| `tests/helpers/banco.ts` | Prepara os bancos de teste com `migrar`, o mesmo caminho da produção |
| `.github/workflows/ci.yml` | Etapa que migra e sobe a API só com dependências de produção |

---

### Tarefa 1: migrations em produção

**Files:** criar `src/db/migrar.ts`, `scripts/migrar.ts`, `tests/scripts/migrar.test.ts`; alterar `package.json`, `tests/helpers/banco.ts`, `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`.

**Interfaces:**
- Consumes: `createDb(url)`, `loadEnv`, `resumirErro(error)`.
- Produces: `migrar(url: string): Promise<void>`, que a entrega 2 usa para montar o banco-modelo.

- [ ] **Passo 1: testes, em `tests/scripts/migrar.test.ts`.** Cada teste cria um banco vazio próprio, com o prefixo `ticket_tracker_test_migrar_`, e o apaga no fim. `rodar(url, cwd?)` executa `scripts/migrar.ts` com `Bun.spawn`, como em `criar-admin.test.ts`.

```ts
test("aplica todas as migrations em um banco vazio", ...)
  // código 0; `select count(*) from drizzle.__drizzle_migrations` igual ao número de .sql em drizzle/
test("rodar de novo não muda nada", ...)
  // código 0 nas duas vezes; mesma contagem
test("duas execuções ao mesmo tempo terminam bem", ...)
  // Promise.all de duas: códigos [0, 0]; mesma contagem
test("funciona a partir de outra pasta", ...)
  // cwd: tmpdir(); código 0
test("sem banco, termina com erro e não mostra a senha", ...)
  // url "postgres://ninguem:senha-do-banco@127.0.0.1:1/nada": código 1;
  // texto contém "ECONNREFUSED" e não contém "senha-do-banco"
```

- [ ] **Passo 2:** `bun test tests/scripts/migrar.test.ts`. Esperado: os cinco falham, porque o script não existe.
- [ ] **Passo 3: `migrar(url: string): Promise<void>`.** Uma conexão só (`max: 1`), `select pg_advisory_lock(<constante>)`, `migrate(db, { migrationsFolder })` e `client.end()` em `finally`, que também solta a trava. A pasta é calculada a partir de `import.meta.dir`, não da pasta atual.
- [ ] **Passo 4: `scripts/migrar.ts`.** Escreve "Migrations aplicadas." em caso de sucesso; em erro, `console.error(resumirErro(error))` e código 1. Em `package.json`: `"db:migrate": "bun scripts/migrar.ts"`.
- [ ] **Passo 5:** `bun test tests/scripts/migrar.test.ts`. Esperado: 5 passam. Tire a trava por um instante e confirme que o teste das duas execuções falha; devolva-a.
- [ ] **Passo 6:** em `tests/helpers/banco.ts`, troque `migrate(db, ...)` por `migrar(testUrl.href)`.
- [ ] **Passo 7: etapa no CI,** no job `verificar`, depois dos testes. Copia o projeto para uma pasta nova sem `node_modules`, roda `bun install --production --frozen-lockfile`, `bun run db:migrate` e `bun run start` em segundo plano, e exige 200 em `/health`. Rode os mesmos comandos aqui antes, com um banco de teste próprio e a porta 3199. Esperado: "Migrations aplicadas." e 200.
- [ ] **Passo 8: documentação.** README: a sequência de produção (`bun run build`, instalar com `--production`, `bun run db:migrate`, `bun run start`) e o aviso de usar a conexão direta do banco, não a de um pooler, por causa da trava. `CLAUDE.md`: `src/db/migrar.ts` na arquitetura.
- [ ] **Passo 9:** suíte completa e commit `feat: aplica as migrations sem as dependências de desenvolvimento`.

### Tarefa 2: `/health` que consulta o banco

**Files:** criar `src/saude.ts` e `tests/saude.test.ts`; alterar `src/app.ts`, `tests/app.test.ts`, `tests/web.test.ts`, `README.md`, `CLAUDE.md`.

**Interfaces:**
- Consumes: `Db`, `resumirErro(error)`.
- Produces: `saude(db: Db)`, plugin Elysia com `GET /health`: 200 `{ status: "ok" }` ou 503 `{ status: "indisponivel" }`.

- [ ] **Passo 1: a regra mudou, então os testes mudam antes.** `tests/app.test.ts` e `tests/web.test.ts` usam um banco inacessível de propósito e hoje esperam 200 em `/health`. Em `app.test.ts`, o teste "GET /health responde ok" sai, substituído pelos do passo 2. Em `web.test.ts`, "as rotas da API continuam respondendo JSON" passa a usar só `/chamados` (401 em JSON).
- [ ] **Passo 2: `tests/saude.test.ts`.**

```ts
test("com o banco no ar, responde ok", ...)
  // abrirBancoDeTeste("saude"): 200 e { status: "ok" }
test("com o banco fora, responde 503 sem dizer o motivo", ...)
  // postgres://ninguem@127.0.0.1:1/nada: 503 e exatamente { status: "indisponivel" };
  // o log contém "ECONNREFUSED"
test("com o banco mudo, desiste em cerca de 2 segundos", ...)
  // Bun.listen em porta livre, que aceita e nunca responde: 503 em menos de 3 s
test("quando o banco volta, volta a responder ok", ...)
  // o servidor mudo do teste anterior passa a repassar os dados ao Postgres real; mesma instância da API: 503 e depois 200
```

- [ ] **Passo 3:** `bun test tests/saude.test.ts`. Esperado: os três com banco fora, mudo e de volta falham, porque hoje a resposta é sempre 200.
- [ ] **Passo 4: `saude(db)`.** `select 1` disputando com um prazo de 2.000 ms; o temporizador é cancelado quando a consulta responde. Falha ou prazo vencido: registra `GET /health` com `resumirErro` e responde 503. As duas respostas declaradas em `response`.
- [ ] **Passo 5:** `bun test tests/saude.test.ts tests/app.test.ts tests/web.test.ts`. Esperado: todos passam.
- [ ] **Passo 6: documentação.** README: `/health` na tabela de endpoints. `CLAUDE.md`: `src/saude.ts` na arquitetura.
- [ ] **Passo 7:** suíte completa e commit `feat: /health informa quando o banco está fora`.

## Verificação final
- [ ] `bun run test`, `bun run typecheck` e `bun run test:telas`. Esperado: tudo passa.
- [ ] `bun run db:migrate` no banco de desenvolvimento, já migrado pelo `drizzle-kit`. Esperado: "Migrations aplicadas.", com os mesmos usuários e chamados de antes.
- [ ] Revisão da branch por um revisor novo, com o Review Focus acima; depois, o PR.

## Fica para depois
- Encerramento gracioso e log de requisições: a Vercel cuida dos dois na demonstração.
- **Não apontar um monitor externo para `/health` na demonstração:** cada consulta acorda o Neon e gasta a cota gratuita.
