# Demonstração, entrega 2: visitas no servidor. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem escolhe um perfil recebe um banco só seu, copiado do modelo, entra sem senha, troca de perfil sem perder nada e perde o acesso em 24 horas. Tudo pela API; as telas são a entrega 3.

**Architecture:** `createDemonstracao(...)` é uma aplicação Elysia por fora de `createApp`. Ela atende a página, `/health` e as rotas `/demonstracao`; o resto ela entrega ao `createApp({ db })` da visita, achada pelo cookie. Um banco de controle guarda visitas e modelos. Os módulos do sistema não conhecem a demonstração.

**Tech Stack:** a atual; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-demonstracao-design.md`, seções "Regras", "Rotas novas" e "Construção".

## Global Constraints
- Visita: 24 horas a partir da criação. Até 80 ao mesmo tempo; até 5 novas por hora por endereço de rede.
- Por visita: 200 chamados e 1.000 comentários.
- Cookie `visita`: 256 bits aleatórios, `HttpOnly`, `Secure` conforme `cookieSeguro`, `SameSite=Lax`. O servidor guarda só o SHA-256.
- O nome do banco vem do servidor, nunca do pedido. Todo nome passa por `/^[a-z0-9_]+$/` antes de entrar em um comando SQL.
- Do endereço de rede fica só um HMAC-SHA-256 com `DEMONSTRACAO_SEGREDO`.
- A entrada sem senha aceita só `solicitante`, `atendente` ou `admin`, e leva a uma das três contas do modelo.
- `src/index.ts` e `src/app.ts` não importam nada de `src/demonstracao/`.
- Erros vão para o log por `resumirErro`; códigos, hashes e URLs de banco nunca aparecem.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit. Branch: `feat/demonstracao-visitas`, criada da `main` depois do merge do preparo para produção.

## Review Focus
1. **Uma visita com o cookie de sessão de outra:** responde 401, porque a sessão não existe no banco dela (Tarefa 3).
2. **Cliques simultâneos na última vaga:** só um entra (Tarefa 2).
3. **Falha ao copiar o modelo:** a vaga reservada é devolvida, e a pessoa pode tentar de novo (Tarefa 2).
4. **Visita que vence com a tela aberta:** o próximo pedido responde 401, mesmo com o banco ainda de pé e a conexão guardada em memória (Tarefa 3).
5. **Limpeza rodando enquanto alguém entra:** nunca apaga um banco reservado ou em uso (Tarefa 4).

## Decisões
- **"Recomeçar" apaga o banco na hora, mas o registro fica até vencer.** Sem isso, recomeçar zeraria o limite de 5 por hora. O HMAC do endereço vive, portanto, no máximo 24 horas.
- **O controle é consultado a cada pedido.** Custa uma consulta curta, e garante que visita vencida ou recomeçada pare de valer em todas as instâncias.
- **Os limites por visita são conferidos na camada de fora**, antes de entregar o `POST`, com resposta 403, que as telas já mostram. Dois envios simultâneos podem passar um pouco do teto, sem prejuízo.
- **Limite extra, que a spec não previa: 50 contas por visita.** O admin poderia criar contas sem fim.
- **Novas visitas param se os bancos somarem 850 MB**, mesmo abaixo de 80. O plano gratuito dá 1 GB, e uma visita cheia de texto cresce.
- **Os dados do modelo aqui são mínimos:** as três contas e quatro chamados, um por situação. Os definitivos vêm com as telas.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `src/demonstracao/schema.ts`, `drizzle-demonstracao/` | Tabelas de controle e suas migrations |
| `src/demonstracao/bancos.ts` | Criar, copiar, fechar e apagar bancos; URL de cada um |
| `src/demonstracao/modelo.ts`, `dados.ts` | Montar o banco-modelo de uma versão; dados fictícios |
| `src/demonstracao/visitas.ts` | Regras da visita: criar, achar, recomeçar, limites, limpeza |
| `src/demonstracao/conexoes.ts` | Guarda em memória o `createApp` das visitas ativas |
| `src/demonstracao/routes.ts`, `model.ts` | Rotas `/demonstracao` |
| `src/demonstracao/app.ts` | `createDemonstracao(...)` |
| `src/demonstracao/index.ts` | Sobe a demonstração localmente (`bun run demonstracao`) |
| `src/db/migrar.ts` | Aceita a pasta de migrations |
| `src/modules/auth/plugin.ts` | `gravarSessao(cookie, token, cookieSeguro)`, usada pelo login e pela demonstração |

Tabelas de controle:
- `modelos`: `banco` (chave), `criado_em`, `ativo`; índice único parcial garante um só ativo.
- `visitas`: `codigo_hash` (chave), `banco` (único), `modelo` (chave estrangeira), `origem`, `criada_em`, `expira_em`, `pronta`, `encerrada_em`.

---

### Tarefa 1: banco de controle e modelo

**Interfaces:**
- Produces:
  - `migrar(url: string, opcoes?: { esperaMs?: number; pasta?: string }): Promise<void>`
  - `criarBancos({ url, prefixo }: { url: string; prefixo: string })` → `{ urlDe(banco), criar(banco), copiar(modelo, banco), fechar(banco), apagar(banco), listar(), tamanhoTotal(), encerrar() }`. `listar` só vê os do prefixo, para os testes em paralelo não apagarem os bancos uns dos outros.
  - `montarModelo({ controle, bancos, versao }): Promise<string>`, que devolve o nome do banco

- [ ] **Passo 1: testes, em `tests/demonstracao/modelo.test.ts`.**
  - "monta o modelo com as três contas e um chamado em cada situação"
  - "o modelo fica fechado para conexões": conectar falha com `55000`
  - "montar a mesma versão de novo não refaz nada"
  - "montar outra versão troca o ativo, encerra as visitas antigas e apaga o modelo anterior"
  - "se a montagem falha, o modelo anterior continua ativo"
- [ ] **Passo 2:** rode e confirme que os cinco falham.
- [ ] **Passo 3:** schema, `drizzle-demonstracao.config.ts`, migration gerada, `bancos.ts`, `modelo.ts` e `dados.ts`. Ordem da montagem: criar, `migrar`, dados, `ALTER DATABASE ... ALLOW_CONNECTIONS false`, encerrar conexões restantes, ativar no controle e só então apagar o anterior.
- [ ] **Passo 4:** rode de novo; todos passam. Suíte completa e commit `feat: monta o banco-modelo da demonstração`.

### Tarefa 2: criar e achar visitas

**Interfaces:**
- Consumes: `bancos`, `montarModelo`.
- Produces: `criarVisitas({ controle, bancos, segredo, limites? })` →
  - `criar(origem: string): Promise<{ codigo: string; visita: Visita }>`
  - `achar(codigo: string | undefined): Promise<Visita | undefined>`, com `Visita = { banco: string; expiraEm: Date }`
  - `recomecar(codigo: string, origem: string)`, com o mesmo retorno de `criar`
  - `situacao(): Promise<{ vaga: boolean; proximaVaga: Date | null }>`
  - erros `DemonstracaoCheiaError` e `MuitasVisitasError`, os dois com `segundosDeEspera`

- [ ] **Passo 1: testes, em `tests/demonstracao/visitas.test.ts`**, com limites pequenos passados por parâmetro.
  - "a visita nasce com os dados do modelo e datas recentes": o chamado mais novo tem menos de um dia, com o modelo envelhecido em 30 dias pelo teste
  - "o banco guarda só o hash do código e o HMAC da origem"
  - "código inventado, vazio ou de visita vencida não acha nada"
  - "cliques simultâneos não passam do teto": 6 pedidos, teto 2 → 2 criadas e 4 `DemonstracaoCheiaError`
  - "a mesma origem espera depois do limite por hora; outra origem entra"
  - "recomeçar troca o banco, invalida o código antigo e conta no limite"
  - "se a cópia falha, a vaga volta"
  - "para de criar quando os bancos passam do tamanho total"
- [ ] **Passo 2:** rode e confirme as falhas.
- [ ] **Passo 3:** `visitas.ts`. A reserva é uma transação curta com `pg_advisory_xact_lock`: confere teto, tamanho e limite por origem e insere com `pronta = false`. A cópia vem depois, fora da transação, porque `CREATE DATABASE` não roda dentro de uma; em seguida, desloca `data_criacao` de chamados e comentários e marca `pronta`. Em erro, apaga o banco e a reserva.
- [ ] **Passo 4:** rode de novo; todos passam. Suíte completa e commit `feat: cria um banco para cada visita`.

### Tarefa 3: a aplicação da demonstração

**Interfaces:**
- Consumes: `criarVisitas`, `createApp`, `webRoutes`, `saude`, `seguranca`, `iniciarSessao`, `sair`.
- Produces: `createDemonstracao({ controle, bancos, segredo, segredoDaLimpeza, cookieSeguro, proxyConfiavel, web?, limites?, depois? })`. `depois(tarefa: Promise<unknown>)` recebe o que roda após a resposta; a entrega 4 liga isso à Vercel.

| Rota | Sucesso | Erros |
|---|---|---|
| `POST /demonstracao/entrar` `{ perfil }` | 200 com o usuário e os dois cookies | 403 perfil desativado; 422; 429 e 503 com `Retry-After` |
| `GET /demonstracao` | 200 `{ expiraEm: string \| null, terminou: boolean, vaga: boolean, proximaVaga: string \| null }` | |
| `POST /demonstracao/recomecar` `{ perfil }` | 200, como em `entrar` | 401 sem visita; 429; 503 |

- [ ] **Passo 1: testes, em `tests/demonstracao/app.test.ts`.**
  - "entra como cada perfil sem senha", com `test.each` nos três
  - "abrir como solicitante e atender como atendente, na mesma visita"
  - "uma visita não alcança os dados da outra, nem usando o cookie de sessão dela"
  - "sem visita, a API responde 401, e o login pede para começar por um perfil"
  - "visita vencida responde 401 na hora, com a conexão já aberta"
  - "perfil desativado responde 403 e diz como continuar"
  - "conta criada pelo admin entra com e-mail e senha dentro da visita"
  - "recusa o chamado 201, o comentário 1.001 e a conta 51", com limites pequenos
  - "a página e `/health` respondem sem visita, e não criam banco"
  - "perfil fora da lista responde 422, e e-mail ou id enviados são ignorados"
  - Em `tests/app.test.ts`: "a instalação normal não tem as rotas da demonstração" (404 nas quatro) e "`src/app.ts` e `src/index.ts` não importam a demonstração", lendo os imports a partir deles
- [ ] **Passo 2:** rode e confirme as falhas.
- [ ] **Passo 3:** `gravarSessao` extraída do login, com os testes de login verdes. Depois `conexoes.ts`: até 20 visitas por instância, com a menos usada saindo primeiro; 2 conexões por visita, fechadas após 20 segundos sem uso. Por fim, rotas e `app.ts`. Trocar de perfil encerra a sessão anterior.
- [ ] **Passo 4:** rode de novo; todos passam. Suíte completa e commit `feat: permite entrar na demonstração sem senha`.

### Tarefa 4: limpeza e execução local

**Interfaces:**
- Consumes: tudo o que veio antes.
- Produces: `visitas.limpar({ maximo? }): Promise<{ apagadas: number }>`, `GET /demonstracao/limpeza` e `bun run demonstracao`.

- [ ] **Passo 1: testes, em `tests/demonstracao/limpeza.test.ts`.**
  - "apaga os bancos vencidos e recomeçados, e mantém os ativos"
  - "apaga bancos sem registro, mas não um que está sendo criado"
  - "reserva abandonada há mais de 5 minutos é desfeita"
  - "criar uma visita limpa até 5 vencidas, depois de responder"
  - "a rota exige o segredo": sem ele ou com outro, 404; com `Authorization: Bearer`, 200
  - "se um banco não pode ser apagado, segue com os demais e registra o erro"
- [ ] **Passo 2:** rode e confirme as falhas.
- [ ] **Passo 3:** `limpar`, a rota, com comparação do segredo em tempo constante, e a chamada por `depois` ao criar.
- [ ] **Passo 4:** `loadEnvDemonstracao` em `src/env.ts`, com `DEMONSTRACAO_SEGREDO` e `CRON_SECRET` de pelo menos 32 caracteres, e teste em `tests/env.test.ts`. `index.ts` e o comando `bun run demonstracao`, que monta o modelo e sobe na porta de `PORT`. `.env.example`, README e `CLAUDE.md`: arquitetura, quem lê `process.env` e as duas rotas públicas aprovadas.
- [ ] **Passo 5:** suba localmente e percorra com `curl`: entrar como solicitante, abrir um chamado, trocar para atendente, ver o chamado, recomeçar e confirmar que ele sumiu.
- [ ] **Passo 6:** suíte completa e commit `feat: limpa as visitas vencidas`.

## Verificação final
- [ ] `bun run test`, `bun run typecheck` e `bun run test:telas`. Esperado: tudo passa, e nenhum banco de teste sobra no servidor.
- [ ] Revisão da branch por um revisor novo, com o Review Focus acima; depois, o PR.

## Fica para depois
- Capa, faixa, dados definitivos e a pausa da consulta automática: entrega 3.
- Ponto de entrada da Vercel, tarefa diária e publicação: entrega 4.
