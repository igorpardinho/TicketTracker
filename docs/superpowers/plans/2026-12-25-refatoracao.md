# Refatoração: concorrência, idempotência e módulos. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar as duas falhas de concorrência das senhas, aceitar reenvio sem duplicar e separar regras, casos de uso e banco em cada módulo.

**Architecture:** Quem grava confere de novo, no banco, o que foi lido antes. A chave de idempotência é uma coluna do registro, com índice único por pessoa. Cada módulo passa a ter `routes → service → repositorio`, com regras puras à parte e sem interfaces.

**Tech Stack:** a atual; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-refatoracao-design.md`

## Global Constraints
- Três PRs, nesta ordem: `fix/corridas-de-senha` (Tarefa 1), `feat/idempotencia` (2 a 4), `refactor/modulos` (5 a 8). Cada branch sai da `main` com a anterior já mesclada; a primeira leva também o design e este plano.
- TDD do `CLAUDE.md`: o teste falha antes, pelo motivo esperado.
- `bun run test` e `bun run typecheck` antes de cada commit; `bun run test:telas` também quando o commit mexer em `web/` ou nas rotas que ela usa.
- Cabeçalho `Idempotency-Key`, opcional, UUID. Código do conflito: `chave_reutilizada`.
- A migration só acrescenta: coluna que aceita nulo e índice único.
- Drizzle fica em 0.45.x. Nada de interface com uma só implementação.
- Nas Tarefas 5 a 8, nenhum teste existente muda além dos imports.

## Review Focus
1. **Comentário gravado, chamado fechado, comentário reenviado com a mesma chave:** devolve o original, não "chamado fechado" (Tarefa 3).
2. **Texto alterado depois de uma confirmação perdida:** não perde o texto novo nem cria registro sem avisar (Tarefa 4).
3. **A mesma chave usada por outra pessoa:** cria o registro dela, sem revelar o da primeira (Tarefas 2 e 3).
4. **Login no meio de uma desativação:** 403, e nenhuma sessão sobra para valer quando a conta for reativada (Tarefa 1).
5. **Sessão vencida durante o envio:** ao voltar, a mesma pessoa reenvia com a mesma chave (Tarefa 4).

## Decisões
- **Reenvio responde 201, igual ao original.** O front não precisa de outro caminho.
- **Ordem ao comentar:** trava o chamado, procura a chave, confere se está fechado, grava. Com outra ordem, um fechamento no meio esconderia o comentário já gravado.
- **Na demonstração, o teto da visita vem antes da chave:** um reenvio com a visita cheia responde 403. Aceito, por ser raro e sem perda.

---

## PR 1: concorrência

### Tarefa 1: senha conferida precisa ainda ser a atual ao gravar

**Files:** alterar `src/db/index.ts`, `src/modules/auth/service.ts`; testes em `tests/modules/acesso.test.ts`.

**Interfaces:**
- Produces: `type Conexao = Omit<Db, "$client">` em `src/db/index.ts`, que aceita tanto o `Db` quanto uma transação. `iniciarSessao(db: Conexao, usuarioId: number): Promise<string>`, com o mesmo comportamento, ainda usada pela demonstração e pelos testes.

- [ ] **Passo 1: testes.** Os três abrem uma transação no teste, que faz o papel do admin, disparam o pedido, esperam 400 ms e confirmam. `outraSenha` é um hash de custo mínimo, como em `tests/helpers/api.ts`.

```ts
test("login durante a redefinição da senha não abre sessão com a senha antiga", async () => {
  await api.entrarComo("solicitante", "ana");
  let resposta!: Promise<Response>;
  await banco.db.transaction(async (tx) => {
    await tx.update(usuarios).set({ senhaHash: await outraSenha });
    await tx.delete(sessoes);
    resposta = Promise.resolve(entrar("ana", SENHA));
    await Bun.sleep(400);
  });
  expect((await resposta).status).toBe(401);
  expect(await banco.db.select().from(sessoes)).toHaveLength(0);
});
test("login durante a desativação não deixa sessão para depois", ...)
  // na transação: ativo = false e apaga as sessões. Resposta 403 e nenhuma linha em sessoes
test("troca de senha durante a redefinição não sobrescreve a do admin", ...)
  // na transação: só o hash. POST /auth/senha com SENHA e "nova-senha-1": 403;
  // depois, a senha do admin entra (200) e "nova-senha-1" não (401)
```

- [ ] **Passo 2:** `bun test tests/modules/acesso.test.ts`. Esperado: os três novos falham, com 200, 200 e 204 no lugar de 401, 403 e 403.
- [ ] **Passo 3: `conferirSenha`** passa a devolver `{ usuario, senhaHash } | undefined`, com o hash que foi conferido.
- [ ] **Passo 4: `entrar`** cria a sessão em uma transação: lê `senhaHash` e `ativo` da pessoa com `.for("share")`; hash diferente lança `CredenciaisInvalidasError`, inativo lança `ContaDesativadaError`; depois `iniciarSessao(tx, id)`.
- [ ] **Passo 5: `trocarSenha`** acrescenta `eq(usuarios.senhaHash, conferido)` ao `where` do `UPDATE`; sem linha alterada, lança `SenhaAtualIncorretaError` dentro da transação.
- [ ] **Passo 6:** `bun test tests/modules/acesso.test.ts tests/modules/auth.test.ts`. Esperado: todos passam.
- [ ] **Passo 7:** suíte completa, `test:telas` e commit `fix: login e troca de senha não atropelam a redefinição do admin`.

---

## PR 2: idempotência

### Tarefa 2: abrir chamado com chave

**Files:** alterar `src/db/schema.ts`, `src/modules/model.ts`, `src/modules/chamados/{routes,service}.ts`, `src/erros.ts`, `tests/helpers/api.ts`; criar `src/modules/idempotencia.ts` e a migration; testes em `tests/modules/chamados.test.ts`.

**Interfaces:**
- Produces:
  - `chamados.chaveIdempotencia` e `comentarios.chaveIdempotencia`: `uuid("chave_idempotencia")`, com índices únicos `chamados_chave_unica` (`usuario_id`, chave) e `comentarios_chave_unica` (`autor_id`, chave).
  - `cabecalhoDeEnvio` em `src/modules/model.ts`: `t.Object({ "idempotency-key": t.Optional(t.String({ format: "uuid" })) })`.
  - `class ChaveReutilizadaError extends Error` em `src/modules/idempotencia.ts`, com a mensagem "Este envio já foi recebido com outro conteúdo".
  - `abrirChamado(db, usuario, dados: NovoChamado, chave?: string)`.
  - `api.pedir(method, path, body?, cookie?, origem?, chave?)` nos testes.

- [ ] **Passo 1: testes.** `abrir(cookie, dados, chave)` chama `api.pedir`; `total()` conta as linhas de `chamados`.

```ts
test("reenviar com a mesma chave devolve o chamado original", ...)
  // dois envios iguais: 201 e 201, corpos iguais, total() === 1
test("cinco envios simultâneos com a mesma chave abrem um chamado só", ...)
  // Promise.all de 5: todos 201, um único id, total() === 1
test("a mesma chave com outro conteúdo responde 409", ...)
  // corpo { erro: "Este envio já foi recebido com outro conteúdo", codigo: "chave_reutilizada" }; total() === 1
test("espaços nas pontas não contam como outro conteúdo", ...)
  // "Impressora" e "  Impressora  ": mesmo id
test("a chave de uma pessoa não alcança o chamado de outra", ...)
  // ana e bia, mesma chave e mesmo conteúdo: ids diferentes, cada um com o nome da sua dona
test("sem chave, dois envios iguais abrem dois chamados", ...)
test("chave que não é UUID responde 422", ...)
  // { erro: "Dados inválidos", campos: ["idempotency-key"] }
```

- [ ] **Passo 2:** `bun test tests/modules/chamados.test.ts`. Esperado: falham todos os novos, menos o "sem chave", que descreve o que já vale.
- [ ] **Passo 3: schema e migration.** `bun run db:generate --name chave_de_idempotencia`. O SQL deve ter só dois `ADD COLUMN` e dois `CREATE UNIQUE INDEX`.
- [ ] **Passo 4: `abrirChamado`.** `INSERT ... onConflictDoNothing` nas duas colunas do índice. Sem linha devolvida, busca por pessoa e chave: mesmo título e descrição (já sem espaços nas pontas) devolve esse chamado; senão, `ChaveReutilizadaError`.
- [ ] **Passo 5:** a rota declara `headers: cabecalhoDeEnvio` e repassa a chave; `src/erros.ts` responde 409 com `erro` e `codigo`.
- [ ] **Passo 6:** `bun test tests/modules/chamados.test.ts`. Esperado: todos passam.
- [ ] **Passo 7:** suíte completa, `test:telas` e commit `feat: abrir chamado aceita reenvio sem duplicar`.

### Tarefa 3: comentar com chave

**Files:** alterar `src/modules/comentarios/{routes,service}.ts`; testes em `tests/modules/comentarios.test.ts`.

**Interfaces:**
- Consumes: `cabecalhoDeEnvio`, `ChaveReutilizadaError`, `comentarios.chaveIdempotencia`.
- Produces: `comentar(db, autor, chamadoId, dados, chave?: string)`.

- [ ] **Passo 1: testes.**

```ts
test("reenviar com a mesma chave devolve o comentário original", ...)
  // 201 e 201, corpos iguais, uma linha
test("cinco envios simultâneos com a mesma chave gravam um comentário só", ...)
test("reenviar depois do fechamento devolve o comentário já gravado", ...)
  // comenta, fecha pelo banco, reenvia: 201 e o mesmo id; com outra chave: 409 sem `codigo`
test("a mesma chave com outro texto, visibilidade ou chamado responde 409", ...)
  // três variações, todas com codigo "chave_reutilizada"; uma linha no banco
test("a chave de uma pessoa não alcança o comentário de outra", ...)
  // ana e um atendente, mesma chave e mesmo texto: dois comentários, cada um com seu autor
```

- [ ] **Passo 2:** `bun test tests/modules/comentarios.test.ts`. Esperado: os quatro primeiros falham; o último já passa e fica como proteção.
- [ ] **Passo 3: `comentar`,** na ordem da seção Decisões, tudo na transação que já existe. O `INSERT` também usa `onConflictDoNothing`, para os envios simultâneos.
- [ ] **Passo 4:** `bun test tests/modules/comentarios.test.ts`. Esperado: todos passam.
- [ ] **Passo 5:** documente o cabeçalho no README, na tabela de endpoints. Suíte completa, `test:telas` e commit `feat: comentar aceita reenvio sem duplicar`.

### Tarefa 4: o front reenvia com a mesma chave

**Files:** alterar `web/src/lib/{rascunhos,api,abertura}.ts`, `web/src/telas/{Abrir,Ficha}.svelte`, `web/src/componentes/Resposta.svelte`; testes em `tests/web/{rascunhos,abertura}.test.ts` e `tests/e2e/escrita/{abrir,resposta}.e2e.ts`.

**Interfaces:**
- Consumes: o cabeçalho e o `codigo` das Tarefas 2 e 3.
- Produces:
  - `Rascunho<T>` ganha `chave: string | null`; `comecarEnvio(chave: string): string` devolve a chave de idempotência, criando-a com `crypto.randomUUID()` se não houver.
  - `trocarChave(chave: string): void`, que descarta a chave de idempotência e mantém o conteúdo.
  - `Falha` ganha `codigo: string | null`.
  - `aoEnviar: (texto: string, chaveDeEnvio: string) => Promise<Falha | null>` em `Resposta.svelte`.

- [ ] **Passo 1: testes de `rascunhos`.** Os existentes ganham `chave` nos objetos comparados.

```ts
test("a chave do envio continua a mesma depois de falhar, mesmo com o texto mudado", ...)
test("depois de entregue, de apagar o texto ou de trocarChave, a chave seguinte é outra", ...)
  // trocarChave mantém o conteúdo
```

- [ ] **Passo 2: testes de tela. A regra mudou, então estes mudam antes do código.**
  - `NAO_CONFIRMOU` passa a "O servidor não confirmou o envio. Pode enviar de novo: nada será repetido", nas duas telas.
  - Em `abrir.e2e.ts`: "se a confirmação se perder..." passa a ver o aviso, clicar de novo e terminar com o canhoto em foco e um só gravado. "ainda sem rede..." passa a esperar um novo envio com a mesma chave da primeira vez, lida do cabeçalho. Saem "quando a lista volta com o chamado..." e "o aviso não apaga o que a pessoa já mudou...", porque o aviso automático deixou de existir.
  - Em `resposta.e2e.ts`: os textos que mandam conferir na conversa passam ao novo aviso, e "se nem a conversa puder ser atualizada..." usa o mesmo texto.
  - Novos, nas duas telas:

```ts
test("texto mudado depois de uma confirmação perdida: avisa, mantém o texto, e enviar outra vez grava", ...)
  // aviso: "O texto anterior já tinha sido enviado. Para enviar também este, envie de novo";
  // o campo mantém o texto novo; no segundo clique, existem os dois registros
test("sessão vencida no reenvio: a mesma pessoa volta e nada se repete", ...)
  // confirmação perdida, cookies apagados, reenvio, login, reenvio: um registro só
```

- [ ] **Passo 3:** `bun test tests/web` e `bun run test:telas`. Esperado: falham os alterados e os novos.
- [ ] **Passo 4: `rascunhos.ts` e `api.ts`.** `codigo` vem do corpo da resposta, ou `null`.
- [ ] **Passo 5: `Abrir.svelte`.** Envia com `{ headers: { "idempotency-key": chave } }`. Com `codigo === "chave_reutilizada"`, chama `trocarChave` e mostra o aviso. Saem `Pendente`, `acharPendente`, `conferir` e, de `abertura.ts`, `acharRecemAberto` com seus dois testes. O aviso de quem saiu da tela durante o envio (`NOVO`) continua.
- [ ] **Passo 6: `Resposta.svelte` e `Ficha.svelte`,** com as mesmas regras. A conversa continua sendo recarregada depois de uma falha.
- [ ] **Passo 7:** `bun test tests/web` e `bun run test:telas`. Esperado: todos passam.
- [ ] **Passo 8:** suíte completa e commit `feat: reenviar pela tela não repete chamado nem resposta`.

---

## PR 3: módulos

### Tarefa 5: erros que declaram o próprio tipo

**Files:** criar `src/modules/erros.ts`, `src/modules/{auth,usuarios,chamados,comentarios}/erros.ts`, `src/db/erros.ts`, `tests/erros.test.ts`; alterar `src/erros.ts`, `src/log.ts`, os services e quem importa os erros.

**Interfaces:**
- Produces:
  - `type TipoDeErro = "nao_autenticado" | "sem_permissao" | "nao_encontrado" | "conflito" | "muitas_tentativas"`.
  - `abstract class ErroDeDominio extends Error { constructor(readonly tipo: TipoDeErro, mensagem: string, readonly detalhes: { codigo?: string; segundosDeEspera?: number } = {}) }`.
  - `falhaNoBanco(error: unknown): { codigo: string | undefined; consulta: string } | undefined` e `duplicado(error: unknown): boolean` (`23505`), em `src/db/erros.ts`.
  - Os erros atuais mantêm nome e mensagem e passam a morar no `erros.ts` do módulo; `ChaveReutilizadaError` vai para `src/modules/erros.ts`.

- [ ] **Passo 1: teste** com um erro declarado no próprio arquivo de teste, lançado por uma rota de um `Elysia` que usa `tratamentoDeErros`:

```ts
test.each([
  ["nao_autenticado", 401], ["sem_permissao", 403], ["nao_encontrado", 404], ["conflito", 409], ["muitas_tentativas", 429],
] as const)("erro do tipo %p responde %p com a mensagem", ...)
test("código e tempo de espera chegam a quem chamou", ...)
  // detalhes { codigo: "x", segundosDeEspera: 30 }: corpo com codigo "x" e cabeçalho retry-after "30"
```

- [ ] **Passo 2:** `bun test tests/erros.test.ts`. Esperado: falha, porque `ErroDeDominio` não existe.
- [ ] **Passo 3:** implemente. `src/erros.ts` fica com um `Record<TipoDeErro, number>` e nenhum import de módulo. `src/log.ts` usa `falhaNoBanco`, e `usuarios` usa `duplicado`.
- [ ] **Passo 4:** suíte completa, `test:telas` e commit `refactor: cada erro declara o seu tipo`.

### Tarefa 6: `auth` e `usuarios` em um só sentido

**Files:** criar `src/db/campos.ts`, `src/modules/auth/{sessoes,senhas,tentativas,repositorio}.ts`, `src/modules/usuarios/repositorio.ts`; apagar `src/modules/auth/service.ts`; alterar `src/modules/model.ts`, `src/modules/{auth,usuarios}/{routes,model}.ts`, `auth/plugin.ts`, `usuarios/service.ts`, `src/demonstracao/routes.ts`, `tests/helpers/api.ts` e outros imports.

**Interfaces:**
- Consumes: `Conexao`, `ErroDeDominio`.
- Produces:
  - `src/db/campos.ts`: `usuarioPublico`, os campos que hoje são `camposPublicos`.
  - `src/modules/model.ts`: `perfilModel`, `senhaModel`, `usuarioModel`, junto dos que já existem.
  - `auth/sessoes.ts`: `iniciarSessao`, `usuarioDaSessao`, `sair`, `encerrarSessoes(db: Conexao, usuarioId: number)`, `DURACAO_SESSAO_SEGUNDOS`.
  - `auth/senhas.ts`: `entrar`, `trocarSenha`, `conferirSenha`.
  - `auth/tentativas.ts`: `registrarTentativa`, `esquecerTentativa`, `liberarConta(db: Conexao, email: string)`.
  - `usuarios/service.ts`: `criarUsuario`, `cadastrarUsuario`, `listarUsuarios`, `redefinirSenha`, `definirAtivo`, com as assinaturas atuais, e `exigirAdminAtivo`, que os três do admin usam.

- [ ] **Passo 1:** `bun run test` antes de mexer. Anote o total de testes; ele não pode cair até o fim da Tarefa 7.
- [ ] **Passo 2:** crie `campos.ts` e mova os schemas comuns. `bun run typecheck` passa.
- [ ] **Passo 3:** divida `auth/service.ts`. Consultas e travas vão para `repositorio.ts`; os limites e os comentários que explicam o porquê acompanham o código.
- [ ] **Passo 4:** mova `cadastrarUsuario`, `redefinirSenha`, `definirAtivo` e `exigirAdminAtivo` para `usuarios`, usando `encerrarSessoes` e `liberarConta` dentro da mesma transação.
- [ ] **Passo 5:** `grep -rn "usuarios/" src/modules/auth`. Esperado: nada.
- [ ] **Passo 6:** suíte completa, com o mesmo total de testes, `test:telas` e commit `refactor: separa sessões, senhas e tentativas, e tira contas de auth`.

### Tarefa 7: `chamados` e `comentarios`

**Files:** criar `src/modules/chamados/{regras,repositorio}.ts`, `src/modules/comentarios/repositorio.ts`, `tests/modules/regras.test.ts`; alterar os dois `service.ts`.

**Interfaces:**
- Produces:
  - `chamados/regras.ts`: `type Status`, `origensDe(destino: Status): Status[]`, `mesmoChamado(a: NovoChamado, b: NovoChamado): boolean`.
  - `chamados/repositorio.ts`: `visiveisPara`, `listar`, `buscarPorId`, `buscarPorChave`, `inserir`, `mudarStatusSe(db, usuario, id, status, origens): Promise<boolean>`, `travar(tx: Conexao, usuario, id): Promise<{ status: Status } | undefined>`.
  - `chamados/service.ts`: além dos atuais, `travarChamado(tx: Conexao, usuario, id)`, que lança `ChamadoNaoEncontradoError`. É por ele que `comentarios` chega ao chamado.

- [ ] **Passo 1: testes das regras.** `origensDe` com os quatro destinos (`aberto ← resolvido`, `em_andamento ← aberto`, `resolvido ← em_andamento`, `fechado ← resolvido`); `mesmoChamado` igual, com título diferente e com descrição diferente.
- [ ] **Passo 2:** `bun test tests/modules/regras.test.ts`. Esperado: falha, porque o arquivo não existe.
- [ ] **Passo 3:** mova regras e consultas. `visiveisPara` fica no repositório e entra em toda consulta de chamados.
- [ ] **Passo 4:** em `comentar`, `travarChamado` substitui a busca seguida da trava: uma consulta a menos.
- [ ] **Passo 5:** suíte completa, `test:telas` e commit `refactor: separa regras e consultas de chamados e comentários`.

### Tarefa 8: guarda da arquitetura e documentação

**Files:** criar `tests/arquitetura.test.ts`; alterar `src/saude.ts`, `src/db/index.ts`, `CLAUDE.md`, `README.md`.

**Interfaces:**
- Produces: `consultarBanco(db: Pick<Db, "execute">): Promise<unknown>` em `src/db/index.ts`, com o `select 1` que hoje está em `saude.ts`.

- [ ] **Passo 1: teste,** que percorre `src/` e lê os caminhos de todos os `import ... from` e `export ... from`, inclusive os de tipo:

```ts
test("só o banco, os repositories e a demonstração usam Drizzle", ...)
  // "drizzle-orm" só em src/db/, src/demonstracao/ e **/repositorio.ts
test("os módulos dependem em um só sentido", ...)
  // auth: []; usuarios: ["auth"]; chamados: ["auth"]; comentarios: ["auth", "chamados"]
test("um módulo não alcança o repositório nem as rotas de outro", ...)
test("regras não importam banco nem HTTP, a não ser tipos", ...)
test("services não importam Elysia", ...)
  // service.ts, sessoes.ts, senhas.ts e tentativas.ts
```

- [ ] **Passo 2:** `bun test tests/arquitetura.test.ts`. Esperado: só o primeiro falha, por `src/saude.ts`. Mova o `select 1` e rode de novo: todos passam.
- [ ] **Passo 3:** prove cada guarda: acrescente um import proibido, veja o teste falhar citando o arquivo, e desfaça.
- [ ] **Passo 4: `CLAUDE.md`.** Atualize a lista da arquitetura, os arquivos de um módulo e as regras: Drizzle só em `src/db/`, na demonstração e nos `repositorio.ts`; repositório em funções simples; continua proibida a interface com uma só implementação; erro novo estende `ErroDeDominio`, sem registro em `erros.ts`; `visiveisPara` fica no repositório; criação que a pessoa pode reenviar aceita `Idempotency-Key`; quem grava com base em algo lido antes confere de novo na gravação.
- [ ] **Passo 5: `README.md`.** Uma seção curta, "Onde mexer", com três exemplos: regra nova, campo novo e rota nova.
- [ ] **Passo 6:** suíte completa, `test:telas` e commit `test: protege o sentido das dependências entre módulos`.

## Verificação final
- [ ] Em cada PR: `bun run test`, `bun run typecheck` e `bun run test:telas`, e uma revisão da branch com o Review Focus acima.
- [ ] No PR 2: `bun run db:migrate` no banco de desenvolvimento, e o código da `main` anterior abrindo um chamado nesse banco já migrado. Esperado: 201.
